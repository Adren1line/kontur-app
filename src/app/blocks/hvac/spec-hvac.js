import { hvacQty } from './hvac-clash.js';
import { DEVK, sizeWH } from '../routing/engineering-data.js';
import { specSection } from '../spec/spec.js';
import { query } from '../../core/query.js';

/**
 * blocks/hvac/spec-hvac
 *
 * Specification section of the hvac block: the «Вентиляция» table. The ducts and fittings come from hvacQty() (clash and
 * quantity calculation of the duct network); the vent terminals are the devices of the kind vterm (the rest of dev is the
 * electrical block). Ducts of XT.duct join the table through the rows with base: true (docs/spec.js).
 */





specSection('hvac', {
  order: 80,
  title: 'Вентиляция',
  collect(ctx) {
    const { put, bucket } = ctx;
    const devs = bucket();
    for (const e of query('dev', null, ctx.ents)) {
      const d = DEVK[e.kind];
      if (!d || e.blk || d.f !== 'vterm') continue;
      const nm = `${d.n} ${e.size ? (sizeWH(e.size).round ? 'Ø' + e.size : e.size.replace('x', '×')) : ''} · ${e.sys}`;
      put(devs, 'v' + nm, { name: nm, u: 'шт', vt: true }, r => {
        r.q++;
        r.ids.push(e.id);
      });
    }
    return [...hvacQty().map(r => ({ name: r.name, u: r.u, q: r.q, ids: r.ids })), ...ctx.rows(devs)];
  }
});

