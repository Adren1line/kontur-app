// The overflow tube of the bath siphon Viega Multiplex (mx1): the cover of the overflow stands at the overflow point of the bath, the siphon under the drain, and between them the sleeve of the model
// (part `pipe`) and a corrugated hose of the radius of the model (meta.ovf.r) run; the ends of the tube agree with the ports read off the geometry (±1 mm) for the rectangular, corner and asymmetric baths of
// several sizes; the hose does not enter the bowl and does not pierce its wall; the port of the bath, the bill of materials and the free-standing bath stay.
(async () => {
  try {
    const path = require('path'),
      fs = require('fs');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    await new Promise(r => setTimeout(r, 500));
    const ROOT = path.join(__dirname, '..', '..');
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    const load = id => {
      const x = baker.findModels(path.join(ROOT, 'models', 'src')).find(k => k.json.id === id);
      ok(x, 'no source of ' + id);
      libModelInject(id, kmbDecode(ab(baker.buildModel(x.dir, x.json).kmb)));
    };
    const layer = ensureLayer('Сантехника');
    const mk = (kind, cfg, p = P(300, 300), z = 0) =>
      addEnt({ type: 'fix', kind, p, rot: 0, z, cfg: { ...FIXK[kind].cfg(), ...cfg }, layer });
    const build = e => {
      const mb = MB(xfLocal(e, e.z || 0));
      FIXK[e.kind].build(mb, e);
      // the meshes are in the world frame: bring x and y to the frame of the fixture (unrotated: local y is the world -y)
      return mb.meshes().map(m => {
        const pos = Float32Array.from(m.pos);
        for (let i = 0; i < pos.length; i += 3) {
          pos[i] -= e.p.x;
          pos[i + 1] = e.p.y - pos[i + 1]; // local y runs out of the wall: the world -y
        }
        return { tag: m.tag, pos };
      });
    };
    const ext = (ms, f = () => true) => {
      const lo = [1e9, 1e9, 1e9],
        hi = [-1e9, -1e9, -1e9];
      for (const m of ms.filter(f))
        for (let i = 0; i < m.pos.length; i += 3)
          for (let k = 0; k < 3; k++) {
            lo[k] = Math.min(lo[k], m.pos[i + k]);
            hi[k] = Math.max(hi[k], m.pos[i + k]);
          }
      return { lo, hi };
    };
    const tagged = (ms, re) => ms.filter(m => re.test(m.tag || ''));
    load('viega-multiplex');
    const rec = libModelInfo('viega-multiplex'),
      ov = rec.meta.ovf;
    ok(
      ov && ov.r > 14 && ov.r < 18 && ov.sif && ov.stub && ov.head,
      'the record carries the ports of the overflow tube'
    );
    // geometry helpers (triangle soups): the segment against the triangles, the ray against the triangles
    const tris = ms => {
      const out = [];
      for (const m of ms) for (let i = 0; i < m.pos.length; i += 9) out.push(Array.from(m.pos.subarray(i, i + 9)));
      return out;
    };
    const hit = (o, d, t, maxT) => {
      // Moeller-Trumbore: the parameter along d of the hit with the triangle t (or -1)
      const e1 = [t[3] - t[0], t[4] - t[1], t[5] - t[2]],
        e2 = [t[6] - t[0], t[7] - t[1], t[8] - t[2]];
      const p = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]];
      const det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2];
      if (Math.abs(det) < 1e-12) return -1;
      const s = [o[0] - t[0], o[1] - t[1], o[2] - t[2]],
        u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) / det;
      if (u < 0 || u > 1) return -1;
      const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]],
        v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det;
      if (v < 0 || u + v > 1) return -1;
      const k = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det;
      return k > 1e-6 && k <= maxT ? k : -1;
    };
    const hits = (T, o, d) => T.reduce((n, t) => n + (hit(o, d, t, 1e9) > 0 ? 1 : 0), 0);
    // the middle of the box of the vertices of the meshes on a plane axis = c, within the radius R of the point A (the section of a tube)
    const ring = (ms, ax, c, A, R, tol = 0.6) => {
      const lo = [1e9, 1e9, 1e9],
        hi = [-1e9, -1e9, -1e9];
      let n = 0;
      for (const m of ms)
        for (let i = 0; i < m.pos.length; i += 3) {
          const p = [m.pos[i], m.pos[i + 1], m.pos[i + 2]];
          if (Math.abs(p[ax] - c) > tol || Math.hypot(p[0] - A[0], p[1] - A[1], p[2] - A[2]) > R) continue;
          n++;
          for (let k = 0; k < 3; k++) {
            lo[k] = Math.min(lo[k], p[k]);
            hi[k] = Math.max(hi[k], p[k]);
          }
        }
      return n ? lo.map((v, k) => (v + hi[k]) / 2) : null;
    };
    const SH = [
      ['rect 1700x750', { type: 'built', w: 1700, d: 750, h: 600 }],
      ['rect 1500x700', { type: 'built', w: 1500, d: 700, h: 600 }],
      ['rect 1800x800', { type: 'built', w: 1800, d: 800, h: 620 }],
      ['corner 1500', { type: 'built', shape: 'corner', w: 1500, d: 1500, h: 600 }],
      ['corner 1400', { type: 'built', shape: 'corner', w: 1400, d: 1400, h: 620 }],
      ['asymL 1700x800', { type: 'built', shape: 'asymL', w: 1700, d: 800, h: 600 }],
      ['asymR 1600x750', { type: 'built', shape: 'asymR', w: 1600, d: 750, h: 610 }]
    ];
    const routes = new Set();
    for (const [nm, cfg] of SH) {
      const bt = mk('bath', cfg, P(300, 2200));
      const c = bt.cfg,
        D = bathDrain(c),
        zb = c.h - bathDep(c),
        zo = c.h - 95,
        box = [-c.w / 2, c.w / 2, 0, c.d];
      const pts = bathSiphonPorts(D, zb, zo, box);
      ok(pts, nm + ': the ports');
      const msb = build(bt);
      const sl = tagged(msb, /Multiplex: труба перелива/),
        hs = tagged(msb, /^Труба перелива/),
        hd = tagged(msb, /накладка перелива/),
        sf = tagged(msb, /Multiplex: корпус/);
      ok(sl.length && hs.length && hd.length && sf.length, nm + ': siphon, sleeve, hose and cover are drawn');
      ok(!tagged(msb, /Слив-перелив/).length, nm + ': the old drain cylinders are gone');
      near(pts.r, ov.r, 0.01, nm + ': the radius of the hose is the radius of the model');
      const ax = Math.abs(pts.u[0]) > 0.5 ? 0 : 1,
        bx = 1 - ax;
      // the chain siphon -> sleeve -> hose -> cover is unbroken: every joint within 1 mm of its port
      // 1. the mouth of the siphon S (the middle of the section of its socket)
      const sm = ring(sf, ax, pts.S[ax], pts.S, ov.r + 10, 0.6);
      ok(sm, nm + ': the mouth of the siphon is at S');
      for (const k of [bx, 2]) near(sm[k], pts.S[k], 1, nm + ': the mouth of the siphon, axis ' + k);
      // 2. the sleeve sits in the mouth: its start section is at S, its end section at E
      const r0 = ring(sl, ax, pts.S[ax], pts.S, ov.r + 3, 0.6);
      ok(r0, nm + ': the sleeve starts in the mouth of the siphon (no gap)');
      for (const k of [bx, 2]) near(r0[k], pts.S[k], 1, nm + ': the start of the sleeve, axis ' + k);
      const r1 = ring(sl, ax, pts.E[ax], pts.E, ov.r + 3, 0.6);
      ok(r1, nm + ': the sleeve ends at E');
      for (const k of [bx, 2]) near(r1[k], pts.E[k], 1, nm + ': the end of the sleeve, axis ' + k);
      near(
        Math.abs(pts.E[ax] - pts.S[ax]),
        Math.abs(ov.stub[0] - ov.sif[0]),
        0.1,
        nm + ': the sleeve is as long as in the model'
      );
      // 3. the hose starts at E (the section of the hose at the end of the sleeve) and ends at the mouth of the cover H
      const he = ring(hs, ax, pts.E[ax], pts.E, ov.r + 3, 1.2);
      ok(he, nm + ': the hose starts at the end of the sleeve');
      for (const k of [bx, 2]) near(he[k], pts.E[k], 1, nm + ': the start of the hose, axis ' + k);
      const hh = ring(hs, 2, pts.H[2], pts.H, ov.r + 3, 1.2);
      ok(hh, nm + ': the hose ends at the mouth of the cover');
      for (let k = 0; k < 2; k++) near(hh[k], pts.H[k], 1, nm + ': the end of the hose, axis ' + k);
      // 4. the lowest ring of the cover
      const hz = ext(hd).lo[2];
      const hm = ring(hd, 2, hz, pts.H, ov.r + 12, 1.2);
      near(hz, pts.H[2], 1, nm + ': the mouth of the cover is at H (z)');
      for (let k = 0; k < 2; k++) near(hm[k], pts.H[k], 1.5, nm + ': the mouth of the cover (' + k + ')');
      // the whole kit is inside the box of the bath (the walls of the bath, the floor, the rim), tolerance 0
      for (const [what, ms] of [
        ['siphon', sf],
        ['sleeve', sl],
        ['hose', hs],
        ['cover', hd]
      ]) {
        const e = ext(ms);
        ok(
          e.lo[0] >= box[0] - 0.01 && e.hi[0] <= box[1] + 0.01 && e.lo[1] >= box[2] - 0.01 && e.hi[1] <= box[3] + 0.01,
          nm +
            ': the ' +
            what +
            ' is inside the box of the bath: ' +
            e.lo.map(Math.round) +
            ' .. ' +
            e.hi.map(Math.round)
        );
        ok(e.lo[2] >= 0 && e.hi[2] <= c.h, nm + ': the ' + what + ' is between the floor and the rim');
      }
      // the hose is not in the cavity of the bowl (a point of the cavity: the bowl is hit in the four horizontal directions), but near the cover, which sits in the wall
      const bowl = tris(tagged(msb, /^Ванна/));
      ok(bowl.length > 50, nm + ': the bowl is found');
      const inCav = o =>
        o[2] > zb + 60 &&
        [
          [1, 0, 0],
          [-1, 0, 0],
          [0, 1, 0],
          [0, -1, 0]
        ].every(d => hits(bowl, o, d) > 0);
      ok(inCav([D.x, D.y, zb + 150]), nm + ': the test finds the cavity of the bowl (above the drain)');
      const nearH = o => Math.hypot(o[0] - pts.H[0], o[1] - pts.H[1], o[2] - pts.H[2]) < 140;
      const path = roundPath(pts.route, pts.R).pts;
      let n = 0;
      for (let i = 0; i + 1 < path.length; i++) {
        const a = path[i],
          b = path[i + 1],
          L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        if (L < 1e-6) continue;
        const d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L, (b[2] - a[2]) / L];
        for (let t = 0; t <= L; t += 25) {
          const o = [a[0] + d[0] * t, a[1] + d[1] * t, a[2] + d[2] * t];
          ok(!inCav(o) || nearH(o), nm + ': the hose is inside the bowl at ' + o.map(v => Math.round(v)));
          n++;
        }
      }
      ok(n > 8, nm + ': the points of the hose are checked (' + n + ')');
      // the cover is on the wall: the wall is within 25 mm behind the middle of the cover
      const wl = bowl.map(t => hit([pts.H[0], pts.H[1], pts.H[2] + 109], [-pts.sw, 0, 0], t, 1e9)).filter(k => k > 0);
      ok(wl.length && Math.min(...wl) < 25, nm + ': the cover is on the wall of the bowl (' + wl.map(Math.round) + ')');
      routes.add(JSON.stringify(pts.route.map(p => p.map(v => Math.round(v)))));
      ok(FIXK.bath.ports(bt)[0].z === bathOutZ(c), nm + ': the port of the bath is on its place');
      console.log(nm, 'turn', pts.th, 'u', pts.u.map(v => +v.toFixed(1)).join());
      bt.deleted = true;
    }
    ok(routes.size >= 5, 'the routes of the hose differ with the shape and the size: ' + routes.size);
    // the port and the bill of materials are the same as without the model; a free-standing bath keeps its disk
    const b2 = mk('bath', { type: 'built', w: 1700, d: 750, h: 600 }, P(300, 2800));
    const spec1 = JSON.stringify(FIXK.bath.spec(b2)),
      pr1 = JSON.stringify(FIXK.bath.ports(b2));
    documentState.docVer++;
    build(b2);
    ok(
      JSON.stringify(FIXK.bath.spec(b2)) === spec1 && JSON.stringify(FIXK.bath.ports(b2)) === pr1,
      'ports and bill of materials do not change'
    );
    b2.deleted = true;
    const fb = mk('bath', { type: 'free', w: 1700, d: 750, h: 600 }, P(300, 3200));
    const mf = build(fb);
    ok(
      !tagged(mf, /Multiplex|^Труба перелива/).length && tagged(mf, /Слив-перелив/).length,
      'free-standing bath: the disk of the drain, no kit'
    );
    fb.deleted = true;
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack || e.message);
  }
})();
