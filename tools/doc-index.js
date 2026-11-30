#!/usr/bin/env node
// Генератор указателя docs/index/: по задаче найти блок → функцию с точной строкой, не читая исходники целиком.
// Файлы: README.md, <блок>.md (функции и регистрации каждого файла), commands.md, types.md, doc-keys.md, hooks.md.
// Разбор — analyze() из tools/lib/blocks-analysis.js (как tools/block-docs.js), объявления — tools/lib/doc-extract.js.
//   node tools/doc-index.js                    записать docs/index/
//   node tools/doc-index.js --check            код 1, если указатель устарел или появилась НОВАЯ функция без описания (вне базы)
//   node tools/doc-index.js --update-baseline  убрать из tools/doc-baseline.json описанные и удалённые функции (новые не добавляет)
//   node tools/doc-index.js --update-baseline --add-new   то же и добавить в базу новые функции без описания (осознанно)
// Правило: новая функция пишется с однострочным JSDoc. Генерация детерминирована (без дат), код программы не меняется.
'use strict';
const fs = require('fs'), path = require('path');
const { analyze, ROOT } = require('./lib/blocks-analysis.js');
const X = require('./lib/doc-extract.js');
const { cmp, scanModule, keyName, strv, prop, ln, firstSentence } = X;

const OUT = path.join(ROOT, 'docs', 'index');
const BASE = path.join(__dirname, 'doc-baseline.json');
const esc = s => String(s).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
const tbl = (head, rows) => ['| ' + head.join(' | ') + ' |', '|' + head.map(() => '---').join('|') + '|', ...rows.map(r => '| ' + r.map(esc).join(' | ') + ' |')];
const loc = (m, line) => `${m.path}:${line}`;
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);

function build(A) {
  const files = new Map(); // имя файла в docs/index → текст
  const byRel = A.byRel;
  const scan = m => scanModule(m);
  const topByName = m => { if (!m._tbn) { m._tbn = new Map(); for (const t of scan(m).tops) if (!m._tbn.has(t.name)) m._tbn.set(t.name, t); } return m._tbn; };
  /** Имя → { mod, line } : в самом модуле или в модуле, откуда импортировано. */
  const resolve = (m, name) => {
    if (!name) return null;
    const t = topByName(m).get(name);
    if (t) return { mod: m, line: t.line };
    for (const e of m.imports) if (e.names.includes(name)) { const tm = byRel.get(e.to); const tt = tm && topByName(tm).get(name); if (tt) return { mod: tm, line: tt.line }; }
    return null;
  };
  const refText = (m, name) => { const r = resolve(m, name); return r ? `${name} (${loc(r.mod, r.line)})` : name; };

  // кто использует экспорт: 'rel\0имя' → Map(блок → число модулей)
  const used = new Map();
  for (const e of A.edges) {
    if (!e.toBlock || !e.fromBlock || e.toBlock === e.fromBlock) continue;
    for (const n of e.names) {
      const k = e.to + '\0' + n; let b = used.get(k); if (!b) used.set(k, (b = new Map()));
      let s = b.get(e.fromBlock); if (!s) b.set(e.fromBlock, (s = new Set())); s.add(e.from);
    }
  }
  const usedBy = (m, name) => { const b = used.get(m.rel + '\0' + name); return b ? [...b.entries()].map(([bl, s]) => [bl, s.size]).sort((x, y) => y[1] - x[1] || cmp(x[0], y[0])) : []; };
  const inIndex = (m, name) => { const idx = A.byRel.get(`blocks/${m.block}/index`); return !!(idx && idx.reexports && idx.reexports.get(name) === m.rel); };

  // ---------- статистика покрытия ----------
  const stat = { mods: 0, fns: 0, fnsDoc: 0, exp: 0, expDoc: 0, undocumented: [] };
  const rowsOf = new Map(); // rel → строки таблицы
  const regDesc = (m, r) => {
    if (r.desc) return r.desc;
    const fb = r.fn ? '→ ' + r.fn : '';
    switch (r.kind) {
      case 'TN': return r.literal || '';
      case 'specSection': return [r.order != null ? 'порядок ' + r.order : '', r.title ? '«' + r.title + '»' : ''].filter(Boolean).join(', ');
      case 'checkRule': return [r.order != null ? 'порядок ' + r.order : '', r.hasStage ? 'есть stage' : ''].filter(Boolean).join(', ');
      case 'defineTools': { const ti = prop(r.value, 'title'); const t = ti && strv(ti.value); return t ? firstSentence(t.replace(/\s+·\s+[^·]*$/, ''), 140) : ''; }
      default: return fb;
    }
  };
  for (const m of A.mods) {
    const sc = scan(m);
    stat.mods++;
    const rows = [];
    for (const d of sc.decls) {
      const ub = d.exported ? usedBy(m, d.name) : [];
      const pub = d.exported && (ub.length || inIndex(m, d.name));
      const ex = !d.exported ? '—' : pub ? 'э' : 'в';
      let desc = d.desc;
      if (ub.length) desc = (desc ? desc + ' ' : '') + '(' + ub.map(([b, n]) => `${b} ${n}`).join(', ') + ')';
      rows.push({ name: d.name, line: d.line, ex, desc, kind: d.kind });
      if (d.isFn) {
        stat.fns++; if (d.desc) stat.fnsDoc++; else stat.undocumented.push({ key: `${m.path}|${d.name}`, line: d.line, path: m.path });
        if (d.exported) { stat.exp++; if (d.desc) stat.expDoc++; }
      }
    }
    for (const r of sc.regs) {
      if (r.kind === 'bus.emit') continue;
      rows.push({ name: r.name + (r.inFn ? ' в ' + r.inFn : ''), line: r.line, ex: '—', desc: regDesc(m, r), kind: 'reg' });
    }
    rows.sort((a, b) => a.line - b.line || cmp(a.name, b.name));
    rowsOf.set(m.rel, rows);
  }

  // ---------- <блок>.md ----------
  for (const mf of A.manifests) {
    const L = [`# Указатель блока ${mf.name} — ${mf.title || mf.name}`, '',
      `Паспорт блока: \`src/blocks/${mf.name}/BLOCK.md\`. Таблица: объявление — строка в файле — экспорт (э — через index.js блока / используется другими блоками, в — только внутри блока, — нет) — описание (первое предложение комментария над объявлением; для экспорта в скобках блоки-потребители и число их модулей). «Регистрация» — запись в реестр (XT, defineTools, specSection, checkRule, afterChange, migrate.step, …). Читать функцию: \`Read\` с \`offset\` = строка.`, ''];
    for (const f of mf.files || []) {
      const m = A.mods.find(x => x.path === f);
      if (!m) { L.push(`### ${f} (нет файла)`, ''); continue; }
      L.push(`### ${f} (${m.loc} строк)`, '', X.fileHeader(m.code, m.rel), '');
      const rows = rowsOf.get(m.rel);
      if (rows.length) L.push(...tbl(['Имя', 'Строка', 'Экспорт', 'Описание'], rows.map(r => ['`' + r.name + '`', r.line, r.ex, r.desc])), '');
      else L.push('Объявлений верхнего уровня нет.', '');
    }
    files.set(mf.name + '.md', L.join('\n').replace(/\n+$/, '\n'));
  }

  // ---------- данные для commands.md / types.md ----------
  const allRegs = [];
  for (const m of A.mods) for (const r of scan(m).regs) allRegs.push({ m, r });
  const modOf = rel => byRel.get(rel);

  // палитра: WSDEF (ui/workspaces), TLBL, TT; TOOLS (ui/toolbar)
  const wsm = modOf('ui/workspaces'), tbm = modOf('ui/toolbar');
  const objOf = (m, name) => { const t = topByName(m).get(name); return t && t.node.init && t.node.init.type === 'ObjectExpression' ? t.node.init : null; };
  const arrOf = (m, name) => { const t = topByName(m).get(name); return t && t.node.init && t.node.init.type === 'ArrayExpression' ? t.node.init : null; };
  const palette = new Map(); // id → { ws, group, order }
  const wsdef = wsm && arrOf(wsm, 'WSDEF');
  let ord = 0;
  if (wsdef) for (const w of wsdef.elements) {
    const wn = strv(prop(w, 'n').value);
    for (const g of prop(w, 'g').value.elements) {
      const gn = strv(g.elements[0]);
      for (const t of g.elements[1].elements) { const id = strv(t); if (id && !palette.has(id)) palette.set(id, { ws: wn, group: gn, order: ord++ }); }
    }
  }
  const TLBL = new Map(), TT = new Map();
  const tl = wsm && objOf(wsm, 'TLBL');
  if (tl) for (const p of tl.properties) if (p.type === 'Property' && keyName(p) && strv(p.value) != null) TLBL.set(keyName(p), strv(p.value));
  const tools = tbm && arrOf(tbm, 'TOOLS');
  if (tools) for (const e of tools.elements) if (e && e.type === 'ArrayExpression' && strv(e.elements[0]) && strv(e.elements[1])) TT.set(strv(e.elements[0]), strv(e.elements[1]));
  for (const { r } of allRegs) if (r.kind === 'defineTools') { const ti = prop(r.value, 'title'); if (ti && strv(ti.value)) TT.set(r.id, strv(ti.value)); }
  const fullTitle = id => (TT.has(id) ? TT.get(id).replace(/\s*·[^·]*$/, '').trim() : '');

  // ---------- commands.md ----------
  const cmds = [];
  const addCmd = (m, id, obj, line) => {
    if (!obj || obj.type !== 'ObjectExpression') return;
    const tN = prop(obj, 't'), mN = prop(obj, 'm'), aN = prop(obj, 'a');
    let ctor = null, ctorName = '';
    if (mN) {
      const v = mN.value;
      if (v.type === 'Identifier') { ctorName = v.name; ctor = resolve(m, v.name); }
      else {
        // () => mkOpening('door') / { zoomExtents(); return null; }: первый вызов именованной функции, объявленной в проекте
        const calls = [];
        (function walk(n) { if (!n || typeof n.type !== 'string') return; if (n.type === 'CallExpression' && n.callee.type === 'Identifier') calls.push(n.callee.name); for (const k in n) { if (k === 'parent' || k === 'loc' || k === 'range') continue; const c = n[k]; if (Array.isArray(c)) c.forEach(walk); else if (c && typeof c.type === 'string') walk(c); } })(v.body || v);
        for (const c of calls) { const r = resolve(m, c); if (r) { ctorName = c + '()'; ctor = r; break; } }
        if (!ctor) ctorName = '(встроена)';
      }
    }
    cmds.push({ id, t: tN ? strv(tN.value) || '?' : '?', a: aN && aN.value.type === 'ArrayExpression' ? aN.value.elements.map(strv).filter(x => x != null) : [], ctorName, ctor, reg: loc(m, line), block: (m.block !== 'commands' ? m.block : ctor ? ctor.mod.block : m.block) || '' });
  };
  const cm = modOf('blocks/commands/commands'), cmdsObj = cm && objOf(cm, 'CMDS');
  if (cmdsObj) for (const p of cmdsObj.properties) if (p.type === 'Property' && keyName(p)) addCmd(cm, keyName(p), p.value, ln(p));
  for (const { m, r } of allRegs) if (r.kind === 'defineTools') { const c = prop(r.value, 'command'); if (c) addCmd(m, r.id, c.value, ln(c)); }
  cmds.sort((a, b) => cmp(a.t, b.t) || cmp(a.id, b.id));
  {
    const L = ['# Команды командной строки', '',
      'Команда вводится в командной строке по имени `t` или любому псевдониму (регистр не важен). Источник: `CMDS` (`src/blocks/commands/commands.js`) и `defineTools({ id: { command: {…} } })` в блоках; палитра — `WSDEF` в `src/ui/workspaces.js`, подпись — `TLBL`, название — подсказка кнопки `TT`. «Блок» — блок, где инструмент определён (для `CMDS` в блоке commands — блок конструктора). «Конструктор» — функция `m`, создающая команду (`имя()` — вызов внутри встроенной стрелки); «Регистрация» — строка записи в `CMDS`/`defineTools`. Таблица отсортирована по имени команды.', ''];
    L.push(...tbl(['Команда', 'Псевдонимы', 'id', 'Название', 'Палитра: раздел → группа → «подпись»', 'Конструктор', 'Объявление', 'Блок', 'Регистрация'],
      cmds.map(c => { const p = palette.get(c.id); return ['`' + c.t + '`', c.a.join(', '), c.id, fullTitle(c.id), p ? `${p.ws} → ${p.group} → «${TLBL.get(c.id) || c.id}»` : '—', '`' + c.ctorName + '`', c.ctor ? loc(c.ctor.mod, c.ctor.line) : '—', c.block, c.reg]; })));
    const noCmd = [...palette.keys()].filter(id => !cmds.some(c => c.id === id)).sort(cmp);
    L.push('', `Кнопки палитры без своей команды (${noCmd.length}): ` + (noCmd.map(id => `\`${id}\``).join(', ') || 'нет') + '.');
    files.set('commands.md', L.join('\n') + '\n');
  }

  // ---------- types.md ----------
  const TN = new Map();
  const xtm = modOf('core/xt'), tnObj = xtm && objOf(xtm, 'TN');
  if (tnObj) for (const p of tnObj.properties) if (p.type === 'Property' && keyName(p) && strv(p.value) != null) TN.set(keyName(p), strv(p.value));
  for (const { r } of allRegs) if (r.kind === 'TN' && r.literal) TN.set(r.key, r.literal);
  const xts = allRegs.filter(x => x.r.kind === 'XT').sort((a, b) => cmp(a.r.key, b.r.key));
  const hookCount = new Map(), hookTypes = new Map();
  const xtRows = [];
  for (const { m, r } of xts) {
    const hooks = [];
    if (r.value.type === 'ObjectExpression') for (const p of r.value.properties) {
      if (p.type === 'SpreadElement') { hooks.push('…' + (p.argument.name || 'spread')); continue; }
      const k = keyName(p); if (!k) continue;
      hookCount.set(k, (hookCount.get(k) || 0) + 1);
      if (!hookTypes.has(k)) hookTypes.set(k, []); hookTypes.get(k).push(r.key);
      const v = p.value;
      if (v.type === 'Identifier') hooks.push(`${k} → ${refText(m, v.name)}`);
      else if (v.type === 'Literal') hooks.push(`${k}=${JSON.stringify(v.value)}`);
      else hooks.push(`${k}:${ln(p)}`);
    }
    xtRows.push({ type: r.key, m, r, hooks });
  }
  const typeSet = new Set([...xtRows.map(x => x.type), ...A.typeOwner.keys()]);
  {
    const L = ['# Типы элементов', '',
      'Тип элемента — значение `e.type`; поведение типа задаётся записью `XT.<тип>` (`src/core/xt.js` — реестр и контракт `ElementType`). «Хуки»: `имя:строка` — реализация встроена в запись (строка в файле записи); `имя → функция (файл:строка)` — ссылка на именованную функцию; `имя="значение"` — флаг или строка. Блок — владелец типа по `owns.types` в `block.json` (если пусто — блок файла записи). Типы без записи `XT` (встроенные ветки `switch` и т. п.) помечены «нет».', ''];
    const rows = [...typeSet].sort(cmp).map(t => {
      const x = xtRows.find(y => y.type === t);
      return ['`' + t + '`', TN.get(t) || '', A.typeOwner.get(t) || (x ? x.m.block : '') || '', x ? loc(x.m, x.r.line) : 'нет', x ? x.hooks.join('; ') : ''];
    });
    L.push(...tbl(['Тип', 'Имя', 'Блок', 'Запись XT', 'Хуки'], rows));
    files.set('types.md', L.join('\n') + '\n');
  }

  // ---------- doc-keys.md ----------
  const isApi = rel => /(^|\/)(model-api|[\w-]+-api)$/.test(rel);
  const keys = new Map();
  const K = k => { let x = keys.get(k); if (!x) keys.set(k, (x = { api: new Map(), own: new Map(), foreign: new Map(), reads: new Map() })); return x; };
  for (const k of A.docOwner.keys()) K(k);
  for (const u of A.sUseAll) {
    const x = K(u.key);
    if (u.kind === 'r') { x.reads.set(u.block, (x.reads.get(u.block) || 0) + 1); continue; }
    const m = byRel.get(u.module), t = scan(m).topAt(u.line);
    const fname = t ? t.name : '(код модуля)', fline = t ? t.line : u.line;
    const owner = A.docOwner.get(u.key);
    const dst = isApi(u.module) ? x.api : (!owner || owner === u.block) ? x.own : x.foreign;
    const kk = (dst === x.foreign ? u.block + '\0' : '') + u.module + '\0' + fname;
    const cur = dst.get(kk) || { block: u.block, name: fname, loc: `${m.path}:${fline}`, n: 0 };
    cur.n++; dst.set(kk, cur);
  }
  const cell = (map, withBlock) => {
    const list = [...map.values()].sort((a, b) => cmp(a.block, b.block) || cmp(a.loc, b.loc) || cmp(a.name, b.name));
    const shown = list.slice(0, 8).map(f => (withBlock ? f.block + ': ' : '') + `${f.name} (${f.loc})`);
    return (shown.join('; ') || '—') + (list.length > 8 ? `; … ещё ${list.length - 8}` : '');
  };
  {
    const L = ['# Ключи документа S', '',
      'Документ — объект `S` (`src/core/document.js`). Хозяин ключа — блок из `owns.doc` в `block.json`; менять ключ принято функциями записи хозяина (файлы `*-api.js`, `src/core/model-api.js`), остальное — прямые записи. Запись определена по телу функции (присваивание, `delete`, `++`, `push/splice/…`, `Object.assign`); в скобках `файл:строка` объявления функции. «Чужие записи» — запись из другого блока: нарушение вида `state` (или `orphan`, если у ключа нет хозяина) для блоков; модули ядра (`model: restore`, `history.js`) `tools/boundaries.js` не считает. «Читают» — блок и число обращений (с модулями ядра). Для `S.x.*` учитывается подключ (`x.lv`, `x.screed`, …).', ''];
    const rows = [...keys.keys()].sort(cmp).map(k => {
      const x = keys.get(k);
      return ['`S.' + k + '`', A.docOwner.get(k) || '—', cell(x.api, false), cell(x.own, false), cell(x.foreign, true), [...x.reads.entries()].sort((a, b) => b[1] - a[1] || cmp(a[0], b[0])).map(([b, n]) => `${b || '?'} ${n}`).join(', ') || '—'];
    });
    L.push(...tbl(['Ключ', 'Хозяин', 'Функции записи (API)', 'Прямая запись в блоке', 'Чужие записи', 'Читают'], rows));
    files.set('doc-keys.md', L.join('\n') + '\n');
  }

  // ---------- hooks.md ----------
  const L = ['# Точки расширения и реестры', '',
    'Блоки не вызывают друг друга по имени: слой выше регистрирует свои реакции в реестре слоя ниже при загрузке модуля. Номера строк — место регистрации. Порядок — числовой `order`: меньше раньше; при равных — порядок загрузки модулей.', ''];
  const regsOf = kind => allRegs.filter(x => x.r.kind === kind);
  const ordCmp = (a, b) => (a.r.order == null ? 50 : a.r.order) - (b.r.order == null ? 50 : b.r.order) || cmp(a.m.path, b.m.path) || a.r.line - b.r.line;
  const fnCell = (m, r) => (r.fn ? refText(m, r.fn) : '(встроена)') + (r.inFn ? ' в ' + r.inFn : '');
  const ordered = (title, kind, note) => {
    L.push('## ' + title, '', note, '');
    const rs = regsOf(kind).sort(ordCmp);
    L.push(...tbl(['order', 'Функция', 'Регистрация', 'Блок'], rs.map(({ m, r }) => [r.order == null ? '50 (по умолчанию)' : r.order, fnCell(m, r), loc(m, r.line), m.block])), '');
  };
  ordered('afterChange', 'afterChange', 'Вызывается в конце каждого `changed()` после `save()`. Объявлено: `src/core/history.js`.');
  ordered('guardChange', 'guardChange', 'Первым в `changed()`; сообщение вместо `null` откатывает изменение. Порядок — порядок регистрации.');
  ordered('afterAdd', 'afterAdd', 'После `addEnt()` (элемент уже добавлен и вызван `changed()`).');
  ordered('afterRestore', 'afterRestore', 'В конце `restore()`, после загрузки и миграции проекта.');
  {
    L.push('## docDefaults', '', 'Значения по умолчанию частей документа, которых может не быть в загружаемом проекте (`restore()`).', '');
    L.push(...tbl(['Ключ', 'Функция', 'Регистрация', 'Блок'], regsOf('docDefaults').sort((a, b) => cmp(a.r.key, b.r.key)).map(({ m, r }) => ['`docDefaults.' + r.key + '`', fnCell(m, r), loc(m, r.line), m.block])), '');
  }
  {
    // обращения к uiHooks.<ключ>: блок → модулей
    const callers = new Map();
    for (const m of A.mods) for (const n of m.all) {
      if (n.type !== 'MemberExpression' || n.computed || n.object.type !== 'Identifier' || n.object.name !== 'uiHooks' || n.property.type !== 'Identifier') continue;
      if (n.parent && n.parent.type === 'AssignmentExpression' && n.parent.left === n) continue;
      const k = n.property.name; let b = callers.get(k); if (!b) callers.set(k, (b = new Map()));
      let s = b.get(m.block); if (!s) b.set(m.block, (s = new Set())); s.add(m.rel);
    }
    L.push('## uiHooks', '', 'Обратные вызовы интерфейса из ядра и блоков: `uiHooks.<ключ> = функция` задаёт реализацию, `uiHooks.<ключ>?.()` вызывает. «Вызывают» — блок и число модулей.', '');
    L.push(...tbl(['Ключ', 'Значение', 'Регистрация', 'Блок', 'Вызывают'], regsOf('uiHooks').sort((a, b) => cmp(a.r.key, b.r.key) || cmp(a.m.path, b.m.path)).map(({ m, r }) => ['`uiHooks.' + r.key + '`', r.fn ? refText(m, r.fn) : '(встроена)', loc(m, r.line), m.block, [...(callers.get(r.key) || new Map()).entries()].map(([b, s]) => `${b} ${s.size}`).sort(cmp).join(', ') || '—'])), '');
  }
  {
    L.push('## migrate.step', '', 'Миграции данных старых проектов при загрузке (`src/app/migrate.js`), порядок по `order`.', '');
    L.push(...tbl(['order', 'Функция', 'Регистрация', 'Блок'], regsOf('migrate').sort(ordCmp).map(({ m, r }) => [r.order == null ? '50 (по умолчанию)' : r.order, fnCell(m, r), loc(m, r.line), m.block])), '');
  }
  {
    L.push('## События bus', '', 'Шина событий ядра (`src/core/bus.js`): `bus.emit(имя, данные)` излучает, `bus.on(имя, fn)` слушает. Найдены обращения в коде всех модулей.', '');
    const ev = new Map();
    for (const { m, r } of allRegs.filter(x => x.r.kind === 'bus.emit' || x.r.kind === 'bus.on')) { const k = r.event == null ? '(динамическое имя)' : r.event; let e = ev.get(k); if (!e) ev.set(k, (e = { emit: [], on: [] })); e[r.kind === 'bus.emit' ? 'emit' : 'on'].push(`${loc(m, r.line)}${r.fn ? ' → ' + r.fn : ''}`); }
    if (ev.size) L.push(...tbl(['Событие', 'Излучают', 'Слушают'], [...ev.entries()].sort((a, b) => cmp(a[0], b[0])).map(([k, e]) => ['`' + k + '`', e.emit.sort(cmp).join('; ') || '—', e.on.sort(cmp).join('; ') || '—'])), '');
    else L.push('Обращений к `bus` нет.', '');
  }
  {
    L.push('## specSection', '', 'Разделы спецификации (`src/blocks/spec/spec.js`); одинаковый `id` заменяет раннюю секцию. Секции с `order` < 100 — базовые таблицы, затем строки типов (`XT.<тип>.spec`), потом остальные по порядку.', '');
    const rs = regsOf('specSection').sort((a, b) => (a.r.order == null ? 1e9 : a.r.order) - (b.r.order == null ? 1e9 : b.r.order) || cmp(a.r.id, b.r.id));
    L.push(...tbl(['order', 'id', 'Заголовок', 'Регистрация', 'Блок'], rs.map(({ m, r }) => [r.order == null ? '—' : r.order, '`' + r.id + '`', r.title || '', loc(m, r.line), m.block])), '');
  }
  {
    L.push('## checkRule', '', 'Правила проверок проекта (`src/blocks/checks/validation.js`, файлы `checks-*.js` блоков); `stage` — подготовительный шаг до правил.', '');
    const rs = regsOf('checkRule').sort((a, b) => (a.r.order == null ? 1e9 : a.r.order) - (b.r.order == null ? 1e9 : b.r.order) || cmp(a.r.id, b.r.id));
    L.push(...tbl(['order', 'id', 'stage', 'Регистрация', 'Блок'], rs.map(({ m, r }) => [r.order == null ? '—' : r.order, '`' + r.id + '`', r.hasStage ? 'да' : '', loc(m, r.line), m.block])), '');
  }
  {
    // контракт XT: @property из JSDoc core/xt.js
    const doc = new Map();
    if (xtm) for (const c of xtm.comments) if (c.type === 'Block' && /@typedef/.test(c.value)) {
      for (const line of c.value.split('\n')) {
        const mm = /@property\s+/.exec(line); if (!mm) continue;
        let i = mm.index + mm[0].length, d = 0, j = i;
        if (line[j] === '{') { do { if (line[j] === '{') d++; else if (line[j] === '}') d--; j++; } while (d > 0 && j < line.length); }
        const rest = line.slice(j).trim().match(/^(\S+)\s*(.*)$/);
        if (rest) doc.set(rest[1], firstSentence(rest[2], 140));
      }
    }
    L.push('## Хуки записи XT', '', `Ключи записей \`XT.<тип>\` (всего типов с записью: ${xtRows.length}). «Типов» — сколько записей реализует ключ; «Контракт» — описан ли ключ в \`@typedef ElementType\` (\`src/core/xt.js\`). Список реализующих типов — в \`types.md\`.`, '');
    const names = new Set([...hookCount.keys(), ...doc.keys()]);
    L.push(...tbl(['Хук', 'Типов', 'Контракт', 'Назначение'], [...names].sort((a, b) => (hookCount.get(b) || 0) - (hookCount.get(a) || 0) || cmp(a, b)).map(k => ['`' + k + '`', hookCount.get(k) || 0, doc.has(k) ? 'да' : 'нет', doc.get(k) || ''])), '');
  }
  files.set('hooks.md', L.join('\n').replace(/\n+$/, '\n'));

  // ---------- README.md ----------
  const pct = (a, b) => (b ? Math.round((a * 1000) / b) / 10 : 0).toFixed(1).replace('.', ',') + ' %';
  const R = ['# Указатель кода docs/index', '',
    'Назначение: найти место правки по документации, не читая исходники целиком. Путь: задача → блок → функция с точной строкой → `Read` с `offset` и `limit` только этой функции. Файлы создаёт `tools/doc-index.js`; вручную не правятся.', '',
    '| Файл | Что внутри |', '|---|---|',
    '| `<блок>.md` | по каждому файлу блока: назначение (шапка), таблица объявлений — функции, классы, экспорты, регистрации — со строкой, признаком экспорта и описанием |',
    '| `commands.md` | команды командной строки: имя, псевдонимы, раздел и группа палитры, конструктор команды с файлом и строкой |',
    '| `types.md` | типы элементов: имя, блок-владелец, запись `XT.<тип>`, хуки записи и их функции |',
    '| `doc-keys.md` | ключи документа `S`: хозяин, функции записи, чужие записи, читатели |',
    '| `hooks.md` | точки расширения: afterChange, guardChange, afterAdd, afterRestore, docDefaults, uiHooks, migrate.step, события bus, specSection, checkRule, хуки XT |', '',
    'Блоки: ' + A.manifests.map(m => `[${m.name}](${m.name}.md)`).join(', ') + '.', '',
    '## Как обновлять', '',
    '- `npm run docs:index` — перегенерировать указатель после правки кода (строки сдвигаются); `npm test` содержит `node tools/doc-index.js --check` и падает, если указатель устарел.',
    '- Описание функции — первое предложение JSDoc или однострочного комментария вплотную над объявлением. Новая функция без описания роняет `--check`: допустимы только функции из `tools/doc-baseline.json`.',
    '- `node tools/doc-index.js --update-baseline` убирает из базы описанные и удалённые функции; `--update-baseline --add-new` добавляет новые без описания (осознанно, как `node tools/boundaries.js --update`).',
    '- Паспорт блока (назначение, инварианты, API, зависимости) — `src/blocks/<блок>/BLOCK.md`; указатель его дополняет, а не заменяет.', '',
    '## Сводка', '',
    ...tbl(['Показатель', 'Значение'], [
      ['Модулей', stat.mods], ['Блоков', A.manifests.length], ['Функций верхнего уровня', stat.fns],
      ['…из них с описанием', `${stat.fnsDoc} (${pct(stat.fnsDoc, stat.fns)})`], ['…без описания', stat.fns - stat.fnsDoc],
      ['Экспортируемых функций', stat.exp], ['…из них с описанием', `${stat.expDoc} (${pct(stat.expDoc, stat.exp)})`],
      ['Команд', cmds.length], ['Типов элементов', typeSet.size], ['Ключей документа S', keys.size]]), ''];
  files.set('README.md', R.join('\n'));
  return { files, stat };
}

const read = f => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null);

function main() {
  const args = process.argv.slice(2), check = args.includes('--check');
  const A = analyze({ skipDeep: false });
  if (A.problems.length) { console.log('Разбор блоков: ' + A.problems.join('; ')); process.exit(1); }
  const { files, stat } = build(A);
  const cur = new Set(stat.undocumented.map(x => x.key));
  let base = null;
  if (fs.existsSync(BASE)) base = new Set(JSON.parse(fs.readFileSync(BASE, 'utf8')).functions || []);
  const writeBase = keys => fs.writeFileSync(BASE, JSON.stringify({ note: 'Функции верхнего уровня без описания (ключ файл|имя), допустимые пока: новые функции пишутся с однострочным JSDoc. Сжать: node tools/doc-index.js --update-baseline', functions: [...keys].sort(cmp) }, null, 1) + '\n');

  if (args.includes('--update-baseline')) {
    const keep = new Set([...(base || [])].filter(k => cur.has(k)));
    if (args.includes('--add-new') || !base) for (const k of cur) keep.add(k);
    writeBase(keep);
    console.log(`tools/doc-baseline.json: ${keep.size} функций без описания (было ${base ? base.size : 0})`);
    return;
  }

  const stale = [];
  const existing = fs.existsSync(OUT) ? fs.readdirSync(OUT).filter(f => f.endsWith('.md')) : [];
  for (const f of existing) if (!files.has(f)) stale.push(f + ' (лишний)');
  for (const [f, text] of [...files].sort((a, b) => cmp(a[0], b[0]))) {
    const old = read(path.join(OUT, f));
    if (old !== text) stale.push(f + (old == null ? ' (нет файла)' : ''));
  }
  if (!check) {
    fs.mkdirSync(OUT, { recursive: true });
    for (const f of existing) if (!files.has(f)) fs.unlinkSync(path.join(OUT, f));
    for (const [f, text] of files) if (read(path.join(OUT, f)) !== text) fs.writeFileSync(path.join(OUT, f), text);
    if (!base) { writeBase(cur); console.log(`tools/doc-baseline.json создан: ${cur.size} функций без описания`); }
    console.log(stale.length ? `docs/index обновлён: ${stale.length} файлов` : 'docs/index: изменений нет');
    console.log(`Функций: ${stat.fns}, с описанием: ${stat.fnsDoc}; экспорт: ${stat.exp}, с описанием: ${stat.expDoc}`);
    return;
  }
  let bad = false;
  if (stale.length) { bad = true; console.log('docs/index устарел: ' + stale.join(', ') + '\nВыполните: npm run docs:index'); }
  if (!base) { bad = true; console.log('Нет tools/doc-baseline.json — выполните: node tools/doc-index.js --update-baseline'); }
  else {
    const added = stat.undocumented.filter(x => !base.has(x.key));
    if (added.length) {
      bad = true;
      console.log(`Новые функции без описания: ${added.length} (пишите однострочный JSDoc над объявлением)`);
      for (const a of added.slice(0, 40)) console.log(`  + ${a.path}:${a.line} ${a.key.split('|')[1]}`);
      if (added.length > 40) console.log(`  … и ещё ${added.length - 40}`);
    }
    const gone = [...base].filter(k => !cur.has(k)).length;
    if (gone) console.log(`в базе устаревших записей: ${gone} — можно сжать: node tools/doc-index.js --update-baseline`);
  }
  if (!bad) console.log(`docs/index актуален (${files.size} файлов); функций ${stat.fns}, с описанием ${stat.fnsDoc}`);
  process.exit(bad ? 1 : 0);
}
main();
