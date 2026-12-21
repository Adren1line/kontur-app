/**
 * blocks/plumbing/checks-plumbing
 *
 * Checks of the plumbing block (docs/validation.js runs them): a socket close to a bath or shower, manifold units, pipes (slope, fittings,
 * speed, floor and RC wall crossings), fixtures (shower drain and screed height, unconnected ports, wall-hung closet frames), screeds
 * and pipe crossings. Orders of the rules: 32, 40–45, 48, 49, 70, 72 (one list for all blocks, see docs/validation.js).
 *
 * Cross-discipline reads, kept in the block whose data the rule inspects:
 *  • «dev-socket-bath» (order 32) reports a socket (an electrical device) near a bath or shower; it scans the fixtures, so it lives here
 *    and not in electrical. Its counterpart is «fix-socket» (order 46) in blocks/electrical/checks-electrical: no socket near a washer.
 *  • «pipe» reads the walls of the building block (a pipe through an RC wall); the element it reports is a pipe, so it stays here.
 */
import { S, visible } from '../../core/document.js';
import { closedSegs, segCrossPoly } from '../../core/entity-geometry.js';
import { dist, inPoly, mid, plural, segPt } from '../../core/geom.js';
import { query } from '../../core/query.js';
import { floorAt, isRC, lvCur, slabUnder, wallInfo, wallLining, wallSnd } from '../building/index.js';
import { checkRule } from '../checks/index.js';
import { DEVK } from '../routing/index.js';
import { wmBehind, wmShort } from './appliances.js';
import { SEW_SLOPE_TOL } from './asm-sewer-mep.js';
import { SEW_SLOPE_SRC, sewSlopeMin } from './asm-sewer-sim.js';
import { pipeCrossIssues } from './crossings.js';
import { drainFacts, drainName, screedIssues } from './drains.js';
import { FIXK, fixHull, fixScreed } from './fixtures.js';
import { mfNodeChecks } from './manifold-parts.js';
import { mfCabFit } from './manifold-tece.js';
import { mfCabOf, mfClash, mfInletGroups, mfLay, mfPower, mfSock } from './manifold.js';
import { fitPortIssues } from './pipe-fit.js';
import { pwIssues, pwRuns } from './pipe-inwall.js';
import { VMAX, insTh, pipeHyd, sewerChecks } from './pipe-network.js';
import { PSYS, decompose, pipeEnds, pipeModules, pipeZ, pipeZRoom, pkind, portsOf } from './pipes.js';
import { rkChecks, rkTees } from './riser-sewer.js';
import { SAN_RETIRED, instGeo } from './sanitary-lib.js';
import { SEW_FAIL, pipeFloorHits } from './sewer-gen.js';
import { vtGeo, vtOf, vtThin } from './viega-traps.js';
import { woutFeeds } from './water-outlet.js';

/* the walk over the visible elements (sweep 'ents', see blocks/building/checks-building.js) */
checkRule('dev-socket-bath', {
  order: 32,
  sweep: 'ents',
  types: ['dev'],
  visible: true,
  each(e, { add: add_, memo }) {
    const d = DEVK[e.kind];
    if (!d) return;
    if (d.f === 'socket') {
      const fixes = memo('fixes', () => S.ents.filter(f => f.type === 'fix' && visible(f)));
      for (const f of fixes) {
        if (!['bath', 'shower'].includes(f.kind)) continue;
        const hull = fixHull(f);
        let dm = Infinity;
        for (const s of closedSegs(hull)) dm = Math.min(dm, dist(segPt(s.a, s.b, e.p), e.p));
        if (inPoly(e.p, hull)) dm = 0;
        if (dm < 600)
          add_(
            e,
            'bad',
            `Розетка ближе 0,6 м от ${f.kind === 'bath' ? 'ванны' : 'душа'} (${Math.round(dm)} мм) — по ПУЭ 7.1.48 так нельзя.`,
            e.p
          );
      }
    }
  }
});
checkRule('fix-manifold', {
  order: 40,
  sweep: 'ents',
  types: ['fix'],
  visible: true,
  each(e, { add: add_ }) {
    if (e.kind !== 'manifold') return;
    try {
      // the parts that go into the wall are one reason: one remark; the intersections of the parts are listed one by one
      const clash = mfClash(e),
        inWall = clash.filter(c => !c.b && / заходит в стену на /.test(c.msg));
      if (inWall.length)
        add_(
          e,
          'warn',
          `Коллекторный узел: детали заходят в стену (${inWall.length}): ${[...new Set(inWall.map(c => c.msg.split(' заходит в стену')[0]))].slice(0, 3).join(', ')} — увеличьте отступ от стены`,
          e.p
        );
      for (const c of clash.filter(c => !inWall.includes(c)).slice(0, 4))
        add_(e, 'warn', 'Коллекторный узел: ' + c.msg, e.p);
      if (e.cfg && e.cfg.v !== 2 && mfCabOf(e)) {
        const f = mfCabFit(mfLay(e));
        if (f && !f.fits)
          add_(
            e,
            'info',
            `Коллекторный узел не помещается в шкаф TECE ${f.rec.art} (${f.rec.meta.w}×${f.rec.meta.h}, глубина ${f.rec.meta.d}): узел ${Math.round(f.nw)}×${Math.round(f.nh)}, глубина ${Math.round(f.dn)} мм — уменьшите отступ от стены или число выходов.`,
            e.p
          );
      }
      for (const m of mfNodeChecks(e)) add_(e, m.sev, 'Коллекторный узел: ' + m.msg, e.p);
      for (const g of mfInletGroups(e))
        if (g.dn !== '1″')
          add_(
            e,
            'warn',
            'Группа подключения TECE рассчитана на коллектор 1″ (наружная резьба 1″), а у линии ' + g.dn,
            e.p
          );
      const P = mfPower(e);
      if (P.need && !mfSock(e))
        add_(
          e,
          'warn',
          `Коллекторному узлу нужно питание 230 В (≈${P.W} Вт: ${P.list.map(x => x[0]).join(', ')}) — розетки ближе 1,5 м нет. Конструктор коллектора → «Добавить розетку рядом».`,
          e.p
        );
    } catch (err) {}
  }
});
checkRule('pipe', {
  order: 42,
  sweep: 'ents',
  types: ['pipe'],
  visible: true,
  each(e, { add: add_ }) {
    const k = pkind(e);
    if (k === 'sewer') {
      // by the real heights of the points (a point may carry its own height): the flow goes from the first point; every horizontal segment falls
      // along it by not less than 1/D (the checks of an assembly allow the same SEW_SLOPE_TOL for the fittings)
      const mn = sewSlopeMin(e.d) || 0;
      const zs = pipeZ(e);
      let worst = null;
      for (let i = 0; i + 1 < e.pts.length; i++) {
        const L = dist(e.pts[i], e.pts[i + 1]);
        if (L < 1 || Math.abs(zs[i] - zs[i + 1]) > L) continue;
        const s = (zs[i] - zs[i + 1]) / L;
        if (!worst || s < worst.s) worst = { s, i };
      }
      const fmtS = v => String(Math.round(v * 10000) / 10000).replace('.', ',');
      if (worst && worst.s < -SEW_SLOPE_TOL)
        add_(
          e,
          'bad',
          `Контруклон канализации Ø${e.d}: участок ${worst.i + 1} поднимается по ходу стока (${fmtS(-worst.s)}) — вода встанет в трубе.`,
          e.pts[worst.i]
        );
      else if (worst && worst.s < mn - SEW_SLOPE_TOL)
        add_(
          e,
          'warn',
          `Уклон канализации Ø${e.d} ${worst.s.toFixed(3).replace('.', ',')} меньше минимального ${fmtS(mn)} (1/D; ${SEW_SLOPE_SRC.split(';')[0]}).`,
          e.pts[worst.i]
        );
    }
    {
      const M = pipeModules(e);
      for (const v of M.verts)
        if (v.bad) {
          add_(
            e,
            'warn',
            `Угол ${Math.round(v.deg)}° не собирается из стандартных отводов (${M.lib.ang.join('/')}°) — ближайший ${String(decompose(M.lib, v.deg).s).replace('.', ',')}°.`,
            v.p
          );
          break;
        }
      for (const v of M.verts)
        if (v.tight) {
          add_(
            e,
            'warn',
            `Поворот Ø${e.d} R=${Math.round(v.occ / Math.tan((v.deg * Math.PI) / 360))} мм меньше ${String(v.rmin / e.d).replace('.', ',')}·D (${Math.round(v.rmin)} мм) — нужен уголок или изменить трассу.`,
            v.p
          );
          break;
        }
      // the sewer is built of standard parts by sewer-fit.js: its own checks (sewerChecks) judge the length of a run
      for (const r of k === 'sewer' ? [] : M.runs)
        if (r.short) {
          add_(e, 'warn', 'Участок трубы короче, чем занимают фитинги — точки слишком близко.', r.a);
          break;
        }
    }
    for (const c of sewerChecks(e)) add_(e, c.lvl, c.msg, c.p);
    for (const c of pipeFloorHits(e)) add_(e, c.lvl, c.msg, c.p);
    for (const c of pwIssues(e)) add_(e, c.lvl, c.msg, c.p);
    for (const c of fitPortIssues(e)) add_(e, 'warn', c.msg, c.p);
    {
      const H = pipeHyd(e);
      if (H && H.v > VMAX)
        add_(
          e,
          'warn',
          `Скорость воды ${H.v.toFixed(2).replace('.', ',')} м/с > ${VMAX} м/с (${H.n} ${plural(H.n, 'прибор', 'прибора', 'приборов')}, Q=${H.Q.toFixed(2).replace('.', ',')} л/с, упрощённо по DIN 1988-300) — увеличьте диаметр${H.need ? ' до Ø' + H.need : ''}.`,
          e.pts[0]
        );
    }
    for (const c of pipeLiningHits(e)) add_(e, 'bad', c.msg, c.p);
    for (const w of query('wall')) {
      if (!visible(w) || !isRC(w)) continue;
      const poly = wallInfo(w).poly;
      for (let i = 0; i < e.pts.length - 1; i++)
        if (segCrossPoly(e.pts[i], e.pts[i + 1], poly)) {
          add_(
            e,
            'warn',
            'Труба проходит через ЖБ стену: алмазное бурение с риском перебить арматуру — нужно согласование.',
            mid(e.pts[i], e.pts[i + 1])
          );
          break;
        }
    }
  }
});
/**
 * A pipe that goes into the frame of a lining (wallLining: С625 / С623, a build-up — the frame stands off its base with a free gap): the body of
 * the pipe with its insulation along a stretch parallel to the wall (within 45°) or of a vertical stretch reaches the band of the frame layers —
 * the studs and the tracks will not stand on their designed place, the boards move off it. [{ msg, p, mm (how deep into the frame), w }], one per
 * wall (the deepest place). Only the geometry: a clearance between a pipe and a profile has no norm in the knowledge base (MISSING-fx1). Not judged:
 * a stretch that crosses the lining (an outlet through the boards between the studs), a pipe laid in the wall to a port of this wall (pipe-inwall).
 * @param {object} e the pipe
 */
function pipeLiningHits(e) {
  if (!e.pts || e.pts.length < 2) return [];
  const out = [];
  const R = e.d / 2 + insTh(e);
  const zs = pipeZ(e);
  const own = new Set(
    pwRuns(e)
      .filter(r => r.inWall && r.host)
      .map(r => r.host.w && r.host.w.id)
  );
  const name = `Труба ${(PSYS[e.sys] || {}).n || ''} Ø${e.d}`.replace('  ', ' ');
  for (const w of query('wall')) {
    if (!visible(w) || own.has(w.id)) continue;
    const Ln = wallLining(w);
    if (!Ln) continue;
    const I = wallInfo(w);
    if (!I || I.arc) continue;
    const z0 = +w.z || 0,
      z1 = z0 + (+w.h || 2700);
    const loc = p => [(p.x - w.a.x) * I.u.x + (p.y - w.a.y) * I.u.y, (p.x - w.a.x) * I.n.x + (p.y - w.a.y) * I.n.y];
    let best = null;
    for (let i = 0; i + 1 < e.pts.length; i++) {
      const A = loc(e.pts[i]),
        B = loc(e.pts[i + 1]);
      const za = zs[i],
        zb = zs[i + 1];
      const dx = B[0] - A[0],
        dy = B[1] - A[1],
        Lp = Math.hypot(dx, dy);
      // the stretches of the segment along the wall to judge: [s] parameters of its ends
      let ss;
      if (Lp < 1) {
        if (A[0] < 0 || A[0] > I.L) continue;
        if (Math.max(za, zb) + R <= z0 || Math.min(za, zb) - R >= z1) continue;
        ss = [0];
      } else {
        if (Math.abs(dx) / Lp < Math.SQRT1_2) continue;
        let s0 = (0 - A[0]) / dx,
          s1 = (I.L - A[0]) / dx;
        if (s0 > s1) [s0, s1] = [s1, s0];
        s0 = Math.max(0, s0);
        s1 = Math.min(1, s1);
        if (s1 <= s0) continue;
        ss = [s0, s1];
      }
      for (const s of ss) {
        const y = A[1] + dy * s,
          z = za + (zb - za) * s;
        if (Lp >= 1 && (z + R <= z0 || z - R >= z1)) continue;
        for (const l of Ln.linings) {
          const ov = Math.min(l.frame.y1, y + R) - Math.max(l.frame.y0, y - R);
          if (ov > 0.5 && (!best || ov > best.mm))
            best = {
              mm: ov,
              p: {
                x: e.pts[i].x + (e.pts[i + 1].x - e.pts[i].x) * s,
                y: e.pts[i].y + (e.pts[i + 1].y - e.pts[i].y) * s
              }
            };
        }
      }
    }
    if (best)
      out.push({
        ...best,
        w,
        msg: `${name} заходит в каркас облицовки на ${Math.round(best.mm)} мм (стена №${w.id}): стойки и направляющие не встанут на проектное место — сдвиньте трубу или каркас.`
      });
  }
  return out;
}
/** A pipe whose axis (with the insulation) goes into the slab over it or under it (a riser through the slab and a pipe «в стяжке» are not judged). */
function pipeZIssue(e, add_) {
  if (!pipeZRoom(e)) return;
  const zs = pipeZ(e);
  const r = e.d / 2 + insTh(e);
  const lo = lvCur().top + r;
  for (let i = 0; i < e.pts.length; i++) {
    const near = e.pts[i + 1] || e.pts[i - 1];
    if (near && dist(e.pts[i], near) < 5) continue;
    const hi = slabUnder([e.pts[i]]) - r;
    if (zs[i] > hi + 1)
      return add_(
        e,
        'warn',
        `Труба Ø${e.d}: ось на ${Math.round(zs[i])} мм (с изоляцией) уходит в плиту над ней — не выше ${Math.round(hi)} мм.`,
        e.pts[i]
      );
    if (zs[i] < lo - 1)
      return add_(
        e,
        'warn',
        `Труба Ø${e.d}: ось на ${Math.round(zs[i])} мм уходит в плиту пола — не ниже ${Math.round(lo)} мм (или «в стяжке»).`,
        e.pts[i]
      );
  }
}
checkRule('pipe-z', {
  order: 43,
  sweep: 'ents',
  types: ['pipe'],
  visible: true,
  each: (e, { add: add_ }) => pipeZIssue(e, add_)
});
checkRule('fix-screed', {
  order: 44,
  sweep: 'ents',
  types: ['fix'],
  visible: true,
  each(e, { add: add_ }) {
    if (e.kind === 'manifold' || !FIXK[e.kind]) return;
    if (e.kind === 'shower' && e.cfg.base !== 'tray') {
      const need = e.cfg.base === 'drain' ? 80 : 70;
      const have = fixScreed(e);
      if (have < need)
        add_(
          e,
          'bad',
          `Трап/лоток требует ~${need} мм над плитой, в проекте стяжка ${have} мм: поднимите пол или выберите поддон / низкий трап.`,
          e.p
        );
    }
  }
});
checkRule('sewer-fail', {
  order: 47,
  sweep: 'ents',
  types: ['fix'],
  visible: true,
  // an outlet the auto route of the sewer could not lay by gravity (sewer-gen.js: SEW_FAIL), while it stays free
  each(e, { add: add_ }) {
    for (const f of SEW_FAIL) {
      if (f.fid !== e.id || f.lv !== lvCur().id) continue;
      const free = !S.ents.some(
        x =>
          x.type === 'pipe' &&
          pkind(x) === 'sewer' &&
          x.pts.length &&
          [x.pts[0], x.pts[x.pts.length - 1]].some(p => dist(p, f.p) < 40)
      );
      // (or an assembly of the MEP mode docked with the fixture)
      const docked = S.ents.some(x => Array.isArray(x.ext) && x.ext.some(d => d.to && d.to.ent === e.id));
      if (free && !docked) add_(e, 'bad', f.msg, f.p);
    }
  }
});
checkRule('fix-ports', {
  order: 48,
  sweep: 'ents',
  types: ['fix'],
  visible: true,
  each(e, { add: add_ }) {
    const K = FIXK[e.kind];
    if (e.kind === 'manifold' || !K) return;
    for (const q of portsOf(e)) {
      if (K.src) break;
      if (q.opt) continue; // an optional output (the third output of a SmartBox) may stay free
      const has = S.ents.some(
        p =>
          p.type === 'pipe' &&
          (PSYS[p.sys] || {}).g === (PSYS[q.s] || {}).g &&
          pipeEnds(p).some(en => dist(en.p, q.p) < 30)
      );
      if (!has && !woutFeeds(e, q)) {
        add_(e, 'info', `Не подключено: ${(PSYS[q.s] || {}).n} ${q.n}`, q.p);
        break;
      }
    }
    if (e.kind === 'wcinst') {
      const g = instGeo(e);
      if (g.sup.need && !g.reinf)
        add_(
          e,
          'bad',
          `Инсталляция: ${g.sup.txt}. Нужно усиление — 2 трубы ≥50×50 пол–потолок и перемычка над рамой (стяжные винты / сварка) или профиль TECEprofil 33×33 на соединительных уголках 9010002.`,
          e.p
        );
      else if (g.reinf)
        add_(
          e,
          'info',
          g.tece
            ? `Инсталляция усилена профилем TECEprofil ${g.ps}×${g.ps}: 2 стойки пол–потолок + ригель на уголках 9010002 (${g.sup.txt}).`
            : `Инсталляция усилена: 2 стойки ${g.ps}×${g.ps} пол–потолок + перемычка, ${g.join === 'weld' ? 'сварка' : 'стяжные винты М8'} (${g.sup.txt}).`,
          e.p
        );
      if (g.wantIn && g.mode !== 'in')
        add_(
          e,
          'warn',
          'Инсталляция «внутри стены» возможна только в каркасной стене — сейчас считается «к стене».',
          e.p
        );
      if (g.legs && (g.legLen < g.travel[0] || g.legLen > g.travel[1]))
        add_(
          e,
          'warn',
          `Ножки инсталляции ${g.M.art}: нужно ${Math.round(g.legLen)} мм, ход ${g.travel[0]}–${g.travel[1]} мм (стоят на верху ${g.baseKind}; высота чаши ${Math.round(g.rim)} мм, пирог пола).`,
          e.p
        );
      if (g.mode === 'in' && g.cavity < g.M.D)
        add_(e, 'bad', `Рама ${g.M.D} мм не помещается в полость перегородки ${Math.round(g.cavity)} мм.`, e.p);
    }
  }
});

/**
 * Access to the water and drain points of a washer / dryer / drying cabinet (order 49): a point behind the body (its width + 30 mm and up to its top) cannot be reached —
 * the own ports, an outlet «Вывод со стены» for a washer and a washing machine trap; a hose that does not reach its point.
 */
checkRule('fix-wm-access', {
  order: 49,
  sweep: 'ents',
  types: ['fix'],
  visible: true,
  each(e, { add: add_ }) {
    if ((e.kind !== 'washer' && e.kind !== 'drycab') || !e.cfg) return;
    const pts = portsOf(e).map(q => ({ p: q.p, z: q.z, f: e }));
    for (const f of S.ents) {
      if (f.type !== 'fix' || f === e || !visible(f)) continue;
      const mine =
        (f.kind === 'wout' && f.cfg && f.cfg.use === 'washer') || (f.kind === 'vtrap' && f.cfg && f.cfg.app !== 'dish');
      if (!mine) continue;
      for (const q of portsOf(f)) pts.push({ p: q.p, z: q.z, f });
    }
    const hit = pts.find(t => wmBehind(e, t.p, t.z));
    if (hit)
      add_(
        e,
        'warn',
        `Подвод за ${e.kind === 'drycab' ? 'сушильным шкафом' : 'стиральной машиной'} — нет доступа к крану; вынесите сбоку.`,
        hit.p
      );
    for (const h of wmShort(e))
      add_(
        e,
        'warn',
        `Шланг не дотягивается — ${Math.round(h.dist - h.len)} мм (до точки ${Math.round(h.dist)} мм, шланг ${h.len} мм): ${h.n}.`,
        e.p
      );
  }
});
/**
 * A TECE module that left the catalog (order 44): the project had an installation or a module that the program drew itself (no model of the maker); it was replaced by the loaded one when the project was opened —
 * the remark says what was replaced by what.
 */
checkRule('fix-migrated', {
  order: 44,
  sweep: 'ents',
  types: ['fix'],
  visible: true,
  each(e, { add: add_ }) {
    const c = e.cfg;
    if (!c || !c.migFrom) return;
    const to =
      e.kind === 'wcinst'
        ? 'TECE ' + String(SAN_RETIRED[c.migFrom] || c.inst).replace('tece-', '')
        : 'вывод воды со стены';
    add_(
      e,
      'info',
      `«${c.migFrom}» больше нет в каталоге (в каталоге только модули TECE, загруженные моделью производителя): заменено на ${to}.`,
      e.p
    );
  }
});
/**
 * The sleeve of a built-in trap Viega (order 47): its length is 20–60 mm, so the finish in front of the structural face of the host wall must be as thick; with another
 * thickness the sleeve does not fit (a bare wall gives 0 mm).
 */
checkRule('fix-vtrap', {
  order: 47,
  sweep: 'ents',
  types: ['fix'],
  visible: true,
  each(e, { add: add_ }) {
    if (e.kind !== 'vtrap' || !e.cfg || vtOf(e).mount !== 'in') return;
    const g = vtGeo(e),
      th = vtThin(e);
    if (th)
      add_(
        e,
        'warn',
        `Стена ${Math.round(S.ents.find(w => w.id === e.host).th)} мм тонка для встраиваемого сифона Viega ${vtOf(e).art}: нужно не меньше ${Math.round(th)} мм.`,
        e.p
      );
    if (!g.ok)
      add_(
        e,
        'warn',
        `Толщина облицовки ${Math.round(g.fin)} мм вне 20–60 мм для сифона Viega ${vtOf(e).art}: гильзу не подобрать — измените облицовку или модель сифона.`,
        e.p
      );
  }
});
/**
 * The sewer riser of POLO-KAL NG (order 46): the fittings that do not fit under one another at the given heights are moved down by the layout — the message says by how much.
 * The riser of the series pp builds nothing of the kind.
 */
checkRule('fix-riserk', {
  order: 46,
  sweep: 'ents',
  types: ['fix'],
  visible: true,
  each(e, { add: add_ }) {
    if (e.kind !== 'riserK' || !e.cfg) return;
    // the old riser that could not become the riser assembly when the project was opened (asm-riser.js: rsMigrate)
    add_(
      e,
      'warn',
      `Старый стояк — замените инструментом «Стояк» MEP-режима${e.cfg.old ? ' (не переведён: ' + e.cfg.old + ')' : ''}.`,
      e.p
    );
    for (const m of rkChecks(e, rkTees(e))) add_(e, 'warn', m, e.p);
  }
});
checkRule('screeds', { order: 70, run: ({ add }) => screedIssues(add) });
checkRule('pipe-crossings', { order: 72, run: ({ add }) => pipeCrossIssues(add) });

/* a TECE shower drain: the travel of its supports and the slope of the floor to it (TG 2020 of TECEdrainline 2-28 / 2-9, TECEdrainprofile 1-20 / 1-8, TECEdrainpoint S 3-22 / 3-9) */
checkRule('fix-drain-tece', {
  order: 45,
  sweep: 'ents',
  types: ['fix'],
  visible: true,
  each(e, { add: add_ }) {
    if (e.kind !== 'fdrain') return;
    const FA = drainFacts(e);
    if (!FA) return;
    const F = floorAt(e.p);
    if (!F.zone) return;
    const avail = F.ffl - F.slabTop;
    if (FA.Hmax && avail > FA.Hmax + 0.5)
      add_(
        e,
        'warn',
        `Трап ${drainName(e)}: от плиты до решётки ${Math.round(avail)} мм, опоры TECE регулируются до ${FA.Hmax} мм — нужна подсыпка под трап.`,
        e.p
      );
    const sl = +(F.zone.slope || {}).i;
    if (sl && sl < FA.iMin)
      add_(e, 'warn', `Трап ${drainName(e)}: уклон пола ${sl} % — TECE требует не менее ${FA.iMin} % к трапу.`, e.p);
    if (sl && FA.iMax && sl > FA.iMax)
      add_(e, 'warn', `Трап ${drainName(e)}: уклон пола ${sl} % — TECE рекомендует не более ${FA.iMax} %.`, e.p);
  }
});

/* a pipe through a soundproofed wall (soundproofing systems of the building block): the node with a sleeve and a sealed gap */
checkRule('sound-pipe-wall', {
  order: 81,
  run({ add: add_ }) {
    for (const w of query('wall')) {
      if (!visible(w) || !wallSnd(w)) continue;
      const poly = wallInfo(w).poly;
      for (const p of query('pipe')) {
        if (!visible(p) || !p.pts) continue;
        for (let i = 0; i < p.pts.length - 1; i++)
          if (segCrossPoly(p.pts[i], p.pts[i + 1], poly)) {
            add_(
              p,
              'warn',
              `Труба №${p.id} проходит через звукоизолированную стену №${w.id}: оформите узел — гильза с виброразвязкой, зазор заделать герметиком (иначе падает Rw)`,
              p.pts[i]
            );
            break;
          }
      }
    }
  }
});
