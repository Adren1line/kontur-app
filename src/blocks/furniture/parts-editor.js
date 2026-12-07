/**
 * blocks/furniture/parts-editor
 *
 * Own parts of furniture: a module of a kitchen or island, or a section of a wardrobe, can be built (or rebuilt)
 * from separate parts — sides, bottom, top, shelves, partitions, rails, back, fronts, plinth, end panels, any panel,
 * an appliance envelope. Every part is a box in the local frame of its module:
 *   x — from the left edge of the module, y — from the wall (the back) into the room, z — from the floor;
 *   w, d, h — sizes along x, y, z. The thickness of a panel is its smallest size.
 * The same list is the 3D model, the elevation and the parts list / cutting of the drawings.
 */
import { pushUndo } from '../../core/history.js';
import { esc } from '../uikit/index.js';

/** Kinds of parts: name, material, and where a new one goes in the module U = {w, d, z0, z1, t, legs, front}. */
const PART_K = {
  side: { n: 'Боковина', mat: 'ldsp' },
  bottom: { n: 'Дно', mat: 'ldsp' },
  top: { n: 'Крыша', mat: 'ldsp' },
  shelf: { n: 'Полка', mat: 'ldsp' },
  part: { n: 'Перегородка', mat: 'ldsp' },
  rail: { n: 'Царга / планка', mat: 'ldsp' },
  back: { n: 'Задняя стенка', mat: 'hdf' },
  front: { n: 'Фасад', mat: 'front' },
  door: { n: 'Дверь распашная', mat: 'front' },
  dfront: { n: 'Фасад ящика', mat: 'front' },
  drawer: { n: 'Ящик (короб)', mat: 'ldsp' },
  mirror: { n: 'Зеркало', mat: 'mirror' },
  plinth: { n: 'Цоколь', mat: 'ldsp' },
  end: { n: 'Боковина декоративная', mat: 'front' },
  panel: { n: 'Своя деталь', mat: 'ldsp' },
  tech: { n: 'Техника (габарит)', mat: 'tech' }
};
/** Materials: the first three go to the cutting maps (furniture-drawings FD_SHEET), the rest do not. */
const PART_MAT = {
  ldsp: 'ЛДСП',
  front: 'Фасадная (МДФ / ЛДСП 18)',
  hdf: 'ХДФ 3 мм',
  mdf: 'МДФ',
  ply: 'Фанера',
  glass: 'Стекло',
  mirror: 'Зеркало 4 мм',
  metal: 'Металл',
  tech: 'Техника — не в раскрой'
};
const CUT_MAT = { ldsp: 1, front: 1, hdf: 1, mdf: 1, ply: 1 };
let PID = 1;
const nid = parts => Math.max(PID++, ...parts.map(p => +p.id || 0)) + 1;
const r1 = v => Math.round(v * 10) / 10;

/** Opening of a door part: hinges left / right, a flap up / down, or fixed (a blind panel). */
export const PART_OPEN = {
  L: 'петли слева',
  R: 'петли справа',
  T: 'откидная вверх',
  B: 'откидная вниз',
  fix: 'глухая'
};
function partOpenSel(p, i) {
  if (p.k !== 'door') return '';
  return `<select data-pe="${i}:hinge">${Object.entries(PART_OPEN)
    .map(([k, v]) => `<option value="${k}" ${k === (p.hinge || 'L') ? 'selected' : ''}>${esc(v)}</option>`)
    .join('')}</select>`;
}
/** Box [x0,y0,z0,x1,y1,z1] of a part. */
const partBox = p => [p.x, p.y, p.z, p.x + p.w, p.y + p.d, p.z + p.h];
/** Thickness: the smallest size. */
const partT = p => Math.min(p.w, p.d, p.h);

/** A new part of kind k placed sensibly in the module U; `side` — 'L' / 'R' for verticals. */
function partPreset(k, U, parts = []) {
  const t = U.t || 16,
    W = U.w,
    D = U.d,
    z0 = U.z0,
    z1 = U.z1;
  const P_ = (x, y, z, w, d, h, extra = {}) => ({
    id: nid(parts),
    k,
    n: PART_K[k].n,
    mat: PART_K[k].mat,
    x: r1(x),
    y: r1(y),
    z: r1(z),
    w: r1(w),
    d: r1(d),
    h: r1(h),
    ...extra
  });
  const hasL = parts.some(p => p.k === 'side' && p.x < W / 2);
  switch (k) {
    case 'side':
      return hasL
        ? P_(W - t, 0, z0, t, D, z1 - z0, { n: 'Боковина правая' })
        : P_(0, 0, z0, t, D, z1 - z0, { n: 'Боковина левая' });
    case 'bottom':
      return P_(t, 0, z0, W - 2 * t, D, t);
    case 'top':
      return P_(t, 0, z1 - t, W - 2 * t, D, t);
    case 'shelf': {
      const n = parts.filter(p => p.k === 'shelf').length + 1;
      const zz = z0 + ((z1 - z0) * n) / (n + 1);
      return P_(t, 0, zz - t / 2, W - 2 * t, D - 20, t);
    }
    case 'part':
      return P_(W / 2 - t / 2, 0, z0 + t, t, D - 20, z1 - z0 - 2 * t);
    case 'rail':
      return P_(t, D - 100, z1 - t, W - 2 * t, 100, t, { n: 'Царга передняя' });
    case 'back':
      return P_(2, -3, z0 + 2, W - 4, 3, z1 - z0 - 4);
    case 'front':
      return P_(1.5, D, z0 + 1.5, W - 3, 18, z1 - z0 - 3, { n: 'Фасад распашной' });
    case 'door':
      return P_(1.5, D, z0 + 1.5, W - 3, 18, z1 - z0 - 3, { hinge: 'L' });
    case 'dfront': {
      const n = parts.filter(p => p.k === 'dfront').length;
      const h = Math.min(250, (z1 - z0) / 3);
      return P_(1.5, D, z0 + 1.5 + n * (h + 3), W - 3, 18, h - 3);
    }
    case 'drawer': {
      const n = parts.filter(p => p.k === 'drawer').length;
      const h = Math.min(250, (z1 - z0) / 3);
      return P_(t + 13, 10, z0 + t + 20 + n * (h + 3), W - 2 * t - 26, Math.max(250, D - 30), Math.max(60, h - 60));
    }
    case 'mirror':
      return P_(6, D + 18, z0 + 6, W - 12, 4, z1 - z0 - 12);
    case 'plinth':
      return P_(0, D - 60, 0, W, 16, Math.max(40, U.legs || 100));
    case 'end':
      return P_(W - 18, 0, 0, 18, D + 18, z1);
    case 'tech':
      return P_(t, 40, z0 + t, W - 2 * t, D - 60, Math.max(100, (z1 - z0) / 2), { n: 'Техника' });
    default:
      return P_(t, 0, (z0 + z1) / 2, W - 2 * t, D, t);
  }
}
/** A plain carcass: two sides, bottom, top (or two rails for a base unit under a worktop), back, plinth. */
export function partCarcass(U, base) {
  const out = [];
  const add = (k, extra) => {
    const p = partPreset(k, U, out);
    Object.assign(p, extra || {});
    out.push(p);
    return p;
  };
  add('side');
  add('side');
  add('bottom');
  if (base) {
    add('rail', { n: 'Царга передняя' });
    const b = add('rail', { n: 'Царга задняя' });
    b.y = 0;
  } else add('top');
  add('back');
  if (base && U.legs) add('plinth');
  return out;
}

/**
 * A drawer box as its panels: two sides and front / back wall of LDSP 16, a bottom of HDF in a groove 10 mm up
 * (the box of the part is the outside of the drawer).
 */
function drawerPanels(p, t = 16) {
  const b = { x: p.x, y: p.y, z: p.z, w: p.w, d: p.d, h: p.h };
  const q = (n, x, y, z, w, d, h, mat = 'ldsp') => ({
    k: 'panel',
    n,
    mat,
    x,
    y,
    z,
    w,
    d,
    h,
    edge: mat === 'hdf' ? '' : 'Д1 0,4 мм'
  });
  return [
    q('Ящик: боковина', b.x, b.y, b.z, t, b.d, b.h),
    q('Ящик: боковина', b.x + b.w - t, b.y, b.z, t, b.d, b.h),
    q('Ящик: стенка задняя', b.x + t, b.y, b.z + 12, b.w - 2 * t, t, b.h - 12),
    q('Ящик: стенка передняя', b.x + t, b.y + b.d - t, b.z + 12, b.w - 2 * t, t, b.h - 12),
    q('Ящик: дно ХДФ', b.x + t - 6, b.y + t - 6, b.z + 8, b.w - 2 * t + 12, b.d - 2 * t + 12, 3, 'hdf')
  ];
}
/** The parts of a module as parts of the drawings (sizes, material, edge, box relative to zBase). */
export function partsToCut(parts, zBase = 0, grpOf, all = false) {
  const out = [];
  for (const p0 of parts || []) {
    if (p0.k === 'drawer') {
      out.push(...partsToCut(drawerPanels(p0), zBase, grpOf ? q => grpOf({ ...q, k: 'drawer' }) : () => 'Ящики', all));
      continue;
    }
    const p = p0;
    if (!CUT_MAT[p.mat] && !all) continue;
    const s = [p.w, p.d, p.h].sort((a, b) => b - a);
    const t = p.mat === 'hdf' ? 3 : Math.round(s[2]);
    out.push({
      name: p.n || PART_K[p.k]?.n || 'Деталь',
      L: Math.round(s[0]),
      W: Math.round(s[1]),
      t,
      mat: p.mat,
      edge: p.edge != null ? p.edge : p.mat === 'front' ? 'по периметру 2 мм' : p.mat === 'hdf' ? '' : 'Д1 0,4 мм',
      box: [p.x, p.y, p.z - zBase, p.x + p.w, p.y + p.d, p.z + p.h - zBase],
      qty: 1,
      grp: grpOf ? grpOf(p) : p.mat === 'front' ? 'Фасады' : 'Корпус',
      own: true,
      ownMat: p.mat,
      col: p.col,
      nocut: !CUT_MAT[p.mat],
      pk: p.k, // the kind of the part (door, dfront…): the drilling knows a door and a drawer front by it, not by the name
      hinge: p.hinge
    });
  }
  return out;
}
/** Generated parts of a carcass (with boxes) as own parts to edit. */
export function partsFromCut(list) {
  const kOf = n =>
    /Боковин|Стойка/.test(n)
      ? 'side'
      : /Перегородк/.test(n)
        ? 'part'
        : /Крыша/.test(n)
          ? 'top'
          : /^Дно/.test(n)
            ? 'bottom'
            : /Полк/.test(n)
              ? 'shelf'
              : /Задн/.test(n)
                ? 'back'
                : /Цокол/.test(n)
                  ? 'plinth'
                  : /Царг|Планк/.test(n)
                    ? 'rail'
                    : /Фасад/.test(n)
                      ? 'front'
                      : 'panel';
  let id = 1;
  const out = [];
  for (const p of list)
    if (p.box) {
      const b = p.box;
      for (let q = 0; q < (p.qty || 1); q++)
        out.push({
          id: id++,
          k: kOf(p.name),
          n: p.name,
          mat: p.mat === 'hdf' ? 'hdf' : p.mat === 'front' ? 'front' : 'ldsp',
          x: r1(b[0]),
          y: r1(b[1]),
          z: r1(b[2]),
          w: r1(b[3] - b[0]),
          d: r1(b[4] - b[1]),
          h: r1(b[5] - b[2])
        });
    }
  return out;
}
/** Colour of a part in 3D and on the elevation. */
export function partCol(p, c) {
  if (p.col) return p.col;
  return {
    ldsp: c.ccol || c.col || '#f2f2f0',
    front: c.fcol || '#e7e2d8',
    hdf: '#d8d0c2',
    glass: '#bcd6e0',
    mirror: '#cfdce3',
    mdf: c.fcol || '#e7e2d8',
    ply: '#d8bb8a',
    metal: '#9aa1a9',
    tech: '#2b2f35'
  }[p.mat];
}
/** Draws the parts with B(x0,y0,z0,x1,y1,z1,col,op,part,tag) of the module. */
export function partsMesh(mb, parts, c, B) {
  for (const p0 of parts || []) {
    if (p0.k === 'drawer') {
      partsMesh(mb, drawerPanels(p0), c, B);
      continue;
    }
    const p = p0;
    const tag = `${p.n || PART_K[p.k]?.n || 'Деталь'} (${PART_MAT[p.mat] || ''}${CUT_MAT[p.mat] ? ' ' + Math.round(partT(p)) + ' мм' : ''})`;
    mb.tag(tag);
    const b = partBox(p);
    B(b[0], b[1], b[2], b[3], b[4], b[5], partCol(p, c), p.mat === 'glass' ? 0.45 : undefined, p, tag);
  }
}

/**
 * The editor: a list of parts with their sizes, buttons to add parts of each kind.
 * el — container; get() — the parts array (edited in place); U — the module frame; done() — after every change.
 */
export function partsEditor(el, get, U, done, title = 'Детали модуля') {
  const parts = get();
  const num = (i, k, v) =>
    `<input type="number" data-pe="${i}:${k}" value="${Math.round(v * 10) / 10}" style="width:62px" aria-label="${k}">`;
  el.innerHTML = `<div class="pe">
   <div class="pehead"><b>${esc(title)}</b><span class="hint">X — от левого края, Y — от стены, Z — от пола; Ш × Г × В — размеры по осям. Толщина — наименьший размер.</span></div>
   <div class="peadd">${Object.entries(PART_K)
     .map(([k, v]) => `<button class="btn" data-pa="${k}">+ ${esc(v.n)}</button>`)
     .join(
       ''
     )}<button class="btn" data-pa="@carcass" title="Две боковины, дно, крыша (или царги), задняя стенка, цоколь">Собрать корпус</button><button class="btn" data-pa="@clear">Очистить</button></div>
   <div class="tblwrap"><table class="mtbl petbl"><thead><tr><th>№</th><th>Название</th><th>Тип</th><th>Материал</th><th>X</th><th>Y</th><th>Z</th><th>Ш</th><th>Г</th><th>В</th><th>Толщ.</th><th>Открывание</th><th></th></tr></thead><tbody>${parts
     .map(
       (p, i) =>
         `<tr data-pi="${i}"><td class="n">${i + 1}</td><td><input data-pe="${i}:n" value="${esc(p.n || '')}" aria-label="Название детали"></td><td><select data-pe="${i}:k">${Object.entries(
           PART_K
         )
           .map(([k, v]) => `<option value="${k}" ${k === p.k ? 'selected' : ''}>${esc(v.n)}</option>`)
           .join('')}</select></td><td><select data-pe="${i}:mat">${Object.entries(PART_MAT)
           .map(([k, v]) => `<option value="${k}" ${k === p.mat ? 'selected' : ''}>${esc(v)}</option>`)
           .join(
             ''
           )}</select></td><td>${num(i, 'x', p.x)}</td><td>${num(i, 'y', p.y)}</td><td>${num(i, 'z', p.z)}</td><td>${num(i, 'w', p.w)}</td><td>${num(i, 'd', p.d)}</td><td>${num(i, 'h', p.h)}</td><td>${num(i, 't', partT(p))}</td><td>${partOpenSel(p, i)}</td><td style="white-space:nowrap"><button class="btn" data-pd="${i}" title="Копия детали">⧉</button><button class="btn" data-px="${i}" aria-label="Удалить деталь">×</button></td></tr>`
     )
     .join('')}</tbody></table></div>
   ${parts.length ? '' : '<p class="hint">Деталей нет — добавьте их кнопками выше или соберите корпус.</p>'}</div>`;
  // the caller re-renders (the editor included) after a change
  const ch = () => done();
  el.querySelectorAll('[data-pa]').forEach(
    b =>
      (b.onclick = () => {
        pushUndo();
        const k = b.dataset.pa,
          ps = get();
        if (k === '@clear') ps.length = 0;
        else if (k === '@carcass') ps.push(...partCarcass(U, U.base));
        else ps.push(partPreset(k, U, ps));
        ps.forEach((p, i) => (p.id = i + 1));
        ch();
      })
  );
  el.querySelectorAll('[data-pe]').forEach(
    i =>
      (i.onchange = () => {
        pushUndo();
        const [ix, key] = i.dataset.pe.split(':');
        const p = get()[+ix];
        if (!p) return;
        if (key === 'n') p.n = i.value;
        else if (key === 'hinge') p.hinge = i.value;
        else if (key === 'k') {
          p.k = i.value;
          if (!p.n || Object.values(PART_K).some(v => v.n === p.n)) p.n = PART_K[p.k].n;
          p.mat = PART_K[p.k].mat;
        } else if (key === 'mat') p.mat = i.value;
        else if (key === 't') {
          // the thinnest size becomes the new thickness
          const v = Math.max(1, parseFloat(i.value) || 1);
          const ax = ['w', 'd', 'h'].reduce((a, b) => (p[b] < p[a] ? b : a));
          p[ax] = v;
        } else {
          const v = parseFloat(i.value);
          if (!isFinite(v)) return;
          p[key] = ['w', 'd', 'h'].includes(key) ? Math.max(1, v) : v;
        }
        ch();
      })
  );
  el.querySelectorAll('[data-pd]').forEach(
    b =>
      (b.onclick = () => {
        pushUndo();
        const ps = get(),
          p = ps[+b.dataset.pd];
        const c = { ...p, id: ps.length + 1 };
        // a copy goes next to the original along its thin axis (a shelf above a shelf, a side beside a side)
        const ax = ['w', 'd', 'h'].reduce((a, b2) => (p[b2] < p[a] ? b2 : a));
        if (ax === 'h') c.z = r1(p.z + Math.min(300, (U.z1 - U.z0) / 4));
        else if (ax === 'w') c.x = r1(Math.min(U.w - p.w, p.x + 300));
        else c.y = r1(p.y + 50);
        ps.splice(+b.dataset.pd + 1, 0, c);
        ps.forEach((q, i) => (q.id = i + 1));
        ch();
      })
  );
  el.querySelectorAll('[data-px]').forEach(
    b =>
      (b.onclick = () => {
        pushUndo();
        get().splice(+b.dataset.px, 1);
        ch();
      })
  );
}
