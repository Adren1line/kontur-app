/**
 * commands/element-commands.js
 *
 * Commands that create BIM elements: ceilings, columns, beams, GKL bodies, reinforcement, loads, pipes,
 * fixtures, trims, notes, sections, nodes; 3D picking helpers for them.
 */
import { S, ensureLayer, newAnnoRot, pickable, view, visible } from '../../core/document.js';
import { C, D2R, ctx } from '../../core/env.js';
import {
  P,
  add,
  clamp,
  dist,
  dot,
  fmt,
  inPoly,
  len,
  mul,
  nrm,
  polyArea,
  polyCentroid,
  segPt,
  sub
} from '../../core/geom.js';
import { addEnt, changed } from '../../core/history.js';
import { MB } from '../../core/mesh.js';
import { selSet } from '../../core/model-api.js';
import { query, queryAny } from '../../core/query.js';
import { XT } from '../../core/xt.js';
import { openSolidEditor } from '../../ui/solid-editor.js';
import {
  BRICK_COL,
  CEILK,
  DYNK,
  GLULAM_BEAM,
  GLULAM_COL,
  PANEL_M,
  SMAT,
  STEEL,
  arcLocal,
  cavityOf,
  ceilSlabTop,
  clashOfNew,
  getProf,
  isKnauf,
  loadCheck,
  lvCur,
  newSolid,
  roomPolyAt,
  sizesOf,
  slabHoleAt,
  steelSection,
  structBox,
  wallInfo
} from '../building/index.js';
import { TRIMK, trimChain, trimWallAdd } from '../finishes/index.js';
import {
  FIXK,
  PD,
  PLIB,
  PMAT,
  PSYS,
  bundleSnap,
  decompose,
  pipeZ,
  plib,
  portAt,
  portsOf,
  sAng,
  sewSlopeMin,
  snapTurn
} from '../plumbing/index.js';
import { log, metaOf } from '../uikit/index.js';
import { cur, dirty, drawEnt, ghostSeg, pathPoly, pickAt, selChanged, w2s } from '../view2d/index.js';
import { V3, clearMarks3, hit3, meshGroup, req3 } from '../view3d/index.js';
import { kw, placeOnWall } from './commands.js';
import { defineTools } from './tools.js';

/* ---------- commands for the new elements ---------- */
function polyCmd(name, label, mk, opts = {}) {
  const pts = [];
  let picking = false,
    room = false;
  return {
    name,
    bar: () =>
      pts.length
        ? null
        : [
            { n: 'Контур', on: !room && !picking, a: () => ((room = false), (picking = false)), t: 'По точкам' },
            { n: 'Комната', on: room, a: () => ((room = true), (picking = false)), t: 'Щелчок внутри помещения' },
            { n: 'Полилиния', on: picking, a: () => ((picking = true), (room = false)), t: 'Замкнутая полилиния' }
          ],
    base: () => pts[pts.length - 1],
    prompt: () =>
      picking
        ? 'Выберите замкнутую полилинию:'
        : room
          ? `Щелчок внутри помещения — ${label} по его контуру:`
          : (opts.prompt ? opts.prompt(pts) : '') ||
            (!pts.length
              ? `Первая точка контура (${label}) или [Объект${opts.kw ? '/' + opts.kw : ''}]:`
              : pts.length < 3
                ? 'Следующая точка:'
                : 'Следующая точка или Enter — замкнуть:'),
    onPoint(p) {
      if (room) {
        const poly = roomPolyAt(p);
        if (poly && poly.length > 2) {
          mk(poly.map(q => P(q.x, q.y)));
          return 'end';
        }
        log('Здесь нет замкнутого помещения', true);
        return;
      }
      if (picking) {
        const e = pickAt(p, x => x.type === 'pline' && x.closed);
        if (e) {
          mk(e.pts.slice());
          return 'end';
        }
        log('Нужна замкнутая полилиния', true);
        return;
      }
      pts.push(p);
    },
    onInput(s) {
      if (!pts.length && kw(s, 'о', 'объект', 'o')) {
        picking = true;
        return true;
      }
      if (!pts.length && kw(s, 'к', 'комната', 'помещение', 'room')) {
        room = true;
        return true;
      }
      if (opts.onInput) return opts.onInput(s);
      return false;
    },
    hasValue: opts.hasValue,
    onValue: opts.onValue,
    onEnter() {
      if (pts.length >= 3) {
        mk(pts.slice());
        return 'end';
      }
      return 'end';
    },
    preview(cur) {
      if (pts.length && !picking) drawEnt({ type: 'pline', pts: pts.concat([cur]), closed: pts.length >= 2 }, 'ghost');
    }
  };
}
function mkCeil() {
  let kind = mkCeil.k || 'gkl';
  const mk = pp => {
    // a ceiling «по плите» needs the slab itself: when there is none over the room (top level), it is added
    if (kind === 'slab') {
      const t = ceilSlabTop(pp);
      const lv = lvCur();
      if (!t.dup && !queryAny('slab', x => x.role === 'ceil' && inPoly(polyCentroid(pp), x.pts))) {
        addEnt({
          type: 'slab',
          pts: pp.map(p => P(p.x, p.y)),
          th: lv.slab || 200,
          z: t.z,
          role: 'ceil',
          name: 'Плита потолка',
          layer: ensureLayer('Перекрытия')
        });
        log('Над потолком не было плиты — добавлена плита перекрытия (её контур доведён до наружных граней стен)');
      }
    }
    const c = addCeil(pp);
    // painted ceiling: on the bottom of the slab (it was left at the room height, under the slab)
    if (kind === 'slab') c.z = Math.round(ceilSlabTop(pp).bot);
    return c;
  };
  const addCeil = pp =>
    addEnt({
      type: 'ceil',
      kind,
      pts: pp,
      z: kind === 'gkl' ? S.ceil - 100 : kind === 'stretch' ? S.ceil - 50 : S.ceil,
      gap: kind === 'gkl' ? 100 : 50,
      sys: 'П112',
      layers: 1,
      sheet: 'ГКЛ',
      stepB: 1000,
      stepC: 500,
      stepH: 900,
      str: { mat: 'pvc', fin: 'mat', prof: 'shadow', col: '#f4f4f2' },
      fin: { col: '#f1f0ea' },
      layer: ensureLayer('Потолки')
    });
  const c = polyCmd('ceil', 'потолок', mk, {
    kw: 'Гкл/Натяжной/Плита',
    prompt: p => (!p.length ? `Контур потолка · ${CEILK[kind]} · точка или [Комната/Объект/Гкл/Натяжной/Плита]:` : ''),
    onInput(s) {
      if (kw(s, 'г', 'гкл', 'gkl')) {
        kind = mkCeil.k = 'gkl';
        return true;
      }
      if (kw(s, 'н', 'натяжной', 's')) {
        kind = mkCeil.k = 'stretch';
        return true;
      }
      if (kw(s, 'п', 'плита', 'slab')) {
        kind = mkCeil.k = 'slab';
        return true;
      }
      return false;
    }
  });
  return c;
}
function mkCol() {
  let w = mkCol.w || 400,
    d = mkCol.d || 400,
    shape = mkCol.s || 'rect',
    mat = mkCol.mat || 'rc',
    st = mkCol.st || { fam: 'ik', size: '25К1', fire: 'paint' },
    rot = 0,
    ask = null;
  const E = p => {
    const e = {
      type: 'col',
      p,
      rot,
      shape,
      w,
      d,
      h: S.ceil,
      z: 0,
      mat,
      rebar: { n: shape === 'round' ? 6 : w >= 400 || d >= 400 ? 8 : 4, d: 16, cover: 25 }
    };
    if (mat === 'steel') {
      e.st = { ...st };
      XT.col.onSet(e, '', null);
    }
    if (mat === 'brick' || mat === 'wood') {
      e.bs = mat === 'brick' ? BRICK_COL[0] : GLULAM_COL[2];
      XT.col.onSet(e, '', null);
    }
    return e;
  };
  const setMat = m => {
    mat = mkCol.mat = m;
    return true;
  };
  return {
    name: 'col',
    base: () => null,
    prompt: () =>
      ask === 'sz'
        ? 'Размер: 400x600 или Ø (например 400 для круглой с опцией Круг):'
        : ask === 'pr'
          ? 'Профиль: 25К1, 30Б1, 120×120×5 (квадр. труба), 200×100×6, 159×6 (круглая), 2[20П:'
          : ask === 'r'
            ? 'Угол поворота:'
            : `Центр колонны ${mat === 'steel' ? steelSection(st.fam, st.size).name : shape === 'round' ? 'Ø' + w : w + '×' + d} или [Размер/Круг/Прямоуг/Поворот/ЖБ/Сталь/Профиль/Кирпич/Брус]:`,
    hasValue: () => ask === 'r',
    onValue(v) {
      rot = v * D2R;
      ask = null;
    },
    onInput(s) {
      if (ask === 'sz') {
        const m = s.replace(/[хХ×*]/g, 'x').match(/^(\d+)(?:x(\d+))?$/);
        if (m) {
          w = +m[1];
          d = m[2] ? +m[2] : +m[1];
          mkCol.w = w;
          mkCol.d = d;
          ask = null;
        } else log('Пример: 400x600', true);
        return true;
      }
      if (ask === 'pr') {
        const f = findSteel(s);
        if (f) {
          st = mkCol.st = { ...st, ...f };
          mat = mkCol.mat = 'steel';
          ask = null;
        } else log('Профиль не найден в каталоге', true);
        return true;
      }
      if (kw(s, 'р', 'размер', 's')) {
        ask = 'sz';
        return true;
      }
      if (kw(s, 'к', 'круг', 'r')) {
        shape = mkCol.s = 'round';
        return true;
      }
      if (kw(s, 'п', 'прямоуг', 'rect')) {
        shape = mkCol.s = 'rect';
        return true;
      }
      if (kw(s, 'пов', 'поворот')) {
        ask = 'r';
        return true;
      }
      if (kw(s, 'проф', 'профиль')) {
        ask = 'pr';
        return true;
      }
      if (kw(s, 'с', 'сталь', 'steel')) return setMat('steel');
      if (kw(s, 'жб', 'бетон', 'rc')) return setMat('rc');
      if (kw(s, 'кирп', 'кирпич', 'brick')) return setMat('brick');
      if (kw(s, 'б', 'брус', 'wood')) return setMat('wood');
      return false;
    },
    onPoint(p) {
      if (ask) return;
      const e = E(p);
      const c = clashOfNew(e);
      if (c) {
        log(c + ' — колонну здесь поставить нельзя.', true);
        return;
      }
      addEnt({ ...e, layer: ensureLayer('Конструкции') });
    },
    onEnter() {
      if (ask) {
        ask = null;
        return;
      }
      return 'end';
    },
    preview(cur) {
      const e = E(cur);
      drawEnt(e, 'ghost');
      if (clashOfNew(e)) drawClash(e);
    }
  };
}
/** Steel section by its name in any family of the catalogue: { fam, size } or null. */
function findSteel(s) {
  const q = s
    .trim()
    .replace(/[xхХ*]/g, '×')
    .replace(/^[□Ø]/, '');
  const two = q.startsWith('2[');
  for (const fam of Object.keys(STEEL)) {
    if (two !== (fam === 'ch2')) continue;
    const sz = sizesOf(fam).find(k => k.toLowerCase() === q.replace('2[', '').toLowerCase());
    if (sz) return { fam, size: sz };
  }
  return null;
}
/** Red outline of an element that cannot be placed here (clash with an opening / shaft). */
function drawClash(e) {
  const B = structBox(e);
  if (!B) return;
  ctx.save();
  pathPoly(B.poly);
  ctx.fillStyle = 'rgba(229,72,77,.25)';
  ctx.fill();
  ctx.strokeStyle = '#e5484d';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}
function mkBeam() {
  let a = null,
    ask = null;
  const E = (p, q) => {
    const e = {
      type: 'beam',
      a: p,
      b: q,
      w: mkBeam.w || 250,
      h: mkBeam.h || 400,
      zt: S.ceil,
      mat: mkBeam.mat || 'rc',
      rebar: { n: 4, d: 16, cover: 25 }
    };
    if (e.mat === 'steel') {
      e.st = { ...(mkBeam.st || { fam: 'ib', size: '30Б1', fire: 'paint' }) };
      XT.beam.onSet(e, '', null);
    }
    if (e.mat === 'wood') {
      e.bs = GLULAM_BEAM[2];
      XT.beam.onSet(e, '', null);
    }
    return e;
  };
  return {
    name: 'beam',
    base: () => a,
    prompt: () =>
      ask === 'pr'
        ? 'Профиль: 30Б1, 25К1, 24П, 2[20П, 200×100×6:'
        : (!a ? 'Начало оси ригеля' : 'Конец оси ригеля') +
          ` (${mkBeam.mat === 'steel' ? 'сталь' : mkBeam.mat === 'wood' ? 'клееный брус' : 'ж/б'}) или [ЖБ/Сталь/Профиль/Брус]:`,
    onInput(s) {
      if (ask === 'pr') {
        const f = findSteel(s);
        if (f) {
          mkBeam.st = { fire: 'paint', ...(mkBeam.st || {}), ...f };
          mkBeam.mat = 'steel';
          ask = null;
        } else log('Профиль не найден в каталоге', true);
        return true;
      }
      if (kw(s, 'проф', 'профиль')) {
        ask = 'pr';
        return true;
      }
      if (kw(s, 'с', 'сталь', 'steel')) return !!(mkBeam.mat = 'steel');
      if (kw(s, 'жб', 'бетон', 'rc')) return !!(mkBeam.mat = 'rc');
      if (kw(s, 'б', 'брус', 'wood')) return !!(mkBeam.mat = 'wood');
      return false;
    },
    onPoint(p) {
      if (!a) {
        a = p;
        return;
      }
      const e = E(a, p);
      const c = clashOfNew(e);
      if (c) {
        log(c + ' — ригель здесь пройти не может: поднимите отметку или измените трассу.', true);
        return;
      }
      addEnt({ ...e, layer: ensureLayer('Конструкции') });
      return 'end';
    },
    onEnter: () => 'end',
    preview(cur) {
      if (!a) return;
      const e = E(a, cur);
      drawEnt(e, 'ghost');
      if (clashOfNew(e)) drawClash(e);
    }
  };
}
function mkGbody() {
  let z0 = mkGbody.z0 ?? 900,
    z1 = mkGbody.z1 ?? S.ceil,
    ask = null;
  const mk = pp => {
    const ccw = polyArea(pp) > 0 ? pp : pp.slice().reverse();
    const e = addEnt(newSolid(ccw, z0, z1, mkGbody.mat || 'gklf', 'Тело'));
    log(
      `Тело №${e.id}: ${SMAT[e.mat].n}, низ +${z0}, верх +${z1}. Двойной щелчок или «Открыть редактор тела» — выдавливание, вырезы, отделка.`
    );
    openSolidEditor(e);
  };
  const c = polyCmd('gbody', 'тело', mk, {
    prompt: p =>
      ask === 'z0'
        ? `Отметка низа <${z0}>:`
        : ask === 'z1'
          ? `Отметка верха <${z1}>:`
          : !p.length
            ? `Контур тела в плане (низ +${z0}, верх +${z1}) или [Объект/Низ/Верх/Материал]:`
            : '',
    hasValue: () => !!ask,
    onValue(v) {
      if (ask === 'z0') z0 = mkGbody.z0 = v;
      else z1 = mkGbody.z1 = v;
      ask = null;
    },
    onInput(s) {
      if (kw(s, 'н', 'низ')) {
        ask = 'z0';
        return true;
      }
      if (kw(s, 'в', 'верх')) {
        ask = 'z1';
        return true;
      }
      if (kw(s, 'м', 'материал')) {
        const k = Object.keys(SMAT);
        mkGbody.mat = k[(k.indexOf(mkGbody.mat || 'gklf') + 1) % k.length];
        log('Материал тела: ' + SMAT[mkGbody.mat].n);
        return true;
      }
      return false;
    }
  });
  const on = c.onPoint;
  c.onPoint = p => (ask ? undefined : on(p));
  return c;
}
/** The pickable walls whose axis chord is closer to p than reach(w), the nearest first. */
function wallsNear(p, reach) {
  const out = [];
  for (const w of query('wall')) {
    if (!pickable(w)) continue;
    const d = dist(segPt(w.a, w.b, p), p);
    if (d < reach(w)) out.push([d, w]);
  }
  return out.sort((a, b) => a[0] - b[0]).map(x => x[1]);
}
export function wallAt(p) {
  return wallsNear(p, w => Math.max(w.th / 2 + 20 / view.k, 24 / view.k))[0] || null;
}
function mkReinf() {
  let kind = mkReinf.k || 'tube',
    w = null,
    t0 = null,
    side = 1,
    cons = false;
  const tOf = p => dot(sub(p, w.a), wallInfo(w).u),
    outOf = p => dot(sub(p, w.a), wallInfo(w).n) * side - w.th / 2;
  return {
    name: 'reinf',
    noSnap: false,
    base: () => null,
    prompt: () =>
      !w
        ? `Первая точка на стене · ${kind === 'tube' ? (cons ? 'консоль' : 'труба') : PANEL_M[kind].n} или [Труба/Консоль/ОСП/Фанера]:`
        : cons || kind === 'tube'
          ? 'Вторая точка: вдоль стены — ригель, та же точка — стойка, наружу от стены — консоль (вылет):'
          : 'Вторая точка вдоль стены (можно за её пределы):',
    onInput(s) {
      if (kw(s, 'т', 'труба', 't')) {
        kind = mkReinf.k = 'tube';
        cons = false;
        return true;
      }
      if (kw(s, 'к', 'консоль', 'c')) {
        kind = mkReinf.k = 'tube';
        cons = true;
        return true;
      }
      if (kw(s, 'о', 'осп', 'osb')) {
        kind = mkReinf.k = 'osb';
        return true;
      }
      if (kw(s, 'ф', 'фанера', 'ply')) {
        kind = mkReinf.k = 'ply';
        return true;
      }
      return false;
    },
    onPoint(p) {
      if (!w) {
        w = wallAt(p);
        if (!w) {
          log('Укажите точку на стене', true);
          return;
        }
        t0 = tOf(p);
        side = dot(sub(p, w.a), wallInfo(w).n) >= 0 ? 1 : -1;
        return;
      }
      const t1 = tOf(p),
        out = outOf(p);
      const base = { type: 'reinf', host: w.id, kind, layer: ensureLayer('Усиления'), side };
      if (kind === 'tube' && (cons || (out > 100 && Math.abs(t1 - t0) < 300))) {
        const e = addEnt({
          ...base,
          size: cavityOf(w) && cavityOf(w) < 60 ? '50x50x2' : '60x40x3',
          orient: 'c',
          t: t0,
          z: 750,
          out: Math.max(100, Math.round(cons && out < 100 ? 600 : out)),
          fix: isKnauf(w) ? 'post' : 'anchor',
          z0: 0,
          z1: w.h,
          top: { on: false, w: 1200, d: Math.max(300, Math.round(out)), th: 40, mat: 'wood', dx: 0 }
        });
        log(`Консоль: вылет ${fmt(e.out)} мм, верх +${e.z}. Столешница и нагрузка — в свойствах.`);
        return 'end';
      }
      if (kind === 'tube') {
        if (Math.abs(t1 - t0) < 60)
          addEnt({ ...base, size: '60x40x2', orient: 'v', t: t0, z0: 0, z1: w.h, fix: 'slab' });
        else
          addEnt({
            ...base,
            size: '40x20x2',
            orient: 'h',
            t0: Math.min(t0, t1),
            t1: Math.max(t0, t1),
            z: 1200,
            fix: 'studs'
          });
      } else addEnt({ ...base, th: 18, t0: Math.min(t0, t1), t1: Math.max(t0, t1), z0: 600, z1: 1800 });
      return 'end';
    },
    onEnter: () => 'end',
    preview(cur) {
      if (!w) return;
      const wi = wallInfo(w);
      const a = add(add(w.a, mul(wi.u, t0)), mul(wi.n, (side * w.th) / 2));
      const out = outOf(cur);
      if (kind === 'tube' && (cons || (out > 100 && Math.abs(tOf(cur) - t0) < 300)))
        ghostSeg(a, add(a, mul(wi.n, side * Math.max(100, out))));
      else ghostSeg(add(w.a, mul(wi.u, t0)), add(w.a, mul(wi.u, tOf(cur))));
    }
  };
}
function mkLoad() {
  let w = null,
    t = 0,
    side = 1,
    ask = null,
    kind = 'static',
    ecc = mkLoad.ecc ?? 100;
  return {
    name: 'load',
    base: () => null,
    prompt: () =>
      ask === 'e'
        ? `Вынос от стены, мм <${ecc}>:`
        : !w
          ? `Точка приложения на лицевой стороне стены или [Динамическая/Ударная/Статическая/Вынос]:`
          : `Масса, кг (${DYNK[kind].n.split(' ')[0].toLowerCase()}):`,
    hasValue: () => !!w || ask === 'e',
    onValue(v) {
      if (ask === 'e') {
        ecc = mkLoad.ecc = v;
        ask = null;
        return;
      }
      if (v > 0) {
        const e = addEnt({
          type: 'load',
          host: w.id,
          t,
          z: mkLoad.z || 1200,
          side,
          kg: v,
          k: kind,
          dir: 'down',
          angle: 0,
          ecc,
          n: 4,
          s: 200,
          layer: ensureLayer('Усиления')
        });
        const c = loadCheck(e);
        log(
          `Вердикт: ${c.verdict} (${Math.round(c.u * 100)} %), опора — ${c.support}. Высота точки и детали — в свойствах.`,
          c.u > 1
        );
        selSet([e.id]);
        selChanged();
        return 'end';
      }
    },
    onInput(s) {
      if (kw(s, 'д', 'динамическая', 'dyn')) {
        kind = 'dyn';
        return true;
      }
      if (kw(s, 'у', 'ударная')) {
        kind = 'impact';
        return true;
      }
      if (kw(s, 'с', 'статическая')) {
        kind = 'static';
        return true;
      }
      if (kw(s, 'в', 'вынос')) {
        ask = 'e';
        return true;
      }
      return false;
    },
    onPoint(p) {
      if (w || ask) return;
      w = wallAt(p);
      if (!w) {
        log('Укажите точку на стене', true);
        return;
      }
      const wi = wallInfo(w);
      t = dot(sub(p, w.a), wi.u);
      side = dot(sub(p, w.a), wi.n) >= 0 ? 1 : -1;
    },
    onEnter() {
      if (ask) {
        ask = null;
        return;
      }
      return 'end';
    }
  };
}
export function pipeLen3(e) {
  const zs = pipeZ(e);
  let L = 0;
  for (let i = 1; i < e.pts.length; i++) L += Math.hypot(dist(e.pts[i - 1], e.pts[i]), zs[i] - zs[i - 1]);
  return L;
}
export function zoom3(ev) {
  const cam = V3.cam,
    t = V3.ctl.target;
  const { rc } = ray3(ev);
  const f = new THREE.Vector3();
  cam.getWorldDirection(f);
  const dir = rc.ray.direction.clone();
  let P = null;
  try {
    const h = hit3(ev);
    if (h) P = h.point.clone();
  } catch (err) {}
  if (!P) {
    P = new THREE.Vector3();
    if (!rc.ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(f, t), P)) P = t.clone();
  }
  const dy = ev.deltaY * (ev.deltaMode === 1 ? 33 : ev.deltaMode === 2 ? 400 : 1);
  const k = Math.exp(-dy * 0.0015);
  const d = cam.position.distanceTo(P);
  let step = d * (1 - 1 / k);
  if (k > 1) step = Math.max(step, 60);
  cam.position.addScaledVector(dir, step);
  const dist = clamp(P.clone().sub(cam.position).dot(f), 150, 400000);
  t.copy(cam.position).addScaledVector(f, dist);
  V3.ctl.update();
  req3();
}
export function ray3(ev) {
  const rect = V3.r.domElement.getBoundingClientRect();
  const m = new THREE.Vector2(
    ((ev.clientX - rect.left) / rect.width) * 2 - 1,
    (-(ev.clientY - rect.top) / rect.height) * 2 + 1
  );
  const rc = new THREE.Raycaster();
  rc.setFromCamera(m, V3.cam);
  return { rc, mx: ev.clientX - rect.left, my: ev.clientY - rect.top, rect };
}
export function prev3(list, col) {
  if (!V3.inited) return;
  if (V3.pv) {
    V3.scene.remove(V3.pv);
    V3.pv.geometry.dispose();
    V3.pv = null;
  }
  if (!list || list.length < 2) {
    req3();
    return;
  }
  const g = new THREE.BufferGeometry().setFromPoints(list.map(p => new THREE.Vector3(p[0], p[1], p[2])));
  const l = new THREE.Line(
    g,
    new THREE.LineBasicMaterial({ color: new THREE.Color(col || '#e9ab45'), depthTest: false, transparent: true })
  );
  l.renderOrder = 999;
  V3.scene.add(l);
  V3.pv = l;
  req3();
}
/**
 * A port lies in the part cut off by a clipping plane of the 3D window (section «Подрезать 3D», section plane of the camera): not offered, not marked.
 * @param {{p:{x:number,y:number},z:number}} q port of a device
 * @returns {boolean}
 */
function portClipped3(q) {
  const cps = V3.r && V3.r.clippingPlanes;
  return !!(cps && cps.length) && cps.some(c => c.distanceToPoint(new THREE.Vector3(q.p.x, q.p.y, q.z)) < -0.5);
}
function portMarks3(g, col) {
  if (!V3.inited) return;
  clearMarks3();
  const mb = MB();
  for (const f of query('fix'))
    if (visible(f))
      for (const q of portsOf(f))
        if ((PSYS[q.s] || {}).g === g && !portClipped3(q)) {
          mb.box(q.p.x - 28, q.p.y - 28, q.z - 28, q.p.x + 28, q.p.y + 28, q.z + 28, col);
        }
  const grp = meshGroup(mb.meshes(), {});
  grp.traverse(m => {
    if (m.material) {
      m.material = m.material.clone();
      m.material.depthTest = false;
      m.renderOrder = 998;
    }
  });
  V3.scene.add(grp);
  V3.pm = grp;
  req3();
}
export function mkPipe(cfg) {
  if (cfg) {
    mkPipe.sys = cfg.sys;
    mkPipe.d = cfg.d;
    mkPipe.mat = cfg.mat;
    if (cfg.z != null) mkPipe.z = cfg.z;
    if (cfg.slope != null) mkPipe.sl = cfg.slope;
  }
  const pts = [];
  let sys = mkPipe.sys || 'hvs',
    d = mkPipe.d || 20,
    z = mkPipe.z ?? 300,
    // the slope typed by the user, else the least one of the diameter: 1/D (СП 30.13330.2020, 19.1)
    slope = mkPipe.sl ?? sewSlopeMin(mkPipe.d || 50),
    mat = mkPipe.mat || null,
    ask = null,
    pd = null,
    lastTurn = null,
    marks = false;
  const K = () => (PSYS[sys] || PSYS.hvs).kind;
  const M_ = () => (mat && PMAT[K()].includes(mat) ? mat : PMAT[K()][0]);
  const L_ = () => PLIB[M_()] || plib({ mat: M_(), sys });
  const cur3 = () => ({ type: 'pipe', sys, pts: pts.slice(), z, slope: K() === 'sewer' ? slope : 0 });
  const lastZ = () => {
    const zs = pipeZ(cur3());
    return zs[zs.length - 1];
  };
  const dirPrev = () => {
    for (let i = pts.length - 1; i > 0; i--) {
      const v = sub(pts[i], pts[i - 1]);
      if (len(v) > 1) return nrm(v);
    }
    return pd;
  };
  const G = () => (PSYS[sys] || PSYS.hvs).g;
  const myPort = (p, t) => portAt(p, t, G());
  const snap = p => {
    const u = dirPrev();
    if (!u || !pts.length || p.port || p.vert || myPort(p)) return p;
    const last = pts[pts.length - 1],
      v = sub(p, last),
      L = len(v);
    if (L < 1) return p;
    const sA = sAng(u, v) / D2R;
    const t = snapTurn(L_(), Math.abs(sA));
    lastTurn = t;
    const a = (sA < 0 ? -1 : 1) * t * D2R;
    const dir = P(u.x * Math.cos(a) - u.y * Math.sin(a), u.x * Math.sin(a) + u.y * Math.cos(a));
    return add(last, mul(dir, Math.max(1, dot(v, dir))));
  };
  const layer = () => ensureLayer(K() === 'sewer' ? 'Канализация' : K() === 'heat' ? 'Отопление' : 'Водоснабжение');
  const make = () =>
    addEnt({
      type: 'pipe',
      sys,
      mat: M_(),
      d,
      pts: pts.map(p => {
        const q = P(p.x, p.y);
        if (p.z != null) q.z = p.z;
        return q;
      }),
      z,
      slope: K() === 'sewer' ? slope : 0,
      ...(K() === 'sewer' ? { sser: 'polokal' } : {}), // the new sewer is of the manufacturer's models (POLO-KAL NG)
      ins: K() !== 'sewer' && sys !== 'hvs' ? 9 : 0,
      ...(K() !== 'sewer' && (/^PE-(Xc|MDXc)/.test(M_()) || !!(PLIB[M_()] || {}).auto) ? { turns: 'auto' } : {}), // PE-Xc: turns by an arc, an elbow where it does not fit (plumbing/pipe-bend.js)
      layer: layer()
    });
  const fin = () => {
    if (pts.length >= 2) {
      const e = make();
      const n = e ? bundleSnap(e) : 0;
      if (n) {
        changed();
        log(
          `Труба пристроена к соседней в ряд модульных клипс (${n} уч.): рядом — по шагу клипсы, остальная часть — как нарисована.`
        );
      }
    }
    return 'end';
  };
  const vertTo = v => {
    if (!pts.length) return;
    const l = pts[pts.length - 1];
    if (Math.min(v, lastZ()) - d / 2 < lvCur().top - 0.5 && !slabHoleAt(l, d)) {
      log(
        `Нельзя: стояк/опуск уходит в плиту (верх плиты ${fmt(lvCur().top)}). Сначала поставьте «Отверстие в плите» (ПРОХОДКА) в этой точке.`,
        true
      );
      return;
    }
    const q = P(l.x, l.y);
    q.z = v;
    pts.push(q);
  };
  /** The port with a direction under a click (the pipe system's group): a 3D pick gives only a point, so the port is found again by the plan and the height. */
  const dirPortAt = (p, q) => {
    if (K() !== 'water') return null;
    const f = q && q.dir ? q : p.port ? portAt({ x: p.x, y: p.y, z: p.z }, 30, G()) : null;
    return f && f.dir && typeof f.z === 'number' ? f : null;
  };
  /** A click on the port of a wall / cistern inlet at another height than the run: the vertical piece to the port height is drawn into the pipe (the elbow stands at its top). */
  const riseToPort = q => {
    if (!q || !pts.length || Math.abs(lastZ() - q.z) <= 2) return;
    if (dist(pts[pts.length - 1], q.p) < 2) vertTo(q.z);
  };
  const c = {
    name: 'pipe',
    base: () => (ask ? null : pts[pts.length - 1]),
    prompt: () =>
      ask === 's'
        ? `Система (${Object.entries(PSYS)
            .map(([k, v]) => v.n)
            .join(', ')}) <${PSYS[sys].n}>:`
        : ask === 'd'
          ? `Диаметр (${PD[K()].join(', ')}) <${d}>${pts.length >= 2 ? ' — участок закончится, дальше пойдёт новый диаметр с переходником' : ''}:`
          : ask === 'z'
            ? `Отметка оси в начале <${z}>:`
            : ask === 'i'
              ? `Уклон, доля (0,02) <${slope}>:`
              : ask === 'v'
                ? `Подъём/опуск: отметка оси после вертикального участка <${fmt(lastZ())}>:`
                : `${!pts.length ? `${PSYS[sys].full}: начало — точка подключения (${PSYS[sys].n}) или любая точка; в 3D — щелчок по поверхности` : `Следующая точка (сейчас ось +${fmt(lastZ())}; в 3D Shift — вертикально)`} (${PSYS[sys].n} Ø${d}, ${M_().split(' ')[0]} — ${L_().t === 'flex' ? 'гиб R≥' + L_().R + 'D' : 'отводы ' + L_().ang.join('/') + '°'}${K() === 'sewer' ? `, i=${slope}` : ''}) или [Система/Диаметр/Материал/Высота${pts.length ? '/Подъём' : ''}${K() === 'sewer' ? '/Уклон' : ''}${pts.length ? '/Отменить' : ''}]:`,
    hasValue: () => !!ask && ask !== 's',
    onValue(v) {
      if (ask === 'd' && v > 0) {
        if (pts.length >= 2 && v !== d) {
          const last = pts[pts.length - 1];
          const lz = lastZ();
          pd = dirPrev();
          make();
          pts.length = 0;
          const q = P(last.x, last.y);
          q.z = lz;
          pts.push(q);
          z = lz;
          log(`Переход Ø${d}→Ø${v}: переходник добавится автоматически`);
        }
        d = mkPipe.d = v;
        // a slope the user did not type follows the diameter: 1/D
        if (mkPipe.sl == null) slope = sewSlopeMin(d);
      }
      if (ask === 'z' && v - d / 2 < lvCur().top - 0.5 && !(pts.length && slabHoleAt(pts[pts.length - 1], d))) {
        log(
          `Нельзя: ось ${fmt(v)} — труба окажется в плите (верх плиты ${fmt(lvCur().top)}). Через плиту — только по отверстию.`,
          true
        );
        ask = null;
        return;
      }
      if (ask === 'z') {
        z = mkPipe.z = v;
        if (pts.length === 1) pts[0].z = v;
      }
      if (ask === 'i') slope = mkPipe.sl = v;
      if (ask === 'v') vertTo(v);
      ask = null;
    },
    onInput(s) {
      if (ask === 's') {
        const k = Object.keys(PSYS).find(
          k =>
            PSYS[k].n.toLowerCase() === s.trim().toLowerCase() ||
            k === s.trim().toLowerCase() ||
            PSYS[k].full.toLowerCase().startsWith(s.trim().toLowerCase())
        );
        if (k) {
          sys = mkPipe.sys = k;
          if (!PD[K()].includes(d)) d = K() === 'sewer' ? 50 : 20;
          ask = null;
          marks = false;
        } else log('Нет такой системы', true);
        return true;
      }
      if (kw(s, 'с', 'система', 's')) {
        ask = 's';
        return true;
      }
      if (kw(s, 'д', 'диаметр', 'd')) {
        ask = 'd';
        return true;
      }
      if (kw(s, 'в', 'высота', 'z')) {
        ask = 'z';
        return true;
      }
      if (kw(s, 'у', 'уклон', 'i')) {
        ask = 'i';
        return true;
      }
      if (pts.length && kw(s, 'п', 'подъём', 'подъем', 'опуск', 'up')) {
        ask = 'v';
        return true;
      }
      if (kw(s, 'м', 'материал', 'm')) {
        const L = PMAT[K()];
        mat = mkPipe.mat = L[(L.indexOf(M_()) + 1) % L.length];
        log('Материал: ' + mat + ' — ' + (PLIB[mat] || {}).n);
        return true;
      }
      if (kw(s, 'о', 'отменить', 'u') && pts.length) {
        pts.pop();
        return true;
      }
      return false;
    },
    onPoint(p) {
      if (ask) return;
      if (pts.length) {
        const zz = lastZ() - (K() === 'sewer' ? slope * dist(pts[pts.length - 1], p) : 0);
        if (zz - d / 2 < lvCur().top - 0.5 && !(slabHoleAt(pts[pts.length - 1], d) && slabHoleAt(p, d))) {
          log(
            `Нельзя: участок пойдёт в теле плиты (ось ${fmt(zz)}, верх плиты ${fmt(lvCur().top)}). Поднимите трассу или ведите через отверстие.`,
            true
          );
          return;
        }
      }
      const q = p.port ? { p, z: p.z, n: '', s: sys, d } : myPort(p);
      const other = !q && portAt(p);
      if (other)
        log(
          `Здесь подключение другой системы (${PSYS[other.s].n}) — рисую ${PSYS[sys].n}, точка взята как обычная`,
          true
        );
      if (!pts.length) {
        let st = P(p.x, p.y);
        if (q && !p.port) {
          if (q.s === 'k' && sys === 'k') {
            d = q.d;
            slope = sewSlopeMin(d) || slope;
          }
          st = P(q.p.x, q.p.y);
          z = Math.min(q.z, 300);
          log(`От прибора: ${q.n}, ${PSYS[sys].n} Ø${d}`);
        } else if (p.z != null) {
          z = p.z;
        }
        pts.push(st);
        if (p.port) z = Math.min(p.z, 300);
        // a start at the inlet of a cistern / a wall tap above the run: the pipe leaves the port by a vertical piece down to the height of the run
        const sq = dirPortAt(p, q);
        if (sq && sq.z - z > 2) {
          st.z = sq.z;
          const lo = P(st.x, st.y);
          lo.z = z;
          pts.push(lo);
        }
        return;
      }
      let np;
      if (p.vert) {
        vertTo(p.z);
        return;
      }
      if (q) {
        np = P((q.p || p).x, (q.p || p).y);
      } else np = snap(p);
      if (dist(np, pts[pts.length - 1]) > 1e-6) pts.push(np);
      if (q) {
        riseToPort(dirPortAt(p, q));
        return fin();
      }
    },
    onEnter() {
      if (ask) {
        ask = null;
        return;
      }
      return fin();
    },
    preview(cur) {
      if (pts.length && !ask) {
        const q = snap(cur);
        drawEnt({ type: 'pipe', sys, d, mat: M_(), pts: pts.concat([q]), z, slope }, 'ghost');
        if (dirPrev() && lastTurn != null && !myPort(cur)) {
          const s = w2s(q);
          ctx.save();
          ctx.fillStyle = C.snap;
          ctx.font = `11px "IBM Plex Mono", monospace`;
          ctx.fillText(
            L_().t === 'flex'
              ? `гиб ${Math.round(lastTurn)}°`
              : `поворот ${String(decompose(L_(), lastTurn).c.join('+') || 0).replace(/\./g, ',')}°`,
            s.x + 12,
            s.y + 26
          );
          ctx.restore();
        }
      }
    },
    pick3(ev) {
      if (ask) return null;
      const { rc, mx, my, rect } = ray3(ev);
      let best = null,
        bd = 16;
      for (const f of query('fix'))
        if (visible(f))
          for (const q of portsOf(f)) {
            if ((PSYS[q.s] || {}).g !== G()) continue;
            const v = new THREE.Vector3(q.p.x, q.p.y, q.z).project(V3.cam);
            if (v.z > 1) continue;
            if (portClipped3(q)) continue;
            const dd = Math.hypot(((v.x + 1) / 2) * rect.width - mx, ((1 - v.y) / 2) * rect.height - my);
            if (dd < bd) {
              bd = dd;
              best = q;
            }
          }
      if (best) {
        const r = P(best.p.x, best.p.y);
        r.z = best.z;
        r.port = true;
        return r;
      }
      const t = new THREE.Vector3();
      if (pts.length) {
        const l = pts[pts.length - 1],
          lz = lastZ();
        if (ev.shiftKey) {
          const cd = V3.cam.getWorldDirection(new THREE.Vector3());
          const nv = new THREE.Vector3(cd.x, cd.y, 0);
          if (nv.lengthSq() < 1e-6) nv.set(0, 1, 0);
          nv.normalize();
          const pl = new THREE.Plane().setFromNormalAndCoplanarPoint(nv, new THREE.Vector3(l.x, l.y, lz));
          if (rc.ray.intersectPlane(pl, t)) {
            const r = P(l.x, l.y);
            r.z = Math.round(t.z / 10) * 10;
            r.vert = true;
            return r;
          }
          return null;
        }
        if (rc.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), -lz), t)) return P(t.x, t.y);
        return null;
      }
      const hit = hit3(ev, true); // the first visible mesh (what a clipping plane or the cutaway cuts off is skipped)
      if (hit) {
        const r = P(hit.point.x, hit.point.y);
        r.z = Math.round(hit.point.z);
        return r;
      }
      if (rc.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), -z), t)) {
        const r = P(t.x, t.y);
        r.z = z;
        return r;
      }
      return null;
    },
    preview3(p) {
      if (!marks) {
        portMarks3(G(), PSYS[sys].col);
        marks = true;
      }
      if (!pts.length || !p) {
        prev3(null);
        return;
      }
      const zs = pipeZ(cur3());
      const L3 = pts.map((q, i) => [q.x, q.y, zs[i]]);
      let np;
      if (p.vert) np = [pts[pts.length - 1].x, pts[pts.length - 1].y, p.z];
      else if (p.port) np = [p.x, p.y, p.z];
      else {
        const q = snap(p);
        np = [q.x, q.y, zs[zs.length - 1] - (K() === 'sewer' ? slope * dist(pts[pts.length - 1], q) : 0)];
      }
      prev3(L3.concat([np]), PSYS[sys].col);
      cur.r = { p: P(np[0], np[1]) };
      dirty();
    },
    cleanup() {
      prev3(null);
      clearMarks3();
    }
  };
  return c;
}
export function mkFix(kind0) {
  let kind = kind0 || mkFix.k || 'wcinst',
    rot = mkFix.rot || 0,
    ask = null;
  // the options of the command: only the kinds of the family of the tool (the tools of the palette do not cross); the typed command
  // САНТЕХПРИБОР without a kind offers every word
  const fam = kind0 && XT.fix.family ? XT.fix.family(kind0) : null;
  const WORD = {
    wcinst: 'Инсталляция',
    wcfloor: 'Унитаз',
    sink: 'Раковина',
    ksink: 'Мойка',
    mixer: 'Смеситель',
    mixhid: 'СкрытыйДуш',
    shsys: 'ДушеваяСистема',
    hyg: 'Гигиенический',
    wout: 'Вывод',
    floorout: 'ИзПола',
    shower: 'Душ',
    bath: 'Ванна',
    washer: 'Стиралка',
    drycab: 'Сушкаб',
    boiler: 'Бойлер',
    wheater: 'Проточный',
    towel: 'Сушитель',
    riserW: 'СтоякВ',
    manifold: 'Коллектор',
    vtrap: 'Гидрозатвор',
    fdrain: 'Трап',
    leaksens: 'Датчик'
  };
  const opts = () => (fam || Object.keys(WORD)).filter(k => k !== kind && FIXK[k] && WORD[k]).map(k => WORD[k]);
  const mk = p => {
    // a fixture of the floor (a leak sensor, FIXK.<kind>.floor) stands where the point is, not at a wall
    const pl = FIXK[kind].floor ? { host: null } : placeOnWall(p, 'wall');
    const near = pl.host && dist(pl.p, p) < 400;
    return {
      type: 'fix',
      kind,
      p: near ? pl.p : p,
      rot: near ? pl.rot : rot,
      host: near ? pl.host : null,
      z: 0,
      cfg: Object.assign(FIXK[kind].cfg(), FIXK[kind].cfgNew ? FIXK[kind].cfgNew() : {})
    };
  };
  return {
    name: 'fix',
    base: () => null,
    prompt: () =>
      ask ? 'Угол поворота:' : `${FIXK[kind].n}: точка у стены или [${[...opts(), 'Поворот'].join('/')}]:`,
    hasValue: () => ask,
    onValue(v) {
      rot = mkFix.rot = v * D2R;
      ask = false;
    },
    onInput(s) {
      const map = {
        инсталляция: 'wcinst',
        унитаз: 'wcfloor',
        раковина: 'sink',
        мойка: 'ksink',
        смеситель: 'mixer',
        скрытыйдуш: 'mixhid',
        душеваясистема: 'shsys',
        система: 'shsys',
        гигиена: 'hyg',
        гигиенический: 'hyg',
        коллектор: 'manifold',
        гидрозатвор: 'vtrap',
        модуль: 'wout',
        вывод: 'wout',
        водорозетка: 'wout',
        выводводы: 'wout',
        сифон: 'vtrap',
        виега: 'vtrap',
        гребенка: 'manifold',
        гребёнка: 'manifold',
        узел: 'manifold',
        душ: 'shower',
        ванна: 'bath',
        трап: 'fdrain',
        датчик: 'leaksens',
        лоток: 'fdrain',
        стиралка: 'washer',
        бойлер: 'boiler',
        проточный: 'wheater',
        сушитель: 'towel',
        стояквв: 'riserW',
        стоякв: 'riserW'
      };
      map.изпола = 'floorout';
      map.сушкаб = 'drycab';
      const k = map[s.trim().toLowerCase()];
      if (k && FIXK[k] && (!fam || fam.includes(k))) {
        kind = mkFix.k = k;
        return true;
      }
      if (kw(s, 'п', 'поворот', 'r')) {
        ask = true;
        return true;
      }
      return false;
    },
    onPoint(p) {
      if (ask) return;
      addEnt({ ...mk(p), layer: ensureLayer('Сантехника') });
    },
    onEnter() {
      if (ask) {
        ask = false;
        return;
      }
      return 'end';
    },
    preview(cur) {
      drawEnt(mk(cur), 'ghost');
    }
  };
}
/**
 * The side of a free trim path where the room is: 'L' or 'R'. The section stands on the left of the path, but a path drawn
 * clockwise has the room on its right and the section would sink into the walls (and look mirrored): the walls the path runs along
 * decide — the side where the wall body is (probes 30 mm off the path) is the back, the other one is the room. 'L' when the
 * walls say nothing (a path in the open, on the axis of a wall, equal votes).
 */
function trimSideAt(pts, closed) {
  // a point is in a wall when it is in the footprint of a wall near it (a curved wall: its chord is farther than the chord of a straight one)
  const inWall = q => wallsNear(q, w => w.th / 2 + Math.abs(+w.arc || 0) + 40).some(w => inPoly(q, wallInfo(w).poly));
  const n = pts.length;
  let left = 0,
    right = 0;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = pts[i],
      b = pts[(i + 1) % n];
    if (dist(a, b) < 60) continue;
    const u = nrm(sub(b, a));
    for (const t of [0.25, 0.5, 0.75]) {
      const m = add(a, mul(sub(b, a), t));
      const inL = inWall(add(m, mul(P(-u.y, u.x), 30))),
        inR = inWall(add(m, mul(P(-u.y, u.x), -30)));
      // the wall body on the left of the path means the room is on its right
      if (inL && !inR) right++;
      else if (inR && !inL) left++;
    }
  }
  return right > left ? 'R' : 'L';
}
function mkTrim() {
  const pts = [];
  let kind = mkTrim.k || 'plinth';
  const E = (pp, side = 'L', closed = false) => {
    const K = TRIMK[kind];
    // a section chosen by article (Evroplast) replaces the standard one of the kind while the kind is of its zone (ceiling / floor)
    const prof =
      mkTrim.pr &&
      getProf(mkTrim.pr, 'trim').zone === K.zone &&
      (!getProf(mkTrim.pr, 'trim').kinds || getProf(mkTrim.pr, 'trim').kinds.includes(kind))
        ? mkTrim.pr
        : K.prof;
    return {
      type: 'trim',
      kind,
      prof,
      zone: K.zone,
      z: K.zone === 'ceil' ? S.ceil : K.zone === 'wall' ? 900 : 0,
      side,
      closed,
      pts: pp,
      color: getProf(prof, 'trim').color,
      // a hidden plinth of the library sits in a groove of the finish
      ...(getProf(prof, 'trim').lib === 'fergipps' && getProf(prof, 'trim').inset ? { rec: true } : {})
    };
  };
  // along a wall: the trim keeps its wall and follows its face — straight, curved, around the roundings, on the
  // finish; it goes on along the walls joined end to end on the same side (an arc wall at a corner, the next wall
  // round a rounded corner), so one click runs the whole face of the room; a floor trim is broken at the doors
  const fromWall = p => {
    const w0 = wallAt(p);
    if (!w0) return 0;
    const wi0 = wallInfo(w0);
    const sd0 = wi0.arc ? (arcLocal(wi0.arc, p)[1] >= 0 ? 1 : -1) : dot(sub(p, w0.a), wi0.n) >= 0 ? 1 : -1;
    let n = 0;
    for (const [w, sd] of trimChain(w0, sd0)) n += trimOnWall(w, sd);
    return n;
  };
  const trimOnWall = (w, sd) => trimWallAdd(kind, w, sd, E([], 'L')).length;
  let wallMode = false;
  return {
    name: 'trim',
    base: () => (wallMode ? null : pts[pts.length - 1]),
    prompt: () =>
      wallMode
        ? `Щёлкните у грани стены (${TRIMK[kind].n}) — Enter закончить:`
        : !pts.length
          ? `${TRIMK[kind].n}${mkTrim.pr ? ' · ' + getProf(mkTrim.pr, 'trim').name : ''}: первая точка пути (сторона помещения — по стенам, без стен слева) или [Стена/Вид/артикул Европласт, например 1.50.162]:`
          : 'Следующая точка, [Замкнуть] или Enter:',
    onInput(s) {
      const id = 'ev_' + String(s).trim().replace(/f$/i, 'F');
      const lp = getProf(id, 'trim');
      if (lp.id === id) {
        // the section by article: a ceiling cornice with that section
        if (TRIMK[kind].zone !== lp.zone) kind = mkTrim.k = lp.zone === 'floor' ? 'plinth' : 'cornice';
        mkTrim.pr = lp.id;
        log(`Сечение: ${lp.name} (${lp.h} × ${lp.d} мм)`);
        return true;
      }
      if (kw(s, 'с', 'стена', 'w')) {
        wallMode = true;
        return true;
      }
      if (kw(s, 'в', 'вид', 'k')) {
        const ks = Object.keys(TRIMK);
        mkTrim.pr = null;
        kind = mkTrim.k = ks[(ks.indexOf(kind) + 1) % ks.length];
        log('Вид: ' + TRIMK[kind].n);
        return true;
      }
      if (kw(s, 'з', 'замкнуть', 'c') && pts.length > 2) {
        addEnt({ ...E(pts.slice(), trimSideAt(pts, true), true), layer: ensureLayer('Переходные элементы') });
        return 'end';
      }
      // a section of Fergipps by its name («БП80», «Micro-L»): the kind follows the section
      const fg = String(s).trim().length > 2 ? XT.trim.findProf(s) : [];
      if (fg.length) {
        const q = fg[0];
        if (!q.kinds.includes(kind)) kind = mkTrim.k = q.kinds[0];
        mkTrim.pr = q.id;
        log(
          `Сечение: ${q.name}${
            fg.length > 1
              ? ` (подходит ещё ${fg.length - 1}: ${fg
                  .slice(1, 4)
                  .map(x => x.name)
                  .join('; ')})`
              : ''
          }`
        );
        return true;
      }
      return false;
    },
    onPoint(p) {
      if (wallMode) {
        const n = fromWall(p);
        if (!n) log('Укажите точку у стены', true);
        return;
      }
      pts.push(p);
    },
    onEnter() {
      if (!wallMode && pts.length >= 2)
        addEnt({ ...E(pts.slice(), trimSideAt(pts, false)), layer: ensureLayer('Переходные элементы') });
      return 'end';
    },
    preview(cur) {
      if (!wallMode && pts.length) drawEnt(E(pts.concat([cur])), 'ghost');
    }
  };
}
export function mkNote(target) {
  let tg = target || null,
    a = null,
    p = null;
  return {
    name: 'note',
    base: () => a,
    allowSpace: () => !!p,
    prompt: () =>
      !tg && !a
        ? 'Элемент для выноски (или точка):'
        : !p
          ? 'Место текста:'
          : 'Текст выноски (Enter — заметка элемента):',
    onPoint(q) {
      if (!a) {
        if (!tg) {
          tg = pickAt(q, x => x.type !== 'note');
        }
        a = q;
        return;
      }
      if (!p) {
        p = q;
        return;
      }
    },
    onInput(s) {
      if (p) {
        const e = addEnt({
          type: 'note',
          target: tg ? tg.id : null,
          a,
          p,
          text: s.trim(),
          ...noteRot(),
          layer: ensureLayer('Аннотации')
        });
        if (tg && !(tg.meta && tg.meta.note) && s.trim()) {
          metaOf(tg).note = s.trim();
        }
        return 'end';
      }
      return false;
    },
    onEnter() {
      if (p) {
        addEnt({
          type: 'note',
          target: tg ? tg.id : null,
          a,
          p,
          text: '',
          ...noteRot(),
          layer: ensureLayer('Аннотации')
        });
        return 'end';
      }
      return 'end';
    },
    preview(cur) {
      if (a && !p) ghostSeg(a, cur);
    }
  };
}
function mkSect() {
  let a = null,
    b = null;
  const nm = () => {
    const used = new Set(query('sect').map(e => e.name));
    return 'АБВГДЕЖИКЛМН'.split('').find(c => !used.has(c)) || 'А';
  };
  return {
    name: 'sect',
    base: () => (b ? null : a),
    prompt: () =>
      !a ? 'Первая точка линии разреза:' : !b ? 'Вторая точка:' : 'Сторона взгляда — щёлкните с нужной стороны:',
    onPoint(p) {
      if (!a) {
        a = p;
        return;
      }
      if (!b) {
        b = p;
        return;
      }
      const u = nrm(sub(b, a));
      const flip = dot(sub(p, a), P(-u.y, u.x)) < 0;
      addEnt({ type: 'sect', a, b, flip, name: nm(), layer: ensureLayer('Аннотации') });
      return 'end';
    },
    onEnter: () => 'end',
    preview(cur) {
      if (a && !b) ghostSeg(a, cur);
      if (a && b) {
        const u = nrm(sub(b, a));
        drawEnt({ type: 'sect', a, b, flip: dot(sub(cur, a), P(-u.y, u.x)) < 0, name: nm() }, 'ghost');
      }
    }
  };
}
function mkNode() {
  let c = null,
    r = null;
  const num = () => String(query('node').length + 1);
  return {
    name: 'node',
    base: () => (r ? null : c),
    prompt: () => (!c ? 'Центр области узла:' : r == null ? 'Радиус (точка или число):' : 'Место марки узла:'),
    hasValue: () => !!c && r == null,
    onValue(v) {
      if (v > 0) r = v;
    },
    onPoint(p) {
      if (!c) {
        c = p;
        return;
      }
      if (r == null) {
        r = Math.max(50, dist(c, p));
        return;
      }
      addEnt({ type: 'node', c, r, tag: p, num: num(), sheet: '', title: '', layer: ensureLayer('Аннотации') });
      return 'end';
    },
    onEnter: () => 'end',
    preview(cur) {
      if (c && r == null) drawEnt({ type: 'node', c, r: Math.max(50, dist(c, cur)), num: num() }, 'ghost');
    }
  };
}

/* ---------- tools ---------- */
defineTools({
  ceil: {
    command: { t: 'ПОТОЛОК', m: mkCeil, a: ['ceil', 'ceiling', 'пот', 'потолок'] },
    title: 'Потолок · ПОТОЛОК',
    icon: '<path d="M2 5h16"/><path d="M4 5v3M10 5v3M16 5v3"/><path d="M2 8.5h16" stroke-dasharray="2 2"/><path d="M4 15h12"/>'
  },
  col: {
    command: { t: 'КОЛОННА', m: mkCol, a: ['col', 'column', 'кол', 'колонна'] },
    title: 'Колонна · КОЛ',
    icon: '<rect x="6" y="3" width="8" height="14"/><path d="M6 7l8-4M6 12l8-5M6 17l8-5"/>'
  },
  beam: {
    command: { t: 'РИГЕЛЬ', m: mkBeam, a: ['beam', 'риг', 'ригель', 'балка'] },
    title: 'Ригель · РИГ',
    icon: '<path d="M2 8h16v4H2z"/><path d="M5 12v5M15 12v5"/>'
  },
  gbody: {
    command: { t: 'ТЕЛО', m: mkGbody, a: ['gb', 'gbody', 'гклт', 'короб', 'камин', 'тело', 'solid'] },
    title: 'Тело — сложная геометрия: короб, подиум, ниша, камин (выдавливание, вырезы, материалы) · ТЕЛО',
    icon: '<path d="M4 7l6-3 6 3v8l-6 3-6-3z"/><path d="M4 7l6 3 6-3M10 10v8"/><path d="M7 12.5h0" stroke-width="2.5"/>'
  },
  reinf: {
    command: { t: 'УСИЛЕНИЕ', m: mkReinf, a: ['reinf', 'усил', 'усиление', 'закладная'] },
    title: 'Усиление в стене · УСИЛ',
    icon: '<path d="M3 3v14M17 3v14"/><rect x="8" y="3" width="4" height="14"/><path d="M8 7h4M8 13h4"/>'
  },
  load: {
    command: { t: 'НАГРУЗКА', m: mkLoad, a: ['load', 'нагр', 'нагрузка'] },
    title: 'Нагрузка с проверкой · НАГР',
    icon: '<path d="M10 2v11"/><path d="M6 9l4 4 4-4"/><path d="M3 17h14"/><circle cx="10" cy="15.5" r="1.2"/>'
  },
  fix: {
    command: { t: 'САНТЕХПРИБОР', m: () => mkFix(), a: ['fix', 'plumb', 'сант', 'сантехника', 'прибор'] },
    title: 'Сантехприбор · САНТ',
    icon: '<path d="M3 9h14v2a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5z"/><path d="M6 9V5a2 2 0 0 1 4 0"/><path d="M7 16l-1 2M13 16l1 2"/>'
  },
  trim: {
    command: { t: 'ПРОФИЛЬ', m: mkTrim, a: ['trim', 'проф', 'плинтус'] },
    title: 'Плинтус, теневой профиль, карниз · ПРОФ',
    icon: '<path d="M3 3v12h14"/><path d="M5 3v10h12"/><path d="M5 11h3"/>'
  },
  note: {
    command: { t: 'ВЫНОСКА', m: () => mkNote(), a: ['note', 'вын', 'выноска', 'заметка'] },
    title: 'Выноска с заметкой · ВЫН',
    icon: '<rect x="8" y="3" width="10" height="7" rx="1"/><path d="M8 7L3 16"/><circle cx="3" cy="16" r="1.2"/><path d="M10 5.5h6M10 7.8h4"/>'
  },
  sect: {
    command: { t: 'РАЗРЕЗ', m: mkSect, a: ['sect', 'section', 'разрез'] },
    title: 'Разрез · РАЗРЕЗ',
    icon: '<path d="M3 10h14" stroke-dasharray="4 2 1 2"/><path d="M3 6v8M17 6v8"/><path d="M3 6h3M17 6h-3"/>'
  },
  node: {
    command: { t: 'УЗЕЛ', m: mkNode, a: ['node', 'detail', 'узел'] },
    title: 'Узел · УЗЕЛ',
    icon: '<circle cx="8" cy="9" r="5" stroke-dasharray="2 1.6"/><circle cx="15.5" cy="15" r="3"/><path d="M11.5 12l2 1.6"/>'
  }
});

/** Field {rot} of a new callout: horizontal on the turned screen; nothing when the screen is not turned. */
function noteRot() {
  const r = newAnnoRot();
  return r ? { rot: r } : {};
}
