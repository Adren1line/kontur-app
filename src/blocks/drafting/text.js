/**
 * blocks/drafting/text
 *
 * Text: fonts, annotative height, multi-line layout, in-place editor, the TEXT command.
 */
import { S, docFont, ensureLayer, newAnnoRot, textStyle, view } from '../../core/document.js';
import { measureCtx } from '../../core/entity-geometry.js';
import { $, C, D2R, cin, ctx } from '../../core/env.js';
import {
  FONT_GROUPS,
  FONT_REG,
  FONT_WEIGHTS,
  ensureFont,
  fontCss,
  fontInstalled,
  fontKeepsLook,
  fontShown,
  fontWeight
} from '../../core/fonts.js';
import { P, add, clamp, fmt, nAng, rotP } from '../../core/geom.js';
import { addEnt, changed, pushUndo } from '../../core/history.js';
import { commandsState, endCmd } from '../commands/index.js';
import { esc, escNum } from '../uikit/index.js';
import { cadKeep, dirty, w2s } from '../view2d/index.js';

/* ---------- text: fonts, annotative paper height, multi-line, in-place editor ---------- */
/** Names of all fonts that a text may use: the built-in one, the standard Windows ones, the older ones (core/fonts.js). */
export const FONTS = FONT_REG.map(f => f.name);
/** Name of a font for a list: with a note when the browser does not find it in the system. */
export const fontLabel = f => (fontInstalled(f) ? fontShown(f) : `${f} (не найден в системе)`);
/** Options of a font select (grouped by the register); cur — the chosen font. */
export function fontOptions(cur) {
  return FONT_GROUPS.map(
    ([k, n]) =>
      `<optgroup label="${esc(n)}">${FONT_REG.filter(f => f.kind === k)
        .map(
          f =>
            `<option value="${esc(f.name)}" ${f.name === cur ? 'selected' : ''} style="font-family:'${esc(f.name)}'">${esc(fontLabel(f.name))}</option>`
        )
        .join('')}</optgroup>`
  ).join('');
}
/** Options of a weight select; cur — the chosen weight. */
export const weightOptions = cur =>
  FONT_WEIGHTS.map(([w, n]) => `<option value="${escNum(w)}" ${w === cur ? 'selected' : ''}>${esc(n)}</option>`).join(
    ''
  );
export const SCALES = [1, 2, 5, 10, 20, 25, 50, 75, 100, 200];
export const tH = e => (e.anno ? (e.ph || 3.5) * ((S.x && S.x.ascale) || 50) : e.h);
/** CSS font of a text at px pixels: its font (else the font of the document), weight (wt, else bold) and slant. */
export function tFont(e, px) {
  const f = e.font || docFont();
  ensureFont(f, fontWeight(e), !!e.ital);
  return fontCss({ font: f, wt: fontWeight(e), ital: e.ital }, px);
}
const tLines = e => String(e.s ?? '').split('\n');
function tMeasure(e) {
  const h = tH(e);
  measureCtx.font = tFont(e, 100);
  const ws = tLines(e).map(l => ((measureCtx.measureText(l).width * h) / 100) * (e.wf || 1));
  return { h, ws, w: Math.max(1, ...ws), ls: (e.ls || 1.35) * h, n: ws.length };
}
/** Properties panel of a text (XT.text.panel): its string. */
export function textPanel(e) {
  return `<dt>Текст</dt><dd style="text-align:left;white-space:pre-wrap;font-family:var(--f-ui)">${esc(e.s)}</dd>`;
}
export function textBoxE(e) {
  const m = tMeasure(e),
    r = e.rot || 0;
  const x0 = e.align === 'center' ? -m.w / 2 : e.align === 'right' ? -m.w : 0;
  const yb = -(m.n - 1) * m.ls - 0.25 * m.h;
  return [P(x0, yb), P(x0 + m.w, yb), P(x0 + m.w, m.h), P(x0, m.h)].map(q => rotP(add(e.p, q), e.p, r));
}
export function drawTextE(e, col, o) {
  const m = tMeasure(e);
  const px = m.h * view.k;
  const a = w2s(e.p);
  ctx.save();
  ctx.translate(a.x, a.y);
  ctx.rotate(-(e.rot || 0));
  if (e.bg && px >= 2) {
    const x0 = (e.align === 'center' ? -m.w / 2 : e.align === 'right' ? -m.w : 0) * view.k;
    ctx.fillStyle = C.canvas;
    ctx.fillRect(x0 - px * 0.2, -px * 1.1, m.w * view.k + px * 0.4, ((m.n - 1) * m.ls + m.h * 1.35) * view.k);
  }
  ctx.fillStyle = col;
  if (px < 4) {
    ctx.globalAlpha *= 0.45;
    m.ws.forEach((w, i) => {
      const x0 = e.align === 'center' ? -w / 2 : e.align === 'right' ? -w : 0;
      ctx.fillRect(x0 * view.k, -px + i * m.ls * view.k, Math.max(1, w * view.k), Math.max(1, px * 0.7));
    });
  } else {
    cadKeep.on = fontKeepsLook(e.font || docFont());
    ctx.font = tFont(e, px);
    ctx.textAlign = e.align || 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.scale(e.wf || 1, 1);
    tLines(e).forEach((l, i) => ctx.fillText(l, 0, i * m.ls * view.k));
    cadKeep.on = false;
  }
  ctx.restore();
}
export function textEditor(o) {
  const ed = $('#tedit');
  const st = o.e ? { ...o.e } : { ...textStyle(), s: '', rot: newAnnoRot() };
  st.font = st.font || docFont();
  st.wt = fontWeight(st);
  const at = o.e ? o.e.p : o.p;
  const s = w2s(at);
  ed.innerHTML = `<div class="tbar"><select id="teFont" title="Шрифт">${fontOptions(st.font)}</select><select id="teWt" title="Начертание (насыщенность)">${weightOptions(st.wt)}</select>
    <select id="teMode" title="Высота задаётся"><option value="1" ${st.anno ? 'selected' : ''}>мм на листе</option><option value="0" ${st.anno ? '' : 'selected'}>мм в модели</option></select><input id="teH" type="number" step="0.5" value="${esc(st.anno ? st.ph : fmt(st.h))}" title="Высота" style="width:62px">
    <button data-tb="bold" class="${st.wt >= 600 ? 'on' : ''}" title="Жирный (Bold / Regular)"><b>Ж</b></button><button data-tb="ital" class="${st.ital ? 'on' : ''}" title="Курсив"><i>К</i></button>
    ${['left', 'center', 'right'].map(a => `<button data-al="${a}" class="${(st.align || 'left') === a ? 'on' : ''}" title="Выравнивание">${a === 'left' ? '⯇' : a === 'center' ? '≡' : '⯈'}</button>`).join('')}
    <input id="teR" type="number" value="${fmt(nAng(st.rot || 0) / D2R)}" title="Поворот, °" style="width:50px"><input id="teW" type="number" step="0.05" value="${esc(st.wf || 1)}" title="Сжатие по ширине" style="width:52px"><button data-tb="bg" class="${st.bg ? 'on' : ''}" title="Маскировка фона">▭</button><button id="teOk" class="ok">Готово</button></div>
    <textarea id="teTx" rows="3" spellcheck="false" placeholder="Текст · Enter — новая строка · Ctrl+Enter — готово · Esc — отмена">${esc(st.s || '')}</textarea>`;
  ed.hidden = false;
  const pw = $('#pw').getBoundingClientRect();
  ed.style.left = clamp(s.x, 4, pw.width - 360) + 'px';
  ed.style.top = clamp(s.y + 8, 4, pw.height - 120) + 'px';
  const tx = $('#teTx');
  const css = () => {
    ensureFont(st.font, st.wt, !!st.ital);
    tx.style.fontFamily = `"${st.font}", ${(FONT_REG.find(f => f.name === st.font) || {}).fb || 'system-ui, sans-serif'}`;
    tx.style.fontWeight = st.wt;
    tx.style.fontStyle = st.ital ? 'italic' : 'normal';
    tx.style.textAlign = st.align;
    tx.style.fontSize = clamp((st.anno ? st.ph * (S.x.ascale || 50) : st.h) * view.k, 13, 34) + 'px';
  };
  css();
  $('#teFont').onchange = e => {
    st.font = e.target.value;
    css();
  };
  $('#teWt').onchange = e => {
    st.wt = +e.target.value || 400;
    ed.querySelector('[data-tb="bold"]').classList.toggle('on', st.wt >= 600);
    css();
  };
  $('#teMode').onchange = e => {
    const an = e.target.value === '1';
    if (an !== st.anno) {
      const h = tH(st);
      st.anno = an;
      if (an) st.ph = Math.round((h / (S.x.ascale || 50)) * 10) / 10;
      else st.h = Math.round(h);
      $('#teH').value = an ? st.ph : st.h;
    }
    css();
  };
  $('#teH').onchange = e => {
    const v = parseFloat(e.target.value);
    if (v > 0) {
      if (st.anno) st.ph = v;
      else st.h = v;
    }
    css();
  };
  $('#teR').onchange = e => {
    st.rot = (parseFloat(e.target.value) || 0) * D2R;
  };
  $('#teW').onchange = e => {
    st.wf = Math.max(0.3, parseFloat(e.target.value) || 1);
  };
  ed.querySelectorAll('[data-tb]').forEach(
    b =>
      (b.onclick = () => {
        if (b.dataset.tb === 'bold') {
          st.wt = st.wt >= 600 ? 400 : 700;
          $('#teWt').value = FONT_WEIGHTS.some(w => w[0] === st.wt) ? st.wt : 400;
          b.classList.toggle('on', st.wt >= 600);
        } else {
          st[b.dataset.tb] = !st[b.dataset.tb];
          b.classList.toggle('on', st[b.dataset.tb]);
        }
        css();
      })
  );
  ed.querySelectorAll('[data-al]').forEach(
    b =>
      (b.onclick = () => {
        st.align = b.dataset.al;
        ed.querySelectorAll('[data-al]').forEach(x => x.classList.toggle('on', x === b));
        css();
      })
  );
  const done = ok => {
    ed.hidden = true;
    if (ok) {
      st.s = tx.value.replace(/\s+$/, '');
      if (st.s) {
        const keep = {
          font: st.font,
          anno: st.anno,
          ph: st.ph,
          h: st.h,
          wt: st.wt,
          bold: st.wt >= 600,
          ital: st.ital,
          align: st.align,
          wf: st.wf,
          ls: st.ls,
          bg: st.bg
        };
        if (o.e) {
          pushUndo();
          Object.assign(o.e, keep, { s: st.s, rot: st.rot });
          changed();
        } else addEnt({ type: 'text', p: at, s: st.s, rot: st.rot || 0, ...keep, layer: ensureLayer('Текст') });
      }
    }
    if (o.after) o.after(ok);
    cin.focus({ preventScroll: true });
    dirty();
  };
  $('#teOk').onclick = () => done(true);
  tx.onkeydown = e => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      done(true);
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      done(false);
    }
  };
  setTimeout(() => {
    tx.focus();
    tx.setSelectionRange(tx.value.length, tx.value.length);
  }, 10);
}
export function mkText() {
  let open = false;
  const c = {
    name: 'text',
    base: () => null,
    prompt: () =>
      open
        ? 'Введите текст в редакторе (Ctrl+Enter — готово):'
        : 'Точка вставки текста (левый нижний угол первой строки):',
    onPoint(p) {
      if (open) return;
      open = true;
      textEditor({
        p,
        after: () => {
          if (commandsState.cmd === c) endCmd();
        }
      });
    },
    onEnter: () => (open ? undefined : 'end'),
    cleanup() {
      $('#tedit').hidden = true;
    }
  };
  return c;
}
