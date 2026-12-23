/**
 * blocks/plumbing/pipe-network
 *
 * Pipe network: hydraulics (DIN 1988-300), clamps, sewer checks, tees.
 */
import { S, documentState, visible } from '../../core/document.js';
import { dist, fmt, segPt } from '../../core/geom.js';
import { changed } from '../../core/history.js';
import { xInit } from '../../core/model-api.js';
import {
  clampCfg,
  clampMode,
  clampRingGap,
  clampSurface,
  clampToggle,
  clampTop,
  clampsOn,
  sewClampGap
} from './clamp-fix.js';
import { FIXK } from './fixtures.js';
import { clampCovered, pipeModuleClips } from './pipe-bundles.js';
import { holderClear } from './pipe-holders.js';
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
/** The diameter for a pipe of the material mat with the flows of its outlets (l/s): the least of `ds` not under dmin whose speed at the peak flow is within the limit of the program (VMAX) — the rule of pipeHyd. */
export function waterDn(mat, flows, dmin, ds) {
  const Q = peakQ(
    flows.reduce((a, b) => a + b, 0),
    Math.max(0, ...flows)
  );
  const list = ds.filter(d => d >= dmin);
  return (
    list.find(d => (1273 * Q) / ((PIPE_DI[mat] || {})[d] || d * 0.7) ** 2 <= VMAX) || list[list.length - 1] || dmin
  );
}
/** What the outlet of a wall is for (its field cfg.use) → the appliance whose flow it has. */
const FLOW_USE = { basin: 'sink', sink: 'ksink', washer: 'washer', wc: 'wcinst', bidet: 'hyg' };
/** The flow of an outlet of the element e, l/s (FLOWV); what the program has no flow for (a free end of an assembly) counts as the largest one of a fixture. */
export const waterFlow = e => {
  const v = e && FLOWV[e.kind === 'wout' ? FLOW_USE[(e.cfg || {}).use] : e.kind];
  return v != null ? v : e && e.kind === 'manifold' ? 0 : 0.15;
};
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
/** The points of the clamps along the runs of the pipe e (before the choice of the surface): [{ p, u, vertical }]. */
function rawClamps(e) {
  if ((e.z || 0) < 150 && pkind(e) !== 'sewer') return [];
  const M = pipeModules(e),
    out = [];
  for (const r of M.runs) {
    if (r.L < 80) continue;
    const s = clampStep(e, r.vertical);
    const ts = sockClampTs(r, s);
    if (ts) {
      for (const t of ts) out.push({ p: V3m(r.a3, r.u3, t), u: r.u3, vertical: !!r.vertical });
      continue;
    }
    const n = Math.max(1, Math.ceil(r.L / s));
    // a clamp of a level run of a supply / heating pipe keeps clear of the fittings (turns, tees, joints, crossovers: holderKeepOut):
    // it moves along the run to the nearest clear place or is left out
    const free = !r.vertical && pkind(e) !== 'sewer';
    const ok = t => holderClear(e, r.a3[0] + r.u3[0] * t, r.a3[1] + r.u3[1] * t);
    const used = [];
    for (let i = 0; i <= n; i++) {
      let t = Math.min(r.L - 40, Math.max(40, (i * r.L) / n));
      if (free && !ok(t)) {
        let f = null;
        search: for (let d = 20; d <= 300; d += 20)
          for (const sg of [1, -1]) {
            const q = t + sg * d;
            if (q >= 20 && q <= r.L - 20 && ok(q)) {
              f = q;
              break search;
            }
          }
        if (f == null) continue;
        t = f;
      }
      if (used.some(x => Math.abs(x - t) < 60)) continue;
      used.push(t);
      out.push({ p: V3m(r.a3, r.u3, t), u: r.u3, vertical: !!r.vertical });
    }
  }
  // stretches held by modular clips (pipes side by side) have no single clips
  const { cover } = pipeModuleClips(e);
  return cover.length ? out.filter(c => !clampCovered(cover, c.p)) : out;
}
const CFMEMO = new WeakMap();
/**
 * The clamps of the pipe e with their fixing: [{ p (the point of the axis), u (the direction of the pipe), kind ('wall' | 'ceil' | 'far' | 'plain'), dir (the unit vector from the axis to the
 * surface: where the nut socket looks), t (axis → surface), rod (socket → surface), direct (screwed on, no rod), side (to the nearest wall beside the pipe) }]. A sewer pipe lying on the
 * floor / in the screed or in a wall (or with the fixing «нет») has none; so has a pipe whose clamps are switched off (the document S.x.clamps.on, the property sclon) — unless all is
 * true (the checks of the size of a clamp). Other pipes: 'plain' clamps as before. Memo by the version of the document.
 */
export function pipeClampFix(e, all) {
  const sew = pkind(e) === 'sewer';
  if (sew && !all && !clampsOn(e)) return [];
  const key = documentState.docVer + '|' + JSON.stringify([e, S.x && S.x.clamps, S.ceil]);
  const m = CFMEMO.get(e);
  if (m && m.key === key) return m.v;
  const v = [];
  for (const c of rawClamps(e)) {
    if (!sew) {
      v.push({ ...c, kind: 'plain', dir: [0, 0, 1], t: 0, rod: 0, direct: true, side: Infinity });
      continue;
    }
    const f = clampSurface(c.p, c.u, e.d, {
      top: clampTop(e.d, { ser: sfitSer(e), clip: e.sclip }),
      mode: clampMode(e)
    });
    if (f.kind === 'floor' || f.kind === 'none') continue;
    v.push({ ...c, ...f, thr: e.sclip === 'm10' ? 'M10' : sfitSer(e) === 'polokal' ? 'M8' : clampCfg().rod });
  }
  CFMEMO.set(e, { key, v });
  return v;
}
/** Positions of the clamps of the pipe e (3D points): see pipeClampFix. */
export function pipeClamps(e) {
  return pipeClampFix(e).map(c => c.p);
}
/**
 * Checks of the fixing of a sewer pipe e: the clamp does not fit by its size (the nut socket goes into the wall: the least distance from the axis is told), the support is far (the rod would be longer
 * than the longest one). [{ lvl, msg, p }]. The size is checked also with the clamps off if the setting «учитывать габарит» is on.
 */
function clampChecks(e) {
  const cfg = clampCfg();
  if (pkind(e) !== 'sewer' || (!cfg.on && !cfg.gap) || e.sclon === '0') return [];
  const name = `Труба ${(PSYS[e.sys] || {}).n || ''} Ø${e.d}`,
    out = [];
  const opts = { ser: sfitSer(e), clip: e.sclip };
  const top = clampTop(e.d, opts),
    ring = clampRingGap(e.d);
  const fx = pipeClampFix(e, true);
  const bad = fx.find(c => (c.kind === 'wall' ? c.t < top - 0.5 : c.side < ring - 0.5));
  if (bad && cfg.gap) {
    const need = bad.kind === 'wall' ? sewClampGap(e.d, opts) : ring;
    const at = bad.kind === 'wall' ? bad.t : bad.side;
    out.push({
      lvl: 'warn',
      msg: `${name} в ${Math.round(at)} мм от стены: хомут не помещается, нужно не меньше ${need} мм.`,
      p: { x: bad.p[0], y: bad.p[1] }
    });
  }
  const far = cfg.on && fx.find(c => c.kind === 'far');
  if (far)
    out.push({
      lvl: 'warn',
      msg: `${name}: далеко до опоры (шпилька длиннее ${cfg.maxRod} мм) — нужна траверса или кронштейн.`,
      p: { x: far.p[0], y: far.p[1] }
    });
  return out;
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
const isRiserF = f => !!f && (f.view === 'riser' || /^riser/.test(f.kind) || !!(FIXK[f.kind] || {}).src);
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
    // the drain bend of an installation frame turned to an angle: the pipe leaves along the axis of the bend (the bend is turned and cut on site)
    if (q.dirW && q.fix.kind === 'wcinst' && (q.fix.cfg || {}).drainDir === 'angle' && e.pts.length > 1) {
      const j = en.i === 0 ? 1 : en.i - 1,
        v = [e.pts[j].x - e.pts[en.i].x, e.pts[j].y - e.pts[en.i].y, zs[j] - zs[en.i]],
        L = Math.hypot(v[0], v[1], v[2]),
        dw = q.dirW,
        Ld = Math.hypot(dw[0], dw[1], dw[2]) || 1;
      const ang =
        L > 1
          ? (Math.acos(Math.max(-1, Math.min(1, (v[0] * dw[0] + v[1] * dw[1] + v[2] * dw[2]) / L / Ld))) * 180) /
            Math.PI
          : 0;
      if (ang > 3)
        out.push({
          lvl: 'warn',
          msg: `Труба уходит от отвода инсталляции под ${fmt(ang)}° к его оси — поверните отвод («Выпуск: под углом») по трубе или поставьте отвод канализации.`,
          p: en.p
        });
    }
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
  out.push(...sfitChecks(e), ...clampChecks(e));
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
      if (ev.target && ev.target.closest && ev.target.closest('[data-clamps]')) clampToggle();
      const b = ev.target && ev.target.closest && ev.target.closest('[data-pipelook]');
      if (b) {
        xInit();
        S.x.pipeLook = S.x.pipeLook === 'real' ? 'sys' : 'real';
        changed();
      }
    });
  } catch (e) {}
}
