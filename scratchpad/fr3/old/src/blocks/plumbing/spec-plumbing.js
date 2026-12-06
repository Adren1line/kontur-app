/**
 * blocks/plumbing/spec-plumbing
 *
 * Specification sections of the plumbing block: the simple water collector (only when no manifold unit is modelled — that
 * one has its own specification) and the positions of the tables that the pipes, fixtures and risers fill through
 * XT[type].spec (water supply, sewer, heating pipes, plumbing fixtures).
 */
import { S } from '../../core/document.js';
import { specSection } from '../spec/index.js';
import { buildColl, collItems } from './collector-legacy.js';
import { mfNodes } from './manifold.js';
import { PLUMB_CATS } from './plumb-cat.js';
import { rkPurchase } from './riser-sewer.js';
import { sfitPurchase } from './sewer-fit.js';

specSection('water', { order: 190, title: 'Водоснабжение' });
specSection('sewer', { order: 200, title: 'Канализация' });
specSection('sewerbuy', {
  order: 205,
  collect(ctx) {
    // the purchase list of the sewer pipes: whole stock pipes by length, the cuts taken from offcuts
    for (const r of sfitPurchase(ctx.ents, rkPurchase(ctx.ents)))
      ctx.put('Канализация', r.key, { name: r.name, u: 'шт' }, row => {
        row.q = r.q;
      });
  }
});
specSection('heating', { order: 210, title: 'Отопление' });
specSection('collector', {
  order: 220,
  title: 'Коллектор водоснабжения',
  collect(ctx) {
    const { put } = ctx;
    // the simple collector — only when no manifold unit is modelled (that one has its own specification)
    if (S.ents.some(e => e.type === 'fix') && !mfNodes().length) {
      const C_ = S.x.coll.auto ? { ...S.x.coll, ...buildColl() } : S.x.coll;
      const it = collItems(C_);
      if (it.length) {
        for (const [n, q] of it) put('Коллектор водоснабжения', 'c' + n, { name: n, u: 'шт' }, r => (r.q += q));
      }
    }
  }
});
// plumbing fixtures: one table per category (1 rough-in, 2 sewer, 3 finish, 4 equipment), then the pipes and fittings as before
for (const c of [1, 2, 3, 4]) specSection('fixtures' + c, { order: 229 + c / 10, title: PLUMB_CATS[c].sec });
