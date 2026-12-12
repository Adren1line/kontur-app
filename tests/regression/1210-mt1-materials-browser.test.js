// mt1 (task 18, stage 1): materials and textures in 3D in a real browser (playwright). A room: a floor of herringbone parquet, a glossy tile band, decorative plaster,
// a veneer panel, a bare plasterboard wall (sheets, tape, screws), a bare concrete wall; own texture of a tile (S.x.pics, once by hash); gloss ≠ matt.
// Pictures tests/out/mt1-*.png. The meshes carry the surfaces (uv, descriptor), the materials have a texture, the roughness of gloss is lower than matt.
// @timeout 300
(async () => {
  const A = require('../browser/ui-audit.js');
  try {
    const fs = require('fs'),
      path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await A.start();
    const pg = await A.open(1280, 800, { theme: 'mac', scene: 'villa' });
    const errs = [];
    pg.on('pageerror', e => errs.push(e.message));
    const K = (f, a) => pg.evaluate(f, a);
    const shot = n => pg.screenshot({ path: path.join(A.OUT, n) });
    await pg.waitForTimeout(800);
    const info = await K(() => {
      const k = window.__kontur;
      k.S.ents.length = 0;
      const OX = 0,
        W = (a, b, wt) => k.addEnt({ type: 'wall', a: k.P(a[0], a[1]), b: k.P(b[0], b[1]), th: 200, h: 2700, z: 0, wt, layer: 'Стены' });
      const s = W([-100, -100], [5100, -100], 'wt_c111'); // plasterboard, bare (south)
      const e = W([5100, -100], [5100, 3700], 'wt_gb'); // east: tile band + plaster
      const n = W([5100, 3700], [-100, 3700], 'wt_gb'); // north: veneer panel
      const w = W([-100, 3700], [-100, -100], 'wt_rc'); // west: concrete, bare
      k.changed();
      const pts = [k.P(0, 0), k.P(5000, 0), k.P(5000, 3600), k.P(0, 3600)];
      const fz = k.addFloorZ(pts, 'eng');
      fz.cover = { mat: 'parquet', pat: 'herring', size: '70x490', trans: {}, fin: 'semi' };
      const mk = (wl, side, z) => (wl.zones = [...(wl.zones || []), { id: 'z' + (wl.zones || []).length + wl.id, side, th: 12, mount: 'surface', ral: '', joint: 'none', ...z }]);
      const wi = k.S.ents.find(q => q.id === e.id);
      mk(e, 1, { k: 'tile', col: '#dfe6ea', x0: 300, x1: 3300, z0: 0, z1: 1200, tile: { w: 300, h: 600, t: 9, glue: 4, j: 2, jcol: '#cfd0cc', pat: 'grid', ori: 'v', ax: 'auto', ay: 'bottom', kerf: 2, reuse: 'factory', waste: 5, minCut: 60, fin: 'gloss', pics: [] } });
      mk(e, 1, { k: 'plaster', col: '#e9dcc4', x0: 300, x1: 3300, z0: 1200, z1: 2700, th: 3 });
      mk(n, 1, { k: 'veneer', col: '#a7764a', x0: 300, x1: 4800, z0: 0, z1: 2400, th: 16, mount: 'surface' });
      k.changed();
      return { walls: k.S.ents.filter(q => q.type === 'wall').map(q => [q.id, q.th, q.wt]), fz: fz.id, e: e.id, n: n.id, s: s.id, w: w.id };
    });
    console.log(JSON.stringify(info));
    await K(() => {
      const k = window.__kontur;
      k.setView('3d');
      k.sync3D(true);
    });
    await pg.waitForFunction(() => { const k = window.__kontur; return k.V3.objs && k.V3.objs.size > 0 && !(k.perf && k.perf.sync3DBusy && k.perf.sync3DBusy()); }, null, { timeout: 120000 });
    await pg.waitForTimeout(2500);
    const cam = (x, y, z, d, az, el) =>
      K(
        ({ x, y, z, d, az, el }) => {
          const k = window.__kontur,
            V = k.V3,
            T = new THREE.Vector3(x, y, z);
          const ca = Math.cos((el * Math.PI) / 180);
          V.ctl.target.copy(T);
          V.cam.position.set(x + d * ca * Math.cos((az * Math.PI) / 180), y + d * ca * Math.sin((az * Math.PI) / 180), z + d * Math.sin((el * Math.PI) / 180));
          V.cam.up.set(0, 0, 1);
          V.ctl.update();
          k.req3();
        },
        { x, y, z, d, az, el }
      );
    // the textured meshes
    const st = await K(() => {
      const k = window.__kontur,
        out = { n: 0, withMap: 0, gloss: [], mat: [], tex: new Set(), maps: 0 };
      const seen = new Set();
      k.V3.objs.forEach(o => o.obj.traverse(m => {
        if (!m.isMesh || !m.material) return;
        out.n++;
        if (m.geometry.attributes.uv) out.withUV = (out.withUV || 0) + 1;
        const mt = m.material;
        if (mt.map && !seen.has(mt.uuid)) { seen.add(mt.uuid); out.withMap++; out.tex.add(mt.userData.surf); if (mt.envMap) out.gloss.push([mt.userData.surf, mt.roughness, mt.envMapIntensity]); else out.mat.push([mt.userData.surf, mt.roughness]); }
      }));
      out.tex = [...out.tex];
      return out;
    });
    console.log(JSON.stringify(st));
    ok(st.withMap >= 5, 'textured materials exist: ' + st.withMap);
    ok(st.gloss.length && st.mat.length, 'gloss and matt materials');
    const gl = Math.min(...st.gloss.map(x => x[1])),
      mt = Math.min(...st.mat.map(x => x[1]));
    ok(gl < mt, 'gloss is smoother than matt');
    await cam(2500, 1800, 0, 8200, -55, 62);
    await pg.waitForTimeout(1200);
    await shot('mt1-room.png');
    await cam(2500, 1500, 0, 3200, -80, 70); // floor, parquet
    await pg.waitForTimeout(1000);
    await shot('mt1-floor-parquet.png');
    await cam(5000, 1500, 900, 3400, 180, 5); // east wall: tile gloss + plaster
    await pg.waitForTimeout(1000);
    await shot('mt1-wall-tile-plaster.png');
    await cam(1800, 0, 1300, 3000, 90, 5); // south wall: bare plasterboard
    await pg.waitForTimeout(1000);
    await shot('mt1-wall-gkl.png');
    await cam(1800, 3600, 1300, 3400, -90, 5); // north: veneer
    await pg.waitForTimeout(1000);
    await shot('mt1-wall-veneer.png');
    await cam(0, 1800, 1300, 3400, 0, 5); // west: concrete
    await pg.waitForTimeout(1000);
    await shot('mt1-wall-concrete.png');
    // own texture of a tile: two pictures (a spread of variants), stored once by hash in S.x.pics
    const own = await K(() => {
      const k = window.__kontur;
      const mkPic = (c1, c2) => {
        const c = document.createElement('canvas');
        c.width = c.height = 64;
        const x = c.getContext('2d');
        x.fillStyle = c1; x.fillRect(0, 0, 64, 64);
        x.fillStyle = c2; x.fillRect(0, 0, 32, 32); x.fillRect(32, 32, 32, 32);
        x.fillStyle = '#222'; x.fillRect(0, 60, 64, 4); x.fillRect(60, 0, 4, 64);
        return c.toDataURL('image/png');
      };
      const a = k.picAdd(mkPic('#c0392b', '#f5b7b1'), { w: 64, h: 64, name: 'a' }),
        b = k.picAdd(mkPic('#1f618d', '#aed6f1'), { w: 64, h: 64, name: 'b' }),
        a2 = k.picAdd(mkPic('#c0392b', '#f5b7b1'), { w: 64, h: 64, name: 'a' });
      const e = k.S.ents.find(q => q.type === 'wall' && q.zones && q.zones.some(z => z.k === 'tile'));
      const z = e.zones.find(q => q.k === 'tile');
      z.tile.pics = [a, b];
      k.changed();
      k.sync3D(true);
      return { a, b, same: a === a2, n: Object.keys(k.S.x.pics).length };
    });
    ok(own.same && own.n === 2, 'own pictures stored once by hash: ' + JSON.stringify(own));
    await pg.waitForTimeout(2500);
    const picMats = await K(() => {
      const k = window.__kontur;
      let n = 0, loaded = 0;
      k.V3.objs.forEach(o => o.obj.traverse(m => {
        if (m.isMesh && m.material && m.material.map && /\|p[0-9a-z]+-[0-9a-z]+\|/.test(m.material.userData.surf || '')) { n++; if (m.material.map.image && m.material.map.image.tagName === 'IMG') loaded++; }
      }));
      return { n, loaded };
    });
    console.log(JSON.stringify(picMats));
    ok(picMats.n > 0 && picMats.loaded > 0, 'tiles with an own picture in 3D, the picture is loaded: ' + JSON.stringify(picMats));
    await cam(5000, 1500, 600, 2600, 180, 4);
    await pg.waitForTimeout(1200);
    await shot('mt1-tile-own-texture.png');
    // a phone: the light build — no relief
    const lite = await K(() => {
      const k = window.__kontur;
      k.meshState.lite = true;
      k.meshState.TQK = 1.01; // the key of a built object includes the quality: everything is rebuilt as on a phone
      for (const w of k.S.ents) if (w.type === 'wall') w.h += 1; // walls do not depend on the quality: change them so that they are rebuilt
      k.changed();
      k.sync3D(true);
      return true;
    });
    await pg.waitForFunction(() => { const k = window.__kontur; return !(k.perf && k.perf.sync3DBusy && k.perf.sync3DBusy()); }, null, { timeout: 120000 });
    await pg.waitForTimeout(2500);
    const lm = await K(() => {
      const k = window.__kontur;
      let bump = 0, maps = 0; const ks = new Set();
      k.V3.objs.forEach(o => o.obj.traverse(m => { if (m.isMesh && m.material && m.material.map) { maps++; if (m.material.bumpMap) { bump++; ks.add(m.material.userData.surf); } } }));
      return { bump, maps, ks: [...ks] };
    });
    console.log('lite', JSON.stringify(lm));
    ok(lm.maps > 0 && lm.bump === 0, 'a phone: textures without relief ' + JSON.stringify(lm));
    await cam(2500, 1800, 0, 8200, -55, 62);
    await pg.waitForTimeout(1200);
    await shot('mt1-room-lite.png');
    await K(() => { window.__kontur.meshState.lite = false; window.__kontur.meshState.TQK = 1.6; });
    ok(!errs.length, 'no page errors: ' + errs.join('|'));
    await A.stop();
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
    try { await A.stop(); } catch (e) {}
  }
})();
