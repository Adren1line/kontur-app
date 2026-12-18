// @timeout 300
// Стены как в Revit (ws1), браузер: панель команды СТЕНА (три кнопки, привязка из шести, ⇄, цепочка, смещение,
// высота, прямая / дуга), подсказка не обрезана, призрак со слоями и меткой «наружу», коробка по часовой —
// утеплитель снаружи, пробел — переворот следующего сегмента, первый Esc — конец цепочки, второй — выход, Enter —
// повтор, ПКМ «Повторить: стена (…)», стрелки переворота у выделенной стены (щелчок), пробел при выделенной стене.
// Снимки: tests/out/ws1-*.png, кадры процесса: tests/out/ws1-frames/*.jpg.
const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
const fs = require('fs'), path = require('path'), http = require('http');
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const DIST = path.join(__dirname, '..', '..', 'dist');
const OUT = path.join(__dirname, '..', '..', 'tests', 'out');
const FR = path.join(OUT, 'ws1-frames');
fs.mkdirSync(FR, { recursive: true });
for (const f of fs.readdirSync(FR)) fs.unlinkSync(path.join(FR, f));
(async () => {
  const srv = http.createServer((q, r) => {
    const f = path.join(DIST, decodeURIComponent(q.url.split('?')[0]));
    if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); }
    r.setHeader('content-type', f.endsWith('.html') ? 'text/html' : 'application/octet-stream');
    r.end(fs.readFileSync(f));
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  let bad = null;
  const ok = (c, m) => { if (!c && !bad) bad = m; };
  try {
    const pg = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
    const errs = [];
    pg.on('pageerror', e => errs.push(e.message));
    await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
      const m = r.request().url().match(/three@0\.128\.0\/(.*)$/);
      if (m && fs.existsSync(THREE_DIR + '/' + m[1])) return r.fulfill({ body: fs.readFileSync(THREE_DIR + '/' + m[1]), contentType: 'application/javascript' });
      return r.abort();
    });
    await pg.goto(`http://127.0.0.1:${srv.address().port}/kontur.html`);
    await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
    await pg.waitForTimeout(900);
    let fn = 0;
    const frame = async (n = 1) => { for (let i = 0; i < n; i++) await pg.screenshot({ path: path.join(FR, String(fn++).padStart(3, '0') + '.jpg'), type: 'jpeg', quality: 80 }); };
    // an empty plan, 1 px = 10 mm round the box
    await pg.evaluate(() => {
      const K = window.__kontur;
      K.S.ents.length = 0; K.S.sel.clear(); K.setView('plan'); K.changed();
      K.view.x = 2500; K.view.y = 2500; K.view.k = 0.1; K.dirty();
    });
    await pg.waitForTimeout(300);
    const scr = p => pg.evaluate(p => { const K = window.__kontur; const s = K.w2s(K.P(p[0], p[1])); const r = document.getElementById('cv').getBoundingClientRect(); return [r.left + s.x, r.top + s.y]; }, p);
    const typ = async s => { await pg.click('#cin'); await pg.keyboard.type(s); await pg.keyboard.press('Enter'); await pg.waitForTimeout(150); };
    await pg.evaluate(() => window.__kontur.startCmd('wall'));
    await pg.waitForTimeout(400);
    // 1. the bar
    const bar = await pg.evaluate(() => {
      const b = document.getElementById('cmdBar');
      if (!b || b.hidden) return null;
      return { btn: [...b.querySelectorAll('button')].map(x => x.textContent), sel: b.querySelectorAll('select option').length, chk: b.querySelectorAll('input[type=checkbox]').length, num: b.querySelectorAll('input[type=text]').length, w: b.getBoundingClientRect().width };
    });
    console.log('bar', JSON.stringify(bar));
    ok(bar && bar.btn[0] === 'Наружная 400' && bar.btn[1] === 'Внутренняя 200' && bar.btn[2] === 'Перегородка 100', 'three buttons ' + JSON.stringify(bar));
    ok(bar && bar.sel === 6 && bar.chk === 1 && bar.num === 2 && bar.btn.includes('⇄') && bar.btn.includes('Прямая') && bar.btn.includes('Дуга'), 'bar fields ' + JSON.stringify(bar));
    await pg.click('#cmdBar button:has-text("Наружная 400")');
    await pg.waitForTimeout(200);
    ok(await pg.evaluate(() => window.__kontur.S.curWt === 'wt_gb300o'), 'the button chose the outer type');
    // the location list sets the location line
    await pg.selectOption('#cmdBar select', 'fa');
    ok(await pg.evaluate(() => window.__kontur.commandsState.cmd.locNow() === 'fa'), 'location from the bar');
    const prm = await pg.evaluate(() => { const p = document.getElementById('prompt'); return { t: p.textContent, sw: p.scrollWidth, cw: p.clientWidth }; });
    console.log('prompt', JSON.stringify(prm));
    ok(prm.sw <= prm.cw + 1, 'the prompt is cut ' + JSON.stringify(prm));
    await frame(3);
    // 2. clockwise box, the ghost with the layers
    await typ('0,0');
    for (const [x, y] of [[0, 1500], [0, 3000], [0, 4200]]) { const s = await scr([x, y]); await pg.mouse.move(s[0], s[1]); await pg.waitForTimeout(120); await frame(2); }
    await pg.evaluate(() => { const K = window.__kontur; K.view.x = 0; K.view.y = 2300; K.view.k = 0.45; K.dirty(); });
    { const s = await scr([0, 2700]); await pg.mouse.move(s[0] + 3, s[1]); await pg.mouse.move(s[0], s[1]); await pg.waitForTimeout(250); }
    await pg.screenshot({ path: `${OUT}/ws1-ghost-layers.png` });
    await frame(4);
    await pg.evaluate(() => { const K = window.__kontur; K.view.x = 2500; K.view.y = 2500; K.view.k = 0.1; K.dirty(); });
    await typ('0,5000');
    for (const [x, y] of [[2500, 5000], [5000, 5000]]) { const s = await scr([x, y]); await pg.mouse.move(s[0], s[1]); await pg.waitForTimeout(120); await frame(2); }
    await typ('5000,5000');
    { const s = await scr([5000, 2000]); await pg.mouse.move(s[0], s[1]); await pg.waitForTimeout(120); await frame(3); }
    await typ('5000,0');
    const prm3 = await pg.evaluate(() => { const p = document.getElementById('prompt'); return { t: p.textContent, sw: p.scrollWidth, cw: p.clientWidth }; });
    console.log('prompt3', JSON.stringify(prm3));
    ok(prm3.sw <= prm3.cw + 1, 'the longest prompt is cut ' + JSON.stringify(prm3));
    await typ('з');
    await pg.waitForTimeout(300);
    await frame(4);
    const box = await pg.evaluate(() => {
      const K = window.__kontur;
      return K.S.ents.filter(e => e.type === 'wall').map(w => { const m = { x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 }; const d = { x: w.b.x - w.a.x, y: w.b.y - w.a.y }; const L = Math.hypot(d.x, d.y); const n = { x: -d.y / L, y: d.x / L }; return { out: n.x * (m.x - 2500) + n.y * (m.y - 2500) > 0, wt: w.wt, loc: w.loc }; });
    });
    console.log('box', JSON.stringify(box));
    ok(box.length === 4 && box.every(w => w.out && w.wt === 'wt_gb300o' && w.loc === 'fa'), 'clockwise box: insulation outside ' + JSON.stringify(box));
    await pg.mouse.move(20, 300);
    await pg.screenshot({ path: `${OUT}/ws1-box-clockwise.png` });
    // 3. Enter — repeat (the same type, location); space flips the next segment; Esc — end of chain, Esc — out
    await pg.click('#cin'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(250);
    ok(await pg.evaluate(() => { const c = window.__kontur.commandsState.cmd; return c && c.name === 'wall' && c.locNow() === 'fa'; }), 'Enter repeats the wall');
    await typ('7000,0');
    await pg.keyboard.press('Space'); await pg.waitForTimeout(150);
    ok(await pg.evaluate(() => window.__kontur.commandsState.cmd.flipNow() === true), 'space flips');
    { const s = await scr([7000, 3000]); await pg.mouse.move(s[0], s[1]); await pg.waitForTimeout(150); }
    await pg.screenshot({ path: `${OUT}/ws1-ghost-flipped.png` });
    await frame(3);
    await typ('7000,3000');
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(150);
    ok(await pg.evaluate(() => !!window.__kontur.commandsState.cmd), 'first Esc keeps the command');
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(150);
    ok(await pg.evaluate(() => !window.__kontur.commandsState.cmd), 'second Esc leaves');
    // back to the normal side for the next tests
    await pg.evaluate(() => { const K = window.__kontur; K.startCmd('wall'); K.commandsState.cmd.flip(); K.commandsState.cmd.onEsc(); });
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(150);
    // 4. the right button with no command: «Повторить: стена (…)»
    { const s = await scr([9000, 6000]); await pg.mouse.click(s[0], s[1], { button: 'right' }); await pg.waitForTimeout(250); }
    const rep = await pg.evaluate(() => [...document.querySelectorAll('#ctxmenu button')].map(b => b.textContent).find(t => /Повторить/.test(t)) || '');
    console.log('repeat', rep);
    ok(/Повторить: стена \(Наружная 400, Чистовая: наружная/.test(rep), 'repeat item ' + rep);
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(150);
    // 5. the arrows of a selected wall: a click flips it
    await pg.evaluate(() => { const K = window.__kontur; const w = K.S.ents.filter(e => e.type === 'wall')[0]; K.S.sel.clear(); K.S.sel.add(w.id); K.view.x = 0; K.view.y = 2500; K.view.k = 0.12; K.dirty(); });
    await pg.waitForTimeout(300);
    await pg.screenshot({ path: `${OUT}/ws1-flip-arrows.png` });
    await frame(3);
    const st0 = await pg.evaluate(() => { const w = window.__kontur.S.ents.filter(e => e.type === 'wall')[0]; return JSON.stringify([w.a, w.b]); });
    const ar = await pg.evaluate(() => { const K = window.__kontur; const w = K.S.ents.filter(e => e.type === 'wall')[0]; const d = { x: w.b.x - w.a.x, y: w.b.y - w.a.y }; const L = Math.hypot(d.x, d.y); const n = { x: -d.y / L, y: d.x / L }; const off = w.th / 2 + 22 / K.view.k; const s = K.w2s(K.P((w.a.x + w.b.x) / 2 + n.x * off, (w.a.y + w.b.y) / 2 + n.y * off)); const r = document.getElementById('cv').getBoundingClientRect(); return [r.left + s.x, r.top + s.y]; });
    await pg.mouse.click(ar[0], ar[1]);
    await pg.waitForTimeout(300);
    const fl = await pg.evaluate(() => { const K = window.__kontur; const w = K.S.ents.filter(e => e.type === 'wall')[0]; return { ab: JSON.stringify([w.a, w.b]), sel: K.S.sel.has(w.id) }; });
    ok(fl.ab !== st0, 'a click on the arrows flips the wall');
    await pg.screenshot({ path: `${OUT}/ws1-flip-after.png` });
    await frame(3);
    // 6. space with the wall selected flips it back
    await pg.click('#cin'); await pg.keyboard.press('Space'); await pg.waitForTimeout(250);
    const back = await pg.evaluate(() => { const w = window.__kontur.S.ents.filter(e => e.type === 'wall')[0]; return JSON.stringify([w.a, w.b]); });
    ok(back === st0, 'space with a selected wall flips it ' + back + ' / ' + st0);
    await frame(2);
    // 7. the bar close up
    await pg.evaluate(() => { const K = window.__kontur; K.S.sel.clear(); K.view.x = 2500; K.view.y = 2500; K.view.k = 0.1; K.dirty(); K.startCmd('wall'); });
    await pg.waitForTimeout(300);
    const bb = await pg.evaluate(() => { const r = document.getElementById('cmdBar').getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; });
    await pg.screenshot({ path: `${OUT}/ws1-panel.png`, clip: { x: Math.max(0, bb.x - 20), y: Math.max(0, bb.y - 10), width: Math.min(1440, bb.width + 40), height: bb.height + 20 } });
    await pg.screenshot({ path: `${OUT}/ws1-panel-full.png` });
    ok(errs.length === 0, 'page errors ' + errs.slice(0, 2).join(' | '));
  } finally {
    await b.close();
    srv.close();
  }
  console.log(bad ? 'FAIL ' + bad : 'ALL OK');
})().catch(e => console.log('FAIL', String(e.stack).split('\n').slice(0, 3).join(' | ')));
