/**
 * blocks/electrical/wiring
 *
 * Wiring logic: wire kinds, switch keys, automatic wiring to the panel, joints (Wago vs. in-fixture).
 */
import { migrate } from '../../app/migrate.js';
import { S, documentState, ensureLayer, visible } from '../../core/document.js';
import { P, dist, fmtNum, inPoly, plural, segPt, segSeg } from '../../core/geom.js';
import { changed, pushUndo } from '../../core/history.js';
import { entsSet } from '../../core/model-api.js';
import { query } from '../../core/query.js';
import { LV, byId, lvCur, lvNeighbour, roomAt, setTimeout0, withLevel } from '../building/index.js';
import { addEntNoUndo } from '../drafting/index.js';
import { DEVK, METHODS, methodZ, plen, wireLen } from '../routing/index.js';
import { log } from '../uikit/index.js';
import { boxRoom } from './backboxes.js';
import { wireKind } from './cables.js';
import { MODK, hasSock } from './devices.js';
import { criseChannel, criseEnsure, criseExtra, crisePair } from './level-risers.js';
import { isLV } from './power-supplies.js';
import { wireRoute } from './routing.js';

export function wireClass(e) {
  const k = wireKind(e);
  return k === 'rj45' || k === 'tv' || k === 'av'
    ? 'low'
    : k === 'lv'
      ? 'lv'
      : ['sw', 'swp', 'swx', 'dim', 'light'].includes(k)
        ? 'light'
        : 'power';
}
export function lightKeyOf(l) {
  if (l.swk) {
    const [d, k] = String(l.swk).split('|');
    if (byId(+d)) return { dev: +d, key: k };
  }
  const w = S.ents.find(w => w.type === 'wire' && w.sw && (w.from === l.id || w.to === l.id));
  return w ? { dev: w.sw.dev, key: w.sw.key } : null;
}
/** A junction box device (it owns no group of its own). */
const isJboxDev = d => !!d && d.type === 'dev' && (d.kind === 'jbox' || d.kind === 'jboxc');
/**
 * Check «the group of a cable is not the group of its consumer»: a cable of group N leads to a light / socket of group M
 * (a hand-drawn cable from a junction box used to take the group of the box). Only a note: the data are not changed.
 * @param {(e:object,lvl:string,msg:string,p:object)=>void} add_ the collector of issues
 */
export function wireGroupIssues(add_) {
  for (const w of S.ents) {
    if (w.type !== 'wire' || !visible(w) || w.group == null || /UTP|RG/.test(w.cable || '')) continue;
    const far = [w.from, w.to]
      .map(id => (id != null ? byId(id) : null))
      .filter(d => d && d.type === 'dev' && d.kind !== 'panel' && !isJboxDev(d) && !isSwitch(d) && d.group != null);
    if (!far.length || far.some(d => d.group === w.group)) continue;
    add_(
      w,
      'warn',
      `Кабель записан в группу ${w.group}, а потребитель на его конце — в группе ${far[0].group}: подпись, сечение и цвет трассы будут чужой группы. Поменяйте группу трассы в свойствах.`,
      w.pts[0]
    );
  }
}
/** Distance from a point to a closed polygon (0 inside). */
function polyDist(poly, p) {
  if (inPoly(p, poly)) return 0;
  let m = Infinity;
  for (let i = 0; i < poly.length; i++) m = Math.min(m, dist(segPt(poly[i], poly[(i + 1) % poly.length], p), p));
  return m;
}
/**
 * Gives a key to the lights that have none: the nearest switch of the same room (a switch stands in the wall, so
 * «the same room» is a contour within 400 mm). The lights go to the keys by kind (spots, chandeliers…), a kind with
 * many lights is split by place so that every key gets some. Lights of a room without a switch (and outdoor ones) go to the
 * nearest switch of the project. Returns how many lights were bound.
 */
function bindLightsToKeys() {
  const vis = S.ents.filter(d => d.type === 'dev' && visible(d));
  const sws = vis.filter(isSwitch);
  const free = vis.filter(l => isLight(l) && !l.swk && !(l.lc && l.lc.sw === 'own') && !lightKeyOf(l));
  if (!sws.length || !free.length) return 0;
  const rooms = [];
  const roomOf = p => {
    let r = rooms.find(r => inPoly(p, r.poly));
    if (r) return r;
    const q = roomAt(p);
    if (!q) return null;
    r = { poly: q.poly, lights: [], sws: [] };
    rooms.push(r);
    return r;
  };
  for (const l of free) {
    const r = roomOf(l.p);
    if (r) r.lights.push(l);
  }
  for (const s_ of sws) {
    let best = null;
    for (const r of rooms) {
      const d = polyDist(r.poly, s_.p);
      if (d <= 400 && (!best || d < best.d)) best = { r, d };
    }
    if (best) best.r.sws.push(s_);
  }
  const load = new Map();
  for (const l of vis) if (l.swk) load.set(l.swk, (load.get(l.swk) || 0) + 1);
  let bound = 0;
  for (const r of rooms) {
    if (!r.sws.length || !r.lights.length) continue;
    const slots = r.sws.flatMap(sw => switchKeys(sw).map(k => ({ sw, id: sw.id + '|' + k.id })));
    if (!slots.length) continue;
    const cen = ls => P(ls.reduce((a, l) => a + l.p.x, 0) / ls.length, ls.reduce((a, l) => a + l.p.y, 0) / ls.length);
    const byKind = new Map();
    for (const l of r.lights) byKind.set(l.kind, [...(byKind.get(l.kind) || []), l]);
    let groups = [...byKind.values()];
    // fewer kinds than keys: the biggest group is halved by place (along the longer side of the room)
    while (groups.length < slots.length) {
      groups.sort((a, b) => b.length - a.length);
      const g = groups[0];
      if (g.length < 2) break;
      const xs = g.map(l => l.p.x),
        ys = g.map(l => l.p.y);
      const ax = Math.max(...xs) - Math.min(...xs) >= Math.max(...ys) - Math.min(...ys) ? 'x' : 'y';
      const o = g.slice().sort((a, b) => a.p[ax] - b.p[ax]);
      groups.splice(0, 1, o.slice(0, Math.ceil(o.length / 2)), o.slice(Math.ceil(o.length / 2)));
    }
    groups.sort((a, b) => b.length - a.length);
    const used = new Set();
    for (const g of groups) {
      const c = cen(g);
      const pool = slots.filter(x => !used.has(x.id) && !load.get(x.id));
      const from = pool.length ? pool : slots.slice().sort((a, b) => (load.get(a.id) || 0) - (load.get(b.id) || 0));
      const best = from.reduce((m, x) => (!m || dist(x.sw.p, c) < dist(m.sw.p, c) - 1 ? x : m), null);
      used.add(best.id);
      for (const l of g) {
        l.swk = best.id;
        load.set(best.id, (load.get(best.id) || 0) + 1);
        bound++;
      }
    }
  }
  // lights in a room without a switch and outdoor ones: the nearest switch of the project, its least loaded key
  for (const l of free) {
    if (l.swk) continue;
    const sw = sws.reduce((m, x) => (!m || dist(x.p, l.p) < dist(m.p, l.p) ? x : m), null);
    const ks = switchKeys(sw).map(k => sw.id + '|' + k.id);
    if (!ks.length) continue;
    l.swk = ks.reduce((m, k) => ((load.get(k) || 0) < (load.get(m) || 0) ? k : m));
    load.set(l.swk, (load.get(l.swk) || 0) + 1);
    bound++;
  }
  return bound;
}
/** What a cable that goes past a full box to its lower knock-outs costs in the choice of a tree, mm of cable: a longer way is better than one more loop round the box. */
const LOOP_COST = 1500;
/**
 * The places in the boxes of the devices for the cables of a tree: a device takes the cables by the knock-outs of its box (boxRoom, backboxes.js), a cable
 * that has to go round the box costs LOOP_COST, a full device is passed by while another one is left.
 * @param {object[]} wires the cables that are laid already
 * @returns {{take:(d:object, n?:number)=>void, cost:(d:object)=>number}} take — n cables more come to the device, cost — of one more cable at it, mm
 */
function boxPlaces(wires) {
  const room = new Map(),
    used = new Map();
  const take = (d, n = 1) => used.set(d.id, (used.get(d.id) || 0) + n);
  for (const w of wires) for (const id of [w.from, w.to]) if (id != null) take({ id });
  return {
    take,
    cost(d) {
      if (!room.has(d.id)) room.set(d.id, boxRoom(d));
      const n = used.get(d.id) || 0,
        q = room.get(d.id);
      return n < q.up ? 0 : n < q.all ? LOOP_COST : 1e7;
    }
  };
}
/** Rebuilds all the wiring: lights get their switch keys, then the feed, switched lines, light chains and socket lines are drawn. */
export function optimizeWiring() {
  const pd = S.ents.find(e => e.type === 'dev' && e.kind === 'panel' && visible(e));
  if (!pd) {
    log('Нет щита в проекте — поставьте устройство «Щит»', true);
    return;
  }
  // the lines to a riser (to another floor) stay: they are made by `autoWirePanel` through the channel between the floors
  const rises = new Set(S.ents.filter(e => e.type === 'dev' && e.kind === 'crise').map(e => e.id));
  const before = S.ents.filter(
    w => w.type === 'wire' && !/UTP|RG/.test(w.cable) && !rises.has(w.from) && !rises.has(w.to)
  );
  const lenB = before.reduce((a, w) => a + plen(w.pts), 0);
  pushUndo();
  const lights = S.ents.filter(d => isLight(d) && visible(d));
  for (const l of lights) {
    const a = lightKeyOf(l);
    if (a) l.swk = a.dev + '|' + a.key;
  }
  const bound = bindLightsToKeys();
  // the colour of a route set by hand survives the rebuild: it is carried to the new route between the same ends
  const wcKey = w => `${w.from}|${w.to}|${w.sw ? w.sw.dev + ':' + w.sw.key : ''}`;
  const wcKeep = new Map(before.filter(w => w.wc).map(w => [wcKey(w), w.wc]));
  const rm = new Set(before.map(w => w.id));
  entsSet(S.ents.filter(e => !rm.has(e.id)));
  changed();
  const WS0 = query('wall');
  const md = (a, b) => {
    let v = Math.abs(a.p.x - b.p.x) + Math.abs(a.p.y - b.p.y);
    for (const w of WS0) if (segSeg(a.p, b.p, w.a, w.b)) v += w.bearing ? 4000 : 2500;
    return v;
  };
  const sockM = S.elec.sockMethod || ((S.x.screed || 0) >= 35 ? 'floor' : 'wall');
  // lights: the method of the wiring settings (by default behind the ceiling; checked below where there is no ceiling)
  const lightM = S.elec.defMethod || 'ceil';
  const lightWs = [];
  let made = 0,
    lenA = 0;
  const mk = (a, b, g, meth, sw, role) => {
    const corner = Math.abs(a.p.x - b.p.x) > Math.abs(a.p.y - b.p.y) ? P(b.p.x, a.p.y) : P(a.p.x, b.p.y);
    const pts = [a.p, corner, b.p].filter((p, i, arr) => i === 0 || dist(p, arr[i - 1]) > 1);
    const w = addEntNoUndo({
      type: 'wire',
      pts,
      group: g.n,
      cable: g.cable,
      method: meth,
      z: methodZ(meth),
      from: a.id,
      to: b.id,
      sw: sw || null,
      role: role || undefined,
      auto: true,
      layer: ensureLayer('Электрика')
    });
    if (wcKeep.has(wcKey(w))) w.wc = wcKeep.get(wcKey(w));
    if (meth === lightM && meth !== sockM) lightWs.push(w);
    made++;
    lenA += plen(pts);
  };
  const places = boxPlaces(S.ents.filter(w => w.type === 'wire'));
  const prim = (roots, nodes, cb, one) => {
    let conn = roots.slice();
    for (const d of nodes) if (!conn.includes(d)) places.take(d); // the cable it gets its power by
    let rest = nodes.filter(n => !conn.includes(n));
    while (rest.length) {
      let best = null;
      const from = conn.map(c => [c, places.cost(c)]);
      for (const d of rest)
        for (const [c, k] of from) {
          const v = md(c, d) + k;
          if (!best || v < best.v) best = { c, d, v };
        }
      cb(best.c, best.d);
      places.take(best.c);
      if (one && roots.includes(best.c)) conn = conn.filter(x => !roots.includes(x));
      conn.push(best.d);
      rest = rest.filter(x => x !== best.d);
    }
  };
  for (const g of S.elec.groups) {
    if (String(g.brk) === '—') continue;
    const devs = S.ents.filter(
      d => d.type === 'dev' && visible(d) && d.group === g.n && d.kind !== 'panel' && !isLV(d)
    );
    const gl = devs.filter(isLight);
    const keyed = gl.filter(l => l.swk);
    const sws = [...new Set(keyed.map(l => +l.swk.split('|')[0]))].map(byId).filter(Boolean);
    for (const s_ of devs.filter(isSwitch)) if (!sws.includes(s_) && !hasSock(s_)) sws.push(s_);
    // every key with lights has a cable of its own from the switch: its place is kept
    const keyL = new Map(
      sws.map(s_ => [
        s_,
        switchKeys(s_)
          .map(k => [k, keyed.filter(l => l.swk === s_.id + '|' + k.id)])
          .filter(q => q[1].length)
      ])
    );
    for (const [s_, q] of keyL) places.take(s_, q.length);
    // 1) feed: panel → switches (through switch boxes, shortest tree)
    if (sws.length) prim([pd], sws, (a, b) => mk(a, b, g, lightM, null, 'lfeed'), true);
    // 2) switched lines: per key, lights chained from the switch
    for (const s_ of sws) {
      for (const [k, L] of keyL.get(s_)) {
        places.take(s_, -1);
        prim([s_], L, (a, b) => mk(a, b, g, lightM, { dev: s_.id, key: k.id }));
      }
    }
    // 3) lights without a switch — permanent supply, chained to the nearest powered point of this group
    const free = gl.filter(l => !l.swk);
    if (free.length) prim([pd, ...sws], free, (a, b) => mk(a, b, g, lightM, null, 'lfeed'));
    // 4) sockets and other consumers — separate line from the panel, low (floor / wall)
    const other = devs.filter(d => !isLight(d) && (!isSwitch(d) || hasSock(d)));
    if (other.length) prim([pd], other, (a, b) => mk(a, b, g, sockM, null), true);
  }
  changed();
  // «behind the ceiling» only where there is a ceiling; the route that would run over bare slab goes in a chase in the wall
  let moved = 0;
  if (lightM === 'ceil') {
    for (const w of lightWs) {
      const R = wireRoute(w);
      if (R && R.noCeil) {
        w.method = 'wall';
        w.z = methodZ('wall');
        moved++;
      }
    }
    if (moved) changed();
  }
  log(
    `Проводка пересоздана: ${made} ${plural(made, 'участок', 'участка', 'участков')}, по плану ${fmtNum(lenA / 1000, 1)} м (было ${before.length} ${plural(before.length, 'участок', 'участка', 'участков')}, ${fmtNum(lenB / 1000, 1)} м). Освещение — щит → выключатель → светильники шлейфом${bound ? ` (клавиши назначены ${bound} ${plural(bound, 'светильнику', 'светильникам', 'светильникам')})` : ''}${moved ? `, ${moved} ${plural(moved, 'линия', 'линии', 'линий')} — в штробе по стене: над ними нет потолка` : ''}, розетки — отдельными линиями ${METHODS[sockM].n}. Ctrl+Z — вернуть.`
  );
}
/**
 * Draws the missing lines of one group from `root` (the panel, or the riser on another floor) to the devices `devs`: the shortest orthogonal
 * tree, devices behind the same wall first. A line that comes to or leaves a riser counts only for its own group (every group has its own cable).
 * @param {object} root the source of the group on this level
 * @param {object} g group of the panel (`S.elec.groups`)
 * @param {object[]} devs the devices to join (may hold risers) — on the level that is swapped in now
 * @param {(a:object,b:object)=>number} md the «distance» for the tree
 * @param {{method:string, sockM:string}} o the methods of the lines (ceiling / low)
 * @returns {number} lines made
 */
function groupTree(root, g, devs, md, o) {
  const isRise = x => x.kind === 'crise';
  const lowOf = x => !(isLight(x) || isSwitch(x) || x.kind === 'panel' || isRise(x));
  const ids = new Set([root.id, ...devs.map(d => d.id)]);
  const adj = new Map([...ids].map(i => [i, new Set()]));
  // a switched line brings no power: a switch reached only through its own lights still needs a feed
  for (const w of S.ents)
    if (w.type === 'wire' && !w.sw && ids.has(w.from) && ids.has(w.to)) {
      if ((isRise(byId(w.from) || {}) || isRise(byId(w.to) || {})) && w.group !== g.n) continue;
      adj.get(w.from).add(w.to);
      adj.get(w.to).add(w.from);
    }
  const conn = new Set([root.id]);
  const st = [root.id];
  while (st.length) {
    const x = st.pop();
    for (const y of adj.get(x))
      if (!conn.has(y)) {
        conn.add(y);
        st.push(y);
      }
  }
  let rest = devs.filter(d => !conn.has(d.id));
  let made = 0;
  const places = boxPlaces(S.ents.filter(w => w.type === 'wire'));
  while (rest.length) {
    let best = null;
    const from = [...conn].map(id => [byId(id), places.cost(byId(id))]);
    for (const d of rest)
      for (const [c, k] of from) {
        const v = md(c, d) + k;
        if (!best || v < best.v) best = { d, c, v };
      }
    const a = best.c,
      b = best.d;
    const corner = Math.abs(a.p.x - b.p.x) > Math.abs(a.p.y - b.p.y) ? P(b.p.x, a.p.y) : P(a.p.x, b.p.y);
    const pts = [a.p, corner, b.p].filter((p, i, arr) => i === 0 || dist(p, arr[i - 1]) > 1);
    const sw = isSwitch(b) ? b : isSwitch(a) ? a : null;
    const lamp = x => DEVK[x.kind] && DEVK[x.kind].f === 'light';
    let swr = null;
    // only a switch → light line is switched; a line to the switch from the tree is its feed
    if (sw && lamp(sw === b ? a : b)) {
      const ks = switchKeys(sw);
      const k = ks.find(k => !keyConnected(sw, k.id)) || ks[0];
      if (k) swr = { dev: sw.id, key: k.id };
    }
    const m = lowOf(b) || lowOf(a) ? o.sockM : o.method;
    addEntNoUndo({
      type: 'wire',
      pts,
      group: g.n,
      cable: g.cable,
      method: m,
      z: methodZ(m),
      from: a.id,
      to: b.id,
      sw: swr,
      auto: true,
      layer: ensureLayer('Электрика')
    });
    made++;
    places.take(a);
    places.take(b);
    conn.add(b.id);
    rest = rest.filter(x => x !== b);
  }
  return made;
}
/** The consumers of group `n` of the open level that the panel feeds (a light on a switch key takes its power through the switch). */
const groupDevs = n =>
  S.ents.filter(
    d =>
      d.type === 'dev' && visible(d) && d.group === n && d.kind !== 'panel' && !isLV(d) && !d.swk && d.kind !== 'crise'
  );
/** «Distance» for the tree on the open level: orthogonal length plus every wall the straight line crosses (a pass costs a hole, a sleeve and a detour). */
function treeDist() {
  const WS = query('wall');
  return (a, b) => {
    let v = Math.abs(a.p.x - b.p.x) + Math.abs(a.p.y - b.p.y);
    for (const w of WS) if (segSeg(a.p, b.p, w.a, w.b)) v += w.bearing ? 4000 : 2500;
    return v;
  };
}
/**
 * The groups of the panel that have consumers on the other floors: the line goes from the panel to the riser (the channel between the floors,
 * `criseChannel`) on the floor of the panel, and from the other half of the riser to the consumers on their floor. The vertical (difference of the
 * heights of the floors, the slab, the reserves) is added to the cable by `criseExtra`. A floor that is not next to the panel's one is not wired.
 * @param {object} pd the panel on the open level
 * @param {Set<number>|undefined} only group numbers to draw, all when omitted
 * @param {{method:string, sockM:string}} o the methods of the lines
 * @param {(n:number)=>object[]} ownDevs the consumers of the group on the panel's floor
 * @returns {{made:number, noCh:number, skipped:string[]}} lines made, risers made without a channel, floors skipped
 */
function wireOtherLevels(pd, only, o, ownDevs) {
  const L = LV(),
    cur = lvCur();
  const res = { made: 0, noCh: 0, skipped: [] };
  if (L.list.length < 2) return res;
  const chan = new Map();
  const mdHere = treeDist();
  for (const g of S.elec.groups) {
    if (String(g.brk) === '—' || (only && !only.has(g.n))) continue;
    for (const lv of L.list) {
      if (lv.id === cur.id) continue;
      const far = (L.ents[lv.id] || []).filter(
        d =>
          d.type === 'dev' &&
          visible(d) &&
          d.group === g.n &&
          d.kind !== 'panel' &&
          !isLV(d) &&
          !d.swk &&
          d.kind !== 'crise'
      );
      if (!far.length) continue;
      const nbs = [lvNeighbour(cur.id, 1), lvNeighbour(cur.id, -1)];
      if (!nbs.some(n => n && n.id === lv.id)) {
        if (!res.skipped.includes(lv.n)) res.skipped.push(lv.n);
        continue;
      }
      if (!chan.has(lv.id)) {
        const ch = criseChannel(cur, lv, pd.p);
        const here = criseEnsure(cur, lv, ch);
        if (here.noCh && !ch.d) res.noCh++;
        chan.set(lv.id, here);
      }
      const here = chan.get(lv.id);
      // the floor of the panel: the group tree takes the riser as one more point of the group
      res.made += groupTree(pd, g, [...ownDevs(g.n), here], mdHere, o);
      // the other floor: from the other half of the riser to the consumers there
      const pair = crisePair(here);
      const mate = pair && (pair.lo.d === here ? pair.up : pair.lo);
      if (!mate) continue;
      res.made += withLevel(lv.id, () => groupTree(mate.d, g, groupDevs(g.n), treeDist(), o));
    }
  }
  return res;
}
/**
 * Draws the missing lines from the panel to the devices of the groups (only the groups of `only` — a set of group numbers — when it is given).
 * The consumers of a group on another floor are reached through the channel between the floors (`wireOtherLevels`).
 * `quiet` (a demo project being built) adds the lines only: no undo step, no `changed()` (it would join the walls of the unfinished demo and move the hosted devices), no message.
 */
export function autoWirePanel(only, quiet) {
  const pd = S.ents.find(e => e.type === 'dev' && e.kind === 'panel' && visible(e));
  if (!pd) {
    const other = LV().list.find(
      l => l.id !== lvCur().id && (LV().ents[l.id] || []).some(e => e.type === 'dev' && e.kind === 'panel')
    );
    if (!quiet)
      log(
        other
          ? `Щит на этаже «${other.n}»: откройте его и повторите — провода к другим этажам идут через переход`
          : 'Нет щита в проекте — поставьте устройство «Щит»',
        true
      );
    return;
  }
  if (!quiet) pushUndo();
  let made = 0;
  const method = S.elec.defMethod || 'ceil';
  // sockets and other consumers go low (floor / wall) like «Проводка пересоздана», lights and switches by the ceiling
  const sockM = S.elec.sockMethod || ((S.x.screed || 0) >= 35 ? 'floor' : 'wall');
  const o = { method, sockM };
  const md = treeDist();
  for (const g of S.elec.groups) {
    if (String(g.brk) === '—' || (only && !only.has(g.n))) continue;
    const devs = groupDevs(g.n);
    if (!devs.length) continue;
    made += groupTree(pd, g, devs, md, o);
  }
  const lvl = wireOtherLevels(pd, only, o, groupDevs);
  made += lvl.made;
  if (quiet) return;
  changed();
  log(
    made
      ? `Автотрассировка: добавлено трасс ${made} (кратчайшее ортогональное дерево от щита по каждой группе)`
      : 'Все устройства групп уже связаны со щитом'
  );
  if (lvl.noCh)
    log('Нет канала между этажами — проложено по стене у щита, задайте канал (шахту, отверстие в перекрытии)', true);
  if (lvl.skipped.length)
    log(
      `Этаж «${lvl.skipped.join('», «')}» не соседний с этажом щита: провод туда не проложен — поставьте переходы по этажам`,
      true
    );
}

/* ---------- wire joints & jumpers: break in fixture vs. Wago at drawing points ---------- */
export const JOINTS = {
  fixture: 'Разрыв в светильнике: кабель цельный от точки до точки',
  wago: 'Экономия: разрывы в точках трассы (клеммы Wago в распаячной коробке)'
};
function onRoute(o, p, tol = 25) {
  let cum = 0;
  const L = plen(o.pts);
  for (let i = 0; i < o.pts.length - 1; i++) {
    const a = o.pts[i],
      b = o.pts[i + 1];
    const q = segPt(a, b, p);
    if (dist(q, p) < tol) {
      const s = cum + dist(a, q);
      return { s, L, atEnd: s < tol || s > L - tol };
    }
    cum += dist(a, b);
  }
  return null;
}
let wtC = null,
  wtVer = -1;
export function wireTopo() {
  if (wtVer === documentState.docVer && wtC) return wtC;
  const ws = S.ents.filter(e => e.type === 'wire' && visible(e) && !/UTP|RG/.test(e.cable));
  const mode = S.elec.joints || 'fixture';
  const br = [],
    extra = new Map(),
    cuts = new Map(),
    jumpers = new Set(),
    nodes = new Map();
  const isDevEnd = (w, i) => {
    const id = i === 0 ? w.from : w.to;
    return id != null && byId(id);
  };
  const nodeAt = (p, ports, cores) => {
    const k = Math.round(p.x / 20) + ':' + Math.round(p.y / 20);
    const n = nodes.get(k) || { p, ports: 0, cores: 3 };
    n.ports += ports;
    n.cores = Math.max(n.cores, cores);
    nodes.set(k, n);
  };
  const cores = w => {
    const m = String(w.cable).match(/(\d)×/);
    return m ? +m[1] : 3;
  };
  for (const w of ws)
    for (const ei of [0, w.pts.length - 1]) {
      if (isDevEnd(w, ei)) continue;
      const p = w.pts[ei];
      for (const o of ws) {
        if (o === w) continue;
        const h = onRoute(o, p);
        if (!h) continue;
        if (h.atEnd) {
          if (w.id < o.id && !ws.some(x => x !== w && x !== o && onRoute(x, p))) nodeAt(p, 2, cores(w));
          break;
        }
        br.push({ w, o, p, s: h.s, L: h.L });
        break;
      }
    }
  for (const b of br) {
    if (mode === 'wago') {
      cuts.set(b.o.id, (cuts.get(b.o.id) || 0) + 1);
      nodeAt(b.p, 3, cores(b.o));
    } else extra.set(b.w.id, (extra.get(b.w.id) || 0) + Math.min(b.s, b.L - b.s));
  }
  for (const w of ws) {
    const a = w.from != null ? byId(w.from) : null,
      b = w.to != null ? byId(w.to) : null;
    const branchEnd = br.some(x => x.w === w);
    if ((isLight(a) && isLight(b)) || ((isLight(a) || isLight(b)) && branchEnd)) jumpers.add(w.id);
  }
  const lightsLoop = S.ents.filter(
    d => isLight(d) && ws.filter(w => w.from === d.id || w.to === d.id).length >= 2
  ).length;
  wtC = { mode, br, extra, cuts, jumpers, nodes: [...nodes.values()], lightsLoop };
  wtVer = documentState.docVer;
  return wtC;
}
export function wireExtra(e) {
  if (e.type !== 'wire') return 0;
  try {
    return (wireTopo().extra.get(e.id) || 0) + criseExtra(e);
  } catch (_) {
    return 0;
  }
}
export function wireJointsSpec(put) {
  const T = wireTopo();
  const S_ = 'Электрика: соединения и перемычки';
  if (!S.ents.some(e => e.type === 'wire')) return;
  const jl = S.ents.filter(e => T.jumpers.has(e.id));
  if (jl.length)
    (put(S_, 'jp', { name: 'Перемычки к светильникам (определены автоматически)', u: 'шт' }, r => {
      r.q += jl.length;
      jl.forEach(w => r.ids.push(w.id));
    }),
      put(S_, 'jpl', { name: 'Перемычки, длина кабеля', u: 'м' }, r => {
        r.q += jl.reduce((a, w) => a + wireLen(w).total, 0) / 1000;
        jl.forEach(w => r.ids.push(w.id));
      }));
  if (T.mode === 'wago') {
    // joints on the routes (the clamps of the joints in box devices are counted with the boxes)
    for (const n of T.nodes) {
      const t = n.ports <= 2 ? '221-412 (2 порта)' : n.ports <= 3 ? '221-413 (3 порта)' : '221-415 (5 портов)';
      put(S_, 'wg' + t, { name: `Клемма Wago ${t}`, u: 'шт' }, r => {
        r.q += n.cores;
      });
    }
    const pc = S.ents.filter(e => e.type === 'wire').length + [...T.cuts.values()].reduce((a, b) => a + b, 0);
    put(S_, 'pcs', { name: 'Отрезков кабеля (с учётом разрывов на Wago)', u: 'шт' }, r => {
      r.q = pc;
    });
  } else {
    if (T.lightsLoop)
      put(S_, 'lp', { name: 'Подключение шлейфом через клеммник светильника', u: 'шт' }, r => {
        r.q += T.lightsLoop;
      });
    const ex = [...T.extra.values()].reduce((a, b) => a + b, 0);
    if (ex)
      put(S_, 'ex', { name: 'Доп. кабель: ответвления ведутся обратно до светильника', u: 'м' }, r => {
        r.q += ex / 1000;
      });
  }
}
/* ---------- switch keys: one line per key, empty / unconnected detection ---------- */
const KEYS_N = { sw1: 1, sw2: 2, swp: 1, swp2: 2, swx: 1, swx2: 2, dim: 1, btn: 1, sw3: 3, btn2: 2, card: 1 };
export const isSwitch = d =>
  !!(
    d &&
    d.type === 'dev' &&
    DEVK[d.kind] &&
    (DEVK[d.kind].f === 'switch' ||
      (d.blk &&
        d.blk.mods &&
        d.blk.mods
          .slice(0, Math.max(1, d.blk.posts | 0))
          .some(m => ((MODK[m] || {}).f || (DEVK[m] || {}).f) === 'switch')))
  );
export function switchKeys(d) {
  if (!isSwitch(d)) return [];
  const mods = d.blk ? d.blk.mods.slice(0, Math.max(1, d.blk.posts | 0)) : [d.kind];
  const multi = mods.length > 1;
  const out = [];
  mods.forEach((m, i) => {
    const n = KEYS_N[m] || 0;
    for (let j = 1; j <= n; j++) {
      const id = multi ? `${i + 1}.${j}` : String(j);
      out.push({
        id,
        label: id,
        mod: m,
        post: i + 1,
        n: j,
        name: multi ? `пост ${i + 1}${n > 1 ? ', клавиша ' + j : ''}` : n > 1 ? 'клавиша ' + j : 'клавиша'
      });
    }
  });
  return out;
}
export function keyLabel(sw) {
  return sw ? sw.key : '';
}
export function allKeys() {
  const r = [];
  for (const d of S.ents)
    if (isSwitch(d))
      for (const k of switchKeys(d)) r.push({ dev: d.id, key: k.id, label: k.label, name: k.name, mod: k.mod });
  return r;
}
export const isLight = d => !!(d && d.type === 'dev' && DEVK[d.kind] && DEVK[d.kind].f === 'light');
export function keyConnected(d, key) {
  if (!d) return false;
  return S.ents.some(
    w =>
      w.type === 'wire' &&
      w.sw &&
      w.sw.dev === d.id &&
      w.sw.key === key &&
      [w.from, w.to].some(id => id != null && isLight(byId(id)))
  );
}
export function nearestSwitch(pts) {
  let best = null,
    bd = Infinity;
  for (const d of S.ents) {
    if (!isSwitch(d) || !visible(d)) continue;
    let m = Infinity;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i],
        b = pts[Math.min(i + 1, pts.length - 1)];
      m = Math.min(m, dist(segPt(a, b, d.p), d.p));
    }
    if (m < bd) {
      bd = m;
      best = d;
    }
  }
  return best;
}
export function wireKeyOptions(p, dev) {
  const out = [];
  const seen = new Set();
  for (const w of S.ents) {
    if (w.type !== 'wire' || !w.sw) continue;
    const hit = (dev && !isSwitch(dev) && (w.from === dev.id || w.to === dev.id)) || !!onRoute(w, p);
    if (!hit) continue;
    const k = w.sw.dev + '|' + w.sw.key;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({
      dev: w.sw.dev,
      key: w.sw.key,
      label: w.sw.key + (allKeys().filter(x => x.dev !== w.sw.dev).length ? ` (№${w.sw.dev})` : '')
    });
  }
  return out;
}
function migrateKeys() {
  const ws = S.ents.filter(e => e.type === 'wire');
  if (!ws.some(w => w.sw === undefined)) return;
  const MAP = new Map(S.ents.map(e => [e.id, e]));
  const byId = id => MAP.get(id);
  for (const w of ws) {
    if (w.sw !== undefined) continue;
    const a = w.from != null ? byId(w.from) : null,
      b = w.to != null ? byId(w.to) : null;
    const sw = isSwitch(a) ? a : isSwitch(b) ? b : null;
    const other = sw === a ? b : a;
    if (sw && !(other && other.kind === 'panel')) {
      const used = new Set(ws.filter(x => x.sw && x.sw.dev === sw.id).map(x => x.sw.key));
      const k = switchKeys(sw).find(k => !used.has(k.id));
      w.sw = k ? { dev: sw.id, key: k.id } : null;
    }
  }
  for (let it = 0; it < 6; it++)
    for (const w of ws) {
      if (w.sw !== undefined) continue;
      for (const id of [w.from, w.to]) {
        const d = id != null ? byId(id) : null;
        if (!isLight(d)) continue;
        const f = ws.find(x => x !== w && x.sw && (x.from === d.id || x.to === d.id));
        if (f) {
          w.sw = { ...f.sw };
          break;
        }
      }
    }
  for (const w of ws) if (w.sw === undefined) w.sw = null;
}
export function switchIssues(add_) {
  const ws = S.ents.filter(e => e.type === 'wire' && visible(e));
  for (const d of S.ents) {
    if (!visible(d)) continue;
    if (isSwitch(d)) {
      const touch = ws.filter(w => w.from === d.id || w.to === d.id);
      const ks = switchKeys(d);
      if (!touch.length) {
        add_(d, 'warn', `Выключатель не подключён: нет питания и линий к светильникам (${ks.length} кл.).`, d.p);
        continue;
      }
      if (!touch.some(w => !w.sw))
        add_(
          d,
          'warn',
          'У выключателя нет подвода питания (фазы) — проведите линию от щита или распаячной коробки.',
          d.p
        );
      const empty = ks.filter(k => !keyConnected(d, k.id));
      if (empty.length)
        add_(
          d,
          'warn',
          `Пустые клавиши: ${empty.map(k => 'кл.' + k.label).join(', ')} — не доведены до светильников.`,
          d.p
        );
    } else if (isLight(d)) {
      const fed = ws.some(w => w.sw && (w.from === d.id || w.to === d.id));
      const any = ws.some(w => w.from === d.id || w.to === d.id);
      if (!any) add_(d, 'info', 'Светильник не подключён.', d.p);
      else if (!fed && !(d.lc && d.lc.sw === 'own'))
        add_(d, 'info', 'Светильник не управляется выключателем (линия без клавиши).', d.p);
    }
  }
}

migrate.step(() => setTimeout0(migrateKeys), 41);
