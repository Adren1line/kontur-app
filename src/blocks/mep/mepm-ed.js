/**
 * blocks/mep/mepm-ed
 *
 * The editor of the MEP mode: the common editor of an assembly (blocks/assembly/asm-ed.js — the same one the constructor of the collector works on) over the
 * adapter of the main 3D scene (mepm-view.js) and of the operations of an element «asm», and the commands the mode adds to it by the table of tools:
 * «ins» — a part of the palette into the port under the cursor or into the active port (the chain; Tab — the next port of the part, R or a typed number —
 * the turn about the axis of the port), into the port of a fixture or of a riser (the assembly starts there and is docked), into a pipe (a tee — the branch
 * into a cut) or free; «line» — a pipe by a line from a port or a point to a point, cut into the pipes of the series; «clamp» — a fastener at a point of a
 * pipe; «wallpt» — the point of a fastener on the wall. Every change is one undo step of the document (asmDo / asmAdd).
 */
import { S, documentState } from '../../core/document.js';
import { P } from '../../core/geom.js';
import { changed, pushUndo, redo, undo } from '../../core/history.js';
import {
  asmAdd,
  asmBranch,
  asmChecks,
  asmConnect,
  asmCopy,
  asmDisconnect,
  asmDo,
  asmDocks,
  asmEditor,
  asmGroup,
  asmInsertFree,
  asmLine,
  asmLinkOf,
  asmMove,
  asmPart,
  asmSetLen,
  asmSwap,
  asmSys,
  asmUndock,
  asmViewOf,
  asmW,
  asmXf
} from '../assembly/index.js';
import { LV, lvCur } from '../building/index.js';
import { placeOnWall } from '../commands/index.js';
import { log } from '../uikit/index.js';
import { V3, req3 } from '../view3d/index.js';
import { mepmAlignChain, mepmAlignPlan } from './mepm-align.js';
import {
  MEPM,
  mepmAsm,
  mepmCfg,
  mepmDelete,
  mepmDockAll,
  mepmInsert,
  mepmLenKeep,
  mepmLockGuard,
  mepmLockSet,
  mepmSetSlope,
  mepmStartAt,
  mepmSub,
  mepmSys,
  mepmTurn
} from './mepm-core.js';
import { mepmLevelLinks, mepmLevelSync } from './mepm-levels.js';
import {
  MEPR,
  MEPRV,
  MEP_RSTEE,
  mepmRiser,
  mepmRiserDel,
  mepmRiserField,
  mepmRiserLeave,
  mepmRiserMark,
  mepmRiserPipeAt,
  mepmRiserR,
  mepmRiserSelected,
  mepmRiserSync,
  mepmRiserTake,
  mepmRiserTee,
  mepmRiserTurn,
  mepmRiserWhole
} from './mepm-riser.js';
import { skBuildAsync } from './mepm-sketch-build.js';
import { MEP_SKETCH, MSK, MSKV, MSK_HINT, skCmd } from './mepm-sketch-ed.js';
import {
  MEPV,
  mepmAxisT,
  mepmDraw,
  mepmPickAt,
  mepmProjW,
  mepmRay,
  mepmRect,
  mepmSurfAt,
  mepmViewData,
  mepmW,
  mepmXPortAt
} from './mepm-view.js';
import { mepmNarrowAt, mepmSkEnd, mepmWiden } from './mepm-widen.js';
import { mepsimLookAt } from './mepsim-view.js';

/** What the panels of the mode give to the editor (mepm-ui.js fills it): side(), toolbar(), hint(text), dyn(ch, label). */
export const MEPUI = { side() {}, toolbar() {}, hint() {}, dyn() {}, progress() {} };
/** The remarks of the assembly being edited (asmChecks), refreshed after every change. */
export const MEPC = { list: [], ver: -1 };

const MEP_HINT = {
  none: 'Щелчок по стояку — взять его целиком (кольцо — повернуть, квадрат на полу — перенести), ещё щелчок — его деталь. Щелчок по детали — выбрать её (Shift — добавить, двойной щелчок — всё соединённое); по порту — сделать его активным. Деталь в палитре слева — вставить. Поворот выбранной: R 15°, Q 45°, W 90°, F 180° (Shift — обратно); L — закрепить / открепить. Esc — выйти из режима.',
  ins: 'Вставка: щелчок по свободному порту (кольцо), по выпуску прибора или стояку (квадрат), по трубе (тройник встанет в разрыв) или в любом месте — деталь встанет в активный порт. Tab — другой порт детали; поворот вокруг оси порта: R — 15°, Q — 45°, W — 90°, F — 180° (Shift — обратно); число — угол поворота.',
  line: 'Труба линией: первая точка — порт, выпуск прибора или точка; вторая — точка, порт или число (длина, мм). Программа нарежет линию на трубы серии. X / Y / Z — вести по оси, Esc — закончить.',
  move1: 'Перенести: выберите детали, затем команду.',
  moveB: 'Перенести: укажите базовую точку (порты, центры, концы).',
  moveT:
    'Перенести: вторая точка, или число — длина вдоль направления курсора, или три числа dx dy dz. X / Y / Z — зафиксировать ось. Esc — отмена.',
  conn: 'Соединить: щелчок по порту первой детали (она переедет), затем по порту второй.',
  connB: 'Соединить: теперь порт второй детали, к которой стыкуется первая.',
  disc: 'Разъединить: щелчок по соединённому порту (зелёная точка).',
  pipe: '',
  clamp:
    'Крепление: укажите точку на трубе — хомут серии встанет на неё и дотянется шпилькой до ближайшей стены или плиты.',
  wallpt: 'Точка крепления на стене: укажите новую точку на стене или плите.',
  riser:
    'Стояк: укажите точку на полу — у стены стояк встанет к ней с зазором под хомут; затем Enter (этот этаж) или этажи «с … по …» / отметки низа и верха.',
  riser2:
    'Стояк: Enter — на этом этаже; два числа — этажи «с … по …» (1 — нижний) или отметки низа и верха, мм от пола этажа. Esc — другая точка.',
  rstee: 'Тройник стояка: щёлкните по трубе стояка на нужной высоте. Esc — отмена.',
  wpwall: 'Рабочая плоскость: щёлкните по стене.',
  wpfree: 'Рабочая плоскость по двум точкам: первая точка на полу.',
  align:
    'Выставить: щёлкните по первому порту — свободному порту сборки, который нужно подвести. Esc — выйти из команды.',
  align2:
    'Выставить: теперь второй порт — свободный порт сборки или выпуск прибора / стояка. Подсвечены детали, которые программа может менять: длины труб, повороты фитингов, уклон; закреплённые не трогаются. Esc — другой первый порт.',
  align3:
    'Выставить: призрак — результат. Enter или «Применить» — применить одним шагом, Esc или «Отмена» — отказаться.',
  sketch: MSK_HINT,
  wpset:
    'Вертикальная рабочая плоскость: «Труба» и вставка детали ведутся в ней (привязка к сетке и ортогональ — вдоль плоскости и вверх), «По нормали» — вид поперёк неё. П — следующая плоскость.'
};

/**
 * The turn step of a key of the mode, degrees (0 — not a turn key): R — 15°, Q — 45°, W — 90°, F — 180°; Shift — the other way (the Russian layout:
 * К, Й, Ц, А). The same keys turn the part being inserted about the axis of its port and the selected part about its joined port.
 */
function mepmTurnStep(ev) {
  const k = String(ev.key || '').toLowerCase();
  const deg = { r: 15, к: 15, q: 45, й: 45, w: 90, ц: 90, f: 180, а: 180 }[k] || 0;
  return deg && deg !== 180 && ev.shiftKey ? -deg : deg;
}
/** The kit of the system of the mode. */
const mepmKit = () => (mepmSys() || { kit: { ports: () => [] } }).kit;
/** The point a moved along d by s. */
const mepmAt = (a, d, s) => [a[0] + d[0] * s, a[1] + d[1] * s, a[2] + d[2] * s];
/** A deep copy of plain data. */
const mepmClone = x => JSON.parse(JSON.stringify(x));

/**
 * Rebuilds the state of the mode after the document changed (an operation, an undo, a redo): the assembly is read again, the ids that are gone leave the
 * selection, the active port stays only while it is free, the remarks, the overlay and the panels are refreshed.
 */
export function mepmRefresh() {
  if (!MEPM.on) return;
  const st = MEPM.ed;
  let e = mepmAsm();
  if (!e) MEPM.asm = null;
  e = mepmAsm();
  st.sel = e ? st.sel.filter(id => asmPart(e, id)) : [];
  mepmRiserSync();
  let checks = [];
  try {
    checks = e ? asmChecks(e) : [];
  } catch (err) {
    console.error('mep checks', err);
  }
  MEPC.list = checks;
  MEPC.ver = documentState.docVer;
  mepmViewData(checks);
  if (MEPM.port && !st.ports.some(q => q.part === MEPM.port.part && q.port === MEPM.port.port && q.state === 'free'))
    MEPM.port = null;
  if (MEPM.offer && (!e || MEPM.offer.asm !== e.id)) MEPM.offer = null;
  if (st.ghost) st.ghost = null;
  MEPV.line = null;
  MEPV.tip = '';
  MEPUI.side();
  MEPUI.toolbar();
  mepmDraw();
  req3();
}
/**
 * Runs a change of the assembly being edited as one undo step (the fasteners follow their pipes; dock — the free ends that stand on the ports of fixtures
 * and of the riser are docked in the same step), shows its messages and refreshes the mode. A change that changes nothing (a refused operation) is tried
 * on a copy first and leaves no undo step.
 */
function mepmOp(fn, dock) {
  const e = mepmAsm(),
    Y = mepmSys();
  if (!e || MEPM.ro) return [];
  // the parts of a riser are laid out by its parameters: its own edits are in mepm-riser.js
  if (asmViewOf(e)) {
    log(
      'Для стояка: тройник, выпуск и ревизию поворачивайте кольцом или R / Q / W / F, высоту меняйте ручкой или числом, «+ Тройник» — новый отвод. Трубы и хомуты встанут сами',
      true
    );
    return [];
  }
  let msgs = [];
  const sig = a => JSON.stringify([a.parts, a.links, a.ext]);
  try {
    const a2 = mepmClone(e);
    const r = fn(a2);
    // a locked part is moved by no operation: the change that would move it is refused with the reason, no undo step
    const lk = sig(a2) === sig(e) ? '' : mepmLockGuard(Y, e, a2);
    if (lk) {
      log(lk, true);
      mepmRefresh();
      return [lk];
    }
    if (sig(a2) === sig(e)) msgs = r || [];
    else
      msgs =
        asmDo(e, a => {
          const r1 = fn(a);
          if (dock) mepmDockAll(a, 12);
          // a riser that came to the riser of the assembly of the level above or below is linked with it through the slab; a link whose end
          // was deleted or undocked goes
          const up = dock ? mepmLevelLinks(a) : (mepmLevelSync(), []);
          if (Y.settle) Y.settle(a);
          return up.length
            ? [
                ...(Array.isArray(r1) ? r1 : []),
                ...up.map(u => `Стояк связан через перекрытие со сборкой «${u.peer.name || 'Сборка'}» (${u.level.n})`)
              ]
            : r1;
        }) || [];
  } catch (err) {
    console.error('mep operation', err);
    log('Ошибка операции: ' + err.message, true);
  }
  for (const m of Array.isArray(msgs) ? msgs : []) if (typeof m === 'string') log(m);
  mepmRefresh();
  return msgs;
}
/** The distance from the end a of the pipe pt to the point of a pick (mepmPickAt) along the pipe, mm. */
function mepmAlong(pt, pick) {
  const W = mepmW();
  const w = [0, 1, 2].map(i => pick.a[i] + (pick.b[i] - pick.a[i]) * pick.s);
  const q = mepmSub(W.inv(w), pt.p);
  return q[0] * pt.r[2][0] + q[1] * pt.r[2][1] + q[2] * pt.r[2][2];
}
/** The direction a branch looks to: across the pipe axis z (to the side in the plan; for a vertical pipe along x), turned about the pipe by ang degrees. */
function mepmSide(z, ang) {
  const up = Math.abs(z[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0];
  let s = [z[1] * up[2] - z[2] * up[1], z[2] * up[0] - z[0] * up[2], z[0] * up[1] - z[1] * up[0]];
  const l = Math.hypot(...s) || 1;
  s = s.map(v => v / l);
  const a = ((ang || 0) * Math.PI) / 180,
    x = [z[1] * s[2] - z[2] * s[1], z[2] * s[0] - z[0] * s[2], z[0] * s[1] - z[1] * s[0]];
  return [0, 1, 2].map(i => s[i] * Math.cos(a) + x[i] * Math.sin(a));
}
/** After a part or a line was put: the selection and the active port are set, the mode is refreshed. */
function mepmAfterPut(ids, next) {
  MEPM.ed.sel = ids || [];
  MEPM.port = next || null;
  MEPM.ed.tab = 0;
  mepmRefresh();
}

/* ---- the command «ins»: a part of the palette ---- */
const MEP_INS = {
  /** The target under the cursor: { ref } — a free port of the assembly, { xp } — a port of another element, { cut } — a pipe (for a tee), { act } — the active port. */
  target(ev, T) {
    const q = MEPED.portAt(ev);
    if (q) return q.state === 'free' ? { ref: { part: q.part, port: q.port } } : { busy: true };
    const xp = mepmXPortAt(ev);
    if (xp) return { xp };
    const e = mepmAsm();
    const pk = e ? mepmPickAt(ev) : null;
    const pt = pk ? asmPart(e, pk.part) : null;
    // a pipe of a riser: the tee becomes a tee of the riser
    const rs = T.ports >= 2 ? mepmRiserPipeAt(ev) : null;
    if (rs && (!pk || rs.key < pk.key)) {
      const fit = mepmRiserR(rs.e).fits(T.prm);
      if (fit) return { rs, fit };
    }
    if (pt && pt.prm.len != null && T.ports >= 3) return { cut: { id: pt.id, t: mepmAlong(pt, pk), z: pt.r[2] } };
    if (MEPM.port) return { act: true, ref: MEPM.port };
    return { free: true };
  },
  move(ev, T) {
    const Y = mepmSys(),
      e = mepmAsm(),
      st = MEPM.ed;
    T.ev = { clientX: ev.clientX, clientY: ev.clientY };
    const g = MEP_INS.target(ev, T);
    st.ghost = null;
    MEPV.tip = '';
    MEPV.tipAt = null;
    st.cur = null;
    MEPR.mark = null;
    if (g.rs) mepmRiserMark(g.rs, `${T.n} → «${g.rs.e.name}», ${g.rs.z} мм`);
    if (g.busy) MEPV.tip = 'Порт уже соединён';
    else if (g.ref && e) {
      const tp = asmPart(e, g.ref.part);
      const scratch = { parts: [mepmClone(tp)], links: [] };
      const r = mepmInsert(Y, scratch, T, g.ref, st.tab, MEPM.ang);
      if (r.part) st.ghost = { key: '', meshes: [r.part] };
      MEPV.tip = r.part ? T.n + (MEPM.ang ? ` · поворот ${MEPM.ang}°` : '') : r.msg;
      const q = st.ports.find(x => x.part === g.ref.part && x.port === g.ref.port);
      if (q) st.cur = { p: q.p, kind: 'port' };
    } else if (g.xp) {
      // before the first part there is no assembly: the ghost is tried in an empty one whose axes are those of the level
      const scratch = e
        ? { ...e, parts: [], links: [], ext: [] }
        : { p: P(0, 0), z: 0, rot: 0, sys: MEPM.sysId, parts: [], links: [], ext: [] };
      const r = mepmStartAt(Y, scratch, T, g.xp, st.tab, MEPM.ang);
      if (r.part) st.ghost = { key: '', meshes: [r.part] };
      MEPV.tip = r.part ? `${T.n} → ${g.xp.n}${e ? '' : ': начать сборку отсюда'}` : r.msg;
      st.cur = { p: mepmW().inv(g.xp.pw), kind: 'xport' };
    } else if (g.cut) {
      MEPV.tip = `${T.n} — в разрыв трубы`;
      const pt = asmPart(e, g.cut.id);
      st.cur = { p: mepmAt(pt.p, pt.r[2], g.cut.t), kind: 'cut' };
    } else if (g.free) {
      const p = MEPED.planePt(ev, null);
      if (p) st.cur = { p, kind: 'plane' };
      MEPV.tip = `${T.n}: порт, выпуск прибора или точка на полу`;
    }
  },
  click(ev, T) {
    const Y = mepmSys(),
      st = MEPM.ed;
    let e = mepmAsm();
    const g = MEP_INS.target(ev, T);
    if (g.busy) return log('Порт уже соединён: сначала разъедините его', true);
    if (g.rs) {
      const a = MEPM.ang;
      MEPM.ang = 0;
      MEPR.mark = null;
      MEPED.tool(null);
      if (g.fit.k === 'tee') return mepmRiserTee(g.rs.e, g.rs.z, { ...g.fit, a: -a });
      mepmRiserTake(g.rs.e.id);
      return mepmRiserField('rev', g.rs.z);
    }
    if (g.ref) {
      let res = null;
      mepmOp(a => {
        res = mepmInsert(Y, a, T, g.ref, st.tab, MEPM.ang);
      }, true);
      if (!res || !res.part) return log((res && res.msg) || 'Деталь не встала в порт', true);
      MEPM.ang = 0;
      return mepmAfterPut([res.part.id], res.next);
    }
    if (g.xp) {
      let res = null;
      if (e)
        mepmOp(a => {
          res = mepmStartAt(Y, a, T, g.xp, st.tab, MEPM.ang);
        });
      else {
        res = mepmStartAt(Y, null, T, g.xp, st.tab, MEPM.ang, MEPM.name);
        if (res.e) MEPM.asm = res.e.id;
      }
      if (!res || !res.part) return log((res && res.msg) || 'Деталь не встала в порт', true);
      MEPM.ang = 0;
      return mepmAfterPut([res.part.id], res.next);
    }
    if (g.cut) {
      let res = null;
      mepmOp(a => {
        res = asmBranch(
          Y,
          a,
          g.cut.id,
          Math.max(20, g.cut.t),
          { kind: T.kind, prm: { ...T.prm } },
          { side: mepmSide(g.cut.z, MEPM.ang) }
        );
        return res.msgs;
      }, true);
      if (!res || !res.ok) return log(((res && res.msgs) || ['Тройник не встал в разрыв']).join(' '), true);
      const free = Y.kit.ports(res.tee).find(q => !asmLinkOf(mepmAsm(), { part: res.tee.id, port: q.id }));
      return mepmAfterPut([res.tee.id], free ? { part: res.tee.id, port: free.id } : null);
    }
    // free: on the working plane
    const p = MEPED.planePt(ev, null);
    if (!p) return;
    let id = null;
    if (e)
      mepmOp(a => {
        id = asmInsertFree(Y.kit, a, T.kind, p, null, { ...T.prm }).id;
      });
    else {
      e = asmAdd(MEPM.sysId, {
        name: MEPM.name,
        p: P(p[0], p[1]),
        z: p[2],
        fill(a) {
          id = asmInsertFree(Y.kit, a, T.kind, [0, 0, 0], null, { ...T.prm }).id;
        }
      });
      MEPM.asm = e.id;
    }
    const pt = id ? asmPart(mepmAsm(), id) : null;
    const fp = pt ? Y.kit.ports(pt)[0] : null;
    mepmAfterPut(id ? [id] : [], fp ? { part: id, port: fp.id } : null);
  },
  key(ev, T) {
    const k = ev.key;
    if (k === 'Tab') {
      ev.preventDefault();
      MEPM.ed.tab++;
    } else if (mepmTurnStep(ev)) MEPM.ang = (((MEPM.ang + mepmTurnStep(ev)) % 360) + 360) % 360;
    else return false;
    if (T.ev) MEP_INS.move(T.ev, T);
    mepmDraw();
    MEPUI.hint(`${MEP_HINT.ins} Поворот: ${MEPM.ang}°.`);
    MEPUI.side();
    return true;
  },
  wants: () => true,
  typed(nums, dir, T) {
    MEPM.ang = ((nums[0] % 360) + 360) % 360;
    if (T.ev) MEP_INS.move(T.ev, T);
    mepmDraw();
    MEPUI.hint(`${MEP_HINT.ins} Поворот: ${MEPM.ang}°.`);
    MEPUI.side();
  }
};

/**
 * Where the sockets of a free line from a to b look (asmLine: rev — to the first point): to the first point, but on a vertical line — up (the flow of a
 * sewer goes down, the sockets look against it).
 */
function mepmRevVert(a, b) {
  const v = mepmSub(b, a),
    l = Math.hypot(...v);
  return l > 1 && Math.abs(v[2]) / l > 0.99 ? v[2] < 0 : true;
}
/* ---- the command «line»: a pipe by a line, cut into the pipes of the series ---- */
const MEP_LINE = {
  /** The start of the run: { p, d (along the port, or null for a free point), ref, kind, xp }. */
  start(T) {
    const st = MEPM.ed;
    if (T.from) {
      const q = st.ports.find(x => x.part === T.from.part && x.port === T.from.port && x.state === 'free');
      if (!q) {
        T.from = null;
        return null;
      }
      return { p: q.p, d: q.d, ref: T.from, kind: q.q.kind };
    }
    return T.A ? { p: T.A, d: null, xp: T.xa } : null;
  },
  /** The end of the run under the cursor: { p, len, to (a free port), xp (a port of another element), msg }. */
  end(ev, T, S0) {
    const st = MEPM.ed,
      W = mepmW();
    const q = MEPED.portAt(ev);
    const xp = q ? null : mepmXPortAt(ev);
    const tgt = q && q.state === 'free' && !(S0.ref && S0.ref.part === q.part) ? q.p : xp ? W.inv(xp.pw) : null;
    if (S0.d) {
      // along the port: the length to the target, or to the point of the axis nearest to the cursor
      let len;
      if (tgt) {
        const v = mepmSub(tgt, S0.p);
        len = v[0] * S0.d[0] + v[1] * S0.d[1] + v[2] * S0.d[2];
        const off = Math.hypot(
          ...mepmSub(
            v,
            S0.d.map(x => x * len)
          )
        );
        if (off > 25)
          return {
            msg: `Порт в стороне от оси участка на ${Math.round(off)} мм: поставьте отвод или поверните деталь`,
            p: mepmAt(S0.p, S0.d, Math.max(0, len)),
            len: 0
          };
      } else {
        const t = mepmAxisT(ev, S0.p, S0.d);
        len = t == null ? 0 : Math.round(t / st.snap) * st.snap;
      }
      return {
        p: mepmAt(S0.p, S0.d, Math.max(0, len)),
        len,
        to: tgt && q ? { part: q.part, port: q.port } : null,
        xp: tgt ? xp : null
      };
    }
    let p = tgt;
    if (!p) {
      const sn = MEPED.snap(ev, S0.p);
      if (!sn) return { msg: '', p: null, len: 0 };
      p = sn.p.slice();
      // a free horizontal run goes down by the slope of the mode from its first point to the second; from the port of a riser (the line flows
      // into it) — up
      const hl = Math.hypot(p[0] - S0.p[0], p[1] - S0.p[1]);
      // (a system without the least slope — the water — runs level; from a riser tee the line rises: the waste flows into the riser)
      const Ys = mepmSys();
      const sg = S0.xp && S0.xp.sink ? -1 : 1;
      if (st.lock !== 'z' && hl > 1 && Math.abs(p[2] - S0.p[2]) < 0.5 && Ys && Ys.slopeMin)
        p[2] = S0.p[2] - (sg * hl * (MEPM.slope || 0)) / 1000;
    }
    return {
      p,
      len: Math.hypot(...mepmSub(p, S0.p)),
      to: tgt && q ? { part: q.part, port: q.port } : null,
      xp: tgt ? xp : null
    };
  },
  move(ev, T) {
    const st = MEPM.ed;
    T.ev = { clientX: ev.clientX, clientY: ev.clientY };
    MEPV.line = null;
    MEPV.tip = '';
    st.cur = null;
    const S0 = MEP_LINE.start(T);
    if (!S0) {
      const q = MEPED.portAt(ev),
        xp = q ? null : mepmXPortAt(ev);
      MEPV.tip = q
        ? q.state === 'free'
          ? `Труба DN${T.d} от порта`
          : 'Порт уже соединён'
        : xp
          ? `Труба DN${T.d} от: ${xp.n}`
          : '';
      if (q) st.cur = { p: q.p, kind: 'port' };
      else if (xp) st.cur = { p: mepmW().inv(xp.pw), kind: 'xport' };
      return;
    }
    const E = MEP_LINE.end(ev, T, S0);
    T.endAt = E;
    if (!E.p) return;
    st.cur = { p: E.p, kind: 'plane' };
    MEPV.line = {
      a: S0.p,
      b: E.p,
      d: T.d,
      text: E.msg || `DN${T.d} · ${Math.round(E.len)} мм${E.xp ? ' → ' + E.xp.n : ''}`
    };
  },
  /** Lays the run from the start S0 to the end E; returns { ok, ids, msgs, next }. */
  lay(T, S0, E) {
    const Y = mepmSys();
    let e = mepmAsm();
    if (!(E.len > 5)) return { ok: false, msgs: [E.msg || 'Слишком короткий участок'] };
    let res = null;
    const run = a => {
      if (S0.d && S0.kind === 'sock')
        res = asmLine(Y, a, null, null, T.d, { from: S0.ref, len: E.len, to: E.to || undefined });
      else if (S0.d) res = asmLine(Y, a, E.p, S0.p, T.d, { to: S0.ref });
      else {
        // the sockets look against the flow: to the first point, unless a socket of a riser is there (or an outlet of a fixture is at the end);
        // a vertical line between two free points (drawn in a vertical working plane) — the sockets up, the flow goes down
        const rev = S0.xp ? S0.xp.conn !== 'sock' : E.xp ? E.xp.conn === 'sock' : mepmRevVert(S0.p, E.p);
        res = asmLine(Y, a, S0.p, E.p, T.d, { rev, to: E.to || undefined });
      }
      return res.msgs;
    };
    if (e) mepmOp(run, true);
    else {
      // the first run starts the assembly at its first point
      const W0 = S0.p;
      const S1 = { ...S0, p: [0, 0, 0] },
        E1 = { ...E, p: mepmSub(E.p, W0) };
      e = asmAdd(MEPM.sysId, {
        name: MEPM.name,
        p: P(W0[0], W0[1]),
        z: W0[2],
        fill(a) {
          const rev = S1.xp ? S1.xp.conn !== 'sock' : E1.xp ? E1.xp.conn === 'sock' : mepmRevVert(S1.p, E1.p);
          res = asmLine(Y, a, S1.p, E1.p, T.d, { rev });
          if (res.ok) mepmDockAll(a, 12);
        }
      });
      MEPM.asm = e.id;
    }
    if (!res || !res.ok) return { ok: false, msgs: (res && res.msgs) || ['Участок не построен'] };
    // the free end to go on from: the one at the end of the line
    e = mepmAsm();
    let next = null,
      bd = 1e9;
    const endW = mepmW().inv(T.endW || [0, 0, 0]);
    for (const id of res.ids)
      for (const q of Y.kit.ports(asmPart(e, id))) {
        if (asmLinkOf(e, { part: id, port: q.id })) continue;
        const dd = Math.hypot(...mepmSub(q.tip || q.p, endW));
        if (dd < bd) {
          bd = dd;
          next = { part: id, port: q.id };
        }
      }
    return { ok: true, ids: res.ids, msgs: res.msgs, next };
  },
  finish(T, S0, E) {
    // the end of the line in the level: the axes of a new assembly are not known before it is created
    T.endW = mepmW().pt(E.p);
    const r = MEP_LINE.lay(T, S0, E);
    if (!r.ok) return log(r.msgs.join(' '), true);
    mepmAfterPut(r.ids, r.next);
    // go on from the free end
    T.from = MEPM.port;
    T.A = null;
    T.xa = null;
    MEPV.line = null;
  },
  click(ev, T) {
    const S0 = MEP_LINE.start(T);
    if (!S0) {
      const q = MEPED.portAt(ev);
      if (q) {
        if (q.state !== 'free') return log('Порт уже соединён: сначала разъедините его', true);
        T.from = { part: q.part, port: q.port };
        MEPM.port = T.from;
        return mepmDraw();
      }
      const xp = mepmXPortAt(ev);
      if (xp) {
        T.A = mepmW().inv(xp.pw);
        T.xa = xp;
        return mepmDraw();
      }
      const sn = MEPED.snap(ev, null);
      if (sn) T.A = sn.p.slice();
      return mepmDraw();
    }
    const E = MEP_LINE.end(ev, T, S0);
    if (!E.p) return;
    if (E.msg) return log(E.msg, true);
    MEP_LINE.finish(T, S0, E);
  },
  key(ev, T) {
    const k = ev.key;
    if (/^[xXчЧyYнНzZяЯ]$/.test(k) && !T.from) {
      const m = { x: 'x', ч: 'x', y: 'y', н: 'y', z: 'z', я: 'z' }[k.toLowerCase()];
      MEPM.ed.lock = MEPM.ed.lock === m ? null : m;
      MEPUI.hint(`${MEP_HINT.line} Ось: ${MEPM.ed.lock ? MEPM.ed.lock.toUpperCase() : 'свободно'}.`);
      return true;
    }
    return false;
  },
  wants: T => !!MEP_LINE.start(T),
  typed(nums, dir, T) {
    const S0 = MEP_LINE.start(T);
    if (!S0) return;
    const len = Math.abs(nums[0]);
    let E;
    if (S0.d) E = { p: mepmAt(S0.p, S0.d, len), len };
    else {
      // along the direction of the cursor from the first point (the slope of the mode on a horizontal run)
      const c = (T.endAt && T.endAt.p) || mepmAt(S0.p, [1, 0, 0], 1);
      const v = mepmSub(c, S0.p),
        l = Math.hypot(...v) || 1;
      E = {
        p: mepmAt(
          S0.p,
          v.map(x => x / l),
          len
        ),
        len
      };
    }
    MEP_LINE.finish(T, S0, E);
  },
  esc(T) {
    if (T.A || T.from) {
      T.A = null;
      T.from = null;
      T.xa = null;
      MEPV.line = null;
      MEPM.ed.lock = null;
      mepmDraw();
      return true;
    }
    return false;
  }
};

/* ---- the command «align» («Выставить»): two ports brought together by the chain between them (mepm-align.js) ---- */
/** The signature of the geometry of an assembly: a plan is applied only to the state it was computed for. */
const mepmAlignSig = e => (e ? JSON.stringify([e.parts, e.links, e.ext || []]) : '');
const MEP_ALIGN = {
  /** The port under the cursor: { ref, state } — a port of the assembly; { xp } — the port of a fixture or of a riser (for the second port only). */
  pick(ev, T) {
    const q = MEPED.portAt(ev);
    if (q) return { ref: { part: q.part, port: q.port }, state: q.state };
    const xp = T.A ? mepmXPortAt(ev) : null;
    return xp ? { xp } : null;
  },
  move(ev, T) {
    const st = MEPM.ed,
      e = mepmAsm(),
      Y = mepmSys();
    T.ev = { clientX: ev.clientX, clientY: ev.clientY };
    if (T.plan) {
      st.ghost = T.ghost;
      return;
    }
    st.ghost = null;
    st.cur = null;
    T.chain = null;
    const g = e ? MEP_ALIGN.pick(ev, T) : null;
    if (!g) {
      MEPV.tip = T.A
        ? 'Второй порт: свободный порт сборки, выпуск прибора или стояк'
        : 'Первый порт: свободный порт сборки';
      return;
    }
    if (g.ref) {
      const q = st.ports.find(x => x.part === g.ref.part && x.port === g.ref.port);
      if (q) st.cur = { p: q.p, kind: 'port' };
    } else st.cur = { p: mepmW().inv(g.xp.pw), kind: 'xport' };
    if (!T.A) {
      MEPV.tip = g.state === 'free' ? 'Первый порт — щёлкните' : 'Порт занят: нужен свободный';
      return;
    }
    if (g.ref && g.ref.part === T.A.part) {
      MEPV.tip = 'Порт той же детали: нужен порт другой';
      return;
    }
    if (g.ref && g.state !== 'free') {
      MEPV.tip = 'Порт занят: нужен свободный';
      return;
    }
    const ch = mepmAlignChain(Y, e, T.A, g.ref || g.xp);
    T.chain = ch;
    MEPV.tip = ch.whole
      ? `Незакреплённая часть переедет целиком (${ch.parts.length} дет.)`
      : ch.parts.length
        ? `Свести: можно менять деталей — ${ch.parts.length}${ch.locked.length ? `, закреплено — ${ch.locked.length}` : ''}`
        : 'Между портами нет деталей, которые можно менять';
  },
  click(ev, T) {
    if (T.plan) return;
    const g = MEP_ALIGN.pick(ev, T);
    if (!g)
      return log(
        T.A ? 'Укажите второй порт: свободный порт сборки, выпуск прибора или стояк' : 'Укажите свободный порт сборки',
        true
      );
    if (!T.A) {
      if (g.state !== 'free') return log('Порт занят: для «Выставить» нужен свободный порт', true);
      T.A = g.ref;
      T.err = null;
      MEPUI.hint(MEP_HINT.align2);
      MEPUI.side();
      return mepmDraw();
    }
    mepmAlignRun(T, g.ref || g.xp);
  },
  key(ev, T) {
    if (ev.key === 'Enter' && T.plan) {
      ev.preventDefault();
      mepmAlignApply();
      return true;
    }
    return false;
  },
  esc(T) {
    if (T.plan || T.err) {
      mepmAlignDrop(T);
      return true;
    }
    if (T.A) {
      T.A = null;
      T.chain = null;
      MEPUI.hint(MEP_HINT.align);
      MEPUI.side();
      mepmDraw();
      return true;
    }
    return false;
  },
  wants: () => false
};
/** Computes the plan of the command T for the second port B (mepmAlignPlan): the ghost of the result and the lines «что изменится», or the reason. */
function mepmAlignRun(T, B) {
  const e = mepmAsm(),
    Y = mepmSys(),
    st = MEPM.ed;
  const plan = e ? mepmAlignPlan(Y, e, T.A, B) : { ok: false, err: 'Нет сборки' };
  T.B = B;
  T.sig = mepmAlignSig(e);
  T.plan = plan.ok ? plan : null;
  T.err = plan.ok ? null : plan;
  T.chain = plan.ok ? null : { parts: plan.parts || [], locked: [], docked: [] };
  T.ghost = plan.ok
    ? { key: 'align', meshes: plan.changed.map(id => asmPart(plan.cfg, id)).filter(p => p && !p.prm.host) }
    : null;
  st.ghost = T.ghost;
  if (plan.ok) MEPUI.hint(`Что изменится: ${plan.text}. Enter — применить, Esc — отмена.`);
  else {
    log(plan.err + (plan.hint ? '. ' + plan.hint : ''), true);
    MEPUI.hint(MEP_HINT.align2);
  }
  MEPUI.side();
  mepmDraw();
  return plan;
}
/** Drops the plan (or the refusal) of the command T: the second port is chosen again. */
function mepmAlignDrop(T) {
  T.plan = T.err = T.ghost = T.B = null;
  T.chain = null;
  MEPM.ed.ghost = null;
  MEPUI.hint(T.A ? MEP_HINT.align2 : MEP_HINT.align);
  MEPUI.side();
  mepmDraw();
}
/**
 * «Выставить» by the program (the tests, the panel): the command is armed with the first port A and planned for the second port B ({ part, port } of
 * the assembly, or an item of mepmXPorts). Returns the plan (mepmAlignPlan): nothing is changed until mepmAlignApply.
 */
export function mepmAlign(A, B) {
  if (MEPM.ro) return { ok: false, err: 'Только просмотр' };
  MEPED.tool({ k: 'align', A: { part: A.part, port: A.port } });
  return mepmAlignRun(MEPM.ed.tool, B);
}
/**
 * Applies the plan of the command «Выставить» as one undo step (the guard of the locked parts of mepmOp stays: a plan that would move a locked part is
 * refused); a plan computed for another state of the assembly (an undo since) is computed again first. Returns { ok, msgs, plan }.
 */
export function mepmAlignApply() {
  const T = MEPM.ed.tool;
  if (!T || T.k !== 'align' || !T.plan) return { ok: false, msgs: ['Выставить: сначала укажите два порта'] };
  let e = mepmAsm();
  if (mepmAlignSig(e) !== T.sig && !mepmAlignRun(T, T.B).ok) return { ok: false, msgs: [T.err.err] };
  const plan = T.plan,
    before = mepmAlignSig(e);
  const msgs = mepmOp(a => {
    a.parts = mepmClone(plan.cfg.parts);
    a.links = mepmClone(plan.cfg.links);
    a.ext = mepmClone(plan.cfg.ext);
    for (const id of plan.changed) mepmByHand(a, id);
    return [];
  }, true);
  e = mepmAsm();
  const ok = mepmAlignSig(e) !== before;
  if (!ok) return { ok: false, msgs, plan };
  log('Выставлено: ' + plan.text);
  MEPED.tool(null);
  MEPM.ed.sel = plan.changed.filter(id => asmPart(e, id) && !asmPart(e, id).prm.host);
  mepmRefresh();
  return { ok: true, msgs, plan };
}

/* ---- the fasteners ---- */
const MEP_CLAMP = {
  /** The pipe under the cursor and the place on it: { id, s } or null. */
  at(ev) {
    const e = mepmAsm();
    const pk = e ? mepmPickAt(ev) : null;
    const pt = pk ? asmPart(e, pk.part) : null;
    return pt && pt.prm.len != null ? { id: pt.id, s: mepmAlong(pt, pk) } : null;
  },
  move(ev, T) {
    const Y = mepmSys(),
      e = mepmAsm(),
      st = MEPM.ed;
    st.ghost = null;
    MEPV.tip = '';
    st.cur = null;
    const h = MEP_CLAMP.at(ev);
    if (!h || !Y.clampAt) return;
    const r = Y.clampAt(e, h.id, h.s, { clip: T.clip });
    if (r.part) {
      st.ghost = { key: '', meshes: [r.part] };
      st.cur = { p: r.part.p, kind: 'cut' };
      MEPV.tip = mepmFixText(r.part.prm);
    } else MEPV.tip = r.err || '';
  },
  click(ev, T) {
    const Y = mepmSys();
    const h = MEP_CLAMP.at(ev);
    if (!h) return log('Крепление ставится на трубу: укажите точку на трубе', true);
    let id = null,
      err = '';
    mepmOp(a => {
      const r = Y.clampAt(a, h.id, h.s, { clip: T.clip });
      if (r.part) {
        a.parts.push(r.part);
        id = r.part.id;
      } else err = r.err;
    });
    if (!id) return log(err || 'Крепление не поставлено', true);
    MEPM.ed.sel = [id];
    mepmRefresh();
  }
};
const MEP_WALLPT = {
  click(ev, T) {
    const Y = mepmSys();
    const w = mepmSurfAt(ev);
    if (!w) return log('Укажите точку на стене или плите', true);
    mepmOp(a => {
      Y.clampWall(a, T.id, w);
    });
    MEPED.tool(null);
  }
};
/* ---- the command «riser»: a riser by a vertical line through the levels ---- */
/** The levels of the project bottom up. */
const mepmLevels = () =>
  LV()
    .list.slice()
    .sort((a, b) => a.z - b.z);
/**
 * The place of a riser at the level point w ([x, y]): at the face of the nearest wall (within its reach, placeOnWall) the riser stands in its axes with
 * y = the distance from the face to the axis; { p, rot, y, wall } — rot of the riser assembly (its y looks from the wall into the room).
 */
export function mepmRiserAt(w) {
  const pt = P(w[0], w[1]);
  const pl = placeOnWall(pt, 'wall');
  if (!pl.host) return { p: pt, rot: 0, y: 0, wall: false };
  const nOut = [Math.sin(pl.rot), -Math.cos(pl.rot)];
  const y = (pt.x - pl.p.x) * nOut[0] + (pt.y - pl.p.y) * nOut[1];
  if (y < 0 || y > 400) return { p: pt, rot: 0, y: 0, wall: false };
  return { p: pl.p, rot: pl.rot + Math.PI, y: Math.round(y), wall: true };
}
/**
 * The levels and the ends of a riser by the numbers typed after its point: two whole numbers not over the number of the levels — the levels «с … по …»
 * (1 — the lowest); otherwise the heights of the bottom and the top, mm from the floor of the open level (the riser may cross several levels).
 * Returns { a, b, zb, top } (level ids; zb / top in the levels a / b) or { err }.
 */
export function mepmRiserSpan(nums) {
  const ls = mepmLevels(),
    cur = lvCur();
  if (!nums.length) return { a: cur.id, b: cur.id };
  const ints = nums.every(v => Number.isInteger(v) && v >= 1 && v <= ls.length);
  if (ints && nums.length <= 2) {
    const i = nums[0] - 1,
      j = (nums.length > 1 ? nums[1] : nums[0]) - 1;
    return { a: ls[Math.min(i, j)].id, b: ls[Math.max(i, j)].id };
  }
  if (nums.length < 2) return { err: 'Стояк: два числа — этажи «с … по …» или отметки низа и верха, мм' };
  const Zb = cur.z + Math.min(nums[0], nums[1]),
    Zt = cur.z + Math.max(nums[0], nums[1]);
  const of = Z => ls.filter(l => l.z <= Z + 0.5).pop() || ls[0];
  const la = of(Zb),
    lb = ls.filter(l => l.z < Zt - 0.5).pop() || ls[0];
  return { a: la.id, b: lb.id, zb: Zb - la.z, top: Zt - lb.z };
}
const MEP_RISER = {
  /** The place of the riser under the cursor: a point of the floor of the level. */
  at(ev) {
    const R = mepmRayLevel(ev);
    if (Math.abs(R.d[2]) < 1e-4) return null;
    const t = -R.o[2] / R.d[2];
    if (t < 0) return null;
    return mepmRiserAt([R.o[0] + R.d[0] * t, R.o[1] + R.d[1] * t]);
  },
  move(ev, T) {
    T.ev = { clientX: ev.clientX, clientY: ev.clientY };
    const A = T.A || MEP_RISER.at(ev);
    MEPV.line = null;
    if (!A) return;
    const W = mepmW(),
      ax = asmAxisW(A);
    const cur = lvCur();
    MEPV.line = {
      a: W.inv([ax[0], ax[1], (cur.top ?? -80) - (cur.slab || 200)]),
      b: W.inv([ax[0], ax[1], cur.h || 3000]),
      d: 110,
      text: T.A
        ? 'Стояк: Enter — этот этаж; числа — этажи «с … по …» или отметки низа и верха, мм'
        : `Стояк К1 DN110${A.wall ? ` · ${A.y} мм от стены` : ''}`
    };
    MEPM.ed.cur = { p: MEPV.line.a, kind: 'plane' };
  },
  click(ev, T) {
    if (T.A) return MEP_RISER.make(T, []);
    const A = MEP_RISER.at(ev);
    if (!A) return;
    T.A = A;
    MEPUI.hint(MEP_HINT.riser2);
    mepmDraw();
  },
  key(ev, T) {
    if (ev.key === 'Enter' && T.A) {
      MEP_RISER.make(T, []);
      return true;
    }
    return false;
  },
  wants: T => !!T.A,
  typed(nums, dir, T) {
    if (T.A) MEP_RISER.make(T, nums);
  },
  esc(T) {
    if (!T.A) return false;
    T.A = null;
    MEPUI.hint(MEP_HINT.riser);
    mepmDraw();
    return true;
  },
  /** Puts the riser at the point T.A through the levels by the typed numbers (one undo step); the riser of the open level is opened in the mode. */
  make(T, nums) {
    const Y = asmSys(MEPM.sysId) || mepmSys();
    if (!Y || !Y.riser) return log('Серия режима не умеет стояк', true);
    const sp = mepmRiserSpan(nums);
    if (sp.err) return log(sp.err, true);
    const A = T.A;
    pushUndo();
    const r = Y.riser.add({
      a: sp.a,
      b: sp.b,
      zb: sp.zb,
      top: sp.top,
      p: A.p,
      wall: { p: A.p, rot: A.rot, y: A.y },
      ...MEPM.rs
    });
    changed();
    T.A = null;
    MEPV.line = null;
    for (const m of r.msgs) log(m);
    const mine = r.list.find(x => x.lv.id === lvCur().id) || r.list[0];
    if (!mine) return log('Стояк не поставлен', true);
    log(`${mine.e.name}: этажей ${r.list.length}, деталей на этаже ${mine.e.parts.length}`);
    // the riser is an object of its own: the branches start from the ports of its tees as from the outlet of a fixture (a new assembly docked
    // with it); the assembly being edited stays, a riser being edited gives way
    const ed = mepmAsm();
    if (ed && ed.view === 'riser') MEPM.asm = null;
    MEPM.ed.sel = [];
    MEPED.tool(null);
    mepmRefresh();
  }
};
/** The point of the axis of a riser place (mepmRiserAt) in the level: [x, y]. */
function asmAxisW(A) {
  const c = Math.cos(A.rot),
    s = Math.sin(A.rot);
  return [A.p.x - s * A.y, A.p.y + c * A.y];
}
/** The ray of the cursor in the level. */
function mepmRayLevel(ev) {
  const W = mepmW(),
    R = mepmRay(ev);
  const o = W.pt(R.o),
    q = W.pt([R.o[0] + R.d[0], R.o[1] + R.d[1], R.o[2] + R.d[2]]);
  return { o, d: [q[0] - o[0], q[1] - o[1], q[2] - o[2]] };
}

/* ---- the working plane: the floor or a vertical plane (a wall, the axis of a riser, two points) ---- */
/** The names of the working planes. */
export const MEP_WP = [
  ['floor', 'пол / отметка'],
  ['wall', 'стена'],
  ['riser', 'ось стояка'],
  ['free', 'две точки']
];
/**
 * The working plane of the editor in the axes of the assembly (AsmEdView.plane): the horizontal plane through ref (the floor at first), or the vertical
 * plane MEPM.wp — { n, c, o, u (horizontal in the plane), v (up) }.
 */
export function mepmPlane(ref) {
  const P0 = MEPM.wp;
  if (!P0 || P0 === 'floor' || !P0.n) return { a: 2, v0: ref ? ref[2] : -((mepmAsm() || {}).z || 0) };
  const W = mepmW();
  const o0 = W.inv(W.pt([0, 0, 0]));
  const nq = W.inv([P0.o[0] + P0.n[0], P0.o[1] + P0.n[1], P0.o[2]]),
    oq = W.inv(P0.o);
  const n = [nq[0] - oq[0], nq[1] - oq[1], 0];
  const l = Math.hypot(n[0], n[1]) || 1;
  n[0] /= l;
  n[1] /= l;
  void o0;
  const o = ref
    ? [
        ref[0] - n[0] * ((ref[0] - oq[0]) * n[0] + (ref[1] - oq[1]) * n[1]),
        ref[1] - n[1] * ((ref[0] - oq[0]) * n[0] + (ref[1] - oq[1]) * n[1]),
        ref[2]
      ]
    : oq;
  return { n, c: o[0] * n[0] + o[1] * n[1], o, u: [-n[1], n[0], 0], v: [0, 0, 1] };
}
/** Sets the vertical working plane through the level point o with the horizontal normal n (level), named k; null — the floor. */
function mepmPlaneSet(k, o, n) {
  MEPM.wpPick = null;
  MEPM.wpA = null;
  if (!k || k === 'floor') MEPM.wp = 'floor';
  else {
    const l = Math.hypot(n[0], n[1]) || 1;
    MEPM.wp = { k, n: [n[0] / l, n[1] / l, 0], o: o.slice() };
  }
  MEPV.wp = MEPM.wp;
  MEPUI.side();
  MEPUI.toolbar();
  mepmDraw();
  return MEPM.wp;
}
/**
 * Chooses the working plane by its kind: 'floor'; 'riser' — through the axis of the riser assembly being edited (or the nearest one of the level),
 * parallel to its wall; 'wall' — the next click on a wall; 'free' — two clicks on the floor. Returns the message.
 */
function mepmPlaneMode(k) {
  if (k === 'floor') {
    mepmPlaneSet('floor');
    return 'Рабочая плоскость: пол';
  }
  if (k === 'riser') {
    const e = mepmAsm();
    const rs = e && e.view === 'riser' ? e : S.ents.find(x => x.view === 'riser' && x.parts);
    if (!rs) return 'На этаже нет стояка';
    const W = asmW(rs);
    const o = W.pt([0, rs.cfg.y || 0, 0]),
      n = W.vec([0, 1, 0]);
    mepmPlaneSet('riser', o, n);
    return `Рабочая плоскость: через ось стояка ${rs.name}`;
  }
  MEPM.wpPick = k;
  MEPM.wpA = null;
  MEPUI.toolbar();
  return k === 'wall' ? MEP_HINT.wpwall : MEP_HINT.wpfree;
}
/** The click while a plane is being picked: the wall under the cursor, or the two points on the floor. Returns true when the click was taken. */
export function mepmPlanePick(ev) {
  const k = MEPM.wpPick;
  if (!k) return false;
  if (k === 'wall') {
    const h = mepmSurfAt(ev);
    if (!h) {
      log('Укажите стену', true);
      return true;
    }
    const w = mepmW().pt(h);
    const pl = placeOnWall(P(w[0], w[1]), 'wall');
    if (!pl.host) {
      log('Рядом нет стены', true);
      return true;
    }
    mepmPlaneSet('wall', [pl.p.x, pl.p.y, w[2]], [Math.sin(pl.rot), -Math.cos(pl.rot)]);
    log('Рабочая плоскость: стена');
    MEPUI.hint(MEP_HINT.wpset);
    return true;
  }
  const R = mepmRayLevel(ev);
  if (Math.abs(R.d[2]) < 1e-4) return true;
  const t = -R.o[2] / R.d[2];
  const p = [R.o[0] + R.d[0] * t, R.o[1] + R.d[1] * t, 0];
  if (!MEPM.wpA) {
    MEPM.wpA = p;
    MEPUI.hint('Плоскость по двум точкам: вторая точка на полу');
    return true;
  }
  const a = MEPM.wpA;
  const d = [p[0] - a[0], p[1] - a[1]];
  if (Math.hypot(d[0], d[1]) < 10) return true;
  mepmPlaneSet('free', a, [-d[1], d[0]]);
  log('Рабочая плоскость: вертикальная по двум точкам');
  MEPUI.hint(MEP_HINT.wpset);
  return true;
}
/** The camera looks along the normal of the working plane at its point (the view for an exact assembly of a node on a wall); the floor — from above. */
function mepmPlaneLook() {
  const P0 = MEPM.wp;
  const e = mepmAsm();
  const tgt = P0 && P0.n ? [P0.o[0], P0.o[1], 1200] : null;
  const c = tgt || (e ? mepmW().pt([0, 0, 0]) : [0, 0, 0]);
  const n = P0 && P0.n ? P0.n : [0, -0.001, 1];
  const dist0 = V3.cam.position.distanceTo(V3.ctl.target) || 4000;
  const dd = Math.max(2500, Math.min(dist0, 6000));
  V3.ctl.target.set(c[0], c[1], c[2]);
  V3.cam.position.set(c[0] + n[0] * dd, c[1] + n[1] * dd, c[2] + n[2] * dd);
  V3.cam.up.set(0, 0, 1);
  V3.ctl.update();
  req3();
}

/** The fixing of a fastener in words: «Хомут DN50 → стена, шпилька 120 мм». */
export function mepmFixText(prm) {
  const where =
    {
      wall: 'стена',
      ceil: 'плита',
      slab: 'пол',
      far: 'опора далеко',
      floor: 'труба в полу или в стене',
      none: 'нет опоры'
    }[prm.kind] || '';
  const rod =
    prm.kind === 'wall' || prm.kind === 'ceil'
      ? prm.direct
        ? ', крепление вплотную'
        : `, шпилька ${Math.round(prm.rod)} мм`
      : '';
  return `Хомут DN${prm.d} → ${where}${rod}`;
}

/** The adapter of the main 3D scene and of the element «asm» for the common editor (AsmEdView). */
const MEP_VIEW = {
  cfg: () => mepmCfg(),
  ports: pt => mepmKit().ports(pt),
  part: (c, id) => asmPart(c, id),
  ray: ev => mepmRay(ev),
  proj: p => mepmProjW(mepmW().pt(p)),
  rect: () => mepmRect(),
  axisT: (ev, P0, d) => mepmAxisT(ev, P0, d),
  pick: ev => (mepmPickAt(ev) || {}).part || null,
  plane: ref => mepmPlane(ref),
  op: fn => mepmOp(fn),
  draw: () => mepmDraw(),
  refresh: () => mepmRefresh(),
  side: () => MEPUI.side(),
  toolbar: () => MEPUI.toolbar(),
  hint: t => MEPUI.hint(t),
  log: (m, bad) => log(m, bad),
  hints: MEP_HINT,
  ghost: parts => parts,
  freeGhost: () => {},
  insertAt: () => null,
  freePart: () => null,
  insertFree: () => null,
  move: (c, ids, d) => asmMove(mepmKit(), c, ids, d),
  copy: (c, ids, d) => asmCopy(mepmKit(), c, ids, d),
  connect: (c, a, b) => asmConnect(mepmKit(), c, a, b),
  disconnect: (c, ref) => asmDisconnect(c, ref),
  addPipe: () => null,
  xf: (n, map) => asmXf(mepmKit(), n, map),
  group: (c, id) => asmGroup(c, id),
  onSelect: ids => {
    MEPV.tip = '';
    mepmRiserSelected(ids);
  },
  cmd: name => mepmCmd(name),
  rotKey: ev => mepmTurnSel(mepmTurnStep(ev) || (ev.shiftKey ? -15 : 15)),
  selKey: ev => {
    const st = MEPM.ed;
    if (/^[lLдД]$/.test(ev.key) && st.sel.length) {
      mepmCmd('locktog');
      return true;
    }
    const d = mepmTurnStep(ev);
    if (!d || (st.sel.length !== 1 && !mepmRiserWhole())) return false;
    mepmTurnSel(d);
    return true;
  },
  dynOpen: ch => MEPUI.dyn(ch),
  tools: {
    ins: MEP_INS,
    line: MEP_LINE,
    clamp: MEP_CLAMP,
    wallpt: MEP_WALLPT,
    riser: MEP_RISER,
    rstee: MEP_RSTEE,
    align: MEP_ALIGN,
    sketch: MEP_SKETCH
  }
};
/** The common editor of an assembly over the main 3D scene. */
export const MEPED = asmEditor(MEPM.ed, MEP_VIEW);
Object.assign(MEPRV, {
  refresh: () => mepmRefresh(),
  select: ids => MEPED.select(ids),
  tool: T => MEPED.tool(T),
  hint: t => MEPUI.hint(t),
  side: () => MEPUI.side()
});
/** The assembling by the sketch that goes on: on — its promise, o — { stop }. */
const SKJOB = { on: null, o: null };
/** Stops the assembling by the sketch that goes on (Esc): the document stays as it was. Returns true when there was one. */
export function mepmSkStop() {
  if (!SKJOB.on) return false;
  SKJOB.o.stop = true;
  return true;
}
Object.assign(MSKV, {
  refresh: () => mepmRefresh(),
  hint: t => MEPUI.hint(t),
  side: () => MEPUI.side(),
  look: p => mepsimLookAt(p, 2200),
  build: depth => {
    if (MEPM.ed.tool) MEPED.tool(null);
    if (SKJOB.on) return SKJOB.on;
    MSK.focus = null;
    SKJOB.o = { stop: false, ...(depth != null ? { depth } : {}) };
    MEPUI.progress({ ok: 0, all: 0 });
    SKJOB.on = skBuildAsync(MEPM.sysId, s => MEPUI.progress(s), SKJOB.o)
      .then(r => {
        if (r.err) log(r.err, !r.stop);
        return r;
      })
      .finally(() => {
        SKJOB.on = null;
        MEPUI.progress(null);
        if (!MEPM.on) return;
        MEPM.ed.sel = [];
        mepmRefresh();
      });
    return SKJOB.on;
  }
});
/** Marks the part id of the assembly a as changed by hand (`man`): «Собрать» of the sketch does not touch it (only the parts a sketch has made — `sk`). */
function mepmByHand(a, id, sk) {
  const p = asmPart(a, id);
  if (!p) return;
  if (sk) p.sk = sk;
  if (p.sk) p.man = 1;
}

/**
 * «Заменить на Ø50» at the branch of an outlet that runs full: key — the part of the network of the simulation («<assembly>:<part>»). A branch made by a sketch is assembled by it again, one put
 * together by hand is laid again by the same way (mepm-widen.js); one undo step. Resolves to true when it is done.
 */
export async function mepmWideAt(key) {
  const Y = mepmSys(),
    e = mepmAsm(),
    id = String(key).slice(String(key).indexOf(':') + 1);
  const b = e && String(key).startsWith(e.id + ':') ? mepmNarrowAt(Y, e, id) : null;
  if (!b || MEPM.ro) return false;
  const n = mepmSkEnd(Y, e, b);
  if (n && n.keep) {
    await skCmd('skkeep', n.id);
    return true;
  }
  if (n) {
    // the sketch gives this diameter itself: it is only assembled again
    await MSKV.build();
    return true;
  }
  let res = null;
  mepmOp(a => {
    res = mepmWiden(Y, a, b);
    return res.msgs;
  });
  if (res && !res.ok) log(res.msgs.join(' '), true);
  return !!(res && res.ok);
}

/** Arms the insert of a part of the palette: item { kind, prm, n, fit }. */
export function mepmArm(item) {
  if (MEPM.ro) return;
  mepmRiserLeave();
  const Y = mepmSys();
  const probe = Y.kit.make(item.kind, { prm: item.prm });
  MEPM.ang = 0;
  MEPM.ed.tab = 0;
  MEPED.tool({
    k: 'ins',
    kind: item.kind,
    prm: { ...item.prm },
    n: item.n,
    fit: item.fit,
    ports: Y.kit.ports(probe).length
  });
}
/** Starts the command «Труба линией» of DN d (from the active port when there is one). */
export function mepmLineTool(d) {
  if (MEPM.ro) return;
  mepmRiserLeave();
  const st = MEPM.ed;
  const act =
    MEPM.port && st.ports.find(q => q.part === MEPM.port.part && q.port === MEPM.port.port && q.state === 'free');
  MEPED.tool({
    k: 'line',
    d: d || (act && act.q.pd) || MEPM.dn,
    from: act ? { ...MEPM.port } : null,
    A: null,
    xa: null
  });
}
/** Turns what is selected by a step of the keys, of the buttons or of the menu: ↻ of a riser is clockwise seen from above (mepm-riser.js counts counterclockwise). */
export function mepmTurnSel(deg) {
  return mepmRiser() ? mepmRiserTurn(-deg) : mepmPartTurn(MEPM.ed.sel[0], deg);
}
/** Turns the part id by deg degrees about its joined port (a fastener — about its pipe). */
export function mepmPartTurn(id, deg) {
  const Y = mepmSys(),
    e = mepmAsm();
  const pt = e ? asmPart(e, id) : null;
  if (!pt) return;
  mepmOp(a => {
    if (pt.prm.host && Y.clampTurn) return (Y.clampTurn(a, id, deg), []);
    const m = mepmTurn(Y, a, id, deg);
    mepmByHand(a, id);
    return m;
  });
}
/**
 * Replaces the part id by the part repl of its family ({ kind, prm }); a part of another DN brings the reducers of the series with it. The chain is
 * never torn by a replacement: where a joint cannot be kept (no reducer of the series for it) the replacement is refused with the reason.
 */
export function mepmPartSwap(id, repl) {
  const Y = mepmSys();
  let res = null;
  mepmOp(a => {
    const sk = (asmPart(a, id) || {}).sk;
    res = asmSwap(Y, a, id, { kind: repl.kind, prm: { ...repl.prm } }, { keep: true });
    if (res.ok && res.part) mepmByHand(a, res.part.id, sk);
    return res.msgs;
  });
  if (res && !res.ok) log((res.msgs || []).join(' ') || 'Замена не выполнена', true);
  if (res && res.ok && res.part) {
    MEPM.ed.sel = [res.part.id];
    mepmRefresh();
  }
}
/**
 * Sets the length of the piece id, mm: the end on the side of the start of the chain stays (a locked part, the end chosen by hand, the outlet of a fixture
 * or the riser — mepmLenKeep), the other end moves along the axis of the piece with everything that hangs on it. Returns { ok, keep, msgs }.
 */
export function mepmPartLen(id, len) {
  const Y = mepmSys(),
    e = mepmAsm();
  const pt = e ? asmPart(e, id) : null;
  if (!pt || !(len > 0)) return { ok: false, msgs: [] };
  const K = mepmLenKeep(Y, e, id);
  if (K.err) {
    log(K.err, true);
    mepmRefresh();
    return { ok: false, msgs: [K.err] };
  }
  let res = null;
  const held = new Set(
    asmDocks(e)
      .filter(d => d.gap <= 5)
      .map(d => d.x.part + ':' + d.x.port)
  );
  mepmOp(a => {
    res = asmSetLen(Y, a, id, len, { anchor: K.keep });
    if (res.ok) mepmByHand(a, id);
    return res.msgs;
  });
  if (res && !res.ok) log((res.msgs || []).join(' ') || 'Длина не изменена', true);
  // a docking behind the moving end (a branch to another fixture) parts: said at once, the checks show it too
  const e2 = mepmAsm();
  const torn = res && res.ok && e2 ? asmDocks(e2).filter(d => d.gap > 5 && held.has(d.x.part + ':' + d.x.port)) : [];
  for (const d of torn)
    log(`Стыковка разошлась на ${Math.round(d.gap)} мм: поправьте ветку или состыкуйте заново`, true);
  return { ok: !!(res && res.ok), keep: K.keep, msgs: (res && res.msgs) || [], torn: torn.length };
}
/** Chooses the end of the piece id that stays when its length changes: 'a' | 'b', or null — by the chain (mepmLenKeep). One undo step. */
export function mepmPartHold(id, end) {
  mepmOp(a => {
    const p = asmPart(a, id);
    if (!p) return [];
    if (end === 'a' || end === 'b') p.hold = end;
    else delete p.hold;
    return [];
  });
}
/** Locks (on true) or unlocks the parts ids: a locked part is moved by no operation of the mode. One undo step. */
export function mepmPartLock(ids, on) {
  const list = (ids || []).filter(Boolean);
  if (!list.length) return log('Закрепить: выберите детали');
  let n = 0;
  mepmOp(a => {
    n = mepmLockSet(a, list, on);
    return [];
  });
  if (n) log(on ? `Закреплено деталей: ${n}` : `Откреплено деталей: ${n}`);
}
/** Sets the slope of the horizontal piece id: v in the unit ('mm' — mm per m, 'pc' — per cent). */
export function mepmPartSlope(id, v, unit) {
  const Y = mepmSys();
  const i = unit === 'pc' ? v / 100 : v / 1000;
  if (!isFinite(i) || Math.abs(i) > 0.5) return log('Уклон: число в мм/м или в процентах', true);
  mepmOp(a => {
    const m = mepmSetSlope(Y, a, id, i);
    mepmByHand(a, id);
    return m;
  });
}
/** A command of the bar or of a panel by its name. */
export function mepmCmd(name, arg) {
  const st = MEPM.ed,
    Y = mepmSys(),
    e = mepmAsm();
  if (name === 'undo') return undo();
  if (name === 'redo') return redo();
  if (MEPM.ro) return;
  if (/^sk[a-z]+$/.test(name) && name !== 'sketch') return skCmd(name, arg);
  // these commands work on an assembly of parts: a riser that was taken gives way to the one edited before it
  if (/^(sketch|move|copy|conn|disc|clamp|align|dock|offer)$/.test(name) && mepmRiserLeave()) return mepmCmd(name, arg);
  switch (name) {
    case 'sel':
      return MEPED.tool(null);
    case 'line':
      return mepmLineTool(arg);
    case 'sketch':
      return MEPED.tool({ k: 'sketch', pts: [], lock: null, cur: null });
    case 'move':
    case 'copy':
      return MEPED.tool({ k: name, ph: st.sel.length ? 'base' : 'sel', base: null });
    case 'conn':
      return MEPED.tool({ k: 'conn', a: null });
    case 'disc':
      return MEPED.tool({ k: 'disc' });
    case 'clamp':
      return MEPED.tool({ k: 'clamp', clip: MEPM.clip || 'm8' });
    case 'wallpt':
      return MEPED.tool({ k: 'wallpt', id: arg });
    case 'riser':
      return MEPED.tool({ k: 'riser', A: null });
    case 'rstee':
      return MEPED.tool({ k: 'rstee' });
    case 'align': {
      // at a part: its single free port is the first one
      const one = e && st.sel.length === 1 ? asmPart(e, st.sel[0]) : null;
      const fr = one ? st.ports.filter(q => q.part === one.id && q.state === 'free') : [];
      MEPED.tool({ k: 'align', A: fr.length === 1 ? { part: one.id, port: fr[0].port } : null });
      if (fr.length === 1) MEPUI.hint(MEP_HINT.align2);
      return;
    }
    case 'alignOk':
      return mepmAlignApply();
    case 'alignNo':
      return st.tool && st.tool.k === 'align' && mepmAlignDrop(st.tool);
    case 'wp': {
      // the next working plane (the key П), or the one named
      const ks = MEP_WP.map(x => x[0]);
      const now = MEPM.wpPick || (MEPM.wp && MEPM.wp.k) || 'floor';
      const k = arg || ks[(ks.indexOf(now) + 1) % ks.length];
      const m = mepmPlaneMode(k);
      MEPUI.hint(m);
      return log(m);
    }
    case 'wpview':
      return mepmPlaneLook();
    case 'del':
      if (!e || !st.sel.length) return log('Удалить: выберите детали');
      if (mepmRiser()) return mepmRiserDel(st.sel.slice());
      {
        const ids = st.sel.slice();
        st.sel = [];
        mepmOp(a => mepmDelete(Y, a, ids));
      }
      return;
    case 'all':
      return e && MEPED.select(e.parts.map(p => p.id));
    case 'group':
      return e && st.sel.length && MEPED.select(asmGroup(e, st.sel[0]));
    case 'tab':
      st.tab++;
      return mepmDraw();
    case 'rot90':
      MEPM.ang = (MEPM.ang + 90) % 360;
      return mepmDraw();
    case 'iturn': {
      // the turn of the part being inserted by a button of the panel (arg — degrees)
      MEPM.ang = (((MEPM.ang + (+arg || 0)) % 360) + 360) % 360;
      const T = st.tool;
      if (T && T.k === 'ins' && T.ev) MEP_INS.move(T.ev, T);
      MEPUI.hint(`${MEP_HINT.ins} Поворот: ${MEPM.ang}°.`);
      MEPUI.side();
      return mepmDraw();
    }
    case 'lock':
    case 'unlock':
      return mepmPartLock(arg || st.sel, name === 'lock');
    case 'locktog': {
      const ids = arg || st.sel;
      if (!e || !ids.length) return log('Закрепить: выберите детали');
      const all = ids.every(id => (asmPart(e, id) || {}).lock);
      return mepmPartLock(ids, !all);
    }
    case 'hold':
      return st.sel.length === 1 && mepmPartHold(st.sel[0], arg);
    case 'undock':
      return mepmOp(a => {
        asmUndock(a, arg);
      });
    case 'dock': {
      let n = 0;
      mepmOp(a => {
        n = mepmDockAll(a, 40);
      });
      return log(
        n ? `Состыковано портов: ${n}` : 'Рядом со свободными портами (до 40 мм) нет выпусков приборов и стояка'
      );
    }
    case 'offer': {
      if (!e || !Y.clampOffer) return;
      const r = Y.clampOffer(e, { clip: MEPM.clip || 'm8' });
      MEPM.offer = { asm: e.id, parts: r.parts, steps: r.steps, none: r.none };
      if (!r.parts.length)
        log(r.steps.length ? 'Креплений по шагу хватает' : 'Нет труб, для которых в руководстве есть шаг креплений');
      MEPUI.side();
      return mepmDraw();
    }
    case 'offerOk': {
      const parts = (MEPM.offer || {}).parts || [];
      MEPM.offer = null;
      if (parts.length)
        mepmOp(a => {
          for (const pt of parts) if (asmPart(a, pt.prm.host)) a.parts.push(pt);
        });
      else mepmRefresh();
      return;
    }
    case 'offerNo':
      MEPM.offer = null;
      MEPUI.side();
      return mepmDraw();
    case 'fixauto':
      return mepmOp(a => {
        Y.clampWall(a, arg, null);
      });
  }
}

/** The turns of the menu of the right button with their keys. */
const MEP_TURNS = [
  [15, 'R'],
  [-15, 'Shift+R'],
  [45, 'Q'],
  [90, 'W'],
  [180, 'F']
];
/**
 * The items of the menu of the right button over the 3D window in the MEP mode (null — the mode is off: the menu of the program): the part under the
 * cursor x, y (screen) is selected when it is not; then «Закрепить / Открепить», the turns by 15 / 45 / 90 / 180°, the end a pipe keeps, «Удалить».
 * Items: { h } — a heading, { a, n, k } — an action for mepmCtxRun, its name and its key.
 */
export function mepmCtxItems(x, y) {
  if (!MEPM.on || MEPM.ro) return null;
  // only over the 3D window (the plan beside it keeps the menu of the program)
  if (x != null && V3.r) {
    const R = V3.r.domElement.getBoundingClientRect();
    if (x < R.left || x > R.right || y < R.top || y > R.bottom) return null;
  }
  const e = mepmAsm(),
    st = MEPM.ed,
    rs = mepmRiser();
  const pk = e && x != null && !(rs && mepmRiserWhole()) ? mepmPickAt({ clientX: x, clientY: y }) : null;
  if (pk && pk.part && !st.sel.includes(pk.part)) MEPED.select([pk.part]);
  const out = [];
  if (!e || !st.sel.length) {
    out.push({ h: 'MEP-режим' }, { a: 'undo', n: 'Отменить', k: 'Ctrl+Z' }, { a: 'redo', n: 'Вернуть', k: 'Ctrl+Y' });
    return out;
  }
  const Y = mepmSys();
  const one = st.sel.length === 1 ? asmPart(e, st.sel[0]) : null;
  if (rs) {
    out.push({ h: one ? Y.kit.name(e, one) : `Стояк «${e.name}»` });
    if (!one || (Y.riser.part(e, one.id) || {}).a != null) {
      out.push({ h: 'Повернуть вокруг оси стояка' });
      for (const [d, k] of MEP_TURNS) out.push({ a: 'turn:' + d, n: (d < 0 ? '↺ ' : '↻ ') + Math.abs(d) + '°', k });
    }
    out.push({ h: '' }, { a: 'rstee', n: '+ Тройник', k: '' });
    if (one) out.push({ a: 'del', n: 'Удалить', k: 'Del' });
    return out;
  }
  const all = st.sel.every(id => (asmPart(e, id) || {}).lock);
  out.push({ h: one ? (Y.kit.name ? Y.kit.name(e, one) : one.k) : `Выбрано деталей: ${st.sel.length}` });
  out.push({ a: all ? 'unlock' : 'lock', n: all ? 'Открепить' : 'Закрепить', k: 'L' });
  if (one) {
    out.push({ h: 'Повернуть вокруг оси порта' });
    for (const [d, k] of MEP_TURNS) out.push({ a: 'turn:' + d, n: (d < 0 ? '↺ ' : '↻ ') + Math.abs(d) + '°', k });
    if (one.prm.len != null) {
      out.push({ h: 'При изменении длины держать' });
      for (const [v, n] of [
        ['', 'авто (сторона выпуска / стояка)'],
        ['a', 'конец a'],
        ['b', 'конец b']
      ])
        out.push({ a: 'hold:' + v, n: ((one.hold || '') === v ? '● ' : '○ ') + n, k: '' });
    }
  }
  if (one && st.ports.some(q => q.part === one.id && q.state === 'free'))
    out.push({ a: 'align', n: 'Выставить…', k: 'В' });
  out.push({ h: '' }, { a: 'del', n: 'Удалить', k: 'Del' });
  return out;
}
/** Runs an item of the menu of the right button of the MEP mode (mepmCtxItems). */
export function mepmCtxRun(a) {
  const st = MEPM.ed;
  if (a.startsWith('turn:')) return (st.sel.length === 1 || mepmRiserWhole()) && mepmTurnSel(+a.slice(5));
  if (a.startsWith('hold:')) return mepmCmd('hold', a.slice(5) || null);
  return mepmCmd(a);
}
