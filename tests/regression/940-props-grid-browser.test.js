// (the collector section «Прибор» is checked on its own: three buttons — one full row and a row of two equal columns, the same edges, height and 8 px gaps)
// The grid of the properties panel (docs/UI-LAYOUT.md, «Сетка панели свойств») in a real browser: for a set of objects (collector of both kinds, wall, door,
// window, room, radiator, air conditioner, socket, panel, light, pipe, toilet, drain, casework, kitchen, text, dimension, sheet, nothing selected) at 1440,
// 1024 (right panel open) and 400 (bottom sheet) in #props: the left edges of all the labels, groups and button rows are the same (1 px), the right edges of the
// fields and the rows of buttons are the same, nothing leaves the panel, the fields are of one height, the buttons of one row are of one height, the labels
// take at most three lines, the panel has no horizontal scroll, no inline margins and widths are left in the rows. Pictures: tests/out/ud1-after-*.png (an object
// per width and the sheets «ud1-after-lists-<width>-<n>.png»).
// @timeout 300
(async () => {
  try {
    const fs = require('fs'), path = require('path'), http = require('http');
    const { chromium } = require('/opt/node-tools/node_modules/playwright');
    const ok = (c, m) => { if (!c) throw new Error(m); };
    const ROOT = path.join(__dirname, '..', '..'), DIST = path.join(ROOT, 'dist'), OUT = path.join(ROOT, 'tests', 'out');
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    const srv = http.createServer((q, r) => {
      const f = path.join(DIST, decodeURIComponent(q.url.split('?')[0]));
      if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); }
      r.setHeader('content-type', f.endsWith('.html') ? 'text/html' : 'application/octet-stream');
      r.end(fs.readFileSync(f));
    });
    await new Promise(r => srv.listen(0, '127.0.0.1', r));
    const OBJ = [['collector', 'coll'], ['collector-v1', 'coll1'], ['wall', 'wall'], ['door', 'door'], ['window', 'window'], ['room', 'floorz'], ['radiator', 'rad'], ['ac', 'ac'], ['socket', 'sock1'], ['panel', 'panel'], ['light', 'lspot'], ['pipe', 'pipe'], ['toilet', 'wcinst'], ['drain', 'fdrain'], ['casework', 'casework'], ['kitchen', 'kitchen'], ['text', 'text'], ['dim', 'dim'], ['sheet', 'sheet'], ['none', 'none']];
    const WID = [[1440, 900], [1024, 768], [400, 800]];
    const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
    const shots = {};
    const bad = [];
    try {
      for (const [W, H] of WID) {
        const pg = await (await b.newContext({ viewport: { width: W, height: H } })).newPage();
        const errs = [];
        pg.on('pageerror', e => errs.push(e.message));
        await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
          const m = r.request().url().match(/three@0\.128\.0\/(.*)$/);
          if (m && fs.existsSync(path.join(THREE_DIR, m[1]))) return r.fulfill({ body: fs.readFileSync(path.join(THREE_DIR, m[1])), contentType: 'application/javascript' });
          return r.abort();
        });
        await pg.goto(`http://127.0.0.1:${srv.address().port}/kontur.html`);
        await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
        await pg.evaluate(() => { const K = window.__kontur; K.sample('villa'); K.changed(); });
        await pg.waitForTimeout(500);
        for (const [name, w] of OBJ) {
          await pg.evaluate(`(() => {
            const K = window.__kontur, S = K.S, f = p => S.ents.find(p);
            const pick = {
              coll: () => f(e => e.type === 'fix' && e.kind === 'manifold').id,
              coll1: () => { const e0 = f(e => e.type === 'fix' && e.kind === 'manifold'); return K.addEnt({ type: 'fix', kind: 'manifold', p: K.P(e0.p.x + 900, e0.p.y), rot: 0, z: 0, cfg: K.mfDefault('ufh', 'plumber'), layer: 'Сантехника' }).id; },
              wall: () => f(e => e.type === 'wall').id, door: () => f(e => e.type === 'door').id, window: () => f(e => e.type === 'window').id,
              floorz: () => f(e => e.type === 'floorz').id, rad: () => f(e => e.type === 'rad').id, ac: () => f(e => e.type === 'ac').id,
              sock1: () => f(e => e.type === 'dev' && e.kind === 'sock1').id, panel: () => f(e => e.type === 'dev' && e.kind === 'panel').id,
              lspot: () => f(e => e.type === 'dev' && e.kind === 'lspot').id, pipe: () => f(e => e.type === 'pipe').id,
              wcinst: () => f(e => e.type === 'fix' && e.kind === 'wcinst').id,
              fdrain: () => { const w0 = f(e => e.type === 'wall'); return K.addEnt({ type: 'fix', kind: 'fdrain', p: K.P(w0.a.x + 700, w0.a.y + 700), rot: 0, z: 0, cfg: K.FIXK.fdrain.cfg ? K.FIXK.fdrain.cfg() : undefined, layer: 'Сантехника' }).id; },
              casework: () => f(e => e.type === 'casework').id, kitchen: () => f(e => e.type === 'kitchen').id,
              text: () => f(e => e.type === 'text').id, dim: () => f(e => e.type === 'dim').id
            };
            if (${JSON.stringify(w)} === 'sheet') { S.sel.clear(); K.addStarterSet(); K.setWS('proj'); }
            else if (${JSON.stringify(w)} === 'none') { K.setWS('arch'); S.sel.clear(); K.updateProps(); }
            else { K.setWS('arch'); K.selectAndShow(pick[${JSON.stringify(w)}]()); K.updateProps(); }
            if (!document.getElementById('side').classList.contains('open')) document.getElementById('sideTog').click();
          })()`);
          await pg.waitForTimeout(300);
          const m = await pg.evaluate(() => {
            const side = document.getElementById('side'), props = document.getElementById('props');
            const P = side.getBoundingClientRect();
            const vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
            const q = s => [...props.querySelectorAll(s)].filter(vis);
            const nm = e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.className && typeof e.className === 'string' ? '.' + e.className.split(' ')[0] : '') + ':' + (e.textContent || e.value || '').trim().slice(0, 16);
            const L = e => Math.round(e.getBoundingClientRect().left * 10) / 10, R = e => Math.round(e.getBoundingClientRect().right * 10) / 10, Hh = e => Math.round(e.getBoundingClientRect().height * 10) / 10;
            const out = { problems: [] };
            const add = s => out.problems.push(s);
            // 1. nothing leaves the panel, no horizontal scroll
            const pr = props.getBoundingClientRect();
            for (const e of q('button, select, input, dt, dd, summary, .hd, .btnrow, .props, .hint, .zone, .fin, .colrow, details, label')) {
              if (e.closest('.mlgal, .wtside svg')) continue;
              const r = e.getBoundingClientRect();
              if (r.left < P.left - 0.5 || r.right > P.right + 0.5) add('outside the panel: ' + nm(e) + ' ' + Math.round(r.left) + '..' + Math.round(r.right) + ' of ' + Math.round(P.left) + '..' + Math.round(P.right));
            }
            if (side.scrollWidth > side.clientWidth + 1) add('the panel scrolls sideways ' + side.scrollWidth + '/' + side.clientWidth);
            if (props.scrollWidth > props.clientWidth + 1) add('#props scrolls sideways ' + props.scrollWidth + '/' + props.clientWidth);
            // 2. the left edges: labels, headings, groups, rows of buttons
            const lefts = q('.props > dt, .props > .hd, #props > .hd, #props > details.cfg, .props > details.cfg, #props > .btnrow, .props > .btnrow, #props > .sech, #props > .pgrp, #props > .hint, #props > .zone, .props > .zone, .props > .fin, #props > .fin')
              .filter(e => !e.closest('details.ps') && !e.closest('.wtside'));
            if (lefts.length) {
              const ref = Math.min(...lefts.map(L));
              for (const e of lefts) if (Math.abs(L(e) - ref) > 1) add('left edge ' + L(e) + ' != ' + ref + ': ' + nm(e));
            }
            // 3. the right edges: the fields of rows and the rows of buttons
            const rights = q('.props > dd > select, .props > dd > input:not([type=checkbox]):not([type=radio]), #props > .btnrow, .props > .btnrow, .props > dt:empty + dd > .btnrow, #props > .pgrp > .fl > select, #props > .pgrp > .fl > input:not([type=checkbox])')
              .filter(e => !e.closest('details.ps') && !e.closest('.wtside'));
            if (rights.length) {
              const ref = Math.max(...rights.map(R));
              for (const e of rights) if (Math.abs(R(e) - ref) > 1) add('right edge ' + R(e) + ' != ' + ref + ': ' + nm(e));
            }
            // 4. the heights: fields of one kind, the buttons of one row
            const fields = q('.props > dd > select, .props > dd > input:not([type=checkbox]):not([type=radio]):not([type=color]), #props > .pgrp > .fl > select').filter(e => !e.closest('details.ps'));
            if (fields.length) {
              const ref = Hh(fields[0]);
              for (const e of fields) if (Math.abs(Hh(e) - ref) > 1) add('field height ' + Hh(e) + ' != ' + ref + ': ' + nm(e));
            }
            for (const row of q('.btnrow')) {
              const bs = [...row.children].filter(c => vis(c) && c.matches('.btn'));
              const tops = {};
              for (const x of bs) (tops[Math.round(x.getBoundingClientRect().top)] = tops[Math.round(x.getBoundingClientRect().top)] || []).push(x);
              for (const t of Object.values(tops)) if (Math.max(...t.map(Hh)) - Math.min(...t.map(Hh)) > 1) add('buttons of a row differ: ' + t.map(nm).join(' | '));
              for (const x of bs) if (Hh(x) < 27) add('button lower than a control: ' + nm(x) + ' ' + Hh(x));
            }
            // 5. the labels: at most three lines (a stacked «long» one at most five), none is cut
            for (const e of q('.props > dt')) {
              const lh = parseFloat(getComputedStyle(e).lineHeight) || 16;
              if (Hh(e) > lh * (e.classList.contains('long') ? 5 : 3) + 2) add('label of more than 3 lines: ' + nm(e) + ' ' + Hh(e));
              if (e.scrollWidth > e.clientWidth + 1) add('label is cut: ' + nm(e));
            }
            // 6. no inline margins, paddings and widths in the rows
            for (const e of props.querySelectorAll('[style]')) {
              if (/(^|;)\s*(margin|padding|width|float|display|grid-column|grid-template)/.test(e.getAttribute('style')) && !e.closest('svg, .wtside, .wtviz, canvas, .mlgal') && e.tagName !== 'svg') add('inline style: ' + nm(e) + ' ' + e.getAttribute('style').slice(0, 60));
            }
            // 7. the section «Прибор» of a collector (the main example of the task): its buttons stand on the grid
            const sec = [...props.querySelectorAll('details.cfg')].find(x => x.dataset.g === 'Прибор');
            const isColl = /Коллекторный узел/.test(sec ? sec.textContent : '');
            if (isColl) {
              const bt = [...sec.querySelectorAll('.btn')].filter(vis);
              if (bt.length < 3) add('collector, «Прибор»: expected 3 buttons, found ' + bt.length);
              const dtL = Math.min(...[...sec.querySelectorAll('dt')].filter(vis).map(L), ...bt.map(L));
              const colR = Math.max(...bt.map(R));
              const rowsOf = {};
              for (const x of bt) (rowsOf[Math.round(x.getBoundingClientRect().top)] = rowsOf[Math.round(x.getBoundingClientRect().top)] || []).push(x);
              const rowTops = Object.keys(rowsOf).map(Number).sort((a, b) => a - b);
              for (const t of rowTops) {
                const r = rowsOf[t].sort((a, b) => L(a) - L(b));
                if (Math.abs(L(r[0]) - dtL) > 1) add('collector «Прибор»: the row of buttons starts at ' + L(r[0]) + ', the column at ' + dtL);
                if (Math.abs(R(r[r.length - 1]) - colR) > 1) add('collector «Прибор»: the row of buttons ends at ' + R(r[r.length - 1]) + ', the column at ' + colR);
                if (r.length > 1) {
                  const w0 = r[0].getBoundingClientRect().width;
                  for (const x of r) if (Math.abs(x.getBoundingClientRect().width - w0) > 1) add('collector «Прибор»: unequal columns of buttons');
                  const gaps = r.slice(1).map((x, i) => L(x) - R(r[i]));
                  if (gaps.some(g => Math.abs(g - 8) > 1)) add('collector «Прибор»: gap between buttons ' + gaps.join(','));
                }
                if (Math.max(...r.map(Hh)) - Math.min(...r.map(Hh)) > 1 || r.some(x => Math.abs(Hh(x) - Hh(bt[0])) > 1)) add('collector «Прибор»: buttons of different height ' + r.map(Hh).join(','));
              }
              for (let i = 1; i < rowTops.length; i++) {
                const prev = rowsOf[rowTops[i - 1]][0].getBoundingClientRect(), cur = rowsOf[rowTops[i]][0].getBoundingClientRect();
                if (Math.abs(cur.top - prev.bottom - 8) > 1.5) add('collector «Прибор»: gap between rows of buttons ' + Math.round(cur.top - prev.bottom));
              }
              out.coll = { buttons: bt.length, rows: rowTops.length };
            }
            const rect = document.getElementById('secProps').getBoundingClientRect(), rs = document.getElementById('secWS').getBoundingClientRect();
            const sr = side.getBoundingClientRect();
            out.n = { lefts: lefts.length, rights: rights.length, fields: fields.length };
            return out;
          });
          if (name.startsWith('collector')) ok(m.coll && m.coll.buttons >= 3, name + ' ' + W + ': the section «Прибор» of the collector has its buttons: ' + JSON.stringify(m.coll));
          if (name !== 'sheet' && name !== 'none') ok(m.n.lefts >= 3 && m.n.fields >= 1, name + ' ' + W + ': rows found: ' + JSON.stringify(m.n));
          for (const p of m.problems) bad.push(`${name} ${W}: ${p}`);
          // the picture of the object: the properties and the section buttons whole
          await pg.setViewportSize({ width: W, height: 4200 });
          await pg.waitForTimeout(150);
          const clip = await pg.evaluate(() => {
            const s = document.getElementById('side');
            for (const [k, v] of [['height', 'auto'], ['bottom', 'auto'], ['top', 'auto'], ['max-height', 'none'], ['overflow', 'visible'], ['transform', 'none']]) s.style.setProperty(k, v, 'important');
            const sr = s.getBoundingClientRect(), a = document.getElementById('secProps').getBoundingClientRect(), c = document.getElementById('secWS').getBoundingClientRect();
            return { x: sr.left, y: a.top + scrollY, width: sr.width, height: Math.max(a.bottom, c.bottom) - a.top };
          });
          const buf = await pg.screenshot({ clip, fullPage: true });
          await pg.evaluate(() => { const s = document.getElementById('side'); for (const k of ['height', 'bottom', 'top', 'max-height', 'overflow', 'transform']) s.style.removeProperty(k); });
          await pg.setViewportSize({ width: W, height: H });
          fs.writeFileSync(path.join(OUT, `ud1-after-${name}-${W}.png`), buf);
          (shots[W] = shots[W] || {})[name] = buf.toString('base64');
        }
        ok(!errs.length, 'page errors at ' + W + ': ' + errs.slice(0, 2).join(' | '));
        await pg.close();
      }
      // the sheets: objects of a width side by side, five in a sheet
      const hp = await (await b.newContext({ viewport: { width: 1800, height: 1000 } })).newPage();
      for (const [W] of WID) {
        const names = OBJ.map(o => o[0]).filter(n => shots[W][n]);
        for (let part = 0; part * 5 < names.length; part++) {
          const sl = names.slice(part * 5, part * 5 + 5);
          await hp.setContent(`<body style="margin:0;background:#888;font:12px sans-serif"><div style="display:flex;gap:10px;padding:10px;align-items:flex-start">${sl.map(n => `<div><div style="color:#fff;background:#222;padding:2px 4px">${n} ${W}</div><img src="data:image/png;base64,${shots[W][n]}"></div>`).join('')}</div></body>`);
          await hp.waitForTimeout(100);
          await hp.screenshot({ path: path.join(OUT, `ud1-after-lists-${W}-${part + 1}.png`), fullPage: true });
        }
      }
    } finally { await b.close(); srv.close(); }
    ok(!bad.length, bad.length + ' problems of the grid:\n' + bad.slice(0, +(process.env.UD1_N||40)).join('\n'));
    console.log('ALL OK');
  } catch (e) { console.log('ERR ' + e.message); process.exit(1); }
})();
