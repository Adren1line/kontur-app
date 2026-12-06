// Общие функции разбора комментариев и верхнеуровневых объявлений для tools/doc-index.js и tools/block-docs.js:
// назначение файла (шапка), первое предложение комментария над объявлением, таблица объявлений и регистраций
// (XT.<тип>, defineTools, specSection, checkRule, afterChange, …). Работает поверх analyze() из blocks-analysis.js
// (модуль имеет поля ast, all, comments, code). Код программы не меняет.
'use strict';

const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/* ---------- текст комментария ---------- */
const ABBR = /(?:^|[\s(])(?:e\.g|i\.e|etc|vs|cf|напр|см|т\.е|т\.к|т\.д|т\.п|др|пр|рис|ср|approx|incl|no)$/i;

/** Первое предложение текста: до точки/!/?, за которой пробел или конец; сокращения (e.g., т.е.) не режут. Без конечной точки, ≤ max символов. */
function firstSentence(text, max) {
  const t = String(text).replace(/\s+/g, ' ').trim();
  let cut = t.length;
  const re = /[.!?](?=\s|$)/g;
  let m;
  while ((m = re.exec(t))) {
    const before = t.slice(0, m.index + 1);
    if (m[0] === '.' && (ABBR.test(before.slice(0, -1)) || /(?:^|\s)\d+$/.test(before.slice(0, -1)))) continue;
    cut = m.index + (m[0] === '.' ? 0 : 1);
    break;
  }
  let s = t.slice(0, cut).trim();
  if (s.length > max) s = s.slice(0, max - 1).trimEnd() + '…';
  return s;
}

const DIRECTIVE = /^(?:eslint|prettier|istanbul|global\b|@ts-|@type\b|@typedef\b|@satisfies|@flow|jshint|c8 )/i;
const BANNER = /^[-=_*#~/\s]{2,}.*[-=_*#~/\s]{2,}$|^[-=_*#~/\s]*$/;

/** Строки текста комментария без `*` и `//`; пустая строка — абзац. */
function commentLines(c) {
  if (c.type === 'Block') return c.value.split('\n').map(l => l.replace(/^\s*\*+\s?/, '').replace(/\s+$/, ''));
  return [c.value.replace(/^\s?/, '').replace(/\s+$/, '')];
}

/** Текст (первый абзац до пустой строки или @-тега) из строк комментария; '' — если там только директива, баннер или теги. */
function paragraph(lines) {
  const out = [];
  for (let l of lines) {
    const t = l.trim();
    if (!t) { if (out.length) break; continue; }
    if (t[0] === '@') { if (out.length) break; continue; }
    out.push(t);
  }
  const s = out.join(' ');
  if (!s || DIRECTIVE.test(s) || BANNER.test(s)) return '';
  return s;
}

/** Назначение файла: первое предложение шапки (строка, равная пути модуля, пропускается), ≤ 160 символов; '—' если шапки нет. */
function fileHeader(code, rel) {
  let s = code.replace(/^﻿/, '').replace(/^#!.*\n/, '').replace(/^\s+/, '');
  let lines = [];
  if (s.startsWith('/*')) {
    const end = s.indexOf('*/');
    if (end < 0) return '—';
    lines = s.slice(2, end).split('\n').map(l => l.replace(/^\s*\*+\s?/, '').trim());
  } else if (s.startsWith('//')) {
    for (const l of s.split('\n')) { if (!/^\s*\/\//.test(l)) break; lines.push(l.replace(/^\s*\/\/+\s?/, '').trim()); }
  } else return '—';
  const base = rel ? String(rel).replace(/^src\//, '').replace(/\.js$/, '') : null;
  const isPath = l => {
    const x = l.replace(/^src\//, '').replace(/\.js$/, '');
    if (base && x === base) return true;
    if (/^[\w@.\-/]+\.(js|json|css|md)$/.test(l)) return true;
    return /^[\w@.\-]+(\/[\w@.\-]+)+$/.test(l);
  };
  lines = lines.filter((l, i, a) => !(l && isPath(l) && (i === 0 || !a.slice(0, i).some(Boolean))));
  const text = paragraph(lines);
  return text ? firstSentence(text, 160) : '—';
}

/* ---------- комментарий над объявлением ---------- */
function lineStandalone(m, c) {
  if (!m._lines) m._lines = m.code.split('\n');
  return /^\s*$/.test(m._lines[c.loc.start.line - 1].slice(0, c.loc.start.column));
}
/** Текст комментария, стоящего вплотную над строкой line (без пустой строки между), или ''. */
function docAbove(m, line) {
  if (!m._cmap) { m._cmap = new Map(); for (const c of m.comments) m._cmap.set(c.loc.end.line, c); }
  let c = m._cmap.get(line - 1);
  if (!c || !lineStandalone(m, c)) return '';
  if (c.type === 'Block') return paragraph(commentLines(c));
  const chain = [c];
  for (;;) {
    const p = m._cmap.get(chain[0].loc.start.line - 1);
    if (!p || p.type !== 'Line' || !lineStandalone(m, p)) break;
    chain.unshift(p);
  }
  return paragraph(chain.map(x => commentLines(x)[0]));
}
const docSentence = (m, line, max) => { const t = docAbove(m, line); return t ? firstSentence(t, max) : ''; };

/* ---------- верхнеуровневые объявления и регистрации ---------- */
const FN = new Set(['ArrowFunctionExpression', 'FunctionExpression', 'FunctionDeclaration']);
const CALL_REG = new Set(['defineTools', 'specSection', 'checkRule', 'afterChange', 'guardChange', 'afterAdd', 'afterRestore']);
const ASSIGN_REG = new Set(['XT', 'TN', 'docDefaults', 'uiHooks']);
const keyName = p => (p.key.type === 'Identifier' && !p.computed ? p.key.name : p.key.type === 'Literal' ? String(p.key.value) : null);
const strv = n => (n && n.type === 'Literal' && typeof n.value === 'string' ? n.value : null);
const numv = n => (n && n.type === 'Literal' && typeof n.value === 'number' ? n.value : null);
const prop = (o, k) => (o && o.type === 'ObjectExpression' ? o.properties.find(p => p.type === 'Property' && keyName(p) === k) : null);
const ln = n => n.loc.start.line;

/** Имя функции-цели в аргументе регистрации: Identifier → имя; иначе null (встроенная). */
const targetName = n => (n && n.type === 'Identifier' ? n.name : null);

/**
 * Разбор модуля: { tops, decls, regs }.
 *  tops  — все верхнеуровневые привязки (функции, переменные, классы) и регистрации с диапазоном строк (для «внутри какой функции строка»);
 *  decls — то, что идёт в таблицы: функции, классы, экспортируемые константы;
 *  regs  — регистрации (XT/TN/docDefaults/uiHooks, defineTools, specSection, checkRule, afterChange, …) и bus.on/emit, где бы они ни стояли.
 */
function scanModule(m) {
  if (m._scan) return m._scan;
  const tops = [], decls = [], expNames = new Set();
  for (const n of m.ast.body) if (n.type === 'ExportNamedDeclaration' && !n.declaration) for (const s of n.specifiers) expNames.add(s.local.name);
  const add = (name, kind, node, stmt, exported, isFn, declNode) => {
    const line = ln(stmt), end = stmt.loc.end.line;
    const t = { name, kind, line, end, exported, isFn, node, stmt };
    tops.push(t);
    if (kind === 'function' || kind === 'class' || (kind === 'const' && exported)) {
      const dl = ln(declNode || stmt);
      decls.push({ name, kind, line, end, exported, isFn, desc: docSentence(m, dl, 140) });
    }
  };
  for (const n of m.ast.body) {
    let d = n, exp = false;
    if (n.type === 'ExportNamedDeclaration' && n.declaration) { d = n.declaration; exp = true; }
    if (d.type === 'FunctionDeclaration' && d.id) add(d.id.name, 'function', d, n, exp || expNames.has(d.id.name), true);
    else if (d.type === 'ClassDeclaration' && d.id) add(d.id.name, 'class', d, n, exp || expNames.has(d.id.name), false);
    else if (d.type === 'VariableDeclaration') {
      d.declarations.forEach((v, i) => {
        if (v.id.type !== 'Identifier') return;
        const isFn = !!v.init && (v.init.type === 'ArrowFunctionExpression' || v.init.type === 'FunctionExpression');
        const e = exp || expNames.has(v.id.name);
        const stmt = d.declarations.length === 1 ? n : { loc: v.loc };
        add(v.id.name, isFn ? 'function' : 'const', v, stmt, e, isFn, i === 0 ? n : v);
      });
    }
  }
  tops.sort((a, b) => a.line - b.line);
  const topAt = line => { for (let i = tops.length - 1; i >= 0; i--) if (tops[i].line <= line && line <= tops[i].end) return tops[i]; return null; };

  const regs = [];
  const skipBus = m.rel === 'core/bus';
  const enclosing = n => {
    let cur = n, fnSeen = false, name = null;
    for (; cur.parent && cur.parent.type !== 'Program'; cur = cur.parent) if (FN.has(cur.type)) fnSeen = true;
    // cur — верхнеуровневый оператор
    if (!fnSeen) return null;
    const t = topAt(ln(cur));
    return t && t.isFn ? t.name : (t && t.name) || '(колбэк)';
  };
  for (const n of m.all) {
    if (n.type === 'AssignmentExpression' && n.operator === '=' && n.left.type === 'MemberExpression' && n.left.object.type === 'Identifier' && ASSIGN_REG.has(n.left.object.name) && !n.left.computed && n.left.property.type === 'Identifier') {
      const obj = n.left.object.name, key = n.left.property.name;
      const stmt = n.parent && n.parent.type === 'ExpressionStatement' ? n.parent : n;
      const r = { kind: obj, key, line: ln(n), node: n, value: n.right, inFn: enclosing(n), name: obj + '.' + key, fn: targetName(n.right) };
      if (obj === 'TN') r.literal = strv(n.right);
      r.desc = docSentence(m, ln(stmt), 140);
      regs.push(r);
    } else if (n.type === 'CallExpression') {
      const c = n.callee;
      if (c.type === 'Identifier' && CALL_REG.has(c.name)) {
        const r = { kind: c.name, line: ln(n), node: n, inFn: enclosing(n) };
        const stmt = n.parent && n.parent.type === 'ExpressionStatement' ? n.parent : n;
        r.desc = docSentence(m, ln(stmt), 140);
        const a0 = n.arguments[0], a1 = n.arguments[1];
        if (c.name === 'defineTools') {
          if (a0 && a0.type === 'ObjectExpression') for (const p of a0.properties) if (p.type === 'Property' && keyName(p)) regs.push({ ...r, id: keyName(p), line: ln(p), node: p, value: p.value, name: 'defineTools: ' + keyName(p), desc: docSentence(m, ln(p), 140) || docSentence(m, ln(stmt), 140) });
          continue;
        }
        if (c.name === 'specSection' || c.name === 'checkRule') {
          r.id = strv(a0) || '?';
          r.name = c.name + "('" + r.id + "')";
          r.order = numv(prop(a1, 'order') && prop(a1, 'order').value);
          const ti = prop(a1, 'title');
          r.title = ti ? strv(ti.value) : null;
          r.hasStage = !!prop(a1, 'stage');
          r.hasCollect = !!prop(a1, 'collect');
          r.opts = a1;
        } else {
          const ord = c.name === 'guardChange' ? null : numv(a1);
          r.order = ord;
          r.fn = targetName(a0);
          r.name = c.name + (ord != null ? '(order ' + ord + ')' : '');
        }
        regs.push(r);
      } else if (c.type === 'MemberExpression' && !c.computed && c.object.type === 'Identifier' && c.property.type === 'Identifier') {
        const o = c.object.name, p = c.property.name;
        if (o === 'migrate' && p === 'step') {
          regs.push({ kind: 'migrate', line: ln(n), node: n, inFn: enclosing(n), order: numv(n.arguments[1]), fn: targetName(n.arguments[0]), name: 'migrate.step' + (numv(n.arguments[1]) != null ? '(order ' + numv(n.arguments[1]) + ')' : ''), desc: docSentence(m, ln(n.parent && n.parent.type === 'ExpressionStatement' ? n.parent : n), 140) });
        } else if (o === 'bus' && (p === 'on' || p === 'emit' || p === 'once') && !skipBus) {
          const ev = strv(n.arguments[0]);
          regs.push({ kind: p === 'emit' ? 'bus.emit' : 'bus.on', line: ln(n), node: n, inFn: enclosing(n), event: ev, fn: p === 'emit' ? null : targetName(n.arguments[1]), name: 'bus.' + p + "('" + (ev == null ? '…' : ev) + "')", desc: docSentence(m, ln(n.parent && n.parent.type === 'ExpressionStatement' ? n.parent : n), 140) });
        }
      }
    }
  }
  regs.sort((a, b) => a.line - b.line || cmp(a.name, b.name));
  return (m._scan = { tops, decls, regs, topAt });
}

module.exports = { cmp, firstSentence, fileHeader, docAbove, docSentence, scanModule, keyName, strv, numv, prop, ln };
