import { DEVK } from '../routing/engineering-data.js';
import { meshGroup } from '../view3d/scene.js';
import { sanLoft, seRing } from '../../core/loft.js';
import { MB } from '../../core/mesh.js';

/**
 * blocks/hvac/vent-terminals
 *
 * Shaped ventilation devices: round ceiling diffuser (stepped cones), ceiling and wall grilles with angled louvres,
 * supply valve with a round grille, air handling unit with service panels and spigots, inline duct fan. Local axes:
 * x, y in plan (wall devices: y < 0 is the room), z up; z of the device — the ceiling or the mounting height.
 */





const VTW = '#eef0f2',
  VG = '#c9ced4',
  VD = '#3a3d41';
function vLathe(mb, prof, cx, cy, col, N = 48) {
  sanLoft(
    mb,
    prof.map(([r, z]) => seRing(cx, cy, Math.max(0.05, r), Math.max(0.05, r), 2, 2, z, N)),
    col,
    false,
    false
  );
}
function sizeOf(e) {
  const s = String(e.size || '').toLowerCase();
  const m = s.match(/(\d+)\s*[x×х*]\s*(\d+)/);
  if (m) return { w: +m[1], h: +m[2], d: Math.max(+m[1], +m[2]) };
  const d = parseFloat(s) || 160;
  return { w: d, h: d, d };
}
/** Louvres between u0..u1 across, along a..b, in a frame; plane: 'ceil' (z down) or 'wall' (y towards the room). */
function louvres(mb, e, W, H, z, wall) {
  const n = Math.max(3, Math.round(H / 28)),
    step = H / n;
  for (let i = 0; i < n; i++) {
    const c = -H / 2 + (i + 0.5) * step;
    if (wall) mb.obox([-W / 2, -6, z + c + 5], [W / 2, -6, z + c + 5], 2, 18, VG);
    else mb.obox([-W / 2, c + 5, z - 14], [W / 2, c + 5, z - 14], 2, 18, VG);
  }
}
function frame(mb, W, H, z, wall, fw = 25) {
  const col = VTW;
  if (wall) {
    mb.rbox(-W / 2 - fw, -12, z - H / 2 - fw, -W / 2, 0, z + H / 2 + fw, 3, col, 2);
    mb.rbox(W / 2, -12, z - H / 2 - fw, W / 2 + fw, 0, z + H / 2 + fw, 3, col, 2);
    mb.rbox(-W / 2 - 1, -12, z + H / 2, W / 2 + 1, 0, z + H / 2 + fw, 3, col, 2);
    mb.rbox(-W / 2 - 1, -12, z - H / 2 - fw, W / 2 + 1, 0, z - H / 2, 3, col, 2);
    mb.box(-W / 2, -2, z - H / 2, W / 2, 0, z + H / 2, VD);
  } else {
    mb.rbox(-W / 2 - fw, -H / 2 - fw, z - 12, -W / 2, H / 2 + fw, z, 3, col, 2);
    mb.rbox(W / 2, -H / 2 - fw, z - 12, W / 2 + fw, H / 2 + fw, z, 3, col, 2);
    mb.rbox(-W / 2 - 1, H / 2, z - 12, W / 2 + 1, H / 2 + fw, z, 3, col, 2);
    mb.rbox(-W / 2 - 1, -H / 2 - fw, z - 12, W / 2 + 1, -H / 2, z, 3, col, 2);
    mb.box(-W / 2, -H / 2, z - 1, W / 2, H / 2, z + 1, VD);
  }
}
const BUILD = {
  vdiff(mb, e, z) {
    const r = sizeOf(e).d / 2;
    mb.tag('Диффузор: наружный конус');
    vLathe(
      mb,
      [
        [r + 50, z],
        [r + 50, z - 4],
        [r + 46, z - 8],
        [r + 30, z - 12],
        [r + 12, z - 14]
      ],
      0,
      0,
      VTW,
      64
    );
    mb.tag('Диффузор: конусы');
    for (const [a, b, dz] of [
      [r + 8, r - 10, 22],
      [r - 16, r - 34, 30],
      [Math.max(14, r - 40), Math.max(6, r - 58), 36]
    ])
      vLathe(
        mb,
        [
          [a, z - dz + 8],
          [a - 2, z - dz + 6],
          [b, z - dz],
          [b - 2, z - dz + 2]
        ],
        0,
        0,
        VTW,
        64
      );
    mb.tag('Диффузор: центральный диск');
    vLathe(
      mb,
      [
        [0.1, z - 40],
        [Math.max(10, r - 64), z - 40],
        [Math.max(8, r - 66), z - 37],
        [0.1, z - 37]
      ],
      0,
      0,
      VTW,
      48
    );
    mb.lod('n');
    mb.tag('Патрубок');
    vLathe(
      mb,
      [
        [r, z],
        [r, z + 90],
        [r - 2, z + 92]
      ],
      0,
      0,
      '#b8bec6',
      40
    );
    mb.lod('');
  },
  vgrille(mb, e, z) {
    const s = sizeOf(e);
    mb.tag('Решётка: рамка');
    frame(mb, s.w, s.h, z, false);
    mb.tag('Решётка: ламели');
    louvres(mb, e, s.w, s.h, z, false);
    mb.lod('n');
    mb.tag('Камера статического давления');
    mb.box(-s.w / 2, -s.h / 2, z + 2, s.w / 2, s.h / 2, z + 200, '#b8bec6');
    mb.lod('');
  },
  vwall(mb, e, z) {
    const s = sizeOf(e);
    mb.tag('Решётка: рамка');
    frame(mb, s.w, s.h, z, true);
    mb.tag('Решётка: ламели');
    louvres(mb, e, s.w, s.h, z, true);
  },
  vvalve(mb, e, z) {
    mb.tag('Клапан: панель');
    mb.rbox(-75, -14, z - 75, 75, 0, z + 75, 8, VTW, 3);
    mb.tag('Клапан: круглая решётка');
    for (const r of [56, 44, 32, 20])
      mb.sweep(
        [
          [0, -14, z],
          [0, -20, z]
        ],
        r,
        VTW,
        48
      );
    mb.lod('n');
    for (const r of [50, 38, 26])
      mb.sweep(
        [
          [0, -14, z],
          [0, -18.5, z]
        ],
        r,
        VD,
        48
      );
    for (const a of [0, Math.PI / 2])
      mb.obox([-Math.cos(a) * 56, -19, z - Math.sin(a) * 56], [Math.cos(a) * 56, -19, z + Math.sin(a) * 56], 4, 3, VTW);
    mb.lod('');
    mb.tag('Клапан: ручка регулировки');
    mb.sweep(
      [
        [0, -20, z],
        [0, -32, z]
      ],
      12,
      VG,
      24
    );
  },
  vunit(mb, e, z) {
    const s = sizeOf(e),
      zb = z - 380,
      zt = z - 60;
    mb.tag('Установка: корпус');
    mb.rbox(-s.w / 2, -s.h / 2, zb, s.w / 2, s.h / 2, zt, 6, '#b9c0c8', 3);
    mb.tag('Сервисные панели');
    for (const x of [-s.w / 4, s.w / 4])
      mb.rbox(x - s.w / 4 + 12, -s.h / 2 - 2, zb + 20, x + s.w / 4 - 12, -s.h / 2 + 2, zt - 20, 3, '#c8ced5', 2);
    mb.lod('n');
    for (const x of [-s.w / 4, s.w / 4]) {
      mb.rbox(x - 25, -s.h / 2 - 12, zb + 140, x + 25, -s.h / 2 - 2, zb + 160, 4, VD, 2);
      for (const zz of [zb + 40, zt - 40])
        mb.sweep(
          [
            [x + s.w / 4 - 30, -s.h / 2 - 2, zz],
            [x + s.w / 4 - 30, -s.h / 2 - 5, zz]
          ],
          7,
          VD,
          16
        );
    }
    mb.lod('');
    mb.tag('Патрубки');
    for (const sx of [-1, 1]) {
      mb.tube([(sx * s.w) / 2, 0, (zb + zt) / 2], [sx * (s.w / 2 + 70), 0, (zb + zt) / 2], 80, '#c9ced4', 32);
      mb.tube([sx * (s.w / 2 + 2), 0, (zb + zt) / 2], [sx * (s.w / 2 + 14), 0, (zb + zt) / 2], 86, '#a9b0b8', 32);
    }
    mb.tag('Подвесы');
    for (const sx of [-1, 1]) mb.cyl(sx * (s.w / 2 - 40), 0, zt, z, 5, VD, 10);
  },
  vfan(mb, e, z) {
    const sz = sizeOf(e),
      r = Math.max(70, sz.d / 2),
      zc = z - 300;
    if (/[x×х*]/i.test(String(e.size || ''))) {
      // a rectangular duct fan: a box body, flanges on the bus rail, rectangular stubs
      mb.tag('Вентилятор канальный прямоугольный: корпус');
      mb.obox([-170, 0, zc], [170, 0, zc], sz.w + 60, sz.h + 60, '#9aa1a9');
      mb.tag('Патрубки (шинорейка)');
      for (const sx of [-1, 1]) {
        mb.obox([sx * 170, 0, zc], [sx * 260, 0, zc], sz.w, sz.h, '#c9ced4');
        mb.obox([sx * 246, 0, zc], [sx * 260, 0, zc], sz.w + 40, sz.h + 40, '#868d95');
      }
      mb.lod('n');
      mb.tag('Клеммная коробка');
      mb.rbox(-50, -sz.w / 2 - 80, zc - 40, 50, -sz.w / 2 - 40, zc + 40, 4, '#5d646c', 2);
      mb.lod('');
      mb.tag('Подвес');
      mb.cyl(0, 0, zc + sz.h / 2 + 30, z, 6, VD, 10);
      return;
    }
    mb.tag('Вентилятор: корпус');
    mb.tube([-170, 0, zc], [170, 0, zc], r + 40, '#9aa1a9', 40);
    mb.tag('Фланцы');
    for (const sx of [-1, 1]) mb.tube([sx * 170, 0, zc], [sx * 182, 0, zc], r + 46, '#868d95', 40);
    mb.tag('Патрубки');
    for (const sx of [-1, 1]) mb.tube([sx * 182, 0, zc], [sx * 260, 0, zc], r, '#c9ced4', 32);
    mb.lod('n');
    mb.tag('Клеммная коробка');
    mb.rbox(-50, -r - 70, zc - 40, 50, -r - 30, zc + 40, 4, '#5d646c', 2);
    mb.lod('');
    mb.tag('Подвес');
    mb.cyl(0, 0, zc + r + 40, z, 6, VD, 10);
  }
};
/** Registers the shaped models of the ventilation devices. Called once by app/boot.js. */
export function initVentTerminals() {
  for (const k of Object.keys(BUILD))
    if (DEVK[k])
      DEVK[k].mesh = e => {
        const mb = MB();
        mb.smooth(true);
        BUILD[k](mb, e, e.z || 0);
        mb.smooth(false);
        return meshGroup(mb.meshes(), { edges: true });
      };
}

