#!/usr/bin/env node
// Конвертер сечений Европласт: DXF карнизов (models/inbox/evroplast), плинтусов (…/evroplast-plinths) и молдингов (…/evroplast-moldings) → каталог сечений.
//   node tools/evroplast-profiles.js            записать models/src/interior/evroplast/profiles.json и src/blocks/finishes/evroplast-db.js
//   node tools/evroplast-profiles.js --check    код 1, если записанные файлы устарели (по DXF, если они лежат в папке, и по catalog.json)
//   node tools/evroplast-profiles.js --report   таблица классификации: принят / исключён с причиной / спорный, ориентация
//   node tools/evroplast-profiles.js <папка>    другая папка с DXF
// Правило владельца: принимается только DXF, где сечение — ровно один чистый замкнутый контур (одна полилиния, один слой, без
// текста, дуг, линий, штриховки, вложенных и пересекающихся контуров). Всё остальное — «нужна полная геометрия», в каталог не попадает.
// Система координат сечения программы: начало — угол стена–потолок, X — от стены в комнату, Y — от потолка вниз (как у tr_cornice).
// Ориентация определяется по геометрии: у карниза две прямые монтажные полки — вертикальная (к стене) и горизонтальная (к потолку);
// из 8 поворотов/отражений берётся тот, где полки на левой и верхней границе сечения; при равенстве — исходное положение DXF.
// Молдинг (настенный, одной плоскостью): X = 0 — плоскость стены (спина — самая длинная прямая полка), тело — в комнату, Y — вдоль стены вверх;
// ширина по стене = размер по Y (w сайта), выступ = размер по X (t сайта); у несимметричного «верх» — как в DXF (метка «проверить»).
'use strict';
const fs = require('fs'),
  path = require('path');
const ROOT = path.join(__dirname, '..');
const DEF_DIR = path.join(ROOT, 'models', 'inbox', 'evroplast');
const OUT_DIR = path.join(ROOT, 'models', 'src', 'interior', 'evroplast');
const OUT_JSON = path.join(OUT_DIR, 'profiles.json');
const CATALOG = path.join(OUT_DIR, 'catalog.json');
const CATALOG_M = path.join(OUT_DIR, 'catalog-moldings.json');
const OUT_JS = path.join(ROOT, 'src', 'blocks', 'finishes', 'evroplast-db.js');
const TOL = 0.1; // Дуглас–Пёкер, мм
/** Ручные положения (индекс преобразования), где полки волнистые (канавки под клей) и по длине прямых рёбер не определяются; проверено по снимку. */
const ORIENT_FIX = { '6.50.130': 0 };
const MIN_SIZE = 10; // мм: меньший габарит — принимается, но помечается в отчёте как мелкий (small)

/** Разбирает ASCII DXF: { units, ents: [{ t, layer, closed, pts: [{x,y,b}] }] } для сущностей секции ENTITIES. */
function parseDxf(text) {
  const L = text.split(/\r?\n/);
  const pr = [];
  for (let i = 0; i + 1 < L.length; i += 2) pr.push([parseInt(L[i], 10), L[i + 1].trim()]);
  let units = null,
    inEnt = false,
    cur = null,
    poly = null;
  const ents = [];
  for (let i = 0; i < pr.length; i++) {
    const [c, v] = pr[i];
    if (c === 9 && v === '$INSUNITS' && pr[i + 1]) units = pr[i + 1][1];
    if (c === 2 && v === 'ENTITIES') {
      inEnt = true;
      continue;
    }
    if (c === 0 && v === 'ENDSEC') {
      inEnt = false;
      cur = null;
    }
    if (!inEnt) continue;
    if (c === 0) {
      if (v === 'VERTEX' && poly) {
        cur = { vertex: true };
        poly.pts.push({ x: 0, y: 0, b: 0 });
      } else if (v === 'SEQEND') {
        cur = null;
        poly = null;
      } else {
        cur = { t: v, layer: '', closed: false, pts: [] };
        ents.push(cur);
        poly = v === 'POLYLINE' ? cur : null;
      }
      continue;
    }
    if (!cur) continue;
    const tgt = cur.vertex ? poly.pts[poly.pts.length - 1] : null;
    if (cur.vertex) {
      if (c === 10) tgt.x = parseFloat(v);
      else if (c === 20) tgt.y = parseFloat(v);
      else if (c === 42) tgt.b = parseFloat(v);
    } else {
      if (c === 8) cur.layer = v;
      else if (c === 70) cur.closed = (parseInt(v, 10) & 1) === 1;
      else if (cur.t === 'LWPOLYLINE') {
        if (c === 10) cur.pts.push({ x: parseFloat(v), y: 0, b: 0 });
        else if (c === 20 && cur.pts.length) cur.pts[cur.pts.length - 1].y = parseFloat(v);
        else if (c === 42 && cur.pts.length) cur.pts[cur.pts.length - 1].b = parseFloat(v);
      }
    }
  }
  return { units, ents };
}
/** Раскрывает дуги-«выпуклости» (bulge) вершин полилинии в ломаную: шаг не более ~3°. */
function expandBulges(pts, closed) {
  const out = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[i],
      b = pts[(i + 1) % n];
    out.push([a.x, a.y]);
    if (!a.b || (!closed && i === n - 1)) continue;
    const th = 4 * Math.atan(a.b),
      ch = Math.hypot(b.x - a.x, b.y - a.y),
      r = ch / 2 / Math.sin(Math.abs(th) / 2);
    const m = [(a.x + b.x) / 2, (a.y + b.y) / 2],
      h = Math.sqrt(Math.max(0, r * r - (ch / 2) ** 2)) * (Math.abs(th) > Math.PI ? -1 : 1);
    const nx = -(b.y - a.y) / ch,
      ny = (b.x - a.x) / ch,
      sg = a.b > 0 ? 1 : -1;
    const c = [m[0] - sg * nx * h, m[1] - sg * ny * h];
    const a0 = Math.atan2(a.y - c[1], a.x - c[0]);
    const k = Math.max(2, Math.ceil(Math.abs(th) / 0.05));
    for (let j = 1; j < k; j++)
      out.push([c[0] + r * Math.cos(a0 + (th * j) / k), c[1] + r * Math.sin(a0 + (th * j) / k)]);
  }
  return out;
}
const area2 = p => {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i],
      b = p[(i + 1) % p.length];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return s;
};
/** Пересекаются ли отрезки ab и cd собственно (не в общей вершине)? */
function segCross(a, b, c, d) {
  const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const e = 1e-9;
  const o1 = o(a, b, c),
    o2 = o(a, b, d),
    o3 = o(c, d, a),
    o4 = o(c, d, b);
  return ((o1 > e && o2 < -e) || (o1 < -e && o2 > e)) && ((o3 > e && o4 < -e) || (o3 < -e && o4 > e));
}
/** Самопересекается ли замкнутая ломаная (несмежные рёбра)? */
function selfIntersects(p) {
  const n = p.length;
  for (let i = 0; i < n; i++)
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (segCross(p[i], p[(i + 1) % n], p[j], p[(j + 1) % n])) return true;
    }
  return false;
}
/** Убирает повторяющиеся подряд вершины и замыкающую копию первой. */
function dedupe(p) {
  const o = [];
  for (const q of p)
    if (!o.length || Math.hypot(q[0] - o[o.length - 1][0], q[1] - o[o.length - 1][1]) > 1e-6) o.push(q);
  while (o.length > 1 && Math.hypot(o[0][0] - o[o.length - 1][0], o[0][1] - o[o.length - 1][1]) <= 1e-6) o.pop();
  return o;
}
const dseg = (p, a, b) => {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
};
/** Дуглас–Пёкер для открытой цепочки (индексы первой и последней сохраняются). */
function dp(p, tol) {
  const keep = new Uint8Array(p.length);
  keep[0] = keep[p.length - 1] = 1;
  const st = [[0, p.length - 1]];
  while (st.length) {
    const [i, j] = st.pop();
    let md = 0,
      mi = -1;
    for (let k = i + 1; k < j; k++) {
      const d = dseg(p[k], p[i], p[j]);
      if (d > md) {
        md = d;
        mi = k;
      }
    }
    if (mi >= 0 && md > tol) {
      keep[mi] = 1;
      st.push([i, mi], [mi, j]);
    }
  }
  return p.filter((_, i) => keep[i]);
}
/** Упрощение замкнутого контура: делится по двум самым удалённым вершинам, каждая половина — Дугласом–Пёкером. */
function simplifyClosed(p, tol) {
  let bi = 0,
    bj = 1,
    bd = -1;
  const step = Math.max(1, Math.floor(p.length / 200));
  for (let i = 0; i < p.length; i += step)
    for (let j = i + 1; j < p.length; j += step) {
      const d = Math.hypot(p[i][0] - p[j][0], p[i][1] - p[j][1]);
      if (d > bd) {
        bd = d;
        bi = i;
        bj = j;
      }
    }
  const A = p.slice(bi, bj + 1),
    B = [...p.slice(bj), ...p.slice(0, bi + 1)];
  const a = dp(A, tol),
    b = dp(B, tol);
  return [...a.slice(0, -1), ...b.slice(0, -1)];
}
const bbox = p => {
  const xs = p.map(q => q[0]),
    ys = p.map(q => q[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};
/** 8 преобразований (поворот на k·90° и отражение по X) как функции точки DXF (Y вверх). */
const TF = [
  [0, 0],
  [1, 0],
  [2, 0],
  [3, 0],
  [0, 1],
  [1, 1],
  [2, 1],
  [3, 1]
].map(([k, m]) => ([x, y]) => {
  if (m) x = -x;
  for (let i = 0; i < k; i++) [x, y] = [-y, x];
  return [x, y];
});
/** Длины монтажных полок в положении p: вертикальные рёбра на левой границе и горизонтальные на верхней (карниз) или нижней (плинтус). */
function flats(p, top) {
  const [x0, y0, , y1] = bbox(p);
  const yy = top ? y1 : y0;
  let lv = 0,
    lh = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i],
      b = p[(i + 1) % p.length];
    if (Math.abs(a[0] - x0) < 0.15 && Math.abs(b[0] - x0) < 0.15) lv += Math.abs(a[1] - b[1]);
    if (Math.abs(a[1] - yy) < 0.15 && Math.abs(b[1] - yy) < 0.15) lh += Math.abs(a[0] - b[0]);
  }
  return [lv, lh];
}
const flatScore = ([lv, lh]) => (Math.min(lv, lh) >= 0.5 ? lv + lh : 0.3 * (lv + lh));
/**
 * Выбирает положение сечения: { tf, flats, scores, tie, fix, bySite } — максимум оценки полок; другое положение берётся, только если оценка выше
 * на 25 %. Если размеры сайта (h, d) известны и не совпадают с размерами в выбранном положении, а в каком-то другом совпадают — берётся лучшее из них.
 */
function orient(p, art, top, site) {
  const sc = TF.map(f => flats(p.map(f), top));
  const s = sc.map(flatScore);
  let best = 0;
  for (let i = 1; i < s.length; i++) if (s[i] > s[best]) best = i;
  let tf = s[best] > s[0] * 1.25 ? best : 0;
  if (!top) {
    // a plinth stands: its long side is the height (against the wall), the short one is the depth; of the upright positions — the best shelves
    const dm = i => {
      const b = bbox(p.map(TF[i]));
      return [b[3] - b[1], b[2] - b[0]];
    };
    const bb = dm(0),
      ratio = Math.max(...bb) / Math.min(...bb);
    const up = TF.map((_, i) => i).filter(i => ratio < 1.3 || dm(i)[0] >= dm(i)[1]);
    tf = up.reduce((a, b) => (s[b] > s[a] * 1.0001 ? b : a), up[0]);
  }
  const fix = art in ORIENT_FIX;
  if (fix) tf = ORIENT_FIX[art];
  let bySite = false;
  if (!fix && site && site.h != null && site.d != null) {
    const dims = i => {
      const b = bbox(p.map(TF[i]));
      return [b[3] - b[1], b[2] - b[0]];
    };
    const near = (a, b) => Math.abs(a - b) <= Math.max(2.5, 0.03 * b);
    const fits = i => near(dims(i)[0], site.h) && near(dims(i)[1], site.d);
    const c = TF.map((_, i) => i).filter(fits);
    // of the positions that fit the site, the closest to its height × depth (a near-square section fits both ways within the tolerance)
    const err = i => Math.abs(dims(i)[0] - site.h) + Math.abs(dims(i)[1] - site.d);
    if (c.length) {
      const k = c.reduce((a, b) =>
        err(b) < err(a) - 0.5 || (Math.abs(err(b) - err(a)) <= 0.5 && s[b] > s[a]) ? b : a
      );
      if (!fits(tf) || err(k) < err(tf) - 0.5) {
        tf = k;
        bySite = true;
      }
    }
  }
  const second = Math.max(...s.filter((_, i) => i !== tf));
  return { tf, flats: sc[tf], scores: s, tie: second > s[tf] * 0.8, fix, bySite };
}
/**
 * Длина спинки в положении q: сумма прямых участков на левой границе (по цепочкам соседних вершин на границе); цепочка короче 4 мм не считается —
 * иначе «волна» лепного края (десятки вершин, лежащих на границе) принималась бы за прямую полку.
 */
function spineLen(q) {
  const x0 = bbox(q)[0],
    n = q.length;
  const on = q.map(v => Math.abs(v[0] - x0) < 0.15);
  let sum = 0;
  for (let s = 0; s < n; s++) {
    // a run starts at an edge that is on the boundary whose previous edge is not
    if (!(on[s] && on[(s + 1) % n]) || (on[(s - 1 + n) % n] && on[s])) continue;
    let len = 0,
      i = s;
    while (on[i] && on[(i + 1) % n] && len < 1e6) {
      len += Math.abs(q[i][1] - q[(i + 1) % n][1]);
      i = (i + 1) % n;
      if (i === s) break;
    }
    if (len >= 4) sum += len;
  }
  return sum;
}
/**
 * Положение сечения молдинга: спина (самая длинная прямая полка на границе) — на X = 0, тело в сторону +X, Y — вдоль стены вверх.
 * Из положений, где размеры совпадают с сайтом (w по Y, t по X; если сайта нет или не совпадает ни одно — из всех), берётся с самой длинной спиной;
 * из равных по спине — то, что оставляет «верх» DXF сверху (поворот на 180° переворачивает несимметричный молдинг), затем без зеркала, затем первое.
 */
function orientMold(p, site) {
  const near = (a, b) => Math.abs(a - b) <= Math.max(2.5, 0.03 * b);
  const info = TF.map((f, i) => {
    const q = p.map(f),
      b = bbox(q);
    return { i, lv: spineLen(q), h: b[3] - b[1], d: b[2] - b[0], keep: f([0, 1])[1] > 0.5 };
  });
  const sited = site && site.h != null && site.d != null;
  let cand = sited ? info.filter(c => near(c.h, site.h) && near(c.d, site.d)) : info;
  if (!cand.length) cand = info;
  const mx = Math.max(...cand.map(c => c.lv));
  const top = cand.filter(c => c.lv >= mx - 0.5);
  top.sort((a, b) => b.keep - a.keep || (a.i >= 4) - (b.i >= 4) || a.i - b.i);
  const c = top[0];
  return { tf: c.i, spine: c.lv, keepUp: c.keep, tie: false };
}
/** Симметрично ли сечение относительно горизонтальной оси посередине (верх = низ) с допуском 0,35 мм. */
function symmetricY(pts) {
  const H = Math.max(...pts.map(v => v[1]));
  const m = pts.map(v => [v[0], H - v[1]]);
  const dist = (v, Q) => {
    let d = 1e9;
    for (let i = 0; i < Q.length; i++) d = Math.min(d, dseg(v, Q[i], Q[(i + 1) % Q.length]));
    return d;
  };
  return m.every(v => dist(v, pts) <= 0.35) && pts.every(v => dist(v, m) <= 0.35);
}
const r2 = v => Math.round(v * 100) / 100;
/** Масштаб DXF по размерам сайта: 1, или 10 / 25,4 (рисунок в 1/10 или в дюймах), если оба размера сайта кратно больше размеров контура. */
function siteScale(raw, site) {
  if (!site || site.h == null || site.d == null) return 1;
  const b = bbox(raw);
  const a = [b[2] - b[0], b[3] - b[1]].sort((x, y) => x - y),
    t = [site.h, site.d].sort((x, y) => x - y);
  for (const k of [1, 10, 25.4])
    if (
      Math.abs(a[0] * k - t[0]) <= Math.max(2.5, 0.04 * t[0]) &&
      Math.abs(a[1] * k - t[1]) <= Math.max(2.5, 0.04 * t[1])
    )
      return k;
  // сайт не совпадает ни с одним масштабом: размеры сечения остаются как в DXF
  return 1;
}
/**
 * Классификация и преобразование одного DXF → { ok, reason, item, info }.
 * opt.cat: 'cornice' (угол стена–потолок: стена слева, потолок сверху, Y вниз) или 'plinth' (угол стена–пол: стена слева, пол снизу, Y вверх);
 * opt.site: { h, d } с сайта (для масштаба и ориентации).
 */
function convert(art, text, opt = {}) {
  const plinth = opt.cat === 'plinth' || opt.cat === 'molding'; // Y вверх от начала (плинтус — от пола, молдинг — вдоль стены)
  const mold = opt.cat === 'molding';
  const d = parseDxf(text);
  const E = d.ents;
  if (d.units !== '4') return { ok: false, reason: `единицы не мм ($INSUNITS ${d.units})` };
  if (!E.length) return { ok: false, reason: 'нет сущностей' };
  const kinds = [...new Set(E.map(e => e.t))];
  if (kinds.some(k => k !== 'POLYLINE' && k !== 'LWPOLYLINE'))
    return { ok: false, reason: `есть элементы кроме полилинии: ${kinds.join(', ')}` };
  if (opt.outerOnly && E.length > 1) {
    // sections with a relief (the ornament comes from the OBJ): the base section is the biggest polyline whose ends meet
    const ar = x => Math.abs(area2(expandBulges(x.pts, false).map(v => [v[0], v[1]])));
    const cand = E.filter(
      x =>
        x.pts.length > 3 &&
        Math.hypot(x.pts[0].x - x.pts[x.pts.length - 1].x, x.pts[0].y - x.pts[x.pts.length - 1].y) < 0.01
    );
    if (!cand.length) return { ok: false, reason: 'внешний контур не замкнут' };
    cand.sort((x, y) => ar(y) - ar(x));
    E.splice(0, E.length, { ...cand[0], closed: true, pts: cand[0].pts.slice(0, -1) });
  }
  if (E.length > 1) {
    const cl = E.filter(e => e.closed).length;
    return {
      ok: false,
      reason: `в файле ${E.length} полилиний (замкнутых ${cl}, открытых ${E.length - cl}): декор, второй контур или линии поверх сечения`
    };
  }
  const e = E[0];
  if (!e.closed) return { ok: false, reason: 'контур не замкнут' };
  let raw = dedupe(expandBulges(e.pts, true));
  if (raw.length < 4) return { ok: false, reason: 'меньше 4 вершин' };
  if (selfIntersects(raw)) return { ok: false, reason: 'контур самопересекается' };
  const k = siteScale(raw, opt.site);
  if (k !== 1) raw = raw.map(v => [v[0] * k, v[1] * k]);
  const b0 = bbox(raw);
  const mx = Math.max(b0[2] - b0[0], b0[3] - b0[1]);
  const tol = Math.min(TOL, mx * 0.02);
  const o = mold ? orientMold(raw, opt.site) : orient(raw, art, !plinth, opt.site);
  const q = raw.map(TF[o.tf]);
  const [x0, y0, , y1] = bbox(q);
  const xf = { tf: o.tf, k, x0, y0, y1, plinth };
  let pts = q.map(([x, y]) => [x - x0, plinth ? y - y0 : y1 - y]);
  pts = simplifyClosed(pts, tol);
  // упрощение может убрать крайнюю вершину кривой: сечение сдвигается обратно, угол стены остаётся в (0, 0)
  {
    const mnx = Math.min(...pts.map(v => v[0])),
      mny = Math.min(...pts.map(v => v[1]));
    pts = pts.map(v => [v[0] - mnx, v[1] - mny]);
  }
  // обход как у встроенных: карниз tr_cornice — сумма x·y' отрицательна, плинтус tr_plinth — положительна
  if (plinth ? area2(pts) < 0 : area2(pts) > 0) pts.reverse();
  // нормализация начала: первая вершина — в углу, ближайшем к началу координат
  let k0 = 0,
    kd = 1e9;
  pts.forEach((p, i) => {
    const dd = Math.hypot(p[0], p[1]);
    if (dd < kd) {
      kd = dd;
      k0 = i;
    }
  });
  pts = [...pts.slice(k0), ...pts.slice(0, k0)].map(p => [r2(p[0]), r2(p[1])]);
  if (selfIntersects(pts)) return { ok: false, reason: 'после упрощения контур самопересекается' };
  const bb = bbox(pts);
  const sym = mold ? symmetricY(pts) : null;
  const ori = mold
    ? o.spine < 5
      ? 'проверить (нет прямой спинки)'
      : sym
        ? 'по спинке'
        : 'по спинке, верх как в DXF — проверить'
    : o.fix
      ? 'вручную'
      : o.bySite
        ? 'по размерам сайта'
        : Math.min(...o.flats) >= 8
          ? 'по полкам'
          : 'проверить';
  const siteMis =
    opt.site &&
    opt.site.h != null &&
    (Math.abs(bb[3] - opt.site.h) > 2.5 + 0.03 * opt.site.h || Math.abs(bb[2] - opt.site.d) > 2.5 + 0.03 * opt.site.d);
  // the owner's rule: a DXF whose size does not match the product on the site (in no position) is not the section of that product — it is not added
  if (siteMis)
    return {
      ok: false,
      reason: `размеры DXF ${r2(bb[3])}×${r2(bb[2])} мм не совпадают с изделием на сайте ${opt.site.h}×${opt.site.d} мм`
    };
  return {
    ok: true,
    xf,
    rawPts: raw,
    item: { art, h: r2(bb[3]), d: r2(bb[2]), scale: k, ori, siteMis: !!siteMis, sym, pts },
    info: {
      small: mx < MIN_SIZE,
      raw: raw.length,
      n: pts.length,
      tf: o.tf,
      flats: mold ? [o.spine, 0].map(r2) : o.flats.map(r2),
      tie: o.tie,
      scores: mold ? [] : o.scores.map(r2)
    }
  };
}
/** Читает catalog.json (если есть): { артикул → { name, series, h, d, len, mat, flex, url } }; допускает массив или объект. У молдингов (catalog-moldings.json): w — ширина по стене (= h, размер по Y сечения), t — выступ (= d, размер по X). */
function readCatalog(file = CATALOG) {
  if (!fs.existsSync(file)) return {};
  const j = JSON.parse(fs.readFileSync(file, 'utf8'));
  const arr = Array.isArray(j)
    ? j
    : Array.isArray(j.items)
      ? j.items
      : Object.entries(j.items || j).map(([k, v]) => ({ art: k, ...v }));
  const pick = (o, ...ks) => {
    for (const k of ks) if (o[k] != null && o[k] !== '') return o[k];
    return null;
  };
  const M = {};
  for (const o of arr) {
    const art = pick(o, 'art', 'article', 'артикул', 'sku', 'code');
    if (!art) continue;
    M[String(art)] = {
      name: pick(o, 'name', 'название'),
      series: pick(o, 'series', 'серия'),
      h: pick(o, 'h', 'height', 'высота', 'w', 'width'),
      d: pick(o, 'd', 'projection', 'вынос', 't'),
      len: pick(o, 'len', 'length', 'длина'),
      mat: pick(o, 'mat', 'material', 'материал'),
      flex: pick(o, 'flex', 'flexible', 'гибкость'),
      url: pick(o, 'url', 'link')
    };
  }
  return M;
}
/** Name of a catalogue row: «Карниз Европласт <артикул>»; a site name with more words than «карниз <артикул>» keeps them. */
function siteName(n, art, one = 'Карниз') {
  const std = `${one} Европласт ${art}`;
  if (!n) return std;
  const t = String(n).trim();
  if (t.toLowerCase() === `${one} ${art}`.toLowerCase()) return std;
  if (!t.toLowerCase().includes(art.toLowerCase())) return std; // the site name is of the base article (130F → 130)
  const c = t[0].toUpperCase() + t.slice(1);
  return /европласт/i.test(c) ? c : `${c} (Европласт)`;
}
const artSort = (a, b) => a.localeCompare(b, 'en', { numeric: true });
/** Папки DXF по умолчанию: карнизы (угол стена–потолок), плинтусы (угол стена–пол) и молдинги (плоскость стены). */
const SETS = [
  { cat: 'cornice', dir: DEF_DIR, cn: 'Карнизы', one: 'Карниз' },
  { cat: 'plinth', dir: path.join(ROOT, 'models', 'inbox', 'evroplast-plinths'), cn: 'Плинтусы', one: 'Плинтус' },
  {
    cat: 'molding',
    dir: path.join(ROOT, 'models', 'inbox', 'evroplast-moldings'),
    cn: 'Молдинги',
    one: 'Молдинг',
    catalog: CATALOG_M
  }
];
/** Собирает данные каталога из папок DXF: { items, excluded, info } (items — принятые, excluded — [{ art, cat, reason }]). */
function build(sets = SETS) {
  const cats = new Map();
  const catOf = f => (cats.has(f) ? cats.get(f) : (cats.set(f, readCatalog(f)), cats.get(f)));
  const ORN = {};
  const items = [],
    excluded = [],
    info = {};
  for (const set of sets) {
    if (!fs.existsSync(set.dir)) continue;
    const cat = catOf(set.catalog || CATALOG);
    const files = fs.readdirSync(set.dir).filter(f => /\.dxf$/i.test(f));
    files.sort((a, b) => artSort(a, b));
    for (const f of files) {
      const art = f.replace(/\.dxf$/i, '');
      const c = cat[art] || {};
      const site = c.h != null && c.d != null ? { h: +c.h, d: +c.d } : null;
      const text = fs.readFileSync(path.join(set.dir, f), 'latin1');
      const ornF = path.join(OUT_DIR, art + '.orn.json');
      // a relief over the section: the file has more than one contour, the full geometry came as OBJ → base section + ornament module (orn.json)
      const orn = fs.existsSync(ornF) ? JSON.parse(fs.readFileSync(ornF, 'utf8')) : null;
      const r = convert(art, text, { cat: set.cat, site, outerOnly: !!orn });
      if (!r.ok) {
        // a molding with more than one object has elements over the section: the full geometry (OBJ) is needed
        const need = set.cat === 'molding' && /полилиний/.test(r.reason);
        excluded.push({ art, cat: set.cn, reason: need ? `нужна полная геометрия (OBJ): ${r.reason}` : r.reason });
        continue;
      }
      const flex = c.flex == null ? null : /^(1|true|да|гибк)/i.test(String(c.flex)) || c.flex === true;
      const it = {
        art,
        brand: 'Европласт',
        name: siteName(c.name, art, set.one) + (flex === true || (flex == null && /F$/.test(art)) ? ' (гибкий)' : ''),
        cat: set.cn,
        series: c.series ?? null,
        h: r.item.h,
        d: r.item.d,
        siteH: site ? site.h : null,
        siteD: site ? site.d : null,
        len: c.len != null ? +c.len : null,
        mat: c.mat ?? null,
        flex: flex == null ? /F$/.test(art) : flex,
        url: c.url ?? null,
        ori: r.item.ori,
        sym: r.item.sym,
        scale: r.item.scale,
        siteMis: r.item.siteMis,
        src: r.item.scale !== 1 ? `по сечению, масштаб ×${r.item.scale} по размерам сайта` : 'по сечению',
        orn: orn ? { period: orn.period, faces: orn.faces } : null,
        pts: r.item.pts
      };
      if (orn) ORN[art] = { period: orn.period, step: orn.step, v: orn.v, f: orn.f };
      items.push(it);
      info[art] = r.info;
    }
  }
  return { items, excluded, info, ORN };
}
/** Текст модуля src/blocks/finishes/evroplast-db.js (генерируется, правке не подлежит). */
function jsModule(items, orn = {}) {
  const rows = items.map(i => [
    i.art,
    i.name,
    i.series,
    i.h,
    i.d,
    i.len,
    i.mat,
    i.flex ? 1 : 0,
    i.url,
    i.src,
    i.pts.flat(),
    i.cat === 'Молдинги' ? 2 : i.cat === 'Плинтусы' ? 1 : 0
  ]);
  const json = JSON.stringify(rows),
    ojson = JSON.stringify(orn);
  if (/['\\]/.test(json + ojson)) throw new Error('недопустимые символы в данных каталога');
  return `/**
 * blocks/finishes/evroplast-db
 *
 * Сечения карнизов, плинтусов и молдингов Европласт (${items.length} артикулов): генерируется tools/evroplast-profiles.js из DXF (models/inbox/evroplast)
 * и models/src/interior/evroplast/catalog.json — руками не править. Строка: [артикул, название, серия, высота h, вынос d, длина планки,
 * материал, гибкий (0/1), URL, источник размеров, контур плоским списком x0, y0, x1, y1…, вид (0 — карниз, 1 — плинтус, 2 — молдинг)]; X — от стены, Y — у карниза от
 * потолка вниз, у плинтуса от пола вверх, у молдинга вдоль стены вверх, мм.
 */
/** @type {Array<Array<string|number|null|number[]>>} */
export const EVROPLAST_ROWS = JSON.parse('${json}');
/**
 * Ornament modules of the plinths with a relief (from OBJ, tools/evroplast-ornament.js): article → { period, step, v, f }; v — Int16 xyz (t along the path,
 * X from the wall, Y from the floor) × step mm, f — Uint16 vertex indices by three; both base64.
 * @type {Object<string, {period: number, step: number, v: string, f: string}>}
 */
export const EVROPLAST_ORN = JSON.parse('${ojson}');
`;
}
const jsonText = (items, excluded) =>
  JSON.stringify(
    {
      note: 'Сечения карнизов, плинтусов и молдингов Европласт из DXF: генерируется tools/evroplast-profiles.js. X — от стены; Y — у карниза от потолка вниз, у плинтуса от пола вверх, у молдинга вдоль стены вверх, мм. excluded — нужна полная геометрия.',
      items,
      excluded
    },
    null,
    1
  ) + '\n';

async function main() {
  const a = process.argv.slice(2);
  const dir = a.find(x => !x.startsWith('--'));
  const { items, excluded, info, ORN } = build(
    dir
      ? [
          {
            cat: /molding/.test(dir) ? 'molding' : /plinth/.test(dir) ? 'plinth' : 'cornice',
            dir,
            cn: /molding/.test(dir) ? 'Молдинги' : /plinth/.test(dir) ? 'Плинтусы' : 'Карнизы',
            one: /molding/.test(dir) ? 'Молдинг' : /plinth/.test(dir) ? 'Плинтус' : 'Карниз',
            catalog: /molding/.test(dir) ? CATALOG_M : CATALOG
          }
        ]
      : SETS
  );
  if (a.includes('--report')) {
    for (const i of items) {
      const f = info[i.art];
      console.log(
        `+ ${i.art}\t${i.cat[0]}\t${i.sym == null ? '' : i.sym ? 'симм.\t' : 'НЕсимм.\t'}h ${i.h}\td ${i.d}\tвершин ${f.raw}→${f.n}\tполки ${f.flats.join('/')}\tположение ${f.tf}${f.tf ? ' (ПОВЁРНУТО)' : ''}${f.tie ? ' (близкая оценка)' : ''}${i.ori !== 'по полкам' ? ` [ориентация: ${i.ori}]` : ''}${i.scale !== 1 ? ` [МАСШТАБ ×${i.scale}]` : ''}${i.siteMis ? ' [размеры сайта не совпали]' : ''}${f.small ? ' (МЕЛКИЙ габарит < 10 мм)' : ''}`
      );
    }
    for (const e of excluded) console.log(`- ${e.art}\t${e.cat}\t${e.reason}`);
    console.log(`принято ${items.length}, исключено ${excluded.length}`);
    return;
  }
  const J = jsonText(items, excluded);
  // the module goes through prettier like every source file (the CI checks it), so the check compares the formatted text
  const prettier = require('prettier');
  const cfg = await prettier.resolveConfig(OUT_JS);
  const M = await prettier.format(jsModule(items, ORN), { ...cfg, parser: 'babel' });
  if (a.includes('--check')) {
    const ok =
      fs.existsSync(OUT_JSON) &&
      fs.readFileSync(OUT_JSON, 'utf8') === J &&
      fs.existsSync(OUT_JS) &&
      fs.readFileSync(OUT_JS, 'utf8') === M;
    if (!ok) {
      console.error('Каталог Европласт устарел: node tools/evroplast-profiles.js');
      process.exit(1);
    }
    console.log(`Каталог Европласт актуален: ${items.length} артикулов, исключено ${excluded.length}`);
    return;
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(OUT_JSON, J);
  fs.writeFileSync(OUT_JS, M);
  console.log(
    `Европласт: принято ${items.length}, исключено ${excluded.length}; profiles.json ${Math.round(J.length / 1024)} КБ, модуль ${Math.round(M.length / 1024)} КБ`
  );
}
if (require.main === module)
  main().catch(e => {
    console.error(e);
    process.exit(1);
  });
module.exports = { parseDxf, convert, build, selfIntersects, jsonText, jsModule, TF };
