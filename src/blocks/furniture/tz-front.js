/**
 * blocks/furniture/tz-front.js
 *
 * Sheets of the technical task for the fronts of case furniture and the kitchen: the front with the blanks of its
 * hinges and handle put where the drilling (`drillUnit`) cut them, the blanks of the hinge plate and the runner that
 * go with it, the table of the hardware from the bill of the item. One sheet for every front position that has
 * holes of hardware.
 */
import { DR_K } from './drilling.js';
import { FD_SHEET, edgeInfo } from './furniture-drawings.js';
import { HW_TBD, hwBlank } from './hw-blanks.js';
import { tzSheet } from './tz-sheet.js';

/** Article written in a name of the bill, or the word «уточнить»: a catalogue code is digits, a letter and digits (Blum 71B3550, 175H9160). */
function tzArtOf(name) {
  const m = String(name || '').match(/\b\d{2,3}[A-Z]\d{3,4}[A-Z0-9.]*\b|\b\d{3}\.\d{3,4}\b/);
  return m ? m[0] : HW_TBD;
}

/**
 * The sheets of the technical task of the fronts of an item (at most `max`): { n, f } like the other sheets of
 * `furnSheets` (`f` builds the body).
 * @param {any} M model of `furnModel` (P — positions with `ex.holes`, hw — the bill)
 * @param {number} [max] the number of sheets at most
 * @returns {{n:string, f:()=>{body:string, scale:string}}[]}
 */
export function tzFrontSheets(M, max = 4) {
  const out = [];
  for (const p of M.P) {
    const H = (p.ex && p.ex.holes) || [];
    const cups = H.filter(h => h.k === 'cup'),
      hdl = H.filter(h => h.k === 'hdl');
    if (!cups.length && !hdl.length) continue;
    if (out.length >= max) break;
    out.push({
      n: `ТЗ фасада поз. ${p.no} — ${p.name}`,
      f: () => tzFront(M, p, H, cups, hdl)
    });
  }
  return out;
}

/** The sheet of one front position: the blanks of its hinges, handle and runner on the front, the table from the bill. */
function tzFront(M, p, H, cups, hdl) {
  const rows = [],
    details = [],
    feats = [];
  const bill = re => (M.hw || []).find(r => re.test(String(r[0])));
  const add = (k, name, qty, note) => rows.push({ no: rows.length + 1, art: tzArtOf(name), name, qty, note });
  const hr = bill(/Петл/i);
  if (cups.length) {
    add('hinge', hr ? hr[0] : 'Петля Blum CLIP top (артикул уточнить)', cups.length);
    const no = rows.length;
    details.push({ no, b: hwBlank('hinge-cup') });
    details.push({ no, b: hwBlank('hinge-plate') });
    for (const h of H.filter(h => h.k === 'cup' || h.k === 'ins')) feats.push({ t: 'hole', ...h, no });
  }
  if (hdl.length) {
    const rr = bill(/Ручк/i);
    add('handle', rr ? rr[0] : 'Ручка-скоба (артикул уточнить)', '1');
    const no = rows.length;
    const mo = hdl.length > 1 ? Math.round(Math.hypot(hdl[0].x - hdl[1].x, hdl[0].y - hdl[1].y)) : 0;
    details.push({ no, b: hwBlank('handle', { mo: mo || undefined }) });
    for (const h of hdl) feats.push({ t: 'hole', ...h, no });
  }
  if (/Фасад ящика/.test(p.name) || p.pk === 'dfront') {
    const rn = bill(/направляющ|Tandem|Legrabox|Merivobox/i);
    add('runner', rn ? rn[0] : 'Направляющие ящика (артикул уточнить)', '1 к-т');
    details.push({ no: rows.length, b: hwBlank('runner') });
  }
  const ei = edgeInfo(p.edge, p.L, p.W);
  // material, thickness and edge of the part in one line: the field «Материал» of the sheet and the stamp read it
  const mn = (FD_SHEET[p.mat] || { n: p.mat }).n;
  const mat = `${mn}${/\d\s*мм/.test(mn) ? '' : ', ' + p.t + ' мм'} · кромка ${ei.label}`;
  return tzSheet({
    mat,
    view: { name: `Фасад поз. ${p.no} · ${p.name} · вид на внутреннюю пласть`, w: p.L, h: p.W, feats },
    details,
    rows,
    info: [
      ['Деталь', `${p.name}, ${p.L} × ${p.W} × ${p.t} мм, ${p.qty} шт`],
      [
        'Присадка',
        `${feats.length} отв.: ${[...new Set(feats.map(f => (DR_K[f.k] || [f.k])[0].split(':')[0]))].join('; ')}`
      ]
    ],
    notes: [
      'Отверстия — с внутренней пласти фасада, размеры от нижнего левого угла: X вдоль длины, Y вдоль ширины.',
      'Красный цвет — отверстия под петлю, синий — выборки.'
    ]
  });
}
