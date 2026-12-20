/**
 * blocks/plumbing/manifold-scheme
 *
 * The scheme, the tab and the property panel of a collector node of version 2 (parts): a front-view diagram of the parts for the sheets and the «Схема» mode of
 * the collector tab, the list of the parts and the bill of materials, the rows of the property panel of the node.
 */
import { $ } from '../../core/env.js';
import { plural } from '../../core/geom.js';
import { esc } from '../uikit/index.js';
import { mpCabBox, mpKind, mpLay, mpNoArt, mpPorts } from './manifold-parts.js';
import { MFT, manifoldState, mfCfg, mfItems, mfNodes, mfPowerHTML } from './manifold.js';
import { PSYS } from './pipes.js';

/**
 * The labels of the scheme without overlaps: each label goes to the first free place around its anchor (above / below for a horizontal part, to the right / left
 * for a vertical one, then farther and farther), a label moved away is tied to its part by a thin leader. labs: [{ ax, ay, t, vert, col }]. Returns the SVG text.
 */
function mpSchemeLabels(labs, fs) {
  const placed = [];
  const hit = r => placed.some(q => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]);
  let out = '';
  const order = labs.slice().sort((a, b) => a.ax - b.ax || a.ay - b.ay);
  for (const L of order) {
    const w = L.t.length * fs * 0.62 + 4,
      hh = fs + 2;
    const cand = [];
    for (let lv = 0; lv < 14; lv++)
      for (const sd of [-1, 1]) {
        if (L.vert) cand.push([L.ax + L.side * (9 + w / 2 + lv * 3), L.ay + sd * Math.ceil(lv / 2) * hh * 0.9, lv]);
        else cand.push([L.ax, L.ay + sd * (7 + hh / 2 + lv * (hh + 1)), lv]);
      }
    let pick = cand[cand.length - 1];
    for (const c of cand) {
      const r = [c[0] - w / 2, c[1] - hh / 2, c[0] + w / 2, c[1] + hh / 2];
      if (!hit(r)) {
        pick = c;
        break;
      }
    }
    const r = [pick[0] - w / 2, pick[1] - hh / 2, pick[0] + w / 2, pick[1] + hh / 2];
    placed.push(r);
    if (pick[2] > 0 || L.vert)
      out += `<line x1="${L.ax.toFixed(1)}" y1="${L.ay.toFixed(1)}" x2="${pick[0].toFixed(1)}" y2="${(pick[1] + (pick[1] > L.ay ? -hh / 2 : hh / 2)).toFixed(1)}" stroke="#9aa3ad" stroke-width="0.7"/>`;
    out += `<text x="${pick[0].toFixed(1)}" y="${(pick[1] + fs * 0.35).toFixed(1)}" fill="${L.col}" font-size="${fs}" text-anchor="middle">${esc(L.t)}</text>`;
  }
  return out;
}
/** Front-view diagram of the parts of a node of version 2 as an SVG string (+X to the left, as seen from the room): parts by their ports, the selected one highlighted. */
export function mpSvg(e) {
  const c = mfCfg(e),
    g = mpLay(e);
  const M = 36;
  // the drawing is scaled to a pane of about 800 px (a small node is not shrunk below 0.4, a large one is not enlarged beyond 1)
  const SC = Math.min(1, Math.max(0.4, 760 / Math.max(1, g.xMax - g.xMin)));
  const W = Math.max(520, (g.xMax - g.xMin) * SC + 2 * M),
    H = Math.max(160, (g.zMax - g.zMin) * SC + 2 * M);
  const X = p => (g.xMax - p[0]) * SC + M,
    Y = p => (g.zMax - p[2]) * SC + M;
  // the font grows with the drawing, so that after the scale to the width of the pane the labels stay about 11 px
  const fs = Math.min(16, Math.max(10, Math.round(W / 70)));
  const seen = new Map();
  let h = '';
  for (const pt of c.parts || []) {
    const K = mpKind(pt),
      s = PSYS[pt.prm.sys] || PSYS.hvs,
      on = manifoldState.MFSEL === pt.id;
    const ps = mpPorts(pt);
    const st = on ? '#f0b45e' : s.col;
    if (K.fam === 'pipe') {
      const pts = pt.prm.pts.map(q => `${X(q).toFixed(1)},${Y(q).toFixed(1)}`).join(' ');
      h += `<polyline data-part="${pt.id}" points="${pts}" fill="none" stroke="${st}" stroke-width="${on ? 5 : 3}" stroke-linejoin="round"/>`;
    } else if (K.fam === 'cab') {
      // the outline of the chosen cabinet (its record; a cabinet without a record — the size stored with the part)
      const B =
        mpCabBox(pt) ||
        (pt.prm.fb && {
          x0: pt.p[0] - pt.prm.fb.w / 2,
          x1: pt.p[0] + pt.prm.fb.w / 2,
          z0: pt.p[2],
          z1: pt.p[2] + pt.prm.fb.h
        });
      if (B)
        h += `<rect data-part="${pt.id}" x="${X([B.x1, 0, 0]).toFixed(1)}" y="${Y([0, 0, B.z1]).toFixed(1)}" width="${((B.x1 - B.x0) * SC).toFixed(1)}" height="${((B.z1 - B.z0) * SC).toFixed(1)}" fill="none" stroke="${st}" stroke-dasharray="6 4"/><text x="${(X([B.x1, 0, 0]) + 4).toFixed(1)}" y="${(Y([0, 0, B.z1]) + fs + 2).toFixed(1)}" fill="#9aa3ad" font-size="${fs}">${esc('Шкаф ' + (pt.prm.art || ''))}</text>`;
    } else if (K.fam === 'vessel') {
      h += `<circle data-part="${pt.id}" cx="${X(pt.p)}" cy="${Y(pt.p)}" r="${(135 * SC).toFixed(1)}" fill="#3a2020" stroke="${st}" stroke-width="2"/><text x="${X(pt.p)}" y="${Y(pt.p) + 3}" fill="#e6e9ee" font-size="${fs}" text-anchor="middle">Бак</text>`;
    } else if (K.fam === 'tmod' && ps.length > 2) {
      // a TECE collector: every bar is a line between its two ends, the outlets are dots
      for (const [a, b] of [
        ['sS', 'sF'],
        ['rS', 'rF'],
        ['S', 'F']
      ]) {
        const A = ps.find(q => q.id === a),
          B = ps.find(q => q.id === b);
        if (!A || !B) continue;
        const col = (PSYS[A.sys] || s).col;
        h += `<line data-part="${esc(pt.id)}" x1="${X(A.p).toFixed(1)}" y1="${Y(A.p).toFixed(1)}" x2="${X(B.p).toFixed(1)}" y2="${Y(B.p).toFixed(1)}" stroke="${on ? '#f0b45e' : '#b8902f'}" stroke-width="11" stroke-linecap="round"/>`;
        for (const q of ps.filter(q => q.id[0] === (a.length === 2 ? a[0] : 'o') && /\d+$/.test(q.id)))
          h += `<circle cx="${X(q.p).toFixed(1)}" cy="${Y(q.p).toFixed(1)}" r="3" fill="${esc(col)}"/>`;
      }
    } else if (K.fam === 'bar') {
      const S = ps.find(q => q.id === 'S').p,
        F = ps.find(q => q.id === 'F').p;
      h += `<line data-part="${pt.id}" x1="${X(S)}" y1="${Y(S)}" x2="${X(F)}" y2="${Y(F)}" stroke="${on ? '#f0b45e' : '#b8902f'}" stroke-width="11" stroke-linecap="round"/>`;
      for (const q of ps.filter(q => /^o/.test(q.id)))
        h += `<circle cx="${X(q.p)}" cy="${Y(q.p)}" r="3" fill="${esc(s.col)}"/>`;
    } else {
      const a = ps[0] ? ps[0].p : pt.p,
        b = ps[1] ? ps[1].p : pt.p;
      h += `<g data-part="${pt.id}" style="cursor:pointer"><line x1="${X(a)}" y1="${Y(a)}" x2="${X(b)}" y2="${Y(b)}" stroke="${st}" stroke-width="${on ? 8 : 6}" stroke-linecap="round"/>`;
      const m = [(a[0] + b[0]) / 2, 0, (a[2] + b[2]) / 2];
      h += '</g>';
      // one label per kind in a row of identical outlets (the same kind at the same height / position, the same system)
      const vert = Math.abs(a[2] - b[2]) > Math.abs(a[0] - b[0]);
      const key = `${K.s}|${pt.prm.sys}|${vert ? 'v' + Math.round(m[2] / 15) : 'h' + Math.round(m[0] / 15) + ':' + Math.round(m[2] / 15)}`;
      if (!seen.has(key)) seen.set(key, []);
      seen.get(key).push({ ax: X(m), ay: Y(m), t: K.s, vert, col: on ? '#b8791f' : '#4a5260' });
    }
  }
  // a row of identical outlets is signed once, at its outer outlet (the left one for the left half of the drawing, the right one for the right half)
  const labs = [];
  for (const L of seen.values()) {
    const mean = L.reduce((a, x) => a + x.ax, 0) / L.length;
    const pick = L[0].vert ? L.reduce((a, x) => (mean < W / 2 ? (x.ax < a.ax ? x : a) : x.ax > a.ax ? x : a)) : L[0];
    labs.push({ ...pick, side: mean < W / 2 ? -1 : 1 });
  }
  h += mpSchemeLabels(labs, fs);
  for (const q of mpLay(e).conns)
    h += `<circle cx="${X(q.p)}" cy="${Y(q.p)}" r="4" fill="none" stroke="${(PSYS[q.sys] || PSYS.hvs).col}" stroke-width="2"/>`;
  return `<svg id="mfsvg" viewBox="0 0 ${W.toFixed(0)} ${H.toFixed(0)}" style="width:100%;height:auto;max-height:70vh" role="img" aria-label="Схема коллекторного узла">${h}</svg>`;
}
/** Draws the scheme mode of the collector tab for a node of version 2 into el: the diagram, the parts and the bill of materials; the editing is in the 3D editor. */
export function mpSchemeTab(el, e) {
  const nodes = mfNodes();
  const c = mfCfg(e);
  const items = mfItems(e);
  el.innerHTML = `<div class="mfx-bar mfx-schbar">${nodes.length > 1 ? `<select id="mfNode" aria-label="Узел">${nodes.map((n, i) => `<option value="${esc(n.id)}" ${n.id === e.id ? 'selected' : ''}>Узел ${i + 1}: ${esc(MFT[mfCfg(n).type] || '')}</option>`).join('')}</select>` : ''}<span class="mfx-sum">${(c.parts || []).length} ${plural((c.parts || []).length, 'деталь', 'детали', 'деталей')} · ${(c.links || []).length} ${plural((c.links || []).length, 'соединение', 'соединения', 'соединений')} · ${items.length} поз. в составе</span><span class="mfx-fill"></span><button class="btn" data-mfsheet="asm" title="Выходная графика узла на лист: изометрия, сборка">На лист: сборка</button><button class="btn" data-mfsheet="exp" title="Выходная графика узла на лист: счётчики, краны защиты и контроллер вынесены в сторону">С выносом</button><button class="btn" id="mfGo" title="Показать узел в сцене">В сцене</button></div>
   <p class="hint mfx-sum">${mfPowerHTML(e)}</p>
   <div class="mfx-scheme"><div class="pnsvg mfschem">${mpSvg(e)}</div><div class="mfx-side"><div class="mfx-h">Состав узла</div><div class="tblwrap"><table class="mtbl"><thead><tr><th>Позиция</th><th class="n">Кол-во</th></tr></thead><tbody>${items.map(([n, q]) => `<tr><td>${esc(mpNoArt(n))}</td><td class="n">${q}</td></tr>`).join('')}</tbody></table></div><p class="hint">Правка узла — на вкладке «Конструктор».</p></div></div>`;
  const nsel = el.querySelector('#mfNode');
  if (nsel)
    nsel.onchange = ev => {
      manifoldState.MFNODE = +ev.target.value;
      manifoldState.MFSEL = null;
      manifoldState.render();
    };
  el.querySelector('#mfGo').onclick = () => {
    $('#mepdlg').hidden = true;
    manifoldState.show(e.id);
  };
  el.querySelectorAll('[data-part]').forEach(
    g =>
      (g.onclick = () => {
        manifoldState.MFSEL = g.dataset.part;
        manifoldState.render();
      })
  );
}
/** The rows of the property panel of a node of version 2: type, parts, power, the button of the constructor. */
export function mpPanel(e) {
  const c = mfCfg(e);
  return [
    ['Тип узла', esc(MFT[c.type] || ''), 'r'],
    ['Деталей / соединений', `${(c.parts || []).length} / ${(c.links || []).length}`, 'r'],
    ['Питание', mfPowerHTML(e), 'r'],
    ['', '<button class="btn pri" data-mfopen="1">Конструктор коллектора…</button>', 'r'],
    [
      '',
      '<div class="btnrow"><button class="btn" data-mfsheet="asm" title="Выходная графика узла на лист: изометрия с позициями">На лист: сборка</button><button class="btn" data-mfsheet="exp" title="Счётчики, краны защиты и контроллер вынесены в сторону">С выносом</button></div>',
      'r'
    ]
  ];
}
