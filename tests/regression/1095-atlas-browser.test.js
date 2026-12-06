// fn2: the project atlas opened as a file:// page in a browser. The graph is drawn (core, blocks, edges), no errors and no network requests; the search finds a function and lights its block;
// a click opens the card and the files of the block; the zone of influence of a draft is counted; the hooks and the draft (TZ) are handed over as files; the tabs are filled; the phone view has no horizontal scroll.
// Pictures: tests/out/e1095-*.png
// @timeout 300
(async () => {
  try {
    const fs = require('fs'), path = require('path');
    const root = path.resolve(__dirname, '..', '..');
    const { chromium } = require('/opt/node-tools/node_modules/playwright');
    const A = require(path.join(root, 'tools', 'atlas.js'));
    const out = path.join(root, 'tests', 'out');
    fs.mkdirSync(out, { recursive: true });
    const file = path.join(root, 'dist', 'atlas.html');
    if (!fs.existsSync(file)) { const html = A.render(A.collect(), new Date().toISOString().slice(0, 10)); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, html); }
    const fails = [];
    const ok = (c, m) => { if (!c) fails.push(m); };
    const browser = await chromium.launch();
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, acceptDownloads: true });
    const page = await ctx.newPage();
    const errors = [], requests = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('request', r => requests.push(r.url()));
    await page.goto('file://' + file);
    await page.waitForSelector('.nd');
    await page.waitForTimeout(400);
    const D = await page.evaluate(() => ({ nodes: document.querySelectorAll('.nd').length, edges: document.querySelectorAll('.edge').length, core: !!document.querySelector('.corehex'), blocks: window.__atlas.D.blocks.length }));
    ok(D.nodes === D.blocks && D.nodes >= 20, 'a node for every block: ' + D.nodes);
    ok(D.edges > 100 && D.core, 'edges and the core are drawn: ' + D.edges);
    await page.screenshot({ path: path.join(out, 'e1095-brain-dark.png') });
    // hover: the edges of the block light, the others dim
    await page.hover('.nd[data-b="electrical"] .hex');
    await page.waitForTimeout(300);
    const hv = await page.evaluate(() => ({ out: document.querySelectorAll('.edge.out').length, inn: document.querySelectorAll('.edge.in').length, dim: document.querySelectorAll('.edge.dim').length }));
    ok(hv.out > 0 && hv.dim > 50, 'hover lights its edges and dims the rest: ' + JSON.stringify(hv));
    await page.screenshot({ path: path.join(out, 'e1095-brain-hover.png') });
    await page.mouse.move(5, 400);
    // search: a function, lights the block, opens the file with the function
    await page.fill('#q', 'hvFollow');
    await page.waitForTimeout(250);
    const sr = await page.evaluate(() => [...document.querySelectorAll('#sres .sr')].map(x => x.textContent));
    ok(sr.some(t => /hvFollow/.test(t)), 'the search finds the function: ' + sr.slice(0, 3));
    await page.keyboard.press('Enter');
    await page.waitForTimeout(1300);
    const s1 = await page.evaluate(() => ({ sel: (document.querySelector('.nd.sel') || {}).dataset && document.querySelector('.nd.sel').dataset.b, files: document.querySelectorAll('.fl').length, hl: !!document.querySelector('#panel tr.sel'), h2: (document.querySelector('#panel h2') || {}).textContent }));
    ok(s1.sel === 'hvac', 'the block of the function is selected: ' + s1.sel);
    ok(s1.files >= 20 && s1.hl && /air-units/.test(s1.h2), 'the files of the block and the function row: ' + JSON.stringify(s1));
    await page.screenshot({ path: path.join(out, 'e1095-brain-expanded.png') });
    await page.click('#hud button:has-text("Показать всё")');
    await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(out, 'e1095-brain-expanded-fit.png') });
    // a click on a block: the card
    await page.evaluate(() => document.querySelector('.nd[data-b="electrical"]').dispatchEvent(new MouseEvent('click', { bubbles: true })));
    await page.waitForTimeout(900);
    const c1 = await page.evaluate(() => ({ h2: document.querySelector('#panel h2').textContent, det: [...document.querySelectorAll('#panel summary')].map(s => s.textContent), files: document.querySelectorAll('.fl').length }));
    ok(c1.h2 === 'Электрика' && c1.det.some(t => /Хуки/.test(t)) && c1.det.some(t => /Зависит от/.test(t)) && c1.det.some(t => /Тесты/.test(t)), 'the card of a block: ' + JSON.stringify(c1.det));
    ok(c1.files >= 25, 'dendrites: files of the block ' + c1.files);
    await page.evaluate(() => { document.querySelector('#panel .pb').scrollTop = 0; });
    await page.screenshot({ path: path.join(out, 'e1095-card.png') });
    // path between blocks
    await page.click('#hud button:has-text("Путь между блоками")');
    await page.evaluate(() => { for (const b of ['shell', 'geometry']) document.querySelector('.nd[data-b="' + b + '"]').dispatchEvent(new MouseEvent('click', { bubbles: true })); });
    await page.waitForTimeout(400);
    const pt = await page.evaluate(() => ({ bar: document.querySelector('#pathbar').textContent, path: document.querySelectorAll('.edge.path').length }));
    ok(/→/.test(pt.bar) && pt.path > 0, 'the path of dependency: ' + pt.bar);
    await page.screenshot({ path: path.join(out, 'e1095-brain-path.png') });
    await page.keyboard.press('Escape');
    // the draft: mark a block, the zone of influence
    await page.click('#hud button:has-text("Черновик изменения")');
    await page.evaluate(() => document.querySelector('.nd[data-b="building"]').dispatchEvent(new MouseEvent('click', { bubbles: true })));
    await page.waitForTimeout(500);
    await page.fill('#panel input[placeholder="Заголовок ТЗ"]', 'Проверка черновика');
    await page.fill('#panel textarea', 'Хочу изменить высоту стен.');
    const z = await page.evaluate(() => { const z = window.__atlas.zone(); return { marked: [...z.marked], d1: (z.byDepth[1] || []).length, own: z.own.length, saved: !!localStorage.getItem('atlas.draft.v1') }; });
    ok(z.marked.includes('building') && z.d1 >= 3 && z.own > 10 && z.saved, 'the zone of influence: ' + JSON.stringify(z));
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(out, 'e1095-draft.png') });
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#panel button:has-text("Выгрузить ТЗ")')]);
    const tz = fs.readFileSync(await dl.path(), 'utf8');
    ok(/^# ТЗ: Проверка черновика/.test(tz) && /высоту стен/.test(tz) && /## Зона влияния/.test(tz) && /building/.test(tz) && /## Тесты/.test(tz), 'the TZ file: ' + tz.slice(0, 80));
    // the hooks: the form, the file
    await page.click('#tabs [data-tab="hooks"]');
    await page.waitForSelector('#v-hooks .hk');
    const nh = await page.evaluate(() => window.__atlas.hooksNow().length);
    await page.screenshot({ path: path.join(out, 'e1095-hooks.png') });
    await page.click('#v-hooks button:has-text("Добавить хук")');
    await page.fill('.modal input >> nth=0', '');
    const inputs = await page.$$('.modal input:not([type=checkbox])');
    await inputs[0].fill('Хук проверки');
    await page.fill('.modal textarea >> nth=0', 'Когда проверяем атлас');
    await page.click('.modal button.pri');
    await page.waitForTimeout(200);
    const [dl2] = await Promise.all([page.waitForEvent('download'), page.click('#v-hooks button:has-text("Сохранить файл")')]);
    const hj = JSON.parse(fs.readFileSync(await dl2.path(), 'utf8'));
    ok(hj.hooks.length === nh + 1 && hj.hooks.some(x => x.title === 'Хук проверки') && hj.version === 1, 'the hooks file: ' + hj.hooks.length + ' / ' + nh);
    // the other tabs
    const tabs = { road: ['.ver', 20], src: ['.tree .tr', 5], deliv: ['table.t tbody tr', 3], kb: ['details', 2], rules: ['table.t tbody tr', 20] };
    for (const t of Object.keys(tabs)) {
      await page.click('#tabs [data-tab="' + t + '"]');
      await page.waitForTimeout(250);
      const n = await page.evaluate(sel => document.querySelectorAll('#v-' + sel[0] + ' ' + sel[1]).length, [t, tabs[t][0]]);
      ok(n >= tabs[t][1], 'tab ' + t + ' is filled: ' + n);
      if (t === 'src') {
        await page.click('#v-src .nm.dir >> nth=0');
        await page.waitForTimeout(150);
        const k = await page.evaluate(() => document.querySelectorAll('#v-src .kids:not([hidden]) .tr').length);
        ok(k >= 3, 'the tree of sources opens: ' + k);
      }
      if (t === 'road' || t === 'src') await page.screenshot({ path: path.join(out, 'e1095-' + t + '.png') });
    }
    // the roadmap filter by block
    await page.click('#tabs [data-tab="road"]');
    const r0 = await page.evaluate(() => document.querySelectorAll('#v-road .ver').length);
    await page.selectOption('#v-road select', 'hvac');
    const r1 = await page.evaluate(() => document.querySelectorAll('#v-road .ver').length);
    ok(r1 > 0 && r1 <= r0, 'the roadmap filter by block: ' + r0 + ' → ' + r1);
    // the light theme
    await page.click('#tabs [data-tab="brain"]');
    await page.click('#theme');
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(out, 'e1095-brain-light.png') });
    // the phone
    const ph = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const pp = await ph.newPage();
    pp.on('pageerror', e => errors.push('phone: ' + e));
    pp.on('request', r => requests.push(r.url()));
    await pp.goto('file://' + file);
    await pp.waitForSelector('.nd');
    await pp.waitForTimeout(500);
    await pp.screenshot({ path: path.join(out, 'e1095-phone.png') });
    await pp.evaluate(() => window.__atlas.selectBlock('hvac'));
    await pp.waitForTimeout(700);
    const sw = await pp.evaluate(() => ({ w: document.documentElement.scrollWidth, panel: document.querySelector('#panel').classList.contains('open') }));
    ok(sw.w <= 390 && sw.panel, 'phone: no horizontal scroll and the card sheet opens: ' + JSON.stringify(sw));
    await pp.screenshot({ path: path.join(out, 'e1095-phone-card.png') });
    await browser.close();
    ok(!errors.length, 'no errors: ' + errors.slice(0, 3).join(' | '));
    ok(requests.every(u => u.startsWith('file:') || u.startsWith('data:') || u.startsWith('blob:')), 'no network requests: ' + requests.filter(u => !/^(file|data|blob):/.test(u)).slice(0, 3).join(' '));
    if (fails.length) { console.log('FAIL ' + fails.join('\n')); process.exit(1); }
    console.log('ALL OK');
  } catch (e) { console.log('FAIL ' + (e.stack || e)); process.exit(1); }
})();
