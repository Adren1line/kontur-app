/**
 * blocks/plumbing/plumb-parts
 *
 * Shaped plumbing parts shared by the fixtures: corrugated hose, angle valve with a braided hose, bottle trap,
 * deck and wall mixers (basin / kitchen), a dual flush button, a thermostat panel with knobs, overhead and hand
 * showers, a wall outlet with holder and hose. Local axes of a fixture: x along the wall, y out of the wall
 * (0 = finished face), z up. Small parts (ribs, knurls, nozzles, aerators) are near-only (mb.lod('n')).
 */
import { TAU } from '../../core/env.js';
import { sanLoft, seRing } from '../../core/loft.js';
import { meshState, ribSweep, roundPath } from '../../core/mesh.js';
import { libModel, libModelInfo, libModelPut, libModelsOf } from '../catalog/index.js';

export const PCHR = '#c9cdd1',
  PDARK = '#1c1d1f',
  PGREY = '#9aa1a9';

/** Solid of revolution about a vertical axis at (cx, cy): prof = [[r, z], ...]. */
export function plathe(mb, prof, cx, cy, col, N = 36) {
  sanLoft(
    mb,
    prof.map(([r, z]) => seRing(cx, cy, Math.max(0.05, r), Math.max(0.05, r), 2, 2, z, N)),
    col,
    false,
    false
  );
}
/**
 * A corrugated body as a pair «smooth from afar (lod 'f') / ribbed near the camera (lod 'n')». On a phone (meshState.lite) meshes() drops every
 * near-only part without `hw` / `det`, so the pair would lose its near half and the hose would vanish close to the camera (ph2): there the one
 * ribbed body is drawn at any distance (ribSweep makes it light on a phone: twice the pitch, a zigzag), without the level of detail.
 * @param {object} mb mesh builder
 * @param {() => void} smooth draws the smooth stand-in
 * @param {() => void} ribs draws the ribbed body
 */
function gofLod(mb, smooth, ribs) {
  if (meshState.lite) return ribs();
  mb.lod('f');
  smooth();
  mb.lod('n');
  ribs();
  mb.lod('');
}
/**
 * Corrugated hose (гофра): a smooth hose from afar, ribs near the camera. pts — a path (rounded here), r — outer radius.
 */
export function gofra(mb, pts, r, col, bend = 40) {
  const P = roundPath(pts, bend).pts;
  gofLod(
    mb,
    () => mb.sweep(P, r * 0.94, col, 16),
    () => ribSweep(mb, P, r, r * 0.12, r * 0.55, col, 16)
  );
}
/** Longest stretch of a corrugated tube whose crests are built (mm); a longer one gets a coarser pitch (the number of the faces stays bounded). */
const GOFTUBE_MAX = 6000;
/**
 * The corrugated tube of the stainless water pipe along a ready path (it is not rounded here: the bends of the pipe are already arcs): from afar a smooth cylinder of the mean
 * radius (the same split as `gofra`: the hose from a distance, the crests near the camera), near — a surface of revolution with the wavy profile (crest radius r, depth, pitch)
 * swept along the path, so the crests follow the bends without breaks (the crests are squeezed on the inner side of a bend by the sweep itself).
 * A stretch longer than GOFTUBE_MAX gets a proportionally coarser pitch.
 */
export function gofraTube(mb, pts, r, depth, pitch, col) {
  let L = 0;
  for (let i = 1; i < pts.length; i++)
    L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]);
  gofLod(
    mb,
    () => mb.sweep(pts, r - depth * 0.45, col, 14),
    () => {
      mb.smooth(true);
      mb.ribbed(true);
      ribSweep(mb, pts, r, depth, pitch * Math.max(1, L / GOFTUBE_MAX), col, 14, 4);
      mb.ribbed(false);
      mb.smooth(false);
    }
  );
}
/** Angle valve on the wall at (x, z) with a braided hose up to (tx, ty, tz). */
export function angleValve(mb, x, z, tx, ty, tz, handle) {
  mb.tag('Угловой вентиль');
  mb.sweep(
    [
      [x, 0, z],
      [x, 3, z]
    ],
    24,
    PCHR,
    32
  );
  mb.tube([x, 3, z], [x, 34, z], 9, PCHR, 20);
  mb.cyl(x, 34, z - 2, z + 22, 9.5, PCHR, 20);
  mb.lod('n');
  mb.tube([x, 34, z], [x + (handle || 1) * 26, 34, z], 4, PCHR, 12);
  mb.rbox(
    x + (handle || 1) * 22 - 7,
    28,
    z - 7,
    x + (handle || 1) * 22 + 7,
    40,
    z + 7,
    3,
    handle > 0 ? '#2f6fd6' : '#d64545',
    2
  );
  mb.lod('');
  mb.tag('Гибкая подводка (оплётка)');
  const P = roundPath(
    [
      [x, 34, z + 22],
      [x, 34, z + 70],
      [tx, ty, tz - 60],
      [tx, ty, tz]
    ],
    40
  ).pts;
  mb.sweep(P, 5.2, '#b9bdc1', 12);
  mb.lod('n');
  mb.cyl(x, 34, z + 22, z + 40, 7, PCHR, 16);
  mb.lod('');
}
/** Colour of the first chunk of a part of a library model as '#rrggbb' (for the tubes that fill the gaps between the pieces). */
export function partHex(M, id) {
  const c = ((M.parts[id] || [])[0] || {}).col || [0.7, 0.7, 0.7];
  return (
    '#' +
    c
      .map(v =>
        Math.round(Math.max(0, Math.min(1, v)) * 255)
          .toString(16)
          .padStart(2, '0')
      )
      .join('')
  );
}
/** The id of the library siphon of a basin by the mounting: 'open' (visible, Grohe) or 'closed' (inside a vanity, McAlpine); null when the database has none. */
export function basinSiphonId(mount) {
  const r = libModelsOf('plumbing', 'wsif').find(m => m.meta && m.meta.mount === mount);
  return r ? r.id : null;
}
/**
 * The siphon of a basin from the model of the manufacturer (type wsif: Grohe for the open mounting, McAlpine inside a vanity): the model is put with its drain axis at (x, y) and the
 * seat at zTop (the underside of the basin drain); the outlet goes into the wall (y = 0, the finished face) at the height zOut. The real tubes telescope, so the model is cut into three
 * pieces (`top`, `body`, `arm`): the upper piece goes to zTop, the arm to the wall, and the gaps are filled with a tube of the radius of the model. Until the model is loaded nothing is drawn.
 */
export function bottleTrap(mb, x, y, zTop, zOut, mount = 'open') {
  const id = basinSiphonId(mount),
    M = id && libModel(id);
  if (!M) return;
  const m = libModelInfo(id).meta;
  const zb = zOut - m.zOut; // the seat of the body: its outlet axis is at zOut
  const dyArm = 0 - (y + m.yEnd); // the end of the outlet comes to the wall face
  const at = (dx, dy, z) => (px, py, pz) => [x + dx + px, y + dy + py, z + pz];
  libModelPut(mb, M, ['body'], at(0, 0, zb));
  libModelPut(mb, M, ['top'], at(0, 0, zTop));
  libModelPut(mb, M, ['arm'], at(0, dyArm, zb));
  mb.tag('Труба сифона');
  const col = partHex(M, 'body');
  if (zTop - zb > 0) mb.tube([x, y, zb + m.cutZ - 0.5], [x, y, zTop + m.cutZ + 0.5], m.rv, col, 20);
  if (dyArm < 0) mb.tube([x, y + m.cutY + dyArm - 0.5, zOut], [x, y + m.cutY + 0.5, zOut], m.rh, col, 20);
  mb.tag('');
}
/** Deck mixer for a basin: round body on the deck at (x, y, z) with a short spout forward and a lever; H — height of the body (default 160). */
export function deckMixer(mb, x, y, z, col = PCHR, H) {
  mb.tag('Смеситель');
  const h = H || 160,
    reach = 115;
  plathe(
    mb,
    [
      [0.1, z],
      [26, z],
      [26, z + 3],
      [23, z + 7],
      [22, h * 0.75 + z],
      [22, z + h - 12],
      [20, z + h - 4],
      [14, z + h]
    ],
    x,
    y,
    col,
    40
  );
  mb.tag('Излив');
  mb.sweep(
    roundPath(
      [
        [x, y, z + h - 35],
        [x, y + reach - 18, z + h - 35],
        [x, y + reach, z + h - 50]
      ],
      18
    ).pts,
    10,
    col,
    20
  );
  mb.lod('n');
  mb.tag('Аэратор');
  mb.cyl(x, y + reach, z + h - 57, z + h - 50, 10, PCHR, 20);
  mb.cyl(x, y + reach, z + h - 58, z + h - 57, 7.5, PDARK, 20);
  mb.lod('');
  mb.tag('Рычаг');
  mb.cyl(x, y, z + h, z + h + 10, 14, col, 28);
  mb.rbox(x - 7, y - 85, z + h + 4, x + 7, y + 4, z + h + 13, 4, col, 3);
}
/** Wall mixer for a basin: round plate, lever on top, spout. */
export function wallMixer(mb, x, z, col = PCHR) {
  mb.tag('Смеситель настенный');
  mb.sweep(
    [
      [x, 0, z],
      [x, 8, z]
    ],
    34,
    col,
    40
  );
  mb.sweep(
    [
      [x, 8, z],
      [x, 11, z]
    ],
    31,
    col,
    40
  );
  mb.tag('Излив');
  mb.rbox(x - 12, 10, z - 9, x + 12, 190, z + 9, 6, col, 3);
  mb.lod('n');
  mb.box(x - 8, 178, z - 9.6, x + 8, 186, z - 9, PDARK);
  mb.lod('');
  mb.tag('Рычаг');
  mb.sweep(
    [
      [x, 0, z + 70],
      [x, 10, z + 70]
    ],
    22,
    col,
    32
  );
  mb.tube([x, 10, z + 70], [x, 26, z + 70], 10, col, 20);
  mb.rbox(x - 6, 22, z + 66, x + 6, 100, z + 76, 4, col, 3);
}
/** Dual flush button on a tank lid at (x, y, z): a ring with two keys (small and large). */
export function dualButton(mb, x, y, z, col = PCHR) {
  mb.tag('Кнопка смыва (двойная)');
  plathe(
    mb,
    [
      [0.1, z - 1],
      [27, z - 1],
      [27, z + 2],
      [25.5, z + 3.5],
      [24, z + 3.5]
    ],
    x,
    y,
    col,
    40
  );
  mb.rbox(x - 22, y - 21, z + 1, x - 4, y + 21, z + 5, 4, col, 3);
  mb.rbox(x - 2, y - 21, z + 1, x + 22, y + 21, z + 6, 4, col, 3);
  mb.lod('n');
  mb.box(x - 3.6, y - 20, z + 1.5, x - 2.4, y + 20, z + 4, PDARK);
  mb.lod('');
}
/** Concealed shower control on the wall face at height z: thermostat (two knobs) or a single lever. */
export function showerPanel(mb, z, thermo, col = PCHR) {
  mb.tag(thermo ? 'Панель термостата' : 'Панель смесителя');
  mb.rbox(-80, 0, z - 150, 80, 8, z + 150, 10, col, 4);
  if (thermo) {
    for (const [zz, temp] of [
      [z + 70, true],
      [z - 70, false]
    ]) {
      mb.tag(temp ? 'Ручка температуры' : 'Переключатель потоков');
      mb.sweep(
        [
          [0, 8, zz],
          [0, 14, zz]
        ],
        34,
        col,
        40
      );
      mb.sweep(
        [
          [0, 14, zz],
          [0, 46, zz]
        ],
        28,
        col,
        40
      );
      mb.sweep(
        [
          [0, 46, zz],
          [0, 50, zz]
        ],
        25,
        col,
        40
      );
      mb.lod('n');
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * TAU;
        mb.box(
          Math.cos(a) * 28 - 1,
          18,
          zz + Math.sin(a) * 28 - 1,
          Math.cos(a) * 28 + 1,
          42,
          zz + Math.sin(a) * 28 + 1,
          '#b3b8bd'
        );
      }
      if (temp) mb.box(-2, 50, zz + 14, 2, 51, zz + 22, '#c0392b');
      else mb.box(-10, 50, zz - 2, 10, 51, zz + 2, PDARK);
      mb.lod('');
    }
  } else {
    mb.tag('Рычаг');
    mb.sweep(
      [
        [0, 8, z],
        [0, 20, z]
      ],
      30,
      col,
      40
    );
    mb.tube([0, 20, z], [0, 40, z], 12, col, 20);
    mb.rbox(-7, 36, z - 6, 7, 50, z + 110, 4, col, 3);
  }
}
/** Overhead shower head: a thin disc / square plate with a rounded edge and nozzles. */
export function rainHead(mb, cx, cy, zTop, D, square, col = PCHR) {
  mb.tag('Верхний душ');
  const r = D / 2;
  if (square) mb.rbox(cx - r, cy - r, zTop - 9, cx + r, cy + r, zTop, 4, col, 3);
  else
    plathe(
      mb,
      [
        [0.1, zTop],
        [r - 4, zTop],
        [r, zTop - 4],
        [r - 1, zTop - 8],
        [r - 4, zTop - 9],
        [0.1, zTop - 9]
      ],
      cx,
      cy,
      col,
      64
    );
  mb.lod('n');
  mb.tag('Форсунки');
  for (let ring = 1; ring * 18 < r - 10; ring++) {
    const rr = ring * 18,
      n = Math.round((TAU * rr) / 18);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU,
        px = cx + Math.cos(a) * rr,
        py = cy + Math.sin(a) * rr;
      mb.box(px - 1.4, py - 1.4, zTop - 9.6, px + 1.4, py + 1.4, zTop - 9, '#3a3d41');
    }
  }
  mb.lod('');
}
/** Wall outlet (elbow), a holder and a hand shower hanging on it, with a hose loop. */
export function handShowerSet(mb, x, zOut, zHold, col = PCHR) {
  mb.tag('Шланговое подключение');
  mb.sweep(
    [
      [x, 0, zOut],
      [x, 6, zOut]
    ],
    26,
    col,
    32
  );
  mb.sweep(
    roundPath(
      [
        [x, 6, zOut],
        [x, 30, zOut],
        [x, 30, zOut - 30]
      ],
      14
    ).pts,
    9,
    col,
    20
  );
  mb.tag('Держатель');
  mb.sweep(
    [
      [x + 110, 0, zHold],
      [x + 110, 6, zHold]
    ],
    24,
    col,
    32
  );
  mb.rbox(x + 102, 6, zHold - 14, x + 118, 46, zHold + 14, 5, col, 3);
  mb.tag('Ручной душ');
  const hx = x + 110,
    hy = 50,
    zc = zHold + 95;
  mb.tube([hx, hy, zHold - 110], [hx, hy, zHold + 45], 12, col, 24);
  mb.sweep(
    roundPath(
      [
        [hx, hy, zHold + 45],
        [hx, hy, zc - 30],
        [hx, hy - 2, zc]
      ],
      20
    ).pts,
    10,
    col,
    20
  );
  // the head faces into the room
  mb.sweep(
    [
      [hx, hy - 8, zc],
      [hx, hy + 6, zc]
    ],
    42,
    col,
    48
  );
  mb.sweep(
    [
      [hx, hy + 6, zc],
      [hx, hy + 9, zc]
    ],
    39,
    col,
    48
  );
  mb.lod('n');
  for (let ring = 1; ring <= 2; ring++)
    for (let i = 0; i < ring * 9; i++) {
      const a = (i / (ring * 9)) * TAU,
        rr = ring * 12;
      mb.box(
        hx + Math.cos(a) * rr - 1.3,
        hy + 9,
        zc + Math.sin(a) * rr - 1.3,
        hx + Math.cos(a) * rr + 1.3,
        hy + 9.6,
        zc + Math.sin(a) * rr + 1.3,
        '#3a3d41'
      );
    }
  mb.lod('');
  mb.tag('Шланг');
  mb.sweep(
    roundPath(
      [
        [x, 30, zOut - 30],
        [x, 40, zOut - 420],
        [x + 60, 50, zOut - 520],
        [hx, hy, zHold - 300],
        [hx, hy, zHold - 110]
      ],
      90
    ).pts,
    7,
    '#b9bdc1',
    14
  );
}

/**
 * A flexible hose drooping between two points (a cubic curve with slack below the chord): the same soft sagging line as the flexible
 * mixer connections. A, B — [x, y, z] ends, o: { r (outer radius), col, slack (mm of droop), y (the y of a sample: (x, z) => y, keeps the hose off the body),
 * nut (radius of the union nuts at both ends, 0 — none), dirA / dirB (unit directions of the hose at the ends, [x, y, z]) }. Returns the sampled points.
 */
function sagHose(mb, A, B, o = {}) {
  const sl = o.slack == null ? 50 : o.slack;
  const dA = o.dirA || [0, 0, -1],
    dB = o.dirB || [0, 0, -1];
  const L = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]);
  const k = Math.max(30, L * 0.35);
  const P1 = [A[0] + dA[0] * k, A[1] + dA[1] * k, A[2] + dA[2] * k - sl * 0.5],
    P2 = [B[0] + dB[0] * k, B[1] + dB[1] * k, B[2] + dB[2] * k - sl];
  const pts = [];
  const N = 22;
  for (let i = 0; i <= N; i++) {
    const t = i / N,
      u = 1 - t;
    const q = [0, 1, 2].map(j => u * u * u * A[j] + 3 * u * u * t * P1[j] + 3 * u * t * t * P2[j] + t * t * t * B[j]);
    if (o.y) q[1] = o.y(q[0], q[2]);
    pts.push(q);
  }
  pts[0] = A.slice();
  pts[N] = B.slice();
  mb.smooth(true);
  mb.sweep(pts, o.r || 6, o.col || '#2b2d30', 12);
  mb.smooth(false);
  if (o.nut) {
    const nutAt = (p, q) => {
      const l = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) || 1;
      const e = [p[0] + ((q[0] - p[0]) / l) * 14, p[1] + ((q[1] - p[1]) / l) * 14, p[2] + ((q[2] - p[2]) / l) * 14];
      mb.tube(p, e, o.nut, PCHR, 6);
    };
    nutAt(pts[0], pts[1]);
    nutAt(pts[N], pts[N - 1]);
  }
  return pts;
}
/** The plastic U-hook that holds the end of a drain hose on a trap or a standpipe: an inverted U over the pipe at (x, y), the arc springs at z (legs 40 mm apart, 36 mm long). */
export function uHook(mb, x, y, z, col = '#e4e7ea', alongY = false) {
  const a = [];
  const at = (u, w) => (alongY ? [x, y + u, w] : [x + u, y, w]);
  for (let k = 0; k <= 10; k++) {
    const t = (k / 10) * Math.PI;
    a.push(at(Math.cos(t) * 20, z + Math.sin(t) * 20));
  }
  mb.sweep([at(20, z - 36), ...a, at(-20, z - 36)], 3.2, col, 8);
}
/** A hose given by a dense smooth path (the result of the hose solver): a corrugated one (ribs near the camera) when `rib` is set, else a smooth rubber one; pts — the axis, r — outer radius. */
export function hoseSweep(mb, pts, r, col, rib = false) {
  mb.smooth(true);
  if (rib)
    gofLod(
      mb,
      () => mb.sweep(pts, r * 0.94, col, 14),
      () => ribSweep(mb, pts, r, r * 0.12, r * 0.55, col, 14)
    );
  else mb.sweep(pts, r, col, 12);
  mb.smooth(false);
}
