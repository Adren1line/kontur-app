#!/usr/bin/env node
// Сборка Контура: склеивает src/ в один index.html в корне репозитория
// (его и отдаёт GitHub Pages). Без внешних зависимостей — нужен только Node 18+.
//
//   node build/build.mjs            → index.html
//   node build/build.mjs --check    → собрать в памяти и сравнить с index.html;
//                                     ошибка, если index.html правили руками или забыли пересобрать
//
// Что делает:
//  1. Подставляет в src/index.template.html стили, стартовую библиотеку,
//     конвертер (в base64), библиотеки three.js и модули приложения
//     в порядке из src/build-order.json.
//  2. Пересчитывает хеши sha256 встроенных скриптов в Content-Security-Policy.
//     Без этого браузер откажется выполнять изменённый код.

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src');
const read = p => readFileSync(join(SRC, p), 'utf8');

const order = JSON.parse(read('build-order.json'));

// --- модули приложения ---
// Исходники — ES-модули с явными import/export. Пока сборка склеивает их в
// один общий scope в порядке build-order.json, как раньше: убирает блок import
// в начале файла и слово export перед объявлениями. Связи между модулями
// проверяет build/check-imports.mjs.
const IMPORTS_BLOCK = /^(?:import \{[^}]*\} from '[^']+';\n)+\n/;
const EXPORT_PREFIX = /^export (?=(?:async function|function|class|const|let|var)\b)/gm;
const toScope = code => code.replace(IMPORTS_BLOCK, '').replace(EXPORT_PREFIX, '');

let app = "\n(()=>{\n'use strict';\n\n";
for (const m of order.modules) {
  const p = join('app', m);
  if (!existsSync(join(SRC, p))) throw new Error('Нет модуля из build-order.json: ' + p);
  app += `// ===== ${m} =====\n` + toScope(read(p));
}
app += '\n})();\n';

// --- шаблон ---
let html = read('index.template.html');
const put = (key, val) => {
  if (!html.includes(key)) throw new Error('В шаблоне нет метки ' + key);
  html = html.split(key).join(val);
};
put('{{STYLE}}', read('styles/app.css'));
put('{{CONVERTER_B64}}', Buffer.from(read('converter/converter.html'), 'utf8').toString('base64'));
put('{{STARTER}}', read('data/starter.json'));
for (const v of order.vendor) put(`{{VENDOR:${v}}}`, read(join('vendor', v)));
put('{{APP}}', app);

// --- Content-Security-Policy: хеши всех исполняемых встроенных скриптов ---
const inlineScripts = text =>
  [...text.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const sha = s => "'sha256-" + createHash('sha256').update(s, 'utf8').digest('base64') + "'";
const hashes = [];
for (const s of [...inlineScripts(html), ...inlineScripts(read('converter/converter.html'))]) {
  const h = sha(s);
  if (!hashes.includes(h)) hashes.push(h);
}
// хеши, которые нужно сохранить, хотя скрипта для них в сборке нет (оставлены из прежней версии)
for (const h of order.cspExtraHashes || []) if (!hashes.includes(h)) hashes.push(h);
html = html.replace(/script-src (?:'sha256-[^']+' )+/, 'script-src ' + hashes.join(' ') + ' ');

// --- запись / проверка ---
if (process.argv.includes('--check')) {
  const ref = readFileSync(join(ROOT, 'index.html'), 'utf8');
  if (ref === html) {
    console.log('OK: сборка совпадает с index.html байт в байт');
  } else {
    let i = 0;
    while (i < ref.length && ref[i] === html[i]) i++;
    console.error('Отличие с позиции', i, '\nбыло:  ', JSON.stringify(ref.slice(i, i + 120)), '\nстало: ', JSON.stringify(html.slice(i, i + 120)));
    process.exit(1);
  }
} else {
  writeFileSync(join(ROOT, 'index.html'), html);
  console.log(`index.html — ${(Buffer.byteLength(html) / 1048576).toFixed(2)} МБ, модулей: ${order.modules.length}, хешей CSP: ${hashes.length}`);
}
