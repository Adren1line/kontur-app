/**
 * blocks/building/openings/opening-panels.js
 *
 * Properties panels of doors and windows (XT.door / XT.window panel and bind).
 */
import { uiHooks } from '../../../core/document.js';
import { fmt, fmtNum } from '../../../core/geom.js';
import { changed, pushUndo } from '../../../core/history.js';
import { cB, cC, cGrp, cN, cR, cS, esc, log, openGroups } from '../../uikit/index.js';
import { oa3Btns } from '../../view3d/index.js';
import { profOpts } from '../walls/profiles.js';
import { aluArchFit, aluDefaults, aluPanel } from './curtain-walls.js';
import { SEAL_T, THR_T, sealCalc } from './door-drawings.js';
import { CLOSER_T, GLASS_GRID, GLASS_K, HANDLE_SER, LEAF_ST } from './door-hw.js';
import { doorModelsOf } from './door-models.js';
import {
  DCOL,
  GLASS_T,
  HANDLE_T,
  HINGE_T,
  LOCK_T,
  MCOL,
  STOP_T,
  applyDoorMode,
  defEntry,
  doorModel,
  leafSize,
  setLeafSize
} from './doors.js';
import { MUNT_KIND, MUNT_TOP, muntDefaults } from './glazing-bars.js';
import { archLenOf, areaXZ, isRectOutline } from './opening-outline.js';
import {
  SASH_T,
  SILL_M,
  SLOPE_T,
  WCOL,
  WDOOR_PANEL,
  WGLASS,
  WIN_ARCH_T,
  WPRE,
  WSYS,
  winArchTr,
  winDoorDefaults,
  winDoorToggle,
  winGlassOf,
  winModel
} from './windows.js';

/**
 * The row of the choice of a hardware model of an interior door (door-models.js): '' — the automatic one (`auto` names the rule), then the
 * models of the library that serve the choice (a new model.json of the type is a new option with no change of the code); no models — no row.
 */
function hwModelRow(label, key, list, val, auto) {
  if (!list.length) return '';
  return cR(label, cS(key, [['', auto], ...list.map(m => [m.id, m.name])], val || ''));
}
export function doorPanel(e) {
  const c = e.cfg,
    M = doorModel(e);
  if (!M) return '';
  const ls = leafSize(e);
  const H = c.mode === 'hidden';
  let h = `<div class="mode2 m3" role="group" aria-label="Тип двери"><button data-dmode="normal" class="${c.mode === 'normal' ? 'on' : ''}">Обычная</button><button data-dmode="hidden" class="${H ? 'on' : ''}">Скрытая</button><button data-dmode="entry" class="${c.mode === 'entry' ? 'on' : ''}">Входная</button></div><div class="btnrow">${oa3Btns('door')}</div>`;
  h += cGrp(
    'Общее',
    '',
    cR('Полотно, ширина', `<input type="number" data-lw value="${fmt(ls.w)}">`) +
      cR('Полотно, высота', `<input type="number" data-lh value="${fmt(ls.h)}">`) +
      cR('Открывание на другую сторону', `<input type="checkbox" data-f2="flip" ${e.flip ? 'checked' : ''}>`) +
      cR('Петли с другой стороны', `<input type="checkbox" data-f2="hand" ${e.hand ? 'checked' : ''}>`) +
      (H
        ? cR(
            'Заподлицо со стеной',
            cS(
              'flushSide',
              [
                ['swing', 'со стороны открывания (на себя)'],
                ['opposite', 'с обратной стороны (от себя)']
              ],
              c.flushSide
            )
          )
        : '') +
      (M.seat.comp
        ? cR(
            'Коробка в составной стене',
            cS(
              'seat',
              [
                ['face', 'в плоскости нароста (чистовая грань)'],
                ['core', 'в основе (кладке), нарост — откосом']
              ],
              c.seat || 'face'
            )
          )
        : '') +
      cR('Открыть в 3D, °', cN('open', c.open, 5))
  );
  h += cGrp(
    'Полотно',
    c.leaf.count === 2 ? '2 створки' : GLASS_T[c.leaf.glass],
    cR(
      'Створок',
      cS(
        'leaf.count',
        [
          [1, 'Одна'],
          [2, 'Две (распашная / полуторная)']
        ],
        c.leaf.count
      )
    ) +
      (c.leaf.count === 2
        ? cR(
            'Доля активной створки',
            cS(
              'leaf.split',
              [
                [0.5, '50 / 50'],
                [0.6, '60 / 40'],
                [0.67, '2/3 (полуторная)']
              ],
              c.leaf.split
            )
          )
        : '') +
      cR('Толщина', cN('leaf.th', c.leaf.th)) +
      cR('Исполнение', cS('leaf.glass', Object.entries(GLASS_T), c.leaf.glass)) +
      (c.leaf.glass === 'none' || !c.leaf.glass
        ? cR('Поверхность', cS('leaf.style', Object.entries(LEAF_ST), c.leaf.style || 'flat')) +
          (c.leaf.style === 'panel'
            ? cR(
                'Филёнок',
                cS(
                  'leaf.panels',
                  [1, 2, 3, 4, 5].map(v => [v, String(v)]),
                  c.leaf.panels || 2
                )
              )
            : '') +
          (c.leaf.style === 'lines'
            ? cR(
                'Пазов',
                cS(
                  'leaf.lines',
                  [1, 2, 3, 4, 5, 6, 8, 10].map(v => [v, String(v)]),
                  c.leaf.lines || 4
                )
              )
            : '')
        : cR('Стекло', cS('leaf.glassK', Object.entries(GLASS_K), c.leaf.glassK || 'matte')) +
          cR('Раскладка', cS('leaf.grid', Object.entries(GLASS_GRID), c.leaf.grid || '1x1'))) +
      cR(
        'Кромка',
        cS(
          'leaf.edge',
          [
            ['none', 'в цвет полотна'],
            ['alu', 'алюминиевая']
          ],
          c.leaf.edge || 'none'
        )
      ) +
      cR('Под покраску в цвет стены', cB('leaf.paint', c.leaf.paint)) +
      (c.leaf.paint ? '' : cR('Цвет', cC('leaf.color', c.leaf.color, DCOL))) +
      cR('Зазор под полотном', cN('leaf.gapFloor', c.leaf.gapFloor))
  );
  h += cGrp(
    'Коробка',
    M.fr.name,
    cR('Профиль', cS('frame.prof', profOpts('frame'), c.frame.prof)) +
      cR('Монтажный зазор', cN('frame.gap', c.frame.gap)) +
      cR('Цвет', cC('frame.color', c.frame.color, [...DCOL, ['#c3c8ce', 'Алюминий']]))
  );
  h += cGrp(
    'Доборы',
    c.ext.on ? (M.ext ? `${fmt(M.ext.width)} мм` : 'не нужны') : 'нет',
    cR('Доборы', cB('ext.on', c.ext.on)) +
      (c.ext.on
        ? cR('Профиль', cS('ext.prof', profOpts('ext'), c.ext.prof)) +
          cR('Ширина по стене', M.ext ? fmt(M.ext.width) + ' мм' : 'коробка закрывает стену') +
          cR('Цвет', cC('ext.color', c.ext.color, DCOL))
        : '')
  );
  h += cGrp(
    'Наличники',
    c.casing.a || c.casing.b ? [c.casing.a ? 'А' : '', c.casing.b ? 'Б' : ''].filter(Boolean).join(' + ') : 'нет',
    cR('Со стороны открывания (А)', cB('casing.a', c.casing.a)) +
      cR('С обратной стороны (Б)', cB('casing.b', c.casing.b)) +
      cR('Профиль', cS('casing.prof', profOpts('casing'), c.casing.prof)) +
      cR(
        'Стык в углах',
        cS(
          'casing.join',
          [
            ['45', 'под 45°'],
            ['90', 'под 90°']
          ],
          c.casing.join
        )
      ) +
      cR('Цвет', cC('casing.color', c.casing.color, DCOL))
  );
  h += cGrp(
    'Петли',
    `${HINGE_T[c.hinges.type]} × ${c.hinges.count * M.leaves.length}`,
    cR('Тип', cS('hinges.type', Object.entries(HINGE_T), c.hinges.type)) +
      cR(
        'На створку',
        cS(
          'hinges.count',
          [
            [2, '2'],
            [3, '3'],
            [4, '4']
          ],
          c.hinges.count
        )
      ) +
      hwModelRow('Модель', 'hinges.model', doorModelsOf('doorhinge', c.hinges.type), c.hinges.model, 'по умолчанию') +
      cR('От верха полотна', cN('hinges.top', c.hinges.top)) +
      cR('От низа полотна', cN('hinges.bottom', c.hinges.bottom)) +
      cR('Цвет', cC('hinges.color', c.hinges.color, MCOL))
  );
  h += cGrp(
    'Ручка',
    HANDLE_T[c.handle.type] +
      (c.handle.type !== 'none' && c.handle.type !== 'flush'
        ? ' · ' + (HANDLE_SER[c.handle.series || 'round'] || '')
        : ''),
    cR('Тип', cS('handle.type', Object.entries(HANDLE_T), c.handle.type)) +
      (c.handle.type !== 'none' && c.handle.type !== 'flush'
        ? cR('Серия', cS('handle.series', Object.entries(HANDLE_SER), c.handle.series || 'round'))
        : '') +
      cR('Высота', cN('handle.h', c.handle.h)) +
      cR('Цвет', cC('handle.color', c.handle.color, MCOL))
  );
  h += cGrp(
    'Замок',
    LOCK_T[c.lock.type],
    cR('Тип', cS('lock.type', Object.entries(LOCK_T), c.lock.type)) +
      (c.mode === 'entry'
        ? ''
        : hwModelRow('Модель', 'lock.model', doorModelsOf('doorlock', c.lock.type), c.lock.model, 'по умолчанию') +
          (c.lock.type === 'cyl'
            ? hwModelRow('Цилиндр', 'lock.cyl', doorModelsOf('doorcyl'), c.lock.cyl, 'по толщине полотна')
            : ''))
  );
  const cl = c.closer || (c.closer = { type: 'none', color: '#a9adb0' });
  h += cGrp(
    'Доводчик',
    CLOSER_T[cl.type],
    cR('Тип', cS('closer.type', Object.entries(CLOSER_T), cl.type)) +
      (cl.type === 'arm' ? cR('Цвет', cC('closer.color', cl.color, MCOL)) : '')
  );
  h += cGrp(
    'Стопор',
    STOP_T[c.stop.type],
    cR('Тип', cS('stop.type', Object.entries(STOP_T), c.stop.type)) + cR('Цвет', cC('stop.color', c.stop.color, MCOL))
  );
  const thr = (c.thr && c.thr.type) || 'none';
  const sl = sealCalc(e, M);
  h += cGrp(
    'Порог и уплотнитель',
    (thr !== 'none' ? 'порог · ' : '') + (sl.len ? sl.buy.toFixed(1).replace('.', ',') + ' м' : 'без уплотнителя'),
    cR('Порог', cS('thr.type', Object.entries(THR_T), thr)) +
      cR('Уплотнитель', cS('seal.type', Object.entries(SEAL_T), sl.type || 'none')) +
      cR(
        'Длина',
        `<span class="hint" title="Контур притвора: 2 × высота полотна + ширина${M.leaves.length > 1 ? ' + притвор пассивной створки' : ''}, запас 5 %">${sl.len ? sl.len.toFixed(2).replace('.', ',') + ' м, к закупке ' + sl.buy.toFixed(1).replace('.', ',') + ' м' : '—'}</span>`
      )
  );
  if (c.mode === 'entry') {
    const en = c.entry || (c.entry = defEntry());
    const o_ = a => a.map(x => [x, x]);
    h += cGrp(
      'Входная дверь',
      en.locks + ' замка',
      cR(
        'Отделка снаружи',
        cS('entry.outFin', o_(['Порошковое напыление', 'МДФ-панель 16 мм', 'Терморазрыв + МДФ']), en.outFin)
      ) +
        cR('Цвет снаружи', cC('entry.outCol', en.outCol, DCOL)) +
        cR('Отделка изнутри', cS('entry.inFin', o_(['МДФ-панель 10 мм', 'МДФ-панель 16 мм', 'Зеркало']), en.inFin)) +
        cR('Цвет изнутри', cC('entry.inCol', en.inCol, DCOL)) +
        cR('Утеплитель', cS('entry.insul', o_(['минвата', 'пенополиуретан', 'без утеплителя']), en.insul)) +
        cR(
          'Контуров уплотнения',
          cS(
            'entry.seal',
            [
              [1, '1'],
              [2, '2'],
              [3, '3']
            ],
            en.seal
          )
        ) +
        cR(
          'Замков',
          cS(
            'entry.locks',
            [
              [1, '1'],
              [2, '2']
            ],
            en.locks
          )
        ) +
        cR('Глазок', cB('entry.peep', en.peep)) +
        cR('Порог', cB('entry.thr', en.thr))
    );
  }
  return (
    h +
    `<div class="btnrow"><button class="btn" id="bDoorDraw" title="Чертежи двери: полотно с наполнением, коробка, доборы и наличники, фрезеровки под фурнитуру, уплотнитель, схема сборки">Чертежи…</button><button class="btn" id="bProf">Профили сечений…</button></div>`
  );
}
export function winPanel(e) {
  const c = e.cfg;
  const kindRow = cGrp(
    'Вид изделия',
    c.kind === 'alu' ? 'Витраж алюминиевый' : 'Окно ПВХ',
    cR(
      'Изделие',
      cS(
        'kind',
        [
          ['pvc', 'Окно / балконный блок ПВХ'],
          ['alu', 'Витраж алюминиевый (стоечно-ригельный / рамный)']
        ],
        c.kind || 'pvc'
      )
    )
  );
  if (c.kind === 'alu') return kindRow + aluPanel(e) + muntPanel(e);
  if (!c.door) c.door = winDoorDefaults();
  const M = winModel(e);
  if (!M) return '';
  const sy = M.sy,
    gl = M.gl,
    over = gl.t > sy.gmax;
  const D = c.door;
  const A = M.arch;
  let h =
    kindRow +
    (A ? archPanel(M) : '') +
    (A
      ? ''
      : cGrp(
          'Балконная дверь',
          D.on ? `${D.side === 'L' ? 'слева' : 'справа'}, ${D.w} мм` : 'нет',
          cR('Дверь в окне (балконный блок)', cB('door.on', !!D.on)) +
            (D.on
              ? cR(
                  'Сторона (вид изнутри)',
                  cS(
                    'door.side',
                    [
                      ['L', 'слева'],
                      ['R', 'справа']
                    ],
                    D.side
                  )
                ) +
                cR('Ширина двери по раме', cN('door.w', D.w)) +
                cR('Низ оконной части от пола', cN('door.ws', D.ws)) +
                cR(
                  'Открывание двери',
                  cS(
                    'door.t',
                    [
                      ['tt', 'поворотно-откидная'],
                      ['turn', 'поворотная']
                    ],
                    D.t
                  )
                ) +
                cR('Заполнение', cS('door.panel', Object.entries(WDOOR_PANEL), D.panel)) +
                cR('Балконная защёлка', cB('door.latch', !!D.latch)) +
                cR('Москитная сетка', cB('door.net', !!D.net)) +
                `<dt></dt><dd class="hint">Проём доходит до пола; под оконной частью остаётся стена, подоконник и отлив — только под окном.</dd>`
              : '')
        )) +
    cGrp(
      'Профиль и стеклопакет',
      sy.n,
      cR(
        'Профильная система',
        cS(
          'sys',
          WSYS.map(s => [s.id, `${s.n} · ${s.d} мм, ${s.ch} кам.`]),
          c.sys
        )
      ) +
        cR(
          'Стеклопакет',
          cS(
            'glass',
            WGLASS.map(g => [g.id, `${g.n}, ${g.t} мм`]),
            c.glass
          )
        ) +
        (over ? `<dt></dt><dd class="bad">толще допустимого для профиля (до ${sy.gmax} мм)</dd>` : '') +
        cR('Монтажная глубина от улицы', `<input type="number" data-c="inset" data-ct="n" value="${fmt(M.inset)}">`) +
        cR('Монтажный шов', cN('gap', c.gap)) +
        cR('Улица с другой стороны', `<input type="checkbox" data-f2="flip" ${e.flip ? 'checked' : ''}>`)
    );
  let cols = `<div class="colrow muted"><span>№</span><span>Тип открывания</span><span>Петли</span><span>Доля</span><span title="Москитная сетка">Сетка</span><span></span></div>`;
  c.cols.forEach((k, i) => {
    cols += `<div class="colrow"><b>${i + 1}</b>${cS('cols.' + i + '.t', Object.entries(SASH_T), k.t)}${cS(
      'cols.' + i + '.hg',
      [
        ['L', 'слева'],
        ['R', 'справа']
      ],
      k.hg
    )}<input type="number" step="0.1" data-c="cols.${i}.r" data-ct="n" value="${esc(k.r)}" aria-label="Доля ширины">${k.t === 'fixed' ? '<span></span>' : `<input type="checkbox" data-c="cols.${i}.net" data-ct="b" ${k.net ? 'checked' : ''} aria-label="Москитная сетка">`}<button class="btn" data-delcol="${i}" ${c.cols.length < 2 ? 'disabled' : ''} aria-label="Удалить створку" style="padding:1px 6px">×</button></div>`;
  });
  h += cGrp(
    'Створки',
    WPRE[c.preset] ? WPRE[c.preset].n.split(':')[0] : `${c.cols.length} шт`,
    cR(
      'Схема',
      cS(
        'preset',
        [...Object.entries(WPRE).map(([k, v]) => [k, v.n]), ['custom', 'Своя схема']],
        WPRE[c.preset] ? c.preset : 'custom'
      )
    ) +
      cols +
      `<div class="btnrow"><button class="btn" id="bAddCol">+ Створка</button></div>` +
      (A ? '' : cR('Фрамуга сверху, мм', cN('transom', c.transom))) +
      (!A && c.transom > 0
        ? cR(
            'Фрамуга',
            cS(
              'transomT',
              [
                ['fixed', 'Глухая'],
                ['tilt', 'Откидная']
              ],
              c.transomT
            )
          )
        : '')
  );
  h += muntPanel(e);
  h += cGrp(
    'Цвет и фурнитура',
    '',
    cR('Профиль снаружи', cC('colOut', c.colOut, WCOL)) +
      cR('Профиль внутри', cC('colIn', c.colIn, WCOL)) +
      cR('Ручки', cC('handleCol', c.handleCol, [['#f4f5f3', 'Белые'], ...MCOL]))
  );
  h += cGrp(
    'Подоконник',
    c.sill.on ? SILL_M[c.sill.mat][0] : 'нет',
    cR('Подоконник', cB('sill.on', c.sill.on)) +
      (c.sill.on
        ? cR(
            'Материал',
            cS(
              'sill.mat',
              Object.entries(SILL_M).map(([k, v]) => [k, v[0]]),
              c.sill.mat
            )
          ) +
          cR('Свес в помещение', cN('sill.over', c.sill.over)) +
          cR('Заход в стену с каждой стороны', cN('sill.side', c.sill.side)) +
          cR('Толщина', cN('sill.th', c.sill.th)) +
          cR('Глубина', fmt(c.sill.over - M.dIn) + ' мм')
        : '')
  );
  h += cGrp(
    'Отлив и откосы',
    SLOPE_T[c.slopes],
    cR('Отлив', cB('drip.on', c.drip.on)) +
      (c.drip.on ? cR('Вынос отлива', cN('drip.over', c.drip.over)) : '') +
      cR('Откосы', cS('slopes', Object.entries(SLOPE_T), c.slopes))
  );
  return h;
}
/** The group «Арка» of an arched PVC window: how it is divided, the place of the transom, the lengths and areas by the curve. */
function archPanel(M) {
  const c = M.c,
    A = M.arch;
  const tr = winArchTr(c);
  const glass = M.secs.reduce((a, s) => {
    const g = winGlassOf(s);
    return a + (g.poly ? areaXZ(g.poly) : (g.x1 - g.x0) * (g.z1 - g.z0));
  }, 0);
  return cGrp(
    'Арка',
    A.rTxt,
    cR('Деление', cS('arch.t', Object.entries(WIN_ARCH_T), tr ? 'tr' : 'whole')) +
      (tr ? cR('Импост ниже пяты', cN('arch.dn', Math.round(A.low ? 0 : A.zs - A.trZ))) : '') +
      (A.low ? `<dt></dt><dd class="bad">Под импостом не остаётся высоты для створок — поля идут до арки</dd>` : '') +
      (A.trZ == null && c.cols.some(k => k.t !== 'fixed')
        ? `<dt></dt><dd class="hint">Створки — по контуру арки: возможность и размеры подтвердите у производителя профиля.</dd>`
        : '') +
      cR('Рама по дуге', `${fmtNum(archLenOf(A.out, A.zs) / 1000, 2)} м`) +
      cR('Остекление в свету', `${fmtNum(glass / 1e6, 2)} м²`)
  );
}
/** The group «Раскладка (шпросы)» of a window and a curtain wall. */
function muntPanel(e) {
  const m = { ...muntDefaults(), ...(e.cfg.munt || {}) },
    A = !isRectOutline(e);
  const rays = A && m.top === 'rays';
  return cGrp(
    'Раскладка (шпросы)',
    m.on ? `${m.nx}×${m.nz}${rays ? ` + лучи ${m.rays}` : ''}` : 'нет',
    cR('Раскладка', cB('munt.on', !!m.on)) +
      (m.on
        ? cR('Вид', cS('munt.kind', Object.entries(MUNT_KIND), m.kind)) +
          cR('Ширина планки, мм', cN('munt.w', m.w)) +
          cR('Полей по ширине стекла', cN('munt.nx', m.nx)) +
          cR(A && m.top !== 'grid' ? 'Полей по высоте до пяты' : 'Полей по высоте стекла', cN('munt.nz', m.nz)) +
          (A ? cR('В арке', cS('munt.top', Object.entries(MUNT_TOP), m.top)) : '') +
          (rays
            ? cR('Число лучей', cN('munt.rays', m.rays)) +
              cR('Угол крайнего луча, ° (0 — поровну)', cN('munt.ray0', m.ray0)) +
              cR('Внутренняя дуга', cB('munt.ring', !!m.ring)) +
              (m.ring ? cR('Радиус дуги, % арки', cN('munt.ringK', m.ringK)) : '')
            : '')
        : '')
  );
}
function setPath(o, path, v) {
  const ks = path.split('.');
  if (ks[0] === 'munt' && !o.munt) o.munt = muntDefaults();
  if (ks[0] === 'arch' && !o.arch) o.arch = {};
  if (ks[0] === 'thr' && !o.thr) o.thr = { type: 'none' };
  if (ks[0] === 'seal' && !o.seal) o.seal = {};
  let t = o;
  for (let i = 0; i < ks.length - 1; i++) t = t[ks[i]];
  t[ks[ks.length - 1]] = v;
}
export function bindCfg(el, e) {
  el.querySelectorAll('details.cfg').forEach(d =>
    d.addEventListener('toggle', () => {
      d.open ? openGroups.add(d.dataset.g) : openGroups.delete(d.dataset.g);
    })
  );
  el.querySelectorAll('[data-c]').forEach(
    inp =>
      (inp.onchange = () => {
        const p = inp.dataset.c;
        let v = inp.dataset.ct === 'b' ? inp.checked : inp.dataset.ct === 'n' ? parseFloat(inp.value) : inp.value;
        if (inp.dataset.ct === 'n' && !isFinite(v)) return;
        if (/^(leaf\.count|hinges\.count|entry\.seal|entry\.locks)$/.test(p)) v = +v;
        if (p === 'leaf.split') v = +v;
        pushUndo();
        if (e.type === 'window' && p === 'door.on') {
          winDoorToggle(e, v);
          changed();
          return;
        }
        if (e.type === 'window' && p === 'kind') {
          e.cfg.kind = v;
          if (v === 'alu' && !e.cfg.alu) {
            e.cfg.alu = aluDefaults(e.w, e.h);
            aluArchFit(e);
          }
          changed();
          return;
        }
        if (e.type === 'window' && p === 'preset') {
          if (WPRE[v]) {
            e.cfg.cols = JSON.parse(JSON.stringify(WPRE[v].cols));
          }
          e.cfg.preset = v;
        } else {
          setPath(e.cfg, p, v);
          if (e.type === 'window' && p.startsWith('cols.')) e.cfg.preset = 'custom';
        }
        changed();
      })
  );
  el.querySelectorAll('[data-dmode]').forEach(
    b =>
      (b.onclick = () => {
        if (e.cfg.mode === b.dataset.dmode) return;
        pushUndo();
        applyDoorMode(e.cfg, b.dataset.dmode);
        changed();
        log(
          b.dataset.dmode === 'hidden'
            ? 'Дверь переключена на скрытую: короб в плоскости стены, без наличников и доборов, скрытые петли'
            : b.dataset.dmode === 'entry'
              ? 'Дверь переключена на входную: стальная коробка, полотно 80 мм, 2 замка, порог'
              : 'Дверь переключена на обычную'
        );
      })
  );
  el.querySelectorAll('[data-f2]').forEach(
    inp =>
      (inp.onchange = () => {
        pushUndo();
        e[inp.dataset.f2] = inp.checked;
        changed();
      })
  );
  const lw = el.querySelector('[data-lw]'),
    lh = el.querySelector('[data-lh]');
  if (lw)
    lw.onchange = () => {
      const v = parseFloat(lw.value);
      if (v > 200) {
        pushUndo();
        setLeafSize(e, v, 0);
        changed();
      }
    };
  if (lh)
    lh.onchange = () => {
      const v = parseFloat(lh.value);
      if (v > 500) {
        pushUndo();
        setLeafSize(e, 0, v);
        changed();
      }
    };
  el.querySelectorAll('[data-delcol]').forEach(
    b =>
      (b.onclick = () => {
        pushUndo();
        e.cfg.cols.splice(+b.dataset.delcol, 1);
        e.cfg.preset = 'custom';
        changed();
      })
  );
  const ac = el.querySelector('#bAddCol');
  if (ac)
    ac.onclick = () => {
      pushUndo();
      e.cfg.cols.push({ r: 1, t: 'tt', hg: 'R', net: true });
      e.cfg.preset = 'custom';
      changed();
    };
  const bdd = el.querySelector('#bDoorDraw');
  if (bdd) bdd.onclick = () => uiHooks.openFurnDraw('door', e.id);
  const bp = el.querySelector('#bProf');
  if (bp) bp.onclick = () => uiHooks.openProfiles(e.cfg.frame.prof);
}
