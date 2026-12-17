/**
 * blocks/furniture/aventos
 *
 * Blum AVENTOS lift of an upper (flap) front, chosen by hand: the kind (cfg.lift), the power mechanism (cfg.liftArt) and the lever (cfg.liftArm).
 * One set of functions for the casework (antresol flap), the kitchen (flap of a wall cabinet) and the furniture of sheets (R13): the data of the kinds
 * (КБ «Blum — подъёмные механизмы AVENTOS», catalogue 2024-2025 pp. 10–69), the hint to the choice, the checks, the rows of the specification and the
 * pick of the model of the library (type `lift`, `liftfix`; the 3D: hw-models.js hwPutLift).
 *
 * Numbers are only from the catalogue (the extract of the knowledge base): what it does not give is null / «уточнить». The power factor LF (PF in the files of
 * Blum) is NOT calculated: the catalogue gives it as a diagram of KH and the weight of the front FG, the diagram is not in the extract. The weight of a
 * front FG is taken from the data of the program (kg / m² of the front type), the handle is not counted (the catalogue counts it twice: a remark in the hint).
 * cfg.lift: '' — no choice (the old row of the specification by the height of the front, no model), 'none' — no lift, else a key of AV_KINDS.
 */
import { libModelsOf } from '../catalog/index.js';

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
 * @property {number|null} mechTop z of the top of the power mechanism in the frame of the front (HF: the lever axis is at its front lower corner), null — under the top panel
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
 * The geometry of the kinds — APPROXIMATIONS from the drawings of the catalogue Blum 2024-2025 (the side views measured in proportion to the drawn front thickness and
 * the labelled sizes; «снято с чертежа», ±2–5 mm) and from the models; to be checked by the instructions of mounting (MISSING-av4). Sizes in mm in the frame of the
 * front (AvMoveDims).
 */
const AV_GEO = {
  // HK top p. 52, HK-S p. 61, HKi p. 19: the front turns about its top edge by OW, at the end the top edge is 3 mm out and 16 mm down (p. 52: the near end of the open
  // front at the front top corner of the cabinet); the arm is a knee: the axis in the mechanism near its front (95 mm under the top), the bracket on the front 63 mm
  // under the top edge, 18 mm behind the inner face (p. 52: the knuckle of the arm in the open drawing turned back to the closed front)
  turn: { sh: [3, -16], O: [-12, -95], A: [-18, -63] },
  // HK-XS p. 68 and the photo: the front on CLIP top hinges turns about its top edge by 105°; the telescopic strut stands on the side panel at the front (its lower
  // axis 37 mm behind the front plane — «37» of the drilling drawing — and 160 mm under the top panel: the body of the model 20K1x01, 174 mm, hangs under the top panel),
  // its rod goes up to the bracket of the front (25 mm behind the inner face, 40 mm under the top edge); open, the strut rises forwards to the front (photo HK-XS)
  strut: { O: [-37, -160], A: [-25, -40] },
  // HF top p. 28: the upper front turns about the top edge by OW2 116°; open, the lower front hangs from the fold at 14.5° to the vertical, its lower edge towards the
  // cabinet; the fold axis 31.5 mm under the gap, in the middle of the thickness (so that Y = FH·cos(64°) + 38 = FH·0.44 + 38 of the table, FH — the height of the UPPER
  // front); the lever from the mechanism (25 mm behind the front plane) to the bracket of the lower front (22 mm behind its inner face, ka·FH under its top edge);
  // the axis of the lever on the mechanism — on the bisector of the closed and open positions of the bracket (the lever is rigid), ka from 0.45 down until the
  // mechanism is under the top panel
  fold: { ow: 116, psi: -14.5, fz: 31.5, Ay: -22, Oy: -25, ka: 0.45, mechUp: 87 },
  // HS top p. 40: open, the front lies at 17.1° to the horizontal (turn 72.9°), the corner of its inner face at the top edge 57.6 mm behind the front plane and 137 mm
  // over the top (from 277 / 516 / 707 and 36 / 39 / 99 of the open drawing for FH 350 / 600 / 800); the lever 22S3500 on the bracket Z = 195 (+ FAo + F) under the top
  // edge, the second link 260 under it; the axes on the mechanism — on the bisectors of the closed and open positions (12 and 25 mm behind the front plane)
  upover: { ao: 72.9, C: [-57.6, 137], A1: [-5, -195], A2: [-40, -260], O1y: -12, O2y: -25 },
  // HL top p. 46: a parallelogram of two levers; the radius and the angles from a / b / c of the table (a — out at the end, b — up, c — out at the most); the upper
  // axis on the mechanism 100 mm under the top panel, the second lever 35 mm behind and 45 mm over it
  lift: {
    tab: {
      '22L3200': [112, 272.5, 155.5],
      '22L3500': [140.5, 340, 195],
      '22L3800': [176, 425, 245],
      '22L3900': [214.5, 517, 297.5]
    },
    O: [-26, -100],
    v: [-35, 45]
  }
};
/**
 * HK, HK-S, HKi (and no lift): the turn about the top edge with the shift of p. 52; the arm — a knee (two links O–K–A) whose lengths come from the distances O–A over the
 * travel (the sum a little more than the longest, the difference less than the shortest).
 */
function avKinTurn(d, ow) {
  const g = AV_GEO.turn,
    T = d.T;
  const P = t => avPose('front', ow * AV_RAD * t, [0, 0], [g.sh[0] * t, g.sh[1] * t]);
  const O = [-T + g.O[0], d.zc + g.O[1]],
    A = [-T + g.A[0], g.A[1]];
  let dmin = 1e9,
    dmax = 0;
  for (let i = 0; i <= 40; i++) {
    const r = vLen(vSub(avPoseXf(P(i / 40))(A), O));
    dmin = Math.min(dmin, r);
    dmax = Math.max(dmax, r);
  }
  const sum = dmax + 10,
    dif = Math.min(8, dmin * 0.8),
    l1 = (sum + dif) / 2,
    l2 = (sum - dif) / 2;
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
        avBar('plate', a, avPoseXf(P(t))([-T - 1, g.A[1]]), 20, 37, 10)
      ];
    },
    mechTop: null,
    geo: { O, A, l1, l2, dmin, dmax }
  };
}
/** HK-XS: the turn on the hinges by 105°, the telescopic strut (the cylinder from the axis on the side panel, the rod from the bracket of the front). */
function avKinStrut(d, ow) {
  const g = AV_GEO.strut,
    T = d.T;
  const P = t => avPose('front', ow * AV_RAD * t, [0, 0], [0, 0]);
  const O = [-T + g.O[0], Math.max(d.zu + g.O[1], -d.H + 20)],
    A = [-T + g.A[0], g.A[1]];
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
        avBar('plate', a, avPoseXf(P(t))([-T - 1, g.A[1]]), 18, 29, 10)
      ];
    },
    mechTop: null,
    geo: { O, A, Lc, Lr, dmax }
  };
}
/**
 * HF top: a four-bar — the upper front (the axis of its hinges at the top edge), the lower front on the fold hinges, the lever from the mechanism to the bracket of the lower
 * front. The upper turns by OW2·t, the lower follows the lever (two circles: the lever about its axis, the bracket about the fold).
 */
function avKinFold(d) {
  const g = AV_GEO.fold,
    T = d.T,
    gp = d.g,
    h = (d.H - gp) / 2;
  const pf = [-T / 2, -h - gp / 2 - g.fz],
    thE = g.ow * AV_RAD,
    psE = g.psi * AV_RAD;
  const syn = ka => {
    const Ac = [-T + g.Ay, -h - gp - ka * h];
    const Ao = vAdd(vRot(thE, pf), vRot(psE, vSub(Ac, pf)));
    const O = avBisY(Ac, Ao, -T + g.Oy),
      L = vLen(vSub(Ac, O)),
      r = vLen(vSub(Ac, pf)),
      s = Math.sign(vCross(vSub(pf, O), vSub(Ac, O))) || 1;
    for (let i = 0; i <= 58; i++) if (!avCC(O, L, vRot((thE * i) / 58, pf), r, s)) return null;
    return { Ac, O, L, r, s, ka };
  };
  let S = null;
  for (let ka = g.ka; ka <= 0.9 + 1e-9; ka += 0.05) {
    const q = syn(ka);
    if (!q) continue;
    S = q;
    if (q.O[1] + g.mechUp <= d.zu - 2) break;
  }
  if (!S)
    S = {
      Ac: [-T + g.Ay, -h - gp - g.ka * h],
      O: [-T + g.Oy, d.zu - g.mechUp - 2],
      L: 0,
      r: 0,
      s: 1,
      ka: g.ka,
      open: true
    };
  const a0 = vAng(vSub(S.Ac, pf));
  const at = t => {
    const th = thE * t,
      F = vRot(th, pf),
      A = S.L ? avCC(S.O, S.L, F, S.r, S.s) || vAdd(F, vSub(S.Ac, pf)) : vAdd(F, vSub(S.Ac, pf)),
      ps = S.L ? vAng(vSub(A, F)) - a0 : 0;
    return { th, F, A, ps };
  };
  return {
    parts: t => {
      const q = at(t);
      return [avPose('upper', q.th, [0, 0], [0, 0]), avPose('lower', q.ps, pf, q.F)];
    },
    arms: t => {
      const q = at(t),
        lo = avPose('lower', q.ps, pf, q.F);
      return [avBar('lever', S.O, q.A, 18, 29), avBar('plate', q.A, avPoseXf(lo)([-T - 1, S.Ac[1]]), 24, 29, 12)];
    },
    mechTop: S.O[1] + g.mechUp,
    geo: { pf, O: S.O, A: S.Ac, L: S.L, ka: S.ka, h }
  };
}
/** HS top: a four-bar synthesised by the two positions of the catalogue (closed and p. 40 open); the lever turns its axis linearly with t. */
function avKinUpOver(d) {
  const g = AV_GEO.upover,
    T = d.T,
    ao = g.ao * AV_RAD,
    C = [-T, 0],
    Co = [-T + g.C[0], d.zc + g.C[1]];
  const X = p => vAdd(Co, vRot(ao, vSub(p, C)));
  const A1 = [-T + g.A1[0], g.A1[1]],
    A2 = [-T + g.A2[0], Math.max(g.A2[1], -d.H + 15)];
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
    mechTop: null,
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
  const O1 = [-T + g.O[0], d.zu + g.O[1]],
    A1 = vAdd(O1, [F.R * Math.sin(F.pc), -F.R * Math.cos(F.pc)]),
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
    mechTop: null,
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
  else K = avKinTurn(d, kk.ow);
  if (!k) K = { ...K, arms: () => [] };
  if (AV_KIN_CACHE.size > 400) AV_KIN_CACHE.clear();
  AV_KIN_CACHE.set(key, K);
  return K;
}
/** Motion of the parts of the front of a kind (AV_KINDS[kind].move): the kinematics of its levers. */
const avMv = kind => (t, d) => avKin(kind, d).parts(t);
/** @type {Object<string,AvKind>} */
export const AV_KINDS = {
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
export const AV_ORDER = ['hk', 'hks', 'hkxs', 'hki', 'hf', 'hs', 'hl'];

/** Kind of the choice (AV_KINDS) of a config, or null (no choice or «нет»). */
export function avLiftKind(c) {
  return c && c.lift && AV_KINDS[c.lift] ? AV_KINDS[c.lift] : null;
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
/** Whether v is in the range r = [from, to] (a null end is open, no range is always true). */
const inR = (v, r) => !r || ((r[0] === null || v >= r[0]) && (r[1] === null || v <= r[1]));
/** Text of a range for the hint: «480–1200», «до 600», «уточнить» when the catalogue has none. */
const avRng = r => (r ? (r[0] === null ? 'до ' + r[1] : r[0] + '–' + r[1]) : 'уточнить');
/**
 * The hint to the choice of a lift by the catalogue: the range of the height of the cabinet, the mechanisms whose table fits the height (and the weight),
 * the levers; LF is not calculated (the diagram of the catalogue is not in the data) — only the ranges of the sets.
 * @param {string} kind key of AV_KINDS
 * @param {{KH:number,KB?:number,FG?:number|null}} d height of the cabinet, width of the cabinet, weight of the front (kg) when known
 * @returns {{ok:boolean,lines:string[],mechs:string[],arms:string[]}}
 */
export function avHint(kind, d) {
  const k = AV_KINDS[kind];
  if (!k) return { ok: true, lines: [], mechs: [], arms: [] };
  const lines = [
    `${k.n}: высота корпуса KH ${avRng(k.KH)} мм${k.KB ? ', ширина до ' + k.KB : ''}${k.LT ? ', глубина внутри от ' + k.LT : ''} (${k.src}).`
  ];
  let ok = inR(d.KH, k.KH);
  if (!ok) lines.push(`Ваша высота корпуса ${Math.round(d.KH)} мм вне диапазона вида.`);
  const fg = d.FG;
  if (fg)
    lines.push(
      `Вес фасада по данным программы ≈ ${String(fg).replace('.', ',')} кг (без ручки; в каталоге вес ручки считается дважды).`
    );
  const mechs = k.mechs.filter(m => inR(d.KH, m.kh) && inR(fg || null, m.fg)).map(m => m.art);
  const arms = (k.arms || []).filter(m => inR(d.KH, m.kh) && inR(fg || null, m.fg)).map(m => m.art);
  if (k.mechs.some(m => m.lf))
    lines.push(
      'Подбор по коэффициенту мощности LF (по высоте и весу фасада — диаграмма каталога): расчёт LF не выполняется (диаграммы нет в данных), выберите комплект по диапазонам LF.'
    );
  if (k.fg2 && fg && fg > k.fg2) {
    ok = false;
    lines.push(`Вес фасада больше ${k.fg2} кг (предел для двух механизмов; третий механизм — LF до +50 %).`);
  }
  if (arms.length) lines.push('Рычаги по таблице каталога: ' + arms.join(', ') + '.');
  if (k.mechs.some(m => m.kh))
    lines.push('Механизмы по таблице каталога: ' + (mechs.join(', ') || 'нет подходящих') + '.');
  return { ok, lines: lines.concat(k.notes), mechs, arms };
}
/**
 * The checks of a chosen lift against the catalogue: height and width out of the range of the kind, the mechanism or the lever from another kind or table, the weight,
 * the TIP-ON version without TIP-ON. A mismatch is a warning, not a ban.
 * @param {object} c config (lift, liftArt, liftArm, handle)
 * @param {{KH:number,KB:number,FG?:number|null,where?:string}} d height of the cabinet, width of the front, weight of the front
 * @returns {{lvl:string,text:string}[]}
 */
export function avChecks(c, d) {
  const out = [];
  const k = avLiftKind(c);
  if (!k) return out;
  const w = (d.where ? d.where + ': ' : '') + k.n + ': ';
  const W = (lvl, t) => out.push({ lvl, text: w + t });
  if (!inR(d.KH, k.KH)) W('warn', `высота корпуса ${Math.round(d.KH)} мм вне диапазона каталога (${avRng(k.KH)} мм).`);
  if (k.KB && d.KB > k.KB) W('warn', `ширина ${Math.round(d.KB)} мм больше ${k.KB} мм.`);
  const m = avMech(c);
  if (!c.liftArt) W('info', 'силовой механизм не выбран: в спецификации — вид без артикула, в 3D — без механизма.');
  else if (!m) W('warn', `механизм ${c.liftArt} не из вида «${k.n}».`);
  else {
    if (m.kh && !inR(d.KH, m.kh))
      W('warn', `механизм ${m.art} по таблице каталога для KH ${avRng(m.kh)} мм, у шкафа ${Math.round(d.KH)}.`);
    if (m.fg && d.FG && !inR(d.FG, m.fg))
      W('warn', `механизм ${m.art} по таблице для FG ${avRng(m.fg)} кг, вес фасада ≈ ${d.FG} кг.`);
    if (m.tip && c.handle !== 'push')
      W('warn', `механизм ${m.art} (T) — без пружины, для TIP-ON: у фасада нет TIP-ON (ручки без «без ручек»).`);
  }
  if (k.fg2 && d.FG && d.FG > k.fg2) W('warn', `вес фасада ≈ ${d.FG} кг больше ${k.fg2} кг (два механизма).`);
  if (k.arms) {
    const a = avArm(c);
    if (!c.liftArm) W('info', 'рычаг не выбран.');
    else if (!a) W('warn', `рычаг ${c.liftArm} не из вида «${k.n}».`);
    else {
      if (!inR(d.KH, a.kh)) W('warn', `рычаг ${a.art} для KH ${avRng(a.kh)} мм, у шкафа ${Math.round(d.KH)}.`);
      if (a.fg && d.FG && !inR(d.FG, a.fg))
        W('warn', `рычаг ${a.art} для FG ${avRng(a.fg)} кг, вес фасада ≈ ${d.FG} кг.`);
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
 * The top of the power mechanism of a kind in the frame of the front, or null (under the top panel, hwPutLift by the geometry of the model): HF — the axis of the
 * lever is at the front lower corner of the mechanism, the mechanism goes down with it (avKin).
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
