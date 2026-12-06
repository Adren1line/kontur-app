// Golden snapshots: the specification table and the checks (issues) of every demo project.
// usage: node tools/golden.js [--update]   compares with tests/golden/<sample>.json (exit 1 on a difference); --update rewrites them.
// The project is built by sample(kind) inside the same harness as tools/test.js (dist/app.js + tests/env.js), the
// specification is read from the rendered #spec table (the only place where all rows are assembled), the issues from validate().
// Normalised: rows and issues sorted, numbers rounded to 3 decimals, element ids and plan points dropped (ids shift with any
// change of the build order; what matters is the name, quantity, unit and the text of the issue).
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const root = path.join(__dirname, '..'), dir = path.join(root, 'tests'), gdir = path.join(dir, 'golden');
const SAMPLES = { house: 'house', flat: 'flat', villa: 'villa' };
const update = process.argv.includes('--update');

function snapshotRaw() {
  const app0 = fs.readFileSync(path.join(root, 'dist', 'app.js'), 'utf8');
  const app = app0.replace("'use strict';\n", "'use strict';\n" + fs.readFileSync(path.join(dir, 'fixtures', 'sample-legacy.js'), 'utf8') + '\n');
  const body = app.slice(0, app.lastIndexOf('})();'));
  const head = "require('./env.js');const M3=require('./mock3full.js');const uni=global.document.querySelector('THREE');global.THREE=new Proxy({},{get(t,k){return M3[k]||uni[k]}});\n";
  const probe = `setTimeout(()=>{try{window.__legacySample=false;const R={};
    for(const [name,kind] of Object.entries(${JSON.stringify(SAMPLES)})){
      sample(kind);documentState.docVer++;renderSpec();const html=$('#spec').innerHTML;
      const iss=validate().map(i=>({lvl:i.lvl,msg:i.msg}));
      R[name]={html,iss}}
    console.log('@@GOLDEN@@'+JSON.stringify(R)+'@@END@@')}catch(err){console.log('ERR',err.stack)}},150);`;
  const out = path.join(dir, 'out'); fs.mkdirSync(out, { recursive: true });
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.js'))) fs.copyFileSync(path.join(dir, f), path.join(out, f));
  const run = path.join(out, 'golden.run.js');
  fs.writeFileSync(run, head + body + '\n' + probe + '\n})();\n');
  const o = execFileSync('node', [run], { cwd: out, timeout: 180000, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 28 });
  const m = o.match(/@@GOLDEN@@([\s\S]*?)@@END@@/);
  if (!m) throw new Error('probe failed:\n' + o.split('\n').filter(l => /ERR|Error/.test(l)).slice(0, 8).join('\n'));
  return JSON.parse(m[1]);
}

const unesc = s => s.replace(/<[^>]*>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&amp;/g, '&');
const num = s => { const n = parseFloat(String(s).replace(/\s/g, '').replace(',', '.')); return isNaN(n) ? s : Math.round(n * 1000) / 1000; };
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/** Rendered #spec html -> [{section, rows:[{name, art?, q, u, price?, sum?}]}] */
function parseSpec(html) {
  const out = [];
  for (const part of html.split('<h3>').slice(1)) {
    const section = unesc(part.slice(0, part.indexOf('</h3>')));
    // columns of the table: miniature · name · article · quantity · unit · price · sum. The goldens keep the old shape: name, quantity, unit
    // for the ordinary tables and article, price, sum only for the table of the catalogue (data-priced); no price is «—» as before.
    const priced = /<table class="sp" data-priced="1"/.test(part);
    const rows = [];
    for (const tr of part.match(/<tr data-ids=[\s\S]*?<\/tr>/g) || []) {
      const c = (tr.match(/<td[^>]*>[\s\S]*?<\/td>/g) || []).map(unesc);
      const r = priced ? { name: c[1], art: c[2], q: num(c[3]), u: c[4], price: c[5] || '—', sum: c[6] || '—' } : { name: c[1], q: num(c[3]), u: c[4] };
      rows.push(r);
    }
    rows.sort((a, b) => cmp(a.name + '|' + a.u, b.name + '|' + b.u) || cmp(String(a.q), String(b.q)));
    out.push({ section, rows });
  }
  return out;
}

function normalise(raw) {
  const res = {};
  for (const [name, { html, iss }] of Object.entries(raw)) {
    const issues = iss.map(i => `${i.lvl}: ${i.msg.replace(/\d+\.\d+/g, x => String(Math.round(parseFloat(x) * 1000) / 1000))}`).sort();
    res[name] = { spec: parseSpec(html), issues };
  }
  return res;
}

function diff(a, b) {
  const L = [];
  const secs = x => new Map(x.spec.map(s => [s.section, s.rows]));
  const sa = secs(a), sb = secs(b);
  for (const k of new Set([...sa.keys(), ...sb.keys()])) {
    if (!sa.has(k)) { L.push(`  + section "${k}" (${sb.get(k).length} rows)`); continue; }
    if (!sb.has(k)) { L.push(`  - section "${k}" (${sa.get(k).length} rows)`); continue; }
    const ra = new Map(sa.get(k).map(r => [r.name + '|' + r.u, r])), rb = new Map(sb.get(k).map(r => [r.name + '|' + r.u, r]));
    for (const [key, r] of rb) {
      const o = ra.get(key);
      if (!o) L.push(`  [${k}] + ${r.name}: ${r.q} ${r.u}`);
      else if (JSON.stringify(o) !== JSON.stringify(r)) L.push(`  [${k}] ~ ${r.name}: ${o.q} -> ${r.q} ${r.u}` + (o.sum !== r.sum || o.price !== r.price ? ` (price ${o.price}/${o.sum} -> ${r.price}/${r.sum})` : ''));
    }
    for (const [key, r] of ra) if (!rb.has(key)) L.push(`  [${k}] - ${r.name}: ${r.q} ${r.u}`);
  }
  const ia = new Set(a.issues), ib = new Set(b.issues);
  for (const i of ib) if (!ia.has(i)) L.push('  issue + ' + i);
  for (const i of ia) if (!ib.has(i)) L.push('  issue - ' + i);
  return L;
}

const cur = normalise(snapshotRaw());
let bad = 0;
fs.mkdirSync(gdir, { recursive: true });
for (const [name, snap] of Object.entries(cur)) {
  const f = path.join(gdir, name + '.json'), text = JSON.stringify(snap, null, 1) + '\n';
  const rows = snap.spec.reduce((n, s) => n + s.rows.length, 0);
  if (update) { fs.writeFileSync(f, text); console.log(`updated ${name}: ${rows} spec rows, ${snap.issues.length} issues`); continue; }
  if (!fs.existsSync(f)) { bad++; console.log(`MISSING ${name} (run with --update)`); continue; }
  if (fs.readFileSync(f, 'utf8') === text) { console.log(`ok ${name}: ${rows} spec rows, ${snap.issues.length} issues`); continue; }
  bad++;
  console.log(`DIFF ${name}:`);
  console.log(diff(JSON.parse(fs.readFileSync(f, 'utf8')), snap).join('\n') || '  (formatting only)');
}
process.exit(bad ? 1 : 0);
