/**
 * blocks/hvac/checks-hvac
 *
 * Checks of the hvac block (docs/validation.js runs them): clashes of the ducts with the structure, air exchange and the climate design
 * (avIssues), air conditioners, ventilation units, flexible ducts, a duct under a beam and bends that the elbows do not make.
 * Orders of the rules: 78, 78.5, 86, 94, 96 (one list for all blocks, see docs/validation.js).
 */
import { S, visible } from '../../core/document.js';
import { P } from '../../core/geom.js';
import { checkRule } from '../checks/index.js';
import { avIssues } from './air-calc.js';
import { acChecks } from './air-conditioners.js';
import { ductPath3, ductPath3raw, ductTransitions, flexChecks, hvChecks, trLabel, trName } from './air-units.js';
import { ductBadTurns, ductLib } from './duct-fittings.js';
import { hvacClashIssues, hvacClashes } from './hvac-clash.js';
import { hvacFrameIssues } from './hvac-frame.js';

checkRule('hvac-clash', { order: 78, stage: () => hvacClashes(), run: ({ add }) => hvacClashIssues(add) });
/* The ducts and the lines of the air conditioners on the studs of the framed walls (hvac-frame.js). */
checkRule('hvac-frame', {
  order: 78.5,
  sweep: 'ents',
  types: ['duct', 'acl', 'ac'],
  visible: true,
  each(e, { add: add_ }) {
    for (const c of hvacFrameIssues(e)) add_(e, c.lvl, c.msg, c.p, c.acts);
  }
});
// climate design: air exchange, loads, network, noise
checkRule('air-exchange', {
  order: 86,
  run({ push }) {
    for (const i of avIssues()) push(i);
  }
});
checkRule('air-conditioners', {
  order: 94,
  run({ add: add_ }) {
    for (const e of S.ents)
      if (e.type === 'ac') for (const [l, m] of acChecks(e)) if (l !== 'info' && !/люк/.test(m)) add_(e, l, m, e.p);
  }
});
checkRule('hvu-ducts', {
  order: 96,
  run({ add: add_ }) {
    for (const e of S.ents) {
      if (e.type === 'hvu' && visible(e)) for (const [l, m] of hvChecks(e)) if (l !== 'info') add_(e, l, m, e.p);
      if (e.type === 'duct' && e.flex && visible(e)) for (const [l, m] of flexChecks(e)) add_(e, l, m, e.pts[0]);
      // a duct dipping under a beam: noted (the plan keeps the drawn route)
      if (e.type === 'duct' && visible(e)) {
        const raw = ductPath3raw(e),
          q = ductPath3(e);
        if (q.length > raw.length) {
          const zMin = Math.min(...q.map(x => x[2]));
          add_(
            e,
            'info',
            e.flex
              ? `Гибкий воздуховод провисает под ригелем: опуск оси до +${Math.round(zMin)} (плавно, без колен)`
              : `Воздуховод обходит ригель снизу: опуск оси до +${Math.round(zMin)} (4 вертикальных колена 90°)`,
            P(q[1][0], q[1][1])
          );
        }
      }
      // a rigid duct ending at a spigot of another Ø: a transition is needed there
      if (e.type === 'duct' && !e.flex && visible(e))
        for (const t of ductTransitions(e))
          add_(
            e,
            'warn',
            t.s1.shape === 'round' && t.s2.shape === 'round'
              ? `Ø воздуховода ${t.d1} ≠ Ø патрубка ${t.d2} — нужен переход ${t.d1}/${t.d2}`
              : `Сечение воздуховода ${trLabel(t.s1)} ≠ сечению патрубка ${trLabel(t.s2)} — нужен переход ${trName(t)}`,
            P(t.p[0], t.p[1])
          );
      // a rigid duct turns only by its elbows
      if (e.type === 'duct' && !e.flex && visible(e))
        for (const t of ductBadTurns(e)) {
          const lib = ductLib(e);
          add_(
            e,
            'warn',
            `Поворот ${Math.round(t.deg)}° не собирается из колен ${lib.n} (${(t.vertical && lib.vang ? lib.vang : lib.ang).join('°, ')}°) — поправьте трассу`,
            t.p
          );
        }
    }
  }
});
