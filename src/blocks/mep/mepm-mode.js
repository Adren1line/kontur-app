/**
 * blocks/mep/mepm-mode
 *
 * The MEP mode as a state of the main 3D scene: the entry (the command «МЕП», «Открыть в MEP» of an assembly, «Собрать отсюда» of a fixture or a riser)
 * and the exit («Готово», Esc without an active command, the switch «Архитектура»), what is shown (the house is dimmed by the network view; the presets
 * «Только система / Система + приборы / Все системы / С конструкциями» through the hook uiHooks.v3Look of the 3D view), the cut of the view by the room,
 * the level or the house (uiHooks.v3Clip, V3.lvMode), the pointer and the keys of the 3D window while the mode is on (uiHooks.v3Tap / v3Hover / v3Dbl),
 * the variants «авто / вручную» and «Открыть автотрассу в MEP» (asmVariantSet: one undo step). The state of the mode is not written to the document;
 * the generators of the auto routes do not run while the mode is on (asmAutoBlock asks the hook uiHooks.mepOn).
 */
import { bus } from '../../core/bus.js';
import { S, documentState, uiHooks } from '../../core/document.js';
import { $ } from '../../core/env.js';
import { P } from '../../core/geom.js';
import { afterChange, afterRestore, undoBack, undoJoin } from '../../core/history.js';
import { selSet } from '../../core/model-api.js';
import { query } from '../../core/query.js';
import { NV, XT } from '../../core/xt.js';
import { asmNew, asmSys, asmVariantOf, asmVariantSet } from '../assembly/index.js';
import { byId, lvShow3D, roomAt } from '../building/index.js';
import { defineTools } from '../commands/index.js';
import { entPorts } from '../routing/index.js';
import { log } from '../uikit/index.js';
import { V3, applyClip, applySel3D, req3, sceneState, setNV, setView, sync3D, tqWatch } from '../view3d/index.js';
import { MEPM, mepmAsm, mepmSys } from './mepm-core.js';
import { MEPC, MEPED, mepmCmd, mepmPlanePick, mepmRefresh, mepmSkStop } from './mepm-ed.js';
import {
  MEPR,
  mepmRiser,
  mepmRiserDragOn,
  mepmRiserDragStop,
  mepmRiserLeave,
  mepmRiserNudge,
  mepmRiserPipeAt,
  mepmRiserStep,
  mepmRiserTake,
  mepmRiserTap,
  mepmRiserWhole
} from './mepm-riser.js';
import { MEP_SKETCH, MSK, skCanvas, skDragOn, skReset, skSelect, skTap } from './mepm-sketch-ed.js';
import { pairShown } from './mepm-sketch-pair.js';
import { MEPACT, mepmPalToggle, mepmUIOff, mepmUIOn } from './mepm-ui.js';
import { MEPV, mepmDraw, mepmOverlayOff, mepmOverlayOn, mepmXPortAt } from './mepm-view.js';

/** The layers of the structures the preset «С конструкциями» shows denser (the layer of the type record). */
const MEP_STRUCT = new Set(['Стены', 'Перекрытия', 'Колонны', 'Балки']);
let denseM = null;
/** The material of the structures in the preset «С конструкциями»: denser than the ghost of the network view. */
function denseMat() {
  if (!denseM)
    denseM = new THREE.MeshStandardMaterial({
      color: 0x9aa3ad,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      side: THREE.DoubleSide
    });
  return denseM;
}
/** The assemblies of a system on the current level. */
const asmsOf = sysId => query('asm', e => e.sys === sysId);
/** What the mode opens for the element e: 'asm' — an assembly («Открыть в MEP»), 'port' — an element with ports of a system («Собрать отсюда»), '' — nothing. */
export function mepmCanOpen(e) {
  if (!e) return '';
  if (e.parts && e.links && asmSys(e.sys)) return 'asm';
  const Y = asmSys(MEPM.sysId);
  try {
    return Y && entPorts(e).some(w => (w.s || w.k) === Y.med) ? 'port' : '';
  } catch (err) {
    return '';
  }
}
/** Enters the mode for the element e: its assembly is opened, or the assembly is started from its port. */
export function mepmEnterFor(e) {
  const k = mepmCanOpen(e);
  if (k === 'asm') return mepmEnter({ asm: e.id });
  if (k === 'port') {
    mepmEnter({});
    log('Собрать отсюда: выберите деталь в палитре и щёлкните по выпуску объекта (квадрат)');
  }
}
/** The box of the cut by the room of the assembly (the level): { x0, y0, x1, y1 } with a margin, or null. */
function roomBox() {
  const e = mepmAsm();
  let c = e ? e.p : null;
  if (!c && MEPV.xports.length) c = P(MEPV.xports[0].pw[0], MEPV.xports[0].pw[1]);
  if (!c) return null;
  let poly = null;
  try {
    const r = roomAt(c);
    poly = r && r.poly;
  } catch (err) {
    poly = null;
  }
  const pts = poly && poly.length > 2 ? poly : null;
  if (!pts) return { x0: c.x - 2500, y0: c.y - 2500, x1: c.x + 2500, y1: c.y + 2500 };
  const xs = pts.map(p => (p.x != null ? p.x : p[0])),
    ys = pts.map(p => (p.y != null ? p.y : p[1]));
  const m = 450;
  return { x0: Math.min(...xs) - m, y0: Math.min(...ys) - m, x1: Math.max(...xs) + m, y1: Math.max(...ys) + m };
}
/** The dragging of the vertices of a sketch is wired to the 3D window once (skDragOn). */
let skDragged = false;
/** Sets what is shown: 'sys' | 'fix' | 'all' | 'str'. */
export function mepmShow(v) {
  MEPM.show = v;
  if (!MEPM.on) return;
  applySel3D();
  req3();
}
/** Sets the cut of the view: 'room' | 'level' | 'house'. */
export function mepmScope(v) {
  MEPM.scope = v;
  if (!MEPM.on) return;
  MEPM.box = v === 'room' ? roomBox() : null;
  const lm = v === 'house' ? 'all' : 'cur';
  if (V3.lvMode !== lm) {
    V3.lvMode = lm;
    // the levels are built: only shown or hidden (a forced build of the whole scene was a pause of seconds on a house)
    if (!lvShow3D()) sync3D();
    applySel3D();
  }
  applyClip();
  req3();
}
/**
 * Enters the MEP mode. o: { asm (the id of an assembly to open), sys (the id of a system), name (the name of a new assembly) }. Without o.asm the only
 * assembly of the system on the level is opened; with none the first part starts a new one.
 */
export function mepmEnter(o = {}) {
  if (MEPM.on) {
    if (o.asm != null && o.asm !== MEPM.asm) {
      MEPM.asm = o.asm;
      MEPM.ed.sel = [];
      MEPM.port = null;
      mepmRefresh();
    }
    return true;
  }
  const picked =
    o.asm != null ? byId(o.asm) : [...S.sel].map(id => byId(id)).find(e => e && e.parts && e.links && asmSys(e.sys));
  if (picked && asmSys(picked.sys)) MEPM.sysId = picked.sys;
  else if (o.sys && asmSys(o.sys)) MEPM.sysId = o.sys;
  const Y = asmSys(MEPM.sysId);
  if (!Y) {
    log('MEP-режим: система не найдена', true);
    return false;
  }
  if (sceneState.viewMode !== '3d') setView('3d');
  if (!V3.inited) {
    log('MEP-режим работает в 3D-виде: откройте 3D', true);
    return false;
  }
  const all = asmsOf(MEPM.sysId);
  MEPM.saved = { nv: NV.on, lvMode: V3.lvMode, sel: [...S.sel] };
  MEPM.on = true;
  MEPM.ro = document.documentElement.dataset.form === 'phone';
  MEPM.asm = picked ? picked.id : all.length === 1 ? all[0].id : null;
  MEPM.name = o.name || `${Y.n.split(' ')[0]} · сборка ${all.length + (picked || all.length === 1 ? 0 : 1)}`;
  MEPM.port = null;
  MEPM.offer = null;
  Object.assign(MEPM.ed, { sel: [], tool: null, lock: null, hov: null, cur: null, ghost: null, tab: 0 });
  selSet([]);
  document.documentElement.dataset.mep = MEPM.ro ? 'ro' : '1';
  if (!NV.on) setNV(true);
  skReset();
  if (!skDragged && skCanvas()) {
    skDragged = true;
    skDragOn(skCanvas());
    mepmRiserDragOn(skCanvas(), ev => uiHooks.v3Tap(ev));
  }
  mepmUIOn();
  mepmOverlayOn();
  mepmRefresh();
  mepmScope(MEPM.scope);
  applySel3D();
  MEPED.tool(null);
  bus.emit('mep:mode', { on: true });
  log(
    MEPM.ro
      ? 'MEP-режим: просмотр сборки (правка — на компьютере)'
      : 'MEP-режим: ручная сборка системы. Автотрассировка в режиме не работает. Esc или «Готово» — выход'
  );
  return true;
}
/** Leaves the MEP mode: the view comes back as it was, the assembly is selected as one object of the project. */
export function mepmExit() {
  if (!MEPM.on) return;
  const e = mepmAsm();
  MEPM.ed.tool = null;
  MEPM.ed.ghost = null;
  MEPM.offer = null;
  MEPM.on = false;
  MEPM.box = null;
  mepmOverlayOff();
  mepmUIOff();
  delete document.documentElement.dataset.mep;
  const sv = MEPM.saved || {};
  if (V3.lvMode !== sv.lvMode) {
    V3.lvMode = sv.lvMode;
    if (!lvShow3D()) sync3D();
  }
  if (NV.on !== !!sv.nv) setNV(!!sv.nv);
  selSet(e ? [e.id] : []);
  applyClip();
  applySel3D();
  if (uiHooks.redraw) uiHooks.redraw();
  // the quality the camera asks for now (held while the mode was on)
  tqWatch();
  req3();
  bus.emit('mep:mode', { on: false });
  if (e) log(`MEP-режим закрыт: «${e.name}» — единая сборка (${e.parts.length} деталей)`);
}
/** Switches the variant of the system of the mode on the level: 'auto' — the auto route (the mode is left: it is a manual one), 'man' — the assembly. */
export function mepmVariant(v) {
  const Y = mepmSys();
  if (!Y || !Y.var || MEPM.ro) return;
  if (asmVariantOf(Y.var) === v) return;
  const r = asmVariantSet(Y.var, v);
  if (!r.ok) return log(r.msg || 'Вариант не переключён', true);
  log(
    v === 'auto'
      ? `Вариант «авто»: автотрасса возвращена (${r.back}), ручная сборка убрана в память проекта (${r.out})`
      : `Вариант «вручную»: ручная сборка возвращена (${r.back}), автотрасса убрана в память проекта (${r.out})`
  );
  if (v === 'auto') return mepmExit();
  const all = asmsOf(MEPM.sysId);
  MEPM.asm = all.length ? all[0].id : null;
  mepmRefresh();
}
/**
 * «Открыть автотрассу в MEP»: the auto route of the system on the level becomes an assembly — its pieces and fittings become parts at their places — and
 * the manual variant becomes active; the auto route is kept aside in the project (one undo step, asmVariantSet).
 * An auto route of another series than the series of the assembly (the old projects and the demo projects keep the typical parts «ПП») is first laid
 * again of the series of the assembly — after a question (o.convert: true answers it, false refuses); the change of the series, the new route and the
 * opening are one undo step, the route kept aside is the new one.
 * @param {{convert?: boolean}} [o]
 * @returns {{parts:number, links:number, docks:number, clamps:number, open:number, converted?:boolean}|null|undefined}
 */
export function mepmFromAuto(o = {}) {
  const Y = mepmSys();
  if (!Y || !Y.var || !Y.fromAuto || MEPM.ro) return null;
  if (asmVariantOf(Y.var) !== 'auto')
    return log('Активен ручной вариант: автотрасса уже убрана в память проекта', true);
  let pipes = Y.autoEnts();
  if (!pipes.length) return log('На этом этаже нет автотрассы этой системы', true);
  const depth = documentState.undoS.length;
  const foreign = Y.autoForeign ? Y.autoForeign(pipes) : null;
  if (foreign) {
    if (!Y.autoConvert)
      return log(
        `Автотрасса этажа не из серии «${Y.ser || Y.n}» — её детали программа не знает. Соберите узел вручную`,
        true
      );
    const yes =
      o.convert != null
        ? !!o.convert
        : typeof confirm !== 'function' ||
          confirm(
            `Автотрасса этажа — серия «${foreign.n}», а сборка в MEP — «${Y.ser || Y.n}».\n\n` +
              'Перевести трассу на серию сборки и открыть её? Стояк этажа получит эту серию, трасса будет проложена заново её деталями ' +
              '(длины труб и фитинги изменятся). Всё вместе отменяется одним шагом (Ctrl+Z).'
          );
    if (!yes) return log('Автотрасса не открыта: перевод серии отменён', true);
    const c = Y.autoConvert();
    if (!c.ok) {
      undoBack(depth);
      mepmRefresh();
      return log(`Автотрасса не переведена на серию «${Y.ser || Y.n}»: ${c.msg}`, true);
    }
    pipes = Y.autoEnts();
  }
  // the parts are made while the auto route is still in the document
  const p0 = pipes[0].pts ? pipes[0].pts[0] : P(0, 0);
  const a = asmNew(MEPM.sysId, { name: `${Y.n.split(' ')[0]} · из автотрассы`, p: P(p0.x, p0.y), z: 0 });
  const st = Y.fromAuto(a, pipes);
  const fail = msg => {
    undoBack(depth);
    mepmRefresh();
    return log(msg, true);
  };
  if (!a.parts.length)
    return fail(
      `Автотрасса этажа не из серии «${Y.ser || Y.n}» — её детали программа не знает. Смените серию труб на серию стояка или соберите узел вручную`
    );
  if (Y.settle) Y.settle(a);
  // a system of several media (the water: ХВС, ГВС, recirculation) gives the assemblies of the other media of the route too (st.more)
  const r = asmVariantSet(Y.var, 'man', { make: () => [a, ...((st && st.more) || [])] });
  if (!r.ok) return fail(r.msg || 'Автотрасса не открыта');
  undoJoin(depth);
  MEPM.asm = a && a.id != null ? a.id : null;
  MEPM.ed.sel = [];
  mepmRefresh();
  log(
    (foreign ? `Трасса переведена на серию «${Y.ser || Y.n}» и открыта в MEP` : 'Автотрасса открыта в MEP') +
      `: деталей ${st.parts}, соединений ${st.links}, стыковок ${st.docks}` +
      (st.open ? `; открытых портов ${st.open} — проверьте их` : '') +
      '. Автотрасса хранится в проекте: переключатель «Авто / Вручную»'
  );
  return foreign ? { ...st, converted: true } : st;
}
/**
 * Switches the system the mode assembles (the choice in the bar: «Канализация», «ХВС TECEflex», «ГВС PPR» …): the assembly of that system on the level is
 * opened (the only one), or the first part starts a new one; the DN of the palette becomes one the series has.
 * @param {string} id the id of a registered system (asmSys)
 */
export function mepmSystem(id) {
  const Y = asmSys(id);
  if (!Y || !MEPM.on || id === MEPM.sysId) return;
  MEPM.sysId = id;
  const all = asmsOf(id);
  MEPM.asm = all.length === 1 ? all[0].id : null;
  MEPM.name = `${Y.n.split(' ')[0]} · сборка ${all.length + (all.length === 1 ? 0 : 1)}`;
  MEPM.port = null;
  MEPM.offer = null;
  Object.assign(MEPM.ed, { sel: [], tool: null, lock: null, hov: null, cur: null, ghost: null, tab: 0 });
  skReset();
  mepmUIOn();
  mepmRefresh();
  applySel3D();
  log(`MEP-режим: система «${Y.n}»`);
}
Object.assign(MEPACT, {
  system: mepmSystem,
  exit: mepmExit,
  show: mepmShow,
  scope: mepmScope,
  variant: mepmVariant,
  fromAuto: mepmFromAuto
});

/* ---- the hooks of the 3D view ---- */
/** The ids of the elements that have ports of the system (fixtures, risers): shown by the preset «Система + приборы». */
const portEnts = () => new Set(MEPV.xports.map(x => x.ent));
let pe = { ver: -1, n: -1, ids: new Set() };
uiHooks.v3Look = en => {
  if (!MEPM.on) return null;
  if (en.id === MEPM.asm) return 'solid';
  // the other thread of a pair is seen with the one that is edited
  if (en.parts && en.links && pairShown(MEPM.sysId).includes(en.id)) return 'solid';
  // while a riser is edited its branches are seen: they follow it
  if (en.parts && en.links && en.sys === MEPM.sysId && mepmRiser()) return 'solid';
  if (pe.ver !== documentState.docVer || pe.n !== MEPV.xports.length)
    pe = { ver: documentState.docVer, n: MEPV.xports.length, ids: portEnts() };
  const X = XT[en.type];
  const net = X && X.net ? (typeof X.net === 'function' ? X.net(en) : X.net) : null;
  const show = MEPM.show;
  if (pe.ids.has(en.id)) return show === 'sys' ? 'ghost' : 'solid';
  if (net != null) return show === 'all' ? 'solid' : show === 'sys' ? 'hide' : 'ghost';
  if (show === 'str' && X && MEP_STRUCT.has(X.layer)) return denseMat();
  return null;
};
uiHooks.v3Clip = () => {
  const b = MEPM.on && MEPM.scope === 'room' ? MEPM.box : null;
  return b
    ? [
        [1, 0, 0, -b.x0],
        [-1, 0, 0, b.x1],
        [0, 1, 0, -b.y0],
        [0, -1, 0, b.y1]
      ]
    : [];
};
/** The quality of the curved surfaces stays while the mode is on (view3d/quality.js tqWatch): a zoom to a part must not rebuild the whole level. */
uiHooks.tqHold = () => MEPM.on;
/** The generators of the auto routes ask it: the reason they do not run while the mode is on. */
uiHooks.mepOn = () =>
  MEPM.on
    ? 'MEP-режим — ручной: автотрассировка в нём не работает. Выйдите из режима («Готово»), чтобы развести автоматически'
    : '';
uiHooks.v3Tap = ev => {
  if (!MEPM.on) return false;
  const st = MEPM.ed;
  // the working plane being picked takes the click (a wall, two points on the floor)
  if (!MEPM.ro && mepmPlanePick(ev)) return true;
  const riser = MEPM.ro ? null : mepmRiser();
  // a vertex or a segment of the sketch (a part of the assembly under the cursor goes before a segment)
  if (!st.tool && !MEPM.ro && !MEPED.portAt(ev) && skTap(ev, !!(MEPED.V.pick(ev) || mepmRiserPipeAt(ev)))) {
    if (st.sel.length) MEPED.select([]);
    return true;
  }
  if (!st.tool) {
    // a click on a free port makes it the active one; on a port of a fixture — a hint how to start from it
    const q = MEPED.portAt(ev);
    if (q && q.state === 'free' && !MEPM.ro && !riser) {
      MEPM.port = { part: q.part, port: q.port };
      MEPED.select([q.part]);
      return true;
    }
    const xp = !q && !MEPM.ro && !riser ? mepmXPortAt(ev) : null;
    if (xp) {
      // the branch of a riser: the riser itself is taken
      mepmRiserTake(xp.ent);
      log(`${xp.n}: выберите деталь в палитре или «Труба» — сборка пойдёт от этого порта`);
      return true;
    }
  }
  if (MEPM.ro && st.tool) st.tool = null;
  // a riser is taken whole, then by its parts (mepm-riser.js)
  if (mepmRiserTap(ev)) return true;
  MEPED.click(ev);
  return true;
};
uiHooks.v3Hover = ev => {
  if (!MEPM.on) return false;
  const T = MEPM.ed.tool;
  const h = MEPED.hover(ev);
  if (!T) {
    // without a command: the name of the port of a fixture or of the riser under the cursor
    const xp = mepmXPortAt(ev);
    const r = V3.r.domElement.getBoundingClientRect();
    MEPV.tip = xp ? `${xp.n}${xp.pd ? ' Ø' + xp.pd : ''}${xp.used ? ' · состыкован' : ''}` : '';
    MEPV.tipAt = xp ? { x: ev.clientX - r.left, y: ev.clientY - r.top, ok: true } : null;
  }
  V3.r.domElement.style.cursor = T ? 'crosshair' : h ? 'pointer' : '';
  mepmDraw();
  return true;
};
uiHooks.v3Dbl = ev => {
  if (!MEPM.on) return false;
  if (MEPM.ed.tool) {
    if (MEPM.ed.tool.k === 'sketch') MEP_SKETCH.dbl(MEPM.ed.tool);
    return true;
  }
  const id = MEPED.V.pick(ev);
  const e = mepmAsm();
  if (id && e) MEPED.select(MEPED.V.group(e, id));
  return true;
};
/** The keys of the mode from the whole page (capture): Esc steps the command back, then leaves the mode; B folds the palette; В (D) — «Выставить»; the keys of the editor do not reach the command line. */
function mepmKey(ev) {
  if (!MEPM.on) return;
  const t = ev.target || {};
  const field = /INPUT|SELECT|TEXTAREA/.test(t.tagName || '') || t.isContentEditable;
  // the command line of the program keeps the focus: while it is empty the keys belong to the mode
  const cin = field && t.id === 'cin' && !t.value;
  if (field && !cin) return;
  if ([...document.querySelectorAll('.modal')].some(m => !m.hidden && m.id !== 'busy')) return;
  const eat = () => {
    ev.preventDefault();
    ev.stopImmediatePropagation();
  };
  if (ev.key === 'Escape') {
    eat();
    if (mepmSkStop() || mepmRiserDragStop()) return;
    // from a part of a riser back to the whole of it, then the riser is let go
    if (!MEPM.ed.tool && mepmRiser() && MEPM.ed.sel.length) {
      const id = MEPM.asm;
      if (mepmRiserWhole() || MEPM.ro) mepmRiserLeave();
      else mepmRiserTake(id);
      return;
    }
    if (!MEPM.ed.tool && !MEPM.ed.sel.length && MSK.sel) return skSelect(null);
    if (!MEPED.esc()) mepmExit();
    return;
  }
  if (MEPM.ro) return;
  const st = MEPM.ed;
  const K = {
    key: ev.key,
    shiftKey: ev.shiftKey,
    ctrlKey: ev.ctrlKey,
    metaKey: ev.metaKey,
    target: {},
    preventDefault() {}
  };
  if (ev.ctrlKey || ev.metaKey) {
    if (/^[aфAФ]$/.test(ev.key)) {
      eat();
      MEPED.key(K);
    }
    return;
  }
  // П — the next working plane (the floor, a wall, the axis of the riser, two points)
  if (/^[pPзЗ]$/.test(ev.key)) {
    eat();
    mepmCmd('wp');
    return;
  }
  // B — fold / unfold the palette of the series («библиотека»; the Russian layout: И)
  if (/^[bBиИ]$/.test(ev.key) && !ev.altKey) {
    eat();
    mepmPalToggle();
    return;
  }
  // В (D on the Latin layout) — «Выставить»: two ports brought together by the chain between them
  if (/^[dDвВ]$/.test(ev.key) && !ev.altKey) {
    eat();
    mepmCmd('align');
    return;
  }
  if (!st.tool && !st.sel.length && MSK.sel && /^(Delete|Backspace)$/.test(ev.key)) {
    eat();
    mepmCmd('skdel');
    return;
  }
  if (!st.tool && !st.sel.length) return;
  // the arrows move a riser by its step (Shift — by a tenth of it), a tee, an end — up and down
  const ar =
    !st.tool && mepmRiser() && { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[ev.key];
  if (ar) {
    eat();
    const k = ev.shiftKey ? 0.1 : 1;
    if (mepmRiserWhole()) mepmRiserStep(ar[0], ar[1], k);
    else if (ar[1]) mepmRiserNudge(st.sel[0], ar[1] * MEPR.step * k);
    return;
  }
  if (/^(Tab|Delete|Backspace|Enter|[rRкКxXчЧyYнНzZяЯqQйЙwWцЦfFаАlLдД0-9.,-])$/.test(ev.key)) {
    eat();
    MEPED.key(K);
  }
}
/** After the document changed by something else than the mode (undo, redo, a change of the level): the mode re-reads its assembly. */
function mepmDocChanged() {
  if (!MEPM.on || documentState.docVer === MEPC.ver) return;
  Promise.resolve().then(() => {
    if (MEPM.on && documentState.docVer !== MEPC.ver) mepmRefresh();
  });
}
afterChange(mepmDocChanged, 90);
afterRestore(mepmDocChanged, 90);
bus.on('mep:open', o => mepmEnter(o || {}));

defineTools({
  mep: {
    command: {
      t: 'МЕП',
      m: () => {
        if (MEPM.on) mepmExit();
        else mepmEnter({});
        return null;
      },
      a: ['mep', 'мэп', 'инженерка', 'сборка']
    }
  },
  mepriser: {
    command: {
      t: 'СТОЯК',
      m: () => {
        mepmRiserStart();
        return null;
      },
      a: ['riser', 'стояк', 'стояккан', 'стоякканализации', 'riserk']
    },
    title: 'Стояк канализации POLO-KAL NG через этажи: тройники, ревизии, отверстия, связи этажей · СТОЯК',
    icon: '<path d="M10 2v16"/><circle cx="10" cy="10" r="3"/><path d="M10 7h4M10 13h-4"/>',
    help: 'Стояк канализации: MEP-режим, точка на полу, затем этажи «с … по …» или отметки низа и верха (Enter — этот этаж). Тройники, ревизии, хомуты, отверстия в плитах и связи этажей ставятся сами.'
  }
});
/** The command «Стояк»: the MEP mode of the sewer (entered when it is off) with the command «riser» armed. */
function mepmRiserStart() {
  if (!MEPM.on) mepmEnter({ sys: 'polokal' });
  if (!MEPM.on || MEPM.ro) return;
  mepmCmd('riser');
}

/** Wires the mode to the page: the keys and the switch «Архитектура / Инженерия (MEP)» of the header. Called once by app/boot.js. */
export function initMepMode() {
  document.addEventListener('keydown', mepmKey, true);
  const b = $('#bMepMode');
  if (b) b.onclick = () => (MEPM.on ? mepmExit() : mepmEnter({}));
  bus.on('mep:mode', o => {
    const x = $('#bMepMode');
    if (x) {
      x.classList.toggle('on', !!o.on);
      x.setAttribute('aria-pressed', o.on ? 'true' : 'false');
    }
  });
}
