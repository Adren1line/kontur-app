import { FIXK } from './fixtures.js';
import { PSYS, pipeBendSave, pipeEnds, pipeZ, pkind, portAt } from './pipes.js';
import { flowPlen, flowProvider, flowSolve } from '../routing/flow-path.js';
import { S, visible } from '../../core/document.js';

/**
 * blocks/plumbing/pipe-flow
 *
 * Путь и направление потока трубы: вся связная сеть той же системы и направление по топологии. Вода (ХВС, ГВС) и подача
 * отопления идут от источника (ввод, стояк, котёл, коллектор без подводящей трубы) к приборам; канализация — от приборов к
 * стояку; обратка отопления и циркуляция — к коллектору или котлу. Общий обход — `flowSolve` блока routing, здесь только
 * правила: что является узлом, источником и приёмником.
 */





/** Systems where the flow goes TO the root: sewage (to the riser), heating return, circulation. */
const REVERSE = new Set(['otr', 'chr', 'gvc']);
/** True for a fixture port that gives the medium to the system (a riser, a boiler, a water inlet). */
const isSrc = (f, s) => {
  const K = FIXK[f.kind];
  return (
    !!(K && K.src) || ((f.kind === 'boiler' || f.kind === 'wheater') && (s === 'gvs' || s === 'ot' || s === 'otr'))
  );
};
/** Display name of the owner of a port (fixture kind name or catalogue element name). */
function ownerName(q) {
  if (q.fix) {
    const K = FIXK[q.fix.kind];
    return (K && K.n) || q.fix.kind;
  }
  return (q.inst && (q.inst.name || q.inst.kind)) || q.n || 'Прибор';
}
/** What the plaque and the 3D label say about a network that has no source. */
const NO_SRC = 'Источник не найден: сеть не подключена к источнику';
/**
 * Flow path of the pipe e: the connected network of the same system oriented from the source to the consumers
 * (FlowPath, see routing/flow-path), or null.
 */
function pipeFlowPath(e) {
  const sys = e.sys,
    S0 = PSYS[sys] || PSYS.hvs,
    sewer = pkind(e) === 'sewer',
    rev = sewer || REVERSE.has(sys);
  const pipes = S.ents.filter(p => p.type === 'pipe' && p.sys === sys && visible(p) && p.pts && p.pts.length > 1);
  const info = new Map(),
    inlet = new Set();
  const lines = pipes.map(p => {
    const zs = pipeZ(p);
    const pts = p.pts.map((q, i) => [q.x, q.y, zs[i] != null ? zs[i] : q.z || 0]);
    const key = en => {
      const q = portAt({ ...en.p, z: pts[en.i][2] }, 30, S0.g);
      if (!q || q.s !== sys) return null;
      const f = q.fix,
        mf = f && f.kind === 'manifold';
      const k = f ? `f${f.id}:${mf ? S0.g : q.s}` : `i${q.inst.id}:${q.s}`;
      if (!info.has(k)) info.set(k, { q, f, mf, name: ownerName(q) });
      if (mf && /^ввод/.test(q.n || '')) inlet.add(k);
      return k;
    };
    const [a, b] = pipeEnds(p).map(key);
    return { id: p.id, pts, a, b, d: p.d, save: pipeBendSave(p) };
  });
  // sources: a fixture that gives the medium (a riser, a boiler); a manifold with nothing on its inlet is the source only when the net has none
  const rootFix = k => {
    const I = info.get(k);
    if (!I || !I.f) return false;
    return sewer ? I.f.kind === 'riserK' : !I.mf && isSrc(I.f, sys);
  };
  const rootMf = k => {
    const I = info.get(k);
    return !!I && !sewer && I.mf && !inlet.has(k);
  };
  const lowest = sewer
    ? nodes => {
        const free = nodes.filter(n => n.deg === 1 && !info.has(n.key));
        if (!free.length) return [];
        free.sort((x, y) => x.p[2] - y.p[2]);
        return [free[0].key];
      }
    : null;
  let R = flowSolve(lines, { start: e.id, root: rootFix, reverse: rev, fallback: lowest });
  if (R.noRoot) R = flowSolve(lines, { start: e.id, root: rootMf, reverse: rev, fallback: lowest });
  const where = k => R.nodes.get(k);
  const mk = k => {
    const I = info.get(k),
      n = where(k);
    return { p: n.p, name: I ? I.name : 'свободный конец', ent: I ? (I.f || I.q.inst).id : null, key: k };
  };
  const ends = [...R.nodes.values()].filter(n => n.root || n.leaf).map(n => ({ ...mk(n.key), root: n.root }));
  const saved = R.lineIds.reduce((s, id) => s + ((lines.find(l => l.id === id) || {}).save || 0), 0); // the arcs of the «auto» turns
  const len = Math.max(0, R.runs.reduce((s, r) => s + flowPlen(r.pts), 0) - saved);
  const ds = R.lineIds.map(id => (lines.find(l => l.id === id) || {}).d).filter(Boolean);
  const kind = sewer ? 'sewer' : pkind(e) === 'heat' ? 'heat' : 'water';
  const consumers = ends.filter(x => (rev ? !x.root : !x.root)).length;
  const noSrc = R.noRoot;
  const notes = [
    ...(noSrc ? [NO_SRC] : []),
    `${S0.n} ${S0.full}`,
    `Труб: ${R.lineIds.length}, длина ≈ ${(len / 1000).toFixed(1).replace('.', ',')} м` +
      (ds.length ? `, Ø${Math.min(...ds)}–${Math.max(...ds)}` : ''),
    rev
      ? sewer
        ? `Стоков: ${consumers} приборов → стояк`
        : `Приборов: ${consumers} → к коллектору / котлу`
      : `К приборам: ${consumers}`
  ];
  return {
    kind,
    sys,
    title: S0.full,
    col: S0.col,
    ids: R.lineIds,
    touch: ends.map(x => x.ent).filter(x => x != null),
    runs: R.runs.map(r => ({ id: r.id, pts: r.pts, known: r.known })),
    sources: ends.filter(x => (rev ? !x.root : x.root)).map(x => ({ p: x.p, name: x.name, ent: x.ent })),
    sinks: ends.filter(x => (rev ? x.root : !x.root)).map(x => ({ p: x.p, name: x.name, ent: x.ent })),
    hubs: [...R.nodes.values()]
      .filter(n => !n.root && n.deg > 1 && info.has(n.key) && info.get(n.key).mf)
      .map(n => ({ p: n.p, name: info.get(n.key).name })),
    len,
    notes,
    noSource: R.noRoot,
    noSourceText: noSrc ? NO_SRC : ''
  };
}
flowProvider('pipe', pipeFlowPath);

