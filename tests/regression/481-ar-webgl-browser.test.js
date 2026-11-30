// WebGL contexts of AR: twenty entries and exits make no more than one context of their own (the 3D window keeps its own and stays drawn);
// the main 3D comes back after the browser drops and restores its context (it was left blank).
(async () => {
  try {
    let H;
    try {
      H = require('./ar-browser.js');
    } catch (e) {
      H = require('../ar-browser.js');
    }
    const ok = (c, m) => { if (!c) throw new Error(m); };
    const t = await H.open({ device: 'iPhone 13', sample: 'villa' });
    const { pg } = t;
    // the picture of the 3D window: how many pixels of the canvas differ from the corner (the background)
    const drawn = () =>
      pg.evaluate(() => {
        const K = window.__kontur, V = K.V3;
        V.r.render(V.scene, V.cam);
        const c = document.createElement('canvas');
        c.width = V.r.domElement.width;
        c.height = V.r.domElement.height;
        const x = c.getContext('2d');
        x.drawImage(V.r.domElement, 0, 0);
        const d = x.getImageData(0, 0, c.width, c.height).data;
        const b = [d[0], d[1], d[2]];
        let n = 0;
        for (let i = 0; i < d.length; i += 16) if (Math.abs(d[i] - b[0]) + Math.abs(d[i + 1] - b[1]) + Math.abs(d[i + 2] - b[2]) > 12) n++;
        return n;
      });
    await pg.evaluate(() => window.__kontur.setView('3d'));
    await pg.waitForTimeout(1500);
    ok((await drawn()) > 200, '3D draws the model before AR');
    // the arrows of a path share one cone geometry: it is released when the path goes away
    {
      const pid = await pg.evaluate(() => window.__kontur.S.ents.find(e => e.type === 'pipe' && e.sys === 'hvs').id);
      await pg.evaluate(id => window.__kontur.selectAndShow(id), pid);
      await pg.waitForTimeout(600);
      const n = await pg.evaluate(() => {
        const F = window.__kontur.flowFxState;
        const geo = F.markers.length && F.markers[0].m.geometry;
        window.__coneDisposed = 0;
        if (geo) geo.addEventListener('dispose', () => window.__coneDisposed++);
        return F.markers.length;
      });
      ok(n > 0, 'the path has arrows: ' + n);
      await pg.evaluate(() => { window.__kontur.S.sel.clear(); window.__kontur.flowFxSync(); });
      await pg.waitForTimeout(300);
      ok(await pg.evaluate(() => window.__coneDisposed >= 1), 'the shared cone geometry of the arrows is disposed with the path');
    }
    const g0 = await pg.evaluate(() => window.__gl);
    for (let i = 0; i < 20; i++) {
      await H.enter(pg);
      await pg.evaluate(() => document.querySelector('[data-ar="exit"]').click());
      await pg.waitForTimeout(80);
    }
    const g1 = await pg.evaluate(() => window.__gl);
    ok(g1 - g0 <= 1, 'twenty entries make at most one WebGL context: ' + (g1 - g0));
    ok(await pg.evaluate(() => !window.__kontur.V3.lost), 'the 3D window did not lose its context');
    await pg.waitForTimeout(500);
    ok((await drawn()) > 200, '3D still draws the model after twenty entries');
    // the browser takes the 3D context and gives it back
    await pg.evaluate(() => {
      const gl = window.__kontur.V3.r.getContext();
      window.__lose = gl.getExtension('WEBGL_lose_context');
      window.__lose.loseContext();
    });
    await pg.waitForTimeout(500);
    ok(await pg.evaluate(() => window.__kontur.V3.lost === true), 'the loss is noticed');
    await pg.evaluate(() => window.__lose.restoreContext());
    await pg.waitForTimeout(1500);
    ok(await pg.evaluate(() => window.__kontur.V3.lost === false), 'the restore is noticed');
    ok((await drawn()) > 200, 'after the restore the 3D shows the model again');
    // and AR works after that
    await H.enter(pg);
    ok(await pg.evaluate(() => !!document.querySelector('#arView canvas') && window.__kontur.arState().on), 'AR opens after the context was restored');
    ok(!t.errs.length, 'no page errors: ' + t.errs.join('|'));
    await t.close();
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
})();
