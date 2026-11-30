// AR session in the browser (fake camera, mocked sensors, iPhone 13): every entry starts clean (a panel left open, the focus, the plaque),
// the note form closes after «Сохранить», «Отмена» of the binding returns the camera and the model, a late sensor answer removes the
// «do not respond» message, a tap beside an open panel closes it and changes nothing. The rest (camera request, double start, refused camera) — test 484.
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
    // 1, 2, 6, 8, 10 — on a phone with the camera
    {
      const t = await H.open({ device: 'iPhone 13', sample: 'villa' });
      const { pg } = t;
      await H.enter(pg);
      const A0 = await pg.evaluate(() => window.__kontur.arState().pos.slice());
      // 1) leave with a panel open, come back: the crosshair works
      await H.click(pg, '[data-ar="notes"]');
      ok(await pg.evaluate(() => window.__kontur.arState().panel === 'notes'), 'the notes panel is open');
      await H.click(pg, '[data-ar="exit"]');
      ok(await pg.evaluate(() => !document.querySelector('#arView') && window.__kontur.arState().panel === null && !window.__kontur.arState().on), 'the exit clears the session');
      await H.enter(pg);
      ok(await pg.evaluate(() => { const a = window.__kontur.arState(); return a.panel === null && !a.info && a.tool === 'look' && !a.calib && !a.joy; }), 'a new entry starts clean');
      await H.aim(pg, [A0[0], 0, A0[2] - 1.5]);
      ok(await pg.evaluate(() => !!window.__kontur.arState().focus && document.querySelector('.arcross').classList.contains('hit')), 'after the re-entry the crosshair picks again');
      // 2) the note: after «Сохранить» the panel is gone and the crosshair lives
      await H.click(pg, '[data-ar="notehere"]');
      ok(await pg.evaluate(() => window.__kontur.arState().panel === 'noteform'), 'the form is open');
      await pg.fill('[data-arnt]', 'Проверка');
      await H.click(pg, '[data-arnsave]');
      await pg.waitForTimeout(400);
      ok(await pg.evaluate(() => window.__kontur.arState().panel === null && !document.querySelector('.arpanel')), 'after «Сохранить» the panel is closed and AR.panel is empty');
      await H.aim(pg, [A0[0], 0, A0[2] - 1.5]);
      ok(await pg.evaluate(() => !!window.__kontur.arState().focus), 'after the note the crosshair works');
      // 10) a tap beside an open panel closes it and keeps the selection and the path
      const id = await pg.evaluate(() => window.__kontur.S.ents.find(e => e.type === 'pipe' && e.sys === 'hvs').id);
      await pg.evaluate(id => window.__kontur.selectAndShow(id), id);
      await pg.waitForTimeout(500);
      await H.click(pg, '[data-ar="layers"]');
      const before = await pg.evaluate(() => ({ sel: [...window.__kontur.S.sel], path: !!window.__kontur.flowFxState.path, msg: window.__kontur.arState().msgEl.textContent }));
      await pg.mouse.click(40, 300);
      await pg.waitForTimeout(300);
      const after = await pg.evaluate(() => ({ sel: [...window.__kontur.S.sel], path: !!window.__kontur.flowFxState.path, msg: window.__kontur.arState().msgEl.textContent, panel: window.__kontur.arState().panel, has: !!document.querySelector('.arpanel') }));
      ok(!after.has && after.panel === null, 'a tap beside the panel closes it');
      ok(after.sel.join() === before.sel.join() && after.path === before.path && !/снято/i.test(after.msg), 'and changes nothing else: ' + JSON.stringify(after));
      // a note form with typed text survives a stray tap; an empty one closes
      await H.aim(pg, [A0[0], 0, A0[2] - 1.5]);
      await H.click(pg, '[data-ar="notehere"]');
      await pg.fill('[data-arnt]', 'Не потерять');
      await pg.mouse.click(40, 300);
      await pg.waitForTimeout(300);
      ok(await pg.evaluate(() => window.__kontur.arState().panel === 'noteform' && document.querySelector('[data-arnt]').value === 'Не потерять'), 'a tap beside the form with text changes nothing');
      await pg.fill('[data-arnt]', '');
      await pg.mouse.click(40, 300);
      await pg.waitForTimeout(300);
      ok(await pg.evaluate(() => window.__kontur.arState().panel === null && !document.querySelector('.arpanel')), 'a tap beside an empty form closes it');
      // 6) the binding and «Отмена»: the camera and the model are where they were
      await pg.evaluate(() => { const a = window.__kontur.arState(); a.pos = [a.pos[0] + 1.3, a.pos[1], a.pos[2] - 0.7]; });
      const s0 = await pg.evaluate(() => { const a = window.__kontur.arState(); return { pos: a.pos.slice(), m: a.world.matrix.elements.slice() }; });
      await H.click(pg, '[data-ar="calib"]');
      ok(await pg.evaluate(() => window.__kontur.arState().pos[0] === 0), 'the binding starts from the origin');
      await H.click(pg, '[data-ar="calibx"]');
      const s1 = await pg.evaluate(() => { const a = window.__kontur.arState(); return { pos: a.pos.slice(), m: a.world.matrix.elements.slice() }; });
      ok(JSON.stringify(s0.pos) === JSON.stringify(s1.pos), 'cancel returns the camera: ' + s0.pos + ' / ' + s1.pos);
      ok(s0.m.every((v, i) => Math.abs(v - s1.m[i]) < 1e-9), 'cancel returns the model');
      // after a real binding the cancel of the next one keeps the binding and the place
      await H.click(pg, '[data-ar="calib"]');
      for (const F of [[-1, 0, -2], [1, 0, -2], [-1, 0, -4]]) { await H.aim(pg, F); await H.click(pg, '[data-ar="mark"]'); }
      await pg.waitForFunction(() => window.__kontur.arState().solved, null, { timeout: 30000 });
      await pg.evaluate(() => { const a = window.__kontur.arState(); a.pos = [a.pos[0] + 0.4, a.pos[1], a.pos[2] + 0.2]; });
      const s2 = await pg.evaluate(() => { const a = window.__kontur.arState(); return { pos: a.pos.slice(), m: a.world.matrix.elements.slice() }; });
      await H.click(pg, '[data-ar="calib"]');
      await H.click(pg, '[data-ar="calibx"]');
      const s3 = await pg.evaluate(() => { const a = window.__kontur.arState(); return { pos: a.pos.slice(), m: a.world.matrix.elements.slice(), solved: !!a.solved }; });
      ok(s3.solved && JSON.stringify(s2.pos) === JSON.stringify(s3.pos) && s2.m.every((v, i) => Math.abs(v - s3.m[i]) < 1e-9), 'cancel of a repeated binding keeps the view');
      // 8) the sensors answer late: the message goes away
      await H.click(pg, '[data-ar="exit"]');
      await pg.evaluate(() => { window.__kontur.arStart(); });
      await pg.waitForSelector('#arView');
      await pg.waitForTimeout(2800);
      ok(await pg.evaluate(() => /Датчики поворота не отвечают/.test(document.querySelector('.armsg').textContent)), 'no sensor events: the message is shown');
      ok(await pg.evaluate(() => window.__kontur.arState().mode === 'free'), 'the free mode');
      await H.aim(pg, [0, 1, -3]);
      ok(await pg.evaluate(() => !/Датчики поворота не отвечают/.test(document.querySelector('.armsg').textContent) && window.__kontur.arState().mode === 'gyro'), 'the first event removes the message and returns the gyro mode');
      ok(!t.errs.length, 'no page errors: ' + t.errs.join('|'));
      await t.close();
    }
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
})();
