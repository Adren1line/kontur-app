import { ASSETS } from '../catalog/assets.js';
import { w2s } from '../view2d/viewport.js';
import { S, view, visible } from '../../core/document.js';
import { TAU, TFONT, ctx } from '../../core/env.js';
import { P } from '../../core/geom.js';

/**
 * mep/asset-ports.js
 *
 * Connection anchors of catalogue elements made in the converter (modelling: water, drain, heating, gas, power,
 * low-current, ventilation, condensate). Stored in the asset as ports {k, n, d, x, y, z, dir} in element coordinates;
 * here they are placed in the model (position, rotation, elevation of the instance), drawn on the plan and offered to
 * the pipe command as connection points of the matching system.
 */






const PORTK = {
  hvs: { n: 'ХВС', col: '#4a8ef0', s: 'hvs' },
  gvs: { n: 'ГВС', col: '#e8584f', s: 'gvs' },
  k: { n: 'К1', col: '#a08060', s: 'k' },
  heat: { n: 'Т1', col: '#d36ac9', s: 'ot' },
  gas: { n: 'Газ', col: '#f2c94c' },
  el: { n: '230 В', col: '#c97cf0' },
  el3: { n: '380 В', col: '#ef4f4f' },
  low: { n: 'СС', col: '#62c7f0' },
  vent: { n: 'В', col: '#5b8def' },
  drain: { n: 'Др', col: '#58b88f', s: 'k' }
};
/** Ports of an instance in the model: [{k, n, s, d, p, z, dir, inst}]. */
function assetPortsOf(e) {
  const a = ASSETS.get(e.asset);
  if (!a || !a.ports || !a.ports.length) return [];
  const r = e.rot || 0,
    c = Math.cos(r),
    s = Math.sin(r);
  return a.ports.map(q => ({
    k: q.k,
    n: q.n || (PORTK[q.k] || {}).n || q.k,
    s: (PORTK[q.k] || {}).s || null,
    d: q.d || 0,
    p: P(e.p.x + q.x * c - q.y * s, e.p.y + q.x * s + q.y * c),
    z: (e.z || 0) + (q.z || 0),
    dir: q.dir ? [q.dir[0] * c - q.dir[1] * s, q.dir[0] * s + q.dir[1] * c, q.dir[2]] : [0, 0, 0],
    inst: e,
    port: true
  }));
}
/** Providers of connection ports of other element types (a block adds `() => [{ k, n, s, d, p, z, dir, inst, port }]`): the pipe command and the plan snaps see them like the ports of catalogue instances. */
export const portHooks = { ext: [] };
/** Ports of all visible instances (for the pipe snapping), then those the blocks bring through `portHooks.ext`. */
export function allInstPorts() {
  const out = [];
  for (const e of S.ents) if (e.type === 'inst' && visible(e)) out.push(...assetPortsOf(e));
  for (const f of portHooks.ext)
    try {
      out.push(...f());
    } catch (err) {
      console.warn('portHooks', err);
    }
  return out;
}
export function drawInstPorts(e) {
  const ps = assetPortsOf(e);
  if (!ps.length) return;
  ctx.save();
  for (const q of ps) {
    const K = PORTK[q.k] || { col: '#999', n: q.k };
    const s = w2s(q.p);
    ctx.fillStyle = K.col;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 4, 0, TAU);
    ctx.fill();
    ctx.stroke();
    if (view.k > 0.08) {
      ctx.font = `10px ${TFONT}`;
      ctx.textAlign = 'left';
      ctx.fillText(`${K.n}${q.d ? ' Ø' + q.d : ''} +${Math.round(q.z)}`, s.x + 6, s.y - 5);
    }
  }
  ctx.restore();
}

