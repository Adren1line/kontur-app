// Golden snapshots: the specification table and the checks (issues) of every demo project.
// usage: node tools/golden.js [--update] [--samples modern,villa] [--dir <folder>]
//   compares with tests/golden/<sample>.json (exit 1 on a difference); --update rewrites them. --samples — only these demo projects
//   (any kind of sample(), e.g. the new house `modern` whose goldens are not in the repository yet), --dir — the folder of the golden
//   files instead of tests/golden (to look at new goldens without writing them into the repository).
// The project is built by sample(kind) inside the same harness as tools/test.js (dist/app.js + tests/env.js), the
// specification is read from the rendered #spec table (the only place where all rows are assembled), the issues from validate().
// Normalised: rows and issues sorted, numbers rounded to 3 decimals, element ids and plan points dropped (ids shift with any
// change of the build order; what matters is the name, quantity, unit and the text of the issue).
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const argOf = k => { const i = process.argv.indexOf('--' + k); return i < 0 ? '' : process.argv[i + 1] || ''; };
const root = path.join(__dirname, '..'), dir = path.join(root, 'tests'), gdir = argOf('dir') ? path.resolve(argOf('dir')) : path.join(dir, 'golden');
const SAMPLES = argOf('samples') ? Object.fromEntries(argOf('samples').split(',').map(k => [k, k])) : { house: 'house', flat: 'flat', villa: 'villa', modern: 'modern' };
// samples whose issues are taken from every level (the issue of a level other than the first is prefixed with its name); the older
// goldens keep the issues of the open level only
const ALL_LEVELS = ['modern'];
const update = process.argv.includes('--update');

function snapshotRaw() {
  const app0 = fs.readFileSync(path.join(root, 'dist', 'app.js'), 'utf8');
  const app = app0.replace("'use strict';\n", "'use strict';\n" + fs.readFileSync(path.join(dir, 'fixtures', 'sample-legacy.js'), 'utf8') + '\n');
  const body = app.slice(0, app.lastIndexOf('})();'));
  const head = "require('./env.js');const M3=require('./mock3full.js');const uni=global.document.querySelector('THREE');global.THREE=new Proxy({},{get(t,k){return M3[k]||uni[k]}});\n";
  const probe = `setTimeout(()=>{try{window.__legacySample=false;const R={};
    for(const [name,kind] of Object.entries(${JSON.stringify(SAMPLES)})){
      sample(kind);documentState.docVer++;renderSpec();const html=$('#spec').innerHTML;
      let iss=validate().map(i=>({lvl:i.lvl,msg:i.msg}));
      if(${JSON.stringify(ALL_LEVELS)}.includes(kind)){const L=LV(),c=L.cur;for(const lv of L.list.filter(l=>l.id!==c)){switchLevel(lv.id,true);documentState.docVer++;iss=iss.concat(validate().map(i=>({lvl:i.lvl,msg:lv.n+' · '+i.msg})))}switchLevel(c,true);documentState.docVer++}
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

/**
 * Sections of a snapshot keyed by name. A name that repeats (two «Трубы» blocks) is kept apart by its occurrence: the second
 * one is «Трубы #2», so no section is lost to a Map that keeps only the last of the same name.
 */
function sectionsOf(x) {
  const m = new Map(), seen = new Map();
  for (const s of x.spec) {
    const n = (seen.get(s.section) || 0) + 1;
    seen.set(s.section, n);
    m.set(n > 1 ? `${s.section} #${n}` : s.section, s.rows);
  }
  return m;
}

/** Groups items by a key into lists (a key may hold several items: two rows of the same name and unit are both kept). */
function groupBy(list, keyOf) {
  const m = new Map();
  for (const x of list) {
    const k = keyOf(x);
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(x);
  }
  return m;
}

/**
 * The lines of the difference between two snapshots (`a` before, `b` after): every section, every row and every issue; a
 * change of the number of rows or issues shows as added / removed lines, a repeated row or issue is counted each time.
 * @param {{spec:Array, issues:string[]}} a the golden file
 * @param {{spec:Array, issues:string[]}} b the new snapshot
 * @returns {string[]} the lines (empty when nothing differs)
 */
function diff(a, b) {
  const L = [];
  const sa = sectionsOf(a), sb = sectionsOf(b);
  for (const k of new Set([...sa.keys(), ...sb.keys()])) {
    if (!sa.has(k)) { L.push(`  + section "${k}" (${sb.get(k).length} rows)`); continue; }
    if (!sb.has(k)) { L.push(`  - section "${k}" (${sa.get(k).length} rows)`); continue; }
    const ga = groupBy(sa.get(k), r => r.name + '|' + r.u), gb = groupBy(sb.get(k), r => r.name + '|' + r.u);
    for (const key of new Set([...ga.keys(), ...gb.keys()])) {
      const xa = ga.get(key) || [], xb = gb.get(key) || [];
      for (let i = 0; i < Math.max(xa.length, xb.length); i++) {
        const o = xa[i], r = xb[i];
        if (!o) L.push(`  [${k}] + ${r.name}: ${r.q} ${r.u}`);
        else if (!r) L.push(`  [${k}] - ${o.name}: ${o.q} ${o.u}`);
        else if (JSON.stringify(o) !== JSON.stringify(r)) L.push(`  [${k}] ~ ${r.name}: ${o.q} -> ${r.q} ${r.u}` + (o.sum !== r.sum || o.price !== r.price ? ` (price ${o.price}/${o.sum} -> ${r.price}/${r.sum})` : ''));
      }
    }
  }
  const ca = groupBy(a.issues, i => i), cb = groupBy(b.issues, i => i);
  for (const msg of new Set([...ca.keys(), ...cb.keys()])) {
    const na = (ca.get(msg) || []).length, nb = (cb.get(msg) || []).length;
    for (let n = nb; n > na; n--) L.push('  issue + ' + msg);
    for (let n = na; n > nb; n--) L.push('  issue - ' + msg);
  }
  return L;
}

function main() {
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
}

// required by a test (tests/regression/1260-…): only the functions above; run as a script — the comparison
if (require.main === module) main();
module.exports = { diff, normalise, parseSpec, snapshotRaw };
