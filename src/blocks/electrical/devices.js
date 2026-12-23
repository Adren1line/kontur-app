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
import { SERIES, blkNorm, blkSeriesRows, defBlk, framePal, serKey } from './device-series.js';
import { mechRec, mechVersions } from './mech-models.js';
import { isLight, lightKeyOf, switchKeys } from './wiring.js';

/* ---------- modular wiring devices: frame + mechanisms + back boxes ---------- */
export const MODK = {
  s: { n: 'Розетка 2К+З', f: 'socket' },
  su: { n: 'Розетка 2К+З с USB', f: 'socket' },
  sc: { n: 'Розетка 2К+З с крышкой IP44', f: 'socket' },
  s32: { n: 'Розетка силовая 32 А', f: 'socket' },
  tv: { n: 'Розетка ТВ', f: 'socket', weak: 1 },
  rj: { n: 'Розетка RJ45', f: 'socket', weak: 1 },
  rj2: { n: 'Розетка 2×RJ45', f: 'socket', weak: 1 },
  sw1: { n: 'Выключатель 1-клавишный', f: 'switch' },
  sw2: { n: 'Выключатель 2-клавишный', f: 'switch' },
  swp: { n: 'Переключатель проходной', f: 'switch' },
  swx: { n: 'Переключатель перекрёстный', f: 'switch' },
  swp2: { n: 'Переключатель проходной 2-клавишный', f: 'switch' },
  swx2: { n: 'Переключатель перекрёстный 2-клавишный', f: 'switch' },
  dim: { n: 'Светорегулятор', f: 'switch' },
  btn: { n: 'Кнопка (звонок / импульсное реле)', f: 'switch' },
  therm: { n: 'Терморегулятор тёплого пола', f: 'switch' },
  blank: { n: 'Заглушка', f: 'any' }
};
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
const boxChoices = () => [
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
export function blkPanel(e) {
  const b = blkNorm(e.blk);
  const n = Math.max(1, b.posts | 0);
  const allowed = Object.entries(MODK).filter(([k, v]) => v.f === 'any' || v.f === (DEVK[e.kind] || {}).f || true);
  let rows = '';
  for (let i = 0; i < n; i++)
    rows += cR(
      `Пост ${i + 1}`,
      `<select data-x="blk.mods.${i}">${allowed.map(([k, v]) => `<option value="${k}" ${b.mods[i] === k ? 'selected' : ''}>${esc(v.n)}</option>`).join('')}</select>`
    );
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
  if (p === 'blk.posts') {
    const n = +v;
    b.posts = n;
    while (b.mods.length < n) b.mods.push(b.mods[b.mods.length - 1] || 'blank');
    b.mods.length = n;
  }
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
      if (!(MODK[m] || {}).weak && k !== 'sockUSB') seg(L(-0.42 * r, 1.25 * r), L(0.42 * r, 1.25 * r));
      if (k === 'sockUSB') {
        pathPoly([L(-0.2 * r, 1.25 * r), L(0.2 * r, 1.25 * r), L(0.2 * r, 1.6 * r), L(-0.2 * r, 1.6 * r)]);
        ctx.stroke();
      }
      if (k === 'tv') circ(L(0, 1.45 * r), 0.2 * r);
      if (k === 'rj45') {
        pathPoly([L(-0.24 * r, 1.25 * r), L(0.24 * r, 1.25 * r), L(0, 1.7 * r)]);
        ctx.stroke();
      }
    } else if (F === 'switch') {
      const ks = keysBy.filter(x => x.post === i + 1);
      const used = ks.some(x => lightsOf.get(x.id));
      const c = L(0, 0.75 * r);
      circ(c, 0.26 * r, used);
      if (k === 'sw1' || k === 'dim') stem(c, Math.PI / 4, 0.95 * r, 1);
      if (k === 'sw2') {
        stem(c, Math.PI / 4, 0.95 * r, 1);
        stem(c, (Math.PI * 3) / 4, 0.95 * r, -1);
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
