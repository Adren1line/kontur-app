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
    // a still frame (dust and glows, no motion) for the pictures and the layout checks
    const sp = await ctx.newPage();
    sp.on('pageerror', e => errors.push('still: ' + e));
    await sp.goto('file://' + file + '?fx=still');
    await sp.waitForSelector('.nd');
    await sp.waitForTimeout(600);
    await sp.screenshot({ path: path.join(out, 'e1095-brain-dark.png') });
    const lay = await sp.evaluate(() => {
      const A = window.__atlas, rects = [...document.querySelectorAll('#labels .lb')].filter(g => g.style.display !== 'none').map(g => ({ n: g.textContent, r: g.getBoundingClientRect() }));
      const hexes = [...document.querySelectorAll('.nd .hex')].map(x => x.getBoundingClientRect());
      const ix = (a, b, m) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > m && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > m;
      const bad = [];
      for (let i = 0; i < rects.length; i++) {
        for (let j = i + 1; j < rects.length; j++) if (ix(rects[i].r, rects[j].r, 1)) bad.push(rects[i].n + ' × ' + rects[j].n);
        hexes.forEach(h => { if (ix(rects[i].r, h, 3)) bad.push(rects[i].n + ' × узел'); });
      }
      const ring = []; A.nodes.forEach((n, name) => { if (Math.abs(Math.hypot(n.x, n.y) - A.RAD[n.b.layer]) > 0.6) ring.push(name); });
      return { n: rects.length, bad, ring, canv: document.querySelectorAll('canvas.fxc').length };
    });
    ok(lay.n === 25 && lay.bad.length === 0, 'the labels of the blocks do not overlap each other and the nodes: ' + lay.n + ' ' + lay.bad.slice(0, 4).join('; '));
    ok(lay.ring.length === 0, 'every block stands on the circle of its layer: ' + lay.ring.join(','));
    const op = await sp.evaluate(() => { const a = document.querySelector('.edge.bad:not(.core)'), b = document.querySelector('.edge:not(.bad):not(.core)'); return [getComputedStyle(a).opacity, getComputedStyle(b).opacity]; });
    ok(op[0] === op[1], 'violations are as dim as the other edges at rest: ' + op);
    await sp.click('#hud input[type=checkbox] >> nth=1');
    await sp.waitForTimeout(500);
    const op2 = await sp.evaluate(() => getComputedStyle(document.querySelector('.edge.bad:not(.core)')).opacity);
    ok(+op2 > 0.4, 'the flag «показать нарушения» brightens them: ' + op2);
    // star and gas planets: drawn by code on a canvas above the graph (pixels are read back)
    const BODY = () => {
      const A = window.__atlas, I = A.bodyInfo(), c = document.getElementById('fxp'), g = c.getContext('2d'), dpr = I.dpr;
      const px = (x, y) => { const d = g.getImageData(Math.round(x * dpr) - 1, Math.round(y * dpr) - 1, 3, 3).data; let r = 0, gg = 0, b = 0, al = 0; for (let i = 0; i < 36; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; al += d[i + 3]; } return [r / 9, gg / 9, b / 9, al / 9]; };
      const lum = p => 0.3 * p[0] + 0.59 * p[1] + 0.11 * p[2];
      const dirs = new Set(), res = [];
      I.planets.filter(q => q.r >= 9 && !q.ring).forEach(q => {
        const l = Math.hypot(q.lx, q.ly), ux = q.lx / l, uy = q.ly / l, quad = (ux > 0 ? 1 : 0) + (uy > 0 ? 2 : 0);
        if (dirs.has(quad)) return; dirs.add(quad);
        res.push({ name: q.name, lit: lum(px(q.x + ux * q.r * 0.6, q.y + uy * q.r * 0.6)), dark: lum(px(q.x - ux * q.r * 0.6, q.y - uy * q.r * 0.6)), a: px(q.x, q.y)[3] });
      });
      const small = document.createElement('canvas'); small.width = 96; small.height = 54; const sx = small.getContext('2d'); sx.drawImage(c, 0, 0, 96, 54);
      const dd = sx.getImageData(0, 0, 96, 54).data; let hs = 2166136261, nz = 0; for (let i = 0; i < dd.length; i++) { hs = Math.imul(hs ^ dd[i], 16777619) >>> 0; if (dd[i + 3] && i % 4 === 0) nz++; }
      return { star: px(I.star.x, I.star.y), res, hash: hs, nz, ms: I.ms, rings: I.planets.filter(q => q.ring).length, spots: I.planets.filter(q => q.spot).length, polys: document.querySelectorAll('.nd polygon, .corehex polygon').length };
    };
    const bd = await sp.evaluate(BODY);
    ok(bd.star[0] > 200 && bd.star[1] > 110 && bd.star[2] < bd.star[0] * 0.8 && bd.star[3] > 250, 'the star in the centre is warm and bright: ' + bd.star.map(Math.round));
    ok(bd.res.length >= 3 && bd.res.every(q => q.a > 250 && q.lit > q.dark * 1.3), 'the side of a planet towards the star is brighter than the opposite: ' + JSON.stringify(bd.res.map(q => [q.name, Math.round(q.lit), Math.round(q.dark)])));
    ok(bd.rings === 3 && bd.spots >= 5 && bd.polys === 0, 'rings on three, a vortex on several, no old hexagons: ' + JSON.stringify([bd.rings, bd.spots, bd.polys]));
    ok(bd.nz > 100, 'the bodies canvas is not empty: ' + bd.nz);
    const sp2 = await ctx.newPage();
    await sp2.goto('file://' + file + '?fx=still'); await sp2.waitForSelector('.nd'); await sp2.waitForTimeout(600);
    const bd2 = await sp2.evaluate(BODY);
    ok(bd2.hash === bd.hash, 'the look of the planets and the star is the same between loads: ' + bd.hash + ' ' + bd2.hash);
    // a click on a planet opens its card (the canvas does not catch the pointer)
    const pc = await sp2.evaluate(() => { const I = window.__atlas.bodyInfo(), q = I.planets.find(p => p.name === 'electrical'), r = document.getElementById('stage').getBoundingClientRect(); return { x: r.left + q.x, y: r.top + q.y }; });
    await sp2.mouse.click(pc.x, pc.y); await sp2.waitForTimeout(500);
    const pcl = await sp2.evaluate(() => ({ sel: (document.querySelector('.nd.sel') || {}).dataset && document.querySelector('.nd.sel').dataset.b, h2: (document.querySelector('#panel h2') || {}).textContent }));
    ok(pcl.sel === 'electrical' && /Электрика/.test(pcl.h2), 'a click on the planet opens the card: ' + JSON.stringify(pcl));
    await sp2.screenshot({ path: path.join(out, 'e1095-planet-click.png') });
    await sp2.evaluate(() => window.__atlas.look(null, 3.6)); await sp2.waitForTimeout(500);
    await sp2.screenshot({ path: path.join(out, 'e1095-star.png') });
    await sp2.evaluate(() => window.__atlas.look('catalog', 3.2)); await sp2.waitForTimeout(500);
    await sp2.screenshot({ path: path.join(out, 'e1095-planet-ring.png') });
    await sp2.evaluate(() => window.__atlas.look('electrical', 4)); await sp2.waitForTimeout(500);
    await sp2.screenshot({ path: path.join(out, 'e1095-planet-spot.png') });
    await sp2.evaluate(() => { window.__atlas.fit(false); window.__atlas.selectBlock('hvac'); }); await sp2.waitForTimeout(800);
    await sp2.evaluate(() => window.__atlas.look('hvac', 2.4)); await sp2.waitForTimeout(600);
    const moons = await sp2.evaluate(() => ({ fl: document.querySelectorAll('.fl').length, grad: document.querySelectorAll('.fl circle[fill^="url(#mg"]').length, orb: document.querySelectorAll('.orb').length }));
    ok(moons.fl > 5 && moons.grad === moons.fl && moons.orb >= 1, 'files of the block are moons on orbits: ' + JSON.stringify(moons));
    await sp2.screenshot({ path: path.join(out, 'e1095-moons.png') });
    await sp2.close();
    await sp.close();
    await page.goto('file://' + file + '?fx=on');
    await page.waitForSelector('.nd');
    await page.waitForTimeout(1800);
    const fxi = await page.evaluate(() => window.__atlas.fxInfo());
    ok(fxi.running && fxi.particles > 100 && fxi.particles <= 1500, 'particles run: ' + JSON.stringify(fxi));
    ok(fxi.ms < 8, 'the frame of the effects is under 8 ms: ' + fxi.ms.toFixed(2));
    await page.screenshot({ path: path.join(out, 'e1095-brain-fx-on.png') });
    const D = await page.evaluate(() => ({ nodes: document.querySelectorAll('.nd').length, edges: document.querySelectorAll('.edge').length, core: !!document.querySelector('.corehex'), blocks: window.__atlas.D.blocks.length }));
    ok(D.nodes === D.blocks && D.nodes >= 20, 'a node for every block: ' + D.nodes);
    ok(D.edges > 100 && D.core, 'edges and the core are drawn: ' + D.edges);
    // hover: the edges of the block light, the others dim
    await page.hover('.nd[data-b="electrical"] .hex');
    await page.waitForTimeout(300);
    const hv = await page.evaluate(() => ({ out: document.querySelectorAll('.edge.out').length, inn: document.querySelectorAll('.edge.in').length, dim: document.querySelectorAll('.edge.dim').length }));
    ok(hv.out > 0 && hv.dim > 50, 'hover lights its edges and dims the rest: ' + JSON.stringify(hv));
    await page.screenshot({ path: path.join(out, 'e1095-brain-hover.png') });
    await page.mouse.move(5, 400);
    // the switch of the effects: off hides the canvases and is remembered; a hidden tab / another section pauses the loop
    await page.click('#stage button[data-fx="off"]');
    const off = await page.evaluate(() => ({ d: [...document.querySelectorAll('canvas.fxc')].map(c => getComputedStyle(c).display), ls: localStorage.getItem('atlas.fx'), run: window.__atlas.fxInfo().running }));
    ok(off.d.every(x => x === 'none') && off.ls === 'off' && !off.run, 'effects off: ' + JSON.stringify(off));
    await page.waitForTimeout(300);
    const offB = await page.evaluate(BODY);
    ok(offB.star[3] > 250 && offB.res.length >= 3 && offB.res.every(q => q.a > 250 && q.lit > q.dark * 1.3), 'with the effects off the star and planets stay (static): ' + JSON.stringify(offB.star));
    await page.click('#stage button[data-fx="few"]');
    await page.waitForTimeout(600);
    const few = await page.evaluate(() => window.__atlas.fxInfo());
    ok(few.running && few.particles > 0 && few.particles < fxi.particles, 'few effects: ' + JSON.stringify(few));
    await page.click('#stage button[data-fx="on"]');
    await page.click('#tabs [data-tab="hooks"]');
    await page.waitForTimeout(300);
    ok(!(await page.evaluate(() => window.__atlas.fxInfo().running)), 'the loop is paused outside the brain');
    await page.click('#tabs [data-tab="brain"]');
    await page.waitForTimeout(400);
    ok(await page.evaluate(() => window.__atlas.fxInfo().running), 'the loop resumes');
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
    await pp.goto('file://' + file + '?fx=still');
    await pp.waitForSelector('.nd');
    await pp.waitForTimeout(500);
    const vis0 = await pp.evaluate(() => [...document.querySelectorAll('#labels .lb')].filter(g => g.style.display !== 'none').length);
    ok(vis0 === 0, 'phone: no labels at the overview, only for the chosen block and its neighbours: ' + vis0);
    await pp.screenshot({ path: path.join(out, 'e1095-phone.png') });
    await pp.evaluate(() => window.__atlas.selectBlock('hvac'));
    await pp.waitForTimeout(700);
    const sw = await pp.evaluate(() => ({ w: document.documentElement.scrollWidth, panel: document.querySelector('#panel').classList.contains('open') }));
    const vis1 = await pp.evaluate(() => [...document.querySelectorAll('#labels .lb')].filter(g => g.style.display !== 'none').length);
    ok(vis1 > 2 && vis1 < 25, 'phone: the labels of the neighbours of the chosen block: ' + vis1);
    ok(sw.w <= 390 && sw.panel, 'phone: no horizontal scroll and the card sheet opens: ' + JSON.stringify(sw));
    await pp.screenshot({ path: path.join(out, 'e1095-phone-card.png') });
    const rm = await browser.newContext({ viewport: { width: 1000, height: 700 }, reducedMotion: 'reduce' });
    const rp = await rm.newPage();
    await rp.goto('file://' + file);
    await rp.waitForSelector('.nd');
    const rmode = await rp.evaluate(() => window.__atlas.fxInfo().mode);
    ok(rmode === 'off', 'reduced motion: effects off by default: ' + rmode);
    await browser.close();
    ok(!errors.length, 'no errors: ' + errors.slice(0, 3).join(' | '));
    ok(requests.every(u => u.startsWith('file:') || u.startsWith('data:') || u.startsWith('blob:')), 'no network requests: ' + requests.filter(u => !/^(file|data|blob):/.test(u)).slice(0, 3).join(' '));
    if (fails.length) { console.log('FAIL ' + fails.join('\n')); process.exit(1); }
    console.log('ALL OK');
  } catch (e) { console.log('FAIL ' + (e.stack || e)); process.exit(1); }
})();
