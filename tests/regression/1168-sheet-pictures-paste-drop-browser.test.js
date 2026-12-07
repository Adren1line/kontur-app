// si1 in a real browser: a picture reaches the sheet by the event `paste` (Ctrl+V with an image in the clipboard) and by dropping a file onto
// the sheet (it lands where it was dropped); a file that only calls itself .png is refused (the type is taken from the content); an SVG with a script
// becomes a plain PNG (no script in the document); a picture over 6000 px is reduced; the paste in the model and in a text field is not taken.
// Pictures tests/out/si1-paste-*.png.
// @timeout 240
(async () => {
  const A = require('../browser/ui-audit.js');
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await A.start();
    const pg = await A.open(1440, 900, { theme: 'mac', scene: 'villa' });
    const K = (f, a) => pg.evaluate(f, a);
    await pg.waitForTimeout(800);
    // files made in the page
    await K(async () => {
      const mk = async (w, h, col, type) => {
        const cv = document.createElement('canvas');
        cv.width = w;
        cv.height = h;
        const c = cv.getContext('2d');
        c.fillStyle = col;
        c.fillRect(0, 0, w, h);
        c.fillStyle = '#fff';
        c.fillRect(w / 4, h / 4, w / 2, h / 2);
        return new Promise(r => cv.toBlob(r, type));
      };
      window.__png = new File([await mk(600, 400, '#2a7', 'image/png')], 'a.png', { type: 'image/png' });
      window.__jpg = new File([await mk(300, 500, '#c52', 'image/jpeg')], 'b.jpg', { type: 'image/jpeg' });
      window.__wide = new File([await mk(7000, 120, '#46c', 'image/png')], 'wide.png', { type: 'image/png' });
      window.__fake = new File(['<html><script>alert(1)</script></html>'], 'fake.png', { type: 'image/png' });
      window.__svg = new File(
        ['<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><script>window.__pwn=1</script><rect width="300" height="200" fill="#c33" onload="window.__pwn=2"/><circle cx="150" cy="100" r="60" fill="#fff"/></svg>'],
        'evil.svg',
        { type: 'image/svg+xml' }
      );
      const k = window.__kontur;
      const sh = k.addSheet('Вставка', { fmt: 'A3', orient: 'land' });
      window.__sh = sh.id;
    });
    const fire = (kind, names, pt) =>
      K(
        ([kind, names, pt]) => {
          const dt = new DataTransfer();
          for (const n of names) dt.items.add(window[n]);
          const o = { bubbles: true, cancelable: true };
          let ev;
          if (kind === 'paste') ev = new ClipboardEvent('paste', { ...o, clipboardData: dt });
          else ev = new DragEvent(kind, { ...o, dataTransfer: dt, clientX: pt ? pt.x : 0, clientY: pt ? pt.y : 0 });
          const tgt = document.querySelector('#cv') || document.body;
          tgt.dispatchEvent(ev);
          return ev.defaultPrevented;
        },
        [kind, names, pt]
      );
    const items = () => K(() => window.__kontur.proj().sheets.find(s => s.id === window.__sh).items.filter(i => i.t === 'pic').map(i => ({ x: i.x, y: i.y, w: i.w, h: i.h, ref: i.src.ref })));
    // ---- the paste in the model: not taken
    const k0 = await fire('paste', ['__png']);
    ok(k0 === false, 'the paste in the model is not taken');
    ok((await K(() => window.__kontur.picStats().n)) === 0, 'nothing is stored');
    // ---- the sheet
    await K(() => {
      const k = window.__kontur;
      k.setWS('proj');
      k.goSheet(window.__sh);
    });
    await pg.waitForTimeout(600);
    // a text field has the focus: the paste is for it
    await K(() => {
      const i = document.createElement('input');
      i.id = 'tmpIn';
      document.body.appendChild(i);
      i.focus();
    });
    const pdef = await K(() => {
      const dt = new DataTransfer();
      dt.items.add(window.__png);
      const ev = new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt });
      document.querySelector('#tmpIn').dispatchEvent(ev);
      return ev.defaultPrevented;
    });
    ok(pdef === false, 'the paste into a text field is not taken');
    await K(() => document.querySelector('#tmpIn').remove());
    // ---- paste
    const pd = await fire('paste', ['__png']);
    ok(pd === true, 'the paste is taken on the sheet');
    await pg.waitForTimeout(900);
    let L = await items();
    ok(L.length === 1 && Math.abs(L[0].w / L[0].h - 1.5) < 0.05, 'pasted: ' + JSON.stringify(L));
    await pg.screenshot({ path: path.join(A.OUT, 'si1-paste-1-pasted.png') });
    // the same picture once more: one record
    await fire('paste', ['__png']);
    await pg.waitForTimeout(700);
    L = await items();
    ok(L.length === 2 && L[0].ref === L[1].ref, 'the same picture: two items, one reference');
    ok((await K(() => window.__kontur.picStats().n)) === 1, 'one record');
    // ---- drop where the pointer is
    const pt = await K(() => {
      const r = document.querySelector('#cv').getBoundingClientRect();
      const s = window.__kontur.w2s({ x: 300, y: 150 });
      return { x: r.left + s.x, y: r.top + s.y };
    });
    ok((await fire('dragover', ['__jpg'], pt)) === true, 'dragover of files is accepted');
    ok((await fire('drop', ['__jpg'], pt)) === true, 'the drop is taken');
    await pg.waitForTimeout(900);
    L = await items();
    const dj = L.find(i => i.w < i.h);
    ok(dj && Math.abs(dj.x - 300) < 3 && dj.y < 150, 'the dropped picture is where the pointer was: ' + JSON.stringify(dj));
    await pg.screenshot({ path: path.join(A.OUT, 'si1-paste-2-dropped.png') });
    // ---- refusals and conversions
    const nBefore = (await items()).length;
    await fire('drop', ['__fake'], pt);
    await pg.waitForTimeout(500);
    ok((await items()).length === nBefore, 'a file called .png whose content is HTML is refused');
    await fire('drop', ['__svg'], pt);
    await pg.waitForTimeout(1200);
    const sv = await K(() => {
      const k = window.__kontur;
      const its = k.proj().sheets.find(s => s.id === window.__sh).items.filter(i => i.t === 'pic');
      const last = its[its.length - 1];
      const d = k.picGet(last.src.ref);
      return { n: its.length, head: d.image.slice(0, 22), svg: /svg|script/i.test(d.image.slice(0, 200)), pwn: window.__pwn || 0, w: d.w };
    });
    ok(sv.n === nBefore + 1 && sv.head === 'data:image/png;base64,' && !sv.svg && !sv.pwn, 'SVG became a PNG, no script ran: ' + JSON.stringify(sv));
    await fire('drop', ['__wide'], pt);
    await pg.waitForTimeout(2500);
    const wd = await K(() => {
      const k = window.__kontur;
      const its = k.proj().sheets.find(s => s.id === window.__sh).items.filter(i => i.t === 'pic');
      const d = k.picGet(its[its.length - 1].src.ref);
      return { w: d.w, h: d.h };
    });
    ok(wd.w === 6000 && wd.h === 103, 'a picture over 6000 px is reduced: ' + JSON.stringify(wd));
    // all pictures are drawn: the screenshot
    await K(() => window.__kontur.shCur && 0);
    await pg.waitForTimeout(500);
    await pg.screenshot({ path: path.join(A.OUT, 'si1-paste-3-all.png') });
    // Ctrl+Z removes the last pasted picture (one undo step per paste)
    const n1 = (await items()).length;
    await pg.keyboard.press('Control+z');
    await pg.waitForTimeout(400);
    ok((await items()).length === n1 - 1, 'Ctrl+Z: one picture less');
    const errs = pg.errs.filter(e => !/WebGL|THREE|favicon/i.test(e));
    ok(!errs.length, 'page errors: ' + errs.join(' | '));
    await A.stop();
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
    try { await A.stop(); } catch (e) {}
  }
})();
