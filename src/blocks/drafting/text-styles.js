/**
 * blocks/drafting/text-styles
 *
 * Owner of the styles of text and dimensions in the document: S.x.textStyle (default style of new texts), S.x.dimStyle
 * (style of dimensions) and S.x.fv (version of the fonts of the project: 2 — Montserrat by default, 1 or none — the
 * project keeps the font it was drawn with, IBM Plex Sans). The window «Стили текста и размеров» (ui/text-styles-dialog.js)
 * writes only through the functions of this file.
 */
import { migrate } from '../../app/migrate.js';
import { S } from '../../core/document.js';

// a project from before the styles has no font version: it keeps its former font (IBM Plex Sans). Runs before the
// defaults of S.x are filled in (order 40), which give a new project fv = 2
migrate.step(() => {
  if (S.x && S.x.fv == null) S.x.fv = 1;
}, 35);

/**
 * Sets one property of the style of text ('text') or dimensions ('dim'); a null value removes it (back to the default).
 * The caller makes the undo step and calls changed().
 * @param {'text'|'dim'} group
 * @param {string} k property (font, wt, ital, h, ph, end, tick, pos, round, unit, sep, …)
 * @param {*} v
 */
export function styleSet(group, k, v) {
  if (group !== 'text' && group !== 'dim') return;
  const o = group === 'text' ? (S.x.textStyle = S.x.textStyle || {}) : (S.x.dimStyle = S.x.dimStyle || {});
  if (v == null) delete o[k];
  else o[k] = v;
  // the ending of old projects is the flag «arrow»: the explicit ending replaces it
  if (group === 'dim' && k === 'end') delete o.arrow;
}
/** Removes both styles (text and dimensions): the defaults of the project's font version come back. */
export function stylesReset() {
  delete S.x.textStyle;
  delete S.x.dimStyle;
}
/** Sets the font version of the project: 2 — Montserrat is the default font of texts and dimensions that name none. */
export function projectFontSet(v) {
  S.x.fv = v >= 2 ? 2 : 1;
}
