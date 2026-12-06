/**
 * blocks/finishes/ved-finishes
 *
 * Source of ведомостей «Ведомость отделки помещений»: по помещению — покрытие пола (материал, раскладка, размер), стяжка, потолки
 * (registry blocks/spec/ved-model). Отделка стен по видам — в источнике «Материалы отделки стен» (строки спецификации).
 */
import { polyArea } from '../../core/geom.js';
import { vedRoomRows } from '../building/index.js';
import { vedSource, vedSymSwatch } from '../spec/index.js';
import { COVER_MAT, COVER_PAT } from './floor-cover.js';

vedSource('fin-rooms', {
  cat: 'fin',
  name: 'Ведомость отделки помещений',
  hint: 'По помещению: покрытие пола, раскладка, размер, толщина стяжки, потолок, площадь',
  filters: ['lv'],
  cols: [
    { key: 'sym', title: 'Обозн.', kind: 'sym', w: 9, al: 'c' },
    { key: 'name', title: 'Помещение', kind: 't', w: 34 },
    { key: 'floor', title: 'Покрытие пола', kind: 't', w: 34 },
    { key: 'pat', title: 'Раскладка', kind: 't', w: 28 },
    { key: 'size', title: 'Размер, мм', kind: 't', w: 14, al: 'c' },
    { key: 'screed', title: 'Стяжка, мм', kind: 'n', dec: 0, w: 12, def: false },
    { key: 'ceil', title: 'Потолок', kind: 't', w: 22 },
    { key: 'area', title: 'Площадь, м²', kind: 'n', dec: 2, w: 13, agg: 'sum' },
    { key: 'lv', title: 'Этаж', kind: 't', w: 12, def: false }
  ],
  rows(ctx) {
    const ceils = ctx.q('ceil').map(e => ({
      e,
      c: e.pts.reduce((a, p) => ({ x: a.x + p.x / e.pts.length, y: a.y + p.y / e.pts.length }), { x: 0, y: 0 })
    }));
    const zones = new Map(ctx.q('floorz').map(e => [e.id, e]));
    return vedRoomRows(ctx).map(r => {
      const z = zones.get(r.ids[0]) || {};
      const cv = z.cover || null;
      const kinds = [
        ...new Set(
          ceils
            .filter(x => ctx.roomAt(x.c, x.e) === r.name)
            .map(x => (x.e.kind === 'stretch' ? 'натяжной' : x.e.kind === 'gkl' ? 'ГКЛ' : String(x.e.kind || '')))
        )
      ];
      const sc = (z.layers || []).find(l => l.k === 'screed');
      return {
        sym: cv && COVER_MAT[cv.mat] ? vedSymSwatch(COVER_MAT[cv.mat].col) : null,
        name: r.name,
        floor: cv && COVER_MAT[cv.mat] ? COVER_MAT[cv.mat].n : '',
        pat: cv && COVER_PAT[cv.pat] ? COVER_PAT[cv.pat] : '',
        size: cv ? String(cv.size || '').replace('x', '×') : '',
        screed: sc ? sc.th : null,
        ceil: kinds.join(', '),
        area: polyArea(z.pts || []) / 1e6,
        lv: r.lv,
        ids: r.ids
      };
    });
  }
});
