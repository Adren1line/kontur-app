// Shared by tests 521/522 (SEC-7/SEC-9): the audit's PoC files opened in Chromium; see 521-sec-poc-browser.test.js.
// pages — the built pages to check; raw — also the escaping alone (payloads put into the document past the sanitizer).
module.exports = async function secPoc(pages, raw) {
    const fs = require('fs'), path = require('path'), http = require('http');
    const { chromium } = require('/opt/node-tools/node_modules/playwright');
    const ok = (c, m) => { if (!c) throw new Error(m); };
    const ROOT = path.join(__dirname, '..', '..'), DIST = path.join(ROOT, 'dist'), FX = path.join(ROOT, 'tests', 'fixtures', 'sec');
    const srv = http.createServer((q, r) => {
      const f = path.join(DIST, decodeURIComponent(q.url.split('?')[0]));
      if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); }
      r.setHeader('content-type', f.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream');
      r.end(fs.readFileSync(f));
    });
    await new Promise(r => srv.listen(0, '127.0.0.1', r));
    const base = `http://127.0.0.1:${srv.address().port}/`;
    const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
    const outside = [];
    const injected = () => document.querySelectorAll('[onerror],[onload]:not(body):not(iframe)').length + [...document.querySelectorAll('iframe')].reduce((s, f) => { try { return s + f.contentDocument.querySelectorAll('[onerror],[onload]').length; } catch (e) { return s; } }, 0);
    const POCS = [
      ['P1-wall-finish-colour.json', ['clickWall']],
      ['P2-entity-id.json', ['view:spec']],
      ['P3-catalog-asset-id.json', ['catalog', 'restart', 'newProject', 'catalog']],
      ['P4-ar-note-photo.json', ['menu:Вид:Заметки с объекта']],
      ['P5-profile-colour.json', ['menu:Сервис:Сечения профилей']],
      ['P6-elec-group-colour.json', ['menu:Сервис:Группы и системы']],
      ['P7-converter-asset-cat.json', ['menu:Сервис:Контур Конвертор', 'wait']],
      ['P8-ar-note-number.json', ['menu:Вид:Заметки с объекта']],
      ['P9-catalog-asset-tris.json', ['catalog', 'card']],
      ['P10-sheet-id.json', ['wait', 'view:split', 'restart']],
      ['P10-sheet-id.kontur', ['wait', 'view:split', 'restart']]
    ];
    const ready = pg => pg.waitForFunction(() => document.querySelector('#mbar [data-mi]') && window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
    for (const page of pages) {
      for (const [file, steps] of POCS) {
        const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
        await ctx.route('**/*', r => { const u = r.request().url(); if (u.startsWith(base) || /^(data|blob):/.test(u)) return r.continue(); outside.push(page + ' ' + file + ': ' + u); return r.abort(); });
        const pg = await ctx.newPage();
        await pg.addInitScript(() => { window.print = () => {}; });
        await pg.goto(base + page);
        await ready(pg);
        await pg.waitForTimeout(800);
        await pg.setInputFiles('#fileIn', path.join(FX, file));
        await pg.waitForTimeout(1500);
        for (const s of steps) {
          if (s === 'clickWall') await pg.evaluate(() => { const K = window.__kontur; const w = K.S.ents.find(e => e.type === 'wall'); if (w) K.selectAndShow(w.id); });
          else if (s === 'view:spec' || s === 'view:split') await pg.evaluate(v => window.__kontur.setView(v), s.slice(5));
          else if (s === 'catalog') await pg.evaluate(() => document.getElementById('bCat').click());
          else if (s === 'card') await pg.evaluate(() => { const c = [...document.querySelectorAll('#catgrid .card')].find(c => c.textContent.includes('Стул')); if (c) c.click(); });
          else if (s === 'restart') { await pg.reload(); await ready(pg); await pg.waitForTimeout(1500); }
          else if (s === 'newProject') await pg.evaluate(() => { document.querySelector('#mbar [data-mi]').click(); const it = [...document.querySelectorAll('#mbmenu button')].find(x => x.textContent.includes('Новый чертёж')); if (it) it.click(); });
          else if (s === 'wait') await pg.waitForTimeout(2500);
          else if (s.startsWith('menu:')) {
            const [, top, item] = s.split(':');
            await pg.evaluate(([top, item]) => { const t = [...document.querySelectorAll('#mbar [data-mi]')].find(x => x.textContent.trim() === top); t.click(); const it = [...document.querySelectorAll('#mbmenu button')].find(x => x.textContent.includes(item)); if (it) it.click(); }, [top, item]);
          }
          await pg.waitForTimeout(900);
          const r = await pg.evaluate(injected).catch(() => 0);
          const x = await pg.evaluate(() => window.__xss || null);
          ok(!x, `${page} ${file} at ${s}: the payload ran (${x})`);
          ok(!r, `${page} ${file} at ${s}: ${r} element(s) with an injected handler in the page`);
        }
        await ctx.close();
      }
    }
    // escaping alone: payloads written straight into the document, past the sanitizer
    if (raw) {
      const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
      await ctx.route('**/*', r => { const u = r.request().url(); if (u.startsWith(base) || /^(data|blob):/.test(u)) return r.continue(); outside.push('raw: ' + u); return r.abort(); });
      const pg = await ctx.newPage();
      await pg.goto(base + 'kontur.html');
      await ready(pg);
      await pg.waitForTimeout(800);
      const X = id => `"><img src=x onerror="window.__xss='${id}'">`;
      const steps = await pg.evaluate(X0 => {
        const X = id => X0.replace('ID', id);
        const K = window.__kontur;
        K.sample('villa');
        K.changed();
        const w = K.S.ents.find(e => e.type === 'wall');
        w.fa.col = X('raw-P1');
        K.S.profiles[0].color = X('raw-P5');
        K.S.elec.groups[0].col = X('raw-P6');
        K.S.elec.groups[0].n = X('raw-n');
        K.S.vent.systems[0].col = X('raw-vcol');
        K.S.vent.vmax = X('raw-vmax');
        K.S.x.proj.sheets[0].id = X('raw-P10');
        const d = K.S.ents.find(e => e.type === 'door');
        if (d && d.cfg) for (const k of ['leaf', 'frame', 'casing', 'handle']) if (d.cfg[k]) d.cfg[k].color = X('raw-door-' + k);
        K.S.x.agRuns = [{ id: 'r1', task: 'т', status: X('raw-status'), notes: [{ id: 1, lvl: X('raw-lvl'), msg: 'm' }], rounds: X('raw-rounds'), applied: { created: X('raw-c'), changed: 0, deleted: 0 } }];
        return { wall: w.id, door: d && d.id };
      }, X('ID'));
      const acts = [
        ['wall props', () => window.__kontur.selectAndShow(window.__S_wall)],
        ['door props', () => window.__S_door && window.__kontur.selectAndShow(window.__S_door)],
        ['spec', () => window.__kontur.setView('spec')],
        ['sheets', () => window.__kontur.setView('split')],
        ['profiles', () => window.__kontur.openProfiles()],
        ['mep el', () => window.__kontur.openMEP('el')],
        ['mep vt', () => window.__kontur.openMEP('vt')],
        ['agent', () => { document.querySelector('.stabs [data-t="agent"]').click(); const h = document.querySelector('#agent .ag-hist'); if (h) h.open = true; }]
      ];
      await pg.evaluate(s => { window.__S_wall = s.wall; window.__S_door = s.door; }, steps);
      for (const [n, f] of acts) {
        await pg.evaluate(f).catch(() => {});
        await pg.waitForTimeout(700);
        const x = await pg.evaluate(() => window.__xss || null);
        const r = await pg.evaluate(injected).catch(() => 0);
        ok(!x && !r, `escaping: ${n} — payload ran or element injected (${x}, ${r})`);
      }
      await ctx.close();
    }
    ok(!outside.length, 'requests outside the machine: ' + outside.slice(0, 5).join(' | '));
    await b.close();
    srv.close();
};
