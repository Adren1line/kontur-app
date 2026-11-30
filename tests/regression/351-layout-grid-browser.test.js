// One grid for the interface frame (docs/UI-LAYOUT.md, «Токены»): the tokens exist in :root; at 1440×900, 1024×768 and 390×844 there
// is no horizontal page scroll, every control of the header (menu bar, undo/redo, chips of both rows) has the same height and sits
// in the middle of its row, no label of the header and of the palette is cut (the palette captions wrap), the palette is inside its
// column, the mode strip has no text under 11 px, nothing of the frame runs out of the window. Pictures: tests/out/layout-<size>.png.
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
    const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
    try {
      for (const [w, h] of [[1440, 900], [1024, 768], [390, 844]]) {
        const pg = await (await b.newContext({ viewport: { width: w, height: h } })).newPage();
        await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
          const m = r.request().url().match(/three@0\.128\.0\/(.*)$/);
          if (m && fs.existsSync(path.join(THREE_DIR, m[1]))) return r.fulfill({ body: fs.readFileSync(path.join(THREE_DIR, m[1])), contentType: 'application/javascript' });
          return r.abort();
        });
        await pg.goto(`http://127.0.0.1:${srv.address().port}/kontur.html`);
        await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
        await pg.evaluate(() => { const K = window.__kontur; K.sample('flat'); K.changed(); K.zoomExtents(); K.render(); });
        await pg.waitForTimeout(900);
        const m = await pg.evaluate(() => {
          const vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
          const q = s => [...document.querySelectorAll(s)].filter(vis);
          const cs = getComputedStyle(document.documentElement);
          const tok = n => cs.getPropertyValue(n).trim();
          const box = e => { const r = e.getBoundingClientRect(); return { t: r.top, b: r.bottom, l: r.left, r: r.right, h: r.height, w: r.width }; };
          // header controls: menu buttons, undo/redo, the chips of both rows
          const ctl = q('#mbar > button, #hr1 > .ib2, #hr1 > .chip, #top > .chip, #tchips > .chip').filter(e => e.id !== 'bMenu');
          const heights = ctl.map(e => ({ id: e.id || e.textContent.trim().slice(0, 12), h: Math.round(e.getBoundingClientRect().height * 10) / 10 }));
          // each control is centred in its row (rows are 48 high on all forms)
          const off = ctl.map(e => { const r = e.getBoundingClientRect(), row = innerWidth < 768 ? { top: 0, bottom: 48 } : (e.closest('#top') || e.closest('#mbar') || e.closest('#hr1')).getBoundingClientRect(); return { id: e.id || e.textContent.trim().slice(0, 12), d: Math.abs(r.top - row.top - (row.bottom - r.bottom)) }; });
          // cut labels: a text element whose content is wider/higher than its box (ellipsis counts), except the project name
          const cut = [];
          for (const e of q('#mbar *, #hr1 *, #top *, #tools .tcap, #wsPlaque *, #v3bar .fbp > button, #v3bar .lswbtn, #status *')) {
            if (e.closest('#top .file') || e.tagName === 'svg' || e.closest('svg') || e.tagName === 'SELECT' || e.tagName === 'OPTION') continue;
            if (!e.textContent.trim() || e.children.length > 1) continue;
            const ov = getComputedStyle(e).overflow;
            if ((e.scrollWidth > e.clientWidth + 1 && ov !== 'visible') || (e.scrollHeight > e.clientHeight + 1 && ov !== 'visible' && !/^(BUTTON|SPAN|I|B)$/.test(e.tagName) )) cut.push((e.id || e.className || e.tagName) + ':' + e.textContent.trim().slice(0, 16) + ` ${e.scrollWidth}/${e.clientWidth}`);
          }
          const tools = document.getElementById('tools').getBoundingClientRect();
          const caps = q('#tools .tcap').map(e => { const r = e.getBoundingClientRect(); return { t: e.textContent.trim(), l: r.left, r: r.right, ok: r.left >= tools.left - 0.5 && r.right <= tools.right + 0.5 }; });
          const small = q('#status *').filter(e => e.children.length === 0 && e.textContent.trim() && parseFloat(getComputedStyle(e).fontSize) < 11).map(e => e.textContent.trim());
          const frame = q('#v3bar, #dock, #wsPlaque, #rotw, #hideBadge').filter(e => { const r = e.getBoundingClientRect(); return r.left < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5; }).map(e => e.id);
          const tabs = document.getElementById('tabs');
          const tabBox = tabs && vis(tabs) ? tabs.getBoundingClientRect() : null;
          const t5 = tabBox && [...tabs.querySelectorAll('button')].find(x => /^5\./.test(x.textContent.trim()));
          return {
            tokens: ['--sp-1', '--sp-2', '--sp-3', '--sp-4', '--sp-5', '--sp-6', '--h-ctl', '--h-ctl-s', '--r-m', '--r-l', '--r-xl', '--fs-1', '--fs-2', '--fs-3', '--fs-4', '--line-sep'].filter(n => !tok(n)),
            sp: [tok('--sp-1'), tok('--sp-6')], fs: [tok('--fs-1'), tok('--fs-4')],
            sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, bsw: document.body.scrollWidth,
            heights, off, cut, caps, small, frame, n: ctl.length, hctl: tok('--h-ctl'),
            tab5: t5 ? { l: t5.getBoundingClientRect().left, r: t5.getBoundingClientRect().right, tr: tabBox.right, ok: t5.scrollWidth <= t5.clientWidth + 1 } : null
          };
        });
        const tag = `${w}x${h}`;
        console.log(tag, JSON.stringify({ n: m.n, hctl: m.hctl, h: [...new Set(m.heights.map(x => x.h))], cut: m.cut, caps: m.caps.length, small: m.small, frame: m.frame, tab5: m.tab5 }));
        ok(m.tokens.length === 0, tag + ': tokens missing ' + m.tokens);
        ok(m.sp[0] === '4px' && m.sp[1] === '24px' && m.fs[0] === '11px' && m.fs[1] === '15px', tag + ': token values ' + JSON.stringify([m.sp, m.fs]));
        ok(m.sw <= m.cw && m.bsw <= m.cw, `${tag}: horizontal page scroll ${m.sw} > ${m.cw}`);
        ok(m.n >= 4, tag + ': header controls found: ' + m.n);
        const hs = [...new Set(m.heights.map(x => x.h))];
        ok(hs.length === 1 && hs[0] === parseFloat(m.hctl), `${tag}: header controls differ in height (${m.hctl}): ${JSON.stringify(m.heights)}`);
        ok(m.off.every(x => x.d <= 1), tag + ': a control is not centred in its row ' + JSON.stringify(m.off.filter(x => x.d > 1)));
        ok(m.cut.length === 0, tag + ': cut labels ' + m.cut.join(' | '));
        ok(m.caps.every(c => c.ok), tag + ': palette captions leave the column ' + JSON.stringify(m.caps.filter(c => !c.ok)));
        ok(m.small.length === 0, tag + ': mode strip text under 11 px ' + m.small);
        ok(m.frame.length === 0, tag + ': runs out of the window ' + m.frame);
        if (w >= 1280) ok(m.tab5 && m.tab5.r <= m.tab5.tr - 12 && m.tab5.ok, `${tag}: the tab «5. Сантехника» is cut ${JSON.stringify(m.tab5)}`);
        await pg.screenshot({ path: path.join(OUT, `layout-${tag}.png`) });
        await pg.context().close();
      }
    } finally {
      await b.close();
      srv.close();
    }
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
})();
