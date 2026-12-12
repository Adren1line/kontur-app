/**
 * blocks/building/sound-checks.js
 *
 * Checks of the soundproofing systems (sound-systems.js): sockets and switches in a soundproofed wall, pipes through it, the
 * space of an acoustic ceiling. Orders of the rules: 77, 79 (one list for all blocks, see docs/validation.js).
 */
import { visible } from '../../core/document.js';
import { query } from '../../core/query.js';
import { checkRule } from '../checks/index.js';
import { DEVK } from '../routing/index.js';
import { ceilSoundNotes } from './slabs/ceilings.js';
import { computeType, typeOf } from './walls/wall-types.js';
import { byId } from './walls/walls.js';

/** The soundproofing system of a wall (data of its type) or null. */
export const wallSnd = w => (w && w.type === 'wall' ? computeType(typeOf(w)).info.snd || null : null);

/** Sockets / switches with a box in a soundproofed wall: the acoustic box or a casing is needed. */
checkRule('sound-socket', {
  order: 77,
  sweep: 'ents',
  types: ['dev'],
  visible: true,
  each(e, { add: add_ }) {
    const w = e.host != null ? byId(e.host) : null;
    const sys = wallSnd(w);
    const d = DEVK[e.kind];
    if (!sys || !d || !(d.box || e.blk)) return;
    add_(
      e,
      'warn',
      `Розетка / выключатель в звукоизолированной стене «${sys.n}»: ставьте подрозетник для звукоизоляции или короб на поверхности; сквозные отверстия и штробы снижают Rw ${sys.Rw} дБ, зазоры вокруг коробки заделывайте герметиком`,
      e.p
    );
  }
});
/** Ceilings with acoustic plates: the space under the slab, the hanger step, the tested layers. */
checkRule('sound-ceil', {
  order: 79,
  run({ add: add_ }) {
    for (const c of query('ceil')) if (visible(c)) for (const [l, m] of ceilSoundNotes(c)) add_(c, l, m);
  }
});
