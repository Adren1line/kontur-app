// BTicino Living Now in a real browser (bt1): the same devices in both ways of installation — in the rectangular boxes of BTicino and in ordinary round ones — on a wall of brick and on a
// wall of plasterboard: the faces, the backs with the boxes and conduits, the holes in the walls, upright, colours, the stand-ins from afar, the panel and the options of the command, the plan.
// Pictures tests/out/bt1-*.png.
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
    const DIST = process.env.KONTUR_DIST || path.join(ROOT, 'dist');
    const OUT = path.join(ROOT, 'tests', 'out');
    const PRE = 'bt1-';
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    const ID = 'bt-plate';
    ok(fs.existsSync(path.join(DIST, 'models', ID + '.kmb')), ID + ' is not built (npm run build)');
    const hits = [];
    const srv = http.createServer((q, r) => {
      const f = path.join(DIST, decodeURIComponent(q.url.split('?')[0]));
      if (/\.kmb$/.test(f)) hits.push(path.basename(f));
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
    try {
      const pg = await (await b.newContext({ viewport: { width: 1400, height: 960 } })).newPage();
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
      await pg.goto(`http://127.0.0.1:${port}/kontur.html`);
      await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
      const idle = () =>
        pg.waitForFunction(
          () => {
            const K = window.__kontur;
            return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
          },
          null,
          { timeout: 300000 }
        );
      const cam = (x, y, z, dist, az, el) =>
        pg.evaluate(
          ({ x, y, z, dist, az, el }) => {
            const K = window.__kontur,
              V3 = K.V3;
            const t = new THREE.Vector3(x, y, z);
            const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), -Math.cos(az) * Math.cos(el), Math.sin(el));
            V3.cam.near = 5;
            V3.cam.updateProjectionMatrix();
            V3.ctl.minDistance = 10;
            V3.ctl.target.copy(t);
            V3.cam.position.copy(t).addScaledVector(dir, dist);
            V3.cam.lookAt(t);
            V3.ctl.update();
            V3.ctl.dispatchEvent({ type: 'change' });
            K.req3 && K.req3();
          },
          { x, y, z, dist, az, el }
        );
      // the scene of the test: a brick wall and a framed one, on each the way «BTicino» in the upper row and the ordinary boxes in the lower one
      await pg.evaluate(() => {
        const K = window.__kontur,
          P = K.P;
        K.V3.batch = false; // no merged copies: the test takes parts of the objects off
        K.sample('flat');
        K.S.ents.length = 0;
        K.S.wtypes.push({ id: 'wt_bt1', kind: 'layers', layers: [{ m: 'Кирпич', th: 120 }], name: 'Кирпич 120', auto: false });
        K.S.wtypes.push({ id: 'wt_bt1k', kind: 'knauf', sys: 'С111', prof: 75, step: 600, sa: 'ГКЛ', sb: 'ГКЛ', ins: false, auto: true });
        K.addEnt({ type: 'wall', a: P(-300, 60), b: P(3000, 60), th: 120, h: 2700, z: 0, wt: 'wt_bt1', layer: 'Стены' });
        K.addEnt({ type: 'wall', a: P(3600, 50), b: P(6900, 50), th: 100, h: 2700, z: 0, wt: 'wt_bt1k', layer: 'Стены' });
        const dev = (x, z, blk, kind = 'sock1') => K.addEnt({ type: 'dev', kind, p: P(x, 0), rot: 0, z, group: 1, layer: 'Электрика', blk: { series: 'BTicino Living Now', orient: 'h', col: 'белый', fin: 'белый', box: 'auto', vers: {}, ...blk, posts: blk.mods.length } }).id;
        const D = (window.__bt1 = { bt: [], rnd: [], wires: [] });
        for (const x0 of [0, 3900]) {
          D.bt.push(dev(x0 + 300, 1200, { inst: 'bt', sup: 3, mods: ['s'], vers: { 0: 'K•4141-3' } }));
          D.bt.push(dev(x0 + 600, 1200, { inst: 'bt', sup: 4, mods: ['s', 'rj', 'tv'], fin: 'дуб', col: 'песочный' }, 'sock2'));
          D.bt.push(dev(x0 + 950, 1200, { inst: 'bt', sup: 6, mods: ['s', 'sw1', 'swp', 'usb', 'hdmi'], fin: 'сталь', col: 'чёрный' }));
          D.bt.push(dev(x0 + 1300, 1200, { inst: 'bt', sup: 2, mods: ['sw1', 'sw1'] }, 'sw2'));
          D.bt.push(dev(x0 + 1600, 1200, { inst: 'bt', sup: 3, mods: ['card'], fin: 'орех', col: 'чёрный' }, 'sw1'));
          D.rnd.push(dev(x0 + 450, 900, { inst: 'round', sup: 1, mods: ['s'] }));
          D.rnd.push(dev(x0 + 770, 900, { inst: 'round', sup: 2, mods: ['s', 'sw1', 'dim'], fin: 'золото' }));
          D.rnd.push(dev(x0 + 1130, 900, { inst: 'round', sup: 4, mods: ['s', 's', 'rj', 'tv', 'audio', 'blank'], fin: 'ночь', col: 'чёрный' }));
          D.rnd.push(dev(x0 + 1450, 900, { inst: 'round', sup: 1, mods: ['shut', 'cable'] }, 'sw1'));
          D.v = dev(x0 + 1900, 1050, { inst: 'bt', sup: 4, mods: ['s', 's'], orient: 'v' }, 'sock2');
          D.vr = dev(x0 + 2150, 1050, { inst: 'round', sup: 2, mods: ['s', 'sw1', 'sw1'], orient: 'v', fin: 'космос' }, 'sock2');
        }
        for (const id of [D.bt[0], D.bt[1], D.rnd[1], D.bt[5], D.bt[6], D.rnd[5]]) {
          const e = K.S.ents.find(q => q.id === id);
          for (let i = 0; i < 2; i++) D.wires.push(K.addEnt({ type: 'wire', pts: [P(e.p.x, 0), P(e.p.x + 200 - i * 400, -900)], from: id, to: null, method: 'ceil', cable: 'ВВГнг-LS 3×2.5', group: 1, z: 2600, layer: 'Электрика' }).id);
        }
        K.changed();
        K.setView('3d');
      });
      await idle();
      await pg.waitForTimeout(7000);
      // what is shown: types of elements and the parts of the devices by their tags
      let F = ['.', '^~'];
      const show = async (types, hide = '^~') => (F = [types, hide]);
      const apply = () =>
        pg.evaluate(
          ([types, hide]) => {
            const K = window.__kontur,
              T = new RegExp(types),
              H = new RegExp(hide);
            const st = (window.__st = window.__st || new Map());
            for (const [m, p] of window.__off || []) p.add(m);
            window.__off = [];
            for (const [id, o] of K.V3.objs) {
              const e = K.S.ents.find(x => String(x.id) === String(id)),
                g = o.obj;
              if (!g || !g.isObject3D) continue;
              if (g.parent) st.set(g, g.parent);
              if (e && T.test(e.type)) st.get(g) && !g.parent && st.get(g).add(g);
              else if (g.parent) g.parent.remove(g);
              // out of the group, not `visible`: the level of detail and the cutaway set that by themselves
              const off = [];
              g.traverse(m => m.isMesh && H.test(m.userData.part || '') && off.push([m, m.parent]));
              off.forEach(q => (q[1].remove(q[0]), window.__off.push(q)));
            }
            K.req3 && K.req3();
          },
          F
        );
      const shot = async (name, then) => {
        // the curved surfaces are built again by the distance of the camera: the parts are taken off after that
        await pg.waitForTimeout(1500);
        await apply();
        if (then) await then();
        await pg.waitForTimeout(500);
        await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
        await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, PRE + name + '.png'), timeout: 180000 });
      };
      // the panels lie over the scene: only the picture itself is taken
      await pg.evaluate(() => {
        const st = document.createElement('style');
        st.id = 'bt1only';
        st.textContent = 'body *{visibility:hidden!important}[data-visual3d]{visibility:visible!important}';
        document.head.append(st);
      });
      const two = async (name, x, z, d, az, el) => {
        for (const [n, x0] of [['brick', 0], ['gkl', 3900]]) {
          await cam(x0 + x, -6, z, d, az, el);
          await shot(name + '-' + n);
        }
      };
      await show('^(wall|dev)$');
      await two('front', 1180, 1050, 2150, 0, 0);
      // each way of installation large
      await cam(640, -6, 1200, 850, -0.3, 0.2);
      await shot('mode-bticino');
      await cam(840, -6, 900, 900, -0.3, 0.2);
      await shot('mode-round');
      await cam(300, -6, 1200, 170, -0.25, 0.2);
      await shot('socket');
      await two('iso', 500, 1050, 700, -0.5, 0.25);
      await cam(950, -6, 1200, 300, -0.5, 0.25);
      await shot('six-modules');
      await cam(1600, -6, 1200, 230, -0.6, 0.3);
      await shot('card');
      await cam(2020, -6, 1050, 420, -0.4, 0.15);
      await shot('upright');
      // the wall alone: the niches of the boxes
      await show('^wall$');
      await two('holes', 700, 1050, 1000, -0.35, 0.1);
      // the boxes from behind with the conduits
      await show('^(dev|wire)$');
      await cam(600, 30, 1080, 800, Math.PI - 0.5, 0.3);
      await shot('back-brick');
      await cam(4500, 30, 1080, 800, Math.PI - 0.5, 0.3);
      await shot('back-gkl');
      await show('^dev$', '^Подрозетник');
      await cam(800, 30, 1050, 900, Math.PI - 0.5, 0.3);
      await shot('back-mechanisms');
      await show('^(wall|dev)$');
      const seen = d =>
        cam(950, -6, 1200, d, -0.3, 0.1)
          .then(() => pg.waitForTimeout(2500))
          .then(() => pg.evaluate(() => {
            const r = { n: 0, f: 0 };
            window.__kontur.V3.objs.get(window.__bt1.bt[2]).obj.traverse(m => m.isMesh && m.visible && !/^Подрозетник/.test(m.userData.part || '') && m.userData.lod && r[m.userData.lod]++);
            return r;
          })
        );
      const near = await seen(500);
      ok(near.n > 15 && !near.f, 'near: the models ' + JSON.stringify(near));
      const far = await seen(16000);
      ok(!far.n && far.f > 2, 'far: the stand-ins ' + JSON.stringify(far));
      await cam(1150, -6, 1050, 16000, -0.3, 0.1);
      const twice = hits.filter((h, i) => hits.indexOf(h) !== i);
      ok(!twice.length, 'every model is requested once: ' + twice.join());
      ok(['bt-plate', 'bt-k4702', 'bt-k4703', 'bt-k4706', 'bt-503e', 'bt-506l', 'bt-pb504n', 'bt-socket', 'bt-card'].every(i => hits.includes(i + '.kmb')), 'the models are used: ' + hits.join());
      // the panel of a block and the change of the way by its select
      const id = await pg.evaluate(() => {
        document.querySelector('#bt1only').remove();
        const K = window.__kontur;
        K.setView('2d');
        document.querySelector('#wsbar button[data-ws=elec]').click();
        K.view.k = 0.3;
        K.view.x = 160;
        K.view.y = 420;
        K.changed();
        K.selectAndShow(window.__bt1.bt[1]);
        if (document.querySelector('#app').classList.contains('sidehide')) document.querySelector('#sideTog').click();
        return window.__bt1.bt[1];
      });
      await pg.waitForTimeout(1500);
      await pg.locator('details.cfg summary', { hasText: 'Блок BTicino' }).first().click();
      const sel = pg.locator('select[data-x="blk.inst"]:visible').first();
      ok(await sel.count(), 'the way of installation is in the properties');
      await sel.scrollIntoViewIfNeeded();
      await pg.waitForTimeout(400);
      await pg.screenshot({ path: path.join(OUT, PRE + 'panel.png') });
      await sel.selectOption('round');
      await pg.waitForTimeout(800);
      const blk = await pg.evaluate(id => window.__kontur.S.ents.find(e => e.id === id).blk, id);
      ok(blk.inst === 'round' && blk.sup === 2 && blk.mods.join() === 's,rj,tv', 'changed by the panel: ' + JSON.stringify(blk));
      await pg.screenshot({ path: path.join(OUT, PRE + 'panel-round.png') });
      // the remarks about the blocks: only those of the scene itself (the boxes on the studs that stay, the depth of the brick)
      const said = await pg.evaluate(() => [...new Set((window.__kontur.validate ? window.__kontur.validate() : []).filter(i => (window.__kontur.S.ents.find(e => e.id === i.id) || {}).type === 'dev').map(i => i.msg))]);
      ok(!said.some(m => /суппорт|нет механизма/.test(m)), said.join('\n'));
      if (process.env.BT1_LOG) fs.writeFileSync(path.join(OUT, PRE + 'issues.txt'), said.join('\n'));
      // placing: the option of the command
      await pg.evaluate(() => {
        window.__kontur.selSet([]);
        window.__kontur.startCmd('socket');
      });
      await pg.waitForTimeout(500);
      ok(await pg.isVisible('#cmdBar'), 'the bar of the command');
      await pg.locator('#cmdBar select').first().selectOption('bt');
      await pg.locator('#cmdBar select').nth(1).selectOption('bt');
      await pg.waitForTimeout(300);
      await pg.screenshot({ path: path.join(OUT, PRE + 'command.png') });
      // a click at the wall places the block of the chosen way
      const at = await pg.evaluate(() => {
        const K = window.__kontur,
          c = document.querySelector('#cv').getBoundingClientRect(),
          q = K.w2s(K.P(-100, 0));
        return { x: c.left + q.x, y: c.top + q.y, n: K.S.ents.length };
      });
      await pg.mouse.click(at.x, at.y + 2);
      await pg.waitForTimeout(500);
      const placed = await pg.evaluate(n => window.__kontur.S.ents.slice(n).map(e => e.blk), at.n);
      ok(placed.length === 1 && placed[0].inst === 'bt' && placed[0].sup === 3, 'placed: ' + JSON.stringify(placed));
      ok(!errs.length, 'page errors: ' + errs.join('; '));
    } finally {
      await b.close();
      srv.close();
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
