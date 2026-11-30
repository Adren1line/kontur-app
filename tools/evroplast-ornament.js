#!/usr/bin/env node
// Орнамент плинтуса Европласт из OBJ (3ds Max): один период вдоль длины → models/src/interior/evroplast/<артикул>.orn.json.
//   node tools/evroplast-ornament.js <файл.obj> <артикул> [--faces 2500] [--period <мм>]
// Что делает: читает вершины и четырёхугольники (мм, длина вдоль X, сечение в плоскости YZ — как в DXF: u = Y, v = Z); находит период повторения по
// автокорреляции плотности вершин вдоль X; вырезает один период плоскостями x = a и x = a + период (треугольники режутся); убирает грани, обращённые
// к стене; сваривает и упрощает (tools/mesh-simplify.js: квадрики, границы периода держатся штрафными плоскостями); переводит вершины в систему сечения
// программы (то же преобразование, что у контура сечения из DXF: tools/evroplast-profiles.js, convert → xf). Данные: Int16 с шагом 0,05 мм
// (t вдоль пути 0…период, X от стены, Y от пола), Uint16 индексы; base64. Модуль встраивается в программу генератором tools/evroplast-profiles.js.
// Файл OBJ в репозиторий не кладётся (десятки МБ): после генерации хранится только *.orn.json.
'use strict';
const fs = require('fs'),
  path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'models', 'src', 'interior', 'evroplast');
const conv = require('./evroplast-profiles.js');
const MS = require('./mesh-simplify.js');
const STEP = 0.05;

/** Читает OBJ: { V: Float64Array xyz, T: number[] (треугольники по 3 индекса) }; многоугольники разворачиваются веером. */
function readObj(text) {
  const V = [],
    T = [];
  for (const l of text.split('\n')) {
    const c = l.charCodeAt(0);
    if (c === 118 && l.charCodeAt(1) === 32) {
      const a = l.trim().split(/\s+/);
      V.push(+a[1], +a[2], +a[3]);
    } else if (c === 102 && l.charCodeAt(1) === 32) {
      const f = l
        .trim()
        .split(/\s+/)
        .slice(1)
        .map(s => parseInt(s, 10) - 1);
      for (let i = 1; i + 1 < f.length; i++) T.push(f[0], f[i], f[i + 1]);
    }
  }
  return { V: Float64Array.from(V), T };
}
/**
 * Период повторения вдоль X: в каждой полосе по высоте (Y) — первый сильный пик автокорреляции плотности вершин (шаг 0,05 мм); общий период — наибольший из
 * них (орнамент разных полос повторяется с кратными шагами), он должен укладываться в длину целое число раз.
 */
function findPeriod(V) {
  let mn = 1e18,
    mx = -1e18,
    y0 = 1e18,
    y1 = -1e18;
  for (let i = 0; i < V.length; i += 3) {
    mn = Math.min(mn, V[i]);
    mx = Math.max(mx, V[i]);
    y0 = Math.min(y0, V[i + 1]);
    y1 = Math.max(y1, V[i + 1]);
  }
  const L = mx - mn,
    st = 0.05,
    n = Math.ceil(L / st) + 1,
    BANDS = 7;
  const periods = [];
  let corr = 1;
  for (let b = 0; b < BANDS; b++) {
    const lo = y0 + ((y1 - y0) * b) / BANDS,
      hi = y0 + ((y1 - y0) * (b + 1)) / BANDS;
    const h = new Float64Array(n);
    for (let i = 0; i < V.length; i += 3)
      if (V[i + 1] >= lo && V[i + 1] < hi) h[Math.min(n - 1, Math.round((V[i] - mn) / st))]++;
    const m = h.reduce((a, c) => a + c, 0) / n;
    for (let i = 0; i < n; i++) h[i] -= m;
    const ac = lag => {
      let s = 0;
      for (let i = 0; i + lag < n; i++) s += h[i] * h[i + lag];
      return s;
    };
    const a0 = ac(0);
    if (!(a0 > 0)) continue;
    // the first local maximum above 0.9 (lags 5 mm … a quarter of the length); a coarse scan then a fine one
    let best = null;
    const prof = [];
    const lagMax = Math.floor(L / 4 / st);
    for (let lag = Math.round(5 / st); lag < lagMax; lag += 4) prof.push([lag, ac(lag) / a0]);
    for (let i = 1; i + 1 < prof.length && !best; i++)
      if (prof[i][1] > 0.9 && prof[i][1] >= prof[i - 1][1] && prof[i][1] >= prof[i + 1][1]) best = prof[i];
    if (!best) continue;
    let bl = best[0],
      bv = best[1];
    for (let lag = best[0] - 4; lag <= best[0] + 4; lag++) {
      const c = ac(lag) / a0;
      if (c > bv) {
        bv = c;
        bl = lag;
      }
    }
    periods.push(bl * st);
    corr = Math.min(corr, bv);
  }
  const period0 = periods.length ? Math.max(...periods) : L;
  const k = Math.max(1, Math.round(L / period0));
  return { mn, mx, L, k, corr, period: L / k, bands: periods.map(x => +x.toFixed(2)) };
}
/** Отсекает многоугольник плоскостью coord·n ≥ d (Сазерленд–Ходжман); вершины — [x, y, z]. */
function clipPoly(poly, ax, d, keepGreater) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i],
      b = poly[(i + 1) % poly.length];
    const ia = keepGreater ? a[ax] >= d : a[ax] <= d,
      ib = keepGreater ? b[ax] >= d : b[ax] <= d;
    if (ia) out.push(a);
    if (ia !== ib) {
      const t = (d - a[ax]) / (b[ax] - a[ax]);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
    }
  }
  return out;
}
/** Один период [x0, x1] как треугольники [[x, y, z] ×3] (грани, обращённые к стене, отброшены: нормаль по −Z ≥ 0,9 для плоской задней стороны). */
function cutPeriod(obj, x0, x1) {
  const { V, T } = obj;
  const tris = [];
  for (let t = 0; t < T.length; t += 3) {
    const P = [0, 1, 2].map(k => [V[T[t + k] * 3], V[T[t + k] * 3 + 1], V[T[t + k] * 3 + 2]]);
    const lo = Math.min(P[0][0], P[1][0], P[2][0]),
      hi = Math.max(P[0][0], P[1][0], P[2][0]);
    if (hi < x0 || lo > x1) continue;
    let poly = P;
    if (lo < x0) poly = clipPoly(poly, 0, x0, true);
    if (hi > x1) poly = clipPoly(poly, 0, x1, false);
    for (let i = 1; i + 1 < poly.length; i++) tris.push([poly[0], poly[i], poly[i + 1]]);
  }
  return tris;
}
/** Переводит точку объекта (длина, Y, Z) в систему сечения программы по xf сечения из DXF: [t, X, Y]. */
function mapPoint(p, xf, x0) {
  let [u, v] = [p[1] * xf.k, p[2] * xf.k];
  [u, v] = conv.TF[xf.tf]([u, v]);
  return [p[0] - x0, u - xf.x0, xf.plinth ? v - xf.y0 : xf.y1 - v];
}
function main() {
  const a = process.argv.slice(2);
  const file = a[0],
    art = a[1];
  if (!file || !art) {
    console.error('node tools/evroplast-ornament.js <файл.obj> <артикул> [--faces N]');
    process.exit(1);
  }
  const fi = a.indexOf('--faces');
  const faces = fi >= 0 ? +a[fi + 1] : 2500;
  const obj = readObj(fs.readFileSync(file, 'latin1'));
  const P = findPeriod(obj.V);
  const pi = a.indexOf('--period');
  const period = pi >= 0 ? +a[pi + 1] : P.period;
  console.log(
    `вершин ${obj.V.length / 3}, треугольников ${obj.T.length / 3}, длина ${P.L.toFixed(2)} мм, период ${period.toFixed(3)} мм (${P.k} периодов в длине; периоды полос ${P.bands.join(', ')} мм; наименьшая корреляция ${P.corr.toFixed(3)})`
  );
  if (P.corr < 0.9 && pi < 0) throw new Error('повторение вдоль длины не найдено (корреляция < 0,9)');
  // основное сечение из DXF (внешний контур) — то же преобразование координат
  const dxf = path.join(ROOT, 'models', 'inbox', 'evroplast-plinths', art + '.dxf');
  const r = conv.convert(art, fs.readFileSync(dxf, 'latin1'), { cat: 'plinth', outerOnly: true });
  if (!r.ok) throw new Error('сечение из DXF: ' + r.reason);
  const xf = r.xf;
  // сверка: точки контура DXF лежат на поверхности объекта (u = Y, v = Z)
  const dxfRaw = r.rawPts;
  let miss = 0;
  const near = new Map();
  for (let i = 0; i < obj.V.length; i += 3)
    near.set(Math.round(obj.V[i + 1] * 2) + ',' + Math.round(obj.V[i + 2] * 2), 1);
  for (const q of dxfRaw.filter((_, i) => i % 5 === 0)) {
    let hit = false;
    for (let du = -1; du <= 1 && !hit; du++)
      for (let dv = -1; dv <= 1 && !hit; dv++)
        hit = near.has(Math.round(q[0] * 2) + du + ',' + (Math.round(q[1] * 2) + dv));
    if (!hit) miss++;
  }
  console.log(`контур DXF на поверхности OBJ: промахов ${miss} из ${Math.ceil(dxfRaw.length / 5)}`);
  if (miss > dxfRaw.length / 5 / 5) throw new Error('контур DXF не совпадает с сечением OBJ (u = Y, v = Z)');
  // период берётся из середины длины — без торцевых эффектов
  const x0 = P.mn + period * 3;
  const tris = cutPeriod(obj, x0, x0 + period);
  console.log(`период x ${x0.toFixed(2)}…${(x0 + period).toFixed(2)}: треугольников ${tris.length}`);
  // рельеф — лицевая поверхность: карта высот X(t, Y) в системе сечения программы (максимум X в каждом узле сетки), затем сетка упрощается
  const mirror = xf.tf >= 4;
  const T3 = tris.map(t => t.map(q => mapPoint(q, xf, x0)));
  const hS = Math.max(...r.item.pts.map(q => q[1])),
    dS = Math.max(...r.item.pts.map(q => q[0]));
  const GS = 0.8;
  const NT = Math.ceil(period / GS),
    NY = Math.ceil(hS / GS);
  const dt = period / NT,
    dy = hS / NY;
  const H = new Float64Array((NT + 1) * (NY + 1)).fill(-1e9);
  for (const [A, B, C] of T3) {
    // проекция на (t, Y): растеризация узлов внутри треугольника
    const t0 = Math.max(0, Math.floor(Math.min(A[0], B[0], C[0]) / dt)),
      t1 = Math.min(NT, Math.ceil(Math.max(A[0], B[0], C[0]) / dt)),
      y0 = Math.max(0, Math.floor(Math.min(A[2], B[2], C[2]) / dy)),
      y1 = Math.min(NY, Math.ceil(Math.max(A[2], B[2], C[2]) / dy));
    const den = (B[2] - C[2]) * (A[0] - C[0]) + (C[0] - B[0]) * (A[2] - C[2]);
    if (Math.abs(den) < 1e-9) continue;
    for (let i = t0; i <= t1; i++)
      for (let j = y0; j <= y1; j++) {
        const pt = i * dt,
          py = j * dy;
        const l1 = ((B[2] - C[2]) * (pt - C[0]) + (C[0] - B[0]) * (py - C[2])) / den,
          l2 = ((C[2] - A[2]) * (pt - C[0]) + (A[0] - C[0]) * (py - C[2])) / den,
          l3 = 1 - l1 - l2;
        if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue;
        const X = l1 * A[1] + l2 * B[1] + l3 * C[1];
        if (X > H[i * (NY + 1) + j]) H[i * (NY + 1) + j] = X;
      }
  }
  // узлы без покрытия — ближайший по Y соседний
  let holes = 0;
  for (let i = 0; i <= NT; i++)
    for (let j = 0; j <= NY; j++)
      if (H[i * (NY + 1) + j] < -1e8) {
        holes++;
        let k = 1;
        while (k < NY && H[i * (NY + 1) + Math.max(0, j - k)] < -1e8 && H[i * (NY + 1) + Math.min(NY, j + k)] < -1e8)
          k++;
        const a = H[i * (NY + 1) + Math.max(0, j - k)],
          b = H[i * (NY + 1) + Math.min(NY, j + k)];
        H[i * (NY + 1) + j] = a > -1e8 ? a : b;
      }
  console.log(`карта высот ${NT + 1}×${NY + 1} узлов, шаг ${GS} мм, узлов без покрытия ${holes}`);
  const Vh = [],
    Fh = [];
  for (let i = 0; i <= NT; i++) for (let j = 0; j <= NY; j++) Vh.push(i * dt, H[i * (NY + 1) + j], j * dy);
  const id = (i, j) => i * (NY + 1) + j;
  for (let i = 0; i < NT; i++)
    for (let j = 0; j < NY; j++) {
      // обход так, чтобы нормаль смотрела на +X (от стены в комнату)
      Fh.push(id(i, j), id(i + 1, j + 1), id(i + 1, j), id(i, j), id(i, j + 1), id(i + 1, j + 1));
    }
  const W = MS.weld({ V: Float64Array.from(Vh) }, [{ F: Fh }], 0.001, 0);
  console.log(`карта высот: ${W.F.length / 3} граней`);
  const D = W.F.length / 3 > faces ? MS.decimate(W, faces, 40) : W;
  console.log(`после упрощения ${D.F.length / 3} граней, вершин ${D.P.length / 3}`);
  // торцы плинтуса (верх и низ): лента от лицевой поверхности до задней границы сечения на этой высоте
  const edgeLo = edge => {
    const e = r.item.pts.filter(q => Math.abs(q[1] - edge) < 0.06).map(q => q[0]);
    return e.length ? Math.min(...e) : 0;
  };
  const extraV = [],
    extraF = [];
  for (const [yy, up] of [
    [0, false],
    [hS, true]
  ]) {
    const lo = edgeLo(yy);
    const j = yy === 0 ? 0 : NY;
    const base = D.P.length / 3 + extraV.length / 3;
    for (let i = 0; i <= NT; i++) extraV.push(i * dt, H[id(i, j)], yy, i * dt, lo, yy);
    for (let i = 0; i < NT; i++) {
      const a = base + i * 2,
        b = base + (i + 1) * 2;
      // (front i, back i, front i+1, back i+1): нормаль по ±Y
      if (up) extraF.push(a, b + 1, b, a, a + 1, b + 1);
      else extraF.push(a, b, b + 1, a, b + 1, a + 1);
    }
  }
  const Pall = Array.from(D.P).concat(extraV);
  const Fall = Array.from(D.F).concat(extraF);
  const pos = [];
  for (let i = 0; i < Pall.length; i++) pos.push(Math.round(Pall[i] / STEP));
  const idx = Fall;
  void mirror;
  if (pos.some(v => Math.abs(v) > 32767)) throw new Error('координата вне Int16');
  const vb = Buffer.from(Int16Array.from(pos).buffer),
    ib = Buffer.from(Uint16Array.from(idx).buffer);
  const out = {
    art,
    note: 'Орнамент одного периода из OBJ (tools/evroplast-ornament.js): вершины Int16 × step мм (t вдоль пути, X от стены, Y от пола), индексы Uint16 по три.',
    period: +period.toFixed(3),
    step: STEP,
    faces: idx.length / 3,
    verts: pos.length / 3,
    bbox: [0, 1, 2].map(k => {
      const v = pos.filter((_, i) => i % 3 === k);
      return [Math.min(...v) * STEP, Math.max(...v) * STEP].map(x => +x.toFixed(2));
    }),
    v: vb.toString('base64'),
    f: ib.toString('base64')
  };
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, art + '.orn.json'), JSON.stringify(out) + '\n');
  console.log(
    `записано ${art}.orn.json: ${out.faces} граней, ${Math.round((out.v.length + out.f.length) / 1024)} КБ base64, bbox ${JSON.stringify(out.bbox)}`
  );
}
if (require.main === module) main();
module.exports = { readObj, findPeriod, cutPeriod };
