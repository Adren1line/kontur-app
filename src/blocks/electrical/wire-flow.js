/**
 * blocks/electrical/wire-flow
 *
 * Путь и направление тока кабельной трассы: вся линия группы от щита через коробки и выключатели до устройств. Направление —
 * от щита к устройствам по топологии (концы трасс — устройства `from` / `to`, врезки в середину трассы), а не по порядку
 * точек. У конечных устройств — название, мощность; в сводке — автомат группы и сумма мощностей. Общий обход — `flowSolve`
 * блока routing.
 */
import { S, visible } from '../../core/document.js';
import { byId } from '../building/index.js';
import {
  DEVK,
  METHODS,
  brkA,
  cableMm,
  flowAxisFit,
  flowInfoProvider,
  flowPathOf,
  flowPlen,
  flowProvider,
  flowSolve
} from '../routing/index.js';
import { wirePlain3 } from '../view3d/index.js';
import { wireKind } from './cables.js';
import { criseFlowPts } from './level-risers.js';
import { wireAxis3 } from './routing.js';

/** Route of the wire in 3D ([x, y, z] in mm): the fixed route of the cable, else the plan points at the cable height. */
export function wireRoute3(w) {
  const R = w.rt && w.rt.pts3;
  if (R && R.length > 1) return R.map(p => [p[0], p[1], p[2]]);
  return w.pts.map(p => [p.x, p.y, w.z || 0]);
}
/**
 * The axes a cable route is drawn along (pieces of 3D polylines): the engineering route with the ends stopped at the boxes, or — with the
 * engineering view off — the plain line with the drops. Falls back to the route points when nothing is drawn.
 */
function wireAxes3(w) {
  let A = null;
  try {
    A = S.elec.eng !== false ? wireAxis3(w) : [wirePlain3(w)];
  } catch (err) {
    console.warn('wireAxes3', err);
  }
  return A && A.length ? A : [wireRoute3(w)];
}
/** What the plaque and the 3D label say about a line that does not reach the panel. */
const NO_PANEL = 'Щит не найден: линия не подключена к щиту';
/**
 * Flow path of the wire w: all the cable routes of its group, oriented from the panel to the devices
 * (FlowPath, see routing/flow-path), or null.
 */
function wireFlowPath(w) {
  const g = w.group;
  const ws = S.ents.filter(x => x.type === 'wire' && x.group === g && visible(x) && x.pts && x.pts.length > 1);
  const dev = new Map();
  const key = id => {
    const d = id != null ? byId(id) : null;
    if (!d) return null;
    dev.set(`d${d.id}`, d);
    return `d${d.id}`;
  };
  const lines = ws.map(x => ({ id: x.id, pts: wireRoute3(x), a: key(x.from), b: key(x.to) }));
  // the transition to another floor: the lower riser continues up through the slab (a vertical piece of this path); on a floor without a
  // panel the riser of the pair is the source of the line (the cable comes from the panel's floor)
  const verts = new Map();
  for (const d of dev.values()) {
    if (d.kind !== 'crise') continue;
    const vp = criseFlowPts(d);
    if (vp && lines.some(l => l.a === `d${d.id}` || l.b === `d${d.id}`)) {
      lines.push({ id: 'cr' + d.id, pts: vp, a: `d${d.id}`, b: `u${d.id}` });
      verts.set('cr' + d.id, vp);
    }
  }
  const noPanel = ![...dev.values()].some(d => d.kind === 'panel');
  const R = flowSolve(lines, {
    start: w.id,
    root: k =>
      !!dev.get(k) && (dev.get(k).kind === 'panel' || (noPanel && dev.get(k).kind === 'crise' && dev.get(k).ud === -1)),
    tol: 80
  });
  // the runs follow the axis the cable is drawn along (the topology above used the route points)
  const axes = new Map();
  const runAxis = r => {
    if (verts.has(r.id)) return r.pts;
    if (!axes.has(r.id)) {
      const we = ws.find(x => x.id === r.id);
      axes.set(r.id, we ? wireAxes3(we) : []);
    }
    return flowAxisFit(r.pts, axes.get(r.id));
  };
  const grp = (S.elec.groups || []).find(x => x.n === g) || {};
  const name = d => (DEVK[d.kind] || {}).n || d.kind;
  const leaves = R.leaves.map(k => ({ k, d: dev.get(k), p: R.nodes.get(k).p }));
  const sinks = leaves.map(l => ({
    p: l.p,
    ent: l.d ? l.d.id : null,
    name: l.d ? name(l.d) : /^u/.test(l.k) ? 'Переход на другой этаж' : 'свободный конец трассы',
    note: l.d && l.d.pw > 0 ? `${l.d.pw} Вт` : ''
  }));
  const used = [...R.nodes.keys()].map(k => dev.get(k)).filter(Boolean);
  const total = used.reduce((s, d) => s + (d.pw || 0), 0);
  const len = R.runs.reduce((s, r) => s + flowPlen(r.pts), 0);
  const noSrc = R.noRoot;
  const notes = [
    ...(noSrc ? [NO_PANEL] : []),
    `Группа ${g}${grp.name ? ' «' + grp.name + '»' : ''}`,
    `Автомат: ${grp.brk || '—'}${grp.cable ? ' · ' + grp.cable : ''}`,
    `Устройств: ${used.filter(d => d.kind !== 'panel').length}, нагрузка ≈ ${total} Вт, трасса ≈ ${(len / 1000).toFixed(1).replace('.', ',')} м`
  ];
  // the load of the group as the checks of the panel count it: the power of the devices on the line, I = P / 230
  const amps = total / 230,
    nom = brkA(String(grp.brk || ''));
  return {
    load: total > 0 ? { w: total, a: amps, brk: grp.brk || '' } : null,
    act: total > 0 ? Math.min(1, Math.max(0.15, amps / (nom || 16))) : null,
    kind: 'power',
    sys: 'g' + g,
    title: `Группа ${g}${grp.name ? ' · ' + grp.name : ''}`,
    col: grp.wc || grp.col || '#f2c94c',
    ids: R.lineIds,
    touch: used.map(d => d.id),
    runs: R.runs.map(r => ({ id: r.id, pts: runAxis(r), known: r.known, from: r.from, to: r.to })),
    sources: R.roots.map(k => ({ p: R.nodes.get(k).p, name: 'Щит · ' + (grp.brk || 'автомат'), ent: dev.get(k).id })),
    sinks,
    len,
    notes,
    noSource: R.noRoot,
    noSourceText: noSrc ? NO_PANEL : ''
  };
}
flowProvider('wire', wireFlowPath);
/** Decimal with a comma, as the program writes numbers. */
const wfx = (v, n = 1) => v.toFixed(n).replace('.', ',');
/**
 * Data of a cable piece for the card in AR: the cable mark and cross-section, the voltage (230 V mains lines), the load of the
 * group (the power of its devices, the current P / 230 as the panel checks count it), the group, the breaker and the way of laying.
 */
function wireFlowInfo(w) {
  const grp = (S.elec.groups || []).find(x => x.n === w.group) || {};
  const rows = [];
  const cable = w.cable || grp.cable;
  if (cable) rows.push(['Кабель', String(cable)]);
  const mm = cableMm(String(cable || ''));
  if (mm) rows.push(['Сечение', `${wfx(mm)} мм²`]);
  const k = wireKind(w);
  if (k !== 'lv' && k !== 'rj45' && k !== 'tv' && k !== 'av') rows.push(['Напряжение', '230 В']);
  const P = flowPathOf(w);
  const L = P && P.load;
  if (L) {
    const nom = brkA(String(L.brk));
    rows.push(['Нагрузка', `${Math.round(L.w)} Вт · ${wfx(L.a)} А`, nom && L.a > nom ? 'bad' : '']);
  }
  if (w.group != null) rows.push(['Группа', `${w.group}${grp.name ? ' «' + grp.name + '»' : ''}`]);
  if (grp.brk && grp.brk !== '—') {
    const nom = brkA(String(grp.brk));
    rows.push(['Автомат', String(grp.brk) + (L && nom ? ` · ${Math.round((100 * L.a) / nom)} % номинала` : '')]);
  }
  if (METHODS[w.method]) rows.push(['Прокладка', METHODS[w.method].n]);
  return { rows, tag: (mm ? `${wfx(mm)} мм²` : 'Кабель') + (L ? ` · ${wfx(L.a)} А` : '') };
}
flowInfoProvider('wire', wireFlowInfo);
