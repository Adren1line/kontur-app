// TASK-pc1: облицовки с зазором (С625, нарост) — «Сдвинуть облицовку», основа остаётся; сборки MEP и стояки; сдвиг трубы с прямыми поворотами и врезками;
// предупреждение после рисования; каркас пересчитывается только при изменении модели, тела труб собираются один раз на версию.
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + ': ' + JSON.stringify(a) + ' ≠ ' + JSON.stringify(b));
    window.__legacySample = false;
    await new Promise(r => setTimeout(r, 300));
    const bump = () => documentState.docVer++;
    const T = t => {
      S.wtypes = S.wtypes.filter(x => x.id !== t.id);
      S.wtypes.push({ step: 600, sa: 'ГКЛ', sb: 'ГКЛ', ins: false, auto: true, ...t });
    };
    T({ id: 'l625', kind: 'knauf', sys: 'С625', prof: 50, gap: 160 });
    T({ id: 'l625n', kind: 'knauf', sys: 'С625', prof: 75, gap: 0 });
    T({ id: 'l623', kind: 'knauf', sys: 'С623', prof: 27, gap: 0 });
    T({ id: 'p111', kind: 'knauf', sys: 'С111', prof: 75 });
    T({ id: 'bu', kind: 'custom', layers: [{ k: 'board', b: 'gkl125' }, { k: 'frame', p: 'ps50', step: 600, ins: 'none', fix: 'free', brk: 'none' }, { k: 'air', th: 100, n: 'Зазор до основы' }, { k: 'mat', m: 'Газобетон D500', th: 200 }] });
    const wall = (wt, a = [0, 0], b = [4800, 0]) => {
      const w = addEnt({ type: 'wall', a: P(...a), b: P(...b), th: 100, h: 2700, z: 0, wt, layer: 'Стены' });
      syncWalls();
      bump();
      return w;
    };
    const clear = () => {
      S.ents.length = 0;
      bump();
    };
    const pipe = (sys, d, pts, o = {}) => {
      const e = addEnt({ type: 'pipe', sys, mat: sys === 'k' ? 'ПВХ' : 'PPR PN20 армированный', d, pts, z: pts[0].z ?? 300, slope: 0, layer: 'Сантехника', ...o });
      bump();
      return e;
    };
    const iss = e => {
      bump();
      return validate().filter(i => i.id === e.id && /каркас|стойк|полости|профил/.test(i.msg));
    };
    const band = w => gklWall(w).cav.map(c => [c.y0, c.y1])[0];

    // ---------- 1. С625 with a gap: the riser in the gap 15 mm into the frame — the lining is moved off it by 15 + 10
    clear();
    let w = wall('l625');
    let [f0] = band(w);
    let e = pipe('k', 110, [{ x: 900, y: f0 - 40, z: 0 }, { x: 900, y: f0 - 40, z: 2700 }]);
    let I = iss(e);
    ok(I.length === 1 && /заходит в каркас облицовки на 15 мм/.test(I[0].msg), 'the lining: ' + JSON.stringify(I));
    eq(I[0].acts.map(a => a.l), ['Сдвинуть облицовку на 25 мм'], 'the button');
    I[0].acts[0].run();
    w = byId(w.id);
    eq([w.a.y, w.b.y], [25, 25], 'the lining goes away from the pipe');
    eq(iss(byId(e.id)), [], 'solved');
    undo();

    // ---------- 2. a build-up of a composite wall: its gap grows, the masonry stays in place
    clear();
    w = wall('bu');
    const mas = q => {
      let y = q.th / 2;
      for (const l of computeType(typeOf(q)).layers) {
        if (/Газобетон/.test(l.m)) return [q.a.y + y - l.th, q.a.y + y].map(v => Math.round(v * 10) / 10);
        y -= l.th;
      }
    };
    const m0 = mas(w);
    [f0] = band(w);
    e = pipe('k', 50, [P(200, w.a.y + f0 - 5), P(4000, w.a.y + f0 - 5)], { z: 400 });
    I = iss(e);
    ok(I.length === 1 && /заходит в каркас облицовки на 20 мм/.test(I[0].msg), 'the build-up: ' + JSON.stringify(I));
    eq(I[0].acts.map(a => a.l), ['Сдвинуть облицовку на 30 мм'], 'the button of the build-up');
    const th0 = w.th;
    I[0].acts[0].run();
    w = byId(w.id);
    ok(w.th === th0 + 30, 'the gap is 30 mm larger: ' + w.th);
    eq(mas(w), m0, 'the masonry stays');
    eq(iss(byId(e.id)), [], 'solved');
    undo();
    ok(byId(w.id).th === th0, 'one undo');
    // a pipe across the build-up on a stud that stays: the frame closes round the pass with trimmers itself — no remark
    clear();
    w = wall('bu');
    e = pipe('k', 50, [P(1220, w.a.y + 400), P(1220, w.a.y - 400)], { z: 400 });
    ok(gklWall(w).tracks.some(t => t.kind === 'trim') && !iss(e).length, 'trimmers at the pass');
    // on an ordinary stud: it moves, nothing is cut
    clear();
    w = wall('bu');
    e = pipe('k', 50, [P(620, w.a.y + 400), P(620, w.a.y - 400)], { z: 400 });
    ok(gklWall(w).fit.moved === 1 && !gklWall(w).tracks.some(t => t.kind === 'trim') && !iss(e).length, 'the ordinary stud moves');

    // ---------- 3. С623: a hole Ø30 for a pipe Ø16 does not fit into 27 mm
    clear();
    w = wall('l623');
    let c = band(w);
    e = pipe('hvs', 16, [P(100, (c[0] + c[1]) / 2), P(2500, (c[0] + c[1]) / 2)], { z: 400 });
    ok(iss(e).some(i => /отверстие Ø30 не умещается в стенку профиля 27 мм/.test(i.msg)), 'С623: ' + JSON.stringify(iss(e)));

    // ---------- 4. the water riser and the sewer riser (fixtures), an assembly: the same rule
    clear();
    w = wall('l625n');
    c = band(w);
    const mid_ = (c[0] + c[1]) / 2;
    e = addEnt({ type: 'fix', kind: 'riserW', p: P(620, 0), rot: 0, z: 0, cfg: { ...FIXK.riserW.cfg(), y: mid_, gap: 0, nodes: [riserNodeDef('hvs', 0)] }, layer: 'Сантехника' });
    bump();
    ok(gklWall(w).fit.moved === 1, 'the water riser moves the stud');
    e.p.x = 1220;
    ok(/^Стояк В1 Ø32 попадает на стойку/.test((iss(e)[0] || {}).msg), 'the water riser at a joint: ' + JSON.stringify(iss(e)));
    const rec = pkSockRec(50);
    const mk = (x, sys) => {
      const kk = PKA_KIT;
      const run = kk.make('run', { sys: 'k', p: [0, 0, 0], prm: { d: 50, len: 2000, sock: rec.id } });
      return addEnt({ type: 'asm', sys, name: 'проба', p: P(x, mid_), z: 200, rot: 0, parts: [run], links: [], ext: [], v: 1, layer: 'Канализация' });
    };
    clear();
    w = wall('l625n');
    e = mk(620, PKA_SYS);
    bump();
    ok(XT.asm.frameBodies(e).every(b => b.sewer && !b.thru), 'the assembly of the sewer');
    ok(wallBodies(w).length && gklWall(w).fit.moved === 1, 'the assembly moves the stud: ' + JSON.stringify(wallBodies(w).map(b => [b.A, b.B])));
    e.p.x = 1220;
    ok(/стойк/.test((iss(e)[0] || {}).msg || ''), 'the assembly at a joint: ' + JSON.stringify(iss(e)));

    // ---------- 5. the pipe shifted by the button: the turns stay right; a pipe held by a branch has no button
    clear();
    w = wall('p111');
    e = pipe('k', 50, [P(100, -800), P(1220, -800), P(1220, 0), P(1220, 900), P(3000, 900)], { z: 400 });
    I = iss(e);
    ok(I.length === 1 && I[0].acts.filter(a => /трубу/.test(a.l)).length === 2, 'across at a joint: ' + JSON.stringify(I));
    I[0].acts[0].run();
    e = byId(e.id);
    eq(e.pts.map(p => [p.x, p.y]), [[100, -800], [1165, -800], [1165, 0], [1165, 900], [3000, 900]], 'the run and its turns');
    eq(iss(e), [], 'solved');
    undo();
    pipe('k', 50, [P(1220, 500), P(2000, 500)], { z: 400 });
    e = byId(e.id);
    I = iss(e);
    ok(!(I[0].acts || []).some(a => /трубу/.test(a.l)) && /Трубу держит прибор или врезка/.test(I[0].msg), 'held by a branch: ' + JSON.stringify(I));

    // ---------- 6. a new pipe on a wrong place: the message after it is drawn, as with the other elements; it does not stop the drawing
    clear();
    w = wall('p111');
    pipe('k', 50, [{ x: 1220, y: 0, z: 0 }, { x: 1220, y: 0, z: 2700 }]);
    await new Promise(r => setTimeout(r, 600));
    ok(issuesFresh() && issuesNow().some(i => /стойка под стыком/.test(i.msg)), 'checked after the drawing');

    // ---------- 7. the frame is kept for the document version, a curved and a wedge wall are not judged
    const G = gklWall(w);
    ok(gklWall(w) === G && wallBodies(w) === wallBodies(w), 'kept');
    bump();
    ok(gklWall(w) !== G, 'a new version');
    clear();
    w = wall('p111');
    w.arc = 300;
    pipe('k', 50, [{ x: 1220, y: 200, z: 0 }, { x: 1220, y: 200, z: 2700 }]);
    eq(wallBodies(w), [], 'a curved wall');
    ok(gklWall(w) && !gklWall(w).fit, 'its frame is as it was');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
