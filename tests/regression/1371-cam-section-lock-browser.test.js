// cm2 in a real browser: the camera of the project behind an outer wall looking into the house — the section plane cuts the wall off in the view from the
// camera (a clipping plane of the 3D window, capped), the lock («Зафиксировать камеру»: the gestures do not move the view nor the camera; off — the gestures
// move the camera of the project and it moves on the plan), the resolution 1080×1920 (the frame 9:16, the picture PNG exactly 1080×1920), the section
// «Камеры» of the menu «Вид» over the 3D window (desktop and phone). Pictures tests/out/cm2-*.png.
// @timeout 500
(async () => {
  const A = require('../browser/ui-audit.js');
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await A.start();
    const pg = await A.open(1440, 900, { theme: 'mac', scene: 'flat' });
    pg.on('dialog', d => d.accept());
    const K = (f, a) => pg.evaluate(f, a);
    const step = m => console.log('step', m);
    const shot = n => pg.screenshot({ path: path.join(A.OUT, n), timeout: 120000 });
    await pg.waitForTimeout(800);
    // a camera 1.5 m outside the longest outer wall, looking across it into the house
    const id = await K(() => {
      const k = window.__kontur;
      const W = k.S.ents.filter(e => e.type === 'wall');
      const xs = W.flatMap(w => [w.a.x, w.b.x]),
        ys = W.flatMap(w => [w.a.y, w.b.y]);
      const cx = (Math.min(...xs) + Math.max(...xs)) / 2,
        cy = (Math.min(...ys) + Math.max(...ys)) / 2;
      const len = w => Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y);
      const w = W.slice().sort((a, b) => len(b) - len(a))[0];
      const m = { x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 };
      const L = len(w);
      let n = { x: -(w.b.y - w.a.y) / L, y: (w.b.x - w.a.x) / L };
      if (n.x * (m.x - cx) + n.y * (m.y - cy) < 0) n = { x: -n.x, y: -n.y };
      const e = k.camNew(k.P(m.x + n.x * 1500, m.y + n.y * 1500), k.P(m.x - n.x * 4000, m.y - n.y * 4000));
      e.h = 1300;
      e.th = 1300;
      e.f = 24;
      k.addEnt(e);
      k.changed();
      window.__cw = { th: w.th, m, n };
      window.__pose = JSON.stringify({ p: e.p, tp: e.tp });
      return e.id;
    });
    await K(() => {
      const k = window.__kontur;
      k.setView('split');
      k.sync3D(true);
      k.zoomExtents();
      k.render();
    });
    await pg.waitForTimeout(1200);
    const pix = async url =>
      K(async u => {
        const im = new Image();
        await new Promise((r, j) => {
          im.onload = r;
          im.onerror = j;
          im.src = u;
        });
        const c = document.createElement('canvas');
        c.width = im.naturalWidth;
        c.height = im.naturalHeight;
        const g = c.getContext('2d');
        g.drawImage(im, 0, 0);
        return { w: im.naturalWidth, h: im.naturalHeight, d: Array.from(g.getImageData(0, 0, c.width, c.height).data) };
      }, url);
    step('section plane');
    // a small resolution for the comparison: the plane off, then on behind the wall
    const offUrl = await K(id => {
      const k = window.__kontur;
      const e = k.byId(id);
      e.rw = 320;
      e.rh = 180;
      k.camViewEnter(id);
      return k.camShotSave(id, false);
    }, id);
    ok(offUrl && offUrl.startsWith('data:image/png'), 'a picture without the plane');
    // the pictures for the eye: the camera in its default resolution (the small one above is only for the comparison)
    const lblA = await K(id => {
      const k = window.__kontur;
      const e = k.byId(id);
      delete e.rw;
      delete e.rh;
      k.camViewExit();
      k.camViewEnter(id);
      return [document.querySelector('#v3camfr').dataset.label, k.XT.cam.panel(e)];
    }, id);
    ok(/1920×1080/.test(lblA[0]) && /value="1920x1080" selected/.test(lblA[1]), 'the default resolution 1920×1080 in the frame and the panel: ' + lblA[0]);
    await pg.waitForTimeout(700);
    await shot('cm2-view-no-plane.png');
    const pl = await K(id => {
      const k = window.__kontur;
      const e = k.byId(id);
      e.rw = 320;
      e.rh = 180;
      e.sec = true;
      k.XT.cam.onSet(e, 'sec');
      e.secd = Math.round(1500 + window.__cw.th / 2 + 200);
      k.XT.cam.onSet(e, 'secd');
      const cp = k.V3.r.clippingPlanes;
      const p = cp[cp.length - 1];
      const z = k.lvCur().z || 0;
      const { m, n } = window.__cw;
      // the corners of the wall in front of the camera are cut, a point 1 m inside the house stays
      const pt = (d, h) => new THREE.Vector3(m.x - n.x * d, m.y - n.y * d, z + h);
      const wallCut = [0, window.__cw.th / 2, -window.__cw.th / 2].every(d => p.distanceToPoint(pt(d, 1300)) < 0);
      const inside = p.distanceToPoint(pt(window.__cw.th / 2 + 1000, 1300)) > 0;
      return { n: cp.length, wallCut, inside, url: k.camShotSave(id, false), label: document.querySelector('#v3camfr').dataset.label };
    }, id);
    ok(pl.n >= 1 && pl.wallCut && pl.inside, 'the section plane of the camera: ' + JSON.stringify({ n: pl.n, c: pl.wallCut, i: pl.inside }));
    ok(/сечение/.test(pl.label), 'the frame says the plane is on: ' + pl.label);
    const a = await pix(offUrl),
      b = await pix(pl.url);
    ok(a.w === 320 && a.h === 180 && b.w === 320, 'pictures in the resolution: ' + a.w + '×' + a.h);
    let diff = 0;
    for (let i = 0; i < a.d.length; i += 4)
      if (Math.abs(a.d[i] - b.d[i]) + Math.abs(a.d[i + 1] - b.d[i + 1]) + Math.abs(a.d[i + 2] - b.d[i + 2]) > 30) diff++;
    const share = diff / (a.d.length / 4);
    ok(share > 0.2, 'the wall in front of the camera is cut off: the picture changed by ' + share.toFixed(3));
    // the pictures for the eye: the camera in its default resolution (the small one above is only for the comparison)
    const lblB = await K(id => {
      const k = window.__kontur;
      const e = k.byId(id);
      delete e.rw;
      delete e.rh;
      k.camViewExit();
      k.camViewEnter(id);
      return [document.querySelector('#v3camfr').dataset.label, k.XT.cam.panel(e)];
    }, id);
    ok(/1920×1080/.test(lblB[0]) && /value="1920x1080" selected/.test(lblB[1]), 'the default resolution 1920×1080 in the frame and the panel: ' + lblB[0]);
    ok(/сечение/.test(lblB[0]), 'the plane in the label');
    await pg.waitForTimeout(700);
    await shot('cm2-view-plane.png');
    // the plan: the line of the plane with its grip
    await K(id => {
      const k = window.__kontur;
      k.selSet([id]);
      k.render();
    }, id);
    await pg.waitForTimeout(500);
    await shot('cm2-plan-plane.png');
    // exit: no clipping plane is left
    const ex = await K(() => {
      const k = window.__kontur;
      k.camViewExit();
      return k.V3.r.clippingPlanes.length;
    });
    ok(ex === 0, 'exit removes the section plane: ' + ex);
    step('lock');
    const box = await K(id => {
      const k = window.__kontur;
      const e = k.byId(id);
      e.sec = false;
      e.lock = true;
      e.rw = 1920;
      e.rh = 1080;
      k.camViewEnter(id);
      const r = k.V3.r.domElement.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }, id);
    const state = () =>
      K(id => {
        const k = window.__kontur;
        const e = k.byId(id);
        const p = k.V3.cam.position;
        return { doc: JSON.stringify([e.p, e.tp, e.h, e.th]), px: e.p.x, py: e.p.y, cam: [p.x, p.y, p.z], bar: !!document.querySelector('#v3cambar [data-cb="lock"]:checked') };
      }, id);
    const drag = async () => {
      await pg.mouse.move(box.x, box.y);
      await pg.mouse.down({ button: 'middle' });
      for (let i = 1; i <= 8; i++) await pg.mouse.move(box.x + i * 20, box.y + i * 6);
      await pg.mouse.up({ button: 'middle' });
      await pg.waitForTimeout(300);
    };
    const s0 = await state();
    ok(s0.bar, 'the bar shows the camera locked');
    await drag();
    await pg.mouse.move(box.x, box.y);
    await pg.mouse.wheel(0, -400);
    await pg.waitForTimeout(700);
    const s1 = await state();
    ok(s1.doc === s0.doc, 'locked: the camera of the project did not move');
    ok(s1.cam.every((v, i) => Math.abs(v - s0.cam[i]) < 1e-6), 'locked: the view did not move: ' + s0.cam + ' → ' + s1.cam);
    // unlocked (the default): a pan moves the camera of the project
    await K(id => {
      const k = window.__kontur;
      const e = k.byId(id);
      delete e.lock;
      k.camViewExit();
      k.camViewEnter(id);
    }, id);
    const s2 = await state();
    await drag();
    const s3 = await state();
    ok(s3.doc !== s2.doc, 'not locked: a pan moved the camera of the project');
    ok(Math.hypot(s3.px - s3.cam[0], s3.py - s3.cam[1]) < 1, 'the camera of the project stands where the view is: ' + [s3.px, s3.py] + ' / ' + s3.cam);
    await pg.mouse.move(box.x, box.y);
    await pg.mouse.wheel(0, -300);
    await pg.waitForTimeout(900);
    const s4 = await state();
    ok(s4.doc !== s3.doc, 'not locked: the wheel moved the camera of the project: ' + JSON.stringify([s3, s4]));
    const ux = s4.px;
    await pg.keyboard.press('Control+z');
    await pg.waitForTimeout(300);
    const undoOk = await K((a) => {
      const k = window.__kontur;
      const e = k.S.ents.find(q => q.type === 'cam');
      return !!e && Math.abs(a - e.p.x) > 1e-6;
    }, ux);
    ok(undoOk, 'a gesture is one undo step');
    step('resolution');
    const rs = await K(id => {
      const k = window.__kontur;
      const e = k.byId(id);
      Object.assign(e, JSON.parse(window.__pose)); // back to the first place for the pictures
      e.lock = true;
      e.res = '1080x1920';
      k.XT.cam.onSet(e, 'res');
      k.camViewExit();
      k.camViewEnter(id);
      const f = k.V3.camFrame;
      return { a: f.w / f.h, url: k.camShotSave(id, false), label: document.querySelector('#v3camfr').dataset.label };
    }, id);
    ok(Math.abs(rs.a - 9 / 16) < 0.01, 'the frame is 9:16: ' + rs.a);
    ok(/1080×1920/.test(rs.label), 'the frame says the resolution: ' + rs.label);
    const big = await K(async u => {
      const im = new Image();
      await new Promise(r => {
        im.onload = r;
        im.src = u;
      });
      return [im.naturalWidth, im.naturalHeight];
    }, rs.url);
    ok(big[0] === 1080 && big[1] === 1920, 'the picture PNG is 1080×1920: ' + big);
    await pg.waitForTimeout(700);
    await shot('cm2-frame-9x16.png');
    // the properties of the camera
    await K(id => {
      const k = window.__kontur;
      k.selSet([id]);
      k.render();
      if (!document.querySelector('#side').classList.contains('open')) document.querySelector('#sideTog').click();
    }, id);
    await pg.waitForTimeout(600);
    await shot('cm2-props.png');
    step('menu');
    await K(() => window.__kontur.camViewExit());
    await pg.click('#v3bar .v3g');
    await pg.waitForTimeout(300);
    const mi = await K(() => [...document.querySelectorAll('#v3cams [data-cam]')].map(b => b.textContent));
    ok(mi.length === 1, 'the menu «Вид» lists the cameras of the project: ' + mi);
    await shot('cm2-menu-desktop.png');
    await pg.click('#v3cams [data-cam]');
    await pg.waitForTimeout(500);
    const on = await K(id => [window.__kontur.camViewState.id, id, document.querySelector('#v3cams').innerHTML.slice(0, 200)], id);
    ok(on[0] === on[1], 'a camera of the menu opens the view from it: ' + JSON.stringify(on));
    await pg.click('#v3bar .v3g');
    await pg.waitForTimeout(300);
    ok(await pg.$('#v3cams [data-camx]'), '«Выйти из камеры» in the menu');
    await pg.click('#v3cams [data-camx]');
    await pg.waitForTimeout(300);
    ok(await K(() => window.__kontur.camViewState.id == null), '«Выйти из камеры» leaves the view');
    ok(pg.errs.length === 0, 'no page errors: ' + pg.errs.join(' | '));
    step('phone');
    const ph = await A.open(390, 844, { theme: 'mac', scene: 'flat', touch: true });
    const id2 = await ph.evaluate(() => {
      const k = window.__kontur;
      const e = k.camNew(k.P(0, 0), k.P(4000, 2000));
      k.addEnt(e);
      k.changed();
      return e.id;
    });
    await ph.tap('#fbpBtn');
    await ph.waitForTimeout(300);
    await ph.tap('#v3bar .v3g');
    await ph.waitForTimeout(400);
    const pm = await ph.evaluate(() => [...document.querySelectorAll('#v3cams [data-cam]')].map(b => b.textContent));
    ok(pm.length === 1, 'the phone menu lists the cameras: ' + pm);
    await ph.screenshot({ path: path.join(A.OUT, 'cm2-menu-phone.png'), timeout: 120000 });
    await ph.tap('#v3cams [data-cam]');
    await ph.waitForTimeout(600);
    ok(await ph.evaluate(id => window.__kontur.camViewState.id === id, id2), 'the phone: a camera of the menu opens the view from it');
    await ph.screenshot({ path: path.join(A.OUT, 'cm2-phone-view.png'), timeout: 120000 });
    ok(ph.errs.length === 0, 'no page errors on the phone: ' + ph.errs.join(' | '));
    await A.stop();
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack || e.message);
    try {
      await A.stop();
    } catch (_) {}
  }
})();
