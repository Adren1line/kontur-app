#!/usr/bin/env node
// Stage 0 audit (read-only): static coupling analysis of src/ -> docs/audit/coupling.md + docs/audit/audit.json
// Run:  node tools/audit.js
// Metrics: (1) block x block import matrix + layer violations, (2) document state S usage, (3) entity `.type`
// dispatch outside the owner block, (4) window/globalThis writes + free identifiers, (5) changed()/pushUndo() calls.
// Everything is heuristic AST analysis (acorn + eslint-scope); see the "Ограничения" section of coupling.md.
'use strict';
const fs = require('fs'), path = require('path');
const acorn = require('acorn'), escope = require('eslint-scope');
const ROOT = path.join(__dirname, '..'), SRC = path.join(ROOT, 'src'), OUT = path.join(ROOT, 'docs', 'audit');
const t0 = Date.now();

// ---------------------------------------------------------------- block mapping
const LAYER = { kernel: 0, geometry: 0, model: 1, commands: 2, view2d: 2, view3d: 2, routing: 2, spec: 2, checks: 2, io: 2, catalog: 2, assembly: 2, mep: 3,
  drafting: 3, building: 3, finishes: 3, furniture: 3, electrical: 3, plumbing: 3, heating: 3, hvac: 3, network: 3, views: 3, shell: 4, agent: 4, samples: 4 };
const DISCIPLINES = new Set(['drafting', 'building', 'finishes', 'furniture', 'electrical', 'plumbing', 'heating', 'hvac', 'network', 'views']);
const ALLOWED_DISC = new Set(['finishes>building', 'furniture>building']);
const FIN_EL = new Set(['finishing', 'finish-path', 'tiles', 'layout-cut', 'layout-view', 'trims', 'floor-cover', 'ceiling-edges']);
const FIN_INT = new Set(['moldings', 'molding-editor', 'curtains', 'mirrors']);
function ruleBlock(rel) { // rel like 'core/xt'
  const p = rel.split('/'), base = p[p.length - 1];
  switch (p[0]) {
    case 'core': return ['env', 'history'].includes(base) ? 'kernel' : ['geom', 'csg', 'mesh', 'loft'].includes(base) ? 'geometry' : 'model';
    case 'commands': return 'commands'; case 'view2d': return 'view2d'; case 'view3d': return 'view3d';
    case 'docs': return base === 'spec' ? 'spec' : base === 'validation' ? 'checks' : 'unmapped';
    case 'io': return 'io'; case 'drafting': return 'drafting';
    case 'elements': return FIN_EL.has(base) ? 'finishes' : 'building';
    case 'interior': return FIN_INT.has(base) ? 'finishes' : 'furniture';
    case 'mep': return ['electrical', 'plumbing', 'heating', 'hvac'].includes(p[1]) && p.length > 2 ? p[1] : 'routing';
    case 'views': case 'sheets': case 'ar': return 'views';
    case 'ui': return 'shell'; case 'agent': return 'agent';
    case 'app': return base === 'boot' ? 'shell' : 'kernel';
    case 'samples': return 'samples';
  }
  return 'unmapped';
}
let inventory = null, blockSource = 'правила из ТЗ (docs/audit/inventory.json не найден)';
try {
  const j = JSON.parse(fs.readFileSync(path.join(OUT, 'inventory.json'), 'utf8'));
  const arr = Array.isArray(j) ? j : (j.modules || j.files || Object.values(j).find(Array.isArray));
  if (arr && arr.length) {
    inventory = new Map();
    for (const m of arr) if (m && m.path && m.block) inventory.set(String(m.path).replace(/^\.?\/?src\//, '').replace(/\.js$/, ''), m.block);
    if (inventory.size) blockSource = 'docs/audit/inventory.json (' + inventory.size + ' модулей)'; else inventory = null;
  }
} catch (e) { /* no inventory */ }
const blockOf = rel => (inventory && inventory.get(rel)) || ruleBlock(rel);
const layerOf = b => (b in LAYER ? LAYER[b] : null);

// ---------------------------------------------------------------- tz types
const TZ = {};
for (const [b, l] of Object.entries({
  building: 'wall door window opening glass slab ceil floorz stair rail roof col beam solid gbody rhatch',
  electrical: 'dev wire track tmod lcalc', plumbing: 'pipe fix', heating: 'rad ufh', hvac: 'duct vshaft hvu ac acl acalc', network: 'net netline wcalc',
  drafting: 'line pline circle arc ellipse spline xline point hatch dim adim rdim text note',
  furniture: 'cab casework kitchen kisland tv', finishes: 'trim molding curtain mirror', views: 'sect node view3 arpt cam' })) for (const t of l.split(' ')) TZ[t] = b;

// ---------------------------------------------------------------- globals set
let BROWSER = new Set();
try { const m = fs.readFileSync(path.join(__dirname, 'imports.js'), 'utf8').match(/const BROWSER=new Set\('([^']*)'/); if (m) BROWSER = new Set(m[1].split(' ')); } catch (e) { /* ignore */ }
const BROWSER_EXTRA = new Set('Intl Function eval Int8Array Int16Array ArrayBuffer WeakSet FormData Headers URLSearchParams Worker XMLHttpRequest WebSocket prompt open print requestIdleCallback getSelection self top parent scrollTo addEventListener removeEventListener dispatchEvent postMessage Audio Option File FileList Node NodeList CustomEvent PointerEvent MouseEvent WheelEvent TouchEvent DOMRect DOMMatrix OffscreenCanvas Intl BigInt64Array Float16Array Atomics SharedArrayBuffer WebAssembly TypeError RangeError SyntaxError ReferenceError EvalError escape unescape decodeURIComponent decodeURI encodeURI isSecureContext visualViewport outerWidth outerHeight scrollX scrollY pageXOffset pageYOffset requestFileSystem showSaveFilePicker showOpenFilePicker Notification IntersectionObserver SVGElement HTMLCanvasElement HTMLInputElement WebGLRenderingContext XMLSerializer Range Selection BroadcastChannel MessageChannel Document Window'.split(' '));

// ---------------------------------------------------------------- parse
const files = [];
(function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (f.endsWith('.js')) files.push(p); } })(SRC);
files.sort();
const rels = files.map(f => path.relative(SRC, f).split(path.sep).join('/').replace(/\.js$/, ''));
const relSet = new Set(rels);
function setParents(n, par, all) {
  n.parent = par; all.push(n);
  for (const k in n) {
    if (k === 'parent' || k === 'loc' || k === 'range') continue;
    const v = n[k];
    if (Array.isArray(v)) { for (const c of v) if (c && typeof c.type === 'string') setParents(c, n, all); }
    else if (v && typeof v.type === 'string') setParents(v, n, all);
  }
}
const mods = files.map((file, i) => {
  const rel = rels[i], code = fs.readFileSync(file, 'utf8');
  const ast = acorn.parse(code, { ecmaVersion: 'latest', sourceType: 'module', locations: true, ranges: true });
  const all = []; setParents(ast, null, all);
  return { file, rel, path: 'src/' + rel + '.js', block: blockOf(rel), code, ast, all, loc: code.split('\n').length };
});
const byRel = new Map(mods.map(m => [m.rel, m]));
const P = m => m.path;
const ln = n => n.loc.start.line;

// ---------------------------------------------------------------- 1. imports
const edges = []; // module-level import declarations
for (const m of mods) {
  m.imports = [];
  for (const n of m.ast.body) {
    if (n.type !== 'ImportDeclaration') continue;
    let to = path.posix.normalize(path.posix.join(path.posix.dirname(m.rel), n.source.value)).replace(/\.js$/, '');
    if (!relSet.has(to)) continue;
    const names = n.specifiers.map(s => s.type === 'ImportSpecifier' ? s.imported.name : s.local.name);
    const e = { from: m.rel, to, fromBlock: m.block, toBlock: byRel.get(to).block, names, line: ln(n) };
    m.imports.push(e); edges.push(e);
  }
}
const blocks = [...new Set(mods.map(m => m.block))].sort((a, b) => (layerOf(a) ?? 9) - (layerOf(b) ?? 9) || a.localeCompare(b));
const matrix = {}; for (const a of blocks) { matrix[a] = {}; for (const b of blocks) matrix[a][b] = 0; }
const modMatrix = {}; // edge counts (import declarations)
for (const e of edges) { matrix[e.fromBlock][e.toBlock] += e.names.length; const k = e.fromBlock + '>' + e.toBlock; modMatrix[k] = (modMatrix[k] || 0) + 1; }
const upward = [], disc = [];
for (const e of edges) {
  if (e.fromBlock === e.toBlock) continue;
  const lf = layerOf(e.fromBlock), lt = layerOf(e.toBlock);
  if (lf != null && lt != null && lt > lf) upward.push({ ...e, kind: 'upward', fromLayer: lf, toLayer: lt });
  else if (DISCIPLINES.has(e.fromBlock) && DISCIPLINES.has(e.toBlock) && !ALLOWED_DISC.has(e.fromBlock + '>' + e.toBlock)) disc.push({ ...e, kind: 'discipline' });
}
// block cycles (Tarjan SCC)
const adj = {}; for (const b of blocks) adj[b] = new Set();
for (const e of edges) if (e.fromBlock !== e.toBlock) adj[e.fromBlock].add(e.toBlock);
const sccs = []; { let idx = 0; const st = [], on = new Set(), ix = {}, low = {};
  const sc = v => { ix[v] = low[v] = idx++; st.push(v); on.add(v);
    for (const w of adj[v]) { if (ix[w] === undefined) { sc(w); low[v] = Math.min(low[v], low[w]); } else if (on.has(w)) low[v] = Math.min(low[v], ix[w]); }
    if (low[v] === ix[v]) { const c = []; let w; do { w = st.pop(); on.delete(w); c.push(w); } while (w !== v); if (c.length > 1) sccs.push(c.sort()); } };
  for (const b of blocks) if (ix[b] === undefined) sc(b); }
const sccOf = new Map(); sccs.forEach((c, i) => c.forEach(b => sccOf.set(b, i)));
const cycleEdges = [], mutualPairs = [];
for (const a of blocks) for (const b of blocks) if (a < b && matrix[a][b] && matrix[b][a]) mutualPairs.push({ a, b, ab: matrix[a][b], ba: matrix[b][a], abEdges: modMatrix[a + '>' + b], baEdges: modMatrix[b + '>' + a] });
for (const e of edges) if (e.fromBlock !== e.toBlock && sccOf.has(e.fromBlock) && sccOf.get(e.fromBlock) === sccOf.get(e.toBlock)) cycleEdges.push(e);
// "wrong direction" edge of a cycle = the one against the layer order (or smaller direction of a mutual pair)
const cycleBack = cycleEdges.filter(e => { const lf = layerOf(e.fromBlock), lt = layerOf(e.toBlock); if (lf != null && lt != null && lf !== lt) return lt > lf; return matrix[e.fromBlock][e.toBlock] <= matrix[e.toBlock][e.fromBlock]; });

// ---------------------------------------------------------------- 2. state S
const MUT = new Set('push pop splice shift unshift sort reverse fill copyWithin add delete clear set'.split(' '));
const sUse = []; // {key,path,kind,module,block,line,direct}
function memberKey(p) { return !p.computed && p.property.type === 'Identifier' ? p.property.name : (p.computed && p.property.type === 'Literal' ? String(p.property.value) : '[]'); }
function isObjectAssign(c) { return c && c.type === 'CallExpression' && c.callee.type === 'MemberExpression' && c.callee.object.type === 'Identifier' && c.callee.object.name === 'Object' && !c.callee.computed && c.callee.property.name === 'assign'; }
function classifyWrite(cur) {
  const p = cur.parent;
  if (!p) return false;
  if (p.type === 'AssignmentExpression' && p.left === cur) return true;
  if (p.type === 'UpdateExpression') return true;
  if (p.type === 'UnaryExpression' && p.operator === 'delete') return true;
  if (p.type === 'ArrayPattern' || (p.type === 'RestElement') || (p.type === 'AssignmentPattern' && p.left === cur)) return true;
  if ((p.type === 'ForInStatement' || p.type === 'ForOfStatement') && p.left === cur) return true;
  if (p.type === 'Property' && p.value === cur && p.parent && p.parent.type === 'ObjectPattern') return true;
  if (p.type === 'CallExpression' && isObjectAssign(p) && p.arguments[0] === cur) return true;
  return false;
}
for (const m of mods) {
  const sm = escope.analyze(m.ast, { ecmaVersion: 2022, sourceType: 'module' }); m.scope = sm;
  const ms = sm.scopes.find(s => s.type === 'module'); m.ms = ms;
  const v = ms.variables.find(x => x.name === 'S' && x.defs[0] && x.defs[0].type === 'ImportBinding' && /core\/document(\.js)?$/.test(x.defs[0].parent.source.value));
  if (!v) continue;
  for (const r of v.references) {
    const id = r.identifier; let cur = id; const keys = [];
    while (cur.parent && cur.parent.type === 'MemberExpression' && cur.parent.object === cur) { keys.push(memberKey(cur.parent)); cur = cur.parent; }
    if (cur.parent && cur.parent.type === 'ChainExpression') cur = cur.parent;
    let write = classifyWrite(cur);
    if (!write && cur.parent && cur.parent.type === 'CallExpression' && cur.parent.callee === cur && keys.length >= 2 && MUT.has(keys[keys.length - 1])) write = true;
    const rec = (key, pth, kind) => sUse.push({ key, path: pth, kind, module: m.rel, block: m.block, line: ln(id), direct: keys.length === 1 });
    if (!keys.length) { // bare S
      const p = id.parent;
      if (p.type === 'VariableDeclarator' && p.init === id && p.id.type === 'ObjectPattern') {
        for (const pr of p.id.properties) { const k = pr.type === 'Property' && !pr.computed && pr.key.type === 'Identifier' ? pr.key.name : '*'; sUse.push({ key: k, path: 'S.' + k, kind: 'r', module: m.rel, block: m.block, line: ln(id), direct: true, via: 'destructuring' }); }
      } else if (p.type === 'CallExpression' && isObjectAssign(p) && p.arguments[0] === id) sUse.push({ key: '*', path: 'S', kind: 'w', module: m.rel, block: m.block, line: ln(id), direct: true, via: 'Object.assign(S)' });
      else sUse.push({ key: '*', path: 'S', kind: p.type === 'AssignmentExpression' && p.left === id ? 'w' : 'r', module: m.rel, block: m.block, line: ln(id), direct: true, via: 'S целиком' });
      continue;
    }
    const isCallee = cur.parent && cur.parent.type === 'CallExpression' && cur.parent.callee === cur && keys.length >= 2;
    const top = keys[0], pth = 'S' + (isCallee ? keys.slice(0, -1) : keys).slice(0, 2).map(k => k === '[]' ? '[]' : '.' + k).join('');
    rec(top, pth, write ? 'w' : 'r');
  }
}
const sKeys = {};
for (const u of sUse) {
  const k = sKeys[u.key] || (sKeys[u.key] = { key: u.key, writers: {}, readers: {}, writeSites: [], reads: 0, writes: 0, paths: {} });
  const bucket = u.kind === 'w' ? k.writers : k.readers;
  const bm = bucket[u.block] || (bucket[u.block] = {}); bm[u.module] = (bm[u.module] || 0) + 1;
  if (u.kind === 'w') { k.writes++; k.writeSites.push({ module: u.module, block: u.block, line: u.line, path: u.path }); } else k.reads++;
  const pk = k.paths[u.path] || (k.paths[u.path] = { r: 0, w: 0 }); pk[u.kind]++;
}
const sKeyList = Object.values(sKeys).sort((a, b) => (b.writes + b.reads) - (a.writes + a.reads));
const sMulti = sKeyList.filter(k => Object.keys(k.writers).length > 1);

// ---------------------------------------------------------------- 3. type dispatch
// XT registrations
const xtReg = {}, xtDynamic = [];
function regXT(type, m, line) { (xtReg[type] || (xtReg[type] = [])).push({ module: m.rel, block: m.block, line }); }
for (const m of mods) for (const n of m.all) {
  if (n.type === 'AssignmentExpression' && n.left.type === 'MemberExpression' && n.left.object.type === 'Identifier' && n.left.object.name === 'XT') {
    const k = memberKey(n.left); if (k === '[]') xtDynamic.push({ module: m.rel, line: ln(n) }); else regXT(k, m, ln(n));
  } else if (isObjectAssign(n) && n.arguments[0] && n.arguments[0].type === 'Identifier' && n.arguments[0].name === 'XT') {
    for (const a of n.arguments.slice(1)) if (a.type === 'ObjectExpression') for (const pr of a.properties) if (pr.type === 'Property' && !pr.computed) regXT(pr.key.name || String(pr.key.value), m, ln(n)); else xtDynamic.push({ module: m.rel, line: ln(n) });
  }
}
const isTypeAccess = n => { if (n && n.type === 'ChainExpression') n = n.expression; return !!n && n.type === 'MemberExpression' && ((!n.computed && n.property.type === 'Identifier' && n.property.name === 'type') || (n.computed && n.property.type === 'Literal' && n.property.value === 'type')); };
const strLit = n => n && n.type === 'Literal' && typeof n.value === 'string' ? n.value : null;
const tHits = []; let switchCount = 0;
for (const m of mods) for (const n of m.all) {
  if (n.type === 'SwitchStatement' && isTypeAccess(n.discriminant)) {
    switchCount++;
    for (const c of n.cases) { const s = c.test && strLit(c.test); if (s != null) tHits.push({ type: s, kind: 'switch', module: m.rel, block: m.block, line: ln(c.test) }); }
  } else if (n.type === 'BinaryExpression' && ['===', '!==', '==', '!='].includes(n.operator)) {
    let s = null; if (isTypeAccess(n.left)) s = strLit(n.right); else if (isTypeAccess(n.right)) s = strLit(n.left);
    if (s != null) tHits.push({ type: s, kind: 'cmp', module: m.rel, block: m.block, line: ln(n) });
  } else if (n.type === 'CallExpression' && n.callee.type === 'MemberExpression' && !n.callee.computed && n.callee.property.name === 'includes' && n.callee.object.type === 'ArrayExpression' && n.arguments.length && isTypeAccess(n.arguments[0])) {
    for (const el of n.callee.object.elements) { const s = strLit(el); if (s != null) tHits.push({ type: s, kind: 'includes', module: m.rel, block: m.block, line: ln(n) }); }
  }
}
// owners
const ownerInfo = {};
const allTypeNames = new Set([...Object.keys(TZ), ...Object.keys(xtReg)]);
for (const t of allTypeNames) {
  const reg = xtReg[t] || [], regBlocks = [...new Set(reg.map(r => r.block))];
  let owner = null, src = null;
  if (reg.length) { owner = regBlocks.includes(TZ[t]) ? TZ[t] : regBlocks[0]; src = 'XT'; } else if (TZ[t]) { owner = TZ[t]; src = 'ТЗ'; }
  ownerInfo[t] = { type: t, owner, source: src, xtBlocks: regBlocks, tzBlock: TZ[t] || null, mismatch: !!(reg.length && TZ[t] && !regBlocks.includes(TZ[t])), multiBlock: regBlocks.length > 1, xtSites: reg.slice(0, 3) };
}
for (const h of tHits) { const o = ownerInfo[h.type]; h.owner = o ? o.owner : null; h.outside = !!(h.owner && h.owner !== h.block); }
const attributed = tHits.filter(h => h.owner), strictHits = attributed.filter(h => h.kind !== 'includes');
const typeStats = {};
for (const h of attributed) {
  const s = typeStats[h.type] || (typeStats[h.type] = { type: h.type, owner: h.owner, total: 0, outside: 0, inside: 0, outsideModules: new Set(), outsideBlocks: {} });
  s.total++; if (h.outside) { s.outside++; s.outsideModules.add(h.module); s.outsideBlocks[h.block] = (s.outsideBlocks[h.block] || 0) + 1; } else s.inside++;
}
const typeList = Object.values(typeStats).map(s => ({ ...s, outsideModules: s.outsideModules.size })).sort((a, b) => b.outside - a.outside);
const modT = {};
for (const h of attributed) if (h.outside) {
  const s = modT[h.module] || (modT[h.module] = { module: h.module, block: h.block, outside: 0, strict: 0, includes: 0, types: {}, firstLine: h.line, lines: [] });
  s.outside++; if (h.kind === 'includes') s.includes++; else s.strict++; s.types[h.type] = (s.types[h.type] || 0) + 1; if (s.lines.length < 3) s.lines.push(h.line); s.firstLine = Math.min(s.firstLine, h.line);
}
const modTList = Object.values(modT).sort((a, b) => b.outside - a.outside || a.module.localeCompare(b.module));
const unattributed = {}; for (const h of tHits) if (!h.owner) unattributed[h.type] = (unattributed[h.type] || 0) + 1;
const noXT = Object.keys(TZ).filter(t => !xtReg[t]);
const outsideStrict = strictHits.filter(h => h.outside);

// ---------------------------------------------------------------- 4. globals / window
const winWrites = [], winReads = {}, freeIds = [], implicitOwn = [];
const declOwner = new Map();
for (const m of mods) for (const v of m.ms.variables) { const d = v.defs[0]; if (d && d.type !== 'ImportBinding') declOwner.set(v.name, m); }
const isWin = n => n.type === 'Identifier' && (n.name === 'window' || n.name === 'globalThis');
for (const m of mods) {
  for (const n of m.all) {
    if (n.type === 'MemberExpression' && isWin(n.object)) {
      const key = memberKey(n); let w = classifyWrite(n); const p = n.parent;
      if (w) winWrites.push({ name: key, module: m.rel, block: m.block, line: ln(n), obj: n.object.name });
      else (winReads[key] || (winReads[key] = {}))[m.rel] = (winReads[key][m.rel] || 0) + 1;
    } else if (n.type === 'CallExpression' && n.callee.type === 'MemberExpression' && n.callee.object.type === 'Identifier' && n.callee.object.name === 'Object' && ['assign', 'defineProperty', 'defineProperties'].includes(n.callee.property.name) && n.arguments[0] && isWin(n.arguments[0])) {
      let names = ['*']; if (n.callee.property.name === 'defineProperty' && strLit(n.arguments[1])) names = [strLit(n.arguments[1])];
      else if (n.arguments[1] && n.arguments[1].type === 'ObjectExpression') names = n.arguments[1].properties.map(pr => pr.key && (pr.key.name || String(pr.key.value)) || '*');
      for (const nm of names) winWrites.push({ name: nm, module: m.rel, block: m.block, line: ln(n), obj: n.arguments[0].name, via: 'Object.' + n.callee.property.name });
    }
  }
  const seen = new Set();
  for (const r of m.ms.through) {
    const nm = r.identifier.name; if (BROWSER.has(nm) || BROWSER_EXTRA.has(nm)) continue;
    const key = nm; if (seen.has(key)) continue; seen.add(key);
    const o = declOwner.get(nm);
    (o ? implicitOwn : freeIds).push({ name: nm, module: m.rel, block: m.block, line: ln(r.identifier), declaredIn: o ? o.rel : null });
  }
}
const winWriteNames = new Set(winWrites.map(w => w.name));
const winCross = []; for (const nm of winWriteNames) { const rd = winReads[nm]; if (rd) { const wm = new Set(winWrites.filter(w => w.name === nm).map(w => w.module)); const readers = Object.keys(rd).filter(x => !wm.has(x)); if (readers.length) winCross.push({ name: nm, writers: [...wm], readers }); } }

// ---------------------------------------------------------------- 5. changed / pushUndo
const txNames = ['changed', 'pushUndo']; const tx = { changed: {}, pushUndo: {}, refs: { changed: 0, pushUndo: 0 } }, txMod = {};
const txDef = {};
for (const m of mods) for (const n of m.all) {
  if (n.type === 'FunctionDeclaration' && n.id && txNames.includes(n.id.name) && n.parent.type !== 'FunctionDeclaration' && (n.parent.type === 'Program' || n.parent.type === 'ExportNamedDeclaration')) txDef[n.id.name] = m.rel;
  if (n.type === 'CallExpression' && n.callee.type === 'Identifier' && txNames.includes(n.callee.name)) {
    const nm = n.callee.name; tx[nm][m.block] = (tx[nm][m.block] || 0) + 1;
    const s = txMod[m.rel] || (txMod[m.rel] = { module: m.rel, block: m.block, changed: 0, pushUndo: 0 }); s[nm]++;
  } else if (n.type === 'Identifier' && txNames.includes(n.name) && !(n.parent.type === 'CallExpression' && n.parent.callee === n) && !(n.parent.type === 'ImportSpecifier') && !(n.parent.type === 'FunctionDeclaration' && n.parent.id === n) && !(n.parent.type === 'MemberExpression' && n.parent.property === n && !n.parent.computed)) tx.refs[n.name]++;
}
const sum = o => Object.values(o).reduce((a, b) => a + b, 0);
const txTotal = { changed: sum(tx.changed), pushUndo: sum(tx.pushUndo) };
const txModList = Object.values(txMod).sort((a, b) => (b.changed + b.pushUndo) - (a.changed + a.pushUndo));

// ---------------------------------------------------------------- metrics
const metrics = {
  modules: mods.length, blocks: blocks.length, importDeclarations: edges.length, importedNames: sum(edges.map(e => e.names.length)),
  crossBlockImports: edges.filter(e => e.fromBlock !== e.toBlock).length,
  upwardImports: upward.length, upwardImportedNames: sum(upward.map(e => e.names.length)),
  disciplineImports: disc.length, disciplineImportedNames: sum(disc.map(e => e.names.length)),
  blockCycles: sccs.length, blocksInCycles: sccs.reduce((a, c) => a + c.length, 0), mutualBlockPairs: mutualPairs.length,
  sAccesses: sUse.length, sWrites: sUse.filter(u => u.kind === 'w').length, sKeys: sKeyList.length, sKeysMultiWriter: sMulti.length,
  typeChecksTotal: tHits.length, typeChecksAttributed: attributed.length, typeChecksStrict: strictHits.length, typeSwitches: switchCount,
  typeChecksOutsideOwner: attributed.filter(h => h.outside).length, typeChecksOutsideOwnerStrict: outsideStrict.length,
  modulesWithOutsideTypeChecks: modTList.length, typesWithoutXT: noXT.length,
  windowWrites: winWrites.length, windowWriteNames: winWriteNames.size, freeIdentifiers: freeIds.length, undeclaredButDeclaredElsewhere: implicitOwn.length,
  changedCalls: txTotal.changed, pushUndoCalls: txTotal.pushUndo
};

// ---------------------------------------------------------------- json
const jsonOut = {
  generated: new Date().toISOString(), blockSource, layers: LAYER, metrics,
  modules: mods.map(m => ({ path: m.path, block: m.block, layer: layerOf(m.block), loc: m.loc, imports: m.imports.map(e => ({ to: 'src/' + e.to + '.js', toBlock: e.toBlock, names: e.names, line: e.line })) })),
  matrix: { blocks, namesCount: matrix, importDeclarations: modMatrix },
  violations: {
    upward: upward.map(e => ({ file: 'src/' + e.from + '.js', line: e.line, from: e.fromBlock, to: e.toBlock, target: 'src/' + e.to + '.js', names: e.names })),
    discipline: disc.map(e => ({ file: 'src/' + e.from + '.js', line: e.line, from: e.fromBlock, to: e.toBlock, target: 'src/' + e.to + '.js', names: e.names })),
    cycles: { sccs, mutualPairs, backEdges: cycleBack.map(e => ({ file: 'src/' + e.from + '.js', line: e.line, from: e.fromBlock, to: e.toBlock, names: e.names })) }
  },
  stateS: { keys: sKeyList, multiWriterKeys: sMulti.map(k => k.key), uses: sUse },
  types: { owners: ownerInfo, xtDynamicRegistrations: xtDynamic, typesWithoutXT: noXT, perType: typeList, perModule: modTList, hits: tHits, unattributedLiterals: unattributed, switches: switchCount },
  globals: { windowWrites: winWrites, windowCrossReads: winCross, freeIdentifiers: freeIds, declaredElsewhereNotImported: implicitOwn },
  tx: { changed: tx.changed, pushUndo: tx.pushUndo, nonCallReferences: tx.refs, defined: txDef, perModule: txModList }
};
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'audit.json'), JSON.stringify(jsonOut, (k, v) => v instanceof Set ? [...v] : v, 1));

// ---------------------------------------------------------------- markdown
const L = []; const w = s => L.push(s === undefined ? '' : s);
const loc = (rel, line) => `\`src/${rel}.js:${line}\``;
const esc = s => String(s).replace(/\|/g, '\\|');
const tbl = (head, rows) => { w('| ' + head.join(' | ') + ' |'); w('|' + head.map(() => '---').join('|') + '|'); for (const r of rows) w('| ' + r.map(esc).join(' | ') + ' |'); w(); };
const nm = (names, n = 6) => names.slice(0, n).join(', ') + (names.length > n ? ` … (+${names.length - n})` : '');
const top = (arr, n) => arr.slice(0, n);

w('# Аудит связности «Контур» (Этап 0)'); w();
w(`Сгенерировано \`node tools/audit.js\` (${((Date.now() - t0) / 1000).toFixed(1)} с). Источник блоков: ${blockSource}. Статический анализ acorn + eslint-scope, ${mods.length} модулей. Данные: \`docs/audit/audit.json\`.`); w();
w('## Сводка (базовые метрики для критериев приёмки)'); w();
tbl(['Метрика', 'Значение'], [
  ['Модулей / блоков', `${metrics.modules} / ${metrics.blocks}`],
  ['Объявлений import (всего / между разными блоками)', `${metrics.importDeclarations} / ${metrics.crossBlockImports}`],
  ['1a. Импорты из более высокого слоя (объявлений / имён)', `${metrics.upwardImports} / ${metrics.upwardImportedNames}`],
  ['1b. Импорты между дисциплинами слоя 3 вне исключений (объявлений / имён)', `${metrics.disciplineImports} / ${metrics.disciplineImportedNames}`],
  ['1c. Циклы между блоками (сильносвязные компоненты / блоков в них / взаимных пар)', `${metrics.blockCycles} / ${metrics.blocksInCycles} / ${metrics.mutualBlockPairs}`],
  ['2. Обращений к S (всего / записей)', `${metrics.sAccesses} / ${metrics.sWrites}`],
  ['2. Ключей S (всего / с записью из >1 блока — нарушения)', `${metrics.sKeys} / ${metrics.sKeysMultiWriter}`],
  ['3. Проверок X.type с литералом (всего / атрибутировано владельцу)', `${metrics.typeChecksTotal} / ${metrics.typeChecksAttributed}`],
  ['3. из них switch(X.type) (количество switch)', `${metrics.typeSwitches}`],
  ['3. Проверки типа вне блока-владельца (все виды / только switch и ===, !==, ==)', `${metrics.typeChecksOutsideOwner} / ${metrics.typeChecksOutsideOwnerStrict}`],
  ['3. Модулей с проверками чужих типов', `${metrics.modulesWithOutsideTypeChecks}`],
  ['3. Встроенных типов из таблицы ТЗ без записи в XT', `${metrics.typesWithoutXT} из ${Object.keys(TZ).length}`],
  ['4. Записи в window/globalThis (всего / различных имён)', `${metrics.windowWrites} / ${metrics.windowWriteNames}`],
  ['4. Свободные идентификаторы (не объявлены, не импортированы, не браузерные)', `${metrics.freeIdentifiers}`],
  ['4. Идентификаторы, объявленные в другом модуле, но не импортированные', `${metrics.undeclaredButDeclaredElsewhere}`],
  ['5. Вызовы changed() / pushUndo()', `${metrics.changedCalls} / ${metrics.pushUndoCalls}`]
]);

w('### Топ-10 нарушений по видам'); w();
w('**1a. Импорт из более высокого слоя** (по числу импортируемых имён)'); w();
tbl(['#', 'Место', 'Блоки (слой)', 'Откуда импорт', 'Имена'], top([...upward].sort((a, b) => b.names.length - a.names.length), 10).map((e, i) => [i + 1, loc(e.from, e.line), `${e.fromBlock}(${e.fromLayer}) → ${e.toBlock}(${e.toLayer})`, `src/${e.to}.js`, nm(e.names, 5)]));
w('**1b. Импорт между дисциплинами слоя 3**'); w();
tbl(['#', 'Место', 'Блоки', 'Откуда импорт', 'Имена'], top([...disc].sort((a, b) => b.names.length - a.names.length), 10).map((e, i) => [i + 1, loc(e.from, e.line), `${e.fromBlock} → ${e.toBlock}`, `src/${e.to}.js`, nm(e.names, 5)]));
w('**1c. Циклы между блоками** (взаимные пары A↔B по суммарному числу имён; все блоки лежат в одной сильносвязной компоненте)'); w();
tbl(['#', 'Пара', 'A→B / B→A (имён)', 'Пример A→B', 'Пример B→A'], top([...mutualPairs].sort((x, y) => (y.ab + y.ba) - (x.ab + x.ba)), 10).map((p, i) => {
  const ex = (a, b) => { const e = edges.find(x => x.fromBlock === a && x.toBlock === b); return e ? loc(e.from, e.line) : ''; };
  return [i + 1, `${p.a} ↔ ${p.b}`, `${p.ab} / ${p.ba}`, ex(p.a, p.b), ex(p.b, p.a)]; }));
w('**2. Ключи S с записью из нескольких блоков**'); w();
tbl(['#', 'Ключ', 'Блоки-писатели', 'Примеры (файл:строка)'], top(sMulti.sort((a, b) => Object.keys(b.writers).length - Object.keys(a.writers).length || b.writes - a.writes), 10).map((k, i) => {
  const ex = []; const seenB = new Set(); for (const s of k.writeSites) if (!seenB.has(s.block)) { seenB.add(s.block); ex.push(loc(s.module, s.line)); }
  return [i + 1, 'S.' + k.key, Object.keys(k.writers).map(b => `${b}(${sum(k.writers[b])})`).join(', '), ex.slice(0, 4).join(' ')]; }));
w('**3. Проверки типа вне владельца** (топ-10 модулей; полный топ-30 ниже)'); w();
tbl(['#', 'Модуль:строка', 'Блок', 'Проверок', 'Чужие типы'], top(modTList, 10).map((s, i) => [i + 1, loc(s.module, s.firstLine), s.block, s.outside, nm(Object.entries(s.types).sort((a, b) => b[1] - a[1]).map(([t, c]) => `${t}×${c}`), 5)]));
w('**4. Записи в window/globalThis**'); w();
tbl(['#', 'Место', 'Имя'], top(winWrites, 10).map((x, i) => [i + 1, loc(x.module, x.line), `${x.obj}.${x.name}` + (x.via ? ` (${x.via})` : '')]));
if (!winWrites.length) w('_записей нет_'), w();
w('**4. Свободные идентификаторы**'); w();
if (freeIds.length) tbl(['#', 'Место', 'Имя'], top(freeIds, 10).map((x, i) => [i + 1, loc(x.module, x.line), x.name])); else { w('_нет_'); w(); }
w('**5. Модули с наибольшим числом changed()/pushUndo()**'); w();
tbl(['#', 'Модуль', 'Блок', 'changed()', 'pushUndo()'], top(txModList, 10).map((s, i) => [i + 1, `\`src/${s.module}.js\``, s.block, s.changed, s.pushUndo]));

// ---- section 1
w('## 1. Граф импортов между блоками'); w();
w('Слои: 0 kernel, geometry; 1 model; 2 commands, view2d, view3d, routing, spec, checks, io, catalog; 3 drafting, building, finishes, furniture, electrical, plumbing, heating, hvac, views; 4 shell, agent, samples. Разрешённые исключения слоя 3: finishes→building, furniture→building (views→сервисы разрешено автоматически, т.к. сервисы — слой 2).'); w();
w('Блоки и число модулей: ' + blocks.map(b => `${b} (L${layerOf(b) ?? '?'}): ${mods.filter(m => m.block === b).length}`).join('; ') + '.'); w();
w('### Матрица блок × блок (число импортируемых имён; строка — кто импортирует, столбец — откуда)'); w();
{ const cols = blocks.filter(b => blocks.some(a => a !== b && matrix[a][b]) || true);
  w('| from \\ to | ' + cols.join(' | ') + ' |'); w('|---|' + cols.map(() => '---:').join('|') + '|');
  for (const a of blocks) w(`| **${a}** | ` + cols.map(b => a === b ? `_${matrix[a][b] || ''}_` : (matrix[a][b] ? (layerOf(b) > layerOf(a) ? `**${matrix[a][b]}!**` : String(matrix[a][b])) : '')).join(' | ') + ' |');
  w(); w('Курсив на диагонали — внутри блока; **N!** — импорт из более высокого слоя.'); w(); }
w('### Нарушения по парам блоков'); w();
{ const pairs = {};
  for (const e of upward) { const k = e.fromBlock + ' → ' + e.toBlock; (pairs[k] || (pairs[k] = { k, kind: 'выше слоем', decl: 0, names: 0 })); pairs[k].decl++; pairs[k].names += e.names.length; }
  for (const e of disc) { const k = e.fromBlock + ' → ' + e.toBlock; (pairs[k] || (pairs[k] = { k, kind: 'дисциплина↔дисциплина', decl: 0, names: 0 })); pairs[k].decl++; pairs[k].names += e.names.length; }
  tbl(['Пара', 'Вид', 'Импортов', 'Имён'], Object.values(pairs).sort((a, b) => b.names - a.names).map(p => [p.k, p.kind, p.decl, p.names])); }
w('### Циклы между блоками'); w();
if (sccs.length) { for (const c of sccs) w(`- Сильносвязная компонента из ${c.length} блоков: ${c.join(', ')}`); w(); w('Взаимные пары (A→B и B→A одновременно):'); w();
  tbl(['Пара', 'A→B (имён/импортов)', 'B→A (имён/импортов)'], mutualPairs.sort((x, y) => (y.ab + y.ba) - (x.ab + x.ba)).map(p => [`${p.a} ↔ ${p.b}`, `${p.ab}/${p.abEdges}`, `${p.ba}/${p.baEdges}`])); } else { w('Циклов нет.'); w(); }
w('Полный список импортов-нарушений с файл:строка — в `audit.json` → `violations`.'); w();

// ---- section 2
w('## 2. Состояние документа S'); w();
w(`Учтены все обращения \`S.…\` в модулях, где \`S\` импортирован из core/document.js (${sUse.length} обращений). Запись = цель присваивания, ++/--, delete, деструктурирующее присваивание, мутирующий вызов (${[...MUT].join(', ')}) на цепочке \`S.key…\`, первый аргумент \`Object.assign\`. Ключ — первый уровень (\`S.vent.systems\` → \`vent\`); 2-й уровень — в \`audit.json\`.`); w();
tbl(['Ключ S', 'Чтений', 'Записей', 'Пишут (блок: модулей/обращений)', 'Читают (блоки)', 'Нарушение'], sKeyList.map(k => {
  const wr = Object.entries(k.writers).map(([b, mm]) => `${b}: ${Object.keys(mm).length}/${sum(mm)}`).join('; ') || '—';
  const rd = Object.entries(k.readers).map(([b, mm]) => `${b} ${sum(mm)}`).join(', ') || '—';
  return ['S.' + k.key, k.reads, k.writes, wr, rd, Object.keys(k.writers).length > 1 ? 'да (' + Object.keys(k.writers).length + ' блока)' : '']; }));
w('### Ключи, в которые пишут несколько блоков'); w();
for (const k of sMulti) { w(`**S.${k.key}**`); for (const [b, mm] of Object.entries(k.writers)) w(`- ${b}: ` + Object.entries(mm).map(([m, c]) => `${m} (${c})`).join(', ')); w(); }
if (!sMulti.length) { w('_нет_'); w(); }
w('### Подключи 2-го уровня (S.a.b: чтений/записей), для ключей с несколькими писателями'); w();
for (const k of sMulti) { w(`- S.${k.key}: ` + Object.entries(k.paths).sort((a, b) => (b[1].r + b[1].w) - (a[1].r + a[1].w)).slice(0, 12).map(([p, c]) => `${p} ${c.r}/${c.w}`).join(', ')); } w();

// ---- section 3
w('## 3. Диспетчеризация по типу вне владельца'); w();
w(`Найдено ${tHits.length} проверок литерала типа (${metrics.typeSwitches} switch(X.type), остальное — сравнения и \`['a','b'].includes(X.type)\`); владелец определён для ${attributed.length}. Владелец = блок модуля, регистрирующего \`XT.<тип> =\`; если записи в XT нет — по таблице ТЗ. «Вне владельца» = блок модуля с проверкой ≠ блок владельца (исключения finishes/furniture→building здесь **не** применяются).`); w();
w(`Встроенные типы из таблицы ТЗ **без записи в XT** (${noXT.length}): ${noXT.join(', ')}.`); w();
const mism = Object.values(ownerInfo).filter(o => o.mismatch);
if (mism.length) { w('Типы, чей XT-регистратор лежит не в блоке из таблицы ТЗ (владелец взят по XT):'); w(); tbl(['Тип', 'Блок по ТЗ', 'Блок регистрации XT', 'Где'], mism.map(o => [o.type, o.tzBlock, o.xtBlocks.join(', '), o.xtSites.map(s => `${s.module}:${s.line}`).join(' ')])); }
const noTZ = Object.values(ownerInfo).filter(o => o.xtBlocks.length && !o.tzBlock);
if (noTZ.length) { w(`Типы, зарегистрированные в XT, но отсутствующие в таблице ТЗ (${noTZ.length}): ` + noTZ.map(o => `${o.type}→${o.owner}`).join(', ') + '.'); w(); }
if (xtDynamic.length) { w(`Динамические регистрации XT[...] (не учтены как владельцы): ${xtDynamic.map(d => d.module + ':' + d.line).join(', ')}.`); w(); }
w('### По типам (топ по числу проверок вне владельца)'); w();
tbl(['Тип', 'Владелец', 'Всего', 'Вне владельца', 'В своём блоке', 'Модулей вне', 'Блоки-нарушители'], typeList.map(s => [s.type, s.owner, s.total, s.outside, s.inside, s.outsideModules, Object.entries(s.outsideBlocks).sort((a, b) => b[1] - a[1]).map(([b, c]) => `${b}×${c}`).join(', ')]));
w('### 30 худших модулей'); w();
tbl(['#', 'Модуль', 'Блок', 'Вне владельца', 'из них includes', 'Типы', 'Строки'], top(modTList, 30).map((s, i) => [i + 1, `\`src/${s.module}.js\``, s.block, s.outside, s.includes, nm(Object.entries(s.types).sort((a, b) => b[1] - a[1]).map(([t, c]) => `${t}×${c}`), 6), s.lines.join(', ')]));
w('### Литералы без владельца (не entity-типы или не в таблице; не учтены)'); w();
w(Object.entries(unattributed).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([t, c]) => `\`${t}\`×${c}`).join(', ') || '_нет_'); w();

// ---- section 4
w('## 4. Глобальные имена и window'); w();
w('### Записи в window/globalThis'); w();
if (winWrites.length) tbl(['Имя', 'Место', 'Способ'], winWrites.map(x => [`${x.obj}.${x.name}`, loc(x.module, x.line), x.via || 'присваивание'])); else { w('_нет_'); w(); }
if (winCross.length) { w('Имена, записанные в window и прочитанные в других модулях:'); w(); tbl(['Имя', 'Пишет', 'Читают'], winCross.map(c => [c.name, c.writers.join(', '), c.readers.join(', ')])); }
w('### Свободные идентификаторы'); w();
w('Имя, на которое нет декларации в модуле или импорта и которого нет в списке BROWSER из tools/imports.js (+ небольшой список стандартных DOM/JS-глобалов, добавленный в audit.js).'); w();
if (freeIds.length) tbl(['Имя', 'Модуль:строка (первое использование)'], freeIds.map(x => [x.name, loc(x.module, x.line)])); else { w('_нет_'); w(); }
if (implicitOwn.length) { w('Объявлены как top-level в другом модуле, но не импортированы (неявная связь через общий глобальный scope):'); w(); tbl(['Имя', 'Использует', 'Объявлено в'], implicitOwn.map(x => [x.name, loc(x.module, x.line), `src/${x.declaredIn}.js`])); }

// ---- section 5
w('## 5. changed() / pushUndo()'); w();
w(`Определены в: changed — \`src/${txDef.changed}.js\`, pushUndo — \`src/${txDef.pushUndo}.js\`. Не-вызовные ссылки (передача как callback): changed ${tx.refs.changed}, pushUndo ${tx.refs.pushUndo}.`); w();
{ const bs = [...new Set([...Object.keys(tx.changed), ...Object.keys(tx.pushUndo)])].sort((a, b) => ((tx.changed[b] || 0) + (tx.pushUndo[b] || 0)) - ((tx.changed[a] || 0) + (tx.pushUndo[a] || 0)));
  tbl(['Блок', 'changed()', 'pushUndo()', 'Итого'], [...bs.map(b => [b, tx.changed[b] || 0, tx.pushUndo[b] || 0, (tx.changed[b] || 0) + (tx.pushUndo[b] || 0)]), ['**всего**', txTotal.changed, txTotal.pushUndo, txTotal.changed + txTotal.pushUndo]]); }
w('Топ-30 модулей:'); w();
tbl(['Модуль', 'Блок', 'changed()', 'pushUndo()'], top(txModList, 30).map(s => [`\`src/${s.module}.js\``, s.block, s.changed, s.pushUndo]));

// ---- limitations
w('## Ограничения и возможные ложные срабатывания (метрики эвристические)'); w();
[
  'Граф импортов берётся из объявлений import; tools/imports.js генерирует их из фактического использования, поэтому «импорт» = реальное использование имени, но не различает вызов во время загрузки и из обработчика.',
  'Блок модуля берётся из docs/audit/inventory.json, если он есть (иначе по правилам из ТЗ); модули вне правил попадают в `unmapped`. Слой блока задан таблицей LAYER в audit.js; блоки, которых в ней нет, из проверки слоёв исключаются. Расположение модулей в блоках (например app/migrate.js в kernel) определяет и число «восходящих» импортов — часть из них артефакт предложенной карты.',
  'S: учитываются только прямые цепочки `S.key…`. Пропускаются алиасы (`const ents = S.ents; ents.push(…)`), передача `S.key` в функции, которые её мутируют, и изменения самих элементов (`S.ents.find(…).x = 1`, `e.x = …`) — они не считаются записью в S. Деструктурирование `const {a} = S` считается чтением. Вызов `S` целиком (JSON.stringify(S)) записан в ключ `*`. Мутирующий вызов определяется по имени метода (set/add/delete/clear/sort… — возможны ложные записи для `.set()` на не-коллекциях).',
  'Проверки типа: ищется любое `X.type` (в том числе события DOM, токены, узлы AST и т. п.), но учитываются только литералы с известным владельцем; `ev.type==="line"` на неэлементе даст ложное срабатывание, если литерал совпадёт с именем типа. Не ловятся `const {type} = e`, `switch(t)` после `const t = e.type`, сравнения через переменные/константы, `typeOf(e) === …`, `e.type.startsWith(…)`. Массивы `.includes(X.type)` считаются отдельно (колонка includes); в «строгую» метрику не входят.',
  'Владелец типа — блок XT-регистратора; для типов, зарегистрированных не там, где по ТЗ, это может отличаться от целевой архитектуры (см. список расхождений). Исключения «finishes/furniture→building» в подсчёте типов не применяются, поэтому часть «нарушений» формально допустима. Регистрации `XT.x.sub =` (вложенные) и динамические `XT[t] =` игнорируются.',
  'Свободные идентификаторы: из through-ссылок escope; зависит от списка BROWSER (дополнен стандартными глобалами). Чтение `window.x` считается только при явном `window.`/`globalThis.`.',
  'changed()/pushUndo(): считаются только прямые вызовы по имени; вызовы через алиас, `window.changed()` и методы не учитываются.'
].forEach(s => w('- ' + s)); w();
fs.writeFileSync(path.join(OUT, 'coupling.md'), L.join('\n'));
console.log(`audit: ${mods.length} modules, ${(Date.now() - t0) / 1000}s -> docs/audit/coupling.md, audit.json`);
console.log(JSON.stringify(metrics));
