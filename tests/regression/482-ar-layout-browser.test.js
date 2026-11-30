// AR layout on an iPhone 13 in portrait and in landscape: the panels (layers, more, notes, the note form) are tall enough to work with and
// scroll, do not lie on the status plaque or on the plaque of the object, the hint is clear of the crosshair; the note form hides «Состояние»
// for information and questions; the joystick speed is metres per second; the button of the sensors has a clear name.
(async () => {
  try {
    let H;
    try {
      H = require('./ar-browser.js');
    } catch (e) {
      H = require('../ar-browser.js');
    }
    const fs = require('fs'), path = require('path');
    const ok = (c, m) => { if (!c) throw new Error(m); if (process.env.AR_DEBUG) console.log('ok', m); };
    const rect = sel => `(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e || e.hidden || !e.offsetParent && getComputedStyle(e).position !== 'fixed') return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, r: b.right, b: b.bottom, w: b.width, h: b.height, sh: e.scrollHeight }; })()`;
    const hit = (a, b) => a && b && a.x < b.r && a.r > b.x && a.y < b.b && a.b > b.y;
    for (const dev of ['iPhone 13', 'iPhone 13 landscape']) {
      const land = /landscape/.test(dev);
      const t = await H.open({ device: dev, sample: 'villa' });
      const { pg } = t;
      const shot = n => pg.screenshot({ path: path.join(H.OUT, `e482-${land ? 'land' : 'port'}-${n}.png`) });
      await H.enter(pg);
      const A0 = await pg.evaluate(() => window.__kontur.arState().pos.slice());
      await H.aim(pg, [A0[0], 0, A0[2] - 2]);
      const vh = await pg.evaluate(() => innerHeight);
      // the hint is clear of the crosshair, even a long one
      await pg.evaluate(() => { const m = document.querySelector('.armsg'); m.textContent = 'Свободный осмотр: джойстик — ходить по модели, перекрестие — выбрать объект. «Привязка» совместит модель с помещением. Ещё одна строка, чтобы текст был длинным и занял несколько строк.'; });
      let cross = await pg.evaluate(rect('.arcross')), msg = await pg.evaluate(rect('.armsg'));
      ok(!hit(cross, msg), (land ? 'landscape' : 'portrait') + ': the hint is clear of the crosshair: ' + JSON.stringify([cross, msg]));
      await pg.evaluate(() => (document.querySelector('.armsg').textContent = ''));
      for (const [n, sel] of [['layers', '[data-ar="layers"]'], ['more', '[data-ar="more"]'], ['notes', '[data-ar="notes"]']]) {
        await H.click(pg, sel);
        await pg.waitForTimeout(250);
        const p = await pg.evaluate(rect('.arpanel')), st = await pg.evaluate(rect('.arstat')), hv = await pg.evaluate(rect('.arhover'));
        ok(p && p.h >= Math.min(p.sh, vh * (land ? 0.7 : 0.4)) - 2, `${dev}: the ${n} panel is tall enough (${p && p.h} of ${vh})`);
        ok(!hit(p, st) && !hit(p, hv), `${dev}: the ${n} panel does not lie on the status or the plaque: ${JSON.stringify([p, st, hv])}`);
        ok(p.b <= vh + 1 && p.y >= 0, `${dev}: the ${n} panel is on the screen`);
        if (land) ok(p.w <= 360 && p.x > 400, 'landscape: the panel stands on the right');
        await shot(n);
        await H.click(pg, sel);
      }
      // the note form: reachable, the state is hidden for information and questions, shown for a problem and a task
      await H.click(pg, '[data-ar="notehere"]');
      await pg.waitForSelector('[data-arnt]');
      const stateShown = () => pg.evaluate(() => { const l = document.querySelector('[data-arnst]').closest('label'); return !l.hidden && getComputedStyle(l).display !== 'none'; });
      for (const [k, want] of [['info', false], ['issue', true], ['question', false], ['task', true]]) {
        await pg.selectOption('[data-arnk]', k);
        ok((await stateShown()) === want, `${dev}: the state field for «${k}» is ${want ? 'shown' : 'hidden'}`);
      }
      await pg.selectOption('[data-arnk]', 'issue');
      const sv = await pg.evaluate(() => { const b = document.querySelector('[data-arnsave]'); b.scrollIntoView(); const r = b.getBoundingClientRect(); const p = document.querySelector('.arpanel').getBoundingClientRect(); return { y: r.y, b: r.bottom, py: p.y, pb: p.bottom, vh: innerHeight }; });
      ok(sv.y >= sv.py - 1 && sv.b <= sv.pb + 1 && sv.b <= sv.vh, `${dev}: «Сохранить» is inside the panel and the screen: ` + JSON.stringify(sv));
      await shot('noteform');
      await H.click(pg, '[data-ar="close"]');
      // the plaque of an object and a panel together
      await pg.evaluate(() => (window.__kontur.arState().focusT = 0));
      await H.aim(pg, [A0[0], 0, A0[2] - 1.5]);
      await H.click(pg, '[data-ar="pick"]');
      await H.click(pg, '[data-ar="layers"]');
      await pg.waitForTimeout(300);
      const p2 = await pg.evaluate(rect('.arpanel')), hv2 = await pg.evaluate(rect('.arhover'));
      ok(!hit(p2, hv2), `${dev}: the panel and the plaque of the selected object do not overlap: ${JSON.stringify([p2, hv2])}`);
      await shot('panel-plaque');
      await H.click(pg, '[data-ar="layers"]');
      // the binding screen
      await H.click(pg, '[data-ar="calib"]');
      await pg.waitForTimeout(200);
      await shot('calib');
      await H.click(pg, '[data-ar="calibx"]');
      // the joystick: a fixed distance in a second, whatever the frame rate
      const sp = await pg.evaluate(async () => {
        const a = window.__kontur.arState();
        const p0 = a.pos.slice();
        a.joy = { x: 0, y: -1 };
        const t0 = performance.now();
        await new Promise(r => setTimeout(r, 1000));
        a.joy = null;
        const dt = (performance.now() - t0) / 1000;
        return Math.hypot(a.pos[0] - p0[0], a.pos[2] - p0[2]) / dt;
      });
      ok(sp > 0.4 && sp < 1.6, `${dev}: the joystick walks ~1.2 m/s: ${sp.toFixed(2)}`);
      if (!land) {
        // the button of the sensors
        const lab = await pg.evaluate(() => { const b = document.querySelector('.arperm'); return b && b.textContent; });
        ok(/^Разрешить датчики$/.test(lab || ''), 'the button of the sensors: ' + lab);
      }
      ok(!t.errs.length, 'no page errors: ' + t.errs.join('|'));
      await t.close();
    }
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
})();
