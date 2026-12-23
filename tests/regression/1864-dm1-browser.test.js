// TASK-dm1 в браузере, демо «Дом» (villa): лишние гофры входят в подрозетник снизу, гофра Ø25 кончается перед коробкой, вода за коллектором проходит каркасную стену
// между стойками. Снимки shots/dm1-*.png. DM1_DIST=<папка dist> и DM1_TAG=before — те же снимки прежней сборки (без проверок).
// @timeout 900
(async () => {
  try {
    const fs = require('fs'),
      path = require('path'),
      http = require('http');
    const { chromium } = require('/opt/node-tools/node_modules/playwright');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const ROOT = path.join(__dirname, '..', '..');
    const DIST = process.env.DM1_DIST || path.join(ROOT, 'dist'),
      TAG = process.env.DM1_TAG || 'after';
    const OUT = path.join(ROOT, 'shots');
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    ok(fs.existsSync(path.join(DIST, 'models')), 'dist/models is not built (npm run build)');
    const srv = http.createServer((q, r) => {
      const f = path.join(DIST, decodeURIComponent(q.url.split('?')[0]));
      if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
        r.statusCode = 404;
        return r.end();
      }
      r.setHeader('content-type', f.endsWith('.html') ? 'text/html' : 'application/octet-stream');
      r.end(fs.readFileSync(f));
    });
    await new Promise(r => srv.listen(0, '127.0.0.1', r));
    const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
    try {
      const pg = await (await b.newContext({ viewport: { width: 960, height: 680 } })).newPage();
      const errs = [];
      pg.on('pageerror', e => errs.push(e.message));
      await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
        const m = r
          .request()
          .url()
          .match(/three@0\.128\.0\/(.*)$/);
        if (m && fs.existsSync(path.join(THREE_DIR, m[1])))
          return r.fulfill({ body: fs.readFileSync(path.join(THREE_DIR, m[1])), contentType: 'application/javascript' });
        return r.abort();
      });
      await pg.goto(`http://127.0.0.1:${srv.address().port}/kontur.html`);
      await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
      const I = await pg.evaluate(() => {
        const K = window.__kontur;
        K.sample('villa');
        for (const l of K.S.layers) l.on = true;
        if (K.wsView) K.wsView.all = true;
        K.changed();
        const E = K.S.ents,
          near = (kind, x, y) => E.filter(e => e.type === 'dev' && e.kind === kind).sort((p, q) => Math.hypot(p.p.x - x, p.p.y - y) - Math.hypot(q.p.x - x, q.p.y - y))[0];
        const wiresOf = d => E.filter(e => e.type === 'wire' && (e.from === d.id || e.to === d.id)).map(e => e.id);
        const sw = near('sw2', 2940, 800),
          hob = near('sock32', 3060, 5200);
        const wall = E.find(e => e.type === 'wall' && Math.abs(e.a.y - 5400) < 1 && Math.abs(e.b.y - 5400) < 1 && K.gklWall(e));
        const mf = E.find(e => e.type === 'fix' && e.kind === 'manifold' && Math.abs(e.p.x - 1500) < 1);
        const iss = K.validate()
          .filter(i => /стойк|подрозетник/i.test(i.msg) && i.lvl !== 'info')
          .map(i => i.msg);
        // only what the pictures show and what the routes stand on: the whole house is heavy for the software 3D
        const wires = new Set([...wiresOf(sw), ...wiresOf(hob)]);
        K.S.ents = E.filter(
          e => ['wall', 'dev', 'ceil', 'door', 'slab'].includes(e.type) || (e.type === 'wire' && wires.has(e.id)) || (e.type === 'pipe' && e.gen === 'water') || e === mf
        );
        K.changed();
        return {
          sw: [sw.id, sw.p.x, sw.p.y, wiresOf(sw)],
          hob: [hob.id, hob.p.x, hob.p.y, wiresOf(hob)],
          wall: wall.id,
          mf: mf.id,
          water: E.filter(e => e.type === 'pipe' && e.gen === 'water').map(e => e.id),
          iss
        };
      });
      console.log(TAG, JSON.stringify(I.iss, null, 1), I.sw[3].length, 'cables at the switch');
      if (TAG === 'after') ok(!I.iss.length, 'no remarks about the studs and the boxes');
      await pg.evaluate(() => window.__kontur.setView('3d'));
      const ready = async () => {
        await pg.waitForFunction(
          () => {
            const K = window.__kontur;
            return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
          },
          null,
          { timeout: 240000 }
        );
        await pg.waitForTimeout(3000);
      };
      await ready();
      /** One picture: only the elements `ids` and, with `frame`, the frame of that wall without its boards. */
      const shot = async (name, ids, frame, t, dist, az, el) => {
        await pg.evaluate(
          ({ t, dist, az, el, frame }) => {
            const K = window.__kontur,
              V3 = K.V3;
            if (window.__g) V3.scene.remove(window.__g);
            window.__g = null;
            if (frame) {
              const g = (window.__g = K.gklFrame3D(K.byId(frame)));
              V3.scene.add(g);
              g.traverse(m => {
                const p = (m.userData && m.userData.part) || (m.parent && m.parent.userData && m.parent.userData.part) || '';
                m.visible = !/^Листы|^Лента/.test(p) && m.userData.lod !== 'f';
              });
            }
            const c = new THREE.Vector3(...t);
            V3.ctl.target.copy(c);
            V3.cam.position.copy(c).addScaledVector(new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el)), dist);
            V3.cam.lookAt(c);
            V3.ctl.update();
            V3.ctl.dispatchEvent({ type: 'change' });
            K.req3();
          },
          { t, dist, az, el, frame }
        );
        await pg.waitForTimeout(1500);
        await pg.evaluate(ids => {
          const K = window.__kontur,
            V3 = K.V3;
          for (const m of window.__hid || []) m.visible = true;
          window.__hid = [];
          for (const [id, o] of V3.objs) o.obj.visible = ids.includes(+id);
          const keep = new Set([window.__g, ...[...V3.objs].filter(([id]) => ids.includes(+id)).map(([, o]) => o.obj)]);
          V3.scene.traverse(m => {
            if (!m.isMesh && !m.isLine && !m.isLineSegments) return;
            for (let q = m; q; q = q.parent) if (keep.has(q)) return;
            if (m.visible) window.__hid.push(m);
            m.visible = false;
          });
          V3.ctl.dispatchEvent({ type: 'change' });
          K.req3();
          V3.ctl.domElement.setAttribute('data-visual3d', '');
        }, ids);
        await pg.waitForTimeout(700);
        const css = await pg.addStyleTag({ content: 'body * { visibility: hidden !important } [data-visual3d] { visibility: visible !important }' });
        await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, `dm1-${name}-${TAG}.png`) });
        await css.evaluate(q => q.remove());
      };
      // from inside the wall: the backs of the boxes and the conduits
      await shot('box-conduits', [I.sw[0], ...I.sw[3]], 0, [I.sw[1], I.sw[2], 950], 900, Math.PI / 2 - 0.35, 0.12);
      await shot('box-conduit25', [I.hob[0], ...I.hob[3]], 0, [I.hob[1], I.hob[2], 230], 600, -Math.PI / 2 + 0.35, 0.15);
      await shot('water-studs', [I.mf, ...I.water], I.wall, [1550, 5350, 250], 2300, Math.PI + 0.25, 0.5);
      await shot('water-top', [I.mf, ...I.water], I.wall, [1500, 6300, 0], 6500, Math.PI, 1.35);
      ok(!errs.length, 'page errors: ' + errs.join(' | '));
      console.log('ALL OK');
    } finally {
      await b.close();
      srv.close();
    }
  } catch (e) {
    console.log('ERR', e.stack || e);
    process.exit(1);
  }
})();
