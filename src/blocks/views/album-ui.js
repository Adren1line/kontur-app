/**
 * blocks/views/album-ui
 *
 * Windows of the album design: the editor «Оформление альбома…» (fields on the left, live preview of the title, the contents and a sheet on the right, pictures
 * by a button or by dragging, templates in the browser and in a .json file), the output of one album by blocks (title, contents, its sheets) and the specification
 * album (A4, portrait) with the preview of its pages; printing / PDF goes through the print of the browser as the sheet set does.
 */
import { S, uiHooks } from '../../core/document.js';
import { changed, pushUndo } from '../../core/history.js';
import { esc, escNum, log, openWindow, progressStart, progressYield, withProgress } from '../uikit/index.js';
import { dirty } from '../view2d/index.js';
import {
  ALB_FIT,
  ALB_FMT,
  ALB_FONT,
  ALB_LOGO_POS,
  albTplAll,
  albTplApply,
  albTplDel,
  albTplExport,
  albTplImport,
  albTplSave,
  album,
  albumAdd,
  albumData,
  albumNames,
  albumSet,
  albumSheets,
  albumSpecRows,
  albumSpecRowsThumbs,
  albumToc
} from './album-model.js';
import {
  ALB_CSS,
  albDocHTML,
  albPageHTML,
  albRaw,
  albSheetHTML,
  albSpecPages,
  albTitleHTML,
  albTocHTML
} from './album-render.js';
import { shSize } from './sheet-model.js';
import { albumPicWait } from './sheet-render.js';

/** The state of the editor that is not saved: the format and the orientation of the preview. */
const ALB_UI = { fmt: 'A4', orient: 'land' };
const PX = 96 / 25.4;

/**
 * Reads a picture file to a data URL no larger than max px on the long side: JPEG (PNG stays PNG when keepAlpha), and smaller until it fits in 3 MB.
 * Resolves with the data URL, rejects when the file is not a picture.
 */
function albumImgLoad(file, max = 2000, keepAlpha = false) {
  return new Promise((ok, no) => {
    if (!file || !/^image\/(png|jpeg|webp|gif|bmp)$/.test(file.type || '')) return no(new Error('Не картинка'));
    const fr = new FileReader();
    fr.onerror = () => no(new Error('Файл не читается'));
    fr.onload = () => {
      const im = new Image();
      im.onerror = () => no(new Error('Файл не читается как картинка'));
      im.onload = () => {
        let k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)),
          out = '';
        const png = keepAlpha && file.type === 'image/png';
        for (let t = 0; t < 6; t++) {
          const c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(im.naturalWidth * k));
          c.height = Math.max(1, Math.round(im.naturalHeight * k));
          const x = c.getContext('2d');
          if (!png) {
            x.fillStyle = '#fff';
            x.fillRect(0, 0, c.width, c.height);
          }
          x.drawImage(im, 0, 0, c.width, c.height);
          out = c.toDataURL(png ? 'image/png' : 'image/jpeg', 0.85);
          if (out.length < 3000000) break;
          k *= 0.7;
        }
        ok(out);
      };
      im.src = fr.result;
    };
    fr.readAsDataURL(file);
  });
}
/** Saves a blob as a file (a link with the download attribute). */
function albSave(name, blob) {
  const u = URL.createObjectURL(blob),
    a = document.createElement('a');
  a.href = u;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 2000);
}
/** Print of the markup through a hidden frame (the browser's own «save as PDF» is in its print window). */
function albumPrint(html) {
  let f = document.getElementById('albPrintFrame');
  if (f) f.remove();
  f = document.createElement('iframe');
  f.id = 'albPrintFrame';
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0';
  document.body.appendChild(f);
  f.contentDocument.open();
  f.contentDocument.write(html);
  f.contentDocument.close();
  setTimeout(() => {
    try {
      f.contentWindow.focus();
      f.contentWindow.print();
    } catch (e) {
      log('Печать недоступна в этом окне — сохраните HTML и распечатайте его в браузере', true);
    }
  }, 500);
}
/** The file name of an album output. */
const albFile = (n, ext) => `${(S.x.title || 'Проект').replace(/[\\/:*?"<>|]+/g, ' ')} — ${n}.${ext}`;
/** Pages scaled to a preview: markup of boxes of the width px (the page is scaled by CSS, the layout stays in mm). */
function albPrev(pages, W, H, px) {
  const s = px / (W * PX);
  return pages
    .map(
      h =>
        `<div class="albpv" style="width:${Math.round(W * PX * s)}px;height:${Math.round(H * PX * s)}px"><div style="transform:scale(${escNum(s)});transform-origin:0 0;width:${escNum(W)}mm;height:${escNum(H)}mm">${albRaw(h)}</div></div>`
    )
    .join('');
}
/** The options of a select from an object (value → name or [name, …]). */
const albOpts = (o, v) =>
  Object.entries(o)
    .map(
      ([k, n]) => `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(Array.isArray(n) ? n[0] : n)}</option>`
    )
    .join('');

/** The size of the preview page: [W, H] mm of the chosen format and orientation. */
function albPrevSize() {
  const [a, b] = ALB_FMT[ALB_UI.fmt];
  return ALB_UI.orient === 'port' ? [a, b] : [b, a];
}
/** The three preview pages of the design: title, contents, a drawing sheet. */
function albPrevPages() {
  const a = albumData(),
    [W, H] = albPrevSize();
  return [
    albPageHTML(a, W, H, albTitleHTML(a, W, H, { title: a.title || 'Название альбома' })),
    albPageHTML(
      a,
      W,
      H,
      albTocHTML(
        a,
        W,
        H,
        [1, 2, 3, 4].map(n => ({ no: n, name: ['Планы', 'Развёртки', 'Разрезы', '3D-виды'][n - 1], page: n })),
        { tot: 8 }
      )
    ),
    albPageHTML(a, W, H, albSheetHTML(a, W, H, { name: 'План этажа', no: 1, tot: 8 }))
  ];
}
/** Opens the editor of the design of the album (the fields of S.x.proj.album, the templates, the live preview of three sheets). */
export function openAlbumEditor() {
  const a = albumData();
  const tpls = Object.keys(albTplAll());
  const fld = (k, n, v, ph = '') =>
    `<label class="fl">${esc(n)}<input type="text" data-af="${esc(k)}" value="${esc(v)}" placeholder="${esc(ph)}"></label>`;
  const pic = (k, n, img) =>
    `<div class="fl">${esc(n)}<div class="albdrop" data-drop="${esc(k)}" tabindex="0">${img ? `<img alt="" src="${esc(img)}">` : '<span class="hint">Перетащите картинку сюда</span>'}</div><div class="btnrow"><button class="btn" data-up="${esc(k)}">Загрузить…</button><button class="btn" data-clr="${esc(k)}" ${img ? '' : 'disabled'}>Убрать</button><input type="file" accept="image/*" hidden data-file="${esc(k)}"></div></div>`;
  const left = `<div class="win-form">
  <div class="sech">Тексты</div>
  ${fld('studio', 'Студия', a.studio, 'OMNI DSG')}${fld('object', 'Объект', a.object, 'HOUSE/370')}
  ${fld('head1', 'Тип альбома (строка шапки)', a.head1)}${fld('title', 'Название альбома (титул)', a.title, 'по умолчанию — название блока')}
  ${fld('dev', 'Разработал', a.dev)}<label class="fl">Программы (через запятую или с новой строки)<textarea data-af="soft" rows="2">${esc(a.soft)}</textarea></label>
  ${fld('rev', 'Ревизия', a.rev)}
  <div class="shrow2"><label class="fl">Дата<select data-af="dateMode">${albOpts({ auto: 'сегодня', manual: 'вручную' }, a.dateMode)}</select></label>${fld('date', 'Дата вручную', a.date, '29/06/2026')}</div>
  <div class="sech">Цвета и шрифт</div>
  <div class="shrow2"><label class="fl">Цвет полос<input type="color" data-af="bandCol" value="${esc(a.bandCol)}"></label><label class="fl">Цвет текста на полосах<input type="color" data-af="textCol" value="${esc(a.textCol)}"></label></div>
  <label class="fl">Шрифт<select data-af="font">${albOpts(ALB_FONT, a.font)}</select></label>
  <div class="sech">Картинки</div>
  ${pic('logo', 'Логотип', a.logo.image)}<label class="fl">Место логотипа<select data-af="logoPos">${albOpts(ALB_LOGO_POS, a.logoPos)}</select></label>
  ${pic('bg', 'Фон титула', a.bg.image)}<label class="fl">Подгонка фона<select data-af="bgFit">${albOpts(ALB_FIT, a.bgFit)}</select></label>
  <div class="sech">Шаблоны оформления (общие для проектов)</div>
  <div class="shrow2"><select id="albTplSel" aria-label="Шаблон">${tpls.length ? tpls.map(n => `<option>${esc(n)}</option>`).join('') : '<option value="">— нет сохранённых —</option>'}</select><button class="btn" id="albTplApply" ${tpls.length ? '' : 'disabled'}>Применить</button></div>
  <div class="btnrow"><button class="btn" id="albTplSave">Сохранить как шаблон…</button><button class="btn" id="albTplDel" ${tpls.length ? '' : 'disabled'}>Удалить</button><button class="btn" id="albTplOut">Выгрузить .json</button><button class="btn" id="albTplIn">Загрузить .json…</button><input type="file" accept=".json,application/json" hidden id="albTplFile"></div>
  </div>`;
  const [pw, ph] = albPrevSize();
  const body = `<style>${albRaw(ALB_CSS)}.albpv{overflow:hidden;box-shadow:0 1px 6px rgba(0,0,0,.35);margin:0 auto 10px;background:#fff}.albdrop{border:1px dashed #888;min-height:56px;display:flex;align-items:center;justify-content:center;padding:4px;border-radius:6px}.albdrop.on{background:rgba(47,125,225,.15)}.albdrop img{max-width:100%;max-height:80px}</style>
  <div class="shrow2"><label class="fl">Формат<select id="albFmt">${albOpts({ A4: 'A4', A3: 'A3' }, ALB_UI.fmt)}</select></label><label class="fl">Ориентация<select id="albOr">${albOpts({ land: 'Альбомная', port: 'Книжная' }, ALB_UI.orient)}</select></label></div>
  <div id="albPrevBox">${albPrev(albPrevPages(), pw, ph, ph > pw ? 230 : 320)}</div>
  <p class="hint">Каркас (полосы, поля, штамп) стандартный: меняются тексты, цвета, шрифт и картинки. Применяется к листам с основной надписью «Альбом» и к титулу и содержанию альбома.</p>`;
  const win = openWindow({
    id: 'albEdDlg',
    title: 'Оформление альбома',
    sub: 'титул, полосы, штамп',
    size: 'xl',
    over: true,
    closeId: 'albEdX',
    left,
    body,
    footer: [{ n: 'Готово', id: 'albEdOk', pri: true, a: w => w.close() }]
  });
  const d = win.el;
  const refresh = () => {
    const [w, h] = albPrevSize();
    d.querySelector('#albPrevBox').innerHTML = albPrev(albPrevPages(), w, h, h > w ? 230 : 320);
    dirty();
  };
  let pushed = false;
  const edit = patch => {
    if (!pushed) {
      pushUndo();
      pushed = true;
    }
    album();
    albumSet(patch);
  };
  d.querySelectorAll('[data-af]').forEach(i => {
    i.oninput = () => {
      edit({ [i.dataset.af]: i.value });
      refresh();
    };
    i.onchange = () => {
      changed();
      pushed = false;
      dirty();
    };
  });
  d.querySelector('#albFmt').onchange = e => ((ALB_UI.fmt = e.target.value), refresh());
  d.querySelector('#albOr').onchange = e => ((ALB_UI.orient = e.target.value), refresh());
  const again = () => {
    changed();
    pushed = false;
    openAlbumEditor();
    dirty();
  };
  const take = async (k, f) => {
    try {
      const url = await albumImgLoad(f, k === 'logo' ? 800 : 2000, k === 'logo');
      edit({ [k]: { image: url } });
      again();
    } catch (err) {
      log(err.message, true);
    }
  };
  d.querySelectorAll('[data-up]').forEach(
    b => (b.onclick = () => d.querySelector('[data-file="' + b.dataset.up + '"]').click())
  );
  d.querySelectorAll('[data-file]').forEach(i => (i.onchange = () => i.files[0] && take(i.dataset.file, i.files[0])));
  d.querySelectorAll('[data-clr]').forEach(
    b =>
      (b.onclick = () => {
        edit({ [b.dataset.clr]: { image: '' } });
        again();
      })
  );
  d.querySelectorAll('[data-drop]').forEach(z => {
    z.ondragover = e => (e.preventDefault(), z.classList.add('on'));
    z.ondragleave = () => z.classList.remove('on');
    z.ondrop = e => {
      e.preventDefault();
      z.classList.remove('on');
      const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) take(z.dataset.drop, f);
    };
  });
  d.querySelector('#albTplSave').onclick = () => {
    const n = (window.prompt('Название шаблона оформления') || '').trim();
    if (!n) return;
    if (albTplSave(n)) log(`Шаблон «${n}» сохранён в браузере`);
    else log('Браузер не дал сохранить шаблон — выгрузите его файлом .json', true);
    openAlbumEditor();
  };
  d.querySelector('#albTplApply').onclick = () => {
    const n = d.querySelector('#albTplSel').value;
    if (!n) return;
    pushUndo();
    if (albTplApply(n)) again();
  };
  d.querySelector('#albTplDel').onclick = () => {
    const n = d.querySelector('#albTplSel').value;
    if (n && confirm(`Удалить шаблон «${n}»?`)) {
      albTplDel(n);
      openAlbumEditor();
    }
  };
  d.querySelector('#albTplOut').onclick = () =>
    albSave('Шаблоны оформления альбома.json', new Blob([albTplExport()], { type: 'application/json' }));
  d.querySelector('#albTplIn').onclick = () => d.querySelector('#albTplFile').click();
  d.querySelector('#albTplFile').onchange = e => {
    const f = e.target.files[0];
    if (!f) return;
    const fr = new FileReader();
    fr.onload = () => {
      const n = albTplImport(fr.result);
      log(n ? `Загружено шаблонов: ${n}` : 'В файле нет шаблонов оформления альбома', !n);
      openAlbumEditor();
    };
    fr.readAsText(f);
  };
}

/** The markup of the album of the sheets of one block: the title page, the contents, the sheets as pictures (getCanvas(sheet, px per mm) → canvas). */
export async function albumSheetsDoc(name, getCanvas, o = {}) {
  const a = albumData(),
    list = albumSheets(name);
  if (!list.length) return '';
  await albumPicWait();
  const [W, H] = shSize(list[0]);
  const pages = [];
  if (o.front !== false) {
    pages.push({ W, H, html: albPageHTML(a, W, H, albTitleHTML(a, W, H, { title: name || a.title })) });
    const toc = albumToc(name).map(t => ({ ...t, page: t.no }));
    pages.push({ W, H, html: albPageHTML(a, W, H, albTocHTML(a, W, H, toc, { tot: list.length })) });
  }
  for (let i = 0; i < list.length; i++) {
    const sh = list[i];
    // o.job — the indicator of heavy operations (uikit/progress.js): the share of the sheets drawn, a frame between the sheets
    if (o.job) {
      if (o.stop && o.stop()) return '';
      o.job.step(i / list.length, `Лист ${i + 1} из ${list.length}: ${sh.name || ''}`);
      await progressYield();
    }
    const [w, h] = shSize(sh);
    // drawing and encoding the PNG are two long pieces of work: under the indicator a frame between them
    const cv = getCanvas(sh, o.px || 6);
    if (o.job) await progressYield();
    pages.push({ W: w, H: h, img: cv.toDataURL('image/png'), alt: sh.name });
  }
  if (o.job) o.job.step(1, 'Собираю документ…');
  return albDocHTML(a, pages, `${S.x.title || 'Проект'} — ${name || 'листы'}`);
}
/** Opens the window of the output of one album by blocks: the choice of the album, printing / PDF and saving as HTML. */
export function openAlbumExport(getCanvas) {
  const names = albumNames();
  const cnt = n => albumSheets(n).length;
  const used = ['', ...names].filter(n => cnt(n));
  const cur = used.includes(ALB_UI.out) ? ALB_UI.out : used[0] || '';
  const win = openWindow({
    id: 'albOutDlg',
    title: 'Альбом (PDF)',
    sub: 'один альбом: титул, содержание, листы',
    size: 'm',
    over: true,
    closeId: 'albOutX',
    body: `<div class="win-form">
  <label class="fl">Альбом (блок)<select id="albOut">${used.length ? used.map(n => `<option value="${esc(n)}" ${n === cur ? 'selected' : ''}>${esc(n || 'Листы без альбома')} · листов: ${escNum(cnt(n))}</option>`).join('') : '<option value="">— нет листов —</option>'}</select></label>
  <label class="radio"><input type="checkbox" id="albFront" checked> Титул и содержание</label>
  <p class="hint">Нумерация «Лист / Листов» идёт внутри альбома. Листы попадают в альбом по полю «Альбом» в свойствах листа; основная надпись «Альбом» задаётся в шаблоне листов или у листа.</p>
  <div class="btnrow"><button class="btn pri" id="albPrint" ${used.length ? '' : 'disabled'}>Печать / PDF</button><button class="btn" id="albHtml" ${used.length ? '' : 'disabled'}>Скачать HTML</button><button class="btn" id="albEd">Оформление…</button></div></div>`,
    footer: [{ n: 'Закрыть', id: 'albOutOk', a: w => w.close() }]
  });
  const d = win.el;
  const build = async () => {
    ALB_UI.out = d.querySelector('#albOut').value;
    log('Готовлю альбом…');
    let stop = false;
    const front = d.querySelector('#albFront').checked;
    return withProgress(
      'Альбом: ' + (ALB_UI.out || 'листы'),
      job => albumSheetsDoc(ALB_UI.out, getCanvas, { front, job, stop: () => stop }),
      { cancel: () => (stop = true) }
    );
  };
  d.querySelector('#albPrint').onclick = async () => {
    const h = await build();
    if (h) albumPrint(h);
  };
  d.querySelector('#albHtml').onclick = async () => {
    const h = await build();
    if (h) albSave(albFile(ALB_UI.out || 'листы', 'html'), new Blob([h], { type: 'text/html' }));
  };
  d.querySelector('#albEd').onclick = () => openAlbumEditor();
}

/** The document of the specification album (A4 portrait) from the rows of the specification: { html, n (pages), pages (markup for the preview) }. */
export function specAlbumDoc(rows = albumSpecRows()) {
  const a = albumData();
  const r = albSpecPages(a, rows);
  const html = albDocHTML(
    a,
    r.pages.map(h => ({ W: r.W, H: r.H, html: h })),
    `${S.x.title || 'Проект'} — альбом спецификации`
  );
  return { html, n: r.pages.length, pages: r.pages, W: r.W, H: r.H, pag: r.pag };
}
/**
 * The rows of the album with the miniatures under the indicator of heavy operations (uikit/progress.js): «Снимаю картинки
 * с моделей: 12 из 118», the button «Без картинок» and a limit of time (`opt.ms`, 90 s); the album is made with what is drawn
 * by then. `opt.thumbs === false` — at once, no pictures.
 */
async function specAlbumRowsReady(opt) {
  if (opt.thumbs === false) return (await albumSpecRowsThumbs({ thumbs: false })).rows;
  let skip = false;
  const job = progressStart('Альбом спецификации', { cancel: () => (skip = true), cancelText: 'Без картинок' });
  const set = (d, t, ph) =>
    job.step(
      ph === 'load' || !t ? null : d / t,
      ph === 'load' ? 'Загружаю модели…' : `Снимаю картинки с моделей: ${d} из ${t}`
    );
  try {
    const r = await albumSpecRowsThumbs({ progress: set, stop: () => skip, ms: opt.ms });
    return r.rows;
  } finally {
    job.done();
  }
}
/** Opens the specification album: the preview of its pages, printing / PDF, saving as HTML, the design. */
export async function openSpecAlbum(opt = {}) {
  const rows = await specAlbumRowsReady(opt);
  const doc = specAlbumDoc(rows);
  const win = openWindow({
    id: 'albSpecDlg',
    title: 'Альбом спецификации',
    sub: `A4 вертикально · страниц: ${doc.n}`,
    size: 'xl',
    over: true,
    closeId: 'albSpecX',
    body: `<style>${albRaw(ALB_CSS)}.albpv{overflow:hidden;box-shadow:0 1px 6px rgba(0,0,0,.35);margin:0 8px 10px;background:#fff;display:inline-block}</style><div id="albSpecPrev" style="text-align:center">${albPrev(doc.pages, doc.W, doc.H, 340)}</div>`,
    footer: [
      { n: 'Печать / PDF', id: 'albSpecPrint', pri: true, a: () => albumPrint(doc.html) },
      {
        n: 'Скачать HTML',
        id: 'albSpecHtml',
        a: () => albSave(albFile('альбом спецификации', 'html'), new Blob([doc.html], { type: 'text/html' }))
      },
      { n: 'Оформление…', id: 'albSpecEd', a: () => openAlbumEditor() },
      { n: 'Закрыть', id: 'albSpecOk', a: w => w.close() }
    ]
  });
  return win;
}
uiHooks.specAlbum = openSpecAlbum;
/** Adds an own album (block) by a name asked from the user; returns the name or an empty string. */
export function albumAskNew() {
  const n = window.prompt('Название альбома (блока), например «Освещение»');
  return n ? albumAdd(n) : '';
}
