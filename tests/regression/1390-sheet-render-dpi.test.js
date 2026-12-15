// rnd4: the resolution of the render of a 3D view on a sheet follows the size of the frame and the dpi (150 / 200 / 300, default 300): A3 landscape
// 4961 × 3508 px at 300, 2480 × 1754 at 150; the limits of the device (a phone, the video card MAX_TEXTURE_SIZE) cut the dpi and shrink the tile.
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    ok(picDpi() === 300 && picDpi(150) === 150 && picDpi(200) === 200 && picDpi(72) === 300 && picDpi('200') === 200, 'dpi values');
    for (const [dpi, w, h] of [[300, 4961, 3508], [200, 3307, 2339], [150, 2480, 1754]]) {
      const r = picRenderPx(420, 297, 420, false, dpi);
      ok(r.wpx === w && r.hpx === h && !r.capped && r.dpi === dpi, `A3 at ${dpi} dpi: ${r.wpx}×${r.hpx}`);
    }
    // a frame at a scale 1:50 on A3 (a house of 12 × 9 m is 240 × 180 mm on paper)
    const f = picRenderPx(240, 180, 240, false, 300);
    ok(f.wpx === Math.round((240 / 25.4) * 300) && !f.capped, 'frame 240 mm at 300 dpi: ' + f.wpx);
    ok(picRenderPx(240, 180, 240, false).wpx === f.wpx, 'default dpi is 300');
    // the video card: a long side and a tile are not bigger than MAX_TEXTURE_SIZE
    const g = picRenderPx(420, 297, 420, false, 300, 4096);
    ok(g.wpx === 4096 && g.capped && g.tile === 1536, 'gpu 4096: ' + g.wpx + ' ' + g.capped);
    ok(picRenderPx(420, 297, 420, false, 300, 1024).tile === 1024, 'tile ≤ gpu');
    const ph = picRenderPx(420, 297, 420, true, 300, 16384);
    ok(ph.wpx <= 2400 && ph.wpx * ph.hpx <= 4e6 && ph.capped, 'a phone keeps its limit: ' + ph.wpx);
    ok(picRenderPx(100, 80, 100, true, 150).capped === false, 'a small frame is not cut on a phone');
    ok(PIC_RENDER.dpis.join() === '150,200,300', 'the choice of dpi');
    ok(typeof picGpuMax() === 'number', 'gpu probe returns a number');
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR ' + e.message);
  }
}, 0);
