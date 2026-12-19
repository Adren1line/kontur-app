// The common editor of an assembly without drawing (blocks/assembly/asm-ed.js) over a made-up view: the logic that was moved out of the constructor of
// the collector works on any adapter — the snaps in their order (port → centre → end → working plane with the step of the grid, the axis lock), the
// orthogonal move, the phases of «Перенести», the numbers typed by hand (a length along the cursor, dx dy dz, the decimal comma), the order of Esc, the
// keys — and a command of a system added by the table of tools takes the click, the number and Esc before the built-in ones.
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    ok(
      asmEdNums('10,5; 0 -3').join() === '10.5,0,-3' &&
        asmEdNums('abc 7').join() === '7' &&
        asmEdNums('1·5').join() === '1.5',
      'the typed numbers: ' + asmEdNums('10,5; 0 -3')
    );
    ok(JSON.stringify(asmEdLegs([0, 0, 0], [10, 0, 5])) === '[[10,0,0],[10,0,5]]', 'the legs by the axes');
    // a view from the front: the screen is x → right, z → up (1 px per mm), the cursor ray goes along +y
    const c = {
      parts: [
        {
          id: 'A',
          p: [0, 0, 0],
          ports: [
            { id: 'a', p: [0, 0, 0], d: [-1, 0, 0] },
            { id: 'b', p: [100, 0, 0], d: [1, 0, 0] }
          ]
        },
        { id: 'B', p: [400, 0, 200], ports: [{ id: 'a', p: [400, 0, 200], d: [-1, 0, 0] }] }
      ],
      links: []
    };
    const calls = [];
    const st = {
      sel: [],
      tool: null,
      snap: 5,
      plane: 'wall',
      ortho: true,
      rot: 0,
      tab: 0,
      lock: null,
      hov: null,
      cur: null,
      ports: [],
      ghost: null
    };
    const V = {
      cfg: () => c,
      ports: pt => pt.ports,
      part: (cc, id) => cc.parts.find(p => p.id === id),
      ray: ev => ({ o: [ev.clientX, -1000, 500 - ev.clientY], d: [0, 1, 0] }),
      proj: p => ({ x: p[0], y: 500 - p[2], ok: true }),
      rect: () => ({ left: 0, top: 0 }),
      axisT: (ev, P0, d) => (ev.clientX - P0[0]) * d[0] + (500 - ev.clientY - P0[2]) * d[2],
      pick: ev =>
        (c.parts.find(p => Math.hypot(ev.clientX - p.p[0] - 50, 500 - ev.clientY - p.p[2]) < 60) || {}).id || null,
      plane: ref => ({ a: 1, v0: ref ? ref[1] : 0 }),
      op: fn => {
        const r = fn(c);
        calls.push('op');
        return r;
      },
      draw: () => {},
      refresh: () => calls.push('refresh'),
      side: () => {},
      toolbar: () => {},
      hint: t => (V.lastHint = t),
      log: (m, bad) => calls.push('log:' + m),
      hints: {
        none: 'none',
        ins: 'ins',
        move1: 'm1',
        moveB: 'mB',
        moveT: 'mT',
        conn: 'conn',
        connB: 'connB',
        disc: 'disc',
        pipe: 'pipe'
      },
      ghost: parts => parts,
      freeGhost: () => {},
      insertAt: () => null,
      freePart: (kind, prm, p) => ({ id: 'N', k: kind, p, ports: [] }),
      insertFree: (cc, f) => (cc.parts.push(f), f),
      move: (cc, ids, d) => calls.push('move:' + ids.join() + ':' + d.join()),
      copy: (cc, ids, d) => (calls.push('copy:' + d.join()), ['C']),
      connect: (cc, a, b) => (calls.push('connect:' + a.part + a.port + '>' + b.part + b.port), { ok: true, msgs: [] }),
      disconnect: (cc, ref) => calls.push('disc:' + ref.part + ref.port),
      addPipe: (cc, pts) => (calls.push('pipe:' + pts.length), { id: 'P' }),
      xf: (n, map) => (n.p = map.pt(n.p)),
      group: () => [],
      cmd: n => calls.push('cmd:' + n),
      rotKey: ev => calls.push('rot:' + (ev.shiftKey ? -90 : 90)),
      dynOpen: ch => calls.push('dyn:' + ch),
      tools: {}
    };
    const ED = asmEditor(st, V);
    const at = (x, z, o) => ({ clientX: x, clientY: 500 - z, ...(o || {}) });
    st.ports = c.parts.flatMap(p => p.ports.map(q => ({ part: p.id, port: q.id, p: q.p, d: q.d, state: 'free' })));
    // --- the snaps
    let sn = ED.snap(at(104, 3));
    ok(
      sn.kind === 'port' && sn.ref.part === 'A' && sn.ref.port === 'b' && sn.state === 'free',
      'a port within 14 px wins: ' + JSON.stringify(sn)
    );
    sn = ED.snap(at(52, 9));
    ok(
      sn.kind === 'center' && sn.part === 'A' && sn.p[0] === 50,
      'then the centre of a part (the middle of its two ports): ' + JSON.stringify(sn)
    );
    sn = ED.snap(at(233, 77));
    ok(sn.kind === 'plane' && sn.p.join() === '235,0,75', 'else the working plane by the step of the grid: ' + sn.p);
    st.lock = 'z';
    sn = ED.snap(at(233, 77), [10, 0, 10]);
    ok(sn.kind === 'plane' && sn.p.join() === '10,0,75', 'the axis lock: along z from the base: ' + sn.p);
    st.lock = null;
    ok(
      ED.ortho([0, 0, 0], [30, 0, -80]).p.join() === '0,0,-80' && ED.ortho([0, 0, 0], [30, 0, -80]).len === 80,
      'the orthogonal move takes the dominant axis'
    );
    st.ortho = false;
    ok(ED.ortho([0, 0, 0], [30, 0, 40]).len === 50, 'free when the orthogonal mode is off');
    st.ortho = true;
    // --- the selection and «Перенести»: the selection → the base point → the second point
    ED.click(at(50, 0));
    ok(st.sel.join() === 'A', 'a click on a part selects it');
    ED.click(at(450, 200, { shiftKey: true }));
    ok(st.sel.join() === 'A,B', 'Shift adds');
    ED.select(['A']);
    ED.tool({ k: 'move', ph: 'base', base: null });
    ok(V.lastHint === 'mB' && !ED.wantsNumber(), 'the hint of the phase; no number yet');
    ED.click(at(100, 0));
    ok(
      st.tool.ph === 'to' && st.tool.base.join() === '100,0,0' && V.lastHint === 'mT' && ED.wantsNumber(),
      'the base point is taken at the port'
    );
    ED.hover(at(300, 40));
    ok(
      st.ghost && st.ghost.meshes[0].p.join() === '200,0,0',
      'the ghost of the move follows the cursor along the dominant axis: ' + (st.ghost && st.ghost.meshes[0].p)
    );
    ED.typed('250,5');
    ok(
      calls.includes('move:A:250.5,0,0') && st.tool === null,
      'a typed length goes along the direction of the cursor; the command ends'
    );
    ED.tool({ k: 'copy', ph: 'base', base: null });
    ED.click(at(0, 0));
    ED.typed('10; 20; 30');
    ok(
      calls.includes('copy:10,20,30') && st.tool && st.tool.ph === 'to' && st.sel.join() === 'C',
      'three numbers are dx dy dz; «Копировать» goes on with the copy selected'
    );
    // --- Esc: the phase, the command, the selection
    ok(
      ED.esc() && st.tool.ph === 'base' && ED.esc() && st.tool === null && ED.esc() && !st.sel.length && !ED.esc(),
      'Esc steps back: the second point, the command, the selection, nothing'
    );
    // --- «Соединить»
    ED.tool({ k: 'conn', a: null });
    ED.click(at(100, 0));
    ok(st.tool.a.part === 'A' && V.lastHint === 'connB', 'the first port is taken');
    ED.click(at(400, 200));
    ok(calls.includes('connect:Ab>Ba') && st.sel.join() === 'A', 'the second port: the parts are joined');
    ED.tool(null);
    // --- the keys
    const key = (k, o) => ED.key({ key: k, target: {}, preventDefault() {}, ...(o || {}) });
    st.sel = ['A'];
    key('Delete');
    key('r');
    key('R', { shiftKey: true });
    key('z', { ctrlKey: true });
    key('y', { ctrlKey: true });
    ok(
      ['cmd:del', 'rot:90', 'rot:-90', 'cmd:undo', 'cmd:redo'].every(x => calls.includes(x)),
      'Delete, R, Shift+R, Ctrl+Z, Ctrl+Y: ' + calls.slice(-6)
    );
    ED.tool({ k: 'move', ph: 'to', base: [0, 0, 0] });
    key('x');
    ok(st.lock === 'x' && /Ось: X/.test(V.lastHint), 'X locks the axis');
    key('ч');
    ok(st.lock === null, 'the same key (the Russian layout) frees it');
    key('7');
    ok(calls.includes('dyn:7'), 'a digit opens the field of the number while the command waits for one');
    const n = calls.length;
    key('Delete');
    ok(calls.length === n, 'Delete does not delete the parts while a command is active');
    ED.tool(null);
    // --- a command of a system: the table of tools goes first
    const own = [];
    V.tools.line = {
      click: (ev, T) => own.push('click'),
      move: () => own.push('move'),
      wants: () => true,
      typed: (nums, dir) => own.push('typed:' + nums.join() + ':' + dir.join()),
      key: ev => ev.key === 'Tab' && own.push('tab') > 0,
      esc: T => (T.A ? ((T.A = null), true) : false)
    };
    ED.tool({ k: 'line', A: [0, 0, 0] });
    ED.click(at(10, 10));
    ED.hover(at(10, 10));
    ED.typed('1500');
    key('Tab');
    ok(
      own.join() === 'click,move,typed:1500:1,0,0,tab' && ED.wantsNumber(),
      'the click, the move, the number and the key go to the command of the system: ' + own
    );
    ok(
      ED.esc() && st.tool && st.tool.A === null && ED.esc() && st.tool === null,
      'Esc: first the command steps back itself, then it ends'
    );
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack || err);
  }
}, 0);
