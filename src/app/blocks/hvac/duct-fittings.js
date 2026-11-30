import { ductPath3, hvShade } from './air-units.js';
import { tapRings } from './duct-joints.js';
import { PVC_MAT } from './pvc-ducts.js';
import { busJoint3, gvJointRows, gvSheetBySide } from './vent-shafts.js';
import { decompose, snapTurn } from '../plumbing/pipes.js';
import { helixRidge, ringBand } from '../../core/mesh.js';

/**
 * blocks/hvac/duct-fittings
 *
 * Real duct fittings: every material has its catalogue of elbows, and a turn of a duct is made only of them (like
 * the sewer pipes): the duct command snaps the next leg to a turn that the elbows can make (one elbow or two in a
 * row), the specification counts the elbows of each turn, and a turn that no set of elbows makes (71°, say — a
 * route edited by hand) is reported by the checks. Flexible ducts bend freely.
 * Flat PVC channels: 45° and 90° elbows lying flat (horizontal), 90° over the narrow side (vertical).
 */







export const DLIB = {
  // galvanised: only 45° and 90° elbows, level and vertical (a combination — two elbows); a gentle slope is no turn
  galv: { t: 'rigid', n: 'оцинкованная сталь', ang: [45, 90], vang: [45, 90] },
  pvcRound: { t: 'rigid', n: 'ПВХ круглый', ang: [15, 30, 45, 90] },
  pvcFlat: { t: 'rigid', n: 'ПВХ плоский канал', ang: [45, 90], vang: [90] },
  flex: { t: 'flex', n: 'гибкий', ang: [90] }
};
/** The catalogue of a duct (by its material). */
export function ductLib(e) {
  if (e.flex || /Гибкий|Полужёсткий/.test(e.mat || '')) return DLIB.flex;
  if (e.mat === PVC_MAT) return DLIB.pvcFlat;
  if (/ПВХ/.test(e.mat || '')) return DLIB.pvcRound;
  return DLIB.galv;
}
/** The nearest turn the catalogue makes (one or two elbows), degrees. */
export function ductSnapTurn(lib, deg) {
  return lib.t === 'flex' ? deg : snapTurn({ t: 'sock', ang: lib.ang }, deg);
}
/** Elbows of a turn of `deg` degrees: { c: [angles], err } (vertical — for the turns over the narrow side). */
export function ductElbows(lib, deg, vertical) {
  if (lib.t === 'flex') return { c: [], err: 0 };
  const A = vertical && lib.vang ? lib.vang : lib.ang;
  return decompose({ t: 'sock', ang: A }, deg);
}

/** The turns of a duct path: [{ deg (exact), vertical (over the narrow side / up–down), p (plan point) }]. */
export function ductTurns(e) {
  const q = ductPath3(e),
    out = [];
  const seg = [];
  for (let i = 1; i < q.length; i++) {
    const v = [q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1], q[i][2] - q[i - 1][2]];
    const L = Math.hypot(...v);
    if (L > 1) seg.push({ v: v.map(x => x / L), at: q[i - 1], end: q[i] });
  }
  for (let i = 1; i < seg.length; i++) {
    const u = seg[i - 1].v,
      v = seg[i].v;
    const cs = Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1] + u[2] * v[2]));
    const deg = (Math.acos(cs) * 180) / Math.PI;
    if (deg < 3) continue;
    out.push({
      deg,
      vertical: !(Math.abs(u[2]) < 0.2 && Math.abs(v[2]) < 0.2),
      p: { x: seg[i].at[0], y: seg[i].at[1] }
    });
  }
  return out;
}
/** Turns no set of the catalogue's elbows makes (more than 3° off): for the checks. */
export function ductBadTurns(e) {
  const lib = ductLib(e);
  if (lib.t === 'flex') return [];
  return ductTurns(e)
    .map(t => ({ ...t, E: ductElbows(lib, t.deg, t.vertical) }))
    .filter(t => !t.E || t.E.err > 3);
}

/*
 * Straight parts and joints of a rigid duct system: the length of a straight part, what joins two parts and how much
 * of a leg an elbow takes (its leg from the corner to its end, where the duct joins it).
 */
const DSYS = {
  galvRound: { bar: 3000, bn: 'Воздуховод спирально-навивной', jn: 'Ниппель', jt: 'ring', fitJ: 0 },
  galvRect: {
    bar: 1250,
    bn: 'Воздуховод прямоугольный оцинкованный, секция 1250 мм',
    jn: 'Фланцевое соединение (шина 20, уголки, уплотнитель, крепёж)',
    jt: 'flange',
    fitJ: 1
  },
  pvcRound: { bar: 2000, bn: 'Труба ПВХ вентиляционная', jn: 'Соединитель ПВХ', jt: 'sleeve', fitJ: 0 },
  pvcFlat: { bar: 2000, bn: 'Канал ПВХ плоский', jn: 'Соединитель каналов ПВХ', jt: 'sleeve', fitJ: 0 }
};
function ductSys(e) {
  const L = ductLib(e);
  if (L === DLIB.flex) return null;
  if (L === DLIB.pvcFlat) return DSYS.pvcFlat;
  if (L === DLIB.pvcRound) return e.shape === 'rect' ? DSYS.pvcFlat : DSYS.pvcRound;
  return e.shape === 'rect' ? DSYS.galvRect : DSYS.galvRound;
}
/** Leg of an elbow (corner to its end) for a duct section: round — one diameter, rectangular — half the width + 50. */
function elbowLeg(e, vertical) {
  if (e.shape !== 'rect') return Math.max(60, +e.d || 160);
  const ins = 2 * (+e.ins || 0);
  return (vertical ? +e.hh : +e.w) / 2 + ins / 2 + 50;
}
/**
 * The layout of a duct along its 3D path: per straight piece the free part between the elbows (where the straight
 * duct goes), the joints between the bars, the ends of the elbows. { bars, joints: [{ c, u }], fitEnds: [{ c, u }],
 * runs: [{ c, u, len, cuts, e0, e1 }] (the free parts, for the spiral seam), straightL }.
 */
function ductLayout(e) {
  const S_ = ductSys(e);
  const q = ductPath3(e);
  const segs = [];
  for (let i = 1; i < q.length; i++) {
    const a = q[i - 1],
      b = q[i];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    if (L < 1) continue;
    segs.push({
      a,
      b,
      L,
      u: [(b[0] - a[0]) / L, (b[1] - a[1]) / L, (b[2] - a[2]) / L],
      vert: Math.abs(b[2] - a[2]) > 0.7 * L
    });
  }
  const out = { bars: 0, joints: [], fitEnds: [], runs: [], straightL: 0, elbows: 0 };
  if (!S_) return out;
  const at = (s, t) => [s.a[0] + s.u[0] * t, s.a[1] + s.u[1] * t, s.a[2] + s.u[2] * t];
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    // a turn at the start / end of this piece: the elbow takes its leg
    const turn = j => {
      if (j < 0 || j >= segs.length - 1) return false;
      const u = segs[j].u,
        v = segs[j + 1].u;
      return u[0] * v[0] + u[1] * v[1] + u[2] * v[2] < Math.cos((3 * Math.PI) / 180);
    };
    const vt = j => segs[j] && segs[j + 1] && (segs[j].vert || segs[j + 1].vert);
    const l0 = turn(i - 1) ? Math.min(s.L / 2, elbowLeg(e, vt(i - 1))) : 0,
      l1 = turn(i) ? Math.min(s.L / 2, elbowLeg(e, vt(i))) : 0;
    if (l0) out.fitEnds.push({ c: at(s, l0), u: s.u });
    if (l1) {
      out.fitEnds.push({ c: at(s, s.L - l1), u: s.u });
      out.elbows++;
    }
    const free = s.L - l0 - l1;
    if (free < 5) continue;
    out.straightL += free;
    const n = Math.max(1, Math.ceil(free / S_.bar - 1e-9));
    out.bars += n;
    for (let k = 1; k < n; k++) out.joints.push({ c: at(s, l0 + k * S_.bar), u: s.u });
    // the free part of the piece: its start, axis, length, where the bars meet and whether an elbow joins each end
    out.runs.push({
      c: at(s, l0),
      u: s.u,
      len: free,
      cuts: Array.from({ length: n - 1 }, (_, k) => (k + 1) * S_.bar),
      e0: l0 > 0,
      e1: l1 > 0
    });
  }
  return out;
}
/**
 * Specification rows of the straight parts and joints of a rigid duct (PVC flat channels have their own):
 * [{ k, name, q, u? }]. A galvanised duct is counted like the galvanised shaft: the bars with the sheet thickness, the
 * joints — a round one by nipples with sealant, a rectangular one by the bus joint (rail, corner pieces, clips).
 */
export function ductSysRows(e) {
  const S_ = ductSys(e);
  if (!S_ || S_ === DSYS.pvcFlat) return [];
  const st = e.shape === 'rect' ? `${e.w}×${e.hh}` : `Ø${e.d}`;
  const L = ductLayout(e);
  const rows = [];
  const galv = S_ === DSYS.galvRound || S_ === DSYS.galvRect;
  const t = galv
    ? ` t=${String(gvSheetBySide(e.shape === 'rect' ? Math.max(+e.w, +e.hh) : +e.d)).replace('.', ',')} мм`
    : '';
  if (L.bars) rows.push({ k: 'b' + st, name: `${S_.bn} ${st}, L = ${S_.bar} мм${t} (с подрезкой)`, q: L.bars });
  // joints: between the bars; a flanged system also at both ends of every elbow
  const nj = L.joints.length + (S_.fitJ ? L.fitEnds.length : 0);
  if (nj && S_ === DSYS.galvRect) {
    const P_ = (2 * (+e.w + +e.hh)) / 1000;
    for (const r of gvJointRows(P_, nj, 'rail')) rows.push({ k: r.k + st, name: `${r.name} ${st}`, q: r.q, u: r.u });
  } else if (nj) rows.push({ k: 'j' + st, name: `${S_.jn} ${st}`, q: nj });
  if (nj && S_ === DSYS.galvRound)
    rows.push({ k: 'js' + st, name: `Герметик (лента) для ниппельных соединений ${st}`, q: nj });
  return rows;
}

/* ---------- 3D ---------- */
const dv3 = {
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  nrm: a => {
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  }
};
/** Rotation of vector x by the rotation taking unit a onto unit b (Rodrigues). */
function rotAB(x, a, b) {
  const k = dv3.cross(a, b),
    s = Math.hypot(k[0], k[1], k[2]),
    c = dv3.dot(a, b);
  if (s < 1e-9) return c > 0 ? x.slice() : dv3.mul(x, -1);
  const n = dv3.mul(k, 1 / s);
  return dv3.add(dv3.add(dv3.mul(x, c), dv3.mul(dv3.cross(n, x), s)), dv3.mul(n, dv3.dot(n, x) * (1 - c)));
}
/**
 * A transition between two sections (round or rectangular) along the straight a→b: a loft whose rings are cut at the
 * same angles (the corners of the rectangles included), so rectangle → circle, circle → rectangle and
 * rectangle → rectangle all close without gaps. sa is the section at a, sb at b: { shape, d | w, hh }; fr — optional
 * fixed frame { s, v } of the sections.
 */
export function ductTransition3(mb, a, b, sa, sb, col, fr) {
  const u = dv3.nrm(dv3.sub(b, a));
  let s = Math.hypot(u[0], u[1]) < 1e-6 ? [1, 0, 0] : dv3.nrm([-u[1], u[0], 0]);
  let v = dv3.cross(s, u);
  if (v[2] < 0 && Math.hypot(u[0], u[1]) > 1e-6) v = dv3.mul(v, -1);
  // fr — a fixed frame { s (width), v (height) }: a one-sided reducer keeps its flanges square to the run
  if (fr) {
    s = fr.s;
    v = fr.v;
  }
  const TAU2 = Math.PI * 2;
  const ang = [];
  for (let k = 0; k < 32; k++) ang.push((TAU2 * k) / 32);
  for (const q of [sa, sb])
    if (q.shape === 'rect') {
      const c = Math.atan2(q.hh, q.w);
      ang.push(c, Math.PI - c, Math.PI + c, TAU2 - c);
    }
  ang.sort((x, y) => x - y);
  const pt = (q, th, o) => {
    const cx = Math.cos(th),
      sx = Math.sin(th);
    let x, y;
    if (q.shape === 'rect') {
      const t = Math.min(
        Math.abs(cx) > 1e-9 ? q.w / 2 / Math.abs(cx) : Infinity,
        Math.abs(sx) > 1e-9 ? q.hh / 2 / Math.abs(sx) : Infinity
      );
      x = t * cx;
      y = t * sx;
    } else {
      x = (q.d / 2) * cx;
      y = (q.d / 2) * sx;
    }
    return dv3.add(o, dv3.add(dv3.mul(s, x), dv3.mul(v, y)));
  };
  for (let k = 0; k < ang.length; k++) {
    const t0 = ang[k],
      t1 = k + 1 < ang.length ? ang[k + 1] : ang[0] + TAU2;
    if (t1 - t0 < 1e-6) continue;
    const A0 = pt(sa, t0, a),
      A1 = pt(sa, t1, a),
      B0 = pt(sb, t0, b),
      B1 = pt(sb, t1, b);
    mb.tri3(col, A0, A1, B1);
    mb.tri3(col, A0, B1, B0);
  }
}
/**
 * A rectangular duct body along a 3D polyline with mitred corners: the section (width across the run, height up
 * on a level run) is carried along the path, so at a level turn the width turns with it and at a turn up or down the
 * duct turns over its narrow side; each corner of the section runs straight to the bisector plane of the turn —
 * nothing sticks out past the elbow.
 */
export function rectDuctBody(mb, q, W, H, col) {
  const segs = [];
  for (let i = 1; i < q.length; i++) {
    const d = dv3.sub(q[i], q[i - 1]),
      L = Math.hypot(d[0], d[1], d[2]);
    if (L > 0.5) segs.push({ a: q[i - 1], b: q[i], d: dv3.mul(d, 1 / L) });
  }
  if (!segs.length) return;
  // the first frame: on a level run width horizontal and height up; a vertical first leg takes the next level run's
  let s0, u0;
  const lvl = segs.find(s => Math.abs(s.d[2]) < 0.7);
  if (Math.abs(segs[0].d[2]) < 0.7) {
    s0 = dv3.nrm([-segs[0].d[1], segs[0].d[0], 0]);
    u0 = dv3.cross(s0, segs[0].d);
    if (u0[2] < 0) u0 = dv3.mul(u0, -1);
  } else {
    const h = lvl ? lvl.d : [1, 0, 0];
    s0 = dv3.nrm([-h[1], h[0], 0]);
    u0 = dv3.nrm(dv3.cross(segs[0].d, s0));
  }
  const fr = [{ s: s0, u: u0 }];
  for (let i = 1; i < segs.length; i++) {
    const p = fr[i - 1];
    fr.push({ s: dv3.nrm(rotAB(p.s, segs[i - 1].d, segs[i].d)), u: dv3.nrm(rotAB(p.u, segs[i - 1].d, segs[i].d)) });
  }
  const offs = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1]
  ];
  // the end rings of each piece: on the bisector plane at a turn, square at the ends of the run
  const ring = (i, end) => {
    const sg = segs[i],
      F = fr[i];
    const V = end ? sg.b : sg.a;
    const nb =
      end && i < segs.length - 1
        ? dv3.nrm(dv3.add(sg.d, segs[i + 1].d))
        : !end && i > 0
          ? dv3.nrm(dv3.add(segs[i - 1].d, sg.d))
          : sg.d;
    return offs.map(([a, b]) => {
      const o = dv3.add(V, dv3.add(dv3.mul(F.s, (a * W) / 2), dv3.mul(F.u, (b * H) / 2)));
      const den = dv3.dot(sg.d, nb);
      const t = Math.abs(den) < 1e-6 ? 0 : dv3.dot(dv3.sub(V, o), nb) / den;
      return dv3.add(o, dv3.mul(sg.d, t));
    });
  };
  for (let i = 0; i < segs.length; i++) {
    const A = ring(i, 0),
      B = ring(i, 1);
    for (let k = 0; k < 4; k++) {
      const k2 = (k + 1) % 4;
      mb.tri3(col, A[k], A[k2], B[k2]);
      mb.tri3(col, A[k], B[k2], B[k]);
    }
    if (i === 0) {
      mb.tri3(col, A[0], A[2], A[1]);
      mb.tri3(col, A[0], A[3], A[2]);
    }
    if (i === segs.length - 1) {
      mb.tri3(col, B[0], B[1], B[2]);
      mb.tri3(col, B[0], B[2], B[3]);
    }
  }
}
/**
 * Details of a rigid duct: the joints between the straight bars (nipple rings, flanges, PVC sleeves) and the ends of
 * the elbows (the fitting's collar / flange) — the duct reads as the parts it is made of; a tap gets its saddle on the
 * wall of the main and the rolled joint at the spigot (duct-joints.js).
 */
export function ductDetails3(mb, e, W, H, col, dark) {
  tapRings(mb, e, W / 2, H);
  const S_ = ductSys(e);
  if (!S_) return;
  const L = ductLayout(e);
  const round = e.shape !== 'rect';
  // a vertical leg keeps the width across the level run it turns from
  const q = ductPath3(e);
  const vside = c => {
    let best = null,
      bd = Infinity;
    for (let i = 1; i < q.length; i++) {
      const a = q[i - 1],
        b = q[i];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l < 1) continue;
      const d = Math.min(Math.hypot(a[0] - c[0], a[1] - c[1]), Math.hypot(b[0] - c[0], b[1] - c[1]));
      if (d < bd) {
        bd = d;
        best = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l, 0];
      }
    }
    return best || undefined;
  };
  const band = (c, u, len, grow, cc) => {
    const A = dv3.sub(c, dv3.mul(u, len / 2)),
      B = dv3.add(c, dv3.mul(u, len / 2));
    if (round) mb.tube(A, B, W / 2 + grow, cc, 24);
    else mb.obox(A, B, W + 2 * grow, H + 2 * grow, cc, undefined, Math.abs(u[2]) > 0.7 ? vside(c) : undefined);
  };
  if (S_ === DSYS.galvRect) {
    // the bus joint of a shaft section (vent-shafts.js): flanges, gasket, corner plates, bolts, clips
    const bus = (c, u) => {
      const sv = Math.abs(u[2]) > 0.7 ? vside(c) : undefined;
      let sx = sv || (Math.abs(u[2]) > 0.9 ? [1, 0, 0] : [-u[1], u[0], 0]);
      const sl = Math.hypot(...sx);
      sx = sx.map(x => x / sl);
      busJoint3(mb, c, u, sx, W, H, { col: dark });
    };
    for (const j of L.joints) bus(j.c, j.u);
    for (const f of L.fitEnds) bus(f.c, f.u);
    return;
  }
  if (S_ === DSYS.galvRound) {
    roundJoints3(mb, e, L, W / 2, col, dark);
    return;
  }
  mb.tag(S_.jn);
  for (const j of L.joints) band(j.c, j.u, 50, 3, '#e4e6e8');
  mb.tag('Концы колен (раструбы)');
  for (const f of L.fitEnds) band(f.c, f.u, 24, 2, '#dcdfe2');
}
/**
 * A rolled joint of a spiral-wound round duct, as it is seen outside: the ends of the two pipes with a 3 mm dark slit
 * over the stop bead of the nipple (6 mm wide, 2.5 mm high), two thin rolled beads (1.75 mm) on each pipe 25 mm and
 * 50 mm from the end, a 45 mm aluminium sealing tape almost flush (0.5 mm). The spiral seam (a ridge of 1.5 mm, a
 * pitch of 137 mm up to Ø315, larger beyond) runs along the straight parts. The slit, the bead and the tape are
 * always drawn, the rest — only near the camera.
 */
function roundJoints3(mb, e, L, r, col, dark) {
  const bare = !(+e.ins > 0); // an insulated duct shows its jacket: no beads, no seam
  const n = Math.max(24, Math.min(64, Math.round(24 + r / 8)));
  const bead = hvShade(col, -0.12);
  const ring = (c, u) => {
    mb.tag('Ниппель');
    mb.smooth(true);
    if (bare) {
      ringBand(
        mb,
        c,
        u,
        [
          [-3, r - 0.4],
          [-2, r + 2.5],
          [2, r + 2.5],
          [3, r - 0.4]
        ],
        bead,
        n
      );
      ringBand(
        mb,
        c,
        u,
        [
          [-22.5, r + 0.5],
          [22.5, r + 0.5]
        ],
        '#c4cacf',
        n
      );
    }
    ringBand(
      mb,
      c,
      u,
      [
        [-1.5, r + (bare ? 2.9 : 0.5)],
        [1.5, r + (bare ? 2.9 : 0.5)]
      ],
      '#23272c',
      n
    );
    mb.smooth(false);
    if (!bare) return;
    mb.lod('n');
    mb.tag('Зиги вальцовки');
    mb.smooth(true);
    for (const s of [-51.5, -26.5, 26.5, 51.5])
      ringBand(
        mb,
        c,
        u,
        [
          [s - 2.5, r - 0.4],
          [s, r + 1.75],
          [s + 2.5, r - 0.4]
        ],
        bead,
        n
      );
    mb.smooth(false);
    mb.lod('');
  };
  for (const j of L.joints) ring(j.c, j.u);
  for (const f of L.fitEnds) ring(f.c, f.u);
  if (!bare) return;
  // the spiral seam along each straight part, off the joints
  mb.lod('n');
  mb.tag('Спиральный фальцевый шов');
  mb.smooth(true);
  const d = 2 * r;
  const pitch = d <= 315 ? 137 : Math.round(137 + (d - 315) * 0.35);
  const ns = Math.max(12, Math.min(32, Math.ceil(Math.PI / Math.acos(r / (r + 1.2)))));
  const seam = hvShade(col, 0.16);
  for (const run of L.runs) {
    const cuts = [0, ...run.cuts, run.len];
    for (let i = 0; i + 1 < cuts.length; i++) {
      const t0 = cuts[i] + (i === 0 ? (run.e0 ? 60 : 10) : 60),
        t1 = cuts[i + 1] - (i + 2 === cuts.length ? (run.e1 ? 60 : 10) : 60);
      helixRidge(mb, run.c, run.u, t0, t1, r, pitch, 10, 1.5, seam, ns);
    }
  }
  mb.smooth(false);
  mb.lod('');
}

