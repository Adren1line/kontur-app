/**
 * ui/spec-catalog.js
 *
 * Specification section «Мебель и оборудование из каталога»: the catalog instances (type inst) with article and price;
 * docs/spec.js sorts the rows by layer and totals the priced positions.
 */
import { ASSETS } from '../blocks/catalog/index.js';
import { specSection } from '../blocks/spec/index.js';
import { priceOf } from './catalog.js';

specSection('catalog', {
  order: 10000,
  title: 'Мебель и оборудование из каталога',
  priced: true,
  sort: (a, b) => a.cat.localeCompare(b.cat),
  collect(ctx) {
    const { put, bucket } = ctx;
    const insts = bucket();
    for (const e of ctx.ents) {
      if (e.type !== 'inst') continue;
      const a = ASSETS.get(e.asset);
      if (!a) continue;
      const pr = { ...(a.props || {}), ...(e.props || {}) };
      const nm = a.ifc ? a.ifc.type || a.ifc.cls : e.name || a.name;
      const price = priceOf({ props: pr });
      put(
        insts,
        e.layer + '|' + (a.ifc ? nm : a.id + '|' + (e.name || '') + '|' + price),
        { name: nm, u: 'шт', art: pr['Артикул'] || '', price, cat: e.layer, asset: a.id },
        r => {
          r.q++;
          r.ids.push(e.id);
        }
      );
    }
    return ctx.rows(insts);
  }
});
