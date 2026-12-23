/**
 * blocks/plumbing/water-outlet
 *
 * The wall outlet «Вывод воды» (fixture kind `wout`): the place on a wall where the water pipes come out for a washbasin, a sink, a washing machine, a bidet or a cistern and
 * where the drain leaves the wall. Three versions: on a mounting bar (one or two wall elbows on a plate), without a bar (separate wall elbows) and in a TECEprofil module
 * (washbasin 9310000 + kit 9020033 / 9020034, bidet 9330000, WC modules 9300000 / 9300001 / 9300040 / 9300079). The supply is PEX Ø16 / 20 (TECE elbows 768516 / 768520, the bar
 * plate 720528 of the library) or PPR Ø20 / 25 (the standard wall elbows, parametric graphics); the drain stub K1 DN32 / 40 / 50 comes out of the wall below the outlets; an angle
 * valve Schell Comfort (library type `angv`) can stand on every outlet. A new outlet on a bar stands on a TECE mounting plate (`cfg.fix`: 'auto' or the article, mount-plates.js; an outlet
 * of an older project has no such field and keeps its bar), with the elbow `cfg.elb` ('auto', 'std' or the article of a longer one), the plate sunk by hand (`cfg.sink`), the thread cut flush (`cfg.trim`)
 * and the backing in a frame (`cfg.bar`: 'ply' by default, 'pn', 'wood'; pipe-inwall.js); a third outlet (`cfg.sys` 'hgc' / 'hgh'), the Seal System (`cfg.seal`), the insulation under the elbows (`cfg.snd`). The ports are those of any fixture (the water pipes go to them by «Подключение», the auto layout sees them as
 * consumers, the drain port is an ordinary `k` port with `d` and `dir`). An appliance placed in front of an outlet takes it as its connection (woutFeeds, the button in its properties).
 */
import { S } from '../../core/document.js';
import { dist, dot, sub } from '../../core/geom.js';
import { addEnt, changed, pushUndo } from '../../core/history.js';
import { libModel, libModelInfo, libModelPut, libModelsOf } from '../catalog/index.js';
import { LP, devF, devS } from '../routing/index.js';
import { esc } from '../uikit/index.js';
import { FIXK, FIX_ACT, FIX_INFO } from './fixtures.js';
import {
  MTP_SND,
  mtpBuild,
  mtpBuildSeal,
  mtpElbOptions,
  mtpElbRec,
  mtpExt,
  mtpIssues,
  mtpKey,
  mtpKit,
  mtpNoPlate,
  mtpOptions,
  mtpRows,
  mtpSealRows,
  mtpSeat
} from './mount-plates.js';
import { fitFind, fitPort, fitRow, fitSleeve, fitXf } from './pipe-fit.js';
import { PSYS, portsOf } from './pipes.js';
import { WV_ELB, wvFace, wvOut, wvValve } from './wall-valve.js';

/** Purposes: name, default height of the outlet axes above the finished floor, library modules of the in-module version. */
const WOUT_USE = {
  basin: { n: 'раковина', h: 550, mods: ['9310000'], vart: '052170699' },
  sink: { n: 'мойка', h: 500, mods: [], vart: '052170699' },
  washer: { n: 'стиральная / посудомоечная машина', h: 900, mods: [], vart: '033000699' },
  bidet: { n: 'биде', h: 350, mods: ['9330000'], vart: '052170699' },
  wc: { n: 'унитаз (бачок)', h: 300, mods: ['9300000', '9300001', '9300040', '9300079'], vart: '049070699' }
};
const WOUT_MODE = { bar: 'на планке', bare: 'без планки (отдельные уголки)', mod: 'в модуле TECEprofil' };
const WOUT_SYS = {
  hg: 'ХВС + ГВС',
  h: 'только ХВС',
  g: 'только ГВС',
  hgc: 'ХВС + ГВС + рециркуляция',
  hgh: 'ХВС + ГВС + ХВС (фильтр)'
};
/** The systems of the outlets from left to right. */
const WOUT_OUTS = {
  hg: ['hvs', 'gvs'],
  h: ['hvs'],
  g: ['gvs'],
  hgc: ['hvs', 'gvs', 'gvc'],
  hgh: ['hvs', 'gvs', 'hvs']
};
const WOUT_SYS_N = { hvs: 'ХВС', gvs: 'ГВС', gvc: 'рециркуляция ГВС' };
const WOUT_PPR = '#d5dadd',
  WOUT_BRASS = '#c8a24a',
  WOUT_ZN = '#aeb4ba',
  WOUT_PP = '#8a8f96';
const WOUT_WY = 20; // the axes of the wall elbows from the wall surface, mm (as of the module outlets)
const WOUT_SEWY = 70; // the end of the drain stub from the wall surface, mm

/** The backing of a TECE plate between the studs of a frame: the sheet of plywood (the decision of the owner 2026-12-23) or a cross-piece. */
export const WOUT_BAR = { ply: 'фанера 18 мм, лист между стойками', pn: 'профиль ПН 28/27', wood: 'брус 50×50' };
/** Normalised parameters of an outlet: the version, the heights, the outlets (system, x), the pipe, the drain. base — its plate as it is before the program sinks it (for the outlet on the other side of the wall). */
function woutGeo(e, base = false) {
  const c = e.cfg || {},
    U = WOUT_USE[c.use] || WOUT_USE.basin;
  const mode = c.mode === 'mod' && U.mods.length ? 'mod' : c.mode === 'bare' ? 'bare' : 'bar';
  const mod = mode === 'mod' ? (U.mods.includes(c.mod) ? c.mod : U.mods[0]) : null;
  const mi = mod ? libModelInfo('tece-' + mod) : null;
  // three outlets — only on a plate / without a bar: a module of the frame has two places
  const sys = WOUT_SYS[c.sys] ? (mode === 'mod' && WOUT_OUTS[c.sys].length > 2 ? 'hg' : c.sys) : 'hg';
  const three = WOUT_OUTS[sys].length > 2;
  const pitch = Math.max(c.fix || three ? 75 : 80, Math.min(three ? 100 : 200, +c.pitch || (three ? 75 : 150)));
  const ppr = c.pipe === 'ppr';
  const d = ppr ? (+c.d === 25 ? 25 : 20) : +c.d === 20 ? 20 : 16;
  const h = +c.h > 0 ? +c.h : U.h;
  const fin = mode === 'mod' ? 0 : wvFace(e, h);
  const off = mode === 'mod' ? Math.max(0, +c.off || 150) : 0;
  let outs;
  if (mode === 'mod' && c.use === 'wc' && mi) {
    const q = (mi.ports || []).find(p => p.id === 'inlet');
    outs = [{ s: 'hvs', x: q ? -Math.abs(q.p[0]) : -235, y: q ? off + q.p[1] : off + 80, z: q ? q.p[2] : 1020 }];
  } else {
    // bar / bare: the port stands on the finished face (the end of the thread of the elbow sunk into the wall); in a module — as the module outlets
    const y = mode === 'mod' ? off + WOUT_WY : fin;
    const so = WOUT_OUTS[sys];
    outs = so.map((s, i) => ({ s, x: (i - (so.length - 1) / 2) * pitch, y, z: h, ...(i > 1 ? { opt: true } : {}) }));
  }
  // the drain: the stub from the wall (bar / bare) or the outlet of the siphon of the module
  let sew = null;
  const sd = [0, 32, 40, 50].includes(+c.sew) ? +c.sew : 0;
  if (mode === 'mod') {
    const kit = c.use === 'basin' ? 'tece-' + (c.kit === '9020034' ? '9020034' : '9020033') : null;
    const kp = kit && c.kit === '9020034' ? (libModelInfo(kit).ports || []).find(p => p.id === 'drain') : null;
    const mp = mi ? (mi.ports || []).find(p => p.id === 'drain' || p.id === 'sewer110') : null;
    const src = kp || mp;
    if (src) {
      const dz = kp ? (libModelInfo(kit).meta || {}).dz || 0 : 0;
      sew = {
        x: src.p[0],
        y: off + src.p[1],
        z: src.p[2] + dz,
        d: kp || mp.id === 'drain' ? src.d : 110,
        dir: [0, 0, -1]
      };
    }
  } else if (sd) sew = { x: 0, y: WOUT_SEWY, z: h - (+c.sewDz > 0 ? +c.sewDz : 450), d: sd, dir: [0, 1, 0] };
  const vart = c.vart && c.vart !== 'auto' ? c.vart : U.vart;
  const seal = !!c.seal && mode !== 'mod' && !ppr;
  // the TECE plate of an outlet with the field cfg.fix (the outlets of the older projects have none: their bar stays as it was)
  const seatQ =
    c.fix && mode === 'bar' && !ppr
      ? {
          e,
          fix: c.fix,
          n: outs.length,
          pitch,
          d,
          fin,
          snd: c.snd || 'pad',
          seal,
          elb: c.elb,
          sinkA: !base && !!c.sinkA,
          sink: c.sinkA ? 0 : Math.max(0, +c.sink || 0),
          trim: !c.sinkA && !!c.trim,
          z: h + (e.z || 0),
          opp: base ? null : () => woutOpp(e)
        }
      : null;
  const seat = seatQ && woutElbowRec(d) ? mtpSeat(seatQ) : null;
  // the port is the mouth of the thread itself (or of the extension), not the finished face
  if (seat && seat.elb) for (const o of outs) o.y = seat.port;
  return {
    c,
    U,
    mode,
    mod,
    mi,
    sys,
    pitch,
    ppr,
    d,
    h,
    off,
    fin,
    outs,
    sew,
    valve: !!c.valve && mode !== 'mod',
    vart,
    seal,
    seatQ,
    seat
  };
}
/** The outlets with a TECE plate near the outlet e on the same wall: [{ st (the seat before it is sunk by the program), z, auto (it looks for its depth too) }] — mount-plates.js mtpRoom takes those of the other side. */
function woutOpp(e) {
  const out = [];
  for (const f of S.ents) {
    if (f === e || f.type !== 'fix' || f.kind !== 'wout' || !(f.cfg || {}).fix || dist(f.p, e.p) > 1200) continue;
    const g = woutGeo(f, true);
    if (g.seat && g.seat.W) out.push({ st: g.seat, z: g.h + (f.z || 0), auto: !!f.cfg.sinkA });
  }
  return out;
}
/** The seat of the TECE mounting plate of the outlet f (mount-plates.js mtpSeat) with its finished face `fin`, or null (another kind, an old bar, no plate): the chase, the niche and the cross-piece are cut by it (pipe-inwall.js). */
export function woutSeat(f) {
  if (!f || f.kind !== 'wout' || !(f.cfg || {}).fix) return null;
  const g = woutGeo(f);
  return g.seat ? { ...g.seat, fin: g.fin, bar: g.c.bar || '', xs: g.outs.map(o => o.x) } : null;
}
/** The remarks of the mounting plate of the outlet f: [{ lvl, msg }] (mount-plates.js); an outlet of an older project has none. */
export function woutIssues(f) {
  if (!f || f.kind !== 'wout' || !(f.cfg || {}).fix) return [];
  const g = woutGeo(f);
  if (!g.seatQ) return [];
  return g.seat ? mtpIssues(g.seat, g.seatQ, g.h) : [{ lvl: 'bad', msg: mtpNoPlate(g.seatQ) }];
}
/** The record of the walle elbow for the pipe Ø d, thread ½″ (null until the library is known). */
const woutElbowRec = d => fitFind('walle', x => x.meta.d[0] === d && x.meta.thr === '1/2');
/** The record of the bar plate of the library (two outlets 150 apart) or null. */
const woutPlateRec = () => fitFind('plate2', () => true);
/** The library id of an article of the TECE part 2. */
const woutId = art => 'tece-' + art;
/** True when the TECE elbow is used for the outlets (PEX, the record exists). */
const woutPex = g => !g.ppr && !!woutElbowRec(g.d);

FIXK.wout = {
  n: 'Вывод воды со стены',
  cat: 1,
  cfg: () => ({
    use: 'basin',
    mode: 'bar',
    sys: 'hg',
    pitch: 150,
    pipe: 'pex',
    d: 16,
    h: 0,
    sew: 50,
    sewDz: 450,
    valve: false,
    vart: 'auto',
    mod: '9310000',
    kit: '9020033',
    off: 150
  }),
  // a new outlet (the command, the button of an appliance): the plate is chosen by the program; the samples and the older projects have no field and keep their bar
  cfgNew: () => ({ fix: 'auto', snd: 'pad', seal: false, elb: 'auto', bar: 'ply', sinkA: true, sink: 0, trim: false }),
  fitOwn: true,
  ports(e) {
    const g = woutGeo(e);
    const out = g.outs.map(o => ({
      s: o.s,
      d: g.d,
      x: o.x,
      y: o.y,
      z: o.z,
      thr: '1/2',
      elb: woutPipeEnd(g, o),
      ...(o.opt ? { opt: true } : {}),
      n: `${WOUT_SYS_N[o.s]} ½″ (водорозетка${g.valve ? ', угловой вентиль' : ''})`
    }));
    if (g.sew)
      out.push({ s: 'k', d: g.sew.d, x: g.sew.x, y: g.sew.y, z: g.sew.z, dir: g.sew.dir, n: `выпуск К1 Ø${g.sew.d}` });
    return out;
  },
  plan(e) {
    const g = woutGeo(e),
      w =
        g.mode === 'mod'
          ? g.mi && g.mi.meta
            ? g.mi.meta.W || 500
            : 500
          : g.outs.length > 1
            ? (g.outs.length - 1) * g.pitch + 80
            : 60,
      y1 = g.mode === 'mod' ? g.off + 40 : 40;
    return [
      {
        poly: [
          [-w / 2, 0],
          [w / 2, 0],
          [w / 2, y1],
          [-w / 2, y1]
        ]
      },
      ...g.outs.map(o => ({ circ: [o.x, 0, 14] })),
      ...(g.sew && g.sew.dir[1] ? [{ circ: [g.sew.x, 0, g.sew.d / 2 + 4], dash: true }] : [])
    ];
  },
  k3(e) {
    const g = woutGeo(e);
    const ids = [
      ...(g.mod ? [woutId(g.mod)] : []),
      ...(g.mode === 'mod' && g.c.use === 'basin'
        ? [woutId(g.c.kit === '9020034' ? '9020034' : '9020033'), woutId('9020041')]
        : []),
      ...(g.valve ? [woutId(g.vart)] : [])
    ];
    const ok = ids.map(i => !!libModel(i));
    const el = woutElbowRec(g.d),
      pl = woutPlateRec();
    return [
      g.c,
      ok,
      !!el && !!libModel(el.id),
      !!pl && !!libModel(pl.id),
      g.fin,
      ...(g.seat || g.seal
        ? [mtpKey(g.seat, g.seal), g.seal && ['704801', '704803'].map(a => !!libModel(woutId(a)))]
        : [])
    ];
  },
  build(mb, e) {
    const g = woutGeo(e);
    if (g.mode === 'mod') woutBuildMod(mb, g);
    else {
      if (g.seat) woutBuildSeat(mb, g);
      else {
        if (g.mode === 'bar') woutBuildBar(mb, g);
        for (const o of g.outs) woutElbow(mb, g, o);
        if (g.seal)
          mtpBuildSeal(
            mb,
            g.outs.map(o => o.x),
            g.h,
            g.fin,
            g.fin
          );
      }
      if (g.sew) woutStub(mb, g.sew);
    }
    if (g.valve) for (const o of g.outs) woutValve(mb, g, o);
  },
  panel(e) {
    const g = woutGeo(e),
      U = g.U;
    const mods = U.mods.map(a => [a, 'TECE ' + a + ' ' + ((libModelInfo(woutId(a)) || {}).name || '')]);
    return [
      ['Назначение', 'cfg.use', 's', Object.entries(WOUT_USE).map(([k, v]) => [k, v.n])],
      ['Исполнение', 'cfg.mode', 's', Object.entries(WOUT_MODE).filter(([k]) => k !== 'mod' || U.mods.length)],
      ...(g.mode === 'mod'
        ? [
            ['Модуль', 'cfg.mod', 's', mods],
            ...(g.c.use === 'basin'
              ? [
                  [
                    'Монтажный комплект',
                    'cfg.kit',
                    's',
                    [
                      ['9020033', 'TECE 9020033 (сифон отдельно)'],
                      ['9020034', 'TECE 9020034 (сифон встроен)']
                    ]
                  ]
                ]
              : []),
            ['Лицевая плоскость от стены, мм', 'cfg.off', 'n']
          ]
        : []),
      ...(g.mode === 'mod' && g.c.use === 'wc'
        ? []
        : [
            [
              'Водорозетки',
              'cfg.sys',
              's',
              Object.entries(WOUT_SYS).filter(([k]) => g.mode !== 'mod' || WOUT_OUTS[k].length < 3)
            ]
          ]),
      ...(g.mode === 'bar' ? woutFixRows(g) : []),
      ...(g.mode !== 'mod' && !g.ppr ? [['Гидроизоляция вывода (Seal System)', 'cfg.seal', 'b']] : []),
      ...(g.mode === 'bar' ? [[g.c.fix ? 'Межосевое, мм (75–200)' : 'Межосевое, мм (80–200)', 'cfg.pitch', 'n']] : []),
      ...(g.mode === 'bare' ? [['Межосевое, мм (80–200)', 'cfg.pitch', 'n']] : []),
      ['Высота осей от чистого пола, мм (0 — по назначению)', 'cfg.h', 'n'],
      [
        'Подводка',
        'cfg.pipe',
        's',
        [
          ['pex', 'PEX (TECE, пресс)'],
          ['ppr', 'PPR (пайка)']
        ]
      ],
      ['Ø подводки', 'cfg.d', 's', (g.ppr ? [20, 25] : [16, 20]).map(x => [x, 'Ø' + x])],
      ...(g.mode === 'mod'
        ? []
        : [
            [
              'Выпуск канализации К1',
              'cfg.sew',
              's',
              [
                [0, 'нет'],
                [32, 'DN32'],
                [40, 'DN40'],
                [50, 'DN50']
              ]
            ],
            ['Выпуск ниже осей, мм', 'cfg.sewDz', 'n'],
            ['Угловой вентиль Schell', 'cfg.valve', 'b'],
            [
              'Вентиль',
              'cfg.vart',
              's',
              [
                ['auto', 'по назначению'],
                ['052170699', 'Schell 052170699 ½″×½″'],
                ['049070699', 'Schell 049070699 ½″×⅜″'],
                ['033000699', 'Schell 033000699 ½″×¾″ (машины)']
              ]
            ]
          ])
    ];
  },
  info: e => {
    const g = woutGeo(e);
    return [
      'Состав вывода',
      `${WOUT_MODE[g.mode]}, ${g.ppr ? 'PPR' : 'PEX'} Ø${g.d}`,
      `<p class="hint">${esc(woutSummary(g))}</p>` +
        woutIssues(e)
          .map(
            i =>
              `<p class="hint"${i.lvl === 'info' ? '' : ` style="color:var(--${i.lvl === 'bad' ? 'bad' : 'warn'})"`}>${esc(i.msg)}</p>`
          )
          .join('')
    ];
  },
  onSet(e, p, v) {
    const c = e.cfg;
    if (p === 'cfg.use') {
      const U = WOUT_USE[v];
      if (!U) return;
      c.h = 0;
      c.mod = U.mods[0] || c.mod;
      if (!U.mods.length && c.mode === 'mod') c.mode = 'bar';
      c.vart = 'auto';
    }
    // from the automatic depth to a manual one: the plate stays where the program put it
    if (p === 'cfg.sinkA' && !v)
      c.sink = Math.round((woutGeo({ ...e, cfg: { ...c, sinkA: true } }).seat || {}).rec || 0);
    if (p === 'cfg.pipe') c.d = v === 'ppr' ? 20 : 16;
    // three outlets stand 75 mm apart (the holes of the plate 721005); back to two — the usual 150
    if (p === 'cfg.sys' && c.fix) {
      if (WOUT_OUTS[v] && WOUT_OUTS[v].length > 2) {
        c.pitch = 75;
        if (mtpKit(c.fix)) c.fix = 'auto';
      } else if (+c.pitch === 75) c.pitch = 150;
    }
    const K = p === 'cfg.fix' ? mtpKit(v) : null;
    if (K) {
      // a kit is one article: its pitch, two elbows for the pipe Ø16
      c.pitch = K.pitch;
      c.d = 16;
      c.pipe = 'pex';
      if ((WOUT_OUTS[c.sys] || []).length !== 2) c.sys = 'hg';
    }
    // the sound element and the sleeve of the Seal System do not go together (the note of the catalogue, p. 22): the box 718031 is for the sleeve
    if (p === 'cfg.seal' && v && c.snd === 'foam') c.snd = 'box';
    if (p === 'cfg.snd' && v === 'foam') c.seal = false;
    for (const k of ['d', 'sew', 'pitch', 'h', 'sewDz', 'off', 'sink']) if (p === 'cfg.' + k) c[k] = +c[k];
  },
  spec: e => woutRows(woutGeo(e))
};
/** A short text for the tooltip / the panel: the full composition of the outlet. */
function woutSummary(g) {
  const n = g.outs.length;
  const parts = [`водорозеток ${n}, ось на ${g.h} мм от чистого пола`];
  if (g.seat)
    parts.push(
      `${g.seat.kit ? 'комплект' : 'пластина'} TECE ${g.seat.art}${g.c.fix === 'auto' ? ' (авто)' : ''}, глубина ${g.seat.P.L[3]} мм`,
      ...(g.seat.elb && g.seat.elb.art
        ? [`уголок TECE ${g.seat.elb.art} (${g.seat.elb.len} мм)${g.c.elb === 'auto' ? ' — авто' : ''}`]
        : []),
      `торец резьбы уголка ${g.seat.ext > 0.5 ? `на ${Math.round(g.seat.ext)} мм глубже чистовой поверхности${mtpExt(g.seat) ? ' (удлинитель ½″)' : ''}` : g.seat.over > 0.5 ? `на ${Math.round(g.seat.over)} мм выступает из чистовой поверхности` : 'на чистовой поверхности'}`,
      ...(g.seat.cut > 0.5 ? [`уголок подрезан на ${Math.round(g.seat.cut)} мм`] : []),
      ...(g.seat.rec > 0.5 ? [`полки утоплены на ${Math.round(g.seat.rec)} мм`] : [])
    );
  else if (g.mode === 'bar')
    parts.push(woutPex(g) ? 'планка TECE 720528 / оцинкованная' : 'оцинкованная П-образная планка');
  if (g.mod) parts.push('модуль TECE ' + g.mod);
  if (g.sew) parts.push(`выпуск К1 Ø${g.sew.d} на ${Math.round(g.sew.z)} мм`);
  if (g.seal) parts.push('гидроизоляция Seal System: муфта и манжета на каждый вывод');
  if (g.valve) parts.push('угловые вентили Schell ' + g.vart);
  return parts.join('; ');
}
/** The elbow of one outlet: the TECE wall elbow (PEX) or the parametric one (PPR / models not loaded); the pipe comes from below. A bar / bare outlet sinks it into the wall: the end of its thread is on the port (the finished face). */
function woutElbow(mb, g, o0) {
  const o = g.mode === 'mod' ? o0 : { ...o0, y: o0.y - WV_ELB };
  const rec = woutPex(g) ? mtpElbRec(g.seat) || woutElbowRec(g.d) : null,
    M = rec ? libModel(rec.id) : null;
  if (rec && M) {
    const X = fitXf([o.x, o.y, o.z], rec.meta.c, fitPort(rec, 'a').dir, fitPort(rec, 'b').dir, [0, 0, -1], [0, 1, 0]);
    const cut = g.seat && g.seat.cut ? g.seat.yT : null; // the thread is cut flush with the finish
    libModelPut(
      mb,
      M,
      ['body'],
      cut == null
        ? X
        : (a, b, c) => {
            const p = X(a, b, c);
            return [p[0], Math.min(p[1], cut), p[2]];
          }
    );
    return;
  }
  const r = g.d / 2 + 2,
    col = g.ppr ? WOUT_PPR : WOUT_BRASS;
  mb.tag(g.ppr ? `Уголок PPR Ø${g.d} × ½″ (водорозетка)` : 'Уголок для PEX с настенным креплением');
  mb.tube([o.x, o.y, o.z - 60], [o.x, o.y, o.z], r, col, 12);
  const th = g.mode === 'mod' ? 28 : WV_ELB - 14; // the body of the elbow, then the thread to the end
  mb.tube([o.x, o.y, o.z], [o.x, o.y + th, o.z], r, col, 12);
  mb.tag('Резьба ½″ (латунь)');
  mb.tube([o.x, o.y + th, o.z], [o.x, o.y + th + 18, o.z], 11, WOUT_BRASS, 12);
  mb.tag('Маркировка системы');
  mb.tube([o.x, o.y, o.z - 70], [o.x, o.y, o.z - 60], r + 0.5, (PSYS[o.s] || PSYS.hvs).col, 12);
}
/** The rows of the panel of an outlet on a bar: the fixing (the plate or the kit; an outlet of an older project keeps «как в проекте» until another one is chosen) and the insulation of a loose plate. */
function woutFixRows(g) {
  if (g.ppr) return [];
  return [
    ['Крепление', 'cfg.fix', 's', [...(g.c.fix ? [] : [['', 'планка (как в старом проекте)']]), ...mtpOptions()]],
    ...(g.c.fix && !mtpKit(g.c.fix)
      ? [
          ['Под уголком', 'cfg.snd', 's', Object.entries(MTP_SND)],
          [
            'Уголок',
            'cfg.elb',
            's',
            [...(g.c.elb ? [] : [['', 'обычный с удлинителем (как в старом проекте)']]), ...mtpElbOptions(g.d)]
          ]
        ]
      : []),
    ...(g.c.elb ? [['Утопить пластину автоматически (торец резьбы — на чистовую)', 'cfg.sinkA', 'b']] : []),
    ...(g.c.elb && !g.c.sinkA ? [['Утопить пластину, мм', 'cfg.sink', 'n']] : []),
    ...(!g.c.sinkA && g.seat && g.seat.elb && g.seat.elb.art
      ? [['Подрезать по чистовой (фреза TECE 740131)', 'cfg.trim', 'b']]
      : []),
    ...(g.c.fix && g.seat && g.seat.W && g.seat.W.frame
      ? [
          [
            'Закладная в каркасе',
            'cfg.bar',
            's',
            [...(g.c.bar ? [] : [['', 'профиль ПН 28/27 (как в старом проекте)']]), ...Object.entries(WOUT_BAR)]
          ]
        ]
      : [])
  ];
}
/** An outlet on a TECE plate: the plate (or the whole kit), the elbows on it, the extension from a thread to the finished face, the Seal System. */
function woutBuildSeat(mb, g) {
  const st = g.seat,
    xs = g.outs.map(o => o.x);
  const done = mtpBuild(mb, st, xs, g.h);
  for (const o of g.outs) {
    if (!done) woutElbow(mb, g, { ...o, y: st.axis + WV_ELB });
    if (st.elb && !mtpExt(st)) {
      // the thread comes to the finish itself: the hole in the tile with the real mouth in it (thin rings over the face: the finish is drawn without holes)
      if (st.over > 0.5) continue;
      mb.tag('Отверстие в отделке под уголок');
      mb.tube([o.x, g.fin + 0.2, o.z], [o.x, g.fin + 0.7, o.z], 16, '#3a3226', 28);
      mb.tag('Резьба ½″ (латунь)');
      mb.tube([o.x, g.fin + 0.2, o.z], [o.x, g.fin + 1, o.z], 13.2, WOUT_BRASS, 28);
      mb.tube([o.x, g.fin + 0.2, o.z], [o.x, g.fin + 1.3, o.z], 10.2, '#3a3226', 24);
      continue;
    }
    // the mouth of the thread at the finished face: the extension, or the end of the elbow itself; 1 mm over the face — in front of the picture of the cut in the board (pipe-inwall.js)
    mb.tag(mtpExt(st) ? 'Удлинитель ½″' : 'Резьба ½″ (латунь)');
    mb.tube([o.x, st.yT, o.z], [o.x, g.fin + 1.1, o.z], 12, WOUT_BRASS, 20);
    mb.tube([o.x, g.fin, o.z], [o.x, g.fin + 1.3, o.z], 9.3, '#3a3226', 20);
  }
  if (g.seal) mtpBuildSeal(mb, xs, g.h, st.yT, g.fin);
}
/**
 * Where the pipe ends in the elbow of the outlet o and where it comes from: { conn (the kind of the port: 'press' | 'weld'), d, x, y, z, dir } in the local frame — the port of the
 * elbow that is drawn there (woutElbow); null when the outlet has no elbow of the library (the inlet of a WC module is a thread).
 */
function woutPipeEnd(g, o) {
  if (g.mode === 'mod' && g.c.use === 'wc') return null;
  const rec = g.ppr
    ? libModelsOf('plumbing', 'fit').find(m => m.meta && m.meta.fit === 'pwalle' && m.meta.d[0] === g.d)
    : (g.seat && mtpElbRec(g.seat)) || woutElbowRec(g.d);
  const mp = rec && ((rec.meta.pipe || []).find(x => x.id === 'a') || (rec.meta.pipe || [])[0]);
  if (!mp) return null;
  const y = g.mode === 'mod' ? o.y : g.seat ? g.seat.axis : o.y - WV_ELB;
  return { conn: g.ppr ? 'weld' : 'press', d: g.d, x: o.x, y, z: o.z - mp.stop, dir: [0, 0, -1] };
}
/** The mounting bar behind the outlets: the plate of the library (two outlets 150 apart, PEX) or a galvanised U channel. */
function woutBuildBar(mb, g) {
  const pl = woutPlateRec(),
    P = pl && g.outs.length === 2 && g.pitch === 150 && woutPex(g) ? libModel(pl.id) : null;
  if (P) {
    libModelPut(mb, P, ['body'], (a, b, c) => [a, b + g.fin - WV_ELB - 15, c + g.h - 20]);
    return;
  }
  const xs = g.outs.map(o => o.x),
    x0 = Math.min(...xs) - 50,
    x1 = Math.max(...xs) + 50;
  mb.tag('Монтажная планка (оцинк.)');
  mb.box(x0, 0, g.h - 22, x1, 4, g.h + 22, WOUT_ZN);
  mb.box(x0, 0, g.h - 22, x1, 14, g.h - 18, WOUT_ZN);
  mb.box(x0, 0, g.h + 18, x1, 14, g.h + 22, WOUT_ZN);
}
/** The drain stub out of the wall: a grey pipe with a socket (DN32 / 40 / 50), horizontal. */
function woutStub(mb, s) {
  if (!s.dir[1]) return;
  mb.tag(`Выпуск канализации К1 DN${s.d}`);
  mb.tube([s.x, -60, s.z], [s.x, s.y - 30, s.z], s.d / 2, WOUT_PP, 16);
  mb.tag('Раструб');
  mb.tube([s.x, s.y - 30, s.z], [s.x, s.y, s.z], s.d / 2 + 5, WOUT_PP, 16);
}
/** The angle valve Schell on an outlet: the rosette against the finished face (the stop of the thread), the hand wheel outside, the hose outlet looks down (wvValve). */
function woutValve(mb, g, o) {
  wvValve(mb, g.vart, woutValveAt(g, o));
}
/** Where the rosette of the valve of an outlet stands: on the finished face, its tail in the thread; a thread that stands out of the face carries the rosette. */
const woutValveAt = (g, o) => [o.x, Math.max(g.fin, o.y), o.z];
/** The module of the TECEprofil version: the frame (and its kit parts), the other kit, the fitting plate with the elbows, the WC module with its parts. */
function woutBuildMod(mb, g) {
  const M = libModel(woutId(g.mod)),
    off = g.off;
  const at =
    (dz = 0) =>
    (x, y, z) => [x, off + y, z + dz];
  const kit = g.c.use === 'basin' ? (g.c.kit === '9020034' ? '9020034' : '9020033') : null;
  if (M) {
    const ids = Object.keys(M.parts).filter(k => !(kit === '9020034' && k === 'kit'));
    libModelPut(mb, M, ids, at());
  }
  if (kit === '9020034') {
    const K = libModel(woutId(kit));
    if (K) libModelPut(mb, K, ['body'], at((libModelInfo(woutId(kit)).meta || {}).dz || 0));
  }
  if (g.c.use === 'wc') return;
  const P = libModel(woutId('9020041'));
  if (P) libModelPut(mb, P, ['body'], at(g.h));
  for (const o of g.outs) woutElbow(mb, g, o);
}
/** Specification rows [key, name, q, unit] of an outlet. */
function woutRows(g) {
  const rows = [];
  const n = g.outs.length;
  const tece = (m, q) => {
    const r = fitRow(m);
    rows.push([r.key, r.name, q, 'шт']);
  };
  const info = art => libModelInfo(woutId(art));
  const art = a => {
    const m = info(a);
    if (m) rows.push(['tece' + a, `TECE ${a} ${m.name}`, 1, 'шт']);
  };
  if (g.mode === 'mod') {
    art(g.mod);
    if (g.c.use === 'basin') {
      art(g.c.kit === '9020034' ? '9020034' : '9020033');
      art('9020041');
    } else if (g.c.use === 'bidet') art('9020041');
  }
  const wallPex = woutPex(g);
  if (g.seat) rows.push(...mtpRows(g.seat, n));
  else if (g.mode === 'bar' && !g.ppr) {
    const pl = woutPlateRec();
    if (pl && n === 2 && g.pitch === 150) tece(pl, 1);
    else rows.push(['wobar', 'Монтажная планка для водорозеток (оцинкованная, П-образная)', 1, 'шт']);
  } else if (g.mode === 'bar')
    rows.push(['wobar', 'Монтажная планка для водорозеток (оцинкованная, П-образная)', 1, 'шт']);
  if (g.c.use === 'wc' && g.mode === 'mod') {
    // the inlet of the module is a thread R ½″: the elbow is chosen by the pipe at its end
  } else if (!g.ppr && wallPex) {
    if (!(g.seat && g.seat.kit)) tece(mtpElbRec(g.seat) || woutElbowRec(g.d), n); // the elbows of a kit are in its row
    if (g.mode === 'mod') {
      const sl = fitSleeve('PE-Xc (PEX) сшитый полиэтилен', g.d);
      if (sl) tece(sl, n);
    }
  } else if (!g.ppr) rows.push(['wopexe' + g.d, `Уголок с настенным креплением ${g.d} × ½″ для PEX`, n, 'шт']);
  else rows.push(['woppr' + g.d, `Уголок PPR настенный (водорозетка) Ø${g.d} × ½″, внутренняя резьба`, n, 'шт']);
  if (g.sew && g.mode !== 'mod')
    rows.push(['wosew' + g.sew.d, `Выпуск канализации К1 из стены DN${g.sew.d} (труба с раструбом)`, 1, 'шт']);
  if (g.seal) rows.push(...mtpSealRows(n));
  if (g.valve)
    rows.push([
      'schell' + g.vart,
      `Schell ${g.vart} ${(info(g.vart) || {}).name || 'Угловой вентиль Schell Comfort'}`,
      n,
      'шт'
    ]);
  return rows;
}
/**
 * True when an appliance port q is served by an outlet of the wall: an outlet (kind `wout`) of the same group (water / drain) within 300 mm in the plan
 * and 400 mm in height; the check «Не подключено» does not warn then.
 */
export function woutFeeds(e, q) {
  const gq = (PSYS[q.s] || {}).g;
  for (const f of S.ents) {
    if (f.type !== 'fix' || f.kind !== 'wout' || f === e) continue;
    for (const p of portsOf(f))
      if ((PSYS[p.s] || {}).g === gq && dist(p.p, q.p) <= 300 && Math.abs((p.z || 0) - (q.z || 0)) <= 400) return true;
  }
  return false;
}
/**
 * The hose outlet [x, y, z] of the angle valve of an outlet of the wall (with the valve on) that serves the port q of the appliance e ({ s (system), x, z } in the local frame of e), in the local
 * frame of e; null when no such outlet stands within 300 mm of the port. The hose of the machine ends there (appliances.js), not at the bar or at the elbow.
 */
export function woutValveFor(e, q) {
  const gq = (PSYS[q.s] || {}).g;
  const s = devS(e),
    f = devF(e);
  let best = null,
    bd = 300;
  for (const w of S.ents) {
    if (w.type !== 'fix' || w.kind !== 'wout' || w === e) continue;
    const g = woutGeo(w);
    if (!g.valve) continue;
    for (const o of g.outs) {
      if ((PSYS[o.s] || {}).g !== gq) continue;
      const W = LP(w, o.x, woutValveAt(g, o)[1]),
        d = sub(W, e.p);
      const P = [dot(d, s), dot(d, f), (w.z || 0) + o.z - (e.z || 0)];
      const dd = Math.hypot(P[0] - q.x, P[2] - q.z);
      if (dd < bd && Math.abs(P[1]) < 300) {
        bd = dd;
        best = wvOut(P);
      }
    }
  }
  return best;
}
const WOUT_OF = { sink: 'basin', ksink: 'sink', washer: 'washer' };
/** True when a button «+ Вывод со стены» is offered for the appliance e: a sink, a kitchen sink, a washer that takes water (not a dryer). */
const woutWants = e => !!WOUT_OF[e.kind] && !(e.kind === 'washer' && e.cfg && e.cfg.type === 'dryer');
/**
 * Adds an outlet for the appliance e (one undo step): at the wall between its water ports, the height by the purpose; returns the new entity or null. A washer has its ports
 * beside the body (nobody can reach a tap behind a machine), so the outlet stands there: at the height of its taps, cold + hot as the machine takes, the drain stub at the trap height.
 */
function woutAddFor(e) {
  const use = WOUT_OF[e.kind];
  if (!use || !woutWants(e)) return null;
  const ws = portsOf(e).filter(q => q.s === 'hvs' || q.s === 'gvs');
  const xs = ws.map(q => q.x).filter(x => typeof x === 'number');
  const xc = xs.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : 0;
  const pitch = xs.length > 1 ? Math.round(Math.max(80, Math.min(200, Math.max(...xs) - Math.min(...xs)))) : 150;
  const cfg = {
    ...FIXK.wout.cfg(),
    ...FIXK.wout.cfgNew(),
    use,
    h: WOUT_USE[use].h,
    sys: use === 'washer' ? (e.cfg.water === 'ch' ? 'hg' : 'h') : 'hg',
    pitch,
    valve: use === 'washer'
  };
  if (use === 'washer') {
    cfg.vart = 'auto';
    const z = ws.length ? Math.round(ws[0].z - (e.z || 0)) : 0;
    if (z >= 900 && z <= 1200) {
      cfg.h = z;
      cfg.sewDz = z - 550; // the trap outlet of the drain stub at 550 mm
    }
  }
  const p = LP(e, xc, 0);
  pushUndo();
  const w = addEnt({ type: 'fix', kind: 'wout', p, rot: e.rot || 0, host: e.host || null, z: 0, cfg });
  changed();
  return w;
}
FIX_INFO.push(e => {
  if (!woutWants(e)) return null;
  const has = S.ents.some(f => f.type === 'fix' && f.kind === 'wout' && dist(f.p, e.p) < 600);
  return [
    'Вывод со стены',
    has ? 'есть рядом' : 'нет',
    has
      ? '<dt></dt><dd>Вывод воды рядом с прибором: подключение — к его водорозеткам.</dd>'
      : '<dt></dt><dd><button class="btn" data-xa="woutAdd">+ Вывод со стены</button></dd>'
  ];
});
FIX_ACT.push((e, a) => {
  if (a === 'woutAdd' && woutWants(e)) {
    woutAddFor(e);
    return true;
  }
});
