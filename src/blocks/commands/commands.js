/**
 * commands/commands.js
 *
 * Command engine: the command table CMDS of the core tools, command start/finish, point input, core commands
 * (line, rect, wall, device, wire, duct, opening, slab, insert, move, rotate, erase…).
 */
import { S, ensureLayer, pickable, view, visible } from '../../core/document.js';
import { mapEnt, mapOffGroup } from '../../core/entity-geometry.js';
import { D2R, TFONT, cin, ctx } from '../../core/env.js';
import { P, add, ang, clamp, cross, dist, dot, fmt, len, mid, mul, nrm, rotP, segPt, sub } from '../../core/geom.js';
import { addEnt, changed, eraseIds, pushUndo, redo, undo } from '../../core/history.js';
import { entsPush, newId, selClear } from '../../core/model-api.js';
import { query } from '../../core/query.js';
import { entBad, ptSane } from '../../core/sanity.js';
import { XT } from '../../core/xt.js';
import { openCatalog } from '../../ui/catalog.js';
import { refreshPrompt } from '../../ui/command-line.js';
import { openMEP } from '../../ui/mep-dialog.js';
import { openProfiles } from '../../ui/profiles-dialog.js';
import { updateProps } from '../../ui/properties.js';
import { GRP, noteRun } from '../../ui/tool-groups.js';
import { syncTools } from '../../ui/toolbar.js';
import { openWT } from '../../ui/wall-types-dialog.js';
import {
  WALL_PRESETS,
  WLOC,
  WLOC_SHORT,
  arcOf,
  arcPt,
  autoJoinEnd,
  byId,
  ceilSlabTop,
  computeType,
  defDoorCfg,
  defFin,
  defWinCfg,
  lineX,
  locOffT,
  lvCur,
  placeOnCol,
  presetLabel,
  presetType,
  roomPolyAt,
  sagittaOfR,
  sagittaThrough,
  setCurWt,
  slabOutline,
  wArcTan,
  wallInfo,
  wallsFootprint,
  winAluCfg,
  wtQuickMenu
} from '../building/index.js';
import { ASSETS } from '../catalog/index.js';
import { DYN, dynPt, mkArc, mkPline, mkText } from '../drafting/index.js';
import {
  DEF_MODS,
  isLight,
  isSwitch,
  jbPortAt,
  keyConnected,
  nearestSwitch,
  nearestWallFace,
  newBlk,
  switchKeys,
  wireKeyOptions
} from '../electrical/index.js';
import { panelPortAt } from '../electrical/panel-entries.js';
import { mkFinish } from '../finishes/index.js';
import { PVC_MAT, PVC_SIZES, ductLib, ductSnapTurn, spigotAt } from '../hvac/index.js';
import { pickFile } from '../io/index.js';
import { bundleSnap, snapPipes } from '../plumbing/index.js';
import {
  CABLES,
  DEVK,
  DUCT_MATS,
  FAMS,
  METHODS,
  devAt,
  ensureGroup,
  groupOf,
  methodZ,
  relinkWires,
  secParse,
  secTxt
} from '../routing/index.js';
import { log } from '../uikit/index.js';
import {
  acqTimer,
  dirty,
  drawDev,
  drawDuct,
  drawEnt,
  drawOpening,
  drawWallDetail,
  drawWire,
  ghostSeg,
  pickAt,
  pickingState,
  seg,
  snappingState,
  w2s,
  zoomExtents
} from '../view2d/index.js';
import { V3, W3, clear3pick, sceneState, setView } from '../view3d/index.js';

/* commands */
export let lastCmd = null;
export const kw = (s, ...words) => {
  s = s.trim().toLowerCase();
  return words.some(w => s === w.toLowerCase());
};
/** Mutable state of this module that other modules read or change. */
export const commandsState = {
  cmd: null,
  ovr: null,
  tmp: null
};
export const wantsPoint = () =>
  !!(commandsState.cmd && !commandsState.cmd.selecting && !commandsState.cmd.pan && commandsState.cmd.onPoint);
export const selEnts = () => S.ents.filter(e => S.sel.has(e.id));
export const getBase = () => {
  if (commandsState.tmp && commandsState.tmp.k === 'from' && commandsState.tmp.base) return commandsState.tmp.base;
  return commandsState.cmd && commandsState.cmd.base ? commandsState.cmd.base() : null;
};

function mkLine() {
  const pts = [];
  return {
    name: 'line',
    base: () => pts[pts.length - 1],
    prompt: () =>
      !pts.length
        ? 'Первая точка:'
        : pts.length < 3
          ? 'Следующая точка или [Отменить]:'
          : 'Следующая точка или [Замкнуть/Отменить]:',
    onPoint(p) {
      if (pts.length && dist(p, pts[pts.length - 1]) < 1e-9) return;
      if (pts.length) addEnt({ type: 'line', a: pts[pts.length - 1], b: p });
      pts.push(p);
    },
    onInput(s) {
      if (kw(s, 'з', 'замкнуть', 'c', 'close') && pts.length >= 3) {
        addEnt({ type: 'line', a: pts[pts.length - 1], b: pts[0] });
        return 'end';
      }
      if (kw(s, 'о', 'отменить', 'u', 'undo') && pts.length) {
        if (pts.length > 1) undo();
        pts.pop();
        return true;
      }
      return false;
    },
    onEnter: () => 'end',
    preview(cur) {
      if (pts.length) ghostSeg(pts[pts.length - 1], cur);
    }
  };
}
function mkRect() {
  let c1 = null;
  return {
    name: 'rect',
    base: () => c1,
    prompt: () => (!c1 ? 'Первый угол:' : 'Второй угол (например, @1800,900):'),
    onPoint(p) {
      if (!c1) {
        c1 = p;
        return;
      }
      if (Math.abs(p.x - c1.x) < 1e-9 || Math.abs(p.y - c1.y) < 1e-9) return;
      addEnt({ type: 'pline', closed: true, pts: [c1, P(p.x, c1.y), p, P(c1.x, p.y)] });
      return 'end';
    },
    onEnter: () => 'end',
    preview(cur) {
      if (c1) drawEnt({ type: 'pline', closed: true, pts: [c1, P(cur.x, c1.y), cur, P(c1.x, cur.y)] }, 'ghost');
    }
  };
}
function mkCircle() {
  let c = null,
    diam = false;
  return {
    name: 'circle',
    base: () => c,
    prompt: () => (!c ? 'Центр круга:' : diam ? 'Диаметр:' : 'Радиус или [Диаметр]:'),
    onPoint(p) {
      if (!c) {
        c = p;
        return;
      }
      const r = dist(c, p) / (diam ? 2 : 1);
      if (r > 0) {
        addEnt({ type: 'circle', c, r });
        return 'end';
      }
    },
    hasValue: () => !!c,
    onValue(v) {
      const r = diam ? v / 2 : v;
      if (r > 0) {
        addEnt({ type: 'circle', c, r });
        return 'end';
      }
    },
    onInput(s) {
      if (c && kw(s, 'д', 'диаметр', 'd')) {
        diam = true;
        return true;
      }
      return false;
    },
    onEnter: () => 'end',
    preview(cur) {
      if (c) {
        drawEnt({ type: 'circle', c, r: dist(c, cur) / (diam ? 2 : 1) }, 'ghost');
        ghostSeg(c, cur);
      }
    }
  };
}
function mkDim() {
  const pts = [];
  return {
    name: 'dim',
    base: () => pts[pts.length - 1],
    prompt: () =>
      ['Начало первой выносной линии:', 'Начало второй выносной линии:', 'Положение размерной линии:'][pts.length],
    onPoint(p) {
      pts.push(p);
      if (pts.length === 2 && dist(pts[0], pts[1]) < 1e-9) {
        pts.pop();
        return;
      }
      if (pts.length === 3) {
        addEnt({ type: 'dim', a: pts[0], b: pts[1], loc: p, layer: ensureLayer('Размеры') });
        return 'end';
      }
    },
    onEnter: () => 'end',
    preview(cur) {
      if (pts.length === 1) ghostSeg(pts[0], cur);
      if (pts.length === 2) drawEnt({ type: 'dim', a: pts[0], b: pts[1], loc: cur }, 'ghost');
    }
  };
}
function transformSel(fn, dA, copy) {
  const es = selEnts();
  const selIds = new Set(es.map(e => e.id));
  const idMap = new Map();
  const out = [];
  const pairs = [];
  const skipped = [];
  for (const e of es) {
    if ((e.type === 'door' || e.type === 'window' || (XT[e.type] && XT[e.type].hosted)) && selIds.has(e.host)) continue;
    // an element whose map throws, or whose new place is beyond the limits, is skipped; the others are processed
    let n = null;
    try {
      n = mapEnt(e, fn, dA);
      const why = entBad(n);
      if (why) throw new Error(why);
    } catch (err) {
      skipped.push(`${e.type} №${e.id}: ${(err && err.message) || err}`);
      continue;
    }
    pairs.push([e, n]);
  }
  // an opening moved or copied without its wall stands on the wall under its new place; none, or taken (judged by the final places of the whole group) — skipped
  const msgs = mapOffGroup(pairs, copy ? null : selIds);
  const offs = new Map();
  pairs.forEach((pr, i) => {
    if (msgs[i]) offs.set(msgs[i], (offs.get(msgs[i]) || 0) + 1);
    else out.push(pr);
  });
  for (const [m, k] of offs) log(k > 1 ? `${m} (${k})` : m, true);
  if (skipped.length)
    log(
      `Не обработано элементов: ${skipped.length} (${skipped.slice(0, 3).join('; ')}${skipped.length > 3 ? '…' : ''})`,
      true
    );
  // the openings of a chosen wall go with it even when they are not chosen themselves (a copy gets its own)
  for (const e of S.ents)
    if ((e.type === 'door' || e.type === 'window' || (XT[e.type] && XT[e.type].hosted)) && selIds.has(e.host))
      out.push([e, JSON.parse(JSON.stringify(e))]);
  if (copy) {
    const created = [];
    for (const [e, n] of out) {
      n.id = newId();
      idMap.set(e.id, n.id);
      created.push(n);
    }
    for (const n of created) {
      // wall devices copied with their wall belong to the copy
      if (
        (n.type === 'door' ||
          n.type === 'window' ||
          n.type === 'dev' ||
          n.type === 'fix' ||
          (XT[n.type] && XT[n.type].hosted)) &&
        idMap.has(n.host)
      )
        n.host = idMap.get(n.host);
      if (n.type === 'wire' || n.type === 'duct') {
        n.from = idMap.has(n.from) ? idMap.get(n.from) : null;
        n.to = idMap.has(n.to) ? idMap.get(n.to) : null;
      }
      entsPush(n);
    }
  } else {
    // equipment carries the duct ends standing at its spigots (a duct chosen with it moves whole)
    const toks = [];
    for (const [e] of out) {
      const X = XT[e.type];
      if (!X || !X.portsOf || !X.followPorts) continue;
      const t = X.portsOf(e).filter(l => !selIds.has(l.d.id));
      if (t.length) toks.push([e, X, t]);
    }
    for (const [e, n] of out) Object.assign(e, n);
    for (const [e, X, t] of toks) X.followPorts(e, t);
    relinkWires();
  }
}
function mkMove(copy) {
  let bp = null;
  const c = {
    name: copy ? 'copy' : 'move',
    selecting: S.sel.size === 0,
    base: () => bp,
    prompt: () =>
      c.selecting
        ? 'Выберите объекты и нажмите Enter:'
        : !bp
          ? 'Базовая точка:'
          : copy
            ? 'Вторая точка или [Выход]:'
            : 'Вторая точка:',
    onPoint(p) {
      if (!bp) {
        bp = p;
        return;
      }
      const d = sub(p, bp);
      pushUndo();
      const ids0 = new Set(S.ents.map(e => e.id));
      transformSel(q => add(q, d), 0, copy);
      // pipes put next to / onto others join their row of modular clips instead of overlapping
      const moved = copy ? S.ents.filter(e => !ids0.has(e.id)) : selEnts();
      if (snapPipes(moved)) log('Трубы встали в ряд модульных клипс рядом с соседними (без наложения)');
      changed();
      if (!copy) return 'end';
    },
    onInput(s) {
      if (copy && bp && kw(s, 'в', 'выход', 'x', 'exit')) return 'end';
      return false;
    },
    onEnter() {
      if (c.selecting) {
        if (!S.sel.size) return 'end';
        c.selecting = false;
        return;
      }
      return 'end';
    },
    preview(cur) {
      if (!bp) return;
      const d = sub(cur, bp);
      selEnts().forEach(e => {
        if (e.type !== 'door' && e.type !== 'window')
          try {
            drawEnt(
              mapEnt(e, q => add(q, d)),
              'ghost'
            );
          } catch (_) {}
      });
      ghostSeg(bp, cur);
    }
  };
  return c;
}
function mkRotate() {
  let bp = null;
  const apply = a => {
    pushUndo();
    transformSel(q => rotP(q, bp, a), a, false);
    changed();
    return 'end';
  };
  const c = {
    name: 'rotate',
    selecting: S.sel.size === 0,
    base: () => bp,
    prompt: () =>
      c.selecting ? 'Выберите объекты и нажмите Enter:' : !bp ? 'Базовая точка:' : 'Угол поворота (градусы или точка):',
    onPoint(p) {
      if (!bp) {
        bp = p;
        return;
      }
      return apply(ang(sub(p, bp)));
    },
    hasValue: () => !!bp,
    onValue(v) {
      return apply(v * D2R);
    },
    onEnter() {
      if (c.selecting) {
        if (!S.sel.size) return 'end';
        c.selecting = false;
        return;
      }
      return 'end';
    },
    preview(cur) {
      if (!bp) return;
      const a = ang(sub(cur, bp));
      selEnts().forEach(e => {
        if (e.type !== 'door' && e.type !== 'window')
          try {
            drawEnt(
              mapEnt(e, q => rotP(q, bp, a), a),
              'ghost'
            );
          } catch (_) {}
      });
      ghostSeg(bp, cur);
    }
  };
  return c;
}
export function eraseSel() {
  if (!S.sel.size) return;
  pushUndo();
  const n = eraseIds([...S.sel]);
  selClear();
  changed();
  log(`Удалено объектов: ${n}`);
}
function mkErase() {
  if (S.sel.size) {
    eraseSel();
    return null;
  }
  return {
    name: 'erase',
    selecting: true,
    prompt: () => 'Выберите объекты и нажмите Enter:',
    onEnter() {
      eraseSel();
      return 'end';
    }
  };
}
function mkPan() {
  return {
    name: 'pan',
    pan: true,
    prompt: () => 'Панорама: тяните левой кнопкой. Enter или Esc — выход.',
    onEnter: () => 'end'
  };
}
/** The command of a grip being dragged: the next point puts the grip (`g.apply(orig, p)` gives the changed copy); `g.prompt` — its own prompt (bending an edge into an arc). */
export function mkGrip(e, g) {
  const orig = JSON.parse(JSON.stringify(e));
  return {
    name: 'grip',
    grip: true,
    ent: e,
    base: () => g.p,
    prompt: () => g.prompt || '** РАСТЯНУТЬ ** Новое положение ручки:',
    onPoint(p) {
      pushUndo();
      // connected things follow the ports of the element (duct ends at the spigots of a unit, taps on a main duct)
      const X = XT[e.type],
        tok = X && X.portsOf && X.followPorts ? X.portsOf(e) : null;
      Object.assign(e, g.apply(orig, p));
      if (tok) X.followPorts(e, tok);
      if (e.type === 'dev' || (X && X.wirePort)) relinkWires();
      // a pipe pulled next to another one joins its row of modular clips
      if (e.type === 'pipe' && bundleSnap(e)) log('Труба пристроена к соседней в ряд модульных клипс');
      changed();
      return 'end';
    },
    onEnter: () => 'end',
    preview(cur) {
      const n = g.apply(orig, cur);
      if (n.type === 'door' || n.type === 'window') drawOpening(n, 'ghost');
      else drawEnt(n, 'ghost');
      ghostSeg(g.p, cur);
    }
  };
}
/** The id of the type behind the button k of the wall command without adding it to the project (presetType adds). */
const presetId = k => {
  const p = WALL_PRESETS.find(x => x.k === k);
  return (S.x && S.x.wbtn && S.x.wbtn[k]) || (p && p.wt);
};
/** A word of the wall command for the repeat («Повторить: Стена (Наружная 400, Чистовая: наружная)»). */
function wallRepeatInfo() {
  const t = S.wtypes.find(x => x.id === S.curWt);
  const pk = WALL_PRESETS.find(p => presetId(p.k) === S.curWt);
  const tn = pk ? presetLabel(pk.k) : t ? t.name.split(' — ')[0] : '';
  const loc = WLOC_SHORT[mkWall.loc] || WLOC_SHORT.c;
  return [tn, loc, mkWall.flip ? 'перевёрнута' : '', mkWall.chain === false ? 'без цепочки' : '']
    .filter(Boolean)
    .join(', ');
}
/**
 * The wall command (СТЕНА), drawn as in Revit: the bar over the plan (Options Bar) — three buttons of the presets
 * «Наружная / Внутренняя / Перегородка» (WALL_PRESETS) and «Другой тип…», the location line (six of Revit), the
 * chain, the offset, the height, «⇄» (flip), line / arc. The side А (the first layer, the outer one) is on the left of
 * the drawing direction: a clockwise outline puts it outside. The space bar flips the next segment (onSpace), the first
 * Esc ends the chain and stays in the command (onEsc), the second leaves. Type, location line, side, chain, offset and
 * height are remembered on the function (mkWall.loc, .flip, .chain, .off, .h): a repeat draws the same wall.
 * @returns {object} the command
 */
export function mkWall() {
  let pts = [],
    offs = [],
    arcs = [],
    flips = [],
    made = [];
  // arc mode: the next segment is an arc — its end, then a point on it (or a radius)
  let arcMode = !!mkWall.arc,
    arcEnd = null,
    lastCur = null;
  // started with a wall selected: draw on with its type and height
  const sw = query('wall', e => S.sel.has(e.id));
  if (sw.length === 1 && sw[0].wt && S.wtypes.some(t => t.id === sw[0].wt)) {
    setCurWt(sw[0].wt, true);
    if (sw[0].h > 0) mkWall.h = sw[0].h;
  }
  if (mkWall.chain == null) mkWall.chain = true;
  let h = mkWall.h || 2700,
    ask = null,
    loc = WLOC[mkWall.loc] ? mkWall.loc : 'c',
    closed = false;
  const T = () => S.wtypes.find(t => t.id === S.curWt) || S.wtypes[0];
  const OFF = () => locOffT(T(), loc);
  // the axis of the next segment from the cursor line: the offset (to the right of the drawing direction) and the
  // location line; a flipped segment has its outer side on the right (the wall is stored the other way round)
  const SEG_OFF = () => (+mkWall.off || 0) + (mkWall.flip ? -1 : 1) * OFF();
  const center = () => {
    const n = pts.length,
      m = closed ? n : n - 1;
    const sg = [];
    for (let i = 0; i < m; i++) {
      const a = pts[i],
        b = pts[(i + 1) % n];
      const A0 = arcs[i] ? arcOf({ a, b, arc: arcs[i] }) : null;
      if (A0) {
        // the offset axis of an arc is concentric with the drawn one; joints along its end tangents
        sg.push({
          p: arcPt(A0, 0, -offs[i]),
          q: arcPt(A0, A0.L, -offs[i]),
          u: wArcTan(A0, 0),
          ue: wArcTan(A0, A0.L),
          apex: arcPt(A0, A0.L / 2, -offs[i])
        });
        continue;
      }
      const u = nrm(sub(b, a)),
        nn = P(-u.y, u.x);
      sg.push({ p: sub(a, mul(nn, offs[i])), q: sub(b, mul(nn, offs[i])), u, ue: u });
    }
    center.sg = sg;
    const out = [];
    const V = i => {
      const A = sg[(i - 1 + m) % m],
        Bq = sg[i % m];
      const x = lineX(A.q, A.ue, Bq.p, Bq.u);
      return x && dist(x, pts[i % n]) < 20000 ? x : Bq.p;
    };
    if (closed) {
      for (let i = 0; i < n; i++) out.push(V(i));
    } else {
      out.push(sg[0].p);
      for (let i = 1; i < m; i++) out.push(V(i));
      out.push(sg[m - 1].q);
    }
    return out;
  };
  const relayout = () => {
    const c = center();
    made.forEach((id, i) => {
      const w = byId(id);
      if (w) {
        const p0 = c[i],
          p1 = c[(i + 1) % c.length];
        // a flipped segment is stored from its end to its start: its side А (outer) is on the right of the drawing
        w.a = flips[i] ? p1 : p0;
        w.b = flips[i] ? p0 : p1;
        const g = center.sg && center.sg[i];
        if (arcs[i] && g && g.apex) {
          const sg_ = sagittaThrough(p0, p1, g.apex) || arcs[i];
          w.arc = Math.round((flips[i] ? -sg_ : sg_) * 10) / 10;
        }
      }
    });
    // the free ends of the chain join the walls they touch (a corner on a face corner, a T on a face)
    if (!closed && made.length) {
      const skip = new Set(made);
      const w0 = byId(made[0]),
        w1 = byId(made[made.length - 1]);
      if (w0) autoJoinEnd(w0, flips[0] ? 'b' : 'a', skip);
      if (w1) autoJoinEnd(w1, flips[made.length - 1] ? 'a' : 'b', skip);
    }
    changed();
  };
  // a new chain: the walls made stay, the next point starts a new wall
  const newChain = () => {
    pts = [];
    offs = [];
    arcs = [];
    flips = [];
    made = [];
    arcEnd = null;
    closed = false;
  };
  const mk = () => {
    const t = T();
    const c = center(),
      i = made.length;
    const w = addEnt({
      type: 'wall',
      a: c[i],
      b: c[(i + 1) % c.length],
      th: computeType(t).total,
      h,
      z: 0,
      wt: t.id,
      loc,
      ro: OFF(),
      ...(arcs[i] ? { arc: arcs[i] } : {}),
      fa: defFin(),
      fb: computeType(t).info.lin ? { k: 'none', ral: '', col: '#d3d0c9' } : defFin(),
      layer: ensureLayer('Стены')
    });
    made.push(w.id);
    relayout();
    // the chain is off: every segment is a wall of its own, the command waits for a new start
    if (!mkWall.chain && !closed) newChain();
  };
  const pushSeg = arc => {
    arcs.push(arc);
    offs.push(SEG_OFF());
    flips.push(!!mkWall.flip);
  };
  const setArc = on => {
    arcMode = mkWall.arc = on;
    arcEnd = null;
    log(on ? 'Стена по дуге: конец сегмента, затем точка на дуге или радиус' : 'Прямые стены');
    dirty();
  };
  const addArc = sg => {
    pts.push(arcEnd);
    arcEnd = null;
    pushSeg(Math.round(sg * 10) / 10);
    mk();
  };
  const LK = Object.keys(WLOC);
  const setLoc = k => {
    loc = mkWall.loc = k;
    log('Линия привязки для следующих стен: ' + WLOC[k]);
    dirty();
  };
  const flip = () => {
    mkWall.flip = !mkWall.flip;
    log(
      mkWall.flip ? 'Следующая стена перевёрнута: наружная сторона справа по ходу' : 'Наружная сторона — слева по ходу'
    );
    dirty();
  };
  const usePreset = k => {
    const t = presetType(k);
    if (t) setCurWt(t.id);
    dirty();
  };
  const otherType = () => {
    const b = typeof document !== 'undefined' && document.getElementById ? document.getElementById('cmdBar') : null;
    if (b && b.getBoundingClientRect) {
      const r = b.getBoundingClientRect();
      wtQuickMenu(r.left, r.bottom + 4, true);
      return;
    }
    const r = cin.getBoundingClientRect ? cin.getBoundingClientRect() : { left: 200, top: 400 };
    wtQuickMenu(r.left, r.top);
  };
  const cmd = {
    name: 'wall',
    locNow: () => loc,
    setLoc,
    flipNow: () => !!mkWall.flip,
    flip,
    usePreset,
    chainOn: () => !!mkWall.chain,
    base: () => (ask ? null : pts[pts.length - 1]),
    prompt: () =>
      ask === 'h'
        ? `Высота стены <${h}>:`
        : ask === 'off'
          ? `Смещение от линии курсора, мм (+ вправо по ходу) <${+mkWall.off || 0}>:`
          : arcEnd
            ? 'Дуга: точка на дуге или радиус, Esc — отмена дуги:'
            : `${!pts.length ? 'Начало стены' : arcMode ? 'Конец дуги' : 'Следующая точка'} [${arcMode ? 'Прямая' : 'Дуга'}/Привязка/Тип/Высота${pts.length > 1 ? '/Отменить' : ''}${pts.length >= 3 ? '/Замкнуть' : ''}]:`,
    // the Options Bar of Revit: the presets, the location line, flip, chain, offset, height, line / arc
    bar: () => [
      ...WALL_PRESETS.map(p => ({
        n: presetLabel(p.k),
        on: S.curWt === presetId(p.k),
        a: () => usePreset(p.k),
        t: p.tip + ' — ' + ((S.wtypes.find(x => x.id === presetId(p.k)) || {}).name || 'добавится из комплекта')
      })),
      {
        n: WALL_PRESETS.some(p => presetId(p.k) === S.curWt) ? 'Другой тип…' : T().name.split(' — ')[0] + ' ▾',
        on: !WALL_PRESETS.some(p => presetId(p.k) === S.curWt),
        a: otherType,
        t: 'Полный список типов стен: ' + T().name
      },
      { sep: true },
      {
        n: 'Привязка',
        sel: Object.entries(WLOC_SHORT),
        v: loc,
        a: v => setLoc(v),
        t: 'Линия привязки (как в Revit): ' + WLOC[loc]
      },
      { n: '⇄', on: !!mkWall.flip, a: flip, t: 'Перевернуть (пробел): наружная сторона — справа по ходу' },
      {
        n: 'Цепочка',
        chk: true,
        on: !!mkWall.chain,
        a: v => {
          mkWall.chain = !!v;
          if (!v && made.length) newChain();
        },
        t: 'Стены цепочкой: конец одной — начало следующей'
      },
      {
        n: 'Смещение',
        num: true,
        v: +mkWall.off || 0,
        a: v => (mkWall.off = v),
        t: 'Смещение линии привязки от курсора, мм: + вправо по ходу'
      },
      {
        n: 'Высота',
        num: true,
        v: h,
        a: v => {
          if (v > 0) h = mkWall.h = v;
        },
        t: 'Высота стены, мм'
      },
      { sep: true },
      { n: 'Прямая', on: !arcMode, a: () => setArc(false) },
      { n: 'Дуга', on: arcMode, a: () => setArc(true), t: 'Сегмент по дуге: конец, затем точка на дуге или радиус' }
    ],
    // the space bar (Revit): flips the side of the next segment
    onSpace() {
      if (ask) return false;
      flip();
      return true;
    },
    // the first Esc ends the chain (or cancels the arc point) and stays in the command; with nothing started — leaves
    onEsc() {
      if (ask) {
        ask = null;
        return true;
      }
      if (arcEnd) {
        arcEnd = null;
        return true;
      }
      if (pts.length) {
        newChain();
        log('Цепочка завершена. Начало новой стены или Esc — выход');
        return true;
      }
      return false;
    },
    onPoint(p) {
      if (ask) return;
      if (pts.length && dist(p, pts[pts.length - 1]) < 1e-6) return;
      if (arcMode && pts.length && !arcEnd) {
        arcEnd = p;
        return;
      }
      if (arcEnd) {
        const sg = sagittaThrough(pts[pts.length - 1], arcEnd, p);
        if (sg == null) return log('Точка на одной прямой с концами — укажите точку в стороне', true);
        addArc(sg);
        return;
      }
      pts.push(p);
      if (pts.length > 1) {
        pushSeg(0);
        mk();
      }
    },
    hasValue: () => !!ask || !!arcEnd,
    onValue(v) {
      if (arcEnd && !ask) {
        // a radius: the side of the bulge from the cursor (or the sign)
        const q = pts[pts.length - 1],
          c = dist(q, arcEnd);
        const u = nrm(sub(arcEnd, q)),
          side = v < 0 ? -1 : lastCur ? Math.sign(cross(u, sub(lastCur, q))) || 1 : 1;
        const sg = sagittaOfR(c, Math.abs(v), side);
        if (sg == null) return log(`Радиус меньше половины хорды (${Math.round(c / 2)} мм)`, true);
        addArc(sg);
        return;
      }
      if (ask === 'off') mkWall.off = v;
      else if (v > 0) {
        h = mkWall.h = v;
      }
      ask = null;
    },
    onInput(s) {
      if (kw(s, 'д', 'дуга', 'arc')) {
        setArc(true);
        return true;
      }
      if (kw(s, 'пр', 'прямая', 'line')) {
        setArc(false);
        return true;
      }
      if (kw(s, 'п', 'привязка', 'l', 'loc')) {
        setLoc(LK[(LK.indexOf(loc) + 1) % LK.length]);
        return true;
      }
      if (kw(s, 'ось', 'ц', 'c0')) {
        setLoc('c');
        return true;
      }
      if (kw(s, 'а', 'сторона а', 'a', 'наружная', 'нар')) {
        setLoc('fa');
        return true;
      }
      if (kw(s, 'б', 'сторона б', 'b', 'внутренняя', 'вн')) {
        setLoc('fb');
        return true;
      }
      if (kw(s, 'ядро', 'ось ядра', 'core')) {
        setLoc('core');
        return true;
      }
      if (kw(s, 'пов', 'перевернуть', 'flip', 'f')) {
        flip();
        return true;
      }
      if (kw(s, 'цеп', 'цепочка', 'chain')) {
        mkWall.chain = !mkWall.chain;
        if (!mkWall.chain && made.length) newChain();
        log(mkWall.chain ? 'Цепочка включена' : 'Цепочка выключена: каждая стена отдельно');
        return true;
      }
      if (kw(s, 'см', 'смещение', 'off', 'offset')) {
        ask = 'off';
        return true;
      }
      if (kw(s, 'т', 'тип', 't', 'type')) {
        const r = cin.getBoundingClientRect ? cin.getBoundingClientRect() : { left: 200, top: 400 };
        wtQuickMenu(r.left, r.top);
        return true;
      }
      if (kw(s, 'в', 'высота', 'h', 'height')) {
        ask = 'h';
        return true;
      }
      if (kw(s, 'з', 'замкнуть', 'c') && pts.length >= 3) {
        closed = true;
        pushSeg(0);
        mk();
        return 'end';
      }
      if (kw(s, 'о', 'отменить', 'u') && pts.length) {
        if (made.length) {
          undo();
          made.pop();
          offs.pop();
          arcs.pop();
          flips.pop();
        }
        pts.pop();
        if (made.length) relayout();
        return true;
      }
      return false;
    },
    onEnter() {
      if (ask) {
        ask = null;
        return;
      }
      if (arcEnd) {
        arcEnd = null;
        return;
      }
      return 'end';
    },
    preview(cur) {
      lastCur = cur;
      if (pts.length && !ask && (arcMode || arcEnd)) {
        const q = pts[pts.length - 1];
        const end = arcEnd || cur;
        if (dist(end, q) < 1) return;
        const sg = arcEnd ? sagittaThrough(q, arcEnd, cur) : dist(q, cur) * 0.2;
        const t = T();
        drawEnt({ type: 'wall', a: q, b: end, arc: sg || 0, th: computeType(t).total, h, id: -1 }, 'ghost');
        return;
      }
      if (pts.length && !ask) {
        const q = pts[pts.length - 1];
        if (len(sub(cur, q)) < 1) return;
        wallGhost(T(), q, cur, SEG_OFF(), !!mkWall.flip, h);
      }
    }
  };
  return cmd;
}
/**
 * The ghost of the next wall segment from q to cur: the outline with the layers of the type (drawWallDetail), the
 * cursor line and the mark «наружу» on the outer face (side А) — taken from the wall itself, not from the cursor line.
 * @param {object} t wall type
 * @param {object} q start of the cursor line
 * @param {object} cur the cursor
 * @param {number} off offset of the axis to the right of the cursor line, mm (SEG_OFF)
 * @param {boolean} fl the segment is flipped (outer side on the right)
 * @param {number} h height, mm
 */
function wallGhost(t, q, cur, off, fl, h) {
  const ct = computeType(t);
  const u = nrm(sub(cur, q));
  const nn = P(-u.y, u.x);
  const a = sub(q, mul(nn, off)),
    b = sub(cur, mul(nn, off));
  const g = { type: 'wall', a: fl ? b : a, b: fl ? a : b, th: ct.total, h, wt: t.id, id: -1 };
  drawEnt(g, 'ghost');
  try {
    drawWallDetail(g, true);
  } catch (_) {}
  ctx.save();
  ctx.strokeStyle = '#f0b44c';
  ctx.setLineDash([10, 4]);
  ctx.lineWidth = 1.4;
  seg(q, cur);
  ctx.setLineDash([]);
  // the outer side: the normal of the stored wall (left of its a → b)
  const gn = fl ? mul(nn, -1) : nn;
  // at a third of the segment: the middle is taken by the length field of the dynamic input
  const m0 = add(add(a, mul(sub(b, a), 0.3)), mul(gn, ct.total / 2));
  const m1 = add(m0, mul(gn, Math.max(ct.total * 0.6, 26 / view.k)));
  ctx.lineWidth = 1.6;
  seg(m0, m1);
  const s1 = w2s(m1),
    s0 = w2s(m0);
  const ax = s1.x - s0.x,
    ay = s1.y - s0.y,
    al = Math.hypot(ax, ay) || 1;
  const ux = ax / al,
    uy = ay / al;
  ctx.fillStyle = '#f0b44c';
  ctx.beginPath();
  ctx.moveTo(s1.x + ux * 6, s1.y + uy * 6);
  ctx.lineTo(s1.x - uy * 4, s1.y + ux * 4);
  ctx.lineTo(s1.x + uy * 4, s1.y - ux * 4);
  ctx.closePath();
  ctx.fill();
  ctx.font = `600 11px ${TFONT}`;
  // the word beyond the arrow head, aligned away from the wall
  ctx.textAlign = ux > 0.4 ? 'left' : ux < -0.4 ? 'right' : 'center';
  ctx.textBaseline = uy > 0.4 ? 'top' : uy < -0.4 ? 'bottom' : 'middle';
  ctx.fillText('наружу', s1.x + ux * 10, s1.y + uy * 10);
  ctx.restore();
}
export function placeOnWall(p, mount) {
  if (mount === 'ceil') return { p, rot: 0, host: null };
  if (mount === 'floor') return { p, rot: mkDevice.rot || 0, host: null };
  {
    const pc = placeOnCol(p);
    if (pc) return pc;
  }
  const f = nearestWallFace(p, Math.max(600, 30 / view.k));
  if (!f) return { p, rot: mkDevice.rot || 0, host: null };
  const best = f.w,
    wi = wallInfo(best);
  const q = add(add(best.a, mul(wi.u, f.t)), mul(wi.n, (f.side * best.th) / 2));
  const nOut = mul(wi.n, f.side);
  return { p: q, rot: ang(nOut) + Math.PI / 2, host: best.id, ht: f.t, hs: f.side };
}
/** The key of the current group in S.elec for a device family: lights and switches have their own («curL»), the rest — «cur». */
const elecCurKey = fam => (fam === 'light' || fam === 'switch' ? 'curL' : 'cur');
/**
 * Extra options of the device command by family, registered by the discipline blocks: DEV_OPTS[fam] = { opts: [{ id, kw, title, kinds, list(), num, pick(sel, value) }] }.
 * A list option offers [[id, name, words]]; a numeric one takes a number; pick() changes the selection sel = { kind, lc }. `DEV_OPTS[fam].bar(kind)` — the items of
 * the bar of the running command over the drawing (renderCmdBar), for the choices that must be seen while placing.
 */
export const DEV_OPTS = {};
export function mkDevice(fam) {
  const kinds = Object.keys(DEVK).filter(k => DEVK[k].f === fam);
  mkDevice.last = mkDevice.last || {};
  let kind = mkDevice.last[fam] || kinds[0],
    ask = null,
    sel = { kind: null, lc: {} },
    z = null,
    grp = S.elec[elecCurKey(fam)] || 1,
    sys = S.vent.cur || S.vent.systems[0].id;
  const D = () => DEVK[kind];
  const OPTS = () => ((DEV_OPTS[fam] || {}).opts || []).filter(o => !o.kinds || o.kinds.includes(kind));
  const optAsk = () => ((DEV_OPTS[fam] || {}).opts || []).find(o => o.id === ask);
  return {
    name: 'dev_' + fam,
    base: () => null,
    bar: () => ((DEV_OPTS[fam] || {}).bar ? DEV_OPTS[fam].bar(kind) : null),
    prompt: () =>
      optAsk()
        ? optAsk().list
          ? `${optAsk().title} [${optAsk()
              .list()
              .map(x => (x[2] && x[2][0]) || x[1])
              .join('/')}]:`
          : `${optAsk().title}:`
        : ask === 'z'
          ? `Высота установки, мм <${z ?? D().z ?? S.ceil}>:`
          : ask === 'g'
            ? `Номер группы <${grp}>:`
            : ask === 's'
              ? `Система (${S.vent.systems.map(s => s.id).join(', ')}) <${sys}>:`
              : `${D().n}${fam === 'vterm' ? ` · ${sys}` : ` · группа ${grp}`}: ${D().mount === 'ceil' ? 'точка на потолке' : D().mount === 'floor' ? 'точка на полу' : 'точка у стены'} или [${kinds.map(k => DEVK[k].kw).join('/')}${D().mount === 'ceil' || D().mount === 'floor' ? '' : '/Высота'}/${fam === 'vterm' ? 'Система' : 'Группа'}${OPTS()
                  .map(o => '/' + o.title.split(' ')[0])
                  .join('')}]:`,
    hasValue: () => ask === 'z' || ask === 'g' || !!(optAsk() && optAsk().num),
    onValue(v) {
      const oa = optAsk();
      if (oa && oa.num) {
        if (!sel.kind) sel.kind = kind;
        oa.pick(sel, v);
        ask = null;
        return;
      }
      if (ask === 'z') z = v;
      if (ask === 'g') {
        grp = Math.round(v);
        ensureGroup(grp);
        S.elec[elecCurKey(fam)] = grp;
      }
      ask = null;
    },
    onInput(s) {
      if (ask === 's') {
        const sy = S.vent.systems.find(x => x.id.toLowerCase() === s.trim().toLowerCase());
        if (sy) {
          sys = sy.id;
          S.vent.cur = sys;
          ask = null;
        } else log('Нет такой системы', true);
        return true;
      }
      const oa = optAsk();
      if (oa && oa.list) {
        const it = oa
          .list()
          .find(x => kw(s, x[0], ...(x[2] || [])) || String(x[1]).toLowerCase() === s.trim().toLowerCase());
        if (!it) {
          log('Нет такого варианта: ' + s, true);
          return true;
        }
        if (!sel.kind) sel.kind = kind;
        oa.pick(sel, it[0]);
        if (sel.kind && sel.kind !== kind) {
          kind = sel.kind;
          mkDevice.last[fam] = kind;
        }
        ask = null;
        return true;
      }
      const k = kinds.find(k => kw(s, DEVK[k].kw));
      if (k) {
        kind = k;
        mkDevice.last[fam] = k;
        z = null;
        sel = { kind: null, lc: {} };
        return true;
      }
      const op = OPTS().find(o => kw(s, ...o.kw, o.title.toLowerCase()));
      if (op) {
        ask = op.id;
        return true;
      }
      if (kw(s, 'в', 'высота', 'h')) {
        ask = 'z';
        return true;
      }
      if (fam !== 'vterm' && kw(s, 'г', 'группа', 'g')) {
        ask = 'g';
        return true;
      }
      if (fam === 'vterm' && kw(s, 'с', 'система', 's')) {
        ask = 's';
        return true;
      }
      return false;
    },
    onPoint(p) {
      if (ask) return;
      const d = D(),
        pl = placeOnWall(p, d.mount);
      if (pl.host == null && d.mount !== 'ceil' && d.mount !== 'floor')
        log('Рядом нет стены — устройство повиснет в воздухе. Укажите точку ближе к стене (до 600 мм).', true);
      const lcNew = Object.keys(sel.lc).length ? { ...sel.lc } : null;
      const ent = {
        type: 'dev',
        kind,
        blk: DEF_MODS[kind] ? newBlk(kind) : undefined,
        ...(lcNew ? { lc: lcNew } : {}),
        p: pl.p,
        rot: pl.rot,
        z: d.mount === 'ceil' ? S.ceil : (z ?? (mkDevice.z3 != null ? mkDevice.z3 : d.z)),
        group: fam === 'vterm' || kind === 'panel' ? null : grp,
        sys: fam === 'vterm' ? sys : null,
        pw: d.pw || 0,
        flow: d.flow || 0,
        size: d.size || '',
        host: pl.host,
        ht: pl.ht,
        hs: pl.hs,
        layer: ensureLayer(FAMS[fam].cat)
      };
      if (lcNew && DEV_OPTS[fam] && DEV_OPTS[fam].finish) DEV_OPTS[fam].finish(ent);
      addEnt(ent);
    },
    onEnter() {
      if (ask) {
        ask = null;
        return;
      }
      return 'end';
    },
    preview(cur) {
      const pl = placeOnWall(cur, D().mount);
      drawDev({ type: 'dev', kind, p: pl.p, rot: pl.rot, z: 0, group: grp, sys, size: D().size }, 'ghost');
    }
  };
}
/**
 * The element (not a device) with the hook `wirePort` whose wire port lies within `tol` mm of the point `p` (a LED strip: its feed point):
 * a wire started or ended there is joined to it (read through the hook of the type, R5/R7: no import of the owner). The nearest one wins.
 * @param {{x:number,y:number}} p
 * @param {number} [tol=30]
 * @returns {{e:object, p:{x:number,y:number}}|null} the element and its port point
 */
function wirePortAt(p, tol = 30) {
  let best = null;
  for (const e of S.ents) {
    const X = XT[e.type];
    if (!X || !X.wirePort || !visible(e)) continue;
    const q = X.wirePort(e);
    const d = q ? dist(q.p, p) : Infinity;
    if (d <= tol && (!best || d < best.d)) best = { e, p: P(q.p.x, q.p.y), d };
  }
  return best ? { e: best.e, p: best.p } : null;
}
/**
 * The element (not a device) with the hook `wireJoin` whose body lies within `tol` mm of the point `p` (a LED strip: any place of the
 * strip): a wire ended there is joined to the element itself, at the place the hook gives (start / end / middle / a point by hand) and
 * the `set` of the hook changes the element (the feed of the strip). The nearest one wins. Read through the hook (R5/R7).
 * @param {{x:number,y:number}} p
 * @param {number} [tol] mm; by default 60 mm or 8 px of the screen
 * @returns {{e:object, p:{x:number,y:number}, set:object}|null}
 */
function wireJoinAt(p, tol = Math.max(60, 8 / view.k)) {
  let best = null;
  for (const e of S.ents) {
    const X = XT[e.type];
    if (!X || !X.wireJoin || !visible(e)) continue;
    const j = X.wireJoin(e, p, tol);
    if (j && (!best || j.d < best.d)) best = { e, p: P(j.p.x, j.p.y), set: j.set, d: j.d };
  }
  return best;
}
function mkWire() {
  const pts = [];
  let grp = S.elec.cur || 1,
    gSet = false,
    cable = null,
    method = mkWire.m || 'ceil',
    ask = null;
  // the group of a cable: the one asked for, else the group of the consumer at its end (lights — their own; a switch
  // after the consumers). A panel and a junction box own no group: a box only carries the current group of the moment
  // it was placed, so a cable from a box takes the consumer at the far end, else the group of the cables on the box.
  const grpNow = () => {
    if (gSet || !pts.length) return grp;
    const endDev = p => devAt(p) || (jbPortAt(p) || {}).dev || (wirePortAt(p) || wireJoinAt(p) || {}).e || null;
    const ends = [endDev(pts[0]), pts.length > 1 ? endDev(pts[pts.length - 1]) : null].filter(Boolean);
    const isBox = d => d.kind === 'jbox' || d.kind === 'jboxc';
    const own = ends.filter(d => d.kind !== 'panel' && !isBox(d) && d.group != null);
    const c = own.find(d => !(DEVK[d.kind] && DEVK[d.kind].f === 'switch')) || own[0];
    if (c) return c.group;
    const cnt = new Map();
    for (const w of S.ents)
      if (
        w.cable &&
        w.pts &&
        w.group != null &&
        ends.some(d => isBox(d) && (w.from === d.id || w.to === d.id)) &&
        !/UTP|RG/.test(w.cable || '')
      )
        cnt.set(w.group, (cnt.get(w.group) || 0) + 1);
    if (cnt.size) return [...cnt].sort((x, y) => y[1] - x[1] || x[0] - y[0])[0][0];
    const bx = ends.find(d => isBox(d) && d.group != null);
    return bx ? bx.group : grp;
  };
  const cab = () => cable || groupOf(grpNow()).cable;
  let kpick = 0;
  const keyOpts = () => {
    if (!pts.length) return [];
    return wireKeyOptions(pts[0], devAt(pts[0]));
  };
  const pickKey = d => {
    const ks = switchKeys(d);
    if (!ks.length) return null;
    const k = kpick ? ks[(kpick - 1) % ks.length] : ks.find(k => !keyConnected(d, k.id)) || ks[0];
    return { dev: d.id, key: k.id, label: k.label };
  };
  const resolveSw = () => {
    if (pts.length < 1) return null;
    const a = devAt(pts[0]),
      b = pts.length > 1 ? devAt(pts[pts.length - 1]) : null;
    const touch = isSwitch(a) ? a : isSwitch(b) ? b : null;
    if (touch) {
      const other = touch === a ? b : a;
      if (other && other.kind === 'panel') return null;
      return pickKey(touch);
    }
    const opts = keyOpts();
    if (opts.length) {
      const k = kpick ? opts[(kpick - 1) % opts.length] : opts.find(o => !keyConnected(byId(o.dev), o.key)) || opts[0];
      return { dev: k.dev, key: k.key, label: k.key };
    }
    if (isLight(a) || isLight(b) || (pts.length > 1 && !a && !b)) {
      const ns = nearestSwitch(pts);
      if (ns) return pickKey(ns);
    }
    return null;
  };
  const fin = () => {
    if (pts.length >= 2) {
      let a = devAt(pts[0]),
        b = devAt(pts[pts.length - 1]);
      // the ends at an entry of the panel: the cable keeps it
      const qa = panelPortAt(pts[0], method),
        qb = panelPortAt(pts[pts.length - 1], method);
      if (qa) a = qa.dev;
      if (qb) b = qb.dev;
      // the ends at the entries of a junction box: the cable keeps that entry
      const ja = !a && jbPortAt(pts[0]),
        jb = !b && jbPortAt(pts[pts.length - 1]);
      if (ja) a = ja.dev;
      if (jb) b = jb.dev;
      // the ends at the wire port of an element (a LED strip: the feed point): the wire is joined to it and ends exactly at the port
      // (else the body of the element: the wire is joined to the strip itself — start / end / middle / a point of it)
      const la = !a && (wirePortAt(pts[0]) || wireJoinAt(pts[0])),
        lb = !b && (wirePortAt(pts[pts.length - 1]) || wireJoinAt(pts[pts.length - 1]));
      if (la) {
        a = la.e;
        pts[0] = la.p;
      }
      if (lb) {
        b = lb.e;
        pts[pts.length - 1] = lb.p;
      }
      const base = {
        type: 'wire',
        pts: pts.slice(),
        group: grpNow(),
        cable: cab(),
        method,
        z: methodZ(method),
        from: a ? a.id : null,
        to: b ? b.id : null,
        ...(ja || qa ? { fromPort: (ja || qa).k } : {}),
        ...(jb || qb ? { toPort: (jb || qb).k } : {}),
        layer: ensureLayer('Электрика')
      };
      const r = resolveSw();
      addEnt({ ...base, sw: r ? { dev: r.dev, key: r.key } : null });
      // a strip with no group takes the group of the wire that is joined to it (the load goes to the group of the panel)
      for (const l of [la, lb]) if (l && l.e.group == null) l.e.group = base.group;
      // the place of the connection on the element (the feed of a strip): relinkWires moves the other wires of the strip after it
      for (const l of [la, lb]) if (l && l.set) Object.assign(l.e, l.set);
      if (la || lb) {
        relinkWires();
        changed();
      }
      if (r)
        log(`Привязан к выключателю №${r.dev}, кл.${r.label}. Другая клавиша — опция [Клавиша] или свойства провода.`);
    }
    return 'end';
  };
  const keyLabelNow = () => {
    const r = resolveSw();
    return r ? `, выкл.№${r.dev} кл.${r.label}` : '';
  };
  return {
    name: 'wire',
    base: () => (ask ? null : pts[pts.length - 1]),
    prompt: () =>
      ask === 'g'
        ? `Номер группы <${grp}>:`
        : ask === 'c'
          ? `Кабель: ${CABLES.map((c, i) => i + 1 + ') ' + c.replace('ВВГнг(А)-LS ', '')).join('  ')} — номер:`
          : `${!pts.length ? 'Начало трассы — щёлкните по устройству или щиту' : 'Следующая точка трассы'} (группа ${grpNow()}, ${cab()}, ${METHODS[method].n}${keyLabelNow()}) или [Группа/Кабель/Потолок/Стена/Пол${pts.length ? '/Клавиша/Отменить' : ''}]:`,
    hasValue: () => !!ask,
    onValue(v) {
      if (ask === 'g') {
        grp = Math.round(v);
        gSet = true;
        ensureGroup(grp);
        S.elec.cur = grp;
        cable = null;
      } else if (ask === 'c') {
        const c = CABLES[Math.round(v) - 1];
        if (c) cable = c;
      }
      ask = null;
    },
    onInput(s) {
      if (kw(s, 'кл', 'клавиша', 'key')) {
        kpick++;
        log('Клавиша: ' + (keyLabelNow() || 'нет вариантов'));
        return true;
      }
      if (kw(s, 'г', 'группа', 'g')) {
        ask = 'g';
        return true;
      }
      if (kw(s, 'к', 'кабель', 'c')) {
        ask = 'c';
        return true;
      }
      for (const [k, m] of Object.entries(METHODS))
        if (kw(s, m.kw)) {
          method = k;
          mkWire.m = k;
          return true;
        }
      if (kw(s, 'о', 'отменить', 'u') && pts.length) {
        pts.pop();
        return true;
      }
      return false;
    },
    onPoint(p) {
      if (ask) return;
      if (!pts.length || dist(p, pts[pts.length - 1]) > 1e-6) pts.push(p);
    },
    onEnter() {
      if (ask) {
        ask = null;
        return;
      }
      return fin();
    },
    preview(cur) {
      if (pts.length && !ask)
        drawWire({ type: 'wire', pts: pts.concat([cur]), group: grp, method, cable: cab() }, 'ghost');
    }
  };
}
/**
 * Points of a duct with vertical steps: where two points stand one over the other, one of them is moved 1 mm
 * along the neighbouring run, so that the plan keeps a direction there and the riser stays vertical. A flexible duct
 * has such pairs only at a vertical spigot (the straight exit out of it); a change of height elsewhere is its slope.
 */
function ductRisers(pts) {
  const out = pts.map(p => Object.assign(P(p.x, p.y), p.z != null ? { z: p.z } : {}));
  for (let i = 0; i + 1 < out.length; i++) {
    if (dist(out[i], out[i + 1]) > 0.5) continue;
    const nx = out.slice(i + 2).find(q => dist(q, out[i + 1]) > 1),
      pv = out
        .slice(0, i)
        .reverse()
        .find(q => dist(q, out[i]) > 1);
    if (nx) {
      const u = nrm(sub(nx, out[i + 1]));
      out[i + 1].x += u.x;
      out[i + 1].y += u.y;
    } else if (pv) {
      const u = nrm(sub(pv, out[i]));
      out[i].x += u.x;
      out[i].y += u.y;
    } else out[i + 1].x += 1;
  }
  return out;
}
export function mkDuct(opt = {}) {
  const pts = [];
  // a flexible connection drawn by hand: the same command, the duct is flexible; the end spigot gives its own height
  let flex = !!opt.flex,
    zEnd = null,
    startSp = null;
  let sec = mkDuct.sec || { shape: 'round', d: 160 },
    z = mkDuct.z ?? S.ceil - 150,
    sys = S.vent.cur || S.vent.systems[0].id,
    flow = 0, // the flow of a duct is calculated from the network (hvac/air-calc), never typed
    ask = null;
  // a rigid duct goes straight out of / into a spigot for 100–150 mm before it turns (half the way ahead, within that)
  const exitLen = ahead => Math.max(100, Math.min(150, Math.max(0, ahead) * 0.5));
  // the height of a point put next on a slope, mm: higher / lower by this part of the leg (% in mkDuct.slope, 0 — level)
  const slopeZ = p => {
    const k = mkDuct.slope || 0,
      last = pts[pts.length - 1];
    if (flex || !k || !last) return z;
    return Math.round(((last.z != null ? last.z : z) + (k / 100) * dist(p, last)) * 10) / 10;
  };
  const full = () => ({ shape: sec.shape, d: sec.d || 160, w: sec.w || 200, hh: sec.hh || 100 });
  // the next leg turns only by what the elbows of the material make (one elbow or two in a row)
  const ductSnap = p => {
    if (flex || pts.length < 2) return p;
    let u = null;
    for (let i = pts.length - 1; i > 0; i--) {
      const v = sub(pts[i], pts[i - 1]);
      if (Math.hypot(v.x, v.y) > 1) {
        u = nrm(v);
        break;
      }
    }
    if (!u) return p;
    const last = pts[pts.length - 1],
      v = sub(p, last);
    if (Math.hypot(v.x, v.y) < 1) return p;
    const lib = ductLib({ mat: mkDuct.pvc ? PVC_MAT : DUCT_MATS[0], flex });
    const sA = Math.atan2(u.x * v.y - u.y * v.x, u.x * v.x + u.y * v.y) / D2R;
    const t = ductSnapTurn(lib, Math.abs(sA));
    const a = (sA < 0 ? -1 : 1) * t * D2R;
    const dir = P(u.x * Math.cos(a) - u.y * Math.sin(a), u.x * Math.sin(a) + u.y * Math.cos(a));
    return add(last, mul(dir, Math.max(1, dot(v, dir))));
  };
  // every point keeps the height it was put at: a rigid duct changes height by a vertical step at a point, a flexible
  // one by a slope to the next point (the new height belongs to the point put next)
  const put = (p, zz) => {
    const q = P(p.x, p.y);
    q.z = Math.round(zz);
    pts.push(q);
  };
  const fin = () => {
    if (pts.length >= 2) {
      const a = devAt(pts[0], 'vterm'),
        b = devAt(pts[pts.length - 1], 'vterm');
      const out = ductRisers(pts);
      const flat = out.every(p => Math.abs(p.z - out[0].z) < 1);
      if (flat) out.forEach(p => delete p.z);
      addEnt({
        type: 'duct',
        pts: out,
        ...full(),
        ...(flex && sec.shape !== 'rect' ? { flex: true } : {}),
        z: pts[0].z,
        sys,
        flow,
        mat: mkDuct.pvc && !flex ? PVC_MAT : flex && sec.shape !== 'rect' ? 'Гибкий алюминиевый' : DUCT_MATS[0],
        ins: 0,
        from: a ? a.id : null,
        to: b ? b.id : null,
        layer: ensureLayer('Вентиляция')
      });
    }
    return 'end';
  };
  return {
    name: 'duct',
    base: () => (ask ? null : pts[pts.length - 1]),
    prompt: () =>
      ask === 'sec'
        ? `Сечение: диаметр (160) или ширина×высота (200x100) <${secTxt(full())}>:`
        : ask === 'z'
          ? `Отметка оси, мм <${z}>:`
          : ask === 'sl'
            ? `Уклон, % (0 — без уклона, до ±5; плюс — вверх по ходу) <${mkDuct.slope || 0}>:`
            : ask === 'q'
              ? `Расход, м³/ч <${flow}>:`
              : ask === 's'
                ? `Система (${S.vent.systems.map(s => s.id).join(', ')}) <${sys}>:`
                : `${!pts.length ? (flex ? 'Гибкая подводка: щелчок по патрубку или точка' : 'Начало воздуховода: точка или патрубок') : 'Следующая точка или патрубок'} (${sys}, ${secTxt(full())}${flex ? ' гибкий' : ''}, ${flow} м³/ч, ось ${Math.round(z)}${!flex && mkDuct.slope ? `, уклон ${mkDuct.slope} %` : ''}${!flex && mkDuct.rise45 ? ', подъём под 45°' : ''}) или [Сечение/Высота (подъём, опуск)/Уклон/45/Система/Расход/${flex ? 'Жёсткий' : 'Гибкий'}/${mkDuct.pvc ? 'Металл' : 'ПВХ'}${pts.length ? '/Отменить' : ''}]:`,
    hasValue: () => ask === 'z' || ask === 'q' || ask === 'sl',
    onValue(v) {
      if (ask === 'sl') {
        mkDuct.slope = Math.max(-5, Math.min(5, Math.round(v * 10) / 10));
        if (Math.abs(v) > 5) log('Уклон до 5 %: больше — это поворот отводом (команда «Высота»), не уклон', true);
      }
      if (ask === 'z') {
        // a new height in the middle of a run: a rigid duct makes a vertical step at the last point, a flexible one
        // goes on with a slope to the next point
        if (pts.length && Math.abs(v - z) > 1) {
          if (flex) log(`Следующая точка на отметке ${Math.round(v)} — гибкий пойдёт к ней плавным уклоном`);
          else if (mkDuct.rise45 && pts.length >= 2) {
            // a change of height by two 45° elbows: a sloped run at 45° (as long in plan as it rises), then level again
            const last = pts[pts.length - 1],
              a = pts[pts.length - 2],
              u = nrm(sub(last, a)),
              L = Math.abs(v - z);
            put(last, z);
            put(add(last, mul(u, L)), v);
            log(`${v > z ? 'Подъём' : 'Опуск'} под 45° на ${Math.round(L)} мм: отвод 45°, косой участок, отвод 45°`);
          } else {
            put(pts[pts.length - 1], v);
            log(
              `${v > z ? 'Подъём' : 'Опуск'} на ${Math.abs(Math.round(v - z))} мм в этой точке — дальше на отметке ${Math.round(v)}`
            );
          }
        } else mkDuct.z = v;
        z = v;
      }
      if (ask === 'q' && v > 0) {
        flow = v;
        mkDuct.flow = v;
      }
      ask = null;
    },
    onInput(s) {
      // the flat PVC system: a 50×100 channel (or the chosen standard size), counted in its own parts
      if (!ask && /^(пвх|pvc)$/i.test(s.trim())) {
        mkDuct.pvc = true;
        if (!(sec.shape === 'rect' && PVC_SIZES.some(([a, b]) => a === sec.w && b === sec.hh)))
          sec = mkDuct.sec = { shape: 'rect', w: 100, hh: 50 };
        log(
          'Плоский канал ПВХ ' + secTxt(full()) + ': каналы по 2 м, соединители, колена, переходники — в спецификации'
        );
        return true;
      }
      if (!ask && /^45$/.test(s.trim())) {
        mkDuct.rise45 = !mkDuct.rise45;
        log(
          mkDuct.rise45
            ? 'Подъём и опуск — под 45° (два отвода 45°)'
            : 'Подъём и опуск — вертикальным участком (два отвода 90°)'
        );
        return true;
      }
      if (!ask && /^(металл|оцинковка|metal)$/i.test(s.trim())) {
        mkDuct.pvc = false;
        log('Воздуховоды из оцинкованной стали');
        return true;
      }
      if (ask === 'sec') {
        const p = secParse(s);
        if (p) {
          sec = p;
          mkDuct.sec = p;
          ask = null;
        } else log('Пример: 160 или 200x100', true);
        return true;
      }
      if (ask === 's') {
        const sy = S.vent.systems.find(x => x.id.toLowerCase() === s.trim().toLowerCase());
        if (sy) {
          sys = sy.id;
          S.vent.cur = sys;
          ask = null;
        } else log('Нет такой системы', true);
        return true;
      }
      if (kw(s, 'с', 'сечение')) {
        ask = 'sec';
        return true;
      }
      if (kw(s, 'у', 'уклон', 'slope')) {
        ask = 'sl';
        return true;
      }
      if (kw(s, 'г', 'гибкий')) {
        flex = true;
        return true;
      }
      if (kw(s, 'ж', 'жёсткий', 'жесткий')) {
        flex = false;
        return true;
      }
      if (kw(s, 'в', 'высота', 'h')) {
        ask = 'z';
        return true;
      }
      if (kw(s, 'си', 'система')) {
        ask = 's';
        return true;
      }
      if (kw(s, 'о', 'отменить', 'u') && pts.length) {
        pts.pop();
        return true;
      }
      return false;
    },
    onPoint(p) {
      if (ask) return;
      // a spigot of a unit: the duct takes its Ø, system and height and starts (or ends) at its end
      // the spigot the duct started from does not end it (a short first leg next to it)
      const sp = spigotAt(p, null, q => !!startSp && q.e === startSp.e && q.n === startSp.n);
      if (sp) {
        const q = P(sp.p[0], sp.p[1]),
          zs = Math.round(sp.p[2]),
          vert = Math.abs(sp.dir[2]) > 0.5;
        if (!pts.length) {
          startSp = sp;
          sec = sp.shape === 'rect' ? { shape: 'rect', w: sp.w, hh: sp.hh } : { shape: 'round', d: sp.d };
          if (sp.sys) sys = sp.sys;
          put(q, zs);
          if (vert && flex) {
            // a flexible duct leaves a vertical spigot straight for 200 mm, then a free route to the height wanted
            const ex = zs + sp.dir[2] * 200,
              want = mkDuct.z ?? ex;
            put(q, ex);
            z = (want - zs) * sp.dir[2] > 120 ? want : ex;
          } else if (vert) {
            // a spigot that looks up or down: straight out of it first, then the run at its own height
            const want = mkDuct.z ?? zs + sp.dir[2] * 250;
            z = (want - zs) * sp.dir[2] > 120 ? want : zs + sp.dir[2] * 250;
            put(q, z);
          } else z = zs;
          log(
            `От патрубка «${sp.n}»: ${sp.shape === 'rect' ? sp.w + '×' + sp.hh : 'Ø' + sp.d}${sp.sys ? ', ' + sp.sys : ''}, ${vert ? `вертикально до отметки ${Math.round(z)}` : 'ось ' + zs}`
          );
          return;
        }
        if (flex) {
          // a flexible duct comes onto a vertical spigot by a straight exit of 200 mm, onto a level one by a slope
          if (vert) put(q, zs + sp.dir[2] * 200);
          put(q, zs);
          return fin();
        }
        // onto a vertical spigot the duct comes from straight above (or below) it: the run first goes over its end
        if (vert && (z - zs) * sp.dir[2] < 120) {
          z = zs + sp.dir[2] * 250;
          put(pts[pts.length - 1], z);
        }
        if (vert || Math.abs(zs - z) > 1) put(q, z);
        else if (!vert && pts.length) {
          // onto a level spigot the duct comes along its axis: the last 100–150 mm are straight
          const d2 = nrm(P(sp.dir[0], sp.dir[1])),
            last = pts[pts.length - 1],
            v = sub(last, q),
            al = dot(v, d2);
          if (Math.abs(v.x * d2.y - v.y * d2.x) > Math.max(1, Math.abs(al)) * 0.052)
            put(add(q, mul(d2, exitLen(al))), z);
        }
        put(q, zs);
        return fin();
      }
      if (!pts.length || dist(p, pts[pts.length - 1]) > 1e-6) {
        // out of a level spigot a rigid duct goes straight along its axis for 100–150 mm, then it turns
        if (startSp && pts.length === 1 && !flex && Math.abs(startSp.dir[2]) <= 0.5) {
          const d2 = nrm(P(startSp.dir[0], startSp.dir[1])),
            v = sub(p, pts[0]),
            al = dot(v, d2);
          if (Math.abs(v.x * d2.y - v.y * d2.x) > Math.max(1, Math.abs(al)) * 0.052) {
            const ex = exitLen(al);
            put(add(pts[0], mul(d2, ex)), pts[0].z);
          }
        }
        const q = ductSnap(p);
        put(q, slopeZ(q));
        if (!flex && mkDuct.slope) z = pts[pts.length - 1].z;
      }
    },
    onEnter() {
      if (ask) {
        ask = null;
        return;
      }
      return fin();
    },
    preview(cur) {
      if (pts.length && !ask)
        drawDuct(
          {
            type: 'duct',
            pts: ductRisers(pts.concat([Object.assign(ductSnap(P(cur.x, cur.y)), { z })])),
            ...full(),
            z,
            sys,
            flow,
            flex
          },
          'ghost'
        );
    }
  };
}
/**
 * The command of a door, a window and a curtain wall: a click on a wall puts it into the nearest free place.
 * @param {string} kind 'door' | 'window' | 'vitrage'
 * @param {string} [top] shape of the top of a window: 'arch' — an arched one (openings/opening-outline.js WIN_TOP)
 */
function mkOpening(kind, top) {
  // «vitrage» — an aluminium glazing: a window element with cfg.kind 'alu', floor to almost ceiling by default
  const V = kind === 'vitrage';
  if (V) kind = 'window';
  const D = kind === 'door';
  // the arched top: the key of the element, the sizes of a new one fit a semicircle
  let shape = D ? '' : top || '';
  const form = () => (shape ? { shape } : {});
  const mkCfg = () => {
    if (D) return defDoorCfg();
    return V ? winAluCfg(w, h, shape) : defWinCfg(w);
  };
  let w = D ? mkOpening.dw || 866 : V ? mkOpening.vw || (shape ? 2400 : 3000) : mkOpening.ww || 1500,
    h = D ? 2041 : V ? Math.min(2600, (S.ceil || 2700) - 100) : 1500;
  const sill = D || V ? 0 : 900;
  let ask = null;
  const find = p => {
    let best = null,
      bd = Infinity;
    for (const e of query('wall')) {
      if (!pickable(e)) continue;
      const d = dist(segPt(e.a, e.b, p), p);
      if (d < Math.max(e.th / 2 + 10 / view.k, 16 / view.k) && d < bd) {
        bd = d;
        best = e;
      }
    }
    if (!best) return null;
    if (best.arc && Math.abs(best.arc) >= 1)
      return { err: 'Дверь и окно на кривую стену не ставятся — только на прямую', wall: best.id };
    const wi = wallInfo(best);
    if (wi.L < w)
      return { err: `Стена короче проёма (${Math.round(wi.L)} мм < ширина ${Math.round(w)} мм)`, wall: best.id };
    // beside a neighbour: to the nearest free place; nowhere free — refused
    const t0 = clamp(dot(sub(p, best.a), wi.u), w / 2, wi.L - w / 2);
    const t = XT.door.slot(best, t0, { w, h, sill });
    if (t == null) return { err: 'На стене нет свободного места: проём не помещается рядом с другими', wall: best.id };
    return { host: best, t, side: dot(sub(p, best.a), wi.n) >= 0, moved: Math.abs(t - t0) > 0.5 };
  };
  // a refusal is said once per wall while the cursor hovers, and at every click
  const said = f => {
    if (f && f.err && find.warned !== f.wall) log(f.err, true);
    find.warned = f && f.err ? f.wall : null;
    return f && !f.err ? f : null;
  };
  return {
    name: kind,
    noSnap: true,
    prompt: () =>
      ask
        ? `${ask === 'w' ? 'Ширина' : 'Высота'} <${ask === 'w' ? w : h}>:`
        : `Укажите место на стене (${shape ? 'арка ' : ''}${w}×${h}) или [Ширина/Высота${D ? '' : shape ? '/Прямой верх' : '/Арка'}]:`,
    hasValue: () => !!ask,
    onValue(v) {
      if (v > 0) {
        if (ask === 'w') {
          w = v;
          if (D) mkOpening.dw = v;
          else if (V) mkOpening.vw = v;
          else mkOpening.ww = v;
        } else h = v;
      }
      ask = null;
    },
    onInput(s) {
      if (kw(s, 'ш', 'ширина', 'w')) {
        ask = 'w';
        return true;
      }
      if (kw(s, 'в', 'высота', 'h')) {
        ask = 'h';
        return true;
      }
      if (!D && kw(s, 'а', 'арка', 'arch')) return ((shape = 'arch'), true);
      if (!D && kw(s, 'п', 'прямой', 'rect')) return ((shape = ''), true);
      return false;
    },
    onPoint(p) {
      if (ask) return;
      if (shape && h < w / 2) {
        h = Math.ceil(w / 2);
        log(`Высота арочного окна не меньше половины ширины — принято ${h} мм`, true);
      }
      const f0 = find(p);
      find.warned = null;
      const f = said(f0);
      if (!f) {
        if (!f0) log('Укажите точку на стене', true);
        return;
      }
      if (f.moved) log('Место занято — проём сдвинут к ближайшему свободному');
      addEnt({
        type: kind,
        host: f.host.id,
        t: f.t,
        w,
        h,
        sill,
        flip: D ? !f.side : false,
        hand: false,
        ...form(),
        cfg: mkCfg(),
        layer: ensureLayer(D ? 'Двери' : 'Окна')
      });
    },
    onEnter() {
      if (ask) {
        ask = null;
        return;
      }
      return 'end';
    },
    preview(cur) {
      const f = said(find(cur));
      if (f)
        drawOpening(
          {
            type: kind,
            host: f.host.id,
            t: f.t,
            w,
            h,
            sill,
            flip: !f.side,
            hand: false,
            ...form(),
            ...(V ? { cfg: mkCfg() } : {})
          },
          'ghost'
        );
    }
  };
}
function mkSlab(top) {
  const pts = [];
  let picking = false,
    room = !!top;
  const mk = pp => {
    // the slab of the level: its top at the level's slab top, its thickness from the level settings;
    // a ceiling slab (top): over the level, its bottom where the floor slab of the level above would be
    const lv = typeof lvCur === 'function' ? lvCur() : null;
    const th = (lv && lv.slab) || 200;
    let z = lv ? lv.top : 0;
    if (top) {
      const t = ceilSlabTop(pp);
      if (t.dup) {
        log(
          `Над этим местом уже есть плита этажа «${t.dup.n}». В 3D её видно, когда показаны этажи выше: меню этажа → «3D: все этажи»`,
          true
        );
        return 'end';
      }
      z = t.z;
    }
    const e = addEnt({
      type: 'slab',
      pts: pp,
      th,
      z,
      ...(top ? { role: 'ceil', name: 'Плита потолка' } : {}),
      layer: ensureLayer('Перекрытия')
    });
    const o = slabOutline(e);
    if (top) log(`Плита потолка: низ на отметке ${Math.round(z - th)} мм от пола этажа, толщина ${th} мм`);
    else if (o !== e.pts) log('Перекрытие доведено до наружных граней стен — опирается на стены по их толщине');
    return 'end';
  };
  // over / under the whole level: along the outer faces of its walls
  const levelSlab = () => {
    const fp = wallsFootprint();
    if (!fp || fp.length < 3) {
      log('Не нашёл замкнутого контура стен этажа — обведите плиту точками', true);
      return 'end';
    }
    return mk(fp.map(p => P(Math.round(p.x), Math.round(p.y))));
  };
  return {
    name: top ? 'ceilslab' : 'slab',
    bar: () =>
      pts.length
        ? null
        : [
            { n: 'Помещение', on: room, a: () => ((room = true), (picking = false)), t: 'Щелчок внутри помещения' },
            { n: 'Контур', on: !room && !picking, a: () => ((room = false), (picking = false)), t: 'По точкам' },
            { n: 'Полилиния', on: picking, a: () => ((picking = true), (room = false)), t: 'Замкнутая полилиния' },
            ...(top
              ? [{ n: 'Весь этаж', on: false, a: () => finishIf(levelSlab()), t: 'По наружным граням стен этажа' }]
              : [])
          ],
    base: () => pts[pts.length - 1],
    prompt: () =>
      picking
        ? 'Выберите замкнутую полилинию:'
        : room
          ? top
            ? 'Плита потолка: щелчок в помещении — над ним, Enter — над всем этажом, или [Контур/Объект]:'
            : 'Щелчок внутри помещения — перекрытие по его контуру, до наружных граней стен:'
          : !pts.length
            ? `Первая точка контура ${top ? 'плиты потолка' : 'перекрытия'} или [Объект/Помещение${top ? '/Этаж' : ''}]:`
            : pts.length < 3
              ? 'Следующая точка:'
              : 'Следующая точка или Enter — замкнуть:',
    onPoint(p) {
      if (room) {
        const poly = roomPolyAt(p);
        if (poly && poly.length > 2) return mk(poly.map(q => P(q.x, q.y)));
        log('Здесь нет замкнутого помещения', true);
        return;
      }
      if (picking) {
        const e = pickAt(p, x => x.type === 'pline' && x.closed);
        if (e) return mk(e.pts.slice());
        log('Нужна замкнутая полилиния', true);
        return;
      }
      pts.push(p);
    },
    onInput(s) {
      if (!pts.length && kw(s, 'о', 'объект', 'o')) {
        picking = true;
        room = false;
        return true;
      }
      if (!pts.length && kw(s, 'п', 'помещение', 'r')) {
        room = true;
        return true;
      }
      if (!pts.length && kw(s, 'к', 'контур', 'c')) {
        room = false;
        return true;
      }
      if (!pts.length && kw(s, 'э', 'этаж', 'l')) return levelSlab();
      return false;
    },
    onEnter() {
      if (pts.length >= 3) return mk(pts.slice());
      if (top && !pts.length) return levelSlab();
      return 'end';
    },
    preview(cur) {
      if (pts.length && !picking) drawEnt({ type: 'pline', pts: pts.concat([cur]), closed: pts.length >= 2 }, 'ghost');
    }
  };
}
export function mkInsert(aid) {
  mkInsert.last = aid;
  const a = ASSETS.get(aid);
  let rot = mkInsert.rot || 0,
    ask = false;
  return {
    name: 'insert',
    base: () => null,
    prompt: () => (ask ? `Угол поворота <${fmt(rot / D2R)}>:` : `Точка вставки «${a ? a.name : '?'}» или [Поворот]:`),
    hasValue: () => ask,
    onValue(v) {
      rot = mkInsert.rot = v * D2R;
      ask = false;
    },
    onInput(s) {
      if (kw(s, 'п', 'поворот', 'r')) {
        ask = true;
        return true;
      }
      return false;
    },
    onPoint(p) {
      if (ask || !a) return;
      addEnt({ type: 'inst', asset: aid, p, rot, z: a.defZ || 0, layer: ensureLayer(a.cat || 'Мебель') });
    },
    onEnter() {
      if (ask) {
        ask = false;
        return;
      }
      return 'end';
    },
    preview(cur) {
      if (a) drawEnt({ type: 'inst', asset: aid, p: cur, rot, z: 0, layer: a.cat }, 'ghost');
    }
  };
}

export const CMDS = {
  line: { t: 'ОТРЕЗОК', m: mkLine, a: ['l', 'line', 'отр', 'отрезок'] },
  pline: { t: 'ПЛИНИЯ', m: mkPline, a: ['pl', 'pline', 'пл', 'плиния', 'полилиния'] },
  rect: { t: 'ПРЯМОУГ', m: mkRect, a: ['rec', 'rect', 'rectang', 'пря', 'прямоуг'] },
  circle: { t: 'КРУГ', m: mkCircle, a: ['c', 'circle', 'кр', 'круг'] },
  arc: { t: 'ДУГА', m: () => mkArc(), a: ['a', 'arc', 'ду', 'дуга'] },
  text: { t: 'ТЕКСТ', m: mkText, a: ['t', 'dt', 'text', 'те', 'текст'] },
  dim: { t: 'РЗМЛИНЕЙНЫЙ', m: mkDim, a: ['dim', 'dli', 'dimlinear', 'раз', 'размер', 'рзм'] },
  move: { t: 'ПЕРЕНЕСТИ', m: () => mkMove(false), a: ['m', 'move', 'пере', 'перенести'] },
  copy: { t: 'КОПИРОВАТЬ', m: () => mkMove(true), a: ['co', 'cp', 'copy', 'ко', 'копировать'] },
  rotate: { t: 'ПОВЕРНУТЬ', m: mkRotate, a: ['ro', 'rotate', 'пов', 'повернуть'] },
  erase: { t: 'СТЕРЕТЬ', m: mkErase, a: ['e', 'erase', 'сотри', 'стереть'] },
  pan: { t: 'ПАН', m: mkPan, a: ['p', 'pan', 'пан'] },
  zoomext: {
    t: 'ПОКАЗАТЬ ВСЁ',
    m: () => {
      zoomExtents();
      return null;
    },
    a: ['z', 'ze', 'zoom', 'показать']
  },
  undo: {
    t: 'ОТМЕНИТЬ',
    m: () => {
      undo();
      return null;
    },
    a: ['u', 'undo', 'отменить']
  },
  redo: {
    t: 'ВЕРНУТЬ',
    m: () => {
      redo();
      return null;
    },
    a: ['redo', 'вернуть']
  },
  wall: { t: 'СТЕНА', m: mkWall, a: ['wa', 'wall', 'ст', 'стена'], d: wallRepeatInfo },
  door: { t: 'ДВЕРЬ', m: () => mkOpening('door'), a: ['dr', 'door', 'дв', 'дверь'] },
  window: { t: 'ОКНО', m: () => mkOpening('window'), a: ['win', 'window', 'ок', 'окно'] },
  vitrage: { t: 'ВИТРАЖ', m: () => mkOpening('vitrage'), a: ['vitrage', 'curtainwall', 'витраж'] },
  winarch: {
    t: 'ОКНОАРКА',
    m: () => mkOpening('window', 'arch'),
    a: ['winarch', 'окноарка', 'арочноеокно', 'окно арочное']
  },
  vitrarch: { t: 'ВИТРАЖАРКА', m: () => mkOpening('vitrage', 'arch'), a: ['vitrarch', 'витражарка', 'витраж арочный'] },
  slab: { t: 'ПЕРЕКРЫТИЕ', m: () => mkSlab(false), a: ['sl', 'slab', 'перекр', 'перекрытие', 'плита'] },
  ceilslab: {
    t: 'ПЛИТАПОТОЛКА',
    m: () => mkSlab(true),
    a: ['ceilslab', 'плитапотолка', 'плита потолка', 'перекрытие сверху', 'потолочная плита']
  },
  catalog: {
    t: 'КАТАЛОГ',
    m: () => {
      openCatalog();
      return null;
    },
    a: ['i', 'insert', 'cat', 'вст', 'вставить', 'каталог']
  },
  v3d: {
    t: '3D',
    m: () => {
      setView('3d');
      return null;
    },
    a: ['3d', '3д']
  },
  vplan: {
    t: 'ПЛАН',
    m: () => {
      setView('plan');
      return null;
    },
    a: ['plan', 'план']
  },
  vspec: {
    t: 'СПЕЦИФИКАЦИЯ',
    m: () => {
      setView('spec');
      return null;
    },
    a: ['spec', 'спец', 'спецификация']
  },
  import: {
    t: 'ИМПОРТ',
    m: () => {
      pickFile();
      return null;
    },
    a: ['imp', 'import', 'импорт']
  },
  finish: { t: 'ОТДЕЛКА', m: () => mkFinish(), a: ['otd', 'finish', 'отд', 'отделка', 'покраска', 'краска', 'панели'] },
  socket: { t: 'РОЗЕТКА', m: () => mkDevice('socket'), a: ['so', 'socket', 'роз', 'розетка'] },
  switch: { t: 'ВЫКЛЮЧАТЕЛЬ', m: () => mkDevice('switch'), a: ['sw', 'switch', 'выкл', 'выключатель'] },
  light: { t: 'СВЕТИЛЬНИК', m: () => mkDevice('light'), a: ['lt', 'light', 'свет', 'светильник'] },
  eq: { t: 'ЩИТ / КОРОБКА', m: () => mkDevice('eq'), a: ['eq', 'щит', 'коробка'] },
  wire: { t: 'ПРОВОД', m: mkWire, a: ['wi', 'wire', 'cable', 'пров', 'провод', 'кабель', 'трасса'] },
  duct: { t: 'ВОЗДУХОВОД', m: mkDuct, a: ['du', 'duct', 'возд', 'воздуховод'] },
  vterm: {
    t: 'ВЕНТ. УСТРОЙСТВО',
    m: () => mkDevice('vterm'),
    a: ['vt', 'vent', 'вент', 'диффузор', 'решетка', 'решётка']
  },
  walltypes: {
    t: 'ТИПЫ СТЕН',
    m: () => {
      openWT();
      return null;
    },
    a: ['wt', 'типы', 'типстен']
  },
  mep: {
    t: 'ИНЖЕНЕРИЯ',
    m: () => {
      openMEP();
      return null;
    },
    a: ['mep', 'инж', 'инженерия']
  },
  profiles: {
    t: 'ПРОФИЛИ',
    m: () => {
      openProfiles();
      return null;
    },
    a: ['prof', 'profiles', 'профили']
  }
};
const RU = 'йцукенгшщзфывапролдячсмить',
  EN = 'qwertyuiopasdfghjklzxcvbnm';
const translit = s =>
  s
    .split('')
    .map(ch => {
      const i = RU.indexOf(ch);
      return i >= 0 ? EN[i] : ch;
    })
    .join('');
/** A command word for comparison: lower case, «ё» = «е». */
const cmdWord = s => String(s).trim().toLowerCase().replace(/ё/g, 'е');
/** All the names of a command (the title and the aliases) as comparison words. */
const cmdNames = v => [...v.a, v.t].filter(Boolean).map(cmdWord);
/**
 * The command a typed line stands for, or null. The whole line is tried first as a name or alias (with its spaces, in
 * the Latin layout too), then without the spaces («тёплый пол» → «тёплыйпол»).
 */
export function resolveCmd(s) {
  s = cmdWord(s);
  // a name as the program prints it in the journal («Команда: ЩИТ / КОРОБКА») works as typed input too
  const tries = [s, cmdWord(translit(s)), s.replace(/\s+/g, '')];
  for (const t of tries) {
    if (!t) continue;
    for (const [k, v] of Object.entries(CMDS))
      if (cmdNames(v).some(n => n === t || (t === tries[2] && n.replace(/\s+/g, '') === t))) return k;
  }
  return null;
}
/** Does some command name or alias continue the typed text with more words («тёплый» → «тёплый пол»)? Then a space is part of the line. */
export function cmdContinues(s) {
  const t = cmdWord(s).replace(/\s+/g, '');
  if (!t) return false;
  return Object.values(CMDS).some(v =>
    cmdNames(v).some(n => n.length > t.length && n.replace(/\s+/g, '').startsWith(t))
  );
}
/** Instant commands (view, undo, dialogs, screen visibility): they are neither repeated by Enter nor counted as recent tools. */
const NO_REPEAT = [
  'undo',
  'redo',
  'v3d',
  'vplan',
  'vspec',
  'zoomext',
  'zoomsel',
  'rotscr',
  'hidesel',
  'hideoth',
  'hideall',
  'hideoff',
  'catalog',
  'import',
  'walltypes',
  'mep',
  'profiles',
  'panel',
  'coll',
  'nv',
  'views'
];
/** Hides a floating window by its id; true when it was open. */
export function closeFloatWindow(id) {
  const el = typeof document !== 'undefined' && document.getElementById ? document.getElementById(id) : null;
  if (!el || el.hidden) return false;
  el.hidden = true;
  return true;
}
export function startCmd(name, inst) {
  // a toolbar group id (not a command): start its first tool
  if (!inst && !CMDS[name] && typeof GRP !== 'undefined' && GRP[name]) {
    const g = GRP[name];
    const m = typeof g.m === 'function' ? g.m() : g.m;
    const f = m && m[0];
    if (typeof f === 'string') return startCmd(f);
    if (f && f.run) return f.run();
    if (f && f.cmd) return startCmd(f.cmd);
  }
  if (commandsState.cmd) endCmd(true);
  // the floating window of the array belongs to its command: another command closes it (the pick of its centre/path is its own step)
  if (name !== 'arraypick') closeFloatWindow('arraymenu');
  const def = CMDS[name] || { t: 'ВСТАВИТЬ' };
  log('Команда: ' + def.t);
  if (CMDS[name] && !NO_REPEAT.includes(name)) lastCmd = name;
  if (!NO_REPEAT.includes(name)) noteRun(name, inst);
  const c = inst || (def.m ? def.m() : null);
  if (c) {
    commandsState.cmd = c;
    pickingState.box = null;
    if (c.onPoint || c.selecting) {
      if ((sceneState.viewMode === '3d' && !c.pick3) || sceneState.viewMode === 'spec')
        setView(sceneState.viewMode === '3d' ? 'split' : 'plan');
    }
  }
  refreshPrompt();
  syncTools();
  dirty();
}
export function endCmd() {
  DYN.len = null;
  if (!commandsState.cmd) return;
  if (commandsState.cmd.cleanup)
    try {
      commandsState.cmd.cleanup();
    } catch (_) {}
  commandsState.cmd = null;
  commandsState.tmp = null;
  commandsState.ovr = null;
  snappingState.parDir = null;
  snappingState.tracked = [];
  snappingState.acqKey = null;
  clearTimeout(acqTimer);
  refreshPrompt();
  syncTools();
  updateProps();
  dirty();
}
export function finishIf(r) {
  if (r === 'end') endCmd();
  refreshPrompt();
  dirty();
}
/** A point of input without the noise of the computation (polar and ortho tracking give 4000.000000000001): rounded to 1e-6 mm; the same object when nothing changes. */
function cleanPt(p) {
  if (!p || typeof p.x !== 'number' || typeof p.y !== 'number') return p;
  const x = Math.round(p.x * 1e6) / 1e6,
    y = Math.round(p.y * 1e6) / 1e6;
  return x === p.x && y === p.y ? p : { ...p, x, y };
}
export function deliverPoint(p) {
  if (typeof W3 !== 'undefined' && V3.inited && !commandsState.cmd) clear3pick();
  if (commandsState.cmd && DYN.len != null) {
    p = dynPt(p);
    DYN.len = null;
  }
  p = cleanPt(p);
  // a point beyond ±10 km (or NaN/Infinity) never reaches a command: it would be stored in the document
  if (!ptSane(p)) {
    log('Точка за пределами допустимого: не больше 10 км (1e7 мм) от начала координат', true);
    return;
  }
  commandsState.ovr = null;
  snappingState.parDir = null;
  if (commandsState.tmp) {
    if (commandsState.tmp.k === 'from') {
      if (!commandsState.tmp.base) {
        commandsState.tmp.base = p;
        refreshPrompt();
        dirty();
        return;
      }
      commandsState.tmp = null;
      return finishIf(commandsState.cmd.onPoint(p));
    }
    if (commandsState.tmp.k === 'm2p') {
      commandsState.tmp.pts.push(p);
      if (commandsState.tmp.pts.length < 2) {
        refreshPrompt();
        dirty();
        return;
      }
      const m = mid(commandsState.tmp.pts[0], commandsState.tmp.pts[1]);
      commandsState.tmp = null;
      return finishIf(commandsState.cmd.onPoint(m));
    }
  }
  return finishIf(commandsState.cmd.onPoint(p));
}
