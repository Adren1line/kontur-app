/**
 * blocks/mep/mepm-ui
 *
 * The panels of the MEP mode over the main 3D window: the mepmBarDraw of the mode (the switch «Архитектура / Инженерия (MEP)», the system, what is shown, the
 * cut of the view, the variants «авто / вручную», «Готово»), the mepmBarDraw of the commands, the palette of the series on the left (the families, the DN, the
 * search), the settings of the selected part on the right (the article, DN, the angle, the length, the turn, the slope, the flow, the ports, a fastener),
 * the composition and the remarks of the assembly, the fasteners offered by the step, the hint with the field of the typed number. On a phone the mode is
 * view only: the palette, the commands and the fields are not built.
 */
import { asmPart, asmSummary, asmSys, asmSystems, asmVariantInfo } from '../assembly/index.js';
import { esc, escNum } from '../uikit/index.js';
import { V3 } from '../view3d/index.js';
import { MEPM, mepmAsm, mepmPartInfo, mepmSys } from './mepm-core.js';
import {
  MEPC,
  MEPED,
  MEPUI,
  MEP_WP,
  mepmArm,
  mepmCmd,
  mepmFixText,
  mepmPartLen,
  mepmPartSlope,
  mepmPartSwap,
  mepmPartTurn,
  mepmRiserGrip,
  mepmRiserNudge
} from './mepm-ed.js';
import { mepmDraw } from './mepm-view.js';

/** What the mode asks of its owner (mepm-mode.js fills it): exit(), show(v), scope(v), variant(v), fromAuto(). */
export const MEPACT = { exit() {}, show() {}, scope() {}, variant() {}, fromAuto() {}, system() {} };
const MEPUIS = { root: null, q: '', fam: 'elbow', hint: '' };
/** Marks a string that is ready markup (its pieces are escaped where it is built), for the HTML lint. */
const mepmHtml = s => s;
/** A number with the decimal comma. */
const mepmNum = (v, n = 1) => String(Math.round(v * 10 ** n) / 10 ** n).replace('.', ',');

const MEP_SHOW = [
  ['sys', 'Только система'],
  ['fix', 'Система + приборы'],
  ['all', 'Все системы'],
  ['str', 'С конструкциями']
];
const MEP_SCOPE = [
  ['room', 'помещение'],
  ['level', 'этаж'],
  ['house', 'дом']
];
const MEP_TOOLS = [
  ['sel', 'Выбор', 'Выбор деталей и активного порта'],
  ['line', 'Труба', 'Труба линией: от порта или точки до точки, программа нарежет трубы серии'],
  ['conn', 'Соединить', 'Соединить порт одной детали с портом другой'],
  ['disc', 'Разъединить', 'Разъединить соединённый порт'],
  ['move', 'Перенести', 'Перенести выбранные детали'],
  ['copy', 'Копировать', 'Копировать выбранные детали'],
  [
    'riser',
    'Стояк',
    'Стояк канализации через этажи: точка на полу, затем этажи «с … по …» или отметки (Enter — этот этаж) · СТОЯК'
  ],
  ['clamp', 'Крепление', 'Хомут на трубу: точка на трубе, шпилька до ближайшей стены или плиты'],
  ['dock', 'Состыковать', 'Состыковать свободные порты с выпусками приборов и стояком рядом (до 40 мм)'],
  ['del', 'Удалить', 'Удалить выбранные детали (Delete)']
];

/** The DN of a palette item: the diameters of its ports. */
const mepmDnOf = it => [...new Set(Object.values(it.dn || {}))];
/** The palette of the system filtered by the DN of the mode and the search text, by families: Map fit → items. */
function palItems(Y) {
  const q = MEPUIS.q.trim().toLowerCase();
  const by = new Map();
  for (const it of Y.palette ? Y.palette() : []) {
    if (q ? !(it.n + ' ' + (it.art || '')).toLowerCase().includes(q) : !mepmDnOf(it).includes(MEPM.dn)) continue;
    if (!by.has(it.fit)) by.set(it.fit, []);
    by.get(it.fit).push(it);
  }
  return by;
}
/** The palette (left): the series, the DN chips, the search, the families with their parts. */
function palHTML(Y) {
  const all = Y.palette ? Y.palette() : [];
  // the DN of the series: those it has pipes of
  const dns = [...new Set(all.filter(it => it.fit === 'pipe').flatMap(mepmDnOf))].sort((a, b) => a - b);
  // a series without the DN of the mode (the water after the sewer): its smallest pipe
  if (dns.length && !dns.includes(MEPM.dn)) MEPM.dn = dns[0];
  const by = palItems(Y);
  const T = MEPM.ed.tool;
  const fams = (Y.fams || [...by.keys()].map(k => [k, k])).filter(([k]) => by.has(k));
  if (!fams.some(([k]) => k === MEPUIS.fam) && fams.length) MEPUIS.fam = fams[0][0];
  return mepmHtml(
    `<div class="mepm-card"><div class="mepm-h">${esc(Y.n.split(' ')[0])} · серия</div><div class="mepm-ser">${esc(Y.ser || Y.n)}</div>` +
      `<div class="mepm-dns">${dns.map(d => `<button data-dn="${escNum(d)}" class="${d === MEPM.dn ? 'on' : ''}">DN${escNum(d)}</button>`).join('')}</div></div>` +
      `<input type="search" class="mepm-q" id="mepmQ" placeholder="название или артикул" value="${esc(MEPUIS.q)}" aria-label="Поиск детали">` +
      `<div class="mepm-fams">` +
      fams
        .map(([k, n]) => {
          const its = by.get(k),
            open = k === MEPUIS.fam || !!MEPUIS.q;
          return (
            `<div class="mepm-fam ${open ? 'open' : ''}"><button class="mepm-fh" data-fam="${esc(k)}"><span>${open ? '▾' : '▸'} ${esc(n)}</span><i>${its.length}</i></button>` +
            (open
              ? its
                  .map((it, i) => {
                    const on =
                      T &&
                      ((T.k === 'ins' && T.n === it.n) ||
                        (T.k === 'line' && it.fit === 'pipe' && T.d === mepmDnOf(it)[0]));
                    return `<button class="mepm-it ${on ? 'on' : ''}" data-it="${esc(k)}:${escNum(i)}" title="${esc(it.n)}"><span>${esc(it.n)}</span><i>${esc(it.art || (it.fit === 'pipe' ? 'линией' : ''))}</i></button>`;
                  })
                  .join('')
              : '') +
            `</div>`
          );
        })
        .join('') +
      `</div>`
  );
}
/**
 * The options of the replacement of a part (I — mepmPartInfo): its family of the same DN, then the parts of another DN in a group of their own (the
 * replacement puts the reducers of the series by itself).
 */
function mepmSwapOpts(I) {
  const opt = (f, i) => `<option value="${escNum(i)}" ${f.prm.rec === I.rec ? 'selected' : ''}>${esc(f.n)}</option>`;
  const same = I.family.map((f, i) => (f.other ? '' : opt(f, i))),
    other = I.family.map((f, i) => (f.other ? opt(f, i) : ''));
  return (
    same.join('') +
    (I.family.some(f => f.other)
      ? '<optgroup label="Другой DN — с переходом серии">' + other.join('') + '</optgroup>'
      : '')
  );
}
/** A row «label : value» of the property panel. */
const mepmRow = (l, v) => mepmHtml('<div class="mepm-row"><span>' + esc(l) + '</span><b>' + v + '</b></div>');
/** The panel of the selected part: its settings (the fields are not built in the view-only mode). */
function partHTML(Y, e, I) {
  const ro = MEPM.ro;
  const h = [];
  h.push(`<div class="mepm-h">${I.lock ? '[замок] ' : ''}${esc(I.name)}</div>`);
  if (I.lock) h.push(`<div class="mepm-note">Закреплена: никакая операция её не сдвинет</div>`);
  if (I.fix) {
    h.push(mepmRow('Крепление', esc(mepmFixText(I.fix))));
    if (I.fix.kind === 'wall' || I.fix.kind === 'ceil')
      h.push(mepmRow('От оси трубы до опоры', `${mepmNum(I.fix.t, 0)} мм`));
    h.push(mepmRow('Точки', 'на трубе и на ' + (I.fix.kind === 'ceil' ? 'плите' : 'стене')));
    if (!ro)
      h.push(
        `<div class="mepm-btns"><button data-turn="-15" title="Повернуть хомут вокруг трубы">↺ 15°</button><button data-turn="15" title="Повернуть хомут вокруг трубы">↻ 15°</button>` +
          `<button data-c="wallpt" title="Указать точку крепления на стене или плите">Точка на стене…</button>` +
          (I.fix.man
            ? `<button data-c="fixauto" title="Вернуть к ближайшей стене или плите">К ближайшей опоре</button>`
            : '') +
          mepmLockBtn(I) +
          `<button data-c="del">Удалить</button></div>`
      );
    return mepmHtml(h.join(''));
  }
  // a part of a riser: its handle (the height of a tee, the head, the foot) — the riser lays its parts out again
  const G = e.view === 'riser' ? mepmRiserGrip(e, I.id) : null;
  if (G && !ro) {
    const nm = G.tee != null ? 'Высота оси отвода' : G.k === 'top' ? 'Верх стояка' : 'Низ стояка';
    h.push(
      `<div class="mepm-row"><span>${esc(nm)}, мм</span><b>${escNum(Math.round(G.z))}</b></div>` +
        `<div class="mepm-btns"><button data-rsz="-50" title="Ниже на 50 мм">▼ 50</button><button data-rsz="50" title="Выше на 50 мм">▲ 50</button></div>`
    );
  }
  if (I.art) h.push(mepmRow('Изделие', `${esc(Y.ser ? Y.ser.replace(/^Poloplast /, '') : '')} ${esc(I.art)}`));
  if (I.dn) h.push(mepmRow('DN', esc(I.dn)));
  if (I.family.length > 1 && !ro) {
    h.push(
      '<div class="mepm-row"><span>' +
        (I.ang != null && !I.family.some(f => f.other) ? 'Угол' : 'Замена') +
        '</span><select data-f="swap" aria-label="Заменить деталь" title="Другой угол — на месте; другой DN — с переходом серии, цепочка не рвётся">' +
        mepmSwapOpts(I) +
        '</select></div>'
    );
  } else if (I.ang != null) h.push(mepmRow('Угол', `${mepmNum(I.ang)}°`));
  if (I.len != null) {
    h.push(
      ro
        ? mepmRow('Длина', `${mepmNum(I.len, 0)} мм`)
        : `<div class="mepm-row"><span>Длина, мм</span><input type="number" data-f="len" min="30" step="5" value="${Math.round(I.len)}" aria-label="Длина трубы, мм"></div>`
    );
    if (I.stock) h.push(mepmRow('Кусок', `из трубы ${I.stock} мм${I.cut ? ', обрезка по месту' : ''}`));
    if (!ro) h.push(mepmHoldHTML(I));
  }
  const R = I.run;
  // the slope and the flow of a gravity sewer: a system without the least slope (the water) has none
  if (R && Y.slopeMin) {
    if (R.vert) h.push(mepmRow('Участок', 'вертикальный'));
    else {
      const mn = Y.slopeMin ? Y.slopeMin(+String(I.dn).split(' ')[0]) : 0;
      const cls = R.i < -0.0005 ? 'bad' : R.i < mn - 0.0005 ? 'warn' : 'ok';
      h.push(
        ro
          ? mepmRow('Уклон', `${mepmNum(R.i * 1000)} мм/м (${mepmNum(R.i * 100, 2)} %)`)
          : `<div class="mepm-row"><span>Уклон</span><span class="mepm-slope ${esc(cls)}"><input type="number" data-f="slope" step="1" value="${escNum(Math.round(R.i * 10000) / 10)}" aria-label="Уклон участка">` +
              `<select data-f="slopeu" aria-label="Единица уклона"><option value="mm">мм/м</option><option value="pc">%</option></select></span></div>`
      );
      h.push(mepmRow('Наименьший уклон', `${mepmNum(mn * 1000)} мм/м`));
    }
    h.push(mepmRow('Поток', R.flow[0] === 'b' ? 'от раструба к гладкому концу →' : '→'));
    if (R.i < -0.0005 && !R.vert)
      h.push(`<div class="mepm-note bad">Контруклон: участок поднимается по ходу стока</div>`);
  }
  if (I.ports.length) {
    h.push(`<div class="mepm-sub">Порты</div>`);
    for (const q of I.ports) {
      const st = {
        free: 'свободен',
        linked: '',
        docked: '',
        closed: 'заглушён',
        bad: 'стык запрещён',
        via: 'нужен переход'
      }[q.state];
      h.push(
        `<div class="mepm-port ${esc(q.state)}"><span>${esc(q.id)} · ${esc(q.conn)}${esc(q.pd ? ' DN' + q.pd : '')}</span><b>${esc(q.to || st)}</b>` +
          (q.state === 'docked' && !ro
            ? `<button data-undock="${esc(q.id)}" title="Отстыковать от объекта">×</button>`
            : '') +
          `</div>`
      );
    }
  }
  const mine = MEPC.list.filter(c => c.part === I.id && c.sev !== 'info');
  for (const c of mine) h.push(`<div class="mepm-note ${esc(c.sev)}">${esc(c.msg)}</div>`);
  if (!ro)
    h.push(
      '<div class="mepm-btns">' +
        mepmTurnBtns('turn', 'Повернуть вокруг оси соединённого порта') +
        `<input type="number" data-f="turn" step="1" placeholder="угол°" aria-label="Поворот на угол, градусы"></div>` +
        '<div class="mepm-btns">' +
        mepmLockBtn(I) +
        `<button data-c="group" title="Выбрать всё соединённое">Связанное</button><button data-c="del">Удалить</button></div>`
    );
  return mepmHtml(h.join(''));
}
/** The buttons of the turn by 15° both ways, 45°, 90° and 180° (attr — the data attribute: 'turn' — the selected part, 'iturn' — the part being inserted). */
function mepmTurnBtns(attr, title) {
  const B = (d, n, k) =>
    '<button data-' +
    (attr === 'iturn' ? 'iturn' : 'turn') +
    `="${escNum(d)}" title="${esc(title)} (${esc(k)})">${esc(n)}</button>`;
  return B(-15, '↺ 15°', 'Shift+R') + B(15, '↻ 15°', 'R') + B(45, '45°', 'Q') + B(90, '90°', 'W') + B(180, '180°', 'F');
}
/** The button «Закрепить / Открепить» of the selected part (L). */
function mepmLockBtn(I) {
  return I.lock
    ? `<button data-c="unlock" class="on" title="Открепить деталь (L)">Открепить</button>`
    : `<button data-c="lock" title="Закрепить деталь: ни длина соседней трубы, ни перенос, ни поворот её не сдвинут (L)">Закрепить</button>`;
}
/** The choice of the end of a pipe that stays when its length changes: by the chain (the outlet of a fixture, the riser, a locked part) or by hand. */
function mepmHoldHTML(I) {
  const on = I.hold || '';
  const B = (v, n, t) =>
    `<button data-hold="${esc(v)}" class="${on === v ? 'on' : ''}" aria-pressed="${on === v ? 'true' : 'false'}" title="${esc(t)}">${esc(n)}</button>`;
  return (
    `<div class="mepm-row"><span>Держать конец</span><span class="mepm-seg" role="group" aria-label="Неподвижный конец при изменении длины">` +
    B('', 'авто', 'Неподвижен конец со стороны выпуска прибора, стояка или закреплённой детали') +
    B('a', 'a', 'Держать конец a: двигается конец b и всё, что за ним') +
    B('b', 'b', 'Держать конец b: двигается конец a и всё, что за ним') +
    `</span></div>` +
    (I.keep
      ? mepmRow('Неподвижен', `конец ${esc(I.keep.keep || '—')}${I.keep.why ? ' · ' + esc(I.keep.why) : ''}`)
      : '')
  );
}
/** The card of the part being inserted: its turn about the axis of the port. */
function mepmInsHTML(T) {
  return (
    `<div class="mepm-h">Вставка: ${esc(T.n || '')}</div>` +
    mepmRow('Поворот вокруг оси порта', `${mepmNum(MEPM.ang, 0)}°`) +
    '<div class="mepm-btns">' +
    mepmTurnBtns('iturn', 'Повернуть вставляемую деталь') +
    '</div>'
  );
}
/** The panel of the assembly: the composition, the dockings, the fasteners by the step, the remarks. */
function asmHTML(Y, e) {
  const h = [];
  if (!e) {
    h.push(`<div class="mepm-h">Сборки пока нет</div>`);
    h.push(
      `<div class="mepm-note">${MEPM.ro ? 'На этом этаже нет сборки этой системы.' : 'Выберите деталь в палитре и щёлкните по выпуску прибора (квадрат), по стояку или по полу — сборка начнётся с неё. «Труба» — нарисовать участок линией.'}</div>`
    );
    return mepmHtml(h.join(''));
  }
  const M = asmSummary(e);
  h.push(`<div class="mepm-h">Сборка «${esc(e.name || Y.n)}»</div>`);
  h.push(
    mepmRow(
      'Состав',
      `труб ${M.pipes}${M.pipes ? ', ≈ ' + mepmNum(M.len / 1000) + ' м' : ''}; фитингов ${M.fits}${M.fixes ? '; креплений ' + M.fixes : ''}`
    )
  );
  if (M.ds.length) h.push(mepmRow('Диаметры', 'Ø' + M.ds.join(', ')));
  h.push(mepmRow('Стыковки', `${M.docks}${M.free ? ' · открытых портов ' + M.free : ''}`));
  if (!MEPM.ro && Y.clampOffer) {
    const O = MEPM.offer;
    h.push(`<div class="mepm-sub">Крепления</div>`);
    h.push(
      `<div class="mepm-row"><span>Хомут</span><select data-f="clip" aria-label="Вид хомута">${(Y.clips || []).map(([k, n]) => `<option value="${esc(k)}" ${k === (MEPM.clip || 'm8') ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div>`
    );
    if (O && O.parts.length) {
      h.push(
        `<div class="mepm-note warn">Предложено креплений: ${O.parts.length} (оранжевые метки). ${esc(O.steps.map(s => `DN${s.d} ${s.vert ? 'вертикаль' : 'горизонталь'} — не реже ${mepmNum(s.step / 1000, 2)} м`).join('; '))} — руководство Poloplast, 7.2.1.</div>`
      );
      h.push(
        `<div class="mepm-btns"><button data-c="offerOk" class="pri">Поставить ${O.parts.length}</button><button data-c="offerNo">Отмена</button></div>`
      );
    } else {
      if (O && O.none && O.none.length)
        h.push(
          `<div class="mepm-note">Для DN${esc(O.none.join(', DN'))} шага в руководстве нет — подсказки нет.</div>`
        );
      h.push(
        `<div class="mepm-btns"><button data-c="offer" title="Расставить метки хомутов по шагу руководства Poloplast; ставятся после подтверждения">Предложить по шагу</button></div>`
      );
    }
  }
  const ch = MEPC.list.filter(c => c.sev !== 'info');
  h.push(`<div class="mepm-sub">Проверки сборки${ch.length ? ' · ' + ch.length : ''}</div>`);
  if (!ch.length) h.push(`<div class="mepm-note ok">Замечаний нет</div>`);
  for (const c of ch.slice(0, 12))
    h.push(
      `<button class="mepm-chk ${esc(c.sev)}" ${c.part ? `data-part="${esc(c.part)}"` : ''}>${esc(c.msg)}</button>`
    );
  if (ch.length > 12) h.push(`<div class="mepm-note">… ещё ${ch.length - 12}</div>`);
  return mepmHtml(h.join(''));
}
/** Refreshes the property panel (right). */
function mepmSideDraw() {
  const el = MEPUIS.root && MEPUIS.root.querySelector('#mepmSide');
  if (!el) return;
  const Y = mepmSys(),
    e = mepmAsm(),
    st = MEPM.ed;
  if (!Y) return;
  let top = '';
  if (st.tool && st.tool.k === 'ins' && !MEPM.ro)
    top = '<div class="mepm-card" id="mepmIns">' + mepmInsHTML(st.tool) + '</div>';
  else if (e && st.sel.length === 1) {
    const I = mepmPartInfo(Y, e, st.sel[0]);
    if (I) top = '<div class="mepm-card" id="mepmPart">' + partHTML(Y, e, I) + '</div>';
  } else if (e && st.sel.length > 1)
    top = `<div class="mepm-card"><div class="mepm-h">Выбрано деталей: ${st.sel.length}</div>${MEPM.ro ? '' : '<div class="mepm-btns"><button data-c="move">Перенести</button><button data-c="locktog" title="Закрепить / открепить выбранные (L)">Замок</button><button data-c="del">Удалить</button></div>'}</div>`;
  el.innerHTML = mepmHtml(top + '<div class="mepm-card" id="mepmAsm">' + asmHTML(Y, e) + '</div>');
  mepmBarDraw();
}
/** Refreshes the mepmBarDraw of the mode (the variants, the auto route button) and marks the active command; redraws the palette marks. */
function mepmBarDraw() {
  const r = MEPUIS.root;
  if (!r) return;
  const Y = mepmSys();
  const T = MEPM.ed.tool;
  r.querySelectorAll('#mepmTools [data-c]').forEach(b => b.classList.toggle('on', (T ? T.k : 'sel') === b.dataset.c));
  const vi = Y && Y.var ? asmVariantInfo(Y.var) : null;
  const vb = r.querySelector('#mepmVar');
  if (vb) {
    vb.hidden = !vi;
    if (vi) {
      // an assembly put together on a level without an auto route is the manual variant in fact
      const on = vi.on === 'auto' && !vi.auto && mepmAsm() ? 'man' : vi.on;
      vb.querySelectorAll('[data-v]').forEach(b => b.classList.toggle('on', b.dataset.v === on));
      vb.title = `Вариант системы на этаже: автотрасса — ${vi.auto} элементов, ручная сборка — ${vi.man}`;
    }
  }
  const wp = r.querySelector('#mepmWp');
  if (wp) wp.value = MEPM.wpPick || (MEPM.wp && MEPM.wp.k) || 'floor';
  const ab = r.querySelector('#mepmAuto');
  if (ab) ab.hidden = MEPM.ro || !(vi && vi.on === 'auto' && Y.autoEnts && Y.autoEnts().length && Y.fromAuto);
  const pal = r.querySelector('#mepmPal');
  if (pal && !MEPM.ro && Y) {
    const y = pal.scrollTop,
      foc = document.activeElement && document.activeElement.id === 'mepmQ';
    pal.innerHTML = palHTML(Y);
    pal.scrollTop = y;
    if (foc) {
      const q = pal.querySelector('#mepmQ');
      q.focus();
      q.setSelectionRange(q.value.length, q.value.length);
    }
  }
}
/** Shows a hint of the command in the line at the bottom. */
function mepmHintSet(t) {
  MEPUIS.hint = t || '';
  const el = MEPUIS.root && MEPUIS.root.querySelector('#mepmHintT');
  if (el) el.textContent = MEPUIS.hint;
}
/** Opens the field of the typed number with the first character (the length of a line, the angle of the turn of a part). */
function mepmDynOpen(ch) {
  const w = MEPUIS.root && MEPUIS.root.querySelector('#mepmDynW');
  if (!w) return;
  const inp = w.querySelector('input'),
    T = MEPM.ed.tool;
  w.querySelector('span').textContent =
    T && T.k === 'ins' ? 'поворот, °' : T && T.k === 'line' ? 'длина, мм' : 'длина, мм (или dx dy dz)';
  w.hidden = false;
  inp.value = ch || '';
  inp.focus();
  inp.onkeydown = ev => {
    ev.stopPropagation();
    if (ev.key === 'Enter') {
      ev.preventDefault();
      const v = inp.value;
      w.hidden = true;
      inp.blur();
      MEPED.typed(v);
    } else if (ev.key === 'Escape') {
      ev.preventDefault();
      w.hidden = true;
      inp.blur();
    }
  };
  inp.onblur = () =>
    setTimeout(() => {
      w.hidden = true;
    }, 150);
}
/** The part of the selection the panel shows (one selected part), or null. */
const mepmSelPart = () => {
  const e = mepmAsm();
  return e && MEPM.ed.sel.length === 1 ? asmPart(e, MEPM.ed.sel[0]) : null;
};
/** Wires the panels of the mode (delegation on the root). */
function mepmBind(root) {
  root.addEventListener('click', ev => {
    const b = ev.target.closest('button');
    if (!b || !root.contains(b)) return;
    const d = b.dataset;
    const Y = mepmSys();
    if (d.m === 'arch' || d.c === 'exit') return MEPACT.exit();
    if (d.v) return MEPACT.variant(d.v);
    if (b.id === 'mepmAuto') return MEPACT.fromAuto();
    if (d.part) {
      MEPED.select([d.part]);
      return;
    }
    if (MEPM.ro) return;
    if (d.dn) {
      MEPM.dn = +d.dn;
      return mepmBarDraw();
    }
    if (d.fam) {
      MEPUIS.fam = d.fam;
      return mepmBarDraw();
    }
    if (d.it) {
      const [k, i] = d.it.split(':');
      const it = (palItems(Y).get(k) || [])[+i];
      if (!it) return;
      if (it.fit === 'pipe') mepmCmd('line', mepmDnOf(it)[0]);
      else mepmArm(it);
      return;
    }
    if (d.rsz) return mepmSelPart() && mepmRiserNudge(mepmSelPart().id, +d.rsz);
    if (d.turn) return mepmSelPart() && mepmPartTurn(mepmSelPart().id, +d.turn);
    if (d.iturn) return mepmCmd('iturn', +d.iturn);
    if (d.hold != null) return mepmSelPart() && mepmCmd('hold', d.hold || null);
    if (d.undock) return mepmSelPart() && mepmCmd('undock', { part: mepmSelPart().id, port: d.undock });
    if (d.c === 'wallpt' || d.c === 'fixauto') return mepmSelPart() && mepmCmd(d.c, mepmSelPart().id);
    if (d.c) return mepmCmd(d.c);
  });
  root.addEventListener('change', ev => {
    const t = ev.target,
      f = t.dataset && t.dataset.f;
    if (t.id === 'mepmSysSel') return MEPACT.system(t.value);
    if (t.id === 'mepmShow') return MEPACT.show(t.value);
    if (t.id === 'mepmScope') return MEPACT.scope(t.value);
    if (t.id === 'mepmWp' && !MEPM.ro) return mepmCmd('wp', t.value);
    if (!f || MEPM.ro) return;
    const pt = mepmSelPart(),
      Y = mepmSys();
    if (f === 'clip') {
      MEPM.clip = t.value;
      if (MEPM.offer) mepmCmd('offer');
      return;
    }
    if (!pt) return;
    if (f === 'len') return mepmPartLen(pt.id, +t.value);
    if (f === 'turn') return +t.value && mepmPartTurn(pt.id, +t.value);
    if (f === 'slope') {
      const u = root.querySelector('[data-f="slopeu"]');
      return mepmPartSlope(pt.id, +String(t.value).replace(',', '.'), u ? u.value : 'mm');
    }
    if (f === 'slopeu') {
      // the unit changes how the number is shown: the same slope in the new unit
      const inp = root.querySelector('[data-f="slope"]');
      const v = +inp.value;
      inp.value = t.value === 'pc' ? Math.round(v * 10) / 100 : Math.round(v * 100) / 10;
      return;
    }
    if (f === 'swap') {
      const fam = Y.family ? Y.family(pt) : [];
      if (fam[+t.value]) mepmPartSwap(pt.id, fam[+t.value]);
    }
  });
  root.addEventListener('input', ev => {
    if (ev.target.id === 'mepmQ') {
      MEPUIS.q = ev.target.value;
      mepmBarDraw();
    }
  });
  // the panels take their own pointer and wheel: the 3D window under them does not turn
  for (const t of ['pointerdown', 'pointerup', 'wheel', 'dblclick', 'contextmenu'])
    root.addEventListener(t, ev => ev.stopPropagation());
}
/** The choice of the system in the bar: the systems of the assemblies (the sewer, the water by medium and series), the current one selected. */
function mepmSysSel() {
  const opts = asmSystems()
    .map(asmSys)
    .filter(Y => Y && Y.palette && Y.var);
  return mepmHtml(
    `<select id="mepmSysSel" style="max-width:11em" aria-label="Система сборки" title="Система: канализация, ХВС, ГВС, рециркуляция — и серия деталей">` +
      opts
        .map(Y => `<option value="${esc(Y.id)}" ${Y.id === MEPM.sysId ? 'selected' : ''}>${esc(Y.n)}</option>`)
        .join('') +
      `</select>`
  );
}
/** Builds the panels of the mode over the 3D window. */
export function mepmUIOn() {
  const Y = mepmSys();
  if (!MEPUIS.root) {
    MEPUIS.root = document.createElement('div');
    MEPUIS.root.id = 'mepm';
    mepmBind(MEPUIS.root);
  }
  const ro = MEPM.ro;
  MEPUIS.root.className = 'mepm' + (ro ? ' ro' : '');
  MEPUIS.root.innerHTML = mepmHtml(
    `<div class="mepm-bar" id="mepmBar" role="toolbar" aria-label="Режим MEP">` +
      `<div class="mepm-seg" role="group" aria-label="Режим"><button data-m="arch" title="Вернуться в архитектурный режим: система останется единой сборкой">Архитектура</button><button class="on" aria-pressed="true">Инженерия (MEP)</button></div>` +
      `<span class="mepm-sys" style="--c:${esc((Y && Y.col && Y.col.port) || '#a08060')}">` +
      (ro ? esc(Y ? Y.n : '') : mepmSysSel()) +
      `</span>` +
      `<label>Показ <select id="mepmShow">${MEP_SHOW.map(([k, n]) => `<option value="${esc(k)}" ${k === MEPM.show ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>` +
      `<label>Отсечение <select id="mepmScope">${MEP_SCOPE.map(([k, n]) => `<option value="${esc(k)}" ${k === MEPM.scope ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>` +
      `<div class="mepm-seg" id="mepmVar" role="group" aria-label="Вариант системы"><button data-v="auto" title="Автотрасса: ручная сборка убирается в память проекта">Авто</button><button data-v="man" title="Ручная сборка: автотрасса убирается в память проекта">Вручную</button></div>` +
      `<button id="mepmAuto" hidden title="Автотрасса этажа станет сборкой (один шаг отмены); автотрасса останется в памяти проекта">Открыть автотрассу в MEP</button>` +
      `<span class="mepm-grow"></span>` +
      (ro ? `<span class="mepm-roinfo">только просмотр</span>` : '') +
      `<button data-c="exit" class="pri" title="Выйти из режима (Esc): сборка — единый объект проекта">Готово</button></div>` +
      (ro
        ? ''
        : `<div class="mepm-tools" id="mepmTools" role="toolbar" aria-label="Команды сборки">${MEP_TOOLS.map(([c, n, t]) => `<button data-c="${esc(c)}" title="${esc(t)}">${esc(n)}</button>`).join('')}<i></i><button data-c="undo" title="Отменить (Ctrl+Z)" aria-label="Отменить">↶</button><button data-c="redo" title="Вернуть (Ctrl+Y)" aria-label="Вернуть">↷</button><i></i>` +
          `<label class="mepm-wp" title="Рабочая плоскость: пол или вертикальная — стена, ось стояка, две точки (клавиша П)">Плоскость <select id="mepmWp" aria-label="Рабочая плоскость">${MEP_WP.map(([k, n]) => `<option value="${esc(k)}">${esc(n)}</option>`).join('')}</select></label>` +
          `<button data-c="wpview" title="Камера по нормали к рабочей плоскости: точная сборка узла на стене">По нормали</button></div>` +
          `<div class="mepm-pal" id="mepmPal"></div>`) +
      `<div class="mepm-side" id="mepmSide"></div>` +
      (ro
        ? ''
        : `<div class="mepm-hint" id="mepmHint"><span id="mepmHintT"></span><label id="mepmDynW" hidden><span></span><input type="text" inputmode="decimal" aria-label="Число"></label></div>`)
  );
  if (MEPUIS.root.parentNode !== V3.host) V3.host.appendChild(MEPUIS.root);
  MEPUI.side = mepmSideDraw;
  MEPUI.toolbar = mepmBarDraw;
  MEPUI.hint = mepmHintSet;
  MEPUI.dyn = mepmDynOpen;
  mepmSideDraw();
  mepmHintSet(MEPUIS.hint);
  mepmDraw();
}
/** Removes the panels of the mode. */
export function mepmUIOff() {
  if (MEPUIS.root && MEPUIS.root.parentNode) MEPUIS.root.parentNode.removeChild(MEPUIS.root);
  MEPUI.side = MEPUI.toolbar = MEPUI.hint = MEPUI.dyn = () => {};
}
