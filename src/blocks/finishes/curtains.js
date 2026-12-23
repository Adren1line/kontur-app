/**
 * blocks/finishes/curtains
 *
 * Curtain rails: hidden in a ceiling niche (plasterboard) or in a stretch ceiling, ceiling plastic or aluminium
 * rails, wall rods on brackets, wall profile rails, motorised rails; 1–3 rows. Optional drapes (main curtain and
 * tulle, open or closed) for the look of the room. A click near a window places the rail over the window with an
 * overhang on both sides; two points — anywhere along a wall. Specification: rail bars, fasteners / brackets,
 * runners, end caps, the niche, the motor, the fabric.
 */
import { S, ensureLayer, view } from '../../core/document.js';
import { TFONT, ctx } from '../../core/env.js';
import { P, add, ang, dist, dot, fmt, fmtNum, mid, mul, nrm, segPt, sub } from '../../core/geom.js';
import { addEnt } from '../../core/history.js';
import { MB, extrude } from '../../core/mesh.js';
import { XT } from '../../core/xt.js';
import { wallInfo } from '../building/index.js';
import { holdBuild, spanTop } from '../building/slabs/z-limit.js';
import { defineTools } from '../commands/index.js';
import { nearestWallFace } from '../electrical/index.js';
import { log, xGroups } from '../uikit/index.js';
import { captionBoxRot, pathPoly, w2s } from '../view2d/index.js';
import { meshGroup, sweepProfile } from '../view3d/index.js';
import { ceilNicheTaken } from './ceiling-edges.js';
import { fgCut, fgInfoHtml, fgLed, fgLit, fgProf, fgSpec } from './fergipps.js';

/** Kinds of rails: name, where it hangs, row gap, profile size, standard bar lengths (mm). */
var CRK = {
  niche: {
    n: 'Скрытый в нише потолка (ГКЛ)',
    ceil: true,
    niche: 'gkl',
    gap: 60,
    w: 22,
    h: 24,
    bars: [6000],
    cut: true
  },
  stretch: {
    n: 'Скрытый в натяжном потолке (ПК-14 / ПК-15)',
    ceil: true,
    niche: 'stretch',
    gap: 45,
    w: 22,
    h: 24,
    bars: [6000],
    cut: true
  },
  ceil_pl: {
    n: 'Потолочный пластиковый (шина)',
    ceil: true,
    gap: 25,
    w: 0,
    h: 16,
    bars: [2000, 2400, 3000, 3600, 4000]
  },
  ceil_al: { n: 'Потолочный алюминиевый профильный', ceil: true, gap: 40, w: 22, h: 22, bars: [6000], cut: true },
  electric: {
    n: 'Электрокарниз потолочный (с мотором)',
    ceil: true,
    gap: 60,
    w: 34,
    h: 32,
    bars: [6000],
    cut: true,
    motor: true
  },
  wall_rod: {
    n: 'Настенный штанговый (круглая штанга)',
    wall: true,
    rod: true,
    gap: 70,
    w: 22,
    h: 22,
    bars: [1600, 2000, 2400, 3000, 3600, 4000]
  },
  wall_prof: {
    n: 'Настенный профильный на кронштейнах',
    wall: true,
    gap: 50,
    w: 20,
    h: 30,
    bars: [2000, 2400, 3000, 3600, 4000]
  },
  // rails of Fergipps: the section, the place of the rows, the slot in the ceiling and the bar are the library's (fergipps.js); `off` is the axis of the profile
  fg_ok40: {
    n: 'Скрытый карниз Fergipps ОК40 (щель 6 мм)',
    ceil: true,
    prof: 'fg_ok40',
    gap: 26,
    w: 22,
    h: 0,
    bars: [2000]
  },
  fg_sk60: {
    n: 'Скрытый карниз Fergipps СК60, 2 ряда, подсветка',
    ceil: true,
    prof: 'fg_sk60',
    gap: 26,
    w: 22,
    h: 0,
    bars: [2000]
  },
  fg_m02: {
    n: 'Модульный карниз Fergipps М02 + 2×Б01 в потолке, 2 ряда',
    ceil: true,
    prof: 'fg_m02-mid',
    gap: 30,
    w: 22,
    h: 0,
    bars: [2000]
  },
  fg_m02w: {
    n: 'Модульный карниз Fergipps М02 + Б01 у стены, 2 ряда',
    ceil: true,
    prof: 'fg_m02-wall',
    gap: 30,
    w: 22,
    h: 0,
    bars: [2000]
  }
};
/** The library section of a rail (Fergipps), or null for the rails of the program. */
const crFg = e => {
  const K = CRK[e.kind];
  return K && K.prof ? fgProf(K) : null;
};
/** The axis of the library section from the wall face, mm: at a wall — the wall itself, else `off`, not closer than the profile fits. */
const crFgOff = (e, p) => (p.mid ? Math.max(p.bb[1] + 2, +e.off || 0) : 0);
const CR_NICHE_D = 100;

function crU(e) {
  const L = dist(e.a, e.b) || 1;
  const u = mul(sub(e.b, e.a), 1 / L);
  return { L, u, n: P(-u.y, u.x) }; // n — into the room (on the left of a→b)
}
/** Axis offsets of the rows from the wall face. */
function crRows(e) {
  const K = CRK[e.kind] || CRK.ceil_pl;
  const fg = crFg(e);
  if (fg) return fg.rows.map(r => crFgOff(e, fg) + r);
  const g = +e.gap || K.gap;
  return Array.from({ length: Math.max(1, Math.min(3, e.rows | 0 || 1)) }, (_, i) => (+e.off || 0) + i * g);
}
/** Y of the bottom of the runner grooves of a library section, mm down from the sheet (negative — above it). */
const crFgRail = p => ({ ok40: 0, sk60: -54.48, 'm02-mid': -57.28, 'm02-wall': -57.28 })[p.art] || 0;
/** Height of the rail top: the ceiling plane, the top of the niche, or the rod axis on the wall. */
function crZ(e) {
  const K = CRK[e.kind] || CRK.ceil_pl;
  // a library rail: the bottom of the grooves for the runners
  if (K.prof) return (+e.ceil || S.ceil) - crFgRail(crFg(e));
  if (K.niche) return (+e.ceil || S.ceil) + CR_NICHE_D;
  return +e.z || (K.ceil ? S.ceil : S.ceil - 150);
}
/** Width of the niche (the rails plus 40 mm on the room side). */
function crNicheW(e) {
  const r = crRows(e);
  return r[r.length - 1] + 40;
}
/** Depth of the niche above the ceiling plane, mm (the board of the niche rises by it). */
function crNicheD(e) {
  return +e.nicheD > 0 ? +e.nicheD : CR_NICHE_D;
}
/** Bars of rail of one row for length L: [{len, n}], joints. */
function crBars(K, L) {
  if (K.cut) {
    const n = Math.ceil(L / K.bars[0]);
    return { txt: `${(L / 1000).toFixed(2).replace('.', ',')} м (нарезка)`, joints: n - 1, n, m: L / 1000 };
  }
  const b = K.bars.find(x => x >= L);
  if (b) return { txt: `${(b / 1000).toFixed(1).replace('.', ',')} м`, joints: 0, n: 1, m: b / 1000 };
  const mx = K.bars[K.bars.length - 1];
  const n = Math.ceil(L / mx);
  return {
    txt: `${n} × ${(mx / 1000).toFixed(1).replace('.', ',')} м со стыком`,
    joints: n - 1,
    n,
    m: (n * mx) / 1000
  };
}
/** Fasteners: ceiling — every ≤ 500 mm, wall brackets — every ≤ 1200 mm (one bracket carries all rows). */
function crFix(e) {
  const K = CRK[e.kind] || CRK.ceil_pl;
  const L = crU(e).L;
  if (K.wall) return Math.max(2, Math.ceil(L / 1200) + 1);
  return Math.ceil(L / 500) + 1;
}

/**
 * The caption of a curtain rod on the plan (text, screen point, angle, font), or null when the rod is too short on the screen:
 * the draw and the hook labelBox take it from here.
 * @param {object} e curtain
 * @returns {{t:string,s:{x:number,y:number},an:number,font:string}|null}
 */
function crCaption(e) {
  const K = CRK[e.kind] || CRK.ceil_pl;
  const { u, n, L } = crU(e);
  if (!(view.k * L > 90)) return null;
  const rr = crRows(e);
  let an = -ang(u);
  if (an > Math.PI / 2) an -= Math.PI;
  if (an < -Math.PI / 2) an += Math.PI;
  return {
    t: `Карниз ${K.n.split(' ')[0].toLowerCase()}, ${rr.length} ряд. · ${fmtNum(L / 1000, 2)} м`,
    s: w2s(add(mid(e.a, e.b), mul(n, rr[rr.length - 1] + 40))),
    an,
    font: `10px ${TFONT}`
  };
}
XT.curtain = {
  /** The top of a rail / the axis of a rod (`z`): not above the underside of the finished ceiling (a ceiling rail sits on it); the plane of the niche (`ceil`): the niche under the slab. */
  zLim: (e, k) => {
    const K = CRK[e.kind] || CRK.ceil_pl;
    const p = mid(e.a, e.b);
    if (K.prof) return k === 'ceil' ? { hi: spanTop(p) + crFg(e).bb[2], why: 'низа плиты' } : null;
    if (K.niche) return k === 'ceil' ? { hi: spanTop(p) - CR_NICHE_D, why: 'низа плиты' } : null;
    return k === 'z' ? { hi: spanTop(p, { fin: true }), why: 'чистового потолка' } : null;
  },
  layer: 'Отделка',
  // a rail hidden in a niche (plasterboard) or in a stretch ceiling: every ceiling it touches stops at the niche
  cut: (e, where) => {
    const K = CRK[e.kind] || CRK.ceil_pl;
    const fg = where === 'ceil' ? crFg(e) : null;
    if (fg) {
      const o = crFgOff(e, fg);
      return fgCut(
        [e.a, e.b].map(q => add(q, mul(crU(e).n, o))),
        fg,
        -1
      );
    }
    if (where !== 'ceil' || !K.niche) return null;
    const { u, n } = crU(e);
    const w = crNicheW(e);
    const a = sub(e.a, mul(u, 5)),
      b = add(e.b, mul(u, 5));
    return [sub(a, mul(n, 30)), sub(b, mul(n, 30)), add(b, mul(n, w)), add(a, mul(n, w))];
  },
  // the niche has its own frame: edge track, hangers, a board of the niche depth (ceilings read it, see ceilFrameEdges)
  cutFrame: (e, where) => {
    const K = CRK[e.kind] || CRK.ceil_pl;
    if (where === 'ceil' && K.prof) return { depth: 0, kind: 'prof' };
    return where === 'ceil' && K.niche ? { depth: crNicheD(e), kind: K.niche } : null;
  },
  prims: e => [{ t: 's', a: e.a, b: e.b }],
  dist: (e, p) => dist(segPt(e.a, e.b, p), p) - 20,
  keys: e => [
    { p: e.a, k: 'end' },
    { p: e.b, k: 'end' },
    { p: mid(e.a, e.b), k: 'mid' }
  ],
  sample: e => [e.a, e.b],
  map: (n, e, f) => {
    n.a = f(e.a);
    n.b = f(e.b);
  },
  grips: (e, set) => [
    { p: e.a, apply: set((n, p) => (n.a = p)) },
    { p: e.b, apply: set((n, p) => (n.b = p)) }
  ],
  /** the screen box of the caption of the rod */
  labelBox: e => {
    const T = crCaption(e);
    return T ? captionBoxRot(T.t, T.s, T.font, T.an) : null;
  },
  draw(e, color, o, ghost, col) {
    const K = CRK[e.kind] || CRK.ceil_pl;
    const { u, n } = crU(e);
    ctx.save();
    ctx.strokeStyle = ghost ? '#8aa' : col;
    ctx.lineWidth = o.hover ? 2 : 1.2;
    ctx.setLineDash(K.ceil ? [7, 4] : []);
    for (const r of crRows(e)) {
      pathPoly([add(e.a, mul(n, r)), add(e.b, mul(n, r))], false);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    // end caps / finials
    const rr = crRows(e);
    for (const p of [e.a, e.b]) {
      pathPoly([add(p, mul(n, rr[0] - 15)), add(p, mul(n, rr[rr.length - 1] + 15))], false);
      ctx.stroke();
    }
    if (K.niche) {
      ctx.setLineDash([2, 3]);
      const w = crNicheW(e);
      pathPoly([e.a, add(e.a, mul(n, w)), add(e.b, mul(n, w)), e.b], false);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    const T = crCaption(e);
    if (!ghost && T) {
      ctx.translate(T.s.x, T.s.y);
      ctx.rotate(T.an);
      ctx.font = T.font;
      ctx.textAlign = 'center';
      ctx.fillStyle = col;
      ctx.fillText(T.t, 0, 0);
    }
    ctx.restore();
  },
  k3: e => [S.ceil, JSON.stringify(e), ceilNicheTaken(e.id), crFg(e) ? fgLit(e) : 0],
  /** The strip in the groove of a library section with lighting (СК60, Б01): the tool «Подсветка» puts it there. */
  ledSegs: e => {
    const p = crFg(e);
    if (!p || !p.led.length) return null;
    const z = +e.ceil || S.ceil;
    return fgLed([e.a, e.b], p, -1, crFgOff(e, p), Y => z - Y);
  },
  build3(e) {
    const K = CRK[e.kind] || CRK.ceil_pl;
    const { L, u, n } = crU(e);
    const mb = MB();
    const z = crZ(e);
    const rows = crRows(e);
    const at = (s, o, zz) => {
      const p = add(add(e.a, mul(u, s)), mul(n, o));
      return [p.x, p.y, zz];
    };
    const col = e.rcol || (K.wall && K.rod ? '#2f3236' : '#e9ebee');
    // the niche: a board on the room side from the ceiling plane up to the niche top, the top of the niche
    if (K.niche) {
      const w = crNicheW(e);
      const c0 = +e.ceil || S.ceil;
      // a plasterboard ceiling that is cut by the niche draws its board itself (ceilBoards); here only when none does
      if (K.niche === 'stretch' || !ceilNicheTaken(e.id)) {
        mb.tag(K.niche === 'gkl' ? 'Ниша ГКЛ под карниз' : 'Профиль скрытого карниза ПК-14 (натяжной потолок)');
        mb.obox(at(0, w + 6, c0 - 10), at(L, w + 6, c0 - 10), 12.5, 20, K.niche === 'gkl' ? '#f4f3ef' : '#d9dde1');
        for (let zz = c0; zz < z; zz += 25) mb.obox(at(0, w + 6, zz), at(L, w + 6, zz), 12.5, 25, '#f4f3ef');
      }
      mb.tag('Тень ниши');
      mb.obox(at(0, w / 2, z + 3), at(L, w / 2, z + 3), w, 6, '#3c3f44');
    }
    mb.tag(K.n);
    const ext = (sec, s0, s1, c_) => extrude(mb, (ss, o, zz) => at(ss, o, zz), sec, s0, s1, c_);
    // runners / rings: along the rail, a little denser where the drapes gather at the ends
    const stations = () => {
      const st = [];
      const n = Math.max(6, Math.round(L / 110));
      for (let i = 0; i < n; i++) st.push(20 + ((L - 40) * i) / (n - 1));
      return st;
    };
    const fg = crFg(e);
    if (fg) {
      const zc = +e.ceil || S.ceil,
        dx = crFgOff(e, fg),
        lit = fgLit(e);
      const m2 = MB((a, b, c) => [a, c, b]);
      const put = (pts, c_) =>
        sweepProfile(
          m2,
          pts.map(([x, y]) => [-(x + dx), y]),
          c_,
          [e.a, e.b],
          Y => zc - Y
        );
      m2.tag(fg.name);
      put(fg.pts, e.rcol || fg.color);
      for (const q of fg.parts) {
        m2.tag(fg.name + (q.n ? ' · ' + q.n : ''));
        put(q.pts, q.dif && lit ? '#fff3c4' : q.color || e.rcol || fg.color);
      }
      for (const m of m2.meshes()) {
        mb.tag(m.tag);
        mb.raw(m.color, m.op, m.pos);
      }
      mb.tag('Бегунки с крючками');
      mb.lod('n');
      for (const r of rows)
        for (const s_ of stations()) {
          mb.obox(at(s_ - 5, r, z + 3), at(s_ + 5, r, z + 3), 10, 2.4, '#eef0f1');
          mb.tube(at(s_, r, z + 2), at(s_, r, z - 6), 2.2, '#eef0f1', 8);
          mb.sweep(
            [at(s_, r, z - 6), at(s_, r, z - 14), at(s_ + 3, r, z - 19), at(s_ + 6, r, z - 15)],
            1.1,
            '#aeb3b8',
            8
          );
        }
      mb.lod('');
    } else if (K.rod) {
      const rr = (e.rd || 25) / 2;
      mb.smooth(true);
      for (const r of rows) mb.tube(at(-50, r, z), at(L + 50, r, z), rr, col, 18);
      mb.tag('Наконечники');
      for (const r of rows)
        for (const sg of [-1, 1]) {
          const s0 = sg < 0 ? -50 : L + 50;
          const P_ = (d, rad) => [at(s0 + sg * d, r, z), rad];
          const prof = [
            P_(0, rr + 3),
            P_(6, rr + 3),
            P_(10, rr - 2),
            P_(16, rr + 4),
            P_(34, rr + 9),
            P_(52, rr + 6),
            P_(62, 3)
          ];
          mb.sweep(
            prof.map(q => q[0]),
            prof.map(q => q[1]),
            col,
            18
          );
        }
      mb.tag('Кронштейны');
      const nb = crFix(e);
      const rl = rows[rows.length - 1];
      for (let i = 0; i < nb; i++) {
        const s_ = nb === 1 ? L / 2 : 60 + ((L - 120) * i) / (nb - 1);
        // round wall flange, the arm, a holder ring round each rod
        mb.sweep([at(s_, 0, z), at(s_, 8, z)], 30, col, 24);
        mb.sweep([at(s_, 8, z), at(s_, 14, z)], [22, 14], col, 20);
        mb.tube(at(s_, 14, z), at(s_, rl, z), 6, col, 12);
        for (const r of rows) mb.sweep([at(s_ - 9, r, z), at(s_ + 9, r, z)], rr + 3, col, 18);
      }
      mb.tag('Кольца с крючками');
      mb.lod('n');
      for (const r of rows)
        for (const s_ of stations()) {
          const q0 = at(s_ - 3, r, z),
            q1 = at(s_ + 3, r, z);
          mb.sweep([q0, q1], rr + 5, col, 16);
          mb.tube(at(s_, r, z - rr - 5), at(s_, r, z - rr - 16), 1.6, '#9aa1a9', 8);
        }
      mb.lod('');
      mb.smooth(false);
    } else if (!K.w) {
      // a one-piece plastic ceiling rail: a band with a T-slot under each row, decorative end caps, runners with hooks
      const o0 = rows[0] - 13,
        o1 = rows[rows.length - 1] + 13,
        h = K.h;
      ext(
        [
          [o0, z],
          [o1, z],
          [o1, z - h + 3],
          [o1 - 3, z - h],
          [o0 + 3, z - h],
          [o0, z - h + 3]
        ],
        0,
        L,
        col
      );
      mb.tag('Пазы под бегунки');
      for (const r of rows)
        ext(
          [
            [r - 3, z - h - 0.5],
            [r + 3, z - h - 0.5],
            [r + 3, z - h + 6],
            [r - 3, z - h + 6]
          ],
          2,
          L - 2,
          '#b9bdc1'
        );
      mb.tag('Заглушки торцевые');
      mb.smooth(true);
      for (const s_ of [-8, L]) {
        const A = at(s_, o0 - 3, z - h - 3),
          B = at(s_ + 8, o1 + 3, z);
        mb.rbox(
          Math.min(A[0], B[0]),
          Math.min(A[1], B[1]),
          A[2],
          Math.max(A[0], B[0]),
          Math.max(A[1], B[1]),
          B[2],
          3,
          col,
          2
        );
      }
      mb.smooth(false);
      mb.tag('Бегунки с крючками');
      mb.lod('n');
      for (const r of rows)
        for (const s_ of stations()) {
          mb.obox(at(s_ - 5, r, z - h - 2), at(s_ + 5, r, z - h - 2), 7, 5, '#f2f3f4');
          mb.sweep(
            [at(s_, r, z - h - 4), at(s_, r, z - h - 12), at(s_ + 3, r, z - h - 17), at(s_ + 6, r, z - h - 13)],
            1.2,
            '#c9cdd1',
            8
          );
        }
      mb.lod('');
    } else {
      // aluminium C-profile rails (in a niche, in a stretch ceiling, on the ceiling, motorised; on wall brackets)
      const w = K.w,
        h = K.h,
        t = 1.6;
      for (const r of rows) {
        const L0 = r - w / 2,
          R0 = r + w / 2,
          zt = z - (K.wall ? 0 : 0);
        // top web, the side walls, the lips forming the slot
        ext(
          [
            [L0, zt],
            [R0, zt],
            [R0, zt - t],
            [L0, zt - t]
          ],
          0,
          L,
          col
        );
        ext(
          [
            [L0, zt - t],
            [L0 + t, zt - t],
            [L0 + t, zt - h],
            [L0, zt - h + 1]
          ],
          0,
          L,
          col
        );
        ext(
          [
            [R0 - t, zt - t],
            [R0, zt - t],
            [R0, zt - h + 1],
            [R0 - t, zt - h]
          ],
          0,
          L,
          col
        );
        ext(
          [
            [L0, zt - h + t],
            [r - 3.5, zt - h + t],
            [r - 3.5, zt - h],
            [L0 + 1, zt - h]
          ],
          0,
          L,
          col
        );
        ext(
          [
            [r + 3.5, zt - h + t],
            [R0, zt - h + t],
            [R0 - 1, zt - h],
            [r + 3.5, zt - h]
          ],
          0,
          L,
          col
        );
        mb.tag('Заглушки профиля');
        for (const s_ of [-3, L])
          ext(
            [
              [L0 - 0.5, zt + 0.5],
              [R0 + 0.5, zt + 0.5],
              [R0 + 0.5, zt - h - 0.5],
              [L0 - 0.5, zt - h - 0.5]
            ],
            s_,
            s_ + 3,
            '#3a3d41'
          );
        mb.tag('Бегунки с крючками');
        mb.lod('n');
        for (const s_ of stations()) {
          mb.obox(at(s_ - 6, r, zt - h + 4), at(s_ + 6, r, zt - h + 4), w - 5, h - 7, '#eef0f1');
          mb.tube(at(s_, r, zt - h + 1), at(s_, r, zt - h - 5), 2.4, '#eef0f1', 8);
          mb.sweep(
            [at(s_, r, zt - h - 5), at(s_, r, zt - h - 13), at(s_ + 3, r, zt - h - 18), at(s_ + 6, r, zt - h - 14)],
            1.1,
            '#aeb3b8',
            8
          );
        }
        mb.lod('');
        mb.tag(K.n);
        if (K.wall) {
          mb.tag('Кронштейны');
          const nb = crFix(e);
          for (let i = 0; i < nb; i++) {
            const s_ = nb === 1 ? L / 2 : 60 + ((L - 120) * i) / (nb - 1);
            // wall plate, the arm along the top of the rail, the clip
            const A = at(s_ - 15, 0, zt - 30),
              B = at(s_ + 15, 6, zt + 30);
            mb.rbox(
              Math.min(A[0], B[0]),
              Math.min(A[1], B[1]),
              A[2],
              Math.max(A[0], B[0]),
              Math.max(A[1], B[1]),
              B[2],
              3,
              '#9aa1a8',
              2
            );
            mb.obox(at(s_, 6, zt + 5), at(s_, R0 + 4, zt + 5), 12, 10, '#9aa1a8');
            mb.obox(at(s_, r, zt + 1.5), at(s_, r, zt + 1.5), w + 6, 3, '#9aa1a8');
          }
          mb.tag(K.n);
        } else {
          mb.tag('Крепёж к потолку');
          mb.lod('n');
          const nf = crFix(e);
          for (let i = 0; i < nf; i++) {
            const s_ = 30 + ((L - 60) * i) / Math.max(1, nf - 1);
            mb.tube(at(s_, r, zt - t), at(s_, r, zt - t - 3), 3.5, '#9aa1a9', 10);
          }
          mb.lod('');
          mb.tag(K.n);
        }
      }
    }
    if (K.motor) {
      mb.tag('Электропривод');
      mb.smooth(true);
      const o = (rows[0] + rows[rows.length - 1]) / 2;
      // the gear head at the end of the rail and the motor lying along it
      const A = at(-70, rows[0] - 18, z - 60),
        B = at(-4, rows[rows.length - 1] + 18, z);
      mb.rbox(
        Math.min(A[0], B[0]),
        Math.min(A[1], B[1]),
        A[2],
        Math.max(A[0], B[0]),
        Math.max(A[1], B[1]),
        B[2],
        8,
        '#e9ebee',
        3
      );
      mb.sweep([at(-70, o, z - 34), at(-300, o, z - 34)], 24, '#e9ebee', 24);
      mb.sweep([at(-300, o, z - 34), at(-306, o, z - 34)], [24, 10], '#c9ced3', 24);
      mb.lod('n');
      mb.sweep([at(-306, o, z - 34), at(-322, o, z - 34)], 4, '#3a3d41', 10);
      mb.lod('');
      mb.smooth(false);
    }
    // drapes
    if (e.drape) {
      const zTop = z - (K.prof ? 14 : K.niche ? CR_NICHE_D + 10 : K.rod ? 0 : K.h + 6);
      const zBot = 15;
      const leaves = (r, amp, lam, colr, op, open) => {
        const segs = [];
        if (open > 0.02) {
          const lw = (L / 2) * (1 - open) + 140;
          segs.push([-40, lw], [L + 40 - lw, L + 40]);
        } else segs.push([-40, L + 40]);
        for (const [s0, s1] of segs) {
          const N = Math.max(8, Math.ceil((s1 - s0) / 20));
          const col_ = [];
          for (let i = 0; i <= N; i++) {
            const s = s0 + ((s1 - s0) * i) / N;
            const o = r + amp * Math.sin(((s - s0) / lam) * Math.PI * 2);
            col_.push([at(s, o, zTop), at(s, o, zBot)]);
          }
          for (let i = 0; i < N; i++) {
            const [a1, a2] = col_[i],
              [b1, b2] = col_[i + 1];
            mb.tri3(colr, a1, b1, b2, op);
            mb.tri3(colr, a1, b2, a2, op);
          }
        }
      };
      const rr = rows.slice();
      mb.smooth(true); // the folds shade softly (the material is two-sided)
      if (e.tulle && rr.length > 1) {
        mb.tag('Тюль');
        leaves(rr[0], fg ? 10 : 14, 90, e.tcol || '#f5f2ea', 0.5, 0);
        rr.shift();
      }
      mb.tag('Шторы');
      leaves(rr[rr.length - 1], fg && rows.length > 1 ? 12 : 30, 150, e.col || '#7d8c96', 1, +e.open || 0);
      mb.smooth(false);
    }
    return meshGroup(mb.meshes(), { edges: false });
  },
  group: e => `Карниз · ${(CRK[e.kind] || {}).n || ''}`,
  panel: e => {
    const K = CRK[e.kind] || CRK.ceil_pl;
    const L = crU(e).L;
    const B = crBars(K, L);
    return xGroups(e, [
      [
        'Карниз',
        K.n,
        [
          ['Вид', 'kind', 's', Object.entries(CRK).map(([k, v]) => [k, v.n])],
          ...(crFg(e)
            ? [
                ['Данные сечения', fgInfoHtml(crFg(e)), 'r'],
                ...(crFg(e).mid ? [['От стены до оси профиля', 'off', 'n']] : []),
                ...(crFg(e).led.length
                  ? [
                      [
                        'Лента в профиле',
                        fgLit(e) ? 'установлена' : 'нет — инструмент «Подсветка», щелчок по карнизу',
                        'r'
                      ]
                    ]
                  : [])
              ]
            : [
                [
                  'Рядов',
                  'rows',
                  's',
                  [
                    [1, '1'],
                    [2, '2'],
                    [3, '3']
                  ]
                ],
                ['От стены до 1-го ряда', 'off', 'n'],
                ['Шаг рядов', 'gap', 'n']
              ]),
          ...(K.niche || K.prof
            ? [['Плоскость потолка', 'ceil', 'n']]
            : [[K.rod ? 'Ось штанги' : 'Верх карниза', 'z', 'n']]),
          ...(K.rod
            ? [
                [
                  'Диаметр штанги',
                  'rd',
                  's',
                  [
                    [19, 'Ø19'],
                    [25, 'Ø25'],
                    [28, 'Ø28']
                  ]
                ]
              ]
            : []),
          ['Цвет', 'rcol', 'c'],
          ['Длина', `${fmtNum(L / 1000, 2)} м · ${B.txt}`, 'r'],
          ['Крепёж', `${crFix(e)} ${K.wall ? 'кронштейна' : 'точек'}`, 'r']
        ]
      ],
      [
        'Шторы',
        e.drape ? 'показаны' : 'нет',
        [
          ['Показать шторы', 'drape', 'b'],
          ['Тюль в 1-м ряду', 'tulle', 'b'],
          ['Открыто, 0…1', 'open', 'n'],
          ['Ткань штор', 'col', 'c'],
          ['Тюль', 'tcol', 'c'],
          ['Коэффициент сборки', 'full', 'n']
        ]
      ]
    ]);
  },
  onSet(e, p, v) {
    if (p === 'kind') {
      const K = CRK[v];
      e.gap = K.gap;
      if (K.wall && (!e.z || e.z >= S.ceil - 20)) e.z = S.ceil - 150;
      if (K.ceil) e.z = S.ceil;
      e.off = K.wall ? 90 : 110;
      if (K.prof) {
        e.rows = crFg(e).rows.length;
        e.rcol = crFg(e).color;
        e.ceil = +e.ceil || S.ceil;
      }
    }
    if (p === 'rows') e.rows = +v;
  },
  spec(e, put) {
    const K = CRK[e.kind] || CRK.ceil_pl;
    const L = crU(e).L;
    const rows = crRows(e).length;
    const B = crBars(K, L);
    const S_ = 'Карнизы и шторы';
    const one = !K.w && !K.rod; // a single multi-row plastic rail
    const fg = crFg(e);
    if (fg) fgSpec({ ...e, color: e.rcol }, fg, L, 0, put);
    if (!fg)
      put(
        S_,
        'cr' + e.kind + rows + Math.round(L),
        { name: `${K.n}, ${rows}-рядный, L ${fmt(L)} мм (${B.txt})`, u: 'шт' },
        r => {
          r.q += one ? 1 : rows;
          r.ids.push(e.id);
        }
      );
    if (B.joints && !fg)
      put(S_, 'crj' + e.kind, { name: `Соединитель профиля карниза (${K.n})`, u: 'шт' }, r => {
        r.q += B.joints * (one ? 1 : rows);
        r.ids.push(e.id);
      });
    if (!fg)
      put(
        S_,
        'crf' + (K.wall ? 'w' + rows : 'c'),
        {
          name: K.wall ? `Кронштейн настенный ${rows}-рядный` : 'Крепление к потолку (дюбель-саморез / клипса)',
          u: 'шт'
        },
        r => {
          r.q += crFix(e) * (K.wall || one ? 1 : rows);
          r.ids.push(e.id);
        }
      );
    put(S_, 'crr', { name: 'Бегунки / крючки (шаг 80 мм)', u: 'шт' }, r => {
      r.q += rows * (Math.ceil(L / 80) + 2);
      r.ids.push(e.id);
    });
    put(
      S_,
      'cre' + (K.rod ? 'r' : 'p'),
      { name: K.rod ? 'Наконечник штанги' : 'Заглушка торцевая карниза', u: 'шт' },
      r => {
        r.q += 2 * (one || fg ? 1 : rows);
        r.ids.push(e.id);
      }
    );
    if (K.niche === 'gkl')
      put(
        S_,
        'crn',
        { name: `Ниша под карниз в ГКЛ-потолке, ширина ${Math.round(crNicheW(e))}, глубина ${CR_NICHE_D} мм`, u: 'м' },
        r => {
          r.q = Math.round((r.q + L / 1000) * 100) / 100;
          r.ids.push(e.id);
        }
      );
    if (K.niche === 'stretch') {
      put(S_, 'crpk', { name: 'Профиль скрытого карниза ПК-14 / ПК-15 (натяжной потолок)', u: 'м' }, r => {
        r.q = Math.round((r.q + L / 1000) * 100) / 100;
        r.ids.push(e.id);
      });
      put(S_, 'crbr', { name: 'Брус закладной 50×40 под карниз', u: 'м' }, r => {
        r.q = Math.round((r.q + L / 1000) * 100) / 100;
        r.ids.push(e.id);
      });
    }
    if (K.motor)
      put(S_, 'crm', { name: 'Электропривод карниза + пульт (питание 230 В у края карниза)', u: 'шт' }, r => {
        r.q += 1;
        r.ids.push(e.id);
      });
    if (e.drape) {
      const H = crZ(e) - (K.niche ? CR_NICHE_D : 0) - 15;
      const full = +e.full || 2;
      const fab = (L + 80) * full;
      put(S_, 'crfab', { name: `Ткань штор (сборка ×${full}), высота ${fmt(H)} мм`, u: 'м' }, r => {
        r.q = Math.round((r.q + fab / 1000) * 10) / 10;
        r.ids.push(e.id);
      });
      if (e.tulle && rows > 1)
        put(S_, 'crtul', { name: `Тюль (сборка ×${full}), высота ${fmt(H)} мм`, u: 'м' }, r => {
          r.q = Math.round((r.q + fab / 1000) * 10) / 10;
          r.ids.push(e.id);
        });
    }
  }
};

/** A curtain rail over the window near p (overhang ext on each side), or null. */
export function curtainAtWindow(p, kind = 'niche', ext = 200) {
  const f = nearestWallFace(p, 800);
  if (!f) return null;
  const w = f.w,
    wi = wallInfo(w);
  const op = wi.ops.find(o => ['window', 'vitrage'].includes(o.o.type) && f.t >= o.s0 - 400 && f.t <= o.s1 + 400);
  const s0 = op ? Math.max(0, op.s0 - ext) : Math.max(0, f.t - 1000),
    s1 = op ? Math.min(wi.L, op.s1 + ext) : Math.min(wi.L, f.t + 1000);
  const face = t => add(add(w.a, mul(wi.u, t)), mul(wi.n, (f.side * w.th) / 2));
  let a = face(s0),
    b = face(s1);
  // the room on the left of a→b
  const u = nrm(sub(b, a));
  if (dot(P(-u.y, u.x), mul(wi.n, f.side)) < 0) [a, b] = [b, a];
  const K = CRK[kind];
  const fgr = K.prof ? crFg({ kind }) : null;
  const top = op ? (op.o.sill || 0) + (op.o.h || 1400) : S.ceil - 300;
  return {
    type: 'curtain',
    kind,
    a,
    b,
    rows: fgr ? fgr.rows.length : 2,
    ...(fgr ? { rcol: fgr.color } : {}),
    gap: K.gap,
    off: K.wall ? 90 : 110,
    z: K.wall ? Math.min((f.w.h || S.ceil) - 40, top + 130) : S.ceil,
    ceil: S.ceil,
    rd: 25,
    drape: true,
    tulle: true,
    open: 0.55,
    full: 2,
    col: '#7d8c96',
    tcol: '#f5f2ea',
    win: op ? op.o.id : null
  };
}
function mkCurtain() {
  let kind = mkCurtain.k || 'niche';
  let first = null;
  return {
    name: 'curtain',
    base: () => first,
    prompt: () =>
      first
        ? 'Вторая точка карниза вдоль стены:'
        : `${CRK[kind].n}: щелчок у окна — по окну с выпуском 200 мм, или первая точка [Вид]:`,
    onInput(s) {
      if (/^(в|вид|k)$/i.test(s.trim())) {
        const ks = Object.keys(CRK);
        kind = mkCurtain.k = ks[(ks.indexOf(kind) + 1) % ks.length];
        log('Карниз: ' + CRK[kind].n);
        return true;
      }
      return false;
    },
    onPoint(p) {
      if (!first) {
        const c = curtainAtWindow(p, kind);
        if (c && c.win != null) {
          addEnt({ ...c, layer: ensureLayer('Отделка') });
          log(`Карниз над окном: ${fmtNum(dist(c.a, c.b) / 1000, 2)} м`);
          return;
        }
        first = p;
        return;
      }
      const c = curtainAtWindow(first, kind);
      if (!c) {
        log('Нужна стена рядом', true);
        first = null;
        return;
      }
      // the two points projected onto that wall face
      const f = nearestWallFace(first, 800);
      const wi = wallInfo(f.w);
      const proj = q =>
        add(
          add(f.w.a, mul(wi.u, Math.max(0, Math.min(wi.L, dot(sub(q, f.w.a), wi.u))))),
          mul(wi.n, (f.side * f.w.th) / 2)
        );
      let a = proj(first),
        b = proj(p);
      const u = nrm(sub(b, a));
      if (dot(P(-u.y, u.x), mul(wi.n, f.side)) < 0) [a, b] = [b, a];
      addEnt({ ...c, a, b, win: null, layer: ensureLayer('Отделка') });
      first = null;
    },
    onEnter() {
      return 'end';
    },
    preview(cur) {
      if (!first) {
        const c = curtainAtWindow(cur, kind);
        if (c) XT.curtain.draw(c, '', { hover: false }, true, '#5aa0eb');
      }
    }
  };
}
defineTools({
  curtain: {
    command: { t: 'КАРНИЗ', m: mkCurtain, a: ['curtain', 'карниз', 'шторы', 'гардина'] },
    title: 'Карниз для штор: в нише, в натяжном потолке, потолочный, настенный, электро · КАРНИЗ',
    icon: '<path d="M2.5 4.5h15"/><path d="M4 4.5c0 4 1 8 0 12M7 4.5c0 4-1 8 0 12M13 4.5c0 4 1 8 0 12M16 4.5c0 4-1 8 0 12"/>'
  }
});
holdBuild(XT.curtain, ['z', 'ceil']);
