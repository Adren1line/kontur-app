/**
 * blocks/finishes/mirrors
 *
 * Mirror generator: shapes, frames, lighting, heating, mounting.
 */
import { ensureLayer, view } from '../../core/document.js';
import { C, TAU, ctx } from '../../core/env.js';
import { add, dist, dot, mul, segPt, sub } from '../../core/geom.js';
import { addEnt } from '../../core/history.js';
import { sanStrip } from '../../core/loft.js';
import { MB } from '../../core/mesh.js';
import { query, queryAny } from '../../core/query.js';
import { prismPoly } from '../../core/solids.js';
import { XT } from '../../core/xt.js';
import { hatchFrame, isKnauf, wallInfo } from '../building/index.js';
import { holdBuild, spanTop } from '../building/slabs/z-limit.js';
import { defineTools } from '../commands/index.js';
import { cR, esc, log, xGroups } from '../uikit/index.js';
import { pathPoly, w2s } from '../view2d/index.js';
import { meshGroup } from '../view3d/index.js';

/* генератор зеркал (как у дверей): форма, рама/фацет, подсветка (контурная, фронтальная, светильник), сенсор, подогрев, навеска */
var MRS = { rect: 'прямоугольное', round: 'круглое', oval: 'овальное', arch: 'арка', capsule: 'капсула' };
var MRF = {
  none: 'без рамы',
  alu: 'тонкая алюминиевая рама',
  black: 'чёрная металлическая рама',
  wood: 'деревянная рама',
  facet: 'фацет 15 мм'
};
var MRL = {
  none: 'без подсветки',
  back: 'контурная (засветка стены, парящее)',
  front: 'фронтальная (матовая полоса)',
  both: 'фронтальная + контурная',
  top: 'светильник над зеркалом'
};
var MRM = {
  brackets: 'скрытые кронштейны (на отступе)',
  glue: 'клей + монтажные ленты',
  clips: 'держатели-клипсы',
  rail: 'настенная шина'
};
export var MRPRE = {
  bath: [
    'Ванная: фронтальная + контурная, сенсор, подогрев',
    {
      shape: 'rect',
      w: 800,
      h: 700,
      r: 40,
      frame: 'none',
      light: 'both',
      sensor: 'touch',
      heat: true,
      mount: 'brackets',
      z: 1050
    }
  ],
  hall: [
    'Прихожая: в полный рост в чёрной раме',
    {
      shape: 'rect',
      w: 600,
      h: 1800,
      r: 0,
      frame: 'black',
      light: 'none',
      sensor: 'none',
      heat: false,
      mount: 'brackets',
      z: 100
    }
  ],
  round: [
    'Круглое парящее с контурной подсветкой',
    {
      shape: 'round',
      w: 700,
      h: 700,
      frame: 'none',
      light: 'back',
      sensor: 'touch',
      heat: false,
      mount: 'brackets',
      z: 1100
    }
  ],
  arch: [
    'Арка в тонкой раме',
    { shape: 'arch', w: 600, h: 1000, frame: 'alu', light: 'none', sensor: 'none', heat: false, mount: 'rail', z: 900 }
  ]
};
function mirrorOutline(e, inset = 0) {
  const w = e.w / 2 - inset,
    h = e.h / 2 - inset,
    N = 72;
  if (w <= 1 || h <= 1) return [];
  const out = [];
  if (e.shape === 'round' || e.shape === 'oval') {
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU;
      out.push([Math.cos(a) * w, Math.sin(a) * (e.shape === 'round' ? w : h)]);
    }
    return out;
  }
  if (e.shape === 'capsule') {
    const r = Math.min(w, h);
    const cx = w - r,
      cy = h - r;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU;
      const c = Math.cos(a),
        s = Math.sin(a);
      out.push([c * r + (w > h ? Math.sign(c) * cx : 0), s * r + (h >= w ? Math.sign(s) * cy : 0)]);
    }
    return out;
  }
  if (e.shape === 'arch') {
    const r = w;
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * Math.PI;
      out.push([Math.cos(a) * r, h - r + Math.sin(a) * r]);
    }
    out.push([-w, -h], [w, -h]);
    return out;
  }
  const r = Math.max(0, Math.min(+e.r || 0, w, h) - inset * 0);
  if (r < 1)
    return [
      [-w, -h],
      [w, -h],
      [w, h],
      [-w, h]
    ];
  for (const [cx, cy, a0] of [
    [w - r, -h + r, -Math.PI / 2],
    [w - r, h - r, 0],
    [-w + r, h - r, Math.PI / 2],
    [-w + r, -h + r, Math.PI]
  ])
    for (let i = 0; i <= 6; i++) {
      const a = a0 + ((i / 6) * Math.PI) / 2;
      out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
  return out;
}
function mirrorFrame(e) {
  return hatchFrame({ ...e, plane: 'wall', z: e.z });
}
function mirrorPerim(e) {
  const o = mirrorOutline(e);
  let L = 0;
  for (let i = 0; i < o.length; i++) {
    const a = o[i],
      b = o[(i + 1) % o.length];
    L += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return L;
}
function mirrorBuild(e, mb, F) {
  const gap = e.mount === 'brackets' || e.light === 'back' || e.light === 'both' ? 30 : e.mount === 'rail' ? 20 : 4,
    th = +e.th || 5;
  const zc = e.z + e.h / 2;
  const O = mirrorOutline(e);
  const map = (x, z, y) => [x, y, zc + z];
  const ring = (pts, y) => pts.map(([x, z]) => [x, y, zc + z]);
  mb.tag('Зеркало (стекло ' + th + ' мм)');
  prismPoly(mb, O, (x, z, y) => [x, y, zc + z], gap, gap + th, '#dfe9ee');
  if (e.frame && e.frame !== 'none' && e.frame !== 'facet') {
    const fw = e.frame === 'wood' ? 45 : e.frame === 'black' ? 22 : 12;
    const OO = mirrorOutline({ ...e, w: e.w + 2 * fw, h: e.h + 2 * fw });
    mb.tag(MRF[e.frame]);
    const col = e.frame === 'wood' ? '#a8835a' : e.frame === 'black' ? '#26292d' : '#c7ccd2';
    sanStrip(mb, ring(OO, gap + th + 6), ring(O, gap + th + 6), col);
    sanStrip(mb, ring(OO, gap - 6), ring(OO, gap + th + 6), col);
    sanStrip(mb, ring(O, gap + th + 6), ring(O, gap + th), col);
  }
  if (e.frame === 'facet') {
    mb.tag('Фацет 15 мм');
    const I = mirrorOutline(e, 15);
    sanStrip(mb, ring(O, gap + th - 2), ring(I, gap + th), '#e9f0f3');
  }
  if (e.light === 'front' || e.light === 'both') {
    mb.tag('Фронтальная подсветка (матовая полоса)');
    const a = mirrorOutline(e, 35),
      b = mirrorOutline(e, 55);
    if (a.length && b.length) sanStrip(mb, ring(a, gap + th + 0.3), ring(b, gap + th + 0.3), '#fff6d8');
  }
  if (e.light === 'back' || e.light === 'both') {
    mb.tag('Контурная подсветка (засветка стены)');
    const a = mirrorOutline(e, 25),
      b = mirrorOutline({ ...e, w: e.w + 160, h: e.h + 160 });
    sanStrip(mb, ring(b, 0.6), ring(a, 0.6), '#fff1c4', 0.35);
    mb.tag('LED-лента по контуру (за зеркалом)');
    const c = mirrorOutline(e, 30);
    for (let i = 0; i < c.length; i++) {
      const p = c[i],
        q = c[(i + 1) % c.length];
      mb.tube([p[0], gap - 3, zc + p[1]], [q[0], gap - 3, zc + q[1]], 4, '#f2d15e', 6);
    }
  }
  if (e.light === 'top') {
    mb.tag('Светильник над зеркалом');
    mb.box(-e.w * 0.35, 0, e.z + e.h + 40, e.w * 0.35, 90, e.z + e.h + 70, '#c7ccd2');
    mb.box(-e.w * 0.33, 85, e.z + e.h + 42, e.w * 0.33, 91, e.z + e.h + 68, '#fff6d8');
  }
  if (e.sensor && e.sensor !== 'none' && e.sensor !== 'wall') {
  }
  if (e.sensor === 'touch' || e.sensor === 'ir') {
    mb.tag(e.sensor === 'touch' ? 'Сенсорная кнопка' : 'ИК-датчик');
    const x = e.w / 2 - 60,
      z = -e.h / 2 + 50;
    mb.tube([x, gap + th, zc + z], [x, gap + th + 0.6, zc + z], 9, '#9aa1a9', 16);
  }
  if (e.heat) {
    mb.tag('Подогрев (антизапотевание)');
    const I = mirrorOutline(e, e.w * 0.18);
    if (I.length) prismPoly(mb, I, (x, z, y) => [x, y, zc + z], gap - 2, gap, '#c94b4b');
  }
  if (e.mount === 'brackets' || e.light === 'back' || e.light === 'both') {
    mb.tag('Подрамник / кронштейны скрытые');
    mb.box(-e.w * 0.3, 0, zc - 30, e.w * 0.3, gap - 0.5, zc + 30, '#7d848c');
    mb.box(-e.w * 0.3, 0, zc - e.h * 0.3, -e.w * 0.3 + 40, gap - 0.5, zc + e.h * 0.3, '#7d848c');
    mb.box(e.w * 0.3 - 40, 0, zc - e.h * 0.3, e.w * 0.3, gap - 0.5, zc + e.h * 0.3, '#7d848c');
  } else if (e.mount === 'rail') {
    mb.tag('Настенная шина');
    mb.box(-e.w * 0.4, 0, zc + e.h * 0.25, e.w * 0.4, gap - 0.5, zc + e.h * 0.25 + 40, '#7d848c');
  } else if (e.mount === 'clips') {
    mb.tag('Клипсы');
    for (const [x, z] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1]
    ])
      mb.box(
        (x * e.w) / 2 - 12,
        0,
        zc + (z * e.h) / 2 - 12,
        (x * e.w) / 2 + 12,
        gap + th + 3,
        zc + (z * e.h) / 2 + 12,
        '#c7ccd2'
      );
  }
}
function mirrorPower(e) {
  return e.light !== 'none' || e.heat;
}
export function mirrorChecks(e) {
  const out = [];
  const F = mirrorFrame(e);
  if (!F) return [['bad', 'Зеркало потеряло стену']];
  if (mirrorPower(e)) {
    const near = queryAny(
      'dev',
      d => dist(d.p, F.o) < Math.max(e.w, 600) && Math.abs((d.z || 0) - (e.z + e.h / 2)) < e.h
    );
    if (!near)
      out.push([
        'warn',
        'Подсветке/подогреву нужен вывод кабеля за зеркалом (коробка/подрозетник за зеркалом, IP44 в санузле).'
      ]);
  }
  const wet = queryAny('fix', f => (f.kind === 'bath' || f.kind === 'shower') && dist(f.p, F.o) < 1200);
  if (wet && mirrorPower(e))
    out.push([
      'info',
      'Рядом ванна/душ: светодиодный блок питания вне зоны 1, степень защиты не ниже IP44, УЗО 30 мА.'
    ]);
  if (F.host && isKnauf(F.host) && e.w * e.h > 0.8e6 && e.mount !== 'glue')
    out.push(['info', 'Тяжёлое зеркало на ГКЛ: кронштейны в закладную (ОСП/фанера) или в профиль.']);
  return out;
}
XT.mirror = {
  /** The bottom (`z`) and the height (`h`) of a mirror: the top not above the underside of the finished ceiling (the wall it hangs on). */
  zLim: (e, k) => {
    if (!e.p || (k !== 'z' && k !== 'h')) return null;
    const fin = spanTop(e.p, { fin: true, host: e.host });
    return k === 'z'
      ? { lo: 0, hi: Math.max(0, fin - (+e.h || 0)), why: 'чистового потолка', whyLo: 'пола' }
      : { hi: Math.max(0, fin - (+e.z || 0)), why: 'чистового потолка' };
  },
  /** Miniature of a row: the mirror itself for the row «Зеркало …» (the LED strip, the power unit, the fixing are its parts). */
  specThumb: (e, row) => /^Зеркало/.test(row.name || ''),
  layer: 'Отделка',
  prims: e => {
    const F = mirrorFrame(e);
    if (!F) return [];
    return [{ t: 's', a: add(F.o, mul(F.u, -e.w / 2)), b: add(F.o, mul(F.u, e.w / 2)) }];
  },
  dist: (e, p) => {
    const F = mirrorFrame(e);
    if (!F) return null;
    return Math.max(0, dist(segPt(add(F.o, mul(F.u, -e.w / 2)), add(F.o, mul(F.u, e.w / 2)), p), p) - 30);
  },
  keys: e => {
    const F = mirrorFrame(e);
    return F ? [{ p: F.o, k: 'ins' }] : [];
  },
  sample: e => {
    const F = mirrorFrame(e);
    return F ? [add(F.o, mul(F.u, -e.w / 2)), add(F.o, mul(F.u, e.w / 2))] : [e.p];
  },
  map: (n, e, f) => {
    n.p = f(e.p);
  },
  grips: (e, set) => [
    {
      p: (mirrorFrame(e) || { o: e.p }).o,
      apply: set((n, p) => {
        n.p = p;
      })
    }
  ],
  draw(e, color, o, ghost, col) {
    const F = mirrorFrame(e);
    if (!F) return;
    const c = ghost ? C.ghost : o.sel ? C.sel : '#8fd0e8';
    const a = add(add(F.o, mul(F.u, -e.w / 2)), mul(F.n, 30)),
      b = add(add(F.o, mul(F.u, e.w / 2)), mul(F.n, 30));
    ctx.save();
    ctx.strokeStyle = c;
    ctx.lineWidth = o.hover ? 3 : 2;
    pathPoly([a, b], false);
    ctx.stroke();
    ctx.lineWidth = 1;
    pathPoly([add(a, mul(F.n, -30)), a], false);
    ctx.stroke();
    pathPoly([add(b, mul(F.n, -30)), b], false);
    ctx.stroke();
    if (e.light !== 'none') {
      ctx.setLineDash([2, 3]);
      pathPoly([add(a, mul(F.n, 25)), add(b, mul(F.n, 25))], false);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (!ghost && view.k > 0.05) {
      const s = w2s(add(F.o, mul(F.n, 110)));
      ctx.fillStyle = c;
      ctx.font = '10px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`Зеркало ${e.w}×${e.h}${e.light !== 'none' ? ' · подсв.' : ''}`, s.x, s.y);
    }
    ctx.restore();
  },
  k3: e => {
    const F = mirrorFrame(e);
    return F ? [F.o, F.u, F.n] : null;
  },
  build3(e) {
    const F = mirrorFrame(e);
    if (!F) return null;
    const xf = (x, y, z) => {
      const q = add(add(F.o, mul(F.u, x)), mul(F.n, y));
      return [q.x, q.y, z];
    };
    const mb = MB(xf);
    mirrorBuild(e, mb, F);
    return meshGroup(mb.meshes(), { edges: true });
  },
  group: e => `Зеркало ${MRS[e.shape]} ${e.w}×${e.h}`,
  panel: e =>
    xGroups(e, [
      [
        'Зеркало',
        `${e.w}×${e.h}`,
        [
          ['Шаблон', 'pre', 's', [['', '— свой —'], ...Object.entries(MRPRE).map(([k, v]) => [k, v[0]])]],
          ['Форма', 'shape', 's', Object.entries(MRS)],
          ['Ширина', 'w', 'n'],
          ['Высота', 'h', 'n'],
          ...(e.shape === 'rect' ? [['Радиус углов', 'r', 'n']] : []),
          ['Низ, мм', 'z', 'n'],
          [
            'Толщина стекла',
            'th',
            's',
            [
              [4, '4 мм'],
              [5, '5 мм'],
              [6, '6 мм']
            ]
          ],
          ['Рама', 'frame', 's', Object.entries(MRF)]
        ]
      ],
      [
        'Подсветка и электрика',
        MRL[e.light],
        [
          ['Подсветка', 'light', 's', Object.entries(MRL)],
          ...(e.light !== 'none'
            ? [
                [
                  'Цветовая температура',
                  'cct',
                  's',
                  [
                    [3000, '3000 К'],
                    [4000, '4000 К'],
                    [6000, '6000 К']
                  ]
                ],
                [
                  'Включение',
                  'sensor',
                  's',
                  [
                    ['touch', 'сенсор на зеркале'],
                    ['ir', 'бесконтактный ИК-датчик'],
                    ['wall', 'выключатель на стене'],
                    ['none', 'всегда (от группы)']
                  ]
                ]
              ]
            : []),
          ['Подогрев (антизапотевание)', 'heat', 'b']
        ]
      ],
      ['Навеска', MRM[e.mount], [['Крепление', 'mount', 's', Object.entries(MRM)]]],
      [
        'Проверки',
        '',
        mirrorChecks(e)
          .map(([l, m]) => `<dt></dt><dd class="${l}">${esc(m)}</dd>`)
          .join('') || cR('Нормы', '✓')
      ]
    ]),
  onSet(e, p, v) {
    if (p === 'pre' && MRPRE[v]) Object.assign(e, MRPRE[v][1]);
    if (p === 'shape' && v === 'round') e.h = e.w;
  },
  fields: e => [],
  spec(e, put) {
    const S_ = 'Зеркала';
    const A = ((e.w * e.h) / 1e6) * (e.shape === 'round' || e.shape === 'oval' ? 0.785 : e.shape === 'arch' ? 0.9 : 1);
    put(
      S_,
      'mr' + e.shape + e.w + 'x' + e.h + e.frame + e.th,
      { name: `Зеркало ${MRS[e.shape]} ${e.w}×${e.h}, ${e.th || 5} мм, ${MRF[e.frame]}`, u: 'шт' },
      r => {
        r.q++;
        r.ids.push(e.id);
      }
    );
    if (e.light !== 'none' && e.light !== 'top') {
      const Lm = (mirrorPerim(e) / 1000) * (e.light === 'both' ? 2 : 1);
      put(S_, 'mrled', { name: 'LED-лента 10 Вт/м в профиле, м', u: 'м' }, r => {
        r.q = Math.round((r.q + Lm) * 10) / 10;
        r.ids.push(e.id);
      });
      put(
        S_,
        'mrdrv' + Math.ceil((Lm * 10 * 1.25) / 30) * 30,
        {
          name: `Блок питания LED ${Math.max(30, Math.ceil((Lm * 10 * 1.25) / 30) * 30)} Вт (IP44/вне зоны 1)`,
          u: 'шт'
        },
        r => {
          r.q++;
          r.ids.push(e.id);
        }
      );
    }
    if (e.light === 'top')
      put(S_, 'mrtop', { name: 'Светильник над зеркалом IP44', u: 'шт' }, r => {
        r.q++;
        r.ids.push(e.id);
      });
    if (e.sensor === 'touch' || e.sensor === 'ir')
      put(
        S_,
        'mrs' + e.sensor,
        { name: e.sensor === 'touch' ? 'Сенсорный выключатель для зеркала' : 'ИК-датчик для зеркала', u: 'шт' },
        r => {
          r.q++;
          r.ids.push(e.id);
        }
      );
    if (e.heat)
      put(S_, 'mrh', { name: 'Плёночный подогрев зеркала (антизапотевание)', u: 'шт' }, r => {
        r.q++;
        r.ids.push(e.id);
      });
    put(S_, 'mrm' + e.mount, { name: `Крепление зеркала: ${MRM[e.mount]}`, u: 'компл' }, r => {
      r.q++;
      r.ids.push(e.id);
    });
  }
};
function mkMirrorObj() {
  let pre = mkMirrorObj.pre || 'bath';
  return {
    name: 'mirrorobj',
    base: () => null,
    noDyn: true,
    prompt: () => `Зеркало (${MRPRE[pre][0]}): точка на стене [Ванная/Прихожая/Круглое/Арка]:`,
    onInput(s) {
      const k = { ванная: 'bath', прихожая: 'hall', круглое: 'round', арка: 'arch' }[s.trim().toLowerCase()];
      if (k) {
        pre = mkMirrorObj.pre = k;
        return true;
      }
      return false;
    },
    onPoint(p) {
      let best = null,
        bd = 400;
      for (const w of query('wall')) {
        const wi = wallInfo(w);
        const t = dot(sub(p, w.a), wi.u);
        if (t < 0 || t > wi.L) continue;
        const sv = dot(sub(p, w.a), wi.n);
        const d = Math.abs(Math.abs(sv) - w.th / 2);
        if (d < bd) {
          bd = d;
          best = { host: w.id, side: Math.sign(sv) || 1, p: add(w.a, mul(wi.u, t)) };
        }
      }
      if (!best) {
        log('Щёлкните у стены', true);
        return;
      }
      addEnt({ type: 'mirror', ...best, pre, th: 5, cct: 4000, ...MRPRE[pre][1], layer: ensureLayer('Отделка') });
      return 'end';
    }
  };
}

/* ---------- tools ---------- */
defineTools({
  mirrorobj: {
    command: { t: 'ЗЕРКАЛО-ПРЕДМЕТ', m: mkMirrorObj, a: ['mirrorobj', 'зеркалопредмет', 'зерк-предм'] },
    title: 'Зеркало-предмет (генератор): шаблон, форма, подсветка, сенсор на стене · ЗЕРК-ПРЕДМ',
    icon: '<rect x="5" y="2.5" width="10" height="15" rx="4.5"/><path d="M8 7l3-3M8 11l5-5" opacity=".6"/>',
    help: 'Зеркало: щёлкните на стене; шаблон, форма, подсветка, сенсор, подогрев, навеска — в свойствах.'
  }
});
// the 3D model of a mirror above the ceiling is drawn under it (a ceiling put in later)
holdBuild(XT.mirror, ['z']);
