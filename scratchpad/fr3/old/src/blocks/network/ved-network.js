/**
 * blocks/network/ved-network
 *
 * Source of ведомостей «Слаботочка и сеть»: сетевое оборудование (type net), розетки данных и ТВ, сетевые кабели (type netline).
 */
import { DEVK } from '../routing/index.js';
import { vedSource, vedSymEnt } from '../spec/index.js';

vedSource('low-devices', {
  cat: 'low',
  name: 'Слаботочные точки и сетевое оборудование',
  hint: 'Розетки RJ45 и ТВ, сетевое оборудование и длина сетевых кабелей',
  filters: ['lv', 'room'],
  cols: [
    { key: 'sym', title: 'Обозн.', kind: 'sym', w: 9, al: 'c' },
    { key: 'name', title: 'Наименование', kind: 't', w: 50 },
    { key: 'kind', title: 'Вид', kind: 't', w: 20 },
    { key: 'room', title: 'Помещение', kind: 't', w: 26 },
    { key: 'len', title: 'Длина, м', kind: 'n', dec: 1, w: 12, agg: 'sum' },
    { key: 'q', title: 'Кол.', kind: 'n', dec: 0, w: 8, agg: 'sum' },
    { key: 'lv', title: 'Этаж', kind: 't', w: 12, def: false }
  ],
  defaults: { group: { by: 'kind', sub: true } },
  rows(ctx) {
    const out = [];
    for (const e of ctx.q('dev'))
      if (e.kind === 'rj45' || e.kind === 'tv')
        out.push({
          sym: vedSymEnt(e),
          name: DEVK[e.kind].n,
          kind: 'Точка',
          room: ctx.roomAt(e.p, e),
          len: null,
          q: 1,
          lv: ctx.lvOf(e),
          ids: [e.id]
        });
    for (const e of ctx.q('net'))
      out.push({
        name: e.name || e.kind || 'Сетевое оборудование',
        kind: 'Оборудование',
        room: ctx.roomAt(e.p, e),
        len: null,
        q: 1,
        lv: ctx.lvOf(e),
        ids: [e.id]
      });
    for (const e of ctx.q('netline')) {
      let L = 0;
      for (let i = 1; i < (e.pts || []).length; i++)
        L += Math.hypot(e.pts[i].x - e.pts[i - 1].x, e.pts[i].y - e.pts[i - 1].y);
      out.push({
        name: e.cable || 'Сетевой кабель',
        kind: 'Кабель',
        room: '',
        len: L / 1000,
        q: 1,
        lv: ctx.lvOf(e),
        ids: [e.id]
      });
    }
    return out;
  }
});
