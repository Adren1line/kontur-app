/**
 * blocks/finishes/ved-finishes
 *
 * Source of ведомостей «Ведомость отделки помещений»: по помещению — покрытие пола (материал, раскладка, размер), стяжка, потолки
 * (registry blocks/spec/ved-model). Отделка стен по видам — в источнике «Материалы отделки стен» (строки спецификации).
 */
import { polyArea } from '../../core/geom.js';
import { XT } from '../../core/xt.js';
import { getProf, vedRoomRows, wallInfo } from '../building/index.js';
import { vedSource, vedSymSwatch } from '../spec/index.js';
import { COVER_MAT, COVER_PAT } from './floor-cover.js';
import { TRIMK, trimProbes } from './trims.js';

/** Short kind of a profile for the statement: by `kind` of the trim element (the molding element is its own kind). */
const TRIM_VIEW = {
  plinth: 'Плинтус',
  hplinth: 'Плинтус скрытый',
  shadowF: 'Теневой профиль',
  shadowC: 'Теневой профиль',
  cornice: 'Карниз потолочный',
  curtain: 'Карниз для штор',
  led: 'Профиль LED',
  ledR: 'Профиль LED',
  molding: 'Молдинг настенный'
};
/** Name of the room that holds one of the points (the first that is in a room). */
const roomOfPts = (ctx, pts, e) => {
  for (const p of pts) {
    const n = ctx.roomAt(p, e);
    if (n) return n;
  }
  return '';
};
/** Points beside the middle of the wall of a molding, 150 mm off the face: [the side of the molding, the other side]. */
function moldingProbes(e, walls) {
  const w = walls.get(e.host);
  if (!w) return [];
  const wi = wallInfo(w),
    m = { x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 },
    d = (w.th || 0) / 2 + 150,
    sd = e.side || 1;
  return [sd, -sd].map(k => ({ x: m.x + wi.n.x * k * d, y: m.y + wi.n.y * k * d }));
}
/** Runs XT[type].spec of one element into a fresh set of rows: [{ key, name, u, q, L?, ids }] in the order they were put. */
function specRowsOf(e, rows = new Map()) {
  const put = (sec, key, init, f) => {
    const id = sec + '|' + key;
    if (!rows.has(id)) rows.set(id, { ...init, key, sec, q: 0, ids: [] });
    f(rows.get(id));
    return rows.get(id);
  };
  try {
    XT[e.type].spec(e, put);
  } catch (err) {
    console.error(err);
  }
  return rows;
}
/**
 * Profiles of the project by room: one record per (level, room, kind, profile). The numbers are those of the specification: the rows are
 * put by `XT.trim.spec` / `XT.molding.spec` themselves, the elements of a record share one set of rows (the planks are counted over
 * the total length of the record, as the specification counts them over the whole project).
 * @returns {{lv:string,room:string,view:string,pr:object,prof:string,mat:string,len:number,bars:(number|null),corn:(number|null),caps:(number|null),ids:number[]}[]}
 */
function trimRecords(ctx) {
  const G = new Map();
  const walls = new Map(ctx.q('wall').map(w => [w.id, w]));
  for (const t of ['trim', 'molding'])
    for (const e of ctx.q(t)) {
      const first = [...specRowsOf(e).values()][0];
      if (!first) continue;
      const mol = t === 'molding';
      const room = roomOfPts(ctx, mol ? moldingProbes(e, walls) : trimProbes(e), e);
      const lv = ctx.lvOf(e);
      const key = [lv, room, t, e.kind || '', e.prof, first.name, e.rec ? 'rec' : ''].join('|');
      if (!G.has(key))
        G.set(key, { lv, room, mol, kind: e.kind, prof: e.prof, rec: !!e.rec, rows: new Map(), els: [] });
      const g = G.get(key);
      g.els.push(e);
      specRowsOf(e, g.rows);
    }
  return [...G.values()].map(g => {
    const R = [...g.rows.values()];
    const m = R[0];
    const pr = getProf(g.prof, 'trim') || { name: g.prof };
    const bars = R.find(r => r.u === 'шт' && / — (планок|хлыстов)/.test(r.name));
    const corn = R.find(r => /^Углы для/.test(r.name));
    const caps = R.find(r => /^Заглушки торцевые/.test(r.name));
    // a recessed profile: the corners by kind (inner / outer) and the connectors
    const sumQ = re => {
      const rs = R.filter(r => re.test(r.name));
      return rs.length ? rs.reduce((a, r) => a + r.q, 0) : null;
    };
    const cin = sumQ(/^Углы внутренние для/),
      cout = sumQ(/^Углы внешние для/);
    return {
      lv: g.lv,
      room: g.room,
      view:
        (g.mol ? 'Молдинг' : TRIM_VIEW[g.kind] || (TRIMK[g.kind] || {}).n || 'Профиль') +
        (g.rec ? ', встраиваемый' : ''),
      pr,
      prof: pr.lib ? `${pr.brand || ''} ${pr.art || ''}`.trim() : pr.name,
      mat: pr.mat || '',
      len: m.L != null ? m.L / 1000 : m.q,
      bars: bars ? bars.q : null,
      corn: corn ? corn.q : cin != null || cout != null ? (cin || 0) + (cout || 0) : null,
      cin,
      cout,
      conn: sumQ(/^Соединители для/),
      caps: caps ? caps.q : null,
      ids: g.els.map(e => e.id)
    };
  });
}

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
    { key: 'plinth', title: 'Плинтус', kind: 't', w: 34 },
    { key: 'area', title: 'Площадь, м²', kind: 'n', dec: 2, w: 13, agg: 'sum' },
    { key: 'lv', title: 'Этаж', kind: 't', w: 12, def: false }
  ],
  rows(ctx) {
    const ceils = ctx.q('ceil').map(e => ({
      e,
      c: e.pts.reduce((a, p) => ({ x: a.x + p.x / e.pts.length, y: a.y + p.y / e.pts.length }), { x: 0, y: 0 })
    }));
    const zones = new Map(ctx.q('floorz').map(e => [e.id, e]));
    // the plinth of a room: the section / article and the length (the elements of the kind plinth / hidden plinth, the lengths of the specification)
    const plin = new Map();
    for (const t of trimRecords(ctx).filter(x => x.view === 'Плинтус' || x.view.startsWith('Плинтус скрытый'))) {
      const k = t.lv + '|' + t.room;
      plin.set(k, [
        ...(plin.get(k) || []),
        `${t.prof}, ${(Math.round(t.len * 100) / 100).toFixed(2).replace('.', ',')} м`
      ]);
    }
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
        plinth: (plin.get(r.lv + '|' + r.name) || []).join('; '),
        area: polyArea(z.pts || []) / 1e6,
        lv: r.lv,
        ids: r.ids
      };
    });
  }
});

vedSource('fin-trims', {
  cat: 'fin',
  name: 'Ведомость плинтусов, карнизов и молдингов',
  hint: 'Профили по помещениям: плинтусы, карнизы, теневые и LED-профили, молдинги — сечение / артикул, длина, планки, углы. Числа те же, что в спецификации («Переходные элементы», «Отделка: молдинги»)',
  gost: 'длина — как нарисована; планки — с запасом и длиной планки, как в спецификации; у молдинга углы не считаются',
  filters: ['lv', 'room'],
  cols: [
    { key: 'lv', title: 'Этаж', kind: 't', w: 12, def: false },
    { key: 'room', title: 'Помещение', kind: 't', w: 30 },
    { key: 'view', title: 'Вид', kind: 't', w: 26 },
    { key: 'prof', title: 'Сечение / артикул', kind: 't', w: 36 },
    { key: 'mat', title: 'Материал', kind: 't', w: 18 },
    { key: 'len', title: 'Длина, м', kind: 'n', dec: 2, w: 12, agg: 'sum' },
    { key: 'bars', title: 'Планок, шт', kind: 'n', dec: 0, w: 12, agg: 'sum' },
    { key: 'corn', title: 'Углов, шт', kind: 'n', dec: 0, w: 11, agg: 'sum' },
    { key: 'cin', title: 'Углов внутр., шт', kind: 'n', dec: 0, w: 12, agg: 'sum', def: false },
    { key: 'cout', title: 'Углов внешн., шт', kind: 'n', dec: 0, w: 12, agg: 'sum', def: false },
    { key: 'conn', title: 'Соединителей, шт', kind: 'n', dec: 0, w: 13, agg: 'sum', def: false },
    { key: 'caps', title: 'Заглушек, шт', kind: 'n', dec: 0, w: 12, agg: 'sum', def: false }
  ],
  defaults: { group: { by: 'view', sub: true } },
  rows(ctx) {
    return trimRecords(ctx).map(t => ({
      lv: t.lv,
      room: t.room,
      view: t.view,
      prof: t.prof,
      mat: t.mat,
      len: t.len,
      bars: t.bars,
      corn: t.corn,
      cin: t.cin,
      cout: t.cout,
      conn: t.conn,
      caps: t.caps,
      ids: t.ids
    }));
  }
});
