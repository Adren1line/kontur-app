/**
 * blocks/furniture/hw-blanks.js
 *
 * Library of the blanks of hardware: for every kind of hardware (hinge cup and plate, runner, handle, TIP-ON, shelf
 * support, door lock and strike, door hinge, glass hole / hinge notch) one record — the millings and the holes it
 * needs in the part, with sizes, tolerances and the source — as data. The drilling (`drillUnit`), the door drawings
 * and the glass drawings take their numbers from here and put the blank into the technical-task sheet (`tzSheet`),
 * so the 3D, the bill and the drawing keep one truth (ADR-001).
 *
 * A blank is written in its own frame: u — from the edge of the part into the part (mm), v — along the edge from the
 * anchor of the blank (mm). Features: `hole` { u, v, d, dep, thr, k } and `rect` { u, v, w, h, dep } (w along u,
 * h along v, centred on u, v). Numbers come from the generator's own data (a door lock record, a glass hole, the
 * `meta.drill` of a model) when the blank is given it; the rest are the constants below, each with its source.
 * What no source gives is `'уточнить'` — never a made-up number.
 */
/** The word written where a size or a tolerance is not in any source. */
export const HW_TBD = 'уточнить';

/**
 * Drilling of the facade hinge (Blum CLIP top: cup on the door, plate on the side panel), mm.
 * Source: the drilling of the program (ADR-001, `drillUnit`); the knowledge base «Blum — петли» gives the catalogue
 * schemes (p. 86–87, 119, 121) without the dimensions bound to the marks, so the cup depth (13; the model of the
 * catalogue shows 10,5) and the tolerances are still to be checked against the drawing of the catalogue.
 */
export const HW_HINGE = {
  cup: { d: 35, dep: 13, u: 22.5 },
  ins: { d: 8, dep: 11, du: 9.5, dv: 22.5 },
  plate: { d: 5, dv: 16, u: 37, depMax: 12 }
};
/** Screws of the runner of a drawer in the side panel: Ø, distances from the front edge of the panel, depth limit (mm). */
export const HW_RUNNER = { d: 5, us: [37, 261, 485], depMax: 12 };
/** Handle holes: Ø through the front; the distance between the axes of a short bar handle (mm). */
export const HW_HANDLE = { d: 5, moShort: 128, moLong: 160 };
/** Push-to-open pusher TIP-ON (Blum catalogue p. 192): travel of the pusher, mm; the place and the drilling are not given. */
const HW_TIPON = { travel: [17, 38] };

/** A round hole of a blank (see the frame of the blank in the header). */
const hole = o => ({ t: 'hole', ...o });
/** A rectangular milling of a blank. */
const bRect = o => ({ t: 'rect', ...o });

/**
 * The blanks. title, host (the part the feature is cut into), src (where the numbers come from), tol (tolerance text),
 * todo (what is to be checked), feats(data) — the features in the frame of the blank.
 * @type {Record<string, {kind:string, host:string, title:string, src:string, tol:string, todo:string[], feats:(d?:any)=>any[]}>}
 */
const HW_BLANKS = {
  'hinge-cup': {
    kind: 'hinge',
    host: 'front',
    title: 'Петля: чашка Ø35 и фланец INSERTA в фасаде',
    src: 'присадка программы (ADR-001, drilling.js); Blum, каталог 2024, стр. 86–87, 119, 121 — схема без привязки размеров в выписке',
    tol: HW_TBD,
    todo: ['глубина чашки 13 против 10,5 по модели Blum', 'допуски диаметра и глубины — по чертежу каталога'],
    feats: () => [
      hole({ u: HW_HINGE.cup.u, v: 0, d: HW_HINGE.cup.d, dep: HW_HINGE.cup.dep, k: 'cup' }),
      ...[-1, 1].map(s =>
        hole({
          u: HW_HINGE.cup.u + HW_HINGE.ins.du,
          v: s * HW_HINGE.ins.dv,
          d: HW_HINGE.ins.d,
          dep: HW_HINGE.ins.dep,
          k: 'ins'
        })
      )
    ]
  },
  'hinge-plate': {
    kind: 'hinge',
    host: 'carcass',
    title: 'Петля: монтажная планка на боковине',
    src: 'присадка программы (ADR-001, drilling.js); Blum — ответные планки CLIP (fm2)',
    tol: HW_TBD,
    todo: ['планка: Ø5 / 37 мм у программы, у модели Ø4,3 и 38,2 мм (разница 1,2 мм) — по чертежу каталога'],
    feats: () =>
      [-1, 1].map(s =>
        hole({
          u: HW_HINGE.plate.u,
          v: s * HW_HINGE.plate.dv,
          d: HW_HINGE.plate.d,
          dep: HW_HINGE.plate.depMax,
          k: 'plate'
        })
      )
  },
  runner: {
    kind: 'runner',
    host: 'carcass',
    title: 'Направляющая ящика: винты в боковине',
    src: 'присадка программы (ADR-001, drilling.js, hwRunHoleZ); Blum Tandem 563, модель владельца',
    tol: HW_TBD,
    todo: ['отверстий в модели направляющей нет — ряд 37 / 261 / 485 мм условность программы'],
    feats: () => HW_RUNNER.us.map(u => hole({ u, v: 0, d: HW_RUNNER.d, dep: HW_RUNNER.depMax, k: 'run' }))
  },
  handle: {
    kind: 'handle',
    host: 'front',
    title: 'Ручка-скоба: отверстия насквозь',
    src: 'присадка программы (ADR-001, drilling.js); межосевое — размер ручки (cfg.hSize)',
    tol: HW_TBD,
    todo: ['межосевое — по ручке выбранной серии'],
    /** @param {{mo?:number}} [d] mo — distance between the axes, mm */
    feats: d => {
      const mo = (d && d.mo) || HW_HANDLE.moShort;
      return [-1, 1].map(s => hole({ u: 0, v: (s * mo) / 2, d: HW_HANDLE.d, dep: 0, thr: true, k: 'hdl' }));
    }
  },
  'tip-on': {
    kind: 'pusher',
    host: 'carcass',
    title: 'TIP-ON: толкатель и боёк',
    src: 'Blum, каталог 2024, стр. 191–193 (ход 17 / 38 мм); шаблоны разметки стр. 675 и 698 не прочитаны',
    tol: HW_TBD,
    todo: [
      'место и присадка толкателя и бойка — уточнить по шаблону разметки Blum',
      'зазор фасада до толкателя — уточнить'
    ],
    feats: () => []
  },
  'shelf-ecc': {
    kind: 'shelfsup',
    host: 'shelf',
    title: 'Полкодержатель: отверстие в пласти полки',
    src: 'meta.drill модели полкодержателя (чертежи владельца; Hettich VB 36 M, Häfele Minifix 15)',
    tol: 'по meta.drill (edgeTol)',
    todo: [],
    /** @param {{D:number, depth:number, edge:number, edgeTol?:number}} d meta.drill of the model */
    feats: d => (d ? [hole({ u: d.edge, v: 0, d: d.D, dep: d.depth, k: 'cam', tol: d.edgeTol })] : [])
  },
  'door-lock': {
    kind: 'lock',
    host: 'leaf',
    title: 'Замок: планка и корпус в торце полотна',
    src: 'LOCK_MILL (door-drawings.js): типовые размеры замка; паспорт замка конкретной модели — уточнить',
    tol: HW_TBD,
    todo: ['размеры — типовые; сверить с паспортом выбранного замка'],
    /** @param {{face:number[], body:number[]}} d record of LOCK_MILL, mm */
    feats: d =>
      d && d.face
        ? [
            bRect({
              u: d.face[0] / 2,
              v: 0,
              w: d.face[0],
              h: d.face[1],
              dep: d.face[2],
              label: 'планка замка',
              k: 'face'
            }),
            bRect({
              u: d.body[0] / 2,
              v: 0,
              w: d.body[0],
              h: d.body[1],
              dep: d.body[2],
              label: 'корпус замка',
              k: 'body'
            })
          ]
        : []
  },
  'door-strike': {
    kind: 'strike',
    host: 'frame',
    title: 'Ответная планка: врезка в стойке коробки',
    src: 'LOCK_MILL (door-drawings.js): типовые размеры; паспорт замка — уточнить',
    tol: HW_TBD,
    todo: ['размеры — типовые; сверить с паспортом выбранного замка'],
    /** @param {{strike:number[], pocket:number[]}} d record of LOCK_MILL, mm */
    feats: d =>
      d && d.strike
        ? [
            bRect({
              u: d.strike[0] / 2,
              v: 0,
              w: d.strike[0],
              h: d.strike[1],
              dep: d.strike[2],
              label: 'планка',
              k: 'face'
            }),
            bRect({
              u: d.pocket[0] / 2,
              v: 0,
              w: d.pocket[0],
              h: d.pocket[1],
              dep: d.pocket[2],
              label: 'карман',
              k: 'body'
            })
          ]
        : []
  },
  'door-hinge': {
    kind: 'hinge',
    host: 'leaf',
    title: 'Петля двери: врезка в торце полотна',
    src: 'HINGE_MILL (door-drawings.js): типовые размеры; паспорт петли конкретной модели — уточнить',
    tol: HW_TBD,
    todo: ['размеры — типовые; сверить с паспортом выбранной петли'],
    /** @param {{steps?:{L:number,W:number,D:number,nm:string}[], holes?:{d:number,D:number,dz:number}[]}} d record of HINGE_MILL */
    feats: d => {
      const out = [];
      for (const st of (d && d.steps) || [])
        out.push(bRect({ u: st.W / 2, v: 0, w: st.W, h: st.L, dep: st.D, label: st.nm, k: 'step' }));
      for (const h of (d && d.holes) || []) out.push(hole({ u: 0, v: 0, d: h.d, dep: h.D, k: 'pin' }));
      return out;
    }
  },
  'door-handle': {
    kind: 'handle',
    host: 'leaf',
    title: 'Ручка двери: отверстия в полотне насквозь',
    src: 'HANDLE_MILL и LOCK_MILL (door-drawings.js): типовые размеры; паспорт ручки и замка — уточнить',
    tol: HW_TBD,
    todo: ['размеры — типовые; сверить с паспортом выбранной ручки'],
    /** @param {{handle?:{spindle?:number, bolts?:number[][], bd?:number}, lock?:{cyl?:number, turn?:number}}} d records of HANDLE_MILL and LOCK_MILL; u — along the leaf width from the axis of the handle, v — along the height */
    feats: d => {
      const h = (d && d.handle) || {},
        L = (d && d.lock) || {},
        out = [];
      if (h.spindle) out.push(hole({ u: 0, v: 0, d: h.spindle, dep: 0, thr: true, k: 'spindle' }));
      for (const [a, b] of h.bolts || []) out.push(hole({ u: a, v: b, d: h.bd, dep: 0, thr: true, k: 'bolt' }));
      if (L.cyl)
        out.push(bRect({ u: 0, v: -L.cyl, w: 17, h: 33, dep: 0, thr: true, label: 'профиль цилиндра', k: 'cyl' }));
      if (L.turn) out.push(hole({ u: 0, v: -L.turn, d: 20, dep: 0, thr: true, k: 'turn' }));
      return out;
    }
  },
  'glass-hole': {
    kind: 'glass',
    host: 'glass',
    title: 'Отверстие в стекле (коннектор, ручка, штанга, ролик)',
    src: 'glass-hw.js: правила обработки (Viracon, EN 12150, Press Glass); положение — расчёт панели',
    tol: HW_TBD,
    todo: ['допуск положения и диаметра отверстия — по заказу на завод'],
    /** @param {{d:number}} d a hole of a glass panel */
    feats: d => (d ? [hole({ u: 0, v: 0, d: d.d, dep: 0, thr: true, k: 'glass' })] : [])
  },
  'glass-notch': {
    kind: 'glass',
    host: 'glass',
    title: 'Вырез в стекле (петля, ось, ручка)',
    src: 'glass-hw.js: правила обработки; размеры выреза — расчёт панели',
    tol: HW_TBD,
    todo: ['радиус внутренних углов — не меньше толщины стекла и не меньше 12,7 мм (правило обработки)'],
    /** @param {{w:number, d:number}} d a notch of a glass panel: w along the edge, d into the glass */
    feats: d => (d ? [bRect({ u: d.d / 2, v: 0, w: d.d, h: d.w, dep: 0, thr: true, k: 'glass' })] : [])
  }
};

/**
 * The blank with its features: { id, kind, host, title, src, tol, todo, feats }.
 * @param {string} id key of HW_BLANKS
 * @param {any} [data] numbers of the generator (a record of LOCK_MILL, a glass hole, meta.drill of a model, { mo })
 * @returns {{id:string, kind:string, host:string, title:string, src:string, tol:string, todo:string[], feats:any[]}|null}
 */
export function hwBlank(id, data) {
  const b = HW_BLANKS[id];
  if (!b) return null;
  const { feats, ...rest } = b;
  return { id, ...rest, feats: feats(data) };
}

/**
 * Puts the features of a blank on a view of the part. o: { x, y } — the place of the anchor (mm of the view, y up),
 * ux — +1 or −1: the direction of u along x; swap — u along y and v along x (a blank on a horizontal edge); no — the
 * number of the row of the hardware table; elev — the view is the elevation of a part with a milled edge (rects of the
 * depth of the milling).
 * @param {{id:string, feats:any[]}} b a blank from hwBlank
 * @param {{x:number, y:number, ux?:number, swap?:boolean, elev?:boolean, no?:number}} o
 * @returns {any[]} features in the coordinates of the view; every one keeps `id` and `no`
 */
export function hwPlace(b, o) {
  const ux = o.ux || 1;
  return b.feats.map(f => {
    const g = { ...f, id: b.id, no: o.no };
    if (o.elev) {
      // elevation of a part whose edge is milled: the milling is seen as its depth into the part
      const dep = f.dep;
      g.t = 'rect';
      g.w = dep;
      g.h = f.t === 'rect' ? f.h : f.d;
      g.x = o.x + ux * (dep / 2);
      g.y = o.y + f.v;
    } else if (o.swap) {
      g.x = o.x + f.v;
      g.y = o.y + ux * f.u;
      if (f.t === 'rect') [g.w, g.h] = [f.h, f.w];
    } else {
      g.x = o.x + ux * f.u;
      g.y = o.y + f.v;
    }
    delete g.u;
    delete g.v;
    return g;
  });
}
