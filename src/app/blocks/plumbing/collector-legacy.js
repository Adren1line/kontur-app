import { FIXK } from './fixtures.js';
import { PSYS, portsOf } from './pipes.js';
import { S, visible } from '../../core/document.js';

/**
 * blocks/plumbing/collector-legacy
 *
 * Simple water collector (older collector tab, still used by the specification).
 */




/* ---------- water manifold (collector) ---------- */
/** The outlets of the simple collector computed from the fixtures: { outs, auto, gvsFrom } (reads the document, writes nothing). */
export function buildColl() {
  const outs = { hvs: [], gvs: [] };
  for (const f of S.ents) {
    if (f.type !== 'fix' || !visible(f)) continue;
    const K = FIXK[f.kind];
    if (!K || K.src) continue;
    for (const q of portsOf(f)) {
      if (q.s === 'hvs' || q.s === 'gvs')
        outs[q.s].push({
          name: K.n + (f.meta && f.meta.note ? ` (${f.meta.note.slice(0, 18)})` : ''),
          fix: f.id,
          d: q.d
        });
    }
  }
  const boiler = S.ents.find(f => f.type === 'fix' && f.kind === 'boiler');
  return { outs, auto: true, gvsFrom: boiler ? 'водонагреватель' : 'стояк ГВС' };
}
/** Specification lines of the simple collector; C_ — the settings of the project joined with buildColl() when they are automatic. */
export function collItems(C_ = S.x.coll) {
  const nH = C_.outs.hvs.length,
    nG = C_.outs.gvs.length;
  const it = [];
  if (nH) it.push([`Коллектор ХВС 1″ на ${Math.max(2, nH)} вых. с кранами`, 1]);
  if (nG) it.push([`Коллектор ГВС 1″ на ${Math.max(2, nG)} вых. с кранами`, 1]);
  const ins = (nH ? 1 : 0) + (nG && C_.gvsFrom !== 'водонагреватель' ? 1 : 0);
  if (C_.ex.valves && ins) it.push(['Кран шаровой 1″ вводной', ins]);
  if (C_.ex.filter && ins) it.push(['Фильтр сетчатый (грубой очистки)', ins]);
  if (C_.ex.reducer && ins) it.push(['Редуктор давления', ins]);
  if (C_.ex.meter && ins) it.push(['Счётчик воды с обратным клапаном', ins]);
  if (C_.ex.aquastop)
    it.push(
      ['Система защиты от протечек: электрокраны', ins || 1],
      [
        'Датчики протечки',
        Math.max(
          2,
          S.ents.filter(
            f =>
              f.type === 'fix' &&
              ['washer', 'wcinst', 'wcfloor', 'bath', 'shower', 'sink', 'ksink', 'boiler'].includes(f.kind)
          ).length
        )
      ]
    );
  const tot = nH + nG;
  if (tot)
    it.push([
      `Шкаф коллекторный ${tot <= 6 ? 'ШРВ-1' : tot <= 10 ? 'ШРВ-2' : tot <= 14 ? 'ШРВ-3' : 'ШРВ-4'} (подбор ориентировочный)`,
      1
    ]);
  for (const s of ['hvs', 'gvs'])
    for (const o of C_.outs[s]) it.push([`Евроконус / фитинг на выход ${PSYS[s].n} Ø${o.d}`, 1]);
  return it;
}

