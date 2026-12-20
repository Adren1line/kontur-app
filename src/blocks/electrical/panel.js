/**
 * blocks/electrical/panel
 *
 * Electrical panel: enclosure, DIN modules layout, drawing and 3D.
 */
import { bus } from '../../core/bus.js';
import { S, uid } from '../../core/document.js';
import { clamp, fmtNum, plural } from '../../core/geom.js';
import { changed, pushUndo } from '../../core/history.js';
import { MB } from '../../core/mesh.js';
import { groupStats, renderMEP } from '../../ui/mep-dialog.js';
import { DEVK, brkA, cableMm, groupOf, panelDesignations } from '../routing/index.js';
import { esc, escNum } from '../uikit/index.js';
import { glCreate, meshGroup } from '../view3d/index.js';
import { elecSchemeSvg } from '../views/index.js';
import {
  busModules,
  busPick,
  busReach,
  comb3D,
  dinModelsKey,
  duct3D,
  modPoles,
  module3D,
  moduleSvg
} from './din-modules.js';
import { PWNAME, panelChannels, panelWireClash, termsSvg, wires3D, wiresSvg } from './panel-wiring.js';
import { panelPsuModules } from './power-supplies.js';

// the 3D of the panel depends on which library models of the devices are loaded (a loaded model replaces the stub)
DEVK.panel.k3 = () => dinModelsKey();

/* ---------- electrical panel (simplified, editable module list) ---------- */
/**
 * Kinds of the modules of the panel: n — the name, w — the width in modules of 17.5 mm by default (the standard one of the kind), wv — the
 * widths a device of the kind comes in when the makers differ (the property «Ширина, модулей» of the device, `m.wd`), r — the rating.
 * Widths by the makers' documents, see «База знаний Контур/20 Источники/Ширины аппаратов щита.md»; read a device's width by `modW(m)`.
 */
export const MODL = {
  main2: { n: 'Вводной автомат 2P', w: 2, r: 'C40' },
  relay: { n: 'Реле напряжения', w: 2, r: '63 А' },
  surge: { n: 'УЗИП, тип 2', w: 2, r: '' },
  meter: { n: 'Счётчик электроэнергии на DIN', w: 4, r: '' },
  uzoF: { n: 'УЗО противопожарное 2P', w: 2, r: '63 А / 100 мА' },
  uzo: { n: 'УЗО 2P', w: 2, r: '40 А / 30 мА' },
  rcbo: { n: 'Дифавтомат 1P+N', w: 2, wv: [1, 2], r: 'C16 / 30 мА' },
  mcb1: { n: 'Автомат 1P', w: 1, r: 'C16' },
  mcb2: { n: 'Автомат 2P', w: 2, r: 'C16' },
  mcb3: { n: 'Автомат 3P', w: 3, r: 'C25' },
  cont: { n: 'Контактор модульный', w: 1, wv: [1, 2], r: '25 А' },
  imp: { n: 'Импульсное реле', w: 1, r: '16 А' },
  dinsock: { n: 'Розетка на DIN-рейку', w: 2.5, r: '16 А' },
  timer: { n: 'Таймер / астрореле', w: 2, r: '' },
  blank: { n: 'Резерв (заглушка)', w: 1, r: '' },
  // power supplies on DIN (Mean Well HDR), by width in modules — selected by psuPlan()
  psu1: { n: 'Блок питания на DIN (Mean Well HDR-15)', w: 1, r: '' },
  psu2: { n: 'Блок питания на DIN (Mean Well HDR-30)', w: 2, r: '' },
  psu3: { n: 'Блок питания на DIN (Mean Well HDR-60)', w: 3, r: '' },
  psu4: { n: 'Блок питания на DIN (Mean Well HDR-100)', w: 4, r: '' },
  psu6: { n: 'Блок питания на DIN (Mean Well HDR-150)', w: 6, r: '' }
};
const BOXES = [12, 18, 24, 36, 48, 54, 72];
/**
 * Width of a device of the panel in modules: its own `m.wd` when the kind has that choice (`MODL[k].wv`), else the width of the kind.
 * @param {{k:string,wd?:number}} m device of the panel (`S.x.panel.mods` item)
 * @returns {number} width in modules of 17.5 mm
 */
export function modW(m) {
  const M = MODL[m.k] || { w: 1 };
  if (m.k === 'nbus' || m.k === 'pebus') {
    // a bus bar: the width of the model that has enough screws for the lines of the panel (din-modules.js busPick)
    const rec = busPick(m.k, S.x.panel.mods);
    if (rec) return busModules(rec);
  }
  return M.wv && M.wv.includes(+m.wd) ? +m.wd : M.w;
}
function buildPanel() {
  const P_ = S.x.panel;
  const st = groupStats();
  let Ptot = 0;
  for (const [, s] of st) Ptot += s.P;
  const I = (Ptot * 0.7) / 230;
  const main = [25, 32, 40, 50, 63].find(a => a >= I * 1.25) || 63;
  const mods = [];
  const add_ = (k, r, g, label) => mods.push({ id: uid(), k, r: r ?? MODL[k].r, g: g || [], label: label || '' });
  add_('main2', 'C' + Math.max(32, main));
  if (P_.head.meter) add_('meter');
  if (P_.head.relay) add_('relay');
  if (P_.head.surge) add_('surge');
  if (P_.head.uzoF) add_('uzoF');
  const uz = [];
  for (const g of S.elec.groups) {
    const b = String(g.brk);
    if (b === '—') continue;
    const A = brkA(b) || 16;
    if (/Диф/i.test(b)) add_('rcbo', `C${A} / 30 мА`, [g.n], g.name);
    else if (/УЗО/i.test(b)) uz.push({ g, A });
    else add_('mcb1', 'C' + A, [g.n], g.name);
  }
  for (let i = 0; i < uz.length; i += 4) {
    const ch = uz.slice(i, i + 4);
    add_(
      'uzo',
      '40 А / 30 мА',
      ch.map(x => x.g.n),
      'УЗО для групп ' + ch.map(x => x.g.n).join(', ')
    );
    for (const x of ch) add_('mcb1', 'C' + x.A, [x.g.n], x.g.name);
  }
  // power supplies of 24/48 V consumers placed in the panel, behind their own breaker
  const psu = panelPsuModules();
  if (psu.length) {
    add_('mcb1', 'C6', [], 'Блоки питания 24/48 В');
    for (const m of psu) add_(m.k, m.r, [], m.label);
  }
  // the N and PE buses for the outgoing lines
  add_('nbus', '', [], 'Шина N');
  add_('pebus', '', [], 'Шина PE');
  P_.mods = mods;
  P_.auto = true;
}
export function panelSize() {
  const used = S.x.panel.mods.reduce((s, m) => s + modW(m), 0);
  const need = Math.ceil(used * 1.2);
  const box = S.x.panel.box || BOXES.find(b => b >= need) || 72;
  return { used, need, box, row: box <= 24 ? 12 : box % 18 === 0 ? 18 : 12 };
}
/* electrical panel (enclosure, manual DIN assembly, 3D to scale)
        engineering wire routing (orthogonal, walls, chases, corrugation) */
DEVK.swx = { f: 'switch', n: 'Переключатель перекрёстный', kw: 'Перекрёстный', mount: 'wall', z: 900, pw: 0, box: 1 };
DEVK.swp2 = {
  f: 'switch',
  n: 'Переключатель проходной 2-клавишный',
  kw: 'Проходной2',
  mount: 'wall',
  z: 900,
  pw: 0,
  box: 1
};
Object.assign(MODL, {
  mcb1n: { n: 'Автомат 1P+N', w: 2, wv: [1, 2], r: 'C16' },
  mcb4: { n: 'Автомат 3P+N', w: 4, r: 'C25' },
  cross: { n: 'Кросс-модуль распределительный', w: 4, r: '100 А' },
  nbus: { n: 'Шина N на DIN-рейку', w: 4, r: '' },
  pebus: { n: 'Шина PE на DIN-рейку', w: 4, r: '' },
  ind: { n: 'Индикатор наличия фазы', w: 1, r: '' }
});
/* more kinds of modules: relays, smart devices, terminals (shapes in din-modules.js) */
Object.assign(MODL, {
  uzoA: { n: 'УЗО 2P, тип A', w: 2, r: '40 А / 30 мА' },
  uzo4: { n: 'УЗО 4P', w: 4, r: '40 А / 30 мА' },
  surge4: { n: 'УЗИП 3P+N, тип 2', w: 4, r: '' },
  meter3: { n: 'Счётчик трёхфазный на DIN', w: 7, r: '' },
  // single-phase meter of 6 modules (owner decision 2026-12-06), drawn by the model of the library
  meter6: { n: 'Счётчик электроэнергии на DIN, 6 модулей', w: 6, r: '' },
  irel: { n: 'Реле промежуточное', w: 1, r: '16 А' },
  vrel: { n: 'Реле контроля напряжения', w: 2, r: '40 А' },
  smart: { n: 'Умное реле (Wi-Fi / Zigbee)', w: 2, r: '16 А' },
  dim: { n: 'Диммер модульный', w: 2, r: '500 Вт' },
  rgb: { n: 'RGB-контроллер LED на DIN', w: 4, r: '' },
  gw: { n: 'Шлюз умного дома (Zigbee / KNX)', w: 4, r: '' },
  term: { n: 'Клеммы на DIN (3 шт)', w: 1, r: '4 мм²' },
  cont4: { n: 'Контактор модульный 4P', w: 3, r: '40 А' },
  // a conditional Wi-Fi controller (owner rule 2026-12-06): a box on its ears with an antenna lying along the row, the place is the box and the antenna
  wifi: { n: 'Wi-Fi-контроллер (условная модель)', w: 16, r: '' }
});
const PBOX = {
  12: [1, 12, 265, 310],
  18: [1, 18, 370, 310],
  24: [2, 12, 265, 500],
  36: [2, 18, 370, 500],
  48: [4, 12, 265, 750],
  54: [3, 18, 370, 640],
  72: [4, 18, 370, 800]
}; // ряды, мод/ряд, Ш, В (ориентир.)
/** Half of the height of the cable duct between the rows (`duct3D`), mm. */
const DUCT_HALF = 14.5;
const RAIL = 125,
  MOD_W = 17.5,
  MOD_H = 90,
  MOD_D = 70;
/** Rail TS35×7,5 (EN 60715): width 35, the back 27, the depth 7.5, the wall 1; the rail ends 10 mm short of the outer face of the side walls. */
const RAIL_END = 10,
  RAIL_DEPTH = 7.5;
/**
 * The planes of a panel in the depth (y of the panel 3D, −y out of the wall; box — the plane of the mounting side of the box): the face of
 * the mounting plate `yp`, the flange faces of the rail `yFl`, the front plane of the modules `yM`.
 * @param {{fl?: boolean, D: number}} L panelLayout()
 * @returns {{yB: number, yp: number, yFl: number, yM: number}}
 */
export function panelDepths(L) {
  const yB = L.fl ? L.D - 2 : 0;
  const yp = yB - 1.5 - 2;
  const yFl = yp - RAIL_DEPTH;
  return { yB, yp, yFl, yM: yFl - MOD_D };
}
/** Length of the DIN rail of a panel, mm: the width of the box less 2 × 10 mm (the same number in the 3D and in the list of parts). */
function railLength(W) {
  return Math.round(W - 2 * RAIL_END);
}
const PMOUNT = { surface: 'Накладной (на стену)', flush: 'Встраиваемый (в нишу)' };
const PDOOR = { open: 'Дверца открыта', closed: 'Дверца закрыта', none: 'Без дверцы (вид)' };
export function panelDims() {
  const P_ = S.x.panel;
  const sz = panelSize();
  const b = PBOX[sz.box] || PBOX[72];
  const [rows, per, W, H] = b;
  const fl = P_.mount === 'flush';
  const D = fl ? 95 : 110;
  const y0 = (H - rows * RAIL) / 2 + RAIL / 2;
  return {
    rows,
    per,
    W,
    H,
    D,
    box: sz.box,
    fl,
    railY: i => y0 + i * RAIL,
    frame: fl ? { W: W + 50, H: H + 50, t: 12 } : null,
    niche: fl ? { W: W + 20, H: H + 20, D: D + 5 } : null
  };
}
export function panelLayout() {
  const P_ = S.x.panel;
  const d = panelDims();
  const rows = Array.from({ length: d.rows }, () => ({ items: [], used: 0 }));
  let r = 0;
  for (const m of P_.mods) {
    const w = modW(m);
    let ri;
    if (m.row != null) ri = clamp(m.row, 0, d.rows - 1);
    else {
      while (r < d.rows - 1 && rows[r].used + w > d.per) r++;
      ri = r;
    }
    const R = rows[ri];
    R.items.push({ m, x: R.used, w });
    R.used += w;
  }
  rows.forEach((R, i) => {
    R.over = R.used > d.per;
    R.y = d.railY(i);
  });
  return { ...d, rowsL: rows, x0: (d.W - d.per * MOD_W) / 2 };
}
function freezeRows() {
  const L = panelLayout();
  L.rowsL.forEach((R, i) =>
    R.items.forEach(it => {
      it.m.row = i;
    })
  );
}
const MODCOL = k =>
  /^uzo|rcbo/.test(k)
    ? '#3a6fd8'
    : k === 'main2' || k === 'mcb4'
      ? '#d0443a'
      : k === 'relay' || k === 'vrel'
        ? '#e9ab45'
        : /^surge/.test(k)
          ? '#d84a3a'
          : /^meter/.test(k)
            ? '#3a3f45'
            : /^psu/.test(k)
              ? '#8d949c'
              : /bus|cross/.test(k)
                ? '#c8a24a'
                : k === 'blank'
                  ? '#c9ced4'
                  : k === 'smart' || k === 'gw' || k === 'rgb'
                    ? '#2d5fa8'
                    : '#2b2f35';
/** Designations of the modules in the order of the panel: QF1, QF2…, QD1…, FV1… (the same ones as in the diagram). */
const panelDes = () => panelDesignations().byMod;
const BRK_RUN = k => /^(mcb|main2|rcbo)/.test(k);
export function panelSvgMM(selId) {
  const L = panelLayout();
  const des = panelDes();
  const pad = 34,
    W = L.W,
    H = L.H;
  const vb = [-pad, -pad, W + 2 * pad + 40, H + 2 * pad + 40];
  let s = `<svg id="pnSvg" viewBox="${vb.join(' ')}" role="img" aria-label="Сборка щита в масштабе">`;
  if (L.fl)
    s += `<rect x="${(W - L.frame.W) / 2}" y="${(H - L.frame.H) / 2}" width="${L.frame.W}" height="${L.frame.H}" rx="6" fill="#d9dde1" stroke="#8b939d" stroke-width="1"/>`;
  s += `<rect x="0" y="0" width="${W}" height="${H}" rx="5" fill="#eef0f2" stroke="#5d656f" stroke-width="1.4"/><rect x="9" y="9" width="${W - 18}" height="${H - 18}" rx="2" fill="#e1e4e8"/>`;
  // cable ducts between the rows
  L.rowsL.forEach((R, i) => {
    const nx = L.rowsL[i + 1];
    if (!nx) return;
    const y = (R.y + nx.y) / 2;
    s += `<rect x="${L.x0 - 14}" y="${y - 13}" width="${L.per * MOD_W + 28}" height="26" fill="#c9cdd1"/>`;
    for (let x = L.x0 - 10; x < L.x0 + L.per * MOD_W + 10; x += 8)
      s += `<rect x="${x}" y="${y - 13}" width="4.5" height="26" fill="#d8dbde"/>`;
  });
  s += wiresSvg(L, PW.sel);
  L.rowsL.forEach((R, i) => {
    const x1 = L.x0 - 12,
      x2 = L.x0 + L.per * MOD_W + 12;
    s += `<rect x="${x1}" y="${R.y - 17.5}" width="${x2 - x1}" height="35" fill="#a9b0b8"/>`;
    for (let x = x1 + 6; x < x2 - 6; x += 12.5)
      s += `<rect x="${x}" y="${R.y - 3}" width="6" height="6" rx="1" fill="#8b939d"/>`;
    s += `<text x="${W + 8}" y="${R.y + 4}" font-size="10" font-weight="600" fill="${R.over ? '#d23c3c' : '#5d656f'}">ряд ${i + 1}</text><text x="${W + 8}" y="${R.y + 16}" font-size="9" fill="${R.over ? '#d23c3c' : '#5d656f'}">${R.used}/${L.per} мод.</text>`;
    if (R.over)
      s += `<rect x="${x1 - 3}" y="${R.y - 50}" width="${x2 - x1 + 6}" height="100" fill="none" stroke="#d23c3c" stroke-width="1.5" stroke-dasharray="4 3"/>`;
    for (const it of R.items) {
      const m = it.m,
        X = L.x0 + it.x * MOD_W,
        Y = R.y - MOD_H / 2,
        w = it.w * MOD_W;
      const on = m.id === selId;
      const grp = m.g && m.g.length ? 'гр. ' + m.g.join(', ') : m.k === 'main2' ? 'ввод' : '';
      s +=
        `<g data-mi="${esc(m.id)}" style="cursor:grab"><title>${esc(((des.get(m.id) || '') + ' ' + ((MODL[m.k] || {}).n || m.k) + ' ' + (m.r || '') + (m.label ? ' — ' + m.label : '')).trim())}</title>` +
        moduleSvg(
          m,
          m.k,
          X,
          Y,
          w,
          MODCOL(m.k),
          on,
          des.get(m.id) || '',
          /bus$/.test(m.k) ? busPick(m.k, S.x.panel.mods) : null
        ) +
        (grp
          ? `<text x="${X + w / 2}" y="${Y + MOD_H + 9}" font-size="7" fill="#3a4049" text-anchor="middle">${esc(grp)}</text>`
          : '') +
        '</g>';
    }
    // the comb bus over every run of breakers
    let run = null;
    const flush = () => {
      if (run && run.n > 1)
        s += `<rect x="${esc(run.a + 1)}" y="${R.y - 45 + 2}" width="${run.b - run.a - 2}" height="4" rx="1.5" fill="#e8b84a" stroke="#b38a2e" stroke-width="0.4"/>`;
      run = null;
    };
    for (const it of R.items) {
      const X = L.x0 + it.x * MOD_W;
      if (BRK_RUN(it.m.k) && it.m.k !== 'main2') {
        if (run && Math.abs(run.b - X) < 0.5) {
          run.b = X + it.w * MOD_W;
          run.n++;
        } else {
          flush();
          run = { a: X, b: X + it.w * MOD_W, n: 1 };
        }
      } else flush();
    }
    flush();
  });
  if (PW.mode) s += termsSvg(L, PW.pick);
  const sb = 100;
  s += `<g transform="translate(0,${H + 24})"><rect x="0" y="0" width="${sb}" height="4" fill="#5d656f"/><text x="${sb + 6}" y="5" font-size="10" fill="#3a4049">100 мм</text><text x="${W}" y="5" font-size="10" fill="#3a4049" text-anchor="end">${W}×${H}×${L.D} мм${L.fl ? ` · ниша ${L.niche.W}×${L.niche.H}×${L.niche.D}` : ''}</text></g>`;
  return s + '</svg>';
}
let PSEL = null;
/** Drawing wires by hand in the assembly: the mode, the first terminal picked, the colour, the selected wire. */
const PW = { mode: false, pick: null, c: 'L', sel: null };
const PPAL = [
  ['Ввод и учёт', ['main2', 'mcb4', 'meter', 'meter6', 'meter3', 'relay', 'vrel', 'surge', 'surge4', 'uzoF']],
  ['Защита групп', ['mcb1', 'mcb1n', 'mcb2', 'mcb3', 'rcbo', 'uzo', 'uzoA', 'uzo4']],
  ['Управление', ['cont', 'cont4', 'imp', 'irel', 'timer', 'dim', 'ind', 'dinsock']],
  ['Умный дом', ['smart', 'gw', 'rgb', 'wifi', 'psu2', 'psu4']],
  ['Распределение', ['cross', 'nbus', 'pebus', 'term', 'blank']]
];
function renderPanelAsm(el) {
  const P_ = S.x.panel;
  P_.mount = P_.mount || 'surface';
  P_.door = P_.door || 'open';
  const L = panelLayout();
  const sel = P_.mods.find(m => m.id === PSEL);
  const sz = panelSize();
  const over = L.rowsL.map((R, i) => (R.over ? i + 1 : 0)).filter(Boolean);
  const pd = S.ents.filter(e => e.type === 'dev' && e.kind === 'panel');
  const ck = (id, k, t) =>
    `<label class="fl mep-fl"><input type="checkbox" id="${id}" ${P_.head[k] ? 'checked' : ''}>${t}</label>`;
  el.innerHTML = `<p class="hint">Щит в масштабе 1:1 по модулю 17,5 мм: перетаскивайте аппараты мышью между местами и рядами, щёлкните — чтобы изменить. Палитра слева добавляет аппарат в выбранный ряд. Та же модель стоит в сцене у устройства «Щит»${pd.length ? '' : ' (сейчас в проекте его нет — поставьте инструментом «Щит» в разделе Инженерия)'}. Размеры корпусов ориентировочные.</p>
  <div class="kpis"><div class="kpi"><b>${sz.used}</b><span>модулей занято</span></div><div class="kpi"><b>${escNum(L.box)}</b><span>модулей в корпусе</span></div><div class="kpi"><b>${L.W}×${L.H}×${L.D}</b><span>${PMOUNT[P_.mount]}, мм</span></div><div class="kpi"><b class="${over.length ? 'bad' : ''}">${over.length ? 'ряд ' + over.join(', ') : 'нет'}</b><span>перегрузка рядов</span></div></div>
  <div class="btnrow mep-row"><label class="fl mep-fl">Тип <select id="pnMount">${Object.entries(PMOUNT)
    .map(([k, v]) => `<option value="${k}" ${P_.mount === k ? 'selected' : ''}>${v}</option>`)
    .join('')}</select></label>
   <label class="fl mep-fl">Корпус <select id="pnBox"><option value="0">авто</option>${BOXES.map(b => `<option value="${b}" ${P_.box === b ? 'selected' : ''}>${b} мод. (${PBOX[b][0]}×${PBOX[b][1]})</option>`).join('')}</select></label>
   <label class="fl mep-fl">В сцене <select id="pnDoor">${Object.entries(PDOOR)
     .map(([k, v]) => `<option value="${k}" ${P_.door === k ? 'selected' : ''}>${v}</option>`)
     .join('')}</select></label></div>
  <div class="pnwrap"><div class="pnpal">${PPAL.map(([g, ks]) => `<div class="sech">${g}</div>` + ks.map(k => `<button class="btn" data-pa="${k}" title="${esc(MODL[k].n)}"><span class="mw" style="width:${MODL[k].w * 9}px;background:${MODCOL(k)}"></span>${esc(MODL[k].n)}</button>`).join('')).join('')}</div>
   <div class="pnsvg">${panelSvgMM(PSEL)}</div>
   <div class="pnedit">${
     sel
       ? `<div class="sech">Аппарат</div><div class="form mep-form1"><label>Тип<select data-pe="k">${Object.entries(
           MODL
         )
           .map(([k, v]) => `<option value="${k}" ${k === sel.k ? 'selected' : ''}>${esc(v.n)}</option>`)
           .join(
             ''
           )}</select></label><label>Номинал<input data-pe="r" value="${esc(sel.r || '')}"></label>${MODL[sel.k] && MODL[sel.k].wv ? `<label>Ширина, модулей<select data-pe="wd">${MODL[sel.k].wv.map(v => `<option value="${escNum(v)}" ${v === modW(sel) ? 'selected' : ''}>${escNum(v)}${v === MODL[sel.k].w ? ' (типовая)' : ''}</option>`).join('')}</select></label>` : ''}<label>Группы (через запятую)<input data-pe="g" value="${esc((sel.g || []).join(', '))}"></label><label>Подпись<input data-pe="label" value="${esc(sel.label || '')}"></label><label>Ряд<select data-pe="row">${L.rowsL.map((_, i) => `<option value="${i}" ${(sel.row ?? L.rowsL.findIndex(R => R.items.some(it => it.m === sel))) === i ? 'selected' : ''}>${i + 1}</option>`).join('')}</select></label></div>
     <div class="btnrow"><button class="btn" id="pnL">◀</button><button class="btn" id="pnR">▶</button><button class="btn" id="pnDup">Копия</button><button class="btn" id="pnDel">Удалить</button></div>`
       : '<p class="hint">Выберите аппарат на щите. Перетаскивание — изменить место или ряд.</p>'
   }
     <div class="sech mep-mt8">Вводные аппараты <span class="hint">(пересоберут щит)</span></div>${ck('pnRelay', 'relay', 'Реле напряжения')}${ck('pnUzoF', 'uzoF', 'УЗО 100 мА')}${ck('pnSurge', 'surge', 'УЗИП')}${ck('pnMeter', 'meter', 'Счётчик в щите')}
     <div class="btnrow"><button class="btn pri" id="pnAuto">Собрать заново по группам</button></div>
     <div class="sech mep-mt10">Провода в щите</div>
     <label class="fl mep-fl"><input type="checkbox" id="pnAutoW" ${P_.autoW === false ? '' : 'checked'}>Разводка автоматически (по схеме щита)</label>
     <label class="fl">Цвет жилы<select id="pnWc">${Object.entries(PWNAME)
       .map(([k, v]) => `<option value="${k}" ${PW.c === k ? 'selected' : ''}>${v}</option>`)
       .join('')}</select></label>
     <div class="btnrow"><button class="btn ${PW.mode ? 'pri' : ''}" id="pnWire">${PW.mode ? 'Готово' : 'Нарисовать провод'}</button>${PW.sel != null ? '<button class="btn" id="pnWDel">Удалить провод</button>' : ''}</div>
     <p class="hint">${PW.mode ? (PW.pick ? 'Щёлкните второй зажим — провод проложится по кабель-каналу.' : 'Щёлкните зажим аппарата (кружок у винта) или винт шины N / PE. Свой провод — щелчок по нему, затем «Удалить».') : `Своих проводов: ${(P_.wires || []).length}. Автоматические — тонкие, свои — толще.`}</p>
     <label class="fl mep-fl"><input type="checkbox" id="pnCover" ${P_.cover === false ? '' : 'checked'}>Лицевая панель в 3D (сними, чтобы видеть провода)</label></div></div>`;
  const re = () => {
    changed();
    renderMEP();
  };
  const q = x => el.querySelector(x);
  q('#pnAuto').onclick = () => {
    pushUndo();
    buildPanel();
    PSEL = null;
    re();
  };
  for (const [id, k] of [
    ['pnRelay', 'relay'],
    ['pnUzoF', 'uzoF'],
    ['pnSurge', 'surge'],
    ['pnMeter', 'meter']
  ])
    q('#' + id).onchange = ev => {
      pushUndo();
      P_.head[k] = ev.target.checked;
      buildPanel();
      re();
    };
  q('#pnBox').onchange = ev => {
    pushUndo();
    P_.box = +ev.target.value;
    re();
  };
  q('#pnMount').onchange = ev => {
    pushUndo();
    P_.mount = ev.target.value;
    re();
  };
  q('#pnDoor').onchange = ev => {
    pushUndo();
    P_.door = ev.target.value;
    re();
  };
  q('#pnAutoW').onchange = ev => {
    pushUndo();
    P_.autoW = ev.target.checked;
    re();
  };
  q('#pnCover').onchange = ev => {
    pushUndo();
    P_.cover = ev.target.checked;
    re();
  };
  q('#pnWc').onchange = ev => {
    PW.c = ev.target.value;
  };
  q('#pnWire').onclick = () => {
    PW.mode = !PW.mode;
    PW.pick = null;
    renderMEP();
  };
  if (q('#pnWDel'))
    q('#pnWDel').onclick = () => {
      pushUndo();
      P_.wires.splice(PW.sel, 1);
      PW.sel = null;
      re();
    };
  el.querySelectorAll('[data-term]').forEach(c =>
    c.addEventListener('pointerdown', ev => {
      ev.preventDefault();
      ev.stopPropagation();
      const k = c.dataset.term;
      if (!PW.pick) PW.pick = k;
      else if (PW.pick !== k) {
        pushUndo();
        (P_.wires = P_.wires || []).push({ a: PW.pick, b: k, c: PW.c });
        PW.pick = null;
        changed();
      }
      renderMEP();
    })
  );
  el.querySelectorAll('[data-wi]').forEach(pth =>
    pth.addEventListener('pointerdown', ev => {
      ev.stopPropagation();
      PW.sel = +pth.dataset.wi;
      renderMEP();
    })
  );
  el.querySelectorAll('[data-pa]').forEach(
    b =>
      (b.onclick = () => {
        pushUndo();
        freezeRows();
        const k = b.dataset.pa;
        const Lr = panelLayout();
        let ri = sel ? (sel.row ?? 0) : Lr.rowsL.findIndex(R => R.used + MODL[k].w <= Lr.per);
        if (ri < 0) ri = Lr.rows - 1;
        const m = { id: uid(), k, r: MODL[k].r, g: [], label: '', row: ri };
        if (sel) P_.mods.splice(P_.mods.indexOf(sel) + 1, 0, m);
        else {
          const last = Lr.rowsL[ri].items.slice(-1)[0];
          if (last) P_.mods.splice(P_.mods.indexOf(last.m) + 1, 0, m);
          else P_.mods.push(m);
        }
        P_.auto = false;
        PSEL = m.id;
        re();
      })
  );
  if (sel) {
    el.querySelectorAll('[data-pe]').forEach(
      inp =>
        (inp.onchange = () => {
          pushUndo();
          const k = inp.dataset.pe;
          if (k === 'g')
            sel.g = inp.value
              .split(/[,\s]+/)
              .map(Number)
              .filter(x => x > 0);
          else if (k === 'row') {
            freezeRows();
            sel.row = +inp.value;
          } else if (k === 'wd') {
            freezeRows();
            sel.wd = +inp.value;
          } else sel[k] = inp.value;
          if (k === 'k') {
            sel.r = MODL[sel.k].r;
            delete sel.wd;
          }
          P_.auto = false;
          re();
        })
    );
    const nb = d => {
      freezeRows();
      const L2 = panelLayout();
      const R = L2.rowsL[sel.row];
      const i = R.items.findIndex(it => it.m === sel);
      const j = i + d;
      if (j < 0 || j >= R.items.length) return;
      const a = P_.mods.indexOf(sel),
        b = P_.mods.indexOf(R.items[j].m);
      P_.mods[a] = R.items[j].m;
      P_.mods[b] = sel;
    };
    q('#pnL').onclick = () => {
      pushUndo();
      nb(-1);
      P_.auto = false;
      re();
    };
    q('#pnR').onclick = () => {
      pushUndo();
      nb(1);
      P_.auto = false;
      re();
    };
    q('#pnDel').onclick = () => {
      pushUndo();
      P_.mods.splice(P_.mods.indexOf(sel), 1);
      PSEL = null;
      P_.auto = false;
      re();
    };
    q('#pnDup').onclick = () => {
      pushUndo();
      freezeRows();
      const m = { ...JSON.parse(JSON.stringify(sel)), id: uid() };
      P_.mods.splice(P_.mods.indexOf(sel) + 1, 0, m);
      PSEL = m.id;
      P_.auto = false;
      re();
    };
  }
  const svg = q('#pnSvg');
  const pt = ev => {
    const p = svg.createSVGPoint();
    p.x = ev.clientX;
    p.y = ev.clientY;
    return p.matrixTransform(svg.getScreenCTM().inverse());
  };
  svg.querySelectorAll('[data-mi]').forEach(g =>
    g.addEventListener('pointerdown', ev => {
      ev.preventDefault();
      const id = g.dataset.mi;
      const s0 = pt(ev);
      let moved = false;
      try {
        g.setPointerCapture(ev.pointerId);
      } catch (_) {}
      const mv = e2 => {
        const p = pt(e2);
        const dx = p.x - s0.x,
          dy = p.y - s0.y;
        if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
        g.setAttribute('transform', `translate(${dx},${dy})`);
        g.style.opacity = 0.75;
      };
      const up = e2 => {
        g.removeEventListener('pointermove', mv);
        g.removeEventListener('pointerup', up);
        if (!moved) {
          PSEL = id;
          renderMEP();
          return;
        }
        const p = pt(e2);
        pushUndo();
        freezeRows();
        const m = P_.mods.find(x => x.id === id);
        const Ld = panelLayout();
        let ri = 0,
          bd = 1e9;
        Ld.rowsL.forEach((R, i) => {
          const d = Math.abs(R.y - p.y);
          if (d < bd) {
            bd = d;
            ri = i;
          }
        });
        const slot = (p.x - Ld.x0) / MOD_W;
        P_.mods.splice(P_.mods.indexOf(m), 1);
        m.row = ri;
        const L2 = panelLayout();
        const tg = L2.rowsL[ri].items.find(it => it.x + it.w / 2 > slot);
        if (tg) P_.mods.splice(P_.mods.indexOf(tg.m), 0, m);
        else {
          const li = L2.rowsL[ri].items.slice(-1)[0];
          if (li) P_.mods.splice(P_.mods.indexOf(li.m) + 1, 0, m);
          else P_.mods.push(m);
        }
        P_.auto = false;
        PSEL = id;
        changed();
        renderMEP();
      };
      g.addEventListener('pointermove', mv);
      g.addEventListener('pointerup', up);
    })
  );
}

/* ---------- the panel tab: assembly, 3D, single-line diagram, checks, list of devices ---------- */
let PTAB = 'asm';
const PTABS = [
  ['asm', 'Сборка'],
  ['3d', '3D'],
  ['scheme', 'Однолинейная схема'],
  ['checks', 'Проверки'],
  ['list', 'Ведомость аппаратов']
];
/** Draws the «Щит» tab into `el`: the second row of tabs (.wtabs.sub) and the chosen section (assembly, 3D, scheme, checks, list). */
export function renderPanelTab(el) {
  const P_ = S.x.panel;
  if (!P_.mods.length) buildPanel();
  const ck = panelChecks();
  const nb = ck.filter(c => c.lvl === 'bad').length,
    nw = ck.filter(c => c.lvl === 'warn').length;
  el.innerHTML = `<div class="wtabs sub" role="tablist" aria-label="Разделы щита">${PTABS.map(
    ([k, n]) =>
      `<button type="button" class="${PTAB === k ? 'on' : ''}" data-ptab="${k}" role="tab" aria-selected="${PTAB === k}">${n}${k === 'checks' && nb + nw ? ` <span class="pnbadge ${nb ? 'bad' : 'warn'}">${nb + nw}</span>` : ''}</button>`
  ).join('')}</div><div class="pnbody"></div>`;
  el.querySelectorAll('[data-ptab]').forEach(
    b =>
      (b.onclick = () => {
        PTAB = b.dataset.ptab;
        renderPanelTab(el);
      })
  );
  const body = el.querySelector('.pnbody');
  if (PTAB === 'asm') renderPanelAsm(body);
  else if (PTAB === '3d') renderPanel3D(body);
  else if (PTAB === 'scheme')
    body.innerHTML = `<p class="hint">Однолинейная схема по группам проекта — та же, что ставится на лист «Схемы». Номиналы и кабели берутся из групп (Электрика → Группы) и сборки щита.</p><div class="pnsch">${elecSchemeSvg().svg}</div>`;
  else if (PTAB === 'checks') body.innerHTML = checksHTML(ck);
  else body.innerHTML = listHTML();
}
/** The checks of the panel: what is wrong, why and what to do (with the rule it comes from). */
function panelChecks() {
  const P_ = S.x.panel,
    L = panelLayout(),
    sz = panelSize();
  const out = [];
  const put = (lvl, t, d) => out.push({ lvl, t, d });
  const over = L.rowsL.map((R, i) => (R.over ? i + 1 : 0)).filter(Boolean);
  if (over.length)
    put(
      'bad',
      `Ряд ${over.join(', ')}: аппараты не помещаются на DIN-рейку`,
      `В ряду ${L.per} ${plural(L.per, 'модуль', 'модуля', 'модулей')}. Перенесите аппараты в другой ряд или возьмите корпус больше.`
    );
  else
    put(
      'ok',
      'Аппараты помещаются в ряды',
      `${sz.used} ${plural(sz.used, 'модуль', 'модуля', 'модулей')} из ${L.box}.`
    );
  const free = L.box - sz.used;
  if (free < L.box * 0.2)
    put(
      'warn',
      `Резерв мест ${free} мод. — меньше 20 %`,
      'Для будущих линий принято оставлять не меньше 20 % мест (СП 256.1325800, п. 13.2). Возьмите корпус на ступень больше.'
    );
  else
    put(
      'ok',
      `Резерв мест ${free} мод. (${Math.round((100 * free) / L.box)} %)`,
      'Не меньше 20 % — для будущих линий.'
    );
  const main = P_.mods.find(m => m.k === 'main2' || m.k === 'mcb4');
  const grpA = S.elec.groups.map(g => brkA(String(g.brk)) || 0);
  const maxA = Math.max(0, ...grpA);
  const mainA = main ? brkA(String(main.r)) || 0 : 0;
  if (!main)
    put('bad', 'Нет вводного аппарата', 'Поставьте вводной автомат или выключатель нагрузки (палитра «Ввод и учёт»).');
  else if (mainA && maxA && mainA <= maxA)
    put(
      'warn',
      `Вводной ${main.r} не больше самого крупного группового (${maxA} А)`,
      'Для селективности вводной должен быть хотя бы на ступень больше любого группового: при КЗ в группе первым отключается групповой.'
    );
  else if (main) put('ok', `Вводной ${main.r}: выше групповых (до ${maxA} А)`, 'Селективность по номиналам соблюдена.');
  const st = groupStats();
  const IDOP = { 1.5: 17, 2.5: 25, 4: 35, 6: 42, 10: 60 };
  for (const g of S.elec.groups) {
    const b = String(g.brk);
    if (b === '—') continue;
    const A = brkA(b) || 0;
    const mm = cableMm(g.cable) || 0;
    const Id = IDOP[mm] || 0;
    if (A && Id && A > Id)
      put(
        'bad',
        `Гр. ${g.n} «${g.name}»: автомат ${A} А больше допустимого тока кабеля ${mm} мм² (${Id} А)`,
        'Автомат должен защищать кабель (ПУЭ 3.1.10, табл. 1.3.4): возьмите кабель толще или автомат меньше.'
      );
    const P = (st.get(g.n) || {}).P || 0;
    if (A && P / 230 > A)
      put(
        'warn',
        `Гр. ${g.n}: расчётный ток ${fmtNum(P / 230, 1)} А больше номинала автомата ${A} А`,
        'Разделите группу или увеличьте номинал вместе с сечением кабеля.'
      );
    const socket = S.ents.some(d => d.type === 'dev' && d.group === g.n && DEVK[d.kind] && DEVK[d.kind].f === 'socket');
    const rcd = /Диф|УЗО/i.test(b) || P_.mods.some(m => /^uzo|rcbo/.test(m.k) && (m.g || []).includes(g.n));
    if (socket && !rcd)
      put(
        'warn',
        `Гр. ${g.n} «${g.name}»: розеточная линия без УЗО`,
        'Розеточные группы защищают УЗО 30 мА (ПУЭ 7.1.79). Поставьте дифавтомат или УЗО на группу.'
      );
  }
  for (const m of P_.mods.filter(m => /^uzo/.test(m.k) && m.k !== 'uzoF')) {
    const In = parseFloat(String(m.r)) || 40;
    const sumA = (m.g || []).reduce((a, n) => a + (brkA(String(groupOf(n).brk)) || 0), 0);
    const Ip = (m.g || []).reduce((a, n) => a + ((st.get(n) || {}).P || 0), 0) / 230;
    if (Ip > In)
      put(
        'bad',
        `УЗО ${m.r}: нагрузка групп ${fmtNum(Ip, 1)} А больше его номинала`,
        'Номинал УЗО — не меньше расчётного тока групп за ним. Возьмите УЗО больше или разделите группы.'
      );
    else if (sumA > In * 1.6)
      put(
        'warn',
        `УЗО ${m.r}: за ним автоматы на ${sumA} А`,
        'УЗО не защищено от перегрузки само: номинал УЗО — на ступень выше суммы с коэффициентом спроса или поставьте перед ним автомат.'
      );
  }
  if (!P_.mods.some(m => m.k === 'nbus') || !P_.mods.some(m => m.k === 'pebus'))
    put(
      'warn',
      'Нет шин N и PE на DIN-рейке',
      'Нулевые и защитные проводники групп собирают на шинах (ПУЭ 7.1.68 — PE и N раздельно). Добавьте шины из палитры «Распределение».'
    );
  else {
    const lines = S.elec.groups.filter(g => String(g.brk) !== '—').length;
    const pick = busPick('pebus', P_.mods);
    const cap = pick
      ? P_.mods.filter(m => m.k === 'pebus').length * pick.meta.bus.n
      : P_.mods.filter(m => m.k === 'pebus').reduce((a, m) => a + (MODL[m.k].w * 17.5) / 7, 0);
    if (lines > cap)
      put(
        'warn',
        `Шина PE: ${Math.floor(cap)} ${plural(Math.floor(cap), 'место', 'места', 'мест')} на ${lines} ${plural(lines, 'линию', 'линии', 'линий')}`,
        'Каждому защитному проводнику — свой зажим. Добавьте шину или возьмите длиннее.'
      );
    else put('ok', 'Шины N и PE есть', `Мест на шине PE: ${Math.floor(cap)}, линий: ${lines}.`);
  }
  // an upright bar (ШНИ, TDM) stands across the rail: its ends must stay clear of the cable ducts between the rows (and of the walls of the box)
  L.rowsL.forEach((R, i) => {
    for (const it of R.items) {
      const rc = /bus$/.test(it.m.k) ? busReach(busPick(it.m.k, P_.mods)) : null;
      if (!rc) continue;
      const room = {
        up: i > 0 ? RAIL / 2 - DUCT_HALF : R.y - 12,
        down: i < L.rowsL.length - 1 ? RAIL / 2 - DUCT_HALF : L.H - R.y - 12
      };
      const over = Math.max(rc.up - room.up, rc.down - room.down);
      if (over > 0.5)
        put(
          'warn',
          `Шина ${it.m.k === 'nbus' ? 'N' : 'PE'} (ряд ${i + 1}) стоит вертикально и выходит на ${Math.round(over)} мм за кабель-канал`,
          `Изолятор шины надет на рейку, сама шина идёт поперёк неё: ${Math.round(rc.up)} мм вверх и ${Math.round(rc.down)} мм вниз от рейки, до кабель-канала ${Math.round(Math.min(room.up, room.down))} мм. Возьмите шину короче (меньше отверстий) или поставьте две.`
        );
    }
  });
  // the wires of the panel in 3D: wire against wire, the bus bar, a device, the comb
  const clash = panelWireClash(L);
  if (clash.length)
    put(
      'warn',
      `Провода пересекаются: ${clash.length}`,
      `${clash
        .slice(0, 4)
        .map(c => c.msg)
        .join(
          '; '
        )}${clash.length > 4 ? '; …' : ''}. Подведите провода к шине петлями по порядку винтов (внутренняя — к верхнему винту) или переставьте провод на другой винт.`
    );
  if (!P_.head.surge)
    put(
      'info',
      'УЗИП не установлен',
      'Для частного дома с воздушным вводом УЗИП тип 2 обязателен (ПУЭ 7.1.22, СП 256), для квартиры — по решению проектировщика.'
    );
  return out;
}
function checksHTML(ck) {
  const ic = { ok: '✓', warn: '!', bad: '✕', info: 'i' };
  return `<p class="hint">Проверки по нормам, которые видно на этапе сборки щита. Всё, что отмечено, можно исправить в «Сборке» или в группах (Электрика → Группы).</p><div class="pnchk">${ck
    .map(
      c =>
        `<div class="pnck ${esc(c.lvl)}"><span class="pnci">${ic[c.lvl]}</span><div><b>${esc(c.t)}</b><div class="hint">${esc(c.d)}</div></div></div>`
    )
    .join('')}</div>`;
}
function listHTML() {
  const P_ = S.x.panel,
    L = panelLayout(),
    des = panelDes();
  const rows = P_.mods.map((m, i) => {
    const M = MODL[m.k] || { n: m.k, w: 1 };
    const g = m.g && m.g.length ? 'гр. ' + m.g.join(', ') : '';
    return `<tr><td>${i + 1}</td><td><b>${esc(des.get(m.id) || '')}</b></td><td>${esc(M.n)}</td><td>${esc(m.r || '')}</td><td>${escNum(modPoles(m.k, modW(m)))}</td><td>${escNum(modW(m))}</td><td>${esc([g, m.label].filter(Boolean).join(' · '))}</td></tr>`;
  });
  const runs = L.rowsL.reduce((a, R) => a + R.items.filter(it => BRK_RUN(it.m.k) && it.m.k !== 'main2').length, 0);
  return `<p class="hint">Перечень аппаратов щита в порядке установки, с позиционными обозначениями по ГОСТ 2.710 — для схемы и для сборщика.</p>
  <table class="pntbl"><thead><tr><th>№</th><th>Поз.</th><th>Аппарат</th><th>Номинал</th><th>Полюсов</th><th>Модулей</th><th>Назначение</th></tr></thead><tbody>${rows.join('')}</tbody></table>
  <table class="pntbl mep-mt10"><thead><tr><th colspan="2">Корпус и комплектующие</th></tr></thead><tbody>
  <tr><td>Корпус ${esc(PMOUNT[P_.mount || 'surface'])}, ${escNum(L.box)} ${plural(L.box, 'модуль', 'модуля', 'модулей')} (${escNum(L.rows)}×${escNum(L.per)})</td><td>${L.W}×${L.H}×${L.D} мм</td></tr>
  <tr><td>DIN-рейка TS35</td><td>${L.rows} × ${escNum(railLength(L.W))} мм</td></tr>
  <tr><td>Шина-гребёнка (по рядам автоматов)</td><td>${runs} ${plural(runs, 'полюсное место', 'полюсных места', 'полюсных мест')}</td></tr>
  <tr><td>Кабель-канал перфорированный 25×40</td><td>${Math.max(0, L.rows - 1)} × ${Math.round(L.per * MOD_W + 28)} мм</td></tr>
  </tbody></table>`;
}
/* 3D of the panel in the tab: its own small view (orbit, zoom) of the same model as in the scene */
const PV = { r: null };
function renderPanel3D(el) {
  el.innerHTML =
    '<p class="hint">Модель щита как в сцене: тяните — повернуть, колесо — приблизить, правая кнопка — сдвинуть. Вид дверцы — в «Сборке» (В сцене).</p><div class="pn3d"></div>';
  const host = el.querySelector('.pn3d');
  if (!window.THREE || !THREE.OrbitControls) {
    host.textContent = '3D-библиотека не загрузилась.';
    return;
  }
  if (!PV.r) {
    const r = glCreate(
      'panel',
      { antialias: true, alpha: true },
      {
        onRelease: () => {
          // the tab is closed for long: the context goes back to the browser, the next opening builds a new one
          if (PV.ro) PV.ro.disconnect();
          PV.ro = null;
          PV.r = null;
          PV.g = null;
        },
        onRestored: () => PV.r && PV.r.render(PV.scene, PV.cam)
      }
    );
    if (!r) {
      host.textContent = '3D недоступно: браузер не дал WebGL.';
      return;
    }
    r.outputEncoding = THREE.sRGBEncoding;
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xf4f1ea, 0x3a4048, 0.8));
    const d = new THREE.DirectionalLight(0xffffff, 0.75);
    d.position.set(-0.6, -1.6, 1.2);
    scene.add(d);
    const cam = new THREE.PerspectiveCamera(30, 1, 5, 1e5);
    cam.up.set(0, 0, 1);
    const ctl = new THREE.OrbitControls(cam, r.domElement);
    ctl.screenSpacePanning = true;
    Object.assign(PV, { r, scene, cam, ctl, g: null });
    ctl.addEventListener('change', () => PV.r.render(PV.scene, PV.cam));
    PV.ro = new ResizeObserver(() => {
      const h = PV.r.domElement.parentNode;
      if (!h) return;
      const w = h.clientWidth,
        hh = h.clientHeight;
      if (!w || !hh) return;
      PV.r.setSize(w, hh, false);
      PV.cam.aspect = w / hh;
      PV.cam.updateProjectionMatrix();
      PV.r.render(PV.scene, PV.cam);
    }).observe(r.domElement);
  }
  host.appendChild(PV.r.domElement);
  PV.r.domElement.style.width = '100%';
  PV.r.domElement.style.height = '100%';
  if (!PV.busOn) {
    // a model of a device came from the network: the 3D of the tab is built again
    PV.busOn = true;
    bus.on('libmodel', () => {
      if (!PV.r || !PV.g || !PV.scene) return;
      PV.scene.remove(PV.g);
      PV.g = panelMeshes({ z: panelDims().H / 2 });
      PV.scene.add(PV.g);
      PV.r.render(PV.scene, PV.cam);
    });
  }
  if (PV.g) PV.scene.remove(PV.g);
  const L = panelDims();
  PV.g = panelMeshes({ z: L.H / 2 });
  PV.scene.add(PV.g);
  const R = Math.max(L.W, L.H);
  PV.ctl.target.set(0, -L.D / 2, L.H / 2);
  PV.cam.position.set(R * 0.35, -R * 2.3, L.H / 2 + R * 0.25);
  PV.ctl.update();
  requestAnimationFrame(() => {
    const w = host.clientWidth,
      h = host.clientHeight;
    if (w && h) {
      PV.r.setSize(w, h, false);
      PV.cam.aspect = w / h;
      PV.cam.updateProjectionMatrix();
    }
    PV.r.render(PV.scene, PV.cam);
  });
}
/* panel 3D in device-local coords: x across, -y out of the wall, z up; centre at e.z; e.meshes — an array that receives the meshes (tests) */
export function panelMeshes(e) {
  const L = panelLayout();
  const P_ = S.x.panel;
  const mb = MB();
  const W = L.W,
    H = L.H,
    D = L.D,
    z0 = (e.z || 1700) - H / 2,
    t = 1.5;
  const fl = L.fl;
  const yF = fl ? -2 : -D,
    yB = fl ? D - 2 : 0; // front / back planes
  const box = (x0, y0, zz0, x1, y1, zz1, c) =>
    mb.box(
      Math.min(x0, x1),
      Math.min(y0, y1),
      Math.min(zz0, zz1),
      Math.max(x0, x1),
      Math.max(y0, y1),
      Math.max(zz0, zz1),
      c
    );
  mb.tag(fl ? 'Корпус щита встраиваемый' : 'Корпус щита накладной');
  const C1 = '#e3e6e9';
  box(-W / 2, yB - t, z0, W / 2, yB, z0 + H, C1);
  mb.smooth(true);
  mb.rbox(-W / 2, yF, z0, -W / 2 + 3, yB, z0 + H, 1.4, C1, 2);
  mb.rbox(W / 2 - 3, yF, z0, W / 2, yB, z0 + H, 1.4, C1, 2);
  mb.rbox(-W / 2, yF, z0, W / 2, yB, z0 + 3, 1.4, C1, 2);
  mb.rbox(-W / 2, yF, z0 + H - 3, W / 2, yB, z0 + H, 1.4, C1, 2);
  mb.smooth(false);
  mb.tag('Монтажная панель');
  box(-W / 2 + 8, yB - t - 2, z0 + 8, W / 2 - 8, yB - t, z0 + H - 8, '#d4d8dc');
  if (fl) {
    mb.tag('Рамка встраиваемого щита');
    const fw = L.frame.W / 2,
      fh = L.frame.H / 2,
      zc = z0 + H / 2;
    box(-fw, -12, zc - fh, fw, -2, zc - H / 2, '#f1f2f3');
    box(-fw, -12, zc + H / 2, fw, -2, zc + fh, '#f1f2f3');
    box(-fw, -12, zc - H / 2, -W / 2, -2, zc + H / 2, '#f1f2f3');
    box(W / 2, -12, zc - H / 2, fw, -2, zc + H / 2, '#f1f2f3');
  }
  mb.tag('Кабельные вводы');
  for (const s_ of [-1, 1])
    for (let i = 0; i < 3; i++) {
      mb.cyl(
        -W / 3 + (i * W) / 3,
        (yF + yB) / 2,
        s_ > 0 ? z0 + H : z0 - 8,
        s_ > 0 ? z0 + H + 8 : z0,
        11,
        '#8b939d',
        14
      );
    }
  // the rail stands on the face of the mounting plate with its back (no gap), the flange faces are 7.5 mm in front of it,
  // the front plane of the modules is MOD_D in front of the flange faces
  const { yp, yFl, yM } = panelDepths(L); // face of the mounting plate, flange faces of the rail, module front plane
  mb.tag('DIN-рейки');
  const ra = -railLength(W) / 2,
    rb = railLength(W) / 2;
  // the run of the modules (the ducts and the cover slots follow it)
  const xa = L.x0 - W / 2 - 12,
    xb = L.x0 - W / 2 + L.per * MOD_W + 12;
  for (const R of L.rowsL) {
    const zr = z0 + H - R.y,
      yr = yFl;
    // top-hat rail TS35: the back web on the plate, the walls, the front flanges
    box(ra, yr + 6.5, zr - 13.5, rb, yr + 7.5, zr + 13.5, '#a9b0b8');
    for (const sg of [-1, 1]) {
      box(ra, yr, zr + sg * 12.5, rb, yr + 7.5, zr + sg * 13.5, '#a9b0b8');
      box(ra, yr, zr + sg * 13.5, rb, yr + 1, zr + sg * 17.5, '#a9b0b8');
    }
  }
  // cable ducts between the rows (on the back plate)
  for (const y of panelChannels(L).ducts) duct3D(mb, xa, xb, z0 + H - y, yp + 1);
  for (const R of L.rowsL) {
    const zr = z0 + H - R.y;
    let run = null;
    const flush = () => {
      if (run && run.n > 1) comb3D(mb, run.a, run.b, zr, yM, run.k);
      run = null;
    };
    for (const it of R.items) {
      const m = it.m,
        x0 = L.x0 - W / 2 + it.x * MOD_W,
        w = it.w * MOD_W;
      module3D(
        mb,
        m.k,
        x0,
        w,
        zr,
        yM,
        MODCOL(m.k),
        (MODL[m.k] || {}).n,
        /bus$/.test(m.k) ? busPick(m.k, P_.mods) : null
      );
      if (BRK_RUN(m.k) && m.k !== 'main2') {
        if (run && Math.abs(run.b - x0) < 0.5) {
          run.b = x0 + w;
          run.n++;
        } else {
          flush();
          run = { a: x0, b: x0 + w, n: 1, k: m.k };
        }
      } else flush();
    }
    flush();
  }
  // the wires inside
  wires3D(mb, L, z0, yM, yB - t);
  // the front cover with slots for the rows; the empty places of a row closed with blank caps
  if (P_.cover !== false) {
    mb.tag('Лицевая панель (фальшпанель)');
    const yc0 = yM + 10.5,
      yc1 = yM + 12,
      CV = '#eceef0';
    const zs = L.rowsL.map(R => z0 + H - R.y).sort((a, b) => b - a);
    let top = z0 + H - t;
    for (const zr of zs) {
      box(-W / 2 + t, yc0, zr + 23, W / 2 - t, yc1, top, CV);
      box(-W / 2 + t, yc0, zr - 23, xa + 12, yc1, zr + 23, CV);
      box(xb - 12, yc0, zr - 23, W / 2 - t, yc1, zr + 23, CV);
      top = zr - 23;
    }
    box(-W / 2 + t, yc0, z0 + t, W / 2 - t, yc1, top, CV);
    mb.tag('Заглушки свободных мест');
    for (const R of L.rowsL) {
      const zr = z0 + H - R.y;
      for (let k = R.used; k < L.per; k++) {
        const x0 = L.x0 - W / 2 + k * MOD_W;
        mb.rbox(x0 + 0.3, yM - 0.5, zr - 22.5, x0 + MOD_W - 0.3, yc1, zr + 22.5, 1.5, '#e6e8ea', 1);
      }
    }
  }
  const smoke = '#8f9aa6';
  const doorAt = open_ => {
    mb.tag('Дверца щита');
    if (!open_) {
      box(-W / 2 + 2, yF - 16, z0 + 2, W / 2 - 2, yF - 13, z0 + 16, '#e3e6e9');
      box(-W / 2 + 2, yF - 16, z0 + H - 16, W / 2 - 2, yF - 13, z0 + H - 2, '#e3e6e9');
      box(-W / 2 + 2, yF - 16, z0 + 16, -W / 2 + 16, yF - 13, z0 + H - 16, '#e3e6e9');
      box(W / 2 - 16, yF - 16, z0 + 16, W / 2 - 2, yF - 13, z0 + H - 16, '#e3e6e9');
      mb.box(-W / 2 + 16, yF - 15, z0 + 16, W / 2 - 16, yF - 14, z0 + H - 16, smoke, 0.32);
      mb.tag('Замок дверцы');
      mb.rbox(W / 2 - 13, yF - 22, z0 + H / 2 - 24, W / 2 - 5, yF - 16, z0 + H / 2 + 24, 3, '#c9ced3', 2);
    } else {
      const yd = yF - 16;
      box(-W / 2 - 3, yd - (W - 4), z0 + 2, -W / 2, yd, z0 + 16, '#e3e6e9');
      box(-W / 2 - 3, yd - (W - 4), z0 + H - 16, -W / 2, yd, z0 + H - 2, '#e3e6e9');
      box(-W / 2 - 3, yd - (W - 4), z0 + 16, -W / 2, yd - (W - 4) + 14, z0 + H - 16, '#e3e6e9');
      box(-W / 2 - 3, yd - 14, z0 + 16, -W / 2, yd, z0 + H - 16, '#e3e6e9');
      mb.box(-W / 2 - 2, yd - (W - 4) + 14, z0 + 16, -W / 2 - 1, yd - 14, z0 + H - 16, smoke, 0.32);
    }
    mb.tag('Петли дверцы');
    for (const zz of [z0 + 40, z0 + H - 40]) mb.cyl(-W / 2 - 2, yF - 14, zz - 12, zz + 12, 3.5, '#9aa1a9', 12);
  };
  if (P_.door === 'closed') doorAt(false);
  else if (P_.door === 'open') doorAt(true);
  const ms = mb.meshes();
  if (e.meshes) e.meshes.push(...ms); // the tagged meshes for the tests (pos, tag)
  return meshGroup(ms, { edges: false });
}
