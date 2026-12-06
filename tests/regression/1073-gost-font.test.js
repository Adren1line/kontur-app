// fu2: the drawing font «ГОСТ тип А / Б» (GOST 2.304-81; OpenGOST, SIL OFL) is the second built-in font: it is in the register and in
// src/fonts/fonts.json (the same list), the files and the licence are beside them, the files are subsets with Latin, Cyrillic, digits and
// the signs ⌀ ° ± × (read from the font tables), the lists show the Russian name, the stack has a fallback, the family is Latin so that the
// project, the CSS and the DXF style table carry it; the DXF names the style and the font file; the default font of the project stays Montserrat.
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const fs = require('fs'),
      path = require('path');
    const dir = path.join(__dirname, '..', '..', 'src', 'fonts');
    const J = JSON.parse(fs.readFileSync(path.join(dir, 'fonts.json'), 'utf8'));
    const emb = FONT_REG.filter(f => f.kind === 'embedded').map(f => f.name).sort();
    ok(emb.join() === J.fonts.map(f => f.family).sort().join() && emb.length === 3, 'register and fonts.json: ' + emb);
    ok(FONT_DEFAULT === 'Montserrat' && docFont() === 'Montserrat', 'the font of a new project stays Montserrat');
    ok(fontShown('GOST type A') === 'ГОСТ тип А' && fontShown('GOST type B') === 'ГОСТ тип Б' && fontShown('Montserrat') === 'Montserrat', 'names in the lists');
    ok(fontLabel('GOST type A') === 'ГОСТ тип А', 'label in a select: ' + fontLabel('GOST type A'));
    ok(/^400 12px "GOST type A", "GOST type B", /.test(fontCss({ font: 'GOST type A' }, 12)) && /^italic 400 12px "GOST type B"/.test(fontCss({ font: 'GOST type B', ital: true }, 12)), 'CSS of the font: ' + fontCss({ font: 'GOST type A' }, 12));
    ok(fontKeepsLook('GOST type A') && fontInstalled('GOST type A'), 'a built-in font is always there');
    ok(FONT_REG.every(f => f.fb && /sans-serif|serif|monospace|cursive/.test(f.fb)), 'every font has a fallback');
    // the licence and the files
    const lic = fs.readFileSync(path.join(dir, 'OFL-OpenGOST.txt'), 'utf8');
    ok(/SIL OPEN FONT LICENSE Version 1\.1/.test(lic) && /OpenGOST/.test(lic), 'licence text');
    const need = [0x41, 0x7a, 0x30, 0x39, 0x410, 0x44f, 0x401, 0x451, 0x2300, 0xb0, 0xb1, 0xd7, 0x2116];
    for (const F of J.fonts.filter(f => /GOST/.test(f.family))) {
      ok(fs.existsSync(path.join(dir, F.license)), 'licence of ' + F.family);
      ok(F.faces.length === 2 && F.faces.some(g => g.style === 'italic') && F.faces.some(g => g.style === 'normal'), 'upright and slanted faces of ' + F.family);
      for (const g of F.faces) {
        const b = fs.readFileSync(path.join(dir, g.file));
        ok(b.length > 10000 && b.length < 60000, g.file + ' size ' + b.length);
        ok(b.slice(0, 4).toString() === 'wOFF', g.file + ' is a woff');
        // the cmap: unzip the table directory of the woff and read format 4 of the cmap
        const zlib = require('zlib');
        const nt = b.readUInt16BE(12);
        let cm = null;
        for (let i = 0; i < nt; i++) {
          const o = 44 + i * 20;
          if (b.slice(o, o + 4).toString() === 'cmap') {
            const off = b.readUInt32BE(o + 4),
              cl = b.readUInt32BE(o + 8),
              ol = b.readUInt32BE(o + 12);
            const raw = b.slice(off, off + cl);
            cm = cl === ol ? raw : zlib.inflateSync(raw);
          }
        }
        ok(cm, 'cmap of ' + g.file);
        const covered = new Set();
        const n = cm.readUInt16BE(2);
        for (let i = 0; i < n; i++) {
          const pid = cm.readUInt16BE(4 + i * 8),
            eid = cm.readUInt16BE(6 + i * 8),
            so = cm.readUInt32BE(8 + i * 8);
          if (cm.readUInt16BE(so) !== 4 || !(pid === 3 || pid === 0)) continue;
          const sc = cm.readUInt16BE(so + 6) / 2,
            endO = so + 14,
            startO = endO + sc * 2 + 2;
          for (let s = 0; s < sc; s++) {
            const e = cm.readUInt16BE(endO + s * 2),
              st = cm.readUInt16BE(startO + s * 2);
            for (const c of need) if (c >= st && c <= e) covered.add(c);
          }
        }
        for (const c of need) ok(covered.has(c), g.file + ' lacks U+' + c.toString(16));
      }
    }
    // the font in a text and in the DXF: the style of the font and its file
    emptyDocument();
    const lay = ensureLayer('Текст');
    addEnt({ type: 'text', p: P(0, 0), s: 'ГОСТ 2.304 ⌀25 ±5°', h: 300, font: 'GOST type A', layer: lay });
    addEnt({ type: 'text', p: P(0, 800), s: 'тип Б', h: 300, font: 'GOST type B', ital: true, layer: lay });
    const X = writeDXF(planCad({ scale: 50 }));
    const L = X.split('\n').map(s => s.trim());
    const rec = n => L.findIndex((l, k) => l === 'AcDbTextStyleTableRecord' && L[k + 2] === n);
    ok(rec('GOST type A') > 0 && rec('GOST type B') > 0, 'text styles of the GOST fonts are in the DXF');
    ok(X.includes('gost_a.ttf') && X.includes('gost_b.ttf'), 'font files of the styles');
    // the text editor of a project in the old font keeps working; the select lists the new fonts
    ok(FONTS.includes('GOST type A') && FONTS.includes('GOST type B'), 'the fonts are in the list of a text');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
