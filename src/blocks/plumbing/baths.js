/**
 * blocks/plumbing/baths
 *
 * Baths: built-in (screen/podium) and freestanding.
 */
import { add, dot, mul, sub } from '../../core/geom.js';
import { ringAt, ringScale, sanLoft, sanStrip, seRing } from '../../core/loft.js';
import { roundPath } from '../../core/mesh.js';
import { query } from '../../core/query.js';
import { CUTK, addRH, hatchesNear, rectSub, wallInfo } from '../building/index.js';
import { libModel, libModelInfo, libModelPut, libModelReady, libModelsOf } from '../catalog/index.js';
import {
  FACE_BLOCKERS,
  FINM,
  TILEF,
  faceFinishAt,
  isTileK,
  sideObstacles,
  tileCfg,
  tileGlue,
  tileGrout,
  tileLayout
} from '../finishes/index.js';
import { LP, devF, devS } from '../routing/index.js';
import { cR, esc, hexOk } from '../uikit/index.js';
import { CHR, FIXK } from './fixtures.js';
import { gofra, partHex } from './plumb-parts.js';

/* baths: встраиваемые (экран / обстройка с плиткой / на ножках) и отдельностоящие (овал / прямоугольная)
   local: x along the length (centre), y from the wall (0) to the front (d), z up from the floor */
var BATHM = {
  acryl: { n: 'акриловая', col: '#f6f7f8' },
  steel: { n: 'стальная эмалированная', col: '#f3f4f6' },
  cast: { n: 'чугунная эмалированная', col: '#f1f2f4' },
  stone: { n: 'из литьевого камня / кварила', col: '#f4f3ef' }
};
var BATHI = {
  gkl: 'Щит ГКЛ на каркасе + плитка',
  screen: 'Экран (фронтальная панель)',
  podium: 'Обстройка: блок 75 мм + плитка',
  legs: 'На ножках, без экрана'
};
/** Bath shapes. built: in a niche / against walls (y = 0 is the back wall); free: freestanding. */
const BATHSH = {
  rect: { n: 'прямоугольная', built: true, free: true },
  oval: { n: 'овальная чаша', built: true, free: true },
  corner: { n: 'угловая симметричная (четверть круга)', built: true, size: [1500, 1500] },
  asymL: { n: 'асимметричная угловая, левая', built: true, size: [1600, 1000] },
  asymR: { n: 'асимметричная угловая, правая', built: true, size: [1600, 1000] },
  slipper: { n: 'с поднятым изголовьем (slipper)', free: true, size: [1700, 780] },
  claw: { n: 'классическая на ножках-лапах', free: true, size: [1700, 760] },
  // the library model (models/src/plumbing/bath): length × width × height of the model; the plan outline is the oval one
  carezza: { n: 'Vasca Free Carezza (овальная)', free: true, size: [1800, 850], h: 520, lib: 'carezza-free' }
};
const BN = 72; // ring resolution
/** Closed 2D polyline resampled to n points evenly by length, starting at the first point. */
function resample(pts, n) {
  const L = [0];
  for (let i = 1; i <= pts.length; i++) {
    const a = pts[i - 1],
      b = pts[i % pts.length];
    L.push(L[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const T = L[L.length - 1],
    out = [];
  let k = 0;
  for (let i = 0; i < n; i++) {
    const s = (i / n) * T;
    while (L[k + 1] < s) k++;
    const a = pts[k],
      b = pts[(k + 1) % pts.length],
      t = (s - L[k]) / (L[k + 1] - L[k] || 1);
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return out;
}
/** Rounds the corners of a closed polygon (radius r, k segments per corner). */
function roundCorners(pts, r, k = 6) {
  const out = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const P0 = pts[(i - 1 + n) % n],
      P1 = pts[i],
      P2 = pts[(i + 1) % n];
    const u = [P0[0] - P1[0], P0[1] - P1[1]],
      v = [P2[0] - P1[0], P2[1] - P1[1]];
    const lu = Math.hypot(...u),
      lv = Math.hypot(...v);
    const rr = Math.min(r, lu / 2.2, lv / 2.2);
    if (rr < 1) {
      out.push(P1);
      continue;
    }
    const A = [P1[0] + (u[0] / lu) * rr, P1[1] + (u[1] / lu) * rr],
      B = [P1[0] + (v[0] / lv) * rr, P1[1] + (v[1] / lv) * rr];
    // quadratic Bézier through the corner (smooth enough for rims)
    for (let j = 0; j <= k; j++) {
      const t = j / k;
      out.push([
        (1 - t) * (1 - t) * A[0] + 2 * (1 - t) * t * P1[0] + t * t * B[0],
        (1 - t) * (1 - t) * A[1] + 2 * (1 - t) * t * P1[1] + t * t * B[1]
      ]);
    }
  }
  return out;
}
/**
 * Plan outline of the bath with inset i (0 — outer edge, rim — the inner edge of the rim), z from zf(x, y).
 * Local frame: x along the length (centre), y from the wall (0) to the front (d).
 */
function bathOutline(c, inset, inner) {
  const w = c.w,
    d = c.d,
    i = inset,
    free = c.type === 'free';
  const sh = c.shape || 'rect';
  const se = (n, ax = w / 2 - i, ay = d / 2 - i) => seRing(0, d / 2, ax, ay, n, n, 0, BN).map(p => [p[0], p[1]]);
  if (sh === 'oval' || sh === 'carezza') return free || inner ? se(free ? (inner ? 2.3 : 2.4) : 2.2) : se(8);
  if (sh === 'slipper' || sh === 'claw') return se(inner ? 2.2 : 2.3);
  if (sh === 'corner') {
    // quarter circle: straight sides along both walls, the front is an arc around (s, s) from the wall corner
    const W = Math.min(w, d),
      s = W * 0.33,
      R = W - i - s,
      x0 = -w / 2;
    const pts = [
      [x0 + i, i],
      [x0 + W - i, i]
    ];
    for (let k = 0; k <= 24; k++) {
      const a = (k / 24) * (Math.PI / 2);
      pts.push([x0 + s + Math.cos(a) * R, s + Math.sin(a) * R]);
    }
    pts.push([x0 + i, W - i]);
    return resample(roundCorners(pts, inner ? 140 : 40), BN);
  }
  if (sh === 'asymL' || sh === 'asymR') {
    // wide end (head, with the bowl) at one side, narrow foot end, smooth front curve
    const D2 = d * 0.62,
      m = sh === 'asymR' ? -1 : 1;
    const pts = [
      [-w / 2 + i, i],
      [w / 2 - i, i],
      [w / 2 - i, D2 - i]
    ];
    for (let k = 1; k <= 20; k++) {
      const t = k / 20;
      // cubic Bézier from the foot (w/2, D2) to (−w/2 + 0.42w, d), horizontal tangents
      const P0 = [w / 2 - i, D2 - i],
        P3 = [-w / 2 + 0.42 * w, d - i],
        P1 = [w / 2 - i - 0.35 * w, D2 - i],
        P2 = [-w / 2 + 0.42 * w + 0.25 * w, d - i];
      const q = (A, B, C, D) => (1 - t) ** 3 * A + 3 * (1 - t) ** 2 * t * B + 3 * (1 - t) * t * t * C + t ** 3 * D;
      pts.push([q(P0[0], P1[0], P2[0], P3[0]), q(P0[1], P1[1], P2[1], P3[1])]);
    }
    pts.push([-w / 2 + i, d - i]);
    let r = roundCorners(pts, inner ? 150 : 40);
    if (m < 0) r = r.map(p => [-p[0], p[1]]).reverse();
    return resample(r, BN);
  }
  // rectangular: a built-in bath has a straight rim with sharp corners (the wall tiles stand on it, the screen
  // comes under its front edge); the bowl opening is a rounded rectangle
  if (!free && !inner) {
    // the same angles as the bowl ring (seRing), projected onto the rectangle: corners fall on the ring (BN / 8)
    const a = w / 2 - i,
      b = d / 2 - i;
    const out = [];
    for (let k = 0; k < BN; k++) {
      const t = (k / BN) * 2 * Math.PI,
        cs = Math.cos(t),
        sn = Math.sin(t),
        m = Math.max(Math.abs(cs), Math.abs(sn));
      out.push([(a * cs) / m, d / 2 + (b * sn) / m]);
    }
    return out;
  }
  return inner ? se(free ? 4 : 6) : se(4.5);
}
/** Rim height at a point: raised head of slipper / clawfoot baths. */
function rimZ(c, x) {
  const sh = c.shape;
  if (sh === 'slipper') return c.h + 160 * Math.max(0, (-x / (c.w / 2) - 0.15) / 0.85) ** 1.6;
  if (sh === 'claw') return c.h + 60 * Math.max(0, -x / (c.w / 2)) ** 2;
  return c.h;
}
/** The depth of the shell of a bath by its settings, mm (from the rim down). */
export const bathDepth = c => Math.min(c.h - 80, c.depth || (c.type === 'free' ? 470 : 430));
function bathShell(mb, c, col, free) {
  const w = c.w,
    d = c.d,
    h = c.h,
    dep = bathDepth(c);
  const rim = free ? (c.shape === 'claw' ? 45 : 28) : 55;
  const z = (ring, f) => ring.map(p => [p[0], p[1], f(p)]);
  const o2 = bathOutline(c, 0, false),
    i2 = bathOutline(c, rim, true);
  const O = z(o2, p => rimZ(c, p[0])),
    I = z(i2, p => rimZ(c, p[0]));
  // centre of the bowl (for corner baths — the middle of the inner outline)
  const cx = i2.reduce((a, p) => a + p[0], 0) / i2.length,
    cy = i2.reduce((a, p) => a + p[1], 0) / i2.length;
  const corner = c.shape === 'corner' || c.shape === 'asymL' || c.shape === 'asymR';
  mb.smooth(true);
  mb.tag(`Ванна ${BATHM[c.mat] ? BATHM[c.mat].n : ''}, ${(BATHSH[c.shape] || BATHSH.rect).n}`);
  sanStrip(mb, O, I, col); // rim
  // backrest: the bowl bottom is shifted to the foot end (drain side), the head end slopes
  const bx = corner ? 0 : -w * 0.06;
  const sc = corner ? [0.97, 0.93, 0.8, 0.66, 0.6] : [0.985, 0.95, 0.86, 0.8];
  const sv = corner ? [0.97, 0.93, 0.8, 0.66, 0.6] : [0.96, 0.86, 0.66, 0.56];
  const zr = p => rimZ(c, p[0]);
  const bowl = [I];
  const lev = corner
    ? [h - 90, h - dep * 0.45, h - dep * 0.8, h - dep + 12, h - dep]
    : [h - 100, h - dep * 0.62, h - dep + 12, h - dep];
  lev.forEach((zz, k) => {
    const shift = corner ? 0 : k === 0 ? 0 : k === 1 ? bx * 0.5 : bx;
    bowl.push(
      ringScale(I, cx, cy, sc[k], sv[k], zz).map((p, j) => [
        p[0] + shift,
        p[1],
        k === 0 ? Math.min(zz, zr(I[j]) - 60) : zz
      ])
    );
  });
  sanLoft(
    mb,
    bowl.map(r => r.slice().reverse()),
    col,
    false,
    true
  );
  if (free) {
    const ocx = 0,
      ocy = d / 2;
    const outer = [
      O,
      O.map(p => [p[0], p[1], p[2] - 20]),
      ringScale(O, ocx, ocy, 0.99, 0.985, h * 0.7),
      ringScale(O, ocx, ocy, 0.93, 0.9, h * 0.3),
      ringScale(O, ocx, ocy, 0.84, 0.8, c.shape === 'claw' ? 150 : 60),
      ringScale(O, ocx, ocy, 0.82, 0.78, c.shape === 'claw' ? 130 : 30)
    ];
    sanLoft(mb, outer, col, false, c.shape === 'claw');
    if (c.shape === 'claw') {
      mb.tag('Ножки-лапы');
      for (const [x, y] of [
        [-w * 0.33, d * 0.22],
        [w * 0.33, d * 0.22],
        [-w * 0.33, d * 0.78],
        [w * 0.33, d * 0.78]
      ]) {
        mb.cyl(x, y, 0, 40, 42, CHR, 16, 1, 30);
        mb.cyl(x, y, 40, 160, 30, CHR, 16, 1, 48);
      }
    } else {
      mb.tag('Цоколь');
      const pl = ringScale(O, ocx, ocy, 0.8, 0.76, 30);
      sanLoft(mb, [pl, ringAt(pl, 0)], '#e4e6e9', false, true);
    }
  } else {
    const lip = ringAt(O, h - 40);
    sanStrip(mb, O, lip, col);
    const shell = [
      lip,
      ringScale(O, cx, cy, 0.97, 0.93, h - 140),
      ringScale(O, cx, cy, corner ? 0.66 : 0.86, corner ? 0.66 : 0.66, h - dep - 6).map(p => [p[0] + bx, p[1], p[2]])
    ];
    sanLoft(mb, shell, col, false, true);
  }
  const D = bathDrain(c);
  if (free) {
    // a free-standing bath has a floor outlet of its own (not the kit for built-in baths): only the plate of the drain
    mb.tag('Слив-перелив');
    mb.cyl(D.x, D.y, h - dep - 1, h - dep + 1.5, 30, '#c7ccd2', 24);
  } else bathSiphonPut(mb, D, h - dep, h - 95, c);
  mb.smooth(false);
  return { dep, bx };
}
/**
 * Puts the library model of the freestanding bath Vasca Free Carezza in place of the generated bowl, stretched to the length, width and
 * height of the item (the middle of the bath is (0, d / 2), the floor z = 0); nothing is drawn until the model is loaded. Returns { dep }
 * as bathShell does (the depth of the bowl is unused for a freestanding bath).
 */
function bathCarezza(mb, c) {
  const rec = libModelInfo(BATHSH.carezza.lib),
    m = rec ? libModel(rec.id) : null;
  if (m) {
    const b = rec.bbox,
      sx = c.w / (b[3] - b[0]),
      sy = c.d / (b[4] - b[1]),
      sz = c.h / (b[5] - b[2]);
    libModelPut(mb, m, ['body'], (x, y, z) => [x * sx, c.d / 2 + y * sy, z * sz]);
  }
  return { dep: 0, bx: 0 };
}
/** The record of the siphon kit of the bath (library type bsif: Viega Multiplex) or null. */
const bathSiphonRec = () => libModelsOf('plumbing', 'bsif')[0] || null;
/**
 * Where the parts of the overflow tube of the siphon kit stand for the drain D, the bowl bottom zb, the overflow height zo and the box of the bath box = [x0, x1, y0, y1] (the frame of the bath): the whole kit
 * (siphon, sleeve, hose, cover) lies inside that box. The siphon is turned about the vertical axis of the drain by a multiple of 90° (`th`) — the one that keeps its body in the box and gives the shortest hose.
 * Result: `S` — the mouth of the siphon, `E` — the end of the sleeve (the part `pipe` of the model, it sits in the mouth), `u` — the direction from S to E, `H` — the lower mouth of the cover, `r` — the radius of the tube
 * of the kit, `map(px, py, pz)` — the place of a point of the siphon and of the sleeve, `sw` — the side of the cover, `route` — the centre line of the hose between E and H (corners, rounded by `gofra`): from the sleeve
 * under the bowl (z of the sleeve) to the column at the end wall (as near to it as the radius of the hose allows), up the column to 3 R under the cover, along the wall to the cover and up into its mouth; when the cover
 * is behind the sleeve the column is reached after the turn and the hose runs along the wall above the bowl bottom. Returns null until the model is loaded.
 */
function bathSiphonPorts(D, zb, zo, box) {
  const rec = bathSiphonRec(),
    M = rec && libModel(rec.id);
  if (!M || !rec.meta.ovf) return null;
  const ov = rec.meta.ovf,
    hd = rec.meta.head,
    sb = rec.meta.siphon;
  const sw = D.ox < 0 ? 1 : -1,
    xf = rec.bbox[0],
    r = ov.r,
    R = 30;
  const H = [D.ox - sw * (ov.head[0] - xf), D.oy + ov.head[1] - hd.y, zo + ov.head[2] - hd.z];
  const lim = [box[0] + r, box[1] - r, box[2] + r, box[3] - r];
  const over = p => Math.max(0, lim[0] - p[0], p[0] - lim[1], lim[2] - p[1], p[1] - lim[3]);
  // the column at the end wall: OUT mm behind the mouth of the cover, not nearer to the wall than the radius of the hose
  const OUT = 110,
    gx = sw > 0 ? Math.min(H[0], Math.max(H[0] - OUT, lim[0])) : Math.max(H[0], Math.min(H[0] + OUT, lim[1]));
  const T = [gx, H[1]];
  let best = null;
  for (let k = 0; k < 4; k++) {
    const th = (k * Math.PI) / 2,
      cs = Math.round(Math.cos(th)),
      sn = Math.round(Math.sin(th));
    const map = (px, py, pz) => [D.x + cs * px - sn * py, D.y + sn * px + cs * py, zb + 1.5 + pz];
    const S = map(...ov.sif),
      E = map(...ov.stub);
    const u = [
      (E[0] - S[0]) / Math.hypot(E[0] - S[0], E[1] - S[1]),
      (E[1] - S[1]) / Math.hypot(E[0] - S[0], E[1] - S[1])
    ];
    // the body of the siphon (its box) in the box of the bath
    let bad = 0;
    for (const px of [sb.x0, sb.x1])
      for (const py of [sb.y0, sb.y1]) {
        const q = map(px, py, 0);
        bad = Math.max(bad, box[0] - q[0], q[0] - box[1], box[2] - q[1], q[1] - box[3]);
      }
    const zj = Math.max(E[2] + 3 * R, H[2] - 3 * R),
      A = [E[0] + u[0] * R, E[1] + u[1] * R, E[2]];
    // the first move from A is across the sleeve (to the line of the column); the move along it comes after the rise when it goes back
    const ax = Math.abs(u[0]) > 0.5 ? 0 : 1,
      bx = 1 - ax;
    const B = [0, 0, E[2]];
    B[ax] = A[ax];
    B[bx] = T[bx];
    const ahead = (T[ax] - A[ax]) * u[ax] >= 0;
    const route = [E, A, B];
    if (ahead) route.push([T[0], T[1], E[2]], [T[0], T[1], zj]);
    else route.push([B[0], B[1], zj], [T[0], T[1], zj]);
    route.push([H[0], H[1], zj], H);
    const ok = route.map(over).reduce((m, v) => Math.max(m, v), 0);
    let len = 0;
    for (let i = 1; i < route.length; i++) len += Math.hypot(...route[i].map((v, a) => v - route[i - 1][a]));
    const cand = { th, map, S, E, u, route, bad: Math.max(bad, ok), len };
    if (!best || cand.bad < best.bad - 0.5 || (Math.abs(cand.bad - best.bad) <= 0.5 && cand.len < best.len))
      best = cand;
  }
  return { ...best, H, r, sw, xf, R, M, rec, box };
}
/**
 * The drain and overflow kit of a built-in bath from the model of the manufacturer: the siphon with the strainer under the drain D (the top of the strainer at the bowl bottom zb, turned about the vertical axis
 * so that the kit stays inside the bath; its sleeve of the overflow tube — the part `pipe` — sits in its mouth) and the cover of the overflow on the wall of the bowl at (D.ox, D.oy, zo), its face to the inside
 * of the bath. The model is a rigid exploded kit: its cover is 353 mm from the drain and 532 mm over it (meta.overflow), the bath of the program has them closer, so the rest of the overflow tube between the sleeve
 * and the mouth of the cover is laid by the program (bathSiphonPorts): a corrugated hose (`gofra`, as the siphon of a basin) of the radius of the model (meta.ovf.r) in the colour of its pipe. `c` — the config of the bath
 * (its box). Nothing is drawn until the model is loaded.
 */
function bathSiphonPut(mb, D, zb, zo, c) {
  const P = bathSiphonPorts(D, zb, zo, [-c.w / 2, c.w / 2, 0, c.d]);
  if (!P) return;
  const { M, rec, sw, xf } = P;
  libModelPut(mb, M, ['sif', 'pipe'], P.map);
  const hd = rec.meta.head;
  libModelPut(mb, M, ['head'], (px, py, pz) => [D.ox - sw * (px - xf), D.oy + py - hd.y, zo + pz - hd.z], sw > 0);
  mb.tag('Труба перелива');
  gofra(mb, P.route, P.r, partHex(M, 'pipe'), P.R);
  mb.tag('');
}
/**
 * The place of the face of the overflow cover on the end wall of a corner or asymmetric bowl: the wall at the height of the cover (the first ring of the bowl, scaled about the middle of the inner outline)
 * crossed by the line y = oy on the side of `ox0` (the former point, kept when the line does not cross it); the cover sits 40 mm deep as on the rectangular bath (its body goes into the wall).
 */
function bathWallX(c, oy, ox0) {
  const I = bathOutline(c, 55, true),
    cx = I.reduce((a, p) => a + p[0], 0) / I.length,
    cy = I.reduce((a, p) => a + p[1], 0) / I.length;
  const Q = I.map(p => [cx + (p[0] - cx) * 0.97, cy + (p[1] - cy) * 0.97]);
  const xs = [];
  for (let i = 0; i < Q.length; i++) {
    const a = Q[i],
      b = Q[(i + 1) % Q.length];
    if ((a[1] - oy) * (b[1] - oy) < 0) xs.push(a[0] + ((b[0] - a[0]) * (oy - a[1])) / (b[1] - a[1]));
  }
  if (!xs.length) return ox0;
  return ox0 < 0 ? Math.min(...xs) + 40 : Math.max(...xs) - 40;
}
/** Drain and overflow positions (local). */
function bathDrain(c) {
  const w = c.w,
    d = c.d,
    free = c.type === 'free';
  if (c.shape === 'carezza') {
    // the drain of the model: the middle of the bowl (the record of the model gives the offset)
    const M = (libModelInfo(BATHSH.carezza.lib) || {}).meta || {};
    return { x: M.drainX || 0, y: d / 2 + (M.drainY || 0), ox: -w / 2 + 63, oy: d / 2 };
  }
  if (c.shape === 'corner') {
    const W = Math.min(w, d);
    return { x: -w / 2 + W * 0.42, y: W * 0.42, ox: bathWallX(c, W * 0.25, -w / 2 + W * 0.25), oy: W * 0.25 };
  }
  if (c.shape === 'asymL' || c.shape === 'asymR') {
    const m = c.shape === 'asymR' ? -1 : 1;
    return { x: m * (-w * 0.12), y: d * 0.45, ox: bathWallX(c, d * 0.45, m * (-w / 2 + 120)), oy: d * 0.45 };
  }
  const x = -w / 2 + (free ? w * 0.32 : 150) + (free ? 0 : -w * 0.06);
  return { x, y: d / 2, ox: -w / 2 + 55 + 8, oy: d / 2 };
}
/** Default place of the mixer: wall and hidden mixers — on the long wall, rim and floor mixers — at the left end. */
function bathMixDef(c) {
  return c.mixer === 'wall' || c.mixer === 'hidden' ? 'long' : 'L';
}
/** Where the bath mixer stands (local frame: x along the bath, y from the wall): the point on the wall, rim or floor
   and the direction of the spout (into the bath). c.mixPos: 'long' — the long side, 'L' / 'R' — the short ends;
   c.mixO — shift along that side from its middle. */
function bathMix(c) {
  const w = c.w,
    d = c.d,
    o = +c.mixO || 0,
    p = c.mixPos || bathMixDef(c),
    s = p === 'R' ? 1 : -1;
  if (c.mixer === 'floor')
    return p === 'long' ? { x: o, y: d + 140, ux: 0, uy: -1 } : { x: s * (w / 2 + 140), y: d / 2 + o, ux: -s, uy: 0 };
  if (c.mixer === 'board')
    return p === 'long' ? { x: o, y: 40, ux: 0, uy: 1 } : { x: s * (w / 2 - 70), y: d / 2 + o, ux: -s, uy: 0 };
  return p === 'long' ? { x: o, y: 0, ux: 0, uy: 1 } : { x: s * (w / 2), y: d / 2 + o, ux: -s, uy: 0 };
}
function bathBuild(mb, e) {
  const c = e.cfg,
    w = c.w,
    d = c.d,
    h = c.h,
    free = c.type === 'free';
  const col = (BATHM[c.mat] || BATHM.acryl).col;
  const R = c.shape === 'carezza' ? bathCarezza(mb, c) : bathShell(mb, c, col, free);
  if (!free) {
    if (c.inst === 'legs' || c.inst === 'screen' || c.inst === 'gkl') {
      mb.tag('Ножки / каркас');
      for (const [x, y] of [
        [-w * 0.32, d * 0.28],
        [w * 0.32, d * 0.28],
        [-w * 0.32, d * 0.72],
        [w * 0.32, d * 0.72]
      ])
        mb.cyl(x, y, 0, h - R.dep - 4, 16, '#9aa1a9', 12);
    }
    if (c.inst === 'screen') {
      mb.tag('Экран');
      const t = c.toe ? 80 : 0;
      mb.box(-w / 2 + 5, d - 14, t, w / 2 - 5, d - 2, h - 45, c.scrCol || '#eceef1');
      if (t) {
        mb.tag('Ниша для ног');
        mb.box(-w / 2 + 5, d - 14 - t, 0, w / 2 - 5, d - 14, t, '#d6d3cc');
      }
    }
    if (c.inst === 'gkl') bathGklScreen(mb, c, e);
    bathSealBuild(mb, e);
    if (c.inst === 'podium') {
      const T = 75,
        tc = c.tileCol || '#e9e6df',
        t = c.toe ? 90 : 0;
      const fth = bathFin(c).th;
      mb.tag('Обстройка: газобетон 75');
      mb.box(-w / 2 + (c.endL ? 0 : fth), d - T, t, w / 2 - (c.endR ? 0 : fth), d - fth, h - 38, '#cfccc4');
      for (const F of bathFinFaces(e)) bathFinDraw(mb, F);
      if (t) {
        mb.box(-w / 2, d - T - t, 0, w / 2, d - T, t, '#cfccc4');
        mb.tag('Ниша для ног');
        mb.box(-w / 2, d - T - t + 2, t - 2, w / 2, d - T, t, '#bdb9b0');
      }
      mb.tag('Обстройка: газобетон 75');
      if (!c.endL) mb.box(-w / 2 + fth, 0, 0, -w / 2 + T, d - fth, h - 38, '#cfccc4');
      if (!c.endR) mb.box(w / 2 - T, 0, 0, w / 2 - fth, d - fth, h - 38, '#cfccc4');
      mb.tag('Плитка по борту');
      mb.box(-w / 2 - 10, d - 10, h - 38, w / 2 + 10, d + 12, h - 30, tc);
    }
  } else if (c.shape !== 'carezza') {
    mb.tag('Сифон с напольным выпуском');
    mb.cyl(-w / 2 + w * 0.32, d / 2, -40, 10, 24, '#c7ccd2', 18);
  }
  // mixers
  mb.smooth(true);
  mb.tag('Смеситель');
  const mx = c.mixer,
    M = bathMix(c),
    P_ = (a, b) => [M.x + M.ux * a - M.uy * b, M.y + M.uy * a + M.ux * b],
    BX = (a0, a1, b0, b1, z0, z1, col) => {
      const p = P_(a0, b0),
        q = P_(a1, b1);
      mb.box(Math.min(p[0], q[0]), Math.min(p[1], q[1]), z0, Math.max(p[0], q[0]), Math.max(p[1], q[1]), z1, col);
    };
  if (mx === 'wall') {
    BX(0, 22, -90, 90, h + 170, h + 235, CHR);
    mb.tube([...P_(22, 0), h + 200], [...P_(170, 0), h + 200], 12, CHR, 14);
  } else if (mx === 'board') {
    mb.cyl(M.x, M.y, h, h + 150, 16, CHR, 16);
    mb.tube([M.x, M.y, h + 150], [...P_(110, 0), h + 150], 10, CHR, 14);
  } else if (mx === 'floor') {
    mb.cyl(M.x, M.y, 0, 6, 60, CHR, 24);
    mb.cyl(M.x, M.y, 6, h + 260, 20, CHR, 20);
    mb.sweep(
      roundPath(
        [
          [M.x, M.y, h + 240],
          [M.x, M.y, h + 300],
          [...P_(200, 0), h + 300],
          [...P_(200, 0), h + 250]
        ],
        60
      ).pts,
      12,
      CHR,
      14
    );
    mb.tag('Лейка на держателе');
    const L_ = P_(0, 45);
    mb.cyl(L_[0], L_[1], h - 80, h + 60, 14, CHR, 14);
  } else if (mx === 'hidden') {
    BX(0, 8, -80, 80, h + 250, h + 330, CHR);
    mb.tube([...P_(8, 0), h + 120], [...P_(190, 0), h + 120], 14, CHR, 14);
  }
  mb.smooth(false);
}
/** Depth of the bowl (rim to bottom). */
function bathDep(c) {
  return Math.min(c.h - 80, c.depth || (c.type === 'free' ? 470 : 430));
}
/** Height of the drain outlet axis of a built-in bath: under the bowl bottom (the siphon), not lower than 60. */
function bathOutZ(c) {
  return Math.max(60, Math.round(c.h - bathDep(c) - 70));
}
/* the screen of a built-in bath as it is made on site: a light frame (floor and top runners ПН 28×27, studs ПП 60×27
   every 600 mm), one moisture-resistant board 12.5 mm and tiles; the tiles end under the front edge of the rim */
const BATH_STEP = 600,
  BATH_TILE = 12,
  BATH_GKL = 12.5,
  BATH_PROF = 27,
  BATH_GKL_T = BATH_TILE + BATH_GKL + BATH_PROF;
const BATH_TOE = { h: 100, d: 70 };
/** Faces of the screen: [{x0, x1, y (the tile face), dir: 1 front / along y, side: 'front'|'L'|'R'}]. */
function bathScreenRuns(c) {
  const w = c.w,
    d = c.d,
    yF = c.inst === 'podium' ? d : d - 3;
  const r = [{ side: 'front', a: -w / 2, b: w / 2, f: yF }];
  const e3 = c.inst === 'podium' ? 0 : 3;
  if (!c.endL) r.push({ side: 'L', a: 0, b: yF, f: -w / 2 + e3 });
  if (!c.endR) r.push({ side: 'R', a: 0, b: yF, f: w / 2 - e3 });
  return r;
}
/** A box in run coordinates: s along the run (a…b), n into the bath from the finish face (0 — the face), z. */
function bathRunBox(mb, R, s0, s1, n0, n1, z0, z1, col) {
  if (R.side === 'front') mb.box(s0, R.f - n1, z0, s1, R.f - n0, z1, col);
  else if (R.side === 'L') mb.box(R.f + n0, s0, z0, R.f + n1, s1, z1, col);
  else mb.box(R.f - n1, s0, z0, R.f - n0, s1, z1, col);
}
/* the finish of a screen / podium: any wall finish — tiles and large porcelain with their layout, paint, plaster,
   panels; cfg.sfin = { k, tile: {…tile settings}, col } (old projects: tiles in cfg.tileCol) */
const BATH_FIN_K = ['tile', 'stone', 'paint', 'plaster', 'veneer', 'mdfp', 'hpl'];
function bathFin(c) {
  const f = c.sfin || {};
  const k = BATH_FIN_K.includes(f.k) ? f.k : 'tile';
  const M = FINM[k];
  const tile = isTileK(k) ? { ...tileCfg({ k }), ...(f.tile || {}) } : null;
  return {
    k,
    M,
    tile,
    th: tile ? Math.round((+tile.t || 9) + (+tile.glue || 3)) : M.th,
    col: f.col || (isTileK(k) ? c.tileCol : '') || M.col || '#e9e6df'
  };
}
/**
 * Faces of the finish of a screen / podium, each with its layout zone: [{ R, z: { x0, x1, z0, z1, k, tile, col,
 * _cuts: the hatch openings, _mit: 45° mitres at the outer corners }, L: tile layout | null }].
 */
function bathFinFaces(e) {
  const c = e.cfg;
  if (c.type === 'free' || (c.inst !== 'gkl' && c.inst !== 'podium')) return [];
  const F = bathFin(c);
  const zTop = c.inst === 'podium' ? c.h - 38 : c.h - 40;
  const runs = bathScreenRuns(c);
  let hs = [];
  try {
    hs = hatchesNear(e).filter(h => h.plane === 'fix' && h.host === e.id);
  } catch (err) {
    hs = [];
  }
  const out = [];
  for (const R of runs) {
    const len = R.b - R.a;
    const z0 = R.side === 'front' && c.toe ? (c.inst === 'podium' ? 90 : BATH_TOE.h) : 0;
    // the hatch door in the front: no finish of the screen there (the door has its own), 2 mm gap round it
    const cuts =
      R.side === 'front'
        ? hs.map(h => ({
            x0: +h.lx - h.w / 2 - 2 - R.a,
            x1: +h.lx + h.w / 2 + 2 - R.a,
            z0: +h.z - 2,
            z1: +h.z + +h.h + 2
          }))
        : [];
    // outer corners of the screen: front ↔ open side
    const mit = [];
    if (R.side === 'front') {
      if (!c.endL) mit.push({ v: true, x: 0, a: z0, b: zTop, corner: true });
      if (!c.endR) mit.push({ v: true, x: len, a: z0, b: zTop, corner: true });
    } else mit.push({ v: true, x: len, a: 0, b: zTop, corner: true });
    const z = {
      side: 1,
      x0: 0,
      x1: len,
      z0,
      z1: zTop,
      k: F.k,
      tile: F.tile,
      col: F.col,
      _cuts: cuts,
      _mit: F.tile && (F.tile.miter || 'auto') !== 'off' ? mit : []
    };
    out.push({
      R,
      z,
      F,
      L: F.tile ? tileLayout(null, z) : null,
      A: (len * (zTop - z0) - cuts.reduce((a, r) => a + (r.x1 - r.x0) * (r.z1 - r.z0), 0)) / 1e6
    });
  }
  return out;
}
/** 3D of one finished face: the tiles of the layout on the glue (joints show), or one slab of the finish. */
function bathFinDraw(mb, Fc) {
  const { R, z, F, L } = Fc;
  if (L) {
    const t = +F.tile.t || 9;
    mb.tag(`Отделка щита: плитка ${L.W}×${L.H}`);
    // glue and grout behind the tiles: the joints show between them
    for (const r of rectSub({ x0: 0, x1: z.x1, z0: z.z0, z1: z.z1 }, z._cuts))
      bathRunBox(mb, R, R.a + r.x0, R.a + r.x1, 1, F.th, r.z0, r.z1, hexOk(F.tile.jcol) ? F.tile.jcol : '#cfd0cc');
    for (const p of L.pieces) bathRunBox(mb, R, R.a + p.x0, R.a + p.x1, 0, t, p.z0, p.z1, F.col);
  } else {
    mb.tag(`Отделка щита: ${F.M.n}`);
    for (const r of rectSub({ x0: 0, x1: z.x1, z0: z.z0, z1: z.z1 }, z._cuts))
      bathRunBox(mb, R, R.a + r.x0, R.a + r.x1, 0, F.th, r.z0, r.z1, F.col);
  }
}
/** Specification rows of the finish of a screen / podium. */
function bathFinSpec(e) {
  const faces = bathFinFaces(e);
  if (!faces.length) return [];
  const F = faces[0].F;
  const A = faces.reduce((a, f) => a + f.A, 0);
  const r2 = x => Math.round(x * 100) / 100;
  const nm = e.cfg.inst === 'podium' ? 'обстройку ванны' : 'щит ванны';
  if (!F.tile) return [['bfin' + F.k, `${F.M.n} на ${nm}, м²`, r2(A), 'м²']];
  let n = 0,
    mit = 0,
    gr = 0,
    gl = 0,
    W = 0,
    H = 0;
  for (const f of faces) {
    n += f.L.order;
    mit += f.L.mitLen;
    gr += tileGrout(f.L);
    gl += tileGlue(f.L);
    W = f.L.W;
    H = f.L.H;
  }
  const r = [
    [
      'bft' + F.k + W + 'x' + H,
      `${F.k === 'stone' ? 'Керамогранит' : 'Плитка'} ${W}×${H} на ${nm} (с запасом ${F.tile.waste} %)`,
      n,
      'шт'
    ],
    ['bfa' + F.k, `Площадь облицовки ${nm}, м²`, r2(A), 'м²'],
    ['bpg', `Клей плиточный для облицовки ${nm}, кг`, Math.round(gl), 'кг'],
    ['bfg', `Затирка швов облицовки ${nm}, кг`, Math.round(gr * 10) / 10, 'кг']
  ];
  if (mit > 1)
    r.push([
      'bfm',
      `Запил плитки под 45° на углах ${nm === 'щит ванны' ? 'щита' : 'обстройки'}, м`,
      Math.round(mit / 100) / 10,
      'м'
    ]);
  return r;
}
function bathGklScreen(mb, c, e) {
  const h = c.h,
    zTop = h - 40,
    tc = bathFin(c).col;
  const faces = e ? bathFinFaces(e) : [];
  const toe = c.toe ? BATH_TOE : null;
  // a box in run coordinates: s along the run (a…b), n into the bath from the tile face (0 — face), z
  const box = (R, s0, s1, n0, n1, z0, z1, col) => {
    if (R.side === 'front') mb.box(s0, R.f - n1, z0, s1, R.f - n0, z1, col);
    else if (R.side === 'L') mb.box(R.f + n0, s0, z0, R.f + n1, s1, z1, col);
    else mb.box(R.f - n1, s0, z0, R.f - n0, s1, z1, col);
  };
  for (const R of bathScreenRuns(c)) {
    const t = toe && R.side === 'front' ? toe : null;
    const z0 = t ? t.h : 0,
      back = t ? t.d : 0;
    const Fc = faces.find(f => f.R.side === R.side);
    if (Fc) bathFinDraw(mb, Fc);
    else {
      mb.tag('Щит ванны: плитка');
      box(R, R.a, R.b, 0, BATH_TILE, z0, zTop, tc);
    }
    mb.tag('Щит ванны: ГКЛВ 12,5');
    box(R, R.a + 1, R.b - 1, BATH_TILE, BATH_TILE + BATH_GKL, z0, zTop, '#b9c9b4');
    if (t) {
      mb.tag('Ниша для ног');
      box(R, R.a, R.b, 0, back + BATH_TILE, z0 - BATH_TILE, z0, tc);
      box(R, R.a, R.b, back, back + BATH_TILE + BATH_GKL, 0, z0 - BATH_TILE, tc);
    }
    mb.tag('Каркас щита: ПН 28×27');
    const n0 = BATH_TILE + BATH_GKL;
    box(R, R.a + 2, R.b - 2, n0 + back, n0 + back + 28, 0, BATH_PROF, '#a9b0b8');
    box(R, R.a + 2, R.b - 2, n0, n0 + 28, zTop - BATH_PROF, zTop, '#a9b0b8');
    if (t) box(R, R.a + 2, R.b - 2, n0, n0 + back + 28, z0 - BATH_TILE - BATH_PROF, z0 - BATH_TILE, '#a9b0b8');
    mb.tag('Каркас щита: стойки ПП 60×27');
    const L = R.b - R.a,
      n = Math.max(1, Math.ceil(L / BATH_STEP));
    for (let k = 0; k <= n; k++) {
      const sc = Math.min(R.b - 32, Math.max(R.a + 32, R.a + (L * k) / n));
      // with a toe recess: the stud stands behind the recess below and under the face above it
      if (t) {
        box(R, sc - 30, sc + 30, n0 + back, n0 + back + BATH_PROF, BATH_PROF, z0 - BATH_TILE - BATH_PROF, '#a9b0b8');
        box(R, sc - 30, sc + 30, n0, n0 + BATH_PROF, z0 - BATH_TILE, zTop - BATH_PROF, '#a9b0b8');
      } else box(R, sc - 30, sc + 30, n0, n0 + BATH_PROF, BATH_PROF, zTop - BATH_PROF, '#a9b0b8');
    }
  }
}
/** Materials of the screen (one layer of boards, tiles on both sides of nothing — only the outside). */
function bathGklSpec(c) {
  const H = c.h - 40;
  let L = 0,
    st = 0;
  for (const R of bathScreenRuns(c)) {
    L += R.b - R.a;
    st += Math.max(1, Math.ceil((R.b - R.a) / BATH_STEP)) + 1;
  }
  const A = (L * H + (c.toe ? c.w * BATH_TOE.d : 0)) / 1e6;
  const r2 = x => Math.round(x * 100) / 100;
  return [
    ['bgu', 'Профиль ПН 28×27 (по полу и под бортом ванны), м', r2((2 * L) / 1000), 'м'],
    ['bgc', 'Профиль ПП 60×27 (стойки щита), м', r2((st * (H - 2 * BATH_PROF)) / 1000), 'м'],
    ['bgb', 'ГКЛВ 12,5 мм (щит ванны), м²', r2(A * 1.15), 'м²'],
    ['bgw', 'Гидроизоляция обмазочная по ГКЛВ щита, м²', r2(A), 'м²'],

    ['bgf', 'Крепёж щита: дюбель-гвозди 6×40, саморезы LN 9 и TN 25', 1, 'компл']
  ];
}
FIXK.bath = {
  /** «+ Люк к сифону» button: adds a revision hatch in the screen / podium at the drain */
  action(e, a) {
    if (a === 'bathHatch') {
      bathMigrate(e);
      const c = e.cfg;
      addRH({
        type: 'rhatch',
        plane: 'fix',
        host: e.id,
        lx: -c.w / 2 + 260,
        kind: c.inst === 'podium' || c.inst === 'gkl' ? 'tile' : 'magnet',
        w: 300,
        h: Math.min(300, c.h - 140),
        z: c.toe && (c.inst === 'podium' || c.inst === 'gkl') ? 110 : 60,
        open: 'push',
        hinge: 'left',
        tileTh: bathFin(c).th
      });
      return;
    }
  },
  onSet(e, p, v) {
    const c = e.cfg;
    if (!c.sfin) return;
    if (p === 'cfg.sfin.fmt') {
      const [a, b] = String(v).split('×').map(Number);
      if (a > 0 && b > 0) c.sfin.tile = { ...(c.sfin.tile || {}), w: a, h: b };
    }
    // another material: its own defaults (tile sizes of porcelain differ)
    if (p === 'cfg.sfin.k') delete c.sfin.tile;
  },
  n: 'Ванна',
  cfg: () => ({
    w: 1700,
    d: 750,
    h: 600,
    type: 'built',
    mat: 'acryl',
    inst: 'gkl',
    shape: 'rect',
    sh0: 'rect',
    mixer: 'wall',
    toe: true,
    endL: true,
    endR: true,
    depth: 0
  }),
  ports: e => {
    bathMigrate(e);
    const c = e.cfg;
    const free = c.type === 'free';
    const M = bathMix(c),
      mz = c.mixer === 'wall' || c.mixer === 'hidden' ? c.h + 200 : c.mixer === 'board' ? c.h : -30;
    return [
      {
        s: 'k',
        d: free ? 50 : 40,
        x: bathDrain(c).x,
        y: bathDrain(c).y,
        z: free ? -40 : bathOutZ(c),
        n: free ? 'выпуск в пол Ø50' : 'слив-перелив Ø40/50',
        // the siphon has a stepped outlet: a pipe DN50 goes on its larger side (the kind of the branch — asm-sewer-route.js wider)
        ...(free ? {} : { d2: 50 })
      },
      { s: 'hvs', d: 16, x: M.x + M.uy * 60, y: M.y - M.ux * 60, z: mz, n: 'ХВС' },
      { s: 'gvs', d: 16, x: M.x - M.uy * 60, y: M.y + M.ux * 60, z: mz, n: 'ГВС' }
    ];
  },
  plan: e => {
    bathMigrate(e);
    const c = e.cfg,
      w = c.w,
      d = c.d,
      free = c.type === 'free';
    const O = bathOutline(c, 0, false),
      I = bathOutline(c, free ? 28 : 55, true);
    const r = [{ poly: O }, { poly: I }];
    const D = bathDrain(c);
    r.push({ circ: [D.x, D.y, 25] });
    if (!free && c.inst === 'gkl')
      r.push({
        poly: [
          [-w / 2, d - BATH_GKL_T],
          [w / 2, d - BATH_GKL_T]
        ],
        open: true,
        dash: true
      });
    if (!free && c.inst === 'podium')
      r.push({
        poly: [
          [-w / 2, d - 75],
          [w / 2, d - 75]
        ],
        open: true,
        dash: true
      });
    const M = bathMix(c);
    if (c.mixer === 'floor' || c.mixer === 'board') r.push({ circ: [M.x, M.y, c.mixer === 'floor' ? 30 : 18] });
    else {
      const P_ = (a, b) => [M.x + M.ux * a - M.uy * b, M.y + M.uy * a + M.ux * b];
      r.push({ poly: [P_(0, -90), P_(30, -90), P_(30, 90), P_(0, 90)] }, { poly: [P_(30, 0), P_(170, 0)], open: true });
    }
    return r;
  },
  // the seal follows the walls the rim meets; the hatches cut the screen finish
  k3: e => [
    libModelReady(BATHSH.carezza.lib),
    bathWallContacts(e).map(C => [Math.round(C.a.x), Math.round(C.a.y), Math.round(C.b.x), Math.round(C.b.y)]),
    hatchesNear(e).map(h => [h.lx, h.w, h.h, h.z]),
    libModelReady((bathSiphonRec() || {}).id)
  ],
  build(mb, e) {
    bathMigrate(e);
    bathBuild(mb, e);
  },
  panel: e => {
    bathMigrate(e);
    const c = e.cfg,
      free = c.type === 'free';
    return [
      [
        'Тип',
        'cfg.type',
        's',
        [
          ['built', 'встраиваемая'],
          ['free', 'отдельностоящая']
        ]
      ],
      ['Материал', 'cfg.mat', 's', Object.entries(BATHM).map(([k, v]) => [k, v.n])],
      ['Длина', 'cfg.w', 'n'],
      ['Ширина', 'cfg.d', 'n'],
      ['Высота борта', 'cfg.h', 'n'],
      [
        'Форма',
        'cfg.shape',
        's',
        Object.entries(BATHSH)
          .filter(([, v]) => (free ? v.free : v.built))
          .map(([k, v]) => [k, v.n])
      ],
      ...(free
        ? []
        : [
            ['Установка', 'cfg.inst', 's', Object.entries(BATHI)],
            ['Шов у стены', 'cfg.seal', 's', Object.entries(BATH_SEAL)],
            ...(c.inst !== 'legs' ? [['Ниша для ног', 'cfg.toe', 'b']] : []),
            ...(c.inst === 'podium' || c.inst === 'gkl'
              ? [
                  ['Слева стена (без торца)', 'cfg.endL', 'b'],
                  ['Справа стена (без торца)', 'cfg.endR', 'b'],
                  ...bathFinFields(c)
                ]
              : []),
            ...(c.inst === 'gkl'
              ? [
                  [
                    'Каркас щита',
                    esc(
                      `ПН 28×27 по полу и под бортом, стойки ПП 60×27 через ${BATH_STEP} мм, ГКЛВ 12,5 + плитка — щит ${Math.round(BATH_GKL_T)} мм`
                    ),
                    'r'
                  ]
                ]
              : [])
          ]),
      [
        'Смеситель',
        'cfg.mixer',
        's',
        [
          ['wall', 'настенный'],
          ['board', 'на борт'],
          ['floor', 'напольный (стойка)'],
          ['hidden', 'скрытый (в стене)']
        ]
      ],
      [
        'Где смеситель',
        'cfg.mixPos',
        's',
        c.mixer === 'floor'
          ? [
              ['L', 'у торца слева'],
              ['R', 'у торца справа'],
              ['long', 'у длинной стороны (спереди)']
            ]
          : c.mixer === 'board'
            ? [
                ['L', 'на борту у левого торца'],
                ['R', 'на борту у правого торца'],
                ['long', 'на борту у длинной стены']
              ]
            : [
                ['long', 'на длинной стене'],
                ['L', 'на короткой стене слева'],
                ['R', 'на короткой стене справа']
              ]
      ],
      ['Смещение смесителя от середины, мм', 'cfg.mixO', 'n'],
      ...((c.mixer === 'wall' || c.mixer === 'hidden') &&
      !free &&
      ((c.mixPos === 'L' && c.endL === false) || (c.mixPos === 'R' && c.endR === false))
        ? [
            [
              '',
              esc(
                'С этой стороны у ванны торец, а не стена — смеситель повиснет в воздухе. Поставьте стену с этой стороны или перенесите смеситель.'
              ),
              'r'
            ]
          ]
        : [])
    ];
  },
  info: e => {
    bathMigrate(e);
    const c = e.cfg;
    if (c.type === 'free') return null;
    const need = c.inst !== 'legs';
    if (!need) return null;
    const hs = hatchesNear(e);
    return [
      'Доступ к сифону',
      hs.length ? `люк ${hs.map(h => h.w + '×' + h.h).join(', ')}` : 'нет люка',
      hs.length
        ? cR('Люк', '✓')
        : `<dt></dt><dd class="warn">Сифон закрыт ${c.inst === 'podium' ? 'обстройкой' : c.inst === 'gkl' ? 'щитом' : 'экраном'} — добавьте ревизионный люк у слива.</dd><dt></dt><dd><button class="btn" data-xa="bathHatch">+ Люк к сифону</button></dd>`
    ];
  },
  spec: e => {
    bathMigrate(e);
    const c = e.cfg,
      free = c.type === 'free';
    const M = BATHM[c.mat] || BATHM.acryl;
    const r = [
      [
        'bt' + c.type + c.mat + c.shape + c.w + c.d,
        `Ванна ${M.n} ${free ? 'отдельностоящая ' : ''}${(BATHSH[c.shape] || BATHSH.rect).n} ${c.w}×${c.d}`
      ],
      [
        'bm' + c.mixer,
        `Смеситель для ванны ${{ wall: 'настенный', board: 'на борт', floor: 'напольный', hidden: 'скрытого монтажа' }[c.mixer]}`
      ],
      [
        free ? 'bsff' : 'bsf',
        free ? 'Слив-перелив для отдельностоящей ванны с напольным выпуском' : 'Слив-перелив (автомат / клик-клак)'
      ]
    ];
    if (!free && (c.inst === 'legs' || c.inst === 'screen')) r.push(['bleg' + c.mat, 'Каркас / ножки для ванны']);
    if (!free && c.inst === 'screen') r.push(['bsc' + c.w, `Экран под ванну ${c.w}`]);
    if (!free && c.inst === 'gkl') for (const x of bathGklSpec(c)) r.push(x);
    if (!free && (c.inst === 'gkl' || c.inst === 'podium')) for (const x of bathFinSpec(e)) r.push(x);
    if (!free) for (const x of bathSealSpec(e)) r.push(x);
    if (!free && c.inst === 'podium') {
      const A = (c.w * (c.h - 40) + (c.endL ? 0 : c.d * (c.h - 40)) + (c.endR ? 0 : c.d * (c.h - 40))) / 1e6;
      r.push(['bpb', 'Обстройка ванны: газобетон 75 мм, м²', Math.round(A * 100) / 100, 'м²']);
    }
    return r;
  }
};
/* a built-in bath closes the walls it stands against up to its rim (no finish behind it, the finish of the wall
   comes down onto the rim) and, unless the property «Чистовой пол под элементом» is on, the floor finish under it */
const bathPolyW = e => bathOutline(e.cfg, 0, false).map(([x, y]) => LP(e, x, y));
FACE_BLOCKERS['fix:bath'] = e => {
  bathMigrate(e);
  const c = e.cfg;
  if (c.type === 'free') return null;
  const z = +e.z || 0;
  return { poly: bathPolyW(e), z0: z - 50, z1: z + rimZ(c, 0), by: 'bath' };
};
CUTK['fix:bath'] = (e, where) => {
  if (where !== 'floor') return null;
  bathMigrate(e);
  return e.cfg.type === 'free' ? null : bathPolyW(e);
};
/** The property «Чистовой пол под элементом» of a bath: the old `cfg.floorUnder` is its value for a bath that has none; a free-standing bath has no such property. */
FIXK.bath.floorFin = e => {
  bathMigrate(e);
  return e.cfg.type === 'free' ? null : { def: !!e.cfg.floorUnder };
};
/** The footprint of a shower tray (the other bases of a shower are the floor itself). */
CUTK['fix:shower'] = (e, where) => {
  const c = e.cfg;
  if (where !== 'floor' || !c || c.base !== 'tray') return null;
  return [LP(e, -c.w / 2, 0), LP(e, c.w / 2, 0), LP(e, c.w / 2, c.d), LP(e, -c.w / 2, c.d)];
};
FIXK.shower.floorFin = e => (e.cfg && e.cfg.base === 'tray' ? { def: false } : null);
/* a built-in bath against the walls: the rim right at the wall, the wall finish comes down onto the rim, the joint
   is sealed — sanitary silicone, or a bath border (PVC / ceramic angle) on silicone */
const BATH_SEAL = { sealant: 'герметик', border: 'бортик (уголок) на герметике', none: 'без уплотнения' };
/** Where the rim meets the walls: [{ w, side, a, b (world ends on the face), len }] — from the covered parts. */
function bathWallContacts(e) {
  const c = e.cfg;
  if (!c || c.type === 'free') return [];
  const out = [];
  for (const w of query('wall')) {
    if (!w.a || !w.b) continue;
    for (const side of [1, -1]) {
      let ob;
      try {
        ob = sideObstacles(w, side);
      } catch (err) {
        continue;
      }
      for (const r of ob) {
        if (r.e !== e) continue;
        const wi = wallInfo(w);
        const x0 = Math.max(0, r.x0),
          x1 = Math.min(wi.L, r.x1);
        if (x1 - x0 < 20) continue;
        const off = mul(wi.n, (side * w.th) / 2);
        out.push({ w, side, a: add(add(w.a, mul(wi.u, x0)), off), b: add(add(w.a, mul(wi.u, x1)), off), len: x1 - x0 });
      }
    }
  }
  return out;
}
/** 3D of the seal along the rim at the walls, in the local frame of the bath. */
function bathSealBuild(mb, e) {
  const c = e.cfg,
    k = c.seal || 'sealant';
  if (k === 'none') return;
  const s = devS(e),
    f = devF(e);
  const loc = p => [dot(sub(p, e.p), s), dot(sub(p, e.p), f)];
  const zr = rimZ(c, 0);
  for (const C of bathWallContacts(e)) {
    const A = loc(C.a),
      B = loc(C.b);
    // into the bath: perpendicular to the joint, toward the middle of the bath
    let nx = -(B[1] - A[1]),
      ny = B[0] - A[0];
    const l = Math.hypot(nx, ny) || 1;
    nx /= l;
    ny /= l;
    const mx = (A[0] + B[0]) / 2,
      my = (A[1] + B[1]) / 2;
    if (nx * (0 - mx) + ny * (c.d / 2 - my) < 0) {
      nx = -nx;
      ny = -ny;
    }
    // the seal lies on the finish of the wall that comes down onto the rim (tiles 12 mm, paint 1 …)
    let fth = 0;
    try {
      const wi = wallInfo(C.w);
      const t = dot(sub(add(C.a, mul(sub(C.b, C.a), 0.5)), C.w.a), wi.u);
      fth = faceFinishAt(C.w, C.side, t, (+e.z || 0) + zr + 100).th || 0;
    } catch (err) {
      fth = 0;
    }
    const at = (P_, dn, z) => [P_[0] + nx * (dn + fth), P_[1] + ny * (dn + fth), z];
    if (k === 'border') {
      mb.tag('Бортик для ванны (уголок)');
      mb.obox(at(A, 13, zr + 2), at(B, 13, zr + 2), 26, 4, '#f3f3f1');
      mb.obox(at(A, 2, zr), at(B, 2, zr), 4, 30, '#f3f3f1');
    } else {
      mb.tag('Герметик санитарный (шов ванна — стена)');
      mb.obox(at(A, 3, zr), at(B, 3, zr), 6, 6, '#fbfbfb');
    }
  }
}
/** Specification rows of the joint bath — walls (silicone tubes 280 ml ≈ 7.5 m of a 6×6 bead, border pieces 1.85 m). */
function bathSealSpec(e) {
  const c = e.cfg,
    k = c.seal || 'sealant';
  const L = bathWallContacts(e).reduce((a, C) => a + C.len, 0);
  if (!L) return [];
  const r = [['bph', 'Лента гидроизоляционная бортовая (примыкание ванны к стенам), м', Math.round(L / 100) / 10, 'м']];
  if (k === 'none') return r;
  r.push([
    'bsil',
    'Герметик санитарный силиконовый, туба 280 мл (шов ванна — стена)',
    Math.max(1, Math.ceil(L / 7500)),
    'шт'
  ]);
  if (k === 'border') r.push(['bbrd', 'Бортик (уголок) для ванны ПВХ, L = 1,85 м', Math.ceil((L * 1.05) / 1850), 'шт']);
  return r;
}
/** Properties of the finish of a screen / podium: material, colour, tile format, joint, layout, mitre. */
function bathFinFields(c) {
  const F = bathFin(c);
  const r = [
    ['Отделка щита', 'cfg.sfin.k', 's', BATH_FIN_K.map(k => [k, FINM[k].n])],
    ['Цвет отделки', 'cfg.sfin.col', 'c']
  ];
  if (F.tile) {
    const cur = `${Math.min(F.tile.w, F.tile.h)}×${Math.max(F.tile.w, F.tile.h)}`;
    r.push(
      [
        'Формат плитки',
        'cfg.sfin.fmt',
        's',
        [
          ...TILEF.map(([a, b]) => [`${a}×${b}`, `${a}×${b}`]),
          ...(TILEF.some(([a, b]) => `${a}×${b}` === cur) ? [] : [[cur, cur]])
        ]
      ],
      [
        'Ориентация',
        'cfg.sfin.tile.ori',
        's',
        [
          ['v', 'длинной стороной вертикально'],
          ['h', 'длинной стороной горизонтально']
        ]
      ],
      ['Шов, мм', 'cfg.sfin.tile.j', 's', [1, 1.5, 2, 3, 4, 5].map(v => [v, String(v)])],
      [
        'Раскладка',
        'cfg.sfin.tile.pat',
        's',
        [
          ['grid', 'прямая'],
          ['half', 'со смещением 1/2'],
          ['third', 'со смещением 1/3']
        ]
      ],
      [
        'По горизонтали',
        'cfg.sfin.tile.ax',
        's',
        [
          ['auto', 'авто'],
          ['center', 'по центру плитки'],
          ['joint', 'по центру шва'],
          ['left', 'от левого края'],
          ['right', 'от правого края']
        ]
      ],
      [
        'Запил 45° на углах',
        'cfg.sfin.tile.miter',
        's',
        [
          ['auto', 'да'],
          ['off', 'нет']
        ]
      ]
    );
  }
  return r;
}
function bathMigrate(e) {
  const c = e.cfg || {};
  if (c.mixer && c.mixPos == null) c.mixPos = bathMixDef(c);
  if (c.type === 'acryl' || c.type === 'steel') {
    c.mat = c.type;
    c.type = 'built';
    c.inst = c.screen ? 'screen' : 'legs';
    c.toe = true;
    c.endL = true;
    c.endR = true;
  }
  if (c.type === 'free' && !c.mat) {
    c.mat = 'acryl';
    c.shape = 'oval';
  }
  if (c.h === 580) c.h = 600;
  if (!c.shape || (c.sh0 == null && c.type !== 'free' && c.shape === 'oval')) c.shape = 'rect';
  const S_ = BATHSH[c.shape];
  if (!S_ || (c.type === 'free' ? !S_.free : !S_.built)) c.shape = c.type === 'free' ? 'oval' : 'rect';
  if (c.sh0 !== c.shape) {
    const sz = (BATHSH[c.shape] || {}).size;
    if (sz && c.sh0 != null) [c.w, c.d] = sz;
    if (c.sh0 != null && (BATHSH[c.shape] || {}).h) c.h = BATHSH[c.shape].h;
    if (!sz && c.sh0 != null && BATHSH[c.sh0] && BATHSH[c.sh0].size) [c.w, c.d] = [1700, c.type === 'free' ? 800 : 750];
    c.sh0 = c.shape;
  }
  // the finish of the screen: the format of the tiles as one value for the properties
  if (c.type !== 'free' && (c.inst === 'gkl' || c.inst === 'podium')) {
    if (!c.sfin) c.sfin = { k: 'tile' };
    const F = bathFin(c);
    if (F.tile) c.sfin.fmt = `${Math.min(F.tile.w, F.tile.h)}×${Math.max(F.tile.w, F.tile.h)}`;
  }
}
