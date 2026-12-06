// The ready models of the owner in a real browser (playwright), see test 870: GROHE Rapid SL 1,13 m with the plate GROHE, the hygienic showers (BauEdge 124898,
// the valve set 26358000). The page is opened over http (the models are files next to it: dist/models/<id>.kmb); a mesh of the model is in the scene, the
// generated frame / valve / holder are not; the connection points (balls) lie on the model; no page errors and no messages. The pictures are tests/out/ma1-*.png.
// With KONTUR_BEFORE=1 and KONTUR_DIST=<a dist of the old build> only the pictures «до» are taken (tests/out/ma1-before-*.png), nothing is checked.
// @timeout 420
(async () => {
  try {
    const fs = require('fs'),
      path = require('path'),
      http = require('http');
    const { chromium } = require('/opt/node-tools/node_modules/playwright');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const BEFORE = !!process.env.KONTUR_BEFORE;
    const check = (c, m) => {
      if (!BEFORE) ok(c, m);
    };
    const ROOT = path.join(__dirname, '..', '..');
    const DIST = process.env.KONTUR_DIST || path.join(ROOT, 'dist');
    const OUT = path.join(ROOT, 'tests', 'out');
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    const pre = BEFORE ? 'ma1-before' : 'ma1';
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
    const port = srv.address().port;
    const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
    const pg = await (await b.newContext({ viewport: { width: 1000, height: 900 } })).newPage();
    const errs = [],
      warns = [];
    pg.on('pageerror', e => errs.push(e.message));
    pg.on('console', m => {
      if (/Model library/.test(m.text())) warns.push(m.text());
    });
    await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
      const m = r
        .request()
        .url()
        .match(/three@0\.128\.0\/(.*)$/);
      if (m && fs.existsSync(path.join(THREE_DIR, m[1])))
        return r.fulfill({ body: fs.readFileSync(path.join(THREE_DIR, m[1])), contentType: 'application/javascript' });
      return r.abort();
    });
    await pg.goto(`http://127.0.0.1:${port}/kontur.html`);
    await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 90000 });
    const scene = (kind, cfg) =>
      pg.evaluate(
        ({ kind, cfg }) => {
          const K = window.__kontur;
          K.sample('villa');
          if (K.V3.scene) for (const o of K.V3.scene.children.filter(o => o.userData.portMark)) K.V3.scene.remove(o);
          K.S.ents.length = 0;
          const wt = K.S.wtypes.find(t => t.kind === 'knauf') || K.S.wtypes[0];
          K.addEnt({ type: 'wall', a: K.P(0, 0), b: K.P(3000, 0), th: 150, h: 2700, z: 0, wt: wt.id, layer: 'Стены' });
          const pl = K.placeOnWall(K.P(1500, 0), 'wall');
          const c = Object.assign(K.FIXK[kind].cfg(), kind === 'wcinst' ? { mount: 'wall', box: false, reinf: 'off' } : {}, cfg);
          window.__e = K.addEnt({
            type: 'fix',
            kind,
            p: pl.host ? pl.p : K.P(1500, 0),
            rot: pl.host ? pl.rot : 0,
            host: pl.host || null,
            z: 0,
            cfg: c,
            layer: 'Сантехника'
          });
          K.changed();
          K.setView('3d');
        },
        { kind, cfg }
      );
    const idle = () =>
      pg.waitForFunction(
        () => {
          const K = window.__kontur;
          return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
        },
        null,
        { timeout: 90000 }
      );
    const tags = () =>
      pg.evaluate(() => {
        const o = window.__kontur.V3.objs.get(window.__e.id);
        return [...new Set(o.obj.children.filter(m => m.userData && m.userData.part && !m.userData.edge).map(m => m.userData.part))];
      });
    const waitTag = tag =>
      pg.waitForFunction(
        t => {
          const o = window.__kontur.V3.objs.get(window.__e.id);
          return o && o.obj.children.some(m => m.userData && m.userData.part === t);
        },
        tag,
        { timeout: 60000 }
      );
    const cam = (dist, az, el, tz) =>
      pg.evaluate(
        ({ dist, az, el, tz }) => {
          const K = window.__kontur,
            V3 = K.V3;
          const o = V3.objs.get(window.__e.id);
          const c = new THREE.Box3().setFromObject(o.obj).getCenter(new THREE.Vector3());
          const t = new THREE.Vector3(c.x, c.y, tz);
          const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el));
          V3.ctl.target.copy(t);
          V3.cam.position.copy(t).addScaledVector(dir, dist);
          V3.cam.lookAt(t);
          V3.ctl.update();
          V3.ctl.dispatchEvent({ type: 'change' });
          K.req3 && K.req3();
        },
        { dist, az, el, tz }
      );
    // balls on the connection points of the item
    const marks = kind =>
      pg.evaluate(kind => {
        const K = window.__kontur,
          e = window.__e;
        const s = { x: Math.cos(e.rot), y: Math.sin(e.rot) },
          f = { x: Math.sin(e.rot), y: -Math.cos(e.rot) };
        if (K.V3.scene) for (const o of K.V3.scene.children.filter(o => o.userData.portMark)) K.V3.scene.remove(o);
        for (const q of K.FIXK[kind].ports(e)) {
          const m = new THREE.Mesh(
            new THREE.SphereGeometry(10, 12, 8),
            new THREE.MeshBasicMaterial({ color: q.s === 'k' ? 0xff00ff : 0x0066ff, depthTest: false })
          );
          m.renderOrder = 99;
          m.userData.portMark = true;
          m.position.set(e.p.x + s.x * q.x + f.x * q.y, e.p.y + s.y * q.x + f.y * q.y, (e.z || 0) + q.z);
          K.V3.scene.add(m);
        }
        K.req3();
      }, kind);
    const shot = async name => {
      await pg.waitForTimeout(700);
      await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
      await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, `${pre}-${name}.png`) });
    };
    // --- the installation: GROHE Rapid SL 1,13 m
    await scene('wcinst', { inst: 'grohe-38340001', drainDir: 'down', inSide: 'left' });
    await idle();
    if (!BEFORE) await waitTag('Рама Rapid SL');
    await pg.waitForTimeout(500);
    let ts = await tags();
    check(ts.includes('Рама Rapid SL') && ts.includes('Клавиша смыва'), 'the frame and the plate of the models: ' + ts.join(' | '));
    check(!ts.some(t => ['Рама инсталляции', 'Регулируемые ножки', 'Планка шпилек', 'Подвод воды ½″'].includes(t)), 'no generated frame: ' + ts.join(' | '));
    await cam(2600, 0.45, 0.2, 560);
    await shot('inst-iso');
    await cam(2600, 0, 0.05, 560);
    await shot('inst-front');
    await cam(650, 0.35, 0.08, 1000);
    await shot('inst-plate');
    await cam(2300, 0.5, 0.2, 480);
    await marks('wcinst');
    await shot('inst-ports-down-left');
    await scene('wcinst', { inst: 'grohe-38340001', drainDir: 'angle', drainA: -45, drainL: 220, inSide: 'right' });
    await idle();
    await pg.waitForTimeout(500);
    await cam(2300, -0.5, 0.2, 400);
    await marks('wcinst');
    await shot('inst-ports-angle-right');
    await scene('wcinst', { inst: 'grohe-rapid-sl-082', drainDir: 'down' });
    await idle();
    await pg.waitForTimeout(500);
    ts = await tags();
    check(ts.includes('Рама инсталляции') && ts.includes('Клавиша смыва'), '0,82 m: the generator frame, the plate: ' + ts.join(' | '));
    await cam(2200, 0.45, 0.2, 450);
    await shot('inst-082');
    // --- the hygienic showers
    for (const [n, v, tg, no] of [
      ['bauedge', '124898', 'Гигиенический душ и держатель', 'Держатель с выводом шланга'],
      ['valve', '26358000', 'Гигиенический душ', 'Запорный вентиль'],
      ['combo', '231242433', 'Настенный держатель', null]
    ]) {
      await scene('hyg', { v, z: 1000 });
      await idle();
      if (!BEFORE && no) await waitTag(tg);
      await pg.waitForTimeout(500);
      ts = await tags();
      check(ts.includes(tg) && (!no || !ts.includes(no)), `${n}: ${tg} yes, ${no} no: ` + ts.join(' | '));
      await cam(1500, 0.5, 0.15, 700);
      await marks('hyg');
      await shot('hyg-' + n);
      await cam(900, 0, 0.05, 900);
      await shot('hyg-' + n + '-front');
    }
    check(!errs.length, 'page errors: ' + errs.join('; '));
    check(!warns.length, 'no message of the model library: ' + warns.join('; '));
    await b.close();
    srv.close();
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e && e.stack ? e.stack : e);
    process.exit(1);
  }
})();
