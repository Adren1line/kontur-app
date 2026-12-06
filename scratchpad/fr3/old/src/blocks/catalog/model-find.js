/**
 * blocks/catalog/model-find
 *
 * «Row of the specification → record of the model library»: by the article (the field `art` of the row, or a token of its name such as
 * «TECE 760020 …», «Poloplast POLO-KAL NG 02347 …», «арт. 173H9130.10») and by the exact name of the record. The indexes are built once for a
 * version of the database (LIBMODELS); nothing is read from the geometry files. The generators of the rows in the discipline blocks are not touched.
 */
import { LIBMODELS } from './model-db.js';

/** A name for matching: lower case, «ё» = «е», no quotes, one space between words. */
function libNameNorm(s) {
  return String(s == null ? '' : s)
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[«»"“”„]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
/** An article for matching: lower case, no spaces; '' for an empty or «уточнить» / «—» article. */
function libArtNorm(s) {
  const t = String(s == null ? '' : s)
    .toLowerCase()
    .replace(/[\s_]/g, '');
  return /^(уточнить|—|–|-|n\/a)?$/.test(t) ? '' : t;
}
let idx = null;
/** The indexes of the database: { art: article → record, name: name → record }; a record with `def` wins among equal keys, then the first one. */
function libFindIndex() {
  if (idx && idx.src === LIBMODELS && idx.n === LIBMODELS.length) return idx;
  const art = new Map(),
    name = new Map();
  const put = (m, k, r) => {
    if (!k) return;
    const o = m.get(k);
    if (!o || (r.def && !o.def)) m.set(k, r);
  };
  for (const r of LIBMODELS) {
    const a = libArtNorm(r.art);
    if (a.length >= 4) put(art, a, r);
    put(name, libNameNorm(r.name), r);
  }
  idx = { src: LIBMODELS, n: LIBMODELS.length, art, name };
  return idx;
}
/** The words of a row name that can be an article: at least 4 characters with a digit («763616», «173H9130.10», «POLO-KAL»), no trailing punctuation. */
function libArtTokens(name) {
  const out = [];
  for (const t of String(name || '').match(/[0-9A-Za-zА-Яа-я][0-9A-Za-zА-Яа-я.\-/]*/g) || []) {
    const w = t.replace(/[.\-/]+$/, '');
    if (w.length >= 4 && /\d/.test(w)) out.push(w);
  }
  return out;
}
/**
 * The record of the model library for a row of the specification: by the article, by an article inside the name, by the exact name; null when nothing fits.
 * @param {{art?:string, name?:string}} row
 * @returns {object|null}
 */
export function libModelFind(row) {
  if (!row) return null;
  const I = libFindIndex();
  const a = libArtNorm(row.art);
  if (a && I.art.has(a)) return I.art.get(a);
  const name = String(row.name || '');
  for (const w of libArtTokens(name)) {
    const r = I.art.get(libArtNorm(w));
    if (r) return r;
  }
  const n1 = libNameNorm(name);
  if (I.name.has(n1)) return I.name.get(n1);
  // the name of the specification adds the area or the place after « · »: «… · 12.5 м²»
  const n2 = libNameNorm(name.split(' · ')[0]);
  return n2 !== n1 && I.name.has(n2) ? I.name.get(n2) : null;
}
