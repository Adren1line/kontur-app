/**
 * blocks/plumbing/asm-water
 *
 * The water supply as systems of the core of an assembly (blocks/assembly): the suppliers of the parts for a manual assembly of the MEP mode, by the
 * pattern of the sewer POLO-KAL NG (asm-sewer.js). Two series of the library, each in three media — cold water (ХВС, 'hvs'), hot water (ГВС, 'gvs'),
 * the recirculation of the hot water ('gvc'):
 *   'teceflex' / 'teceflex-gvs' / 'teceflex-gvc' — TECEflex: the pipe PE-Xc (PEX) of a coil, the press fittings of brass (the models «fit» of the library,
 *       tools/tece-fit-gen.js), the wall elbows (водорозетки) 7685xx, the mounting plates 720527 / 720528 / 721005 and the kits with elbows (720565, 721009, 765130, 720550: one article, two press ports, two threads), the insulation and the Seal System, the angle valves Schell (type «angv»); a pipe is one piece
 *       (a coil: the line is not cut), a turn of the pipe is a bend of the radius 5·D (the rule of the knowledge base «Изгиб труб PE-Xc») or an elbow;
 *   'ppr' / 'ppr-gvs' / 'ppr-gvc' — PPR PN20: the welded socket fittings of the owner's pack (no brand), the stick of 4 m (PLIB), the couplings between sticks.
 * The kinds of the parts: 'lib' — a model of the library (prm.rec), 'run' — a straight piece of the pipe (prm.d, prm.len), 'bend' — a bend of the PE-Xc pipe
 * (prm.d, prm.R, prm.ang; asm-water-mep.js), 'clamp' — a holder set by hand (asm-water-mep.js).
 * The joints (asmJoint): a pipe end ↔ a press port of the same Ø (TECEflex) or a socket for welding (PPR); two pipe ends — through the coupling of the
 * series; a bend is the same pipe (it joins a pipe end directly); a thread — male into female of the same size, the union nut and the eurocone take a male
 * thread; a port of a fixture or of the manifold takes a thread (a wall elbow, a connector) — never a bare pipe end. Two media do not join.
 * The specification rows are those of the auto route (pipes.js XT.pipe.spec): «Труба <материал> Ø<d> · В1» in metres, the coil / the sticks over the whole
 * assembly, the TECE fittings «TECE <арт> <название> (PE-Xc)» with a press sleeve 7040xx on every press end, the PPR fittings by the generic names.
 */
import { asmJoint, asmLibKit, asmLibReady, asmRecOf, asmSys, asmSystem } from '../assembly/index.js';
import { libModelInfo, libModelsOf } from '../catalog/index.js';
import {
  wtrAutoPipes,
  wtrBendPorts,
  wtrChecks,
  wtrClampAt,
  wtrClampBuild,
  wtrClampOffer,
  wtrClampReady,
  wtrClampSpec,
  wtrClampTurn,
  wtrClampWall,
  wtrFlexPorts,
  wtrFromAuto,
  wtrIsClamp,
  wtrLibBuild,
  wtrMoreRows,
  wtrPipeAxes,
  wtrPipeBuild,
  wtrPipeLen,
  wtrRodRows,
  wtrSettle,
  wtrXPort
} from './asm-water-mep.js';
import { wtrRoute } from './asm-water-route.js';
import { BEND_K } from './pipe-bend.js';
import { pipeCol } from './pipe-network.js';
import { PLIB, PSYS } from './pipes.js';

/** The series of the water: the material of the pipe (the key of PLIB / BEND_K, a part of the keys of the specification rows) and the families of the palette. */
const WTR_SER = {
  teceflex: {
    n: 'TECEflex',
    ser: 'TECE TECEflex (PE-Xc, пресс)',
    mat: 'PE-Xc (PEX) сшитый полиэтилен',
    short: 'PE-Xc',
    brand: 'TECE',
    pipe: 'pex',
    port: 'press',
    fams: [
      ['pipe', 'Трубы PE-Xc (бухта)'],
      ['bend', 'Изгибы трубы R = 5·D'],
      ['elbow', 'Уголки 90°'],
      ['tee', 'Тройники'],
      ['coupling', 'Соединения труба — труба'],
      ['reducer', 'Переходы редукционные'],
      ['walle', 'Уголки настенные (водорозетки)', ['walle', 'walle2']],
      ['elbowf', 'Уголки с внутренней резьбой'],
      ['elbowm', 'Уголки с ниппелем'],
      ['thrf', 'Соединения с внутренней резьбой'],
      ['thrm', 'Соединения с ниппелем'],
      ['nut', 'Соединения с накидной гайкой'],
      ['euro', 'Соединения Евроконус (к коллектору)'],
      ['mkit', 'Монтажные комплекты с уголками'],
      ['plate2', 'Монтажные пластины', ['plate1', 'plate2', 'plate3']],
      ['snd', 'Шумоизоляция уголков, саморезы', ['pad', 'foam', 'screw']],
      ['seal', 'Гидроизоляция Seal System'],
      ['angv', 'Угловые вентили Schell']
    ]
  },
  ppr: {
    n: 'PPR',
    ser: 'PPR PN20 (сварка)',
    mat: 'PPR PN20 армированный',
    short: 'PPR',
    brand: '—',
    pipe: 'pprp',
    port: 'weld',
    fams: [
      ['pipe', 'Трубы PPR (палки)'],
      ['pelbow', 'Угольники 90°'],
      ['pelbow45', 'Угольники 45°'],
      ['ptee', 'Тройники'],
      ['pcoupling', 'Муфты'],
      ['preducer', 'Муфты переходные'],
      ['pwalle', 'Водорозетки'],
      ['pelbowf', 'Угольники с внутренней резьбой'],
      ['angv', 'Угловые вентили Schell']
    ]
  }
};
/** The media of the water: the id suffix of the system and the name. */
const WTR_MED = [
  ['hvs', '', 'ХВС'],
  ['gvs', '-gvs', 'ГВС'],
  ['gvc', '-gvc', 'Рециркуляция ГВС']
];
/** The diameters of the pipes of TECEflex the library has fittings of (the press sleeves 7040xx). */
const WTR_TECE_D = [16, 20, 25];
/** The thread of a port of a record (inches, '1/2' / '3/4'): the field of the port or the thread of the record. */
const wtrThr = (m, q) =>
  q.thr || (m.meta && (m.meta.thr || (q.id === 'in' ? m.meta.in : q.id === 'out' ? m.meta.out : ''))) || '';
/** How a threaded port of a record of the kind fit is made: 'thrf' — a female thread, 'thrm' — a male one (a nipple), 'nut' — a union nut, 'euro' — the nut of a eurocone. */
const WTR_THR = {
  walle: 'thrf',
  walle2: 'thrf',
  elbowf: 'thrf',
  thrf: 'thrf',
  pwalle: 'thrf',
  pelbowf: 'thrf',
  elbowm: 'thrm',
  thrm: 'thrm',
  nut: 'nut',
  euro: 'euro',
  angv: 'thrm',
  seal: 'thrm'
};
/** The kinds that are screwed on or under an elbow and carry no pipe: one row of the article, no press sleeves. */
const WTR_MOUNT = ['plate1', 'plate2', 'plate3', 'pad', 'foam', 'screw', 'seal'];
/** The family of the palette a kind of the record belongs to (a family lists its kinds when there are several). */
const wtrFamOf = (S_, fit) => (S_.fams.find(([f, , ks]) => f === fit || (ks && ks.includes(fit))) || [])[0];
/** The records of a series that are parts of an assembly: the fittings with ports (not the sleeves, not the fixators of a bend), the plate and the valves. */
function wtrRecs(sk) {
  const S_ = WTR_SER[sk];
  const fits = libModelsOf('plumbing', 'fit').filter(m =>
    sk === 'teceflex'
      ? m.brand === 'TECE' && m.meta && !['sleeve', 'fixator', 'guide'].includes(m.meta.fit)
      : m.meta && m.meta.mat === 'ppr'
  );
  return [...fits, ...libModelsOf('plumbing', 'angv')].filter(m => wtrFamOf(S_, m.meta.fit));
}
/** The pipe part of the series of Ø d and the length len (a piece of the coil of PE-Xc or of the stick of PPR). */
const wtrPipePart = (sk, d, len, stock) => ({
  kind: 'run',
  // (the core measures a probe of the longest stock length: the coil has none — the probe is any finite piece, a plain tube adds nothing to its length)
  prm: {
    d,
    len: isFinite(len) ? len : 1000,
    ser: sk,
    ...(stock && isFinite(stock) ? { stock, cut: len < stock - 5 } : {})
  }
});
/** The diameters of the pipes of a series: TECEflex — those the press sleeves are made for, PPR — those of the fittings of the pack. */
const wtrDs = sk =>
  sk === 'teceflex'
    ? WTR_TECE_D
    : [...new Set(wtrRecs(sk).flatMap(m => (m.meta.d || []).filter(Boolean)))].sort((a, b) => a - b);
/** The stock lengths of the pipes of Ø d: the coil of PE-Xc is not cut (one piece of any length), the stick of PPR (PLIB). */
const wtrStock = (sk, d) =>
  wtrDs(sk).includes(d) ? (sk === 'teceflex' ? [Infinity] : [PLIB[WTR_SER[sk].mat].stick]) : [];
/** The coupling of the series for two pipe ends of Ø d (TECE 7660xx, the PPR coupling). */
function wtrJoinOf(sk, d) {
  const m = wtrRecs(sk).find(
    x => (x.meta.fit === 'coupling' || x.meta.fit === 'pcoupling') && x.meta.d[0] === d && x.meta.d[1] === d
  );
  return m ? { kind: 'lib', prm: { rec: m.id }, a: 'a', b: 'b' } : null;
}
/** The reducer of the series from Ø a to Ø b, or null. */
const wtrReducer = (sk, a, b) =>
  wtrRecs(sk).find(
    x =>
      (x.meta.fit === 'reducer' || x.meta.fit === 'preducer') &&
      ((x.meta.d[0] === a && x.meta.d[1] === b) || (x.meta.d[0] === b && x.meta.d[1] === a))
  ) || null;

/**
 * The kit of a series in a medium: the library kit (asm-lib.js) with the ports of the water — a pipe port of a fitting stands where the end of the pipe
 * stops (the point c of the model on the axis of the port moved out by the stop of the record: the rule of tools/tece-fit-gen.js and tools/ppr-fit-gen.js),
 * a threaded port knows its thread and its kind; a bend and a holder are the parts of asm-water-mep.js.
 */
function wtrKit(sk, med) {
  const S_ = WTR_SER[sk];
  const base = asmLibKit({
    med,
    name: pt =>
      pt.k === 'run'
        ? `Труба ${S_.short} Ø${pt.prm.d}`
        : pt.k === 'bend'
          ? `Изгиб ${S_.short} Ø${pt.prm.d} ${Math.round(pt.prm.ang)}°`
          : pt.k === 'flex'
            ? `Труба ${S_.short} Ø${pt.prm.d} (по месту)`
            : wtrIsClamp(pt)
              ? `${sk === 'teceflex' ? 'Держатель' : 'Опора-клипса'} Ø${pt.prm.d}`
              : (asmRecOf(pt) || { name: String(pt.prm.rec) }).name
  });
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const loc = (pt, v) => [0, 1, 2].map(i => pt.p[i] + pt.r[0][i] * v[0] + pt.r[1][i] * v[1] + pt.r[2][i] * v[2]);
  return {
    ...base,
    make(kind, q = {}) {
      const pt = base.make(kind === 'bend' || kind === 'clamp' || kind === 'flex' ? 'lib' : kind, q);
      pt.k = kind;
      if (kind === 'run') pt.prm.ser = sk;
      if (kind === 'bend') Object.assign(pt.prm, { d: pt.prm.d || 16, R: pt.prm.R || 80, ang: pt.prm.ang || 90 });
      return pt;
    },
    ports(pt) {
      if (wtrIsClamp(pt)) return [];
      if (pt.k === 'bend') return wtrBendPorts(pt, S_.pipe === 'pex' ? 'pexc' : S_.pipe);
      if (pt.k === 'flex') return wtrFlexPorts(pt, S_.pipe === 'pex' ? 'pexc' : S_.pipe);
      const ps = base.ports(pt);
      if (pt.k === 'run')
        return ps.map(q => ({ ...q, kind: S_.pipe, conn: S_.pipe, size: pt.prm.d, med: pt.prm.sys, stop: 0 }));
      const m = asmRecOf(pt);
      if (!m) return ps;
      return ps.map(q => {
        const mp = ((m.meta && m.meta.pipe) || []).find(x => x.id === q.id);
        // a kit has its own point c at every elbow
        const C = loc(pt, (mp && mp.c) || (m.meta && m.meta.c) || [0, 0, 0]);
        if (mp) {
          // the end of the pipe: the point c projected on the axis of the port, out by the stop of the record
          const t = dot(sub(C, q.tip), q.d);
          const p = [0, 1, 2].map(i => q.tip[i] + q.d[i] * (t + mp.stop));
          return {
            ...q,
            p,
            kind: S_.port,
            conn: S_.port,
            size: mp.d,
            pd: mp.d,
            med: pt.prm.sys,
            stop: Math.max(0, -(t + mp.stop))
          };
        }
        const thr = wtrThr(m, (m.ports || []).find(x => x.id === q.id) || {});
        // the outlet of an angle valve goes to the hose of the fixture (not a part of the assembly): it is not an open port
        if (m.meta.fit === 'angv' && q.id === 'out')
          return {
            ...q,
            kind: 'hose',
            conn: 'hose',
            size: thr,
            thr,
            med: pt.prm.sys,
            stop: 0,
            closed: true,
            hose: true
          };
        const g = WTR_THR[m.meta.fit] || 'thrf';
        // a union nut (the nut of a eurocone) covers the male thread: the thread it takes stands anywhere from the body of the connector to the mouth
        // of the nut — the port is that segment (from the point c on the axis to the tip), as a socket
        if (g === 'nut' || g === 'euro') {
          const t = dot(sub(C, q.tip), q.d);
          if (t < 0) {
            const p = [0, 1, 2].map(i => q.tip[i] + q.d[i] * t);
            return { ...q, p, kind: g, conn: g, size: thr, thr, med: pt.prm.sys, stop: -t };
          }
        }
        return { ...q, kind: g, conn: g, size: thr, thr, med: pt.prm.sys, stop: 0 };
      });
    },
    seed: tp => ({ sys: tp.prm.sys || med })
  };
}

/* ---- the rules of the joints (the kinds of the ports are those of the water only) ---- */
/** The verdict «the media differ». */
const wtrMedBad = (a, b) =>
  a.med && b.med && a.med !== b.med
    ? { st: 'bad', why: `Разные системы: ${(PSYS[a.med] || {}).n || a.med} и ${(PSYS[b.med] || {}).n || b.med}` }
    : null;
/** The series of a kind of a pipe port. */
const wtrSerOf = conn => (conn === 'pex' || conn === 'press' || conn === 'pexc' ? 'teceflex' : 'ppr');
/** A pipe end in a press port (TECEflex) or in a socket for welding (PPR): the same Ø. */
for (const [pipe, port] of [
  ['pex', 'press'],
  ['pprp', 'weld']
])
  asmJoint({
    a: port,
    b: pipe,
    n: port === 'press' ? 'пресс-соединение — труба PE-Xc' : 'раструб под сварку — труба PPR',
    test: (f, p) => {
      const md = wtrMedBad(f, p);
      if (md) return md;
      if (f.pd === p.pd) return { st: 'ok', seat: f.stop };
      const m = wtrReducer(wtrSerOf(port), f.pd, p.pd);
      return {
        st: 'bad',
        why:
          `Труба Ø${p.pd} не входит в фитинг Ø${f.pd}` +
          (m ? `: нужен переход ${m.art && m.art !== '—' ? m.art + ' ' : ''}${m.name} и отрезок трубы` : '')
      };
    }
  });
// two pipe ends — through the coupling of the series; a bend is the same pipe (a PE-Xc pipe bent: no joint)
for (const pipe of ['pex', 'pprp'])
  asmJoint({
    a: pipe,
    b: pipe,
    n: 'труба — труба',
    test: (a, b) => {
      const md = wtrMedBad(a, b);
      if (md) return md;
      const sk = wtrSerOf(pipe);
      const j = a.pd === b.pd ? wtrJoinOf(sk, a.pd) : null;
      const m = j ? libModelInfo(j.prm.rec) : null;
      return m
        ? {
            st: 'via',
            why: 'Два конца трубы',
            via: {
              art: m.art !== '—' ? m.art : '',
              name: m.name,
              id: m.id,
              part: { kind: 'lib', prm: { rec: m.id }, a: 'a', b: 'b' }
            }
          }
        : { st: 'bad', why: `Концы труб Ø${a.pd} и Ø${b.pd} не соединяются: нужен переход серии` };
    }
  });
asmJoint({
  a: 'pexc',
  b: 'pex',
  n: 'изгиб — труба (одна труба)',
  test: (a, b) =>
    wtrMedBad(a, b) || (a.pd === b.pd ? { st: 'ok' } : { st: 'bad', why: `Изгиб Ø${a.pd} и труба Ø${b.pd}` })
});
asmJoint({
  a: 'pexc',
  b: 'pexc',
  n: 'изгиб — изгиб (одна труба)',
  test: (a, b) => wtrMedBad(a, b) || (a.pd === b.pd ? { st: 'ok' } : { st: 'bad', why: `Изгибы Ø${a.pd} и Ø${b.pd}` })
});
asmJoint({
  a: 'press',
  b: 'pexc',
  n: 'пресс-соединение — изгиб трубы',
  test: (f, p) =>
    wtrMedBad(f, p) ||
    (f.pd === p.pd ? { st: 'ok', seat: f.stop } : { st: 'bad', why: `Изгиб Ø${p.pd} не входит в фитинг Ø${f.pd}` })
});
for (const [a, b, why] of [
  ['press', 'press', 'Фитинг в фитинг не соединяется: нужен отрезок трубы'],
  ['weld', 'weld', 'Раструб в раструб не соединяется: нужен отрезок трубы'],
  ['thrf', 'thrf', 'Две внутренние резьбы: нужен ниппель'],
  ['thrm', 'thrm', 'Две наружные резьбы: нужна муфта'],
  ['thrf', 'nut', 'Внутренняя резьба и накидная гайка: нужен ниппель'],
  ['thrf', 'euro', 'Внутренняя резьба и евроконус: нужен ниппель']
])
  asmJoint({ a, b, n: `${a} — ${b}`, test: (x, y) => wtrMedBad(x, y) || { st: 'bad', why } });
// a male thread into a female one, a union nut, a eurocone nut: the same size of the thread
for (const f of ['thrf', 'nut', 'euro'])
  asmJoint({
    a: f,
    b: 'thrm',
    n: `резьба: ${f} — наружная`,
    test: (x, y) =>
      wtrMedBad(x, y) ||
      (!x.size || !y.size || x.size === y.size
        ? { st: 'ok' }
        : { st: 'bad', why: `Резьба ${x.size}″ и ${y.size}″ не совпадает: нужен переходник` })
  });
// a port of a fixture or of the manifold (Y.xport: 'fixw') takes a thread; a bare pipe end or a fitting for a pipe — no
for (const k of ['thrf', 'thrm', 'nut', 'euro'])
  asmJoint({ a: 'fixw', b: k, n: 'выход прибора — резьба', test: (x, y) => wtrMedBad(x, y) || { st: 'ok' } });
for (const k of ['pex', 'pprp', 'press', 'weld', 'pexc'])
  asmJoint({
    a: 'fixw',
    b: k,
    n: 'выход прибора — труба',
    test: (x, y) =>
      wtrMedBad(x, y) || {
        st: 'bad',
        why: 'К выпуску прибора или коллектора труба подключается через фитинг с резьбой: уголок настенный, соединение с резьбой или Евроконус'
      }
  });

/* ---- the systems ---- */
for (const sk of Object.keys(WTR_SER))
  for (const [med, suf, mn] of WTR_MED) {
    const S_ = WTR_SER[sk],
      id = sk + suf;
    const kit = wtrKit(sk, med);
    const col = pipeCol({ mat: S_.mat }, PSYS[med]);
    asmSystem(id, {
      id,
      n: `${mn} ${S_.n}`,
      ser: S_.ser,
      /** The short name of the medium for the choice of the system in the bar of the MEP mode. */
      medN: mn,
      serKey: sk,
      mat: S_.mat,
      fams: S_.fams,
      kit,
      layer: 'Водоснабжение',
      sec: 'Водоснабжение',
      med,
      /** The description of the series for «Собрать» (blocks/assembly/asm-route.js). */
      route: wtrRoute(sk, med, {
        S_,
        Y: () => asmSys(id),
        recs: () => wtrRecs(sk),
        ds: () => wtrDs(sk),
        bendR: d => (sk === 'teceflex' ? BEND_K[S_.mat].tool * d : 0),
        mate: med === 'gvc' ? null : sk + (med === 'hvs' ? '-gvs' : '')
      }),
      var: 'water',
      net: PSYS[med].g,
      col: { pipe: col, sock: col, port: PSYS[med].col },
      /** The least bend radius of the PE-Xc pipe, mm (5·D with a bend support: BEND_K, the knowledge base «Изгиб труб PE-Xc»). */
      bendR: d => (BEND_K[S_.mat] ? BEND_K[S_.mat].tool * d : 0),
      build: (pt, mb, o) =>
        wtrIsClamp(pt)
          ? wtrClampBuild(sk, pt, mb, o)
          : pt.k === 'bend' || pt.k === 'flex'
            ? wtrPipeBuild(pt, mb, o)
            : wtrLibBuild(kit, pt, mb, o),
      axes: pt => (wtrIsClamp(pt) ? [] : pt.k === 'bend' || pt.k === 'flex' ? wtrPipeAxes(pt) : wtrLibAxes(kit, pt)),
      bodies: pt =>
        wtrIsClamp(pt)
          ? []
          : (pt.k === 'bend' || pt.k === 'flex' ? wtrPipeAxes(pt) : wtrLibAxes(kit, pt)).map(x => ({
              a: x.a,
              b: x.b,
              r: x.d / 2
            })),
      ready: pt => (wtrIsClamp(pt) ? wtrClampReady(pt) : pt.k === 'lib' ? asmLibReady(pt) : 0),
      caption: pt => (pt.k === 'run' ? `Ø${pt.prm.d}` : ''),
      checks: e => wtrChecks(kit, e, sk),
      xport: wtrXPort,
      clips: sk === 'teceflex' ? [['comb', 'Держатель-гребёнка PE']] : [['clip', 'Опора-клипса PPR одинарная']],
      clampAt: (e, host, at, o) => wtrClampAt(sk, kit, e, host, at, o),
      clampTurn: wtrClampTurn,
      clampWall: wtrClampWall,
      clampOffer: (e, o) => wtrClampOffer(kit, e, o),
      isFix: wtrIsClamp,
      settle: wtrSettle,
      specMore: e => [...wtrRodRows(e), ...wtrStockRows(sk, e), ...wtrMoreRows(kit, e, S_.mat)],
      /** The auto route of the water of the level (every medium: the variant «water» is one for all of them). */
      autoEnts: () => wtrAutoPipes(),
      ...(sk === 'teceflex'
        ? {
            fromAuto: (a, pipes) => wtrFromAuto(a, pipes),
            autoForeign: pipes => {
              const o = pipes.find(e => e.mat !== S_.mat || !WTR_TECE_D.includes(e.d));
              return o ? { n: `${o.mat} Ø${o.d}` } : null;
            }
          }
        : {}),
      palette: () => [
        ...wtrRecs(sk).map(m => ({
          kind: 'lib',
          prm: { rec: m.id },
          n: m.name,
          art: m.art && m.art !== '—' ? m.art : '',
          fit: wtrFamOf(S_, m.meta.fit),
          dn: wtrDnOf(m)
        })),
        ...(sk === 'teceflex'
          ? wtrDs(sk).map(d => ({
              kind: 'bend',
              prm: { d, R: BEND_K[S_.mat].tool * d, ang: 90 },
              n: `Изгиб 90° Ø${d}, R ${BEND_K[S_.mat].tool * d}`,
              art: '',
              fit: 'bend',
              dn: { a: d, b: d }
            }))
          : []),
        ...wtrDs(sk).map(d => ({
          kind: 'run',
          prm: { d },
          n: `Труба ${S_.short} Ø${d}`,
          fit: 'pipe',
          dn: { b: d },
          lens: wtrStock(sk, d).filter(isFinite)
        }))
      ],
      stock: d => wtrStock(sk, d),
      pipeOf: (d, len, stock) => (wtrDs(sk).includes(d) ? wtrPipePart(sk, d, len, stock) : null),
      joinOf: d => wtrJoinOf(sk, d),
      /** The parts a part may be replaced with: the same kind — first of the same Ø, then of another one (other: true). */
      family: pt => {
        if (pt.k === 'bend')
          return [15, 30, 45, 60, 90].map(a => ({
            kind: 'bend',
            prm: { ...pt.prm, ang: a },
            n: `Изгиб ${a}°`,
            art: ''
          }));
        const m = asmRecOf(pt);
        if (!m || pt.k !== 'lib') return [];
        const dn = JSON.stringify(m.meta.d || []);
        const fam = wtrFamOf(S_, m.meta.fit); // a plate is replaced with another plate, whatever number of elbows it is for
        const all = wtrRecs(sk).filter(x =>
          fam === 'plate2' ? wtrFamOf(S_, x.meta.fit) === fam : x.meta.fit === m.meta.fit
        );
        const item = (x, other) => ({
          kind: 'lib',
          prm: { rec: x.id },
          n: x.name,
          art: x.art,
          ...(other ? { other: true } : {})
        });
        return [
          ...all.filter(x => JSON.stringify(x.meta.d || []) === dn).map(x => item(x, false)),
          ...all.filter(x => JSON.stringify(x.meta.d || []) !== dn).map(x => item(x, true))
        ];
      },
      spec: pt => wtrSpec(sk, med, pt)
    });
  }
/** The diameters of the ports of a record for the palette: { a, b, c } of the pipe ports, or the thread for a valve. */
function wtrDnOf(m) {
  const ds = (m.meta.d || []).filter(Boolean);
  if (!ds.length) return { a: 16, b: 20, c: 25 };
  return Object.fromEntries(ds.map((d, i) => ['abc'[i] || 'x' + i, d]));
}
/** The axes of a library part for its bodies: from the tip of every port to the centre of the model (asm-lib.js asmLibAxes over the ports of the water). */
function wtrLibAxes(kit, pt) {
  const m = pt.k === 'lib' ? asmRecOf(pt) : null;
  const ps = kit.ports(pt);
  if (pt.k === 'run') {
    const [a, b] = ps;
    return a && b ? [{ a: a.p, b: b.p, d: pt.prm.d }] : [];
  }
  const mt = (m && m.meta) || {};
  // a kit has two elbows: the ports a1 / b1 meet in the point c of the first one, a2 / b2 — of the second
  const cOf = q => ((mt.kit && (mt.pipe || []).find(x => x.id.slice(1) === q.id.slice(1))) || mt).c || [0, 0, 0];
  return ps
    .map(q => {
      const c = cOf(q);
      const C = [0, 1, 2].map(i => pt.p[i] + pt.r[0][i] * c[0] + pt.r[1][i] * c[1] + pt.r[2][i] * c[2]);
      return { a: q.tip, b: C, d: (q.pd || 15) + 4 };
    })
    .filter(x => Math.hypot(x.a[0] - x.b[0], x.a[1] - x.b[1], x.a[2] - x.b[2]) > 0.5);
}
/** The material in the names of the rows of the fittings (the auto route: «… (PE-Xc)»). */
const wtrMatShort = mat => mat.split(' ')[0];
/**
 * The specification rows of a part — the rows of the auto route: a piece of a pipe and a bend in metres («Труба <материал> Ø<d> · В1»), a TECE fitting
 * «TECE <арт> <название> (PE-Xc)» with the press sleeve 7040xx on every press end, a PPR fitting by the generic name of pipes.js, an angle valve
 * «Schell <арт> …», a holder (asm-water-mep.js).
 */
function wtrSpec(sk, med, pt) {
  const S_ = WTR_SER[sk],
    mat = S_.mat,
    sy = PSYS[med];
  if (wtrIsClamp(pt)) return wtrClampSpec(sk, pt);
  const L = wtrPipeLen(pt);
  if (pt.k === 'run' || pt.k === 'bend' || pt.k === 'flex')
    return [{ key: 'p' + med + mat + pt.prm.d, name: `Труба ${mat} Ø${pt.prm.d} · ${sy.n}`, u: 'м', q: L / 1000 }];
  const m = asmRecOf(pt);
  if (!m) return [];
  const ms = wtrMatShort(mat);
  const ds = (m.meta.d || []).filter(Boolean);
  const d = ds[0] || 0;
  if (m.meta.fit === 'angv') return [{ key: 'schell' + m.art, name: `Schell ${m.art} ${m.name}`, u: 'шт', q: 1 }];
  if (sk === 'teceflex') {
    if (WTR_MOUNT.includes(m.meta.fit))
      return [{ key: 'tece' + m.art, name: `TECE ${m.art} ${m.name}`, u: 'шт', q: 1 }];
    // a kit is one article; the press sleeves are not in it (the catalogue, p. 22)
    const rows = [
      m.meta.fit === 'mkit'
        ? { key: 'tece' + m.art, name: `TECE ${m.art} ${m.name}`, u: 'шт', q: 1 }
        : { key: 'ftece' + m.art + d + mat, name: `TECE ${m.art} ${m.name} (${ms})`, u: 'шт', q: 1 }
    ];
    // a press sleeve on every press end (the auto route counts them with the fitting)
    for (const p of m.meta.pipe || []) {
      const sl = libModelsOf('plumbing', 'fit', 'TECE').find(
        x => x.meta && x.meta.fit === 'sleeve' && x.meta.mat === 'xc' && x.meta.d[0] === p.d
      );
      if (sl)
        rows.push({ key: 'ftece' + sl.art + p.d + mat, name: `TECE ${sl.art} ${sl.name} (${ms})`, u: 'шт', q: 1 });
    }
    return rows;
  }
  // PPR: the generic rows of pipes.js (no brand, no article)
  const f = m.meta.fit,
    thr = m.meta.thr === '3/4' ? '¾″' : '½″';
  const nm =
    f === 'pelbow'
      ? [`fb90${d}${mat}`, `Угольник 90° Ø${d}`]
      : f === 'pelbow45'
        ? [`fb45${d}${mat}`, `Угольник 45° Ø${d}`]
        : f === 'pcoupling'
          ? [`fm${d}${d}${mat}`, `Муфта Ø${d}`]
          : f === 'preducer'
            ? [`fr${ds[0]}x${ds[1]}${d}${mat}`, `Муфта переходная Ø${ds[0]}→Ø${ds[1]}`]
            : f === 'ptee'
              ? [
                  `ft${Math.max(...ds)}x${Math.min(...ds)}${d}${mat}`,
                  `Тройник Ø${Math.max(...ds)}×${Math.min(...ds)}` + (new Set(ds).size > 1 ? ' (переходной)' : '')
                ]
              : f === 'pelbowf'
                ? [`fconnppr${d}${mat}`, `Угольник PPR Ø${d} с внутренней резьбой ${thr}`]
                : [`woppr${d}`, `Уголок PPR настенный (водорозетка) Ø${d} × ½″, внутренняя резьба`];
  return [{ key: nm[0], name: f === 'pwalle' ? nm[1] : `${nm[1]} (${ms})`, u: 'шт', q: 1 }];
}
/**
 * The rows of the pipe counted over the whole assembly, as the auto route counts them: the coil of PE-Xc with the margin of 10 %, the sticks of PPR
 * (4 m, the margin of 5 %).
 */
function wtrStockRows(sk, e) {
  const S_ = WTR_SER[sk],
    mat = S_.mat,
    by = new Map();
  for (const pt of e.parts || []) {
    const L = wtrPipeLen(pt);
    if (L) by.set(pt.prm.d, (by.get(pt.prm.d) || 0) + L);
  }
  const out = [];
  const lib = PLIB[mat];
  for (const [d, L] of by)
    out.push(
      lib.t === 'weld'
        ? {
            key: 'pc' + mat + d,
            name: `Труба ${mat} Ø${d} — палок по ${lib.stick / 1000} м (запас 5%)`,
            u: 'шт',
            q: Math.ceil((L * 1.05) / lib.stick)
          }
        : { key: 'pc' + mat + d, name: `Труба ${mat} Ø${d} — бухта, с запасом 10%`, u: 'м', q: (L * 1.1) / 1000 }
    );
  return out;
}
