/**
 * blocks/network/net-devices
 *
 * Network equipment (type 'net'): modem / ONT, Wi-Fi router, access point, mesh node, repeater, switch, low-voltage panel — one type, the kind in `kind`, the model in `model`.
 * Entity: { type:'net', kind, model, p, rot, z (centre, mm), mount ('wall'|'ceil'|'desk'|'outlet'), std, b24, b5, b6, tx (dBm), gain (dBi), ch24, ch5,
 * pwr ('outlet'|'poe'), link ('wifi'|'cable' for mesh), label }. The record XT.net gives the plan symbol, 3D, panel, move, grips; the commands put a device at a wall
 * (back on the wall face) or at the ceiling; the specification rows come from XT.net.spec (section «Сеть и Wi-Fi»).
 */
import { S, ensureLayer, view, visible } from '../../core/document.js';
import { C, TAU, TFONT, ctx } from '../../core/env.js';
import { P, add, dist, dot, fmt, mul, plural, segPt, sub } from '../../core/geom.js';
import { tx } from '../../core/history.js';
import { query } from '../../core/query.js';
import { TN, XT } from '../../core/xt.js';
import { defineTools, kw } from '../commands/index.js';
import { cR, esc, log, xGroups } from '../uikit/index.js';
import { drawEnt, w2s } from '../view2d/index.js';
import { camData, camGeom, camKbps, camWifiLevel, camZone, camZoneKey, nvrData, nvrDays, nvrLoad } from './cam-calc.js';
import { netMesh, netModelsKey } from './net-3d.js';
import {
  BANDS,
  NET_KINDS,
  NET_MODELS,
  NET_MOUNT,
  NET_STD,
  modelsOf,
  netBands,
  netEirp,
  netModel,
  netPoeDraw,
  netPorts,
  netReach,
  netShare
} from './net-data.js';
import { LINK_R } from './net-lines.js';
import { netGraph, netPoeLoads } from './net-links.js';
import { relaySpot, wifiRelay } from './wifi-model.js';

TN.net = 'Сетевое оборудование';
/** Nearest wall to a point within its half thickness + reach: { w, p (on the face, the side of p), n (into the room) } or null. */
export function wallSnap(p, reach = 400) {
  let best = null,
    bd = Infinity;
  for (const w of query('wall')) {
    if (!w.a || !w.b || !visible(w)) continue;
    const L = dist(w.a, w.b);
    if (L < 1) continue;
    const f = segPt(w.a, w.b, p),
      d = dist(f, p);
    if (d < bd && d <= (+w.th || 100) / 2 + reach) {
      const n0 = P(-(w.b.y - w.a.y) / L, (w.b.x - w.a.x) / L);
      const sd = dot(sub(p, f), n0) >= 0 ? 1 : -1;
      const n = mul(n0, sd);
      bd = d;
      best = { w, n, p: add(f, mul(n, (+w.th || 100) / 2)) };
    }
  }
  return best;
}
/** Fresh fields of a device of this kind and model (the model's std, bands, power, gain). */
export function netDefaults(kind, modelId) {
  const id = modelId && NET_MODELS[modelId] && NET_MODELS[modelId].k === kind ? modelId : modelsOf(kind)[0][0];
  const m = NET_MODELS[id];
  const cm = m.cam,
    nm = m.nvr;
  return {
    type: 'net',
    kind,
    model: id,
    ...(cm
      ? { lens: 0, fov: cm.lenses[0][1], tilt: 25, kbps: cm.kbps || '', env: 'in', link: cm.wifi ? 'wifi' : 'lan' }
      : {}),
    ...(nm ? { hdd: 1, hddTb: 4, days: 14 } : {}),
    std: m.std,
    b24: m.b.includes(2.4),
    b5: m.b.includes(5),
    b6: m.b.includes(6),
    tx: m.tx,
    gain: m.g,
    ch24: 'auto',
    ch5: 'auto',
    pwr: m.poe ? 'poe' : 'outlet',
    ...(cm ? {} : { link: 'wifi' }),
    label: '',
    layer: 'Слаботочка'
  };
}
/** Where a device of a kind goes for a click: { p, rot, mount, z }. want: 'ceil' | 'wall' | 'desk' | null; a kind that snaps goes on the wall when a wall is near. */
export function netPlace(kind, p, want, modelId) {
  const K = NET_KINDS[kind];
  const m = NET_MODELS[modelId] || NET_MODELS[modelsOf(kind)[0][0]];
  if (want === 'ceil' && K.mounts.includes('ceil')) return { p, rot: 0, mount: 'ceil', z: (S.ceil || 2700) - m.h / 2 };
  const wantWall = K.snap || want === 'wall';
  const sn = wantWall ? wallSnap(p) : null;
  if (sn && (K.mounts.includes('wall') || K.mounts.includes('outlet'))) {
    const mount = kind === 'repeater' ? 'outlet' : 'wall';
    return { p: sn.p, rot: Math.atan2(-sn.n.x, sn.n.y), mount, z: K.z[mount] ?? K.z.wall };
  }
  if (K.mount === 'ceil' && want !== 'desk') return { p, rot: 0, mount: 'ceil', z: (S.ceil || 2700) - m.h / 2 };
  const mount = K.mounts.includes('desk') ? 'desk' : K.mount;
  return { p, rot: 0, mount, z: K.z[mount] ?? 1000 };
}
/** Pick radius of a device on the plan, mm. */
const netR = e => Math.max(120, Math.min(netModel(e).w, 300) / 2);
/** Draws the symbol of a device (circle with the netGlyph of its kind) at screen point s, radius r. */
function netGlyph(e, s, r, col) {
  ctx.beginPath();
  ctx.arc(s.x, s.y, r, 0, TAU);
  ctx.fillStyle = 'rgba(20,26,32,.82)';
  ctx.fill();
  ctx.strokeStyle = col;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = col;
  const k = e.kind;
  if (k === 'router' || k === 'ap' || k === 'mesh' || k === 'repeater') {
    ctx.beginPath();
    ctx.arc(s.x, s.y + r * 0.4, r * 0.12, 0, TAU);
    ctx.fill();
    for (const q of [0.38, 0.62, 0.86]) {
      ctx.beginPath();
      ctx.arc(s.x, s.y + r * 0.4, r * q, -Math.PI * 0.8, -Math.PI * 0.2);
      ctx.stroke();
    }
    if (k === 'repeater') ctx.fillRect(s.x - r * 0.3, s.y + r * 0.55, r * 0.6, r * 0.18);
  } else if (k === 'cam') {
    ctx.beginPath();
    ctx.arc(s.x, s.y, r * 0.38, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(s.x, s.y, r * 0.14, 0, TAU);
    ctx.fill();
  } else {
    ctx.font = `700 ${Math.max(7, r * 0.7)}px ${TFONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(k === 'ont' ? 'ONT' : k === 'switch' ? 'SW' : k === 'nvr' ? 'NVR' : 'ЩС', s.x, s.y);
  }
}
/** A better place for a repeater / mesh node that does not work: { p, rot, mount, z, v, from, band } (the point where it hears the best source at about −65 dBm, put at a wall), or null. */
export function netRelaySpot(e) {
  const sp = relaySpot(e, p => {
    const sn = wallSnap(p, 600);
    return sn ? sn.p : null;
  });
  if (!sp) return null;
  const pl = netPlace(e.kind, sp.p, e.mount === 'desk' ? 'desk' : 'wall', e.model);
  return { ...pl, v: sp.v, from: sp.from, band: sp.band };
}
/** Text of a level with a true minus: «−58 дБм». */
const dBm = v => `${String(Math.round(v)).replace('-', '−')} дБм`;
/** Rows of the panel with the status of the device (reach per band, relay reception and backhaul, ports, PoE). */
function infoRows(e) {
  const bands = netBands(e);
  let h = '';
  if (netModel(e).b.length) {
    h += cR('EIRP', `${fmt(netEirp(e))} дБм`);
    for (const b of bands)
      h += cR(
        `Уверенный приём (−67 дБм), ${BANDS[b].n}`,
        `≈ ${netReach(e, b).toFixed(1).replace('.', ',')} м без стен`
      );
    if (!bands.length) h += cR('Радио', 'нет (не излучает)');
  }
  const rl = wifiRelay(e);
  if (rl && rl.state !== 'root') {
    if (rl.state === 'ok')
      h +=
        cR('Приём', `${dBm(rl.rx)} от «${esc(rl.parent.name)}», ${BANDS[rl.band].n}`) +
        cR('Звено цепочки', String(rl.hops)) +
        cR(
          'Скорость за ним (оценка)',
          `≈ ${Math.round(rl.cap)} Мбит/с (${Math.round(netShare(e) * 100)} % радиоканала доступно клиентам)`
        );
    else {
      h += cR(
        'Приём',
        `<b class="bad">${rl.state === 'weak' ? 'слабый' : 'нет'}</b>${rl.rx != null ? ` · ${dBm(rl.rx)} от «${esc(rl.parent.name)}»` : ''} — не ретранслирует, зоны на карте нет`
      );
      const sp = netRelaySpot(e);
      if (sp)
        h += `<dt></dt><dd><button class="btn" data-xa="moverelay" title="Точка на линии от «${esc(sp.from)}», где приём около −65 дБм">Переставить сюда: ${fmt(Math.round(sp.p.x))}; ${fmt(Math.round(sp.p.y))} (${dBm(sp.v)})</button></dd>`;
    }
  }
  if (e.kind === 'cam') h += camRows(e);
  if (e.kind === 'nvr') h += nvrRows(e);
  if (e.kind !== 'lvpanel' && netPorts(e)) {
    const G = netGraph();
    h += cR('Порты LAN', `занято ${G.ports.get(e.id) || 0} из ${netPorts(e)}`);
    const pl = netPoeLoads(G).get(e.id);
    if (pl)
      h += cR(
        'PoE',
        `<b class="${pl.w > pl.budget ? 'bad' : 'ok'}">${pl.w} из ${pl.budget} Вт</b> · устройств ${pl.n} из ${pl.ports} ${plural(pl.ports, 'порта', 'портов', 'портов')}`
      );
  }
  if (netPoeDraw(e)) h += cR('Потребляет по PoE', `${netPoeDraw(e)} Вт`);
  return h;
}
/** Group of the panel «Камера»: lens, zoom angle, tilt, installation, bit rate, link. */
function camGroup(e, m) {
  const c = m.cam;
  return [
    'Камера',
    c.form === 'dome' ? 'купольная' : c.form === 'ptz' ? 'PTZ' : 'цилиндрическая',
    [
      ...(c.lenses.length > 1 && !c.zoom
        ? [['Объектив', 'lens', 's', c.lenses.map((l, i) => [i, `${l[0]} мм (${l[1]}°)`])]]
        : []),
      ...(c.zoom ? [['Угол обзора, °', 'fov', 'n']] : []),
      ['Наклон вниз, °', 'tilt', 'n'],
      [
        'Установка',
        'env',
        's',
        [
          ['in', 'внутри помещения'],
          ['out', 'снаружи']
        ]
      ],
      ['Поток, кбит/с', 'kbps', 'n'],
      [
        'Подключение',
        'link',
        's',
        [['lan', 'кабелем (ЛАН)'], ...(c.wifi ? [['wifi', `по Wi-Fi ${String(c.wifi).replace('.', ',')} ГГц`]] : [])]
      ]
    ]
  ];
}
/** Draws the field of view of a camera on the plan: nested polygons of the DORI levels (shadow of the walls inside), the axis; the reach of IR at night as a dashed arc when selected. */
function drawCamZone(e, s, o) {
  const z = camZone(e);
  ctx.save();
  for (let i = 0; i < z.levels.length; i++) {
    const l = z.levels[i];
    if (l.poly.length < 3) continue;
    ctx.beginPath();
    l.poly.forEach((p, j) => {
      const q = w2s(p);
      j ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y);
    });
    ctx.closePath();
    ctx.fillStyle = l.col + '30';
    ctx.fill();
    // the CAD look of the plan drops translucent tinted fills (render.js «CAD display shim»), so every level also has its outline in its colour
    ctx.strokeStyle = l.col + (i === 0 ? '90' : 'e0');
    ctx.lineWidth = i === 3 ? 1.4 : 1;
    ctx.stroke();
  }
  if (o && (o.sel || o.hover)) {
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = 'rgba(255,120,60,.8)';
    ctx.beginPath();
    const a = z.g.dir,
      h = (z.g.fov * Math.PI) / 360,
      ir = camData(e).ir * 1000 * view.k;
    ctx.arc(s.x, s.y, ir, a - h, a + h);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}
/** Rows of the panel of a camera: the field of view, the distances of the DORI levels, the power, the Wi-Fi level at its place. */
function camRows(e) {
  const c = camData(e),
    g = camGeom(e);
  const f1 = v => v.toFixed(1).replace('.', ',');
  let h = cR('Угол обзора', `${f1(g.fov)}° по горизонтали, ${f1(g.v)}° по вертикали`);
  h += cR('Разрешение', `${c.res[0]} × ${c.res[1]}`);
  for (const l of g.levels) h += cR(`${l.n} (${l.px} px/м)`, `до ${f1(l.d)} м`);
  if (g.near > 0) h += cR('Мёртвая зона у стены', `до ${f1(g.near / 1000)} м по полу`);
  h += cR('ИК-подсветка', `до ${c.ir} м, ${c.ip}`);
  h += cR('Поток', `${camKbps(e)} кбит/с`);
  if (e.link === 'wifi' && c.wifi) {
    const v = camWifiLevel(e);
    h += cR('Wi-Fi в месте камеры', v == null ? 'нет источников' : `${dBm(v)}`);
  }
  return h;
}
/** Rows of the panel of a recorder: channels, bandwidth, the archive. */
function nvrRows(e) {
  const G = netGraph(),
    L = nvrLoad(G, e);
  const days = Number.isFinite(L.days)
    ? `${(Math.floor(L.days * 10) / 10).toFixed(1).replace('.', ',')} сут`
    : 'нет камер';
  return (
    cR('Каналы', `<b class="${L.cams.length > L.ch ? 'bad' : 'ok'}">${L.cams.length} из ${esc(L.ch)}</b>`) +
    cR(
      'Входящий поток',
      `<b class="${L.mbps > L.inMbps ? 'bad' : 'ok'}">${esc(L.mbps.toFixed(1).replace('.', ','))} из ${esc(L.inMbps)} Мбит/с</b>`
    ) +
    cR('Диски', `${L.hdd} × ${e.hddTb} ТБ = ${L.tb} ТБ`) +
    cR(
      'Архив',
      `<b class="${L.days < nvrDays(e) ? 'bad' : 'ok'}">${esc(days)}</b> при записи без пауз (нужно ${esc(nvrDays(e))} сут)`
    )
  );
}
XT.net = {
  layer: 'Слаботочка',
  net: 'low',
  prims: e => {
    const r = netR(e);
    const q = [P(e.p.x - r, e.p.y - r), P(e.p.x + r, e.p.y - r), P(e.p.x + r, e.p.y + r), P(e.p.x - r, e.p.y + r)];
    return q.map((a, i) => ({ t: 's', a, b: q[(i + 1) % 4] }));
  },
  dist: (e, p) => (dist(e.p, p) <= netR(e) ? -0.4 : null),
  keys: e => [{ p: e.p, k: 'ins' }],
  sample: e => [e.p],
  map(n, e, f, dA) {
    n.p = f(e.p);
    n.rot = (e.rot || 0) + dA;
  },
  grips: (e, set) => [{ p: e.p, apply: set((n, p) => (n.p = p)) }],
  draw(e, color, o, ghost) {
    const s = w2s(e.p);
    const r = Math.max(8, Math.min(15, 150 * view.k));
    const col = ghost ? C.ghost : o && o.sel ? C.sel : '#62c7f0';
    ctx.save();
    if (e.kind === 'cam') drawCamZone(e, s, o);
    if (!ghost && o && (o.sel || o.hover) && e.kind !== 'cam')
      for (const b of netBands(e)) {
        ctx.strokeStyle = 'rgba(98,199,240,.45)';
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.arc(s.x, s.y, netReach(e, b) * 1000 * view.k, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);
        break;
      }
    netGlyph(e, s, r, col);
    if (!ghost && view.k > 0.04) {
      ctx.fillStyle = col;
      ctx.font = `10px ${TFONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(
        `${NET_KINDS[e.kind].ab}${e.label ? ' · ' + e.label : ''}${e.pwr === 'poe' ? ' · PoE' : ''}`,
        s.x,
        s.y + r + 2
      );
    }
    ctx.restore();
  },
  k3: e => [e.p, e.rot, e.z, e.kind, e.model, e.mount, e.kind === 'router' ? netModelsKey() : 0, camZoneKey(e)],
  build3: e => netMesh(e),
  name: e => NET_KINDS[e.kind].n,
  group: e => `${NET_KINDS[e.kind].n}: ${netModel(e).n}`,
  panel(e) {
    const K = NET_KINDS[e.kind],
      m = netModel(e);
    const radio = m.b.length > 0;
    const groups = [
      [
        'Оборудование',
        K.ab,
        [
          ['Модель', 'model', 's', modelsOf(e.kind)],
          ['Метка (на плане)', 'label', 't'],
          ...(e.kind === 'mesh'
            ? [
                [
                  'Связь с основным узлом',
                  'link',
                  's',
                  [
                    ['wifi', 'по Wi-Fi'],
                    ['cable', 'кабелем']
                  ]
                ]
              ]
            : [])
        ]
      ],
      ...(e.kind === 'cam' ? [camGroup(e, m)] : []),
      ...(e.kind === 'nvr'
        ? [
            [
              'Запись',
              `${nvrData(e).ch} кан.`,
              [
                ['Дисков, шт', 'hdd', 'n'],
                ['Ёмкость диска, ТБ', 'hddTb', 'n'],
                ['Глубина архива, сут', 'days', 'n']
              ]
            ]
          ]
        : []),
      [
        'Установка',
        NET_MOUNT[e.mount] || '',
        [
          ['Крепление', 'mount', 's', K.mounts.map(k => [k, NET_MOUNT[k]])],
          ['Высота центра от пола, мм', 'z', 'n'],
          ['Поворот, °', 'rotd', 'n'],
          ...(e.kind !== 'lvpanel'
            ? [['Питание', 'pwr', 's', [['outlet', 'от розетки'], ...(m.poe ? [['poe', 'PoE по кабелю']] : [])]]]
            : [])
        ]
      ]
    ];
    if (radio)
      groups.splice(1, 0, [
        'Радио',
        e.std ? NET_STD[e.std] : '',
        [
          ['Стандарт', 'std', 's', Object.entries(NET_STD)],
          ...m.b.map(b => [`Диапазон ${BANDS[b].n}`, b === 2.4 ? 'b24' : b === 5 ? 'b5' : 'b6', 'b']),
          ['Мощность передатчика, дБм', 'tx', 'n'],
          ['Усиление антенны, дБи', 'gain', 'n'],
          ['Канал 2,4 ГГц', 'ch24', 's', ['auto', 1, 6, 11].map(v => [v, v === 'auto' ? 'авто' : v])],
          [
            'Канал 5 ГГц',
            'ch5',
            's',
            ['auto', 36, 40, 44, 48, 149, 153, 157, 161].map(v => [v, v === 'auto' ? 'авто' : v])
          ]
        ]
      ]);
    return (
      xGroups(e, groups) +
      infoRows(e) +
      (e.kind === 'repeater'
        ? cR(
            '',
            'Репитер принимает сигнал лучшего источника и работает, если приём не хуже −70 дБм; скорость за ним примерно вдвое ниже.'
          )
        : '')
    );
  },
  fields: () => [],
  action(e, a) {
    if (a !== 'moverelay') return;
    const sp = netRelaySpot(e);
    if (!sp) return;
    tx('Переставить репитер', t => t.patch(e.id, { p: sp.p, rot: sp.rot, mount: sp.mount, z: sp.z }));
  },
  onSet(e, p) {
    if (p === 'model') {
      const d = netDefaults(e.kind, e.model);
      for (const k of ['std', 'b24', 'b5', 'b6', 'tx', 'gain', 'pwr']) e[k] = d[k];
      if (e.kind === 'cam') for (const k of ['lens', 'fov', 'kbps', 'link']) e[k] = d[k];
      if (e.kind === 'nvr') e.hdd = Math.min(+e.hdd || 1, nvrData(e).hdd);
    }
    if (p === 'lens' && e.kind === 'cam') {
      e.lens = +e.lens || 0;
      e.fov = camData(e).lenses[e.lens][1];
    }
    if (p === 'link' && e.kind === 'cam' && e.link === 'wifi' && !camData(e).wifi) e.link = 'lan';
    if (p === 'mount') {
      const K = NET_KINDS[e.kind];
      e.z = e.mount === 'ceil' ? (S.ceil || 2700) - netModel(e).h / 2 : (K.z[e.mount] ?? e.z);
    }
    if (e.pwr === 'poe' && !netModel(e).poe) e.pwr = 'outlet';
  },
  spec(e, put) {
    const T = 'Сеть и Wi-Fi';
    const m = netModel(e);
    put(T, 'm' + e.model, { name: m.n, u: 'шт' }, r => {
      r.q++;
      r.ids.push(e.id);
    });
    // video surveillance: a bracket / a box for a camera, disks for a recorder
    if (e.kind === 'cam') {
      const f = camData(e).form;
      put(
        T,
        'cam-box' + f,
        {
          name:
            f === 'dome'
              ? 'Монтажная коробка для купольной камеры'
              : f === 'ptz'
                ? 'Кронштейн настенный для PTZ-камеры'
                : 'Кронштейн для цилиндрической камеры с монтажной коробкой',
          u: 'шт'
        },
        r => {
          r.q++;
          r.ids.push(e.id);
        }
      );
    }
    if (e.kind === 'nvr' && +e.hdd > 0)
      put(T, 'hdd' + e.hddTb, { name: `Жёсткий диск для видеонаблюдения, ${e.hddTb} ТБ`, u: 'шт' }, r => {
        r.q += +e.hdd;
        r.ids.push(e.id);
      });
    // a patch cord between devices that stand next to each other (counted once per pair)
    for (const n of query('net'))
      if (n.id > e.id && n.p && dist(n.p, e.p) < LINK_R)
        put(T, 'patch05', { name: 'Патч-корд RJ45 cat.6, 0,5 м', u: 'шт' }, r => {
          r.q++;
          r.ids.push(e.id);
        });
  }
};

/** Command of a kind: a click puts the device (at the wall or the ceiling); [Потолок/Стена/Стол/Модель] set the way. */
function mkNet(kind) {
  const K = NET_KINDS[kind];
  const ms = modelsOf(kind);
  let want = null,
    mi = 0;
  const full = p => {
    const d = netDefaults(kind, ms[mi][0]);
    return { ...d, ...netPlace(kind, p, want, d.model) };
  };
  return {
    name: kind,
    prompt: () =>
      `${K.n}: щёлкните ${K.snap ? 'у стены' : kind === 'ap' ? 'в помещении (потолок) или у стены' : 'в помещении'} [${K.mounts.includes('ceil') ? 'Потолок/' : ''}Стена/Стол/Модель: ${ms[mi][1]}]:`,
    onInput(s) {
      if (kw(s, 'п', 'потолок', 'ceil')) want = 'ceil';
      else if (kw(s, 'с', 'стена', 'wall')) want = 'wall';
      else if (kw(s, 'ст', 'стол', 'desk')) want = 'desk';
      else if (kw(s, 'м', 'модель', 'model')) mi = (mi + 1) % ms.length;
      else return false;
      return true;
    },
    onPoint(p) {
      const e = full(p);
      ensureLayer('Слаботочка');
      tx('Сетевое оборудование', t => t.add(e));
      log(`${K.n}: ${NET_MODELS[e.model].n}`);
    },
    preview(c) {
      drawEnt(full(c), 'ghost');
    }
  };
}
const NET_ICON = {
  wap: '<circle cx="10" cy="14" r="1.3"/><path d="M5.5 11a6.4 6.4 0 0 1 9 0M3 8.5a10 10 0 0 1 14 0"/>',
  router: '<rect x="3" y="12" width="14" height="4" rx="1"/><path d="M6 12V6M10 12V4M14 12V6"/>',
  mesh: '<ellipse cx="10" cy="15" rx="4" ry="1.6"/><path d="M6 15V8a4 1.6 0 0 1 8 0v7"/><path d="M7 5a4.2 4.2 0 0 1 6 0"/>',
  repeater:
    '<rect x="6" y="5" width="8" height="9" rx="1.5"/><path d="M8 14v3M12 14v3M3.5 4a8 8 0 0 1 0 6M16.5 4a8 8 0 0 0 0 6"/>',
  ont: '<rect x="3" y="6" width="14" height="9" rx="1.5"/><path d="M6 9h.01M9 9h.01M12 9h.01"/><path d="M10 15v3"/>',
  netsw: '<rect x="2" y="7" width="16" height="7" rx="1"/><path d="M5 10v2M8 10v2M11 10v2M14 10v2"/>',
  lvpanel: '<rect x="4" y="3" width="12" height="14" rx="1"/><path d="M4 8h12M4 13h12M13 15.5h.01"/>',
  cctv: '<path d="M3 7h9a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H3z"/><path d="M14 9l4-2v7l-4-2M7 14v3M5 17h4"/>',
  nvr: '<rect x="2" y="6" width="16" height="8" rx="1"/><circle cx="14" cy="10" r="1.6"/><path d="M5 9h5M5 11h3"/>'
};
const NET_DEFS = [
  [
    'wap',
    'ap',
    'ТОЧКАДОСТУПА',
    ['ap', 'accesspoint', 'wifi', 'вайфай', 'точкадоступа'],
    'Точка доступа Wi-Fi: потолочная или настенная, питание PoE',
    'Точка доступа: щелчок — на потолке (по умолчанию) или у стены ([Стена]). Модель — [Модель]; диапазоны, мощность, канал и питание — в свойствах. Источник сигнала для «Покрытия Wi-Fi».'
  ],
  [
    'router',
    'router',
    'РОУТЕР',
    ['router', 'роутер'],
    'Wi-Fi роутер: на полке или на стене',
    'Роутер: щелчок — на полке или столе, [Стена] — на стене. Модель — [Модель]. Для интернета соедините кабелем (ЛАН) с модемом / ONT.'
  ],
  [
    'mesh',
    'mesh',
    'МЕШ',
    ['mesh', 'меш'],
    'Mesh-модуль: на полке, на стене или в розетку',
    'Mesh-модуль: щелчок — на полке; [Стена] — на стене. Связь с основным узлом — по Wi-Fi или кабелем (в свойствах).'
  ],
  [
    'repeater',
    'repeater',
    'РЕПИТЕР',
    ['repeater', 'репитер', 'повторитель', 'extender'],
    'Репитер Wi-Fi: вставляется в розетку',
    'Репитер: щелчок у стены — в розетку (высота 300 мм). Ставьте там, где сигнал источника ещё не хуже −70 дБм, иначе скорость упадёт.'
  ],
  [
    'ont',
    'ont',
    'МОДЕМ',
    ['ont', 'модем', 'онт', 'ввод'],
    'Модем / ONT — ввод провайдера',
    'Модем / ONT: щелчок у стены. Сюда приходит кабель провайдера; к нему кабелем (ЛАН) подключается роутер.'
  ],
  [
    'netsw',
    'switch',
    'КОММУТАТОР',
    ['netswitch', 'коммутатор', 'poe', 'свитч'],
    'Коммутатор (с PoE для точек доступа)',
    'Коммутатор: щелчок у стены. Модель с PoE питает точки доступа по кабелю (ЛАН).'
  ],
  [
    'cctv',
    'cam',
    'ВИДЕОКАМЕРА',
    ['cctv', 'видеокамера', 'ipcam', 'видеонаблюдение'],
    'Камера видеонаблюдения: купольная, цилиндрическая, PTZ',
    'Камера: щелчок у стены (по умолчанию на высоте 2500 мм) или [Потолок]. Модель — [Модель]; угол, наклон и поворот — в свойствах. Зона обзора с тенью от стен и плотностью пикселей — на плане. Питание PoE или от розетки; кабель (ЛАН) — до коммутатора или регистратора.'
  ],
  [
    'nvr',
    'nvr',
    'РЕГИСТРАТОР',
    ['nvr', 'регистратор', 'видеорегистратор'],
    'Видеорегистратор (каналы, диски, PoE-порты)',
    'Видеорегистратор: щелчок на столе или [Стена]. Кабелями (ЛАН) подключите камеры — в свойствах каналы, поток и глубина архива.'
  ],
  [
    'lvpanel',
    'lvpanel',
    'СЛАБОТОЧКАЩИТ',
    ['lvpanel', 'слаботочка', 'слаботочныйщит', 'медиаконвертер'],
    'Слаботочный щит (встраиваемый, ввод, коммутатор, роутер)',
    'Слаботочный щит: щелчок у стены (ниша на высоте 1500 мм). Обычно здесь сходятся кабели сети.'
  ]
];
defineTools(
  Object.fromEntries(
    NET_DEFS.map(([id, kind, t, a, title, help]) => [
      id,
      { command: { t, m: () => mkNet(kind), a }, title: `${title} · ${t}`, icon: NET_ICON[id], help }
    ])
  )
);
