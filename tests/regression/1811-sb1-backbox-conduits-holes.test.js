// Backboxes (sb1): every conduit of a device comes into its own knock-out and does not touch the others or the boxes; the niches are cut in the wall (blind, by the
// step 71, in every layer); the checks: a niche deeper than the wall, back to back, a box for solid walls in plasterboard.
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    window.__legacySample = false;
    await new Promise(r => setTimeout(r, 300));
    const ROOT = path.join(__dirname, '..', '..');
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    for (const x of baker.findModels(path.join(ROOT, 'models', 'src', 'electrical')).filter(k => /^backbox/.test(k.json.type)))
      libModelInject(x.json.id, kmbDecode(ab(baker.buildModel(x.dir, x.json).kmb)));
    const addT = t => S.wtypes.some(x => x.id === t.id) || S.wtypes.push(t);
    addT({ id: 'wt_sb1a', kind: 'layers', layers: [{ m: 'Газобетон D500', th: 200 }], name: 'Газобетон 200', auto: false });
    addT({ id: 'wt_sb1t', kind: 'layers', layers: [{ m: 'Газобетон D500', th: 75 }], name: 'Газобетон 75', auto: false });
    addT({ id: 'wt_sb1k', kind: 'knauf', sys: 'С111', prof: 50, step: 600, sa: 'ГКЛ', sb: 'ГКЛ', ins: false, auto: true });
    const bump = () => {
      documentState.docVer++;
      issVer = -1;
    };
    const wall = (y, th, wt) => addEnt({ type: 'wall', a: P(0, y), b: P(4000, y), th, h: 2700, z: 0, wt, layer: 'Стены' });
    const dev = (w, x, n, orient, side = 1, box = 'auto', z = 600) => {
      const e = addEnt({ type: 'dev', kind: 'sock1', p: P(x, w.a.y + (side * w.th) / 2), rot: 0, z, group: 1, blk: { posts: n, orient, series: SERIES[0], mods: Array(n).fill('s'), box, col: 'белый' } });
      uiHooks.onChanged();
      bump();
      ok(e.host === w.id, 'on its wall');
      return e;
    };
    const wire = (a, q, z = 2650, cable = 'ВВГнг(А)-LS 3×2,5') => {
      const w = addEnt({ type: 'wire', pts: [P(a.p.x, a.p.y), P(q[0], q[1])], from: a.id, to: null, method: 'ceil', cable, group: 1, z });
      bump();
      return w;
    };
    // distance between the axes of two conduits near the device (below 1500), mm
    const segD = (a, b, c, d) => {
      let m = 1e9;
      for (let i = 0; i <= 24; i++)
        for (let j = 0; j <= 24; j++) {
          const p = [0, 1, 2].map(k => a[k] + ((b[k] - a[k]) * i) / 24), q = [0, 1, 2].map(k => c[k] + ((d[k] - c[k]) * j) / 24);
          m = Math.min(m, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]));
        }
      return m;
    };
    const low = L => {
      const out = [];
      for (let i = 1; i < L.length; i++) if (Math.min(L[i - 1][2], L[i][2]) < 1000) out.push([L[i - 1], L[i]].map(p => [p[0], p[1], Math.min(p[2], 1200)]));
      return out;
    };
    for (const [n, orient, k] of [[1, 'h', 3], [2, 'h', 2], [3, 'h', 3], [2, 'v', 3], [3, 'v', 2], [5, 'h', 4]]) {
      S.ents.length = 0;
      addEnt({ type: 'ceil', kind: 'slab', pts: [P(-500, -3000), P(4500, -3000), P(4500, 3000), P(-500, 3000)], z: 2700 });
      const w = wall(0, 200, 'wt_sb1a');
      const e = dev(w, 2000, n, orient);
      const ws = Array.from({ length: k }, (_, i) => wire(e, [600 + i * 700, 1800]));
      const E = boxEntries(e);
      ok(E.length === k && E.every(x => !x.over), `${n}${orient}: every conduit has its knock-out (${E.map(x => x.slot.post + x.slot.id)})`);
      ok(new Set(E.map(x => x.slot.post + x.slot.id)).size === k, 'different knock-outs');
      const ax = ws.map(q => wireAxis3(q)[0]);
      const LB = boxLayout(e), M = LB.rec.meta;
      const at = p => {
        const s = devS(e), f = devF(e), dx = p[0] - e.p.x, dy = p[1] - e.p.y;
        return [dx * s.x + dy * s.y, -(dx * f.x + dy * f.y), p[2]];
      };
      ax.forEach((L, i) => {
        const s = E.find(x => x.w === ws[i]).slot, q = at(L[0]);
        near(Math.hypot(q[0] - s.kx, q[2] - s.kz), 4, 0.5, 'the conduit ends in the wall of its knock-out');
        near(q[1], s.y, 0.5, 'at its depth');
        // outside the entry piece the conduit does not touch any box of the block
        const g = E.find(x => x.w === ws[i]).gof / 2;
        low(L.slice(1)).forEach(([a, b]) => {
          for (let t = 0; t <= 20; t++) {
            const c = at([0, 1, 2].map(j => a[j] + ((b[j] - a[j]) * t) / 20));
            // the entry itself: the piece at its own knock-out
            const own = Math.hypot(c[0] - s.kx, c[2] - s.kz) < g + 14;
            LB.posts.forEach((p, pi) => ok((own && pi === s.post) || Math.hypot(c[0] - p.x, c[2] - p.z) >= 32 + g - 1 || c[1] > M.dep + g, `${n}${orient}: conduit ${i} in the box ${pi}: ${Math.hypot(c[0] - p.x, c[2] - p.z)}`));
          }
        });
        // the arc: the radius of the routes (60 mm for a conduit 16, 80 for 20) at the entry; no sharp corner on the way down to the box
        const V = L.filter(p => p[2] < 1000).map(at);
        for (let j = 1; j + 1 < V.length; j++) {
          const u = [0, 1, 2].map(k => V[j][k] - V[j - 1][k]), v = [0, 1, 2].map(k => V[j + 1][k] - V[j][k]);
          const lu = Math.hypot(...u), lv = Math.hypot(...v), deg = (Math.acos(Math.min(1, (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / lu / lv)) * 180) / Math.PI;
          if (deg < 0.5) continue;
          ok(deg < 12, `${n}${orient}: a corner of ${deg}° at the entry of conduit ${i}`);
          if (Math.abs(s.dir[0]) > 0.1 && j > 1 && j < 4) near((lu + lv) / 2 / ((deg * Math.PI) / 180), wireBendR(2 * g), wireBendR(2 * g) * 0.12, 'the radius of the arc');
        }
        for (let j = 0; j < i; j++)
          for (const [a, b] of low(L)) for (const [c, d] of low(ax[j])) ok(segD(a, b, c, d) >= 19.5, `${n}${orient}: conduits ${i} and ${j}: ${segD(a, b, c, d)}`);
      });
    }
    // more conduits than the knock-outs above and those a conduit can reach round the box (dm1); a conduit larger than any of them
    {
      S.ents.length = 0;
      const e = dev(wall(0, 200, 'wt_sb1a'), 2000, 1, 'h');
      const all = Array.from({ length: 6 }, (_, i) => wire(e, [600 + i * 600, 1800]));
      const msg = () => (bump(), validate().filter(i => i.id === e.id && /[Гг]офр/.test(i.msg) && /подрозетник/i.test(i.msg)));
      ok(msg().length === 1 && /больше гофр/.test(msg()[0].msg), 'six conduits from above: three knock-outs above, two round the box');
      eraseIds(all.slice(1).map(q => q.id));
      ok(!msg().length, 'one conduit is fine');
      all[0].cable = 'ВВГнг(А)-LS ' + Object.keys(CAB_OD).find(k => gofraFor(k) > 20);
      ok(gofraFor(all[0].cable) > 20 && !msg().length && boxEntries(e)[0].bare, 'a conduit over 20 stops before the box, the cable goes in alone');
    }
    // the niches in the wall: blind holes by the step 71, the volume of the wall is less by them
    const holesOf = w => wallPasses(w).filter(c => c.dep);
    const faceArea = (w, y) => {
      // area of the 3D of the wall lying in the plane y (local plan coordinate), mm²
      let s = 0;
      const g = XT.wall.build3(w);
      g.traverse(o => {
        const p = o.geometry && o.geometry.attributes && o.geometry.attributes.position;
        if (!p || !o.isMesh) return;
        const ix = o.geometry.index ? o.geometry.index.array : null, a = p.array, n = ix ? ix.length : p.count;
        for (let i = 0; i < n; i += 3) {
          const v = [0, 1, 2].map(k => (ix ? ix[i + k] : i + k) * 3);
          if (!v.every(k => Math.abs(a[k + 1] - y) < 0.05)) continue;
          s += Math.abs((a[v[1]] - a[v[0]]) * (a[v[2] + 2] - a[v[0] + 2]) - (a[v[2]] - a[v[0]]) * (a[v[1] + 2] - a[v[0] + 2])) / 2;
        }
      });
      return s;
    };
    S.ents.length = 0;
    const w = wall(0, 200, 'wt_sb1a');
    const e = dev(w, 2000, 3, 'h');
    let H = holesOf(w);
    ok(H.length === 1 && H[0].row.q.n === 3 && H[0].row.q.pitch === 71 && H[0].row.q.r === 32 && !H[0].row.q.vert, 'one row of three niches by 71');
    ok(H.every(c => c.dep === 42), 'the depth of the niche');
    const cut3 = [faceArea(w, 100), faceArea(w, -100), faceArea(w, 58)];
    e.blk.box = 'none';
    bump();
    const full = [faceArea(w, 100), faceArea(w, -100)];
    e.blk.box = 'auto';
    bump();
    const area = 3 * Math.PI * 32 * 32 + 2 * (71 * 26.4 - 2 * (13.2 * Math.sqrt(32 * 32 - 13.2 * 13.2) + 32 * 32 * Math.asin(13.2 / 32)));
    near(full[0] - cut3[0], area, area * 0.02, 'the holes in the face: three circles and two bridges');
    near(cut3[1], full[1], 1, 'the other face is whole');
    near(cut3[2], area, area * 0.02, 'the bottom of the niches at 42 mm');
    const t0 = Date.now();
    for (let i = 0; i < 5; i++) XT.wall.build3(w);
    console.log('wall with a block of three, 3D:', (Date.now() - t0) / 5, 'ms');
    e.blk.box = 'none';
    bump();
    ok(holesOf(w).length === 0, 'a surface mounted block cuts nothing');
    e.blk.box = 'ku1102';
    bump();
    ok(holesOf(w)[0].row.q.r === 34 && holesOf(w)[0].dep === 62, 'the niche of KU1102: Ø68 × 62');
    // the pieces of the wall and of the finish cut directly (no solids): every edge belongs to an even number of triangles (no seams, no gaps)
    {
      const raw = (z, x, n, vert) => ({ wall: w, p: [x, 0, z], d: [0, -1, 0], depth: 42, row: { n, pitch: 71, r: 32, a: 13.2, vert } });
      const box = [[0, -100], [4000, -100], [4000, 100], [0, 100]];
      const sets = [[raw(300, 500, 1, true)], [raw(300, 500, 3, false), raw(900, 540, 2, false), raw(1500, 520, 3, true), raw(400, 2000, 5, true)], [raw(300, 60, 1, true), raw(900, 60, 2, true), raw(300, 3930, 1, true), raw(600, 3930, 1, true)]];
      sets.forEach((q, i) => {
        const keep = XT.dev.wallPass;
        const cuts = Object.assign(q.map(wallPassGeom).map(c => ({ poly: c.pts, fr: { o: c.p, u: c.fu, v: c.fv, n: c.d }, t0: -105, t1: -58, row: c.row, parts: c.row.parts })), {});
        void keep;
        for (const [y0, y1] of [[-100, 100], [85, 100], [40, 85]]) {
          const mb = MB(), P0 = box.map(([x, y]) => [x, y < 0 ? y0 : y1]);
          let solids = 0;
          const own = mb.solid;
          mb.solid = f => (solids++, own.call(mb, f));
          passPrism(mb, P0, 0, 2700, '#cccccc', cuts);
          ok(!solids, 'set ' + i + ': no solids');
          const E = new Map();
          let vol = 0;
          for (const m of mb.meshes())
            for (let k = 0; k < m.pos.length; k += 9) {
              const T = [0, 3, 6].map(j => [m.pos[k + j], m.pos[k + j + 1], m.pos[k + j + 2]]);
              vol += (T[0][0] * (T[1][1] * T[2][2] - T[1][2] * T[2][1]) + T[0][1] * (T[1][2] * T[2][0] - T[1][0] * T[2][2]) + T[0][2] * (T[1][0] * T[2][1] - T[1][1] * T[2][0])) / 6;
              const K = T.map(v => v.map(c => Math.round(c * 100)).join());
              for (let j = 0; j < 3; j++) {
                const e = [K[j], K[(j + 1) % 3]];
                if (e[0] === e[1]) continue;
                const id = e[0] < e[1] ? e.join('|') : e[1] + '|' + e[0];
                E.set(id, (E.get(id) || 0) + (e[0] < e[1] ? 1 : -1));
              }
            }
          ok([...E.values()].every(v => v === 0), `set ${i}, band ${y0}…${y1}: a closed surface, open edges ${[...E.entries()].filter(v => v[1]).slice(0, 4).join(' ; ')}`);
          const A = c => Math.abs(c.poly.reduce((t, p, j) => { const n = c.poly[(j + 1) % c.poly.length]; return t + p[0] * n[1] - n[0] * p[1]; }, 0)) / 2;
          const dep = Math.max(0, y1 - Math.max(y0, 58)), want = 4000 * (y1 - y0) * 2700 - cuts.reduce((t, c) => t + A(c), 0) * dep;
          near(vol, want, 40 * dep + 200, `set ${i}, band ${y0}…${y1}: the volume`);
        }
      });
    }
    // the checks
    const iss = (x, re) => (bump(), validate().filter(i => i.id === x.id && re.test(i.msg)));
    S.ents.length = 0;
    const t = wall(0, 75, 'wt_sb1t');
    const a = dev(t, 1000, 2, 'h', 1);
    ok(!iss(a, /Подрозетник/).length, 'KU1103 stands in a wall of 75 mm');
    const b = dev(t, 1000, 1, 'h', -1);
    ok(iss(a, /спина к спине/).length === 1, 'back to back: 42 + 42 > 75');
    b.p = P(1200, b.p.y);
    uiHooks.onChanged();
    ok(!iss(a, /спина к спине/).length, 'moved aside');
    const k = wall(2000, 75, 'wt_sb1k');
    const c = dev(k, 1000, 1, 'h', 1, 'ku1103');
    ok(iss(c, /нужен подрозетник для полых стен/).length === 1, 'a box for solid walls in plasterboard');
    c.blk.box = 'auto';
    ok(!iss(c, /подрозетник для полых стен/).length, 'the hollow one is taken by itself');
    c.blk.box = 'gkld';
    ok(!iss(c, /не помещается в стену/).length, 'the deep one: 62 in 62,5 up to the board of the other side');
    addT({ id: 'wt_sb1h', kind: 'layers', layers: [{ m: 'Газобетон D500', th: 50 }], name: 'Газобетон 50', auto: false });
    const g = dev(wall(-2000, 50, 'wt_sb1h'), 1000, 1, 'h', 1, 'ku1104');
    ok(iss(g, /не помещается в стену: ниша 62 мм.* 50 мм/).length === 1, 'the niche is deeper than the wall');
    console.log('ALL OK sb1 conduits, holes, checks');
  } catch (e) {
    console.error(e);
    process.exit(1);
  }
})();
