// 3D constructor of the collector node, the keyboard and the commands in a real browser (BUGS-A 2, 5, 6, 7 and the small ones): the keys work when the focus is on
// a button (Ctrl+Z, Del, Ctrl+A), Backspace in a command does not delete the parts, «10,5» is ten and a half, the node list shows the type after a template,
// «Вписать» keeps a tall node in the view, the port of the part that is not selected is taken at a common point of the ports.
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
    });
    await pg.evaluate(() => window.__kontur.openMEP('coll'));
    await pg.waitForSelector('#mf3cv', { timeout: 20000 });
    await pg.waitForTimeout(1200);
    const node = () => pg.evaluate(() => { const K = window.__kontur; const e = K.S.ents.find(x => x.id === K.MFE.id); return JSON.parse(JSON.stringify(e.cfg)); });
    const cnt = async () => (await node()).parts.length;
    const ctr = id => pg.evaluate(id => {
      const K = window.__kontur;
      const ms = K.MF3.meshes.filter(m => m.addr && m.addr.split('|')[0] === id);
      const m = ms[0];
      const c = [0, 1, 2].map(i => (m.mn[i] + m.mx[i]) / 2);
      const p = K.mf3Proj(c);
      const rc = K.MF3.cv.getBoundingClientRect();
      return { x: rc.left + p.x, y: rc.top + p.y };
    }, id);
    // 2. the keys with the focus on a button
    let n = await node();
    const balls = n.parts.filter(p => p.k === 'ball');
    const n0 = n.parts.length;
    await pg.evaluate(id => window.__kontur.mfeSelect([id]), balls[0].id);
    await pg.locator('[data-m3v="front"]').click();
    ok(await pg.evaluate(() => document.activeElement.tagName === 'BUTTON'), 'the focus is on a button');
    await pg.keyboard.press('Delete');
    await pg.waitForTimeout(200);
    ok((await cnt()) === n0 - 1, 'Delete works with the focus on a button');
    await pg.keyboard.press('Control+z');
    await pg.waitForTimeout(200);
    ok((await cnt()) === n0, 'Ctrl+Z works with the focus on a button');
    await pg.keyboard.press('Control+a');
    await pg.waitForTimeout(100);
    ok((await pg.evaluate(() => window.__kontur.MFE.sel.length)) === n0, 'Ctrl+A selects all with the focus on a button');
    await pg.evaluate(() => window.__kontur.mfeSelect([]));
    // a field keeps its keys: Backspace in the search field does not touch the parts
    await pg.evaluate(id => window.__kontur.mfeSelect([id]), balls[1].id);
    await pg.locator('#mfeq').click();
    await pg.keyboard.type('кран');
    await pg.keyboard.press('Backspace');
    ok((await cnt()) === n0 && (await pg.locator('#mfeq').inputValue()) === 'кра', 'Backspace in a field edits the field');
    await pg.locator('#mfeq').fill('');
    await pg.locator('#mfeq').blur();
    // 2, 7. Backspace in «Перенести» does not delete; «10,5» moves by ten and a half
    const b2 = balls[2];
    await pg.evaluate(id => window.__kontur.mfeSelect([id]), b2.id);
    await pg.locator('[data-mfe="move"]').first().click();
    const c2 = await ctr(b2.id);
    await pg.mouse.move(c2.x, c2.y);
    await pg.mouse.click(c2.x, c2.y);
    await pg.mouse.move(c2.x + 40, c2.y);
    ok(await pg.evaluate(() => window.__kontur.MFE.tool && window.__kontur.MFE.tool.ph === 'to'), 'the base point is taken');
    await pg.keyboard.press('Backspace');
    await pg.waitForTimeout(150);
    ok((await cnt()) === n0, 'Backspace in a command does not delete the parts');
    await pg.keyboard.press('Delete');
    await pg.waitForTimeout(150);
    ok((await cnt()) === n0, 'Delete in a command does not delete the parts either');
    const before = (await node()).parts.find(p => p.id === b2.id).p;
    await pg.keyboard.type('10,5');
    ok((await pg.locator('#mf3dyn').inputValue()) === '10,5', 'the typed text is in the field');
    ok(/dx dy dz/.test(await pg.locator('#mf3dynl').textContent()), 'the hint of the field: numbers through a space');
    await pg.keyboard.press('Enter');
    await pg.waitForTimeout(300);
    const after = (await node()).parts.find(p => p.id === b2.id).p;
    const d = Math.hypot(after[0] - before[0], after[1] - before[1], after[2] - before[2]);
    ok(Math.abs(d - 10.5) < 0.3, 'moved by 10,5 mm, not by 10: ' + d);
    // three numbers through «;»
    await pg.evaluate(id => window.__kontur.mfeSelect([id]), b2.id);
    await pg.locator('[data-mfe="move"]').first().click();
    await pg.mouse.move(c2.x, c2.y);
    await pg.mouse.click(c2.x, c2.y);
    await pg.mouse.move(c2.x + 30, c2.y);
    await pg.keyboard.type('2,5;0;4');
    await pg.keyboard.press('Enter');
    await pg.waitForTimeout(300);
    const a3 = (await node()).parts.find(p => p.id === b2.id).p;
    ok(Math.abs(a3[0] - after[0] - 2.5) < 0.3 && Math.abs(a3[1] - after[1]) < 0.3 && Math.abs(a3[2] - after[2] - 4) < 0.3, 'dx;dy;dz: ' + JSON.stringify([a3, after]));
    await pg.keyboard.press('Escape');
    // 6. the node list shows the type after a template
    ok((await pg.locator('#mfNode option').count()) >= 2, 'several nodes: the list is shown');
    const label0 = await pg.locator('#mfNode option:checked').textContent();
    await pg.evaluate(() => {
      const K = window.__kontur;
      K.MFE.tplSel = { type: 'heat', mode: 'plumber', preset: 'basic' };
      window.confirm = () => true;
    });
    await pg.evaluate(() => window.__kontur.mfeCmd('tpl'));
    await pg.waitForTimeout(400);
    const label1 = await pg.locator('#mfNode option:checked').textContent();
    ok(/Отопление/.test(label1) && label1 !== label0, 'the node list shows the new type: ' + label0 + ' → ' + label1);
    // 5. «Вписать» keeps a tall node in the view (the vertical field of view, the aspect of the canvas)
    await pg.evaluate(() => {
      const K = window.__kontur;
      const e = K.S.ents.find(x => x.id === K.MFE.id);
      K.mpDo(e, c => {
        const p = c.parts.find(x => x.k === 'ball' || x.k === 'ballbf');
        p.p = [p.p[0], p.p[1], p.p[2] + 2500];
      });
      K.mfeSelect([]);
    });
    await pg.evaluate(() => window.__kontur.openMEP('coll'));
    await pg.waitForSelector('#mf3cv');
    await pg.waitForTimeout(800);
    for (const vp of [
      { width: 1400, height: 900 },
      { width: 1100, height: 760 }
    ]) {
      await pg.setViewportSize(vp);
      await pg.waitForTimeout(300);
      await pg.locator('[data-m3v="fit"]').click();
      await pg.waitForTimeout(300);
      const out = await pg.evaluate(() => {
        const K = window.__kontur;
        const g = K.MF3.lay;
        const r = K.MF3.cv.getBoundingClientRect();
        let bad = 0;
        for (const x of [g.xMin, g.xMax])
          for (const y of [0, g.yMax])
            for (const z of [g.zMin, g.zMax]) {
              const q = K.mf3Proj([x, y, z]);
              if (!q.ok || q.x < 0 || q.x > r.width || q.y < 0 || q.y > r.height) bad++;
            }
        return { bad, h: g.zMax - g.zMin, w: r.width, hh: r.height };
      });
      ok(out.h > 2500 && out.bad === 0, `the whole node is in the view after «Вписать» (${vp.width}×${vp.height}): ` + JSON.stringify(out));
    }
    await pg.screenshot({ path: path.join(OUT, 'mf-fit-tall.png') });
    // the small ones: two ports at one point — the port of the part that is not selected is taken
    await pg.evaluate(() => {
      const K = window.__kontur;
      const e = K.S.ents.find(x => x.id === K.MFE.id);
      K.mpDo(e, c => {
        c.parts = [];
        c.links = [];
        const A = K.mpNew('ball', { sys: 'hvs', p: [0, 90, 400] });
        const B = K.mpNew('ball', { sys: 'hvs', p: [0, 90, 400] });
        const pa = K.mpPorts(A).find(q => q.id === 'b');
        B.p = [A.p[0] + (pa.p[0] - K.mpPorts(B).find(q => q.id === 'a').p[0]), A.p[1], A.p[2]];
        c.parts.push(A, B);
      });
    });
    await pg.evaluate(() => window.__kontur.openMEP('coll'));
    await pg.waitForSelector('#mf3cv');
    await pg.waitForTimeout(800);
    await pg.locator('[data-m3v="fit"]').click();
    const ids = await pg.evaluate(() => window.__kontur.S.ents.find(x => x.id === window.__kontur.MFE.id).cfg.parts.map(p => p.id));
    const pick = async (sel, tool) => {
      await pg.evaluate(([sel, tool]) => { window.__kontur.mfeSelect(sel); window.__kontur.mfeCmd(tool); }, [sel, tool]);
      const pt = await pg.evaluate(ids => {
        const K = window.__kontur;
        const e = K.S.ents.find(x => x.id === K.MFE.id);
        const A = e.cfg.parts.find(p => p.id === ids[0]);
        const q = K.mpPorts(A).find(q => q.id === 'b');
        const p = K.mf3Proj(q.p);
        const rc = K.MF3.cv.getBoundingClientRect();
        return { x: rc.left + p.x, y: rc.top + p.y };
      }, ids);
      await pg.mouse.move(pt.x, pt.y);
      await pg.mouse.click(pt.x, pt.y);
      const t = await pg.evaluate(() => window.__kontur.MFE.tool && window.__kontur.MFE.tool.a);
      await pg.keyboard.press('Escape');
      return t && t.part;
    };
    const first = await pick([], 'conn');
    const sel0 = await pick([ids[0]], 'conn');
    const sel1 = await pick([ids[1]], 'conn');
    ok(sel0 === ids[1] && sel1 === ids[0], 'the port of the part that is not selected: ' + JSON.stringify([sel0, sel1, ids]));
    ok(first === (await pick([], 'conn')), 'without a selection the same port every time');
    ok(!pg.__errs.length, 'page errors: ' + pg.__errs.join('; '));
    await b.close();
    srv.close();
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.message.replace(/\n/g, ' ; '));
    process.exit(0);
  }
})();
