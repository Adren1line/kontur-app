/**
 * blocks/electrical/wire-lugs
 *
 * Lugs on the ends of the wires inside the panel (docs/MODELS.md, «Наконечники проводов щита»; owner rule 2026-12-06: a clamp
 * connection — a cylindrical ferrule, a screw connection — a ring lug):
 * - the insulated wire-end ferrule: the metal sleeve (a cylinder) and the insulated collar (a cone and a short cylinder), by the
 *   section of the wire — on a wire that goes into a clamp (the wire windows of the DIN devices);
 * - the insulated ring lug: the flat part is a smooth outline (a ring with a hole A, outer width B, a neck that narrows by a
 *   spline to the crimp tube) extruded to the thickness of the sheet, then the crimp tube (a cylinder) and the collar (a cone
 *   and a cylinder of the diameter D, the length l) — on a wire that is screwed to a bar (the N and PE bus bars on the DIN rail);
 * - the tables of sizes with their sources, the choice of the size, the meshes, and the rows of the specification (a separate
 *   function that is switched off by LUGS.spec).
 * The lugs are small parts: they are built as near-only (mb.lod('n'), view3d/scene.js LOD_NEAR 4200 mm) and not on a phone.
 */
import { extrudeLoops, ringBand } from '../../core/mesh.js';

/** Switches: spec — the lugs are counted in the specification of the panel (on by default). */
const LUGS = { spec: false }; // the rows of the specification wait for the owner's decision (asked 2026-12-06)

/**
 * Insulated wire-end ferrules, DIN 46228-4. Source: Phoenix Contact, «Was Sie über Aderendhülsen wissen sollten»
 * (assets.phoenixcontact.com/file/d5e619d6-78ae-4772-9527-e15ad2c29934/media/original, read 2026-12-06): colour of the collar by the
 * section (the DIN column), the total length l1 and the length of the metal sleeve l2 (the first of the lengths of the row; for
 * 0.5…2.5 mm² 14 / 8 mm — as in the picture of the owner and in Helukabel M91912), d1 — the inner diameter of the sleeve (the
 * source column «d1» read as the sleeve), d2 — the outer diameter of the collar, s1 — the wall of the sleeve (the source gives
 * 0.15 mm up to 2.5 mm², 0.2 mm for 4…6 mm², 0.2 mm for 10…35 mm², 0.3 mm for 50 mm²). All in mm. The shape of the collar
 * (a cone over the first 55 % of its length, then a cylinder) is an assumption for the picture.
 */
const FERRULES = [
  { mm2: 0.5, col: 'белый', hex: '#f0f0ec', l1: 14, l2: 8, d1: 1, d2: 2.6, s1: 0.15 },
  { mm2: 0.75, col: 'серый', hex: '#8f9498', l1: 14, l2: 8, d1: 1.2, d2: 2.8, s1: 0.15 },
  { mm2: 1, col: 'красный', hex: '#d43a2f', l1: 14, l2: 8, d1: 1.4, d2: 3, s1: 0.15 },
  { mm2: 1.5, col: 'чёрный', hex: '#26282b', l1: 14, l2: 8, d1: 1.7, d2: 3.5, s1: 0.15 },
  { mm2: 2.5, col: 'синий', hex: '#2f5fcf', l1: 14, l2: 8, d1: 2.2, d2: 4.2, s1: 0.15 },
  { mm2: 4, col: 'серый', hex: '#8f9498', l1: 17, l2: 10, d1: 2.8, d2: 4.8, s1: 0.2 },
  { mm2: 6, col: 'жёлтый', hex: '#e8c424', l1: 20, l2: 12, d1: 3.5, d2: 6.3, s1: 0.2 },
  { mm2: 10, col: 'красный', hex: '#d43a2f', l1: 22, l2: 12, d1: 4.5, d2: 7.6, s1: 0.2 },
  { mm2: 16, col: 'синий', hex: '#2f5fcf', l1: 24, l2: 12, d1: 5.8, d2: 8.8, s1: 0.2 },
  { mm2: 25, col: 'жёлтый', hex: '#e8c424', l1: 30, l2: 16, d1: 7.3, d2: 11.2, s1: 0.2 },
  { mm2: 35, col: 'красный', hex: '#d43a2f', l1: 30, l2: 16, d1: 8.3, d2: 12.7, s1: 0.2 },
  { mm2: 50, col: 'синий', hex: '#2f5fcf', l1: 36, l2: 20, d1: 10.3, d2: 15, s1: 0.3 }
];
/**
 * Insulated ring lugs KYK — the table of the owner (table KYK, sent by the owner 2026-12-06; file 5-ring-lug-table-KYK.png):
 * code, type, section range (mm²), A — the hole, B — the width of the ring, D — the diameter of the collar, L — the length,
 * l — the length of the collar (mm), the colour. The sheet thickness is not in the table: RING_T is an assumption.
 */
const RINGS = [
  ['590010', 'KYK-301', 0.5, 1.5, 3.2, 5.5, 4.3, 16, 9.9, 'красный'],
  ['590011', 'KYK-351', 0.5, 1.5, 3.7, 6.6, 4.3, 18.7, 9.9, 'красный'],
  ['590012', 'KYK-401', 0.5, 1.5, 4.3, 6, 4.3, 20, 9.9, 'красный'],
  ['590013', 'KYK-501', 0.5, 1.5, 5.3, 8, 4.3, 20.5, 9.9, 'красный'],
  ['590014', 'KYK-601', 0.5, 1.5, 6.4, 11, 4.3, 25.5, 9.9, 'красный'],
  ['590015', 'KYK-801', 0.5, 1.5, 8.4, 12, 4.3, 27, 9.9, 'красный'],
  ['590020', 'KYK-302', 1.5, 2.5, 3.2, 5.5, 4.8, 18, 9.9, 'синий'],
  ['590021', 'KYK-402', 1.5, 2.5, 4.3, 8, 4.8, 20.5, 9.9, 'синий'],
  ['590022', 'KYK-502', 1.5, 2.5, 5.3, 9.5, 4.8, 22, 9.9, 'синий'],
  ['590023', 'KYK-602', 1.5, 2.5, 6.4, 10.5, 4.8, 26, 9.9, 'синий'],
  ['590024', 'KYK-802', 1.5, 2.5, 8.4, 12, 4.8, 27.5, 9.9, 'синий'],
  ['590025', 'KYK-1002', 1.5, 2.5, 10, 14.5, 4.8, 32, 9.9, 'синий'],
  ['590030', 'KYK-406', 2.5, 6, 4.3, 9.5, 6.6, 26.5, 13.5, 'жёлтый'],
  ['590031', 'KYK-506', 2.5, 6, 5.3, 9.5, 6.6, 27, 13.5, 'жёлтый'],
  ['590032', 'KYK-606', 2.5, 6, 6.4, 11, 6.6, 29, 13.5, 'жёлтый'],
  ['590033', 'KYK-806', 2.5, 6, 8.4, 14, 6.6, 34, 13.5, 'жёлтый'],
  ['590034', 'KYK-1006', 2.5, 6, 10.5, 15, 6.6, 35.5, 13.5, 'жёлтый'],
  ['590035', 'KYK-1206', 2.5, 6, 13, 19, 6.6, 38.1, 13.5, 'жёлтый']
].map(r => ({
  code: r[0],
  type: r[1],
  s0: r[2],
  s1: r[3],
  A: r[4],
  B: r[5],
  D: r[6],
  L: r[7],
  l: r[8],
  col: r[9],
  hex: { красный: '#d43a2f', синий: '#2f5fcf', жёлтый: '#e8c424' }[r[9]]
}));
/** Source of the ring-lug table, for the documents. */
const RING_SRC = 'таблица KYK, прислана владельцем 2026-12-06';
/** Thickness of the sheet of a ring lug, mm — not in the table of the owner: an assumption for the picture (tin-plated copper strip). */
const RING_T = 0.8;
/**
 * The screw of the bus bars N / PE on the DIN rail: the screw in the 3D of the panel is a cylinder of the radius 2.4 mm
 * (din-modules.js, `nbus` / `pebus`), i.e. d = 4.8 mm, a thread M5 — the programme has no other data; the lug takes the smallest hole A ≥ d.
 */
const BUS_SCREW = { d: 4.8, m: 5 };

/** Pitch of the screws of a bus bar N / PE, mm (din-modules.js / panel-wiring.js: a screw every 7 mm). */
export const BUS_PITCH = 7;
/**
 * The ring lug is replaced by the fork one (the owner, 2026-12-06: «если они сильно пересекаются, надо использовать его»; the
 * fork lug is for a screw connection and has the same sizes as the ring one, table KYK) when the ring overlaps the ring of the
 * next lug on the same bar by this part of its width B or more. The overlap of two rings of the widths Bi, Bj at the pitch p is
 * (Bi + Bj) / 2 − p. At the pitch 7 mm: B 8 (KYK-501) — 1 mm, 12.5 % → fork (was ring at 20 %); B 9.5 (KYK-502 / 506) — 2.5 mm, 26 % → fork;
 * B 6 (KYK-401) and less do not overlap. The owner (2026-12-06, «можно даже 10 %») lowered the threshold from 20 to 10 %: B 8 pairs (12.5 %) are forks now, only the pairs that overlap by under a tenth stay rings.
 */
const FORK_OVERLAP = 0.1;
/** Thickness step between the plates of the neighbour lugs of a bar (a plate is RING_T thick: the next one lies 0.1 mm above). */
export const BUS_LAYER = RING_T + 0.1;
/** Ferrule for a wire section (mm²): the smallest of the table that is not less than the section (the largest for a bigger one). */
function ferruleFor(mm2) {
  return FERRULES.find(f => f.mm2 >= (mm2 || 0) - 1e-9) || FERRULES[FERRULES.length - 1];
}
/**
 * Ring lug for a wire section (mm²) and the diameter of the screw (mm): the first range of the table that holds the section
 * (0.5–1.5 red, 1.5–2.5 blue, 2.5–6 yellow; a border section takes the thinner lug) and in it the smallest hole A ≥ the screw.
 * null for a section above 6 mm² (the table of the owner ends there) — the lug is then only counted «to be chosen».
 */
function ringFor(mm2, screwD = BUS_SCREW.d) {
  const rg = RINGS.filter(r => (mm2 || 0) > r.s0 - 1e-9 && (mm2 || 0) <= r.s1 + 1e-9);
  if (!rg.length) return null;
  const grp = rg.filter(r => r.s0 === rg[0].s0);
  return grp.find(r => r.A >= screwD - 1e-9) || grp[grp.length - 1];
}
/** The lug of a terminal: 'ferrule' for the clamp of a device, 'ring' for the screw of a bus bar (t.bus), by the terminal of panelTerms. */
export function lugKindOf(t) {
  return t && t.bus ? 'ring' : 'ferrule';
}
/** Number as the specification writes it: 2,5. */
const lugNum = x => String(x).replace('.', ',');
/** A lug of a wire end: { kind: 'ferrule'|'ring'|'fork', mm2, row } (row — the table row, null for a screw lug above the table). */
export function lugOf(kind, mm2) {
  return { kind, mm2, row: kind === 'ferrule' ? ferruleFor(mm2) : ringFor(mm2) };
}
/** Overlap of two ring lugs of the rows a, b on screws p mm apart, as a part of the narrower width B (0 — none). */
function ringOverlap(a, b, p = BUS_PITCH) {
  return Math.max(0, ((a.B + b.B) / 2 - p) / Math.min(a.B, b.B));
}
/**
 * The kinds of the screw lugs along one bar: list — the table rows (null — no lug) of the screws 0, 1, 2… in order; returns 'ring' or

 * 'fork' for each (null where no lug); gaps[i] — the distance of the screw i to the next one, mm (the model of the bar; else BUS_PITCH). A lug is a fork when it overlaps a neighbouring lug (the screw next to it) by FORK_OVERLAP or
 * more; the pair is a fork pair: both lugs of the pair take the fork (so the one that lies under the other overlaps just as much).
 */
export function busLugKinds(list, gaps) {
  return list.map((r, i) => {
    if (!r) return null;
    for (const j of [i - 1, i + 1])
      if (list[j] && ringOverlap(r, list[j], (gaps && gaps[Math.min(i, j)]) || BUS_PITCH) >= FORK_OVERLAP - 1e-9)
        return 'fork';
    return 'ring';
  });
}
/** Plane of the plate of the lug of the screw i along the bar: alternate screws lie one plate step apart, so that neighbours never touch. */
export function busLugLayer(i) {
  return (i % 2) * BUS_LAYER;
}
/**
 * Rows of the specification for the lugs of the panel: put(section, key, init, fn) of the specification, list — [{ kind, mm2, row }].
 * One row per size: «Наконечник втулочный изолированный 2,5 мм²» and «Наконечник кольцевой изолированный 2,5–6 мм², под винт M5 (KYK-506)».
 * Nothing is added when LUGS.spec is false.
 */
export function lugsSpec(put, section, list) {
  if (!LUGS.spec) return;
  for (const l of list) {
    if (l.kind === 'ferrule')
      put(
        section,
        'lug-f' + l.row.mm2,
        { name: `Наконечник втулочный изолированный ${lugNum(l.row.mm2)} мм²`, u: 'шт' },
        r => r.q++
      );
    else if (l.row && l.kind === 'fork')
      put(
        section,
        'lug-v' + l.row.type,
        {
          name: `Наконечник вилочный изолированный ${lugNum(l.row.s0)}–${lugNum(l.row.s1)} мм², под винт M${BUS_SCREW.m}`,
          u: 'шт'
        },
        r => r.q++
      );
    else if (l.row)
      put(
        section,
        'lug-r' + l.row.type,
        {
          name: `Наконечник кольцевой изолированный ${lugNum(l.row.s0)}–${lugNum(l.row.s1)} мм², под винт M${BUS_SCREW.m} (${l.row.type})`,
          u: 'шт'
        },
        r => r.q++
      );
    else
      put(
        section,
        'lug-r' + l.mm2,
        {
          name: `Наконечник кольцевой изолированный ${lugNum(l.mm2)} мм², под винт M${BUS_SCREW.m} (типоразмер уточнить: в таблице KYK сечения до 6 мм²)`,
          u: 'шт'
        },
        r => r.q++
      );
  }
}
/**
 * Contour of the flat part of a ring lug (mm, the centre of the ring at (0, 0), the tail along +x): the far half of the ring is an
 * arc of the radius B/2, the neck narrows to the half-width of the crimp tube by a cubic curve (a spline: it leaves the ring along
 * its tangent and meets the tube parallel to the axis), then the tail goes straight to xe. A closed loop counter-clockwise,
 * star-shaped about the centre.
 */
function ringContour(B, hw, xn, xe, n = 10, na = 28) {
  const R = B / 2,
    phi = (55 * Math.PI) / 180;
  const p0 = [R * Math.cos(phi), R * Math.sin(phi)];
  const t0 = [Math.sin(phi), -Math.cos(phi)]; // the tangent of the ring at p0, towards the tail
  const p1 = [Math.max(xn, p0[0] + 0.6), hw];
  const k = Math.max(0.4, (p1[0] - p0[0]) * 0.45);
  const c1 = [p0[0] + t0[0] * k, p0[1] + t0[1] * k],
    c2 = [p1[0] - k, p1[1]];
  const bez = t => {
    const u = 1 - t;
    return [
      u * u * u * p0[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * p1[0],
      u * u * u * p0[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * p1[1]
    ];
  };
  const up = [[xe, hw]];
  for (let i = 0; i <= n; i++) up.push(bez(1 - i / n)); // from the tube to the ring
  const arc = [];
  for (let i = 1; i < na; i++) {
    const a = phi + ((2 * Math.PI - 2 * phi) * i) / na;
    arc.push([R * Math.cos(a), R * Math.sin(a)]);
  }
  const dn = [];
  for (let i = 0; i <= n; i++) {
    const q = bez(i / n);
    dn.push([q[0], -q[1]]);
  }
  dn.push([xe, -hw]);
  // the first of «up» is the tail end, the bezier ends at p0 (angle φ): the arc continues from φ round the far side to −φ
  return up.concat(arc, dn);
}
/** Removes the repeated points of a closed loop. */
function dedupe(L) {
  const o = [];
  for (const p of L)
    if (!o.length || Math.hypot(p[0] - o[o.length - 1][0], p[1] - o[o.length - 1][1]) > 1e-6) o.push(p);
  while (o.length > 1 && Math.hypot(o[0][0] - o[o.length - 1][0], o[0][1] - o[o.length - 1][1]) <= 1e-6) o.pop();
  return o;
}
/**
 * Contour of the flat part of a fork lug (mm; the screw at (0, 0), the tail along +x, the open end towards −x): the same neck and
 * tail as the ring lug (ringContour: a cubic curve from the tangent of the circle B to the tube), the outer circle of the width B
 * up to the prongs, the prongs end in semicircles, the slot of the width A has parallel edges and a round bottom round the screw.
 * The prong is cut at x = −B/2 · 0.5 (the length of the prong is not in the table of the owner: an assumption for the picture).
 * A closed simple counter-clockwise loop (not star-shaped: the caps are cut by ear clipping).
 */
function forkContour(B, A, hw, xn, xe, n = 10, na = 20) {
  const R = B / 2,
    g = A / 2,
    phi = (55 * Math.PI) / 180;
  const xt = -R * 0.5,
    yo = Math.sqrt(R * R - xt * xt),
    rt = (yo - g) / 2,
    yc = (yo + g) / 2;
  const ring = ringContour(B, hw, xn, xe, n, 2); // only its tail and neck are used: the points up to the circle
  const up = ring.slice(0, n + 2); // the tail end, the curve to p0 (angle φ)
  const dn = ring.slice(ring.length - (n + 2)); // the curve from −φ, the tail end
  const th = Math.atan2(yo, xt);
  const arc = (a0, a1, m) => {
    const o = [];
    for (let i = 1; i <= m; i++) {
      const a = a0 + ((a1 - a0) * i) / m;
      o.push([R * Math.cos(a), R * Math.sin(a)]);
    }
    return o;
  };
  const cap = (cy, t0, t1, m) => {
    const o = [];
    for (let i = 0; i <= m; i++) {
      const t = t0 + ((t1 - t0) * i) / m;
      o.push([xt + rt * Math.cos(t), cy + rt * Math.sin(t)]);
    }
    return o;
  };
  const slot = [];
  for (let i = 0; i <= na; i++) {
    const a = Math.PI / 2 - (Math.PI * i) / na; // the round bottom round the screw: from the top to the bottom, through +x
    slot.push([g * Math.cos(a), g * Math.sin(a)]);
  }
  return [].concat(
    up,
    arc(phi, th, na),
    cap(yc, Math.PI / 2, (3 * Math.PI) / 2, 8), // upper prong end, from the outer edge to the slot
    slot, // (xt, g) → (0, g) is the straight edge, then the round bottom to (0, −g), then back along y = −g
    cap(-yc, Math.PI / 2, (3 * Math.PI) / 2, 8),
    arc(2 * Math.PI - th, 2 * Math.PI - phi, na),
    dn
  );
}
/**
 * The lathe profile of an insulated collar along the axis from s = 0: [[s, radius], …] closed round the wall (the inner wall, the
 * end ring at s = s0, the cone from r0 to r1 over lc, the cylinder to s1, the ring at the open end down to ro): a hollow part with
 * every face looking out of the material.
 */
function collarProfile(s0, s1, r0, r1, lc, ri, ro) {
  return [
    [s1, ro],
    [s1, r1],
    [s0 + lc, r1],
    [s0, r0],
    [s0, ri]
  ];
}
/**
 * A ferrule in 3D: the tip of the metal sleeve at p = [x, y, z], the wire goes along z in the direction up (+1 / −1); the sleeve
 * (a cylinder: the inner wall, the end ring, the outer wall) up to l2 and the insulated collar (a cone over 55 % of its length
 * and a cylinder) up to l1. Returns the point where the insulation of the wire begins (the end of the collar).
 */
export function ferrule3D(mb, p, up, row) {
  const ri = row.d1 / 2,
    ro = ri + row.s1,
    rc = row.d2 / 2,
    lc = (row.l1 - row.l2) * 0.55;
  const u = [0, 0, up];
  mb.tag(`Наконечник втулочный ${lugNum(row.mm2)} мм²`);
  mb.smooth(true);
  // the metal sleeve: inner wall (from the top down), the ring of the tip, the outer wall (up)
  ringBand(
    mb,
    p,
    u,
    [
      [row.l2 - 0.6, ri],
      [0, ri],
      [0, ro],
      [row.l2, ro]
    ],
    '#b9bec4',
    20
  );
  mb.tag(`Наконечник втулочный ${lugNum(row.mm2)} мм² (манжета ${row.col})`);
  // the collar: the outer wall from the sleeve out to the cone and the cylinder, the end ring, the inner wall back
  ringBand(
    mb,
    p,
    u,
    [
      [row.l2 - 0.6, ri + 0.1],
      [row.l2, ro],
      [row.l2 + lc, rc],
      [row.l1, rc],
      [row.l1, ro + 0.2],
      [row.l2, ro + 0.2]
    ],
    row.hex,
    20
  );
  mb.smooth(false);
  mb.tag('');
  return [p[0], p[1], p[2] + up * row.l1];
}
/**
 * A ring lug in 3D (fork — true: a fork lug, the slot of the width A open towards the far end, the other sizes the same as the ring one): the centre of the ring at p = [x, y, z], the plate lies across y with the face towards −y (on the bar), the tail
 * and the wire go along z in the direction up. The flat part is the outline of ringContour extruded by the thickness RING_T
 * (extrudeLoops, the hole A), the crimp tube is a cylinder, the collar — a cone and a cylinder of the diameter D, the length l.
 * horiz — the tail goes along x (±up) instead of z: the lug of a screw of an upright bar whose wire goes out sideways.
 * Returns the point where the insulation of the wire begins (the end of the collar).
 */
export function ringLug3D(mb, p, up, row, fork, horiz) {
  const t = RING_T,
    rb = row.D / 2 - 0.7,
    hw = rb * 0.85;
  const xc = row.L - row.l; // the collar begins at the distance L − l from the far end of the ring
  const c0 = row.B / 2; // the ring centre from the far end
  const xn = xc - c0 + 0.2; // the neck meets the tube here (from the centre of the ring)
  const outline = fork ? dedupe(forkContour(row.B, row.A, hw, xn, xn + 1.2)) : ringContour(row.B, hw, xn, xn + 1.2);
  const hole = [];
  for (let i = 0; i < 24; i++)
    hole.push([(row.A / 2) * Math.cos((i / 24) * Math.PI * 2), (row.A / 2) * Math.sin((i / 24) * Math.PI * 2)]);
  // horiz: the tail goes along the row (x) in the direction up, the width is along z (the lug of a screw of an upright bar, the wire goes out sideways)
  const map = horiz
    ? (s, x, y) => [p[0] + up * x, p[1] + s, p[2] + y]
    : (s, x, y) => [p[0] + y, p[1] + s, p[2] + up * x];
  const nm = fork ? 'вилочный' : 'кольцевой';
  mb.tag(`Наконечник ${nm} ${row.type}: лапка`);
  if (fork) extrudeLoops(mb, map, outline, null, null, -t / 2, t / 2, '#c9ccd0');
  else extrudeLoops(mb, map, outline, hole, [0, 0], -t / 2, t / 2, '#c9ccd0');
  const u = horiz ? [up, 0, 0] : [0, 0, up];
  const z0 = xn - 0.4; // from the centre of the ring
  const base = horiz ? [p[0] + up * z0, p[1], p[2]] : [p[0], p[1], p[2] + up * z0];
  mb.tag(`Наконечник ${nm} ${row.type}: гильза`);
  mb.smooth(true);
  ringBand(
    mb,
    base,
    u,
    [
      [0, rb],
      [row.L - c0 - z0 - 0.5, rb]
    ],
    '#b9bec4',
    18
  );
  mb.tag(`Наконечник ${nm} ${row.type}: манжета ${row.col}`);
  const s0 = xc - c0 - z0,
    s1 = row.L - c0 - z0;
  ringBand(
    mb,
    base,
    u,
    [
      [s0, rb + 0.1],
      [s0 + (s1 - s0) * 0.15, row.D / 2],
      [s1, row.D / 2],
      [s1, rb + 0.3],
      [s0, rb + 0.3]
    ],
    row.hex,
    22
  );
  mb.smooth(false);
  mb.tag('');
  return horiz ? [p[0] + up * (row.L - c0), p[1], p[2]] : [p[0], p[1], p[2] + up * (row.L - c0)];
}
