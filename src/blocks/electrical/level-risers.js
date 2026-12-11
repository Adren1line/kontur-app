/**
 * blocks/electrical/level-risers
 *
 * The transition of a cable route between two floors (owner, 2026-12-06: each floor has its own route, and the floors are tied by a vertical
 * riser when the wiring goes from the panel). A riser is a device of the kind `crise` on each of the two neighbouring levels, in line on the
 * plan (`RL_TOL`): the lower one has `ud = 1` («up»), the upper one `ud = -1`. A cable route ends in the riser of its own floor (the route
 * `from` / `to` is the riser, like a box) and goes on from the riser of the other floor. The pair is made by one placement (the other half
 * is added to the neighbour level together with a sleeve in the slab, `rlinkPierce`).
 * What the riser gives: the vertical of the cable (the slab and the difference of the heights of the two routes — added to the length of
 * the cable that comes to the lower riser, `criseExtra`), the pass of the cable through the slab (a sleeve — the check «level-risers»), the
 * vertical tube in 3D (continuous with the axes of both routes), the way of the flow through the slab (wire-flow.js).
 * The numbers are read from the elements of the levels without swapping a level in (`criseLevelEnts`): the lengths and the 3D can be asked
 * from inside the build of another level.
 */
import { S, ensureLayer } from '../../core/document.js';
import { C, ctx } from '../../core/env.js';
import { P, add, dist, mul, nrm, segPt, sub } from '../../core/geom.js';
import { afterAdd, changed } from '../../core/history.js';
import { MB } from '../../core/mesh.js';
import { XT } from '../../core/xt.js';
import { LV, RL_TOL, WLVKEEP, lvCur, lvNeighbour, lvPush, rlinkLevels, rlinkPierce } from '../building/index.js';
import { DEVK } from '../routing/index.js';
import { esc, escNum, log } from '../uikit/index.js';
import { w2s } from '../view2d/index.js';
import { meshGroup } from '../view3d/index.js';
import { clipAxisOff } from './conduit-clips.js';
import { cableOD, gofraFor, routeZ } from './index.js';

/** The cable the riser is made for when no route comes to it yet: the cable of the first group of the panel, else the usual one. */
const CRISE_CABLE = '3×2,5';

DEVK.crise = {
  f: 'eq',
  n: 'Переход кабельной трассы между этажами',
  kw: 'Переход этажей',
  mount: 'ceil',
  pw: 0,
  noZ: true
};

/**
 * The elements of a level by its id, whatever level is swapped in now: the open one while another level is looked at (the 3D of other
 * levels, the specification) lives in `WLVKEEP`, the swapped-in one — in `S.ents`.
 * @param {number} id level id
 * @returns {object[]} elements (a reference, not a copy)
 */
function criseLevelEnts(id) {
  const L = LV();
  if (id === lvCur().id) return S.ents;
  if (id === L.cur) return WLVKEEP || S.ents;
  return L.ents[id] || [];
}
/** The level (a record of `LV().list`) that holds the element, or null. */
function levelOf(e) {
  return LV().list.find(l => criseLevelEnts(l.id).includes(e)) || null;
}
/** Whether the element is a riser of the cable routes. */
const isCrise = e => !!e && e.type === 'dev' && e.kind === 'crise';
/**
 * The riser on the neighbouring level that makes a pair with the riser `d` (the opposite direction, in line on the plan).
 * @param {object} d riser
 * @returns {{lv:object, d:object}|null} the level and the riser, or null
 */
function criseMate(d) {
  const lv = levelOf(d);
  if (!lv) return null;
  const nb = lvNeighbour(lv.id, d.ud === -1 ? -1 : 1);
  if (!nb) return null;
  const m = criseLevelEnts(nb.id).find(x => isCrise(x) && x.ud === -d.ud && dist(x.p, d.p) <= RL_TOL);
  return m ? { lv: nb, d: m } : null;
}
/**
 * The pair of a riser: the lower half and the upper half with their levels, or null while there is no neighbour.
 * @param {object} d riser (either half)
 * @returns {{lo:{lv:object,d:object}, up:{lv:object,d:object}}|null}
 */
export function crisePair(d) {
  const m = criseMate(d),
    lv = levelOf(d);
  if (!m || !lv) return null;
  const me = { lv, d };
  return d.ud === -1 ? { lo: m, up: me } : { lo: me, up: m };
}
/** The routes that end in the riser on its level (the wires `from` / `to` it). */
function criseWires(side) {
  return criseLevelEnts(side.lv.id)
    .filter(w => w.type === 'wire' && (w.from === side.d.id || w.to === side.d.id))
    .sort((a, b) => a.id - b.id);
}
/**
 * The height of the axis of the cable at the riser, mm in the coordinates of its level: the axis of the route that comes to it (the first
 * by number), else the default axis behind the ceiling of that level.
 * @param {{lv:object,d:object}} side one half of the pair
 * @returns {number}
 */
function criseAxisZ(side) {
  const ents = criseLevelEnts(side.lv.id);
  const w = criseWires(side)[0];
  if (w) return routeZ(w, ents);
  const gof = gofraFor(CRISE_CABLE);
  const hi = S.ceil - clipAxisOff(gof);
  return hi;
}
/**
 * The vertical of the cable between the two routes of a pair, mm: from the axis of the lower route up through the slab to the axis of the
 * upper one (the thickness of the slab is a part of it, `slab`).
 * @param {{lo:{lv:object,d:object}, up:{lv:object,d:object}}} pr pair
 * @returns {{zLo:number, zUp:number, k:number, len:number, slab:number, slabBot:number, slabTop:number}} heights in the coordinates of the lower level
 */
function criseVertical(pr) {
  const H = rlinkLevels(pr.lo.lv, pr.up.lv);
  const zLo = criseAxisZ(pr.lo),
    zUp = criseAxisZ(pr.up) + H.floorUp;
  return {
    zLo,
    zUp,
    k: H.floorUp,
    len: Math.max(0, zUp - zLo),
    slab: H.slabTop - H.slabBot,
    slabBot: H.slabBot,
    slabTop: H.slabTop
  };
}
/**
 * The length that the vertical adds to a cable route: the route of a group that comes to the lower riser carries it (the first of that
 * group by number, so that the vertical is counted once per cable: every group has its own cable through the slab). 0 for any other route.
 * @param {object} w cable route
 * @returns {number} mm
 */
export function criseExtra(w) {
  if (w.type !== 'wire') return 0;
  for (const id of [w.to, w.from]) {
    const d = id != null ? S.ents.find(x => x.id === id) : null;
    if (!isCrise(d) || d.ud !== 1) continue;
    const pr = crisePair(d);
    if (!pr) continue;
    const first = criseWires(pr.lo).find(x => x.group === w.group);
    if (first === w) return criseVertical(pr).len;
  }
  return 0;
}
/** Whether a vent shaft of either level of the pair contains the point: the cable goes in its channel, the shaft makes the hole itself. */
function inShaft(pr, p) {
  return [pr.lo.lv, pr.up.lv].some(l => criseLevelEnts(l.id).some(e => e.type === 'vshaft' && XT.vshaft.inside(e, p)));
}
/** Whether the slab over the lower level has a sleeve (a hole) at the riser, or a shaft goes through it there. */
function criseHole(pr) {
  return (
    inShaft(pr, pr.up.d.p) ||
    criseLevelEnts(pr.up.lv.id).some(
      e =>
        e.type === 'shole' &&
        dist(e.p, pr.up.d.p) <= Math.max(RL_TOL, (e.shape === 'round' ? e.d : Math.min(e.w, e.h)) / 2)
    )
  );
}
/** Whether a channel set by the user (a shaft or a hole that the program did not make itself) takes the riser. */
function criseOwnChannel(pr) {
  return (
    inShaft(pr, pr.up.d.p) ||
    criseLevelEnts(pr.up.lv.id).some(
      e =>
        e.type === 'shole' &&
        !e.autoSleeve &&
        dist(e.p, pr.up.d.p) <= Math.max(RL_TOL, (e.shape === 'round' ? e.d : Math.min(e.w, e.h)) / 2)
    )
  );
}
/**
 * The vertical piece of the flow of the lower riser, for the flow path of a group: points of the cable from the axis of the lower route to
 * the axis of the upper one in the coordinates of the lower level, or null.
 * @param {object} d lower riser
 * @returns {number[][]|null}
 */
export function criseFlowPts(d) {
  const pr = d.ud === 1 ? crisePair(d) : null;
  if (!pr) return null;
  const v = criseVertical(pr);
  return [
    [d.p.x, d.p.y, v.zLo],
    [d.p.x, d.p.y, v.zUp]
  ];
}

/* ---------- the pair is made by one placement ---------- */
/**
 * Adds the other half of a riser `e` to the neighbour level `nb` (in line on the plan, the opposite direction) and the sleeve in the slab
 * (it belongs to the upper level).
 * @param {object} e riser already on its level `lv` (with `ud`)
 * @param {object} lv its level
 * @param {object} nb the neighbour level
 * @param {boolean} [pierce] make the sleeve (false where a shaft goes through the slab)
 * @returns {object} the other half
 */
function criseMateAdd(e, lv, nb, pierce = true) {
  const mate = {
    type: 'dev',
    kind: 'crise',
    p: P(e.p.x, e.p.y),
    rot: 0,
    ud: -e.ud,
    layer: e.layer || ensureLayer('Электрика')
  };
  if (e.noCh) mate.noCh = true;
  lvPush(nb.id, mate);
  // the sleeve in the slab between the two floors (it belongs to the upper level)
  if (pierce) {
    const h = rlinkPierce(e.ud === 1 ? nb.id : lv.id, e.p, { d: gofraFor(CRISE_CABLE) });
    if (e.auto) h.autoSleeve = true;
  }
  return mate;
}
afterAdd(e => {
  if (!isCrise(e) || e.ud != null) return;
  const lv = levelOf(e);
  const up = lv && lvNeighbour(lv.id, 1),
    dn = lv && lvNeighbour(lv.id, -1);
  if (!lv || (!up && !dn)) {
    log('Переход этажей нужен на проекте с несколькими этажами: добавьте этаж', true);
    return;
  }
  e.ud = up ? 1 : -1;
  const nb = up || dn;
  criseMateAdd(e, lv, nb);
  changed();
  log(`Переход этажей: пара на этаже «${nb.n}» и гильза в плите`);
}, 62);

/* ---------- the channel between two floors for the auto wiring ---------- */
/**
 * Where the cable of the auto wiring goes from the floor `lv` to the neighbour floor `nb`: the nearest to `from` of the channels the project
 * already has — a riser pair of the two levels, a hole in the slab (`shole`, not made for another system), a vent shaft (`vshaft`);
 * where there is none, the wall of `lv` nearest to `from` (the point is beside the point of the wall, aside from the panel) with
 * `noCh` set — the check then asks the user to set a channel.
 * @param {object} lv level of the panel (a record of `LV().list`)
 * @param {object} nb the neighbouring level (the floor above or below)
 * @param {{x:number,y:number}} from the panel
 * @returns {{p:{x:number,y:number}, src:'riser'|'shole'|'vshaft'|'wall', d:object|null}} the point on the plan; `d` — the riser of `lv` when it exists
 */
export function criseChannel(lv, nb, from) {
  const dir = nb.z > lv.z ? 1 : -1,
    upLv = dir === 1 ? nb : lv;
  const md = p => Math.abs(p.x - from.x) + Math.abs(p.y - from.y);
  const c = [];
  for (const d of criseLevelEnts(lv.id))
    if (isCrise(d) && d.ud === dir && crisePair(d)) c.push({ p: d.p, src: 'riser', d });
  for (const e of criseLevelEnts(upLv.id))
    if (e.type === 'shole' && e.rlk == null && !e.autoSleeve) c.push({ p: e.p, src: 'shole', d: null });
  for (const l of [lv, nb])
    for (const e of criseLevelEnts(l.id))
      if (e.type === 'vshaft') {
        const pl = XT.vshaft.sample(e);
        if (pl && pl.length)
          c.push({
            p: P(pl.reduce((a, q) => a + q.x, 0) / pl.length, pl.reduce((a, q) => a + q.y, 0) / pl.length),
            src: 'vshaft',
            d: null
          });
      }
  if (c.length) return c.sort((a, b) => md(a.p) - md(b.p))[0];
  // no channel in the project: beside the panel at the nearest wall
  let best = null;
  for (const w of criseLevelEnts(lv.id))
    if (w.type === 'wall') {
      const q = segPt(w.a, w.b, from),
        dd = dist(q, from);
      if (!best || dd < best.dd) best = { w, q, dd };
    }
  if (!best) return { p: P(from.x + 500, from.y), src: 'wall', d: null };
  const { w, q } = best;
  const t = nrm(sub(w.b, w.a)),
    n0 = P(-t.y, t.x);
  const side = (from.x - q.x) * n0.x + (from.y - q.y) * n0.y >= 0 ? 1 : -1;
  let p = add(q, mul(n0, side * ((w.th || 200) / 2 + 100)));
  // aside from the panel along the wall, to the longer part of the wall
  const along = add(p, mul(t, (dist(q, w.a) >= dist(q, w.b) ? -1 : 1) * 500));
  if (dist(along, w.a) + dist(along, w.b) <= dist(w.a, w.b) + 1) p = along;
  return { p, src: 'wall', d: null };
}
/**
 * The riser of the auto wiring on the level `lv` at the channel `ch` (found by `criseChannel`): the existing one or a new pair with the
 * sleeve (where a shaft goes through the slab — without it). A pair made on a wall point is marked `noCh`.
 * @param {object} lv level of the panel
 * @param {object} nb the neighbouring level
 * @param {{p:object, src:string, d:object|null}} ch the channel
 * @returns {object} the riser of `lv`
 */
export function criseEnsure(lv, nb, ch) {
  if (ch.d) return ch.d;
  const e = {
    type: 'dev',
    kind: 'crise',
    p: P(ch.p.x, ch.p.y),
    rot: 0,
    ud: nb.z > lv.z ? 1 : -1,
    auto: true,
    layer: ensureLayer('Электрика')
  };
  if (ch.src === 'wall') e.noCh = true;
  lvPush(lv.id, e);
  criseMateAdd(e, lv, nb, ch.src !== 'vshaft');
  return e;
}

/* ---------- the checks ---------- */
/**
 * The issues of the risers of the open level for the check rule «level-risers»: a riser without its pair, a pair without a sleeve in the
 * slab, a consumer on a floor without a panel and without a riser.
 * @param {(e:object,lvl:string,msg:string,p?:object)=>void} add the reporter of the checks
 */
export function criseIssues(add) {
  const cur = lvCur();
  for (const d of S.ents.filter(isCrise)) {
    const pr = crisePair(d);
    if (!pr) {
      add(d, 'warn', 'Переход этажей без пары: на соседнем этаже в этой точке нет второй половины перехода.', d.p);
      continue;
    }
    if (d.ud === 1 && !criseHole(pr))
      add(d, 'warn', 'Проход кабеля через плиту: в перекрытии над переходом нет гильзы (отверстия).', d.p);
    if (d.ud === 1 && d.noCh && !criseOwnChannel(pr))
      add(
        d,
        'warn',
        'Нет канала между этажами: кабель проложен по стене у щита — задайте канал (шахту, отверстие в перекрытии) и перенесите переход.',
        d.p
      );
  }
  const L = LV();
  if (L.list.length < 2) return;
  const hasPanel = id => criseLevelEnts(id).some(e => e.type === 'dev' && e.kind === 'panel');
  if (hasPanel(cur.id) || S.ents.some(isCrise)) return;
  if (!L.list.some(l => l.id !== cur.id && hasPanel(l.id))) return;
  const d = S.ents.find(e => e.type === 'dev' && e.group != null && e.kind !== 'panel');
  if (d) add(d, 'warn', 'Потребитель на другом этаже: нет перехода трассы между этажами.', d.p);
}

/* ---------- the plan symbol, the 3D, the property panel ---------- */
DEVK.crise.draw = (e, { p, col }) => {
  const s = w2s(p),
    r = 9;
  const pr = crisePair(e);
  ctx.save();
  ctx.strokeStyle = pr ? col : C.warn || '#d98a00';
  ctx.fillStyle = col;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(s.x, s.y, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = '600 11px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const lv = levelOf(e),
    nb = lv && lvNeighbour(lv.id, e.ud === -1 ? -1 : 1);
  const grp = [
    ...new Set(
      criseWires({ lv, d: e })
        .map(w => w.group)
        .filter(g => g != null)
    )
  ].sort((a, b) => a - b);
  ctx.fillText(
    `${e.ud === -1 ? '↓' : '↑'} ${nb ? nb.n : '?'}${grp.length ? ' · гр. ' + grp.join(', ') : ''}`,
    s.x + r + 3,
    s.y
  );
  ctx.restore();
};
/** The cache key of the 3D of a riser: its pair and the heights it joins. */
DEVK.crise.k3 = e => {
  const pr = crisePair(e);
  if (!pr) return 0;
  const v = criseVertical(pr);
  return [e.ud, Math.round(v.zLo), Math.round(v.zUp), Math.round(v.k), criseHole(pr) ? 1 : 0];
};
DEVK.crise.mesh = e => {
  const mb = MB();
  const pr = crisePair(e);
  const r = cableOD(CRISE_CABLE) / 2;
  if (pr) {
    const v = criseVertical(pr);
    mb.tag('Переход кабеля между этажами');
    if (e.ud === 1) {
      mb.cyl(0, 0, v.zLo, v.zUp, r, '#2f6f4f', 16);
      mb.cyl(0, 0, v.slabBot, v.slabTop, r + 8, '#c9a227', 20, 0.55);
    } else {
      // the upper half: the stub from the floor of this level up to the axis of its route (the tube of the lower half passes the slab)
      const lvU = pr.up.lv,
        z0 = lvU.top ?? -80;
      mb.cyl(0, 0, z0, Math.max(z0 + 1, v.zUp - v.k), r * 0.9, '#2f6f4f', 16);
    }
  } else mb.cyl(0, 0, 0, 200, r, '#d98a00', 12);
  return meshGroup(mb.meshes(), { edges: false });
};
/**
 * The property panel of a riser (DEVK.crise.panel): the pair, the vertical of the cable, the sleeve in the slab.
 * @param {object} e riser
 * @returns {string} html
 */
DEVK.crise.panel = e => {
  const pr = crisePair(e);
  if (!pr) return '<div class="hint">Пары на соседнем этаже нет — поставьте переход на этаже выше или ниже.</div>';
  const v = criseVertical(pr);
  return `<div class="hint">Нижняя половина — «${esc(pr.lo.lv.n)}», верхняя — «${esc(pr.up.lv.n)}». Вертикаль кабеля ${escNum(Math.round(v.len))} мм (в том числе плита ${escNum(Math.round(v.slab))} мм), трасса нижнего этажа на ${escNum(Math.round(v.zLo))} мм, верхнего — на ${escNum(Math.round(v.zUp - v.k))} мм от пола своего этажа. Гильза в плите: ${criseHole(pr) ? 'есть' : 'нет'}.</div>`;
};
