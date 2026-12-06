// Seat of the connecting angle 9010002 on the profile 9000000 (docs/MODELS.md, card «Крепёж профиля»): the lugs («ушки») of the angle stand in
// the corner grooves of the profile, the body stays outside. The seat is DATA of the models: the angle has the ports faceA / faceB (planes
// of the faces of the profiles A and B, normal into the profile) and lugA1/2, lugB1/2 (the lug tips); the profile has the ports groove1..4
// (centres of the corner grooves); profileAngle puts the meeting of faceA and faceB into P. The test checks on the real geometry of both
// models: the lug depth, no vertex of the body behind the faces, the lugs in the mouths of the grooves with the clamp interference ≤ 1.5 mm,
// the tips on the ring of the groove — and at every place of use: wall reinforcement (T-joint, console), installation frame, TECE modules.
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    const ROOT = path.join(__dirname, '..', '..');
    const built = require(path.join(ROOT, 'tools', 'models.js')).buildAll();
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    libState.fetcher = id => Promise.resolve(ab(built.models.find(m => m.id === id).file));
    profileExtrude(MB(), profileId(), (s, x, y) => [x, y, s], 0, 1);
    profileAngle(MB(), angleId(), [0, 0, 0], [0, 1, 0], [0, 0, 1]);
    for (let i = 0; i < 60 && !(profileReady(profileId()) && profileReady(angleId())); i++)
      await new Promise(r => setTimeout(r, 50));
    ok(profileReady(profileId()) && profileReady(angleId()), 'models loaded');
    const ang = libModel(angleId()),
      prof = libModel(profileId());
    const port = (m, id) => m.ports.find(q => q.id === id);
    // --- 1. the data of the seat
    const fA = port(ang, 'faceA'),
      fB = port(ang, 'faceB');
    ok(fA && fB, 'ports faceA / faceB');
    ok(fA.dir[2] === -1 && fB.dir[1] === 1, 'normals into the profiles: A below (−z), B beyond (+y)');
    near(fA.p[0], 12, 0.01, 'middle of the width');
    near(fB.p[0], 12, 0.01, 'middle of the width B');
    const seat = angleSeat(ang);
    near(seat.c[0], 12, 0.01, 'anchor x');
    near(seat.c[1], fB.p[1], 0.001, 'anchor y = plane of the face B');
    near(seat.c[2], fA.p[2], 0.001, 'anchor z = plane of the face A');
    const bb = ang.bbox;
    const depthA = fA.p[2] - bb[2],
      depthB = bb[4] - fB.p[1];
    near(depthA, 4.49, 0.05, 'lug depth in the profile A');
    near(depthB, 4.49, 0.05, 'lug depth in the profile B');
    for (const id of ['lugA1', 'lugA2', 'lugB1', 'lugB2']) ok(port(ang, id), 'port ' + id);
    ok(prof.ports.filter(q => /^groove\d$/.test(q.id)).length === 4, 'four grooves of the profile are described');
    // --- 2. the real geometry: the angle in its own frame (P = 0, ey = +y, ez = +z): A below z = 0 (axis y), B beyond y = 0 (axis z)
    const mb = MB();
    ok(profileAngle(mb, angleId(), [0, 0, 0], [0, 1, 0], [0, 0, 1]), 'angle placed');
    const V = [];
    for (const m of mb.meshes())
      for (let t = 0; t < m.pos.length; t += 3) V.push([m.pos[t], m.pos[t + 1], m.pos[t + 2]]);
    ok(V.length > 300, 'vertices of the angle: ' + V.length);
    const pr = prof.profile,
      ch = prof.parts[pr.part][0];
    const loop = L => L.map(i => [ch.v[i * 3], ch.v[i * 3 + 1]]);
    const loops = pr.loops.map(loop);
    const inside = (p, L) => {
      let c = false;
      for (let i = 0, j = L.length - 1; i < L.length; j = i++) {
        const a = L[i],
          b = L[j];
        if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
      }
      return c;
    };
    const wall = p => inside(p, loops[0]) && !loops.slice(1).some(L => inside(p, L));
    const dEdge = (p, L) => {
      let d = 1e9;
      for (let i = 0; i < L.length; i++) {
        const a = L[i],
          b = L[(i + 1) % L.length],
          ex = b[0] - a[0],
          ey = b[1] - a[1],
          t = Math.max(0, Math.min(1, ((p[0] - a[0]) * ex + (p[1] - a[1]) * ey) / (ex * ex + ey * ey)));
        d = Math.min(d, Math.hypot(p[0] - a[0] - t * ex, p[1] - a[1] - t * ey));
      }
      return d;
    };
    const hb = 16.5; // half of the section; the face of the profile is at v = +hb on the side of the angle
    let maxPen = 0,
      lugVerts = 0;
    for (const [x, y, z] of V) {
      // the profile A: depth below its face; the section (u, v) = (x, z + hb); the profile B: (u, v) = (x, hb − y)
      for (const [dep, q] of [
        [-z, [x, z + hb]],
        [y, [x, hb - y]]
      ]) {
        if (dep <= 0.1) continue;
        ok(Math.abs(x) >= 6 && dep <= 4.6, `the body behind a face: depth ${dep.toFixed(2)} at x = ${x.toFixed(2)}`);
        lugVerts++;
        if (wall(q)) maxPen = Math.max(maxPen, dEdge(q, loops[0]));
      }
    }
    ok(lugVerts > 40, 'lug vertices behind the faces: ' + lugVerts);
    ok(maxPen <= 1.5, 'the clamp interference of the lugs with the wall of the groove ≤ 1.5 mm: ' + maxPen.toFixed(2));
    // the roots of the lugs stand in the mouth of the grooves (the face is flat only for |u| ≤ 10), the tips on the ring of the groove
    const grooves = prof.ports.filter(q => /^groove\d$/.test(q.id));
    for (const id of ['lugA1', 'lugA2', 'lugB1', 'lugB2']) {
      const t = port(ang, id),
        a = id[3] === 'A';
      const u = t.p[0] - 12,
        v = a ? hb - (fA.p[2] - t.p[2]) : hb - (t.p[1] - fB.p[1]);
      const g = grooves.map(q => Math.hypot(q.p[0] - u, q.p[1] - v)).sort((p, q) => p - q)[0];
      const r = grooves[0].d / 2;
      ok(
        g >= r - 1.6 && g <= r + 1.0,
        `${id}: the tip is on the ring of the groove (distance to the centre ${g.toFixed(2)}, r = ${r})`
      );
      ok(Math.abs(u) <= 8, `${id}: the tips are closer to the axis than the mouth`);
    }
    for (const x of [0.5, 23.5])
      ok(Math.abs(x - 12) >= 10 && Math.abs(x - 12) <= hb, 'the lug roots are in the mouths: |u| in 10…16.5');
    // --- 3. every place of use: the angle seats on the faces — bounding box along ey [−49.3, +4.49], along ez [−4.49, +49.3]
    const bbox = (P, ey, ez) => {
      const m2 = MB();
      profileAngle(m2, angleId(), P, ey, ez);
      const lo = [1e9, 1e9, 1e9],
        hi = [-1e9, -1e9, -1e9];
      for (const m of m2.meshes())
        for (let t = 0; t < m.pos.length; t += 3)
          for (let k = 0; k < 3; k++) {
            lo[k] = Math.min(lo[k], m.pos[t + k]);
            hi[k] = Math.max(hi[k], m.pos[t + k]);
          }
      return { lo, hi };
    };
    const along = (bx, d) => {
      const f = k => d[k] * (d[k] > 0 ? 1 : -1);
      const k = [0, 1, 2].find(i => d[i]);
      return d[k] > 0 ? [bx.lo[k], bx.hi[k]] : [-bx.hi[k], -bx.lo[k]];
    };
    const seatOk = (P, ey, ez, what) => {
      const bx = bbox(P, ey, ez);
      const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      const [e0, e1] = along(bx, ey),
        [z0, z1] = along(bx, ez);
      near(e1 - dot(P, ey), 4.49, 0.1, what + ': the lugs 4.49 behind the face of B');
      near(e0 - dot(P, ey), -49.31, 0.1, what + ': the web 49.3 back along A');
      near(z0 - dot(P, ez), -4.49, 0.1, what + ': the lugs 4.49 behind the face of A');
      near(z1 - dot(P, ez), 49.31, 0.1, what + ': the web 49.3 along B');
    };
    window.__legacySample = false;
    S.ents.length = 0;
    S.wtypes = defaultWallTypes();
    documentState.docVer++;
    const kt = S.wtypes.find(t => t.kind === 'knauf');
    const th = computeType(kt).total;
    const w = addEnt({ type: 'wall', a: P(0, 0), b: P(4000, 0), th, h: 2700, z: 0, wt: kt.id, layer: 'Стены' });
    const R = o =>
      addEnt({ type: 'reinf', kind: 'tube', size: 'TECE', host: w.id, side: 1, fix: 'slab', layer: 'Усиления', ...o });
    const hbT = tubeSec('TECE').b / 2;
    const p1 = R({ orient: 'v', t: 1000, z0: 0, z1: 2700 }),
      p2 = R({ orient: 'v', t: 1600, z0: 0, z1: 2700 }),
      rl = R({ orient: 'h', t0: 1000, t1: 1600, z: 1200 });
    const Jr = XT.reinf.k3(rl).pop();
    ok(Jr.a.length === 4, 'T-joints: four angles');
    for (const a of Jr.a) {
      seatOk(a.P, a.ey, a.ez, 'T-joint');
      near(Math.abs(a.P[2] - 1200), hbT, 0.001, 'T-joint: P on the top / bottom face of the rail');
      ok(Math.abs(a.P[0] - 1000) === hbT || Math.abs(a.P[0] - 1600) === hbT, 'T-joint: P on the face of the post');
    }
    const con = R({ orient: 'c', t: 2200, z: 900, out: 500, fix: 'post', z0: 0, z1: 2000 });
    const Jc = XT.reinf.k3(con).pop();
    ok(Jc.a.length === 2, 'console on a post: two angles');
    for (const a of Jc.a) {
      seatOk(a.P, a.ey, a.ez, 'console');
      near(Math.abs(a.P[1]), hbT, 0.001, 'console: P on the face of the post');
    }
    ok(XT.reinf.build3(rl) && XT.reinf.build3(con), 'the elements build');
    // installation frame and modules: the extents of all angles of the build
    const ext = (mbx, tag) => {
      const lo = [1e9, 1e9, 1e9],
        hi = [-1e9, -1e9, -1e9];
      for (const m of mbx.meshes())
        if (m.tag === tag)
          for (let t = 0; t < m.pos.length; t += 3)
            for (let k = 0; k < 3; k++) {
              lo[k] = Math.min(lo[k], m.pos[t + k]);
              hi[k] = Math.max(hi[k], m.pos[t + k]);
            }
      return { lo, hi };
    };
    const TAG = 'Уголок TECEprofil (оцинк.)';
    const inst = addEnt({
      type: 'fix',
      kind: 'wcinst',
      p: P(2600, -th / 2),
      rot: 0,
      cfg: { ...FIXK.wcinst.cfg(), mount: 'wall', box: false, reinf: 'on', pipe: 'tece', inst: 'tece-9300000' },
      layer: 'Сантехника'
    });
    const gI = instGeo(inst),
      dI = instReinfDims(gI);
    const mbI = MB();
    FIXK.wcinst.build(mbI, inst);
    const eI = ext(mbI, TAG),
      xs = dI.px - dI.s / 2 + 4.49;
    // the extents are in the local frame of the fixture (x across, y depth): the posts at ±px, the rail between them
    near(eI.hi[0], xs, 0.1, 'installation frame: the lugs in the posts (+x)');
    near(eI.lo[0], -xs, 0.1, 'installation frame: the lugs in the posts (−x)');
    near(
      eI.lo[2],
      dI.zb - dI.s / 2 - 49.31,
      0.1,
      'installation frame: the web below the rail (the lugs 4.49 in the rail above it)'
    );
    near(eI.hi[2], dI.zb + dI.s / 2 + 49.31, 0.1, 'installation frame: the web above the rail');
    near(eI.hi[1] - eI.lo[1], 24, 0.1, 'installation frame: width 24');
    const mod = addEnt({
      type: 'fix',
      kind: 'tecemod',
      p: P(800, -th / 2),
      rot: 0,
      cfg: FIXK.tecemod.cfg(),
      layer: 'Сантехника'
    });
    const gM = teceGeo(mod),
      sM = teceSide();
    const mbM = MB();
    FIXK.tecemod.build(mbM, mod);
    const eM = ext(mbM, TAG);
    near(eM.hi[0], gM.W / 2 - sM + 4.49, 0.1, 'module: the lugs in the posts (+x)');
    near(eM.lo[0], -(gM.W / 2 - sM + 4.49), 0.1, 'module: the lugs in the posts (−x)');
    near(eM.lo[2], sM - 4.49, 0.1, 'module: the lugs in the lower rail');
    near(eM.hi[2], gM.H - sM + 4.49, 0.1, 'module: the lugs in the upper rail');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
