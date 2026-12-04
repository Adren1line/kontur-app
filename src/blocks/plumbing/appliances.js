/**
 * blocks/plumbing/appliances
 *
 * Household appliances on the water: washing machine (front, narrow, top-loading, a washer-dryer column, a dryer; the base graphics without a brand come from the model library, hot + cold inlet), the drying cabinet,
 * storage water heater (round vertical, horizontal, flat), instantaneous water heater (tap, 1-phase, 3-phase),
 * towel warmers (water / electric; ladder, M, U, with a shelf). Real sizes from the volume / power, connections,
 * power line notes, the specification. The tools sit where they belong: water heaters in «Инженерия»,
 * the washing machine and the towel warmers in «Интерьер».
 *
 * The water and drain points of the washer, the dryer and the drying cabinet stand on the wall BESIDE the body (property «Подводы»: left / right / over the machine, auto — the side with more
 * free wall), never behind it: wmSpots (points, hose stubs), wmShort (a hose that does not reach), wmBehind (a point in the projection of the body, for the check «fix-wm-access»).
 */
import { documentState } from '../../core/document.js';
import { dot, inPoly, sub } from '../../core/geom.js';
import { libModel, libModelPut, libModelReady, libModelsOf } from '../catalog/index.js';
import { defineTools, mkFix } from '../commands/index.js';
import { LP, devF, devS } from '../routing/index.js';
import { esc, escNum } from '../uikit/index.js';
import { CHR, FIXK } from './fixtures.js';
import { hsSolve } from './hose-solver.js';
import { PCHR, hoseSweep, uHook } from './plumb-parts.js';
import { sewObstacles } from './sewer-gen.js';
import { vtHoseFor } from './viega-traps.js';
import { wvFace, wvValve } from './wall-valve.js';
import { woutValveFor } from './water-outlet.js';

/* ---------- washing machine, dryer, drying cabinet ---------- */
const WM_K = {
  front: { n: 'фронтальная', w: 600, d: 600, h: 850, kg: 7, pw: 2200 },
  narrow: { n: 'узкая фронтальная', w: 600, d: 420, h: 850, kg: 5, pw: 2200 },
  top: { n: 'с вертикальной загрузкой', w: 400, d: 600, h: 900, kg: 6, pw: 2200 },
  dryer: { n: 'сушильная машина с тепловым насосом', w: 600, d: 660, h: 850, kg: 8, pw: 1000, drain: 'sewer' },
  column: { n: 'колонна: стиральная + сушильная', w: 600, d: 660, h: 1720, kg: 7, pw: 3200, drain: 'tank' },
  built: { n: 'встраиваемая под столешницу', w: 600, d: 560, h: 820, kg: 7, pw: 2200 }
};
/** The base model (no brand) of the kind 'wmach' (washer) or 'dmach' (dryer) of the library: the default record or null. */
function wmRec(type) {
  return libModelsOf('plumbing', type).find(m => m.def) || null;
}
/**
 * Puts the base graphics of a machine (washer or dryer) into the mesh: the body stands on the clean floor z0, 20 mm off the wall, stretched to c.w × c.d × h by the record
 * box. Returns false when the model is not loaded yet (the procedural drawing is used then).
 */
function wmPut(mb, c, type, z0, h) {
  const rec = wmRec(type);
  const m = rec && libModel(rec.id);
  if (!m) return false;
  const b = rec.bbox,
    sx = c.w / (b[3] - b[0]),
    sy = c.d / (b[4] - b[1]),
    sz = h / (b[5] - b[2]);
  libModelPut(mb, m, ['body'], (x, y, z) => [x * sx, 20 + (y - b[1]) * sy, z0 + (z - b[2]) * sz]);
  return true;
}
/** Nominal size of a machine in cm for the specification: 600 × 610 → «60×60». */
const wmNom = c => `${Math.round(c.w / 50) * 5}×${Math.round(c.d / 50) * 5}`;
/** True when the type of the machine takes water (washer, column), false for a dryer. */
const wmWet = c => c.type !== 'dryer';
/** True when the hot water inlet is on (the property «Подвод воды»: only cold / cold + hot). */
const wmHot = c => wmWet(c) && c.water === 'ch';
/**
 * True when the dryer (alone or in a column) drains the condensate into the sewer; otherwise into its container. A column of an older project (no `drain` in cfg) keeps
 * its container, so that its ports and the generated sewage do not change.
 */
const wmDrySew = c => (c.type === 'dryer' && c.drain !== 'tank') || (c.type === 'column' && c.drain === 'sewer');
/* ---------- connection points: at the side of the body, not behind it (nobody can reach a tap behind a machine) ---------- */
const WM_GAP = 70; // the first tap from the side of the body, mm (the rule: 50–150)
const WM_PITCH = 80; // cold ↔ hot, mm
const WM_ZTAP = 1000; // the height of the taps from the clean floor (the rule: 900–1100)
const WM_ZSIPH = 550; // the height of the trap outlet (the rule: 500–600)
const WM_HOSE = 1500; // the length of the filling and drain hose, mm
const WM_SUP = { auto: 'авто (где больше места)', left: 'слева', right: 'справа', over: 'над машиной' };
/** The free length (mm, up to 1500) beside the body of the machine e on the side sg (+1 — local x > 0, −1 — x < 0) along the wall before the first obstacle of the level. */
function wmFree(e, sg, obs) {
  const c = e.cfg,
    ys = [60, 20 + c.d / 2, 20 + c.d - 40];
  for (let f = 0; f < 1500; f += 25)
    for (const y of ys) {
      const w = LP(e, sg * (c.w / 2 + f + 12), y);
      if (obs.some(o => o.e !== e && inPoly(w, o.poly))) return f;
    }
  return 1500;
}
/** True when the taps may stand over the machine e: a washer with water, not built under a worktop, low enough, nothing of furniture over its plan. */
function wmOverOk(e, obs) {
  const c = e.cfg;
  if (e.kind !== 'washer' || !wmWet(c) || c.type === 'built' || c.type === 'column' || c.h + 150 > 1200) return false;
  const m = LP(e, 0, 20 + c.d / 2);
  return !obs.some(o => o.cls === 'soft' && o.e !== e && inPoly(m, o.poly));
}
/** Resolves the property «Подводы» of the machine e: { tap: 'left' | 'right' | 'over', sew: 'left' | 'right' } (auto — the side with more free wall; left is local x > 0, as seen from the room facing the machine). */
function wmSides0(e) {
  const sup = e.cfg.sup;
  let obs = null;
  const get = () => obs || (obs = sewObstacles());
  let sew;
  if (sup === 'left' || sup === 'right') sew = sup;
  else sew = wmFree(e, 1, get()) > wmFree(e, -1, get()) ? 'left' : 'right';
  return { tap: sup === 'over' && wmOverOk(e, get()) ? 'over' : sew, sew };
}
const wmSidesMemo = new WeakMap();
/** wmSides0 with a memo by the document version and the things the answer depends on. */
function wmSides(e) {
  const c = e.cfg,
    key = [documentState.docVer, e.p.x, e.p.y, e.rot || 0, c.sup, c.type, c.w, c.d, c.h].join('|');
  const m = wmSidesMemo.get(e);
  if (m && m.key === key) return m.v;
  const v = wmSides0(e);
  wmSidesMemo.set(e, { key, v });
  return v;
}
/**
 * The connection points of a washer / dryer / drying cabinet e in its local frame: [{ s (system), d, x, z, n, role ('hvs', 'gvs', 'k', 'kc'), from ([x, y, z] of the hose stub on the machine) }].
 * The points stand on the wall beside the body (50–150 mm off its side, taps at ~1000 mm, the trap outlet at ~550 mm); with «над машиной» the taps stand over the body.
 */
function wmSpots(e) {
  const c = e.cfg,
    w2 = c.w / 2,
    out = [];
  const cab = e.kind === 'drycab';
  const want = cab ? c.drain !== 'tank' : wmWet(c) || wmDrySew(c);
  if (!want) return out;
  const sd = wmSides(e),
    tx = sd.tap === 'over' ? 0 : sd.tap === 'left' ? 1 : -1,
    sx = sd.sew === 'left' ? 1 : -1;
  const tapX = i => (tx ? tx * (w2 + WM_GAP + i * WM_PITCH) : i ? 40 : wmHot(c) ? -40 : 0);
  const tapZ = tx ? WM_ZTAP : Math.max(1000, Math.min(1200, c.h + 150));
  const hs = c.type === 'top' ? c.h - 150 : 700; // the height of the inlets on the back of the machine
  const sf = tx < 0 ? -1 : 1; // the inlet stubs stand on the side of the taps, so that the hoses of the cold and the hot water nest and do not cross
  if (cab)
    out.push({
      s: 'k',
      d: 32,
      x: sx * (w2 + WM_GAP + 40),
      z: WM_ZSIPH,
      role: 'k',
      from: [-w2 + 100, 20, 200],
      n: 'слив конденсата Ø32–40 (в канализацию)'
    });
  else {
    if (wmWet(c))
      out.push({
        s: 'hvs',
        d: 16,
        x: tapX(0),
        z: tapZ,
        role: 'hvs',
        from: [sf * (w2 - 80), 20, hs],
        n: 'кран ¾″ с отсечкой'
      });
    if (wmHot(c))
      out.push({
        s: 'gvs',
        d: 16,
        x: tapX(1),
        z: tapZ,
        role: 'gvs',
        from: [sf * (w2 - 160), 20, hs],
        n: 'кран ¾″ ГВС с отсечкой'
      });
    if (wmWet(c))
      out.push({
        s: 'k',
        d: 50,
        x: sx * (w2 + WM_GAP + 40),
        z: WM_ZSIPH,
        role: 'k',
        from: [-w2 + 120, 20, 300],
        n: 'слив Ø40/50 (сифон с обратным клапаном)'
      });
    if (wmDrySew(c))
      out.push({
        s: 'k',
        d: 32,
        x: sx * (w2 + WM_GAP + 80),
        z: c.type === 'dryer' ? WM_ZSIPH : WM_ZSIPH - 100,
        role: 'kc',
        from: c.type === 'dryer' ? [-w2 + 120, 20, 150] : [w2 - 120, 20, 1050],
        n: 'слив конденсата Ø32 (в канализацию)'
      });
  }
  return out;
}
/** The hose of a point: its length is 1.5 m by default (cfg.hose). Returns [{ role, dist, len }] of the hoses that do not reach the point (dist > len), for the check. */
export function wmShort(e) {
  const len = +e.cfg.hose > 0 ? +e.cfg.hose : WM_HOSE;
  return wmSpots(e)
    .map(q => ({ role: q.role, n: q.n, len, dist: Math.hypot(q.x - q.from[0], 0 - q.from[1], q.z - q.from[2]) }))
    .filter(h => h.dist > h.len);
}
/** True when the world point w with the height z (from the clean floor) is in the projection of the body of the machine e on the wall: its width + 30 mm each side and up to the top of the machine. */
export function wmBehind(e, w, z) {
  const c = e.cfg,
    s = devS(e),
    f = devF(e),
    d = sub(w, e.p);
  const x = dot(d, s),
    y = dot(d, f);
  return Math.abs(x) <= c.w / 2 + 30 && y >= -100 && y <= 20 + c.d && z >= (e.z || 0) && z <= (e.z || 0) + c.h;
}
/** The local frame key of the sides of the machine for the 3D cache (the build depends on the free side). */
const wmKey = e => {
  const sd = wmSides(e);
  // the build depends on the finished face at the points and on the valves of the outlets that serve them
  const t = wmSpots(e).map(q => [
    Math.round(wvFace(e, q.z)),
    ...(woutValveFor(e, q) || []).map(Math.round),
    ...(vtHoseFor(e, q) || []).map(Math.round)
  ]);
  return sd.tap + sd.sew + JSON.stringify(t);
};
/** The panel rows «Подводы» and «Длина шланга» of a machine that has connection points (none for a dryer with a container). */
function wmPanel(e) {
  if (!wmSpots(e).length) return [];
  return [
    ['Подводы', 'cfg.sup', 's', Object.entries(WM_SUP).filter(([k]) => k !== 'over' || e.kind === 'washer')],
    ['Длина шлангов, мм', 'cfg.hose', 'n']
  ];
}
/** The record of the built-in siphon of the machine outlets (library type wmsif: Alca APS6) or null. */
const wmSiphonRec = () => libModelsOf('plumbing', 'wmsif')[0] || null;
/** The origin of the siphon model (the middle of its plate on the finished face fin, the axis of the nozzles) at the point q of the machine: the barb of its elbow is 82 mm over q.z, where the hose of the old graphics ended. */
function wmSiphonOrigin(q, fin) {
  const m = wmSiphonRec().meta.hose;
  return [q.x, fin, q.z + 58 - m.z];
}
/** The end of the hose on the barb of the elbow of the built-in siphon [x, y, z] (local frame of the machine) for the point q, or null when the database has no such siphon. */
function wmSiphonEnd(q, fin) {
  const r = wmSiphonRec();
  if (!r) return null;
  const O = wmSiphonOrigin(q, fin),
    m = r.meta.hose;
  return [O[0] + m.x, O[1] + m.y, O[2] + m.z + 24];
}
/** Hose solver data of the machine e: { jobs (the hoses to route), body (the solid of the machine), wall (the least finished face) }; the inlet hoses end at the valve outlets, the drain hose at the trap. */
function wmHoses(e, spots, tapOut) {
  const c = e.cfg,
    w2 = c.w / 2,
    len = +c.hose > 0 ? +c.hose : WM_HOSE;
  const hoses = [];
  let wall = 0,
    nIn = 0;
  for (const q of spots) {
    const [fx, , fz] = q.from;
    const fin = wvFace(e, q.z);
    wall = Math.max(wall, fin);
    const yA = Math.min(14, (fin + 20) / 2 + 1);
    const A = [fx, yA, fz];
    if (q.s === 'hvs' || q.s === 'gvs') {
      const o = tapOut.get(q);
      const B = [o[0], o[1], o[2] - 16],
        dx = Math.sign(B[0] - A[0]) || 1;
      const over = Math.abs(B[0]) < w2;
      hoses.push({
        q,
        A,
        B,
        kind: over ? 'over' : 'in',
        dx,
        xe: dx * (w2 + 18 + 14 * nIn++),
        yA,
        r: 6,
        R: 50,
        len,
        rib: false,
        col: '#2a2c2f'
      });
    } else {
      const kc = q.role === 'kc',
        rr = kc ? 8 : 11;
      // a built-in trap Viega beside the point: the hose goes down from the barb of its elbow and is pushed on it (no arch, no hook)
      const vv = kc ? null : vtHoseFor(e, q),
        vb = vv || wmSiphonEnd(q, fin);
      if (vb) {
        const dv = Math.sign(vb[0] - A[0]) || 1;
        hoses.push({
          q,
          A,
          B: vb,
          kind: 'in',
          dx: dv,
          xe: dv * (w2 + rr + 8),
          yA,
          r: rr,
          R: 40,
          len,
          rib: true,
          col: '#8f979f',
          kc,
          vt: true,
          al: !vv
        });
        continue;
      }
      const B = [q.x, 60, q.z + 70 + 12],
        dx = Math.sign(B[0] - A[0]) || 1;
      const R = 40,
        xe = B[0] - dx * (2 * R + 12);
      hoses.push({
        q,
        A,
        B,
        kind: 'arch',
        top: kc ? Math.max(fz, q.z + 70) + 60 : q.z + 70 + 90,
        dx,
        xe: Math.abs(xe) < w2 + rr + 8 ? dx * (w2 + rr + 8) : xe,
        yA,
        r: rr,
        R,
        len,
        rib: true,
        col: '#8f979f',
        kc
      });
    }
  }
  return { hoses, wall, body: { x0: -w2, x1: w2, y0: 20, y1: 20 + c.d, z0: 0, z1: c.h } };
}
/** Draws the hoses, the taps and the trap of the machine e (local frame, y = 0 is the wall face); the hoses are routed by the solver: smooth, with the bending radius, not through the body and not through each other. */
function wmBuildConn(mb, e) {
  const spots = wmSpots(e);
  const tapOut = new Map();
  for (const q of spots) {
    if (q.s !== 'hvs' && q.s !== 'gvs') continue;
    const fin = wvFace(e, q.z);
    let out = woutValveFor(e, q);
    if (!out) {
      // the own tap of the machine: the angle valve on the finished face (the thread of its elbow ends there, the pipe is in the wall)
      mb.tag('Кран ¾″' + (q.s === 'gvs' ? ' ГВС' : '') + ' (угловой вентиль Schell)');
      out = wvValve(mb, '033000699', [q.x, fin, q.z]);
    }
    tapOut.set(q, out);
  }
  const { hoses, wall, body } = wmHoses(e, spots, tapOut);
  const res = hsSolve(hoses, { wall, floor: 0, box: body });
  hoses.forEach((h, k) => {
    const q = h.q,
      { pts } = res[k];
    const [fx, , fz] = q.from;
    if (!h.rib) {
      mb.tag(q.s === 'gvs' ? 'Шланг заливной ¾″ ГВС (резиновый)' : 'Шланг заливной ¾″ (резиновый)');
      mb.tube([fx, 20, fz], [fx, h.A[1], fz], 7, CHR, 10);
      hoseSweep(mb, pts, h.r, h.col);
      // the union nuts ¾″ at both ends: on the stub of the machine and on the outlet of the valve
      mb.tag('Гайка накидная ¾″ шланга');
      const o = tapOut.get(q);
      mb.tube([o[0], o[1], o[2] + 2], [o[0], o[1], o[2] - 16], 11, PCHR, 8);
      const d0 = pts[1].map((v, i) => v - pts[0][i]),
        l0 = Math.hypot(...d0) || 1;
      mb.tube(
        pts[0],
        pts[0].map((v, i) => v + (d0[i] / l0) * 14),
        9,
        PCHR,
        8
      );
    } else {
      const kc = h.kc;
      if (h.al) {
        // the built-in siphon of the model of the manufacturer (nothing is drawn until it is loaded)
        const r = wmSiphonRec(),
          M = r && libModel(r.id);
        if (M) {
          const O = wmSiphonOrigin(q, wvFace(e, q.z));
          libModelPut(mb, M, r.parts, (px, py, pz) => [O[0] + px, O[1] + py, O[2] + pz]);
        }
      }
      mb.tag(kc ? 'Шланг слива конденсата (гофра)' : 'Шланг сливной (гофра)');
      mb.tube([fx, 20, fz], [fx, h.A[1], fz], h.r * 0.5, h.col, 10);
      hoseSweep(mb, pts, h.r, h.col, true);
      if (h.vt) return;
      // the U-hook holds the arch of the hose over the trap: at the highest point of the end part, across the hose
      let hi = pts.length - 1;
      for (let i = Math.floor(pts.length / 2); i < pts.length; i++) if (pts[i][2] > pts[hi][2]) hi = i;
      mb.tag('U-крюк на сифоне');
      const p = pts[hi],
        t = pts[Math.min(pts.length - 1, hi + 1)].map((v, i) => v - pts[Math.max(0, hi - 1)][i]);
      uHook(mb, p[0], p[1], p[2] + h.r + 4 - 20, '#e4e7ea', Math.abs(t[0]) > Math.abs(t[1]));
    }
  });
}
Object.assign(FIXK.washer, {
  n: 'Стиральная машина',
  cat: 3, // plumbing category «Чистовая» (type 3), read by the category field of the merge W4
  cfg: () => ({
    type: 'front',
    w: 600,
    d: 600,
    h: 850,
    kg: 7,
    pw: 2200,
    col: '#f2f3f4',
    water: 'c',
    sup: 'auto',
    hose: 1500
  }),
  ports: e => wmSpots(e).map(q => ({ s: q.s, d: q.d, x: q.x, y: wvFace(e, q.z), z: q.z, n: q.n })),
  k3: e => [
    libModelReady((wmRec('wmach') || {}).id),
    libModelReady((wmRec('dmach') || {}).id),
    libModelReady((wmSiphonRec() || {}).id),
    wmKey(e)
  ],
  plan: e => {
    const c = e.cfg,
      w = c.w / 2;
    const out = [
      {
        poly: [
          [-w, 20],
          [w, 20],
          [w, 20 + c.d],
          [-w, 20 + c.d]
        ]
      }
    ];
    if (c.type === 'top')
      out.push({
        poly: [
          [-w + 40, 80],
          [w - 40, 80],
          [w - 40, c.d - 60],
          [-w + 40, c.d - 60]
        ],
        dash: true
      });
    else
      out.push({
        poly: [
          [-w * 0.6, 20 + c.d],
          [w * 0.6, 20 + c.d],
          [w * 0.6, 20 + c.d + 40],
          [-w * 0.6, 20 + c.d + 40]
        ],
        dash: true
      });
    return out;
  },
  build(mb, e) {
    const c = e.cfg,
      w = c.w / 2,
      y1 = 20 + c.d;
    const body = (z0, h, label, dryer) => {
      // base graphics of the library (no brand); the vertical-loading machine has none and keeps the procedural drawing
      if (c.type !== 'top' && wmPut(mb, c, dryer || c.type === 'dryer' ? 'dmach' : 'wmach', z0, h)) return;
      mb.tag(label);
      mb.rbox(-w, 20, z0, w, y1, z0 + h, 18, c.col);
      mb.tag('Панель управления');
      mb.box(-w + 20, y1, z0 + h - 120, w - 20, y1 + 4, z0 + h - 30, '#e3e6e9');
      if (c.type === 'top' && !dryer) return;
      // door: a ring and the glass, on the front face
      mb.tag(dryer ? 'Люк сушильной машины' : 'Люк');
      const zc = z0 + h * 0.46,
        R = Math.min(w * 0.68, h * 0.3);
      const ring = [];
      for (let k = 0; k <= 32; k++) {
        const t = (k / 32) * Math.PI * 2;
        ring.push([Math.cos(t) * R, y1 + 10, zc + Math.sin(t) * R]);
      }
      mb.smooth(true);
      mb.sweep(ring, 16, '#9aa1a9', 12);
      mb.smooth(false);
      mb.tag('Стекло люка');
      const gl = [];
      for (let k = 0; k <= 32; k++) {
        const t = (k / 32) * Math.PI * 2;
        gl.push([Math.cos(t) * (R - 14), y1 + 6, zc + Math.sin(t) * (R - 14)]);
      }
      for (let k = 0; k < 32; k++) mb.tri3('#53606c', [0, y1 + 6, zc], gl[k + 1], gl[k], 0.75);
    };
    if (c.type === 'column') {
      body(0, 850, 'Стиральная машина', false);
      mb.tag('Соединительный элемент колонны');
      mb.box(-w, 20, 850, w, y1, 870, '#d9dde1');
      body(870, Math.max(600, c.h - 870), 'Сушильная машина', true);
    } else if (c.type === 'top') {
      body(0, c.h, 'Стиральная машина', false);
      mb.tag('Крышка загрузки');
      mb.box(-w + 40, 80, c.h, w - 40, c.d - 60, c.h + 6, '#dfe3e7');
    } else body(0, c.h, c.type === 'dryer' ? 'Сушильная машина' : 'Стиральная машина', c.type === 'dryer');
    // hoses, taps and the trap on the wall beside the body
    wmBuildConn(mb, e);
  },
  panel: e => [
    ['Исполнение', 'cfg.type', 's', Object.entries(WM_K).map(([k, v]) => [k, v.n])],
    ['Ширина', 'cfg.w', 'n'],
    ['Глубина', 'cfg.d', 'n'],
    ['Высота', 'cfg.h', 'n'],
    ['Загрузка, кг', 'cfg.kg', 'n'],
    ['Мощность, Вт', 'cfg.pw', 'n'],
    ...(wmWet(e.cfg)
      ? [
          [
            'Подвод воды',
            'cfg.water',
            's',
            [
              ['c', 'только ХВС'],
              ['ch', 'ХВС + ГВС']
            ]
          ]
        ]
      : []),
    ...(e.cfg.type === 'dryer' || e.cfg.type === 'column'
      ? [
          [
            'Слив конденсата',
            'cfg.drain',
            's',
            e.cfg.type === 'dryer'
              ? [
                  ['sewer', 'в канализацию'],
                  ['tank', 'в контейнер']
                ]
              : [
                  ['tank', 'в контейнер'],
                  ['sewer', 'в канализацию']
                ]
          ]
        ]
      : []),
    ...wmPanel(e),
    ['Цвет', 'cfg.col', 'c']
  ],
  onSet(e, p, v) {
    if (p === 'cfg.type' && WM_K[v])
      Object.assign(
        e.cfg,
        { w: WM_K[v].w, d: WM_K[v].d, h: WM_K[v].h, kg: WM_K[v].kg, pw: WM_K[v].pw },
        WM_K[v].drain ? { drain: WM_K[v].drain } : {}
      );
  },
  info: e => {
    const c = e.cfg;
    const water = wmWet(c)
      ? `Вода: кран ¾″ с отсечкой${wmHot(c) ? ' на ХВС и второй на ГВС (стиральная машина берёт горячую воду напрямую, подводка ГВС ¾″ рядом с ХВС)' : ''}, давление 0,1–1 МПа. Слив — в сифон с обратным клапаном, точка слива не выше 600–800 мм от пола.`
      : 'Воды нет: слив конденсата Ø32 — в канализацию (К1) или в контейнер машины.';
    return [
      'Подключение',
      WM_K[c.type] ? WM_K[c.type].n : '',
      `<p class="hint" style="margin:4px 0">${esc(water)} Питание: розетка IP44 с заземлением, отдельная группа ${c.type === 'column' ? '2 × 16 А (две машины)' : '16 А'} с УЗО 30 мА, кабель 3×2,5. Под машину — ровное основание, вокруг ≥ 10–20 мм на вибрацию.</p>`
    ];
  },
  spec: e => {
    const c = e.cfg;
    const K = WM_K[c.type] || WM_K.front;
    const wet = wmWet(c);
    const hl = String((+c.hose > 0 ? +c.hose : WM_HOSE) / 1000).replace('.', ',');
    return [
      c.type === 'dryer'
        ? ['wd' + c.w + c.d, `Сушильная машина с тепловым насосом ${wmNom(c)}, ${c.kg} кг`]
        : ['wm' + c.type + c.w + c.d, `Стиральная машина ${wmNom(c)}, ${K.n}, ${c.kg} кг`],
      ...(c.type === 'column' ? [['wmdr' + c.w, 'Сушильная машина + соединительный элемент колонны']] : []),
      ...(wet ? [['wmv', 'Кран шаровой ¾″ для стиральной машины']] : []),
      ...(wmHot(c)
        ? [
            ['wmvh', 'Кран шаровой ¾″ ГВС для стиральной машины (второй вентиль)'],
            ['wmhh' + hl, `Шланг заливной ¾″ ГВС, ${hl} м (второй шланг, резиновый, термостойкий)`]
          ]
        : []),
      ...(wet ? [['wmhs' + hl, `Шланг заливной ¾″, ${hl} м (резиновый, с гайками)`]] : []),
      ...(wet ? [['wmgd' + hl, `Шланг сливной (гофра), ${hl} м, с U-крюком`]] : []),
      ...(wet ? [['wms', 'Сифон с отводом и обратным клапаном (для стиральной машины)']] : []),
      ...(wmDrySew(c) ? [['wmsd', 'Отвод Ø32 для слива конденсата сушильной машины в канализацию (К1)']] : []),
      ...(wmDrySew(c) ? [['wmkh' + hl, `Шланг слива конденсата (гофра), ${hl} м`]] : [])
    ];
  }
});

/** The drying cabinet (a vertical wardrobe for clothes): graphics of the library kind 'dcab'; a box with a door and a vent stub is drawn until it is loaded. */
FIXK.drycab = {
  n: 'Сушильный шкаф',
  cat: 3, // plumbing category «Чистовая» (type 3), read by the category field of the merge W4
  cfg: () => ({
    w: 600,
    d: 635,
    h: 1780,
    pw: 2000,
    drain: 'sewer',
    vent: 'none',
    col: '#f2f3f4',
    sup: 'auto',
    hose: 1500
  }),
  ports: e => wmSpots(e).map(q => ({ s: q.s, d: q.d, x: q.x, y: wvFace(e, q.z), z: q.z, n: q.n })),
  k3: e => [
    libModelReady((libModelsOf('plumbing', 'dcab').find(m => m.def) || {}).id),
    libModelReady((wmSiphonRec() || {}).id),
    wmKey(e)
  ],
  plan: e => {
    const c = e.cfg,
      w = c.w / 2;
    return [
      {
        poly: [
          [-w, 20],
          [w, 20],
          [w, 20 + c.d],
          [-w, 20 + c.d]
        ]
      },
      {
        poly: [
          [-w + 30, 20 + c.d],
          [w - 30, 20 + c.d],
          [w - 30, 20 + c.d + 30],
          [-w + 30, 20 + c.d + 30]
        ],
        dash: true
      }
    ];
  },
  build(mb, e) {
    const c = e.cfg,
      w = c.w / 2,
      y1 = 20 + c.d;
    const rec = libModelsOf('plumbing', 'dcab').find(m => m.def);
    const m = rec && libModel(rec.id);
    if (m) {
      const b = rec.bbox,
        sx = c.w / (b[3] - b[0]),
        sy = c.d / (b[4] - b[1]),
        sz = c.h / (b[5] - b[2]);
      libModelPut(mb, m, ['body'], (x, y, z) => [x * sx, 20 + (y - b[1]) * sy, (z - b[2]) * sz]);
    } else {
      mb.tag('Корпус сушильного шкафа');
      mb.rbox(-w, 20, 0, w, y1, c.h, 10, c.col);
      mb.tag('Дверь');
      mb.box(-w + 15, y1, 80, w - 15, y1 + 6, c.h - 40, '#e3e6e9');
      mb.tag('Ручка');
      mb.box(w - 60, y1 + 6, c.h * 0.45, w - 45, y1 + 30, c.h * 0.45 + 160, '#9aa1a9');
    }
    // the condensate hose to the trap on the wall beside the cabinet
    wmBuildConn(mb, e);
  },
  panel: e => [
    ['Ширина', 'cfg.w', 'n'],
    ['Глубина', 'cfg.d', 'n'],
    ['Высота', 'cfg.h', 'n'],
    ['Мощность, Вт', 'cfg.pw', 'n'],
    [
      'Слив конденсата',
      'cfg.drain',
      's',
      [
        ['sewer', 'в канализацию'],
        ['tank', 'в контейнер']
      ]
    ],
    [
      'Вытяжка',
      'cfg.vent',
      's',
      [
        ['none', 'нет'],
        ['duct', 'в воздуховод (по желанию)']
      ]
    ],
    ...wmPanel(e),
    ['Цвет', 'cfg.col', 'c']
  ],
  info: e => [
    'Подключение',
    'сушильный шкаф',
    `<p class="hint" style="margin:4px 0">Воды нет. Слив конденсата Ø32–40 — в канализацию (К1) или в контейнер шкафа. Вытяжка — не нужна (конденсационный), по желанию воздуховод Ø100 наверху. Питание: розетка с заземлением, отдельная группа 16 А с УЗО 30 мА, кабель 3×2,5.</p>`
  ],
  spec: e => [
    [
      'dcab' + e.cfg.w + e.cfg.d + e.cfg.h,
      `Сушильный шкаф ${Math.round(e.cfg.w / 10)}×${Math.round(e.cfg.d / 10)}×${Math.round(e.cfg.h / 10)} см, ${e.cfg.pw} Вт`
    ],
    ...(e.cfg.drain !== 'tank' ? [['wmsd', 'Отвод Ø32 для слива конденсата сушильной машины в канализацию (К1)']] : []),
    ...(e.cfg.drain !== 'tank'
      ? [
          [
            'wmkh' + String((+e.cfg.hose > 0 ? +e.cfg.hose : WM_HOSE) / 1000).replace('.', ','),
            `Шланг слива конденсата (гофра), ${String((+e.cfg.hose > 0 ? +e.cfg.hose : WM_HOSE) / 1000).replace('.', ',')} м`
          ]
        ]
      : [])
  ]
};

/* ---------- storage water heater ---------- */
const BL_K = {
  round: 'круглый вертикальный',
  horiz: 'круглый горизонтальный',
  flat: 'плоский (узкий)'
};
/** Body sizes of a storage heater by its volume and shape: { D or W×T, H }. */
function boilerSize(vol, type) {
  const v = Math.max(10, +vol || 80);
  if (type === 'flat') {
    // flat 30…100 l: 520 wide, 260–290 thick
    const T = v <= 50 ? 260 : 290;
    return { W: 520, T, H: Math.round(470 + v * 8.3) };
  }
  const D = v <= 30 ? 360 : v <= 50 ? 400 : v <= 100 ? 450 : v <= 150 ? 520 : 560;
  const H = Math.round((v / 1000 / (Math.PI * ((D - 60) / 2000) ** 2)) * 1000 + 140);
  return { D, H };
}
Object.assign(FIXK.boiler, {
  n: 'Водонагреватель накопительный (бойлер)',
  cfg: () => ({ type: 'round', vol: 80, pw: 2000, z: 1200, phase: 1 }),
  ports: e => {
    const c = e.cfg,
      S_ = boilerSize(c.vol, c.type);
    const dep = c.type === 'flat' ? S_.T : S_.D;
    const zb = c.type === 'horiz' ? c.z + dep / 2 : c.z;
    return [
      { s: 'hvs', d: 20, x: -50, y: dep / 2, z: zb - 120, n: 'вход ХВС ½″ (через группу безопасности)' },
      { s: 'gvs', d: 20, x: 50, y: dep / 2, z: zb - 120, n: 'выход ГВС ½″' }
    ];
  },
  plan: e => {
    const c = e.cfg,
      S_ = boilerSize(c.vol, c.type);
    if (c.type === 'flat')
      return [
        {
          poly: [
            [-S_.W / 2, 0],
            [S_.W / 2, 0],
            [S_.W / 2, S_.T],
            [-S_.W / 2, S_.T]
          ]
        }
      ];
    if (c.type === 'horiz')
      return [
        {
          poly: [
            [-S_.H / 2, 0],
            [S_.H / 2, 0],
            [S_.H / 2, S_.D],
            [-S_.H / 2, S_.D]
          ]
        }
      ];
    return [{ circ: [0, S_.D / 2, S_.D / 2] }];
  },
  k3: e => JSON.stringify(e.cfg),
  build(mb, e) {
    const c = e.cfg,
      S_ = boilerSize(c.vol, c.type);
    mb.tag('Водонагреватель накопительный');
    mb.smooth(true);
    let zb = c.z,
      dep;
    if (c.type === 'flat') {
      dep = S_.T;
      mb.rbox(-S_.W / 2, 0, c.z, S_.W / 2, S_.T, c.z + S_.H, 40, '#eef0f2');
      mb.tag('Панель управления');
      mb.box(-60, S_.T, c.z + S_.H * 0.55, 60, S_.T + 4, c.z + S_.H * 0.55 + 60, '#2e3338');
    } else if (c.type === 'horiz') {
      dep = S_.D;
      zb = c.z + S_.D / 2;
      const r = S_.D / 2;
      const ring = [
        [-S_.H / 2, r, c.z + r],
        [S_.H / 2, r, c.z + r]
      ];
      mb.sweep(ring, r, '#eef0f2', 32, 1, true);
    } else {
      dep = S_.D;
      mb.cyl(0, S_.D / 2, c.z, c.z + S_.H, S_.D / 2, '#eef0f2', 32);
      mb.cyl(0, S_.D / 2, c.z - 50, c.z, S_.D / 2 - 30, '#dfe2e6', 32, 1, S_.D / 2 - 90);
      mb.tag('Терморегулятор');
      mb.cyl(0, S_.D / 2, c.z - 70, c.z - 50, 40, '#3a4046', 16);
    }
    mb.smooth(false);
    // connections and the safety group
    mb.tag('Группа безопасности (клапан 8 бар, кран, тройник)');
    for (const [x, col] of [
      [-50, '#3b82c4'],
      [50, '#d0453b']
    ])
      mb.tube([x, dep / 2, zb - (c.type === 'horiz' ? 0 : 50)], [x, dep / 2, zb - 220], 10, col, 10);
    mb.box(-90, dep / 2 - 20, zb - 260, -20, dep / 2 + 20, zb - 200, CHR);
    mb.tag('Кронштейн');
    mb.box(
      -S_.D * 0.3 || -150,
      0,
      c.z + (S_.H || 600) * 0.75,
      (S_.D || 300) * 0.3,
      20,
      c.z + (S_.H || 600) * 0.75 + 60,
      '#7b838c'
    );
  },
  panel: e => [
    ['Исполнение', 'cfg.type', 's', Object.entries(BL_K)],
    ['Объём, л', 'cfg.vol', 'n'],
    ['Мощность ТЭН, Вт', 'cfg.pw', 'n'],
    ['Низ корпуса', 'cfg.z', 'n']
  ],
  info: e => {
    const c = e.cfg,
      S_ = boilerSize(c.vol, c.type);
    const I = c.pw / 230;
    const kg = Math.round(c.vol * 1.25 + 15);
    const t = Math.round(((c.vol * 4.19 * 45) / (c.pw / 1000) / 3600) * 60);
    return [
      'Расчёт',
      `${c.vol} л`,
      `<p class="hint" style="margin:4px 0">Корпус ≈ ${S_.D ? 'Ø' + S_.D : S_.W + '×' + S_.T} × ${S_.H} мм. Масса с водой ≈ ${kg} кг — крепление на анкеры в несущую стену или закладную в ГКЛ. Нагрев с 10 до 55 °C ≈ ${t} мин. Ток ${I.toFixed(1)} А: розетка с заземлением IP44 или отдельная линия 3×2,5, автомат 16 А, УЗО 30 мА. На входе ХВС — группа безопасности, слив клапана — в канализацию. Снизу — ≥ 300 мм свободно для обслуживания, сбоку — доступ к анодному узлу.</p>`
    ];
  },
  spec: e => {
    const c = e.cfg;
    return [
      [
        'blr' + c.type + c.vol,
        `Водонагреватель накопительный ${BL_K[c.type] || ''} ${c.vol} л, ${(c.pw / 1000).toFixed(1)} кВт`
      ],
      ['blrv', 'Группа безопасности водонагревателя (клапан 8 бар, кран, тройник)'],
      ['blra', 'Анкеры / кронштейн крепления водонагревателя (комплект)']
    ];
  }
});

/* ---------- instantaneous water heater ---------- */
const WH_K = {
  tap: { n: 'на кран (безнапорный)', pw: 3500, w: 160, h: 260, d: 110, ph: 1 },
  one: { n: 'напорный, 1 фаза', pw: 8000, w: 230, h: 370, d: 110, ph: 1 },
  three: { n: 'напорный, 3 фазы', pw: 18000, w: 470, h: 470, d: 140, ph: 3 }
};
/** Line of the heater: current, cable, breaker. */
function wheaterLine(pw, ph) {
  const I = ph === 3 ? pw / (Math.sqrt(3) * 400) : pw / 230;
  // copper, hidden wiring: cross-section → breaker
  const tab = [
    [1.5, 10],
    [2.5, 16],
    [4, 32],
    [6, 40],
    [10, 50],
    [16, 63]
  ];
  const row = tab.find(([, brk]) => brk >= I) || tab[tab.length - 1];
  return { I, sect: row[0], brk: row[1], cable: `ВВГнг(А)-LS ${ph === 3 ? 5 : 3}×${String(row[0]).replace('.', ',')}` };
}
FIXK.wheater = {
  n: 'Водонагреватель проточный',
  cat: 4,
  cfg: () => ({ type: 'one', pw: 8000, z: 1400 }),
  ports: e => {
    const c = e.cfg;
    const K = WH_K[c.type] || WH_K.one;
    return [
      { s: 'hvs', d: 16, x: -40, y: K.d / 2, z: c.z - 30, n: 'вход ХВС ½″' },
      { s: 'gvs', d: 16, x: 40, y: K.d / 2, z: c.z - 30, n: 'выход ГВС ½″' }
    ];
  },
  plan: e => {
    const K = WH_K[e.cfg.type] || WH_K.one;
    return [
      {
        poly: [
          [-K.w / 2, 0],
          [K.w / 2, 0],
          [K.w / 2, K.d],
          [-K.w / 2, K.d]
        ]
      }
    ];
  },
  k3: e => JSON.stringify(e.cfg),
  build(mb, e) {
    const c = e.cfg;
    const K = WH_K[c.type] || WH_K.one;
    mb.tag('Водонагреватель проточный');
    mb.smooth(true);
    mb.rbox(-K.w / 2, 0, c.z, K.w / 2, K.d, c.z + K.h, 18, '#f3f4f5');
    mb.smooth(false);
    mb.tag('Индикатор');
    mb.box(-30, K.d, c.z + K.h * 0.62, 30, K.d + 3, c.z + K.h * 0.62 + 24, '#2e3338');
    mb.tag('Подключения ХВС / ГВС');
    mb.tube([-40, K.d / 2, c.z], [-40, K.d / 2, c.z - 120], 8, '#3b82c4', 8);
    mb.tube([40, K.d / 2, c.z], [40, K.d / 2, c.z - 120], 8, '#d0453b', 8);
    if (c.type === 'tap') {
      mb.tag('Излив и лейка');
      mb.tube([0, K.d, c.z + 40], [0, K.d + 160, c.z + 40], 9, CHR, 10);
    }
  },
  panel: e => [
    ['Исполнение', 'cfg.type', 's', Object.entries(WH_K).map(([k, v]) => [k, v.n])],
    ['Мощность, Вт', 'cfg.pw', 'n'],
    ['Низ корпуса', 'cfg.z', 'n']
  ],
  onSet(e, p, v) {
    if (p === 'cfg.type' && WH_K[v]) e.cfg.pw = WH_K[v].pw;
  },
  info: e => {
    const c = e.cfg;
    const K = WH_K[c.type] || WH_K.one;
    const L = wheaterLine(c.pw, K.ph);
    const flow = (c.pw / 1000 / (4.19 * 25)) * 60; // l/min with Δt 25 °C
    return [
      'Расчёт',
      `${(c.pw / 1000).toFixed(1)} кВт`,
      `<p class="hint" style="margin:4px 0">Производительность ≈ ${flow.toFixed(1).replace('.', ',')} л/мин при нагреве на 25 °C${flow < 4 ? ' — хватит на кухонную мойку или раковину, не на душ' : flow < 7 ? ' — одна точка (душ или мойка)' : ' — две точки одновременно'}. Ток ${L.I.toFixed(1).replace('.', ',')} А: отдельная линия от щита ${esc(L.cable)}, автомат ${L.brk} А, УЗО/дифавтомат 30 мА${K.ph === 3 ? '; нужен трёхфазный ввод' : c.pw > 7000 ? '; проверьте разрешённую мощность ввода' : ''}. Розетка не применяется — только стационарное подключение.</p>`
    ];
  },
  spec: e => {
    const c = e.cfg;
    const K = WH_K[c.type] || WH_K.one;
    const L = wheaterLine(c.pw, K.ph);
    return [
      ['wh' + c.type + c.pw, `Водонагреватель проточный ${K.n}, ${(c.pw / 1000).toFixed(1)} кВт`],
      [
        'whb' + L.brk + K.ph,
        `Автомат ${K.ph === 3 ? '3P' : '1P'} ${L.brk} А + УЗО 30 мА для проточного водонагревателя`
      ]
    ];
  }
};

/* ---------- towel warmers ---------- */
const TW_SHAPE = {
  ladder: 'лесенка',
  m: 'М-образный',
  u: 'U-образный',
  shelf: 'лесенка с полкой'
};
const TW_COL = {
  chrome: ['хром', '#c7ccd2'],
  black: ['чёрный матовый', '#2b2d30'],
  white: ['белый', '#eef0f2'],
  bronze: ['бронза', '#9a7550']
};
Object.assign(FIXK.towel, {
  n: 'Полотенцесушитель',
  cfg: () => ({
    kind: 'water',
    shape: 'ladder',
    w: 500,
    h: 800,
    z: 900,
    con: 'side',
    col: 'chrome',
    pw: 300,
    wiring: 'hidden'
  }),
  ports: e =>
    e.cfg.kind === 'water'
      ? e.cfg.con === 'bottom'
        ? [
            { s: 'gvs', d: 20, x: -e.cfg.w / 2 + 25, y: 0, z: e.cfg.z - 60, n: 'подача ½″ (нижнее подключение)' },
            { s: 'gvc', d: 20, x: e.cfg.w / 2 - 25, y: 0, z: e.cfg.z - 60, n: 'обратка ½″' }
          ]
        : [
            {
              s: 'gvs',
              d: 20,
              x: -e.cfg.w / 2 + 25,
              y: 0,
              z: e.cfg.z + (e.cfg.shape === 'm' || e.cfg.shape === 'u' ? e.cfg.h - 60 : e.cfg.h - 80),
              n: 'подача ½″'
            },
            { s: 'gvc', d: 20, x: -e.cfg.w / 2 + 25, y: 0, z: e.cfg.z + 60, n: 'обратка ½″' }
          ]
      : [],
  plan: e => [
    {
      poly: [
        [-e.cfg.w / 2, 0],
        [e.cfg.w / 2, 0],
        [e.cfg.w / 2, e.cfg.shape === 'shelf' ? 250 : 90],
        [-e.cfg.w / 2, e.cfg.shape === 'shelf' ? 250 : 90]
      ]
    }
  ],
  k3: e => JSON.stringify(e.cfg),
  build(mb, e) {
    const c = e.cfg;
    const col = (TW_COL[c.col] || TW_COL.chrome)[1];
    const y = 70,
      x0 = -c.w / 2 + 25,
      x1 = c.w / 2 - 25;
    mb.tag('Полотенцесушитель');
    mb.smooth(true);
    if (c.shape === 'm' || c.shape === 'u') {
      // a bent tube: up, across, down (M — with a dip in the middle)
      const top = c.z + c.h,
        bot = c.z;
      const pts =
        c.shape === 'u'
          ? [
              [x0, y, bot],
              [x0, y, top],
              [x1, y, top],
              [x1, y, bot]
            ]
          : [
              [x0, y, bot],
              [x0, y, top],
              [(x0 + x1) / 2, y, bot + c.h * 0.35],
              [x1, y, top],
              [x1, y, bot]
            ];
      mb.sweep(pts, 16, col, 14);
    } else {
      for (const x of [x0, x1]) mb.cyl(x, y, c.z, c.z + c.h, 15, col, 14);
      const n = Math.max(3, Math.round(c.h / 110));
      for (let i = 0; i < n; i++) {
        const z = c.z + 40 + ((c.h - 80) * i) / (n - 1);
        mb.tube([x0, y, z], [x1, y, z], 10, col, 10);
      }
      if (c.shape === 'shelf') {
        mb.tag('Полка');
        for (let i = 0; i < 5; i++) {
          const yy = y + 30 + i * 40;
          mb.tube([x0, yy, c.z + c.h], [x1, yy, c.z + c.h], 7, col, 8);
        }
      }
    }
    mb.smooth(false);
    // connections to the wall
    mb.tag(c.kind === 'water' ? 'Отводы и краны «американка»' : 'Крепления');
    for (const zz of c.kind === 'water' && c.con === 'bottom' ? [] : [c.z + 60, c.z + c.h - 80])
      for (const x of c.kind === 'water' ? [x0] : [x0, x1]) mb.tube([x, 0, zz], [x, y, zz], 9, col, 10);
    if (c.kind === 'water' && c.con === 'bottom')
      for (const x of [x0, x1]) mb.tube([x, y, c.z], [x, y, c.z - 70], 10, col, 10);
    if (c.kind === 'el') {
      mb.tag(c.wiring === 'plug' ? 'Вилка и шнур' : 'Скрытое подключение (выход кабеля)');
      mb.box(x1 - 25, 0, c.z + 20, x1 + 25, 30, c.z + 70, '#e9ecef');
    }
  },
  panel: e => [
    [
      'Тип',
      'cfg.kind',
      's',
      [
        ['water', 'водяной (от ГВС / отопления)'],
        ['el', 'электрический']
      ]
    ],
    ['Форма', 'cfg.shape', 's', Object.entries(TW_SHAPE)],
    ['Ширина', 'cfg.w', 'n'],
    ['Высота', 'cfg.h', 'n'],
    ['Низ', 'cfg.z', 'n'],
    ['Цвет', 'cfg.col', 's', Object.entries(TW_COL).map(([k, v]) => [k, v[0]])],
    ...(e.cfg.kind === 'water'
      ? [
          [
            'Подключение',
            'cfg.con',
            's',
            [
              ['side', 'боковое'],
              ['bottom', 'нижнее']
            ]
          ]
        ]
      : [
          ['Мощность, Вт', 'cfg.pw', 'n'],
          [
            'Питание',
            'cfg.wiring',
            's',
            [
              ['hidden', 'скрытое (выход кабеля)'],
              ['plug', 'вилка в розетку']
            ]
          ]
        ])
  ],
  info: e => {
    const c = e.cfg;
    return [
      'Подключение',
      c.kind === 'water' ? 'водяной' : 'электрический',
      `<p class="hint" style="margin:4px 0">${
        c.kind === 'water'
          ? 'Подключение к ГВС с циркуляцией (иначе тёплый только при разборе воды) или к отоплению. Краны «американка» на подаче и обратке, байпас на стояке; уклон подводок — к стояку.'
          : `Мощность ${escNum(c.pw)} Вт. ${c.wiring === 'plug' ? 'Розетка IP44 рядом (не над ванной).' : 'Скрытый вывод кабеля 3×1,5 в подрозетник за прибором, группа с УЗО 30 мА.'} В ванной — вне зоны 0–1 (не ближе 600 мм от края ванны/душа).`
      }</p>`
    ];
  },
  spec: e => {
    const c = e.cfg;
    return [
      [
        'tw' + c.kind + c.shape + c.w + c.h + c.col,
        `Полотенцесушитель ${c.kind === 'water' ? 'водяной' : 'электрический ' + c.pw + ' Вт'}, ${TW_SHAPE[c.shape] || ''}, ${c.w}×${c.h}, ${(TW_COL[c.col] || TW_COL.chrome)[0]}`
      ],
      ...(c.kind === 'water' ? [['twv', 'Кран «американка» ½″ для полотенцесушителя', 2]] : [])
    ];
  }
});

/* ---------- tools in their sections ---------- */
defineTools({
  boiler: {
    command: { t: 'БОЙЛЕР', m: () => mkFix('boiler'), a: ['boiler', 'бойлер', 'водонагреватель', 'накопительный'] },
    title: 'Водонагреватель накопительный: объём → размеры, группа безопасности · БОЙЛЕР',
    icon: '<rect x="6" y="2.5" width="8" height="13" rx="4"/><path d="M8.5 15.5v2M11.5 15.5v2"/><path d="M8.5 8h3"/>'
  },
  wheater: {
    command: { t: 'ПРОТОЧНЫЙ', m: () => mkFix('wheater'), a: ['wheater', 'проточный', 'проточник'] },
    title: 'Водонагреватель проточный: мощность → расход, кабель и автомат · ПРОТОЧНЫЙ',
    icon: '<rect x="5.5" y="3" width="9" height="11" rx="2"/><path d="M8 14v3M12 14v3"/><path d="M10.5 6l-2 3h3l-2 3"/>'
  },
  washer: {
    command: { t: 'СТИРАЛКА', m: () => mkFix('washer'), a: ['washer', 'стиралка', 'стиральная'] },
    title: 'Стиральная и сушильная машины (в т. ч. колонна), подвод ХВС или ХВС + ГВС · СТИРАЛКА',
    icon: '<rect x="4" y="2.5" width="12" height="15" rx="1.5"/><circle cx="10" cy="11" r="3.6"/><path d="M6.5 5h3"/>'
  },
  drycab: {
    command: { t: 'СУШКАБ', m: () => mkFix('drycab'), a: ['drycab', 'сушкаб', 'сушильныйшкаф'] },
    title: 'Сушильный шкаф для одежды: слив конденсата, питание · СУШКАБ',
    icon: '<rect x="5" y="1.5" width="10" height="17" rx="1.2"/><path d="M10 3.5v13"/><path d="M8.3 9v2M11.7 9v2"/>'
  },
  towel: {
    command: { t: 'СУШИТЕЛЬ', m: () => mkFix('towel'), a: ['towel', 'сушитель', 'полотенцесушитель'] },
    title: 'Полотенцесушитель водяной или электрический · СУШИТЕЛЬ',
    icon: '<path d="M6 3v14M14 3v14"/><path d="M6 6h8M6 9.5h8M6 13h8"/>'
  }
});
