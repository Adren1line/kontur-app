/**
 * ui/help-ui.js
 *
 * The help of an element or a position (task 13): the section «Справка» in the properties of an element, the mark in a row of the specification, the viewer window
 * (links, pictures with zoom and drag, PDF in the viewer of the browser through a blob address, text), the form of adding (link / file / note, for «этот элемент»
 * or «все такие»), the QR code window (design, SVG / PNG, «на лист», stickers A4) and the page `#help=<token>` — the card of an element without the interface of
 * the program. The data and the rules are in blocks/views/help-store (S.x.help, the files in the stores of the project); the QR encoder is blocks/views/qr.
 */
import { byId } from '../blocks/building/index.js';
import { libModelFind, libModelInfo } from '../blocks/catalog/index.js';
import { specRowsPriced } from '../blocks/spec/index.js';
import { esc, escNum, log, openWindow } from '../blocks/uikit/index.js';
import {
  HELP_KINDS,
  QR_DESIGN,
  fileGet,
  helpAdd,
  helpDel,
  helpFor,
  helpItems,
  helpPosKey,
  helpQrToSheet,
  helpReadFile,
  helpUrlOk,
  helpVideo,
  picGet,
  qrDesignNorm,
  qrPicture,
  qrPngUrl,
  qrStickers
} from '../blocks/views/index.js';
import { documentState, uiHooks } from '../core/document.js';
import { changed, pushUndo } from '../core/history.js';
import { TN, XT } from '../core/xt.js';

/* ------------------------------------------------------------------ what a help belongs to */

/** The name of an element as the program shows it. */
function hlpName(e) {
  const X = XT[e.type];
  try {
    return (X && X.name ? X.name(e) : TN[e.type]) || e.type;
  } catch (_) {
    return TN[e.type] || e.type;
  }
}
/** The key of a row of the specification: the model of the library, the article or the name (helpPosKey). */
function hlpRowKey(row) {
  const m = row.lib ? { id: row.lib } : libModelFind(row);
  return helpPosKey({ lib: m && m.id, art: row.art, name: row.name });
}
/** The materials of the library record of a row (`meta.docs`) or []. */
function hlpDocsOf(row) {
  const m = row.lib ? { id: row.lib } : libModelFind(row);
  const info = m && libModelInfo(m.id);
  return info && info.meta && Array.isArray(info.meta.docs) ? info.meta.docs : [];
}
/**
 * What a help belongs to: { title, sub, ents (ids), ent (the one element or null), pos (key of the position or ''), docs (of the library) }.
 * `t` is { row } (a row of the specification) or { ent } (an element id; its position is found through the rows of the specification).
 */
function hlpTarget(t) {
  if (t.row) {
    const r = t.row,
      ids = (r.ids || []).filter(Number.isInteger);
    return {
      title: String(r.name || ''),
      sub: r.sec ? String(r.sec) : '',
      ents: ids,
      ent: ids.length === 1 ? ids[0] : null,
      pos: hlpRowKey(r),
      docs: hlpDocsOf(r)
    };
  }
  const id = +t.ent;
  const e = byId(id);
  let row = null;
  try {
    row = specRowsPriced({ thumbs: false }).find(r => (r.ids || []).includes(id)) || null;
  } catch (_) {
    row = null;
  }
  return {
    title: e ? hlpName(e) : row ? String(row.name || '') : 'Элемент ' + id,
    sub: row ? String(row.name || '') : '',
    ents: [id],
    ent: id,
    pos: row ? hlpRowKey(row) : '',
    docs: row ? hlpDocsOf(row) : []
  };
}
/** All the materials of a target: of its elements, of its position and of the library. */
function hlpAll(T) {
  const out = [],
    seen = new Set();
  for (const id of T.ents)
    for (const it of helpFor({ ent: id })) if (it.from === 'ent' && !seen.has(it.id)) (seen.add(it.id), out.push(it));
  for (const it of helpFor({ pos: T.pos, docs: T.docs })) if (it.from !== 'ent') out.push(it);
  return out;
}
/** The address of the help page of a target (mode «ссылка на справку в программе»): the program's address + `#help=<token>`. */
function hlpPageUrl(base, T, scope) {
  const token = scope === 'ent' && T.ent != null ? 'e:' + T.ent : T.pos || (T.ent != null ? 'e:' + T.ent : '');
  return String(base || '').split('#')[0] + '#help=' + encodeURIComponent(token);
}
/** The address of the program for the QR (the current page without the hash; a file opened from the disk has none that a phone could use). */
function hlpHere() {
  try {
    return location.protocol === 'file:' ? '' : location.href.split('#')[0];
  } catch (_) {
    return '';
  }
}

/* ------------------------------------------------------------------ the viewer */

/** Blob addresses of the open viewer (revoked when the window shows another material). */
let hlpBlobs = [];
/** Drops the blob addresses made for the viewer. */
function hlpFree() {
  for (const u of hlpBlobs) URL.revokeObjectURL(u);
  hlpBlobs = [];
}
/** A blob address of a PDF stored as a data URL. */
function hlpPdfUrl(pdf) {
  const b = atob(pdf.slice(pdf.indexOf(',') + 1));
  const a = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i);
  const u = URL.createObjectURL(new Blob([a], { type: 'application/pdf' }));
  hlpBlobs.push(u);
  return u;
}
/** Marks a string that is ready markup (the pictures of the QR code are built in blocks/views/qr from checked values): for the HTML lint. */
const hlpRaw = s => s;
/** The mark of the kind of an item (a letter in a square, no pictures). */
function hlpMark(it) {
  const v = it.url ? helpVideo(it.url) : '';
  if (v) return `<span class="hlp-mk vid" title="Видео: ${esc(v)}">▶</span>`;
  const c = { link: '↗', drawing: '▦', manual: '≡', note: '✎' }[it.kind] || '•';
  return `<span class="hlp-mk">${esc(c)}</span>`;
}
/** The HTML of the viewer of one item; the zoomable picture is wired by hlpWire. */
function hlpViewHtml(it) {
  let h = `<div class="hlp-vh"><b>${esc(it.title)}</b><span class="hint">${esc(HELP_KINDS[it.kind] || '')}${it.from === 'lib' ? ' · из библиотеки' : ''}</span></div>`;
  if (it.url) {
    const v = helpVideo(it.url);
    h += `<div class="hlp-link">${v ? `<div class="hlp-vid">▶ ${esc({ youtube: 'YouTube', vimeo: 'Vimeo', rutube: 'RuTube' }[v])}</div>` : ''}<div class="hlp-url">${esc(it.url)}</div><a class="btn pri" href="${esc(it.url)}" target="_blank" rel="noopener noreferrer">Открыть в новой вкладке</a></div>`;
  }
  if (it.libFile)
    h += `<div class="hlp-link"><div class="hlp-url">${esc(it.libFile)}</div><a class="btn pri" href="${esc(it.libFile)}" target="_blank" rel="noopener noreferrer">Открыть файл библиотеки</a></div>`;
  if (it.pic) {
    const p = picGet(it.pic);
    h += p
      ? `<div class="hlp-bar"><button class="btn" data-hz="in" aria-label="Увеличить">+</button><button class="btn" data-hz="out" aria-label="Уменьшить">−</button><button class="btn" data-hz="fit">Вписать</button><button class="btn" data-hz="one">1 : 1</button><span class="hint">колесо — масштаб, перетаскивание — сдвиг</span></div><div class="hlp-vw" data-w="${escNum(p.w)}" data-h="${escNum(p.h)}"><img alt="${esc(it.title)}" draggable="false" src="${esc(p.image)}"></div>`
      : '<p class="hint">Картинка не найдена в проекте</p>';
  }
  if (it.file) {
    const f = fileGet(it.file);
    if (f) {
      const u = hlpPdfUrl(f.pdf);
      h += `<div class="hlp-bar"><a class="btn" href="${esc(u)}" target="_blank" rel="noopener noreferrer">Открыть PDF в новой вкладке</a><a class="btn" href="${esc(u)}" download="${esc(f.n || 'document.pdf')}">Скачать</a><span class="hint">${esc(f.n || '')}${f.size ? ' · ' + Math.max(1, Math.round(f.size / 1024)) + ' КБ' : ''}</span></div><iframe class="hlp-pdf" title="${esc(it.title)}" src="${esc(u)}"></iframe><p class="hint">Если окно просмотра пустое (браузер не показывает PDF внутри страницы) — откройте файл в новой вкладке или скачайте.</p>`;
    } else h += '<p class="hint">PDF не найден в проекте</p>';
  }
  if (it.text) h += `<div class="hlp-text">${esc(it.text)}</div>`;
  return h;
}
/** Wires the picture viewer of a container: wheel zoom about the cursor, drag, the buttons + − Вписать 1 : 1. */
function hlpWire(root) {
  const vw = root.querySelector('.hlp-vw');
  if (!vw) return;
  const im = vw.querySelector('img');
  const iw = +vw.dataset.w || 1,
    ih = +vw.dataset.h || 1;
  const st = { k: 1, x: 0, y: 0 };
  const put = () => {
    im.style.transform = `translate(${st.x}px,${st.y}px) scale(${st.k})`;
  };
  const fit = () => {
    const r = vw.getBoundingClientRect();
    st.k = Math.min((r.width || 600) / iw, (r.height || 400) / ih);
    st.x = ((r.width || 600) - iw * st.k) / 2;
    st.y = ((r.height || 400) - ih * st.k) / 2;
    put();
  };
  im.style.width = iw + 'px';
  im.style.height = ih + 'px';
  fit();
  vw._hz = st;
  const zoom = (f, cx, cy) => {
    const k = Math.min(32, Math.max(0.05, st.k * f));
    st.x = cx - ((cx - st.x) * k) / st.k;
    st.y = cy - ((cy - st.y) * k) / st.k;
    st.k = k;
    put();
  };
  vw.addEventListener(
    'wheel',
    e => {
      e.preventDefault();
      const r = vw.getBoundingClientRect();
      zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.clientX - r.left, e.clientY - r.top);
    },
    { passive: false }
  );
  let drag = null;
  vw.addEventListener('pointerdown', e => {
    drag = { x: e.clientX - st.x, y: e.clientY - st.y };
    try {
      vw.setPointerCapture(e.pointerId);
    } catch (_) {}
  });
  vw.addEventListener('pointermove', e => {
    if (!drag) return;
    st.x = e.clientX - drag.x;
    st.y = e.clientY - drag.y;
    put();
  });
  const up = () => (drag = null);
  vw.addEventListener('pointerup', up);
  vw.addEventListener('pointercancel', up);
  root.querySelectorAll('[data-hz]').forEach(b =>
    b.addEventListener('click', () => {
      const r = vw.getBoundingClientRect(),
        a = b.dataset.hz;
      if (a === 'in') zoom(1.25, r.width / 2, r.height / 2);
      else if (a === 'out') zoom(1 / 1.25, r.width / 2, r.height / 2);
      else if (a === 'fit') fit();
      else {
        st.k = 1;
        st.x = (r.width - iw) / 2;
        st.y = (r.height - ih) / 2;
        put();
      }
    })
  );
}

/* ------------------------------------------------------------------ the window of the help */

/** State of the open help window: the target and the shown item. */
const HLP = { T: null, sel: null, mode: 'view', w: null };
/** The scope label of an item. */
const hlpFrom = it =>
  it.from === 'lib'
    ? 'из библиотеки'
    : it.ent != null
      ? it.from === 'ent'
        ? 'к этому элементу'
        : 'к элементу'
      : 'ко всем таким';
/** Draws the list and the viewer (or the form) of the open help window. */
function hlpRender() {
  const w = HLP.w;
  if (!w) return;
  hlpFree();
  const T = HLP.T,
    all = hlpAll(T);
  if (HLP.sel && !all.some(i => i.id === HLP.sel)) HLP.sel = null;
  if (!HLP.sel && all.length && HLP.mode === 'view') HLP.sel = all[0].id;
  w.setTitle('Справка · ' + T.title, T.sub);
  w.left.innerHTML =
    `<div class="hlp-list">` +
    (all.length
      ? all
          .map(
            it =>
              `<div class="hlp-it${it.id === HLP.sel && HLP.mode === 'view' ? ' on' : ''}" data-hid="${esc(it.id)}" role="button" tabindex="0">${hlpMark(it)}<span class="hlp-tt"><b>${esc(it.title)}</b><i>${esc(HELP_KINDS[it.kind] || '')} · ${esc(hlpFrom(it))}</i></span>${it.from === 'lib' ? '' : `<button class="hlp-x" data-hdel="${esc(it.id)}" aria-label="Удалить материал" title="Удалить">×</button>`}</div>`
          )
          .join('')
      : '<p class="hint">Материалов пока нет. «Добавить» — ссылка (YouTube, сайт производителя), чертёж, инструкция PDF или заметка.</p>') +
    `</div>`;
  const body = w.body;
  if (HLP.mode === 'add') body.innerHTML = hlpFormHtml(T);
  else {
    const it = all.find(i => i.id === HLP.sel);
    body.innerHTML = it ? hlpViewHtml(it) : '<p class="hint">Выберите материал слева или добавьте свой.</p>';
    hlpWire(body);
  }
  if (HLP.mode === 'add') hlpFormWire(body, T);
  w.left.querySelectorAll('[data-hid]').forEach(el => {
    const go = () => {
      HLP.sel = el.dataset.hid;
      HLP.mode = 'view';
      hlpRender();
    };
    el.addEventListener('click', ev => {
      if (ev.target.closest('[data-hdel]')) return;
      go();
    });
    el.addEventListener('keydown', ev => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        go();
      }
    });
  });
  w.left.querySelectorAll('[data-hdel]').forEach(b =>
    b.addEventListener('click', ev => {
      ev.stopPropagation();
      pushUndo();
      helpDel(b.dataset.hdel);
      changed();
      hlpRender();
      log('Материал справки удалён');
    })
  );
}
/** The form of adding a material. */
function hlpFormHtml(T) {
  const scopes = [];
  if (T.ent != null) scopes.push(['ent', 'К этому элементу']);
  if (T.pos) scopes.push(['pos', 'Ко всем таким (позиция спецификации)']);
  return `<div class="hlp-form"><h4>Добавить материал</h4>
<label>Вид<select id="hfKind">${Object.entries(HELP_KINDS)
    .map(([k, n]) => `<option value="${esc(k)}">${esc(n)}</option>`)
    .join('')}</select></label>
<label>Название<input type="text" id="hfTitle" maxlength="200" placeholder="Например: монтаж смесителя"></label>
<div class="hlp-src" role="tablist"><button class="chipb on" data-hsrc="url">Ссылка</button><button class="chipb" data-hsrc="file">Файл</button><button class="chipb" data-hsrc="text">Текст</button></div>
<label data-hrow="url">Адрес<input type="url" id="hfUrl" maxlength="2000" placeholder="https://www.youtube.com/watch?v=…"></label>
<label data-hrow="file" hidden>Файл<input type="file" id="hfFile" accept="application/pdf,.pdf,image/png,image/jpeg,image/webp,image/svg+xml,.svg"></label>
<label data-hrow="text" hidden>Текст<textarea id="hfText" rows="6" maxlength="8000" placeholder="Особенности изделия, порядок монтажа, что важно на объекте…"></textarea></label>
<label>Относится<select id="hfScope">${scopes.map(([k, n]) => `<option value="${esc(k)}">${esc(n)}</option>`).join('')}</select></label>
<p class="hint" id="hfMsg">Файлы до 8 МБ (PDF, PNG, JPEG, WebP, SVG); ссылки — только http и https. Файл хранится в проекте один раз, сколько бы материалов на него ни ссылалось.</p>
<div class="btnrow"><button class="btn pri" id="hfSave">Сохранить</button><button class="btn" id="hfCancel">Отмена</button></div></div>`;
}
/** Wires the form of adding. */
function hlpFormWire(body, T) {
  const q = s => body.querySelector(s);
  let src = 'url';
  const kind = q('#hfKind');
  const setSrc = s => {
    src = s;
    body.querySelectorAll('[data-hsrc]').forEach(b => b.classList.toggle('on', b.dataset.hsrc === s));
    body.querySelectorAll('[data-hrow]').forEach(r => (r.hidden = r.dataset.hrow !== s));
  };
  body.querySelectorAll('[data-hsrc]').forEach(b => b.addEventListener('click', () => setSrc(b.dataset.hsrc)));
  kind.addEventListener('change', () =>
    setSrc({ link: 'url', note: 'text', drawing: 'file', manual: 'file' }[kind.value])
  );
  q('#hfCancel').onclick = () => {
    HLP.mode = 'view';
    hlpRender();
  };
  q('#hfSave').onclick = async () => {
    const msg = q('#hfMsg');
    const bad = t => {
      msg.textContent = t;
      msg.classList.add('bad');
    };
    const o = { kind: kind.value, title: q('#hfTitle').value };
    const sc = q('#hfScope').value;
    if (sc === 'ent') o.ent = T.ent;
    else o.pos = T.pos;
    if (src === 'url') {
      if (!helpUrlOk(q('#hfUrl').value)) return bad('Адрес должен начинаться с http:// или https://');
      o.url = q('#hfUrl').value;
    } else if (src === 'text') o.text = q('#hfText').value;
    else {
      const f = q('#hfFile').files[0];
      if (!f) return bad('Выберите файл');
      msg.textContent = 'Читаю файл…';
      const r = await helpReadFile(f);
      if (!r.ok) return bad(r.msg);
      if (r.kind === 'file') o.file = r.ref;
      else o.pic = r.ref;
      o.name = r.name;
      if (r.msg) log(r.msg);
    }
    pushUndo();
    const r = helpAdd(o);
    if (!r.ok) {
      documentState.undoS.pop();
      return bad(r.msg);
    }
    changed();
    HLP.sel = r.item.id;
    HLP.mode = 'view';
    hlpRender();
    log('Материал добавлен в справку');
  };
}
/**
 * Opens the window of the help of a target: `{ row }` (a row of the specification) or `{ ent }` (an element id); `{ add: true }` opens the form at once.
 * @returns the handle of the window
 */
function hlpOpen(t) {
  HLP.T = hlpTarget(t);
  HLP.sel = null;
  HLP.mode = t.add ? 'add' : 'view';
  HLP.w = openWindow({
    id: 'helpWin',
    over: true,
    title: 'Справка',
    size: 'xl',
    left: '<div></div>',
    body: '<div></div>',
    footer: [
      {
        n: 'Добавить',
        pri: true,
        id: 'hlpAdd',
        a: () => {
          HLP.mode = 'add';
          hlpRender();
        }
      },
      { n: 'QR-код…', id: 'hlpQr', a: () => hlpOpenQr({ T: HLP.T, item: HLP.sel }) },
      { n: 'Закрыть', a: w => w.close() }
    ],
    onClose: () => hlpFree()
  });
  hlpRender();
  return HLP.w;
}
/** Re-draws the open window of the help after the data changed (undo, an edit elsewhere). */
function hlpRefresh() {
  if (HLP.w && HLP.w.el && !HLP.w.el.hidden) hlpRender();
}

/* ------------------------------------------------------------------ QR */

/** The memory of the design between the windows (the logo is not kept: it is big). */
function hlpQrDesignLoad() {
  try {
    const o = JSON.parse(localStorage.getItem('kontur-qr') || '{}');
    return qrDesignNorm({ ...QR_DESIGN, ...o, logo: '' });
  } catch (_) {
    return qrDesignNorm({});
  }
}
/** Saves the design (without the logo) for the next time. */
function hlpQrDesignSave(d) {
  try {
    localStorage.setItem('kontur-qr', JSON.stringify({ ...d, logo: '' }));
  } catch (_) {}
}
/** Hands a text or a data URL to the browser as a file. */
function hlpDownload(name, href) {
  let tmp = '';
  if (/^data:/.test(href)) {
    // a data address is handed over as a blob, so that the browser keeps the file name
    const b = atob(href.slice(href.indexOf(',') + 1));
    const a = new Uint8Array(b.length);
    for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i);
    tmp = URL.createObjectURL(new Blob([a], { type: href.slice(5, href.indexOf(';')) }));
    href = tmp;
  }
  const a = document.createElement('a');
  a.href = href;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  if (tmp) setTimeout(() => URL.revokeObjectURL(tmp), 3000);
}
/** Russian letters for a file name (some browsers drop a name with them: the file would be called «download»). */
const HLP_TR = Object.fromEntries(
  'а:a б:b в:v г:g д:d е:e ё:e ж:zh з:z и:i й:y к:k л:l м:m н:n о:o п:p р:r с:s т:t у:u ф:f х:h ц:c ч:ch ш:sh щ:sch ъ: ы:y ь: э:e ю:yu я:ya'
    .split(' ')
    .map(x => x.split(':'))
);
/** A file name from a title: Latin letters, digits, «_» and «-». */
const hlpFile = s =>
  String(s || '')
    .toLowerCase()
    .replace(/[а-яё]/g, c => HLP_TR[c] || '')
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 50) || 'help';
/**
 * Opens the QR window: the mode («ссылка на справку в программе» with the address of the program, or «прямая ссылка» to an external material), the design,
 * the preview and the buttons «Скачать», «На лист», «Наклейки A4…». `o`: { T (target of hlpTarget), item (id of the shown material or null) }.
 */
function hlpOpenQr(o) {
  const T = o.T;
  const links = hlpAll(T).filter(i => i.url);
  const d0 = hlpQrDesignLoad();
  const st = {
    mode: 'app',
    base: hlpHere(),
    scope: T.ent != null ? 'ent' : 'pos',
    link: (links.find(i => i.id === o.item) || links[0] || {}).id || '',
    d: d0
  };
  const hlpSel = (id, opts, cur) =>
    `<select id="${esc(id)}">${opts.map(([v, n]) => `<option value="${esc(v)}"${String(v) === String(cur) ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
  const left = `<div class="hlp-qs">
<label>Что кодируется<select id="qMode"><option value="app">Ссылка на справку в программе</option><option value="direct"${links.length ? '' : ' disabled'}>Прямая ссылка на материал (YouTube, сайт)</option></select></label>
<label data-qm="app">Адрес программы<input type="url" id="qBase" value="${esc(st.base)}" placeholder="https://… адрес, где открывается проект"></label>
<label data-qm="app">Чья справка${hlpSel('qScope', [...(T.ent != null ? [['ent', 'Этого элемента']] : []), ...(T.pos ? [['pos', 'Всех таких (позиции)']] : [])], st.scope)}</label>
<label data-qm="direct" hidden>Материал${hlpSel(
    'qLink',
    links.map(i => [i.id, i.title]),
    st.link
  )}</label>
<p class="hint" data-qm="app">Без сервера справка откроется только там, где доступен проект (в этом браузере). Для любого телефона нужен общий сервер или режим «Прямая ссылка».</p>
<hr>
<label>Размер, px<input type="number" id="qPx" min="128" max="4096" step="32" value="${escNum(d0.px)}"></label>
<label>Модули<input type="color" id="qFg" value="${esc(d0.fg)}"></label>
<label>Фон<input type="color" id="qBg" value="${esc(d0.bg)}"></label>
<label>Скругление модулей<input type="range" id="qRound" min="0" max="0.5" step="0.05" value="${escNum(d0.round)}"></label>
<label>Тихая зона, модулей<input type="number" id="qQuiet" min="0" max="10" value="${escNum(d0.quiet)}"></label>
<label>Уровень коррекции${hlpSel(
    'qEc',
    [
      ['L', 'L · 7 %'],
      ['M', 'M · 15 %'],
      ['Q', 'Q · 25 %'],
      ['H', 'H · 30 %']
    ],
    d0.ec
  )}</label>
<label class="chk"><input type="checkbox" id="qFrame"${d0.frame ? ' checked' : ''}> Рамка</label>
<label>Цвет рамки<input type="color" id="qFrameCol" value="${esc(d0.frameCol)}"></label>
<label>Подпись${hlpSel(
    'qLabel',
    [
      ['none', 'нет'],
      ['name', 'название изделия'],
      ['custom', 'свой текст']
    ],
    d0.label
  )}</label>
<label>Свой текст подписи<input type="text" id="qText" maxlength="120" value="${esc(d0.text)}"></label>
<label>Логотип в центре<input type="file" id="qLogo" accept="image/png,image/jpeg,image/webp"></label>
<label>Размер логотипа<input type="range" id="qLogoSize" min="0.08" max="0.3" step="0.01" value="${escNum(d0.logoSize)}"></label>
<label>Формат${hlpSel(
    'qFmt',
    [
      ['svg', 'SVG'],
      ['png', 'PNG']
    ],
    d0.fmt
  )}</label></div>`;
  const body = `<div class="hlp-qp"><div id="qPrev" class="hlp-qprev"></div><div id="qWarn" class="hlp-qwarn"></div><div id="qInfo" class="hint"></div></div>`;
  const w = openWindow({
    id: 'qrWin',
    title: 'QR-код справки · ' + T.title,
    size: 'xl',
    over: true,
    left,
    body,
    footer: [
      { n: 'Скачать', pri: true, id: 'qDown', a: () => qDown() },
      { n: 'На лист', id: 'qSheet', a: () => qSheet() },
      { n: 'Наклейки A4…', id: 'qStick', a: () => hlpOpenStickers() },
      { n: 'Закрыть', a: x => x.close() }
    ]
  });
  const q = id => w.el.querySelector('#' + id);
  let cur = null;
  /** What the code holds under the chosen mode. */
  const text = () => {
    if (st.mode === 'direct') {
      const it = links.find(i => i.id === q('qLink').value);
      return it ? it.url : '';
    }
    return hlpPageUrl(q('qBase').value, T, q('qScope').value);
  };
  const read = () => {
    const d = qrDesignNorm({
      px: q('qPx').value,
      fg: q('qFg').value,
      bg: q('qBg').value,
      round: q('qRound').value,
      quiet: q('qQuiet').value,
      ec: q('qEc').value,
      frame: q('qFrame').checked,
      frameCol: q('qFrameCol').value,
      label: q('qLabel').value,
      text: q('qText').value,
      logo: st.d.logo,
      logoSize: q('qLogoSize').value,
      fmt: q('qFmt').value
    });
    st.d = d;
    return d;
  };
  const draw = () => {
    const d = read();
    hlpQrDesignSave(d);
    st.mode = q('qMode').value;
    w.el.querySelectorAll('[data-qm]').forEach(e => (e.hidden = e.dataset.qm !== st.mode));
    const txt = text();
    const prev = q('qPrev'),
      warn = q('qWarn'),
      info = q('qInfo');
    if (!txt || (st.mode === 'app' && !/^https?:\/\//i.test(q('qBase').value))) {
      cur = null;
      prev.innerHTML = '';
      warn.innerHTML =
        '<div class="bad">Укажите адрес программы (http:// или https://) — без него QR не знает, куда вести. Откройте программу по её адресу или введите его вручную.</div>';
      info.textContent = '';
      return;
    }
    const r = qrPicture(txt, d, { caption: T.title });
    if (!r.ok) {
      cur = null;
      prev.innerHTML = '';
      warn.innerHTML = `<div class="bad">${esc(r.msg)}</div>`;
      return;
    }
    cur = { r, txt };
    prev.innerHTML = r.svg;
    warn.innerHTML = r.warnings.map(x => `<div class="warn">⚠ ${esc(x)}</div>`).join('');
    info.textContent = `Версия ${r.version}, коррекция ${r.ec}${r.ec !== d.ec ? ' (повышена из-за логотипа)' : ''} · ${txt.length > 70 ? txt.slice(0, 70) + '…' : txt}`;
  };
  w.el.addEventListener('input', draw);
  w.el.addEventListener('change', draw);
  q('qLogo').addEventListener('change', async () => {
    const f = q('qLogo').files[0];
    if (!f) {
      st.d.logo = '';
      return draw();
    }
    const r = await helpReadFile(f);
    if (!r.ok || r.kind !== 'pic') {
      log(r.ok ? 'Логотип — картинка PNG, JPEG или WebP' : r.msg, true);
      return;
    }
    st.d.logo = picGet(r.ref).image;
    draw();
  });
  const qDown = async () => {
    if (!cur) return log('Нечего скачивать: проверьте адрес', true);
    const name = hlpFile(T.title) + '-qr';
    if (st.d.fmt === 'svg') {
      const u = URL.createObjectURL(new Blob([cur.r.svg], { type: 'image/svg+xml' }));
      hlpDownload(name + '.svg', u);
      setTimeout(() => URL.revokeObjectURL(u), 3000);
    } else {
      const png = await qrPngUrl(cur.r.svg, cur.r.w, cur.r.h);
      if (!png) return log('Браузер не смог нарисовать PNG — скачайте SVG', true);
      hlpDownload(name + '.png', png);
    }
    log('QR-код сохранён');
  };
  const qSheet = async () => {
    if (!cur) return log('Нечего вставлять: проверьте адрес', true);
    const png = await qrPngUrl(cur.r.svg, cur.r.w, cur.r.h);
    if (!png) return log('Браузер не смог нарисовать картинку для листа', true);
    pushUndo();
    const it = helpQrToSheet(png, { w: cur.r.w, h: cur.r.h, title: T.title, name: 'QR ' + T.title });
    if (!it) return log('Картинка не принята', true);
    changed();
    log('QR-код вставлен на лист как изображение');
  };
  draw();
  w.draw = draw;
  return w;
}

/* ------------------------------------------------------------------ stickers */

/** The rows of the specification that can carry a sticker: { row, T }. */
function hlpPositions() {
  let rows = [];
  try {
    rows = specRowsPriced({ thumbs: false });
  } catch (_) {
    rows = [];
  }
  const seen = new Set(),
    out = [];
  for (const r of rows) {
    const T = hlpTarget({ row: r });
    if (!T.pos || seen.has(T.pos)) continue;
    seen.add(T.pos);
    out.push({ row: r, T, n: hlpAll(T).length });
  }
  return out;
}
/** The window of the stickers: a list of positions with a tick, the size of a sticker, print and file. */
function hlpOpenStickers() {
  const base = hlpHere();
  const ps = hlpPositions().slice(0, 400);
  const d = hlpQrDesignLoad();
  const w = openWindow({
    id: 'qrStick',
    title: 'Наклейки QR · лист A4',
    size: 'l',
    over: true,
    body: `<div class="hlp-qs"><label>Адрес программы<input type="url" id="sAddr" value="${esc(base)}" placeholder="https://… адрес программы"></label><label>Сторона наклейки, мм<input type="number" id="sCell" min="20" max="100" value="40"></label>
<div class="btnrow"><button class="btn" id="sAll">Все с материалами</button><button class="btn" id="sNone">Снять отметки</button></div>
<div class="hlp-slist">${ps.map((p, i) => `<label class="chk"><input type="checkbox" data-sp="${escNum(i)}"${p.n ? ' checked' : ''}> ${esc(p.row.name)} <span class="hint">· материалов: ${escNum(p.n)}</span></label>`).join('') || '<p class="hint">В спецификации нет позиций.</p>'}</div></div><div id="sPrev" class="hlp-sprev"></div>`,
    footer: [
      { n: 'Печать', pri: true, a: () => go('print') },
      { n: 'Скачать SVG', a: () => go('svg') },
      { n: 'Закрыть', a: x => x.close() }
    ]
  });
  const q = id => w.el.querySelector('#' + id);
  const build = () => {
    const addr = q('sAddr').value;
    if (!/^https?:\/\//i.test(addr)) return { ok: false, msg: 'Укажите адрес программы (http:// или https://)' };
    const items = [...w.el.querySelectorAll('[data-sp]')]
      .filter(c => c.checked)
      .map(c => ps[+c.dataset.sp])
      .map(p => ({ text: hlpPageUrl(addr, p.T, 'pos'), caption: p.row.name }));
    if (!items.length) return { ok: false, msg: 'Отметьте позиции' };
    return qrStickers(items, d, { cell: +q('sCell').value || 40 });
  };
  const show = () => {
    const r = build();
    q('sPrev').innerHTML = r.ok
      ? `<div class="hint">Листов: ${r.pages.length}, на листе до ${escNum(r.per)} (${escNum(r.cols)}×${escNum(r.rows)})</div>${hlpRaw(r.pages[0])}`
      : `<div class="warn">${esc(r.msg)}</div>`;
    return r;
  };
  w.el.addEventListener('input', show);
  w.el.addEventListener('change', show);
  q('sAll').onclick = () => {
    w.el.querySelectorAll('[data-sp]').forEach((c, i) => (c.checked = ps[i].n > 0));
    show();
  };
  q('sNone').onclick = () => {
    w.el.querySelectorAll('[data-sp]').forEach(c => (c.checked = false));
    show();
  };
  const go = how => {
    const r = build();
    if (!r.ok) return log(r.msg, true);
    if (how === 'svg') {
      r.pages.forEach((p, i) => {
        const u = URL.createObjectURL(new Blob([p], { type: 'image/svg+xml' }));
        hlpDownload(`qr-nakleiki-${i + 1}.svg`, u);
        setTimeout(() => URL.revokeObjectURL(u), 3000);
      });
      return;
    }
    let f = document.getElementById('qrPrintFrame');
    if (f) f.remove();
    f = document.createElement('iframe');
    f.id = 'qrPrintFrame';
    f.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0';
    document.body.appendChild(f);
    f.contentDocument.open();
    f.contentDocument.write(
      `<!doctype html><html><head><meta charset="utf-8"><style>@page{size:A4;margin:0}body{margin:0}svg{display:block;page-break-after:always;width:210mm;height:297mm}</style></head><body>${hlpRaw(r.pages.join(''))}</body></html>`
    );
    f.contentDocument.close();
    setTimeout(() => {
      try {
        f.contentWindow.focus();
        f.contentWindow.print();
      } catch (_) {
        log('Печать недоступна в этом окне — скачайте SVG', true);
      }
    }, 400);
  };
  show();
  return w;
}

/* ------------------------------------------------------------------ marks: properties, specification */

/** The section «Справка» of the properties of one element (the list of its own materials, the buttons). */
uiHooks.helpProps = e => {
  if (!e || typeof e.id !== 'number') return '';
  const own = helpFor({ ent: e.id }).filter(i => i.from === 'ent');
  return `<div class="pgrp hlp-pg"><div class="sech">Справка<span class="cnt" id="hlpCnt">${escNum(own.length)}</span></div>${own
    .map(
      i =>
        `<div class="hlp-pi" data-hopen="${esc(i.id)}" role="button" tabindex="0">${hlpMark(i)}<span>${esc(i.title)}</span></div>`
    )
    .join(
      ''
    )}<div class="btnrow"><button class="btn" data-help="open">Справка…</button><button class="btn" data-help="add">Добавить…</button><button class="btn" data-help="qr">QR-код…</button></div></div>`;
};
/** Wires the section «Справка» of the properties. */
uiHooks.helpBind = (el, es) => {
  if (es.length !== 1) return;
  const id = es[0].id;
  const open = (o = {}) => {
    const w = hlpOpen({ ent: id, ...o });
    return w;
  };
  el.querySelectorAll('[data-help]').forEach(b =>
    b.addEventListener('click', () => {
      const a = b.dataset.help;
      if (a === 'qr') hlpOpenQr({ T: hlpTarget({ ent: id }), item: null });
      else open({ add: a === 'add' });
    })
  );
  el.querySelectorAll('[data-hopen]').forEach(b => {
    const go = () => {
      open();
      HLP.sel = b.dataset.hopen;
      hlpRender();
    };
    b.addEventListener('click', go);
    b.addEventListener('keydown', ev => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        go();
      }
    });
  });
};
/** The mark of a row of the specification: a small button with the number of the materials of the position (the library ones included). */
uiHooks.helpBadge = (row, i) => {
  const pos = hlpRowKey(row);
  const ids = new Set((row.ids || []).filter(Number.isInteger));
  let n = 0;
  for (const it of helpItems()) if ((pos && it.pos === pos) || (it.ent != null && ids.has(it.ent))) n++;
  n += helpFor({ docs: hlpDocsOf(row) }).length;
  // the number is drawn by the style (`data-n`), not written as the text of the cell: the cell of the name stays the name for the search, the files and the reference tables
  return `<button type="button" class="hlp-sp${n ? ' has' : ''}" data-n="${esc(n ? String(n) : '?')}" data-sphelp="${escNum(i)}" title="${esc(n ? 'Справка: материалов ' + n : 'Справка: добавить материалы к позиции')}" aria-label="Справка по позиции"></button>`;
};
/** The card of an element in AR («Справка») opens the same window of the help. */
uiHooks.helpOpenEnt = id => hlpOpen({ ent: id });
/** A click on the mark of a row opens the help of the position. */
uiHooks.helpOpenRow = row => hlpOpen({ row });

/* ------------------------------------------------------------------ the page #help=<token> */

/** Finds what the token of the page names: { T, items } or null. */
function hlpResolve(token) {
  if (!token) return null;
  if (/^e:\d+$/.test(token)) return hlpTarget({ ent: +token.slice(2) });
  let rows = [];
  try {
    rows = specRowsPriced({ thumbs: false });
  } catch (_) {
    rows = [];
  }
  const row = rows.find(r => hlpRowKey(r) === token);
  if (row) return hlpTarget({ row });
  return { title: token.replace(/^[a-z]:/, ''), sub: '', ents: [], ent: null, pos: token, docs: [] };
}
/** Shows the card of the help named by `#help=<token>` instead of the interface (no tools, no panels): the title, the position, the materials. Returns true when shown. */
function helpPage(token) {
  const T = hlpResolve(token);
  const old = document.getElementById('helpPage');
  if (old) old.remove();
  hlpFree();
  if (!T) {
    document.body.classList.remove('help-only');
    return false;
  }
  const all = hlpAll(T);
  const el = document.createElement('div');
  el.id = 'helpPage';
  el.className = 'hlp-page';
  el.innerHTML = `<div class="hlp-card"><h1>${esc(T.title)}</h1>${T.sub ? `<div class="hint">${esc(T.sub)}</div>` : ''}<div class="hlp-sections">${
    all.length
      ? all
          .map((it, i) => `<section class="hlp-sec" data-i="${escNum(i)}">${hlpRaw(hlpViewHtml(it))}</section>`)
          .join('')
      : '<p class="hint">Для этой позиции в проекте пока нет материалов справки.</p>'
  }</div></div>`;
  document.body.appendChild(el);
  document.body.classList.add('help-only');
  el.querySelectorAll('.hlp-sec').forEach(s => hlpWire(s));
  return true;
}
/** A text of an address without the percent codes (UTF-8): what `encodeURIComponent` wrote. */
function hlpUnescape(t) {
  const out = [];
  for (let i = 0; i < t.length; i++) {
    if (t[i] === '%' && /^[0-9a-fA-F]{2}$/.test(t.slice(i + 1, i + 3))) {
      out.push(parseInt(t.slice(i + 1, i + 3), 16));
      i += 2;
    } else for (const b of new TextEncoder().encode(t[i])) out.push(b);
  }
  return new TextDecoder().decode(new Uint8Array(out));
}
/** Reads the address of the page: `#help=<token>` shows the card; returns true when it did. */
export function helpBoot() {
  let h = '';
  try {
    h = location.hash || '';
  } catch (_) {}
  const m = /^#help=(.+)$/.exec(h);
  if (!m) return false;
  return helpPage(hlpUnescape(m[1]));
}
/** Redraws the open help window when the document changes. */
uiHooks.helpAfter = hlpRefresh;
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function')
  window.addEventListener('hashchange', () => {
    if (/^#help=/.test(location.hash)) helpBoot();
    else {
      const p = document.getElementById('helpPage');
      if (p) p.remove();
      document.body.classList.remove('help-only');
    }
  });
