import { roomAt } from '../building/slabs/floors.js';
import { byId } from '../building/walls/walls.js';
import { kw, startCmd } from '../commands/commands.js';
import { defineTools } from '../commands/tools.js';
import { ceilAt, lcEdit, lcOf } from './lights.js';
import { pendDrop } from './pendants.js';
import { TMK, tmodPos, trackZ } from './tracks.js';
import { isLight } from './wiring.js';
import { DEVK } from '../routing/engineering-data.js';
import { esc } from '../uikit/dom.js';
import { cR, xGroups, xRows } from '../uikit/forms.js';
import { log } from '../uikit/messages.js';
import { drawEnt, pathPoly } from '../view2d/render.js';
import { w2s } from '../view2d/viewport.js';
import { setView } from '../view3d/build.js';
import { sceneState } from '../view3d/scene.js';
import { S, documentState, ensureLayer, layerOn, view, visible } from '../../core/document.js';
import { areaPickDist, closedSegs } from '../../core/entity-geometry.js';
import { $, C, TFONT, cin, ctx } from '../../core/env.js';
import { P, clamp, dist, fmt, inPoly, polyArea, polyCentroid, segPt } from '../../core/geom.js';
import { addEnt, changed, pushUndo } from '../../core/history.js';
import { entsSet, selDel } from '../../core/model-api.js';
import { XT } from '../../core/xt.js';
import { openObj } from '../../ui/object-dialog.js';
import { updateProps } from '../../ui/properties.js';
import { selectAndShow } from '../../ui/side-panel.js';
import { hideMenus, placePop } from '../../ui/toolbar.js';
import { setWS } from '../../ui/workspaces.js';

/**
 * blocks/electrical/photometry
 *
 * Lighting calculation. Light fittings get photometric data from IES files (IESNA LM-63, type C) or a default
 * distribution built from the beam angle and the luminous flux. A calculation zone (XT.lcalc, a room outline)
 * computes the illuminance on the reference plane point by point (direct light + a uniform inter-reflected
 * component), applies the maintenance factor and compares the average with the norm of the room type
 * (СП 52.13330.2016 / СанПиН 1.2.3685-21). The plan shows a false-colour heat map.
 */























/** Norms for residential rooms: average maintained illuminance on the reference plane (h, mm). */
const LNORM = {
  living: { n: 'Жилая комната, гостиная, спальня', E: 150, h: 0 },
  kitchen: { n: 'Кухня', E: 150, h: 0 },
  kids: { n: 'Детская', E: 200, h: 0 },
  study: { n: 'Кабинет, библиотека', E: 300, h: 800 },
  bath: { n: 'Ванная, санузел, душевая', E: 50, h: 0 },
  hall: { n: 'Коридор, холл, прихожая', E: 50, h: 0 },
  wardrobe: { n: 'Гардеробная, кладовая', E: 50, h: 0 },
  worktop: { n: 'Кухня: рабочая зона столешницы (рекомендация)', E: 300, h: 900, rec: true }
};
const EFF = 85; // lm/W assumed when neither IES nor flux is given

/* ---------- IES (LM-63) ---------- */
const IESC = new Map();
/** Parses an IES file. Returns { name, lm, W, V:[deg], H:[deg], I:[[cd]] (per H angle), abs } or throws. */
function parseIES(text) {
  const lines = String(text).replace(/\r/g, '').split('\n');
  const kw = {};
  let i = 0;
  for (; i < lines.length; i++) {
    const l = lines[i].trim();
    const m = l.match(/^\[(\w+)\]\s*(.*)$/);
    if (m) kw[m[1].toUpperCase()] = (kw[m[1].toUpperCase()] ? kw[m[1].toUpperCase()] + ' ' : '') + m[2];
    if (/^TILT\s*=/i.test(l)) break;
  }
  if (i >= lines.length) throw new Error('В файле нет строки TILT= — это не IES');
  const tilt = lines[i].split('=')[1].trim().toUpperCase();
  const nums = lines
    .slice(i + 1)
    .join(' ')
    .trim()
    .split(/[\s,]+/)
    .filter(Boolean)
    .map(Number);
  let k = 0;
  if (tilt === 'INCLUDE') {
    k++; // lamp-to-luminaire geometry
    const n = nums[k++];
    k += 2 * n;
  }
  const [nL, lmL, mult, nV, nH, ptype] = nums.slice(k, k + 6);
  k += 10; // + units, width, length, height
  const bf = nums[k++];
  k++; // future use
  const W = nums[k++];
  const V = nums.slice(k, (k += nV)),
    H = nums.slice(k, (k += nH));
  const I = [];
  for (let h = 0; h < nH; h++) I.push(nums.slice(k, (k += nV)).map(c => c * mult * (bf || 1)));
  if (I.length !== nH || I.some(r => r.length !== nV || r.some(x => !isFinite(x))))
    throw new Error('Не хватает значений силы света');
  if (ptype !== 1) throw new Error('Поддерживается фотометрия типа C (обычные светильники)');
  const d = {
    name: kw.LUMINAIRE || kw.LUMCAT || kw.MANUFAC || 'IES',
    manuf: kw.MANUFAC || '',
    W,
    V,
    H,
    I,
    abs: lmL < 0
  };
  d.lm = lmL > 0 ? nL * lmL : iesFlux(d);
  d.beam = iesBeam(d);
  return d;
}
/** Candela at vertical angle g (deg from nadir) and horizontal angle c (deg), with the usual symmetries. */
function iesCd(d, g, c) {
  const { V, H, I } = d;
  if (g < V[0] || g > V[V.length - 1]) return 0;
  let cc = ((c % 360) + 360) % 360;
  const hMax = H[H.length - 1];
  if (H.length === 1) cc = H[0];
  else if (hMax === 90) {
    cc = cc > 180 ? 360 - cc : cc;
    cc = cc > 90 ? 180 - cc : cc;
  } else if (hMax === 180) cc = cc > 180 ? 360 - cc : cc;
  const iv = Math.max(0, V.findIndex(v => v >= g) - 1);
  const v0 = V[iv],
    v1 = V[Math.min(iv + 1, V.length - 1)];
  const tv = v1 > v0 ? (g - v0) / (v1 - v0) : 0;
  const ih = Math.max(0, H.findIndex(h => h >= cc) - 1);
  const h0 = H[ih],
    h1 = H[Math.min(ih + 1, H.length - 1)];
  const th = h1 > h0 ? (cc - h0) / (h1 - h0) : 0;
  const at = (a, b) => I[a][b];
  const j1 = Math.min(iv + 1, V.length - 1),
    k1 = Math.min(ih + 1, H.length - 1);
  return (1 - th) * ((1 - tv) * at(ih, iv) + tv * at(ih, j1)) + th * ((1 - tv) * at(k1, iv) + tv * at(k1, j1));
}
function iesFlux(d) {
  let F = 0;
  const step = 2.5,
    cs = 15;
  for (let g = step / 2; g < 180; g += step) {
    const dOm =
      (2 * Math.PI * (Math.cos(((g - step / 2) * Math.PI) / 180) - Math.cos(((g + step / 2) * Math.PI) / 180))) /
      (360 / cs);
    for (let c = 0; c < 360; c += cs) F += iesCd(d, g, c) * dOm;
  }
  return Math.round(F);
}
/** Full beam angle at half maximum (FWHM) in the C0 plane, deg. */
function iesBeam(d) {
  const I0 = Math.max(...d.I[0]);
  for (let g = 0; g <= 90; g += 0.5) if (iesCd(d, g, 0) < I0 / 2) return Math.round(2 * g);
  return 180;
}
function iesOf(id) {
  if (!id || !S.x.ies || !S.x.ies[id]) return null;
  if (IESC.has(id)) return IESC.get(id);
  let d = null;
  try {
    d = parseIES(S.x.ies[id].text);
  } catch (err) {
    console.warn('IES', err);
  }
  IESC.set(id, d);
  return d;
}
/** Stores an IES file in the project library (S.x.ies) and returns its id. */
export function addIES(name, text) {
  const d = parseIES(text); // throws on a bad file
  S.x.ies = S.x.ies || {};
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  const id = 'ies' + (h >>> 0).toString(36);
  S.x.ies[id] = { name: name || d.name, text };
  IESC.delete(id);
  return id;
}

/* ---------- light sources ---------- */
/** Photometry of a light: { lm, cd(g, c), beam, src: 'IES'|'default' }. */
function photOf(e) {
  const lc = e.type === 'dev' ? lcOf(e) : e;
  const d = e.type === 'dev' ? iesOf(lc.ies) : null;
  const pw = +e.pw || (e.type === 'tmod' ? (TMK[e.kind] || {}).pw : (DEVK[e.kind] || {}).pw) || 10;
  if (d) {
    const k = +lc.lm > 0 ? +lc.lm / d.lm : 1;
    return { lm: d.lm * k, cd: (g, c) => iesCd(d, g, c) * k, beam: d.beam, src: 'IES', d };
  }
  // default: cos^m distribution with the half-intensity angle = beam / 2
  const lm = +lc.lm > 0 ? +lc.lm : pw * EFF;
  const kind = e.kind;
  const diffuse = ['lchand', 'lpend', 'lsurf', 'lwall', 'lpendL', 'lring', 'wash', 'grid', 'lin', 'pend'].includes(
    kind
  );
  const beam = diffuse ? 120 : clamp(+lc.beam || 36, 8, 120);
  const m = Math.log(0.5) / Math.log(Math.cos(((beam / 2) * Math.PI) / 180));
  const down = kind === 'lwall' ? 0.5 : kind === 'lchand' ? 0.75 : 1; // share of the flux going down
  const I0 = (lm * down * (m + 1)) / (2 * Math.PI);
  return { lm, cd: g => (g < 90 ? I0 * Math.pow(Math.cos((g * Math.PI) / 180), m) : 0), beam, src: 'default' };
}
/** All luminaires with position (mm), aiming axis and rotation. */
function sources() {
  const out = [];
  for (const e of S.ents) {
    if (!visible(e)) continue;
    if (isLight(e)) {
      lcOf(e);
      let z = DEVK[e.kind].mount === 'ceil' ? ceilAt(e.p) - 5 : (e.z || 1700) + 100;
      if (e.kind === 'lpend' || e.kind === 'lchand' || e.kind === 'lpendL' || e.kind === 'lring')
        z -= pendDrop(e, ceilAt(e.p));
      out.push({ e, p: e.p, z, axis: [0, 0, -1], rot: e.rot || 0, ph: photOf(e) });
    }
    if (e.type === 'tmod') {
      const q = tmodPos(e);
      if (!q) continue;
      const tilt = e.kind === 'spot' || e.kind === 'spot2' ? ((+e.tilt || 0) * Math.PI) / 180 : 0;
      const drop = e.kind === 'pend' ? 600 : 80;
      out.push({
        e,
        p: q.p,
        z: trackZ(q.tr) - drop,
        axis: [Math.sin(tilt) * q.u.x, Math.sin(tilt) * q.u.y, -Math.cos(tilt)],
        rot: Math.atan2(q.u.y, q.u.x),
        ph: photOf(e)
      });
    }
  }
  return out;
}
/** Direct horizontal illuminance (lx) at a point (mm) from the given sources. */
function Edirect(srcs, x, y, h) {
  let E = 0;
  for (const s of srcs) {
    const vx = (x - s.p.x) / 1000,
      vy = (y - s.p.y) / 1000,
      vz = (h - s.z) / 1000;
    if (vz >= -0.01) continue;
    const d2 = vx * vx + vy * vy + vz * vz,
      d = Math.sqrt(d2);
    // angle between the luminaire axis and the ray (vertical angle of type C photometry) and the C plane
    const cg = (vx * s.axis[0] + vy * s.axis[1] + vz * s.axis[2]) / d;
    const g = (Math.acos(clamp(cg, -1, 1)) * 180) / Math.PI;
    const c = ((Math.atan2(vy, vx) - s.rot) * 180) / Math.PI;
    E += (s.ph.cd(g, c) * (-vz / d)) / d2;
  }
  return E;
}

/* ---------- calculation zone ---------- */
export function lcalcDefaults() {
  return { room: 'living', h: null, step: 0, kz: 1.4, rc: 0.7, rw: 0.5, rf: 0.2, refl: true, show: true };
}
const LCC = new Map();
const LC_STEP_MIN = 50,
  LC_CELLS_MAX = 40000;
/**
 * The grid pitch of a calculation zone kept within reason: not finer than 50 mm and not more than 40 000 cells over the
 * bounding box w × h (mm). Returns { step, note } — note is a message when the asked pitch was changed, else ''.
 */
function lcalcStep(asked, w, h) {
  let step = Math.max(LC_STEP_MIN, asked || LC_STEP_MIN);
  const cells = s => Math.max(1, Math.round(w / s)) * Math.max(1, Math.round(h / s));
  while (cells(step) > LC_CELLS_MAX) step = Math.ceil(step * 1.1);
  const note =
    Math.round(step) !== Math.round(asked)
      ? `Шаг сетки ${Math.round(asked)} мм заменён на ${step} мм: не мельче ${LC_STEP_MIN} мм и не больше ${LC_CELLS_MAX} точек.`
      : '';
  return { step, note };
}
/** Calculation of a zone: grid of maintained illuminance and the statistics. Cached by document version. */
export function lcalcRun(e) {
  const key = documentState.docVer + JSON.stringify([e.pts, e.room, e.h, e.step, e.kz, e.rc, e.rw, e.rf, e.refl]);
  const c = LCC.get(e.id);
  if (c && c.key === key) return c.r;
  const N = LNORM[e.room] || LNORM.living;
  const h = e.h != null && e.h !== '' ? +e.h : N.h;
  const poly = e.pts;
  const xs = poly.map(p => p.x),
    ys = poly.map(p => p.y);
  const bb = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  const dmax = Math.max(bb.x1 - bb.x0, bb.y1 - bb.y0) / 1000;
  // grid pitch per ГОСТ Р 55710-2013 (EN 12464-1): p = 0,2 · 5^lg(d), m
  const step0 =
    +e.step > 0 ? +e.step : clamp(Math.round(0.2 * Math.pow(5, Math.log10(Math.max(dmax, 1))) * 1000), 100, 1000);
  const { step, note: stepNote } = lcalcStep(step0, bb.x1 - bb.x0, bb.y1 - bb.y0);
  const srcs = sources().filter(s => inPoly(s.p, poly) || distToPolyEdge(poly, s.p) < 150);
  // inter-reflected component: total flux into a sphere of the room surfaces (uniform)
  const A = Math.abs(polyArea(poly)) / 1e6,
    Pm = closedSegs(poly).reduce((a, q) => a + dist(q.a, q.b), 0) / 1000;
  const Hroom = (ceilAt(polyCentroid(poly)) || S.ceil || 2700) / 1000;
  const Aw = Pm * Hroom,
    As = 2 * A + Aw;
  const rho = (A * (+e.rc || 0) + Aw * (+e.rw || 0) + A * (+e.rf || 0)) / As;
  const Phi = srcs.reduce((a, s) => a + s.ph.lm, 0);
  const Eind = e.refl !== false && As > 0 ? (Phi * rho) / (As * (1 - rho)) : 0;
  const kz = Math.max(1, +e.kz || 1);
  const pts = [];
  const nx = Math.max(1, Math.round((bb.x1 - bb.x0) / step)),
    ny = Math.max(1, Math.round((bb.y1 - bb.y0) / step));
  const sx = (bb.x1 - bb.x0) / nx,
    sy = (bb.y1 - bb.y0) / ny;
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const x = bb.x0 + (i + 0.5) * sx,
        y = bb.y0 + (j + 0.5) * sy;
      if (!inPoly(P(x, y), poly)) continue;
      pts.push({ x, y, i, j, E: (Edirect(srcs, x, y, h) + Eind) / kz });
    }
  // no spread: a fine grid has tens of thousands of points
  let Esum = 0,
    Emin = Infinity,
    Emax = -Infinity;
  for (const p of pts) {
    Esum += p.E;
    if (p.E < Emin) Emin = p.E;
    if (p.E > Emax) Emax = p.E;
  }
  const Eavg = pts.length ? Esum / pts.length : 0;
  if (!pts.length) Emin = Emax = 0;
  const W = srcs.reduce((a, s) => a + (+s.e.pw || 0), 0);
  const r = {
    N,
    h,
    step,
    stepNote,
    sx,
    sy,
    pts,
    Eavg,
    Emin,
    Emax,
    U0: Eavg ? Emin / Eavg : 0,
    ok: Eavg >= N.E,
    srcs: srcs.length,
    Phi,
    Eind: Eind / kz,
    A,
    W,
    wm2: A ? W / A : 0
  };
  LCC.set(e.id, { key, r });
  return r;
}
function distToPolyEdge(poly, p) {
  let m = Infinity;
  for (const q of closedSegs(poly)) m = Math.min(m, dist(segPt(q.a, q.b, p), p));
  return m;
}
/** False colour for E relative to the norm: blue (0) → green (norm) → red (2× norm). */
function heatCol(v, En, a = 0.55) {
  const t = clamp(v / (2 * En), 0, 1);
  const stops = [
    [0, [40, 70, 200]],
    [0.25, [40, 170, 230]],
    [0.5, [60, 200, 90]],
    [0.75, [240, 210, 60]],
    [1, [230, 70, 50]]
  ];
  let k = 0;
  while (k < stops.length - 2 && t > stops[k + 1][0]) k++;
  const [t0, c0] = stops[k],
    [t1, c1] = stops[k + 1];
  const u = (t - t0) / (t1 - t0);
  return `rgba(${c0.map((c, i) => Math.round(c + (c1[i] - c) * u)).join(',')},${a})`;
}

XT.lcalc = {
  layer: 'Светорасчёт',
  anno: true,
  prims: e => closedSegs(e.pts),
  dist: (e, p) => areaPickDist(e.pts, p),
  keys: e => e.pts.map(p => ({ p, k: 'end' })),
  sample: e => e.pts,
  map: (n, e, f) => {
    n.pts = e.pts.map(f);
  },
  grips: (e, set) => e.pts.map((v, i) => ({ p: v, apply: set((n, p) => (n.pts[i] = p)) })),
  draw(e, color, o, ghost) {
    ctx.save();
    if (!ghost && e.show !== false) {
      const R = lcalcRun(e);
      const En = R.N.E;
      pathPoly(e.pts);
      ctx.clip();
      for (const q of R.pts) {
        const a = w2s(P(q.x - R.sx / 2, q.y + R.sy / 2)),
          b = w2s(P(q.x + R.sx / 2, q.y - R.sy / 2));
        ctx.fillStyle = heatCol(q.E, En);
        ctx.fillRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x) + 0.6, Math.abs(b.y - a.y) + 0.6);
      }
      const cell = Math.min(R.sx, R.sy) * view.k;
      if (cell > 26) {
        ctx.fillStyle = 'rgba(10,12,14,.85)';
        ctx.font = `${Math.min(11, cell / 3)}px ${TFONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (const q of R.pts) {
          const s = w2s(P(q.x, q.y));
          ctx.fillText(String(Math.round(q.E)), s.x, s.y);
        }
      }
      ctx.restore();
      ctx.save();
      const g = w2s(polyCentroid(e.pts));
      ctx.font = `600 12px ${TFONT}`;
      ctx.textAlign = 'center';
      const txt = `Eср ${Math.round(R.Eavg)} лк ${R.ok ? '≥' : '<'} ${En} · Emin ${Math.round(R.Emin)} · U0 ${R.U0.toFixed(2)}`;
      const tw = ctx.measureText(txt).width + 12;
      ctx.fillStyle = 'rgba(15,17,20,.75)';
      ctx.fillRect(g.x - tw / 2, g.y - 24, tw, 18);
      ctx.fillStyle = R.ok ? '#7be08f' : '#ff8a7a';
      ctx.fillText(txt, g.x, g.y - 11);
    }
    ctx.strokeStyle = ghost ? C.ghost : o.sel ? C.sel : '#f2d15e';
    ctx.setLineDash([8, 4]);
    ctx.lineWidth = o.hover ? 2 : 1.2;
    pathPoly(e.pts);
    ctx.stroke();
    ctx.restore();
  },
  k3: () => null,
  group: e => `Светорасчёт: ${(LNORM[e.room] || LNORM.living).n}`,
  panel(e) {
    const R = lcalcRun(e);
    const N = R.N;
    const res =
      cR('Норма', `${N.E} лк${N.rec ? ' (рекомендация)' : ''} на высоте ${fmt(R.h)} мм`) +
      cR(
        'Eср (с Кз)',
        `<b class="${R.ok ? 'ok' : 'bad'}">${Math.round(R.Eavg)} лк</b> ${R.ok ? '— норма выполнена' : '— ниже нормы'}`
      ) +
      cR('Emin / Emax', `${Math.round(R.Emin)} / ${Math.round(R.Emax)} лк`) +
      cR('Равномерность U0 = Emin/Eср', R.U0.toFixed(2)) +
      cR('Отражённая составляющая', `${Math.round(R.Eind)} лк`) +
      cR('Светильников / поток', `${R.srcs} шт · ${Math.round(R.Phi)} лм`) +
      cR('Удельная мощность', `${R.wm2.toFixed(1)} Вт/м² (${R.W} Вт на ${R.A.toFixed(1)} м²)`) +
      cR('Сетка', `${fmt(Math.round(R.sx))}×${fmt(Math.round(R.sy))} мм · ${R.pts.length} точек`) +
      (R.stepNote ? `<dt></dt><dd class="hint" style="text-align:left">${esc(R.stepNote)}</dd>` : '') +
      `<dt></dt><dd class="hint" style="text-align:left">Норма — средняя освещённость на условной рабочей поверхности по СП 52.13330.2016 / СанПиН 1.2.3685-21; расчёт с коэффициентом запаса Кз. Шаг сетки — ГОСТ Р 55710-2013. Отражённая составляющая — по методу коэффициента использования (равномерно по помещению). Проверьте значения по действующей редакции норм.</dd>` +
      legendHTML(N.E);
    return xGroups(e, [
      [
        'Светорасчёт',
        N.n,
        [
          ['Тип помещения (норма)', 'room', 's', Object.entries(LNORM).map(([k, v]) => [k, `${v.n} — ${v.E} лк`])],
          ['Высота расчётной плоскости, мм (пусто — по норме)', 'h', 't'],
          ['Шаг сетки, мм (0 — по ГОСТ Р 55710)', 'step', 'n'],
          ['Коэффициент запаса Кз', 'kz', 'n'],
          ['Отражённый свет', 'refl', 'b'],
          ['ρ потолка', 'rc', 'n'],
          ['ρ стен', 'rw', 'n'],
          ['ρ пола', 'rf', 'n'],
          ['Показывать тепловую карту', 'show', 'b']
        ]
      ],
      ['Результат', `${Math.round(R.Eavg)} лк`, res]
    ]);
  },
  fields: () => [],
  spec() {}
};
function legendHTML(En) {
  const st = [0, 0.5, 1, 1.5, 2].map(k => Math.round(k * En));
  return `<dt></dt><dd><div style="height:10px;border-radius:3px;background:linear-gradient(90deg,${[0, 0.25, 0.5, 0.75, 1].map(t => heatCol(t * 2 * En, En, 1)).join(',')})"></div><div style="display:flex;justify-content:space-between;font-size:10px">${st.map(v => `<span>${v}</span>`).join('')}</div></dd>`;
}
export function lcalcChecks(e) {
  const R = lcalcRun(e);
  const note = R.stepNote ? [['info', R.stepNote]] : [];
  if (!R.srcs) return [['warn', 'В зоне светорасчёта нет светильников.'], ...note];
  if (!R.ok)
    return [
      [R.N.rec ? 'info' : 'warn', `Освещённость ${Math.round(R.Eavg)} лк ниже нормы ${R.N.E} лк (${R.N.n}).`],
      ...note
    ];
  return note;
}

/* ---------- light panel: photometry rows ---------- */
export function photometryRows(e) {
  const lc = lcOf(e);
  const lib = Object.entries(S.x.ies || {});
  const ph = photOf(e);
  const rows = [
    ['Фотометрия (IES)', 'lc.ies', 's', [['', '— по умолчанию (угол луча)'], ...lib.map(([id, v]) => [id, v.name])]],
    ['Световой поток, лм (пусто — из IES / Вт×85)', 'lc.lm', 't']
  ];
  return (
    xRows({ ...e, lc }, rows) +
    cR('', `<button class="btn" data-ies-load="${esc(e.id)}">Загрузить IES…</button>`) +
    cR('Поток / луч', `${Math.round(ph.lm)} лм · ${ph.beam}°${ph.src === 'IES' ? ' · ' + esc(ph.d.name) : ''}`) +
    cR('КСС', kssSVG(ph))
  );
}
/** Polar intensity curve (C0 plane), cd/klm. */
function kssSVG(ph) {
  const R = 60,
    pts = [];
  let mx = 1;
  const vals = [];
  for (let g = 0; g <= 180; g += 5) {
    const v = (ph.cd(g, 0) / ph.lm) * 1000;
    vals.push([g, v]);
    mx = Math.max(mx, v);
  }
  for (const [g, v] of vals) {
    const a = (g * Math.PI) / 180,
      r = (v / mx) * R;
    pts.push([70 + r * Math.sin(a), 10 + r * Math.cos(a)]);
  }
  for (const [g, v] of vals.slice().reverse()) {
    const a = (g * Math.PI) / 180,
      r = (v / mx) * R;
    pts.push([70 - r * Math.sin(a), 10 + r * Math.cos(a)]);
  }
  return `<svg viewBox="0 0 140 80" style="width:140px;background:#f4f2ee;border-radius:4px"><circle cx="70" cy="10" r="${R}" fill="none" stroke="#ccc"/><circle cx="70" cy="10" r="${R / 2}" fill="none" stroke="#ddd"/><path d="M${pts.map(p => p.map(v => v.toFixed(1)).join(',')).join('L')}Z" fill="rgba(240,180,76,.35)" stroke="#c98a1a"/><text x="4" y="76" font-size="8">${Math.round(mx)} кд/клм</text></svg>`;
}

/* ---------- command and wiring ---------- */
function mkLcalc(rect = false) {
  let a = rect ? 'rect' : null;
  const room = mkLcalc.room || 'living';
  return {
    name: 'lcalc',
    prompt: () =>
      a
        ? 'Второй угол прямоугольной зоны:'
        : 'Светорасчёт: щёлкните внутри помещения (контур найдётся по стенам) или [Прямоугольник]:',
    onInput(s) {
      if (kw(s, 'п', 'прямоугольник', 'r')) {
        a = 'rect';
        return true;
      }
      return false;
    },
    onPoint(p) {
      if (a && a !== 'rect') {
        const pts = [a, P(p.x, a.y), p, P(a.x, p.y)];
        addEnt({ type: 'lcalc', pts, ...lcalcDefaults(), room, layer: ensureLayer('Светорасчёт') });
        return 'end';
      }
      if (a === 'rect') {
        a = p;
        return;
      }
      const R = roomAt(p);
      if (!R || !R.poly || R.poly.length < 3) {
        log('Помещение не найдено — задайте зону прямоугольником (П)', true);
        a = 'rect';
        return;
      }
      addEnt({ type: 'lcalc', pts: R.poly, ...lcalcDefaults(), room, layer: ensureLayer('Светорасчёт') });
      return 'end';
    },
    preview(cur) {
      if (a && a !== 'rect')
        drawEnt({ type: 'lcalc', pts: [a, P(cur.x, a.y), cur, P(a.x, cur.y)], show: false }, 'ghost');
    }
  };
}
defineTools({
  lcalc: {
    command: { t: 'СВЕТОРАСЧЁТ', m: mkLcalc, a: ['lcalc', 'светорасчет', 'светорасчёт', 'освещенность'] },
    title: 'Светорасчёт помещения (тепловая карта, нормы) · СВЕТОРАСЧЁТ',
    icon: '<circle cx="10" cy="5" r="2.5"/><path d="M6 9l-3 8M14 9l3 8M3 17h14"/><path d="M7 13h6" opacity=".6"/>',
    help: 'Светорасчёт: щёлкните внутри помещения — зона расчёта по контуру стен. Тип помещения (норма), высота плоскости, Кз и отражения — в свойствах. IES загружается в свойствах светильника.'
  }
});
/** Header button «Светорасчёт»: new zones, list of zones with results, heat maps on/off, IES for selected lights. */
function lcalcMenu(btn) {
  const m = $('#flymenu');
  m.classList.remove('grpm');
  const zones = S.ents.filter(e => e.type === 'lcalc');
  const room = mkLcalc.room || 'living';
  const run = rect => {
    if (sceneState.viewMode === '3d' || sceneState.viewMode === 'spec') setView('plan');
    mkLcalc.room = room;
    layerOn('Светорасчёт');
    setWS('elec');
    startCmd('lcalc', mkLcalc(rect));
  };
  const lights = [...S.sel].map(byId).filter(e => e && isLight(e));
  const allOn = zones.length && zones.every(z => z.show !== false);
  const items = [
    [`＋ Зона: щёлкнуть внутри помещения`, () => run(false)],
    ['＋ Зона прямоугольником', () => run(true)],
    [
      `Тип новой зоны: ${LNORM[room].n} (${LNORM[room].E} лк) — сменить`,
      () => {
        const k = Object.keys(LNORM);
        mkLcalc.room = k[(k.indexOf(room) + 1) % k.length];
        lcalcMenu(btn);
      },
      true
    ],
    ...zones.map(z => {
      const r = lcalcRun(z);
      return [
        `${r.ok ? '✓' : '✗'} №${z.id} · ${(LNORM[z.room] || LNORM.living).n} · Еср ${Math.round(r.Eavg)} / ${r.N.E} лк`,
        () => {
          layerOn('Светорасчёт');
          setWS('elec');
          selectAndShow(z.id);
          openObj(z);
        },
        false,
        () => {
          pushUndo();
          entsSet(S.ents.filter(e => e !== z));
          selDel(z.id);
          changed();
          lcalcMenu(btn);
        }
      ];
    }),
    ...(zones.length
      ? [
          [
            `Тепловые карты: ${allOn ? 'показаны — скрыть' : 'скрыты — показать'}`,
            () => {
              pushUndo();
              zones.forEach(z => (z.show = !allOn));
              changed();
            }
          ]
        ]
      : []),
    [
      lights.length
        ? `Загрузить IES в выбранные светильники (${lights.length})…`
        : 'IES: выберите светильники на плане, затем загрузите файл',
      () => lights.length && pickIES(lights)
    ]
  ];
  m.innerHTML =
    `<div class="mh">Светорасчёт · СП 52.13330 / ГОСТ Р 55710</div>` +
    items
      .map(([n, , , del], i) =>
        del
          ? `<div style="display:flex;gap:2px"><button data-i="${i}" style="flex:1;min-width:0" title="Открыть расчёт: параметры и результаты">${esc(n)}</button><button data-d="${i}" style="width:auto;flex:none;color:var(--danger)" title="Удалить этот расчёт" aria-label="Удалить расчёт">✕</button></div>`
          : `<button data-i="${i}">${esc(n)}</button>`
      )
      .join('');
  m.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.d != null) return items[+b.dataset.d][3]();
    const it = items[+b.dataset.i];
    if (!it[2]) m.hidden = true;
    it[1]();
    if (!it[2]) cin.focus({ preventScroll: true });
  };
  hideMenus();
  const r = btn.getBoundingClientRect();
  m.hidden = false;
  placePop(m, Math.min(r.left, innerWidth - m.offsetWidth - 8), r.bottom + 6);
}
/** File picker: loads an IES file into the project and assigns it to the given lights. */
function pickIES(lights) {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = '.ies,.IES,text/plain';
  inp.onchange = async () => {
    const f = inp.files && inp.files[0];
    if (!f) return;
    try {
      const text = await f.text();
      pushUndo();
      const id = addIES(f.name.replace(/\.ies$/i, ''), text);
      for (const e of lights) lcEdit(e).ies = id;
      changed();
      updateProps();
      const d = iesOf(id);
      log(`IES загружен: ${d.name} · ${Math.round(d.lm)} лм · луч ${d.beam}° → светильников: ${lights.length}`);
    } catch (err) {
      log('Не удалось прочитать IES: ' + (err.message || err), true);
    }
  };
  inp.click();
}
/** Wires the «Загрузить IES…» buttons of the light panel. Called once by app/boot.js. */
export function initPhotometry() {
  $('#bLC').onclick = ev => lcalcMenu(ev.currentTarget);
  document.addEventListener('click', ev => {
    const b = ev.target.closest && ev.target.closest('[data-ies-load]');
    if (!b) return;
    const e = byId(+b.dataset.iesLoad);
    if (e) pickIES([e]);
  });
}

