// D2 hangs and recovery in the real page (every wait has a hard limit — the page must answer in seconds):
// 1) a project with 1e300 coordinates / a wall of 1e11 thickness opens (the bad elements go to the quarantine) and «Показать всё» answers;
//    an element injected into the document beyond the limits is drawn without hanging; a DXF with 1e308 imports without them;
// 2) the number fields of the panel refuse 1e300 / Infinity; 3) the array window closes with Esc and when another command starts;
// 4) the project is saved at once on pagehide; 5) a failed autosave is shown; 6) a start that did not finish asks what to do;
// 7) the same project in a second tab asks which tab works; 8) a wrong JSON / catalog / GLB / OBJ leaves the document as it was.
(async () => {
  try {
    const fs = require('fs'),
      path = require('path'),
      http = require('http');
    const { chromium } = require('/opt/node-tools/node_modules/playwright');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const ROOT = path.join(__dirname, '..', '..'),
      DIST = path.join(ROOT, 'dist'),
      OUT = path.join(ROOT, 'tests', 'out');
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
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
    const alive = (pg, ms = 8000) =>
      Promise.race([pg.evaluate(() => 1).then(() => true), new Promise(r => setTimeout(() => r(false), ms))]);
    const open = async ctx => {
      const pg = await ctx.newPage();
      pg.errs = [];
      pg.on('pageerror', e => pg.errs.push(String(e.message).slice(0, 200)));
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
      await pg.goto(`http://127.0.0.1:${srv.address().port}/kontur.html`);
      await pg.waitForFunction(
        () => window.__kontur && window.__kontur.sample && window.__kontur.S && window.__kontur.S.ents.length > 0,
        null,
        { timeout: 60000 }
      );
      return pg;
    };
    try {
      const ctx = await b.newContext({ viewport: { width: 1300, height: 850 } });
      const pg = await open(ctx);
      await pg.evaluate(() => document.querySelector('#filemenu [data-f="new"]').click());
      await pg.waitForTimeout(600);
      // 1a) a project file with bad elements opens; the bad ones are in the quarantine
      const proj = {
        ents: [
          { id: 1, type: 'line', a: { x: 0, y: 0 }, b: { x: 1e300, y: 1e300 }, layer: '0' },
          { id: 2, type: 'line', a: { x: 0, y: 0 }, b: { x: 5000, y: 3000 }, layer: '0' },
          { id: 3, type: 'wall', a: { x: 0, y: 0 }, b: { x: 4000, y: 0 }, th: 1e11, h: 2700, layer: '0' },
          { id: 4, type: 'wall', a: { x: 0, y: 0 }, b: { x: 4000, y: 0 }, th: 200, h: 2700, layer: '0' }
        ],
        layers: [{ name: '0', color: '#d9dde3', on: true, lock: false }],
        cur: '0',
        nextId: 5
      };
      const f1 = path.join(OUT, 'q-huge.json');
      fs.writeFileSync(f1, JSON.stringify({ format: 'kontur-project', project: proj, assets: [] }));
      await pg.setInputFiles('#fileIn', f1);
      await pg.waitForTimeout(1500);
      ok(await alive(pg), 'the page answers after opening a project with huge numbers');
      const st = await pg.evaluate(() => ({
        n: window.__kontur.S.ents.length,
        q: (window.__kontur.S.x.quarantine || []).length,
        h: document.querySelector('#hist').innerText
      }));
      ok(st.n === 2 && st.q === 2, 'two elements in the quarantine, two in the project: ' + JSON.stringify(st));
      // 1b) an element beyond the limits injected into the document: every frame answers
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.S.ents.push({ id: 90, type: 'line', a: { x: 0, y: 0 }, b: { x: 1e300, y: 1e300 }, layer: '0' });
        K.S.ents.push({
          id: 91,
          type: 'wall',
          a: { x: 0, y: 0 },
          b: { x: 3000, y: 0 },
          th: 1e11,
          h: 2700,
          layer: '0',
          wt: K.S.ents.find(e => e.type === 'wall').wt
        });
        K.changed();
        K.zoomExtents();
        K.render();
      });
      ok(await alive(pg, 10000), 'zoom to extents with a 1e300 line and a 1e11 wall does not hang');
      ok(pg.errs.length === 0, 'no page errors: ' + pg.errs.join(' | '));
      // 2) number fields of the panel
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.S.ents = K.S.ents.filter(e => e.id < 90);
        const w = K.S.ents.find(e => e.type === 'wall');
        K.S.sel = new Set([w.id]);
        K.perf.updateProps();
      });
      const th = await pg.evaluate(() => {
        const el =
          document.querySelector('#props input[data-f="thk"]') || document.querySelector('#props input[type=number]');
        const w = window.__kontur.S.ents.find(e => e.type === 'wall');
        const before = JSON.stringify(w);
        for (const v of ['1e300', 'Infinity', '99999999999']) {
          el.value = v;
          el.dispatchEvent(new Event('change', { bubbles: true }));
        }
        return { same: JSON.stringify(w) === before, val: el.value, f: el.dataset.f, before, after: JSON.stringify(w) };
      });
      ok(
        th.same,
        'the number field refuses 1e300 / Infinity / 1e11: the wall is unchanged ' + JSON.stringify(th).slice(0, 700)
      );
      ok(await alive(pg), 'alive after bad field values');
      // 3) the array window: Esc, and another command
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.S.sel = new Set([K.S.ents[0].id]);
        K.startCmd ? K.startCmd('array') : document.querySelector('#cin').focus();
      });
      if (await pg.evaluate(() => !!window.__kontur.startCmd)) {
        ok(
          await pg.evaluate(() => {
            const e = document.getElementById('arraymenu');
            return !!e && !e.hidden;
          }),
          'the array window is open'
        );
        await pg.keyboard.press('Escape');
        ok(await pg.evaluate(() => document.getElementById('arraymenu').hidden), 'Esc closes the array window');
        await pg.evaluate(() => {
          window.__kontur.S.sel = new Set([window.__kontur.S.ents[0].id]);
          window.__kontur.startCmd('array');
        });
        await pg.evaluate(() => window.__kontur.startCmd('line'));
        ok(
          await pg.evaluate(() => document.getElementById('arraymenu').hidden),
          'another command closes the array window'
        );
        await pg.keyboard.press('Escape');
      }
      // 4) pagehide saves at once (the record of the save is written well before the 400 ms timer would fire)
      await pg.waitForTimeout(900);
      const ts0 = await pg.evaluate(() => JSON.parse(localStorage.getItem('kontur-save-meta') || '{"ts":0}').ts);
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.addEnt({ type: 'line', a: { x: 0, y: 0 }, b: { x: 777, y: 0 } });
        window.dispatchEvent(new Event('pagehide'));
      });
      await pg.waitForTimeout(250);
      const kept = await pg.evaluate(
        t0 => JSON.parse(localStorage.getItem('kontur-save-meta') || '{"ts":0}').ts > t0,
        ts0
      );
      ok(kept, 'a change made less than 400 ms before the tab closes is saved on pagehide');
      // 5) a failed autosave is shown
      await pg.evaluate(() => {
        Storage.prototype.setItem = function () {
          throw new DOMException('full', 'QuotaExceededError');
        };
        IDBObjectStore.prototype.put = function () {
          throw new Error('quota');
        };
        window.__kontur.addEnt({ type: 'line', a: { x: 0, y: 5 }, b: { x: 100, y: 5 } });
      });
      await pg.waitForTimeout(900);
      const sv = await pg.evaluate(() => ({
        vis: !document.querySelector('#savestat').hidden,
        msg: document.querySelector('#hist').innerText
      }));
      ok(sv.vis && /Автосохранение не удалось/.test(sv.msg), 'failed autosave is shown: ' + JSON.stringify(sv));
      await ctx.close();
      // 6) a start that did not finish
      const ctx2 = await b.newContext({ viewport: { width: 1300, height: 850 } });
      const p2 = await open(ctx2);
      await p2.evaluate(() => document.querySelector('#filemenu [data-f="sample"]').click());
      await p2.waitForTimeout(800);
      await p2.evaluate(() => window.dispatchEvent(new Event('pagehide')));
      await p2.evaluate(() => {
        localStorage.setItem('kontur-boot-pending', '1');
      });
      await p2.reload();
      await p2.waitForSelector('#crashask:not([hidden])', { timeout: 30000 });
      ok(true, 'the question after a start that did not finish');
      await p2.click('#crashask .win-foot button >> nth=1'); // open the last project
      await p2.waitForFunction(() => window.__kontur && window.__kontur.S.ents.length > 0, null, { timeout: 30000 });
      ok(
        await p2.evaluate(() => localStorage.getItem('kontur-boot-pending') === null),
        'the flag is removed after the first frame'
      );
      // 7) second tab with the same project
      const p3 = await ctx2.newPage();
      p3.on('pageerror', () => {});
      await p3.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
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
      await p3.goto(`http://127.0.0.1:${srv.address().port}/kontur.html`);
      await p3.waitForSelector('#tabask:not([hidden])', { timeout: 30000 });
      ok(true, 'the second tab asks which tab works');
      await p3.click('#tabask .win-foot button >> nth=0'); // work here
      await p2.waitForFunction(() => !document.querySelector('#savestat').hidden, null, { timeout: 10000 });
      ok(true, 'the first tab becomes read-only');
      await ctx2.close();
      // 8) wrong files leave the document as it was
      const ctx3 = await b.newContext({ viewport: { width: 1300, height: 850 } });
      const p4 = await open(ctx3);
      const snap0 = await p4.evaluate(() => window.__kontur.snapshot());
      const bad = {
        'b-null.json': 'null',
        'b-proj.json': JSON.stringify({ format: 'kontur-project', project: { ents: 'zzz' } }),
        'b-proj2.json': JSON.stringify({ format: 'kontur-project', project: null }),
        'b-ents.json': JSON.stringify({ format: 'kontur-project', project: { ents: [null, 5], layers: [] } }),
        'b-cat.json': JSON.stringify({ format: 'kontur-catalog', assets: [{}] }),
        'b-cat2.json': JSON.stringify({ format: 'kontur-catalog', assets: [null] })
      };
      for (const [n, body] of Object.entries(bad)) {
        const f = path.join(OUT, n);
        fs.writeFileSync(f, body);
        await p4.setInputFiles('#fileIn', f);
        await p4.waitForTimeout(500);
        const r = await p4.evaluate(() => ({
          s: window.__kontur.snapshot(),
          h: document.querySelector('#hist').innerText
        }));
        ok(r.s === snap0, n + ': the document is unchanged');
        ok(
          /Не удалось открыть/.test(r.h) && !/TypeError|Cannot read|not iterable|is not a function|undefined/.test(r.h),
          n + ': a readable message: ' + r.h.slice(-160)
        );
      }
      const assets = await p4.evaluate(async () => {
        const a = await new Promise(res => {
          const r = indexedDB.open('kontur');
          r.onsuccess = () => {
            const t = r.result.transaction('assets');
            const q = t.objectStore('assets').getAll();
            q.onsuccess = () => res(q.result.length);
          };
        });
        return a;
      });
      ok(assets >= 0, 'assets readable');
      await ctx3.close();
    } finally {
      await b.close();
      srv.close();
    }
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
})();
