/**
 * blocks/electrical/spec-electrical
 *
 * Specification sections of the electrical block: the «Электрика» table (devices, junction / mounting boxes, cables) and the
 * tables that are filled through put(): joints and jumpers, power supplies, the rows of the wire routes (corrugation, chases,
 * boxes, clips, hops), the panel «по составу из вкладки «Щит»» and the positions of the device tables.
 * The vent terminals (dev of the kind vterm) are counted by the hvac block (blocks/hvac/spec-hvac).
 */
import { S } from '../../core/document.js';
import { backboxRow } from '../catalog/index.js';
import { DEVK, sizeWH, wireLen } from '../routing/index.js';
import { specSection } from '../spec/index.js';
import { boxEndsLen, devBackbox } from './backboxes.js';
import { combNSpec } from './comb-n.js';
import { dinKind, dinRole } from './din-kinds.js';
import { comb3Spec, modArt } from './din-modules.js';
import { boxArt } from './panel-boxes.js';
import { stripParts } from './panel-strips.js';
import { feedInPoints, panelLugs } from './panel-wiring.js';
import { panelBox, panelCombRuns } from './panel.js';
import { psuSpec } from './power-supplies.js';
import { elecEngSpec, wireRoute } from './routing.js';
import { lugsSpec } from './wire-lugs.js';
import { wireJointsSpec } from './wiring.js';

/**
 * Length of a cable to buy, mm: along the real route with the drops to the devices plus the reserve at both ends (the
 * only figure for the cable in the specification); a cable that cannot be routed — by its own polyline.
 */
function cableToBuy(e) {
  try {
    const R = wireRoute(e);
    if (R && R.pts3 && R.pts3.length) return R.len + boxEndsLen(e).loop + 2 * (S.elec.reserve || 0);
  } catch (err) {
    console.error(err);
  }
  return wireLen(e).total;
}
/** Devices, boxes and cables of the visible elements, in the order of the elements. */
function collectElectrical(ctx) {
  const { put, bucket } = ctx;
  const devs = bucket(),
    cables = bucket(),
    boxes = bucket();
  for (const e of ctx.ents) {
    if (e.type === 'dev') {
      const d = DEVK[e.kind];
      if (!d || e.blk) continue;
      const nm =
        d.f === 'vterm'
          ? `${d.n} ${e.size ? (sizeWH(e.size).round ? 'Ø' + e.size : e.size.replace('x', '×')) : ''} · ${e.sys}`
          : d.specName
            ? d.specName(e)
            : d.n;
      put(devs, (d.f === 'vterm' ? 'v' : 'e') + nm, { name: nm, u: 'шт', vt: d.f === 'vterm' }, r => {
        r.q++;
        r.ids.push(e.id);
      });
      if (d.spec) d.spec(e, (k, init, f) => put(boxes, 'x' + k, init, f));
      if (d.box) backboxRow((k, init, f) => put(boxes, k, init, f), devBackbox(e), d.box, e.id);
    }
    if (e.type === 'wire')
      put(cables, e.cable, { name: e.cable, u: 'м' }, r => {
        r.q = Math.round((r.q + cableToBuy(e) / 1000) * 10) / 10;
        r.ids.push(e.id);
      });
  }
  return { devs, cables, boxes };
}

specSection('electrical', {
  order: 70,
  title: 'Электрика',
  collect(ctx) {
    const { devs, boxes, cables } = collectElectrical(ctx);
    return [
      ...ctx.rows(devs).filter(r => !r.vt),
      ...ctx.rows(boxes),
      ...ctx.rows(cables).map(r => ({ ...r, name: `Кабель ${r.name}` }))
    ];
  }
});
specSection('electrical-joints', {
  order: 100,
  title: 'Электрика: соединения и перемычки',
  collect: ctx => void wireJointsSpec(ctx.put)
});
// the following tables have no fixed position: they come after the tables of the element types, in the order of their rows
specSection('electrical-psu', { order: 101, collect: ctx => void psuSpec(ctx.put) });
specSection('electrical-routes', {
  order: 102,
  collect(ctx) {
    try {
      elecEngSpec(ctx.put);
    } catch (err) {
      console.error(err);
    }
  }
});
// the table is filled by the device types (devices-3d.js)
specSection('electrical-fittings', { order: 170, title: 'Электроустановочные изделия (модульно)' });
specSection('panel', {
  order: 180,
  title: 'Щит (по составу из вкладки «Щит»)',
  collect(ctx) {
    const { put } = ctx;
    if (S.x.panel.mods.length && S.ents.some(e => e.type === 'dev')) {
      const S_ = 'Щит (по составу из вкладки «Щит»)';
      const box = panelBox();
      put(S_, 'box', { name: `${box.name}, ${boxArt(box)}`, u: 'шт' }, r => {
        r.q = 1;
      });
      for (const m of S.x.panel.mods.filter(q => !dinRole(q.k, 'bus')))
        put(
          S_,
          modArt(m, S.x.panel.mods) || m.k + m.r,
          {
            name: [`${(dinKind(m.k) || { n: m.k }).n} ${m.r || ''}`.trim(), modArt(m, S.x.panel.mods)]
              .filter(Boolean)
              .join(', '),
            u: 'шт'
          },
          r => r.q++
        );
      // the terminals N and PE by their parts (panel-strips.js)
      for (const q of stripParts()) put(S_, q.art, { name: `${q.name}, ${q.art}`, u: 'шт' }, r => (r.q += q.q));
      if (panelCombRuns().some(c => c.ph === 1))
        put(S_, 'comb1', { name: 'Шина-гребёнка 1P (комплект)', u: 'шт' }, r => {
          r.q = 1;
        });
      // the 3P comb bus: bars of 1 m for the pieces of the rows and the end caps (din-modules.js comb3Spec)
      const c3 = comb3Spec(
        panelCombRuns()
          .filter(c => c.ph === 3)
          .map(c => c.poles)
      );
      if (c3) {
        put(S_, 'comb3', { name: c3.name, u: 'шт' }, r => {
          r.q = c3.bars;
        });
        put(S_, 'comb3cap', { name: c3.cap, u: 'шт' }, r => {
          r.q = c3.caps;
        });
      }
      // the blue comb N and the feed-in terminals of the combs (comb-n.js combNSpec, TASK-ph1)
      const fi = feedInPoints();
      for (const r of combNSpec(
        panelCombRuns()
          .filter(c => c.nx.length)
          .map(c => c.poles),
        { p3: fi.filter(f => !f.onN && f.comb === 3).length, p1: fi.filter(f => f.onN || f.comb !== 3).length }
      ))
        put(S_, r.key, { name: r.name, u: 'шт' }, q => {
          q.q = r.q;
        });
      lugsSpec(put, S_, panelLugs());
    }
  }
});
