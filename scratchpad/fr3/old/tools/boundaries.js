#!/usr/bin/env node
// Проверка границ блоков по манифестам src/blocks/<имя>/block.json (этап 1.2 плана REFACTOR-PLAN.md).
// Модуль → блок берётся из manifests.files, слои: 0 < 1 < 2 < 3a < 3b < 4 < 5. Код программы не меняет.
//   node tools/boundaries.js            проверка: код 1, если появился новый ключ или вырос счётчик против базы
//   node tools/boundaries.js --update   записать текущее состояние в tools/boundaries-baseline.json
//   node tools/boundaries.js --report   дополнительно таблица по парам блоков (при --update печатается всегда)
// Виды нарушений (ключ = вид|модуль-источник|блок-или-ключ-или-тип):
//   depends    импорт из блока, которого нет в depends импортирующего      (счёт: импортируемых имён)
//   layer      импорт из более высокого слоя                               (имён)
//   3b         импорт между двумя разными блоками слоя 3b                  (имён)
//   state      запись в ключ S, чей хозяин — другой блок (owns.doc)        (обращений)
//   orphan     запись в ключ S, который не числится ни у одного блока      («без хозяина», обращений)
//   type       проверка литерала типа, чей хозяин — другой блок (owns.types) (проверок).
//              Запрос к модели query/queryFirst/queryAny('тип' | ['тип', …]) из core/query.js (этап 5.3) тоже ищется
//              (kind 'query'), но НЕ нарушение, если блок-хозяин типа входит в depends блока, где вызов; иначе — нарушение
//              вида type, как сравнение `e.type === 'x'` (сравнения, switch и includes считаются как раньше)
//   cycle      «обратное» ребро внутри цикла между блоками: против порядка слоёв, а в одном слое — от
//              блока с большим именем к меньшему (имён); стабильно, не зависит от числа импортов в обе стороны
//   entry      импорт из файла чужого блока, у которого есть index.js, мимо него (имён; правило «один вход»)
//   manifest   проблемы манифестов (blocks-verify): модуль не в манифесте и т.п. — всегда ошибка, в базу не пишется
'use strict';
const fs = require('fs'), path = require('path');
const { analyze, rankOf, ROOT } = require('./lib/blocks-analysis.js');
const { collect } = require('./blocks-verify.js');

const BASE = path.join(__dirname, 'boundaries-baseline.json');
const KINDS = ['depends', 'layer', '3b', 'state', 'orphan', 'type', 'cycle', 'entry'];
const KIND_TITLE = {
  depends: 'импорт мимо depends', layer: 'импорт из более высокого слоя', '3b': 'импорт между блоками слоя 3b',
  state: 'запись в чужой ключ S', orphan: 'запись в ключ S без хозяина', type: 'проверка чужого типа', cycle: 'обратные рёбра циклов', entry: 'импорт мимо index.js чужого блока'
};

function compute(A0) {
  // A0 — готовый результат analyze() (tools/block-docs.js); без него разбор и проверка манифестов выполняются здесь
  const A = A0 || analyze();
  const verify = A0 ? { problems: [] } : collect();
  const manifest = new Map(A.manifests.map(m => [m.name, m]));
  const V = new Map(); // key -> { kind, key, from, to (блок), n, sites }
  const add = (kind, from, mod, target, to, n, site) => {
    const key = `${kind}|src/${mod}.js|${target}`;
    let v = V.get(key);
    if (!v) V.set(key, (v = { kind, key, fromBlock: from, toBlock: to, n: 0, sites: [] }));
    v.n += n; if (v.sites.length < 3) v.sites.push(site);
  };
  // 1. импорты
  const adj = new Map(A.manifests.map(m => [m.name, new Set()]));
  for (const e of A.edges) {
    if (!e.fromBlock || !e.toBlock || e.fromBlock === e.toBlock) continue;
    adj.get(e.fromBlock).add(e.toBlock);
  }
  const sccOf = new Map(); // Тарьян
  { let idx = 0; const st = [], on = new Set(), ix = {}, low = {}, comps = [];
    const sc = v => { ix[v] = low[v] = idx++; st.push(v); on.add(v);
      for (const w of adj.get(v)) { if (ix[w] === undefined) { sc(w); low[v] = Math.min(low[v], low[w]); } else if (on.has(w)) low[v] = Math.min(low[v], ix[w]); }
      if (low[v] === ix[v]) { const c = []; let w; do { w = st.pop(); on.delete(w); c.push(w); } while (w !== v); if (c.length > 1) comps.push(c.sort()); } };
    for (const m of A.manifests) if (ix[m.name] === undefined) sc(m.name);
    comps.forEach((c, i) => c.forEach(b => sccOf.set(b, i)));
    A.sccs = comps; }
  for (const e of A.edges) {
    const { fromBlock: fb, toBlock: tb } = e;
    if (!fb || !tb || fb === tb) continue;
    const mf = manifest.get(fb), mt = manifest.get(tb);
    const site = `src/${e.from}.js:${e.line}`, n = e.names.length;
    if (!(mf.depends || []).includes(tb)) add('depends', fb, e.from, tb, tb, n, site);
    const rf = rankOf(mf.layer), rt = rankOf(mt.layer);
    if (rf != null && rt != null && rt > rf) add('layer', fb, e.from, tb, tb, n, site);
    if (String(mf.layer) === '3b' && String(mt.layer) === '3b') add('3b', fb, e.from, tb, tb, n, site);
    if (sccOf.has(fb) && sccOf.get(fb) === sccOf.get(tb)) {
      const back = rt > rf || (rt === rf && fb > tb);
      if (back) add('cycle', fb, e.from, tb, tb, n, site);
    }
  }
  for (const e of A.entries) add('entry', e.fromBlock, e.from, e.toBlock, e.toBlock, e.names.length, `src/${e.from}.js:${e.line}`);
  // 2. запись в S
  for (const u of A.sUse) {
    if (u.kind !== 'w' || !u.block) continue;
    const owner = A.docOwner.get(u.key);
    if (!owner) add('orphan', u.block, u.module, 'S.' + u.key, '(без хозяина)', 1, `src/${u.module}.js:${u.line}`);
    else if (owner !== u.block) add('state', u.block, u.module, 'S.' + u.key, owner, 1, `src/${u.module}.js:${u.line}`);
  }
  // 3. типы
  for (const h of A.tHits) {
    const owner = A.typeOwner.get(h.type);
    if (owner && h.block && owner !== h.block) {
      // запрос query/queryFirst/queryAny('тип') — не нарушение, если блок-хозяин типа есть в depends блока вызова
      if (h.kind === 'query' && (manifest.get(h.block).depends || []).includes(owner)) continue;
      add('type', h.block, h.module, h.type, owner, 1, `src/${h.module}.js:${h.line}`);
    }
  }
  return { A, verify, V };
}

const totals = V => { const t = {}; for (const k of KINDS) t[k] = { keys: 0, n: 0 }; for (const v of V.values()) { t[v.kind].keys++; t[v.kind].n += v.n; } return t; };

function report(V, A) {
  const t = totals(V);
  console.log('Нарушения границ блоков (ключей / единиц):');
  for (const k of KINDS) console.log(`  ${k.padEnd(8)} ${String(t[k].keys).padStart(5)} / ${String(t[k].n).padStart(5)}  ${KIND_TITLE[k]}`);
  if (A.sccs.length) console.log(`  циклы между блоками: ${A.sccs.length} сильносвязных компонент, блоков в них: ${A.sccs.map(c => c.length).join('+')}`);
}
function pairTable(V) {
  const pairs = new Map();
  for (const v of V.values()) { const k = `${v.fromBlock} → ${v.toBlock}`; const p = pairs.get(k) || { k, n: 0, kinds: {} }; p.n += v.n; p.kinds[v.kind] = (p.kinds[v.kind] || 0) + v.n; pairs.set(k, p); }
  const rows = [...pairs.values()].sort((a, b) => b.n - a.n || a.k.localeCompare(b.k));
  console.log('\nПо парам блоков (источник → блок/хозяин; единиц; по видам):');
  for (const p of rows) console.log(`  ${p.k.padEnd(28)} ${String(p.n).padStart(5)}  ${Object.entries(p.kinds).map(([k, n]) => k + ' ' + n).join(', ')}`);
}

function main() {
  const args = process.argv.slice(2), update = args.includes('--update');
  const { A, verify, V } = compute();
  let bad = false;
  if (A.problems.length) { bad = true; console.log(`Разбор блоков: проблем ${A.problems.length}`); for (const p of A.problems) console.log('  - ' + p); }
  if (verify.problems.length) {
    bad = true;
    console.log(`Манифесты (blocks-verify): проблем ${verify.problems.length}`);
    for (const p of verify.problems) console.log('  - ' + p);
  }
  const cur = {};
  for (const k of [...V.keys()].sort()) cur[k] = V.get(k).n;
  if (update) {
    if (bad) { console.log('Базу не обновляю: сначала исправьте манифесты.'); process.exit(1); }
    fs.writeFileSync(BASE, JSON.stringify({ version: 1, note: 'Допустимые существующие нарушения границ блоков: ключ вид|модуль|цель → счётчик. Обновлять: node tools/boundaries.js --update', violations: cur }, null, 1) + '\n');
    report(V, A); pairTable(V);
    console.log(`\nБаза записана: tools/boundaries-baseline.json (${Object.keys(cur).length} ключей).`);
    return;
  }
  if (!fs.existsSync(BASE)) { console.log('Нет tools/boundaries-baseline.json — выполните: node tools/boundaries.js --update'); process.exit(1); }
  const base = JSON.parse(fs.readFileSync(BASE, 'utf8')).violations || {};
  const grew = [], shrank = [];
  for (const [k, n] of Object.entries(cur)) { const b = base[k] || 0; if (n > b) grew.push({ k, n, b, site: V.get(k).sites[0] }); else if (n < b) shrank.push({ k, n, b }); }
  for (const [k, b] of Object.entries(base)) if (!(k in cur)) shrank.push({ k, n: 0, b });
  if (args.includes('--report')) { report(V, A); pairTable(V); }
  if (grew.length) {
    bad = true;
    console.log(`Границы блоков: НОВЫХ или выросших нарушений: ${grew.length}`);
    for (const g of grew.slice(0, 40)) console.log(`  + ${g.k}: ${g.b} → ${g.n}  (${g.site})`);
    if (grew.length > 40) console.log(`  … и ещё ${grew.length - 40}`);
    console.log('Исправьте импорт/запись или, если нарушение осознанно допускается, — node tools/boundaries.js --update.');
  }
  if (shrank.length) {
    const byKind = {}; for (const s of shrank) { const kd = s.k.split('|')[0]; byKind[kd] = (byKind[kd] || 0) + (s.b - s.n); }
    console.log(`улучшено: ${Object.entries(byKind).map(([k, n]) => `${k} −${n}`).join(', ')} (ключей: ${shrank.length}) — выполните node tools/boundaries.js --update, чтобы зафиксировать`);
  }
  if (!bad) { const t = totals(V); console.log(`Границы блоков: ок (в рамках базы; ${KINDS.map(k => k + ' ' + t[k].n).join(', ')})`); }
  process.exit(bad ? 1 : 0);
}
if (require.main === module) main();
module.exports = { compute, totals, KINDS, KIND_TITLE };
