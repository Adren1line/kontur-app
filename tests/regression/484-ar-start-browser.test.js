// AR start and exit in the browser (iPhone 13): the exit during the camera request stops the camera and nothing hangs on, a second tap while the
// sensors are asked starts no second view, the reason the camera is off stays on the screen and the hint of the free view comes after it.
(async () => {
  try {
    let H;
    try {
      H = require('./ar-browser.js');
    } catch (e) {
      H = require('../ar-browser.js');
    }
    const ok = (c, m) => { if (!c) throw new Error(m); if (process.env.AR_DEBUG) console.log('ok', m); };
    const A = () => window.__kontur.arState();
    // 4) the exit during the camera request: the stream stops, nothing hangs on
    {
      const t = await H.open({ device: 'iPhone 13', sample: 'villa' });
      const { pg } = t;
      await pg.evaluate(() => (window.__gumDelay = 900));
      await pg.evaluate(() => { window.__kontur.arStart(); });
      await pg.waitForSelector('#arView');
      await pg.waitForTimeout(200);
      await H.click(pg, '[data-ar="exit"]');
      await pg.waitForTimeout(1500);
      const r = await pg.evaluate(() => ({ on: window.__kontur.arState().on, view: !!document.querySelector('#arView'), live: window.__streams.flatMap(s => s.getTracks()).filter(x => x.readyState === 'live').length, n: window.__streams.length, raf: window.__kontur.arState().raf }));
      ok(r.n === 1 && r.live === 0, 'the camera tracks are stopped after the exit during the request: ' + JSON.stringify(r));
      ok(!r.on && !r.view && !r.raf, 'no session came back: ' + JSON.stringify(r));
      ok(!t.errs.length, 'no page errors: ' + t.errs.join('|'));
      await t.close();
    }
    // 5) iOS: a second tap while the sensors are asked starts nothing
    {
      const t = await H.open({ device: 'iPhone 13', sample: 'villa', ios: 600 });
      const { pg } = t;
      await pg.evaluate(() => { window.__kontur.arStart(); window.__kontur.arStart(); });
      await pg.waitForTimeout(150);
      await pg.evaluate(() => { window.__kontur.arStart(); });
      await pg.waitForSelector('#arView');
      await pg.waitForTimeout(1500);
      ok(await pg.evaluate(() => document.querySelectorAll('#arView').length === 1 && document.querySelectorAll('#arView video').length === 1), 'one view after the taps');
      await pg.evaluate(() => document.querySelector('[data-ar="exit"]').click());
      await pg.waitForTimeout(500);
      ok(await pg.evaluate(() => !document.querySelector('#arView') && window.__streams.flatMap(s => s.getTracks()).every(x => x.readyState === 'ended')), 'the exit leaves no view and no live camera');
      await t.close();
    }
    // 9) the camera is refused: the reason stays, the hint of the free view comes after it
    {
      const t = await H.open({ device: 'iPhone 13', sample: 'villa', noCam: true });
      const { pg } = t;
      await pg.evaluate(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(Object.assign(new Error('x'), { name: 'NotAllowedError' })); });
      await pg.evaluate(() => { window.__kontur.arStart(); });
      await pg.waitForSelector('#arView');
      await pg.waitForTimeout(1200);
      const m = await pg.evaluate(() => ({ msg: document.querySelector('.armsg').textContent, stat: document.querySelector('.arstat').textContent }));
      ok(/Камера недоступна: доступ к камере запрещён/.test(m.msg), 'the first message is the reason: ' + m.msg);
      ok(/Камера ✕/.test(m.stat) && /запрещён/.test(m.stat), 'the status plaque names the reason: ' + m.stat);
      await pg.waitForTimeout(8500);
      ok(await pg.evaluate(() => /Свободный осмотр/.test(document.querySelector('.armsg').textContent)), 'the hint of the free view comes after it');
      ok(/запрещён/.test(await pg.evaluate(() => document.querySelector('.arstat').textContent)), 'the reason stays in the status');
      await t.close();
    }
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
})();
