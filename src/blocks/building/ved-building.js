/**
 * blocks/building/ved-building
 *
 * Sources of ведомостей of the building block (registry blocks/spec/ved-model): экспликация помещений, ведомость проёмов (окна, двери),
 * стены по типам, потолки, сводка по этажам. The rows are counted from the elements (floor zones, doors, windows, walls, ceilings).
 */
import { S } from '../../core/document.js';
import { polyArea } from '../../core/geom.js';
import { query } from '../../core/query.js';
import { vedHost, vedSource, vedSymMark } from '../spec/index.js';
import { ALU_SYS } from './openings/curtain-walls.js';
import { archOf, isRectOutline, winTopTxt } from './openings/opening-outline.js';
import { opArea } from './openings/openings.js';
import { WSYS } from './openings/windows.js';
import { LV } from './slabs/levels.js';
import { wallSpecArea } from './spec-building.js';
import { byId } from './walls/walls.js';

vedHost({
  rooms: () =>
    query('floorz', null, S.ents).map(x => ({ n: x.name || '', lv: x.__lv != null ? x.__lv : LV().cur, pts: x.pts }))
});
/** Perimeter of a polygon, m. */
const perim = pts =>
  pts.reduce((s, p, i) => s + Math.hypot(p.x - pts[(i + 1) % pts.length].x, p.y - pts[(i + 1) % pts.length].y), 0);

/** Rooms of the project: one row per floor zone — shared by the explication and the finishes statement (finishes/ved-finishes). */
export function vedRoomRows(ctx) {
  return ctx.q('floorz').map(e => ({
    name: e.name || 'Без названия',
    area: polyArea(e.pts) / 1e6,
    perim: perim(e.pts) / 1000,
    ffl: e.ffl || 0,
    wet: e.wet ? 'да' : '',
    lv: ctx.lvOf(e),
    room: e.name || '',
    layer: e.layer || '',
    ids: [e.id]
  }));
}
vedSource('arch-rooms', {
  cat: 'arch',
  name: 'Экспликация помещений',
  hint: 'Помещения по зонам пола: название, площадь, периметр, отметка чистого пола',
  gost: 'образец ГОСТ 21.101: номер, наименование, площадь; категории помещений в данных нет',
  filters: ['lv', 'layer'],
  cols: [
    { key: 'name', title: 'Наименование помещения', kind: 't', w: 50 },
    { key: 'area', title: 'Площадь, м²', kind: 'n', dec: 2, w: 16, agg: 'sum' },
    { key: 'perim', title: 'Периметр, м', kind: 'n', dec: 2, w: 16, def: false },
    { key: 'ffl', title: 'Отметка пола, мм', kind: 'n', dec: 0, w: 16, def: false },
    { key: 'wet', title: 'Мокрое', kind: 't', w: 9, al: 'c', def: false },
    { key: 'lv', title: 'Этаж', kind: 't', w: 14, def: false }
  ],
  defaults: { group: { by: '', sub: true } },
  rows: vedRoomRows
});

vedSource('arch-openings', {
  cat: 'arch',
  name: 'Ведомость проёмов (окна, двери)',
  hint: 'Двери, окна и проёмы: размеры, подоконник, стена, система окна',
  gost: 'образец ГОСТ 21.101 (ведомость проёмов): марка, размеры, кол.; марок в данных нет — группируйте по «Размер»',
  filters: ['lv', 'sys'],
  cols: [
    { key: 'sym', title: 'Обозн.', kind: 'sym', w: 9, al: 'c' },
    { key: 'kind', title: 'Вид', kind: 't', w: 12 },
    { key: 'size', title: 'Размер, мм', kind: 't', w: 18, al: 'c' },
    { key: 'w', title: 'Ширина, мм', kind: 'n', dec: 0, w: 12, def: false },
    { key: 'h', title: 'Высота, мм', kind: 'n', dec: 0, w: 12, def: false },
    { key: 'sill', title: 'Подоконник / порог, мм', kind: 'n', dec: 0, w: 16 },
    { key: 'top', title: 'Форма верха', kind: 't', w: 26, def: false },
    { key: 'spring', title: 'Высота до пяты, мм', kind: 'n', dec: 0, w: 14, def: false },
    { key: 'area', title: 'Площадь проёма, м²', kind: 'n', dec: 2, w: 14, agg: 'sum', def: false },
    { key: 'wall', title: 'Стена (тип)', kind: 't', w: 40 },
    { key: 'sys', title: 'Система окна', kind: 't', w: 18 },
    { key: 'note', title: 'Примечание', kind: 't', w: 16, def: false },
    { key: 'q', title: 'Кол.', kind: 'n', dec: 0, w: 8, agg: 'sum' },
    { key: 'lv', title: 'Этаж', kind: 't', w: 12, def: false }
  ],
  defaults: { sort: { by: 'kind', dir: 1 } },
  rows(ctx) {
    const out = [];
    for (const t of ['door', 'window', 'opening'])
      for (const e of ctx.q(t)) {
        const host = e.host != null ? byId(e.host) : null;
        let wall = '';
        try {
          wall = host && host.type === 'wall' ? wallSpecArea(host).ty.name : '';
        } catch (err) {
          wall = '';
        }
        const A = t === 'door' || isRectOutline(e) ? null : archOf(e);
        const ws = t === 'window' && e.cfg ? WSYS.find(s => s.id === e.cfg.sys) : null;
        out.push({
          sym: vedSymMark(t === 'door' ? 'Д' : t === 'window' ? 'О' : 'П'),
          kind:
            t === 'door'
              ? 'Дверь'
              : t === 'window'
                ? A
                  ? e.cfg && e.cfg.kind === 'alu'
                    ? 'Витраж арочный'
                    : 'Окно арочное'
                  : 'Окно'
                : 'Проём',
          size: `${Math.round(e.w)}×${Math.round(e.h)}${A && t === 'window' ? `, ${A.rTxt}` : ''}`,
          top: A ? winTopTxt(e) : 'прямой',
          spring: A ? A.straight : e.h,
          area: opArea(e),
          w: e.w,
          h: e.h,
          sill: e.sill || 0,
          wall,
          sys:
            A && e.cfg && e.cfg.kind === 'alu'
              ? (ALU_SYS[(e.cfg.alu || {}).sys] || { n: '' }).n.split(' — ')[0]
              : ws
                ? ws.n
                : '',
          note: t === 'door' && e.cfg && e.cfg.mode === 'entry' ? 'входная' : '',
          q: 1,
          lv: ctx.lvOf(e),
          ids: [e.id]
        });
      }
    return out;
  }
});

vedSource('arch-walls', {
  cat: 'arch',
  name: 'Стены по типам',
  hint: 'Каждая стена: тип, толщина, длина, высота, площадь без проёмов',
  filters: ['lv', 'layer'],
  cols: [
    { key: 'type', title: 'Тип стены', kind: 't', w: 50 },
    { key: 'th', title: 'Толщина, мм', kind: 'n', dec: 0, w: 12 },
    { key: 'len', title: 'Длина, м', kind: 'n', dec: 2, w: 12, agg: 'sum' },
    { key: 'h', title: 'Высота, мм', kind: 'n', dec: 0, w: 12 },
    { key: 'area', title: 'Площадь без проёмов, м²', kind: 'n', dec: 2, w: 18, agg: 'sum' },
    { key: 'lv', title: 'Этаж', kind: 't', w: 12, def: false }
  ],
  defaults: { group: { by: 'type', sub: true } },
  rows(ctx) {
    return ctx.q('wall').map(e => {
      const w = wallSpecArea(e);
      return {
        type: w.ty.name,
        th: e.th,
        len: w.L / 1000,
        h: e.h,
        area: w.A,
        lv: ctx.lvOf(e),
        layer: e.layer || '',
        ids: [e.id]
      };
    });
  }
});

vedSource('arch-ceilings', {
  cat: 'arch',
  name: 'Потолки по помещениям',
  hint: 'Потолки: вид, помещение, площадь, высота, система',
  filters: ['lv', 'room', 'sys'],
  cols: [
    { key: 'room', title: 'Помещение', kind: 't', w: 36 },
    { key: 'kind', title: 'Вид', kind: 't', w: 22 },
    { key: 'area', title: 'Площадь, м²', kind: 'n', dec: 2, w: 14, agg: 'sum' },
    { key: 'z', title: 'Высота, мм', kind: 'n', dec: 0, w: 12 },
    { key: 'sys', title: 'Система', kind: 't', w: 14 },
    { key: 'lv', title: 'Этаж', kind: 't', w: 12, def: false }
  ],
  defaults: { sort: { by: 'room', dir: 1 } },
  rows(ctx) {
    return ctx.q('ceil').map(e => {
      const c = e.pts.reduce((a, p) => ({ x: a.x + p.x / e.pts.length, y: a.y + p.y / e.pts.length }), { x: 0, y: 0 });
      return {
        room: ctx.roomAt(c, e),
        kind: e.kind === 'stretch' ? 'Натяжной' : e.kind === 'gkl' ? 'ГКЛ' : String(e.kind || ''),
        area: polyArea(e.pts) / 1e6,
        z: e.z,
        sys: e.sys || '',
        lv: ctx.lvOf(e),
        ids: [e.id]
      };
    });
  }
});

vedSource('sum-levels', {
  cat: 'sum',
  name: 'Сводка по этажам',
  hint: 'По этажу: отметка, высота, площадь помещений, число помещений, стен, дверей и окон',
  cols: [
    { key: 'lv', title: 'Этаж', kind: 't', w: 24 },
    { key: 'z', title: 'Отметка, мм', kind: 'n', dec: 0, w: 14 },
    { key: 'h', title: 'Высота этажа, мм', kind: 'n', dec: 0, w: 16 },
    { key: 'area', title: 'Площадь помещений, м²', kind: 'n', dec: 2, w: 20, agg: 'sum' },
    { key: 'rooms', title: 'Помещений', kind: 'i', w: 12, agg: 'sum' },
    { key: 'walls', title: 'Стен', kind: 'i', w: 9, agg: 'sum' },
    { key: 'doors', title: 'Дверей', kind: 'i', w: 9, agg: 'sum' },
    { key: 'wins', title: 'Окон', kind: 'i', w: 9, agg: 'sum' }
  ],
  defaults: { totals: true },
  rows(ctx) {
    const L = LV();
    return L.list
      .slice()
      .sort((a, b) => a.z - b.z)
      .map(l => {
        const of = t => ctx.q(t).filter(e => ctx.lvOf(e) === l.n);
        return {
          lv: l.n,
          z: l.z,
          h: l.h,
          area: of('floorz').reduce((s, e) => s + polyArea(e.pts) / 1e6, 0),
          rooms: of('floorz').length,
          walls: of('wall').length,
          doors: of('door').length,
          wins: of('window').length
        };
      });
  }
});
