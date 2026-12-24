// HTML template lint (third layer against markup from someone else's file, SEC-7): in a template literal that builds
// markup (its text has a tag or ends inside an attribute), every ${…} must be safe:
//   esc(…) / safeCol(…) / escNum(…) / safeImg(…) / safeThumb(…) / fmt(…) / fmtMoney(…) / fmtNum(…) / plural(…) / Math.*(…) / Number(…) / parseInt / parseFloat
//   / encodeURIComponent / a call of a function that returns ready HTML (HTML_FN below) / a literal / a nested template
//   (checked by itself) / arithmetic (- * / %, unary + -) / x.toFixed(n) / cond ? safe : safe / a && safe / safe || safe
//   / list.map(x => safe).join(…) / an identifier from SAFE_ID.
// Anything else is a finding. Existing findings are kept in tools/html-lint-baseline.json (file → expression → count): new
// ones fail npm test, existing ones may only go down. --update rewrites the base (only when nothing grew),
// --report lists the findings (those that read document data — S.*, e.*, cfg.*, … — first).
// Usage: node tools/html-lint.js [--update] [--report] [--all]
const fs = require('fs'),
  path = require('path'),
  acorn = require('acorn');
const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const BASE = path.join(__dirname, 'html-lint-baseline.json');
const SAFE_CALL = new Set([
  'esc',
  'safeCol',
  'escNum',
  'safeImg',
  'safeThumb',
  'fmt',
  'fmtMoney',
  'fmtNum',
  'plural',
  'Number',
  'albMm',
  'parseInt',
  'parseFloat',
  'encodeURIComponent',
  'isFinite'
]);
// functions that return ready, escaped HTML (their own templates are checked where they are written)
const HTML_FN = new Set([
  'qrNum',
  'qrRaw',
  'hlpRaw',
  'hlpMark',
  'hlpSel',
  'uiHooks.helpBadge',
  'wcCell',
  'avLiftFields',
  'kitLiftUi',
  'shLiftUi',
  'vsRaw',
  'cwBlumGrp',
  'oa3Btns',
  'sel_',
  'surfPanel',
  'issueActs',
  'dinSchemeSvg',
  'sel_',
  'wpSelHTML',
  'wpBrushHTML',
  'zoneOptsHTML',
  'ovBtn',
  'ovlSection',
  'cR',
  'cS',
  'cN',
  'cB',
  'cC',
  'cGrp',
  'xRows',
  'xGroups',
  'thumbHtml',
  'agUl',
  'agImgStrip',
  'agReport',
  'agHistory',
  'agKeySettings',
  'agKeyOpt',
  'paperCss',
  'iconSvg',
  'svgIcon',
  'toolIcon',
  'mfeSec',
  'mfModeBar',
  'mfIsoMarkup',
  'albRaw',
  'tsRaw',
  'tsX',
  'tsY',
  'tsFl',
  'tsSel',
  'tsNum',
  'tsChk',
  'fontOptions',
  'weightOptions',
  'fld',
  'pic',
  'vuSel',
  'vuAl',
  'vedTd',
  'vedSymSvg',
  'vedSheetHtml',
  'albOpts',
  'albPrev',
  'albRow',
  'albSty',
  'albCss',
  'albImgTag',
  'albCellH',
  'albTx',
  'albBands',
  'albTitleHTML',
  'albTocHTML',
  'albSheetHTML',
  'albPageHTML',
  'albSpecTable',
  'mfeHtml',
  'mfModeTab',
  'mfeBtn',
  'FLD.sel',
  'fpSel',
  'fpNum',
  'fpChecksHtml',
  'combRowsHTML',
  'comb3RowHTML',
  'phasesHTML',
  'modPhaseHTML',
  'groupPhaseCell',
  'combNSvg',
  'feedInSvg',
  'stripSvg'
]);
const SAFE_ID = new Set(['undefined', 'NaN', 'Infinity']);
const DATA_RE = /^(S|e|ent|cfg|c|x|it|a|run|r|n|s|l|z|w|o|m|d|g|gr|p|st|v|k|sh|item|f)\b[.[]/;

function files(d, out = []) {
  for (const f of fs.readdirSync(d)) {
    const p = path.join(d, f);
    if (fs.statSync(p).isDirectory()) files(p, out);
    else if (p.endsWith('.js')) out.push(p);
  }
  return out;
}
const isHtmlText = t => /<\/?[a-zA-Z][^>]*>|<[a-z][\w-]*[\s>]|<[a-z][\w-]*$|[\w-]=\s*["'](\u0001|$)/.test(t);
const calleeName = c =>
  c.type === 'Identifier'
    ? c.name
    : c.type === 'MemberExpression' && !c.computed
      ? (c.object.type === 'Identifier' ? c.object.name + '.' : '') + c.property.name
      : '';
/** True when an expression is safe to put into markup as it is. */
function safe(n) {
  switch (n.type) {
    case 'Literal':
      return true;
    case 'TemplateLiteral':
      return true; // its own expressions are checked when the walk reaches it (when it is HTML) or are plain text pieces
    case 'Identifier':
      return SAFE_ID.has(n.name);
    case 'ConditionalExpression':
      return safe(n.consequent) && safe(n.alternate);
    case 'LogicalExpression':
      return n.operator === '&&' ? safe(n.right) : safe(n.left) && safe(n.right);
    case 'UnaryExpression':
      return ['+', '-', '!', 'typeof', 'void'].includes(n.operator);
    case 'BinaryExpression':
      if (
        [
          '-',
          '*',
          '/',
          '%',
          '**',
          '|',
          '&',
          '^',
          '<<',
          '>>',
          '>>>',
          '<',
          '>',
          '<=',
          '>=',
          '==',
          '===',
          '!=',
          '!==',
          'in',
          'instanceof'
        ].includes(n.operator)
      )
        return true;
      return n.operator === '+' && safe(n.left) && safe(n.right);
    case 'UpdateExpression':
      return true;
    case 'MemberExpression':
      return !n.computed && n.property.name === 'length';
    case 'SequenceExpression':
      return safe(n.expressions[n.expressions.length - 1]);
    case 'CallExpression': {
      const nm = calleeName(n.callee);
      if (SAFE_CALL.has(nm) || HTML_FN.has(nm) || /^Math\./.test(nm)) return true;
      if (n.callee.type === 'MemberExpression' && !n.callee.computed) {
        const pr = n.callee.property.name;
        if (pr === 'toFixed' || pr === 'toPrecision') return true;
        if (
          pr === 'toLocaleString' &&
          n.callee.object.type === 'CallExpression' &&
          ['escNum', 'Number', 'Math.round', 'Math.floor', 'Math.ceil'].includes(calleeName(n.callee.object.callee))
        )
          return true;
        if (pr === 'join') {
          const o = n.callee.object;
          if (
            o.type === 'CallExpression' &&
            o.callee.type === 'MemberExpression' &&
            ['map', 'flatMap'].includes(o.callee.property.name)
          ) {
            const fn = o.arguments[0];
            if (fn && (fn.type === 'ArrowFunctionExpression' || fn.type === 'FunctionExpression')) {
              if (fn.body.type !== 'BlockStatement') return safe(fn.body);
              const rets = [];
              (function walkR(b) {
                if (!b || typeof b !== 'object') return;
                if (b.type === 'ReturnStatement') rets.push(b.argument);
                if (/Function/.test(b.type) && b !== fn) return;
                for (const k in b)
                  if (k !== 'parent') {
                    const v = b[k];
                    if (Array.isArray(v)) v.forEach(walkR);
                    else if (v && typeof v.type === 'string') walkR(v);
                  }
              })(fn.body);
              return rets.length > 0 && rets.every(r => r && safe(r));
            }
            if (fn && fn.type === 'Identifier' && (HTML_FN.has(fn.name) || SAFE_CALL.has(fn.name))) return true;
          }
        }
      }
      return false;
    }
    default:
      return false;
  }
}
function lint() {
  const out = {};
  let total = 0;
  for (const f of files(SRC)) {
    const rel = path.relative(ROOT, f);
    const src = fs.readFileSync(f, 'utf8');
    let ast;
    try {
      ast = acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'module', locations: true });
    } catch (e) {
      console.log('html-lint: cannot parse', rel, e.message);
      process.exit(1);
    }
    (function walk(n) {
      if (!n || typeof n.type !== 'string') return;
      if (n.type === 'TemplateLiteral' && n.expressions.length) {
        const text = n.quasis.map(q => q.value.raw).join('\u0001');
        if (isHtmlText(text))
          n.expressions.forEach((e, i) => {
            total++;
            if (safe(e)) return;
            const ex = src.slice(e.start, e.end).replace(/\s+/g, ' ');
            const key = ex.length > 200 ? ex.slice(0, 200) + '…' : ex;
            ((out[rel] = out[rel] || {})[key] = out[rel][key] || []).push(e.loc.start.line);
          });
      }
      for (const k in n) {
        const v = n[k];
        if (Array.isArray(v)) v.forEach(walk);
        else if (v && typeof v.type === 'string') walk(v);
      }
    })(ast);
  }
  return { out, total };
}
const { out, total } = lint();
const count = o =>
  Object.values(o).reduce((s, m) => s + Object.values(m).reduce((a, v) => a + (Array.isArray(v) ? v.length : v), 0), 0);
const base = fs.existsSync(BASE) ? JSON.parse(fs.readFileSync(BASE, 'utf8')) : {};
const grown = [];
for (const [f, m] of Object.entries(out))
  for (const [ex, lines] of Object.entries(m)) {
    const b = (base[f] && base[f][ex]) || 0;
    if (lines.length > b) grown.push(`  + ${f}:${lines[0]}  \${${ex}}  (${b} → ${lines.length})`);
  }
const now = count(out),
  was = count(base);
if (process.argv.includes('--report')) {
  const rows = [];
  for (const [f, m] of Object.entries(out))
    for (const [ex, lines] of Object.entries(m)) rows.push([DATA_RE.test(ex) ? 0 : 1, f, lines, ex]);
  rows.sort((a, b) => a[0] - b[0] || a[1].localeCompare(b[1]));
  const lim = process.argv.includes('--all') ? rows.length : 80;
  console.log(
    `HTML-шаблоны: выражений ${total}, небезопасных ${now} (база ${was}); читающих данные документа: ${rows.filter(r => !r[0]).length}`
  );
  for (const [d, f, lines, ex] of rows.slice(0, lim))
    console.log(`${d ? '   ' : 'DOC'} ${f}:${lines.join(',')}  \${${ex}}`);
}
if (process.argv.includes('--update')) {
  if (grown.length && fs.existsSync(BASE)) {
    console.log('html-lint: база не обновлена — есть новые небезопасные выражения:\n' + grown.join('\n'));
    process.exit(1);
  }
  const b = {};
  for (const f of Object.keys(out).sort()) {
    b[f] = {};
    for (const ex of Object.keys(out[f]).sort()) b[f][ex] = out[f][ex].length;
  }
  fs.writeFileSync(BASE, JSON.stringify(b, null, 1) + '\n');
  console.log(`html-lint: база обновлена: ${was} → ${now}`);
  process.exit(0);
}
if (grown.length) {
  console.log(
    `HTML-шаблоны: НОВЫХ небезопасных \${…}: ${grown.length}\n${grown.slice(0, 40).join('\n')}\nОберните значение в esc(…) / safeCol(…) / escNum(…) (tools/html-lint.js).`
  );
  process.exit(1);
}
console.log(
  `HTML-шаблоны: ок (небезопасных \${…} ${now}, база ${was}${now < was ? ' — меньше базы: node tools/html-lint.js --update' : ''})`
);
