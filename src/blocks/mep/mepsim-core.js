/**
 * blocks/mep/mepsim-core
 *
 * The calculation of the simulation of a gravity sewer of the MEP mode (no DOM, no 3D). The simulation is started by hand only; its result is an overlay that
 * is never written to the project, the scenarios (which fixtures run) are kept in the project (S.x.sim).
 *
 * What is counted: the flow of every piece of the assembly (the sum of the flows of the fixtures that run, or the design flow by the formulas of
 * СП 30.13330.2020), the filling h/d and the velocity of a level piece (СП 40-102-2000, formulas 18–25: Darcy — Weisbach by the hydraulic radius), the
 * self-cleaning (СП 30.13330.2020, 19.1), the capacity of a riser (СП 30.13330.2020, the tables К.2, К.6, К.8). Every number of a norm stands in SIMK with
 * its source; they come from the knowledge base («20 Монтаж и нормы/Нормы MEP — канализация (для симуляции).md», «…водоснабжение…»). What the norms of the
 * knowledge base do not give is not invented: the result says «нет данных нормы» (the list `missing` of the result).
 *
 * The functions of the calculation are pure: simSeg, simVel, simHyd, simAlpha, simNormFlow, simRiserCap, simSolve(net, scn, o). The network `net` is read
 * from the assemblies of the system by mepsimNet(Y); the series gives its inner diameters and the rows of the fixtures by the record `sim` of the system
 * (asmSys(id).sim — plumbing/asm-sewer-sim.js), so the block knows no kinds of fixtures.
 */
import { S, visible } from '../../core/document.js';
import { changed, pushUndo } from '../../core/history.js';
import { query } from '../../core/query.js';
import { asmDocks, asmW } from '../assembly/index.js';
import { byId } from '../building/index.js';

/* ---- the numbers of the norms (every one with its source) ---- */
/** The numbers and the tables of the norms the simulation of the sewer uses. */
export const SIMK = {
  /** СП 30.13330.2020, the table А.1: the flow of the sewage of a fixture q₀ˢ, l/s (the rows the fixtures of the program map to). */
  a1: {
    basin: { q: 0.15, n: 'Умывальник со смесителем', src: 'таблица А.1, строка 2' },
    ksink: { q: 1.0, n: 'Мойка со смесителем', src: 'таблица А.1, строка 4' },
    bath: { q: 1.1, n: 'Ванна со смесителем', src: 'таблица А.1, строка 6' },
    showerLow: { q: 0.2, n: 'Душевая кабина с мелким поддоном', src: 'таблица А.1, строка 10' },
    showerDeep: { q: 0.6, n: 'Душевая кабина с глубоким поддоном', src: 'таблица А.1, строка 11' },
    bidet: { q: 0.15, n: 'Гигиенический душ (биде)', src: 'таблица А.1, строка 13' },
    wc: { q: 1.6, n: 'Унитаз со смывным бачком', src: 'таблица А.1, строка 16' },
    trap50: { q: 0.7, n: 'Трап Ø50', src: 'таблица А.1, строка 22 (50)' },
    trap100: { q: 1.1, n: 'Трап Ø100', src: 'таблица А.1, строка 22 (100)' },
    dishwasher: { q: 0.15, n: 'Посудомоечная машина', src: 'таблица А.1, строка 23' },
    washer: { q: 1.0, n: 'Стиральная машина', src: 'таблица А.1, строка 24' }
  },
  a1Src: 'СП 30.13330.2020, таблица А.1',
  /**
   * СП 30.13330.2020, the table А.2, the dwellings: the water of a resident in the hour of the largest use q_hr,u (l) and the flow of a fixture q₀ (l/s).
   */
  a2: [
    { n: 'без ванн', qhr: 5.0, q0: 0.2 },
    { n: 'с ваннами и водонагревателями на твёрдом топливе', qhr: 8.1, q0: 0.3 },
    { n: 'с ваннами и газовыми водонагревателями', qhr: 8.7, q0: 0.3 },
    { n: 'с централизованной горячей водой, умывальниками, мойками и душами', qhr: 8.2, q0: 0.2 },
    { n: 'с сидячими ваннами и душами', qhr: 10.3, q0: 0.3 },
    { n: 'с ваннами длиной от 1500 мм и душами', qhr: 11.6, q0: 0.3 }
  ],
  a2Src: 'СП 30.13330.2020, таблица А.2 (жилые дома квартирного типа)',
  /** СП 30.13330.2020, the appendix Б, the table Б.2: α by the product NP (the part up to NP = 5); below 0,015 α = 0,200. */
  alpha: [
    [0.015, 0.202],
    [0.016, 0.205],
    [0.017, 0.207],
    [0.018, 0.21],
    [0.019, 0.212],
    [0.02, 0.215],
    [0.021, 0.217],
    [0.022, 0.219],
    [0.023, 0.222],
    [0.024, 0.224],
    [0.025, 0.226],
    [0.026, 0.228],
    [0.027, 0.23],
    [0.028, 0.233],
    [0.029, 0.235],
    [0.03, 0.237],
    [0.031, 0.239],
    [0.032, 0.241],
    [0.033, 0.243],
    [0.034, 0.245],
    [0.035, 0.247],
    [0.036, 0.249],
    [0.037, 0.25],
    [0.038, 0.252],
    [0.039, 0.254],
    [0.04, 0.256],
    [0.041, 0.258],
    [0.042, 0.259],
    [0.043, 0.261],
    [0.044, 0.263],
    [0.045, 0.265],
    [0.046, 0.266],
    [0.047, 0.268],
    [0.048, 0.27],
    [0.049, 0.271],
    [0.05, 0.273],
    [0.052, 0.276],
    [0.054, 0.28],
    [0.056, 0.283],
    [0.058, 0.286],
    [0.06, 0.289],
    [0.062, 0.292],
    [0.064, 0.295],
    [0.065, 0.298],
    [0.068, 0.301],
    [0.07, 0.304],
    [0.072, 0.307],
    [0.074, 0.309],
    [0.076, 0.312],
    [0.078, 0.315],
    [0.08, 0.318],
    [0.082, 0.32],
    [0.084, 0.323],
    [0.086, 0.326],
    [0.088, 0.328],
    [0.09, 0.331],
    [0.092, 0.333],
    [0.094, 0.336],
    [0.096, 0.338],
    [0.098, 0.341],
    [0.1, 0.343],
    [0.105, 0.349],
    [0.11, 0.355],
    [0.115, 0.361],
    [0.12, 0.367],
    [0.125, 0.373],
    [0.13, 0.378],
    [0.135, 0.384],
    [0.14, 0.389],
    [0.145, 0.394],
    [0.15, 0.399],
    [0.155, 0.405],
    [0.16, 0.41],
    [0.165, 0.415],
    [0.17, 0.42],
    [0.175, 0.425],
    [0.18, 0.43],
    [0.185, 0.435],
    [0.19, 0.439],
    [0.195, 0.444],
    [0.2, 0.449],
    [0.21, 0.458],
    [0.22, 0.467],
    [0.23, 0.476],
    [0.24, 0.485],
    [0.25, 0.493],
    [0.26, 0.502],
    [0.27, 0.51],
    [0.28, 0.518],
    [0.29, 0.526],
    [0.3, 0.534],
    [0.31, 0.542],
    [0.32, 0.55],
    [0.33, 0.558],
    [0.34, 0.565],
    [0.35, 0.573],
    [0.36, 0.58],
    [0.37, 0.588],
    [0.38, 0.595],
    [0.39, 0.602],
    [0.4, 0.61],
    [0.41, 0.617],
    [0.42, 0.624],
    [0.43, 0.631],
    [0.44, 0.638],
    [0.45, 0.645],
    [0.46, 0.652],
    [0.47, 0.658],
    [0.48, 0.665],
    [0.49, 0.672],
    [0.5, 0.678],
    [0.52, 0.692],
    [0.54, 0.704],
    [0.56, 0.717],
    [0.58, 0.73],
    [0.6, 0.742],
    [0.62, 0.755],
    [0.64, 0.767],
    [0.66, 0.779],
    [0.68, 0.791],
    [0.7, 0.803],
    [0.72, 0.815],
    [0.74, 0.826],
    [0.76, 0.838],
    [0.78, 0.849],
    [0.8, 0.86],
    [0.82, 0.872],
    [0.84, 0.883],
    [0.86, 0.894],
    [0.88, 0.905],
    [0.9, 0.916],
    [0.92, 0.927],
    [0.94, 0.937],
    [0.96, 0.948],
    [0.98, 0.959],
    [1, 0.969],
    [1.05, 0.995],
    [1.1, 1.021],
    [1.15, 1.046],
    [1.2, 1.071],
    [1.25, 1.096],
    [1.3, 1.12],
    [1.35, 1.144],
    [1.4, 1.168],
    [1.45, 1.191],
    [1.5, 1.215],
    [1.55, 1.238],
    [1.6, 1.261],
    [1.65, 1.283],
    [1.7, 1.306],
    [1.75, 1.328],
    [1.8, 1.35],
    [1.85, 1.372],
    [1.9, 1.394],
    [1.95, 1.416],
    [2, 1.437],
    [2.1, 1.479],
    [2.2, 1.521],
    [2.3, 1.563],
    [2.4, 1.604],
    [2.5, 1.644],
    [2.6, 1.684],
    [2.7, 1.724],
    [2.8, 1.763],
    [2.9, 1.802],
    [3, 1.84],
    [3.1, 1.879],
    [3.2, 1.917],
    [3.3, 1.954],
    [3.4, 1.991],
    [3.5, 2.029],
    [3.6, 2.065],
    [3.7, 2.102],
    [3.8, 2.138],
    [3.9, 2.174],
    [4, 2.21],
    [4.1, 2.246],
    [4.2, 2.281],
    [4.3, 2.317],
    [4.4, 2.352],
    [4.5, 2.386],
    [4.6, 2.421],
    [4.7, 2.456],
    [4.8, 2.49],
    [4.9, 2.524],
    [5, 2.558]
  ],
  alphaLow: 0.2,
  alphaSrc: 'СП 30.13330.2020, приложение Б, таблица Б.2',
  /** СП 30.13330.2020, 19.1: the self-cleaning V·√(h/d) ≥ K (K = 0,5 for polymer pipes), the velocity not under 0,7 m/s, the filling not under 0,3. */
  clean: { k: 0.5, v: 0.7, hd: 0.3, src: 'СП 30.13330.2020, п. 19.1 (формула 33); СП 40-107-2003, п. 4.14' },
  /** The viscosity of the household sewage, m²/s: СП 40-102-2000, 4.5.5. */
  nu: 1.49e-6,
  nuSrc: 'СП 40-102-2000, п. 4.5.5',
  /**
   * The equivalent roughness K_э, m. No norm of the knowledge base names it for a polypropylene sewer pipe; the value here is the one the nomograms of the
   * appendix В of СП 40-102-2000 are drawn for. With it the formulas 18–25 repeat the tables of the appendix В of СП 40-107-2003 for the pipes 40 × 1,8
   * and 50 × 1,8 mm within about 2 % — so it is taken as the default and shown as an assumption (the user may change it).
   */
  ke: 0.00002,
  keSrc:
    'допущение: K_э для ПП канализации нормой не назван; принято 0,00002 м — значение номограмм прил. В СП 40-102-2000, при нём формулы повторяют таблицы прил. В СП 40-107-2003 (трубы 40 и 50 мм)',
  hydSrc: 'СП 40-102-2000, п. 4.5.5–4.5.6 (формулы 18–25)',
  g: 9.81,
  /**
   * СП 30.13330.2020, the appendix К: the capacity of a polypropylene riser, l/s. vent — the table К.2 (a ventilated riser), valve — К.8 (a riser with an
   * air valve), none — К.6 (a riser without ventilation, by its working height 1…9 m). Key: «<DN of the riser>/<DN of the branch>» → by the angle.
   */
  riser: {
    vent: {
      '50/40': { 45: 1.23, 60: 1.14, 87.5: 0.76 },
      '110/40': { 45: 8.95, 60: 8.25, 87.5: 5.5 },
      '50/50': { 45: 1.1, 60: 1.03, 87.5: 0.69 },
      '110/50': { 45: 8.4, 60: 7.8, 87.5: 5.2 },
      '110/110': { 45: 5.9, 60: 5.4, 87.5: 3.6 }
    },
    valve: {
      '50/50': { 45: 1.1, 60: 1.03, 87.5: 0.69 },
      '110/50': { 45: 6.81, 60: 5.98, 87.5: 4.16 },
      '110/110': { 45: 4.83, 60: 4.24, 87.5: 2.95 }
    },
    /** К.6: [height, m] → angle → [50/40, 50/50, 110/40, 110/50, 110/110]. */
    none: {
      cols: ['50/40', '50/50', '110/40', '110/50', '110/110'],
      1: { 45: [1.6, 1.8, 8.8, 9.5, 10.6], 60: [1.52, 1.7, 8.5, 9.1, 10.1], 87.5: [1.44, 1.65, 8.0, 8.4, 9.5] },
      2: { 45: [0.96, 1.12, 5.4, 5.8, 6.8], 60: [0.91, 1.05, 5.1, 5.5, 6.4], 87.5: [0.88, 0.97, 4.7, 4.95, 5.9] },
      3: { 45: [0.72, 0.8, 3.8, 4.0, 5.0], 60: [0.66, 0.74, 3.5, 3.7, 4.6], 87.5: [0.58, 0.65, 3.2, 3.3, 4.1] },
      4: { 45: [0.5, 0.6, 2.8, 3.0, 3.7], 60: [0.47, 0.55, 2.6, 2.7, 3.4], 87.5: [0.42, 0.48, 2.3, 2.4, 3.0] },
      5: { 45: [0.5, 0.6, 2.1, 2.25, 3.0], 60: [0.47, 0.55, 1.95, 2.05, 2.7], 87.5: [0.42, 0.48, 1.77, 1.85, 2.4] },
      6: { 45: [0.5, 0.6, 1.77, 1.85, 2.35], 60: [0.47, 0.55, 1.67, 1.7, 2.1], 87.5: [0.42, 0.48, 1.42, 1.5, 1.8] },
      7: { 45: [0.5, 0.6, 1.42, 1.55, 2.0], 60: [0.47, 0.55, 1.3, 1.4, 1.8], 87.5: [0.42, 0.48, 1.07, 1.2, 1.6] },
      8: { 45: [0.5, 0.6, 1.2, 1.3, 1.7], 60: [0.47, 0.55, 1.15, 1.2, 1.55], 87.5: [0.42, 0.48, 0.96, 1.0, 1.4] },
      9: { 45: [0.5, 0.6, 1.04, 1.1, 1.15], 60: [0.47, 0.55, 0.95, 1.0, 1.12] }
    },
    /** 19.5: for a ventilated riser shorter than 90·D the table value is multiplied by (90·D / L)^0,298. */
    shortPow: 0.298,
    src: {
      vent: 'СП 30.13330.2020, приложение К, таблица К.2; п. 19.5',
      valve: 'СП 30.13330.2020, приложение К, таблица К.8',
      none: 'СП 30.13330.2020, приложение К, таблица К.6'
    },
    seal: 'СП 30.13330.2020, п. 19.2: разрежение в стояке не более 0,9 высоты гидрозатвора (таблицы — для гидрозатворов 50–60 мм)'
  },
  /** The ventilation of the risers for the lists. */
  vents: [
    ['vent', 'вентилируемый'],
    ['valve', 'с воздушным клапаном'],
    ['none', 'невентилируемый']
  ]
};

/* ---- the hydraulics of a partly filled round pipe ---- */
/**
 * The geometry of a round section filled to h/d = hd (0…1): { kw (the area of the flow / d²), rs (the hydraulic radius / d) }. It is the exact form of the
 * table 2 of СП 40-102-2000 (h/d = 0,5 → K_w = 0,3927, R_s = 0,2500·d).
 */
function simSeg(hd) {
  const x = Math.max(1e-6, Math.min(1, hd));
  const th = 2 * Math.acos(1 - 2 * x); // the central angle of the wetted arc
  const kw = (th - Math.sin(th)) / 8;
  return { kw, rs: kw / (th / 2) };
}
/**
 * The velocity of a level piece filled to hd, m/s — СП 40-102-2000, the formulas 18–23: i = λ·V^b / (2g·4R), λ = 0,2·(K_э / 4R)^a, a = 0,3124·K_э^0,0516
 * (K_э in mm in this power — it is how the formula repeats the tables of the norm), b = 3 − lg Re_кв / lg Re_ф (not over 2), Re_кв = 500·4R / K_э,
 * Re_ф = V·4R / ν.
 * @param {number} di  the inner diameter, mm
 * @param {number} i   the slope (m per m), over 0
 * @param {number} hd  the filling h/d
 * @param {number} [ke] K_э, m
 * @returns {{v:number,b:number,a:number,lam:number,low:boolean}} low — the flow is so small that the power b fell under 1 and is held at 1 (out of the formula)
 */
function simVel(di, i, hd, ke = SIMK.ke) {
  const r4 = 4 * simSeg(hd).rs * (di / 1000);
  const a = 0.3124 * Math.pow(ke * 1000, 0.0516);
  const lam = 0.2 * Math.pow(ke / r4, a);
  const rek = (500 * r4) / ke;
  let v = 1,
    b = 2,
    low = false;
  for (let k = 0; k < 80; k++) {
    const ref = Math.max(v * r4, 1e-12) / SIMK.nu;
    const raw = ref > 10 ? 3 - Math.log10(rek) / Math.log10(ref) : 1;
    low = raw < 1;
    b = Math.min(2, Math.max(1, raw));
    const nv = Math.pow((i * 2 * SIMK.g * r4) / lam, 1 / b);
    if (Math.abs(nv - v) < 1e-10) {
      v = nv;
      break;
    }
    v = (v + nv) / 2;
  }
  return { v, b, a, lam, low };
}
/** The flow of a level piece filled to hd, l/s: q = V·K_w·d² (СП 40-102-2000, the formula 25). */
const simQ = (di, i, hd, ke) => simVel(di, i, hd, ke).v * simSeg(hd).kw * (di / 1000) ** 2 * 1000;
/**
 * The filling and the velocity of a level piece by its flow: { hd, v, qfull (the flow of the full section, l/s), qmax (the largest flow of the pipe, l/s),
 * hmax (the filling of the largest flow), over (the flow is larger than qmax: the pipe runs full), low } — or { nodata: 'ke' } without K_э,
 * { flat: true } without a slope along the flow.
 * @param {number} q   the flow, l/s
 * @param {number} di  the inner diameter, mm
 * @param {number} i   the slope along the flow, m per m
 * @param {number} [ke] K_э, m
 */
export function simHyd(q, di, i, ke = SIMK.ke) {
  if (!(ke > 0)) return { nodata: 'ke' };
  if (!(i > 0)) return { flat: true };
  let hmax = 1,
    qmax = 0;
  for (let h = 0.8; h <= 1.0001; h += 0.005) {
    const x = simQ(di, i, h, ke);
    if (x > qmax) {
      qmax = x;
      hmax = h;
    }
  }
  const qfull = simQ(di, i, 1, ke);
  if (q > qmax) return { over: true, qmax, qfull, hmax, hd: 1, v: q / 1000 / (simSeg(1).kw * (di / 1000) ** 2) };
  let lo = 1e-4,
    hi = hmax;
  for (let k = 0; k < 50; k++) {
    const m = (lo + hi) / 2;
    if (simQ(di, i, m, ke) < q) lo = m;
    else hi = m;
  }
  const hd = (lo + hi) / 2;
  const V = simVel(di, i, hd, ke);
  return { hd, v: V.v, qfull, qmax, hmax, over: false, low: V.low };
}
/** The least slope along the flow at which the pipe di carries the flow q, l/s (its largest flow is not under q), or null when no slope up to 0,5 does. */
function simSlopeFor(q, di, ke = SIMK.ke) {
  const cap = i => simHyd(1e9, di, i, ke).qmax;
  if (cap(0.5) < q) return null;
  let lo = 1e-5,
    hi = 0.5;
  for (let k = 0; k < 40; k++) {
    const m = (lo + hi) / 2;
    if (cap(m) < q) lo = m;
    else hi = m;
  }
  return hi;
}

/* ---- the design flow by СП 30.13330.2020 ---- */
/** α of the table Б.2 by the product NP (linear between the rows of the table); null over the part of the table that is carried here (NP > 5). */
function simAlpha(np) {
  const T = SIMK.alpha;
  if (!(np >= 0)) return null;
  if (np < T[0][0]) return SIMK.alphaLow;
  if (np > T[T.length - 1][0]) return null;
  for (let k = 1; k < T.length; k++)
    if (np <= T[k][0]) {
      const [x0, y0] = T[k - 1],
        [x1, y1] = T[k];
      return y0 + ((y1 - y0) * (np - x0)) / (x1 - x0);
    }
  return T[T.length - 1][1];
}
/**
 * The design flow of the sewage of a piece that takes n water fixtures out of nAll of the house, l/s — СП 30.13330.2020: P = q_hr,u·U / (q₀·N·3600)
 * (5.4, the formula 3), q_tot = 5·q₀·α(n·P) (5.3, the formula 2), qˢ = q_tot + q₀ˢ (5.5, the formula 5; q₀ˢ — the largest flow of a fixture on the piece).
 * @param {{n:number,nAll:number,q0s:number,U:number,house:number}} o  U — the residents, house — the row of the table А.2
 * @returns {{q:number,p:number,np:number,alpha:number,qtot:number}|{nodata:string}}
 */
function simNormFlow(o) {
  const H = SIMK.a2[o.house];
  if (!H) return { nodata: 'тип жилого дома (таблица А.2) не выбран' };
  if (!(o.U > 0)) return { nodata: 'число жителей не задано' };
  if (!(o.nAll > 0) || !(o.n > 0)) return { q: o.q0s || 0, p: 0, np: 0, alpha: 0, qtot: 0 };
  const p = (H.qhr * o.U) / (H.q0 * o.nAll * 3600);
  if (p > 0.1) return { nodata: `P = ${p.toFixed(3)} > 0,1: нужна таблица Б.1 (в программу не перенесена)` };
  const np = o.n * p,
    alpha = simAlpha(np);
  if (alpha == null) return { nodata: `NP = ${np.toFixed(2)} вне перенесённой части таблицы Б.2` };
  const qtot = 5 * H.q0 * alpha;
  return { q: qtot + (o.q0s || 0), p, np, alpha, qtot };
}

/* ---- the capacity of a riser ---- */
/** The angle of the tables of the risers the angle a (degrees) is, within 3°: 45, 60 or 87.5 — or null. */
const simRiserAng = a => [45, 60, 87.5].find(x => Math.abs(x - a) <= 3) || null;
/**
 * The capacity of a polypropylene riser, l/s — СП 30.13330.2020, the appendix К.
 * @param {{dn:number,br:number,ang:number,vent:string,L:number,di?:number}} o  dn — the DN of the riser, br — the DN of the floor branch, ang — the angle of
 *   the branch (degrees), vent — 'vent' | 'valve' | 'none', L — the working height of the riser, m, di — the inner diameter of the riser, mm (19.5)
 * @returns {{cap:number,src:string,k?:number}|{nodata:string}}
 */
function simRiserCap(o) {
  const R = SIMK.riser,
    ang = simRiserAng(o.ang),
    key = `${o.dn}/${o.br}`;
  if (!ang) return { nodata: `угол отвода ${Math.round(o.ang * 10) / 10}° — в таблицах только 45°, 60° и 87,5°` };
  if (o.vent === 'none') {
    const col = R.none.cols.indexOf(key);
    const h = Math.max(1, Math.ceil(o.L - 1e-9));
    const row = R.none[h];
    if (col < 0 || !row || !row[ang])
      return { nodata: `нет строки таблицы К.6 для стояка ${key}, высота ${h} м, ${ang}°` };
    return { cap: row[ang][col], src: R.src.none };
  }
  const T = R[o.vent === 'valve' ? 'valve' : 'vent'][key];
  if (!T || T[ang] == null) return { nodata: `нет строки таблицы для стояка DN${o.dn} с отводом DN${o.br}` };
  if (o.vent === 'valve') return { cap: T[ang], src: R.src.valve };
  // 19.5: a ventilated riser shorter than 90·D carries more
  const d90 = o.di ? (90 * o.di) / 1000 : 0;
  const k = d90 && o.L > 0 && o.L < d90 ? Math.pow(d90 / o.L, R.shortPow) : 1;
  return { cap: T[ang] * k, src: R.src.vent, k };
}

/* ---- the network and its solution ---- */
/** The difference a − b of two points. */
const simSub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** The length of a vector. */
const simLen = v => Math.hypot(v[0], v[1], v[2]);
/** The dot product of two vectors. */
const simDot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** A number for a message: the decimal comma, n digits. */
export const simNum = (v, n = 2) => String(Math.round(v * 10 ** n) / 10 ** n).replace('.', ',');
/** A slope as mm per m. */
const simMm = i => simNum(i * 1000, 1);

/**
 * The tree of the flow of a network: every part gets its way down (to the sink) — { down: Map key → { to, port (mine), toPort }, root: Map key → the port of
 * the outlet, order (the keys from the sinks up), kids: Map key → [keys], notes }. The sinks are the parts docked with a riser (dock.sink); a group of
 * parts without one drains to its lowest free port (a note says so).
 * @param {{parts:object[],links:Array,docks:object[]}} net
 */
function simTree(net) {
  const byKey = new Map(net.parts.map(p => [p.key, p]));
  const adj = new Map(net.parts.map(p => [p.key, []]));
  for (const [a, pa, b, pb] of net.links) {
    if (!byKey.has(a) || !byKey.has(b)) continue;
    adj.get(a).push({ to: b, port: pa, toPort: pb });
    adj.get(b).push({ to: a, port: pb, toPort: pa });
  }
  const down = new Map(),
    root = new Map(),
    order = [],
    kids = new Map(net.parts.map(p => [p.key, []])),
    notes = [];
  const seen = new Set();
  const walk = start => {
    const wave = [start];
    seen.add(start);
    while (wave.length) {
      const k = wave.shift();
      order.push(k);
      for (const l of adj.get(k)) {
        if (seen.has(l.to)) continue;
        seen.add(l.to);
        down.set(l.to, { to: k, port: l.toPort, toPort: l.port });
        kids.get(k).push(l.to);
        wave.push(l.to);
      }
    }
  };
  for (const d of net.docks)
    if (d.sink && byKey.has(d.key) && !seen.has(d.key)) {
      root.set(d.key, { port: d.port, sink: d });
      walk(d.key);
    }
  // the groups without a sink: the lowest free port is taken as the outlet
  const used = new Set();
  for (const [a, pa, b, pb] of net.links) used.add(a + '|' + pa).add(b + '|' + pb);
  for (const d of net.docks) used.add(d.key + '|' + d.port);
  for (const p of net.parts) {
    if (seen.has(p.key)) continue;
    const grp = [],
      w = [p.key],
      g = new Set([p.key]);
    while (w.length) {
      const k = w.shift();
      grp.push(k);
      for (const l of adj.get(k))
        if (!g.has(l.to)) {
          g.add(l.to);
          w.push(l.to);
        }
    }
    let best = null;
    for (const k of grp)
      for (const q of byKey.get(k).ports)
        if (!q.closed && !used.has(k + '|' + q.id) && (!best || q.p[2] < best.q.p[2])) best = { k, q };
    if (!best) {
      for (const k of grp) seen.add(k);
      notes.push({
        key: p.key,
        msg: `${byKey.get(p.key).name}: у группы деталей нет выпуска — ни стояка, ни свободного конца`
      });
      continue;
    }
    root.set(best.k, { port: best.q.id, sink: null });
    notes.push({
      key: best.k,
      msg: `${byKey.get(best.k).name}: выпуск не состыкован со стояком — за выпуск принят нижний свободный конец`
    });
    walk(best.k);
  }
  return { down, root, order, kids, byKey, notes };
}
/** The path of the flow through a part: the points from its inlet (or its far end) to its outlet, in the level, mm. */
function simPath(p, outPort, inPort) {
  const out = p.ports.find(q => q.id === outPort),
    inn = p.ports.find(q => q.id === inPort) || p.ports.find(q => q.id !== outPort);
  if (!out || !inn) return null;
  return p.pipe || !p.c ? [inn.p, out.p] : [inn.p, p.c, out.p];
}
/**
 * Solves the network for a scenario.
 * @param {{parts:object[],links:Array,docks:object[],di:(d:number)=>number|null,dns?:number[]}} net  parts: { key, name, pipe, dn, ports: [{ id, p, d, kind,
 *   pd, closed }], c }; links: [keyA, portA, keyB, portB]; docks: { key, port, sink, fx: { key, n, row, w, z } | null, n }
 * @param {{mode?:string,on?:object,U?:number,house?:number,ke?:number|null,hmax?:number|null,vent?:string}} scn  mode 'man' — the fixtures of `on` run,
 *   'norm' — the design flow by the norm
 * @param {{from?:{part?:string,fx?:string}}} [o]  «запустить отсюда»: only the way down from the part (or from the fixture) is counted and shown
 * @returns {{segs:object[],errs:object[],fixtures:object[],notes:object[],missing:string[],assumed:string[],total:number,mode:string}}
 */
export function simSolve(net, scn = {}, o = {}) {
  const T = simTree(net);
  const mode = scn.mode === 'norm' ? 'norm' : 'man';
  const ke = scn.ke > 0 ? scn.ke : SIMK.ke;
  // the least slope of a piece: the rule of the system (Y.slopeMin = sewSlopeMin of the plumbing block, the same the checks of the assembly take)
  const iminOf = d => {
    const v = net.imin ? net.imin(d) : null;
    if (!(v > 0)) missing.add('наименьший уклон: система сборки не дала правила (Y.slopeMin)');
    return v > 0 ? v : null;
  };
  const vent = scn.vent || 'vent';
  const errs = [],
    notes = T.notes.slice(),
    missing = new Set(),
    assumed = new Set();
  if (!(scn.ke > 0)) assumed.add(SIMK.keSrc);
  // the fixtures: a dock with a fixture is a source at its part
  const fixtures = [];
  const srcAt = new Map();
  for (const d of net.docks) {
    if (d.sink || !T.byKey.has(d.key)) continue;
    const fx = d.fx || { key: d.ent + ':' + d.eport, n: d.n || 'Прибор', row: null };
    // an outlet docked twice (two parts stand on it) is one fixture
    if (fixtures.some(x => x.key === fx.key)) continue;
    const row = fx.row ? SIMK.a1[fx.row] : null;
    const f = {
      key: fx.key,
      n: fx.n,
      row: fx.row || null,
      rowN: row ? row.n : null,
      q: row ? row.q : null,
      src: row ? `${SIMK.a1Src}: ${row.src}` : null,
      w: !!fx.w,
      z: fx.z != null ? fx.z : null,
      at: fx.at || null,
      part: d.key,
      port: d.port,
      note: fx.note || '',
      on: false
    };
    if (!row) missing.add(`расход стоков прибора «${fx.n}» — в таблице А.1 нет строки для этого вида`);
    fixtures.push(f);
    if (!srcAt.has(d.key)) srcAt.set(d.key, []);
    srcAt.get(d.key).push(f);
  }
  // the place the run starts from
  let scope = null,
    only = null;
  if (o.from && o.from.fx) {
    const f = fixtures.find(x => x.key === o.from.fx);
    if (f) {
      only = new Set([f.key]);
      scope = f.part;
    }
  } else if (o.from && o.from.part && T.byKey.has(o.from.part)) scope = o.from.part;
  // the fixtures above every part (through the tree)
  const up = new Map();
  for (let k = T.order.length - 1; k >= 0; k--) {
    const key = T.order[k];
    const list = (srcAt.get(key) || []).slice();
    for (const c of T.kids.get(key)) list.push(...up.get(c));
    up.set(key, list);
  }
  if (scope && !only) only = new Set((up.get(scope) || []).map(f => f.key));
  const live = f => (!only || only.has(f.key)) && f.q != null;
  for (const f of fixtures)
    f.on = live(f) && (mode === 'norm' || !!(scn.on && scn.on[f.key]) || !!(o.from && o.from.fx === f.key));
  const shown = new Set();
  if (scope) for (let k = scope; k; k = (T.down.get(k) || {}).to) shown.add(k);
  const nAll = fixtures.filter(f => live(f) && f.w).length;
  let normErr = null;
  /** The flow of the part key, l/s, and how it was got. */
  const flowOf = key => {
    const fs = up.get(key).filter(f => f.on);
    if (!fs.length) return { q: 0, n: 0 };
    if (mode === 'man') return { q: fs.reduce((s, f) => s + f.q, 0), n: fs.length };
    const r = simNormFlow({
      n: fs.filter(f => f.w).length,
      nAll,
      q0s: Math.max(...fs.map(f => f.q)),
      U: scn.U,
      house: scn.house
    });
    if (r.nodata) {
      normErr = r.nodata;
      return { q: null, n: fs.length };
    }
    return { q: r.q, n: fs.length, norm: r };
  };
  const segs = [];
  const segBy = new Map();
  for (const key of T.order) {
    if (scope && !shown.has(key)) continue;
    const p = T.byKey.get(key);
    const dn = T.down.get(key),
      rt = T.root.get(key);
    const outPort = dn ? dn.port : rt ? rt.port : null;
    if (!outPort) continue;
    // the inlet: the port the flow of the largest branch comes by; a pipe — its other end
    let inPort = null;
    const kid = T.kids.get(key).find(c => up.get(c).some(f => f.on)) || T.kids.get(key)[0];
    if (kid) inPort = T.down.get(kid).toPort;
    else if ((srcAt.get(key) || []).length) inPort = srcAt.get(key)[0].port;
    const pts = simPath(p, outPort, inPort);
    if (!pts) continue;
    // a fitting takes the flow by several ports: the other inlets that carry water are drawn too (from the port to the centre of the fitting)
    const alt = [];
    if (!p.pipe && p.c) {
      const ins = T.kids
        .get(key)
        .filter(c => up.get(c).some(f => f.on))
        .map(c => T.down.get(c).toPort)
        .concat((srcAt.get(key) || []).filter(f => f.on).map(f => f.port));
      for (const id of new Set(ins)) {
        const q = id !== inPort && p.ports.find(x => x.id === id);
        if (q) alt.push([q.p, p.c]);
      }
    }
    const F = flowOf(key);
    const a = pts[0],
      b = pts[pts.length - 1];
    const v = simSub(b, a),
      L = pts.slice(1).reduce((s, x, i) => s + simLen(simSub(x, pts[i])), 0),
      hl = Math.hypot(v[0], v[1]);
    const vert = hl < 0.5 * simLen(v);
    const i = hl > 1e-6 ? (a[2] - b[2]) / hl : 0;
    const di = net.di ? net.di(p.dn) : null;
    const s = {
      key,
      name: p.name,
      pipe: !!p.pipe,
      // a piece shorter than its own DN is a stub inside a joint: it only carries the flow, its slope is not judged
      stub: !!p.pipe && L < p.dn,
      dn: p.dn,
      di,
      pts,
      len: L,
      vert,
      i,
      q: F.q,
      n: F.n,
      norm: F.norm || null,
      hd: null,
      v: null,
      st: 'idle',
      still: false,
      alt,
      why: ''
    };
    segs.push(s);
    segBy.set(key, s);
  }
  if (normErr) missing.add(`расчётный случай: ${normErr}`);
  const mid = s => {
    const a = s.pts[0],
      b = s.pts[s.pts.length - 1];
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  };
  const add = (s, code, sev, msg, hint, num, src) => {
    errs.push({
      code,
      sev,
      key: s.key,
      name: s.name,
      at: mid(s),
      msg,
      hint: hint || '',
      num: num != null ? num : null,
      src: src || ''
    });
    if (sev === 'bad') s.st = 'bad';
    else if (sev === 'warn' && s.st !== 'bad') s.st = 'warn';
  };
  const dns = (net.dns || []).slice().sort((x, y) => x - y);
  for (const s of segs) {
    if (!s.pipe || s.stub) {
      // a fitting (and a stub) only carries the flow: it takes the look of the pipe below it later
      continue;
    }
    const nm = `${s.name}`;
    if (!s.vert && s.i < -0.0005) {
      // a back slope: the water stands in the «bag» whether the fixtures run or not
      const rise = -s.i * Math.hypot(s.pts[1][0] - s.pts[0][0], s.pts[1][1] - s.pts[0][1]);
      s.still = true;
      s.hd = s.di ? Math.min(1, rise / s.di) : 1;
      s.v = 0;
      add(
        s,
        'back',
        'bad',
        `${nm}: контруклон ${simMm(-s.i)} мм/м — участок поднимается по ходу стока, вода стоит («мешок» глубиной ${simNum(Math.min(rise, s.di || rise), 0)} мм)`,
        iminOf(s.dn)
          ? `задайте уклон по ходу стока не меньше 1/D = ${simMm(iminOf(s.dn))} мм/м`
          : 'задайте уклон по ходу стока',
        -s.i,
        'геометрия сборки; уклон нерасчётного участка 1/d — ' + SIMK.clean.src
      );
      continue;
    }
    if (s.q == null) {
      s.why = 'нет данных нормы';
      continue;
    }
    if (!(s.q > 0)) continue;
    s.st = 'ok';
    if (s.vert) continue;
    if (!s.di) {
      s.why = 'нет данных: внутренний диаметр';
      missing.add(`внутренний диаметр трубы DN${s.dn} — в таблице серии его нет`);
      continue;
    }
    const H = simHyd(s.q, s.di, s.i, ke);
    const iMin = iminOf(s.dn);
    if (H.flat) {
      s.still = true;
      s.hd = 0.5;
      s.v = 0;
      add(
        s,
        'flat',
        'bad',
        `${nm}: уклона нет (${simMm(s.i)} мм/м) — сток не течёт самотёком`,
        iMin ? `задайте уклон не меньше 1/D = ${simMm(iMin)} мм/м` : 'задайте уклон по ходу стока',
        s.i,
        SIMK.clean.src
      );
      continue;
    }
    s.hd = H.hd;
    s.v = H.v;
    s.qmax = H.qmax;
    s.qfull = H.qfull;
    if (H.low) s.why = 'расход очень мал — вне области формулы';
    if (H.over) {
      // what to change: the next DN of the series that carries the flow at this slope, or the slope this DN needs
      const bigger = dns.find(d => d > s.dn && net.di(d) && !simHyd(s.q, net.di(d), s.i, ke).over);
      const need = simSlopeFor(s.q, s.di, ke);
      add(
        s,
        'over',
        'bad',
        `${nm}: переполнение — расход ${simNum(s.q)} л/с больше наибольшей пропускной способности ${simNum(H.qmax)} л/с при уклоне ${simMm(s.i)} мм/м; труба идёт полным сечением`,
        simOverHint(bigger, need, s.dn, dns, net.ser),
        s.q / H.qmax,
        SIMK.hydSrc
      );
      continue;
    }
    if (scn.hmax > 0 && s.hd > scn.hmax + 1e-9) {
      add(
        s,
        'fill',
        'bad',
        `${nm}: наполнение ${simNum(s.hd)} выше заданного предела ${simNum(scn.hmax)}`,
        'увеличьте диаметр или уклон',
        s.hd,
        'предел задан пользователем: в нормах базы знаний наибольшее наполнение не названо'
      );
      continue;
    }
    // close to the limit: the flow is already over the flow of the full section (only the unstable top of the section is left)
    if (s.q >= H.qfull) {
      s.st = 'warn';
      s.why = `близко к пределу: расход ${simNum(s.q)} л/с не меньше расхода полного сечения ${simNum(H.qfull)} л/с`;
    }
    const C = SIMK.clean;
    const kq = s.v * Math.sqrt(s.hd);
    const clean = s.v >= C.v && s.hd >= C.hd && kq >= C.k;
    s.clean = clean;
    if (!clean) {
      if (iMin && s.i + 1e-9 >= iMin) {
        s.why = (s.why ? s.why + '; ' : '') + `безрасчётный участок: уклон не меньше 1/D (${C.src.split(';')[0]})`;
      } else
        add(
          s,
          'noclean',
          'warn',
          `${nm}: нет самоочищения — V = ${simNum(s.v)} м/с, h/d = ${simNum(s.hd)}, V·√(h/d) = ${simNum(kq)} (нужно V ≥ ${simNum(C.v, 1)}, h/d ≥ ${simNum(C.hd, 1)}, V·√(h/d) ≥ ${simNum(C.k, 1)}), уклон ${simMm(s.i)} мм/м${iMin ? ` меньше 1/D = ${simMm(iMin)} мм/м` : ''}`,
          iMin
            ? `увеличьте уклон до ${simMm(iMin)} мм/м (безрасчётный участок) или уменьшите диаметр`
            : 'увеличьте уклон или уменьшите диаметр',
          kq,
          C.src
        );
    }
  }
  // a socket that looks along the flow: the upper part must enter the socket of the lower one with its plain end
  for (const s of segs) {
    const dn = T.down.get(s.key);
    if (!dn) continue;
    const p = T.byKey.get(s.key),
      lower = T.byKey.get(dn.to);
    const mine = p.ports.find(q => q.id === dn.port),
      his = lower.ports.find(q => q.id === dn.toPort);
    if (mine && his && mine.kind === 'sock' && his.kind === 'spig')
      errs.push({
        code: 'sock',
        sev: 'warn',
        key: s.key,
        name: s.name,
        at: mine.p.slice(),
        msg: `${s.name}: раструб смотрит по ходу стока — стык собран против потока`,
        hint: 'разверните деталь раструбом навстречу стоку',
        num: null,
        src: 'правило сборки программы (pkmChecks); пункта нормы в базе знаний нет'
      });
  }
  // the risers: a tee whose way down is vertical, by the table of the appendix К
  for (const s of segs) {
    const p = T.byKey.get(s.key);
    if (p.pipe || p.ports.length < 3 || !(s.q > 0)) continue;
    const dn = T.down.get(s.key),
      rt = T.root.get(s.key);
    const out = p.ports.find(q => q.id === (dn ? dn.port : rt.port));
    if (!out || !out.d || Math.abs(out.d[2]) < 0.87 * simLen(out.d)) continue;
    // the vertical run this tee stands in: down to the first part that is not vertical, up by the port opposite to the outlet
    let top = out.p[2],
      bot = out.p[2];
    for (let k = dn && dn.to; k; k = (T.down.get(k) || {}).to) {
      const x = segBy.get(k) || null,
        pp = T.byKey.get(k);
      const zs = pp.ports.map(q => q.p[2]);
      if (x && x.pipe && !x.vert) break;
      bot = Math.min(bot, ...zs);
    }
    const walkUp = k => {
      const pp = T.byKey.get(k);
      top = Math.max(top, ...pp.ports.map(q => q.p[2]));
      for (const c of T.kids.get(k)) {
        const cp = T.byKey.get(c),
          d = T.down.get(c);
        const q = cp.ports.find(x => x.id === d.port);
        if (q && q.d && Math.abs(q.d[2]) > 0.87 * simLen(q.d)) walkUp(c);
      }
    };
    walkUp(s.key);
    const L = Math.max(0.001, (top - bot) / 1000);
    for (const q of p.ports) {
      if (q === out || !q.d) continue;
      const cos = Math.abs(simDot(q.d, out.d)) / (simLen(q.d) * simLen(out.d));
      if (cos > 0.996) continue; // the port of the riser itself
      const kidKey = T.kids.get(s.key).find(c => T.down.get(c).toPort === q.id);
      const feeds =
        (kidKey && up.get(kidKey).some(f => f.on)) || (srcAt.get(s.key) || []).some(f => f.on && f.port === q.id);
      if (!feeds) continue;
      const ang = (Math.acos(Math.min(1, cos)) * 180) / Math.PI;
      const R = simRiserCap({
        dn: out.pd || p.dn,
        br: q.pd || p.dn,
        ang,
        vent,
        L,
        di: net.di ? net.di(out.pd || p.dn) : null
      });
      if (R.nodata) {
        s.why = `стояк: нет данных нормы — ${R.nodata}`;
        missing.add(`пропускная способность стояка: ${R.nodata}`);
        continue;
      }
      s.riser = { cap: R.cap, L, ang: simRiserAng(ang), br: q.pd, vent };
      if (s.q > R.cap + 1e-9) {
        const alt = [45, 60]
          .filter(a2 => a2 < simRiserAng(ang))
          .map(a2 => ({
            a: a2,
            r: simRiserCap({ dn: out.pd || p.dn, br: q.pd || p.dn, ang: a2, vent, L, di: net.di(out.pd || p.dn) })
          }))
          .find(x => x.r.cap >= s.q);
        add(
          s,
          'riser',
          'bad',
          `${s.name}: перегруз стояка DN${out.pd || p.dn} — расход ${simNum(s.q)} л/с больше пропускной способности ${simNum(R.cap)} л/с (отвод DN${q.pd}, ${simNum(simRiserAng(ang), 1)}°, ${SIMK.vents.find(x => x[0] === vent)[1]}, рабочая высота ${simNum(L, 1)} м); разрежение сорвёт гидрозатворы`,
          alt
            ? `присоедините отвод под ${alt.a}° (${simNum(alt.r.cap)} л/с) или увеличьте диаметр стояка`
            : 'увеличьте диаметр стояка',
          s.q / R.cap,
          `${R.src}; ${SIMK.riser.seal}`
        );
      } else if (s.q > 0.9 * R.cap && s.st === 'ok') {
        s.st = 'warn';
        s.why = `стояк близко к пределу: ${simNum(s.q)} из ${simNum(R.cap)} л/с`;
      }
    }
  }
  // the back-up of a low fixture: a piece that runs full pushes the water out of the lowest outlet above it
  for (const s of segs) {
    if (!errs.some(e => e.key === s.key && e.code === 'over')) continue;
    const fs = up.get(s.key).filter(f => f.z != null);
    if (fs.length < 2) continue;
    const low = fs.reduce((a, b) => (b.z < a.z ? b : a));
    const others = up.get(s.key).filter(f => f.on && f !== low);
    if (!others.length || errs.some(e => e.code === 'backup' && e.fx === low.key)) continue;
    errs.push({
      code: 'backup',
      sev: 'bad',
      key: low.part,
      fx: low.key,
      name: low.n,
      at: low.at || mid(segBy.get(low.part) || s),
      msg: `${low.n}: подпор — ${s.name} ниже по течению переполнен; при работе остальных приборов вода выйдет через самый низкий выпуск (отметка ${simNum(low.z, 0)} мм)`,
      hint: 'устраните переполнение участка: диаметр или уклон',
      num: null,
      src: 'следствие переполнения (сообщающиеся сосуды); отдельного пункта нормы в базе знаний нет'
    });
  }
  // a fitting (and a stub) looks like the nearest real piece below it (or above it at the outlet)
  const real = x => x && x.pipe && !x.stub;
  for (const s of segs) {
    if (real(s)) continue;
    let ref = null;
    for (let k = (T.down.get(s.key) || {}).to; k && !ref; k = (T.down.get(k) || {}).to)
      if (real(segBy.get(k))) ref = segBy.get(k);
    if (!ref)
      ref = T.kids
        .get(s.key)
        .map(c => segBy.get(c))
        .find(real);
    if (s.q > 0 && s.st === 'idle') s.st = 'ok';
    if (ref && s.q > 0) {
      s.hd = ref.vert ? null : ref.hd;
      s.v = ref.v;
      if (ref.st === 'bad' && s.st !== 'bad' && ref.q === s.q) s.st = ref.st;
      s.still = ref.still;
    }
  }
  if (!(scn.hmax > 0))
    missing.add(
      'наибольшее допустимое наполнение — в СП 30.13330.2020 и СП 40-107-2003 задано только наименьшее (0,3); предел можно задать вручную'
    );
  missing.add('наибольший допустимый уклон — в нормах базы знаний не назван: слишком крутой участок не проверяется');
  missing.add(
    'длина и перепад невентилируемого отвода (срыв гидрозатвора на отводе) — в нормах базы знаний не названы'
  );
  if (mode === 'norm')
    assumed.add(
      'расчётный случай: расход каждого участка — по формуле 5 (стояк) СП 30.13330.2020; формула 7 для горизонтального сборного трубопровода не применена — в базе знаний нет формулы часового расхода'
    );
  const sev = { bad: 0, warn: 1 };
  errs.sort((a, b) => sev[a.sev] - sev[b.sev]);
  const outs = segs.filter(s => T.root.has(s.key));
  return {
    segs,
    errs,
    fixtures,
    notes,
    missing: [...missing],
    assumed: [...assumed],
    total: outs.reduce((a, s) => a + (s.q || 0), 0),
    mode,
    ke,
    vent,
    from: o.from || null
  };
}

/**
 * The hint of an overflow: only the DN of the series of the assembly (dns — the DN it has pipes of) are offered. bigger — the next DN of the series that
 * carries the flow at the slope of the piece (or undefined), need — the slope the DN of the piece needs (or null), dn — the DN of the piece, ser — the name
 * of the series. When the series has no bigger DN that carries the flow, the hint says so and offers the slope.
 * @param {number|undefined} bigger
 * @param {number|null} need
 * @param {number} dn
 * @param {number[]} dns
 * @param {string} ser
 * @returns {string}
 */
function simOverHint(bigger, need, dn, dns, ser) {
  const slope = need ? `уклон до ${simMm(need)} мм/м` : '';
  if (bigger) return `увеличьте диаметр до DN${bigger}` + (slope ? ` или ${slope}` : '');
  const list = dns.length ? ` (есть ${dns.map(d => 'DN' + d).join(', ')})` : '';
  const none = `в серии${ser ? ' ' + ser : ''}${list} нет диаметра больше DN${dn}, который пропустит этот расход`;
  return slope ? `${none} — увеличьте ${slope}` : `${none}; уменьшите расход: разделите приборы на две ветки`;
}

/* ---- the network of the project and the scenarios ---- */
/**
 * The network of the system Y on the level for simSolve: the parts of all its visible assemblies with their ports in the level (the fasteners are left out),
 * the links (inside an assembly and between two assemblies docked with each other), the docks with the fixtures and the riser. The row of a fixture and the
 * inner diameters come from the record `sim` of the system.
 * @param {object} Y  the record of the system (asmSys)
 * @returns {{parts:object[],links:Array,docks:object[],di:Function,dns:number[]}}
 */
export function mepsimNet(Y) {
  const sim = (Y && Y.sim) || {};
  // the DN of the series that a hint may offer: those with an inner diameter and with pipes in the library of the series (Y.stock)
  const dns = (sim.dns ? sim.dns() : []).filter(d => !Y || !Y.stock || (Y.stock(d) || []).length > 0);
  const net = {
    parts: [],
    links: [],
    docks: [],
    di: sim.di || (() => null),
    dns,
    ser: (Y && (Y.ser || Y.n)) || '',
    imin: (Y && Y.slopeMin) || null
  };
  if (!Y) return net;
  const asms = query('asm', a => a.sys === Y.id && visible(a));
  const ids = new Set(asms.map(a => a.id));
  for (const e of asms) {
    const W = asmW(e),
      kit = Y.kit;
    for (const pt of e.parts || []) {
      if (Y.isFix && Y.isFix(pt)) continue;
      const ports = kit.ports(pt).map(q => ({
        id: q.id,
        p: W.pt(q.p),
        d: q.d ? W.vec(q.d) : null,
        kind: q.kind || null,
        pd: q.pd || 0,
        closed: !!q.closed
      }));
      if (!ports.length) continue;
      const ax = pt.k !== 'run' && Y.axes ? Y.axes(pt) : [];
      net.parts.push({
        key: e.id + ':' + pt.id,
        asm: e.id,
        id: pt.id,
        pipe: pt.k === 'run',
        dn: (pt.prm && pt.prm.d) || Math.max(0, ...ports.map(q => q.pd)),
        name: kit.name ? kit.name(e, pt) : pt.k,
        ports,
        c: ax.length ? W.pt(ax[0].b) : null
      });
    }
    for (const l of e.links || []) net.links.push([e.id + ':' + l.a.part, l.a.port, e.id + ':' + l.b.part, l.b.port]);
    for (const D of asmDocks(e)) {
      const x = D.x,
        other = byId(x.to.ent);
      if (!other || !D.port) continue;
      const key = e.id + ':' + x.part;
      if (ids.has(other.id)) {
        // two assemblies docked with each other: a link (written once, by the assembly with the smaller id or the only one that keeps the dock)
        const i = String(x.to.port).lastIndexOf(':');
        net.links.push([key, x.port, other.id + ':' + String(x.to.port).slice(0, i), String(x.to.port).slice(i + 1)]);
        continue;
      }
      const w = D.port;
      const xp = Y.xport ? Y.xport(w) : {};
      const fx = !xp.sink && Y.sim && Y.sim.fix ? Y.sim.fix(other, w) : null;
      net.docks.push({
        key,
        port: x.port,
        ent: other.id,
        eport: x.to.port,
        sink: !!xp.sink,
        n: (other.name || w.n || 'Прибор') + '',
        fx: xp.sink
          ? null
          : {
              key: other.id + ':' + x.to.port,
              n: fx ? fx.n : other.name || w.n || 'Прибор',
              row: fx ? fx.row : null,
              w: fx ? fx.w : false,
              note: fx ? fx.note || '' : '',
              z: w.z || 0,
              at: [w.p.x, w.p.y, w.z || 0]
            }
      });
    }
  }
  // a pair of assemblies may keep the dock on both sides: one link is enough
  const seen = new Set();
  net.links = net.links.filter(l => {
    const k = [l[0] + '|' + l[1], l[2] + '|' + l[3]].sort().join('~');
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  return net;
}
/** A new scenario with the name n: nothing runs, the choice of the fixtures by hand. */
const mepsimBlank = (id, n) => ({ id, n, mode: 'man', on: {}, U: null, house: 5, ke: null, hmax: null, vent: 'vent' });
/** The scenarios kept while the project may not be changed (the view-only mode of a phone): the same shape as S.x.sim. */
const MEPSIM_MEM = {};
/**
 * The store of the scenarios of the medium med ('k' — sewer): { cur, list: [{ id, n, mode, on: { '<ent>:<port>': 1 }, U, house, ke, hmax, vent }] }.
 * With `ro` the store of the session is used (nothing is written to the project); `make` creates the record with one scenario when there is none.
 */
export function mepsimStore(med, ro, make) {
  const base = ro ? MEPSIM_MEM : S.x || {};
  if (ro && !MEPSIM_MEM.sim && S.x && S.x.sim) MEPSIM_MEM.sim = JSON.parse(JSON.stringify(S.x.sim));
  if (!base.sim) {
    if (!make) return null;
    base.sim = {};
  }
  if (!base.sim[med]) {
    if (!make) return null;
    base.sim[med] = { cur: 1, list: [mepsimBlank(1, 'Сценарий 1')] };
  }
  return base.sim[med];
}
/** The current scenario of the medium (a blank one while the project has none; nothing is written). */
export function mepsimScn(med, ro) {
  const st = mepsimStore(med, ro, false);
  return (st && (st.list.find(s => s.id === st.cur) || st.list[0])) || mepsimBlank(1, 'Сценарий 1');
}
/**
 * Changes the scenarios of the medium — one undo step of the project (in the view-only mode the project is not touched). fn(store, current scenario).
 * Returns the current scenario after the change.
 */
export function mepsimScnDo(med, ro, fn) {
  if (!ro) pushUndo();
  const st = mepsimStore(med, ro, true);
  fn(st, st.list.find(s => s.id === st.cur) || st.list[0]);
  if (!st.list.length) st.list.push(mepsimBlank(1, 'Сценарий 1'));
  if (!st.list.some(s => s.id === st.cur)) st.cur = st.list[0].id;
  if (!ro) changed();
  return mepsimScn(med, ro);
}
/** Adds a scenario (a copy of the current one when copy is set) and makes it the current one. */
export function mepsimScnAdd(med, ro, copy) {
  return mepsimScnDo(med, ro, (st, cur) => {
    const id = Math.max(0, ...st.list.map(s => s.id)) + 1;
    st.list.push(
      copy && cur ? { ...JSON.parse(JSON.stringify(cur)), id, n: `Сценарий ${id}` } : mepsimBlank(id, `Сценарий ${id}`)
    );
    st.cur = id;
  });
}
