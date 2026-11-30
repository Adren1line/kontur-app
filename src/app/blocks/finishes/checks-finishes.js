import { ceilFrameEdges } from '../building/slabs/ceilings.js';
import { wallInfo } from '../building/walls/walls.js';
import { checkRule } from '../checks/validation.js';
import { nicheTop } from './ceiling-edges.js';
import { zoneCalc } from './finishing.js';
import { mirrorChecks } from './mirrors.js';
import { isTileK, tileLayout } from './tiles.js';
import { visible } from '../../core/document.js';
import { add, fmt, mul } from '../../core/geom.js';
import { query } from '../../core/query.js';
import { XT } from '../../core/xt.js';

/**
 * blocks/finishes/checks-finishes
 *
 * Checks of the finishes block (docs/validation.js runs them): tile layouts with narrow cuts, flush panels (chase, depth) in the wall
 * zones, mirrors, curtain niches in ceilings. Orders of the rules: 10, 88, 89 (one list for all blocks, see docs/validation.js).
 */











checkRule('finish-zones', {
  order: 10,
  run({ add: add_ }) {
    for (const w of query('wall')) {
      if (!visible(w) || !w.zones) continue;
      for (const z of w.zones) {
        const C = zoneCalc(w, z);
        const zp = add(w.a, mul(wallInfo(w).u, (z.x0 + z.x1) / 2));
        if (isTileK(z.k)) {
          const L = tileLayout(w, z);
          if (L.slivers)
            add_(
              w,
              'warn',
              `Раскладка ${L.W}×${L.H}: узких подрезок ${L.slivers} (< ${L.c.minCut} мм). Смените привязку (авто / по центру шва) или формат.`,
              zp
            );
        }
        if (C.chase)
          add_(
            w,
            C.chaseL.cls === 'conc' ? 'warn' : 'info',
            `Панель вровень: штроба в основании (${C.chaseL.m}) до ${fmt(C.chase)} мм${C.chaseL.cls === 'conc' ? ' — по бетону нужна фрезеровка, согласуйте с конструктором' : ''}.`,
            zp
          );
        if (C.flush && C.short)
          add_(
            w,
            'warn',
            `${C.M.n} вровень: не хватает глубины ${fmt(C.short)} мм (снимаемые слои ${fmt(C.R)} мм) — панель выступит. Нужна штроба, толще обшивка или накладной монтаж.`,
            add(w.a, mul(wallInfo(w).u, (z.x0 + z.x1) / 2))
          );
      }
    }
  }
});

/* the walk over all elements (sweep 'misc', see checks-building.js) */
checkRule('mirror', {
  order: 88,
  sweep: 'misc',
  types: ['mirror'],
  each(e, { add: add_, listPt }) {
    for (const [l, m] of mirrorChecks(e)) if (l !== 'info') add_(e, l, m, listPt(e));
  }
});

/* a curtain rail hidden in a ceiling: the niche is cut out of the ceilings it touches (sweep 'misc') */
checkRule('curtain-niche', {
  order: 89,
  sweep: 'misc',
  types: ['curtain'],
  each(e, { add: add_ }) {
    const F = XT.curtain.cutFrame(e, 'ceil');
    if (!F) return;
    const ceils = query('ceil', c => c.pts && c.pts.length > 2).filter(c => ceilFrameEdges(c).some(f => f.cu === e.id));
    const where = F.kind === 'gkl' ? 'в нише ГКЛ-потолка' : 'в натяжном потолке';
    if (!ceils.length) {
      add_(
        e,
        'warn',
        `Карниз ${where}: потолка под ним нет, ниша ни из чего не вырезана. Постройте потолок или смените вид карниза.`,
        e.a
      );
      return;
    }
    if (F.kind === 'gkl' && !ceils.some(c => c.kind === 'gkl'))
      add_(
        e,
        'warn',
        'Карниз в нише ГКЛ-потолка стоит не в ГКЛ-потолке: у ниши нет бортика и каркаса. Смените вид карниза или потолка.',
        e.a
      );
    if (F.kind === 'stretch' && ceils.some(c => c.kind === 'gkl'))
      add_(
        e,
        'warn',
        'Скрытый карниз ПК-14 касается ГКЛ-потолка: профиль ПК-14 — только для натяжного потолка. Для ГКЛ нужна ниша.',
        e.a
      );
    if (F.kind === 'gkl') {
      const top = nicheTop(e.id, F.depth);
      for (const c of ceils.filter(c => c.kind === 'gkl')) {
        const room = (+c.z || 0) + Math.max(0, +c.gap || 0);
        if (top > room + 0.5)
          add_(
            e,
            'warn',
            `Ниша карниза глубиной ${fmt(F.depth)} мм не помещается над потолком: до плиты ${fmt(Math.max(0, room - (+c.z || 0)))} мм, нужно ${fmt(top - (+c.z || 0))} мм. Уменьшите глубину ниши или поднимите потолок.`,
            e.a
          );
      }
    }
  }
});

