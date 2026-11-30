import { lvCur } from './levels.js';
import { defineTools } from '../../commands/tools.js';
import { insTh } from '../../plumbing/pipe-network.js';
import { PSYS, pipeZ, portAt } from '../../plumbing/pipes.js';
import { LP } from '../../routing/engineering-data.js';
import { escNum } from '../../uikit/dom.js';
import { xGroups } from '../../uikit/forms.js';
import { drawEnt, pathPoly } from '../../view2d/render.js';
import { w2s } from '../../view2d/viewport.js';
import { meshGroup } from '../../view3d/scene.js';
import { S, ensureLayer, view } from '../../../core/document.js';
import { closedSegs } from '../../../core/entity-geometry.js';
import { C, D2R, TAU, ctx } from '../../../core/env.js';
import { P, add, dist, fmt, inPoly, mul, sub } from '../../../core/geom.js';
import { addEnt } from '../../../core/history.js';
import { MB } from '../../../core/mesh.js';
import { query } from '../../../core/query.js';
import { XT } from '../../../core/xt.js';

/**
 * blocks/building/slabs/slab-openings.js
 *
 * Openings in slabs (penetrations) and checks of pipes passing through slabs.
 */
















/* ---------- slab openings ---------- */
var SHK = { round: 'Круглое (алмазное бурение)', rect: 'Прямоугольное (проём)' };
export function sholePoly(e) {
  if (e.shape === 'round') {
    const r = (e.d || 110) / 2;
    return Array.from({ length: 32 }, (_, i) =>
      P(e.p.x + Math.cos((i / 32) * TAU) * r, e.p.y + Math.sin((i / 32) * TAU) * r)
    );
  }
  const c = Math.cos(e.rot || 0),
    s = Math.sin(e.rot || 0),
    a = (e.w || 200) / 2,
    b = (e.h || 200) / 2;
  return [
    [-a, -b],
    [a, -b],
    [a, b],
    [-a, b]
  ].map(([x, y]) => P(e.p.x + c * x - s * y, e.p.y + s * x + c * y));
}
export function slabHoleAt(p, d) {
  for (const e of S.ents) {
    if (e.type !== 'shole') continue;
    if (e.shape === 'round') {
      if (dist(e.p, p) + (d || 0) / 2 <= (e.d || 110) / 2 + 1) return e;
    } else if (inPoly(p, sholePoly(e))) return e;
  }
  return null;
}
XT.shole = {
  layer: 'Отверстия и проходки',
  cut: (e, where) => (where === 'floor' ? sholePoly(e) : null),
  prims: e => closedSegs(sholePoly(e)),
  dist: (e, p) => (inPoly(p, sholePoly(e)) ? -0.2 : null),
  inside: (e, p) => inPoly(p, sholePoly(e)),
  keys: e => [{ p: e.p, k: 'ins' }],
  sample: e => sholePoly(e),
  map: (n, e, f, dA) => {
    n.p = f(e.p);
    n.rot = (e.rot || 0) + (dA || 0);
  },
  grips: (e, set) => [{ p: e.p, apply: set((n, p) => (n.p = p)) }],
  draw(e, color, o, ghost, col) {
    const c = ghost ? C.ghost : o.sel ? C.sel : '#e07a5f';
    const P_ = sholePoly(e);
    ctx.save();
    ctx.strokeStyle = c;
    ctx.lineWidth = o.hover ? 2 : 1.3;
    pathPoly(P_);
    ctx.stroke();
    const b =
      e.shape === 'round'
        ? [
            add(e.p, P((-e.d / 2) * 0.7, (-e.d / 2) * 0.7)),
            add(e.p, P((e.d / 2) * 0.7, (e.d / 2) * 0.7)),
            add(e.p, P((-e.d / 2) * 0.7, (e.d / 2) * 0.7)),
            add(e.p, P((e.d / 2) * 0.7, (-e.d / 2) * 0.7))
          ]
        : [P_[0], P_[2], P_[1], P_[3]];
    pathPoly([b[0], b[1]], false);
    ctx.stroke();
    pathPoly([b[2], b[3]], false);
    ctx.stroke();
    if (!ghost && view.k > 0.05) {
      const s = w2s(add(e.p, P(0, (e.shape === 'round' ? e.d : e.h) / 2 + 60)));
      ctx.fillStyle = c;
      ctx.font = '10px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`Отв. ${e.shape === 'round' ? 'Ø' + e.d : e.w + '×' + e.h}${e.sleeve ? ' гильза' : ''}`, s.x, s.y);
    }
    ctx.restore();
  },
  k3: e => [lvCur().top, lvCur().slab],
  build3(e) {
    const top = lvCur().top,
      th = lvCur().slab || 200;
    const mb = MB();
    if (e.shape === 'round' && e.sleeve) {
      mb.tag(`Гильза Ø${e.d}`);
      mb.sweep(
        [
          [e.p.x, e.p.y, top - th - 10],
          [e.p.x, e.p.y, top + 30]
        ],
        e.d / 2,
        '#9aa1a9',
        24,
        0.6,
        false
      );
    }
    if (e.fire) {
      mb.tag('Противопожарная муфта / заделка');
      mb.sweep(
        [
          [e.p.x, e.p.y, top - th - 25],
          [e.p.x, e.p.y, top - th]
        ],
        (e.shape === 'round' ? e.d / 2 : Math.max(e.w, e.h) / 2) + 15,
        '#c94b4b',
        24
      );
    }
    const P_ = sholePoly(e).map(p => [p.x, p.y]);
    mb.tag('Контур отверстия');
    for (let i = 0; i < P_.length; i++) {
      const a = P_[i],
        b = P_[(i + 1) % P_.length];
      mb.tube([a[0], a[1], top + 1], [b[0], b[1], top + 1], 3, '#e07a5f', 6);
    }
    return meshGroup(mb.meshes(), {});
  },
  group: e => `Отверстие в плите ${e.shape === 'round' ? 'Ø' + e.d : e.w + '×' + e.h}`,
  panel: e => {
    const p = query('pipe', x => x.pts.some(q => slabHoleAt(q) === e));
    return xGroups(e, [
      [
        'Отверстие в плите',
        e.shape === 'round' ? 'Ø' + e.d : e.w + '×' + e.h,
        [
          ['Форма', 'shape', 's', Object.entries(SHK)],
          ...(e.shape === 'round'
            ? [['Диаметр, мм', 'd', 'n']]
            : [
                ['Ширина', 'w', 'n'],
                ['Длина', 'h', 'n'],
                ['Поворот, °', 'rotd', 'n']
              ]),
          ['Гильза', 'sleeve', 'b'],
          ['Противопожарная муфта / огнезащитная заделка', 'fire', 'b'],
          ['Плита', `верх ${fmt(lvCur().top)} · толщина ${escNum(lvCur().slab, 200) || 200} мм`, 'r'],
          ['Проходит', p.map(x => `${PSYS[x.sys] ? PSYS[x.sys].n : ''} Ø${x.d}`).join(', ') || '—', 'r']
        ]
      ]
    ]);
  },
  onSet(e, p, v) {
    if (p === 'rotd') e.rot = v * D2R;
  },
  fields: e => [],
  spec(e, put) {
    const S_ = 'Отверстия и проходки';
    const th = lvCur().slab || 200;
    put(
      S_,
      'sh' + e.shape + (e.d || e.w + 'x' + e.h),
      {
        name:
          e.shape === 'round'
            ? `Отверстие алмазным бурением Ø${e.d} в плите ${th} мм`
            : `Проём ${e.w}×${e.h} в плите ${th} мм`,
        u: 'шт'
      },
      r => {
        r.q++;
        r.ids.push(e.id);
      }
    );
    if (e.sleeve && e.shape === 'round')
      put(S_, 'shs' + e.d, { name: `Гильза Ø${e.d} L=${th + 40}`, u: 'шт' }, r => {
        r.q++;
        r.ids.push(e.id);
      });
    if (e.fire)
      put(
        S_,
        'shf' + (e.d || e.w),
        {
          name: `Противопожарная муфта / огнезащитная заделка ${e.shape === 'round' ? 'Ø' + e.d : e.w + '×' + e.h}`,
          u: 'шт'
        },
        r => {
          r.q++;
          r.ids.push(e.id);
        }
      );
  }
};
function mkSHole() {
  let d = mkSHole.d || 110,
    shape = mkSHole.shape || 'round';
  return {
    name: 'shole',
    base: () => null,
    noDyn: true,
    prompt: () => `Отверстие в плите ${shape === 'round' ? 'Ø' + d : ''}: центр [Круглое/Прямоугольное] или диаметр:`,
    hasValue: () => true,
    onValue(v) {
      if (v >= 16 && v <= 2000) d = mkSHole.d = v;
    },
    onInput(s) {
      const t = s.trim().toLowerCase();
      if (t.startsWith('кр')) {
        shape = mkSHole.shape = 'round';
        return true;
      }
      if (t.startsWith('пр')) {
        shape = mkSHole.shape = 'rect';
        return true;
      }
      return false;
    },
    onPoint(p) {
      const q = portAt ? portAt(p, 40) : null;
      const c = q && q.z != null ? q.p : p;
      addEnt({
        type: 'shole',
        shape,
        d,
        w: 300,
        h: 300,
        rot: 0,
        p: c,
        sleeve: true,
        fire: false,
        layer: ensureLayer('Отверстия и проходки')
      });
    },
    onEnter() {
      return 'end';
    },
    preview(cur) {
      drawEnt({ type: 'shole', shape, d, w: 300, h: 300, rot: 0, p: cur }, 'ghost');
    }
  };
}
// where does a pipe go into the slab? returns [{p,z}] points below the slab top that are not inside an opening
function pipeSlabHits(e) {
  const top = lvCur().top,
    zs = pipeZ(e),
    r = e.d / 2 + insTh(e);
  const out = [];
  for (let i = 0; i < e.pts.length; i++) {
    if (zs[i] - r < top - 0.5 && !slabHoleAt(e.pts[i], e.d)) out.push({ p: e.pts[i], z: zs[i], i });
  }
  for (let i = 1; i < e.pts.length; i++) {
    const a = e.pts[i - 1],
      b = e.pts[i];
    const L = dist(a, b);
    if (L < 1) continue;
    const k = Math.ceil(L / 200);
    for (let q = 1; q < k; q++) {
      const t = q / k;
      const z = zs[i - 1] + (zs[i] - zs[i - 1]) * t;
      const p = add(a, mul(sub(b, a), t));
      if (z - r < top - 0.5 && !slabHoleAt(p, e.d)) {
        out.push({ p, z, i });
        break;
      }
    }
  }
  return out;
}
export function slabPassIssues(add_) {
  const top = lvCur().top,
    th = lvCur().slab || 200;
  for (const e of S.ents) {
    if (e.type === 'pipe') {
      const h = pipeSlabHits(e);
      if (h.length)
        add_(
          e,
          'bad',
          `Труба уходит в плиту на ${Math.round(top - (h[0].z - e.d / 2))} мм без отверстия — через плиту только по проходке («Отверстие в плите», гильза).`,
          h[0].p
        );
    }
    if (e.type === 'fix' && e.kind === 'fdrain' && e.cfg.model === 'sq' && e.cfg.out === 'v' && !slabHoleAt(e.p))
      add_(
        e,
        'bad',
        'Трап с вертикальным выпуском: нужно отверстие в плите под выпуск (Ø110–160) и согласование с нижним этажом.',
        e.p
      );
    if (e.type === 'fix' && (e.kind === 'riserK' || e.kind === 'riserW')) {
      const pts = e.kind === 'riserK' ? [LP(e, 0, e.cfg.y)] : [LP(e, -50, e.cfg.y), LP(e, 50, e.cfg.y)];
      if (pts.some(p => !slabHoleAt(p)))
        add_(
          e,
          'info',
          'Стояк проходит перекрытие — отметьте проходку («Отверстие в плите») с гильзой и противопожарной муфтой.',
          pts[0]
        );
    }
    if (e.type === 'shole') {
      for (const p of query('pipe'))
        if (p.pts.some(q => slabHoleAt(q) === e)) {
          const od = p.d + 2 * insTh(p);
          const sz = e.shape === 'round' ? e.d : Math.min(e.w, e.h);
          if (od > sz - 10)
            add_(
              e,
              'bad',
              `Отверстие ${e.shape === 'round' ? 'Ø' + e.d : e.w + '×' + e.h} мало для трубы Ø${p.d}${insTh(p) ? ' в изоляции' : ''} — нужен зазор ≥ 10 мм (гильза на 1–2 размера больше).`,
              e.p
            );
        }
    }
  }
}

/* ---------- tools ---------- */
defineTools({
  shole: {
    command: { t: 'ОТВЕРСТИЕ В ПЛИТЕ', m: mkSHole, a: ['shole', 'проходка', 'отверстие', 'гильза'] },
    title: 'Отверстие в плите (проходка) · ПРОХОДКА',
    icon: '<path d="M2 12l8-4 8 4-8 4z"/><ellipse cx="10" cy="12" rx="2.6" ry="1.3"/><path d="M10 3v6.5"/>',
    help: 'Отверстие в плите: щёлкните центр (у точки подключения — по её оси). Трубы проходят плиту только через отверстия; гильза и противопожарная муфта — в свойствах.'
  }
});

