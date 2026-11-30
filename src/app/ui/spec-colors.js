import { specSection } from '../blocks/spec/spec.js';
import { palInfo, palLabel, palUsed } from './palette.js';

/**
 * ui/spec-colors.js
 *
 * Specification section «Цвета и покрытия (RAL Classic / NCS)»: the colours of the elements (RAL Classic and NCS for paint
 * colours, the name for metals), summed over the model elements; the annotations of the drawing are not counted.
 */



specSection('colors', {
  order: 9000,
  title: 'Цвета и покрытия (RAL Classic / NCS)',
  collect(ctx) {
    const { put } = ctx;
    // colours of the elements: RAL Classic and NCS for paint colours, the name for metals
    const DRAFT = new Set([
      'line',
      'pline',
      'arc',
      'circle',
      'text',
      'mtext',
      'dim',
      'leader',
      'hatch',
      'tag',
      'note',
      'img',
      'rev',
      'sec',
      'cam'
    ]);
    const used = palUsed(
      ctx.ents.filter(e => !DRAFT.has(e.type) && !/^(Размеры|Текст|Аннотации)$/.test(e.layer || ''))
    );
    const SC = 'Цвета и покрытия (RAL Classic / NCS)';
    // colours from the palette — by their code; the others are gathered under the nearest RAL
    const grp = new Map();
    for (const [hex, set] of used) {
      const I = palInfo(hex),
        k = I.kind === 'metal' ? 'm' + I.key : (I.exact ? 'r' : 'a') + I.ral;
      if (!grp.has(k)) grp.set(k, { I, hexes: [], ents: new Set() });
      const G = grp.get(k);
      G.hexes.push(hex);
      for (const e of set) G.ents.add(e);
    }
    for (const [k, G] of [...grp.entries()].sort(
      (a, b) => a[0].slice(1).localeCompare(b[0].slice(1)) || a[0].localeCompare(b[0])
    )) {
      const where = [...new Set([...G.ents].map(e => e.layer || '—'))].join(', ');
      const name =
        G.I.kind === 'metal'
          ? 'Металл: ' + G.I.name
          : palLabel(G.hexes[0]) + (G.I.exact ? '' : ' — цвет не из палитры, указан ближайший');
      put(SC, 'col' + k, { name: name + ' — ' + where, u: 'шт' }, r => {
        r.q += G.ents.size;
        for (const e of G.ents) r.ids.push(e.id);
      });
    }
  }
});
