/**
 * blocks/electrical/ved-electrical
 *
 * Sources of ведомостей of the electrical block: ведомость групп щита, кабельный журнал, розетки и выключатели, светильники,
 * щитовое оборудование и коробки (registry blocks/spec/ved-model). Lengths are those of the specification (`wireLen`: plan + drops + reserve).
 */
import { S } from '../../core/document.js';
import { TN, XT } from '../../core/xt.js';
import { DEVK, METHODS, wireLen } from '../routing/index.js';
import { vedLegend, vedSource, vedSymEnt, vedSymLine } from '../spec/index.js';
import { wireColor } from './cables.js';
import { ledInfo } from './led-lines.js';
import { psuSpec } from './power-supplies.js';

/** Name of a group by its number. */
const grpName = n => {
  const g = (S.elec.groups || []).find(x => x.n === n);
  return g ? `${n}. ${g.name}` : n == null ? '' : String(n);
};
/** Name of a device kind of an element. */
const devName = e => (e && DEVK[e.kind] ? DEVK[e.kind].n : e && e.type === 'ledline' ? TN.ledline : '');

vedSource('el-groups', {
  cat: 'el',
  name: 'Ведомость групп щита',
  hint: 'Группы проекта: аппарат защиты, кабель, число точек, длина кабеля',
  filters: [],
  cols: [
    { key: 'sym', title: 'Обозн.', kind: 'sym', w: 9, al: 'c' },
    { key: 'n', title: 'Гр.', kind: 'i', w: 7, al: 'c' },
    { key: 'name', title: 'Наименование группы', kind: 't', w: 44 },
    { key: 'brk', title: 'Защита', kind: 't', w: 26 },
    { key: 'cable', title: 'Кабель', kind: 't', w: 28 },
    { key: 'pts', title: 'Точек', kind: 'i', w: 9, agg: 'sum' },
    { key: 'len', title: 'Длина кабеля, м', kind: 'n', dec: 1, w: 15, agg: 'sum' }
  ],
  rows(ctx) {
    const wires = ctx.q('wire'),
      devs = ctx.q('dev');
    return (S.elec.groups || []).map(g => ({
      sym: vedSymLine(g.wc || g.col),
      n: g.n,
      name: g.name,
      brk: g.brk,
      cable: g.cable,
      pts: devs.filter(d => d.group === g.n && DEVK[d.kind] && DEVK[d.kind].f !== 'eq').length,
      len: wires.filter(w => w.group === g.n).reduce((s, w) => s + wireLen(w).total, 0) / 1000,
      grp: grpName(g.n),
      ids: wires.filter(w => w.group === g.n).map(w => w.id)
    }));
  }
});

vedSource('el-cables', {
  cat: 'el',
  name: 'Кабельный журнал',
  hint: 'Каждая трасса: группа, марка кабеля, откуда и куда, способ прокладки, длина с запасом и опусками',
  filters: ['lv', 'grp', 'room'],
  cols: [
    { key: 'sym', title: 'Обозн.', kind: 'sym', w: 9, al: 'c' },
    { key: 'grp', title: 'Группа', kind: 't', w: 28 },
    { key: 'cable', title: 'Кабель', kind: 't', w: 26 },
    { key: 'from', title: 'От', kind: 't', w: 26 },
    { key: 'to', title: 'До', kind: 't', w: 26 },
    { key: 'method', title: 'Прокладка', kind: 't', w: 16 },
    { key: 'len', title: 'Длина, м', kind: 'n', dec: 2, w: 12, agg: 'sum' },
    { key: 'room', title: 'Помещение', kind: 't', w: 22, def: false },
    { key: 'lv', title: 'Этаж', kind: 't', w: 12, def: false }
  ],
  defaults: { group: { by: 'grp', sub: true } },
  rows(ctx) {
    const byId = new Map(ctx.ents.map(e => [e.id, e]));
    return ctx.q('wire').map(w => ({
      sym: vedSymLine(wireColor(w)),
      grp: grpName(w.group),
      cable: w.cable || '',
      from: devName(byId.get(w.from)),
      to: devName(byId.get(w.to)),
      method: (METHODS[w.method] || {}).n || '',
      len: wireLen(w).total / 1000,
      room: ctx.roomAt(w.pts[0], w),
      lv: ctx.lvOf(w),
      ids: [w.id]
    }));
  }
});

/**
 * The room of a device. A wall device stands on the face of its wall (on the border of a room) and faces out of the wall: the point is moved 100 mm
 * into the room it faces (the side of the wall it stands on); a device with no room there keeps its own point.
 */
const devRoom = (ctx, e) => {
  if (e.host != null && e.rot != null && Number.isFinite(e.rot)) {
    const a = e.rot - Math.PI / 2;
    const r = ctx.roomAt({ x: e.p.x + Math.cos(a) * 100, y: e.p.y + Math.sin(a) * 100 }, e);
    if (r) return r;
  }
  return ctx.roomAt(e.p, e);
};
/** One row per device of the listed functions (f of DEVK). */
const devRows = (ctx, fs) =>
  ctx
    .q('dev')
    .filter(e => DEVK[e.kind] && fs.includes(DEVK[e.kind].f))
    .map(e => ({
      sym: vedSymEnt(e),
      name: DEVK[e.kind].n,
      pw: +(e.pw != null && e.pw !== '' ? e.pw : DEVK[e.kind].pw) || null,
      room: devRoom(ctx, e),
      z: e.z != null ? e.z : DEVK[e.kind].z,
      grp: grpName(e.group),
      q: 1,
      lv: ctx.lvOf(e),
      ids: [e.id]
    }));
const DCOLS = [
  { key: 'sym', title: 'Обозн.', kind: 'sym', w: 9, al: 'c' },
  { key: 'name', title: 'Наименование', kind: 't', w: 52 },
  { key: 'room', title: 'Помещение', kind: 't', w: 26 },
  { key: 'z', title: 'Высота, мм', kind: 'n', dec: 0, w: 12 },
  { key: 'grp', title: 'Группа', kind: 't', w: 28 },
  { key: 'q', title: 'Кол.', kind: 'n', dec: 0, w: 8, agg: 'sum' },
  { key: 'lv', title: 'Этаж', kind: 't', w: 12, def: false }
];
/** The columns of the list of lights: the symbol, the type, the group, the power, the quantity, the room (the height of the installation is off). */
const LCOLS = [
  { key: 'sym', title: 'Обозн.', kind: 'sym', w: 9, al: 'c' },
  { key: 'name', title: 'Наименование / тип', kind: 't', w: 52 },
  { key: 'grp', title: 'Группа', kind: 't', w: 28 },
  { key: 'pw', title: 'Мощность, Вт', kind: 'n', dec: 0, w: 12, agg: 'sum' },
  { key: 'q', title: 'Кол.', kind: 'n', dec: 0, w: 8, agg: 'sum' },
  { key: 'room', title: 'Помещение', kind: 't', w: 26 },
  { key: 'z', title: 'Высота установки, мм', kind: 'n', dec: 0, w: 14, def: false },
  { key: 'lv', title: 'Этаж', kind: 't', w: 12, def: false }
];
/** Registers a source of the device list of the given kinds. */
const dsrc = (id, name, hint, fs, cols) =>
  vedSource(id, {
    cat: 'el',
    name,
    hint,
    filters: ['lv', 'room', 'grp'],
    cols: cols || DCOLS,
    defaults: { group: { by: 'name', sub: true } },
    rows: ctx => devRows(ctx, fs)
  });
dsrc('el-devices', 'Розетки и выключатели', 'Каждое устройство: наименование, помещение, высота, группа', [
  'socket',
  'switch',
  'fout',
  'eout'
]);
dsrc(
  'el-lights',
  'Светильники',
  'Каждый светильник: обозначение как на плане, тип, группа, мощность, помещение. Подсветка лентой — в ведомости «Подсветка: профиль и лента»',
  ['light'],
  LCOLS
);
dsrc(
  'el-equip',
  'Щитовое оборудование, коробки, переходы',
  'Щит, распаячные коробки, блоки питания, переходы между этажами',
  ['eq']
);

/* legend: the device kinds of the project and the lines of the groups */
vedLegend('el', 'Электрика', ctx => {
  const out = [];
  const seen = new Set();
  for (const e of ctx.q('dev')) {
    const d = DEVK[e.kind];
    if (!d) continue;
    const key = e.kind + '|' + ctx.lvOf(e);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      name: d.n,
      sym: vedSymEnt({ type: 'dev', kind: e.kind, ...(e.blk ? { blk: e.blk } : {}) }),
      lv: ctx.lvOf(e)
    });
  }
  const gs = new Set();
  for (const w of ctx.q('wire')) {
    const key = w.group + '|' + ctx.lvOf(w);
    if (gs.has(key)) continue;
    gs.add(key);
    out.push({ name: 'Линия группы: ' + grpName(w.group), sym: vedSymLine(wireColor(w)), lv: ctx.lvOf(w) });
  }
  return out;
});

/* ---------- strip lighting and tracks: the rows come from the same `spec` of the element types as the specification (the numbers are the same) ---------- */
/** Runs XT[type].spec of the elements and returns what they put: [{ e, key, name, u, q, sec }] (q of one element). */
function specOf(ctx, types, keep) {
  const out = [];
  for (const t of types) {
    const X = XT[t];
    if (!X || !X.spec) continue;
    for (const e of ctx.q(t)) {
      const rows = new Map();
      const put = (sec, key, init, f) => {
        const id = sec + '|' + key;
        if (!rows.has(id)) rows.set(id, { ...init, key, sec, q: 0, ids: [] });
        f(rows.get(id));
        return rows.get(id);
      };
      try {
        X.spec(e, put);
      } catch (err) {
        console.error(err);
      }
      for (const r of rows.values()) if (!keep || keep(r.key)) out.push({ e, ...r });
    }
  }
  return out;
}
/** Sample of an LED line in the legend column (as on the plan: a dashed amber line). */
const LED_SYM = () => vedSymLine('#e8890c', [8, 3, 2, 3], 0.5);
/** The power of a LED power supply by its name («… 90 Вт …», «…, 60 Вт)»), W. */
const nameW = n => +((String(n).match(/(\d+)\s*Вт/g) || []).pop() || '').replace(/\D/g, '') || null;
/** Rows of the strip lighting: strips and profiles of the lines, the strips of the mirrors and the power supplies, with the room. */
function ledRows(ctx) {
  const byId = new Map(ctx.ents.map(e => [e.id, e]));
  const out = [];
  const room = e => {
    const i = e.type === 'ledline' ? ledInfo(e) : null;
    const p = i ? i.p : e.p || (e.pts && e.pts[0]);
    if (!p) return '';
    // a point on a wall line (a mirror on a wall) is not inside a room: nudge it to the sides
    for (const [dx, dy] of [
      [0, 0],
      [250, 0],
      [-250, 0],
      [0, 250],
      [0, -250]
    ]) {
      const n = ctx.roomAt({ x: p.x + dx, y: p.y + dy }, e);
      if (n) return n;
    }
    return '';
  };
  for (const r of specOf(ctx, ['ledline', 'mirror'], k => /^(led|mrled|mrdrv)/.test(k))) {
    const L = r.e.type === 'ledline' ? ledInfo(r.e) : null;
    const base = {
      room: room(r.e),
      name: r.name,
      unit: r.u,
      q: r.q,
      grp: r.e.type === 'ledline' && r.e.group != null ? grpName(r.e.group) : '',
      wire: L ? (L.wires ? `провод: ${L.wires} шт.` : 'не подключена') : '',
      lv: ctx.lvOf(r.e),
      ids: [r.e.id],
      sym: null
    };
    if (r.key.startsWith('ledm') || r.key === 'mrled') {
      const W = L ? L.W : 10;
      out.push({
        ...base,
        kind: 'Лента, длина',
        type: L ? `${L.U} В · ${String(L.W).replace('.', ',')} Вт/м · ${L.ct} K` : '10 Вт/м, в профиле',
        tapeM: r.q,
        feed: L ? L.feed : '',
        pw: Math.round(r.q * W),
        sym: LED_SYM()
      });
      // the strip of a mirror is «в профиле», the specification has no separate row for the profile: the profile has the length of the strip
      if (r.key === 'mrled')
        out.push({
          ...base,
          name: 'Профиль для LED-ленты зеркала, м',
          kind: 'Профиль, длина',
          type: '',
          q: r.q,
          tapeM: null,
          profM: r.q,
          pw: null,
          sym: LED_SYM()
        });
    } else if (/^led\d/.test(r.key))
      out.push({
        ...base,
        kind: 'Лента, катушки 5 м',
        type: L ? `${L.U} В · ${String(L.W).replace('.', ',')} Вт/м · ${L.ct} K` : ''
      });
    else if (r.key.startsWith('ledp'))
      out.push({
        ...base,
        kind: 'Профиль, хлысты 2 м',
        type: L ? L.profName : '',
        profM: L ? L.L : null,
        sym: LED_SYM()
      });
    else if (r.key.startsWith('ledd')) out.push({ ...base, kind: 'Рассеиватель', type: 'матовый' });
    else if (r.key.startsWith('ledc')) out.push({ ...base, kind: 'Заглушки', type: '' });
    else if (r.key.startsWith('ledh')) out.push({ ...base, kind: 'Крепёж профиля', type: 'клипсы' });
    else if (r.key === 'ledk') out.push({ ...base, kind: 'Коннектор', type: '' });
    else if (r.key.startsWith('mrdrv'))
      out.push({ ...base, kind: 'Блок питания (зеркало)', type: '', pw: nameW(r.name) });
    else out.push({ ...base, kind: 'Управление', type: '' });
  }
  // the power supplies by the same rules as the specification: the rows of psuSpec, the room by the consumer
  const put = (sec, key, init, f) => {
    if (!/^psu/.test(key)) return;
    const r = { ...init, q: 0, ids: [] };
    f(r);
    const c = byId.get(r.ids[0]);
    out.push({
      room: c ? room(c) : '',
      name: r.name,
      unit: r.u,
      q: r.q,
      kind: 'Блок питания',
      type: '',
      pw: nameW(r.name),
      grp: '',
      lv: c ? ctx.lvOf(c) : '',
      ids: r.ids,
      sym: null
    });
  };
  try {
    psuSpec(put);
  } catch (err) {
    console.error(err);
  }
  return out;
}
vedSource('el-led', {
  cat: 'el',
  name: 'Подсветка: профиль и лента',
  hint: 'Линии подсветки (ниши, полки, мебель, зеркала с LED): лента — метры и катушки, профиль — метры и хлысты, рассеиватели, заглушки, коннекторы, блоки питания. Числа те же, что в спецификации',
  gost: 'суммы по виду — как строки спецификации «Подсветка полок и ниш», «Зеркала», «блоки питания»',
  filters: ['lv', 'room'],
  cols: [
    { key: 'sym', title: 'Обозн.', kind: 'sym', w: 9, al: 'c' },
    { key: 'room', title: 'Помещение', kind: 't', w: 24 },
    { key: 'name', title: 'Наименование', kind: 't', w: 60 },
    { key: 'type', title: 'Тип', kind: 't', w: 30 },
    { key: 'unit', title: 'Ед.', kind: 't', w: 7, al: 'c' },
    { key: 'q', title: 'Кол.', kind: 'n', dec: 1, w: 9 },
    { key: 'tapeM', title: 'Лента, м', kind: 'n', dec: 2, w: 11, agg: 'sum' },
    { key: 'profM', title: 'Профиль, м', kind: 'n', dec: 2, w: 11, agg: 'sum' },
    { key: 'pw', title: 'Мощность, Вт', kind: 'n', dec: 0, w: 11 },
    { key: 'feed', title: 'Подвод питания', kind: 't', w: 36 },
    { key: 'kind', title: 'Вид', kind: 't', w: 24, def: false },
    { key: 'grp', title: 'Группа', kind: 't', w: 20, def: false },
    { key: 'wire', title: 'Подключение', kind: 't', w: 20, def: false },
    { key: 'lv', title: 'Этаж', kind: 't', w: 12, def: false }
  ],
  defaults: { group: { by: 'room', sub: true } },
  rows: ledRows
});
/** Keeps every captured specification row (tracks). */
const TRK_KEEP = k => true;
vedSource('el-tracks', {
  cat: 'el',
  name: 'Трековые системы',
  hint: 'Шинопровод по типам и длине, модули, соединители, блоки питания трека. Числа те же, что в спецификации «Освещение: трековые системы»',
  filters: ['lv', 'room'],
  cols: [
    { key: 'room', title: 'Помещение', kind: 't', w: 24 },
    { key: 'name', title: 'Наименование', kind: 't', w: 64 },
    { key: 'unit', title: 'Ед.', kind: 't', w: 7, al: 'c' },
    { key: 'q', title: 'Кол.', kind: 'n', dec: 0, w: 9 },
    { key: 'len', title: 'Шинопровод, м', kind: 'n', dec: 2, w: 13, agg: 'sum' },
    { key: 'pw', title: 'Мощность модулей, Вт', kind: 'n', dec: 0, w: 14, agg: 'sum' },
    { key: 'lv', title: 'Этаж', kind: 't', w: 12, def: false }
  ],
  defaults: { group: { by: 'room', sub: true } },
  rows(ctx) {
    return specOf(ctx, ['track', 'tmod'], TRK_KEEP)
      .filter(r => /трековые/.test(r.sec))
      .map(r => {
        const m = /^Шинопровод.*L=([\d.,]+) м/.exec(r.name);
        const p = r.e.pts ? r.e.pts[0] : r.e.p;
        return {
          room: p ? ctx.roomAt(p, r.e) : '',
          name: r.name,
          unit: r.u,
          q: r.q,
          len: m ? r.q * parseFloat(m[1].replace(',', '.')) : null,
          pw: r.e.type === 'tmod' && +r.e.pw ? +r.e.pw * r.q : null,
          lv: ctx.lvOf(r.e),
          ids: r.ids
        };
      });
  }
});
