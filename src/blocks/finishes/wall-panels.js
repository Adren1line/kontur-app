/**
 * blocks/finishes/wall-panels
 *
 * Стеновые панели по системам (каталог — wall-panels-db.js): обрешётка и доборные профили по раскладке зоны,
 * строки спецификации. Чистые функции над кусками зоны в координатах грани (x = s вдоль стены, z — высота);
 * геометрию стены и вырезы передаёт finishing.js.
 */
import { WP_MOUNTS, WP_PROF, wpBatt, wpSys } from './wall-panels-db.js';

/** Ширина рейки обрешётки на чертеже и в 3D, мм: сечение в источниках не названо, 30 — размер профиля STELLA (21vek.by). */
const WP_BW = 30;

/** Округление до сотых. */
const wpRnd = v => Math.round(v * 100) / 100;

/**
 * Полосы обрешётки зоны: рейки идут поперёк панелей (панели вертикально — рейки горизонтальны), шаг не больше шага
 * системы, равномерно от края до края; полосы режутся по кускам зоны (проёмы, закрытые участки).
 * @param {Object} z зона
 * @param {Array<{x0:number,x1:number,z0:number,z1:number}>} pieces куски зоны без раскладки
 * @param {number} sa начало зоны по грани
 * @param {number} sb конец зоны по грани
 * @returns {{strips: Array<{x0:number,x1:number,z0:number,z1:number}>, lines: number, len: number}} len — мм
 */
export function wpBattens(z, pieces, sa, sb) {
  const S = wpSys(z);
  if (!S || !(wpBatt(S) > 0) || !(S.bstep > 0)) return { strips: [], lines: 0, len: 0 };
  const bw = S.bw > 0 ? +S.bw : WP_BW,
    horiz = z.orient !== 'h';
  const lo = (horiz ? z.z0 : sa) + bw / 2,
    hi = (horiz ? z.z1 : sb) - bw / 2;
  const n = Math.max(1, Math.ceil((hi - lo) / S.bstep - 1e-9));
  const strips = [];
  let len = 0;
  for (let i = 0; i <= n; i++) {
    const c = lo + ((hi - lo) * i) / n;
    for (const r of pieces) {
      if (horiz) {
        if (r.z0 > c + 0.5 || r.z1 < c - 0.5) continue;
        const q = { x0: r.x0, x1: r.x1, z0: Math.max(r.z0, c - bw / 2), z1: Math.min(r.z1, c + bw / 2) };
        if (q.x1 - q.x0 > 1 && q.z1 - q.z0 > 0.5) (strips.push(q), (len += q.x1 - q.x0));
      } else {
        if (r.x0 > c + 0.5 || r.x1 < c - 0.5) continue;
        const q = { x0: Math.max(r.x0, c - bw / 2), x1: Math.min(r.x1, c + bw / 2), z0: r.z0, z1: r.z1 };
        if (q.z1 - q.z0 > 1 && q.x1 - q.x0 > 0.5) (strips.push(q), (len += q.z1 - q.z0));
      }
    }
  }
  return { strips, lines: n + 1, len };
}

/**
 * Участки доборных профилей зоны, мм по типам (ключи WP_PROF): углы внутренние (грани закрывающих стен),
 * наружные (свободный конец стены), стартовый / финишный / торцевая планка по свободным краям и вокруг проёмов
 * и ниш, по полу, стыковой между рядами. Низ у пола и верх у потолка без профиля (там плинтус и зазор).
 * @param {Object} z зона
 * @param {Object} g { pieces, cuts: [{x0,x1,z0,z1,by}], sa, sb, L: длина стены, H: высота стены, grid: panelGrid }
 * @returns {Object<string, number[]>} тип → длины участков, мм
 */
export function wpProfileRuns(z, g) {
  const out = {};
  const add = (t, v) => v > 1 && (out[t] = out[t] || []).push(v);
  const { pieces, cuts, sa, sb } = g;
  const h = z.orient === 'h';
  const sum = (f, key) => pieces.filter(f).reduce((a, r) => a + (key === 'w' ? r.x1 - r.x0 : r.z1 - r.z0), 0);
  // границы зоны
  const left = sum(r => Math.abs(r.x0 - sa) < 1, 'h'),
    right = sum(r => Math.abs(r.x1 - sb) < 1, 'h'),
    bot = sum(r => Math.abs(r.z0 - z.z0) < 1, 'w'),
    top = sum(r => Math.abs(r.z1 - z.z1) < 1, 'w');
  add(z.x0 <= 5 ? 'outer' : h ? 'end' : 'start', left);
  add(z.x1 >= g.L - 5 ? 'outer' : h ? 'end' : 'finish', right);
  if (z.z0 <= 5) add('floor', bot);
  else add(h ? 'start' : 'end', bot);
  if (z.z1 < g.H - 5) add(h ? 'finish' : 'end', top);
  // края вырезов внутри зоны
  const near = (a, b) => Math.abs(a - b) < 1;
  for (const c of cuts) {
    if (c.by === 'groove') continue;
    const r = { x0: Math.max(c.x0, sa), x1: Math.min(c.x1, sb), z0: Math.max(c.z0, z.z0), z1: Math.min(c.z1, z.z1) };
    if (r.x1 - r.x0 <= 1 || r.z1 - r.z0 <= 1) continue;
    const wall = c.by === 'wall';
    if (r.x0 > sa + 1) add(wall ? 'inner' : 'end', r.z1 - r.z0);
    if (r.x1 < sb - 1) add(wall ? 'inner' : 'end', r.z1 - r.z0);
    if (!near(r.z0, z.z0)) add('end', r.x1 - r.x0);
    if (!near(r.z1, z.z1)) add('end', r.x1 - r.x0);
  }
  // стыки панелей по длине
  if (h) {
    const cols = g.grid.cols;
    for (let i = 0; i < cols.length - 1; i++) {
      const x = cols[i][1];
      add(
        'joint',
        sum(r => r.x0 < x - 1 && r.x1 > x + 1 && r.x0 <= x && r.x1 >= x, 'h')
      );
    }
  } else {
    const rows = g.grid.rows;
    for (let i = 0; i < rows.length - 1; i++) {
      const y = rows[i][1];
      add(
        'joint',
        sum(r => r.z0 < y - 1 && r.z1 > y + 1, 'w')
      );
    }
  }
  return out;
}

/**
 * Строки спецификации зоны со стеновыми панелями: площадь, панели с запасом, профили по типам (п. м и хлысты),
 * обрешётка (п. м), крепёж по норме системы. Чего в системе нет — строка «уточнить» без выдуманного числа.
 * @param {Object} z зона
 * @param {Object} D { w: стена, A: площадь м², P: {full,cut,G}, runs, bat: wpBattens, ral: подпись цвета }
 */
export function wpSpec(z, D, put, fins) {
  const S = wpSys(z),
    w = D.w;
  const T = +z.th > 0 ? +z.th : S.th;
  const mount = S.mount ? WP_MOUNTS[S.mount].n : 'способ монтажа — уточнить';
  const dims = S.w > 0 && S.l > 0 ? `${S.w}×${S.l}` : 'размеры уточнить';
  const ids = r => r.ids.push(w.id);
  put(
    fins,
    `wpa|${S.id}|${T}|${z.orient || 'v'}|${D.ral}`,
    { name: `Стеновые панели: ${S.n}${T > 0 ? `, ${T} мм` : ''}, ${mount} · ${D.ral}`, u: 'м²' },
    r => ((r.q += D.A), ids(r))
  );
  const cells = D.P.full + D.P.cut,
    waste = S.waste > 0 ? S.waste : 0;
  put(
    fins,
    `wpn|${S.id}|${D.P.G.pw}x${D.P.G.ph}|${D.ral}`,
    {
      name: `Панель ${S.n} (${dims}${T > 0 ? '×' + T : ''}), раскладка ${z.orient === 'h' ? 'горизонтально' : 'вертикально'}, шт с запасом ${waste ? waste + ' %' : '0 % (запас системы — уточнить)'} на подрезку`,
      u: 'шт'
    },
    r => ((r.q += Math.ceil(cells * (1 + waste / 100) - 1e-9)), ids(r))
  );
  for (const [t, runs] of Object.entries(D.runs)) {
    const p = S.prof[t],
      tot = runs.reduce((a, v) => a + v, 0) / 1000;
    if (!p) {
      put(
        fins,
        `wpp|${S.id}|${t}|?`,
        { name: `Профиль «${WP_PROF[t]}» (${S.n}) — система не называет, уточнить`, u: 'м' },
        r => ((r.q = wpRnd(r.q + tot)), ids(r))
      );
      continue;
    }
    put(fins, `wpp|${S.id}|${t}`, { name: `${p.n} — ${WP_PROF[t]}`, u: 'м' }, r => ((r.q = wpRnd(r.q + tot)), ids(r)));
    if (p.len > 0)
      put(
        fins,
        `wph|${S.id}|${t}`,
        { name: `${p.n} — хлысты ${p.len} мм (по участкам, без учёта остатков)`, u: 'шт' },
        r => ((r.q += runs.reduce((a, v) => a + Math.ceil(v / p.len - 1e-9), 0)), ids(r))
      );
  }
  if (D.bat.lines) {
    put(
      fins,
      `wpb|${S.id}|${S.bt}|${S.bstep}`,
      { name: `Обрешётка ${S.bt} мм, шаг ${S.bstep} мм (${S.mount ? WP_MOUNTS[S.mount].n : ''})`, u: 'м' },
      r => ((r.q = wpRnd(r.q + D.bat.len / 1000)), ids(r))
    );
  }
  for (const f of S.fast || []) {
    let q = 0;
    if (f.per === 'm2') q = D.A * f.q;
    else if (f.per === 'panel') q = cells * f.q;
    else if (f.per === 'batten' && f.step > 0) {
      const per = new Map();
      for (const s of D.bat.strips) {
        const k = z.orient === 'h' ? s.x0 + '|' : '|' + s.z0;
        per.set(k, (per.get(k) || 0) + (z.orient === 'h' ? s.z1 - s.z0 : s.x1 - s.x0));
      }
      for (const l of per.values()) q += Math.ceil(l / f.step) + 1;
    }
    if (q > 0)
      put(
        fins,
        `wpf|${S.id}|${f.n}`,
        { name: f.n, u: f.u },
        r => ((r.q = wpRnd(r.q + Math.ceil(q * 100) / 100)), ids(r))
      );
  }
}
