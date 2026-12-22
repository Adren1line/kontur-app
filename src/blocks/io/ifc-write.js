/**
 * IFC4 export: the model with its spatial structure (project → site → building → storeys from the levels), elements
 * by IFC class with their geometry as solids (walls, slabs, pipes, ducts, cables: prisms, bars, swept disks) or triangulated face sets, colours, wall build-ups as material layer sets,
 * openings that void the walls and the doors / windows that fill them, rooms as spaces, property sets and base
 * quantities. Coordinates in millimetres, every element placed in its storey.
 */
import { S, documentState, layerOf, visible } from '../../core/document.js';
import { APP_VER } from '../../core/env.js';
import { add, fmtNum, mul, sub } from '../../core/geom.js';
import { query } from '../../core/query.js';
import { XT } from '../../core/xt.js';
import { LV, computeType, hosted, opInfo, typeOf } from '../building/index.js';
import { ASSETS } from '../catalog/index.js';
import { fdBlobSave } from '../furniture/index.js';
import { log } from '../uikit/index.js';
import { entTris, proj, withLv } from '../views/index.js';
import { ifcBounds, ifcDropSmall, ifcGrid, ifcMeshIndex, prismTris } from './ifc-mesh.js';
import { busy } from './import.js';

const IFC64 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$';
/** 128-bit hash of a string (cyrb128) → the 22-character compressed IFC GlobalId; the same key gives the same id. */
function ifcGuid(key) {
  let h1 = 1779033703,
    h2 = 3144134277,
    h3 = 1013904242,
    h4 = 2773480762;
  const s = String(key);
  for (let i = 0; i < s.length; i++) {
    const k = s.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  let n = 0n;
  for (const h of [h1 ^ h2 ^ h3 ^ h4, h2 ^ h1, h3 ^ h1, h4 ^ h1]) n = (n << 32n) | BigInt(h >>> 0);
  let out = '';
  for (let i = 0; i < 22; i++) {
    out = IFC64[Number(n & 63n)] + out;
    n >>= 6n;
  }
  return out;
}
/** STEP string literal: quotes doubled, backslashes escaped, everything outside printable ASCII as \X2\…\X0\. */
function stepStr(s) {
  if (s === null || s === undefined) return '$';
  let out = '';
  const t = String(s);
  for (let i = 0; i < t.length; ) {
    const c = t.charCodeAt(i);
    if (c >= 32 && c < 127) {
      out += c === 39 ? "''" : c === 92 ? '\\\\' : t[i];
      i++;
      continue;
    }
    let hex = '';
    while (i < t.length && !(t.charCodeAt(i) >= 32 && t.charCodeAt(i) < 127)) {
      hex += t.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0');
      i++;
    }
    out += '\\X2\\' + hex + '\\X0\\';
  }
  return "'" + out + "'";
}
/** STEP real: always with a decimal point. */
const R_ = (v, d = 3) => {
  const k = 10 ** d;
  let r = Math.round((+v || 0) * k) / k;
  if (Object.is(r, -0)) r = 0;
  const s = String(r);
  return /[.eE]/.test(s) ? s : s + '.';
};

/** IFC class, predefined type and property set of a Kontur element. */
function ifcClassOf(e, cat) {
  switch (e.type) {
    case 'floorz':
      return ['IFCCOVERING', 'FLOORING', 'Pset_CoveringCommon'];
    case 'ceil':
      return ['IFCCOVERING', 'CEILING', 'Pset_CoveringCommon'];
    case 'molding':
    case 'trim':
      return ['IFCCOVERING', 'MOLDING', 'Pset_CoveringCommon'];
    case 'gbody':
      return ['IFCCOVERING', 'CLADDING', 'Pset_CoveringCommon'];
    case 'stair':
      return ['IFCSTAIR', 'NOTDEFINED', 'Pset_StairCommon'];
    case 'rail':
      return ['IFCRAILING', 'GUARDRAIL', 'Pset_RailingCommon'];
    case 'col':
      return ['IFCCOLUMN', 'COLUMN', 'Pset_ColumnCommon'];
    case 'beam':
      return ['IFCBEAM', 'BEAM', 'Pset_BeamCommon'];
    case 'kitchen':
    case 'kisland':
    case 'cab':
    case 'casework':
    case 'tv':
    case 'mirror':
    case 'curtain':
      return ['IFCFURNITURE', 'NOTDEFINED', 'Pset_FurnitureTypeCommon'];
    case 'rad':
      return ['IFCSPACEHEATER', 'CONVECTOR', null];
    case 'pipe':
      return ['IFCPIPESEGMENT', 'NOTDEFINED', null];
    case 'fix':
      return ['IFCLIGHTFIXTURE', 'NOTDEFINED', null];
  }
  const X = XT[e.type];
  if (X && X.ifc) return X.ifc(e, cat);
  const c = String(cat || '');
  if (/Освещ/.test(c)) return ['IFCLIGHTFIXTURE', 'NOTDEFINED', null];
  if (/Сантех/.test(c)) return ['IFCSANITARYTERMINAL', 'NOTDEFINED', null];
  if (/Мебел|Кухн|Декор|Кафе/.test(c)) return ['IFCFURNITURE', 'NOTDEFINED', 'Pset_FurnitureTypeCommon'];
  if (/Электр/.test(c)) return ['IFCELECTRICAPPLIANCE', 'NOTDEFINED', null];
  if (/Двери/.test(c)) return ['IFCDOOR', 'DOOR', null];
  if (/Окна/.test(c)) return ['IFCWINDOW', 'WINDOW', null];
  if (/Стены/.test(c)) return ['IFCWALL', 'NOTDEFINED', null];
  if (/Перекр/.test(c)) return ['IFCSLAB', 'NOTDEFINED', null];
  return ['IFCBUILDINGELEMENTPROXY', 'NOTDEFINED', null];
}
/** Classes whose IFC4 entity has a PredefinedType attribute at position 9 (everything above but these). */
const NO_PREDEF = new Set(['IFCFLOWTERMINAL']);
const IFC_ENUM = new Set([
  'IFCWALL',
  'IFCSLAB',
  'IFCCOVERING',
  'IFCSTAIR',
  'IFCRAILING',
  'IFCCOLUMN',
  'IFCBEAM',
  'IFCFURNITURE',
  'IFCSPACEHEATER',
  'IFCPIPESEGMENT',
  'IFCDUCTSEGMENT',
  'IFCLIGHTFIXTURE',
  'IFCSANITARYTERMINAL',
  'IFCELECTRICAPPLIANCE',
  'IFCSWITCHINGDEVICE',
  'IFCOUTLET',
  'IFCBUILDINGELEMENTPROXY',
  'IFCCURTAINWALL',
  'IFCMEMBER',
  'IFCPLATE',
  'IFCROOF',
  'IFCRAMP',
  'IFCFOOTING'
]);

/**
 * Signature of a product's geometry in its own frame (origin at the placement point on the lowest vertex, turned back by rot):
 * the same model gives the same key wherever it stands. Coordinates are compared at 0.25 mm. Returns { key, o: [x, y, z], rot }.
 */
function mapSignature(parts, p, rot) {
  let z0 = Infinity,
    n = 0;
  for (const m of parts) for (let i = 2; i < m.pos.length; i += 3) if (m.pos[i] < z0) z0 = m.pos[i];
  if (!Number.isFinite(z0)) return null;
  z0 = Math.round(z0 * 10) / 10;
  const c = Math.cos(rot),
    s = Math.sin(rot);
  let h1 = 2166136261,
    h2 = 5381;
  for (const m of parts) {
    const t = m.color.map(v => Math.round(v * 255)).join(',') + '|' + (m.op ?? 1) + '|' + m.pos.length;
    for (let i = 0; i < t.length; i++) {
      h1 = Math.imul(h1 ^ t.charCodeAt(i), 16777619);
      h2 = (Math.imul(h2, 33) + t.charCodeAt(i)) | 0;
    }
    const a = m.pos;
    for (let i = 0; i + 2 < a.length; i += 3) {
      const dx = a[i] - p.x,
        dy = a[i + 1] - p.y;
      const q = [Math.round((c * dx + s * dy) * 4), Math.round((c * dy - s * dx) * 4), Math.round((a[i + 2] - z0) * 4)];
      for (const v of q) {
        h1 = Math.imul(h1 ^ v, 16777619);
        h2 = (Math.imul(h2, 33) + v) | 0;
      }
      n++;
    }
  }
  return { key: h1 + ':' + h2 + ':' + n, o: [p.x, p.y, z0], rot };
}
/** The parts of a product moved into its own frame by the signature's origin and turn. */
function mapLocal(parts, sg) {
  const c = Math.cos(sg.rot),
    s = Math.sin(sg.rot);
  return parts.map(m => {
    const a = m.pos,
      out = new Float32Array(a.length);
    for (let i = 0; i + 2 < a.length; i += 3) {
      const dx = a[i] - sg.o[0],
        dy = a[i + 1] - sg.o[1];
      out[i] = c * dx + s * dy;
      out[i + 1] = c * dy - s * dx;
      out[i + 2] = a[i + 2] - sg.o[2];
    }
    return { pos: out, color: m.color, op: m.op };
  });
}
/**
 * The IFC4 file of the project (all levels), built in small steps: a generator that yields the progress { done, total } about every 20 ms (so the page can
 * breathe between the steps) and returns {text, stats: {elements, storeys, openings, spaces, byClass, solids, dropped, reused}}.
 * Options: o.name — project name; o.onlyVisible — skip hidden layers; o.small — leave out the small details of a product and round its vertices to a
 * grid of its size (default true; false — every triangle at 0.1 mm).
 */
function* ifcGen(o = {}) {
  const small = o.small !== false;
  const L = [];
  let n = 0;
  const put = s => {
    L.push(`#${++n}=${s};`);
    return '#' + n;
  };
  const list = a => '(' + a.join(',') + ')';
  const T = (() => {
    try {
      return proj().tpl.fields || {};
    } catch (err) {
      return {};
    }
  })();
  const pname = o.name || T.object || (S.x && S.x.title) || 'Проект';
  const seed = (S.x && (S.x.uid || S.x.title)) || pname;
  const G = k => stepStr(ifcGuid(seed + '|' + k));
  // units, contexts
  const pt3 = (x, y, z) => put(`IFCCARTESIANPOINT((${R_(x, 1)},${R_(y, 1)},${R_(z, 1)}))`);
  const pt2 = (x, y) => put(`IFCCARTESIANPOINT((${R_(x, 1)},${R_(y, 1)}))`);
  const dir3 = (x, y, z) => put(`IFCDIRECTION((${R_(x, 6)},${R_(y, 6)},${R_(z, 6)}))`);
  const O = pt3(0, 0, 0),
    DZ = dir3(0, 0, 1),
    DX = dir3(1, 0, 0);
  const ax3 = (p = O) => put(`IFCAXIS2PLACEMENT3D(${p},${DZ},${DX})`);
  const A0 = ax3();
  const units = put(
    `IFCUNITASSIGNMENT((${[
      put('IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.)'),
      put('IFCSIUNIT(*,.AREAUNIT.,$,.SQUARE_METRE.)'),
      put('IFCSIUNIT(*,.VOLUMEUNIT.,$,.CUBIC_METRE.)'),
      put('IFCSIUNIT(*,.PLANEANGLEUNIT.,$,.RADIAN.)')
    ].join(',')}))`
  );
  const ctx = put(`IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,${A0},${put('IFCDIRECTION((0.,1.))')})`);
  const body = put(`IFCGEOMETRICREPRESENTATIONSUBCONTEXT('Body','Model',*,*,*,*,${ctx},$,.MODEL_VIEW.,$)`);
  const axisCtx = put(`IFCGEOMETRICREPRESENTATIONSUBCONTEXT('Axis','Model',*,*,*,*,${ctx},$,.GRAPH_VIEW.,$)`);
  const project = put(`IFCPROJECT(${G('project')},$,${stepStr(pname)},$,$,$,$,(${ctx}),${units})`);
  const plSite = put(`IFCLOCALPLACEMENT($,${A0})`);
  const site = put(`IFCSITE(${G('site')},$,${stepStr('Участок')},$,$,${plSite},$,$,.ELEMENT.,$,$,$,$,$)`);
  const plBld = put(`IFCLOCALPLACEMENT(${plSite},${ax3()})`);
  const bld = put(`IFCBUILDING(${G('building')},$,${stepStr(pname)},$,$,${plBld},$,$,.ELEMENT.,$,$,$)`);
  put(`IFCRELAGGREGATES(${G('agg-project')},$,$,$,${project},(${site}))`);
  put(`IFCRELAGGREGATES(${G('agg-site')},$,$,$,${site},(${bld}))`);
  // colours
  const styles = new Map();
  const styleOf = (c, op = 1) => {
    const k = c.map(v => Math.round(v * 255)).join(',') + '|' + Math.round(op * 100);
    if (styles.has(k)) return styles.get(k);
    const col = put(`IFCCOLOURRGB($,${R_(c[0], 4)},${R_(c[1], 4)},${R_(c[2], 4)})`);
    const sh = put(`IFCSURFACESTYLESHADING(${col},${R_(1 - op, 3)})`);
    const st = put(`IFCSURFACESTYLE($,.BOTH.,(${sh}))`);
    styles.set(k, st);
    return st;
  };
  // materials
  const mats = new Map();
  const matOf = name => {
    name = String(name || 'Материал');
    if (!mats.has(name)) mats.set(name, put(`IFCMATERIAL(${stepStr(name)},$,$)`));
    return mats.get(name);
  };
  const layerSets = new Map(),
    wallTypes = new Map();
  const matAssoc = new Map(); // usage/material ref → element refs
  const typeRel = new Map(); // type ref → element refs
  const assoc = (m, el) => {
    if (!matAssoc.has(m)) matAssoc.set(m, []);
    matAssoc.get(m).push(el);
  };
  // property sets
  const propVal = v =>
    typeof v === 'boolean'
      ? `IFCBOOLEAN(${v ? '.T.' : '.F.'})`
      : typeof v === 'number'
        ? `IFCREAL(${R_(v)})`
        : Array.isArray(v)
          ? `${v[0]}(${typeof v[1] === 'number' ? R_(v[1]) : stepStr(v[1])})`
          : `IFCLABEL(${stepStr(v)})`;
  const pset = (key, name, props, el) => {
    const ps = Object.entries(props)
      .filter(([, v]) => v !== undefined && v !== null && v !== '')
      .map(([k, v]) => put(`IFCPROPERTYSINGLEVALUE(${stepStr(k)},$,${propVal(v)},$)`));
    if (!ps.length) return;
    const s = put(`IFCPROPERTYSET(${G(key + '|' + name)},$,${stepStr(name)},$,${list(ps)})`);
    put(`IFCRELDEFINESBYPROPERTIES(${G(key + '|r|' + name)},$,$,$,(${el}),${s})`);
  };
  const qto = (key, name, qs, el) => {
    const q = [];
    for (const [k, [kind, v]] of Object.entries(qs)) {
      if (!(v > 0)) continue;
      q.push(put(`IFCQUANTITY${kind}(${stepStr(k)},$,$,${R_(v, 4)},$)`));
    }
    if (!q.length) return;
    const s = put(`IFCELEMENTQUANTITY(${G(key + '|' + name)},$,${stepStr(name)},$,$,${list(q)})`);
    put(`IFCRELDEFINESBYPROPERTIES(${G(key + '|q|' + name)},$,$,$,(${el}),${s})`);
  };
  const stats = { elements: 0, storeys: 0, openings: 0, spaces: 0, byClass: {}, solids: 0, dropped: 0, reused: 0 };
  // geometry: a triangle soup of one product relative to the origin og, one face set per colour
  const bodyRep = (parts, og = [0, 0, 0], g = 0.1) => {
    const items = [];
    const byCol = new Map();
    for (const m of parts) {
      const c = m.color || [0.8, 0.8, 0.8],
        op = m.op ?? 1;
      const k = c.join(',') + '|' + op;
      if (!byCol.has(k)) byCol.set(k, { c, op, arr: [] });
      byCol.get(k).arr.push(m.pos);
    }
    for (const { c, op, arr } of byCol.values()) {
      let len = 0;
      for (const a of arr) len += a.length;
      const pos = new Float32Array(len);
      let off = 0;
      for (const a of arr) {
        pos.set(a, off);
        off += a.length;
      }
      const { pts, tri } = ifcMeshIndex(pos, og, g);
      if (!tri.length) continue;
      const pl = put(
        `IFCCARTESIANPOINTLIST3D((${pts.map(p => `(${R_(p[0], 1)},${R_(p[1], 1)},${R_(p[2], 1)})`).join(',')}))`
      );
      const fs = put(`IFCTRIANGULATEDFACESET(${pl},$,$,(${tri.map(t => `(${t.join(',')})`).join(',')}),$)`);
      put(`IFCSTYLEDITEM(${fs},(${styleOf(c, op)}),$)`);
      items.push(fs);
    }
    return items.length ? put(`IFCSHAPEREPRESENTATION(${body},'Body','Tessellation',${list(items)})`) : null;
  };
  // the «without small details» mode: the loose small pieces go, the vertices are rounded to a grid of the product's size
  const lodOf = parts => {
    if (!small) return { parts, g: 0.1 };
    const b = ifcBounds(parts);
    if (!b) return { parts, g: 0.1 };
    const r = ifcDropSmall(parts, b);
    stats.dropped += r.dropped;
    return { parts: r.parts.length ? r.parts : parts, g: ifcGrid(Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2])) };
  };
  // solids: a disk swept along a polyline, a rectangular bar between two points, a prism over an outline (see XT.<type>.ifcSolids)
  const profs = new Map();
  const solidRep = solids => {
    const items = [];
    const kinds = new Set();
    for (const s of solids) {
      let it = null;
      if (s.k === 'disk') {
        const pts = [];
        for (const p of s.pts || []) {
          if (!p.every(Number.isFinite)) continue;
          const l = pts[pts.length - 1];
          if (!l || Math.hypot(p[0] - l[0], p[1] - l[1], p[2] - l[2]) > 0.5) pts.push(p);
        }
        if (pts.length < 2 || !(s.r > 0)) continue;
        const line = put(`IFCPOLYLINE(${list(pts.map(p => pt3(p[0], p[1], p[2])))})`);
        it = put(`IFCSWEPTDISKSOLID(${line},${R_(s.r, 2)},$,$,$)`);
      } else if (s.k === 'bar') {
        const d = [s.b[0] - s.a[0], s.b[1] - s.a[1], s.b[2] - s.a[2]];
        const len = Math.hypot(...d);
        if (!(len > 1) || !d.every(Number.isFinite) || !(s.w > 0) || !(s.h > 0)) continue;
        d[0] /= len;
        d[1] /= len;
        d[2] /= len;
        const hx = Math.hypot(d[0], d[1]);
        const x = hx < 0.01 ? [1, 0, 0] : [-d[1] / hx, d[0] / hx, 0];
        const key = R_(s.w, 1) + 'x' + R_(s.h, 1);
        if (!profs.has(key)) profs.set(key, put(`IFCRECTANGLEPROFILEDEF(.AREA.,$,$,${R_(s.w, 1)},${R_(s.h, 1)})`));
        const at = put(
          `IFCAXIS2PLACEMENT3D(${pt3(s.a[0], s.a[1], s.a[2])},${dir3(d[0], d[1], d[2])},${dir3(x[0], x[1], x[2])})`
        );
        it = put(`IFCEXTRUDEDAREASOLID(${profs.get(key)},${at},${DZ},${R_(len, 1)})`);
      } else if (s.k === 'ext') {
        const area = r =>
          r.reduce((a, p, i) => a + (p[0] * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * p[1]), 0);
        const ring = (r, ccw) => (area(r) > 0 === ccw ? r : r.slice().reverse());
        const curve = r => put(`IFCPOLYLINE(${list([...r, r[0]].map(p => pt2(p[0], p[1])))})`);
        if (!s.pts || s.pts.length < 3 || !(s.depth > 0) || s.pts.some(p => !p.every(Number.isFinite))) continue;
        const holes = (s.holes || []).filter(h => h.length > 2);
        const prof = holes.length
          ? put(
              `IFCARBITRARYPROFILEDEFWITHVOIDS(.AREA.,$,${curve(ring(s.pts, true))},${list(holes.map(h => curve(ring(h, false))))})`
            )
          : put(`IFCARBITRARYCLOSEDPROFILEDEF(.AREA.,$,${curve(ring(s.pts, true))})`);
        it = put(`IFCEXTRUDEDAREASOLID(${prof},${ax3(pt3(0, 0, s.z0 || 0))},${DZ},${R_(s.depth, 1)})`);
      }
      if (!it) continue;
      kinds.add(s.k === 'disk' ? 'AdvancedSweptSolid' : 'SweptSolid');
      put(
        `IFCSTYLEDITEM(${it},(${styleOf(
          [1, 3, 5].map(i => parseInt(String(s.col || '#cccccc').slice(i, i + 2), 16) / 255),
          1
        )}),$)`
      );
      items.push(it);
    }
    if (!items.length) return null;
    return put(
      `IFCSHAPEREPRESENTATION(${body},'Body','${kinds.size === 1 ? [...kinds][0] : 'SolidModel'}',${list(items)})`
    );
  };
  // identical products (the same model, the same turn, anywhere in the plan): the second and later ones reuse the geometry of the
  // first through IFCREPRESENTATIONMAP / IFCMAPPEDITEM instead of writing their triangles again
  const reuse = new Map();
  const productRep = (e, parts, og) => {
    const sg = e.p && Number.isFinite(e.p.x) && Number.isFinite(e.p.y) ? mapSignature(parts, e.p, +e.rot || 0) : null;
    const direct = () => {
      const lod = lodOf(parts);
      return bodyRep(lod.parts, og, lod.g);
    };
    if (!sg) return direct();
    let r = reuse.get(sg.key);
    if (!r) {
      r = { n: 0 };
      reuse.set(sg.key, r);
    }
    if (!r.n++) return direct();
    if (!r.map) {
      const lod = lodOf(mapLocal(parts, sg));
      const inner = bodyRep(lod.parts, [0, 0, 0], lod.g);
      r.map = inner ? put(`IFCREPRESENTATIONMAP(${A0},${inner})`) : null;
    }
    if (!r.map) return direct();
    const c = Math.cos(sg.rot),
      sn = Math.sin(sg.rot);
    const op = put(
      `IFCCARTESIANTRANSFORMATIONOPERATOR3D(${dir3(c, sn, 0)},${dir3(-sn, c, 0)},${pt3(sg.o[0] - og[0], sg.o[1] - og[1], sg.o[2] - og[2])},$,${DZ})`
    );
    const mi = put(`IFCMAPPEDITEM(${r.map},${op})`);
    stats.reused++;
    return put(`IFCSHAPEREPRESENTATION(${body},'Body','MappedRepresentation',(${mi}))`);
  };
  const boxTris = (q, z0, z1) => {
    // q: 4 plan corners (counter-clockwise or not) → a closed box of 12 triangles
    const v = [...q.map(p => [p.x, p.y, z0]), ...q.map(p => [p.x, p.y, z1])];
    const F = [
      [0, 2, 1],
      [0, 3, 2],
      [4, 5, 6],
      [4, 6, 7],
      [0, 1, 5],
      [0, 5, 4],
      [1, 2, 6],
      [1, 6, 5],
      [2, 3, 7],
      [2, 7, 6],
      [3, 0, 4],
      [3, 4, 7]
    ];
    const pos = new Float32Array(F.length * 9);
    F.forEach((f, i) => f.forEach((k, j) => pos.set(v[k], i * 9 + j * 3)));
    return pos;
  };
  // the void of an arched opening: its outline (convex, counter-clockwise in x — along the wall, z — up) through the wall
  const archTris = (I, zw, outl) => {
    const ext = I.w.th / 2 + 20,
      v = [];
    const at = ([x, z], s) => {
      const p = add(add(I.c, mul(I.wi.u, x)), mul(I.wi.n, s * ext));
      return [p.x, p.y, zw + z];
    };
    const n = outl.length;
    for (let i = 1; i + 1 < n; i++) {
      v.push(at(outl[0], -1), at(outl[i], -1), at(outl[i + 1], -1));
      v.push(at(outl[0], 1), at(outl[i + 1], 1), at(outl[i], 1));
    }
    for (let i = 0; i < n; i++) {
      const a = outl[i],
        b = outl[(i + 1) % n];
      v.push(at(a, -1), at(b, 1), at(b, -1), at(a, -1), at(a, 1), at(b, 1));
    }
    return new Float32Array(v.flat());
  };
  const LVs = LV()
    .list.slice()
    .sort((a, b) => (a.z || 0) - (b.z || 0));
  // the document must stay as it was: the steps are separated by the event loop, the level switches of withLv are not counted as edits
  const v0 = documentState.docVer;
  let own = 0;
  const inLv = (id, fn) => {
    const b = documentState.docVer;
    try {
      return withLv(id, fn);
    } finally {
      own += documentState.docVer - b;
    }
  };
  const snaps = LVs.map(lv => inLv(lv.id, () => S.ents.slice()));
  const total = snaps.reduce((a, s) => a + s.length, 0) || 1;
  let done = 0;
  const storeyRefs = [];
  for (let li = 0; li < LVs.length; li++) {
    const lv = LVs[li],
      ents = snaps[li];
    const plSt = put(`IFCLOCALPLACEMENT(${plBld},${ax3(pt3(0, 0, lv.z || 0))})`);
    const st = put(
      `IFCBUILDINGSTOREY(${G('storey|' + lv.id)},$,${stepStr(lv.n)},$,$,${plSt},$,$,.ELEMENT.,${R_(lv.z || 0)})`
    );
    storeyRefs.push(st);
    stats.storeys++;
    const inStorey = [],
      spaces = [];
    const plEl = (og = [0, 0, 0]) =>
      put(`IFCLOCALPLACEMENT(${plSt},${og[0] || og[1] || og[2] ? ax3(pt3(og[0], og[1], og[2])) : A0})`);
    const refOf = new Map(); // Kontur id → IFC element ref (walls for the voids)
    const fills = [];
    /** One element of the level: the space of a room, or the product with its geometry, material, properties and quantities. */
    const doEnt = e => {
      if (o.onlyVisible !== false && !visible(e)) return;
      // rooms: floor zones → spaces from the floor to the ceiling
      if (e.type === 'floorz' && e.pts && e.pts.length > 2) {
        const h = Math.max(500, (lv.h || 3000) - (lv.slab || 200) - 100);
        const area =
          Math.abs(
            e.pts.reduce((s, p, i) => {
              const q = e.pts[(i + 1) % e.pts.length];
              return s + p.x * q.y - q.x * p.y;
            }, 0)
          ) / 2e6;
        const pos = prismTris(e.pts, 0, h);
        const rep = bodyRep([{ pos, color: [0.62, 0.78, 0.9], op: 0.25 }]);
        const sp = put(
          `IFCSPACE(${G('space|' + lv.id + '|' + e.id)},$,${stepStr(e.name || 'Помещение ' + (spaces.length + 1))},$,$,${plEl()},${rep ? put(`IFCPRODUCTDEFINITIONSHAPE($,$,(${rep}))`) : '$'},${stepStr(e.name || '')},.ELEMENT.,.INTERNAL.,$)`
        );
        qto(
          'sp' + lv.id + '|' + e.id,
          'Qto_SpaceBaseQuantities',
          { NetFloorArea: ['AREA', area], Height: ['LENGTH', h] },
          sp
        );
        pset('sp' + lv.id + '|' + e.id, 'Pset_SpaceCommon', { IsExternal: false, Reference: e.name || '' }, sp);
        spaces.push(sp);
        stats.spaces++;
      }
      if (e.type === 'opening') return; // written with the wall below
      const asset = e.type === 'inst' ? ASSETS.get(e.asset) : null;
      // the element as solids (pipes, ducts, cables, walls, slabs: a few entities instead of thousands of triangles) or as the triangles of its mesh
      let rep = null,
        og = [0, 0, 0];
      const X = XT[e.type];
      if (X && X.ifcSolids) {
        try {
          const sol = X.ifcSolids(e);
          if (sol && sol.length) rep = solidRep(sol);
          if (rep) stats.solids++;
        } catch (err) {
          rep = null;
        }
      }
      if (!rep) {
        let parts = [];
        try {
          parts = entTris(e, 0);
        } catch (err) {
          parts = [];
        }
        if (!parts.length) return;
        parts = parts.map(m => ({ pos: m.pos, color: m.color, op: m.op }));
        const b = ifcBounds(parts);
        if (b) og = [Math.round((b[0] + b[3]) / 2), Math.round((b[1] + b[4]) / 2), Math.round(b[2])];
        rep = productRep(e, parts, og);
      }
      if (!rep) return;
      const cat = asset ? asset.cat : (layerOf(e) || {}).name;
      let [cls, pdt, psName] = ifcClassOf(e, cat);
      if (asset && asset.ifc && /^IFC[A-Z]+$/.test(asset.ifc.cls)) {
        cls = asset.ifc.cls === 'IFCWALLSTANDARDCASE' ? 'IFCWALL' : asset.ifc.cls;
        pdt = 'NOTDEFINED';
      }
      // a catalogue item with a classification (the café set): the predefined type of IfcFurniture is its own (CHAIR, TABLE, SOFA …)
      if (asset && asset.cls && asset.cls.ifc === 'IfcFurniture' && /^[A-Z]+$/.test(asset.cls.predef || ''))
        pdt = asset.cls.predef;
      const reps = [rep];
      if (e.type === 'wall')
        reps.unshift(
          put(
            `IFCSHAPEREPRESENTATION(${axisCtx},'Axis','Curve2D',(${put(`IFCPOLYLINE((${pt2(e.a.x - og[0], e.a.y - og[1])},${pt2(e.b.x - og[0], e.b.y - og[1])}))`)}))`
          )
        );
      const pds = put(`IFCPRODUCTDEFINITIONSHAPE($,$,${list(reps)})`);
      const key = lv.id + '|' + e.id;
      const name =
        e.name ||
        (asset && asset.name) ||
        {
          wall: 'Стена',
          door: 'Дверь',
          window: 'Окно',
          slab: 'Перекрытие',
          stair: 'Лестница',
          rail: 'Ограждение',
          kitchen: 'Кухня',
          floorz: 'Пол',
          ceil: 'Потолок'
        }[e.type] ||
        cat ||
        e.type;
      const head = `${G(key)},$,${stepStr(name)},$,${stepStr(e.type)},${plEl(og)},${pds},${stepStr(String(e.id))}`;
      let el;
      if (cls === 'IFCDOOR' && e.type === 'door')
        el = put(`IFCDOOR(${head},${R_(+e.h || 0)},${R_(+e.w || 0)},.DOOR.,.NOTDEFINED.,$)`);
      else if (cls === 'IFCWINDOW' && e.type === 'window')
        el = put(`IFCWINDOW(${head},${R_(+e.h || 0)},${R_(+e.w || 0)},.WINDOW.,.NOTDEFINED.,$)`);
      else if (cls === 'IFCDOOR' || cls === 'IFCWINDOW') el = put(`${cls}(${head},$,$,.NOTDEFINED.,.NOTDEFINED.,$)`);
      else if (IFC_ENUM.has(cls) && !NO_PREDEF.has(cls)) el = put(`${cls}(${head},.${pdt}.)`);
      else el = put(`${cls}(${head})`);
      inStorey.push(el);
      refOf.set(e.id, el);
      stats.elements++;
      stats.byClass[cls] = (stats.byClass[cls] || 0) + 1;
      // properties, materials, quantities
      const kp = { 'ID Контура': String(e.id), Тип: e.type, Слой: (layerOf(e) || {}).name || '' };
      if (e.type === 'wall') {
        const t = typeOf(e),
          ct = computeType(t);
        const tname = (t && t.name) || `Стена ${Math.round(ct.total)} мм`;
        const len = Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y);
        let ls = layerSets.get(tname);
        if (!ls) {
          const lays = ct.layers.map(l => put(`IFCMATERIALLAYER(${matOf(l.m)},${R_(l.th)},$,${stepStr(l.m)},$,$,$)`));
          ls = put(`IFCMATERIALLAYERSET(${list(lays)},${stepStr(tname)},$)`);
          layerSets.set(tname, ls);
        }
        const use = put(`IFCMATERIALLAYERSETUSAGE(${ls},.AXIS2.,.POSITIVE.,${R_(-ct.total / 2)},$)`);
        assoc(use, el);
        if (!wallTypes.has(tname))
          wallTypes.set(tname, put(`IFCWALLTYPE(${G('wt|' + tname)},$,${stepStr(tname)},$,$,$,$,$,$,.STANDARD.)`));
        const wt = wallTypes.get(tname);
        if (!typeRel.has(wt)) typeRel.set(wt, []);
        typeRel.get(wt).push(el);
        pset(
          key,
          'Pset_WallCommon',
          {
            Reference: tname,
            IsExternal: false,
            LoadBearing: /несущ|кладк|бетон|кирпич|газобетон/i.test(ct.layers.map(l => l.m).join(' '))
          },
          el
        );
        let open = 0;
        for (const h of hosted(e.id)) open += opInfo(h)?.area || (+h.w || 0) * (+h.h || 0);
        qto(
          key,
          'Qto_WallBaseQuantities',
          {
            Length: ['LENGTH', len],
            Width: ['LENGTH', ct.total],
            Height: ['LENGTH', +e.h || 0],
            GrossSideArea: ['AREA', (len * (+e.h || 0)) / 1e6],
            NetSideArea: ['AREA', (len * (+e.h || 0) - open) / 1e6],
            GrossVolume: ['VOLUME', (len * (+e.h || 0) * ct.total) / 1e9]
          },
          el
        );
        kp['Толщина, мм'] = ct.total;
        kp['Высота, мм'] = +e.h || 0;
        kp['Отметка низа, мм'] = +e.z || 0;
        kp['Длина, мм'] = Math.round(len);
      } else if (e.type === 'door' || e.type === 'window') {
        pset(
          key,
          e.type === 'door' ? 'Pset_DoorCommon' : 'Pset_WindowCommon',
          { Reference: e.name || '', IsExternal: false },
          el
        );
        qto(
          key,
          e.type === 'door' ? 'Qto_DoorBaseQuantities' : 'Qto_WindowBaseQuantities',
          { Width: ['LENGTH', +e.w], Height: ['LENGTH', +e.h], Area: ['AREA', ((+e.w || 0) * (+e.h || 0)) / 1e6] },
          el
        );
        kp['Ширина, мм'] = +e.w || 0;
        kp['Высота, мм'] = +e.h || 0;
        kp['Низ от пола, мм'] = +e.sill || 0;
        fills.push([key, el]); // by level and id: a level read twice gives new objects
      } else if (e.type === 'slab') {
        pset(key, 'Pset_SlabCommon', { IsExternal: false, LoadBearing: true }, el);
        qto(key, 'Qto_SlabBaseQuantities', { Width: ['LENGTH', +e.th || 0] }, el);
      } else if (psName) pset(key, psName, { Reference: name }, el);
      if (asset && asset.ifc && asset.ifc.psets)
        for (const [pn, pv] of Object.entries(asset.ifc.psets)) if (pv && typeof pv === 'object') pset(key, pn, pv, el);
      pset(key, 'Контур', kp, el);
    };
    // the elements in steps of about 20 ms, each step in the context of its level
    let i = 0;
    while (i < ents.length) {
      const t0 = performance.now();
      inLv(lv.id, () => {
        do {
          const e = ents[i++];
          try {
            doEnt(e);
          } catch (err) {
            console.error('IFC: element ' + (e && e.id) + ' skipped', err);
          }
          done++;
        } while (i < ents.length && performance.now() - t0 < 20);
      });
      if (documentState.docVer - own !== v0)
        throw new Error('Проект изменился во время выгрузки — повторите выгрузку.');
      yield { done, total };
    }
    // openings: every hosted door / window / opening voids its wall; doors and windows fill them
    inLv(lv.id, () => {
      for (const e of query(['door', 'window', 'opening'])) {
        if (o.onlyVisible !== false && !visible(e)) continue;
        const I = opInfo(e);
        const wref = I && refOf.get(I.w.id);
        if (!wref) continue;
        const ext = mul(I.wi.n, 20);
        const q = [add(I.rect[0], ext), add(I.rect[1], ext), sub(I.rect[2], ext), sub(I.rect[3], ext)];
        const z0 = (I.w.z || 0) + (+e.sill || 0),
          z1 = z0 + (+e.h || 0); // the niche the wall model cuts
        const rep = bodyRep([
          {
            pos: I.outline ? archTris(I, z0 - (+e.sill || 0), I.outline) : boxTris(q, z0, z1),
            color: [1, 1, 1],
            op: 1
          }
        ]);
        if (!rep) continue;
        const key = lv.id + '|' + e.id + '|op';
        const op = put(
          `IFCOPENINGELEMENT(${G(key)},$,${stepStr('Проём ' + Math.round(+e.w || 0) + '×' + Math.round(+e.h || 0))},$,$,${plEl()},${put(`IFCPRODUCTDEFINITIONSHAPE($,$,(${rep}))`)},$,.OPENING.)`
        );
        put(`IFCRELVOIDSELEMENT(${G(key + '|v')},$,$,$,${wref},${op})`);
        const f = fills.find(x => x[0] === lv.id + '|' + e.id);
        if (f) put(`IFCRELFILLSELEMENT(${G(key + '|f')},$,$,$,${op},${f[1]})`);
        stats.openings++;
      }
    });
    if (inStorey.length) put(`IFCRELCONTAINEDINSPATIALSTRUCTURE(${G('cont|' + lv.id)},$,$,$,${list(inStorey)},${st})`);
    if (spaces.length) put(`IFCRELAGGREGATES(${G('agg-sp|' + lv.id)},$,$,$,${st},${list(spaces)})`);
  }
  if (storeyRefs.length) put(`IFCRELAGGREGATES(${G('agg-bld')},$,$,$,${bld},${list(storeyRefs)})`);
  let i = 0;
  for (const [m, els] of matAssoc) put(`IFCRELASSOCIATESMATERIAL(${G('mat|' + i++)},$,$,$,${list(els)},${m})`);
  for (const [t, els] of typeRel) put(`IFCRELDEFINESBYTYPE(${G('type|' + i++)},$,$,$,${list(els)},${t})`);
  const now = new Date();
  const ts = now.toISOString().slice(0, 19);
  const head = [
    'ISO-10303-21;',
    'HEADER;',
    "FILE_DESCRIPTION(('ViewDefinition [ReferenceView_V1.2]'),'2;1');",
    `FILE_NAME(${stepStr(pname + '.ifc')},'${ts}',(''),(''),'Kontur IFC writer','Kontur ${APP_VER}','');`,
    "FILE_SCHEMA(('IFC4'));",
    'ENDSEC;',
    'DATA;'
  ];
  return { text: head.join('\n') + '\n' + L.join('\n') + '\nENDSEC;\nEND-ISO-10303-21;\n', stats };
}
/** The IFC4 file of the project at once (all the steps of ifcGen in a row; the page waits). Returns {text, stats}; options as of ifcGen. */
export function writeIFC(o = {}) {
  const g = ifcGen(o);
  for (;;) {
    const r = g.next();
    if (r.done) return r.value;
  }
}
/**
 * The IFC4 file of the project in steps of about 20 ms with the event loop between them (the page stays alive). o.progress({done, total}) after every step,
 * o.cancel() → true stops the work. Returns {text, stats}, or null when cancelled.
 */
export async function writeIFCAsync(o = {}) {
  const g = ifcGen(o);
  for (;;) {
    if (o.cancel && o.cancel()) {
      g.return();
      return null;
    }
    const r = g.next();
    if (r.done) return r.value;
    if (o.progress) o.progress(r.value);
    await new Promise(res => setTimeout(res, 0));
  }
}
const CRC_T = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
/** CRC-32 of bytes (the checksum of a zip entry). */
function crc32(u8) {
  let c = 0xffffffff;
  for (let i = 0; i < u8.length; i++) c = CRC_T[(c ^ u8[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
/**
 * One file in a zip archive (the «.ifcZIP» of IFC: the same STEP text, deflated): returns the bytes of the archive. The entry is
 * compressed with the browser's CompressionStream('deflate-raw'); without it the entry is stored as is.
 */
async function zipIFC(name, text) {
  const raw = new TextEncoder().encode(text);
  let data = raw,
    method = 0;
  try {
    if (typeof CompressionStream === 'function') {
      const cs = new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw'));
      data = new Uint8Array(await new Response(cs).arrayBuffer());
      method = 8;
    }
  } catch (_) {
    data = raw;
    method = 0;
  }
  const nm = new TextEncoder().encode(name);
  const crc = crc32(raw);
  const d = new Date();
  const dt = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  const tm = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const out = new Uint8Array(30 + nm.length + data.length + 46 + nm.length + 22);
  const v = new DataView(out.buffer);
  let o = 0;
  const w32 = x => {
    v.setUint32(o, x >>> 0, true);
    o += 4;
  };
  const w16 = x => {
    v.setUint16(o, x, true);
    o += 2;
  };
  w32(0x04034b50);
  w16(20);
  w16(0x0800);
  w16(method);
  w16(tm);
  w16(dt);
  w32(crc);
  w32(data.length);
  w32(raw.length);
  w16(nm.length);
  w16(0);
  out.set(nm, o);
  o += nm.length;
  out.set(data, o);
  o += data.length;
  const cd = o;
  w32(0x02014b50);
  w16(20);
  w16(20);
  w16(0x0800);
  w16(method);
  w16(tm);
  w16(dt);
  w32(crc);
  w32(data.length);
  w32(raw.length);
  w16(nm.length);
  w16(0);
  w16(0);
  w16(0);
  w16(0);
  w32(0);
  w32(0);
  out.set(nm, o);
  o += nm.length;
  w32(0x06054b50);
  w16(0);
  w16(0);
  w16(1);
  w16(1);
  w32(46 + nm.length);
  w32(cd);
  w16(0);
  return out;
}
/** Whether the IFC export leaves the small details (clips, screws, plugs) out and rounds the vertices to the size of the product; remembered in the browser, on by default. */
function ifcSmallOn() {
  try {
    return localStorage.getItem('kontur.ifcSmall') !== '0';
  } catch (err) {
    return true;
  }
}
/** Menu command: switches the «without small details» mode of the IFC export on or off and says which it is now. */
export function ifcSmallToggle() {
  const on = !ifcSmallOn();
  try {
    localStorage.setItem('kontur.ifcSmall', on ? '1' : '0');
  } catch (err) {}
  log(on ? 'IFC: без мелких деталей (клипсы, саморезы, заглушки), файл меньше' : 'IFC: со всеми деталями, файл больше');
}
/**
 * Menu command: the IFC file of the whole project (zipped = the «.ifczip» archive, several times smaller). The file is built in steps of about 20 ms, the
 * page shows the progress and the «Отмена» button.
 */
export function saveIFC(zipped = false) {
  let stop = false;
  const cancel = () => {
    stop = true;
  };
  busy('Готовлю IFC…', cancel);
  const T = (() => {
    try {
      return proj().tpl.fields || {};
    } catch (err) {
      return {};
    }
  })();
  const base = String(T.code || T.object || (S.x && S.x.title) || 'Проект')
    .replace(/[\\/:*?"<>|×]+/g, ' ')
    .trim();
  const small = ifcSmallOn();
  setTimeout(async () => {
    try {
      const r = await writeIFCAsync({
        name: T.object || (S.x && S.x.title) || base,
        small,
        cancel: () => stop,
        progress: p => busy('Готовлю IFC…', cancel, p.total ? p.done / p.total : null)
      });
      if (!r) return log('Выгрузка IFC отменена');
      const { text, stats } = r;
      if (!stats.elements) return log('Нечего выгружать: в модели нет элементов с 3D-геометрией', true);
      const info = size =>
        `IFC4: элементов ${stats.elements}, этажей ${stats.storeys}, проёмов ${stats.openings}${stats.spaces ? `, помещений ${stats.spaces}` : ''}${stats.solids ? `, телами ${stats.solids}` : ''}${stats.reused ? `, повторов ${stats.reused}` : ''}${small ? ', без мелких деталей' : ''} · ${fmtNum(size / 1048576, 1)} МБ`;
      if (zipped) {
        busy('Сжимаю IFC…');
        const z = await zipIFC(`${base}.ifc`, text);
        fdBlobSave(`${base}.ifczip`, new Blob([z], { type: 'application/zip' }));
        log(info(z.length));
      } else {
        fdBlobSave(`${base}.ifc`, new Blob([text], { type: 'application/x-step' }));
        log(info(text.length));
      }
    } catch (err) {
      log('Не удалось выгрузить IFC: ' + (err.message || err), true);
    } finally {
      busy('');
    }
  }, 30);
}
