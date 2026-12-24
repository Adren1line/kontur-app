/**
 * blocks/electrical/mech-models
 *
 * The mechanisms of the wiring devices as models of the library (section «electrical», type `mech`): which model a post of a block takes, the
 * groups of its parts, the article of the chosen version, the check of the depth of the backbox. Everything about a mechanism is in `meta` of its
 * record: `mods` — the kinds of posts it draws (MODK), `front` / `back` — how far it stands out of the finish and goes into the box, `cover`,
 * `coverR` — the face plate (the window of the frame), `plate`, `pitch`, `screws`, `wireGap` — the free depth behind it for the wires,
 * `groups` — the parts: `face` (in the colour of the mechanism), `inner`, `plate` (the support with its screws) and `back` (behind the support); the
 * common parts of several mechanisms are records of the type `mech-part`, taken by `use` ([{ id, parts }]). `arts` — the articles: `mod` — the kind of the
 * post, `parts` — its parts of `opt` (the versions of the face), `tint`, `back`, `noCol`, `quick` (the version with quick terminals); `cols` — the codes of the
 * colours; `far` — the rectangles of the face of the plain stand-in. `ser` — the series of the record: 'gal' — ArtGallery, none — AtlasDesign; `use` can also have
 * `sink` — how much deeper these parts stand, mm, `z` — how much higher, `opt` — those of them that are put only when the article names them; `mono` — a device without a frame.
 * `surf` — { glass: ids, lit: ids }: the parts of glass and the shining signs of a screen, `skin` — { colour: { part: colour } }: a face that is not the colour of the
 * mechanism (the first one is taken for the other colours), `shade` — { part: how much lighter or darker than the mechanism }.
 * ArtGallery takes the mechanisms of AtlasDesign it has no own ones for by the adapter GAL00••08 (catalogue 4842955 p. 39, 47).
 * Frame of the model: y = 0 — the plane of the finish (the back of the support), +y into the room, z up; −x of the model is on the right for the viewer.
 */
import { changed, pushUndo } from '../../core/history.js';
import { surfDesc } from '../../core/surface.js';
import { libModel, libModelInfo, libModelPut, libModelReady, libModelsOf } from '../catalog/index.js';
import { devBackbox } from './backboxes.js';
import { btKey } from './bticino-3d.js';
import { btDeepest, btIssues } from './bticino.js';
import { blkNorm, serKey } from './device-series.js';
import { MODK } from './devices.js';
import { frameKey3, frameRec, mech44Art } from './frame-models.js';

/** Kinds of posts that the flush series draws by their own picture (devices-3d): the models of AtlasDesign take them in AtlasDesign only. */
const OWN_PIC = ['su', 'sw1', 'sw2', 'swp', 'swx', 'swp2', 'swx2', 'dim', 'btn', 'therm', 'tv', 'rj', 'rj2', 'blank'];
/** Series whose articles are known: AtlasDesign and ArtGallery. */
const MADE = ['atlas', 'gal'];
/** Records of mechanisms in the adapter of ArtGallery: { id of the record: the same record with the adapter among its common parts }. */
const adRecs = {};
/** The record of a mechanism of AtlasDesign put into the frame of ArtGallery by the adapter. */
const inAdapter = rec =>
  (adRecs[rec.id] = adRecs[rec.id] || {
    ...rec,
    meta: { ...rec.meta, adapter: true, use: [...(rec.meta.use || []), { id: 'gal-adapter', parts: ['adapter'] }] }
  });
/** The article of the adapter ArtGallery. */
export const adapterArt = b =>
  libModelInfo('gal-adapter').art.replace('••', kindArts('s', 'gal')[0].rec.meta.cols[b.col] || '••');
/** The devices without a frame go after the ordinary mechanisms: the first article is what a new post gets. */
const monoLast = L => [...L.filter(q => !q.rec.meta.mono), ...L.filter(q => q.rec.meta.mono)];
/**
 * Articles of the kind k: [{ rec, a }]; `a.mod` — the kind an article is of (a record without it has one article for all its kinds).
 * ser 'gal' — ArtGallery: its own ones first, then those of AtlasDesign it has no own version of, in the adapter.
 */
const kindArts = (k, ser) => {
  const of = s =>
    libModelsOf('electrical', 'mech').flatMap(rec =>
      rec.meta.ser === s && rec.meta.mods.includes(k)
        ? rec.meta.arts.filter(a => !a.mod || a.mod === k).map(a => ({ rec, a }))
        : []
    );
  if (ser !== 'gal') return monoLast(of(undefined));
  const own = of('gal');
  return monoLast([
    ...own,
    ...of(undefined)
      .filter(q => !own.some(o => o.a.k === q.a.k))
      .map(q => ({ rec: inAdapter(q.rec), a: q.a }))
  ]);
};
/**
 * The record of the model a post is drawn by, or null (the kind has no model and is drawn by devices-3d).
 * @param {string} k kind of the post (MODK)
 * @returns {object|null}
 */
export function mechRec(k) {
  const q = kindArts(k)[0];
  return q ? q.rec : null;
}
/**
 * The mechanism of a post of a block: the record, the article by the chosen version (`blk.vers`, for the power sockets — `blk.term`) or the first one, and
 * whether it was chosen; null — the post is drawn without a model.
 * @param {object} b block
 * @param {number} i post, from 0
 * @returns {{k:string, rec:object, a:object, set:boolean, quick:boolean}|null}
 */
export function postMech(b, i) {
  const k = b.mods[i],
    sk = serKey(b);
  if (!k || sk === 'bt' || (OWN_PIC.includes(k) && sk === 'flush')) return null;
  const L = kindArts(k, sk);
  if (!L.length) return null;
  const v = String((k === 's' ? b.term : (b.vers || {})[i]) || ''),
    q = L.find(x => x.a.k === v),
    s = !q && L.find(x => x.a.quick && x.a.k + 'S' === v),
    p = q || s || L[0];
  // the mechanisms IP44 of ArtGallery have the mark on the face
  const a = p.rec.meta.ser && mech44Art(b, k) ? { ...p.a, parts: [...(p.a.parts || []), 'ip44'] } : p.a;
  return { k, rec: p.rec, a, set: !!(q || s), quick: !!s };
}
/** The mechanisms of the posts of a block (postMech), null at a post without a model. */
const blkMechs = b => blkPosts(b).map((_, i) => postMech(b, i));
/**
 * The versions a post can be given: [value, label] for a select; [] — the kind has one version at most, or the block is of another series.
 * @param {object} b block
 * @param {number} i post, from 0
 */
export function postVersions(b, i) {
  const k = b.mods[i];
  if (!MADE.includes(serKey(b)) || k === 's') return [];
  // a device without a frame is offered to a block of one post only (the one already chosen stays in the list)
  const one = blkPosts(b).length === 1,
    v = (b.vers || {})[i],
    L = kindArts(k, serKey(b)).filter(q => one || !q.rec.meta.mono || q.a.k === v);
  return L.flatMap(({ a, rec }) => [
    [a.k, `${a.art} — ${a.name}${rec.meta.adapter ? ' (AtlasDesign через адаптер)' : ''}`],
    ...(a.quick ? [[a.k + 'S', `${a.art}S — ${a.name}, быстрозажимные клеммы`]] : [])
  ]);
}
/** The versions a new block gets: the first article of every post in its series ({ post: version }); the power sockets keep «не указано». */
export function defVers(mods, b) {
  const V = {};
  mods.forEach((k, i) => {
    const q = kindArts(k, b && serKey(b))[0];
    if (q && q.a.mod) V[i] = q.a.k;
  });
  return V;
}
/** Kinds of the posts of a block. */
const blkPosts = b => b.mods.slice(0, Math.max(1, b.posts | 0));
/** Is a block one device without a frame (the thermostat GAL00••38). */
export const blkMono = b => blkPosts(b).length === 1 && !!((postMech(b, 0) || {}).rec || { meta: {} }).meta.mono;
/** The devices without a frame give way to the ordinary mechanisms of their kinds in a block of several posts. */
export function unMono(b) {
  blkPosts(b).forEach((k, i, L) => {
    const q = L.length > 1 && postMech(b, i);
    if (q && q.rec.meta.mono) b.vers = { ...b.vers, [i]: kindArts(k, serKey(b))[0].a.k };
  });
}
/** Ids of the models a mechanism is put together of: its own one and the records with the common parts (`meta.use`). */
const mechIds = rec => [rec.id, ...(rec.meta.use || []).map(u => u.id)];
/** Are all the models of a mechanism loaded. */
export const mechReady = rec => mechIds(rec).every(libModelReady);

/**
 * How deep into the wall the mechanism is moved from the plane of the finish, mm: 0 with a frame; without a frame (the flush series) its face goes down
 * to the level of the other flush inserts, but not into the bottom of the box.
 * @param {object} b block (blkNorm)
 * @param {object} rec record of the mechanism
 * @param {number} top level of the face of the flush inserts, mm
 * @param {object|null} box record of the backbox
 */
export function mechSink(b, rec, top, box) {
  if (serKey(b) !== 'flush') return 0;
  const s = rec.meta.front - top;
  return box ? Math.max(0, Math.min(s, box.meta.dep - rec.meta.back - 0.5)) : s;
}
/** The surface of a part of a record by its `meta.surf`: the glass of a face, a shining sign; null — an ordinary part. */
export const partSurf = (r, id) => {
  const k = Object.keys(r.meta.surf || {}).find(q => r.meta.surf[q].includes(id));
  return k ? surfDesc(k) : null;
};
/** The colours of the parts of a face that are not in the colour of the mechanism (`meta.skin`): those of the colour named, or the first ones. */
export const skinOf = (r, name) => (r.meta.skin ? r.meta.skin[name] || Object.values(r.meta.skin)[0] : {});
/**
 * Puts the parts of a mechanism into a mesh builder in the frame of the device (x along the wall, y into the wall, z up): its own ones and the common
 * parts of `meta.use` (the support, the claws). The parts of `meta.opt` are the versions of the face: only those of the article are put.
 * @param {object} mb mesh builder
 * @param {object} rec record of the mechanism
 * @param {number} cx middle of the post
 * @param {number} cz
 * @param {{groups:string[], a?:object, sink?:number, col?:function(string, boolean):(string|null)}} o groups — which groups of parts; a — the article; col(id, face) — the
 *   colour of a part (null — of the model), face — it is of the group `face`
 * @returns {boolean} false — a model is not loaded yet, nothing is drawn
 */
export function mechPut(mb, rec, cx, cz, o) {
  // every model is asked for at once: they are loaded together
  const ms = mechIds(rec).map(libModel);
  if (ms.some(m => !m)) return false;
  const s = o.sink || 0,
    a = o.a || {},
    has = id => (a.parts || []).includes(id);
  const put = (m, r, u) => {
    const map = (x, y, z) => [cx - x, s + ((u && u.sink) || 0) - y, cz + z + ((u && u.z) || 0)];
    for (const g of o.groups)
      for (const id of r.meta.groups[g] || []) {
        if (u && !u.parts.includes(id)) continue;
        if (((u || r.meta).opt || []).includes(id) && !has(id)) continue;
        const col = (o.col && o.col(id, g === 'face')) || (a.tint && a.tint[id]) || null;
        mb.surf(partSurf(r, id));
        libModelPut(mb, m, [id], map, false, col, false, { ownLod: true, seams: 0.85 });
        mb.surf(null);
      }
  };
  put(ms[0], rec, null);
  (rec.meta.use || []).forEach((u, i) => put(ms[i + 1], libModelInfo(u.id), u));
  return true;
}
/** What the 3D of a device depends on besides itself: are the models of its mechanisms and of its frame loaded. */
export function mechKey(e) {
  if (!e.blk && !e.kind) return '';
  if (e.blk && serKey(e.blk) === 'bt') return btKey(e.blk);
  const R = new Set((e.blk ? blkMechs(e.blk) : [{ rec: mechRec('s') }]).filter(q => q && q.rec).map(q => q.rec));
  const f = e.blk ? frameKey3(e.blk) : '';
  return R.size || f ? '|m' + [...R].map(r => (mechReady(r) ? 1 : 0)).join('') + f : '';
}
/** The versions of the socket a block can be given (`blk.term`): [value, label] for a select; [] — the block has no such socket or is of another series. */
export function mechVersions(b) {
  const q = MADE.includes(serKey(b)) && blkPosts(b).includes('s') ? kindArts('s', serKey(b))[0] : null;
  return q ? q.rec.meta.arts.map(a => [a.k, `${a.art} — ${a.label}`]) : [];
}
/**
 * The article of a post by its version and colour: 'ATN000143'; the dots stay when the maker has no such colour; '' — the version is not chosen
 * or the series has no articles. In the frame Aqua — the article of the mechanism IP44, '' — there is none.
 * @param {object} b block
 * @param {number} i post, from 0
 */
export function mechArt(b, i) {
  if (!MADE.includes(serKey(b))) return '';
  const w = mech44Art(b, b.mods[i]);
  if (w != null) return w;
  const q = postMech(b, i);
  if (!q || !q.set) return '';
  const c = q.rec.meta.cols[b.col],
    no = (q.quick ? q.a.quick.noCol : q.a.noCol) || [];
  return (q.a.art + (q.quick ? 'S' : '')).replace('••', c && !no.includes(c) ? c : '••');
}
/**
 * The check of the depth of the backbox: the mechanism itself, and the place for the wires behind it (`wireGap`, GOST 7396.1-89, sheet C2a: at least 7 mm between
 * the base of a socket and the bottom of its box; the same place is taken for the other mechanisms). One remark for a block.
 * @param {object} e device
 * @param {Function} add add(element, level, text, point)
 */
export function mechDepthIssues(e, add) {
  const box = e.blk ? devBackbox(e) : null;
  if (!box) return;
  const b = blkNorm(e.blk);
  // the flush and the user's own series have mechanisms of their own, of an unknown depth
  if (serKey(b) === 'flush' || serKey(b) === 'own') return;
  const dep = box.meta.dep;
  let worst = null;
  if (serKey(b) === 'bt') {
    const d = btDeepest(b);
    if (d) worst = { q: { a: { name: d.name, mod: 1 }, rec: { meta: { wireGap: d.gap } } }, back: d.back };
  }
  for (const q of blkMechs(b)) {
    const back = q ? q.a.back || q.rec.meta.back : 0;
    if (back && (!worst || back > worst.back)) worst = { q, back };
  }
  if (!worst || dep - worst.back >= worst.q.rec.meta.wireGap) return;
  const { q, back } = worst,
    gap = Math.round((dep - back) * 10) / 10,
    mm = v => String(v).replace('.', ','),
    sock = !q.a.mod;
  add(
    e,
    gap < 0 ? 'bad' : 'warn',
    gap < 0
      ? `Механизм ${sock ? 'розетки' : `«${q.a.name}»`} не помещается в подрозетник: за суппортом ${mm(back)} мм, глубина коробки ${dep} мм. Возьмите глубокую коробку.`
      : `В подрозетнике мало места для проводов: за механизмом ${sock ? 'розетки' : `«${q.a.name}»`} ${mm(back)} мм остаётся ${mm(gap)} мм до дна коробки (${dep} мм), нужно не меньше ${q.rec.meta.wireGap} мм (ГОСТ 7396.1-89, лист С2а). Возьмите глубокую коробку.`,
    e.p
  );
}
/**
 * What the maker does not have: the number of posts of the chosen frame, the colour of a chosen mechanism, a mechanism IP44 for the frame Aqua
 * (the ordinary IP20 ones do not fit it, catalogue 4842955 p. 74).
 * @param {object} e device
 * @param {Function} add add(element, level, text, point, acts)
 */
export function mechCatalogIssues(e, add) {
  if (e.blk && serKey(e.blk) === 'bt') btIssues(e, add);
  if (!e.blk || !MADE.includes(serKey(e.blk))) return;
  const b = blkNorm(e.blk),
    fr = frameRec(b),
    n = blkPosts(b).length;
  if (fr && !fr.meta.posts.includes(n))
    add(
      e,
      'warn',
      `Рамки «${fr.series}» на ${n} поста (постов) у производителя нет: есть на 1–${fr.meta.posts.length}.`,
      e.p
    );
  const names = L => [...new Set(L)].map(x => `«${x}»`).join(', ');
  if (fr && fr.meta.mech44) {
    const bad = blkPosts(b).filter(k => !mech44Art(b, k));
    if (bad.length)
      add(
        e,
        'warn',
        `В рамку IP44 «${fr.series}» обычные механизмы (IP20) не ставятся: ${names(bad.map(k => MODK[k].n))}. Своих механизмов IP44 этого вида нет: есть ${names(Object.keys(fr.meta.mech44).map(k => MODK[k].n))}. Смените механизм или рамку.`,
        e.p
      );
    return;
  }
  const mono = n > 1 && blkMechs(b).find(q => q && q.rec.meta.mono);
  if (mono) {
    const r = kindArts(mono.k, serKey(b))[0],
      w = mono.rec.meta.cover;
    const run = () => {
      pushUndo();
      unMono(e.blk);
      changed();
    };
    add(
      e,
      'warn',
      `${mono.a.name} (${mono.a.art}) — без рамки, ${w} × ${w} мм: в ряд с другими постами не ставится. Замените его рамочным ${r.a.art} или вынесите в отдельный блок.`,
      e.p,
      [{ l: `Заменить на ${r.a.art}`, t: r.a.name, run }]
    );
  }
  const no = blkMechs(b).filter((q, i) => q && q.set && /••/.test(mechArt(b, i)));
  if (no.length && b.col !== 'антрацит')
    add(
      e,
      'info',
      `Цвет «${b.col}» у производителя не выпускается: ${names(no.map(q => q.a.name || MODK[q.k].n))}.`,
      e.p
    );
}
