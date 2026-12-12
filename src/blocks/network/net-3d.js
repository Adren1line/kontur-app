/**
 * blocks/network/net-3d
 *
 * 3D models of the network equipment at 1:1: a router with antennas, a ceiling or wall access point, a mesh tower, a plug-in repeater, a modem / ONT, a switch and a
 * low-voltage cabinet. The local frame of a device: origin on the mounting surface (the wall face, the ceiling), +y into the room, z absolute (element's z is the centre).
 */
import { MB } from '../../core/mesh.js';
import { libModel, libModelPut, libModelsOf } from '../catalog/index.js';
import { meshGroup } from '../view3d/index.js';
import { camData, camTilt, camZone } from './cam-calc.js';
import { netModel } from './net-data.js';

const N3_WHITE = '#eef0f2',
  N3_GREY = '#3b4046',
  N3_DARK = '#1d2024',
  N3_LED = '#6fe08a',
  N3_METAL = '#b9bec4';

/** The library record of the model that draws a router with this number of antennas (section `network`, type `router`, `meta.ant`), or null. */
function netRouterModel(m) {
  return libModelsOf('network', 'router').find(r => (r.meta || {}).ant === (m.ant || 4)) || null;
}
/** Which router models are loaded: part of the 3D key of a net device (a loaded model replaces the stub). */
export function netModelsKey() {
  return libModelsOf('network', 'router')
    .map(r => (libModel(r.id) ? 1 : 0))
    .join('');
}
/**
 * A router of the library model: stretched evenly so that the long side of the body is the catalogue width of the router, the body
 * is centred (on a shelf) or the tips of the back antennas touch the wall (on the wall), the feet stand on the bottom of the catalogue box.
 * Until the model is loaded a plain block of the catalogue size stands in its place.
 */
function routerModelParts(mb, rec, m, z, yc, wallish) {
  const h = m.h;
  const mdl = libModel(rec.id);
  mb.tag('Корпус роутера');
  if (!mdl) {
    mb.box(-m.w / 2, yc - m.d / 2, z - h / 2, m.w / 2, yc + m.d / 2, z + h / 2, N3_WHITE);
    return;
  }
  const k = m.w / rec.meta.w;
  const y0 = wallish ? -rec.meta.backY * k : 0;
  libModelPut(mb, mdl, ['body'], (x, y, zz) => [x * k, y0 + y * k, z - h / 2 + zz * k]);
}
/** A camera: a dome (base + dark dome), a bullet (a tube on a bracket) or a PTZ (a head under an arm), turned to the tilt; on a ceiling the base is on the ceiling. Then its field of view on the floor. */
function camParts(mb, e, m) {
  const c = camData(e),
    z = +e.z || 0,
    t = (camTilt(e) * Math.PI) / 180;
  const ax = [0, Math.cos(t), -Math.sin(t)];
  const at = (o, k) => [o[0] + ax[0] * k, o[1] + ax[1] * k, o[2] + ax[2] * k];
  const ceil = e.mount === 'ceil';
  const r = Math.max(m.w, m.h) / 2;
  if (c.form === 'bullet') {
    const o = ceil ? [0, 0, z + m.h / 2] : [0, 55, z];
    mb.tag('Кронштейн');
    if (ceil) mb.cyl(0, 0, z + m.h / 2, z + m.h / 2 + 8, 30, N3_METAL, 20);
    else mb.tube([0, 0, z], [0, 55, z], 9, N3_METAL, 10);
    mb.tag('Корпус камеры');
    mb.tube(at(o, -m.d * 0.3), at(o, m.d * 0.7), m.w / 2, N3_WHITE, 18);
    mb.tag('Объектив');
    mb.tube(at(o, m.d * 0.7), at(o, m.d * 0.7 + 3), m.w / 2 - 8, N3_DARK, 18);
  } else if (c.form === 'ptz') {
    mb.tag('Кронштейн');
    if (ceil) mb.cyl(0, 0, z + m.h / 2, z + m.h / 2 + 8, 40, N3_METAL, 20);
    else mb.tube([0, 0, z + m.h / 2 - 10], [0, 140, z + m.h / 2 - 10], 12, N3_METAL, 10);
    const y0 = ceil ? 0 : 140;
    mb.tag('Корпус камеры');
    mb.cyl(0, y0, z - m.h / 2, z + m.h / 2, r, N3_WHITE, 36);
    mb.tag('Объектив');
    mb.cyl(0, y0, z - m.h / 2 - 2, z - m.h / 2 + 30, r * 0.55, N3_DARK, 24);
  } else {
    if (ceil) {
      mb.tag('Основание');
      mb.cyl(0, 0, z - m.h / 2, z + m.h / 2, r, N3_WHITE, 36);
      mb.tag('Купол');
      mb.cyl(0, 0, z - m.h / 2 - 12, z - m.h / 2, r * 0.6, N3_DARK, 28);
    } else {
      mb.tag('Основание');
      mb.tube([0, 0, z], [0, m.d * 0.35, z], r, N3_WHITE, 36);
      mb.tag('Купол');
      mb.tube([0, m.d * 0.35, z], at([0, m.d * 0.35, z], m.d * 0.3), r * 0.6, N3_DARK, 28);
    }
  }
  const zn = camZone(e);
  const c0 = Math.cos(e.rot || 0),
    s0 = Math.sin(e.rot || 0);
  const loc = p => {
    const dx = p.x - e.p.x,
      dy = p.y - e.p.y;
    return [dx * c0 + dy * s0, -dx * s0 + dy * c0];
  };
  const ap = [0, 0];
  zn.levels.forEach((l, i) => {
    const zz = 4 + i * 2,
      col = l.col;
    const P2 = p => {
      const q = loc(p);
      return [q[0], q[1], zz];
    };
    for (let k = 0; k + 1 < l.out.length; k++) {
      const a = P2(l.out[k]),
        b = P2(l.out[k + 1]);
      const tri = l.inn
        ? [
            [P2(l.inn[k]), a, b],
            [P2(l.inn[k]), b, P2(l.inn[k + 1])]
          ]
        : [[[ap[0], ap[1], zz], a, b]];
      for (const T of tri) {
        mb.tri3(col, T[0], T[1], T[2], 0.22);
        mb.tri3(col, T[0], T[2], T[1], 0.22);
      }
    }
  });
}
/** Builds the meshes of a device into mb (local frame: the mounting surface at y = 0, +y into the room, z absolute); returns nothing. */
function netParts(mb, e) {
  const m = netModel(e);
  const z = +e.z || 0;
  const wallish = e.mount === 'wall' || e.mount === 'outlet';
  const yc = wallish ? m.d / 2 : 0;
  const w = m.w,
    d = m.d,
    h = m.h;
  switch (e.kind) {
    case 'router': {
      const rec = netRouterModel(m);
      if (rec) {
        routerModelParts(mb, rec, m, z, yc, wallish);
        break;
      }
      mb.tag('Корпус роутера');
      mb.rbox(-w / 2, yc - d / 2, z - h / 2, w / 2, yc + d / 2, z + h / 2, 6, N3_WHITE);
      mb.tag('Индикаторы');
      for (let i = 0; i < 5; i++)
        mb.box(-w / 2 + 30 + i * 14, yc + d / 2, z - 3, -w / 2 + 38 + i * 14, yc + d / 2 + 1, z + 3, N3_LED);
      mb.tag('Антенны');
      const n = m.ant || 4;
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + ((i + 0.5) * w) / n;
        mb.tube(
          [x, yc - d / 2 + 12, z + h / 2],
          [x + (i - (n - 1) / 2) * 6, yc - d / 2 + 12 - 10, z + h / 2 + 190],
          5,
          N3_GREY,
          8
        );
      }
      break;
    }
    case 'ap': {
      mb.tag('Корпус точки доступа');
      if (e.mount === 'wall') {
        mb.rbox(-w / 2, 0, z - h / 2, w / 2, d, z + h / 2, 12, N3_WHITE);
        mb.tag('Индикатор');
        mb.box(-6, d, z - 6, 6, d + 1, z + 6, '#4aa3ff');
      } else {
        mb.cyl(0, 0, z - h / 2, z + h / 2, w / 2, N3_WHITE, 40);
        mb.tag('Кольцо');
        mb.cyl(0, 0, z - h / 2 - 1, z - h / 2, w / 2 - 28, '#dfe2e5', 40);
        mb.tag('Индикатор');
        mb.cyl(0, 0, z - h / 2 - 2, z - h / 2 - 1, 8, '#4aa3ff', 16);
      }
      break;
    }
    case 'mesh': {
      mb.tag('Mesh-модуль');
      const r = w / 2;
      mb.cyl(0, yc, z - h / 2, z + h / 2, r, N3_WHITE, 36);
      mb.tag('Кольцо индикатора');
      mb.cyl(0, yc, z + h / 2 - 8, z + h / 2 - 5, r + 0.5, N3_LED, 36);
      break;
    }
    case 'repeater': {
      mb.tag('Репитер');
      const y0 = e.mount === 'outlet' ? 0 : 0;
      mb.rbox(-w / 2, y0, z - h / 2, w / 2, y0 + d, z + h / 2, 8, N3_WHITE);
      mb.tag('Антенны');
      mb.cyl(-w / 4, y0 + d / 2, z + h / 2, z + h / 2 + 40, 4, N3_GREY, 8);
      mb.cyl(w / 4, y0 + d / 2, z + h / 2, z + h / 2 + 40, 4, N3_GREY, 8);
      mb.tag('Вилка');
      for (const x of [-11, 11]) mb.box(x - 2, -19, z - 3, x + 2, 0, z + 3, N3_METAL);
      mb.tag('Индикатор');
      mb.box(-5, y0 + d, z - 3, 5, y0 + d + 1, z + 3, N3_LED);
      break;
    }
    case 'ont': {
      mb.tag('Корпус ONT');
      mb.rbox(-w / 2, yc - d / 2, z - h / 2, w / 2, yc + d / 2, z + h / 2, 5, N3_WHITE);
      mb.tag('Индикаторы');
      for (let i = 0; i < 4; i++)
        mb.box(
          -w / 2 + 18 + i * 12,
          yc + d / 2,
          z + h / 2 - 20,
          -w / 2 + 24 + i * 12,
          yc + d / 2 + 1,
          z + h / 2 - 14,
          i < 3 ? N3_LED : '#e8a03c'
        );
      mb.tag('Оптический патч-корд');
      mb.tube([w / 2 - 25, yc, z - h / 2], [w / 2 - 25, yc, z - h / 2 - 120], 2.5, '#e8d34a', 6);
      for (let i = 0; i < (netModel(e).ant || 0); i++)
        mb.tube(
          [-w / 2 + 20 + i * 30, yc - d / 2 + 8, z + h / 2],
          [-w / 2 + 20 + i * 30, yc - d / 2 + 8, z + h / 2 + 120],
          4,
          N3_GREY,
          8
        );
      break;
    }
    case 'switch': {
      mb.tag('Корпус коммутатора');
      mb.rbox(-w / 2, yc - d / 2, z - h / 2, w / 2, yc + d / 2, z + h / 2, 3, N3_GREY);
      mb.tag('Порты');
      const n = Math.min(m.ports || 8, 16);
      const pw = Math.min(14, (w - 20) / n - 2);
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + 10 + (i + 0.5) * ((w - 20) / n);
        mb.box(x - pw / 2, yc + d / 2, z - h / 4, x + pw / 2, yc + d / 2 + 1, z + h / 4, N3_DARK);
        mb.box(x - 1.5, yc + d / 2, z + h / 4 + 1, x + 1.5, yc + d / 2 + 1, z + h / 4 + 4, N3_LED);
      }
      break;
    }
    case 'cam': {
      camParts(mb, e, m);
      break;
    }
    case 'nvr': {
      mb.tag('Корпус регистратора');
      mb.rbox(-w / 2, yc - d / 2, z - h / 2, w / 2, yc + d / 2, z + h / 2, 3, N3_GREY);
      mb.tag('Передняя панель');
      mb.box(-w / 2 + 6, yc + d / 2, z - h / 2 + 8, w / 2 - 6, yc + d / 2 + 1, z + h / 2 - 8, N3_DARK);
      mb.tag('Индикаторы');
      for (let i = 0; i < 4; i++)
        mb.box(w / 2 - 40 + i * 8, yc + d / 2, z - 2, w / 2 - 36 + i * 8, yc + d / 2 + 1, z + 2, N3_LED);
      break;
    }
    default: {
      mb.tag('Корпус щита');
      mb.box(-w / 2, 0, z - h / 2, w / 2, d, z + h / 2, '#f4f4f1');
      mb.tag('Дверца');
      mb.box(-w / 2 + 6, d, z - h / 2 + 6, w / 2 - 6, d + 3, z + h / 2 - 6, '#e6e7e3');
      mb.tag('Ручка');
      mb.box(w / 2 - 30, d + 3, z - 15, w / 2 - 24, d + 10, z + 15, N3_METAL);
      mb.tag('Вентиляционные прорези');
      for (let i = 0; i < 4; i++)
        mb.box(-w / 2 + 40, d + 3, z + h / 2 - 25 - i * 6, w / 2 - 60, d + 3.5, z + h / 2 - 22 - i * 6, '#c9cbc6');
    }
  }
}
/** 3D model of a net device (a THREE group in world coordinates). */
export function netMesh(e) {
  const c = Math.cos(e.rot || 0),
    s = Math.sin(e.rot || 0);
  const mb = MB((x, y, z) => [e.p.x + x * c - y * s, e.p.y + x * s + y * c, z]);
  netParts(mb, e);
  return meshGroup(mb.meshes(), { edges: true });
}
