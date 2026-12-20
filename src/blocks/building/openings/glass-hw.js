/**
 * blocks/building/openings/glass-hw.js
 *
 * Glass for bathrooms (shower screens and doors) and interior glass partitions: the catalogue (glass, systems,
 * profiles, hinges, clamps, bars, seals, thresholds, handles), the panel split, the hardware a construction needs,
 * the loads, and the glass processing rules.
 *
 * Processing and tempering rules (typical limits of glass processors; the order must be confirmed by the plant):
 * - tempered glass: from 100×250 mm, with holes or cut-outs from 150×400 mm, up to 3200×7000 mm for 6–19 mm
 *   (Press Glass, ESG); a long narrow panel — keep the sides within 1:10;
 * - holes: Ø not less than the glass thickness + 2 mm (and ≥ 6 mm), not more than 1/3 of the narrow side; from the
 *   edge to the hole rim ≥ 2 t (≥ 6 mm), between holes ≥ 2 t (≥ 10 mm), from the corner ≥ 6.5 t (Viracon,
 *   EN 12150 practice);
 * - cut-outs and notches: inner corners rounded R ≥ t (≥ 12.7 mm);
 * - glass mass: 2.5 kg per m² per mm of thickness — 8 mm is 20 kg/m².
 * A panel that cannot be tempered (too small or too narrow) is marked: it needs a safety (armour) film or laminated
 * glass instead.
 */
import { fmtNum, plural } from '../../../core/geom.js';

/** Glass kinds. op — 3D opacity, col — tint. */
export const GL_KIND = {
  clear: { n: 'Прозрачное', col: '#a9d6ef', op: 0.28 },
  opti: { n: 'Осветлённое (Optiwhite)', col: '#d9f0f7', op: 0.22 },
  satin: { n: 'Матовое (сатин)', col: '#e7eef0', op: 0.72 },
  bronze: { n: 'Тонированное бронза', col: '#a0805a', op: 0.45 },
  graphite: { n: 'Тонированное графит', col: '#5b6066', op: 0.5 },
  fluted: { n: 'Рифлёное (флутс)', col: '#cfe3ea', op: 0.6 },
  mirror: { n: 'Зеркальное (односторонняя видимость)', col: '#9aa6ad', op: 0.85 }
};
/** Thickness, mm → what it is. */
export const GL_T = {
  6: 'Закалённое 6 мм',
  8: 'Закалённое 8 мм',
  10: 'Закалённое 10 мм',
  12: 'Закалённое 12 мм',
  8.8: 'Триплекс 4.4.1 (8,8 мм)',
  10.8: 'Триплекс 5.5.1 (10,8 мм)'
};
const glassLam = t => +t === 8.8 || +t === 10.8;
export const glassKgM2 = t => 2.5 * +t;

export const GL_SYS = {
  cs: 'Цельностеклянная (на фурнитуре)',
  prof: 'Профильная (в алюминиевых профилях)'
};
export const GL_USE = { shower: 'Душевое ограждение', part: 'Перегородка интерьерная' };
/** How an edge of a panel is fixed. */
export const GL_FIX = {
  free: 'Свободная кромка',
  clamp: 'Коннекторы (точечные зажимы)',
  emb: 'Профиль встроенный (в паз, вровень с отделкой)',
  surf: 'Профиль накладной (на поверхность)',
  u: 'Профиль П-образный (швеллер)',
  clampP: 'Профиль зажимной (без силикона)'
};
/** Profile sizes: width across the glass × height, mm; groove depth. */
export const GL_PROF = {
  emb: { w: 20, h: 24, d: 18, n: 'встроенный' },
  surf: { w: 18, h: 20, d: 14, n: 'накладной' },
  u: { w: 20, h: 20, d: 15, n: 'П-образный' },
  clampP: { w: 40, h: 42, d: 30, n: 'зажимной' }
};
export const GL_DOOR = {
  hinge: 'Распашная на петлях',
  pivot: 'Маятниковая на оси (пол–потолок)',
  slide: 'Раздвижная (верхняя штанга с роликами)',
  frame: 'В алюминиевой рамке на петлях'
};
const GL_HINGE = {
  gw90: 'Петля стена–стекло 90°',
  gg180: 'Петля стекло–стекло 180°',
  gg90: 'Петля стекло–стекло 90°',
  gg135: 'Петля стекло–стекло 135°'
};
const GL_SEAL = {
  mag180: 'Уплотнитель магнитный 180°',
  mag90: 'Уплотнитель магнитный 90°',
  h: 'Уплотнитель стыковочный (H-профиль)',
  bump: 'Уплотнитель-отбойник боковой',
  sweep: 'Уплотнитель нижний с капельником',
  brush: 'Уплотнитель щёточный',
  pc: 'Профиль стыковочный поликарбонатный (стекло–стекло)',
  cover: 'Нащельник (накладка на зазор)',
  sil: 'Герметик силиконовый санитарный'
};
export const GL_THR = {
  none: 'Без порога (пол в одной плоскости, трап)',
  alu: 'Порог алюминиевый 15 мм',
  glass: 'Стеклянный барьер 50 мм',
  step: 'Бортик (под плитку) 40 мм'
};
export const GL_HANDLE = {
  knob: 'Кноб Ø40',
  pull300: 'Ручка-скоба 300 мм',
  pull450: 'Ручка-скоба 450 мм',
  towel: 'Ручка-полотенцедержатель 600 мм',
  slot: 'Ручка врезная (вырез)'
};
export const GL_FIN = { chrome: 'Хром', satin: 'Сатин', black: 'Чёрный матовый', bronze: 'Бронза', gold: 'Золото' };
export const GL_FIN_COL = { chrome: '#d4d8dc', satin: '#b9bcbf', black: '#2a2c2f', bronze: '#8a6a45', gold: '#c9a54c' };

/* ---------- processing rules ---------- */
export const TEMP_MIN = [100, 250];
export const TEMP_MIN_HOLES = [150, 400];
const TEMP_MAX = [3200, 7000];
const ASPECT_MAX = 10;
function holeRules(t) {
  t = Math.round(+t);
  return {
    dMin: Math.max(6, t + 2),
    edge: Math.max(6, 2 * t),
    between: Math.max(10, 2 * t),
    corner: 6.5 * t,
    notchR: Math.max(t, 12.7)
  };
}
/** Tempering check of a panel w×h with or without processing. */
function temperCheck(w, h, t, processed) {
  const a = Math.min(w, h),
    b = Math.max(w, h);
  const mn = processed ? TEMP_MIN_HOLES : TEMP_MIN;
  const out = [];
  let film = false;
  if (glassLam(t))
    return {
      ok: true,
      film: false,
      lam: true,
      msgs: processed ? ['триплекс без закалки с отверстиями и вырезами — для фурнитуры нужен закалённый триплекс'] : []
    };
  if (a < mn[0] || b < mn[1]) {
    film = true;
    out.push(
      `меньше минимума закалки ${mn[0]}×${mn[1]}${processed ? ' (с отверстиями/вырезами)' : ''} — закалить не получится, нужна бронеплёнка или триплекс`
    );
  }
  if (b / Math.max(1, a) > ASPECT_MAX) {
    film = true;
    out.push(
      `узкая панель 1:${fmtNum(b / Math.max(1, a), 1)} (больше 1:${ASPECT_MAX}) — при закалке поведёт или не возьмут в печь, нужна бронеплёнка`
    );
  }
  let over = false;
  if (a > TEMP_MAX[0] || b > TEMP_MAX[1]) {
    over = true;
    out.push(`больше максимума закалки ${TEMP_MAX[0]}×${TEMP_MAX[1]} — разделите панель`);
  }
  return { ok: !out.length, film, over, msgs: out };
}

/* ---------- defaults ---------- */
export function glassCfg(e) {
  const sh = (e.use || 'shower') === 'shower';
  const d = {
    use: sh ? 'shower' : 'part',
    sys: sh ? 'cs' : 'prof',
    t: sh ? 8 : 10,
    gk: 'clear',
    fin: sh ? 'chrome' : 'black',
    h: sh ? 2000 : 0, // 0 — to the ceiling
    z: sh ? 0 : 0,
    gapB: sh ? 8 : 0,
    fixB: sh ? 'free' : 'u',
    fixT: sh ? 'free' : 'u',
    fixW: sh ? 'clamp' : 'u',
    fixG: sh ? 'clamp' : 'pc',
    thr: sh ? 'none' : 'none',
    seal: true,
    handle: sh ? 'pull300' : 'pull450',
    bar: 'auto'
  };
  return Object.assign(d, e.cfg || {});
}
/** Glass height (0 — to the ceiling of the level). */
/** Height of the glass bottom: floor mark + bottom gap / profile seat + threshold. */
function glassZ0(c) {
  const PB = GL_PROF[c.fixB];
  return (
    (+c.z || 0) +
    (PB ? (c.fixB === 'emb' ? 3 - PB.d : PB.h - PB.d + 3) : c.fixB === 'free' ? +c.gapB || 0 : 0) +
    (c.thr === 'glass' ? 50 : c.thr === 'step' ? 40 : 0)
  );
}
/** Glass height (0 — to the ceiling: minus the bottom seat and the top channel / gap, so the glass goes in). */
function glassH(e, c = glassCfg(e), ceil = 2700) {
  const z0 = glassZ0(c);
  const PT = GL_PROF[c.fixT];
  const top = ceil - (PT ? (c.fixT === 'emb' ? 3 - PT.d : PT.h - PT.d + 3) : 10);
  const H = +c.h > 0 ? Math.min(+c.h, top - z0) : top - z0;
  return Math.max(300, H);
}
/** What the glass loses at a wall end: a clamp gap, or the depth of the wall channel it sits in. */
function wallTrim(c) {
  const PW = GL_PROF[c.fixW];
  return PW ? (c.fixW === 'emb' ? 3 - PW.d : PW.h - PW.d + 3) : 5;
}

/**
 * Panels of a glass run. Each segment of the polyline is split into panels: a door (hinged / pivot / sliding) and
 * fixed panels around it. Returns [{ seg, a, b, w, h, z, kind: 'fix'|'door', door?, i }], a and b — plan points.
 */
function glassPanels(e, ceil, wallAt) {
  const c = glassCfg(e);
  const H = glassH(e, c, ceil);
  const z0 = glassZ0(c);
  const out = [];
  const t = +c.t || 8;
  const nP = e.pts.length;
  // the signed turn of the run at vertex i (0 — the segments go straight on)
  const turnAt = i => {
    if (i <= 0 || i >= nP - 1) return 0;
    const a = e.pts[i - 1],
      b = e.pts[i],
      d = e.pts[i + 1];
    const u1 = Math.atan2(b.y - a.y, b.x - a.x),
      u2 = Math.atan2(d.y - b.y, d.x - b.x);
    const th = Math.atan2(Math.sin(u2 - u1), Math.cos(u2 - u1));
    return Math.abs(Math.sin(th)) > 0.05 ? th : 0;
  };
  const wStart = !!(wallAt && wallAt(e.pts[0])),
    wEnd = !!(wallAt && wallAt(e.pts[nP - 1]));
  const gap = 4; // the gap around a door
  // the joint between fixed panes, in line and in a corner: 1–2 mm as glaziers set it
  const jg = c.gapG != null && c.gapG !== '' && isFinite(+c.gapG) ? Math.max(0, +c.gapG) : 2;
  const hasDoor = i => {
    const D = (e.doors || {})[i];
    return !!(D && D.type && +D.w > 0);
  };
  // a right corner: one pane runs through to the outer face of the corner, the other butts against its face.
  // The pane without a door runs through unless the run says which one does
  const through = i => {
    if (c.corner === 'first') return 'prev';
    if (c.corner === 'second') return 'next';
    return hasDoor(i - 1) && !hasDoor(i) ? 'next' : 'prev';
  };
  /** How far the pane of a segment stops from vertex i: side 'prev' — the end of segment i−1, 'next' — the start of segment i. */
  const cornerTrim = (i, side) => {
    const th = Math.abs(turnAt(i));
    if (!th) return jg / 2;
    if (Math.abs(th - Math.PI / 2) < 0.27) return through(i) === side ? -t / 2 : t / 2 + jg;
    // any other angle: both panes stop where their inner faces would meet, the joint on the bisector
    return (t / 2) * Math.tan(th / 2) + jg / 2;
  };
  for (let i = 0; i < e.pts.length - 1; i++) {
    const A = e.pts[i],
      B = e.pts[i + 1];
    const L = Math.hypot(B.x - A.x, B.y - A.y);
    if (L < 50) continue;
    const ux = (B.x - A.x) / L,
      uy = (B.y - A.y) / L;
    const at = s => ({ x: A.x + ux * s, y: A.y + uy * s });
    const D = (e.doors || {})[i];
    const parts = [];
    // the usable length of the segment: trims at walls and corners
    const g0 = i === 0 ? (wStart ? wallTrim(c) : 0) : cornerTrim(i, 'next');
    const g1 = i === nP - 2 ? (wEnd ? wallTrim(c) : 0) : cornerTrim(i + 1, 'prev');
    const S0 = g0,
      S1 = L - g1,
      LL = S1 - S0;
    if (D && D.type && +D.w > 0 && LL > 100) {
      const w = Math.min(+D.w, LL);
      let pos = w >= LL - 1 ? 'full' : D.pos || 'r';
      if (D.type === 'slide' && pos === 'c') pos = 'r';
      if (pos === 'full') parts.push([S0, S1, 'door']);
      else if (D.type === 'slide' && w >= 100) {
        // a sliding door runs in front of the fixed panel with a 50 mm overlap
        if (pos === 'l') parts.push([S0, S0 + w, 'door'], [S0 + Math.max(0, w - 50), S1, 'fix']);
        else parts.push([S0, S1 - Math.max(0, w - 50), 'fix'], [S1 - w, S1, 'door']);
      } else if (pos === 'l') parts.push([S0, S0 + w, 'door'], [S0 + w + gap, S1, 'fix']);
      else if (pos === 'c') {
        const s0 = S0 + (LL - w) / 2;
        parts.push([S0, s0 - gap, 'fix'], [s0, s0 + w, 'door'], [s0 + w + gap, S1, 'fix']);
      } else parts.push([S0, S1 - w - gap, 'fix'], [S1 - w, S1, 'door']);
    } else if (LL > 30) parts.push([S0, S1, 'fix']);
    for (const [s0, s1, kind] of parts) {
      if (s1 - s0 < 30) continue;
      // fixed panels split to the tempering maximum and to a handy width
      const maxW = kind === 'fix' ? +c.maxW || 1600 : 1e9;
      const n = Math.max(1, Math.ceil((s1 - s0) / maxW));
      const pw = (s1 - s0 - jg * (n - 1)) / n;
      for (let k = 0; k < n; k++) {
        const a0 = s0 + k * (pw + jg),
          a1 = a0 + pw;
        out.push({
          seg: i,
          s0: a0,
          s1: a1,
          a: at(a0),
          b: at(a1),
          u: { x: ux, y: uy },
          w: a1 - a0,
          h: H,
          z: z0,
          kind,
          atStart: i === 0 && a0 <= S0 + 1,
          atEnd: i === nP - 2 && a1 >= S1 - 1,
          railed: kind === 'fix' && D && D.type === 'slide',
          segL: L,
          // a corner of the run at this end of the pane: sv — the vertex in the frame of the pane (s from its
          // start), k — tan of half the signed turn; the profiles are mitred along the bisector by these
          cL: i > 0 && a0 <= S0 + 1 && turnAt(i) ? { sv: -a0, k: Math.tan(turnAt(i) / 2) } : null,
          cR: i < nP - 2 && a1 >= S1 - 1 && turnAt(i + 1) ? { sv: L - a0, k: Math.tan(turnAt(i + 1) / 2) } : null,
          door: kind === 'door' ? D : null,
          i: out.length
        });
      }
    }
  }
  return out;
}

/**
 * The run of a channel profile under or over a fixed pane: [s0, s1] in the frame of the pane, on its axis. At a
 * corner of the run where the neighbour pane is fixed too the profile goes to the vertex and is mitred there.
 */
export function glassProfRun(p) {
  const mit = (c, nb) => c && nb && nb.kind === 'fix' && nb.seg !== p.seg;
  return {
    s0: mit(p.cL, p.nL) ? p.cL.sv : 0,
    s1: mit(p.cR, p.nR) ? p.cR.sv : p.w,
    mL: mit(p.cL, p.nL),
    mR: mit(p.cR, p.nR)
  };
}
/**
 * The run of a threshold under a pane (any kind: it runs under doors too): to the vertex at a corner of the run
 * where there is a neighbour pane on the other segment, with the mitre k (0 — a square end).
 */
export function glassThrRun(p) {
  const mit = (c, nb) => !!(c && nb && nb.seg !== p.seg);
  const mL = mit(p.cL, p.nL),
    mR = mit(p.cR, p.nR);
  return { s0: mL ? p.cL.sv : 0, s1: mR ? p.cR.sv : p.w, kL: mL ? p.cL.k : 0, kR: mR ? p.cR.k : 0 };
}
/** The length of that profile to order: by the long side of each mitre. */
function glassProfLen(p, P) {
  const r = glassProfRun(p);
  return r.s1 - r.s0 + (r.mL ? Math.abs(p.cL.k) : 0) * (P.w / 2) + (r.mR ? Math.abs(p.cR.k) : 0) * (P.w / 2);
}
/**
 * Hardware, processing and loads of a glass run. walls — function(p) → the wall at a plan point (or null).
 * Returns { panels, items: [{k, n, q, u}], holes, loads: [...], issues: [[lvl, msg]] }.
 */
export function glassCalc(e, ceil, wallAt) {
  const c = glassCfg(e);
  const P_ = glassPanels(e, ceil, wallAt);
  const t = +c.t,
    kg = glassKgM2(t);
  const R = holeRules(t);
  const items = new Map();
  const add = (k, n, q, u = 'шт') => {
    const it = items.get(k) || { k, n, q: 0, u };
    it.q += q;
    items.set(k, it);
  };
  const issues = [];
  const loads = [];
  const fin = GL_FIN[c.fin] || '';
  if (!P_.length)
    return {
      c,
      panels: [],
      items: [],
      issues: [['warn', 'Нет ни одной панели: участки короче 50 мм']],
      loads: [],
      edges: 0,
      area: 0,
      mass: 0,
      rules: R
    };
  // hole sizes and offsets of the fittings grow with the glass
  const dClamp = Math.max(R.dMin, 14),
    dSmall = Math.max(R.dMin, 12);
  const xClamp = Math.max(30, Math.ceil(R.edge + dClamp / 2 + 1));
  const xEdge = Math.max(60, Math.ceil(R.corner * 0.75));
  for (const p of P_) {
    p.holes = [];
    p.notches = [];
  }
  for (const p of P_) {
    p.m = (p.w * p.h * kg) / 1e6;
    // the edges: wall at the start/end of the run, glass neighbour, or free
    const startWall = p.atStart && wallAt && wallAt(e.pts[0]);
    const endWall = p.atEnd && wallAt && wallAt(e.pts[e.pts.length - 1]);
    const near = (u, v) => Math.hypot(u.x - v.x, u.y - v.y) < 4 + t + 6;
    const nbL = P_.find(q => q !== p && near(q.b, p.a));
    const nbR = P_.find(q => q !== p && near(q.a, p.b));
    p.nL = nbL || null;
    p.nR = nbR || null;
    p.edgeL = startWall ? 'wall' : nbL ? 'glass' : 'free';
    p.edgeR = endWall ? 'wall' : nbR ? 'glass' : 'free';
    if (p.kind === 'fix') {
      // fixed panel: wall side, bottom, top
      const nEdge = L => (L <= 1200 ? 2 : 3);
      for (const [side, ed] of [
        ['L', p.edgeL],
        ['R', p.edgeR]
      ]) {
        if (ed === 'wall') {
          if (c.fixW === 'clamp') {
            const n = nEdge(p.h);
            add('clampW', `Коннектор стена–стекло 90°, ${fin}`, n);
            for (let k = 0; k < n; k++)
              p.holes.push({
                side,
                x: side === 'L' ? xClamp : p.w - xClamp,
                y: 150 + (k * (p.h - 300)) / Math.max(1, n - 1),
                d: dClamp,
                kind: 'коннектор'
              });
          } else if (GL_PROF[c.fixW])
            add('prof' + c.fixW, `Профиль ${GL_PROF[c.fixW].n} пристенный, ${fin}`, p.h / 1000, 'м');
        } else if (ed === 'glass' && side === 'R' && p.nR && p.nR.kind === 'fix') {
          if (c.fixG === 'clamp') {
            const n = nEdge(p.h);
            add('clampG', `Коннектор стекло–стекло, ${fin}`, n);
            for (let k = 0; k < n; k++) {
              const y = 150 + (k * (p.h - 300)) / Math.max(1, n - 1);
              p.holes.push({ x: p.w - xClamp, y, d: dClamp, kind: 'коннектор' });
              p.nR.holes.push({ x: xClamp, y, d: dClamp, kind: 'коннектор' });
            }
          } else if (c.fixG === 'pc') add('pc', GL_SEAL.pc, p.h / 1000, 'м');
          else add('silG', 'Стык стекло–стекло на прозрачном силиконе', p.h / 1000, 'м');
        }
      }
      if (c.fixB !== 'free' && GL_PROF[c.fixB])
        add(
          'profB' + c.fixB,
          `Профиль ${GL_PROF[c.fixB].n} нижний, ${fin}`,
          glassProfLen(p, GL_PROF[c.fixB]) / 1000,
          'м'
        );
      if (c.fixT !== 'free' && GL_PROF[c.fixT])
        add(
          'profT' + c.fixT,
          `Профиль ${GL_PROF[c.fixT].n} верхний, ${fin}`,
          glassProfLen(p, GL_PROF[c.fixT]) / 1000,
          'м'
        );
      if (c.fixB === 'free' && c.fixW !== 'clamp' && !GL_PROF[c.fixW])
        issues.push(['bad', `Панель ${p.i + 1}: ничем не закреплена — задайте профиль или коннекторы`]);
      // clamps only, no bottom support: the clamps carry the weight
      if (c.fixB === 'free' && c.fixW === 'clamp' && (p.edgeL === 'wall' || p.edgeR === 'wall')) {
        const n = (p.edgeL === 'wall' ? nEdge(p.h) : 0) + (p.edgeR === 'wall' ? nEdge(p.h) : 0);
        const per = p.m / Math.max(1, n);
        loads.push([
          `Панель ${p.i + 1}`,
          `${fmtNum(p.m, 1)} кг на ${n} ${plural(n, 'коннектор', 'коннектора', 'коннекторов')}: ${fmtNum(per, 1)} кг на коннектор`
        ]);
        if (per > 25)
          issues.push([
            'warn',
            `Панель ${p.i + 1}: ${per.toFixed(0)} кг на коннектор — больше 25 кг, поставьте нижний профиль или больше коннекторов`
          ]);
      }
    } else {
      const D = p.door || {};
      const dt = D.type || 'hinge';
      p.m = (p.w * p.h * kg) / 1e6;
      if (dt === 'hinge' || dt === 'frame') {
        // which side the hinges are on: next to a wall → wall hinges, next to glass → glass hinges
        const nbFix = q => q && q.kind === 'fix';
        const hs =
          D.hs || (p.edgeL === 'wall' ? 'L' : p.edgeR === 'wall' ? 'R' : nbFix(p.nL) ? 'L' : nbFix(p.nR) ? 'R' : 'L');
        const onWall = (hs === 'L' ? p.edgeL : p.edgeR) === 'wall';
        const hingeTo = hs === 'L' ? p.nL : p.nR;
        if (!onWall && !nbFix(hingeTo))
          issues.push([
            'bad',
            `Дверь ${p.i + 1}: петли со стороны, где нет ни стены, ни глухой панели — переставьте петли или добавьте панель`
          ]);
        const n = p.m <= 40 && p.w <= 900 ? 2 : p.m <= 65 && p.w <= 1000 ? 3 : 4;
        const off = 200;
        const dd = p.h - 2 * off;
        // on glass: the angle to the neighbour panel picks the hinge (180° in line, 90° / 135° at a corner)
        let hk = onWall ? 'gw90' : D.hinge || 'gg180';
        const nb = P_.find(
          q =>
            q !== p &&
            q.kind === 'fix' &&
            (hs === 'L' ? Math.hypot(q.b.x - p.a.x, q.b.y - p.a.y) < 10 : Math.hypot(q.a.x - p.b.x, q.a.y - p.b.y) < 10)
        );
        if (!onWall && !D.hinge && nb) {
          const cr = Math.abs(nb.u.x * p.u.y - nb.u.y * p.u.x),
            dt = nb.u.x * p.u.x + nb.u.y * p.u.y;
          hk = cr < 0.2 ? 'gg180' : Math.abs(dt) < 0.2 ? 'gg90' : 'gg135';
        }
        if (nb && !onWall) {
          nb.carry = true;
          for (let k = 0; k < n; k++)
            nb.notches.push({
              side: hs === 'L' ? 'R' : 'L',
              y: off + (k * dd) / Math.max(1, n - 1),
              w: 50,
              d: 30,
              kind: 'петля'
            });
        }
        add('h' + hk, `${GL_HINGE[hk]}, ${fin}`, n);
        p.hk = hk;
        p.hOnWall = onWall;
        const M = p.m * 9.81 * (p.w / 2 / 1000);
        const F = M / Math.max(0.3, dd / 1000);
        loads.push([
          `Дверь ${p.i + 1}`,
          `${Math.round(p.w)}×${Math.round(p.h)} мм, ${fmtNum(p.m, 1)} кг на ${n} петлях; вырывающее усилие верхней петли ≈ ${Math.round(F)} Н (${(F / 9.81).toFixed(0)} кгс)`
        ]);
        if (n === 4)
          issues.push([
            'bad',
            `Дверь ${p.i + 1}: ${p.m.toFixed(0)} кг / ширина ${Math.round(p.w)} — больше допустимого для петель (65 кг, 1000 мм). Уменьшите ширину или поставьте маятниковую ось`
          ]);
        if (onWall && wallAt) {
          const w = wallAt(hs === 'L' ? p.a : p.b);
          if (w && w.framed)
            issues.push([
              'warn',
              `Дверь ${p.i + 1}: петли на каркасной стене — нужна закладная (брус или профиль-усиление), вырывающее усилие ≈ ${Math.round(F)} Н`
            ]);
        }
        if (!onWall && c.fixT === 'free') {
          issues.push([
            'info',
            `Дверь ${p.i + 1} висит на стекле: соседняя панель несёт её вес — нужна стабилизирующая штанга`
          ]);
          p.needBar = true;
        }
        for (let k = 0; k < n; k++) {
          const y = off + (k * dd) / Math.max(1, n - 1);
          p.notches.push({ side: hs, y, w: 50, d: 30, kind: 'петля' });
        }
        p.hs = hs;
        if (c.seal) {
          const free = hs === 'L' ? p.edgeR : p.edgeL;
          add(
            free === 'wall' ? 'smag90' : 'smag180',
            free === 'wall' ? GL_SEAL.mag90 : GL_SEAL.mag180,
            p.h / 1000,
            'м'
          );
          add('ssweep', GL_SEAL.sweep, p.w / 1000, 'м');
          add('sbump', GL_SEAL.bump, p.h / 1000, 'м');
        }
      } else if (dt === 'pivot') {
        add('piv', `Ось маятниковая пол–потолок (до 80 кг), ${fin}`, 1);
        loads.push([`Дверь ${p.i + 1}`, `${fmtNum(p.m, 1)} кг на маятниковой оси`]);
        if (p.m > 80) issues.push(['bad', `Дверь ${p.i + 1}: ${p.m.toFixed(0)} кг — больше 80 кг для оси`]);
        p.hs = 'L';
        p.notches.push(
          { side: 'B', x: 60, w: 60, d: 25, kind: 'ось' },
          { side: 'T', x: 60, w: 60, d: 25, kind: 'ось' }
        );
        if (c.seal) add('sbrush', GL_SEAL.brush, (p.w + 2 * p.h) / 1000, 'м');
      } else if (dt === 'slide') {
        add('rail', `Штанга-направляющая Ø25 с роликами, ${fin}`, (p.segL || p.w * 2) / 1000, 'м');
        add('roll', 'Ролик раздвижной двери (пара)', 1);
        add('guide', 'Направляющая нижняя (флажок)', 1);
        loads.push([`Дверь ${p.i + 1}`, `${fmtNum(p.m, 1)} кг на 2 роликах: ${fmtNum(p.m / 2, 1)} кг на ролик`]);
        if (p.m > 60)
          issues.push([
            'warn',
            `Раздвижная дверь ${p.i + 1}: ${p.m.toFixed(0)} кг — проверьте ролики (обычно до 60–80 кг)`
          ]);
        p.holes.push(
          { x: xEdge, y: p.h - xEdge, d: dClamp, kind: 'ролик' },
          { x: p.w - xEdge, y: p.h - xEdge, d: dClamp, kind: 'ролик' }
        );
        if (c.seal) add('sh', GL_SEAL.h, p.h / 1000, 'м');
      }
      if (c.handle) {
        add('hd' + c.handle, `${GL_HANDLE[c.handle]}, ${fin}`, 1);
        if (c.handle !== 'slot') {
          const hx = p.hs === 'L' ? p.w - xEdge : xEdge;
          const hl = c.handle === 'pull450' ? 450 : c.handle === 'towel' ? 600 : c.handle === 'pull300' ? 300 : 0;
          if (hl)
            p.holes.push(
              { x: hx, y: 1050 - p.z + hl / 2, d: dSmall, kind: 'ручка' },
              { x: hx, y: 1050 - p.z - hl / 2, d: dSmall, kind: 'ручка' }
            );
          else p.holes.push({ x: hx, y: 1050 - p.z, d: dSmall, kind: 'ручка' });
        } else p.notches.push({ side: p.hs === 'L' ? 'R' : 'L', y: 1050 - p.z, w: 120, d: 25, kind: 'ручка' });
      }
    }
  }
  // stabiliser bars: a fixed panel with a free vertical edge and no top fixing, or a door on glass
  const tall = P_.filter(
    p =>
      p.kind === 'fix' &&
      c.fixT === 'free' &&
      !p.railed &&
      (p.edgeL === 'free' ||
        p.edgeR === 'free' ||
        p.carry ||
        (p.w > 400 && ((p.nL && p.nL.kind === 'door') || (p.nR && p.nR.kind === 'door'))))
  );
  const needBar = c.bar === 'on' || (c.bar === 'auto' && (tall.length || P_.some(p => p.needBar)));
  if (needBar && c.bar !== 'off' && c.fixT === 'free') {
    const L = Math.min(1000, Math.max(300, (tall[0] || P_[0]).w));
    add('bar', `Штанга стабилизирующая стена–стекло Ø19, ${fin}`, Math.max(1, tall.length || 1));
    loads.push(['Штанга', `Ø19 до ${L} мм от стены; длиннее 1000 мм — штанга к потолку`]);
    // the bar holds the edge away from the wall
    for (const p of tall)
      p.holes.push({
        x: p.edgeL === 'wall' ? p.w - xEdge : p.edgeR === 'wall' ? xEdge : p.edgeR === 'free' ? p.w - xEdge : xEdge,
        y: p.h - xEdge,
        d: dSmall,
        kind: 'штанга'
      });
  }
  for (const p of P_) {
    // tempering, processing
    const processed = p.holes.length + p.notches.length > 0;
    p.temper = temperCheck(p.w, p.h, t, processed);
    const loaded = processed || p.kind === 'door' || p.carry;
    for (const m of p.temper.msgs)
      issues.push([
        p.temper.over || (p.temper.film && loaded) ? 'bad' : p.temper.film || p.temper.lam ? 'warn' : 'info',
        `Панель ${p.i + 1} ${Math.round(p.w)}×${Math.round(p.h)}: ${m}`
      ]);
    if (p.temper.film && loaded)
      issues.push([
        'bad',
        `Панель ${p.i + 1}: незакалённое стекло с отверстиями или нагрузкой — бронеплёнка не заменяет закалку. Нужен закалённый триплекс или другой раскрой`
      ]);
    for (let a = 0; a < p.holes.length; a++)
      for (let b = a + 1; b < p.holes.length; b++) {
        const A = p.holes[a],
          B = p.holes[b];
        const g = Math.hypot(A.x - B.x, A.y - B.y) - (A.d + B.d) / 2;
        if (g < R.between - 0.1)
          issues.push([
            'warn',
            `Панель ${p.i + 1}: отверстия ближе ${Math.round(g)} мм друг к другу — нужно ≥ ${R.between} мм`
          ]);
      }
    // hole rules
    for (const hl of p.holes) {
      const ed = Math.min(hl.x - hl.d / 2, p.w - hl.x - hl.d / 2, hl.y - hl.d / 2, p.h - hl.y - hl.d / 2);
      if (ed < R.edge - 0.1)
        issues.push([
          'warn',
          `Панель ${p.i + 1}: отверстие Ø${hl.d} в ${Math.round(ed)} мм от кромки — нужно не меньше ${R.edge} мм (2 толщины)`
        ]);
      if (hl.d > Math.min(p.w, p.h) / 3)
        issues.push(['warn', `Панель ${p.i + 1}: отверстие Ø${hl.d} больше 1/3 узкой стороны`]);
      if (hl.d < R.dMin)
        issues.push(['warn', `Панель ${p.i + 1}: отверстие Ø${hl.d} меньше допустимого Ø${R.dMin} для ${t} мм`]);
      const cd =
        Math.min(
          Math.hypot(hl.x, hl.y),
          Math.hypot(p.w - hl.x, hl.y),
          Math.hypot(hl.x, p.h - hl.y),
          Math.hypot(p.w - hl.x, p.h - hl.y)
        ) -
        hl.d / 2;
      if (cd < R.corner - 0.1)
        issues.push([
          'warn',
          `Панель ${p.i + 1}: отверстие ближе ${Math.round(cd)} мм к углу — нужно ≥ ${Math.round(R.corner)} мм (6,5 толщины)`
        ]);
    }
    for (const n of p.notches)
      if (n.y != null && (n.y - n.w / 2 < R.corner || p.h - n.y - n.w / 2 < R.corner))
        issues.push(['warn', `Панель ${p.i + 1}: вырез под ${n.kind} ближе ${Math.round(R.corner)} мм к углу`]);
    if (p.temper.film) add('film', 'Бронеплёнка (защитная плёнка) на незакаливаемые панели', (p.w * p.h) / 1e6, 'м²');
  }
  if (c.use === 'shower' && c.fixB === 'free' && c.thr === 'none') add('sil', GL_SEAL.sil + ' (туба 280 мл)', 1);
  if (c.thr === 'alu') add('thr', GL_THR.alu, P_.reduce((a, p) => a + p.w, 0) / 1000, 'м');
  if (c.thr === 'glass') add('thrg', GL_THR.glass + ' (стекло 8 мм)', P_.reduce((a, p) => a + p.w, 0) / 1000, 'м');
  if (c.use === 'part') {
    // partitions: covers on the door gaps, brush seals, glass joints
    for (const p of P_)
      if (p.kind === 'door' && (p.door || {}).type !== 'slide') add('cover', GL_SEAL.cover, p.h / 1000, 'м');
  }
  let edges = 0;
  for (const p of P_) edges += (2 * (p.w + p.h)) / 1000;
  const area = P_.reduce((a, p) => a + (p.w * p.h) / 1e6, 0);
  const mass = P_.reduce((a, p) => a + p.m, 0);
  return { c, panels: P_, items: [...items.values()], issues, loads, edges, area, mass, rules: R };
}
