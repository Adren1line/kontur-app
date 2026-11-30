import { cadUnescape, un1251 } from './cad-doc.js';

/**
 * io/dxf-read.js
 *
 * DXF reader (R12…2018, ASCII): layers, blocks and the model-space entities in a neutral list
 * (the «xe» records io/cad-import.js expands into a CAD document — inserts and dimension blocks included).
 * Text encoding: UTF-8 from AutoCAD 2007 on, the $DWGCODEPAGE before (1251 for Russian drawings).
 */


/** Bytes of a DXF file → text, decoded by its version and code page. */
export function dxfDecode(bytes) {
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const head = String.fromCharCode(...u.subarray(0, Math.min(u.length, 20000)));
  const ver = (head.match(/\$ACADVER\s*\r?\n\s*1\s*\r?\n\s*(AC\d{4})/) || [])[1] || '';
  const cp = ((head.match(/\$DWGCODEPAGE\s*\r?\n\s*3\s*\r?\n\s*(\S+)/) || [])[1] || '').toUpperCase();
  if (ver >= 'AC1021' || (u[0] === 0xef && u[1] === 0xbb && u[2] === 0xbf)) return new TextDecoder('utf-8').decode(u);
  if (cp === 'ANSI_1251' || cp === 'DOS866' || /1251/.test(cp)) return un1251(u);
  // other code pages: Latin-1 bytes; a Cyrillic drawing without the variable is still recognised
  let hi = 0,
    cyr = 0;
  for (let i = 0; i < u.length; i += 7)
    if (u[i] >= 0xc0) {
      hi++;
      cyr++;
    } else if (u[i] >= 0x80) hi++;
  if (hi && cyr / hi > 0.6) return un1251(u);
  let s = '';
  for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192));
  return s;
}

/** Unit factor to mm from $INSUNITS. */
export const INSUNITS_MM = {
  1: 25.4,
  2: 304.8,
  4: 1,
  5: 10,
  6: 1000,
  7: 1e6,
  8: 0.0000254,
  9: 0.0254,
  10: 914.4,
  14: 100
};

/** Parses DXF text → { ver, units, layers: Map, blocks: Map(name → {base, ents}), ents: [xe] }. */
export function readDXF(text) {
  const L = text.split(/\r?\n/);
  const G = [];
  for (let i = 0; i + 1 < L.length; i += 2) {
    const c = parseInt(L[i], 10);
    if (Number.isNaN(c)) {
      i--;
      continue;
    }
    G.push([c, L[i + 1]]);
  }
  let i = 0;
  const out = { ver: '', units: 0, layers: new Map(), blocks: new Map(), ents: [], ext: null };
  const num = v => parseFloat(v) || 0;
  // split the stream into records: [type, groups]
  const recs = (stopAt = ['ENDSEC']) => {
    const R = [];
    let cur = null;
    for (; i < G.length; i++) {
      const [c, v] = G[i];
      if (c === 0) {
        const t = v.trim();
        if (cur) R.push(cur);
        if (stopAt.includes(t)) {
          cur = null;
          break;
        }
        cur = { t, g: [] };
      } else if (cur) cur.g.push([c, v]);
    }
    if (cur) R.push(cur);
    return R;
  };
  while (i < G.length) {
    const [c, v] = G[i];
    if (c === 0 && v.trim() === 'SECTION') {
      const name = (G[i + 1] && G[i + 1][1].trim()) || '';
      i += 2;
      if (name === 'HEADER') {
        for (; i < G.length && !(G[i][0] === 0 && G[i][1].trim() === 'ENDSEC'); i++) {
          const [cc, vv] = G[i];
          if (cc !== 9) continue;
          const k = vv.trim(),
            n = G[i + 1];
          if (k === '$ACADVER') out.ver = n[1].trim();
          if (k === '$INSUNITS') out.units = parseInt(n[1], 10) || 0;
        }
      } else if (name === 'TABLES') {
        for (const r of recs()) {
          if (r.t !== 'LAYER') continue;
          const get = cc => (r.g.find(x => x[0] === cc) || [])[1];
          const nm = cadUnescape((get(2) || '0').trim());
          const col = parseInt(get(62) || '7', 10);
          out.layers.set(nm, {
            name: nm,
            color: Math.abs(col) || 7,
            off: col < 0,
            lw: get(370) != null ? parseInt(get(370), 10) : -3,
            lt: (get(6) || 'Continuous').trim()
          });
        }
      } else if (name === 'BLOCKS') {
        const R = recs();
        let cur = null;
        for (let k = 0; k < R.length; k++) {
          const r = R[k];
          if (r.t === 'BLOCK') {
            const get = cc => (r.g.find(x => x[0] === cc) || [])[1];
            cur = {
              name: cadUnescape((get(2) || '').trim()),
              base: [num(get(10)), num(get(20)), num(get(30))],
              recs: []
            };
            out.blocks.set(cur.name.toUpperCase(), cur);
          } else if (r.t === 'ENDBLK') cur = null;
          else if (cur) cur.recs.push(r);
        }
        for (const b of out.blocks.values()) {
          b.ents = dxfEnts(b.recs);
          delete b.recs;
        }
      } else if (name === 'ENTITIES') out.ents = dxfEnts(recs());
      else for (; i < G.length; i++) if (G[i][0] === 0 && G[i][1].trim() === 'ENDSEC') break;
    }
    i++;
  }
  return out;
}

/** Records of one section → xe entities (POLYLINE/VERTEX/SEQEND and INSERT/ATTRIB sequences joined). */
function dxfEnts(R) {
  const out = [];
  for (let k = 0; k < R.length; k++) {
    const r = R[k];
    const g = r.g;
    const all = c => g.filter(x => x[0] === c).map(x => x[1]);
    const get = c => {
      const x = g.find(q => q[0] === c);
      return x ? x[1] : null;
    };
    const n = (c, d = 0) => {
      const v = get(c);
      return v == null ? d : parseFloat(v) || 0;
    };
    const P = (cx, z = true) => [n(cx), n(cx + 10), z ? n(cx + 20) : 0];
    const base = {
      layer: cadUnescape((get(8) || '0').trim()),
      color: get(62) != null ? parseInt(get(62), 10) : 256,
      lw: get(370) != null ? parseInt(get(370), 10) : -1,
      ext: [n(210, 0), n(220, 0), n(230, 1)],
      paper: get(67) === '1' || (get(67) || '').trim() === '1'
    };
    if (base.paper) continue;
    const T = s => cadUnescape(s || '');
    switch (r.t) {
      case 'LINE':
        out.push({ ...base, t: 'LINE', a: P(10), b: P(11) });
        break;
      case 'CIRCLE':
        out.push({ ...base, t: 'CIRCLE', c: P(10), r: n(40) });
        break;
      case 'ARC':
        out.push({ ...base, t: 'ARC', c: P(10), r: n(40), a0: n(50), a1: n(51) });
        break;
      case 'ELLIPSE':
        out.push({ ...base, t: 'ELLIPSE', c: P(10), ax: P(11), ratio: n(40, 1), t0: n(41), t1: n(42, Math.PI * 2) });
        break;
      case 'POINT':
        out.push({ ...base, t: 'POINT', p: P(10) });
        break;
      case 'SOLID':
      case 'TRACE':
        out.push({ ...base, t: 'SOLID', v: [P(10), P(11), P(12), P(13)] });
        break;
      case '3DFACE':
        out.push({ ...base, t: '3DFACE', v: [P(10), P(11), P(12), P(13)] });
        break;
      case 'LWPOLYLINE': {
        const pts = [],
          bul = [];
        for (const [c, v] of g) {
          if (c === 10) {
            pts.push([+v, 0]);
            bul.push(0);
          } else if (c === 20 && pts.length) pts[pts.length - 1][1] = +v;
          else if (c === 42 && pts.length) bul[bul.length - 1] = +v;
        }
        out.push({ ...base, t: 'PLINE', pts, bul, closed: !!(n(70) & 1), elev: n(38) });
        break;
      }
      case 'POLYLINE': {
        const fl = n(70);
        const vs = [];
        let j = k + 1;
        for (; j < R.length && R[j].t === 'VERTEX'; j++) {
          const vg = R[j].g;
          const vget = c => {
            const x = vg.find(q => q[0] === c);
            return x ? +x[1] || 0 : 0;
          };
          const vf = vget(70);
          if (vf & 16) continue; // spline frame control point
          if (fl & 64 && vf & 128 && !(vf & 64)) continue; // polyface face records
          vs.push({ p: [vget(10), vget(20), vget(30)], b: vget(42) });
        }
        if (j < R.length && R[j].t === 'SEQEND') j++;
        k = j - 1;
        if (fl & 16 || fl & 64) {
          // meshes: their vertices as points of a polyline are meaningless — draw the edges between successive vertices
          for (let q = 0; q + 1 < vs.length; q++) out.push({ ...base, t: 'LINE', a: vs[q].p, b: vs[q + 1].p });
        } else
          out.push({
            ...base,
            t: 'PLINE',
            pts: vs.map(v => v.p),
            bul: fl & 8 ? null : vs.map(v => v.b),
            closed: !!(fl & 1),
            elev: n(30)
          });
        break;
      }
      case 'SPLINE': {
        const ctrl = [],
          fit = [];
        for (const [c, v] of g) {
          if (c === 10) ctrl.push([+v, 0, 0]);
          else if (c === 20 && ctrl.length) ctrl[ctrl.length - 1][1] = +v;
          else if (c === 11) fit.push([+v, 0, 0]);
          else if (c === 21 && fit.length) fit[fit.length - 1][1] = +v;
        }
        out.push({
          ...base,
          t: 'SPLINE',
          deg: n(71, 3),
          knots: all(40).map(Number),
          w: all(41).map(Number),
          ctrl,
          fit,
          closed: !!(n(70) & 1)
        });
        break;
      }
      case 'TEXT':
      case 'ATTRIB': {
        if (r.t === 'ATTRIB' && n(70) & 1) break; // invisible attribute
        const v73 = g.filter(x => x[0] === 73);
        out.push({
          ...base,
          t: 'TEXT',
          p: P(10),
          p2: get(11) != null ? P(11) : null,
          h: n(40, 2.5),
          s: T(get(1)),
          rot: n(50),
          wf: n(41, 1) || 1,
          ha: n(72),
          va: r.t === 'ATTRIB' ? n(74) : v73.length ? +v73[v73.length - 1][1] || 0 : 0
        });
        break;
      }
      case 'MTEXT': {
        const s = all(3).join('') + (get(1) || '');
        const dx = get(11) != null ? [n(11), n(21)] : null;
        out.push({
          ...base,
          t: 'MTEXT',
          p: P(10),
          h: n(40, 2.5),
          s,
          rot: dx ? (Math.atan2(dx[1], dx[0]) * 180) / Math.PI : n(50),
          att: n(71, 1) || 1,
          rw: n(41)
        });
        break;
      }
      case 'INSERT': {
        const ins = {
          ...base,
          t: 'INSERT',
          name: cadUnescape((get(2) || '').trim()),
          p: P(10),
          sx: n(41, 1) || 1,
          sy: n(42, 1) || 1,
          rot: n(50),
          cols: Math.max(1, n(70, 1)),
          rows: Math.max(1, n(71, 1)),
          dc: n(44),
          dr: n(45),
          attribs: []
        };
        if (get(66) === '1' || (get(66) || '').trim() === '1') {
          let j = k + 1;
          const sub = [];
          for (; j < R.length && R[j].t === 'ATTRIB'; j++) sub.push(R[j]);
          if (j < R.length && R[j].t === 'SEQEND') j++;
          k = j - 1;
          ins.attribs = dxfEnts(sub);
        }
        out.push(ins);
        break;
      }
      case 'DIMENSION':
        out.push({ ...base, t: 'BLOCKREF', name: cadUnescape((get(2) || '').trim()) });
        break;
      case 'LEADER': {
        const pts = [];
        for (const [c, v] of g) {
          if (c === 10) pts.push([+v, 0, 0]);
          else if (c === 20 && pts.length) pts[pts.length - 1][1] = +v;
        }
        out.push({ ...base, t: 'PLINE', pts, bul: null, closed: false });
        break;
      }
      case 'HATCH':
        out.push({ ...base, ...dxfHatch(g) });
        break;
    }
  }
  return out;
}
/** HATCH groups → { t:'HATCH', solid, loops }. */
function dxfHatch(g) {
  let p = 0;
  const at = c => {
    for (; p < g.length; p++) if (g[p][0] === c) return +g[p++][1];
    return 0;
  };
  const nx = () => (p < g.length ? +g[p++][1] : 0);
  const solid = +((g.find(x => x[0] === 70) || [0, 0])[1] || 0) === 1;
  const loops = [];
  const np = at(91);
  for (let k = 0; k < np && p < g.length; k++) {
    const fl = at(92);
    const L = [];
    if (fl & 2) {
      const hb = at(72);
      at(73);
      const n = at(93);
      const pts = [],
        bul = [];
      for (let q = 0; q < n; q++) {
        pts.push([at(10), nx()]);
        bul.push(hb ? at(42) : 0);
      }
      for (let q = 0; q < n; q++) {
        L.push(pts[q]);
        if (bul[q]) arcFromBulge(pts[q], pts[(q + 1) % n], bul[q], L);
      }
    } else {
      const ne = at(93);
      for (let q = 0; q < ne; q++) {
        const et = at(72);
        if (et === 1) {
          const a = [at(10), nx()],
            b = [at(11), nx()];
          if (!L.length) L.push(a);
          L.push(b);
        } else if (et === 2) {
          const c = [at(10), nx()],
            r = at(40),
            s = at(50),
            e = at(51),
            ccw = at(73);
          let sw = e - s;
          if (sw <= 0) sw += 360;
          const N = Math.max(4, Math.ceil(sw / 10));
          for (let i = 0; i <= N; i++) {
            const t = (((s + (sw * i) / N) * Math.PI) / 180) * (ccw ? 1 : -1);
            L.push([c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)]);
          }
        } else if (et === 3) {
          const c = [at(10), nx()],
            m = [at(11), nx()],
            ratio = at(40),
            s = (at(50) * Math.PI) / 180,
            e = (at(51) * Math.PI) / 180;
          at(73);
          const ml = Math.hypot(m[0], m[1]) || 1;
          let sw = e - s;
          if (sw <= 0) sw += Math.PI * 2;
          for (let i = 0; i <= 24; i++) {
            const t = s + (sw * i) / 24;
            const a = ml * Math.cos(t),
              b = ml * ratio * Math.sin(t);
            L.push([c[0] + (a * m[0] - b * m[1]) / ml, c[1] + (a * m[1] + b * m[0]) / ml]);
          }
        } else if (et === 4) {
          at(94);
          const rat = at(73);
          at(74);
          const nk = at(95),
            nc = at(96);
          for (let i = 0; i < nk; i++) at(40);
          for (let i = 0; i < nc; i++) {
            L.push([at(10), nx()]);
            if (rat) at(42);
          }
        }
      }
    }
    if (L.length > 2) loops.push(L);
  }
  return { t: 'HATCH', solid, loops };
}
/** Points of a bulge arc between a and b (end excluded), appended to out. */
export function arcFromBulge(a, b, bu, out, step = Math.PI / 24) {
  const th = 4 * Math.atan(bu),
    ch = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (ch < 1e-9 || Math.abs(bu) < 1e-9) return out;
  const r = ch / (2 * Math.sin(th / 2));
  const mx = (a[0] + b[0]) / 2,
    my = (a[1] + b[1]) / 2,
    ux = (b[0] - a[0]) / ch,
    uy = (b[1] - a[1]) / ch;
  const d = r * Math.cos(th / 2);
  const cx = mx - uy * d,
    cy = my + ux * d;
  const a0 = Math.atan2(a[1] - cy, a[0] - cx),
    N = Math.max(2, Math.ceil(Math.abs(th) / step)),
    R = Math.abs(r);
  for (let k = 1; k < N; k++) {
    const t = a0 + (th * k) / N;
    out.push([cx + R * Math.cos(t), cy + R * Math.sin(t)]);
  }
  return out;
}

