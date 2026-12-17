/**
 * blocks/furniture/casework-ui
 *
 * Constructor of the case furniture generator: product templates, sizes and gaps, carcass, opening and fronts,
 * handles; per section — width, leaves, hinge side, front type, external drawers and interior zones;
 * the elevation of each wall (fronts or interior) with dimensions and clickable sections / zones, the 3D view,
 * checks and hardware. Also the general-view sheets for the drawing set.
 */
import { S } from '../../core/document.js';
import { $, TAU } from '../../core/env.js';
import { P, dot, sub } from '../../core/geom.js';
import { changed, pushUndo } from '../../core/history.js';
import { meshState } from '../../core/mesh.js';
import { byId } from '../building/index.js';
import { esc, openWindow } from '../uikit/index.js';
import { AV_KINDS, AV_ORDER, avHalves, avHint, avLiftKind } from './aventos.js';
import { BLUM_DR, BLUM_NL } from './cabinets.js';
import {
  CW_FT,
  CW_GLASS,
  CW_HCOL,
  CW_HD,
  CW_HINGE,
  CW_MILL,
  CW_PR,
  CW_SL,
  CW_SLF,
  CW_SP,
  CW_ZK,
  cwApply,
  cwChecks,
  cwDefaults,
  cwGeom,
  cwHardware,
  cwLeaves,
  cwLiftDims,
  cwMass,
  cwMeshes,
  cwUnits,
  cwXF
} from './casework.js';
import { dimS, fdScale, niceK, openFurnDraw, svgL, svgR, svgT } from './furniture-drawings.js';
import { HW_DMP, HW_DOPEN, HW_TIP, HW_TIPPOS, hwReady } from './hw-models.js';
import { mini3D } from './mini3d.js';
import { partsEditor, partsFromCut } from './parts-editor.js';
import { SF_FIX } from './shelf-ecc.js';

var CWD = { id: null, run: 0, sel: null, zone: null, view: 'front', hits: [], win: null };
var CW_A = {};
var CW3 = mini3D({
  meshes: e => {
    CW_A = { anim: true };
    return cwMeshes(e, CW_A);
  },
  moves: () => CW_A.moves || [],
  initOpen: () => !!CW_A.initOpen,
  onState: () => cwBtns(),
  runs: e => cwGeom(e).runs,
  sig: e => JSON.stringify([e.cfg, e.secs, e.runs, S.ceil, meshState.TQK, hwReady()]),
  fit: 1.7,
  getE: () => cwE(),
  getSel: () => CWD.sel,
  onPick: id => {
    CWD.sel = id;
    CWD.zone = null;
    renderCasework();
  },
  selBox: (e, sel) => {
    const G = cwGeom(e);
    const S_ = G.secs.find(s => s.sec.id === sel);
    if (!S_) return null;
    const xf = cwXF(S_.R);
    const y1 = G.yB + e.cfg.D + 10;
    return [
      [S_.b0, G.yB, 0],
      [S_.b1, G.yB, 0],
      [S_.b1, y1, 0],
      [S_.b0, y1, 0],
      [S_.b0, G.yB, G.zt],
      [S_.b1, G.yB, G.zt],
      [S_.b1, y1, G.zt],
      [S_.b0, y1, G.zt]
    ].map(([x, y, z]) => xf(x, y, z));
  },
  pick: (e, hp) => {
    const G = cwGeom(e);
    for (const S_ of G.secs) {
      const R = S_.R;
      const v = sub(P(hp[0], hp[1]), R.a);
      const x = dot(v, R.u),
        y = dot(v, R.n);
      if (x >= S_.b0 - 2 && x <= S_.b1 + 2 && y >= -20 && y <= G.yB + e.cfg.D + 60 && hp[2] <= G.zt + 5)
        return S_.sec.id;
    }
    return null;
  }
});
CW3.mode = '2d';
/** The 3D viewer of the casework window (for the tests: the clock, the state of the fronts, the x-ray). */
export function cwView() {
  return CW3;
}
function cwE() {
  return CWD.id != null ? byId(CWD.id) : null;
}
/** Opens the constructor of case furniture element id. */
export function openCasework(id) {
  CWD.id = id;
  CWD.run = 0;
  CWD.sel = null;
  CWD.zone = null;
  let d = $('#cwdlg');
  if (!d || !CWD.win) {
    const mode = m => () => {
      const e = cwE();
      if (m === 'dw') return openFurnDraw('casework', CWD.id);
      if (m === 'open' || m === 'xray') {
        // the opening and the x-ray are only a show: nothing is written into the document (blocks/furniture/open-anim)
        if (CW3.mode !== '3d') CW3.mode = '3d';
        renderCasework();
        if (m === 'open') CW3.toggleAll();
        else CW3.setXray(!CW3.xray);
        return;
      } else if (m === '3d') CW3.mode = '3d';
      else {
        CW3.mode = '2d';
        CWD.view = m;
      }
      renderCasework();
    };
    CWD.win = openWindow({
      id: 'cwdlg',
      title: 'Конструктор корпусной мебели',
      size: 'xl',
      cls: 'bldwin cwwin',
      closeId: 'cwClose',
      actions: [
        { n: 'Фасады', data: { cwm: 'front' }, a: mode('front') },
        { n: 'Наполнение', data: { cwm: 'inside' }, a: mode('inside') },
        { n: '3D', data: { cwm: '3d' }, a: mode('3d') },
        { n: 'Чертежи и раскрой', data: { cwm: 'dw' }, a: mode('dw') }
      ],
      left: '<div id="cwLeft" class="bld-side"></div>',
      right: '<div id="cwRight" class="bld-side"></div>',
      body: `<div class="bld-view"><canvas id="cwCv" class="bld-cv2"></canvas><canvas id="cw3" class="bld-cv3"></canvas><div class="bld-tools" id="cw3tools" hidden><button class="btn" data-cwm="open" title="Открыть или закрыть все фасады (только показ, в документ не пишется). Щелчок по фасаду в 3D открывает его одного">Открыть / Закрыть</button><button class="btn" data-cwm="xray" title="Рентген: корпус и фасады полупрозрачные, фурнитура видна поверх">Рентген</button></div><div class="hint bld-hint" id="cw3hint">3D: щелчок — секция, по фасаду — открыть · перетаскивание — вращение · колесо — масштаб · правая кнопка / Shift — сдвиг</div></div><div id="cwBottom" class="bld-bottom"></div>`
    });
    d = CWD.win.el;
    d.querySelectorAll('.bld-tools [data-cwm]').forEach(b => b.addEventListener('click', mode(b.dataset.cwm)));
    d.querySelector('#cwCv').addEventListener('click', ev => {
      const r = ev.target.getBoundingClientRect();
      const x = ev.clientX - r.left,
        y = ev.clientY - r.top;
      const hit = [...CWD.hits].reverse().find(h => x >= h.x0 && x <= h.x1 && y >= h.y0 && y <= h.y1);
      CWD.sel = hit ? hit.sec : null;
      CWD.zone = hit && hit.zone != null ? hit.zone : null;
      renderCasework();
    });
    new ResizeObserver(() => {
      if (!d.hidden) cwDraw2();
    }).observe(d.querySelector('#cwCv'));
  }
  d.hidden = false;
  renderCasework();
}
const cwNum = (lab, k, v, extra = '') =>
  `<label class="fl">${lab}<input type="number" data-cw="${k}" data-t="n" value="${v}" ${extra}></label>`;
const cwSel = (lab, k, v, o, num) =>
  `<label class="fl">${lab}<select data-cw="${k}" ${num ? 'data-t="n"' : ''}>${o.map(([a, b]) => `<option value="${a}" ${String(a) === String(v) ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select></label>`;
const cwCol = (lab, k, v) => `<label class="fl">${lab}<input type="color" data-cw="${k}" value="${v}"></label>`;
/**
 * The choice of the AVENTOS lift of the antresol flap by hand (aventos.js): the kind, the power mechanism (the one the power factor calls for is marked «рекомендуется»), the
 * lever (the kinds that have a choice), the weight of one handle (cfg.liftHg, for LF) and the hint by the catalogue (the range of the height of the cabinet, the weight of the
 * front by the program data, LF = KH × FG, the mechanisms and levers of the table of the catalogue).
 */
const cwLiftUi = (c, G) => {
  const f = G.fronts.find(q => q.kind === 'flap'),
    k = avLiftKind(c),
    d = f ? cwLiftDims(G, f) : null;
  const sel = (lab, key, v, list) => cwSel(lab, key, v, [['', '— не выбран —'], ...list]);
  const h = k && d ? avHint(c.lift, d) : null;
  return (
    cwSel('Подъёмник (вручную)', 'lift', c.lift || '', [
      ['', 'как раньше: строка по высоте, без модели'],
      ['none', 'нет'],
      ...AV_ORDER.map(q => [q, AV_KINDS[q].n])
    ]) +
    (k
      ? sel(
          'Силовой механизм',
          'liftArt',
          c.liftArt,
          k.mechs.map(m => [
            m.art,
            m.art +
              (m.lf ? ` · LF ${m.lf[0]}–${m.lf[1]}` : m.kh ? ` · KH ${m.kh[0]}–${m.kh[1]}` : '') +
              (m.tip ? ' · TIP-ON' : '') +
              (h && h.rec === m.art ? ' · рекомендуется' : '')
          ])
        ) +
        (k.arms
          ? sel(
              'Рычаг',
              'liftArm',
              c.liftArm,
              k.arms.map(m => [
                m.art,
                `${m.art} · KH ${m.kh[0]}–${m.kh[1]}${m.fg ? ` · FG ${m.fg[0]}–${m.fg[1]} кг` : ''}`
              ])
            )
          : '') +
        cwNum('Вес ручки, кг (для LF)', 'liftHg', c.liftHg || 0, 'step="0.05" min="0"') +
        `<div class="hint ${h && !h.ok ? 'warn' : ''}">${h ? h.lines.map(esc).join('<br>') : ''}</div>`
      : '')
  );
};
const cwChk = (lab, k, v) =>
  `<label class="ck"><input type="checkbox" data-cw="${k}" data-t="b" ${v ? 'checked' : ''}>${lab}</label>`;
/** The group «Открывание Blum»: TIP-ON of the doors (only with the handle «без ручек», cfg.tip), the drawer opening (cfg.dopen) and the hint of SERVO-DRIVE. */
const cwBlumGrp = c =>
  cwShelfGrp(c) +
  (c.open === 'none'
    ? ''
    : cwGrp(
        'Открывание Blum (TIP-ON, SERVO-DRIVE)',
        (c.open === 'hinge' && c.handle === 'push'
          ? cwSel('Толкатель TIP-ON', 'tip', c.tip || '', Object.entries(HW_TIP)) +
            (c.tip === 'adapter' ? cwSel('TIP-ON: место', 'tipPos', c.tipPos || '', Object.entries(HW_TIPPOS)) : '')
          : '') +
          cwSel('Открывание ящика', 'dopen', c.dopen || '', Object.entries(HW_DOPEN)) +
          (c.dopen === 'servo'
            ? '<div class="hint">SERVO-DRIVE: блок питания 72 Вт, 230 В, ставится в шкаф. Нужна розетка или электровывод 230 В в шкафу (вкладка «Электрика», раздел «Розетки»): она попадёт в группу щита, а проверка «Нет розетки» следит за ней.</div>'
            : ''),
        false
      ));
/** The group «Полки»: the fixing of the loose shelves (cfg.shelfFix, shelf-ecc.js). */
const cwShelfGrp = c =>
  cwGrp('Полки', cwSel('Крепление полки', 'shelfFix', c.shelfFix || '', Object.entries(SF_FIX)), false);
const cwGrp = (t, body, open = true) =>
  `<details class="bld-det" ${open ? 'open' : ''}><summary class="sech">${t}</summary><div class="bld-grid bld-gtop">${body}</div></details>`;
function cwSet(o, path, v) {
  const k = path.split('.');
  let t = o;
  for (let i = 0; i < k.length - 1; i++) t = t[k[i]] = t[k[i]] || {};
  t[k[k.length - 1]] = v;
}
function cwBind(root, obj, after) {
  root.querySelectorAll('[data-cw]').forEach(i => {
    i.onchange = () => {
      pushUndo();
      const t = i.dataset.t;
      const v = t === 'b' ? i.checked : t === 'n' ? parseFloat(i.value) || 0 : i.value;
      cwSet(obj, i.dataset.cw, v);
      if (after) after(i.dataset.cw, v);
      changed();
      renderCasework();
    };
  });
}
/** Re-renders the constructor panels and the view. */
function renderCasework() {
  const e = cwE();
  if (!e) return;
  const c = e.cfg,
    G = cwGeom(e),
    U = cwUnits(e, G);
  CWD.run = Math.min(CWD.run, G.runs.length - 1);
  const sl = c.sl || (c.sl = cwDefaults().sl);
  const ftO = Object.entries(CW_FT)
    .filter(([k]) => k !== 'none')
    .map(([k, v]) => [k, v.n]);
  const FT = CW_FT[c.ft] || CW_FT.ldsp;
  $('#cwLeft').innerHTML =
    `<div class="sech">Изделие</div><div class="bld-grid">${cwSel('Шаблон', '_product', c.product, Object.entries(CW_PR))}<button class="btn" id="cwApplyT">Применить шаблон (перезаполнить секции)</button></div>
    <div class="sech bld-sech">Стены</div>${G.runs.map(R => `<button class="btn bld-item ${R.i === CWD.run ? 'pri' : ''}" data-run="${R.i}">Стена ${R.i + 1} · ${Math.round(R.L)} мм · ${R.secs.length} секц.</button>`).join('')}
    ${cwGrp(
      'Габариты и зазоры',
      `${cwNum('Высота корпуса (0 — до потолка с зазором)', 'H', c.H)}${cwNum('Глубина общая (корпус + фасад / купе)', 'D', c.D)}${cwNum('Зазор до потолка, мм', 'gTop', c.gTop)}${cwSel(
        'Над шкафом',
        'topFill',
        c.topFill,
        [
          ['none', 'ничего (открыто)'],
          ['strip', 'фальшпланка до потолка'],
          ['ant', 'антресоль (свои фасады)']
        ]
      )}${
        c.topFill === 'ant'
          ? cwNum('Высота антресоли', 'antH', c.antH) +
            cwSel('Антресоль открывается', 'antOpen', c.antOpen, [
              ['hinge', 'распашные дверцы'],
              ['lift', 'подъёмник Blum AVENTOS']
            ]) +
            (c.antOpen === 'lift' ? cwLiftUi(c, G) : '')
          : ''
      }${cwNum('Монтажный зазор у стены слева', 'gL', c.gL)}${cwNum('Монтажный зазор у стены справа', 'gR', c.gR)}${c.open !== 'slide' ? cwNum('Добор у стены слева, мм', 'fillL', c.fillL) + cwNum('Добор у стены справа, мм', 'fillR', c.fillR) + (G.runs.some(R => R.corner) ? cwNum('Угловой добор между шкафами', 'cornerFill', c.cornerFill) : '') : ''}${cwNum('Зазор за корпусом (плинтус, неровность)', 'gB', c.gB)}${cwSel(
        'Основание',
        'base',
        c.base,
        [
          ['plinth', 'цоколь ЛДСП (короб, без ножек)'],
          ['legs', 'на регулируемых ножках + цокольная планка на клипсах'],
          ['floor', 'на пол без цоколя'],
          ['hang', 'подвесной (над полом)']
        ]
      )}${c.base === 'hang' ? cwNum('Низ подвесного от пола', 'hangZ', c.hangZ) : c.base !== 'floor' ? cwNum('Высота цоколя / опор', 'plH', c.plH) + cwNum('Утопление цоколя от фасада', 'plR', c.plR) : ''}${c.base !== 'hang' && c.open === 'hinge' ? cwChk('Фасады до пола (закрывают цоколь)', 'frontFloor', c.frontFloor) : ''}${c.frontFloor ? cwNum('Зазор фасадов до пола', 'fgFloor', c.fgFloor) : ''}${c.open === 'hinge' || c.open === 'fixed' ? cwNum('Зазор между фасадами', 'fg', c.fg, 'step="0.5"') + cwNum('Зазор по краю корпуса', 'fgE', c.fgE, 'step="0.5"') : ''}`
    )}
    ${cwGrp(
      'Корпус',
      `${cwSel('Конструкция', 'build', c.build, [
        ['single', 'единый корпус с перегородками'],
        ['modules', 'отдельные модули (стяжки)'],
        ['built', 'встроенный: без задней стенки, стойки у стен']
      ])}${cwSel(
        'ЛДСП',
        't',
        c.t,
        [
          [16, '16 мм'],
          [18, '18 мм']
        ],
        true
      )}${cwCol('Цвет корпуса', 'col', c.col)}${
        c.build !== 'built'
          ? cwSel('Задняя стенка', 'back', c.back, [
              ['hdf', 'ХДФ 3 мм'],
              ['none', 'нет']
            ])
          : ''
      }`,
      false
    )}
    ${cwGrp(
      'Открывание и фасады',
      `${cwSel('Открывание', 'open', c.open, [
        ['hinge', 'распашные двери'],
        ['slide', 'двери-купе'],
        ['none', 'без дверей'],
        ['fixed', 'глухие панели (короб)']
      ])}${c.open === 'hinge' ? cwSel('Петли', 'hingeAng', c.hingeAng, Object.entries(CW_HINGE), true) : ''}${
        c.open === 'hinge' ? cwSel('Доводчик двери', 'dmp', c.dmp || '', Object.entries(HW_DMP)) : ''
      }${
        c.open === 'slide'
          ? cwSel(
              'Система купе',
              'sl.sys',
              sl.sys,
              Object.entries(CW_SL).map(([k, v]) => [k, v.n])
            ) +
            cwNum('Число дверей (0 — авто)', 'sl.n', sl.n) +
            cwNum('Перекрытие дверей (профиль)', 'sl.ov', sl.ov) +
            cwSel('Заполнение дверей', 'sl.fill', sl.fill, Object.entries(CW_SLF)) +
            cwNum('Горизонтальные перемычки', 'sl.split', sl.split) +
            cwCol('Цвет профиля', 'sl.pcol', sl.pcol)
          : ''
      }${c.open !== 'none' ? cwSel('Тип фасада', 'ft', c.ft, ftO) : ''}${FT.mill ? cwSel('Фрезеровка', 'mill', c.mill, Object.entries(CW_MILL)) : ''}${
        FT.glass || sl.fill !== 'ft'
          ? cwSel(
              'Стекло',
              'glass',
              c.glass,
              Object.entries(CW_GLASS).map(([k, v]) => [k, v.n])
            )
          : ''
      }${cwCol('Цвет фасадов', 'fcol', c.fcol)}`
    )}
    ${
      c.open === 'hinge'
        ? cwGrp(
            'Ручки',
            `${cwSel(
              'Ручка',
              'handle',
              c.handle,
              Object.entries(CW_HD).map(([k, v]) => [k, v.n])
            )}${
              (CW_HD[c.handle] || {}).sizes
                ? cwSel(
                    'Размер (межосевое)',
                    'hSize',
                    c.hSize,
                    CW_HD[c.handle].sizes.map(v => [v, v + ' мм']),
                    true
                  )
                : ''
            }${
              ['bar', 'long', 'knob', 'edge', 'leather'].includes(c.handle)
                ? cwSel(
                    'Цвет',
                    'hCol',
                    c.hCol,
                    Object.entries(CW_HCOL).map(([k, v]) => [k, v[0]])
                  )
                : ''
            }${['bar', 'long', 'knob', 'leather'].includes(c.handle) ? cwNum('Высота ручки двери (центр)', 'hZ', c.hZ) : ''}`,
            false
          )
        : ''
    }
    ${cwGrp(
      'Ящики',
      `${cwSel('Система Blum', 'drawer', c.drawer, Object.entries(BLUM_DR))}${cwNum('Высота наружного ящика', 'drH', c.drH)}`,
      false
    )}
    ${cwBlumGrp(c)}`;
  cwBind($('#cwLeft'), c, k => {
    if (k === 'build' && c.build === 'built') c.back = 'none';
    if (k === 'lift') c.liftArt = c.liftArm = ''; // the articles of another kind do not fit
  });
  const pSel = $('#cwLeft').querySelector('[data-cw="_product"]');
  if (pSel) pSel.onchange = null;
  $('#cwApplyT').onclick = () => {
    pushUndo();
    cwApply(e, pSel.value);
    CWD.sel = null;
    changed();
    renderCasework();
  };
  $('#cwLeft')
    .querySelectorAll('[data-run]')
    .forEach(
      b =>
        (b.onclick = () => {
          CWD.run = +b.dataset.run;
          CWD.sel = null;
          renderCasework();
        })
    );
  // right: the selected section
  const S_ = G.secs.find(s => s.sec.id === CWD.sel);
  const R = G.runs[CWD.run];
  let rh = '';
  if (S_) {
    const s = S_.sec;
    const zk = Object.entries(CW_ZK).map(([k, v]) => [k, v.n]);
    rh = `<div class="sech">Секция С${S_.gi} · стена ${S_.R.i + 1}</div><div class="bld-grid">${cwNum(`Ширина по осям (0 — авто, сейчас ${Math.round(S_.w)})`, 'w', s.w || 0)}${
      c.open === 'hinge' || c.open === 'fixed'
        ? cwSel(
            'Створок',
            'leaves',
            s.leaves || 0,
            [
              [0, 'авто'],
              [1, 'одна'],
              [2, 'две']
            ],
            true
          ) +
          (cwLeaves(S_) === 1
            ? cwSel('Петли', 'hinge', s.hinge || '', [
                ['', 'авто'],
                ['L', 'слева'],
                ['R', 'справа']
              ])
            : '') +
          cwSel('Фасад секции', 'ft', s.ft || '', [
            ['', 'как у изделия'],
            ...Object.entries(CW_FT).map(([k, v]) => [k, v.n])
          ]) +
          cwNum('Наружных ящиков внизу', 'xdr', s.xdr || 0) +
          (s.xdr && !s.xdrAll ? cwNum('Высота наружного ящика (0 — общая)', 'xdrH', s.xdrH || 0) : '') +
          cwChk('Ящики на всю высоту (тумба, комод)', 'xdrAll', !!s.xdrAll) +
          cwChk('Глухая панель (не открывается)', 'fixed', !!s.fixed)
        : ''
    }</div>
    <div class="sech bld-sech">Наполнение (снизу вверх)</div>
    ${S_.zones
      .map(
        (z, i) =>
          `<div class="bld-zone${CWD.zone === i ? ' on' : ''}"><div class="bld-z2">${cwSel('', `zones.${i}.k`, z.k, zk)}<label class="fl" title="0 — авто">h<input type="number" data-cw="zones.${i}.h" data-t="n" value="${+s.zones[i].h || 0}"></label></div><div class="bld-zrow">${(CW_ZK[z.k] || {}).cnt ? `<label class="fl bld-n">шт<input type="number" data-cw="zones.${i}.n" data-t="n" value="${esc(z.n)}"></label>` : ''}<span class="hint">${Math.round(z.z0)}…${Math.round(z.z1)} · ${Math.round(z.h)} мм</span><span class="bld-gap"></span><button class="btn" data-zmv="${i}:-1" title="ниже">↓</button><button class="btn" data-zmv="${i}:1" title="выше">↑</button><button class="btn" data-zdel="${i}" title="удалить">✕</button></div></div>`
      )
      .join('')}
    <div class="bld-wrap bld-gtop"><button class="btn" id="cwZAdd">+ зона</button></div>
    <div class="sech">Быстрое наполнение</div><div class="bld-wrap">${Object.entries(CW_SP)
      .map(([k, v]) => `<button class="btn" data-sp="${k}">${esc(v.n)}</button>`)
      .join('')}</div>
    <div class="sech bld-sech">Детали секции</div><div class="bld-wrap">${
      s.parts
        ? `<span class="hint bld-full">Свои детали: ${s.parts.length} — правка внизу, под чертежом.</span><button class="btn" id="cwPGen" title="Вернуть сборку по наполнению (свои детали удалятся)">Вернуть генератор</button>`
        : `<button class="btn pri" id="cwPSplit" title="Боковины, крыша, дно, полки, задняя стенка — отдельными деталями: менять размеры, добавлять и удалять">Разобрать на детали</button>`
    }</div>
    <div class="sech bld-sech">Секция</div><div class="bld-wrap"><button class="btn" data-smv="-1">← левее</button><button class="btn" data-smv="1">правее →</button><button class="btn" id="cwSDup">Дублировать</button><button class="btn" id="cwSDel">Удалить</button></div>`;
  } else
    rh = `<div class="sech">Секции</div><p class="hint">Щёлкните секцию на развёртке или в 3D, чтобы настроить ширину, створки, фасад, ящики и наполнение.</p>${R ? R.secs.map(q => `<button data-pick="${q.sec.id}" class="btn bld-item">С${q.gi} · ${Math.round(q.w)} мм · ${q.zones.map(z => (CW_ZK[z.k] || {}).n || z.k).join(' / ')}</button>`).join('') : ''}<button class="btn" id="cwSAdd">+ секция на стене ${CWD.run + 1}</button>`;
  const hw = cwHardware(e, G, U);
  rh += `<div class="sech bld-sech">Фурнитура (${hw.length})</div>${hw.map(h => `<div class="bld-hw"><span>${esc(h.n)}</span><b>${h.q} ${h.u}</b></div>`).join('')}`;
  $('#cwRight').innerHTML = rh;
  const ch = () => {
    changed();
    renderCasework();
  };
  if (S_) {
    const s = S_.sec;
    if (!s.zones || !s.zones.length) s.zones = [{ k: 'shelves', n: 3, h: 0 }];
    cwBind($('#cwRight'), s, k => {
      if (/^zones\.\d+\.k$/.test(k)) {
        const z = s.zones[+k.split('.')[1]];
        const K = CW_ZK[z.k];
        if (K && K.cnt && !z.n) z.n = K.def;
      }
    });
    const ps = $('#cwPSplit');
    if (ps)
      ps.onclick = () => {
        pushUndo();
        const u = U.find(x => x.sec === s.id);
        s.parts = partsFromCut((u ? u.parts : []).filter(p => p.grp !== 'Фасады'));
        ch();
      };
    const pg = $('#cwPGen');
    if (pg)
      pg.onclick = () => {
        pushUndo();
        delete s.parts;
        ch();
      };
    $('#cwZAdd').onclick = () => {
      pushUndo();
      s.zones.push({ k: 'shelves', n: 2, h: 400 });
      ch();
    };
    $('#cwRight')
      .querySelectorAll('[data-zmv]')
      .forEach(
        b =>
          (b.onclick = () => {
            const [i, d] = b.dataset.zmv.split(':').map(Number);
            const j = i + d;
            if (j < 0 || j >= s.zones.length) return;
            pushUndo();
            [s.zones[i], s.zones[j]] = [s.zones[j], s.zones[i]];
            CWD.zone = j;
            ch();
          })
      );
    $('#cwRight')
      .querySelectorAll('[data-zdel]')
      .forEach(
        b =>
          (b.onclick = () => {
            if (s.zones.length < 2) return;
            pushUndo();
            s.zones.splice(+b.dataset.zdel, 1);
            CWD.zone = null;
            ch();
          })
      );
    $('#cwRight')
      .querySelectorAll('[data-sp]')
      .forEach(
        b =>
          (b.onclick = () => {
            pushUndo();
            s.zones = CW_SP[b.dataset.sp].z.map(z => ({ ...z }));
            ch();
          })
      );
    $('#cwRight')
      .querySelectorAll('[data-smv]')
      .forEach(
        b =>
          (b.onclick = () => {
            const same = e.secs.filter(x => x.run === s.run);
            const i = same.indexOf(s),
              j = i + +b.dataset.smv;
            if (j < 0 || j >= same.length) return;
            pushUndo();
            const ia = e.secs.indexOf(same[i]),
              ib = e.secs.indexOf(same[j]);
            [e.secs[ia], e.secs[ib]] = [e.secs[ib], e.secs[ia]];
            ch();
          })
      );
    $('#cwSDup').onclick = () => {
      pushUndo();
      const id = Math.max(0, ...e.secs.map(x => x.id)) + 1;
      e.secs.splice(e.secs.indexOf(s) + 1, 0, { ...JSON.parse(JSON.stringify(s)), id, w: 0 });
      CWD.sel = id;
      ch();
    };
    $('#cwSDel').onclick = () => {
      if (e.secs.filter(x => x.run === s.run).length < 2) return;
      pushUndo();
      e.secs = e.secs.filter(x => x !== s);
      CWD.sel = null;
      ch();
    };
  } else {
    $('#cwRight')
      .querySelectorAll('[data-pick]')
      .forEach(
        b =>
          (b.onclick = () => {
            CWD.sel = +b.dataset.pick;
            renderCasework();
          })
      );
    const add = $('#cwSAdd');
    if (add)
      add.onclick = () => {
        pushUndo();
        const id = Math.max(0, ...e.secs.map(x => x.id)) + 1;
        e.secs.push({ id, run: CWD.run, w: 0, zones: CW_SP.shelves.z.map(z => ({ ...z })) });
        CWD.sel = id;
        ch();
      };
  }
  const ck = cwChecks(e, G);
  const selS = G.secs.find(q => q.sec.id === CWD.sel);
  if (selS && Array.isArray(selS.sec.parts)) {
    // the parts editor of the selected section in the bottom area (taller while it is open)
    const bt = $('#cwBottom');
    bt.style.maxHeight = '340px';
    partsEditor(
      bt,
      () => selS.sec.parts,
      { w: selS.w, d: G.Dc, z0: G.zb, z1: G.zt, t: G.t, legs: G.zb, base: false },
      () => {
        changed();
        renderCasework();
      },
      `Детали секции С${selS.gi} (${Math.round(selS.w)} мм) — X от левой кромки секции, Y от задней кромки корпуса`
    );
    if (CWD.win)
      CWD.win.setTitle(
        'Конструктор корпусной мебели',
        `${CW_PR[c.product] || ''} · ${G.secs.length} секций · правка деталей секции С${selS.gi}`
      );
    cwDraw2();
    return;
  }
  $('#cwBottom').innerHTML =
    `<div class="bld-row"><b>Проверки</b><span class="hint">ЛДСП, МДФ и стекло считаются по деталям; масса ≈ ${cwMass(e, U)} кг</span></div>` +
    (ck.map(([l, m]) => `<div class="${l} bld-chk">${esc(m)}</div>`).join('') ||
      '<div class="hint">Зазоры, открывание, эргономика и монтаж ✓</div>');
  if (CWD.win)
    CWD.win.setTitle(
      'Конструктор корпусной мебели',
      `${CW_PR[c.product] || ''} · ${G.secs.length} секций · В ${Math.round(G.zt)} · Г ${c.D} · до потолка ${Math.round(G.ceil - G.zt)} мм`
    );
  cwDraw2();
}
/** Redraws the view area: 3D, or the elevation of the current wall. */
function cwDraw2() {
  const c3 = $('#cw3'),
    c2 = $('#cwCv'),
    hint = $('#cw3hint');
  if (!c3 || !c2) return;
  if (CW3.mode === '3d') {
    c3.hidden = false;
    if (!CW3.show(c3, cwE())) CW3.mode = '2d';
  }
  const is3 = CW3.mode === '3d';
  c3.hidden = !is3;
  c2.style.visibility = is3 ? 'hidden' : 'visible';
  if (hint) hint.hidden = !is3;
  const tl = $('#cw3tools');
  if (tl) tl.hidden = !is3;
  cwBtns();
  if (!is3) cwElevation(c2);
}
/** The pressed state of the buttons of the window (the mode, the opened fronts, the x-ray). */
function cwBtns() {
  const is3 = CW3.mode === '3d';
  document.querySelectorAll('#cwdlg [data-cwm]').forEach(b => {
    const m = b.dataset.cwm;
    b.classList.toggle(
      'pri',
      m === 'open' ? is3 && CW3.isOpen() : m === 'xray' ? is3 && CW3.xray : is3 ? m === '3d' : m === CWD.view
    );
  });
}
/** Elevation of the current wall on a canvas (view: fronts or interior) with dimensions; fills CWD.hits. */
function cwElevation(cv) {
  const e = cwE();
  if (!e) return;
  const G = cwGeom(e),
    U = cwUnits(e, G),
    c = e.cfg;
  const R = G.runs[CWD.run];
  if (!R) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = Math.max(200, cv.clientWidth | 0),
    H = Math.max(200, cv.clientHeight | 0);
  cv.width = W * dpr;
  cv.height = H * dpr;
  const g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  const pad = 56;
  const k = Math.min((W - 2 * pad) / R.L, (H - 2 * pad - 20) / G.ceil);
  const ox = (W - R.L * k) / 2,
    oy = pad + 16 + G.ceil * k;
  const X = x => ox + x * k,
    Y = z => oy - z * k;
  CWD.hits = [];
  // room: walls, floor, ceiling
  g.fillStyle = '#e6e2da';
  g.fillRect(X(0), Y(G.ceil), R.L * k, G.ceil * k);
  g.fillStyle = '#c9c4ba';
  if (R.wa) g.fillRect(X(0) - 14, Y(G.ceil), 14, G.ceil * k);
  if (R.wb) g.fillRect(X(R.L), Y(G.ceil), 14, G.ceil * k);
  g.strokeStyle = '#555';
  g.lineWidth = 1.2;
  g.beginPath();
  g.moveTo(X(0) - 20, Y(0));
  g.lineTo(X(R.L) + 20, Y(0));
  g.moveTo(X(0) - 20, Y(G.ceil));
  g.lineTo(X(R.L) + 20, Y(G.ceil));
  g.stroke();
  const rect = (x0, z0, x1, z1, fill, stroke = '#5b5f64', lw = 0.8) => {
    g.fillStyle = fill;
    g.fillRect(X(x0), Y(z1), (x1 - x0) * k, (z1 - z0) * k);
    if (stroke) {
      g.strokeStyle = stroke;
      g.lineWidth = lw;
      g.strokeRect(X(x0), Y(z1), (x1 - x0) * k, (z1 - z0) * k);
    }
  };
  const inside = CWD.view === 'inside' || G.noFront;
  // carcass and fillers (front projection of the part boxes)
  for (const u of U) {
    const own = u.extra ? u.R === R : u.S_.R === R;
    if (!own) continue;
    const ox_ = u.extra ? R.xs0 : u.S_.b0;
    for (const p of u.parts) {
      if (p.grp === 'Фасады' || p.mat === 'hdf') continue;
      if (/Планка крепления/.test(p.name)) continue;
      const b = p.box;
      const fill = p.grp === 'Доборы' ? c.fcol : p.grp === 'Ящики' ? '#ece8e0' : c.col;
      if (!inside && p.grp !== 'Доборы' && !/Цоколь|Боковина|Стойка/.test(p.name)) continue;
      rect(ox_ + b[0], b[2], ox_ + b[3], b[5], fill);
    }
  }
  // interior items
  if (inside) {
    g.strokeStyle = '#7d848b';
    for (const it of G.items.filter(i => i.S_.R === R)) {
      if (it.kind === 'rod') {
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(X(it.x0), Y(it.z));
        g.lineTo(X(it.x1), Y(it.z));
        g.stroke();
        g.lineWidth = 0.8;
        // hangers silhouette
        g.strokeStyle = '#b0b5ba';
        const n = Math.max(1, Math.floor((it.x1 - it.x0) / 70));
        for (let i = 0; i < n; i++) {
          const xx = it.x0 + ((i + 0.5) * (it.x1 - it.x0)) / n;
          g.beginPath();
          g.moveTo(X(xx), Y(it.z));
          g.lineTo(X(xx), Y(Math.max(it.z0 + 40, it.z - (it.z1 - it.z0 > 1300 ? 1150 : 820))));
          g.stroke();
        }
        g.strokeStyle = '#7d848b';
      }
      if (it.kind === 'rodx' || it.kind === 'lift') {
        g.lineWidth = 2;
        g.beginPath();
        if (it.kind === 'rodx') {
          g.moveTo(X(it.x0), Y(it.z));
          g.lineTo(X(it.x0), Y(it.z - 40));
        } else {
          g.moveTo(X(it.x0 + 30), Y(it.z));
          g.lineTo(X(it.x1 - 30), Y(it.z));
          g.moveTo(X(it.x0), Y(it.z + 80));
          g.lineTo(X(it.x0 + 30), Y(it.z));
          g.moveTo(X(it.x1), Y(it.z + 80));
          g.lineTo(X(it.x1 - 30), Y(it.z));
        }
        g.stroke();
        g.lineWidth = 0.8;
      }
      if (it.kind === 'idrawer' || it.kind === 'basket' || it.kind === 'trousers') {
        rect(
          it.x0 + 2,
          it.z0,
          it.x1 - 2,
          it.kind === 'trousers' ? Math.min(it.z1 - 20, it.z0 + 560) : it.z1,
          it.kind === 'idrawer' ? '#ece8e0' : 'rgba(150,158,166,.25)'
        );
        if (it.kind === 'idrawer') {
          g.beginPath();
          g.moveTo(X((it.x0 + it.x1) / 2 - 40), Y(it.z1 - 30));
          g.lineTo(X((it.x0 + it.x1) / 2 + 40), Y(it.z1 - 30));
          g.stroke();
        }
      }
    }
    // shoe shelves drawn tilted
  }
  // fronts
  if (!inside) {
    for (const f of G.fronts.filter(f => f.R === R)) {
      const gl = f.ft.glass || f.ft.mirror || f.fill === 'mirror';
      if (f.kind === 'coupe') {
        g.globalAlpha = f.track ? 0.95 : 0.85;
        rect(f.x0, f.z0, f.x1, f.z1, f.fill === 'mirror' ? '#cdd7dd' : c.fcol, c.sl.pcol || '#9aa1a8', 2);
        if (f.fill === 'combo') {
          const h = f.z1 - f.z0;
          rect(f.x0 + 20, f.z0 + h * 0.3, f.x1 - 20, f.z1 - h * 0.3, '#cdd7dd', '#9aa1a8', 1);
        }
        g.globalAlpha = 1;
        g.fillStyle = '#4b5056';
        g.font = '11px "IBM Plex Sans", sans-serif';
        g.textAlign = 'center';
        g.fillText('⟷', X((f.x0 + f.x1) / 2), Y((f.z0 + f.z1) / 2));
        continue;
      }
      // the flap of HF top — two fronts (aventos.js avHalves), as in the cut list and the 3D
      for (const h of f.kind === 'flap' ? avHalves(c.lift, f.z0, f.z1, +c.fg) : [f])
        rect(f.x0, h.z0, f.x1, h.z1, gl ? 'rgba(200,220,226,.55)' : c.fcol, '#4b5056', 1);
      if (f.ft.mill || f.ft.frame) {
        const a = f.ft.frame || 70;
        g.strokeStyle = 'rgba(0,0,0,.25)';
        g.strokeRect(X(f.x0 + a), Y(f.z1 - a), (f.x1 - f.x0 - 2 * a) * k, (f.z1 - f.z0 - 2 * a) * k);
      }
      // opening marks: lines from the handle side to the hinge side (ГОСТ notation)
      g.strokeStyle = 'rgba(40,44,48,.55)';
      g.lineWidth = 0.7;
      g.setLineDash([5, 3]);
      g.beginPath();
      if (f.kind === 'door') {
        const hx = f.hinge === 'L' ? f.x0 : f.x1,
          ox2 = f.hinge === 'L' ? f.x1 : f.x0;
        g.moveTo(X(ox2), Y(f.z1));
        g.lineTo(X(hx), Y((f.z0 + f.z1) / 2));
        g.lineTo(X(ox2), Y(f.z0));
      } else if (f.kind === 'flap') {
        g.moveTo(X(f.x0), Y(f.z0));
        g.lineTo(X((f.x0 + f.x1) / 2), Y(f.z1));
        g.lineTo(X(f.x1), Y(f.z0));
      }
      g.stroke();
      g.setLineDash([]);
      // handle (a lift flap — at its lower edge, av4: Blum)
      g.fillStyle = (CW_HCOL[c.hCol] || CW_HCOL.black)[1];
      const xh = f.kind === 'door' ? (f.hinge === 'L' ? f.x1 - 45 : f.x0 + 45) : (f.x0 + f.x1) / 2;
      if (c.handle === 'bar' || c.handle === 'long') {
        const L = Math.min(+c.hSize, f.kind === 'door' ? f.z1 - f.z0 - 80 : f.x1 - f.x0 - 80);
        if (f.kind === 'door') {
          const zc = f.ant ? f.z0 + 40 + L / 2 : Math.min(f.z1 - 40 - L / 2, Math.max(f.z0 + 40 + L / 2, +c.hZ));
          g.fillRect(X(xh) - 2, Y(zc + L / 2), 4, L * k);
        } else g.fillRect(X(xh - L / 2), Y(f.kind === 'flap' ? f.z0 + 45 : f.z1 - 45) - 2, L * k, 4);
      } else if (c.handle === 'knob' || c.handle === 'leather') {
        const zc =
          f.kind === 'door'
            ? Math.min(f.z1 - 80, Math.max(f.z0 + 80, f.ant ? f.z0 + 60 : +c.hZ))
            : f.kind === 'flap'
              ? f.z0 + 50
              : f.z1 - 50;
        g.beginPath();
        g.arc(X(xh), Y(zc), Math.max(2.5, 15 * k), 0, TAU);
        g.fill();
      } else if (c.handle === 'gola' || c.handle === 'milled' || c.handle === 'edge') {
        if (f.kind === 'door') g.fillRect(X(f.hinge === 'L' ? f.x1 - 20 : f.x0), Y(f.z1), 20 * k, (f.z1 - f.z0) * k);
        else g.fillRect(X(f.x0 + 40), Y(f.kind === 'flap' ? f.z0 + 18 : f.z1), (f.x1 - f.x0 - 80) * k, 18 * k);
      }
    }
  }
  // hit areas: zones of the sections, then the sections
  for (const S_ of R.secs) {
    const h = { x0: X(S_.b0), x1: X(S_.b1), y0: Y(G.zt), y1: Y(0), sec: S_.sec.id };
    CWD.hits.push(h);
    if (inside)
      S_.zones.forEach((z, i) =>
        CWD.hits.push({ x0: X(S_.ix0), x1: X(S_.ix1), y0: Y(z.z1), y1: Y(z.z0), sec: S_.sec.id, zone: i })
      );
    if (S_.sec.id === CWD.sel) {
      g.strokeStyle = '#d9822b';
      g.lineWidth = 2.5;
      g.strokeRect(X(S_.b0) + 1, Y(G.zt) + 1, (S_.b1 - S_.b0) * k - 2, G.zt * k - 2);
      if (inside && CWD.zone != null && S_.zones[CWD.zone]) {
        const z = S_.zones[CWD.zone];
        g.setLineDash([4, 3]);
        g.strokeRect(X(S_.ix0), Y(z.z1), (S_.ix1 - S_.ix0) * k, (z.z1 - z.z0) * k);
        g.setLineDash([]);
      }
    }
    g.fillStyle = '#3d4248';
    g.font = '600 11px "IBM Plex Sans", sans-serif';
    g.textAlign = 'center';
    g.fillText('С' + S_.gi, X((S_.b0 + S_.b1) / 2), Y(G.zt) + 14);
    if (inside) {
      g.font = '10px "IBM Plex Sans", sans-serif';
      for (const z of S_.zones)
        if (z.h * k > 26)
          g.fillText(((CW_ZK[z.k] || {}).n || z.k).split(' (')[0], X((S_.ix0 + S_.ix1) / 2), Y((z.z0 + z.z1) / 2));
    }
  }
  // dimensions
  g.strokeStyle = '#3d4248';
  g.fillStyle = '#3d4248';
  g.lineWidth = 0.7;
  g.font = '10px "IBM Plex Mono", monospace';
  const dimH = (x0, x1, y, v) => {
    if (x1 - x0 < 1) return;
    g.beginPath();
    g.moveTo(X(x0), y);
    g.lineTo(X(x1), y);
    g.moveTo(X(x0), y - 4);
    g.lineTo(X(x0), y + 4);
    g.moveTo(X(x1), y - 4);
    g.lineTo(X(x1), y + 4);
    g.stroke();
    g.textAlign = 'center';
    if ((x1 - x0) * k > 18) g.fillText(String(Math.round(v ?? x1 - x0)), X((x0 + x1) / 2), y - 3);
  };
  const dimV = (z0, z1, x, v) => {
    if (z1 - z0 < 1) return;
    g.beginPath();
    g.moveTo(x, Y(z0));
    g.lineTo(x, Y(z1));
    g.moveTo(x - 4, Y(z0));
    g.lineTo(x + 4, Y(z0));
    g.moveTo(x - 4, Y(z1));
    g.lineTo(x + 4, Y(z1));
    g.stroke();
    if ((z1 - z0) * k > 14) {
      g.save();
      g.translate(x - 3, Y((z0 + z1) / 2));
      g.rotate(-Math.PI / 2);
      g.textAlign = 'center';
      g.fillText(String(Math.round(v ?? z1 - z0)), 0, 0);
      g.restore();
    }
  };
  const yb = Y(0) + 16;
  for (const S_ of R.secs) dimH(S_.b0, S_.b1, yb);
  if (R.xs0 > 0.5) dimH(0, R.xs0, yb);
  if (R.fillL > 0.5) dimH(R.xs0, R.x0, yb);
  if (R.fillR > 0.5) dimH(R.x1, R.xs1, yb);
  if (R.L - R.xs1 > 0.5) dimH(R.xs1, R.L, yb);
  dimH(0, R.L, yb + 18);
  const xr = X(R.L) + 30;
  dimV(0, G.zb, xr);
  dimV(G.zb, G.zt, xr);
  dimV(G.zt, G.ceil, xr);
  dimV(0, G.ceil, xr + 18);
  if (inside) {
    const S2 = R.secs.find(s => s.sec.id === CWD.sel) || R.secs[0];
    if (S2) {
      const x = X(S2.b0) - 10;
      for (const z of S2.zones) dimV(z.z0, z.z1, x);
      if (G.ant) dimV(G.zA + G.t, G.zIn1, x);
    }
  }
  g.textAlign = 'left';
  g.font = '11px "IBM Plex Sans", sans-serif';
  g.fillText(
    `Стена ${R.i + 1} — ${inside ? 'наполнение (без фасадов)' : 'вид на фасады'} · щёлкните секцию${inside ? ' или зону' : ''}`,
    10,
    16
  );
}

/* ---------- drawing sheets ---------- */
/** The scale of a sheet with the walls of G side by side: the one that fits wMax × hMax sheet mm (the width and the height of the working area). */
function cwSheetScale(G, wMax = 360, hMax = 170) {
  const tot = G.runs.reduce((a, R) => a + R.L, 0) + 500 * (G.runs.length - 1);
  return { tot, k: niceK(Math.min(wMax / tot, hMax / G.ceil)) };
}
/** General view (A3): fronts of every wall with opening marks and dimensions. */
export function cwGeneral(M) {
  const e = M.e,
    c = e.cfg,
    G = cwGeom(e);
  const { k } = cwSheetScale(G);
  let s = '',
    ox = 35;
  const oy = 30 + G.ceil * k;
  for (const R of G.runs) {
    const X = x => ox + x * k,
      Y = z => oy - z * k;
    s += svgT(ox, 22, `Стена ${R.i + 1}: вид на фасады`, 3.5);
    s += svgL(X(0), Y(0), X(R.L), Y(0), 0.5) + svgL(X(0), Y(G.ceil), X(R.L), Y(G.ceil), 0.25, '#000', '3 1.5');
    if (R.wa) s += svgL(X(0), Y(0), X(0), Y(G.ceil), 0.5);
    if (R.wb) s += svgL(X(R.L), Y(0), X(R.L), Y(G.ceil), 0.5);
    s += svgR(X(R.x0), Y(G.zt), (R.x1 - R.x0) * k, (G.zt - (c.base === 'plinth' ? 0 : G.zb)) * k, 0.35);
    if (R.fillL > 1) s += svgR(X(R.xs0), Y(G.zt), R.fillL * k, (G.zt - G.zb) * k, 0.3, '#eee');
    if (R.fillR > 1) s += svgR(X(R.x1), Y(G.zt), R.fillR * k, (G.zt - G.zb) * k, 0.3, '#eee');
    if (c.topFill !== 'none' && G.ceil - G.zt > 8)
      s += svgR(X(R.xs0), Y(G.ceil), (R.xs1 - R.xs0) * k, (G.ceil - G.zt) * k, 0.3, '#eee');
    for (const f of G.fronts.filter(f => f.R === R)) {
      s += svgR(
        X(f.x0),
        Y(f.z1),
        (f.x1 - f.x0) * k,
        (f.z1 - f.z0) * k,
        f.kind === 'coupe' ? 0.6 : 0.45,
        f.ft && (f.ft.glass || f.ft.mirror) ? '#e9f1f3' : '#fff'
      );
      if (f.kind === 'door') {
        const hx = f.hinge === 'L' ? f.x0 : f.x1,
          ox2 = f.hinge === 'L' ? f.x1 : f.x0;
        s +=
          svgL(X(ox2), Y(f.z1), X(hx), Y((f.z0 + f.z1) / 2), 0.18, '#000', '2 1') +
          svgL(X(hx), Y((f.z0 + f.z1) / 2), X(ox2), Y(f.z0), 0.18, '#000', '2 1');
      }
      if (f.kind === 'flap')
        s +=
          svgL(X(f.x0), Y(f.z0), X((f.x0 + f.x1) / 2), Y(f.z1), 0.18, '#000', '2 1') +
          svgL(X((f.x0 + f.x1) / 2), Y(f.z1), X(f.x1), Y(f.z0), 0.18, '#000', '2 1');
      if (f.kind === 'coupe')
        s += svgT(
          X((f.x0 + f.x1) / 2),
          Y((f.z0 + f.z1) / 2),
          `↔ ${Math.round(f.x1 - f.x0)}×${Math.round(f.z1 - f.z0)}`,
          2.6,
          'middle'
        );
    }
    let y = Y(0) + 7;
    for (const S_ of R.secs) s += dimS(X(S_.b0), y, X(S_.b1), y, 0, S_.w, 2.6);
    if (R.fillL > 1) s += dimS(X(R.xs0), y, X(R.x0), y, 0, R.fillL, 2.2);
    if (R.fillR > 1) s += dimS(X(R.x1), y, X(R.xs1), y, 0, R.fillR, 2.2);
    y += 8;
    s += dimS(X(0), y, X(R.L), y, 0, R.L, 2.8);
    const xr = X(R.L) + 6;
    s +=
      dimS(xr, Y(0), xr, Y(G.zt), 0, G.zt, 2.6) +
      dimS(xr, Y(G.zt), xr, Y(G.ceil), 0, G.ceil - G.zt, 2.2) +
      dimS(xr + 7, Y(0), xr + 7, Y(G.ceil), 0, G.ceil, 2.6);
    if (G.zb > 0) s += dimS(X(0) - 5, Y(0), X(0) - 5, Y(G.zb), 0, G.zb, 2.2);
    ox += R.L * k + 500 * k + 14;
  }
  const FT = CW_FT[c.ft] || CW_FT.ldsp;
  const notes = [
    `Изделие: ${CW_PR[c.product] || ''}; открывание: ${c.open === 'slide' ? 'двери-купе, ' + (CW_SL[c.sl.sys] || CW_SL.bottom).n : c.open === 'none' ? 'без дверей' : 'распашные, ' + (CW_HINGE[c.hingeAng] || '')}.`,
    `Фасады: ${FT.n}${FT.mill ? ', фрезеровка — ' + CW_MILL[c.mill] : ''}${FT.glass ? ', стекло ' + (CW_GLASS[c.glass] || {}).n : ''}; ручки: ${(CW_HD[c.handle] || {}).n || ''}${c.hSize && (CW_HD[c.handle] || {}).sizes ? ' ' + c.hSize + ' мм' : ''}.`,
    `Зазоры: между фасадами ${c.fg} мм, по краю ${c.fgE} мм${c.frontFloor ? `, до пола ${c.fgFloor} мм` : ''}; до потолка ${Math.round(G.ceil - G.zt)} мм (${c.topFill === 'strip' ? 'фальшпланка по месту' : c.topFill === 'ant' ? 'антресоль' : 'открыто'}); у стен ${c.gL}/${c.gR} мм + доборы ${c.fillL}/${c.fillR} мм; за корпусом ${c.gB} мм.`,
    `Корпус ЛДСП ${c.t} мм, ${c.build === 'modules' ? 'отдельные модули на стяжках' : c.build === 'built' ? 'встроенный, без задней стенки' : 'единый корпус'}; основание — ${c.base === 'plinth' ? 'цоколь ' + c.plH : c.base === 'legs' ? 'опоры ' + c.plH : c.base === 'hang' ? 'подвес ' + c.hangZ : 'на пол'} мм.`,
    'Доборы и фальшпланки подгоняются по месту по фактическим стенам и потолку. Размеры — по чистовой отделке.'
  ];
  notes.forEach((t, i) => (s += svgT(25, 248 + i * 6.5, t.length > 115 ? t.slice(0, 114) + '…' : t, 2.6)));
  return { body: s, scale: fdScale(k) };
}
/** Interior view (A3): carcass, zones and items of every wall, zone heights. */
export function cwGeneralInside(M) {
  const e = M.e,
    c = e.cfg,
    G = cwGeom(e),
    U = cwUnits(e, G);
  // the drawing fills the working area of the sheet (the title block starts at y = 237): width 370, height 190 mm
  const { k } = cwSheetScale(G, 370, 190);
  let s = '',
    ox = 35;
  const oy = 30 + G.ceil * k;
  for (const R of G.runs) {
    const X = x => ox + x * k,
      Y = z => oy - z * k;
    s += svgT(ox, 22, `Стена ${R.i + 1}: наполнение (фасады сняты)`, 3.5);
    s += svgL(X(0), Y(0), X(R.L), Y(0), 0.5);
    for (const u of U.filter(u => !u.extra && u.S_.R === R))
      for (const p of u.parts) {
        if (p.grp === 'Фасады' || p.mat === 'hdf') continue;
        const b = p.box;
        s += svgR(
          X(u.S_.b0 + b[0]),
          Y(b[5]),
          (b[3] - b[0]) * k,
          (b[5] - b[2]) * k,
          0.25,
          p.grp === 'Ящики' ? '#f2efe9' : '#fff'
        );
      }
    for (const it of G.items.filter(i => i.S_.R === R)) {
      if (it.kind === 'rod') s += svgL(X(it.x0), Y(it.z), X(it.x1), Y(it.z), 0.9, '#555');
      if (it.kind === 'lift')
        s +=
          svgL(X(it.x0 + 30), Y(it.z), X(it.x1 - 30), Y(it.z), 0.9, '#555') +
          svgT(X((it.x0 + it.x1) / 2), Y(it.z) - 1.5, 'пантограф', 2.2, 'middle');
      if (it.kind === 'rodx') s += svgL(X(it.x0), Y(it.z), X(it.x0), Y(it.z - 40), 0.9, '#555');
      if (it.kind === 'basket' || it.kind === 'trousers')
        s += svgR(
          X(it.x0 + 2),
          Y(it.z1),
          (it.x1 - it.x0 - 4) * k,
          (it.z1 - it.z0) * k,
          0.25,
          'none',
          '#000',
          'stroke-dasharray="1 0.8"'
        );
    }
    for (const S_ of R.secs) {
      // the section mark stands above the carcass, so it never meets the name of the top zone inside
      s += svgT(X((S_.b0 + S_.b1) / 2), Math.max(Y(G.zt) - 2.5, 27.5), 'С' + S_.gi, 2.8, 'middle', 'font-weight="600"');
      for (const z of S_.zones) {
        const nm = ((CW_ZK[z.k] || {}).n || z.k).split(' (')[0] + (z.n && (CW_ZK[z.k] || {}).cnt ? ' ×' + z.n : '');
        if (z.h * k > 6)
          s += svgT(X((S_.ix0 + S_.ix1) / 2), Y(z.z1) + 4, nm.length > 22 ? nm.slice(0, 21) + '…' : nm, 2.2, 'middle');
        s += dimS(X(S_.ix0) + 2, Y(z.z0), X(S_.ix0) + 2, Y(z.z1), 0, z.h, 1.9);
      }
      if (S_.sp && (S_.sp.L || S_.sp.R))
        s += svgT(
          X((S_.b0 + S_.b1) / 2),
          Y(0) + 4,
          `${S_.sp.why === 'hinge' ? 'фальш-планки' : 'проставки'} ${[S_.sp.L, S_.sp.R].filter(Boolean).join('/')} мм`,
          2,
          'middle'
        );
    }
    const y = Y(0) + 9;
    for (const S_ of R.secs) s += dimS(X(S_.ix0), y, X(S_.ix1), y, 0, S_.ix1 - S_.ix0, 2.4);
    ox += R.L * k + 500 * k + 14;
  }
  s += svgT(
    25,
    252,
    `Глубина корпуса ${Math.round(G.Dc)} мм, полки ${Math.round(G.Dc - (G.ft || G.slide ? 20 : 10))} мм; ящики Blum NL ${BLUM_NL(G.Dc - 10)}; размеры зон — в свету между стационарными полками.`,
    2.6
  );
  return { body: s, scale: fdScale(k) };
}
