import { wallSpecArea } from '../building/spec-building.js';
import { FIN, RAL } from '../building/walls/wall-types.js';
import { sideObstArea, zonesArea, zonesSpec } from './finishing.js';
import { specSection } from '../spec/spec.js';
import { query } from '../../core/query.js';

/**
 * blocks/finishes/spec-finishes
 *
 * Specification section of the finishes block: the table «Отделка стен» — the surface finishes of the wall faces (paint,
 * plaster, tiles …) and the finishing zones of the walls, per area of the wall without the openings.
 */





specSection('wall-finish', {
  order: 40,
  title: 'Отделка стен',
  collect(ctx) {
    const { put, bucket } = ctx;
    const fins = bucket();
    for (const e of query('wall', null, ctx.ents)) {
      const { ct, A } = wallSpecArea(e);
      for (const [side, f] of [
        ['А', e.fa],
        ['Б', e.fb]
      ]) {
        if (!f || f.k === 'none' || (side === 'Б' && ct.info.lin)) continue;
        put(
          fins,
          f.k + '|' + (f.ral || f.col),
          {
            name: FIN[f.k] + ' · ' + (f.ral ? f.ral + ' ' + ((RAL.find(r => r[0] === f.ral) || [])[1] || '') : f.col),
            u: 'м²'
          },
          r => {
            r.q += Math.max(0, A - zonesArea(e, side === 'А' ? 1 : -1) - sideObstArea(e, side === 'А' ? 1 : -1));
            r.ids.push(e.id);
          }
        );
      }
      zonesSpec(e, put, fins);
    }
    return ctx.rows(fins);
  }
});

