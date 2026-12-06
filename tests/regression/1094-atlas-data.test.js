// fn2: the generator of the project atlas (tools/atlas.js → dist/atlas.html). All blocks of src/blocks are in the data; layers and block dependencies are those of tools/boundaries.js;
// every row of the «Готовые ответы» table is a hook bound to a block (the table is generated from docs/atlas-hooks.json); the manifest of deliverables and the hooks are readable;
// the file is deterministic (the same inputs, the same bytes except the build date), self-contained (no network addresses outside the text of documents, no external scripts or styles) and under 3 MB.
// @timeout 300
setTimeout(() => {
  const fs = require('fs'), path = require('path');
  const root = path.resolve(__dirname, '..', '..');
  const A = require(path.join(root, 'tools', 'atlas.js'));
  const { compute } = require(path.join(root, 'tools', 'boundaries.js'));
  const fails = [];
  const ok = (c, m) => { if (!c) fails.push(m); };
  const data = A.collect();
  // 1. every block of src/blocks is in the data, the layers are those of the manifests
  const dirs = fs.readdirSync(path.join(root, 'src', 'blocks')).filter(d => fs.existsSync(path.join(root, 'src', 'blocks', d, 'block.json'))).sort();
  ok(JSON.stringify(data.blocks.map(b => b.name).sort()) === JSON.stringify(dirs), 'blocks of the data = blocks of src/blocks');
  dirs.forEach(d => { const j = JSON.parse(fs.readFileSync(path.join(root, 'src', 'blocks', d, 'block.json'), 'utf8')); const b = data.blocks.find(x => x.name === d); ok(b && b.layer === String(j.layer) && b.title === j.title, 'layer and title of ' + d); });
  ok(data.layers.length === 7 && data.layers.every(l => l.blocks.length > 0), 'seven layers, none empty');
  // 2. block dependencies = import edges of tools/boundaries.js
  const { A: an } = compute();
  const want = new Set(an.edges.filter(e => e.fromBlock && e.toBlock && e.fromBlock !== e.toBlock).map(e => e.fromBlock + '>' + e.toBlock));
  const got = new Set(data.edges.map(e => e.a + '>' + e.b));
  ok(want.size === got.size && [...want].every(k => got.has(k)), 'edges of the atlas = import edges of boundaries.js (' + want.size + ' / ' + got.size + ')');
  const imp = new Map(); an.edges.forEach(e => { if (e.fromBlock && e.toBlock && e.fromBlock !== e.toBlock) imp.set(e.fromBlock + '>' + e.toBlock, (imp.get(e.fromBlock + '>' + e.toBlock) || 0) + e.names.length); });
  ok(data.edges.every(e => imp.get(e.a + '>' + e.b) === e.n), 'the weight of an edge = the number of imported names');
  // a violation drawn in the atlas exists in boundaries.js
  const { V } = compute();
  ok(data.edges.filter(e => Object.keys(e.v).length).every(e => [...V.values()].some(v => v.fromBlock === e.a && v.toBlock === e.b)), 'every marked edge is a violation of boundaries.js');
  // 3. «Готовые ответы»: each row is a hook bound to a block, the table in NAVIGATION.md is generated from the file
  const nav = data.hooks.filter(h => h.nav);
  ok(nav.length >= 22, 'the answers of NAVIGATION are hooks: ' + nav.length);
  nav.forEach(h => ok(h.target.kind === 'block' && dirs.includes(h.target.name), 'answer bound to a block: ' + h.id));
  ok(A.syncNavigation(data.hooks, false) === false, 'the table of NAVIGATION.md is up to date');
  const navMd = fs.readFileSync(A.NAV_FILE, 'utf8');
  const tbl = navMd.slice(navMd.indexOf(A.NAV_BEGIN), navMd.indexOf(A.NAV_END));
  ok(A.tableRows(tbl).length === nav.length, 'rows of the table = hooks with nav');
  ok(data.hooks.every(h => ['core', 'layer', 'block'].includes(h.target.kind)), 'every hook has a target');
  ok(data.layers.every(l => data.hooks.some(h => h.target.kind === 'layer' && h.target.name === l.id)), 'every layer has a hook');
  ok(data.hooks.some(h => h.target.kind === 'core'), 'the core has a hook');
  // 4. the manifest of deliverables and the hooks are readable
  const dm = JSON.parse(fs.readFileSync(A.DELIV_FILE, 'utf8'));
  ok(dm.items.length > 3 && dm.items.every(d => ['file', 'title', 'kind', 'version', 'date', 'note'].every(k => k in d)), 'the manifest of deliverables: fields');
  ok(data.deliv.length === dm.items.length, 'deliverables in the data');
  // 5. determinism, self-containment, size, privacy
  const h1 = A.render(data, '2026-01-01'), h2 = A.render(A.collect(), '2026-01-01');
  ok(h1 === h2, 'the same inputs give the same file');
  ok(Buffer.byteLength(h1) < 3 * 1048576, 'size under 3 MB: ' + Buffer.byteLength(h1));
  const body = h1.replace(/<script id="atlas-data"[\s\S]*?<\/script>/, '');
  ok(!/<script[^>]*\ssrc=/i.test(body) && !/<link[^>]*href=/i.test(body) && !/@import|url\(\s*['"]?https?:/i.test(body), 'no external scripts or styles');
  ok(!/fetch\(|XMLHttpRequest|WebSocket|sendBeacon|importScripts/.test(body), 'no network calls in the code');
  const urls = (body.match(/https?:\/\/[^\s"'<>)]+/g) || []).filter(u => u !== 'http://www.w3.org/2000/svg');
  ok(!urls.length, 'no network addresses in the page code: ' + urls.join(' '));
  ok(!/[\w.+-]+@[\w-]+\.[a-z]{2,}/i.test(h1) && !/Adren1line/i.test(h1), 'no e-mail or account name in the file');
  ok(data.blocks.every(b => b.files.length > 0), 'every block has files');
  ok(data.blocks.every(b => !/<!--/.test(b.purpose)), 'purposes are clean');
  if (fails.length) { console.log('FAIL', fails.join('\n')); process.exit(1); }
  console.log('ALL OK');
}, 0);
