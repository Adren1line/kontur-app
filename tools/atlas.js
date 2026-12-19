#!/usr/bin/env node
// «Атлас проекта»: собирает один самодостаточный офлайн-файл dist/atlas.html — проект как ядро и блоки-«нейроны» по слоям, зависимости,
// карточки блоков из готовых паспортов и указателя, хуки (docs/atlas-hooks.json), черновик изменения, дорожная карта, исходники, выгрузки, база знаний, правила.
// Данные берутся из файлов репозитория (block.json, BLOCK.md, docs/index/*, tests/blocks.json, ROADMAP, RULES …), код программы атлас только читает.
//   node tools/atlas.js            собрать dist/atlas.html и обновить таблицу «Готовые ответы» в docs/NAVIGATION.md из docs/atlas-hooks.json
//   node tools/atlas.js --check    файл и таблица актуальны (код 1, если нет); без dist/atlas.html проверяется только таблица и разбор данных
//   node tools/atlas.js --stats    числа: блоков, связей, хуков, размер
// Детерминизм: одни и те же входы дают тот же файл; дата сборки стоит в одном месте (ATLAS_DATE=ГГГГ-ММ-ДД её фиксирует).
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'dist', 'atlas.html');
const HOOKS_FILE = path.join(ROOT, 'docs', 'atlas-hooks.json');
const DELIV_FILE = path.join(ROOT, 'docs', 'atlas-deliverables.json');
const NAV_FILE = path.join(ROOT, 'docs', 'NAVIGATION.md');
const NAV_BEGIN = '<!-- atlas:answers:begin -->', NAV_END = '<!-- atlas:answers:end -->';

const rd = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const ex = p => fs.existsSync(path.join(ROOT, p));
/** Убирает из текста то, чего в атласе быть не должно: адреса почты и имя учётной записи репозитория. */
const scrub = s => String(s).replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '…').replace(/Adren1line\/kontur-app/gi, 'репозиторий проекта').replace(/adren1line\.github\.io\/kontur-app/gi, 'страница проекта').replace(/Adren1line/gi, 'владелец');
const rankOf = l => ({ '0': 0, '1': 1, '2': 2, '3a': 3, '3b': 4, '4': 5, '5': 6 })[String(l)];

/** Разбивает строку таблицы Markdown на ячейки (экранированная `\|` остаётся в тексте как `|`). */
function splitRow(line) {
  const t = line.trim().replace(/^\|/, '').replace(/\|$/, '').replace(/\\\|/g, '\u0001');
  return t.split('|').map(c => c.replace(/\u0001/g, '|').trim());
}
/** Строки данных всех таблиц текста (без шапки и разделителя). */
function tableRows(text) {
  const rows = []; let head = null;
  for (const l of text.split('\n')) {
    if (!/^\s*\|/.test(l)) { head = null; continue; }
    const c = splitRow(l);
    if (c.every(x => /^:?-{2,}:?$/.test(x))) continue;
    if (!head) { head = c; continue; }
    rows.push(c);
  }
  return rows;
}
/** Разделы Markdown по заголовку уровня `lvl`: Map(заголовок → текст). */
function sections(md, lvl = 2) {
  const re = new RegExp('^' + '#'.repeat(lvl) + ' (.*)$', 'gm'), out = new Map(); let m, prev = null, at = 0;
  while ((m = re.exec(md))) { if (prev !== null) out.set(prev, md.slice(at, m.index)); prev = m[1].trim(); at = m.index + m[0].length; }
  if (prev !== null) out.set(prev, md.slice(at));
  return out;
}
const bullets = t => t.split('\n').filter(l => /^- /.test(l)).map(l => l.slice(2).trim());
const unq = s => String(s).replace(/^`|`$/g, '');
const clip = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

/** Номер версии для сортировки: «59.167» → [59,167]. */
const verKey = v => (String(v).match(/\d+/g) || []).map(Number);
const verCmp = (a, b) => { const x = verKey(a), y = verKey(b); for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (y[i] || 0) - (x[i] || 0); if (d) return d; } return 0; };

/** Журнал версий: «## vX — заголовок» → [{v, title, text}] из одного Markdown-файла. */
function versionsOf(md) {
  const out = [], re = /^## (v[0-9][^\s]*)\s*(?:—\s*)?(.*)$/gm; let m, prev = null;
  const marks = [];
  while ((m = re.exec(md))) marks.push({ v: m[1], title: m[2].trim(), at: m.index, end: m.index + m[0].length });
  marks.forEach((k, i) => out.push({ v: k.v, title: k.title, text: md.slice(k.end, i + 1 < marks.length ? marks[i + 1].at : md.length) }));
  return out;
}

/** Блоки: манифесты, паспорта (BLOCK.md), указатель по файлам (docs/index/<блок>.md). */
function readBlocks(A) {
  const blocks = [];
  for (const m of A.manifests) {
    const b = { name: m.name, title: m.title, layer: String(m.layer), depends: m.depends || [], owns: { types: (m.owns && m.owns.types) || [], doc: (m.owns && m.owns.doc) || [] }, notes: scrub(m.notes || ''), manifestFiles: (m.files || []).length };
    const bm = ex(`src/blocks/${m.name}/BLOCK.md`) ? rd(`src/blocks/${m.name}/BLOCK.md`) : '';
    const sec = sections(bm);
    const get = pre => { for (const [k, v] of sec) if (k.startsWith(pre)) return v; return ''; };
    b.purpose = scrub(get('Назначение').replace(/<!--[\s\S]*?-->/g, '').replace(/<!--[\s\S]*$/, '').trim());
    if (!b.purpose) b.purpose = scrub(bm.split('<!-- auto:begin')[0].split('\n').filter(l => l.trim() && !/^(#|Слой:|Тесты в блоке|Примечание из манифеста)/.test(l)).join('\n\n').trim());
    b.invariants = bullets(get('Инварианты')).map(scrub);
    b.tasks = bullets(get('Типовые задачи')).map(scrub);
    b.api = tableRows(get('Публичный API')).map(r => [unq(r[0]), unq(r[1]).replace(/^src\//, ''), r[2] || '']);
    b.data = tableRows(get('Данные')).map(r => r.map(unq));
    b.depsTable = tableRows(get('Зависимости')).map(r => r.map(unq));
    b.violTable = tableRows(get('Нарушения границ')).map(r => r.map(unq));
    b.events = get('События').trim().split('\n').filter(Boolean).map(s => s.trim());
    // файлы и функции из указателя
    const idx = ex(`docs/index/${m.name}.md`) ? rd(`docs/index/${m.name}.md`) : '';
    b.files = [];
    const parts = idx.split(/^### /m).slice(1);
    for (const p of parts) {
      const head = p.split('\n')[0], hm = head.match(/^(\S+) \((\d+) строк/);
      if (!hm) continue;
      const lines = p.split('\n').slice(1);
      const desc = (lines.find(l => l.trim() && !l.startsWith('|')) || '').trim();
      const fn = [];
      for (const l of lines) {
        if (!/^\| `/.test(l)) continue;
        const c = splitRow(l);
        fn.push([unq(c[0]), +c[1] || 0, c[2] === 'э' ? 'э' : c[2] === 'в' ? 'в' : '', c[3] || '']);
      }
      b.files.push({ p: hm[1], loc: +hm[2], desc: scrub(desc), fn });
    }
    if (!b.files.length) {
      // docs/index/<блок>.md занят другим указателем (у блока commands — список команд): файлы берутся из разбора модулей, функций нет
      b.files = A.mods.filter(x => x.block === m.name).map(x => ({ p: x.path, loc: x.loc, desc: '', fn: [] })).sort((x, y) => (x.p < y.p ? -1 : 1));
      b.indexMissing = true;
    }
    blocks.push(b);
  }
  return blocks;
}

/** Хуки из docs/atlas-hooks.json: проверка формы, привязка к ядру, слоям и блокам. */
function readHooks(blockNames, layerIds) {
  const j = JSON.parse(fs.readFileSync(HOOKS_FILE, 'utf8'));
  const errs = [], seen = new Set();
  for (const h of j.hooks) {
    if (seen.has(h.id)) errs.push('повтор id ' + h.id); seen.add(h.id);
    const t = h.target || {};
    if (t.kind === 'block' && !blockNames.includes(t.name)) errs.push(`${h.id}: нет блока ${t.name}`);
    else if (t.kind === 'layer' && !layerIds.includes(t.name)) errs.push(`${h.id}: нет слоя ${t.name}`);
    else if (!['block', 'layer', 'core'].includes(t.kind)) errs.push(`${h.id}: неизвестная привязка`);
    for (const k of ['id', 'title', 'when', 'where', 'how']) if (typeof h[k] !== 'string') errs.push(`${h.id}: нет поля ${k}`);
    if (!Array.isArray(h.tests) || !Array.isArray(h.rules)) errs.push(`${h.id}: tests и rules — списки`);
  }
  return { hooks: j.hooks, errs, meta: { version: j.version, note: j.note } };
}

/** Таблица «Готовые ответы» для NAVIGATION.md: строки хуков с признаком nav. */
function navTable(hooks) {
  const esc = s => s.replace(/\|/g, '\\|');
  const rows = hooks.filter(h => h.nav).map(h => `| ${esc(h.title)} | ${esc(h.how)} |`);
  return ['| Задача | Где и как |', '|---|---|', ...rows].join('\n');
}
/** Приводит таблицу в docs/NAVIGATION.md к docs/atlas-hooks.json; возвращает true, если файл менялся (при write=false — только сверяет). */
function syncNavigation(hooks, write) {
  const src = fs.readFileSync(NAV_FILE, 'utf8');
  const a = src.indexOf(NAV_BEGIN), b = src.indexOf(NAV_END);
  if (a < 0 || b < a) throw new Error('в docs/NAVIGATION.md нет меток ' + NAV_BEGIN);
  const next = src.slice(0, a + NAV_BEGIN.length) + '\n' + navTable(hooks) + '\n' + src.slice(b);
  if (next === src) return false;
  if (write) fs.writeFileSync(NAV_FILE, next);
  return true;
}

/** Дерево папки: файлы с размером и числом строк; каталоги с числом файлов больше `cap` сворачиваются в счётчик. */
function walkTree(rel, ownerOf, opts = {}) {
  const abs = path.join(ROOT, rel), cap = opts.cap || 80;
  const node = { n: path.basename(rel), t: 'd', c: [] };
  let list = [];
  try { list = fs.readdirSync(abs, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)); } catch (e) { return node; }
  const files = list.filter(d => d.isFile());
  if (files.length > cap) {
    let s = 0, l = 0;
    for (const d of files) { const st = fs.statSync(path.join(abs, d.name)); s += st.size; if (/\.(js|md|json|css|html|txt|py|sh)$/.test(d.name)) l += (fs.readFileSync(path.join(abs, d.name), 'utf8').match(/\n/g) || []).length; }
    node.k = files.length; node.s = s; node.l = l; node.sample = files.slice(0, 3).map(d => d.name);
  } else for (const d of files) {
    const p = rel + '/' + d.name, st = fs.statSync(path.join(abs, d.name));
    const f = { n: d.name, t: 'f', s: st.size };
    if (/\.(js|md|json|css|html|txt|py|sh|jsonl)$/.test(d.name) && st.size < 4e6) f.l = (fs.readFileSync(path.join(abs, d.name), 'utf8').match(/\n/g) || []).length;
    const o = ownerOf(p); if (o) f.b = o;
    node.c.push(f);
  }
  for (const d of list) {
    if (!d.isDirectory() || ['node_modules', 'out', '.git', 'dist', 'worktrees'].includes(d.name)) continue;
    node.c.push(walkTree(rel + '/' + d.name, ownerOf, opts));
  }
  return node;
}
const sumTree = n => { if (n.t === 'f') return { f: 1, s: n.s || 0, l: n.l || 0 }; let f = n.k || 0, s = n.s || 0, l = n.l || 0; for (const c of n.c || []) { const x = sumTree(c); f += x.f; s += x.s; l += x.l; } n.F = f; n.S = s; n.L = l; return { f, s, l }; };

/** Первый заголовок и шапка заметки базы знаний. */
function noteInfo(file) {
  const t = fs.readFileSync(file, 'utf8');
  const h = (t.match(/^# (.+)$/m) || [])[1] || path.basename(file, '.md');
  const fm = (t.match(/^---\n([\s\S]*?)\n---/) || [])[1] || '';
  const upd = (fm.match(/^updated:\s*(\S+)/m) || [])[1] || '';
  return { n: path.basename(file, '.md'), title: scrub(h), upd, sz: t.length };
}
/** Дерево «Базы знаний Контур»: папки, заметки с заголовками; журнал — последние записи. */
function readKb() {
  const base = path.join(ROOT, 'База знаний Контур');
  const walk = dir => {
    const out = { n: path.basename(dir), c: [] };
    for (const d of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      if (d.name.startsWith('.')) continue;
      if (d.isDirectory()) out.c.push(walk(path.join(dir, d.name)));
      else if (d.name.endsWith('.md')) out.c.push({ t: 'f', ...noteInfo(path.join(dir, d.name)) });
      else out.c.push({ t: 'f', n: d.name, title: d.name, upd: '', sz: fs.statSync(path.join(dir, d.name)).size });
    }
    return out;
  };
  if (!fs.existsSync(base)) return { tree: null, journal: [] };
  const jf = path.join(base, '99 История', 'Журнал базы знаний.md');
  let journal = [];
  if (fs.existsSync(jf)) {
    const rows = tableRows(fs.readFileSync(jf, 'utf8'));
    journal = rows.filter(r => /^\d+$/.test(r[0])).slice(-30).reverse().map(r => ({ id: r[0], date: r[1], ver: r[2], text: clip(scrub(r[3] || ''), 360), note: clip(scrub(r[4] || ''), 120) }));
  }
  return { tree: walk(base), journal };
}

/** Правила: таблицы R, C, D, T из RULES.md, оглавление CLAUDE.md, навыки .claude/skills. */
function readRules() {
  const rules = [], md = rd('docs/RULES.md');
  for (const [h, t] of sections(md)) for (const r of tableRows(t)) if (/^[RCDT]\d+$/.test(r[0])) rules.push({ id: r[0], sec: h.replace(/^\d+\.\s*/, ''), text: scrub(r[1]), how: scrub(r[2] || '') });
  const layers = [];
  for (const r of tableRows(sections(md).get('1. Архитектура') || '')) if (/^(0|1|2|3a|3b|4|5)$/.test(r[0])) layers.push({ id: r[0], blocks: r[1], role: r[2] });
  const claude = [];
  for (const [h, t] of sections(rd('CLAUDE.md'))) claude.push({ h: scrub(h), lines: t.split('\n').filter(l => /^(- |\*\*|[A-Za-zА-Яа-я`])/.test(l.trim())).slice(0, 3).map(l => clip(scrub(l.trim()), 200)) });
  const skills = [];
  const sd = path.join(ROOT, '.claude', 'skills');
  if (fs.existsSync(sd)) for (const d of fs.readdirSync(sd).sort()) {
    const f = path.join(sd, d, 'SKILL.md'); if (!fs.existsSync(f)) continue;
    const t = fs.readFileSync(f, 'utf8'), fm = (t.match(/^---\n([\s\S]*?)\n---/) || [])[1] || '';
    skills.push({ name: (fm.match(/^name:\s*(.+)$/m) || [])[1] || d, desc: scrub((fm.match(/^description:\s*(.+)$/m) || [])[1] || ''), steps: [...t.matchAll(/^\d+\. \*\*([^*]+)\*\*/gm)].map(m => m[1].replace(/:$/, '')) });
  }
  return { rules, layers, claude, skills };
}

/** Даты версий по сообщениям коммитов «vX.Y: …» (если рабочая папка — репозиторий git). */
function versionDates() {
  const out = {};
  try {
    const log = cp.execFileSync('git', ['log', '--format=%cs|%s'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 26 });
    for (const l of log.split('\n')) { const m = l.match(/^(\d{4}-\d\d-\d\d)\|v(\d+(?:\.\d+)*)\b/); if (m && (!out[m[2]] || m[1] < out[m[2]])) out[m[2]] = m[1]; }
  } catch (e) { /* не репозиторий — без дат */ }
  return out;
}

/** Все данные атласа (без даты сборки). */
function collect() {
  const { compute } = require('./boundaries.js');
  const { A, V } = compute();
  const pkg = JSON.parse(rd('package.json'));
  const blocks = readBlocks(A);
  const byName = new Map(blocks.map(b => [b.name, b]));
  const rules = readRules();

  // слои: роль из таблицы RULES.md
  const layerIds = ['0', '1', '2', '3a', '3b', '4', '5'];
  const layers = layerIds.map(id => ({ id, rank: rankOf(id), role: ((rules.layers.find(l => l.id === id) || {}).role || ''), blocks: blocks.filter(b => b.layer === id).map(b => b.name) }));

  // файлы
  const blockOfFile = new Map();
  for (const m of A.mods) blockOfFile.set(m.path, m.block || ((m.rel.match(/^blocks\/([^/]+)\//) || [])[1]) || null);
  const files = A.mods.map(m => m.path).sort();
  const fidx = new Map(files.map((p, i) => [p, i]));
  const fedges = [];
  for (const e of A.edges) {
    const a = fidx.get('src/' + e.from + '.js'), b = fidx.get('src/' + e.to + '.js');
    if (a == null || b == null || a === b) continue;
    fedges.push([a, b, e.names.slice(0, 12)]);
  }
  fedges.sort((x, y) => x[0] - y[0] || x[1] - y[1]);

  // связи блоков: агрегат импортов и нарушения
  const pair = new Map();
  for (const e of A.edges) {
    if (!e.fromBlock || !e.toBlock || e.fromBlock === e.toBlock) continue;
    const k = e.fromBlock + '>' + e.toBlock;
    const p = pair.get(k) || { a: e.fromBlock, b: e.toBlock, m: new Set(), n: 0, v: {} };
    p.m.add(e.from); p.n += e.names.length; pair.set(k, p);
  }
  const violBy = new Map(); // блок → число ключей нарушений в его модулях
  for (const v of V.values()) {
    violBy.set(v.fromBlock, (violBy.get(v.fromBlock) || 0) + 1);
    if (!['depends', 'layer', '3b', 'cycle', 'entry'].includes(v.kind)) continue;
    const k = v.fromBlock + '>' + v.toBlock;
    const p = pair.get(k); if (p) p.v[v.kind] = (p.v[v.kind] || 0) + v.n;
  }
  const edges = [...pair.values()].sort((x, y) => (x.a + x.b < y.a + y.b ? -1 : 1)).map(p => ({ a: p.a, b: p.b, m: p.m.size, n: p.n, v: p.v, d: (byName.get(p.a).depends || []).includes(p.b) ? 1 : 0 }));
  // нарушения по видам и парам (для карточки)
  const viol = {};
  for (const v of V.values()) { const k = `${v.fromBlock}>${v.toBlock}`; (viol[k] = viol[k] || {})[v.kind] = (viol[k][v.kind] || 0) + v.n; }

  // тесты
  const tmap = JSON.parse(rd('tests/blocks.json'));
  const tests = Object.keys(tmap).sort((a, b) => (parseInt(a) - parseInt(b)) || (a < b ? -1 : 1)).map(f => [f.replace(/\.test\.js$/, ''), tmap[f]]);

  // справочники из docs/index
  const types = tableRows(rd('docs/index/types.md')).filter(r => r.length >= 5).map(r => ({ t: unq(r[0]), name: r[1], block: r[2], xt: r[3], hooks: clip(r[4], 700) }));
  const commands = tableRows(rd('docs/index/commands.md')).filter(r => r.length >= 8).map(r => ({ c: unq(r[0]), al: r[1], id: unq(r[2]), name: clip(r[3], 160), pal: r[4], ctor: unq(r[5]), decl: unq(r[6]), block: r[7] }));
  const dockeys = tableRows(rd('docs/index/doc-keys.md')).filter(r => r.length >= 5).map(r => ({ k: unq(r[0]), owner: r[1], api: clip(r[2], 300), direct: clip(r[3], 200), reads: clip(r[5] || r[4], 200) }));
  const regs = [];
  for (const [h, t] of sections(rd('docs/index/hooks.md'))) {
    const intro = t.split('\n').find(l => l.trim() && !l.startsWith('|')) || '';
    regs.push({ id: unq(h), intro: clip(intro.trim(), 400), n: tableRows(t).length, rows: tableRows(t).slice(0, 12).map(r => r.map(c => clip(c, 90))) });
  }

  // дорожная карта и журнал изменений: версии, упоминание файлов блоков
  const fileToBlock = new Map(); // базовое имя файла → блок (если уникально)
  const dup = new Set();
  for (const b of blocks) for (const f of b.files) { const n = path.basename(f.p); if (fileToBlock.has(n) && fileToBlock.get(n) !== b.name) dup.add(n); else fileToBlock.set(n, b.name); }
  for (const n of dup) fileToBlock.delete(n);
  const blockNames = blocks.map(b => b.name);
  const mentions = text => {
    const s = new Set();
    for (const m of text.matchAll(/blocks\/([a-z0-9]+)\//g)) if (blockNames.includes(m[1])) s.add(m[1]);
    for (const m of text.matchAll(/\b([a-z0-9][\w-]*\.js)\b/g)) { const b = fileToBlock.get(m[1]); if (b) s.add(b); }
    return [...s].sort();
  };
  const rmMd = rd('docs/ROADMAP.md'), clMd = ex('CHANGELOG.md') ? rd('CHANGELOG.md') : '';
  const rmV = versionsOf(rmMd), clV = versionsOf(clMd), dates = versionDates();
  const vmap = new Map();
  for (const x of [...rmV, ...clV]) {
    const key = x.v.replace(/^v/, '');
    const e = vmap.get(key) || { v: key, title: '', sum: '', blocks: new Set(), planned: false };
    if (!e.title && x.title) e.title = scrub(x.title);
    if (!e.sum) e.sum = clip(scrub(x.text.split('\n').map(l => l.replace(/^\s*- /, '').trim()).filter(Boolean).join(' · ').replace(/\*\*/g, '')), 260);
    for (const b of mentions(x.text)) e.blocks.add(b);
    vmap.set(key, e);
  }
  const versions = [...vmap.values()].sort((a, b) => verCmp(a.v, b.v)).map(e => ({ v: e.v, title: e.title, sum: e.sum, blocks: [...e.blocks].sort(), date: dates[e.v] || '' }));
  const secs = sections(rmMd);
  const plan = [];
  for (const [h, t] of secs) if (/^Дальше/.test(h)) for (const b of bullets(t)) plan.push(scrub(b));
  const decisions = bullets(secs.get('Принятые решения') || '').map(b => clip(scrub(b), 300));
  const lastBy = {};
  for (const b of blocks) lastBy[b.name] = versions.filter(v => v.blocks.includes(b.name)).slice(0, 6).map(v => v.v);

  // модели производителей: раздел/тип → число папок
  const models = {};
  const msrc = path.join(ROOT, 'models', 'src');
  if (fs.existsSync(msrc)) for (const s of fs.readdirSync(msrc).sort()) {
    const sd = path.join(msrc, s); if (!fs.statSync(sd).isDirectory()) continue;
    for (const t of fs.readdirSync(sd).sort()) { const td = path.join(sd, t); if (fs.statSync(td).isDirectory()) (models[s] = models[s] || {})[t] = fs.readdirSync(td, { withFileTypes: true }).filter(d => d.isDirectory()).length; }
  }

  // блоки: итоги
  const testsOf = b => tests.filter(t => t[1].includes(b)).map(t => t[0]);
  const groupOf = { kernel: 'Основа', geometry: 'Основа', model: 'Данные', catalog: 'Данные', io: 'Данные', commands: 'Команды', routing: 'Команды', uikit: 'Команды', assembly: 'Инженерия', mep: 'Режимы', view2d: 'Виды', view3d: 'Виды', spec: 'Результат', checks: 'Результат', building: 'Конструкции', drafting: 'Конструкции', electrical: 'Инженерия', plumbing: 'Инженерия', heating: 'Инженерия', hvac: 'Инженерия', network: 'Инженерия', furniture: 'Интерьер', finishes: 'Интерьер', views: 'Листы', shell: 'Оболочка', agent: 'Оболочка', samples: 'Демо' };
  for (const b of blocks) {
    b.group = groupOf[b.name] || 'Прочее';
    b.loc = b.files.reduce((s, f) => s + f.loc, 0);
    b.nfn = b.files.reduce((s, f) => s + f.fn.length, 0);
    b.tests = testsOf(b.name);
    b.testsOwn = tests.filter(t => t[1][0] === b.name).map(t => t[0]);
    b.nviol = violBy.get(b.name) || 0;
    b.models = models[b.name] || null;
    b.versions = lastBy[b.name];
    delete b.manifestFiles;
  }

  // исходники
  const ownerOf = p => blockOfFile.get(p) || ((p.match(/^src\/blocks\/([^/]+)\//) || [])[1]) || null;
  const tree = { n: '', t: 'd', c: [] };
  for (const d of ['src', 'tools', 'tests', 'docs']) tree.c.push(walkTree(d, ownerOf, { cap: 60 }));
  const mt = { n: 'models/src', t: 'd', c: [] };
  for (const [s, ts] of Object.entries(models)) mt.c.push({ n: s, t: 'd', c: [], k: 0, mt: Object.entries(ts).map(([t, n]) => [t, n]), F: Object.values(ts).reduce((a, b) => a + b, 0) });
  tree.c.push(mt);
  for (const c of tree.c) if (c.n !== 'models/src') sumTree(c);
  mt.F = mt.c.reduce((a, b) => a + b.F, 0);

  // ядро: src/core
  const coreFiles = files.filter(p => p.startsWith('src/core/'));
  const core = { files: coreFiles.length, blocks: blocks.filter(b => rankOf(b.layer) <= 1).map(b => b.name) };

  const deliv = JSON.parse(fs.readFileSync(DELIV_FILE, 'utf8'));
  const dl = deliv.items.map(d => ({ ...d, size: !/^dist\//.test(d.file) && ex(d.file) ? fs.statSync(path.join(ROOT, d.file)).size : (d.size || 0) }));
  const { hooks, errs, meta: hooksMeta } = readHooks(blockNames, layerIds);
  if (errs.length) throw new Error('docs/atlas-hooks.json: ' + errs.slice(0, 8).join('; '));

  const kb = readKb();
  return {
    app: 'Контур', version: pkg.version, layers, blocks, edges, viol, files, fedges, tests, types, commands, dockeys, regs,
    roadmap: { versions, plan, decisions }, tree, core, deliv: dl, kb, rules, hooks, hooksMeta, nav: hooks.filter(h => h.nav).map(h => h.id), problems: A.problems.length,
  };
}

/** Страница из шаблона tools/atlas/*: стили, данные и код встраиваются; дата сборки — в одном месте. */
function render(data, date) {
  const dir = path.join(__dirname, 'atlas');
  const rf = f => fs.readFileSync(path.join(dir, f), 'utf8');
  const json = JSON.stringify(data).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  return rf('index.tpl.html').replace('/*__CSS__*/', () => rf('app.css')).replace('/*__DATA__*/', () => json).replace('/*__JS__*/', () => rf('app.js')).replace('__BUILT__', date);
}
const stripDate = s => s.replace(/<meta name="atlas-built" content="[^"]*">/, '');

function main() {
  const args = process.argv.slice(2);
  const check = args.includes('--check');
  const date = process.env.ATLAS_DATE || new Date().toISOString().slice(0, 10);
  // таблица в NAVIGATION.md обновляется до разбора, чтобы размер самого файла в дереве исходников был уже новым
  const stale = syncNavigation(JSON.parse(fs.readFileSync(HOOKS_FILE, 'utf8')).hooks, !check);
  const data = collect();
  const html = render(data, date);
  if (args.includes('--stats')) { console.log(`блоков ${data.blocks.length}, связей ${data.edges.length}, файловых связей ${data.fedges.length}, хуков ${data.hooks.length}, размер ${(Buffer.byteLength(html) / 1048576).toFixed(2)} МБ`); }
  if (check) {
    let bad = false;
    if (stale) { bad = true; console.log('docs/NAVIGATION.md: таблица «Готовые ответы» не соответствует docs/atlas-hooks.json — выполните node tools/atlas.js'); }
    if (fs.existsSync(OUT)) {
      if (stripDate(fs.readFileSync(OUT, 'utf8')) !== stripDate(html)) { bad = true; console.log('dist/atlas.html устарел — выполните node tools/atlas.js'); }
    } else console.log('dist/atlas.html нет (не собран): проверены данные и таблица «Готовые ответы»');
    if (bad) process.exit(1);
    console.log('атлас: ок');
    return;
  }
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, html);
  console.log(`атлас: dist/atlas.html, ${(Buffer.byteLength(html) / 1048576).toFixed(2)} МБ; блоков ${data.blocks.length}, связей блоков ${data.edges.length}, файловых связей ${data.fedges.length}, хуков ${data.hooks.length}${stale ? '; таблица в docs/NAVIGATION.md обновлена' : ''}`);
}
if (require.main === module) main();
module.exports = { collect, render, syncNavigation, navTable, splitRow, tableRows, sections, stripDate, scrub, HOOKS_FILE, DELIV_FILE, NAV_FILE, NAV_BEGIN, NAV_END };
