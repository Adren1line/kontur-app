/**
 * blocks/routing/panel-designations
 *
 * Position designations of the panel apparatus (ГОСТ 2.710, through numbering over the panel): one source for the
 * single-line diagram and the list of the apparatus. The real assembly (S.x.panel.mods) is taken when it exists, else
 * the assembly that «Собрать щит» would make from the groups.
 */
import { S } from '../../core/document.js';

/** Designations in the documents (ГОСТ 2.710): the letter code by module kind. */
const MODDES = {
  main2: 'QF',
  mcb1: 'QF',
  mcb1n: 'QF',
  mcb2: 'QF',
  mcb3: 'QF',
  mcb4: 'QF',
  uzo: 'QD',
  uzoA: 'QD',
  uzo4: 'QD',
  uzoF: 'QD',
  rcbo: 'QFD',
  surge: 'FV',
  surge4: 'FV',
  meter: 'PI',
  meter3: 'PI',
  meter6: 'PI',
  cont: 'KM',
  cont4: 'KM',
  imp: 'KK',
  irel: 'KL',
  relay: 'KV',
  vrel: 'KV',
  timer: 'KT',
  smart: 'A',
  dim: 'A',
  rgb: 'A',
  gw: 'A',
  dinsock: 'XS',
  ind: 'HL',
  term: 'XT',
  cross: 'XT',
  nbus: 'XN',
  pebus: 'XPE',
  psu1: 'G',
  psu2: 'G',
  psu3: 'G',
  psu4: 'G',
  psu6: 'G'
};
/** The modules «Собрать щит» puts for the groups, in its order (without power supplies and buses): [{ id, k, g }]. */
function planMods() {
  const H = (S.x.panel && S.x.panel.head) || {};
  const out = [];
  const add_ = (k, g) => out.push({ id: 'v' + out.length, k, g: g || [] });
  add_('main2');
  for (const k of ['meter', 'relay', 'surge', 'uzoF']) if (H[k]) add_(k);
  const uz = [];
  for (const g of S.elec.groups || []) {
    const b = String(g.brk);
    if (b === '—') continue;
    if (/Диф/i.test(b)) add_('rcbo', [g.n]);
    else if (/УЗО/i.test(b)) uz.push(g.n);
    else add_('mcb1', [g.n]);
  }
  for (let i = 0; i < uz.length; i += 4) {
    const ch = uz.slice(i, i + 4);
    add_('uzo', ch);
    for (const n of ch) add_('mcb1', [n]);
  }
  return out;
}
/**
 * Designations of the panel apparatus, numbered through the panel in the order of the modules: QF1, QF2…, QD1…, FV1…
 * Returns { byMod: Map(module id → designation), byGroup: Map(group n → { qf, qd, qfd }), kind: { main2, meter, relay,
 * surge, uzoF… → designation of the first module of the kind } }.
 */
export function panelDesignations() {
  const real = (S.x.panel && S.x.panel.mods) || [];
  const mods = real.length ? real : planMods();
  const n = {},
    byMod = new Map(),
    byGroup = new Map(),
    kind = {};
  const slot = g => {
    if (!byGroup.has(g)) byGroup.set(g, {});
    return byGroup.get(g);
  };
  for (const m of mods) {
    const L = MODDES[m.k];
    if (!L) continue;
    n[L] = (n[L] || 0) + 1;
    const d = L + n[L];
    byMod.set(m.id, d);
    if (!kind[m.k]) kind[m.k] = d;
    for (const g of m.g || []) {
      if (m.k === 'rcbo') slot(g).qfd = d;
      else if (L === 'QF') slot(g).qf = d;
      else if (L === 'QD') slot(g).qd = d;
    }
  }
  return { byMod, byGroup, kind };
}
