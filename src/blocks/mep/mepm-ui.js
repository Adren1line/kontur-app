/**
 * blocks/mep/mepm-ui
 *
 * The panels of the MEP mode over the main 3D window (TASK-mui1 — the simple layout): one compact row of the mode at the top (the switch «Архитектура /
 * MEP», the system, what is shown, the cut of the view, the variants «авто / вручную», a free slot for the tools of other tasks, «Симуляция», «Готово»);
 * the compact bar of the commands by icons with their names as tips — the frequent ones are seen, the rare ones are in «⋯» (the group «Инструменты»
 * takes new commands, MEP_TOOLS); the palette of the series on the left — folded by its button or the key B, compact by default (the families closed,
 * the search on the top); the small panel of the actions at the selected part itself (the length, the turn 15 / 45 / 90 / 180°, the lock, delete —
 * mepmFloatHTML, it follows the camera); the settings of the selected part on the right only while a part is selected (the article, DN, the angle, the
 * length, the slope, the flow, the ports, a fastener); the composition and the remarks of the assembly as a folded block; one short line of the hint at
 * the bottom with the field of the typed number and «?» for the whole help. On a phone the mode is view only: the palette, the commands and the fields
 * are not built.
 */
import { plural } from '../../core/geom.js';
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
  mepmRefresh,
  mepmSkStop,
  mepmTurnSel
} from './mepm-ed.js';
import { mepmRiserBtn, mepmRiserFloatHTML, mepmRiserHTML, mepmRiserInput, mepmRiserTornHTML } from './mepm-riser-ui.js';
import { mepmRiser, mepmRiserHandlePts, mepmRiserNudge, mepmRiserWhole } from './mepm-riser.js';
import { skInfo } from './mepm-sketch-ed.js';
import { MEPV, mepmDraw, mepmPartScreen, mepmScreenPts } from './mepm-view.js';

/** What the mode asks of its owner (mepm-mode.js fills it): exit(), show(v), scope(v), variant(v), fromAuto(). */
export const MEPACT = { exit() {}, show() {}, scope() {}, variant() {}, fromAuto() {}, system() {} };
/**
 * The state of the panels (not a part of the document): q — the search text, fam — the open family of the palette ('' — all closed, the compact
 * palette), hint — the whole text of the hint, palShut — the palette is folded, asmOpen — the block of the assembly is unfolded, more — the menu «⋯» is
 * open, help — the whole help is shown.
 */
const MEPUIS = { root: null, q: '', fam: '', hint: '', palShut: false, asmOpen: false, more: false, help: false };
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
/**
 * The commands of the bar of the mode: [command of mepmCmd, name, tip, rare]. The frequent ones are seen as icons, the rare ones (rare = true) are in the
 * menu «⋯» with their names. A new command of the mode (a tool of another task) is one more row; without its icon in MEP_ICO it shows its name.
 */
const MEP_TOOLS = [
  ['sel', 'Выбор', 'Выбор деталей и активного порта'],
  [
    'sketch',
    'Эскиз',
    'Эскиз трассы: щелчками в 3D провести тонкую линию от прибора к стояку, на глаз; затем «Собрать» — программа сама поставит трубы и фитинги серии'
  ],
  [
    'skbuild',
    'Собрать',
    'Собрать по эскизу: программа выправит путь, даст уклон и поставит трубы, отводы и тройники серии; концы у приборов и стояка не сдвигаются'
  ],
  ['line', 'Труба', 'Труба линией: от порта или точки до точки, программа нарежет трубы серии'],
  ['conn', 'Соединить', 'Соединить порт одной детали с портом другой'],
  ['move', 'Перенести', 'Перенести выбранные детали'],
  [
    'riser',
    'Стояк',
    'Стояк канализации через этажи: точка на полу, затем этажи «с … по …» или отметки (Enter — этот этаж) · СТОЯК'
  ],
  ['clamp', 'Крепление', 'Хомут на трубу: точка на трубе, шпилька до ближайшей стены или плиты'],
  [
    'align',
    'Выставить',
    'Выставить (В): два порта — программа подберёт длины труб, повороты фитингов, уклон и при необходимости угол отвода, чтобы порты сошлись; закреплённые детали не трогаются'
  ],
  ['del', 'Удалить', 'Удалить выбранные детали (Delete)'],
  ['disc', 'Разъединить', 'Разъединить соединённый порт', true],
  ['copy', 'Копировать', 'Копировать выбранные детали', true],
  ['dock', 'Состыковать', 'Состыковать свободные порты с выпусками приборов и стояком рядом (до 40 мм)', true]
];
/** The icons of the commands and the actions (inline SVG 20×20, stroke — the colour of the text): static markup, no data in it. */
const MEP_ICO = {
  sel: '<path d="M5 3l11 6.5-5 1.3L8.6 16z"/>',
  line: '<path d="M3 13L13 3M7 17L17 7"/>',
  sketch:
    '<path d="M3.5 16L7 9l5 2.5L16.5 4" stroke-dasharray="2.5 2"/><circle cx="3.5" cy="16" r="1.6"/><circle cx="16.5" cy="4" r="1.6"/>',
  skbuild: '<path d="M3 15h5a3 3 0 003-3V8a3 3 0 013-3h3"/><path d="M3 12v6M17 2v6M12.5 14.5l2 2 3.5-4"/>',
  conn: '<circle cx="4.5" cy="10" r="2.5"/><circle cx="15.5" cy="10" r="2.5"/><path d="M7 10h6"/>',
  disc: '<circle cx="4" cy="10" r="2.5"/><circle cx="16" cy="10" r="2.5"/><path d="M6.5 10h2M11.5 10h2"/>',
  move: '<path d="M10 2v16M2 10h16M7.5 4.5L10 2l2.5 2.5M7.5 15.5L10 18l2.5-2.5M4.5 7.5L2 10l2.5 2.5M15.5 7.5L18 10l-2.5 2.5"/>',
  copy: '<rect x="3" y="3" width="10" height="10" rx="1.5"/><path d="M7 15.5V17h10V7h-1.5"/>',
  clamp: '<circle cx="10" cy="13" r="4"/><path d="M10 9V2.5M6.5 2.5h7"/>',
  align:
    '<circle cx="4" cy="15.5" r="2.3"/><circle cx="16" cy="4.5" r="2.3"/><path d="M6 13.5l7.8-7.2M9.5 6.3h4.3v4.3"/>',
  dock: '<rect x="12" y="4.5" width="5.5" height="11" rx="1"/><path d="M2 10h7.5M7 7.5L9.5 10 7 12.5"/>',
  del: '<path d="M4 6h12M8 6V4h4v2M6 6l1 10.5h6L14 6"/>',
  undo: '<path d="M7.5 4.5L4 8l3.5 3.5M4 8h8.5a4 4 0 010 8H10"/>',
  redo: '<path d="M12.5 4.5L16 8l-3.5 3.5M16 8H7.5a4 4 0 000 8H10"/>',
  lock: '<rect x="5" y="9" width="10" height="8" rx="1.5"/><path d="M7 9V6.5a3 3 0 016 0V9"/>',
  unlock: '<rect x="5" y="9" width="10" height="8" rx="1.5"/><path d="M7 9V6.5a3 3 0 015.8-1"/>',
  riser: '<path d="M10 2v16"/><circle cx="10" cy="10" r="3"/><path d="M10 7h4M10 13h-4"/>',
  wpview:
    '<rect x="4" y="4" width="12" height="12" rx="1"/><circle cx="10" cy="10" r="1.6"/><path d="M10 1.5v2M10 16.5v2M1.5 10h2M16.5 10h2"/>',
  group:
    '<circle cx="5" cy="5" r="2"/><circle cx="15" cy="5" r="2"/><circle cx="15" cy="15" r="2"/><path d="M7 5h6M6.4 6.4l7.2 7.2"/>'
};
/** The icon k as markup (a command without an icon — none: its name is shown instead). */
function mepmIco(k) {
  const d = MEP_ICO[k];
  return d
    ? mepmHtml(
        '<svg class="mepm-ico" viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          d +
          '</svg>'
      )
    : '';
}
/** A button of the bar of the commands: the icon with the name as a tip (no icon — the name itself). */
function mepmToolBtn(c, n, t) {
  const ico = mepmIco(c);
  return mepmHtml(
    '<button data-c="' +
      esc(c) +
      '" class="mepm-tb" aria-label="' +
      esc(n) +
      '" data-tip="' +
      esc(n) +
      '" title="' +
      esc(t) +
      '">' +
      (ico || '<span class="mepm-tn">' + esc(n) + '</span>') +
      '</button>'
  );
}
/** A row of the menu «⋯»: the icon and the name. */
function mepmMoreBtn(c, n, t) {
  return mepmHtml(
    '<button data-c="' + esc(c) + '" title="' + esc(t) + '">' + mepmIco(c) + '<span>' + esc(n) + '</span></button>'
  );
}
/**
 * The short line of the hint for the whole text t (the hints of the editor, mepm-ed.js MEP_HINT): by the start of the text; the angle of an insert and
 * the axis of a line are kept. Another text — its first sentence.
 */
function mepmHintShort(t) {
  const s = String(t || '');
  if (!s) return '';
  const tail = (s.match(/\s(Поворот: [^.]*\.|Ось: [^.]*\.)$/) || [])[1] || '';
  const map = [
    [/^Щелчок по детали/, 'Щелчок — выбрать деталь или порт · деталь в палитре — вставить · Esc — выйти'],
    [/^Вставка:/, 'Вставка: щелчок — поставить · Tab — другой порт · R / Q / W / F — поворот'],
    [/^Труба линией/, 'Труба: точка → точка или длина числом · X / Y / Z — по оси · Esc — закончить'],
    [/^Крепление:/, 'Крепление: укажите точку на трубе'],
    [/^Стояк: укажите/, 'Стояк: точка на полу, затем Enter (этот этаж) или этажи «с … по …»'],
    [/^Стояк: Enter/, 'Стояк: Enter — этот этаж · два числа — этажи «с … по …» или отметки, мм'],
    [/^Вертикальная рабочая/, 'Вертикальная плоскость: «Труба» и вставка — в ней · П — следующая плоскость'],
    [/^Соединить: щелчок/, 'Соединить: порт первой детали, затем второй'],
    [/^Перенести: вторая/, 'Перенести: вторая точка или число · X / Y / Z — ось · Esc — отмена']
  ];
  const hit = map.find(([re]) => re.test(s));
  const short = hit ? hit[1] : s.split(/(?<=[.!?])\s/)[0];
  return tail && !short.includes(tail) ? short + ' · ' + tail.replace(/\.$/, '') : short;
}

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
/**
 * The palette (left): the search on the top with the button that folds the palette, the series and its DN chips, the families (all closed by default —
 * the compact palette; a click opens one) with their parts. Folded (MEPUIS.palShut, the key B) — one button that unfolds it.
 */
function palHTML(Y) {
  if (MEPUIS.palShut)
    return mepmHtml(
      `<button class="mepm-palopen" data-pal="1" title="Показать палитру деталей (B)" aria-label="Показать палитру деталей">Палитра ›</button>`
    );
  const all = Y.palette ? Y.palette() : [];
  // the DN of the series: those it has pipes of
  const dns = [...new Set(all.filter(it => it.fit === 'pipe').flatMap(mepmDnOf))].sort((a, b) => a - b);
  // a series without the DN of the mode (the water after the sewer): its smallest pipe
  if (dns.length && !dns.includes(MEPM.dn)) MEPM.dn = dns[0];
  const by = palItems(Y);
  const T = MEPM.ed.tool;
  const fams = (Y.fams || [...by.keys()].map(k => [k, k])).filter(([k]) => by.has(k));
  if (MEPUIS.fam && !fams.some(([k]) => k === MEPUIS.fam)) MEPUIS.fam = '';
  // the part being inserted: its family is open while nothing else is (the compact palette shows what is armed)
  const armed = T && T.k === 'ins' ? all.find(it => it.n === T.n) : null;
  const openFam = MEPUIS.fam || (armed ? armed.fit : '');
  return mepmHtml(
    `<div class="mepm-palh"><input type="search" class="mepm-q" id="mepmQ" placeholder="Поиск: название или артикул" value="${esc(MEPUIS.q)}" aria-label="Поиск детали">` +
      `<button data-pal="0" class="mepm-palx" title="Свернуть палитру (B)" aria-label="Свернуть палитру">‹</button></div>` +
      `<div class="mepm-card mepm-sercard"><div class="mepm-ser" title="${esc(Y.ser || Y.n)}">${esc(Y.n.split(' ')[0])} · ${esc((Y.ser || Y.n).replace(/^Poloplast /, ''))}</div>` +
      `<div class="mepm-dns">${dns.map(d => `<button data-dn="${escNum(d)}" class="${d === MEPM.dn ? 'on' : ''}">DN${escNum(d)}</button>`).join('')}</div></div>` +
      `<div class="mepm-fams">` +
      fams
        .map(([k, n]) => {
          const its = by.get(k),
            open = k === openFam || !!MEPUIS.q;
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
  if (I.lock)
    h.push(`<div class="mepm-note">Закреплена: никакая операция её не сдвинет${ro ? '' : ' (L — открепить)'}</div>`);
  if (I.fix) {
    h.push(mepmRow('Крепление', esc(mepmFixText(I.fix))));
    if (I.fix.kind === 'wall' || I.fix.kind === 'ceil')
      h.push(mepmRow('От оси трубы до опоры', `${mepmNum(I.fix.t, 0)} мм`));
    h.push(mepmRow('Точки', 'на трубе и на ' + (I.fix.kind === 'ceil' ? 'плите' : 'стене')));
    // the turn, the lock and delete — on the panel at the part (mepmFloatHTML)
    if (!ro)
      h.push(
        `<div class="mepm-btns"><button data-c="wallpt" title="Указать точку крепления на стене или плите">Точка на стене…</button>` +
          (I.fix.man
            ? `<button data-c="fixauto" title="Вернуть к ближайшей стене или плите">К ближайшей опоре</button>`
            : '') +
          `</div>`
      );
    return mepmHtml(h.join(''));
  }
  if (I.art) h.push(mepmRow('Изделие', `${esc(Y.ser ? Y.ser.replace(/^Poloplast /, '') : '')} ${esc(I.art)}`));
  if (I.dn) h.push(mepmRow('DN', esc(I.dn)));
  // the parts of a riser are laid out by its parameters (their fields — mepm-riser-ui.js)
  const rs = !!mepmRiser();
  if (I.family.length > 1 && !ro && !rs) {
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
      ro || rs
        ? mepmRow('Длина', `${mepmNum(I.len, 0)} мм`)
        : `<div class="mepm-row"><span>Длина, мм</span><input type="number" data-f="len" min="30" step="5" value="${Math.round(I.len)}" aria-label="Длина трубы, мм"></div>`
    );
    if (I.stock) h.push(mepmRow('Кусок', `из трубы ${I.stock} мм${I.cut ? ', обрезка по месту' : ''}`));
    if (!ro && !rs) h.push(mepmHoldHTML(I));
  }
  const R = I.run;
  // the slope and the flow of a gravity sewer: a system without the least slope (the water) has none
  if (R && Y.slopeMin) {
    if (R.vert) h.push(mepmRow('Участок', 'вертикальный'));
    else {
      const mn = Y.slopeMin ? Y.slopeMin(+String(I.dn).split(' ')[0]) : 0;
      const cls = R.i < -0.0005 ? 'bad' : R.i < mn - 0.0005 ? 'warn' : 'ok';
      h.push(
        ro || rs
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
  if (I.hand && !ro)
    h.push(
      `<div class="mepm-note">Изменена вручную: сборка по эскизу её не трогает.</div><div class="mepm-btns"><button data-c="skauto" title="При следующей сборке по эскизу деталь снова подберёт программа">Вернуть автоматической</button></div>`
    );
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
          (q.state === 'docked' && !ro && !rs
            ? `<button data-undock="${esc(q.id)}" title="Отстыковать от объекта">×</button>`
            : '') +
          `</div>`
      );
    }
  }
  const mine = MEPC.list.filter(c => c.part === I.id && c.sev !== 'info');
  for (const c of mine) h.push(`<div class="mepm-note ${esc(c.sev)}">${esc(c.msg)}</div>`);
  // the turn by the steps, the lock, the connected parts and delete — on the panel at the part (mepmFloatHTML); here the turn by a typed angle
  if (!ro && !rs)
    h.push(
      `<div class="mepm-row"><span>Поворот на угол</span><input type="number" data-f="turn" step="1" placeholder="угол°" aria-label="Поворот на угол, градусы" title="Повернуть вокруг оси соединённого порта"></div>`
    );
  return mepmHtml(h.join(''));
}
/**
 * The small panel of the actions at the selected part itself (it follows the camera, mepmFloatPlace): a pipe — its length; the turn by 15° both ways,
 * 45°, 90°, 180° (a fastener — 15° about the pipe); the lock; the connected parts; delete. Several parts — move, the lock, delete. Not built in the
 * view-only mode and while a command is on.
 */
function mepmFloatHTML(Y, e, st) {
  if (MEPM.ro || !e || st.tool || !st.sel.length) return '';
  /** An icon button: command c, its name n (the tip), the icon ico, on — pressed. */
  const IB = (c, n, ico, on) =>
    '<button data-c="' +
    esc(c) +
    '" class="mepm-ib' +
    (on ? ' on' : '') +
    '" aria-label="' +
    esc(n) +
    '" title="' +
    esc(n) +
    '">' +
    mepmIco(ico || c) +
    '</button>';
  if (mepmRiser()) return mepmRiserFloatHTML(mepmHtml(mepmTurnBtns('turn', 'Повернуть вокруг оси стояка')), IB);
  if (st.sel.length > 1)
    return mepmHtml(
      `<span class="mepm-fn">${escNum(st.sel.length)} дет.</span>` +
        IB('move', 'Перенести выбранные') +
        IB('locktog', 'Закрепить / открепить выбранные (L)', 'lock') +
        IB('del', 'Удалить выбранные (Delete)')
    );
  const I = mepmPartInfo(Y, e, st.sel[0]);
  if (!I) return '';
  const h = [];
  if (I.len != null && !I.fix)
    h.push(
      `<label class="mepm-flen" title="Длина трубы, мм"><input type="number" data-f="len" min="30" step="5" value="${Math.round(I.len)}" aria-label="Длина трубы, мм"><span>мм</span></label>`
    );
  if (I.fix)
    h.push(
      `<button data-turn="-15" title="Повернуть хомут вокруг трубы (Shift+R)">↺15°</button><button data-turn="15" title="Повернуть хомут вокруг трубы (R)">↻15°</button>`
    );
  else h.push(mepmTurnBtns('turn', 'Повернуть вокруг оси соединённого порта'));
  h.push('<i></i>');
  h.push(
    I.lock
      ? IB('unlock', 'Открепить деталь (L)', 'lock', true)
      : IB('lock', 'Закрепить деталь: ни длина соседней трубы, ни перенос, ни поворот её не сдвинут (L)')
  );
  if (!I.fix) h.push(IB('group', 'Выбрать всё соединённое'));
  if (!I.fix && I.ports.some(q => q.state === 'free'))
    h.push(IB('align', 'Выставить (В): свести свободный порт этой детали с другим портом'));
  h.push(IB('del', 'Удалить (Delete)'));
  return mepmHtml(h.join(''));
}
/** Puts the panel of the actions at the selected part: over, under, left or right of the box of the part on the screen — where it covers the fewest points of the assembly; hidden when off screen. */
function mepmFloatPlace() {
  const f = MEPUIS.root && MEPUIS.root.querySelector('#mepmFloat');
  if (!f) return;
  if (!f.innerHTML) {
    f.hidden = true;
    return;
  }
  const q = mepmPartScreen(MEPM.ed.sel);
  const host = V3.host;
  if (!q || !q.ok || !host) {
    f.hidden = true;
    return;
  }
  f.hidden = false;
  const W = host.clientWidth,
    H = host.clientHeight;
  const w = f.offsetWidth || 260,
    h = f.offsetHeight || 34;
  // not under the palette, the side panel and the bars
  const pal = MEPUIS.root.querySelector('#mepmPal'),
    side = MEPUIS.root.querySelector('#mepmSide');
  const x0 = pal && !MEPUIS.palShut ? pal.offsetLeft + pal.offsetWidth + 8 : 8;
  const x1 = side ? side.offsetLeft - 8 : W - 8;
  // over the box of the part (its ports), under it, to the left or to the right: the first place inside the window that covers the fewest points of
  // the assembly (the panel must not hide the neighbours the user clicks next)
  // nor the handles of a riser: they widen the box of its part (the whole riser goes over the window — the panel only keeps off its handles)
  const hs = mepmRiserHandlePts();
  if (hs.length && MEPM.ed.sel.length === 1) {
    q.x0 = Math.min(q.x0, ...hs.map(p => p.x));
    q.x1 = Math.max(q.x1, ...hs.map(p => p.x));
    q.y0 = Math.min(q.y0, ...hs.map(p => p.y));
    q.y1 = Math.max(q.y1, ...hs.map(p => p.y));
  }
  const gap = 16,
    cx = (q.x0 + q.x1) / 2 - w / 2,
    cy = (q.y0 + q.y1) / 2 - h / 2;
  // not over the line of the hint at the bottom either
  const hn = MEPUIS.root.querySelector('#mepmHint');
  const yMax = hn && hn.offsetTop > 0 ? hn.offsetTop - h - 8 : H - h - 60;
  const fit = (x, y) => [Math.max(x0, Math.min(x, x1 - w)), Math.max(96, Math.min(y, yMax))];
  const cand = [fit(cx, q.y0 - h - gap), fit(cx, q.y1 + gap), fit(q.x0 - w - gap, cy), fit(q.x1 + gap, cy)];
  const pts = mepmScreenPts();
  const pad = 6;
  const cover = ([x, y]) =>
    pts.filter(p => p.x > x - pad && p.x < x + w + pad && p.y > y - pad && p.y < y + h + pad).length +
    hs.filter(p => p.x > x - 14 && p.x < x + w + 14 && p.y > y - 14 && p.y < y + h + 14).length * 100 +
    // the selected part itself must stay seen
    (q.x > x - pad && q.x < x + w + pad && q.y > y - pad && q.y < y + h + pad ? 1000 : 0);
  let best = cand[0],
    bc = cover(best);
  for (const c of cand.slice(1)) {
    const n = cover(c);
    if (n < bc) {
      best = c;
      bc = n;
    }
  }
  const [x, y] = best;
  f.style.left = Math.round(x) + 'px';
  f.style.top = Math.round(y) + 'px';
}
/** The buttons of the turn by 15° both ways, 45°, 90° and 180° (attr — the data attribute: 'turn' — the selected part, 'iturn' — the part being inserted). */
function mepmTurnBtns(attr, title) {
  const B = (d, n, k) =>
    '<button data-' +
    (attr === 'iturn' ? 'iturn' : 'turn') +
    `="${escNum(d)}" title="${esc(title)} (${esc(k)})">${esc(n)}</button>`;
  return B(-15, '↺ 15°', 'Shift+R') + B(15, '↻ 15°', 'R') + B(45, '45°', 'Q') + B(90, '90°', 'W') + B(180, '180°', 'F');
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
/**
 * The block of the assembly, folded (details; the click on its line unfolds it): the line — the name and the count of the remarks; inside — the
 * composition, the dockings, the fasteners by the step, the remarks.
 */
function asmHTML(Y, e) {
  const h = [];
  const ch0 = e ? MEPC.list.filter(c => c.sev !== 'info') : [];
  const bad = ch0.some(c => c.sev === 'bad') ? 'bad' : ch0.length ? 'warn' : 'ok';
  h.push(
    `<summary class="mepm-asmh"><b>${e ? `Сборка «${esc(e.name || Y.n)}»` : 'Сборки пока нет'}</b>` +
      (e
        ? `<i class="mepm-badge ${esc(bad)}">${ch0.length ? 'замечаний ' + escNum(ch0.length) : 'замечаний нет'}</i>`
        : '') +
      `</summary>`
  );
  if (!e) {
    h.push(
      `<div class="mepm-note">${MEPM.ro ? 'На этом этаже нет сборки этой системы.' : 'Выберите деталь в палитре и щёлкните по выпуску прибора (квадрат), по стояку или по полу — сборка начнётся с неё. «Труба» — нарисовать участок линией.'}</div>`
    );
    return mepmHtml(h.join(''));
  }
  const M = asmSummary(e);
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
/**
 * The card of the command «Выставить» (T — the command): the step, the parts that may change, the lines «что изменится» of the plan with «Применить» /
 * «Отмена», or the reason of a refusal with what to unlock or to add.
 */
function mepmAlignHTML(Y, e, T) {
  const h = ['<div class="mepm-h">Выставить</div>'];
  const nm = id => {
    const pt = e ? asmPart(e, id) : null;
    return pt ? (Y.kit.name ? Y.kit.name(e, pt) : pt.k) : id;
  };
  if (!T.A)
    h.push(
      '<div class="mepm-note">1. Щёлкните по первому порту — свободному порту сборки, который нужно подвести.</div>'
    );
  else {
    h.push(mepmRow('Первый порт', esc(nm(T.A.part) + ' · ' + T.A.port)));
    if (!T.plan && !T.err)
      h.push(
        '<div class="mepm-note">2. Щёлкните по второму порту — свободному порту сборки, выпуску прибора или стояку. Зелёным подсвечены детали, которые можно менять; закреплённые не трогаются.</div>'
      );
  }
  if (T.err) {
    h.push(`<div class="mepm-note bad" id="mepmAlignErr">${esc(T.err.err)}</div>`);
    if (T.err.hint) h.push(`<div class="mepm-note warn">${esc(T.err.hint)}</div>`);
    h.push('<div class="mepm-btns"><button data-c="alignNo">Другой второй порт</button></div>');
  }
  if (T.plan) {
    h.push('<div class="mepm-sub">Что изменится</div>');
    h.push(
      `<div class="mepm-note warn" id="mepmAlignText">${T.plan.lines.length ? T.plan.lines.map(l => esc(l.n)).join('<br>') : esc(T.plan.text)}</div>`
    );
    h.push(
      '<div class="mepm-btns"><button data-c="alignOk" class="pri" title="Применить одним шагом (Enter)">Применить</button><button data-c="alignNo" title="Отказаться (Esc)">Отмена</button></div>'
    );
  }
  return mepmHtml(h.join(''));
}
/** The card of the sketch: what is drawn, the actions with the vertex or the segment selected, «Собрать» and its results — the reasons and the shifts, each with «Показать». */
function mepmSkHTML(K) {
  const h = [
    `<div class="mepm-h">Эскиз трассы</div>`,
    mepmRow('Нарисовано', `отрезков ${K.edges}, привязанных концов ${K.ends}`)
  ];
  if (K.sel) {
    h.push(
      `<div class="mepm-sub">${K.sel.node ? 'Вершина' : 'Отрезок'}${K.sel.at ? ' · ' + esc(K.sel.at) : ''}</div><div class="mepm-btns">` +
        (K.sel.node
          ? ''
          : `<button data-c="skvert" title="Поставить вершину на отрезке: за неё линию можно согнуть">Добавить вершину</button>`) +
        (K.sel.at
          ? `<button data-c="skfree" title="Отпустить конец: он останется на месте и не будет следовать за объектом">Отцепить</button>`
          : '') +
        `<button data-c="skdel" title="Удалить (Delete)">Удалить</button></div>`
    );
  }
  // a pair of the cold and the hot water: one line drawn, two assembled (of the lines drawn next, or of the selected one)
  if (K.pair != null && (K.draw || (K.sel && !K.sel.node)))
    h.push(
      `<label class="mepm-row" title="Рисуется одна линия, собираются две нитки рядом: ХВС и ГВС, каждая к своему выводу"><span>Пара ХВС + ГВС${K.pairAt ? ' (у вывода есть обе)' : ''}</span><input type="checkbox" data-f="skpair" ${K.pair ? 'checked' : ''}></label>`
    );
  if (K.dns)
    h.push(
      `<label class="mepm-row" title="Диаметр участка до соседних врезок; «по расходу» — подбирает программа"><span>Диаметр</span><select data-f="skdn"><option value="0">по расходу</option>${K.dns.map(d => `<option value="${esc(d)}" ${K.dn === d ? 'selected' : ''}>Ø${esc(d)}</option>`).join('')}</select></label>`
    );
  if (K.turns && K.edges)
    h.push(
      `<label class="mepm-row" title="Уголки с втулками; изгиб — дугой не меньше 5·D там, где ей хватает места"><span>Повороты</span><select data-f="skturns"><option value="elbow" ${K.turns !== 'auto' ? 'selected' : ''}>уголки</option><option value="auto" ${K.turns === 'auto' ? 'selected' : ''}>изгиб, где помещается</option></select></label>`
    );
  if (K.edges) {
    h.push(
      K.can
        ? `<div class="mepm-btns"><button data-c="skbuild" class="pri" title="Собрать по эскизу трубы и фитинги серии (один шаг отмены)">${K.built ? 'Собрать заново' : 'Собрать'}</button></div>`
        : '<div class="mepm-note">Сборка по эскизу для этой системы пока не сделана.</div>'
    );
    h.push(
      `<label class="mepm-row"><span>Показывать эскиз</span><input type="checkbox" data-f="skshow" ${K.off ? '' : 'checked'}></label>`
    );
  }
  const B = K.built;
  if (B) {
    const m = B.sum;
    h.push(`<div class="mepm-sub">Итог сборки</div>`);
    h.push(
      mepmRow(
        'Собрано',
        `ветвей ${m.ok} из ${m.all}; труб ${m.pipes} (${mepmNum(m.len / 1000)} м), фитингов ${m.fits}${m.hand ? `; ручных деталей ${m.hand}` : ''}`
      )
    );
    if (B.mate)
      h.push(
        mepmRow(
          B.mate.n,
          `ветвей ${B.mate.ok} из ${B.mate.all}; труб ${B.mate.pipes} (${mepmNum(B.mate.len / 1000)} м), фитингов ${B.mate.fits}`
        )
      );
    // the diameter chosen by the program: the choice is the user's, it stays with the line
    for (const n of B.notes.filter(x => x.code === 'dn'))
      h.push(
        `<div class="mepm-note ${n.keep && n.over ? 'warn' : ''}">${esc(n.msg)}<div class="mepm-btns"><button data-c="skkeep" data-n="${esc(n.node)}" title="${esc(n.keep ? `Собрать ветвь трубой Ø${n.dn}` : `Собрать ветвь трубой Ø${n.own}, как у выпуска`)}">${n.keep ? 'Вернуть Ø' + esc(n.dn) : 'Оставить Ø' + esc(n.own)}</button></div></div>`
      );
    const item = (x, k, bad) =>
      `<div class="mepm-note ${bad ? 'bad' : 'warn'}">${esc(x.msg)}${x.hint ? `<br><i>${esc(x.hint.charAt(0).toUpperCase() + x.hint.slice(1))}.</i>` : ''}` +
      `<div class="mepm-btns"><button data-sk="${esc(k)}" class="${K.focus === k ? 'on' : ''}" title="Показать это место в 3D">Показать</button></div></div>`;
    B.probs.forEach((p, i) => h.push(item(p, 'p' + i, true)));
    // what has to be done on the site first, then the shifts of the way in one line that opens
    const notes = B.notes.map((n, i) => ({ n, k: 'n' + i }));
    const work = notes.filter(x => x.n.code !== 'dn' && x.n.code !== 'far'),
      far = notes.filter(x => x.n.code === 'far');
    work.slice(0, 8).forEach(x => h.push(item(x.n, x.k, false)));
    if (work.length > 8) h.push(`<div class="mepm-note">… ещё ${work.length - 8}</div>`);
    if (far.length === 1) h.push(item(far[0].n, far[0].k, false));
    else if (far.length) {
      const top = Math.max(...far.map(x => x.n.mm || 0));
      h.push(
        `<details class="mepm-note warn mepm-far" ${far.some(x => x.k === K.focus) ? 'open' : ''}><summary>Путь сдвинут в ${far.length} ${plural(far.length, 'месте', 'местах', 'местах')}, до ${escNum(top)} мм</summary>` +
          far
            .map(
              x =>
                `<div class="mepm-row"><span>${esc(x.n.mm)} мм</span><button data-sk="${esc(x.k)}" class="${K.focus === x.k ? 'on' : ''}" title="Показать это место в 3D">Показать</button></div>`
            )
            .join('') +
          `</details>`
      );
    }
    if (!B.probs.length && !B.notes.length) h.push('<div class="mepm-note ok">Замечаний нет</div>');
  }
  if (K.edges)
    h.push(
      '<div class="mepm-btns"><button data-c="skclear" title="Стереть эскиз; собранные детали останутся">Стереть эскиз</button></div>'
    );
  return mepmHtml(h.join(''));
}
/** The strip of a long assembling by the sketch: s — { ok, all } (the lines assembled and all of them), null — it is over. */
function mepmProgress(s) {
  const el = MEPUIS.root && MEPUIS.root.querySelector('#mepmProg');
  if (!el) return;
  el.hidden = !s;
  if (!s) return;
  el.querySelector('span').textContent = s.all
    ? `Собираю… ${Math.min(s.ok, s.all)} из ${s.all} ${plural(s.all, 'ветви', 'ветвей', 'ветвей')}`
    : 'Собираю…';
  el.querySelector('progress').value = s.all ? s.ok / s.all : 0;
}
/** Refreshes the property panel (right). */
function mepmSideDraw() {
  const el = MEPUIS.root && MEPUIS.root.querySelector('#mepmSide');
  if (!el) return;
  const Y = mepmSys(),
    e = mepmAsm(),
    st = MEPM.ed;
  if (!Y) return;
  // the block of the assembly keeps its fold over the redraws; the fasteners offered wait for «Поставить» — it is unfolded then
  const was = el.querySelector('#mepmAsm');
  if (was) MEPUIS.asmOpen = was.open;
  if (MEPM.offer && MEPM.offer.parts && MEPM.offer.parts.length) MEPUIS.asmOpen = true;
  let top = '';
  if (st.tool && st.tool.k === 'align' && !MEPM.ro)
    top = '<div class="mepm-card" id="mepmAlign">' + mepmAlignHTML(Y, e, st.tool) + '</div>';
  else if (st.tool && st.tool.k === 'ins' && !MEPM.ro)
    top = '<div class="mepm-card" id="mepmIns">' + mepmInsHTML(st.tool) + '</div>';
  else if (e && st.sel.length === 1) {
    const I = mepmPartInfo(Y, e, st.sel[0]);
    if (I) top = '<div class="mepm-card" id="mepmPart">' + partHTML(Y, e, I) + '</div>';
  } else if (e && st.sel.length > 1 && !mepmRiser())
    top = `<div class="mepm-card"><div class="mepm-h">Выбрано деталей: ${st.sel.length}</div></div>`;
  const rh = st.tool ? '' : mepmRiserHTML();
  if (rh) top = '<div class="mepm-card" id="mepmRs">' + rh + '</div>' + top;
  top = mepmRiserTornHTML() + top;
  const K = MEPM.ro ? null : skInfo();
  if (K) top += '<div class="mepm-card" id="mepmSk">' + mepmSkHTML(K) + '</div>';
  el.classList.toggle('has-part', !!top);
  el.innerHTML = mepmHtml(
    top +
      `<details class="mepm-card mepm-asm" id="mepmAsm" ${MEPUIS.asmOpen ? 'open' : ''}>` +
      asmHTML(Y, e) +
      '</details>'
  );
  const fl = MEPUIS.root.querySelector('#mepmFloat');
  if (fl) {
    fl.innerHTML = mepmFloatHTML(Y, e, st);
    mepmFloatPlace();
  }
  mepmBarDraw();
}
/** Refreshes the mepmBarDraw of the mode (the variants, the auto route button) and marks the active command; redraws the palette marks. */
function mepmBarDraw() {
  const r = MEPUIS.root;
  if (!r) return;
  const Y = mepmSys();
  const T = MEPM.ed.tool;
  const tk = T ? T.k : 'sel';
  r.querySelectorAll('#mepmTools [data-c]').forEach(b => b.classList.toggle('on', tk === b.dataset.c));
  // a rare command that is on: «⋯» shows it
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
  const mb = r.querySelector('#mepmMoreB');
  if (mb) {
    mb.classList.toggle('on', !!r.querySelector('#mepmMore [data-c].on'));
    // the auto route of the level can be opened in the mode: the mark on «⋯»
    mb.classList.toggle('dot', !!ab && !ab.hidden);
    mb.setAttribute('aria-expanded', MEPUIS.more ? 'true' : 'false');
    const mm = r.querySelector('#mepmMore');
    if (mm) mm.hidden = !MEPUIS.more;
  }
  const ph = r.querySelector('#mepmHelp');
  if (ph) ph.hidden = !MEPUIS.help;
  if (r.querySelector('#mepmPal')) r.classList.toggle('palshut', MEPUIS.palShut);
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
  if (el) {
    el.textContent = mepmHintShort(MEPUIS.hint);
    el.title = MEPUIS.hint;
  }
  const hp = MEPUIS.root && MEPUIS.root.querySelector('#mepmHelpT');
  if (hp) hp.textContent = MEPUIS.hint;
}
/** Folds or unfolds the palette of the series (the button of the palette, the key B); on — unfold, omitted — the other way. */
export function mepmPalToggle(on) {
  if (MEPM.ro) return;
  MEPUIS.palShut = on == null ? !MEPUIS.palShut : !on;
  mepmBarDraw();
  mepmFloatPlace();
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
    // the menu «⋯» closes after any of its commands or a click elsewhere on the panels
    if (b.id === 'mepmMoreB') {
      MEPUIS.more = !MEPUIS.more;
      return mepmBarDraw();
    }
    if (MEPUIS.more) {
      MEPUIS.more = false;
      mepmBarDraw();
    }
    if (b.id === 'mepmHelpB' || d.help != null) {
      MEPUIS.help = b.id === 'mepmHelpB' ? !MEPUIS.help : false;
      return mepmBarDraw();
    }
    if (d.m === 'arch' || d.c === 'exit') return MEPACT.exit();
    if (d.v) return MEPACT.variant(d.v);
    if (b.id === 'mepmAuto') return MEPACT.fromAuto();
    if (d.part) {
      MEPED.select([d.part]);
      return;
    }
    if (MEPM.ro) return;
    if (d.pal != null) return mepmPalToggle(d.pal === '1');
    if (d.dn) {
      MEPM.dn = +d.dn;
      return mepmBarDraw();
    }
    if (d.fam) {
      // a click on the open family closes it: the palette is compact again
      MEPUIS.fam = b.parentNode.classList.contains('open') && !MEPUIS.q ? '' : d.fam;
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
    if (d.rs) return mepmRiserBtn(d.rs, mepmRefresh);
    if (d.turn) return (mepmSelPart() || mepmRiserWhole()) && mepmTurnSel(+d.turn);
    if (d.iturn) return mepmCmd('iturn', +d.iturn);
    if (d.hold != null) return mepmSelPart() && mepmCmd('hold', d.hold || null);
    if (d.undock) return mepmSelPart() && mepmCmd('undock', { part: mepmSelPart().id, port: d.undock });
    if (d.sk) return mepmCmd('sklook', d.sk);
    if (d.c === 'skkeep') return mepmCmd('skkeep', d.n);
    if (d.c === 'skstop') return mepmSkStop();
    if (d.c === 'skauto') return mepmSelPart() && mepmCmd('skauto', mepmSelPart().id);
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
    if (t.dataset && t.dataset.rsf && !MEPM.ro) return mepmRiserInput(t.dataset.rsf, t.value);
    if (!f || MEPM.ro) return;
    if (f === 'skshow') return mepmCmd('skhide');
    if (f === 'skpair' || f === 'skdn' || f === 'skturns') return mepmCmd(f, t.value);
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
    `<select id="mepmSysSel" style="max-width:15em" aria-label="Система сборки" title="Система: канализация, ХВС, ГВС, рециркуляция — и серия деталей">` +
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
      `<div class="mepm-seg" role="group" aria-label="Режим"><button data-m="arch" title="Вернуться в архитектурный режим: система останется единой сборкой">Архитектура</button><button class="on" aria-pressed="true" title="Инженерия (MEP): ручная сборка системы">MEP</button></div>` +
      `<span class="mepm-sys" style="--c:${esc((Y && Y.col && Y.col.port) || '#a08060')}" title="${esc(Y ? Y.n : '')}">` +
      (ro ? esc(Y ? Y.n : '') : mepmSysSel()) +
      `</span>` +
      `<label class="mepm-lab" title="Что показано">Показ <select id="mepmShow">${MEP_SHOW.map(([k, n]) => `<option value="${esc(k)}" ${k === MEPM.show ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>` +
      `<label class="mepm-lab" title="Отсечение вида">Отсечение <select id="mepmScope">${MEP_SCOPE.map(([k, n]) => `<option value="${esc(k)}" ${k === MEPM.scope ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>` +
      `<div class="mepm-seg mepm-sm" id="mepmVar" role="group" aria-label="Вариант системы"><button data-v="auto" title="Автотрасса: ручная сборка убирается в память проекта">Авто</button><button data-v="man" title="Ручная сборка: автотрасса убирается в память проекта">Вручную</button></div>` +
      // the place of the switches of other tasks (the plane of the work, …) in the row of the mode
      // the working plane (mrs1): the floor or a vertical one, the camera along its normal — the slot of the switches of the view of the work
      `<span class="mepm-slot" id="mepmBarSlot" role="group" aria-label="Плоскость и вид">` +
      (ro
        ? ''
        : `<label class="mepm-lab mepm-wp" title="Рабочая плоскость: пол или вертикальная — стена, ось стояка, две точки (клавиша П)">Плоскость <select id="mepmWp" aria-label="Рабочая плоскость">${MEP_WP.map(([k, n]) => `<option value="${esc(k)}">${esc(n)}</option>`).join('')}</select></label>` +
          `<button data-c="wpview" class="mepm-tb mepm-wpv" aria-label="По нормали" data-tip="По нормали" title="Камера по нормали к рабочей плоскости: точная сборка узла на стене">` +
          mepmIco('wpview') +
          `</button>`) +
      `</span>` +
      `<span class="mepm-grow"></span>` +
      (ro ? `<span class="mepm-roinfo">только просмотр</span>` : '') +
      `<button data-c="exit" class="pri" title="Выйти из режима (Esc): сборка — единый объект проекта">Готово</button></div>` +
      (ro
        ? ''
        : `<div class="mepm-tools" id="mepmTools" role="toolbar" aria-label="Команды сборки">` +
          `<div class="mepm-tg" id="mepmToolG" role="group" aria-label="Инструменты">` +
          MEP_TOOLS.filter(r => !r[3])
            .map(([c, n, t]) => mepmToolBtn(c, n, t))
            .join('') +
          `</div><i></i>` +
          `<button data-c="undo" class="mepm-tb" title="Отменить (Ctrl+Z)" aria-label="Отменить" data-tip="Отменить">` +
          mepmIco('undo') +
          `</button><button data-c="redo" class="mepm-tb" title="Вернуть (Ctrl+Y)" aria-label="Вернуть" data-tip="Вернуть">` +
          mepmIco('redo') +
          `</button><i></i>` +
          `<span class="mepm-morew"><button id="mepmMoreB" class="mepm-tb" aria-haspopup="true" aria-expanded="false" aria-label="Ещё команды" data-tip="Ещё" title="Ещё команды: разъединить, копировать, состыковать, автотрасса">⋯</button>` +
          `<span class="mepm-more" id="mepmMore" role="menu" hidden>` +
          MEP_TOOLS.filter(r => r[3])
            .map(([c, n, t]) => mepmMoreBtn(c, n, t))
            .join('') +
          `<button data-c="group" title="Выбрать всё соединённое с выбранной деталью">` +
          mepmIco('group') +
          `<span>Выбрать соединённое</span></button>` +
          `<button id="mepmAuto" hidden title="Автотрасса этажа станет сборкой (один шаг отмены); автотрасса останется в памяти проекта"><span>Открыть автотрассу в MEP</span></button></span></span></div>` +
          `<div class="mepm-pal" id="mepmPal"></div>` +
          `<div class="mepm-float" id="mepmFloat" role="toolbar" aria-label="Действия с выбранной деталью" hidden></div>`) +
      `<div class="mepm-prog" id="mepmProg" role="status" hidden><span></span><progress max="1" value="0"></progress><button data-c="skstop" title="Остановить сборку (Esc): ничего не изменится">Отмена</button></div>` +
      `<div class="mepm-side" id="mepmSide"></div>` +
      (ro
        ? ''
        : `<div class="mepm-hint" id="mepmHint"><span id="mepmHintT"></span><label id="mepmDynW" hidden><span></span><input type="text" inputmode="decimal" aria-label="Число"></label>` +
          `<button id="mepmHelpB" class="mepm-helpb" title="Полная справка по режиму" aria-label="Справка по режиму">?</button></div>` +
          `<div class="mepm-help" id="mepmHelp" hidden><button data-help class="mepm-helpx" aria-label="Закрыть справку">×</button><div class="mepm-h">Справка MEP-режима</div><p id="mepmHelpT"></p>` +
          `<p>Клавиши: R — 15°, Q — 45°, W — 90°, F — 180° (Shift — обратно); L — закрепить / открепить; Tab — другой порт; X / Y / Z — по оси; число — длина или угол; Delete — удалить; Ctrl+Z / Ctrl+Y — отмена / возврат; B — свернуть палитру; П — рабочая плоскость; Esc — шаг назад, затем выход.</p>` +
          `<p>Правая кнопка мыши по детали — меню действий. Действия с выбранной деталью — на панели рядом с ней.</p></div>`)
  );
  if (MEPUIS.root.parentNode !== V3.host) V3.host.appendChild(MEPUIS.root);
  MEPUI.side = mepmSideDraw;
  MEPUI.toolbar = mepmBarDraw;
  MEPUI.hint = mepmHintSet;
  MEPUI.dyn = mepmDynOpen;
  MEPUI.progress = mepmProgress;
  MEPV.after = mepmFloatPlace;
  mepmSideDraw();
  mepmHintSet(MEPUIS.hint);
  mepmDraw();
}
/** Removes the panels of the mode. */
export function mepmUIOff() {
  if (MEPUIS.root && MEPUIS.root.parentNode) MEPUIS.root.parentNode.removeChild(MEPUIS.root);
  MEPUI.side = MEPUI.toolbar = MEPUI.hint = MEPUI.dyn = MEPUI.progress = () => {};
  MEPV.after = null;
  MEPUIS.more = MEPUIS.help = false;
}
