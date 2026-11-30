#!/usr/bin/env node
// Проверка связей между модулями src/app/: каждое имя, которое модуль берёт
// у другого, должно быть явно импортировано, а импортируемое — экспортировано.
// Типы JS-кода не проверяются: только имена и import/export.
//
//   node build/check-imports.mjs      (нужен пакет typescript: npm install)

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const order = JSON.parse(readFileSync(join(ROOT, 'src/build-order.json'), 'utf8'));
const files = [
  ...order.modules.map(m => join(ROOT, 'src/app', m)),
  join(ROOT, 'src/types/globals.d.ts'),
];

const program = ts.createProgram(files, {
  allowJs: true,
  checkJs: true,
  noEmit: true,
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  lib: ['lib.es2023.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'],
  types: [],
});

// Только ошибки связей. Остальные (типы) пока игнорируем: код — обычный JS.
const CODES = new Set([
  2304, // Cannot find name
  2552, // Cannot find name. Did you mean…
  2305, // Module has no exported member
  2724, // has no exported member named … Did you mean
  2307, // Cannot find module
  2440, // Import declaration conflicts with local declaration
  2300, // Duplicate identifier
  2451, // Cannot redeclare block-scoped variable
  2393, // Duplicate function implementation
]);

const diags = ts.getPreEmitDiagnostics(program).filter(d => CODES.has(d.code));
for (const d of diags) {
  const msg = ts.flattenDiagnosticMessageText(d.messageText, '\n');
  if (d.file) {
    const { line, character } = d.file.getLineAndCharacterOfPosition(d.start);
    console.error(`${d.file.fileName.replace(ROOT + '/', '')}:${line + 1}:${character + 1}  TS${d.code}  ${msg}`);
  } else console.error(`TS${d.code}  ${msg}`);
}
if (diags.length) {
  console.error(`\nОшибок связей между модулями: ${diags.length}`);
  process.exit(1);
}
console.log(`OK: связи между ${order.modules.length} модулями в порядке`);
