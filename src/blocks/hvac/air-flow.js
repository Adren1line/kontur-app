/**
 * blocks/hvac/air-flow
 *
 * Aerodynamic formulas of the duct networks: section area, equivalent diameter, velocity, friction by Altshul, local
 * loss coefficients, recommended velocities and the capacity of a section, the standard rows of sections, the fan curve
 * of a machine and its working point against the network, and the balancing of the branches of a tree. Pure
 * functions without the document, so the numbers can be checked alone; air-calc.js feeds them with the network.
 * Units: flow m³/h, size mm, length m, velocity m/s, pressure Pa; the resistance k of a branch is Pa/(m³/h)².
 */
/** Air density, kg/m³, and kinematic viscosity, m²/s (20 °C). */
const AF_RHO = 1.2;
const AF_NU = 15.1e-6;
/**
 * Equivalent roughness kэ, mm: galvanized steel 0.1, plastic 0.05, flexible hose 1–3 (2 taken: the corrugation).
 * Source: Altshul formula as given in the ABOK handbook (Е. В. Сотников / Богословский, «Справочник проектировщика»).
 */
const AF_KE = { galv: 0.1, pvc: 0.05, flex: 2 };
/**
 * Recommended velocities, m/s, by purpose (residential, ABOK / СП 60.13330 practice): a rectangular main above the
 * ceiling ≤ 5, a round main 3–4, branches ≤ 3, feeds to grilles 2–2.5 (bedrooms 2), the face of a grille in the room
 * 1.5–2 (bedrooms 1.5). The project norms (vMain, vLeaf, vBed) override the round main and the feeds.
 */
export const AF_VREC = { mainRect: 5, mainRound: 4, branch: 3, feed: 2.5, feedBed: 2, grille: 2, grilleBed: 1.5 };
/** Standard round sections Ø, mm (up to Ø1250 as in the НЕВАТОМ catalogue, p. 30). */
export const AF_RND = [100, 125, 160, 200, 250, 315, 355, 400, 450, 500, 560, 630, 710, 800, 900, 1000, 1120, 1250];
/** Standard rectangular sections [W, H], mm (by growing area); 100×50 is not in the НЕВАТОМ catalogue (nvOffCatalog), the rest up to 1200×1000 are. */
export const AF_RECT = [
  [100, 50],
  [150, 100],
  [200, 100],
  [250, 100],
  [300, 100],
  [300, 150],
  [400, 150],
  [400, 200],
  [500, 200],
  [500, 250],
  [600, 250],
  [600, 300],
  [800, 300],
  [800, 400],
  [1000, 400],
  [1000, 600],
  [1200, 600],
  [1200, 800],
  [1200, 1000]
];

/** Area of a round or rectangular section, m² (shape 'rect' — w × hh, else Ø d). */
export const afArea = e => (e.shape === 'rect' ? (e.w * e.hh) / 1e6 : (Math.PI * e.d * e.d) / 4e6);
/** Equivalent (hydraulic) diameter, m: 2AB/(A+B) for a rectangle, Ø for a circle. */
const afDeq = e => (e.shape === 'rect' ? (2 * e.w * e.hh) / (e.w + e.hh) : e.d) / 1000;
/** Velocity, m/s, of a flow L (m³/h) in the area F (m²): v = L/(3600·F). */
export const afVel = (L, F) => (F > 0 ? L / (3600 * F) : 0);
/** Dynamic pressure, Pa: ρv²/2. */
export const afDyn = v => (AF_RHO * v * v) / 2;
/** Equivalent roughness of a duct, mm, by its material and kind. */
function afKe(e) {
  const m = String(e.mat || '');
  if (e.flex || /Гибк|Полужёстк/.test(m)) return AF_KE.flex;
  if (/ПВХ/.test(m)) return AF_KE.pvc;
  return AF_KE.galv;
}
/** Altshul friction factor λ = 0.11·(kэ/d + 68/Re)^0.25, kэ in mm, d in m. */
const afLambda = (keMm, dM, Re) => 0.11 * Math.pow(keMm / 1000 / dM + 68 / Math.max(1, Re), 0.25);
/** Section state at a flow: { F, de, v, pd, Re, lam, R } — area, equivalent Ø, velocity, dynamic pressure, Reynolds, λ, friction Pa/m. */
export function afSeg(e, flow) {
  const F = afArea(e),
    de = afDeq(e),
    v = afVel(flow, F);
  if (!v || !de) return { F, de, v: 0, pd: 0, Re: 0, lam: 0, R: 0 };
  const Re = (v * de) / AF_NU;
  const lam = afLambda(afKe(e), de, Re);
  const pd = afDyn(v);
  return { F, de, v, pd, Re, lam, R: (lam / de) * pd };
}
/** Capacity of a section, m³/h, at the recommended velocity: 3600·v_rec·F. */
export const afCapacity = (e, vrec) => 3600 * vrec * afArea(e);

/** ζ of a bend by the section and the angle (round 90° 0.25, rectangular 90° 0.4, flexible by the radius r/d; scales with the angle). */
export function afZetaBend(e, deg, rOverD) {
  const k = deg / 90;
  if (e.flex) {
    const r = rOverD || 1.5;
    const z90 = r >= 2 ? 0.35 : r >= 1.5 ? 0.5 : r >= 1 ? 0.9 : 1.3;
    return z90 * k;
  }
  return (e.shape === 'rect' ? 0.4 : 0.25) * k;
}
/** ζ of a reducer/expander by the areas (F1 → F2, m²) and its length (m); referred to the smaller section (cone angle softens it). */
export function afZetaReducer(F1, F2, len) {
  if (!(F1 > 0 && F2 > 0) || Math.abs(F1 - F2) / Math.max(F1, F2) < 0.05) return 0;
  const d1 = Math.sqrt((4 * F1) / Math.PI),
    d2 = Math.sqrt((4 * F2) / Math.PI);
  const al = (2 * Math.atan(Math.abs(d1 - d2) / (2 * Math.max(0.05, len || 0.3))) * 180) / Math.PI;
  if (F2 > F1) return Math.pow(1 - F1 / F2, 2) * Math.min(1, 0.3 + al / 60);
  return 0.5 * Math.pow(1 - F2 / F1, 0.75) * Math.min(1, 0.2 + al / 90);
}
/** ζ of a tee for the pass (role 'pass') or the 90° branch ('branch'), by the ratio of the branch flow to the common flow. */
export function afZetaTee(role, qb, qc) {
  const r = qc > 0 ? Math.min(1, Math.max(0, qb / qc)) : 0.5;
  return role === 'branch' ? 0.9 + 0.2 * r : 0.1 + 0.35 * r;
}
/** Typical ζ of a terminal by its kind, referred to the velocity in its spigot (grille with a plenum); a catalogue ζ (zeta) wins. */
export function afZetaTerm(t) {
  if (t && +t.zeta > 0) return +t.zeta;
  const k = (t && t.kind) || '';
  return { vdiff: 3, vgrille: 3, vwall: 3.5, vvalve: 5, plen: 3 }[k] || 3;
}
/**
 * ζ of an inline part: silencer 2, adapter 0.3; a round reducer / tee are counted by their sections (0 here). The
 * rectangular fittings (part p — the element, for its sizes): an elbow 0.4 per 90° (a vertical one 0.5), a jog two
 * 45° elbows, a reducer by the areas (F1 → F2, at least 0.05), rectangle–round and the flange adapter at least 0.1,
 * a tee / tap 0.15 over the junction logic of the network, a cap 0 (a dead end).
 */
export function afZetaPart(kind, p) {
  const k = { sil: 2, adp: 0.3, rtee: 0.15, rcap: 0 }[kind];
  if (k != null) return k;
  if (kind === 'rbend') return (p && p.plane === 'v' ? 0.5 : 0.4) * ((p && +p.ang === 45 ? 45 : 90) / 90);
  if (kind === 'rjog') return p && p.plane === 'v' ? 0.5 : 0.4;
  if (kind === 'rred' || kind === 'rrc' || kind === 'rflg') {
    const z = p && p.F1 > 0 ? afZetaReducer(p.F1, p.F2, p.len) : 0;
    return Math.max(z, kind === 'rred' ? 0.05 : 0.1);
  }
  return 0;
}

/** Section for a flow at a velocity limit within a height limit, from the standard rows: { shape:'round', d } | { shape:'rect', w, hh }. */
export function afRecSection(flow, vmax, hmax, shape) {
  const A = flow / 3600 / Math.max(0.1, vmax);
  const d = AF_RND.find(x => (Math.PI * x * x) / 4e6 >= A) || AF_RND[AF_RND.length - 1];
  if (shape !== 'rect' && (shape === 'round' || d <= hmax)) return { shape: 'round', d };
  const hs = [...new Set(AF_RECT.map(r => r[1]))].filter(x => x <= Math.max(100, hmax)).sort((a, b) => b - a);
  for (const hh of hs)
    for (const [w, h] of AF_RECT) if (h === hh && (w * h) / 1e6 >= A) return { shape: 'rect', w, hh };
  const big = AF_RECT[AF_RECT.length - 1];
  return { shape: 'rect', w: big[0], hh: hs.length ? hs[hs.length - 1] : big[1] };
}
/** Value of the section select of a duct: «160» or «400x200» when it is in the standard rows, else '' (own size). */
function afSecStd(e) {
  if (e.shape === 'rect') return AF_RECT.some(r => r[0] === +e.w && r[1] === +e.hh) ? `${e.w}x${e.hh}` : '';
  return AF_RND.includes(+e.d) ? String(e.d) : '';
}

/**
 * Fan curve of a machine: P(Q) in Pa, Q in m³/h. A catalogue curve (m.curve = [[Q, P], …]) is interpolated; else the
 * parabola P = Pmax·(1 − (Q/Qmax)²) through the nominal point (m.q, m.pa) and Qmax (m.qmax, else 1.4·q), whose Pmax
 * follows from the two. Returns { P(Q), q, pa, qmax, pmax }.
 */
export function afFanCurve(m) {
  const q = +m.q || 0,
    pa = +m.pa || 0;
  if (Array.isArray(m.curve) && m.curve.length >= 2) {
    const pts = m.curve.map(([a, b]) => [+a, +b]).sort((a, b) => a[0] - b[0]);
    const P = Q => {
      if (Q <= pts[0][0]) return pts[0][1];
      for (let i = 1; i < pts.length; i++)
        if (Q <= pts[i][0]) {
          const [x0, y0] = pts[i - 1],
            [x1, y1] = pts[i];
          return y0 + ((y1 - y0) * (Q - x0)) / (x1 - x0 || 1);
        }
      return 0;
    };
    const last = pts[pts.length - 1];
    return { P, q, pa: pa || P(q), qmax: last[0], pmax: pts[0][1] };
  }
  const qmax = +m.qmax > q ? +m.qmax : q * 1.4;
  const pmax = q > 0 ? pa / (1 - (q / qmax) ** 2) : pa;
  return { P: Q => Math.max(0, pmax * (1 - (Q / qmax) ** 2)), q, pa, qmax, pmax };
}
/** Working point: the flow Q where the curve P(Q) meets the network ΔP = k·Q² (bisection); qmax when the network has no resistance. */
function afWorkPoint(curve, k) {
  if (!(k > 0)) return curve.qmax;
  let lo = 0,
    hi = curve.qmax;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (curve.P(mid) > k * mid * mid) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}
/** Resistance of branches in parallel: 1 / (Σ 1/√k)². */
function afParallel(ks) {
  const s = ks.reduce((a, k) => a + 1 / Math.sqrt(Math.max(k, 1e-12)), 0);
  return s > 0 ? 1 / (s * s) : 0;
}

/**
 * Balancing of a tree of pieces without dampers: the flow splits at every node ∝ 1/√k of the branches (equal
 * pressure at the node), the machine gives min(target, working point). Iterates (≤ 20, until the flows change by < 1 %)
 * because the resistances depend on the flows (λ(Re), the ζ of tees).
 * - order: pieces from the source, each { up, down, flow (design) }; the roots have up === src;
 * - terms: [{ node, flowD }] terminals standing at the node `down` of a piece (or at src);
 * - pieceDp(pc, q): loss of the piece at a flow, Pa; termDp(r, q): loss of a terminal, Pa;
 * - intakeDp(Q): series loss before the machine (outdoor-air leg), Pa; curve: afFanCurve(...) or null; target: m³/h.
 * Sets pc.flowF, r.flowF, returns { Q, Qw, K, iters }.
 */
export function afBalance({ order, terms, src, pieceDp, termDp, intakeDp, curve, target }) {
  const kids = new Map();
  for (const pc of order) (kids.get(pc.up) || kids.set(pc.up, []).get(pc.up)).push(pc);
  const tOf = new Map();
  for (const r of terms) (tOf.get(r.node) || tOf.set(r.node, []).get(r.node)).push(r);
  const kk = (dp, q) => dp / Math.max(1e-6, q * q);
  for (const pc of order) pc.flowF = pc.flow;
  for (const r of terms) r.flowF = r.flowD;
  const branches = n => [...(tOf.get(n) || []).map(r => ({ r })), ...(kids.get(n) || []).map(pc => ({ pc }))];
  let Q = target,
    Qw = Infinity,
    K = 0,
    it = 0;
  for (; it < 20; it++) {
    for (const pc of order) pc.k = kk(pieceDp(pc, Math.max(pc.flowF, 1)), Math.max(pc.flowF, 1));
    for (const r of terms) r.k = kk(termDp(r, Math.max(r.flowF, 1)), Math.max(r.flowF, 1));
    for (let i = order.length - 1; i >= 0; i--) {
      const pc = order[i];
      pc.kd = afParallel(branches(pc.down).map(b => (b.r ? b.r.k : b.pc.kb)));
      pc.kb = pc.k + pc.kd;
    }
    const kr = afParallel(branches(src).map(b => (b.r ? b.r.k : b.pc.kb)));
    K = kr + (intakeDp ? kk(intakeDp(Math.max(1, target)), Math.max(1, target)) : 0);
    Qw = curve ? afWorkPoint(curve, K) : Infinity;
    Q = Math.min(target, Qw);
    let dev = 0;
    const split = (n, q) => {
      const bs = branches(n);
      const w = bs.map(b => 1 / Math.sqrt(Math.max(b.r ? b.r.k : b.pc.kb, 1e-12)));
      const s = w.reduce((a, x) => a + x, 0) || 1;
      bs.forEach((b, j) => {
        const f = (q * w[j]) / s;
        if (b.r) {
          dev = Math.max(dev, Math.abs(f - b.r.flowF) / Math.max(1, b.r.flowF));
          b.r.flowF = f;
        } else {
          dev = Math.max(dev, Math.abs(f - b.pc.flowF) / Math.max(1, b.pc.flowF));
          b.pc.flowF = f;
          split(b.pc.down, f);
        }
      });
    };
    split(src, Q);
    if (dev < 0.01) {
      it++;
      break;
    }
  }
  return { Q, Qw, K, iters: it };
}
