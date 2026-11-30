/**
 * blocks/hvac/air-panel
 *
 * Window «Расчёт климата»: air exchange by rooms, cooling loads and air conditioners, duct networks (flows, sections,
 * pressure, dampers), noise, collisions, quantities, norms. Buttons write the results into the model (one undo each).
 */
import { S } from '../../core/document.js';
import { changed, pushUndo } from '../../core/history.js';
import { selectAndShow } from '../../ui/side-panel.js';
import { defineTools } from '../commands/index.js';
import { DEVK, secTxt, sysOf } from '../routing/index.js';
import { esc, openWindow } from '../uikit/index.js';
import {
  AV_KIND,
  avApplyNet,
  avApplyRoomFlows,
  avCity,
  avCooling,
  avKind,
  avNoise,
  avNorm,
  avPeople,
  avSeparate,
  avSystems,
  avTSum
} from './air-calc.js';
import { hvacClashes, hvacQty } from './hvac-clash.js';
import { ventVelColorSet } from './vent-api.js';

let avTab = 'air';
let avMsg = '';
const avN = (v, d = 0) => (v == null || !isFinite(v) ? '—' : (+v).toFixed(d).replace('.', ','));
const avKw = W => avN(W / 1000, 1);

const AV_TABS = [
  ['air', 'Воздух'],
  ['cool', 'Холод'],
  ['net', 'Сети'],
  ['clash', 'Коллизии'],
  ['qty', 'Объёмы'],
  ['norm', 'Нормы']
];
let avWin = null;
/** Builds the «Расчёт климата» window once (frame of uikit/window.js, six tabs, the body #avbody) and returns its element; the window is shown by the caller. */
function avEnsure() {
  let m = document.getElementById('avdlg');
  if (m) return m;
  avWin = openWindow({
    id: 'avdlg',
    title: 'Расчёт климата',
    size: 'l',
    cls: 'avwin',
    closeId: 'avClose',
    tabs: AV_TABS.map(([k, n]) => ({ k, n })),
    tab: avTab,
    onTab: k => {
      avTab = k;
      renderAirCalc();
    },
    body: '<div class="avb" id="avbody"></div>'
  });
  m = avWin.el;
  m.addEventListener('click', avClick);
  m.addEventListener('change', avChange);
  return m;
}
export function openAirCalc(t) {
  if (!S.vent) return;
  if (t) avTab = t;
  avEnsure().hidden = false;
  renderAirCalc();
}
const avTbl = (head, rows) =>
  `<div class="tblwrap"><table class="mtbl"><thead><tr>${head.map(h => (h[0] === '#' ? `<th class="n">${h.slice(1)}</th>` : `<th>${h}</th>`)).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
const avLv = (ok, txt) =>
  `<span class="${ok === true ? 'ok' : ok === 'warn' ? 'warn' : ok ? '' : 'bad'}">${txt}</span>`;

/** The hint of the tabs that count by rooms when there are no rooms in the project. */
const AV_NO_ROOMS =
  '<div class="avmsg">Нет помещений: поставьте пол / помещение (команда ПОМЕЩЕНИЕ или «Пол» в разделе Интерьер) — расчёт идёт по помещениям.</div>';
function avAirTab() {
  const C = avCooling(),
    R = C.R,
    N = avNorm();
  if (!R.rows.length) return AV_NO_ROOMS;
  const rows = R.rows.map(r => {
    const sOk = !r.sup || r.hs >= r.sup * 0.9,
      eOk = !r.ex || r.he >= r.ex * 0.9;
    const noise = r.terms.map(avNoise).reduce((m, x) => Math.max(m, x.L), 0);
    const lim = ['living', 'bed', 'kitliv'].includes(r.k) ? N.noise : N.noiseOther;
    return `<tr data-sel="${esc(r.z.id)}"><td>${esc(r.z.name || '—')}</td><td>${AV_KIND[r.k]}</td><td class="n">${avN(r.A, 1)}</td><td class="n">${esc(r.ppl || '')}</td><td class="n">${r.sup ? avN(r.sup) : ''}</td><td class="n">${r.sup ? avLv(sOk, avN(r.hs)) : r.hs ? avN(r.hs) : ''}</td><td class="n">${r.ex ? avN(r.ex) : ''}</td><td class="n">${r.ex ? avLv(eOk, avN(r.he)) : r.he ? avN(r.he) : ''}</td><td class="n">${noise ? avLv(noise <= lim || 'warn', noise) : ''}</td></tr>`;
  });
  const bal = R.sHave && R.eHave ? Math.abs(R.sHave - R.eHave) / Math.max(R.sHave, R.eHave) : 0;
  return `<div class="avsum"><div><b>${avN(R.need)} м³/ч</b>расчётный воздухообмен</div><div><b>${avN(R.sHave)} / ${avN(R.sReq)}</b>приток: есть / норма</div><div><b>${avN(R.eHave)} / ${avN(R.eReq)}</b>вытяжка: есть / норма</div><div><b>${avN(R.ach, 2)} 1/ч</b>кратность (мин. ${N.minAch})</div><div><b>${avLv(bal <= 0.15 || 'warn', avN(bal * 100) + ' %')}</b>дисбаланс</div></div>
${avTbl(['Помещение', 'Тип', '#м²', '#Чел', '#Приток норма', '#есть', '#Вытяжка норма', '#есть', '#Шум, дБА'], rows)}
<div class="avmsg">Норма: жилые — ${N.person} м³/ч на человека (не менее ${N.perM2} м³/ч·м² при площади менее 20 м² на человека), кухня ${N.kitchen}, ванная ${N.bath}, туалет ${N.wc}, гардеробная ${N.ward} обмен/ч. Число людей и тип — в свойствах помещения (люди: поле «ppl»). Шум — по скорости на решётке.</div>
<div class="btnrow"><button class="btn pri" data-av="rooms" title="Раздать нормативный приток и вытяжку по решёткам каждого помещения поровну">Расходы по нормам</button></div>`;
}
function avCoolTab() {
  const C = avCooling();
  if (!C.loads.size) return AV_NO_ROOMS;
  const rows = [...C.loads].map(([z, l]) => {
    const top = l.parts
      .slice()
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(p => `${esc(p[0])} ${avN(p[1])}`)
      .join('; ');
    return `<tr data-sel="${esc(z.id)}"><td>${esc(z.name || '—')}</td><td class="n">${avN(l.A, 1)}</td><td class="n">${avKw(l.Q)}</td><td class="n">${avN(l.perM2)}</td><td class="n">${C.served.has(z) ? '✓' : ''}</td><td title="${esc(l.parts.map(p => p[0] + ': ' + p[1] + ' Вт').join('\n'))}">${top}</td></tr>`;
  });
  const acs = C.acs.map(
    a =>
      `<tr data-sel="${esc(a.ac.id)}"><td>${esc({ split: 'Настенный', duct: 'Канальный', cassette: 'Кассетный' }[a.ac.kind] || a.ac.kind)} ${esc(a.cap)} кВт</td><td>${esc(a.rooms.map(z => z.name).join(', ') || '—')}</td><td class="n">${avKw(a.Q)}</td><td>${a.ok ? avLv(true, 'хватает') : avLv(false, 'мало — нужен ' + (a.fit ? a.fit + ' кВт' : 'второй блок'))}</td></tr>`
  );
  return `<div class="avsum"><div><b>${avKw(C.total)} кВт</b>теплопритоки всего</div><div><b>${avN(avTSum(), 1)} °C</b>снаружи летом (${esc(avCity())})</div><div><b>${avN(avNorm().tIn)} °C</b>внутри</div><div><b>${avKw(C.acs.reduce((s, a) => s + a.cap * 1000, 0))} кВт</b>кондиционеров</div></div>
${avTbl(['Помещение', '#м²', '#кВт', '#Вт/м²', '#Конд.', 'Главное'], rows)}
${acs.length ? avTbl(['Кондиционер', 'Обслуживает', '#Нагрузка, кВт', 'Проверка'], acs) : '<div class="avmsg">Кондиционеров нет. Подбор: блок ≥ нагрузка помещения + 10 %.</div>'}
<div class="avmsg">Модель упрощённая: солнце через окна по стороне света (север плана — из привязки проекта), теплопередача окон, стен и кровли, люди 125 Вт, освещение 12 Вт/м², кухня 800 Вт, приток после рекуператора. Город — в настройках отопления.</div>`;
}
function avNetTab() {
  const nets = avSystems();
  if (!nets.length) return '<div class="avmsg">Нет систем с воздуховодами.</div>';
  return (
    nets
      .map(net => {
        const sy = sysOf(net.sys);
        if (!net.ok)
          return `<div class="sech">${esc(net.sys)} · ${esc(sy.name || '')}</div><div class="avmsg bad">${esc(net.msg)}</div>`;
        const rows = net.order.map(pc => {
          const e = pc.d;
          const sec = e ? secTxt(e) : `${pc.part ? esc(pc.part.kind) : 'камера'} Ø${avN(pc.e.d)}`;
          const room = pc.cap ? (pc.cap - pc.flow) / pc.cap : 0;
          return `<tr${e ? ` data-sel="${esc(e.id)}"` : ''}><td>${sec}${pc.leg ? ' · забор' : ''}</td><td class="n">${avN(pc.L, 1)}</td><td class="n">${avN(pc.flow)}${pc.assumed ? '*' : ''}</td><td class="n">${avN(pc.F * 1e4, 0)}</td><td class="n">${avLv(pc.v <= pc.vmax * 1.1 || false, avN(pc.v, 1))} / ${avN(pc.vmax, 1)}</td><td class="n">${avN(pc.R, 2)}</td><td class="n">${avN(pc.zeta * pc.pd, 1)}</td><td class="n">${avN(pc.dp, 1)}</td><td class="n">${avLv(room >= 0 ? true : 'warn', avN(room * 100, 0) + ' %')}</td></tr>`;
        });
        const trows = net.terms.map(r => {
          const bad = r.flowD > 0 && Math.abs(r.dev) >= 0.15;
          return `<tr data-sel="${esc(r.t.id)}"><td>${esc(r.t.virtual ? 'Стояк на ' + r.t.lvName : DEVK[r.t.kind] ? DEVK[r.t.kind].n : r.t.kind === 'plen' ? 'Адаптер решётки' : r.t.kind)}</td><td class="n">${avN(r.flowD)}</td><td class="n">${avN(r.flowAct)}</td><td class="n">${avLv(!bad, (r.dev > 0 ? '+' : '') + avN(r.dev * 100, 0) + ' %')}</td><td class="n">${avN(r.P, 0)}</td><td>${r.damper ? 'дроссель-клапан' : ''}</td></tr>`;
        });
        const damp = net.terms.filter(t => t.damper).length;
        const mach = net.machine
          ? `<div><b>${avN(net.need)} / ${net.avail != null ? avN(net.avail) : '—'} Па</b>нужно / машина даёт при ${avN(net.Qt)} м³/ч</div><div><b>${avLv(!net.short, avN(net.Q) + ' м³/ч')}</b>рабочая точка (факт)</div>`
          : '';
        return `<div class="sech">${esc(net.sys)} · ${esc(sy.name || '')} — ${esc(net.srcName)} · ${net.dir < 0 ? 'вытяжка / забор' : 'приток'}</div>
<div class="avsum"><div><b>${avN(net.Qt)} м³/ч</b>расход системы (по решёткам)</div><div><b>${avN(net.crit)} Па</b>потери по главной ветке${net.intake ? ' (+ забор ' + avN(net.intake) + ')' : ''}</div>${mach}<div><b>${net.terms.filter(t => !t.t.virtual).length}</b>решёток</div><div><b>${damp ? avLv('warn', damp) : 0}</b>нужны регулирующие клапаны</div></div>
${net.short ? `<div class="avmsg bad">Машина не вытягивает: нужно ${avN(net.need)} Па при ${avN(net.Qt)} м³/ч, располагаемое ${avN(net.avail)} Па — расход упадёт до ${avN(net.Q)} м³/ч. Увеличьте сечения (Подобрать сечения) или возьмите машину мощнее.</div>` : ''}
${avTbl(['Участок', '#L, м', '#м³/ч', '#F, см²', '#v / рек., м/с', '#R, Па/м', '#Z, Па', '#ΔP, Па', '#Запас'], rows)}
${avTbl(['Решётка', '#Проект, м³/ч', '#Факт, м³/ч', '#±', '#P, Па', 'Коррекция'], trows)}`;
      })
      .join('') +
    `<div class="btnrow"><button class="btn" data-av="velcol" title="Окрасить воздуховоды на плане по скорости: зелёный — в норме, жёлтый — около рекомендуемой, красный — выше">${S.vent.velColor ? 'Скорости на плане: вкл' : 'Скорости на плане: выкл'}</button><button class="btn pri" data-av="sizes" title="Разрезать воздуховоды в тройниках и по расчёту выставить сечения участков по рекомендуемым скоростям (с подтверждением, один шаг отмены)">Подобрать сечения</button></div>
<div class="avmsg">Расход участков не вводится: он считается от проектных расходов решёток (* — поровну по сечениям). Трение — по Альтшулю (оцинковка 0,1; ПВХ 0,05; гибкий 2 мм), потери Z = Σζ·ρv²/2, отводы, переходы, тройники по долям расхода, решётка с камерой не менее ${avNorm().dpTerm} Па; факт — рабочая точка машины и распределение по сопротивлениям ветвей. Скорости: магистраль ${avNorm().vMain}, ответвления ${avN(avNorm().vLeaf, 1)}, в спальни ${avN(avNorm().vBed, 1)} м/с. Высота сечения — не больше запотолочного пространства.</div>`
  );
}
function avClashTab() {
  const L = hvacClashes();
  if (!L.length) return '<div class="ok">Коллизий нет.</div>';
  const nm = {
    hard: 'Пересечение',
    soft: 'Мало места',
    slab: 'Перекрытие',
    ceil: 'Ниже потолка',
    wall: 'Проход стены'
  };
  const rows = L.map(
    c =>
      `<tr data-sel="${esc(c.a)}"><td class="${c.lvl === 'bad' ? 'bad' : c.lvl === 'warn' ? 'warn' : ''}">${nm[c.kind] || c.kind}</td><td>${esc(c.msg)}</td><td>${esc(c.hole || '')}</td></tr>`
  );
  const n = k => L.filter(c => c.kind === k).length;
  const sep = L.some(c => (c.kind === 'hard' || c.kind === 'soft') && c.b != null)
    ? `<div class="btnrow"><button class="btn pri" data-av="sep" title="Меньший из двух пересекающихся воздуховодов поднимается или опускается, не выходя из запотолочного пространства">Развести по высоте</button></div>`
    : '';
  return `${sep}<div class="avsum"><div><b class="bad">${n('hard')}</b>пересечений</div><div><b>${n('soft')}</b>мало места (< 50 мм)</div><div><b>${n('slab') + n('ceil')}</b>вне запотолочного пространства</div><div><b>${n('wall')}</b>проходов стен</div></div>${avTbl(['Вид', 'Что', 'Отверстие'], rows)}`;
}
function avQtyTab() {
  const L = hvacQty();
  if (!L.length) return '<div class="avmsg">Нечего считать.</div>';
  const grp = [...new Set(L.map(r => r.grp))];
  return grp
    .map(
      g =>
        `<div class="sech">${esc(g)}</div>${avTbl(
          ['Наименование', '#Кол-во', 'Ед.'],
          L.filter(r => r.grp === g).map(
            r =>
              `<tr><td>${esc(r.name)}</td><td class="n">${avN(r.q, r.u === 'шт' ? 0 : 2)}</td><td>${esc(r.u)}</td></tr>`
          )
        )}`
    )
    .join('');
}
const AV_NF = [
  ['person', 'Приток на человека, м³/ч'],
  ['perM2', 'Не менее, м³/ч·м²'],
  ['kitchen', 'Кухня, вытяжка м³/ч'],
  ['bath', 'Ванная, м³/ч'],
  ['wc', 'Туалет, м³/ч'],
  ['ward', 'Гардеробная, обмен/ч'],
  ['minAch', 'Кратность квартиры, 1/ч'],
  ['vMain', 'Магистраль, м/с'],
  ['vLeaf', 'Ответвления, м/с'],
  ['vBed', 'В спальни, м/с'],
  ['noise', 'Шум в жилых, дБА'],
  ['noiseOther', 'Шум в прочих, дБА'],
  ['eta', 'КПД рекуператора'],
  ['tIn', 'Внутри летом, °C'],
  ['tSum', 'Снаружи летом, °C'],
  ['dpTerm', 'Решётка с камерой, Па'],
  ['hVoid', 'Запотолочное, мм (0 — авто)'],
  ['drop', 'Опуск потолка без чертежа, мм']
];
function avNormTab() {
  const N = avNorm();
  return `<div class="avnorm">${AV_NF.map(([k, l]) => `<label>${l}<input type="number" step="any" data-avn="${k}" value="${k === 'tSum' ? avTSum() : N[k]}"></label>`).join('')}
<label>Форма сечений<select data-avn="shape">${[
    ['auto', 'авто'],
    ['round', 'круглые'],
    ['rect', 'прямоуг.']
  ]
    .map(([v, n]) => `<option value="${v}"${N.shape === v ? ' selected' : ''}>${n}</option>`)
    .join('')}</select></label></div>
<div class="avmsg">По умолчанию — нормы ТЗ заказчика. Изменения хранятся в проекте. <button class="btn" data-av="normreset">Сбросить</button></div>`;
}
function renderAirCalc() {
  const m = document.getElementById('avdlg');
  if (!m || m.hidden) return;
  if (avWin) avWin.setTab(avTab);
  let h = '';
  try {
    h =
      avTab === 'air'
        ? avAirTab()
        : avTab === 'cool'
          ? avCoolTab()
          : avTab === 'net'
            ? avNetTab()
            : avTab === 'clash'
              ? avClashTab()
              : avTab === 'qty'
                ? avQtyTab()
                : avNormTab();
  } catch (err) {
    console.error(err);
    h = `<div class="bad">Ошибка расчёта: ${esc(err.message)}</div>`;
  }
  m.querySelector('#avbody').innerHTML = (avMsg ? `<div class="avmsg" role="status">${esc(avMsg)}</div>` : '') + h;
  avMsg = '';
}
function avClick(ev) {
  const b = ev.target.closest('[data-av]');
  if (b) {
    const a = b.dataset.av;
    if (a === 'rooms') avMsg = `Расходы по нормам: изменено решёток ${avApplyRoomFlows()}.`;
    else if (a === 'velcol') {
      pushUndo();
      ventVelColorSet(!S.vent.velColor);
      changed();
    } else if (a === 'sizes') {
      if (
        typeof confirm !== 'function' ||
        confirm(
          'Подобрать сечения воздуховодов по расчёту? Воздуховоды будут разрезаны в тройниках, сечения изменятся (одним шагом отмены).'
        )
      ) {
        const r = avApplyNet(true);
        avMsg = `Систем ${r.systems}: сечения подобраны у ${r.resized}, разрезано в тройниках ${r.split}.${r.msgs.length ? ' ' + r.msgs.join('; ') : ''}`;
      }
    } else if (a === 'sep') {
      const r = avSeparate();
      avMsg = `Разведено по высоте: ${r.moved}.${r.left ? ` Не удалось: ${r.left} — не хватает запотолочного пространства, нужна другая трасса или больше опуск потолка.` : ''}`;
    } else if (a === 'normreset') {
      pushUndo();
      S.vent.norm = {};
      changed();
    }
    renderAirCalc();
    return;
  }
  const tr = ev.target.closest('tr[data-sel]');
  if (tr) selectAndShow(+tr.dataset.sel);
}
function avChange(ev) {
  const k = ev.target.dataset && ev.target.dataset.avn;
  if (!k) return;
  pushUndo();
  S.vent.norm = S.vent.norm || {};
  const v = ev.target.value;
  if (k === 'shape') S.vent.norm.shape = v;
  else if (v === '' || !isFinite(+v)) delete S.vent.norm[k];
  else S.vent.norm[k] = +v;
  changed();
  renderAirCalc();
}

/** Buttons «Расчёт климата…» anywhere in the program (data-avopen = the tab). */
export function initAirCalc() {
  try {
    document.addEventListener('click', ev => {
      const b = ev.target.closest && ev.target.closest('[data-avopen]');
      if (b) openAirCalc(b.dataset.avopen || undefined);
    });
  } catch (_) {}
}

defineTools({
  avcalc: {
    command: {
      t: 'РАСЧЁТКЛИМАТА',
      m: () => {
        openAirCalc();
        return null;
      },
      a: ['avcalc', 'расчётклимата', 'расчет климата', 'климатрасчёт', 'аэродинамика']
    },
    title:
      'Расчёт климата: воздухообмен по нормам, теплопритоки и кондиционеры, сети воздуховодов, шум, коллизии, объёмы · РАСЧЁТКЛИМАТА',
    icon: '<path d="M3 15h4l2-8 3 10 2-6h3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>',
    help: 'Расчёт климата: вкладки Воздух, Холод, Сети, Коллизии, Объёмы, Нормы. Щелчок по строке показывает объект.'
  }
});

const avPeopleDef = z => avPeople({ ...z, ppl: '' });
/** Group «Вентиляция и климат» in the Properties of a room (floor zone). */
export function avRoomPanel(z) {
  let R = null,
    L = null,
    row = null;
  try {
    const C = avCooling();
    R = C.R;
    row = R.rows.find(r => r.z === z);
    L = C.loads.get(z);
  } catch (_) {}
  const k = avKind(z);
  return [
    'Вентиляция и климат',
    `${row && row.sup ? 'приток ' + avN(row.sup) : row && row.ex ? 'вытяжка ' + avN(row.ex) : AV_KIND[k]}${L ? ' · ' + avKw(L.Q) + ' кВт' : ''}`,
    [
      ['Тип помещения', 'airT', 's', [['', 'по названию: ' + AV_KIND[k]], ...Object.entries(AV_KIND)]],
      ['Людей (пусто — по типу: ' + avPeopleDef(z) + ')', 'ppl', 't'],
      ['Приток по норме', row ? `${avN(row.sup)} м³/ч · есть ${avN(row.hs)}` : '—', 'r'],
      ['Вытяжка по норме', row ? `${avN(row.ex)} м³/ч · есть ${avN(row.he)}` : '—', 'r'],
      ['Теплопритоки', L ? `${avKw(L.Q)} кВт · ${avN(L.perM2)} Вт/м²` : '—', 'r'],
      ['', '<button class="btn" data-avopen="air">Расчёт климата…</button>', 'r']
    ]
  ];
}
