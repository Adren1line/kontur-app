// op2: a route that passes a wall (a duct, a pipe) makes a real hole in it — a straight channel along the axis of the pass through the
// body of the wall and its finish (XT.<type>.wallPass → building/walls/wall-passes.js → mb.cuts / passPrism). Before: the wall was not cut
// at all, the «foam» was a solid plug across the duct that stuck out of the wall at an angle, lay level under a sloped duct, the plan
// symbol was a rectangle square to the wall, a curved wall was crossed by its chord.
// Checks: the axis of the pass (plan angle 30 / 45 / 60°, a slope by height), through and closed geometry of the wall, the foam ring
// inside the wall, the plan symbol along the axis, a curved wall, a corner, a framed wall, a pipe with a slope, the finish, the caps of
// mb.cuts with an oblique prism, the triangles of a face with a hole.
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, e = 1) => Math.abs(a - b) <= e;
    sample('villa');
    const reset = () => {
      S.ents.length = 0;
      changed();
    };
    const WALL = (a, b, o) => addEnt({ type: 'wall', a: P(...a), b: P(...b), th: 200, h: 2700, z: 0, wt: 'wt_gb', layer: 'Стены', ...o });
    const pz = (x, y, z) => {
      const p = P(x, y);
      if (z != null) p.z = z;
      return p;
    };
    const DUCT = (pts, o) =>
      addEnt({ type: 'duct', shape: 'round', d: 160, z: 2000, sys: 'П1', mat: 'Оцинкованная сталь', layer: 'Вентиляция', pts: pts.map(p => pz(...p)), ...o });
    /** Triangles of the solid meshes of a 3D group (world coordinates), without the edge lines. */
    const trisOf = g => {
      const T = [];
      g.traverse(o => {
        if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
        const a = o.geometry.attributes.position.array;
        for (let i = 0; i + 8 < a.length; i += 9) T.push([[a[i], a[i + 1], a[i + 2]], [a[i + 3], a[i + 4], a[i + 5]], [a[i + 6], a[i + 7], a[i + 8]]]);
      });
      return T;
    };
    /** How many triangles the segment A–B pierces (Möller–Trumbore). */
    const hits = (T, A, B) => {
      const d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
      let n = 0;
      for (const [p, q, r] of T) {
        const e1 = [q[0] - p[0], q[1] - p[1], q[2] - p[2]],
          e2 = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
        const h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]];
        const a = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
        if (Math.abs(a) < 1e-9) continue;
        const s = [A[0] - p[0], A[1] - p[1], A[2] - p[2]];
        const u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / a;
        if (u < 0 || u > 1) continue;
        const qv = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]];
        const v = (d[0] * qv[0] + d[1] * qv[1] + d[2] * qv[2]) / a;
        if (v < 0 || u + v > 1) continue;
        const t = (e2[0] * qv[0] + e2[1] * qv[1] + e2[2] * qv[2]) / a;
        if (t > 0 && t < 1) n++;
      }
      return n;
    };
    /** Edges of a triangle soup that belong to an odd number of triangles (0 — closed surfaces: one solid or several that touch). */
    const openEdges = T => {
      const E = new Map(),
        k = p => p.map(v => (Math.round(v * 100) / 100).toFixed(2)).join(',');
      for (const t of T)
        for (let i = 0; i < 3; i++) {
          const a = k(t[i]),
            b = k(t[(i + 1) % 3]);
          if (a === b) continue;
          const key = a < b ? a + '|' + b : b + '|' + a;
          E.set(key, (E.get(key) || 0) + 1);
        }
      return [...E.values()].filter(n => n % 2).length;
    };
    /** The body of a wall alone (the first mesh group of its 3D: boxesGroup), as triangles. */
    const bodyOf = w => trisOf(build3(w));

    /* ---- 1. the axis of the pass: plan angles ---- */
    for (const deg of [90, 60, 45, 30]) {
      reset();
      const w = WALL([0, 0], [6000, 0]);
      const a = (deg * Math.PI) / 180,
        dx = Math.cos(a) * 900,
        dy = Math.sin(a) * 900;
      const d = DUCT([[3000 - dx, -dy], [3000 + dx, dy]]);
      changed();
      const ps = wallPasses(w);
      ok(ps.length === 1, `${deg}°: one pass of the wall (${ps.length})`);
      const c = ps[0];
      ok(near(c.d[0], Math.cos(a), 1e-6) && near(c.d[1], Math.sin(a), 1e-6) && near(c.d[2], 0, 1e-9), `${deg}°: the channel follows the axis of the duct ${c.d}`);
      ok(near(c.p[0], 3000) && near(c.p[1], 0) && near(c.p[2], 2000), `${deg}°: the pass point on the axis of the wall ${c.p}`);
      ok(near(c.r, 90, 1e-6), `${deg}°: hole Ø180 = 160 + 20 (${c.r})`);
      const T = bodyOf(w);
      // through: the axis of the duct pierces nothing; a line beside the hole pierces the two faces
      const A = [3000 - dx, -dy, 2000],
        B = [3000 + dx, dy, 2000];
      ok(hits(T, A, B) === 0, `${deg}°: the hole goes through along the axis (${hits(T, A, B)} triangles in the way)`);
      for (const [u, v] of [[80, 0], [-80, 0], [0, 80], [0, -80]]) {
        const o = [-Math.sin(a) * u, Math.cos(a) * u, v];
        const n = hits(T, [A[0] + o[0], A[1] + o[1], A[2] + o[2]], [B[0] + o[0], B[1] + o[1], B[2] + o[2]]);
        ok(n === 0, `${deg}°: the whole section of the duct is clear (${u}, ${v}: ${n})`);
      }
      const off = [-Math.sin(a) * 300, Math.cos(a) * 300, 0];
      ok(hits(T, [A[0] + off[0], A[1] + off[1], 2000], [B[0] + off[0], B[1] + off[1], 2000]) === 2, `${deg}°: beside the hole the wall is whole`);
      ok(openEdges(T) === 0, `${deg}°: the wall with the hole is a closed surface (${openEdges(T)} open edges)`);
      // the outline on the faces: an ellipse 180 high and 180 / sin wide
      const ring = T.flat().filter(p => near(Math.abs(p[1]), 100, 0.01) && p[2] > 1800 && p[2] < 2200 && Math.abs(p[0] - 3000) < 1500);
      const xs = ring.filter(p => p[1] > 0).map(p => p[0]),
        zs = ring.map(p => p[2]);
      ok(near(Math.max(...zs) - Math.min(...zs), 180, 2), `${deg}°: the hole is 180 high on the face (${Math.max(...zs) - Math.min(...zs)})`);
      ok(near(Math.max(...xs) - Math.min(...xs), 180 / Math.sin(a), 3), `${deg}°: and ${Math.round(180 / Math.sin(a))} wide — an ellipse (${Math.max(...xs) - Math.min(...xs)})`);
      // the centre of the hole on a face is shifted along the wall by the skew of the axis
      ok(near((Math.max(...xs) + Math.min(...xs)) / 2, 3000 + 100 / Math.tan(a), 2), `${deg}°: the hole on the face lies on the axis of the duct`);
      // the foam: a ring inside the wall, its ends in the faces (2 mm deep), nothing sticks out
      const pm = MB();
      penetrationMesh(pm, d);
      const fp = [];
      for (const m of pm.meshes()) for (let i = 0; i < m.pos.length; i += 3) fp.push([m.pos[i], m.pos[i + 1], m.pos[i + 2]]);
      ok(fp.length > 0, `${deg}°: the foam is drawn`);
      const ys = fp.map(p => p[1]);
      ok(Math.max(...ys) <= 98.01 && Math.min(...ys) >= -98.01, `${deg}°: the foam does not stick out of the wall (${Math.min(...ys)} … ${Math.max(...ys)})`);
      ok(near(Math.max(...ys), 98, 0.01) && near(Math.min(...ys), -98, 0.01), `${deg}°: the foam reaches both faces`);
      // a ring, not a plug: no point of the foam inside the duct
      const rmin = Math.min(...fp.map(p => Math.hypot((p[0] - 3000) * -Math.sin(a) + p[1] * Math.cos(a), p[2] - 2000)));
      ok(rmin >= 79.9, `${deg}°: the foam is a ring round the duct (nearest to the axis ${rmin})`);
      // the plan symbol: a strip along the axis between the faces
      const M = ductHoleMarks(d);
      ok(M.length === 1 && M[0].poly.length === 4, `${deg}°: one plan symbol of four points`);
      const q = M[0].poly;
      ok(q.every(p => near(Math.abs(p.y), 100, 0.01)), `${deg}°: the ends of the symbol lie on the faces of the wall`);
      const sd = [q[3].x - q[0].x, q[3].y - q[0].y],
        sl = Math.hypot(sd[0], sd[1]);
      ok(near(Math.abs(sd[0] * Math.sin(a) - sd[1] * Math.cos(a)) / sl, 0, 1e-6), `${deg}°: the sides of the symbol follow the axis of the duct`);
      ok(near(Math.hypot(q[1].x - q[0].x, q[1].y - q[0].y), 180 / Math.sin(a), 0.5), `${deg}°: the symbol is as wide as the hole on the face`);
      ok(M[0].label === 'отв. Ø180', `${deg}°: the caption (${M[0].label})`);
    }

    /* ---- 2. a pass sloped by height: a rigid duct going up, a rectangular one at 45° in the plan ---- */
    reset();
    {
      const w = WALL([0, 0], [6000, 0]);
      DUCT([[1000, -1000, 1500], [1000, 1000, 2500]]);
      const r = DUCT([[3000, -700, 1700], [4400, 700, 2300]], { shape: 'rect', w: 300, hh: 150 });
      changed();
      const ps = wallPasses(w);
      ok(ps.length === 2, 'two sloped passes');
      const c = ps.find(x => x.round);
      ok(near(c.p[2], 2000) && c.d[2] > 0.4 && near(c.d[2] / c.d[1], 0.5, 1e-6), 'the channel climbs with the duct: ' + c.d);
      const T = bodyOf(w);
      ok(hits(T, [1000, -1000, 1500], [1000, 1000, 2500]) === 0, 'the sloped hole goes through along the sloped axis');
      // a level line through the pass point meets the wall: the hole is not level any more
      ok(hits(T, [1000, -1000, 2000], [1000, 1000, 2000]) === 0 && hits(T, [1000, -1000, 2100], [1000, 1000, 2100]) >= 1, 'the channel is sloped, not level');
      // on the faces the hole sits at the height of the axis there: 1950 on one side, 2050 on the other
      const zOn = y => {
        const z = T.flat().filter(p => near(p[1], y, 0.01) && Math.abs(p[0] - 1000) < 200 && p[2] > 1700 && p[2] < 2300).map(p => p[2]);
        return (Math.max(...z) + Math.min(...z)) / 2;
      };
      ok(near(zOn(-100), 1950, 2) && near(zOn(100), 2050, 2), `the hole follows the slope on the faces (${zOn(-100)}, ${zOn(100)})`);
      const q = ps.find(x => !x.round);
      ok(near(q.hw, 160, 1e-6) && near(q.hh, 85, 1e-6), 'rectangular hole 320 × 170');
      ok(hits(T, [3000, -700, 1700], [4400, 700, 2300]) === 0, 'the rectangular sloped channel goes through');
      ok(openEdges(T) === 0, 'closed with two sloped holes: ' + openEdges(T));
      const pm = MB();
      penetrationMesh(pm, r);
      const ys = [];
      for (const m of pm.meshes()) for (let i = 1; i < m.pos.length; i += 3) ys.push(m.pos[i]);
      ok(Math.max(...ys) <= 98.01 && Math.min(...ys) >= -98.01, 'the foam of the rectangular sloped pass stays inside the wall');
      ok(ductHoleMarks(r)[0].label === 'отв. 320×170', 'caption of the rectangular hole');
    }

    /* ---- 3. a curved wall: the pass is on the arc, not on the chord ---- */
    reset();
    {
      const w = WALL([0, 0], [4000, 0], { arc: -700 });
      const d = DUCT([[2000, -1500], [2000, 1500]]);
      changed();
      const A = arcOf(w);
      const C = ductWallCrossings(d).filter(c => c.w === w);
      ok(C.length === 1, 'one crossing of the curved wall');
      ok(near(Math.hypot(C[0].p.x - A.C.x, C[0].p.y - A.C.y), A.R, 0.01), 'the crossing lies on the arc');
      ok(Math.abs(C[0].p.y) > 600, 'not on the chord: ' + C[0].p.y);
      const T = bodyOf(w);
      ok(hits(T, [2000, -1500, 2000], [2000, 1500, 2000]) === 0, 'the hole of the curved wall goes through');
      ok(hits(T, [2400, -1500, 2000], [2400, 1500, 2000]) === 2, 'beside it the curved wall is whole');
      // a duct that crosses the chord only (beyond the bulge) makes no hole
      const d2 = DUCT([[-300, -200], [-300, 200]]);
      changed();
      ok(ductWallCrossings(d2).length === 0, 'no crossing outside the arc');
      // the plan symbol sits on the arc
      const m = ductHoleMarks(d)[0];
      const mc = { x: m.poly.reduce((t, p) => t + p.x, 0) / 4, y: m.poly.reduce((t, p) => t + p.y, 0) / 4 };
      ok(near(Math.hypot(mc.x - A.C.x, mc.y - A.C.y), A.R, 5), 'the plan symbol is on the arc');
    }

    /* ---- 4. through a corner: one straight channel through both walls; the symbol is cut by the joint ---- */
    reset();
    {
      const w1 = WALL([0, 0], [4000, 0]),
        w2 = WALL([4000, 0], [4000, 3000]);
      autoJoinAfterEdit && autoJoinAfterEdit();
      const d = DUCT([[3200, 800], [4800, -800]]);
      changed();
      const all = [...bodyOf(w1), ...bodyOf(w2)];
      ok(hits(all, [3200, 800, 2000], [4800, -800, 2000]) === 0, 'the channel through the corner is clear in both walls: ' + hits(all, [3200, 800, 2000], [4800, -800, 2000]));
      ok(wallPasses(w1).length >= 1 && wallPasses(w2).length >= 1, 'both walls know the pass');
      const M = ductHoleMarks(d),
        C = ductWallCrossings(d);
      ok(M.length === 2 && C.length === 2, 'a symbol per wall at the corner');
      M.forEach((m, i) => {
        const wp = wallInfo(C[i].w).poly;
        const dEdge = p => Math.min(...wp.map((a, k) => dist(p, segPt(a, wp[(k + 1) % wp.length], p))));
        ok(m.poly.every(p => inPoly(p, wp) || dEdge(p) < 0.5), 'the plan symbol stays within its wall: ' + JSON.stringify(m.poly));
        ok(m.cross.length === 2, 'the cross of the symbol');
      });
    }

    /* ---- 5. a framed wall: the frame of profiles follows the wall and sits inside it ---- */
    reset();
    {
      const w = WALL([0, 0], [4000, 0], { wt: 'wt_c111', th: 100 });
      const d = DUCT([[1400, -600], [2600, 600]], { shape: 'rect', w: 300, hh: 150 });
      changed();
      ok(ductWallCrossings(d)[0].kind === 'frame', 'a framed wall');
      const pm = MB();
      penetrationMesh(pm, d);
      const ys = [];
      for (const m of pm.meshes()) for (let i = 1; i < m.pos.length; i += 3) ys.push(m.pos[i]);
      ok(Math.max(...ys) <= 50.01 && Math.min(...ys) >= -50.01, `the foam and the frame stay inside the partition (${Math.min(...ys)} … ${Math.max(...ys)})`);
      ok(pm.meshes().some(m => /обрамление/.test(m.tag || '')), 'the frame is drawn');
      const m = ductHoleMarks(d)[0];
      ok(m.kind === 'frame' && m.box && m.box.length === 4, 'the plan shows the framed opening');
      // the framed opening is square to the wall and covers the strip of the channel
      const bx = m.box.map(p => p.x);
      ok(near(m.box[0].x, m.box[3].x, 0.01) && near(m.box[1].x, m.box[2].x, 0.01), 'the framed opening is square to the wall');
      ok(m.poly.every(p => p.x >= Math.min(...bx) - 0.01 && p.x <= Math.max(...bx) + 0.01), 'the framed opening covers the strip of the channel');
      const T = bodyOf(w);
      ok(hits(T, [1400, -600, 2000], [2600, 600, 2000]) === 0, 'the sheets of the partition are cut too');
    }

    /* ---- 6. a pipe: a sewer run with a slope, a water pipe at an angle ---- */
    reset();
    {
      const w = WALL([0, 0], [6000, 0]);
      const sew = Object.keys(PSYS).find(k => PSYS[k].kind === 'sewer');
      const p1 = addEnt({ type: 'pipe', sys: sew, d: 110, mat: 'ПП канализационный', pts: [P(1000, -1200), P(1000, 1200)], z: 500, slope: 0.1, layer: 'Канализация', ins: 0 });
      addEnt({ type: 'pipe', sys: 'hvs', d: 20, mat: 'PPR PN20 армированный', pts: [P(3000, -700), P(4400, 700)], z: 900, layer: 'Водоснабжение', ins: 0 });
      changed();
      const ps = wallPasses(w);
      ok(ps.length === 2, 'two pipe passes: ' + ps.length);
      const c = ps.find(x => near(x.r, 60, 1e-6));
      ok(c, 'sewer Ø110: hole Ø120');
      ok(near(c.p[2], 380, 0.5) && near(c.d[2] / c.d[1], -0.1, 1e-6), 'the channel follows the slope of the sewer: ' + c.p[2] + ' ' + c.d);
      ok(ps.some(x => near(x.r, 15, 1e-6)), 'water Ø20: hole Ø30');
      const T = bodyOf(w);
      const zs = pipeZ(p1);
      ok(hits(T, [1000, -1200, zs[0]], [1000, 1200, zs[1]]) === 0, 'the hole of the sewer pipe goes through along its slope');
      ok(hits(T, [3000, -700, 900], [4400, 700, 900]) === 0, 'the hole of the water pipe goes through at its angle');
      ok(openEdges(T) === 0, 'closed with the pipe holes: ' + openEdges(T));
      // under the wall (the axis below its bottom) and a riser: no hole
      addEnt({ type: 'pipe', sys: sew, d: 110, mat: 'ПП канализационный', pts: [P(5000, -500), P(5000, 500)], z: -200, slope: 0, layer: 'Канализация', ins: 0 });
      changed();
      ok(wallPasses(w).length === 2, 'a run under the wall makes no hole');
    }

    /* ---- 7. the finish: the zones of the wall are cut by the same channel; a pass in a door needs no hole ---- */
    reset();
    {
      const w = WALL([0, 0], [4000, 0], { wt: 'wt_brick', th: 290 });
      w.zones = [
        { id: 'z1', side: 1, x0: 0, x1: 4000, z0: 0, z1: 2700, k: 'tile', col: '#d9dcd8', th: FINM.tile.th, mount: 'surface', joint: 'tile', tile: { ...tileCfg({ k: 'tile' }) } },
        { id: 'z2', side: -1, x0: 0, x1: 4000, z0: 0, z1: 2700, k: 'paint', col: '#c9b79a', th: 0, mount: 'surface', joint: 'none' }
      ];
      DUCT([[1000, -800], [1000, 800]], { d: 200 });
      addEnt({ type: 'door', host: w.id, t: 3000, w: 900, h: 2100, layer: 'Двери' });
      DUCT([[3000, -800], [3000, 800]], { z: 1500 });
      changed();
      ok(wallPasses(w).length === 1, 'a duct through the doorway makes no hole: ' + wallPasses(w).length);
      const T = bodyOf(w);
      ok(hits(T, [1000, -800, 2000], [1000, 800, 2000]) === 0, 'the hole goes through the wall, the tiles and the paint: ' + hits(T, [1000, -800, 2000], [1000, 800, 2000]));
      ok(hits(T, [1500, -800, 2000], [1500, 800, 2000]) >= 4, 'beside it the wall and its finish are whole');
    }

    /* ---- 8. the key of the 3D of the wall follows the passes; the specification of the passes is as before ---- */
    reset();
    {
      const w = WALL([0, 0], [6000, 0]);
      const k0 = JSON.stringify(XT.wall.k3(w));
      const d = DUCT([[2000, -800], [2000, 800]]);
      changed();
      const k1 = JSON.stringify(XT.wall.k3(w));
      ok(k0 !== k1, 'a duct through the wall changes the key of its 3D');
      d.pts[1] = P(2600, 800);
      changed();
      ok(JSON.stringify(XT.wall.k3(w)) !== k1, 'turning the duct rebuilds the wall');
      const R = penetrationRows(d);
      ok(R.some(r => /Алмазное бурение отверстия Ø180 мм, глубина 200 мм/.test(r.name)) && R.some(r => /Пена монтажная/.test(r.name)), 'rows of the pass: ' + JSON.stringify(R.map(r => r.name)));
    }

    /* ---- 9. mb.cuts: an oblique prism, cut at any distance (`whole`) ---- */
    {
      const mb = MB();
      const s = Math.SQRT1_2;
      mb.cuts([{ poly: passOutline(true, 50, 50), fr: { o: [500, 0, 500], u: [s, -s, 0], v: [0, 0, 1], n: [s, s, 0] }, t0: -400, t1: 400 }], { whole: true });
      mb.box(0, -100, 0, 1000, 100, 1000, '#cccccc');
      const ms = mb.meshes();
      ok(ms.length && ms.every(m => !m.lod), 'a `whole` cut leaves no near / far pair: ' + ms.map(m => m.lod || '-'));
      const T = [];
      for (const m of ms) for (let i = 0; i + 8 < m.pos.length; i += 9) T.push([[m.pos[i], m.pos[i + 1], m.pos[i + 2]], [m.pos[i + 3], m.pos[i + 4], m.pos[i + 5]], [m.pos[i + 6], m.pos[i + 7], m.pos[i + 8]]]);
      ok(hits(T, [200, -300, 500], [800, 300, 500]) === 0, 'the oblique cut goes through the box along its axis');
      ok(hits(T, [200, -300, 800], [800, 300, 800]) === 2, 'beside the cut the box is whole');
      // without `whole` the cut solid is the near one of a pair, as before
      const mb2 = MB();
      mb2.cuts([{ cyl: [500, 500], r: 50, a: 1, t0: -200, t1: 200 }]);
      mb2.box(0, -100, 0, 1000, 100, 1000, '#cccccc');
      ok(mb2.meshes().some(m => m.lod === 'n') && mb2.meshes().some(m => m.lod === 'f'), 'the usual cuts keep the near / far pair');
    }

    /* ---- 10. the triangles of a face with a hole: exact area, no flipped triangle, only the given vertices ---- */
    {
      let seed = 11;
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const ar = t => ((t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[1][1] - t[0][1]) * (t[2][0] - t[0][0])) / 2;
      let n = 0;
      for (let it = 0; it < 600; it++) {
        const W = 200 + rnd() * 6000,
          Hh = 200 + rnd() * 3000;
        const round = rnd() < 0.6;
        const rx = 5 + rnd() * Math.min(W, Hh) * 0.45,
          ry = round ? rx * (0.2 + rnd()) : 5 + rnd() * Math.min(W, Hh) * 0.45,
          sk = (rnd() - 0.5) * 1.5;
        let H = passOutline(round, 1, 1).map(q => [q[0] * rx + q[1] * ry * sk, q[1] * ry]);
        const xs = H.map(q => q[0]),
          ys = H.map(q => q[1]);
        const x0 = Math.min(...xs),
          x1 = Math.max(...xs),
          y0 = Math.min(...ys),
          y1 = Math.max(...ys);
        if (x1 - x0 > W - 4 || y1 - y0 > Hh - 4) continue;
        const cx = 1 - x0 + rnd() * (W - 2 - (x1 - x0)),
          cy = 1 - y0 + rnd() * (Hh - 2 - (y1 - y0));
        H = H.map(q => [q[0] + cx, q[1] + cy]);
        if (rnd() < 0.5) H.reverse();
        const T = passFaceTris([[0, 0], [W, 0], [W, Hh], [0, Hh]], H);
        let A = 0,
          ha = 0;
        for (const t of T) {
          ok(ar(t) > -1e-6, 'a flipped triangle on a face with a hole');
          A += ar(t);
        }
        for (let i = 0; i < H.length; i++) ha += (H[i][0] * H[(i + 1) % H.length][1] - H[(i + 1) % H.length][0] * H[i][1]) / 2;
        ok(Math.abs(A - (W * Hh - Math.abs(ha))) < 1e-6 * W * Hh, 'the area of a face with a hole');
        ok(T.length === 4 + H.length, 'no extra vertices on a face with a hole');
        n++;
      }
      ok(n > 400, 'cases of the face triangles: ' + n);
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 4).join(' | '));
  }
}, 0);
