/**
 * blocks/network/net-lines
 *
 * Network cable (type 'netline', command ЛАН): a polyline of points between the devices — UTP cat.6 / cat.5e / cat.6a or an optical drop. Its ends snap to the
 * nearest network device. Length = the plan length + the rise from the run height to the devices at the ends, +10 % reserve, +0,5 m at each end; the specification gets the cable in metres and two
 * RJ45 connectors per twisted-pair line. The link graph of the checks (checks-network) is built from the ends of these lines. Entity: { type:'netline', pts, cable, z }.
 */
import { S, ensureLayer, view } from '../../core/document.js';
import { C, ctx } from '../../core/env.js';
import { P, dist, fmtNum, segPt } from '../../core/geom.js';
import { tx } from '../../core/history.js';
import { MB } from '../../core/mesh.js';
import { query } from '../../core/query.js';
import { TN, XT } from '../../core/xt.js';
import { isKnauf } from '../building/index.js';
import { backboxAuto, backboxRow } from '../catalog/index.js';
import { defineTools } from '../commands/index.js';
import { cR, log, xGroups } from '../uikit/index.js';
import { drawEnt, w2s } from '../view2d/index.js';
import { meshGroup } from '../view3d/index.js';
import { NET_CABLES } from './net-data.js';

TN.netline = 'Сетевой кабель';
/** Kinds of devices that a cable ends at with a socket (the device itself is connected by a patch cord). */
const NET_END = new Set(['ap', 'mesh', 'repeater']);
/** Cable left at each end to terminate it (loop in the box / the rack), mm. */
const END_RESERVE = 500;
/** Radius within which an end of a cable attaches to a device, mm. */
export const LINK_R = 600;
/** The device nearest to a point within LINK_R among the given ones: element or null. */
export function nearNet(p, list) {
  let best = null,
    bd = LINK_R;
  for (const n of list) {
    const d = dist(n.p, p);
    if (d <= bd) {
      bd = d;
      best = n;
    }
  }
  return best;
}
/** Length of a cable, mm: (plan length + rise to the devices at its ends) + 10 % reserve + 0,5 m at each end to terminate it. */
export function netLineLen(e) {
  const z = +e.z || 0;
  let L = 0;
  for (let i = 1; i < e.pts.length; i++) L += dist(e.pts[i - 1], e.pts[i]);
  const nets = query('net');
  let rise = 0;
  for (const p of [e.pts[0], e.pts[e.pts.length - 1]]) {
    const n = nearNet(p, nets);
    rise += Math.abs(z - (n ? +n.z || 0 : 300));
  }
  return (L + rise) * 1.1 + 2 * END_RESERVE;
}
XT.netline = {
  layer: 'Слаботочка',
  net: 'low',
  prims: e => e.pts.slice(1).map((b, i) => ({ t: 's', a: e.pts[i], b })),
  keys: e => e.pts.map(p => ({ p, k: 'end' })),
  sample: e => e.pts,
  map(n, e, f) {
    n.pts = e.pts.map(f);
  },
  grips: (e, set) => e.pts.map((v, i) => ({ p: v, apply: set((n, p) => (n.pts[i] = p)) })),
  draw(e, color, o, ghost) {
    ctx.save();
    ctx.strokeStyle = ghost ? C.ghost : o && o.sel ? C.sel : e.cable === 'fiber' ? '#e8d34a' : '#62c7f0';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([7, 3]);
    ctx.beginPath();
    e.pts.forEach((p, i) => {
      const s = w2s(p);
      i ? ctx.lineTo(s.x, s.y) : ctx.moveTo(s.x, s.y);
    });
    ctx.stroke();
    if (!ghost && view.k > 0.05 && e.pts.length > 1) {
      const m = w2s(P((e.pts[0].x + e.pts[1].x) / 2, (e.pts[0].y + e.pts[1].y) / 2));
      ctx.setLineDash([]);
      ctx.fillStyle = ctx.strokeStyle;
      ctx.font = '10px "IBM Plex Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        `${e.cable === 'fiber' ? 'оптика' : String(e.cable).replace('cat', 'cat.')} · ${(netLineLen(e) / 1000).toFixed(1).replace('.', ',')} м`,
        m.x,
        m.y - 6
      );
    }
    ctx.restore();
  },
  k3: e => [e.pts, e.z, e.cable],
  build3(e) {
    const mb = MB();
    mb.tag(NET_CABLES[e.cable] || 'Сетевой кабель');
    const z = +e.z || 0;
    const col = e.cable === 'fiber' ? '#e8d34a' : '#4aa3ff';
    const q = e.pts.map(p => [p.x, p.y, z]);
    for (let i = 1; i < q.length; i++) mb.tube(q[i - 1], q[i], 3, col, 6);
    const nets = query('net');
    for (const p of [e.pts[0], e.pts[e.pts.length - 1]]) {
      const n = nearNet(p, nets);
      mb.tube([p.x, p.y, z], [p.x, p.y, n ? +n.z || 0 : 300], 3, col, 6);
    }
    return meshGroup(mb.meshes(), { edges: false });
  },
  group: e => `Кабель ${fmtNum(netLineLen(e) / 1000, 1)} м`,
  panel: e =>
    xGroups(e, [
      [
        'Кабель',
        `${fmtNum(netLineLen(e) / 1000, 1)} м`,
        [
          ['Тип', 'cable', 's', Object.entries(NET_CABLES)],
          ['Высота трассы, мм', 'z', 'n']
        ]
      ]
    ]) + cR('Длина с запасом 10 % и подъёмами', `${(netLineLen(e) / 1000).toFixed(2).replace('.', ',')} м`),
  fields: () => [],
  spec(e, put) {
    const T = 'Сеть и Wi-Fi';
    const L = netLineLen(e) / 1000;
    put(T, 'c' + e.cable, { name: NET_CABLES[e.cable] || NET_CABLES.cat6, u: 'м' }, r => {
      r.q = Math.round((r.q + L) * 10) / 10;
      r.ids.push(e.id);
    });
    if (e.cable === 'fiber' || !e.pts || e.pts.length < 2) return;
    // every end: a socket + a patch cord at an end device (access point, mesh node, repeater), an RJ45 plug at active equipment or at a bare end
    const nets = query('net');
    for (const p of [e.pts[0], e.pts[e.pts.length - 1]]) {
      const n = nearNet(p, nets);
      if (n && NET_END.has(n.kind)) {
        put(T, 'rj45', { name: 'Розетка компьютерная RJ45 (модуль)', u: 'шт' }, r => {
          r.q++;
          r.ids.push(e.id);
        });
        const nw = query('wall', w => dist(segPt(w.a, w.b, n.p), n.p) - w.th / 2 < 300);
        backboxRow((k, init, f) => put(T, k, init, f), backboxAuto(nw.length > 0 && nw.every(isKnauf)), 1, e.id);
        put(T, 'patch1', { name: 'Патч-корд RJ45 cat.6, 1 м', u: 'шт' }, r => {
          r.q++;
          r.ids.push(e.id);
        });
      } else
        put(T, 'rj45c', { name: 'Коннектор RJ45 8P8C (кабельный)', u: 'шт' }, r => {
          r.q++;
          r.ids.push(e.id);
        });
    }
  }
};

/** Command ЛАН: points of the cable, Enter finishes; the ends snap to devices; [cat6/cat5e/cat6a/оптика] and a number (height) set the options. */
function mkNetLine() {
  const pts = [];
  const D = mkNetLine.D;
  const snap = p => {
    const n = nearNet(p, query('net'));
    return n ? P(n.p.x, n.p.y) : p;
  };
  return {
    name: 'netline',
    prompt: () =>
      pts.length
        ? 'Кабель: следующая точка (Enter — готово):'
        : `Кабель ${D.cable}: первая точка у устройства [cat6/cat5e/cat6a/оптика, высота ${D.z}]:`,
    onInput(s) {
      const t = s.trim().toLowerCase();
      const c = { cat6: 'cat6', cat5e: 'cat5e', cat6a: 'cat6a', оптика: 'fiber', fiber: 'fiber' }[t];
      if (c) {
        D.cable = c;
        return true;
      }
      if (/^\d+$/.test(t)) {
        D.z = +t;
        return true;
      }
      return false;
    },
    onPoint(p) {
      pts.push(snap(p));
    },
    onEnter() {
      if (pts.length > 1) {
        ensureLayer('Слаботочка');
        const e = { type: 'netline', pts: pts.slice(), cable: D.cable, z: D.z, layer: 'Слаботочка' };
        tx('Сетевой кабель', t => t.add(e));
        log(`Кабель: ${fmtNum(netLineLen(e) / 1000, 1)} м`);
      }
      return 'end';
    },
    preview(cur) {
      if (pts.length) drawEnt({ type: 'netline', pts: [...pts, cur], cable: D.cable, z: D.z }, 'ghost');
    }
  };
}
mkNetLine.D = { cable: 'cat6', z: Math.max(0, (S.ceil || 2700) - 150) };
defineTools({
  netline: {
    command: { t: 'ЛАН', m: mkNetLine, a: ['netline', 'utp', 'лан', 'витаяпара', 'кабельсети'] },
    title: 'Сетевой кабель: UTP между роутером, коммутатором и точками доступа · ЛАН',
    icon: '<circle cx="4" cy="14" r="1.6"/><circle cx="16" cy="5" r="1.6"/><path d="M5.5 13l4-1 1-5 4.5-1.5" stroke-dasharray="3 2"/>',
    help: 'Сетевой кабель: точки трассы по плану, Enter — готово. Концы прилипают к ближайшему устройству. [cat6/cat5e/cat6a/оптика], число — высота трассы. Нужен для PoE-точек доступа и для связи роутера с модемом / ONT.'
  }
});
