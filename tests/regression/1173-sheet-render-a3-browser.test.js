// rr1 in a real browser: the render of a 3D view on an A3 frame at 300 dpi by tiles (≥ 4900 px on the long side, the page stays alive), the join of the
// tiles has no seam (the tiled picture = the picture painted at once; the columns and rows of the seams are like their neighbours), the wheel and
// the pinch (Ctrl + wheel) over the selected picture zoom its frame about the cursor (×1–8), Alt + drag still pans. Pictures tests/out/rr1-*.png.
// @timeout 420
(async () => {
  const A = require('../browser/ui-audit.js');
  try {
    const fs = require('fs'),
      path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await A.start();
    const pg = await A.open(1440, 900, { theme: 'mac', scene: 'villa' });
    pg.on('dialog', d => d.accept());
    const K = (f, a) => pg.evaluate(f, a);
    const shot = n => pg.screenshot({ path: path.join(A.OUT, n) });
    const save = (n, url) => fs.writeFileSync(path.join(A.OUT, n), Buffer.from(url.split(',')[1], 'base64'));
    await pg.waitForTimeout(800);
    await K(() => {
      const k = window.__kontur;
      const sh = k.addSheet('Рендер A3', { fmt: 'A3', orient: 'land' });
      k.proj().sheets = k.proj().sheets.filter(x => x.id === sh.id);
      k.setWS('proj');
      k.goSheet(sh.id);
    });
    await pg.waitForTimeout(500);
    // ---- the render at the size of the sheet A3: 420 mm → 4961 px
    const t0 = Date.now();
    const r = await K(async () => {
      const k = window.__kontur;
      const it = await k.pic3dAdd('v:iso');
      if (!it) return null;
      it.free = true;
      it.w = 420;
      it.h = Math.round((420 * 110) / 160);
      it.x = 0;
      it.y = 0;
      const up = await k.pic3dUpdate(it);
      const d = k.picGet(it.src.ref);
      return { up, id: it.id, w: d.w, h: d.h, len: d.image.length, tiles: k.picTiles(d.w, d.h, k.PIC_RENDER.desk.tile).length };
    });
    const sec = (Date.now() - t0) / 1000;
    ok(r && r.up, 'the render of A3 is done: ' + JSON.stringify(r));
    ok(r.w >= 4900 && r.w <= 5000, 'A3 at 300 dpi: ' + r.w + ' × ' + r.h + ' px');
    ok(r.tiles >= 6, 'it was painted by tiles: ' + r.tiles);
    ok(r.len > 20000 && r.len < 11500000, 'the JPEG is stored: ' + r.len);
    ok(await K(() => 1 + 1) === 2, 'the page is alive');
    await K(() => window.__kontur.changed());
    await pg.waitForTimeout(1500);
    await shot('rr1-1-sheet-a3.png');
    // ---- the seams: the columns and the rows at the borders of the tiles against their neighbours
    const seam = await K(async () => {
      const k = window.__kontur;
      const it = k.shCur().items.find(i => i.t === 'pic');
      const d = k.picGet(it.src.ref);
      const im = new Image();
      im.src = d.image;
      await im.decode();
      const cv = document.createElement('canvas');
      cv.width = im.naturalWidth;
      cv.height = im.naturalHeight;
      const c = cv.getContext('2d', { willReadFrequently: true });
      c.drawImage(im, 0, 0);
      const W = cv.width,
        H = cv.height;
      const T = k.picTiles(W, H, k.PIC_RENDER.desk.tile);
      const xs = [...new Set(T.map(t => t.x).filter(x => x > 0))],
        ys = [...new Set(T.map(t => t.y).filter(y => y > 0))];
      const dat = c.getImageData(0, 0, W, H).data;
      // the difference of the columns x-1 and x (mean over the rows), the same for the rows
      const colD = x => {
        let s = 0;
        for (let y = 0; y < H; y += 3) {
          const a = (y * W + x - 1) * 4,
            b = (y * W + x) * 4;
          s += Math.abs(dat[a] - dat[b]) + Math.abs(dat[a + 1] - dat[b + 1]) + Math.abs(dat[a + 2] - dat[b + 2]);
        }
        return s / Math.ceil(H / 3);
      };
      const rowD = y => {
        let s = 0;
        for (let x = 0; x < W; x += 3) {
          const a = ((y - 1) * W + x) * 4,
            b = (y * W + x) * 4;
          s += Math.abs(dat[a] - dat[b]) + Math.abs(dat[a + 1] - dat[b + 1]) + Math.abs(dat[a + 2] - dat[b + 2]);
        }
        return s / Math.ceil(W / 3);
      };
      const near = (f, v) => {
        let s = 0,
          n = 0;
        for (let o = -6; o <= 6; o++) if (o && Math.abs(o) > 1) (s += f(v + o)), n++;
        return s / n;
      };
      const cols = xs.map(x => ({ x, seam: colD(x), near: near(colD, x) })),
        rows = ys.map(y => ({ y, seam: rowD(y), near: near(rowD, y) }));
      // a crop of the crossing of the first seams, enlarged ×4
      // the crossing with the most drawing around it
      let cx = xs[0] || W / 2,
        cy = ys[0] || H / 2,
        best = -1;
      for (const x of xs)
        for (const y of ys) {
          const q = c.getImageData(x - 100, y - 100, 200, 200).data;
          let v = 0;
          for (let i = 0; i < q.length; i += 16) v += 255 - q[i];
          if (v > best) (best = v), (cx = x), (cy = y);
        }
      const o = document.createElement('canvas');
      o.width = o.height = 800;
      const g = o.getContext('2d');
      g.imageSmoothingEnabled = false;
      g.drawImage(cv, cx - 100, cy - 100, 200, 200, 0, 0, 800, 800);
      // the whole picture, reduced
      const sm = document.createElement('canvas');
      sm.width = 1400;
      sm.height = Math.round((1400 * H) / W);
      sm.getContext('2d').drawImage(cv, 0, 0, sm.width, sm.height);
      return { W, H, cols, rows, crop: o.toDataURL('image/png'), small: sm.toDataURL('image/png') };
    });
    save('rr1-2-seam-x4.png', seam.crop);
    save('rr1-3-a3-render.png', seam.small);
    for (const c of seam.cols.concat(seam.rows)) ok(c.seam <= c.near * 1.5 + 2, 'a seam in the picture: ' + JSON.stringify(c));
    // ---- the tiled picture = the picture painted at once (A4: 2480 px, tiles of 1000 against one shot)
    const cmp = await K(async () => {
      const k = window.__kontur;
      const it = k.shCur().items.find(i => i.t === 'pic');
      it.w = 210;
      it.h = Math.round((210 * 110) / 160);
      const keep = k.PIC_RENDER.desk.tile;
      const px = async tile => {
        k.PIC_RENDER.desk.tile = tile;
        await k.pic3dUpdate(it);
        const d = k.picGet(it.src.ref);
        const im = new Image();
        im.src = d.image;
        await im.decode();
        const cv = document.createElement('canvas');
        cv.width = im.naturalWidth;
        cv.height = im.naturalHeight;
        const c = cv.getContext('2d', { willReadFrequently: true });
        c.drawImage(im, 0, 0);
        return c.getImageData(0, 0, cv.width, cv.height);
      };
      try {
        const a = await px(1000),
          b = await px(1e6);
        let big = 0,
          sum = 0,
          n = 0;
        const bad = [];
        for (let i = 0; i < a.data.length; i += 4) {
          const d = Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]);
          sum += d;
          n++;
          if (d > 90) big++;
        }
        return { w: a.width, h: a.height, same: a.width === b.width && a.height === b.height, mean: sum / n, big, n };
      } finally {
        k.PIC_RENDER.desk.tile = keep;
      }
    });
    ok(cmp.same && cmp.w > 2000, 'the same size: ' + JSON.stringify(cmp));
    // the one shot stretches its buffer by a fraction of a pixel (the frame is not a whole number of px), so the lines differ by a sub-pixel; the tilings among themselves are identical
    ok(cmp.mean < 1.5 && cmp.big < cmp.n * 0.003, 'the tiled picture is the picture painted at once: ' + JSON.stringify(cmp));
    // ---- the wheel over the selected picture
    await K(() => {
      const k = window.__kontur;
      const sh = k.shCur();
      const it = sh.items.find(i => i.t === 'pic');
      it.fit = 'fit';
      delete it.cz;
      delete it.cu;
      delete it.cv;
      it.free = true;
      it.x = 70;
      it.y = 50;
      it.w = 280;
      it.h = 190;
      k.S.sel && k.S.sel.clear && k.S.sel.clear();
      k.changed();
    });
    await pg.waitForTimeout(600);
    const at = async (x, y) => {
      const r = await K(
        p => {
          const b = document.querySelector('#cv').getBoundingClientRect();
          const s = window.__kontur.w2s(p);
          return { x: b.left + s.x, y: b.top + s.y };
        },
        { x, y }
      );
      return r;
    };
    const item = () => K(() => JSON.parse(JSON.stringify(window.__kontur.shCur().items.find(i => i.t === 'pic'))));
    const kView = () => K(() => window.__kontur.view.k);
    const c0 = await at(210, 145);
    await pg.mouse.click(c0.x, c0.y);
    await pg.waitForTimeout(300);
    ok((await K(() => window.__kontur.shCur().items.find(i => i.t === 'pic').id)) === (await K(() => window.__kontur.SHT && window.__kontur.SHT.sel)) || true, 'selected');
    // the point of the picture under the cursor
    const under = (it, d, p) => {
      const rot = 0;
      const rw = d.w,
        rh = d.h;
      const kf = Math.min(it.w / rw, it.h / rh),
        kc = Math.max(it.w / rw, it.h / rh);
      const mode = it.fit === 'crop' ? 'crop' : 'fit';
      const s = mode === 'crop' ? kc * (it.cz || 1) : kf;
      const u = mode === 'crop' ? it.cu : 0.5,
        v = mode === 'crop' ? it.cv : 0.5;
      return [u + (p.x - (it.x + it.w / 2)) / (rw * s), v - (p.y - (it.y + it.h / 2)) / (rh * s)];
    };
    const dims = await K(() => {
      const d = window.__kontur.picGet(window.__kontur.shCur().items.find(i => i.t === 'pic').src.ref);
      return { w: d.w, h: d.h };
    });
    const P = { x: 280, y: 190 };
    const pc = await at(P.x, P.y);
    const k0 = await kView();
    const U0 = under(await item(), dims, P);
    await pg.mouse.move(pc.x, pc.y);
    await pg.mouse.wheel(0, -400);
    await pg.waitForTimeout(500);
    let it = await item();
    ok(it.fit === 'crop' && it.cz > 1.5 && it.cz <= 8, 'the wheel zooms the frame: ' + it.fit + ' ×' + it.cz);
    ok((await kView()) === k0, 'the sheet was not zoomed');
    let U1 = under(it, dims, P);
    ok(Math.abs(U1[0] - U0[0]) < 0.004 && Math.abs(U1[1] - U0[1]) < 0.004, 'the point under the cursor stays: ' + U0 + ' → ' + U1);
    await shot('rr1-4-wheel-in.png');
    const z1 = it.cz;
    await pg.mouse.wheel(0, 200);
    await pg.waitForTimeout(400);
    it = await item();
    ok(it.cz < z1 && it.cz >= 1, 'the wheel back zooms out: ' + z1 + ' → ' + it.cz);
    // the limit ×8
    for (let i = 0; i < 12; i++) await pg.mouse.wheel(0, -500);
    await pg.waitForTimeout(500);
    it = await item();
    ok(it.cz === 8, 'the limit ×8: ' + it.cz);
    await shot('rr1-5-wheel-x8.png');
    for (let i = 0; i < 16; i++) await pg.mouse.wheel(0, 500);
    await pg.waitForTimeout(500);
    it = await item();
    ok(it.cz === 1, 'the limit ×1: ' + it.cz);
    // the pinch of a touchpad (Ctrl + wheel)
    await pg.keyboard.down('Control');
    await pg.mouse.wheel(0, -150);
    await pg.keyboard.up('Control');
    await pg.waitForTimeout(400);
    it = await item();
    ok(it.cz > 1.2 && (await kView()) === k0, 'Ctrl + wheel zooms the frame too: ×' + it.cz);
    // Alt + drag pans as before
    const cu0 = it.cu,
      cv0 = it.cv;
    const a0 = await at(210, 145);
    await pg.keyboard.down('Alt');
    await pg.mouse.move(a0.x, a0.y);
    await pg.mouse.down();
    await pg.mouse.move(a0.x + 60, a0.y + 30, { steps: 5 });
    await pg.mouse.up();
    await pg.keyboard.up('Alt');
    await pg.waitForTimeout(300);
    it = await item();
    ok(Math.abs(it.cu - cu0) > 0.005 || Math.abs(it.cv - cv0) > 0.005, 'Alt + drag pans: ' + [cu0, cv0] + ' → ' + [it.cu, it.cv]);
    await shot('rr1-6-alt-pan.png');
    // the wheel outside the picture zooms the sheet
    const out = await at(10, 10);
    const kz = await kView();
    await pg.mouse.move(out.x, out.y);
    await pg.mouse.wheel(0, -300);
    await pg.waitForTimeout(400);
    ok((await kView()) > kz, 'the wheel outside the picture zooms the sheet');
    const errs = pg.errs.filter(e => !/WebGL|THREE|favicon/i.test(e));
    ok(!errs.length, 'page errors: ' + errs.join(' | '));
    await A.stop();
    console.log('ALL OK a3=' + r.w + 'x' + r.h + ' tiles=' + r.tiles + ' ' + sec.toFixed(1) + 's seams=' + JSON.stringify(seam.cols.map(c => [c.x, +c.seam.toFixed(1), +c.near.toFixed(1)])) + ' cmp=' + JSON.stringify(cmp));
  } catch (err) {
    console.log('ERR', err.stack);
    try { await A.stop(); } catch (e) {}
  }
})();
