/**
 * blocks/building/checks-building.js
 *
 * Checks of the building block (docs/validation.js runs them): niches deeper than the wall, wall height and brackets, sheet joints,
 * door leaves, openings in load-bearing walls, curtain walls, loads, reinforcement tubes, hanging bodies, stairs, glass and openings,
 * clashes of the structure with the openings (struct-clash), hangers of a ceiling on its connectors (ceil-hangers), service hatches, slab passages.
 * Orders of the rules: 20, 38, 50–56, 76, 78, 80, 82, 91, 93, 98 (one list for all blocks, see docs/validation.js).
 */
import { S, visible } from '../../core/document.js';
import { add, dist, fmt, mid, mul, polyCentroid, sub } from '../../core/geom.js';
import { XT } from '../../core/xt.js';
import { checkRule } from '../checks/index.js';
import { aluChecks } from './openings/curtain-walls.js';
import { glassChecks } from './openings/glass.js';
import { isArched } from './openings/opening-outline.js';
import { isWallOpening, openingsOverlap } from './openings/opening-place.js';
import { openingChecks } from './openings/openings.js';
import { winArchChecks } from './openings/windows.js';
import { ceilHangNote } from './slabs/ceilings.js';
import { slabPassIssues } from './slabs/slab-openings.js';
import { stairChecks } from './stairs/stairs.js';
import { gbodyCalc } from './structure/gkl-bodies.js';
import { hostPt, isCons, loadCheck, reinfCavity, tubeSec } from './structure/reinforcement.js';
import { hatchIssues } from './structure/revision-hatches.js';
import { structClashIssues } from './structure/struct-clash.js';
import { ARC_BUILDUP_NO, LEVEL_PLASTER, levelPlaster } from './walls/wall-taper.js';
import { BUILDUP_FREE_GAP, buildupOf, computeType, isFramedType, isRC, typeOf } from './walls/wall-types.js';
import { RFK, byId, gklWall, opInfo, wallNiches } from './walls/walls.js';

/** Names of the opening types for the messages. */
const OPN_NAME = { door: 'дверь', window: 'окно', opening: 'проём' };
/** Length (mm) of the stretch two straight walls share when they lie one on another (axes within half the thinner wall, parallel, same heights); 0 otherwise. */
function wallsOverlapLen(a, b) {
  const da = sub(a.b, a.a),
    La = Math.hypot(da.x, da.y),
    db = sub(b.b, b.a),
    Lb = Math.hypot(db.x, db.y);
  if (La < 1 || Lb < 1) return 0;
  const u = { x: da.x / La, y: da.y / La };
  // parallel: the sine of the angle between the axes is below 0.01
  if (Math.abs(u.x * db.y - u.y * db.x) / Lb > 0.01) return 0;
  const side = p => Math.abs((p.x - a.a.x) * u.y - (p.y - a.a.y) * u.x);
  const lim = Math.min(a.th, b.th) / 2;
  if (side(b.a) > lim || side(b.b) > lim) return 0;
  const za = +a.z || 0,
    zb = +b.z || 0;
  if (Math.min(za + (+a.h || 0), zb + (+b.h || 0)) - Math.max(za, zb) <= 1) return 0;
  const t1 = (b.a.x - a.a.x) * u.x + (b.a.y - a.a.y) * u.y,
    t2 = (b.b.x - a.a.x) * u.x + (b.b.y - a.a.y) * u.y;
  return Math.min(La, Math.max(t1, t2)) - Math.max(0, Math.min(t1, t2));
}

checkRule('wall-niches', {
  order: 20,
  run({ add: add_ }) {
    for (const w of S.ents) {
      if (w.type !== 'wall' || !visible(w)) continue;
      let ns = [];
      try {
        ns = wallNiches(w);
      } catch (err) {}
      for (const n of ns) {
        const e = byId(n.id);
        if (!e || n.noFrame) continue;
        const rest = Math.round(w.th - (n.raw ?? n.depth));
        if (rest <= 0)
          add_(
            e,
            'bad',
            `${n.n}: корпус глубже стены (${Math.round(n.raw ?? n.depth)} мм при толщине ${Math.round(w.th)} мм) — проходит насквозь. Нужна стена толще, накладной монтаж или короб.`
          );
        else if (rest < 25)
          add_(
            e,
            'warn',
            `${n.n}: за корпусом остаётся ${rest} мм — обшивка обратной стороны прорезается. Утолщите стену (двойной каркас / короб) или выберите накладной монтаж.`
          );
        else if (isFramedType(typeOf(w)))
          add_(
            e,
            'info',
            `${n.n} в каркасной стене: каркас по периметру ниши (стойки и перемычки ПН) добавлен автоматически.`
          );
      }
    }
  }
});

/* the walk over the visible elements (sweep 'ents'): one branch per element type, see the other checks-*.js for the rest */
checkRule('door-window', {
  order: 38,
  sweep: 'ents',
  types: ['door', 'window'],
  visible: true,
  each(e, { add: add_ }) {
    if (e.type === 'window' && e.cfg && e.cfg.kind === 'alu') {
      const I = opInfo(e);
      for (const [l, m] of aluChecks(e)) add_(e, l, 'Витраж: ' + m, I ? I.c : null);
    }
    if (e.type === 'window' && isArched(e) && !(e.cfg && e.cfg.kind === 'alu')) {
      const I = opInfo(e);
      for (const [l, m] of winArchChecks(e)) add_(e, l, 'Арочное окно: ' + m, I ? I.c : null);
    }
    const w = byId(e.host);
    if (w && (w.bearing || isRC(w)) && !(e.meta && /усилен|проект/i.test(e.meta.note || '')))
      add_(
        e,
        'warn',
        'Проём в несущей стене: нужен проект усиления (перемычка/обрамление). Если проём существующий — отметьте это в заметке.',
        opInfo(e) ? opInfo(e).c : null
      );
  }
});
/* two openings of one wall that overlap (the placing commands never do it; the properties and the grips can) */
checkRule('openings-overlap', {
  order: 39,
  sweep: 'ents',
  types: ['door', 'window', 'opening'],
  visible: true,
  each(e, { add: add_, memo }) {
    const byHost = memo('openings-by-host', () => {
      const m = new Map();
      for (const o of S.ents)
        if (isWallOpening(o) && visible(o)) {
          if (!m.has(o.host)) m.set(o.host, []);
          m.get(o.host).push(o);
        }
      return m;
    });
    const I = opInfo(e);
    if (!I) return;
    for (const o of byHost.get(e.host) || [])
      // one report per pair: on the element met later in the list
      if (o.id < e.id && openingsOverlap(e, o))
        add_(e, 'bad', `Проём накладывается на ${OPN_NAME[o.type]} №${o.id} — раздвиньте их по стене.`, I.c);
  }
});
/* one wall on top of another: they run along one line and share a stretch longer than 50 mm */
checkRule('wall-on-wall', {
  order: 57,
  run({ add: add_ }) {
    const ws = S.ents.filter(w => w.type === 'wall' && visible(w) && !(w.arc && Math.abs(w.arc) >= 1e-6));
    for (let i = 0; i < ws.length; i++)
      for (let j = i + 1; j < ws.length; j++) {
        const L = wallsOverlapLen(ws[i], ws[j]);
        if (L > 50)
          add_(
            ws[j],
            'bad',
            `Стена лежит поверх стены №${ws[i].id} (общий участок ${fmt(L)} мм) — удалите лишнюю или сдвиньте.`,
            mid(ws[j].a, ws[j].b)
          );
      }
  }
});
checkRule('wall', {
  order: 50,
  sweep: 'ents',
  types: ['wall'],
  visible: true,
  each(e, { add: add_ }) {
    const i = computeType(typeOf(e)).info;
    if (i.maxH && e.h > i.maxH)
      add_(
        e,
        'bad',
        `Высота ${fmt(e.h)} больше допустимой для системы (${fmt(i.maxH)} мм${i.approxH ? ', ориентир.' : ''}).`,
        mid(e.a, e.b)
      );
    // a build-up on a frame is not built on a curved wall (ws3): an old project may have one
    if (e.arc && buildupOf(typeOf(e))) add_(e, 'warn', ARC_BUILDUP_NO + '.', mid(e.a, e.b));
    // a levelling build-up (ws3): the plaster where the frame does not fit — within the layer of the manufacturer
    // (LEVEL_PLASTER: КНАУФ-Ротбанд, стена 5 – 50 мм, локально до 100 мм)
    for (const p of levelPlaster(e)) {
      const at = add(e.a, mul(sub(e.b, e.a), (p.x0 + p.x1) / 2 / Math.max(1, dist(e.a, e.b))));
      const sdN = p.side > 0 ? 'А' : 'Б';
      if (p.tMax > LEVEL_PLASTER.maxLocal + 0.5)
        add_(
          e,
          'bad',
          `Выравнивающая штукатурка на стороне ${sdN}: слой до ${fmt(p.tMax)} мм больше допустимого (${LEVEL_PLASTER.max} мм, локально до ${LEVEL_PLASTER.maxLocal} мм) — возьмите профиль меньшей глубины, чтобы каркас встал раньше.`,
          at
        );
      else if (p.tMax > LEVEL_PLASTER.max + 0.5)
        add_(
          e,
          'warn',
          `Выравнивающая штукатурка на стороне ${sdN}: слой до ${fmt(p.tMax)} мм больше ${LEVEL_PLASTER.max} мм (допускается только локально, до ${LEVEL_PLASTER.maxLocal} мм) — возьмите профиль меньшей глубины.`,
          at
        );
      if (p.tMin < LEVEL_PLASTER.min - 0.05)
        add_(
          e,
          'warn',
          `Выравнивающая штукатурка на стороне ${sdN}: слой от ${fmt(p.tMin)} мм — тоньше наименьшего (${LEVEL_PLASTER.min} мм).`,
          at
        );
    }
    const G = gklWall(e);
    // a build-up whose gap to the base is larger than BUILDUP_FREE_GAP (ws4, rule of the owner): the frame is not
    // fixed to the base and works as a partition; a ceiling profile is replaced by a stud one there
    if (G)
      for (const z of G.free || []) {
        const sdN = z.side > 0 ? 'А' : 'Б';
        const at = add(e.a, mul(sub(e.b, e.a), (z.x0 + z.x1) / 2 / Math.max(1, dist(e.a, e.b))));
        const r1 = v => fmt(Math.round(v * 10) / 10),
          r0 = v => fmt(Math.round(v));
        const gp = z.gap1 - z.gap0 >= 0.5 ? `${r1(z.gap0)}…${r1(z.gap1)}` : r1(z.gap0);
        const where = z.whole ? '' : ` на участке ${r0(z.x0)}…${r0(z.x1)} мм от начала стены`;
        add_(
          e,
          'info',
          `Нарост стороны ${sdN}${where}: зазор до основы ${gp} мм больше ${BUILDUP_FREE_GAP} мм — каркас не крепится к основе и работает как перегородка (направляющие — к полу и потолку, крайние стойки — к примыкающим стенам).`,
          at
        );
        if (z.sw)
          add_(
            e,
            'warn',
            `Нарост стороны ${sdN}${where}: профиль «${z.sw.from.n}» без подвесов к основе не стоит — участок собран из стоечного профиля ${z.studName} и направляющих ${z.trackName} (по высоте стены ${fmt(e.h)} мм; держит до ${fmt(z.sw.maxH)} мм, ориентир.). Выберите в типе стены стоечный профиль.`,
            at
          );
        if (z.sw ? !z.sw.ok : !z.c.free && z.maxH && e.h > z.maxH)
          add_(
            e,
            'bad',
            `Нарост стороны ${sdN}${where}: каркас без крепления к основе из ${z.studName || G.studName} держит высоту до ${fmt(z.maxH)} мм (ориентир.), стена — ${fmt(e.h)} мм. Возьмите профиль большего сечения или уменьшите шаг стоек.`,
            at
          );
      }
    if (G)
      for (const b of G.brkInfo || [])
        if (b.maxGap && b.gap > b.maxGap + 0.5)
          add_(
            e,
            'warn',
            `Зазор от каркаса до основания ${Math.round(b.gap)} мм больше, чем допускает «${b.n}» (до ${b.maxGap} мм) — выберите кронштейн-директор или удлинённый кронштейн.`,
            mid(e.a, e.b)
          );
    if (G)
      for (const sd of G.sides)
        for (const l of sd.layers)
          if (l.badJoints) {
            add_(
              e,
              'info',
              `Стык листов ближе 150 мм к кромке проёма (сторона ${sd.side > 0 ? 'А' : 'Б'}, слой ${l.k + 1}) — листы у проёмов кроят Г-образно.`,
              mid(e.a, e.b)
            );
            break;
          }
    if (G)
      for (const d of G.doors)
        if (!d.ok)
          add_(
            e,
            'bad',
            `Полотно ≈${d.mass} кг тяжелее допустимого для усиления «${RFK[d.rf]}» (до ${d.lim} кг, ориентир.). ${d.rf === 'ua' ? 'Нужна самонесущая коробка или закладная до перекрытия.' : 'Выберите профиль ПУ (металл).'}`,
            d.p
          );
  }
});
checkRule('load', {
  order: 52,
  sweep: 'ents',
  types: ['load'],
  visible: true,
  each(e, { add: add_ }) {
    const c = loadCheck(e);
    if (c.u > 1)
      add_(
        e,
        'bad',
        `Нагрузка ${e.kg} кг: ${c.verdict.toLowerCase()} (${Math.round(c.u * 100)} %). Опора: ${c.support}.`,
        XT.load.pt(e)
      );
    else if (c.u > 0.8) add_(e, 'warn', `Нагрузка ${e.kg} кг на пределе (${Math.round(c.u * 100)} %).`, XT.load.pt(e));
  }
});
checkRule('reinf', {
  order: 54,
  sweep: 'ents',
  types: ['reinf'],
  visible: true,
  each(e, { add: add_ }) {
    const H = hostPt(e);
    if (H && e.kind === 'tube' && !(isCons(e) && e.fix === 'anchor')) {
      const cav = reinfCavity(H.w);
      if (cav && tubeSec(e.size).h > cav)
        add_(e, 'bad', `Труба ${e.size.replace(/x/g, '×')} глубже каркаса (${cav} мм).`, XT.reinf.segs(e)[0][0]);
    }
  }
});
checkRule('gbody', {
  order: 56,
  sweep: 'ents',
  types: ['gbody'],
  visible: true,
  each(e, { add: add_ }) {
    if (e.mount === 'floor') return;
    if (!S.ents.some(l => l.type === 'load' && l.src === e.id))
      add_(
        e,
        'info',
        `Подвесное тело ≈${Math.round(gbodyCalc(e).mass)} кг: проверьте крепление (кнопка в свойствах создаст нагрузку).`,
        polyCentroid(e.pts)
      );
  }
});

checkRule('struct-clash', { order: 76, run: ({ add }) => structClashIssues(add) });
checkRule('ceil-hangers', {
  order: 78,
  run({ add: add_ }) {
    for (const e of S.ents) {
      const t = e.type === 'ceil' && visible(e) ? ceilHangNote(e) : '';
      if (t) add_(e, 'warn', t);
    }
  }
});
checkRule('hatches', { order: 80, run: ({ add }) => hatchIssues(add) });
checkRule('slab-passages', { order: 82, run: ({ add }) => slabPassIssues(add) });

/* the walk over all elements (sweep 'misc'): the checklists of the opening, glass and the other types, see checks-electrical.js etc. */
checkRule('opening', {
  order: 91,
  sweep: 'misc',
  types: ['opening'],
  each(e, { add: add_, listPt }) {
    for (const [l, m] of openingChecks(e)) if (l !== 'info') add_(e, l, m, listPt(e));
  }
});
checkRule('glass', {
  order: 93,
  sweep: 'misc',
  types: ['glass'],
  each(e, { add: add_, listPt }) {
    for (const [l, m] of glassChecks(e)) if (l !== 'info') add_(e, l, m, listPt(e));
  }
});

checkRule('stairs', {
  order: 98,
  run({ add: add_ }) {
    for (const e of S.ents)
      if (e.type === 'stair') for (const [l, m] of stairChecks(e)) if (l !== 'info') add_(e, l, m, e.p);
  }
});
