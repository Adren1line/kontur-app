import { asmEntries, asmPlan } from './asm-model.js';
import { asmHandleBoxes, asmHwRows } from './asm-sheets.js';
import { hwKind } from './hw-icons.js';

/**
 * blocks/furniture/asm-kit
 *
 * Assembly sheets of the kitchen and of the islands: first typical modules are assembled step by step (a base module with doors,
 * a module with drawers, a wall module — the chosen one first), then the kitchen is put together from the modules: legs and levelling,
 * wall cabinets on the rail, the worktop, the built-in equipment, the plinth and the end panels, handles. The pictures are drawn
 * from the same boxes as the modules; the hardware of the kitchen steps is the totals of the hardware list.
 */




/** Typical modules to assemble step by step: the selected one, then a base module with a door, with a drawer, a wall module (at most 3). */
function asmTypical(M, sel) {
  const U = M.units.filter(u => u.it && u.parts.some(p => p.box));
  const out = [];
  const add = u => {
    if (u && !out.includes(u) && out.length < 3) out.push(u);
  };
  add(U.find(u => u.mod === sel));
  add(U.find(u => u.it.row === 'low' && !u.it.tall && u.parts.some(p => /Фасад распашной/.test(p.name))));
  add(U.find(u => u.it.row === 'low' && !u.it.tall && u.parts.some(p => /Фасад ящика/.test(p.name))));
  add(U.find(u => u.it.row === 'up' && u.parts.some(p => p.box)));
  add(U.find(u => u.it.row === 'low' && !u.it.tall));
  return out;
}
/**
 * Frame of the kitchen scene: the plan of the kitchen is turned so that the first run goes along x and the corner (or the wall of the
 * first run) is at the back of the picture. Returns { runs, box(r, local box) → scene box, vec(r, local vector) → scene vector, up(r) }:
 * a module is drawn in its real place along its own run.
 */
function asmKitFrame(M) {
  const runs = [];
  for (const U of M.units) if (U.it && !runs.includes(U.it.r)) runs.push(U.it.r);
  const r0 = runs[0] || { u: { x: 1, y: 0 } };
  const th = Math.atan2(r0.u.y, r0.u.x),
    co = Math.cos(th),
    si = Math.sin(th);
  const turn = (k, x, y) => {
    for (let i = 0; i < k; i++) [x, y] = [-y, x];
    return [x, y];
  };
  const dir = (k, x, y) => turn(k, x * co + y * si, -x * si + y * co);
  // the quarter turn that puts the faces of the runs towards the viewer (+x, +y)
  let best = 0,
    bs = -1e9;
  for (let k = 0; k < 4; k++) {
    let sc = 0;
    runs.forEach((r, i) => {
      const [nx, ny] = dir(k, r.n.x, r.n.y);
      sc += (nx + ny) * (r.L || 1000) + (i === 0 ? (nx + ny) * 1e-3 : 0);
    });
    if (sc > bs + 1e-6) {
      bs = sc;
      best = k;
    }
  }
  const pt = (r, x, y) => {
    const wx = r.a.x + r.u.x * x + r.n.x * y,
      wy = r.a.y + r.u.y * x + r.n.y * y;
    return dir(best, wx - r0.a.x, wy - r0.a.y);
  };
  return {
    runs,
    k: best,
    box(r, b) {
      const p = pt(r, b[0], b[1]),
        q = pt(r, b[3], b[4]);
      return [Math.min(p[0], q[0]), Math.min(p[1], q[1]), b[2], Math.max(p[0], q[0]), Math.max(p[1], q[1]), b[5]];
    },
    vec(r, v) {
      const a = dir(best, r.u.x * v[0] + r.n.x * v[1], r.u.y * v[0] + r.n.y * v[1]);
      return [a[0], a[1], v[2]];
    },
    face(r) {
      const [nx, ny] = dir(best, r.n.x, r.n.y);
      return nx + ny;
    }
  };
}
/**
 * Scene of the whole kitchen in its real layout: the modules along all walls (an L- or U-shaped kitchen stands in the corner, an island
 * apart). Returns { F, mods: [{ U, r, body, lb, fronts: [{ p, b, lb }], row, tall }], b } — body and b are scene boxes, lb — boxes
 * in the coordinates of the run (x along the run, y from the wall).
 */
function asmKitScene(M) {
  const c = M.e.cfg;
  const F = asmKitFrame(M);
  const mods = [];
  for (const U of M.units) {
    if (!U.it) continue;
    const r = U.it.r;
    const low = U.it.row === 'low';
    const dz = low ? c.legs : c.wallZ;
    const lb = [U.it.s0, 0, dz, U.it.s0 + U.c.w, U.c.d, dz + U.c.h];
    const fronts = U.parts
      .filter(p => p.box && p.grp === 'Фасады')
      .map(p => {
        const l = [p.box[0] + U.it.s0, p.box[1], p.box[2] + dz, p.box[3] + U.it.s0, p.box[4], p.box[5] + dz];
        return { p, lb: l, b: F.box(r, l) };
      });
    mods.push({ U, r, body: F.box(r, lb), lb, fronts, row: U.it.row, tall: !!U.it.tall });
  }
  const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
  for (const m of mods)
    for (let i = 0; i < 3; i++) {
      b[i] = Math.min(b[i], m.body[i]);
      b[i + 3] = Math.max(b[i + 3], m.body[i + 3]);
    }
  b[2] = 0;
  return { F, mods, b };
}
/** Hardware rows (totals of the list) of the given kinds as step rows. */
function asmKitRows(M, re) {
  return asmHwRows(M)
    .filter(r => re.test(r.k))
    .map(r => ({ k: r.k, n: r.n, q: r.q, u: r.u }));
}
/** Steps of putting the kitchen together from the modules: [{ id, title, text, detail, hw, parts, items, box }]. */
function asmKitSteps(M) {
  const S = asmKitScene(M);
  const F = S.F;
  const c = M.e.cfg;
  if (!S.mods.length) return [];
  const b = S.b;
  const isl = !!(M.own && M.own.type === 'kisland');
  const top = Math.max(b[5], c.wallZ + c.wallH) + 300;
  // walls: a slab behind every run (a corner run starts at the face of the previous wall), the floor under everything
  const walls = [];
  // the wall of a run that faces away from the viewer would stand in front of the picture: it is not drawn
  if (!isl)
    S.F.runs.forEach((r, i) => {
      if (F.face(r) <= 0) return;
      const nextCorner = S.F.runs[i + 1] && S.F.runs[i + 1].corner;
      walls.push({ b: F.box(r, [r.corner ? -90 : -100, -90, -1, r.L + (nextCorner ? 5 : 100), -5, top]), st: 'wall' });
    });
  const fb = [b[0] - 100, b[1] - 100, b[3] + 100, b[4] + 400];
  for (const w of walls) {
    fb[0] = Math.min(fb[0], w.b[0]);
    fb[1] = Math.min(fb[1], w.b[1]);
    fb[2] = Math.max(fb[2], w.b[3]);
    fb[3] = Math.max(fb[3], w.b[4]);
  }
  const wall = [...walls, { b: [fb[0], fb[1], -40, fb[2], fb[3], -1], st: 'wall' }];
  const g = 260;
  // a new module is moved out of its place towards the viewer; a run that faces away is lifted instead
  const out = (m, d) => (F.face(m.r) > 0 ? F.vec(m.r, [0, d, 0]) : [0, 0, d * 1.6]);
  const body = (m, st, off) => ({ b: m.body, st, off });
  const lows = S.mods.filter(m => m.row === 'low');
  const ups = S.mods.filter(m => m.row === 'up');
  const baseLow = lows.filter(m => !m.tall);
  const steps = [];
  const mk = (id, title, text, detail, hw, items, parts = [], note = '') =>
    steps.push({ id, title, text, detail, hw, items, parts, note, box: b, olds: [], news: [] });
  const legs = lows.flatMap(m =>
    [m.lb[0] + 40, m.lb[3] - 40].flatMap(x =>
      [60, m.lb[4] - 100].map(y => ({ b: F.box(m.r, [x - 20, y - 20, 0, x + 20, y + 20, c.legs]), st: 'metal' }))
    )
  );
  if (lows.length)
    mk(
      'kbase',
      'Нижние модули на опорах',
      [
        'Вкрутите опоры, расставьте модули вдоль стен и выставьте по уровню от самого высокого угла пола.',
        'Соседние модули стяните через боковины, в углу — по общей линии, проверьте общую горизонталь.'
      ],
      'legs',
      asmKitRows(M, /^(leg|clip)$/),
      [...wall, ...legs, ...lows.map(m => body(m, 'new', out(m, g)))]
    );
  if (ups.length)
    mk(
      'kwall',
      'Навесные модули на шину',
      [
        'Закрепите монтажные шины по разметке от пола, навесьте модули на крюки и выставьте регулировочными винтами навесов.'
      ],
      'wall',
      asmKitRows(M, /^(hanger|wallfix|angle)$/),
      [...wall, ...lows.map(m => body(m, 'old')), ...ups.map(m => body(m, 'new', out(m, g)))]
    );
  if (baseLow.length) {
    const tops = [];
    for (const r of new Set(baseLow.map(m => m.r))) {
      const ms = baseLow.filter(m => m.r === r);
      const x0 = Math.min(...ms.map(m => m.lb[0])),
        x1 = Math.max(...ms.map(m => m.lb[3]));
      const z0 = c.legs + c.baseH;
      tops.push({ b: F.box(r, [x0, 0, z0, x1, r.depth || c.depth, z0 + c.top]), st: 'new', off: [0, 0, 380] });
    }
    mk(
      'ktop',
      'Столешница',
      [
        'Уложите столешницу на модули со свесом 20–30 мм, закрепите саморезами снизу через царги.',
        `Столешница ${c.top} мм, глубина ${c.depth} мм; стыки и торцы обработайте герметиком.`
      ],
      'worktop',
      [],
      [...wall, ...lows.map(m => body(m, 'old')), ...ups.map(m => body(m, 'old')), ...tops]
    );
  }
  const eq = asmKitRows(M, /^(tray|clamp|sink|hood)$/);
  if (eq.length) {
    const hl = S.mods.filter(m => /b_sink|b_hob|b_oven|w_hood|b_dw/.test(m.U.it.m.kind));
    mk(
      'kequip',
      'Мойка, варочная панель, вытяжка',
      [
        'Вставьте поддон, установите мойку и варочную панель в вырезы столешницы, закрепите вытяжку.',
        'Подключение — по проектам водоснабжения и электрики.'
      ],
      'equip',
      eq,
      [...wall, ...S.mods.filter(m => !hl.includes(m)).map(m => body(m, 'old')), ...hl.map(m => body(m, 'new'))]
    );
  }
  const ends = M.units.filter(u => !u.it && u.parts.some(p => p.grp === 'Фасады'));
  const plinth = baseLow.map(m => ({
    b: F.box(m.r, [m.lb[0], m.lb[4] - 60, 0, m.lb[3], m.lb[4] - 44, c.legs]),
    st: 'new',
    off: out(m, 200)
  }));
  if (plinth.length)
    mk(
      'kplinth',
      'Цоколь и торцевые панели',
      ['Закрепите цокольные планки на клипсах опор, установите декоративные боковины.'],
      'plinth',
      asmKitRows(M, /^clip$/),
      [...wall, ...S.mods.map(m => body(m, 'old')), ...plinth],
      ends
        .flatMap(u => u.parts.filter(p => p.pos).map(p => ({ pos: p.pos, qty: p.qty, p })))
        .filter((q, i, a) => a.findIndex(z => z.pos === q.pos) === i)
    );
  const hd = asmKitRows(M, /^(handle|knob|edge|gola|screw)$/);
  if (hd.length || S.mods.some(m => m.fronts.length)) {
    const its = [...wall, ...S.mods.map(m => body(m, 'old'))];
    for (const m of S.mods)
      for (const f of m.fronts) {
        its.push({ b: f.b, st: 'new' });
        if (/Фасад распашной|Фасад ящика/.test(f.p.name))
          for (const h of asmHandleBoxes({ b: f.lb, p: f.p }, M))
            its.push({ b: F.box(m.r, h.b), st: h.st, off: F.vec(m.r, h.off || [0, 0, 0]) });
      }
    mk(
      'kfinish',
      'Ручки и регулировка фасадов',
      ['Прикрутите ручки, выставьте зазоры между фасадами 2–3 мм регулировочными винтами петель и направляющих.'],
      'adjust',
      hd,
      its
    );
  }
  return steps;
}
/**
 * Sheets of the assembly of a kitchen or an island: typical modules step by step, then the kitchen steps.
 * stepFn(M, A, i) draws one step (asm-sheets); returns [{ n, f }].
 */
export function asmKitSheets(M, sel, stepFn) {
  const out = [];
  let no = 0;
  const groups = [];
  for (const U of asmTypical(M, sel)) {
    const E = asmEntries([U], null);
    const rows = (M.unitHw ? M.unitHw(U) : []).filter(r => hwKind(r[0]).g !== 'equip');
    // handles, adjustment and fastening are the steps of the whole kitchen; the caps only after the first module
    const steps = asmPlan(E, rows, M.join).filter(
      st => !/^(handles|adjust|wall)$/.test(st.id) && (st.id !== 'caps' || !groups.length)
    );
    const label = `Модуль ${U.name.split(' · ')[0]}: ${(U.name.split(' · ')[1] || '').replace(/\s*\(свои детали\)/, '')}`;
    groups.push({ E, steps, label, U });
  }
  for (const gr of groups)
    gr.steps.forEach((st, i) => {
      st.no = ++no;
      st.sub = gr.label + ' — типовой модуль, остальные собираются так же';
      out.push({
        n: `Сборка ${st.no}: ${gr.label.split(':')[0].replace('Модуль ', '')} · ${st.title}`,
        f: () => stepFn(M, gr, i)
      });
    });
  const K = asmKitSteps(M);
  const A = { E: [], steps: K };
  K.forEach((st, i) => {
    st.no = ++no;
    st.sub = 'Кухня целиком';
    out.push({ n: `Сборка ${st.no}: ${st.title}`, f: () => stepFn(M, A, i) });
  });
  M._asm = { groups, kit: K };
  return out;
}

