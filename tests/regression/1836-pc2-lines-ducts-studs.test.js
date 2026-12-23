// TASK-pc2: фреон, дренаж, воздуховоды, встраиваемый щит и распаячная коробка у каркаса ГКЛ (hvac/hvac-frame.js, electrical/box-frame.js). Вдоль стены сквозь
// стойки — только дренаж до Ø20 с уклоном; поперёк — между стойками, рядовая отходит; шире пролёта — проём с перемычками; вертикально — по правилу труб.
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
    T('t625', { sys: 'С625', prof: 75, gap: 0 });
    T('t111', { sys: 'С111', prof: 75 });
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
    const put = e => {
      const r = addEnt({ layer: 'Стены', ...e });
      bump();
      return r;
    };
    const freon = (pts, o = {}) => put({ type: 'acl', kind: 'freon', cap: 3.5, ins: 9, z: 1500, pts, ...o });
    const drain = (pts, o = {}) => put({ type: 'acl', kind: 'drain', mat: 'hose16', slope: 0.02, dest: 'trap', z: 1500, pts, ...o });
    const duct = (d, pts, o = {}) => put({ type: 'duct', sys: 'П1', shape: 'round', d, z: 2400, pts, ...o });
    const G = () => gklWall(byId(w.id));
    const iss = e => {
      bump();
      return validate().filter(i => i.id === e.id && /стойк|полост|профил/.test(i.msg));
    };
    const caps = i => ((i || {}).acts || []).map(a => a.l);
    const midY = () => (G().cav[0].y0 + G().cav[0].y1) / 2;

    // ---------- 1. along the wall through the studs: the freon pair and a duct — an error; the drain Ø16 — holes that go down with the slope
    wall('t111');
    let e = freon([P(100, 0), P(2500, 0)]);
    let I = iss(e);
    ok(I.length === 1 && /^Фреоновая трасса идёт вдоль стены сквозь стойки каркаса \(4 стойки, стена №\d+\): фреоновую пару в изоляции сквозь стойки не ведут/.test(I[0].msg), 'freon: ' + JSON.stringify(I.map(i => i.msg)));
    ok(!G().pholes.length, 'no holes');
    wall('t111');
    e = drain([P(100, 0), P(2500, 0)]);
    const ph = G().pholes;
    eq(ph.map(h => [h.x, Math.round(h.z)]), [[600, 1490], [1200, 1478], [1800, 1466], [2400, 1454]], 'the holes go down 2 %');
    ok(ph.every(h => h.r === 11 && h.d === 16), 'Ø16 + 3 mm on a side');
    eq(iss(e), [], 'no remark');
    // no slope, a rise: an error; a pump — allowed
    wall('t111');
    e = drain([P(100, 0), P(2500, 0)], { slope: 0 });
    ok(/идут без уклона, а нужно не меньше 1 % — вода встанет/.test(iss(e)[0].msg), 'level: ' + JSON.stringify(iss(e)));
    ok(!G().pholes.length, 'no holes for it');
    e.slope = 0.005;
    ok(/с уклоном 0,5 %, а нужно/.test(iss(e)[0].msg), '0,5 %');
    e.slope = -0.02;
    ok(/с подъёмом/.test(iss(e)[0].msg), 'a rise');
    e.dest = 'pump';
    eq(iss(e), [], 'a pump lifts the water');
    e.dest = 'trap';
    e.slope = 0.01;
    eq(iss(e), [], '1 % is enough');
    wall('t111');
    e = drain([P(100, 0), P(2500, 0)], { mat: 'pp32' });
    ok(/только дренаж до Ø20/.test(iss(e)[0].msg), 'Ø32');
    wall('t111');
    e = duct(50, [P(100, 0), P(2500, 0)]);
    ok(/воздуховод сквозь стойки не ведут/.test(iss(e)[0].msg), 'a duct along');
    wall('t116');
    e = freon([P(100, 0), P(2500, 0)]);
    eq(iss(e), [], 'С116: between the frames');

    // ---------- 2. across: between the studs — free; an ordinary stud gives way to both tubes; a stud under a joint — an error
    wall('t111');
    e = freon([P(900, -500), P(900, 500)]);
    eq([iss(e), G().fit.moved], [[], 0], 'between the studs');
    wall('t625');
    e = freon([P(625, -500), P(625, 500)]);
    ok(G().fit.moved === 1 && !iss(e).length, 'the ordinary stud moves');
    const { g, pp, ins } = aclPair(e);
    for (const s of G().studs) {
      const [a, b] = s.dir > 0 ? [s.x, s.x + 50] : [s.x - 50, s.x];
      // the liquid tube on one side, the gas one on the other
      const lo = 625 - g - pp[3] / 2 - ins,
        hi = 625 + g + pp[3] / 2 + ins;
      ok(a >= hi + 6 || b <= lo - 6, `the pair ${lo}…${hi} at the stud ${a}…${b}`);
    }
    ok(gklFrame3D(w) && XT.wall.fields(w).some(f => f.l === 'Стойки подвинуты' && /\(трасса\)/.test(f.ro)), 'the row of the properties');
    wall('t111');
    e = drain([P(1220, -500), P(1220, 500)]);
    I = iss(e);
    ok(/под стыком листов/.test(I[0].msg) && /сдвиньте дренаж на \d+ мм/.test(I[0].msg) && caps(I[0]).some(c => /^Сдвинуть раскладку/.test(c)), 'the drain at a joint: ' + JSON.stringify(I));
    wall('t625');
    e = duct(160, [P(640, -500), P(640, 500)]);
    ok(G().fit.moved === 1 && !G().fit.wide.length && !iss(e).length, 'a duct Ø160 at an ordinary stud');
    wall('t625');
    e = put({ type: 'duct', sys: 'П1', shape: 'rect', w: 300, hh: 150, z: 2300, pts: [P(690, -500), P(690, 500)] });
    ok(G().fit.moved === 1 && !iss(e).length, 'a rectangular duct');
    for (const s of G().studs) ok(s.x >= 850 || s.x + 50 * s.dir <= 530 || s.x <= 530, 'its width counts ' + s.x);

    // ---------- 3. wider than the bay: the ordinary studs are cut, trimmers close the frame, the pipe stays a clear way; no error
    wall('t111');
    const base = G().studs.length,
      pn0 = G().pnLen;
    e = put({ type: 'duct', sys: 'П1', shape: 'rect', w: 700, hh: 200, z: 2000, pts: [P(1500, -500), P(1500, 500)] });
    ok(G().fit.wide.length === 1 && !iss(e).length, 'a framed opening: ' + JSON.stringify(iss(e)));
    const O = G().fit.wide[0];
    eq([O.x0, O.x1, O.z0, O.z1], [1140, 1860, 1890, 2110], 'the opening: the duct and 10 mm');
    const inn = G().studs.filter(s => s.x < O.x1 && s.x + 50 > O.x0);
    ok(inn.length === 4 && inn.every(s => s.kind === 'short' && (s.z1 <= O.z0 || s.z0 >= O.z1)), 'the studs 1200 and 1800 are cut: ' + JSON.stringify(inn));
    const tr = G().tracks.filter(t => t.kind === 'trim');
    eq(tr.map(t => [t.x0, t.x1, t.z]).sort((a, b) => a[2] - b[2]), [[600, 2400, 1890], [600, 2400, 2110]], 'the trimmers from whole stud to whole stud');
    ok(G().pnLen > pn0 && G().studs.length === base + 2 && gklFrame3D(w), 'the bars count them');
    // a stud at a door is not cut: an error
    wall('t111');
    put({ type: 'door', host: w.id, t: 1500, w: 800, h: 2100, kind: 'int' });
    e = put({ type: 'duct', sys: 'П1', shape: 'rect', w: 700, hh: 200, z: 1500, pts: [P(2300, -500), P(2300, 500)] });
    ok(iss(e).some(i => /у дверного проёма/.test(i.msg)), 'the door stud stays: ' + JSON.stringify(iss(e)));

    // ---------- 4. upright inside the wall: the pair along the wall fits into 75; a duct thicker than the cavity — the wider profile
    wall('t111');
    e = freon([{ x: 900, y: 0, z: 2600 }, { x: 900, y: 0, z: 300 }]);
    eq(iss(e), [], 'the pair stands along the wall');
    const q = aclPair(e).side(10, 0);
    ok(Math.abs(q[0][1]) < 0.01 && Math.abs(Math.abs(q[0][0] - 900) - 10) < 0.01, 'one tube beside the other along the wall: ' + q[0]);
    wall('t625');
    const y = midY();
    e = freon([{ x: 625, y, z: 2600 }, { x: 625, y, z: 300 }]);
    ok(G().fit.moved === 1 && !iss(e).length, 'the ordinary stud moves from it');
    wall('t111');
    e = duct(80, [{ x: 900, y: 0, z: 2600 }, { x: 900, y: 0, z: 300 }]);
    I = iss(e);
    ok(I.length === 1 && /^Воздуховод Ø80 выходит из полости каркаса в листы/.test(I[0].msg), 'Ø80 in 75: ' + JSON.stringify(I));
    ok(caps(I[0]).includes('Профиль шире: ПС 100'), 'the wider profile: ' + caps(I[0]));
    I[0].acts.find(a => /ПС 100/.test(a.l)).run();
    eq(iss(byId(e.id)), [], 'solved');
    undo();
    wall('t111');
    e = freon([{ x: 900, y: 25, z: 2600 }, { x: 900, y: 25, z: 300 }]);
    ok(caps(iss(e)[0]).some(c => /^Сдвинуть стену на \d+ мм$/.test(c)), 'off the axis: move the wall ' + JSON.stringify(iss(e)));

    // ---------- 5. a flush panel and a flush junction box
    const P0 = JSON.stringify(S.x.panel);
    wall('t625');
    S.x.panel.mount = 'flush';
    const f = wallInfo(w).n;
    e = put({ type: 'dev', kind: 'panel', p: P(800, (f.y * w.th) / 2), rot: f.y > 0 ? Math.PI : 0, z: 1700, host: w.id });
    const N = panelDims().niche;
    ok(G().fit.moved + G().fit.wide.length > 0 || iss(e).length, 'the niche of the panel counts: ' + JSON.stringify([N, G().studs.map(s => s.x)]));
    S.x.panel.mount = 'surface';
    bump();
    ok(!G().fit.moved && !G().fit.wide.length && !iss(e).length, 'a surface panel');
    S.x.panel = JSON.parse(P0);
    wall('t625');
    e = put({ type: 'dev', kind: 'jbox', p: P(625, (f.y * w.th) / 2), rot: f.y > 0 ? Math.PI : 0, z: 2500, host: w.id });
    ok(G().fit.moved === 1 && !iss(e).length, 'a junction box');

    // ---------- 6. together: a pipe, a block of sockets and a freon pair at the ordinary studs 600, 1800, 3000
    wall('t625');
    const fc = midY();
    put({ type: 'pipe', sys: 'k', mat: 'ПВХ', d: 50, pts: [{ x: 600, y: fc, z: 0 }, { x: 600, y: fc, z: 2700 }], z: 0, slope: 0 });
    freon([P(700, -500), P(700, 500)], { z: 1000 });
    ok(G().fit.moved === 1, 'one stud for both');
    for (const s of G().studs) ok(s.x >= 700 + 24 || s.x + 50 * s.dir <= 565 || s.x === 0, 'the stud is clear of both: ' + G().studs.map(q => q.x));
    eq(validate().filter(i => /каркаса \(стена/.test(i.msg)), [], 'no remarks');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
