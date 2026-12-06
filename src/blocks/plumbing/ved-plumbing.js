/**
 * blocks/plumbing/ved-plumbing
 *
 * Sources of ведомостей of the plumbing block: pipes by system and diameter (water, sewer, heating — the pipe is one type, `pkind` tells the kind)
 * and the sanitary fixtures (registry blocks/spec/ved-model). The length of a pipe is the one of the specification: the axis less what the arcs of the turns save.
 */
import { pipeLen3 } from '../commands/index.js';
import { vedSource } from '../spec/index.js';
import { FIXK } from './fixtures.js';
import { PSYS, pipeBendSave, pkind } from './pipes.js';

const PCOLS = [
  { key: 'sys', title: 'Система', kind: 't', w: 40 },
  { key: 'mat', title: 'Материал', kind: 't', w: 40 },
  { key: 'd', title: 'Ø, мм', kind: 'n', dec: 0, w: 9 },
  { key: 'len', title: 'Длина, м', kind: 'n', dec: 2, w: 12, agg: 'sum' },
  { key: 'n', title: 'Участков', kind: 'i', w: 10, agg: 'sum' },
  { key: 'lv', title: 'Этаж', kind: 't', w: 12, def: false }
];
/** Registers a pipe-length source of one system kind. */
const pipeSrc = (id, cat, kind, name, hint) =>
  vedSource(id, {
    cat,
    name,
    hint,
    filters: ['lv', 'sys'],
    cols: PCOLS,
    defaults: { group: { by: 'sys', sub: true }, sort: { by: 'd', dir: 1 } },
    rows: ctx =>
      ctx
        .q('pipe')
        .filter(e => pkind(e) === kind)
        .map(e => ({
          sys: (PSYS[e.sys] || {}).n ? `${PSYS[e.sys].n} · ${PSYS[e.sys].full}` : String(e.sys || ''),
          mat: e.mat || '',
          d: e.d,
          len: (pipeLen3(e) - pipeBendSave(e)) / 1000,
          n: 1,
          lv: ctx.lvOf(e),
          ids: [e.id]
        }))
  });
pipeSrc(
  'water-pipes',
  'water',
  'water',
  'Трубы водоснабжения по системам и диаметрам',
  'Участки труб ХВС, ГВС и циркуляции: система, материал, Ø, длина'
);
pipeSrc(
  'sewer-pipes',
  'sewer',
  'sewer',
  'Трубы канализации по диаметрам',
  'Участки труб канализации: система, материал, Ø, длина'
);
pipeSrc(
  'heat-pipes',
  'heat',
  'heat',
  'Трубы отопления и холодоснабжения',
  'Участки труб отопления: система, материал, Ø, длина'
);

vedSource('equip-fixtures', {
  cat: 'equip',
  name: 'Сантехприборы и стояки',
  hint: 'Приборы, стояки, коллекторы, водонагреватели: наименование по виду, помещение',
  filters: ['lv', 'room'],
  cols: [
    { key: 'name', title: 'Наименование', kind: 't', w: 50 },
    { key: 'room', title: 'Помещение', kind: 't', w: 26 },
    { key: 'q', title: 'Кол.', kind: 'n', dec: 0, w: 8, agg: 'sum' },
    { key: 'lv', title: 'Этаж', kind: 't', w: 12, def: false }
  ],
  defaults: { group: { by: 'name', sub: true } },
  rows: ctx =>
    ctx.q('fix').map(e => ({
      name: (FIXK[e.kind] || {}).n || String(e.kind || ''),
      room: ctx.roomAt(e.p, e),
      q: 1,
      lv: ctx.lvOf(e),
      ids: [e.id]
    }))
});
