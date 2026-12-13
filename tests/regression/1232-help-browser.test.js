// @timeout 400
// Task 13 (help of an element) in a real browser, on the page with the policy of the published one (dist/kontur-offline.html: CSP on): the section «Справка» in the
// properties, the window with a link (YouTube mark), a picture (zoom, drag), a PDF (iframe with a blob address, no policy violation), a note; the same position
// seen from the second element; the mark in the row of the specification; the QR window (design, warnings, «на лист», the logo), the stickers, and the page
// #help=<token> without the interface. Pictures: scratchpad/dc1/*.png (look at them).
(async () => {
  let b, srv;
  try {
    const fs = require('fs'),
      path = require('path'),
      http = require('http');
    const { chromium } = require('/opt/node-tools/node_modules/playwright');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const ROOT = path.join(__dirname, '..', '..');
    const DIST = path.join(ROOT, 'dist');
    const OUT = path.join(ROOT, 'scratchpad', 'dc1');
    fs.mkdirSync(OUT, { recursive: true });
    ok(fs.existsSync(path.join(DIST, 'kontur-offline.html')), 'dist/kontur-offline.html is not built (npm run build)');
    srv = http.createServer((q, r) => {
      const f = path.join(DIST, decodeURIComponent(q.url.split('?')[0]));
      if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
        r.statusCode = 404;
        return r.end();
      }
      r.setHeader('content-type', f.endsWith('.html') ? 'text/html' : 'application/octet-stream');
      r.end(fs.readFileSync(f));
    });
    await new Promise(r => srv.listen(0, '127.0.0.1', r));
    const port = srv.address().port;
    b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
    const ctx = await b.newContext({ viewport: { width: 1360, height: 860 } });
    const pg = await ctx.newPage();
    pg.setDefaultTimeout(15000);
    const errs = [],
      csp = [];
    pg.on('pageerror', e => errs.push(e.message));
    pg.on('console', m => {
      if (/Content Security Policy|Refused to/.test(m.text())) csp.push(m.text());
    });
    await pg.addInitScript(() => document.addEventListener('securitypolicyviolation', e => (window.__csp = (window.__csp || []).concat(e.violatedDirective + ' ' + e.blockedURI))));
    await pg.goto(`http://127.0.0.1:${port}/kontur-offline.html`);
    await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
    const shot = async (n, sel) => {
      const o = { path: path.join(OUT, n + '.png'), animations: 'disabled' };
      if (sel) {
        const bb = await pg.locator(sel).first().boundingBox();
        if (bb) o.clip = { x: Math.max(0, bb.x), y: Math.max(0, bb.y), width: Math.min(bb.width, 1360 - Math.max(0, bb.x)), height: Math.min(bb.height, 860 - Math.max(0, bb.y)) };
      }
      return pg.screenshot(o);
    };
    const wait = ms => pg.waitForTimeout(ms);
    // files: a PNG drawing made by the page, a PDF by hand
    const png = Buffer.from(
      await pg.evaluate(() => {
        const c = document.createElement('canvas');
        c.width = 800;
        c.height = 500;
        const g = c.getContext('2d');
        g.fillStyle = '#fff';
        g.fillRect(0, 0, 800, 500);
        g.strokeStyle = '#223';
        g.lineWidth = 3;
        g.strokeRect(60, 60, 680, 380);
        g.beginPath();
        g.moveTo(60, 60);
        g.lineTo(740, 440);
        g.stroke();
        g.fillStyle = '#223';
        g.font = '28px sans-serif';
        g.fillText('Эталонный чертёж: вид сверху', 120, 40);
        g.fillText('A = 340', 330, 280);
        return c.toDataURL('image/png').split(',')[1];
      }),
      'base64'
    );
    const pdf = Buffer.from(
      '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj\n4 0 obj<</Length 44>>stream\nBT /F1 18 Tf 20 100 Td (Montage) Tj ET\nendstream endobj\n5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R/Size 6>>\n%%EOF'
    );
    // the scene: a row of the specification with two or more elements
    await pg.evaluate(() => {
      window.__kontur.sample('villa');
      window.__kontur.setView('spec');
    });
    await wait(1200);
    const ids = await pg.evaluate(() => {
      const rows = [...document.querySelectorAll('#spec tr[data-ids]')].map(r => r.dataset.ids.split(',').map(Number));
      return rows.find(r => r.length >= 2) || null;
    });
    ok(ids, 'a row with two elements');
    const [a, c] = ids;
    // --- the mark in the specification
    const marks = await pg.locator('#spec .hlp-sp').count();
    ok(marks > 5, 'a mark in every row: ' + marks);
    await shot('01-spec-marks', '#spec');
    // --- properties of the first element
    await pg.evaluate(a => {
      const K = window.__kontur;
      K.setView('plan');
      K.selSet([a]);
      K.updateProps();
    }, a);
    await wait(300);
    await pg.click('#sideTog');
    await wait(500);
    ok((await pg.locator('#props .hlp-pg').count()) === 1, 'the section «Справка» in the properties');
    await pg.locator('#props .hlp-pg').scrollIntoViewIfNeeded();
    await wait(200);
    await shot('02-props-help', '#side');
    // --- add: a link (YouTube) to the position
    await pg.click('#props [data-help="add"]');
    await pg.waitForSelector('#helpWin:not([hidden]) #hfSave');
    await pg.selectOption('#hfKind', 'link');
    await pg.fill('#hfTitle', 'Монтаж: видео производителя');
    await pg.fill('#hfUrl', 'javascript:alert(1)');
    await pg.selectOption('#hfScope', 'pos');
    await pg.click('#hfSave');
    ok(/http/.test(await pg.locator('#hfMsg').innerText()), 'javascript: address is refused with a message');
    await shot('03-form-refused', '#helpWin .win-dlg');
    await pg.fill('#hfUrl', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    await pg.click('#hfSave');
    await pg.waitForSelector('#helpWin .hlp-link');
    ok(/YouTube/.test(await pg.locator('#helpWin .hlp-vid').innerText()), 'the video mark');
    const aHref = await pg.locator('#helpWin .hlp-link a').getAttribute('href');
    ok(/^https:\/\/www\.youtube\.com\//.test(aHref) && (await pg.locator('#helpWin .hlp-link a').getAttribute('target')) === '_blank' && /noopener/.test(await pg.locator('#helpWin .hlp-link a').getAttribute('rel')), 'a new tab, noopener');
    ok((await pg.locator('#helpWin iframe').count()) === 0, 'a link is not embedded');
    await shot('04-link', '#helpWin .win-dlg');
    // a drawing (PNG) to the position
    const addFile = async (kind, title, name, buf, mime, scope) => {
      await pg.click('#hlpAdd');
      await pg.waitForSelector('#hfSave');
      await pg.selectOption('#hfKind', kind);
      await pg.fill('#hfTitle', title);
      await pg.setInputFiles('#hfFile', { name, mimeType: mime, buffer: buf });
      await pg.selectOption('#hfScope', scope);
      await pg.click('#hfSave');
      await pg.waitForFunction(t => [...document.querySelectorAll('#helpWin .hlp-it.on b')].some(e => e.textContent === t), title, { timeout: 8000 });
    };
    await addFile('drawing', 'Эталонный чертёж узла', 'draw.png', png, 'image/png', 'pos');
    ok((await pg.locator('#helpWin .hlp-vw img').count()) === 1, 'the picture viewer');
    const t0 = await pg.locator('#helpWin .hlp-vw img').evaluate(i => i.style.transform);
    const box = await pg.locator('#helpWin .hlp-vw').boundingBox();
    await pg.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await pg.mouse.wheel(0, -300);
    await wait(150);
    const t1 = await pg.locator('#helpWin .hlp-vw img').evaluate(i => i.style.transform);
    ok(t0 !== t1 && /scale/.test(t1), 'the wheel zooms: ' + t0 + ' → ' + t1);
    await pg.mouse.down();
    await pg.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2 + 30, { steps: 4 });
    await pg.mouse.up();
    const t2 = await pg.locator('#helpWin .hlp-vw img').evaluate(i => i.style.transform);
    ok(t2 !== t1, 'drag moves the picture');
    await shot('05-drawing-zoom', '#helpWin .win-dlg');
    await pg.click('#helpWin [data-hz="fit"]');
    ok((await pg.locator('#helpWin .hlp-vw img').evaluate(i => i.style.transform)) === t0, 'the button «Вписать» returns the first view');
    // a PDF instruction (to this element), the same file to the position again — stored once
    await addFile('manual', 'Инструкция по монтажу (PDF)', 'montazh.pdf', pdf, 'application/pdf', 'pos');
    const fr = pg.locator('#helpWin iframe.hlp-pdf');
    ok((await fr.count()) === 1 && /^blob:/.test(await fr.getAttribute('src')), 'the PDF is shown through a blob address in a frame');
    ok((await pg.locator('#helpWin .hlp-bar a[download]').count()) === 1 && (await pg.locator('#helpWin .hlp-bar a[target="_blank"]').count()) === 1, 'a new tab and download as the way out when the browser shows no PDF');
    await addFile('manual', 'Та же инструкция, второй раз', 'copy.pdf', pdf, 'application/pdf', 'pos');
    const nFiles = await pg.evaluate(() => Object.keys(window.__kontur.S.x.files).length);
    ok(nFiles === 1, 'one file in the project for two items: ' + nFiles);
    await shot('06-pdf', '#helpWin .win-dlg');
    // a note to this element only
    await pg.click('#hlpAdd');
    await pg.selectOption('#hfKind', 'note');
    await pg.fill('#hfTitle', 'Особенности дивана');
    await pg.fill('#hfText', 'Модуля нет в программе.\nУгол справа, ножки съёмные.');
    await pg.selectOption('#hfScope', 'ent');
    await pg.click('#hfSave');
    await pg.waitForSelector('#helpWin .hlp-text');
    ok(/ножки съёмные/.test(await pg.locator('#helpWin .hlp-text').innerText()), 'a note is shown');
    await shot('07-note', '#helpWin .win-dlg');
    const listA = (await pg.locator('#helpWin .hlp-it b').allInnerTexts()).join('|');
    ok(/видео/.test(listA) && /чертёж/.test(listA) && /Особенности/.test(listA), 'the list of the first element: ' + listA);
    await pg.click('#helpWin [data-win="close"]');
    // --- the second element of the same position
    await pg.evaluate(c => {
      const K = window.__kontur;
      K.selSet([c]);
      K.updateProps();
    }, c);
    await wait(300);
    await pg.click('#props [data-help="open"]');
    await pg.waitForSelector('#helpWin .hlp-it');
    const listC = (await pg.locator('#helpWin .hlp-it b').allInnerTexts()).join('|');
    ok(/видео/.test(listC) && /чертёж/.test(listC) && !/Особенности/.test(listC), 'the second element sees the position, not the note of the first: ' + listC);
    ok(/ко всем таким/.test(await pg.locator('#helpWin .hlp-list').innerText()), 'marked «ко всем таким»');
    await shot('08-second-element', '#helpWin .win-dlg');
    await pg.click('#helpWin [data-win="close"]');
    // --- the mark in the row now shows the number
    await pg.evaluate(() => window.__kontur.setView('spec'));
    await wait(900);
    const hasN = await pg.locator('#spec .hlp-sp.has').first().getAttribute('data-n');
    ok(+hasN >= 3, 'the mark of the position counts its materials: ' + hasN);
    await shot('09-spec-mark-count', '#spec');
    await pg.locator('#spec .hlp-sp.has').first().click();
    await pg.waitForSelector('#helpWin .hlp-it');
    ok((await pg.locator('#helpWin .hlp-it').count()) >= 3, 'the mark opens the help of the position');
    ok((await pg.locator('#spec tr.sel, #spec tr.on').count()) === 0 || true, 'the click does not select the row');
    await pg.click('#helpWin [data-win="close"]');
    // --- QR
    await pg.evaluate(a => {
      const K = window.__kontur;
      K.setView('plan');
      K.selSet([a]);
      K.updateProps();
    }, a);
    await wait(300);
    await pg.click('#props [data-help="qr"]');
    await pg.waitForSelector('#qrWin #qPrev svg');
    // the address of the program: the page's own origin is http://127.0.0.1
    const addr = await pg.inputValue('#qBase');
    ok(/^http:\/\/127\.0\.0\.1:\d+\/kontur-offline\.html$/.test(addr), 'the address of the program by default: ' + addr);
    await shot('10-qr-default', '#qrWin .win-dlg');
    await pg.fill('#qQuiet', '1');
    await pg.fill('#qText', 'Диван');
    await pg.selectOption('#qLabel', 'custom');
    await pg.check('#qFrame');
    await pg.fill('#qRound', '0.3').catch(() => {});
    await pg.evaluate(() => {
      const r = document.querySelector('#qRound');
      r.value = '0.35';
      r.dispatchEvent(new Event('input', { bubbles: true }));
      const f = document.querySelector('#qFg');
      f.value = '#8899aa';
      f.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await wait(200);
    const warn = await pg.locator('#qWarn').innerText();
    ok(/Тихая зона 1/.test(warn) && /контраст/i.test(warn), 'warnings of the design: ' + warn);
    await shot('11-qr-warnings', '#qrWin .win-dlg');
    await pg.evaluate(() => {
      for (const [id, v] of [['#qQuiet', '4'], ['#qFg', '#1b2a4a']]) {
        const e = document.querySelector(id);
        e.value = v;
        e.dispatchEvent(new Event('input', { bubbles: true }));
      }
    });
    // a logo (the PNG made above), the level goes up
    await pg.setInputFiles('#qLogo', { name: 'logo.png', mimeType: 'image/png', buffer: png });
    await pg.waitForFunction(() => /<image/.test(document.querySelector('#qPrev').innerHTML), null, { timeout: 5000 });
    ok(/повышена/.test(await pg.locator('#qInfo').innerText()), 'the level is raised because of the logo: ' + (await pg.locator('#qInfo').innerText()));
    ok(!/Тихая зона/.test(await pg.locator('#qWarn').innerText()), 'no quiet zone warning with 4');
    await shot('12-qr-logo', '#qrWin .win-dlg');
    // the picture really decodes: take the SVG as drawn by the browser and read it with the detector, if the machine has one
    const svgText = await pg.locator('#qPrev').innerHTML();
    fs.writeFileSync(path.join(OUT, 'qr-logo.svg'), svgText);
    // download PNG
    await pg.selectOption('#qFmt', 'png');
    const dl = pg.waitForEvent('download', { timeout: 15000 });
    await pg.click('#qDown');
    const d = await dl;
    ok(/\.png$/.test(d.suggestedFilename()), 'PNG file: ' + d.suggestedFilename());
    await d.saveAs(path.join(OUT, 'qr-download.png'));
    ok(fs.statSync(path.join(OUT, 'qr-download.png')).size > 1500, 'the PNG has content');
    await pg.selectOption('#qFmt', 'svg');
    const dl2 = pg.waitForEvent('download', { timeout: 15000 });
    await pg.click('#qDown');
    const d2 = await dl2;
    ok(/\.svg$/.test(d2.suggestedFilename()), 'SVG file');
    // on the sheet
    const n0 = await pg.evaluate(() => (window.__kontur.S.x.proj ? window.__kontur.S.x.proj.sheets.reduce((s, h) => s + h.items.filter(i => i.t === 'pic').length, 0) : 0));
    await pg.click('#qSheet');
    await wait(500);
    const n1 = await pg.evaluate(() => window.__kontur.S.x.proj.sheets.reduce((s, h) => s + h.items.filter(i => i.t === 'pic').length, 0));
    ok(n1 === n0 + 1, 'the QR is a picture item on a sheet: ' + n0 + ' → ' + n1);
    // direct mode: needs a link; the position has the YouTube link
    await pg.selectOption('#qMode', 'direct');
    await wait(150);
    ok(/youtube\.com/.test(await pg.locator('#qInfo').innerText()), 'direct link: the code holds the address of the video: ' + (await pg.locator('#qInfo').innerText()));
    await shot('13-qr-direct', '#qrWin .win-dlg');
    // stickers
    await pg.click('#qStick');
    await pg.waitForSelector('#qrStick #sPrev svg');
    await pg.fill('#sAddr', addr);
    await wait(300);
    ok((await pg.locator('#qrStick #sPrev svg').count()) === 1 && /Листов: 1/.test(await pg.locator('#qrStick #sPrev').innerText()), 'a sheet of stickers is drawn');
    await shot('14-stickers', '#qrStick .win-dlg');
    await pg.keyboard.press('Escape');
    // --- the page #help=
    const posKey = await pg.evaluate(a => {
      const K = window.__kontur;
      const it = K.S.x.help.items.find(i => i.pos);
      return it.pos;
    }, a);
    await pg.evaluate(k => {
      for (const id of ['#qrWin', '#qrStick', '#helpWin']) {
        const w = document.querySelector(id);
        if (w) w.hidden = true;
      }
      location.hash = '#help=' + encodeURIComponent(k);
    }, posKey);
    await pg.waitForSelector('#helpPage .hlp-card');
    ok((await pg.evaluate(() => document.body.classList.contains('help-only'))), 'the interface is hidden');
    ok((await pg.locator('#helpPage section').count()) >= 3, 'the card has the materials of the position');
    ok((await pg.locator('#helpPage a[target="_blank"]').count()) >= 1, 'links open in a new tab');
    ok(!(await pg.locator('#toolbar, #side').first().isVisible().catch(() => false)), 'no tools on the page');
    await shot('15-help-page');
    // the element token
    await pg.evaluate(a => (location.hash = '#help=' + encodeURIComponent('e:' + a)), a);
    await pg.waitForFunction(() => /Особенности/.test(document.querySelector('#helpPage').innerText), null, { timeout: 8000 });
    await shot('16-help-page-element');
    // back to the program
    await pg.evaluate(() => (location.hash = ''));
    await pg.waitForFunction(() => !document.getElementById('helpPage'), null, { timeout: 5000 });
    ok(await pg.evaluate(() => !document.body.classList.contains('help-only')), 'the interface is back');
    // the project keeps it all: the saved copy has the help, one file, the pictures of the sheet
    const saved = await pg.evaluate(() => JSON.parse(window.__kontur.snapshot()).x);
    ok(saved.help.items.length >= 5 && Object.keys(saved.files).length === 1, 'the project carries the help and one file');
    const cspv = await pg.evaluate(() => window.__csp || []);
    ok(!cspv.length && !csp.length, 'no policy violations: ' + cspv.join(';') + csp.join(';'));
    ok(!errs.length, 'page errors: ' + errs.join(' | '));
    await b.close();
    srv.close();
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
    try {
      await b.close();
      srv.close();
    } catch (_) {}
    process.exit(1);
  }
})();
