import { doorDrawModel, doorSheets } from '../building/openings/door-drawings.js';
import { byId } from '../building/walls/walls.js';
import { asmSheets } from './asm-sheets.js';
import { BLUM_NL, CBK, cabHardware, cabParts, hingeCount, hingesFor } from './cabinets.js';
import { cwGeneral, cwGeneralInside } from './casework-ui.js';
import { DR_JOIN, DR_K, drCSV, drHardware, drSig, drillUnit } from './drilling.js';
import { KD, KM, kitEndParts, kitFrontsOf, kitHardware, kitLayout, kmFS } from './kitchen.js';
import { partsToCut } from './parts-editor.js';
import { fdGeneralPlan } from './sheet-island.js';
import { furnCad, furnCad11, saveCad, saveCnc, zipStore } from '../io/cad-export.js';
import { filesState } from '../io/files.js';
import { esc } from '../uikit/dom.js';
import { log } from '../uikit/messages.js';
import { openWindow } from '../uikit/window.js';
import { S, uiHooks } from '../../core/document.js';
import { $ } from '../../core/env.js';
import { changed, pushUndo } from '../../core/history.js';
import { XT } from '../../core/xt.js';

/**
 * blocks/furniture/furniture-drawings
 *
 * Drawing set (A3) for case furniture and the kitchen: general view, part drawings, cutting maps, assembly
 * scheme, specification.
 */















/* корпусная мебель и кухня: комплект чертежей (A3) — общий вид с размерами, деталировка с кромкой и присадкой,
   карты раскроя ЛДСП / ХДФ / МДФ, схема сборки (аксонометрия с разнесением), спецификация материалов и фурнитуры */
export var FD_SHEET = {
  ldsp: { n: 'ЛДСП', W: 2800, H: 2070, th: '16/18' },
  hdf: { n: 'ХДФ 3 мм', W: 2800, H: 2070 },
  front: { n: 'МДФ/ЛДСП фасадная 18 мм', W: 2800, H: 2070 }
};
export const FD_KERF = 4,
  FD_TRIM = 10;
export function edgeInfo(edge, L, W) {
  const s = String(edge || '');
  if (!s) return { sides: [], len: {}, label: '—' };
  const th = (s.match(/(\d+(?:[.,]\d+)?)\s*мм/) || [])[1] || '2';
  const t = th.replace('.', ',');
  if (/периметр/i.test(s))
    return { sides: ['b', 't', 'l', 'r'], len: { [t]: 2 * L + 2 * W }, label: `${t} мм по периметру`, t };
  const n = +((s.match(/Д(\d)/) || [])[1] || 1);
  const sides = n >= 2 ? ['b', 't'] : ['b'];
  return { sides, len: { [t]: L * sides.length }, label: `${t} мм, ${n} дл. сторона${n > 1 ? 'ы' : ''}`, t };
}
/* ---------- model: units → parts ---------- */
function cabFurnUnit(c, name) {
  const R = cabParts(c);
  return { name, c, R, parts: R.parts.map(p => ({ ...p })) };
}
function kitUnitCfg(e, it) {
  const c = e.cfg,
    m = it.m,
    k = m.kind,
    w = +m.w;
  const cd = ((it.r && it.r.depth) || c.depth) - 40;
  if (it.row === 'low') {
    const tall = it.tall;
    return {
      w,
      h: tall ? c.wallZ + c.wallH - c.legs : c.baseH,
      d: cd,
      t: 16,
      sec: 1,
      doors: false,
      fills: ['shelves'],
      nf: [/b_door|b_corner|t_store/.test(k) ? 1 : tall ? 3 : 0],
      back: k === 'b_sink' ? 'none' : 'hdf',
      plinth: 0,
      legs: false,
      drawer: c.drawer,
      handle: c.handle,
      col: c.ccol,
      fcol: c.fcol,
      kitchen: true
    };
  }
  return {
    w,
    h: c.wallH,
    d: c.wallD,
    t: 16,
    sec: 1,
    doors: false,
    fills: ['shelves'],
    nf: [k === 'w_hood' ? 0 : 1],
    back: 'hdf',
    plinth: 0,
    legs: false,
    drawer: c.drawer,
    handle: c.handle,
    col: c.ccol,
    fcol: c.fcol
  };
}
/** Units of the drawing model of a kitchen (or of the pseudo kitchen of an island): modules with fronts and drawer boxes, and the decorative ends. */
export function kitFurnUnits(e) {
  const L = kitLayout(e),
    c = e.cfg;
  const out = [];
  let n = 0;
  for (const it of L.items) {
    const k = it.m.kind;
    if (k === 'gap' || k === 'wgap' || (kmFS(k) && !it.m.parts)) continue;
    n++;
    const cc = kitUnitCfg(e, it);
    const U = cabFurnUnit(cc, `М${n} · ${KM[k].n} ${it.m.w}${it.m.parts ? ' (свои детали)' : ''}`);
    U.mod = it.m.id;
    U.it = it;
    U.no = n;
    if (it.m.parts) {
      // own parts: exactly as drawn in the constructor
      U.parts = partsToCut(it.m.parts, it.row === 'low' ? 0 : c.wallZ);
      out.push(U);
      continue;
    }
    if (it.row === 'low' && !it.tall) {
      U.parts = U.parts.filter(p => p.name !== 'Крыша');
      U.parts.push({
        name: 'Царга (планка) верхняя',
        L: cc.w - 2 * cc.t,
        W: 100,
        t: cc.t,
        mat: 'ldsp',
        edge: 'Д1 0,4 мм',
        box: [cc.t, 0, cc.h - cc.t, cc.w - cc.t, 100, cc.h],
        qty: 2,
        grp: 'Корпус'
      });
    }
    // fronts and drawer boxes from the kitchen layout
    for (const f of kitFrontsOf(e, it)) {
      const H_ = Math.round(f.z1 - f.z0),
        W_ = Math.round(f.x1 - f.x0);
      if (f.tech) continue;
      U.parts.push({
        name:
          f.kind === 'door'
            ? 'Фасад распашной'
            : f.kind === 'drawer'
              ? 'Фасад ящика'
              : f.kind === 'flap'
                ? 'Фасад подъёмный'
                : f.kind === 'dw'
                  ? 'Фасад ПММ (на петлях ПММ)'
                  : f.kind === 'glass'
                    ? 'Дверь стеклянная (рамка)'
                    : 'Панель глухая углового модуля',
        L: H_,
        W: W_,
        t: 18,
        mat: 'front',
        edge: 'по периметру 2 мм',
        box: [
          f.x0,
          cc.d,
          f.z0 - (it.row === 'low' ? c.legs : c.wallZ),
          f.x1,
          cc.d + 18,
          f.z1 - (it.row === 'low' ? c.legs : c.wallZ)
        ],
        qty: 1,
        grp: 'Фасады',
        hinge: f.hinge
      });
      if (f.kind === 'drawer') {
        const NL = BLUM_NL(cc.d);
        const LW = cc.w - 2 * cc.t;
        const bh = Math.min(186, Math.max(90, H_ - 60));
        U.parts.push(
          {
            name: 'Дно ящика ЛДСП 16 (по формуле Blum)',
            L: NL - 10,
            W: LW - (cc.drawer === 'legrabox' ? 35 : cc.drawer === 'tandembox' ? 75 : 42),
            t: 16,
            mat: 'ldsp',
            edge: '',
            qty: 1,
            grp: 'Ящики'
          },
          {
            name: 'Задняя стенка ящика ЛДСП 16',
            L: LW - (cc.drawer === 'legrabox' ? 38 : 87),
            W: bh - 30,
            t: 16,
            mat: 'ldsp',
            edge: '',
            qty: 1,
            grp: 'Ящики'
          }
        );
      }
    }
    out.push(U);
  }
  const ends = kitEndParts(e);
  if (ends.length) {
    n++;
    const U = cabFurnUnit(
      {
        w: 18,
        h: 700,
        d: 560,
        t: 18,
        sec: 1,
        doors: false,
        fills: [],
        nf: [0],
        back: 'none',
        plinth: 0,
        legs: false,
        col: c.fcol,
        fcol: c.fcol
      },
      `М${n} · Боковины декоративные`
    );
    U.parts = ends;
    U.no = n;
    out.push(U);
  }
  return out;
}
export function furnModel(kind, id) {
  const e = byId(id);
  if (!e) return null;
  let units, title, hw, ke, plan;
  if (kind === 'cab') {
    const c = e.cfg;
    units = [cabFurnUnit(c, `${CBK[c.kind] || 'Корпус'} ${c.w}×${c.h}×${c.d}`)];
    title = `${CBK[c.kind] || 'Корпусная мебель'} ${c.w}×${c.h}×${c.d}`;
    hw = cabHardware(c, units[0].R);
  } else if (XT[e.type] && XT[e.type].furn) {
    const F = XT[e.type].furn(e);
    units = F.units;
    title = F.title;
    hw = F.hw;
    ke = F.kit || null;
    plan = F.plan || null;
  } else {
    units = kitFurnUnits(e);
    title = `Кухня: ${e.runs.length} ${e.runs.length === 1 ? 'стена' : 'стены'}, ${units.length} модулей`;
    hw = kitHardware(e).map(h => [h.n, h.q, h.u]);
  }
  // drilling from the part geometry: connectors at the joints, shelf pins, hinges, runners, handles
  const cfg = ke ? ke.cfg : e.cfg || {};
  const join = (e.cfg || {}).join === 'minifix' ? 'minifix' : 'conf';
  if (ke) kind = 'kitchen';
  const NT = {};
  const sumN = N => {
    for (const [k, v] of Object.entries(N)) NT[k] = (NT[k] || 0) + v;
  };
  const dOpts = { join, handle: cfg.handle, hSize: kind === 'casework' ? cfg.hSize : kind === 'kitchen' ? 160 : 0 };
  if (kind === 'casework') {
    // one carcass along each run: the sections share partitions, so they are drilled together
    const groups = new Map();
    for (const U of units) {
      const R = U.S_ ? U.S_.R : U.R;
      const dx = U.S_ ? U.S_.b0 : R ? R.xs0 : 0;
      if (!groups.has(R)) groups.set(R, []);
      for (const p of U.parts) groups.get(R).push({ p, dx });
    }
    for (const L of groups.values()) {
      const W = L.map(({ p, dx }) => ({
        ...p,
        box: p.box ? [p.box[0] + dx, p.box[1], p.box[2], p.box[3] + dx, p.box[4], p.box[5]] : null,
        _src: p
      }));
      sumN(drillUnit({ parts: W }, dOpts));
      for (const w of W) w._src.holes = w.holes || [];
    }
  } else for (const U of units) sumN(drillUnit(U, { ...dOpts, wallUnit: !!(U.it && U.it.row !== 'low') }));
  hw = hw.filter(h => !/^Конфирмат/.test(h[0])).concat(drHardware(NT, join));
  // shelf pins counted from the drilling when the item's own list has no such row (the kitchen)
  if (NT.pin && !hw.some(h => /Полкодержатель/.test(h[0])))
    hw.push(['Полкодержатель Ø5 (под переставные полки)', NT.pin, 'шт']);
  // positions: identical parts (with identical drilling) share a number
  const pos = new Map();
  let np = 0;
  for (const U of units)
    for (const p of U.parts) {
      if (p.nocut) continue;
      const k = [p.name, p.L, p.W, p.t, p.mat, p.edge, drSig(p)].join('|');
      if (!pos.has(k))
        pos.set(k, {
          no: ++np,
          name: p.name,
          L: p.L,
          W: p.W,
          t: p.t,
          mat: p.mat,
          edge: p.edge,
          qty: 0,
          units: new Set(),
          grp: p.grp,
          hinge: p.hinge,
          ex: p
        });
      const P_ = pos.get(k);
      P_.qty += p.qty;
      P_.units.add(U.no || 1);
      p.pos = P_.no;
    }
  const P = [...pos.values()];
  const area = {},
    edges = {};
  for (const p of P) {
    area[p.mat] = (area[p.mat] || 0) + (p.L * p.W * p.qty) / 1e6;
    const ei = edgeInfo(p.edge, p.L, p.W);
    for (const [t, l] of Object.entries(ei.len)) edges[t] = (edges[t] || 0) + (l * p.qty) / 1000;
  }
  const cut = {};
  for (const mat of Object.keys(FD_SHEET)) {
    const items = [];
    for (const p of P) if (p.mat === mat) for (let i = 0; i < p.qty; i++) items.push({ w: p.L, h: p.W, pos: p.no });
    if (items.length) cut[mat] = furnPackSheets(items, FD_SHEET[mat].W, FD_SHEET[mat].H);
  }
  const KE = ke || (kind === 'kitchen' ? e : null);
  // hardware of one module (hinges, drawers, legs, hangers …) for the assembly steps of the kitchen
  const unitHw = U => (KE && U.it ? kitHardware({ ...KE, mods: [U.it.m] }).map(h => [h.n, h.q, h.u]) : []);
  return { kind, id, e: ke || e, title, units, P, hw, area, edges, cut, join, drill: NT, own: e, unitHw, plan };
}
/* ---------- MaxRects (best short side fit), rotation allowed, kerf + trim ---------- */
function furnPackSheets(items, SW, SH) {
  const W = SW - 2 * FD_TRIM,
    H = SH - 2 * FD_TRIM;
  const sheets = [];
  const it = items.slice().sort((a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h) || b.w * b.h - a.w * a.h);
  const newSheet = () => {
    const s = { free: [{ x: 0, y: 0, w: W + FD_KERF, h: H + FD_KERF }], placed: [] };
    sheets.push(s);
    return s;
  };
  const place = (s, r) => {
    const out = [];
    for (const f of s.free) {
      if (r.x >= f.x + f.w || r.x + r.w <= f.x || r.y >= f.y + f.h || r.y + r.h <= f.y) {
        out.push(f);
        continue;
      }
      if (r.x > f.x) out.push({ x: f.x, y: f.y, w: r.x - f.x, h: f.h });
      if (r.x + r.w < f.x + f.w) out.push({ x: r.x + r.w, y: f.y, w: f.x + f.w - r.x - r.w, h: f.h });
      if (r.y > f.y) out.push({ x: f.x, y: f.y, w: f.w, h: r.y - f.y });
      if (r.y + r.h < f.y + f.h) out.push({ x: f.x, y: r.y + r.h, w: f.w, h: f.y + f.h - r.y - r.h });
    }
    s.free = out.filter(
      (a, i) =>
        !out.some(
          (b, j) =>
            j !== i &&
            a.x >= b.x &&
            a.y >= b.y &&
            a.x + a.w <= b.x + b.w &&
            a.y + a.h <= b.y + b.h &&
            (j < i || a.w !== b.w || a.h !== b.h || a.x !== b.x || a.y !== b.y)
        )
    );
  };
  const over = [];
  for (const p of it) {
    const w = p.w + FD_KERF,
      h = p.h + FD_KERF;
    let best = null;
    for (const s of sheets)
      for (const f of s.free)
        for (const [rw, rh, rot] of [
          [w, h, false],
          [h, w, true]
        ]) {
          if (rw <= f.w && rh <= f.h) {
            const sc = Math.min(f.w - rw, f.h - rh);
            if (!best || sc < best.sc) best = { s, x: f.x, y: f.y, w: rw, h: rh, rot, sc };
          }
        }
    if (!best) {
      if ((w > W + FD_KERF || h > H + FD_KERF) && (h > W + FD_KERF || w > H + FD_KERF)) {
        over.push(p);
        continue;
      }
      const s = newSheet();
      const rot = !(w <= W + FD_KERF && h <= H + FD_KERF);
      best = { s, x: 0, y: 0, w: rot ? h : w, h: rot ? w : h, rot };
    }
    best.s.placed.push({
      ...p,
      x: best.x,
      y: best.y,
      rw: best.rot ? p.h : p.w,
      rh: best.rot ? p.w : p.h,
      rot: best.rot
    });
    place(best.s, { x: best.x, y: best.y, w: best.w, h: best.h });
  }
  for (const s of sheets) {
    s.used = s.placed.reduce((a, p) => a + p.w * p.h, 0);
    s.util = s.used / (SW * SH);
  }
  return { sheets, over, SW, SH };
}
/* ---------- SVG drawing helpers (mm on an A3 sheet) ---------- */
const FDF = 'font-family="IBM Plex Sans, Arial, sans-serif"';
export function svgT(x, y, t, sz = 3.5, anc = 'start', extra = '') {
  return `<text x="${x.toFixed(2)}" y="${y.toFixed(2)}" font-size="${sz}" text-anchor="${anc}" ${FDF} ${extra}>${esc(String(t))}</text>`;
}
export function svgL(x1, y1, x2, y2, w = 0.25, col = '#000', dash = '') {
  return `<line x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}" stroke="${col}" stroke-width="${w}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
}
export function svgR(x, y, w, h, sw = 0.35, fill = 'none', col = '#000', extra = '') {
  return `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${Math.max(0, w).toFixed(2)}" height="${Math.max(0, h).toFixed(2)}" fill="${fill}" stroke="${col}" stroke-width="${sw}" ${extra}/>`;
}
function arrowHead(x, y, ang, s = 2.2) {
  const a1 = ang + 2.75,
    a2 = ang - 2.75;
  return `<path d="M${x.toFixed(2)},${y.toFixed(2)} L${(x + s * Math.cos(a1)).toFixed(2)},${(y + s * Math.sin(a1)).toFixed(2)} L${(x + s * Math.cos(a2)).toFixed(2)},${(y + s * Math.sin(a2)).toFixed(2)}Z" fill="#000"/>`;
}
// dimension between (x1,y1)-(x2,y2) offset perpendicular by off (sheet mm), value in real mm
export function dimS(x1, y1, x2, y2, off, val, sz = 3) {
  const dx = x2 - x1,
    dy = y2 - y1,
    L = Math.hypot(dx, dy) || 1;
  const nx = -dy / L,
    ny = dx / L;
  const a = [x1 + nx * off, y1 + ny * off],
    b = [x2 + nx * off, y2 + ny * off];
  const ang = Math.atan2(dy, dx);
  let s = '';
  s +=
    svgL(x1, y1, a[0] + nx * 1.5 * Math.sign(off || 1), a[1] + ny * 1.5 * Math.sign(off || 1), 0.18) +
    svgL(x2, y2, b[0] + nx * 1.5 * Math.sign(off || 1), b[1] + ny * 1.5 * Math.sign(off || 1), 0.18) +
    svgL(a[0], a[1], b[0], b[1], 0.18);
  if (L > 7) {
    s += arrowHead(a[0], a[1], ang) + arrowHead(b[0], b[1], ang + Math.PI);
  }
  const mx = (a[0] + b[0]) / 2,
    my = (a[1] + b[1]) / 2;
  const deg = (ang * 180) / Math.PI;
  const rd = Math.abs(deg) > 90 ? deg + 180 : deg;
  s += `<text x="${mx.toFixed(2)}" y="${my.toFixed(2)}" font-size="${sz}" text-anchor="middle" ${FDF} transform="rotate(${rd.toFixed(1)} ${mx.toFixed(2)} ${my.toFixed(2)}) translate(0 -0.9)">${Math.round(val)}</text>`;
  return s;
}
function balloon(x, y, tx, ty, no) {
  return (
    svgL(x, y, tx, ty, 0.18) +
    `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="0.6" fill="#000"/><circle cx="${tx.toFixed(2)}" cy="${ty.toFixed(2)}" r="3.4" fill="#fff" stroke="#000" stroke-width="0.25"/>` +
    svgT(tx, ty + 1.25, no, 3.4, 'middle')
  );
}
function balloonCol(A, colX, y0, y1) {
  A.sort((a, b) => a.y - b.y);
  const n = A.length;
  const gap = Math.min(8, (y1 - y0) / Math.max(1, n));
  let prev = y0 - gap;
  let out = '';
  const ys = A.map(a => {
    const y = Math.max(prev + gap, Math.min(a.y, y1 - (n - 1) * 0));
    prev = y;
    return y;
  });
  const over = prev - y1;
  if (over > 0) for (let i = 0; i < n; i++) ys[i] -= (over * (i + 1)) / n;
  A.forEach((a, i) => {
    out += balloon(a.x, a.y, colX, ys[i], a.no);
  });
  return out;
}
/* frame and title block (simplified ГОСТ 2.104, form 1) */
export function fdFrame(M, title, sheetName, no, tot, scale) {
  const d = new Date().toLocaleDateString('ru-RU');
  let s = svgR(20, 5, 395, 287, 0.6);
  const X = 230,
    Y = 237;
  s += svgR(X, Y, 185, 55, 0.6);
  for (const y of [Y + 5, Y + 10, Y + 15, Y + 20, Y + 25, Y + 30, Y + 35, Y + 40, Y + 45, Y + 50])
    s += svgL(X, y, X + 65, y, 0.25);
  for (const x of [X + 7, X + 17, X + 40, X + 55, X + 65]) s += svgL(x, Y, x, Y + 55, x === X + 65 ? 0.6 : 0.25);
  s +=
    svgL(X + 65, Y + 15, X + 185, Y + 15, 0.6) +
    svgL(X + 65, Y + 40, X + 185, Y + 40, 0.6) +
    svgL(X + 135, Y + 15, X + 135, Y + 55, 0.6) +
    svgL(X + 135, Y + 20, X + 185, Y + 20, 0.25) +
    svgL(X + 135, Y + 25, X + 185, Y + 25, 0.25) +
    svgL(X + 152, Y + 15, X + 152, Y + 25, 0.25) +
    svgL(X + 169, Y + 15, X + 169, Y + 25, 0.25);
  s +=
    svgT(X + 1, Y + 29, 'Разраб.', 2.5) +
    svgT(X + 18, Y + 29, 'Контур', 2.5) +
    svgT(X + 56, Y + 29, d, 2.2) +
    svgT(X + 1, Y + 34, 'Пров.', 2.5) +
    svgT(X + 1, Y + 49, 'Утв.', 2.5);
  s +=
    svgT(X + 125, Y + 9, (M.own || M.e).name || 'Изделие №' + M.id, 4, 'middle') +
    svgT(
      X + 100,
      Y + 24,
      title.length > 64 ? title.slice(0, 63) + '…' : title,
      Math.min(3.2, 125 / Math.max(1, title.length)),
      'middle'
    ) +
    svgT(
      X + 100,
      Y + 31,
      sheetName.length > 64 ? sheetName.slice(0, 63) + '…' : sheetName,
      Math.min(3.2, 125 / Math.max(1, sheetName.length)),
      'middle'
    ) +
    svgT(X + 100, Y + 50, M.mat || 'ЛДСП 16 · кромка ПВХ', 2.6, 'middle');
  s +=
    svgT(X + 143, Y + 19, 'Лист', 2.4, 'middle') +
    svgT(X + 160, Y + 19, 'Листов', 2.4, 'middle') +
    svgT(X + 177, Y + 19, 'Масштаб', 2.4, 'middle') +
    svgT(X + 143, Y + 24, no, 3, 'middle') +
    svgT(X + 160, Y + 24, tot, 3, 'middle') +
    svgT(X + 177, Y + 24, scale, 3, 'middle') +
    svgT(X + 160, Y + 34, 'Контур · деталировка', 3, 'middle') +
    svgT(X + 160, Y + 48, 'A3', 3, 'middle');
  return s;
}
export function fdScale(k) {
  const L = [1, 2, 2.5, 4, 5, 10, 15, 20, 25, 40, 50];
  const inv = 1 / k;
  return '1:' + (L.find(v => v >= inv - 1e-6) || Math.round(inv));
}
export function niceK(k) {
  const L = [1, 2, 2.5, 4, 5, 10, 15, 20, 25, 40, 50];
  const inv = 1 / k;
  const v = L.find(v => v >= inv - 1e-6) || Math.ceil(inv);
  return 1 / v;
}
/* ---------- sheet: general view (cabinet) ---------- */
function fdGeneralCab(M) {
  const U = M.units[0],
    c = U.c,
    R = U.R;
  const W = +c.w,
    H = +c.h,
    D = +c.d + 18;
  const k = niceK(Math.min(150 / W, 190 / H, 90 / (W + D * 0.0 + 1)));
  const ox = 35,
    oy = 25 + 190;
  let s = '';
  // front view with fronts
  const X = x => ox + x * k,
    Y = z => oy - z * k;
  s += svgT(ox, 20, 'Вид спереди (с фасадами)', 3.5);
  for (const p of U.parts) {
    if (p.grp === 'Фасады') continue;
    const b = p.box;
    if (!b || p.mat === 'hdf') continue;
    s += svgR(X(b[0]), Y(b[5]), (b[3] - b[0]) * k, (b[5] - b[2]) * k, 0.35, '#fff');
  }
  for (const f of R.fronts) {
    if (f.kind === 'rod') continue;
    s += svgR(X(f.x0), Y(f.z1), (f.x1 - f.x0) * k, (f.z1 - f.z0) * k, 0.5, '#f3efe6');
    if (f.kind === 'door') {
      const hx = f.hinge === 'L' ? f.x0 : f.x1,
        ox_ = f.hinge === 'L' ? f.x1 : f.x0;
      s +=
        svgL(X(ox_), Y(f.z1), X(hx), Y((f.z0 + f.z1) / 2), 0.18, '#000', '2 1') +
        svgL(X(hx), Y((f.z0 + f.z1) / 2), X(ox_), Y(f.z0), 0.18, '#000', '2 1');
    }
  }
  s += dimS(X(0), Y(0), X(W), Y(0), 8, W) + dimS(X(0), Y(0), X(0), Y(H), -8, H);
  // internal view without fronts, with position balloons
  const ox2 = ox + W * k + 40;
  const X2 = x => ox2 + x * k;
  s += svgT(ox2, 20, 'Вид спереди без фасадов', 3.5);
  const seen = new Set();
  let bi = 0;
  const drawn = U.parts
    .filter(p => p.box && p.grp !== 'Фасады' && p.mat !== 'hdf')
    .sort((a, b) => a.box[4] - a.box[1] - (b.box[4] - b.box[1]));
  if (c.back !== 'none')
    s += svgR(X2(2), Y(H - 2), (W - 4) * k, (H - (+c.plinth || 0) - (c.legs ? 100 : 0) - 4) * k, 0.2, '#efe9dd');
  for (const p of drawn) {
    const b = p.box;
    s += svgR(X2(b[0]), Y(b[5]), (b[3] - b[0]) * k, (b[5] - b[2]) * k, 0.35, p.grp === 'Ящики' ? '#e8e3da' : '#fff');
  }
  for (const f of R.fronts) if (f.kind === 'rod') s += svgL(X2(f.x0 + 10), Y(f.z), X2(f.x1 - 10), Y(f.z), 0.9, '#555');
  const AN = [];
  for (const p of drawn.concat(U.parts.filter(p => p.box && p.mat === 'hdf'))) {
    if (seen.has(p.pos)) continue;
    seen.add(p.pos);
    const b = p.box;
    const vert = b[5] - b[2] > b[3] - b[0];
    const ax = vert ? (b[0] + b[3]) / 2 : b[0] + (b[3] - b[0]) * 0.78,
      az = vert ? b[2] + (b[5] - b[2]) * 0.62 : (b[2] + b[5]) / 2;
    AN.push({ x: X2(ax), y: Y(az), no: p.pos });
  }
  s += balloonCol(AN, ox2 + W * k + 10, Y(H) + 4, Y(0) - 2);
  bi = AN.length;
  // inner dimensions: sections and shelves
  const t = R.t;
  for (let i = 0; i < R.sec; i++) {
    const x0 = t + i * (R.sw + t);
    s += dimS(X2(x0), Y(0), X2(x0 + R.sw), Y(0), 6 + (i % 2) * 4, R.sw);
  }
  // side section
  const ox3 = ox,
    oy3 = oy + 0;
  const sx = ox2 + W * k + 28;
  const X3 = y => sx + y * k;
  s += svgT(sx, 20 + 0, 'Разрез (вид сбоку)', 3.5);
  if (sx + D * k < 410) {
    for (const p of U.parts) {
      const b = p.box;
      if (!b) continue;
      s += svgR(
        X3(b[1]),
        Y(b[5]),
        (b[4] - b[1]) * k,
        (b[5] - b[2]) * k,
        0.3,
        p.grp === 'Фасады' ? '#f3efe6' : p.mat === 'hdf' ? '#efe9dd' : '#fff'
      );
    }
    s += dimS(X3(0), Y(0), X3(D), Y(0), 8, D) + dimS(X3(D), Y(0), X3(D), Y(H), 8, H);
  }
  // table of main data
  let ty = Math.max(oy + 22, 0);
  const rows = [
    ['Габариты (Ш×В×Г)', `${W}×${H}×${D} мм`],
    ['Корпус', `ЛДСП ${c.t || 16} мм`],
    ['Задняя стенка', c.back === 'none' ? 'нет' : 'ХДФ 3 мм в паз/накладная'],
    ['Фасады', c.doors ? 'МДФ/ЛДСП 18 мм, кромка 2 мм' : '—'],
    ['Деталей', U.parts.reduce((a, p) => a + p.qty, 0) + ' шт']
  ];
  if (ty < 232) {
    rows.forEach(([a, b], i) => {
      s += svgT(ox, ty + i * 5, a + ': ', 3) + svgT(ox + 45, ty + i * 5, b, 3);
    });
  }
  return { body: s, scale: fdScale(k) };
}
/* ---------- sheet: general view (kitchen elevations) ---------- */
function fdGeneralKit(M) {
  const e = M.e,
    c = e.cfg,
    L = kitLayout(e);
  let s = '';
  const runs = L.runs;
  const H = Math.max(c.wallZ + c.wallH, S.ceil || 2700);
  const totalL = runs.reduce((a, r) => a + r.L, 0) + 300 * (runs.length - 1);
  const k = niceK(Math.min(370 / totalL, 180 / H));
  let ox = 30;
  const oy = 40 + H * k;
  const zt = c.legs + c.baseH;
  for (const r of runs) {
    const X = x => ox + x * k,
      Y = z => oy - z * k;
    s += svgT(ox, 30, `Развёртка стены ${r.i + 1} (вид на фасады)`, 3.5);
    s += svgL(X(0), Y(0), X(r.L), Y(0), 0.5) + svgL(X(0), Y(0), X(0), Y(H), 0.25, '#000', '3 1.5');
    for (const it of L.items.filter(i => i.r === r)) {
      const m = it.m;
      if (m.kind === 'gap' || m.kind === 'wgap') continue;
      const top =
          it.row === 'low' ? (it.tall ? c.wallZ + c.wallH : m.kind === 'b_fridgeF' ? 2000 : zt) : c.wallZ + c.wallH,
        bot = it.row === 'low' ? 0 : c.wallZ;
      s += svgR(X(it.s0), Y(top), (it.s1 - it.s0) * k, (top - bot) * k, 0.45, '#fff');
      for (const f of kitFrontsOf(e, it))
        s += svgR(
          X(it.s0 + f.x0),
          Y(f.z1),
          (f.x1 - f.x0) * k,
          (f.z1 - f.z0) * k,
          0.3,
          f.kind === 'oven' || f.kind === 'mw' ? '#555' : '#f3efe6'
        );
      const U = M.units.find(u => u.mod === m.id);
      if (U)
        s +=
          `<circle cx="${X((it.s0 + it.s1) / 2).toFixed(2)}" cy="${Y((top + bot) / 2).toFixed(2)}" r="3.6" fill="#fff" stroke="#000" stroke-width="0.25"/>` +
          svgT(X((it.s0 + it.s1) / 2), Y((top + bot) / 2) + 1.2, 'М' + U.no, 2.8, 'middle');
      s += dimS(
        X(it.s0),
        Y(it.row === 'low' ? 0 : top),
        X(it.s1),
        Y(it.row === 'low' ? 0 : top),
        it.row === 'low' ? 6 : -5,
        it.s1 - it.s0,
        2.6
      );
    }
    const lows = L.items.filter(
      i => i.r === r && i.row === 'low' && !i.tall && !['gap', 'b_fridgeF'].includes(i.m.kind)
    );
    for (const it of lows) s += svgR(X(it.s0), Y(zt + c.top), (it.s1 - it.s0) * k, c.top * k, 0.3, '#bbb');
    s += dimS(X(0), Y(0), X(r.L), Y(0), 13, r.L);
    ox += r.L * k + 300 * k;
  }
  {
    const X0 = 30;
    const Y = z => oy - z * k;
    s +=
      dimS(X0 - 2, Y(0), X0 - 2, Y(c.legs), -6, c.legs, 2.4) +
      dimS(X0 - 2, Y(c.legs), X0 - 2, Y(zt), -6, c.baseH, 2.4) +
      dimS(X0 - 2, Y(zt), X0 - 2, Y(zt + c.top), -6, c.top, 2.2) +
      dimS(X0 - 2, Y(c.wallZ), X0 - 2, Y(c.wallZ + c.wallH), -6, c.wallH, 2.4) +
      dimS(X0 - 12, Y(0), X0 - 12, Y(c.wallZ), -6, c.wallZ, 2.4);
  }
  let ty = oy + 26;
  const list = M.units.map(u => `М${u.no}: ${u.name.split(' · ')[1]}`);
  for (let i = 0; i < list.length && ty < 232; i += 3) {
    s += svgT(30, ty, list.slice(i, i + 3).join('   ·   '), 2.8);
    ty += 5;
  }
  return { body: s, scale: fdScale(k) };
}
/* ---------- sheet: part drawings (12 per sheet) ---------- */
function fdPartCell(p, x, y, w, h) {
  let s = svgR(x, y, w, h, 0.25, 'none', '#888');
  const ei = edgeInfo(p.edge, p.L, p.W);
  const k = Math.min((w - 24) / p.L, (h - 26) / p.W);
  const pw = p.L * k,
    ph = p.W * k;
  const px = x + (w - pw) / 2,
    py = y + 10 + (h - 26 - ph) / 2;
  s +=
    `<circle cx="${x + 5}" cy="${y + 5}" r="3.4" fill="#fff" stroke="#000" stroke-width="0.25"/>` +
    svgT(x + 5, y + 6.2, p.no, 3.2, 'middle') +
    svgT(x + 10, y + 6.2, p.name.length > 42 ? p.name.slice(0, 41) + '…' : p.name, 2.6);
  s += svgR(px, py, pw, ph, 0.45, p.mat === 'hdf' ? '#f1ece2' : p.mat === 'front' ? '#f6f1e6' : '#fff');
  // edge banding: thick coloured line along banded sides
  const EC = { 2: '#d0451b', '0,4': '#2a6fdb', 1: '#2a9d57' };
  const ec = EC[ei.t] || '#d0451b';
  const sd = {
    b: [px, py + ph, px + pw, py + ph],
    t: [px, py, px + pw, py],
    l: [px, py, px, py + ph],
    r: [px + pw, py, px + pw, py + ph]
  };
  for (const k_ of ei.sides) {
    const q = sd[k_];
    s += svgL(q[0], q[1], q[2], q[3], 1.1, ec);
  }
  // drilling from the part geometry
  s += drHolesSvg(
    (p.ex && p.ex.holes) || [],
    x_ => px + x_ * k,
    y_ => py + ph - y_ * k,
    k,
    p.L,
    p.W
  );
  s += dimS(px, py + ph, px + pw, py + ph, 5, p.L, 2.6) + dimS(px, py + ph, px, py, 5, p.W, 2.6);
  s += svgT(
    x + 3,
    y + h - 3,
    `${p.t} мм · ${FD_SHEET[p.mat] ? FD_SHEET[p.mat].n : p.mat} · кромка: ${ei.label} · ${p.qty} шт`,
    2.3
  );
  return s;
}
function fdDetails(M, page, per) {
  const P = M.P.slice(page * per, (page + 1) * per);
  let s = '';
  const cols = 4,
    cw = 96,
    chh = 68;
  P.forEach((p, i) => {
    const cx = 25 + (i % cols) * (cw + 1),
      cy = 8 + Math.floor(i / cols) * (chh + 1);
    s += fdPartCell(p, cx, cy, cw, chh);
  });
  s +=
    svgT(25, 234, 'Обозначение кромки:', 2.6) +
    svgL(58, 233, 66, 233, 1.1, '#d0451b') +
    svgT(67, 234, '2 мм', 2.6) +
    svgL(78, 233, 86, 233, 1.1, '#2a6fdb') +
    svgT(87, 234, '0,4 мм', 2.6) +
    drLegend(25, 228);
  return { body: s, scale: '—' };
}
/* ---------- drilling: holes on a part drawing ---------- */
/** SVG of the holes of a part: X(x), Y(y) map part mm to sheet mm, k — scale; numbers — label each hole (the labels are spread so that none lies on another label or on a hole; a far one gets a leader line). */
function drHolesSvg(holes, X, Y, k, L, W, numbers) {
  let s = '';
  const boxes = [];
  const rOf = h => Math.max(0.35, (h.d / 2) * k);
  // the holes themselves are obstacles for the labels
  for (const h of holes) {
    const r = Math.max(rOf(h), h.f === 'E' ? Math.max(1.2, h.dep * k) : 0) + 0.15;
    boxes.push([X(h.x) - r, Y(h.y) - r, X(h.x) + r, Y(h.y) + r]);
  }
  const hit = b => boxes.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);
  const FS = 1.7;
  holes.forEach((h, i) => {
    const col = (DR_K[h.k] || ['', '#000'])[1];
    const r = rOf(h);
    if (h.f === 'E') {
      // edge hole: a short line from the edge inwards, as deep as the hole
      const dl = Math.max(1.2, h.dep * k);
      let x1 = X(h.x),
        y1 = Y(h.y),
        x2 = x1,
        y2 = y1;
      if (h.e === 'x0') x2 += dl;
      else if (h.e === 'x1') x2 -= dl;
      else if (h.e === 'y0') y2 -= dl;
      else y2 += dl;
      s +=
        svgL(x1, y1, x2, y2, Math.max(0.3, h.d * k), col) +
        `<circle cx="${x1.toFixed(2)}" cy="${y1.toFixed(2)}" r="0.45" fill="${col}"/>`;
    } else {
      const dash = h.f === 'B' ? ' stroke-dasharray="0.8 0.5"' : '';
      s += `<circle cx="${X(h.x).toFixed(2)}" cy="${Y(h.y).toFixed(2)}" r="${r.toFixed(2)}" fill="${h.thr ? col : 'none'}" fill-opacity="${h.thr ? 0.18 : 1}" stroke="${col}" stroke-width="0.2"${dash}/>`;
      if (r > 1.2) s += `<circle cx="${X(h.x).toFixed(2)}" cy="${Y(h.y).toFixed(2)}" r="0.25" fill="${col}"/>`;
    }
    if (!numbers) return;
    const cx = X(h.x),
      cy = Y(h.y),
      tw = String(i + 1).length * 0.95 + 0.3,
      th = FS * 0.85,
      r0 = Math.max(r, 0.6) + 0.3;
    let pick = null;
    // rings of growing distance, eight directions each: the first free place wins, the last (far) one is joined by a leader line
    for (const d of [r0, r0 + 1.4, r0 + 3, r0 + 5.5, r0 + 8.5]) {
      for (let a = -45; a < 315 && !pick; a += 45) {
        const c = Math.cos((a * Math.PI) / 180),
          sn = -Math.sin((a * Math.PI) / 180);
        const ax = cx + c * d,
          ay = cy + sn * d;
        const x0 = c > 0.3 ? ax : c < -0.3 ? ax - tw : ax - tw / 2,
          y0 = sn > 0.3 ? ay : sn < -0.3 ? ay - th : ay - th / 2;
        const bx = [x0, y0, x0 + tw, y0 + th];
        if (!hit(bx)) pick = { bx, far: d > r0 + 1.5, ax, ay };
      }
      if (pick) break;
    }
    if (!pick) pick = { bx: [cx + r0, cy - r0 - th, cx + r0 + tw, cy - r0], far: false };
    boxes.push(pick.bx);
    if (pick.far) s += svgL(cx, cy, pick.ax, pick.ay, 0.1, col);
    s += svgT(pick.bx[0], pick.bx[3] - 0.2, i + 1, FS, 'start', `fill="${col}"`);
  });
  return s;
}
function drLegend(x, y) {
  const x0 = x;
  let s = '';
  for (const k of ['conf', 'cam', 'dowel', 'pin', 'cup', 'plate', 'run', 'hdl']) {
    const [n, col] = DR_K[k];
    s +=
      `<circle cx="${x + 1}" cy="${y - 1}" r="1" fill="none" stroke="${col}" stroke-width="0.3"/>` +
      svgT(x + 3, y, n, 2.2);
    x += 7 + n.length * 1.32;
    if (x > 395) {
      x = x0;
      y += 4;
    }
  }
  return s;
}
/** Sheet: drilling map of one part — the part to scale with all holes numbered, ordinate sizes and the hole table. */
function fdDrill(M, p) {
  const H = (p.ex && p.ex.holes) || [];
  let s = '';
  const k = Math.min(230 / p.L, 165 / p.W, 0.6);
  const pw = p.L * k,
    ph = p.W * k;
  const ox = 32 + (230 - pw) / 2,
    oy = 30 + (165 - ph) / 2;
  const X = x => ox + x * k,
    Y = y => oy + ph - y * k;
  s +=
    svgT(25, 14, `Поз. ${p.no} · ${p.name}`, 4.2) +
    svgT(25, 20, `${p.L} × ${p.W} × ${p.t} мм · ${p.qty} шт · кромка: ${edgeInfo(p.edge, p.L, p.W).label}`, 3);
  s += svgR(ox, oy, pw, ph, 0.45, '#fff');
  s += svgT(ox, oy - 5, 'Вид на пласть А (внутренняя). Пунктир — пласть Б, линии от кромки — торцевые отверстия', 2.3);
  s += drHolesSvg(H, X, Y, k, p.L, p.W, true);
  // ordinate sizes from the bottom-left corner
  const xs = [...new Set(H.map(h => Math.round(h.x)))].sort((a, b) => a - b);
  const ys = [...new Set(H.map(h => Math.round(h.y)))].sort((a, b) => a - b);
  const yb = oy + ph + 6;
  s += svgL(ox, yb, ox + pw, yb, 0.2);
  let lastX = -99;
  for (const v of xs) {
    const sx = X(v);
    s += svgL(sx, oy + ph, sx, yb + 1, 0.12, '#666');
    if (sx - lastX > 2.6) {
      s += `<text x="${(sx + 0.8).toFixed(2)}" y="${(yb + 2).toFixed(2)}" font-size="2" font-family="Arial, sans-serif" transform="rotate(90 ${(sx + 0.8).toFixed(2)} ${(yb + 2).toFixed(2)})">${v}</text>`;
      lastX = sx;
    }
  }
  const xl = ox - 6;
  s += svgL(xl, oy, xl, oy + ph, 0.2);
  let lastY = 1e9;
  for (const v of ys) {
    const sy = Y(v);
    s += svgL(ox, sy, xl - 1, sy, 0.12, '#666');
    if (lastY - sy > 2.6) {
      s += svgT(xl - 1.5, sy + 0.7, v, 2, 'end');
      lastY = sy;
    }
  }
  s += dimS(ox, oy + ph + 16, ox + pw, oy + ph + 16, 0, p.L, 2.8) + dimS(ox - 18, oy + ph, ox - 18, oy, 0, p.W, 2.8);
  s += svgT(ox - 3, oy + ph + 3, '0', 2.2, 'end');
  // the hole table
  const tx = 282,
    cols = [
      ['№', 7],
      ['Пл.', 9],
      ['X', 14],
      ['Y', 14],
      ['Ø', 8],
      ['Гл.', 11],
      ['Назначение', 66]
    ];
  let cx = tx;
  s += svgR(tx, 10, 129, 5, 0.3, '#f1ece2');
  for (const [n, w] of cols) {
    s += svgT(cx + 1, 13.6, n, 2.4);
    cx += w;
  }
  const rows = H.slice(0, 58);
  rows.forEach((h, i) => {
    const y = 15 + i * 3.7;
    cx = tx;
    const v = [
      i + 1,
      h.f === 'E' ? 'Т' + (h.e || '') : h.f,
      String(h.x).replace('.', ','),
      String(h.y).replace('.', ','),
      h.d,
      h.thr ? 'скв.' : String(h.dep).replace('.', ','),
      (DR_K[h.k] || [h.k])[0].split(':')[0]
    ];
    cols.forEach(([, w], j) => {
      s += svgT(cx + 1, y + 2.8, v[j], 2.2);
      cx += w;
    });
    s += svgL(tx, y + 3.7, tx + 129, y + 3.7, 0.1, '#bbb');
  });
  if (H.length > rows.length)
    s += svgT(tx, 15 + rows.length * 3.7 + 4, `… ещё ${H.length - rows.length} отв. — в файле CSV`, 2.4);
  s += drLegend(25, 230);
  s += svgT(
    25,
    224,
    'X — вдоль длины L, Y — вдоль ширины W от нижнего левого угла пласти А. Т x0/x1/y0/y1 — торец (кромка) детали.',
    2.3
  );
  return { body: s, scale: '1:' + Math.round(1 / k) };
}
/* ---------- sheet: cutting maps ---------- */
function fdCut(M, mat, from) {
  const C = M.cut[mat];
  const sh = C.sheets.slice(from, from + 2);
  let s = '';
  const k = Math.min(186 / C.SW, 200 / C.SH);
  sh.forEach((S_, i) => {
    const ox = 26 + i * 196,
      oy = 20;
    const X = x => ox + x * k,
      Y = y => oy + y * k;
    s +=
      svgT(
        ox,
        oy - 6,
        `${FD_SHEET[mat].n}: лист ${from + i + 1} из ${C.sheets.length} · ${C.SW}×${C.SH}`,
        3.2,
        'start',
        'font-weight="600"'
      ) +
      svgT(
        ox,
        oy - 2,
        `использование ${(S_.util * 100).toFixed(0)}% · пропил ${FD_KERF} мм · обзол ${FD_TRIM} мм`,
        2.6
      );
    s += `<defs><pattern id="hw${mat}${from + i}" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="3" stroke="#bbb" stroke-width="0.3"/></pattern></defs>`;
    s += svgR(X(0), Y(0), C.SW * k, C.SH * k, 0.5, `url(#hw${mat}${from + i})`);
    for (const p of S_.placed) {
      const x = X(FD_TRIM + p.x),
        y = Y(FD_TRIM + p.y),
        w = p.rw * k,
        h = p.rh * k;
      s += svgR(x, y, w, h, 0.3, mat === 'front' ? '#f6f1e6' : '#fff');
      if (h >= 7 && w >= 8) {
        s += svgT(
          x + w / 2,
          y + h / 2 + 0.6,
          `${p.pos}`,
          Math.min(3.4, h * 0.4, w * 0.4),
          'middle',
          'font-weight="600"'
        );
        if (w > 16 && h > 10)
          s += svgT(x + w / 2, y + h / 2 + 4, `${Math.round(p.w)}×${Math.round(p.h)}${p.rot ? ' ↻' : ''}`, 2, 'middle');
      } else if (w >= h && w > 12)
        s += svgT(
          x + 1,
          y + h / 2 + Math.min(1.8, h * 0.8) / 2.6,
          `${p.pos} · ${Math.round(p.w)}×${Math.round(p.h)}`,
          Math.min(1.9, h * 0.85),
          'start'
        );
      else if (h > 12)
        s += `<text x="${(x + w / 2 + 0.7).toFixed(2)}" y="${(y + h / 2).toFixed(2)}" font-size="${Math.min(1.9, w * 0.85).toFixed(2)}" text-anchor="middle" ${FDF} transform="rotate(-90 ${(x + w / 2 + 0.7).toFixed(2)} ${(y + h / 2).toFixed(2)})">${esc(p.pos)} · ${Math.round(p.w)}×${Math.round(p.h)}</text>`;
    }
    // cut list under the sheet
    const cnt = new Map();
    for (const p of S_.placed) {
      const kk = p.pos + '|' + Math.round(p.w) + '×' + Math.round(p.h);
      cnt.set(kk, (cnt.get(kk) || 0) + 1);
    }
    let yy = oy + C.SH * k + 6;
    let line = '';
    for (const [kk, n] of cnt) {
      const [pp, dd] = kk.split('|');
      const t = `поз.${pp} ${dd}×${n}`;
      if ((line + '   ' + t).length > 78) {
        if (yy < 232) s += svgT(ox, yy, line, 2.4);
        yy += 3.6;
        line = t;
      } else line = line ? line + '   ' + t : t;
    }
    if (line && yy < 232) s += svgT(ox, yy, line, 2.4);
  });
  if (C.over.length)
    s += svgT(
      26,
      234,
      `Не помещаются на лист (нужна стыковка/другой формат): поз. ${[...new Set(C.over.map(p => p.pos))].join(', ')}`,
      2.8,
      'start',
      'fill="#c0392b"'
    );
  return { body: s, scale: fdScale(k) };
}
/* ---------- sheet: hardware calculation — what was counted and by which rule ---------- */
function fdHwCalc(M) {
  let s = '';
  const N = M.drill || {};
  let y = 14;
  const head = t => {
    s += svgT(25, y, t, 3.6, 'start', 'font-weight="600"');
    y += 5;
  };
  const table = (cols, rows, maxRows) => {
    let x = 25;
    const W_ = cols.reduce((a, c) => a + c[1], 0);
    s += svgR(25, y - 3.6, W_, 5, 0.25, '#f1ece2');
    for (const [n, w] of cols) {
      s += svgT(x + 1, y, n, 2.4, 'start', 'font-weight="600"');
      x += w;
    }
    y += 4.4;
    for (const r of rows.slice(0, maxRows)) {
      x = 25;
      cols.forEach(([, w], j) => {
        const v = String(r[j] ?? '');
        s += svgT(x + 1, y, v.length > w / 1.25 ? v.slice(0, Math.floor(w / 1.25) - 1) + '…' : v, 2.3);
        x += w;
      });
      s += svgL(25, y + 1.2, 25 + W_, y + 1.2, 0.1, '#bbb');
      y += 3.9;
    }
    if (rows.length > maxRows) {
      s += svgT(25, y, `… ещё ${rows.length - maxRows} строк`, 2.3);
      y += 3.9;
    }
    y += 4;
  };
  // 1. fronts and hinges
  const doors = M.P.filter(p => /Фасад распашной|антресоли распашной/.test(p.name));
  if (doors.length) {
    head('1. Петли: количество по высоте и по массе фасада');
    table(
      [
        ['Поз.', 10],
        ['Фасад', 60],
        ['Размер, мм', 24],
        ['Масса, кг', 18],
        ['По высоте', 18],
        ['По массе', 18],
        ['Петель', 14],
        ['Шт.', 10],
        ['Всего', 14]
      ],
      doors.map(p => {
        const kgm2 = (p.ex && p.ex.kgm2) || (p.mat === 'ldsp' ? 11.5 : 13);
        const kg = ((p.L * p.W) / 1e6) * kgm2;
        const byH = hingeCount(p.L),
          byM = kg > 6 ? 2 + Math.ceil((kg - 6) / 4) : 2;
        const n = hingesFor(p.L, p.W, kgm2);
        return [p.no, p.name, `${p.L}×${p.W}`, kg.toFixed(1).replace('.', ','), byH, byM, n, p.qty, n * p.qty];
      }),
      14
    );
    s += svgT(
      25,
      y - 3,
      'По высоте: до 900 мм — 2, до 1600 — 3, до 2000 — 4, до 2400 — 5. По массе: до 6 кг — 2, далее +1 на каждые 4 кг. Берётся большее.',
      2.3
    );
    y += 3;
  }
  // 2. carcass joints
  head('2. Соединения корпуса');
  const jr = [];
  if (M.join === 'minifix') {
    jr.push(['Эксцентрик Minifix 15 + шток', N.cam || 0, 'по 50 мм от краёв стыка и не реже чем через 250 мм']);
    jr.push(['Шкант 8×30', N.dowel || 0, '32 мм от эксцентрика к середине стыка; на коротком стыке — по обе стороны']);
  } else
    jr.push([
      'Конфирмат 7×50',
      N.conf || 0,
      'по 50 мм от краёв стыка и не реже чем через 250 мм; стык короче 100 мм — один'
    ]);
  jr.push(['Стыков (торец на пласть)', N.joints || 0, 'найдены по касанию деталей в модели']);
  jr.push([
    'Полкодержатель Ø5',
    N.pin || 0,
    'под каждой переставной полкой по 2 с каждой стороны (37 мм от краёв, шаг 32)'
  ]);
  jr.push(['Монтажная планка петли', N.plates || 0, 'на стойке у петли, отверстия 37 мм от переднего края, ±16 мм']);
  if (N.halfOverlay)
    jr.push(['Стойки с двумя дверями', N.halfOverlay, 'петли полунакладные (две двери на одной стойке)']);
  jr.push(['Отверстия под направляющие', N.run || 0, '37 / 261 / 485 мм от переднего края, над низом фасада ящика']);
  jr.push(['Винты ручек', N.hdlScrews || 0, 'Ø5 насквозь; дверь — 40 мм от края без петель, ящик — по центру']);
  table(
    [
      ['Что', 60],
      ['Кол-во', 16],
      ['Правило', 150]
    ],
    jr,
    10
  );
  // 3. all hardware
  head('3. Фурнитура изделия');
  table(
    [
      ['Наименование', 170],
      ['Кол-во', 18],
      ['Ед.', 12]
    ],
    M.hw.map(([n, q, u]) => [n, String(q).replace('.', ','), u]),
    Math.max(6, Math.floor((228 - y) / 3.9) - 2)
  );
  return { body: s, scale: '—' };
}
/* ---------- sheet: specification ---------- */
function fdSpec(M, page) {
  const per = 34;
  const P = M.P.slice(page * per, (page + 1) * per);
  let s = '';
  const x0 = 25;
  let y = 12;
  const cols = [
    [0, 12, 'Поз.'],
    [12, 104, 'Наименование'],
    [116, 22, 'Длина'],
    [138, 22, 'Ширина'],
    [160, 10, 'т'],
    [170, 44, 'Материал'],
    [214, 60, 'Кромка'],
    [274, 12, 'Кол.'],
    [286, 30, 'Узлы']
  ];
  s += svgR(x0, y, 316, 7, 0.5, '#f1efe9');
  for (const [cx, w, t] of cols) {
    s += svgT(x0 + cx + w / 2, y + 5, t, 2.8, 'middle', 'font-weight="600"');
    s += svgL(x0 + cx, y, x0 + cx, y + 7 + P.length * 6, 0.25);
  }
  s += svgL(x0 + 316, y, x0 + 316, y + 7 + P.length * 6, 0.5);
  y += 7;
  for (const p of P) {
    s += svgR(x0, y, 316, 6, 0.2);
    const cells = [
      p.no,
      p.name,
      p.L,
      p.W,
      p.t,
      FD_SHEET[p.mat] ? FD_SHEET[p.mat].n : p.mat,
      edgeInfo(p.edge, p.L, p.W).label,
      p.qty,
      M.kind === 'kitchen' || M.kind === 'casework'
        ? [...p.units]
            .map(n => (typeof n === 'number' ? (M.kind === 'kitchen' ? 'М' : 'С') + n : n))
            .join(',')
            .slice(0, 18)
        : '—'
    ];
    cols.forEach(([cx, w], i) => {
      const v = String(cells[i]);
      const fit = Math.max(4, Math.floor(w / 1.45));
      s += svgT(
        x0 + cx + (i === 1 || i === 5 || i === 6 ? 1.2 : w / 2),
        y + 4.3,
        v.length > fit ? v.slice(0, fit - 1) + '…' : v,
        2.5,
        i === 1 || i === 5 || i === 6 ? 'start' : 'middle'
      );
    });
    y += 6;
  }
  const last = (page + 1) * per >= M.P.length;
  if (last) {
    y += 6;
    s += svgT(x0, y, 'Материалы', 3.4, 'start', 'font-weight="600"');
    y += 5;
    for (const [m, a] of Object.entries(M.area)) {
      const C = M.cut[m];
      s += svgT(
        x0,
        y,
        FD_SHEET[m]
          ? `${FD_SHEET[m].n}: деталей ${a.toFixed(2).replace('.', ',')} м² · листов ${C ? C.sheets.length : 0} × ${FD_SHEET[m].W}×${FD_SHEET[m].H} (средн. использование ${C && C.sheets.length ? ((C.sheets.reduce((q, s_) => q + s_.util, 0) / C.sheets.length) * 100).toFixed(0) : 0}%)`
          : `${m}: ${a.toFixed(2).replace('.', ',')} м² — заказ по размерам`,
        2.8
      );
      y += 4.5;
    }
    for (const [t, l] of Object.entries(M.edges)) {
      s += svgT(x0, y, `Кромка ПВХ ${t} мм: ${(l * 1.1).toFixed(1).replace('.', ',')} м (с запасом 10%)`, 2.8);
      y += 4.5;
    }
    if (y < 226 && M.hw.length) {
      y += 3;
      s += svgT(x0 + 170, 12 + 7 + P.length * 6 + 11, 'Фурнитура', 3.4, 'start', 'font-weight="600"');
      let yy = 12 + 7 + P.length * 6 + 16;
      for (const [n, q, u] of M.hw) {
        if (yy > 232) break;
        s += svgT(
          x0 + 170,
          yy,
          `${n.length > 70 ? n.slice(0, 69) + '…' : n} — ${String(q).replace('.', ',')} ${u || 'шт'}`,
          2.5
        );
        yy += 3.8;
      }
    }
  }
  return { body: s, scale: '—' };
}
/* ---------- the set ---------- */
export function furnSheets(M, sel) {
  const out = [];
  // an island or a bar counter without cabinets has no parts to cut: one sheet with the plan of the top, the panels and the supports
  if (M.plan) return planSheets(M);
  out.push({
    n: 'Общий вид',
    f: () => (M.kind === 'cab' ? fdGeneralCab(M) : M.kind === 'casework' ? cwGeneral(M) : fdGeneralKit(M))
  });
  if (M.kind === 'casework') out.push({ n: 'Наполнение и зазоры', f: () => cwGeneralInside(M) });
  const per = 12;
  for (let i = 0; i * per < M.P.length; i++)
    out.push({ n: `Деталировка${M.P.length > per ? ' ' + (i + 1) : ''}`, f: () => fdDetails(M, i, per) });
  for (const p of M.P)
    if (p.ex && p.ex.holes && p.ex.holes.length)
      out.push({
        n: `Присадка поз. ${p.no} — ${p.name.length > 26 ? p.name.slice(0, 25) + '…' : p.name}`,
        f: () => fdDrill(M, p)
      });
  for (const mat of Object.keys(M.cut)) {
    const C = M.cut[mat];
    for (let i = 0; i < C.sheets.length; i += 2)
      out.push({
        n: `Раскрой ${FD_SHEET[mat].n}${C.sheets.length > 2 ? ' ' + (i / 2 + 1) : ''}`,
        f: () => fdCut(M, mat, i)
      });
  }
  out.push(...asmSheets(M, sel));
  out.push({ n: 'Расчёт фурнитуры', f: () => fdHwCalc(M) });
  for (let i = 0; i * 34 < M.P.length; i++)
    out.push({ n: `Спецификация${M.P.length > 34 ? ' ' + (i + 1) : ''}`, f: () => fdSpec(M, i) });
  return out.map((sh, i, arr) => ({
    n: sh.n,
    svg: () => {
      const r = sh.f();
      return `<svg xmlns="http://www.w3.org/2000/svg" width="420mm" height="297mm" viewBox="0 0 420 297"><rect width="420" height="297" fill="#fff"/>${r.body}${fdFrame(M, M.title, sh.n, i + 1, arr.length, r.scale)}</svg>`;
    }
  }));
}
/** The sheets of an item that is only a top on supports (no cabinets): the plan sheet, framed like the others. */
function planSheets(M) {
  return [
    {
      n: 'Общий вид: столешница и опоры',
      svg: () => {
        const r = fdGeneralPlan(M);
        return `<svg xmlns="http://www.w3.org/2000/svg" width="420mm" height="297mm" viewBox="0 0 420 297"><rect width="420" height="297" fill="#fff"/>${r.body}${fdFrame(M, M.title, 'Общий вид: столешница и опоры', 1, 1, r.scale)}</svg>`;
      }
    }
  ];
}
var FDD = { kind: null, id: null, i: 0, win: null };
export function openFurnDraw(kind, id) {
  FDD.kind = kind;
  FDD.id = id;
  FDD.i = 0;
  let d = $('#fddlg');
  if (!d || !FDD.win) {
    FDD.win = openWindow({
      id: 'fddlg',
      title: 'Чертежи: деталировка, раскрой, сборка',
      size: 'xl',
      over: true,
      cls: 'fdwin',
      closeId: 'fdClose',
      // the three main buttons stay in the header, the rest in «⋮»
      actions: [
        { n: 'Печать / PDF', id: 'fdPrint', pri: true, a: () => fdPrint() },
        { n: 'Скачать комплект (HTML → PDF)', id: 'fdAll', a: () => fdSave('html') },
        { n: 'Скачать лист SVG', id: 'fdSvg', a: () => fdSave('svg') },
        {
          n: 'Присадка CSV',
          id: 'fdCsv',
          title: 'Отверстия всех деталей одной таблицей: деталь, пласть, X, Y, Ø, глубина',
          a: () => fdSave('csv')
        },
        {
          n: 'DWG / DXF…',
          id: 'fdCad',
          title: 'Чертежи изделия в DWG или DXF: все листы рядом, слои по видам отверстий',
          a: () => fdCadMenu()
        }
      ],
      left: '<div id="fdList" class="fd-list"></div>',
      body: `<div class="fd-bar"><label class="fd-join">Крепёж корпуса<select id="fdJoin">${Object.entries(DR_JOIN)
        .map(([k, n]) => `<option value="${k}">${esc(n)}</option>`)
        .join('')}</select></label></div><div id="fdView" class="fd-view"></div>`
    });
    d = FDD.win.el;
    d.querySelector('#fdJoin').onchange = ev => {
      const e = byId(FDD.id);
      if (!e) return;
      pushUndo();
      if (FDD.kind === 'cab') e.cfg.join = ev.target.value;
      else e.cfg = { ...e.cfg, join: ev.target.value };
      changed();
      renderFurnDraw();
    };
  }
  d.hidden = false;
  renderFurnDraw();
}
/* the door panel (building) opens the drawings through the hook, not through an import of furniture */
uiHooks.openFurnDraw = openFurnDraw;
function fdCur() {
  if (FDD.kind === 'door') {
    const e = byId(FDD.id);
    const D = e && doorDrawModel(e);
    return D ? { M: D, SH: doorSheets(D) } : null;
  }
  const M = furnModel(FDD.kind, FDD.id);
  if (!M) return null;
  return { M, SH: furnSheets(M, KD.sel) };
}
function renderFurnDraw() {
  const X = fdCur();
  if (!X) return;
  const { M, SH } = X;
  FDD.i = Math.min(FDD.i, SH.length - 1);
  const door = FDD.kind === 'door';
  for (const id of ['#fdCsv', '#fdCad']) $(id).hidden = door;
  const wm = $('#fddlg .win-more');
  if (wm) wm.hidden = door;
  $('#fdJoin').closest('.fd-bar').hidden = door;
  if (FDD.win)
    FDD.win.setTitle(
      door ? 'Чертежи двери: полотно, коробка, фрезеровки, сборка' : 'Чертежи: деталировка, раскрой, сборка',
      M.title
    );
  if (door) {
    $('#fdList').innerHTML =
      SH.map(
        (s, i) =>
          `<button class="btn bld-item ${i === FDD.i ? 'pri' : ''}" data-fdi="${i}">${i + 1}. ${esc(s.n)}</button>`
      ).join('') +
      `<div class="hint bld-sech">Деталей: ${M.parts.reduce((a, p) => a + p.qty, 0)} · фрезеровок: ${M.mills.length}<br>${M.seal.len ? `Уплотнитель: ${M.seal.buy.toFixed(1).replace('.', ',')} м` : 'Без уплотнителя'}</div><p class="hint">Размеры фрезеровок — типовые для выбранной фурнитуры; сверьте с паспортом конкретной модели перед фрезеровкой.</p>`;
    $('#fdList')
      .querySelectorAll('[data-fdi]')
      .forEach(b => (b.onclick = () => ((FDD.i = +b.dataset.fdi), renderFurnDraw())));
    $('#fdView').innerHTML =
      `<div class="fd-sheet">${SH[FDD.i].svg().replace('width="420mm" height="297mm"', 'width="100%" height="100%"')}</div>`;
    return;
  }
  $('#fdList').innerHTML =
    SH.map(
      (s, i) =>
        `<button class="btn bld-item ${i === FDD.i ? 'pri' : ''}" data-fdi="${i}">${i + 1}. ${esc(s.n)}</button>`
    ).join('') +
    `<div class="hint bld-sech">Поз.: ${M.P.length} · деталей ${M.P.reduce((a, p) => a + p.qty, 0)}<br>${Object.entries(
      M.cut
    )
      .map(([m, C]) => `${FD_SHEET[m].n}: ${C.sheets.length} л.`)
      .join('<br>')}<br>${Object.entries(M.edges)
      .map(([t, l]) => `Кромка ${t} мм: ${l.toFixed(1)} м`)
      .join(
        '<br>'
      )}</div><p class="hint">Размеры деталей ориентировочные: проверьте формулы ящиков по каталогу Blum и толщину кромки перед заказом распила.</p>`;
  $('#fdList')
    .querySelectorAll('[data-fdi]')
    .forEach(
      b =>
        (b.onclick = () => {
          FDD.i = +b.dataset.fdi;
          renderFurnDraw();
        })
    );
  const js = $('#fdJoin');
  if (js) js.value = M.join;
  $('#fdView').innerHTML =
    `<div class="fd-sheet">${SH[FDD.i].svg().replace('width="420mm" height="297mm"', 'width="100%" height="100%"')}</div>`;
}
/** Extensions the claude.ai downloads capability accepts; anything else (DWG, DXF, IFC) is handed over in a ZIP. */
const DL_OK = /\.(gif|png|jpe?g|webp|mp4|webm|mov|txt|json|md|docx|pptx|epub|csv|ttf|html|svg|pdf|xlsx|zip)$/i;
export async function fdBlobSave(name, blob) {
  if (typeof filesState.downloads !== 'undefined' && filesState.downloads) {
    let fname = name,
      data = blob;
    const zipped = !DL_OK.test(name);
    if (zipped) {
      data = zipStore([[name, new Uint8Array(await blob.arrayBuffer())]]);
      fname = name.replace(/\.[^.]+$/, '') + '.zip';
    }
    try {
      await filesState.downloads.save({ filename: fname, data });
      log(
        zipped
          ? `Файл ${name} сохранён в архиве ${fname} — в окне Claude файлы ${name.split('.').pop().toUpperCase()} отдаются только архивом, распакуйте его`
          : 'Файл передан на сохранение: ' + fname
      );
      return;
    } catch (e) {
      if (e && e.code === 'declined') {
        log('Сохранение отменено');
        return;
      }
      if (e && e.code === 'rate_limited') {
        log('Окно сохранения уже открыто — ответьте на него и повторите', true);
        return;
      }
      log(`Не удалось сохранить ${fname}${e && e.code ? ` (${e.code})` : ''}, пробую обычную загрузку браузера`, true);
    }
  }
  try {
    const u = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = u;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 4000);
    log('Сохранено: ' + name);
  } catch (e) {
    log('Сохранение файлов недоступно в этом окне', true);
  }
}
function fdHTML() {
  const X = fdCur();
  if (!X) return '';
  return `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>${esc(X.M.title)} — чертежи</title><style>@page{size:A3 landscape;margin:0}body{margin:0;background:#888}svg{display:block;background:#fff;margin:0 auto 8mm;page-break-after:always;width:420mm;height:297mm}@media print{body{background:#fff}svg{margin:0}}</style></head><body>${X.SH.map(s => s.svg()).join('\n')}</body></html>`;
}
function fdSave(fmt) {
  const X = fdCur();
  if (!X) return;
  const base = (X.M.title || 'мебель')
    .replace(/[\\/:*?"<>|×]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (fmt === 'csv') {
    fdBlobSave(`${base} — присадка.csv`, new Blob(['\ufeff' + drCSV(X.M)], { type: 'text/csv' }));
    return;
  }
  if (fmt === 'svg') {
    const sh = X.SH[FDD.i];
    fdBlobSave(`${base} — ${FDD.i + 1} ${sh.n}.svg`, new Blob([sh.svg()], { type: 'image/svg+xml' }));
  } else fdBlobSave(`${base} — чертежи.html`, new Blob([fdHTML()], { type: 'text/html' }));
}
/** Small menu of the CAD exports of the furniture item. */
function fdCadMenu() {
  const X = fdCur();
  if (!X) return;
  const base = (X.M.title || 'мебель')
    .replace(/[\\/:*?"<>|×]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const win = openWindow({
    id: 'fdCadMenu',
    title: 'Мебель в DWG / DXF',
    size: 's',
    over: true,
    closeId: 'fdcX',
    body: `<div class="win-form">
  <label class="radio"><input type="radio" name="fdcw" value="real" checked> Чертежи в натуральную величину 1:1 — модули, детали с кромкой и отверстиями, раскрой листов (для работы в CAD)</label>
  <label class="radio"><input type="radio" name="fdcw" value="all"> Листы А3 как на бумаге (все, в масштабе листа)</label>
  <label class="radio"><input type="radio" name="fdcw" value="one"> Только текущий лист А3</label>
  <label class="radio"><input type="radio" name="fdcw" value="cnc"> Присадка для ЧПУ: все детали одной раскладкой</label>
  <label class="radio"><input type="radio" name="fdcw" value="cncz"> Присадка для ЧПУ: по файлу на деталь (ZIP)</label>
  <label>Формат<select id="fdcFmt"><option value="dwg">DWG (AutoCAD 2000)</option><option value="dxf">DXF (AutoCAD 2000)</option></select></label>
  <p class="hint">1:1 — всё в миллиметрах модели: лист раскроя 2800×2070 в AutoCAD и есть 2800×2070. ЧПУ: контур детали на слое CONTOUR, отверстия пласти А — окружности на слоях DRILL_A_D⌀_Z⌀глубины (сквозные — …_THRU), пласть Б — справа, зеркально, отверстия в торцах — линии на слоях DRILL_E_…, глубиной как отверстие. Начало координат — левый нижний угол пласти А, как в таблице присадки.</p></div>`,
    footer: [{ n: 'Сохранить', id: 'fdcGo', pri: true }]
  });
  const m = win.el;
  m.querySelector('#fdcGo').onclick = () => {
    const w = m.querySelector('input[name=fdcw]:checked').value,
      fmt = m.querySelector('#fdcFmt').value;
    win.close();
    try {
      if (w === 'cnc' || w === 'cncz') saveCnc(X.M, fmt, w === 'cncz');
      else if (w === 'real') saveCad(furnCad11(FDD.kind, FDD.id), `${base} — 1-1`, fmt);
      else if (w === 'one') saveCad(furnCad(FDD.kind, FDD.id, FDD.i), `${base} — ${FDD.i + 1} ${X.SH[FDD.i].n}`, fmt);
      else saveCad(furnCad(FDD.kind, FDD.id), `${base} — чертежи`, fmt);
    } catch (err) {
      console.error(err);
      log('Экспорт не удался: ' + (err.message || err), true);
    }
  };
}
function fdPrint() {
  const html = fdHTML();
  let f = $('#fdPrintFrame');
  if (f) f.remove();
  f = document.createElement('iframe');
  f.id = 'fdPrintFrame';
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0';
  document.body.appendChild(f);
  try {
    f.srcdoc = html;
    f.onload = () => {
      try {
        f.contentWindow.focus();
        f.contentWindow.print();
      } catch (e) {
        log('Печать недоступна в этом окне — скачайте комплект HTML и распечатайте в PDF', true);
      }
    };
  } catch (e) {
    log('Печать недоступна — скачайте комплект HTML', true);
  }
}
/* entry points */

