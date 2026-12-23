/**
 * core/doc-sanitize.js
 *
 * Checks a project or a catalogue model read from outside (a file, the browser's autosave, a library, the converter)
 * before it becomes the document: the first of three layers against markup in someone else's file (the second is
 * escaping at output — esc / safeCol / escNum, the third is the template lint tools/html-lint.js in npm test).
 * One generic walk, no hand-written schema per type:
 * - keys __proto__ / constructor / prototype are dropped; depth, node count and string length are limited;
 * - element ids are integers (an element without one is dropped), references (host, ent, from, to, …) are numbers,
 *   objects or plain tokens, otherwise they are cleared;
 * - a field that holds a number in the demo projects (core/doc-schema.js, tools/doc-schema.js) holds a finite number:
 *   a numeric string is converted, anything else is dropped (the reader's default applies); non-finite numbers anywhere → 0;
 * - colours (col, color, …Col) are #hex, rgb() or a plain word; photos and thumbnails are data:image/(png|jpeg|webp);base64;
 * - enumerations (type, kind, status, lvl, …) are plain tokens without markup characters;
 * - explicit rules for S.x lists: sheets, levels, AR notes, agent runs.
 * Strings stay strings: text is escaped where it is shown.
 */
import { DOC_NUM_PATHS } from './doc-schema.js';

/** Limits of a document read from outside. */
const DOC_LIMITS = { str: 20000, img: 12000000, depth: 60, nodes: 3000000, json: 400000000 };
const BAD_KEY = new Set(['__proto__', 'constructor', 'prototype']);
const NUM_PATHS = new Set();
for (const [k, v] of Object.entries(DOC_NUM_PATHS)) for (const p of v.split(' ')) NUM_PATHS.add(k + p);
// S.x fields written by the program but absent from the demo projects
for (const p of [
  '.arNotes[].no',
  '.arNotes[].lv',
  '.arNotes[].z',
  '.arNotes[].p.x',
  '.arNotes[].p.y',
  '.arNotes[].ent',
  '.agRuns[].rounds',
  '.agRuns[].fixed',
  '.agRuns[].applied.created',
  '.agRuns[].applied.changed',
  '.agRuns[].applied.deleted',
  '.agRuns[].notes[].id',
  '.ar.eye',
  '.ar.fov',
  '.ar.stride',
  '.ar.geo.lat',
  '.ar.geo.lon',
  '.ar.geo.north'
])
  NUM_PATHS.add('x' + p);
// element fields written by the program but absent from the demo projects: the free outline of a slab opening (points and bulges)
for (const p of ['E<shole>.pts[].x', 'E<shole>.pts[].y', 'E<shole>.b[]']) NUM_PATHS.add(p);
// the angles of the parts of a sewer riser turned by hand (blocks/plumbing/asm-riser-edit.js)
for (const p of ['.tees[].a', '.footA', '.revA', '.turn']) NUM_PATHS.add('E<asm>.cfg' + p);

const COLOR_KEY = /^(col|color|colour|shade|fill|stroke|bg)$|(Col|Color|Colour)$|^[a-z]{1,6}col$|^col[A-Z]/;
const IMG_KEY = /^(photo|thumb|thumbnail|preview|image|png|jpg)$/;
const ENUM_KEY =
  /^(type|kind|k|sys|src|lvl|status|state|mode|side|dir|orient|fmt|stamp|unit|units|op|shape|form|role|verdict|conf)$/;
const REF_KEY = /^(host|ent|from|to|run|wall|asset|inst)$/;
const IMG_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=\s]*$/;
/** True for a string with no markup characters (quotes, angle brackets, &, =, ;, backslash, braces, control codes). */
const plainToken = v => typeof v === 'string' && v.length <= 400 && !/[<>"'`&=;\\{}\u0000-\u001f]/.test(v);

/** A colour safe in markup and CSS: #rgb / #rrggbb / #rrggbbaa; otherwise the fallback (default '#d9dde3'). */
export const safeCol = (c, fb = '#d9dde3') => (/^#[0-9a-fA-F]{3,8}$/.test(String(c ?? '')) ? String(c) : fb);
/** A colour value of a document: #hex, rgb()/hsl() of numbers or a plain word ('white', 'белый'); otherwise null. */
function docColor(v) {
  if (typeof v !== 'string') return null;
  if (/^#[0-9a-fA-F]{3,8}$/.test(v)) return v;
  if (/^(rgb|hsl)a?\([\d.,\s%]{1,60}\)$/i.test(v)) return v;
  if (/^[\p{L}\p{N} _\-]{0,40}$/u.test(v)) return v;
  return null;
}
/** A picture safe as src: a data:image/(png|jpeg|webp);base64 URL within the size limit; otherwise null. */
export function safeImg(v) {
  return typeof v === 'string' && v.length <= DOC_LIMITS.img && IMG_RE.test(v) ? v : null;
}

/** A PDF safe as a stored file: a data:application/pdf;base64 URL within the size limit; otherwise null. */
function safePdf(v) {
  return typeof v === 'string' && v.length <= DOC_LIMITS.img && /^data:application\/pdf;base64,[A-Za-z0-9+/=]*$/.test(v)
    ? v
    : null;
}
/** A web address safe to put into a link: http or https only, no spaces or control codes, at most 2000 characters; otherwise ''. The result is the address as the URL parser writes it. */
export function safeUrl(v) {
  if (typeof v !== 'string') return '';
  const s = v.trim();
  if (!s || s.length > 2000 || /[\u0000-\u0020\u007f<>"'`\\]/.test(s) || !/^https?:\/\/[^/?#]+/i.test(s)) return '';
  try {
    const u = new URL(s);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : '';
  } catch (e) {
    return '';
  }
}

/** Generic walk of a value: returns the cleaned value (undefined — drop the field). ctx counts nodes. */
function sanVal(v, path, key, depth, ctx) {
  if (++ctx.n > DOC_LIMITS.nodes) throw new Error('В файле слишком много данных');
  if (depth > DOC_LIMITS.depth) {
    ctx.cut++;
    return undefined;
  }
  if (v === null || typeof v === 'boolean') return v;
  const numPath = NUM_PATHS.has(path);
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) {
      ctx.fixed++;
      return 0;
    }
    return v;
  }
  if (typeof v === 'string') {
    if (numPath) {
      ctx.fixed++;
      const n = /^\s*-?\d+(\.\d+)?(e-?\d+)?\s*$/i.test(v) ? Number(v) : NaN;
      return Number.isFinite(n) ? n : path.endsWith('[]') ? 0 : undefined;
    }
    if (key === 'pdf') {
      const p = safePdf(v);
      if (p === null && v) ctx.fixed++;
      return p;
    }
    if (IMG_KEY.test(key)) {
      const s = safeImg(v);
      if (s === null && v) ctx.fixed++;
      return s;
    }
    if (COLOR_KEY.test(key)) {
      const c = docColor(v);
      if (c === null) {
        ctx.fixed++;
        return '#888888';
      }
      return c;
    }
    if (ENUM_KEY.test(key) || key === 'id' || REF_KEY.test(key)) {
      if (plainToken(v)) return v;
      ctx.fixed++;
      return undefined;
    }
    if (v.length > DOC_LIMITS.str) {
      ctx.fixed++;
      return v.slice(0, DOC_LIMITS.str);
    }
    return v;
  }
  if (Array.isArray(v)) {
    const out = [];
    for (const x of v) {
      const r = sanVal(x, path + '[]', key, depth + 1, ctx);
      // an object of a list whose id was refused is dropped as a whole
      if (r !== undefined && !(r && r.__bad)) out.push(r);
    }
    return out;
  }
  if (typeof v === 'object') {
    if (typeof v.byteLength === 'number') return v; // typed arrays of unpacked meshes
    if (numPath) {
      ctx.fixed++;
      return undefined;
    }
    const o = {};
    for (const k of Object.keys(v)) {
      if (BAD_KEY.has(k)) {
        ctx.fixed++;
        continue;
      }
      const sub = path + '.' + (/^\d+$/.test(k) ? '*' : k);
      let r;
      // other levels: x.lv.ents.<id> — element lists
      if (path === 'x.lv.ents' && Array.isArray(v[k])) r = sanEnts(v[k], depth + 1, ctx);
      else r = sanVal(v[k], sub, k, depth + 1, ctx);
      if (r !== undefined && !(r && r.__bad)) o[k] = r;
      else if (k === 'id' && v[k] != null) {
        ctx.dropped++;
        return { __bad: 1 };
      }
    }
    return o;
  }
  ctx.fixed++;
  return undefined;
}
/** An element list: elements without an integer id or with a type that is not a plain token are dropped. */
function sanEnts(list, depth, ctx) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const e of list) {
    if (!e || typeof e !== 'object' || Array.isArray(e)) {
      ctx.dropped++;
      continue;
    }
    let id = e.id;
    if (typeof id === 'string' && /^\d{1,15}$/.test(id)) id = Number(id);
    if (!Number.isInteger(id) || typeof e.type !== 'string' || !/^[A-Za-z][\w-]{0,40}$/.test(e.type)) {
      ctx.dropped++;
      continue;
    }
    const r = sanVal(Object.assign({}, e, { id }), 'E<' + e.type + '>', '', depth, ctx);
    if (!r || r.__bad) {
      ctx.dropped++;
      continue;
    }
    for (const k of ['host']) if (k in e && r[k] === undefined) r[k] = null;
    out.push(r);
  }
  return out;
}
/**
 * The picture store of the sheets (S.x.pics, blocks/views/pic-store) and the items `pic`: only plain references, data:image/(png|jpeg|webp) pictures
 * (an SVG or any other data URL is dropped), sane sizes; an item whose reference is not plain is dropped.
 */
function sanPics(x, ctx) {
  const REF = /^[A-Za-z0-9_-]{4,48}$/;
  if (x.pics !== undefined) {
    const out = {};
    if (x.pics && typeof x.pics === 'object' && !Array.isArray(x.pics))
      for (const [k, p] of Object.entries(x.pics)) {
        const img = p && typeof p === 'object' ? safeImg(p.image) : null;
        if (REF.test(k) && img) {
          const w = Math.round(+p.w),
            h = Math.round(+p.h);
          out[k] = {
            image: img,
            w: w > 0 && w <= 20000 ? w : 1,
            h: h > 0 && h <= 20000 ? h : 1,
            n: typeof p.n === 'string' ? p.n.slice(0, 120) : ''
          };
        } else ctx.dropped++;
      }
    else ctx.dropped++;
    if (Object.keys(out).length) x.pics = out;
    else delete x.pics;
  }
  if (x.proj && Array.isArray(x.proj.sheets))
    for (const sh of x.proj.sheets)
      if (Array.isArray(sh.items))
        sh.items = sh.items.filter(it => {
          if (!it || it.t !== 'pic') return true;
          if (!it.src || typeof it.src !== 'object' || typeof it.src.ref !== 'string' || !REF.test(it.src.ref)) {
            ctx.dropped++;
            return false;
          }
          it.fit = it.fit === 'fill' || it.fit === 'crop' ? it.fit : 'fit';
          for (const k of ['cu', 'cv', 'cz']) if (!Number.isFinite(+it[k])) delete it[k];
          it.rot = [0, 90, 180, 270].includes(+it.rot) ? +it.rot : 0;
          return true;
        });
}
/**
 * The help of the elements (S.x.help, blocks/views/help-store) and the store of the files (S.x.files, PDF): an item holds a kind from the list,
 * a title, and at least one of: an address (http / https only), a reference to a picture or a file of the stores (plain tokens), a text;
 * it belongs to one element (`ent`, an integer) or to a position of the specification (`pos`, a short text). Files are data:application/pdf only.
 */
function sanHelp(x, ctx) {
  const REF = /^[A-Za-z0-9_-]{4,48}$/;
  if (x.files !== undefined) {
    const out = {};
    if (x.files && typeof x.files === 'object' && !Array.isArray(x.files))
      for (const [k, p] of Object.entries(x.files)) {
        const pdf = p && typeof p === 'object' ? safePdf(p.pdf) : null;
        if (REF.test(k) && pdf)
          out[k] = {
            pdf,
            n: typeof p.n === 'string' ? p.n.slice(0, 120) : '',
            size: Number.isFinite(+p.size) && +p.size >= 0 ? Math.round(+p.size) : 0
          };
        else ctx.dropped++;
      }
    else ctx.dropped++;
    if (Object.keys(out).length) x.files = out;
    else delete x.files;
  }
  if (x.help !== undefined) {
    const KINDS = ['link', 'drawing', 'manual', 'note'];
    const items = [];
    const src = x.help && typeof x.help === 'object' && Array.isArray(x.help.items) ? x.help.items : [];
    if (!src.length && x.help && x.help.items !== undefined) ctx.dropped++;
    const ids = new Set();
    for (const it of src) {
      if (!it || typeof it !== 'object' || !KINDS.includes(it.kind) || !plainToken(it.id) || ids.has(it.id)) {
        ctx.dropped++;
        continue;
      }
      const o = { id: it.id, kind: it.kind, title: String(it.title == null ? '' : it.title).slice(0, 200) };
      const url = it.url ? safeUrl(it.url) : '';
      if (it.url && !url) ctx.dropped++;
      if (url) o.url = url;
      if (typeof it.pic === 'string' && REF.test(it.pic)) o.pic = it.pic;
      if (typeof it.file === 'string' && REF.test(it.file)) o.file = it.file;
      if (typeof it.text === 'string' && it.text.trim()) o.text = it.text.slice(0, 8000);
      if (typeof it.name === 'string' && it.name) o.name = it.name.slice(0, 120);
      if (!(o.url || o.pic || o.file || o.text)) {
        ctx.dropped++;
        continue;
      }
      if (Number.isInteger(it.ent)) o.ent = it.ent;
      else if (typeof it.pos === 'string' && it.pos && it.pos.length <= 300 && !/[\u0000-\u001f]/.test(it.pos))
        o.pos = it.pos;
      else {
        ctx.dropped++;
        continue;
      }
      ids.add(o.id);
      items.push(o);
    }
    if (items.length) x.help = { items };
    else delete x.help;
  }
}
/** S.x lists with their own rules (after the generic walk): ids and numbers that the interface puts into markup. */
function sanX(x, ctx) {
  const keep = (arr, ok) => (Array.isArray(arr) ? arr.filter(it => (ok(it) ? true : (ctx.dropped++, false))) : arr);
  const intId = it => it && typeof it === 'object' && Number.isInteger(it.id);
  if (x.proj && Array.isArray(x.proj.sheets)) {
    x.proj.sheets = keep(x.proj.sheets, intId);
    for (const sh of x.proj.sheets) if (Array.isArray(sh.items)) sh.items = keep(sh.items, intId);
  }
  sanPics(x, ctx);
  sanHelp(x, ctx);
  if (x.lv && Array.isArray(x.lv.list)) x.lv.list = keep(x.lv.list, intId);
  if (Array.isArray(x.arNotes)) {
    x.arNotes = keep(x.arNotes, n => n && typeof n === 'object' && (Number.isInteger(n.id) || plainToken(n.id)));
    for (const n of x.arNotes) {
      if (!Number.isFinite(n.no)) n.no = 0;
      if ('photo' in n) n.photo = safeImg(n.photo);
    }
  }
  if (Array.isArray(x.agRuns)) {
    const ST = [
      'review',
      'accepted',
      'rejected',
      'checked',
      'draft',
      'confirm',
      'understanding',
      'building',
      'checking',
      'error'
    ];
    const LVL = ['bad', 'warn', 'info', 'ok'];
    x.agRuns = keep(x.agRuns, r => r && typeof r === 'object' && (r.id == null || plainToken(String(r.id))));
    for (const r of x.agRuns) {
      if (r.status != null && !ST.includes(r.status)) r.status = 'draft';
      if (typeof r.task !== 'string') r.task = r.task == null ? '' : String(r.task);
      if (!Array.isArray(r.notes)) r.notes = [];
      r.notes = r.notes.filter(n => n && typeof n === 'object');
      for (const n of r.notes) if (!LVL.includes(n.lvl)) n.lvl = 'info';
      if (r.applied && typeof r.applied === 'object')
        for (const k of ['created', 'changed', 'deleted']) if (!Number.isFinite(r.applied[k])) r.applied[k] = 0;
      if ('rounds' in r && !Number.isFinite(r.rounds)) r.rounds = 0;
    }
  }
}

/**
 * Cleans a parsed project (the object restore() reads) in place of trust: returns a new object; stats of what was
 * changed are in the non-enumerable field __san ({fixed, dropped}).
 */
function docSanitize(o) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error('Файл не похож на проект Контура');
  const ctx = { n: 0, fixed: 0, dropped: 0, cut: 0 };
  const out = {};
  for (const k of Object.keys(o)) {
    if (BAD_KEY.has(k)) continue;
    if (k === 'ents') out.ents = sanEnts(o.ents, 1, ctx);
    else {
      const r = sanVal(o[k], k, k, 1, ctx);
      if (r !== undefined && !(r && r.__bad)) out[k] = r;
    }
  }
  if (!Array.isArray(out.ents)) out.ents = [];
  if (!Array.isArray(out.layers)) out.layers = [];
  out.layers = out.layers.filter(l => l && typeof l === 'object' && typeof l.name === 'string');
  if (!Number.isInteger(out.nextId) || out.nextId < 1) out.nextId = 1;
  const maxId = out.ents.reduce((m, e) => Math.max(m, e.id), 0);
  if (out.nextId <= maxId) out.nextId = maxId + 1;
  if (out.x && typeof out.x === 'object' && !Array.isArray(out.x)) sanX(out.x, ctx);
  else if ('x' in out) delete out.x;
  for (const k of ['wtypes', 'profiles']) if (k in out && !Array.isArray(out[k])) delete out[k];
  for (const k of ['elec', 'vent'])
    if (k in out && (!out[k] || typeof out[k] !== 'object' || Array.isArray(out[k]))) delete out[k];
  if ('ceil' in out && !Number.isFinite(out.ceil)) delete out.ceil;
  if ('cur' in out && typeof out.cur !== 'string') delete out.cur;
  if ('curWt' in out && !plainToken(out.curWt)) delete out.curWt;
  Object.defineProperty(out, '__san', {
    value: { fixed: ctx.fixed + ctx.cut, dropped: ctx.dropped },
    enumerable: false
  });
  return out;
}
/** Parses a project JSON string with the size limit and cleans it (docSanitize). */
export function docParse(js) {
  if (typeof js !== 'string') throw new Error('Файл не похож на проект Контура');
  if (js.length > DOC_LIMITS.json) throw new Error('Файл проекта слишком большой');
  return docSanitize(JSON.parse(js));
}

/**
 * Cleans a catalogue model read from outside (project file, library, converter): numbers, colours, thumbnail, meshes and
 * hull of the right types and sizes; ids and names are plain strings. Returns the clean model or null when it is unusable.
 */
export function assetSanitize(a) {
  if (!a || typeof a !== 'object' || Array.isArray(a)) return null;
  const ctx = { n: 0, fixed: 0, dropped: 0, cut: 0 };
  const id = typeof a.id === 'string' && /^[\w.:~\-]{1,120}$/.test(a.id) ? a.id : null;
  if (!id) return null;
  const o = sanVal(a, 'asset', 'asset', 1, ctx);
  if (!o || o.__bad) return null;
  o.id = id;
  for (const k of ['name', 'cat', 'source', 'kind', 'mime'])
    if (k in o) o[k] = typeof o[k] === 'string' ? o[k].slice(0, 400) : o[k] == null ? o[k] : String(o[k]).slice(0, 400);
  if ('tris' in o) o.tris = Number.isFinite(+o.tris) ? Math.max(0, Math.round(+o.tris)) : 0;
  if ('updated' in o && !Number.isFinite(o.updated)) o.updated = 0;
  if ('thumb' in o) o.thumb = safeImg(o.thumb);
  if ('tags' in o)
    o.tags = Array.isArray(o.tags) ? o.tags.filter(t => typeof t === 'string').map(t => t.slice(0, 100)) : [];
  if ('props' in o && (typeof o.props !== 'object' || Array.isArray(o.props) || !o.props)) o.props = {};
  const vec = (v, n) => Array.isArray(v) && v.length === n && v.every(Number.isFinite);
  if (o.bbox && !(vec(o.bbox.min, 3) && vec(o.bbox.max, 3))) o.bbox = { min: [0, 0, 0], max: [0, 0, 0] };
  if ('meshes' in o) {
    o.meshes = Array.isArray(o.meshes)
      ? o.meshes.filter(
          m =>
            m &&
            typeof m === 'object' &&
            (m.pos == null || typeof m.pos === 'string' || typeof m.pos.byteLength === 'number' || Array.isArray(m.pos))
        )
      : [];
    for (const m of o.meshes) {
      if ('color' in m) m.color = safeCol(m.color, '#888888');
      if ('op' in m && !Number.isFinite(m.op)) m.op = 1;
      if (typeof m.tag === 'string') m.tag = m.tag.slice(0, 200);
    }
  }
  if (
    'hull' in o &&
    !(
      Array.isArray(o.hull) &&
      o.hull.every(p =>
        Array.isArray(p) ? p.every(Number.isFinite) : p && Number.isFinite(p.x) && Number.isFinite(p.y)
      )
    )
  )
    delete o.hull;
  if ('anchors' in o) o.anchors = Array.isArray(o.anchors) ? o.anchors.filter(x => x && typeof x === 'object') : [];
  if (
    'data' in o &&
    o.kind === 'file' &&
    !(typeof o.data === 'string' && /^data:[\w.+\-]+\/[\w.+\-]+(;[\w=.\-]+)*;base64,/.test(o.data))
  )
    o.data = '';
  return o;
}
