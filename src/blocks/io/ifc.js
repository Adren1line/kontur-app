/**
 * io/ifc.js
 *
 * IFC (STEP) parser for importing models.
 */
import { D2R, TAU } from '../../core/env.js';
import { P, arc3, clamp, cross, nAng } from '../../core/geom.js';
import { MB } from '../../core/mesh.js';
import { hex2rgb } from '../catalog/index.js';
import { inflateLimited } from './inflate-limit.js';

/* IFC parser */
function decodeStep(s) {
  if (s.indexOf('\\') < 0) return s;
  s = s.replace(/\\X2\\([0-9A-Fa-f]+)\\X0\\/g, (_, h) => {
    let o = '';
    for (let i = 0; i + 3 < h.length; i += 4) o += String.fromCharCode(parseInt(h.substr(i, 4), 16));
    return o;
  });
  s = s.replace(/\\X\\([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
  return s.replace(/\\S\\(.)/g, (_, c) => String.fromCharCode(c.charCodeAt(0) + 128));
}
function stepRecords(text) {
  const di = text.indexOf('DATA;');
  const body = di >= 0 ? text.slice(di + 5) : text;
  const n = body.length;
  const recs = new Map();
  let i = 0;
  while (i < n) {
    const h = body.indexOf('#', i);
    if (h < 0) break;
    let j = h + 1;
    while (j < n && body.charCodeAt(j) >= 48 && body.charCodeAt(j) <= 57) j++;
    let k = j;
    while (k < n && body.charCodeAt(k) <= 32) k++;
    if (body[k] !== '=') {
      i = j;
      continue;
    }
    k++;
    while (k < n && body.charCodeAt(k) <= 32) k++;
    const p = body.indexOf('(', k);
    if (p < 0) break;
    const type = body.slice(k, p).trim().toUpperCase();
    let q = p,
      inS = false;
    for (; q < n; q++) {
      const c = body.charCodeAt(q);
      if (inS) {
        if (c === 39) {
          if (body.charCodeAt(q + 1) === 39) q++;
          else inS = false;
        }
      } else if (c === 39) inS = true;
      else if (c === 59) break;
    }
    recs.set(+body.slice(h + 1, j), { t: type, raw: body.slice(p, q), a: null });
    i = q + 1;
  }
  return recs;
}
/**
 * Text of the first file of a zip archive (.ifczip): the entry is found by the central directory, deflated entries are read with
 * DecompressionStream('deflate-raw'). Throws a readable error when the archive is not a zip or uses an unknown method.
 */
export async function unzipIFC(buf) {
  const u = new Uint8Array(buf),
    dv = new DataView(u.buffer, u.byteOffset, u.byteLength);
  let e = u.length - 22;
  while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('Это не архив .ifczip (нет оглавления zip).');
  const cd = dv.getUint32(e + 16, true);
  if (dv.getUint32(cd, true) !== 0x02014b50) throw new Error('Повреждённое оглавление архива .ifczip.');
  const method = dv.getUint16(cd + 10, true),
    csz = dv.getUint32(cd + 20, true),
    lh = dv.getUint32(cd + 42, true);
  const start = lh + 30 + dv.getUint16(lh + 26, true) + dv.getUint16(lh + 28, true);
  const body = u.subarray(start, start + csz);
  if (method === 0) return new TextDecoder().decode(body);
  if (method !== 8 || typeof DecompressionStream !== 'function')
    throw new Error('Архив .ifczip сжат способом, который здесь не читается.');
  // limited inflation: no more than the size the archive declares and the common limit (SEC-15)
  return new TextDecoder().decode(await inflateLimited(body, dv.getUint32(cd + 24, true)));
}
/** What a flat list of numbers inside the brackets looks like (no nested lists, enums or references). */
const NUM_LIST = /^[-+0-9.eE,\s]*$/;
function parseArgs(raw) {
  let i = 0;
  const L = raw.length;
  const ws = () => {
    while (i < L && raw.charCodeAt(i) <= 32) i++;
  };
  function val() {
    ws();
    const c = raw[i];
    if (c === '(') {
      i++;
      const arr = [];
      ws();
      if (raw[i] === ')') {
        i++;
        return arr;
      }
      // a flat list of numbers (a point, an index triple, the coordinates of a tessellation): read at once, not token by token
      const f0 = raw.charCodeAt(i);
      if (f0 === 45 || (f0 >= 48 && f0 <= 57)) {
        const e = raw.indexOf(')', i);
        if (e > 0) {
          const seg = raw.slice(i, e);
          if (NUM_LIST.test(seg)) {
            i = e + 1;
            const parts = seg.split(',');
            for (let q = 0; q < parts.length; q++) arr.push(parseFloat(parts[q]));
            return arr;
          }
        }
      }
      while (i < L) {
        arr.push(val());
        ws();
        if (raw[i] === ',') {
          i++;
          continue;
        }
        if (raw[i] === ')') {
          i++;
          break;
        }
        break;
      }
      return arr;
    }
    if (c === "'") {
      i++;
      let s = '';
      while (i < L) {
        const ch = raw[i];
        if (ch === "'") {
          if (raw[i + 1] === "'") {
            s += "'";
            i += 2;
            continue;
          }
          i++;
          break;
        }
        s += ch;
        i++;
      }
      return decodeStep(s);
    }
    if (c === '#') {
      i++;
      const st = i;
      while (i < L && raw.charCodeAt(i) >= 48 && raw.charCodeAt(i) <= 57) i++;
      return { r: +raw.slice(st, i) };
    }
    if (c === '$' || c === '*') {
      i++;
      return null;
    }
    if (c === '.') {
      const st = i + 1;
      i = raw.indexOf('.', st) + 1;
      return { e: raw.slice(st, i - 1) };
    }
    const cc = raw.charCodeAt(i);
    // a letter (a typed value such as IFCLABEL('x')); numbers, the commonest token, skip this test
    if ((cc >= 65 && cc <= 90) || (cc >= 97 && cc <= 122)) {
      const st = i;
      while (i < L && /[A-Za-z0-9_]/.test(raw[i])) i++;
      const tn = raw.slice(st, i);
      ws();
      if (raw[i] === '(') {
        i++;
        const v = val();
        ws();
        if (raw[i] === ')') i++;
        if (Array.isArray(v)) v.T = tn;
        return v;
      }
      return { e: tn };
    }
    const st = i;
    while (i < L) {
      const ch = raw.charCodeAt(i);
      if ((ch >= 48 && ch <= 57) || ch === 45 || ch === 43 || ch === 46 || ch === 69 || ch === 101) i++;
      else break;
    }
    return parseFloat(raw.slice(st, i));
  }
  return val();
}
const IFC_SKIP = new Set([
  'IFCOPENINGELEMENT',
  'IFCOPENINGSTANDARDCASE',
  'IFCSPACE',
  'IFCSITE',
  'IFCBUILDING',
  'IFCBUILDINGSTOREY',
  'IFCANNOTATION',
  'IFCGRID',
  'IFCVIRTUALELEMENT',
  'IFCPROJECT',
  'IFCZONE'
]);
function ifcCat(t) {
  t = t.replace(/^IFC/, '');
  if (/^(WALL|CURTAINWALL)/.test(t)) return 'Стены';
  if (/^DOOR/.test(t)) return 'Двери';
  if (/^WINDOW/.test(t)) return 'Окна';
  if (/^(SLAB|ROOF)/.test(t)) return 'Перекрытия';
  if (/^COVERING/.test(t)) return 'Отделка';
  if (/^(COLUMN|BEAM|MEMBER|PLATE|FOOTING|PILE|BUILDINGELEMENTPART|ELEMENTASSEMBLY|CHIMNEY)/.test(t))
    return 'Конструкции';
  if (/^(STAIR|RAMP|RAILING)/.test(t)) return 'Лестницы';
  if (/^(FURNISHING|FURNITURE|SYSTEMFURNITURE)/.test(t)) return 'Мебель';
  if (/^(SANITARY|PIPE|VALVE|PUMP|TANK|WASTETERMINAL|FIRESUPPRESSION|FLOWSEGMENT|FLOWFITTING)/.test(t))
    return 'Сантехника';
  if (/^(LIGHTFIXTURE|LAMP)/.test(t)) return 'Освещение';
  if (
    /^(OUTLET|SWITCHINGDEVICE|CABLE|ELECTRIC|JUNCTIONBOX|PROTECTIVEDEVICE|COMMUNICATIONS|AUDIOVISUAL|SENSOR|ALARM)/.test(
      t
    )
  )
    return 'Электрика';
  if (/^(DUCT|AIRTERMINAL|FAN|DAMPER|UNITARYEQUIPMENT|AIRTOAIR)/.test(t)) return 'Вентиляция';
  if (/^(SPACEHEATER|BOILER|COIL|RADIATOR)/.test(t)) return 'Отопление';
  return 'Прочее';
}
export async function parseIFC(text, progress) {
  const V = THREE.Vector3,
    M4 = THREE.Matrix4;
  let tYield = performance.now();
  const recs = stepRecords(text);
  const E = id => {
    const r = recs.get(id);
    if (!r) return null;
    if (!r.a) {
      try {
        r.a = parseArgs(r.raw);
      } catch (_) {
        r.a = [];
      }
      if (!Array.isArray(r.a)) r.a = [];
    }
    return r;
  };
  const R = x => (x && x.r !== undefined ? E(x.r) : null);
  // units
  let scale = 1000,
    angF = 1;
  for (const [id, r] of recs) {
    if (r.t === 'IFCSIUNIT') {
      const a = E(id).a;
      if (a[1] && a[1].e === 'LENGTHUNIT') {
        const pf = a[2] && a[2].e;
        scale = pf === 'MILLI' ? 1 : pf === 'CENTI' ? 10 : pf === 'DECI' ? 100 : 1000;
      }
    }
    if (r.t === 'IFCCONVERSIONBASEDUNIT') {
      const a = E(id).a;
      const nm = String(a[2] || '').toUpperCase();
      if (a[1] && a[1].e === 'LENGTHUNIT') {
        if (nm.includes('FOOT')) scale = 304.8;
        else if (nm.includes('INCH')) scale = 25.4;
      }
      if (a[1] && a[1].e === 'PLANEANGLEUNIT' && nm.includes('DEGREE')) angF = D2R;
    }
  }
  // styles
  const styleOf = new Map();
  const colorFrom = ref => {
    const e = R(ref);
    if (!e) return null;
    if (e.t === 'IFCPRESENTATIONSTYLEASSIGNMENT') {
      for (const s of e.a[0] || []) {
        const c = colorFrom(s);
        if (c) return c;
      }
      return null;
    }
    if (e.t === 'IFCSURFACESTYLE') {
      for (const s of e.a[2] || []) {
        const c = colorFrom(s);
        if (c) return c;
      }
      return null;
    }
    if (e.t === 'IFCSURFACESTYLERENDERING' || e.t === 'IFCSURFACESTYLESHADING') {
      const c = R(e.a[0]);
      if (!c || c.t !== 'IFCCOLOURRGB') return null;
      const tr = typeof e.a[1] === 'number' ? e.a[1] : 0;
      return { c: [c.a[1], c.a[2], c.a[3]].map(v => clamp(+v || 0, 0, 1)), op: clamp(1 - tr, 0.15, 1) };
    }
    return null;
  };
  for (const [id, r] of recs)
    if (r.t === 'IFCSTYLEDITEM') {
      const a = E(id).a;
      if (a[0] && a[0].r) {
        for (const s of a[1] || []) {
          const c = colorFrom(s);
          if (c) {
            styleOf.set(a[0].r, c);
            break;
          }
        }
      }
    }
  const v3 = arr => new V(+arr[0] || 0, +arr[1] || 0, +(arr[2] || 0));
  const ptOf = ref => {
    const e = R(ref);
    return e && e.a[0] ? e.a[0] : [0, 0, 0];
  };
  function ax3(ref) {
    const m = new M4();
    const e = R(ref);
    if (!e) return m;
    if (e.t === 'IFCAXIS2PLACEMENT3D') {
      const loc = v3(ptOf(e.a[0]));
      const z = e.a[1] ? v3(R(e.a[1]).a[0]).normalize() : new V(0, 0, 1);
      let x = e.a[2] ? v3(R(e.a[2]).a[0]) : new V(1, 0, 0);
      x.sub(z.clone().multiplyScalar(x.dot(z)));
      if (x.lengthSq() < 1e-12)
        x =
          Math.abs(z.x) < 0.9
            ? new V(1, 0, 0).sub(z.clone().multiplyScalar(z.x))
            : new V(0, 1, 0).sub(z.clone().multiplyScalar(z.y));
      x.normalize();
      const y = new V().crossVectors(z, x);
      m.makeBasis(x, y, z);
      m.setPosition(loc);
      return m;
    }
    if (e.t === 'IFCAXIS2PLACEMENT2D') {
      const loc = v3(ptOf(e.a[0]));
      let x = e.a[1] ? v3(R(e.a[1]).a[0]) : new V(1, 0, 0);
      x.z = 0;
      x.normalize();
      m.makeBasis(x, new V(-x.y, x.x, 0), new V(0, 0, 1));
      m.setPosition(loc);
      return m;
    }
    return m;
  }
  const lpCache = new Map();
  function lp(ref) {
    if (!ref || ref.r === undefined) return new M4();
    if (lpCache.has(ref.r)) return lpCache.get(ref.r);
    const e = R(ref);
    let m = new M4();
    if (e && e.t === 'IFCLOCALPLACEMENT') {
      m = lp(e.a[0]).clone().multiply(ax3(e.a[1]));
    }
    lpCache.set(ref.r, m);
    return m;
  }
  function cartOp(ref) {
    const e = R(ref);
    const m = new M4();
    if (!e) return m;
    const a = e.a;
    const x = a[0] ? v3(R(a[0]).a[0]).normalize() : new V(1, 0, 0);
    const o = v3(ptOf(a[2]));
    const s = typeof a[3] === 'number' ? a[3] : 1;
    let y, z;
    if (e.t.includes('3D')) {
      z = a[4] ? v3(R(a[4]).a[0]).normalize() : new V(0, 0, 1);
      y = a[1] ? v3(R(a[1]).a[0]).normalize() : new V().crossVectors(z, x);
    } else {
      y = a[1] ? v3(R(a[1]).a[0]).normalize() : new V(-x.y, x.x, 0);
      z = new V(0, 0, 1);
    }
    m.makeBasis(x.multiplyScalar(s), y.multiplyScalar(s), z.multiplyScalar(s));
    m.setPosition(o);
    return m;
  }
  // curves → 2D points
  function arcPts(c, r, a0, a1, ccw, n) {
    const out = [];
    let sw = ccw ? nAng(a1 - a0) : -nAng(a0 - a1);
    if (Math.abs(sw) < 1e-9) sw = ccw ? TAU : -TAU;
    const N = n || Math.max(6, Math.ceil(Math.abs(sw) / (TAU / 48)));
    for (let i = 0; i <= N; i++) {
      const t = a0 + (sw * i) / N;
      out.push([c[0] + Math.cos(t) * r, c[1] + Math.sin(t) * r]);
    }
    return out;
  }
  function curve(ref) {
    const e = R(ref);
    if (!e) return [];
    const a = e.a;
    switch (e.t) {
      case 'IFCPOLYLINE':
        return (a[0] || []).map(p => ptOf(p));
      case 'IFCINDEXEDPOLYCURVE': {
        const pl = R(a[0]);
        const P2 = pl ? pl.a[0] : [];
        if (!a[1]) return P2.slice();
        const out = [];
        for (const sg of a[1]) {
          if (sg.T === 'IFCARCINDEX' && sg.length === 3) {
            const p1 = P2[sg[0] - 1],
              p2 = P2[sg[1] - 1],
              p3 = P2[sg[2] - 1];
            const ar = arc3(P(p1[0], p1[1]), P(p2[0], p2[1]), P(p3[0], p3[1]));
            if (ar) {
              const ccw = cross(P(p2[0] - p1[0], p2[1] - p1[1]), P(p3[0] - p2[0], p3[1] - p2[1])) > 0;
              out.push(
                ...arcPts(
                  [ar.c.x, ar.c.y],
                  ar.r,
                  Math.atan2(p1[1] - ar.c.y, p1[0] - ar.c.x),
                  Math.atan2(p3[1] - ar.c.y, p3[0] - ar.c.x),
                  ccw
                )
              );
            } else out.push(p1, p3);
          } else for (const k of sg) out.push(P2[k - 1]);
        }
        return out;
      }
      case 'IFCCOMPOSITECURVE': {
        const out = [];
        for (const s of a[0] || []) {
          const cs = R(s);
          if (!cs) continue;
          let p = curve(cs.a[2]);
          if (cs.a[1] && cs.a[1].e === 'F') p = p.slice().reverse();
          out.push(...p);
        }
        return out;
      }
      case 'IFCTRIMMEDCURVE': {
        const b = R(a[0]);
        if (!b) return [];
        const sense = !(a[3] && a[3].e === 'F');
        const trimPt = list => {
          for (const t of list || []) {
            if (t && t.r !== undefined) {
              const pe = R(t);
              if (pe && pe.t === 'IFCCARTESIANPOINT') return { p: pe.a[0] };
            }
          }
          for (const t of list || []) if (typeof t === 'number') return { u: t };
          return null;
        };
        const t1 = trimPt(a[1]),
          t2 = trimPt(a[2]);
        if (b.t === 'IFCLINE') {
          const o = ptOf(b.a[0]);
          const vec = R(b.a[1]);
          const d = vec ? R(vec.a[0]).a[0] : [1, 0];
          const mg = vec ? vec.a[1] : 1;
          const at = t => (t.p ? t.p : [o[0] + d[0] * mg * t.u, o[1] + d[1] * mg * t.u]);
          return t1 && t2 ? [at(t1), at(t2)] : [];
        }
        if (b.t === 'IFCCIRCLE') {
          const m = ax3(b.a[0]);
          const r = b.a[1];
          const inv = m.clone().invert();
          const angOf = t => {
            if (t.p) {
              const v = v3(t.p).applyMatrix4(inv);
              return Math.atan2(v.y, v.x);
            }
            return t.u * angF;
          };
          if (!t1 || !t2) return [];
          const loc = arcPts([0, 0], r, angOf(t1), angOf(t2), sense);
          return loc.map(([x, y]) => {
            const v = new V(x, y, 0).applyMatrix4(m);
            return [v.x, v.y];
          });
        }
        return [];
      }
      case 'IFCCIRCLE': {
        const m = ax3(a[0]);
        return arcPts([0, 0], a[1], 0, TAU, true, 32).map(([x, y]) => {
          const v = new V(x, y, 0).applyMatrix4(m);
          return [v.x, v.y];
        });
      }
      case 'IFCELLIPSE': {
        const m = ax3(a[0]);
        const out = [];
        for (let i = 0; i < 32; i++) {
          const t = (i / 32) * TAU;
          const v = new V(Math.cos(t) * a[1], Math.sin(t) * a[2], 0).applyMatrix4(m);
          out.push([v.x, v.y]);
        }
        return out;
      }
    }
    return [];
  }
  const rect = (X, Y) => [
    [-X / 2, -Y / 2],
    [X / 2, -Y / 2],
    [X / 2, Y / 2],
    [-X / 2, Y / 2]
  ];
  const circ = r => arcPts([0, 0], r, 0, TAU, true, 24).slice(0, -1);
  function profiles(ref) {
    const e = R(ref);
    if (!e) return [];
    const a = e.a;
    let out = [],
      pos = null;
    switch (e.t) {
      case 'IFCRECTANGLEPROFILEDEF':
      case 'IFCROUNDEDRECTANGLEPROFILEDEF':
        out = [{ o: rect(a[3], a[4]), h: [] }];
        pos = a[2];
        break;
      case 'IFCRECTANGLEHOLLOWPROFILEDEF':
        out = [{ o: rect(a[3], a[4]), h: [rect(a[3] - 2 * a[5], a[4] - 2 * a[5])] }];
        pos = a[2];
        break;
      case 'IFCCIRCLEPROFILEDEF':
        out = [{ o: circ(a[3]), h: [] }];
        pos = a[2];
        break;
      case 'IFCCIRCLEHOLLOWPROFILEDEF':
        out = [{ o: circ(a[3]), h: [circ(a[3] - a[4])] }];
        pos = a[2];
        break;
      case 'IFCELLIPSEPROFILEDEF': {
        const o = [];
        for (let i = 0; i < 24; i++) {
          const t = (i / 24) * TAU;
          o.push([Math.cos(t) * a[3], Math.sin(t) * a[4]]);
        }
        out = [{ o, h: [] }];
        pos = a[2];
        break;
      }
      case 'IFCISHAPEPROFILEDEF': {
        const w = a[3] / 2,
          d = a[4] / 2,
          tw = a[5] / 2,
          tf = a[6];
        out = [
          {
            o: [
              [-w, -d],
              [w, -d],
              [w, -d + tf],
              [tw, -d + tf],
              [tw, d - tf],
              [w, d - tf],
              [w, d],
              [-w, d],
              [-w, d - tf],
              [-tw, d - tf],
              [-tw, -d + tf],
              [-w, -d + tf]
            ],
            h: []
          }
        ];
        pos = a[2];
        break;
      }
      case 'IFCLSHAPEPROFILEDEF': {
        const d = a[3],
          w = a[4] ?? a[3],
          t = a[5];
        out = [
          {
            o: [
              [0, 0],
              [w, 0],
              [w, t],
              [t, t],
              [t, d],
              [0, d]
            ],
            h: []
          }
        ];
        pos = a[2];
        break;
      }
      case 'IFCTSHAPEPROFILEDEF': {
        const d = a[3] / 2,
          w = a[4] / 2,
          tw = a[5] / 2,
          tf = a[6];
        out = [
          {
            o: [
              [-tw, -d],
              [tw, -d],
              [tw, d - tf],
              [w, d - tf],
              [w, d],
              [-w, d],
              [-w, d - tf],
              [-tw, d - tf]
            ],
            h: []
          }
        ];
        pos = a[2];
        break;
      }
      case 'IFCUSHAPEPROFILEDEF':
      case 'IFCCSHAPEPROFILEDEF':
      case 'IFCZSHAPEPROFILEDEF':
        out = [{ o: rect(a[4] || a[3], a[3]), h: [] }];
        pos = a[2];
        break;
      case 'IFCARBITRARYCLOSEDPROFILEDEF':
        out = [{ o: curve(a[2]), h: [] }];
        break;
      case 'IFCARBITRARYPROFILEDEFWITHVOIDS':
        out = [{ o: curve(a[2]), h: (a[3] || []).map(curve) }];
        break;
      case 'IFCDERIVEDPROFILEDEF': {
        const base = profiles(a[2]);
        const m = cartOp(a[3]);
        return base.map(s => ({
          o: s.o.map(p => {
            const v = new V(p[0], p[1], 0).applyMatrix4(m);
            return [v.x, v.y];
          }),
          h: s.h.map(hh =>
            hh.map(p => {
              const v = new V(p[0], p[1], 0).applyMatrix4(m);
              return [v.x, v.y];
            })
          )
        }));
      }
      case 'IFCCOMPOSITEPROFILEDEF':
        return (a[2] || []).flatMap(profiles);
    }
    if (pos) {
      const m = ax3(pos);
      const f = p => {
        const v = new V(p[0], p[1], 0).applyMatrix4(m);
        return [v.x, v.y];
      };
      out = out.map(s => ({ o: s.o.map(f), h: s.h.map(hh => hh.map(f)) }));
    }
    return out;
  }
  const V2 = THREE.Vector2;
  const clean = ring => {
    const r = [];
    for (const p of ring) {
      if (!p) continue;
      const q = [+p[0] || 0, +p[1] || 0];
      const l = r[r.length - 1];
      if (!l || Math.abs(l[0] - q[0]) > 1e-9 || Math.abs(l[1] - q[1]) > 1e-9) r.push(q);
    }
    if (r.length > 2) {
      const f = r[0],
        l = r[r.length - 1];
      if (Math.abs(f[0] - l[0]) < 1e-9 && Math.abs(f[1] - l[1]) < 1e-9) r.pop();
    }
    return r;
  };
  function extrude(e, Mx, push) {
    const a = e.a;
    const shapes = profiles(a[0]);
    if (!shapes.length) return;
    const MM = Mx.clone().multiply(ax3(a[1]));
    const dv = a[2] ? v3(R(a[2]).a[0]).normalize().multiplyScalar(a[3]) : new V(0, 0, a[3]);
    for (const sh of shapes) {
      const o = clean(sh.o);
      if (o.length < 3) continue;
      const holes = sh.h.map(clean).filter(h => h.length >= 3);
      const ov = o.map(p => new V2(p[0], p[1])),
        hv = holes.map(h => h.map(p => new V2(p[0], p[1])));
      let tris;
      try {
        tris = THREE.ShapeUtils.triangulateShape(ov, hv);
      } catch (_) {
        continue;
      }
      const all = ov.concat(...hv);
      const B = all.map(p => new V(p.x, p.y, 0).applyMatrix4(MM)),
        T = all.map(p => new V(p.x, p.y, 0).add(dv).applyMatrix4(MM));
      for (const t of tris) {
        push(B[t[0]], B[t[2]], B[t[1]]);
        push(T[t[0]], T[t[1]], T[t[2]]);
      }
      let off = 0;
      for (const ring of [ov, ...hv]) {
        const n = ring.length;
        for (let i = 0; i < n; i++) {
          const i0 = off + i,
            i1 = off + ((i + 1) % n);
          push(B[i0], B[i1], T[i1]);
          push(B[i0], T[i1], T[i0]);
        }
        off += n;
      }
    }
  }
  function poly3(loops, Mx, push) {
    const outer = loops[0];
    if (!outer || outer.length < 3) return;
    if (outer.length === 3 && loops.length === 1) {
      push(outer[0].clone().applyMatrix4(Mx), outer[1].clone().applyMatrix4(Mx), outer[2].clone().applyMatrix4(Mx));
      return;
    }
    const nx = new V();
    for (let i = 0; i < outer.length; i++) {
      const a = outer[i],
        b = outer[(i + 1) % outer.length];
      nx.x += (a.y - b.y) * (a.z + b.z);
      nx.y += (a.z - b.z) * (a.x + b.x);
      nx.z += (a.x - b.x) * (a.y + b.y);
    }
    const ax = Math.abs(nx.x),
      ay = Math.abs(nx.y),
      az = Math.abs(nx.z);
    const pr = az >= ax && az >= ay ? p => new V2(p.x, p.y) : ax >= ay ? p => new V2(p.y, p.z) : p => new V2(p.x, p.z);
    const all = [].concat(...loops);
    let tris;
    try {
      tris = THREE.ShapeUtils.triangulateShape(
        outer.map(pr),
        loops.slice(1).map(l => l.map(pr))
      );
    } catch (_) {
      return;
    }
    const W = all.map(p => p.clone().applyMatrix4(Mx));
    for (const t of tris) push(W[t[0]], W[t[1]], W[t[2]]);
  }
  function faces(list, Mx, push) {
    for (const f of list || []) {
      const fe = R(f);
      if (!fe) continue;
      const loops = [];
      for (const b of fe.a[0] || []) {
        const be = R(b);
        if (!be) continue;
        const lp_ = R(be.a[0]);
        if (!lp_ || lp_.t !== 'IFCPOLYLOOP') continue;
        let pts = (lp_.a[0] || []).map(p => v3(ptOf(p)));
        if (be.a[1] && be.a[1].e === 'F') pts.reverse();
        if (be.t === 'IFCFACEOUTERBOUND') loops.unshift(pts);
        else loops.push(pts);
      }
      poly3(loops, Mx, push);
    }
  }
  function item(ref, Mx, bucket, inh, depth) {
    const e = R(ref);
    if (!e || depth > 10) return;
    const st = styleOf.get(ref.r) || inh;
    const push = bucket(st);
    const a = e.a;
    switch (e.t) {
      case 'IFCEXTRUDEDAREASOLID':
      case 'IFCEXTRUDEDAREASOLIDTAPERED':
        extrude(e, Mx, push);
        break;
      case 'IFCFACETEDBREP':
      case 'IFCFACETEDBREPWITHVOIDS':
      case 'IFCADVANCEDBREP': {
        const sh = R(a[0]);
        if (sh) faces(sh.a[0], Mx, push);
        break;
      }
      case 'IFCSHELLBASEDSURFACEMODEL':
        for (const s of a[0] || []) {
          const sh = R(s);
          if (sh) faces(sh.a[0], Mx, push);
        }
        break;
      case 'IFCFACEBASEDSURFACEMODEL':
        for (const s of a[0] || []) {
          const sh = R(s);
          if (sh) faces(sh.a[0], Mx, push);
        }
        break;
      case 'IFCCLOSEDSHELL':
      case 'IFCOPENSHELL':
        faces(a[0], Mx, push);
        break;
      case 'IFCTRIANGULATEDFACESET':
      case 'IFCTRIANGULATEDIRREGULARNETWORK': {
        const cl = R(a[0]);
        if (!cl) break;
        const co = cl.a[0];
        const pn = a[4];
        const at = k => {
          const idx = pn ? pn[k - 1] : k;
          const c = co[idx - 1];
          return c ? new V(c[0], c[1], c[2]).applyMatrix4(Mx) : null;
        };
        for (const t of a[3] || []) {
          const p1 = at(t[0]),
            p2 = at(t[1]),
            p3 = at(t[2]);
          if (p1 && p2 && p3) push(p1, p2, p3);
        }
        break;
      }
      case 'IFCPOLYGONALFACESET': {
        const cl = R(a[0]);
        if (!cl) break;
        const co = cl.a[0];
        const pn = a[3];
        const at = k => {
          const idx = pn ? pn[k - 1] : k;
          const c = co[idx - 1];
          return c ? new V(c[0], c[1], c[2]) : null;
        };
        for (const f of a[2] || []) {
          const fe = R(f);
          if (!fe) continue;
          const loops = [fe.a[0].map(at).filter(Boolean)];
          if (fe.t === 'IFCINDEXEDPOLYGONALFACEWITHVOIDS')
            for (const h of fe.a[1] || []) loops.push(h.map(at).filter(Boolean));
          poly3(loops, Mx, push);
        }
        break;
      }
      case 'IFCMAPPEDITEM': {
        const src = R(a[0]);
        if (!src) break;
        const rep = R(src.a[1]);
        if (!rep) break;
        const MM = Mx.clone().multiply(cartOp(a[1])).multiply(ax3(src.a[0]));
        for (const it of rep.a[3] || []) item(it, MM, bucket, st, depth + 1);
        break;
      }
      case 'IFCBOOLEANRESULT':
      case 'IFCBOOLEANCLIPPINGRESULT':
        item(a[1], Mx, bucket, st, depth + 1);
        break;
      case 'IFCSWEPTDISKSOLID': {
        const pts = curve3(a[0]);
        const r = a[1];
        for (let i = 0; i < pts.length - 1; i++)
          tube(pts[i].clone().applyMatrix4(Mx), pts[i + 1].clone().applyMatrix4(Mx), r * Mx.getMaxScaleOnAxis(), push);
        break;
      }
      case 'IFCBOUNDINGBOX': {
        const c = v3(ptOf(a[0]));
        const X = a[1],
          Y = a[2],
          Z = a[3];
        const mb = MB();
        mb.box(c.x, c.y, c.z, c.x + X, c.y + Y, c.z + Z, '#cccccc');
        const p = mb.meshes()[0].pos;
        for (let i = 0; i < p.length; i += 9)
          push(
            new V(p[i], p[i + 1], p[i + 2]).applyMatrix4(Mx),
            new V(p[i + 3], p[i + 4], p[i + 5]).applyMatrix4(Mx),
            new V(p[i + 6], p[i + 7], p[i + 8]).applyMatrix4(Mx)
          );
        break;
      }
    }
  }
  function curve3(ref) {
    const e = R(ref);
    if (!e) return [];
    if (e.t === 'IFCPOLYLINE') return (e.a[0] || []).map(p => v3(ptOf(p)));
    if (e.t === 'IFCINDEXEDPOLYCURVE') {
      const pl = R(e.a[0]);
      return pl ? pl.a[0].map(v3) : [];
    }
    if (e.t === 'IFCCOMPOSITECURVE') {
      const out = [];
      for (const s of e.a[0] || []) {
        const cs = R(s);
        if (cs) out.push(...curve3(cs.a[2]));
      }
      return out;
    }
    return curve(ref).map(p => new V(p[0], p[1], 0));
  }
  function tube(a, b, r, push) {
    const d = new V().subVectors(b, a);
    const L = d.length();
    if (L < 1e-9) return;
    d.normalize();
    const u = Math.abs(d.z) < 0.9 ? new V(0, 0, 1).cross(d).normalize() : new V(1, 0, 0).cross(d).normalize();
    const v = new V().crossVectors(d, u);
    const N = 8;
    const ring = c =>
      Array.from({ length: N }, (_, i) => {
        const t = (i / N) * TAU;
        return c
          .clone()
          .add(u.clone().multiplyScalar(Math.cos(t) * r))
          .add(v.clone().multiplyScalar(Math.sin(t) * r));
      });
    const A = ring(a),
      B = ring(b);
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      push(A[i], A[j], B[j]);
      push(A[i], B[j], B[i]);
    }
  }
  // relations
  const psets = new Map(),
    types = new Map(),
    levels = new Map(),
    storeyOf = new Map(),
    voidHost = new Map(), // opening → the element it cuts
    fillOf = new Map(); // door / window → its opening
  const valStr = v => {
    if (v === null || v === undefined) return '';
    if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(Math.round(v * 1000) / 1000);
    if (typeof v === 'string') return v;
    if (v.e) return v.e === 'T' ? 'да' : v.e === 'F' ? 'нет' : v.e;
    if (Array.isArray(v)) return v.map(valStr).join(', ');
    return '';
  };
  for (const [id, r] of recs) {
    if (r.t === 'IFCRELDEFINESBYPROPERTIES') {
      const a = E(id).a;
      const def = R(a[5]);
      if (!def) continue;
      const out = {};
      if (def.t === 'IFCPROPERTYSET') {
        for (const p of def.a[4] || []) {
          const pe = R(p);
          if (pe && pe.t === 'IFCPROPERTYSINGLEVALUE') out[pe.a[0]] = valStr(pe.a[2]);
          else if (pe && pe.t === 'IFCPROPERTYENUMERATEDVALUE') out[pe.a[0]] = valStr(pe.a[2]);
        }
      } else if (def.t === 'IFCELEMENTQUANTITY') {
        for (const q of def.a[5] || []) {
          const qe = R(q);
          if (qe && typeof qe.a[3] === 'number') out[qe.a[0]] = valStr(qe.a[3]);
        }
      }
      const nm = def.a[2] || def.t;
      if (!Object.keys(out).length) continue;
      for (const o of a[4] || []) {
        if (!o) continue;
        if (!psets.has(o.r)) psets.set(o.r, {});
        const t = psets.get(o.r);
        if (Object.keys(t).length < 30) t[nm] = out;
      }
    } else if (r.t === 'IFCRELDEFINESBYTYPE') {
      const a = E(id).a;
      const te = R(a[5]);
      if (!te) continue;
      const nm = te.a[2] || te.t;
      for (const o of a[4] || []) if (o) types.set(o.r, nm);
    } else if (r.t === 'IFCRELCONTAINEDINSPATIALSTRUCTURE') {
      const a = E(id).a;
      const st = R(a[5]);
      if (!st) continue;
      const nm = st.a[2] || '';
      for (const o of a[4] || [])
        if (o) {
          levels.set(o.r, nm);
          storeyOf.set(o.r, a[5].r);
        }
    } else if (r.t === 'IFCRELVOIDSELEMENT') {
      const a = E(id).a;
      if (a[4] && a[5]) voidHost.set(a[5].r, a[4].r);
    } else if (r.t === 'IFCRELFILLSELEMENT') {
      const a = E(id).a;
      if (a[4] && a[5]) fillOf.set(a[5].r, a[4].r);
    }
  }
  const SKIPREP = new Set([
    'Axis',
    'FootPrint',
    'Annotation',
    'Profile',
    'Plan',
    'Clearance',
    'CoG',
    'Reference',
    'Lighting'
  ]);
  const S1 = new M4().makeScale(scale, scale, scale);
  const els = [];
  let n = 0;
  const ids = [...recs.keys()];
  const filledSet = new Set(fillOf.values());
  let k = 0;
  for (const id of ids) {
    k++;
    const r = recs.get(id);
    const isVoid = (r.t === 'IFCOPENINGELEMENT' || r.t === 'IFCOPENINGSTANDARDCASE') && voidHost.has(id);
    if ((IFC_SKIP.has(r.t) && !isVoid) || !r.raw.startsWith("('")) continue;
    if (
      /^IFC(REL|PROPERTY|QUANTITY|ELEMENTQUANTITY|OWNERHISTORY|PERSON|ORGANIZATION|APPLICATION|MATERIAL|PRESENTATION|.*TYPE$|.*STYLE)/.test(
        r.t
      )
    )
      continue;
    const a = E(id).a;
    if (a.length < 7 || !a[6] || a[6].r === undefined) continue;
    const pds = R(a[6]);
    if (!pds || pds.t !== 'IFCPRODUCTDEFINITIONSHAPE') continue;
    const M = S1.clone().multiply(lp(a[5]));
    const reps = (pds.a[2] || []).map(R).filter(Boolean);
    let use = reps.filter(rp => !SKIPREP.has(rp.a[1]) && rp.a[1] !== 'Box');
    if (!use.length) use = reps.filter(rp => rp.a[1] === 'Box');
    const buckets = new Map();
    const bucket = st => {
      const key = st ? st.c.join(',') + '|' + st.op : 'def';
      if (!buckets.has(key)) buckets.set(key, { st, arr: [] });
      const b = buckets.get(key).arr;
      return (p, q, s) => {
        b.push(p.x, p.y, p.z, q.x, q.y, q.z, s.x, s.y, s.z);
      };
    };
    for (const rp of use) for (const it of rp.a[3] || []) item(it, M, bucket, null, 0);
    const cat = ifcCat(r.t);
    const fallback = hex2rgb(
      r.t.includes('WINDOW')
        ? '#a9d6ef'
        : r.t.includes('DOOR')
          ? '#a8835a'
          : r.t.includes('SLAB') || r.t.includes('ROOF')
            ? '#b9b4ab'
            : r.t.includes('WALL')
              ? '#e8e4dc'
              : '#c8ccd2'
    );
    const meshes = [...buckets.values()]
      .filter(b => b.arr.length)
      .map(b => ({
        pos: new Float32Array(b.arr),
        color: b.st ? b.st.c : fallback,
        op: b.st ? b.st.op : r.t.includes('WINDOW') ? 0.6 : 1
      }));
    if (!meshes.length) continue;
    const op = fillOf.get(id);
    els.push({
      id,
      void: isVoid,
      host: isVoid ? voidHost.get(id) : op != null ? voidHost.get(op) : undefined,
      opening: op,
      filled: isVoid ? filledSet.has(id) : undefined,
      storey: storeyOf.get(id),
      cls: r.t,
      guid: a[0] || '',
      name: a[2] || '',
      cat,
      type: types.get(id) || '',
      level: levels.get(id) || '',
      psets: psets.get(id) || {},
      meshes
    });
    n++;
    // give the page back every ~40 ms (a fixed count of elements can be seconds of work when the elements are heavy)
    if (performance.now() - tYield > 40) {
      progress && progress(`Элементов: ${n}`, k / ids.length);
      await new Promise(res => setTimeout(res, 0));
      tYield = performance.now();
    }
  }
  // storeys with their world elevation (placement), for the levels of the project
  els.storeys = [];
  for (const [id, r] of recs)
    if (r.t === 'IFCBUILDINGSTOREY') {
      const a = E(id).a;
      const Mz = S1.clone().multiply(lp(a[5])).elements[14];
      const el = typeof a[9] === 'number' ? a[9] * scale : null;
      els.storeys.push({ id, name: a[2] || a[7] || 'Этаж', z: Number.isFinite(Mz) && (Mz || el == null) ? Mz : el });
    }
  els.storeys.sort((x, y) => x.z - y.z);
  return els;
}
