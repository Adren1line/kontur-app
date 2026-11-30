import { computeType, typeOf } from '../building/walls/wall-types.js';
import { gklWall, wallInfo } from '../building/walls/walls.js';
import { wallAt } from '../commands/element-commands.js';
import { defineTools } from '../commands/tools.js';
import { log } from '../uikit/messages.js';
import { ensureLayer, visible } from '../../core/document.js';
import { TAU, TFONT } from '../../core/env.js';
import { P, add, dist, dot, fmt, mul, segPt, sub } from '../../core/geom.js';
import { addEnt } from '../../core/history.js';
import { query } from '../../core/query.js';

/**
 * blocks/views/node
 *
 * Node views: wall build-up at large scale.
 */









/* ---------- node: wall pie in plan at large scale ---------- */
export function nodePieLabels(c, e, M, r) {
  const w = query('wall', x => visible(x))
    .map(x => ({ x, d: dist(segPt(x.a, x.b, e.c), e.c) }))
    .sort((a, b) => a.d - b.d)[0];
  if (!w || w.d > e.r * 1.4) return;
  const ww = w.x;
  const ct = computeType(typeOf(ww));
  const wi = wallInfo(ww);
  const q = segPt(ww.a, ww.b, e.c);
  const k = M.D_ / M.span;
  const toC = p => [M.ox + M.D_ / 2 + (p.x - M.cx) * k, M.D_ / 2 - (p.y - M.cy) * k];
  let y = ww.th / 2;
  const items = [];
  ct.layers.forEach((l, i) => {
    const yc = y - l.th / 2;
    y -= l.th;
    items.push({
      p: add(add(q, mul(wi.n, yc)), mul(wi.u, (i - (ct.layers.length - 1) / 2) * e.r * 0.12)),
      t: `${fmt(l.th)} · ${l.m}`
    });
  });
  if (gklWall(ww) && gklWall(ww).hasFrame)
    items.push({
      p: add(q, mul(wi.u, e.r * 0.45)),
      t: 'Стойки ПС с шагом ' + (computeType(typeOf(ww)).info.step || 600)
    });
  c.font = `12px ${TFONT}`;
  c.textAlign = 'left';
  c.textBaseline = 'middle';
  const bw = Math.min(300, Math.max(...items.map(it => c.measureText(it.t).width)) + 40),
    x0 = r.width - bw - 12,
    y0 = 12,
    bh = items.length * 20 + 28;
  c.fillStyle = 'rgba(250,249,246,.95)';
  c.fillRect(x0, y0, bw, bh);
  c.strokeStyle = '#8a929c';
  c.lineWidth = 1;
  c.strokeRect(x0 + 0.5, y0 + 0.5, bw, bh);
  c.fillStyle = '#2b2f35';
  c.font = `600 12px ${TFONT}`;
  c.fillText('Состав стены (от стороны А)', x0 + 10, y0 + 14);
  c.font = `12px ${TFONT}`;
  items.forEach((it, i) => {
    const [px, py] = toC(it.p);
    const ly = y0 + 34 + i * 20;
    c.strokeStyle = 'rgba(192,57,43,.9)';
    c.lineWidth = 1.2;
    c.beginPath();
    c.arc(px, py, 3, 0, TAU);
    c.moveTo(px, py);
    c.lineTo(x0 - 14, ly);
    c.lineTo(x0, ly);
    c.stroke();
    c.fillStyle = '#c0392b';
    c.beginPath();
    c.arc(x0 + 16, ly, 8, 0, TAU);
    c.fill();
    c.fillStyle = '#fff';
    c.textAlign = 'center';
    c.fillText(String(i + 1), x0 + 16, ly + 0.5);
    c.textAlign = 'left';
    c.fillStyle = '#2b2f35';
    c.fillText(it.t.length > 40 ? it.t.slice(0, 39) + '…' : it.t, x0 + 30, ly);
  });
  c.textBaseline = 'alphabetic';
}

function mkElev() {
  return {
    name: 'elev',
    base: () => null,
    noSnap: true,
    prompt: () => 'Развёртка: щёлкните у грани стены со стороны помещения:',
    onPoint(p) {
      const w = wallAt(p);
      if (!w) {
        log('Укажите точку у стены', true);
        return;
      }
      const wi = wallInfo(w);
      const sd = dot(sub(p, w.a), wi.n) >= 0 ? 1 : -1;
      const off = mul(wi.n, sd * (w.th / 2 + 700));
      const a = add(w.a, off),
        b = add(w.b, off);
      const used = new Set(query('sect', e => e.kind === 'elev').map(e => e.name));
      let k = 1;
      while (used.has('Р' + k)) k++;
      const flip = dot(mul(P(-wi.u.y, wi.u.x), 1), mul(wi.n, -sd)) < 0;
      const e = addEnt({
        type: 'sect',
        kind: 'elev',
        a,
        b,
        flip,
        name: 'Р' + k,
        vw: { scale: 20, depth: 900, sheet: '', layers: {} },
        layer: ensureLayer('Аннотации')
      });
      log(`Развёртка ${e.name}: вид на стену. Настройки и превью — «Проектные виды»`);
      return 'end';
    },
    onEnter: () => 'end'
  };
}

/* ---------- tools ---------- */
defineTools({
  elev: {
    command: { t: 'РАЗВЁРТКА', m: mkElev, a: ['elev', 'развертка', 'развёртка'] },
    title: 'Развёртка стены · РАЗВЁРТКА',
    icon: '<rect x="3" y="4" width="14" height="10"/><path d="M6 14v-4h3v4M12 7h3v3h-3z"/><path d="M10 17v-2"/><path d="M8 17h4"/>'
  }
});
/** Mutable state of this module that other modules read or change. */
export const nodeState = {
  pieForce: false
};

