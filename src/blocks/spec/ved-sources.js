/**
 * blocks/spec/ved-sources
 *
 * Sources of ведомостей made of the rows of the specification (the tables of all blocks): a source is a filter of the sections by title.
 * The tables of the elements (rooms, openings, cable journal, pipes …) are registered by the blocks that own the data (ved-<block>.js).
 */
import { pricedLevelRows } from './spec.js';
import { vedLegendRows, vedPassVer, vedSource } from './ved-model.js';

const VSCOLS = [
  { key: 'name', title: 'Наименование', kind: 't', w: 60 },
  { key: 'art', title: 'Обозначение / артикул', kind: 't', w: 20 },
  { key: 'unit', title: 'Ед.', kind: 't', w: 7, al: 'c' },
  { key: 'q', title: 'Кол.', kind: 'n', dec: 2, w: 11 },
  { key: 'price', title: 'Цена', kind: 'n', dec: 2, w: 12, def: false },
  { key: 'sum', title: 'Сумма', kind: 'n', dec: 2, w: 14, agg: 'sum', def: false },
  { key: 'cur', title: 'Валюта', kind: 't', w: 8, def: false },
  { key: 'sec', title: 'Раздел', kind: 't', w: 28, def: false },
  { key: 'lv', title: 'Этаж', kind: 't', w: 12, def: false }
];
/** Rows of the specification of the sections whose title matches `re` (null — all), with the level of the elements of the row. */
const vsMemo = { ver: -1, rows: [] };
/** Priced spec rows of the sections matching a regexp (memoized per pass). */
function vsSpecRows(ctx, re) {
  const byId = new Map(ctx.ents.map(e => [e.id, e]));
  if (vsMemo.ver !== vedPassVer()) {
    vsMemo.ver = vedPassVer();
    vsMemo.rows = pricedLevelRows({ thumbs: false });
  }
  return vsMemo.rows
    .filter(r => !re || re.test(r.sec))
    .map(r => {
      const lv = [
        ...new Set(
          (r.ids || [])
            .map(id => byId.get(id))
            .filter(Boolean)
            .map(ctx.lvOf)
        )
      ].join(', ');
      return {
        name: r.name,
        art: r.art || '',
        unit: r.u || '',
        q: r.q,
        price: r.price,
        sum: r.sum,
        cur: r.cur || '',
        sec: r.sec,
        lv,
        ids: r.ids || []
      };
    });
}
/** Registers a source built on specification sections. */
const vsDef = (id, cat, name, re, o = {}) =>
  vedSource(id, {
    cat,
    name,
    hint: o.hint || 'Строки спецификации проекта: ' + (o.what || 'разделы по названию'),
    cols: VSCOLS,
    filters: ['sec', 'lv'],
    gost: o.gost,
    defaults: o.defaults || { group: { by: 'sec', sub: false } },
    rows: ctx => vsSpecRows(ctx, re)
  });

vsDef('spec-all', 'sum', 'Спецификация проекта', null, {
  what: 'все разделы',
  gost: 'ГОСТ 21.110 (образец): поз., обозначение, наименование, кол.; массы единицы в данных нет',
  defaults: { group: { by: 'sec', sub: false } }
});
vsDef('spec-purchase', 'sum', 'Закупка (с ценами)', null, {
  what: 'все позиции с ценой и суммой',
  defaults: { group: { by: 'sec', sub: true }, sort: { by: 'name', dir: 1 } }
});
vsDef(
  'arch-constr',
  'arch',
  'Конструкции, кладка, проёмы, кровля',
  /^(Конструкции|Кладка|Кровля|Проёмы|Отверстия|Комплектация|Входные)/,
  {
    what: 'конструкции, кладка, комплектация дверей и окон, кровля, проходки'
  }
);
vsDef('fin-walls', 'fin', 'Материалы отделки стен', /^(Отделка стен|Цвета)/);
vsDef('fin-floors-spec', 'fin', 'Материалы полов (плитка, раскладка)', /^Полы/);
vsDef('fin-ceil', 'fin', 'Материалы потолков', /^Потолки/);
// карнизы и молдинги — в «Ведомости плинтусов, карнизов и молдингов» (fin-trims), здесь только зеркала (id прежний: ведомости проектов на него ссылаются)
vsDef('fin-mold', 'fin', 'Зеркала', /Зеркала/);
vsDef('frame-gkl', 'frame', 'Листы, профили, крепёж и раскрой ГКЛ', /(Кнауф|ГКЛ)/);
vsDef('el-spec', 'el', 'Электрика: изделия, трассы, щит', /^(Электрика|Электроустановочные|Электромонтаж|Освещение)/);
vsDef('low-spec', 'low', 'Слаботочка и сеть (спецификация)', /(Слаботоч|Сеть|Wi-?Fi|Сетев)/);
vsDef('water-spec', 'water', 'Водоснабжение: трубы, фитинги, арматура', /^(Водоснабжение|Сантехника: закладная)/);
vsDef('sewer-spec', 'sewer', 'Канализация: трубы и фитинги', /^(Канализация|Сантехника: канализационные)/);
vsDef('heat-spec', 'heat', 'Отопление: приборы, трубы, тёплый пол', /^Отопление/);
vsDef('vent-spec', 'vent', 'Вентиляция и кондиционирование', /^(Вентиляция|Кондиционирование)/);
vsDef('furn-spec', 'furn', 'Мебель, кухня, ТВ, каталог', /^(Кухня|Корпусная|ТВ и|Мебель и оборудование)/);
vsDef('furn-hw', 'furn', 'Фурнитура мебели и кухни', /Фурнитура/);
vsDef(
  'equip-spec',
  'equip',
  'Сантехприборы и оборудование',
  /^(Сантехника: (чистовая|оборудование|душевые)|Ревизионные)/
);

/* ---------- the legend of the project: the symbols of what the blocks draw (the contributors: vedLegend) ---------- */
const LEG_COLS = [
  { key: 'sym', title: 'Обозн.', kind: 'sym', w: 12, al: 'c' },
  { key: 'name', title: 'Наименование', kind: 't', w: 70 },
  { key: 'sec', title: 'Раздел', kind: 't', w: 24, def: false },
  { key: 'lv', title: 'Этаж', kind: 't', w: 14, def: false }
];
vedSource('legend-el', {
  cat: 'el',
  name: 'Условные обозначения (электрика)',
  hint: 'Легенда листа: знак — как на плане — и наименование; только то, что есть в проекте; без количеств. Отбор по этажу',
  filters: ['lv', 'sec'],
  cols: LEG_COLS,
  unique: ['name'],
  defaults: { group: { by: '', sub: false }, totals: false, num: false },
  rows: ctx => vedLegendRows(ctx, ['el'])
});
vedSource('legend-all', {
  cat: 'sum',
  name: 'Условные обозначения (весь проект)',
  hint: 'Легенда листа: знаки электрики, сантехники, отопления и вентиляции как на плане и наименования; без количеств. Отбор по этажу и разделу',
  filters: ['lv', 'sec'],
  cols: LEG_COLS,
  unique: ['name'],
  defaults: { group: { by: 'sec', sub: false }, totals: false, num: false },
  rows: ctx => vedLegendRows(ctx, null)
});
