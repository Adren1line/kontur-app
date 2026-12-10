/**
 * io/cad-import.js
 *
 * Import of DWG and DXF drawings onto the plan.
 *  · DXF — read here (io/dxf-read.js);
 *  · DWG 2000 — read here (io/dwg-read.js), offline;
 *  · DWG 2004…2018 — through LibreDWG (WebAssembly, GPL-3.0), loaded from the CDN only when such a file is opened;
 *    on the published page (CSP without 'unsafe-eval') the module runs in the isolated reader page dwg-reader.html (hidden sandboxed iframe).
 * Everything comes to one neutral list (xe records), inserts and dimension blocks are expanded, units
 * converted to millimetres, and the drawing lands on the plan as drafting entities (lines, polylines, arcs,
 * circles, texts, solid hatches) on layers «DWG · <layer>» — snappable, editable, switchable.
 * «Стены по линиям» turns pairs of parallel lines of an imported plan into walls.
 */
import { S, ensureLayer, view } from '../../core/document.js';
import { P, add, cross, dot, len, mul, sub } from '../../core/geom.js';
import { changed, pushUndo } from '../../core/history.js';
import { layersPush } from '../../core/model-api.js';
import { query } from '../../core/query.js';
import { COORD_MAX, entBad } from '../../core/sanity.js';
import { computeType, defFin, findOrMakeType } from '../building/index.js';
import { mkWall } from '../commands/index.js';
import { addEntNoUndo } from '../drafting/index.js';
import { log, openWindow } from '../uikit/index.js';
import { aciHex, cadEntPts, cadLayer, cadNew, cadUnescape } from './cad-doc.js';
import { cadSink, dwgRead, dwgToCad, xformSink } from './dwg-read.js';
import { INSUNITS_MM, arcFromBulge, dxfDecode, readDXF } from './dxf-read.js';

const LDWG_VER = '0.7.9';
const LDWG_BASE = `https://cdn.jsdelivr.net/npm/@mlightcad/libredwg-web@${LDWG_VER}`;

/* ---------- xe list → CAD document ---------- */
/** OCS → WCS for 2D entities: only the mirrored plane (0,0,-1) is common; other planes are projected. */
const ocsMir = e => e.ext && e.ext[2] < -0.5;
/** B-spline (or a curve through fit points) → points. */
function splinePts(e) {
  const P = e.ctrl || [],
    U = e.knots || [],
    p = e.deg || 3;
  const n = P.length;
  if (n >= 2 && U.length === n + p + 1) {
    const w = e.w && e.w.length === n ? e.w : null;
    const t0 = U[p],
      t1 = U[n];
    const N = Math.min(2000, Math.max(16, n * 12));
    const out = [];
    for (let s = 0; s <= N; s++) {
      const t = s === N ? t1 - 1e-9 * (t1 - t0) : t0 + ((t1 - t0) * s) / N;
      let k = p;
      while (k < n - 1 && U[k + 1] <= t) k++;
      const d = [];
      for (let j = 0; j <= p; j++) {
        const q = P[k - p + j],
          ww = w ? w[k - p + j] : 1;
        d.push([q[0] * ww, q[1] * ww, ww]);
      }
      for (let r = 1; r <= p; r++)
        for (let j = p; j >= r; j--) {
          const i = k - p + j;
          const den = U[i + p - r + 1] - U[i];
          const a = den ? (t - U[i]) / den : 0;
          for (let c = 0; c < 3; c++) d[j][c] = (1 - a) * d[j - 1][c] + a * d[j][c];
        }
      out.push([d[p][0] / d[p][2], d[p][1] / d[p][2]]);
    }
    return out;
  }
  const F = (e.fit && e.fit.length > 1 ? e.fit : P).map(q => [q[0], q[1]]);
  if (F.length < 3) return F;
  const out = [];
  for (let i = 0; i + 1 < F.length; i++) {
    const p0 = F[Math.max(0, i - 1)],
      p1 = F[i],
      p2 = F[i + 1],
      p3 = F[Math.min(F.length - 1, i + 2)];
    for (let s = 0; s < 8; s++) {
      const t = s / 8,
        t2 = t * t,
        t3 = t2 * t;
      out.push(
        [0, 1].map(
          c =>
            0.5 *
            (2 * p1[c] +
              (-p0[c] + p2[c]) * t +
              (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 +
              (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3)
        )
      );
    }
  }
  out.push(F[F.length - 1]);
  return out;
}
/** MTEXT → lines of TEXT through the sink. */
function mtextEmit(e, X, o) {
  const lines = cadUnescape(e.s, true)
    .split('\n')
    .map(s => s.replace(/\s+$/, ''));
  const att = e.att || 1;
  const ha = [0, 0, 1, 2, 0, 1, 2, 0, 1, 2][att] || 0;
  const row = Math.floor((att - 1) / 3);
  const ls = e.h * 1.6667;
  const n = lines.length;
  const r = ((e.rot || 0) * Math.PI) / 180,
    c = Math.cos(r),
    s = Math.sin(r);
  lines.forEach((t, i) => {
    if (!t.trim()) return;
    // first line's top at the insertion point for the top row, centred for the middle row, last line's bottom for the bottom row
    let dy = -(i * ls);
    if (row === 0) dy -= e.h;
    else if (row === 1) dy += ((n - 1) * ls) / 2 - e.h / 2;
    else dy += (n - 1) * ls;
    X.text([e.p[0] - dy * s, e.p[1] + dy * c], e.h, t, e.rot || 0, ha, 0, 1, o);
  });
}
/** Expands xe records into a sink (inserts and block references recursively). */
function xeEmit(list, X, blocks, depth = 0) {
  for (const e of list) {
    const o = { layer: e.layer || '0' };
    if (e.color > 0 && e.color < 256) o.color = e.color;
    if (e.lw >= 0) o.lw = e.lw;
    const mir = ocsMir(e);
    const M = p => (mir ? [-p[0], p[1], p[2] || 0] : p);
    switch (e.t) {
      case 'LINE':
        X.line(e.a, e.b, o);
        break;
      case 'CIRCLE':
        X.circle(M(e.c), e.r, o);
        break;
      case 'ARC':
        if (mir) X.arc(M(e.c), e.r, 180 - e.a1, 180 - e.a0, o);
        else X.arc(e.c, e.r, e.a0, e.a1, o);
        break;
      case 'PLINE':
        if (e.pts.length > 1)
          X.pline(e.pts.map(M), e.bul && e.bul.some(Boolean) ? e.bul.map(b => (mir ? -b : b)) : null, e.closed, o);
        break;
      case 'ELLIPSE': {
        const ml = Math.hypot(e.ax[0], e.ax[1]) || 1,
          ux = e.ax[0] / ml,
          uy = e.ax[1] / ml;
        let t1 = e.t1;
        if (t1 <= e.t0) t1 += Math.PI * 2;
        const N = Math.max(12, Math.ceil(((t1 - e.t0) / (Math.PI * 2)) * 72));
        const pts = [];
        for (let q = 0; q <= N; q++) {
          const t = e.t0 + ((t1 - e.t0) * q) / N;
          const a = ml * Math.cos(t),
            b = ml * e.ratio * Math.sin(t);
          pts.push(M([e.c[0] + a * ux - b * uy, e.c[1] + a * uy + b * ux]));
        }
        X.pline(pts, null, Math.abs(t1 - e.t0 - Math.PI * 2) < 1e-6, o);
        break;
      }
      case 'SPLINE': {
        const pts = splinePts(e);
        if (pts.length > 1) X.pline(pts, null, !!e.closed, o);
        break;
      }
      case 'TEXT': {
        const p = (e.ha || e.va) && e.p2 ? e.p2 : e.p;
        X.text(M(p), e.h, e.s, mir ? 180 - (e.rot || 0) : e.rot || 0, Math.min(2, e.ha || 0), e.va || 0, e.wf || 1, o);
        break;
      }
      case 'MTEXT':
        mtextEmit(e, X, o);
        break;
      case 'POINT':
        X.point(e.p, o);
        break;
      case 'SOLID': {
        const v = e.v.map(M);
        X.hatch([[v[0], v[1], v[3], v[2]]], o);
        break;
      }
      case '3DFACE':
        X.face(e.v, o);
        break;
      case 'HATCH':
        if (e.solid) X.hatch(e.loops, o);
        else for (const L of e.loops) X.pline(L, null, true, o);
        break;
      case 'INSERT':
      case 'BLOCKREF': {
        if (depth > 12) break;
        const B = blocks.get(String(e.name).toUpperCase());
        if (e.t === 'BLOCKREF') {
          if (B) xeEmit(B.ents, X, blocks, depth + 1);
          break;
        }
        if (B) {
          const ins = M(e.p),
            rot = mir ? 180 - e.rot : e.rot,
            sy = mir ? -e.sy : e.sy;
          const r = (rot * Math.PI) / 180;
          for (let ci = 0; ci < (e.cols || 1); ci++)
            for (let ri = 0; ri < (e.rows || 1); ri++) {
              const ox = ci * (e.dc || 0),
                oy = ri * (e.dr || 0);
              const p = [
                ins[0] + ox * Math.cos(r) - oy * Math.sin(r),
                ins[1] + ox * Math.sin(r) + oy * Math.cos(r),
                ins[2] || 0
              ];
              xeEmit(B.ents, xformSink(X, p, [e.sx, sy, 1], r, B.base || [0, 0, 0], o.layer), blocks, depth + 1);
            }
        }
        if (e.attribs && e.attribs.length) xeEmit(e.attribs, X, blocks, depth + 1);
        break;
      }
    }
  }
}
/** Neutral drawing ({layers, blocks, ents, units}) → CAD document in millimetres. */
function xeToCad(src) {
  const cad = cadNew();
  for (const L of src.layers.values()) cadLayer(cad, L.name, { color: L.color, lw: L.lw, off: L.off });
  const k = INSUNITS_MM[src.units] || 1;
  let X = cadSink(cad);
  if (k !== 1) X = xformSink(X, [0, 0, 0], [k, k, k], 0, [0, 0, 0], '0');
  xeEmit(src.ents, X, src.blocks);
  cad.units = src.units;
  return cad;
}

/* ---------- LibreDWG (DWG 2004 and newer) ---------- */
let LDWG = null;
/** Asks once per session before the DWG module is downloaded from the CDN (SEC-11): resolves true when the user agrees. */
function ldwgAsk() {
  if (ldwgAsk.yes) return Promise.resolve(true);
  return new Promise(res => {
    let fin = false;
    const done = v => {
      if (fin) return;
      fin = true;
      if (v) ldwgAsk.yes = true;
      res(v);
      w.close();
    };
    const w = openWindow({
      id: 'ldwgAsk',
      title: 'Импорт DWG',
      size: 's',
      over: true,
      onClose: () => done(false),
      body: `<div class="hint">Для чтения DWG 2004 и новее будет загружен модуль LibreDWG (WebAssembly, GPL-3.0) с cdn.jsdelivr.net. Больше программа ничего из сети не загружает. Загрузить?</div>`,
      footer: [
        { n: 'Загрузить', pri: true, a: () => done(true) },
        { n: 'Отмена', a: () => done(false) }
      ]
    });
  });
}
/** True when the page forbids code from strings (the published page's CSP has no 'unsafe-eval'): LibreDWG (embind) cannot run here. */
function evalBlocked() {
  try {
    new globalThis.Function('');
    return false;
  } catch (err) {
    return true;
  }
}
async function libreDwg() {
  if (LDWG) return LDWG;
  const mod = await import(/* @vite-ignore */ `${LDWG_BASE}/dist/libredwg-web.js`);
  const Lib = mod.LibreDwg || (mod.default && mod.default.LibreDwg);
  if (!Lib) throw new Error('модуль LibreDWG не найден');
  LDWG = await Lib.create(`${LDWG_BASE}/wasm`);
  return LDWG;
}
/**
 * DWG bytes → LibreDWG database through the isolated reader page `dwg-reader.html` (next to the page; built by tools/build.js with its own
 * CSP): a hidden `<iframe sandbox="allow-scripts">` (origin `null`), bytes go over postMessage as a transferred ArrayBuffer, the answer is
 * `{k:'ok', db}` or `{k:'err', msg}`. Both sides check the sender: here `event.source` is the frame's window and `event.origin` is `'null'`.
 * @param {ArrayBuffer} buf bytes of the DWG file (transferred, unusable afterwards)
 * @returns {Promise<object>} the database as returned by `LibreDwg.convert`
 */
function ldwgViaFrame(buf) {
  return new Promise((res, rej) => {
    const fr = document.createElement('iframe');
    fr.setAttribute('sandbox', 'allow-scripts');
    fr.style.display = 'none';
    const id = Date.now() + '-' + Math.random().toString(36).slice(2);
    let tReady = 0,
      tAll = 0,
      fin = false;
    const done = (err, db) => {
      if (fin) return;
      fin = true;
      clearTimeout(tReady);
      clearTimeout(tAll);
      window.removeEventListener('message', on);
      fr.remove();
      err ? rej(err) : res(db);
    };
    const on = ev => {
      if (ev.source !== fr.contentWindow || ev.origin !== 'null') return;
      const m = ev.data || {};
      if (m.k === 'ready') {
        clearTimeout(tReady);
        try {
          fr.contentWindow.postMessage({ k: 'read', id, bytes: buf }, '*', [buf]);
        } catch (err) {
          done(new Error('не удалось передать файл читателю DWG: ' + (err.message || err)));
        }
      } else if (m.id === id && m.k === 'ok') done(null, m.db);
      else if (m.id === id && m.k === 'err') done(new Error('читатель DWG: ' + m.msg));
    };
    window.addEventListener('message', on);
    tReady = setTimeout(
      () =>
        done(
          new Error(
            'страница-читатель dwg-reader.html не отвечает (нет рядом со страницей или нет доступа к cdn.jsdelivr.net)'
          )
        ),
      30000
    );
    tAll = setTimeout(() => done(new Error('читатель DWG не ответил за 5 минут')), 300000);
    fr.src = new URL('dwg-reader.html', location.href).href;
    document.body.appendChild(fr);
  });
}
/** DWG 2004+ bytes → LibreDWG database: directly where the page may run code from strings (kontur.html, artifact), else in the isolated reader. */
async function ldwgDb(u) {
  if (!(await ldwgAsk())) throw new Error('модуль LibreDWG не загружен — импорт отменён');
  const buf = u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
  if (evalBlocked()) return ldwgViaFrame(buf);
  const L = await libreDwg();
  const dwg = L.dwg_read_data(buf, 0);
  if (!dwg) throw new Error('LibreDWG не смог прочитать файл');
  try {
    return L.convert(dwg);
  } finally {
    try {
      L.dwg_free(dwg);
    } catch (err) {}
  }
}
const pt = v => (v ? [+v.x || 0, +v.y || 0, +v.z || 0] : [0, 0, 0]);
const R2D = 180 / Math.PI;
/** One LibreDWG entity → xe record (null — not drawn). */
function ldbEnt(e) {
  const base = {
    layer: e.layer || '0',
    color: e.colorIndex ?? 256,
    lw: e.lineweight ?? -1,
    ext: e.extrusionDirection ? pt(e.extrusionDirection) : [0, 0, 1]
  };
  if (e.isInPaperSpace) return null;
  switch (e.type) {
    case 'LINE':
      return { ...base, t: 'LINE', a: pt(e.startPoint), b: pt(e.endPoint) };
    case 'CIRCLE':
      return { ...base, t: 'CIRCLE', c: pt(e.center), r: e.radius };
    case 'ARC':
      return { ...base, t: 'ARC', c: pt(e.center), r: e.radius, a0: e.startAngle * R2D, a1: e.endAngle * R2D };
    case 'ELLIPSE':
      return {
        ...base,
        t: 'ELLIPSE',
        c: pt(e.center),
        ax: pt(e.majorAxisEndPoint),
        ratio: e.axisRatio,
        t0: e.startAngle,
        t1: e.endAngle
      };
    case 'LWPOLYLINE': {
      const v = e.vertices || [];
      const pts = v.map(q => [q.x, q.y]);
      const closed =
        !!(e.flag & 512) ||
        (pts.length > 2 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 1e-9);
      return { ...base, t: 'PLINE', pts, bul: v.map(q => q.bulge || 0), closed };
    }
    case 'POLYLINE2D':
    case 'POLYLINE3D': {
      const v = e.vertices || [];
      return {
        ...base,
        t: 'PLINE',
        pts: v.map(q => [q.x, q.y, q.z || 0]),
        bul: e.type === 'POLYLINE2D' ? v.map(q => q.bulge || 0) : null,
        closed: !!(e.flag & 1)
      };
    }
    case 'SPLINE':
      return {
        ...base,
        t: 'SPLINE',
        deg: e.degree,
        knots: e.knots || [],
        w: e.weights || [],
        ctrl: (e.controlPoints || []).map(pt),
        fit: (e.fitPoints || []).map(pt),
        closed: !!(e.flag & 1)
      };
    case 'TEXT':
    case 'ATTRIB':
      return {
        ...base,
        t: 'TEXT',
        p: pt(e.startPoint),
        p2: e.endPoint ? pt(e.endPoint) : null,
        h: e.textHeight,
        s: cadUnescape(e.text || ''),
        rot: (e.rotation || 0) * R2D,
        wf: e.xScale || 1,
        ha: e.halign || 0,
        va: e.valign || 0
      };
    case 'MTEXT': {
      const d = e.direction;
      return {
        ...base,
        t: 'MTEXT',
        p: pt(e.insertionPoint),
        h: e.textHeight,
        s: e.text || '',
        rot: d && (d.x || d.y) ? Math.atan2(d.y, d.x) * R2D : (e.rotation || 0) * R2D,
        att: e.attachmentPoint || 1
      };
    }
    case 'POINT':
      return { ...base, t: 'POINT', p: pt(e.position) };
    case 'SOLID':
    case 'TRACE':
      return { ...base, t: 'SOLID', v: [pt(e.corner1), pt(e.corner2), pt(e.corner3), pt(e.corner4 || e.corner3)] };
    case '3DFACE':
      return { ...base, t: '3DFACE', v: [pt(e.corner1), pt(e.corner2), pt(e.corner3), pt(e.corner4 || e.corner3)] };
    case 'INSERT':
      return {
        ...base,
        t: 'INSERT',
        name: e.name,
        p: pt(e.insertionPoint),
        sx: e.xScale || 1,
        sy: e.yScale || 1,
        rot: (e.rotation || 0) * R2D,
        cols: e.columnCount || 1,
        rows: e.rowCount || 1,
        dc: e.columnSpacing || 0,
        dr: e.rowSpacing || 0,
        attribs: (e.attribs || []).map(ldbEnt).filter(Boolean)
      };
    case 'DIMENSION':
      return e.name ? { ...base, t: 'BLOCKREF', name: e.name } : null;
    case 'LEADER':
      return { ...base, t: 'PLINE', pts: (e.vertices || []).map(pt), bul: null, closed: false };
    case 'HATCH': {
      const loops = [];
      for (const b of e.boundaryPaths || []) {
        const L = [];
        if (b.vertices) {
          const v = b.vertices;
          v.forEach((q, i) => {
            L.push([q.x, q.y]);
            if (q.bulge && (i + 1 < v.length || b.isClosed !== false))
              arcFromBulge([q.x, q.y], [v[(i + 1) % v.length].x, v[(i + 1) % v.length].y], q.bulge, L);
          });
        } else
          for (const ed of b.edges || []) {
            if (ed.type === 1) {
              if (!L.length) L.push([ed.start.x, ed.start.y]);
              L.push([ed.end.x, ed.end.y]);
            } else if (ed.type === 2) {
              let sw = ed.endAngle - ed.startAngle;
              if (sw <= 0) sw += Math.PI * 2;
              const N = Math.max(4, Math.ceil(sw / (Math.PI / 18)));
              for (let i = 0; i <= N; i++) {
                const t = (ed.startAngle + (sw * i) / N) * (ed.isCCW === false ? -1 : 1);
                L.push([ed.center.x + ed.radius * Math.cos(t), ed.center.y + ed.radius * Math.sin(t)]);
              }
            } else if (ed.controlPoints) for (const q of ed.controlPoints) L.push([q.x, q.y]);
          }
        if (L.length > 2) loops.push(L);
      }
      return { ...base, t: 'HATCH', solid: e.solidFill === 1, loops };
    }
  }
  return null;
}
/** LibreDWG database → neutral drawing. */
function ldbToXe(db) {
  const layers = new Map();
  for (const L of (db.tables && db.tables.LAYER && db.tables.LAYER.entries) || [])
    layers.set(L.name, { name: L.name, color: Math.abs(L.colorIndex || 7), lw: L.lineweight ?? -3, off: !!L.off });
  const blocks = new Map();
  for (const b of (db.tables && db.tables.BLOCK_RECORD && db.tables.BLOCK_RECORD.entries) || [])
    blocks.set(String(b.name).toUpperCase(), {
      name: b.name,
      base: pt(b.basePoint),
      ents: (b.entities || []).map(ldbEnt).filter(Boolean)
    });
  // LibreDWG answers broken bytes with an empty database instead of an error (its message goes to the console only)
  if (!layers.size && !blocks.size && !(db.entities || []).length)
    throw new Error('в файле DWG не нашлось данных чертежа — файл повреждён или обрезан');
  return {
    layers,
    blocks,
    ents: (db.entities || []).map(ldbEnt).filter(Boolean),
    units: (db.header && db.header.INSUNITS) || 0
  };
}

/** File bytes (DWG or DXF) → CAD document. Reports how it was read in .via. */
export async function cadFromFile(name, bytes) {
  const u = new Uint8Array(bytes);
  const isDwg = u[0] === 0x41 && u[1] === 0x43 && u[2] === 0x31;
  if (!isDwg) {
    const src = readDXF(dxfDecode(u));
    const cad = xeToCad(src);
    cad.via = 'DXF ' + (src.ver || '');
    return cad;
  }
  const ver = String.fromCharCode(...u.subarray(0, 6));
  if (ver === 'AC1015') {
    const D = dwgRead(u);
    let cad = dwgToCad(D);
    const k = INSUNITS_MM[D.V.INSUNITS] || 1;
    if (k !== 1) cad = scaleCad(cad, k);
    cad.via = 'DWG 2000';
    return cad;
  }
  const db = await ldwgDb(u);
  const cad = xeToCad(ldbToXe(db));
  cad.via = `DWG ${DWG_VERS[ver] || ver} (LibreDWG)`;
  return cad;
}
export const DWG_VERS = {
  AC1012: 'R13',
  AC1014: 'R14',
  AC1015: '2000',
  AC1018: '2004',
  AC1021: '2007',
  AC1024: '2010',
  AC1027: '2013',
  AC1032: '2018'
};
/** CAD document scaled about the origin (units conversion). */
export function scaleCad(cad, k) {
  const c2 = cadNew();
  for (const L of cad.layers.values()) cadLayer(c2, L.name, L);
  const X = xformSink(cadSink(c2), [0, 0, 0], [k, k, k], 0, [0, 0, 0], '0');
  for (const e of cad.ents) {
    const o = { layer: e.layer, color: e.color, lw: e.lw };
    if (e.t === 'line') X.line(e.a, e.b, o);
    else if (e.t === 'pline') X.pline(e.pts, e.bul, e.closed, o);
    else if (e.t === 'circle') X.circle(e.c, e.r, o);
    else if (e.t === 'arc') X.arc(e.c, e.r, e.a0, e.a1, o);
    else if (e.t === 'text') X.text(e.p, e.h, e.s, e.rot, e.ha, e.va, e.wf, o);
    else if (e.t === 'point') X.point(e.p, o);
    else if (e.t === 'hatch') X.hatch(e.loops, o);
    else if (e.t === 'face') X.face(e.v, o);
  }
  return c2;
}

/* ---------- CAD document → plan entities ---------- */
/**
 * Puts a CAD document on the plan. opt: { prefix (layer name prefix), move ('keep' | 'origin' | 'view') }.
 * Returns { n, layers, shift }.
 */
export function cadToPlan(cad, opt = {}) {
  const prefix = opt.prefix ?? 'DWG · ';
  // extents of the drawing without stray points far beyond the plan (one point at 1e15 must not move everything else away)
  const E = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const e of cad.ents)
    for (const p of cadEntPts(e))
      if (Math.abs(p[0]) <= COORD_MAX * 10 && Math.abs(p[1]) <= COORD_MAX * 10) {
        E.x0 = Math.min(E.x0, p[0]);
        E.y0 = Math.min(E.y0, p[1]);
        E.x1 = Math.max(E.x1, p[0]);
        E.y1 = Math.max(E.y1, p[1]);
      }
  let dx = 0,
    dy = 0;
  if (E.x0 <= E.x1) {
    const far = Math.max(Math.abs(E.x0), Math.abs(E.x1), Math.abs(E.y0), Math.abs(E.y1)) > 2e5;
    const mode = opt.move || (far ? 'origin' : 'keep');
    if (mode === 'origin') {
      dx = -E.x0;
      dy = -E.y0;
    } else if (mode === 'view') {
      dx = view.x - (E.x0 + E.x1) / 2;
      dy = view.y - (E.y0 + E.y1) / 2;
    }
  }
  const Pt = p => P(p[0] + dx, p[1] + dy);
  const lay = new Map();
  const layerOfCad = name => {
    if (lay.has(name)) return lay.get(name);
    const L = cad.layers.get(String(name).toUpperCase()) || { color: 7 };
    const nm = prefix + name;
    if (!S.layers.some(l => l.name === nm))
      layersPush({ name: nm, color: L.color === 7 ? '#8a9099' : aciHex(L.color), on: !L.off, lock: false });
    lay.set(name, nm);
    return nm;
  };
  pushUndo();
  let n = 0,
    skipped = 0;
  const add = e => {
    // an element beyond ±10 km, with NaN or a non-positive radius does not reach the plan
    if (('r' in e && !(e.r > 0)) || entBad({ id: 1, ...e })) {
      skipped++;
      return;
    }
    addEntNoUndo(e);
    n++;
  };
  for (const e of cad.ents) {
    const layer = layerOfCad(e.layer || '0');
    switch (e.t) {
      case 'line':
        if (Math.hypot(e.a[0] - e.b[0], e.a[1] - e.b[1]) > 1e-6) add({ type: 'line', a: Pt(e.a), b: Pt(e.b), layer });
        break;
      case 'pline': {
        const o = { type: 'pline', pts: e.pts.map(Pt), closed: !!e.closed, layer };
        if (e.bul && e.bul.some(Boolean)) o.b = e.pts.map((_, i) => e.bul[i] || 0);
        if (o.pts.length > 1) add(o);
        break;
      }
      case 'circle':
        add({ type: 'circle', c: Pt(e.c), r: e.r, layer });
        break;
      case 'arc':
        add({ type: 'arc', c: Pt(e.c), r: e.r, a0: (e.a0 * Math.PI) / 180, a1: (e.a1 * Math.PI) / 180, layer });
        break;
      case 'text': {
        if (!String(e.s || '').trim()) break;
        const r = ((e.rot || 0) * Math.PI) / 180;
        // Контур keeps the baseline: shift middle / top aligned texts down to it
        const sh = e.va === 2 ? e.h / 2 : e.va === 3 ? e.h : e.va === 1 ? -e.h * 0.25 : 0;
        const p = [e.p[0] + sh * Math.sin(r), e.p[1] - sh * Math.cos(r)];
        add({
          type: 'text',
          p: Pt(p),
          s: e.s,
          rot: r,
          h: e.h / 0.7,
          anno: false,
          align: ['left', 'center', 'right'][e.ha || 0] || 'left',
          wf: e.wf && e.wf !== 1 ? e.wf : undefined,
          layer
        });
        break;
      }
      case 'point':
        add({ type: 'point', p: Pt(e.p), layer });
        break;
      case 'hatch':
        for (const L of e.loops)
          if (L.length > 2) add({ type: 'hatch', pts: L.map(Pt), pat: 'SOLID', ang: 0, sc: 1, layer });
        break;
      case 'face': {
        // 3D faces show on the plan as their outline
        const v = e.v;
        add({ type: 'pline', pts: [v[0], v[1], v[2], v[3]].map(Pt), closed: true, layer });
        break;
      }
    }
  }
  changed();
  if (skipped) log(`Импорт CAD: пропущено объектов с недопустимыми координатами или размерами: ${skipped}`, true);
  return { n, layers: lay.size, shift: [dx, dy], skipped };
}

/* ---------- walls from pairs of parallel lines ---------- */
/**
 * Selected lines / polylines of an imported plan → walls. Two parallel segments 50…600 mm apart that overlap
 * along their length make a wall on their centre line, as thick as the gap.
 */
function wallsFromLines(ents) {
  const segs = [];
  for (const e of ents) {
    if (e.type === 'line') segs.push([e.a, e.b]);
    else if (e.type === 'pline') {
      const n = e.pts.length,
        m = e.closed ? n : n - 1;
      for (let i = 0; i < m; i++) if (!(e.b && e.b[i])) segs.push([e.pts[i], e.pts[(i + 1) % n]]);
    }
  }
  const used = new Set();
  const walls = [];
  const L = segs.map(([a, b]) => {
    const d = sub(b, a),
      l = len(d);
    return { a, b, l, u: l > 0 ? mul(d, 1 / l) : P(1, 0) };
  });
  for (let i = 0; i < L.length; i++) {
    if (used.has(i) || L[i].l < 150) continue;
    let best = null;
    for (let j = 0; j < L.length; j++) {
      if (j === i || used.has(j) || L[j].l < 150) continue;
      const A = L[i],
        B = L[j];
      if (Math.abs(cross(A.u, B.u)) > 0.01) continue;
      const n = P(-A.u.y, A.u.x);
      const gap = dot(sub(B.a, A.a), n);
      const t = Math.abs(gap);
      if (t < 50 || t > 600) continue;
      // overlap along A
      const s0 = dot(sub(B.a, A.a), A.u),
        s1 = dot(sub(B.b, A.a), A.u);
      const lo = Math.max(0, Math.min(s0, s1)),
        hi = Math.min(A.l, Math.max(s0, s1));
      if (hi - lo < Math.min(A.l, B.l) * 0.5) continue;
      if (!best || t < best.t) best = { j, t, gap, lo, hi, n };
    }
    if (!best) continue;
    const A = L[i];
    used.add(i);
    used.add(best.j);
    const off = mul(best.n, best.gap / 2);
    walls.push({
      a: add(add(A.a, mul(A.u, best.lo)), off),
      b: add(add(A.a, mul(A.u, best.hi)), off),
      t: Math.round(best.t)
    });
  }
  return walls;
}

/** Command «Стены по линиям»: the selected lines of an imported plan become walls of the matching thickness. */
export function wallsFromSelection() {
  const sel = query(['line', 'pline'], e => S.sel.has(e.id));
  if (!sel.length) return log('Выделите линии стен импортированного плана (рамкой), затем повторите', true);
  const W = wallsFromLines(sel);
  if (!W.length) return log('Пар параллельных линий на расстоянии 50–600 мм не найдено', true);
  pushUndo();
  const h = mkWall.h || 2700;
  for (const w of W) {
    let t = S.wtypes.find(x => Math.abs(computeType(x).total - w.t) <= 5);
    if (!t)
      t = findOrMakeType({ kind: 'layers', name: `Стена ${w.t} мм (по чертежу)`, layers: [{ m: 'Кладка', th: w.t }] });
    addEntNoUndo({
      type: 'wall',
      a: w.a,
      b: w.b,
      th: computeType(t).total,
      h,
      z: 0,
      wt: t.id,
      loc: 'c',
      ro: 0,
      fa: defFin(),
      fb: defFin(),
      layer: ensureLayer('Стены')
    });
  }
  changed();
  log(`Стены по линиям: ${W.length} шт. Толщины взяты по расстоянию между линиями, высота ${h} мм`);
}
