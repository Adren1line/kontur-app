// fu2, in a real browser (playwright): GOST type A and type B have the same height of the capital letters at one font size (GOST 2.304: the
// size h is the height of capitals; the types differ in the line thickness h/14 and h/10 and in the width), upright and italic; the glyphs of
// the drawing signs are the font's own, not those of the fallback (their width differs from the width in the fallback font).
// The program sets the height of a text as the font size (em), the same for every font, so equal caps at one size = equal text height.
// Picture tests/out/fu2-gost-sample.png (four lines: A, A italic, B, B italic, one size). @timeout 300
(async () => {
  try {
    const K = require('../fu2-kit.js');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const H = await K.start();
    const pg = await H.open(1366, 800);
    const r = await pg.evaluate(async () => {
      const faces = [
        ['GOST type A', 'normal'],
        ['GOST type A', 'italic'],
        ['GOST type B', 'normal'],
        ['GOST type B', 'italic']
      ];
      const cv = document.createElement('canvas').getContext('2d');
      const out = { caps: [], own: [] };
      for (const [fam, st] of faces) {
        const f = `${st} 100px "${fam}"`;
        await document.fonts.load(f, 'HНЖ0⌀°±×');
        cv.font = f;
        const cap = ch => cv.measureText(ch).actualBoundingBoxAscent;
        out.caps.push({ fam, st, H: cap('H'), N: cap('Н'), loaded: document.fonts.check(f) });
        const bad = [];
        for (const ch of 'AaЖжЩ0159⌀°±×') {
          cv.font = f;
          const w = cv.measureText(ch).width;
          cv.font = `${st} 100px "no-such-font-xyz", serif`;
          const wf = cv.measureText(ch).width;
          cv.font = `${st} 100px "no-such-font-xyz", monospace`;
          const wm = cv.measureText(ch).width;
          if (Math.abs(w - wf) < 0.01 && Math.abs(w - wm) < 0.01) bad.push(ch);
        }
        out.own.push({ fam, st, bad });
      }
      const d = document.createElement('div');
      d.style.cssText = 'position:fixed;left:20px;top:20px;z-index:99999;background:#fff;color:#000;padding:12px;font-size:60px;line-height:1.5';
      d.innerHTML = faces
        .map(([fam, st]) => `<div style="font-family:'${fam}';font-style:${st}">${fam.replace('GOST type ', 'Тип ')} ${st}: HНЖ 0123 ⌀50 ±2° 3×4</div>`)
        .join('');
      document.body.appendChild(d);
      await new Promise(r => setTimeout(r, 300));
      return out;
    });
    await H.shot(pg, 'gost-sample');
    console.log(JSON.stringify(r.caps));
    for (const c of r.caps) ok(c.loaded && c.H > 10, 'font not loaded: ' + c.fam + ' ' + c.st);
    const ref = r.caps[0].H;
    for (const c of r.caps) {
      ok(Math.abs(c.H - ref) / ref <= 0.01, `cap height ${c.fam} ${c.st}: ${c.H} against ${ref}`);
      ok(Math.abs(c.N - ref) / ref <= 0.01, `cap height of the cyrillic Н ${c.fam} ${c.st}: ${c.N}`);
    }
    for (const o of r.own) ok(o.bad.length === 0, `glyphs from the fallback in ${o.fam} ${o.st}: ${o.bad.join('')}`);
    await pg.context().close();
    await H.close();
    console.log('ALL OK');
    process.exit(0);
  } catch (err) {
    console.log('ERR', err.stack);
    process.exit(0);
  }
})();
