// Shared by tests 523–525 (SEC-7): fuzzing of «open someone else's project». A demo project is enriched (AR notes with a
// photo, agent runs, an element proposed by the agent, attached file data), then every string and number of the tables
// and S.x, and of one clone of each element kind (strings, numbers, ids), is replaced by a marked payload; the file is
// opened through the real file input and the interface is walked: views, properties and object dialog of every clone,
// windows (catalogue, profiles, sanitary library, levels, wall types, views, MEP tabs, solid and molding editors, furniture
// drawings, casework, kitchen), sheets, AR notes, workspaces, every menu item (dimension style, own stamp…), AR.
// Returns { payloads, hits: [path ⇐ action], injected } — a payload that runs reports its number.
module.exports = async function secFuzz(SAMPLE, opts = {}) {
  const fs = require('fs'), path = require('path'), http = require('http');
  const { chromium } = require('/opt/node-tools/node_modules/playwright');
  const ROOT = path.join(__dirname, '..', '..'), DIST = process.env.FUZZ_DIST || path.join(ROOT, 'dist'), OUT = path.join(ROOT, 'tests', 'out');
  const srv = http.createServer((q, r) => {
    const f = path.join(DIST, decodeURIComponent(q.url.split('?')[0]));
    if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); }
    r.setHeader('content-type', f.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream');
    r.end(fs.readFileSync(f));
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}/`;
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const ctx = await b.newContext({ viewport: { width: 1400, height: 900 }, permissions: ['camera'] });
  const outside = [];
  await ctx.route('**/*', r => { const u = r.request().url(); if (u.startsWith(base) || /^(data|blob):/.test(u)) return r.continue(); outside.push(u); return r.abort(); });
  const pg = await ctx.newPage();
  pg.setDefaultTimeout(6000);
  await pg.addInitScript(() => { window.__hits = []; window.__act = ''; window.__x = n => window.__hits.push([n, window.__act]); window.print = () => {}; });
  await pg.goto(base + (opts.page || 'kontur.html'));
  await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
  await pg.waitForTimeout(800);
  const doc = JSON.parse(await pg.evaluate(s => { const K = window.__kontur; K.sample(s); K.changed(); try { K.addEnt({ type: 'arpt', n: 'A', p: K.P(1000, 1000), layer: 'Аннотации' }); } catch (e) {} return K.snapshot(); }, SAMPLE));
  doc.x.title = 'Проект';
  const lv = (doc.x.lv && doc.x.lv.cur) || 0;
  doc.x.arNotes = [
    { id: 'n1', no: 1, t: '2026-11-01T10:00:00Z', lv, p: { x: 1000, y: 1000 }, z: 0, kind: 'issue', state: 'open', text: 'трещина', ent: doc.ents[0].id, photo: 'data:image/jpeg;base64,AAAA', hist: [{ t: '2026-11-01T10:00:00Z', s: 'open' }] },
    { id: 'n2', no: 2, t: '2026-11-02T10:00:00Z', lv, p: { x: 2000, y: 1000 }, z: 0, kind: 'info', state: '', text: 'заметка', ent: null, photo: null, hist: [] }
  ];
  doc.x.agRuns = [{ id: 'r1', task: 'задание', at: '2026-11-01T10:00:00Z', status: 'review', edit: false, notes: [{ id: doc.ents[0].id, lvl: 'warn', msg: 'замечание' }], rounds: 1, und: { summary: ['a'], assumptions: ['b'], questions: ['c'], scope: 'd' }, note: 'нота', errors: ['ошибка'], applied: { created: 1, changed: 0, deleted: 0 }, verdict: 'ok' }];
  doc.x.ar = Object.assign({ eye: 1.45, fov: 63, stride: 0.7, steps: true, layerOp: {}, geo: { lat: 55.75, lon: 37.61, north: 0 } }, doc.x.ar || {});
  doc.ents[0].ai = { run: 'r1', src: 'text', why: 'потому что', conf: 'high' };
  doc.ents[0]._aiLayer = doc.ents[0].layer;
  doc.ents[0].meta = { files: [{ id: 'f1', name: 'паспорт.pdf', type: 'application/pdf', size: 10 }], note: 'примечание', data: [['Цена', '100']] };
  const PAY = n => `'"></textarea></title></style></select><img src=x onerror=__x(${n})>`;
  const paths = [];
  const mark = (p, kind) => { paths.push(p + ' [' + kind + ']'); return PAY(paths.length - 1); };
  const walkM = (o, p, pred) => {
    if (Array.isArray(o)) return o.forEach((v, i) => { if (typeof v === 'string' || typeof v === 'number') { const r = pred(v, p + '[]', String(i)); if (r !== undefined) o[i] = r; } else if (v && typeof v === 'object') walkM(v, p + '[]', pred); });
    for (const k of Object.keys(o)) { const v = o[k]; if (typeof v === 'string' || typeof v === 'number') { const r = pred(v, p + '.' + k, k); if (r !== undefined) o[k] = r; } else if (v && typeof v === 'object') walkM(v, p + '.' + k, pred); }
  };
  // tables and S.x: every string and every number (but plan coordinates)
  for (const key of ['wtypes', 'profiles', 'elec', 'vent', 'x'])
    walkM(doc[key], key, (v, p, k) => (typeof v === 'string' ? mark(p, 'str') : typeof v === 'number' && !/^(x|y)$/.test(k) ? mark(p, 'num') : undefined));
  // one clone per element kind: strings / numbers / id replaced
  const seen = new Set(), add = [];
  let nid = doc.nextId + 1000;
  const tp = e => 'ents<' + e.type + (e.kind ? ':' + e.kind : '') + '>';
  for (const e of doc.ents) {
    const key = e.type + ':' + (e.kind || '');
    if (seen.has(key)) continue;
    seen.add(key);
    const cs = JSON.parse(JSON.stringify(e)), cn = JSON.parse(JSON.stringify(e)), ci = JSON.parse(JSON.stringify(e));
    cs.id = nid++;
    walkM(cs, tp(e), (v, p, k) => (typeof v === 'string' && k !== 'type' && k !== 'layer' ? mark(p, 'str') : undefined));
    cn.id = nid++;
    walkM(cn, tp(e), (v, p, k) => (typeof v === 'number' && !/^(x|y|id|host)$/.test(k) && !/\.(a|b|p|pts\[\]|c)\.(x|y)$/.test(p) ? mark(p, 'num') : undefined));
    ci.id = mark(tp(e) + '.id', 'id');
    add.push(cs, cn, ci);
  }
  doc.ents.push(...add);
  doc.nextId = nid + 10;
  const file = path.join(OUT, `fuzz-${SAMPLE}.json`);
  fs.writeFileSync(file, JSON.stringify({ format: 'kontur-project', version: 2, project: doc, assets: [] }));
  await pg.evaluate(() => (window.__act = 'open file'));
  await pg.setInputFiles('#fileIn', file);
  await pg.waitForTimeout(2500);
  const HITS = [];
  let injected = 0;
  const T0 = Date.now(), LIM = opts.limit || +process.env.FUZZ_T || 720000;
  const act = async (name, fn, arg, wait = 120) => {
    if (Date.now() - T0 > LIM) return;
    try {
      const r = await pg.evaluate(
        async ([name, src, arg, wait]) => {
          window.__act = name;
          try { await (0, eval)('(' + src + ')')(arg); } catch (e) {}
          await new Promise(r => setTimeout(r, wait));
          return [window.__hits.splice(0), document.querySelectorAll('img[src="x"]').length];
        },
        [name, fn.toString(), arg, wait]
      );
      HITS.push(...r[0]);
      injected = Math.max(injected, r[1]);
    } catch (e) {}
  };
  const closeAll = () => pg.evaluate(() => { document.querySelectorAll('.win:not([hidden]), .modal:not([hidden])').forEach(w => { if (w.id !== 'busy') w.hidden = true; }); document.querySelectorAll('.pop:not([hidden])').forEach(p => (p.hidden = true)); }).catch(() => {});
  for (const v of ['split', '3d', 'spec', 'plan']) await act('view ' + v, v => window.__kontur.setView(v), v, v === '3d' ? 1500 : 500);
  await act('issues', () => document.getElementById('bIss').click());
  await closeAll();
  await act('agent tab', () => document.querySelector('.stabs [data-t="agent"]').click());
  await act('agent history', () => { const d = document.querySelector('#agent .ag-hist'); if (d) { d.open = true; const x = d.querySelector('button'); if (x) x.click(); } });
  await act('browser tab', () => document.querySelector('.stabs [data-t="browser"]').click());
  const ids = await pg.evaluate(n0 => window.__kontur.S.ents.filter(e => e.id >= n0).map(e => e.id), nid - add.length);
  for (const id of ids) await act('props ' + id, id => { const K = window.__kontur; K.S.sel = new Set([id]); K.selectAndShow(id); }, id, 60);
  for (const id of ids) { await act('openObj ' + id, id => { const K = window.__kontur; K.openObj(K.S.ents.find(x => x.id === id)); }, id, 60); await closeAll(); }
  for (const fn of ['openCatalog', 'openProfiles', 'openSanLib', 'openLevels', 'openWT', 'openViews', 'openMEP', 'openSolidEditor', 'openMoldingEditor', 'openFurnDraw', 'openCasework', 'openKitchen']) {
    await act('hook ' + fn, fn => window.__kontur[fn](), fn, 300);
    await closeAll();
  }
  for (const t of ['el', 'vt', 'panel', 'coll', 'gen']) { await act('MEP ' + t, t => window.__kontur.openMEP(t), t, 200); await closeAll(); }
  const sheets = await pg.evaluate(() => { try { return window.__kontur.proj().sheets.map(s => s.id); } catch (e) { return []; } });
  for (const s of sheets.slice(0, 8)) await act('sheet ' + s, s => { const K = window.__kontur; K.goSheet(K.proj().sheets.find(x => x.id === s)); }, s, 300);
  await act('sheet item', () => { const K = window.__kontur; const sh = K.shCur(); if (sh && sh.items[0]) { K.SHT.sel = sh.items[0].id; K.dirty(); } }, null, 300);
  await act('leave sheets', () => { const t = document.querySelector('#tabs button'); if (t) t.click(); });
  const wss = await pg.evaluate(() => [...new Set([...document.querySelectorAll('[data-ws]')].map(b => b.dataset.ws))]);
  for (const w of wss) await act('workspace ' + w, w => window.__kontur.setWS(w), w, 200);
  const menus = await pg.evaluate(() => [...document.querySelectorAll('#mbar [data-mi]')].map(b => b.textContent.trim()));
  for (let i = 0; i < menus.length; i++) {
    const items = await pg.evaluate(i => { document.querySelector(`#mbar [data-mi="${i}"]`).click(); return [...document.querySelectorAll('#mbmenu button')].map(b => [b.dataset.mj, b.textContent.trim().slice(0, 40), b.disabled]); }, i).catch(() => []);
    for (const [j, n, dis] of items) {
      if (dis || /Новый чертёж|Пример:|Открыть проект|Загрузить библи|Заменить библи|Импорт |Сечение профиля|Стереть|Экспорт|Сохранить|Выгрузить|Стадия черчения|Режимы: |Конвертор/.test(n)) continue;
      await act(`menu ${menus[i]} → ${n}`, ([i, j]) => { document.querySelector(`#mbar [data-mi="${i}"]`).click(); const x = document.querySelector(`#mbmenu [data-mj="${j}"]`); if (x) x.click(); }, [i, j], 150);
      await closeAll();
    }
  }
  if (!opts.noAR) {
    await act('AR', () => window.__kontur.arStart(), null, 1500);
    await act('AR notes', () => { const x = document.querySelector('#arView [data-ar="notes"]'); if (x) x.click(); }, null, 400);
  }
  const timedOut = Date.now() - T0 > LIM;
  const by = new Map();
  for (const [n, a] of HITS) if (!by.has(n)) by.set(n, a);
  const hits = [...by].map(([n, a]) => paths[n] + ' ⇐ ' + a);
  await b.close();
  srv.close();
  return { payloads: paths.length, hits, injected, outside, timedOut, ms: Date.now() - T0 };
};
