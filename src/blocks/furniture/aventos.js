/**
 * blocks/furniture/aventos
 *
 * Blum AVENTOS lift of an upper (flap) front, chosen by hand: the kind (cfg.lift), the power mechanism (cfg.liftArt) and the lever (cfg.liftArm).
 * One set of functions for the casework (antresol flap), the kitchen (flap of a wall cabinet) and the furniture of sheets (R13): the data of the kinds
 * (КБ «Blum — подъёмные механизмы AVENTOS», catalogue 2024-2025 pp. 10–69), the hint to the choice, the checks, the rows of the specification and the
 * pick of the model of the library (type `lift`, `liftfix`; the 3D: hw-models.js hwPutLift).
 *
 * Numbers are only from the catalogue and the planning pages of Blum (КБ «Blum — подъёмные механизмы AVENTOS», «… размеры монтажа из инструкций (av5)»): what they do
 * not give is null / «уточнить». The power factor LF (PF in the files of Blum) = KH (mm) × FG (kg, with the double weight of the handle; catalogue ru p. 50): avLF. The
 * weight of a front FG is taken from the data of the program (kg / m² of the front type), the handle — by its weight cfg.liftHg when given.
 * cfg.lift: '' — no choice (the old row of the specification by the height of the front, no model), 'none' — no lift, else a key of AV_KINDS.
 */
import { libModelsOf } from '../catalog/index.js';
import { esc } from '../uikit/index.js';

/**
 * @typedef {Object} AvMech
 * @property {string} art article of the catalogue (the pair set)
 * @property {string} [lib] article of the model in the library when it differs (HK-S: .06 of the catalogue, .N6 of the file)
 * @property {[number,number]} [lf] power factor LF range of the set, catalogue
 * @property {[number,number]} [kh] height of the cabinet KH, mm, for which the set is given (HS, HL)
 * @property {[number,number]} [fg] weight of the front FG, kg, for which the set is given (HS)
 * @property {boolean} [tip] «T»: without a spring, for TIP-ON
 * @property {string} [fix] 'euro' (pre-mounted Euro screws) | 'screw' (screws through positioners)
 */
/**
 * @typedef {Object} AvKind
 * @property {string} n name
 * @property {string} how how the front moves (the catalogue)
 * @property {[number|null,number|null]} KH height of the cabinet KH, mm (null — not in the catalogue)
 * @property {number|null} KB width of the cabinet up to, mm
 * @property {number|null} LT minimum inner depth, mm
 * @property {number|null} fg2 maximum weight of the front with two mechanisms, kg (null — by the tables of the levers / mechanisms)
 * @property {AvMech[]} mechs power mechanisms
 * @property {{art:string,kh:[number,number],fg?:[number,number]}[]} [arms] levers (HF, HS, HL: a choice)
 * @property {number} ow opening angle OW of the turn, degrees (catalogue; HS — the turn of the front at the end, 72.9° by the drawing p. 40; HL — none)
 * @property {string} kin the kinematics of the levers: 'turn' (knee arm), 'strut' (telescopic, on hinges), 'fold' (HF four-bar), 'upover' (HS four-bar), 'lift' (HL parallelogram)
 * @property {(t:number, d:AvMoveDims) => AvPart[]} move motion of the front by the progress t ∈ [0..1] (avKin of the kind, see avMove)
 * @property {string} src pages of the extract
 * @property {string[]} notes
 */
/**
 * @typedef {Object} AvMoveDims sizes for the motion of the front. The frame of the front: y outwards from the outer face of the CLOSED front, z up from its top
 * edge; the cabinet is y < −T (the front plane of the carcass), its top at z = zc.
 * @property {number} H height of the flap (both halves of HF with the gap), mm
 * @property {number} [up] av2, not used any more (the path is the kinematics of the levers)
 * @property {number} [T] thickness of the front, mm (19)
 * @property {number} [g] gap between the halves of HF, mm (1.5)
 * @property {number} [zc] the top of the cabinet over the top edge of the front, mm (0)
 * @property {number} [zu] the underside of the top panel over the top edge of the front, mm (zc − 18)
 * @property {number} [KH] height of the cabinet, mm (the lever of HL by the table of the catalogue when `arm` is not given; else H)
 * @property {string} [arm] the lever chosen (cfg.liftArm)
 */
/**
 * @typedef {Object} AvPart one rigid part of the front (the whole front, or a half of HF) in the frame of the front; the pose = the turns `steps` one after
 * another (about the points (y, z), a > 0 — the lower edge goes out and up), then the shift (dy outwards, dz up).
 * @property {string} id 'front' | 'upper' | 'lower' (HF)
 * @property {{a:number,y:number,z:number}[]} steps turns, rad about (y, z)
 * @property {number} dy
 * @property {number} dz
 */
/**
 * @typedef {Object} AvArm one lever / link of the lift for a progress, in the frame of the front: a bar from the axis `a` to the axis `b` ([y, z]); `w` — its width
 * in the side view, `th` — its thickness across, `o` — the distance of its middle from the inner face of the side panel (inwards), mm; `id` — a name
 * ('lever', 'link', 'knee', 'cyl', 'rod', 'plate').
 * @property {string} id
 * @property {number[]} a
 * @property {number[]} b
 * @property {number} w
 * @property {number} th
 * @property {number} o
 */
/**
 * @typedef {Object} AvKin the kinematics of a lift for one set of sizes (avKin): the poses of the parts of the front and the levers by the progress t ∈ [0..1].
 * @property {(t:number) => AvPart[]} parts
 * @property {(t:number) => AvArm[]} arms
 * @property {number|null} mechTop z of the top of the power mechanism in the frame of the front (AV_MOUNT, the instruction of Blum), null — no number: under the top panel
 * @property {object} geo the axes and lengths found (for the tests and the notes): O… on the side panel, A… on the front, L… lengths
 */
const AV_RAD = Math.PI / 180;
/** Sum of two points [y, z] of the side view. */
const vAdd = (a, b) => [a[0] + b[0], a[1] + b[1]];
/** Difference of two points [y, z]. */
const vSub = (a, b) => [a[0] - b[0], a[1] - b[1]];
/** Length of a vector [y, z]. */
const vLen = a => Math.hypot(a[0], a[1]);
/** Turn of a point [y, z] about the origin by r rad (r > 0: from +y towards +z). */
const vRot = (r, p) => [p[0] * Math.cos(r) - p[1] * Math.sin(r), p[0] * Math.sin(r) + p[1] * Math.cos(r)];
/** Cross product of two vectors [y, z] (its sign — the side). */
const vCross = (a, b) => a[0] * b[1] - a[1] * b[0];
/** Angle of a vector [y, z] from +y, rad. */
const vAng = a => Math.atan2(a[1], a[0]);
/**
 * The point at the distance r0 from c0 and r1 from c1 on the side s (the sign of (c1 − c0) × (p − c0)); null when the circles do not meet (an open chain).
 * @param {number[]} c0
 * @param {number} r0
 * @param {number[]} c1
 * @param {number} r1
 * @param {number} s +1 | −1
 * @returns {number[]|null}
 */
function avCC(c0, r0, c1, r1, s) {
  const d = vSub(c1, c0),
    D = vLen(d);
  if (D < 1e-9 || D > r0 + r1 + 1e-6 || D < Math.abs(r0 - r1) - 1e-6) return null;
  const a = (r0 * r0 - r1 * r1 + D * D) / (2 * D),
    h = Math.sqrt(Math.max(0, r0 * r0 - a * a)),
    m = vAdd(c0, [(d[0] * a) / D, (d[1] * a) / D]),
    n = [(-d[1] / D) * h * (s < 0 ? -1 : 1), (d[0] / D) * h * (s < 0 ? -1 : 1)];
  return vAdd(m, n);
}
/** The rigid pose of a part: the turn r, the point p0 of the closed part goes to p1. */
const avPose = (id, r, p0, p1) => {
  const q = vRot(r, p0);
  return { id, steps: [{ a: r, y: 0, z: 0 }], dy: p1[0] - q[0], dz: p1[1] - q[1] };
};
/** The map of a pose in the plane of the side view: [y, z] → [y', z']. */
const avPoseXf = P => p => {
  let q = p;
  for (const s of P.steps) q = vAdd([s.y, s.z], vRot(s.a, vSub(q, [s.y, s.z])));
  return [q[0] + P.dy, q[1] + P.dz];
};
/** The point on the perpendicular bisector of the two positions p, q of a point of the front at the given y (two-position synthesis of a link). */
const avBisY = (p, q, y) => {
  const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2],
    d = vSub(q, p);
  return [y, m[1] - ((y - m[0]) * d[0]) / d[1]];
};
/** Bar of the side view. */
const avBar = (id, a, b, w, o, th = 8) => ({ id, a, b, w, th, o });
/**
 * @typedef {Object} AvMount mounting sizes of a kind from the planning pages of Blum (brochure «AVENTOS top Technical Brochure», Blum Inc. 2026, mm; КБ «Blum — AVENTOS,
 * размеры монтажа из инструкций (av5)»): the base of the heights is the underside of the top panel (zu) unless said otherwise, of the depths — the front edge of the side panel.
 * @property {number|null} top the top of the power mechanism under the top panel, mm (null — not given: the model under the top panel)
 * @property {number|null} [topLo] the same for the low cabinets (HF: KH < 520)
 * @property {number|null} bot the lowest point of the mechanism (with its lever closed) under the top panel, mm (= LH min, HK / HK-S)
 * @property {number|null} depth the depth of the mechanism from the front edge, mm
 * @property {{z:number,zLo?:number,x:number[],base:string}|null} drill the drilling of the side panel for the system screws: z under the top of the cabinet, x from the front edge
 * @property {{z:number,zLo?:number,n:number,p:number,base:string}|null} door the holes of the bracket on the front: the first hole z under `base`, n holes every p mm
 * @property {string} src pages
 */
/**
 * The mounting of the kinds by the planning pages of Blum (numbers of the source; `base` of the door holes: 'zu' — under the underside of the top panel (the overlay FAo of
 * the formula «62 + FAo» cancels: the front top edge is FAo over the underside), 'zc' — under the top of the cabinet (HK-S «78 − F»: the front top is F under the top),
 * 'lower' — under the top edge of the lower front of HF).
 * @type {Object<string,AvMount>}
 */
const AV_MOUNT = {
  hk: {
    top: 3,
    bot: 173,
    depth: 187,
    drill: { z: 36, x: [37, 69, 133, 165], base: 'zc' },
    door: { z: 62, n: 4, p: 32, base: 'zu' },
    src: 'брошюра AVENTOS top, стр. 43–44 (HK top)'
  },
  hks: {
    top: null,
    bot: 163,
    depth: 163,
    drill: { z: 37, x: [35.5, 53, 125], base: 'zc' },
    door: { z: 78, n: 2, p: 32, base: 'zc' },
    src: 'брошюра AVENTOS top, стр. 50–51 (HK-S): «163 min» — от верха корпуса'
  },
  hkxs: {
    top: null,
    bot: null,
    depth: 125,
    drill: { z: 137, x: [37], base: 'zu' },
    door: { z: 126, n: 2, p: 32, base: 'zu' },
    src: 'брошюра AVENTOS top, стр. 57 (HK-XS): Y = 137 + D + K, фасад 126 + D + K + OL (D = K = 0)'
  },
  hki: {
    top: null,
    bot: null,
    depth: null,
    drill: null,
    door: null,
    src: 'нет в брошюре AVENTOS top (HKi — каталог ru стр. 12–18)'
  },
  hf: {
    top: 89,
    topLo: 66.5,
    bot: 194,
    depth: 264,
    drill: { z: 116, zLo: 93, x: [101, 229], base: 'zc' },
    door: { z: 189, zLo: 170, n: 2, p: 32, base: 'lower' },
    src: 'брошюра AVENTOS top, стр. 14–16 (HF top); A мин. 66,5 / 89 — каталог ru стр. 24'
  },
  hs: {
    top: 9.5,
    bot: 141,
    depth: 264,
    drill: { z: 63, x: [101, 229], base: 'zc' },
    door: { z: 195, n: 4, p: 32, base: 'zu' },
    src: 'брошюра AVENTOS top, стр. 24–25 (HS top)'
  },
  hl: {
    top: 4,
    bot: 141,
    depth: 264,
    drill: { z: 63, x: [101, 229], base: 'zc' },
    door: { z: 113, n: 4, p: 32, base: 'zu' },
    src: 'брошюра AVENTOS top, стр. 32–33 (HL top); Z по рычагу — AV_GEO.lift.Z'
  }
};
/**
 * The geometry of the kinds in the frame of the front (AvMoveDims), mm. From the source (AV_MOUNT, the planning pages of Blum): the place of the mechanism, the holes of the
 * brackets, the open pose of HS (57 / 140 and the tips 277 / 516 / 707, 36 / 39 / 99 of p. 24), the Y formulas (HK, HK-S, HKi, HF), the table a / b / c of HL. APPROXIMATIONS
 * (the axes of the levers are not drawn in any document of Blum, MISSING-av5): the axis of a bracket relative to its holes, the axis of the lever in the mechanism, the
 * shift of the top edge of HK out (p. 52 of the catalogue ru), the angle of the lower front of HF.
 */
const AV_GEO = {
  // HK top / HK-S / HKi: the front turns about its top edge by OW; at the end the top edge is sh[0] out (p. 52 ru: 3 mm, снято с чертежа) and up so that the highest point of
  // the open front is Y over the top of the cabinet: HK top Y = FH·0.29 + FD − SOB (p. 44), HK-S Y = FH·0.29 − 15 + FD (p. 51), HKi Y = FH·0.29 − 32 + FD (ru p. 15) —
  // `yk` = the constant of the formula, 'sob' — minus the top panel; the arm is a knee: the axis in the mechanism O (near its front, under the top panel — приближение), the
  // axis of the bracket on the front: at the first hole of the bracket (AV_MOUNT.door), 18 mm behind the inner face (приближение)
  // HK top: l1 — the link between the pivot on the housing and the knee = the distance between the centres of the two holes of the lever in the model 22K23xx…22K29xx (the part `lever`,
  // meta.pivots: 89.96 mm, the file of 3D Warehouse); the knee is the rest of the sum (av6)
  turn: { l1: 89.96, sx: 3, yk: { hk: 'sob', hks: -15, hki: -32, '': 'sob' }, O: [-12, -90], Ay: -18, AyNo: -63 },
  // HK-XS p. 57: the front on CLIP top hinges turns about its top edge by 105°; the strut: its lower axis on the plate of the side panel (holes 37 mm behind the front edge,
  // 137 and 169 mm under the top panel — the axis between them, приближение); its rod on the front 40 mm under the top edge, 25 mm behind the inner face (av4, by the
  // photo; NOT at the plate of the front of p. 57 — holes 126 / 158 mm under the top panel: with the axis there the closed strut would be shorter than the model, the
  // linkage of the plate is not drawn — MISSING-av5)
  strut: { Oy: -37, Ay: -25, Az: -40 },
  // HF top p. 14–16: the upper front turns about the top edge by OW2 116°; open, the lower front hangs from the fold at 14.5° to the vertical (снято с чертежа ru p. 28); the fold
  // axis 30 mm under the gap and 6.5 mm into the front from its outer face — fitted to both formulas of p. 14, Y = FHo·0.44 + 38 and X max = FH·0.9 + 1.5·FD + 35
  // (±1 mm for KH 480…1150, FD 19); the lever: on the bracket of the lower front — the first hole 189 (KH < 520: 170) under its top edge (p. 16),
  // 22 mm behind the inner face (приближение); on the mechanism (top 89 / 66.5, bottom 194 / 171.5 under the top panel, p. 14) — the point of the perpendicular bisector of
  // the closed and open bracket (a rigid lever) inside the body of the mechanism, nearest to its front lower corner
  fold: { ow: 116, psi: -14.5, fz: 30, fy: -6.5, Ay: -22 },
  // HS top p. 24: open, the upper corner of the outer face 57 mm behind the front plane and 140 mm over the top of the cabinet, the front at 17.3° to the horizontal (the
  // tips 277 / 516 / 707 and 36 / 39 / 99 for FH 350 / 600 / 800 — the outer face, ±1 mm); the lever on the bracket Z = 195 + FAo (p. 25: the first hole 195 under the
  // top panel), 5 mm behind the inner face; the second link 65 mm under it (приближение); the axes on the mechanism — on the bisectors (12 and 25 mm behind the front plane)
  upover: { U: [-57, 140], al: 17.3, A1y: -5, A2d: 65, A2y: -40, O1y: -12, O2y: -25 },
  // HL top p. 32–33: a parallelogram of two levers; the radius and the angles from a / b / c of the table (a — out at the end, b — up, c — out at the most); the bracket
  // Z + FAo by the lever (the first of four holes Z under the top panel); the axis of the lever on the bracket — at the lowest hole (Z + 96, приближение: then the axis on the
  // mechanism comes out 45–47 mm under the top panel for all four levers — inside the mechanism 4…141 of p. 32); the second lever 12 mm ahead and 35 mm under (приближение: inside the mechanism, the levers do not touch the top panel)
  lift: {
    tab: {
      '22L3200': [112, 272.5, 155.5],
      '22L3500': [140.5, 340, 195],
      '22L3800': [176, 425, 245],
      '22L3900': [214.5, 517, 297.5]
    },
    Z: { '22L3200': 113, '22L3500': 153, '22L3800': 203, '22L3900': 256 },
    Ad: 96,
    Ay: -26,
    v: [12, -35]
  }
};
/** The z of the first hole of the bracket on the front in the frame of the front (AV_MOUNT.door), or null. */
function avDoorZ(kind, d) {
  const m = AV_MOUNT[kind],
    q = m && m.door;
  if (!q) return null;
  const z = q.zLo !== undefined && d.KH && d.KH < 520 ? q.zLo : q.z;
  return q.base === 'zc' ? d.zc - z : q.base === 'lower' ? null : d.zu - z;
}
/**
 * HK, HK-S, HKi (and no lift): the turn about the top edge by OW with the shift at the end (AV_GEO.turn: the height from the Y formula of the kind); the arm — a knee (two
 * links O–K–A) whose lengths come from the distances O–A over the travel (the sum a little more than the longest, the difference less than the shortest).
 * @param {object} d sizes (avKin)
 * @param {number} ow opening angle, degrees
 * @param {string} kind 'hk' | 'hks' | 'hki' | '' (no lift)
 */
function avKinTurn(d, ow, kind) {
  const g = AV_GEO.turn,
    T = d.T,
    H = d.H,
    r = ow * AV_RAD;
  // the highest point of the open front (the outer lower corner, turned) is Y over the top of the cabinet: Y = FH·0.29 + FD + yk (yk = −SOB for HK top)
  const yk = g.yk[kind] === 'sob' || g.yk[kind] === undefined ? -(d.zc - d.zu) : g.yk[kind],
    hiE = H * Math.sin(r - Math.PI / 2),
    sz = d.zc + H * 0.29 + T + yk - hiE;
  const P = t => avPose('front', r * t, [0, 0], [g.sx * t, sz * t]);
  const zA = avDoorZ(kind, d);
  const O = [-T + g.O[0], d.zu + g.O[1]],
    A = [-T + g.Ay, zA === null ? g.AyNo : zA];
  let dmin = 1e9,
    dmax = 0;
  for (let i = 0; i <= 40; i++) {
    const q = vLen(vSub(avPoseXf(P(i / 40))(A), O));
    dmin = Math.min(dmin, q);
    dmax = Math.max(dmax, q);
  }
  const sum = dmax + 10,
    dif = Math.min(8, dmin * 0.8),
    l1 = kind === 'hk' && g.l1 ? g.l1 : (sum + dif) / 2,
    l2 = kind === 'hk' && g.l1 ? sum - g.l1 : (sum - dif) / 2;
  // the knee of the closed arm stays in the cabinet (behind the front plane)
  const k0 = [1, -1].map(s => avCC(O, l1, A, l2, s));
  const s = k0[0][0] < k0[1][0] ? 1 : -1;
  return {
    parts: t => [P(t)],
    arms: t => {
      const a = avPoseXf(P(t))(A),
        k = avCC(O, l1, a, l2, s);
      return [
        avBar('lever', O, k, 16, 29),
        avBar('knee', k, a, 14, 37),
        avBar('plate', a, avPoseXf(P(t))([-T - 1, A[1]]), 20, 37, 10)
      ];
    },
    mechTop: avMountTop(kind, d),
    geo: { O, A, l1, l2, dmin, dmax, sz }
  };
}
/**
 * HK-XS: the turn on the hinges by 105°, the telescopic strut (the cylinder from the axis on the plate of the side panel — AV_MOUNT.hkxs, between its two holes; the rod
 * from the front, AV_GEO.strut).
 */
function avKinStrut(d, ow) {
  const g = AV_GEO.strut,
    T = d.T,
    M = AV_MOUNT.hkxs;
  const P = t => avPose('front', ow * AV_RAD * t, [0, 0], [0, 0]);
  const O = [-T + g.Oy, Math.max(d.zu - M.drill.z - M.door.p / 2, -d.H + 20)],
    A = [-T + g.Ay, g.Az];
  let dmax = 0;
  for (let i = 0; i <= 40; i++) dmax = Math.max(dmax, vLen(vSub(avPoseXf(P(i / 40))(A), O)));
  const Lc = (dmax + 10) / 2,
    Lr = Lc;
  return {
    parts: t => [P(t)],
    arms: t => {
      const a = avPoseXf(P(t))(A),
        e = vSub(a, O),
        n = vLen(e),
        u = [e[0] / n, e[1] / n];
      return [
        avBar('cyl', O, vAdd(O, [u[0] * Lc, u[1] * Lc]), 22, 29, 18),
        avBar('rod', a, vSub(a, [u[0] * Lr, u[1] * Lr]), 10, 29, 10),
        avBar('plate', a, avPoseXf(P(t))([-T - 1, A[1]]), 18, 29, 10)
      ];
    },
    mechTop: null,
    geo: { O, A, Lc, Lr, dmax }
  };
}
/** The top of the mechanism of a kind in the frame of the front by AV_MOUNT (under the top panel), or null when the source gives none. */
function avMountTop(kind, d) {
  const m = AV_MOUNT[kind];
  if (!m || m.top === null || m.top === undefined) return null;
  return d.zu - (m.topLo !== undefined && d.KH && d.KH < 520 ? m.topLo : m.top);
}
/**
 * The points of the perpendicular bisector of p and q inside the box y ∈ [y0, y1], z ∈ [z0, z1] (the possible axes of a rigid lever whose end goes from p to q and whose axis
 * is in the body of the mechanism), from the one nearest to the point c to the farthest, n + 1 of them; the nearest point of the whole bisector alone when the line misses the box.
 * @returns {{pts:number[][],inside:boolean}}
 */
function avBisBox(p, q, c, y0, y1, z0, z1, n = 20) {
  const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2],
    d = vSub(q, p),
    l = vLen(d),
    u = [-d[1] / l, d[0] / l];
  let lo = -1e9,
    hi = 1e9;
  for (const [a, b0, b1] of [
    [0, y0, y1],
    [1, z0, z1]
  ]) {
    if (Math.abs(u[a]) < 1e-12) {
      if (m[a] < b0 || m[a] > b1) lo = 1e9;
      continue;
    }
    const t0 = (b0 - m[a]) / u[a],
      t1 = (b1 - m[a]) / u[a];
    lo = Math.max(lo, Math.min(t0, t1));
    hi = Math.min(hi, Math.max(t0, t1));
  }
  const at = t => vAdd(m, [u[0] * t, u[1] * t]);
  const tc = (c[0] - m[0]) * u[0] + (c[1] - m[1]) * u[1];
  if (lo > hi) return { pts: [at(tc)], inside: false };
  const ts = Math.max(lo, Math.min(hi, tc)),
    te = Math.abs(ts - lo) > Math.abs(ts - hi) ? lo : hi;
  return { pts: Array.from({ length: n + 1 }, (_, i) => at(ts + ((te - ts) * i) / n)), inside: true };
}
/**
 * HF top: a four-bar — the upper front (the axis of its hinges at the top edge), the lower front on the fold hinges, the lever from the mechanism to the bracket of the lower
 * front. The upper turns by OW2·t, the lower follows the lever (two circles: the lever about its axis, the bracket about the fold). The mechanism stands where the instruction
 * puts it (AV_MOUNT.hf: 89 / 66.5 mm under the top panel), the bracket — at its first hole (189 / 170 mm under the top edge of the lower front); the axis of the lever — on the
 * bisector of the closed and open bracket inside the body of the mechanism (avBisBox), the first from its front lower corner with which the fold goes out (приближение).
 */
function avKinFold(d) {
  const g = AV_GEO.fold,
    M = AV_MOUNT.hf,
    T = d.T,
    gp = d.g,
    h = (d.H - gp) / 2;
  const pf = [g.fy, -h - gp / 2 - g.fz],
    thE = g.ow * AV_RAD,
    psE = g.psi * AV_RAD;
  const lo = d.KH && d.KH < 520,
    top = d.zu - (lo ? M.topLo : M.top),
    bot = d.zu - (lo ? M.bot - (M.top - M.topLo) : M.bot),
    zd = Math.min(lo ? M.door.zLo : M.door.z, h - 20);
  const Ac = [-T + g.Ay, -h - gp - zd];
  const Ao = vAdd(vRot(thE, pf), vRot(psE, vSub(Ac, pf)));
  const B = avBisBox(Ac, Ao, [-T - 10, bot + 10], -T - M.depth + 10, -T - 5, bot + 5, top - 5);
  const r = vLen(vSub(Ac, pf)),
    a0 = vAng(vSub(Ac, pf));
  // the chain of an axis O: the lower front by the lever; null when it does not close over the travel
  const chain = O => {
    const L = vLen(vSub(Ac, O)),
      s = Math.sign(vCross(vSub(pf, O), vSub(Ac, O))) || 1;
    for (let i = 0; i <= 58; i++) if (!avCC(O, L, vRot((thE * i) / 58, pf), r, s)) return null;
    return { O, L, s };
  };
  // the first axis from the front lower corner of the mechanism along the bisector with which the fold goes out (the bottom of the lower front at least 10 mm behind
  // the fold from 15 % of the travel on — the side view of HF, ru p. 28); else the last that closes
  const outside = C => {
    for (let i = 6; i <= 40; i++) {
      const th = (thE * i) / 40,
        F = vRot(th, pf),
        A = avCC(C.O, C.L, F, r, C.s),
        ps = vAng(vSub(A, F)) - a0;
      if (vAdd(F, vRot(ps, vSub([0, -d.H], pf)))[0] > F[0] - 10) return false;
    }
    return true;
  };
  let C = null;
  for (const O of B.pts) {
    const q = chain(O);
    if (!q) continue;
    C = q;
    if (outside(q)) break;
  }
  const closed = B.inside && !!C;
  const O = C ? C.O : B.pts[0],
    L = C ? C.L : 0;
  const at = t => {
    const th = thE * t,
      F = vRot(th, pf),
      A = closed ? avCC(O, L, F, r, C.s) || vAdd(F, vSub(Ac, pf)) : vAdd(F, vSub(Ac, pf)),
      ps = closed ? vAng(vSub(A, F)) - a0 : 0;
    return { th, F, A, ps };
  };
  return {
    parts: t => {
      const q = at(t);
      return [avPose('upper', q.th, [0, 0], [0, 0]), avPose('lower', q.ps, pf, q.F)];
    },
    arms: t => {
      const q = at(t),
        lo2 = avPose('lower', q.ps, pf, q.F);
      return [avBar('lever', O, q.A, 18, 29), avBar('plate', q.A, avPoseXf(lo2)([-T - 1, Ac[1]]), 24, 29, 12)];
    },
    mechTop: top,
    geo: { pf, O, A: Ac, L, h, closed, top, bot }
  };
}
/**
 * HS top: a four-bar synthesised by the two positions (closed and open of p. 24: the upper corner of the outer face at U, the front at `al` to the horizontal); the lever is
 * on the bracket at its first hole (AV_MOUNT.hs, 195 mm under the top panel); the lever turns its axis linearly with t.
 */
function avKinUpOver(d) {
  const g = AV_GEO.upover,
    T = d.T,
    ao = (90 - g.al) * AV_RAD,
    Co = [-T + g.U[0], d.zc + g.U[1]];
  const X = p => vAdd(Co, vRot(ao, p));
  const z1 = Math.max(d.zu - AV_MOUNT.hs.door.z, -d.H + 30),
    A1 = [-T + g.A1y, z1],
    A2 = [-T + g.A2y, Math.max(z1 - g.A2d, -d.H + 15)];
  const O1 = avBisY(A1, X(A1), -T + g.O1y),
    O2 = avBisY(A2, X(A2), -T + g.O2y);
  const L1 = vLen(vSub(A1, O1)),
    L2 = vLen(vSub(A2, O2)),
    b = vLen(vSub(A2, A1)),
    s = Math.sign(vCross(vSub(O2, A1), vSub(A2, A1))) || 1;
  const ph0 = vAng(vSub(A1, O1));
  let dph = vAng(vSub(X(A1), O1)) - ph0;
  while (dph > Math.PI) dph -= 2 * Math.PI;
  while (dph < -Math.PI) dph += 2 * Math.PI;
  const a0 = vAng(vSub(A2, A1));
  const at = t => {
    const ph = ph0 + dph * t,
      a1 = vAdd(O1, [L1 * Math.cos(ph), L1 * Math.sin(ph)]),
      a2 = avCC(a1, b, O2, L2, s) || vAdd(a1, vSub(A2, A1));
    return { a1, a2, r: vAng(vSub(a2, a1)) - a0 };
  };
  return {
    parts: t => {
      const q = at(t);
      return [avPose('front', q.r, A1, q.a1)];
    },
    arms: t => {
      const q = at(t);
      const P = avPoseXf(avPose('front', q.r, A1, q.a1));
      return [
        avBar('lever', O1, q.a1, 18, 29),
        avBar('link', O2, q.a2, 12, 39),
        avBar('plate', q.a1, q.a2, 16, 34, 10),
        avBar('plate', q.a1, P([-T - 1, A1[1]]), 16, 34, 10)
      ];
    },
    mechTop: avMountTop('hs', d),
    geo: { O1, O2, A1, A2, L1, L2 }
  };
}
/** The radius and the angles (from the vertical down) of the levers of HL by a / b / c of the table (two-position circle with the most out c). */
function avHlFit(abc) {
  const [a, b, c] = abc,
    ch = Math.hypot(a, b),
    pm = Math.atan2(b, a);
  const f = D => (ch / (2 * Math.sin(D / 2))) * (1 - Math.sin(pm - D / 2)) - c;
  let lo = 1.2,
    hi = Math.PI;
  for (let i = 0; i < 60; i++) {
    const m = (lo + hi) / 2;
    if (f(m) > 0) hi = m;
    else lo = m;
  }
  const D = (lo + hi) / 2;
  return { R: ch / (2 * Math.sin(D / 2)), pc: pm - D / 2, po: pm + D / 2 };
}
/** HL top: the front goes on a circle parallel to itself (two parallel levers of the radius R). */
function avKinLift(d) {
  const g = AV_GEO.lift,
    T = d.T;
  const kh = d.KH || d.H;
  const art =
    (g.tab[d.arm] && d.arm) ||
    (AV_KINDS.hl.arms.find(m => kh >= m.kh[0] && kh <= m.kh[1]) || {}).art ||
    (kh < 300 ? '22L3200' : '22L3900');
  const F = avHlFit(g.tab[art]);
  // the axis on the bracket at its lowest hole (the first hole Z under the top panel, p. 33), the axis on the mechanism R up the lever from it
  const A1 = [-T + g.Ay, Math.max(d.zu - g.Z[art] - g.Ad, -d.H + 15)],
    O1 = vSub(A1, [F.R * Math.sin(F.pc), -F.R * Math.cos(F.pc)]),
    O2 = vAdd(O1, g.v),
    A2 = vAdd(A1, g.v);
  const sh = t => {
    const p = F.pc + (F.po - F.pc) * t;
    return [F.R * (Math.sin(p) - Math.sin(F.pc)), F.R * (Math.cos(F.pc) - Math.cos(p))];
  };
  return {
    parts: t => {
      const s = sh(t);
      return [{ id: 'front', steps: [], dy: s[0], dz: s[1] }];
    },
    arms: t => {
      const s = sh(t);
      return [
        avBar('lever', O1, vAdd(A1, s), 18, 29),
        avBar('lever2', O2, vAdd(A2, s), 14, 29),
        avBar('plate', vAdd(A1, s), vAdd(A2, s), 16, 37, 10),
        avBar('plate', vAdd(A2, s), vAdd([-T - 1, A2[1]], s), 16, 37, 10)
      ];
    },
    mechTop: avMountTop('hl', d),
    geo: { O1, O2, A1, A2, R: F.R, pc: F.pc, po: F.po, art }
  };
}
const AV_KIN_CACHE = new Map();
/**
 * The kinematics of the lift of a kind for the sizes (cached by the sizes): the motion of the front and its levers. No lift ('' / 'none' / an unknown key) —
 * the motion of HK without levers.
 * @param {string} kind key of AV_KINDS (cfg.lift)
 * @param {AvMoveDims} dm sizes
 * @returns {AvKin}
 */
function avKin(kind, dm) {
  const k = AV_KINDS[kind] ? kind : '';
  const T = +dm.T || 19,
    zc = +dm.zc || 0;
  const d = {
    H: +dm.H,
    T,
    g: Math.max(AV_FOLD_GAP, +dm.g || 0),
    zc,
    zu: dm.zu === undefined ? zc - 18 : +dm.zu,
    KH: +dm.KH || 0,
    arm: dm.arm || ''
  };
  const key = [k, d.H, T, d.g, zc, d.zu, d.KH, d.arm].join('|');
  let K = AV_KIN_CACHE.get(key);
  if (K) return K;
  const kk = AV_KINDS[k || 'hk'];
  if (kk.kin === 'fold') K = avKinFold(d);
  else if (kk.kin === 'upover') K = avKinUpOver(d);
  else if (kk.kin === 'lift') K = avKinLift(d);
  else if (kk.kin === 'strut') K = avKinStrut(d, kk.ow);
  else K = avKinTurn(d, kk.ow, k);
  if (!k) K = { ...K, arms: () => [] };
  if (AV_KIN_CACHE.size > 400) AV_KIN_CACHE.clear();
  AV_KIN_CACHE.set(key, K);
  return K;
}
/** Motion of the parts of the front of a kind (AV_KINDS[kind].move): the kinematics of its levers. */
const avMv = kind => (t, d) => avKin(kind, d).parts(t);
/** @type {Object<string,AvKind>} */
const AV_KINDS = {
  hki: {
    n: 'AVENTOS HKi (встроенный)',
    how: 'поворот вверх, механизм встроен в боковины (фрезеровка), петли не нужны',
    ow: 107,
    kin: 'turn',
    move: avMv('hki'),
    KH: [null, 600],
    KB: 1800,
    LT: 271,
    fg2: 18,
    mechs: [
      { art: '24K2300', lf: [420, 1610] },
      { art: '24K2300T', lf: [420, 1610], tip: true },
      { art: '24K2500', lf: [930, 2800] },
      { art: '24K2500T', lf: [930, 2800], tip: true },
      { art: '24K2700', lf: [1730, 5200] },
      { art: '24K2700T', lf: [1730, 5200], tip: true },
      { art: '24K2800', lf: [2600, 7800] },
      { art: '24K2800T', lf: [2600, 7800], tip: true }
    ],
    src: 'стр. 12–18',
    notes: ['Третий механизм: LF до +50 %.', 'Толщина боковины 16–25 мм (стр. 12 — «от 16»: уточнить).']
  },
  hf: {
    n: 'AVENTOS HF top (складной)',
    how: 'складной, два фасада на петлях, рычаги',
    ow: 116,
    kin: 'fold',
    move: avMv('hf'),
    KH: [480, 1200],
    KB: 1800,
    LT: 264,
    fg2: null,
    mechs: [
      { art: '22F2510', lf: [2700, 13500], fix: 'euro' },
      { art: '22F2500', lf: [2700, 13500], fix: 'screw' },
      { art: '22F2810', lf: [10000, 19300], fix: 'euro' },
      { art: '22F2800', lf: [10000, 19300], fix: 'screw' }
    ],
    arms: [
      { art: '22F3200', kh: [480, 610] },
      { art: '22F3500', kh: [600, 910] },
      { art: '22F3900', kh: [840, 1200] }
    ],
    src: 'стр. 20–31',
    notes: [
      'Петель 3 при KB от 1200 мм или FG от 12 кг; 4 при KB 1800 мм или FG от 20 кг.',
      'Данные стр. 22 и 25 в выписке искажены — сверить.'
    ]
  },
  hs: {
    n: 'AVENTOS HS top (откидной)',
    how: 'откидной вверх и назад (up & over), рычаги',
    ow: 73,
    kin: 'upover',
    move: avMv('hs'),
    KH: [350, 800],
    KB: 1800,
    LT: 264,
    fg2: null,
    mechs: [
      { art: '22S2210', kh: [350, 540], fg: [2, 12.5], fix: 'euro' },
      { art: '22S2200', kh: [350, 540], fg: [2, 12.5], fix: 'screw' },
      { art: '22S2510', kh: [480, 660], fg: [2.75, 15.25], fix: 'euro' },
      { art: '22S2500', kh: [480, 660], fg: [2.75, 15.25], fix: 'screw' },
      { art: '22S2810', kh: [650, 800], fg: [3.5, 18.5], fix: 'euro' },
      { art: '22S2800', kh: [650, 800], fg: [3.5, 18.5], fix: 'screw' }
    ],
    arms: [{ art: '22S3500', kh: [350, 800] }],
    src: 'стр. 32–37',
    notes: ['Поперечный стабилизатор не нужен.', 'Третий механизм: FG +50 %.', 'FG — с учётом двойного веса ручки.']
  },
  hl: {
    n: 'AVENTOS HL top (вертикальный)',
    how: 'вертикальный подъём фасада параллельно корпусу, рычаги, поперечный стабилизатор',
    ow: 0,
    kin: 'lift',
    move: avMv('hl'),
    KH: [300, 580],
    KB: 1800,
    LT: 264,
    fg2: null,
    mechs: [
      { art: '22L2210', kh: [300, 389], fix: 'euro' },
      { art: '22L2200', kh: [300, 389], fix: 'screw' },
      { art: '22L2510', kh: [390, 580], fix: 'euro' },
      { art: '22L2500', kh: [390, 580], fix: 'screw' }
    ],
    arms: [
      { art: '22L3200', kh: [300, 339], fg: [1.5, 9] },
      { art: '22L3500', kh: [340, 389], fg: [1.75, 10] },
      { art: '22L3800', kh: [390, 540], fg: [2, 12.25] },
      { art: '22L3900', kh: [480, 580], fg: [2.5, 14] }
    ],
    src: 'стр. 38–43',
    notes: [
      'Штанга поперечной стабилизации 22Q1076U (под раскрой); комплект соединителя 22Q080Z — от внутренней ширины 1190 мм.',
      'FG — с учётом веса ручки.'
    ]
  },
  hk: {
    n: 'AVENTOS HK top (поворотный)',
    how: 'поворот вверх, рычаг закрыт (ничего не выступает)',
    ow: 107,
    kin: 'turn',
    move: avMv('hk'),
    KH: [205, 600],
    KB: 1800,
    LT: null,
    fg2: 18,
    mechs: [
      { art: '22K2300', lf: [420, 1610], fix: 'screw' },
      { art: '22K2300T', lf: [420, 1610], fix: 'screw', tip: true },
      { art: '22K2500', lf: [930, 2800], fix: 'screw' },
      { art: '22K2500T', lf: [930, 2800], fix: 'screw', tip: true },
      { art: '22K2700', lf: [1730, 5200], fix: 'screw' },
      { art: '22K2700T', lf: [1730, 5200], fix: 'screw', tip: true },
      { art: '22K2900', lf: [3200, 9000], fix: 'screw' },
      { art: '22K2900T', lf: [3200, 9000], fix: 'screw', tip: true }
    ],
    src: 'стр. 44–53',
    notes: [
      'FG при двух механизмах не более 18 кг, включая двойной вес ручки.',
      'Угол открывания OW1 75°–107°, регулируется.',
      'Минимальная внутренняя высота LH 261 мм при видимых навесах.'
    ]
  },
  hks: {
    n: 'AVENTOS HK-S (малый поворотный)',
    how: 'поворот вверх, малый механизм (TIP-ON или с пружиной)',
    ow: 107,
    kin: 'turn',
    move: avMv('hks'),
    KH: [null, 600],
    KB: null,
    LT: null,
    fg2: null,
    mechs: [
      { art: '20K2B00.06', lib: '20K2B00.N6', lf: [220, 500] },
      { art: '20K2B00T06', lib: '20K2B00TN6', lf: [220, 500], tip: true },
      { art: '20K2C00.06', lib: '20K2C00.N6', lf: [400, 1000] },
      { art: '20K2C00T06', lib: '20K2C00TN6', lf: [400, 1000], tip: true },
      { art: '20K2E00.06', lib: '20K2E00.N6', lf: [960, 2215] },
      { art: '20K2E00T06', lf: [960, 2215], tip: true }
    ],
    src: 'стр. 54–59',
    notes: [
      'В библиотеке артикулы .N6 / TN6 (файлы Blum 3D Warehouse), в каталоге .06 / T06 — соответствие по LF: уточнить.',
      'Минимальная внутренняя высота LH 240 мм при видимых навесах. Угол OW 107°.'
    ]
  },
  hkxs: {
    n: 'AVENTOS HK-XS (малый, на петлях)',
    how: 'поворот вверх на петлях CLIP top, механизм с одной или двух сторон',
    ow: 105,
    kin: 'strut',
    move: avMv('hkxs'),
    KH: [240, 600],
    KB: null,
    LT: 125,
    fg2: null,
    mechs: [
      { art: '20K1101', lf: [200, 1000] },
      { art: '20K1101T', lf: [180, 800], tip: true },
      { art: '20K1301', lf: [500, 1500] },
      { art: '20K1301T', lf: [500, 1200], tip: true },
      { art: '20K1501', lf: [800, 1800] },
      { art: '20K1501T', lf: [800, 1600], tip: true }
    ],
    src: 'стр. 60–69',
    notes: [
      'С двух сторон LF удваивается.',
      'Петель 3 при KB от 900 мм или LF от 1800; 4 при KB от 1200 мм или LF от 2700 (для меньших — уточнить).'
    ]
  }
};
/** Keys of the kinds in the order of the list of the UI. */
const AV_ORDER = ['hk', 'hks', 'hkxs', 'hki', 'hf', 'hs', 'hl'];

/** Kind of the choice (AV_KINDS) of a config, or null (no choice or «нет»). */
function avLiftKind(c) {
  return c && c.lift && AV_KINDS[c.lift] ? AV_KINDS[c.lift] : null;
}
/**
 * The fields of the choice of the AVENTOS lift of a flap by hand — the same for the casework, the kitchen and the sheet furniture (R13): the kind, the power mechanism (the one the
 * power factor calls for is marked «рекомендуется»), the lever (the kinds that have a choice), the weight of one handle (cfg.liftHg, for LF) and the hint by the catalogue
 * (avHint: the range of the height of the cabinet, the weight of the front by the program data, LF = KH × FG, the mechanisms and the levers of the table of the catalogue).
 * @param {object} c config (lift, liftArt, liftArm, liftHg)
 * @param {object|null} d sizes of the flap (avHint: KH, KB, LW, FG, HG, push), null — no flap to count by
 * @param {{sel:function(string,string,string,Array<[string,string]>):string,num:function(string,string,number,string):string}} F builders of the
 *   fields of the window (a select with the label, key, value and options; a number field)
 * @returns {string} html
 */
export function avLiftFields(c, d, F) {
  const k = avLiftKind(c);
  const sel = (lab, key, v, list) => F.sel(lab, key, v, [['', '— не выбран —'], ...list]);
  const h = k && d ? avHint(c.lift, d) : null;
  return (
    F.sel('Подъёмник (вручную)', 'lift', c.lift || '', [
      ['', 'как раньше: строка по высоте, без модели'],
      ['none', 'нет'],
      ...AV_ORDER.map(q => [q, AV_KINDS[q].n])
    ]) +
    (k
      ? sel(
          'Силовой механизм',
          'liftArt',
          c.liftArt,
          k.mechs.map(m => [
            m.art,
            m.art +
              (m.lf ? ` · LF ${m.lf[0]}–${m.lf[1]}` : m.kh ? ` · KH ${m.kh[0]}–${m.kh[1]}` : '') +
              (m.tip ? ' · TIP-ON' : '') +
              (h && h.rec === m.art ? ' · рекомендуется' : '')
          ])
        ) +
        (k.arms
          ? sel(
              'Рычаг',
              'liftArm',
              c.liftArm,
              k.arms.map(m => [
                m.art,
                `${m.art} · KH ${m.kh[0]}–${m.kh[1]}${m.fg ? ` · FG ${m.fg[0]}–${m.fg[1]} кг` : ''}`
              ])
            )
          : '') +
        F.num('Вес ручки, кг (для LF)', 'liftHg', c.liftHg || 0, 'step="0.05" min="0"') +
        `<div class="hint ${h && !h.ok ? 'warn' : ''}">${h ? h.lines.map(x => esc(x)).join('<br>') : ''}</div>`
      : '')
  );
}
/** After a change of the key `key` of the lift fields: the articles of another kind do not fit — a new kind clears the mechanism and the lever. */
export function avFieldChanged(c, key) {
  if (key === 'lift') c.liftArt = c.liftArm = '';
}
/** Whether the config gives a choice of a lift (a kind is chosen, or «нет»): the old row of the specification is replaced. */
export function avChosen(c) {
  return !!c && !!c.lift;
}
/** Mechanism of the kind by the article of a config (cfg.liftArt), or null. */
export function avMech(c) {
  const k = avLiftKind(c);
  return (k && k.mechs.find(m => m.art === c.liftArt)) || null;
}
/** Lever of the kind by the article of a config (cfg.liftArm), or null. */
function avArm(c) {
  const k = avLiftKind(c);
  return (k && k.arms && k.arms.find(m => m.art === c.liftArm)) || null;
}
/** Record of the library for an article of a mechanism / lever (any of the types lift, liftfix), or null. */
export function avRec(m) {
  const art = m && (m.lib || m.art);
  if (!art) return null;
  return (
    [...libModelsOf('furniture', 'lift', 'Blum'), ...libModelsOf('furniture', 'liftfix', 'Blum')].find(
      r => r.art === art
    ) || null
  );
}
/**
 * Weight of a front, kg: area × kg/m² of the front type of the program (the formula of the catalogue FG = FH · FB · FD · ρ, p. 716, the density is not in the extract:
 * the program's own mass of the type is used); the handle is not counted.
 * @param {{x0:number,x1:number,z0:number,z1:number,ft?:{kg?:number}}} f front
 * @returns {number|null} null when the type of the front has no mass
 */
export function avFrontKg(f) {
  const kg = f && f.ft && f.ft.kg;
  return kg ? Math.round(((f.x1 - f.x0) * (f.z1 - f.z0) * kg) / 1e4) / 100 : null;
}
/** Mass of 1 m² of a front of MDF 19 mm, kg (the program data: the casework CW_FT.mdf); a front of another thickness — in proportion to it (avMdfKg). */
export const AV_MDF_KG = 14.4;
/** Mass of 1 m² of a front of MDF of the thickness t mm, kg: AV_MDF_KG × t / 19 (the program's own estimate, as for the carcass boards in cwMass). */
export function avMdfKg(t) {
  return Math.round(((AV_MDF_KG * t) / 19) * 100) / 100;
}
/** Whether v is in the range r = [from, to] (a null end is open, no range is always true). */
const inR = (v, r) => !r || ((r[0] === null || v >= r[0]) && (r[1] === null || v <= r[1]));
/** Text of a range for the hint: «480–1200», «до 600», «уточнить» when the catalogue has none. */
const avRng = r => (r ? (r[0] === null ? 'до ' + r[1] : r[0] + '–' + r[1]) : 'уточнить');
/** How many times the weight of one handle enters FG (catalogue ru p. 50, brochure pp. 11, 37, 47, 53: «including the double handle weight»; HF p. 11, HL — once). */
const AV_HANDLE_X = { hk: 2, hks: 2, hkxs: 2, hki: 2, hs: 2, hf: 1, hl: 1 };
/** Number format of the hint: 2790, 6,25. */
const avNum = v => String(Math.round(v * 100) / 100).replace('.', ',');
/**
 * The power factor of a flap (catalogue Blum ru 2024-2025 p. 50: «Коэффициент мощности LF = высота корпуса KH (мм) × вес фасада FG, включая двойной вес ручки (кг)»;
 * the brochure of Blum Inc.: inch × lb, the same ranges: 238 in·lb = 2742 mm·kg): LF = KH × (FG + x · handle), x — AV_HANDLE_X; HF — KH of both fronts (symmetric; the
 * asymmetric TKH = FHo × 2 + gaps is not drawn by the program). The fitting mechanisms: LF in the range of the set (HK-XS — doubled: one mechanism on each side panel,
 * brochure p. 53), the TIP-ON version («T») only with TIP-ON; the recommended — the most powerful of them (brochure p. 11: «the more powerful lift mechanism for applications
 * in overlapping ranges»), `edge` — LF within 5 % of an end of its range (a trial application). Kinds without LF (HS, HL: tables of KH and FG) — lf null.
 * @param {string} kind key of AV_KINDS
 * @param {{KH:number,FG?:number|null,HG?:number,push?:boolean}} d height of the cabinet, weight of the front, weight of one handle (kg), TIP-ON
 * @returns {{lf:number|null,fg:number|null,k:number,fits:string[],rec:string|null,edge:boolean,over:boolean}}
 */
function avLF(kind, d) {
  const K = AV_KINDS[kind];
  const out = { lf: null, fg: null, k: kind === 'hkxs' ? 2 : 1, fits: [], rec: null, edge: false, over: false };
  if (!K || !K.mechs.some(m => m.lf) || !d || !d.FG) return out;
  out.fg = Math.round((d.FG + (AV_HANDLE_X[kind] || 1) * (+d.HG || 0)) * 100) / 100;
  out.lf = Math.round(d.KH * out.fg);
  const ms = K.mechs.filter(m => m.lf && !!m.tip === !!d.push);
  const fit = ms.filter(m => out.lf >= m.lf[0] * out.k && out.lf <= m.lf[1] * out.k);
  out.fits = fit.map(m => m.art);
  if (fit.length) {
    const r = fit.reduce((a, m) => (m.lf[1] > a.lf[1] ? m : a));
    out.rec = r.art;
    const span = (r.lf[1] - r.lf[0]) * out.k;
    out.edge = out.lf - r.lf[0] * out.k < span * 0.05 || r.lf[1] * out.k - out.lf < span * 0.05;
  } else out.over = ms.length > 0 && out.lf > Math.max(...ms.map(m => m.lf[1])) * out.k;
  return out;
}
/**
 * The hint to the choice of a lift by the catalogue: the range of the height of the cabinet, the power factor LF = KH × FG (avLF) and the mechanism it calls for, the mechanisms
 * and levers whose table fits the height (and the weight) — HS, HL.
 * @param {string} kind key of AV_KINDS
 * @param {{KH:number,KB?:number,FG?:number|null,HG?:number,push?:boolean}} d height of the cabinet, width of the cabinet, weight of the front (kg) when known, weight of
 *   one handle (kg), TIP-ON
 * @returns {{ok:boolean,lines:string[],mechs:string[],arms:string[],rec:string|null}}
 */
function avHint(kind, d) {
  const k = AV_KINDS[kind];
  if (!k) return { ok: true, lines: [], mechs: [], arms: [], rec: null };
  const lines = [
    `${k.n}: высота корпуса KH ${avRng(k.KH)} мм${k.KB ? ', ширина до ' + k.KB : ''}${k.LT ? ', глубина внутри от ' + k.LT : ''} (${k.src}).`
  ];
  let ok = inR(d.KH, k.KH);
  if (!ok) lines.push(`Ваша высота корпуса ${Math.round(d.KH)} мм вне диапазона вида.`);
  const fg = d.FG;
  const hx = AV_HANDLE_X[kind] || 1;
  if (fg)
    lines.push(
      `Вес фасада по данным программы ≈ ${avNum(fg)} кг` +
        (d.HG
          ? ` + ручка ${avNum(d.HG)} кг${hx === 2 ? ' × 2 (в каталоге вес ручки считается дважды)' : ''}.`
          : ` (вес ручки не задан${hx === 2 ? '; в каталоге он считается дважды' : ''}).`)
    );
  const fgT = fg ? fg + hx * (+d.HG || 0) : null;
  const mechs = k.mechs.filter(m => inR(d.KH, m.kh) && inR(fgT, m.fg)).map(m => m.art);
  const arms = (k.arms || []).filter(m => inR(d.KH, m.kh) && inR(fgT, m.fg)).map(m => m.art);
  const L = avLF(kind, d);
  if (k.mechs.some(m => m.lf)) {
    if (L.lf === null)
      lines.push(
        'Коэффициент мощности LF = KH × FG: вес фасада неизвестен (у типа фасада нет массы) — LF не рассчитан.'
      );
    else {
      lines.push(
        `Коэффициент мощности LF = KH × FG = ${Math.round(d.KH)} × ${avNum(L.fg)} = ${L.lf}` +
          (L.k === 2 ? ' (механизмы с двух сторон — диапазоны вдвое)' : '') +
          '.'
      );
      if (L.rec)
        lines.push(
          `Подходит: ${L.fits.join(', ')}; рекомендуется ${L.rec}` +
            (L.fits.length > 1 ? ' (в зоне пересечения — более мощный)' : '') +
            (L.edge ? '; LF у края диапазона — пробная установка' : '') +
            '.'
        );
      else {
        ok = false;
        lines.push(
          L.over
            ? `LF больше диапазонов всех механизмов${d.push ? ' TIP-ON' : ''}` +
                (kind === 'hkxs' ? '.' : ' — третий механизм (LF до +50 %) или другой вид.')
            : `LF меньше диапазонов механизмов${d.push ? ' TIP-ON' : ''} — фасад слишком лёгкий для вида.`
        );
      }
    }
  }
  if (k.fg2 && fgT && fgT > k.fg2) {
    ok = false;
    lines.push(`Вес фасада больше ${k.fg2} кг (предел для двух механизмов; третий механизм — LF до +50 %).`);
  }
  if (arms.length) lines.push('Рычаги по таблице каталога: ' + arms.join(', ') + '.');
  if (k.mechs.some(m => m.kh))
    lines.push('Механизмы по таблице каталога: ' + (mechs.join(', ') || 'нет подходящих') + '.');
  return {
    ok,
    lines: lines.concat(k.notes),
    mechs: L.fits.length ? L.fits : mechs,
    arms,
    rec: L.rec || mechs[0] || null
  };
}
/**
 * The checks of a chosen lift against the catalogue: height and width out of the range of the kind, the mechanism or the lever from another kind or table, the weight,
 * the TIP-ON version without TIP-ON. A mismatch is a warning, not a ban.
 * @param {object} c config (lift, liftArt, liftArm, handle)
 * @param {{KH:number,KB:number,FG?:number|null,HG?:number,where?:string}} d height of the cabinet, width of the front, weight of the front, weight of one handle (kg);
 *   the power factor LF = KH × FG out of the range of the chosen mechanism — a warning (avLF)
 * @returns {{lvl:string,text:string}[]}
 */
export function avChecks(c, d) {
  const out = [];
  const k = avLiftKind(c);
  if (!k) return out;
  const w = (d.where ? d.where + ': ' : '') + k.n + ': ';
  const fgT = d.FG ? Math.round((d.FG + (AV_HANDLE_X[c.lift] || 1) * (+d.HG || 0)) * 100) / 100 : null;
  const W = (lvl, t) => out.push({ lvl, text: w + t });
  if (!inR(d.KH, k.KH)) W('warn', `высота корпуса ${Math.round(d.KH)} мм вне диапазона каталога (${avRng(k.KH)} мм).`);
  if (k.KB && d.KB > k.KB) W('warn', `ширина ${Math.round(d.KB)} мм больше ${k.KB} мм.`);
  const m = avMech(c);
  if (!c.liftArt) W('info', 'силовой механизм не выбран: в спецификации — вид без артикула, в 3D — без механизма.');
  else if (!m) W('warn', `механизм ${c.liftArt} не из вида «${k.n}».`);
  else {
    if (m.kh && !inR(d.KH, m.kh))
      W('warn', `механизм ${m.art} по таблице каталога для KH ${avRng(m.kh)} мм, у шкафа ${Math.round(d.KH)}.`);
    if (m.fg && fgT && !inR(fgT, m.fg))
      W('warn', `механизм ${m.art} по таблице для FG ${avRng(m.fg)} кг, вес фасада ≈ ${avNum(fgT)} кг.`);
    const L = m.lf ? avLF(c.lift, { ...d, push: !!m.tip }) : null;
    if (L && L.lf !== null && !(L.lf >= m.lf[0] * L.k && L.lf <= m.lf[1] * L.k))
      W(
        'warn',
        `коэффициент мощности LF = ${L.lf} вне диапазона ${m.art} (${m.lf[0] * L.k}–${m.lf[1] * L.k})` +
          (L.rec ? `: подходит ${L.rec}.` : '.')
      );
    if (m.tip && c.handle !== 'push')
      W('warn', `механизм ${m.art} (T) — без пружины, для TIP-ON: у фасада нет TIP-ON (ручки без «без ручек»).`);
  }
  if (k.fg2 && fgT && fgT > k.fg2) W('warn', `вес фасада ≈ ${avNum(fgT)} кг больше ${k.fg2} кг (два механизма).`);
  if (k.arms) {
    const a = avArm(c);
    if (!c.liftArm) W('info', 'рычаг не выбран.');
    else if (!a) W('warn', `рычаг ${c.liftArm} не из вида «${k.n}».`);
    else {
      if (!inR(d.KH, a.kh)) W('warn', `рычаг ${a.art} для KH ${avRng(a.kh)} мм, у шкафа ${Math.round(d.KH)}.`);
      if (a.fg && fgT && !inR(fgT, a.fg))
        W('warn', `рычаг ${a.art} для FG ${avRng(a.fg)} кг, вес фасада ≈ ${avNum(fgT)} кг.`);
    }
  }
  return out;
}
/**
 * Rows of the specification of a chosen lift (one flap): the sets of the catalogue with their quantities. «Нет» — no rows; no choice — null (the caller keeps the old row).
 * @param {object} c config (lift, liftArt, liftArm, handle)
 * @param {{KB:number,LW?:number}} d width of the front, inner width of the cabinet LW, mm
 * @returns {Array<[string,number,string]>|null}
 */
export function avBill(c, d) {
  if (!c || !c.lift) return null;
  const k = AV_KINDS[c.lift];
  if (!k) return [];
  const rows = [];
  const add = (n, q = 1) => rows.push([n, q, 'шт']);
  const m = avMech(c);
  const lf = m && m.lf ? `, LF ${m.lf[0]}–${m.lf[1]}` : '';
  add(
    m
      ? `Blum ${k.n.split(' (')[0]} ${m.art} — силовые механизмы (комплект 2 шт.${lf}${m.tip ? ', для TIP-ON' : ''})`
      : `Blum ${k.n.split(' (')[0]} — комплект силовых механизмов (артикул не выбран)`
  );
  const a = avArm(c);
  if (k.arms)
    add(
      a
        ? `Blum ${k.n.split(' (')[0]} ${a.art} — рычаги (комплект 2 шт.)`
        : `Blum ${k.n.split(' (')[0]} — рычаги (артикул не выбран)`
    );
  const nm = k.n.split(' (')[0];
  if (c.lift === 'hk')
    (add(`Blum ${nm} 22K8000 — заглушки (комплект)`), add(`Blum ${nm} 20S4200 — крепление фасада на саморезы (2 шт.)`));
  if (c.lift === 'hki') add(`Blum ${nm} 24K42E1 — крепление фасада EXPANDO (2 шт.)`);
  if (c.lift === 'hf') {
    add(`Blum ${nm} 22.8000 — заглушки (комплект)`);
    add(
      `Blum ${nm} 78Z5500T12 — петли CLIP top 120° и ответные планки на саморезы (комплект: 2 + 2 средние + 6 планок; число петель по каталогу — 3 при KB от 1200 мм, 4 при 1800 мм)`
    );
  }
  if (c.lift === 'hs' || c.lift === 'hl') {
    add(`Blum ${nm} 22.8000 — заглушки (комплект)`);
    add(`Blum ${nm} 20S4200 — крепление фасада на саморезы (2 шт.)`);
  }
  if (c.lift === 'hl') {
    add(`Blum ${nm} 22Q1076U — штанга поперечной стабилизации (под раскрой)`);
    if (d && d.LW >= 1190) add(`Blum ${nm} 22Q080Z — комплект соединителя штанги`);
  }
  if (c.lift === 'hks') add(`Blum ${nm} 175H3100 — ответные планки фасада на саморезы (2 шт.)`);
  if (c.lift === 'hkxs') {
    add(`Blum ${nm} 20K5101 — крепление к корпусу на саморезы (2 шт.)`);
    add(`Blum ${nm} 20K4101 — крепление к фасаду на саморезы (2 шт.)`);
  }
  if (c.handle === 'push' && ['hk', 'hks', 'hkxs', 'hki'].includes(c.lift))
    add('Blum TIP-ON 956.1004 короткий с магнитом (с фиксирующей пластиной)');
  return rows;
}

/**
 * Motion of the front of a lift by the progress t ∈ [0..1]: the poses of its rigid parts (the whole front; the halves of HF) by the kinematics of the levers of the
 * kind (avKin); no lift ('' / 'none' / an unknown key) — as HK (the old front, up and out). The levers (avArms) follow the same kinematics.
 * @param {string} kind key of AV_KINDS (cfg.lift)
 * @param {number} t progress 0 (closed) … 1 (open)
 * @param {AvMoveDims} d sizes
 * @returns {AvPart[]}
 */
function avMove(kind, t, d) {
  const k = AV_KINDS[kind] || AV_KINDS.hk;
  return k.move(Math.max(0, Math.min(1, t)), d);
}
/**
 * The levers of a lift for the progress t, in the frame of the front (avKin): bars between the axes — on the mechanism (the side panel) and on the front. No lift
 * ('' / 'none') — none.
 * @param {string} kind cfg.lift
 * @param {number} t progress 0…1
 * @param {AvMoveDims} d sizes
 * @returns {AvArm[]}
 */
export function avArms(kind, t, d) {
  return AV_KINDS[kind] ? avKin(kind, d).arms(Math.max(0, Math.min(1, t))) : [];
}
/**
 * The top of the power mechanism of a kind in the frame of the front by the instruction of Blum (AV_MOUNT: HK top 3, HF 89 / 66.5, HS 9.5, HL 4 mm under the top panel), or
 * null (HK-S, HK-XS, HKi — no number: under the top panel, hwPutLift by the geometry of the model).
 * @param {string} kind cfg.lift
 * @param {AvMoveDims} d sizes
 * @returns {number|null}
 */
export function avMechTop(kind, d) {
  return AV_KINDS[kind] ? avKin(kind, d).mechTop : null;
}
/** Open angle of the turn of a kind, degrees (no lift — as HK). */
function avOpenAngle(kind) {
  return (AV_KINDS[kind] || AV_KINDS.hk).ow;
}
/**
 * The point map of a part of the front for a pose: (x, y, z) → [x, y', z'] in the frame of the front, `py`, `pz` — the world y of the outer face and z of the
 * top edge of the closed front.
 * @param {AvPart} part
 * @param {number} py
 * @param {number} pz
 */
function avPartXf(part, py, pz) {
  return (x, y, z) => {
    for (const s of part.steps) {
      const qy = py + s.y,
        qz = pz + s.z,
        c = Math.cos(s.a),
        sn = Math.sin(s.a),
        dy = y - qy,
        dz = z - qz;
      y = qy + dy * c - dz * sn;
      z = qz + dy * sn + dz * c;
    }
    return [x, y + part.dy, z + part.dz];
  };
}
/**
 * The motion of a part of a flap front as a function of the progress for open-anim `local`: the part `id` of avMove ('upper' / 'lower' of HF, avHalves);
 * an id the kind has not (a one-piece front) — the whole front. `d.H` and `pz` are of the whole flap (both halves of HF), the fold is in its middle.
 * @param {string} kind cfg.lift
 * @param {AvMoveDims} d
 * @param {number} py world y of the outer face of the front
 * @param {number} pz world z of the top edge of the front
 * @param {string} [id] part of the front ('front', 'upper', 'lower')
 * @returns {(u:number) => (x:number,y:number,z:number) => number[]}
 */
export function avFrontLocal(kind, d, py, pz, id = 'front') {
  return u => {
    const P = avMove(kind, u, d);
    return avPartXf(P.find(p => p.id === id) || P[0], py, pz);
  };
}
/** Minimum gap between the two fronts of HF top, mm (catalogue p. 29: «мин. 1.5 мм»). */
const AV_FOLD_GAP = 1.5;
/**
 * The panels of a flap front by the kind of its lift: HF top (складной) — two fronts on the middle hinges, the upper and the lower, symmetric (catalogue p. 28:
 * KH = FHo × 2 + Fo + Fm + Fu), the gap between them is the gap of the fronts of the program (not less than 1.5 mm, p. 29); any other kind — the one front. The cut list,
 * the 3D (each half moves by its part of avMove) and the elevation take the panels from here (R13: casework, kitchen).
 * @param {string} kind cfg.lift
 * @param {number} z0 bottom of the flap
 * @param {number} z1 top of the flap
 * @param {number} [gap] gap between the fronts of the program, mm
 * @returns {{id:string,z0:number,z1:number}[]} upper first
 */
export function avHalves(kind, z0, z1, gap = 0) {
  const k = AV_KINDS[kind];
  if (!k || k.kin !== 'fold') return [{ id: 'front', z0, z1 }];
  const g = Math.max(AV_FOLD_GAP, +gap || 0),
    zm = (z0 + z1) / 2;
  return [
    { id: 'upper', z0: zm + g / 2, z1 },
    { id: 'lower', z0, z1: zm - g / 2 }
  ];
}
