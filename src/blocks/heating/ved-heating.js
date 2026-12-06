/**
 * blocks/heating/ved-heating
 *
 * Sources of ведомостей «Отопление»: радиаторы и конвекторы (тип, размер, мощность, помещение) и тёплый пол (registry blocks/spec/ved-model).
 */
import { polyArea } from '../../core/geom.js';
import { vedLegend, vedSource, vedSymEnt } from '../spec/index.js';
import { RADK } from './heating.js';

vedSource('heat-rad', {
  cat: 'heat',
  name: 'Радиаторы и конвекторы',
  hint: 'Приборы отопления: вид, размер, мощность, помещение',
  filters: ['lv', 'room'],
  cols: [
    { key: 'sym', title: 'Обозн.', kind: 'sym', w: 9, al: 'c' },
    { key: 'name', title: 'Прибор', kind: 't', w: 44 },
    { key: 'size', title: 'Размер, мм', kind: 't', w: 18, al: 'c' },
    { key: 'P', title: 'Мощность, Вт', kind: 'n', dec: 0, w: 14, agg: 'sum' },
    { key: 'room', title: 'Помещение', kind: 't', w: 26 },
    { key: 'q', title: 'Кол.', kind: 'n', dec: 0, w: 8, agg: 'sum' },
    { key: 'lv', title: 'Этаж', kind: 't', w: 12, def: false }
  ],
  defaults: { sort: { by: 'room', dir: 1 } },
  rows: ctx =>
    ctx.q('rad').map(e => {
      const c = e.cfg || {};
      return {
        sym: vedSymEnt(e),
        name: (RADK[e.kind] || {}).n || String(e.kind || ''),
        size: c.L && c.h ? `${c.L}×${c.h}` : '',
        P: c.P != null ? c.P : null,
        room: ctx.roomAt(e.p, e),
        q: 1,
        lv: ctx.lvOf(e),
        ids: [e.id]
      };
    })
});

vedSource('heat-ufh', {
  cat: 'heat',
  name: 'Тёплый пол',
  hint: 'Контуры тёплого пола: вид, площадь, удельная мощность',
  filters: ['lv', 'room'],
  cols: [
    { key: 'kind', title: 'Вид', kind: 't', w: 24 },
    { key: 'room', title: 'Помещение', kind: 't', w: 26 },
    { key: 'area', title: 'Площадь, м²', kind: 'n', dec: 2, w: 14, agg: 'sum' },
    { key: 'P', title: 'Вт/м²', kind: 'n', dec: 0, w: 10 },
    { key: 'lv', title: 'Этаж', kind: 't', w: 12, def: false }
  ],
  rows: ctx =>
    ctx.q('ufh').map(e => {
      const c = e.pts.reduce((a, p) => ({ x: a.x + p.x / e.pts.length, y: a.y + p.y / e.pts.length }), { x: 0, y: 0 });
      return {
        kind: e.kind === 'mat' ? 'Нагревательный мат' : e.kind === 'water' ? 'Водяной' : String(e.kind || ''),
        room: ctx.roomAt(c, e),
        area: polyArea(e.pts) / 1e6,
        P: e.P != null ? e.P : null,
        lv: ctx.lvOf(e),
        ids: [e.id]
      };
    })
});

/* legend: the heaters of the project */
vedLegend('heat', 'Отопление', ctx => {
  const out = [];
  const seen = new Set();
  for (const e of ctx.q('rad')) {
    const key = e.kind + '|' + ctx.lvOf(e);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ name: (RADK[e.kind] || {}).n || String(e.kind || ''), sym: vedSymEnt(e), lv: ctx.lvOf(e) });
  }
  return out;
});
