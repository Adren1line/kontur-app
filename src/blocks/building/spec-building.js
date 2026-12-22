/**
 * blocks/building/spec-building.js
 *
 * Specification sections of the building block: the walls (types, GKL / Knauf layout, masonry, finishes, rounded corners),
 * the openings (door and window buckets, door and window hardware) and the positions of the titles that the element types
 * fill through XT[type].spec (bearing structure, ceilings, trims, GKL layout, reinforcement, entry doors).
 * One pass over the walls, doors and windows fills the base tables: they share the wall area and the «opens» bucket
 * (doors and windows interleave in the order of the elements). The table «Отделка стен» is the finishes block (blocks/finishes/spec-finishes).
 * Sections: «Конструкции», «Комплектация дверей», «Комплектация окон», «Материалы Кнауф …»,
 * «Кладка, бетон, штукатурка».
 */
import { dist, fmt } from '../../core/geom.js';
import { specSection } from '../spec/index.js';
import { BRK } from './build-catalog.js';
import { aluSpec } from './openings/curtain-walls.js';
import { SEAL_T, sealCalc } from './openings/door-drawings.js';
import { CLOSER_T, HANDLE_SER } from './openings/door-hw.js';
import { DCOL, GLASS_T, HANDLE_T, HINGE_T, LOCK_T, STOP_T, doorModel, leafSize } from './openings/doors.js';
import { MUNT_KIND, muntDefaults, muntLen } from './openings/glazing-bars.js';
import { archLenOf, areaXZ, winTopTxt } from './openings/opening-outline.js';
import { opArea } from './openings/openings.js';
import { SASH_T, SILL_M, SLOPE_T, winBars, winGlassOf, winModel } from './openings/windows.js';
import { SND_PLATE } from './sound-systems.js';
import { getProf } from './walls/profiles.js';
import { arcOf } from './walls/wall-arc.js';
import { cornerFinishQty } from './walls/wall-corners.js';
import { LEVEL_PLASTER, levelSpec } from './walls/wall-taper.js';
import { KN, MATS, SHEETS, computeType, isKnauf, isMasonryCls, typeOf } from './walls/wall-types.js';
import { gklWall, hosted, joinsAll } from './walls/walls.js';

/** Type, computed type, length (mm) and net area (m², without the openings) of a wall; shared with the finishes table. */
export function wallSpecArea(e) {
  const ty = typeOf(e),
    ct = computeType(ty),
    L = arcOf(e) ? arcOf(e).L : dist(e.a, e.b),
    ops = hosted(e.id);
  const opA = ops.reduce((a, o) => a + opArea(o) * (Math.max(0, Math.min(o.h, e.h - (o.sill || 0))) / o.h), 0);
  const A = Math.max(0, (L * e.h) / 1e6 - opA);
  return { ty, ct, L, A };
}

/**
 * The rows of a wedge wall / of a levelling build-up by the real geometry (ws3): the base — the volume of the wedge on
 * top of the thickness of the type (into the row of its material), the plaster of the levelling build-up — by its
 * volume, with the mean layer and the weight by the consumption of the manufacturer (LEVEL_PLASTER).
 * @param {object} e wall
 * @param {object[]} L layers of the computed type
 * @param {object} LV levelSpec(e)
 * @param {number} A net area of the wall, m²
 * @param {(k:string,name:string,u:string,v:number,dec?:number)=>void} row adds to a row of the table of masonry
 * @param {string} pre prefix of the key of the row of a material by volume ('v' — the constructor, '' — layers)
 */
function taperSpec(e, L, LV, A, row, pre) {
  if (Math.abs(LV.cAvg) > 0.01) {
    let core = null;
    for (const l of L) if (!l.frame && isMasonryCls(l.cls) && (!core || l.th > core.th)) core = l;
    if (core) row(pre + core.m, core.m, 'м³', (A * LV.cAvg) / 1000, 3);
  }
  for (const p of LV.plaster) {
    const avg = Math.round(p.avg * 10) / 10;
    row('lvv', `${LEVEL_PLASTER.n} — выравнивающий слой переменной толщины, объём`, 'м³', p.vol, 3);
    row(
      'lva' + avg,
      `${LEVEL_PLASTER.n} — выравнивающий слой, средняя толщина ${String(avg).replace('.', ',')} мм`,
      'м²',
      p.area,
      2
    );
    row(
      'lvk',
      `${LEVEL_PLASTER.n} — расход (${String(LEVEL_PLASTER.kg10).replace('.', ',')} кг/м² на 10 мм слоя)`,
      'кг',
      (p.area * p.avg * LEVEL_PLASTER.kg10) / 10,
      1
    );
  }
}

/** One pass over the visible walls, doors and windows: the buckets of all base tables of the building. */
function collectBuilding(ctx) {
  const { put, bucket } = ctx;
  const dkit = bucket(),
    wkit = bucket(),
    walls = bucket(),
    opens = bucket(),
    kn = bucket(),
    mas = bucket();
  for (const e of ctx.ents) {
    if (e.type === 'wall') {
      const { ty, ct, L, A } = wallSpecArea(e);
      // rounded outer corners: GKL segment strips + putty (framed) / sawn corner + mortar + mesh (solid walls)
      if (e.rnd) {
        const kn = isKnauf(e);
        const J = joinsAll().get(e.id);
        let fin = 0;
        for (const l of ct.layers) {
          if (l.cls !== 'plas') break;
          fin += l.th;
        }
        const G = kn ? gklWall(e) : null;
        const nL = G ? Math.max(...G.sides.map(sd => sd.layers.length), 1) : 1;
        const q = cornerFinishQty(e, J, kn, fin, nL);
        const row = (k, name, u, v, dec = 1) =>
          v > 0 &&
          put(walls, k, { name, u }, r => {
            r.q = Math.round((r.q + v) * 10 ** dec) / 10 ** dec;
            r.ids.push(e.id);
          });
        row('wrS', 'Радиусные углы: полосы ГКЛ 12,5 (сегменты 50–150 мм на радиус), площадь', 'м²', q.stripA, 2);
        row('wrSn', 'Радиусные углы: полосы ГКЛ, количество', 'шт', q.strips, 0);
        row('wrP', 'Радиусные углы: шпаклёвка гипсовая (выравнивание полос в радиус, затирка)', 'кг', q.putty, 1);
        row('wrT', 'Радиусные углы: лента серпянка на стыки полос', 'м', q.tape, 1);
        row('wrC', 'Радиусные углы: спил и стёсывание угла кладки (работы)', 'м', q.cuts, 1);
        row('wrM', 'Радиусные углы: раствор / клей для скругления спиленного угла', 'м³', q.mortar, 3);
        row('wrN', 'Радиусные углы: сетка штукатурная (стеклосетка) по радиусу', 'м²', q.mesh, 2);
      }
      put(walls, ty ? ty.id : '?', { name: ty ? ty.name : 'Стена', u: 'м²' }, r => {
        r.q += A;
        r.L = (r.L || 0) + L / 1000;
        r.ids.push(e.id);
      });
      if (ty && ty.kind === 'custom') customSpec(e, ty, ct, A, put, kn, mas);
      else if (ty && ty.kind === 'knauf') {
        const sd = KN[ty.sys],
          c = ct.info.cons,
          pr = ct.info.prof;
        const sides = sd.kind === 'part' ? ['sa', 'sb'] : ['sa'];
        for (const sd_ of sides) {
          const per = c ? c.sheet / (sd.kind === 'part' ? 2 : 1) : 1.0;
          put(kn, 's' + ty[sd_], { name: `КНАУФ-лист ${SHEETS[ty[sd_]].n}, 12,5 мм`, u: 'м²' }, r => {
            r.q += A * per;
            r.ids.push(e.id);
          });
        }
        if (c) {
          put(kn, 'pn' + pr, { name: `Профиль ПН ${pr}/40`, u: 'м' }, r => (r.q += c.pn * A));
          put(kn, 'ps' + pr, { name: `Профиль ПС ${pr}/50`, u: 'м' }, r => (r.q += c.ps * A));
          for (const [k, n, u] of [
            ['tn25', 'Шуруп TN 25', 'шт'],
            ['tn35', 'Шуруп TN 35', 'шт'],
            ['tn55', 'Шуруп TN 55', 'шт'],
            ['dowel', 'Дюбель-гвоздь', 'шт'],
            ['seal', 'Лента уплотнительная', 'м'],
            ['arm', 'Лента армирующая', 'м'],
            ['fug', 'Шпаклёвка для стыков', 'кг']
          ])
            if (c[k]) put(kn, k, { name: n, u }, r => (r.q += c[k] * A));
          put(kn, 'prim', { name: 'Грунтовка Тифенгрунд', u: 'л' }, r => (r.q += 0.2 * A));
        } else if (ty.sys === 'С623')
          put(kn, 'pp', { name: 'Профиль ПП 60/27 (ориентир. 2 м/м²)', u: 'м' }, r => (r.q += 2 * A));
        if (ty.ins) put(kn, 'wool', { name: 'Минеральная вата', u: 'м²' }, r => (r.q += (sd.fr === 2 ? 2 : 1) * A));
      } else
        for (const l of ct.layers) {
          const md = MATS[l.m];
          if (!md || md.cls === 'air') continue;
          if (md.cls === 'plas') put(mas, l.m + l.th, { name: `${l.m}, ${fmt(l.th)} мм`, u: 'м²' }, r => (r.q += A));
          else put(mas, l.m, { name: l.m, u: 'м³' }, r => (r.q += (A * l.th) / 1000));
        }
      if (ty && ty.kind !== 'custom' && ty.kind !== 'knauf' && levelSpec(e))
        taperSpec(
          e,
          ct.layers,
          levelSpec(e),
          A,
          (k, name, u, v) => v && put(mas, k, { name, u }, r => ((r.q += v), r.ids.push(e.id))),
          ''
        );
    } else if (e.type === 'door') {
      const M = doorModel(e);
      if (!M) continue;
      const c = M.c;
      const lsz = leafSize(e);
      const id = e.id;
      const per = (2 * M.H + M.W) / 1000;
      put(
        opens,
        'd' + c.mode + c.leaf.count + Math.round(lsz.w) + 'x' + Math.round(lsz.h),
        {
          name: `Дверь ${c.mode === 'hidden' ? 'скрытая' : c.mode === 'entry' ? 'входная металлическая' : 'распашная'}, полотно ${fmt(lsz.w)}×${fmt(lsz.h)}${c.leaf.count === 2 ? ', 2 створки' : ''}`,
          u: 'шт'
        },
        r => {
          r.q++;
          r.ids.push(id);
        }
      );
      put(
        dkit,
        'leaf' + c.leaf.glass + c.leaf.th + (c.leaf.paint ? 'p' : c.leaf.color),
        {
          name: `Полотно ${GLASS_T[c.leaf.glass].toLowerCase()}, ${c.leaf.th} мм, ${c.leaf.paint ? 'под покраску' : (DCOL.find(x => x[0] === c.leaf.color) || [0, 'свой цвет'])[1]}`,
          u: 'шт'
        },
        r => {
          r.q += M.leaves.length;
          r.ids.push(id);
        }
      );
      put(dkit, 'fr' + c.frame.prof, { name: `Коробка: ${M.fr.name}`, u: 'м' }, r => {
        r.q += per;
        r.ids.push(id);
      });
      if (M.ext)
        put(
          dkit,
          'ex' + c.ext.prof + Math.round(M.ext.width),
          { name: `Добор: ${M.ext.prof.name}, ширина ${fmt(M.ext.width)} мм`, u: 'м' },
          r => {
            r.q += per;
            r.ids.push(id);
          }
        );
      const cs = (c.casing.a ? 1 : 0) + (c.casing.b ? 1 : 0);
      if (cs) {
        const cp = getProf(c.casing.prof, 'casing');
        const cw = Math.max(...cp.pts.map(p => p[0])) - Math.min(...cp.pts.map(p => p[0]));
        put(dkit, 'cs' + c.casing.prof, { name: `Наличник: ${cp.name}`, u: 'м' }, r => {
          r.q += (cs * (2 * (M.H + cw) + M.W + 2 * cw)) / 1000;
          r.ids.push(id);
        });
      }
      put(dkit, 'h' + c.hinges.type, { name: `Петли: ${HINGE_T[c.hinges.type].toLowerCase()}`, u: 'шт' }, r => {
        r.q += c.hinges.count * M.leaves.length;
        r.ids.push(id);
      });
      if (c.handle.type !== 'none')
        put(
          dkit,
          'hd' + c.handle.type + (c.handle.series || 'round'),
          {
            name: `Ручка ${HANDLE_T[c.handle.type].toLowerCase()}${c.handle.type !== 'flush' ? ', серия «' + (HANDLE_SER[c.handle.series || 'round'] || '') + '»' : ''} (комплект)`,
            u: 'шт'
          },
          r => {
            r.q++;
            r.ids.push(id);
          }
        );
      if (c.lock.type !== 'none')
        put(dkit, 'lk' + c.lock.type, { name: LOCK_T[c.lock.type], u: 'шт' }, r => {
          r.q++;
          r.ids.push(id);
        });
      if (c.closer && c.closer.type !== 'none')
        put(dkit, 'cl' + c.closer.type, { name: CLOSER_T[c.closer.type], u: 'шт' }, r => {
          r.q++;
          r.ids.push(id);
        });
      if (c.stop.type !== 'none')
        put(dkit, 'st' + c.stop.type, { name: `Стопор ${STOP_T[c.stop.type].toLowerCase()}`, u: 'шт' }, r => {
          r.q++;
          r.ids.push(id);
        });
      const thr = (c.thr && c.thr.type) || 'none';
      if (thr === 'drop')
        for (const l of M.leaves)
          put(
            dkit,
            'thd' + Math.round(l.w - 20),
            { name: `Порог автоматический выпадающий ${Math.round(l.w - 20)} мм`, u: 'шт' },
            r => {
              r.q++;
              r.ids.push(id);
            }
          );
      if (thr === 'profile')
        put(dkit, 'thp' + Math.round(M.W), { name: `Порог-профиль алюминиевый ${Math.round(M.W)} мм`, u: 'шт' }, r => {
          r.q++;
          r.ids.push(id);
        });
      const sl = sealCalc(e, M);
      if (sl.len)
        put(dkit, 'seal' + sl.type, { name: `Уплотнитель: ${SEAL_T[sl.type].toLowerCase()} (+5 %)`, u: 'м' }, r => {
          r.q = Math.round((r.q + sl.len * 1.05) * 10) / 10;
          r.ids.push(id);
        });
    } else if (e.type === 'window') {
      if (e.cfg && e.cfg.kind === 'alu') {
        aluSpec(e, put, opens, wkit);
        continue;
      }
      const M = winModel(e);
      if (!M) continue;
      const c = M.c,
        id = e.id;
      if (M.door) {
        const F = M.door,
          D = c.door;
        put(
          opens,
          'bd' + c.sys + c.glass + Math.round(F.fx1 - F.fx0) + 'x' + Math.round(F.fz1 - F.fz0) + D.t + D.panel,
          {
            name: `Балконная дверь ${M.sy.n} ${fmt(F.fx1 - F.fx0)}×${fmt(F.fz1 - F.fz0)}, ${c.glass}, ${SASH_T[D.t === 'turn' ? 'turn' : 'tt'].toLowerCase()}${D.panel === 'half' ? ', нижняя сэндвич-панель' : ''} (в составе балконного блока)`,
            u: 'шт'
          },
          r => {
            r.q++;
            r.ids.push(id);
          }
        );
        for (const [k, n, q, u] of [
          ['bdh', 'Фурнитура балконной двери: петли дверные усиленные, ножницы, запоры (комплект)', 1, 'шт'],
          ['bdr', 'Ручка балконной двери двусторонняя (нажимная внутри + ракушка снаружи)', 1, 'шт'],
          ['bdl', 'Балконная защёлка (фиксатор закрытого положения)', D.latch ? 1 : 0, 'шт'],
          ['bdt', 'Порог балконной двери алюминиевый, низкий', (F.fx1 - F.fx0) / 1000, 'м'],
          ['bdc', 'Соединительный профиль окно — дверь (с уплотнением)', (M.z1 - M.z0) / 1000, 'м'],
          ['bdn', 'Москитная сетка дверная на петлях', D.net ? 1 : 0, 'шт']
        ])
          if (q)
            put(wkit, k, { name: n, u }, r => {
              r.q = Math.round((r.q + q) * 100) / 100;
              r.ids.push(id);
            });
      }
      const opn = c.cols.filter(k => k.t !== 'fixed').length;
      put(
        opens,
        'w' +
          c.sys +
          c.glass +
          e.w +
          'x' +
          e.h +
          JSON.stringify(c.cols.map(k => k.t)) +
          (M.arch ? e.shape + M.arch.rise + (M.arch.trZ != null) : ''),
        {
          name: `${M.door ? 'Оконная часть балконного блока' : M.arch ? 'Окно арочное' : 'Окно'} ${M.sy.n} ${fmt(M.x1 - M.x0)}×${fmt(M.z1 - M.z0)}, ${M.arch ? winTopTxt(e) + ', ' : ''}${c.glass}, ${c.cols.map(k => SASH_T[k.t].toLowerCase()).join(' + ')}${M.arch ? (M.arch.trZ != null ? ' + глухая арочная фрамуга' : '') : c.transom ? ' + фрамуга' : ''}`,
          u: 'шт'
        },
        r => {
          r.q++;
          r.ids.push(id);
        }
      );
      if (c.sill.on)
        put(
          wkit,
          's' + c.sill.mat + Math.round(c.sill.over - M.dIn),
          { name: `Подоконник ${SILL_M[c.sill.mat][0].toLowerCase()}, глубина ${fmt(c.sill.over - M.dIn)} мм`, u: 'м' },
          r => {
            r.q += (M.door ? M.wx1 - M.wx0 + c.sill.side : e.w + 2 * c.sill.side) / 1000;
            r.ids.push(id);
          }
        );
      if (c.drip.on)
        put(
          wkit,
          'd' + Math.round(-M.dOut + c.drip.over),
          { name: `Отлив, ширина ${fmt(M.dOut + M.T + c.drip.over)} мм`, u: 'м' },
          r => {
            r.q += ((M.door ? M.wx1 - M.wx0 : e.w) + 40) / 1000;
            r.ids.push(id);
          }
        );
      winShapeSpec(M, (k, name, q, u) => {
        if (q > 0)
          put(wkit, k, { name, u }, r => {
            r.q = Math.round((r.q + q) * 100) / 100;
            r.ids.push(id);
          });
      });
      const nets = c.cols.filter(k => k.t !== 'fixed' && k.net).length;
      if (nets)
        put(wkit, 'net', { name: 'Москитная сетка', u: 'шт' }, r => {
          r.q += nets;
          r.ids.push(id);
        });
      if (c.slopes !== 'none')
        put(wkit, 'sl' + c.slopes, { name: `Откосы: ${SLOPE_T[c.slopes].toLowerCase()}`, u: 'м²' }, r => {
          r.q += ((M.arch ? 2 * M.arch.straight + M.arch.len : 2 * e.h + e.w) * -M.dIn) / 1e6;
          r.ids.push(id);
        });
      if (opn)
        put(wkit, 'hw', { name: 'Комплект фурнитуры на створку (петли, запоры, ручка)', u: 'шт' }, r => {
          r.q += opn;
          r.ids.push(id);
        });
    }
  }
  return { dkit, wkit, walls, opens, kn, mas };
}

/**
 * The rows of a window that a straight one without glazing bars does not have: the bent profile and bead, the units made by a template and the glazing
 * area of an arched window, the glazing bars.
 * @param {object} M winModel
 * @param {(k:string,name:string,q:number,u:string)=>void} row adds to a row of the window kit
 */
function winShapeSpec(M, row) {
  const A = M.arch,
    c = M.c,
    m = c.munt && c.munt.on ? { ...muntDefaults(), ...c.munt } : null;
  if (m)
    row(
      'munt' + m.kind + m.w,
      `Раскладка ${m.w} мм, ${MUNT_KIND[m.kind].toLowerCase()}`,
      M.secs.reduce((a, s) => a + muntLen(winBars(M, s)), 0),
      'м'
    );
  if (!A) return;
  row(
    'bow' + c.sys + A.rTxt,
    `Профиль рамы ${M.sy.n} гнутый по арке ${A.rTxt}, по наружной кромке`,
    archLenOf(A.out, A.zs) / 1000,
    'м'
  );
  let bead = 0,
    area = 0;
  for (const s of M.secs) {
    const g = winGlassOf(s);
    area += (g.poly ? areaXZ(g.poly) : (g.x1 - g.x0) * (g.z1 - g.z0)) / 1e6;
    if (!g.poly) continue;
    bead += archLenOf(g.poly, A.zs) / 1000;
    if (g.sash)
      row(
        'bsash' + c.sys + A.rTxt,
        `Створка ${M.sy.n} по контуру арки ${A.rTxt}: гнутый профиль`,
        archLenOf(g.sash.poly, A.zs) / 1000,
        'м'
      );
    row(
      'gshape' + c.glass + Math.round(g.x1 - g.x0) + 'x' + Math.round(g.z1 - g.z0),
      `Стеклопакет ${c.glass} по шаблону (под арку), в свету ${Math.round(g.x1 - g.x0)}×${Math.round(g.z1 - g.z0)} мм`,
      1,
      'шт'
    );
  }
  row('bead' + A.rTxt, `Штапик гнутый по арке ${A.rTxt}`, bead, 'м');
  row('garea' + c.glass, `Остекление арочных окон ${c.glass}, площадь стекла в свету`, area, 'м²');
}

specSection('constructions', {
  order: 10,
  title: 'Конструкции',
  collect(ctx) {
    const B = ctx.memo('building', () => collectBuilding(ctx));
    return [...ctx.rows(B.walls).map(r => ({ ...r, name: `${r.name} · ${ctx.q2(r.L)} м` })), ...ctx.rows(B.opens)];
  }
});
specSection('door-kit', {
  order: 20,
  title: 'Комплектация дверей',
  collect: ctx => ctx.rows(ctx.memo('building', () => collectBuilding(ctx)).dkit)
});
specSection('window-kit', {
  order: 30,
  title: 'Комплектация окон',
  collect: ctx => ctx.rows(ctx.memo('building', () => collectBuilding(ctx)).wkit)
});
specSection('knauf', {
  order: 50,
  title: 'Материалы Кнауф (по расходу на 1 м² из техлиста С11)',
  collect: ctx => ctx.rows(ctx.memo('building', () => collectBuilding(ctx)).kn)
});
specSection('masonry', {
  order: 60,
  title: 'Кладка, бетон, штукатурка',
  collect: ctx => ctx.rows(ctx.memo('building', () => collectBuilding(ctx)).mas)
});

// positions of the tables that the element types fill through XT[type].spec (the rows come from the types themselves)
specSection('bearing', { order: 110, title: 'Несущие конструкции' });
specSection('ceilings', { order: 120, title: 'Потолки' });
specSection('trims', { order: 130, title: 'Переходные элементы' });
specSection('gkl-layout', { order: 140, title: 'ГКЛ: раскрой и каркас (шт)' });
specSection('reinforcement', { order: 150, title: 'Усиления' });
specSection('entry-doors', { order: 160, title: 'Входные двери' });

/**
 * Materials of a custom wall type per its area A (m²): boards (+5 %), screws by layer (outer 29 / inner 13 per m²),
 * frame studs and tracks by step, brackets of furring frames, insulation, sealing tape, dowels; masonry by volume,
 * plaster / glue by area.
 */
function customSpec(e, ty, ct, A, put, kn, mas) {
  const L = ct.layers;
  const snd = ct.info.snd;
  /** plates of an insulation with a plate size: pieces by the area (+0 %, the document gives no waste) */
  const plates = (ins, th) =>
    row(
      kn,
      'cpl' + ins.n + th,
      `${ins.n} ${th} мм, плита ${ins.pl.w}×${ins.pl.l} мм`,
      'шт',
      A / ((ins.pl.w * ins.pl.l) / 1e6),
      0
    );
  const row = (grp, k, name, u, v, dec = 2) =>
    v > 0 &&
    put(grp, k, { name, u }, r => {
      r.q = Math.round((r.q + v) * 10 ** dec) / 10 ** dec;
      r.ids.push(e.id);
    });
  // boards: runs of boards next to a frame; the outermost board of a run gets 29 screws/m², the inner ones 13;
  // screw length = boards from this one to the frame + 10 mm
  // a wedge wall / a levelling build-up (ws3, wall-taper.js): the boards and the frame of a levelled side by the part of
  // the wall where the frame stands, the rest of it is plaster
  const LV = levelSpec(e);
  const iM0 = L.findIndex(l => !l.frame && isMasonryCls(l.cls)),
    iM1 = L.length - 1 - [...L].reverse().findIndex(l => !l.frame && isMasonryCls(l.cls));
  const sideOf = i => (iM0 < 0 ? 0 : i < iM0 ? 1 : i > iM1 ? -1 : 0);
  const A0 = A;
  L.forEach((l, i) => {
    if (l.cls !== 'gkl') return;
    const A = LV ? A0 * LV.frac(sideOf(i)) : A0;
    row(kn, 'cb' + l.sheet, `${l.m} (+5 %)`, 'м²', A * 1.05);
    let a = i,
      b = i;
    while (a > 0 && L[a - 1].cls === 'gkl') a--;
    while (b < L.length - 1 && L[b + 1].cls === 'gkl') b++;
    const frameRight = b < L.length - 1 && L[b + 1].frame,
      frameLeft = a > 0 && L[a - 1].frame;
    if (!frameRight && !frameLeft) return; // glued / screwed to the base: no frame screws
    const toFrame = frameRight ? L.slice(i, b + 1) : L.slice(a, i + 1);
    const outer = frameRight ? i === a : i === b;
    const tot = toFrame.reduce((s_, x) => s_ + x.th, 0) + 10;
    const len = tot <= 25 ? 25 : tot <= 35 ? 35 : tot <= 45 ? 45 : 55;
    row(kn, 'csc' + len, `Шуруп TN ${len} (саморез по металлу / дереву)`, 'шт', A * (outer ? 29 : 13), 0);
  });
  for (const l of L) {
    const sd = sideOf(L.indexOf(l));
    const A = LV ? A0 * LV.frac(sd) : A0;
    if (l.frame) {
      const p = l.prof,
        stud = l.step || 600;
      // a build-up that works as a partition (ws4: the gap to the base is larger than BUILDUP_FREE_GAP) and whose type
      // asks for the ceiling profile: that part of the side is of the stud profile picked by gklWall (`free`, `sw`)
      const sw = sd ? ((gklWall(e) || {}).free || []).find(z => z.side === sd && z.sw) : null;
      const Af = !sw ? 0 : LV && LV.lev(sd) ? A0 * LV.fracFree(sd) : A;
      row(kn, 'cfs' + p.n, `${p.n.split(' + ')[0]} — стойки (шаг ${stud})`, 'м', ((A - Af) * 1000) / stud);
      row(kn, 'cft' + p.track, `${p.track} — направляющие / обвязка`, 'м', (A - Af) * 0.7);
      if (sw) {
        row(kn, 'cfs' + sw.sw.p.n, `${sw.studName} — стойки (шаг ${stud})`, 'м', (Af * 1000) / stud);
        row(kn, 'cft' + sw.trackName, `${sw.trackName} — направляющие / обвязка`, 'м', Af * 0.7);
      }
      if (LV && sd && LV.lev(sd)) {
        // the brackets of a levelled side: by the kinds really picked at the fixing points (gklWall brkInfo)
        for (const b of (gklWall(e) || { brkInfo: [] }).brkInfo) {
          if (!b.lev || b.side !== -sd) continue;
          const K = BRK[b.kind];
          row(kn, 'cfb' + b.kind, K.n, 'шт', b.count, 0);
          row(kn, 'cfba', 'Анкер-клин / дюбель 6×40 для кронштейнов', 'шт', b.count * K.dowel, 0);
          row(kn, 'cfbs', 'Шуруп LN 9 (кронштейн — профиль)', 'шт', b.count * K.screw, 0);
        }
      } else if (l.brk && l.brk !== 'none') {
        const K = BRK[l.brk],
          n = (A * 1e6) / (stud * l.bn * l.bz);
        row(kn, 'cfb' + l.brk, K.n, 'шт', n, 0);
        row(kn, 'cfba', 'Анкер-клин / дюбель 6×40 для кронштейнов', 'шт', n * K.dowel, 0);
        row(kn, 'cfbs', 'Шуруп LN 9 (кронштейн — профиль)', 'шт', n * K.screw, 0);
      }
      if (p.kind === 'furring' || p.kind === 'stud') row(kn, 'cdw', 'Дюбель-гвоздь 6×40', 'шт', A * 1.6, 0);
      // a soundproofing system: the sealing tape runs along the perimeter and the studs touching the base (see below)
      if (!snd) row(kn, 'csl', 'Лента уплотнительная', 'м', A * 1.2);
      if (l.ins) row(kn, 'cin' + l.ins.n + l.insTh, `${l.ins.n}, ${l.insTh} мм`, 'м²', A);
      if (l.ins && l.ins.pl) plates(l.ins, l.insTh);
    } else if (l.insu) {
      row(kn, 'cin' + l.m + l.th, `${l.m}, ${l.th} мм`, 'м²', A);
      if (l.insu.pl) plates(l.insu, l.th);
    }
  }
  if (snd) {
    // lengths from the geometry of the wall: perimeter of the face and the studs of the frame (step of the frame)
    const Lw = Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y),
      per = (2 * (Lw + e.h)) / 1000,
      fr = L.find(x => x.frame);
    const studs = fr ? (Math.floor(Lw / (fr.step || 600)) * e.h) / 1000 : 0;
    row(kn, 'csndt', 'Лента уплотнительная (виброразвязка) — по периметру и стойкам у основания', 'м', per + studs);
    row(kn, 'csnds', 'Герметик ТЕХНОНИКОЛЬ универсальный нейтральный силиконовый белый — шов по периметру', 'м', per);
    if (snd.glue)
      row(
        kn,
        'csndg',
        'Клей-пена ТЕХНОНИКОЛЬ 500 PROFESSIONAL — полосы по периметру и по центру плиты (расчёт по геометрии)',
        'м',
        ((A / ((SND_PLATE.w * SND_PLATE.l) / 1e6)) * 2 * (SND_PLATE.w + SND_PLATE.l)) / 1000 +
          ((A / ((SND_PLATE.w * SND_PLATE.l) / 1e6)) * SND_PLATE.w) / 1000
      );
  }
  if (L.some(l => l.cls === 'gkl')) {
    row(kn, 'carm', 'Лента армирующая (стыки)', 'м', A * 1.5);
    row(kn, 'cfug', 'Шпаклёвка для стыков', 'кг', A * 0.6 * L.filter(l => l.cls === 'gkl').length);
  }
  for (const l of L) {
    if (l.cls === 'gkl' || l.frame || l.insu || l.cls === 'air') continue;
    const md = MATS[l.m];
    if (md && (md.cls === 'plas' || /клей/i.test(l.m))) row(mas, l.m + l.th, `${l.m}, ${fmt(l.th)} мм`, 'м²', A);
    else row(mas, 'v' + l.m, l.m, 'м³', (A * l.th) / 1000, 3);
  }
  if (LV) taperSpec(e, L, LV, A, (k, name, u, v, dec) => row(mas, k, name, u, v, dec), 'v');
  // a composite wall «основа + нарост» (ws2): the base by its area too; the reveals that close the build-up at the
  // openings and at the free ends — their boards join the boards of the side, the second contour of profiles is named
  if (ct.info.comp) {
    for (const l of L)
      if (!l.frame && isMasonryCls(l.cls))
        row(mas, 'a' + l.m + l.th, `${l.m}, ${fmt(l.th)} мм — основа под нарост на каркасе`, 'м²', A);
    const G = gklWall(e);
    if (G && G.rev) {
      const by = new Map();
      for (const b of G.rev.boards) by.set(b.sheet, (by.get(b.sheet) || 0) + (b.w * b.h) / 1e6);
      for (const [sh, ra] of by) {
        const l = L.find(x => x.cls === 'gkl' && x.sheet === sh);
        if (!l) continue;
        row(kn, 'cb' + sh, `${l.m} (+5 %)`, 'м²', ra * 1.05);
        row(kn, 'crv' + sh, `в т. ч. откосы нароста у проёмов и торцов — ${l.m}`, 'м²', ra);
      }
      const pm = G.rev.studs.reduce((a, x) => a + x.z1 - x.z0, 0) + G.rev.tracks.reduce((a, x) => a + x.x1 - x.x0, 0);
      row(kn, 'crp', 'в т. ч. обрамление откосов нароста на основе (второй контур профилей у проёмов)', 'м', pm / 1000);
    }
  }
}
