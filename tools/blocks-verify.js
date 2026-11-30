#!/usr/bin/env node
/**
 * tools/blocks-verify.js
 *
 * Проверка манифестов блоков src/blocks/<имя>/block.json (этап 1 плана REFACTOR-PLAN.md).
 * Выводит: число модулей по блокам, модули не из манифестов, модули в двух манифестах,
 * несуществующие файлы, типы, заявленные двумя блоками, неизвестные блоки в depends.
 * Код программы не меняет. Только встроенные модули Node.js.
 * Запуск: node tools/blocks-verify.js  (код выхода 1, если есть проблемы)
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const BLOCKS_DIR = path.join(ROOT, 'src', 'blocks');
const SRC_DIR = path.join(ROOT, 'src');

/** Все .js-файлы под src/ (без src/blocks), пути относительно корня репозитория. */
function walkJs(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      if (full !== BLOCKS_DIR) walkJs(full, out);
    } else if (ent.isFile() && ent.name.endsWith('.js')) {
      out.push(path.relative(ROOT, full).split(path.sep).join('/'));
    }
  }
  return out;
}

function loadManifests() {
  const list = [];
  const problems = [];
  if (!fs.existsSync(BLOCKS_DIR)) return { list, problems: ['нет каталога src/blocks'] };
  for (const dirName of fs.readdirSync(BLOCKS_DIR).sort()) {
    const file = path.join(BLOCKS_DIR, dirName, 'block.json');
    if (!fs.existsSync(file)) {
      problems.push(`${dirName}: нет block.json`);
      continue;
    }
    let m;
    try {
      m = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (e) {
      problems.push(`${dirName}/block.json: ошибка JSON (${e.message})`);
      continue;
    }
    if (m.name !== dirName) problems.push(`${dirName}/block.json: name "${m.name}" не совпадает с каталогом`);
    list.push(m);
  }
  return { list, problems };
}

/** Проверка манифестов: { manifests, owner, onDisk, typeOwner, problems } (без вывода). */
function collect() {
  const { list: manifests, problems: loadProblems } = loadManifests();
  const problems = [...loadProblems];
  const names = new Set(manifests.map(m => m.name));
  const owner = new Map(); // путь → список блоков
  for (const m of manifests) {
    for (const f of m.files || []) {
      if (!owner.has(f)) owner.set(f, []);
      owner.get(f).push(m.name);
      if (!fs.existsSync(path.join(ROOT, f))) problems.push(`нет файла: ${f} (блок ${m.name})`);
    }
  }
  for (const [f, blocks] of owner) {
    if (blocks.length > 1) problems.push(`модуль в нескольких блоках: ${f} → ${blocks.join(', ')}`);
  }
  const onDisk = walkJs(SRC_DIR);
  for (const f of onDisk.filter(f => !owner.has(f))) problems.push(`модуль не в манифестах: ${f}`);
  const typeOwner = new Map();
  for (const m of manifests) {
    for (const t of (m.owns && m.owns.types) || []) {
      if (!typeOwner.has(t)) typeOwner.set(t, []);
      typeOwner.get(t).push(m.name);
    }
  }
  for (const [t, blocks] of typeOwner) {
    if (blocks.length > 1) problems.push(`тип "${t}" заявлен несколькими блоками: ${blocks.join(', ')}`);
  }
  for (const m of manifests) {
    for (const d of m.depends || []) {
      if (!names.has(d)) problems.push(`${m.name}: неизвестный блок в depends: ${d}`);
    }
    if (m.layer === undefined) problems.push(`${m.name}: нет layer`);
  }
  return { manifests, owner, onDisk, typeOwner, problems };
}

function main() {
  const { manifests, owner, onDisk, typeOwner, problems } = collect();
  console.log('Модулей по блокам:');
  for (const m of manifests) {
    const n = Array.isArray(m.files) ? m.files.length : 0;
    console.log(`  ${m.name.padEnd(12)} ${String(n).padStart(4)}`);
  }
  console.log(`\nМодулей на диске: ${onDisk.length}, в манифестах: ${owner.size}`);
  console.log(`Типов заявлено: ${typeOwner.size}`);
  console.log(`\nПроблем: ${problems.length}`);
  for (const p of problems) console.log('  - ' + p);
  process.exitCode = problems.length ? 1 : 0;
}

if (require.main === module) main();
module.exports = { collect };
