/**
 * blocks/assembly/asm-ed
 *
 * The editor of an assembly without drawing: the logic of the interaction that the constructor of the collector node had (plumbing/manifold-ed.js) — the
 * command and its phases, the snaps (port → centre → end → working plane), the port under the cursor, the orthogonal mode and the axis lock, the ghost of the
 * part being inserted, the numbers typed by hand, the keys and the order of Esc. The editor knows neither the 3D engine nor the kinds of the parts: everything
 * it needs it asks of the adapter V (typedef AsmEdView) — the window of the collector gives the adapter of its own WebGL view (mf3Proj, mf3Ray, mf3Pick) and of
 * the operations mp*, the MEP mode (blocks/mep) — the adapter of the main three.js scene and of the operations of an element «asm». A system adds its own
 * commands by the table V.tools (click / move / key / esc / typed of a command by its name).
 *
 * @typedef {object} AsmEdView  the adapter of a view and of the data of the assembly being edited
 * @property {() => (object|null)} cfg  the configuration { parts, links } being edited (null — nothing is open)
 * @property {(pt:object) => object[]} ports  the ports of a part
 * @property {(c:object, id:string) => (object|undefined)} part  a part by id
 * @property {(ev:object) => {o:number[], d:number[]}} ray  the ray of the cursor (the axes of the assembly)
 * @property {(p:number[]) => {x:number, y:number, ok:boolean}} proj  the screen image of a point, px from the corner of the view
 * @property {() => {left:number, top:number}} rect  the rectangle of the view on the page
 * @property {(ev:object, P0:number[], d:number[]) => (number|null)} axisT  the parameter along the line P0 + t·d nearest to the ray of the cursor
 * @property {(ev:object) => (string|null)} pick  the id of the part under the cursor
 * @property {(ref:(number[]|null)) => ({a:number, v0:number}|{n:number[], c:number, o:number[], u:number[], v:number[]})} plane  the working plane: the axis
 *   a (0, 1, 2) it is normal to and its coordinate v0; or any plane — its unit normal n, n·p = c, a point o of it and two unit directions u, v in it (the
 *   grid of the snaps and the orthogonal mode go along u and v: a vertical plane of a wall in the MEP mode)
 * @property {(fn:(c:object) => (string[]|void)) => (string[]|undefined)} op  runs an operation as one undo step and rebuilds the view; returns the messages
 * @property {() => void} draw  redraws the view
 * @property {() => void} refresh  rebuilds everything after the configuration changed
 * @property {() => void} side  refreshes the property panel
 * @property {() => void} toolbar  marks the active command
 * @property {(t:string) => void} hint  shows a hint
 * @property {(m:string, bad?:boolean) => void} log  a message for the user
 * @property {object} hints  the hints of the commands by the keys none, ins, move1, moveB, moveT, conn, connB, disc, pipe
 * @property {(parts:object[]) => *} ghost  the ghost of a list of parts (a handle the view draws)
 * @property {(g:*) => void} freeGhost  frees a ghost
 * @property {(c:object, kind:string, ref:object, tab:number, prm:object) => (object|null)} insertAt  a new part joined to the free port ref
 * @property {(kind:string, prm:object, p:number[]) => object} freePart  a new part standing free at the point p (not in the configuration)
 * @property {(c:object, f:object) => object} insertFree  puts the part made by freePart into the configuration
 * @property {(c:object, ids:string[], d:number[]) => *} move
 * @property {(c:object, ids:string[], d:number[]) => string[]} copy
 * @property {(c:object, a:object, b:object) => {ok:boolean, msgs:string[]}} connect
 * @property {(c:object, ref:object) => *} disconnect
 * @property {(c:object, pts:number[][], T:object, a:object, b:object) => object} addPipe
 * @property {(pt:object, map:object) => void} xf  applies a map to a part
 * @property {(c:object, id:string) => string[]} group  the parts connected to a part
 * @property {(ids:string[]) => void} [onSelect]  the selection has changed
 * @property {(name:string) => void} cmd  a command of the command bar by its name (undo, redo, all, tab, rot90, del)
 * @property {(ev:object) => void} rotKey  the key R with a selection and without a command
 * @property {(ev:object) => boolean} [selKey]  another key with a selection and without a command (the MEP mode: Q / W / F — the turn by 45 / 90 / 180°,
 *   L — the lock); true — the key is taken
 * @property {(ch:string) => void} dynOpen  opens the field of the typed number with the first character
 * @property {Object<string, object>} [tools]  the commands of the system: { click(ev, T), move(ev, T), key(ev, T) → handled, esc(T) → handled, wants(T), typed(nums, dir, T) }
 */
/** The sum a + b of two 3D vectors. */
const edAdd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
/** The difference a − b of two 3D vectors. */
const edSub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** The vector a scaled by s. */
const edMul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
/** The unit vectors of the axes by their letters. */
const ED_AX = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
/** The value rounded to the step s (as is when s is 0). */
const edRnd = (v, s) => (s > 0 ? Math.round(v / s) * s : v);
/** The dot product of two 3D vectors. */
const edDot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** The point p of the plane pl (a plane with u, v) rounded to the grid of the step s along u and v from its point o. */
function edPlaneRnd(p, pl, s) {
  const q = edSub(p, pl.o);
  return edAdd(edAdd(pl.o, edMul(pl.u, edRnd(edDot(q, pl.u), s))), edMul(pl.v, edRnd(edDot(q, pl.v), s)));
}
/** The value rounded to 0.1. */
const edRnd1 = v => Math.round(v * 10) / 10;

/**
 * The numbers of a typed text: the comma is the decimal separator («10,5» is 10.5), several numbers are separated by a space or «;» («10,5;0;0»).
 * Returns the numbers that parse.
 */
export function asmEdNums(txt) {
  return String(txt)
    .split(/[\s;]+/)
    .map(s => s.trim().replace(/,/g, '.').replace('·', '.'))
    .filter(s => s !== '')
    .map(s => (/^[-+]?(\d+\.?\d*|\.\d+)$/.test(s) ? parseFloat(s) : NaN))
    .filter(v => isFinite(v));
}
/** Orthogonal legs from a to b: x, then y, then z (the points after a). */
function asmEdLegs(a, b) {
  const out = [],
    cur = a.slice();
  for (const k of [0, 1, 2])
    if (Math.abs(b[k] - cur[k]) > 0.5) {
      cur[k] = b[k];
      out.push(cur.slice());
    }
  return out.length ? out : [b.slice()];
}

/**
 * The editor of an assembly over the state st and the adapter V.
 * @param {object} st  the state: { sel (ids of the parts), tool, snap (the step of the grid, mm), plane, ortho, rot, tab, lock ('x' | 'y' | 'z' | null), hov, cur,
 *   ports ([{ part, port, p, d, state }] — the view fills them), ghost }
 * @param {AsmEdView} V  the adapter of the view and of the data
 * @returns {object} the editor: planePt, sc, portAt, snap, ortho, tool, select, ghostIns, insertClick, movedParts, applyMove, click, pipeClick, pipeFinish,
 *   typed, wantsNumber, esc, hover, key
 */
export function asmEditor(st, V) {
  /** The command of the system for the active tool (the table V.tools), or null. */
  const own = T => (T && V.tools && V.tools[T.k]) || null;
  const ED = {
    st,
    V,
    /** The point of the ray of the event on the working plane (null when the ray is parallel to it or looks away). */
    planePt(ev, ref) {
      const { o, d } = V.ray(ev);
      const pl = V.plane(ref);
      if (pl.n) {
        const dn = edDot(d, pl.n);
        if (Math.abs(dn) < 1e-4) return null;
        const t = (pl.c - edDot(o, pl.n)) / dn;
        return t < 0 ? null : edAdd(o, edMul(d, t));
      }
      const { a, v0 } = pl;
      if (Math.abs(d[a]) < 1e-4) return null;
      const t = (v0 - o[a]) / d[a];
      if (t < 0) return null;
      const p = edAdd(o, edMul(d, t));
      p[a] = v0;
      return p;
    },
    /** The distance in pixels from the cursor of the event to the screen image of the point p. */
    sc(ev, p) {
      const q = V.proj(p),
        r = V.rect();
      return q.ok ? Math.hypot(ev.clientX - r.left - q.x, ev.clientY - r.top - q.y) : 1e9;
    },
    /**
     * The port under the cursor (within 14 px, the nearest) or null: { part, port, p, d, state }. Ports that lie at the same point (within a pixel) are told
     * apart the same way every time: not the port of the part the command has already taken (connect), not the port of a selected part, then by the name.
     */
    portAt(ev) {
      const cand = [];
      for (const q of st.ports) {
        if (q.state === 'closed') continue;
        const d = ED.sc(ev, q.p);
        if (d < 14) cand.push({ q, d });
      }
      if (!cand.length) return null;
      const dmin = Math.min(...cand.map(x => x.d));
      const T = st.tool;
      const taken = T && T.a ? T.a.part : null;
      const rank = q => (q.part === taken ? 2 : 0) + (st.sel.includes(q.part) ? 1 : 0);
      const tie = cand.filter(x => x.d <= dmin + 1);
      tie.sort((a, b) => rank(a.q) - rank(b.q) || (a.q.part + ':' + a.q.port < b.q.part + ':' + b.q.port ? -1 : 1));
      return tie[0].q;
    },
    /**
     * The snap point under the cursor: { p, kind ('port' | 'center' | 'end' | 'plane'), ref }. Ports first, then the centres of the parts and the ends of
     * the pipes, else the point of the working plane (the step of the grid). ref — the plane point of the base (the plane passes through it).
     */
    snap(ev, ref) {
      const c = V.cfg();
      if (!c) return null;
      const q = ED.portAt(ev);
      if (q) return { p: q.p, kind: 'port', ref: { part: q.part, port: q.port }, state: q.state };
      let best = null,
        bd = 12;
      for (const pt of c.parts) {
        const ps = V.ports(pt);
        const cn = ps.length > 1 ? [0, 1, 2].map(i => (ps[0].p[i] + ps[1].p[i]) / 2) : pt.p;
        for (const [p, k] of [
          [cn, 'center'],
          [pt.p, 'end']
        ]) {
          const d = ED.sc(ev, p);
          if (d < bd) {
            bd = d;
            best = { p, kind: k, part: pt.id };
          }
        }
      }
      if (best) return best;
      // the points of the model around the assembly (the MEP mode: the ports of the fixtures, the surfaces)
      const more = V.snapMore ? V.snapMore(ev, ref) : null;
      if (more) return more;
      let p = null;
      if (st.lock && ref) {
        const ax = ED_AX[st.lock];
        const t = V.axisT(ev, ref, ax);
        if (t != null) p = edAdd(ref, edMul(ax, edRnd(t, st.snap)));
      } else {
        p = ED.planePt(ev, ref);
        if (p) {
          const pl = V.plane(ref);
          p = pl.n ? edPlaneRnd(p, pl, st.snap) : p.map((v, i) => (i !== pl.a ? edRnd(v, st.snap) : v));
        }
      }
      return p ? { p, kind: 'plane' } : null;
    },
    /** The direction and the length of the move from the base to the point p: the dominant axis when the orthogonal mode is on; { p, d (unit), len }. */
    ortho(base, p) {
      let v = edSub(p, base);
      const pl = st.ortho && !st.lock ? V.plane(base) : null;
      if (pl && pl.n && pl.u) {
        // a plane of its own (a wall): the legs go along its directions u and v
        const a = edDot(v, pl.u),
          b = edDot(v, pl.v);
        v = Math.abs(a) >= Math.abs(b) ? edMul(pl.u, a) : edMul(pl.v, b);
      } else if (pl) {
        const k = [0, 1, 2].reduce((m, i) => (Math.abs(v[i]) > Math.abs(v[m]) ? i : m), 0);
        v = v.map((x, i) => (i === k ? x : 0));
      }
      const len = Math.hypot(...v);
      return { p: edAdd(base, v), d: len > 1e-6 ? edMul(v, 1 / len) : [1, 0, 0], len };
    },
    /** Starts a command (or ends the active one when tool is null) and shows its hint. */
    tool(tool) {
      st.tool = tool;
      st.lock = null;
      V.freeGhost(st.ghost);
      st.ghost = null;
      st.cur = null;
      const H = V.hints;
      const k = tool ? tool.k : 'none';
      let h = H[k] || H.none;
      if (tool && (k === 'move' || k === 'copy'))
        h = tool.ph === 'to' ? H.moveT : tool.ph === 'base' ? H.moveB : H.move1;
      if (tool && k === 'conn') h = H.conn;
      V.hint(h);
      V.toolbar();
      V.draw();
      V.side();
    },
    /** Selects the parts ids (replacing the selection) and refreshes the panels. */
    select(ids) {
      st.sel = ids.filter((v, i) => ids.indexOf(v) === i);
      if (V.onSelect) V.onSelect(st.sel);
      V.draw();
      V.side();
    },
    /** Hover / ghost update of the insert command: the part that would be placed at the cursor, drawn translucent. */
    ghostIns(ev) {
      const T = st.tool,
        c = V.cfg();
      if (!c || !T || T.k !== 'ins') return;
      const sn = ED.snap(ev);
      if (!sn) return;
      st.cur = sn;
      const tgt = sn.kind === 'port' && sn.state === 'free' ? sn.ref : null;
      const key = JSON.stringify([T.kind, T.prm, st.tab, st.rot, st.plane, tgt, sn.p.map(v => Math.round(v))]);
      if (st.ghost && st.ghost.key === key) return;
      let part = null;
      try {
        if (tgt) {
          const tp = V.part(c, tgt.part);
          const scratch = { parts: [JSON.parse(JSON.stringify(tp))], links: [] };
          part = V.insertAt(scratch, T.kind, tgt, st.tab, T.prm);
          if (part) {
            const mine = V.ports(part).filter(q => !q.closed);
            T.tabN = mine.length;
          }
        } else part = V.freePart(T.kind, T.prm, sn.p);
      } catch (err) {
        part = null;
      }
      V.freeGhost(st.ghost);
      st.ghost = part ? { key, meshes: V.ghost([part]) } : null;
    },
    /** Applies the insert command at the point of the event. */
    insertClick(ev) {
      const T = st.tool;
      const sn = ED.snap(ev);
      if (!sn) return;
      const tgt = sn.kind === 'port' ? sn.ref : null;
      if (tgt && sn.state !== 'free') {
        V.log('Порт уже соединён: сначала разъедините его', true);
        return;
      }
      let id = null;
      V.op(c => {
        let pt = tgt ? V.insertAt(c, T.kind, tgt, st.tab, T.prm) : null;
        if (!pt) pt = V.insertFree(c, V.freePart(T.kind, T.prm, sn.p));
        id = pt.id;
      });
      st.sel = id ? [id] : [];
      st.ghost = null;
      V.refresh();
    },
    /** The selected parts as they would stand after the move by d (clones), for the ghost of «Перенести» / «Копировать». */
    movedParts(c, d) {
      return st.sel.map(id => {
        const n = JSON.parse(JSON.stringify(V.part(c, id)));
        V.xf(n, { pt: p => [p[0] + d[0], p[1] + d[1], p[2] + d[2]], vec: v => v });
        return n;
      });
    },
    /** Moves or copies the selection by d as one step (the number or the second point). */
    applyMove(d) {
      const T = st.tool;
      if (Math.hypot(...d) < 0.01) return;
      const ids = st.sel.slice();
      if (T.k === 'copy') {
        let nw = [];
        V.op(c => {
          nw = V.copy(c, ids, d);
        });
        st.sel = nw;
      } else V.op(c => V.move(c, ids, d));
      V.refresh();
      if (T.k === 'copy') {
        T.ph = 'to';
        ED.tool(T);
      } else ED.tool(null);
    },
    /** A click on the view with the active command (or a plain selection when there is none). */
    click(ev) {
      const T = st.tool,
        c = V.cfg();
      if (!c) return;
      const X = own(T);
      if (X && X.click) return X.click(ev, T);
      if (T && T.k === 'ins') return ED.insertClick(ev);
      if (T && (T.k === 'move' || T.k === 'copy')) {
        if (T.ph === 'sel') {
          const id = V.pick(ev);
          if (id) {
            st.sel = [id];
            T.ph = 'base';
            ED.tool(T);
          }
          return;
        }
        const sn = ED.snap(ev, T.ph === 'to' ? T.base : null);
        if (!sn) return;
        if (T.ph === 'base') {
          T.base = sn.p.slice();
          T.ph = 'to';
          ED.tool(T);
          return;
        }
        const o = ED.ortho(T.base, sn.p);
        return ED.applyMove(edSub(sn.kind === 'plane' || st.ortho ? o.p : sn.p, T.base));
      }
      if (T && T.k === 'conn') {
        const q = ED.portAt(ev);
        if (!q) return;
        if (!T.a) {
          T.a = { part: q.part, port: q.port };
          V.hint(V.hints.connB);
          V.draw();
          return;
        }
        if (q.state !== 'free') {
          V.log('Порт второй детали занят: сначала разъедините его', true);
          return;
        }
        const a = T.a;
        T.a = null;
        const res = { ok: false };
        V.op(cc => {
          Object.assign(res, V.connect(cc, a, { part: q.part, port: q.port }));
          return res.msgs;
        });
        if (!res.ok) V.log((res.msgs || []).join(' '), true);
        else st.sel = [a.part];
        V.hint(V.hints.conn);
        V.refresh();
        return;
      }
      if (T && T.k === 'disc') {
        const q = ED.portAt(ev);
        if (!q) return;
        if (q.state === 'free') {
          V.log('Порт и так свободен');
          return;
        }
        V.op(cc => {
          V.disconnect(cc, { part: q.part, port: q.port });
        });
        return;
      }
      if (T && T.k === 'pipe') return ED.pipeClick(ev);
      // select
      const id = V.pick(ev);
      if (!id || !V.part(c, id)) {
        if (!ev.shiftKey) ED.select([]);
        return;
      }
      if (ev.shiftKey) ED.select(st.sel.includes(id) ? st.sel.filter(x => x !== id) : st.sel.concat(id));
      else ED.select([id]);
    },
    /** A click of the pipe command: a point (snapped to a port, a centre, an end or the plane), the runs are orthogonal. */
    pipeClick(ev) {
      const T = st.tool;
      const last = T.pts[T.pts.length - 1];
      const sn = ED.snap(ev, last || null);
      if (!sn) return;
      let p = sn.p.slice();
      if (last && sn.kind === 'plane') p = ED.ortho(last, p).p;
      const isPort = sn.kind === 'port' && sn.state === 'free';
      if (!T.pts.length) {
        T.pts.push(p);
        if (isPort) T.a = sn.ref;
        V.hint(V.hints.pipe);
        return V.draw();
      }
      // a run to a port that is off the axes: legs by the axes (x, then y, then z)
      const legs = asmEdLegs(last, p);
      for (const q of legs) if (Math.hypot(...edSub(q, T.pts[T.pts.length - 1])) > 0.5) T.pts.push(q);
      if (isPort) {
        T.b = sn.ref;
        return ED.pipeFinish();
      }
      V.draw();
    },
    /** Finishes the pipe: a part «pipe» by the points, joined to the ports at its ends (one step). */
    pipeFinish() {
      const T = st.tool;
      if (!T || T.pts.length < 2) {
        T.pts = [];
        T.a = T.b = null;
        V.draw();
        return;
      }
      const pts = T.pts.map(p => p.slice()),
        a = T.a,
        b = T.b;
      let id = null;
      V.op(c => {
        id = V.addPipe(c, pts, T, a, b).id;
      });
      T.pts = [];
      T.a = T.b = null;
      st.sel = id ? [id] : [];
      V.refresh();
    },
    /** The number typed in the dynamic field: the length (along the direction of the cursor), or dx dy dz (three numbers separated by a space or «;»). */
    typed(txt) {
      const T = st.tool;
      const nums = asmEdNums(txt);
      if (!nums.length) return;
      const X = own(T);
      const cd =
        st.cur && T && (T.base || (T.pts && T.pts.length))
          ? edSub(st.cur.p, T.base || T.pts[T.pts.length - 1])
          : [1, 0, 0];
      const dir = (() => {
        const k = [0, 1, 2].reduce((m, i) => (Math.abs(cd[i]) > Math.abs(cd[m]) ? i : m), 0);
        if (st.lock) return ED_AX[st.lock].map(v => v * (cd[{ x: 0, y: 1, z: 2 }[st.lock]] < 0 ? -1 : 1));
        const u = [0, 0, 0];
        u[k] = cd[k] < 0 ? -1 : 1;
        return u;
      })();
      if (X && X.typed) return X.typed(nums, dir, T);
      if (T && (T.k === 'move' || T.k === 'copy') && T.ph === 'to') {
        const d = nums.length >= 3 ? nums.slice(0, 3) : edMul(dir, nums[0]);
        return ED.applyMove(d);
      }
      if (T && T.k === 'pipe' && T.pts.length) {
        const a = T.pts[T.pts.length - 1];
        const p = nums.length >= 3 ? edAdd(a, nums.slice(0, 3)) : edAdd(a, edMul(dir, nums[0]));
        T.pts.push(p.map(edRnd1));
        V.draw();
      }
    },
    /** True when a number can be typed now (a command waits for a length). */
    wantsNumber() {
      const T = st.tool;
      const X = own(T);
      if (X && X.wants) return !!X.wants(T);
      return !!T && (((T.k === 'move' || T.k === 'copy') && T.ph === 'to') || (T.k === 'pipe' && T.pts.length > 0));
    },
    /** Esc: steps the active command back by one phase, else ends it, else clears the selection; true when something was closed. */
    esc() {
      const T = st.tool;
      if (T) {
        const X = own(T);
        if (X && X.esc && X.esc(T)) return true;
        if ((T.k === 'move' || T.k === 'copy') && T.ph === 'to') {
          T.ph = 'base';
          T.base = null;
          ED.tool(T);
        } else if (T.k === 'pipe' && T.pts.length) {
          T.pts = [];
          T.a = T.b = null;
          V.draw();
        } else if (T.k === 'conn' && T.a) {
          T.a = null;
          V.hint(V.hints.conn);
          V.draw();
        } else ED.tool(null);
        return true;
      }
      if (st.sel.length) {
        ED.select([]);
        return true;
      }
      return false;
    },
    /**
     * The cursor moved over the view (no camera gesture): the ghost of the insert, the ghost of the move, the point of the pipe; the part or the port under
     * the cursor goes to st.hov. Returns the hover { part, port? } or null (the view sets the cursor and redraws).
     */
    hover(ev) {
      const T = st.tool;
      const X = own(T);
      if (X && X.move) X.move(ev, T);
      else if (T && T.k === 'ins') ED.ghostIns(ev);
      else if (T && (T.k === 'move' || T.k === 'copy') && T.ph !== 'sel') {
        const sn = ED.snap(ev, T.ph === 'to' ? T.base : null);
        if (sn) {
          if (T.ph === 'to') {
            const o = ED.ortho(T.base, sn.p);
            sn.p = sn.kind === 'plane' || st.ortho ? o.p : sn.p;
            const d = edSub(sn.p, T.base);
            const key = d.map(Math.round).join(',') + st.sel.join();
            if (st.sel.length <= 6 && (!st.ghost || st.ghost.key !== key)) {
              V.freeGhost(st.ghost);
              st.ghost = { key, meshes: V.ghost(ED.movedParts(V.cfg(), d)) };
            }
          }
          st.cur = sn;
        }
      } else if (T && (T.k === 'pipe' || T.k === 'conn' || T.k === 'disc')) {
        const sn = T.k === 'pipe' ? ED.snap(ev, T.pts[T.pts.length - 1] || null) : null;
        if (sn && T.pts.length && sn.kind === 'plane') sn.p = ED.ortho(T.pts[T.pts.length - 1], sn.p).p;
        st.cur = sn;
      } else st.cur = null;
      const q = ED.portAt(ev);
      const h = q
        ? { part: q.part, port: q.port }
        : (() => {
            const id = V.pick(ev);
            return id ? { part: id } : null;
          })();
      st.hov = h;
      return h;
    },
    /**
     * Keys of the view: a digit opens the numeric field when a command waits for a number; X / Y / Z lock the axis; R, Tab, Delete, Enter, Backspace;
     * Ctrl + Z / Y / A.
     */
    key(ev) {
      if (/INPUT|SELECT|TEXTAREA/.test((ev.target || {}).tagName || '')) return;
      const T = st.tool;
      const k = ev.key;
      if (ev.ctrlKey || ev.metaKey) {
        if (/^[zяZЯ]$/.test(k)) {
          ev.preventDefault();
          V.cmd(ev.shiftKey ? 'redo' : 'undo');
        } else if (/^[yнYН]$/.test(k)) {
          ev.preventDefault();
          V.cmd('redo');
        } else if (/^[aфAФ]$/.test(k)) {
          ev.preventDefault();
          V.cmd('all');
        }
        return;
      }
      if (/^[0-9.,\-]$/.test(k) && ED.wantsNumber()) {
        ev.preventDefault();
        V.dynOpen(k);
        return;
      }
      const X = own(T);
      if (X && X.key && X.key(ev, T)) return;
      if (T && T.k === 'ins') {
        if (k === 'Tab') {
          ev.preventDefault();
          V.cmd('tab');
        } else if (/^[rRкК]$/.test(k)) V.cmd('rot90');
        return;
      }
      if (T && (T.k === 'move' || T.k === 'copy' || T.k === 'pipe') && /^[xXчЧyYнНzZяЯ]$/.test(k)) {
        const m = { x: 'x', ч: 'x', y: 'y', н: 'y', z: 'z', я: 'z' }[k.toLowerCase()];
        st.lock = st.lock === m ? null : m;
        V.hint(`${V.hints[T.k === 'pipe' ? 'pipe' : 'moveT']} Ось: ${st.lock ? st.lock.toUpperCase() : 'по курсору'}.`);
        return;
      }
      if (T && T.k === 'pipe') {
        if (k === 'Enter') {
          ev.preventDefault();
          ED.pipeFinish();
        } else if (k === 'Backspace') {
          ev.preventDefault();
          T.pts.pop();
          V.draw();
        }
        return;
      }
      if (k === 'Delete' || k === 'Backspace') {
        // while a command is active the keys belong to it (Backspace edits a typed number), they do not delete the parts
        if (st.sel.length && !T) {
          ev.preventDefault();
          V.cmd('del');
        }
      } else if (/^[rRкК]$/.test(k) && st.sel.length) {
        ev.preventDefault();
        V.rotKey(ev);
      } else if (!T && st.sel.length && V.selKey && V.selKey(ev)) ev.preventDefault();
    }
  };
  return ED;
}
