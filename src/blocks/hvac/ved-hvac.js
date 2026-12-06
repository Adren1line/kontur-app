/**
 * blocks/hvac/ved-hvac
 *
 * Source of ведомостей «Вентиляция»: воздуховоды по системам и сечениям (registry blocks/spec/ved-model). Оборудование и решётки — в источнике
 * «Вентиляция и кондиционирование» (строки спецификации).
 */
import { sysOf } from '../routing/index.js';
import { vedLegend, vedSource, vedSymLine } from '../spec/index.js';
import { ductLen3 } from './air-units.js';

vedSource('vent-ducts', {
  cat: 'vent',
  name: 'Воздуховоды по системам и сечениям',
  hint: 'Участки воздуховодов: система, форма, сечение, материал, расход, длина по оси',
  filters: ['lv', 'sys'],
  cols: [
    { key: 'sym', title: 'Обозн.', kind: 'sym', w: 9, al: 'c' },
    { key: 'sys', title: 'Система', kind: 't', w: 14 },
    { key: 'shape', title: 'Форма', kind: 't', w: 14 },
    { key: 'size', title: 'Сечение, мм', kind: 't', w: 18, al: 'c' },
    { key: 'mat', title: 'Материал', kind: 't', w: 30 },
    { key: 'flow', title: 'Расход, м³/ч', kind: 'n', dec: 0, w: 14 },
    { key: 'len', title: 'Длина, м', kind: 'n', dec: 2, w: 12, agg: 'sum' },
    { key: 'n', title: 'Участков', kind: 'i', w: 10, agg: 'sum' },
    { key: 'lv', title: 'Этаж', kind: 't', w: 12, def: false }
  ],
  defaults: { group: { by: 'sys', sub: true }, sort: { by: 'size', dir: 1 } },
  rows: ctx =>
    ctx.q('duct').map(e => ({
      sym: vedSymLine(sysOf(e.sys).col, null, 1),
      sys: e.sys || '',
      shape: e.shape === 'round' ? 'круглый' : e.shape === 'rect' ? 'прямоугольный' : String(e.shape || ''),
      size: e.shape === 'round' ? `Ø${e.d}` : `${e.w}×${e.hh}`,
      mat: e.mat || '',
      flow: e.flow || 0,
      len: ductLen3(e) / 1000,
      n: 1,
      lv: ctx.lvOf(e),
      ids: [e.id]
    }))
});

/* legend: the ducts by the system */
vedLegend('vent', 'Вентиляция', ctx => {
  const out = [];
  const seen = new Set();
  for (const e of ctx.q('duct')) {
    const key = e.sys + '|' + ctx.lvOf(e);
    if (seen.has(key)) continue;
    seen.add(key);
    const s = sysOf(e.sys);
    out.push({ name: `Воздуховод: ${s.name || e.sys}`, sym: vedSymLine(s.col, null, 1), lv: ctx.lvOf(e) });
  }
  return out;
});
