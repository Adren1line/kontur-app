/**
 * blocks/electrical/ved-electrical
 *
 * Sources of ведомостей of the electrical block: ведомость групп щита, кабельный журнал, розетки и выключатели, светильники,
 * щитовое оборудование и коробки (registry blocks/spec/ved-model). Lengths are those of the specification (`wireLen`: plan + drops + reserve).
 */
import { S } from '../../core/document.js';
import { DEVK, METHODS, wireLen } from '../routing/index.js';
import { vedSource } from '../spec/index.js';

/** Name of a group by its number. */
const grpName = n => {
  const g = (S.elec.groups || []).find(x => x.n === n);
  return g ? `${n}. ${g.name}` : n == null ? '' : String(n);
};
/** Name of a device kind of an element. */
const devName = e => (e && DEVK[e.kind] ? DEVK[e.kind].n : '');

vedSource('el-groups', {
  cat: 'el',
  name: 'Ведомость групп щита',
  hint: 'Группы проекта: аппарат защиты, кабель, число точек, длина кабеля',
  filters: [],
  cols: [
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
      name: DEVK[e.kind].n,
      room: devRoom(ctx, e),
      z: e.z != null ? e.z : DEVK[e.kind].z,
      grp: grpName(e.group),
      q: 1,
      lv: ctx.lvOf(e),
      ids: [e.id]
    }));
const DCOLS = [
  { key: 'name', title: 'Наименование', kind: 't', w: 52 },
  { key: 'room', title: 'Помещение', kind: 't', w: 26 },
  { key: 'z', title: 'Высота, мм', kind: 'n', dec: 0, w: 12 },
  { key: 'grp', title: 'Группа', kind: 't', w: 28 },
  { key: 'q', title: 'Кол.', kind: 'n', dec: 0, w: 8, agg: 'sum' },
  { key: 'lv', title: 'Этаж', kind: 't', w: 12, def: false }
];
/** Registers a source of the device list of the given kinds. */
const dsrc = (id, name, hint, fs) =>
  vedSource(id, {
    cat: 'el',
    name,
    hint,
    filters: ['lv', 'room', 'grp'],
    cols: DCOLS,
    defaults: { group: { by: 'name', sub: true } },
    rows: ctx => devRows(ctx, fs)
  });
dsrc('el-devices', 'Розетки и выключатели', 'Каждое устройство: наименование, помещение, высота, группа', [
  'socket',
  'switch',
  'fout',
  'eout'
]);
dsrc('el-lights', 'Светильники', 'Каждый светильник: тип, помещение, высота установки, группа', ['light']);
dsrc(
  'el-equip',
  'Щитовое оборудование, коробки, переходы',
  'Щит, распаячные коробки, блоки питания, переходы между этажами',
  ['eq']
);
