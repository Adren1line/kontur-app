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
    src: 'LOCK_MILL (door-drawings.js): планка замка под цилиндр 85 — чертёж владельца, остальные — типовые; паспорт — уточнить',
    tol: HW_TBD,
    todo: ['карман в коробке под язычок: размеры типовые (на чертеже не проставлены)'],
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
    src: 'HINGE_MILL (hinge-mill.js): карточная — Punto 100×70 (чертёж владельца), скрытая — Morelli HH-1/HH-2 (схема врезки производителя); остальные типы — типовые, паспорт — уточнить',
    tol: HW_TBD,
    todo: [
      'карточная: ширина карты 30 и глубина 2,5 на чертеже не проставлены; скрытая (Morelli HH, схема врезки производителя): ширина гнезда корпуса на схеме не проставлена (принята 24), от какой пласти отсчитаны 4 мм — сверить'
    ],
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
      // the euro profile (the drawing of the cylinder, VoRteK): circle Ø17, slot 10 wide down to 33 overall, end R5
      if (L.cyl) out.push({ t: 'prof', u: 0, v: -L.cyl, d: 17, len: 33, w: 10, r: 5, dep: 0, thr: true, k: 'cyl' });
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

/* ---------- nodes: the views of a hardware node as on the drawings of the makers ---------- */
/*
 * Rules of the presentation (knowledge base «Чертежи генераторов — библиотека заготовок фурнитуры», «Подача узлов»):
 * the part is shown by its edge (a thick line) or by the plan of the edge; the milling is a dashed blue contour without
 * hatching; the product is a thin grey line over it; holes — circles with centre marks, the screws of the product are
 * the same; axes — dash-dot; sizes — chains from the edge and from the axis (backset, axis spacing, depth), the
 * diameters beside the holes. A node is a list of primitives in mm, y up:
 *   rect {x,y,w,h,st,r}, circ {x,y,d,st}, line {x1,y1,x2,y2,st}, prof {x,y,st}, txt {x,y,s,sz,anc},
 *   dim {x1,y1,x2,y2,off,val,txt} (a horizontal one goes left to right, off > 0 — below; a vertical one goes up,
 *   off > 0 — to the right).
 * Styles: part, prod, cut, hole, axis, thin.
 */
/** Node primitive: a rectangle (a pocket, a plate). */
const nr = (x, y, w, h, st, r) => ({ k: 'rect', x, y, w, h, st, r });
/** Node primitive: a circle (a hole) of diameter d at (x, y). */
const nc = (x, y, d, st = 'hole') => ({ k: 'circ', x, y, d, st });
/** Node primitive: a line. */
const nl = (x1, y1, x2, y2, st = 'thin') => ({ k: 'line', x1, y1, x2, y2, st });
/** Node primitive: a dimension (see the header of the node primitives). */
const nd = (x1, y1, x2, y2, off, val, txt) => ({ k: 'dim', x1, y1, x2, y2, off, val, txt });
/** Node primitive: a text. */
const nt = (x, y, s, anc = 'start', sz = 2) => ({ k: 'txt', x, y, s, sz, anc });

/** Door hinge: the pocket of the frame and of the leaf (two views with chains of sizes), by the drawings of Punto and Morelli. */
function nodeHinge(d, ctx) {
  const g = d && d.dwg;
  if (!g) return null;
  const out = [];
  if (g.cols) {
    // Punto 100×70: the mortise of a card; the holes alternate 15 / 9 mm from the outer edge, step 27, 9.5 from the ends
    const st = d.steps[0],
      L = st.L,
      W = st.W;
    for (const side of ['frame', 'leaf']) {
      const prim = [nr(0, 0, W, L, 'cut'), nl(W, -4, W, L + 4, 'part')];
      const ys = [];
      for (let i = 0; i < 4; i++) {
        const y = L - g.end - i * g.step;
        const x = g.cols[(i + (side === 'frame' ? 1 : 0)) % 2];
        ys.push(y);
        prim.push(nl(x, -2, x, L + 2, 'axis'), nc(x, y, g.hd), nl(0, y, x, y, 'thin'));
      }
      const yy = [0, ...[...ys].reverse(), L];
      for (let i = 1; i < yy.length; i++) prim.push(nd(0, yy[i - 1], 0, yy[i], -5, yy[i] - yy[i - 1]));
      prim.push(nd(0, 0, g.cols[1], 0, 5, g.cols[1]), nd(0, 0, g.cols[0], 0, 9.5, g.cols[0]));
      prim.push(nd(W, 0, W, L, 5, L), nd(0, L, W, L, -4, W));
      out.push({
        title: `${side === 'frame' ? 'Коробка' : 'Полотно'}: врезка карточной петли ${tzN(L)}×${tzN(W)}×${tzN(st.D)}`,
        prim,
        notes: [`Ø${tzN(g.hd)} ×4, шаг ${tzN(g.step)}; выборка ${tzN(W)}×${tzN(L)}×${tzN(st.D)} (ш×д×г)`]
      });
    }
    return out;
  }
  if (g.pitch) {
    // Morelli HH, the scheme of the mortise of the maker («Коробка» / «Дверь»): the plate pocket L × W (rounded R W/2) and in it
    // the body pocket `body` long, the screws at `pitch`; the section along the pocket — the plate step (5 in the frame, 7 in the
    // leaf) and the body down to D; the pocket `face` mm from the face. Which half goes where: the deeper one (the plate 110 with
    // the holes A, the body 26) — into the frame, the one with the oval holes B and F (105, 25.5) — into the leaf.
    for (const side of ['frame', 'leaf']) {
      const L = g.L,
        W = g.W,
        cx = W / 2,
        sx = W + 14,
        bl = g.body,
        pd = g.plate[side],
        y0 = (L - bl) / 2;
      const prim = [
        nr(0, 0, W, L, 'cut', W / 2),
        nr(0, y0, W, bl, 'cut', W / 2),
        nl(cx, -4, cx, L + 4, 'axis'),
        nc(cx, L / 2 + g.pitch / 2, g.hd),
        nc(cx, L / 2 - g.pitch / 2, g.hd),
        nd(0, 0, 0, L, -13, L),
        nd(0, L / 2 - g.pitch / 2, 0, L / 2 + g.pitch / 2, -8.5, g.pitch),
        nd(0, y0, 0, y0 + bl, -4, bl),
        nd(0, L, cx, L, -4, cx),
        nd(cx, L, W, L, -4, cx),
        nd(0, 0, W, 0, 5, W),
        // the section along the pocket: the face of the part, the plate step and the body
        nl(sx, -4, sx, L + 4, 'part'),
        nr(sx, 0, pd, L, 'cut'),
        nr(sx, y0, g.D, bl, 'cut'),
        nd(sx, 0, sx + pd, 0, 4, pd),
        nd(sx, 0, sx + g.D, 0, 9, g.D)
      ];
      const card = g.card[side],
        dep = g.depth[side];
      out.push({
        title:
          side === 'frame'
            ? `Дверная коробка: ниша скрытой петли Morelli HH — половина с картой ${tzN(card)} и корпусом ${tzN(dep)} (глубокая)`
            : `Дверное полотно: ниша скрытой петли Morelli HH — половина с картой ${tzN(card)} и корпусом ${tzN(dep)}`,
        prim,
        notes: [
          `Ø${tzN(g.hd)} под шурупы, шаг ${g.pitch}; карта ${tzN(W)}×${tzN(L)}×${tzN(pd)}, корпус ${tzN(W)}×${tzN(bl)}×${tzN(g.D)}`,
          `${side === 'frame' ? 'в коробку' : 'в полотно'}; ниша в ${tzN(g.face)} мм от пласти, зазор ${tzN(d.clear)} (${tzN(g.gap[0])}…${tzN(g.gap[1])})`
        ]
      });
    }
    return out;
  }
  return null;
}

/** Door lock: the edge of the leaf (plate, pocket, screws) and the face (pocket, backset, holes, cylinder), by the drawings of the owner. */
function nodeLock(d, ctx) {
  const g = d && d.dwg;
  if (!g) return null;
  const E = (ctx && ctx.bs) || d.bs,
    h = d.body[1],
    dep = d.body[2],
    pl = d.face[1],
    pw = d.face[0];
  // 1. the edge: the faceplate flush with the edge, the pocket of the body behind it, the screws of the plate
  const e = [
    nr(-pw / 2, -pl / 2, pw, pl, 'prod'),
    nr(-d.body[0] / 2, -h / 2, d.body[0], h, 'cut'),
    nl(0, -pl / 2 - 4, 0, pl / 2 + 4, 'axis')
  ];
  for (const s of [-1, 1]) e.push(nc(0, (s * g.screws) / 2, g.sd || 0));
  e.push(
    nd(-pw / 2, -pl / 2, pw / 2, -pl / 2, 4, pw),
    nd(-d.body[0] / 2, h / 2, d.body[0] / 2, h / 2, -3, d.body[0]),
    nd(pw / 2, -pl / 2, pw / 2, pl / 2, 5, pl),
    nd(-pw / 2, -g.screws / 2, -pw / 2, g.screws / 2, -5, g.screws),
    nd(pw / 2, -h / 2, pw / 2, h / 2, 12, h)
  );
  // 2. the face of the leaf: x from the edge, y from the axis of the plate
  const f = [
    nl(0, -pl / 2 - 3, 0, pl / 2 + 3, 'part'),
    nr(0, -pl / 2, d.face[2], pl, 'cut'),
    nr(0, -h / 2, dep, h, 'cut'),
    nl(E, -h / 2 - 4, E, h / 2 + 4, 'axis'),
    nl(-3, 0, dep + 4, 0, 'axis')
  ];
  const notes = [];
  let inset = null;
  if (g.kind === 'magnetic') {
    f.push(nr(0, -h / 2, E + 25.5, h, 'prod'));
    for (const y of g.holes) f.push(nc(E, y, g.hd), nt(E + g.hd / 2 + 2, y - 0.7, 'Ø' + g.hd));
    f.push(
      nd(0, -h / 2, E, -h / 2, 5, E),
      nd(E, -h / 2, dep, -h / 2, 5, g.past),
      nd(dep, 0, dep, g.holes[0], 5, g.holes[0]),
      nd(dep, g.holes[1], dep, 0, 5, -g.holes[1]),
      nd(dep, -h / 2, dep, h / 2, 12, h)
    );
    notes.push(`E = ${tzN(E)} (35 / 50 / 60 по замку); Ø${g.hd} под ручку и фиксатор`);
  } else {
    const yc = g.cylY || -(d.cyl - d.sp);
    f.push(nr(E - g.sq / 2, d.sp - g.sq / 2, g.sq, g.sq, 'prod'));
    if (ctx && ctx.spindle)
      f.push(nc(E, d.sp, ctx.spindle), nt(E + ctx.spindle / 2 + 2, d.sp - 0.7, 'Ø' + tzN(ctx.spindle)));
    f.push({ k: 'prof', x: E, y: yc, st: 'hole', prof: g.prof });
    f.push(
      nd(0, -h / 2, E, -h / 2, 5, E),
      nd(E, yc, E, d.sp, -4, d.cyl),
      nd(dep, 0, dep, d.sp, 5, d.sp),
      nd(dep, -h / 2, dep, h / 2, 9, h),
      nd(0, -h / 2, dep, -h / 2, 10, dep)
    );
    notes.push(`□${g.sq} под ручку; цилиндр Ø${g.prof[0]}, профиль ${g.prof[1]}`);
    const [pD, pL, pW, pR] = g.prof;
    inset = {
      title: 'Профиль цилиндра 1:2',
      inv: 2,
      prim: [
        { k: 'prof', x: 0, y: 0, st: 'hole', prof: g.prof },
        nd(-pD / 2, -(pL - pD / 2), -pD / 2, pD / 2, -5, pL),
        nd(-pW / 2, -(pL - pD / 2), pW / 2, -(pL - pD / 2), 4, pW),
        nt(pD / 2 + 2, 1, 'Ø' + pD, 'start', 2),
        nt(pW / 2 + 2, -(pL - pD / 2) + 2, 'R' + pR, 'start', 2)
      ]
    };
  }
  return [
    {
      title: 'Замок: торец полотна (планка, выборка, шурупы)',
      prim: e,
      notes: [
        `планка ${d.face.map(tzN).join('×')} заподлицо; выборка ${d.body.map(tzN).join('×')}`,
        `шурупы планки ${g.sd ? 'Ø' + tzN(g.sd) : 'Ø: ' + HW_TBD}, межосевое ${g.screws}`
      ]
    },
    { title: `Замок: пласть полотна (бэксет ${tzN(E)}, межосевое${d.cyl ? ' ' + d.cyl : ''})`, prim: f, notes, inset }
  ];
}

/** Strike plate in the frame (lock with a cylinder, the drawing of the owner): the plate, the screws, the pocket. */
function nodeStrike(d) {
  const g = d && d.dwg;
  if (!g || !g.strikeScrews) return null;
  const [pw, pl] = d.strike,
    [pk, ph] = d.pocket;
  const prim = [
    nr(-pw / 2, -pl / 2, pw, pl, 'prod', pw / 2),
    nr(-pk / 2, -ph / 2, pk, ph, 'cut'),
    nl(0, -pl / 2 - 3, 0, pl / 2 + 3, 'axis'),
    nc(0, g.strikeScrews[0] / 2, g.strikeScrews[1]),
    nc(0, -g.strikeScrews[0] / 2, g.strikeScrews[1]),
    nd(-pw / 2, pl / 2, pw / 2, pl / 2, -4, pw),
    nd(pw / 2, -pl / 2, pw / 2, pl / 2, 5, pl),
    nd(-pw / 2, -g.strikeScrews[0] / 2, -pw / 2, g.strikeScrews[0] / 2, -5, g.strikeScrews[0]),
    nd(pw / 2, -ph / 2, pw / 2, ph / 2, 12, ph)
  ];
  return [
    {
      title: 'Ответная планка: врезка в стойке коробки',
      prim,
      notes: [
        `планка ${d.strike.map(tzN).join('×')} заподлицо, Ø${tzN(g.strikeScrews[1])} под шурупы`,
        `карман ${d.pocket.map(tzN).join('×')} — типовой`
      ]
    }
  ];
}
/** A size as written on the sheet: one decimal, a decimal comma. */
const tzN = v => String(Math.round(v * 10) / 10).replace('.', ',');
const HW_NODES = { 'door-hinge': nodeHinge, 'door-lock': nodeLock, 'door-strike': nodeStrike };

/**
 * The views of a node as on the maker's drawings (primitives in mm, see the rules above), or null where the generator's
 * record has no drawing of the maker (the sheet then draws the plain blank of `hwBlank`).
 * @param {string} id key of HW_BLANKS
 * @param {any} data the record of the generator (LOCK_MILL / HINGE_MILL)
 * @param {{bs?:number, spindle?:number}} [ctx] backset of the handle axis, diameter of the spindle hole
 * @returns {{title:string, prim:any[], notes:string[], inset?:{title:string, prim:any[]}|null}[]|null}
 */
export function hwNodes(id, data, ctx) {
  const f = HW_NODES[id];
  return f ? f(data, ctx) : null;
}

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
