/**
 * blocks/plumbing/pipe-network
 *
 * Pipe network: hydraulics (DIN 1988-300), clamps, sewer checks, tees.
 */
import { S, documentState, visible } from '../../core/document.js';
import { dist, fmt, segPt } from '../../core/geom.js';
import { changed } from '../../core/history.js';
import { xInit } from '../../core/model-api.js';
import { FIXK } from './fixtures.js';
import { clampCovered, pipeModuleClips } from './pipe-bundles.js';
import { PD, PSYS, V3m, pipeEnds, pipeModules, pipeZ, pkind, portAt } from './pipes.js';
import { sfitChecks, sfitClampStep, sfitSer } from './sewer-fit.js';

/* ---- pipes: network, simplified hydraulics (DIN 1988-300), sewer checks, clamps, tees, realistic look ---- */
// inner diameters, мм — typical for the wall class of each material (verify with the manufacturer)
const PIPE_DI = {
  'PPR PN20 армированный': { 16: 10.6, 20: 13.2, 25: 16.6, 32: 21.2, 40: 26.6 },
  'PPR PN25 со стекловолокном': { 16: 10.6, 20: 13.2, 25: 16.6, 32: 21.2, 40: 26.6 },
  'PE-Xc (PEX) сшитый полиэтилен': { 16: 11.6, 20: 14.4, 25: 18, 32: 23.2, 40: 29 },
  'Металлопластик PE-Al-PE': { 16: 12, 20: 16, 25: 20, 32: 26, 40: 33 },
  'Нержавеющая гофра': { 16: 13, 20: 16, 25: 21, 32: 27, 40: 34 },
  Медь: { 16: 13, 20: 18, 25: 23, 32: 30 }
};
// design flow per draw-off point, л/с (DIN 1988-300, табл. 2 — типовые значения)
const FLOWV = {
  sink: 0.07,
  ksink: 0.07,
  mixer: 0.07,
  hyg: 0.07,
  shower: 0.15,
  shsys: 0.15,
  mixhid: 0.15,
  bath: 0.15,
  wcinst: 0.13,
  wcfloor: 0.13,
  washer: 0.15,
  boiler: 0.15
};
export const VMAX = 2.0;
function peakQ(sum, mx) {
  if (sum <= 0) return 0;
  return Math.max(mx, Math.min(sum, 1.48 * Math.pow(sum, 0.19) - 0.94));
}
// clamp spacing, мм — typical values; hot water / heating ×0.6 for PPR
const CLAMP = {
  'PPR PN20 армированный': { 16: 500, 20: 600, 25: 750, 32: 900, 40: 1000 },
  'PPR PN25 со стекловолокном': { 16: 550, 20: 650, 25: 800, 32: 950, 40: 1050 },
  'PE-Xc (PEX) сшитый полиэтилен': { 16: 500, 20: 600, 25: 750, 32: 900, 40: 1000 },
  'Металлопластик PE-Al-PE': { 16: 500, 20: 600, 25: 750, 32: 900, 40: 1000 },
  'Нержавеющая гофра': { 16: 600, 20: 700, 25: 800, 32: 900, 40: 1000 },
  Медь: { 16: 1200, 20: 1300, 25: 1500, 32: 1600 }
};
export function clampStep(e, vertical) {
  const k = pkind(e);
  // POLO-KAL NG: the spacing of the manual of the manufacturer by DN (p. 47)
  if (k === 'sewer') return sfitClampStep(e, vertical) || (vertical ? 2000 : Math.min(1100, 10 * e.d));
  const t = (CLAMP[e.mat] || {})[e.d] || 800;
  const hot = e.sys !== 'hvs' && /PPR/.test(e.mat);
  return Math.round(t * (hot ? 0.6 : 1) * (vertical ? 1.3 : 1));
}
/**
 * Positions of the clamps along a run whose pieces have the sockets of the library (POLO-KAL NG): the clamps stand on the pipe, not on a socket — the ends of the run and the sockets
 * of the joints are passed by (a clamp is moved to the edge of the socket) and the step is shortened by the width of a socket, so the spacing stays within the step of the manual.
 * Null where the pieces have no sockets (the other series).
 */
export function sockClampTs(r, s) {
  if (!r.pieces.some(p => p.ext)) return null;
  const ext = r.pieces.find(p => p.ext).ext + 24;
  const lo = 40,
    hi = r.L - 40;
  const n = Math.max(1, Math.ceil((hi - lo) / Math.max(s - ext, s * 0.5)));
  const out = [];
  for (let i = 0; i <= n; i++) {
    let t = lo + ((hi - lo) * i) / n;
    for (const p of r.pieces) {
      if (p.nosock || !p.ext || t <= p.at - 12 || t >= p.at + p.ext + 12) continue;
      t =
        p.at - 12 <= 0
          ? p.at + p.ext + 12
          : p.at + p.ext + 12 >= r.L
            ? p.at - 12
            : t - p.at < p.ext / 2
              ? p.at - 12
              : p.at + p.ext + 12;
    }
    out.push(Math.min(r.L - 20, Math.max(20, t)));
  }
  return out;
}
export function pipeClamps(e) {
  if ((e.z || 0) < 150 && pkind(e) !== 'sewer') return [];
  const M = pipeModules(e),
    out = [];
  for (const r of M.runs) {
    if (r.L < 80) continue;
    const s = clampStep(e, r.vertical);
    const ts = sockClampTs(r, s);
    if (ts) {
      for (const t of ts) out.push(V3m(r.a3, r.u3, t));
      continue;
    }
    const n = Math.max(1, Math.ceil(r.L / s));
    for (let i = 0; i <= n; i++) {
      const t = Math.min(r.L - 40, Math.max(40, (i * r.L) / n));
      out.push(V3m(r.a3, r.u3, t));
    }
  }
  // stretches held by modular clips (pipes side by side) have no single clips
  const { cover } = pipeModuleClips(e);
  return cover.length ? out.filter(c => !clampCovered(cover, c)) : out;
}
const PCOL = {
  'PPR PN20 армированный': '#eceeed',
  'PPR PN25 со стекловолокном': '#e3e8e2',
  'PE-Xc (PEX) сшитый полиэтилен': '#e9e3d6',
  'Металлопластик PE-Al-PE': '#f1f2f3',
  'Нержавеющая гофра': '#b9bfc6',
  Медь: '#c47a45',
  'ПП серый (внутренняя)': '#9ca2a8',
  'ПП малошумный': '#e4e6e8',
  ПВХ: '#8f969c'
};
export const insTh = e => (e.ins === true ? 9 : Math.max(0, +e.ins || 0));
export const pipeReal = () => !!(S.x && S.x.pipeLook === 'real');
export function pipeCol(e, sy) {
  return pipeReal() ? PCOL[e.mat] || sy.col : sy.col;
}
/* network: pipes, fixture ports, manifolds as pass-through blocks */
let PN_ = null,
  PN_V = -1;
function pipeNet() {
  if (PN_ && PN_V === documentState.docVer) return PN_;
  const pipes = S.ents.filter(e => e.type === 'pipe' && visible(e) && e.pts && e.pts.length > 1);
  const adj = new Map(),
    info = new Map();
  const A = (a, b) => {
    if (!adj.has(a)) adj.set(a, new Set());
    if (!adj.has(b)) adj.set(b, new Set());
    adj.get(a).add(b);
    adj.get(b).add(a);
  };
  const tees = [];
  for (const e of pipes) {
    const g = (PSYS[e.sys] || {}).g,
      id = 'p' + e.id;
    if (!adj.has(id)) adj.set(id, new Set());
    for (const en of pipeEnds(e)) {
      const q = portAt(en.p, 30, g);
      if (q && q.fix) {
        const f = q.fix,
          K = FIXK[f.kind];
        const fid = `f${f.id}:${f.kind === 'manifold' ? g : q.s}`;
        A(id, fid);
        if (!info.has(fid))
          info.set(fid, {
            fix: f,
            kind: f.kind,
            sys: q.s,
            src: !!(K && K.src) || ((f.kind === 'boiler' || f.kind === 'wheater') && q.s === 'gvs'),
            mf: f.kind === 'manifold',
            V: (f.kind === 'boiler' || f.kind === 'wheater') && q.s === 'gvs' ? 0 : FLOWV[f.kind] || 0,
            ports: []
          });
        info.get(fid).ports.push({ pipe: e.id, in: /^ввод/.test(q.n || '') });
        continue;
      }
      for (const o of pipes) {
        if (o === e || (PSYS[o.sys] || {}).g !== g) continue;
        let hit = false;
        for (const en2 of pipeEnds(o))
          if (dist(en2.p, en.p) < 20) {
            A(id, 'p' + o.id);
            hit = true;
          }
        if (!hit)
          for (let i = 0; i < o.pts.length - 1; i++) {
            const s = segPt(o.pts[i], o.pts[i + 1], en.p);
            if (dist(s, en.p) < 20 && dist(s, o.pts[i]) > 20 && dist(s, o.pts[i + 1]) > 20) {
              A(id, 'p' + o.id);
              tees.push({ branch: e.id, host: o.id, i, p: s });
              break;
            }
          }
      }
    }
  }
  // a manifold with nothing on its inlet is the source for its outlets
  for (const [k, v] of info) if (v.mf && !v.ports.some(p => p.in)) v.src = true;
  PN_ = { pipes, adj, info, tees };
  PN_V = documentState.docVer;
  return PN_;
}
function pnSide(net, start, skip) {
  const seen = new Set([skip, start]),
    st = [start];
  let src = false;
  const cons = new Map();
  while (st.length) {
    const n = st.pop();
    const I = net.info.get(n);
    if (I) {
      if (I.src) {
        src = true;
        continue;
      }
      if (!I.mf) {
        if (I.V > 0) cons.set(n, I);
        continue;
      }
    }
    for (const m of net.adj.get(n) || [])
      if (!seen.has(m)) {
        seen.add(m);
        st.push(m);
      }
  }
  return { src, cons };
}
export function pipeHyd(e) {
  const k = pkind(e);
  if (k !== 'water') return null;
  const net = pipeNet();
  const id = 'p' + e.id;
  const nb = [...(net.adj.get(id) || [])];
  // each neighbour leads to a side; group them by which end of the pipe they touch is unnecessary — any side with a source is upstream
  let up = false,
    cons = new Map();
  for (const n of nb) {
    const r = pnSide(net, n, id);
    if (r.src) {
      up = true;
      continue;
    }
    for (const [a, b] of r.cons) cons.set(a, b);
  }
  const Vs = [...cons.values()].map(c => c.V);
  const sum = Vs.reduce((a, b) => a + b, 0),
    mx = Math.max(0, ...Vs);
  const Q = peakQ(sum, mx);
  const di = (PIPE_DI[e.mat] || {})[e.d] || e.d * 0.7;
  const v = Q ? (1273 * Q) / (di * di) : 0;
  let need = null;
  if (v > VMAX)
    for (const d of PD.water) {
      const dd = (PIPE_DI[e.mat] || {})[d] || d * 0.7;
      if ((1273 * Q) / (dd * dd) <= VMAX) {
        need = d;
        break;
      }
    }
  return { src: up, n: cons.size, sum, Q, di, v, need };
}
const isRiserF = f => !!f && (/^riser/.test(f.kind) || !!(FIXK[f.kind] || {}).src);
export function sewerChecks(e) {
  if (pkind(e) !== 'sewer') return [];
  const out = [],
    zs = pipeZ(e);
  const Q = pipeEnds(e).map(en => portAt(en.p, 30, 'k'));
  const both = Q[0] && Q[1] && Q[0].fix && Q[1].fix && !isRiserF(Q[0].fix) && !isRiserF(Q[1].fix);
  for (const en of pipeEnds(e)) {
    const q = Q[en.i === 0 ? 0 : 1];
    // the pipe and the sewer riser of different series: the parts of the two do not fit one another (the riser is built of the models of its own series)
    if (q && q.fix && q.fix.kind === 'riserK' && (sfitSer(e) === 'polokal') !== ((q.fix.cfg || {}).sser === 'polokal'))
      out.push({
        lvl: 'warn',
        msg: `Серии стояка и отвода различаются: труба ${sfitSer(e) === 'polokal' ? 'POLO-KAL NG' : 'ПП'}, стояк ${(q.fix.cfg || {}).sser === 'polokal' ? 'POLO-KAL NG' : 'ПП'} — задайте одну серию.`,
        p: en.p
      });
    if (!q || !q.fix || isRiserF(q.fix)) continue;
    if (q.d > e.d)
      out.push({
        lvl: 'bad',
        msg: `Труба Ø${e.d} меньше выпуска прибора Ø${q.d} — сужение по ходу стока недопустимо.`,
        p: en.p
      });
    const zo = zs[en.i === 0 ? zs.length - 1 : 0];
    if (!both && zs[en.i] < zo - 2)
      out.push({
        lvl: 'bad',
        msg: `Контруклон: у прибора отметка ${fmt(zs[en.i])} ниже другого конца ${fmt(zo)}. Сток должен идти от прибора к стояку.`,
        p: en.p
      });
  }
  for (const v of pipeModules(e).verts)
    if (v.bad)
      out.push({
        lvl: 'warn',
        msg: `Нет отвода на ${Math.round(v.deg)}° — ближайший набор ${v.els.map(x => String(x).replace('.', ',')).join('+')}° (стандартные: 15, 30, 45, 67,5, 87,5°).`,
        p: v.p
      });
  out.push(...sfitChecks(e));
  for (const v of pipeModules(e).verts)
    if (v.f90)
      out.push({
        lvl: 'warn',
        msg: `Поворот 90° одним отводом 87,5° — для двух отводов по 45° со вставкой не хватает длины участков (нужно ≈${Math.round(2 * v.occ + 60)} мм). Где можно, отведите угол двумя по 45°.`,
        p: v.p
      });
  return out;
}
export function pipeTeesOf(e) {
  const net = pipeNet();
  return net.tees.filter(t => t.host === e.id);
}

/** Wires this module to the page (DOM events, initial UI state). Called once by app/boot.js. */
export function initPipeNetwork() {
  try {
    document.addEventListener('click', ev => {
      const b = ev.target && ev.target.closest && ev.target.closest('[data-pipelook]');
      if (b) {
        xInit();
        S.x.pipeLook = S.x.pipeLook === 'real' ? 'sys' : 'real';
        changed();
      }
    });
  } catch (e) {}
}
