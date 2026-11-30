import { S } from '../../core/document.js';
import { fmt } from '../../core/geom.js';

/**
 * blocks/hvac/dist-box
 *
 * Distribution box (распределительный короб): a rectangular sheet-metal box with one inlet and any number of
 * outlets, each round (Ø) or rectangular (W×H), on any face — left / right / front / back / top / bottom. It is a kind
 * of the ventilation unit (XT.hvu, kind 'dbox'): placement, turning, the duct command starting from its spigots, the
 * ducts following the spigots, leaders and the clash / quantity checks come from air-units.js; this module keeps the
 * geometry of the faces, the sections, the air flow and the 3D of the box.
 *
 * Air flow: the inlet flow L is split between the outlets — by the area of the outlets (the box is a static pressure
 * chamber: the same pressure in front of every outlet gives the same velocity) or by flows set per outlet (the rest
 * shared by area; the outlets then need dampers to balance). Velocities in the inlet, in every outlet and in the box
 * section, and an approximate pressure loss (sudden expansion into the box + the outlet entrance, ρ = 1.2 kg/m³).
 */



/** Faces: centre (from L, W, H), the direction out of the box, the axis along the face, the size of the face. */
export const DB_SIDES = {
  L: {
    n: 'слева',
    c: (L, W, H) => [-L / 2, 0, H / 2],
    dir: [-1, 0, 0],
    u: [0, 1, 0],
    a: (L, W) => W,
    b: (L, W, H) => H
  },
  R: {
    n: 'справа',
    c: (L, W, H) => [L / 2, 0, H / 2],
    dir: [1, 0, 0],
    u: [0, 1, 0],
    a: (L, W) => W,
    b: (L, W, H) => H
  },
  F: { n: 'спереди', c: (L, W, H) => [0, -W / 2, H / 2], dir: [0, -1, 0], u: [1, 0, 0], a: L => L, b: (L, W, H) => H },
  B: { n: 'сзади', c: (L, W, H) => [0, W / 2, H / 2], dir: [0, 1, 0], u: [1, 0, 0], a: L => L, b: (L, W, H) => H },
  T: { n: 'сверху', c: (L, W, H) => [0, 0, H], dir: [0, 0, 1], u: [1, 0, 0], a: L => L, b: (L, W) => W },
  D: { n: 'снизу', c: () => [0, 0, 0], dir: [0, 0, -1], u: [1, 0, 0], a: L => L, b: (L, W) => W }
};
const DB_EXT = 60;
/** Default box: 600×300×250, inlet Ø160 on the left, five outlets 100×50 in front. */
export function dbDefaults() {
  return {
    L: 600,
    W: 300,
    H: 250,
    flow: 300,
    split: 'area',
    inlet: { side: 'L', sec: 'Ø160' },
    outs: [0, 1, 2, 3, 4].map(() => ({ side: 'F', sec: '100×50' }))
  };
}
export const dbDim = e => [+e.L || 600, +e.W || 300, +e.H || 250];
/**
 * A section from its text: «Ø125», «125» — round; «100×50», «100x50», «100*50» — rectangular (width × height).
 * Returns { shape, d } or { shape:'rect', w, h } and the normalised text.
 */
export function dbSec(s) {
  const t = String(s == null ? '' : s)
    .trim()
    .replace(/\s+/g, '')
    .replace(',', '.');
  const m = t.match(/^(\d+(?:\.\d+)?)[x×х*](\d+(?:\.\d+)?)$/i);
  if (m && +m[1] > 0 && +m[2] > 0) {
    const w = Math.round(+m[1]),
      h = Math.round(+m[2]);
    return { shape: 'rect', w, h, txt: `${w}×${h}`, A: (w * h) / 1e6, s: w };
  }
  const r = t.match(/^[øØ⌀d]?(\d+(?:\.\d+)?)$/i);
  const d = r && +r[1] > 0 ? Math.round(+r[1]) : 160;
  return { shape: 'round', d, txt: `Ø${d}`, A: (Math.PI * d * d) / 4 / 1e6, s: d };
}
/** The openings of the box: [{ o (inlet / outlet record), role, i, side, sec, off }] with the offsets resolved. */
function dbOpenings(e) {
  const [L, W, H] = dbDim(e);
  const all = [
    { o: e.inlet || { side: 'L', sec: 'Ø160' }, role: 'in', i: -1 },
    ...(e.outs || []).map((o, i) => ({ o, role: 'out', i }))
  ];
  for (const x of all) {
    x.side = DB_SIDES[x.o.side] ? x.o.side : x.role === 'in' ? 'L' : 'F';
    x.sec = dbSec(x.o.sec);
  }
  // openings without an offset share their face evenly (in the order: the inlet, then the outlets)
  for (const k of Object.keys(DB_SIDES)) {
    const free = all.filter(x => x.side === k && !isFinite(parseFloat(x.o.off)));
    const A = DB_SIDES[k].a(L, W, H);
    free.forEach((x, j) => (x.off = Math.round(-A / 2 + (A * (j + 0.5)) / free.length)));
    for (const x of all) if (x.side === k && isFinite(parseFloat(x.o.off))) x.off = parseFloat(x.o.off);
  }
  return all;
}
/** Spigots in the local frame (z from the bottom of the box): { x, y, z, dir, d, shape, w, hh, role, sys, n, i }. */
export function dbSpigotsL(e) {
  const [L, W, H] = dbDim(e);
  return dbOpenings(e).map(x => {
    const F = DB_SIDES[x.side],
      c = F.c(L, W, H);
    const p = [0, 1, 2].map(k => c[k] + F.u[k] * x.off + F.dir[k] * DB_EXT);
    const rect = x.sec.shape === 'rect';
    return {
      x: p[0],
      y: p[1],
      z: p[2],
      dir: F.dir.slice(),
      d: rect ? x.sec.w : x.sec.d,
      ...(rect ? { shape: 'rect', w: x.sec.w, hh: x.sec.h } : {}),
      role: x.role,
      sys: e.sys || null,
      n: x.role === 'in' ? 'Вход' : `Выход ${x.i + 1}`,
      i: x.i,
      side: x.side,
      off: x.off,
      sec: x.sec
    };
  });
}
/** Box section across the inlet stream, m². */
function dbBoxA(e) {
  const [L, W, H] = dbDim(e);
  const s = (e.inlet && e.inlet.side) || 'L';
  return (s === 'L' || s === 'R' ? W * H : s === 'F' || s === 'B' ? L * H : L * W) / 1e6;
}
/**
 * Air flow through the box: { Q, Ain, vin, vbox, outs:[{ i, A, q, v, set }], sumA, dp, imb }.
 * Q — the inlet flow (m³/h): its own, else the sum of the flows set on the outlets.
 */
export function dbFlow(e) {
  const inl = dbSec(e.inlet && e.inlet.sec);
  const outs = (e.outs || []).map((o, i) => ({ i, sec: dbSec(o.sec), qs: parseFloat(o.q) }));
  const setMode = e.split === 'set';
  const sumSet = outs.reduce((a, o) => a + (setMode && o.qs > 0 ? o.qs : 0), 0);
  let Q = +e.flow || 0;
  if (!Q && setMode) Q = sumSet;
  const rest = Math.max(0, Q - sumSet);
  const freeA = outs.reduce((a, o) => a + (setMode && o.qs > 0 ? 0 : o.sec.A), 0);
  const res = outs.map(o => {
    const set = setMode && o.qs > 0;
    const q = set ? o.qs : freeA > 0 ? (rest * o.sec.A) / freeA : 0;
    return { i: o.i, A: o.sec.A, q, v: o.sec.A > 0 ? q / 3600 / o.sec.A : 0, set, txt: o.sec.txt };
  });
  const sumA = outs.reduce((a, o) => a + o.sec.A, 0);
  const vin = inl.A > 0 ? Q / 3600 / inl.A : 0;
  const Ab = dbBoxA(e);
  const vbox = Ab > 0 ? Q / 3600 / Ab : 0;
  // pressure loss: the inlet expands into the box (Borda–Carnot), the air enters the outlet (ζ 0.5) and speeds up
  const pd = v => 0.6 * v * v;
  const zIn = Ab > 0 ? (1 - Math.min(1, inl.A / Ab)) ** 2 : 1;
  const vmax = res.reduce((a, o) => Math.max(a, o.v), 0),
    vmin = res.reduce((a, o) => Math.min(a, o.v), Infinity);
  const dp = zIn * pd(vin) + 1.5 * pd(vmax);
  return {
    Q,
    Ain: inl.A,
    vin,
    vbox,
    outs: res,
    sumA,
    sumSet,
    dp,
    imb: res.length > 1 && vmin > 0 ? vmax / vmin : 1,
    inTxt: inl.txt
  };
}
const dbN1 = v => (Math.round(v * 10) / 10).toFixed(1).replace('.', ',');
/** Checks of the box: [[level, text]]. */
export function dbChecks(e) {
  const out = [];
  const F = dbFlow(e);
  const vmax = +(S.vent && S.vent.vmax) || 4;
  const [L, W, H] = dbDim(e);
  if (!F.Q) out.push(['warn', 'Распределительный короб: не задан расход на входе.']);
  if (F.vin > vmax) out.push(['warn', `Скорость во входе ${F.inTxt} ${dbN1(F.vin)} м/с — больше ${dbN1(vmax)} м/с.`]);
  for (const o of F.outs)
    if (o.v > vmax)
      out.push(['warn', `Выход ${o.i + 1} ${o.txt}: скорость ${dbN1(o.v)} м/с — больше ${dbN1(vmax)} м/с.`]);
  if (F.outs.length && F.sumA < F.Ain * 0.8)
    out.push(['warn', 'Сумма сечений выходов меньше 80% входа — короб дросселирует поток, растут потери и шум.']);
  if (F.vbox > Math.max(1.5, F.vin * 0.5))
    out.push([
      'warn',
      `Скорость в коробе ${dbN1(F.vbox)} м/с — короб мал для камеры статического давления, расход по выходам выровняется хуже. Увеличьте сечение короба.`
    ]);
  if (e.split === 'set' && F.sumSet > F.Q + 0.5)
    out.push([
      'bad',
      `Заданные расходы выходов (${fmt(Math.round(F.sumSet))} м³/ч) больше расхода на входе (${fmt(F.Q)}).`
    ]);
  if (e.split === 'set' && F.imb > 1.3)
    out.push([
      'info',
      `Скорости в выходах различаются в ${dbN1(F.imb)} раза — для заданных расходов нужны дроссель-клапаны на выходах.`
    ]);
  // every opening fits its face and does not overlap another one
  const sp = dbSpigotsL(e);
  for (const q of sp) {
    const Fc = DB_SIDES[q.side];
    const A = Fc.a(L, W, H),
      B = Fc.b(L, W, H);
    const sa = q.sec.s,
      sb = q.sec.shape === 'rect' ? q.sec.h : q.sec.d;
    if (Math.abs(q.off) + sa / 2 > A / 2 - 10 || sb > B - 20)
      out.push(['bad', `${q.n} ${q.sec.txt} не помещается на грани ${Fc.n} (${fmt(A)}×${fmt(B)} мм).`]);
  }
  for (let a = 0; a < sp.length; a++)
    for (let b = a + 1; b < sp.length; b++) {
      const p = sp[a],
        q = sp[b];
      if (p.side === q.side && Math.abs(p.off - q.off) < (p.sec.s + q.sec.s) / 2 + 20)
        out.push([
          'bad',
          `${p.n} и ${q.n} на грани ${DB_SIDES[p.side].n} перекрываются — раздвиньте (смещение) или уменьшите.`
        ]);
    }
  return out;
}
/** Leader text: mark, size, inlet → outlets, flow. */
export function dbLabel(e, short) {
  const [L, W, H] = dbDim(e);
  const F = dbFlow(e);
  const groups = {};
  for (const o of e.outs || []) {
    const t = dbSec(o.sec).txt;
    groups[t] = (groups[t] || 0) + 1;
  }
  const outs = Object.entries(groups)
    .map(([t, n]) => `${n}×${t}`)
    .join(' + ');
  const head = `${e.name ? e.name + ' · ' : e.sys ? e.sys + ' · ' : ''}Короб ${fmt(L)}×${fmt(W)}×${fmt(H)}`;
  const tail = `L=${fmt(Math.round(F.Q))} м³/ч`;
  if (short) return `${head}\n${F.inTxt} → ${outs}\n${tail}`;
  return `${head}\nвход ${F.inTxt}, выходы ${outs || '—'}\n${tail}, Vвх=${dbN1(F.vin)} м/с`;
}
/** Specification line of the box. */
export function dbSpecName(e) {
  const [L, W, H] = dbDim(e);
  const F = dbFlow(e);
  const groups = {};
  for (const o of e.outs || []) {
    const t = dbSec(o.sec).txt;
    groups[t] = (groups[t] || 0) + 1;
  }
  const outs = Object.entries(groups)
    .map(([t, n]) => `${n}×${t}`)
    .join(' + ');
  return `Короб распределительный ${fmt(L)}×${fmt(W)}×${fmt(H)} мм, оцинкованная сталь: вход ${F.inTxt}, выходы ${outs || '—'}`;
}
/** 3D of the box in its local frame (z from the bottom): the body, the spigots with their collars, flow arrows. */
export function dbBuild(mb, e, col, dark) {
  const [L, W, H] = dbDim(e);
  mb.tag(dbSpecName(e));
  mb.box(-L / 2, -W / 2, 0, L / 2, W / 2, H, col);
  // the seams of the sheet: folds along the edges
  mb.tag('Фальцы короба');
  const t = 6;
  for (const [x0, y0, x1, y1] of [
    [-L / 2 - t / 2, -W / 2 - t / 2, L / 2 + t / 2, -W / 2 + t / 2],
    [-L / 2 - t / 2, W / 2 - t / 2, L / 2 + t / 2, W / 2 + t / 2],
    [-L / 2 - t / 2, -W / 2, -L / 2 + t / 2, W / 2],
    [L / 2 - t / 2, -W / 2, L / 2 + t / 2, W / 2]
  ]) {
    mb.box(x0, y0, H - t, x1, y1, H + 1, dark);
    mb.box(x0, y0, -1, x1, y1, t, dark);
  }
  for (const q of dbSpigotsL(e)) {
    mb.tag(`${q.n}: ${q.sec.txt}`);
    const base = [q.x - q.dir[0] * DB_EXT, q.y - q.dir[1] * DB_EXT, q.z - q.dir[2] * DB_EXT];
    const tip = [q.x, q.y, q.z];
    const ring0 = [q.x - q.dir[0] * 30, q.y - q.dir[1] * 30, q.z - q.dir[2] * 30],
      ring1 = [q.x - q.dir[0] * 20, q.y - q.dir[1] * 20, q.z - q.dir[2] * 20];
    if (q.shape === 'rect') {
      mb.obox(base, tip, q.w, q.hh, col);
      mb.obox(ring0, ring1, q.w + 12, q.hh + 12, dark);
    } else {
      mb.smooth(true);
      mb.tube(base, tip, q.d / 2, col, 24);
      mb.tube(ring0, ring1, q.d / 2 + 3, dark, 24);
      mb.smooth(false);
    }
  }
}
/** Flows per spigot for the plan labels: { 'in' | i → m³/h }. */
export function dbSpigotFlows(e) {
  const F = dbFlow(e);
  const m = { in: F.Q };
  for (const o of F.outs) m[o.i] = o.q;
  return m;
}

