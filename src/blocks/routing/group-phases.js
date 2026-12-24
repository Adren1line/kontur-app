/**
 * blocks/routing/group-phases
 *
 * The phases of the groups of the panel (TASK-ph1, owner 2026-12-20): with a three-phase input every single-phase group sits on L1,
 * L2 or L3. A group may have its own phase (`S.elec.groups[].ph` = 1…3, chosen by hand in the table of the groups or at the device of
 * the panel); the others are spread automatically so that the loads of the phases are as even as they can be (the largest group first,
 * on the phase with the least load). With a single-phase input every group is on L1. One function for the panel, the single-line
 * diagram and the lists (so they never disagree).
 */
import { S } from '../../core/document.js';

/**
 * The hooks of the phases: `fixed()` — the groups whose phase the assembly fixes (a breaker under a 3P comb takes the phase of its tooth:
 * Map n → 1…3), set by the block `electrical` (panel.js); null — none.
 * `main(mods)` — is the first input device of the assembly three-phase (true / false), or null — there is none (by the roles of the kinds of devices).
 * @type {{fixed: (null|function(): Map<number, number>), main: (null|function(object[]): (boolean|null))}}
 */
export const PHASE_HOOK = { fixed: null, main: null };
/**
 * Is the input of the panel three-phase: the first input device of the assembly is a three-phase one (`PHASE_HOOK.main`), or — before the panel is
 * assembled — the choice «Трёхфазный ввод» (`S.x.panel.head.ph3`).
 * @returns {boolean}
 */
export function panelIs3ph() {
  const P = (S.x && S.x.panel) || {};
  const three = PHASE_HOOK.main ? PHASE_HOOK.main(P.mods || []) : null;
  if (three != null) return three;
  return !!(P.head && P.head.ph3);
}
/**
 * The phases of the groups. Groups without a device (`brk` «—») take no phase. A manual phase (`ph` 1…3) is kept, the rest go by the
 * rule of the longest job first: sorted by the power (then by the number), each to the phase with the least load so far (a tie — the
 * lower phase); a group that the assembly fixes (under a 3P comb) keeps that phase. Single-phase input — every group on L1.
 * @param {Map<number, {P: number}>} st the power of the groups (`groupStats` of the engineering window)
 * @param {boolean} [ph3] three-phase input (default `panelIs3ph()`)
 * @param {Map<number, number>|null} [fixed] the groups whose phase the assembly fixes (default `PHASE_HOOK.fixed()`: under a 3P comb) — they
 *   load their phase first, like the manual ones (a manual phase wins)
 * @returns {{ph: Map<number, 1|2|3>, man: Set<number>, load: number[], skew: number, ph3: boolean}} load — W on L1, L2, L3 (index 0…2);
 *   skew — the imbalance of the phases, % ((Pmax − Pmin) / Pmax · 100, 0 without load or with a single-phase input)
 */
export function groupPhases(st, ph3 = panelIs3ph(), fixed = ph3 && PHASE_HOOK.fixed ? PHASE_HOOK.fixed() : null) {
  const G = (S.elec && S.elec.groups ? S.elec.groups : []).filter(g => String(g.brk) !== '—');
  const P = g => +((st && st.get(g.n)) || {}).P || 0;
  const ph = new Map(),
    man = new Set(),
    load = [0, 0, 0];
  if (!ph3) {
    for (const g of G) {
      ph.set(g.n, 1);
      load[0] += P(g);
    }
    return { ph, man, load, skew: 0, ph3: false };
  }
  const auto = [];
  for (const g of G) {
    const p = +g.ph;
    const f = fixed && fixed.get(g.n);
    if (p >= 1 && p <= 3) {
      ph.set(g.n, p);
      man.add(g.n);
      load[p - 1] += P(g);
    } else if (f >= 1 && f <= 3) {
      ph.set(g.n, f);
      load[f - 1] += P(g);
    } else auto.push(g);
  }
  auto.sort((a, b) => P(b) - P(a) || a.n - b.n);
  for (const g of auto) {
    let k = 0;
    for (let i = 1; i < 3; i++) if (load[i] < load[k] - 1e-9) k = i;
    ph.set(g.n, k + 1);
    load[k] += P(g);
  }
  const mx = Math.max(...load),
    mn = Math.min(...load);
  return { ph, man, load, skew: mx > 0 ? ((mx - mn) / mx) * 100 : 0, ph3: true };
}
