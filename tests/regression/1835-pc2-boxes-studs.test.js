// TASK-pc2: подрозетники и каркас ГКЛ (electrical/box-frame.js, building/walls/frame-bodies.js, frame-slide.js). Рядовая стойка отходит от ниши сама
// (10 / 3 мм, добавочная стойка), стойка под стыком, крайняя, у проёма, примыкания — ошибка с кнопками «Сдвинуть блок розеток», «Сдвинуть раскладку»; блок
// не уходит в проём, угол, другой блок, мебель; блок шире пролёта; труба и розетка вместе; розетку убрали — стойка вернулась; undo.
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + ': ' + JSON.stringify(a) + ' ≠ ' + JSON.stringify(b));
    window.__legacySample = false;
    await new Promise(r => setTimeout(r, 300));
    const bump = () => documentState.docVer++;
    const T = (id, t) => {
      S.wtypes = S.wtypes.filter(x => x.id !== id);
      S.wtypes.push({ id, kind: 'knauf', step: 600, sa: 'ГКЛ', sb: 'ГКЛ', ins: false, auto: true, ...t });
    };
    T('t625', { sys: 'С625', prof: 75, gap: 0 }); // the joints at 1200, 2400…: every other stud is an ordinary one
    T('t111', { sys: 'С111', prof: 75 });
    T('t111s', { sys: 'С111', prof: 75, step: 400 });
    T('t115', { sys: 'С115', prof: 50, gap: 5 });
    T('t116', { sys: 'С116', prof: 50, gap: 150 });
    let w;
    const wall = (wt, L = 4800) => {
      S.ents.length = 0;
      bump();
      w = addEnt({ type: 'wall', a: P(0, 0), b: P(L, 0), th: 100, h: 2700, z: 0, wt, layer: 'Стены' });
      syncWalls();
      bump();
      return w;
    };
    /** A block of n posts at x on the side ±1 of the wall. */
    const dev = (n, x, o = {}) => {
      const { side = 1, orient = 'h', z = 300, kind = 'sock1' } = o,
        wi = wallInfo(w);
      const e = addEnt({
        type: 'dev',
        kind,
        p: P(x, (wi.n.y * side * w.th) / 2),
        rot: 0,
        z,
        host: w.id,
        group: 1,
        blk: { posts: n, orient, series: SERIES[0], mods: Array(n).fill('s'), box: 'auto', col: 'белый' }
      });
      uiHooks.onChanged();
      bump();
      return e;
    };
    const G = () => gklWall(byId(w.id));
    const xs = () => G().studs.map(s => s.x);
    const iss = e => {
      bump();
      return validate().filter(i => i.id === e.id && /стойк/.test(i.msg));
    };
    const caps = i => ((i || {}).acts || []).map(a => a.l);
    const clear = (x0, x1, z0, z1, gap) => {
      for (const s of G().studs) {
        const [a, b] = s.dir > 0 ? [s.x, s.x + 50] : [s.x - 50, s.x];
        if (s.z0 < z1 && s.z1 > z0) ok(x0 - b >= gap - 0.01 || a - x1 >= gap - 0.01, `the niche ${x0}…${x1} at the stud ${a}…${b}`);
      }
    };
    const R = backboxRec('gkl').meta,
      r = R.niche / 2;

    // ---------- 1. every block of 1–5 posts, across and upright, either side: the ordinary stud 600 goes off the niche by the least way with 10 mm
    for (const side of [1, -1])
      for (const orient of ['h', 'v'])
        for (const n of [1, 2, 3, 4, 5]) {
          wall('t625');
          const base = xs(),
            json = JSON.stringify(w);
          const e = dev(n, 625, { side, orient, z: orient === 'v' ? 900 : 300 });
          const hw = r + (orient === 'v' ? 0 : ((n - 1) * R.pitch) / 2);
          ok(G().fit.moved === 1 && base.includes(600) && !xs().includes(600), `${n} ${orient} ${side}: moved ` + xs());
          clear(625 - hw, 625 + hw, 200, 400, 10);
          const q = [...new Set(xs())];
          ok(q.every((x, i) => !i || x - q[i - 1] <= 600.5), 'the pitch: ' + q);
          eq(iss(e), [], 'no remark');
          eq(JSON.stringify(byId(w.id)), json, 'the data of the wall are not written');
          // the socket is gone: the stud is back; undo: off the niche again
          const fitted = xs();
          pushUndo();
          S.ents = S.ents.filter(q => q !== e);
          changed();
          eq(xs(), base, 'without the socket the studs are as designed');
          undo();
          eq(xs(), fitted, 'undo');
        }
    // the row of the properties and the name of the part name the box
    const row = XT.wall.fields(byId(w.id)).find(f => /^Стойки подвинуты/.test(f.l));
    ok(row && row.l === 'Стойки подвинуты' && /^1, добавлено 1 \(подрозетник\)$/.test(row.ro), 'the row: ' + JSON.stringify(row));
    // the niche is 42 mm deep: in С115 it does not come to the second frame (the studs of both frames go together), at the back of С116 — nothing
    // a surface block has no niche
    wall('t625');
    const sf = dev(2, 625);
    sf.blk.box = 'none';
    bump();
    ok(!G().fit.moved, 'a surface mounted block');

    // ---------- 2. the borders 10 / 3 mm
    wall('t625');
    dev(1, 650 + 10 + r);
    ok(!G().fit.moved, '10 mm: nothing moves');
    wall('t111');
    let e = dev(1, 1250 + 3 + r);
    eq(iss(e), [], 'joint, 3 mm: no error');
    wall('t111');
    e = dev(1, 1250 + 2 + r);
    ok(/ближе 3 мм к стойке каркаса/.test(iss(e)[0].msg), 'joint, 2 mm');

    // ---------- 3. a stud under a joint: both buttons; the block goes, one undo; the layout goes, the block stays
    wall('t111');
    e = dev(2, 1225);
    let I = iss(e)[0];
    const hw2 = r + R.pitch / 2,
      need = Math.ceil(25 + hw2 + 10);
    ok(I.lvl === 'bad' && /^Блок розеток \(2 поста\) попадает на стойку каркаса \(стена №\d+\): стойка под стыком листов, её не сдвинуть/.test(I.msg), I.msg);
    eq(caps(I).slice(0, 2).sort(), [`Сдвинуть блок розеток на ${need} мм влево`, `Сдвинуть блок розеток на ${need} мм вправо`].sort(), 'the buttons of the block');
    ok(/^Сдвинуть раскладку на \d+ мм/.test(caps(I)[2]), 'the button of the layout: ' + caps(I));
    ok(!/размер|мебел/.test(I.msg), 'nothing is bound to it');
    const n0 = documentState.undoS.length;
    I.acts.find(a => /вправо/.test(a.l)).run();
    e = byId(e.id);
    ok(Math.abs(e.p.x - 1225 - need) < 0.1 && e.host === w.id && documentState.undoS.length === n0 + 1, 'moved: ' + e.p.x);
    eq(iss(e), [], 'solved');
    clear(e.p.x - hw2, e.p.x + hw2, 200, 400, 9.9);
    undo();
    e = byId(e.id);
    ok(Math.abs(e.p.x - 1225) < 0.1 && iss(e).length === 1, 'undo');
    iss(e)[0].acts.find(a => /раскладку/.test(a.l)).run();
    ok(byId(w.id).gko && Math.abs(byId(e.id).p.x - 1225) < 0.1 && !iss(byId(e.id)).length, 'the layout moved, the block stays');
    undo();
    ok(!byId(w.id).gko, 'undo of the layout');

    // ---------- 4. the button never takes the block into an opening, over a corner, on another block (also back to back), behind furniture
    wall('t111');
    addEnt({ type: 'door', host: w.id, t: 1450, w: 300, h: 2100, kind: 'int', layer: 'Двери' });
    bump();
    e = dev(1, 1225);
    ok(!caps(iss(e)[0]).some(c => /вправо/.test(c)) && caps(iss(e)[0]).some(c => /розетку на \d+ мм влево/.test(c)), 'the door: ' + caps(iss(e)[0]));
    wall('t111');
    addEnt({ type: 'wall', a: P(0, 0), b: P(0, 3000), th: 100, h: 2700, z: 0, wt: 't111', layer: 'Стены' });
    syncWalls();
    bump();
    const s0 = G().studs[0].x;
    e = dev(1, s0 + 75, { side: wallInfo(w).n.y > 0 ? 1 : -1 });
    I = iss(e)[0];
    ok(I && /крайняя стойка/.test(I.msg) && !caps(I).some(c => /влево/.test(c)), 'the corner: ' + JSON.stringify([I, s0]));
    wall('t111');
    e = dev(1, 1225);
    dev(1, 1330);
    let c = caps(iss(e)[0]).find(q => /вправо/.test(q));
    const mm = +/на (\d+) мм/.exec(c)[1];
    ok(1225 + mm - 42.5 >= 1330 + 42.5 - 0.6, 'past the other block: ' + c);
    wall('t111');
    e = dev(1, 1225);
    // a column before the wall at the right of the block
    addEnt({ type: 'col', p: P(1400, e.p.y + Math.sign(e.p.y) * 95), w: 200, h: 2700, d: 190, z: 0, rot: 0, mat: 'rc', shape: 'rect', layer: 'Стены' });
    bump();
    ok(!caps(iss(e)[0]).some(q => /на (6|7|8|9)\d мм вправо/.test(q)), 'the column: ' + caps(iss(e)[0]));

    // ---------- 5. bound by a dimension: told in the text
    wall('t111');
    e = dev(1, 1225);
    addEnt({ type: 'dim', kind: 'al', a: P(0, e.p.y), b: P(1225, e.p.y), loc: P(600, e.p.y + 300), layer: 'Размеры' });
    ok(/К блоку поставлен размер/.test(iss(e)[0].msg), 'the dimension: ' + iss(e)[0].msg);

    // ---------- 6. wider than the bay: 5 posts at the pitch of 400
    wall('t111s');
    e = dev(5, 1625);
    I = iss(e);
    ok(I.length && I.every(i => new RegExp(`^Блок розеток \\(5 постов\\) шириной ${4 * R.pitch + 2 * r} мм не помещается между стойками каркаса`).test(i.msg) && /в свету 350 мм/.test(i.msg) && /разделите блок розеток на два/.test(i.msg)), 'wide: ' + JSON.stringify(I));

    // ---------- 7. the panel of a climate unit and a data socket have the same box
    for (const kind of ['cctl', 'tv'].filter(k => DEVK[k])) {
      wall('t625');
      const q = dev(1, 625, { kind, z: 1500 });
      if (kind === 'cctl') delete q.blk;
      bump();
      ok(G().fit.moved === 1, kind + ' moves the stud');
    }

    // ---------- 8. a pipe and a socket at one stud: the stud clears both; the least place between them is not taken
    wall('t625');
    const y = (G().cav[0].y0 + G().cav[0].y1) / 2;
    dev(1, 600); // 568…632
    const pipe = addEnt({ type: 'pipe', sys: 'k', mat: 'ПВХ', d: 50, pts: [{ x: 720, y, z: 0 }, { x: 720, y, z: 2700 }], z: 0, slope: 0, layer: 'Сантехника' });
    bump();
    ok(G().fit.moved === 1, 'one stud');
    clear(600 - r, 600 + r, 200, 400, 10);
    clear(695, 745, 0, 2700, 10);
    eq(iss(pipe), [], 'no remark');
    // the shift of the layout is one for all: the pipe and the block at the joints
    wall('t111');
    e = dev(1, 1225);
    const p2 = addEnt({ type: 'pipe', sys: 'k', mat: 'ПВХ', d: 50, pts: [{ x: 2425, y: 0, z: 0 }, { x: 2425, y: 0, z: 2700 }], z: 0, slope: 0, layer: 'Сантехника' });
    const a = iss(e)[0].acts.find(q => /раскладку/.test(q.l)),
      b = iss(p2)[0].acts.find(q => /раскладку/.test(q.l));
    ok(a && b && a.l === b.l, 'one shift for both: ' + (a && a.l) + ' / ' + (b && b.l));
    a.run();
    eq([iss(byId(e.id)), iss(byId(p2.id))], [[], []], 'both are solved');
    clear(1225 - r, 1225 + r, 200, 400, 3);
    clear(2400, 2450, 0, 2700, 3);
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
