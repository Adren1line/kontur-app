// The sewer riser Ø110 (СТОЯККАН) of the series Poloplast POLO-KAL NG (plumbing/riser-sewer.js): cfg.sser = 'polokal'; the riser of the series pp (the default and the old projects) is not touched.
// The pipes PKEM with the sockets up cut by the height between the fittings; the tee PKEA 87,5° / 45° + the elbow PKB 45°; the cross ×180° / ×90° for two branches at one height, else two tees;
// the inspection tee PKRE; the clamps POLO-CLIP by the vertical step of the manual; the plate RBT, ASV; the specification by the articles and the purchase list; the port of the branch is the tip
// of the pipe in the socket of the tee, the horizontal pipe of the series is tied to it (the spigot, the stop of the socket); the series of the pipe and of the riser are checked.
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= (t || 0.6), m + ': ' + a + ' ≠ ' + b);
    const ROOT = path.join(__dirname, '..', '..');
    window.__legacySample = false;
    await new Promise(r => setTimeout(r, 300));
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const built = baker.buildAll();
    const bump = () => {
      documentState.docVer++;
    };
    const recOf = a => libModelInfo('poloplast-' + a);
    const riser = (cfg, rot) =>
      addEnt({
        type: 'fix',
        kind: 'riserK',
        p: P(0, 0),
        rot: rot || 0,
        z: 0,
        cfg: Object.assign(FIXK.riserK.cfg(), { top: 3000, rev: 0 }, cfg || {}),
        layer: 'Сантехника'
      });
    const specOf = e => {
      const rows = [];
      FIXK[e.kind].spec(e).forEach(r => rows.push(r));
      return rows;
    };
    const names = e => specOf(e).map(r => r[1]);
    const qOf = (e, re) => specOf(e).filter(r => re.test(r[1])).reduce((s, r) => s + r[2], 0);
    const T = (z, dn, ang, dir) => ({ z, dn, ang, dir });
    // ---------- 1. the series pp: nothing changes
    S.ents.length = 0;
    bump();
    const old = riser({ y: 80, rev: 1000 });
    bump();
    ok(!('sser' in old.cfg) && rkSer(old) === 'pp' && rkLayout(old, old.cfg.tees || riserKTees(old)) === null, 'pp: no series field, no layout');
    const op = portsOf(old)[0];
    ok(Math.abs(Math.hypot(op.p.x - old.p.x, op.p.y - LP(old, 0, 80).y)) > 85 && !op.rk && op.z === 300, 'pp: the port as before (90 mm, no rk)');
    ok(names(old).includes('Тройник 45° Ø110×110') && names(old).includes('Ревизия Ø110') && names(old).includes('Хомут стояка с резиновым уплотнением'), 'pp: the old rows: ' + names(old));
    ok(rkSpec(old, riserKTees(old)) === null && rkChecks(old, riserKTees(old)).length === 0 && rkKey(old, riserKTees(old)) === 0, 'pp: no series functions');
    ok(!/^Poloplast/.test(names(old).join('|')), 'pp: no Poloplast rows');
    // the panel: the switch of the series, no options for pp
    let pn = FIXK.riserK.panel(old);
    ok(pn.some(r => r[1] === 'cfg.sser') && !pn.some(r => r[1] === 'cfg.sclip'), 'panel: series switch only');
    // ---------- 2. one tee 87,5° DN110: the part, the port, the cut pipes
    S.ents.length = 0;
    bump();
    const r1 = riser({ sser: 'polokal', y: 80, tees: [T(1500, 110, 90, 'front')] });
    bump();
    const tees1 = r1.cfg.tees;
    const L1 = rkLayout(r1, tees1);
    ok(L1 && L1.fits.length === 1 && L1.fits[0].kind === 'tee', 'one fit');
    const t232 = recOf('02232');
    const b232 = t232.ports.find(p => p.id === 'b');
    const st = t232.meta.pipe.find(p => p.id === 'b').stop;
    const outE = b232.p[0] - b232.dir[0] * st;
    const p1 = portsOf(r1)[0];
    const ax = LP(r1, 0, 80);
    near(Math.hypot(p1.p.x - ax.x, p1.p.y - ax.y), outE, 0.05, 'the port: the bottom of the socket b of 02232');
    near(p1.z, 1500, 0.01, 'the height of the port = the axis of the branch');
    ok(p1.rk && p1.rk.need === 'spig' && p1.rk.stop === st && p1.rk.mm === 0, 'rk of the port: ' + JSON.stringify(p1.rk));
    ok(L1.fits[0].rows[0].name === 'Poloplast POLO-KAL NG 02232 Тройник 110×110×87,5° PKEA', 'tee row: ' + L1.fits[0].rows[0].name);
    const mt = t232.meta;
    const tc = mt.c[2],
      tt = mt.pipe.find(p => p.id === 't'),
      ta = mt.pipe.find(p => p.id === 'a');
    const trT = t232.ports.find(p => p.id === 't').p[2] - tt.stop - tc,
      trA = tc - ta.stop;
    near(L1.fits[0].zU - L1.fits[0].zc, trT, 0.05, 'the pipe above ends at the bottom of the socket t');
    near(L1.fits[0].zc - L1.fits[0].zD, trA, 0.05, 'the pipe below starts at the mouth: the spigot a stops by 67');
    ok(L1.fits[0].nU.need === 'spig' && L1.fits[0].nD.need === 'sock', 'the needs of the pipes: spigot above, socket below');
    // runs: above the tee and below it; the sockets look up (against the flow): the first piece has the mouth at the start of the run, sd = −1
    ok(L1.runs.length === 2, 'two runs');
    const lens = [4000, 3000, 2000, 1500, 1000, 750, 500, 250, 150];
    const sk = rkPipeExt();
    function rkPipeExt() {
      return libModelsOf('plumbing', 'sfit', 'Poloplast').find(m => m.meta.fit === 'pipe' && m.meta.dn.b === 110);
    }
    const ext = sk.meta.ext,
      stp = sk.meta.pipe[0].stop,
      dl = ext - stp;
    for (const run of L1.runs) {
      ok(run.pieces.length > 0 && run.pieces.every(p => lens.includes(p.stock) && p.sd === -1 && p.ext === ext), 'stock lengths, sockets up');
      near(run.pieces[0].mouth, 0, 0.01, 'the socket at the top of the run');
      // the pitch: the pieces fill the run to its ends
      const sum = run.pieces.reduce((s, p) => s + p.L, 0) + (run.pieces.length - 1) * dl + ext;
      near(sum, run.L, 1, 'the pieces fill the run');
      ok(run.nd0 === null ? true : run.nd0.need === 'sock', 'the start of the lower run needs a socket');
    }
    ok(L1.runs[0].nd0 === null && L1.runs[0].nd1.need === 'spig' && L1.runs[1].nd0.need === 'sock' && L1.runs[1].nd1 === null, 'the ends of the runs');
    near(L1.runs[0].a3[2], 3000, 0.01, 'the top');
    // the specification: the pipes by the articles (cut ones as «Обрезка»), the tee, the clamps, the fire collar
    const nm1 = names(r1);
    ok(nm1.some(n => /^(Обрезка из трубы )?Poloplast POLO-KAL NG \d{5} Труба DN110 × \d+ с раструбом PKEM$/.test(n)), 'pipe rows: ' + nm1.join('|'));
    ok(nm1.includes('Poloplast POLO-KAL NG 02232 Тройник 110×110×87,5° PKEA') && nm1.some(n => /^Poloplast POLO-KAL NG 01812 /.test(n)), 'tee and clamps rows');
    ok(!nm1.includes('Хомут стояка с резиновым уплотнением') && nm1.includes('Противопожарная муфта Ø110 (на проходе перекрытия)'), 'old clamp row is gone, the fire collar stays');
    ok(!nm1.some(n => /^Тройник 45°/.test(n)), 'no parametric tee row');
    // ---------- 3. the horizontal pipe of the series comes to the port: the spigot in the socket, no cut, coaxial with the tee
    const pipe = (d, pts, extra) =>
      addEnt(
        Object.assign(
          { type: 'pipe', sys: 'k', mat: 'ПП малошумный', d, pts: pts.map(p => Object.assign(P(p[0], p[1]), p[2] != null ? { z: p[2] } : {})), z: 1500, slope: 0, layer: 'Канализация' },
          extra || {}
        )
      );
    const dirW = (() => {
      const o = LP(r1, 0, 0),
        f = LP(r1, 0, 1);
      return [f.x - o.x, f.y - o.y];
    })();
    const far = P(p1.p.x + dirW[0] * 1500, p1.p.y + dirW[1] * 1500);
    const hp = pipe(110, [[far.x, far.y, 1500], [p1.p.x, p1.p.y, 1500]], { sser: 'polokal' });
    bump();
    ok(portAt(hp.pts[1], 30, 'k') && portAt(hp.pts[1], 30, 'k').rk, 'the end of the pipe is at the port of the riser');
    const need = sfitEndNeed(hp, 1);
    ok(need && need.need === 'spig' && need.stop === st && sfitTrim(hp, 1) === 0, 'the pipe: the spigot at the riser, no cut: ' + JSON.stringify(need));
    ok(!sfitSites().sites.some(s => Math.hypot(s.c[0] - p1.p.x, s.c[1] - p1.p.y) < 40), 'no site at the port (the riser owns its tee); the far end has its plug');
    const Mh = pipeModules(hp);
    ok(Mh.runs.length === 1 && Mh.runs[0].nd1 && Mh.runs[0].nd1.need === 'spig', 'the run of the pipe ends with the spigot');
    // coaxial: the tip of the pipe is the bottom of the socket of the tee; its axis is within the tilt of the model (2.5°) of the pipe axis
    const xf1 = L1.fits[0].parts[0].xf;
    const loc = (x, y, z) => xf1(x, y, z);
    const tip = loc(...[0, 1, 2].map(k => b232.p[k] - b232.dir[k] * st));
    const mouth = loc(...b232.p);
    const wr = LP(r1, tip[0], tip[1]); // local → world
    near(Math.hypot(wr.x - p1.p.x, wr.y - p1.p.y), 0, 0.5, 'the bottom of the socket is the end of the pipe (plan)');
    near(tip[2], p1.z, 0.01, 'the bottom of the socket is the end of the pipe (height)');
    const wm = LP(r1, mouth[0], mouth[1]);
    // the offset of the axis of the socket from the axis of the pipe at the mouth ≤ 66·sin(2.5°) + 0.5
    const vx = wm.x - p1.p.x,
      vy = wm.y - p1.p.y,
      vz = mouth[2] - p1.z;
    const al = vx * dirW[0] + vy * dirW[1];
    ok(al > 40 && al < 120, 'the mouth is outside of the tip');
    ok(Math.abs(vz) <= al * Math.tan((2.6 * Math.PI) / 180) + 0.5, 'the axes coincide: the offset of the mouth ' + vz.toFixed(2));
    ok(Math.hypot(vx - al * dirW[0], vy - al * dirW[1]) < 0.5, 'no lateral offset of the socket');
    // series of the pipe and of the riser
    const msg = c => sewerChecks(c).map(x => x.msg).join('|');
    ok(!/Серии стояка/.test(msg(hp)), 'the same series: no remark');
    hp.sser = 'pp';
    bump();
    ok(/Серии стояка и отвода различаются/.test(msg(hp)), 'pp pipe on the polokal riser: ' + msg(hp));
    const sNeed = sfitEndNeed(hp, 1);
    ok(!sNeed, 'the pp pipe is not tied to the socket');
    hp.sser = 'polokal';
    r1.cfg.sser = 'pp';
    bump();
    ok(/Серии стояка и отвода различаются/.test(msg(hp)), 'polokal pipe on the pp riser: ' + msg(hp));
    ok(!portsOf(r1)[0].rk && Math.abs(Math.hypot(portsOf(r1)[0].p.x - ax.x, portsOf(r1)[0].p.y - ax.y) - 90) < 0.01, 'back to pp: the port at 90 mm');
    r1.cfg.sser = 'polokal';
    bump();
    // ---------- 4. the tee 45° with the elbow PKB 45°: the branch is horizontal at the port
    S.ents.length = 0;
    bump();
    const r2 = riser({ sser: 'polokal', y: 80, tees: [T(900, 50, 45, 'left')] });
    bump();
    const L2 = rkLayout(r2, r2.cfg.tees);
    const rows2 = L2.fits[0].rows.map(r => r.name);
    ok(rows2.length === 2 && /^Poloplast POLO-KAL NG 02224 Тройник 110×50×45° PKEA$/.test(rows2[0]) && /^Poloplast POLO-KAL NG \d{5} Отвод DN50 45° PKB$/.test(rows2[1]), 'tee + elbow: ' + rows2);
    const p2 = portsOf(r2)[0];
    near(p2.z, 900, 0.01, 'the port is at the height of the pipe');
    ok(L2.fits[0].zc < 900 - 50, 'the center of the 45° tee is below the horizontal branch');
    ok(p2.rk && p2.rk.stop === recOf(L2.fits[0].parts[1].m.art).meta.pipe.find(p => p.id === 'b').stop, 'the pipe takes the socket of the elbow');
    ok(p2.p.x < ax.x - 100 || p2.p.x > ax.x + 100, 'the left branch: the port is beside the riser: ' + p2.p.x);
    // the tip of the spigot of the elbow is at the bottom of the socket b of the tee (the parts are joined)
    const [pt0, pt1] = L2.fits[0].parts;
    const tb = pt0.m.ports.find(p => p.id === 'b'),
      ea = pt1.m.ports.find(p => p.id === 'a');
    const tbs = pt0.m.meta.pipe.find(p => p.id === 'b').stop;
    const bottomT = pt0.xf(...[0, 1, 2].map(k => tb.p[k] - tb.dir[k] * tbs));
    const tipE = pt1.xf(...ea.p);
    near(Math.hypot(bottomT[0] - tipE[0], bottomT[1] - tipE[1], bottomT[2] - tipE[2]), 0, 0.3, 'the elbow stands in the tee');
    // the series pp keeps the old 90 mm for the same branch
    r2.cfg.sser = 'pp';
    bump();
    near(portsOf(r2)[0].z, 900, 0.01, 'pp: z');
    r2.cfg.sser = 'polokal';
    // ---------- 5. two branches at one height: the cross, else two tees
    const fitsOf = tees => {
      S.ents.length = 0;
      bump();
      const r = riser({ sser: 'polokal', y: 80, tees });
      bump();
      return { r, L: rkLayout(r, r.cfg.tees) };
    };
    let c = fitsOf([T(1200, 110, 90, 'left'), T(1205, 110, 90, 'right')]);
    ok(c.L.fits.length === 1 && c.L.fits[0].kind === 'cross' && /02267 Крестовина 110×110×110 87,5°×180°/.test(c.L.fits[0].rows[0].name), 'cross ×180°: ' + c.L.fits.map(f => f.rows[0].name));
    const cp = portsOf(c.r);
    ok(cp.length === 2 && Math.abs(cp[0].z - cp[1].z) < 0.01 && cp.every(q => q.rk && q.rk.stop === 66), 'two ports at one height');
    ok(cp[0].p.x < ax.x && cp[1].p.x > ax.x, 'the branches on both sides: ' + cp.map(q => q.p.x));
    near(Math.abs(cp[0].p.x - ax.x), Math.abs(cp[1].p.x - ax.x), 0.01, 'symmetric');
    ok(qOf(c.r, /02267/) === 1, 'one cross in the specification');
    c = fitsOf([T(1200, 110, 90, 'front'), T(1200, 110, 90, 'right')]);
    ok(c.L.fits.length === 1 && c.L.fits[0].kind === 'cross' && /02275 /.test(c.L.fits[0].rows[0].name), 'corner cross 110: ' + c.L.fits.map(f => f.rows[0].name));
    // the corner cross 110×110×50 has one hand only (no mirror record): to the left of the front branch it stands, to the right there are two tees
    c = fitsOf([T(1200, 110, 90, 'front'), T(1200, 50, 90, 'left')]);
    ok(c.L.fits.length === 1 && c.L.fits[0].kind === 'cross' && /02291 Угловая крестовина 110×110×50/.test(c.L.fits[0].rows[0].name), 'corner cross 02291: ' + c.L.fits.map(f => f.rows[0].name));
    c = fitsOf([T(1200, 110, 90, 'front'), T(1200, 50, 90, 'right')]);
    ok(c.L.fits.length === 2 && c.L.fits.every(f => f.kind === 'tee') && rkChecks(c.r, c.r.cfg.tees).filter(m => !/хомут не помещается/.test(m)).length === 1, 'the other hand: two tees: ' + c.L.fits.map(f => f.rows[0].name));
    // opposite branches of different DN: no cross in the library → two tees, the lower one is moved down (a message)
    c = fitsOf([T(1200, 110, 90, 'left'), T(1200, 50, 90, 'right')]);
    ok(c.L.fits.length === 2 && c.L.fits.every(f => f.kind === 'tee'), 'two tees');
    ok(c.L.fits[1].shift > 0 && c.L.fits[0].zD >= c.L.fits[1].zU - 0.01, 'the second tee is moved down below the first: ' + c.L.fits[1].shift);
    ok(rkChecks(c.r, c.r.cfg.tees).some(m => /смещены вниз/.test(m)), 'the message of the check');
    // ---------- 6. the inspection tee PKRE
    c = fitsOf([T(2000, 110, 90, 'front')]);
    c.r.cfg.rev = 1000;
    bump();
    const Lr = rkLayout(c.r, c.r.cfg.tees);
    const fr = Lr.fits.find(f => f.kind === 'rev');
    ok(fr && /02344 Ревизия DN110 PKRE/.test(fr.rows[0].name) && !fr.shift, 'inspection tee 02344: ' + Lr.fits.map(f => f.kind));
    const rv = recOf('02344');
    near(fr.zU - fr.zD, rv.ports.find(p => p.id === 'b').p[2] - rv.meta.pipe.find(p => p.id === 'b').stop - rv.meta.pipe.find(p => p.id === 'a').stop, 0.05, 'the body between the spigot and the socket');
    ok(Lr.runs.length === 3 && Lr.runs[1].nd0.need === 'sock' && Lr.runs[1].nd1.need === 'spig', 'the run between the inspection tee and the tee is between the spigot and the socket');
    // the cleanout looks from the wall (+y of the local frame): the point of the model +x goes to +y
    const pxr = fr.parts[0].xf(70, 0, 100),
      p0r = fr.parts[0].xf(0, 0, 100);
    ok(pxr[1] - p0r[1] > 60 && Math.abs(pxr[0] - p0r[0]) < 0.01, 'the cleanout looks from the wall');
    // the inspection tee that clashes with a branch gives way (the branches keep their heights)
    c.r.cfg.tees[0].z = 1000;
    bump();
    const Lc = rkLayout(c.r, c.r.cfg.tees);
    near(portsOf(c.r)[0].z, 1000, 0.01, 'the port keeps its height');
    ok(Lc.fits.find(f => f.kind === 'rev').shift > 0 && rkChecks(c.r, c.r.cfg.tees).some(m => /Ревизия/.test(m)), 'the inspection tee is moved');
    ok(Lc.fits.every((f, i, a) => i === 0 || a[i - 1].zD >= f.zU - 0.01), 'the fittings do not overlap');
    // ---------- 7. the clamps: by the vertical step 2000, not on the sockets; the options
    const cl = fitsOf([T(1500, 110, 90, 'front')]);
    cl.r.cfg.top = 5800;
    bump();
    const Lk = rkLayout(cl.r, cl.r.cfg.tees);
    ok(Lk.clamps.length >= 2 * Lk.runs.filter(r => r.L >= 80).length, 'at least two clamps on a run');
    for (const run of Lk.runs) {
      const zs = Lk.clamps.map(q => q[2]).filter(z => z <= run.a3[2] + 0.01 && z >= run.b3[2] - 0.01).sort((a, b) => b - a);
      for (let i = 1; i < zs.length; i++) ok(zs[i - 1] - zs[i] <= 2000 + 0.5, 'the step of the clamps ≤ 2000: ' + (zs[i - 1] - zs[i]));
      for (const z of zs)
        for (const pc of run.pieces) {
          // the socket lies from its mouth (the top of the piece) downward by ext
          const m0 = run.a3[2] - pc.mouth;
          ok(pc.nosock || !(z < m0 + 1 && z > m0 - ext - 11), 'the clamp is not on a socket: ' + z + ' / ' + m0);
        }
    }
    const nCl = Lk.clamps.length;
    ok(qOf(cl.r, /01812 .*M8/) === nCl, 'POLO-CLIP M8 in the specification: ' + names(cl.r).join('|'));
    cl.r.cfg.sclip = 'hs';
    bump();
    ok(qOf(cl.r, /01854 /) === nCl && !names(cl.r).some(n => /01812/.test(n)), 'HS 01854');
    cl.r.cfg.sclip = 'm10';
    cl.r.cfg.sfix = 'plate';
    bump();
    ok(qOf(cl.r, /01815 /) === nCl && qOf(cl.r, /01920 /) === nCl && qOf(cl.r, /01915 /) === nCl, 'M10 01815 + the plate 01920 + the insulator 01915 on every clamp');
    cl.r.cfg.sasv = '1';
    bump();
    ok(qOf(cl.r, /01755 /) > 0, 'ASV 01755 on the socket joints: ' + names(cl.r).join('|'));
    // the series options go away with the series
    cl.r.cfg.sser = 'pp';
    XT.fix.onSet(cl.r, 'cfg.sser', 'pp');
    ok(!('sclip' in cl.r.cfg) && !('sfix' in cl.r.cfg) && !('sasv' in cl.r.cfg), 'the options are removed with the series');
    cl.r.cfg.sser = 'polokal';
    pn = FIXK.riserK.panel(cl.r);
    ok(['cfg.sser', 'cfg.sclip', 'cfg.sfix', 'cfg.sasv'].every(k => pn.some(r => r[1] === k)), 'panel: the options of the series');
    // ---------- 8. the purchase list: the pieces of the riser are cut from the stock with the offcuts of the pipes
    S.ents.length = 0;
    bump();
    const rp = riser({ sser: 'polokal', y: 80, tees: [T(1500, 110, 90, 'front')] });
    bump();
    const buy = sfitPurchase(S.ents, rkPurchase(S.ents));
    ok(buy.length > 0 && buy.every(b => /^К закупке: Poloplast POLO-KAL NG \d{5} Труба DN110 × \d+ с раструбом PKEM/.test(b.name)), 'purchase: ' + buy.map(b => b.name));
    const pcs = rkLayout(rp, rp.cfg.tees).runs.flatMap(r => r.pieces);
    ok(buy.reduce((s, b) => s + b.q, 0) >= 1 && buy.reduce((s, b) => s + b.q, 0) <= pcs.length, 'the bought pipes do not exceed the pieces');
    ok(sfitPurchase(S.ents).length === 0, 'without the riser nothing is bought');
    // ---------- 9. the model files are loaded: the 3D key changes, the parts are drawn from the files
    const k0 = JSON.stringify(FIXK.riserK.k3(rp));
    const g0 = XT.fix.build3(rp);
    ok(g0, 'build3 without the files (the parametric parts)');
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    for (const m of built.models) libModelInject(m.id, kmbDecode(ab(m.rawBuf)));
    bump();
    const k1 = JSON.stringify(FIXK.riserK.k3(rp));
    ok(k0 !== k1, 'the 3D key changes when the models are ready');
    const g1 = XT.fix.build3(rp);
    ok(g1, 'build3 with the models');
    ok(!/poloplast|kmb|meta/.test(JSON.stringify(S.ents)), 'the project keeps only the series fields');
    // the old riser builds as before
    rp.cfg.sser = 'pp';
    bump();
    ok(XT.fix.build3(rp), 'the pp riser builds');
    ok(JSON.stringify(Object.keys(FIXK.riserK.cfg())) === '["y","top","rev","tees"]', 'the default cfg of the riser is not changed');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
