import { drHardware } from './drilling.js';
import { hwKind } from './hw-icons.js';

/**
 * blocks/furniture/asm-model
 *
 * Plan of the assembly steps of a furniture item: from the parts of the drawing model (boxes, positions, holes of the drilling)
 * and the hardware list it makes the order of the steps (carcass, back, shelves, drawers, hinges and fronts, handles, wall…),
 * for every step — the new parts with the way they are inserted, the hardware (counted from the same holes and rows as the
 * hardware sheet and the specification) and the key of the detail of the fastening. The sheets are drawn in asm-sheets.
 */



/** Stages of the assembly in their order: the rank is the index. */
const ASM_STAGES = [
  'side',
  'bottom',
  'top',
  'fixshelf',
  'plinth',
  'back',
  'shelf',
  'drawer',
  'front',
  'coupe',
  'other'
];
/** Stage of a part by its name and group. */
function asmStageOf(p) {
  const n = p.name || '';
  if (/^Дверь-купе/.test(n)) return 'coupe';
  if (p.grp === 'Ящики' || /ящика/.test(n)) return 'drawer';
  if (/Фронт внутреннего ящика/.test(n)) return 'drawer';
  if (p.grp === 'Фасады' || p.grp === 'Доборы' || /^Фасад|Панель глухая|Фальшпланка|^Добор/.test(n)) return 'front';
  if (/^Боковина|^Стойка|^Перегородка|^Проставка/.test(n)) return 'side';
  if (/^Дно$/.test(n)) return 'bottom';
  if (/^Крыша|^Царга/.test(n)) return 'top';
  if (/^Полка стационарная|^Полка над штангой/.test(n)) return 'fixshelf';
  if (/^Цоколь/.test(n)) return 'plinth';
  if (/^Полка/.test(n)) return 'shelf';
  if (/^Задняя стенка/.test(n) || p.mat === 'hdf') return 'back';
  return 'other';
}
/** Rank of a stage in the order of the assembly. */
const rankOf = st => Math.max(0, ASM_STAGES.indexOf(st));
/** Stage of a part by the name stored in a joint hole (mn). */
const stageByName = n => asmStageOf({ name: n || '', grp: /ящика/.test(n || '') ? 'Ящики' : '' });

/**
 * Entries of the scene of the assembly: one per part of the units, with the box shifted by place(unit) and the stage.
 * Synthetic metal sides of drawers (the Blum box sides) are added to every drawer bottom.
 */
export function asmEntries(units, place) {
  const E = [];
  for (const U of units) {
    const [dx, dy, dz] = place ? place(U) : [0, 0, 0];
    const own = [];
    for (const p of U.parts) {
      if (p.nocut) continue;
      const b = p.box
        ? [p.box[0] + dx, p.box[1] + dy, p.box[2] + dz, p.box[3] + dx, p.box[4] + dy, p.box[5] + dz]
        : null;
      const e = { p, U, b, stage: asmStageOf(p), pos: p.pos };
      own.push(e);
      E.push(e);
    }
    // hinge cups on the doors (the same places as the drilled Ø35 holes)
    for (const f of own.filter(e => e.b && (e.p.holes || []).some(h => h.k === 'cup'))) {
      const b = f.b,
        ext = [b[3] - b[0], b[4] - b[1], b[5] - b[2]];
      if (ext[1] > ext[0] || ext[1] > ext[2]) continue;
      for (const h of f.p.holes.filter(q => q.k === 'cup')) {
        const cz = b[2] + (Math.abs(ext[2] - f.p.L) < Math.abs(ext[0] - f.p.L) ? h.x : h.y);
        const cx = f.p.hinge === 'R' ? b[3] - 22.5 : b[0] + 22.5;
        E.push({
          p: null,
          syn: 'cup',
          hinge: f.p.hinge,
          U,
          b: [cx - 17.5, b[1] - 12, cz - 17.5, cx + 17.5, b[1], cz + 17.5],
          stage: 'front',
          st: 'metal'
        });
        // mounting plate on the inner face of the panel at the hinge side (Ø5 holes 37 mm from the front edge) and the arm to the cup
        const xc = f.p.hinge === 'R' ? b[3] - 20 : b[0] + 20;
        let v = null,
          vd = 40;
        for (const q of E)
          if (q.b && q.p && !q.syn && q.b[3] - q.b[0] <= 40 && q.b[4] - q.b[1] > 200 && q.b[5] - q.b[2] > 200) {
            const d = Math.abs((q.b[0] + q.b[3]) / 2 - xc);
            if (d < vd && cz > q.b[2] && cz < q.b[5] && q.b[4] <= b[1] + 40 && q.b[4] > b[1] - 80) {
              v = q;
              vd = d;
            }
          }
        if (v) {
          const hi = f.p.hinge !== 'R',
            yc = v.b[4] - 37,
            fx = hi ? v.b[3] : v.b[0];
          E.push({
            p: null,
            syn: 'plate',
            U,
            b: [hi ? fx : fx - 3, yc - 9, cz - 24, hi ? fx + 3 : fx, yc + 9, cz + 24],
            stage: 'front',
            st: 'metal'
          });
          E.push({
            p: null,
            syn: 'arm',
            hinge: f.p.hinge,
            U,
            b: [
              hi ? fx : Math.min(fx - 8, cx - 8),
              yc - 4,
              cz - 5,
              hi ? Math.max(fx + 8, cx + 8) : fx,
              b[1] - 12,
              cz + 5
            ],
            stage: 'front',
            st: 'metal'
          });
        }
      }
    }
    // drawer boxes: metal sides beside every bottom
    for (const bt of own.filter(e => e.b && /^Дно ящика/.test(e.p.name))) {
      const bk = own
        .filter(e => e.b && /^Задняя стенка ящика/.test(e.p.name))
        .sort(
          (a, c) =>
            Math.abs(a.b[2] - bt.b[2]) +
            Math.abs(a.b[0] - bt.b[0]) -
            Math.abs(c.b[2] - bt.b[2]) -
            Math.abs(c.b[0] - bt.b[0])
        )[0];
      const zt = bk ? bk.b[5] : bt.b[5] + 120;
      for (const [x0, x1] of [
        [bt.b[0] - 13, bt.b[0]],
        [bt.b[3], bt.b[3] + 13]
      ])
        E.push({
          p: null,
          syn: 'side',
          U,
          b: [x0, bt.b[1], bt.b[2] - 6, x1, bt.b[4], zt],
          stage: 'drawer',
          st: 'metal'
        });
    }
  }
  return E;
}
/** Direction and length of the shift of a new entry from its place: [dx, dy, dz]. */
export function asmOffset(e, box, unit) {
  const [W, D, H] = [box[3] - box[0], box[4] - box[1], box[5] - box[2]];
  const g = Math.min(260, Math.max(90, Math.max(W, H) * 0.1));
  const c = [(e.b[0] + e.b[3]) / 2, (e.b[1] + e.b[4]) / 2, (e.b[2] + e.b[5]) / 2];
  const mid = [(box[0] + box[3]) / 2, (box[1] + box[4]) / 2, (box[2] + box[5]) / 2];
  void D;
  if (e.syn === 'plate') return [0, 0, 0];
  switch (e.stage) {
    case 'side':
      return [Math.sign(c[0] - mid[0]) * g * 1.3 || g, 0, 0];
    case 'bottom':
      return [0, g * 1.5, 0];
    case 'top':
      return [0, 0, g];
    case 'fixshelf':
    case 'shelf':
      return [0, g * 1.7, 0];
    case 'plinth':
      return [0, g * 1.4, 0];
    case 'back':
      return [0, -g * 1.1, 0];
    case 'drawer':
      return e.syn || /Дно|Задняя/.test((e.p && e.p.name) || '') ? [0, g * 2.3, 0] : [0, g * 3.2, 0];
    case 'front':
    case 'coupe': {
      // a hinged door also moves aside, to its hinge side, so that the mounting plates stay visible
      const hg = (e.p && e.p.hinge) || e.hinge;
      if (hg === 'L' || hg === 'R') return [(hg === 'L' ? -1 : 1) * Math.max(g, (e.b[3] - e.b[0]) * 0.7), g * 1.5, 0];
      return [0, g * 1.5, 0];
    }
    default:
      void unit;
      return [0, g, 0];
  }
}
/** Bounding box of the entries with boxes. */
export function asmBounds(E) {
  const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
  for (const e of E)
    if (e.b)
      for (let i = 0; i < 3; i++) {
        b[i] = Math.min(b[i], e.b[i]);
        b[i + 3] = Math.max(b[i + 3], e.b[i + 3]);
      }
  return b;
}
/** Hole counts of the entries by the step of the assembly: { conf, cam, dowel, plates, run, hdlScrews, pin, cups } per step id. */
function asmHoleCounts(E, stepOfStage) {
  const R = {};
  const at = id => (R[id] = R[id] || { conf: 0, cam: 0, dowel: 0, plates: 0, run: 0, hdlScrews: 0, pin: 0, cups: 0 });
  const stepFor = st => {
    for (let r = rankOf(st); r >= 0; r--) if (stepOfStage[ASM_STAGES[r]]) return stepOfStage[ASM_STAGES[r]];
    return stepOfStage[ASM_STAGES.find(s => stepOfStage[s])];
  };
  for (const e of E) {
    if (!e.p) continue;
    for (const h of e.p.holes || []) {
      if (h.k === 'conf' && h.f === 'E')
        at(stepFor(rankOf(e.stage) >= rankOf(stageByName(h.mn)) ? e.stage : stageByName(h.mn))).conf++;
      else if (h.k === 'cam')
        at(stepFor(rankOf(e.stage) >= rankOf(stageByName(h.mn)) ? e.stage : stageByName(h.mn))).cam++;
      else if (h.k === 'dowel' && h.f === 'E')
        at(stepFor(rankOf(e.stage) >= rankOf(stageByName(h.mn)) ? e.stage : stageByName(h.mn))).dowel++;
      else if (h.k === 'plate') at('fronts').plates++;
      else if (h.k === 'run') at('drawers').run++;
      else if (h.k === 'hdl') at('handles').hdlScrews++;
      else if (h.k === 'pin') at('shelves').pin++;
      else if (h.k === 'cup') at('fronts').cups++;
    }
  }
  return R;
}
/** Steps of the carcass work: id, title, the stages it adds. */
const ASM_DEFS = [
  { id: 'carcass', stages: ['side', 'bottom'] },
  { id: 'top', stages: ['top'] },
  { id: 'fix', stages: ['fixshelf', 'other'] },
  { id: 'plinth', stages: ['plinth'] },
  { id: 'back', stages: ['back'] },
  { id: 'shelves', stages: ['shelf'] },
  { id: 'drawerbox', stages: [] },
  { id: 'drawers', stages: ['drawer'] },
  { id: 'fronts', stages: ['front'] },
  { id: 'coupe', stages: ['coupe'] },
  { id: 'handles', stages: [] },
  { id: 'adjust', stages: [] },
  { id: 'wall', stages: [] },
  { id: 'caps', stages: [] }
];
/** Step of the hardware row by its kind (the first of the list that exists wins). */
const ASM_ROW = {
  hinge: ['fronts'],
  tipon: ['fronts'],
  straight: ['fronts'],
  lift: ['fronts'],
  seal: ['fronts', 'coupe'],
  fridgeslide: ['fronts', 'drawers'],
  drawer: ['drawerbox', 'drawers'],
  rod: ['shelves', 'fix', 'carcass'],
  shelfpin: ['shelves', 'fix', 'carcass'],
  pantograph: ['shelves', 'fix', 'carcass'],
  trousers: ['drawers', 'shelves'],
  basket: ['drawers', 'shelves'],
  bottle: ['drawers', 'shelves'],
  lemans: ['shelves', 'fronts'],
  nail: ['back'],
  hidrod: ['wall'],
  leg: ['wall'],
  clip: ['wall', 'plinth'],
  hanger: ['wall'],
  wallfix: ['wall'],
  angle: ['wall', 'fronts'],
  tie: ['wall'],
  handle: ['handles'],
  knob: ['handles'],
  edge: ['handles'],
  gola: ['handles'],
  screw: ['handles'],
  track: ['coupe'],
  roller: ['coupe'],
  stopper: ['coupe'],
  brush: ['coupe'],
  film: ['coupe'],
  hprof: ['coupe'],
  cprof: ['coupe'],
  tray: ['wall'],
  clamp: ['wall'],
  sink: ['wall'],
  hood: ['wall'],
  confcap: ['caps'],
  camcap: ['caps']
};
/**
 * Plan of the assembly of one object (entries E, hardware rows [name, q, u] without the drilling ones, join type).
 * Returns the steps: { id, title, text, news: entries, olds: entries, parts: [{ pos, qty, p }], hw: [{ k, n, q, u }], detail }.
 */
export function asmPlan(E, rows, join, opts = {}) {
  const has = st => E.some(e => e.stage === st);
  const present = {
    carcass: has('side') || has('bottom'),
    top: has('top'),
    fix: has('fixshelf') || has('other'),
    plinth: has('plinth'),
    back: has('back'),
    shelves: has('shelf') || rows.some(r => /shelfpin|rod|pantograph/.test(hwKind(r[0]).k)),
    drawerbox: E.some(e => e.p && /^Дно ящика/.test(e.p.name)),
    drawers: has('drawer') || rows.some(r => hwKind(r[0]).k === 'drawer'),
    fronts: has('front') || rows.some(r => /^(hinge|lift)$/.test(hwKind(r[0]).k)),
    coupe: has('coupe') || rows.some(r => hwKind(r[0]).g === 'coupe'),
    handles:
      rows.some(r => hwKind(r[0]).g === 'handle') || E.some(e => e.p && (e.p.holes || []).some(h => h.k === 'hdl')),
    adjust: false,
    wall: rows.some(r => /^(leg|clip|hanger|wallfix|angle|hidrod|tie)$/.test(hwKind(r[0]).k)),
    caps: false
  };
  present.adjust = (present.fronts && rows.some(r => hwKind(r[0]).k === 'hinge')) || present.coupe;
  const stepOfStage = {};
  const defs = ASM_DEFS.filter(d => present[d.id]);
  for (const d of defs) for (const s of d.stages) stepOfStage[s] = d.id;
  const HC = asmHoleCounts(E, stepOfStage);
  // hardware: the drilled rows come from the holes of the step, the others from the rows by the kind
  const bucket = {};
  const put = (id, k, n, q, u = 'шт') => {
    if (!(q > 0)) return;
    const b = (bucket[id] = bucket[id] || []);
    const f = b.find(x => x.n === n);
    if (f) f.q += q;
    else b.push({ k, n, q: Math.round(q * 100) / 100, u });
  };
  const drillK = /^(conf|confcap|cam|camcap|bolt|dowel|eurovint|screw)$/;
  let capRows = [];
  for (const id of Object.keys(HC)) {
    const c = HC[id];
    const hw = drHardware(
      {
        conf: c.conf,
        cam: c.cam,
        dowel: c.dowel,
        plates: Math.floor(c.plates / 2),
        run: c.run + (c.plates % 2),
        hdlScrews: c.hdlScrews
      },
      join
    );
    // plates: two Eurovint per plate; the drilled count is the number of plate holes
    for (const [n, q, u] of hw) {
      const k = hwKind(n).k;
      if (k === 'confcap' || k === 'camcap') capRows.push([n, q, u]);
      else put(id, k, n, q, u);
    }
    if (c.pin && !rows.some(r => hwKind(r[0]).k === 'shelfpin'))
      put('shelves', 'shelfpin', 'Полкодержатель Ø5 (под переставные полки)', c.pin);
  }
  if (capRows.length) {
    for (const [n, q, u] of capRows) put('caps', hwKind(n).k, n, q, u);
    present.caps = true;
  }
  for (const [n, q, u] of rows) {
    const kd = hwKind(n);
    if (drillK.test(kd.k)) continue;
    const order = ASM_ROW[kd.k] || ['wall'];
    const id =
      order.find(x => defs.some(d => d.id === x) || (x === 'caps' && present.caps)) ||
      (defs.length ? defs[defs.length - 1].id : 'carcass');
    put(id, kd.k, n, q, u);
  }
  if (present.caps && !defs.some(d => d.id === 'caps')) defs.push(ASM_DEFS.find(d => d.id === 'caps'));
  const steps = [];
  let done = [];
  const box = asmBounds(E);
  for (const d of defs) {
    let news = E.filter(e => d.stages.includes(e.stage));
    if (d.id === 'drawerbox') news = [];
    const st = {
      id: d.id,
      stages: d.stages,
      news,
      olds: done.slice(),
      hw: bucket[d.id] || [],
      parts: [],
      box
    };
    const m = new Map();
    const listed =
      d.id === 'drawerbox'
        ? E.filter(e => e.p && e.p.grp === 'Ящики')
        : d.id === 'drawers'
          ? news.filter(e => !(e.p && e.p.grp === 'Ящики'))
          : news;
    for (const e of listed)
      if (e.p) {
        const g = m.get(e.pos) || { pos: e.pos, qty: 0, p: e.p };
        g.qty += e.p.qty || 1;
        m.set(e.pos, g);
      }
    st.parts = [...m.values()].sort((a, b) => a.pos - b.pos);
    if (d.id === 'drawers' && !st.parts.length) st.note = 'Ящики собраны на предыдущем шаге.';
    asmText(st, join, E, opts);
    steps.push(st);
    done = done.concat(news);
  }
  return steps;
}
/** Title, instruction text and detail key of the step. */
function asmText(st, join, E, opts) {
  const mf = join === 'minifix';
  const T = {
    carcass: [
      'Боковины и дно',
      mf
        ? [
            'Вклейте шканты в торцы дна, вкрутите штоки в пласти боковин.',
            'Вставьте торцы дна в боковины, поверните эксцентрики на пол-оборота по часовой стрелке.'
          ]
        : [
            'Положите боковину на ровную поверхность, соедините с дном конфирматами 7×50.',
            'Установите вторую боковину, проверьте прямой угол по диагоналям.'
          ],
      mf ? 'minifix' : 'conf'
    ],
    top: [
      'Крыша и верхние царги',
      mf
        ? ['Закрепите крышу штоками и эксцентриками так же, как дно.']
        : ['Закрепите крышу конфирматами 7×50 с обеих сторон.'],
      mf ? 'minifix' : 'conf'
    ],
    fix: [
      'Стационарные полки',
      ['Стационарные полки крепятся тем же крепежом, что дно; выставьте по разметке отверстий.'],
      mf ? 'minifix' : 'conf'
    ],
    plinth: [
      'Цоколь и задняя царга',
      ['Закрепите цоколь и заднюю царгу, они держат диагональ корпуса.'],
      mf ? 'minifix' : 'conf'
    ],
    back: [
      'Задняя стенка',
      [
        'Проверьте диагонали корпуса — они должны совпасть с точностью 2 мм.',
        'Прибейте или прикрутите ХДФ с шагом 150 мм по периметру.'
      ],
      'back'
    ],
    shelves: [
      'Полки, полкодержатели, штанги',
      [
        'Вставьте полкодержатели в отверстия шага 32 мм на нужной высоте.',
        'Положите полки; штанги закрепите в держателях.'
      ],
      'pins'
    ],
    drawerbox: [
      'Сборка ящика',
      [
        'Вставьте дно и заднюю стенку между боковинами комплекта Blum, зафиксируйте замками.',
        'Прикрепите фасад ящика к кронштейнам, выставьте высоту.'
      ],
      'drawerbox'
    ],
    drawers: [
      'Направляющие и установка ящиков',
      [
        'Закрепите направляющие на боковинах по отверстиям Ø5 (37 / 261 / 485 мм от переднего края).',
        'Вставьте ящики до щелчка фиксаторов, отрегулируйте положение фасадов.'
      ],
      'runner'
    ],
    fronts: [
      'Петли и фасады',
      [
        'Вкрутите евровинтами монтажные планки в боковины, вставьте чашки петель в отверстия Ø35.',
        'Навесьте фасады на планки, закрутите фиксирующие винты.'
      ],
      'hinge'
    ],
    coupe: [
      'Двери-купе',
      [
        'Закрепите верхнюю и нижнюю направляющие по уровню.',
        'Вставьте двери сначала в верхнюю направляющую, затем в нижнюю; отрегулируйте ролики.'
      ],
      'coupe'
    ],
    handles: [
      'Ручки',
      ['Прикрутите ручки винтами М4 через отверстия фасадов; расстояние между центрами — по таблице присадки.'],
      'handle'
    ],
    adjust: [
      'Регулировка фасадов',
      ['Выставьте зазоры 2–3 мм тремя винтами петли: боковой сдвиг, глубина, высота.'],
      'adjust'
    ],
    wall: [
      'Установка на место и крепление к стене',
      ['Выставьте изделие по уровню опорами / навесами, закрепите к стене уголками и анкерами.'],
      'wall'
    ],
    caps: ['Заглушки', ['Закройте головки крепежа заглушками в цвет корпуса, протрите детали.'], 'caps']
  };
  const t = T[st.id] || [st.id, [''], ''];
  st.title = t[0];
  st.text = t[1];
  st.detail = t[2];
  void E;
  void opts;
}

