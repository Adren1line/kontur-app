/**
 * blocks/building/slabs/floor-parts-ui
 *
 * «Конструктор пола»: what the floor zone does with its parts (floor-parts.js) — the joints between the regions (kinds by the difference
 * of heights and coverings), the plan drawing of the lines and of the joint marks, the 3D profiles and seams, the specification (the
 * profiles by length and bars, the grout seams, the sealant, the wall sealing), the checks, and the floating window with the drawing tools.
 *
 * The drawing is the plan itself: the window is a floating panel of the common frame, the lines are drawn with the PLINE command
 * (`mkPline({ sink })`: the polyline goes to the zone instead of the drawing), with its snaps, dynamic input and arcs. What the module needs
 * from the covering, the layers and the commands comes by `fpDeps` (the floor module imports them).
 */
import { S, uiHooks, view } from '../../../core/document.js';
import { ctx } from '../../../core/env.js';
import { P, dist, fmtNum, inPoly, mid, polyArea } from '../../../core/geom.js';
import { changed, pushUndo } from '../../../core/history.js';
import { commandsState, endCmd, startCmd } from '../../commands/index.js';
import { esc, log, openWindow } from '../../uikit/index.js';
import { pathPoly, w2s, zoomToEnts } from '../../view2d/index.js';
import { FP_JOINT, fpBars, fpCutLen, fpFlat, fpInner, fpJointName, fpKind, fpRegions, fpZone } from './floor-parts.js';

/** What the module takes from the floor and the covering modules (set once by floors.js). */
let D = {};
/**
 * Hands over the functions of the floor and the covering modules.
 * @param {object} d { coverCfg, coverLayout, COVER_MAT, COVER_PAT, TRANS_K, mkPline, FLK, setMat(e, set, mat), zoneAt(p), floorChecks }
 */
export function fpDeps(d) {
  D = d;
}

/** The constructor session: the zone being edited, the selected region (number), the selected cut (index). */
export const fpState = { id: null, sel: 0, cut: -1 };

/* ---------- the joints ---------- */
/** The kind of the covering of a region for the choice of a joint: the covering material, or the finishing layer when the covering is off. */
function fpFinish(z) {
  const c = D.coverCfg(z);
  if (c.on) return { mat: c.mat, grout: (c.mat === 'tile' || c.mat === 'stone') && +c.joint > 0, joint: +c.joint || 0 };
  const L = (z.layers || [])
    .slice()
    .reverse()
    .find(l => (D.FLK[l.k] || {}).fin || l.k === 'self');
  return { mat: 'layer:' + (L ? L.k : ''), grout: false, joint: 0 };
}
/**
 * The regions of a zone as virtual zones, the joints between them with the kinds and the differences of heights.
 * @param {object} e floor zone
 * @returns {{R:object, Z:object[], joints:{cut:number,a:number,b:number,len:number,segs:object[][],kind:string,dz:number,curved:boolean,j:object,hi:number,lo:number}[]}|null}
 */
export function fpInfo(e) {
  const R = fpRegions(e);
  if (!R) return null;
  const Z = R.regs.map(r => fpZone(e, r));
  const fin = Z.map(fpFinish);
  const joints = R.joints.map(j => {
    const cut = e.parts.cuts[j.cut],
      A = Z[j.a - 1],
      B = Z[j.b - 1];
    const fa = fin[j.a - 1],
      fb = fin[j.b - 1];
    const curved = !!(cut.b && cut.b.some(x => Math.abs(x || 0) > 1e-9));
    const kind = fpKind(
      cut.j,
      { top: +A.ffl || 0, mat: fa.mat, grout: fa.grout },
      { top: +B.ffl || 0, mat: fb.mat, grout: fb.grout },
      curved
    );
    return {
      ...j,
      kind,
      dz: Math.abs((+A.ffl || 0) - (+B.ffl || 0)),
      curved,
      j: cut.j || {},
      hi: Math.max(+A.ffl || 0, +B.ffl || 0),
      lo: Math.min(+A.ffl || 0, +B.ffl || 0),
      fa,
      fb
    };
  });
  return { R, Z, joints };
}
/** Length of a wall edge of a region without the openings that are in it, mm. */
function fpWallNet(z, wall) {
  let L = wall;
  try {
    for (const t of uiHooks.floorCover.coverLayout(z).trans) L -= +t.len || 0;
  } catch (err) {}
  return Math.max(0, L);
}

/* ---------- plan ---------- */
const FP_JCOL = {
  none: '#8d9096',
  grout: '#7d7a73',
  def: '#6f6f6f',
  seal: '#d8d3c4',
  t: '#9aa3ad',
  thr: '#9aa3ad',
  step: '#c9932e',
  flex: '#9aa3ad',
  cork: '#b99b6a'
};
/**
 * Draws the dividing lines of a zone (by the kind of the joint) and, while the zone is in the constructor, the numbers of the regions.
 * @param {object} e floor zone
 * @param {string} col colour of the element
 */
export function fpDraw(e, col) {
  const I = fpInfo(e);
  if (!I) return;
  const live = fpState.id === e.id;
  ctx.save();
  e.parts.cuts.forEach((c, ci) => {
    const f = fpFlat(c);
    const js = I.joints.filter(j => j.cut === ci);
    const kind = js.length ? js[0].kind : 'none';
    ctx.strokeStyle = live && fpState.cut === ci ? '#e0611c' : FP_JCOL[kind] || col;
    ctx.lineWidth = kind === 'none' ? 1.2 : kind === 'step' ? 3 : 2.2;
    ctx.setLineDash(kind === 'none' ? [6, 4] : kind === 'def' ? [10, 3, 2, 3] : []);
    pathPoly(f.pts, f.closed);
    ctx.stroke();
  });
  ctx.setLineDash([]);
  // the joint marks: the short caption of the kind at the middle of the longest side
  if (view.k > 0.02)
    for (const j of I.joints) {
      if (j.kind === 'none') continue;
      const sg = j.segs.reduce((a, b) => (dist(a[0], a[1]) >= dist(b[0], b[1]) ? a : b));
      if (dist(sg[0], sg[1]) * view.k < 36) continue;
      const s = w2s(mid(sg[0], sg[1]));
      ctx.font = '10px "IBM Plex Mono", monospace';
      ctx.fillStyle = FP_JCOL[j.kind] || col;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(
        `${(FP_JOINT[j.kind].n || '').split(/[ (,]/)[0]}${j.dz > 0.5 ? ' Δ' + Math.round(j.dz) : ''}`,
        s.x,
        s.y - 3
      );
    }
  if (live) {
    ctx.font = 'bold 13px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const r of I.R.regs) {
      const p = fpInner(r.pts),
        s = w2s(p);
      const isSel = r.n === fpState.sel;
      ctx.fillStyle = isSel ? '#e0611c' : 'rgba(40,44,52,.82)';
      ctx.beginPath();
      ctx.arc(s.x, s.y, 11, 0, 7);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillText(String(r.n), s.x, s.y + 0.5);
    }
    // the selected region
    const rr = I.R.regs.find(r => r.n === fpState.sel);
    if (rr) {
      ctx.fillStyle = 'rgba(224,97,28,.16)';
      pathPoly(rr.pts);
      ctx.fill();
    }
  }
  ctx.restore();
}

/* ---------- 3D ---------- */
const FP_PCOL = { al: '#b9bec4', br: '#b08d3a' };
/**
 * The joints of a zone in 3D: strips of the profiles (the metal of the profile), seams and sealant on the line between two regions, at the
 * higher of the two floors. The width of the strip is a drawing size (the width of the seam when it is set).
 * @param {object} e floor zone
 * @param {object} mb mesh builder
 */
export function fpMeshes(e, mb) {
  const I = fpInfo(e);
  if (!I) return;
  for (const j of I.joints) {
    if (j.kind === 'none') continue;
    const K = FP_JOINT[j.kind];
    const col = K.prof
      ? FP_PCOL[j.j.mat] || FP_PCOL.al
      : j.kind === 'seal'
        ? '#e9e5d8'
        : j.kind === 'def'
          ? '#4a4a4a'
          : '#8b877e';
    const hw = (K.prof ? 8 : +j.j.w > 0 ? +j.j.w : Math.max(3, j.fa.joint)) / 2;
    mb.tag(`Стык: ${fpJointName(j.kind, j.j)}`);
    for (const [a, b] of j.segs) {
      const L = dist(a, b);
      if (L < 1e-3) continue;
      const nx = (-(b.y - a.y) / L) * hw,
        ny = ((b.x - a.x) / L) * hw;
      const z = j.hi + 0.6;
      mb.tri3(col, [a.x - nx, a.y - ny, z], [b.x - nx, b.y - ny, z], [b.x + nx, b.y + ny, z]);
      mb.tri3(col, [a.x - nx, a.y - ny, z], [b.x + nx, b.y + ny, z], [a.x + nx, a.y + ny, z]);
    }
  }
}

/* ---------- specification ---------- */
/**
 * Specification rows of the joints and of the wall sealing of a zone (the coverings, the layers and the screed are put by the regions
 * as zones of their own): the profiles by length and by bars, the grouted seams, the deformation seams and the sealant by length.
 * @param {object} e floor zone
 * @param {function} put the put of the specification
 */
export function fpSpec(e, put) {
  const I = fpInfo(e);
  if (!I) return;
  const S_ = 'Полы: стыки и швы';
  const row = (k, name, q, u, extra) =>
    put(S_, k, { name, u }, r => {
      r.q = Math.round((r.q + q) * 100) / 100;
      if (extra) extra(r);
      if (!r.ids.includes(e.id)) r.ids.push(e.id);
    });
  for (const j of I.joints) {
    if (j.kind === 'none') continue;
    const K = FP_JOINT[j.kind],
      L = j.len / 1000;
    const nm = fpJointName(j.kind, j.j);
    if (K.prof) {
      const bar = +j.j.bar > 0 ? +j.j.bar : 0;
      row(
        'fj' + j.kind + (j.j.mat || '') + bar,
        `${nm}${bar ? `, хлыст ${bar} мм (запас 8 % на подрезку)` : ', длина хлыста — уточнить'}, м`,
        L,
        'м'
      );
      if (bar)
        put(
          S_,
          'fjb' + j.kind + (j.j.mat || '') + bar,
          { name: `${nm} — хлыстов по ${bar} мм (запас 8 %)`, u: 'шт' },
          r => {
            r.len = (r.len || 0) + j.len;
            r.q = fpBars(r.len, bar);
            if (!r.ids.includes(e.id)) r.ids.push(e.id);
          }
        );
    } else row('fj' + j.kind + (+j.j.w || 0), `${nm}, м`, L, 'м');
  }
  // the junction with the walls: the sealant along the walls without the openings
  if (e.parts.seal !== false) {
    let L = 0;
    I.Z.forEach((z, i) => (L += fpWallNet(z, I.R.walls[i])));
    if (L > 0) row('fjwall', 'Герметик на примыкании покрытия к стенам (без проёмов), м', L / 1000, 'м');
  }
}

/* ---------- checks ---------- */
/**
 * The checks of the parts: a step between the regions without a transition profile, a line with a free end (the contour is not closed),
 * a region with neither a covering nor a finishing layer, a profile of a joint whose bar is unknown.
 * @param {object} e floor zone
 * @returns {[string,string][]} [level, text]
 */
export function fpChecks(e) {
  const I = fpInfo(e);
  if (!I) return [];
  const out = [];
  for (const j of I.joints)
    if (j.dz > 0.5 && !['step', 'thr', 'flex'].includes(j.kind))
      out.push([
        'warn',
        `Перепад ${Math.round(j.dz)} мм между участками ${j.a} и ${j.b} без переходного профиля (линия ${j.cut + 1}).`
      ]);
  const seen = new Set();
  for (const d of I.R.dangling)
    if (!seen.has(d.cut)) {
      seen.add(d.cut);
      out.push([
        'warn',
        `Линия раздела ${d.cut + 1}: свободный конец, контур не замкнут — линия ничего не делит. Дотяните её до стены или другой линии.`
      ]);
    }
  I.Z.forEach((z, i) => {
    const c = D.coverCfg(z);
    const has = (z.layers || []).some(l => (D.FLK[l.k] || {}).fin || l.k === 'self');
    if (!c.on && !has) out.push(['warn', `Участок ${i + 1}: нет покрытия — выберите покрытие или наливной пол.`]);
  });
  e.parts.cuts.forEach((c, ci) => {
    if (!I.joints.some(j => j.cut === ci) && !seen.has(ci))
      out.push(['info', `Линия раздела ${Number(ci) + 1} не отделяет участки (лежит вдоль стены или вне зоны).`]);
  });
  const noBar = I.joints.filter(j => FP_JOINT[j.kind].prof && !(+j.j.bar > 0));
  if (noBar.length)
    out.push(['info', 'Длина хлыста профилей стыков не задана (уточнить) — в спецификации профили в метрах.']);
  return out;
}

/* ---------- the properties row ---------- */
/**
 * The summary of the parts for the properties of the zone (markup of a group of rows) with the button that opens the constructor.
 * @param {object} e floor zone
 * @returns {string}
 */
export function fpPanelRows(e) {
  const I = fpInfo(e);
  const sum = I
    ? `Участков ${I.R.regs.length}, линий ${e.parts.cuts.length}, стыков ${I.joints.filter(j => j.kind !== 'none').length}, длина стыков ${fmtNum(I.joints.reduce((s, j) => s + j.len, 0) / 1000, 2)} м`
    : 'Зона не разбита на участки';
  return `<div class="pgfull"><p class="hint">${esc(sum)}</p><div class="btnrow"><button class="btn pri" data-xa="fpopen">Конструктор пола…</button></div></div>`;
}

/* ---------- editing ---------- */
/** The floor zone with the id, or undefined. */
const fpZoneById = id => S.ents.find(x => x.id === id && x.type === 'floorz');
/** Writes the parts of the zone (an undo step, a redraw), then refreshes the window. */
function fpEdit(e, f) {
  pushUndo();
  if (!e.parts) e.parts = { cuts: [], sets: [] };
  if (!e.parts.cuts) e.parts.cuts = [];
  if (!e.parts.sets) e.parts.sets = [];
  f(e.parts);
  changed();
  fpRender();
}
/** The set (settings) of region n: created at the seed point on the first write. */
function fpSetOf(e, n) {
  const R = fpRegions(e);
  const r = R && R.regs.find(q => q.n === n);
  if (!r) return null;
  if (r.set >= 0) return e.parts.sets[r.set];
  const s = { p: fpInner(r.pts) };
  e.parts.sets.push(s);
  return s;
}
/** Adds a drawn polyline as a cut of the zone. */
function fpAddCut(id, o) {
  const e = fpZoneById(id);
  if (!e || !o.pts || o.pts.length < 2) return;
  fpEdit(e, p => {
    p.cuts.push({
      pts: o.pts.map(q => P(q.x, q.y)),
      ...(o.b ? { b: o.b.slice() } : {}),
      ...(o.closed ? { closed: true } : {})
    });
  });
  fpState.cut = e.parts.cuts.length - 1;
}

/**
 * The drawing command of the constructor: PLINE with its own sink (every finished polyline is a cut of the zone and the command goes on with the
 * next one; Enter on an empty line ends it). `closed` — a closed outline (Enter closes it after three points).
 * @param {number} id id of the zone
 * @param {boolean} closed closed outline
 */
function mkFpDraw(id, closed) {
  let added = false,
    pc = 0,
    inner;
  const mk = () => {
    added = false;
    pc = 0;
    return uiHooks.mkPline({
      sink: o => {
        added = true;
        fpAddCut(id, o);
      }
    });
  };
  inner = mk();
  const after = r => {
    if (r === 'end' && added) {
      inner = mk();
      return undefined;
    }
    return r;
  };
  return {
    name: 'floorparts',
    base: () => inner.base(),
    prompt: () =>
      `Конструктор пола — ${closed ? 'замкнутый контур' : 'линия раздела'} (дуга — «Д», замкнуть — «З», привязки как на плане). ` +
      inner.prompt() +
      ' Enter на пустой — выход:',
    hasValue: () => inner.hasValue(),
    onValue: v => inner.onValue(v),
    onPoint(p) {
      pc++;
      return inner.onPoint(p);
    },
    onInput: s => after(inner.onInput(s)),
    onEnter() {
      if (closed && pc >= 3) return after(inner.onInput('з'));
      return after(inner.onEnter());
    },
    preview: c => inner.preview(c)
  };
}
/** The command that takes a point on the plan and gives it to `f` (the start of the layout, the choice of a region). */
function mkFpPick(prompt, f) {
  return {
    name: 'floorpick',
    prompt: () => prompt,
    onPoint(p) {
      f(p);
      return 'end';
    },
    onEnter: () => 'end'
  };
}

/* ---------- the window ---------- */
let FP_WIN = null;
/** A select of the constructor window as markup (data-fp = the field, the options escaped). */
const fpSel = (k, opts, v) =>
  `<select data-fp="${esc(k)}">${opts.map(([a, b]) => `<option value="${esc(String(a))}" ${String(a) === String(v) ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select>`;
/** A number input of the constructor window as markup (data-fp = the field). */
const fpNum = (k, v, ph = '', w = 70) =>
  `<input type="number" data-fp="${esc(k)}" value="${esc(v == null || v === '' ? '' : String(v))}" placeholder="${esc(ph)}" style="width:${Number(w)}px">`;

/** The markup of the constructor window: the tools, the parts, the settings of the selected part, the joints, the walls, the checks. */
function fpHtml(e) {
  const I = fpInfo(e);
  const regs = I ? I.R.regs : [];
  const cuts = e.parts ? e.parts.cuts || [] : [];
  let h = `<div class="fp-row"><button class="btn pri" data-fa="line" title="Линия раздела: полилиния с дугами, концы — к стене или к другой линии">+ Линия раздела</button><button class="btn" data-fa="loop" title="Замкнутый контур внутри зоны — отдельный участок">+ Замкнутый контур</button><button class="btn" data-fa="pick" title="Щёлкнуть по участку на плане">Выбрать участок</button></div>`;
  h += `<div class="hint">Чертится на плане теми же командами и привязками, что ПЛИНИЯ. ${regs.length ? `Участков: ${regs.length}.` : 'Начертите линию от стены до стены — зона разделится.'}</div>`;
  if (!regs.length) {
    h += `<div class="fp-row"><b>Участок 1</b> — вся зона (${fmtNum(Math.abs(polyArea(e.pts)) / 1e6, 2)} м²)</div>`;
    return h + fpChecksHtml(e);
  }
  h += `<h4>Участки</h4><div class="fp-regs">${regs
    .map(
      r =>
        `<button class="btn ${r.n === fpState.sel ? 'pri' : ''}" data-fa="reg" data-n="${Number(r.n)}">${Number(r.n)} · ${fmtNum(r.area / 1e6, 2)} м²</button>`
    )
    .join('')}</div>`;
  const rg = regs.find(r => r.n === fpState.sel) || regs[0];
  const z = I.Z[rg.n - 1],
    set = rg.set >= 0 ? e.parts.sets[rg.set] : null;
  const c = D.coverCfg(z),
    M = D.COVER_MAT[c.mat] || {};
  const matv = !set || (!set.cover && !set.layers) ? '' : set.self ? 'self' : (set.cover || {}).mat || '';
  h += `<div class="fp-form"><div class="fp-row"><b>Участок ${Number(rg.n)}</b></div>
  <div class="fp-row"><label>Покрытие ${fpSel('mat', [['', 'как у зоны'], ...Object.entries(D.COVER_MAT).map(([k, v]) => [k, v.n]), ['self', 'Наливной пол']], matv)}</label></div>`;
  if (c.on) {
    h += `<div class="fp-row"><label>Формат ${fpSel(
      'size',
      (M.sizes || [c.size]).map(s => [s, s.replace('x', '×')]),
      c.size
    )}</label><label>Раскладка ${fpSel(
      'pat',
      (M.pats || [c.pat]).map(k => [k, (uiHooks.floorCover || {}).COVER_PAT[k]]),
      c.pat
    )}</label></div>
    <div class="fp-row"><label>Направление, ° ${fpNum('ang', c.ang === 'auto' ? '' : c.ang, 'авто')}</label><label>Начало ${fpSel(
      'org',
      [
        ['center', 'от центра'],
        ['corner', 'от угла'],
        ['pt', 'от точки']
      ],
      c.org
    )}</label>${c.org === 'pt' ? '' : `<label>сдвиг ${fpNum('ox', c.ox || 0, '', 56)} ${fpNum('oy', c.oy || 0, '', 56)}</label>`}<button class="btn" data-fa="start" title="Щёлкнуть точку начала раскладки на плане">Точка начала</button></div>
    <div class="fp-row"><label>Шов, мм ${fpNum('joint', c.joint, '', 56)}</label><label>Зазор у стен, мм ${fpNum('gap', c.gap, '', 56)}</label></div>`;
  }
  const fin = (z.layers || []).filter(l => (D.FLK[l.k] || {}).fin || l.k === 'self').slice(-1)[0];
  h += `<div class="fp-row"><label>Отметка верха, мм ${fpNum('ffl', set && set.ffl != null ? set.ffl : '', String(+e.ffl || 0), 80)}</label><span class="hint">покрытие: ${fin ? esc(((D.FLK[fin.k] || {}).n || fin.k) + ' ' + fin.th + ' мм') : '—'}; верх участка ${Math.round(+z.ffl || 0)} мм</span></div></div>`;
  h += `<h4>Стыки (линии раздела)</h4>`;
  if (!cuts.length) h += '<div class="hint">Линий нет.</div>';
  cuts.forEach((ct, ci) => {
    const js = I.joints.filter(j => j.cut === ci);
    const kind = js.length ? js[0].kind : null;
    const j0 = ct.j || {};
    const K = FP_JOINT[kind || (j0.kind && j0.kind !== 'auto' ? j0.kind : 'none')] || {};
    h += `<div class="fp-cut ${ci === fpState.cut ? 'sel' : ''}" data-ci="${Number(ci)}"><div class="fp-row"><button class="btn ${ci === fpState.cut ? 'pri' : ''}" data-fa="cut" data-ci="${Number(ci)}">${Number(ci) + 1}</button><span class="hint">${fmtNum(fpCutLen(ct) / 1000, 2)} м${ct.closed ? ', замкнутая' : ''}${esc(js.length ? ', участки ' + js.map(j => j.a + '|' + j.b).join(', ') + (js[0].dz > 0.5 ? `, перепад ${Math.round(js[0].dz)} мм` : '') : ', не делит')}</span><button class="btn danger" data-fa="delcut" data-ci="${Number(ci)}" aria-label="Удалить линию">×</button></div>
    <div class="fp-row">${fpSel(
      'j.kind.' + ci,
      Object.entries(FP_JOINT).map(([k, v]) => [k, v.n + (k === 'auto' && kind ? ' → ' + FP_JOINT[kind].n : '')]),
      j0.kind || 'auto'
    )}</div>`;
    if (K.prof)
      h += `<div class="fp-row"><label>металл ${fpSel(
        'j.mat.' + ci,
        [
          ['', 'алюминий'],
          ['br', 'латунь']
        ],
        j0.mat || ''
      )}</label><label>хлыст, мм ${fpNum('j.bar.' + ci, j0.bar || '', 'уточнить', 70)}</label></div>`;
    else if (K.len)
      h += `<div class="fp-row"><label>ширина, мм ${fpNum('j.w.' + ci, j0.w || '', 'уточнить', 70)}</label></div>`;
    h += '</div>';
  });
  h += `<h4>Примыкание к стенам</h4><div class="fp-row"><label><input type="checkbox" data-fp="seal" ${e.parts.seal !== false ? 'checked' : ''}> герметик по периметру участков (без проёмов)</label></div><div class="hint">Зазор покрытия у стены — в параметрах участка; плинтус — отдельные элементы отделки на стенах (ПЛИНТУС, в т. ч. встраиваемый), в спецификации считаются ими.</div>`;
  return h + fpChecksHtml(e);
}
/** The markup of the checks of the parts of a zone. */
function fpChecksHtml(e) {
  const ch = fpChecks(e);
  return `<h4>Проверки</h4>${ch.length ? ch.map(([l, m]) => `<div class="hint ${esc(l)}">${esc(m)}</div>`).join('') : '<div class="hint">Замечаний нет.</div>'}`;
}
/** Redraws the window (after an edit). */
function fpRender() {
  if (!FP_WIN || FP_WIN.el.hidden) return;
  const e = fpZoneById(fpState.id);
  if (!e) return fpClose();
  FP_WIN.el.querySelector('.win-body, .fp-body').innerHTML = fpHtml(e);
}
/** Applies a value of the window to the zone. */
function fpApply(k, v, el) {
  const e = fpZoneById(fpState.id);
  if (!e) return;
  const [a, b, c] = k.split('.');
  if (k === 'seal') return fpEdit(e, p => (p.seal = el.checked));
  if (a === 'j') {
    const ci = +c;
    return fpEdit(e, p => {
      const ct = p.cuts[ci];
      if (!ct) return;
      const j = ct.j || (ct.j = {});
      if (b === 'kind') j.kind = v;
      else if (b === 'mat') j.mat = v || undefined;
      else if (+v > 0) j[b] = +v;
      else delete j[b];
    });
  }
  fpEdit(e, p => {
    const s = fpSetOf(e, fpState.sel);
    if (!s) return;
    if (k === 'mat') return D.setMat(e, s, v);
    if (k === 'ffl') {
      if (v === '' || !isFinite(+v)) delete s.ffl;
      else s.ffl = +v;
      return;
    }
    const cv = s.cover || (s.cover = {});
    if (k === 'ang') cv.ang = v === '' ? 'auto' : +v;
    else if (['ox', 'oy', 'joint', 'gap'].includes(k)) cv[k] = +v || 0;
    else cv[k] = v;
  });
}
/** Opens the constructor of a floor zone: the plan is fitted to the zone, the floating window and the drawing of the lines. */
export function fpOpen(e) {
  if (!e || e.type !== 'floorz') return;
  fpState.id = e.id;
  fpState.sel = 1;
  fpState.cut = -1;
  try {
    zoomToEnts([e]);
  } catch (err) {}
  FP_WIN = openWindow({
    id: 'fppop',
    title: 'Конструктор пола',
    sub: e.name || '',
    float: true,
    size: 's',
    cls: 'fpwin',
    body: '<div class="fp-body"></div>',
    onClose: () => {
      fpState.id = null;
      const c = commandsState.cmd;
      if (c && (c.name === 'floorparts' || c.name === 'floorpick')) endCmd();
      changed();
    }
  });
  const el = FP_WIN.el;
  el.querySelector('.fp-body').parentElement.addEventListener('change', ev => {
    const t = ev.target.closest && ev.target.closest('[data-fp]');
    if (t) fpApply(t.dataset.fp, t.value, t);
  });
  el.addEventListener('click', ev => {
    const b = ev.target.closest && ev.target.closest('[data-fa]');
    if (!b) return;
    const z = fpZoneById(fpState.id);
    if (!z) return;
    const a = b.dataset.fa;
    if (a === 'line' || a === 'loop') startCmd('floorparts', mkFpDraw(z.id, a === 'loop'));
    else if (a === 'pick')
      startCmd(
        'floorpick',
        mkFpPick('Конструктор пола: щёлкните по участку:', p => {
          const R = fpRegions(fpZoneById(fpState.id));
          const r = R && R.regs.find(q => inPoly(p, q.pts));
          if (r) fpState.sel = r.n;
          fpRender();
          changed();
        })
      );
    else if (a === 'reg') {
      fpState.sel = +b.dataset.n;
      fpRender();
      changed();
    } else if (a === 'cut') {
      fpState.cut = fpState.cut === +b.dataset.ci ? -1 : +b.dataset.ci;
      fpRender();
      changed();
    } else if (a === 'delcut') {
      fpState.cut = -1;
      fpEdit(z, p => p.cuts.splice(+b.dataset.ci, 1));
    } else if (a === 'start')
      startCmd(
        'floorpick',
        mkFpPick('Начало раскладки участка: щёлкните точку (привязки работают):', p => {
          const z2 = fpZoneById(fpState.id);
          if (!z2) return;
          fpEdit(z2, () => {
            const s = fpSetOf(z2, fpState.sel);
            if (!s) return;
            s.cover = { ...(s.cover || {}), org: 'pt', px: Math.round(p.x), py: Math.round(p.y), anc: 'joint' };
          });
        })
      );
  });
  fpRender();
  changed();
}
/** Closes the window of the constructor. */
function fpClose() {
  if (FP_WIN) FP_WIN.el.hidden = true;
  fpState.id = null;
}

/**
 * The command ПОЛКОНСТР: opens the constructor of the selected floor zone, or of the zone under the click.
 * @returns {object} command
 */
export function mkFloorParts() {
  const cur = S.ents.filter(x => S.sel.has(x.id) && x.type === 'floorz')[0];
  // a selected zone opens at once (the command ends, the window stays)
  if (cur)
    setTimeout(() => {
      endCmd();
      fpOpen(cur);
    }, 0);
  return {
    name: 'floorpick',
    prompt: () => 'Конструктор пола: щёлкните внутри зоны пола:',
    onPoint(p) {
      const z = D.zoneAt(p);
      if (!z) {
        log('Здесь нет зоны пола — создайте её командой ПОЛ', true);
        return;
      }
      setTimeout(() => fpOpen(z), 0);
      return 'end';
    },
    onEnter: () => 'end'
  };
}
