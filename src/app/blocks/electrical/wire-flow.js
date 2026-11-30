import { byId } from '../building/walls/walls.js';
import { DEVK } from '../routing/engineering-data.js';
import { flowPlen, flowProvider, flowSolve } from '../routing/flow-path.js';
import { S, visible } from '../../core/document.js';

/**
 * blocks/electrical/wire-flow
 *
 * Путь и направление тока кабельной трассы: вся линия группы от щита через коробки и выключатели до устройств. Направление —
 * от щита к устройствам по топологии (концы трасс — устройства `from` / `to`, врезки в середину трассы), а не по порядку
 * точек. У конечных устройств — название, мощность; в сводке — автомат группы и сумма мощностей. Общий обход — `flowSolve`
 * блока routing.
 */




/** Route of the wire in 3D ([x, y, z] in mm): the fixed route of the cable, else the plan points at the cable height. */
export function wireRoute3(w) {
  const R = w.rt && w.rt.pts3;
  if (R && R.length > 1) return R.map(p => [p[0], p[1], p[2]]);
  return w.pts.map(p => [p.x, p.y, w.z || 0]);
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
  const R = flowSolve(lines, { start: w.id, root: k => !!dev.get(k) && dev.get(k).kind === 'panel', tol: 80 });
  const grp = (S.elec.groups || []).find(x => x.n === g) || {};
  const name = d => (DEVK[d.kind] || {}).n || d.kind;
  const leaves = R.leaves.map(k => ({ k, d: dev.get(k), p: R.nodes.get(k).p }));
  const sinks = leaves.map(l => ({
    p: l.p,
    ent: l.d ? l.d.id : null,
    name: l.d ? name(l.d) : 'свободный конец трассы',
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
  return {
    kind: 'power',
    sys: 'g' + g,
    title: `Группа ${g}${grp.name ? ' · ' + grp.name : ''}`,
    col: grp.col || '#f2c94c',
    ids: R.lineIds,
    touch: used.map(d => d.id),
    runs: R.runs.map(r => ({ id: r.id, pts: r.pts, known: r.known })),
    sources: R.roots.map(k => ({ p: R.nodes.get(k).p, name: 'Щит · ' + (grp.brk || 'автомат'), ent: dev.get(k).id })),
    sinks,
    len,
    notes,
    noSource: R.noRoot,
    noSourceText: noSrc ? NO_PANEL : ''
  };
}
flowProvider('wire', wireFlowPath);

