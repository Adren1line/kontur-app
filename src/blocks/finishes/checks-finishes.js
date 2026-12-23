/**
 * blocks/finishes/checks-finishes
 *
 * Checks of the finishes block (docs/validation.js runs them): tile layouts with narrow cuts, flush panels (chase, depth) in the wall
 * zones, mirrors, curtain niches in ceilings, recessed profiles (plinths, cornices). profiles of Fergipps in a ceiling. Orders of the rules: 10, 88, 89, 90 (one list for all blocks, see docs/validation.js).
 */
import { visible } from '../../core/document.js';
import { add, fmt, fmtNum, inPoly, mul } from '../../core/geom.js';
import { query } from '../../core/query.js';
import { XT } from '../../core/xt.js';
import { ceilFrameEdges, ceilOutline, ceilTh, wallInfo } from '../building/index.js';
import { checkRule } from '../checks/index.js';
import { nicheTop } from './ceiling-edges.js';
import { fgProf } from './fergipps.js';
import { wpZoneInfo, zoneCalc } from './finishing.js';
import { mirrorChecks } from './mirrors.js';
import { isTileK, tileLayout } from './tiles.js';
import { trimCanRecess, trimProfiles, trimRecess } from './trims.js';

checkRule('finish-zones', {
  order: 10,
  run({ add: add_ }) {
    for (const w of query('wall')) {
      if (!visible(w) || !w.zones) continue;
      for (const z of w.zones) {
        const C = zoneCalc(w, z);
        const zp = add(w.a, mul(wallInfo(w).u, (z.x0 + z.x1) / 2));
        if (isTileK(z.k)) {
          const L = tileLayout(w, z);
          if (L.slivers)
            add_(
              w,
              'warn',
              `Раскладка ${L.W}×${L.H}: узких подрезок ${L.slivers} (< ${L.c.minCut} мм). Смените привязку (авто / по центру шва) или формат.`,
              zp
            );
        }
        if (C.M.sys) {
          const I = wpZoneInfo(w, z);
          add_(
            w,
            'info',
            `Стеновые панели (${I.S.n}): отступ от стены ${fmt(I.offset)} мм — внутренний размер помещения у этой стены меньше на столько же.`,
            zp
          );
          if (I.unknown.length)
            add_(
              w,
              'warn',
              `Стеновые панели (${I.S.n}): в системе не заданы — ${I.unknown.join(', ')}. Уточните по документации производителя; расчёт этих чисел не выдумывает.`,
              zp
            );
        }
        if (C.chase)
          add_(
            w,
            C.chaseL.cls === 'conc' ? 'warn' : 'info',
            `Панель вровень: штроба в основании (${C.chaseL.m}) до ${fmt(C.chase)} мм${C.chaseL.cls === 'conc' ? ' — по бетону нужна фрезеровка, согласуйте с конструктором' : ''}.`,
            zp
          );
        if (C.flush && C.short)
          add_(
            w,
            'warn',
            `${C.M.n} вровень: не хватает глубины ${fmt(C.short)} мм (снимаемые слои ${fmt(C.R)} мм) — панель выступит. Нужна штроба, толще обшивка или накладной монтаж.`,
            add(w.a, mul(wallInfo(w).u, (z.x0 + z.x1) / 2))
          );
      }
    }
  }
});

/* the walk over all elements (sweep 'misc', see checks-building.js) */
checkRule('mirror', {
  order: 88,
  sweep: 'misc',
  types: ['mirror'],
  each(e, { add: add_, listPt }) {
    for (const [l, m] of mirrorChecks(e)) if (l !== 'info') add_(e, l, m, listPt(e));
  }
});

/* a curtain rail hidden in a ceiling: the niche is cut out of the ceilings it touches (sweep 'misc') */
checkRule('curtain-niche', {
  order: 89,
  sweep: 'misc',
  types: ['curtain'],
  each(e, { add: add_ }) {
    const F = XT.curtain.cutFrame(e, 'ceil');
    if (!F) return;
    const ceils = query('ceil', c => c.pts && c.pts.length > 2).filter(c => ceilFrameEdges(c).some(f => f.cu === e.id));
    const where = F.kind === 'gkl' ? 'в нише ГКЛ-потолка' : 'в натяжном потолке';
    if (!ceils.length) {
      add_(
        e,
        'warn',
        `Карниз ${where}: потолка под ним нет, ниша ни из чего не вырезана. Постройте потолок или смените вид карниза.`,
        e.a
      );
      return;
    }
    if (F.kind === 'gkl' && !ceils.some(c => c.kind === 'gkl'))
      add_(
        e,
        'warn',
        'Карниз в нише ГКЛ-потолка стоит не в ГКЛ-потолке: у ниши нет бортика и каркаса. Смените вид карниза или потолка.',
        e.a
      );
    if (F.kind === 'stretch' && ceils.some(c => c.kind === 'gkl'))
      add_(
        e,
        'warn',
        'Скрытый карниз ПК-14 касается ГКЛ-потолка: профиль ПК-14 — только для натяжного потолка. Для ГКЛ нужна ниша.',
        e.a
      );
    if (F.kind === 'gkl') {
      const top = nicheTop(e.id, F.depth);
      for (const c of ceils.filter(c => c.kind === 'gkl')) {
        const room = (+c.z || 0) + Math.max(0, +c.gap || 0);
        if (top > room + 0.5)
          add_(
            e,
            'warn',
            `Ниша карниза глубиной ${fmt(F.depth)} мм не помещается над потолком: до плиты ${fmt(Math.max(0, room - (+c.z || 0)))} мм, нужно ${fmt(top - (+c.z || 0))} мм. Уменьшите глубину ниши или поднимите потолок.`,
            e.a
          );
      }
    }
  }
});

/* a recessed plinth / cornice (the groove in the finish): the section must go under the surface and sit on a wall; the sizes of a built-in section are not a passport's (sweep 'misc') */
checkRule('trim-recessed', {
  order: 89,
  sweep: 'misc',
  types: ['trim'],
  each(e, { add: add_, listPt }) {
    if (!e.rec) return;
    const P = listPt(e);
    if (!e.wall) {
      add_(
        e,
        'warn',
        'Встраиваемый профиль не привязан к стене: паз в отделке не вырезается. Поставьте профиль по стене командой ПРОФИЛЬ (плинтус).',
        P
      );
      return;
    }
    if (!trimCanRecess(e)) {
      add_(
        e,
        'warn',
        'Встраиваемый профиль: у сечения нет части под поверхностью отделки — паз не вырезается. Выберите встраиваемое сечение.',
        P
      );
      return;
    }
    if (!trimRecess(e))
      add_(
        e,
        'info',
        'Встраиваемый профиль: паз не вырезается (изогнутая стена или участок вне прямой части грани).',
        P
      );
    const D = trimProfiles().find(p => p.id === e.prof);
    if (D && D.tbd)
      add_(
        e,
        'info',
        `Встраиваемый профиль «${D.name}»: размеры сечения не из паспорта производителя — уточнить артикул и размеры; зазор со стыком (пол / потолок) не задан.`,
        P
      );
  }
});

/* a profile of Fergipps in a plasterboard ceiling: the flange is made for the thickness of the sheet, the plane is the ceiling's, the body needs room up to the slab (sweep 'misc') */
checkRule('trim-fergipps', {
  order: 90,
  sweep: 'misc',
  types: ['trim'],
  each(e, { add: add_, listPt }) {
    const p = e.zone === 'ceil' ? fgProf(e) : null;
    if (!p || !p.sheet) return;
    const pts = e.pts || [];
    if (pts.length < 2) return;
    // points beside the first piece to both hands: the ceiling the profile stands in
    const a = pts[0],
      b = pts[1],
      L = Math.hypot(b.x - a.x, b.y - a.y) || 1,
      m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const side = [160, -160].map(d => ({ x: m.x - ((b.y - a.y) / L) * d, y: m.y + ((b.x - a.x) / L) * d }));
    const c = query('ceil', o => o.kind === 'gkl' && o.pts && o.pts.length > 2).find(o => {
      const q = ceilOutline(o);
      return side.some(s => inPoly(s, q)) && Math.abs((+o.z || 0) - (+e.z || 0)) < 100;
    });
    if (!c) return;
    const t = ceilTh(c) / (c.layers || 1);
    if (Math.abs(t - p.sheet) > 0.1)
      add_(
        e,
        'warn',
        `${p.name}: профиль под ГКЛ ${fmtNum(p.sheet, 1)} мм, а лист потолка ${fmtNum(t, 1)} мм — выберите вариант профиля или «Толщина листа» потолка.`,
        listPt(e)
      );
    if (Math.abs((+c.z || 0) - (+e.z || 0)) > 0.5)
      add_(
        e,
        'warn',
        `${p.name}: отметка профиля ${fmt(+e.z || 0)} мм, а низ потолка ${fmt(+c.z || 0)} мм — профиль не в плоскости листа.`,
        listPt(e)
      );
    const need = Math.ceil(-p.bb[2]);
    if (+c.gap > 0 && +c.gap < need)
      add_(e, 'warn', `${p.name}: до плиты ${fmt(+c.gap)} мм, профилю нужно не меньше ${fmt(need)} мм.`, listPt(e));
  }
});
