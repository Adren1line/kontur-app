#!/usr/bin/env node
// Генератор машинных разделов src/blocks/<имя>/BLOCK.md между маркерами <!-- auto:begin --> и <!-- auto:end -->
// (этап 1.6 плана REFACTOR-PLAN.md). Разделы: «Данные», «Публичный API», «Зависимости», «События», «Карта файлов».
// Всё вне маркеров остаётся как есть (байт в байт). Нет BLOCK.md — создаётся с заголовком и маркерами.
// Нет маркеров в существующем BLOCK.md — блок с маркерами дописывается в конец файла.
//   node tools/block-docs.js            записать разделы для всех блоков
//   node tools/block-docs.js --check    код 1, если какой-то раздел изменился бы (ничего не пишет)
//   node tools/block-docs.js <блок>…    только указанные блоки
// Код программы не меняет.
'use strict';
const fs = require('fs'), path = require('path');
const { analyze, rankOf, BLOCKS_DIR } = require('./lib/blocks-analysis.js');
const { fileHeader } = require('./lib/doc-extract.js');
const { compute: boundaries, KINDS, KIND_TITLE } = require('./boundaries.js');

const BEGIN = '<!-- auto:begin -->', END = '<!-- auto:end -->';
const esc = s => String(s).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
const tbl = (head, rows) => ['| ' + head.join(' | ') + ' |', '|' + head.map(() => '---').join('|') + '|', ...rows.map(r => '| ' + r.map(esc).join(' | ') + ' |')];
const fmtMap = m => [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([b, n]) => `${b} ${n}`).join(', ');

function build(A) {
  const docs = new Map();
  const { V } = boundaries(A); // нарушения границ — тем же кодом, что `node tools/boundaries.js`
  const modByRel = A.byRel;
  for (const m of A.manifests) {
    const name = m.name, L = [];
    const own = A.mods.filter(x => x.block === name);
    L.push('<!-- Раздел создаётся командой `node tools/block-docs.js`; правьте block.json и код, а не этот текст. -->');
    // ---------------- Данные
    L.push('', '## Данные', '');
    const docKeys = (m.owns && m.owns.doc) || [], types = (m.owns && m.owns.types) || [];
    if (docKeys.length) {
      L.push('Ключи документа `S` (`owns.doc`); в колонках — другие блоки и число обращений к ключу:', '');
      L.push(...tbl(['Ключ', 'Читают', 'Пишут'], docKeys.map(k => {
        const r = new Map(), w = new Map();
        for (const u of A.sUse) if (u.key === k && u.block && u.block !== name) { const t = u.kind === 'w' ? w : r; t.set(u.block, (t.get(u.block) || 0) + 1); }
        return ['`S.' + k + '`', fmtMap(r) || '—', fmtMap(w) || '—'];
      })));
    } else L.push('Ключей документа `S` в собственности нет.');
    L.push('');
    if (types.length) {
      L.push('Типы объектов (`owns.types`); в колонке — другие блоки, проверяющие литерал типа (`X.type === \'…\'`, `switch`, `includes`), и число проверок:', '');
      L.push(...tbl(['Тип', 'Проверяют вне блока'], types.map(t => {
        const c = new Map();
        for (const h of A.tHits) if (h.type === t && h.block && h.block !== name) c.set(h.block, (c.get(h.block) || 0) + 1);
        return ['`' + t + '`', fmtMap(c) || '—'];
      })));
    } else L.push('Типов объектов в собственности нет.');
    // ---------------- Публичный API
    L.push('', '## Публичный API', '');
    const used = new Map(); // 'rel\0name' -> Map(block -> Set(modules))
    for (const e of A.edges) {
      if (e.toBlock !== name || e.fromBlock === name || !e.fromBlock) continue;
      for (const n of e.names) {
        const k = e.to + '\0' + n; let b = used.get(k); if (!b) used.set(k, (b = new Map()));
        let s = b.get(e.fromBlock); if (!s) b.set(e.fromBlock, (s = new Set())); s.add(e.from);
      }
    }
    const idxMod = modByRel.get(`blocks/${name}/index`), impl = own.filter(x => x !== idxMod);
    if (idxMod && idxMod.reexports) for (const [nm, t] of idxMod.reexports) { const k = t + '\0' + nm; if (!used.has(k)) used.set(k, new Map()); }
    let total = 0; for (const x of impl) total += x.exports.length;
    if (used.size) {
      const head = idxMod
        ? 'Точка входа блока — `src/blocks/' + name + '/index.js` (' + idxMod.exports.length + ' имён, генерируется `tools/imports.js`): другие блоки импортируют только из неё. В скобках — число импортирующих модулей. Остальные экспорты файлов (' + (total - used.size) + ' из ' + total + ') используются только внутри блока.'
        : 'Экспорты файлов блока, которые импортируют другие блоки (в скобках — число импортирующих модулей). Остальные экспорты (' + (total - used.size) + ' из ' + total + ') используются только внутри блока.';
      L.push(head, '');
      const rows = [...used.entries()].map(([k, b]) => { const [rel, nm] = k.split('\0'); return [rel, nm, b]; }).sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
      L.push(...tbl(['Имя', 'Модуль', 'Используют'], rows.map(([rel, nm, b]) => ['`' + nm + '`', '`src/' + rel + '.js`', [...b.entries()].sort((x, y) => y[1].size - x[1].size || x[0].localeCompare(y[0])).map(([bl, s]) => `${bl} (${s.size})`).join(', ') || '—'])));
    } else L.push(total ? `Другие блоки ничего не импортируют (экспортов: ${total}, все внутренние).` : 'Модули блока ничего не экспортируют.');
    // ---------------- Зависимости
    L.push('', '## Зависимости', '');
    const act = new Map(); // block -> { mods:Set, names:number }
    for (const x of own) for (const e of x.imports) {
      if (!e.toBlock || e.toBlock === name) continue;
      const a = act.get(e.toBlock) || { mods: new Set(), names: 0 }; a.mods.add(e.from); a.names += e.names.length; act.set(e.toBlock, a);
    }
    const dep = new Set(m.depends || []);
    L.push(`Слой: ${m.layer}. Объявлено в \`depends\`: ${dep.size ? [...dep].join(', ') : 'нет'}. Колонка «Импортов» — модулей блока / имён.`, '');
    const names = [...new Set([...dep, ...act.keys()])].sort((a, b) => (rankOf((A.byName.get(a) || {}).layer) ?? 9) - (rankOf((A.byName.get(b) || {}).layer) ?? 9) || a.localeCompare(b));
    if (names.length) {
      L.push(...tbl(['Блок', 'Слой', 'Импортов', 'Состояние'], names.map(b => {
        const a = act.get(b), t = A.byName.get(b), st = [];
        if (!dep.has(b)) st.push('мимо depends'); else if (!a) st.push('объявлено, не используется'); else st.push('ок');
        if (t && rankOf(t.layer) > rankOf(m.layer)) st.push('выше слоем');
        if (t && String(t.layer) === '3b' && String(m.layer) === '3b') st.push('между 3b');
        return [b, t ? t.layer : '?', a ? `${a.mods.size} / ${a.names}` : '—', st.join(', ')];
      })));
    } else L.push('Модули блока не импортируют другие блоки.');
    // ---------------- Нарушения границ
    L.push('', '## Нарушения границ', '');
    const vo = {}, vi = {};
    for (const k of KINDS) { vo[k] = { keys: 0, n: 0 }; vi[k] = { keys: 0, n: 0 }; }
    for (const v of V.values()) {
      if (v.fromBlock === name) { vo[v.kind].keys++; vo[v.kind].n += v.n; }
      if (v.toBlock === name && v.fromBlock !== name) { vi[v.kind].keys++; vi[v.kind].n += v.n; }
    }
    const kinds = KINDS.filter(k => vo[k].n || vi[k].n);
    if (kinds.length) {
      L.push('Считает `node tools/boundaries.js` (допустимые на сегодня — `tools/boundaries-baseline.json`). «Исходящие» — нарушения в модулях этого блока; «входящие» — этот блок адресат (импортируют его мимо правил, пишут в его ключи `S`, проверяют его типы). Ключей / единиц:', '');
      L.push(...tbl(['Вид', 'Что', 'Исходящие', 'Входящие'], kinds.map(k => [k, KIND_TITLE[k], vo[k].n ? `${vo[k].keys} / ${vo[k].n}` : '—', vi[k].n ? `${vi[k].keys} / ${vi[k].n}` : '—'])));
    } else L.push('Нарушений границ нет (`node tools/boundaries.js`).');
    // ---------------- События
    L.push('', '## События', '');
    const em = m.emits || [], li = m.listens || [];
    L.push('Излучает: ' + (em.length ? em.map(x => '`' + x + '`').join(', ') : 'нет') + '.', '', 'Слушает: ' + (li.length ? li.map(x => '`' + x + '`').join(', ') : 'нет') + '.');
    // ---------------- Карта файлов
    L.push('', '## Карта файлов', '');
    const files = (m.files || []).slice().sort();
    L.push(...tbl(['Файл', 'Строк', 'Назначение (первое предложение шапки)'], files.map(f => {
      const x = A.mods.find(y => y.path === f);
      return ['`' + f + '`', x ? x.loc : '?', x ? fileHeader(x.code, x.rel) : 'нет файла'];
    })));
    L.push('', `Итого: ${files.length} модулей, ${own.reduce((s, x) => s + x.loc, 0)} строк.`);
    docs.set(name, L.join('\n'));
  }
  return docs;
}

function render(existing, name, title, body) {
  const block = BEGIN + '\n' + body + '\n' + END;
  if (existing == null) return `# Блок ${name} — ${title}\n\n${block}\n`;
  const b = existing.indexOf(BEGIN), e = existing.indexOf(END);
  if (b >= 0 && e > b) return existing.slice(0, b) + block + existing.slice(e + END.length);
  if (b >= 0 || e >= 0) throw new Error(`BLOCK.md блока ${name}: маркеры auto:begin/auto:end повреждены`);
  return existing + (existing.endsWith('\n') ? '\n' : '\n\n') + block + '\n';
}

function main() {
  const args = process.argv.slice(2), check = args.includes('--check');
  const only = args.filter(a => !a.startsWith('--'));
  const A = analyze({ skipDeep: false });
  if (A.problems.length) { console.log('Манифесты: ' + A.problems.join('; ')); process.exit(1); }
  const docs = build(A);
  const stale = [];
  for (const m of A.manifests) {
    if (only.length && !only.includes(m.name)) continue;
    const file = path.join(BLOCKS_DIR, m.name, 'BLOCK.md');
    const old = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
    let next;
    try { next = render(old, m.name, m.title || m.name, docs.get(m.name)); } catch (e) { console.log(e.message); process.exit(1); }
    if (next !== old) { stale.push(m.name + (old == null ? ' (нет файла)' : '')); if (!check) fs.writeFileSync(file, next); }
  }
  if (check) {
    if (stale.length) { console.log('BLOCK.md устарели: ' + stale.join(', ') + '\nВыполните: npm run docs:blocks'); process.exit(1); }
    console.log('BLOCK.md: машинные разделы актуальны (' + (only.length || A.manifests.length) + ' блоков)');
  } else console.log(stale.length ? 'BLOCK.md обновлены: ' + stale.join(', ') : 'BLOCK.md: изменений нет');
}
main();
