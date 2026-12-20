/**
 * blocks/building/openings/glass.js
 *
 * Glass constructions as one element type `glass`: shower screens and doors (use 'shower') and interior glass
 * partitions (use 'part'), each as a frameless system on fittings (ЦС) or a profile system. Drawn as a polyline
 * along the floor; each segment is split into fixed panels and a door (hinged, pivot, sliding, in a frame).
 * The plan symbol, the 3D model with profiles and fittings, the properties, the specification, the checks
 * (tempering limits, hole distances, loads) and a cut-out in the floor layout (the profile or threshold line) come
 * from here; catalogue and calculations — blocks/building/openings/glass-hw.js; the glass order drawing — blocks/building/openings/glass-view.js.
 */
import { S, ensureLayer, ovDraw, uiHooks, view } from '../../../core/document.js';
import { C, ctx } from '../../../core/env.js';
import { dist, fmtNum, segPt } from '../../../core/geom.js';
import { addEnt } from '../../../core/history.js';
import { TN, XT } from '../../../core/xt.js';
import { defineTools, kw } from '../../commands/index.js';
import { cR, log, xGroups } from '../../uikit/index.js';
import { drawEnt, w2s } from '../../view2d/index.js';
import { isFramedType, typeOf } from '../walls/wall-types.js';
import { buildGlass, g3WallSig } from './glass-3d.js';
import {
  GL_DOOR,
  GL_FIN,
  GL_FIX,
  GL_HANDLE,
  GL_KIND,
  GL_PROF,
  GL_SYS,
  GL_T,
  GL_THR,
  GL_USE,
  glassCalc,
  glassCfg,
  glassKgM2,
  glassProfRun
} from './glass-hw.js';
import { openGlassView } from './glass-view.js';

const ceilOf = () => S.ceil || 2700;
/** The wall at a plan point (the end of a glass run against a wall): { framed } or null. */
function glassWallAt(p) {
  let best = null,
    bd = Infinity;
  for (const w of S.ents) {
    if (w.type !== 'wall' || !w.a || !w.b) continue;
    const d = dist(segPt(w.a, w.b, p), p) - w.th / 2;
    if (d < 120 && d < bd) {
      bd = d;
      best = w;
    }
  }
  return best ? { w: best, framed: isFramedType(typeOf(best)) } : null;
}
export const glassCalcOf = e => glassCalc(e, ceilOf(), glassWallAt);
/** Checks for the Checks tab: [[lvl, msg]]. */
export const glassChecks = e => glassCalcOf(e).issues;
TN.glass = 'Стекло';

/* ---------- plan ---------- */
function drawGlass(e, color, o, ghost, col) {
  const c = glassCfg(e);
  const stroke = ghost ? C.ghost : o.sel ? C.sel : col || '#4aa3c7';
  let R;
  try {
    R = glassCalcOf(e);
  } catch (err) {
    return;
  }
  const t = Math.max(+c.t, 1.6 / view.k);
  ctx.save();
  ctx.lineCap = 'butt';
  // the bottom profile under the fixed panes, mitred where two runs meet in a corner (as walls do)
  const PB = GL_PROF[c.fixB];
  if (PB && !ghost)
    for (const p of R.panels) {
      if (p.kind !== 'fix') continue;
      const r = glassProfRun(p);
      const kL = r.mL ? p.cL.k : 0,
        kR = r.mR ? p.cR.k : 0,
        hw = PB.w / 2;
      const nx = -p.u.y,
        ny = p.u.x;
      const W = (s, y) => w2s({ x: p.a.x + p.u.x * s + nx * y, y: p.a.y + p.u.y * s + ny * y });
      const q = [W(r.s0 - hw * kL, -hw), W(r.s1 + hw * kR, -hw), W(r.s1 - hw * kR, hw), W(r.s0 + hw * kL, hw)];
      ctx.beginPath();
      q.forEach((pt, i) => (i ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y)));
      ctx.closePath();
      ctx.fillStyle = 'rgba(139,145,152,0.28)';
      ctx.fill();
      ctx.lineWidth = 0.8;
      ctx.strokeStyle = '#8b9198';
      ctx.stroke();
    }
  for (const p of R.panels) {
    const off = p.kind === 'door' && (p.door || {}).type === 'slide' ? 35 : 0;
    const nx = -p.u.y,
      ny = p.u.x;
    const a = w2s({ x: p.a.x + nx * off, y: p.a.y + ny * off }),
      b = w2s({ x: p.b.x + nx * off, y: p.b.y + ny * off });
    ctx.strokeStyle = stroke;
    ctx.lineWidth = Math.max(1.5, t * view.k);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = ghost ? C.ghost : '#7fb8cf';
    if (p.kind === 'door') {
      const D = p.door || {};
      if (D.type === 'slide') {
        // arrow of the slide
        const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
          dx = (b.x - a.x) * 0.25,
          dy = (b.y - a.y) * 0.25;
        ctx.beginPath();
        ctx.moveTo(m.x - dx, m.y - dy);
        ctx.lineTo(m.x + dx, m.y + dy);
        ctx.stroke();
        continue;
      }
      // the swing: a quarter arc from the hinge side, to the chosen side (and both for a pivot)
      const hs = p.hs || 'L';
      const P0 = hs === 'L' ? p.a : p.b,
        P1 = hs === 'L' ? p.b : p.a;
      const sides = D.type === 'pivot' || D.swing === 'both' ? [1, -1] : [D.swing === 'in' ? -1 : 1];
      for (const sg of sides) {
        const r = p.w;
        const ux = (P1.x - P0.x) / r,
          uy = (P1.y - P0.y) / r;
        const open = { x: P0.x - uy * r * sg * (hs === 'L' ? 1 : -1), y: P0.y + ux * r * sg * (hs === 'L' ? 1 : -1) };
        const s0 = w2s(P0),
          s1 = w2s(open),
          s2 = w2s(P1);
        ovDraw('swing', () => {
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.moveTo(s0.x, s0.y);
          ctx.lineTo(s1.x, s1.y);
          ctx.stroke();
          const R_ = r * view.k;
          const a0 = Math.atan2(s2.y - s0.y, s2.x - s0.x),
            a1 = Math.atan2(s1.y - s0.y, s1.x - s0.x);
          let d = a1 - a0;
          while (d > Math.PI) d -= 2 * Math.PI;
          while (d < -Math.PI) d += 2 * Math.PI;
          ctx.beginPath();
          ctx.arc(s0.x, s0.y, R_, a0, a0 + d, d < 0);
          ctx.stroke();
          ctx.setLineDash([]);
        });
      }
      // hinges / axis
      const hp = w2s(P0);
      ctx.fillStyle = stroke;
      ctx.fillRect(hp.x - 2.5, hp.y - 2.5, 5, 5);
    }
  }
  // profiles at walls and the bottom line
  if (c.fixW !== 'clamp' && GL_PROF[c.fixW] && R.panels.length) {
    ctx.fillStyle = ghost ? C.ghost : '#8b9198';
    for (const p of [R.panels[0], R.panels[R.panels.length - 1]]) {
      for (const [q, ed] of [
        [p.a, p.edgeL],
        [p.b, p.edgeR]
      ]) {
        if (ed !== 'wall') continue;
        const s = w2s(q),
          r = Math.max(2, (GL_PROF[c.fixW].w / 2) * view.k);
        ctx.fillRect(s.x - r, s.y - r, 2 * r, 2 * r);
      }
    }
  }
  ctx.restore();
}

/* ---------- properties ---------- */
function glassPanelHtml(e) {
  const c = glassCfg(e);
  e.cfg = { ...c, ...(e.cfg || {}) };
  const R = glassCalcOf(e);
  const sh = c.use === 'shower';
  const opt = o => Object.entries(o);
  const segRows = [];
  for (let i = 0; i < e.pts.length - 1; i++) {
    const L = dist(e.pts[i], e.pts[i + 1]);
    const D = (e.doors || {})[i] || {};
    segRows.push(
      [
        `Участок ${i + 1} · ${Math.round(L)} мм — дверь`,
        `doors.${i}.type`,
        's',
        [['', 'нет (глухая панель)'], ...opt(GL_DOOR)]
      ],
      ...(D.type
        ? [
            ['Ширина двери, мм', `doors.${i}.w`, 'n'],
            [
              'Положение',
              `doors.${i}.pos`,
              's',
              [
                ['r', 'в конце участка'],
                ['l', 'в начале участка'],
                ['c', 'посередине'],
                ['full', 'на весь участок']
              ]
            ],
            ...(D.type === 'hinge' || D.type === 'frame'
              ? [
                  [
                    'Петли',
                    `doors.${i}.hs`,
                    's',
                    [
                      ['', 'авто (к стене)'],
                      ['L', 'слева'],
                      ['R', 'справа']
                    ]
                  ],
                  [
                    'Открывание',
                    `doors.${i}.swing`,
                    's',
                    [
                      ['out', 'наружу'],
                      ['in', 'внутрь'],
                      ['both', 'в обе стороны (180°)']
                    ]
                  ]
                ]
              : [])
          ]
        : [])
    );
  }
  const st = `<dt></dt><dd class="hint">Панелей ${R.panels.length}, стекло ${fmtNum(R.area, 2)} м² · ${R.mass.toFixed(0)} кг (${glassKgM2(c.t)} кг/м²) · кромка ${fmtNum(R.edges, 1)} м</dd>`;
  const loads = R.loads.map(([a, b]) => cR(a, b)).join('');
  const iss = R.issues
    .filter(([l]) => l !== 'info')
    .map(([l, m]) => `<dt></dt><dd class="${l === 'bad' ? 'bad' : 'warn'}">${m}</dd>`)
    .join('');
  return (
    xGroups(e, [
      [
        sh ? 'Душевое ограждение' : 'Стеклянная перегородка',
        `${GL_SYS[c.sys].split(' ')[0]} · ${GL_T[c.t] || c.t}`,
        [
          ['Назначение', 'cfg.use', 's', opt(GL_USE)],
          ['Система', 'cfg.sys', 's', opt(GL_SYS)],
          ['Стекло', 'cfg.t', 's', opt(GL_T)],
          ['Вид стекла', 'cfg.gk', 's', Object.entries(GL_KIND).map(([k, v]) => [k, v.n])],
          ['Высота стекла, мм (0 — до потолка)', 'cfg.h', 'n'],
          ['Отметка низа, мм', 'cfg.z', 'n'],
          ...(c.fixB === 'free' ? [['Зазор под стеклом, мм', 'cfg.gapB', 'n']] : []),
          ['Макс. ширина глухой панели, мм', 'cfg.maxW', 'n'],
          ['Цвет фурнитуры', 'cfg.fin', 's', opt(GL_FIN)]
        ]
      ],
      [
        'Крепление и профили',
        GL_FIX[c.fixW].split(' (')[0],
        [
          ['К стене', 'cfg.fixW', 's', opt(GL_FIX).filter(([k]) => k !== 'free')],
          ['Низ', 'cfg.fixB', 's', opt(GL_FIX).filter(([k]) => k !== 'clamp')],
          ['Верх', 'cfg.fixT', 's', opt(GL_FIX).filter(([k]) => k !== 'clamp')],
          [
            'Стык стекло–стекло',
            'cfg.fixG',
            's',
            [
              ['clamp', 'коннекторы'],
              ['pc', 'стыковочный профиль'],
              ['sil', 'прозрачный силикон']
            ]
          ],
          ['Зазор между стёклами, мм', 'cfg.gapG', 'n'],
          [
            'В углу проходит',
            'cfg.corner',
            's',
            [
              ['', 'авто (стекло без двери)'],
              ['first', 'первое стекло'],
              ['second', 'второе стекло']
            ]
          ],
          [
            'Стабилизирующая штанга',
            'cfg.bar',
            's',
            [
              ['auto', 'по расчёту'],
              ['on', 'есть'],
              ['off', 'нет']
            ]
          ],
          ['Порог', 'cfg.thr', 's', opt(GL_THR)],
          ['Уплотнители', 'cfg.seal', 'b'],
          ['Ручка', 'cfg.handle', 's', [['', 'без ручки'], ...opt(GL_HANDLE)]]
        ]
      ],
      ['Двери', Object.values(e.doors || {}).filter(d => d && d.type).length + '', segRows],
      [
        'Нагрузки и проверки',
        R.issues.filter(([l]) => l !== 'info').length ? 'есть замечания' : 'в норме',
        st + loads + iss
      ]
    ]) +
    `<div class="btnrow"><button class="btn pri" data-xa="gview" title="Панели с размерами, отверстия и вырезы с привязками, закалка или бронеплёнка, фурнитура и нагрузки">Чертёж стекла…</button><button class="btn" data-xa="gtz" title="Листы ТЗ на стекло: панели с отверстиями и вырезами, таблица фурнитуры; печать, PDF и DXF">ТЗ на стекло (PDF / DXF)…</button></div>`
  );
}

/* ---------- element type ---------- */
XT.glass = {
  /** Miniature of a row: the glass enclosure for its glass rows (the connectors, the profiles, the drilling are its parts). */
  specThumb: (e, row) => /^Стекло/.test(row.name || ''),
  layer: 'Стекло',
  prims: e => {
    const r = [];
    for (let i = 0; i < e.pts.length - 1; i++) r.push({ t: 's', a: e.pts[i], b: e.pts[i + 1] });
    return r;
  },
  dist: (e, p) => {
    let m = Infinity;
    for (let i = 0; i < e.pts.length - 1; i++) m = Math.min(m, dist(segPt(e.pts[i], e.pts[i + 1], p), p));
    return Math.max(0, m - 10);
  },
  keys: e => e.pts.map(p => ({ p, k: 'end' })),
  sample: e => e.pts,
  map: (n, e, f) => {
    n.pts = e.pts.map(f);
  },
  grips: (e, set) => e.pts.map((v, i) => ({ p: v, apply: set((n, p) => (n.pts[i] = p)) })),
  draw: drawGlass,
  k3: e => [e.pts, e.cfg, e.doors, S.ceil, g3WallSig()],
  build3: e => buildGlass(e, glassCalcOf(e), ceilOf()),
  group: e => {
    const c = glassCfg(e);
    return `${c.use === 'shower' ? 'Душевое ограждение' : 'Стеклянная перегородка'} · ${GL_T[c.t] || c.t}`;
  },
  panel: glassPanelHtml,
  /** The calculation report of the glass element, the same as glassCalcOf (hook calc of the contract). */
  calc: e => glassCalcOf(e),
  onSet(e, p, v) {
    if (/^doors\.\d+\.type$/.test(p) && v) {
      const i = +p.split('.')[1];
      const d = e.doors[i];
      const L = dist(e.pts[i], e.pts[i + 1]);
      if (!d.w) d.w = Math.min(L, v === 'pivot' ? 900 : glassCfg(e).use === 'shower' ? 700 : 900);
      if (!d.pos) d.pos = d.w >= L - 1 ? 'full' : 'r';
    }
    if (p === 'cfg.use') {
      const sh = v === 'shower';
      Object.assign(
        e.cfg,
        sh
          ? {
              sys: 'cs',
              t: 8,
              h: 2000,
              fixB: 'free',
              fixT: 'free',
              fixW: 'clamp',
              fixG: 'clamp',
              fin: 'chrome',
              handle: 'pull300'
            }
          : { sys: 'prof', t: 10, h: 0, fixB: 'u', fixT: 'u', fixW: 'u', fixG: 'pc', fin: 'black', handle: 'pull450' }
      );
    }
    if (p === 'cfg.sys') {
      if (v === 'prof')
        Object.assign(e.cfg, {
          fixB: e.cfg.fixB === 'free' ? 'u' : e.cfg.fixB,
          fixT: e.cfg.fixT === 'free' ? 'u' : e.cfg.fixT,
          fixW: e.cfg.fixW === 'clamp' ? 'u' : e.cfg.fixW
        });
      else Object.assign(e.cfg, { fixW: 'clamp', fixG: 'clamp' });
    }
  },
  action(e, a) {
    if (a === 'gview') openGlassView(e.id);
    if (a === 'gtz') uiHooks.openFurnDraw('glass', e.id);
  },
  spec(e, put) {
    const R = glassCalcOf(e);
    const c = R.c;
    const S_ = c.use === 'shower' ? 'Сантехника: душевые ограждения' : 'Перегородки стеклянные';
    const G = GL_KIND[c.gk] || GL_KIND.clear;
    const P_ = (k, name, q, u) => {
      if (!q) return;
      put(S_, k, { name, u }, r => {
        r.q = Math.round((r.q + q) * 100) / 100;
        r.ids.push(e.id);
      });
    };
    for (const p of R.panels) {
      const tm = p.temper.film
        ? 'бронеплёнка (не закаливается)'
        : /Триплекс/.test(GL_T[c.t] || '')
          ? 'триплекс'
          : 'закалка';
      P_(
        `gl|${c.t}|${c.gk}|${Math.round(p.w)}x${Math.round(p.h)}|${p.kind}|${tm}`,
        `Стекло ${GL_T[c.t] || c.t + ' мм'}, ${G.n.toLowerCase()}, ${Math.round(p.w)}×${Math.round(p.h)} мм, ${p.kind === 'door' ? 'дверь' : 'глухая панель'}, ${tm}, полировка кромки`,
        1,
        'шт'
      );
    }
    P_(`gla|${c.t}|${c.gk}`, `Стекло ${GL_T[c.t] || c.t + ' мм'}, ${G.n.toLowerCase()} — площадь`, R.area, 'м²');
    const holes = R.panels.reduce((a, p) => a + p.holes.length, 0),
      notches = R.panels.reduce((a, p) => a + p.notches.length, 0);
    P_('glh', 'Сверление отверстий в стекле', holes, 'шт');
    P_('gln', 'Фрезеровка вырезов в стекле (петли, оси, ручки)', notches, 'шт');
    P_('gle', 'Полировка кромки стекла', R.edges, 'м');
    for (const it of R.items) P_('hw|' + it.k + '|' + c.fin, it.n, it.q, it.u);
  }
};

/** Floor layout: the line of a bottom profile or threshold is a joint the tiles are cut to. */
function glassFloorCut(e, where) {
  if (where !== 'floor' || e.type !== 'glass') return null;
  const c = glassCfg(e);
  const w = c.thr === 'step' ? 60 : c.thr === 'glass' || c.thr === 'alu' ? 30 : GL_PROF[c.fixB] ? GL_PROF[c.fixB].w : 0;
  if (!w || e.pts.length !== 2) return null;
  const [A, B] = e.pts;
  const L = dist(A, B) || 1,
    nx = (-(B.y - A.y) / L) * (w / 2),
    ny = ((B.x - A.x) / L) * (w / 2);
  return [
    { x: A.x + nx, y: A.y + ny },
    { x: B.x + nx, y: B.y + ny },
    { x: B.x - nx, y: B.y - ny },
    { x: A.x - nx, y: A.y - ny }
  ];
}
XT.glass.cut = glassFloorCut;

/* ---------- commands ---------- */
function mkGlass(use) {
  return () => {
    const pts = [];
    return {
      name: use === 'shower' ? 'gshower' : 'gpart',
      base: () => pts[pts.length - 1] || null,
      prompt: () =>
        `${use === 'shower' ? 'Душевое ограждение' : 'Стеклянная перегородка'}: ${pts.length ? 'следующая точка или Enter' : 'первая точка (от стены)'} [Профильная/Цельностеклянная]:`,
      onInput(s) {
        if (kw(s, 'п', 'профильная', 'p')) mkGlass.sys = 'prof';
        else if (kw(s, 'ц', 'цельностеклянная', 'c')) mkGlass.sys = 'cs';
        else return false;
        log('Система: ' + GL_SYS[mkGlass.sys]);
        return true;
      },
      onPoint(p) {
        pts.push(p);
      },
      onEnter() {
        if (pts.length > 1) {
          const e = { type: 'glass', use, pts: pts.slice(), cfg: { use }, doors: {}, layer: ensureLayer('Стекло') };
          if (mkGlass.sys) e.cfg.sys = mkGlass.sys;
          Object.assign(e.cfg, glassCfg(e), e.cfg);
          if (e.cfg.sys === 'prof' && use === 'shower') Object.assign(e.cfg, { fixB: 'u', fixW: 'u' });
          // a door on the last segment by default
          const i = pts.length - 2,
            L = dist(pts[i], pts[i + 1]);
          const dw = use === 'shower' ? 700 : 900;
          if (L >= dw + 250) e.doors[i] = { type: use === 'shower' ? 'hinge' : 'pivot', w: dw, pos: 'r', swing: 'out' };
          else if (L >= 500) e.doors[i] = { type: 'hinge', w: L, pos: 'full', swing: 'out' };
          addEnt(e);
          log('Стекло: панели, двери, профили и фурнитура — в свойствах; «Чертёж стекла…» — заказ на стекло');
        }
        return 'end';
      },
      preview(cur) {
        if (pts.length) drawEnt({ type: 'glass', use, pts: [...pts, cur], cfg: { use }, doors: {} }, 'ghost');
      }
    };
  };
}

defineTools({
  gshower: {
    command: { t: 'ДУШСТЕКЛО', m: mkGlass('shower'), a: ['gshower', 'душстекло', 'душевое', 'стекло душ'] },
    title: 'Душевое ограждение из стекла: глухие панели и двери, ЦС или профильная система · ДУШСТЕКЛО',
    icon: '<path d="M3 17V4h14"/><path d="M3 4l7 13" opacity=".55"/><path d="M14 4v9" stroke-dasharray="2 2"/><circle cx="12.5" cy="10" r=".9"/>',
    help: 'Душевое ограждение: точки по линии стекла от стены. Двери, профили, петли, уплотнители и порог — в свойствах.'
  },
  gpart: {
    command: { t: 'ПЕРЕГОРОДКАСТЕКЛО', m: mkGlass('part'), a: ['gpart', 'перегородкастекло', 'стекляннаяперегородка'] },
    title: 'Стеклянная перегородка интерьерная: ЦС или профильная, двери, нащельники, уплотнители · ПЕРЕГОРОДКАСТЕКЛО',
    icon: '<path d="M3 3h14v14H3z"/><path d="M8 3v14M13 3v14" opacity=".55"/><path d="M14.5 10h1.5"/>',
    help: 'Стеклянная перегородка: точки по оси. Высота 0 — до потолка. Профили, двери, нащельники и уплотнители — в свойствах.'
  }
});
