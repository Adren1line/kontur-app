// Holders of the conduits and of the PPR / PE pipes drawn by the library models (cl1; tools/sc-clips.py): the sizes against the tables of the program (the owner's
// drawings), the seat (no gap, no overlap with the pipe, the lips over the axis), the locks of a row (no overlap, the tenon in the groove), the place of the model in the
// scene (the base on the surface, turned and not mirrored), the pitch and the axis height, a pair of an old project, the rows of the specification with and without models.
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    const ROOT = path.join(__dirname, '..', '..');
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const list = baker.findModels(path.join(ROOT, 'models', 'src')).filter(m => /^(gclip|pclip)$/.test(m.json.type));
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    const M = {};
    for (const { dir, json } of list) M[json.id] = { meta: json.meta, m: kmbDecode(ab(baker.buildModel(dir, json).kmb)) };
    ok(Object.keys(M).length === 26, 'models: ' + Object.keys(M).length);
    /** Triangles of the parts: [[a, b, c]]. */
    const tris = (id, parts = ['body']) => {
      const out = [];
      for (const p of parts)
        for (const c of M[id].m.parts[p] || [])
          for (let t = 0; t < c.i.length; t += 3)
            out.push([0, 1, 2].map(k => [0, 1, 2].map(q => c.v[c.i[t + k] * 3 + q])));
      return out;
    };
    const box = T => {
      const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
      for (const t of T)
        for (const p of t)
          for (let k = 0; k < 3; k++) {
            b[k] = Math.min(b[k], p[k]);
            b[k + 3] = Math.max(b[k + 3], p[k]);
          }
      return b;
    };
    /** Is the point inside the closed mesh (the parity of a slanted ray). */
    const inside = (T, p) => {
      const d = [0.123457, 0.98313, 0.13427];
      let n = 0;
      for (const [a, b, c] of T) {
        const e1 = b.map((v, i) => v - a[i]),
          e2 = c.map((v, i) => v - a[i]);
        const h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]];
        const det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
        if (Math.abs(det) < 1e-12) continue;
        const s = p.map((v, i) => v - a[i]),
          u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / det;
        if (u < 0 || u > 1) continue;
        const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]];
        const v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det;
        if (v < 0 || u + v > 1) continue;
        if ((e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det > 1e-9) n++;
      }
      return n % 2 === 1;
    };
    /** Distance from the axis (x0, z0) of the pipe to the segments of the triangles in the plane X–Z: the least one. */
    const minR = (T, x0, z0) => {
      let r = 1e9;
      for (const t of T)
        for (let k = 0; k < 3; k++) {
          const a = t[k],
            b = t[(k + 1) % 3],
            dx = b[0] - a[0],
            dz = b[2] - a[2],
            l = dx * dx + dz * dz;
          const s = l < 1e-12 ? 0 : Math.max(0, Math.min(1, ((x0 - a[0]) * dx + (z0 - a[2]) * dz) / l));
          r = Math.min(r, Math.hypot(a[0] + dx * s - x0, a[2] + dz * s - z0));
        }
      return r;
    };
    /** The clearance of the lock of two bodies side by side: no vertex of one lies inside the other (points in the zone of the border, a little shrunk). */
    const apart = (A, B, shift, zone, m) => {
      const B2 = B.map(t => t.map(p => [p[0] + shift, p[1], p[2]]));
      let n = 0;
      const seen = new Set();
      for (const [P, Q] of [
        [A, B2],
        [B2, A]
      ])
        for (const t of P) {
          // the vertices moved a little into their own triangle and off the exact border
          const c = [0, 1, 2].map(k => (t[0][k] + t[1][k] + t[2][k]) / 3);
          for (const p of [c, ...t.map(v => v.map((x, k) => x + (c[k] - x) * 0.02))]) {
            const k = p.map(v => v.toFixed(2)).join();
            if (Math.abs(p[0] - zone) > 3.5 || seen.has(k)) continue;
            seen.add(k);
            n++;
            // the bases touch face to face: a point on the common face is not an overlap
            if (inside(Q, p) && inside(Q, [p[0] - 0.12, p[1], p[2]]) && inside(Q, [p[0] + 0.12, p[1], p[2]])) throw new Error(`${m}: bodies overlap at ${p.map(v => v.toFixed(2))}`);
          }
        }
      ok(n > 40, m + ': points of the lock ' + n);
    };

    // ---- 1. the clip of the conduit
    for (const g of [16, 20, 25, 32]) {
      const id = 'gclip-' + g,
        K = clipSize(g),
        T = tris(id),
        b = box(T);
      near(b[5], K.A, 0.06, 'A Ø' + g);
      near(b[2], 0, 0.03, 'the base at zero Ø' + g);
      near(b[3] - b[0], K.B + 2 * 2.4, 0.15, 'B and the two tenons Ø' + g);
      near(b[4] - b[1], K.C, 0.3, 'C (the size mark 0.25 proud) Ø' + g);
      near(M[id].meta.axis, K.H + g / 2, 1e-6, 'axis Ø' + g);
      near(minR(T, 0, K.H + g / 2), g / 2, 0.06, 'the conduit lies in the seat, no gap, no overlap Ø' + g);
      ok(T.length + tris(id, ['screw']).length <= 1500, 'triangles Ø' + g + ': ' + T.length);
      // the lips: the mouth is narrower than the conduit, over the axis
      let mouth = 1e9;
      for (const t of T) for (const p of t) if (p[2] > K.H + g / 2 + 1) mouth = Math.min(mouth, Math.abs(p[0]));
      ok(2 * mouth < 0.92 * g && 2 * mouth > 0.75 * g, `mouth ${2 * mouth} Ø${g}`);
      // the hole 5 × 10 goes through
      for (const [x, y] of [
        [0, 0],
        [4.8, 0],
        [-4.8, 0],
        [2.4, 2.4]
      ])
        ok(!inside(T, [x, y, 1]), `the hole at ${x}, ${y} Ø${g}`);
      ok(inside(T, [5.3, 0, 1]) && inside(T, [0, 2.8, 1]), 'the material round the hole Ø' + g);
      // the head of the screw stands on the floor of the pocket, under the conduit
      const s = box(tris(id, ['screw']));
      near(s[2], K.H - 4.5, 0.06, 'the screw on the floor of the pocket');
      ok(s[5] < K.H && !tris(id, ['screw']).flat().some(p => inside(T, [p[0] * 0.98, p[1] * 0.98, p[2] + 0.05])), 'the screw is free of the body Ø' + g);
      // a row: the pitch B, the tenons in the grooves
      apart(T, T, K.B, K.B / 2, 'row Ø' + g);
    }
    apart(tris('gclip-20'), tris('gclip-16'), 24, 13, 'row 20 + 16');
    apart(tris('gclip-32'), tris('gclip-25'), 37.5, 22, 'row 32 + 25');

    // ---- 2. the PPR clips
    for (const d of [20, 25, 32, 40, 50]) {
      const id = 'pclip-ppr-' + d,
        c = PPR_CLIP.single[d],
        T = tris(id),
        b = box(T);
      near(b[5], c.H, 0.06, 'L1 Ø' + d);
      near(b[3], c.L / 2 + 0.8, 0.1, 'the lock on L / 2 Ø' + d);
      near(M[id].meta.axis, c.a, 1e-6, 'L2 Ø' + d);
      const r = minR(T, 0, c.a);
      ok(r >= d / 2 - 0.05 && r <= d / 2 + 0.1, `the catches touch the pipe Ø${d}: ${r}`);
      near(minR(T.filter(t => t.every(p => p[2] < c.a - 2)), 0, c.a), d / 2 + 0.25, 0.08, 'the seat d + 0.5 Ø' + d);
      ok(T.length <= 1500, 'triangles ' + T.length);
      apart(T, T, c.L, c.L / 2, 'row PPR Ø' + d);
    }
    for (const d of [20, 25, 32]) {
      const id = 'pclip-ppr2-' + d,
        c = PPR_CLIP.double[d],
        T = tris(id),
        b = box(T);
      near(b[3] - b[0], c.L, 0.1, 'L of the double Ø' + d);
      near(b[5], c.H, 0.06, 'L2 of the double Ø' + d);
      for (const s of [-1, 1]) {
        const r = minR(T, (s * c.L1) / 2, c.a);
        ok(r >= d / 2 - 0.05 && r <= d / 2 + 0.1, `both pipes of the double Ø${d}: ${r}`);
      }
    }
    ok(PPR_CLIP.single[32].L === 46 && PPR_CLIP.double[32].L1 === 52 && PPR_CLIP.double[32].a === 26, 'Ø32 by the picture');

    // ---- 3. the comb
    for (const d of [16, 20, 25]) {
      const id = 'pclip-pex-' + d,
        T = tris(id);
      near(M[id].meta.P, d + PEX_HOLD.gap, 1e-6, 'the pitch of the comb');
      near(M[id].meta.axis, holderTop('pex', d), 1e-6, 'the axis of the comb');
      near(minR(T, 0, M[id].meta.axis), d / 2, 0.06, 'PEX in the seat Ø' + d);
      near(box(T)[4] - box(T)[1], PEX_HOLD.A, 0.06, 'the width of the strip');
      ok(T.length <= 900, 'triangles ' + T.length);
    }
    for (const [d, L] of [[4, 115], [6, 115], [8, 144], [10, 172], [12, 78], [14, 87]]) near(box(tris('pclip-mpl-' + d))[3] * 2, L, 0.1, 'L of MPL ' + d);
    for (const [d, L, H] of [['04', 72.5, 7.5], ['06', 91.5, 10], ['08', 77.5, 12], ['10', 77.5, 14.3], ['12', 93, 16.3]]) {
      const b = box(tris('pclip-tm-' + d));
      near(b[3] * 2, L, 0.1, 'L2 of TM ' + d);
      near(b[5], H, 0.06, 'H2 of TM ' + d);
    }

    // ---- 4. the place in the scene
    const bnd = ms => {
      const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
      for (const m of ms) for (let i = 0; i < m.pos.length; i++) ((b[i % 3] = Math.min(b[i % 3], m.pos[i])), (b[(i % 3) + 3] = Math.max(b[(i % 3) + 3], m.pos[i])));
      return b;
    };
    /** Signed volume of the triangles (positive — the faces look outwards, the model is not mirrored). */
    const vol = ms => {
      let v = 0;
      for (const { pos: p } of ms)
        for (let i = 0; i < p.length; i += 9)
          v += p[i] * (p[i + 4] * p[i + 8] - p[i + 5] * p[i + 7]) - p[i + 1] * (p[i + 3] * p[i + 8] - p[i + 5] * p[i + 6]) + p[i + 2] * (p[i + 3] * p[i + 7] - p[i + 4] * p[i + 6]);
      return v / 6;
    };
    const count = ms => ms.reduce((s, m) => s + m.pos.length / 9, 0);
    const PPR = 'PPR PN20 армированный',
      PEX = 'PE-Xc (PEX) сшитый полиэтилен';
    const pipe = (d, pts, mat) => addEnt({ type: 'pipe', sys: 'hvs', d, mat: mat || PPR, pts: pts.map(p => P(p[0], p[1])), z: 300, layer: 'Водоснабжение', ins: 0 });
    const redo = () => {
      changed();
      documentState.docVer++;
    };
    const spec = () => {
      const r = {};
      for (const e of S.ents) for (const q of holderRows(e)) r[q.key] = (r[q.key] || 0) + q.q;
      return JSON.stringify(r);
    };
    const scene = () => {
      S.ents.length = 0;
      const o = {
        a: pipe(32, [[0, 0], [2000, 0]]),
        b: pipe(32, [[0, 49], [2000, 49]]), // the pair of an old project: the former pitch 49
        c: pipe(16, [[0, 1000], [2000, 1000]], PEX),
        d: pipe(16, [[0, 1024.5], [2000, 1024.5]], PEX)
      };
      redo();
      return o;
    };
    const o0 = scene(),
      spec0 = spec();
    const old = MB();
    drawHolders(old, o0.a);
    const nOld = count(old.meshes());
    ok(nOld > 0, 'before the load the drawn holder stays');
    const mc = MB();
    clipModel(mc, [0, 0, 100], [1, 0], 20, 1);
    ok(count(mc.meshes()) > 0, 'before the load the drawn clip stays');
    const k0 = holderKey(o0.a).join();
    for (const id of Object.keys(M)) libModelInject(id, M[id].m);
    ok(holderKey(o0.a).join() !== k0, 'the 3D key of the pipe knows the loaded model');
    for (const [up, wall] of [[1], [-1], [1, [0, -1]], [1, [0, 1]]])
      for (const u of [[1, 0], [0, 1], [Math.SQRT1_2, Math.SQRT1_2]]) {
        if (wall && u[0] !== 1) continue;
        const mb = MB();
        clipModel(mb, [0, 0, 100], u, 20, up, wall ? { wall } : {});
        const ms = mb.meshes(),
          b = bnd(ms);
        ok(ms.every(m => m.lod === 'n' && m.det), 'a small detail: only near the camera');
        ok(vol(ms) > 3000, 'the model is turned, not mirrored');
        if (wall) near(wall[1] < 0 ? b[4] : -b[1], 20.5, 0.05, 'the base on the wall');
        else near(up > 0 ? b[5] - 100 : 100 - b[2], 20.5, 0.05, 'the base on the slab');
      }
    // the pair at the former pitch 49 keeps its pipes and both of them lie in the seats
    ok(o0.b.pts[0].y === 49, 'the pipes of an old project are not moved');
    const hd = pipeHolders(o0.a).filter(h => h.t === 'd');
    ok(hd.length > 1 && hd.every(h => h.pitch === 49), 'the double stays a double');
    const one = MB();
    holderModelPut(one, hd[0]);
    ok(vol(one.meshes()) > 0, 'the double is not mirrored');
    for (const y of [0, 49]) {
      const T = [];
      for (const m of one.meshes()) for (let i = 0; i < m.pos.length; i += 9) T.push([0, 3, 6].map(k => [m.pos[i + k + 1], 0, m.pos[i + k + 2]]));
      const r = minR(T, y, 300);
      ok(r >= 15.9 && r <= 16.15, `the pipe at ${y} lies in its seat: ${r}`);
    }
    near(300 - bnd(one.meshes())[2], 26, 0.05, 'the height of the axis over the base');
    // the comb: the bridges close the pitch
    const x1 = pipeHolders(o0.c)[0],
      x2 = pipeHolders(o0.d)[0];
    const cb = MB();
    holderModelPut(cb, x1);
    holderModelPut(cb, x2);
    ok(x1.first && x2.last, 'the ends of the comb');
    const cy = [];
    for (const m of cb.meshes()) for (let i = 1; i < m.pos.length; i += 3) cy.push(m.pos[i]);
    ok(cy.some(y => Math.abs(y - 1012.25) < 0.06), 'the bridge reaches the border');
    near(Math.min(...cy), 1000 - 11, 0.06, 'no bridge at the free end');
    ok(vol(cb.meshes()) > 0, 'the comb is not mirrored');
    ok(spec() === spec0, 'the rows and the quantities are the same: ' + spec() + ' / ' + spec0);
    // a new pair goes to the pitch of the table
    S.ents.length = 0;
    pipe(32, [[0, 0], [2000, 0]]);
    const n2 = pipe(32, [[0, 30], [2000, 30]]);
    redo();
    ok(bundleSnap(n2) === 1, 'the new pipe goes beside');
    near(n2.pts[0].y, 52, 0.01, 'a new pair Ø32 at 52');
    // a Ø outside the table: drawn by the proportions as before
    const mz = MB();
    holderDrawOne(mz, 'ppr', 63, [0, 0, 0], [1, 0, 0], [0, 0, -1]);
    ok(count(mz.meshes()) > 0, 'Ø63 is drawn');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
