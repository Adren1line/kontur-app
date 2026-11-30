#!/usr/bin/env node
// Stage 0 audit: inventory of src/**/*.js with proposed target blocks.
// Writes docs/audit/inventory.md and docs/audit/inventory.json. Read-only for src/.
// Usage: node tools/audit-inventory.js
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const OUT_DIR = path.join(ROOT, 'docs', 'audit');
const LIMIT_FILE = 1500;
const LIMIT_BLOCK = 8000;

const BLOCK_ORDER = [
  'kernel', 'shell', 'geometry', 'model', 'commands', 'view2d', 'view3d',
  'spec', 'checks', 'io', 'catalog', 'drafting', 'building', 'finishes',
  'furniture', 'electrical', 'plumbing', 'heating', 'hvac', 'network', 'routing',
  'views', 'agent', 'samples', 'unassigned',
];

const FINISH_ELEMENTS = new Set([
  'finishing.js', 'finish-path.js', 'tiles.js', 'layout-cut.js',
  'layout-view.js', 'trims.js', 'floor-cover.js', 'ceiling-edges.js',
]);
const FINISH_INTERIOR = new Set(['moldings.js', 'molding-editor.js', 'curtains.js', 'mirrors.js']);

// Returns { block, remark } for a path relative to the repo root (posix separators).
// First matching rule wins.
function classify(rel) {
  const name = path.posix.basename(rel);
  const inDir = (dir) => rel.startsWith(dir + '/');

  // Файлы сервисных блоков лежат в src/blocks/<имя>/ (этап 4): блок — имя папки.
  const blockDir = /^src\/blocks\/([^/]+)\//.exec(rel);
  if (blockDir) return { block: blockDir[1], remark: '' };

  if (inDir('src/app')) {
    return name === 'boot.js'
      ? { block: 'shell', remark: 'boot.js относится к shell' }
      : { block: 'kernel', remark: '' };
  }
  if (rel === 'src/core/env.js' || rel === 'src/core/history.js') return { block: 'kernel', remark: '' };
  if (['geom.js', 'csg.js', 'mesh.js', 'loft.js'].includes(name) && inDir('src/core')) {
    return { block: 'geometry', remark: '' };
  }
  if (rel === 'src/core/document.js' || rel === 'src/core/xt.js') return { block: 'model', remark: '' };
  if (inDir('src/core')) return { block: 'model', remark: 'уточнить' };
  if (inDir('src/commands')) return { block: 'commands', remark: '' };
  if (inDir('src/view2d')) return { block: 'view2d', remark: '' };
  if (inDir('src/view3d')) return { block: 'view3d', remark: '' };
  if (rel === 'src/docs/spec.js') return { block: 'spec', remark: '' };
  if (rel === 'src/docs/validation.js') return { block: 'checks', remark: '' };
  if (inDir('src/docs')) return { block: 'unassigned', remark: 'правило не задано' };
  if (inDir('src/io')) {
    if (name.includes('converter') || name.includes('asset')) {
      return { block: 'catalog', remark: 'по имени файла (converter/asset)' };
    }
    return { block: 'io', remark: '' };
  }
  if (inDir('src/drafting')) return { block: 'drafting', remark: '' };
  if (inDir('src/elements')) {
    return FINISH_ELEMENTS.has(name)
      ? { block: 'finishes', remark: '' }
      : { block: 'building', remark: '' };
  }
  if (inDir('src/interior')) {
    return FINISH_INTERIOR.has(name)
      ? { block: 'finishes', remark: '' }
      : { block: 'furniture', remark: '' };
  }
  if (inDir('src/mep/electrical')) return { block: 'electrical', remark: '' };
  if (inDir('src/mep/plumbing')) return { block: 'plumbing', remark: '' };
  if (inDir('src/mep/heating')) return { block: 'heating', remark: '' };
  if (inDir('src/mep/hvac')) return { block: 'hvac', remark: '' };
  if (inDir('src/mep')) return { block: 'routing', remark: 'общие части mep, уточнить' };
  if (inDir('src/views') || inDir('src/sheets') || inDir('src/ar')) return { block: 'views', remark: '' };
  if (inDir('src/ui')) return { block: 'shell', remark: '' };
  if (inDir('src/agent')) return { block: 'agent', remark: '' };
  if (inDir('src/samples')) return { block: 'samples', remark: 'демо-проекты, вне блоков' };
  return { block: 'unassigned', remark: 'правило не задано' };
}

// Header: "/**", then the path line (line 2), then the description.
// The line right after the path is usually a bare " *", so the first non-empty text line is taken.
function readHeader(lines, rel) {
  const notes = [];
  let description = '';
  if (lines[0] === undefined || lines[0].trim() !== '/**') {
    return { description, notes: ['нет шапки'] };
  }
  const pathLine = (lines[1] || '').replace(/^\s*\*\s?/, '').trim();
  const relNoSrc = rel.replace(/^src\//, '');
  let start = 2;
  if (/^[\w\-./]+\.js$/.test(pathLine)) {
    if (pathLine !== relNoSrc && pathLine !== rel) {
      notes.push(`строка пути в шапке: «${pathLine}»`);
    }
  } else {
    notes.push('нет строки пути в шапке');
    start = 1;
  }
  for (let i = start; i < lines.length; i++) {
    const raw = lines[i];
    if (raw.trim().endsWith('*/') && !raw.trim().startsWith('*')) break;
    const text = raw.replace(/^\s*\*\s?/, '').replace(/\*\/\s*$/, '').trim();
    if (raw.trim() === '*/' || raw.trim().startsWith('*/')) break;
    if (text) {
      description = text;
      break;
    }
  }
  if (!description) notes.push('описание в шапке пустое');
  return { description, notes };
}

function countLines(text) {
  if (text.length === 0) return 0;
  const nl = text.split('\n').length - 1;
  return text.endsWith('\n') ? nl : nl + 1;
}

function walk(dir, acc) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      if (full === path.join(SRC, 'styles')) continue;
      walk(full, acc);
    } else if (ent.isFile() && ent.name.endsWith('.js')) {
      acc.push(full);
    }
  }
  return acc;
}

function collectFiles() {
  const abs = walk(SRC, []).sort();
  return abs.map((full) => {
    const rel = path.relative(ROOT, full).split(path.sep).join('/');
    const text = fs.readFileSync(full, 'utf8');
    const lines = text.split('\n').map((l) => l.replace(/\r$/, ''));
    const { block, remark } = classify(rel);
    const { description, notes } = readHeader(lines, rel);
    let exports = 0;
    let imports = 0;
    for (const l of lines) {
      if (/^export\s/.test(l)) exports++;
      if (/^import\s/.test(l)) imports++;
    }
    const allNotes = [remark, ...notes].filter(Boolean);
    if (exports === 0) allNotes.push('нет export');
    return {
      path: rel,
      lines: countLines(text),
      exports,
      imports,
      block,
      remark: allNotes.join('; '),
      description,
    };
  });
}

function blockSortKey(b) {
  const i = BLOCK_ORDER.indexOf(b);
  return i === -1 ? BLOCK_ORDER.length : i;
}

function groupBlocks(files) {
  const map = new Map();
  for (const f of files) {
    if (!map.has(f.block)) map.set(f.block, []);
    map.get(f.block).push(f);
  }
  const blocks = [...map.entries()].map(([block, fs_]) => ({
    block,
    files: fs_.length,
    lines: fs_.reduce((s, f) => s + f.lines, 0),
    top5: [...fs_].sort((a, b) => b.lines - a.lines || a.path.localeCompare(b.path)).slice(0, 5),
  }));
  blocks.sort((a, b) => blockSortKey(a.block) - blockSortKey(b.block) || a.block.localeCompare(b.block));
  return blocks;
}

const esc = (s) => String(s).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');

function renderMarkdown(files, blocks) {
  const total = files.reduce((s, f) => s + f.lines, 0);
  const big = files.filter((f) => f.lines > LIMIT_FILE).sort((a, b) => b.lines - a.lines);
  const bigBlocks = blocks.filter((b) => b.lines > LIMIT_BLOCK);
  const out = [];
  out.push('# Аудит: инвентаризация src/**/*.js (этап 0)');
  out.push('');
  out.push(`Сгенерировано скриптом \`tools/audit-inventory.js\`. Файлов: ${files.length}, строк: ${total}. Каталог \`src/styles\` исключён.`);
  out.push('');
  out.push(`Лимиты ТЗ: ${LIMIT_FILE} строк на файл, ${LIMIT_BLOCK} строк на блок. Файлов больше лимита: ${big.length}. Блоков больше лимита: ${bigBlocks.length}.`);
  out.push('');
  out.push('## 1. Сводка по предлагаемым блокам');
  out.push('');
  out.push('| Блок | Файлов | Строк | 5 самых больших файлов |');
  out.push('|---|---:|---:|---|');
  for (const b of blocks) {
    const top = b.top5.map((f) => `${esc(f.path)} (${f.lines})`).join('<br>');
    out.push(`| ${b.block} | ${b.files} | ${b.lines} | ${top} |`);
  }
  out.push('');
  out.push('## 2. Файлы больше 1500 строк и блоки больше 8000 строк');
  out.push('');
  out.push('| Файл | Строк | Блок |');
  out.push('|---|---:|---|');
  for (const f of big) out.push(`| ${esc(f.path)} | ${f.lines} | ${f.block} |`);
  if (big.length === 0) out.push('| нет | | |');
  out.push('');
  out.push('| Блок | Строк | Превышение |');
  out.push('|---|---:|---:|');
  for (const b of bigBlocks) out.push(`| ${b.block} | ${b.lines} | +${b.lines - LIMIT_BLOCK} |`);
  if (bigBlocks.length === 0) out.push('| нет | | |');
  out.push('');
  out.push('## 3. Полная таблица файлов');
  out.push('');
  out.push('Сортировка: по блоку, затем по пути.');
  out.push('');
  out.push('| path | строк | export | import | блок | примечание | описание |');
  out.push('|---|---:|---:|---:|---|---|---|');
  const sorted = [...files].sort((a, b) =>
    blockSortKey(a.block) - blockSortKey(b.block) || a.block.localeCompare(b.block) || a.path.localeCompare(b.path));
  for (const f of sorted) {
    out.push(`| ${esc(f.path)} | ${f.lines} | ${f.exports} | ${f.imports} | ${f.block} | ${esc(f.remark)} | ${esc(f.description)} |`);
  }
  out.push('');
  return out.join('\n');
}

function main() {
  const files = collectFiles();
  const blocks = groupBlocks(files);
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUT_DIR, 'inventory.md'), renderMarkdown(files, blocks), 'utf8');
  const json = files.map((f) => ({
    path: f.path,
    lines: f.lines,
    exports: f.exports,
    imports: f.imports,
    block: f.block,
    remark: f.remark,
    description: f.description,
  }));
  fs.writeFileSync(path.join(OUT_DIR, 'inventory.json'), JSON.stringify(json, null, 2) + '\n', 'utf8');
  const over = files.filter((f) => f.lines > LIMIT_FILE).length;
  const overBlocks = blocks.filter((b) => b.lines > LIMIT_BLOCK).map((b) => b.block);
  console.log(`files=${files.length} lines=${files.reduce((s, f) => s + f.lines, 0)} over1500=${over} blocksOver8000=${overBlocks.join(',') || 'none'}`);
  for (const b of blocks) console.log(`${b.block}\tfiles=${b.files}\tlines=${b.lines}`);
}

main();
