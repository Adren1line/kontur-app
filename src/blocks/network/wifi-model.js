/**
 * blocks/network/wifi-model
 *
 * Radio propagation model of the network block. Repeaters and mesh nodes by Wi-Fi are relays: they radiate only when they hear a working source well enough (resolveRelays), the speed behind them is capped. The scene is the walls of the current level (layers of the wall type → attenuation, thickness along the ray, doors and windows
 * in their openings), the sources are the radios of the net devices (the other levels count through the floor slab). Signal = EIRP − PL(d) − obstacles, where
 * PL(d) = 20·log10(f MHz) + N·log10(d m) − 28 (ITU-R P.1238, residential). The scene is cached by a signature of its inputs (walls, openings, devices), not by a call.
 */
import { S, documentState, visible } from '../../core/document.js';
import { query } from '../../core/query.js';
import { computeType, typeOf, wallInfo } from '../building/index.js';
import { climHooks } from '../routing/index.js';
import {
  BANDS,
  FLOOR_CLUTTER,
  FRAME_LOSS,
  LAYER_LOSS,
  SLAB_LOSS,
  WALL_MAX,
  netBands,
  netEirp,
  netModel,
  netRelayMin,
  netShare,
  pathLoss,
  rateAt
} from './net-data.js';

/** Attenuation of a wall type at 5 GHz as { A0: constant part, A1: part proportional to the path in the wall }, dB. */
function layersLoss(w) {
  const t = typeOf(w);
  const layers = t ? computeType(t).layers : [{ cls: 'block', th: +w.th || 200 }];
  let A0 = 0,
    A1 = 0;
  for (const l of layers) {
    const L = LAYER_LOSS[l.cls] || LAYER_LOSS.block;
    A0 += L.c + (l.frame ? FRAME_LOSS : 0);
    A1 += L.k * (+l.th || 0);
  }
  return { A0, A1 };
}
/** Attenuation of a door / window / opening at 5 GHz, dB. */
function openingLoss(o) {
  const c = o.cfg || {};
  const lowE = /i|И/.test(String(c.glass || ''));
  const by = {
    opening: () => 0,
    door: () => (c.mode === 'entry' ? 14 : 3),
    window: () => (c.kind === 'alu' ? 4 : 3) + (lowE ? 8 : 0)
  };
  return (by[o.type] || by.door)();
}
let SIG = { ver: -1, sig: '' };
/** Signature of everything the signal depends on (memoised per document version). */
export function sceneSig() {
  if (SIG.ver === documentState.docVer) return SIG.sig;
  const walls = query('wall').map(w => [w.id, w.a.x, w.a.y, w.b.x, w.b.y, w.th, w.wt, w.z, w.h]);
  const used = new Set(walls.map(w => w[6]));
  const ops = query(['door', 'window', 'opening']).map(o => [
    o.type,
    o.host,
    o.t,
    o.w,
    o.h,
    o.sill,
    o.cfg && [o.cfg.mode, o.cfg.glass, o.cfg.kind]
  ]);
  const lv =
    S.x && S.x.lv && S.x.lv.list && S.x.lv.list.length > 1
      ? [
          S.x.lv.cur,
          S.x.lv.list,
          Object.entries(S.x.lv.ents || {}).map(([k, a]) => [k, a.filter(e => e.type === 'net')])
        ]
      : 0;
  const sig = JSON.stringify([walls, ops, S.wtypes.filter(t => used.has(t.id)), query('net', e => visible(e)), lv]);
  SIG = { ver: documentState.docVer, sig };
  return sig;
}
let SC = null;
/** The scene of the current level: [{ id, ax, ay, bx, by, L, nx, ny, th, z0, z1, A0, A1, ops: [{ s0, s1, z0, z1, L, t (type of the opening) }], bbox }]; cached by sceneSig. */
export function wifiScene() {
  const sig = sceneSig();
  if (SC && SC.sig === sig) return SC.scene;
  const walls = [];
  for (const w of query('wall')) {
    if (!w.a || !w.b) continue;
    const wi = wallInfo(w);
    const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y);
    if (L < 1) continue;
    const z0 = +w.z || 0;
    const { A0, A1 } = layersLoss(w);
    walls.push({
      id: w.id,
      ax: w.a.x,
      ay: w.a.y,
      bx: w.b.x,
      by: w.b.y,
      L,
      nx: -(w.b.y - w.a.y) / L,
      ny: (w.b.x - w.a.x) / L,
      th: +w.th || 100,
      z0,
      z1: z0 + (+w.h || S.ceil || 2700),
      A0,
      A1,
      x0: Math.min(w.a.x, w.b.x) - 1,
      x1: Math.max(w.a.x, w.b.x) + 1,
      y0: Math.min(w.a.y, w.b.y) - 1,
      y1: Math.max(w.a.y, w.b.y) + 1,
      ops: wi.ops.map(({ o, s0, s1 }) => ({
        s0,
        s1,
        z0: z0 + (+o.sill || 0),
        z1: z0 + (+o.sill || 0) + (+o.h || 0),
        L: openingLoss(o),
        t: o.type
      }))
    });
  }
  const scene = { walls };
  SC = { sig, scene };
  return scene;
}
/** Levels sorted by elevation with the index of the current one: { list, ci }, or null when the project has one level. */
function levelsInfo() {
  const lv = S.x && S.x.lv;
  if (!lv || !lv.list || lv.list.length < 2) return null;
  const list = lv.list.slice().sort((a, b) => a.z - b.z);
  return {
    list,
    ci: Math.max(
      0,
      list.findIndex(l => l.id === lv.cur)
    ),
    ents: lv.ents || {}
  };
}
/** Attenuation of the floor slabs between two levels (indexes of the sorted list) at 5 GHz, dB: the slab of every upper level in between + the clutter, 0 on one level. */
function slabLoss(la, lb, info) {
  if (la === lb || !info) return 0;
  let s = FLOOR_CLUTTER;
  for (let i = Math.min(la, lb) + 1; i <= Math.max(la, lb); i++)
    s += SLAB_LOSS.c + SLAB_LOSS.k * (+info.list[i].slab || 200);
  return s;
}
/** Elements `net` of other levels with their vertical offset: [{ e, dz (mm, + above), li (level index) }]. */
function otherLevels() {
  const info = levelsInfo();
  if (!info) return [];
  const cur = info.list[info.ci];
  const out = [];
  info.list.forEach((l, i) => {
    if (i === info.ci) return;
    for (const e of info.ents[l.id] || []) if (e.type === 'net' && e.p) out.push({ e, dz: l.z - cur.z, li: i });
  });
  return out;
}
let NODES = null;
/** Radiating devices of every level as nodes: [{ id, e, name, kind, x, y, z, li, other, eirp, std, bands, min (relay threshold or null), share }]; cached by sceneSig. */
function radioNodes() {
  const sig = sceneSig();
  if (NODES && NODES.sig === sig) return NODES.list;
  const info = levelsInfo(),
    ci = info ? info.ci : 0;
  const mk = (e, dz, li, other) => ({
    id: e.id,
    e,
    name: e.label || netModel(e).n,
    kind: e.kind,
    x: e.p.x,
    y: e.p.y,
    z: (+e.z || 0) + dz,
    li,
    other,
    eirp: netEirp(e),
    std: e.std || netModel(e).std,
    bands: netBands(e),
    min: netRelayMin(e),
    share: netShare(e)
  });
  const list = [];
  for (const e of query('net', e => visible(e) && e.p)) if (netBands(e).length) list.push(mk(e, 0, ci, false));
  for (const o of otherLevels()) if (netBands(o.e).length) list.push(mk(o.e, o.dz, o.li, true));
  NODES = { sig, list };
  RL = null;
  return list;
}
/** Level (dBm) that a source node s gives at the point of node r (a relay): walls count when both are on the current level, slabs when the levels differ. */
function linkRx(scene, s, band, r, info) {
  const d = Math.hypot(r.x - s.x, r.y - s.y, r.z - s.z) / 1000;
  const cur = info ? info.ci : 0;
  const obs = s.li === r.li && s.li === cur ? obstacles(scene, s.x, s.y, s.z, r.x, r.y, r.z) : 0;
  return s.eirp - pathLoss(band, d) - (obs + slabLoss(s.li, r.li, info)) * BANDS[band].k;
}
/** Bands a relay tries for its uplink, the preferred first: the fast ones carry more, 2,4 is the fallback. */
const UP_ORDER = ['5', '6', '2.4'];
let RL = null;
/**
 * Resolves the relays (repeaters, mesh nodes by Wi-Fi) one after another: a relay hears the best of the radios that already work on a band (the preferred band first) and relays when the level
 * is not below its threshold; the best-heard one goes first, so a chain is counted from the source outwards and never in a circle. Returns Map id → { state: 'root' | 'ok' | 'weak' | 'none',
 * rx (dBm heard), band, parent (node), hops, cap (Mbit/s that the backhaul gives to its clients; Infinity for a root) }.
 */
function resolveRelays() {
  const nodes = radioNodes();
  if (RL && RL.nodes === nodes) return RL.map;
  const scene = wifiScene(),
    info = levelsInfo();
  const map = new Map(),
    done = [];
  let pend = [];
  for (const n of nodes.slice().sort((a, b) => (a.id > b.id ? 1 : -1))) {
    if (n.min == null) {
      map.set(n.id, { state: 'root', rx: null, band: null, parent: null, hops: 0, cap: Infinity });
      done.push(n);
    } else pend.push(n);
  }
  /** Best (preferred band that works) and best-any hearing of a relay among the working radios. */
  const hear = r => {
    let any = null,
      good = null;
    for (const band of UP_ORDER) {
      if (!r.bands.includes(band)) continue;
      let b = null;
      for (const s of done) {
        if (s.id === r.id || !s.bands.includes(band)) continue;
        const v = linkRx(scene, s, band, r, info);
        if (!b || v > b.v) b = { v, band, s };
      }
      if (!b) continue;
      if (!any || b.v > any.v) any = b;
      if (!good && b.v >= r.min) good = b;
    }
    return { any, good };
  };
  for (;;) {
    let pick = null;
    for (const r of pend) {
      const h = hear(r).good;
      if (h && (!pick || h.v > pick.h.v)) pick = { r, h };
    }
    if (!pick) break;
    const { r, h } = pick;
    const up = map.get(h.s.id);
    const link = rateAt(h.v, h.band, r.std, h.s.std);
    map.set(r.id, {
      state: 'ok',
      rx: h.v,
      band: h.band,
      parent: h.s,
      hops: up.hops + 1,
      cap: Math.min(link, up.cap) * r.share
    });
    done.push(r);
    pend = pend.filter(x => x !== r);
  }
  for (const r of pend) {
    const a = hear(r).any;
    map.set(r.id, {
      state: a && a.v >= -85 ? 'weak' : 'none',
      rx: a ? a.v : null,
      band: a ? a.band : null,
      parent: a ? a.s : null,
      hops: 0,
      cap: 0
    });
  }
  RL = { nodes, map };
  return map;
}
/** Relay state of a device: { state, rx, band, parent, hops, cap } (a root radio: state 'root'), or null for a device without radio / on no level. */
export function wifiRelay(e) {
  return resolveRelays().get(e.id) || null;
}
const srcCache = new Map();
/** Radiating sources on a band: [{ id, name, kind, rep (served through a wireless backhaul), x, y, z, eirp, extra (dB at 5 GHz), other, std, cap (Mbit/s behind it), hops }]; relays without reception are left out; cached with the scene. */
export function wifiSources(band) {
  const sig = sceneSig();
  const c = srcCache.get(band);
  if (c && c.sig === sig) return c.list;
  const rl = resolveRelays(),
    info = levelsInfo();
  const list = [];
  for (const n of radioNodes()) {
    if (!n.bands.includes(band)) continue;
    const r = rl.get(n.id);
    if (!r || (r.state !== 'root' && r.state !== 'ok')) continue;
    list.push({
      id: n.id,
      name: n.name,
      kind: n.kind,
      rep: n.min != null,
      x: n.x,
      y: n.y,
      z: n.z,
      eirp: n.eirp,
      extra: n.other ? slabLoss(n.li, info.ci, info) : 0,
      other: n.other,
      std: n.std,
      cap: r.cap,
      hops: r.hops
    });
  }
  srcCache.set(band, { sig, list });
  return list;
}
const HT = [],
  HL = [],
  HW = [],
  HH = [];
/** Obstacles between a point and a cell (dB at 5 GHz): walls crossed by the ray with the angle of incidence, openings instead of the wall where the ray passes them. */
function obstacles(scene, sx, sy, sz, x, y, z) {
  const dx = x - sx,
    dy = y - sy,
    len = Math.hypot(dx, dy);
  if (len < 1) return 0;
  const minx = Math.min(sx, x),
    maxx = Math.max(sx, x),
    miny = Math.min(sy, y),
    maxy = Math.max(sy, y);
  let n = 0;
  for (const w of scene.walls) {
    if (w.x1 < minx || w.x0 > maxx || w.y1 < miny || w.y0 > maxy) continue;
    const ex = w.bx - w.ax,
      ey = w.by - w.ay;
    const den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-9) continue;
    const qx = w.ax - sx,
      qy = w.ay - sy;
    const t = (qx * ey - qy * ex) / den,
      u = (qx * dy - qy * dx) / den;
    if (t <= 0 || t >= 1 || u < 0 || u > 1) continue;
    const zc = sz + (z - sz) * t;
    if (zc < w.z0 || zc > w.z1) continue;
    const s = u * w.L;
    let L = -1;
    for (const o of w.ops)
      if (s >= o.s0 && s <= o.s1 && zc >= o.z0 && zc <= o.z1) {
        L = o.L;
        break;
      }
    if (L < 0) {
      const cos = Math.abs(dx * w.nx + dy * w.ny) / len;
      L = Math.min(WALL_MAX, w.A0 + w.A1 * Math.min(2, 1 / Math.max(cos, 0.5)));
    }
    HT[n] = t;
    HL[n] = L;
    HW[n] = w.id;
    HH[n] = w.th;
    n++;
  }
  // two walls meeting at a corner are crossed at one point: count the heavier one
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++)
      if (HW[i] !== HW[j] && HL[i] > 0 && HL[j] > 0 && Math.abs(HT[i] - HT[j]) * len < Math.max(HH[i], HH[j]) * 0.6) {
        if (HL[i] >= HL[j]) HL[j] = 0;
        else HL[i] = 0;
      }
  let sum = 0;
  for (let i = 0; i < n; i++) sum += HL[i];
  return sum;
}
/** Signal (dBm) of one source at a point (x, y) of height z on a band. */
function signalFrom(scene, s, band, x, y, z) {
  const d = Math.hypot(x - s.x, y - s.y, z - s.z) / 1000;
  const obs = s.other ? 0 : obstacles(scene, s.x, s.y, s.z, x, y, z);
  return s.eirp - pathLoss(band, d) - (obs + s.extra) * BANDS[band].k;
}
/** The best signal at a point: { v (dBm), k (index in srcs), s (source), sp (Mbit/s through the best-level source), spb (the best rate of all), kb (its source) }; v = −120 when there is no source. */
export function bestAt(scene, srcs, band, x, y, z) {
  let v = -120,
    k = -1,
    sp = 0,
    spb = 0,
    kb = -1;
  for (let i = 0; i < srcs.length; i++) {
    const q = signalFrom(scene, srcs[i], band, x, y, z);
    const r = Math.min(rateAt(q, band, srcs[i].std), srcs[i].cap);
    if (q > v) {
      v = q;
      k = i;
      sp = r;
    }
    if (r > spb) {
      spb = r;
      kb = i;
    }
  }
  return { v, k, s: k >= 0 ? srcs[k] : null, sp, spb, kb };
}
/** Wi-Fi level (dBm) of the best source of a band at a point of the current level (x, y, z in mm), or null when the band has no source; the client side of a Wi-Fi camera. */
export function netWifiLevel(band, x, y, z) {
  const srcs = wifiSources(band);
  return srcs.length ? bestAt(wifiScene(), srcs, band, x, y, z).v : null;
}
/** Level at which a place for a relay counts as «good» (the strong end of the recommended place), dBm. */
const RELAY_SPOT = -65;
/**
 * A better place for a relay that does not work (weak or no reception): the point on the line from the best radio it hears towards its present place where the
 * reception falls to about −65 dBm (the farthest point from the source that still has it). snap(p) may move the point to a wall (an outlet); it is kept only if the relay still works there.
 * Returns { p, v (dBm there), from (name of the source), band } or null (the relay works, no source, the source or the relay is on another level, no point reaches −65 dBm).
 */
export function relaySpot(e, snap) {
  const r = wifiRelay(e);
  if (!r || r.state === 'ok' || r.state === 'root' || !r.parent) return null;
  const me = radioNodes().find(n => n.id === e.id),
    s = r.parent;
  if (!me || me.other || s.other) return null;
  const scene = wifiScene(),
    info = levelsInfo();
  const L = Math.hypot(me.x - s.x, me.y - s.y);
  let best = null;
  for (let d = 300; d < L; d += 100) {
    const t = d / L,
      q = { x: s.x + (me.x - s.x) * t, y: s.y + (me.y - s.y) * t, z: me.z, li: me.li };
    const v = linkRx(scene, s, r.band, q, info);
    if (v >= RELAY_SPOT) best = { p: { x: q.x, y: q.y }, v };
    else if (best) break;
  }
  if (!best) return null;
  const sp = snap ? snap(best.p) : null;
  if (sp) {
    const v = linkRx(scene, s, r.band, { x: sp.x, y: sp.y, z: me.z, li: me.li }, info);
    if (v >= me.min) best = { p: { x: sp.x, y: sp.y }, v };
  }
  return { ...best, from: s.name, band: r.band };
}
/** What a relay hears from its parent: { v, s (source: name, …), band, state, hops }, or null for a root radio or when it hears nothing. Kept for the checks and the panel. */
function uplinkOf(e) {
  const r = wifiRelay(e);
  if (!r || r.state === 'root' || !r.parent) return null;
  return { v: r.rx, s: r.parent, band: r.band, state: r.state, hops: r.hops };
}
/** Wi-Fi level at a point for the climate machines (2,4 GHz — their modules): dBm, or null when the project has no radios (routing: climHooks.wifiAt). */
climHooks.wifiAt = (x, y, z) => {
  const srcs = wifiSources('2.4');
  return srcs.length ? bestAt(wifiScene(), srcs, '2.4', x, y, z).v : null;
};
