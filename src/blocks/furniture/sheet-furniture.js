/**
 * blocks/furniture/sheet-furniture
 *
 * Own furniture from sheets: a corpus item (cab) whose parts are edited one by one — panels of LDSP, MDF, plywood,
 * HDF, doors with their hinges, drawer fronts, drawer boxes, mirrors, glass. Hardware follows from the parts (hinges
 * by the door size and the hinge type, runners per drawer, shelf supports, confirmats per panel joint, hangers for a
 * wall-hung item, mirror holders) and can be added by hand. Presets start a TV stand, a box with drawers, a wall frame
 * with a mirror door and an open back (an access hatch in the wall stays reachable behind it), a shelf.
 * Local frame as in the parts editor: x from the left edge, y from the wall into the room, z up from the item's base.
 */
import { $ } from '../../core/env.js';
import { add, mul, sub } from '../../core/geom.js';
import { pushUndo } from '../../core/history.js';
import { opInfo } from '../building/index.js';
import { FINM, faceFinishAt, zoneCalc } from '../finishes/index.js';
import { esc, openWindow } from '../uikit/index.js';
import { avBill, avChecks, avChosen, avFieldChanged, avFrontKg, avLiftFields, avMdfKg } from './aventos.js';
import { cabDrill, cbDefaults, hingesFor } from './cabinets.js';
import { drRows } from './drilling.js';
import { PART_OPEN, partCarcass, partsEditor, partsToCut } from './parts-editor.js';
import { sfFix, sfRows } from './shelf-ecc.js';

const SHEET_PRE = {
  tv: 'ТВ-тумба: корпус, ниша, два ящика',
  drawers: 'Короб с выдвижными ящиками',
  mirror: 'Навесной каркас без задней стенки, дверь с зеркалом',
  wall: 'Навесной шкаф с дверью',
  shelf: 'Полка навесная',
  empty: 'Пусто — собрать с нуля'
};
const SHEET_HINGE = {
  clip110: 'Blum CLIP top 110° накладная',
  clip155: 'Blum CLIP top 155° (дверь вровень с соседними)',
  ins: 'Blum CLIP top 110° вкладная',
  thick: 'Blum CLIP top 95° для толстых дверей (до 32 мм, скрытая дверь, зеркало)'
};

const sfR = v => Math.round(v * 10) / 10;
const sfP = (k, n, mat, x, y, z, w, d, h, extra) => ({
  k,
  n,
  mat,
  x: sfR(x),
  y: sfR(y),
  z: sfR(z),
  w: sfR(w),
  d: sfR(d),
  h: sfR(h),
  ...(extra || {})
});

/** Parts of a preset for an item w × h × d (carcass depth d; fronts in front of it). */
export function sheetPreset(kind, c) {
  const w = +c.w,
    h = +c.h,
    d = +c.d,
    t = +c.t || 16;
  const U = { w, d, z0: 0, z1: h, t, legs: 0 };
  const out = [];
  if (kind === 'empty') return out;
  if (kind === 'shelf') return [sfP('panel', 'Полка', 'ldsp', 0, 0, 0, w, d, t)];
  const car = partCarcass(U, false);
  if (kind === 'mirror') {
    // a frame on the wall: no back — whatever is in the wall behind it (a hatch, a meter) stays reachable
    out.push(...car.filter(p => p.k !== 'back'));
    out.push(sfP('shelf', 'Полка', 'ldsp', t, 0, h / 2 - t / 2, w - 2 * t, d - 20, t));
    out.push(sfP('door', 'Дверь (основа под зеркало)', 'front', 1.5, d, 1.5, w - 3, 16, h - 3, { hinge: 'L' }));
    out.push(sfP('mirror', 'Зеркало 4 мм на двери', 'mirror', 8, d + 16, 8, w - 16, 4, h - 16));
    return out;
  }
  out.push(...car);
  if (kind === 'wall') {
    out.push(sfP('shelf', 'Полка', 'ldsp', t, 0, h / 2 - t / 2, w - 2 * t, d - 20, t));
    out.push(sfP('door', 'Дверь', 'front', 1.5, d, 1.5, w - 3, 18, h - 3, { hinge: 'L' }));
    return out;
  }
  if (kind === 'drawers') {
    const n = Math.max(2, Math.min(5, Math.round(h / 220)));
    const fh = (h - 3) / n;
    for (let i = 0; i < n; i++) {
      out.push(sfP('dfront', 'Фасад ящика', 'front', 1.5, d, 1.5 + i * fh, w - 3, 18, fh - 3));
      out.push(
        sfP(
          'drawer',
          'Ящик',
          'ldsp',
          t + 13,
          10,
          t + 15 + i * fh,
          w - 2 * t - 26,
          Math.max(250, d - 30),
          Math.max(60, fh - 70)
        )
      );
    }
    return out;
  }
  if (kind === 'tv') {
    // a partition in the middle; the left half open (a niche for the media), the right half two drawers
    const xm = w / 2;
    out.push(sfP('part', 'Перегородка', 'ldsp', xm - t / 2, 0, t, t, d - 20, h - 2 * t));
    out.push(sfP('shelf', 'Полка ниши', 'ldsp', t, 0, h / 2 - t / 2, xm - 1.5 * t, d - 20, t));
    const fh = (h - 3) / 2;
    for (let i = 0; i < 2; i++) {
      out.push(sfP('dfront', 'Фасад ящика', 'front', xm + 1.5, d, 1.5 + i * fh, w - xm - 3, 18, fh - 3));
      out.push(
        sfP(
          'drawer',
          'Ящик',
          'ldsp',
          xm + t / 2 + 13,
          10,
          t + 15 + i * fh,
          w - xm - 1.5 * t - 26,
          Math.max(250, d - 30),
          Math.max(60, fh - 70)
        )
      );
    }
    return out;
  }
  return out;
}

/** cabParts of an own item: parts for the drawings / spec / 3D, fronts for the hardware and the plan. */
export function sheetParts(c) {
  const t = +c.t || 16;
  const parts = partsToCut(
    c.parts || [],
    0,
    p => (p.k === 'drawer' ? 'Ящики' : p.mat === 'front' || p.mat === 'mirror' ? 'Фасады' : 'Корпус'),
    true
  );
  const fronts = [];
  for (const p of c.parts || []) {
    const box = { x0: p.x, x1: p.x + p.w, z0: p.z, z1: p.z + p.h, d: p.y };
    if (p.k === 'door')
      fronts.push({
        ...box,
        kind: p.hinge === 'fix' ? 'fixed' : p.hinge === 'T' || p.hinge === 'B' ? 'flap' : 'door',
        hinge: p.hinge || 'L',
        mat: p.mat,
        t: Math.min(p.w, p.d, p.h),
        // the weight of a front board for the lift (aventos.js avFrontKg): MDF of its thickness; a mirror or another material — not known
        ...(p.mat === 'front' ? { ft: { kg: avMdfKg(Math.min(p.w, p.d, p.h)) } } : {})
      });
    else if (p.k === 'dfront') fronts.push({ ...box, kind: 'drawer', NL: 0 });
    else if (p.k === 'mirror') fronts.push({ ...box, kind: 'mirror' });
  }
  const sec = Math.max(1, (c.parts || []).filter(p => p.k === 'part').length + 1);
  return { parts, fronts, t, sw: 0, sec, z0: 0, inH: +c.h - 2 * t, own: true };
}

/**
 * Hardware of an own item: [name, qty, unit]. The fasteners and the supports of the shelves are the holes of the drilling `D` (cabDrill: the same as the drawings and the 3D):
 * confirmats and caps, Eurovint screws of the runners and the plates, handle screws, shelf pins; the rest (hinges, runners, handles, legs, hangers) is by the geometry of the parts.
 * @param {object} c config of the item
 * @param {{ fronts: object[] }} R parts of sheetParts
 * @param {{ N: object, join: string }} D drilling of the item (cabDrill)
 * @returns {Array<[string, number, string]>}
 */
export function sheetHardware(c, R, D) {
  const out = [];
  const add_ = (n, q, u = 'шт') => {
    if (!q) return;
    const o = out.find(x => x[0] === n);
    if (o) o[1] += q;
    else out.push([n, q, u]);
  };
  const ps = c.parts || [];
  const doors = R.fronts.filter(f => f.kind === 'door'),
    flaps = R.fronts.filter(f => f.kind === 'flap'),
    drw = R.fronts.filter(f => f.kind === 'drawer'),
    fixed = R.fronts.filter(f => f.kind === 'fixed'),
    mirrors = R.fronts.filter(f => f.kind === 'mirror');
  const hn = SHEET_HINGE[c.hinge] || SHEET_HINGE.clip110;
  // a door carrying a mirror is heavier: the hinges by mass
  const hc = doors.reduce((a, f) => {
    const mir = mirrors.some(m => m.x0 >= f.x0 - 20 && m.x1 <= f.x1 + 20 && m.z0 >= f.z0 - 20 && m.z1 <= f.z1 + 20);
    return a + hingesFor(f.z1 - f.z0, f.x1 - f.x0, mir ? 24 : 13);
  }, 0);
  add_(`Петля ${hn}${c.handle === 'push' ? ' без пружины (под TIP-ON)' : ' BLUMOTION'} + ответная планка`, hc);
  for (const f of flaps)
    if (avChosen(c)) for (const [n, q, u] of avBill(c, sheetLiftDims(c, f)) || []) add_(n, q, u);
    else add_('Подъёмный механизм Blum AVENTOS HK-S / петли для откидной двери (комплект)', 1);
  if (c.handle === 'push') add_('Толкатель Blum TIP-ON', doors.length + flaps.length);
  for (const f of drw) {
    const box = ps.find(
      p => p.k === 'drawer' && p.z >= f.z0 - 40 && p.z <= f.z1 && p.x >= f.x0 - 40 && p.x + p.w <= f.x1 + 40
    );
    const L = box ? Math.max(250, Math.floor(box.d / 50) * 50) : 450;
    add_(
      `Направляющие скрытого монтажа Blum TANDEM, L ${L} мм${c.handle === 'push' ? ', TIP-ON BLUMOTION' : ', BLUMOTION'} — пара`,
      1
    );
    add_('Стяжка фасада ящика (эксцентрик / регулятор фасада)', 2);
  }
  if (c.handle === 'bar' || c.handle === 'knob')
    add_(c.handle === 'bar' ? 'Ручка-скоба (м/о 128/160)' : 'Ручка-кнопка', doors.length + flaps.length + drw.length);
  if (fixed.length) add_('Уголок мебельный 20×20 для глухой панели', fixed.length * 4);
  if (mirrors.length) add_('Клей-герметик для зеркал + держатели (на двери / панели)', mirrors.length);
  // the supports under the loose shelves: the pin holes of the drilling (the eccentric ones with their own rows, as in a cabinet)
  const pins = D.N.pin;
  if (sfFix(c) && sfRows(c.shelfFix, 1, pins).length) for (const [n, q] of sfRows(c.shelfFix, 1, pins)) add_(n, q);
  else add_('Полкодержатель Häfele Ø5', pins);
  if (ps.some(p => p.k === 'back')) add_('Гвозди / саморезы для ХДФ', Math.ceil(((+c.w + +c.h) * 2) / 150));
  if (c.legs) add_('Опора регулируемая 100–150 мм', +c.w > 1400 ? 6 : 4);
  if ((c.hangZ || 0) > 0 || c.hang) add_('Навес мебельный регулируемый (пара) + монтажная шина', 1);
  // the connectors, the screws of the plates and the runners, the screws of the handles: the holes of the drilling
  const rows = drRows(out, D.N, D.join);
  // the drawer boxes are put together by the owner's own confirmats 6,3 (not drilled here)
  const nd = ps.filter(p => p.k === 'drawer').length;
  if (nd) rows.push(['Конфирмат 6,3×50 (сборка ящика)', nd * 8, 'шт']);
  // rows of the owner: kept as typed
  const more = c.hwx || [];
  for (const x of more)
    if (x && x.n) {
      const o = rows.find(r => r[0] === x.n);
      if (o) o[1] += +x.q || 1;
      else rows.push([x.n, +x.q || 1, x.u || 'шт']);
    }
  return rows;
}

/**
 * Sizes of a flap of an own item for the choice of the AVENTOS lift (aventos.js avHint / avChecks / avBill): the height of the cabinet KH (the flap and the gaps of the preset, 3 mm),
 * the width of the front, the inner width of the item, the weight of the front (a MDF board by its thickness), the weight of one handle (cfg.liftHg) and TIP-ON (no handle).
 * @param {object} c config of the item
 * @param {object} f front of sheetParts (kind 'flap')
 * @returns {{KH:number,KB:number,LW:number,FG:number|null,HG:number,push:boolean}}
 */
function sheetLiftDims(c, f) {
  return {
    KH: f.z1 - f.z0 + 3,
    KB: f.x1 - f.x0,
    LW: +c.w - 2 * (+c.t || 16),
    FG: avFrontKg(f),
    HG: +c.liftHg || 0,
    push: c.handle === 'push'
  };
}
/**
 * Checks of the lift of an own item against the catalogue (aventos.js avChecks — the same as in the casework): a mismatch is a warning.
 * @param {object} c config of the item
 * @param {{ fronts: object[] }} R parts of sheetParts
 * @returns {Array<[string,string]>} [level, text]
 */
export function sheetChecks(c, R = sheetParts(c)) {
  const out = [];
  R.fronts
    .filter(f => f.kind === 'flap')
    .forEach((f, i) => {
      for (const q of avChecks(c, {
        ...sheetLiftDims(c, f),
        where: R.fronts.filter(x => x.kind === 'flap').length > 1 ? `Фасад ${i + 1}` : ''
      }))
        out.push([q.lvl, q.text]);
    });
  return out;
}

/* ---------- the editor dialog ---------- */
let SHF = null;
/** Opens the parts editor of an own item: parts, presets, hinges, own hardware. done() after every change. */
export function openSheetEditor(e, done) {
  const c = e.cfg;
  let dlg = $('#shdlg');
  if (!dlg || !SHF || !SHF.win)
    SHF = {
      win: openWindow({
        id: 'shdlg',
        title: 'Изделие из листов',
        size: 'l',
        cls: 'shwin',
        closeId: 'shClose',
        body: '<div id="shBody"></div>'
      })
    };
  dlg = SHF.win.el;
  SHF = { win: SHF.win, e, done };
  dlg.hidden = false;
  renderSheet();
}
/**
 * The choice of the AVENTOS lift of the flaps of an own item by hand (cfg.lift…, aventos.js avLiftFields — the same fields and the hint as in the casework): only while the item has
 * a flap (a door with the hinges at the top or at the bottom); the hint is counted by the first flap.
 * @param {object} c config of the item
 * @param {{ fronts: object[] }} R parts of sheetParts
 * @returns {string} html
 */
function shLiftUi(c, R) {
  const f = R.fronts.find(q => q.kind === 'flap');
  if (!f) return '';
  const sel = (lab, k, v, o) =>
    `<label class="fl">${esc(lab)}<select data-sl="${esc(k)}">${o.map(([a, b]) => `<option value="${esc(a)}" ${String(a) === String(v) ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select></label>`;
  const num = (lab, k, v) =>
    `<label class="fl">${esc(lab)}<input type="number" data-sl="${esc(k)}" value="${Number(v)}" step="0.05" min="0"></label>`;
  const ch = sheetChecks(c, R);
  return `<div class="sech bld-sech">Подъёмник AVENTOS (откидные фасады)</div><div class="bld-grid">${avLiftFields(c, sheetLiftDims(c, f), { sel, num })}</div>${ch.map(([l, m]) => `<div class="${esc(l)} bld-chk">${esc(m)}</div>`).join('')}`;
}
function renderSheet() {
  if (!SHF) return;
  const { e, done } = SHF,
    c = e.cfg;
  const body = $('#shBody');
  if (SHF.win) SHF.win.setTitle(`Изделие из листов ${c.w}×${c.h}×${c.d}`);
  const hf = sheetParts(c);
  const hw = sheetHardware(c, hf, cabDrill(c, hf));
  body.innerHTML = `<div class="bld-row bld-bar"><label class="fl">Заготовка<select id="shPre">${Object.entries(
    SHEET_PRE
  )
    .map(([k, v]) => `<option value="${k}">${esc(v)}</option>`)
    .join(
      ''
    )}</select></label><button class="btn" id="shApply" title="Заменить детали заготовкой по габаритам изделия">Заменить детали заготовкой</button><label class="fl">Петли дверей<select id="shHinge">${Object.entries(
    SHEET_HINGE
  )
    .map(([k, v]) => `<option value="${k}" ${k === (c.hinge || 'clip110') ? 'selected' : ''}>${esc(v)}</option>`)
    .join(
      ''
    )}</select></label><span class="hint">Открывание двери — в столбце «Открывание»: ${esc(Object.values(PART_OPEN).join(', '))}.</span></div><div id="shParts"></div>
  ${shLiftUi(c, hf)}
  <div class="sech bld-sech">Фурнитура (по деталям + своя)</div>
  <table class="mtbl bld-tbl"><tbody>${hw.map(([n, q, u]) => `<tr><td>${esc(n)}</td><td class="bld-qty">${q} ${esc(u)}</td></tr>`).join('')}</tbody></table>
  <div class="sech bld-sech">Своя фурнитура</div>${(c.hwx || [])
    .map(
      (x, i) =>
        `<div class="bld-hx"><input data-hx="${i}:n" value="${esc(x.n || '')}" aria-label="Название"><input type="number" data-hx="${i}:q" value="${+x.q || 1}" aria-label="Количество"><button class="btn" data-hxd="${i}" aria-label="Удалить">×</button></div>`
    )
    .join('')}<button class="btn" id="shHwAdd">+ своя позиция (ручка, замок, подсветка, магнит…)</button>`;
  partsEditor(
    body.querySelector('#shParts'),
    () => (c.parts = c.parts || []),
    { w: +c.w, d: +c.d, z0: 0, z1: +c.h, t: +c.t || 16, legs: 0 },
    () => {
      done();
      renderSheet();
    },
    'Детали изделия'
  );
  body.querySelector('#shApply').onclick = () => {
    pushUndo();
    c.parts = sheetPreset(body.querySelector('#shPre').value, c);
    if (body.querySelector('#shPre').value === 'mirror') c.hinge = 'thick';
    done();
    renderSheet();
  };
  body.querySelector('#shHinge').onchange = ev => {
    pushUndo();
    c.hinge = ev.target.value;
    done();
    renderSheet();
  };
  body.querySelectorAll('[data-sl]').forEach(
    i =>
      (i.onchange = () => {
        pushUndo();
        c[i.dataset.sl] = i.type === 'number' ? parseFloat(i.value) || 0 : i.value;
        avFieldChanged(c, i.dataset.sl);
        done();
        renderSheet();
      })
  );
  body.querySelector('#shHwAdd').onclick = () => {
    pushUndo();
    (c.hwx = c.hwx || []).push({ n: '', q: 1 });
    done();
    renderSheet();
  };
  body.querySelectorAll('[data-hx]').forEach(
    i =>
      (i.onchange = () => {
        pushUndo();
        const [ix, k] = i.dataset.hx.split(':');
        const x = c.hwx[+ix];
        x[k] = k === 'q' ? Math.max(1, parseFloat(i.value) || 1) : i.value;
        done();
        renderSheet();
      })
  );
  body.querySelectorAll('[data-hxd]').forEach(
    b =>
      (b.onclick = () => {
        pushUndo();
        c.hwx.splice(+b.dataset.hxd, 1);
        done();
        renderSheet();
      })
  );
}

/* ---------- a hidden furniture door in a wall opening ---------- */
/**
 * A hidden door made of furniture: the opening is lined with furniture jambs (MDF / LDSP boards — the hinges go
 * into them), the leaf is a furniture panel on concealed hinges for thick doors, flush with the finished face of
 * the wall on the chosen side (with the wall's panel finish, if there is one, it continues the panel). No casing,
 * a push latch. Returns the new item (a cab with own parts) or null with a reason.
 */
export function hiddenDoorFor(o, side = 1) {
  const I = opInfo(o);
  if (!I) return { err: 'Проём не в стене' };
  if ((o.shape || 'rect') !== 'rect' || (+o.r || 0) > 0)
    return { err: 'Скрытая мебельная дверь — только в прямоугольном проёме без скруглений' };
  const w = I.w,
    W = +o.w,
    H = +o.h,
    sill = +o.sill || 0;
  if (W > 1000)
    return { err: `Проём ${W} мм: полотно шире 1000 мм на мебельных петлях не держится — разделите на две створки` };
  // finished faces: the leaf is flush with the face on this side; the jambs run to the faces of both sides
  const fA = faceFinishAt(w, side, I.t, sill + H / 2),
    fB = faceFinishAt(w, -side, I.t, sill + H / 2);
  const zone = fA.zone;
  const tl = zone && (FINM[zone.k] || {}).panel ? Math.max(16, Math.round(zoneCalc(w, zone).P)) : 22;
  const tj = 22,
    gap = 3,
    D = w.th + fA.th + fB.th;
  const N = side > 0 ? I.wi.n : mul(I.wi.n, -1);
  // the item's frame: y from the face of the other side through the wall to the face of this side
  const p0 = sub(add(I.c, mul(N, -w.th / 2)), mul(N, fB.th));
  const rot = Math.atan2(N.x, -N.y);
  const ps = [
    sfP('side', 'Откос мебельный левый (под петли)', 'mdf', 0, 0, 0, tj, D, H),
    sfP('side', 'Откос мебельный правый', 'mdf', W - tj, 0, 0, tj, D, H),
    sfP('top', 'Откос мебельный верхний', 'mdf', tj, 0, H - tj, W - 2 * tj, D, tj),
    sfP(
      'door',
      'Полотно скрытой двери (вровень с отделкой)',
      'front',
      tj + gap,
      D - tl,
      gap,
      W - 2 * tj - 2 * gap,
      tl,
      H - tj - 2 * gap,
      {
        hinge: 'L'
      }
    )
  ];
  const e = {
    type: 'cab',
    p: p0,
    rot,
    z: sill,
    host: w.id,
    layer: 'Мебель',
    cfg: {
      ...cbDefaults('sheet'),
      w: W,
      h: H,
      d: D,
      t: tj,
      own: true,
      hinge: 'thick',
      handle: 'push',
      hidden: { op: o.id, side },
      col: zone && zone.col ? zone.col : '#e9e6df',
      fcol: zone && zone.col ? zone.col : '#e9e6df',
      parts: ps,
      hwx: [
        { n: 'Защёлка нажимная (push-to-open) магнитная для скрытой двери', q: 1 },
        { n: 'Уплотнитель / демпфер в четверть откоса', q: 1 }
      ]
    }
  };
  return { e, zone };
}
