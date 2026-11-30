import { checkRule } from '../checks/validation.js';
import { kitChecks } from './kitchen.js';
import { tvChecks } from './tv.js';

/**
 * blocks/furniture/checks-furniture
 *
 * Checks of the furniture block (docs/validation.js runs them): the checklists of the TV and the kitchen. Orders of the rules: 89, 90
 * (the walk 'misc' shared with the other blocks, see blocks/building/checks-building.js).
 */




checkRule('tv', {
  order: 89,
  sweep: 'misc',
  types: ['tv'],
  each(e, { add, listPt }) {
    for (const [l, m] of tvChecks(e)) if (l !== 'info') add(e, l, m, listPt(e));
  }
});
checkRule('kitchen', {
  order: 90,
  sweep: 'misc',
  types: ['kitchen'],
  each(e, { add, listPt }) {
    for (const [l, m] of kitChecks(e)) if (l !== 'info') add(e, l, m, listPt(e));
  }
});

