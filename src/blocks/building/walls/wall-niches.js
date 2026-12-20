/**
 * blocks/building/walls/wall-niches.js
 *
 * Niches in walls and partitions («Ниша», НИША): a recess pushed into a wall side — like push/pull of the converter:
 * the outline on the face (two points along the wall, in 3D — two corners on the wall), then the depth by the
 * cursor going into the wall (or typed). The depth grip on the plan pushes / pulls the back of the niche.
 *
 * The niche cuts the wall in 3D and on sections (walls.js → wallNiches), a framed wall gets its frame round the niche
 * automatically (studs and ПН lintels, the wall frame code), the finish of the wall side stops at its edges. Inside:
 * lining of the back and the reveals (GKL in a framed wall, plaster in a block one), corner bead on the front edges,
 * its own finish (paint, tiles, stone, panels…), shelves.
 * Entity: { type:'wniche', host (wall id), side ±1, t (centre along the wall from w.a), w, h, z (bottom from the
 * wall bottom), d (depth from the structural face), fin: { k, col }, shelves: { n, th, mat } }.
 */
import { S, view } from '../../../core/document.js';
import { ctx } from '../../../core/env.js';
import { add, clamp, dot, fmt, fmtNum, mul, sub } from '../../../core/geom.js';
import { changed, pushUndo } from '../../../core/history.js';
import { MB } from '../../../core/mesh.js';
import { entsPush, newId } from '../../../core/model-api.js';
import { TN, XT } from '../../../core/xt.js';
import { defineTools } from '../../commands/index.js';
import { FINM, isTileK, tileCfg, wallSideAt } from '../../finishes/index.js';
import { cwCreate } from '../../furniture/index.js';
import { cR, hexOk, log, xGroups } from '../../uikit/index.js';
import { pathPoly, w2s } from '../../view2d/index.js';
import { W3, meshGroup } from '../../view3d/index.js';
import { isFramedType, typeOf } from './wall-types.js';
import { byId, wallInfo } from './walls.js';

/** Materials of the niche inside: the finishes of walls, glass / GKL shelves. */
const WN_FIN = ['paint', 'tile', 'stone', 'plaster', 'veneer', 'hpl'];
const WN_SHELF = {
  glass: { n: 'стекло закалённое', th: 8, col: '#cfe3ee' },
  gkl: { n: 'ГКЛ на профиле', th: 40, col: '#ecebe5' },
  wood: { n: 'дерево / МДФ', th: 25, col: '#b98e62' }
};
/** Defaults of the next niche (also the options of the command). */
function wnDef() {
  if (!S.x.wniche) S.x.wniche = { h: 600, z: 1000, d: 75, fin: 'tile' };
  return S.x.wniche;
}
/** Frame of a niche: its wall, the axes, the face and the corner points in the wall frame. */
function wnFrame(e) {
  const w = byId(e.host);
  if (!w || w.type !== 'wall') return null;
  const wi = wallInfo(w);
  const face = (e.side * w.th) / 2;
  const P2 = (x, y) => add(add(w.a, mul(wi.u, x)), mul(wi.n, y));
  return { w, wi, face, P2, x0: e.t - e.w / 2, x1: e.t + e.w / 2, dIn: wnDepth(e, w) };
}
/** Depth actually cut: not through the wall (at least 12.5 mm stay — the board of the other side). */
function wnDepth(e, w = byId(e.host)) {
  return w ? clamp(+e.d || 0, 5, Math.max(5, w.th - 12.5)) : +e.d || 0;
}
/** The niches of a wall in the form of wallNiches (walls.js): the wall is cut there, a framed wall is framed round it. */
function userWallNiches(w) {
  const out = [];
  for (const e of S.ents) {
    if (e.type !== 'wniche' || e.host !== w.id) continue;
    out.push({
      x0: e.t - e.w / 2,
      x1: e.t + e.w / 2,
      z0: +e.z || 0,
      z1: (+e.z || 0) + e.h,
      side: e.side,
      depth: wnDepth(e, w),
      raw: +e.d,
      n: `Ниша ${fmt(e.w)}×${fmt(e.h)}×${fmt(e.d)}`,
      id: e.id,
      user: true
    });
  }
  return out;
}
/** Inner surfaces of a niche (mm²): back, reveals (2 sides, top, bottom), front edges (corner bead). */
function wnAreas(e) {
  const d = wnDepth(e);
  return {
    back: e.w * e.h,
    rev: 2 * (e.w + e.h) * d,
    all: e.w * e.h + 2 * (e.w + e.h) * d,
    edge: 2 * (e.w + e.h)
  };
}
const wnFin = e => {
  const k = WN_FIN.includes(e.fin && e.fin.k) ? e.fin.k : 'paint';
  return {
    k,
    M: FINM[k],
    col: (e.fin && hexOk(e.fin.col) && e.fin.col) || FINM[k].col || (isTileK(k) ? '#e8e5df' : '#f1f0ea')
  };
};

TN.wniche = 'Ниша в стене';
XT.wniche = {
  layer: 'Стены',
  hosted: true,
  /** The wall was flipped (flipWall): the niche stays in the same face of the room. */
  hostFlip: (e, w, L) => {
    if (e.t != null) e.t = L - e.t;
    e.side = -(e.side || 1);
  },
  prims: e => {
    const F = wnFrame(e);
    if (!F) return [];
    const a = F.P2(F.x0, F.face),
      b = F.P2(F.x1, F.face),
      c = F.P2(F.x1, F.face - e.side * F.dIn),
      d = F.P2(F.x0, F.face - e.side * F.dIn);
    return [
      { t: 's', a, b },
      { t: 's', a: b, b: c },
      { t: 's', a: c, b: d },
      { t: 's', a: d, b: a }
    ];
  },
  keys: e => {
    const F = wnFrame(e);
    if (!F) return [];
    return [
      { p: F.P2(F.x0, F.face), k: 'end' },
      { p: F.P2(F.x1, F.face), k: 'end' },
      { p: F.P2(e.t, F.face), k: 'mid' },
      { p: F.P2(F.x0, F.face - e.side * F.dIn), k: 'end' },
      { p: F.P2(F.x1, F.face - e.side * F.dIn), k: 'end' }
    ];
  },
  sample: e => XT.wniche.prims(e).map(s => s.a),
  /** grips: the two ends along the wall, the back of the niche — push / pull the depth */
  grips: (e, set) => {
    const F = wnFrame(e);
    if (!F) return [];
    const loc = p => dot(sub(p, F.w.a), F.wi.u);
    const depthAt = p => -e.side * (dot(sub(p, F.w.a), F.wi.n) - F.face);
    return [
      {
        p: F.P2(F.x0, F.face),
        apply: set((n, p) => {
          const x1 = n.t + n.w / 2,
            x0 = Math.min(loc(p), x1 - 50);
          n.w = Math.round(x1 - x0);
          n.t = Math.round((x0 + x1) / 2);
        })
      },
      {
        p: F.P2(F.x1, F.face),
        apply: set((n, p) => {
          const x0 = n.t - n.w / 2,
            x1 = Math.max(loc(p), x0 + 50);
          n.w = Math.round(x1 - x0);
          n.t = Math.round((x0 + x1) / 2);
        })
      },
      {
        p: F.P2(e.t, F.face - e.side * F.dIn),
        apply: set((n, p) => {
          n.d = Math.round(clamp(depthAt(p), 5, F.w.th - 12.5));
        })
      }
    ];
  },
  map(n, e, f) {
    // moved / copied along its wall
    const F = wnFrame(e);
    if (!F) return;
    const p = f(F.P2(e.t, F.face));
    n.t = Math.round(clamp(dot(sub(p, F.w.a), F.wi.u), e.w / 2, F.wi.L - e.w / 2));
  },
  /** Screen box of the caption «ниша …» on the plan ({x0,y0,x1,y1}) or null when it is not drawn (the lighting strip keeps its callout off it). */
  labelBox(e) {
    const F = wnFrame(e);
    if (!F || !(e.w * view.k > 40)) return null;
    const s = w2s(F.P2(e.t, F.face + e.side * 120));
    ctx.save();
    ctx.font = '10px "IBM Plex Sans", sans-serif';
    const w = ctx.measureText(`ниша ${fmt(e.w)}×${fmt(e.h)}, гл. ${fmt(e.d)}, низ ${fmt(e.z)}`).width;
    ctx.restore();
    return { x0: s.x - w / 2, x1: s.x + w / 2, y0: s.y - 7, y1: s.y + 7 };
  },
  draw(e, color, o, ghost, col) {
    const F = wnFrame(e);
    if (!F) return;
    const q = [
      F.P2(F.x0, F.face),
      F.P2(F.x1, F.face),
      F.P2(F.x1, F.face - e.side * F.dIn),
      F.P2(F.x0, F.face - e.side * F.dIn)
    ];
    ctx.save();
    // the recess: the hole in the wall hatch shows the void, the outline dashed (the niche is above / below the cut)
    ctx.fillStyle = o && o.sel ? 'rgba(91,141,239,0.25)' : 'rgba(255,255,255,0.85)';
    pathPoly(q);
    ctx.fill();
    ctx.strokeStyle = col || color || '#c9a24a';
    ctx.lineWidth = o && o.sel ? 1.6 : 1;
    ctx.setLineDash([5, 3]);
    pathPoly(q);
    ctx.stroke();
    ctx.setLineDash([]);
    if (!ghost && e.w * view.k > 40) {
      const s = w2s(F.P2(e.t, F.face + e.side * 120));
      ctx.font = '10px "IBM Plex Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = ctx.strokeStyle;
      ctx.fillText(`ниша ${fmt(e.w)}×${fmt(e.h)}, гл. ${fmt(e.d)}, низ ${fmt(e.z)}`, s.x, s.y);
    }
    ctx.restore();
  },
  k3: e => {
    const F = wnFrame(e);
    return F ? [F.w.a, F.w.b, F.w.th, F.w.z, e.side, e.t, e.w, e.h, e.z, e.d, e.fin, e.shelves] : null;
  },
  /** 3D: the finish of the back and the reveals (the cut itself is in the wall), shelves */
  build3(e) {
    const F = wnFrame(e);
    if (!F) return null;
    const { w, wi } = F;
    const z0 = (+w.z || 0) + (+e.z || 0),
      z1 = z0 + e.h,
      d = F.dIn;
    const fin = wnFin(e);
    const th = Math.min(isTileK(fin.k) ? 10 : 2, d / 3);
    const xf = (x, y, z) => {
      const p = F.P2(x, y);
      return [p.x, p.y, z];
    };
    const mb = MB(xf);
    // local box: x along the wall, y across (wall frame), z absolute
    const box = (xa, xb, ya, yb, za, zb, c) =>
      mb.box(Math.min(xa, xb), Math.min(ya, yb), za, Math.max(xa, xb), Math.max(ya, yb), zb, c);
    const yB = F.face - e.side * d;
    mb.tag(`Ниша: отделка — ${fin.M.n}`);
    box(F.x0, F.x1, yB, yB + e.side * th, z0, z1, fin.col);
    box(F.x0, F.x0 + th, yB, F.face, z0, z1, fin.col);
    box(F.x1 - th, F.x1, yB, F.face, z0, z1, fin.col);
    box(F.x0, F.x1, yB, F.face, z0, z0 + th, fin.col);
    box(F.x0, F.x1, yB, F.face, z1 - th, z1, fin.col);
    const sh = e.shelves || {};
    const n = Math.max(0, Math.min(10, Math.round(+sh.n || 0)));
    if (n) {
      const SM = WN_SHELF[sh.mat] || WN_SHELF.glass;
      mb.tag(`Полка в нише: ${SM.n}`);
      for (let i = 1; i <= n; i++) {
        const zc = z0 + (e.h * i) / (n + 1);
        box(F.x0 + th, F.x1 - th, yB + e.side * th, F.face, zc - SM.th / 2, zc + SM.th / 2, SM.col);
      }
    }
    void wi;
    return meshGroup(mb.meshes(), { edges: true });
  },
  /** lines of the shelf / niche lighting (blocks/electrical/led-lines): near the front edge, by the mode */
  ledSegs(e, mode) {
    const F = wnFrame(e);
    if (!F) return [];
    const z0 = (+F.w.z || 0) + (+e.z || 0),
      z1 = z0 + e.h;
    const y = F.face - e.side * Math.min(25, F.dIn / 3);
    const pt = (x, z) => {
      const p = F.P2(x, y);
      return [p.x, p.y, z];
    };
    const top = [pt(F.x0 + 10, z1 - 10), pt(F.x1 - 10, z1 - 10)];
    const sh = e.shelves || {};
    const n = Math.max(0, Math.round(+sh.n || 0));
    const SM = WN_SHELF[sh.mat] || WN_SHELF.glass;
    if (mode === 'shelves') {
      const out = [top];
      for (let i = 1; i <= n; i++) {
        const zc = z0 + (e.h * i) / (n + 1) - SM.th / 2 - 5;
        out.push([pt(F.x0 + 10, zc), pt(F.x1 - 10, zc)]);
      }
      return out;
    }
    const sides = [
      [pt(F.x0 + 12, z0 + 10), pt(F.x0 + 12, z1 - 10)],
      [pt(F.x1 - 12, z0 + 10), pt(F.x1 - 12, z1 - 10)]
    ];
    if (mode === 'sides') return sides;
    if (mode === 'perim') return [top, [pt(F.x0 + 10, z0 + 10), pt(F.x1 - 10, z0 + 10)], ...sides];
    return [top];
  },
  group: e => `Ниша ${fmt(e.w)}×${fmt(e.h)}×${fmt(e.d)}`,
  panel(e) {
    const F = wnFrame(e);
    const fin = wnFin(e);
    const A = wnAreas(e);
    const framed = F && isFramedType(typeOf(F.w));
    const warn =
      F && +e.d > F.w.th - 12.5
        ? `<dt></dt><dd class="warn">Глубина ${fmt(e.d)} мм больше, чем позволяет стена ${fmt(F.w.th)} мм — ниша прорежет обратную сторону; вырезано ${fmt(F.dIn)} мм.</dd>`
        : '';
    return (
      xGroups(e, [
        [
          'Ниша',
          `${fmt(e.w)}×${fmt(e.h)}×${fmt(e.d)}`,
          [
            ['Ширина, мм', 'w', 'n'],
            ['Высота, мм', 'h', 'n'],
            ['Низ от пола, мм', 'z', 'n'],
            ['Глубина, мм', 'd', 'n'],
            ['Положение по стене (центр), мм', 't', 'n'],
            [
              'Сторона стены',
              'side',
              's',
              [
                [1, 'А'],
                [-1, 'Б']
              ]
            ]
          ]
        ],
        [
          'Отделка внутри',
          fin.M.n,
          [
            ['Материал', 'fin.k', 's', WN_FIN.map(k => [k, FINM[k].n])],
            ['Цвет', 'fin.col', 'c'],
            ['Уголок на кромках', 'bead', 'b']
          ]
        ],
        [
          'Полки',
          `${+(e.shelves || {}).n || 0}`,
          [
            ['Количество', 'shelves.n', 'n'],
            ['Материал', 'shelves.mat', 's', Object.entries(WN_SHELF).map(([k, v]) => [k, v.n])]
          ]
        ]
      ]) +
      cR(
        'Площадь внутри',
        `${fmtNum(A.all / 1e6, 2)} м² (дно ${fmtNum(A.back / 1e6, 2)}, откосы ${fmtNum(A.rev / 1e6, 2)})`
      ) +
      cR('Каркас', framed ? 'обрамление ниши — в каркасе стены (стойки, перемычки ПН)' : 'вырез в кладке') +
      warn +
      `<dt></dt><dd><button class="btn" data-xa="nichecab" title="Встроенная мебель в размер ниши: корпус на глубину ниши, фасады вровень со стеной">Мебель в нишу</button></dd>`
    );
  },
  action(e, a) {
    if (a === 'nichecab') wnFurniture(e);
  },
  onSet(e, p) {
    if (p === 'side') e.side = +e.side > 0 ? 1 : -1;
    e.w = Math.max(50, +e.w || 50);
    e.h = Math.max(50, +e.h || 50);
    e.d = Math.max(5, +e.d || 5);
  },
  spec(e, put) {
    const F = wnFrame(e);
    if (!F) return;
    const S_ = 'Ниши в стенах';
    const A = wnAreas(e);
    const row = (k, name, u, v, dec = 2) =>
      v > 0 &&
      put(S_, k, { name, u }, r => {
        r.q = Math.round((r.q + v) * 10 ** dec) / 10 ** dec;
        r.ids.push(e.id);
      });
    const framed = isFramedType(typeOf(F.w));
    row('wn', 'Ниша в стене (устройство)', 'шт', 1, 0);
    if (framed) {
      row('wngkl', 'ГКЛ(В) 12,5 — дно и откосы ниш (+15 %)', 'м²', (A.all / 1e6) * 1.15);
      row('wnscr', 'Саморезы TN 25 для обшивки ниш', 'шт', Math.ceil((A.all / 1e6) * 30), 0);
    } else {
      row('wncut', 'Вырез ниши в кладке / бетоне', 'м³', (e.w * e.h * F.dIn) / 1e9, 3);
      row('wnpl', 'Штукатурка дна и откосов ниш', 'м²', A.all / 1e6);
    }
    if (e.bead !== false) row('wnbead', 'Уголок перфорированный ПУ 31×31 — кромки ниш', 'м', A.edge / 1000, 1);
    const fin = wnFin(e);
    if (isTileK(fin.k)) {
      const c = tileCfg({ k: fin.k });
      const n = Math.ceil(((A.all * 1.15) / (c.w * c.h)) * 1);
      row('wnt' + fin.k, `${fin.M.n} ${c.w}×${c.h} — ниши (с подрезкой +15 %)`, 'шт', n, 0);
      row('wnta' + fin.k, `${fin.M.n} — площадь ниш`, 'м²', A.all / 1e6);
      row('wntm', 'Запил плитки под 45° на кромках ниш', 'м', A.edge / 1000, 1);
    } else row('wnf' + fin.k, `${fin.M.n} — ниши`, 'м²', A.all / 1e6);
    const sh = e.shelves || {};
    const n = Math.max(0, Math.round(+sh.n || 0));
    if (n) {
      const SM = WN_SHELF[sh.mat] || WN_SHELF.glass;
      row('wnsh' + (sh.mat || 'glass'), `Полка в нише: ${SM.n} ${fmt(e.w - 4)}×${fmt(wnDepth(e) - 5)}`, 'шт', n, 0);
      if ((sh.mat || 'glass') === 'glass') row('wnshh', 'Полкодержатель для стекла (пара на полку)', 'шт', n * 2, 0);
    }
  }
};

/**
 * Built-in furniture in the size of a niche: a run along the back of the niche, the depth of the niche (the fronts
 * flush with the wall face), from the bottom to the top of the niche, 3 mm mounting gaps at the reveals.
 */
function wnFurniture(e) {
  const F = wnFrame(e);
  if (!F) return null;
  pushUndo();
  const yBack = F.face - e.side * F.dIn;
  const n = mul(F.wi.n, e.side);
  const f = cwCreate([{ a: F.P2(F.x0, yBack), b: F.P2(F.x1, yBack), n }], 'nichecab');
  const z0 = (+F.w.z || 0) + (+e.z || 0);
  Object.assign(f.cfg, { D: Math.round(F.dIn), hangZ: z0, H: z0 + e.h, gL: 3, gR: 3, gTop: 3, build: 'built' });
  f.runs[0].wa = true;
  f.runs[0].wb = true;
  f.niche = e.id;
  changed();
  log(
    `Мебель в нишу ${fmt(e.w)}×${fmt(e.h)}, глубина ${fmt(F.dIn)} мм — откройте генератор мебели для фасадов и наполнения`
  );
  return f;
}
/** Command НИША: two points on a wall side along the wall (in 3D — two corners), then the depth into the wall. */
function mkWallNiche() {
  let first = null,
    rect = null;
  const D = wnDef();
  return {
    name: 'wniche',
    prompt: () =>
      !first
        ? `Ниша: первая точка на стороне стены (в 3D — угол ниши) [Высота ${D.h}/Низ ${D.z}/Глубина ${D.d}]:`
        : !rect
          ? 'Ниша: вторая точка вдоль стены (в 3D — противоположный угол):'
          : 'Ниша: глубина — уведите курсор в стену или введите число (Enter — по умолчанию):',
    onInput(s) {
      const m = s
        .trim()
        .toLowerCase()
        .match(/^(в|высота|н|низ|г|глубина)?\s*(-?\d+(?:[.,]\d+)?)$/);
      if (!m) return false;
      const v = Math.abs(parseFloat(m[2].replace(',', '.')));
      if (rect && !m[1]) {
        finish(v);
        return true;
      }
      const k = m[1] || '';
      if (/^в/.test(k)) D.h = v;
      else if (/^н/.test(k)) D.z = v;
      else D.d = v;
      return true;
    },
    onPoint(p) {
      const ws = wallSideAt(p);
      if (!rect) {
        if (!ws) return log('Рядом нет стены', true);
        const z3 = W3.last && Date.now() - W3.last.t < 600 ? W3.last.z - (+ws.w.z || 0) : null;
        if (!first) {
          first = { ...ws, z3 };
          return;
        }
        if (first.w !== ws.w || first.side !== ws.side)
          return log('Вторая точка — на той же стороне той же стены', true);
        const x0 = Math.min(first.t, ws.t),
          x1 = Math.max(first.t, ws.t);
        if (x1 - x0 < 50) return log('Ниша слишком узкая', true);
        let z0 = D.z,
          z1 = D.z + D.h;
        if (first.z3 != null && z3 != null && Math.abs(first.z3 - z3) > 50) {
          z0 = Math.round(Math.min(first.z3, z3) / 5) * 5;
          z1 = Math.round(Math.max(first.z3, z3) / 5) * 5;
        }
        rect = { w: ws.w, side: ws.side, x0, x1, z0, z1 };
        return;
      }
      // the depth: how far the cursor went into the wall from the face
      const wi = wallInfo(rect.w);
      const dIn = -rect.side * (dot(sub(p, rect.w.a), wi.n) - (rect.side * rect.w.th) / 2);
      finish(dIn > 4 ? dIn : D.d);
    },
    onEnter() {
      if (rect) {
        finish(D.d);
        return;
      }
      if (first) {
        first = null;
        return;
      }
      return 'end';
    },
    preview(cur) {
      const ws = rect ? { w: rect.w, side: rect.side, wi: wallInfo(rect.w) } : wallSideAt(cur);
      if (!ws) return;
      const wi = ws.wi || wallInfo(ws.w);
      const face = (ws.side * ws.w.th) / 2;
      const W = (x, y) => add(add(ws.w.a, mul(wi.u, x)), mul(wi.n, y));
      ctx.save();
      ctx.strokeStyle = '#c9a24a';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 3]);
      if (rect) {
        const dIn = clamp(-rect.side * (dot(sub(cur, rect.w.a), wi.n) - face), 5, rect.w.th - 12.5);
        pathPoly([
          W(rect.x0, face),
          W(rect.x1, face),
          W(rect.x1, face - rect.side * dIn),
          W(rect.x0, face - rect.side * dIn)
        ]);
        ctx.stroke();
        const s = w2s(W((rect.x0 + rect.x1) / 2, face + rect.side * 150));
        ctx.fillStyle = '#c9a24a';
        ctx.font = '11px "IBM Plex Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`глубина ${fmt(Math.round(dIn))}`, s.x, s.y);
      } else if (first && first.w === ws.w && first.side === ws.side) {
        pathPoly([W(first.t, face), W(ws.t, face), W(ws.t, face - ws.side * D.d), W(first.t, face - ws.side * D.d)]);
        ctx.stroke();
      } else {
        pathPoly([W(ws.t, face - ws.side * D.d), W(ws.t, face + ws.side * 100)], false);
        ctx.stroke();
      }
      ctx.restore();
    }
  };
  function finish(d) {
    const r = rect;
    pushUndo();
    const e = {
      type: 'wniche',
      id: newId(),
      host: r.w.id,
      side: r.side,
      t: Math.round((r.x0 + r.x1) / 2),
      w: Math.round(r.x1 - r.x0),
      h: Math.round(r.z1 - r.z0),
      z: Math.round(r.z0),
      d: Math.round(clamp(d, 5, r.w.th - 12.5)),
      fin: { k: D.fin || 'tile' },
      layer: r.w.layer || 'Стены'
    };
    entsPush(e);
    D.d = e.d;
    D.h = e.h;
    D.z = e.z;
    first = null;
    rect = null;
    changed();
    log(`Ниша ${fmt(e.w)}×${fmt(e.h)}, глубина ${fmt(e.d)} мм${e.d < +D.d ? '' : ''}`);
  }
}
defineTools({
  wniche: {
    command: { t: 'НИША', m: mkWallNiche, a: ['wniche', 'ниша', 'niche', 'нишавстене'] },
    title: 'Ниша в стене или перегородке · НИША',
    icon: '<rect x="3" y="3" width="14" height="14"/><rect x="7" y="7" width="6" height="6"/><path d="M3 3l4 4M17 3l-4 4M3 17l4-4M17 17l-4-4"/>',
    help: 'Ниша — как «тяни/толкай»: две точки на стороне стены (в 3D — два угла ниши), затем уведите курсор в стену — это глубина (или введите число). Высота, низ и глубина по умолчанию — опции команды. После — ручки на плане: концы вдоль стены и дно (тянуть/толкать глубину). В каркасной стене обрамление ниши добавляется в каркас, отделка стены обходит нишу, внутри — своя отделка, уголок, полки.'
  }
});
