// Страница «Атлас проекта»: данные встроены в #atlas-data, внешних библиотек и сетевых запросов нет.
// Разделы: мозг (SVG: ядро, кольца слоёв, блоки-«нейроны», связи, дендриты-файлы), хуки, дорожная карта, исходники, выгрузки, база знаний, правила.
'use strict';
(function () {
  const D = JSON.parse(document.getElementById('atlas-data').textContent);
  const NS = 'http://www.w3.org/2000/svg';
  const $ = s => document.querySelector(s);
  /** Строит элемент: 's:имя' — SVG; props: class, text, on<событие>, остальное — атрибуты; дети — узлы, строки или списки. */
  function h(tag, props, ...kids) {
    const svg = tag.indexOf('s:') === 0;
    const el = svg ? document.createElementNS(NS, tag.slice(2)) : document.createElement(tag);
    for (const k in props || {}) {
      const v = props[k];
      if (v == null || v === false) continue;
      if (k === 'class') el.setAttribute('class', v);
      else if (k === 'text') el.textContent = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat(9)) { if (c == null || c === false) continue; el.append(c.nodeType ? c : document.createTextNode(String(c))); }
    return el;
  }
  const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* без хранилища */ } };
  const fmtN = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const fmtS = n => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' МБ' : n >= 1024 ? Math.round(n / 1024) + ' КБ' : n + ' Б');
  const clip = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
  const download = (name, text, mime) => {
    const a = h('a', { href: URL.createObjectURL(new Blob([text], { type: mime || 'text/plain;charset=utf-8' })), download: name });
    document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  };

  // ---------- данные ----------
  const BL = new Map(D.blocks.map(b => [b.name, b]));
  const LAYCOL = { '0': 'var(--l0)', '1': 'var(--l1)', '2': 'var(--l2)', '3a': 'var(--l3a)', '3b': 'var(--l3b)', '4': 'var(--l4)', '5': 'var(--l5)' };
  const LAYNAME = { '0': 'Слой 0', '1': 'Слой 1', '2': 'Слой 2', '3a': 'Слой 3a', '3b': 'Слой 3b', '4': 'Слой 4', '5': 'Слой 5' };
  const fileObj = {};
  D.blocks.forEach(b => b.files.forEach(f => { fileObj[f.p] = { b: b.name, f }; }));
  const blockOfPath = p => (fileObj[p] && fileObj[p].b) || ((p.match(/^src\/blocks\/([^/]+)\//) || [])[1]) || null;
  const fidx = new Map(D.files.map((p, i) => [p, i]));
  const importers = D.files.map(() => []); // файл → кто его импортирует: [индекс, имена]
  const imports = D.files.map(() => []);
  D.fedges.forEach(([a, b, n]) => { importers[b].push([a, n]); imports[a].push([b, n]); });
  const outE = new Map(D.blocks.map(b => [b.name, []])), inE = new Map(D.blocks.map(b => [b.name, []]));
  D.edges.forEach(e => { outE.get(e.a).push(e); inE.get(e.b).push(e); });
  const isBadEdge = e => Object.keys(e.v).length > 0;
  const layerOf = n => BL.get(n).layer;
  const coreLayer = n => layerOf(n) === '0' || layerOf(n) === '1';

  // ---------- хуки: правки пользователя поверх файла ----------
  const HK_KEY = 'atlas.hooks.v1';
  let hookEdits = {};
  try { hookEdits = JSON.parse(lsGet(HK_KEY) || '{}') || {}; } catch (e) { hookEdits = {}; }
  const normHook = x => ({ id: x.id, target: x.target, title: x.title, when: x.when, where: x.where, how: x.how, tests: x.tests || [], rules: x.rules || [], nav: !!x.nav, from: x.from || '' });
  function hooksNow() {
    const out = [], base = new Set();
    for (const x of D.hooks) { base.add(x.id); if (x.id in hookEdits) { if (hookEdits[x.id]) out.push(normHook(hookEdits[x.id])); } else out.push(normHook(x)); }
    for (const id in hookEdits) if (!base.has(id) && hookEdits[id]) out.push(normHook(hookEdits[id]));
    return out;
  }
  const hooksOf = (kind, name) => hooksNow().filter(x => x.target.kind === kind && x.target.name === name);

  // ---------- черновик изменения ----------
  const DR_KEY = 'atlas.draft.v1';
  let draft = { title: '', text: '', items: [] };
  try { const d = JSON.parse(lsGet(DR_KEY) || 'null'); if (d && Array.isArray(d.items)) draft = d; } catch (e) { /* пусто */ }
  const saveDraft = () => lsSet(DR_KEY, JSON.stringify(draft));
  const itemKey = i => i.k + '|' + (i.name || '') + '|' + (i.file || '') + '|' + (i.line || '');
  const isMarked = i => draft.items.some(x => itemKey(x) === itemKey(i));
  function toggleMark(i) {
    const k = itemKey(i), at = draft.items.findIndex(x => itemKey(x) === k);
    if (at >= 0) draft.items.splice(at, 1); else draft.items.push(i);
    saveDraft(); refreshMarks(); if (panelTab === 'draft') renderPanel(); else if (card) renderPanel();
  }
  /** Зона влияния: блоки, зависящие от отмеченных (транзитивно, с глубиной), файлы-импортёры, тесты, хуки. */
  function zone() {
    const marked = new Set();
    draft.items.forEach(i => { const b = i.k === 'block' ? i.name : blockOfPath(i.file); if (b && BL.has(b)) marked.add(b); });
    const depth = new Map([...marked].map(b => [b, 0]));
    let front = [...marked], d = 0;
    while (front.length) { d++; const nx = []; for (const b of front) for (const e of inE.get(b)) if (!depth.has(e.a)) { depth.set(e.a, d); nx.push(e.a); } front = nx; }
    const byDepth = {};
    depth.forEach((v, b) => { if (v > 0) (byDepth[v] = byDepth[v] || []).push(b); });
    // файлы: прямые импортёры отмеченных файлов и функций
    const fileHits = new Map();
    draft.items.forEach(i => {
      if (i.k === 'block') return;
      const ix = fidx.get(i.file); if (ix == null) return;
      importers[ix].forEach(([a, names]) => {
        if (i.k === 'fn' && !names.includes(i.name)) return;
        const p = D.files[a];
        if (!fileHits.has(p)) fileHits.set(p, new Set());
        names.forEach(n => { if (i.k === 'file' || n === i.name) fileHits.get(p).add(n); });
      });
    });
    const own = D.tests.filter(t => marked.has(t[1][0])).map(t => t[0]);
    const part = D.tests.filter(t => t[1].some(b => marked.has(b)) && !marked.has(t[1][0])).map(t => t[0]);
    const near = {};
    depth.forEach((v, b) => { if (v === 1) near[b] = D.tests.filter(t => t[1][0] === b).length; });
    const hooks = [];
    marked.forEach(b => { hooksOf('block', b).forEach(x => hooks.push(x)); });
    return { marked, depth, byDepth, fileHits, own, part, near, hooks };
  }
  function draftMarkdown() {
    const z = zone(), L = [];
    const bn = b => `${BL.get(b).title} (\`${b}\`)`;
    L.push(`# ТЗ: ${draft.title || 'изменение проекта'}`, '', `Составлено в атласе проекта (версия программы ${D.version}).`, '');
    L.push('## Что нужно изменить', '', draft.text.trim() || '(не заполнено)', '');
    L.push('## Отмеченные места', '');
    if (!draft.items.length) L.push('(ничего не отмечено)');
    draft.items.forEach(i => {
      if (i.k === 'block') L.push(`- блок ${bn(i.name)} — \`src/blocks/${i.name}/\`, паспорт \`src/blocks/${i.name}/BLOCK.md\``);
      else if (i.k === 'file') L.push(`- файл \`${i.file}\` (блок ${i.block || '—'})`);
      else L.push(`- функция \`${i.name}\` — \`${i.file}:${i.line}\` (блок ${i.block || '—'})`);
    });
    L.push('', '## Зона влияния', '');
    if (!z.marked.size) L.push('(нет отмеченных блоков)');
    else {
      L.push('Блоки, которые импортируют отмеченное (по глубине зависимости):', '');
      const ds = Object.keys(z.byDepth).map(Number).sort((a, b) => a - b);
      if (!ds.length) L.push('- никто из других блоков не зависит от отмеченного');
      ds.forEach(k => L.push(`- глубина ${k}: ${z.byDepth[k].sort().map(b => '`' + b + '`').join(', ')}`));
      if (z.fileHits.size) {
        L.push('', 'Файлы, импортирующие отмеченные файлы или функции:', '');
        [...z.fileHits.entries()].sort().slice(0, 60).forEach(([p, ns]) => L.push(`- \`${p}\`${ns.size ? ' — ' + [...ns].slice(0, 8).join(', ') : ''}`));
        if (z.fileHits.size > 60) L.push(`- … и ещё ${z.fileHits.size - 60}`);
      }
    }
    L.push('', '## Тесты', '');
    if (!z.marked.size) L.push('(нет отмеченных блоков)');
    else {
      L.push(`Свои тесты отмеченных блоков (${z.own.length}):`, '', ...z.own.slice(0, 40).map(t => `- ${t}`));
      if (z.own.length > 40) L.push(`- … и ещё ${z.own.length - 40}`);
      L.push('', `Тесты, где отмеченные блоки участвуют (${z.part.length}): гоняйте 8–12 соседних по теме.`, '');
      const nb = Object.keys(z.near).sort();
      if (nb.length) L.push('Свои тесты блоков первой глубины: ' + nb.map(b => `${b} — ${z.near[b]}`).join(', '), '');
      L.push('Запуск: `node tools/test.js dist/app.js <номер>-`. Нужен новый регрессионный тест (`tests/regression/NNN-имя.test.js`, запись в `tests/blocks.json`).');
    }
    L.push('', '## Хуки (как входить)', '');
    if (!z.hooks.length) L.push('(у отмеченных блоков хуки не заданы)');
    z.hooks.slice(0, 30).forEach(x => L.push(`- **${x.title}** — ${x.where}${x.how ? '. ' + clip(x.how, 220) : ''}`));
    L.push('', '## Рамки', '', '- Документация в той же правке (`docs/RULES.md`, раздел 3); границы блоков — `node tools/boundaries.js`.', '- Коммитов не делать; эталоны не обновлять без показа разницы.', '');
    return L.join('\n');
  }

  // ---------- вкладки ----------
  const TABS = [['brain', 'Мозг'], ['hooks', 'Хуки'], ['road', 'Дорожная карта'], ['src', 'Исходники'], ['deliv', 'Выгрузки'], ['kb', 'База знаний'], ['rules', 'Правила']];
  const views = {};
  let curTab = null;
  const tabsEl = $('#tabs');
  TABS.forEach(([id, t]) => { tabsEl.append(h('button', { 'data-tab': id, text: t, onclick: () => showTab(id) })); });
  function showTab(id) {
    curTab = id;
    [...tabsEl.children].forEach(b => b.classList.toggle('on', b.dataset.tab === id));
    if (!views[id]) { views[id] = h('section', { class: 'view', id: 'v-' + id }); $('#main').append(views[id]); BUILD[id](views[id]); }
    Object.keys(views).forEach(k => views[k].classList.toggle('on', k === id));
    if (id === 'brain') requestAnimationFrame(() => { if (!view.fitted) fit(false); });
    lsSet('atlas.tab', id); fxCheck();
  }
  const BUILD = {};

  // ---------- мозг: раскладка ----------
  const RAD = { '0': 160, '1': 225, '2': 320, '3a': 405, '3b': 500, '4': 585, '5': 650 };
  const GANG = { 'Основа': 195, 'Данные': 170, 'Команды': 225, 'Виды': 270, 'Результат': 315, 'Конструкции': 355, 'Инженерия': 55, 'Интерьер': 125, 'Листы': 95, 'Режимы': 95, 'Оболочка': 150, 'Демо': 90 };
  const maxLoc = Math.max(...D.blocks.map(b => b.loc));
  const byLoc = D.blocks.slice().sort((p, q) => q.loc - p.loc || (p.name < q.name ? -1 : 1));
  /** Три самых крупных блока получают кольца; восемь самых крупных — вихревое пятно. */
  const RINGED = new Set(byLoc.slice(0, 3).map(b => b.name)), HASSPOT = new Set(byLoc.slice(0, 8).map(b => b.name));
  const nodes = new Map();
  (function layout() {
    // кольцо за кольцом (от самого населённого): блоки равномерно по кругу в порядке смысловых групп; поворот кольца подбирается
    // так, чтобы блоки не налезали на уже поставленные (с подписями) и держались у своего сектора
    const order = D.layers.slice().sort((p, q) => q.blocks.length - p.blocks.length || p.rank - q.rank);
    const placed = [];
    order.forEach(L => {
      const bs = L.blocks.map(n => BL.get(n)), R = RAD[L.id];
      bs.forEach(b => { b.rad = 18 + 26 * Math.sqrt(b.loc / maxLoc); b.er = RINGED.has(b.name) ? b.rad * 1.75 : b.rad; });
      const items = bs.map(b => ({ b, a: (GANG[b.group] || 0) * Math.PI / 180 })).sort((p, q) => p.a - q.a || (p.b.name < q.b.name ? -1 : 1));
      const n = items.length; let best = 0, bestCost = Infinity;
      for (let o = 0; o < 360; o += 1) {
        const r0 = o * Math.PI / 180; let cost = 0;
        items.forEach((it, i) => {
          const a = r0 + 2 * Math.PI * i / n, x = Math.cos(a) * R, y = Math.sin(a) * R;
          const d = Math.abs(((a - it.a) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI); cost += d * d * 12;
          placed.forEach(q => { const dd = Math.hypot(q.x - x, q.y - y), need = q.b.er + it.b.er + 125; if (dd < need) cost += (need - dd) * (need - dd); });
        });
        if (cost < bestCost) { bestCost = cost; best = r0; }
      }
      items.forEach((it, i) => { const a = best + 2 * Math.PI * i / n, nd = { b: it.b, x: Math.cos(a) * R, y: Math.sin(a) * R, a, R }; nodes.set(it.b.name, nd); placed.push(nd); });
    });
  })();
  const view = { x: 0, y: 0, k: 1, fitted: false };
  let sel = null, hover = null, panelTab = 'card', card = null, pathMode = false, pathPick = [], pathRes = null, zoneMode = false;
  const gEdges = [], gNodes = new Map(), labels = new Map(), ringLabels = [];
  let gLabels = null, gRingLabels = null, focusSet = null;
  let svg, svgL, vp, stage, panelEl, gFiles = null, filesOf = null, tipEl, hudPath;

  function wrap(t, w) {
    const words = t.split(/\s+/), lines = []; let cur = '';
    words.forEach(x => { if (cur && (cur + ' ' + x).length > w) { lines.push(cur); cur = x; } else cur = cur ? cur + ' ' + x : x; });
    if (cur) lines.push(cur);
    return lines.length > 3 ? [lines[0], lines[1], lines.slice(2).join(' ')] : lines;
  }
  /** Ядро: прозрачная область нажатия над звездой (сама звезда рисуется на холсте тел). */
  function coreShape() {
    const g = h('s:g', { class: 'corehex' });
    g.append(h('s:circle', { r: STAR_R + 8, fill: 'transparent' }));
    return g;
  }
  BUILD.brain = function (root) {
    stage = h('div', { id: 'stage' });
    svg = h('s:svg', { id: 'svg' });
    vp = h('s:g', { id: 'vp' });
    gLabels = h('s:g', { id: 'labels' });
    gRingLabels = h('s:g', { id: 'ringlabels' });
    svg.append(vp);
    svgL = h('s:svg', { id: 'svgl' }); svgL.append(gRingLabels, gLabels);
    fxInit();
    const gRings = h('s:g'), gSpoke = h('s:g'), gE = h('s:g'), gN = h('s:g'), gF = h('s:g');
    vp.append(gRings, gSpoke, gE, gF, gN);
    gFiles = gF;
    D.layers.forEach(L => {
      gRings.append(h('s:circle', { class: 'ring', r: RAD[L.id], stroke: LAYCOL[L.id] }));
      // подпись слоя — в самом свободном месте кольца
      let bestA = 0, bestD = -1;
      for (let a = 0; a < 360; a += 4) {
        const x = Math.cos(a * Math.PI / 180) * RAD[L.id], y = Math.sin(a * Math.PI / 180) * RAD[L.id];
        let m = 1e9; nodes.forEach(n => { m = Math.min(m, Math.hypot(n.x - x, n.y - y) - n.b.rad); });
        if (m > bestD + 1e-6) { bestD = m; bestA = a; }
      }
      const t = h('s:text', { class: 'rl', fill: LAYCOL[L.id], text: LAYNAME[L.id] });
      gRingLabels.append(t);
      ringLabels.push({ el: t, x: Math.cos(bestA * Math.PI / 180) * RAD[L.id], y: Math.sin(bestA * Math.PI / 180) * RAD[L.id], w: 46, h: 12 });
    });
    // дорожки от ядра к блокам первых колец
    nodes.forEach(n => { if (n.b.layer === '0' || n.b.layer === '1') gSpoke.append(h('s:line', { class: 'spoke', x1: 0, y1: 0, x2: n.x.toFixed(1), y2: n.y.toFixed(1) })); });
    // связи: пучки по дугам, притянутые к центру
    const revs = new Set(D.edges.map(e => e.a + '>' + e.b));
    D.edges.forEach(e => {
      const A = nodes.get(e.a), B = nodes.get(e.b);
      const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2, pull = 0.4;
      let cx = mx * (1 - pull), cy = my * (1 - pull);
      if (revs.has(e.b + '>' + e.a)) { const dx = B.x - A.x, dy = B.y - A.y, l = Math.hypot(dx, dy) || 1, s = e.a < e.b ? 1 : -1; cx += -dy / l * 16 * s; cy += dx / l * 16 * s; }
      const w = Math.min(3.6, 0.8 + 0.45 * Math.log2(1 + e.n));
      const cls = 'edge' + (isBadEdge(e) ? ' bad' : '') + (coreLayer(e.a) || coreLayer(e.b) ? ' core' : '');
      const p = h('s:path', { class: cls, d: `M${A.x.toFixed(1)} ${A.y.toFixed(1)}Q${cx.toFixed(1)} ${cy.toFixed(1)} ${B.x.toFixed(1)} ${B.y.toFixed(1)}`, 'stroke-width': w.toFixed(2) });
      gEdges.push({ e, el: p, cx, cy, g: [A.x, A.y, cx, cy, B.x, B.y], st: '', bad: isBadEdge(e), core: coreLayer(e.a) || coreLayer(e.b) });
      gE.append(p);
    });
    coreLb = h('s:g', { class: 'corelb' }); coreLb.append(h('s:text', { text: 'Ядро CAD' })); gLabels.append(coreLb);
    gN.append(coreShape());
    gN.firstChild.addEventListener('click', () => { if (dragMoved) return; selectCore(); });
    nodes.forEach(n => {
      const b = n.b, g = h('s:g', { class: 'nd', 'data-b': b.name, transform: `translate(${n.x.toFixed(1)} ${n.y.toFixed(1)})` });
      g.append(h('s:circle', { class: 'hex', r: b.rad, fill: 'transparent' }));
      makeLabel(b);
      if (b.nviol) {
        const v = h('s:g', { transform: `translate(${(b.rad * 0.95 + 5).toFixed(1)} ${(-b.rad * 0.95 - 5).toFixed(1)})` });
        v.append(h('s:circle', { class: 'vb', r: 9 }), h('s:text', { class: 'vt', y: 4, 'text-anchor': 'middle', text: String(b.nviol) }));
        g.append(v);
      }
      g.addEventListener('mouseenter', ev => { hover = b.name; applyFocus(); showTip(ev, b); });
      g.addEventListener('mousemove', ev => showTip(ev, b));
      g.addEventListener('mouseleave', () => { hover = null; applyFocus(); tipEl.hidden = true; });
      g.addEventListener('click', () => { if (dragMoved) return; nodeClick(b.name); });
      gNodes.set(b.name, g); gN.append(g);
    });
    tipEl = h('div', { id: 'tip', hidden: true });
    // HUD
    const chkCore = h('input', { type: 'checkbox', onchange: ev => document.body.classList.toggle('showcore', ev.target.checked) });
    const chkBad = h('input', { type: 'checkbox', onchange: ev => document.body.classList.toggle('showbad', ev.target.checked) });
    const bPath = h('button', { text: 'Путь между блоками', onclick: () => { pathMode = !pathMode; pathPick = []; pathRes = null; zoneMode = false; syncHud(); applyFocus(); } });
    const bDraft = h('button', { text: 'Черновик изменения', onclick: () => { zoneMode = !zoneMode; pathMode = false; panelTab = zoneMode ? 'draft' : 'card'; syncHud(); applyFocus(); renderPanel(); openPanel(); } });
    const bFit = h('button', { text: 'Показать всё', onclick: () => fit(true) });
    hudPath = h('div', { id: 'pathbar', hidden: true });
    const hud = h('div', { id: 'hud' }, h('div', { class: 'row' }, bDraft, bPath, bFit), h('div', { class: 'box row', style: 'gap:12px' }, h('label', {}, chkCore, 'связи с ядром'), h('label', {}, chkBad, 'показать нарушения')));
    function syncHud() { bPath.classList.toggle('on', pathMode); bDraft.classList.toggle('on', zoneMode); updPathBar(); }
    hud.sync = syncHud; stage.sync = syncHud;
    // легенда
    const leg = h('details', { id: 'legend' }, h('summary', {}, 'Слои (ближе к ядру — ниже)'));
    if (window.innerWidth > 760) leg.open = true;
    D.layers.forEach(L => leg.append(h('div', { class: 'lg' }, h('span', { class: 'sw', style: `background:${LAYCOL[L.id]}` }), h('span', { title: L.role }, h('b', {}, LAYNAME[L.id]), ' — ', clip(L.role.split(/[,;]/)[0].replace(/ — основа для дисциплин/, ''), 30)))));
    leg.append(h('div', { class: 'mut', style: 'margin-top:4px' }, 'ф — файлов, фн — функций, т — тестов; красный значок — ключей нарушений границ; пунктир — нарушенная связь.'));
    const zb = h('div', { id: 'zoomb' }, h('button', { text: '+', title: 'Приблизить', onclick: () => zoomBy(1.35) }), h('button', { text: '−', title: 'Отдалить', onclick: () => zoomBy(1 / 1.35) }));
    stage.append(fxBack, svg, fxPl, svgL, fxTop, hud, fxBox(), hudPath, leg, zb, tipEl);
    panelEl = h('aside', { id: 'panel' });
    root.append(stage, panelEl);
    // жесты
    const ptrs = new Map(); let last = null, startPt = null, pinch = null;
    stage.addEventListener('pointerdown', ev => { ptrs.set(ev.pointerId, { x: ev.clientX, y: ev.clientY }); startPt = { x: ev.clientX, y: ev.clientY }; dragMoved = false; last = { x: ev.clientX, y: ev.clientY }; if (ptrs.size === 2) pinch = pinchState(); });
    window.addEventListener('pointermove', ev => {
      if (!ptrs.has(ev.pointerId)) return;
      ptrs.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (ptrs.size === 2 && pinch) { const s = pinchState(); const r = stage.getBoundingClientRect(); zoomAt(s.cx - r.left, s.cy - r.top, view.k * s.d / pinch.d, true); view.x += s.cx - pinch.cx; view.y += s.cy - pinch.cy; pinch = s; setView(); dragMoved = true; return; }
      if (!startPt) return;
      if (Math.hypot(ev.clientX - startPt.x, ev.clientY - startPt.y) > 5) { dragMoved = true; stage.classList.add('drag'); }
      if (dragMoved && last) { view.x += ev.clientX - last.x; view.y += ev.clientY - last.y; setView(); }
      last = { x: ev.clientX, y: ev.clientY };
    });
    const up = ev => { ptrs.delete(ev.pointerId); pinch = null; if (!ptrs.size) { startPt = null; stage.classList.remove('drag'); setTimeout(() => { dragMoved = false; }, 0); } };
    window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    function pinchState() { const a = [...ptrs.values()]; return { cx: (a[0].x + a[1].x) / 2, cy: (a[0].y + a[1].y) / 2, d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1 }; }
    stage.addEventListener('wheel', ev => { ev.preventDefault(); const r = stage.getBoundingClientRect(); zoomAt(ev.clientX - r.left, ev.clientY - r.top, view.k * Math.exp(-ev.deltaY * 0.0016), true); }, { passive: false });
    stage.addEventListener('click', ev => { if (dragMoved || ev.target.closest('.nd,.fl,.corehex,#hud,#legend,#zoomb')) return; deselect(); });
    const onResize = () => { if (curTab === 'brain') { if (!view.userMoved) fit(false); fxResize(); placeLabels(); updateLabels(); } };
    window.addEventListener('resize', onResize);
    if (window.ResizeObserver) new ResizeObserver(onResize).observe(stage);
    syncHud();
    fit(false);
    fxResize(); placeLabels(); updateLabels();
    renderPanel();
    fxCheck();
  };
  // ---------- подписи блоков: вне масштаба графа, с разводкой ----------
  const LH = 13;
  let fxS = { kind: 'rest' };
  /** Перенос названия на две строки целиком (по словам). */
  function wrap2(t) { for (const w of [16, 20, 26, 40]) { const l = wrap(t, w); if (l.length <= 2) return l; } return wrap(t, 40); }
  function makeLabel(b) {
    const lines = wrap2(b.title), sub = `${b.files.length} ф · ${fmtN(b.nfn)} фн · ${b.tests.length} т`;
    const w = Math.max(...lines.map(l => l.length * 6.3), sub.length * 5.4) + 6, hh = lines.length * LH + 12;
    const g = h('s:g', { class: 'lb' });
    lines.forEach((l, i) => g.append(h('s:text', { x: 0, y: -hh / 2 + 11 + i * LH, text: l })));
    const st = h('s:text', { class: 'sub', x: 0, y: -hh / 2 + lines.length * LH + 10, text: sub });
    g.append(st); gLabels.append(g);
    labels.set(b.name, { g, w, h: hh, dx: 0, dy: 1, sub: st });
  }
  const fitK = r => Math.min(r.width, r.height) / (735 * 2) * 0.98;
  /** Разводка подписей на общем виде: для каждой из 16 сторон узла считается штраф за пересечения с узлами, ядром, другими подписями и краями; кольца обходятся по очереди. */
  function placeLabels() {
    if (!stage) return; const r = stage.getBoundingClientRect(); if (!r.width) return;
    const kf = fitK(r), cx = r.width / 2, cy = r.height / 2, names = [...labels.keys()];
    const circ = [{ x: cx, y: cy, r: 92 * kf }];
    nodes.forEach(n => circ.push({ name: n.b.name, x: cx + n.x * kf, y: cy + n.y * kf, r: n.b.er * kf + 3 }));
    const rects = ringLabels.map(l => ({ x0: cx + l.x * kf - l.w / 2, x1: cx + l.x * kf + l.w / 2, y0: cy + l.y * kf - l.h / 2, y1: cy + l.y * kf + l.h / 2 }));
    if (r.width > 700) { rects.push({ x0: 0, x1: 470, y0: 0, y1: 92 }); rects.push({ x0: 0, x1: 250, y0: r.height - 175, y1: r.height }); rects.push({ x0: r.width - 330, x1: r.width, y0: r.height - 50, y1: r.height }); }
    const rectOf = (n, l, a) => { const dx = Math.cos(a), dy = Math.sin(a), d = n.b.er * kf + 5 + Math.abs(dx) * l.w / 2 + Math.abs(dy) * l.h / 2, x = cx + n.x * kf + dx * d, y = cy + n.y * kf + dy * d; return { x0: x - l.w / 2, x1: x + l.w / 2, y0: y - l.h / 2, y1: y + l.h / 2 }; };
    const cost = (name, a, mine) => {
      const n = nodes.get(name), l = labels.get(name), R = rectOf(n, l, a); let c = 0;
      circ.forEach(o => { if (o.name === name) return; const qx = Math.max(R.x0, Math.min(o.x, R.x1)), qy = Math.max(R.y0, Math.min(o.y, R.y1)), pen = o.r - Math.hypot(o.x - qx, o.y - qy); if (pen > 0) c += pen * pen * 3 + 200; });
      rects.forEach(q => { const w = Math.min(R.x1, q.x1) - Math.max(R.x0, q.x0), hgt = Math.min(R.y1, q.y1) - Math.max(R.y0, q.y0); if (w > 0 && hgt > 0) c += w * hgt * 2 + 200; });
      placedR.forEach((q, nm) => { if (nm === name) return; const w = Math.min(R.x1, q.x1) - Math.max(R.x0, q.x0), hgt = Math.min(R.y1, q.y1) - Math.max(R.y0, q.y0); if (w > -3 && hgt > -2) c += (Math.max(w, 0) + 3) * (Math.max(hgt, 0) + 2) * 3 + 300; });
      const out = Math.max(0, 6 - R.x0) + Math.max(0, R.x1 - r.width + 6) + Math.max(0, 6 - R.y0) + Math.max(0, R.y1 - r.height + 6); c += out * out * 2;
      const dd = Math.abs(((a - n.a) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI); c += dd * 14;
      return c;
    };
    const placedR = new Map();
    for (let pass = 0; pass < 5; pass++) names.forEach(nm => {
      let best = 0, bc = Infinity;
      for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12, c = cost(nm, a); if (c < bc) { bc = c; best = a; } }
      const l = labels.get(nm); l.dx = Math.cos(best); l.dy = Math.sin(best); placedR.set(nm, rectOf(nodes.get(nm), l, best));
    });
  }
  /** Положение подписей и подписей колец на экране при текущем масштабе: смещение от узла считается в пикселях экрана. */
  function updateLabels() {
    if (!stage || !labels.size) return;
    const k = view.k, narrow = stage.clientWidth <= 500;
    labels.forEach((l, name) => {
      const n = nodes.get(name), sx = n.x * k + view.x, sy = n.y * k + view.y, d = n.b.er * k + 5 + Math.abs(l.dx) * l.w / 2 + Math.abs(l.dy) * l.h / 2;
      l.g.setAttribute('transform', `translate(${(sx + l.dx * d).toFixed(1)} ${(sy + l.dy * d).toFixed(1)})`);
      const inF = !!(focusSet && focusSet.has(name));
      const vis = k >= 0.2 && (!narrow || inF || k >= 1.15);
      l.g.style.display = vis ? '' : 'none';
      l.sub.style.display = narrow && !inF ? 'none' : '';
    });
    if (coreLb) { const Rs = STAR_R * k, inn = Rs >= 40; coreLb.setAttribute('transform', `translate(${view.x.toFixed(1)} ${(view.y + (inn ? 0 : Rs + 14)).toFixed(1)})`); coreLb.classList.toggle('in', inn); coreLb.style.display = k >= 0.2 ? '' : 'none'; }
    ringLabels.forEach(l => { l.el.setAttribute('transform', `translate(${(l.x * view.k + view.x).toFixed(1)} ${(l.y * view.k + view.y).toFixed(1)})`); l.el.style.display = view.k >= 0.2 ? '' : 'none'; });
  }

  // ---------- эффекты: космос, пыль, блики и частицы по связям ----------
  const LAYRGB = { '0': '207,212,218', '1': '233,169,79', '2': '91,159,207', '3a': '79,179,165', '3b': '154,151,220', '4': '217,143,125', '5': '189,182,142' };
  let fxMode = 'on', fxBack = null, fxTop = null, cB = null, cT = null, fxW = 0, fxH = 0, fxRaf = 0, fxStars = null, fxNeb = null, fxView0 = null, fxSparks = [], fxNextSpark = 0, fxStillQ = 0, fxCount = 0, fxMs = 0, fxFrames = 0, fxBtns = [], fxPl = null, cP = null, fxDpr = 1, bodiesDirty = true, coreLb = null;
  const isDark = () => document.documentElement.getAttribute('data-theme') !== 'light';
  function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function fxInit() {
    fxBack = h('canvas', { class: 'fxc', id: 'fxb' }); fxTop = h('canvas', { class: 'fxc', id: 'fxt' });
    fxPl = h('canvas', { class: 'bodyc', id: 'fxp' }); cB = fxBack.getContext('2d'); cT = fxTop.getContext('2d'); cP = fxPl.getContext('2d');
    let q = null; try { q = new URLSearchParams(location.search).get('fx'); } catch (e) { /* без параметров */ }
    const saved = lsGet('atlas.fx'), reduced = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    fxMode = ['on', 'few', 'off', 'still'].includes(q) ? q : ['on', 'few', 'off'].includes(saved) ? saved : reduced ? 'off' : 'on';
    document.addEventListener('visibilitychange', fxCheck);
  }
  function fxBox() {
    const box = h('div', { class: 'box row fxbox' }, h('span', { class: 'mut' }, 'Эффекты:'));
    [['on', 'вкл'], ['few', 'мало'], ['off', 'выкл']].forEach(([m, t]) => { const b = h('button', { 'data-fx': m, text: t, onclick: () => { fxMode = m; lsSet('atlas.fx', m); fxCheck(); } }); fxBtns.push(b); box.append(b); });
    return box;
  }
  /** Размер холстов по сцене, пыль с фиксированным зерном (одни и те же места при каждой загрузке), туманности один раз на холст. */
  function fxResize() {
    if (!stage) return; const W = stage.clientWidth, H = stage.clientHeight; if (!W) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    [fxBack, fxTop, fxPl].forEach(c => { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); });
    cB.setTransform(dpr, 0, 0, dpr, 0, 0); cT.setTransform(dpr, 0, 0, dpr, 0, 0); cP.setTransform(dpr, 0, 0, dpr, 0, 0); fxDpr = dpr; bodiesDirty = true;
    fxW = W; fxH = H;
    if (!fxStars) {
      const r = rng(20261206); fxStars = [];
      [[150, 0], [110, 1], [70, 2]].forEach(([n, l]) => { for (let i = 0; i < n; i++) { const tint = r(); fxStars.push({ x: r(), y: r(), l, s: [1, 1.4, 2][l] * (0.7 + r() * 0.6), a: [0.35, 0.55, 0.8][l] * (0.5 + r() * 0.5), tw: r() < 0.16, sp: 0.8 + r() * 2.2, ph: r() * 6.28, rgb: tint < 0.12 ? '255,214,170' : tint < 0.3 ? '170,200,255' : '230,238,255' }); } });
    }
    fxTheme(); fxTouch();
  }
  /** Туманности — только в тёмной теме (3 слабых пятна в цветах слоёв), рисуются в отдельный холст один раз. */
  function fxTheme() {
    if (!fxW) return;
    if (!isDark()) { fxNeb = null; fxTouch(); return; }
    const c = document.createElement('canvas'); c.width = fxW; c.height = fxH; const x = c.getContext('2d'), m = Math.min(fxW, fxH);
    [[0.18, 0.3, 0.55, '2', 0.17], [0.82, 0.62, 0.6, '3b', 0.15], [0.45, 0.98, 0.45, '4', 0.11]].forEach(([px, py, rr, ly, a]) => { const g = x.createRadialGradient(px * fxW, py * fxH, 0, px * fxW, py * fxH, rr * m); g.addColorStop(0, `rgba(${LAYRGB[ly]},${a})`); g.addColorStop(0.55, `rgba(${LAYRGB[ly]},${a * 0.35})`); g.addColorStop(1, `rgba(${LAYRGB[ly]},0)`); x.fillStyle = g; x.fillRect(0, 0, fxW, fxH); });
    fxNeb = c; fxTouch();
  }
  // ---------- тела: звезда (ядро) и газовые планеты (блоки), всё считается кодом ----------
  /** Радиус звезды в единицах графа. */
  const STAR_R = 70;
  const LAYRGB_L = { '0': [141, 150, 160], '1': [217, 138, 34], '2': [63, 134, 184], '3a': [47, 154, 140], '3b': [123, 119, 196], '4': [196, 112, 92], '5': [155, 148, 104] };
  const LAYRGB_D = { '0': [207, 212, 218], '1': [233, 169, 79], '2': [91, 159, 207], '3a': [79, 179, 165], '3b': [154, 151, 220], '4': [217, 143, 125], '5': [189, 182, 142] };
  const CREAM = [244, 232, 208];
  const hashStr = s => { let x = 2166136261; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); } return x >>> 0; };
  const cl01 = x => (x < 0 ? 0 : x > 1 ? 1 : x);
  const smooth = (a, b, x) => { const t = cl01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  /** Шум значений на решётке 64x64, периодичный по x с периодом px (чтобы текстура сходилась по долготе). */
  function mkNoise(seed) {
    const r = rng(seed), T = new Float32Array(4096); for (let i = 0; i < 4096; i++) T[i] = r();
    return (x, y, px) => {
      const ix = Math.floor(x), iy = Math.floor(y); let fx = x - ix, fy = y - iy; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
      const x0 = ((ix % px) + px) % px, x1 = (x0 + 1) % px, y0 = iy & 63, y1 = (iy + 1) & 63;
      const a = T[y0 * 64 + x0], b = T[y0 * 64 + x1], c = T[y1 * 64 + x0], d = T[y1 * 64 + x1];
      return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
    };
  }
  /** Дробный шум: сумма октав шума N (частоты по x и y удваиваются, амплитуды вдвое меньше). */
  function fbm(N, u, v, fx, fy, oct) { let s = 0, a = 0.5, t = 0; for (let o = 0; o < oct; o++) { s += a * N(u * fx, v * fy, fx); t += a; a *= 0.5; fx *= 2; fy *= 2; } return s / t; }
  const PW = 256, PH = 128;
  let BD = null;
  const BTEX = {};
  /** Текстура газового гиганта 256x128 (равнопромежуточная): байт 0..199 — полосы облаков, 200..255 — вихревое пятно. Полосы из синусов с искажением шумом, турбулентность растянута вдоль широты. */
  function planetTexture(name, spot) {
    const seed = hashStr(name), N = mkNoise(seed), r = rng(seed ^ 0xA5A5A5), tex = new Uint8Array(PW * PH);
    const nb = 5 + Math.floor(r() * 5), ph1 = r() * 6.28, ph2 = r() * 6.28, warp = 0.05 + 0.05 * r(), turb = 0.2 + 0.12 * r(), k2 = 2.1 + r() * 0.8;
    const sp = spot ? { u: r(), v: (r() < 0.5 ? -1 : 1) * (0.28 + 0.2 * r()), ru: 0.05 + 0.025 * r(), rv: 0.075 + 0.03 * r() } : null;
    for (let y = 0; y < PH; y++) {
      const v = (y + 0.5) / PH * 2 - 1, vq = v * 0.5 + 0.5, pol = 0.18 * Math.pow(Math.abs(v), 3);
      for (let x = 0; x < PW; x++) {
        const u = x / PW;
        const wv = v + warp * (fbm(N, u, vq, 3, 6, 3) - 0.5) * 2;
        const s = Math.sin(wv * Math.PI * nb + ph1) + 0.55 * Math.sin(wv * Math.PI * nb * k2 + ph2);
        let t = 0.5 + 0.36 * Math.tanh(1.5 * s);
        t += turb * (fbm(N, u, vq, 5, 18, 3) - 0.5) + 0.05 * (N(u * 24, vq * 90, 24) - 0.5) - pol;
        let val = -1;
        if (sp) {
          let dx = u - sp.u; dx -= Math.round(dx); dx /= sp.ru; const dy = (v - sp.v) / sp.rv, d2 = dx * dx + dy * dy;
          if (d2 < 2.4) {
            const d = Math.sqrt(d2), sw = Math.sin(Math.atan2(dy, dx) * 2 + d * 7) * 0.5 + 0.5;
            if (d2 < 1) val = 200 + 55 * cl01((1 - d2) * 1.5 * (0.75 + 0.25 * sw)); else t = t * 0.86 + (sw - 0.5) * 0.12 * (2.4 - d2) / 1.4 + 0.04;
          }
        }
        tex[y * PW + x] = val >= 0 ? val : Math.round(cl01(t) * 199);
      }
    }
    return tex;
  }
  /** Палитра планеты из цвета слоя: тёмный — основной — светлый — кремовый; 200..255 — цвет пятна. */
  function planetPal(c, dark) {
    const R = new Uint8Array(256), G = new Uint8Array(256), B = new Uint8Array(256), shadow = [34, 24, 22];
    const st = dark ? [[0, mixc(c, shadow, 0.6)], [0.28, mixc(c, shadow, 0.28)], [0.55, c], [0.82, mixc(c, CREAM, 0.5)], [1, mixc(c, CREAM, 0.8)]]
      : [[0, mixc(c, shadow, 0.5)], [0.28, mixc(c, shadow, 0.2)], [0.55, c], [0.82, mixc(c, CREAM, 0.4)], [1, mixc(c, CREAM, 0.65)]];
    const put = (i, col) => { R[i] = col[0]; G[i] = col[1]; B[i] = col[2]; };
    for (let i = 0; i < 200; i++) { const t = i / 199; let j = 1; while (j < st.length - 1 && t > st[j][0]) j++; const a = st[j - 1], b = st[j]; put(i, mixc(a[1], b[1], cl01((t - a[0]) / (b[0] - a[0])))); }
    const warm = c[0] > c[2] + 40, core = warm ? mixc(c, CREAM, 0.85) : mixc(c, [184, 70, 44], 0.72), edge = mixc(c, CREAM, 0.5);
    for (let i = 200; i < 256; i++) put(i, mixc(edge, core, (i - 200) / 55));
    return { R, G, B };
  }
  /** Спрайт планеты: для каждого пикселя диска заранее считаются строка и долгота текстуры, освещённость (звезда в центре графа) и ободок атмосферы; кадр вращения — только выборка и умножение. */
  function planetBuild(n, dark, spot) {
    const b = n.b, name = b.name, seed = hashStr(name), r = rng(seed ^ 0x51ED27);
    const R = Math.max(44, Math.min(96, Math.round(b.rad * 2.4))), S = Math.ceil(R * 2 * 1.14), c0 = S / 2;
    const tilt = (r() - 0.5) * 0.5, cT = Math.cos(tilt), sT = Math.sin(tilt);
    const dl = Math.hypot(n.x, n.y) || 1, lz = 0.4, lk = Math.sqrt(1 - lz * lz), lx = -n.x / dl * lk, ly = -n.y / dl * lk;
    const amb = dark ? 0.07 : 0.5, rimc = dark ? mixc(LAYRGB_D[b.layer], [190, 215, 255], 0.55) : [70, 92, 120];
    let cnt = 0; const lim = 1 + 0.7 / R, rows = [];
    for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) { const nx = (px + 0.5 - c0) / R, ny = (py + 0.5 - c0) / R; if (nx * nx + ny * ny <= lim * lim) cnt++; }
    const pix = new Int32Array(cnt), rowI = new Uint8Array(cnt), rowN = new Uint8Array(cnt), vF = new Uint8Array(cnt), uF = new Int32Array(cnt), sh = new Uint16Array(cnt), rim = new Uint16Array(cnt), al = new Uint8Array(cnt);
    const cv = document.createElement('canvas'); cv.width = cv.height = S; const cx = cv.getContext('2d'), img = cx.createImageData(S, S), u32 = new Uint32Array(img.data.buffer);
    const rimP = ((rimc[2] | 0) << 16) | ((rimc[1] | 0) << 8) | (rimc[0] | 0);
    let i = 0;
    for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
      const nx = (px + 0.5 - c0) / R, ny = (py + 0.5 - c0) / R, r2 = nx * nx + ny * ny, rr = Math.sqrt(r2), ndx = (nx * lx + ny * ly) / (rr || 1);
      if (r2 <= lim * lim) {
        const q2 = Math.min(r2, 1), z = Math.sqrt(1 - q2), ox = nx * cT + ny * sT, oy = -nx * sT + ny * cT;
        const ndl = nx * lx + ny * ly + z * lz, lit = smooth(-0.3, 0.8, ndl), s = (amb + (1 - amb) * lit) * (0.68 + 0.32 * z);
        const lat = Math.asin(Math.max(-1, Math.min(1, oy))), lon = Math.atan2(ox, z);
        pix[i] = py * S + px; { const fl = Math.max(0, Math.min(PH - 1.001, (lat / Math.PI + 0.5) * PH - 0.5)), r0 = Math.floor(fl); rowI[i] = r0; rowN[i] = r0 + 1; vF[i] = Math.round((fl - r0) * 255); } uF[i] = Math.round(lon / (2 * Math.PI) * PW * 256);
        sh[i] = Math.round(Math.min(1, s) * 256);
        const rf = Math.pow(1 - z, 2.6), ra = dark ? rf * (0.1 + 0.7 * lit) + Math.pow(1 - z, 5) * 0.22 + smooth(0.93, 1.02, rr) * (0.15 + 0.3 * lit) : rf * 0.38;
        rim[i] = Math.round(cl01(ra) * 256); al[i] = Math.round(cl01((1 + 0.5 / R - rr) * R) * 255); i++;
      } else if (dark && rr < 1.14) {
        const t = (rr - 1) / 0.14, a = (1 - t) * (1 - t) * (0.1 + 0.8 * smooth(-0.35, 0.8, ndx)) * 0.38;
        u32[py * S + px] = (Math.round(cl01(a) * 255) << 24) | rimP;
      }
    }
    // ось вращения: наклон и дифференциальное вращение (полосы идут с разной скоростью)
    const p = { n, b, name, R, S, cv, cx, img, u32, nd: cnt, pix, rowI, rowN, vF, uF, sh, rim, al, pal: planetPal(dark ? LAYRGB_D[b.layer] : LAYRGB_L[b.layer], dark), rimc, tex: BTEX['p:' + name] || (BTEX['p:' + name] = planetTexture(name, spot)),
      w: 1 / (150 + (seed % 260)), ph0: r(), dr: 0.11, drph: r() * 6.28, drn: 3 + Math.floor(r() * 3), t: -1, al1: 1, lx, ly, ring: null };
    return p;
  }
  /** Один кадр вращения планеты: фаза в долях оборота. */
  function planetRender(p, phase) {
    const { tex, nd, pix, rowI, rowN, vF, uF, sh, rim, al, u32, pal } = p, pr = pal.R, pg = pal.G, pb = pal.B, rr = p.rimc[0] | 0, rg = p.rimc[1] | 0, rb = p.rimc[2] | 0, rs = new Int32Array(PH);
    for (let y = 0; y < PH; y++) rs[y] = Math.round(phase * (1 + p.dr * Math.sin(y / PH * Math.PI * p.drn + p.drph)) * PW * 256);
    for (let i = 0; i < nd; i++) {
      const ri = rowI[i], rn = rowN[i], pos = uF[i] + rs[ri], x0 = (pos >> 8) & 255, f = pos & 255, bse = ri << 8, a = tex[bse | x0], d = tex[bse | ((x0 + 1) & 255)] - a, ta = d < 90 && d > -90 ? a + ((d * f) >> 8) : a;
      const pn = uF[i] + rs[rn], y0 = (pn >> 8) & 255, g = pn & 255, bn = rn << 8, a2 = tex[bn | y0], d2 = tex[bn | ((y0 + 1) & 255)] - a2, tb = d2 < 90 && d2 > -90 ? a2 + ((d2 * g) >> 8) : a2, dv = tb - ta, t = dv < 90 && dv > -90 ? ta + ((dv * vF[i]) >> 8) : ta, s = sh[i], ra = rim[i];
      let R = (pr[t] * s) >> 8, G = (pg[t] * s) >> 8, B = (pb[t] * s) >> 8;
      if (ra) { const q = 256 - ra; R = (R * q + rr * ra) >> 8; G = (G * q + rg * ra) >> 8; B = (B * q + rb * ra) >> 8; }
      u32[pix[i]] = (al[i] << 24) | (B << 16) | (G << 8) | R;
    }
    p.cx.putImageData(p.img, 0, 0); p.ph = phase;
  }
  /** Кольца (у трёх самых крупных): полосы тонких эллипсов с щелью Кассини, задняя и передняя половины отдельно; на кольце лежит тень планеты. */
  function ringBuild(p, dark) {
    const R = p.R, Z = Math.ceil(R * 2 * 2.3), cx0 = Z / 2, ff = 0.3, seed = hashStr(p.name), r = rng(seed ^ 0x77), beta = (r() - 0.5) * 0.9, col = mixc(dark ? LAYRGB_D[p.b.layer] : LAYRGB_L[p.b.layer], CREAM, 0.55);
    const bands = []; for (let i = 0; i < 80; i++) { const t = i / 79, rad = 1.3 + 0.85 * t; let a = 0.2 + 0.55 * (N1(i * 0.7 + seed % 17)); if (rad > 1.74 && rad < 1.83) a = 0.04; if (rad < 1.44) a *= 0.45; if (rad > 2.08) a *= 0.6; bands.push([rad, a]); }
    function N1(x) { const i = Math.floor(x), f = x - i, h = k => { const s = Math.sin(k * 127.1 + seed) * 43758.5453; return s - Math.floor(s); }; const t = f * f * (3 - 2 * f); return h(i) * (1 - t) + h(i + 1) * t; }
    const ang = Math.atan2(-p.ly, -p.lx);   // направление тени: от звезды
    const mk = back => {
      const cv = document.createElement('canvas'); cv.width = cv.height = Z; const c = cv.getContext('2d');
      c.translate(cx0, cx0); c.rotate(beta); c.save(); c.beginPath(); c.rect(-Z, back ? -Z : 0, 2 * Z, Z); c.clip();
      bands.forEach(([rad, a]) => { c.strokeStyle = `rgba(${col[0] | 0},${col[1] | 0},${col[2] | 0},${(a * (dark ? 1 : 0.8)).toFixed(3)})`; c.lineWidth = R * 0.85 / 80 * 1.5 + 0.4; c.beginPath(); c.ellipse(0, 0, rad * R, rad * R * ff, 0, 0, 6.2832); c.stroke(); });
      c.restore();
      // тень планеты на кольце: мягкий вытянутый овал в сторону от звезды (одинаков в обеих половинах — шва нет)
      c.save(); c.rotate(-beta); c.rotate(ang); c.globalCompositeOperation = 'source-atop'; c.translate(1.55 * R, 0); c.scale(1.45, 1);
      const g = c.createRadialGradient(0, 0, 0, 0, 0, R * 0.98), sc = dark ? '4,5,10' : '40,50,70', sa = dark ? 0.8 : 0.5;
      g.addColorStop(0, `rgba(${sc},${sa})`); g.addColorStop(0.7, `rgba(${sc},${sa * 0.9})`); g.addColorStop(1, `rgba(${sc},0)`); c.fillStyle = g; c.fillRect(-R, -R, R * 2, R * 2); c.restore();
      return cv;
    };
    p.ring = { Z, back: mk(true), front: mk(false) };
  }
  // ----- звезда -----
  const SW = 512, SH = 256, SR = 84;
  /** Текстура грануляции звезды 512x256: ячейки Вороного (яркие центры, тёмные межъячеечные дорожки), сходится по долготе. */
  function worleyTex(seed, gx, gy) {
    const r = rng(seed), px = new Float32Array(gx * gy * 3), out = new Uint8Array(SW * SH);
    for (let i = 0; i < gx * gy; i++) { px[i * 3] = r(); px[i * 3 + 1] = r(); px[i * 3 + 2] = r(); }
    for (let y = 0; y < SH; y++) {
      const fy = y / SH * gy, cy = Math.floor(fy);
      for (let x = 0; x < SW; x++) {
        const fx = x / SW * gx, cx = Math.floor(fx); let f1 = 9, f2 = 9, id = 0;
        for (let j = -1; j <= 1; j++) {
          const yy = cy + j; if (yy < 0 || yy >= gy) continue;
          for (let i = -1; i <= 1; i++) { const xx = ((cx + i) % gx + gx) % gx, k = (yy * gx + xx) * 3, ddx = cx + i + px[k] - fx, ddy = yy + px[k + 1] - fy, d = Math.hypot(ddx, ddy * 1.0); if (d < f1) { f2 = f1; f1 = d; id = px[k + 2]; } else if (d < f2) f2 = d; }
        }
        out[y * SW + x] = Math.round(168 + 68 * smooth(0, 0.65, f2 - f1) + 24 * (id - 0.5));
      }
    }
    return out;
  }
  /** Текстура тёмных пятен звезды: группы пятен (тень и полутень с нитями) на равнопромежуточной развёртке. */
  function spotTex(seed) {
    const r = rng(seed), out = new Uint8Array(SW * SH), grp = [];
    for (let g = 0; g < 3; g++) { const gu = r(), gv = (r() < 0.5 ? -1 : 1) * (0.12 + 0.25 * r()); for (let s = 0, m = 2 + Math.floor(r() * 2); s < m; s++) grp.push({ u: gu + (r() - 0.5) * 0.06, v: gv + (r() - 0.5) * 0.08, rho: 0.05 + r() * 0.045 }); }
    for (let y = 0; y < SH; y++) {
      const v = (y + 0.5) / SH * 2 - 1;
      for (let x = 0; x < SW; x++) {
        const u = x / SW; let m = 0;
        for (let i = 0; i < grp.length; i++) { const q = grp[i]; let du = u - q.u; du -= Math.round(du); du *= 2 * Math.PI; const dv = (v - q.v) * Math.PI / 2, d = Math.hypot(du * Math.cos(v * Math.PI / 2), dv) / q.rho; if (d < 2.4) { const fil = 0.82 + 0.18 * Math.sin(Math.atan2(dv, du) * 13 + q.u * 40); m = Math.max(m, 255 * Math.max(smooth(0.62, 0.34, d), 0.5 * smooth(1.55, 0.7, d) * fil)); } }
        out[y * SW + x] = m;
      }
    }
    return out;
  }
  const STARLUT = [[0, [26, 4, 0]], [40, [104, 20, 0]], [80, [188, 68, 5]], [120, [240, 118, 12]], [160, [255, 162, 34]], [200, [255, 198, 78]], [235, [255, 226, 138]], [255, [255, 243, 198]]];
  /** Спрайт звезды: карта пикселей диска (строка и долгота текстуры, потемнение к краю), палитра яркости и спрайт короны. */
  function starBuild() {
    const S = SR * 2, c0 = SR;
    const cv = document.createElement('canvas'); cv.width = cv.height = S; const cx = cv.getContext('2d'), img = cx.createImageData(S, S), u32 = new Uint32Array(img.data.buffer);
    let cnt = 0; const lim = 1 + 0.6 / SR;
    for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) { const nx = (px + 0.5 - c0) / SR, ny = (py + 0.5 - c0) / SR; if (nx * nx + ny * ny <= lim * lim) cnt++; }
    const pix = new Int32Array(cnt), rowI = new Uint8Array(cnt), uF = new Int32Array(cnt), limb = new Uint16Array(cnt), al = new Uint8Array(cnt), tilt = 0.2, cT = Math.cos(tilt), sT = Math.sin(tilt);
    let i = 0;
    for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
      const nx = (px + 0.5 - c0) / SR, ny = (py + 0.5 - c0) / SR, r2 = nx * nx + ny * ny;
      if (r2 > lim * lim) continue;
      const q2 = Math.min(r2, 1), z = Math.sqrt(1 - q2), ox = nx * cT + ny * sT, oy = -nx * sT + ny * cT;
      pix[i] = py * S + px; rowI[i] = Math.max(0, Math.min(SH - 1, Math.floor((Math.asin(Math.max(-1, Math.min(1, oy))) / Math.PI + 0.5) * SH))); uF[i] = Math.round(Math.atan2(ox, z) / (2 * Math.PI) * SW * 256);
      limb[i] = Math.round(256 * (1 - 0.64 * Math.pow(1 - z, 1.1))); al[i] = Math.round(cl01((1 + 0.5 / SR - Math.sqrt(r2)) * SR) * 255); i++;
    }
    const lut = new Uint32Array(256); for (let v = 0; v < 256; v++) { let j = 1; while (j < STARLUT.length - 1 && v > STARLUT[j][0]) j++; const a = STARLUT[j - 1], b = STARLUT[j], c = mixc(a[1], b[1], cl01((v - a[0]) / (b[0] - a[0]))); lut[v] = (c[2] << 16) | (c[1] << 8) | c[0]; }
    // корона: лучи по углу и плавный спад по радиусу; спрайт 320x320, звезда занимает радиус 47 пикселей
    const CZ = 320, cc = CZ / 2, Rc = cc / 3.4, coro = document.createElement('canvas'); coro.width = coro.height = CZ; const kx = coro.getContext('2d'), kimg = kx.createImageData(CZ, CZ), k32 = new Uint32Array(kimg.data.buffer), N = mkNoise(4242);
    for (let py = 0; py < CZ; py++) for (let px = 0; px < CZ; px++) {
      const dx = px + 0.5 - cc, dy = py + 0.5 - cc, rr = Math.hypot(dx, dy) / Rc; if (rr < 0.96 || rr > 3.4) continue;
      const th = Math.atan2(dy, dx) / (2 * Math.PI) + 0.5, n1 = N(th * 14, 0.3, 14), n2 = N(th * 37, 0.7, 37), ray = Math.pow(n1, 3) * 0.8 + Math.pow(n2, 4) * 0.55;
      const e = rr - 1, a = (0.6 * Math.exp(-e * 2.6) + 0.2 * Math.exp(-e * 0.95) + 0.95 * ray * Math.exp(-e * 0.62)) * smooth(0.96, 1.05, rr) * smooth(3.4, 2.5, rr);
      const t = cl01(e / 1.9), col = t < 0.5 ? mixc([255, 238, 176], [255, 168, 70], t * 2) : mixc([255, 168, 70], [226, 84, 28], (t - 0.5) * 2);
      k32[py * CZ + px] = (Math.round(cl01(a) * 255) << 24) | (col[2] << 16) | (col[1] << 8) | col[0];
    }
    kx.putImageData(kimg, 0, 0);
    return { S, cv, cx, img, u32, nd: cnt, pix, rowI, uF, limb, al, lut, A: worleyTex(11, 84, 42), B: worleyTex(23, 40, 20), Sp: spotTex(5), coro, CZ, Rc, t: -1 };
  }
  /** Кадр звезды: два слоя грануляции плывут в разные стороны (кипение), пятна вращаются вместе с диском, потемнение к краю и покраснение берутся из палитры. */
  function starRender(s, tt) {
    const { A, B, Sp, nd, pix, rowI, uF, limb, al, u32, lut } = s;
    const sA = Math.round((0.011 * tt + 0.05) * SW * 256), sB = Math.round((-0.008 * tt + 0.4) * SW * 256), sS = Math.round(0.0072 * tt * SW * 256);
    for (let i = 0; i < nd; i++) {
      const b = rowI[i] << 9, u = uF[i];
      const g = (A[b | (((u + sA) >> 8) & 511)] + B[b | (((u + sB) >> 8) & 511)]) >> 1, sp = Sp[b | (((u + sS) >> 8) & 511)];
      let v = (g * (256 - ((sp * 205) >> 8))) >> 8; v = (v * limb[i]) >> 8; if (v > 255) v = 255;
      u32[pix[i]] = (al[i] << 24) | lut[v];
    }
    s.cx.putImageData(s.img, 0, 0); s.t = tt;
  }
  /** Строит звезду и планеты (один раз; при смене темы пересобираются только освещение и палитры, текстуры остаются). */
  function bodiesBuild(dark) {
    const t0 = performance.now(), keep = BD;
    const star = keep && keep.star ? keep.star : starBuild();
    BD = { dark, star, planets: [], rr: 0, T0: null, frame: 0, proms: [], flares: [], nextProm: 2.5, nextFlare: 1.5, ms: 0 };
    nodes.forEach(n => { const p = planetBuild(n, dark, HASSPOT.has(n.b.name)); if (RINGED.has(n.b.name)) ringBuild(p, dark); BD.planets.push(p); });
    BD.ms = performance.now() - t0;
  }
  /** Рисует звезду: широкое свечение, корона с лучами (два слоя вращаются в разные стороны), диск, протуберанцы и вспышки на лимбе. */
  function drawStar(c, tt, live, dark, k, vx, vy) {
    const s = BD.star, Rs = STAR_R * k * (1 + (live ? 0.012 * Math.sin(tt * 1.1) : 0)), br = live ? 0.93 + 0.07 * Math.sin(tt * 1.3) : 1, rad0 = STAR_R * k;
    if (vx + Rs * 4 < 0 || vy + Rs * 4 < 0 || vx - Rs * 4 > fxW || vy - Rs * 4 > fxH) return;
    if (live ? (s.t < 0 || BD.frame % 4 === 0) : s.t !== 0) starRender(s, live ? tt : 0);
    c.save(); c.translate(vx, vy);
    if (dark) c.globalCompositeOperation = 'lighter';
    const hg = c.createRadialGradient(0, 0, Rs * 0.9, 0, 0, Rs * 5.2);
    hg.addColorStop(0, `rgba(255,150,40,${dark ? 0.34 * br : 0.22})`); hg.addColorStop(0.3, `rgba(255,120,30,${dark ? 0.12 * br : 0.08})`); hg.addColorStop(1, 'rgba(255,100,20,0)');
    c.fillStyle = hg; c.fillRect(-Rs * 5.2, -Rs * 5.2, Rs * 10.4, Rs * 10.4);
    const csz = Rs * 3.4 * 2, rot = live ? tt * 0.012 : 0.4;
    c.globalAlpha = (dark ? 0.95 : 0.5) * br; c.save(); c.rotate(rot); c.drawImage(s.coro, -csz / 2, -csz / 2, csz, csz); c.restore();
    c.globalAlpha = (dark ? 0.55 : 0.28) * br; c.save(); c.rotate(-rot * 0.7 + 2.1); c.scale(-1, 1); c.drawImage(s.coro, -csz / 2, -csz / 2, csz, csz); c.restore();
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    // протуберанцы и вспышки на лимбе
    const arcs = live ? BD.proms : [{ t0: -2, life: 4, ang: -0.9, w: 0.2, h: 0.42 }], fls = live ? BD.flares : [];
    if (live) {
      if (tt >= BD.nextProm && BD.proms.length < 2) { BD.proms.push({ t0: tt, life: 7 + Math.random() * 4, ang: Math.random() * 6.28, w: 0.12 + Math.random() * 0.12, h: 0.3 + Math.random() * 0.3 }); BD.nextProm = tt + 6 + Math.random() * 9; }
      if (tt >= BD.nextFlare) { BD.flares.push({ t0: tt, life: 1.6, ang: Math.random() * 6.28 }); BD.nextFlare = tt + 4 + Math.random() * 8; }
      BD.proms = BD.proms.filter(p => tt - p.t0 < p.life); BD.flares = BD.flares.filter(p => tt - p.t0 < p.life);
    }
    c.globalCompositeOperation = dark ? 'lighter' : 'source-over';
    arcs.forEach(p => {
      const u = live ? (tt - p.t0) / p.life : 0.5, g = Math.pow(Math.sin(Math.PI * cl01(u)), 0.7), hh = 1 + p.h * g * 1.35, a0 = p.ang - p.w, a1 = p.ang + p.w, am0 = p.ang - p.w * 0.55, am1 = p.ang + p.w * 0.55, q = Rs / 60;
      const path = () => { c.beginPath(); c.moveTo(Math.cos(a0) * Rs * 0.97, Math.sin(a0) * Rs * 0.97); c.bezierCurveTo(Math.cos(am0) * Rs * hh, Math.sin(am0) * Rs * hh, Math.cos(am1) * Rs * hh, Math.sin(am1) * Rs * hh, Math.cos(a1) * Rs * 0.97, Math.sin(a1) * Rs * 0.97); };
      [[10, 'rgba(255,70,20,', 0.1], [4.6, 'rgba(255,120,40,', 0.22], [1.6, 'rgba(255,196,120,', 0.55]].forEach(([w, col, al]) => { c.lineWidth = w * q; c.strokeStyle = col + (al * g * (dark ? 1 : 0.7)).toFixed(3) + ')'; c.lineCap = 'round'; path(); c.stroke(); });
    });
    fls.forEach(p => {
      const u = (tt - p.t0) / p.life, a = Math.sin(Math.PI * u), x = Math.cos(p.ang) * Rs, y = Math.sin(p.ang) * Rs, r = Rs * (0.2 + 0.5 * u), g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(255,248,215,${(0.9 * a).toFixed(3)})`); g.addColorStop(0.35, `rgba(255,190,90,${(0.4 * a).toFixed(3)})`); g.addColorStop(1, 'rgba(255,120,30,0)'); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
    });
    c.globalCompositeOperation = 'source-over';
    const d = rad0 * (1 + (live ? 0.012 * Math.sin(tt * 1.1) : 0)) * 2; c.drawImage(s.cv, -d / 2, -d / 2, d, d);
    c.restore();
  }
  /** Планеты: обновление кадров вращения по очереди (бюджет пикселей на кадр), затем отрисовка с кольцами и затуханием вне фокуса. */
  function drawBodies(T, live) {
    bodiesDirty = false; const c = cP; if (!fxW || !c) return;
    const dark = isDark(); if (!BD || BD.dark !== dark) bodiesBuild(dark);
    if (live && BD.T0 == null) BD.T0 = T;
    const tt = live ? T - BD.T0 : 0, k = view.k, vx = view.x, vy = view.y;
    c.setTransform(fxDpr, 0, 0, fxDpr, 0, 0); c.clearRect(0, 0, fxW, fxH); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    BD.frame++;
    drawStar(c, tt, live, dark, k, vx, vy);
    const P = BD.planets, np = P.length, on = p => { const sx = p.n.x * k + vx, sy = p.n.y * k + vy, r = p.b.rad * k * 2.4; return sx > -r && sy > -r && sx < fxW + r && sy < fxH + r; };
    if (!live) P.forEach(p => { if (p.t !== 0) { planetRender(p, p.ph0); p.t = 0; } });
    else {
      let budget = 13000, last = -1;
      for (let j = 0; j < np && budget > 0; j++) { const p = P[(BD.rr + j) % np]; if (p.t >= 0 && tt - p.t < 0.3 && p.t !== 0) continue; if (!on(p)) continue; planetRender(p, p.ph0 + tt * p.w); p.t = tt || 1e-6; budget -= p.nd; last = (BD.rr + j + 1) % np; }
      if (last >= 0) BD.rr = last;
    }
    P.forEach(p => {
      const n = p.n, sx = n.x * k + vx, sy = n.y * k + vy, Rs = p.b.rad * k, scale = Rs / p.R; if (!on(p)) return;
      const target = n.dim ? (dark ? 0.2 : 0.28) : 1; p.al1 = live ? p.al1 + (target - p.al1) * 0.25 : target; if (Math.abs(p.al1 - target) < 0.01) p.al1 = target; else if (live) bodiesDirty = true;
      c.globalAlpha = p.al1;
      if (p.ring) { const z = p.ring.Z * scale; c.drawImage(p.ring.back, sx - z / 2, sy - z / 2, z, z); }
      const d = p.S * scale; c.drawImage(p.cv, sx - d / 2, sy - d / 2, d, d);
      if (p.ring) { const z = p.ring.Z * scale; c.drawImage(p.ring.front, sx - z / 2, sy - z / 2, z, z); }
    });
    c.globalAlpha = 1;
  }
  const fxRunning = () => (fxMode === 'on' || fxMode === 'few') && curTab === 'brain' && !document.hidden;
  /** Запрос перерисовки статичной части (пыль, блики), когда цикл анимации не идёт. */
  function fxTouch() {
    bodiesDirty = true;
    if ((fxRunning() && fxMode === 'on') || fxStillQ || !cB) return;
    fxStillQ = requestAnimationFrame(() => { fxStillQ = 0; if (fxRunning() && fxMode === 'few') return; if (fxMode !== 'off') { drawBg(0); cT.clearRect(0, 0, fxW, fxH); } if (curTab === 'brain') drawBodies(0, false); });
  }
  /** Применяет режим: показ холстов, запуск и остановка цикла (пауза при скрытой вкладке браузера и вне «Мозга»). */
  function fxCheck() {
    if (!stage) return;
    stage.classList.toggle('fx-off', fxMode === 'off');
    stage.dataset.fx = fxMode;
    fxBtns.forEach(b => b.classList.toggle('on', b.dataset.fx === fxMode));
    if (fxMode === 'off') { cancelAnimationFrame(fxRaf); fxRaf = 0; fxTouch(); return; }
    if (fxRunning()) { if (!fxRaf) fxRaf = requestAnimationFrame(fxLoop); } else { cancelAnimationFrame(fxRaf); fxRaf = 0; fxTouch(); }
  }
  function fxLoop(now) {
    fxRaf = 0; if (!fxRunning()) return;
    const t0 = performance.now(), T = now / 1000;
    drawBg(T); drawTop(T);
    if (fxMode === 'on') drawBodies(T, true); else if (bodiesDirty) drawBodies(0, false);
    fxMs = fxMs ? fxMs * 0.92 + (performance.now() - t0) * 0.08 : performance.now() - t0; fxFrames++;
    fxRaf = requestAnimationFrame(fxLoop);
  }
  function drawBg(T) {
    const c = cB, W = fxW, H = fxH, dark = isDark(); if (!W) return;
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.clearRect(0, 0, W, H);
    const v0 = fxView0 || view, dx = view.x - v0.x, dy = view.y - v0.y, dz = view.k / v0.k;
    if (fxNeb) c.drawImage(fxNeb, -0.075 * W + dx * 0.03, -0.075 * H + dy * 0.03, W * 1.15, H * 1.15);
    const F = [0.025, 0.06, 0.12], mul = dark ? 1 : 0.55;
    for (let i = 0; i < fxStars.length; i++) {
      const st = fxStars[i], f = F[st.l], zs = 1 + (dz - 1) * f * 0.5;
      let x = (((st.x * W + dx * f) % W) + W) % W, y = (((st.y * H + dy * f) % H) + H) % H;
      x = W / 2 + (x - W / 2) * zs; y = H / 2 + (y - H / 2) * zs;
      let a = st.a * mul; if (st.tw && fxMode === 'on' && T) a *= 0.5 + 0.5 * Math.sin(T * st.sp + st.ph);
      c.globalAlpha = a; c.fillStyle = dark ? `rgb(${st.rgb})` : 'rgb(78,98,128)'; c.fillRect(x, y, st.s, st.s);
    }
    c.globalAlpha = 1;
    if (!dark) return;
    c.globalCompositeOperation = 'lighter';
    const glow = (x, y, rad, rgb, a) => { const g = c.createRadialGradient(x, y, 0, x, y, rad); g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(0.4, `rgba(${rgb},${a * 0.35})`); g.addColorStop(1, `rgba(${rgb},0)`); c.fillStyle = g; c.fillRect(x - rad, y - rad, rad * 2, rad * 2); };
    const f = hover || sel;
    nodes.forEach((n, name) => { const big = n.b.rad >= 27, on = name === f; if (!big && !on) return; glow(n.x * view.k + view.x, n.y * view.k + view.y, n.b.rad * view.k * (on ? 4.2 : 3.2), LAYRGB[n.b.layer], on ? 0.34 : 0.16); });
    c.globalCompositeOperation = 'source-over';
  }
  const PCOL = {
    dark: { rest: '190,215,238', bad: '255,109,90', out: '120,200,255', in: '255,180,90', path: '130,240,175', zone: '255,176,70', spark: '255,190,100' },
    light: { rest: '70,92,118', bad: '204,51,24', out: '31,111,174', in: '201,106,0', path: '31,154,88', zone: '217,122,0', spark: '224,122,5' },
  };
  const bez = (g, t, k, vx, vy) => { const u = 1 - t, x = u * u * g[0] + 2 * u * t * g[2] + t * t * g[4], y = u * u * g[1] + 2 * u * t * g[3] + t * t * g[5]; return [x * k + vx, y * k + vy]; };
  /** Частицы-импульсы: в покое редкие и тусклые по видимым связям; у выбранного блока яркие (входящие и исходящие разным цветом); цепочкой по пути; волной по зоне влияния; искры из ядра. */
  function drawTop(T) {
    const c = cT; c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, fxW, fxH); c.globalAlpha = 1;
    if (fxMode === 'still' || fxMode === 'off') { fxCount = 0; return; }
    const dark = isDark(), pc = dark ? PCOL.dark : PCOL.light, k = view.k, vx = view.x, vy = view.y, mult = fxMode === 'few' ? 0.4 : 1, showCore = document.body.classList.contains('showcore');
    const B = {}; let n = 0;
    const add = (cat, p, rad, lv) => { if (n >= 1500) return; const key = cat + lv; (B[key] || (B[key] = { cat, lv, v: [] })).v.push(p[0], p[1], rad * (lv ? 0.8 : 1)); n++; };
    const A = [[1, 0.5, 0.25], [1, 0.45, 0.2]];
    for (let i = 0; i < gEdges.length; i++) {
      const o = gEdges[i], st = o.st; if (st === 'dim' || st === 'path' || st === 'zone') continue;
      if (st === '' && o.core && !showCore) continue;
      const w = Math.log2(1 + o.e.n), act = st !== '', cnt = Math.max(1, Math.round((act ? 1 + Math.floor(w / 2) : 1 + Math.floor(w / 4)) * (act ? 3 : 1) * mult)), sp = (0.05 + 0.03 * w) * (act ? 1.7 : 1);
      const cat = o.bad ? (act ? 'bad' : 'badr') : act ? st : 'rest';
      for (let j = 0; j < cnt; j++) { const t = (T * sp + i * 0.381 + j / cnt) % 1; for (let lv = 0; lv < 3; lv++) { const tt = t - 0.012 * lv; if (tt < 0) continue; add(cat, bez(o.g, tt, k, vx, vy), act ? 2.1 : 1.3, lv); } }
    }
    if (fxS.kind === 'path' && fxS.seq.length > 1) {
      const L = fxS.seq.length - 1;
      for (let j = 0; j < 6; j++) {
        const u = ((T * 0.3 + j / 6) % 1) * L, sg = Math.min(L - 1, Math.floor(u)), tt = u - sg, a = fxS.seq[sg], b = fxS.seq[sg + 1];
        const o = gEdges.find(q => q.e.a === a && q.e.b === b), r = gEdges.find(q => q.e.a === b && q.e.b === a);
        for (let lv = 0; lv < 3; lv++) { const q = Math.max(0, tt - 0.02 * lv), pos = o ? bez(o.g, q, k, vx, vy) : r ? bez(r.g, 1 - q, k, vx, vy) : null; if (pos) add('path', pos, 3, lv); }
      }
    } else if (fxS.kind === 'zone') {
      const per = fxS.maxD + 1.4;
      for (let i = 0; i < gEdges.length; i++) { const o = gEdges[i]; if (o.st !== 'zone') continue; for (let j = 0; j < 3; j++) { const t = ((T * 0.55 + j * per / 3) % per) - o.zd; if (t < 0 || t > 1) continue; for (let lv = 0; lv < 3; lv++) { const tt = t - 0.03 * lv; if (tt < 0) continue; add(o.bad ? 'bad' : 'zone', bez(o.g, 1 - tt, k, vx, vy), 2.6, lv); } } }
    }
    if (fxMode === 'on') {
      if (T >= fxNextSpark) { const t3 = [...nodes.values()].filter(q => q.b.layer === '0' || q.b.layer === '1'); const tg = t3[Math.floor(Math.random() * t3.length)]; if (tg) fxSparks.push({ x: tg.x, y: tg.y, t0: T }); fxNextSpark = T + 0.7 + Math.random() * 1.6; }
      fxSparks = fxSparks.filter(s => T - s.t0 < 1.1);
      fxSparks.forEach(s => { const u = (T - s.t0) / 1.1; for (let lv = 0; lv < 3; lv++) { const q = Math.max(0, u - 0.04 * lv); add('spark', [(s.x * q) * k + vx, (s.y * q) * k + vy], 2.6, lv); } });
    }
    if (dark) c.globalCompositeOperation = 'lighter';
    const alphaOf = { rest: [0.24, 0.12, 0.06], badr: [0.24, 0.12, 0.06], out: [0.95, 0.5, 0.25], in: [0.95, 0.5, 0.25], bad: [0.95, 0.5, 0.25], path: [1, 0.6, 0.3], zone: [0.95, 0.5, 0.25], spark: [1, 0.6, 0.3] };
    for (const key in B) {
      const g = B[key], rgb = pc[g.cat === 'badr' ? 'bad' : g.cat]; c.fillStyle = `rgb(${rgb})`; c.globalAlpha = alphaOf[g.cat][g.lv] * (dark ? 1 : 0.85);
      c.beginPath(); for (let i = 0; i < g.v.length; i += 3) { c.moveTo(g.v[i] + g.v[i + 2], g.v[i + 1]); c.arc(g.v[i], g.v[i + 1], g.v[i + 2], 0, 6.2832); } c.fill();
    }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; fxCount = n;
  }
  let dragMoved = false;
  function setView() { vp.setAttribute('transform', `translate(${view.x.toFixed(2)} ${view.y.toFixed(2)}) scale(${view.k.toFixed(4)})`); svg.style.setProperty('--lf', Math.max(6, Math.min(25, 11.5 / view.k)).toFixed(2) + 'px'); svg.classList.toggle('zf', view.k > 0.85); if (labels.size) updateLabels(); fxTouch(); }
  function zoomAt(px, py, k, user) { k = Math.max(0.2, Math.min(5, k)); const f = k / view.k; view.x = px - (px - view.x) * f; view.y = py - (py - view.y) * f; view.k = k; if (user) view.userMoved = true; setView(); }
  function zoomBy(f) { const r = stage.getBoundingClientRect(); animateTo(zoomTarget(r.width / 2, r.height / 2, view.k * f)); }
  function zoomTarget(px, py, k) { k = Math.max(0.2, Math.min(5, k)); const f = k / view.k; return { x: px - (px - view.x) * f, y: py - (py - view.y) * f, k }; }
  let anim = 0;
  function animateTo(t) {
    cancelAnimationFrame(anim); const s = { x: view.x, y: view.y, k: view.k }, t0 = performance.now(), dur = 420;
    const step = now => { let u = Math.min(1, (now - t0) / dur); u = u < .5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2; view.x = s.x + (t.x - s.x) * u; view.y = s.y + (t.y - s.y) * u; view.k = s.k + (t.k - s.k) * u; setView(); if (u < 1) anim = requestAnimationFrame(step); };
    anim = requestAnimationFrame(step);
  }
  function fit(animate) {
    if (!stage) return; const r = stage.getBoundingClientRect(); if (!r.width) return;
    const k = fitK(r);
    const phone = r.width < 700;
    const t = { x: r.width / 2, y: r.height / 2, k };
    view.fitted = true; view.userMoved = false; fxView0 = { x: t.x, y: t.y, k: t.k };
    if (animate) animateTo(t); else { Object.assign(view, t); setView(); }
  }
  function focusOn(name, k) {
    const n = nodes.get(name), r = stage.getBoundingClientRect(); const kk = k || 1.3;
    const px = (panelEl && window.innerWidth > 760 ? r.width / 2 : r.width / 2), py = window.innerWidth > 760 ? r.height / 2 : r.height * 0.28;
    animateTo({ x: px - n.x * kk, y: py - n.y * kk, k: kk }); view.userMoved = true;
  }
  function pulse(name) {
    const n = nodes.get(name), g = h('s:g', { transform: `translate(${n.x} ${n.y})` });
    g.append(h('s:circle', { class: 'pulse', r: n.b.rad + 6 })); vp.append(g); setTimeout(() => g.remove(), 3500);
  }
  function showTip(ev, b) {
    const r = stage.getBoundingClientRect();
    tipEl.hidden = false; tipEl.textContent = '';
    tipEl.append(h('b', {}, b.title), h('div', { class: 'mut' }, `${b.name} · ${LAYNAME[b.layer]} · ${b.group}`), h('div', {}, `зависит от ${outE.get(b.name).length}, от него зависят ${inE.get(b.name).length}`), h('div', {}, `${b.files.length} файлов, ${fmtN(b.loc)} строк, ${fmtN(b.nfn)} функций, ${b.tests.length} тестов`));
    let x = ev.clientX - r.left + 14, y = ev.clientY - r.top + 14;
    if (x + 300 > r.width) x = ev.clientX - r.left - 310; if (y + 90 > r.height) y -= 100;
    tipEl.style.left = Math.max(4, x) + 'px'; tipEl.style.top = Math.max(4, y) + 'px';
  }
  /** Подсветка: наведённый или выбранный блок, путь зависимости, зона влияния черновика. */
  function applyFocus() {
    const f = hover || sel;
    const z = zoneMode || draft.items.length ? zone() : null;
    gEdges.forEach(o => { o.el.classList.remove('dim', 'in', 'out', 'path', 'zone'); o.st = ''; });
    gNodes.forEach(g => g.classList.remove('dim', 'z1', 'z2', 'z3'));
    fxS = { kind: 'rest' }; focusSet = null;
    if (pathRes) {
      const set = new Set(pathRes.nodes); focusSet = set;
      gEdges.forEach(o => { if (pathRes.edges.has(o.e.a + '>' + o.e.b)) { o.el.classList.add('path'); o.st = 'path'; } else { o.el.classList.add('dim'); o.st = 'dim'; } });
      gNodes.forEach((g, n) => { if (!set.has(n)) g.classList.add('dim'); });
      fxS = { kind: 'path', seq: pathRes.nodes.slice() };
    } else if (f) {
      const rel = new Set([f]); focusSet = rel;
      gEdges.forEach(o => {
        if (o.e.a === f) { o.el.classList.add('out'); o.st = 'out'; rel.add(o.e.b); } else if (o.e.b === f) { o.el.classList.add('in'); o.st = 'in'; rel.add(o.e.a); } else { o.el.classList.add('dim'); o.st = 'dim'; }
      });
      gNodes.forEach((g, n) => { if (!rel.has(n)) g.classList.add('dim'); });
      fxS = { kind: 'focus', f };
    } else if (z && z.marked.size) {
      let maxD = 0; z.depth.forEach(v => { maxD = Math.max(maxD, v); });
      gEdges.forEach(o => { const da = z.depth.get(o.e.a), db = z.depth.get(o.e.b); if (da != null && db != null && da === db + 1) { o.el.classList.add('zone'); o.st = 'zone'; o.zd = db; } else { o.el.classList.add('dim'); o.st = 'dim'; } });
      gNodes.forEach((g, n) => { const d = z.depth.get(n); if (d == null) g.classList.add('dim'); else if (d > 0) g.classList.add('z' + Math.min(3, d)); });
      fxS = { kind: 'zone', maxD };
    }
    gNodes.forEach((g, n) => { const l = labels.get(n), d = g.classList.contains('dim'); if (l) l.g.classList.toggle('dim', d); nodes.get(n).dim = d; });
    updateLabels(); fxTouch();
  }
  function refreshMarks() {
    gNodes.forEach((g, n) => g.classList.toggle('mark', draft.items.some(i => (i.k === 'block' ? i.name : blockOfPath(i.file)) === n)));
    if (filesOf) drawFiles(filesOf, true);
    applyFocus();
  }
  function nodeClick(name) {
    if (pathMode) {
      pathPick.push(name); if (pathPick.length > 2) pathPick = [name];
      pathRes = pathPick.length === 2 ? findPath(pathPick[0], pathPick[1]) : null; updPathBar(); applyFocus(); return;
    }
    if (zoneMode) toggleMark({ k: 'block', name });
    selectBlock(name);
  }
  function findPath(a, b) {
    const bfs = (s, t, dir) => {
      const prev = new Map([[s, null]]); let q = [s];
      while (q.length) { const nx = []; for (const x of q) { const es = dir === 'out' ? outE.get(x) : dir === 'in' ? inE.get(x) : [...outE.get(x), ...inE.get(x)]; for (const e of es) { const y = e.a === x ? e.b : e.a; if (!prev.has(y)) { prev.set(y, x); nx.push(y); } } } q = nx; }
      if (!prev.has(t)) return null;
      const path = []; for (let c = t; c != null; c = prev.get(c)) path.unshift(c); return path;
    };
    let p = bfs(a, b, 'out'), kind = 'первый импортирует второй';
    if (!p) { const q = bfs(b, a, 'out'); if (q) { p = q.slice().reverse(); kind = 'второй зависит от первого'; } }
    if (!p) { p = bfs(a, b, 'both'); kind = 'без учёта направления'; }
    if (!p) return { nodes: [], edges: new Set(), kind: 'нет пути', a, b };
    const edges = new Set();
    for (let i = 0; i + 1 < p.length; i++) { edges.add(p[i] + '>' + p[i + 1]); edges.add(p[i + 1] + '>' + p[i]); }
    return { nodes: p, edges, kind, a, b };
  }
  function updPathBar() {
    if (!hudPath) return;
    hudPath.hidden = !pathMode; hudPath.textContent = '';
    if (!pathMode) return;
    if (pathPick.length < 2) hudPath.append(pathPick.length ? `Начало: ${BL.get(pathPick[0]).title}. Выберите второй блок.` : 'Выберите первый блок.');
    else if (!pathRes.nodes.length) hudPath.append('Путь по импортам не найден.');
    else hudPath.append(h('b', {}, pathRes.nodes.map(n => BL.get(n).title).join(' → ')), h('span', { class: 'mut' }, ` (${pathRes.nodes.length - 1} шаг., ${pathRes.kind})`));
  }

  // ---------- дендриты: файлы блока ----------
  let gseq = 0;
  function drawFiles(name, quick) {
    gFiles.textContent = ''; filesOf = name; if (!name) return;
    const n = nodes.get(name), b = n.b, files = b.files.slice().sort((p, q) => (p.p < q.p ? -1 : 1));
    const out = Math.atan2(n.y, n.x), span = Math.PI * 1.35;
    const root = h('s:g', { transform: `translate(${n.x.toFixed(1)} ${n.y.toFixed(1)})` });
    gFiles.append(root);
    let idx = 0, ring = 0;
    const cols = LAYCOL[b.layer];
    const items = [], base = b.er + 30, defs = h('s:defs');
    root.append(defs);
    while (idx < files.length) {
      const r = base + ring * 20, cap = Math.max(3, Math.floor(span * r / 15));
      const cnt = Math.min(cap, files.length - idx);
      for (let i = 0; i < cnt; i++) {
        const a = out + (cnt === 1 ? 0 : (i / (cnt - 1) - 0.5) * span * Math.min(1, cnt / cap + 0.15));
        items.push({ f: files[idx + i], x: Math.cos(a) * r, y: Math.sin(a) * r, a });
      }
      idx += cnt; ring++;
    }
    for (let q = 0; q < ring; q++) root.append(h('s:circle', { class: 'orb', r: base + q * 20, stroke: cols }));   // орбиты спутников
    items.forEach(it => {
      const f = it.f, base = f.p.split('/').pop();
      const marked = draft.items.some(i => i.k === 'file' && i.file === f.p);
      const g = h('s:g', { 'data-f': f.p, class: 'fl fgrow' + (marked ? ' mark' : '') + (card && card.kind === 'file' && card.path === f.p ? ' sel' : '') });
      const rr = 3.2 + Math.min(6, Math.sqrt(f.loc) / 9);
      // спутник: подсвечен стороной к звезде (к центру графа)
      const gid = 'mg' + (gseq++), lxm = -(n.x + it.x), lym = -(n.y + it.y), ll = Math.hypot(lxm, lym) || 1;
      const grad = h('s:radialGradient', { id: gid, cx: 0.5, cy: 0.5, r: 0.62, fx: (0.5 + lxm / ll * 0.27).toFixed(2), fy: (0.5 + lym / ll * 0.27).toFixed(2) });
      [[0, `color-mix(in srgb,${cols} 40%,#fff)`], [0.55, cols], [1, `color-mix(in srgb,${cols} 38%,#000)`]].forEach(([o, c2]) => grad.append(h('s:stop', { offset: o, style: 'stop-color:' + c2 })));
      defs.append(grad);
      g.append(h('s:circle', { r: rr, fill: `url(#${gid})` }), h('s:title', { text: `${f.p}\n${f.loc} строк, ${f.fn.length} функций` }));
      const left = Math.cos(it.a) < 0;
      g.append(h('s:text', { x: left ? -rr - 4 : rr + 4, y: 4, 'text-anchor': left ? 'end' : 'start', text: base }));
      g.addEventListener('click', ev => { ev.stopPropagation(); if (dragMoved) return; selectFile(f.p); });
      root.append(g);
      if (quick) g.style.transform = `translate(${it.x.toFixed(1)}px,${it.y.toFixed(1)}px)`;
      else { g.style.transform = 'translate(0px,0px) scale(.1)'; g.style.opacity = 0; requestAnimationFrame(() => requestAnimationFrame(() => { g.style.transform = `translate(${it.x.toFixed(1)}px,${it.y.toFixed(1)}px)`; g.style.opacity = 1; })); }
    });
  }

  // ---------- выбор ----------
  function openPanel() { if (panelEl) panelEl.classList.add('open'); }
  function selectBlock(name, opts) {
    opts = opts || {};
    if (curTab !== 'brain') showTab('brain');
    sel = name; card = { kind: 'block', name };
    if (panelTab === 'draft' && !zoneMode) panelTab = 'card';
    gNodes.forEach((g, n) => g.classList.toggle('sel', n === name));
    drawFiles(name);
    applyFocus(); renderPanel(); openPanel();
    if (opts.focus) { focusOn(name, Math.max(view.k, 1.15)); pulse(name); } else if (stage && stage.clientWidth <= 500) focusOn(name, Math.max(view.k, 0.9));
  }
  function selectFile(path, fnName) {
    const b = blockOfPath(path);
    if (curTab !== 'brain') showTab('brain');
    if (b && BL.has(b) && sel !== b) { sel = b; gNodes.forEach((g, n) => g.classList.toggle('sel', n === b)); drawFiles(b); applyFocus(); }
    card = { kind: 'file', path, fn: fnName || null }; panelTab = 'card';
    gFiles.querySelectorAll('.fl').forEach(g => g.classList.remove('sel'));
    renderPanel(); openPanel(); refreshFileSel(path);
    if (b && BL.has(b) && fnName) { focusOn(b, Math.max(view.k, 1.2)); pulse(b); }
  }
  function refreshFileSel(path) { gFiles.querySelectorAll('.fl').forEach(g => { const t = g.querySelector('title'); g.classList.toggle('sel', !!t && t.textContent.split('\n')[0] === path); }); }
  function selectCore() { if (curTab !== 'brain') showTab('brain'); sel = null; card = { kind: 'core' }; drawFiles(null); gNodes.forEach(g => g.classList.remove('sel')); applyFocus(); panelTab = 'card'; renderPanel(); openPanel(); }
  function deselect() { sel = null; card = null; drawFiles(null); gNodes.forEach(g => g.classList.remove('sel')); pathRes = null; pathPick = []; applyFocus(); updPathBar(); if (panelEl) panelEl.classList.remove('open'); renderPanel(); }

  // ---------- панель ----------
  const secEl = (title, n, open, ...body) => h('details', open ? { open: true } : {}, h('summary', {}, title, n != null ? h('span', { class: 'n' }, n) : null), ...body);
  const chipBlock = (name, extra) => { const b = BL.get(name); return h('span', { class: 'chip b', title: b ? b.title : name, onclick: () => selectBlock(name, { focus: true }) }, h('span', { class: 'dot', style: `background:${b ? LAYCOL[b.layer] : 'var(--mut)'}` }), name, extra || ''); };
  function hookCard(x, opts) {
    opts = opts || {};
    const tg = x.target.kind === 'core' ? 'ядро' : x.target.kind === 'layer' ? 'слой ' + x.target.name : x.target.name;
    return h('div', { class: 'hk' },
      h('div', { class: 'ti' }, x.title, ' ', h('span', { class: 'chip' }, tg), x.nav ? h('span', { class: 'chip', title: 'Строка таблицы «Готовые ответы» в docs/NAVIGATION.md' }, 'готовый ответ') : null),
      h('dl', {},
        x.when && x.when !== x.title ? [h('dt', {}, 'Когда'), h('dd', {}, x.when)] : null,
        x.where ? [h('dt', {}, 'Где'), h('dd', {}, h('span', { class: 'mono' }, x.where))] : null,
        x.how ? [h('dt', {}, 'Как'), h('dd', {}, x.how)] : null,
        x.tests.length ? [h('dt', {}, 'Тесты'), h('dd', {}, x.tests.map(t => h('div', { class: 'mono' }, t)))] : null,
        x.rules.length ? [h('dt', {}, 'Нельзя'), h('dd', {}, x.rules.map(t => h('div', {}, '— ' + t)))] : null),
      opts.edit ? h('div', { class: 'acts' }, h('button', { text: 'Править', onclick: () => hookForm(x) }), h('button', { text: 'Удалить', onclick: () => { if (confirm('Удалить хук «' + x.title + '»?')) { hookEdits[x.id] = null; lsSet(HK_KEY, JSON.stringify(hookEdits)); rerenderHooks(); renderPanel(); } } })) : null);
  }
  const hooksSection = (list, title) => secEl(title || 'Хуки (как сюда входить)', list.length, list.length > 0 && list.length < 8, list.length ? list.slice(0, 40).map(x => hookCard(x)) : h('div', { class: 'empty' }, 'хуки не заданы'), list.length > 40 ? h('div', { class: 'mut' }, `… ещё ${list.length - 40}: вкладка «Хуки»`) : null);
  function renderPanel() {
    if (!panelEl) return;
    panelEl.textContent = '';
    const ph = h('div', { class: 'ph' },
      h('button', { class: panelTab === 'card' ? 'on' : '', text: 'Карточка', onclick: () => { panelTab = 'card'; renderPanel(); } }),
      h('button', { class: panelTab === 'draft' ? 'on' : '', text: 'Черновик' + (draft.items.length ? ` (${draft.items.length})` : ''), onclick: () => { panelTab = 'draft'; renderPanel(); } }),
      h('span', { style: 'flex:1' }),
      h('button', { class: 'close', text: 'Закрыть', onclick: () => panelEl.classList.remove('open') }));
    const pb = h('div', { class: 'pb' });
    panelEl.append(ph, pb);
    if (panelTab === 'draft') { pb.append(draftView()); return; }
    if (!card) { pb.append(h('h2', {}, 'Проект как мозг'), h('p', { class: 'mut' }, `Ядро CAD в центре; вокруг — ${D.blocks.length} блоков по слоям (ближе к ядру — ниже слой). Линии — импорты между блоками: толще — больше импортируемых имён; красный пунктир — нарушения границ.`), h('p', {}, 'Выберите блок щелчком или найдите функцию, команду, тип или файл в строке поиска. Хуки — вкладка «Хуки».'), h('div', { class: 'note' }, `Версия программы ${D.version}; данные собраны ${document.querySelector('meta[name=atlas-built]').content}.`), hooksSection(hooksOf('core', 'core'), 'Хуки ядра')); return; }
    if (card.kind === 'block') pb.append(blockCard(BL.get(card.name)));
    else if (card.kind === 'file') pb.append(fileView(card.path, card.fn));
    else if (card.kind === 'core') pb.append(coreCard());
  }
  function coreCard() {
    const nm = D.core.blocks;
    return h('div', {}, h('h2', {}, 'Ядро CAD'), h('div', { class: 'mut' }, `src/core — ${D.core.files} файлов`),
      h('p', {}, 'Ядро — нижние слои: шина событий и окружение (kernel), геометрия (geometry), документ, история и реестр типов (model). Всё остальное опирается на него.'),
      h('div', { class: 'row' }, nm.map(n => chipBlock(n))),
      hooksSection(hooksOf('core', 'core'), 'Хуки ядра'), hooksSection(hooksOf('layer', '0').concat(hooksOf('layer', '1')), 'Хуки слоёв 0 и 1'));
  }
  function depTable(list, dirOut) {
    if (!list.length) return h('div', { class: 'empty' }, 'нет');
    return h('table', { class: 't' }, h('thead', {}, h('tr', {}, h('th', {}, 'Блок'), h('th', {}, 'Слой'), h('th', {}, 'Имён'), h('th', {}, 'Состояние'))),
      h('tbody', {}, list.slice().sort((p, q) => q.n - p.n).map(e => { const o = dirOut ? e.b : e.a; const kinds = Object.keys(e.v); return h('tr', { class: 'cl', onclick: () => selectBlock(o, { focus: true }) }, h('td', {}, h('span', { class: 'dot', style: `background:${LAYCOL[layerOf(o)]}` }), o), h('td', {}, layerOf(o)), h('td', {}, e.n + ' / ' + e.m + ' мод.'), h('td', {}, kinds.length ? h('span', { class: 'chip bad' }, kinds.join(', ')) : 'ок')); })));
  }
  function blockCard(b) {
    const types = D.types.filter(t => t.block === b.name), cmds = D.commands.filter(c => c.block === b.name);
    const keys = D.dockeys.filter(k => k.owner === b.name);
    const viol = D.edges.filter(e => e.a === b.name && isBadEdge(e));
    const mk = isMarked({ k: 'block', name: b.name });
    const el = h('div', {});
    el.append(h('h2', {}, b.title), h('div', { class: 'row mut' }, h('span', { class: 'dot', style: `background:${LAYCOL[b.layer]}` }), `${b.name} · ${LAYNAME[b.layer]} · ${b.group}`),
      h('div', { class: 'row', style: 'margin:8px 0' }, h('span', { class: 'chip' }, b.files.length + ' файлов'), h('span', { class: 'chip' }, fmtN(b.loc) + ' строк'), h('span', { class: 'chip' }, fmtN(b.nfn) + ' функций'), h('span', { class: 'chip' }, b.tests.length + ' тестов'), b.nviol ? h('span', { class: 'chip bad' }, b.nviol + ' нарушений') : null),
      h('div', { class: 'row' }, h('button', { class: mk ? 'on' : '', text: mk ? 'Снять отметку' : 'Отметить для изменения', onclick: () => toggleMark({ k: 'block', name: b.name }) }), h('button', { text: 'Путь до другого блока', onclick: () => { pathMode = true; pathPick = [b.name]; pathRes = null; zoneMode = false; stage.sync(); applyFocus(); } })));
    el.append(secEl('Назначение', null, true, b.purpose ? b.purpose.split(/\n\s*\n/).map(p => h('p', {}, p)) : h('div', { class: 'empty' }, 'паспорт без описания')));
    el.append(hooksSection(hooksOf('block', b.name)));
    const lh = hooksOf('layer', b.layer); if (lh.length) el.append(hooksSection(lh, 'Хуки слоя ' + b.layer));
    el.append(secEl('Инварианты', b.invariants.length, false, b.invariants.length ? h('ul', {}, b.invariants.map(x => h('li', {}, x))) : h('div', { class: 'empty' }, 'нет')));
    el.append(secEl('Зависит от', outE.get(b.name).length, true, depTable(outE.get(b.name), true)));
    el.append(secEl('Кто зависит', inE.get(b.name).length, false, depTable(inE.get(b.name), false)));
    el.append(secEl('Публичный API', b.api.length, false, b.api.length ? h('table', { class: 't' }, h('tbody', {}, b.api.slice(0, 80).map(r => h('tr', { class: 'cl', onclick: () => { const fp = 'src/' + r[1]; if (fileObj[fp.replace(/^src\//, 'src/')]) selectFile(fp, r[0]); } }, h('td', { class: 'mono' }, r[0]), h('td', { class: 'mono' }, r[1].split('/').pop()), h('td', {}, r[2]))), b.api.length > 80 ? h('tr', {}, h('td', { colspan: 3 }, `… ещё ${b.api.length - 80}`)) : null)) : h('div', { class: 'empty' }, 'через index.js ничего не отдаётся')));
    el.append(secEl('Типы элементов', types.length, false, types.length ? types.map(t => h('div', { style: 'margin:4px 0' }, h('code', {}, t.t), t.name ? ' ' + t.name : '', h('div', { class: 'mut mono' }, t.xt), h('div', { class: 'mut', style: 'font-size:12px' }, t.hooks))) : h('div', { class: 'empty' }, 'блок не владеет типами')));
    el.append(secEl('Команды', cmds.length, false, cmds.length ? h('table', { class: 't' }, h('tbody', {}, cmds.slice(0, 60).map(c => h('tr', {}, h('td', {}, h('code', {}, c.c)), h('td', {}, clip(c.name, 90)), h('td', { class: 'mono' }, c.ctor))))) : h('div', { class: 'empty' }, 'нет')));
    el.append(secEl('Ключи документа', keys.length, false, keys.length ? keys.map(k => h('div', { style: 'margin:4px 0' }, h('code', {}, k.k), h('div', { class: 'mut', style: 'font-size:12px' }, 'запись: ' + (k.api || '—')))) : h('div', { class: 'empty' }, 'нет ключей')));
    el.append(secEl('Тесты', b.tests.length, false, h('div', { class: 'mut' }, `свои (первый блок в tests/blocks.json): ${b.testsOwn.length}; всего с участием блока: ${b.tests.length}. Запуск: node tools/test.js dist/app.js --block ${b.name}`), b.testsOwn.length ? h('div', { class: 'mono', style: 'columns:2;font-size:11px;margin-top:6px' }, b.testsOwn.slice(0, 120).map(t => h('div', {}, t))) : null));
    const md = b.models;
    el.append(secEl('Модели производителей', md ? Object.values(md).reduce((a, c) => a + c, 0) : 0, false, md ? h('div', {}, Object.entries(md).map(([t, n]) => h('span', { class: 'chip', style: 'margin:2px' }, `${t}: ${n}`))) : h('div', { class: 'empty' }, 'в базе моделей раздела с именем блока нет')));
    el.append(secEl('Последние версии', b.versions.length, false, b.versions.length ? h('div', { class: 'row' }, b.versions.map(v => { const x = D.roadmap.versions.find(y => y.v === v); return h('span', { class: 'chip', title: x ? x.title : '' }, 'v' + v); })) : h('div', { class: 'empty' }, 'в журнале версий файлы блока не упомянуты'), b.versions.length ? h('div', { class: 'mut', style: 'font-size:12px;margin-top:4px' }, 'по упоминанию файлов блока в ROADMAP.md и CHANGELOG.md') : null));
    el.append(secEl('Файлы', b.files.length, false, h('table', { class: 't' }, h('tbody', {}, b.files.map(f => h('tr', { class: 'cl', onclick: () => selectFile(f.p) }, h('td', { class: 'mono' }, f.p.split('/').slice(-1)[0]), h('td', {}, f.loc), h('td', { class: 'mut' }, clip(f.desc, 70))))))));
    if (b.indexMissing) el.append(h('div', { class: 'note' }, 'Указатель функций этого блока перекрыт файлом docs/index/' + b.name + '.md (там список команд): файлы показаны без функций.'));
    if (b.notes) el.append(secEl('Заметка манифеста', null, false, h('p', { class: 'mut' }, b.notes)));
    return el;
  }
  /** Сведения о файле: описание, функции со строкой и описанием, кто импортирует и что импортирует. Текст исходников не встраивается. */
  function fileView(path, focusFn) {
    const fo = fileObj[path], el = h('div', {});
    const bn = blockOfPath(path);
    el.append(h('h2', { class: 'mono', style: 'word-break:break-all;font-size:15px' }, path), h('div', { class: 'row mut' }, bn ? chipBlock(bn) : 'вне блоков', fo ? ` ${fo.f.loc} строк, ${fo.f.fn.length} функций` : ''));
    if (fo) {
      const mk = isMarked({ k: 'file', file: path });
      el.append(h('div', { class: 'row', style: 'margin:8px 0' }, h('button', { class: mk ? 'on' : '', text: mk ? 'Снять отметку с файла' : 'Отметить файл', onclick: () => toggleMark({ k: 'file', file: path, block: bn }) })));
      el.append(h('p', {}, fo.f.desc || h('span', { class: 'empty' }, 'без описания в шапке')));
      const q = h('input', { placeholder: 'фильтр функций', style: 'width:100%;margin:6px 0' });
      const body = h('tbody');
      const draw = () => {
        body.textContent = ''; const s = q.value.toLowerCase();
        fo.f.fn.filter(f => !s || (f[0] + ' ' + f[3]).toLowerCase().includes(s)).forEach(f => {
          const mk2 = isMarked({ k: 'fn', file: path, name: f[0], line: f[1] });
          const tr = h('tr', { class: 'cl' + (focusFn === f[0] ? ' sel' : ''), style: focusFn === f[0] ? 'background:color-mix(in srgb,var(--core) 22%,transparent)' : '' }, h('td', { class: 'mono' }, f[0], f[2] ? h('sup', { title: f[2] === 'э' ? 'экспорт через index.js' : 'экспорт внутри блока' }, f[2]) : ''), h('td', { class: 'mono' }, f[1]), h('td', { class: 'mut' }, clip(f[3], 110)), h('td', {}, h('span', { title: 'Отметить функцию для изменения', onclick: ev => { ev.stopPropagation(); toggleMark({ k: 'fn', file: path, name: f[0], line: f[1], block: bn }); draw(); }, style: 'cursor:pointer;color:' + (mk2 ? 'var(--core)' : 'var(--mut)') }, mk2 ? '●' : '○')));
          body.append(tr);
        });
        const hit = body.querySelector('.sel'); if (hit) setTimeout(() => hit.scrollIntoView({ block: 'center' }), 50);
      };
      q.addEventListener('input', draw); draw();
      el.append(q, h('table', { class: 't' }, h('thead', {}, h('tr', {}, h('th', {}, 'Функция'), h('th', {}, 'Стр.'), h('th', {}, 'Описание'), h('th', {}, ''))), body));
    } else el.append(h('p', { class: 'empty' }, 'Файл не описан в указателе (index.js блока или не исходник).'));
    const ix = fidx.get(path);
    if (ix != null) {
      const ims = imports[ix], ims2 = importers[ix];
      el.append(secEl('Импортирует', ims.length, false, ims.length ? ims.map(([b, n]) => h('div', { class: 'mono', style: 'margin:2px 0;cursor:pointer', onclick: () => selectFile(D.files[b]) }, D.files[b].replace('src/', ''), h('span', { class: 'mut' }, ' — ' + clip(n.join(', '), 80)))) : h('div', { class: 'empty' }, 'нет')));
      el.append(secEl('Кто импортирует', ims2.length, false, ims2.length ? ims2.slice(0, 80).map(([a, n]) => h('div', { class: 'mono', style: 'margin:2px 0;cursor:pointer', onclick: () => selectFile(D.files[a]) }, D.files[a].replace('src/', ''), h('span', { class: 'mut' }, ' — ' + clip(n.join(', '), 80)))) : h('div', { class: 'empty' }, 'нет')));
    }
    return el;
  }
  function draftView() {
    const el = h('div', {}), z = zone();
    el.append(h('h2', {}, 'Черновик изменения'), h('p', { class: 'mut' }, 'Отметьте блоки, файлы и функции (кнопка «Отметить» в карточке или щелчок по блоку в режиме «Черновик изменения»), опишите, что нужно изменить: ниже — зона влияния. Черновик хранится в этом браузере.'));
    const ti = h('input', { placeholder: 'Заголовок ТЗ', value: draft.title, style: 'width:100%;margin-bottom:6px', oninput: ev => { draft.title = ev.target.value; saveDraft(); } });
    const tx = h('textarea', { rows: 5, placeholder: 'Что хочу изменить (слова владельца)', oninput: ev => { draft.text = ev.target.value; saveDraft(); } }); tx.value = draft.text;
    el.append(ti, tx);
    el.append(h('div', { class: 'row', style: 'margin:8px 0' }, h('button', { class: 'pri', text: 'Выгрузить ТЗ (.md)', onclick: () => download('TZ-' + (draft.title || 'izmenenie').replace(/[^\wА-Яа-я-]+/g, '-').slice(0, 40) + '.md', draftMarkdown(), 'text/markdown;charset=utf-8') }), h('button', { text: 'Очистить', onclick: () => { if (confirm('Очистить черновик?')) { draft = { title: '', text: '', items: [] }; saveDraft(); refreshMarks(); renderPanel(); } } })));
    el.append(h('h3', {}, 'Отмечено'));
    if (!draft.items.length) el.append(h('div', { class: 'empty' }, 'ничего не отмечено'));
    draft.items.forEach(i => el.append(h('div', { class: 'draftitem' }, h('span', { class: 'chip' }, i.k === 'block' ? 'блок' : i.k === 'file' ? 'файл' : 'функция'), h('span', { class: 'mono', style: 'word-break:break-all' }, i.k === 'block' ? i.name : i.k === 'file' ? i.file : `${i.name}  ${i.file.split('/').pop()}:${i.line}`), h('span', { class: 'x', title: 'Снять отметку', onclick: () => toggleMark(i) }, '✕'))));
    el.append(h('h3', {}, 'Зона влияния'));
    if (!z.marked.size) el.append(h('div', { class: 'empty' }, 'Отметьте хотя бы один блок, файл или функцию.'));
    else {
      const ds = Object.keys(z.byDepth).map(Number).sort((a, b) => a - b);
      el.append(h('p', {}, `Отмечено блоков: ${z.marked.size}; зависят от них: ${[...z.depth.values()].filter(v => v > 0).length} (транзитивно).`));
      if (!ds.length) el.append(h('div', { class: 'empty' }, 'от отмеченного никто не зависит'));
      ds.forEach(k => el.append(h('div', { style: 'margin:4px 0' }, h('b', {}, 'Глубина ' + k + ': '), h('span', { class: 'row', style: 'display:inline-flex' }, z.byDepth[k].sort().map(b => chipBlock(b))))));
      if (z.fileHits.size) el.append(secEl('Файлы-импортёры отмеченного', z.fileHits.size, false, [...z.fileHits.entries()].sort().slice(0, 50).map(([p, ns]) => h('div', { class: 'mono', style: 'cursor:pointer;margin:2px 0', onclick: () => selectFile(p) }, p.replace('src/', ''), h('span', { class: 'mut' }, ns.size ? ' — ' + clip([...ns].join(', '), 70) : '')))));
      el.append(secEl('Затронутые тесты', z.own.length + z.part.length, true, h('div', {}, `Свои тесты отмеченных блоков: ${z.own.length}; с участием: ${z.part.length}.`), z.own.length ? h('div', { class: 'mono', style: 'columns:2;font-size:11px' }, z.own.slice(0, 60).map(t => h('div', {}, t))) : null, Object.keys(z.near).length ? h('div', { class: 'mut', style: 'margin-top:4px' }, 'Свои тесты зависимых блоков глубины 1: ' + Object.entries(z.near).map(([b, n]) => b + ' — ' + n).join(', ')) : null));
      el.append(hooksSection(z.hooks, 'Хуки отмеченных блоков'));
    }
    return el;
  }

  // ---------- поиск ----------
  let SIDX = null;
  function buildIndex() {
    SIDX = [];
    D.blocks.forEach(b => { SIDX.push({ k: 'блок', t: b.title, s: b.name, q: (b.title + ' ' + b.name).toLowerCase(), go: () => selectBlock(b.name, { focus: true }) });
      b.files.forEach(f => { SIDX.push({ k: 'файл', t: f.p.split('/').pop(), s: f.p.replace('src/', ''), q: f.p.toLowerCase(), go: () => { selectBlock(b.name, { focus: true }); selectFile(f.p); } });
        f.fn.forEach(x => SIDX.push({ k: 'функция', t: x[0], s: f.p.split('/').pop() + ':' + x[1], q: x[0].toLowerCase() + ' ' + (x[3] || '').toLowerCase().slice(0, 60), name: x[0], go: () => selectFile(f.p, x[0]) })); }); });
    D.commands.forEach(c => SIDX.push({ k: 'команда', t: c.c, s: c.block, q: (c.c + ' ' + c.al + ' ' + c.name).toLowerCase(), name: c.c, go: () => { const p = c.decl.replace(/:\d+$/, ''); if (fileObj[p]) selectFile(p, c.ctor.replace(/[()]/g, '')); else selectBlock(c.block, { focus: true }); } }));
    D.types.forEach(t => SIDX.push({ k: 'тип', t: t.t + (t.name ? ' ' + t.name : ''), s: t.block, q: (t.t + ' ' + t.name).toLowerCase(), name: t.t, go: () => { const p = t.xt.replace(/:\d+$/, ''); if (fileObj[p]) selectFile(p); else selectBlock(t.block, { focus: true }); } }));
    D.dockeys.forEach(k => SIDX.push({ k: 'ключ S', t: k.k, s: k.owner, q: k.k.toLowerCase(), go: () => { if (BL.has(k.owner)) selectBlock(k.owner, { focus: true }); } }));
    hooksNow().forEach(x => SIDX.push({ k: 'хук', t: x.title, s: x.target.name, q: (x.title + ' ' + x.when + ' ' + x.where).toLowerCase(), go: () => { if (x.target.kind === 'block') selectBlock(x.target.name, { focus: true }); else showTab('hooks'); } }));
  }
  const qEl = $('#q'), sres = $('#sres');
  let sItems = [], sCur = 0;
  function runSearch() {
    const s = qEl.value.trim().toLowerCase();
    sres.textContent = ''; sItems = [];
    if (s.length < 2) { sres.hidden = true; return; }
    if (!SIDX) buildIndex();
    const sc = it => (it.q.startsWith(s) ? 0 : it.t.toLowerCase().startsWith(s) ? 1 : 2) + (it.k === 'функция' ? 0.3 : 0);
    const kinds = ['блок', 'тип', 'команда', 'файл', 'функция', 'ключ S', 'хук'];
    const got = SIDX.filter(i => i.q.includes(s)).sort((a, b) => sc(a) - sc(b) || kinds.indexOf(a.k) - kinds.indexOf(b.k) || (a.t < b.t ? -1 : 1)).slice(0, 18);
    sItems = got; sCur = 0;
    got.forEach((it, i) => sres.append(h('div', { class: 'sr' + (i === 0 ? ' cur' : ''), onmousedown: ev => { ev.preventDefault(); pick(i); } }, h('span', { class: 'k' }, it.k), h('span', { class: 't' }, it.t), h('span', { class: 's' }, it.s))));
    if (!got.length) sres.append(h('div', { class: 'sr' }, h('span', { class: 't mut' }, 'ничего не найдено')));
    sres.hidden = false;
  }
  function pick(i) { const it = sItems[i]; if (!it) return; sres.hidden = true; if (curTab !== 'brain') showTab('brain'); it.go(); }
  qEl.addEventListener('input', runSearch);
  qEl.addEventListener('focus', runSearch);
  qEl.addEventListener('blur', () => setTimeout(() => { sres.hidden = true; }, 150));
  qEl.addEventListener('keydown', ev => {
    if (ev.key === 'Escape') { sres.hidden = true; qEl.blur(); }
    else if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); sCur = Math.max(0, Math.min(sItems.length - 1, sCur + (ev.key === 'ArrowDown' ? 1 : -1))); [...sres.children].forEach((c, i) => c.classList.toggle('cur', i === sCur)); }
    else if (ev.key === 'Enter') { pick(sCur); qEl.blur(); }
  });

  // ---------- хуки: вкладка ----------
  let hooksFilter = { kind: '', block: '', q: '' }, hooksListEl = null;
  function rerenderHooks() { if (hooksListEl) fillHooks(); }
  function fillHooks() {
    const list = hooksNow().filter(x => (!hooksFilter.kind || x.target.kind === hooksFilter.kind) && (!hooksFilter.block || x.target.name === hooksFilter.block) && (!hooksFilter.q || (x.title + ' ' + x.when + ' ' + x.where + ' ' + x.how).toLowerCase().includes(hooksFilter.q)));
    hooksListEl.textContent = '';
    hooksListEl.append(h('div', { class: 'mut', style: 'margin-bottom:6px' }, `Показано ${list.length} из ${hooksNow().length}`));
    const wrapEl = h('div', { class: 'cards' });
    list.slice(0, 150).forEach(x => wrapEl.append(hookCard(x, { edit: true })));
    hooksListEl.append(wrapEl);
    if (list.length > 150) hooksListEl.append(h('div', { class: 'mut' }, `… ещё ${list.length - 150}: уточните фильтр`));
    const without = D.blocks.filter(b => !hooksNow().some(x => x.target.kind === 'block' && x.target.name === b.name)).map(b => b.name);
    if (without.length) hooksListEl.append(h('div', { class: 'note' }, 'Хуки не заданы у блоков: ' + without.join(', ')));
  }
  BUILD.hooks = function (root) {
    const sc = h('div', { class: 'scroll' });
    const sk = h('select', { onchange: ev => { hooksFilter.kind = ev.target.value; fillHooks(); } }, h('option', { value: '' }, 'всё: ядро, слои, блоки'), h('option', { value: 'core' }, 'ядро'), h('option', { value: 'layer' }, 'слои'), h('option', { value: 'block' }, 'блоки'));
    const sb = h('select', { onchange: ev => { hooksFilter.block = ev.target.value; fillHooks(); } }, h('option', { value: '' }, 'любой блок / слой'), D.blocks.map(b => h('option', { value: b.name }, b.title + ' (' + b.name + ')')), D.layers.map(l => h('option', { value: l.id }, 'слой ' + l.id)));
    const sq = h('input', { placeholder: 'поиск по хукам', oninput: ev => { hooksFilter.q = ev.target.value.toLowerCase(); fillHooks(); } });
    sc.append(h('div', { class: 'h1' }, 'Хуки — как входить в ядро, слой, блок'),
      h('div', { class: 'note' }, 'Источник истины — файл docs/atlas-hooks.json. У страницы нет прямой записи на диск: правки хранятся в этом браузере, а кнопка «Сохранить файл» скачивает обновлённый atlas-hooks.json — положите его в docs/ и выполните node tools/atlas.js (таблица «Готовые ответы» в docs/NAVIGATION.md обновится из него).'),
      h('div', { class: 'bar' }, sk, sb, sq, h('button', { text: 'Добавить хук', onclick: () => hookForm(null) }),
        h('button', { class: 'pri', text: 'Сохранить файл', onclick: () => download('atlas-hooks.json', JSON.stringify({ version: D.hooksMeta.version, note: D.hooksMeta.note, hooks: hooksNow() }, null, 1) + '\n', 'application/json') }),
        h('button', { text: 'Сбросить мои правки', onclick: () => { if (confirm('Сбросить правки хуков в этом браузере?')) { hookEdits = {}; lsSet(HK_KEY, '{}'); SIDX = null; fillHooks(); } } })));
    hooksListEl = h('div'); sc.append(hooksListEl); root.append(sc); fillHooks();
  };
  function hookForm(x) {
    const isNew = !x; x = x || { id: 'u-' + Date.now().toString(36), target: { kind: 'block', name: D.blocks[0].name }, title: '', when: '', where: '', how: '', tests: [], rules: [], nav: false, from: 'атлас' };
    const f = {};
    const field = (k, label, tag) => { const el = h(tag || 'input', tag === 'textarea' ? { rows: 3 } : {}); el.value = k === 'tests' || k === 'rules' ? x[k].join('\n') : x[k]; f[k] = el; return [h('label', {}, label), el]; };
    const kind = h('select', {}, [['block', 'блок'], ['layer', 'слой'], ['core', 'ядро']].map(([v, t]) => h('option', { value: v }, t)));
    const nameSel = h('select');
    const fillNames = () => { nameSel.textContent = ''; const k = kind.value; const opts = k === 'block' ? D.blocks.map(b => [b.name, b.title + ' (' + b.name + ')']) : k === 'layer' ? D.layers.map(l => [l.id, 'слой ' + l.id]) : [['core', 'ядро CAD']]; opts.forEach(([v, t]) => nameSel.append(h('option', { value: v }, t))); };
    kind.value = x.target.kind; fillNames(); nameSel.value = x.target.name; kind.addEventListener('change', fillNames);
    const nav = h('input', { type: 'checkbox' }); nav.checked = !!x.nav;
    const modal = h('div', { class: 'modal' }, h('div', { class: 'm' }, h('h2', {}, isNew ? 'Новый хук' : 'Правка хука'),
      h('label', {}, 'К чему относится'), h('div', { class: 'row' }, kind, nameSel),
      field('title', 'Название'), field('when', 'Когда применять', 'textarea'), field('where', 'Где (файл:функция / хук / документ)'), field('how', 'Как (1–3 строки)', 'textarea'), field('tests', 'Тесты (по строке)', 'textarea'), field('rules', 'Чего нельзя (по строке)', 'textarea'),
      h('label', { style: 'display:flex;gap:6px;align-items:center' }, nav, 'Готовый ответ: строка таблицы в docs/NAVIGATION.md (Задача = название, Где и как = «Как»)'),
      h('div', { class: 'row', style: 'margin-top:12px' }, h('button', { class: 'pri', text: 'Сохранить', onclick: () => {
        if (!f.title.value.trim()) { f.title.focus(); return; }
        const lines = s => s.split('\n').map(t => t.trim()).filter(Boolean);
        hookEdits[x.id] = { id: x.id, target: { kind: kind.value, name: nameSel.value }, title: f.title.value.trim(), when: f.when.value.trim(), where: f.where.value.trim(), how: f.how.value.trim(), tests: lines(f.tests.value), rules: lines(f.rules.value), nav: nav.checked, from: x.from };
        lsSet(HK_KEY, JSON.stringify(hookEdits)); SIDX = null; modal.remove(); rerenderHooks(); renderPanel();
      } }), h('button', { text: 'Отмена', onclick: () => modal.remove() }))));
    document.body.append(modal);
  }

  // ---------- дорожная карта ----------
  BUILD.road = function (root) {
    const sc = h('div', { class: 'scroll' }), R = D.roadmap;
    let q = '', blk = '', shown = 80;
    const list = h('div', { class: 'tl' });
    const draw = () => {
      list.textContent = '';
      const f = R.versions.filter(v => (!blk || v.blocks.includes(blk)) && (!q || (v.v + ' ' + v.title + ' ' + v.sum).toLowerCase().includes(q)));
      list.append(h('div', { class: 'mut', style: 'margin-bottom:6px' }, `Версий: ${f.length} из ${R.versions.length}`));
      f.slice(0, shown).forEach(v => list.append(h('div', { class: 'ver' }, h('div', { class: 'v' }, 'v' + v.v), h('div', { class: 'd' }, v.date || ''), h('div', { class: 'bd' }, h('div', { class: 'bt' }, v.title || '—'), h('div', { class: 'sm' }, clip(v.sum, 240)), v.blocks.length ? h('div', { class: 'row', style: 'margin-top:4px' }, v.blocks.slice(0, 10).map(b => chipBlock(b))) : null))));
      if (f.length > shown) list.append(h('button', { text: `Показать ещё (${f.length - shown})`, onclick: () => { shown += 120; draw(); } }));
    };
    const sq = h('input', { placeholder: 'поиск по версиям', oninput: ev => { q = ev.target.value.toLowerCase(); shown = 80; draw(); } });
    const sb = h('select', { onchange: ev => { blk = ev.target.value; shown = 80; draw(); } }, h('option', { value: '' }, 'все блоки'), D.blocks.map(b => h('option', { value: b.name }, b.title)));
    sc.append(h('div', { class: 'h1' }, 'Дорожная карта'),
      h('div', { class: 'note' }, 'Версии — из docs/ROADMAP.md и CHANGELOG.md, новые сверху. Дата — по сообщению коммита версии, если оно есть. Блоки версии — по упоминанию их файлов в записи.'),
      h('div', { class: 'bar' }, sq, sb),
      secEl('План (раздел «Дальше»)', R.plan.length, true, R.plan.length ? h('ul', {}, R.plan.map(p => h('li', {}, p))) : h('div', { class: 'empty' }, 'нет')),
      secEl('Принятые решения', R.decisions.length, false, h('ul', {}, R.decisions.map(p => h('li', {}, p)))),
      list);
    root.append(sc); draw();
  };

  // ---------- исходники ----------
  BUILD.src = function (root) {
    const sc = h('div', { class: 'scroll' }), pane = h('aside', { class: 'pane' });
    const showFileInfo = (path, n) => {
      pane.textContent = ''; pane.classList.add('open');
      pane.append(h('button', { class: 'close', text: 'Закрыть', onclick: () => pane.classList.remove('open') }));
      if (fileObj[path]) { pane.append(fileView(path)); }
      else pane.append(h('h2', { class: 'mono', style: 'font-size:15px;word-break:break-all' }, path), h('div', { class: 'mut' }, `${fmtS(n.s || 0)}${n.l != null ? ', ' + fmtN(n.l) + ' строк' : ''}`), n.b ? h('div', {}, 'Блок-владелец: ', chipBlock(n.b)) : h('div', { class: 'mut' }, 'Вне блоков (в указателе не описан).'), h('div', { class: 'note' }, 'Текст исходников в атлас не встраивается: только путь, размер и сведения из указателя.'));
    };
    const rowFor = (n, path, depth) => {
      const wrap = h('div'), p = path ? path + '/' + n.n : n.n;
      if (n.t === 'f') { wrap.append(h('div', { class: 'tr' }, h('span', { class: 'nm fl2', title: p, onclick: () => showFileInfo(p, n) }, n.n), h('span', { class: 'c' }, fmtS(n.s || 0)), h('span', { class: 'c' }, n.l != null ? fmtN(n.l) : ''), n.b ? h('span', { class: 'bl' }, n.b) : h('span', { class: 'bl' }))); return wrap; }
      const kids = h('div', { class: 'kids' }); kids.hidden = true; let built = false;
      const collapsed = n.k != null && !(n.c && n.c.length);
      const label = h('span', { class: 'nm dir', onclick: () => { if (collapsed || n.mt) { return; } kids.hidden = !kids.hidden; if (!built) { built = true; (n.c || []).forEach(c => kids.append(rowFor(c, p, depth + 1))); } } }, (collapsed ? '▪ ' : '▸ ') + n.n + '/');
      const info = collapsed ? `${n.k} файлов${n.sample ? ' (напр. ' + n.sample.join(', ') + ')' : ''}` : '';
      wrap.append(h('div', { class: 'tr', title: info }, label, h('span', { class: 'c' }, (n.F != null ? n.F : n.k) + ' ф.'), h('span', { class: 'c' }, n.S != null ? fmtS(n.S) : ''), h('span', { class: 'c' }, n.L != null ? fmtN(n.L) : ''), h('span', { class: 'bl' }, '')));
      if (n.mt) { const m = h('div', { class: 'kids' }); n.mt.forEach(([t, c]) => m.append(h('div', { class: 'tr' }, h('span', { class: 'nm' }, t), h('span', { class: 'c' }, c + ' мод.'), h('span', { class: 'c' }), h('span', { class: 'c' }), h('span', { class: 'bl' }, '')))); kids.append(m); label.onclick = () => { kids.hidden = !kids.hidden; }; }
      wrap.append(kids);
      return wrap;
    };
    pane.append(h('div', { class: 'empty' }, 'Выберите файл в дереве: здесь появятся его функции со строкой и описанием, блок-владелец и связи импорта.'));
    const tr = h('div', { class: 'tree' });
    tr.append(h('div', { class: 'tr mut' }, h('span', { class: 'nm' }, 'Имя'), h('span', { class: 'c' }, 'размер'), h('span', { class: 'c' }, 'строк'), h('span', { class: 'bl' }, 'блок')));
    D.tree.c.forEach(c => tr.append(rowFor(c, '', 0)));
    sc.append(h('div', { class: 'h1' }, 'Исходники'), h('div', { class: 'note' }, 'Дерево src/, tools/, tests/, docs/ и models/src (для моделей — только разделы, типы и счётчики). Папки с большим числом файлов (например tests/regression) свёрнуты в счётчик. Щелчок по файлу — функции с описаниями из указателя.'), tr);
    root.append(h('div', { class: 'split' }, sc, pane));
  };

  // ---------- выгрузки ----------
  BUILD.deliv = function (root) {
    const sc = h('div', { class: 'scroll' });
    let kind = '';
    const body = h('div');
    const kinds = [...new Set(D.deliv.map(d => d.kind))];
    const draw = () => {
      body.textContent = '';
      const list = D.deliv.filter(d => !kind || d.kind === kind).sort((a, b) => (b.date || '') < (a.date || '') ? -1 : 1);
      body.append(h('div', { class: 'mut', style: 'margin-bottom:6px' }, `Выгрузок: ${list.length}`), h('table', { class: 't' }, h('thead', {}, h('tr', {}, ['Файл', 'Название', 'Вид', 'Версия', 'Дата', 'Размер', 'Заметка'].map(t => h('th', {}, t)))), h('tbody', {}, list.map(d => h('tr', {}, h('td', { class: 'mono' }, d.file), h('td', {}, d.title), h('td', {}, h('span', { class: 'chip' }, d.kind)), h('td', {}, d.version || '—'), h('td', {}, d.date || '—'), h('td', {}, d.size ? fmtS(d.size) : '—'), h('td', { class: 'mut' }, d.note))))));
    };
    sc.append(h('div', { class: 'h1' }, 'Выгрузки'), h('div', { class: 'note' }, 'Что отдаётся владельцу: архивы, собранные страницы, списки «чего не хватает», снимки. Источник — docs/atlas-deliverables.json; при выпуске новые выгрузки дописываются туда (.claude/skills/release/SKILL.md).'),
      h('div', { class: 'bar' }, h('select', { onchange: ev => { kind = ev.target.value; draw(); } }, h('option', { value: '' }, 'все виды'), kinds.map(k => h('option', { value: k }, k)))), body);
    root.append(sc); draw();
  };

  // ---------- база знаний ----------
  BUILD.kb = function (root) {
    const sc = h('div', { class: 'scroll' });
    const node = (n, open) => n.t === 'f' ? h('div', { class: 'tr', style: 'padding-left:6px' }, h('span', { class: 'nm' }, n.title), h('span', { class: 'c' }, n.upd || ''), h('span', { class: 'bl', title: n.n }, n.n)) : h('details', open ? { open: true } : {}, h('summary', {}, n.n, h('span', { class: 'n' }, countNotes(n) + ' заметок')), h('div', { class: 'kids tree', style: 'margin-left:14px' }, n.c.map(c => node(c, false))));
    const countNotes = n => n.t === 'f' ? 1 : n.c.reduce((a, c) => a + countNotes(c), 0);
    sc.append(h('div', { class: 'h1' }, 'База знаний Контур'), h('div', { class: 'note' }, 'Дерево папок и заголовки заметок; полный текст в атлас не встраивается (открывайте папку «База знаний Контур» в Obsidian).'));
    if (D.kb.tree) sc.append(h('div', { class: 'tree' }, D.kb.tree.c.map(c => node(c, c.t !== 'f' && /^(00|99)/.test(c.n)))));
    sc.append(h('h3', { class: 'mut' }, 'Журнал: последние записи'), h('table', { class: 't' }, h('thead', {}, h('tr', {}, ['№', 'Дата', 'Версия', 'Запись', 'Заметка'].map(t => h('th', {}, t)))), h('tbody', {}, D.kb.journal.map(j => h('tr', {}, h('td', {}, j.id), h('td', {}, j.date), h('td', {}, j.ver), h('td', {}, j.text), h('td', { class: 'mut' }, j.note))))));
    root.append(sc);
  };

  // ---------- правила ----------
  BUILD.rules = function (root) {
    const sc = h('div', { class: 'scroll' }), Rl = D.rules;
    let f = '';
    const body = h('div');
    const draw = () => { body.textContent = ''; body.append(h('table', { class: 't' }, h('thead', {}, h('tr', {}, h('th', {}, '№'), h('th', {}, 'Правило'), h('th', {}, 'Как проверяется / что обновить'))), h('tbody', {}, Rl.rules.filter(r => !f || r.id[0] === f).map(r => h('tr', {}, h('td', {}, h('b', {}, r.id)), h('td', {}, r.text), h('td', { class: 'mut' }, r.how)))))); };
    sc.append(h('div', { class: 'h1' }, 'Правила'),
      secEl('CLAUDE.md — оглавление', Rl.claude.length, true, Rl.claude.map(c => h('div', { style: 'margin:6px 0' }, h('b', {}, c.h), c.lines.map(l => h('div', { class: 'mut', style: 'font-size:13px' }, l))))),
      h('h3', { class: 'mut' }, 'docs/RULES.md'), h('div', { class: 'bar' }, h('select', { onchange: ev => { f = ev.target.value; draw(); } }, h('option', { value: '' }, 'все (R, C, D, T)'), ['R', 'C', 'D', 'T'].map(l => h('option', { value: l }, { R: 'R — архитектура', C: 'C — код', D: 'D — документация', T: 'T — тесты' }[l])))), body,
      h('h3', { class: 'mut' }, 'Навыки .claude/skills'), h('div', { class: 'cards' }, Rl.skills.map(s => h('div', { class: 'card' }, h('div', { class: 'ti' }, s.name), h('div', { class: 'mut', style: 'font-size:13px' }, s.desc), s.steps.length ? h('ol', {}, s.steps.map(t => h('li', {}, t))) : null))));
    root.append(sc); draw();
  };

  // ---------- тема и запуск ----------
  const themeBtn = $('#theme');
  const setTheme = t => { document.documentElement.setAttribute('data-theme', t); themeBtn.textContent = t === 'dark' ? '☀' : '☾'; lsSet('atlas.theme', t); fxTheme(); };
  themeBtn.addEventListener('click', () => setTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'));
  setTheme(lsGet('atlas.theme') === 'light' ? 'light' : 'dark');
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && curTab === 'brain' && !document.querySelector('.modal')) { pathMode = false; pathPick = []; pathRes = null; zoneMode = false; if (stage && stage.sync) stage.sync(); deselect(); } });
  window.__atlas = { nodes, RAD, labels, STAR_R, bodyInfo: () => (BD ? { ms: BD.ms, dpr: fxDpr, star: { x: view.x, y: view.y, r: STAR_R * view.k }, planets: BD.planets.map(p => ({ name: p.name, x: p.n.x * view.k + view.x, y: p.n.y * view.k + view.y, r: p.b.rad * view.k, lx: p.lx, ly: p.ly, ring: !!p.ring, spot: HASSPOT.has(p.name) })) } : null), look: (name, k) => { const r = stage.getBoundingClientRect(), n = name ? nodes.get(name) : { x: 0, y: 0 }; view.k = k; view.x = r.width / 2 - n.x * k; view.y = r.height / 2 - n.y * k; view.userMoved = true; setView(); placeLabels(); updateLabels(); }, fxInfo: () => ({ mode: fxMode, particles: fxCount, ms: fxMs, frames: fxFrames, running: !!fxRaf }), D, selectBlock, selectFile, zone, draftMarkdown, hooksNow, get draft() { return draft; }, showTab, toggleMark, fit };
  showTab('brain');
  refreshMarks();
})();
