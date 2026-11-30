import { PEND_KINDS, pendDrop, pendIsNew, pendLayout, pendShadeH } from './pendants.js';
import { S, visible } from '../../core/document.js';
import { inPoly } from '../../core/geom.js';
import { XT } from '../../core/xt.js';

/**
 * blocks/electrical/pendants-checks
 *
 * Height checks of the pendant lights of the new model: the lowest point over a passage must be at least 2100 mm above the floor; over a
 * table or a counter (found through XT[type].surf of the furniture under the light, or set by hand) the norm is 700–900 mm above the
 * tabletop, with a hint of the suspension length that gives 800 mm. Old lights (pendIsNew false) are not checked.
 */





/** Surfaces of the furniture: [{ poly, top }] from the hook XT[type].surf of every visible element. */
function pendSurfaces() {
  const out = [];
  for (const f of S.ents) {
    const X = XT[f.type];
    if (!X || !X.surf || !visible(f)) continue;
    try {
      for (const s of X.surf(f)) if (s && s.poly && s.poly.length > 2) out.push(s);
    } catch (err) {
      console.error(err);
    }
  }
  return out;
}
/** Issues of the pendants: add(e, level, text, point). */
export function pendIssues(add) {
  let surfs = null;
  for (const e of S.ents) {
    if (e.type !== 'dev' || !PEND_KINDS.includes(e.kind) || !pendIsNew(e) || !visible(e)) continue;
    try {
      const zc = e.z || S.ceil || 2700,
        L = pendLayout(e),
        c = e.lc || {},
        drop = pendDrop(e, zc),
        ca = Math.cos(e.rot || 0),
        sa = Math.sin(e.rot || 0);
      const bot = u =>
        zc - drop - u.dz - (L.k === 'lpend' || L.form === 'spider' ? pendShadeH(u.form, u.R) : L.depth - u.dz);
      const world = u => ({ x: e.p.x + u.x * ca - u.y * sa, y: e.p.y + u.x * sa + u.y * ca });
      const units = L.units.length ? L.units : [{ x: 0, y: 0, dz: 0 }];
      let tab = [];
      if (c.over === 'table') tab = units.map(u => ({ u, top: +c.topz || 750 }));
      else if (c.over !== 'pass') {
        surfs = surfs || pendSurfaces();
        for (const u of units) {
          const w = world(u);
          let top = null;
          for (const s of surfs) if (inPoly(w, s.poly) && (top == null || s.top > top)) top = s.top;
          if (top != null) tab.push({ u, top });
        }
      }
      const over = new Set(tab.map(t => t.u));
      const free = units.filter(u => !over.has(u));
      if (free.length) {
        const low = Math.min(...free.map(bot));
        if (low < 2100)
          add(
            e,
            'warn',
            `Низ светильника над проходом на ${Math.round(low)} мм от пола — ниже 2100 мм. Поднимите подвес (длина не более ${Math.max(0, Math.round(drop - (2100 - low)))} мм) или поставьте светильник над столом или стойкой.`,
            e.p
          );
      }
      if (tab.length) {
        const gap = Math.min(...tab.map(t => bot(t.u) - t.top)),
          top = tab[0].top,
          want = Math.round(zc - (top + 800) - L.depth);
        if (gap < 0) add(e, 'warn', `Светильник ниже столешницы на ${Math.round(-gap)} мм.`, e.p);
        else if (gap < 700 || gap > 900)
          add(
            e,
            gap < 450 ? 'warn' : 'info',
            `Над столом или стойкой низ светильника на ${Math.round(gap)} мм выше столешницы; норма 700–900 мм. Подсказка: подвес ${want} мм (или низ на высоте ${top + 800} мм от пола) даёт 800 мм.`,
            e.p
          );
      }
    } catch (err) {
      console.error(err);
    }
  }
}

