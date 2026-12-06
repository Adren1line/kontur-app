// Turns of the PE-Xc pipes in the mode «auto» (plumbing/pipe-bend.js): an arc of the largest radius that fits (R >= 5·D with a guide, 8·D by hand), an elbow
// TECE 767xxx where it does not; a lone pipe takes the largest R of the geometry (a closed square 1×1 m → a circle R = 500, the saving 21,5 %); pipes
// that run side by side and turn together get concentric radii with the pack step (the inner one with an elbow, as in the sketch of the owner); a short leg →
// an elbow; Ø20 with Rmin = 100; a project without the field «turns» is unchanged (elbow); the check «R below 5·D», the length by the arc, the panel.
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, m + ': ' + a + ' vs ' + b);
    const ROOT = path.join(__dirname, '..', '..');
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const built = baker.buildAll();
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    const inject = () => {
      for (const m of built.models) libModelInject(m.id, kmbDecode(ab(m.rawBuf)));
    };
    const pipe = (d, pts, extra) =>
      addEnt({
        type: 'pipe',
        sys: 'hvs',
        d,
        mat: 'PE-Xc (PEX) сшитый полиэтилен',
        pts: pts.map(p => P(p[0], p[1])),
        z: 1000,
        layer: 'Водоснабжение',
        ins: 0,
        ...(extra || {})
      });
    const redo = () => {
      changed();
      documentState.docVer++;
    };
    const jobsOf = e => (fitSites().get(e.id) ? fitSites().get(e.id).own : []);
    const verts = e => pipeModules(e).verts;
    S.ents.length = 0;
    // --- 1. closed square 1×1 m by one pipe: four arcs R = 500 (a circle)
    const sq = pipe(
      16,
      [
        [500, 0],
        [1000, 0],
        [1000, 1000],
        [0, 1000],
        [0, 0],
        [500, 0]
      ],
      { turns: 'auto' }
    );
    redo();
    inject();
    redo();
    ok(verts(sq).length === 4, 'square: four turns');
    for (const v of verts(sq)) {
      ok(v.arc && !v.elbow, 'square: an arc, no elbow');
      near(v.R, 500, 0.01, 'square: R on the axis');
    }
    ok(jobsOf(sq).length === 0, 'square: no elbows');
    const L0 = pipeLen3(sq);
    near(L0, 4000, 1e-6, 'square: the polyline');
    near(pipeBendLen(sq), Math.PI * 1000, 0.05, 'square: length of the circle');
    const saving = 1 - pipeBendLen(sq) / L0;
    ok(saving > 0.214 && saving < 0.216, 'square: saving 21,5 %: ' + saving);
    const zs = pipeZ(sq);
    const PP = pipePath3Base(sq, pipeModules(sq), zs);
    for (const p of PP.pts) near(Math.hypot(p[0] - 500, p[1] - 500), 500, 0.6, 'square: every point on the circle');
    ok(PP.bends.length === 4, 'square: four bends in the 3D path');
    // the spec counts the pipe by the arc
    const rows = [];
    XT.pipe.spec(sq, (sec, key, o, fn) => {
      const r = { q: 0, ids: [] };
      fn(r);
      if (/^Труба/.test(o.name)) rows.push(r.q);
    });
    near(rows[0], Math.PI, 0.001, 'square: the specification length, m');
    // --- 2. a pack of seven Ø16 at the step 50 mm turning by 90°: the inner one is an elbow, the others concentric arcs
    S.ents.length = 0;
    const pack = [];
    for (let k = 0; k < 7; k++) {
      const y = 50 * (6 - k),
        x = 370 - y;
      pack.push(
        pipe(
          16,
          [
            [0, y],
            [x, y],
            [x, 370]
          ],
          { turns: 'auto' }
        )
      );
    }
    redo();
    redo();
    ok(jobsOf(pack[0]).length === 1 && jobsOf(pack[0])[0].kind === 'elbow', 'pack: the inner pipe has the elbow');
    ok(verts(pack[0])[0].elbow && verts(pack[0])[0].occ === 0, 'pack: the inner vertex is an elbow');
    const Rs = pack.map(p => verts(p)[0].R);
    for (let k = 1; k < 7; k++) {
      ok(!verts(pack[k])[0].elbow && jobsOf(pack[k]).length === 0, 'pack: pipe ' + k + ' is an arc');
      near(Rs[k], 70 + 50 * k, 0.05, 'pack: concentric R of the pipe ' + k);
      ok(Rs[k] >= 80, 'pack: R >= 5·D');
    }
    near(Rs[6], 370, 0.05, 'pack: the outer one follows the outer contour');
    // concentric: the centres of the arcs coincide
    ok(Math.abs(pack[1].pts[1].x - Rs[1] - (pack[6].pts[1].x - Rs[6])) < 0.1, 'pack: one centre (x)');
    ok(Math.abs(pack[1].pts[1].y + Rs[1] - (pack[6].pts[1].y + Rs[6])) < 0.1, 'pack: one centre (y)');
    // the plan of the pack: pipes are not cut by the old rule
    const html = XT.pipe.panel(pack[3]);
    ok(
      /value="auto" selected/.test(html) &&
        /value="elbow"[^>]*>уголок/.test(html) &&
        /value="bend"[^>]*>изгиб/.test(html),
      'panel: Повороты — авто / уголок / изгиб'
    );
    ok(/data-x="bendTool"/.test(html) && /data-x="bendMax"/.test(html), 'panel: the tool and the upper limit of R');
    // --- 3. a short leg: the elbow; leg exactly 100 (Rmin of Ø20) — an arc; 90 — an elbow
    S.ents.length = 0;
    const sh = pipe(
      16,
      [
        [0, 0],
        [60, 0],
        [60, 1000]
      ],
      { turns: 'auto' }
    );
    const o90 = pipe(
      20,
      [
        [0, 2000],
        [90, 2000],
        [90, 3000]
      ],
      { turns: 'auto' }
    );
    const o100 = pipe(
      20,
      [
        [0, 4000],
        [100, 4000],
        [100, 5000]
      ],
      { turns: 'auto' }
    );
    const hand = pipe(
      16,
      [
        [0, 6000],
        [100, 6000],
        [100, 7000]
      ],
      { turns: 'auto', bendTool: 'hand' }
    );
    const tool = pipe(
      16,
      [
        [0, 8000],
        [100, 8000],
        [100, 9000]
      ],
      { turns: 'auto' }
    );
    redo();
    redo();
    ok(jobsOf(sh).length === 1, 'short leg: elbow');
    ok(jobsOf(o90).length === 1, 'Ø20, leg 90 < Rmin 100: elbow');
    ok(jobsOf(o100).length === 0 && verts(o100)[0].arc, 'Ø20, leg 100 = Rmin: arc');
    near(verts(o100)[0].R, 100, 0.01, 'Ø20: R = 100');
    ok(jobsOf(hand).length === 1, 'by hand 8·D = 128 > 100: elbow');
    ok(jobsOf(tool).length === 0 && verts(tool)[0].arc, 'with a guide 5·D = 80: arc');
    near(verts(tool)[0].R, 100, 0.01, 'with a guide: R = 100');
    // the upper limit of R
    tool.bendMax = 90;
    redo();
    near(verts(tool)[0].R, 90, 0.01, 'bendMax: R limited');
    delete tool.bendMax;
    // --- 4. the project without the field: as before (elbow, the old bend radius)
    S.ents.length = 0;
    const old = pipe(16, [
      [0, 0],
      [600, 0],
      [600, 600]
    ]);
    const oldBend = pipe(
      16,
      [
        [0, 2000],
        [600, 2000],
        [600, 2600]
      ],
      { turns: 'bend' }
    );
    redo();
    redo();
    ok(jobsOf(old).length === 1 && verts(old)[0].elbow && !verts(old)[0].arc, 'old: elbow, no plan');
    ok(!verts(oldBend)[0].arc, 'bend: the old mode');
    near(verts(oldBend)[0].R, 6 * 16, 0.001, 'old bend radius 6·D');
    near(pipeBendLen(oldBend), pipeLen3(oldBend), 1e-9, 'bend: length unchanged');
    // --- 5. a turn that does not fit: the check «R below 5·D» (an angle not 90°, short legs)
    S.ents.length = 0;
    const tg = pipe(
      16,
      [
        [0, 0],
        [30, 0],
        [60, 30]
      ],
      { turns: 'auto' }
    );
    redo();
    redo();
    ok(verts(tg)[0].tight, 'tight: flagged');
    const iss = validate().filter(i => i.id === tg.id && /меньше 5·D/.test(i.msg));
    ok(iss.length === 1 && /R=\d+ мм меньше 5·D \(80 мм\)/.test(iss[0].msg), 'check: ' + JSON.stringify(iss));
    // --- 6. an elbow that does not fit in the legs: the bend with the minimal radius and the same check
    S.ents.length = 0;
    const tiny = pipe(
      16,
      [
        [0, 0],
        [20, 0],
        [20, 500]
      ],
      { turns: 'auto' }
    );
    redo();
    redo();
    ok(jobsOf(tiny).length === 0 && verts(tiny)[0].tight, 'tiny leg: no elbow, a tight bend');
    // --- 7. other turns of a pipe that meet: the segments between the turns are shared (a zig-zag of equal legs)
    S.ents.length = 0;
    const zz = pipe(
      16,
      [
        [0, 0],
        [400, 0],
        [400, 400],
        [800, 400]
      ],
      { turns: 'auto' }
    );
    redo();
    redo();
    ok(verts(zz).length === 2, 'zig-zag: two turns');
    near(verts(zz)[0].R, 200, 0.01, 'zig-zag: R shares the middle leg');
    near(verts(zz)[1].R, 200, 0.01, 'zig-zag: R shares the middle leg (2)');
    // --- 8. the arc keeps away from a wall (a column inside the corner): the radius is reduced; without the column R = 500
    S.ents.length = 0;
    const cr = pipe(
      16,
      [
        [0, 0],
        [500, 0],
        [500, 500]
      ],
      { turns: 'auto' }
    );
    redo();
    redo();
    near(verts(cr)[0].R, 500, 0.01, 'corner: R = 500 without a wall');
    const col = addEnt({
      type: 'wall',
      a: P(400, 100),
      b: P(401, 100),
      th: 100,
      h: 2700,
      z: 0,
      wt: S.curWt,
      layer: 'Стены'
    });
    redo();
    redo();
    const Rw = verts(cr)[0].R;
    ok(Rw > 80 && Rw < 450, 'corner: R is reduced by the wall: ' + Rw);
    const poly = wallInfo(col).poly;
    const PPw = pipePath3Base(cr, pipeModules(cr), pipeZ(cr));
    let dmin = Infinity;
    for (const p of PPw.pts) {
      if (inPoly({ x: p[0], y: p[1] }, poly)) dmin = 0;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const c = segPt(poly[j], poly[i], { x: p[0], y: p[1] });
        dmin = Math.min(dmin, Math.hypot(c.x - p[0], c.y - p[1]));
      }
    }
    ok(dmin - 8 >= 41, 'corner: the arc does not come nearer to the wall than the legs: ' + (dmin - 8));
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
