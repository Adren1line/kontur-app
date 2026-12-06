/**
 * core/fonts
 *
 * Fonts of the drawing text and dimensions: the register (built-in, Windows by name, old ones), the CSS stack with a
 * fallback for every font, the weight of a text, the check «is the font in the system», loading of the built-in fonts
 * for the canvas. The built-in fonts are embedded by tools/build.js from src/fonts/fonts.json (the register here and that
 * file are kept equal by the test 930); system fonts are only named, never embedded (licence).
 */
/** The font of new projects and of the program for drawing text. */
export const FONT_DEFAULT = 'Montserrat';
/** The font that old projects were drawn with (not embedded; a system font if present): stays for them until the owner changes it. */
export const FONT_LEGACY = 'IBM Plex Sans';
/** Generic tail of every stack. */
const TAIL = 'system-ui, sans-serif';
/** Fallback of the fonts that old projects name: as before — through IBM Plex Sans to the system font (their look does not change). */
const LEG = `"IBM Plex Sans", ${TAIL}`;

/**
 * Register of fonts. kind: 'embedded' — inside the page (all weights), 'arch' — the place of the drawing (architectural)
 * font, 'win' — standard Windows font by name (works if installed), 'other' — fonts that old projects may name.
 * fb — the fallback stack; label — the name in lists when it differs from the family name (the family stays Latin: it goes into
 * the project, the CSS and the DXF style table).
 */
export const FONT_REG = [
  { name: 'Montserrat', kind: 'embedded', fb: `"Segoe UI", "Helvetica Neue", Arial, "DejaVu Sans", ${TAIL}` },
  { name: 'GOST type A', label: 'ГОСТ тип А', kind: 'embedded', fb: `"GOST type B", "Segoe UI", Arial, ${TAIL}` },
  { name: 'GOST type B', label: 'ГОСТ тип Б', kind: 'embedded', fb: `"GOST type A", "Segoe UI", Arial, ${TAIL}` },
  { name: 'Arial', kind: 'win', fb: `"Liberation Sans", Helvetica, ${TAIL}` },
  { name: 'Arial Narrow', kind: 'win', fb: `"Liberation Sans Narrow", "Roboto Condensed", Arial, ${TAIL}` },
  { name: 'Bahnschrift', kind: 'win', fb: `"Roboto Condensed", "Segoe UI", Arial, ${TAIL}` },
  { name: 'Calibri', kind: 'win', fb: `Carlito, "Segoe UI", Arial, ${TAIL}` },
  { name: 'Cambria', kind: 'win', fb: `Caladea, Georgia, "Times New Roman", serif` },
  { name: 'Candara', kind: 'win', fb: `"Segoe UI", Calibri, Arial, ${TAIL}` },
  { name: 'Century Gothic', kind: 'win', fb: `"URW Gothic", "Segoe UI", Arial, ${TAIL}` },
  { name: 'Consolas', kind: 'win', fb: `"Courier New", "DejaVu Sans Mono", monospace` },
  { name: 'Courier New', kind: 'win', fb: `"Liberation Mono", Courier, monospace` },
  { name: 'Georgia', kind: 'win', fb: `"Times New Roman", "DejaVu Serif", serif` },
  { name: 'Lucida Console', kind: 'win', fb: `"Courier New", "DejaVu Sans Mono", monospace` },
  { name: 'Palatino Linotype', kind: 'win', fb: `Palatino, "Book Antiqua", "Times New Roman", serif` },
  { name: 'Segoe UI', kind: 'win', fb: `"Helvetica Neue", Arial, "DejaVu Sans", ${TAIL}` },
  { name: 'Tahoma', kind: 'win', fb: `"DejaVu Sans", Verdana, Arial, ${TAIL}` },
  { name: 'Times New Roman', kind: 'win', fb: `"Liberation Serif", Times, serif` },
  { name: 'Trebuchet MS', kind: 'win', fb: `"Segoe UI", Arial, ${TAIL}` },
  { name: 'Verdana', kind: 'win', fb: `"DejaVu Sans", Tahoma, Arial, ${TAIL}` },
  { name: 'IBM Plex Sans', kind: 'other', fb: TAIL },
  { name: 'IBM Plex Mono', kind: 'other', fb: LEG },
  { name: 'PT Sans', kind: 'other', fb: LEG },
  { name: 'PT Serif', kind: 'other', fb: LEG },
  { name: 'Roboto Condensed', kind: 'other', fb: LEG },
  { name: 'Open Sans', kind: 'other', fb: LEG },
  { name: 'Caveat', kind: 'other', fb: LEG }
];
/**
 * The place of the architectural (drawing) font is taken: «ГОСТ тип А / Б» (GOST 2.304, OpenGOST under SIL OFL, src/fonts/OFL-OpenGOST.txt).
 * Another built-in font is added as data — a record in src/fonts/fonts.json and a line {name, kind: 'embedded', …} in FONT_REG.
 */
export const FONT_ARCH_PENDING = false;
/** Name of a font for a list (the Russian label of the drawing fonts, else the family name). */
export const fontShown = name => (fontReg(name) || {}).label || name;
/** Headings of the groups in the font lists. */
export const FONT_GROUPS = [
  ['embedded', 'Встроенные в программу'],
  ['win', 'Стандартные шрифты Windows (если установлены)'],
  ['other', 'Другие (если установлены)']
];
/** Weights offered for a text: [value, name]. */
export const FONT_WEIGHTS = [
  [300, 'Light (тонкий)'],
  [400, 'Regular (обычный)'],
  [500, 'Medium'],
  [600, 'SemiBold'],
  [700, 'Bold (жирный)']
];
/** Register entry of a font by name (undefined for a name outside the register). */
const fontReg = name => FONT_REG.find(f => f.name === name);
/** CSS family list of a font: its name and the fallbacks. */
export function fontStack(name) {
  const f = fontReg(name);
  return `"${String(name || FONT_LEGACY).replace(/["\\]/g, '')}", ${f ? f.fb : TAIL}`;
}
/** Weight of a text or a dimension style: wt, else bold → 700, else 400. */
export const fontWeight = o => {
  const w = +o.wt;
  return w >= 100 && w <= 900 ? Math.round(w) : o.bold ? 700 : 400;
};
/** True for the fonts the owner chooses (built-in, Windows by name): the plan keeps them as they are instead of the narrow slanted CAD font. */
export const fontKeepsLook = name => {
  const f = fontReg(name);
  return !!f && (f.kind === 'embedded' || f.kind === 'win');
};
/** CSS font of a text object { font, wt | bold, ital } at px pixels. */
export const fontCss = (o, px) =>
  `${o.ital ? 'italic ' : ''}${fontWeight(o)} ${px}px ${fontStack(o.font || FONT_LEGACY)}`;

const fontSeen = {};
/**
 * True when the browser has the font: a built-in one always; a system one by the width of a test line against the
 * generic fonts (the usual method: there is no list of installed fonts for a page). Without a canvas (tests) — false.
 */
export function fontInstalled(name) {
  const f = fontReg(name);
  if (f && f.kind === 'embedded') return true;
  if (name in fontSeen) return fontSeen[name];
  let r = false;
  try {
    const x = document.createElement('canvas').getContext('2d');
    const probe = 'mmmmmmmmmmlliWЖЩ0123',
      w = fam => {
        x.font = `72px ${fam}`;
        return x.measureText(probe).width;
      };
    r = ['monospace', 'serif', 'sans-serif'].some(g => w(`"${name}", ${g}`) !== w(g));
  } catch (_) {
    r = false;
  }
  return (fontSeen[name] = r);
}
/** Callbacks of the loading of a font (the plan redraws itself when a font arrives). */
export const fontHooks = { onLoad: null };
const asked = new Set();
/**
 * Asks the browser to load a built-in font in the weight and slant (a canvas does not load a font by itself): once per
 * combination; when it has arrived fontHooks.onLoad runs. Nothing for system fonts.
 */
export function ensureFont(name, wt = 400, ital = false) {
  const f = fontReg(name);
  if (!f || f.kind !== 'embedded' || typeof document === 'undefined' || !document.fonts || !document.fonts.load) return;
  const k = `${name}|${wt}|${ital ? 1 : 0}`;
  if (asked.has(k)) return;
  asked.add(k);
  try {
    const p = document.fonts.load(`${ital ? 'italic ' : ''}${wt} 16px "${name}"`);
    if (p && p.then)
      p.then(
        () => fontHooks.onLoad && fontHooks.onLoad(),
        () => {}
      );
  } catch (_) {}
}
/** The @font-face rules of the built-in fonts as the page carries them ('' without the page): for the markup that is printed or saved. */
export function fontFaceCss() {
  try {
    const el = document.getElementById('kfonts');
    return el ? el.textContent : '';
  } catch (_) {
    return '';
  }
}
