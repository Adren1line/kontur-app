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
 * The lugs are small parts: they are built as near-only (mb.lod('n'), view3d/scene.js, the size on the screen LOD_PX, ≈4 m for a small part) and not on a phone. The 3D of a lug is a library model
 * (electrical / lug, tools/gen-lugs.js, built in SolidCraft by these tables); the tables here stay for the choice of the size and the specification.
 */
import { libModel, libModelInfo, libModelPut } from '../catalog/index.js';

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
  hex: { красный: '#b83a30', синий: '#27478f', жёлтый: '#d4b020' }[r[9]],
  reach: r[7] - r[5] / 2 // from the centre of the ring to the end of the collar (the wire goes out there)
}));
/**
 * Insulated fork lugs НВИ (PVC collar) and НВИ(н) (nylon collar), the catalogue of КВТ (ТУ 3424-001-59861269-2004,
 * om-ek.ru/_files/etm/TechDesc/f7f186ef8d5537ef239de4c58adda1aa.pdf, read 2026-12-13; knowledge base «Наконечники — KYK и втулочные»): key (the part of the model kyk-fork),
 * type, section range (mm²), the screw (mm), D — the width of the slot, B — the width, L — the length, P — the length of the collar, d1 — the inner Ø of the tube, S — the sheet (mm), the colour.
 * The plate is a circle Ø B round the centre of the slot (the drawing of КВТ); the prongs end by this circle with the corners rounded by ρ = min(S, 0.4 (B − D)/2):
 * the tips are `T` from the centre (T = √((B/2 − ρ)² − (D/2 + ρ)²) + ρ, ≈ B/2); the wire goes out at `reach` = L − T. The same formula is in tools/gen-lugs.js and build_lugs.py.
 */
function forkTip(B, D, S) {
  const R = B / 2,
    h = D / 2,
    rho = Math.min(S, 0.4 * (R - h));
  return Math.round((Math.sqrt((R - rho) ** 2 - (h + rho) ** 2) + rho) * 1000) / 1000;
}
const FORKS = [
  ['nvi-1.5-3', 'НВИ 1.5-3', 0.25, 1.5, 3.5, 3.7, 5.8, 21.0, 10, 1.7, 0.8, 'красный'],
  ['nvi-1.5-4', 'НВИ 1.5-4', 0.25, 1.5, 4, 4.3, 7.2, 21.0, 10, 1.7, 0.8, 'красный'],
  ['nvi-1.5-5', 'НВИ 1.5-5', 0.25, 1.5, 5, 5.3, 8.0, 21.0, 10, 1.7, 0.8, 'красный'],
  ['nvi-2.5-4', 'НВИ 2.5-4', 1.0, 2.5, 4, 4.3, 7.2, 21.0, 10, 2.3, 0.8, 'синий'],
  ['nvi-2.5-5', 'НВИ 2.5-5', 1.0, 2.5, 5, 5.3, 8.0, 21.0, 10, 2.3, 0.8, 'синий'],
  ['nvi-2.5-6', 'НВИ 2.5-6', 1.0, 2.5, 6, 6.4, 10.7, 21.0, 10, 2.3, 0.8, 'синий'],
  ['nvi-6.0-4', 'НВИ 6.0-4', 2.5, 6, 4, 4.3, 8.2, 26.3, 13, 3.4, 1.0, 'жёлтый'],
  ['nvi-6.0-5', 'НВИ 6.0-5', 2.5, 6, 5, 5.3, 9.0, 26.3, 13, 3.4, 1.0, 'жёлтый'],
  ['nvi-6.0-6', 'НВИ 6.0-6', 2.5, 6, 6, 6.4, 9.0, 31.2, 13, 3.4, 1.0, 'жёлтый'],
  ['nvin-10-5', 'НВИ(н) 10-5', 10, 10, 5, 5.3, 10.6, 28.3, 16, 4.6, 1.2, 'красный'],
  ['nvin-10-6', 'НВИ(н) 10-6', 10, 10, 6, 6.4, 10.9, 29.9, 16, 4.6, 1.2, 'красный'],
  ['nvin-16-6', 'НВИ(н) 16-6', 16, 16, 6, 6.4, 11.0, 36.6, 21, 5.6, 1.5, 'синий'],
  ['nvin-16-8', 'НВИ(н) 16-8', 16, 16, 8, 8.4, 13.9, 39.4, 21, 5.6, 1.5, 'синий']
].map(r => ({
  key: r[0],
  type: r[1],
  s0: r[2],
  s1: r[3],
  screw: r[4],
  D: r[5],
  B: r[6],
  L: r[7],
  P: r[8],
  d1: r[9],
  S: r[10],
  col: r[11],
  hex: { красный: '#b83a30', синий: '#27478f', жёлтый: '#d4b020' }[r[11]],
  T: forkTip(r[6], r[5], r[10]), // the tips of the prongs from the centre of the slot
  reach: Math.round((r[7] - forkTip(r[6], r[5], r[10])) * 1000) / 1000 // from the centre of the slot to the end of the collar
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
 * fork lug is for a screw connection; since lg2 it is the НВИ of the catalogue of КВТ with its own sizes, `forkFor`; the choice by the overlap uses the width B of the ring row) when the ring overlaps the ring of the
 * next lug on the same bar by this part of its width B or more. The overlap of two rings of the widths Bi, Bj at the pitch p is
 * (Bi + Bj) / 2 − p. At the pitch 7 mm: B 8 (KYK-501) — 1 mm, 12.5 % → fork (was ring at 20 %); B 9.5 (KYK-502 / 506) — 2.5 mm, 26 % → fork;
 * B 6 (KYK-401) and less do not overlap. The owner (2026-12-06, «можно даже 10 %») lowered the threshold from 20 to 10 %: B 8 pairs (12.5 %) are forks now, only the pairs that overlap by under a tenth stay rings.
 */
const FORK_OVERLAP = 0.1;
/**
 * Thickness step between the plates of the neighbour lugs of a bar (a ring plate is RING_T thick: the next one lies 0.1 mm above). The fork lug НВИ 6.0 has S 1.0 mm (КВТ): two
 * neighbours of that size overlap by 0.1 mm (not visible); the step stays so that the routes of the wires (the depth steps of panel-wiring) do not change (lg2).
 */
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
/**
 * Fork lug for a wire section (mm²) and the diameter of the screw (mm): the first size of the catalogue (КВТ НВИ) whose range reaches the section (the upper limit ≥ it: 1.5, 2.5, 6, 10, 16)
 * and in it the smallest slot D ≥ the screw. null above 16 mm².
 */
function forkFor(mm2, screwD = BUS_SCREW.d) {
  const top = FORKS.find(f => f.s1 >= (mm2 || 0) - 1e-9);
  if (!top) return null;
  const grp = FORKS.filter(f => f.s1 === top.s1);
  return grp.find(f => f.D >= screwD - 1e-9) || grp[grp.length - 1];
}
/** The lug of a terminal: 'ferrule' for the clamp of a device, 'ring' for the screw of a bus bar (t.bus), by the terminal of panelTerms. */
export function lugKindOf(t) {
  return t && t.bus ? 'ring' : 'ferrule';
}
/** Number as the specification writes it: 2,5. */
const lugNum = x => String(x).replace('.', ',');
/** A lug of a wire end: { kind: 'ferrule'|'ring'|'fork', mm2, row } (row — the table row, null for a screw lug above the table). */
export function lugOf(kind, mm2) {
  return { kind, mm2, row: kind === 'ferrule' ? ferruleFor(mm2) : kind === 'fork' ? forkFor(mm2) : ringFor(mm2) };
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
          name: `Наконечник вилочный изолированный ${l.row.s0 === l.row.s1 ? lugNum(l.row.s0) : lugNum(l.row.s0) + '–' + lugNum(l.row.s1)} мм², под винт M${BUS_SCREW.m} (${l.row.type})`,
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
/** Ids of the lug models (library `electrical` / `lug`, tools/gen-lugs.js): the ring and the fork lugs KYK, the ferrules DIN 46228-4. */
const LUG_MODELS = { ring: 'kyk-ring', fork: 'kyk-fork', ferrule: 'din46228-ferrule' };
/** Which of the lug models are loaded: a part of the 3D key of the panel (a loaded model rebuilds the panel). */
export function lugModelsKey() {
  return Object.values(LUG_MODELS)
    .map(id => (libModel(id) ? 1 : 0))
    .join('');
}
/**
 * The model of a lug and its item: { m (decoded model), it (meta.items[code]: the shift o and the part ids) } or null while the file is not loaded
 * (or the size is not in the model). The key is the code of the ring row, the section of the ferrule.
 */
function lugItem(kind, key) {
  const m = libModel(LUG_MODELS[kind]);
  const it = m && libModelInfo(LUG_MODELS[kind]).meta.items[key];
  return it ? { m, it } : null;
}
/**
 * Puts the parts of a lug item into the mesh builder: rot(x, y, z) turns the item frame (the origin of the item at 0) into the panel frame, p — the origin of the lug.
 * The flat part (the first part of a ring / fork lug) is flat-shaded, the round parts are smooth. Every map is a rotation (determinant +1), so no winding is flipped.
 */
function lugPut(mb, g, p, rot) {
  const o = g.it.o;
  g.it.parts.forEach((id, i) => {
    const flat = i === 0 && g.it.parts.length > 1;
    libModelPut(
      mb,
      g.m,
      [id],
      (x, y, z) => {
        const q = rot(x - o[0], y - o[1], z - o[2]);
        return [p[0] + q[0], p[1] + q[1], p[2] + q[2]];
      },
      false,
      undefined,
      flat
    );
  });
}
/**
 * A ferrule in 3D: the tip of the metal sleeve at p = [x, y, z], the wire goes along z in the direction up (+1 / −1). The model of the ferrule (din46228-ferrule, the
 * part of the section) stands there; until its file is loaded a plain stand-in of the size of the row (a cylinder of the sleeve and a cylinder of the collar, no cone).
 * Returns the point where the insulation of the wire begins (the end of the collar).
 */
export function ferrule3D(mb, p, up, row) {
  const g = lugItem('ferrule', String(row.mm2));
  mb.tag(`Наконечник втулочный ${lugNum(row.mm2)} мм²`);
  if (g) lugPut(mb, g, p, (x, y, z) => [x, up * y, up * z]);
  else {
    const zs = p[2] + up * row.l2,
      ze = p[2] + up * row.l1;
    const r1 = row.d1 / 2 + row.s1,
      r2 = row.d2 / 2;
    mb.box(p[0] - r1, p[1] - r1, Math.min(p[2], zs), p[0] + r1, p[1] + r1, Math.max(p[2], zs), '#b9bec4');
    mb.box(p[0] - r2, p[1] - r2, Math.min(zs, ze), p[0] + r2, p[1] + r2, Math.max(zs, ze), row.hex);
  }
  mb.tag('');
  return [p[0], p[1], p[2] + up * row.l1];
}
/**
 * A ring lug in 3D (fork — true: a fork lug НВИ with the slot D open towards the far end, the row of `forkFor`): the centre of the ring (the slot) at p = [x, y, z], the plate
 * lies across y with the face towards −y (on the bar), the tail and the wire go along z in the direction up; horiz — the tail goes along x (±up) instead of z (the lug of a screw
 * of an upright bar whose wire goes out sideways). The model (kyk-ring / kyk-fork, the part of the code of the row) stands there; until its file is loaded a plain stand-in
 * of the size of the row (a plate B wide and RING_T / S thick, a collar across, l / P long). Returns the point where the insulation of the wire begins (the end of the collar).
 */
export function ringLug3D(mb, p, up, row, fork, horiz) {
  const nm = fork ? 'вилочный' : 'кольцевой';
  const g = lugItem(fork ? 'fork' : 'ring', fork ? row.key : row.code);
  const far = fork ? row.T : row.B / 2; // the far end (the tips of the prongs / the ring) from the centre
  mb.tag(`Наконечник ${nm} ${row.type}`);
  if (g) lugPut(mb, g, p, horiz ? (x, y, z) => [up * z, y, -up * x] : (x, y, z) => [up * x, y, up * z]);
  else {
    // the stand-in: a box along the tail from the far end to the end of the collar, B wide across the plate and the collar across
    const t = (fork ? row.S : RING_T) / 2,
      cl = fork ? row.P : row.l, // the length of the collar
      cd = fork ? (row.d1 + row.S) / 0.68 : row.D, // the outer Ø of the collar
      s0 = row.reach - cl; // the collar begins here, from the centre
    const bx = (a0, a1, w, th, col) => {
      // a0…a1 along the tail (from the centre), w across (in the plane of the plate), th across the sheet
      const lo = up * a0,
        hi = up * a1;
      if (horiz)
        mb.box(
          p[0] + Math.min(lo, hi),
          p[1] - th / 2,
          p[2] - w / 2,
          p[0] + Math.max(lo, hi),
          p[1] + th / 2,
          p[2] + w / 2,
          col
        );
      else
        mb.box(
          p[0] - w / 2,
          p[1] - th / 2,
          p[2] + Math.min(lo, hi),
          p[0] + w / 2,
          p[1] + th / 2,
          p[2] + Math.max(lo, hi),
          col
        );
    };
    bx(-far, s0, row.B, t * 2, '#9aa0a6');
    bx(s0, row.reach, cd, cd, row.hex);
  }
  mb.tag('');
  return horiz ? [p[0] + up * row.reach, p[1], p[2]] : [p[0], p[1], p[2] + up * row.reach];
}
