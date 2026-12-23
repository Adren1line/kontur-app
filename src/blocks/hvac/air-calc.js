/**
 * blocks/hvac/air-calc
 *
 * Design calculations for ventilation and air conditioning (simplified engineering models):
 * - air exchange per room by the norms (per person for living rooms, fixed exhaust for kitchens and bathrooms,
 *   air changes for wardrobes) against the terminals actually placed; the balance of the flat;
 * - cooling load of a room: sun through glazing by orientation, conduction of glazing / walls / roof, people,
 *   lighting and appliances, fresh air; the air conditioner it needs and the check of placed units;
 * - duct network of a system: graph from the source (air handling unit, fan, ducted AC) to the terminals, flows
 *   summed along the tree, section selection by velocity limits and the ceiling void, friction (Altshul) and local
 *   losses, the critical path and the pressure the unit must develop, branches that need a balancing damper;
 * - noise at a terminal by its face velocity, against the room limit.
 * Norms are defaults the project can change (S.vent.norm).
 */
import { migrate } from '../../app/migrate.js';
import { S, documentState, visible } from '../../core/document.js';
import {
  P,
  add,
  cross,
  dist,
  dot,
  fmtNum,
  inPoly,
  mid,
  mul,
  nrm,
  plural,
  polyArea,
  segPt,
  sub
} from '../../core/geom.js';
import { changed, pushUndo } from '../../core/history.js';
import { entsSplice, newId } from '../../core/model-api.js';
import { query, queryAny } from '../../core/query.js';
import {
  LV,
  byId,
  ceilOutline,
  hosted,
  isArched,
  lvCur,
  lvEntsOf,
  opArea,
  opInfo,
  rlinkList,
  wallInfo
} from '../building/index.js';
import { HEAT_CITY, heatCfg, wallU, winU } from '../heating/index.js';
import { DEVK, VKCOL, VKCOL_OLD, ductArea, ductBends, flowHooks, plen, sizeWH, sysOf } from '../routing/index.js';
import { acCap, acDim, acMachine } from './air-conditioners.js';
import {
  AF_VREC,
  afArea,
  afBalance,
  afCapacity,
  afDyn,
  afFanCurve,
  afRecSection,
  afSeg,
  afVel,
  afZetaBend,
  afZetaPart,
  afZetaReducer,
  afZetaTee,
  afZetaTerm
} from './air-flow.js';
import { hvDim, hvLabel, hvMachine, plenSlot } from './air-units.js';
import { hvacClashes } from './hvac-clash.js';
import { RF_KIND, isRF, rfAreas } from './rect-fittings.js';
import { ductVertEnds } from './vent-links.js';

/** Default norms (the ТЗ of the customer: living 30–60 m³/h per person, kitchen 100–150, bathrooms 50–100). */
const AV_NORM = {
  person: 60, // m³/h per person in living rooms
  perM2: 3, // m³/h per m² of a living room when it has less than 20 m² per person
  kitchen: 120, // exhaust of a kitchen, m³/h
  bath: 100, // bathroom with a bath / shower
  wc: 50, // toilet
  ward: 1, // wardrobe, storage, laundry: air changes per hour
  minAch: 0.35, // whole flat, air changes per hour
  vMain: 4, // m/s in mains
  vLeaf: 2.5, // m/s in branches to terminals
  vBed: 2, // m/s in branches to bedrooms
  vFace: 2, // m/s on the face of a grille
  noise: 30, // dB(A) in living rooms
  noiseOther: 35, // dB(A) elsewhere
  eta: 0.75, // heat recovery efficiency of the air handling unit
  tIn: 24, // °C indoor in summer
  dpTerm: 25, // Pa: terminal with its plenum
  hVoid: 0, // mm: ceiling void (0 — from the false ceilings / the slab)
  drop: 350, // mm: false ceiling below the slab where no ceiling is drawn
  shape: 'auto' // 'auto' | 'round' | 'rect'
};
/** Summer design temperature (°C) for the cities of the heating module. */
const AV_TSUM = {
  msk: 28.5,
  spb: 25,
  ekb: 29,
  nsk: 28,
  kzn: 29,
  krd: 33,
  sochi: 30,
  ala: 33,
  ast: 31,
  kzo: 38,
  tash: 37,
  minsk: 27
};
export function avNorm() {
  if (!S.vent) return { ...AV_NORM };
  return { ...AV_NORM, ...(S.vent.norm || {}) };
}
export function avTSum() {
  const n = (S.vent && S.vent.norm) || {};
  if (n.tSum != null && n.tSum !== '') return +n.tSum;
  return AV_TSUM[heatCfg().city] ?? 30;
}
export const avCity = () => (HEAT_CITY[heatCfg().city] || ['—'])[0];

/* ---------- rooms ---------- */
export const AV_KIND = {
  living: 'Жилая',
  bed: 'Спальня',
  kitliv: 'Кухня-гостиная',
  kitchen: 'Кухня',
  bath: 'Ванная / душевая',
  wc: 'Туалет',
  ward: 'Гардеробная / кладовая',
  corr: 'Коридор / холл',
  tech: 'Техническое',
  other: 'Прочее'
};
/** Kind of a room by its name (or z.airT). */
export function avKind(z) {
  if (z.airT && AV_KIND[z.airT]) return z.airT;
  const n = (z.name || '').toLowerCase();
  if (/кухн/.test(n)) return /гостин|столов/.test(n) ? 'kitliv' : 'kitchen';
  if (/туалет|уборн|\bwc\b/.test(n) && !/ванн|душ/.test(n)) return 'wc';
  if (/с\/у|сануз|ванн|душ|постир|прачеч/.test(n)) return 'bath';
  if (/гардер|кладов|хранен/.test(n)) return 'ward';
  if (/корид|холл|прихож|тамбур|лестн/.test(n)) return 'corr';
  if (/тех|котел|котёл|бойлер|щитов/.test(n)) return 'tech';
  if (/спальн|детск/.test(n)) return 'bed';
  if (/гостин|зал|кабинет|комнат|столов|библиот|игров/.test(n)) return 'living';
  return 'other';
}
const avLiving = k => k === 'living' || k === 'bed' || k === 'kitliv';
/** People in a room: set in the room, else by its kind. */
export function avPeople(z) {
  if (z.ppl != null && z.ppl !== '') return +z.ppl;
  const k = avKind(z),
    A = avArea(z),
    n = (z.name || '').toLowerCase();
  if (k === 'bed') return /детск/.test(n) ? 1 : 2;
  if (/кабинет/.test(n)) return 1;
  if (k === 'living' || k === 'kitliv') return Math.max(2, Math.round(A / 20));
  return 0;
}
const avArea = z => Math.abs(polyArea(z.pts)) / 1e6;
/** Underside of the slab above the level, mm from the finished floor. */
export function avSlabU() {
  const lv = lvCur();
  return (lv.h || (S.ceil || 2700) + 300) + (lv.top || 0) - (lv.slab || 200);
}
/** Late hooks set by the air units module (a direct import would make a cycle). */
/** ζ of an inline part (a silencer, an adapter, a rectangular fitting by its kind and sizes). */
function partZeta(u) {
  return afZetaPart(u.kind, isRF(u.kind) ? { ...u, ...rfAreas(u) } : u);
}
export const hvHooksAv = { spigots: null, acSpigots: null };
/** Machine of a network source: { q, pa, qmax, curve, setQ } — nominal point from the catalogue, the set flow. */
function avMachine(u) {
  if (u.type === 'hvu') return hvMachine(u);
  if (u.type === 'ac') return acMachine(u);
  const q = +u.flow || (DEVK[u.kind] || {}).flow || 0;
  return { q, pa: +u.pa || (u.kind === 'vfan' ? 200 : 150), qmax: +u.qmax || 0, curve: u.curve, setQ: q };
}
/** Drawn false ceiling under a point, mm; null when no drawn ceiling covers it (over a wall, an open space). */
export function avFcDrawn(p) {
  let best = null;
  for (const c of query('ceil'))
    if (visible(c)) {
      const pts = ceilOutline(c);
      if (pts && pts.length > 2 && inPoly(p, pts) && (best == null || c.z < best)) best = c.z;
    }
  return best;
}
/** False ceiling level over a point: a drawn ceiling, else the slab underside minus the default drop, mm. */
export function avFc(p) {
  let best = null;
  for (const c of query('ceil'))
    if (visible(c)) {
      const pts = ceilOutline(c);
      if (pts && pts.length > 2 && inPoly(p, pts) && (best == null || c.z < best)) best = c.z;
    }
  return best != null ? best : avSlabU() - avNorm().drop;
}
/** Height of the room air: false ceiling over its centre, else the level ceiling, mm. */
export function avCeil(p) {
  let best = null;
  for (const c of query('ceil'))
    if (visible(c)) {
      const pts = ceilOutline(c);
      if (pts && pts.length > 2 && inPoly(p, pts) && (best == null || c.z < best)) best = c.z;
    }
  return best != null ? best : S.ceil || 2700;
}
export const avRooms = () => query('floorz', e => visible(e) && e.pts && e.pts.length > 2);
function avCenter(z) {
  let x = 0,
    y = 0;
  for (const p of z.pts) {
    x += p.x;
    y += p.y;
  }
  return P(x / z.pts.length, y / z.pts.length);
}
/** Air terminals: supply / exhaust / recirculation by the kind of their system. */
export function avRole(sysId) {
  const k = (sysOf(sysId).kind || '').toLowerCase();
  if (/выт/.test(k)) return 'ex';
  if (/конд|рецирк|возв/.test(k)) return 'ac';
  return 'sup';
}
/** Air terminals; grille adapters with slot grilles count as terminals of their system. */
const avTerms = (ents = S.ents) =>
  ents.filter(
    e =>
      (e.type === 'dev' && visible(e) && DEVK[e.kind] && DEVK[e.kind].f === 'vterm' && !/vunit|vfan/.test(e.kind)) ||
      (e.type === 'hvu' && e.kind === 'plen' && visible(e))
  );

/** Required and placed air of every room + the flat balance. */
export function avRoomAir() {
  const N = avNorm();
  const terms = avTerms();
  const rows = [];
  let sReq = 0,
    eReq = 0,
    sHave = 0,
    eHave = 0,
    V = 0;
  for (const z of avRooms()) {
    const k = avKind(z),
      A = avArea(z),
      h = avCeil(avCenter(z)) / 1000,
      ppl = avPeople(z);
    V += A * h;
    let sup = 0,
      ex = 0;
    if (avLiving(k)) {
      sup = ppl * N.person;
      if (ppl && A / ppl < 20) sup = Math.max(sup, A * N.perM2);
    }
    if (k === 'kitchen' || k === 'kitliv') ex = N.kitchen;
    if (k === 'bath') ex = N.bath;
    if (k === 'wc') ex = N.wc;
    if (k === 'ward' || k === 'tech') ex = Math.round(A * h * N.ward);
    const mine = terms.filter(t => inPoly(t.p, z.pts));
    const hs = mine.filter(t => avRole(t.sys) === 'sup').reduce((s, t) => s + (+t.flow || 0), 0);
    const he = mine.filter(t => avRole(t.sys) === 'ex').reduce((s, t) => s + (+t.flow || 0), 0);
    sReq += sup;
    eReq += ex;
    sHave += hs;
    eHave += he;
    rows.push({ z, k, A, h, ppl, sup, ex, hs, he, terms: mine });
  }
  const need = Math.max(sReq, eReq, V * N.minAch);
  return { rows, sReq, eReq, sHave, eHave, V, need, ach: V ? Math.max(sHave, eHave) / V : 0 };
}
/** Puts the norm flows on the terminals of each room (equal shares); returns the number of terminals changed. */
export function avApplyRoomFlows(noUndo) {
  const R = avRoomAir();
  let n = 0;
  if (!noUndo) pushUndo();
  for (const r of R.rows) {
    for (const [role, q] of [
      ['sup', r.sup],
      ['ex', r.ex]
    ]) {
      const ts = r.terms.filter(t => avRole(t.sys) === role);
      if (!ts.length || !q) continue;
      const each = Math.ceil(q / ts.length / 5) * 5;
      for (const t of ts)
        if (+t.flow !== each) {
          t.flow = each;
          n++;
        }
    }
  }
  changed();
  return n;
}

/* ---------- cooling load ---------- */
/** Peak solar gain through glazing, W/m², by the azimuth of the window's outward normal (0 — north, clockwise). */
function avSun(az) {
  const T = [60, 180, 380, 330, 260, 360, 400, 200]; // N NE E SE S SW W NW
  const i = Math.round((((az % 360) + 360) % 360) / 45) % 8;
  return T[i];
}
const AV_SIDE = ['С', 'СВ', 'В', 'ЮВ', 'Ю', 'ЮЗ', 'З', 'СЗ'];
function avAz(n) {
  // plan north: S.x.geo.north, degrees from +X counter-clockwise (90 — up)
  const nr = (((S.x && S.x.geo && S.x.geo.north) ?? 90) * Math.PI) / 180;
  const N = P(Math.cos(nr), Math.sin(nr)),
    E = P(Math.sin(nr), -Math.cos(nr));
  return (Math.atan2(dot(n, E), dot(n, N)) * 180) / Math.PI;
}
/** Exterior wall pieces of a room with their openings and outward normals. */
function avOutside(z) {
  const zones = avRooms().filter(q => q !== z);
  const out = [];
  for (const w of query('wall')) {
    if (!visible(w)) continue;
    const wi = wallInfo(w);
    let L = 0,
      side = 0,
      t0m = Infinity,
      t1m = -Infinity;
    for (let i = 0; i < z.pts.length; i++) {
      const a = z.pts[i],
        b = z.pts[(i + 1) % z.pts.length];
      if (Math.abs(cross(nrm(sub(b, a)), wi.u)) > 0.05) continue;
      const dn = dot(sub(mid(a, b), w.a), wi.n);
      if (Math.abs(Math.abs(dn) - w.th / 2) > 60) continue;
      const t0 = dot(sub(a, w.a), wi.u),
        t1 = dot(sub(b, w.a), wi.u);
      const lo = Math.max(Math.min(t0, t1), 0),
        hi = Math.min(Math.max(t0, t1), wi.L);
      if (hi - lo > 1) {
        L += hi - lo;
        side = Math.sign(dn);
        t0m = Math.min(t0m, lo);
        t1m = Math.max(t1m, hi);
      }
    }
    if (L < 100) continue;
    const c = add(add(w.a, mul(wi.u, wi.L / 2)), mul(wi.n, -side * (w.th / 2 + 300)));
    if (zones.some(q => inPoly(c, q.pts))) continue;
    const ops = hosted(w.id).filter(o => {
      const I = opInfo(o);
      if (!I) return false;
      const t = dot(sub(I.c, w.a), wi.u);
      return t >= t0m - 10 && t <= t1m + 10;
    });
    out.push({ w, L, n: mul(wi.n, -side), ops });
  }
  return out;
}
/** Cooling load of a room, W, with its parts. */
export function avLoad(z, R) {
  const N = avNorm(),
    tS = avTSum(),
    dT = Math.max(0, tS - N.tIn);
  const A = avArea(z),
    h = avCeil(avCenter(z)) / 1000,
    k = avKind(z),
    ppl = avPeople(z);
  const parts = [];
  let sun = 0,
    glass = 0,
    walls = 0;
  for (const o of avOutside(z)) {
    let Aop = 0;
    const az = avAz(o.n);
    for (const op of o.ops) {
      const Ao = isArched(op) ? opArea(op) : ((+op.w || 0) * (+op.h || 0)) / 1e6;
      Aop += Ao;
      if (op.type === 'window' || op.type === 'opening') {
        const I = avSun(az);
        sun += Ao * I * 0.6;
        glass += Ao * (op.type === 'window' ? winU(op) : 2) * dT;
        parts.push([
          `Окно ${Math.round(op.w)}×${Math.round(op.h)} на ${AV_SIDE[Math.round((((az % 360) + 360) % 360) / 45) % 8]}: солнце`,
          Math.round(Ao * I * 0.6)
        ]);
      }
    }
    walls += Math.max(0, (o.L / 1000) * h - Aop) * wallU(o.w).U * (dT + 4);
  }
  if (glass) parts.push(['Окна: теплопередача', Math.round(glass)]);
  if (walls) parts.push(['Наружные стены', Math.round(walls)]);
  const ht = z.heat || {};
  if (ht.ceil === 'roof') parts.push(['Кровля', Math.round(A * 0.22 * (dT + 15))]);
  if (ppl) parts.push([`Люди: ${ppl} × 125 Вт`, ppl * 125]);
  parts.push(['Освещение и приборы', Math.round(A * 12)]);
  if (k === 'kitchen' || k === 'kitliv') parts.push(['Кухня: готовка', 800]);
  if (/кабинет/i.test(z.name || '')) parts.push(['Компьютер', 250]);
  if (k === 'living' || k === 'kitliv') parts.push(['Телевизор, техника', 200]);
  // fresh air into the room (after the recuperator)
  const row = R && R.rows.find(r => r.z === z);
  const L = row ? Math.max(row.hs, row.sup) : 0;
  const rec = queryAny('dev', e => e.kind === 'vunit' && visible(e));
  const tSup = rec ? tS - N.eta * (tS - N.tIn) : tS;
  if (L && tSup > N.tIn) parts.push([`Приточный воздух ${Math.round(L)} м³/ч`, Math.round(L * 0.335 * (tSup - N.tIn))]);
  const Q = parts.reduce((s, p) => s + p[1], 0);
  return { Q, parts, A, perM2: A ? Q / A : 0 };
}
const AV_CAPS = [2.5, 3.5, 5, 7];
/** Nominal AC size (kW) that covers Q (W) with a 10 % margin, or null when one unit is not enough. */
function avCapFor(Q) {
  const need = (Q * 1.1) / 1000;
  return AV_CAPS.find(c => c >= need) || null;
}
/** Rooms an air conditioner serves: its own room, plus rooms reached by its ducts. */
export function avAcRooms(ac, rooms) {
  const out = new Set();
  const own = rooms.find(z => inPoly(ac.p, z.pts));
  if (own) out.add(own);
  if (ac.kind === 'duct') {
    const D = acDim(ac),
      r = Math.max(D[0], D[1]) / 2 + 400;
    const ds = S.ents.filter(e => e.type === 'duct' && visible(e) && e.pts.some(p => dist(p, ac.p) < r));
    const sysIds = new Set(ds.map(d => d.sys));
    for (const t of avTerms()) if (sysIds.has(t.sys)) for (const z of rooms) if (inPoly(t.p, z.pts)) out.add(z);
  }
  if (Array.isArray(ac.rooms)) for (const id of ac.rooms) for (const z of rooms) if (z.id === id) out.add(z);
  return [...out];
}
/** Loads of all rooms and the check of the placed air conditioners. */
export function avCooling() {
  const R = avRoomAir();
  const rooms = avRooms();
  const L = new Map(rooms.map(z => [z, avLoad(z, R)]));
  const acs = S.ents
    .filter(e => e.type === 'ac' && visible(e))
    .map(ac => {
      const zs = avAcRooms(ac, rooms);
      const Q = zs.reduce((s, z) => s + L.get(z).Q, 0);
      const cap = acCap(ac);
      return { ac, rooms: zs, Q, cap, ok: !zs.length || cap * 1000 >= Q * 0.95, fit: avCapFor(Q) };
    });
  const served = new Set(acs.flatMap(a => a.rooms));
  const total = [...L.values()].reduce((s, l) => s + l.Q, 0);
  return { R, loads: L, acs, served, total };
}

/* ---------- duct network ---------- */
/** Height of a duct point: its own, else the height of the duct, mm. */
const pz_ = (e, p) => (p.z != null ? +p.z : +e.z || 0);
const avKey = p => Math.round(p.x / 30) + ':' + Math.round(p.y / 30);
/**
 * The network of one system: pieces of ducts between joints, the source, terminals, flows, pressure.
 * Returns { sys, src, srcName, pieces, terms, crit, ok, msg }.
 */
function avNet(sysId, o = {}) {
  const N = avNorm();
  const ents = o.ents || S.ents,
    lvId = o.lv != null ? o.lv : LV().cur;
  const ducts = ents.filter(e => e.type === 'duct' && visible(e) && e.sys === sysId && e.pts && e.pts.length >= 2);
  const res = { sys: sysId, pieces: [], terms: [], crit: 0, ok: false, msg: '' };
  if (!ducts.length) {
    res.msg = 'нет воздуховодов';
    return res;
  }
  // the vertical ends of the risers: the two ends of a vertical duct are two nodes (a key with the end), a duct that
  // meets a riser end at its height is joined to that node
  const vends = [];
  for (const d of ducts)
    for (const v of ductVertEnds(d))
      vends.push({ x: d.pts[v.i].x, y: d.pts[v.i].y, z: v.z, k: v.end === 'top' ? 'T' : 'B' });
  const K = (p, d) => {
    const k = avKey(p);
    if (!vends.length || !d) return k;
    const z = p.z != null ? +p.z : +d.z || 0;
    const v = vends.find(q => Math.hypot(q.x - p.x, q.y - p.y) < 3 && Math.abs(q.z - z) < 60);
    // the height is in the key: runs that stand one over another on an axis (a riser and the piece of a link through the
    // slab over it) keep their far ends apart
    return v ? k + v.k + Math.round(v.z) : k;
  };
  // tees: a duct end that lands inside another duct of the system splits that duct there
  const cuts = new Map(ducts.map(d => [d, []]));
  for (const d of ducts)
    for (const end of [d.pts[0], d.pts[d.pts.length - 1]])
      for (const o of ducts) {
        if (o === d) continue;
        // a branch on the middle of a vertical run (a riser) is cut at its height
        if (
          o.pts.length === 2 &&
          dist(o.pts[0], o.pts[1]) < 2.5 &&
          Math.abs(pz_(o, o.pts[0]) - pz_(o, o.pts[1])) > 50
        ) {
          const z0 = Math.min(pz_(o, o.pts[0]), pz_(o, o.pts[1])),
            z1 = Math.max(pz_(o, o.pts[0]), pz_(o, o.pts[1])),
            ze = pz_(d, end);
          const r0 = o.shape === 'rect' ? Math.max(+o.w || 0, +o.hh || 0) / 2 : (+o.d || 0) / 2;
          if (dist(o.pts[0], end) < 40 + r0 && ze > z0 + 60 && ze < z1 - 60)
            cuts.get(o).push({
              i: 1,
              p: Object.assign(P(o.pts[0].x, o.pts[0].y), { z: ze }),
              s: Math.abs(ze - pz_(o, o.pts[0])),
              v: true
            });
          continue;
        }
        for (let i = 1; i < o.pts.length; i++) {
          const q = segPt(o.pts[i - 1], o.pts[i], end);
          // a branch joins the main on its side (a saddle, a flexible tap): its end may stand off the axis by the
          // radius of the main
          const r = o.shape === 'rect' ? Math.max(+o.w || 0, +o.hh || 0) / 2 : (+o.d || 0) / 2;
          if (dist(q, end) < 40 + r && dist(q, o.pts[0]) > 40 && dist(q, o.pts[o.pts.length - 1]) > 40)
            cuts.get(o).push({ i, p: q, s: dist(o.pts[i - 1], q) });
        }
      }
  // pieces
  for (const d of ducts) {
    const seenK = new Set();
    const cs = cuts
      .get(d)
      .sort((a, b) => a.i - b.i || a.s - b.s)
      .filter(c => {
        const k = avKey(c.p);
        if (seenK.has(k) || (!c.v && dist(c.p, d.pts[c.i]) < 1)) return false; // a cut at a vertex is taken at the next segment start
        seenK.add(k);
        return true;
      });
    let cur = [d.pts[0]];
    let k = 0;
    for (let i = 1; i < d.pts.length; i++) {
      while (k < cs.length && cs[k].i === i) {
        cur.push(cs[k].p);
        res.pieces.push({ d, pts: cur });
        cur = [cs[k].p];
        k++;
      }
      cur.push(d.pts[i]);
    }
    res.pieces.push({ d, pts: cur });
  }
  for (const pc of res.pieces) {
    pc.a = K(pc.pts[0], pc.d);
    pc.b = K(pc.pts[pc.pts.length - 1], pc.d);
    pc.L = plen(pc.pts) / 1000;
    // a vertical run counts by its height
    if (pc.d)
      for (let i = 1; i < pc.pts.length; i++)
        if (dist(pc.pts[i - 1], pc.pts[i]) < 2.5)
          pc.L += Math.abs(pz_(pc.d, pc.pts[i]) - pz_(pc.d, pc.pts[i - 1])) / 1000;
  }
  // inline parts (silencer, reducer, tee) stand in the gap between two ducts: the part is a piece of the run from
  // its inlet to each outlet, so the network goes on through it
  const endK = p => {
    let best = null,
      bd = 80;
    for (const pc of res.pieces)
      for (const [k, q] of [
        [pc.a, pc.pts[0]],
        [pc.b, pc.pts[pc.pts.length - 1]]
      ]) {
        const d_ = dist(q, p);
        if (d_ < bd) {
          bd = d_;
          best = [k, q];
        }
      }
    return best;
  };
  for (const u of ents) {
    if (u.type !== 'hvu' || !visible(u) || !['sil', 'red', 'tee', ...Object.keys(RF_KIND)].includes(u.kind)) continue;
    const sp = (hvHooksAv.spigots ? hvHooksAv.spigots(u) : []).map(q => endK(P(q.p[0], q.p[1]))).filter(Boolean);
    if (sp.length < 2) continue;
    for (let i = 1; i < sp.length; i++)
      res.pieces.push({
        d: null,
        part: u,
        pts: [sp[0][1], sp[i][1]],
        a: sp[0][0],
        b: sp[i][0],
        L: dist(sp[0][1], sp[i][1]) / 1000
      });
  }
  // terminals at piece ends
  const nodeP = new Map();
  for (const pc of res.pieces) {
    nodeP.set(pc.a, pc.pts[0]);
    nodeP.set(pc.b, pc.pts[pc.pts.length - 1]);
  }
  const tAt = new Map();
  // the risers that go on to the level above: what the upper floors take is one more terminal at the end of the transition
  // (its flow and the pressure it needs come from the net of that level, taken the same way)
  const upLinks = (o.depth || 0) < 4 ? rlinkList('vent').filter(l => l.a.lv === lvId && l.sysId === sysId && l.jl) : [];
  for (const l of upLinks) {
    const jn = nearNode(nodeP, l.jl);
    if (!jn) continue;
    const sub = avNet(sysId, { ents: lvEntsOf(l.b.lv), lv: l.b.lv, depth: (o.depth || 0) + 1, from: l.id });
    if (!sub.ok) continue;
    const vt = {
      type: 'vlink',
      kind: 'vlink',
      id: l.id,
      sys: sysId,
      virtual: true,
      flow: Math.round(sub.Qt || 0),
      p: P(l.jl.x, l.jl.y),
      dp0: sub.crit + (sub.intake || 0),
      lvName: (LV().list.find(v => v.id === l.b.lv) || {}).n || '',
      sub
    };
    if (!tAt.has(jn)) tAt.set(jn, []);
    tAt.get(jn).push(vt);
    res.terms.push({ t: vt, node: jn, flow: vt.flow });
  }
  for (const t of avTerms(ents).filter(t => t.sys === sysId)) {
    let best = null,
      bd = t.type === 'hvu' ? hvDim(t)[0] / 2 + 500 : 450;
    for (const d of ducts)
      for (const [id, i] of [
        [d.from, 0],
        [d.to, d.pts.length - 1]
      ])
        if (id === t.id) {
          best = K(d.pts[i], d);
          bd = 0;
        }
    if (!best)
      for (const [k, p] of nodeP)
        if (dist(p, t.p) < bd) {
          bd = dist(p, t.p);
          best = k;
        }
    if (best) {
      if (!tAt.has(best)) tAt.set(best, []);
      tAt.get(best).push(t);
      res.terms.push({ t, node: best, flow: +t.flow || 0 });
    }
  }
  // source: air handling unit / fan of the system, a ducted AC, else a free end without terminal
  let src = null,
    srcName = '';
  const units = ents.filter(
    e =>
      visible(e) &&
      ((e.type === 'dev' && (e.kind === 'vunit' || (e.kind === 'vfan' && (!e.sys || e.sys === sysId)))) ||
        (e.type === 'ac' && e.kind === 'duct') ||
        (e.type === 'hvu' && e.kind === 'ahu' && (e.sysS === sysId || e.sysE === sysId)))
  );
  for (const u of units) {
    // an air handling unit starts the system at its own spigot (supply or extract), not at the outdoor-air duct
    if (u.type === 'hvu' && hvHooksAv.spigots) {
      const q = hvHooksAv.spigots(u).find(x => x.role === (u.sysS === sysId ? 'sup' : 'eta'));
      let bk = null,
        bd = 300;
      if (q)
        for (const [k, p] of nodeP) {
          const d_ = dist(p, P(q.p[0], q.p[1]));
          if (d_ < bd && !tAt.has(k)) {
            bd = d_;
            bk = k;
          }
        }
      if (bk) {
        src = bk;
        srcName = hvLabel(u).split('\n')[0];
        res.unit = u;
        break;
      }
    }
    const r =
      u.type === 'ac'
        ? Math.max(...acDim(u).slice(0, 2)) / 2 + 700
        : u.type === 'hvu'
          ? Math.max(...hvDim(u).slice(0, 2)) / 2 + 500
          : Math.max(sizeWH(u.size).w, sizeWH(u.size).h) / 2 + 400;
    for (const [k, p] of nodeP)
      if (dist(p, u.p) < r && !tAt.has(k)) {
        src = k;
        srcName =
          u.type === 'ac'
            ? `канальный кондиционер ${acCap(u)} кВт`
            : u.type === 'hvu'
              ? hvLabel(u).split('\n')[0]
              : DEVK[u.kind].n.toLowerCase();
        res.unit = u;
        break;
      }
    if (src) break;
  }
  // an upper level without a machine: the net starts at the riser that comes from the level below
  if (!src)
    for (const l of rlinkList('vent').filter(l => l.b.lv === lvId && l.sysId === sysId && l.ju)) {
      const jn = nearNode(nodeP, l.ju);
      if (jn && !tAt.has(jn)) {
        src = jn;
        srcName = `стояк с этажа «${(LV().list.find(v => v.id === l.a.lv) || {}).n || ''}»`;
        res.fromLink = l.id;
        break;
      }
    }
  const deg = new Map();
  for (const pc of res.pieces) {
    deg.set(pc.a, (deg.get(pc.a) || 0) + 1);
    deg.set(pc.b, (deg.get(pc.b) || 0) + 1);
  }
  if (!src) {
    const free = [...deg].filter(([k, n]) => n === 1 && !tAt.has(k)).map(([k]) => k);
    if (free.length === 1) {
      src = free[0];
      srcName = 'свободный конец (установка не найдена)';
    }
  }
  if (!src) {
    res.msg = 'не найден источник: поставьте приточную установку / вентилятор у начала сети';
    return res;
  }
  res.src = src;
  res.srcName = srcName;
  // a unit with several outlets of the system (chambers of a ducted air conditioner, two spigots): every outlet
  // starts from the unit — a zero piece joins it to the source
  if (res.unit) {
    const u = res.unit;
    const sps =
      u.type === 'ac' && hvHooksAv.acSpigots
        ? hvHooksAv.acSpigots(u)
        : u.type === 'hvu' && hvHooksAv.spigots
          ? hvHooksAv.spigots(u)
          : [];
    const sp0 = nodeP.get(src);
    for (const q of sps) {
      if (q.sys && q.sys !== sysId) continue;
      if (q.role === 'oda' || q.role === 'eha') continue;
      let bk = null,
        bd = 120;
      for (const [k, p] of nodeP) {
        const d_ = dist(p, P(q.p[0], q.p[1]));
        if (d_ < bd && k !== src && !tAt.has(k)) {
          bd = d_;
          bk = k;
        }
      }
      // a node already joined to the source by a duct of its own (a short run off the spigot) needs no chamber
      const joined = res.pieces.some(pc => (pc.a === src && pc.b === bk) || (pc.b === src && pc.a === bk));
      if (bk && !joined)
        res.pieces.push({ d: null, part: null, chamber: true, pts: [sp0, nodeP.get(bk)], a: src, b: bk, L: 0 });
    }
  }
  // tree from the source
  const adj = new Map();
  for (const pc of res.pieces) {
    (adj.get(pc.a) || adj.set(pc.a, []).get(pc.a)).push(pc);
    (adj.get(pc.b) || adj.set(pc.b, []).get(pc.b)).push(pc);
  }
  const seen = new Set([src]);
  const order = [];
  const q = [src];
  while (q.length) {
    const n = q.shift();
    for (const pc of adj.get(n) || []) {
      if (pc.up) continue;
      const m = pc.a === n ? pc.b : pc.a;
      if (seen.has(m)) {
        if (!pc.up) pc.loop = true;
        continue;
      }
      pc.up = n;
      pc.down = m;
      seen.add(m);
      order.push(pc);
      q.push(m);
    }
  }
  // the outdoor-air intake and the exhaust of the unit go outside: they are not loose pieces of the network
  const outside = new Set();
  if (res.unit && res.unit.type === 'hvu' && hvHooksAv.spigots)
    for (const q of hvHooksAv.spigots(res.unit).filter(x => x.role === 'oda' || x.role === 'eha'))
      for (const pc of res.pieces)
        if ([pc.pts[0], pc.pts[pc.pts.length - 1]].some(p => dist(p, P(q.p[0], q.p[1])) < 80)) outside.add(pc);
  res.loose = res.pieces.filter(pc => !pc.up && !pc.chamber && !outside.has(pc)).length;
  // the intake leg: the ducts that bring the air to the unit (outdoor air for a supply system, the exhaust leg for an
  // extract one) are in series with the system: their loss is added to the pressure the machine must develop
  const legs = [];
  if (res.unit && res.unit.type === 'hvu' && hvHooksAv.spigots) {
    const role = res.unit.sysS === sysId ? 'oda' : 'eha';
    const sq = hvHooksAv.spigots(res.unit).find(x => x.role === role);
    const todo = res.pieces.filter(
      pc =>
        !pc.up &&
        !pc.chamber &&
        sq &&
        outside.has(pc) &&
        [pc.pts[0], pc.pts[pc.pts.length - 1]].some(p => dist(p, P(sq.p[0], sq.p[1])) < 80)
    );
    const inLeg = new Set(todo);
    while (todo.length) {
      const c = todo.pop();
      for (const o of res.pieces)
        if (!o.up && !o.chamber && !inLeg.has(o) && [o.a, o.b].some(k => k === c.a || k === c.b)) {
          inLeg.add(o);
          todo.push(o);
        }
    }
    for (const pc of inLeg) {
      pc.leg = true;
      outside.add(pc);
      legs.push(pc);
    }
    res.loose = res.pieces.filter(pc => !pc.up && !pc.chamber && !outside.has(pc)).length;
  }
  res.legs = legs;
  res.dir = avRole(sysId) === 'ex' || /забор/i.test(sysOf(sysId).kind || '') ? -1 : 1; // + supply, − suction
  const mach = res.unit ? avMachine(res.unit) : null;
  res.machine = mach;
  // sections of the pieces (a part counts as a short duct of its own Ø)
  for (const pc of res.pieces) {
    const pd_ = pc.part ? +pc.part.d || 200 : 250;
    // a rectangular fitting counts as a short duct of the section of its inlet
    const q0 = pc.part && isRF(pc.part.kind) && hvHooksAv.spigots ? hvHooksAv.spigots(pc.part)[0] : null;
    pc.e =
      pc.d ||
      (q0 && q0.shape === 'rect'
        ? { shape: 'rect', d: q0.w, w: q0.w, hh: q0.hh, ins: 0 }
        : { shape: 'round', d: pd_, w: pd_, hh: pd_, ins: 0 });
    pc.F = afArea(pc.e);
  }
  // design flows: the sum of the project flows of the terminals below; where none is set the flow of the parent is
  // shared among the branches by their section areas (the machine flow for the whole system)
  for (let i = order.length - 1; i >= 0; i--) {
    const pc = order[i];
    const kids = order.filter(c => c.up === pc.down);
    pc.kids = kids;
    pc.flow = (tAt.get(pc.down) || []).reduce((s, t) => s + (+t.flow || 0), 0) + kids.reduce((s, c) => s + c.flow, 0);
    pc.leaf = !kids.length;
  }
  const roots = order.filter(c => c.up === src);
  const share = (list, flow) => {
    const zero = list.filter(c => !c.flow);
    const A = zero.reduce((s, c) => s + c.F, 0);
    if (flow > 0 && A > 0)
      for (const c of zero) {
        c.flow = (flow * c.F) / A;
        c.assumed = true;
      }
  };
  const rootSum = roots.reduce((s, c) => s + c.flow, 0);
  if (!rootSum && mach) share(roots, mach.setQ);
  for (const pc of order) {
    const ts = res.terms.filter(r => r.node === pc.down);
    const own = ts.reduce((s, r) => s + (+r.t.flow || 0), 0);
    share(pc.kids, pc.flow - own - pc.kids.reduce((s, c) => s + c.flow, 0));
    const zt = ts.filter(r => !(+r.t.flow > 0));
    if (zt.length && pc.leaf) for (const r of zt) r.flow = pc.flow / ts.length;
  }
  for (const r of res.terms) r.flowD = +r.t.flow > 0 ? +r.t.flow : r.flow || 0;
  const bedRooms = avRooms().filter(z => avKind(z) === 'bed');
  const totalD = roots.reduce((s, c) => s + c.flow, 0);
  // static data of the pieces: bends, the part, the tee at the start, the transition from the parent
  for (const pc of order) {
    const e = pc.e;
    pc.parent = order.find(c => c.down === pc.up) || null;
    pc.sibs = order.filter(c => c.up === pc.up);
    const main = pc.sibs.reduce((a, c) => (c.flow > a.flow ? c : a), pc.sibs[0]);
    pc.isMain = pc === main;
    let zb = 0;
    for (const a of ductBends({ pts: pc.pts })) zb += afZetaBend(e, a);
    if (pc.part) zb += partZeta(pc.part);
    pc.zFix = pc.chamber ? 0 : zb;
    pc.zTrans = 0;
    // the ζ of a rectangular reducer is the part's own: the change of the section next to it is not counted twice
    const viaRed = pc.parent && pc.parent.part && ['rred', 'rrc', 'rflg'].includes(pc.parent.part.kind);
    if (pc.sibs.length === 1 && pc.parent && !pc.chamber && !viaRed) {
      const z0 = afZetaReducer(pc.parent.F, pc.F, 0.3);
      pc.zTrans = pc.F > pc.parent.F ? z0 * Math.pow(pc.F / pc.parent.F, 2) : z0;
    }
    const toBed = pc.leaf && (tAt.get(pc.down) || []).some(t => bedRooms.some(z => inPoly(t.p, z.pts)));
    pc.toBed = toBed;
    pc.main = !pc.leaf && (pc.up === src || pc.flow >= 0.5 * totalD);
    pc.vmax = pc.leaf ? (toBed ? N.vBed : N.vLeaf) : pc.main ? N.vMain : Math.min(AF_VREC.branch, N.vMain);
  }
  for (const r of res.terms) {
    const t = r.t;
    if (t.virtual) {
      r.F = 1;
      r.zeta = 0;
      continue;
    }
    const s = t.type === 'hvu' ? null : sizeWH(t.size || (DEVK[t.kind] || {}).size);
    r.F = s
      ? s.round
        ? (Math.PI * s.d * s.d) / 4e6
        : (s.w * s.h) / 1e6
      : Math.max(1e-4, (Math.max(1, +t.n || 2) * Math.PI * (+t.d || 125) ** 2) / 4e6);
    r.zeta = afZetaTerm(t);
  }
  /** Loss of a piece at a flow q, Pa; stores its ζ. */
  const pcDp = (pc, q) => {
    const f = afSeg(pc.e, q);
    let z = pc.zFix + pc.zTrans;
    if (pc.sibs.length > 1) {
      const pq = pc.parent ? Math.max(1, pc.parent.flowF != null ? pc.parent.flowF : pc.parent.flow) : q;
      z += afZetaTee(pc.isMain ? 'pass' : 'branch', q, pq);
    }
    pc.zeta = z;
    return pc.chamber ? 0 : f.R * pc.L + z * f.pd;
  };
  /** Loss of a terminal with its plenum at a flow q, Pa: ζ at the spigot velocity, not below the norm drop (scaled ∝ q²). */
  const termDp = (r, q) =>
    r.t.virtual
      ? r.t.dp0 * Math.pow(q / Math.max(1, r.t.flow), 2)
      : Math.max(r.zeta * afDyn(afVel(q, r.F)), N.dpTerm * Math.pow(q / Math.max(1, r.flowD), 2));
  const legDp = Q => {
    let s = 0;
    for (const pc of legs) {
      const f = afSeg(pc.e, Q);
      let z = pc.part ? partZeta(pc.part) : 0;
      for (const a of ductBends({ pts: pc.pts })) z += afZetaBend(pc.e, a);
      s += f.R * pc.L + z * f.pd;
    }
    return s;
  };
  // the machine and the balancing of the branches (no dampers): the working point against the network
  const target = totalD || (mach ? mach.setQ : 0);
  res.Qt = target;
  if (order.length && target > 0) {
    // no pressure in the sheet of the maker: no curve, the working point is not made up
    const curve = mach && (mach.curve || +mach.pa > 0) ? afFanCurve(mach) : null;
    res.curve = curve;
    const bal = afBalance({
      order,
      terms: res.terms,
      src,
      pieceDp: pcDp,
      termDp,
      intakeDp: legs.length ? legDp : null,
      curve,
      target
    });
    res.Q = bal.Q;
    res.Qw = bal.Qw;
    res.iters = bal.iters;
    for (const pc of order) pc.flowAct = pc.flowF;
    for (const r of res.terms) r.flowAct = r.flowF;
  } else {
    for (const pc of order) pc.flowAct = pc.flow;
    for (const r of res.terms) r.flowAct = r.flowD;
    res.Q = target;
  }
  // design pass: losses and the pressure along the tree at the design flows (what the machine must develop, the
  // branches throttled by dampers to their design flow)
  for (const pc of order) pc.flowF = pc.flow;
  for (const pc of order) {
    const f = afSeg(pc.e, pc.flow);
    pc.v = f.v;
    pc.R = f.R;
    pc.pd = f.pd;
    pc.dp = pcDp(pc, pc.flow);
    pc.P = (pc.parent ? pc.parent.P : 0) + pc.dp;
    pc.cap = afCapacity(pc.e, pc.vmax);
  }
  for (const r of res.terms) {
    const pc = order.find(c => c.down === r.node);
    r.dpT = termDp(r, Math.max(1, r.flowD));
    r.P = (pc ? pc.P : 0) + r.dpT;
    r.dev = r.flowD > 0 && !r.t.virtual ? (r.flowAct - r.flowD) / r.flowD : 0;
  }
  res.crit = res.terms.reduce((m, r) => Math.max(m, r.P), 0);
  for (const r of res.terms) r.damper = !r.t.virtual && res.crit - r.P > Math.max(10, 0.15 * res.crit);
  res.intake = legs.length ? legDp(Math.max(1, target)) : 0;
  res.need = res.crit + res.intake;
  res.avail = res.curve ? res.curve.P(target) : null;
  res.short = !!(res.curve && res.need > res.avail * 1.02);
  res.order = order;
  res.ok = true;
  return res;
}
/** The node of the network nearest to a point (plan distance up to 60 mm, the height within 100 mm where the node has one). */
function nearNode(nodeP, q) {
  let best = null,
    bc = Infinity;
  for (const [k, p] of nodeP) {
    const d = dist(p, q);
    if (d >= 60) continue;
    const c = d + (p.z != null && q.z != null ? Math.abs(+p.z - q.z) : 0);
    if (c < bc) {
      bc = c;
      best = k;
    }
  }
  return best;
}
let avDcCache = null,
  avDcVer = -1;
/** Calculated state of a duct for the plan and the properties: { flow, v, vmax, ratio, sys } of its busiest piece (cached by document version), or null outside a network. */
export function avDuctCalc(e) {
  if (!avDcCache || avDcVer !== documentState.docVer) {
    avDcCache = new Map();
    avDcVer = documentState.docVer;
    try {
      for (const net of avSystems())
        if (net.ok)
          for (const pc of net.order)
            if (pc.d && (!avDcCache.has(pc.d.id) || pc.flow > avDcCache.get(pc.d.id).flow))
              avDcCache.set(pc.d.id, {
                flow: pc.flow,
                v: pc.v,
                vmax: pc.vmax,
                ratio: pc.vmax ? pc.v / pc.vmax : 0,
                sys: net.sys
              });
    } catch (err) {
      console.error(err);
    }
  }
  return avDcCache.get(e.id) || null;
}
flowHooks.duct = avDuctCalc;
/** All systems that have ducts or terminals. */
export function avSystems() {
  const ids = new Set();
  for (const e of S.ents)
    if ((e.type === 'duct' || (e.type === 'dev' && DEVK[e.kind] && DEVK[e.kind].f === 'vterm')) && e.sys && visible(e))
      ids.add(e.sys);
  return [...ids].map(s => avNet(s));
}
/** Ceiling void available for ducts over a point, mm (slab underside − false ceiling − 50 mm clearance). */
function avVoid(p) {
  const N = avNorm();
  if (N.hVoid) return +N.hVoid;
  return Math.max(100, avSlabU() - avFc(p) - 50);
}
/**
 * Writes the network flows to the ducts and (sizes=true) selects sections: a duct whose pieces carry different
 * flows is cut at its tees first, so each piece gets its own section. One undo step. Returns a report.
 */
export function avApplyNet(sizes, noUndo) {
  const N = avNorm();
  const rep = { systems: 0, ducts: 0, split: 0, resized: 0, msgs: [] };
  if (!noUndo) pushUndo();
  for (const net0 of avSystems()) {
    if (!net0.ok) {
      if (net0.msg !== 'нет воздуховодов') rep.msgs.push(`${net0.sys}: ${net0.msg}`);
      continue;
    }
    rep.systems++;
    let net = net0;
    if (sizes) {
      // cut ducts at tees
      const by = new Map();
      for (const pc of net.order) if (pc.d) (by.get(pc.d) || by.set(pc.d, []).get(pc.d)).push(pc);
      let cut = false;
      for (const [d, pcs] of by) {
        if (pcs.length < 2) continue;
        const parts = net.pieces.filter(pc => pc.d === d);
        const i = S.ents.indexOf(d);
        const neu = parts.map((pc, j) => ({
          ...JSON.parse(JSON.stringify(d)),
          id: j ? newId() : d.id,
          pts: pc.pts.map(p => P(p.x, p.y)),
          from: j === 0 ? d.from : null,
          to: j === parts.length - 1 ? d.to : null
        }));
        entsSplice(i, 1, ...neu);
        rep.split += parts.length - 1;
        cut = true;
      }
      if (cut) {
        documentState.docVer++;
        net = avNet(net0.sys);
        if (!net.ok) continue;
      }
    }
    for (const pc of net.order) {
      const e = pc.d;
      if (!e) continue; // a silencer, a reducer or a tee: the ducts on both sides carry the flow
      if (sizes && pc.flow > 0) {
        const hm = Math.min(...pc.pts.map(avVoid)) - 2 * (e.ins || 0);
        const shape = N.shape === 'auto' ? 'auto' : N.shape;
        let s = afRecSection(pc.flow, pc.vmax, hm, shape);
        // a rectangular main may run faster than a round one (ABOK: ≤ 5 against 3–4 m/s)
        if (s.shape === 'rect' && pc.main) s = afRecSection(pc.flow, pc.vmax * 1.25, hm, 'rect');
        const same = s.shape === e.shape && (s.shape === 'round' ? s.d === e.d : s.w === e.w && s.hh === e.hh);
        if (!same) {
          e.shape = s.shape;
          if (s.shape === 'round') e.d = s.d;
          else {
            e.w = s.w;
            e.hh = s.hh;
          }
          rep.resized++;
        }
      }
    }
  }
  changed();
  return rep;
}

/* ---------- noise ---------- */
/** Sound level near a terminal, dB(A), by its face velocity (empirical, ±3 dB). */
export function avNoise(t) {
  // a slot adapter: its own free area (length × slot width × slots), not the default size of a grille
  const slot = t.type === 'hvu' && t.kind === 'plen' ? plenSlot(t) : null;
  const s = sizeWH(t.size || (DEVK[t.kind] || {}).size);
  const A = slot ? slot.A : s.round ? (Math.PI * s.d * s.d) / 4e6 : (s.w * s.h) / 1e6;
  const vf = (+t.flow || 0) / 3600 / Math.max(1e-4, slot ? A : A * 0.7);
  if (!vf) return { vf: 0, L: 0 };
  return { vf, L: Math.round(32 + 50 * Math.log10(vf / 2) + 10 * Math.log10(Math.max(0.005, A) / 0.045)) };
}

/* ---------- checks for validate() and the agents ---------- */
let avIssCache = null,
  avIssVer = -1;
/** Issues of the climate design: [{id, lvl, msg, p}] (cached by document version). */
export function avIssues() {
  if (avIssVer === documentState.docVer && avIssCache) return avIssCache;
  const out = [];
  try {
    if (
      S.vent &&
      S.ents.some(
        e => e.type === 'duct' || e.type === 'ac' || (e.type === 'dev' && DEVK[e.kind] && DEVK[e.kind].f === 'vterm')
      )
    ) {
      const N = avNorm();
      const C = avCooling();
      const anyVent = avTerms().length > 0;
      if (anyVent)
        for (const r of C.R.rows) {
          const nm = r.z.name || AV_KIND[r.k];
          if (r.sup && r.hs < r.sup * 0.9)
            out.push({
              id: r.z.id,
              lvl: 'warn',
              msg: `${nm}: приток ${Math.round(r.hs)} из ${Math.round(r.sup)} м³/ч по норме (${r.ppl} чел × ${N.person}).`,
              p: avCenter(r.z)
            });
          if (r.ex && r.he < r.ex * 0.9)
            out.push({
              id: r.z.id,
              lvl: 'warn',
              msg: `${nm}: вытяжка ${Math.round(r.he)} из ${Math.round(r.ex)} м³/ч по норме.`,
              p: avCenter(r.z)
            });
          for (const t of r.terms) {
            const nz = avNoise(t);
            const lim = avLiving(r.k) ? N.noise : N.noiseOther;
            if (nz.L > lim)
              out.push({
                id: t.id,
                lvl: 'warn',
                msg: `Шум у решётки ≈ ${nz.L} дБ(А) > ${lim}: скорость на решётке ${fmtNum(nz.vf, 1)} м/с — увеличьте размер или поставьте две.`,
                p: t.p
              });
          }
        }
      if (
        anyVent &&
        C.R.sHave &&
        C.R.eHave &&
        Math.abs(C.R.sHave - C.R.eHave) > 0.15 * Math.max(C.R.sHave, C.R.eHave)
      ) {
        const z0 = avRooms()[0];
        if (z0)
          out.push({
            id: z0.id,
            lvl: 'warn',
            msg: `Баланс квартиры: приток ${Math.round(C.R.sHave)}, вытяжка ${Math.round(C.R.eHave)} м³/ч — разница больше 15 %.`,
            p: avCenter(z0)
          });
      }
      for (const a of C.acs)
        if (!a.ok)
          out.push({
            id: a.ac.id,
            lvl: 'warn',
            msg: `Кондиционер ${a.cap} кВт меньше теплопритоков ${fmtNum(a.Q / 1000, 1)} кВт (${a.rooms.map(z => z.name).join(', ')}) — нужен ${a.fit ? a.fit + ' кВт' : 'второй блок'}.`,
            p: a.ac.p
          });
      if (C.acs.length)
        for (const [z, l] of C.loads)
          if (!C.served.has(z) && avLiving(avKind(z)) && l.Q > 600)
            out.push({
              id: z.id,
              lvl: 'info',
              msg: `${z.name || 'Помещение'}: теплопритоки ${fmtNum(l.Q / 1000, 1)} кВт, кондиционер его не обслуживает.`,
              p: avCenter(z)
            });
      for (const net of avSystems()) {
        if (!net.ok) continue;
        for (const pc of net.order) {
          if (!pc.d) continue;
          if (pc.v > pc.vmax * 1.1) {
            const hm = Math.min(...pc.pts.map(avVoid)) - 2 * (pc.d.ins || 0);
            const sg = afRecSection(pc.flow, pc.vmax, hm, N.shape === 'auto' ? 'auto' : N.shape);
            const sgT = sg.shape === 'round' ? `Ø${sg.d}` : `${sg.w}×${sg.hh}`;
            out.push({
              id: pc.d.id,
              lvl: 'warn',
              msg: `${net.sys}: скорость ${fmtNum(pc.v, 1)} м/с > ${pc.vmax} на участке ${Math.round(pc.flow)} м³/ч — увеличьте сечение до ${sgT} (Подобрать сечения).`,
              p: pc.pts[0]
            });
          }
        }
        if (net.short)
          out.push({
            id: (net.unit || net.order[0].d || {}).id,
            lvl: 'warn',
            msg: `${net.sys}: машина не вытягивает — нужно ${Math.round(net.need)} Па при ${Math.round(net.Qt)} м³/ч, располагаемое ${Math.round(net.avail)} Па (фактически ${Math.round(net.Q)} м³/ч). Увеличьте сечения или выберите машину мощнее.`,
            p: net.order[0].pts[0]
          });
        for (const r of net.terms) {
          if (!(r.flowD > 0) || (r.dev > -0.15 && r.dev < 0.15)) continue;
          const pc = net.order.find(c => c.down === r.node);
          let how = 'поставьте дроссель-клапан на этой ветке';
          if (r.dev < 0) {
            if (net.short) how = 'машине не хватает давления';
            else if (pc && pc.v > pc.vmax) {
              const sg = afRecSection(pc.flow, pc.vmax, 1e5, pc.e.shape);
              how = `увеличьте участок до ${sg.shape === 'round' ? 'Ø' + sg.d : sg.w + '×' + sg.hh}`;
            } else how = 'прикройте дросселями соседние ветки';
          }
          out.push({
            id: r.t.id,
            // a throttling damper or a bigger section fixes it: a note; a machine that falls short is a warning on its own
            lvl: net.short && r.dev < 0 ? 'warn' : 'info',
            msg: `${net.sys}: решётка получает ${Math.round(r.flowAct)} из ${Math.round(r.flowD)} м³/ч (${r.dev > 0 ? '+' : ''}${Math.round(r.dev * 100)} %) — ${how}.`,
            p: r.t.p
          });
        }
        for (const r of net.terms)
          if (r.damper)
            out.push({
              id: r.t.id,
              lvl: 'info',
              msg: `${net.sys}: ветка легче на ${Math.round(net.crit - r.P)} Па — нужен регулирующий клапан.`,
              p: r.t.p
            });
        if (net.loose)
          out.push({
            id: (net.pieces.find(p => !p.up && p.d) || net.pieces.find(p => p.d)).d.id,
            lvl: 'warn',
            msg: `${net.sys}: ${net.loose} ${plural(net.loose, 'участок не связан', 'участка не связаны', 'участков не связаны')} с сетью — проверьте стыки.`,
            p: (net.pieces.find(p => !p.up && p.d) || net.pieces[0]).pts[0]
          });
      }
    }
  } catch (err) {
    console.error(err);
  }
  avIssVer = documentState.docVer;
  avIssCache = out;
  return out;
}

/**
 * Resolves duct-to-duct clashes by height: of two crossing ducts the smaller one moves up or down until the gap
 * is 50 mm, staying between the false ceiling and the slab. One undo step. Returns { moved, left }.
 */
export function avSeparate(noUndo) {
  const rep = { moved: 0, left: 0 };
  const L = hvacClashes().filter(c => (c.kind === 'hard' || c.kind === 'soft') && c.b != null);
  if (!L.length) return rep;
  if (!noUndo) pushUndo();
  const done = new Set();
  const hOf = e => (e.shape === 'rect' ? e.hh : e.d) + 2 * (e.ins || 0);
  for (const c of L) {
    const A = byId(c.a),
      B = byId(c.b);
    if (!A || !B || A.type !== 'duct' || B.type !== 'duct' || done.has(A.id) || done.has(B.id)) {
      rep.left++;
      continue;
    }
    const [m, f] = hOf(A) * ductArea(A) <= hOf(B) * ductArea(B) ? [A, B] : [B, A];
    const need = (hOf(m) + hOf(f)) / 2 + 50;
    const top = avSlabU() - 20,
      bot = Math.max(...m.pts.map(avFc)) + 20;
    const up = f.z + need,
      dn = f.z - need;
    const fits = z => z + hOf(m) / 2 <= top && z - hOf(m) / 2 >= bot;
    const z = [m.z > f.z ? up : dn, m.z > f.z ? dn : up].find(fits);
    if (z == null) {
      rep.left++;
      continue;
    }
    m.z = Math.round(z);
    done.add(m.id);
    rep.moved++;
  }
  changed();
  return rep;
}

/* v59.4: the standard colours of the air systems changed; a system that had a standard colour follows */
migrate.step(() => {
  if (S.vent && S.vent.systems && !S.vent.colv) {
    for (const x of S.vent.systems)
      if (VKCOL[x.kind] && VKCOL_OLD.includes(String(x.col).toLowerCase())) x.col = VKCOL[x.kind];
    S.vent.colv = 2;
  }
}, 50);
