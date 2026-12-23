/**
 * blocks/hvac/ac-lines
 *
 * Separate air-conditioner lines (type 'acl'):
 *   - freon line: two copper pipes (liquid / gas) in insulation, optionally with the inter-unit cable, any vertex can
 *     rise or drop (vertical risers), oil traps on long rises, wall sleeves at every wall crossing;
 *   - condensate drain: the elevation of every vertex follows the slope from the unit's drain outlet (or is set by hand),
 *     each run is checked for the minimum slope and for counter-slopes; the end goes to a dry trap in the wall,
 *     to the sewer, to the facade or to a pump.
 * Drawn on the plan (freon — double line, drain — dashed with slope arrows and «i = 2 %»), in 3D and in the
 * specification. A unit with its own lines stops drawing its built-in line set (see air-conditioners.js).
 */
import { S, ensureLayer, ovDraw, view } from '../../core/document.js';
import { C, TAU, ctx } from '../../core/env.js';
import { P, add, dist, fmt, fmtNum, mid, mul, nrm, plural, segPt, segSeg, sub } from '../../core/geom.js';
import { addEnt, changed, pushUndo } from '../../core/history.js';
import { MB, roundPath } from '../../core/mesh.js';
import { query } from '../../core/query.js';
import { XT } from '../../core/xt.js';
import { byId, lvCur } from '../building/index.js';
import { defineTools, kw } from '../commands/index.js';
import { ACL_STD, LP } from '../routing/index.js';
import { cR, esc, log, xGroups, xRows } from '../uikit/index.js';
import { drawEnt, pathPoly, w2s } from '../view2d/index.js';
import { meshGroup } from '../view3d/index.js';
import {
  ACD,
  ACK,
  ACP,
  acCap,
  acDim,
  acExact,
  acLead,
  acOutF,
  acPairSide,
  acPipes,
  acPortW,
  acTail,
  acZ
} from './air-conditioners.js';
import { aclFrameBodies } from './hvac-frame.js';

const ACL_DRAIN = {
  hose16: { n: 'Дренажный шланг гофрированный Ø16', d: 16, col: '#e9ecef' },
  pvc16: { n: 'Трубка ПВХ жёсткая Ø16', d: 16, col: '#f2f3f4' },
  pvc20: { n: 'Труба ПВХ дренажная Ø20', d: 20, col: '#eceeef' },
  pvc25: { n: 'Труба ПВХ дренажная Ø25', d: 25, col: '#eceeef' },
  pp32: { n: 'Труба ПП канализационная Ø32', d: 32, col: '#c9ccd0' }
};
const ACL_DEST = {
  trap: 'сухой гидрозатвор в стене (HL138 / HL136)',
  sewer: 'в канализацию (врезка через тройник)',
  facade: 'на фасад (капельно)',
  pump: 'дренажная помпа → канализация'
};
/** recommended / minimal slope of the condensate drain (manufacturers: ≥ 1 %, better 2–3 %) */
export const ACL_IMIN = 0.01,
  ACL_IREC = 0.02;
const ACL_COL = ACL_STD;

/** Ports of a unit: where the line set and the drain leave it, and the outdoor valves. */
export function acPorts(ac) {
  const D = acDim(ac),
    z = acZ(ac);
  let freon, drain;
  if (ac.kind === 'split') {
    freon = { p: LP(ac, -D[0] / 2 + 70, 25), z: z + 60 };
    drain = { p: LP(ac, -D[0] / 2 + 110, 25), z: z + 35 };
  } else if (ac.kind === 'duct') {
    freon = acLead(ac) || { p: LP(ac, -D[0] / 2 - 40, D[1] * 0.35), z: z + D[2] * 0.5 };
    drain = acPortW(ac, 'cond') || { p: LP(ac, -D[0] / 2 - 40, D[1] * 0.7), z: z + 40 };
  } else {
    freon = { p: LP(ac, -D[0] / 2 - 30, D[1] / 2 - 80), z: z + 120 };
    drain = { p: LP(ac, -D[0] / 2 - 30, D[1] / 2 + 80), z: z + 180 };
  }
  let out = null;
  const O = acOutF(ac);
  if (O) {
    const [ow, od] = ACD.out[acCap(ac)];
    out = { p: add(add(O.p, mul(O.s, ow / 2 + 30)), mul(O.f, -120 - od * 0.3)), z: O.z + 140 };
  }
  return { freon, drain, out };
}
const aclAC = e => (e.ac != null ? byId(e.ac) : null);
const capOf = e => {
  const a = aclAC(e);
  return a
    ? acCap(a)
    : [2.5, 3.5, 5, 7].reduce((b, c) => (Math.abs(c - (e.cap || 3.5)) < Math.abs(b - (e.cap || 3.5)) ? c : b), 3.5);
};
export const drainOf = e => ACL_DRAIN[e.mat] || ACL_DRAIN.hose16;
/** Tubes of a freon line: of its unit, else of its own power. */
const pipesOf = e => (aclAC(e) ? acPipes(aclAC(e)) : ACP[capOf(e)]);
export const aclD = e => (e.kind === 'drain' ? drainOf(e).d : pipesOf(e)[3]);

/** Elevations of the vertices (axis). Freon: explicit z or the previous one; drain: previous minus slope × run. */
export function aclZ(e) {
  const zs = [e.pts[0] && e.pts[0].z != null ? e.pts[0].z : e.z];
  for (let i = 1; i < e.pts.length; i++) {
    const p = e.pts[i];
    if (p.z != null) zs.push(p.z);
    else zs.push(zs[i - 1] - (e.kind === 'drain' ? (e.slope ?? ACL_IREC) * dist(e.pts[i - 1], p) : 0));
  }
  return zs;
}
export function aclLen(e) {
  const zs = aclZ(e);
  let L = 0;
  for (let i = 1; i < e.pts.length; i++) L += Math.hypot(dist(e.pts[i - 1], e.pts[i]), zs[i] - zs[i - 1]);
  return L;
}
/** Runs of the line: horizontal length, drop (positive = goes down), slope. */
function aclRuns(e) {
  const zs = aclZ(e),
    R = [];
  for (let i = 1; i < e.pts.length; i++) {
    const L = dist(e.pts[i - 1], e.pts[i]),
      dz = zs[i - 1] - zs[i];
    R.push({ i, a: e.pts[i - 1], b: e.pts[i], L, dz, s: L > 1 ? dz / L : null, z0: zs[i - 1], z1: zs[i] });
  }
  return R;
}
export function aclMinSlope(e) {
  const r = aclRuns(e).filter(r => r.s != null && r.L > 50);
  return r.length ? Math.min(...r.map(r => r.s)) : 0;
}
function wallsCrossed(e) {
  let n = 0;
  for (const w of query('wall'))
    if (w.a && w.b) for (let i = 1; i < e.pts.length; i++) if (segSeg(e.pts[i - 1], e.pts[i], w.a, w.b)) n++;
  return n;
}
function bends(e) {
  let n = 0;
  const R = aclRuns(e);
  for (let i = 1; i < R.length; i++) {
    const u = R[i - 1],
      v = R[i];
    const a = [u.b.x - u.a.x, u.b.y - u.a.y, -u.dz],
      b = [v.b.x - v.a.x, v.b.y - v.a.y, -v.dz];
    const la = Math.hypot(...a) || 1,
      lb = Math.hypot(...b) || 1;
    if ((a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / la / lb < 0.995) n++;
  }
  return n;
}

function aclChecks(e) {
  const out = [];
  const ac = aclAC(e);
  const top = lvCur().top ?? 0;
  const zs = aclZ(e);
  if (e.pts.length < 2) return [['bad', 'Трасса из одной точки.']];
  if (Math.min(...zs) - aclD(e) / 2 < top - 0.5)
    out.push([
      'bad',
      `Трасса уходит в плиту пола (низ ${fmt(Math.min(...zs) - aclD(e) / 2)} при верхе плиты ${fmt(top)}).`
    ]);
  if (e.kind === 'drain') {
    const pump = e.dest === 'pump';
    for (const r of aclRuns(e)) {
      if (r.s == null) {
        if (r.dz < -1 && !pump)
          out.push([
            'bad',
            `Участок ${r.i}: подъём дренажа на ${fmt(-r.dz)} мм — самотёком вода не пойдёт (нужна помпа).`
          ]);
        continue;
      }
      if (r.L < 50) continue;
      if (r.s < -1e-4 && !pump)
        out.push([
          'bad',
          `Участок ${r.i}: контруклон ${(r.s * 100).toFixed(1).replace('.', ',')} % — вода встанет в трубе.`
        ]);
      else if (r.s < ACL_IMIN - 1e-6 && !pump)
        out.push([
          'bad',
          `Участок ${r.i}: уклон ${(r.s * 100).toFixed(1).replace('.', ',')} % меньше минимального 1 % (1 см на метр).`
        ]);
      else if (r.s < ACL_IREC - 1e-6 && !pump)
        out.push([
          'warn',
          `Участок ${r.i}: уклон ${(r.s * 100).toFixed(1).replace('.', ',')} % — рекомендуется 2–3 %.`
        ]);
    }
    if (ac) {
      const P0 = acPorts(ac).drain;
      if (zs[0] > P0.z + 5 && !pump)
        out.push(['bad', `Начало дренажа выше выхода блока (${fmt(zs[0])} > ${fmt(P0.z)}) — конденсат не стечёт.`]);
    }
    const end = zs[zs.length - 1];
    if (e.dest === 'trap' && end - top < 150)
      out.push([
        'warn',
        `Гидрозатвор на отметке ${fmt(end - top)} мм от пола — низко, проверьте врезку в канализацию.`
      ]);
    if (e.dest === 'facade')
      out.push(['info', 'Дренаж на фасад: в МКД часто запрещён — уточните в УК; капли на козырьки и тротуар.']);
    if (e.dest === 'sewer')
      out.push([
        'warn',
        'Врезка в канализацию без гидрозатвора — в помещение пойдёт запах. Поставьте сухой гидрозатвор.'
      ]);
    const drop = zs[0] - end;
    out.push([
      'info',
      `Перепад от блока до конца ${fmt(drop)} мм на ${(aclLen(e) / 1000).toFixed(2).replace('.', ',')} м.`
    ]);
  } else {
    const cap = capOf(e),
      L = aclLen(e) / 1000,
      max = cap >= 5 ? 30 : 15,
      hmax = cap >= 5 ? 15 : 10;
    if (L > max) out.push(['bad', `Длина ${fmtNum(L, 1)} м больше допустимой ${max} м для ${cap} кВт.`]);
    if (L < 3) out.push(['warn', 'Трасса короче 3 м — шум и плохая работа компрессора; сделайте петлю до 3 м.']);
    if (L > 5)
      out.push([
        'info',
        `Дозаправка хладагентом ≈ ${Math.round((L - 5) * (cap >= 5 ? 30 : 20))} г (сверх 5 м заводской заправки).`
      ]);
    const H = Math.max(...zs) - Math.min(...zs);
    if (H > hmax * 1000) out.push(['bad', `Перепад высот ${fmtNum(H / 1000, 1)} м больше допустимых ${hmax} м.`]);
    if (ac && ac.out) {
      const rise = zs[zs.length - 1] - zs[0];
      if (rise > 5000)
        out.push([
          'warn',
          `Наружный блок выше внутреннего на ${fmtNum(rise / 1000, 1)} м — маслоподъёмная петля на газовой трубе каждые 5 м (${Math.floor(rise / 5000)} шт).`
        ]);
    }
    const b = bends(e);
    if (b > 10)
      out.push([
        'warn',
        `${b} ${plural(b, 'поворот', 'поворота', 'поворотов')} — много: потери давления; радиус гиба меди ≥ 3,5 D.`
      ]);
  }
  const wc = wallsCrossed(e);
  if (wc) out.push(['info', `Проход через стены: ${wc} — гильзы в спецификации.`]);
  return out;
}

/** Converts the built-in route of a unit into two separate lines (freon at the route height, drain with slope). */
export function acSplitLines(ac) {
  pushUndo();
  const Pt = acPorts(ac);
  const route = (ac.route || []).map(q => P(q.x, q.y));
  const layer = ensureLayer('Кондиционирование');
  if (!S.ents.some(l => l.type === 'acl' && l.ac === ac.id && l.kind === 'freon')) {
    const pts = [P(Pt.freon.p.x, Pt.freon.p.y), ...route];
    if (Pt.out) {
      const q = P(Pt.out.p.x, Pt.out.p.y);
      q.z = Pt.out.z;
      pts.push(q);
    }
    if (pts.length >= 2)
      addEnt({ type: 'acl', kind: 'freon', ac: ac.id, pts, z: Pt.freon.z, ins: 9, cable: true, layer }, true);
  }
  if (!S.ents.some(l => l.type === 'acl' && l.ac === ac.id && l.kind === 'drain')) {
    const pts = [P(Pt.drain.p.x, Pt.drain.p.y), ...route.map(q => P(q.x + 30, q.y + 30))];
    const dest = ac.drain === 'out' ? 'facade' : ac.drain === 'pump' ? 'pump' : 'trap';
    if (pts.length < 2) {
      const f = P(-Math.sin(ac.rot || 0), Math.cos(ac.rot || 0));
      pts.push(add(pts[0], mul(f, 0)), P(pts[0].x, pts[0].y));
      pts.length = 1;
      const q = P(pts[0].x, pts[0].y);
      q.z = (lvCur().top ?? 0) + 400;
      pts.push(q);
    } else if (dest === 'trap') {
      const l = pts[pts.length - 1];
      const q = P(l.x, l.y);
      q.z = (lvCur().top ?? 0) + 400;
      pts.push(q);
    }
    addEnt(
      {
        type: 'acl',
        kind: 'drain',
        ac: ac.id,
        pts,
        z: Pt.drain.z,
        slope: ACL_IREC,
        mat: acExact(ac) ? 'pvc25' : 'hose16',
        dest,
        layer
      },
      true
    );
  }
  changed();
  log('Трассы фреона и дренажа разведены — редактируйте каждую отдельно (вершины, отметки, уклон).');
}

/* ---------- plan ---------- */
function offPts(pts, d) {
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)],
      b = pts[Math.min(pts.length - 1, i + 1)];
    const u = nrm(sub(b, a));
    return add(p, P(-u.y * d, u.x * d));
  });
}
function arrowAt(p, u, c) {
  const s = w2s(p),
    q = w2s(add(p, u)),
    L = 7;
  const l = Math.hypot(q.x - s.x, q.y - s.y) || 1;
  const t = { x: (q.x - s.x) / l, y: (q.y - s.y) / l };
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.moveTo(s.x + t.x * L, s.y + t.y * L);
  ctx.lineTo(s.x - t.x * L * 0.5 - t.y * L * 0.55, s.y - t.y * L * 0.5 + t.x * L * 0.55);
  ctx.lineTo(s.x - t.x * L * 0.5 + t.y * L * 0.55, s.y - t.y * L * 0.5 - t.x * L * 0.55);
  ctx.closePath();
  ctx.fill();
}
function aclDraw(e, color, o, ghost) {
  if (e.pts.length < 2) return;
  const c = ghost ? C.ghost : o.sel ? C.sel : ACL_COL[e.kind];
  ctx.save();
  ctx.strokeStyle = c;
  ctx.fillStyle = c;
  ctx.lineWidth = o.hover ? 2 : 1.2;
  if (e.kind === 'freon') {
    const g = Math.max(14, 2.2 / view.k);
    for (const d of [-g, g]) {
      pathPoly(offPts(e.pts, d), false);
      ctx.stroke();
    }
    if (e.cable) {
      ctx.setLineDash([2, 4]);
      pathPoly(e.pts, false);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  } else {
    ctx.setLineDash([9, 4]);
    ctx.lineWidth = o.hover ? 2.2 : 1.5;
    pathPoly(e.pts, false);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  const zs = aclZ(e);
  if (!ghost && view.k > 0.03) {
    ctx.font = '10px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    for (const r of aclRuns(e)) {
      if (r.L * view.k < 60) continue;
      const m = mid(r.a, r.b),
        u = nrm(sub(r.b, r.a));
      const s = w2s(add(m, P(-u.y * 160, u.x * 160)));
      if (e.kind === 'drain') {
        ovDraw('slope', () => {
          arrowAt(add(m, mul(u, 120)), r.s != null && r.s < 0 ? mul(u, -1) : u, c);
          const bad = r.s != null && r.s < ACL_IMIN - 1e-6 && e.dest !== 'pump';
          ctx.fillStyle = bad ? '#e8584f' : c;
          ctx.fillText(`i=${r.s == null ? '—' : (r.s * 100).toFixed(1).replace('.', ',')} %`, s.x, s.y);
        });
        ctx.fillStyle = c;
      } else if (r.i === 1 || r.L * view.k > 200)
        ovDraw('freon', () => ctx.fillText(`Ф ${ACP[capOf(e)][0]}+${ACP[capOf(e)][1]}`, s.x, s.y));
    }
    if (o.sel || o.hover || view.k > 0.12)
      e.pts.forEach((p, i) => {
        const s = w2s(p);
        ctx.beginPath();
        ctx.arc(s.x, s.y, 2.5, 0, TAU);
        ctx.fill();
        if (o.sel || view.k > 0.2) ctx.fillText(`${fmt(Math.round(zs[i]))}`, s.x + 14, s.y - 6);
      });
    // vertical risers: a circle with a cross
    for (let i = 1; i < e.pts.length; i++)
      if (dist(e.pts[i - 1], e.pts[i]) < 2 && Math.abs(zs[i] - zs[i - 1]) > 5) {
        const s = w2s(e.pts[i]);
        ctx.beginPath();
        ctx.arc(s.x, s.y, 6, 0, TAU);
        ctx.stroke();
        ctx.fillText(zs[i] > zs[i - 1] ? '↑' : '↓', s.x, s.y + 3.5);
      }
    if (e.kind === 'drain' && e.dest === 'trap') {
      const s = w2s(e.pts[e.pts.length - 1]);
      ctx.strokeRect(s.x - 6, s.y - 6, 12, 12);
      ctx.fillText('ГЗ', s.x, s.y - 10);
    }
  }
  ctx.restore();
}

/**
 * The two tubes of a freon line side by side: across the line on its level runs; on an upright piece they stay as on the level run next to it (a line that
 * only goes up inside a wall — along the wall, else the pair would come out of it).
 * @param {object} e freon line
 * @returns {{pp:Array, ins:number, g:number, side:(dx:number,dz:number)=>number[][]}} pp — the tubes (ACP), ins — the insulation, g — half the distance between
 *   the axes, side — the points of the axis moved by dx across the line and by dz up
 */
export function aclPair(e) {
  const pp = pipesOf(e),
    ins = +e.ins || 9,
    zs = aclZ(e),
    pts = e.pts.map((p, i) => [p.x, p.y, zs[i]]);
  const dir = (a, b) => {
    const x = b[0] - a[0],
      y = b[1] - a[1],
      l = Math.hypot(x, y);
    return l < 1 ? null : [x / l, y / l];
  };
  const near = i => {
    for (let k = 1; k < pts.length; k++) {
      const u =
        (i - k >= 0 && dir(pts[i - k], pts[i - k + 1])) || (i + k < pts.length && dir(pts[i + k - 1], pts[i + k]));
      if (u) return u;
    }
    const w = query('wall').find(q => q.a && q.b && dist(segPt(q.a, q.b, e.pts[i]), e.pts[i]) <= q.th / 2);
    const u = w ? nrm(sub(w.b, w.a)) : null;
    return u ? [u.y, -u.x] : [1, 0];
  };
  const D = pts.map((p, i) => dir(pts[Math.max(0, i - 1)], pts[Math.min(pts.length - 1, i + 1)]) || near(i));
  // the end at a unit connected by its drawing: every tube runs on into its own union, the pair does not cross on the way
  const ac = aclAC(e),
    ld = ac && acLead(ac),
    at = q => Math.hypot(q[0] - ld.p.x, q[1] - ld.p.y, q[2] - ld.z) < 30,
    head = !!ld && at(pts[0]),
    tail = !!ld && !head && at(pts[pts.length - 1]),
    sg = head || tail ? acPairSide(ac, D[head ? 0 : D.length - 1]) : 1;
  return {
    pp,
    ins,
    g: (pp[3] / 2 + ins + 3) * sg,
    side: (dx, dz) => {
      const run = pts.map((p, i) => [p[0] - D[i][1] * dx, p[1] + D[i][0] * dx, p[2] + dz]);
      const t = head || tail ? acTail(ac, dx * sg < 0 ? 'liq' : dx * sg > 0 ? 'gas' : 'pwr') : [];
      return tail ? [...run, ...t.reverse()] : [...t, ...run];
    }
  };
}

/* ---------- 3D ---------- */
function aclBuild(e) {
  const mb = MB();
  const zs = aclZ(e);
  const pts = e.pts.map((p, i) => [p.x, p.y, zs[i]]);
  if (pts.length < 2) return [];
  if (e.kind === 'freon') {
    const { pp, ins, g, side } = aclPair(e);
    mb.tag(`Медь ${pp[0]} (жидкость) в изоляции ${ins} мм`);
    mb.sweep(roundPath(side(-g, 0), 110).pts, pp[2] / 2 + ins, ACL_STD.freon, 14);
    mb.tag(`Медь ${pp[1]} (газ) в изоляции ${ins} мм`);
    mb.sweep(roundPath(side(g, 0), 110).pts, pp[3] / 2 + ins, ACL_STD.freon, 14);
    if (e.cable) {
      mb.tag('Кабель межблочный');
      mb.sweep(roundPath(side(0, Math.abs(g) + 6), 110).pts, 5, '#3d4248', 10);
    }
    mb.tag('Медь (вальцовка у блоков)');
    const ld = aclAC(e) && acLead(aclAC(e));
    for (const q of [pts[0], pts[pts.length - 1]])
      if (!ld || Math.hypot(q[0] - ld.p.x, q[1] - ld.p.y, q[2] - ld.z) >= 30)
        mb.box(q[0] - 20, q[1] - 20, q[2] - 20, q[0] + 20, q[1] + 20, q[2] + 20, '#c47a3a');
  } else {
    const M = drainOf(e);
    mb.tag(`Дренаж: ${M.n}`);
    mb.sweep(roundPath(pts, 40).pts, M.d / 2, ACL_STD.drain, 12);
    if (e.dest === 'trap') {
      const q = pts[pts.length - 1];
      mb.tag('Гидрозатвор сухой для кондиционера');
      mb.box(q[0] - 55, q[1] - 55, q[2] - 120, q[0] + 55, q[1] + 55, q[2] + 30, '#d9dcdf');
    }
    if (e.dest === 'pump' && !(aclAC(e) && acExact(aclAC(e)))) {
      const q = pts[0];
      mb.tag('Дренажная помпа');
      mb.box(q[0] - 60, q[1] - 40, q[2] - 30, q[0] + 60, q[1] + 40, q[2] + 30, '#f4f5f6');
    }
  }
  return meshGroup(mb.meshes(), { edges: false });
}

XT.acl = {
  net: e => (e.kind === 'drain' ? 'k' : 'vt'),
  layer: 'Кондиционирование',
  prims: e => {
    const r = [];
    for (let i = 0; i < e.pts.length - 1; i++) r.push({ t: 's', a: e.pts[i], b: e.pts[i + 1] });
    return r;
  },
  dist: (e, p) => {
    let m = Infinity;
    for (let i = 0; i < e.pts.length - 1; i++) m = Math.min(m, dist(segPt(e.pts[i], e.pts[i + 1], p), p));
    return Math.max(0, m - 20);
  },
  keys: e => {
    const r = e.pts.map(p => ({ p, k: 'end' }));
    for (let i = 0; i < e.pts.length - 1; i++) r.push({ p: mid(e.pts[i], e.pts[i + 1]), k: 'mid' });
    return r;
  },
  sample: e => e.pts,
  map: (n, e, f) => {
    n.pts = e.pts.map(p => {
      const q = f(p);
      if (p.z != null) q.z = p.z;
      return q;
    });
  },
  grips: (e, set) =>
    e.pts.map((v, i) => ({
      p: v,
      apply: set((n, p) => {
        const z = n.pts[i].z;
        n.pts[i] = P(p.x, p.y);
        if (z != null) n.pts[i].z = z;
      })
    })),
  draw: aclDraw,
  k3: e => [aclZ(e), e.kind === 'freon' ? capOf(e) : 0],
  build3: aclBuild,
  /** The tubes / the drain for the studs of the framed walls. */
  frameBodies: aclFrameBodies,
  group: e => (e.kind === 'drain' ? 'Дренаж кондиционера' : 'Фреонопровод'),
  panel(e) {
    const zs = aclZ(e);
    const runs = aclRuns(e);
    const ac = aclAC(e);
    const vt = `<div class="tblwrap"><table class="mtbl"><thead><tr><th>№</th><th>Участок, мм</th><th>Отметка оси, мм</th>${e.kind === 'drain' ? '<th>Уклон</th>' : ''}</tr></thead><tbody>${e.pts
      .map((p, i) => {
        const r = runs[i - 1];
        return `<tr><td>${i + 1}</td><td class="n">${r ? fmt(Math.round(r.L)) : '—'}</td><td><input type="number" data-x="pts.${i}.z" data-xt="n" value="${p.z != null ? fmt(p.z) : ''}" placeholder="${fmt(Math.round(zs[i]))}" style="width:80px" aria-label="Отметка вершины ${i + 1}"></td>${e.kind === 'drain' ? `<td class="n ${r && r.s != null && r.s < ACL_IMIN - 1e-6 && e.dest !== 'pump' ? 'bad' : ''}">${r ? (r.s == null ? (r.dz > 0 ? '↓ ' + fmt(Math.round(r.dz)) : '↑ ' + fmt(Math.round(-r.dz))) : (r.s * 100).toFixed(1).replace('.', ',') + ' %') : ''}</td>` : ''}</tr>`;
      })
      .join(
        ''
      )}</tbody></table></div><p class="hint">Пустая отметка — ${e.kind === 'drain' ? 'считается по уклону от предыдущей вершины' : 'как у предыдущей вершины'}; вершина с той же точкой и другой отметкой — вертикальный участок.</p>`;
    const head =
      e.kind === 'drain'
        ? [
            ['Материал', 'mat', 's', Object.entries(ACL_DRAIN).map(([k, v]) => [k, v.n])],
            ['Уклон (доля, 0,02 = 2 см/м)', 'slope', 'n', '0.005'],
            ['Отметка начала, мм', 'z', 'n'],
            ['Куда', 'dest', 's', Object.entries(ACL_DEST)]
          ]
        : [
            ...(ac
              ? []
              : [['Мощность блока, кВт', 'cap', 's', [2.5, 3.5, 5, 7].map(c => [c, String(c).replace('.', ',')])]]),
            [
              'Изоляция, мм',
              'ins',
              's',
              [
                [6, '6'],
                [9, '9'],
                [13, '13']
              ]
            ],
            ['Межблочный кабель в трассе', 'cable', 'b'],
            ['Отметка начала, мм', 'z', 'n']
          ];
    return xGroups(e, [
      [
        e.kind === 'drain' ? 'Дренаж конденсата' : 'Фреонопровод',
        `${(aclLen(e) / 1000).toFixed(2).replace('.', ',')} м`,
        `${ac ? cR('Блок', esc(`${ac.name || 'К'} · ${ACK[ac.kind]}`)) : cR('Блок', 'не привязан')}${e.kind === 'freon' ? cR('Медь', `${pipesOf(e)[0]} + ${pipesOf(e)[1]}`) : cR('Мин. уклон', `${(aclMinSlope(e) * 100).toFixed(1).replace('.', ',')} % (норма ≥ 1 %, лучше 2–3 %)`)}` +
          xRows(e, head) +
          (e.kind === 'drain'
            ? `<dt></dt><dd><button class="btn" data-xa="aclre">Пересчитать отметки по уклону</button></dd>`
            : '')
      ],
      ['Вершины и отметки', `${e.pts.length}`, vt],
      [
        'Проверки',
        '',
        aclChecks(e)
          .map(([l, m]) => `<dt></dt><dd class="${l}">${esc(m)}</dd>`)
          .join('') || cR('Нормы', '✓')
      ]
    ]);
  },
  onSet(e, p, v) {
    const m = /^pts\.(\d+)\.z$/.exec(p);
    if (m && !(typeof v === 'number' && isFinite(v))) delete e.pts[+m[1]].z;
    if (p === 'z' && e.pts[0]) delete e.pts[0].z;
  },
  action(e, a) {
    pushUndo();
    if (a === 'aclre') {
      for (let i = 1; i < e.pts.length; i++) if (dist(e.pts[i - 1], e.pts[i]) > 1) delete e.pts[i].z;
      if (e.pts[0]) delete e.pts[0].z;
    }
    changed();
  },
  fields: e => [],
  spec(e, put) {
    const S_ = 'Кондиционирование';
    const L = aclLen(e) / 1000;
    const add_ = (k, o, q) =>
      put(S_, k, o, r => {
        r.q = Math.round((r.q + q) * 10) / 10;
        r.ids.push(e.id);
      });
    const wc = wallsCrossed(e);
    if (e.kind === 'freon') {
      const pp = ACP[capOf(e)],
        Lb = Math.ceil((L * 1.1 + 0.5) * 10) / 10,
        ins = +e.ins || 9;
      add_('aclcu' + pp[0], { name: `Труба медная отожжённая ${pp[0]} (жидкость), м`, u: 'м' }, Lb);
      add_('aclcu' + pp[1], { name: `Труба медная отожжённая ${pp[1]} (газ), м`, u: 'м' }, Lb);
      add_('aclin' + pp[0] + ins, { name: `Изоляция K-Flex ${ins} мм под ${pp[0]}, м`, u: 'м' }, Lb);
      add_('aclin' + pp[1] + ins, { name: `Изоляция K-Flex ${ins} мм под ${pp[1]}, м`, u: 'м' }, Lb);
      if (e.cable) add_('aclcb', { name: 'Кабель межблочный ВВГнг(А)-LS 4×1,5, м', u: 'м' }, Lb + 1);
      add_('aclnut', { name: 'Гайка вальцовочная (комплект на трассу)', u: 'компл' }, 1);
      add_('acltape', { name: 'Лента виниловая армированная, рулон', u: 'шт' }, Math.max(1, Math.ceil(L / 8)));
      add_('aclclamp', { name: 'Хомут/клипса для трассы (шаг 1 м)', u: 'шт' }, Math.ceil(L) + 1);
      if (L > 5)
        add_('aclgas', { name: 'Дозаправка хладагентом, г', u: 'г' }, Math.round((L - 5) * (capOf(e) >= 5 ? 30 : 20)));
      const zs = aclZ(e),
        rise = zs[zs.length - 1] - zs[0];
      if (rise > 5000) add_('acloil', { name: `Маслоподъёмная петля ${pp[1]}`, u: 'шт' }, Math.floor(rise / 5000));
      if (wc) add_('aclsl', { name: 'Гильза для прохода трассы через стену Ø50–63', u: 'шт' }, wc);
    } else {
      const M = drainOf(e);
      add_('acldr' + (e.mat || 'hose16'), { name: `${M.n}, м`, u: 'м' }, Math.ceil(L * 1.1 * 10) / 10);
      if (e.mat !== 'hose16') add_('acldrel' + M.d, { name: `Отвод/угол дренажный Ø${M.d}`, u: 'шт' }, bends(e));
      add_('acldrcl' + M.d, { name: `Клипса для трубы Ø${M.d} (шаг 0,5 м)`, u: 'шт' }, Math.ceil(L / 0.5) + 1);
      if (e.dest === 'trap')
        add_('acltrap', { name: 'Гидрозатвор сухой для дренажа кондиционера (HL138)', u: 'шт' }, 1);
      if (e.dest === 'sewer') add_('acltee', { name: 'Тройник канализационный с переходом под дренаж', u: 'шт' }, 1);
      if (e.dest === 'pump') add_('aclpump', { name: 'Дренажная помпа', u: 'шт' }, 1);
      if (wc) add_('acldsl', { name: `Гильза для прохода дренажа Ø${M.d + 10}`, u: 'шт' }, wc);
    }
  }
};

/* ---------- command: ФРЕОН / ДРЕНАЖ ---------- */
function nearAC(p) {
  let best = null,
    bd = 900;
  for (const a of S.ents)
    if (a.type === 'ac') {
      const d = dist(a.p, p);
      if (d < bd) {
        bd = d;
        best = a;
      }
    }
  return best;
}
function mkAcl(kind0) {
  const kind = kind0 || mkAcl.k || 'freon';
  const pts = [];
  let ac = null,
    z = mkAcl.z ?? (S.ceil || 2700) - 150,
    slope = mkAcl.sl ?? ACL_IREC,
    ask = null,
    dest = kind === 'drain' ? 'trap' : null;
  const cur = () => ({
    type: 'acl',
    kind,
    ac: ac ? ac.id : null,
    pts: pts.slice(),
    z,
    slope,
    mat: 'hose16',
    dest,
    cable: true,
    ins: 9
  });
  const lastZ = () => {
    const zs = aclZ(cur());
    return zs[zs.length - 1];
  };
  const make = () => addEnt({ ...cur(), layer: ensureLayer('Кондиционирование') });
  return {
    name: 'acl',
    base: () => pts[pts.length - 1] || null,
    prompt: () =>
      ask === 'z'
        ? `Отметка оси <${fmt(z)}>:`
        : ask === 'i'
          ? `Уклон, доля (0,02 = 2 %) <${slope}>:`
          : ask === 'v'
            ? `Вертикальный участок: отметка после него <${fmt(Math.round(lastZ()))}>:`
            : !pts.length
              ? `${kind === 'drain' ? 'Дренаж' : 'Фреонопровод'}: начало — щелчок у кондиционера (выход трассы) или любая точка [Высота${kind === 'drain' ? '/Уклон' : ''}]:`
              : `Следующая точка (ось +${fmt(Math.round(lastZ()))}${kind === 'drain' ? `, i=${(slope * 100).toFixed(1).replace('.', ',')} %` : ''}) [Подъём/Высота${kind === 'drain' ? '/Уклон/Гидрозатвор/Фасад/Помпа' : ''}/Отменить], Enter — конец:`,
    hasValue: () => !!ask,
    onValue(v) {
      if (ask === 'z') {
        z = mkAcl.z = v;
        if (pts[0]) pts[0].z = v;
      }
      if (ask === 'i') slope = mkAcl.sl = v > 0.5 ? v / 100 : v;
      if (ask === 'v' && pts.length) {
        const l = pts[pts.length - 1],
          q = P(l.x, l.y);
        q.z = v;
        pts.push(q);
      }
      ask = null;
    },
    onInput(s) {
      if (kw(s, 'в', 'высота', 'z')) return !!(ask = 'z');
      if (kw(s, 'у', 'уклон', 'i')) return !!(ask = 'i');
      if (pts.length && kw(s, 'п', 'подъём', 'подъем', 'опуск', 'v')) return !!(ask = 'v');
      if (kind === 'drain' && kw(s, 'г', 'гидрозатвор')) return !!(dest = 'trap');
      if (kind === 'drain' && kw(s, 'ф', 'фасад')) return !!(dest = 'facade');
      if (kind === 'drain' && kw(s, 'н', 'помпа')) return !!(dest = 'pump');
      if (pts.length && kw(s, 'о', 'отменить', 'u')) {
        pts.pop();
        return true;
      }
      return false;
    },
    onPoint(p) {
      if (ask) return;
      if (!pts.length) {
        const a = nearAC(p);
        if (a) {
          ac = a;
          const Pt = acPorts(a)[kind];
          z = Pt.z;
          const q = P(Pt.p.x, Pt.p.y);
          q.z = Pt.z;
          pts.push(q);
          log(`Трасса от ${a.name || 'кондиционера'}: выход на отметке ${fmt(Math.round(Pt.z))}`);
          return;
        }
        const q = P(p.x, p.y);
        q.z = z;
        pts.push(q);
        return;
      }
      if (kind === 'freon' && ac) {
        const o = acPorts(ac).out;
        if (o && dist(o.p, p) < 500) {
          const q = P(o.p.x, o.p.y);
          q.z = o.z;
          pts.push(q);
          make();
          return 'end';
        }
      }
      pts.push(P(p.x, p.y));
    },
    onEnter() {
      if (pts.length >= 2) make();
      return 'end';
    },
    preview(c) {
      if (pts.length) drawEnt({ ...cur(), pts: [...pts, P(c.x, c.y)] }, 'ghost');
    }
  };
}
defineTools({
  acfreon: {
    command: { t: 'ФРЕОН', m: () => mkAcl('freon'), a: ['фреон', 'фреонопровод', 'freon', 'медь'] },
    title: 'Трасса фреона · ФРЕОН',
    icon: '<path d="M3 6h9a3 3 0 0 1 3 3v8M3 9h8a1 1 0 0 1 1 1v7"/>',
    help: 'Фреонопровод: щелчок у кондиционера — трасса начнётся от его выхода; точки поворота; «Подъём» — вертикальный участок; щелчок у наружного блока завершает.'
  },
  acdrain: {
    command: { t: 'ДРЕНАЖ', m: () => mkAcl('drain'), a: ['дренаж', 'конденсат'] },
    title: 'Дренаж конденсата · ДРЕНАЖ',
    icon: '<path d="M3 5l14 4M10 7v8"/><path d="M8 13l2 3 2-3"/>',
    help: 'Дренаж: от выхода блока с уклоном (по умолчанию 2 %); отметки вершин считаются сами, контруклон и уклон меньше 1 % подсвечиваются. Конец — гидрозатвор, фасад или помпа.'
  }
});
