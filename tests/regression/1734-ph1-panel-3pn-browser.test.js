// ph1 in a real browser (playwright): the front drawing of the demo modern (single-phase) and a test panel 3P+N (the main 3P+N, the surge arrester
// and the fire RCD 4P; a row of six RCBOs under a 3P comb with the blue comb N; a row of six breakers on 1P combs by phases; feed-in terminals on
// the combs) — the «Сборка» drawing and the 3D (the colours of the wires as on the drawing). Pictures tests/out/ph1-*.png; no page errors.
// @timeout 600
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
    const BEFORE = !!process.env.KONTUR_BEFORE;
    const DIST = process.env.KONTUR_DIST || path.join(ROOT, 'dist');
    const OUT = path.join(ROOT, 'tests', 'out');
    const PRE = 'ph1-';
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    const IDS = ['comb-3p-bus', 'em-gr-1p'];
    if (!BEFORE)
      for (const id of IDS)
        ok(fs.existsSync(path.join(DIST, 'models', id + '.kmb')), id + ' is not built (npm run build)');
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
      const pg = await (await b.newContext({ viewport: { width: 1300, height: 1000 } })).newPage();
      const errs = [];
      pg.on('pageerror', e => errs.push(e.message));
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
            V3.ctl.target.copy(t);
            V3.cam.position.copy(t).addScaledVector(dir, dist);
            V3.cam.lookAt(t);
            V3.ctl.update();
            V3.ctl.dispatchEvent({ type: 'change' });
            K.req3 && K.req3();
          },
          { x, y, z, dist, az, el }
        );
      const shot = async name => {
        await pg.waitForTimeout(900);
        await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
        await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, PRE + name + '.png'), timeout: 180000 });
      };
      const openPanel = () =>
        pg.evaluate(async () => {
          const bt = [...document.querySelectorAll('#mbar [data-mi]')].find(e => /Сервис/.test(e.textContent));
          bt.hidden = false;
          bt.click();
          await new Promise(r => setTimeout(r, 300));
          const it = [...document.querySelectorAll('#mbmenu *')].find(
            e => e.children.length < 3 && /^Щит…/.test(e.textContent.trim())
          );
          it.click();
          await new Promise(r => setTimeout(r, 800));
          return !!document.querySelector('#pnSvg');
        });
      // the drawing alone, large: the SVG of the assembly on a page of its own
      const svgShot = async name => {
        const svg = await pg.evaluate(() => document.querySelector('#pnSvg').outerHTML);
        const p2 = await pg.context().newPage();
        await p2.setViewportSize({ width: 1400, height: 1000 });
        await p2.setContent(
          `<html><body style="margin:0;background:#fff">${svg.replace('<svg ', '<svg style="width:1400px;height:auto;display:block" ')}</body></html>`
        );
        await p2.waitForTimeout(300);
        await p2
          .locator('svg')
          .first()
          .screenshot({ path: path.join(OUT, PRE + name + '.png') });
        await p2.close();
      };
      const closeWin = () =>
        pg.evaluate(() => {
          const d = document.querySelector('#mepdlg');
          const x =
            d &&
            [...d.querySelectorAll('button')].find(
              b => /×|Закрыть/.test(b.textContent) || b.getAttribute('aria-label') === 'Закрыть'
            );
          if (x) x.click();
          else if (d) d.remove();
        });
      // ---- the demo modern: the front drawing (single-phase)
      await pg.evaluate(() => window.__kontur.sample('modern'));
      await pg.waitForTimeout(1500);
      ok(await openPanel(), 'modern: the assembly drawing is open');
      await svgShot('asm-modern');
      const stM = await pg.evaluate(() =>
        [...document.querySelectorAll('#pnSvg .pfwire')].map(g => g.getAttribute('data-ph'))
      );
      ok(stM.length > 5, 'modern: wires on the drawing');
      await closeWin();
      // ---- the test panel 3P+N
      await pg.evaluate(() => {
        window.__kontur.sample('flat');
        window.__kontur.setView('3d');
      });
      await idle();
      await pg.waitForTimeout(3000);
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.S.ents.length = 0;
        K.addEnt({
          type: 'wall',
          a: K.P(-500, 100),
          b: K.P(6500, 100),
          th: 200,
          h: 2700,
          z: 0,
          wt: K.S.curWt,
          layer: 'Стены'
        });
        K.S.elec.groups = Array.from({ length: 12 }, (_, i) => ({
          n: i + 1,
          name: 'Группа ' + (i + 1),
          brk: i < 6 ? 'Дифавтомат C16 30 мА' : 'C16',
          cable: 'ВВГнг(А)-LS 3×2,5'
        }));
        // the phases of the breakers of row 3 by hand: 7 8 on L1, 9 10 on L2, 11 12 on L3
        K.S.elec.groups.slice(6).forEach((g, i) => (g.ph = Math.floor(i / 2) + 1));
        const P_ = K.S.x.panel;
        P_.auto = false;
        P_.box = 72;
        P_.cover = false;
        P_.door = 'none';
        P_.autoW = true;
        P_.feedIn = 'clamp';
        P_.comb = { 1: '3p' };
        P_.wires = [];
        let n = 1;
        const m = (k, g, row, extra) => Object.assign({ id: 'm' + n++, k, r: '', g, label: '', row }, extra || {});
        P_.mods = [
          m('mcb4', [], 0, { r: 'C40' }),
          m('surge4', [], 0),
          m('uzo4', [], 0, { head: true, r: '63 А / 100 мА' })
        ];
        for (let g = 1; g <= 6; g++) P_.mods.push(m('rcbo', [g], 1, { r: 'C16 / 30 мА' }));
        for (let g = 7; g <= 12; g++) P_.mods.push(m('mcb1', [g], 2, { r: 'C16' }));
        P_.mods.push(m('nbus', [], 3), m('pebus', [], 3));
        K.addEnt({ type: 'dev', kind: 'panel', p: K.P(1500, 0), rot: 0, z: 1700, layer: 'Электрика' });
        K.changed();
        K.setView('3d');
      });
      await idle();
      await pg.waitForTimeout(9000);
      await cam(1500, -60, 1700, 1150, 0.55, 0.3);
      await shot('3d-wide');
      // the combs of a row: the cable duct above the row hides them from above — hidden for these pictures only
      const ducts = on =>
        pg.evaluate(on => {
          const K = window.__kontur;
          K.V3.scene.traverse(o => {
            if (o.userData && /^Кабель-канал/.test(o.userData.part || '')) o.visible = on;
          });
          K.req3 && K.req3();
        }, on);
      await ducts(false);
      await cam(1430, -30, 1806, 300, 0.3, 0.5);
      await shot('3d-row2-combs');
      await cam(1372, -30, 1810, 140, 0.45, 0.5);
      await shot('3d-feed-in-close');
      await cam(1385, -25, 1808, 160, 1.2, 0.35);
      await shot('3d-comb-n-side');
      await cam(1410, -30, 1681, 280, 0.3, 0.5);
      await shot('3d-row3');
      await ducts(true);
      await cam(1380, -40, 1700, 520, 0.35, 0.25);
      await shot('3d-wires');
      // the front drawing of the test panel
      ok(await openPanel(), 'the test panel: the assembly drawing is open');
      const st = await pg.evaluate(() => {
        const s = document.querySelector('#pnSvg');
        return {
          ph: [...new Set([...s.querySelectorAll('.pfwire')].map(g => g.getAttribute('data-ph')))].sort(),
          combN: s.querySelectorAll('.pncombn').length,
          feed: s.querySelectorAll('.pnfeed').length,
          phases: (document.querySelector('#pnPhases') || {}).textContent || ''
        };
      });
      ok(
        ['1', '2', '3'].every(p => st.ph.includes(p)),
        'the drawing has L1 L2 L3: ' + JSON.stringify(st)
      );
      ok(st.combN === 1 && st.feed >= 4, 'the comb N and the feed-in terminals on the drawing: ' + JSON.stringify(st));
      ok(/L1 .* L2 .* L3 .* перекос \d+ %/.test(st.phases), 'the loads of the phases in the assembly: ' + st.phases);
      await svgShot('asm-3pn');
      for (const id of IDS) ok(hits.includes(id + '.kmb'), id + ' was not requested: ' + hits.join());
      ok(!errs.length, 'page errors: ' + errs.join(' | '));
      console.log('ALL OK');
    } finally {
      await b.close();
      srv.close();
    }
  } catch (err) {
    console.log('ERR', err.stack);
    process.exit(1);
  }
})();
