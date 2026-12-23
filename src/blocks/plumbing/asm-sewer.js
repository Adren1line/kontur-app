/**
 * blocks/plumbing/asm-sewer
 *
 * The sewer of the series Poloplast POLO-KAL NG as a system of the core of an assembly (blocks/assembly): the supplier of the parts for a manual assembly.
 * The parts are the models of the library (type «sfit», tools/gen-polokal.js): a fitting is a part 'lib' with the record, a pipe PKEM — a part 'run' (a tube of
 * the length and the socket of the record). Here are the rules of the socket joints, the stock lengths of the pipes, the coupling, the family of a part for
 * a replacement and the specification rows — with the same names (and, where the auto route gives them, the same keys) as the rows of the auto route
 * (sewer-fit.js), so the rows add up. The variants «auto / manual» of the sewer and of the water supply are registered here too: the auto route of a system
 * is the pipes its generator has laid (gen: 'sewer' / 'water').
 */
import { migrate } from '../../app/migrate.js';
import { S, documentState } from '../../core/document.js';
import { pushUndo } from '../../core/history.js';
import {
  asmJoint,
  asmLibBuild,
  asmLibKit,
  asmLibLabel,
  asmLibReady,
  asmRecOf,
  asmSystem,
  asmVariantKind
} from '../assembly/index.js';
import { libModelsOf } from '../catalog/index.js';
import { RS_EDIT } from './asm-riser-edit.js';
import { RS_VIEW_REC, rsAddLevels, rsIs, rsLinkAll, rsMigrate, rsSpans } from './asm-riser.js';
import {
  pkmAxes,
  pkmCaption,
  pkmChecks,
  pkmClampAt,
  pkmClampBuild,
  pkmClampOffer,
  pkmClampReady,
  pkmClampSpec,
  pkmClampTurn,
  pkmClampWall,
  pkmFlow,
  pkmFromAuto,
  pkmIsClamp,
  pkmRodRows,
  pkmSettle,
  pkmSlopeMin,
  pkmWallPasses,
  pkmXPort
} from './asm-sewer-mep.js';
import { PK_ROUTE } from './asm-sewer-route.js';
import { PK_SIM } from './asm-sewer-sim.js';
import { PSYS } from './pipes.js';
import { pkFind, pkRow, pkSockRec, sfitCols, sfitCutName, sfitLens, sfitPipeName, sfitSer } from './sewer-fit.js';
import { sewerGenerate } from './sewer-gen.js';

/** The id of the system. */
const PKA_SYS = 'polokal';
/** A pipe of the series for the names of the rows: { sser, d }. */
const pkaPipe = d => ({ sser: 'polokal', d });
/** The material of a new sewer pipe of the auto route (it is a part of the key of its specification rows). */
const PKA_MAT = 'ПП серый (внутренняя)';
/** The records of the series that are parts of an assembly (those with ports; the clamps and the plates have none). */
const pkaRecs = () => libModelsOf('plumbing', 'sfit', 'Poloplast').filter(m => m.meta && m.ports && m.ports.length);
/** The stock lengths of the pipes PKEM of DN d that the library has, longest first. */
const pkaStock = d => sfitLens(pkaPipe(d), []).filter(x => pkFind('pipe', mt => mt.dn.b === d && mt.len === x));
/**
 * The transition part that brings a plain end of DN `spig` into a socket of DN `sock`: a reducer of the series (PKR / PKRK) — its plain end `a` has the
 * larger DN (it stands in the socket), its socket `b` the smaller one (it takes the plain end); the short one first. Null where the series has none
 * (a larger plain end does not go into a smaller socket: the sewer does not narrow along the flow).
 */
const pkaReducer = (sock, spig) =>
  pkaRecs()
    .filter(m => m.meta.fit === 'reducer' && m.meta.dn.a === sock && m.meta.dn.b === spig)
    .sort((x, y) => /PKRK/.test(y.name) - /PKRK/.test(x.name))[0] || null;
/** The kit of the series: the library parts in the medium «k». */
const PKA_LIB = asmLibKit({
  med: 'k',
  name: pt => (pt.k === 'run' ? `Труба DN${pt.prm.d}` : pkmIsClamp(pt) ? `Хомут DN${pt.prm.d}` : asmLibLabel(pt))
});
/** The kit with the fasteners set by hand (asm-sewer-mep.js): a clamp is a part without ports. */
const PKA_KIT = { ...PKA_LIB, ports: pt => (pkmIsClamp(pt) ? [] : PKA_LIB.ports(pt)) };

// a plain end goes into a socket of the same DN; of another DN — through a reducer of the series when it has one
asmJoint({
  a: 'sock',
  b: 'spig',
  med: 'k',
  n: 'раструб — гладкий конец',
  test: (s, p) => {
    if (s.pd === p.pd) return { st: 'ok', seat: s.stop };
    const m = pkaReducer(s.pd, p.pd);
    return m
      ? {
          st: 'via',
          why: `Разные диаметры: DN${s.pd} и DN${p.pd}`,
          via: { art: m.art, name: m.name, id: m.id, part: { kind: 'lib', prm: { rec: m.id }, a: 'a', b: 'b' } }
        }
      : {
          st: 'bad',
          why:
            s.pd < p.pd
              ? `гладкий конец DN${p.pd} не входит в раструб DN${s.pd}: перехода на сужение по ходу стока в серии нет`
              : `раструб DN${s.pd} и гладкий конец DN${p.pd}: перехода DN${s.pd}×DN${p.pd} в серии нет`
        };
  }
});
// two plain ends are joined by a double-socket coupling, two sockets — by a piece of a pipe
asmJoint({
  a: 'spig',
  b: 'spig',
  med: 'k',
  n: 'гладкий конец — гладкий конец',
  test: (a, b) => {
    const m = a.pd === b.pd ? pkFind('coupling', mt => mt.dn.a === a.pd) : null;
    return m
      ? {
          st: 'via',
          why: 'Два гладких конца',
          via: { art: m.art, name: m.name, id: m.id, part: { kind: 'lib', prm: { rec: m.id }, a: 'a', b: 'b' } }
        }
      : { st: 'bad', why: 'Два гладких конца не соединяются: нужна муфта' };
  }
});
asmJoint({
  a: 'sock',
  b: 'sock',
  med: 'k',
  n: 'раструб — раструб',
  test: () => ({ st: 'bad', why: 'Раструб в раструб не соединяется: нужен отрезок трубы' })
});

asmSystem(PKA_SYS, {
  id: PKA_SYS,
  n: 'Канализация POLO-KAL NG',
  /** The short name of the series for the palette of the MEP mode. */
  ser: 'Poloplast POLO-KAL NG',
  /** The families of the palette in its order: [meta.fit, the name]. */
  fams: [
    ['pipe', 'Трубы PKEM'],
    ['elbow', 'Отводы PKB'],
    ['tee', 'Тройники PKEA'],
    ['tee45p', 'Тройники параллельные PKPA'],
    ['cross', 'Крестовины'],
    ['reducer', 'Переходы PKR / PKRK'],
    ['coupling', 'Муфты PKD'],
    ['rev', 'Ревизии'],
    ['cap', 'Заглушки PKM'],
    ['cond', 'Конденсатосборники'],
    ['comp', 'Длинный раструб']
  ],
  /** The 3D of a part: a fastener — the clamp of the library with its rod, the rest — the library part. */
  build: (pt, mb, o) => (pkmIsClamp(pt) ? pkmClampBuild(pt, mb, o) : asmLibBuild(PKA_KIT, pt, mb, o)),
  // the pipes and the fittings are models of the library in their own axes; a fastener reaches its wall in the axes of the assembly
  local: pt => !pkmIsClamp(pt),
  axes: pt => pkmAxes(PKA_KIT, pt),
  bodies: pt => pkmAxes(PKA_KIT, pt).map(x => ({ a: x.a, b: x.b, r: x.d / 2 })),
  ready: pt => (pkmIsClamp(pt) ? pkmClampReady(pt) : asmLibReady(pt)),
  /** The caption of a piece on the plan: Ø and the slope of a horizontal piece. */
  caption: pkmCaption,
  flow: pkmFlow,
  slopeMin: pkmSlopeMin,
  checks: e => pkmChecks(PKA_KIT, e),
  /** The holes in the walls the pipes of the assembly pass (XT.asm.wallPass). */
  wallPass: e => pkmWallPasses(PKA_KIT, e),
  xport: pkmXPort,
  /** What the simulation of the MEP mode asks of the series (asm-sewer-sim.js): the inner diameters and the rows of the fixtures. */
  sim: PK_SIM,
  /** The description of the series for the solver of the sketched routes («Собрать»: assembly/asm-route.js). */
  route: PK_ROUTE,
  /** The fasteners set by hand (the MEP mode): a clamp at a point of a pipe, its turn, its point on the wall, the offer by the step of the manual. */
  clips: [
    ['m8', 'POLO-CLIP M8'],
    ['m10', 'POLO-CLIP M10'],
    ['hs', 'POLO-CLIP HS шумопоглощающий (DN90, DN110)']
  ],
  clampAt: (e, host, at, o) => pkmClampAt(PKA_KIT, e, host, at, o),
  clampTurn: pkmClampTurn,
  clampWall: pkmClampWall,
  clampOffer: (e, o) => pkmClampOffer(PKA_KIT, e, o),
  isFix: pkmIsClamp,
  settle: pkmSettle,
  specMore: pkmRodRows,
  /** The auto route of the level (the pipes the generator has laid) as the parts of the new assembly a. */
  autoEnts: () => S.ents.filter(e => e.type === 'pipe' && e.gen === 'sewer'),
  fromAuto: (a, pipes) => pkmFromAuto(PKA_KIT, a, pipes),
  /** The auto route of the level is of another series (the parts of this one cannot stand for it): { n — the name of that series }, or null. */
  autoForeign: pipes => (pipes.some(e => sfitSer(e) !== 'polokal') ? { n: 'ПП (типовые детали)' } : null),
  /**
   * Lays the auto route of the level again of this series: the sewer risers of the level take the series and the generator lays the route (the pipes
   * take the series of the riser). The steps of undo it takes are joined by the caller (the MEP mode). Returns { ok, msg?, warn? }.
   */
  autoConvert() {
    const risers = S.ents.filter(e => (e.type === 'fix' && e.kind === 'riserK') || rsIs(e));
    if (!risers.length) return { ok: false, msg: 'На этаже нет стояка канализации' };
    pushUndo();
    for (const f of risers) if (f.type === 'fix') f.cfg.sser = 'polokal';
    documentState.docVer++;
    const g = sewerGenerate({ convert: true });
    if (!g || g.err) return { ok: false, msg: (g && g.err) || 'Трасса не проложена' };
    documentState.docVer++;
    return { ok: true, warn: g.warn || [] };
  },
  kit: PKA_KIT,
  /** The kinds of the assemblies of the series with their own view (assembly/asm-type.js asmViewOf): the sewer riser (asm-riser.js). */
  views: { riser: RS_VIEW_REC },
  /** The riser of the series by the command «Стояк» of the MEP mode: through the levels, one assembly a level (asm-riser.js: rsAddLevels). */
  riser: { add: o => rsAddLevels(o), is: rsIs, levels: rsSpans, ...RS_EDIT },
  layer: 'Канализация',
  sec: 'Канализация',
  med: 'k',
  var: 'k',
  net: PSYS.k.g,
  col: { ...sfitCols(pkaPipe(50)), port: PSYS.k.col },
  /** The palette of the series: every part of the library and the pipes by DN. */
  palette: () => [
    ...pkaRecs()
      .filter(m => m.meta.fit !== 'pipe')
      .map(m => ({ kind: 'lib', prm: { rec: m.id }, n: m.name, art: m.art, fit: m.meta.fit, dn: m.meta.dn })),
    ...[
      ...new Set(
        pkaRecs()
          .filter(m => m.meta.fit === 'pipe')
          .map(m => m.meta.dn.b)
      )
    ]
      .sort((a, b) => a - b)
      .map(d => ({ kind: 'run', prm: { d }, n: `Труба DN${d} PKEM`, fit: 'pipe', dn: { b: d }, lens: pkaStock(d) }))
  ],
  stock: pkaStock,
  /** A pipe PKEM of DN d and the length len cut from the stock length. */
  pipeOf: (d, len, stock) => {
    const sk = pkSockRec(d);
    return sk ? { kind: 'run', prm: { d, len, sock: sk.id, stock, cut: len < stock - 5 } } : null;
  },
  /** The double-socket coupling of DN d. */
  joinOf: d => {
    const m = pkFind('coupling', mt => mt.dn.a === d);
    return m ? { kind: 'lib', prm: { rec: m.id }, a: 'a', b: 'b' } : null;
  },
  /**
   * The parts a fitting may be replaced with: the same kind — first of the same DN of the ports (an elbow of another angle, a tee of another angle),
   * then of the other DN (other: true; the replacement puts the reducers of the series by itself, asmSwap).
   */
  family: pt => {
    const m = asmRecOf(pt);
    if (!m || pt.k !== 'lib') return [];
    const dn = JSON.stringify(m.meta.dn);
    const all = pkaRecs().filter(x => x.meta.fit === m.meta.fit);
    const item = (x, other) => ({
      kind: 'lib',
      prm: { rec: x.id },
      n: x.name,
      art: x.art,
      ...(other ? { other: true } : {})
    });
    return [
      ...all.filter(x => JSON.stringify(x.meta.dn) === dn).map(x => item(x, false)),
      ...all.filter(x => JSON.stringify(x.meta.dn) !== dn).map(x => item(x, true))
    ];
  },
  /** The specification rows of a part: the rows of the auto route (sfitPipeName / sfitCutName, «Poloplast POLO-KAL NG <art> <name>»). */
  spec: pt => {
    if (pkmIsClamp(pt)) return pkmClampSpec(pt);
    if (pt.k === 'run') {
      const e = pkaPipe(pt.prm.d),
        st = pt.prm.stock || pt.prm.len;
      return [
        {
          key: (pt.prm.cut ? 'pcc' : 'pc') + PKA_MAT + pt.prm.d + '_' + st,
          name: pt.prm.cut ? sfitCutName(e, st) : sfitPipeName(e, st),
          u: 'шт',
          q: 1
        }
      ];
    }
    const m = asmRecOf(pt);
    if (!m) return [];
    const nm = pkRow(m),
      d = Math.max(...Object.values(m.meta.dn || { a: 0 }));
    // the keys of the auto route (XT.pipe.spec): an elbow of a bend is 'f' + 'b<angle>' + DN + material, a fitting of a joint — 'f' + 'sf:<name>' + DN + material
    const key = m.meta.fit === 'elbow' ? 'fb' + m.meta.ang + d + PKA_MAT : 'fsf:' + nm + d + PKA_MAT;
    return [{ key, name: nm, u: 'шт', q: 1 }];
  }
});

asmVariantKind('k', { n: 'Канализация', auto: e => e.type === 'pipe' && e.gen === 'sewer' });
asmVariantKind('water', { n: 'Водоснабжение', auto: e => e.type === 'pipe' && e.gen === 'water' });

// a project of an older version: its sewer risers (fixtures riserK) become the riser assemblies of the series (asm-riser.js)
migrate.step(() => {
  rsMigrate();
  rsLinkAll();
}, 57);
