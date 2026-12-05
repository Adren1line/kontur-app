/**
 * blocks/views/album-render
 *
 * Markup of the album pages (HTML, millimetres): the title page (background picture between two bands, three centred lines, programs and revision / date in
 * the bands), the contents, a drawing sheet for the preview, the tables of the specification album, and the whole document for printing / PDF. The frame is
 * the same everywhere (albumGeo of album-model): the user changes the content and the colours, not the geometry. Every text goes through esc().
 */
import { safeCol } from '../../core/doc-sanitize.js';
import { fontFaceCss } from '../../core/fonts.js';
import { esc, escNum } from '../uikit/index.js';
import { ALB_FONT, albDate, albMix, albMoney, albPad, albQty, albumGeo, albumPaginate } from './album-model.js';

/** CSS of the album pages (once per document or preview). */
export const ALB_CSS =
  '.alb-page{position:relative;overflow:hidden;background:#fff;color:#1d1d1d;box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact;text-align:left}' +
  '.alb-page *{box-sizing:border-box}.alb-a{position:absolute;white-space:nowrap}.alb-page img{display:block}' +
  '.alb-page table{border-collapse:collapse;table-layout:fixed;width:100%}.alb-page td,.alb-page th{overflow:hidden;text-overflow:ellipsis;padding:0 1mm}';
/** Marks a string that is ready, escaped markup (for the template lint). */
export const albRaw = h => h;
/** A length in millimetres as a CSS value. */
const albMm = v => `${Math.round(v * 100) / 100}mm`;
/** A style attribute value from an object of properties. */
const albSty = o =>
  Object.entries(o)
    .map(([k, v]) => `${k}:${v}`)
    .join(';');
/** Lines of a text split by line breaks, commas and semicolons, without empty ones. */
const albLines = s =>
  String(s || '')
    .split(/[\n,;]+/)
    .map(x => x.trim())
    .filter(Boolean);
/** The unit of the type size of a page of the width W×H (A4 = 1). */
const albUnit = (W, H) => Math.min(W, H) / 210;
/** The style of a page box: size and the font of the design. */
const albCss = (a, W, H, extra = '') =>
  `width:${albMm(W)};height:${albMm(H)};font-family:${ALB_FONT[a.font][1]};${extra}`;
/** A text box at (x, y) mm: font size fs mm, options col, w, ls, up, al, mw, lh, shadow. */
const albTx = (a, x, y, text, fs, o = {}) =>
  `<div class="alb-a" style="${albSty({ left: albMm(x), top: albMm(y), 'font-size': albMm(fs), color: o.col || '#1d1d1d', 'font-weight': o.w || 400, 'letter-spacing': o.ls ? albMm(o.ls) : 'normal', 'text-transform': o.up ? 'uppercase' : 'none', 'text-align': o.al || 'left', transform: o.al === 'center' ? 'translateX(-50%)' : o.al === 'right' ? 'translateX(-100%)' : 'none', 'line-height': o.lh || 1.2, 'max-width': o.mw ? albMm(o.mw) : 'none', overflow: 'hidden', 'text-overflow': 'ellipsis', 'text-shadow': o.shadow || 'none' })}">${albRaw(text)}</div>`;
/** A picture in a box [x, y, w, h] mm with the fit (cover / contain), or an empty string without a picture. */
const albImgTag = (src, box, fit) =>
  src
    ? `<img alt="" src="${esc(src)}" style="${albSty({ position: 'absolute', left: albMm(box[0]), top: albMm(box[1]), width: albMm(box[2]), height: albMm(box[3]), 'object-fit': fit })}">`
    : '';

/**
 * The bands of a page: the top band (type of the album and object on the left, studio in the middle or the logo, the logo on the left) and the bottom band with
 * the row of the stamp labels above it. s = { dev, name, no, tot } (strings), the numbers are printed as «07».
 */
function albBands(a, W, H, s = {}) {
  const g = albumGeo(W, H),
    u = albUnit(W, H),
    c = a.textCol;
  const soft = c => albMix(a.bandCol, c, 0.65);
  let h = `<div class="alb-a" style="left:0;top:0;width:${albMm(W)};height:${albMm(g.top)};background:${safeCol(a.bandCol)}"></div>`;
  h += `<div class="alb-a" style="left:0;top:${albMm(H - g.bot)};width:${albMm(W)};height:${albMm(g.bot)};background:${safeCol(a.bandCol)}"></div>`;
  const lh = g.top * 0.55,
    logo = a.logo.image;
  let x0 = g.m;
  if (logo && a.logoPos === 'head') {
    h += albImgTag(logo, [g.m, (g.top - lh) / 2, lh * 2.2, lh], 'contain');
    x0 = g.m + lh * 2.2 + 3 * u;
  }
  h += albTx(a, x0, g.top / 2 - 3.4 * u, esc(a.head1), 2.6 * u, { col: c, ls: 0.45 * u, up: true });
  h += albTx(a, x0, g.top / 2 + 0.4 * u, esc(a.object), 2.6 * u, { col: c, ls: 0.45 * u, up: true });
  if (logo && a.logoPos === 'center') h += albImgTag(logo, [W / 2 - lh * 1.5, (g.top - lh) / 2, lh * 3, lh], 'contain');
  else
    h += albTx(a, W / 2, g.top / 2 - 1.7 * u, esc(a.studio), 2.8 * u, { col: c, ls: 0.5 * u, up: true, al: 'center' });
  const ry = H - g.bot - g.row;
  const nx = W * (W > H ? 0.3 : 0.34);
  h += albTx(a, g.m, ry + g.row * 0.18, 'Разработал:', 3.4 * u, { mw: nx - g.m - 2 });
  h += albTx(a, nx, ry + g.row * 0.18, 'Наименование:', 3.4 * u);
  h += albTx(a, W - g.m - 14 * u, ry + g.row * 0.18, 'Лист:', 3.4 * u, { al: 'right' });
  h += albTx(a, W - g.m, ry + g.row * 0.18, esc(s.no == null ? '' : albPad(s.no)), 3.4 * u, { al: 'right' });
  const vy = H - g.bot / 2 - 2.2 * u;
  h += albTx(a, g.m + 2 * u, vy, esc(s.dev == null ? a.dev : s.dev), 4.4 * u, { col: c, mw: nx - g.m - 6 });
  h += albTx(a, nx, vy, esc(s.name || ''), 4.4 * u, { col: c, mw: W - nx - 50 * u });
  h += albTx(a, W - g.m - 14 * u, vy, 'Листов:', 3.4 * u, { col: soft('#ffffff'), al: 'right' });
  h += albTx(a, W - g.m, vy, esc(s.tot == null ? '' : albPad(s.tot)), 3.4 * u, { col: c, al: 'right' });
  return h;
}

/** The title page: s = { title (the name of the album) }. */
export function albTitleHTML(a, W, H, s = {}) {
  const g = albumGeo(W, H),
    u = albUnit(W, H),
    c = a.textCol;
  const fh = H - g.top - g.bot;
  const bgc = albMix(a.bandCol, '#000000', 0.35);
  let h = `<div class="alb-a" style="left:0;top:${albMm(g.top)};width:${albMm(W)};height:${albMm(fh)};background:${safeCol(bgc)}"></div>`;
  h += albImgTag(a.bg.image, [0, g.top, W, fh], a.bgFit);
  h += `<div class="alb-a" style="left:0;top:0;width:${albMm(W)};height:${albMm(g.top)};background:${safeCol(a.bandCol)}"></div>`;
  h += `<div class="alb-a" style="left:0;top:${albMm(H - g.bot)};width:${albMm(W)};height:${albMm(g.bot)};background:${safeCol(a.bandCol)}"></div>`;
  const prog = albLines(a.soft);
  const sx = W * 0.77;
  h += albTx(a, sx, g.top * 0.3, 'Soft:', 2 * u, { col: albMix(a.bandCol, c, 0.6) });
  prog.forEach(
    (p, i) => (h += albTx(a, sx, g.top * 0.3 + (2.8 + i * 3.4) * u, esc(p), 3.2 * u, { col: c, mw: W - sx - g.m }))
  );
  h += albTx(a, sx, H - g.bot + g.bot * 0.18, 'Rev:', 2 * u, { col: albMix(a.bandCol, c, 0.6) });
  h += albTx(a, sx, H - g.bot + g.bot * 0.18 + 2.8 * u, esc(a.rev), 3.2 * u, { col: c });
  h += albTx(a, W - g.m, H - g.bot + g.bot * 0.18, 'Date', 2 * u, { col: albMix(a.bandCol, c, 0.6), al: 'right' });
  h += albTx(a, W - g.m, H - g.bot + g.bot * 0.18 + 2.8 * u, esc(albDate(a)), 3.2 * u, { col: c, al: 'right' });
  const cy = g.top + fh / 2;
  const obj = a.object || '';
  const fo = Math.min(34 * u, (W * 0.86) / (Math.max(5, obj.length) * 0.78));
  const sh = '0 0 ' + albMm(2 * u) + ' rgba(0,0,0,.45)';
  const lg = a.logo.image && a.logoPos === 'title';
  if (lg) h += albImgTag(a.logo.image, [W / 2 - 25 * u, cy - fo * 1.15 - 22 * u, 50 * u, 16 * u], 'contain');
  h += albTx(a, W / 2, cy - fo * 1.05, esc(a.studio), 5 * u, {
    col: c,
    shadow: sh,
    ls: 1.2 * u,
    up: true,
    al: 'center',
    w: 300
  });
  h += albTx(a, W / 2, cy - fo * 0.62, esc(obj), fo, {
    col: c,
    shadow: sh,
    ls: 0.6 * u,
    al: 'center',
    w: 200,
    lh: 1.1
  });
  h += albTx(a, W / 2, cy + fo * 0.62, esc(s.title || a.title), 6.5 * u, {
    col: c,
    shadow: sh,
    ls: 1.2 * u,
    up: true,
    al: 'center',
    w: 300
  });
  return h;
}

/** The contents page: items [{ no, name, page? }]. */
export function albTocHTML(a, W, H, items, s = {}) {
  const g = albumGeo(W, H),
    u = albUnit(W, H);
  let h = albBands(a, W, H, { name: 'Содержание', no: 0, tot: s.tot });
  const x = g.m * 2;
  items.forEach((it, i) => {
    const y = g.top + g.m * 1.6 + i * 9.5 * u;
    h += albTx(a, x, y, `${esc(it.no)}. ${esc(it.name)}`, 4 * u, { mw: W - x * 2 - 30 * u });
    if (it.page != null) h += albTx(a, W - x, y, esc(albPad(it.page)), 4 * u, { al: 'right' });
  });
  return h;
}

/** A drawing sheet of the album for the preview of the editor: the bands and a light placeholder of a plan in the field. */
export function albSheetHTML(a, W, H, s = {}) {
  const g = albumGeo(W, H),
    u = albUnit(W, H);
  const [x0, y0, x1, y1] = g.inner;
  const bx = x0 + 6 * u,
    bw = x1 - x0 - 12 * u,
    by = H - y1 + 6 * u,
    bh = y1 - y0 - 12 * u;
  const pw = Math.min(bw, bh * 1.3) * 0.8,
    ph = pw * 0.7;
  const px = bx + (bw - pw) / 2,
    py = by + (bh - ph) / 2;
  let h = albBands(a, W, H, {
    name: s.name || 'План этажа',
    no: s.no == null ? 1 : s.no,
    tot: s.tot == null ? 8 : s.tot
  });
  h += `<svg class="alb-a" style="left:0;top:0" width="${albMm(W)}" height="${albMm(H)}" viewBox="0 0 ${escNum(W)} ${escNum(H)}" aria-hidden="true"><g fill="none" stroke="#9a9a9a" stroke-width="${escNum(0.5 * u)}"><rect x="${escNum(px)}" y="${escNum(py)}" width="${escNum(pw)}" height="${escNum(ph)}"/><rect x="${escNum(px + pw * 0.08)}" y="${escNum(py + ph * 0.1)}" width="${escNum(pw * 0.4)}" height="${escNum(ph * 0.45)}"/><rect x="${escNum(px + pw * 0.52)}" y="${escNum(py + ph * 0.1)}" width="${escNum(pw * 0.4)}" height="${escNum(ph * 0.8)}"/><path d="M${escNum(px + pw * 0.08)} ${escNum(py + ph * 0.7)}h${escNum(pw * 0.4)}"/></g></svg>`;
  return h;
}

/** A page of the document: the box of the sheet with the markup inside; kind — the class for the page break. */
export function albPageHTML(a, W, H, inner, extra = '') {
  return `<div class="alb-page" style="${albCss(a, W, H, extra)}">${albRaw(inner)}</div>`;
}

/** The column widths of the table of the specification album (albMm) for the width w: picture, name, article, qty, unit, price, sum. */
function albSpecCols(w, thumbs) {
  const fx = [thumbs ? 16 : 0, 0, 27, 15, 10, 23, 26];
  const rest = w - fx.reduce((s, v) => s + v, 0);
  fx[1] = rest;
  return fx;
}
/** A table cell with the alignment and extra style; txt is ready markup. */
function albCellH(txt, al = 'left', extra = '') {
  return `<td style="text-align:${esc(al)};${esc(extra)}">${albRaw(txt)}</td>`;
}
/** The table of one page of the specification album: items of albumPaginate. */
function albSpecTable(a, items, w, o = {}) {
  const u = o.u || 1,
    T = o.T || { rowImg: 14, row: 7.5, head: 8, sec: 10, tot: 7 };
  const cols = albSpecCols(w, o.thumbs);
  const colg = `<colgroup>${cols.map((c, i) => (c || i === 0 ? `<col style="width:${albMm(c)}">` : '')).join('')}</colgroup>`;
  const rh = o.thumbs ? T.rowImg : T.row;
  const albRow = (t, h) => `<tr style="height:${albMm(h)}">${albRaw(t)}</tr>`;
  const n = o.thumbs ? 7 : 6;
  const bd = `border-bottom:${albMm(0.2)} solid #b8b8b8;`;
  let h = '',
    open = false;
  const sepc = a.bandCol;
  const tbl = () => {
    if (open) return '';
    open = true;
    return `<table style="font-size:${albMm(3 * u)}">${albRaw(colg)}<tbody>`;
  };
  for (const it of items) {
    if (it.t === 'sec') {
      h += `<div style="${albSty({ height: albMm(T.sec), 'font-size': albMm(4.6 * u), 'font-weight': 600, color: sepc, 'line-height': albMm(T.sec), 'white-space': 'nowrap', overflow: 'hidden', 'text-overflow': 'ellipsis' })}">${esc(it.name)}${it.cont ? ' <span style="font-weight:400;font-size:' + albMm(3 * u) + '">(продолжение)</span>' : ''}</div>`;
    } else if (it.t === 'head') {
      const th = (t, al) =>
        `<th style="text-align:${esc(al)};font-weight:600;border-top:${albMm(0.4)} solid ${safeCol(sepc)};border-bottom:${albMm(0.4)} solid ${safeCol(sepc)};font-size:${albMm(3 * u)}">${albRaw(t)}</th>`;
      open = true;
      h += `<table style="font-size:${albMm(3 * u)}">${albRaw(colg)}<thead>${albRow((o.thumbs ? th('', 'left') : '') + th('Название', 'left') + th('Артикул', 'left') + th('Кол-во', 'right') + th('Ед.', 'center') + th('Цена', 'right') + th('Сумма', 'right'), T.head)}</thead><tbody>`;
    } else if (it.t === 'row') {
      h += tbl();
      const r = it.r;
      const im = o.thumbs
        ? albCellH(
            r.thumb
              ? `<img alt="" src="${esc(r.thumb)}" style="width:${albMm(T.rowImg - 3)};height:${albMm(T.rowImg - 3)};object-fit:contain;margin:0 auto">`
              : '',
            'center',
            bd
          )
        : '';
      h += albRow(
        im +
          albCellH(esc(r.name), 'left', bd + 'white-space:normal;line-height:1.15;') +
          albCellH(esc(r.art), 'left', bd) +
          albCellH(esc(albQty(r)), 'right', bd) +
          albCellH(esc(r.unit), 'center', bd) +
          albCellH(esc(albMoney(r.price, r.cur)), 'right', bd) +
          albCellH(esc(albMoney(r.sum, r.cur)), 'right', bd),
        rh
      );
    } else if (it.t === 'sub' || it.t === 'grand') {
      h += tbl();
      const grand = it.t === 'grand';
      const label = grand ? 'Итого по спецификации' : 'Итого по разделу';
      const tt = it.totals.length ? it.totals : [];
      const lines2 = tt.length ? tt : [{ cur: '', sum: null }];
      lines2.forEach((t, i) => {
        const bt = i === 0 ? 'border-top:' + albMm(0.4) + ' solid ' + safeCol(sepc) : '';
        h += albRow(
          `<td colspan="${escNum(n - 2)}" style="text-align:right;font-weight:${grand ? 700 : 600};${esc(bt)}">${esc(i === 0 ? label : '')}</td><td colspan="2" style="text-align:right;font-weight:${grand ? 700 : 600};${esc(bt)}">${esc(albMoney(t.sum, t.cur))}</td>`,
          T.tot
        );
      });
      if (grand && it.free)
        h += albRow(
          `<td colspan="${escNum(n)}" style="text-align:right;color:#777;font-size:${albMm(2.8 * u)}">Без цены (не в сумме): ${esc(it.free)} поз.</td>`,
          T.tot
        );
    }
  }
  return h + (open ? '</tbody></table>' : '');
}

/**
 * The pages of the specification album (A4, portrait): title, contents (the sections with the sheet of their start) and the table pages with the stamp
 * of the section. Returns { W, H, pages: [markup of a page], pag } where pag is the split of albumPaginate. a — the design (title and type line are set here).
 */
export function albSpecPages(a0, rows) {
  const a = { ...a0, head1: 'Альбом спецификации', title: 'Спецификация' };
  const W = 210,
    H = 297,
    g = albumGeo(W, H),
    u = 1;
  const field = H - g.top - g.bot - g.row - g.m * 1.6;
  const pag = albumPaginate(rows, field);
  const tot = pag.pages.length;
  const pages = [albPageHTML(a, W, H, albTitleHTML(a, W, H, { title: a.title }))];
  const toc = pag.secs.map((s, i) => ({ no: i + 1, name: s.name, page: s.page }));
  pages.push(albPageHTML(a, W, H, albTocHTML(a, W, H, toc, { tot })));
  pag.pages.forEach((p, i) => {
    const tbl = albSpecTable(a, p.items, W - g.m * 2, { u, thumbs: pag.thumbs });
    const nm = p.sec + (p.cont ? ' (продолжение)' : '');
    pages.push(
      albPageHTML(
        a,
        W,
        H,
        albBands(a, W, H, { name: nm, no: i + 1, tot }) +
          `<div class="alb-a" style="left:${albMm(g.m)};top:${albMm(g.top + g.m * 0.8)};width:${albMm(W - g.m * 2)};height:${albMm(field)}">${albRaw(tbl)}</div>`
      )
    );
  });
  if (!tot)
    pages.push(
      albPageHTML(
        a,
        W,
        H,
        albBands(a, W, H, { name: 'Спецификация', no: 1, tot: 1 }) +
          albTx(a, g.m, g.top + g.m, 'В проекте нет позиций спецификации.', 4)
      )
    );
  return { W, H, pages, pag };
}

/** The whole document for printing / PDF: pages [{ W, H, html } | { W, H, img, alt }]; the sheets of one size go under one @page. */
export function albDocHTML(a, pages, title) {
  const sizes = [...new Set(pages.map(p => `${p.W}x${p.H}`))];
  const pg = sizes
    .map(
      s =>
        `@page ${'p' + s.replace('x', '_')}{size:${s.split('x')[0]}mm ${s.split('x')[1]}mm;margin:0}.p${s.replace('x', '_')}{page:p${s.replace('x', '_')};}`
    )
    .join('');
  const body = pages
    .map(p => {
      const c = 'p' + `${p.W}x${p.H}`.replace('x', '_');
      return p.img
        ? `<img class="${esc(c)}" style="display:block;width:${albMm(p.W)};height:${albMm(p.H)};page-break-after:always;background:#fff" src="${esc(p.img)}" alt="${esc(p.alt || '')}">`
        : `<div class="${esc(c)}" style="page-break-after:always;width:${albMm(p.W)};height:${albMm(p.H)}">${albRaw(p.html)}</div>`;
    })
    .join('\n');
  return `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${albRaw(fontFaceCss())}${albRaw(pg)}body{margin:0;background:#888}${albRaw(ALB_CSS)}.alb-page{margin:0 auto 8mm}@media print{body{background:#fff}.alb-page{margin:0}}</style></head><body>${albRaw(body)}</body></html>`;
}
