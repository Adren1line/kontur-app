#!/usr/bin/env node
// Проверка записей XT.<тип> против контракта `@typedef ElementType` (src/core/xt.js). Разбор статический (acorn, как у
// tools/doc-index.js), сборка не нужна. Проверяется:
//   unknown  — ключ записи не описан в контракте (опечатка в имени хука молча выключает поведение);
//   shape    — форма значения не совпадает с типом `@property` (функция / флаг / строка / массив / число);
//   role     — у записи есть хук роли, но нет всего набора роли (`@role <имя> <хук> <хук> …` в том же typedef);
//   requires — хук без хука, на который он опирается (`@requires хук нужный` в typedef);
//   jsdoc    — реализация хука, помеченного в контракте «Type:»/«Types:» (хук отдельных типов), без JSDoc над ней.
// Записи со `…spread` или с присваиванием через Object.assign считаются «открытыми»: роли у них не проверяются.
// Нарушения сверх tools/xt-contract-baseline.json (тип → код → ключ/роль) — ошибка, старые — предупреждение; базу можно
// только сокращать (--update записывает, когда ничего не выросло; --update --add-new — осознанно с ростом).
// Usage: node tools/xt-contract.js [--report] [--update [--add-new]] [--json]
'use strict';
const fs = require('fs'), path = require('path');
const { analyze, ROOT } = require('./lib/blocks-analysis.js');
const X = require('./lib/doc-extract.js');
const BASE = path.join(__dirname, 'xt-contract-baseline.json');

/** Контракт из typedef ElementType: { props: Map(имя → {shape, type, text}), roles: Map(имя → string[]) }. */
function readContract(src) {
  const head = src.slice(0, src.indexOf('export const XT'));
  const props = new Map(), roles = new Map(), reqs = [];
  for (const line of head.split('\n')) {
    const rm = /@role\s+(\S+)\s+(.*)$/.exec(line);
    if (rm) { roles.set(rm[1], rm[2].replace(/\s+—.*$/, '').trim().split(/\s+/).filter(w => /^[\w$]+$/.test(w))); continue; }
    const qm = /@requires\s+([\w$]+)\s+([\w$]+)/.exec(line);
    if (qm) { reqs.push([qm[1], qm[2]]); continue; }
    const mm = /@property\s+/.exec(line);
    if (!mm) continue;
    let j = mm.index + mm[0].length, t = '';
    if (line[j] === '{') {
      let d = 0, s = j;
      do { if (line[j] === '{') d++; else if (line[j] === '}') d--; j++; } while (d > 0 && j < line.length);
      t = line.slice(s + 1, j - 1);
    }
    const r = line.slice(j).trim().match(/^(\S+)\s*(.*)$/);
    if (r) props.set(r[1], { type: t, text: r[2], shape: shapeOf(t) });
  }
  return { props, roles, reqs };
}
/** Форма по типу @property: fn | bool | str | arr | num | fn|str | '' (не проверять). */
function shapeOf(t) {
  t = t.trim();
  if (/^\(/.test(t)) return 'fn';
  if (/^string\|\(/.test(t)) return 'fn|str';
  if (t === 'boolean') return 'bool';
  if (/\[\]$/.test(t)) return 'arr';
  if (t === 'number') return 'num';
  if (/^string(\|null)?$/.test(t)) return 'str';
  return '';
}
/** Форма значения по AST: fn | bool | str | arr | num | '' (неизвестно: имя, вызов, выражение). */
function astShape(v) {
  if (!v) return '';
  if (v.type === 'ArrowFunctionExpression' || v.type === 'FunctionExpression') return 'fn';
  if (v.type === 'ArrayExpression') return 'arr';
  if (v.type === 'Literal') return typeof v.value === 'boolean' ? 'bool' : typeof v.value === 'string' ? 'str' : typeof v.value === 'number' ? 'num' : v.value === null ? 'null' : '';
  if (v.type === 'TemplateLiteral') return 'str';
  return '';
}
const okShape = (want, got) => !want || !got || got === 'null' || want === got || want.split('|').includes(got) || (want === 'bool' && got === 'bool');

/** Все записи XT: [{ type, mod, line, keys: Map(ключ → {node(value), line, prop}), open }]. */
function collect(A) {
  const recs = new Map();
  const rec = (t, m, line) => { if (!recs.has(t)) recs.set(t, { type: t, mod: m, line, keys: new Map(), open: false }); return recs.get(t); };
  for (const m of A.mods) {
    const sc = X.scanModule(m);
    for (const r of sc.regs) {
      if (r.kind !== 'XT') continue;
      const R = rec(r.key, m, r.line);
      if (r.value.type !== 'ObjectExpression') { R.open = true; continue; }
      for (const p of r.value.properties) {
        if (p.type === 'SpreadElement') { R.open = true; continue; }
        const k = X.keyName(p); if (!k) continue;
        R.keys.set(k, { node: p.value, line: X.ln(p), mod: m, prop: p });
      }
    }
    // XT.<тип>.<хук> = … (присваивание после литерала) и Object.assign(XT.<тип>, …)
    for (const n of m.all) {
      if (n.type === 'AssignmentExpression' && n.operator === '=' && n.left.type === 'MemberExpression' && !n.left.computed && n.left.object.type === 'MemberExpression'
        && n.left.object.object.type === 'Identifier' && n.left.object.object.name === 'XT' && !n.left.object.computed && n.left.object.property.type === 'Identifier') {
        const R = rec(n.left.object.property.name, m, X.ln(n));
        R.keys.set(n.left.property.name, { node: n.right, line: X.ln(n), mod: m, prop: null, stmt: n });
      } else if (n.type === 'CallExpression' && n.callee.type === 'MemberExpression' && n.callee.object.name === 'Object' && n.callee.property.name === 'assign'
        && n.arguments[0] && n.arguments[0].type === 'MemberExpression' && n.arguments[0].object.name === 'XT' && !n.arguments[0].computed) {
        rec(n.arguments[0].property.name, m, X.ln(n)).open = true;
      }
    }
  }
  return recs;
}

/** Нарушения: [{ type, block, code, key, msg, file, line }]. */
function check(A, contract, recs) {
  const out = [];
  const byName = new Map(); // имя функции → [{mod, line}] (для JSDoc у ссылок)
  for (const m of A.mods) for (const d of X.scanModule(m).decls) if (d.isFn) { if (!byName.has(d.name)) byName.set(d.name, []); byName.get(d.name).push({ m, line: d.line }); }
  const add = (R, code, key, msg, line, mod) => out.push({ type: R.type, block: R.mod.block || '?', code, key, msg, file: (mod || R.mod).path, line: line || R.line });
  for (const R of recs.values()) {
    for (const [k, v] of R.keys) {
      const c = contract.props.get(k);
      if (!c) { add(R, 'unknown', k, `ключ «${k}» не описан в контракте ElementType`, v.line, v.mod); continue; }
      const got = astShape(v.node);
      if (!okShape(c.shape, got)) add(R, 'shape', k, `«${k}»: ожидается ${c.shape}, в записи ${got}`, v.line, v.mod);
      if (c.shape.startsWith('fn') && /\bTypes?:/.test(c.text)) {
        let has = false;
        if (astShape(v.node) === 'fn') has = !!X.docAbove(v.mod, v.prop ? v.line : X.ln(v.stmt));
        else if (v.node.type === 'Identifier') { const t = byName.get(v.node.name); has = !t || t.some(x => !!X.docAbove(x.m, x.line)); }
        else has = true;
        if (!has) add(R, 'jsdoc', k, `реализация хука «${k}» без JSDoc`, v.line, v.mod);
      }
    }
    if (!R.open) for (const [h, need] of contract.reqs) if (R.keys.has(h) && !R.keys.has(need)) add(R, 'requires', h, `«${h}» без «${need}»`);
    if (!R.open) for (const [role, hooks] of contract.roles) {
      if (!hooks.some(h => R.keys.has(h))) continue;
      const miss = hooks.filter(h => !R.keys.has(h));
      if (miss.length) add(R, 'role', role, `роль «${role}»: нет ${miss.join(', ')}`);
    }
  }
  return out.sort((a, b) => (a.block < b.block ? -1 : a.block > b.block ? 1 : a.type < b.type ? -1 : a.type > b.type ? 1 : a.code < b.code ? -1 : a.key < b.key ? -1 : 1));
}

/** Нарушения → { тип: { код: [ключ…] } } (формат базы). */
const toMap = v => { const o = {}; for (const x of v) ((o[x.type] = o[x.type] || {})[x.code] = (o[x.type] || {})[x.code] || []).push(x.key); for (const t in o) for (const c in o[t]) o[t][c] = [...new Set(o[t][c])].sort(); return o; };
const flat = o => { const s = new Set(); for (const t in o) for (const c in o[t]) for (const k of o[t][c]) s.add(`${t}|${c}|${k}`); return s; };

function main() {
  const args = process.argv.slice(2);
  const A = analyze();
  const contract = readContract(fs.readFileSync(path.join(ROOT, 'src', 'core', 'xt.js'), 'utf8'));
  const viol = check(A, contract, collect(A));
  const cur = flat(toMap(viol));
  const base = fs.existsSync(BASE) ? flat(JSON.parse(fs.readFileSync(BASE, 'utf8'))) : new Set();
  const fresh = [...cur].filter(x => !base.has(x)), gone = [...base].filter(x => !cur.has(x));
  if (args.includes('--report') || args.includes('--json')) {
    const by = {};
    for (const v of viol) { const b = (by[v.block] = by[v.block] || { total: 0, codes: {} }); b.total++; b.codes[v.code] = (b.codes[v.code] || 0) + 1; }
    if (args.includes('--json')) console.log(JSON.stringify(by));
    else {
      console.log(`Контракт: ${contract.props.size} хуков, ролей ${contract.roles.size}; записей XT: ${collect(A).size}; нарушений ${viol.length} (в базе ${base.size})`);
      for (const [b, x] of Object.entries(by).sort()) console.log(`  ${b}: ${x.total}  ${JSON.stringify(x.codes)}`);
      for (const v of viol) console.log(`${v.file}:${v.line}  [${v.code}] ${v.type}: ${v.msg}`);
    }
    return;
  }
  if (args.includes('--update')) {
    if (fresh.length && !args.includes('--add-new')) { console.log('xt-contract: появились новые нарушения, базу не трогаю (--add-new — осознанно):\n  ' + fresh.join('\n  ')); process.exit(1); }
    fs.writeFileSync(BASE, JSON.stringify(toMap(viol), null, 1) + '\n');
    console.log(`xt-contract: база записана, нарушений ${cur.size}`);
    return;
  }
  for (const x of gone) console.log('xt-contract: исправлено, уберите из базы (--update): ' + x);
  if (fresh.length) {
    console.log('xt-contract: НОВЫЕ нарушения контракта ElementType (src/core/xt.js):');
    for (const f of fresh) { const [t, c, k] = f.split('|'); const v = viol.find(y => y.type === t && y.code === c && y.key === k); console.log(`  ${v.file}:${v.line}  [${c}] ${t}: ${v.msg}`); }
    process.exit(1);
  }
  console.log(`xt-contract: новых нарушений нет (в базе ${base.size}, сейчас ${cur.size})`);
}
if (require.main === module) main();
module.exports = { readContract, collect, check, shapeOf };
