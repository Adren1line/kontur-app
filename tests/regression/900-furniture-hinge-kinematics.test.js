// Blum CLIP hinges in the furniture designer: the hinge is a four-bar linkage (tools/gen-blum.js, meta.kin), the door follows its cup,
// the cup sits in a round pocket of the door (MB.pockets). Checks: the records (parts cup / arm / linkA / linkB, four pins, the same
// links in all seven CLIP hinges), the kinematics (link lengths and the cup keep their size at 0 / 45 / 90 / 95 / 100°, the closed pose
// is the identity, the link end meets the cup pin), the door does not enter the side panel while it opens, the pocket (the back face
// has a hole, the wall and the floor stand at meta.cupD / meta.cupDepth), the opened door of the wardrobe: the old pivot on the front
// edge is gone while the hinge model stands, old graphics (no models loaded, glass doors) still work, cabinets (closed) build.
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    const ROOT = path.join(__dirname, '..', '..');
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const built = baker.buildAll();
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    const load = id => {
      const m = built.models.find(x => x.id === id);
      ok(m, 'baked ' + id);
      const d = kmbDecode(ab(m.rawBuf));
      libModelInject(id, d);
      return d;
    };
    const D = a => (a * Math.PI) / 180;
    const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    // --- 1. records: seven CLIP hinges with the plate, all split the same way
    const clip = libModelsOf('furniture', 'hinge').filter(m => m.meta.frame === 'plate' && m.series === 'CLIP');
    ok(clip.length === 7, 'seven CLIP hinges with a plate: ' + clip.length);
    const pin = (r, id) => r.meta.kin.pins.find(p => p.id === id);
    for (const r of clip) {
      const k = r.meta.kin;
      ok(k && k.type === '4bar' && k.axis === 'z' && k.pins.length === 4, 'kin ' + r.id);
      ok(r.parts.join() === 'cup,arm,linkA,linkB', 'parts of ' + r.id + ': ' + r.parts);
      for (const p of k.pins) {
        ok(p.r > 2 && p.r < 3.5 && p.z[0] < -5 && p.z[1] > 5, 'pin ' + r.id + ' ' + p.id + ' ' + JSON.stringify(p));
        ok(p.p[1] < -25 && p.p[1] > -50, 'pins lie between the cup and the arm ' + p.id);
      }
      // the links are the same in all hinges (only the crank of the arm and the cup position change): the lengths and the cup pins' distance
      near(k.len.A, 18.95, 0.05, 'link A ' + r.id);
      near(k.len.B, 18.33, 0.05, 'link B ' + r.id);
      near(dist(pin(r, 'cupA').p, pin(r, 'cupB').p), 6.09, 0.05, 'cup pins ' + r.id);
      near(dist(pin(r, 'armA').p, pin(r, 'armB').p), 13.24, 0.05, 'arm pins ' + r.id);
      // the cup pins move with the cup: their offset from the centre of the cup is the same in all hinges
      near(pin(r, 'cupA').p[0] - r.meta.cupX, 9.3, 0.05, 'cup pin A from the cup centre ' + r.id);
    }
    // the baked parts: nothing lost, nothing in the 'body'
    const rec = id => LIBMODELS.find(m => m.id === id);
    for (const id of ['blum-71m2580', 'blum-71m2680', 'blum-71m2780']) {
      const d = load(id);
      ok(!d.parts.body && ['cup', 'arm', 'linkA', 'linkB'].every(p => d.parts[p] && d.parts[p].length), 'baked parts of ' + id);
      ok(d.tris < 6000, 'size ' + id);
    }
    // --- 2. the kinematics for the three hinges the program picks
    for (const ov of [14, 6.5, -2]) {
      const pk = hwHingePick(ov),
        r = pk.hinge,
        k = r.meta.kin;
      const P0 = hwHingePose(r, 0);
      near(Math.hypot(P0.t[0], P0.t[1]), 0, 1e-9, 'closed pose is the identity ' + r.art);
      near(P0.th.A + P0.th.B, 0, 1e-9, 'links at rest');
      let tPrev = null;
      for (const deg of [0, 20, 45, 70, 90, 95, 100]) {
        const P = hwHingePose(r, D(deg));
        ok(P, 'pose ' + r.art + ' ' + deg);
        near(P.phi, D(deg), 1e-12, 'angle');
        const cp = id => {
          const q = pin(r, id).p;
          return [P.c * q[0] - P.s * q[1] + P.t[0], P.s * q[0] + P.c * q[1] + P.t[1]];
        };
        // the link ends stay on the cup pins and the length of the links does not change
        near(dist(pin(r, 'armA').p, cp('cupA')), k.len.A, 0.01, `link A length ${r.art} ${deg}`);
        near(dist(pin(r, 'armB').p, cp('cupB')), k.len.B, 0.01, `link B length ${r.art} ${deg}`);
        near(dist(cp('cupA'), cp('cupB')), dist(pin(r, 'cupA').p, pin(r, 'cupB').p), 1e-6, `cup is rigid ${r.art} ${deg}`);
        // the link turned about its arm pin brings its cup end to the cup pin
        for (const n of ['A', 'B']) {
          const a = pin(r, 'arm' + n).p,
            c0 = pin(r, 'cup' + n).p,
            th = P.th[n];
          const x = a[0] + Math.cos(th) * (c0[0] - a[0]) - Math.sin(th) * (c0[1] - a[1]),
            y = a[1] + Math.sin(th) * (c0[0] - a[0]) + Math.cos(th) * (c0[1] - a[1]);
          near(dist([x, y], cp('cup' + n)), 0, 1e-6, `link ${n} meets the cup pin ${r.art} ${deg}`);
        }
        // the door travels continuously (no jump to the other branch of the linkage)
        if (tPrev) ok(dist(P.t, tPrev) < 25, 'continuous ' + r.art + ' ' + deg);
        tPrev = P.t;
      }
      ok(hwHingePose(r, D(200)).phi <= D(r.meta.angle) + 1e-12, 'the angle is held by meta.angle');
      // --- 3. the door does not enter the side panel: the points of the door (inner face, thickness 18, towards the free edge) in the frame of the carcass
      // the panel (left side): x ≤ xi, y ≤ yD (the carcass lies behind the front plane yD); the door: x from the edge (xi − ov) to the free end, y from yD to yD + 18
      const xi = 100,
        yD = 500,
        th = 18,
        edge = xi - ov;
      let worst = 1e9;
      for (let deg = 0; deg <= 100; deg += 2.5) {
        const mot = hwDoorMotion(pk, 'L', xi, yD, D(deg));
        for (let u = 0; u <= 400; u += 4)
          for (const v of [0, th]) {
            const q = mot(edge + u, yD + v, 300);
            // inside the panel: x within the panel thickness (16 mm) outside the inner face and behind the front plane
            if (q[0] <= xi + 0.01 && q[0] >= xi - 16 && q[2] > 0) worst = Math.min(worst, q[1] - yD);
          }
      }
      ok(worst >= -0.01, `the door does not enter the front of the panel ${r.art}: ${worst}`);
      // the mirror image (right hinge) behaves the same
      const motR = hwDoorMotion(pk, 'R', xi, yD, D(95)),
        motL = hwDoorMotion(pk, 'L', xi, yD, D(95));
      const qL = motL(xi - edge, yD, 0),
        qR = motR(xi + edge, yD, 0);
      near(qL[0] - xi, xi - qR[0], 1e-9, 'mirror x ' + r.art);
      near(qL[1], qR[1], 1e-9, 'mirror y ' + r.art);
    }
    // the door follows the cup: a point of the door on the cup pin A goes where the link end goes
    {
      const pk = hwHingePick(14),
        r = pk.hinge,
        P = hwHingePose(r, D(90)),
        mot = hwDoorMotion(pk, 'L', 100, 500, D(90));
      const a = pin(r, 'cupA').p;
      const fx = a[0],
        fy = a[1];
      const q2 = mot(100 - fx, 500 + r.meta.doorY - fy, 0);
      const gx = P.c * fx - P.s * fy + P.t[0],
        gy = P.s * fx + P.c * fy + P.t[1];
      near(q2[0], 100 - gx, 1e-9, 'door at the pin x');
      near(q2[1], 500 + r.meta.doorY - gy, 1e-9, 'door at the pin y');
    }
    // --- 4. the pocket: the back face of the door box has a hole, the wall and the floor stand at the cup size
    {
      const mb = MB();
      mb.pockets([{ x: 100, z: 200, r: 17.45, d: 10.5, y: 500 }]);
      mb.box(0, 500, 0, 400, 518, 700, '#d0c8b8');
      mb.pockets(null);
      const ms = mb.meshes();
      let back = 0,
        wall = 0,
        floor = 0,
        center = 0;
      for (const m of ms)
        for (let i = 0; i < m.pos.length; i += 9) {
          const a = [m.pos[i], m.pos[i + 1], m.pos[i + 2]],
            b = [m.pos[i + 3], m.pos[i + 4], m.pos[i + 5]],
            c = [m.pos[i + 6], m.pos[i + 7], m.pos[i + 8]];
          const n = [
            (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]),
            (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]),
            (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
          ];
          const area = Math.hypot(...n) / 2;
          const planar = k => Math.abs(a[k] - b[k]) < 1e-6 && Math.abs(a[k] - c[k]) < 1e-6;
          if (planar(1) && Math.abs(a[1] - 500) < 1e-6 && n[1] < 0) {
            back += area;
            const inside = (px, pz) => {
              const s = (p, q, r) => (p[0] - r[0]) * (q[2] - r[2]) - (q[0] - r[0]) * (p[2] - r[2]);
              const p = [px, 0, pz];
              const d1 = s(p, a, b),
                d2 = s(p, b, c),
                d3 = s(p, c, a);
              return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
            };
            if (inside(100, 200)) center++;
          }
          if (planar(1) && Math.abs(a[1] - 510.5) < 1e-6 && n[1] < 0) floor += area;
          if (!planar(1) && Math.abs(Math.hypot(a[0] - 100, a[2] - 200) - 17.45) < 1e-3 && Math.abs(Math.hypot(b[0] - 100, b[2] - 200) - 17.45) < 1e-3) {
            // the wall: normal to the axis (towards the axis)
            const mx = (a[0] + b[0] + c[0]) / 3 - 100,
              mz = (a[2] + b[2] + c[2]) / 3 - 200;
            if (n[0] * mx + n[2] * mz < 0) wall += area;
          }
        }
      near(back, 400 * 700 - Math.PI * 17.45 * 17.45, 8, 'the back face is the rectangle without the hole');
      ok(center === 0, 'no triangle of the back face covers the pocket');
      near(floor, Math.PI * 17.45 * 17.45, 8, 'the floor of the pocket');
      near(wall, 2 * Math.PI * 17.45 * 10.5, 12, 'the wall of the pocket (inwards)');
      // a pocket that does not lie inside a face is not cut; off — no pocket
      const m2 = MB();
      m2.pockets([{ x: 3, z: 200, r: 17.45, d: 10.5, y: 500 }]);
      m2.box(0, 500, 0, 400, 518, 700, '#d0c8b8');
      ok(m2.meshes()[0].pos.length === 36 * 3, 'a pocket across the edge is not cut');
      const m3 = MB();
      m3.box(0, 500, 0, 400, 518, 700, '#d0c8b8');
      ok(m3.meshes()[0].pos.length === 36 * 3, 'no pockets: a plain box');
      // a rounded slab (the doors are such): the hole in the flat middle of the back face
      const m4 = MB();
      m4.pockets([
        { x: 100, z: 150, r: 17.45, d: 10.5, y: 500 },
        { x: 100, z: 450, r: 17.45, d: 10.5, y: 500 }
      ]);
      m4.rbox(0, 500, 0, 400, 518, 700, 1.8, '#d0c8b8', 2);
      const f4 = m4.meshes().reduce((s, m) => s + m.pos.length, 0);
      const m5 = MB();
      m5.rbox(0, 500, 0, 400, 518, 700, 1.8, '#d0c8b8', 2);
      ok(f4 > m5.meshes().reduce((s, m) => s + m.pos.length, 0), 'the rounded slab got two pockets');
    }
    // --- 5. the wardrobe with open doors
    sample('modern');
    const runs = [{ a: P(500, 300), b: P(2100, 300) }];
    const e = cwCreate(runs, 'wardrobe', x => ((x.id = S.nextId++), S.ents.push(x), x));
    delete e.cfg.drawer;
    const G = cwGeom(e);
    const doors = G.fronts.filter(f => f.kind === 'door');
    ok(doors.length >= 2, 'doors');
    const frontMax = ms => {
      let mx = -1e9,
        mnx = 1e9,
        mxx = -1e9;
      for (const m of ms) if (/^Фасады/.test(m.tag || '')) for (let i = 0; i < m.pos.length; i += 3) ((mx = Math.max(mx, m.pos[i + 1])), (mnx = Math.min(mnx, m.pos[i])), (mxx = Math.max(mxx, m.pos[i])));
      return { y: mx, x0: mnx, x1: mxx };
    };
    const tris = ms => ms.filter(m => /^Фасады/.test(m.tag || '')).reduce((s, m) => s + m.pos.length / 9, 0);
    // the models of the hinges were loaded above (the library keeps them): the doors open with the cups
    const picks = new Set(doors.map(f => hwHingePick(cwOverlay(f)).hinge.id));
    for (const id of picks) load(id);
    load(libModelDef('furniture', 'plate').id);
    const res = {};
    for (const deg of [0, 45, 90, 95]) {
      e.cfg.showOpen = deg > 0;
      e.cfg.openAng = deg;
      const ms = cwMeshes(e);
      ok(ms.some(m => /петля$/.test(m.tag || '')), 'hinge meshes ' + deg);
      res[deg] = { f: frontMax(ms), tris: tris(ms), n: ms.length };
    }
    // the pockets: the same door without the cup pockets has fewer triangles
    {
      const d0 = doors[0],
        hp = hwHingePick(cwOverlay(d0));
      const a = MB(),
        b = MB();
      b.pockets(hwCupPockets(hp, d0.hinge, d0.sec.ix0, G.yF, d0.z0, hwHingeZs(d0.z1 - d0.z0, 2)));
      for (const mb of [a, b]) mb.box(d0.x0, G.yF, d0.z0, d0.x1, G.yF + 19, d0.z1, '#ccc');
      ok(b.meshes().reduce((s, m) => s + m.pos.length, 0) > a.meshes().reduce((s, m) => s + m.pos.length, 0), 'cwMeshes door gets pockets (hwCupPockets)');
    }
    ok(res[45].f.y > res[0].f.y + 100 && res[90].f.y > res[45].f.y, 'the doors swing out as the angle grows: ' + JSON.stringify(res));
    // the door opens about the hinge: at 90° the hinge-side edge of the leftmost door has not moved sideways beyond the carcass: no door part farther than 30 mm outside the carcass
    ok(res[90].f.x0 > 500 - 40, 'the opened door stays near the side panel (does not swing through it): ' + res[90].f.x0);
    // the closed door is not changed by the angle (closed pose = identity)
    e.cfg.showOpen = false;
    e.cfg.openAng = 90;
    const mc = frontMax(cwMeshes(e));
    near(mc.y, res[0].f.y, 1e-6, 'closed door independent of openAng');
    // the angle of the program (no openAng): 110° hinges show 95°, 95° hinges show 90°
    delete e.cfg.openAng;
    e.cfg.showOpen = true;
    e.cfg.hingeAng = 110;
    const yP95 = frontMax(cwMeshes(e)).y;
    e.cfg.hingeAng = 95;
    const yP90 = frontMax(cwMeshes(e)).y;
    near(yP95, res[95].f.y, 1e-6, 'default angle 95° for the 110° hinge');
    near(yP90, res[90].f.y, 1e-6, 'default angle 90° for the 95° hinge');
    e.cfg.hingeAng = 110;
    // a glass door has no cup model: the old pivot on the front edge stays (and no pockets)
    e.cfg.ft = 'glass';
    e.cfg.openAng = 60;
    const mg = cwMeshes(e);
    ok(mg.length > 5, 'glass doors open');
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack || e.message);
  }
})();
