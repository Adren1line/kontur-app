/**
 * blocks/mep/mepm-riser-ui
 *
 * The panels of a riser taken in the MEP mode (mepm-riser.js): the card of the whole riser and of its part on the right (mepm-ui.js puts it in place of the
 * card of a part), the panel of the actions at it, and what their buttons and fields do (`data-rs` — a button, `data-rsf` — a field).
 */
import { esc, escNum } from '../uikit/index.js';
import { MEPM } from './index.js';
import {
  MEPR,
  mepmRiser,
  mepmRiserBack,
  mepmRiserCanBack,
  mepmRiserField,
  mepmRiserNudge,
  mepmRiserR,
  mepmRiserSet,
  mepmRiserStep,
  mepmRiserTorn,
  mepmRiserWhole
} from './mepm-riser.js';

/** Marks a string that is ready markup (its pieces are escaped where it is built), for the HTML lint. */
const rsHtml = s => s;
/** A row of the card: the label and a number field f with the value v (0,01). */
const rsNum = (label, f, v, tip) =>
  `<div class="mepm-row"><span>${esc(label)}</span><input type="number" step="any" data-rsf="${esc(f)}" value="${escNum(Math.round(v * 100) / 100)}" aria-label="${esc(label)}" title="${esc(tip || label)}"></div>`;
/** A row of the card with a list f: opts — [[value, name]], v — the chosen one. */
const rsSel = (label, f, opts, v) =>
  `<div class="mepm-row"><span>${esc(label)}</span><select data-rsf="${esc(f)}" aria-label="${esc(label)}">` +
  opts
    .map(([k, n]) => `<option value="${esc(k)}" ${String(k) === String(v) ? 'selected' : ''}>${esc(n)}</option>`)
    .join('') +
  '</select></div>';
/** The branches the last edit has parted, with «Вернуть». */
export function mepmRiserTornHTML() {
  const T = mepmRiserTorn();
  if (!T.length) return '';
  return rsHtml(
    '<div class="mepm-card" id="mepmTorn">' +
      T.map(t => `<div class="mepm-note bad">Ветка «${esc(t.n)}» отстыкована: ${esc(t.why)}</div>`).join('') +
      (mepmRiserCanBack()
        ? '<div class="mepm-btns"><button data-rs="back" class="pri" title="Отменить последнюю правку стояка">Вернуть</button></div>'
        : '') +
      '</div>'
  );
}
/** The card of the riser taken: of the whole of it, or of its part (the height, the angle, the side, the diameter). '' — not a part that has settings. */
export function mepmRiserHTML() {
  const e = mepmRiser();
  if (!e || MEPM.ro || !MEPM.ed.sel.length) return '';
  const R = mepmRiserR(e),
    c = e.cfg;
  if (mepmRiserWhole()) {
    const a = R.axis(e),
      n = R.of(e).length;
    return rsHtml(
      `<div class="mepm-h">Стояк «${esc(e.name)}»</div>` +
        (n > 1
          ? `<div class="mepm-row"><span>Поворачивать</span><span class="mepm-seg" role="group" aria-label="Какие этажи поворачивать"><button data-rs="all" class="${MEPR.all ? 'on' : ''}" title="Повернуть стояк на всех этажах (${escNum(n)})">Весь стояк</button><button data-rs="one" class="${MEPR.all ? '' : 'on'}" title="Повернуть тройники только этого этажа">Этот этаж</button></span></div>`
          : '') +
        rsNum('Поворот, °', 'turn', +c.turn || 0, 'Против часовой стрелки, если смотреть сверху') +
        rsNum('X, мм', 'x', a[0]) +
        rsNum('Y, мм', 'y', a[1]) +
        (c.y > 0
          ? rsNum('От стены до оси, мм', 'wall', c.y, `Хомут серии помещается от ${Math.round(R.gap())} мм`)
          : '') +
        `<div class="mepm-row"><span>Сдвиг, мм</span><select data-rsf="step" aria-label="Шаг сдвига, мм">` +
        [10, 50, 100]
          .map(v => `<option value="${escNum(v)}" ${v === MEPR.step ? 'selected' : ''}>${escNum(v)}</option>`)
          .join('') +
        `</select></div><div class="mepm-btns"><button data-rs="mv:-1:0" title="Влево на экране (←)">←</button><button data-rs="mv:0:1" title="От себя (↑)">↑</button><button data-rs="mv:0:-1" title="К себе (↓)">↓</button><button data-rs="mv:1:0" title="Вправо на экране (→)">→</button></div>` +
        rsNum('Верх, мм от пола', 'top', +c.top || 0) +
        rsNum('Низ, мм от пола', 'zb', +c.zb || 0) +
        rsNum('Ревизия, мм (0 — нет)', 'rev', +c.rev || 0) +
        '<div class="mepm-btns"><button data-c="rstee" class="pri" title="Щёлкните по трубе стояка на нужной высоте">+ Тройник</button></div>' +
        '<div class="mepm-note">Ещё щелчок по детали — выбрать её. Кольцо — повернуть, квадрат на полу — перенести.</div>'
    );
  }
  const id = MEPM.ed.sel.length === 1 ? MEPM.ed.sel[0] : null,
    G = id ? R.part(e, id) : null;
  if (!G) return '';
  const T = G.k === 'tee' ? c.tees[G.i] : null;
  const nm = {
    tee: G.ids && G.ids.length > 1 ? 'Крестовина стояка' : 'Тройник стояка',
    rev: 'Ревизия стояка',
    foot: 'Выпуск стояка',
    cap: 'Заглушка стояка',
    top: 'Верх стояка',
    zb: 'Низ стояка'
  }[G.k];
  const updn =
    G.z != null && G.k !== 'foot'
      ? '<div class="mepm-btns"><button data-rsz="-50" title="Ниже на 50 мм (↓)">▼ 50</button><button data-rsz="50" title="Выше на 50 мм (↑)">▲ 50</button></div>'
      : '';
  return rsHtml(
    `<div class="mepm-h">${esc(nm)}</div>` +
      (G.z != null && G.k !== 'foot'
        ? rsNum(T ? 'Высота оси отвода, мм' : G.k === 'rev' ? 'Высота, мм' : 'Отметка от пола, мм', 'p.z', G.z) + updn
        : '') +
      (G.a != null ? rsNum('Поворот от стены, °', 'p.a', G.a, '0 — от стены, 90 — влево, −90 — вправо') : '') +
      (T
        ? rsSel('Сторона', 'p.dir', R.dirs(T), T.dir) +
          rsSel(
            'Угол тройника',
            'p.ang',
            [
              [45, '45° + отвод'],
              [90, '87,5°']
            ],
            T.ang == 45 ? 45 : 90
          ) +
          rsSel(
            'Отвод',
            'p.dn',
            [
              [50, 'DN50'],
              [110, 'DN110']
            ],
            T.dn
          )
        : '') +
      '<div class="mepm-btns"><button data-rs="whole">Весь стояк</button></div>'
  );
}
/** The panel of the actions at the riser taken: turn — the buttons of the turn (mepmTurnBtns), icon(command, name, icon) — an icon button of the panel. */
export function mepmRiserFloatHTML(turn, icon) {
  const e = mepmRiser();
  if (!e) return '';
  if (mepmRiserWhole())
    return rsHtml(
      `<span class="mepm-fn">${esc(e.name)}</span>` +
        turn +
        `<i></i><button data-c="rstee" title="Щёлкните по трубе стояка на нужной высоте">+ Тройник</button>`
    );
  const G = mepmRiserR(e).part(e, MEPM.ed.sel[0]);
  if (!G || MEPM.ed.sel.length > 1) return '<button data-rs="whole">Весь стояк</button>';
  return rsHtml(
    (G.a != null ? turn + '<i></i>' : '') +
      '<button data-rs="whole">Весь стояк</button>' +
      (G.k === 'top' || G.k === 'zb' ? '' : icon('del', 'Удалить (Delete)'))
  );
}
/** A button of the panels of the riser: b — its data-rs. */
export function mepmRiserBtn(b, refresh) {
  if (b === 'back') return mepmRiserBack();
  if (b === 'all' || b === 'one') MEPR.all = b === 'all';
  const e = mepmRiser();
  if (b === 'whole' && e) {
    MEPR.whole = true;
    MEPM.ed.sel = e.parts.map(p => p.id);
  }
  const m = /^mv:(-?\d):(-?\d)$/.exec(b);
  return m ? mepmRiserStep(+m[1], +m[2]) : refresh();
}
/** A field of the panels of the riser: f — its data-rsf, v — the text. */
export function mepmRiserInput(f, v) {
  const n = +String(v).replace(',', '.');
  if (f === 'step') return void (MEPR.step = n);
  if (!f.startsWith('p.')) return mepmRiserField(f, n);
  const id = MEPM.ed.sel[0],
    k = f.slice(2);
  if (k !== 'z') return mepmRiserSet(id, k, k === 'dir' ? v : n);
  const G = mepmRiserR(mepmRiser()).part(mepmRiser(), id);
  return mepmRiserNudge(id, n - G.z);
}
