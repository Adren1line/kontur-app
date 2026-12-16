/**
 * blocks/building/structure/structure.js
 *
 * Load-bearing structure: columns and beams.
 */
import { S, view, visible } from '../../../core/document.js';
import { closedSegs } from '../../../core/entity-geometry.js';
import { C, D2R, TAU, TFONT, ctx } from '../../../core/env.js';
import { P, add, ang, dist, fmt, inPoly, mid, mul, nrm, polar, segPt, sub } from '../../../core/geom.js';
import { MB } from '../../../core/mesh.js';
import { XT } from '../../../core/xt.js';
import { LP, xfLocal } from '../../routing/index.js';
import { xGroups } from '../../uikit/index.js';
import { blend, hexA, pathPoly, w2s } from '../../view2d/index.js';
import { meshGroup } from '../../view3d/index.js';
import { prismL } from '../walls/walls.js';
import { BRICK_COL, GLULAM_BEAM, GLULAM_COL, STEEL, STFIRE, sizesOf, steelSection } from './steel-profiles.js';

/* ---------- load-bearing structure: columns, beams ---------- */
const COLMAT = {
  rc: { n: 'Железобетон', col: '#9a9ea4', rebar: true },
  steel: { n: 'Сталь (прокат / труба)', col: '#8d98a4' },
  brick: { n: 'Кирпичная кладка', col: '#b8735a' },
  wood: { n: 'Клееный брус', col: '#c99a5b' }
};
const COL_FAMS = ['ik', 'ib', 'sq', 'rt', 'pipe', 'ch2'];
const BEAM_FAMS = ['ib', 'ik', 'ch', 'ch2', 'rt', 'sq'];
const PL_BASE = 20,
  PL_CAP = 16; // base and cap plates of steel columns, mm
/** Steel section of a column or beam (null for other materials). */
function secOf(e) {
  if (e.mat !== 'steel') return null;
  e.st = e.st || { fam: e.type === 'beam' ? 'ib' : 'ik', size: e.type === 'beam' ? '30Б1' : '25К1', fire: 'paint' };
  return steelSection(e.st.fam, e.st.size);
}
const fireOff = e => (e.mat === 'steel' && e.st && STFIRE[e.st.fire] && STFIRE[e.st.fire].off) || 0;
/** Keeps w / d (column) or w / h (beam) in line with the chosen steel section or preset. */
function syncSection(e) {
  const sec = secOf(e);
  if (sec) {
    e.st.size = sec.size;
    e.w = sec.b;
    if (e.type === 'beam') e.h = sec.h;
    else {
      e.d = sec.h;
      e.shape = sec.round ? 'round' : 'rect';
    }
  } else if ((e.mat === 'brick' || e.mat === 'wood') && e.bs) {
    const [a, b] = String(e.bs).split('×').map(Number);
    if (e.type === 'beam') {
      e.w = a;
      e.h = b;
    } else {
      e.w = a;
      e.d = b;
      e.shape = 'rect';
    }
  }
}
const RB_D = [10, 12, 14, 16, 18, 20, 22, 25, 28, 32];
const rebarKg = (d, Lmm) => (0.00617 * d * d * Lmm) / 1000;
/** Plan footprint of the column, including fire protection cladding of steel. */
export function colPoly(e) {
  const o = fireOff(e);
  if (e.shape === 'round' && !o) {
    const r = e.w / 2;
    return Array.from({ length: 28 }, (_, i) => polar(e.p, (i / 28) * TAU, r));
  }
  const hw = e.w / 2 + o,
    hd = (e.shape === 'round' ? e.w : e.d) / 2 + o;
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1]
  ].map(([a, b]) => LP(e, a * hw, b * hd));
}
function rebarLocal(e) {
  const rb = e.rebar || { n: 4, d: 16, cover: 25 };
  const c = rb.cover + rb.d / 2,
    n = Math.max(4, rb.n | 0);
  const out = [];
  if (e.shape === 'round') {
    const R = e.w / 2 - c;
    for (let i = 0; i < n; i++) out.push([Math.cos((i / n) * TAU) * R, Math.sin((i / n) * TAU) * R]);
    return out;
  }
  const ax = e.w / 2 - c,
    ay = e.d / 2 - c;
  out.push([-ax, -ay], [ax, -ay], [ax, ay], [-ax, ay]);
  let extra = n - 4;
  const per = 2 * (ax + ay);
  const nx = Math.round((extra * ax) / per),
    ny = Math.round((extra - 2 * nx) / 2);
  for (let i = 1; i <= nx; i++) {
    const x = -ax + (2 * ax * i) / (nx + 1);
    out.push([x, -ay], [x, ay]);
  }
  for (let i = 1; i <= ny; i++) {
    const y = -ay + (2 * ay * i) / (ny + 1);
    out.push([-ax, y], [ax, y]);
  }
  return out;
}
export function placeOnCol(p) {
  let best = null,
    bd = Infinity;
  for (const c of S.ents) {
    if (c.type !== 'col' || !visible(c)) continue;
    const poly = colPoly(c);
    const inside = inPoly(p, poly);
    let d = Infinity,
      q = null,
      nn = null;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i],
        b = poly[(i + 1) % poly.length];
      const s = segPt(a, b, p);
      const dd = dist(s, p);
      if (dd < d) {
        d = dd;
        q = s;
        const u = nrm(sub(b, a));
        nn = P(u.y, -u.x);
      }
    }
    if (inPoly(add(q, mul(nn, 5)), poly)) nn = mul(nn, -1);
    if ((inside || d < 200) && d < bd) {
      bd = d;
      best = { p: q, rot: ang(nn) + Math.PI / 2, host: c.id };
    }
  }
  return best;
}
XT.col = {
  layer: 'Конструкции',
  struct: true,
  /** The height range and the point of the column for the 3D cutaway (hook cutSpan of the contract). */
  cutSpan: e => ({ pts: [e.p], ...structSpan(e) }),
  /** Plan outline of the column that it cuts out of the floor and ceiling finish (hook cut of the contract). */
  cut: e => colPoly(e),
  /** The floor finish is cut out under a column unless the property «Чистовой пол под элементом» is on (the screed goes under it). */
  floorFin: () => ({ def: false }),
  floorFinFoot: true,
  prims: e => closedSegs(colPoly(e)),
  dist: e => null,
  keys: e => [
    { p: e.p, k: 'ins' },
    ...colPoly(e)
      .filter((_, i, a) => a.length === 4 || i % 7 === 0)
      .map(p => ({ p, k: 'end' }))
  ],
  sample: e => colPoly(e),
  map: (n, e, f, dA) => {
    n.p = f(e.p);
    n.rot = (e.rot || 0) + dA;
  },
  grips: (e, set) => [{ p: e.p, apply: set((n, p) => (n.p = p)) }],
  inside: (e, p) => inPoly(p, colPoly(e)),
  draw(e, color, o, ghost, col) {
    const sec = secOf(e);
    if (sec) return drawSteelCol(e, sec, o, ghost, col);
    const poly = colPoly(e);
    pathPoly(poly);
    ctx.fillStyle = ghost
      ? 'rgba(225,232,242,0.1)'
      : blend(COLMAT[e.mat] ? COLMAT[e.mat].col : '#9a9ea4', C.canvas, 0.45);
    ctx.fill();
    if (!ghost) {
      ctx.save();
      pathPoly(poly);
      ctx.clip();
      ctx.strokeStyle = hexA('#d9dde3', 0.22);
      ctx.lineWidth = 1;
      const b = w2s(e.p),
        R = Math.max(e.w, e.d || e.w) * view.k;
      if (e.mat === 'wood') {
        // timber: growth rings
        for (let r = 6; r < R; r += 6) {
          ctx.beginPath();
          ctx.arc(b.x, b.y, r, 0, TAU);
          ctx.stroke();
        }
      } else
        for (let i = -R; i < R; i += e.mat === 'brick' ? 5 : 7) {
          ctx.beginPath();
          ctx.moveTo(b.x + i - R, b.y + R);
          ctx.lineTo(b.x + i + R, b.y - R);
          ctx.stroke();
        }
      ctx.restore();
      if (e.mat === 'rc' && view.k * e.w > 60) {
        ctx.fillStyle = '#e9ab45';
        for (const [x, y] of rebarLocal(e)) {
          const s = w2s(LP(e, x, y));
          ctx.beginPath();
          ctx.arc(s.x, s.y, Math.max(1.5, (e.rebar.d / 2) * view.k), 0, TAU);
          ctx.fill();
        }
      }
    }
    ctx.strokeStyle = col;
    ctx.lineWidth = o.hover ? 2.6 : 1.8;
    pathPoly(poly);
    ctx.stroke();
  },
  k3: e => JSON.stringify([e.mat, e.st, e.bs, e.shape]),
  build3(e) {
    const xf = xfLocal(e, e.z || 0),
      mb = MB(xf),
      col = (COLMAT[e.mat] || COLMAT.rc).col;
    const sec = secOf(e);
    if (sec) {
      buildSteelCol(mb, e, sec, false);
      return meshGroup(mb.meshes(), { edges: true });
    }
    mb.tag(e.mat === 'wood' ? 'Колонна из клееного бруса' : e.mat === 'brick' ? 'Колонна кирпичная' : 'Колонна');
    if (e.shape === 'round') mb.cyl(0, 0, 0, e.h, e.w / 2, col, 28);
    else mb.box(-e.w / 2, -e.d / 2, 0, e.w / 2, e.d / 2, e.h, col);
    if (e.mat === 'brick') {
      mb.tag('Кладка (швы)');
      for (let z = 75; z < e.h; z += 75)
        mb.box(-e.w / 2 - 0.5, -e.d / 2 - 0.5, z - 6, e.w / 2 + 0.5, e.d / 2 + 0.5, z - 1, '#d8cfc4');
    }
    if (e.mat === 'wood') {
      mb.tag('Опора колонны стальная');
      mb.box(-e.w / 2 - 20, -e.d / 2 - 20, -8, e.w / 2 + 20, e.d / 2 + 20, 0, '#5d646c');
    }
    return meshGroup(mb.meshes(), { edges: true });
  },
  parts3(e) {
    const xf = xfLocal(e, e.z || 0),
      mb = MB(xf);
    const sec = secOf(e);
    if (sec) {
      buildSteelCol(mb, e, sec, true);
      return meshGroup(mb.meshes(), { edges: false });
    }
    if (e.mat !== 'rc') return XT.col.build3(e);
    mb.tag('Бетон (защитный слой ' + e.rebar.cover + ' мм)');
    if (e.shape === 'round') mb.cyl(0, 0, 0, e.h, e.w / 2, '#9a9ea4', 28, 0.25);
    else mb.box(-e.w / 2, -e.d / 2, 0, e.w / 2, e.d / 2, e.h, '#9a9ea4', 0.25);
    mb.tag(`Арматура продольная ${e.rebar.n}Ø${e.rebar.d}`);
    for (const [x, y] of rebarLocal(e)) mb.cyl(x, y, 0, e.h, e.rebar.d / 2, '#c9873e', 10);
    mb.tag('Хомуты Ø8 шаг 200');
    const c = e.rebar.cover - 4;
    for (let z = 100; z < e.h; z += 200) {
      if (e.shape === 'round') mb.cyl(0, 0, z - 4, z + 4, e.w / 2 - c, '#b07a3a', 24, 1, e.w / 2 - c);
      else {
        const ax = e.w / 2 - c,
          ay = e.d / 2 - c;
        mb.box(-ax, -ay, z - 4, ax, -ay + 8, z + 4, '#b07a3a');
        mb.box(-ax, ay - 8, z - 4, ax, ay, z + 4, '#b07a3a');
        mb.box(-ax, -ay, z - 4, -ax + 8, ay, z + 4, '#b07a3a');
        mb.box(ax - 8, -ay, z - 4, ax, ay, z + 4, '#b07a3a');
      }
    }
    return meshGroup(mb.meshes(), { edges: false });
  },
  group: e => `Колонна ${colName(e)}`,
  panel(e) {
    const sec = secOf(e);
    const rows = [
      ['Материал', 'mat', 's', Object.entries(COLMAT).map(([k, v]) => [k, v.n])],
      ...(sec
        ? [
            ['Профиль', 'st.fam', 's', COL_FAMS.map(k => [k, `${STEEL[k].n} · ${STEEL[k].std}`])],
            ['Типоразмер', 'st.size', 's', sizesOf(e.st.fam).map(k => [k, k])],
            ['Сечение', `${fmt(sec.b)}×${fmt(sec.h)} мм · ${sec.kgm} кг/м`, 'r'],
            ['Огнезащита', 'st.fire', 's', Object.entries(STFIRE).map(([k, v]) => [k, v.n])],
            ['Опорная плита', `${fmt(sec.b + 100)}×${fmt(sec.h + 100)}×${PL_BASE}, 4 анкера М20`, 'r']
          ]
        : e.mat === 'brick' || e.mat === 'wood'
          ? [
              ['Сечение', 'bs', 's', (e.mat === 'brick' ? BRICK_COL : GLULAM_COL).map(k => [k, k])],
              ['Ширина', 'w', 'n'],
              ['Глубина', 'd', 'n']
            ]
          : [
              [
                'Форма',
                'shape',
                's',
                [
                  ['rect', 'Прямоугольная / пилон'],
                  ['round', 'Круглая']
                ]
              ],
              [e.shape === 'round' ? 'Диаметр' : 'Ширина', 'w', 'n'],
              ...(e.shape === 'round' ? [] : [['Глубина', 'd', 'n']])
            ]),
      ['Высота', 'h', 'n'],
      ['Отметка низа', 'z', 'n'],
      ['Поворот, °', 'rotd', 'n']
    ];
    return xGroups(e, [
      ['Колонна', colName(e), rows],
      ...(e.mat === 'rc'
        ? [
            [
              'Армирование',
              `${e.rebar.n}Ø${e.rebar.d}`,
              [
                ['Стержней', 'rebar.n', 'n', 1],
                ['Диаметр, мм', 'rebar.d', 's', RB_D.map(d => [d, 'Ø' + d])],
                ['Защитный слой, мм', 'rebar.cover', 'n']
              ]
            ]
          ]
        : [])
    ]);
  },
  onSet(e, p, v) {
    if (p === 'rotd') e.rot = v * D2R;
    if (p === 'mat') {
      if (v === 'brick') e.bs = BRICK_COL[0];
      if (v === 'wood') e.bs = GLULAM_COL[2];
      if (v === 'rc') e.rebar = e.rebar || { n: 4, d: 16, cover: 25 };
    }
    if (p === 'st.fam') e.st.size = sizesOf(v)[Math.min(2, sizesOf(v).length - 1)];
    if (p === 'w' || p === 'd') e.bs = '';
    syncSection(e);
  },
  fields: e => [],
  spec(e, put) {
    const S_ = 'Несущие конструкции';
    const sec = secOf(e);
    if (sec) return steelSpec(e, sec, e.h, put, 'Колонна');
    const A = e.shape === 'round' ? (Math.PI * e.w * e.w) / 4 : e.w * e.d;
    const V = (A * e.h) / 1e9;
    put(S_, 'col' + e.mat + e.shape + e.w + 'x' + e.d, { name: `Колонна ${colName(e)}`, u: 'м³' }, r => {
      r.q = Math.round((r.q + V) * 1000) / 1000;
      r.ids.push(e.id);
    });
    if (e.mat === 'brick')
      put(S_, 'colbr', { name: 'Кирпич керамический полнотелый М150 (колонны)', u: 'шт' }, r => {
        r.q += Math.ceil(V * 394);
        r.ids.push(e.id);
      });
    if (e.mat === 'wood')
      put(S_, 'colwsup', { name: 'Опора колонны стальная регулируемая (под клееный брус)', u: 'шт' }, r => {
        r.q++;
        r.ids.push(e.id);
      });
    if (e.mat === 'rc') {
      put(S_, 'rb' + e.rebar.d, { name: `Арматура А500С Ø${e.rebar.d} (продольная)`, u: 'кг' }, r => {
        r.q += rebarKg(e.rebar.d, e.h) * e.rebar.n;
        r.ids.push(e.id);
      });
    }
  }
};
function colName(e) {
  const sec = secOf(e);
  if (sec) return `стальная ${sec.name} (${STEEL[e.st.fam].n.toLowerCase()})`;
  const m = (COLMAT[e.mat] || COLMAT.rc).n.toLowerCase();
  return `${e.shape === 'round' ? 'Ø' + fmt(e.w) : fmt(e.w) + '×' + fmt(e.d)}, ${m}`;
}
function drawSteelCol(e, sec, o, ghost, col) {
  const off = fireOff(e);
  const L = pts => pts.map(([x, y]) => LP(e, x, y));
  if (off && !ghost) {
    // fire protection cladding
    const fp = colPoly(e);
    pathPoly(fp);
    ctx.fillStyle = hexA(e.st.fire === 'conc' ? '#9a9ea4' : '#e8e4da', 0.22);
    ctx.fill();
    ctx.setLineDash([6, 3]);
    ctx.strokeStyle = hexA(col, 0.8);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (!ghost && view.k * sec.b > 40) {
    // base plate below the cut plane — hidden line
    const bp = [
      [-(sec.b + 100) / 2, -(sec.h + 100) / 2],
      [(sec.b + 100) / 2, -(sec.h + 100) / 2],
      [(sec.b + 100) / 2, (sec.h + 100) / 2],
      [-(sec.b + 100) / 2, (sec.h + 100) / 2]
    ];
    pathPoly(L(bp));
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = hexA(col, 0.5);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.beginPath();
  for (const ring of [sec.outer, sec.inner].filter(Boolean)) {
    L(ring).forEach((p, i) => {
      const s = w2s(p);
      i ? ctx.lineTo(s.x, s.y) : ctx.moveTo(s.x, s.y);
    });
    ctx.closePath();
  }
  ctx.fillStyle = ghost ? 'rgba(225,232,242,0.15)' : blend(COLMAT.steel.col, C.canvas, 0.25);
  ctx.fill('evenodd');
  ctx.strokeStyle = col;
  ctx.lineWidth = o.hover ? 2.2 : 1.4;
  ctx.stroke();
  if (!ghost && view.k * Math.max(sec.b, sec.h) > 45) {
    const s = w2s(LP(e, sec.b / 2 + off + 40, -sec.h / 2 - off - 40));
    ctx.font = `10px ${TFONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = col;
    ctx.fillText(sec.name, s.x, s.y);
  }
}
function buildSteelCol(mb, e, sec, parts) {
  const steel = '#8d98a4',
    plate = '#59626c';
  const off = fireOff(e);
  if (off && !parts) {
    mb.tag(STFIRE[e.st.fire].n);
    mb.box(
      -sec.b / 2 - off,
      -sec.h / 2 - off,
      0,
      sec.b / 2 + off,
      sec.h / 2 + off,
      e.h,
      e.st.fire === 'conc' ? '#9a9ea4' : '#ecebe5'
    );
    return;
  }
  mb.tag(`Опорная плита ${sec.b + 100}×${sec.h + 100}×${PL_BASE}`);
  mb.box(-(sec.b + 100) / 2, -(sec.h + 100) / 2, 0, (sec.b + 100) / 2, (sec.h + 100) / 2, PL_BASE, plate);
  mb.tag('Анкерные болты М20');
  for (const sx of [-1, 1])
    for (const sy of [-1, 1])
      mb.cyl((sx * (sec.b + 50)) / 2, (sy * (sec.h + 50)) / 2, -150, PL_BASE + 25, 10, '#3c434b', 10);
  mb.tag(`Колонна ${sec.name}`);
  if (sec.round) mb.cyl(0, 0, PL_BASE, e.h - PL_CAP, sec.b / 2, steel, 32);
  else prismL(mb, sec.outer, PL_BASE, e.h - PL_CAP, steel);
  if (sec.outer.length === 12) {
    mb.tag('Рёбра жёсткости базы');
    for (const sx of [-1, 1])
      mb.box(sx > 0 ? 3 : -sec.b / 2 + 2, -4, PL_BASE, sx > 0 ? sec.b / 2 - 2 : -3, 4, PL_BASE + 150, plate);
  }
  mb.tag(`Оголовок t=${PL_CAP}`);
  mb.box(-(sec.b + 40) / 2, -(sec.h + 40) / 2, e.h - PL_CAP, (sec.b + 40) / 2, (sec.h + 40) / 2, e.h, plate);
  if (parts && off) {
    mb.tag(STFIRE[e.st.fire].n);
    mb.box(-sec.b / 2 - off, -sec.h / 2 - off, 0, sec.b / 2 + off, sec.h / 2 + off, e.h, '#ecebe5', 0.22);
  }
}
/** Specification rows of a steel column / beam: steel by mass, plates, anchors, fire protection. */
function steelSpec(e, sec, Lmm, put, what) {
  const S_ = 'Несущие конструкции';
  const F = STEEL[sec.fam];
  put(S_, 'st' + sec.fam + sec.size, { name: `${F.n} ${sec.name}, ${F.std}, С255 (${sec.kgm} кг/м)`, u: 'кг' }, r => {
    r.q = Math.round(r.q + (sec.kgm * Lmm) / 1000);
    r.ids.push(e.id);
  });
  if (what === 'Колонна') {
    const kp = ((sec.b + 100) * (sec.h + 100) * PL_BASE + (sec.b + 40) * (sec.h + 40) * PL_CAP) * 7.85e-6;
    put(S_, 'stpl', { name: 'Листовой прокат С255 (опорные плиты t=20, оголовки t=16), ГОСТ 19903', u: 'кг' }, r => {
      r.q = Math.round(r.q + kp);
      r.ids.push(e.id);
    });
    put(S_, 'stanc', { name: 'Болт анкерный М20×300 с гайками и шайбами, ГОСТ 24379.1', u: 'шт' }, r => {
      r.q += 4;
      r.ids.push(e.id);
    });
  }
  const fire = (e.st && e.st.fire) || 'none';
  const area = (sec.perim * Lmm) / 1e6;
  if (fire === 'paint')
    put(S_, 'stfp', { name: 'Огнезащитная краска по металлу (с грунтом), по окрашиваемой поверхности', u: 'м²' }, r => {
      r.q = Math.round((r.q + area) * 10) / 10;
      r.ids.push(e.id);
    });
  if (fire === 'gkl')
    put(S_, 'stfg', { name: 'Облицовка ГКЛО 12,5 мм в 2 слоя на профиле ПН/ПС (огнезащита стали)', u: 'м²' }, r => {
      r.q = Math.round((r.q + ((2 * (sec.b + sec.h) + 160) * Lmm * 2) / 1e6) * 10) / 10;
      r.ids.push(e.id);
    });
  if (fire === 'conc')
    put(S_, 'stfc', { name: 'Бетон B25 — обетонирование стальных конструкций 50 мм', u: 'м³' }, r => {
      r.q = Math.round((r.q + (((sec.b + 100) * (sec.h + 100) - sec.b * sec.h) * Lmm) / 1e9) * 1000) / 1000;
      r.ids.push(e.id);
    });
  if (fire === 'none')
    put(S_, 'stpaint', { name: 'Грунт-эмаль по металлу (антикоррозия)', u: 'м²' }, r => {
      r.q = Math.round((r.q + area) * 10) / 10;
      r.ids.push(e.id);
    });
}
XT.beam = {
  layer: 'Конструкции',
  struct: true,
  topKind: 'beam',
  /** The height range and the plan points of the beam for the 3D cutaway (hook cutSpan of the contract, core/xt.js). */
  cutSpan: e => ({ pts: [e.a, e.b], ...structSpan(e) }),
  /** Plan polygon of the body of the beam with the fire protection (hook poly of the contract). */
  poly: e => {
    const u = nrm(sub(e.b, e.a)),
      n = P(-u.y, u.x),
      h = e.w / 2 + fireOff(e);
    return [add(e.a, mul(n, h)), add(e.b, mul(n, h)), sub(e.b, mul(n, h)), sub(e.a, mul(n, h))];
  },
  prims: e => closedSegs(XT.beam.poly(e)),
  keys: e => [
    { p: e.a, k: 'end' },
    { p: e.b, k: 'end' },
    { p: mid(e.a, e.b), k: 'mid' }
  ],
  sample: e => XT.beam.poly(e),
  map: (n, e, f) => {
    n.a = f(e.a);
    n.b = f(e.b);
  },
  grips: (e, set, mv) => [
    { p: e.a, apply: set((n, p) => (n.a = p)) },
    { p: e.b, apply: set((n, p) => (n.b = p)) },
    { p: mid(e.a, e.b), apply: mv(mid(e.a, e.b)) }
  ],
  draw(e, color, o, ghost, col) {
    const poly = XT.beam.poly(e);
    const sec = secOf(e);
    ctx.setLineDash([10, 4, 2, 4]);
    ctx.lineWidth = o.hover ? 2.4 : 1.4;
    pathPoly(poly);
    ctx.stroke();
    if (sec && !ghost) {
      // web axis of the steel beam
      ctx.setLineDash([2, 3]);
      ctx.lineWidth = 1;
      pathPoly([e.a, e.b], false);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    if (!ghost && view.k * dist(e.a, e.b) > 90) {
      const m = w2s(mid(e.a, e.b));
      let an = -ang(sub(e.b, e.a));
      if (an > Math.PI / 2) an -= Math.PI;
      if (an < -Math.PI / 2) an += Math.PI;
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(an);
      ctx.font = `11px ${TFONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = col;
      ctx.fillText(`Ригель ${sec ? sec.name : fmt(e.w) + '×' + fmt(e.h)} · низ ${fmt(e.zt - e.h)}`, 0, 0);
      ctx.restore();
    }
  },
  k3: e => JSON.stringify([e.mat, e.st, e.bs]),
  build3(e) {
    const mb = beamMB(e);
    const L = dist(e.a, e.b),
      sec = secOf(e),
      off = fireOff(e);
    if (sec && !off) {
      mb.tag(`Ригель ${sec.name}`);
      if (sec.round) mb.obox([0, 0, 0], [0, 0, L], sec.b, sec.h, '#8d98a4');
      else prismL(mb, sec.outer, 0, L, '#8d98a4');
    } else {
      mb.tag(sec ? STFIRE[e.st.fire].n : e.mat === 'wood' ? 'Балка из клееного бруса' : 'Ригель');
      const w = e.w / 2 + off,
        h = e.h / 2 + off;
      mb.box(
        -w,
        -h,
        0,
        w,
        h,
        L,
        sec ? (e.st.fire === 'conc' ? '#9a9ea4' : '#ecebe5') : (COLMAT[e.mat] || COLMAT.rc).col
      );
    }
    return meshGroup(mb.meshes(), { edges: true });
  },
  parts3(e) {
    const sec = secOf(e);
    if (!sec) return XT.beam.build3(e);
    const mb = beamMB(e),
      L = dist(e.a, e.b);
    mb.tag(`Ригель ${sec.name}`);
    prismL(mb, sec.outer, 0, L, '#8d98a4');
    mb.tag('Опорные рёбра t=10');
    for (const z of [60, L - 70])
      mb.box(-sec.b / 2 + 2, -sec.h / 2 + 2, z, sec.b / 2 - 2, sec.h / 2 - 2, z + 10, '#59626c');
    return meshGroup(mb.meshes(), { edges: false });
  },
  group: e => `Ригель ${beamName(e)}`,
  panel(e) {
    const sec = secOf(e);
    return xGroups(e, [
      [
        'Ригель / балка',
        beamName(e),
        [
          [
            'Материал',
            'mat',
            's',
            Object.entries(COLMAT)
              .filter(([k]) => k !== 'brick')
              .map(([k, v]) => [k, v.n])
          ],
          ...(sec
            ? [
                ['Профиль', 'st.fam', 's', BEAM_FAMS.map(k => [k, `${STEEL[k].n} · ${STEEL[k].std}`])],
                ['Типоразмер', 'st.size', 's', sizesOf(e.st.fam).map(k => [k, k])],
                ['Сечение', `${fmt(sec.b)}×${fmt(sec.h)} мм · ${sec.kgm} кг/м`, 'r'],
                ['Огнезащита', 'st.fire', 's', Object.entries(STFIRE).map(([k, v]) => [k, v.n])]
              ]
            : e.mat === 'wood'
              ? [
                  ['Сечение (ш×в)', 'bs', 's', GLULAM_BEAM.map(k => [k, k])],
                  ['Ширина', 'w', 'n'],
                  ['Высота сечения', 'h', 'n']
                ]
              : [
                  ['Ширина', 'w', 'n'],
                  ['Высота сечения', 'h', 'n']
                ]),
          ['Отметка верха', 'zt', 'n'],
          ['Низ', fmt(e.zt - e.h) + ' мм', 'r'],
          ['Длина', fmt(dist(e.a, e.b)) + ' мм', 'r']
        ]
      ],
      ...(e.mat === 'rc'
        ? [
            [
              'Армирование',
              `${e.rebar.n}Ø${e.rebar.d}`,
              [
                ['Стержней', 'rebar.n', 'n', 1],
                ['Диаметр, мм', 'rebar.d', 's', RB_D.map(d => [d, 'Ø' + d])],
                ['Защитный слой, мм', 'rebar.cover', 'n']
              ]
            ]
          ]
        : [])
    ]);
  },
  onSet(e, p, v) {
    if (p === 'mat') {
      if (v === 'wood') e.bs = GLULAM_BEAM[2];
      if (v === 'rc') e.rebar = e.rebar || { n: 4, d: 16, cover: 25 };
    }
    if (p === 'st.fam') e.st.size = sizesOf(v)[Math.min(3, sizesOf(v).length - 1)];
    if (p === 'w' || p === 'h') e.bs = '';
    syncSection(e);
  },
  spec(e, put) {
    const L = dist(e.a, e.b);
    const sec = secOf(e);
    if (sec) return steelSpec(e, sec, L, put, 'Ригель');
    put('Несущие конструкции', 'bm' + e.mat + e.w + 'x' + e.h, { name: `Ригель ${beamName(e)}`, u: 'м³' }, r => {
      r.q = Math.round((r.q + (e.w * e.h * L) / 1e9) * 1000) / 1000;
      r.ids.push(e.id);
    });
    if (e.mat === 'rc')
      put(
        'Несущие конструкции',
        'rb' + e.rebar.d,
        { name: `Арматура А500С Ø${e.rebar.d} (продольная)`, u: 'кг' },
        r => {
          r.q += rebarKg(e.rebar.d, L) * e.rebar.n;
          r.ids.push(e.id);
        }
      );
  }
};
function beamName(e) {
  const sec = secOf(e);
  if (sec) return `стальной ${sec.name} (${STEEL[e.st.fam].n.toLowerCase()})`;
  return `${fmt(e.w)}×${fmt(e.h)}, ${(COLMAT[e.mat] || COLMAT.rc).n.toLowerCase()}`;
}
/** Mesh builder in the beam frame: x across, y up from the section centre, z along the beam from a. */
function beamMB(e) {
  const u = nrm(sub(e.b, e.a)),
    n = P(-u.y, u.x),
    o = e.a,
    zc = e.zt - e.h / 2;
  return MB((x, y, z) => [o.x + n.x * x + u.x * z, o.y + n.y * x + u.y * z, zc + y]);
}
/** Height range { z0, z1 } of a column or beam: what the cutaway of the 3D view compares with the cut height (XT.<type>.cutSpan). */
function structSpan(e) {
  const b = structBox(e);
  return { z0: b.z0, z1: b.z1 };
}
/** Plan footprint and height range of a structural element (for clash checks). */
export function structBox(e) {
  if (e.type === 'col') return { poly: colPoly(e), z0: e.z || 0, z1: (e.z || 0) + e.h };
  if (e.type === 'beam') {
    const o = fireOff(e);
    return { poly: XT.beam.poly(e), z0: e.zt - e.h - o, z1: e.zt + o };
  }
  return null;
}
