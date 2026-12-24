// Batch dr1: the DIN rail and the devices on it, by geometry. (1) the rail TS35×7,5: width 35, depth 7.5, the back on the face of the mounting plate (±0.2), the flanges toward the devices,
// both kinds of the box (surface / flush); (2) its length is the width of the box less 20 mm and the same number stands in the list of parts; (3) every model of a device or a bar with `meta.rail`
// stands on the rail: the groove found on the PLACED geometry (tools/din-rail.js) is on the axis of the rail and its floor on the flange faces (±0.5 mm); the data agree with the geometry of the file.
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    await new Promise(r => setTimeout(r, 500));
    const ROOT = path.join(__dirname, '..', '..');
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const rail = require(path.join(ROOT, 'tools', 'din-rail.js'));
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    const srcs = baker.findModels(path.join(ROOT, 'models', 'src'));
    for (const r of [...libModelsOf('electrical', 'din'), ...libModelsOf('electrical', 'panelbox')]) {
      const x = srcs.find(k => k.json.id === r.id);
      ok(x, 'no source of ' + r.id);
      libModelInject(r.id, kmbDecode(ab(baker.buildModel(x.dir, x.json).kmb)));
    }
    const P_ = S.x.panel;
    const mk = (k, g) => ({ id: uid(), k, r: MODL[k].r, g: g || [], label: '' });
    P_.auto = false;
    P_.cover = false;
    P_.mods = [mk('main2'), mk('mcb1', [1]), mk('mcb1', [2]), mk('nbus'), mk('pebus')];
    const ext = (ms, pred) => {
      const lo = [1e9, 1e9, 1e9],
        hi = [-1e9, -1e9, -1e9];
      for (const m of ms)
        if (pred(m))
          for (let i = 0; i < m.pos.length; i += 3)
            for (let a = 0; a < 3; a++) {
              lo[a] = Math.min(lo[a], m.pos[i + a]);
              hi[a] = Math.max(hi[a], m.pos[i + a]);
            }
      return { lo, hi };
    };
    for (const mount of ['surface', 'flush']) {
      P_.mount = mount;
      const L = panelLayout();
      const ms = [];
      panelMeshes({ z: 1700, meshes: ms });
      const rl = ext(ms, m => m.tag === 'DIN-рейки');
      // em1: the rails are a part of the model of the enclosure; their flange faces are the plane the devices stand on
      near(rl.lo[1], panelDepths(L).yFl, 0.05, mount + ': the flange faces of the rail');
      near(rl.hi[1] - rl.lo[1], 7.5, 0.01, mount + ': the depth of the rail 7.5');
      near(rl.hi[0] - rl.lo[0], L.W - 20, 0.01, mount + ': the rail is the width of the box less 20 mm');
      // one row: width 35, back 27 on the plate, the flanges (z ±13.5…17.5) at the front, the wall 1
      const z0 = 1700 - L.H / 2,
        zr = z0 + L.H - L.rowsL[0].y;
      const r0 = ext(ms, m => m.tag === 'DIN-рейки' && Math.abs(m.pos[2] - zr) < 40);
      const row = [];
      for (const m of ms)
        if (m.tag === 'DIN-рейки')
          for (let i = 0; i < m.pos.length; i += 9) {
            const zc = (m.pos[i + 2] + m.pos[i + 5] + m.pos[i + 8]) / 3;
            if (Math.abs(zc - zr) < 40) row.push(m.pos.slice(i, i + 9));
          }
      ok(row.length, 'the rail of the first row');
      const zs = row.flatMap(t => [t[2], t[5], t[8]]),
        ys = row.flatMap(t => [t[1], t[4], t[7]]);
      near(Math.max(...zs) - Math.min(...zs), 35, 0.01, mount + ': the width of the profile 35');
      near((Math.max(...zs) + Math.min(...zs)) / 2, zr, 0.01, mount + ': the rail is on the axis of the row');
      near(Math.max(...ys) - Math.min(...ys), 7.5, 0.01, mount + ': the profile 7.5 deep');
      const back = row.filter(t => [t[1], t[4], t[7]].every(y => y > Math.max(...ys) - 0.01));
      const bz = back.flatMap(t => [t[2], t[5], t[8]]);
      near(
        Math.max(...bz) - Math.min(...bz),
        25,
        0.01,
        mount + ': the back of the profile (a sheet: the inner width 25)'
      );
      const fl = row.filter(t => [t[1], t[4], t[7]].every(y => y < Math.min(...ys) + 1.01));
      ok(fl.length > 0, 'the flanges are at the front (toward the devices)');
      // the list of parts has the same length
      ok(
        listHTML().includes(`${L.rows} × ${L.W - 20} мм`),
        mount + ': the list of parts: the length of the rail ' + (L.W - 20)
      );
    }
    P_.mount = 'surface';
    // every model with meta.rail on the rail
    let n = 0;
    for (const r of libModelsOf('electrical', 'din')) {
      const J = srcs.find(k => k.json.id === r.id).json;
      if (!(J.meta || {}).rail || J.meta.fixed || /^em-(tt-3|zag|kl|ro|kr)/.test(r.id)) continue; // (they stand on clips, not by a groove)
      const light = !!J.meta.bus; // the bars of tools/sc-din.py (em3): the hooks hold the rail of meta.rail
      if (light)
        ok(
          !rail.barSeat(rail.itemMesh(srcs.find(k => k.json.id === r.id).dir, J), J.meta.rail).length,
          r.id + ': ' + rail.barSeat(rail.itemMesh(srcs.find(k => k.json.id === r.id).dir, J), J.meta.rail)
        );
      const g = light ? J.meta.rail : rail.seat(srcs.find(k => k.json.id === r.id).dir, J);
      ok(g, r.id + ': the groove is found by geometry');
      const R = J.meta.rail;
      near(g.y, R.y, 0.05, r.id + ': meta.rail.y is the geometry');
      if (R.axis === 'z') near(g.x, R.x, 0.05, r.id + ': meta.rail.x is the geometry');
      // (em1: the axis is the one of the drawing; the hooks of the groove are not symmetrical)
      else near(g.z, R.z, /^em-/.test(r.id) ? 3 : 0.05, r.id + ': meta.rail.z is the geometry');
      const bar = !!r.meta.bus;
      // the kind that takes the model (din-kinds.js), a bar — by its role
      const q = DIN_KINDS.find(x => x.m && Object.values(typeof x.m === 'string' ? [x.m] : x.m).includes(r.id));
      const k = bar ? r.meta.kinds[0] : q && q.k;
      if (!k) continue;
      const w = (bar ? busModules(r) : r.meta.mod) * 17.5;
      const yM = -80,
        zr = 100;
      const mb = MB();
      module3D(mb, k, 50, w, zr, yM, k, bar ? r : null);
      const pos = mb.meshes().flatMap(m => Array.from(m.pos));
      ok(pos.length, r.id + ': placed');
      const V = [],
        T = [];
      for (let i = 0; i < pos.length; i += 3) V.push([pos[i], pos[i + 1], pos[i + 2] - zr]); // z from the axis of the row
      for (let i = 0; i + 2 < V.length; i += 3) T.push([i, i + 1, i + 2]);
      // the frame of the seat tool: the rear = max y; the world y grows to the rear too
      const s2 = light ? { y: Math.max(...V.map(v => v[1])) + J.meta.rail.y } : rail.seatMesh({ V, T });
      ok(s2, r.id + ': the groove on the placed geometry');
      near(s2.y, yM + 70, 0.5, r.id + ': the floor of the groove is on the flange faces of the rail');
      if (!bar) near(s2.z, 0, /^em-/.test(r.id) ? 3 : 0.5, r.id + ': the groove is on the axis of the rail');
      else {
        // a bar with the groove across it (ШНИ, TDM) stands upright across the rail (ew3): the groove (meta.rail.x, checked on the geometry above) is on the
        // axis of the rail, the bar reaches up by rail.x and down by the rest, the insulator is in the middle of its place
        const zz = V.map(v => v[2]),
          xx = pos.filter((_, i) => i % 3 === 0);
        if (R.axis === 'z') {
          near(Math.max(...zz), R.x, 0.3, r.id + ': the top end of the bar is rail.x above the axis of the rail');
          near(-Math.min(...zz), r.meta.w - R.x, 0.3, r.id + ': the bottom end is the rest under the axis');
          near(
            (Math.min(...xx) + Math.max(...xx)) / 2,
            50 + w / 2,
            0.6,
            r.id + ': the insulator in the middle of its place'
          );
        } else near((Math.min(...zz) + Math.max(...zz)) / 2, 0, 0.6, r.id + ': the bar is on the axis of the row');
      }
      n++;
    }
    ok(n >= 15, 'models checked: ' + n);
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
