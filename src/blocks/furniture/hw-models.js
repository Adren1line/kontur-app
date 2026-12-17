/**
 * blocks/furniture/hw-models
 *
 * Blum hardware from the model library (models/src/furniture, tools/gen-blum.js) in the 3D of furniture: hinges with their
 * mounting plates, the TANDEMBOX antaro drawer box, BLUMOTION dampers of the doors, the TIP-ON pusher of the doors, the TIP-ON BLUMOTION sets
 * and the SERVO-DRIVE parts of the drawers (fm3). The model replaces the generated graphics (there is none for hinges: the cup
 * and the plate were only drilled, not drawn); until the file is loaded (libModel → null) the old graphics stays. The choice
 * of a model depends only on the database record (the specification does not wait for the geometry).
 * Frame of a hinge and a plate (one frame, mm): X = 0 is the plane of the side panel (the panel at X ≥ backX, the interior is −X),
 * Y = 0 is the plate centre, Y grows from the door into the carcass, Z up; the door face is at Y = meta.doorY.
 */
import { profileExtrude } from '../../core/profile.js';
import { libModel, libModelDef, libModelPut, libModelReady, libModelsOf } from '../catalog/index.js';

/** libModelPut that marks what it puts as hardware (mesh.hw): the «Рентген» view keeps such meshes solid and in their own colour. */
function hwModelPut(mb, m, ids, map, flip, col, flat) {
  if (mb.hw) mb.hw(true);
  libModelPut(mb, m, ids, map, flip, col, flat);
  if (mb.hw) mb.hw(false);
}
/** Distance from the door edge to the centre of the cup, mm: the same number as the drilling (drilling.js, cup). */
const HW_CUP_EDGE = 22.5;

/** Arts of the hinges the pick is limited to (hwHingeUse), or null: the usual choice. */
let hwHingeOnly = null;
/**
 * Limits the choice of hwHingePick to the hinges with the given articles (any fixing, any series), nearest cup position wins;
 * an empty list or null brings back the usual choice. For the developer and the tests (pictures of a family before it becomes the default).
 * @param {string[]|null} arts articles, e.g. ['73B3580', '71B9690', '71B3780']
 */
export function hwHingeUse(arts) {
  hwHingeOnly = arts && arts.length ? arts.slice() : null;
}
/**
 * The hinge and the plate for a door whose edge overhangs the inner face of the panel by ov mm (negative — inset): records or null.
 * Only the press-in hinges of the series of the default hinge are taken (CLIP 71M…): the other series of the library (CLIP top
 * BLUMOTION 71B / 73B, …) are records of the database, they are chosen by the program only when a full set for the three overlays exists.
 */
export function hwHingePick(ov) {
  const want = HW_CUP_EDGE - ov;
  const def = libModelDef('furniture', 'hinge');
  const hs = libModelsOf('furniture', 'hinge').filter(m =>
    hwHingeOnly
      ? m.meta && m.meta.frame === 'plate' && hwHingeOnly.includes(m.art)
      : m.meta && m.meta.frame === 'plate' && m.meta.fix === 'press' && (!def || m.series === def.series)
  );
  if (!hs.length) return null;
  let best = hs[0];
  for (const h of hs) if (Math.abs(h.meta.cupIn - want) < Math.abs(best.meta.cupIn - want)) best = h;
  const pl = hwPlateOf(best);
  return pl ? { hinge: best, plate: pl, ov, want } : null;
}
/**
 * Mounting plate of a hinge by data: the record of the plate whose article is `meta.plate` of the hinge (tools/gen-blum.js: 173H7100 for the
 * overlay, half overlay and inset hinges of the 110° series — Blum plans all three with the 0 mm plate, the arm crank differs), else the default plate.
 */
function hwPlateOf(h) {
  const a = h && h.meta && h.meta.plate;
  return (a && libModelsOf('furniture', 'plate').find(m => m.art === a)) || libModelDef('furniture', 'plate');
}
/**
 * Spare between the closed hinge with its plate and the false strip (spacer) beside the inner drawers, added to the reach of the hinge inside the carcass, mm.
 * A rule of the owner (2026-12-07, fd9: «посмотри эти расстояния и добавь 5 мм»), not a number of Blum.
 */
export const HW_SPACER_ADD = 5;
/** Spare between the front of an inner drawer and the closed hinge with its plate along the depth, mm. A rule of the owner (2026-12-07, fd9: «зазор до петли где-то 10 мм»). */
export const HW_FRONT_GAP = 10;
/**
 * The height of a drawer box over its runner (fr1, a rule of the owner 2026-12-08: «дно ящика должно быть над направляющей, не внутреннее дно, а наружный корпус»).
 * The runner stands HW_RUN_UP above the bottom of the front (the gap under the drawer); the outer underside of the box (the sides and the bottom from outside)
 * stands on the carriage: HW_RUN_TOP above the bottom of the runner (`meta.top.drw` of the Tandem 563 record, measured on the geometry, test 1164 compares them).
 * So the underside of the box is HW_BOX_UP above the bottom of the front — one number for the 3D (every system: TANDEMBOX model, LEGRABOX / MERIVOBOX / chipboard
 * graphics), the parts (bottom, back) and the drilling of the runners; the box stays HW_BOX_GAP under the top of the front (the front covers the box).
 */
export const HW_RUN_UP = 3;
/** Top of the carriage over the bottom of the runner, mm: `meta.top.drw` of the runner record (gen-blum.js). */
const HW_RUN_TOP = 27;
/** The screws of the runner in the panel over the bottom of the runner, mm: the middle of the rail plate, `meta.holeZ` (a convention: the model has no holes). */
const HW_RUN_HOLE = 23.4;
/** Outer underside of a drawer box over the bottom of its front, mm. */
export const HW_BOX_UP = HW_RUN_UP + HW_RUN_TOP;
/** The least distance from the top of a drawer box to the top of its front, mm (the front covers the box with a margin). */
const HW_BOX_GAP = 3;
/**
 * Height of the screws of the runner in the side panel over the bottom of the front (drilling.js `drRows` and the 3D are the same).
 * @returns {number} mm
 */
export const hwRunHoleZ = () => HW_RUN_UP + HW_RUN_HOLE;
/**
 * Height of a drawer box that the front allows: from the underside of the box (HW_BOX_UP) to HW_BOX_GAP under the top of the front.
 * @param {number} hFront height of the front, mm
 * @returns {number} mm (may be ≤ 0 for a very low front)
 */
const hwBoxRoom = hFront => hFront - HW_BOX_UP - HW_BOX_GAP;
/**
 * The least height of a drawer front that takes the TANDEMBOX antaro box (decision of the owner 2026-12-09: «поднимай»): the inverse of hwBoxFits — HW_BOX_UP +
 * the height of the model + HW_BOX_GAP (the same constants, no new number).
 * @param {number} [nl=450] NL of the box (picks the record; the model has one height)
 * @returns {number|null} mm; null while the library has no TANDEMBOX record
 */
function hwBoxMinFront(nl = 450) {
  const r = hwDrawerPick(nl);
  return r ? HW_BOX_UP + r.meta.height + HW_BOX_GAP : null;
}
/**
 * The check note of a drawer front against the box system: TANDEMBOX — the front lower than hwBoxMinFront gives «Фасад ящика N мм ниже минимума TANDEMBOX
 * (M мм)»; the other systems (LEGRABOX / MERIVOBOX / chipboard) — null here, the caller keeps its own old minimum. One function for casework, cab and kitchen (R13).
 * @param {string} sys system of the drawers (`cfg.drawer`)
 * @param {number} hFront height of the front, mm
 * @param {number} [nl=450]
 * @returns {string|null}
 */
export function hwBoxFrontNote(sys, hFront, nl = 450) {
  const m = sys === 'tandembox' ? hwBoxMinFront(nl) : null;
  if (m === null || hFront >= m - 1e-6) return null;
  const a = Math.round(hFront),
    b = Math.round(m);
  const f = v => (a === b ? String(Math.round(v * 10) / 10).replace('.', ',') : String(Math.round(v)));
  return `Фасад ящика ${f(hFront)} мм ниже минимума TANDEMBOX (${f(m)} мм)`;
}
/**
 * Whether the box of the TANDEMBOX model (its height `meta.height`, there is one height of the model: M) fits under the front.
 * @param {{meta:{height:number}}} rec record of hwDrawerModel
 * @param {number} hFront height of the front, mm
 * @returns {boolean} false: the caller draws the box of the graphics with the reduced height (hwBoxRoom)
 */
export const hwBoxFits = (rec, hFront) => !!rec && rec.meta.height <= hwBoxRoom(hFront) + 1e-6;
/**
 * How far a hinge with its mounting plate reaches into the carcass: `reachIn` from the inner face of the side panel (along X) and `back` behind the inner
 * face of the door (along Y, towards the back of the carcass). The hinge: `meta.env` of its record (tools/gen-blum.js, measured on the vertices of the file), the
 * plate: its height `meta.height` and half of its length `meta.size[1]` about Y = 0 of the frame. The record holds the reach over the whole swing 0…95° (the links of the
 * four-bar go deeper than the closed pose: 30.5 mm against 26 mm of the default hinge), that is the number of the strip and of the drawer fronts.
 * @param {{hinge:object,plate:object}|null} pick the pick of hwHingePick
 * @returns {{reachIn:number, back:number}|null} mm, or null when the record has no `meta.env`
 */
export function hwHingeEnvelope(pick) {
  const h = pick && pick.hinge && pick.hinge.meta,
    pl = pick && pick.plate && pick.plate.meta;
  if (!h || !h.env || typeof h.doorY !== 'number') return null;
  const plIn = pl && pl.height ? pl.height : 0,
    plBack = pl && pl.size ? pl.size[1] / 2 - h.doorY : 0;
  const r1 = v => Math.round(v * 10) / 10;
  return { reachIn: r1(Math.max(h.env.reachIn, plIn)), back: r1(Math.max(h.env.back, plBack)) };
}
/** Whether the hinges are moved off the shelves (hwHingeAvoid): on by default. */
let hwAvoid = true;
/** Switch of the avoidance of shelves by the hinges (hwHingePlace): false brings back the usual places — for the developer and the «before» pictures of the tests. */
export function hwHingeAvoid(on) {
  hwAvoid = on !== false;
}
/**
 * Spare between the plate of a hinge and the edge of a shelf / bottom / rod beside it, mm. A rule of the owner (2026-12-06: «в целом да»),
 * not a number of Blum: the catalogue and technical manual 2024–2025, the CLIP top brochures and the installation guides read for it
 * (publications.blum.com, d2.blum.com; 2026-12-06) give no minimum distance between a hinge / plate and a shelf, bottom or top.
 */
const HW_CLEAR = 10;
/** Size of the mounting plate that sits on the side panel under a hinge: [along Y, along Z], mm (the default plate record, else 173H7100). */
function hwPlateBox() {
  const pl = libModelDef('furniture', 'plate'),
    z = pl && pl.meta && pl.meta.size;
  return z ? [z[1], z[2]] : [41.5, 56.3];
}
/**
 * The places of the hinges along a door of height L for n hinges: the rule of drilling.js (70 / 100 mm from the ends, evenly between), then
 * a hinge whose plate would stand on a shelf, a bottom, a top, a drawer or a rod beside it (the list `blocks` of hwHingeBlocks, mm from the
 * bottom of the door) is moved to the nearest free place: up or down, but not closer to the edge of the door than the usual 70 / 100 mm
 * (the program has no other limit, so an end hinge moves only towards the middle), not closer than the size of a plate to its neighbour.
 * The plate (its height by the record of the plate) keeps HW_CLEAR from the edge of the panel. The shelves of the user stay where they are.
 * @param {number} L height of the door
 * @param {number} n number of hinges
 * @param {{z0:number,z1:number,name:string}[]} [blocks] blocked heights (from the bottom of the door)
 * @returns {{zs:number[], clash:{z:number, block:{z0:number,z1:number,name:string}}[], moved:number}} places (unmoved ones are exactly the usual ones),
 *   hinges that have no free place (they stay on the usual place), and how many were moved
 */
export function hwHingePlace(L, n, blocks) {
  const e0 = L < 400 ? 70 : 100;
  const zs = [];
  for (let i = 0; i < n; i++) zs.push(n === 1 ? L / 2 : e0 + ((L - 2 * e0) * i) / (n - 1));
  const out = { zs, clash: [], moved: 0 };
  if (!hwAvoid || !blocks || !blocks.length) return out;
  const half = hwPlateBox()[1] / 2;
  const reach = half + HW_CLEAR;
  const hit = (z, b) => z - reach + 0.5 < b.z1 && z + reach - 0.5 > b.z0; // overlap of less than 0.5 mm is not a clash (the usual place stays)
  const lo = n === 1 ? 0 : e0,
    hi = n === 1 ? L : L - e0;
  for (let i = 0; i < n; i++) {
    const b0 = blocks.find(b => hit(zs[i], b));
    if (!b0) continue;
    const cand = [];
    for (const b of blocks) cand.push(b.z1 + reach, b.z0 - reach);
    const free = z =>
      z >= lo - 1e-9 &&
      z <= hi + 1e-9 &&
      !blocks.some(b => hit(z, b)) &&
      zs.every((q, k) => k === i || Math.abs(q - z) >= 2 * half);
    const best = cand.filter(free).sort((a, b) => Math.abs(a - zs[i]) - Math.abs(b - zs[i]))[0];
    if (best === undefined) out.clash.push({ z: zs[i], block: b0 });
    else {
      zs[i] = best;
      out.moved++;
    }
  }
  return out;
}
/** The strip of heights a hinge plate takes at height z (mm, as in hwHingePlace): a block for the heights of something that must not stand on it (the TIP-ON of the next door). */
export function hwHingeStripAt(z, name) {
  const half = hwPlateBox()[1] / 2;
  return { z0: z - half, z1: z + half, name: name || 'петля соседней двери' };
}
/** Heights of the hinges along a door of height L for n hinges (hwHingePlace): 70 / 100 mm from the ends, moved off the shelves by `blocks`. */
export function hwHingeZs(L, n, blocks) {
  return hwHingePlace(L, n, blocks).zs;
}
/**
 * The parts that can stand on the place of a hinge plate, as heights from the bottom of the door for hwHingePlace: the horizontal panels
 * (shelves, bottoms, tops, rails: thin in Z, wide in X and Y), the drawer boxes (group «Ящики», within 30 mm of the panel: the runner) and
 * `extra` boxes (rods). They count when they touch the inner face `xi` of the panel on the hinge side `side` ('L' / 'R') and reach the strip
 * of Y the plate occupies behind the inner face of the door `yD`. Boxes are [x0, y0, z0, x1, y1, z1] in one frame with the door; the fronts
 * (group «Фасады», «Доборы», the fronts of the inner drawers: the program puts spacers under the hinges there) are not obstacles.
 * @param {{box:number[],name?:string,grp?:string}[]} parts
 * @param {number[][]} extra boxes of other things (a rod: its flange box)
 * @param {'L'|'R'} side
 * @param {number} xi x of the inner face of the panel with the plates
 * @param {number} yD y of the inner face of the door
 * @param {number} z0 z of the bottom of the door
 * @returns {{z0:number,z1:number,name:string}[]}
 */
export function hwHingeBlocks(parts, extra, side, xi, yD, z0) {
  const [py] = hwPlateBox();
  const ya = yD - 38.2 - py / 2,
    yb = yD - 38.2 + py / 2;
  const out = [];
  const add = (b, name, tol, any) => {
    if (!b || b.length < 6) return;
    const x0 = Math.min(b[0], b[3]),
      x1 = Math.max(b[0], b[3]),
      y0 = Math.min(b[1], b[4]),
      y1 = Math.max(b[1], b[4]),
      zl = Math.min(b[2], b[5]),
      zh = Math.max(b[2], b[5]);
    if (!any && !(zh - zl <= 40 && x1 - x0 >= 100 && y1 - y0 >= 60)) return;
    const touch = side === 'L' ? x0 - xi <= tol && x1 > xi + 20 : xi - x1 <= tol && x0 < xi - 20;
    if (!touch || y1 < ya || y0 > yb) return;
    out.push({ z0: zl - z0, z1: zh - z0, name });
  };
  for (const p of parts || []) {
    if (!p.box || p.grp === 'Фасады' || p.grp === 'Доборы' || /^Фронт/.test(p.name || '')) continue; // inner drawer fronts: the program sets spacers under the hinges (S_.sp)
    if (p.grp === 'Ящики') add(p.box, p.name || 'ящик', 30, true);
    else add(p.box, p.name || 'горизонтальная панель', 3.5, false);
  }
  for (const b of extra || []) add(b, 'штанга', 3.5, true);
  return out;
}
/** Pin [x, y] of the hinge kinematics by id (armA, armB, cupA, cupB), in the frame of the card. */
function kinPin(kin, id) {
  return kin.pins.find(p => p.id === id).p;
}
const kinCache = new WeakMap();
/** Constants of the four-bar of a hinge record (link lengths of the closed pose, the branch of the closed pose); cached per record. */
function kinSetup(kin) {
  let k = kinCache.get(kin);
  if (k) return k;
  const A = kinPin(kin, 'armA'),
    B = kinPin(kin, 'armB'),
    Ca = kinPin(kin, 'cupA'),
    Cb = kinPin(kin, 'cupB');
  k = { A, B, Ca, Cb, la: Math.hypot(A[0] - Ca[0], A[1] - Ca[1]), lb: Math.hypot(B[0] - Cb[0], B[1] - Cb[1]), sg: 1 };
  const t0 = [hwKinT(k, 0, 1), hwKinT(k, 0, -1)];
  const n = t => (t ? Math.hypot(t[0], t[1]) : 1e9);
  k.sg = n(t0[0]) <= n(t0[1]) ? 1 : -1;
  kinCache.set(kin, k);
  return k;
}
/** Translation t of the cup for the cup turned by phi (rad) so that both links keep their lengths; sg picks one of the two solutions; null if there is none. */
function hwKinT(k, phi, sg) {
  const c = Math.cos(phi),
    s = Math.sin(phi);
  const rot = p => [c * p[0] - s * p[1], s * p[0] + c * p[1]];
  const ra = rot(k.Ca),
    rb = rot(k.Cb);
  const P1 = [k.A[0] - ra[0], k.A[1] - ra[1]],
    P2 = [k.B[0] - rb[0], k.B[1] - rb[1]];
  const dx = P2[0] - P1[0],
    dy = P2[1] - P1[1],
    d = Math.hypot(dx, dy);
  if (d > k.la + k.lb || d < Math.abs(k.la - k.lb) || d < 1e-9) return null;
  const a = (k.la * k.la - k.lb * k.lb + d * d) / (2 * d),
    h = Math.sqrt(Math.max(0, k.la * k.la - a * a));
  const ux = dx / d,
    uy = dy / d;
  return [P1[0] + a * ux - sg * h * uy, P1[1] + a * uy + sg * h * ux];
}
/**
 * Pose of a CLIP hinge with the door opened by `ang` rad (the frame of the card: X = 0 the side panel, Y from the door into the carcass):
 * the four-bar of meta.kin — the arm stays, the cup turns by ang about Z and shifts by `t`, each link turns about its arm pin
 * by `th[A|B]` so that its other end stays on the cup pin. The angle is held within [0, meta.angle]. Returns { phi, c, s, t, th }
 * (a point p of the cup goes to R(phi)·p + t) or null if the record has no kinematics.
 */
function hwHingePose(rec, ang) {
  const kin = rec && rec.meta && rec.meta.kin;
  if (!kin) return null;
  const k = kinSetup(kin);
  const phi = Math.max(0, Math.min(ang, ((rec.meta.angle || 110) * Math.PI) / 180));
  const t = hwKinT(k, phi, k.sg);
  if (!t) return null;
  const c = Math.cos(phi),
    s = Math.sin(phi);
  const th = {};
  for (const [n, A, C] of [
    ['A', k.A, k.Ca],
    ['B', k.B, k.Cb]
  ]) {
    const X = c * C[0] - s * C[1] + t[0],
      Y = s * C[0] + c * C[1] + t[1];
    th[n] = Math.atan2(Y - A[1], X - A[0]) - Math.atan2(C[1] - A[1], C[0] - A[0]);
  }
  return { phi, c, s, t, th };
}
/**
 * The motion of a door opened by `ang` rad as the hinge makes it: a function (x, y, z) → [x, y, z] in the frame of the carcass
 * (the same arguments as hwPutHinges: side 'L' / 'R', xi — the inner face of the panel on the hinge side, yD — the inner face of
 * the door). The door follows the cup of the four-bar (it turns and slides inwards as the real hinge lets it), not a pin on its
 * front edge. Without kinematics in the record the pin on the edge of the front face is not known here: returns null.
 */
export function hwDoorMotion(pick, side, xi, yD, ang) {
  const P = hwHingePose(pick.hinge, ang);
  if (!P) return null;
  const L = side === 'L',
    dy = pick.hinge.meta.doorY;
  return (x, y, z) => {
    const fx = L ? xi - x : x - xi,
      fy = yD + dy - y;
    const gx = P.c * fx - P.s * fy + P.t[0],
      gy = P.s * fx + P.c * fy + P.t[1];
    return [L ? xi - gx : xi + gx, yD + dy - gy, z];
  };
}
/**
 * The round pockets of the cups in the back of the door for MB.pockets: centre (x, z), radius cupD / 2, depth cupDepth, in the plane y = yD
 * of the inner face of the door (arguments as in hwPutHinges). Empty until the model of the hinge is loaded: the pocket is shown with
 * the cup that sits in it.
 */
export function hwCupPockets(pick, side, xi, yD, z0, zs) {
  const m = pick.hinge.meta;
  if (!libModel(pick.hinge.id)) return [];
  return zs.map(zz => ({
    x: side === 'L' ? xi + m.cupIn : xi - m.cupIn,
    z: z0 + zz,
    r: m.cupD / 2,
    d: m.cupDepth,
    y: yD
  }));
}
/**
 * Puts the hinges of one door into `mbH` (rides with the door: the cup) and `mbP` (stays on the panel: the plate, the arm, the
 * links, which turn about the pins of the arm when the door is open by `ang` rad).
 * side 'L' / 'R' — the hinge side, xi — x of the inner face of the panel on that side, yD — y of the inner face of the door
 * (the cups go into the door, y grows to the front), z0 — the bottom of the door, zs — heights of the hinges above it.
 * `parts`: 'all' (default) — everything; 'rest' — all but the links (the open animation builds the links apart: they change with the angle);
 * 'links' — only the two links turned for `ang` (into `mbP`).
 * Returns false while a model is not loaded (nothing is drawn: the caller keeps its graphics).
 */
export function hwPutHinges(mbH, mbP, pick, side, xi, yD, z0, zs, ang = 0, parts = 'all', mir = false) {
  const hm = libModel(pick.hinge.id),
    pm = libModel(pick.plate.id);
  if (!hm || !pm) return false;
  const L = side === 'L',
    dy = pick.hinge.meta.doorY,
    bx = pick.plate.meta.backX;
  const flip = !L !== !!mir; // x → −x with y → −y keeps the winding; x → x with y → −y mirrors it
  const kin = pick.hinge.meta.kin;
  const P = kin ? hwHingePose(pick.hinge, ang) : null;
  const at = (fx, fy, fz, z) => [L ? xi - fx : xi + fx, yD - (fy - dy), z + fz];
  /** a link turned about its arm pin by th */
  const turned = (n, z) => {
    const A = kinPin(kin, 'arm' + n),
      c = Math.cos(P.th[n]),
      s = Math.sin(P.th[n]);
    return (fx, fy, fz) =>
      at(A[0] + c * (fx - A[0]) - s * (fy - A[1]), A[1] + s * (fx - A[0]) + c * (fy - A[1]), fz, z);
  };
  for (const zz of zs) {
    const z = z0 + zz;
    if (kin && hm.parts.cup) {
      if (parts !== 'links') {
        hwModelPut(mbH, hm, kin.door, (fx, fy, fz) => at(fx, fy, fz, z), flip);
        hwModelPut(mbP, hm, kin.panel, (fx, fy, fz) => at(fx, fy, fz, z), flip);
      }
      if (parts !== 'rest')
        for (const n of ['A', 'B'])
          hwModelPut(mbP, hm, [kin.links[n]], P ? turned(n, z) : (fx, fy, fz) => at(fx, fy, fz, z), flip);
    } else if (parts !== 'links') hwModelPut(mbH, hm, ['body'], (fx, fy, fz) => at(fx, fy, fz, z), flip);
    if (parts !== 'links')
      hwModelPut(
        mbP,
        pm,
        ['body'],
        (fx, fy, fz) => [L ? xi - (fx - bx) : xi + (fx - bx), yD - (fy - dy), z + fz],
        flip
      );
  }
  return true;
}

/** The TANDEMBOX antaro record of the nearest length NL (the models are 270 … 500), or null. */
function hwDrawerPick(nl) {
  const ds = libModelsOf('furniture', 'drawer');
  if (!ds.length) return null;
  let best = ds[0];
  for (const d of ds) if (Math.abs(d.meta.nl - nl) < Math.abs(best.meta.nl - nl)) best = d;
  return best;
}
/**
 * Puts a drawer box into `mb`: the front end at y0 (the inner face of the drawer front), the box goes to −y, the middle is at xc,
 * the outer width is W (the sides keep their shape, the bottom and the back stretch: meta.sideX), the bottom at z0.
 * Returns false while the model is not loaded.
 */
export function hwPutDrawer(mb, rec, xc, W, y0, z0) {
  const m = libModel(rec.id);
  if (!m) return false;
  const half = rec.meta.width / 2,
    inner = half - rec.meta.sideX[0], // x of the inner edge of a side wall from the middle
    dW = (W - rec.meta.width) / 2;
  const sx = x => {
    const a = Math.abs(x),
      s = x < 0 ? -1 : 1;
    return s * (a <= inner ? (a * (inner + dW)) / inner : a + dW);
  };
  hwModelPut(mb, m, ['body'], (x, y, z) => [xc + sx(x), y0 + y, z0 + z], false);
  return true;
}
/** The runner record that has the moving parts cab / mid / drw (tools/gen-blum.js: Tandem 563), or null. Other runners (760H, the pairs 769R) are one body or a pair: not put. */
function hwRunnerPick() {
  return libModelsOf('furniture', 'runner').find(r => r.meta && r.meta.roles && r.meta.backX) || null;
}
/** The runner record when its file is loaded, otherwise null (the caller draws nothing: there was no runner graphics before). */
export function hwRunnerModel() {
  const r = hwRunnerPick();
  return r && libModel(r.id) ? r : null;
}
/**
 * The runners of a drawer from the model (fh6, Blum Tandem 563, one on each side panel): the rail `cab` stays on the panel, the carriage `drw` goes with the drawer
 * (into `mbD`), the middle rail `mid` goes half the way (into `mbM`, a builder with its own group: the caller gives it dyMid = half of the shift of the drawer,
 * the animation moves the group by the half of the travel). The length of the model (NL 533,4) is brought to nl between 100 and 500 mm of the rail (the front
 * locking device and the rear hook keep their size: a convention). The panels stand at xa (left, inner face) and xb (right); the front end of the rails at y0,
 * the rails go to −y; z0 is the underside of the lowest part.
 * @param {object} mbC builder of the fixed part (the carcass)
 * @param {object} mbM builder of the middle part
 * @param {object} mbD builder of the drawer (front)
 * @param {object} rec record from hwRunnerModel
 * @param {{xa:number,xb:number,y0:number,z0:number,nl:number,dyMid?:number,grps?:object,keep?:object}} o place
 * @returns {boolean} false while the model is not loaded
 */
export function hwPutRunners(mbC, mbM, mbD, rec, o) {
  const m = libModel(rec.id);
  if (!m) return false;
  const W = rec.meta.backX,
    [s1, s2] = rec.meta.stretch,
    dL = o.nl - rec.meta.nlModel;
  const ys = s => (s <= s1 ? s : s >= s2 ? s + dL : s1 + ((s - s1) * (s2 - s1 + dL)) / (s2 - s1));
  const yAt = (fy, dy) => o.y0 - ys(-fy) + (dy || 0);
  for (const sd of ['L', 'R']) {
    const mapX = sd === 'R' ? fx => o.xb - (W - fx) : fx => o.xa + (W - fx);
    const put = (mb, id, dy) => {
      // the moving groups of the animation (open-anim.js): grps = { cab, mid, drw } the group of each part, keep = { C, M, D } the group left on the builders
      if (o.grps) mb.grp(o.grps[id]);
      hwModelPut(mb, m, [id], (fx, fy, fz) => [mapX(fx), yAt(fy, dy), o.z0 + fz], sd === 'L');
    };
    put(mbC, 'cab', 0);
    put(mbM, 'mid', o.dyMid || 0);
    put(mbD, 'drw', 0);
  }
  if (o.grps) {
    mbC.grp(o.keep.C);
    mbM.grp(o.keep.M);
    mbD.grp(o.keep.D);
  }
  return true;
}
/** Key for the 3D cache of the furniture: how many Blum models are loaded (the 3D is rebuilt when a file arrives). */
export function hwReady() {
  let n = 0;
  for (const t of [
    'hinge',
    'plate',
    'drawer',
    'runner',
    'profile',
    'holder',
    'damper',
    'tipon',
    'servo',
    'leg',
    'shelfsup',
    'screw',
    'lift'
  ])
    for (const m of libModelsOf('furniture', t)) if (libModelReady(m.id)) n++;
  return n;
}
/** The drawer record for NL when its file is loaded, otherwise null (the caller keeps the old graphics until then). */
export function hwDrawerModel(nl) {
  const r = hwDrawerPick(nl);
  return r && libModel(r.id) ? r : null;
}

/**
 * The clothes rod from the model (tools/gen-closet.js, ClosetMaid): the tube is the extruded section of the profile model, a flange
 * on each side panel is the holder model (mirrored on the right panel). The rod runs along X from the inner face of the left panel `xa`
 * to the inner face of the right one `xb` (the length is the opening between the panels), its axis is at (y, z). Returns false while a
 * model is not loaded (the caller draws the old rod and holders) — true when the rod is built.
 */
export function hwRodPut(mb, xa, xb, y, z) {
  const pr = libModelDef('furniture', 'profile'),
    hd = libModelDef('furniture', 'holder');
  if (!pr || !hd) return false;
  const hm = libModel(hd.id);
  if (!libModel(pr.id) || !hm || xb - xa < 4 * hd.meta.thickness) return false;
  const t = hd.meta.thickness;
  if (!profileExtrude(mb, pr.id, (s, u, v) => [xa + t + s, y + u, z + v], 0, xb - xa - 2 * t, { tag: 'Штанги' }))
    return false;
  hwModelPut(mb, hm, ['body'], (fx, fy, fz) => [xa + fx, y + fy, z + fz], false);
  hwModelPut(mb, hm, ['body'], (fx, fy, fz) => [xb - fx, y + fy, z + fz], true);
  return true;
}

/**
 * The leg record for a gap height, by data: every record of the type `leg` has `meta.leg.use = [from, to]` (mm of the gap it is used at); the record whose range
 * holds `h` is taken, otherwise the one whose range is the nearest (the leg then stands at the end of its travel), on a tie the default record.
 * @param {number} h height of the gap (plinth), mm
 * @returns {object|null} record of the library or null when the library has no leg
 */
function hwLegPick(h) {
  const def = libModelDef('furniture', 'leg'),
    all = libModelsOf('furniture', 'leg').filter(r => r.meta && r.meta.leg);
  let best = null,
    bd = Infinity;
  for (const r of all) {
    const [a, b] = r.meta.leg.use || [r.meta.leg.min, r.meta.leg.max];
    const d = h < a ? a - h : h > b ? h - b : 0;
    if (d < bd - 1e-9 || (Math.abs(d - bd) < 1e-9 && r === def)) ((best = r), (bd = d));
  }
  return best || def || null;
}
/**
 * Where a gap height stands against the travel of the legs of the library (for the checks of the furniture).
 * @param {number} h height of the gap (plinth, legs of a kitchen), mm
 * @returns {{low: boolean, high: boolean, from: number, to: number}|null} null when there is no leg record
 */
function hwLegRange(h) {
  const r = hwLegPick(h),
    u = r && r.meta.leg.use;
  if (!u) return null;
  return { low: h < u[0] - 1e-9, high: h > u[1] + 1e-9, from: u[0], to: u[1] };
}
/**
 * The remark of the check for the height of the plinth on legs, or '' when it is in the travel.
 * @param {number} h height of the gap, mm
 * @returns {string}
 */
export function hwLegNote(h) {
  const q = hwLegRange(h);
  if (!q || h < 3) return '';
  const f = v => String(Math.round(v * 10) / 10).replace('.', ',');
  if (q.low) return `Цоколь ${f(h)} мм ниже хода ножки (${f(q.from)}–${f(q.to)} мм): нужна низкая ножка.`;
  if (q.high) return `Цоколь ${f(h)} мм выше хода ножки (${f(q.to)} мм): между ножкой и дном остаётся зазор.`;
  return '';
}
/**
 * The adjustable kitchen leg from the model (models/src/furniture/leg, the record «leg»): the sole stands on the clean floor z0, the plate
 * is under the bottom of the carcass z1, the threaded stud is stretched to the height z1 − z0 (the sole stays, the sleeve with the plate rides up
 * or down). The tab of the plate (+x in the model) looks along the angle `ang` (rad) in the frame of `map`. Above the travel `meta.leg.max`
 * the leg stands at `max` (the stud is NOT stretched, the gap to the bottom stays open); below `min` the sleeve rests on the sole (the leg is `min` tall, its top is hidden in the carcass). `map(x, y, z)` puts a point of the leg frame (the axis at x, y; z up) into the mesh.
 * Returns false while the model is not loaded (nothing is drawn instead: there is no stand-in leg).
 * @param {object} mb mesh builder
 * @param {number} x axis of the leg, x
 * @param {number} y axis of the leg, y
 * @param {number} z0 floor under the leg
 * @param {number} z1 underside of the carcass
 * @param {number} ang direction of the tab of the plate, rad
 * @param {Function} [map] (x, y, z) → [x, y, z]; default — identity
 * @param {boolean} [flip] the map mirrors (the winding of the faces is reversed)
 * @returns {boolean} true when the leg is put
 */
function hwLegPut(mb, x, y, z0, z1, ang = 0, map = (a, b, c) => [a, b, c], flip = false) {
  const rec = hwLegPick(z1 - z0),
    L = rec && rec.meta && rec.meta.leg,
    m = rec && L ? libModel(rec.id) : null;
  if (!m || z1 - z0 < 3) return false;
  const [r0, r1] = L.rod,
    dl = Math.min(Math.max(z1 - z0, L.min), L.max) - L.seat, // below `min` the sleeve rests on the sole (the leg is taller than the gap, its top is hidden in the carcass); above `max` the stud is not stretched: the leg stands at `max`, the gap up to the bottom stays open
    k = Math.max(0.5, r1 - r0 + dl) / (r1 - r0),
    ca = Math.cos(ang),
    sa = Math.sin(ang);
  const put = (ids, fz) =>
    hwModelPut(mb, m, ids, (px, py, pz) => map(x + px * ca - py * sa, y + px * sa + py * ca, z0 + fz(pz)), flip);
  put(['sole'], z => z);
  put(['rod'], z => r0 + (z - r0) * k);
  put(['clip'], z => z + dl);
  return true;
}
/**
 * The legs of a rectangular carcass: the corners (inset from the edges) and, when `mid` is set, two more in the middle of the long sides.
 * The tab of each plate looks to the centre of the carcass. Returns the number of legs put (0 while the model is not loaded).
 * @param {object} mb mesh builder
 * @param {number[]} b [x0, y0, x1, y1] outline of the carcass bottom
 * @param {number} z0 floor
 * @param {number} z1 underside of the carcass
 * @param {object} [o] { inset (mm, default 40), mid (two more legs), yb (inset of the legs at y1, default = inset), map, flip }
 * @returns {number}
 */
export function hwLegsPut(mb, b, z0, z1, o = {}) {
  const ins = o.inset == null ? 40 : o.inset,
    ib = o.yb == null ? ins : o.yb;
  const cx = (b[0] + b[2]) / 2,
    cy = (b[1] + b[3]) / 2;
  const pts = [
    [b[0] + ins, b[1] + ins],
    [b[2] - ins, b[1] + ins],
    [b[0] + ins, b[3] - ib],
    [b[2] - ins, b[3] - ib]
  ];
  if (o.mid) pts.push([cx, b[1] + ins], [cx, b[3] - ib]);
  let n = 0;
  for (const [x, y] of pts) if (hwLegPut(mb, x, y, z0, z1, Math.atan2(cy - y, cx - x), o.map, o.flip)) n++;
  return n;
}
/**
 * Conventional graphics of the levelling foot («Регулятор (подпятник)») inside a plinth box. There is no manufacturer's model: the sizes are an
 * ASSUMPTION (not from a catalogue) — a screw M10 with a round plastic foot under the bottom. To replace by a model, change `hwFootPut` only.
 */
const HW_FOOT = {
  tag: 'Подпятник (условная графика)',
  screwR: 5,
  footR: 18,
  footH: 6,
  nutR: 8,
  nutH: 5,
  col: '#2b2f33',
  metal: '#aab0b6'
};
/**
 * One levelling foot (conventional graphics): the round foot on the floor, the screw up to the underside of the bottom, the nut under the bottom.
 * @param {object} mb mesh builder
 * @param {number} x x of the axis
 * @param {number} y y of the axis
 * @param {number} z0 floor
 * @param {number} z1 underside of the carcass bottom
 * @param {Function} [map] (x, y, z) → [x, y, z] (not used for the cylinders: the axis is vertical, only the centre is mapped)
 */
function hwFootPut(mb, x, y, z0, z1, map = (a, b, c) => [a, b, c]) {
  const F = HW_FOOT,
    h = z1 - z0;
  if (h < 3) return;
  const at = z => map(x, y, z);
  mb.tag(F.tag);
  const fh = Math.min(F.footH, h / 2),
    nh = Math.min(F.nutH, h / 3);
  const a = at(z0),
    b = at(z0 + fh),
    c = at(z1 - nh),
    d = at(z1);
  mb.cyl(a[0], a[1], a[2], b[2], F.footR, F.col, 20);
  mb.cyl(b[0], b[1], b[2], c[2], F.screwR, F.metal, 12);
  mb.cyl(c[0], c[1], c[2], d[2], F.nutR, F.metal, 6);
}
/**
 * The levelling feet of a plinth box: 4 per section (as the bill row «Регулятор (подпятник) для цоколя»), in the corners behind the plinth.
 * @param {object} mb mesh builder
 * @param {number[]} b [x0, y0, x1, y1] the bottom outline of the section
 * @param {number} z1 underside of the bottom
 * @param {number} [ins] inset from the outline, mm (assumption)
 * @returns {number} number of feet put
 */
export function hwFeetPut(mb, b, z1, ins = 40) {
  mb.hw(true);
  for (const x of [b[0] + ins, b[2] - ins]) for (const y of [b[1] + ins, b[3] - ins]) hwFootPut(mb, x, y, 0, z1);
  mb.hw(false);
  return 4;
}
/* ---------- fm3: BLUMOTION and TIP-ON of the doors, TIP-ON BLUMOTION and SERVO-DRIVE of the drawers ---------- */
/** Door damper (cfg.dmp): '' — none of its own (as before), the others are BLUMOTION for doors by the catalogue (pages 176–189). */
export const HW_DMP = {
  '': 'нет отдельного (как раньше)',
  a973: 'BLUMOTION 973A на плечо петли (по штуке на петлю)',
  a971: 'BLUMOTION 971A в крестообразном держателе (на боковине, одна на дверь)',
  a970: 'BLUMOTION 970A врезной со стороны петли (только спецификация)'
};
/** Drawer opening (cfg.dopen): '' — by the handle as before (BLUMOTION, with «push» — TIP-ON BLUMOTION). */
export const HW_DOPEN = {
  '': 'по ручкам, как раньше (BLUMOTION; «без ручек» — TIP-ON BLUMOTION)',
  plain: 'обычное (без демпфера)',
  bm: 'BLUMOTION',
  tipbm: 'TIP-ON BLUMOTION',
  servo: 'SERVO-DRIVE (электропривод)'
};
/** TIP-ON of the door (cfg.tip, only with the handle «без ручек»): '' — the pusher is a row of the specification only (as before), 'adapter' — with the adapter and the model. */
export const HW_TIP = {
  '': 'только строка толкателя в спецификации (как раньше)',
  adapter: 'с адаптером в линию (модели Blum 956A1004 + 956A1201)'
};
/**
 * Where the TIP-ON stands (cfg.tipPos): '' / 'side' — on the side panel or the partition opposite to the hinges (the default: the catalogue pages 191–193
 * give no recommendation by the height of a door), 'top' — under the top panel (roof), 'bottom' — on the bottom panel, at the free corner of the door.
 */
export const HW_TIPPOS = {
  '': 'на боковине / перегородке (как раньше)',
  top: 'сверху (под крышей)',
  bottom: 'снизу (на дне)'
};
/** The place of the TIP-ON by a config: 'side' | 'top' | 'bottom'. */
export function hwTipPos(c) {
  return c && (c.tipPos === 'top' || c.tipPos === 'bottom') ? c.tipPos : 'side';
}
/** Catalogue articles of the dampers of the door by cfg.dmp: [damper, holder or null]. */
const HW_DMP_ART = { a973: ['973A0600', null], a971: ['971A0500', null], a970: ['970A1002', '970.5701'] };
/** The drawer opening in force for a config: 'plain' | 'bm' | 'tipbm' | 'servo' (cfg.dopen, else by the handle like before). */
export function hwDrawerOpen(c) {
  const v = c && c.dopen;
  return v === 'plain' || v === 'bm' || v === 'tipbm' || v === 'servo' ? v : c && c.handle === 'push' ? 'tipbm' : 'bm';
}
/** The drawer opening that brings parts of its own (3D and rows): 'tipbm' or 'servo' only when chosen in cfg.dopen, else '' (an old project does not change). */
export function hwDrawerExtra(c) {
  const v = c && c.dopen;
  return v === 'tipbm' || v === 'servo' ? v : '';
}
/** Whether the TIP-ON pusher of the doors is drawn with its adapter (cfg.tip) — only with the handle «без ручек». */
export function hwTipOnOn(c) {
  return !!c && c.handle === 'push' && c.tip === 'adapter';
}
/** Record of the library by type and article (any series), or null. */
function hwRec(type, art) {
  return libModelsOf('furniture', type).find(m => m.art === art) || null;
}
/** The record of the door damper for cfg.dmp ('a973' / 'a971' / 'a970'), or null. */
function hwDmpRec(dmp) {
  const a = HW_DMP_ART[dmp];
  return a ? hwRec('damper', a[0]) : null;
}
/**
 * Puts the BLUMOTION of a door: 'a973' — on the arm of every hinge (the model is exported in the frame of the CLIP hinge, so it sits on the arm
 * without a shift), 'a971' — one cross-shaped holder on the side panel between the hinges, its plunger touches the door. Everything stays on the
 * panel (mbP). Arguments as hwPutHinges. Returns false while a model is not loaded or for the variants without 3D.
 * @param {string} dmp cfg.dmp
 * @param {{hinge:object}} pick the hinge pick (hwHingePick)
 * @param {number[]} zs heights of the hinges above the bottom of the door
 * @param {{z0:number,z1:number}[]} [blocks] heights taken by shelves (from the bottom of the door)
 */
export function hwPutDamper(mbP, dmp, pick, side, xi, yD, z0, zs, blocks) {
  const rec = hwDmpRec(dmp);
  const m = rec && libModel(rec.id);
  if (!m || !pick) return false;
  const L = side === 'L',
    flip = !L;
  if (dmp === 'a973') {
    const dy = pick.hinge.meta.doorY;
    for (const zz of zs)
      hwModelPut(mbP, m, ['body'], (fx, fy, fz) => [L ? xi - fx : xi + fx, yD - (fy - dy), z0 + zz + fz], flip);
    return true;
  }
  if (dmp === 'a971') {
    const bx = rec.meta.backX,
      ty = rec.meta.tipY,
      hz = rec.meta.size[2] / 2 + 10;
    let zz = zs.length > 1 ? (zs[0] + zs[zs.length > 2 ? 1 : 1]) / 2 : zs[0] + 60;
    const hit = z => (blocks || []).some(b => z - hz < b.z1 && z + hz > b.z0);
    for (let k = 0; hit(zz) && k < 12; k++) zz += (k % 2 ? -1 : 1) * 32 * (1 + (k >> 1));
    if (hit(zz)) return false;
    hwModelPut(
      mbP,
      m,
      ['body'],
      (fx, fy, fz) => [L ? xi - (fx - bx) : xi + (fx - bx), yD - (fy - ty), z0 + zz + fz],
      flip
    );
    return true;
  }
  return false;
}
/** Box [x0,y0,z0,x1,y1,z1] of one part of a decoded model (axes of Контур, mm). */
function hwPartBox(m, id) {
  const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
  for (const c of m.parts[id] || [])
    for (let k = 0; k < c.v.length; k += 3)
      for (let a = 0; a < 3; a++) {
        b[a] = Math.min(b[a], c.v[k + a]);
        b[a + 3] = Math.max(b[a + 3], c.v[k + a]);
      }
  return b;
}
/**
 * The box of a lift model by which it is placed and the side it is drawn for: the mechanism part (HK-S) or the parts that are drawn (the model hides some: meta.hide), else the whole model;
 * `native` — the panel the model stands on as exported (the interior is −x for a model at x < 0 — 'R').
 * @param {object} m decoded model
 * @param {object} rec record of the library
 * @param {string[]} ids parts that are drawn
 * @param {string|null} mech id of the mechanism part
 * @returns {{b:number[],native:'L'|'R'}}
 */
function hwLiftBox(m, rec, ids, mech) {
  const hide = (rec.meta && rec.meta.hide) || [];
  let b = m.bbox;
  if (mech) b = hwPartBox(m, mech);
  else if (hide.length) {
    b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
    for (const id of ids) {
      const w = hwPartBox(m, id);
      for (let a = 0; a < 3; a++) ((b[a] = Math.min(b[a], w[a])), (b[a + 3] = Math.max(b[a + 3], w[a + 3])));
    }
  }
  return { b, native: (b[0] + b[3]) / 2 < 0 ? 'R' : 'L' };
}
/**
 * One power mechanism of an AVENTOS lift (type `lift`, models of Blum 3D Warehouse: tools/gen-blum-aventos.js) on a side panel of a cabinet: the unit hangs under the top panel,
 * its plane against the panel, its front end towards the front. Mounting by the catalogue (the offset from the top and from the front) is NOT in the catalogue text (av3: the drilling positions
 * of pp. 28, 40, 46, 52 have no base edge; КБ «Blum — AVENTOS, кинематика рычагов и место механизма (av3)»): by
 * the geometry of the model (the top of the unit at the underside of the top panel, the front end at yFront) — «уточнить». The side the model is drawn for is taken from the sign of its
 * x (the interior is −x for a model at x < 0): on the other panel it is mirrored. A set exported as exploded pieces (parts `mech` / `mech1` and the cap `cap` / `cap1`) is put assembled:
 * the cap is moved so that its box has the same centre as the box of its mechanism (the cap is a shell of the size of the mechanism); the second mechanism of a pair and the brand plate are not drawn.
 * The levers — hwPutLiftArms (parametric bars by the kinematics of aventos.js avKin; the models of the levers are not used: their pivot distances differ from the links of the kinematics, MISSING-av6).
 * av6: `meta.hide` of the model — parts that are not put (the fixed lever of HK top); `meta.stand` — a model exported leaning is stood upright (HK-XS).
 * HF: the mechanism goes down to the axis of its lever (aventos.js avMechTop — zTop given by the caller).
 * @param {object} mb builder of the carcass
 * @param {object} rec record of the library (avRec)
 * @param {'L'|'R'} side panel
 * @param {number} xi x of the inner face of the panel
 * @param {number} yFront y of the front end of the unit (y grows to the front)
 * @param {number} zTop z of the underside of the top panel
 * @returns {boolean} false while the model is not loaded
 */
export function hwPutLift(mb, rec, side, xi, yFront, zTop) {
  const m = rec && libModel(rec.id);
  if (!m) return false;
  const P = m.parts,
    mech = P.mech1 ? 'mech1' : P.mech ? 'mech' : null,
    cap = P.cap1 ? 'cap1' : P.cap ? 'cap' : null;
  // av6: parts the model marks as hidden (meta.hide: the fixed lever of the closed pose of HK top — the kinematics draws the lever) are not put
  const hide = (rec.meta && rec.meta.hide) || [];
  const ids = (mech ? [mech, ...(cap ? [cap] : [])] : Object.keys(P)).filter(id => !hide.includes(id));
  // the place of the unit is by the box of the parts that are drawn (the housing of HK top stands at the front edge, not its hidden lever)
  const { b, native } = hwLiftBox(m, rec, ids, mech);
  const cen = q => [0, 1, 2].map(a => (q[a] + q[a + 3]) / 2);
  // av6: a model exported leaning (HK-XS: meta.stand — the axis of the body by the centres of its two holes, [y, z] of the model): turned about the lower hole so that the axis is vertical,
  // the axis of the holes `front` mm behind the front edge of the panel, the top of the body at the underside of the top panel
  const st = rec.meta && rec.meta.stand;
  let rot = null,
    zMax = 0;
  if (st) {
    const an = Math.PI / 2 - Math.atan2(st.b[1] - st.a[1], st.b[0] - st.a[0]),
      c = Math.cos(an),
      sn = Math.sin(an);
    rot = (y, z) => [
      st.a[0] + (y - st.a[0]) * c - (z - st.a[1]) * sn,
      st.a[1] + (y - st.a[0]) * sn + (z - st.a[1]) * c
    ];
    zMax = -1e9;
    for (const id of ids)
      for (const ch of P[id] || [])
        for (let k = 0; k < ch.v.length; k += 3) zMax = Math.max(zMax, rot(ch.v[k + 1], ch.v[k + 2])[1]);
  }
  // the cap is a shell a little bigger than the mechanism: centred on it, its edge can stick out of the box of the mechanism — then the whole unit is moved inward (down from the top
  // panel, back from the front edge, off the panel) so that the box of the unit (the mechanism and the cap) is what stands against the panel, the top panel and the front edge (av7)
  let capSh = [0, 0, 0],
    ub = b;
  if (cap && !rot) {
    const c0 = cen(b),
      cb = hwPartBox(m, cap),
      c1 = cen(cb);
    capSh = [c0[0] - c1[0], c0[1] - c1[1], c0[2] - c1[2]];
    const cs = [0, 1, 2, 3, 4, 5].map(i => cb[i] + capSh[i % 3]);
    ub = [0, 1, 2, 3, 4, 5].map(i => (i < 3 ? Math.min(b[i], cs[i]) : Math.max(b[i], cs[i])));
  }
  const at = sh => (fx, fy, fz) => {
    const x = fx + sh[0],
      u = native === 'R' ? ub[3] - x : x - ub[0],
      X = side === 'R' ? xi - u : xi + u;
    if (rot) {
      const q = rot(fy, fz);
      return [X, yFront - st.front + (q[0] - st.a[0]), zTop + (q[1] - zMax)];
    }
    return [X, yFront + (fy + sh[1] - ub[4]), zTop + (fz + sh[2] - ub[5])];
  };
  for (const id of ids) hwModelPut(mb, m, [id], at(id === cap ? capSh : [0, 0, 0]), side !== native);
  return true;
}
/**
 * A lever of the model (a part of the record with the centres of its two holes: meta.pivots[id] = { a, b } — [y, z] of the model) in place of a bar of the kinematics: the part is moved
 * rigidly so that the hole `a` stands on the axis A and the hole `b` on the axis B (in the world, x = the plane of the bar is the plane of the model against the panel: as in hwPutLift).
 * @returns {boolean} false: not put (the bar is drawn)
 */
function hwPutLiftLever(mb, m, rec, id, side, xi, A, B) {
  const pv = rec.meta.pivots[id],
    ids = Object.keys(m.parts).filter(q => !(rec.meta.hide || []).includes(q) || q === id),
    mech = m.parts.mech1 ? 'mech1' : m.parts.mech ? 'mech' : null,
    { b, native } = hwLiftBox(
      m,
      rec,
      ids.filter(q => q !== id),
      mech
    ),
    th = Math.atan2(B[2] - A[2], B[1] - A[1]) - Math.atan2(pv.b[1] - pv.a[1], pv.b[0] - pv.a[0]),
    c = Math.cos(th),
    s = Math.sin(th);
  hwModelPut(
    mb,
    m,
    [id],
    (fx, fy, fz) => {
      const u = native === 'R' ? b[3] - fx : fx - b[0],
        dy = fy - pv.a[0],
        dz = fz - pv.a[1];
      return [side === 'R' ? xi - u : xi + u, A[1] + dy * c - dz * s, A[2] + dy * s + dz * c];
    },
    side !== native
  );
  return true;
}
/**
 * The levers of an AVENTOS lift on one side panel (aventos.js avArms, in the frame of the front): parametric bars between the axes with pins on the axes, in the planes
 * next to the mechanism (AvArm.o from the face of the panel). An APPROXIMATION of the kinematics by the drawings of the catalogue (aventos.js AV_GEO): the models of the
 * levers of Blum 3D Warehouse are not put — their axes are not known reliably (MISSING-av3, MISSING-av4). Hardware (mb.hw: the X-ray, the switch «Фурнитура»).
 * @param {object} mb builder (the frame of the item: x across, y outwards from the carcass, z up)
 * @param {import('./aventos.js').AvArm[]} arms
 * @param {'L'|'R'} side panel
 * @param {number} xi x of the inner face of the panel
 * @param {number} py y of the outer face of the closed front (y = 0 of the frame of the front)
 * @param {number} pz z of the top edge of the closed front (z = 0 of the frame of the front)
 * @param {object} [rec] record of the mechanism model: a lever with `meta.pivots` (HK top: the link between the housing and the knee, av6) is put as the model instead of its bar
 */
export function hwPutLiftArms(mb, arms, side, xi, py, pz, rec) {
  const sg = side === 'L' ? 1 : -1;
  mb.hw(true);
  mb.tag('Blum AVENTOS: рычаги (кинематика — приближение)');
  const mm = rec && rec.meta && rec.meta.pivots && libModel(rec.id);
  for (const a of arms) {
    const x = xi + sg * a.o,
      A = [x, py + a.a[0], pz + a.a[1]],
      B = [x, py + a.b[0], pz + a.b[1]];
    if (mm && mm.parts[a.id] && rec.meta.pivots[a.id] && hwPutLiftLever(mb, mm, rec, a.id, side, xi, A, B)) continue;
    const col = a.id === 'plate' ? '#8a8f95' : a.id === 'rod' ? '#c9ccd0' : '#a3a8ae';
    mb.obox(A, B, a.th, a.w, col, undefined, [1, 0, 0]);
    if (a.id !== 'plate' && a.id !== 'rod' && a.id !== 'cyl')
      for (const p of [A, B])
        mb.tube(
          [p[0] - a.th / 2 - 1.5, p[1], p[2]],
          [p[0] + a.th / 2 + 1.5, p[1], p[2]],
          Math.min(5, a.w / 3),
          '#5d6268',
          12
        );
  }
  mb.hw(false);
}
/** Records of the TIP-ON of a door: unit 956A1004 and the inline adapter 956A1201, or null while the library has none. */
function hwTipOnRecs() {
  const u = hwRec('tipon', '956A1004'),
    a = hwRec('plate', '956A1201');
  return u && a ? { u, a } : null;
}
/**
 * Puts a TIP-ON pusher of a door on the side panel opposite to the hinges: the inline adapter 956A1201 and the housing of 956A1004 on the panel (mbP), the
 * plunger (part `plunger`: the sleeve with the tip) in the housing, the catch plate (part `plate`) on the back of the door (mbD rides with the door).
 * Closed: the plunger is pressed in (meta.tipIn) and its tip touches the plate; e = 1 — pushed out by the stroke (meta.stroke, tip at meta.tipY: the door is
 * pushed away). The housing and the adapter stand: the closed door has them behind its inner face, the plate faces the tip.
 * side — the panel ('L' / 'R'), xi — x of its inner face, yD — y of the inner face of the closed door, z — height of the axis.
 * @param {number} [e] extension of the plunger as a share of its travel 0…1 (0 — pressed in, the door is closed; 1 — the whole travel of the model, 38 mm; the push-out path is 17 mm for a door up to 1300 mm: hwTipOnPose)
 * @param {{zi:number,dir:number,x:number}|null} [hz] on a horizontal panel instead of a side one: zi — z of its face the unit stands on, dir −1 under the top
 *   (the interior is below), +1 on the bottom (above), x — x of the axis of the unit (side, xi and z are not used then)
 * @param {string} [parts] 'all' (default), 'rest' (all but the plunger: the open animation builds the plunger apart), 'plunger', 'housing' (body and adapter) or 'plate' (only the one)
 * @returns {boolean} false while a model is not loaded
 */
export function hwPutTipOn(mbP, mbD, side, xi, yD, z, e = 0, parts = 'all', hz = null) {
  const r = hwTipOnRecs(),
    um = r && libModel(r.u.id),
    am = r && libModel(r.a.id);
  if (!um || !am) return false;
  const L = side === 'L',
    flip = !L,
    mt = r.u.meta,
    tipIn = mt.tipIn !== undefined ? mt.tipIn : mt.tipY + (mt.stroke || 0),
    st = tipIn - mt.tipY,
    y0 = yD - 0.5; // the plate is 0.5 mm thick: the tip pressed in touches its face
  // the frame of the model: X = 0 the face of the panel, the interior −X, Y along the plunger, Z across; on a horizontal panel X and Z swap (a turn, not a mirror)
  const P3 = hz
    ? hz.dir < 0
      ? (fx, fz) => [hz.x - fz, hz.zi + fx]
      : (fx, fz) => [hz.x + fz, hz.zi - fx]
    : (fx, fz) => [L ? xi - fx : xi + fx, z + fz];
  const fl = hz ? false : flip;
  const at = (fx, fy, fz) => {
    const q = P3(fx, fz);
    return [q[0], y0 - (fy - tipIn), q[1]];
  };
  const put = (mb, ids, yOf) =>
    hwModelPut(
      mb,
      um,
      ids,
      (fx, fy, fz) => {
        const q = P3(fx, fz);
        return [q[0], yOf(fy), q[1]];
      },
      fl
    );
  if (parts === 'all' || parts === 'rest' || parts === 'housing') {
    hwModelPut(mbP, um, ['body'], at, fl);
    hwModelPut(mbP, am, ['body'], at, fl);
  }
  if (parts === 'all' || parts === 'rest' || parts === 'plate') {
    const py = mt.plateY ? mt.plateY[0] - 34.8 : tipIn - 0.5 - 34.8;
    if (um.parts.plate) put(mbD, ['plate'], fy => yD - (fy - py));
  }
  if ((parts === 'all' || parts === 'plunger') && um.parts.plunger) {
    const k = (1 - Math.max(0, Math.min(1, e))) * st;
    put(mbP, ['plunger'], fy => y0 - (fy - tipIn) - k);
  }
  return true;
}
/**
 * The geometry of the TIP-ON push of a door: the push-out path (mm) and the angle (rad) the door turns by while the plunger pushes it out,
 * for a door whose pusher is `lever` mm from the hinge axis (the edge moves by the path: sin a = path / lever). The path is by the catalogue
 * (p. 192, hinges without a spring): 17 mm for an overlay door up to 1300 mm high, 38 mm higher; never above the travel of the model (meta.stroke).
 * Without a model: zeros. `travel` — the travel of the plunger in the model (38 mm).
 * @param {number} lever distance from the hinge axis to the pusher, mm
 * @param {number} [dh] height of the door, mm (default: tall)
 */
function hwTipOnPush(lever, dh = 2000) {
  const r = hwTipOnRecs(),
    travel = r ? r.u.meta.stroke || 0 : 0,
    st = Math.min(travel, dh > 1300 ? 38 : 17);
  if (!st || !(lever > st)) return { stroke: 0, ang: 0, travel };
  return { stroke: st, ang: Math.asin(Math.min(0.95, st / lever)), travel };
}
/** Share of the opening time the plunger needs to push the door out (the rest of the time the door turns on its hinges). */
const HW_TIP_PUSH_U = 0.18;
/**
 * The pose of a door with a TIP-ON pusher by the eased progress u of the opening 0…1: first (up to HW_TIP_PUSH_U) the plunger comes out by the stroke
 * and pushes the door out by the angle at which its edge at the pusher moves by the stroke, then the door turns on to the full angle `ang` on the hinges;
 * the plunger stays out while the door is open and is pressed in by the door at the end of the closing (the same law backwards).
 * @param {number} lever distance from the hinge axis to the pusher, mm
 * @param {number} ang full opening angle of the door, rad
 * @param {number} [dh] height of the door, mm (the push-out path: hwTipOnPush)
 * @returns {null|function(number):{a:number,e:number}} u → door angle a (rad) and extension e (share of the travel of the model, 0…1: hwPutTipOn) of the plunger; null while the model is not loaded
 */
export function hwTipOnPose(lever, ang, dh = 2000) {
  const P = hwTipOnPush(lever, dh),
    full = P.stroke / P.travel;
  if (!P.stroke) return null;
  const a1 = Math.min(P.ang, ang);
  return u => {
    const k = Math.max(0, Math.min(1, u));
    if (k <= HW_TIP_PUSH_U) return { a: a1 * (k / HW_TIP_PUSH_U), e: (k / HW_TIP_PUSH_U) * full };
    return { a: a1 + (ang - a1) * ((k - HW_TIP_PUSH_U) / (1 - HW_TIP_PUSH_U)), e: full };
  };
}
/** Record of the TIP-ON BLUMOTION set by the nominal length of the drawer (catalogue p. 504: T60L7140 270–320, T60L7540 350–600, T60L7570 450–750). */
export function hwTipBmPick(nl) {
  const a = nl <= 320 ? 'T60L7140' : nl <= 600 ? 'T60L7540' : 'T60L7570';
  return hwRec('tipon', a);
}
/**
 * Puts the TIP-ON BLUMOTION set of one drawer on the side panel `side` ('L' / 'R'), its rear end at y yR (the back wall; y grows to the front), its bottom at z
 * (the frame of the model: X = 0 the panel, the interior −X, Y from the front end to the rear, Z up). Returns false while the model is not loaded.
 */
export function hwPutTipBm(mb, rec, side, xi, yR, z) {
  const m = rec && libModel(rec.id);
  if (!m) return false;
  const L = side === 'L',
    len = rec.meta.size[1];
  hwModelPut(mb, m, ['body'], (fx, fy, fz) => [L ? xi - fx : xi + fx, yR + len - fy, z + fz], !L);
  return true;
}
/**
 * Puts a part of the Z10 family (SERVO-DRIVE) by its article; `xf(X, Y, Z)` places a point of the model. Returns 1 when drawn, 0 while the model is not loaded.
 */
function hwPutZ10(mb, art, xf, flip) {
  const rec = hwRec('servo', art),
    m = rec && libModel(rec.id);
  if (!m) return 0;
  hwModelPut(mb, m, ['body'], xf, flip);
  return 1;
}
/**
 * One SERVO-DRIVE drive of a drawer on the back wall (the frame of the Z10 models: the wall at Y = 14, the interior −Y, X across, Z up): the drive
 * Z10A3000.04 and its holder Z10D01E0.01. xc — middle of the drawer, yW — y of the inner face of the back wall (y grows to the front), zd — height
 * of the drive. The frame turns about Z by 180° (no mirror). Returns the number of parts drawn (0 while models are not loaded).
 */
export function hwPutServoDrive(mb, xc, yW, zd) {
  const turn = (Xc, zb) => (X, Y, Z) => [xc - (X - Xc), yW + (14 - Y), zb + Z];
  return hwPutZ10(mb, 'Z10A3000.04', turn(-43, zd), false) + hwPutZ10(mb, 'Z10D01E0.01', turn(-47.5, zd - 10), false);
}
/**
 * The common parts of SERVO-DRIVE of a section: the carrier profile Z10T1170A on the back wall (from z0, cut to hp) and the power supply
 * Z10NE04UG on its wall holder Z10NG120 at height zp (the holder lies on the wall, its thin side Z is the depth). Arguments as hwPutServoDrive; hp — length of the profile
 * (cut from 1170), dx — shift of the power supply and its holder along the wall (to stand beside the profile).
 */
export function hwPutServoBase(mb, xc, yW, z0, hp, zp, dx = 0) {
  let n = hwPutZ10(mb, 'Z10T1170A', (X, Y, Z) => [xc - (X + 59.5), yW + (14 - Y), z0 + Math.min(Z, hp)], false);
  n += hwPutZ10(mb, 'Z10NG120', (X, Y, Z) => [xc + dx + X, yW + Z, zp + Y], true);
  n += hwPutZ10(mb, 'Z10NE04UG', (X, Y, Z) => [xc + dx + (X - 46), yW + 38 + Z, zp + 40], true);
  return n;
}

/**
 * Specification rows [name, qty] of the door damper (cfg.dmp): 'a973' — one per hinge (`hinges`), 'a971' / 'a970' — one per door. Empty by default
 * (the rows of an old project do not change).
 */
export function hwDoorDamperRows(c, hinges) {
  if (c.dmp === 'a973') return [['Демпфер Blum BLUMOTION 973A0600 на плечо петли', hinges]];
  if (c.dmp === 'a971') return [['Демпфер Blum BLUMOTION 971A0500 в крестообразном держателе 37/32', 1]];
  if (c.dmp === 'a970') return [['Демпфер Blum BLUMOTION 970A1002 врезной (со стороны петли) + держатель 970.5701', 1]];
  return [];
}
/** The adapter row of the TIP-ON pusher: the long unit 956A — inline adapter 956A1201, the short one 956. — 956.1201 (catalogue p. 193). */
export function hwTipOnAdapterRow(long) {
  return long
    ? 'Адаптер Blum TIP-ON 956A1201 (в линию, для длинного толкателя)'
    : 'Адаптер Blum TIP-ON 956.1201 (в линию, для короткого толкателя)';
}
/** The text of the drawer opening in a specification row: as before by the handle, else by cfg.dopen. */
export function hwDrawerLabel(c) {
  if (!c || !c.dopen) return c && c.handle === 'push' ? 'TIP-ON BLUMOTION' : 'BLUMOTION';
  return { plain: 'без демпфера', bm: 'BLUMOTION', tipbm: 'TIP-ON BLUMOTION', servo: 'SERVO-DRIVE' }[hwDrawerOpen(c)];
}
/**
 * Extra specification rows [name, qty] of the drawer opening: TIP-ON BLUMOTION — a set T60L… per drawer by NL (catalogue p. 504); SERVO-DRIVE — drive and
 * holder per drawer, carrier profile per section, and once per product the distribution cable, the connecting node, the power supply (Russia: Z10NE04EF),
 * its wall holder, the cable holder, the synchronisation cable (n − 1) for two or more drives. The numbers of pieces per system are the lines of the
 * catalogue (p. 468), the length of the profile is not chosen by the program.
 * @param {object} c config
 * @param {{NL:number, sec:*}[]} drawers the drawers (outer): nominal length and the section
 */
export function hwDrawerOpenRows(c, drawers) {
  const o = hwDrawerExtra(c),
    out = [];
  if (!drawers.length) return out;
  if (o === 'tipbm') {
    for (const d of drawers) {
      const a =
        d.NL <= 320
          ? 'T60L7140 (NL 270–320, 10–20 кг)'
          : d.NL <= 600
            ? 'T60L7540 (NL 350–600, 15–40 кг)'
            : 'T60L7570 (NL 450–750, 35–70 кг)';
      out.push(['Набор Blum TIP-ON BLUMOTION ' + a, 1]);
    }
  }
  if (o === 'servo') {
    const n = drawers.length,
      secs = new Set(drawers.map(d => d.sec)).size;
    out.push(['Привод Blum SERVO-DRIVE Z10A3000.04', n]);
    out.push(['Держатель привода Blum SERVO-DRIVE Z10D01E0.01', n]);
    out.push(['Несущий профиль Blum SERVO-DRIVE (Z10T…, длина по высоте секции — уточнить)', secs]);
    out.push(['Распределительный кабель Blum SERVO-DRIVE Z10K800AE (8 м)', 1]);
    out.push(['Соединительный узел Blum SERVO-DRIVE Z10V100E.01', 1]);
    out.push(['Блок питания Blum SERVO-DRIVE Z10NE04EF (для РФ), 72 Вт, 230 В', 1]);
    out.push(['Держатель блока питания Blum SERVO-DRIVE Z10NG120 (к стене)', 1]);
    out.push(['Держатель кабеля Blum SERVO-DRIVE Z10K0009', 1]);
    if (n > 1) out.push(['Кабель синхронизации Blum SERVO-DRIVE Z10K008S (80 мм)', n - 1]);
  }
  return out;
}
/** Power of the SERVO-DRIVE power supply of a product, W: from the record of the model (meta.elec.w, Z10NE04UG), 72 W when the library is not loaded. */
export function hwServoWatts() {
  const r = hwRec('servo', 'Z10NE04UG');
  return (r && r.meta && r.meta.elec && r.meta.elec.w) || 72;
}
