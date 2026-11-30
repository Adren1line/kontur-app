import { D2R, TAU } from '../../core/env.js';
import { P, add, ang, dist, mid, mul, nrm, polar, polyArea, sub, sweepOf } from '../../core/geom.js';

/**
 * io/dxf.js
 *
 * DXF import (profiles and drawings).
 */



/* DXF import */
export function parseDXF(text) {
  const L = text.split(/\r?\n/);
  const pr = [];
  for (let i = 0; i + 1 < L.length; i += 2) pr.push([parseInt(L[i].trim(), 10), L[i + 1].trim()]);
  let unit = 1;
  for (let i = 0; i < pr.length - 1; i++)
    if (pr[i][0] === 9 && pr[i][1] === '$INSUNITS') {
      const v = +pr[i + 1][1];
      unit = { 1: 25.4, 2: 304.8, 4: 1, 5: 10, 6: 1000, 14: 100 }[v] || 1;
    }
  let i = 0;
  for (; i < pr.length; i++) if (pr[i][0] === 2 && pr[i][1] === 'ENTITIES') break;
  if (i >= pr.length) i = 0;
  const ents = [];
  let cur = null;
  for (; i < pr.length; i++) {
    const [c, v] = pr[i];
    if (c === 0) {
      if (cur) ents.push(cur);
      if (v === 'ENDSEC' || v === 'EOF') {
        cur = null;
        break;
      }
      cur = { t: v, g: [] };
      continue;
    }
    if (cur) cur.g.push([c, v]);
  }
  if (cur) ents.push(cur);
  const num = (e, c) => {
    const g = e.g.find(x => x[0] === c);
    return g ? parseFloat(g[1]) : 0;
  };
  const str = (e, c) => {
    const g = e.g.find(x => x[0] === c);
    return g ? g[1] : '';
  };
  const bul = (a, b, bu) => {
    const th = 4 * Math.atan(bu),
      ch = dist(a, b);
    if (ch < 1e-9 || Math.abs(bu) < 1e-9) return [];
    const r = ch / (2 * Math.sin(th / 2)),
      m = mid(a, b),
      un = nrm(sub(b, a)),
      nn = P(-un.y, un.x),
      c = add(m, mul(nn, r * Math.cos(th / 2))),
      a0 = ang(sub(a, c)),
      N = Math.max(2, Math.ceil(Math.abs(th) / (Math.PI / 16)));
    const out = [];
    for (let k = 1; k < N; k++) out.push(polar(c, a0 + (th * k) / N, Math.abs(r)));
    return out;
  };
  const loops = [],
    segs = [],
    points = [],
    texts = [],
    raw = [],
    centers = [];
  const poly = (vs, closed) => {
    const out = [];
    for (let k = 0; k < vs.length; k++) {
      const a = vs[k],
        b = vs[(k + 1) % vs.length];
      out.push(P(a.x, a.y));
      if (k < vs.length - 1 || closed) out.push(...bul(a, b, a.b || 0));
    }
    return out;
  };
  for (let k = 0; k < ents.length; k++) {
    const e = ents[k];
    const lay = str(e, 8);
    if (e.t === 'LWPOLYLINE') {
      const vs = [];
      for (const [c, v] of e.g) {
        if (c === 10) vs.push({ x: +v, y: 0, b: 0 });
        else if (c === 20 && vs.length) vs[vs.length - 1].y = +v;
        else if (c === 42 && vs.length) vs[vs.length - 1].b = +v;
      }
      const closed = (num(e, 70) & 1) === 1;
      const pts = poly(vs, closed);
      raw.push({ pts: closed ? pts.concat([pts[0]]) : pts, arc: false, vs: vs.map(v => P(v.x, v.y)) });
      if (closed || dist(pts[0], pts[pts.length - 1]) < 1e-6) loops.push(pts);
      else segs.push(pts);
    } else if (e.t === 'POLYLINE') {
      const vs = [];
      let j = k + 1;
      for (; j < ents.length && ents[j].t === 'VERTEX'; j++)
        vs.push({ x: num(ents[j], 10), y: num(ents[j], 20), b: num(ents[j], 42) });
      k = j;
      const closed = (num(e, 70) & 1) === 1;
      const pts = poly(vs, closed);
      if (pts.length > 1)
        raw.push({ pts: closed ? pts.concat([pts[0]]) : pts, arc: false, vs: vs.map(v => P(v.x, v.y)) });
      if (pts.length > 1) {
        if (closed) loops.push(pts);
        else segs.push(pts);
      }
    } else if (e.t === 'LINE') {
      const l = [P(num(e, 10), num(e, 20)), P(num(e, 11), num(e, 21))];
      segs.push(l);
      raw.push({ pts: l, arc: false });
    } else if (e.t === 'ARC') {
      const c = P(num(e, 10), num(e, 20)),
        r = num(e, 40);
      let a0 = num(e, 50) * D2R,
        a1 = num(e, 51) * D2R;
      const sw = sweepOf(a0, a1);
      const N = Math.max(2, Math.ceil(sw / (Math.PI / 16)));
      const ap = Array.from({ length: N + 1 }, (_, q) => polar(c, a0 + (sw * q) / N, r));
      segs.push(ap);
      raw.push({ pts: ap, arc: true });
      centers.push(c);
    } else if (e.t === 'CIRCLE') {
      const c = P(num(e, 10), num(e, 20)),
        r = num(e, 40);
      const cp = Array.from({ length: 32 }, (_, q) => polar(c, (q / 32) * TAU, r));
      loops.push(cp);
      raw.push({ pts: cp.concat([cp[0]]), arc: true, circ: true });
      centers.push(c);
    } else if (e.t === 'POINT') points.push({ p: P(num(e, 10), num(e, 20)), layer: lay });
    else if (e.t === 'TEXT' || e.t === 'MTEXT') {
      let s = str(e, 1)
        .replace(/\\[A-Za-z][^;]*;/g, '')
        .replace(/[{}]/g, '')
        .trim();
      texts.push({ p: P(num(e, 10), num(e, 20)), s, layer: lay });
    }
  }
  // chain open segments
  const tol = 0.05;
  const pool = segs.map(s => s.slice());
  while (pool.length) {
    let ch = pool.shift();
    let grown = true;
    while (grown) {
      grown = false;
      for (let q = 0; q < pool.length; q++) {
        const s = pool[q];
        const a = ch[0],
          b = ch[ch.length - 1];
        if (dist(b, s[0]) < tol) {
          ch = ch.concat(s.slice(1));
        } else if (dist(b, s[s.length - 1]) < tol) {
          ch = ch.concat(s.slice(0, -1).reverse());
        } else if (dist(a, s[s.length - 1]) < tol) {
          ch = s.concat(ch.slice(1));
        } else if (dist(a, s[0]) < tol) {
          ch = s.slice().reverse().concat(ch.slice(1));
        } else continue;
        pool.splice(q, 1);
        grown = true;
        break;
      }
    }
    if (ch.length > 3 && dist(ch[0], ch[ch.length - 1]) < tol) loops.push(ch.slice(0, -1));
  }
  if (!loops.length) throw new Error('В DXF нет замкнутого контура (полилиния или цепочка отрезков и дуг)');
  loops.sort((a, b) => Math.abs(polyArea(b)) - Math.abs(polyArea(a)));
  const outer = loops[0];
  const sc = unit;
  const pts = outer.map(p => [Math.round(p.x * sc * 100) / 100, Math.round(p.y * sc * 100) / 100]);
  const named = {};
  const codeOf = s => {
    s = s.toUpperCase();
    const m = {
      B: /^(B|БАЗА|BASE)$/,
      L: /^(L|ПРИТВОР|LEAF)$/,
      E: /^(E|ДОБОР|EXT)$/,
      C: /^(C|НАЛИЧНИК|CASING)$/,
      F: /^(F|КОРОБКА|FRAME)$/,
      W: /^(W|СТЕНА|WALL)$/
    };
    for (const [k, re] of Object.entries(m)) if (re.test(s)) return k;
    const lm = s.match(/ANCHOR[_\- ]?([BLECFW])$/) || s.match(/^Т[_\- ]?([BLECFW])$/);
    return lm ? lm[1] : null;
  };
  for (const t of texts) {
    const k = codeOf(t.s);
    if (!k) continue;
    let best = t.p,
      bd = 30 / sc;
    for (const p of points) {
      const d = dist(p.p, t.p);
      if (d < bd) {
        bd = d;
        best = p.p;
      }
    }
    named[k] = [Math.round(best.x * sc * 100) / 100, Math.round(best.y * sc * 100) / 100];
  }
  for (const p of points) {
    const k = codeOf(p.layer || '');
    if (k && !named[k]) named[k] = [Math.round(p.p.x * sc * 100) / 100, Math.round(p.p.y * sc * 100) / 100];
  }
  return {
    pts,
    an: named,
    points: points.map(p => [Math.round(p.p.x * sc * 100) / 100, Math.round(p.p.y * sc * 100) / 100]),
    loops: loops.length,
    unit: sc,
    // every line of the drawing as it is (polylines, lines, arcs), for display and snaps: {p:[[x,y]…], arc?, v?: true vertices}
    lines: raw.map(r => {
      const R2 = q => [Math.round(q.x * sc * 100) / 100, Math.round(q.y * sc * 100) / 100];
      const o = { p: r.pts.map(R2) };
      if (r.arc) o.arc = 1;
      if (r.vs) o.v = r.vs.map(R2);
      return o;
    }),
    centers: centers.map(c => [Math.round(c.x * sc * 100) / 100, Math.round(c.y * sc * 100) / 100])
  };
}

