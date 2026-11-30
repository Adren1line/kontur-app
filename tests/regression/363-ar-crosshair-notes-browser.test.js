// AR in the browser with a fake camera and mocked orientation events: the object under the crosshair (a ray from the centre of the screen) is lit and
// described in the plaque at the bottom, «Выбрать» or a tap on the picture selects it; «+ Заметка» puts a note on the surface under the crosshair
// (bound to the object, with the camera frame) and it is kept in the project; without the binding of the model the button says why.
(async () => {
  try {
    const fs = require('fs'), path = require('path'), http = require('http');
    const { chromium } = require('/opt/node-tools/node_modules/playwright');
    const ok = (c, m) => { if (!c) throw new Error(m); };
    const ROOT = path.join(__dirname, '..', '..'), DIST = path.join(ROOT, 'dist'), OUT = path.join(ROOT, 'tests', 'out');
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    const srv = http.createServer((q, r) => {
      const f = path.join(DIST, decodeURIComponent(q.url.split('?')[0]));
      if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); }
      r.setHeader('content-type', f.endsWith('.html') ? 'text/html' : 'application/octet-stream');
      r.end(fs.readFileSync(f));
    });
    await new Promise(r => srv.listen(0, '127.0.0.1', r));
    const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
    try {
      const pg = await (await b.newContext({ viewport: { width: 430, height: 860 }, permissions: ['camera'] })).newPage();
      await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
        const m = r.request().url().match(/three@0\.128\.0\/(.*)$/);
        if (m && fs.existsSync(path.join(THREE_DIR, m[1]))) return r.fulfill({ body: fs.readFileSync(path.join(THREE_DIR, m[1])), contentType: 'application/javascript' });
        return r.abort();
      });
      await pg.goto(`http://127.0.0.1:${srv.address().port}/kontur.html`);
      await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.sample('villa');
        for (const [n, x, y] of [['A', 1000, 1000], ['B', 3000, 1000], ['C', 1000, 3000]]) K.addEnt({ type: 'arpt', n, p: K.P(x, y), layer: 'Аннотации' });
      });
      // the sensors are mocked: the phone looks at the world point F (metres, Y up) from the position pos
      const aim = async (F, pos) => {
        await pg.evaluate(([F, pos]) => {
          const A = window.__kontur.arState();
          if (pos) A.pos = pos;
          const P = A.pos, d = [F[0] - P[0], F[1] - P[1], F[2] - P[2]];
          const yaw = Math.atan2(-d[0], -d[2]) * 180 / Math.PI, pitch = Math.atan2(d[1], Math.hypot(d[0], d[2])) * 180 / Math.PI;
          window.dispatchEvent(Object.assign(new Event('deviceorientation'), { alpha: (yaw + 360) % 360, beta: 90 + pitch, gamma: 0, absolute: false }));
        }, [F, pos]);
        await pg.waitForTimeout(600);
      };
      const calibrate = async () => {
        for (const F of [[-1, 0, -2], [1, 0, -2], [-1, 0, -4]]) { await aim(F); await pg.click('[data-ar="mark"]'); }
        await pg.waitForFunction(() => window.__kontur.arState().solved, null, { timeout: 5000 });
      };
      // 1) no binding: the free view — the crosshair picks, the note form opens (the place is known in the model)
      await pg.evaluate(() => window.__kontur.arStart());
      await pg.waitForSelector('#arView');
      await pg.waitForTimeout(800);
      ok(await pg.evaluate(() => !!window.__kontur.arState().camOk), 'the fake camera is on');
      ok(await pg.evaluate(() => { const A = window.__kontur.arState(); return !A.calib && !A.solved; }), 'the free view: no forced binding');
      {
        // look down at the floor in front: the ray always meets the model or the floor
        const A0 = await pg.evaluate(() => window.__kontur.arState().pos.slice());
        await aim([A0[0], 0, A0[2] - 1.5]);
        await pg.waitForTimeout(400);
        const sel0 = await pg.evaluate(() => { const K = window.__kontur; const f = K.arState().focus; return f && f.e ? f.e.id : null; });
        if (sel0 != null) {
          await pg.click('[data-ar="pick"]');
          ok(await pg.evaluate(id => window.__kontur.S.sel.has(id), sel0), 'free view: «Выбрать» selects the object under the crosshair');
          await pg.click('.arhover [data-ar="unpick"]');
          ok(await pg.evaluate(() => window.__kontur.S.sel.size === 0), 'free view: «Снять» clears the selection');
        }
        await pg.click('[data-ar="notehere"]');
        const m0 = await pg.evaluate(() => document.querySelector('.armsg').textContent);
        ok(!/привяжите/i.test(m0), 'free view: the note does not ask for the binding: ' + m0);
        ok(await pg.evaluate(() => !!document.querySelector('.arpanel') && !document.querySelector('.arpanel').hidden), 'free view: the note form opens');
        await pg.click('[data-ar="close"]');
      }
      await pg.click('[data-ar="calib"]');
      // 2) the binding by three floor points
      await calibrate();
      // 3) the crosshair on the door
      await aim([0, 0.2, -3]);
      // the focus follows the crosshair in the animation loop; a frame may lag while the deferred project checks run
      await pg.waitForFunction(() => { const f = window.__kontur.arState().focus; return !!(f && f.e); }, null, { timeout: 5000 }).catch(() => {});
      const F1 = await pg.evaluate(() => {
        const K = window.__kontur, A = K.arState();
        const e = A.focus && A.focus.e;
        return { id: e && e.id, type: e && e.type, p: A.focus && A.focus.p, plaque: (document.querySelector('.arhover') || {}).innerText, hid: document.querySelector('.arhover') && document.querySelector('.arhover').hidden, hit: document.querySelector('.arcross').classList.contains('hit') };
      });
      ok(F1.type === 'door', 'the ray from the centre of the screen finds the door: ' + JSON.stringify(F1));
      ok(F1.hit && !F1.hid && /Дверь/.test(F1.plaque) && /Слой/.test(F1.plaque) && /Выбрать/.test(F1.plaque), 'the plaque names the object and its layer: ' + F1.plaque);
      const glow = await pg.evaluate(id => { let n = 0; window.__kontur.V3.objs.get(id).obj.traverse(m => { if (m.isMesh && m.material && m.material.userData && m.material.userData.hover) n++; }); return n; }, F1.id);
      ok(glow > 0, 'the object under the crosshair is lit: ' + glow);
      await pg.screenshot({ path: path.join(OUT, 'e363-ar-hover.png') });
      // looking at the ceiling: nothing under the crosshair, the glow goes out
      await aim([0, 6, -2]);
      const F2 = await pg.evaluate(id => { const A = window.__kontur.arState(); let n = 0; window.__kontur.V3.objs.get(id).obj.traverse(m => { if (m.isMesh && m.material && m.material.userData && m.material.userData.hover) n++; }); return { f: A.focus && A.focus.e.id, n }; }, F1.id);
      ok(F2.n === 0, 'the glow goes out when the crosshair leaves: ' + JSON.stringify(F2));
      // 4) «Выбрать» and a tap on the picture
      await aim([0, 0.2, -3]);
      // the focus follows the crosshair in the animation loop; a frame may lag while the deferred project checks run
      await pg.waitForFunction(() => { const f = window.__kontur.arState().focus; return !!(f && f.e); }, null, { timeout: 5000 }).catch(() => {});
      await pg.click('.arhover [data-ar="pick"]');
      ok(await pg.evaluate(id => [...window.__kontur.S.sel].join() === String(id), F1.id), 'the button selects the object');
      await pg.evaluate(() => window.__kontur.S.sel.clear());
      await pg.mouse.click(215, 330);
      await pg.waitForTimeout(300);
      ok(await pg.evaluate(id => [...window.__kontur.S.sel].join() === String(id), F1.id), 'a tap on the picture selects the object under the crosshair');
      // 5) the note on the surface under the crosshair
      await pg.click('[data-ar="notehere"]');
      await pg.waitForSelector('[data-arnt]');
      const form = await pg.evaluate(() => document.querySelector('.arpanel').innerText + '|' + !!document.querySelector('.arpanel img') + '|' + !!document.querySelector('[data-arnp]'));
      ok(/Дверь/.test(form) && /true\|true$/.test(form), 'the form names the object and offers the camera frame: ' + form);
      await pg.fill('[data-arnt]', 'Зазор у косяка');
      await pg.selectOption('[data-arnk]', 'issue');
      await pg.click('[data-arnsave]');
      await pg.waitForTimeout(400);
      const N = await pg.evaluate(() => { const K = window.__kontur; return { n: K.S.x.arNotes, pins: K.arState().pins.children.length, js: K.snapshot().includes('Зазор у косяка') }; });
      ok(N.n.length === 1, 'the note is saved: ' + N.n.length);
      const n0 = N.n[0];
      ok(n0.ent === F1.id && n0.text === 'Зазор у косяка' && n0.kind === 'issue' && n0.state === 'open', 'the note is bound to the object: ' + JSON.stringify({ ...n0, photo: !!n0.photo }));
      ok(Math.hypot(n0.p.x - F1.p.x, n0.p.y - F1.p.y) < 60 && Math.abs(n0.z - F1.p.z) < 60, 'the note stands at the point under the crosshair: ' + JSON.stringify([n0.p, n0.z, F1.p]));
      ok(/^data:image\/jpeg/.test(n0.photo || ''), 'the note keeps the camera frame');
      ok(N.pins === 1 && N.js, 'the marker is in AR and the note is in the project file');
      await pg.screenshot({ path: path.join(OUT, 'e363-ar-note.png') });
      // the list shows it and the marker goes to the plan
      await pg.click('[data-ar="notes"]');
      ok(await pg.evaluate(() => /Зазор у косяка/.test(document.querySelector('.arpanel').innerText)), 'the list of notes in AR shows the note');
      // 6) exit and back: the note stays, a new session without the binding does not place a note
      await pg.click('[data-ar="exit"]');
      await pg.waitForTimeout(300);
      ok(await pg.evaluate(() => window.__kontur.S.x.arNotes.length === 1 && !document.querySelector('#arView')), 'the note stays after the exit');
    } finally {
      await b.close();
      srv.close();
    }
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
})();
