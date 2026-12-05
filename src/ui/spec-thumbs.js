/**
 * ui/spec-thumbs.js
 *
 * Miniatures of the specification rows, rendered from models (owner 2026-12-05: «миниатюры снимаются с моделей»). The source of a row is chosen in order:
 *  1. a model of the library or an item of the catalogue: the row knows it (`lib`, `asset`) or it is found by the article / the exact name
 *     (blocks/catalog/model-find: «TECE 760020 …», «Poloplast POLO-KAL NG 02347 …»), the geometry of the .kmb file;
 *  2. the object of the project itself: a row that is the whole object (a fixture, a radiator, a socket, a door, a window, a unit) shows its `build3`
 *     alone in a scene without the surroundings; a row of a part of the object (a mixer of a sink, a frame of a socket) does not;
 *  3. a sample of a running material: a piece of a pipe / cable / corrugated tube / duct of its diameter and colour, a bend, a profile section, a sheet,
 *     a plate of a finish with its colour. A row without a reasonable sample has no miniature (nothing is drawn instead).
 * One shared WebGL context renders all of them (ui/catalog.js: thumbShoot); the pictures are cached by the key (model or view + parameters + colour) in memory.
 * A type can decide for itself: `XT.<type>.specThumb(e, row, ctx)` → true (the object itself), false / null (nothing), { lib: id } or { sample: {…} }.
 */
import { byId } from '../blocks/building/index.js';
import { ASSETS, libModel, libModelFind, libModelInfo, libModelPut, libModelWhen } from '../blocks/catalog/index.js';
import { specThumbProvider } from '../blocks/spec/index.js';
import { build3, disposeObj } from '../blocks/view3d/index.js';
import { MB } from '../core/mesh.js';
import { TN, XT } from '../core/xt.js';
import { makeThumb, makeThumbObj } from './catalog.js';

/* ------------------------------------------------------------------ plans */

/** A name for comparison: lower case, «ё» = «е», one space. */
const stNorm = s =>
  String(s == null ? '' : s)
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/\s+/g, ' ')
    .trim();
/** Small string stHash (the cache key of an object: the same parameters give the same picture). */
function stHash(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}
/** Fields of an element that only place it (the picture does not depend on them). */
const ST_PLACE = new Set([
  'id',
  'p',
  'pts',
  'a',
  'b',
  'rot',
  'host',
  'layer',
  'group',
  'rt',
  'fid',
  't',
  's',
  's0',
  's1',
  'x',
  'y',
  'from',
  'to',
  '_ha',
  '_hb',
  '_hp',
  '__lv',
  'ht',
  'hs'
]);
/** The cache key of the picture of an element: its type and everything but the place. */
function thumbObjKey(e) {
  return 'o:' + e.type + ':' + stHash(JSON.stringify(e, (k, v) => (ST_PLACE.has(k) ? undefined : v)));
}
/** The name of an element as its type gives it (the line «Выбрано»), '' when the type has none. */
function stNameOf(e) {
  const X = XT[e.type];
  try {
    return (X && X.name ? X.name(e) : TN[e.type]) || '';
  } catch (_) {
    return '';
  }
}
/** The row names the element itself: the name starts with the name of the element (or the other way round, up to « · »). */
function stNameMatch(e, row) {
  const a = stNorm(stNameOf(e)),
    b = stNorm(String(row.name || '').split(' · ')[0]);
  return !!a && !!b && (b.startsWith(a) || a.startsWith(b));
}
/**
 * The default rules for the types that have no `specThumb` of their own (or whose hook has no opinion): how the row proves it is the whole object —
 * 'primary' the first row of the element in the table, 'name' the name of the row is the name of the element (lights, panels). The types with a hook decide themselves.
 */
const ST_WHOLE = {
  dev: 'name',
  tmod: 'primary'
};
/** Sections that only repeat objects (colours and coatings): no object picture. */
const ST_NOT_OBJ_SEC = /^Цвета и покрытия/;
/** Fields of a number from a name: «Ø250», «DN110», «Ø16×2»; null when none. */
function stDia(name) {
  const m = /(?:Ø|ø|DN|Ду)\s*(\d+(?:[.,]\d+)?)/.exec(name || '');
  return m ? parseFloat(m[1].replace(',', '.')) : null;
}
/** The sample of a running material for a row (a pipe, a cable, a corrugated tube, a duct, a bend, a profile, a sheet, a plate of a finish), or null. */
function stSample(e, row) {
  const n = String(row.name || '');
  const t = e && e.type;
  if (/^Кабель /.test(n) && t === 'wire') {
    const od =
      e.rt && e.rt.od
        ? e.rt.od
        : /×\s*([\d,]+)/.test(n)
          ? 7 + 1.2 * parseFloat(/×\s*([\d,]+)/.exec(n)[1].replace(',', '.'))
          : 9;
    return { k: 'cable', d: Math.round(od * 10) / 10, col: '#dedbd2' };
  }
  if (/^Труба гофрированная/.test(n)) {
    const d = stDia(n);
    return d ? { k: 'corr', d, col: '#8d939b' } : null;
  }
  if (/^Воздуховод гибкий/.test(n)) {
    const d = stDia(n);
    return d ? { k: 'flex', d, col: '#b9bec4' } : null;
  }
  if (/^Воздуховод спирально-навивной/.test(n)) {
    const d = stDia(n);
    return d ? { k: 'duct', d, col: '#b4bac0' } : null;
  }
  if (/^Воздуховод /.test(n) && t === 'duct') {
    if (e.shape === 'rect') return { k: 'rduct', w: e.w || 300, h: e.hh || 200, col: '#b4bac0' };
    const d = e.d || stDia(n);
    return d ? { k: 'duct', d, col: '#b4bac0' } : null;
  }
  if (/^Труба (PE|PP|ПП|PPR|ППР)|^Труба ПП|^Обрезка из трубы/.test(n) && t === 'pipe') {
    const d = e.sys && /^(k|sew|dr|bt)/i.test(e.sys) ? stDia(n) || e.d : e.d || stDia(n);
    if (!d) return null;
    const sew = /канализац|ПП DN|Обрезка/.test(n);
    return { k: 'pipe', d, col: sew ? '#9ea3a8' : stPipeColor(e) };
  }
  if (/^Отвод ПП/.test(n)) {
    const d = stDia(n),
      a = /(\d+(?:[.,]\d+)?)\s*°/.exec(n);
    return d ? { k: 'elbow', d, a: a ? parseFloat(a[1].replace(',', '.')) : 90, col: '#9ea3a8' } : null;
  }
  if (/^Отвод \d+°/.test(n)) {
    const d = stDia(n),
      a = /(\d+)°/.exec(n);
    return d ? { k: 'elbow', d, a: a ? +a[1] : 90, col: '#b4bac0' } : null;
  }
  const pf = /^Профиль (П[СНП])\s*(\d+)\/(\d+)/.exec(n);
  if (pf) return { k: 'prof', w: +pf[2], h: +pf[3], u: pf[1] === 'ПН', col: '#c3c8cd' };
  if (/^(КНАУФ-лист|Лист ГКЛ|Лист ГКЛВ)/.test(n)) return { k: 'sheet', col: /ГКЛВ/.test(n) ? '#a9c3a3' : '#cdcfcb' };
  return null;
}
/** Colour of a pipe by its system. */
function stPipeColor(e) {
  const s = String(e.sys || '');
  if (/gvs|hot|Т3|t3/i.test(s)) return '#d4574f';
  if (/hvs|cold|В1|b1/i.test(s)) return '#3f86c9';
  return '#c9ccd0';
}
/** The plan of one row (see ui/spec-thumbs.js, head): { key, kind: 'asset' | 'lib' | 'obj' | 'sample', … } or null. `first` — the first row of every element. */
function stPlan(row, i, first, byIdFn) {
  if (row.asset) {
    const a = ASSETS.get(row.asset);
    return a && a.meshes && a.bbox ? { key: 'a:' + row.asset, kind: 'asset', id: row.asset } : null;
  }
  if (row.lib) return libModelInfo(row.lib) ? { key: 'l:' + row.lib, kind: 'lib', id: row.lib } : null;
  const m = libModelFind(row);
  if (m) return { key: 'l:' + m.id, kind: 'lib', id: m.id };
  const ids = Array.isArray(row.ids) ? row.ids : [];
  if (!ids.length || ST_NOT_OBJ_SEC.test(row.sec || '')) return null;
  const es = ids.map(byIdFn).filter(Boolean);
  if (!es.length) return null;
  const e = es[0];
  // a type decides for itself
  const X = XT[e.type];
  if (X && X.specThumb) {
    let r;
    try {
      r = X.specThumb(e, row, { first: i, primary: ids.every(id => first.get(id) === i) });
    } catch (_) {
      r = false;
    }
    if (r === true) return { key: thumbObjKey(e), kind: 'obj', id: e.id };
    if (r && r.lib && libModelInfo(r.lib)) return { key: 'l:' + r.lib, kind: 'lib', id: r.lib };
    if (r && r.sample) return { key: 's:' + JSON.stringify(r.sample), kind: 'sample', s: r.sample };
    if (r === false || r === null || (r && (r.lib || r.sample))) return null;
    // undefined: the default rules below
  }
  // running material and finishes: one kind of element in the row
  const sm = stSample(e, row);
  if (sm) return { key: 's:' + JSON.stringify(sm), kind: 'sample', s: sm };
  // the whole object
  const mode = ST_WHOLE[e.type];
  if (!mode) return null;
  const prim = ids.every(id => first.get(id) === i);
  const ok = mode === 'primary' ? prim && es.length === ids.length : es.some(x => stNameMatch(x, row));
  if (!ok) return null;
  const pick = mode === 'name' ? es.find(x => stNameMatch(x, row)) : e;
  return { key: thumbObjKey(pick), kind: 'obj', id: pick.id };
}

/* ------------------------------------------------------------------ renders */

/** The meshes of a sample of a running material (along X, Z up), with the box: { meshes, bbox, tris } or null. */
function sampleModel(s) {
  const mb = MB();
  const col = s.col || '#c9ccd0';
  let b = null;
  if (s.k === 'pipe' || s.k === 'cable' || s.k === 'duct' || s.k === 'corr' || s.k === 'flex') {
    const d = Math.max(2, s.d || 16),
      r = d / 2;
    const L = s.k === 'cable' ? Math.max(d * 9, 70) : Math.max(d * 4, 90);
    mb.smooth(true);
    if (s.k === 'corr' || s.k === 'flex') {
      mb.ribbed(true);
      const st = s.k === 'flex' ? d * 0.16 : d * 0.22,
        n = Math.floor(L / st);
      for (let i = 0; i < n; i++) {
        mb.sweep(
          [
            [i * st, 0, 0],
            [(i + 0.55) * st, 0, 0]
          ],
          r,
          col,
          20,
          1,
          true
        );
        mb.sweep(
          [
            [(i + 0.55) * st, 0, 0],
            [(i + 1) * st, 0, 0]
          ],
          r * 0.86,
          col,
          20,
          1,
          true
        );
      }
    } else
      mb.sweep(
        [
          [0, 0, 0],
          [L, 0, 0]
        ],
        r,
        col,
        24,
        1,
        true
      );
    if (s.k === 'duct') {
      // the seams of a spiral duct: two rings
      for (const x of [L * 0.33, L * 0.66])
        mb.sweep(
          [
            [x, 0, 0],
            [x + d * 0.04, 0, 0]
          ],
          r * 1.03,
          '#8f959b',
          24,
          1,
          true
        );
    }
    b = { min: [0, -r, -r], max: [L, r, r] };
  } else if (s.k === 'rduct') {
    const w = s.w || 300,
      h = s.h || 200,
      L = Math.max(w, h) * 2;
    mb.box(0, -w / 2, -h / 2, L, w / 2, h / 2, col);
    b = { min: [0, -w / 2, -h / 2], max: [L, w / 2, h / 2] };
  } else if (s.k === 'elbow') {
    const d = Math.max(2, s.d || 50),
      r = d / 2,
      R = d * 1.6,
      a = ((s.a || 90) * Math.PI) / 180,
      n = 14;
    const pts = [[-d * 1.2, 0, 0]];
    for (let i = 0; i <= n; i++) pts.push([R * Math.sin((a * i) / n), R * (1 - Math.cos((a * i) / n)), 0]);
    const end = pts[pts.length - 1];
    pts.push([end[0] + d * 1.2 * Math.cos(a), end[1] + d * 1.2 * Math.sin(a), 0]);
    mb.smooth(true);
    mb.sweep(pts, r, col, 20, 1, true);
    const xs = pts.map(p => p[0]),
      ys = pts.map(p => p[1]);
    b = { min: [Math.min(...xs), Math.min(...ys) - r, -r], max: [Math.max(...xs), Math.max(...ys) + r, r] };
  } else if (s.k === 'prof') {
    const w = s.w || 50,
      h = s.h || 50,
      t = Math.max(0.6, w / 40),
      L = w * 3.2,
      lip = Math.min(10, h / 4);
    // the section lies in the plane Y–Z: the web along Z, the flanges along Y
    mb.box(0, 0, 0, L, t, w, col);
    mb.box(0, 0, 0, L, h, t, col);
    mb.box(0, 0, w - t, L, h, w, col);
    if (!s.u) {
      mb.box(0, h - t, t, L, h, t + lip, col);
      mb.box(0, h - t, w - t - lip, L, h, w - t, col);
    }
    b = { min: [0, 0, 0], max: [L, h, w] };
  } else if (s.k === 'sheet') {
    const w = 1200,
      l = 1500,
      t = 70;
    mb.box(0, 0, 0, l, w, t, col);
    mb.box(0, 0, t - 8, l, w, t, '#e8e6df');
    b = { min: [0, 0, 0], max: [l, w, t] };
  } else if (s.k === 'swatch') {
    const w = 600,
      t = 60;
    if (s.tile) {
      const g = 14,
        c = (w - g) / 2;
      mb.box(0, 0, 0, w, w, t * 0.45, '#9a9a96');
      for (let i = 0; i < 2; i++)
        for (let j = 0; j < 2; j++) mb.box(i * (c + g), j * (c + g), 0, i * (c + g) + c, j * (c + g) + c, t, col);
    } else mb.box(0, 0, 0, w, w, t, col);
    b = { min: [0, 0, 0], max: [w, w, t] };
  }
  const meshes = mb.meshes();
  return b && meshes.length ? { meshes, bbox: b, tris: 0 } : null;
}
/** A picture of a model of the library by its id: null when it cannot be drawn, undefined while the geometry is not loaded. */
function stLibThumb(id, size) {
  if (!libModelInfo(id)) return null;
  const m = libModel(id);
  if (!m) return undefined;
  if (!m.bbox) return null;
  const mb = MB();
  libModelPut(mb, m, Object.keys(m.parts), (x, y, z) => [x, y, z]);
  const b = m.bbox;
  return makeThumb(
    { meshes: mb.meshes(), bbox: { min: [b[0], b[1], b[2]], max: [b[3], b[4], b[5]] }, tris: m.tris || 0 },
    size
  );
}
/** A picture of an element of the project alone: its build3 in a scene without the surroundings (the elements of other levels are found by the pass over all levels). */
function stObjThumb(id, size) {
  const e = byId(id);
  const X = e && XT[e.type];
  if (!X || !X.build3) return null;
  let g = null;
  try {
    g = build3(e);
  } catch (_) {
    g = null;
  }
  if (!g) return null;
  // an element on a wall is turned so that the wall runs along X: the picture shows it from the room, not edge-on
  const h = e.host != null ? byId(e.host) : null;
  const ang = h && h.a && h.b ? Math.atan2(h.b.y - h.a.y, h.b.x - h.a.x) : 0;
  const w = new THREE.Group();
  w.add(g);
  w.rotation.z = -ang;
  try {
    return makeThumbObj(w, size);
  } finally {
    disposeObj(g);
  }
}

specThumbProvider({
  plans(rows) {
    const first = new Map();
    rows.forEach((r, i) => {
      for (const id of r.ids || []) if (!first.has(id)) first.set(id, i);
    });
    return rows.map((r, i) => {
      try {
        return stPlan(r, i, first, byId);
      } catch (_) {
        return null;
      }
    });
  },
  render(p, size) {
    switch (p.kind) {
      case 'asset': {
        const a = ASSETS.get(p.id);
        return a && a.meshes && a.bbox ? makeThumb(a, size) : null;
      }
      case 'lib':
        return stLibThumb(p.id, size);
      case 'obj':
        return stObjThumb(p.id, size);
      case 'sample': {
        const m = sampleModel(p.s);
        return m ? makeThumb(m, size) : null;
      }
      default:
        return null;
    }
  },
  prepare(ps) {
    const ids = [...new Set(ps.filter(p => p.kind === 'lib').map(p => p.id))];
    return Promise.all(ids.map(libModelWhen));
  }
});
