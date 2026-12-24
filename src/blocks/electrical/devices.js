/**
 * blocks/electrical/devices
 *
 * Modular wiring devices: mechanisms, back boxes, the block panel, keys of switches.
 */
import { migrate } from '../../app/migrate.js';
import { S, view, visible } from '../../core/document.js';
import { TAU, TFONT, ctx } from '../../core/env.js';
import { add, clamp, mul } from '../../core/geom.js';
import { byId } from '../building/index.js';
import { backboxRecs } from '../catalog/index.js';
import { DEVK } from '../routing/index.js';
import { cGrp, cR, esc, xRows } from '../uikit/index.js';
import { devTag, pathPoly, seg, w2s } from '../view2d/index.js';
import { boxMarkOf, devBackbox } from './backboxes.js';
import { btFrom, btLeave, btOnSet, btPanel } from './bticino.js';
import { SERIES, blkNorm, blkSeriesRows, defBlk, framePal, serKey } from './device-series.js';
import { mech44Art } from './frame-models.js';
import { defVers, mechRec, mechVersions, postVersions, unMono } from './mech-models.js';
import { isLight, lightKeyOf, switchKeys } from './wiring.js';

/* ---------- modular wiring devices: frame + mechanisms + back boxes ---------- */
/** What a post is connected to: the name and the cable (the row «Подключение» of the panel). */
const PORTS = {
  pw: '230 В: L, N, PE',
  sw: '230 В: L и линии к светильникам',
  mot: '230 В: L, N и линии «вверх» / «вниз» к приводу',
  lan: 'витая пара (UTP), 8 жил',
  tel: 'телефон (UTP), 4 жилы',
  tv: 'коаксиальный кабель 75 Ом',
  hdmi: 'кабель HDMI (разъёмы А-А)',
  audio: 'акустический кабель, 2 жилы'
};
/** Kinds of posts: n — the name, f — socket / switch / any, weak — no 230 V in it, port — what it is connected to (PORTS). */
export const MODK = {
  s: { n: 'Розетка 2К+З', f: 'socket', port: ['pw'] },
  su: { n: 'Розетка 2К+З с USB', f: 'socket', port: ['pw'] },
  sc: { n: 'Розетка 2К+З с крышкой IP44', f: 'socket', port: ['pw'] },
  s32: { n: 'Розетка силовая 32 А', f: 'socket', port: ['pw'] },
  usb: { n: 'Розетка USB (зарядная)', f: 'socket', port: ['pw'] },
  tv: { n: 'Розетка ТВ', f: 'socket', weak: 1, port: ['tv'] },
  rj: { n: 'Розетка RJ45', f: 'socket', weak: 1, port: ['lan'] },
  rj2: { n: 'Розетка 2×RJ45', f: 'socket', weak: 1, port: ['lan', 'lan'] },
  tvrj: { n: 'Розетка ТВ + RJ45', f: 'socket', weak: 1, port: ['tv', 'lan'] },
  tel: { n: 'Розетка телефонная RJ11', f: 'socket', weak: 1, port: ['tel'] },
  hdmi: { n: 'Розетка HDMI', f: 'socket', weak: 1, port: ['hdmi'] },
  rjh: { n: 'Розетка RJ45 + HDMI', f: 'socket', weak: 1, port: ['lan', 'hdmi'] },
  audio: { n: 'Аудиорозетка', f: 'socket', weak: 1, port: ['audio'] },
  ks1: { n: 'Накладка Keystone, 1 место', f: 'socket', weak: 1, port: ['lan'] },
  ks2: { n: 'Накладка Keystone, 2 места', f: 'socket', weak: 1, port: ['lan', 'lan'] },
  sw1: { n: 'Выключатель 1-клавишный', f: 'switch', port: ['sw'] },
  sw2: { n: 'Выключатель 2-клавишный', f: 'switch', port: ['sw'] },
  sw3: { n: 'Выключатель 3-клавишный', f: 'switch', port: ['sw'] },
  swp: { n: 'Переключатель проходной', f: 'switch', port: ['sw'] },
  swx: { n: 'Переключатель перекрёстный', f: 'switch', port: ['sw'] },
  swp2: { n: 'Переключатель проходной 2-клавишный', f: 'switch', port: ['sw'] },
  swx2: { n: 'Переключатель перекрёстный 2-клавишный', f: 'switch', port: ['sw'] },
  dim: { n: 'Светорегулятор', f: 'switch', port: ['sw'] },
  btn: { n: 'Кнопка (звонок / импульсное реле)', f: 'switch', port: ['sw'] },
  btn2: { n: 'Кнопка 2-клавишная', f: 'switch', port: ['sw'] },
  shut: { n: 'Выключатель жалюзи', f: 'switch', port: ['mot'] },
  card: { n: 'Выключатель карточный', f: 'switch', port: ['sw'] },
  therm: { n: 'Терморегулятор тёплого пола', f: 'switch', port: ['pw'] },
  cable: { n: 'Вывод кабеля', f: 'any' },
  adap: { n: 'Адаптер 45 × 45', f: 'any' },
  blank: { n: 'Заглушка', f: 'any' }
};
/** Groups of the list of the posts. */
export const modGroup = v =>
  v.f === 'switch' ? 'Выключатели и управление' : v.f === 'any' ? 'Прочее' : v.weak ? 'Слаботочные' : 'Розетки 230 В';
export const DEF_MODS = {
  sock1: ['s'],
  sock2: ['s', 's'],
  sockIP: ['sc'],
  sock32: ['s32'],
  sockUSB: ['su'],
  tv: ['tv'],
  rj45: ['rj'],
  sw1: ['sw1'],
  sw2: ['sw2'],
  swp: ['swp'],
  swp2: ['swp2'],
  swx: ['swx'],
  dim: ['dim']
};
/** Choices of the property «Подрозетник»: by the wall, the boxes of the library, a surface mounted block. */
export const boxChoices = () => [
  ['auto', 'По стене (авто)'],
  ...backboxRecs().map(r => [r.meta.mark, r.meta.label]),
  ['none', 'Без подрозетника (накладной монтаж)']
];
/** Rows of the panel about the mechanism of the sockets: the version (the terminals, the shutters) or the remark that its shape is taken from another series. */
function mechRows(e, b) {
  const V = mechVersions(b),
    rec = postMods(e).map(mechRec).find(Boolean);
  if (V.length) return xRows(e, [['Исполнение розеток', 'blk.term', 's', [['', 'не указано'], ...V]]]);
  return rec && serKey(b) !== 'atlas' ? cR('Механизм розетки', 'форма по AtlasDesign') : '';
}
/** Rows of the panel with the lights of every key of a block and the list to give it one more. */
export function keyRows(e) {
  let rows = '';
  const ks = switchKeys(e);
  if (ks.length) {
    const lights = S.ents.filter(l => isLight(l) && visible(l));
    for (const k of ks) {
      const own = lights.filter(l => {
        const a = lightKeyOf(l);
        return a && a.dev === e.id && a.key === k.id;
      });
      rows += cR(
        `↳ ${esc(k.name)}`,
        `<span class="hint" style="display:block;margin-bottom:3px">${own.length ? own.map(l => '№' + l.id + ' ' + esc((DEVK[l.kind] || {}).n || '')).join(', ') : 'не подключена'}</span><select data-lk="${esc(e.id)}|${esc(k.id)}"><option value="">+ назначить светильник…</option>${lights
          .filter(l => !own.includes(l))
          .map(
            l =>
              `<option value="${esc(l.id)}">№${esc(l.id)} · ${esc((DEVK[l.kind] || {}).n || '')}${lightKeyOf(l) ? ' (сейчас: №' + lightKeyOf(l).dev + ' ' + esc(keyName(byId(lightKeyOf(l).dev), lightKeyOf(l).key)) + ')' : ''}</option>`
          )
          .join('')}</select>`
      );
    }
  }
  return rows;
}
export function blkPanel(e) {
  if (serKey(e.blk) === 'bt') return btPanel(e);
  const b = blkNorm(e.blk);
  const n = Math.max(1, b.posts | 0);
  const kinds = Object.entries(MODK).map(([k, v]) => [k, v.n, modGroup(v)]);
  let rows = '';
  for (let i = 0; i < n; i++) {
    const V = postVersions(b, i),
      port = (MODK[b.mods[i]] || {}).port || [],
      ip = mech44Art(b, b.mods[i]);
    rows += xRows(e, [[`Пост ${i + 1}`, 'blk.mods.' + i, 's', kinds]]);
    if (ip != null) rows += cR('↳ артикул IP44', ip || 'нет: механизмы IP20 в эту рамку не ставятся');
    else if (V.length) rows += xRows(e, [['↳ артикул', 'blk.vers.' + i, 's', [['', 'не указан'], ...V]]]);
    if (port.length) rows += cR('↳ подключение', [...new Set(port)].map(p => PORTS[p]).join('; '));
  }
  rows += keyRows(e);
  const bx = devBackbox(e);
  return cGrp(
    'Блок: рамка и механизмы',
    `${n}-пост. · ${b.orient === 'v' ? 'верт.' : 'гор.'}`,
    xRows(e, [
      [
        'Постов в рамке',
        'blk.posts',
        's',
        [
          [1, '1'],
          [2, '2'],
          [3, '3'],
          [4, '4'],
          [5, '5']
        ]
      ],
      [
        'Ориентация',
        'blk.orient',
        's',
        [
          ['h', 'горизонтально'],
          ['v', 'вертикально']
        ]
      ],
      ['Серия', 'blk.series', 's', SERIES.map(s => [s, s])]
    ]) +
      blkSeriesRows(e) +
      rows +
      mechRows(e, b) +
      xRows(e, [['Подрозетник', 'blk.box', 's', boxChoices()]]) +
      cR('Принят', esc(bx ? bx.name.replace('Подрозетник ', '') : 'без подрозетника')) +
      (n > 1 && bx ? cR('Подрозетники', `${n} шт, сцеплены замками, шаг ${bx.meta.pitch} мм`) : '')
  );
}
/** Called by the property forms after a `blk.*` field of a socket/switch block was edited. */
export function onBlockFieldSet(e, p, v) {
  const b = e.blk;
  if (p === 'blk.series' && serKey(b) === 'bt') return btFrom(e);
  if (serKey(b) === 'bt') return btOnSet(e, p, v);
  if (p === 'blk.series' && b.inst) btLeave(e);
  if (p === 'blk.posts') {
    const n = +v;
    b.posts = n;
    // a new post repeats the last one with its version
    for (let i = b.mods.length; i < n; i++) {
      b.mods.push(b.mods[i - 1] || 'blank');
      if (b.vers && b.vers[i - 1]) b.vers[i] = b.vers[i - 1];
    }
    b.mods.length = n;
    for (const i of Object.keys(b.vers || {})) if (+i >= n) delete b.vers[i];
    unMono(b);
  }
  if (p.startsWith('blk.mods.')) {
    // another mechanism — its first article
    const i = p.slice(9),
      d = defVers([v], b)[0];
    b.vers = { ...b.vers };
    if (d) b.vers[i] = d;
    else delete b.vers[i];
  }
  if (p === 'blk.frame') b.fcol = 'как механизм';
  if (p === 'blk.series') {
    b.fcol = 'как механизм';
    if (serKey(b) !== 'gal') b.fmat = 'plastic';
  }
  if (p === 'blk.fmat') b.fcol = b.fmat === 'plastic' ? 'как механизм' : Object.keys(framePal(b))[0];
  if (p === 'blk.frameCol') b.fcol = 'свой';
  blkNorm(b);
}

/* ---------- multi-post blocks — each post is its own socket / switch (keys bindable) ---------- */
export const MOD2K = {
  s: 'sock1',
  su: 'sockUSB',
  sc: 'sockIP',
  s32: 'sock32',
  tv: 'tv',
  rj: 'rj45',
  rj2: 'rj45',
  sw1: 'sw1',
  sw2: 'sw2',
  swp: 'swp',
  swp2: 'swp2',
  swx: 'swx',
  swx2: 'swx2',
  usb: 'usb',
  tvrj: 'tvrj',
  tel: 'tel',
  hdmi: 'hdmi',
  rjh: 'rjh',
  audio: 'audio',
  ks1: 'rj45',
  ks2: 'rj45',
  sw3: 'sw3',
  btn2: 'sw2',
  shut: 'shut',
  card: 'card',
  cable: 'cable',
  adap: 'adap',
  dim: 'dim',
  btn: 'sw1',
  therm: 'dim',
  blank: 'blank'
};
export const postMods = d => (!d ? [] : d.blk ? d.blk.mods.slice(0, Math.max(1, d.blk.posts | 0)) : [d.kind]);
export const modF = m => (MODK[m] || {}).f || (DEVK[m] || {}).f || '';
export const hasSock = d => postMods(d).some(m => modF(m) === 'socket');
export function keyName(d, id) {
  const k = switchKeys(d).find(x => x.id === id);
  return k ? k.name : 'кл.' + id;
}
export function drawBlkPosts(e, G_) {
  const { p, s, f, r, col } = G_;
  const mods = postMods(e);
  const n = mods.length;
  const sp = 1.55 * r;
  const lightsOf = new Map();
  for (const l of S.ents)
    if (isLight(l)) {
      const a = lightKeyOf(l);
      if (a && a.dev === e.id) lightsOf.set(a.key, (lightsOf.get(a.key) || 0) + 1);
    }
  const keysBy = switchKeys(e);
  // frame of the block
  const x0 = (-n * sp) / 2,
    x1 = (n * sp) / 2;
  const Lb = (u, v) => add(add(p, mul(s, u)), mul(f, v));
  ctx.save();
  ctx.globalAlpha *= 0.55;
  ctx.setLineDash([4, 3]);
  pathPoly([Lb(x0, 0.05 * r), Lb(x1, 0.05 * r), Lb(x1, 2.05 * r), Lb(x0, 2.05 * r)]);
  ctx.stroke();
  ctx.restore();
  mods.forEach((m, i) => {
    const u0 = (i - (n - 1) / 2) * sp;
    const L = (u, v) => Lb(u0 + u, v);
    const arcW = (c, rad, a0, a1, nn = 16) =>
      Array.from({ length: nn + 1 }, (_, j) => {
        const t = a0 + ((a1 - a0) * j) / nn;
        return add(add(c, mul(s, Math.cos(t) * rad)), mul(f, Math.sin(t) * rad));
      });
    const circ = (c, rad, fill) => {
      pathPoly(arcW(c, rad, 0, TAU, 20));
      fill ? ctx.fill() : ctx.stroke();
    };
    const stem = (c, a, len, tick) => {
      const dir = add(mul(s, Math.cos(a)), mul(f, Math.sin(a)));
      const a0 = add(c, mul(dir, 0.3 * r)),
        b = add(c, mul(dir, len));
      seg(a0, b);
      if (tick) {
        const tn = add(mul(s, Math.cos(a - (Math.PI / 2) * tick)), mul(f, Math.sin(a - (Math.PI / 2) * tick)));
        seg(b, add(b, mul(tn, 0.28 * r)));
      }
    };
    const k = MOD2K[m] || m;
    const F = modF(m);
    if (F === 'socket') {
      const c = L(0, 0);
      pathPoly(arcW(c, 0.6 * r, 0, Math.PI), false);
      if (k === 'sockIP') {
        ctx.closePath();
        ctx.fill();
      } else ctx.stroke();
      seg(L(-0.6 * r, 0), L(0.6 * r, 0));
      const st = k === 'sock32' ? [-0.35, 0, 0.35] : [0];
      for (const uu of st) seg(L(uu * r, 0.6 * r), L(uu * r, 1.25 * r));
      if (!(MODK[m] || {}).weak && k !== 'sockUSB' && k !== 'usb') seg(L(-0.42 * r, 1.25 * r), L(0.42 * r, 1.25 * r));
      if (k === 'usb') {
        // charging sockets only: the port without the bar of an outlet, crossed inside
        pathPoly([L(-0.2 * r, 1.25 * r), L(0.2 * r, 1.25 * r), L(0.2 * r, 1.65 * r), L(-0.2 * r, 1.65 * r)]);
        ctx.stroke();
        seg(L(-0.1 * r, 1.45 * r), L(0.1 * r, 1.45 * r));
      }
      if (k === 'sockUSB') {
        pathPoly([L(-0.2 * r, 1.25 * r), L(0.2 * r, 1.25 * r), L(0.2 * r, 1.6 * r), L(-0.2 * r, 1.6 * r)]);
        ctx.stroke();
      }
      // the low-current ports: a circle — TV, a triangle — RJ45, a small square — RJ11, a trapezium — HDMI, two circles — audio
      const tri = u => {
        pathPoly([L((u - 0.24) * r, 1.25 * r), L((u + 0.24) * r, 1.25 * r), L(u * r, 1.7 * r)]);
        ctx.stroke();
      };
      const trap = u => {
        pathPoly([
          L((u - 0.3) * r, 1.25 * r),
          L((u + 0.3) * r, 1.25 * r),
          L((u + 0.17) * r, 1.55 * r),
          L((u - 0.17) * r, 1.55 * r)
        ]);
        ctx.stroke();
      };
      if (k === 'tv') circ(L(0, 1.45 * r), 0.2 * r);
      if (k === 'rj45') tri(0);
      if (k === 'hdmi') trap(0);
      if (k === 'tel') {
        pathPoly([L(-0.18 * r, 1.25 * r), L(0.18 * r, 1.25 * r), L(0.18 * r, 1.6 * r), L(-0.18 * r, 1.6 * r)]);
        ctx.fill();
      }
      if (k === 'tvrj' || k === 'rjh') {
        seg(L(-0.36 * r, 1.25 * r), L(0.36 * r, 1.25 * r));
        tri(-0.36);
        if (k === 'rjh') trap(0.36);
        else circ(L(0.36 * r, 1.45 * r), 0.2 * r);
      }
      if (k === 'audio') {
        circ(L(-0.2 * r, 1.42 * r), 0.16 * r);
        circ(L(0.2 * r, 1.42 * r), 0.16 * r);
      }
    } else if (F === 'switch') {
      const ks = keysBy.filter(x => x.post === i + 1);
      const used = ks.some(x => lightsOf.get(x.id));
      const c = L(0, 0.75 * r);
      circ(c, 0.26 * r, used);
      if (k === 'sw1' || k === 'dim' || k === 'card' || k === 'sw3') stem(c, Math.PI / 4, 0.95 * r, 1);
      if (k === 'sw2') {
        stem(c, Math.PI / 4, 0.95 * r, 1);
        stem(c, (Math.PI * 3) / 4, 0.95 * r, -1);
      }
      if (k === 'sw3') {
        stem(c, Math.PI / 2, 0.95 * r, 1);
        stem(c, (Math.PI * 3) / 4, 0.95 * r, -1);
      }
      if (k === 'shut') {
        // the arrows «up» and «down»
        for (const [u, d] of [
          [-0.45, 1],
          [0.45, -1]
        ]) {
          const v = 1.3;
          seg(L(u * r, (v - 0.3) * r), L(u * r, (v + 0.3) * r));
          seg(L(u * r, (v + d * 0.3) * r), L((u - 0.13) * r, (v + d * 0.08) * r));
          seg(L(u * r, (v + d * 0.3) * r), L((u + 0.13) * r, (v + d * 0.08) * r));
        }
      }
      if (k === 'card') {
        pathPoly([L(-0.5 * r, 1.15 * r), L(-0.1 * r, 1.15 * r), L(-0.1 * r, 1.75 * r), L(-0.5 * r, 1.75 * r)]);
        ctx.stroke();
      }
      if (k === 'swp') {
        stem(c, Math.PI / 4, 0.95 * r, 1);
        stem(c, (-Math.PI * 3) / 4, 0.75 * r, 1);
      }
      if (k === 'swp2') {
        stem(c, Math.PI / 4, 0.95 * r, 1);
        stem(c, (Math.PI * 3) / 4, 0.95 * r, -1);
        stem(c, (-Math.PI * 3) / 4, 0.75 * r, 1);
        stem(c, -Math.PI / 4, 0.75 * r, -1);
      }
      if (k === 'swx' || k === 'swx2') {
        stem(c, Math.PI / 4, 0.95 * r, 1);
        stem(c, (-Math.PI * 3) / 4, 0.75 * r, 1);
        stem(c, (Math.PI * 3) / 4, 0.95 * r, -1);
        stem(c, -Math.PI / 4, 0.75 * r, -1);
        if (k === 'swx2') circ(c, 0.42 * r);
      }
      if (k === 'dim') seg(L(-0.45 * r, 0.35 * r), L(0.45 * r, 1.15 * r));
      seg(L(0, 0.05 * r), L(0, 0.49 * r));
    } else if (k === 'cable') {
      // an outlet of a cable: a circle on the wall and the free end
      circ(L(0, 0.35 * r), 0.3 * r);
      seg(L(0, 0.65 * r), L(0, 1.45 * r));
      circ(L(0, 1.55 * r), 0.1 * r, true);
    } else if (k === 'adap') {
      pathPoly([L(-0.35 * r, 0.2 * r), L(0.35 * r, 0.2 * r), L(0.35 * r, 0.9 * r), L(-0.35 * r, 0.9 * r)]);
      ctx.stroke();
    } else {
      seg(L(-0.3 * r, 0.3 * r), L(0.3 * r, 0.9 * r));
      seg(L(0.3 * r, 0.3 * r), L(-0.3 * r, 0.9 * r));
    }
    if (r * view.k > 10) {
      const q = w2s(L(0, -0.42 * r));
      ctx.font = `600 ${clamp(r * view.k * 0.3, 8, 11)}px ${TFONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = col;
      ctx.fillText(String(i + 1), q.x, q.y);
    }
  });
  devTag(e, col);
}

migrate.step(() => {
  for (const e of S.ents) if (e.type === 'dev' && !e.blk && DEF_MODS[e.kind]) e.blk = defBlk(e.kind);
}, 62);
// the kinds of a box named by the material of the wall → the marks of the library boxes
migrate.step(() => {
  for (const e of S.ents) if (e.type === 'dev' && e.blk && e.blk.box) e.blk.box = boxMarkOf(e.blk.box);
}, 97);
