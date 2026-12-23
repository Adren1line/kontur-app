/**
 * blocks/building/walls/wall-xt.js
 *
 * XT.wall — the element type «wall» in the registry of element types: plan primitives, picking, snap points,
 * grips, mapping (move / rotate / mirror), plan drawing, 3D (cache key and model), project browser group, simple
 * fields of the properties table, specification rows and the IFC class. The bodies are the wall functions
 * (walls.js, wall-types.js, wall-arc.js …); the generic code reaches them only through XT.wall.
 * Entity: { type:'wall', a, b, th, h, z, wt (wall type id), arc, fa, fb, … } — see walls.js.
 */
import { S } from '../../../core/document.js';
import { closedSegs } from '../../../core/entity-geometry.js';
import { ctx } from '../../../core/env.js';
import { clamp, fmt, inPoly, mid } from '../../../core/geom.js';
import { changed, pushUndo } from '../../../core/history.js';
import { surfDesc } from '../../../core/surface.js';
import { XT } from '../../../core/xt.js';
import { withZones } from '../../finishes/index.js';
import { hexOk, log } from '../../uikit/index.js';
import { pathPoly, seg } from '../../view2d/index.js';
import { boxesGroup } from '../../view3d/index.js';
import { isArched, opOutline } from '../openings/opening-outline.js';
import { openingFills, prismXZ } from '../openings/openings.js';
import { wallCapSig, wallCapSplit, wallSetH } from '../slabs/wall-cap.js';
import { stairClampXF, stairSig, stairSplit } from '../stairs/stairs.js';
import { studFitText, wallBodySig } from './frame-bodies.js';
import { layoutShiftSet } from './frame-shift.js';
import { STOCK_MAX, profMass } from './profile-stock.js';
import { arcOf, arcPrism, arcPt, sagittaThrough } from './wall-arc.js';
import { wallFloorCut } from './wall-floor-cut.js';
import { islandFinCut, islandSet, wallFloorFin } from './wall-islands.js';
import { passPrism, wallPassCuts, wallPassSig } from './wall-passes.js';
import {
  arcBuildupDenied,
  taperField,
  taperFieldSet,
  taperFields,
  taperGrips,
  taperSwapEnds,
  wallBand
} from './wall-taper.js';
import { wallTie } from './wall-tie.js';
import { KN, MATS, SHEETS, buildupOf, computeType, isFramedType, typeOf } from './wall-types.js';
import {
  JMODES,
  WLOC,
  clipX,
  gklFaceGroup,
  gklWall,
  hosted,
  nicheHoles,
  prismL,
  rectSub,
  wallInfo,
  wallNiches,
  wallPieces
} from './walls.js';

XT.wall = {
  layer: 'Стены',
  /** What the wall cuts out of the floor: its body minus the openings down to the floor (several convex pieces) — the covering never lies in a wall. */
  cut: (w, where) => (where === 'cover' ? islandFinCut(w) : wallFloorCut(w, where)),
  /** The wall of an island of walls has the property «Чистовой пол под элементом» (one for the island, wall-islands.js). */
  floorFin: wallFloorFin,
  onSet: islandSet,
  /** Miniature of a row of a wall finish (paint, tile, plaster, wallpaper): a plate of the colour of the face. */
  specThumb(e, row) {
    const n = String(row.name || '');
    if (!/^(Покраска|Плитка|Штукатурка|Обои)/.test(n)) return undefined;
    const hex = /#([0-9a-fA-F]{6})\b/.exec(n);
    const f = [e.fa, e.fb].find(x => x && x.col && x.k !== 'none');
    const col = hex ? '#' + hex[1] : f && f.col;
    return col ? { sample: { k: 'swatch', col, tile: /^Плитка/.test(n) } } : false;
  },
  prims: e => closedSegs(wallInfo(e).poly),
  /** Inside the outline of the wall: distance 0 (outside — the generic distance to the outline). */
  dist: (e, p) => (inPoly(p, wallInfo(e).poly) ? 0 : null),
  keys: e => {
    const r = [];
    const wi = wallInfo(e);
    r.push({ p: e.a, k: 'end' }, { p: e.b, k: 'end' }, { p: mid(e.a, e.b), k: 'mid' });
    wi.poly.forEach(p => r.push({ p, k: 'end' }));
    closedSegs(wi.poly).forEach(s => r.push({ p: mid(s.a, s.b), k: 'mid' }));
    return r;
  },
  sample: e => wallInfo(e).poly,
  map: (n, e, f) => {
    n.a = f(e.a);
    n.b = f(e.b);
  },
  /** Mirror: the wall keeps its handedness — the ends swap places. */
  mirror: (n, e, f) => {
    n.a = f(e.b);
    n.b = f(e.a);
    if (e.tp) {
      n.tp = JSON.parse(JSON.stringify(e.tp));
      taperSwapEnds(n);
    }
  },
  grips: (e, set, mv) => {
    // the middle of a wall: a curved one bends through the dragged point (Shift — moves the whole wall);
    // a straight wall gets a second grip at a quarter for bending it
    const A = arcOf(e);
    const bend = { apply: set((n, p) => (n.arc = Math.round((sagittaThrough(n.a, n.b, p) || 0) * 10) / 10)) };
    if ((e.id != null && hosted(e.id).length) || e.tp || buildupOf(typeOf(e))) bend.apply = null;
    const g = [
      { p: e.a, apply: set((n, p) => (n.a = p)) },
      { p: e.b, apply: set((n, p) => (n.b = p)) },
      { p: A ? arcPt(A, A.L / 2) : mid(e.a, e.b), apply: mv(A ? arcPt(A, A.L / 2) : mid(e.a, e.b)) }
    ];
    if (A && bend.apply) g.push({ p: arcPt(A, A.L * 0.3), apply: bend.apply, tip: 'Изгиб дуги' });
    // a wedge wall (wall-taper.js): the ends of the faces that the wedge moves — dragging one sets the thickness there
    for (const fg of taperGrips(e)) g.push({ p: fg.p, tip: fg.tip, apply: set((n, p) => fg.put(n, p)) });
    return g;
  },
  draw: (e, color, o, ghost, col) => {
    const wi = wallInfo(e, ghost || e.id === -1);
    for (const f of wi.fillsW || []) {
      pathPoly(f);
      ctx.stroke();
    }
    pathPoly(wi.poly);
    if (ghost) {
      ctx.fillStyle = 'rgba(225,232,242,0.08)';
      ctx.fill();
    }
    ctx.stroke();
    if (ghost) {
      ctx.setLineDash([6, 4]);
      ctx.lineWidth = 1;
      seg(e.a, e.b);
    }
  },
  k3own: true,
  k3: e => {
    const wi = wallInfo(e);
    let nk = [];
    try {
      nk = wallNiches(e).map(n => [
        Math.round(n.x0),
        Math.round(n.x1),
        Math.round(n.z0),
        Math.round(n.z1),
        n.side,
        Math.round(n.depth),
        n.skip || 0
      ]);
    } catch (err) {}
    return [
      typeof stairSig === 'function' ? stairSig(e) : 0,
      wallCapSig(e),
      wallTie(e),
      wallPassSig(e),
      nk,
      e.zones || 0,
      e.fa,
      e.fb,
      computeType(typeOf(e)).layers.map(l => l.m),
      e.a,
      e.b,
      e.arc || 0,
      e.tp || 0,
      e.th,
      e.h,
      e.z,
      wi.lp,
      wi.ops.map(x => [
        x.s0,
        x.s1,
        x.o.h,
        x.o.sill,
        x.o.type === 'opening' || isArched(x.o) ? opOutline(x.o, 6) : 0,
        x.o.cfg && x.o.cfg.door && x.o.cfg.door.on ? [x.o.cfg.door.side, x.o.cfg.door.w, x.o.cfg.door.ws, x.o.flip] : 0
      ]),
      wi.fills || 0,
      // the pipes at the frame: its studs are fitted to them, the screws of the bare sheets stand on the studs
      isFramedType(typeOf(e)) ? wallBodySig(e) : 0,
      e.gko || 0
    ];
  },
  build3: e => {
    const wi = wallInfo(e),
      u = wi.u,
      n = wi.n,
      o = e.a,
      z0 = e.z || 0;
    const xf = (x, y, z) => [o.x + u.x * x + n.x * y, o.y + u.y * x + n.y * y, z + z0];
    const ct = computeType(typeOf(e));
    const coreCol = wallCoreCol(ct);
    const fc = f => (f && f.k !== 'none' ? f.col : coreCol);
    const C6 = {
      xn: '#ebe8e1',
      xp: '#ebe8e1',
      yp: fc(e.fa),
      yn: ct.info.lin ? coreCol : fc(e.fb),
      zn: coreCol,
      zp: coreCol
    };
    const tie = wallTie(e);
    // surface by the colour of a face: the core (concrete pores, brick courses, block pores) and a decorative plaster finish
    const cSurf = wallCoreSurf(ct);
    const hx = c => String(c).toLowerCase();
    const bySurf = col => {
      for (const f of [e.fa, e.fb])
        if (f && f.k === 'plaster' && hexOk(f.col) && hx(col) === hx(f.col)) return surfDesc('plaster', { fin: f.fin });
      return cSurf && hx(col) === hx(coreCol) ? cSurf : null;
    };
    // a curved wall: the outline bent onto its arc (no openings, niches or stair cuts on it)
    if (wi.arc)
      return withZones(
        e,
        boxesGroup(
          null,
          mb => {
            mb.surf(bySurf);
            if (tie.below > 0.5) arcPrism(mb, wi.arc, wi.lp, -tie.below, 0, C6, z0);
            if (tie.above > 0.5) arcPrism(mb, wi.arc, wi.lp, e.h, e.h + tie.above, C6, z0);
            // the holes of the routes that pass the wall (ducts): channels along their axes, in world coordinates here
            mb.cuts(wallPassCuts(e, true), { whole: true });
            mb.solid(() => arcPrism(mb, wi.arc, wi.lp, 0, e.h, C6, z0));
            mb.cuts();
          },
          { edges: true }
        )
      );
    const nich = wallNiches(e);
    const G3 = withZones(
      e,
      boxesGroup(
        typeof stairClampXF === 'function' ? stairClampXF(e, xf) : xf,
        mb => {
          mb.surf(bySurf);
          // an outer wall down to its slab and up to the slab above (the band of the floor build-up)
          if (tie.below > 0.5) prismL(mb, wi.lp, -tie.below, 0, C6);
          if (tie.above > 0.5) prismL(mb, wi.lp, e.h, e.h + tie.above, C6);
          // parts of opening bounding boxes that are wall again (arches, rounded corners, sloped tops)
          for (const op of wi.ops)
            for (const poly of openingFills(op.o, op.s0 + (op.s1 - op.s0) / 2))
              prismXZ(mb, poly, -e.th / 2, e.th / 2, C6.yn, C6.yp, C6.xn);
          // fillets of inner wall corners (material added in the corner)
          for (const f of wi.fills || []) prismL(mb, f, 0, e.h, C6);
          // the holes of the routes that pass the wall (ducts, pipes): a straight channel along the axis of every pass through the
          // whole build-up — a piece of the body gets its holes directly (passPrism); where a channel crosses an edge of a piece
          // (a corner, an end, the bottom of the wall) the channels are subtracted from the piece as solids (mb.cuts)
          const pcs = wallPassCuts(e);
          mb.cuts(pcs, { whole: true });
          const body = pcs.length
            ? (q, a, b) => passPrism(mb, q, a, b, C6, pcs) || mb.solid(() => prismL(mb, q, a, b, C6))
            : (q, a, b) => prismL(mb, q, a, b, C6);
          if (!nich.length) {
            for (const pc of stairSplit(e, wi, wallCapSplit(e, wallPieces(wi, e.h))))
              body(clipX(wi.lp, pc.x0, pc.x1), pc.z0, pc.z1);
            mb.cuts();
            return;
          }
          const h2 = e.th / 2,
            cuts = [-h2, h2];
          for (const n of nich) {
            const sk = n.skip || 0;
            cuts.push(n.side > 0 ? h2 - n.depth : -h2 + sk, n.side > 0 ? h2 - sk : -h2 + n.depth);
          }
          const ys = [...new Set(cuts.map(v => Math.round(clamp(v, -h2, h2) * 10) / 10))].sort((a, b) => a - b);
          for (let k = 0; k + 1 < ys.length; k++) {
            const y0 = ys[k],
              y1 = ys[k + 1];
            if (y1 - y0 < 0.3) continue;
            const lyr = wallBand(e, wi.lp, y0, y1);
            const hs = nicheHoles(e, nich, y0, y1);
            for (const pc0 of stairSplit(e, wi, wallCapSplit(e, wallPieces(wi, e.h))))
              for (const pc of rectSub(pc0, hs)) {
                const q = clipX(lyr, pc.x0, pc.x1);
                if (q.length >= 3) body(q, pc.z0, pc.z1);
              }
          }
          mb.cuts();
        },
        { edges: true }
      )
    );
    // a plasterboard partition without a finish on a side: sheets, joints with tape, screw heads (building/walls/walls.js gklFaceGroup)
    const bare = [1, -1].filter(sd => {
      const f = sd > 0 ? e.fa : e.fb;
      return !(f && f.k !== 'none') && !(e.zones || []).some(z => z.side === sd) && !(sd < 0 && ct.info.lin);
    });
    if (bare.length && ct.layers.some(l => l.cls === 'gkl')) {
      const gf = gklFaceGroup(e, bare, wallPassCuts(e));
      if (gf) G3.add(gf);
    }
    return G3;
  },
  get: (e, k) => taperField(e, k),
  /** The buttons of the properties: «Сбросить» — the layout of the studs and the sheets starts at the end of the wall again. */
  action(e, a) {
    if (a !== 'gko0' || !e.gko) return;
    pushUndo();
    delete e.gko;
    changed();
  },
  /** The shift of the layout belongs to the pipes of this very wall. */
  matchSkip: ['gko'],
  set: (e, k, raw) =>
    layoutShiftSet(e, k, raw) ||
    arcBuildupDenied(e, k, raw, log) ||
    taperFieldSet(e, k, raw, log) ||
    wallSetH(e, k, raw, log),
  /** «Копирование свойств»: the finish of the sides А and Б (the panel edits it by its own selects). */
  matchExtra: e => [
    {
      k: 'fa',
      l: 'Отделка, сторона А',
      g: 'mat',
      put: dst => (e.fa ? (dst.fa = JSON.parse(JSON.stringify(e.fa))) : delete dst.fa)
    },
    {
      k: 'fb',
      l: 'Отделка, сторона Б',
      g: 'mat',
      put: dst => (e.fb ? (dst.fb = JSON.parse(JSON.stringify(e.fb))) : delete dst.fb)
    }
  ],
  group: e => {
    const t = typeOf(e);
    return (t ? t.name : `Стена ${fmt(e.th)} мм`) + `, h ${fmt(e.h)}`;
  },
  /** Fields the phone panel always shows (the rest is under «Дополнительно», ui/properties.js `isBasicField`). */
  basic: ['wt', 'kn_sys', 'kn_prof', 'kn_sa', 'kn_sb', 'thk', 'h', 'z', 'len'],
  fields: e => {
    const ty = typeOf(e);
    const F = [{ l: 'Тип стены', k: 'wt', sel: S.wtypes.map(x => [x.id, x.name]) }];
    if (ty && ty.kind === 'knauf') {
      const s = KN[ty.sys];
      F.push({ l: 'Система Кнауф', k: 'kn_sys', sel: Object.keys(KN).map(k => [k, KN[k].n]) });
      if (s.profs.length > 1) F.push({ l: 'Профиль', k: 'kn_prof', sel: s.profs.map(p => [p, `ПС ${p}/50`]) });
      F.push({
        l: 'Лист, сторона А',
        k: 'kn_sa',
        sel: Object.keys(SHEETS)
          .filter(x => !x.startsWith('b:'))
          .map(x => [x, SHEETS[x].n])
      });
      if (s.kind === 'part')
        F.push({
          l: 'Лист, сторона Б',
          k: 'kn_sb',
          sel: Object.keys(SHEETS)
            .filter(x => !x.startsWith('b:'))
            .map(x => [x, SHEETS[x].n])
        });
      if (ty.sys !== 'С631') F.push({ l: 'Минвата в каркасе', k: 'kn_ins', bool: true });
    } else F.push({ l: 'Толщина', k: 'thk', num: true });
    if (isFramedType(ty) && !arcOf(e)) {
      F.push({ l: 'Сдвиг раскладки стоек и листов', k: 'gko', num: true });
      if (e.gko)
        F.push({
          l: 'Раскладка',
          ro: `сдвинута на ${fmt(e.gko)} мм`,
          xa: ['gko0', 'Сбросить'],
          tip: 'Рядовые стойки и листы сдвинуты вместе вдоль стены (от начала к концу — плюс). 0 — раскладка от начала стены.'
        });
    }
    const fit = isFramedType(ty) ? studFitText(e) : '';
    if (fit)
      F.push({
        l: 'Стойки подвинуты под трубы',
        ro: fit,
        tip: 'Программа сдвигает рядовые стойки от труб и добавляет стойку, если шаг стал больше проектного. Уберёте трубу — стойки вернутся на место.'
      });
    F.push(
      { l: 'Высота', k: 'h', num: true },
      { l: 'Отметка низа', k: 'z', num: true },
      { l: 'Длина', k: 'len', num: true },
      { l: 'Дуга: стрела прогиба (0 — прямая)', k: 'arc', num: true },
      ...(arcOf(e) ? [{ l: 'Радиус оси', k: 'arcR', num: true }] : []),
      { l: 'Несущая', k: 'bearing', bool: true },
      {
        l: 'Опирание',
        k: 'base',
        sel: [
          ['auto', 'Авто: наружная — на плиту, перегородка — на пол'],
          ['slab', 'На плиту, до плиты сверху'],
          ['screed', 'На чистый пол (стяжку)']
        ]
      },
      ...taperFields(e),
      { l: 'Линия привязки', k: 'loc', sel: Object.entries(WLOC) },
      { l: 'Стык в начале', k: 'ja', sel: Object.entries(JMODES) },
      { l: 'Стык в конце', k: 'jb', sel: Object.entries(JMODES) }
    );
    return F;
  },
  spec: (e, put) => {
    const G = gklWall(e);
    if (G) {
      const S_ = 'ГКЛ: раскрой и каркас (шт)';
      for (const sd of G.sides)
        for (const l of sd.layers)
          put(
            S_,
            's' + l.sheet + G.Ls,
            {
              name: `Лист ${(SHEETS[l.sheet] || SHEETS['ГКЛ']).n} 1200×${G.Ls}×${String(Math.round((l.y1 - l.y0) * 10) / 10).replace('.', ',')} — по раскладке`,
              u: 'шт'
            },
            r => {
              r.q += l.count;
              r.ids.push(e.id);
            }
          );
      if (G.hasFrame) {
        // bars of standard lengths (profile-stock.js): «шт × длина», the metres are for reference; a taller wall is spliced with a connector
        // the bars: of the profile of the type, and of every part of a build-up built of another profile (gklWall
        // `free` with `sw`: the frame works as a partition, ws4)
        const bars = [
          [G.psPlan, G.studName, 'ps'],
          [G.pnPlan, G.trackName, 'pn'],
          ...(G.free || [])
            .filter(z => z.sw)
            .flatMap(z => [
              [z.psPlan, z.studName, 'ps'],
              [z.pnPlan, z.trackName, 'pn']
            ])
        ];
        for (const [pl, nm, k] of bars)
          if (pl.n)
            put(
              S_,
              k + nm + pl.stock,
              {
                name: `Профиль ${nm}, L=${pl.stock} (справочно ${pl.metres.toFixed(1).replace('.', ',')} п. м)`,
                u: 'шт'
              },
              r => {
                r.q += pl.n;
                r.ids.push(e.id);
              }
            );
        for (const [pl, nm] of bars)
          if (pl.spl)
            put(
              S_,
              'spl' + nm,
              {
                name: `Соединитель профилей ${nm} — наращивание выше ${STOCK_MAX} мм (длина нахлёста — уточнить)`,
                u: 'шт'
              },
              r => {
                r.q += pl.spl;
                r.ids.push(e.id);
              }
            );
        for (const [pl, nm, k] of bars) {
          const kg = profMass(nm);
          if (kg && pl.n)
            put(
              S_,
              'mass' + k + nm,
              {
                name: `Масса профиля ${nm}, кг (по таблице: ${String(kg).replace('.', ',')} кг/м × длина хлыстов)`,
                u: 'кг'
              },
              r => {
                r.q = Math.round((r.q + kg * pl.metres) * 100) / 100;
                r.ids.push(e.id);
              }
            );
        }
        if (G.bentL)
          put(
            S_,
            'bent' + G.prof,
            { name: `в т. ч. ${G.trackName} с надрезами — гнутый по радиусам и аркам (входит в ПН выше)`, u: 'м' },
            r => {
              r.q = Math.round((r.q + G.bentL / 1000) * 10) / 10;
              r.ids.push(e.id);
            }
          );
        if (G.brusM)
          put(
            S_,
            'br' + G.brusSec,
            { name: `Брус сухой строганый ${G.brusSec} мм — усиление стоек дверных проёмов, м`, u: 'м' },
            r => {
              r.q = Math.round((r.q + G.brusM) * 100) / 100;
              r.ids.push(e.id);
            }
          );
        if (G.uaN) {
          put(
            S_,
            'ua' + G.prof + G.psStock,
            { name: `Профиль ПУ ${G.prof}/40/2, L=${G.psStock} — стойки дверных проёмов`, u: 'шт' },
            r => {
              r.q += G.uaN;
              r.ids.push(e.id);
            }
          );
          put(S_, 'uaa', { name: 'Уголок крепёжный для ПУ', u: 'шт' }, r => {
            r.q += G.uaAngles;
            r.ids.push(e.id);
          });
          put(S_, 'uan', { name: 'Анкер для уголков ПУ', u: 'шт' }, r => {
            r.q += G.uaAnchors;
            r.ids.push(e.id);
          });
        }
        // the holes of the pipes along the wall in the webs of the studs, by the diameter
        for (const h of G.pholes)
          put(
            S_,
            'ph' + h.d + '|' + Math.round(h.r * 2),
            { name: `Отверстие Ø${Math.round(h.r * 2)} в стенке стойки под трубу Ø${h.d}`, u: 'шт' },
            r => {
              r.q++;
              r.ids.push(e.id);
            }
          );
        if (G.joinN)
          put(S_, 'jn', { name: 'в т.ч. стойки примыкания (Т/Х-узлы), шт — учтены в ПС', u: 'шт' }, r => {
            r.q += G.joinN;
            r.ids.push(e.id);
          });
        if (G.ps2N)
          put(S_, 'p2', { name: 'в т.ч. вторые стойки ПС у проёмов (короб), шт — учтены в ПС', u: 'шт' }, r => {
            r.q += G.ps2N;
            r.ids.push(e.id);
          });
        put(
          S_,
          'dw',
          { name: 'Дюбель-гвоздь для ПН (шаг 500, на каждом отрезке направляющей пол / потолок)', u: 'шт' },
          r => {
            r.q += G.dowels;
            r.ids.push(e.id);
          }
        );
        put(S_, 'sl', { name: 'Лента уплотнительная — по длине направляющих', u: 'м' }, r => {
          r.q = Math.round((r.q + G.pnLen / 1000) * 10) / 10;
          r.ids.push(e.id);
        });
      }
    }
  },
  ifc: () => ['IFCWALL', 'STANDARD', 'Pset_WallCommon'],
  /**
   * The wall as solids for the IFC export (instead of the triangles of the mesh): one prism over the joined outline of the wall plus the bands of the floor
   * build-up above and below. A curved wall and a wall with niches stay meshes (null); the openings are written as voids of the wall.
   */
  ifcSolids: e => {
    const wi = wallInfo(e);
    if (wi.arc || wallNiches(e).length || !wi.poly || wi.poly.length < 3 || !(e.h > 0)) return null;
    const tie = wallTie(e),
      col = wallCoreCol(computeType(typeOf(e))),
      z0 = e.z || 0;
    const out = [{ k: 'ext', pts: wi.poly.map(p => [p.x, p.y]), z0, depth: e.h, col }];
    if (tie.below > 0.5)
      out.push({ k: 'ext', pts: wi.poly.map(p => [p.x, p.y]), z0: z0 - tie.below, depth: tie.below, col });
    if (tie.above > 0.5) out.push({ k: 'ext', pts: wi.poly.map(p => [p.x, p.y]), z0: z0 + e.h, depth: tie.above, col });
    return out;
  }
};
/**
 * The 3D surface of the core layer of a wall type (core/surface.js): reinforced concrete — pores and seams of the pour, ceramic and silicate brick —
 * courses (250 × 65 with a 10 mm joint), blocks — pores, plaster — grain; null for plasterboard (its sheets are built by gklFaceGroup), insulation, air.
 * @param {object} ct computed type (computeType)
 * @returns {object|null} descriptor
 */
function wallCoreSurf(ct) {
  const core = ct.layers.reduce((a, l) => (l.th > a.th ? l : a), ct.layers[0] || { m: '', th: 0, cls: 'block' });
  const k = { conc: 'concrete', brick: 'brick', aer: 'block', block: 'block', plas: 'plaster' }[core.cls];
  return k ? surfDesc(k) : null;
}
/** The colour (hex) of the core layer of a wall type: the one of the thickest layer (plasterboard sheet, insulation, the material). */
function wallCoreCol(ct) {
  const core = ct.layers.reduce((a, l) => (l.th > a.th ? l : a), ct.layers[0] || { m: '', th: 0, cls: 'block' });
  return core.cls === 'gkl'
    ? (SHEETS[core.sheet] || SHEETS['ГКЛ']).col
    : core.cls === 'ins' || core.cls === 'air'
      ? '#d6d3cc'
      : (MATS[core.m] || { col: '#d9d5cd' }).col;
}
