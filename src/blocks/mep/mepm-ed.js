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
import { documentState } from '../../core/document.js';
import { P } from '../../core/geom.js';
import { redo, undo } from '../../core/history.js';
import {
  asmAdd,
  asmBranch,
  asmChecks,
  asmConnect,
  asmCopy,
  asmDisconnect,
  asmDo,
  asmEditor,
  asmGroup,
  asmInsertFree,
  asmLine,
  asmLinkOf,
  asmMove,
  asmPart,
  asmSetLen,
  asmSwap,
  asmUndock,
  asmXf
} from '../assembly/index.js';
import { log } from '../uikit/index.js';
import { V3, req3 } from '../view3d/index.js';
import {
  MEPM,
  mepmAsm,
  mepmCfg,
  mepmDelete,
  mepmDockAll,
  mepmInsert,
  mepmSetSlope,
  mepmStartAt,
  mepmSub,
  mepmSys,
  mepmTurn
} from './mepm-core.js';
import {
  MEPV,
  mepmAxisT,
  mepmDraw,
  mepmPickAt,
  mepmProjW,
  mepmRay,
  mepmSurfAt,
  mepmViewData,
  mepmW,
  mepmXPortAt
} from './mepm-view.js';

/** What the panels of the mode give to the editor (mepm-ui.js fills it): side(), toolbar(), hint(text), dyn(ch, label). */
export const MEPUI = { side() {}, toolbar() {}, hint() {}, dyn() {} };
/** The remarks of the assembly being edited (asmChecks), refreshed after every change. */
export const MEPC = { list: [], ver: -1 };

const MEP_HINT = {
  none: 'Щелчок по детали — выбрать её (Shift — добавить, двойной щелчок — всё соединённое); по порту — сделать его активным. Деталь в палитре слева — вставить. Esc — выйти из режима.',
  ins: 'Вставка: щелчок по свободному порту (кольцо), по выпуску прибора или стояку (квадрат), по трубе (тройник встанет в разрыв) или в любом месте — деталь встанет в активный порт. Tab — другой порт детали, R — повернуть на 15° (Shift — обратно), число — угол поворота.',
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
  wallpt: 'Точка крепления на стене: укажите новую точку на стене или плите.'
};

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
  let msgs = [];
  const sig = a => JSON.stringify([a.parts, a.links, a.ext]);
  try {
    const a2 = mepmClone(e);
    const r = fn(a2);
    if (sig(a2) === sig(e)) msgs = r || [];
    else
      msgs =
        asmDo(e, a => {
          const r1 = fn(a);
          if (dock) mepmDockAll(a, 12);
          if (Y.settle) Y.settle(a);
          return r1;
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
    } else if (/^[rRкК]$/.test(k)) MEPM.ang = (((MEPM.ang + (ev.shiftKey ? -15 : 15)) % 360) + 360) % 360;
    else return false;
    if (T.ev) MEP_INS.move(T.ev, T);
    mepmDraw();
    MEPUI.hint(`${MEP_HINT.ins} Поворот: ${MEPM.ang}°.`);
    return true;
  },
  wants: () => true,
  typed(nums, dir, T) {
    MEPM.ang = ((nums[0] % 360) + 360) % 360;
    if (T.ev) MEP_INS.move(T.ev, T);
    mepmDraw();
    MEPUI.hint(`${MEP_HINT.ins} Поворот: ${MEPM.ang}°.`);
  }
};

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
      // a free horizontal run goes down by the slope of the mode from its first point to the second
      const hl = Math.hypot(p[0] - S0.p[0], p[1] - S0.p[1]);
      if (st.lock !== 'z' && hl > 1 && Math.abs(p[2] - S0.p[2]) < 0.5) p[2] = S0.p[2] - (hl * (MEPM.slope || 0)) / 1000;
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
        // the sockets look against the flow: to the first point, unless a socket of a riser is there (or an outlet of a fixture is at the end)
        const rev = S0.xp ? S0.xp.conn !== 'sock' : E.xp ? E.xp.conn === 'sock' : true;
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
          const rev = S1.xp ? S1.xp.conn !== 'sock' : E1.xp ? E1.xp.conn === 'sock' : true;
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
/** The fixing of a fastener in words: «Хомут DN50 → стена, шпилька 120 мм». */
export function mepmFixText(prm) {
  const where =
    { wall: 'стена', ceil: 'плита', far: 'опора далеко', floor: 'труба в полу или в стене', none: 'нет опоры' }[
      prm.kind
    ] || '';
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
  rect: () => V3.r.domElement.getBoundingClientRect(),
  axisT: (ev, P0, d) => mepmAxisT(ev, P0, d),
  pick: ev => (mepmPickAt(ev) || {}).part || null,
  plane: ref => ({ a: 2, v0: ref ? ref[2] : -((mepmAsm() || {}).z || 0) }),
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
  onSelect: () => {
    MEPV.tip = '';
  },
  cmd: name => mepmCmd(name),
  rotKey: ev => mepmPartTurn(MEPM.ed.sel[0], ev.shiftKey ? -15 : 15),
  dynOpen: ch => MEPUI.dyn(ch),
  tools: { ins: MEP_INS, line: MEP_LINE, clamp: MEP_CLAMP, wallpt: MEP_WALLPT }
};
/** The common editor of an assembly over the main 3D scene. */
export const MEPED = asmEditor(MEPM.ed, MEP_VIEW);

/** Arms the insert of a part of the palette: item { kind, prm, n, fit }. */
export function mepmArm(item) {
  if (MEPM.ro) return;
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
/** Turns the part id by deg degrees about its joined port (a fastener — about its pipe). */
export function mepmPartTurn(id, deg) {
  const Y = mepmSys(),
    e = mepmAsm();
  const pt = e ? asmPart(e, id) : null;
  if (!pt) return;
  mepmOp(a => (pt.prm.host && Y.clampTurn ? (Y.clampTurn(a, id, deg), []) : mepmTurn(Y, a, id, deg)));
}
/** Replaces the part id by the part repl of its family ({ kind, prm }). */
export function mepmPartSwap(id, repl) {
  const Y = mepmSys();
  let res = null;
  mepmOp(a => {
    res = asmSwap(Y, a, id, { kind: repl.kind, prm: { ...repl.prm } });
    return res.msgs;
  });
  if (res && !res.ok) log((res.msgs || []).join(' ') || 'Замена не выполнена', true);
  if (res && res.ok && res.part) {
    MEPM.ed.sel = [res.part.id];
    mepmRefresh();
  }
}
/** Sets the length of the piece id, mm (the end joined first stays, what hangs on the other end moves with it). */
export function mepmPartLen(id, len) {
  const Y = mepmSys(),
    e = mepmAsm();
  const pt = e ? asmPart(e, id) : null;
  if (!pt || !(len > 0)) return;
  const anchor = asmLinkOf(e, { part: id, port: 'a' }) || !asmLinkOf(e, { part: id, port: 'b' }) ? 'a' : 'b';
  let res = null;
  mepmOp(a => {
    res = asmSetLen(Y, a, id, len, { anchor });
    return res.msgs;
  });
  if (res && !res.ok) log((res.msgs || []).join(' ') || 'Длина не изменена', true);
}
/** Sets the slope of the horizontal piece id: v in the unit ('mm' — mm per m, 'pc' — per cent). */
export function mepmPartSlope(id, v, unit) {
  const Y = mepmSys();
  const i = unit === 'pc' ? v / 100 : v / 1000;
  if (!isFinite(i) || Math.abs(i) > 0.5) return log('Уклон: число в мм/м или в процентах', true);
  mepmOp(a => mepmSetSlope(Y, a, id, i));
}
/** A command of the bar or of a panel by its name. */
export function mepmCmd(name, arg) {
  const st = MEPM.ed,
    Y = mepmSys(),
    e = mepmAsm();
  if (name === 'undo') return undo();
  if (name === 'redo') return redo();
  if (MEPM.ro) return;
  switch (name) {
    case 'sel':
      return MEPED.tool(null);
    case 'line':
      return mepmLineTool(arg);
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
    case 'del':
      if (!e || !st.sel.length) return log('Удалить: выберите детали');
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
