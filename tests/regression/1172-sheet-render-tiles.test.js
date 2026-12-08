// rr1: the render of a 3D view on a sheet by tiles: the limits follow the sheet and 300 dpi (A3 landscape — 4961 × 3508 px, a phone — as before),
// the tiles cover the frame exactly (the sum = the frame, no gap, no overlap, even origins), the zoom of the picture by the wheel (`picZoomAt`) keeps the point under the cursor and stays in ×1–8.
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    // ---- the limits
    const a3 = picRenderPx(420, 297, 420, false);
    ok(a3.wpx === 4961 && a3.hpx === 3508 && !a3.capped, 'A3 at 300 dpi: ' + a3.wpx + '×' + a3.hpx);
    const a3p = picRenderPx(420, 297, 420, true);
    ok(a3p.wpx <= 2400 && a3p.wpx * a3p.hpx <= 4e6 && a3p.capped, 'a phone keeps the low limit: ' + a3p.wpx + '×' + a3p.hpx);
    const a2 = picRenderPx(594, 420, 594, false);
    ok(Math.max(a2.wpx, a2.hpx) <= 5000 && a2.wpx * a2.hpx <= 18e6 && a2.capped, 'A2 is cut by the limit: ' + a2.wpx + '×' + a2.hpx);
    const sm = picRenderPx(160, 110, 160, false);
    ok(sm.wpx === Math.round((160 / 25.4) * 300) && !sm.capped, 'a small frame at 300 dpi: ' + sm.wpx);
    const sq = picRenderPx(300, 300, 300, false);
    ok(sq.wpx * sq.hpx <= 18e6 + 1, 'the area of a square frame: ' + sq.wpx);
    // ---- the tiles
    for (const [w, h, t] of [[4961, 3508, 1536], [4961, 3508, 1024], [1537, 10, 1536], [1536, 1536, 1536], [100, 80, 1536], [2400, 1600, 1024], [5000, 3600, 1536]]) {
      const T = picTiles(w, h, t);
      const area = T.reduce((s, r) => s + r.w * r.h, 0);
      ok(area === w * h, `the sum of the tiles = the frame ${w}×${h}/${t}: ${area}`);
      const seen = new Uint8Array(w * h);
      let dbl = 0;
      for (const r of T) {
        ok(r.x % 2 === 0 && r.y % 2 === 0, 'even origin ' + r.x + ',' + r.y);
        ok(r.w > 0 && r.h > 0 && r.x + r.w <= w && r.y + r.h <= h && r.w <= t && r.h <= t, 'inside the frame and ≤ tile');
        for (let y = r.y; y < r.y + r.h; y += 1) for (let x = r.x; x < r.x + r.w; x += 7) if (seen[y * w + x]++) dbl++;
      }
      ok(!dbl, 'no overlap ' + dbl);
    }
    ok(picTiles(1000, 700, 1536).length === 1, 'a small frame is one tile');
    ok(picTiles(4961, 3508, 1536).length === 12, 'A3: 4 × 3 tiles of 1536: ' + picTiles(4961, 3508, 1536).length);
    // ---- the tile of the painter = the part of the whole frame (a recording context)
    ok(typeof soft3dPaint === 'function', 'the painter exists');
    // ---- the zoom by the wheel
    const sh = addSheet('Зум', { fmt: 'A3', orient: 'land' });
    const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const ref = picAdd(PNG, { w: 1200, h: 800, name: 'z.png' });
    const it = addPicItem(sh, ref, { w: 200, h: 100 });
    it.x = 50;
    it.y = 40;
    it.w = 200;
    it.h = 100;
    const cx = it.x + it.w / 2,
      cy = it.y + it.h / 2;
    // under the cursor (the point of the picture) before and after
    const under = (it, p) => {
      const L = picLayout(it, 1200, 800);
      return [L.u + (p.x - (it.x + it.w / 2)) / (L.rw * L.s), L.v - (p.y - (it.y + it.h / 2)) / (L.rh * L.s)];
    };
    const p = { x: cx + 60, y: cy + 20 };
    ok(picZoomAt({ ...it }, p, 0.5) === false, 'zoom out at ×1 changes nothing');
    ok(it.fit !== 'crop', 'the probe did not touch the item');
    const u0 = under(it, p);
    ok(picZoomAt(it, p, 2), 'zoom in');
    ok(it.fit === 'crop' && Math.abs(it.cz - 2) < 1e-9, 'crop ×2: ' + it.fit + ' ' + it.cz);
    let u1 = under(it, p);
    ok(Math.abs(u1[0] - u0[0]) < 2e-3 && Math.abs(u1[1] - u0[1]) < 2e-3, 'the point under the cursor stays: ' + u0 + ' → ' + u1);
    ok(picZoomAt(it, p, 1.5), 'zoom in more');
    u1 = under(it, p);
    ok(Math.abs(u1[0] - u0[0]) < 2e-3 && Math.abs(u1[1] - u0[1]) < 2e-3, 'still under the cursor: ' + u1);
    for (let i = 0; i < 20; i++) picZoomAt(it, p, 1.5);
    ok(it.cz === 8, 'the limit ×8: ' + it.cz);
    ok(picZoomAt({ ...it }, p, 1.5) === false, 'at ×8 nothing changes');
    for (let i = 0; i < 30; i++) picZoomAt(it, p, 0.7);
    ok(it.cz === 1, 'the limit ×1: ' + it.cz);
    ok(it.cu >= 0 && it.cu <= 1 && it.cv >= 0 && it.cv <= 1, 'the centre in the picture');
    // 'fit' becomes 'crop' on the first zoom in; zoom out of 'fit' does nothing
    const it2 = addPicItem(sh, ref, { w: 200, h: 100 });
    ok(it2.fit === 'fit' || !it2.fit, 'fit by default: ' + it2.fit);
    ok(picZoomAt({ ...it2 }, { x: it2.x, y: it2.y }, 0.8) === false, 'zoom out of the whole picture — nothing');
    ok(picZoomAt(it2, { x: it2.x + 10, y: it2.y + 10 }, 1.3) && it2.fit === 'crop', 'zoom in turns into crop');
    // a picture with no data
    ok(picZoomAt({ src: { k: 'pic', ref: 'nope' }, x: 0, y: 0, w: 10, h: 10 }, { x: 1, y: 1 }, 2) === false, 'no picture — nothing');
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR ' + e.message);
  }
}, 0);
