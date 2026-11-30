// Точки входа блоков: src/blocks/<имя>/index.js — только `export { … } from './файл.js';`, без кода.
// Общие помощники для tools/graph.js, tools/lib/blocks-analysis.js: «модуль — точка входа?» и «имя → модуль, где оно объявлено».
'use strict';
const fs = require('fs'), path = require('path'), acorn = require('acorn');

/** rel вида 'blocks/<имя>/index' → имя блока или null. */
const indexBlockOf = rel => { const m = /^blocks\/([^/]+)\/index$/.exec(rel); return m ? m[1] : null; };

/** Разбор index.js: Map(имя → rel модуля, где объявлено); null, если файла нет. Код вне `export … from` — ошибка. */
function parseIndex(srcDir, rel) {
  const file = path.join(srcDir, rel + '.js');
  if (!fs.existsSync(file)) return null;
  const ast = acorn.parse(fs.readFileSync(file, 'utf8'), { ecmaVersion: 'latest', sourceType: 'module' });
  const map = new Map();
  for (const n of ast.body) {
    if (n.type !== 'ExportNamedDeclaration' || n.declaration || !n.source) throw new Error(`${rel}.js: в index.js допустимы только "export { … } from './файл.js'"`);
    const to = path.posix.normalize(path.posix.join(path.posix.dirname(rel), n.source.value)).replace(/\.js$/, '');
    for (const s of n.specifiers) {
      if (s.local.name !== s.exported.name) throw new Error(`${rel}.js: переименование экспорта (${s.local.name} as ${s.exported.name}) не поддерживается`);
      map.set(s.exported.name, to);
    }
  }
  return map;
}

/** Все index.js под srcDir/blocks: Map(rel индекса → Map(имя → rel объявляющего модуля)). */
function readIndexes(srcDir) {
  const out = new Map(), dir = path.join(srcDir, 'blocks');
  if (!fs.existsSync(dir)) return out;
  for (const d of fs.readdirSync(dir)) {
    const rel = `blocks/${d}/index`, m = parseIndex(srcDir, rel);
    if (m) out.set(rel, m);
  }
  return out;
}
module.exports = { indexBlockOf, parseIndex, readIndexes };
