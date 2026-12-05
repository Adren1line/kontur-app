/**
 * blocks/spec/spec-xlsx
 *
 * Tables as files without outside packages: ZIP (stored on writing, stored or deflated on reading), the minimal .xlsx (one sheet,
 * numbers as numbers, column widths, header row, bold rows) and .csv. Pure functions, no DOM: the price list reads .xlsx / .csv
 * through them (spec-prices.js) and the specification is written through them (spec-table.js).
 */
/** Limit of what one file of an archive may unpack into, bytes (the price list is a table, not a picture archive). */
const ZIP_MAX = 64 * 1024 * 1024;
const TD = new TextDecoder(),
  TE = new TextEncoder();

let XCRC_T = null;
/** CRC-32 of bytes (the checksum of a zip entry). */
function xcrc32(u8) {
  if (!XCRC_T) {
    XCRC_T = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      XCRC_T[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (let i = 0; i < u8.length; i++) c = XCRC_T[(c ^ u8[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * ZIP archive (stored, UTF-8 names) of [name, Uint8Array | string] pairs → Uint8Array.
 * @param {Array<[string, Uint8Array|string]>} files
 */
function zipWrite(files) {
  const parts = [],
    cen = [];
  let off = 0;
  for (const [name, data0] of files) {
    const data = typeof data0 === 'string' ? TE.encode(data0) : data0,
      nm = TE.encode(name),
      crc = xcrc32(data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true);
    lh.setUint16(4, 20, true);
    lh.setUint16(6, 0x0800, true);
    lh.setUint32(14, crc, true);
    lh.setUint32(18, data.length, true);
    lh.setUint32(22, data.length, true);
    lh.setUint16(26, nm.length, true);
    parts.push(new Uint8Array(lh.buffer), nm, data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true);
    ch.setUint16(4, 20, true);
    ch.setUint16(6, 20, true);
    ch.setUint16(8, 0x0800, true);
    ch.setUint32(16, crc, true);
    ch.setUint32(20, data.length, true);
    ch.setUint32(24, data.length, true);
    ch.setUint16(28, nm.length, true);
    ch.setUint32(42, off, true);
    cen.push(new Uint8Array(ch.buffer), nm);
    off += 30 + nm.length + data.length;
  }
  const csize = cen.reduce((n, p) => n + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, csize, true);
  end.setUint32(16, off, true);
  const all = [...parts, ...cen, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of all) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

/** Unpacks deflate-raw bytes by streaming; throws when the output passes `want` (declared length) or the common limit. */
async function inflateRaw(u8, want) {
  if (typeof DecompressionStream !== 'function') throw new Error('В этом браузере нет распаковки .xlsx');
  const lim = Math.min(ZIP_MAX, want);
  const rd = new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const parts = [];
  let n = 0;
  for (;;) {
    const { done, value } = await rd.read();
    if (done) break;
    n += value.length;
    if (n > lim) {
      rd.cancel().catch(() => {});
      throw new Error('Файл повреждён: размер данных в архиве не совпадает');
    }
    parts.push(value);
  }
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

/**
 * Files of a ZIP archive → Map name → Uint8Array (found by the central directory; stored and deflated entries).
 * Throws a readable error when the bytes are not a zip, use ZIP64 / encryption or unpack beyond the declared size.
 * @param {Uint8Array} u8
 * @returns {Promise<Map<string,Uint8Array>>}
 */
async function zipRead(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let e = u8.length - 22;
  while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('Это не архив zip (файл .xlsx должен быть zip-архивом)');
  const n = dv.getUint16(e + 10, true);
  let p = dv.getUint32(e + 16, true);
  if (n === 0xffff || p === 0xffffffff) throw new Error('Архив ZIP64 не поддерживается');
  const out = new Map();
  for (let i = 0; i < n; i++) {
    if (p + 46 > u8.length || dv.getUint32(p, true) !== 0x02014b50) throw new Error('Повреждено оглавление архива');
    const flag = dv.getUint16(p + 8, true),
      method = dv.getUint16(p + 10, true),
      csz = dv.getUint32(p + 20, true),
      usz = dv.getUint32(p + 24, true),
      nl = dv.getUint16(p + 28, true),
      xl = dv.getUint16(p + 30, true),
      cl = dv.getUint16(p + 32, true),
      lh = dv.getUint32(p + 42, true);
    const name = TD.decode(u8.subarray(p + 46, p + 46 + nl));
    p += 46 + nl + xl + cl;
    if (name.endsWith('/')) continue;
    if (flag & 1) throw new Error('Файл зашифрован паролем: снимите защиту и загрузите снова');
    if (usz > ZIP_MAX) throw new Error('В архиве слишком большой файл: ' + name);
    if (lh + 30 > u8.length || dv.getUint32(lh, true) !== 0x04034b50) throw new Error('Повреждён архив: ' + name);
    const st = lh + 30 + dv.getUint16(lh + 26, true) + dv.getUint16(lh + 28, true);
    const body = u8.subarray(st, st + csz);
    if (method === 0) out.set(name, body.slice());
    else if (method === 8) {
      const r = await inflateRaw(body, usz);
      if (r.length !== usz) throw new Error('Файл повреждён: размер данных в архиве не совпадает');
      out.set(name, r);
    } else throw new Error('Архив сжат способом, который здесь не читается');
  }
  return out;
}

/* ---------------------------------------------------------------- CSV */

/**
 * Text of CSV → array of rows (arrays of strings). The delimiter (`;`, `,` or tab) is found by the first line; quotes, doubled
 * quotes and line breaks inside quotes are understood; a BOM is dropped; empty lines are skipped.
 * @param {string} text
 * @returns {string[][]}
 */
export function csvParse(text) {
  text = String(text || '').replace(/^﻿/, '');
  const first = text.split(/\r?\n/, 1)[0] || '';
  let q = false;
  const cnt = { ';': 0, ',': 0, '\t': 0 };
  for (const ch of first) {
    if (ch === '"') q = !q;
    else if (!q && ch in cnt) cnt[ch]++;
  }
  const d = cnt[';'] >= cnt[','] && cnt[';'] >= cnt['\t'] && cnt[';'] > 0 ? ';' : cnt['\t'] > cnt[','] ? '\t' : ',';
  const rows = [];
  let row = [],
    cur = '',
    inq = false;
  const endRow = () => {
    row.push(cur);
    cur = '';
    if (row.some(c => c.trim() !== '')) rows.push(row);
    row = [];
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inq) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cur += '"';
          i++;
        } else inq = false;
      } else cur += ch;
    } else if (ch === '"' && cur === '') inq = true;
    else if (ch === d) {
      row.push(cur);
      cur = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      endRow();
    } else cur += ch;
  }
  if (cur !== '' || row.length) endRow();
  return rows;
}

/**
 * Array of rows → text of CSV (`;` delimiter as Excel with a Russian locale expects it, quotes where needed, BOM first so that
 * Excel reads UTF-8). A number is written with a comma decimal separator.
 * @param {Array<Array<string|number|null>>} rows
 * @param {string} [d]
 */
export function csvWrite(rows, d = ';') {
  const cell = v => {
    if (v == null) return '';
    let s = typeof v === 'number' ? String(v).replace('.', ',') : String(v);
    if (/["\r\n]/.test(s) || s.includes(d)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  };
  return '﻿' + rows.map(r => r.map(cell).join(d)).join('\r\n') + '\r\n';
}

/* ---------------------------------------------------------------- XLSX */

/** Text for XML: characters XML 1.0 forbids are dropped, & < > " are escaped. */
const xe = s =>
  String(s)
    // characters that XML 1.0 does not allow are dropped
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
/** Text from XML: the five named and the numeric character references are decoded. */
const xu = s =>
  s.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (m, g) => {
    if (g === 'amp') return '&';
    if (g === 'lt') return '<';
    if (g === 'gt') return '>';
    if (g === 'quot') return '"';
    if (g === 'apos') return "'";
    const c = g[1] === 'x' ? parseInt(g.slice(2), 16) : parseInt(g.slice(1), 10);
    return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : '';
  });

/** Column letters of a 0-based index: 0 → A, 26 → AA. */
function xlsxCol(i) {
  let s = '';
  for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s;
  return s;
}

/** Style keys of a cell for xlsxWrite: h — header, b — bold, m — money 0.00, bm — bold money, q — quantity, bq — bold quantity. */
const XF = { h: 1, b: 2, m: 3, bm: 4, q: 5, bq: 6 };

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode="#,##0.00"/><numFmt numFmtId="165" formatCode="#,##0.###"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE8EEF4"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="7"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="164" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/><xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="165" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

/**
 * One-sheet .xlsx → Uint8Array. Cell: string (text), number (a number in the file), null (empty) or { v, s } with the style key
 * (h, b, m, bm, q, bq). `cols` — widths in characters; the first row is frozen when `freeze` is set.
 * @param {{name?:string, cols?:number[], rows:Array<Array<string|number|null|{v:string|number|null,s?:string}>>, freeze?:boolean}} sheet
 */
export function xlsxWrite(sheet) {
  const name = String(sheet.name || 'Лист1')
    .replace(/[\\/?*[\]:]/g, ' ')
    .slice(0, 31);
  let data = '';
  sheet.rows.forEach((r, ri) => {
    let cs = '';
    r.forEach((c0, ci) => {
      const c = c0 != null && typeof c0 === 'object' ? c0 : { v: c0 };
      if (c.v == null || c.v === '') return;
      const ref = xlsxCol(ci) + (ri + 1),
        st = c.s && XF[c.s] ? ' s="' + XF[c.s] + '"' : '';
      // the XML is put together by concatenation: every text goes through xe(), numbers are written as they are
      if (typeof c.v === 'number' && isFinite(c.v)) cs += '<c r="' + ref + '"' + st + '><v>' + c.v + '</v></c>';
      else cs += '<c r="' + ref + '"' + st + ' t="inlineStr"><is><t xml:space="preserve">' + xe(c.v) + '</t></is></c>';
    });
    data += '<row r="' + (ri + 1) + '">' + cs + '</row>';
  });
  const cols = (sheet.cols || []).length
    ? '<cols>' +
      sheet.cols
        .map((w, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + Number(w) + '" customWidth="1"/>')
        .join('') +
      '</cols>'
    : '';
  const view = sheet.freeze
    ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
    : '';
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  return zipWrite([
    [
      '[Content_Types].xml',
      X +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'
    ],
    [
      '_rels/.rels',
      X +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'
    ],
    [
      'xl/workbook.xml',
      X +
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="' +
        xe(name) +
        '" sheetId="1" r:id="rId1"/></sheets></workbook>'
    ],
    [
      'xl/_rels/workbook.xml.rels',
      X +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'
    ],
    ['xl/styles.xml', STYLES],
    [
      'xl/worksheets/sheet1.xml',
      X +
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
        view +
        cols +
        '<sheetData>' +
        data +
        '</sheetData></worksheet>'
    ]
  ]);
}

/** Column index (0-based) of a cell reference like «C12». */
function refCol(ref) {
  let n = 0;
  for (const ch of ref) {
    const c = ch.charCodeAt(0);
    if (c < 65 || c > 90) break;
    n = n * 26 + (c - 64);
  }
  return n - 1;
}

/**
 * First sheet of an .xlsx → array of rows (strings; numbers are kept as numbers). Shared strings, inline strings, numbers,
 * booleans and formula results (the cached value) are read; merged cells and styles are ignored; the row length is the last
 * filled cell. Throws a readable error when the file is not a workbook.
 * @param {Uint8Array} u8
 * @returns {Promise<Array<Array<string|number>>>}
 */
export async function xlsxRead(u8) {
  const z = await zipRead(u8);
  const txt = n => (z.has(n) ? TD.decode(z.get(n)) : null);
  const wb = txt('xl/workbook.xml');
  if (wb == null) throw new Error('Это не книга Excel (нет xl/workbook.xml)');
  // the first sheet of the workbook: its relation id → the target file
  let path = 'xl/worksheets/sheet1.xml';
  const sh = wb.match(/<sheet\b[^>]*>/);
  const rid = sh && (sh[0].match(/r:id="([^"]+)"/) || [])[1];
  const rels = txt('xl/_rels/workbook.xml.rels');
  if (rid && rels) {
    for (const r of rels.match(/<Relationship\b[^>]*>/g) || []) {
      if ((r.match(/\bId="([^"]+)"/) || [])[1] === rid) {
        const t = (r.match(/\bTarget="([^"]+)"/) || [])[1];
        if (t) path = t.startsWith('/') ? t.slice(1) : 'xl/' + t.replace(/^\.\//, '');
      }
    }
  }
  if (!z.has(path)) {
    const any = [...z.keys()].find(k => /^xl\/worksheets\/[^/]+\.xml$/.test(k));
    if (!any) throw new Error('В книге нет листов');
    path = any;
  }
  const sst = [];
  const ss = txt('xl/sharedStrings.xml');
  if (ss)
    for (const si of ss.match(/<si\b[\s\S]*?<\/si>|<si\s*\/>/g) || []) {
      const plain = si.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '');
      let s = '';
      for (const t of plain.match(/<t\b[^>]*>[\s\S]*?<\/t>/g) || []) s += xu(t.replace(/^<t\b[^>]*>|<\/t>$/g, ''));
      sst.push(s);
    }
  const sheet = txt(path);
  const rows = [];
  const MAXR = 200000;
  for (const rm of sheet.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const rn = +((rm[1].match(/\br="(\d+)"/) || [])[1] || rows.length + 1) - 1;
    if (rn >= MAXR) break;
    const cells = [];
    for (const cm of (rm[2] || '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const at = cm[1],
        ref = (at.match(/\br="([A-Z]+)\d+"/) || [])[1],
        ci = ref ? refCol(ref) : cells.length,
        t = (at.match(/\bt="([^"]+)"/) || [])[1] || 'n',
        body = cm[2] || '';
      const v = (body.match(/<v>([\s\S]*?)<\/v>/) || [])[1];
      let val = '';
      if (t === 'inlineStr') {
        for (const x of body.match(/<t\b[^>]*>[\s\S]*?<\/t>/g) || []) val += xu(x.replace(/^<t\b[^>]*>|<\/t>$/g, ''));
      } else if (v == null) val = '';
      else if (t === 's') val = sst[+v] != null ? sst[+v] : '';
      else if (t === 'str' || t === 'e') val = xu(v);
      else if (t === 'b') val = v === '1' ? 'истина' : 'ложь';
      else val = isFinite(+v) ? +v : xu(v);
      if (ci >= 0 && ci < 200) cells[ci] = val;
    }
    for (let i = 0; i < cells.length; i++) if (cells[i] === undefined) cells[i] = '';
    while (rows.length < rn) rows.push([]);
    rows[rn] = cells;
  }
  return rows;
}
