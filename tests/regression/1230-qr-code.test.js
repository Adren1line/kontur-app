// Task 13 (help of an element): the QR encoder (ISO/IEC 18004, byte mode, versions 1–10) and the design of the picture.
// The matrix is checked three ways: the capacities of the standard (bytes per version and level), the reference vectors (hash of the matrix of known strings,
// verified once with an independent decoder), and — when OpenCV is installed here — the decoding of the matrices by that decoder. The design: quiet zone and
// contrast warnings, rounding, frame, caption (escaped), logo (raises the level), the sheet of stickers.
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const crypto = require('crypto'),
      fs = require('fs'),
      path = require('path'),
      cp = require('child_process');
    // 1. capacities of the standard (bytes in the byte mode): versions 1–10, levels L M Q H
    const CAP = {
      1: [17, 14, 11, 7], 2: [32, 26, 20, 14], 3: [53, 42, 32, 24], 4: [78, 62, 46, 34], 5: [106, 84, 60, 44],
      6: [134, 106, 74, 58], 7: [154, 122, 86, 64], 8: [192, 152, 108, 84], 9: [230, 180, 130, 98], 10: [271, 213, 151, 119]
    };
    for (const v of Object.keys(CAP)) ['L', 'M', 'Q', 'H'].forEach((l, i) => ok(qrCapacity(+v, l) === CAP[v][i], `capacity v${v}-${l}: ${qrCapacity(+v, l)} vs ${CAP[v][i]}`));
    // 2. sizes and fit
    let q = qrEncode('A', { ec: 'L' });
    ok(q.ok && q.version === 1 && q.size === 21, 'v1 is 21 modules');
    q = qrEncode('x'.repeat(18), { ec: 'L' });
    ok(q.ok && q.version === 2 && q.size === 25, 'one byte over v1 → v2');
    q = qrEncode('y'.repeat(271), { ec: 'L' });
    ok(q.ok && q.version === 10 && q.size === 57, 'v10 holds 271 bytes at L');
    q = qrEncode('y'.repeat(272), { ec: 'L' });
    ok(!q.ok && /слишком длинный/.test(q.msg) && q.max === 271, 'too long: ' + q.msg);
    // finder patterns and the dark module
    q = qrEncode('https://example.com/help', { ec: 'M' });
    const R = qrRows(q);
    ok(R[0].slice(0, 7) === '1111111' && R[1].slice(0, 7) === '1000001' && R[3].slice(0, 7) === '1011101', 'finder pattern');
    ok(R[q.size - 8][8] === '1', 'dark module');
    ok(q.get(6, 8) === (8 % 2 === 0) && q.get(8, 6) === (8 % 2 === 0), 'timing pattern');
    // 3. reference vectors (verified with an independent decoder when they were taken)
    const hash = (t, ec) => crypto.createHash('sha1').update(qrRows(qrEncode(t, { ec })).join('\n')).digest('hex').slice(0, 12);
    const V = [
      ['https://example.com/help', 'M', 2, '0a107b77cf61'],
      ['#help=m:abc', 'L', 1, 'e6b458643f7a'],
      ['Контур: справка', 'Q', 3, 'b744184d6636'],
      ['0'.repeat(100), 'H', 10, '60a18262b05f']
    ];
    for (const [t, ec, ver, h] of V) {
      const m = qrEncode(t, { ec });
      ok(m.version === ver, `version of ${t.slice(0, 12)}: ${m.version}`);
      ok(hash(t, ec) === h, `matrix of «${t.slice(0, 16)}» (${ec}): ${hash(t, ec)} ≠ ${h}`);
    }
    // 4. an independent decoder, when there is one (OpenCV in Python): the matrices of all levels and versions up to 10 are read back
    let dec = 'skipped (no OpenCV)';
    try {
      const out = path.join(__dirname);
      const cases = [];
      const T = ['https://kontur.example/app#help=m%3Aabc', 'Привет, справка №7', 'q'.repeat(90), 'w'.repeat(200), 'e'.repeat(268)];
      let i = 0;
      for (const t of T)
        for (const ec of ['L', 'M', 'Q', 'H']) {
          const m = qrEncode(t, { ec });
          if (!m.ok) continue;
          for (let mask = 0; mask < 8; mask += 7) {
            const mm = qrEncode(t, { ec, mask });
            const k = 6,
              Q = 4,
              W = (mm.size + 2 * Q) * k;
            const rows = [];
            for (let y = 0; y < W; y++) {
              const r = [];
              for (let x = 0; x < W; x++) r.push(mm.get(Math.floor(x / k) - Q, Math.floor(y / k) - Q) ? 0 : 255);
              rows.push(r.join(' '));
            }
            const f = path.join(out, `qr-dec-${i}.pgm`);
            fs.writeFileSync(f, `P2\n${W} ${W}\n255\n${rows.join('\n')}\n`);
            fs.writeFileSync(f + '.txt', t);
            cases.push(f);
            i++;
          }
        }
      const py = `import cv2,sys\nbad=0\nfor f in sys.argv[1:]:\n    im=cv2.imread(f,0)\n    r,_,_=cv2.QRCodeDetectorAruco().detectAndDecode(im)\n    if r!=open(f+'.txt',encoding='utf8').read():\n        r,_,_=cv2.QRCodeDetector().detectAndDecode(im)\n    t=open(f+'.txt',encoding='utf8').read()\n    if r!=t:\n        bad+=1\n        print('BAD',f)\nprint('DECODED',len(sys.argv)-1-bad,'of',len(sys.argv)-1)\n`;
      const pf = path.join(out, 'qr-dec.py');
      fs.writeFileSync(pf, py);
      let res = '';
      try {
        res = cp.execFileSync('python3', ['-I', pf, ...cases], { encoding: 'utf8', timeout: 90000, stdio: ['ignore', 'pipe', 'pipe'] });
      } catch (e) {
        res = String((e.stdout || '') + (e.stderr || ''));
      }
      for (const f of cases) {
        try {
          fs.unlinkSync(f);
          fs.unlinkSync(f + '.txt');
        } catch (_) {}
      }
      try {
        fs.unlinkSync(pf);
      } catch (_) {}
      if (/DECODED (\d+) of (\d+)/.test(res)) {
        const [, a, b] = /DECODED (\d+) of (\d+)/.exec(res);
        ok(a === b && +b > 20, 'the decoder read ' + a + ' of ' + b + ' matrices\n' + res);
        dec = `OpenCV read ${a} of ${b}`;
      } else if (!/No module|not found|ModuleNotFound|ENOENT/.test(res)) ok(false, 'decoder: ' + res.slice(0, 300));
    } catch (e) {
      if (/decoder|read \d/.test(e.message)) throw e;
    }
    // 5. design: warnings
    const base = qrDesignNorm({});
    ok(base.px === 512 && base.fg === '#000000' && base.quiet === 4 && base.fmt === 'svg', 'defaults');
    ok(qrWarnings({}).length === 0, 'the default design has no warnings');
    ok(qrWarnings({ quiet: 2 }).some(w => /Тихая зона 2/.test(w)), 'quiet zone warning');
    ok(qrWarnings({ fg: '#bbbbbb', bg: '#ffffff' }).some(w => /Низкий контраст/.test(w)), 'low contrast warning');
    ok(qrWarnings({ fg: '#ffffff', bg: '#000000' }).some(w => /инверси/.test(w)), 'inverted warning');
    ok(qrContrast('#000000', '#ffffff') > 20.9 && qrContrast('#000', '#000') === 1, 'contrast ratio');
    ok(qrDesignNorm({ fg: 'url(javascript:x)', bg: '"><script>' }).fg === '#000000', 'a bad colour falls back');
    ok(qrDesignNorm({ px: 99999, round: 9, quiet: -3 }).px === 4096 && qrDesignNorm({ round: 9 }).round === 0.5 && qrDesignNorm({ quiet: -3 }).quiet === 0, 'ranges');
    // 6. the picture
    const T = 'https://kontur.example/#help=m%3Aabc';
    const p0 = qrPicture(T, {});
    ok(p0.ok && /^<svg /.test(p0.svg) && /viewBox="0 0 /.test(p0.svg), 'svg');
    ok(!/<text/.test(p0.svg) && !/<image/.test(p0.svg), 'no caption, no logo by default');
    const side = p0.size + 8;
    ok(new RegExp(`viewBox="0 0 ${side} ${side}"`).test(p0.svg), 'the quiet zone of 4 modules is inside the picture: ' + p0.svg.slice(0, 200));
    const pr = qrPicture(T, { round: 0.4, frame: true, label: 'custom', text: '<b>Диван & "кресло"</b>' });
    ok(/ a[\d.]+ /.test(pr.svg) || /a0\.4 0\.4/.test(pr.svg), 'rounded modules');
    ok(/stroke-width/.test(pr.svg), 'frame');
    ok(/&lt;b&gt;Диван &amp; &quot;кресло&quot;&lt;\/b&gt;/.test(pr.svg) && !/<b>/.test(pr.svg), 'the caption is escaped');
    ok(qrPicture(T, { label: 'name' }, { caption: 'Смеситель' }).svg.includes('Смеситель'), 'caption: name of the item');
    const png1 = 'data:image/png;base64,iVBORw0KGgo=';
    const pl = qrPicture(T, { logo: png1, ec: 'L', logoSize: 0.12 });
    ok(pl.ok && pl.ec === 'Q' && /<image /.test(pl.svg), 'a logo raises the level to Q: ' + pl.ec);
    ok(qrPicture(T, { logo: png1, logoSize: 0.25 }).ec === 'H' && qrPicture(T, { logo: png1 }).ec === 'H', 'a wide logo → H');
    ok(!/<image/.test(qrPicture(T, { logo: 'data:image/svg+xml;base64,PHN2Zz4=' }).svg), 'an svg logo is refused');
    ok(!/<image/.test(qrPicture(T, { logo: 'javascript:alert(1)' }).svg), 'a script logo is refused');
    // the modules under the logo are not drawn, the code around stays a code of the same matrix
    ok(pl.matrix.version === qrEncode(T, { ec: 'Q' }).version, 'same matrix, the level is Q');
    ok(!qrPicture('x'.repeat(300), {}).ok, 'a too long address gives a message, not a picture');
    // 7. stickers
    const items = Array.from({ length: 24 }, (_, i) => ({ text: 'https://kontur.example/#help=m%3A' + i, caption: 'Позиция ' + i + ' <x>' }));
    const st = qrStickers(items, {}, { cell: 40 });
    ok(st.ok && st.cols === 4 && st.rows === 6 && st.per === 24 && st.pages.length === 1, `grid 4×6: ${st.cols}×${st.rows}`);
    ok(qrStickers(items, {}, { cell: 60 }).pages.length === 2 && qrStickers(items, {}, { cell: 60 }).per === 12, 'more pages when the cells are big');
    ok(/&lt;x&gt;/.test(st.svg) && !/<x>/.test(st.svg), 'captions of stickers are escaped');
    ok(/width="210mm" height="297mm"/.test(st.svg), 'A4');
    ok(!qrStickers([], {}).ok, 'no positions — no sheet');
    console.log('decoder:', dec);
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
