import { GL_DOOR, GL_KIND, GL_SYS, GL_T, GL_USE, TEMP_MIN, TEMP_MIN_HOLES } from './glass-hw.js';
import { glassCalcOf } from './glass.js';
import { byId } from '../walls/walls.js';
import { esc } from '../../uikit/dom.js';
import { log } from '../../uikit/messages.js';
import { openWindow, paperCss } from '../../uikit/window.js';

/**
 * blocks/building/openings/glass-view.js
 *
 * «Чертёж стекла» — the order drawing of a glass construction: the plan of the run, every panel with its size,
 * the holes and cut-outs with their distances from the edges, tempering or safety film, mass; the fittings list,
 * the loads and the checks; the processing rules for the chosen thickness.
 */





const GVS = { id: null };
const gvRu = (v, d) => (+v).toLocaleString('ru-RU', { minimumFractionDigits: d, maximumFractionDigits: d });
const gvMm = v => Math.round(v).toLocaleString('ru-RU');

function panelSvg(p, t) {
  const k = Math.min(230 / p.w, 330 / p.h, 0.2);
  const W = p.w * k + 90,
    H = p.h * k + 70;
  const X = x => 50 + x * k,
    Y = y => 20 + (p.h - y) * k;
  let s = `<svg class="gvsvg" viewBox="0 0 ${W.toFixed(0)} ${H.toFixed(0)}" width="${W.toFixed(0)}">`;
  const film = p.temper.film;
  s += `<rect x="${X(0)}" y="${Y(p.h)}" width="${p.w * k}" height="${p.h * k}" fill="${film ? '#fde2e2' : '#e3f2f8'}" stroke="#1d3b47" stroke-width="1.4"/>`;
  // notches
  for (const n of p.notches) {
    let x0, y0, w, h;
    if (n.side === 'L' || n.side === 'R') {
      w = n.d;
      h = n.w;
      x0 = n.side === 'L' ? 0 : p.w - n.d;
      y0 = n.y - n.w / 2;
    } else {
      w = n.w;
      h = n.d;
      x0 = n.x - n.w / 2;
      y0 = n.side === 'B' ? 0 : p.h - n.d;
    }
    s += `<rect x="${X(x0)}" y="${Y(y0 + h)}" width="${w * k}" height="${h * k}" rx="${Math.min(3, 12.7 * k)}" fill="#fff" stroke="#c0392b" stroke-width="1"/>`;
    const ty = n.y != null ? n.y : n.side === 'B' ? n.d : p.h - n.d;
    s += `<text x="${(n.side === 'R' ? X(p.w) - n.d * k - 4 : X(0) + n.d * k + 4).toFixed(1)}" y="${(Y(ty) + 3).toFixed(1)}" font-size="9" text-anchor="${n.side === 'R' ? 'end' : 'start'}" fill="#c0392b">${esc(n.kind)} ${gvMm(n.y != null ? n.y : n.x)}</text>`;
  }
  for (const h of p.holes) {
    s += `<circle cx="${X(h.x)}" cy="${Y(h.y)}" r="${Math.max(2, (h.d / 2) * k)}" fill="#fff" stroke="#1d3b47"/>`;
    const rt = h.x > p.w / 2;
    s += `<text x="${X(h.x) + (rt ? -5 : 5)}" y="${Y(h.y) - 4}" font-size="8.5" text-anchor="${rt ? 'end' : 'start'}" fill="#1d3b47">Ø${h.d} · ${gvMm(h.x)}/${gvMm(h.y)}</text>`;
  }
  // sizes
  s += `<g class="gvdim"><line x1="${X(0)}" y1="${Y(0) + 18}" x2="${X(p.w)}" y2="${Y(0) + 18}"/><text x="${(X(0) + X(p.w)) / 2}" y="${Y(0) + 14}" text-anchor="middle">${gvMm(p.w)}</text>`;
  s += `<line x1="${X(0) - 22}" y1="${Y(0)}" x2="${X(0) - 22}" y2="${Y(p.h)}"/><text x="${X(0) - 26}" y="${(Y(0) + Y(p.h)) / 2}" text-anchor="middle" transform="rotate(-90 ${X(0) - 26} ${(Y(0) + Y(p.h)) / 2})">${gvMm(p.h)}</text></g>`;
  if (film)
    s += `<text x="${(X(0) + X(p.w)) / 2}" y="${(Y(0) + Y(p.h)) / 2}" font-size="11" text-anchor="middle" fill="#c0392b" font-weight="700">БРОНЕПЛЁНКА</text>`;
  return s + '</svg>';
}
function runSvg(R) {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const p of R.panels)
    for (const q of [p.a, p.b]) {
      x0 = Math.min(x0, q.x);
      y0 = Math.min(y0, q.y);
      x1 = Math.max(x1, q.x);
      y1 = Math.max(y1, q.y);
    }
  const k = Math.min(420 / Math.max(1, x1 - x0), 220 / Math.max(1, y1 - y0), 0.25);
  const T = q => [40 + (q.x - x0) * k, 30 + (y1 - q.y) * k];
  const W = (x1 - x0) * k + 80,
    H = (y1 - y0) * k + 60;
  let s = `<svg class="gvsvg" viewBox="0 0 ${W.toFixed(0)} ${H.toFixed(0)}" width="${W.toFixed(0)}">`;
  for (const p of R.panels) {
    const [ax, ay] = T(p.a),
      [bx, by] = T(p.b);
    s += `<line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" stroke="${p.kind === 'door' ? '#0b7fab' : '#1d3b47'}" stroke-width="${p.kind === 'door' ? 3 : 2.2}"/>`;
    s += `<text x="${(ax + bx) / 2}" y="${(ay + by) / 2 - 6}" font-size="11" text-anchor="middle" font-weight="700">${esc(p.i + 1)}</text>`;
    for (const [q, ed] of [
      [p.a, p.edgeL],
      [p.b, p.edgeR]
    ])
      if (ed === 'wall') {
        const [x, y] = T(q);
        s += `<rect x="${x - 4}" y="${y - 4}" width="8" height="8" fill="#888"/>`;
      }
  }
  return s + '</svg>';
}
export function openGlassView(id) {
  GVS.id = id;
  let d = document.getElementById('gvdlg');
  if (!d) {
    const w = openWindow({
      id: 'gvdlg',
      title: 'Чертёж стекла',
      size: 'xl',
      over: true,
      cls: 'gvwin',
      closeId: 'gvClose',
      actions: [{ n: 'Печать / PDF', id: 'gvPrint', pri: true, a: printGlass }],
      body: '<div id="gvBody" class="gvbody"></div>'
    });
    d = w.el;
    w.el.querySelector('.win-sub').id = 'gvTitle';
  }
  d.hidden = false;
  renderGlassView();
}
function renderGlassView() {
  const e = byId(GVS.id);
  const body = document.getElementById('gvBody');
  if (!e || !body) return;
  const R = glassCalcOf(e);
  const c = R.c;
  const G = GL_KIND[c.gk] || GL_KIND.clear;
  document.getElementById('gvTitle').textContent =
    `${GL_USE[c.use]} · ${GL_SYS[c.sys]} · ${GL_T[c.t] || c.t + ' мм'}, ${G.n.toLowerCase()}`;
  const rr = R.rules;
  const cards = R.panels
    .map(
      p =>
        `<div class="gvcard${p.temper.film ? ' film' : ''}"><div class="gvct">${esc(p.i + 1)}. ${esc(p.kind === 'door' ? 'Дверь — ' + (GL_DOOR[(p.door || {}).type] || '').toLowerCase() : 'Глухая панель')}</div>${panelSvg(p, c.t)}<div class="hint">${gvMm(p.w)}×${gvMm(p.h)} мм · ${gvRu(p.m, 1)} кг · ${p.temper.film ? '<b class="bad">не закаливается — бронеплёнка</b>' : /Триплекс/.test(GL_T[c.t] || '') ? 'триплекс' : 'закалка'} · отверстий ${p.holes.length}, вырезов ${p.notches.length}</div></div>`
    )
    .join('');
  const items = R.items
    .map(it => `<tr><td>${esc(it.n)}</td><td>${esc(it.u === 'шт' ? it.q : gvRu(it.q, 2))} ${esc(it.u)}</td></tr>`)
    .join('');
  const loads = R.loads.map(([a, b]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join('');
  const iss = R.issues.length
    ? R.issues.map(([l, m]) => `<li class="${l}">${esc(m)}</li>`).join('')
    : '<li class="ok">Замечаний нет</li>';
  body.innerHTML = `<div class="gvtop"><section><h4>План</h4>${runSvg(R)}</section><section><h4>Итого</h4><dl><dt>Панелей</dt><dd>${R.panels.length}</dd><dt>Стекло</dt><dd>${gvRu(R.area, 2)} м² · ${R.mass.toFixed(0)} кг</dd><dt>Кромка (полировка)</dt><dd>${gvRu(R.edges, 1)} м</dd><dt>Отверстий / вырезов</dt><dd>${R.panels.reduce((a, p) => a + p.holes.length, 0)} / ${R.panels.reduce((a, p) => a + p.notches.length, 0)}</dd></dl>
  <h4>Правила обработки для ${esc(c.t)} мм</h4><ul class="gvrules"><li>Закалка: от ${TEMP_MIN[0]}×${TEMP_MIN[1]} мм, с отверстиями и вырезами — от ${TEMP_MIN_HOLES[0]}×${TEMP_MIN_HOLES[1]} мм; стороны не уже 1:10. Меньше — бронеплёнка или триплекс.</li><li>Отверстие: Ø не меньше ${rr.dMin} мм и не больше 1/3 узкой стороны.</li><li>От кромки до отверстия — не меньше ${rr.edge} мм, между отверстиями — ${rr.between} мм, от угла — ${Math.round(rr.corner)} мм.</li><li>Внутренние углы вырезов — радиус не меньше ${gvRu(rr.notchR, 1)} мм.</li><li>Масса стекла ${esc(c.t)} мм — ${(2.5 * c.t).toFixed(0)} кг/м².</li></ul></section></div>
  <section><h4>Панели</h4><div class="gvcards">${cards}</div><p class="hint">Отверстия: Ø · X от левой кромки / Y от низа. Размеры уточняются по замеру и по каталогу выбранной фурнитуры.</p></section>
  <div class="gvtop"><section><h4>Фурнитура и профили</h4><table class="gvtbl">${items}</table></section><section><h4>Нагрузки</h4><table class="gvtbl">${loads || '<tr><td>—</td></tr>'}</table><h4>Проверки</h4><ul class="gviss">${iss}</ul></section></div>`;
}
function printGlass() {
  const body = document.getElementById('gvBody');
  if (!body) return;
  const html = `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>Чертёж стекла</title><style>${paperCss(/\.gv/)}body{font:12px system-ui,sans-serif;margin:10mm;background:#fff}@page{size:A3 landscape;margin:10mm}</style></head><body><h2>${esc(document.getElementById('gvTitle').textContent)}</h2><div class="gvbody">${body.innerHTML}</div></body></html>`;
  let f = document.getElementById('gvPrintFrame');
  if (f) f.remove();
  f = document.createElement('iframe');
  f.id = 'gvPrintFrame';
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0';
  document.body.appendChild(f);
  f.srcdoc = html;
  f.onload = () => {
    try {
      f.contentWindow.focus();
      f.contentWindow.print();
    } catch (err) {
      log('Печать недоступна в этом окне', true);
    }
  };
}

