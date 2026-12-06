// Общий разбор src/ для tools/boundaries.js и tools/block-docs.js: манифесты блоков, граф импортов,
// экспорты модулей, обращения к S, проверки литерала типа. Парсинг и правила записи — как в tools/audit.js,
// но блок модуля берётся из src/blocks/<имя>/block.json (files), а не из inventory.json / правил по папкам.
// Код программы не меняет. Зависимости: acorn, eslint-scope.
'use strict';
const fs = require('fs'), path = require('path');
const acorn = require('acorn'), escope = require('eslint-scope');
const { indexBlockOf, parseIndex } = require('./reexports.js');
const ROOT = path.resolve(__dirname, '..', '..'), SRC = path.join(ROOT, 'src'), BLOCKS_DIR = path.join(SRC, 'blocks');

/** Порядок слоёв: 0 < 1 < 2 < 3a < 3b < 4 < 5. */
const LAYER_RANK = { '0': 0, '1': 1, '2': 2, '3a': 3, '3b': 4, '4': 5, '5': 6 };
const rankOf = layer => (String(layer) in LAYER_RANK ? LAYER_RANK[String(layer)] : null);

const MUT = new Set('push pop splice shift unshift sort reverse fill copyWithin add delete clear set'.split(' '));

function loadManifests() {
  const list = [], problems = [];
  if (!fs.existsSync(BLOCKS_DIR)) return { list, problems: ['нет каталога src/blocks'] };
  for (const dirName of fs.readdirSync(BLOCKS_DIR).sort()) {
    const dir = path.join(BLOCKS_DIR, dirName);
    if (!fs.statSync(dir).isDirectory()) continue;
    const file = path.join(dir, 'block.json');
    if (!fs.existsSync(file)) { problems.push(`${dirName}: нет block.json`); continue; }
    let m;
    try { m = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { problems.push(`${dirName}/block.json: ошибка JSON (${e.message})`); continue; }
    if (m.name !== dirName) problems.push(`${dirName}/block.json: name "${m.name}" не совпадает с каталогом`);
    list.push(m);
  }
  return { list, problems };
}

function walkJs(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walkJs(full, out);
    else if (ent.isFile() && ent.name.endsWith('.js')) out.push(full);
  }
  return out;
}

function setParents(n, par, all) {
  n.parent = par; all.push(n);
  for (const k in n) {
    if (k === 'parent' || k === 'loc' || k === 'range') continue;
    const v = n[k];
    if (Array.isArray(v)) { for (const c of v) if (c && typeof c.type === 'string') setParents(c, n, all); }
    else if (v && typeof v.type === 'string') setParents(v, n, all);
  }
}
const memberKey = p => (!p.computed && p.property.type === 'Identifier' ? p.property.name : (p.computed && p.property.type === 'Literal' ? String(p.property.value) : '[]'));
const isObjectAssign = c => !!c && c.type === 'CallExpression' && c.callee.type === 'MemberExpression' && c.callee.object.type === 'Identifier' && c.callee.object.name === 'Object' && !c.callee.computed && c.callee.property.name === 'assign';
function classifyWrite(cur) {
  const p = cur.parent;
  if (!p) return false;
  if (p.type === 'AssignmentExpression' && p.left === cur) return true;
  if (p.type === 'UpdateExpression') return true;
  if (p.type === 'UnaryExpression' && p.operator === 'delete') return true;
  if (p.type === 'ArrayPattern' || p.type === 'RestElement' || (p.type === 'AssignmentPattern' && p.left === cur)) return true;
  if ((p.type === 'ForInStatement' || p.type === 'ForOfStatement') && p.left === cur) return true;
  if (p.type === 'Property' && p.value === cur && p.parent && p.parent.type === 'ObjectPattern') return true;
  if (p.type === 'CallExpression' && isObjectAssign(p) && p.arguments[0] === cur) return true;
  return false;
}
/** Ключ владения для S: первый уровень, для S.x.* — два уровня (x.lv). */
function ownKey(keys) { return keys[0] === 'x' && keys.length > 1 ? 'x.' + (keys[1] === '[]' ? '*' : keys[1]) : keys[0]; }

const isTypeAccess = n => { if (n && n.type === 'ChainExpression') n = n.expression; return !!n && n.type === 'MemberExpression' && ((!n.computed && n.property.type === 'Identifier' && n.property.name === 'type') || (n.computed && n.property.type === 'Literal' && n.property.value === 'type')); };
const QUERY_FNS = new Set(['query', 'queryFirst', 'queryAny']);
const strLit = n => (n && n.type === 'Literal' && typeof n.value === 'string' ? n.value : null);

/** Полный разбор. opts.skipDeep=true — только импорты/экспорты (без S и типов). */
function analyze(opts = {}) {
  const { list: manifests, problems } = loadManifests();
  const byName = new Map(manifests.map(m => [m.name, m]));
  const blockOfPath = new Map(); // 'src/core/xt.js' -> block
  for (const m of manifests) for (const f of m.files || []) if (!blockOfPath.has(f)) blockOfPath.set(f, m.name);
  const typeOwner = new Map(), docOwner = new Map();
  for (const m of manifests) {
    for (const t of (m.owns && m.owns.types) || []) if (!typeOwner.has(t)) typeOwner.set(t, m.name);
    for (const k of (m.owns && m.owns.doc) || []) if (!docOwner.has(k)) docOwner.set(k, m.name);
  }
  const files = walkJs(SRC).sort();
  const mods = files.map(file => {
    const rel = path.relative(SRC, file).split(path.sep).join('/').replace(/\.js$/, '');
    const code = fs.readFileSync(file, 'utf8');
    const comments = [];
    const ast = acorn.parse(code, { ecmaVersion: 'latest', sourceType: 'module', locations: true, ranges: true, onComment: comments });
    const all = []; setParents(ast, null, all);
    const p = 'src/' + rel + '.js';
    return { file, rel, path: p, block: blockOfPath.get(p) || null, code, ast, all, comments, loc: code.split('\n').length - (code.endsWith('\n') ? 1 : 0) };
  });
  const byRel = new Map(mods.map(m => [m.rel, m]));
  const ln = n => n.loc.start.line;

  // импорты и экспорты. Импорт из index.js блока раскладывается по модулям, где имена объявлены
  // (нарушения приписываются настоящей зависимости); импорт чужого блока мимо его index.js — вид `entry`.
  const edges = [], entries = [];
  const indexMap = new Map(); // rel индекса → Map(имя → rel модуля)
  for (const m of mods) if (indexBlockOf(m.rel)) { try { indexMap.set(m.rel, parseIndex(SRC, m.rel)); } catch (e) { problems.push(e.message); } }
  for (const m of mods) {
    m.imports = []; m.exports = []; m.reexports = indexMap.get(m.rel) || null;
    if (m.reexports) m.exports = [...m.reexports.keys()];
    for (const n of m.ast.body) {
      if (n.type === 'ImportDeclaration') {
        const to = path.posix.normalize(path.posix.join(path.posix.dirname(m.rel), n.source.value)).replace(/\.js$/, '');
        const tm = byRel.get(to);
        if (!tm) continue;
        const names = n.specifiers.map(s => (s.type === 'ImportSpecifier' ? s.imported.name : s.local.name));
        const re = indexMap.get(to);
        if (re) {
          const by = new Map();
          for (const nm of names) {
            const t = re.get(nm);
            if (!t) { problems.push(`${m.rel}.js:${ln(n)}: имя ${nm} не экспортируется из ${to}.js`); continue; }
            if (!by.has(t)) by.set(t, []);
            by.get(t).push(nm);
          }
          for (const [t, ns] of by) { const e = { from: m.rel, to: t, fromBlock: m.block, toBlock: byRel.get(t).block, names: ns, line: ln(n), via: to }; m.imports.push(e); edges.push(e); }
        } else {
          const e = { from: m.rel, to, fromBlock: m.block, toBlock: tm.block, names, line: ln(n) };
          m.imports.push(e); edges.push(e);
          if (e.fromBlock && e.toBlock && e.fromBlock !== e.toBlock && indexMap.has(`blocks/${e.toBlock}/index`)) entries.push(e);
        }
      } else if (n.type === 'ExportNamedDeclaration' && n.declaration) {
        const d = n.declaration;
        if (d.id) m.exports.push(d.id.name);
        else if (d.declarations) for (const v of d.declarations) { if (v.id.type === 'Identifier') m.exports.push(v.id.name); else if (v.id.type === 'ObjectPattern') for (const pr of v.id.properties) if (pr.value && pr.value.type === 'Identifier') m.exports.push(pr.value.name); }
      }
    }
  }
  const out = { manifests, byName, problems, mods, byRel, edges, entries, typeOwner, docOwner, sUse: [], sUseAll: [], tHits: [] };
  if (opts.skipDeep) return out;

  // обращения к S
  for (const m of mods) {
    const sm = escope.analyze(m.ast, { ecmaVersion: 2022, sourceType: 'module' });
    const ms = sm.scopes.find(s => s.type === 'module');
    // sUse — как раньше (импорт '…/core/document'); sUseAll дополнительно содержит модули самого core ('./document.js'), для tools/doc-index.js
    const v = ms.variables.find(x => x.name === 'S' && x.defs[0] && x.defs[0].type === 'ImportBinding' && (/core\/document(\.js)?$/.test(x.defs[0].parent.source.value) || path.posix.normalize(path.posix.join(path.posix.dirname(m.rel), x.defs[0].parent.source.value)).replace(/\.js$/, '') === 'core/document'));
    if (!v) continue;
    const direct = /core\/document(\.js)?$/.test(v.defs[0].parent.source.value);
    for (const r of v.references) {
      const id = r.identifier; let cur = id; const keys = [];
      while (cur.parent && cur.parent.type === 'MemberExpression' && cur.parent.object === cur) { keys.push(memberKey(cur.parent)); cur = cur.parent; }
      if (cur.parent && cur.parent.type === 'ChainExpression') cur = cur.parent;
      const rec = (key, kind) => { const r = { key, kind, module: m.rel, block: m.block, line: ln(id) }; out.sUseAll.push(r); if (direct) out.sUse.push(r); };
      if (!keys.length) {
        const p = id.parent;
        if (p.type === 'VariableDeclarator' && p.init === id && p.id.type === 'ObjectPattern') { for (const pr of p.id.properties) rec(pr.type === 'Property' && !pr.computed && pr.key.type === 'Identifier' ? pr.key.name : '*', 'r'); }
        else if (p.type === 'CallExpression' && isObjectAssign(p) && p.arguments[0] === id) rec('*', 'w');
        else rec('*', p.type === 'AssignmentExpression' && p.left === id ? 'w' : 'r');
        continue;
      }
      let write = classifyWrite(cur);
      const isCallee = cur.parent && cur.parent.type === 'CallExpression' && cur.parent.callee === cur && keys.length >= 2;
      if (!write && isCallee && MUT.has(keys[keys.length - 1])) write = true;
      rec(ownKey(isCallee ? keys.slice(0, -1) : keys), write ? 'w' : 'r');
    }
  }

  // проверки литерала типа
  for (const m of mods) for (const n of m.all) {
    if (n.type === 'SwitchStatement' && isTypeAccess(n.discriminant)) {
      for (const c of n.cases) { const s = c.test && strLit(c.test); if (s != null) out.tHits.push({ type: s, kind: 'switch', module: m.rel, block: m.block, line: ln(c.test) }); }
    } else if (n.type === 'BinaryExpression' && ['===', '!==', '==', '!='].includes(n.operator)) {
      let s = null; if (isTypeAccess(n.left)) s = strLit(n.right); else if (isTypeAccess(n.right)) s = strLit(n.left);
      if (s != null) out.tHits.push({ type: s, kind: 'cmp', module: m.rel, block: m.block, line: ln(n) });
    } else if (n.type === 'CallExpression' && n.callee.type === 'MemberExpression' && !n.callee.computed && n.callee.property.name === 'includes' && n.callee.object.type === 'ArrayExpression' && n.arguments.length && isTypeAccess(n.arguments[0])) {
      for (const el of n.callee.object.elements) { const s = strLit(el); if (s != null) out.tHits.push({ type: s, kind: 'includes', module: m.rel, block: m.block, line: ln(n) }); }
    } else if (n.type === 'CallExpression' && n.callee.type === 'Identifier' && QUERY_FNS.has(n.callee.name) && n.arguments.length) {
      // query('wall') / queryFirst(['door','window'], …): запрос к модели по типу (этап 5.3)
      const a = n.arguments[0];
      const list = a.type === 'ArrayExpression' ? a.elements.map(strLit) : [strLit(a)];
      for (const s of list) if (s != null) out.tHits.push({ type: s, kind: 'query', module: m.rel, block: m.block, line: ln(n) });
    }
  }
  return out;
}

module.exports = { ROOT, SRC, BLOCKS_DIR, rankOf, loadManifests, walkJs, analyze };
