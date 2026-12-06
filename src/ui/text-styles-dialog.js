/**
 * ui/text-styles-dialog.js
 *
 * The window «Стили текста и размеров» (Настройки → Текст и размеры; also from the sheet menu and the panel of the
 * dimension): the default style of new texts (S.x.textStyle), the style of dimensions (S.x.dimStyle) and the list of fonts,
 * with a live sample drawn by the same functions as the plan (dimGeom, dimEndPrims). Every change goes straight into the
 * document in its own undo step. A single text or dimension may differ — in the panel of the element.
 */
import { fontOptions, projectFontSet, styleSet, stylesReset, weightOptions } from '../blocks/drafting/index.js';
import { esc, escNum, openWindow } from '../blocks/uikit/index.js';
import { dirty } from '../blocks/view2d/index.js';
import { SHT } from '../blocks/views/index.js';
import { DIM_ENDS, S, dimStyle, docFont, textStyle, uiHooks } from '../core/document.js';
import { dimEndPrims, dimGeom } from '../core/entity-geometry.js';
import { FONT_ARCH_PENDING, FONT_DEFAULT, FONT_GROUPS, FONT_REG, fontCss, fontInstalled } from '../core/fonts.js';
import { changed, pushUndo } from '../core/history.js';

/** Sample strings of the window. */
const TS_SAMPLE = 'Съешь ещё этих мягких булок\nAbc 0123456789 ⌀ 12,5 м²';
const TS_PX = 4; // px per paper millimetre in the samples

/** SVG of the sample dimension by the current style of the document (the same geometry and endings as on the plan). */
export function dimSampleSvg() {
  const st = dimStyle();
  const probe = dimGeom({ type: 'dim', kind: 'al', a: { x: 0, y: 0 }, b: { x: 1000, y: 0 }, loc: { x: 0, y: 0 } });
  const ak = probe.D.th / (st.th || 1) || 1; // model mm per paper mm
  const L = 75 * ak;
  const e = { type: 'dim', kind: 'al', a: { x: 0, y: 0 }, b: { x: L, y: 0 }, loc: { x: 0, y: 11 * ak } };
  const g = dimGeom(e);
  const k = TS_PX / ak,
    tsX = p => Number((28 + p.x * k).toFixed(2)),
    tsY = p => Number((66 - p.y * k).toFixed(2));
  let o = `<line x1="${tsX({ x: -4 * ak, y: 0 })}" y1="${tsY({ x: 0, y: 0 })}" x2="${tsX({ x: L + 4 * ak, y: 0 })}" y2="${tsY({ x: 0, y: 0 })}" stroke="#999" stroke-width="3"/>`;
  for (const [a, b] of g.segs)
    o += `<line x1="${tsX(a)}" y1="${tsY(a)}" x2="${tsX(b)}" y2="${tsY(b)}" stroke="currentColor" stroke-width="1"/>`;
  for (const q of dimEndPrims(g)) {
    if (q.t === 's')
      o += `<line x1="${tsX(q.a)}" y1="${tsY(q.a)}" x2="${tsX(q.b)}" y2="${tsY(q.b)}" stroke="currentColor" stroke-width="1.6"/>`;
    else if (q.t === 'poly')
      o += `<polygon points="${q.pts.map(p => `${tsX(p)},${tsY(p)}`).join(' ')}" fill="currentColor"/>`;
    else o += `<circle cx="${tsX(q.c)}" cy="${tsY(q.c)}" r="${(q.r * k).toFixed(2)}" fill="currentColor"/>`;
  }
  const f = fontCss(g.D.st, (g.D.th * k).toFixed(2));
  o += `<text x="${tsX(g.tp)}" y="${tsY(g.tp)}" text-anchor="middle" style="font:${esc(f)}" fill="currentColor">${esc(g.txt)}</text>`;
  return `<svg class="ts-dim" viewBox="0 0 ${Math.round(L * k + 56)} 84" width="${Math.round(L * k + 56)}" height="84" role="img" aria-label="Образец размера" style="color:var(--text,#222);max-width:100%">${tsRaw(o)}</svg>`;
}
/** HTML of the sample text by the default text style. */
export function textSampleHtml() {
  const t = textStyle(),
    ak = t.anno ? (S.x && S.x.ascale) || 50 : 1,
    h = t.anno ? t.ph : t.h / ak;
  const css = `font:${t.ital ? 'italic ' : ''}${t.wt} ${(h * TS_PX).toFixed(1)}px ${esc(fontCss(t, h * TS_PX).replace(/^.*?px /, ''))};line-height:${t.ls};text-align:${t.align};transform:scaleX(${t.wf || 1});transform-origin:${t.align === 'right' ? 'right' : t.align === 'center' ? 'center' : 'left'} top;white-space:pre`;
  return `<div class="ts-text" style="${tsRaw(css)}">${esc(TS_SAMPLE)}</div>`;
}
/** Markup that is already escaped (the lint of templates knows this name). */
const tsRaw = h => h;
/** Select of the window (all texts escaped): key, [value, name] list, current value. */
const tsSel = (key, items, cur) =>
  `<select data-ts="${esc(key)}">${items.map(([v, n]) => `<option value="${esc(v)}" ${String(v) === String(cur) ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
/** Number input of the window: key, value, step. */
const tsNum = (key, v, step = '0.1') =>
  `<input type="number" step="${escNum(step)}" min="0" data-ts="${esc(key)}" value="${escNum(v, '')}">`;
/** Checkbox of the window: key, state. */
const tsChk = (key, v) => `<input type="checkbox" data-ts="${esc(key)}" ${v ? 'checked' : ''}>`;
/** Labelled control of the window (the control is already escaped markup). */
const tsFl = (n, ctl) => `<label class="fl">${esc(n)}${tsRaw(ctl)}</label>`;
/** Form of the tab «Текст». */
function tsTextForm() {
  const t = textStyle();
  return `<div class="win-form two">
  <label class="fl">Шрифт<select data-ts="text:font">${fontOptions(t.font)}</select></label>
  <label class="fl">Начертание<select data-ts="text:wt">${weightOptions(t.wt)}</select></label>
  ${tsFl('Курсив', tsChk('text:ital', t.ital))}
  ${tsFl(
    'Высота',
    tsSel(
      'text:anno',
      [
        ['1', 'мм на листе (с масштабом)'],
        ['0', 'мм в модели']
      ],
      t.anno ? '1' : '0'
    )
  )}
  ${t.anno ? tsFl('Высота на листе, мм', tsNum('text:ph', t.ph)) : tsFl('Высота в модели, мм', tsNum('text:h', t.h, '10'))}
  ${tsFl('Коэффициент ширины', tsNum('text:wf', t.wf, '0.05'))}
  ${tsFl('Межстрочный интервал', tsNum('text:ls', t.ls, '0.05'))}
  ${tsFl(
    'Выравнивание',
    tsSel(
      'text:align',
      [
        ['left', 'влево'],
        ['center', 'по центру'],
        ['right', 'вправо']
      ],
      t.align
    )
  )}
  ${tsFl('Маскировка фона', tsChk('text:bg', t.bg))}
  <p class="hint" style="grid-column:1/-1">Стиль по умолчанию для новых текстов. У отдельного текста любое из этих свойств меняется в его свойствах и в редакторе текста; уже поставленные тексты не меняются.</p>
  </div>`;
}
/** Form of the tab «Размеры». */
function tsDimForm() {
  const d = dimStyle();
  return `<div class="win-form two">
  ${tsFl('Окончание размерной линии', tsSel('dim:end', Object.entries(DIM_ENDS), d.end))}
  ${tsFl('Размер окончания, мм', tsNum('dim:tick', d.tick))}
  ${tsFl('Выступ размерной линии за выносные, мм', tsNum('dim:dle', d.dle))}
  ${tsFl('Выступ выносной линии за размерную, мм', tsNum('dim:ext', d.ext))}
  ${tsFl('Отступ выносной линии от объекта, мм', tsNum('dim:gap', d.gap))}
  ${tsFl(
    'Положение текста',
    tsSel(
      'dim:pos',
      [
        ['above', 'над линией'],
        ['break', 'в разрыве линии']
      ],
      d.pos
    )
  )}
  <label class="fl">Шрифт<select data-ts="dim:font">${fontOptions(d.font)}</select></label>
  <label class="fl">Начертание<select data-ts="dim:wt">${weightOptions(+d.wt)}</select></label>
  ${tsFl('Курсив', tsChk('dim:ital', d.ital))}
  ${tsFl('Высота текста на листе, мм', tsNum('dim:th', d.th))}
  ${tsFl('Отступ текста от линии, мм', tsNum('dim:tgap', d.tgap))}
  ${tsFl(
    'Точность',
    tsSel(
      'dim:round',
      [0.1, 0.5, 1, 5, 10, 50].map(r => [r, r + ' мм']),
      +d.round
    )
  )}
  ${tsFl(
    'Единицы',
    tsSel(
      'dim:unit',
      ['мм', 'см', 'м'].map(u => [u, u]),
      d.unit
    )
  )}
  ${tsFl(
    'Разделитель',
    tsSel(
      'dim:sep',
      [
        [',', 'запятая (12,5)'],
        ['.', 'точка (12.5)']
      ],
      d.sep
    )
  )}
  <p class="hint" style="grid-column:1/-1">Размеры задаются в миллиметрах листа: в модели и в видах они умножаются на масштаб аннотаций (у вида — его масштаб или свой), поэтому на любом листе выглядят одинаково. У отдельного размера окончание, шрифт и положение текста меняются в его свойствах.</p>
  </div>`;
}
/** Tab «Шрифты»: the list with the state of every font and its sample. */
function tsFontsForm() {
  const rows = FONT_GROUPS.map(
    ([k, n]) =>
      `<tr><th colspan="3" style="text-align:left;padding-top:8px">${esc(n)}</th></tr>` +
      FONT_REG.filter(f => f.kind === k)
        .map(
          f =>
            `<tr><td>${esc(f.label || f.name)}</td><td class="hint">${f.kind === 'embedded' ? 'встроен, все начертания' : fontInstalled(f.name) ? 'найден в системе' : 'не найден в системе — подставится запасной'}</td><td style="font:400 14px ${esc(fontCss(f, 14).replace(/^.*?px /, ''))}">Аа Бб Ёё Abc 0123 ⌀ 12,5</td></tr>`
        )
        .join('')
  ).join('');
  const old = docFont() !== FONT_DEFAULT;
  return `<div class="win-form"><table class="ts-fonts" style="width:100%;border-collapse:collapse">${tsRaw(rows)}</table>
  ${FONT_ARCH_PENDING ? '' : '<p class="hint">«ГОСТ тип А / Б» — чертёжный шрифт по ГОСТ 2.304-81 (OpenGOST, лицензия SIL OFL): тип А — толщина линии h/14, тип Б — h/10; «Курсив» даёт наклон 75°, как в стандарте.</p>'}
  <p class="hint">Шрифты Windows не встроены в программу (лицензия): они работают, если установлены на компьютере, иначе берётся запасной шрифт.</p>
  ${old ? `<p class="hint">Шрифт этого проекта по умолчанию — ${esc(docFont())} (так проект выглядел раньше).</p><div class="btnrow"><button class="btn" id="tsMont">Сделать Montserrat шрифтом проекта</button></div>` : `<p class="hint">Шрифт проекта по умолчанию — ${esc(FONT_DEFAULT)}.</p>`}</div>`;
}
let tsTab = 'text';
let tsWin = null;
/** Opens the window «Стили текста и размеров». */
export function openTextStyles(which) {
  if (which === 'text' || which === 'dim' || which === 'fonts') tsTab = which;
  const win = openWindow({
    id: 'textStDlg',
    title: 'Стили текста и размеров',
    size: 'l',
    over: true,
    closeId: 'tsX',
    tabs: [
      { k: 'text', n: 'Текст' },
      { k: 'dim', n: 'Размеры' },
      { k: 'fonts', n: 'Шрифты' }
    ],
    tab: tsTab,
    onTab: (k, w) => {
      tsTab = k;
      tsFill(w);
    },
    body: '',
    footer: [
      {
        n: 'По умолчанию',
        id: 'tsReset',
        a: w => {
          pushUndo();
          stylesReset();
          tsTouch();
          tsFill(w);
        }
      },
      { n: 'Готово', id: 'tsOk', pri: true, a: w => w.close() }
    ]
  });
  tsWin = win;
  tsFill(win);
  return win;
}
/** Redraws the body of the window for the current tab. */
function tsFill(win) {
  const form = tsTab === 'text' ? tsTextForm() : tsTab === 'dim' ? tsDimForm() : tsFontsForm();
  win.setTab(tsTab);
  win.setBody(
    `<div class="ts-wrap" style="display:grid;gap:12px"><div class="ts-sample" style="border:1px solid var(--line,#ccc);border-radius:6px;padding:10px 12px;background:var(--panel2,transparent);overflow:auto"><div id="tsSample">${tsRaw(tsSampleHtml())}</div></div>${tsRaw(form)}</div>`
  );
  const d = win.el;
  d.querySelectorAll('[data-ts]').forEach(i => (i.onchange = () => tsPut(i, d)));
  const m = d.querySelector('#tsMont');
  if (m)
    m.onclick = () => {
      pushUndo();
      projectFontSet(2);
      tsTouch();
      tsFill(win);
    };
}
/** Sample of the current tab (text, dimension or nothing for the font list). */
const tsSampleHtml = () =>
  (tsTab === 'text' ? textSampleHtml() : tsTab === 'dim' ? dimSampleSvg() : '') +
  (tsTab === 'fonts' ? '<span class="hint">Образцы шрифтов — в таблице ниже</span>' : '');
/** Redraws what shows the styles: the plan, the sheets (their cache), the sample. */
function tsTouch() {
  if (SHT.ras) SHT.ras.clear();
  changed();
  dirty();
}
/** Writes the changed control of the form into the document. */
function tsPut(i, d) {
  const [grp, k] = i.dataset.ts.split(':');
  pushUndo();
  const raw = i.type === 'checkbox' ? i.checked : i.value;
  if (['ital', 'bg'].includes(k)) styleSet(grp, k, !!raw);
  else if (k === 'anno') styleSet(grp, 'anno', raw === '1');
  else if (['font', 'unit', 'sep', 'pos', 'end', 'align'].includes(k)) styleSet(grp, k, String(raw));
  else {
    const v = parseFloat(String(raw).replace(',', '.'));
    if (isFinite(v) && (v > 0 || k === 'gap' || k === 'ext' || k === 'dle' || k === 'tgap')) styleSet(grp, k, v);
  }
  tsTouch();
  const s = d.querySelector('#tsSample');
  if (s) s.innerHTML = tsSampleHtml();
  // the form of the text depends on the mode of the height
  if (k === 'anno' && tsWin) tsFill(tsWin);
}
uiHooks.dimStyle = () => openTextStyles('dim');
uiHooks.textStyles = openTextStyles;
