/**
 * blocks/furniture/tv
 *
 * TV sets with stands and wall brackets.
 */
import { ensureLayer, view } from '../../core/document.js';
import { closedSegs } from '../../core/entity-geometry.js';
import { C, D2R, ctx } from '../../core/env.js';
import { dist, inPoly } from '../../core/geom.js';
import { addEnt } from '../../core/history.js';
import { MB } from '../../core/mesh.js';
import { query, queryAny } from '../../core/query.js';
import { prism3 } from '../../core/solids.js';
import { XT } from '../../core/xt.js';
import { byId, isKnauf } from '../building/index.js';
import { libModel, libModelInfo, libModelPut, libModelReady } from '../catalog/index.js';
import { defineTools, placeOnWall } from '../commands/index.js';
import { DEVK, LP, xfLocal } from '../routing/index.js';
import { cR, esc, xGroups } from '../uikit/index.js';
import { drawEnt, pathPoly, w2s } from '../view2d/index.js';
import { meshGroup } from '../view3d/index.js';

/* телевизор: на стене (кронштейн стационарный / наклонный / телескопический поворотный), на тумбе (ножки/подставка), на напольной стойке */
var TVB = {
  fixed: 'стационарный (плоский, 25 мм)',
  tilt: 'наклонный (±15°, 60 мм)',
  swivel: 'телескопический поворотный (выдвижной)'
};
var TVM = { wall: 'на стене (кронштейн)', stand: 'на тумбе (ножки)', floor: 'напольная стойка' };
function tvDims(e) {
  const d = (+e.diag || 55) * 25.4;
  return {
    W: d * 0.8716,
    H: d * 0.4903,
    D: e.diag >= 65 ? 40 : 30,
    VESA:
      e.diag <= 32
        ? [200, 200]
        : e.diag <= 43
          ? [300, 300]
          : e.diag <= 55
            ? [400, 300]
            : e.diag <= 65
              ? [400, 400]
              : [600, 400],
    kg: Math.round(0.006 * Math.pow(e.diag, 2) + 2)
  };
}
/** The model of the flat fixed bracket by the screen: up to 32″ the small one (421×231), up to 55″ Peerless-AV SF640 (32–50″, VESA to 450×405), larger — the big one (843×461). */
const tvFixId = e => ((+e.diag || 55) <= 32 ? 'flat-421' : (+e.diag || 55) <= 55 ? 'peerless-sf640' : 'flat-843');
/** Distance from the wall to the rear of the TV: a fixed bracket stands off as deep as its model (30,9 / 33,4 / 66,8 mm). */
function tvOff(e) {
  if (e.mount !== 'wall') return 0;
  if (e.bracket === 'fixed') {
    const r = libModelInfo(tvFixId(e));
    return r ? Math.ceil(r.meta.d) : 25;
  }
  return e.bracket === 'tilt' ? 60 : 70 + (+e.ext || 0);
}
function tvBuild(e, mb) {
  const D = tvDims(e);
  const zc = +e.zc || 1100;
  const off = tvOff(e);
  const sw = (e.mount === 'wall' && e.bracket === 'swivel' ? +e.swa || 0 : 0) * D2R;
  const dk = '#16181b',
    scr = '#0e1116';
  // local: x along wall, y from wall, z up; TV centre at (0, off+D/2)
  const cx = 0,
    cy = off + D.D / 2;
  const R = (x, y) => [cx + x * Math.cos(sw) - y * Math.sin(sw), cy + x * Math.sin(sw) + y * Math.cos(sw)];
  const pr = (x0, y0, x1, y1, z0, z1, col) => {
    const q = [R(x0, y0), R(x1, y0), R(x1, y1), R(x0, y1)].map(([x, y]) => [x, y, z0]);
    prism3(mb, q, [0, 0, z1 - z0], col);
  };
  const tl = (e.mount === 'wall' && e.bracket === 'tilt' ? +e.tilt || 5 : 0) * D2R;
  mb.tag(`Телевизор ${e.diag}″`);
  pr(-D.W / 2, -D.D / 2, D.W / 2, D.D / 2 - 8, zc - D.H / 2, zc + D.H / 2, dk);
  mb.tag('Экран');
  pr(-D.W / 2 + 4, D.D / 2 - 8, D.W / 2 - 4, D.D / 2 - 7, zc - D.H / 2 + 4, zc + D.H / 2 - 4, scr);
  mb.tag('Корпус (задняя крышка)');
  pr(-D.W * 0.35, -D.D / 2 - 25, D.W * 0.35, -D.D / 2, zc - D.H * 0.35, zc + D.H * 0.2, '#2b2f35');
  if (e.mount === 'wall') {
    const [vw, vh] = D.VESA;
    if (e.bracket === 'fixed') {
      // the flat bracket is a model of the manufacturer (nothing is drawn until it is loaded); its wall plane is y = 0, the middle of the VESA field is zc
      const fm = libModel(tvFixId(e));
      if (fm) libModelPut(mb, fm, ['body'], (x, y, z) => [x, y, zc + z]);
    } else if (e.bracket === 'tilt') {
      mb.tag('Кронштейн наклонный');
      mb.box(-vw / 2 - 50, 0, zc - vh / 2 - 30, vw / 2 + 50, 10, zc + vh / 2 + 30, '#3d4248');
      for (const x of [-vw / 2, vw / 2]) {
        mb.box(x - 12, 10, zc - vh / 2 - 30, x + 12, off - 10, zc + vh / 2 + 30, '#3d4248');
        mb.box(x - 15, off - 10, zc - vh / 2 - 40, x + 15, off, zc + vh / 2 + 40, '#5d646c');
      }
    } else {
      mb.tag('Кронштейн телескопический: настенная плита');
      mb.box(-90, 0, zc - 200, 90, 12, zc + 200, '#3d4248');
      mb.tag('Рычаги (2 звена)');
      mb.smooth(true);
      const L = off - 60;
      const a1 = [0, 12, zc],
        m = [L * 0.45 * Math.sin(sw * 0.5 + 0.6), 12 + L * 0.5, zc],
        b = [R(0, -D.D / 2 - 30)[0], R(0, -D.D / 2 - 30)[1], zc];
      for (const dz of [-60, 60]) {
        mb.tube([a1[0], a1[1], a1[2] + dz], [m[0], m[1], m[2] + dz], 14, '#3d4248', 14);
        mb.tube([m[0], m[1], m[2] + dz], [b[0], b[1], b[2] + dz], 14, '#3d4248', 14);
      }
      mb.cyl(m[0], m[1], zc - 80, zc + 80, 18, '#5d646c', 16);
      mb.smooth(false);
      mb.tag('Плита VESA');
      pr(-vw / 2 - 20, -D.D / 2 - 38, vw / 2 + 20, -D.D / 2 - 25, zc - vh / 2 - 20, zc + vh / 2 + 20, '#3d4248');
    }
  } else if (e.mount === 'stand') {
    mb.tag('Ножки ТВ');
    for (const s of [-1, 1])
      pr(
        s * D.W * 0.38 - 40,
        -D.D / 2 - 90,
        s * D.W * 0.38 + 40,
        D.D / 2 + 90,
        zc - D.H / 2 - 70,
        zc - D.H / 2,
        '#3d4248'
      );
  } else {
    mb.tag('Напольная стойка');
    mb.box(-300, -250, 0, 300, 250, 25, '#3d4248');
    mb.box(-40, -30, 25, 40, 30, zc + D.H * 0.2, '#3d4248');
  }
}
export function tvChecks(e) {
  const out = [];
  const D = tvDims(e);
  const zc = +e.zc || 1100;
  const near = k =>
    query('dev', d => k(d) && dist(d.p, e.p) < D.W / 2 + 200 && Math.abs((d.z || 0) - zc) < D.H / 2 + 250);
  if (!near(d => DEVK[d.kind] && DEVK[d.kind].f === 'socket' && !DEVK[d.kind].weak).length)
    out.push([
      'warn',
      'За телевизором нет силовой розетки (лучше двойная, на высоте за кронштейном, в зоне за экраном).'
    ]);
  if (!near(d => d.kind === 'tv' || d.kind === 'rj45').length)
    out.push(['info', 'За ТВ нет розеток ТВ/RJ45 — интернет и антенна.']);
  const w = e.host != null ? byId(e.host) : null;
  if (e.mount === 'wall' && w && w.type === 'wall' && isKnauf(w)) {
    const has = queryAny('reinf', r => r.host === w.id);
    if (!has)
      out.push([
        e.bracket === 'swivel' ? 'bad' : 'warn',
        `ТВ ${D.kg} кг на ГКЛ${e.bracket === 'swivel' ? ' на телескопическом кронштейне (рычаг — большая нагрузка)' : ''}: нужна закладная (ОСП/фанера 18) в каркасе. Добавьте «Усиление» в стене.`
      ]);
  }
  if (e.mount === 'wall' && e.bracket === 'swivel' && (+e.ext || 0) > 450)
    out.push(['info', 'Большой вылет кронштейна — проверьте, что поворот не упирается в мебель/окно.']);
  if (zc < 900 || zc > 1400) out.push(['info', 'Центр экрана обычно на уровне глаз сидящего: 1000–1200 мм.']);
  return out;
}
XT.tv = {
  /** Miniature of a row: the TV for the row «Телевизор …» (the bracket and the anchors are its parts). */
  specThumb: (e, row) => /^Телевизор/.test(row.name || ''),
  layer: 'Мебель',
  prims: e => closedSegs(tvPoly(e)),
  dist: (e, p) => (inPoly(p, tvPoly(e)) ? -0.3 : null),
  inside: (e, p) => inPoly(p, tvPoly(e)),
  keys: e => [{ p: e.p, k: 'ins' }],
  sample: e => tvPoly(e),
  map: (n, e, f, dA) => {
    n.p = f(e.p);
    n.rot = (e.rot || 0) + (dA || 0);
  },
  grips: (e, set) => [
    {
      p: e.p,
      apply: set((n, p) => {
        const pl = placeOnWall(p, 'wall');
        if (e.mount === 'wall' && pl.host && dist(pl.p, p) < 400) {
          n.p = pl.p;
          n.rot = pl.rot;
          n.host = pl.host;
        } else n.p = p;
      })
    }
  ],
  draw(e, color, o, ghost, col) {
    const P_ = tvPoly(e);
    const c = ghost ? C.ghost : o.sel ? C.sel : col;
    ctx.save();
    ctx.strokeStyle = c;
    ctx.lineWidth = o.hover ? 2.4 : 1.6;
    pathPoly(P_);
    ctx.stroke();
    if (e.mount === 'wall' && e.bracket === 'swivel') {
      ctx.setLineDash([3, 3]);
      const D = tvDims(e);
      pathPoly([LP(e, 0, 0), LP(e, 0, tvOff(e))], false);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (!ghost && view.k > 0.05) {
      const s = w2s(LP(e, 0, tvOff(e) + 160));
      ctx.fillStyle = c;
      ctx.font = '10px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`ТВ ${e.diag}″ · ${e.mount === 'wall' ? TVB[e.bracket].split(' (')[0] : TVM[e.mount]}`, s.x, s.y);
    }
    ctx.restore();
  },
  k3: e => (e.mount === 'wall' && e.bracket === 'fixed' ? libModelReady(tvFixId(e)) : 0),
  build3(e) {
    const mb = MB(xfLocal(e, 0));
    tvBuild(e, mb);
    return meshGroup(mb.meshes(), { edges: false });
  },
  group: e => `Телевизор ${e.diag}″ · ${e.mount === 'wall' ? TVB[e.bracket] : TVM[e.mount]}`,
  panel: e => {
    const D = tvDims(e);
    return xGroups(e, [
      [
        'Телевизор',
        `${e.diag}″ · ${Math.round(D.W)}×${Math.round(D.H)}`,
        [
          ['Диагональ', 'diag', 's', [32, 43, 50, 55, 65, 75, 85].map(d => [d, d + '″'])],
          ['Установка', 'mount', 's', Object.entries(TVM)],
          ['Высота центра экрана', 'zc', 'n'],
          ['Поворот, °', 'rotd', 'n'],
          ['VESA', D.VESA.join('×'), 'r'],
          ['Масса ≈', D.kg + ' кг', 'r']
        ]
      ],
      ...(e.mount === 'wall'
        ? [
            [
              'Кронштейн',
              TVB[e.bracket],
              [
                ['Тип', 'bracket', 's', Object.entries(TVB)],
                ...(e.bracket === 'tilt' ? [['Наклон, °', 'tilt', 'n']] : []),
                ...(e.bracket === 'swivel'
                  ? [
                      ['Вылет (выдвинут), мм', 'ext', 'n'],
                      ['Поворот экрана, °', 'swa', 'n']
                    ]
                  : []),
                ['Отступ от стены', tvOff(e) + ' мм', 'r']
              ]
            ]
          ]
        : []),
      [
        'Проверки',
        '',
        tvChecks(e)
          .map(([l, m]) => `<dt></dt><dd class="${l}" style="text-align:left">${esc(m)}</dd>`)
          .join('') || cR('Нормы', '✓')
      ]
    ]);
  },
  onSet(e, p, v) {
    if (p === 'rotd') e.rot = v * D2R;
  },
  fields: e => [],
  spec(e, put) {
    const D = tvDims(e),
      S_ = 'ТВ и кронштейны';
    put(S_, 'tv' + e.diag, { name: `Телевизор ${e.diag}″`, u: 'шт' }, r => {
      r.q++;
      r.ids.push(e.id);
    });
    if (e.mount === 'wall')
      put(
        S_,
        'tvb' + e.bracket + D.VESA.join('x'),
        {
          name: `Кронштейн ${TVB[e.bracket]}, VESA до ${D.VESA.join('×')}, нагрузка ≥ ${Math.ceil((D.kg * 1.5) / 5) * 5} кг`,
          u: 'шт'
        },
        r => {
          r.q++;
          r.ids.push(e.id);
        }
      );
    if (e.mount === 'floor')
      put(S_, 'tvfs', { name: 'Напольная стойка для ТВ', u: 'шт' }, r => {
        r.q++;
        r.ids.push(e.id);
      });
    put(
      S_,
      'tvan' + (e.host != null && byId(e.host) && isKnauf(byId(e.host)) ? 'g' : 'c'),
      {
        name:
          e.host != null && byId(e.host) && isKnauf(byId(e.host))
            ? 'Крепёж в закладную (шурупы по дереву 6×60), комплект'
            : 'Анкеры / дюбели 10×80 для кронштейна, комплект',
        u: 'компл'
      },
      r => {
        r.q++;
        r.ids.push(e.id);
      }
    );
  }
};
function tvPoly(e) {
  const D = tvDims(e);
  const off = tvOff(e);
  return [
    [-D.W / 2, off],
    [D.W / 2, off],
    [D.W / 2, off + D.D + (e.mount === 'wall' ? 0 : 200)],
    [-D.W / 2, off + D.D + (e.mount === 'wall' ? 0 : 200)]
  ].map(([x, y]) => LP(e, x, y));
}
function mkTV() {
  let mount = mkTV.m || 'wall',
    br = mkTV.b || 'swivel';
  const mk = p => {
    const pl = placeOnWall(p, 'wall');
    const near = pl.host && dist(pl.p, p) < 500;
    return {
      type: 'tv',
      diag: 55,
      mount,
      bracket: br,
      ext: 300,
      tilt: 5,
      swa: 0,
      zc: mount === 'wall' ? 1150 : 950,
      p: near ? pl.p : p,
      rot: near ? pl.rot : 0,
      host: near ? pl.host : null
    };
  };
  return {
    name: 'tv',
    base: () => null,
    prompt: () =>
      `Телевизор (${mount === 'wall' ? TVB[br] : TVM[mount]}): точка у стены [Стационарный/Наклонный/Телескопический/Тумба/Стойка]:`,
    onInput(s) {
      const t = s.trim().toLowerCase();
      const b = { стационарный: 'fixed', наклонный: 'tilt', телескопический: 'swivel' }[t];
      if (b) {
        br = mkTV.b = b;
        mount = mkTV.m = 'wall';
        return true;
      }
      if (t === 'тумба') {
        mount = mkTV.m = 'stand';
        return true;
      }
      if (t === 'стойка') {
        mount = mkTV.m = 'floor';
        return true;
      }
      return false;
    },
    onPoint(p) {
      addEnt({ ...mk(p), layer: ensureLayer('Мебель') });
      return 'end';
    },
    preview(cur) {
      drawEnt(mk(cur), 'ghost');
    }
  };
}

/* ---------- tools ---------- */
defineTools({
  tv: {
    command: { t: 'ТЕЛЕВИЗОР', m: mkTV, a: ['tvset', 'телевизор', 'тв'] },
    title: 'Телевизор и кронштейн · ТВ',
    icon: '<rect x="2.5" y="4" width="15" height="9" rx="1"/><path d="M7 17h6M10 13v4"/>',
    help: 'Телевизор: точка у стены; кронштейн стационарный, наклонный или телескопический.'
  }
});
