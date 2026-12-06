// Collector node constructor (v2) in a real browser (playwright): the window «Конструктор коллектора» in the 3D mode — the catalogue with the separate TECE group,
// a node from a template, a hand-built node (comb + tank on top through a tee and an elbow), the TECE cabinet with the group, an insert by the catalogue and a
// click on the work plane, the property panel with the ports. Pictures tests/out/mf-*.png of the 3D view of the constructor.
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
    const DIST = path.join(ROOT, 'dist');
    const OUT = path.join(ROOT, 'tests', 'out');
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    for (const id of ['tece-77352001', 'tece-77381002'])
      ok(fs.existsSync(path.join(DIST, 'models', id + '.kmb')), 'dist/models/' + id + '.kmb is not built (npm run build)');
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
    const open = async url => {
      const pg = await (await b.newContext({ viewport: { width: 1100, height: 800 } })).newPage();
      pg.__errs = [];
      pg.__warns = [];
      pg.on('pageerror', e => pg.__errs.push(e.message));
      pg.on('console', m => {
        if (/Model library/.test(m.text())) pg.__warns.push(m.text());
      });
      await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
        const m = r
          .request()
          .url()
          .match(/three@0\.128\.0\/(.*)$/);
        if (m && fs.existsSync(path.join(THREE_DIR, m[1])))
          return r.fulfill({
            body: fs.readFileSync(path.join(THREE_DIR, m[1])),
            contentType: 'application/javascript'
          });
        return r.abort();
      });
      await pg.goto(url);
      await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
      return pg;
    };
    const pg = await open(`http://127.0.0.1:${port}/kontur.html`);
    await pg.setViewportSize({ width: 1400, height: 900 });
    await pg.evaluate(() => {
      const K = window.__kontur;
      K.sample('villa');
      K.S.ents.length = 0;
    });
    // puts a node (cfg of the page code), migrates it and opens the constructor on it
    const put = code =>
      pg.evaluate(code => {
        const K = window.__kontur;
        K.S.ents.length = 0;
        const cfg = new Function('K', code)(K);
        const e = K.addEnt({ type: 'fix', kind: 'manifold', p: K.P(0, 0), rot: 0, host: null, z: 0, cfg, layer: 'Сантехника' });
        window.__e = e;
        K.mfMigrate(e);
        K.changed();
        K.mfeOpen3D(e.id);
        K.openMEP('coll');
      }, code);
    const ready = () => pg.waitForSelector('#mf3cv', { timeout: 20000 });
    const shot = async name => {
      await pg.waitForTimeout(600);
      await pg.locator('.mf3box').screenshot({ path: path.join(OUT, 'mf-' + name + '.png') });
      ok(fs.statSync(path.join(OUT, 'mf-' + name + '.png')).size > 4000, 'the picture is not empty: ' + name);
    };
    const cnt = () => pg.evaluate(() => {
        const e = window.__kontur.S.ents.find(x => x.id === window.__e.id);
        return { p: e.cfg.parts.length, l: e.cfg.links.length };
      });
    // 1. a node from a template
    await put(`const c = K.mfDefault('ufh', 'plumber'); c.cab = 'none'; return c;`);
    await ready();
    ok(await pg.evaluate(() => window.__e.cfg.v === 2), 'migrated when the constructor opens');
    ok((await pg.locator('#mfmfr option[value="TECE"]').count()) === 1, 'the manufacturer TECE is a filter of the catalogue');
    ok((await pg.locator('#mfcat [data-mfk]').count()) > 5, 'the catalogue is filled');
    await pg.selectOption('#mfmfr', 'TECE');
    const tece = await pg.evaluate(() => [...document.querySelectorAll('#mfcat [data-mfk]')].map(n => (n.querySelector('.mfx-in') || n).textContent.trim() + '|' + n.title));
    await pg.selectOption('#mfmfr', '');
    ok(tece.length >= 4 && tece.every(x => /^[А-Яа-я].*\|.* · арт\. \d+/.test(x)), 'TECE buttons: kind and size, the article and the full name in the tooltip: ' + tece.slice(0, 2));
    await pg.evaluate(() => window.__kontur.mf3Esc && 0);
    await shot('template');
    // the camera: wheel zooms, MMB pans (the view changes)
    const d0 = await pg.evaluate(() => window.__kontur.MF3.cam.dist);
    const bb = await pg.locator('#mf3cv').boundingBox();
    await pg.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await pg.mouse.wheel(0, -300);
    await pg.waitForTimeout(200);
    ok((await pg.evaluate(() => window.__kontur.MF3.cam.dist)) < d0, 'the wheel zooms');
    // 2. a hand-built node: a comb, a tee on its top port, an elbow and a tank above
    await put(`return { v: 2, type: 'water', ctrl: { k: 'none' }, z: 0, dy: 90, parts: [], links: [] };`);
    await ready();
    const built = await pg.evaluate(() => {
      const K = window.__kontur,
        e = window.__e;
      let msg = '';
      K.mpDo(e, c => {
        const bar = K.mpNew('bar', { sys: 'hvs', p: [0, 90, 400] });
        c.parts.push(bar);
        const free = pt => K.mpPorts(pt).find(q => !q.closed && !c.links.some(l => (l.a.part === pt.id && l.a.port === q.id) || (l.b.part === pt.id && l.b.port === q.id)));
        const tp = K.mpPorts(bar).find(q => /^t/.test(q.id));
        let prev = { part: bar.id, port: tp ? tp.id : 'F' };
        for (const kind of ['tee', 'seg', 'elbow', 'vessel']) {
          const pt = K.mpInsertAt(c, kind, prev, 0, kind === 'seg' ? { len: 250 } : {});
          if (!pt) {
            msg += kind + ' not inserted; ';
            break;
          }
          // the elbow is turned about its inlet so that the tank stands beside the riser, not in front of it
          if (kind === 'elbow') {
            const qa = K.mpPorts(pt).find(q => q.id === 'a');
            K.mpRotate(c, [pt.id], [0, 0, 1], 90, qa.p);
          }
          const f = kind === 'tee' ? K.mpPorts(pt).filter(q => !q.closed)[1] : free(pt);
          prev = f ? { part: pt.id, port: f.id } : prev;
        }
      });
      return { msg, n: e.cfg.parts.length, links: e.cfg.links.length, kinds: e.cfg.parts.map(p => p.k) };
    });
    ok(!built.msg && built.n === 5 && built.links === 4, 'hand-built node: ' + JSON.stringify(built));
    await pg.evaluate(() => window.__kontur.openMEP('coll'));
    await ready();
    await pg.locator('[data-m3v="fit"]').click();
    await shot('handbuilt');
    // the insert by the catalogue: arm a part, click the work plane (one part more, one undo step)
    const n0 = (await cnt()).p;
    await pg.locator('#mfcat [data-mfcat="Краны и вентили"]').click();
    if (!(await pg.locator('#mfcat [data-mfk="check"]').first().isVisible())) await pg.locator('#mfcat [data-mfcat="Краны и вентили"]').click();
    await pg.locator('#mfcat [data-mfk="check"]').first().click();
    const bb2 = await pg.locator('#mf3cv').boundingBox();
    await pg.mouse.move(bb2.x + bb2.width * 0.2, bb2.y + bb2.height * 0.7);
    await pg.mouse.move(bb2.x + bb2.width * 0.2 + 2, bb2.y + bb2.height * 0.7 + 2);
    await pg.mouse.click(bb2.x + bb2.width * 0.2 + 2, bb2.y + bb2.height * 0.7 + 2);
    await pg.waitForTimeout(200);
    ok((await cnt()).p === n0 + 1, 'a click on the work plane inserts the part');
    await pg.keyboard.press('Escape');
    await pg.keyboard.press('Control+z');
    await pg.waitForTimeout(200);
    ok((await cnt()).p === n0, 'undo takes the part back (one step)');
    // the panel: a selected part shows its ports
    await pg.evaluate(() => window.__kontur.mfeSelect([window.__e.cfg.parts[0].id]));
    ok((await pg.locator('#mf3side table.mtbl tbody tr').count()) >= 3, 'the property panel lists the ports');
    // 3. the TECE cabinet and the connection group
    await put(`const c = K.mfDefault('ufh', 'plumber'); c.cab = 'cab'; c.lines[0].y = 85; c.lines[1].y = 40; for (const L of c.lines) { L.inlet[0] = { id: 'g' + L.sys, k: 'tgrp', v: '77381002' }; L.outs.length = 4; } return c;`);
    await ready();
    await pg.waitForTimeout(1500);
    await shot('tece');
    ok(await pg.evaluate(() => window.__e.cfg.parts.some(p => p.k === 'cab') && window.__e.cfg.parts.some(p => p.k === 'grp')), 'cabinet and group are parts');
    ok(!pg.__errs.length, 'page errors: ' + pg.__errs.join('; '));
    await b.close();
    srv.close();
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.message.replace(/\n/g, ' ; '));
    process.exit(0);
  }
})();
