/**
 * blocks/electrical/tracks
 *
 * Track lighting: track geometry, stock cutting, connectors, drivers, track modules.
 */
import { S, ensureLayer, view } from '../../core/document.js';
import { C, D2R, TAU, ctx } from '../../core/env.js';
import { P, add, clamp, dist, dot, fmtNum, mul, nrm, segPt, sub } from '../../core/geom.js';
import { addEnt } from '../../core/history.js';
import { sanLoft, seRing } from '../../core/loft.js';
import { MB } from '../../core/mesh.js';
import { profileExtrude, profileFind, profileInfo, profileLoad, profileReady } from '../../core/profile.js';
import { XT } from '../../core/xt.js';
import { byId, offsetPolyline, slabUnder } from '../building/index.js';
import { defineTools } from '../commands/index.js';
import { cR, esc, log, xGroups } from '../uikit/index.js';
import { drawEnt, pathPoly, w2s } from '../view2d/index.js';
import { meshGroup } from '../view3d/index.js';
import { headKeys, segKeys } from './light-snap.js';
import { ceilAt, ceilKindAt } from './lights.js';

/* трековое освещение: встроенный / накладной / подвесной шинопровод, магнитный 48 В или однофазный 230 В.
   Раскрой хлыстов 3 м / 2 м (/1 м) с минимальным расходом, соединители прямые/угловые/гибкие, заглушки, ввод питания, блоки питания.
   Модули — отдельные элементы с положением вдоль трека. */
export var TRK = {
  mag48: {
    n: 'Магнитный 48 В',
    // the recessed size is not here: it is taken from the model (meta.dim of the record, see trackSize)
    W: { surface: 20, susp: 20 },
    H: { surface: 45, susp: 45 },
    volt: 48
  },
  mag24: {
    n: 'Магнитный 24 В (slim)',
    W: { recessed: 22, surface: 16, susp: 16 },
    H: { recessed: 50, surface: 30, susp: 30 },
    volt: 24
  },
  ph1: {
    n: 'Однофазный 230 В',
    W: { recessed: 42, surface: 34, susp: 34 },
    H: { recessed: 40, surface: 18, susp: 18 },
    volt: 230
  }
};
/**
 * Size of the channel of a track in mm: { W, H, FL, OFF } — width and height of the body, width across the flanges (the outer limit of the
 * niche), height of the flanges above the open side. A track whose version has a model (trackModelRec) takes the numbers from the
 * `meta.dim` of the record ({ w, h, fl, flOff }), the others from TRK (the flanges of a recessed one without a model are W + 12).
 * @param {object} e track { kind, mount }
 */
export function trackSize(e) {
  const K = TRK[e.kind] || TRK.mag48;
  const r = trackModelRec(e);
  const d = r && r.meta && r.meta.dim;
  if (d) return { W: d.w, H: d.h, FL: d.fl, OFF: d.flOff };
  const W = K.W[e.mount] || 20;
  return { W, H: K.H[e.mount] || 45, FL: e.mount === 'recessed' ? W + 12 : W, OFF: 0 };
}
var TRM = { recessed: 'встроенный в потолок', surface: 'накладной', susp: 'подвесной на тросах' };
export var TMK = {
  spot: { n: 'Спот поворотный', pw: 10, L: 70 },
  spot2: { n: 'Спот двойной', pw: 20, L: 140 },
  lin: { n: 'Линейный модуль', pw: 12, L: 224 },
  linr: { n: 'Линейный поворотный', pw: 12, L: 224 },
  grid: { n: 'Решётчатый (линзы)', pw: 12, L: 224 },
  wash: { n: 'Диффузный (опал)', pw: 20, L: 448 },
  pend: { n: 'Подвес на трек', pw: 8, L: 70 }
};
export function trackPath(e) {
  const P_ = e.pts;
  const segs = [];
  let acc = 0;
  for (let i = 1; i < P_.length; i++) {
    const L = dist(P_[i - 1], P_[i]);
    segs.push({ a: P_[i - 1], b: P_[i], L, t0: acc });
    acc += L;
  }
  return { segs, L: acc };
}
function trackAt(e, t) {
  const T = trackPath(e);
  t = clamp(t, 0, T.L);
  for (const s of T.segs) {
    if (t <= s.t0 + s.L + 1e-6) {
      const u = nrm(sub(s.b, s.a));
      return { p: add(s.a, mul(u, t - s.t0)), u, seg: s };
    }
  }
  const s = T.segs[T.segs.length - 1];
  return { p: s.b, u: nrm(sub(s.b, s.a)), seg: s };
}
/**
 * The height of the plane a track hangs from («Отметка потолка»): the typed one, else the ceiling under it; never above the underside of the slab over it.
 * @param {object} e track
 * @returns {number} height, mm
 */
export function trackZ(e) {
  const under = slabUnder(e.pts);
  if (e.z != null && e.z !== '') return Math.min(under, +e.z);
  const T = trackPath(e);
  const m = T.segs.length
    ? add(T.segs[0].a, mul(nrm(sub(T.segs[0].b, T.segs[0].a)), Math.min(100, T.segs[0].L / 2)))
    : e.pts[0];
  return Math.min(under, ceilAt(m));
}
export function trackMods(e) {
  return S.ents.filter(m => m.type === 'tmod' && m.track === e.id);
}
// cutting: whole sticks first, remainders packed best-fit into 2 м / 3 м (and 1 м if allowed)
function trackCut(e) {
  const T = trackPath(e);
  const stocks = (e.stocks && e.stocks.length ? e.stocks : [3000, 2000]).map(Number).sort((a, b) => b - a);
  const big = stocks[0],
    kerf = 3;
  const pieces = [];
  const segPieces = [];
  T.segs.forEach((s, i) => {
    let L = Math.round(s.L);
    const ps = [];
    while (L > big + 0.5) {
      ps.push(big);
      L -= big;
    }
    if (L > 0.5) ps.push(L);
    segPieces.push(ps);
    ps.forEach(p => pieces.push({ L: p, seg: i }));
  });
  const bins = [];
  const sorted = pieces.slice().sort((a, b) => b.L - a.L);
  for (const p of sorted) {
    let best = null;
    for (const b of bins) {
      const rem = b.size - b.used - (b.parts.length ? kerf : 0);
      if (rem >= p.L - 0.5 && (!best || rem < best.rem)) best = { b, rem };
    }
    if (best) {
      best.b.used += p.L + (best.b.parts.length ? kerf : 0);
      best.b.parts.push(p);
    } else {
      const size =
        stocks
          .slice()
          .sort((a, b) => a - b)
          .find(s => s >= p.L - 0.5) || big;
      bins.push({ size, used: p.L, parts: [p] });
    }
  }
  for (const b of bins) {
    const s = stocks
      .slice()
      .sort((a, c) => a - c)
      .find(s => s >= b.used - 0.5);
    if (s) b.size = s;
  }
  const buy = {};
  for (const b of bins) buy[b.size] = (buy[b.size] || 0) + 1;
  const total = bins.reduce((a, b) => a + b.size, 0),
    waste = total - T.L;
  let straight = 0;
  segPieces.forEach(ps => (straight += Math.max(0, ps.length - 1)));
  let corner = 0,
    flex = 0;
  for (let i = 1; i < e.pts.length - 1; i++) {
    const a = nrm(sub(e.pts[i], e.pts[i - 1])),
      b = nrm(sub(e.pts[i + 1], e.pts[i]));
    const deg = Math.acos(clamp(dot(a, b), -1, 1)) / D2R;
    if (deg < 1) straight++;
    else if (Math.abs(deg - 90) < 2) corner++;
    else flex++;
  }
  const closed = e.pts.length > 2 && dist(e.pts[0], e.pts[e.pts.length - 1]) < 5;
  const caps = closed ? 0 : 2;
  const mods = trackMods(e);
  const pw = mods.reduce((a, m) => a + (+m.pw || (TMK[m.kind] || {}).pw || 0), 0);
  const K = TRK[e.kind] || TRK.mag48;
  let drivers = [];
  if (K.volt < 230) {
    let need = pw * 1.25;
    const sizes = [100, 150, 200, 300];
    while (need > 0.5) {
      const s = sizes.find(x => x >= need) || 300;
      drivers.push(s);
      need -= s;
    }
    if (!drivers.length) drivers = [100];
  }
  return { L: T.L, bins, buy, total, waste, straight, corner, flex, caps, feed: 1, pw, drivers, segPieces };
}
export function trackChecks(e) {
  const out = [];
  const C = trackCut(e);
  const mods = trackMods(e).sort((a, b) => a.t - b.t);
  const T = trackPath(e);
  for (let i = 1; i < mods.length; i++) {
    const a = mods[i - 1],
      b = mods[i];
    const La = (TMK[a.kind] || { L: 70 }).L,
      Lb = (TMK[b.kind] || { L: 70 }).L;
    if (b.t - Lb / 2 < a.t + La / 2 - 1)
      out.push(['bad', `Модули №${a.id} и №${b.id} перекрываются на треке — разнесите.`]);
  }
  for (const m of mods) {
    const L = (TMK[m.kind] || { L: 70 }).L;
    if (m.t - L / 2 < 0 || m.t + L / 2 > T.L) out.push(['warn', `Модуль №${m.id} выходит за конец трека.`]);
    for (const s of T.segs.slice(1))
      if (Math.abs(m.t - s.t0) < L / 2 && ['lin', 'linr', 'grid', 'wash'].includes(m.kind))
        out.push(['warn', `Линейный модуль №${m.id} попадает на угловой соединитель — сдвиньте.`]);
  }
  const ck = ceilKindAt(e.pts[0]);
  if (e.mount === 'recessed' && !ck)
    out.push(['bad', 'Встроенный трек требует подвесного/натяжного потолка — здесь потолок не задан.']);
  if (ck && ck.kind === 'gkl' && e.mount === 'recessed' && (ck.gap || 0) < trackSize(e).H + 20)
    out.push([
      'bad',
      `Мало места над ГКЛ: ${ck.gap || 0} мм, нужно ≥ ${Math.round((trackSize(e).H + 20) * 10) / 10} мм под встроенный трек.`
    ]);
  if (ck && ck.kind === 'stretch' && e.mount === 'surface')
    out.push([
      'info',
      'Накладной трек на натяжном потолке: закладная по всей длине (брус/фанера на подвесах) — учтена в 3D и спецификации.'
    ]);
  if (ck && ck.kind === 'stretch' && e.mount === 'recessed')
    out.push([
      'info',
      'Встроенный трек в натяжной потолок: специальный профиль-закладная под трек на подвесах, полотно заводится в профиль.'
    ]);
  if (C.drivers.length && (TRK[e.kind] || TRK.mag48).volt < 230)
    out.push([
      'info',
      `Блок питания ${C.drivers.join(' + ')} Вт на ${C.pw} Вт модулей: размещайте с доступом (люк в потолке / ниша / шкаф).`
    ]);
  if (!mods.length) out.push(['info', 'На треке нет модулей — добавьте их командой «Модуль трека».']);
  if (C.waste > 600)
    out.push([
      'info',
      `Отходы шинопровода ${Math.round(C.waste)} мм — можно сменить хлысты (включите 1 м) или подвинуть трассу.`
    ]);
  return out;
}
XT.track = {
  layer: 'Освещение',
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
  /** Ends and middles of the segments (no edges of the 3D of the track). */
  keys: e => segKeys(e.pts.slice(1).map((p, i) => [e.pts[i], p])),
  snapOnly: () => true,
  sample: e => e.pts,
  map: (n, e, f) => {
    n.pts = e.pts.map(f);
  },
  grips: (e, set) => e.pts.map((v, i) => ({ p: v, apply: set((n, p) => (n.pts[i] = p)) })),
  draw(e, color, o, ghost, col) {
    const W_ = trackSize(e).W;
    const c = ghost ? C.ghost : o.sel ? C.sel : '#f2d15e';
    ctx.save();
    ctx.strokeStyle = c;
    ctx.lineWidth = 1;
    if (e.mount === 'recessed') ctx.setLineDash([8, 3]);
    for (const s of [-W_ / 2, W_ / 2]) {
      pathPoly(offsetPolyline(e.pts, s), false);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.lineWidth = o.hover ? 2.4 : 1.2;
    pathPoly(e.pts, false);
    ctx.globalAlpha = 0.35;
    ctx.stroke();
    ctx.globalAlpha = 1;
    const C_ = !ghost && trackCut(e);
    if (C_) {
      // joints and feed marks
      const T = trackPath(e);
      T.segs.forEach((s, i) => {
        let acc = 0;
        for (const L of C_.segPieces[i].slice(0, -1)) {
          acc += L;
          const q = add(s.a, mul(nrm(sub(s.b, s.a)), acc));
          const sq = w2s(q);
          ctx.fillRect(sq.x - 2, sq.y - 2, 4, 4);
        }
      });
      const fp = w2s(e.pts[0]);
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(fp.x, fp.y - 6);
      ctx.lineTo(fp.x + 5, fp.y + 4);
      ctx.lineTo(fp.x - 5, fp.y + 4);
      ctx.closePath();
      ctx.fill();
      if (view.k > 0.04) {
        const m = trackAt(e, T.L / 2);
        const s = w2s(add(m.p, mul(P(-m.u.y, m.u.x), 90)));
        ctx.font = '10px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(
          `Трек ${fmtNum(T.L / 1000, 2)} м · ${Object.entries(C_.buy)
            .map(([k, v]) => v + '×' + k / 1000 + 'м')
            .join('+')}`,
          s.x,
          s.y
        );
      }
    }
    ctx.restore();
  },
  k3: e => [trackZ(e), ceilKindAt(e.pts[0]) ? ceilKindAt(e.pts[0]).kind : 0, profileReady(trackModelId(e))],
  build3: e => buildTrack3(e),
  group: e => `Трек ${(TRK[e.kind] || TRK.mag48).n}, ${TRM[e.mount]}`,
  panel(e) {
    const C_ = trackCut(e);
    const mods = trackMods(e);
    return xGroups(e, [
      [
        'Трек',
        `${fmtNum(C_.L / 1000, 2)} м`,
        [
          ['Система', 'kind', 's', Object.entries(TRK).map(([k, v]) => [k, v.n])],
          ['Монтаж', 'mount', 's', Object.entries(TRM)],
          ...(e.mount === 'susp' ? [['Длина подвеса, мм', 'drop', 'n']] : []),
          [
            'Цвет',
            'col',
            's',
            [
              ['black', 'чёрный'],
              ['white', 'белый']
            ]
          ],
          ['Отметка потолка (пусто — авто)', 'z', 't'],
          ['Хлысты 1 м разрешены', 'st1', 'b'],
          ...((TRK[e.kind] || TRK.mag48).volt < 230
            ? [
                [
                  'Блок питания',
                  'psu',
                  's',
                  [
                    ['own', 'Свой драйвер у ввода трека'],
                    ['panel', 'В квартирном щите (DIN)'],
                    ...S.ents
                      .filter(x => x.type === 'dev' && x.kind === 'psubox')
                      .map(b => [String(b.id), `Щиток БП №${b.id}`])
                  ]
                ]
              ]
            : [])
        ]
      ],
      [
        'Раскрой хлыстов',
        Object.entries(C_.buy)
          .map(([k, v]) => v + '×' + k / 1000 + ' м')
          .join(' + '),
        C_.bins
          .map((b, i) =>
            cR(
              `Хлыст ${i + 1}: ${b.size / 1000} м`,
              b.parts.map(p => Math.round(p.L)).join(' + ') + ` · остаток ${Math.round(b.size - b.used)}`
            )
          )
          .join('') + cR('Отходы', `${Math.round(C_.waste)} мм (${fmtNum((C_.waste / C_.total) * 100, 1)} %)`)
      ],
      [
        'Комплектация',
        '',
        cR('Соединитель прямой', C_.straight) +
          cR('Соединитель угловой 90°', C_.corner) +
          (C_.flex ? cR('Соединитель гибкий', C_.flex) : '') +
          cR('Заглушка торцевая', C_.caps) +
          cR('Ввод питания', 1) +
          (C_.drivers.length && (TRK[e.kind] || TRK.mag48).volt < 230
            ? cR('Блок питания', C_.drivers.map(d => d + ' Вт').join(' + '))
            : '') +
          cR('Модули', `${mods.length} шт · ${C_.pw} Вт`) +
          `<dt></dt><dd><button class="btn" data-xa="tmadd">+ Модуль в середину</button></dd>`
      ],
      [
        'Проверки',
        '',
        trackChecks(e)
          .map(([l, m]) => `<dt></dt><dd class="${l}">${esc(m)}</dd>`)
          .join('') || cR('Нормы', '✓')
      ]
    ]);
  },
  onSet(e, p, v) {
    if (p === 'st1') e.stocks = v ? [3000, 2000, 1000] : [3000, 2000];
  },
  action(e, a) {
    if (a === 'tmadd') {
      const T = trackPath(e);
      addEnt({
        type: 'tmod',
        track: e.id,
        host: e.id,
        t: Math.round(T.L / 2),
        kind: 'spot',
        pw: TMK.spot.pw,
        cct: 3000,
        beam: 36,
        tilt: 30,
        layer: e.layer
      });
    }
  },
  fields: e => [],
  spec(e, put) {
    const C_ = trackCut(e),
      K = TRK[e.kind] || TRK.mag48,
      S_ = 'Освещение: трековые системы';
    const nm = `${K.n}, ${TRM[e.mount]}, ${e.col === 'white' ? 'белый' : 'чёрный'}`;
    for (const [k, v] of Object.entries(C_.buy))
      put(S_, 'trs' + e.kind + e.mount + e.col + k, { name: `Шинопровод ${nm}, L=${k / 1000} м`, u: 'шт' }, r => {
        r.q += v;
        r.ids.push(e.id);
      });
    const it = (k, n, q) => {
      if (q)
        put(S_, k + e.kind + e.mount, { name: `${n} (${K.n}, ${TRM[e.mount]})`, u: 'шт' }, r => {
          r.q += q;
          r.ids.push(e.id);
        });
    };
    it('trc', 'Соединитель прямой', C_.straight);
    it('trl', 'Соединитель угловой 90°', C_.corner);
    it('trf', 'Соединитель гибкий', C_.flex);
    it('tre', 'Заглушка торцевая', C_.caps);
    it('trp', 'Ввод питания', 1);
    for (const d of K.volt < 230 && (!e.psu || e.psu === 'own') ? C_.drivers : [])
      put(S_, 'trd' + K.volt + d, { name: `Блок питания ${K.volt} В ${d} Вт для трека`, u: 'шт' }, r => {
        r.q++;
        r.ids.push(e.id);
      });
    const ck = ceilKindAt(e.pts[0]);
    const Lm = C_.L / 1000;
    if (e.mount === 'susp')
      put(S_, 'trsus', { name: 'Тросовый подвес для шинопровода', u: 'шт' }, r => {
        r.q += Math.max(2, Math.ceil(C_.L / 1200) + 1);
        r.ids.push(e.id);
      });
    if (ck && ck.kind === 'gkl' && e.mount === 'recessed') {
      put(
        'Потолки',
        'trgk',
        { name: 'Обрамление ниши встроенного трека в ГКЛ: профиль ПП 60/27 (2 стороны), м', u: 'м' },
        r => {
          r.q = Math.round((r.q + Lm * 2) * 10) / 10;
          r.ids.push(e.id);
        }
      );
      put('Потолки', 'trgkh', { name: 'Подвесы дополнительные вдоль трека', u: 'шт' }, r => {
        r.q += Math.ceil(C_.L / 600) * 2;
        r.ids.push(e.id);
      });
    }
    if (ck && ck.kind === 'stretch' && e.mount === 'recessed')
      put('Потолки', 'trst', { name: 'Профиль-закладная для встроенного трека в натяжной потолок, м', u: 'м' }, r => {
        r.q = Math.round((r.q + Lm) * 10) / 10;
        r.ids.push(e.id);
      });
    if (ck && ck.kind === 'stretch' && e.mount !== 'recessed')
      put(
        'Потолки',
        'trrf',
        { name: 'Усиление под накладной трек: брус 40×50 / фанера 12 на подвесах, м', u: 'м' },
        r => {
          r.q = Math.round((r.q + Lm) * 10) / 10;
          r.ids.push(e.id);
        }
      );
  }
};
function mkTrack() {
  const pts = [];
  let kind = mkTrack.k || 'mag48',
    mount = mkTrack.m || 'surface';
  return {
    name: 'track',
    base: () => pts[pts.length - 1] || null,
    prompt: () =>
      `Трек (${TRK[kind].n}, ${TRM[mount]}): ${pts.length ? 'следующая точка или Enter' : 'первая точка — ввод питания'} [Магнитный/24/Однофазный/Встроенный/Накладной/Подвесной]:`,
    onInput(s) {
      const t = s.trim().toLowerCase();
      const k = { магнитный: 'mag48', 24: 'mag24', однофазный: 'ph1' }[t];
      if (k) {
        kind = mkTrack.k = k;
        return true;
      }
      const m = { встроенный: 'recessed', накладной: 'surface', подвесной: 'susp' }[t];
      if (m) {
        mount = mkTrack.m = m;
        return true;
      }
      return false;
    },
    onPoint(p) {
      pts.push(p);
    },
    onEnter() {
      if (pts.length > 1)
        addEnt({
          type: 'track',
          kind,
          mount,
          col: 'black',
          z: '',
          drop: 400,
          stocks: [3000, 2000],
          pts: pts.slice(),
          layer: ensureLayer('Освещение')
        });
      return 'end';
    },
    preview(cur) {
      if (pts.length) drawEnt({ type: 'track', kind, mount, pts: [...pts, cur] }, 'ghost');
    }
  };
}
/* track modules */
export function tmodPos(m) {
  const tr = byId(m.track);
  if (!tr) return null;
  return { tr, ...trackAt(tr, m.t || 0) };
}
XT.tmod = {
  hosted: true, // a module lives on its track (host = track id)
  layer: 'Освещение',
  prims: e => {
    const q = tmodPos(e);
    return q ? [{ t: 'c', c: q.p, r: 30 }] : [];
  },
  dist: (e, p) => {
    const q = tmodPos(e);
    return q ? Math.max(0, dist(q.p, p) - (TMK[e.kind] || { L: 70 }).L / 2) : null;
  },
  keys: e => {
    const q = tmodPos(e);
    return q ? headKeys(q.p) : [];
  },
  snapOnly: () => true,
  sample: e => {
    const q = tmodPos(e);
    return q ? [q.p] : [];
  },
  map: (n, e, f) => {},
  grips: (e, set) => {
    const q = tmodPos(e);
    return q
      ? [
          {
            p: q.p,
            apply: set((n, p) => {
              const T = trackPath(q.tr);
              let best = 0,
                bd = Infinity;
              for (const s of T.segs) {
                const r = segPt(s.a, s.b, p);
                const d = dist(r, p);
                if (d < bd) {
                  bd = d;
                  best = s.t0 + dist(s.a, r);
                }
              }
              n.t = Math.round(best);
            })
          }
        ]
      : [];
  },
  draw(e, color, o, ghost, col) {
    const q = tmodPos(e);
    if (!q) return;
    const L = (TMK[e.kind] || { L: 70 }).L;
    const c = ghost ? C.ghost : o.sel ? C.sel : '#f2d15e';
    const a = sub(q.p, mul(q.u, L / 2)),
      b = add(q.p, mul(q.u, L / 2));
    const n = mul(P(-q.u.y, q.u.x), 22);
    ctx.save();
    ctx.fillStyle = c;
    ctx.strokeStyle = c;
    pathPoly([add(a, n), add(b, n), sub(b, n), sub(a, n)]);
    ctx.globalAlpha = 0.45;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.stroke();
    if (e.kind === 'spot' || e.kind === 'spot2' || e.kind === 'pend') {
      const s = w2s(q.p);
      ctx.beginPath();
      ctx.arc(s.x, s.y, Math.max(2.5, 18 * view.k), 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  },
  k3: e => {
    const q = tmodPos(e);
    return q ? [q.p, q.u, trackZ(q.tr), q.tr.mount, q.tr.kind, q.tr.drop] : null;
  },
  build3(e) {
    const q = tmodPos(e);
    if (!q) return null;
    const tr = q.tr,
      H_ = trackSize(tr).H;
    const z0 = trackZ(tr) - (tr.mount === 'susp' ? +tr.drop || 400 : 0) - (tr.mount === 'recessed' ? 0 : H_);
    const u = q.u,
      n = P(-u.y, u.x),
      c = q.p;
    const L = (TMK[e.kind] || { L: 70 }).L;
    const xf = (x, y, z) => {
      const r = add(add(c, mul(u, x)), mul(n, y));
      return [r.x, r.y, z];
    };
    const mb = MB(xf);
    const col = tr.col === 'white' ? '#f4f8f4' : '#1c1c1c';
    const lamp = '#fff6d8';
    mb.smooth(true);
    const pin = '#c9a640',
      dk = '#141517';
    const adapter = x => {
      mb.tag('Адаптер');
      mb.rbox(x - 16, -9.5, z0 - 15, x + 16, 9.5, z0 + (tr.mount === 'recessed' ? 6 : 0), 3, col, 3);
      mb.lod('n');
      mb.tag('Контакты адаптера');
      for (const sg of [-1, 1]) mb.box(x + sg * 9 - 1.5, -4, z0 - 0.5, x + sg * 9 + 1.5, 4, z0 + 1.5, pin);
      mb.lod('');
    };
    if (e.kind === 'spot' || e.kind === 'spot2') {
      const xs = e.kind === 'spot2' ? [-36, 36] : [0];
      const R = 27;
      for (const x of xs) {
        adapter(x);
        const tilt = (+e.tilt || 30) * D2R;
        const hz = z0 - 48;
        mb.tag('Кронштейн (вилка)');
        mb.rbox(x - 5, -R - 6, z0 - 21, x + 5, R + 6, z0 - 15, 2, col, 2);
        for (const sg of [-1, 1])
          mb.rbox(x - 5, sg > 0 ? R + 1 : -R - 6, hz - 6, x + 5, sg > 0 ? R + 6 : -R - 1, z0 - 15, 2, col, 2);
        mb.tag('Ось поворота');
        mb.tube([x, -R - 7, hz], [x, R + 7, hz], 5.5, col, 16);
        // the body turns about the axis: from the back (rounded) to the front with a deep anti-glare tube
        const ax = Math.sin(tilt),
          az = -Math.cos(tilt);
        const at = t => [x + ax * t, 0, hz + az * t];
        mb.tag('Корпус спота');
        mb.tube(at(-38), at(56), R, col, 36);
        const bk = at(-38);
        mb.rbox(bk[0] - R, -R, bk[2] - R, bk[0] + R, R, bk[2] + R, R, col, 6);
        mb.lod('n');
        mb.tag('Радиатор (рёбра)');
        for (let k = 0; k < 5; k++) mb.tube(at(-30 + k * 7), at(-27 + k * 7), R + 1.6, col, 36);
        mb.lod('');
        mb.tag('Антибликовая труба');
        mb.tube(at(56), at(56.6), R - 2.5, dk, 32);
        mb.tag('Линза');
        mb.tube(at(56.6), at(57), 13, lamp, 24);
        mb.lod('n');
        mb.tube(at(56.6), at(56.9), 18, '#2a2c30', 24);
        mb.tube(at(56.9), at(57.2), 12.5, lamp, 24);
        mb.lod('');
      }
    } else if (e.kind === 'pend') {
      adapter(0);
      const d = +e.drop || 500;
      mb.tag('Подвес');
      mb.cyl(0, 0, z0 - d + 20, z0 - 15, 1.6, dk, 8);
      mb.lod('n');
      mb.tag('Зажим кабеля');
      mb.cyl(0, 0, z0 - d, z0 - d + 20, 5, col, 16, undefined, 3);
      mb.lod('');
      mb.tag('Плафон');
      sanLoft(
        mb,
        [
          seRing(0, 0, 6, 6, 2, 2, z0 - d, 32),
          seRing(0, 0, 16, 16, 2, 2, z0 - d - 6, 32),
          seRing(0, 0, 50, 50, 2, 2, z0 - d - 80, 32),
          seRing(0, 0, 62, 62, 2, 2, z0 - d - 110, 32),
          seRing(0, 0, 61, 61, 2, 2, z0 - d - 112, 32),
          seRing(0, 0, 58, 58, 2, 2, z0 - d - 110, 32),
          seRing(0, 0, 46, 46, 2, 2, z0 - d - 80, 32)
        ],
        col,
        false,
        false
      );
      mb.cyl(0, 0, z0 - d - 82, z0 - d - 80, 44, lamp, 32);
    } else {
      const rec = tr.mount === 'recessed',
        hw = rec ? 13 : 11,
        zb = z0 - (rec ? 6 : 32),
        zt = z0 + (rec ? 2 : -0.5);
      mb.tag(TMK[e.kind].n);
      mb.rbox(-L / 2, -hw, zb, L / 2, hw, zt, 3, col, 3);
      if (e.kind === 'linr') {
        mb.tag('Шарнир поворота');
        for (const sg of [-1, 1])
          mb.tube([sg * (L / 2 - 2), -hw - 1, zb + 8], [sg * (L / 2 - 2), hw + 1, zb + 8], 5, col, 16);
      }
      if (e.kind === 'grid') {
        mb.tag('Линзы');
        const nn = Math.max(3, Math.round(L / 37));
        mb.box(-L / 2 + 4, -8.5, zb - 0.4, L / 2 - 4, 8.5, zb + 2, dk);
        for (let i = 0; i < nn; i++) {
          const x = -L / 2 + ((i + 0.5) * L) / nn;
          mb.cyl(x, 0, zb - 0.8, zb, 7, lamp, 20);
          mb.lod('n');
          mb.cyl(x, 0, zb - 1.1, zb - 0.8, 3.5, '#ffffff', 14);
          mb.lod('');
        }
      } else {
        mb.tag('Рассеиватель');
        mb.rbox(-L / 2 + 5, -8, zb - 1.2, L / 2 - 5, 8, zb + 2, 3, lamp, 3);
      }
      mb.lod('n');
      mb.tag('Торцы модуля');
      for (const sg of [-1, 1])
        mb.box(
          sg * (L / 2) - (sg > 0 ? 1.2 : 0),
          -hw + 0.5,
          zb + 0.5,
          sg * (L / 2) + (sg > 0 ? 0 : 1.2),
          hw - 0.5,
          zt - 0.5,
          dk
        );
      mb.lod('');
    }
    mb.smooth(false);
    return meshGroup(mb.meshes(), { edges: false });
  },
  group: e => `${(TMK[e.kind] || {}).n || 'Модуль'} · ${e.pw || 0} Вт`,
  panel(e) {
    const q = tmodPos(e);
    return xGroups(e, [
      [
        'Модуль трека',
        (TMK[e.kind] || {}).n,
        [
          ['Тип', 'kind', 's', Object.entries(TMK).map(([k, v]) => [k, v.n])],
          ['Положение от ввода, мм', 't', 'n'],
          ['Мощность, Вт', 'pw', 'n'],
          [
            'Цветовая температура',
            'cct',
            's',
            [
              [2700, '2700 К'],
              [3000, '3000 К'],
              [4000, '4000 К']
            ]
          ],
          [
            'Угол луча',
            'beam',
            's',
            [
              [15, '15°'],
              [24, '24°'],
              [36, '36°'],
              [60, '60°']
            ]
          ],
          ...(e.kind === 'spot' || e.kind === 'spot2' ? [['Наклон спота, °', 'tilt', 'n']] : []),
          ...(e.kind === 'pend' ? [['Длина подвеса', 'drop', 'n']] : []),
          ['Трек', q ? `№${q.tr.id} · ${fmtNum(trackPath(q.tr).L / 1000, 2)} м` : 'не найден', 'r']
        ]
      ]
    ]);
  },
  onSet(e, p, v) {
    if (p === 'kind') {
      e.pw = (TMK[v] || {}).pw || 10;
      if (v === 'lin' || v === 'linr' || v === 'grid') {
      }
    }
  },
  fields: e => [],
  spec(e, put) {
    const q = tmodPos(e);
    const K = q ? TRK[q.tr.kind] || TRK.mag48 : TRK.mag48;
    put(
      'Освещение: трековые системы',
      'tm' + e.kind + K.volt + (e.pw || 0) + (e.cct || ''),
      {
        name: `${(TMK[e.kind] || {}).n} ${K.n}, ${e.pw || 0} Вт, ${e.cct || 3000} К${(TMK[e.kind] || {}).L > 100 ? ', L=' + TMK[e.kind].L : ''}`,
        u: 'шт'
      },
      r => {
        r.q++;
        r.ids.push(e.id);
      }
    );
  }
};
function mkTMod() {
  let kind = mkTMod.k || 'spot';
  return {
    name: 'tmod',
    base: () => null,
    noDyn: true,
    prompt: () =>
      `Модуль трека (${TMK[kind].n}): щёлкните на треке [${Object.values(TMK)
        .map(v => v.n.split(' ')[0])
        .join('/')}]:`,
    onInput(s) {
      const t = s.trim().toLowerCase();
      const k = Object.keys(TMK).find(k => TMK[k].n.toLowerCase().startsWith(t));
      if (k) {
        kind = mkTMod.k = k;
        return true;
      }
      return false;
    },
    onPoint(p) {
      let best = null,
        bd = 300;
      for (const tr of S.ents) {
        if (tr.type !== 'track') continue;
        const T = trackPath(tr);
        for (const s of T.segs) {
          const r = segPt(s.a, s.b, p);
          const d = dist(r, p);
          if (d < bd) {
            bd = d;
            best = { tr, t: s.t0 + dist(s.a, r) };
          }
        }
      }
      if (!best) {
        log('Щёлкните ближе к треку', true);
        return;
      }
      addEnt({
        type: 'tmod',
        track: best.tr.id,
        host: best.tr.id,
        t: Math.round(best.t),
        kind,
        pw: TMK[kind].pw,
        cct: 3000,
        beam: 36,
        tilt: 30,
        drop: 500,
        layer: best.tr.layer
      });
    },
    onEnter() {
      return 'end';
    }
  };
}
/* ---------- трек из модели производителя ---------- */
/**
 * Id of the profile model of a track from the library, or null when the version of the track (system, mount) has no model and is drawn
 * by the program. The record is chosen by data (docs/MODELS.md, card «Трек»): section electrical, type profile, meta { kind: 'track',
 * mount, systems } — a model of the surface or suspended track is added by data alone.
 */
function trackModelId(e) {
  const r = trackModelRec(e);
  return r ? r.id : null;
}
/** Database record of the model of a track (by data, see trackModelId) or null; `meta.dim` holds the size of the channel (trackSize). */
function trackModelRec(e) {
  return profileFind('electrical', 'profile', { kind: 'track', mount: e.mount, systems: e.kind });
}
/**
 * Draws the track from the section of its model (profileExtrude along every stick of the cutting plan). Corners (any turn up to 150°) and
 * the joints of the sticks are mitred, so the channel goes on without gaps and overlaps; the section closes the open ends (the cap at the
 * power input and at the far end). Returns false while the model is not loaded (the caller draws the stand-in by the size).
 * The recessed profile stands with its open side flush with the underside of the ceiling z; a surface or suspended one hangs with its closed side at z.
 * @param {object} mb mesh builder; @param {object} e track; @param {string} id model id; @param {number} z underside of the ceiling (or of the hanger)
 * @param {object} T trackPath(e); @param {object} C_ trackCut(e); @param {boolean} closed the route is a ring
 */
function trackProfilePut(mb, e, id, z, T, C_, closed) {
  if (!profileLoad(id)) return false;
  const n = T.segs.length;
  const zb = e.mount === 'recessed' ? z : z - profileInfo(id).profile.h;
  const turn = (a, b) => {
    const t = Math.atan2(a.x * b.y - a.y * b.x, dot(a, b));
    return Math.abs(t) > 150 * D2R ? 0 : Math.tan(t / 2);
  };
  const dir = s => nrm(sub(s.b, s.a));
  const kA = i =>
    i > 0 ? turn(dir(T.segs[i - 1]), dir(T.segs[i])) : closed && n > 1 ? turn(dir(T.segs[n - 1]), dir(T.segs[0])) : 0;
  const kB = i =>
    i < n - 1
      ? turn(dir(T.segs[i]), dir(T.segs[i + 1]))
      : closed && n > 1
        ? turn(dir(T.segs[n - 1]), dir(T.segs[0]))
        : 0;
  const opt = { col: e.col === 'white' ? '#f4f8f4' : undefined, tag: 'Шинопровод встроенный (рамка)' };
  T.segs.forEach((sg, i) => {
    const u = dir(sg),
      nx = -u.y,
      ny = u.x;
    const edges = [0];
    let acc = 0;
    for (const L of C_.segPieces[i]) edges.push((acc += L));
    edges[edges.length - 1] = sg.L;
    for (let k = 0; k + 1 < edges.length; k++) {
      const s0 = edges[k],
        s1 = edges[k + 1];
      if (s1 - s0 < 0.3) continue;
      const k0 = k === 0 ? kA(i) : 0,
        k1 = k + 2 === edges.length ? kB(i) : 0;
      profileExtrude(
        mb,
        id,
        (s, q, v) => {
          const ss = s === s0 ? s + k0 * q : s === s1 ? s - k1 * q : s;
          return [sg.a.x + u.x * ss + nx * q, sg.a.y + u.y * ss + ny * q, zb + v];
        },
        s0,
        s1,
        {
          ...opt,
          open0: k > 0 || !!k0 || (closed && n > 1 && i === 0),
          open1: k + 2 < edges.length || !!k1 || (closed && n > 1 && i === n - 1)
        }
      );
    }
  });
  return true;
}
/* ---------- трек: угловые/прямые соединители и заглушки строго в габарите профиля ---------- */
/** 3D model of a track: profile segments, corner/straight connectors and end caps strictly within the profile section. */
function buildTrack3(e) {
  const K = TRK[e.kind] || TRK.mag48;
  const { W: W_, H: H_, FL } = trackSize(e);
  const z = trackZ(e) - (e.mount === 'susp' ? +e.drop || 400 : 0);
  const mb = MB();
  const col = e.col === 'white' ? '#f4f8f4' : '#1c1c1c';
  const C_ = trackCut(e);
  const T = trackPath(e);
  const n = T.segs.length;
  const closed = !C_.caps;
  const CAP = 4;
  const capCol = e.col === 'white' ? '#e2e4e6' : '#3a3e43',
    jCol = e.col === 'white' ? '#c9cdd2' : '#4a5057';
  const rec = e.mount === 'recessed';
  const mid = trackModelId(e);
  const sec = (a, b, c1, tag, alsoBus) => {
    if (dist(a, b) < 0.3) return;
    if (rec) {
      mb.tag(tag || 'Шинопровод встроенный (рамка)');
      mb.obox([a.x, a.y, z - 1], [b.x, b.y, z - 1], FL, 2, c1);
      mb.tag('Канал шинопровода');
      mb.obox([a.x, a.y, z + H_ / 2], [b.x, b.y, z + H_ / 2], W_, H_, c1 === col ? '#1b1d20' : c1);
    } else {
      mb.tag(tag || (e.mount === 'susp' ? 'Шинопровод подвесной' : 'Шинопровод накладной'));
      mb.obox([a.x, a.y, z - H_ / 2], [b.x, b.y, z - H_ / 2], W_, H_, c1);
      if (alsoBus) {
        mb.tag('Токоведущие шины');
        mb.obox([a.x, a.y, z - H_ + 0.6], [b.x, b.y, z - H_ + 0.6], W_ * 0.45, 1.2, '#c9a640');
      }
    }
  };
  const ang = i => {
    if (i <= 0 || i >= e.pts.length - 1) return 180;
    const a = nrm(sub(e.pts[i], e.pts[i - 1])),
      b = nrm(sub(e.pts[i + 1], e.pts[i]));
    return Math.acos(clamp(dot(a, b), -1, 1)) / D2R;
  };
  const half = FL / 2;
  const placed = mid && trackProfilePut(mb, e, mid, z, T, C_, closed);
  if (mid && !placed) {
    // the model is loading: a plain box of the size of the program, nothing else
    mb.tag('Шинопровод (заглушка по габариту)');
    for (const s of T.segs)
      mb.obox([s.a.x, s.a.y, z + (rec ? H_ / 2 : -H_ / 2)], [s.b.x, s.b.y, z + (rec ? H_ / 2 : -H_ / 2)], W_, H_, col);
  }
  if (!mid)
    T.segs.forEach((s, i) => {
      const u = nrm(sub(s.b, s.a));
      const angA = ang(i),
        angB = ang(i + 1);
      // trim at corners (90° → квадрат угла W×W), at open ends → место под заглушку
      const tA = i === 0 ? (closed ? 0 : CAP) : Math.abs(angA - 90) < 2 ? half : 0,
        tB = i === n - 1 ? (closed ? 0 : CAP) : Math.abs(angB - 90) < 2 ? half : 0;
      const a = add(s.a, mul(u, tA)),
        b = sub(s.b, mul(u, tB));
      // joints between sticks inside the segment
      const cuts = [];
      let acc = 0;
      for (const L of C_.segPieces[i].slice(0, -1)) {
        acc += L;
        cuts.push(acc);
      }
      let prev = a;
      const J = 1.6;
      for (const c of cuts) {
        const q = add(s.a, mul(u, c));
        const q0 = sub(q, mul(u, J / 2)),
          q1 = add(q, mul(u, J / 2));
        sec(prev, q0, col, null, true);
        sec(q0, q1, jCol, 'Соединитель прямой (внутренний)');
        prev = q1;
      }
      sec(prev, b, col, null, true);
      if (i === 0 && !closed) sec(s.a, a, '#3a3f45', 'Ввод питания (торцевой)');
      if (i === n - 1 && !closed) sec(b, s.b, capCol, 'Заглушка торцевая');
    });
  for (let i = 1; i < e.pts.length - 1 && !mid; i++) {
    const d = ang(i);
    if (d < 1) continue;
    const q = e.pts[i];
    const u1 = nrm(sub(e.pts[i], e.pts[i - 1]));
    if (Math.abs(d - 90) < 2) {
      sec(sub(q, mul(u1, half)), add(q, mul(u1, half)), jCol, 'Соединитель угловой 90° (в габарите профиля)');
    } else sec(sub(q, mul(u1, 0.8)), add(q, mul(u1, 0.8)), jCol, 'Соединитель гибкий');
  }
  mb.tag('Ввод питания: кабель в потолок');
  // from the top of the profile model the cable goes up (the open channel below it is empty); from the box stand-in — as before
  const cz0 = placed ? z + profileInfo(mid).profile.h : z;
  mb.cyl(e.pts[0].x, e.pts[0].y, cz0, Math.max(cz0 + 40, z + (rec ? H_ + 40 : 40)), 3, '#2b2f35', 8);
  if (e.mount === 'susp') {
    mb.tag('Тросовые подвесы');
    for (let t = 150; t < T.L; t += Math.min(1200, T.L / Math.max(1, Math.ceil(T.L / 1200)))) {
      const q = trackAt(e, t).p;
      mb.cyl(q.x, q.y, z, trackZ(e), 1.2, '#9aa1a9', 6);
    }
  }
  if (C_.drivers.length && K.volt < 230) {
    mb.tag(`Блок питания ${C_.drivers.join('+')} Вт`);
    const q = e.pts[0];
    mb.box(q.x + 60, q.y - 25, trackZ(e) + 5, q.x + 300, q.y + 25, trackZ(e) + 45, '#c7ccd2');
  }
  return meshGroup(mb.meshes(), { edges: true });
}

/* ---------- tools ---------- */
defineTools({
  track: {
    command: { t: 'ТРЕК', m: mkTrack, a: ['track', 'трек', 'шинопровод'] },
    title: 'Трековое освещение · ТРЕК',
    icon: '<path d="M2 6h16"/><path d="M2 8.5h16" opacity=".5"/><circle cx="6" cy="13" r="2.3"/><path d="M6 8.5v2.2"/><circle cx="14" cy="13" r="2.3"/><path d="M14 8.5v2.2"/>',
    help: 'Трек: точки трассы, первая — ввод питания. Встроенный/накладной/подвесной, магнитный 48/24 В или однофазный. Раскрой хлыстов 3/2 м, соединители, заглушки и блоки питания считаются сами.'
  },
  tmod: {
    command: { t: 'МОДУЛЬ ТРЕКА', m: mkTMod, a: ['tmod', 'модуль', 'трекмодуль'] },
    title: 'Модуль трека · МОДУЛЬ',
    icon: '<path d="M3 5h14"/><path d="M10 5v3"/><path d="M7 8h6l-1.5 6h-3z"/>',
    help: 'Модуль трека: щёлкните на треке — модуль встанет в это место; положение и тип меняются в свойствах.'
  }
});
