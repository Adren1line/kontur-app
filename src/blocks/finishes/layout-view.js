/**
 * blocks/finishes/layout-view
 *
 * «Раскладка детально» — the layout of a tiled wall zone or a floor covering on one page, the way a master reads
 * it: the outline of the surface, the layout scheme with sizes and numbered cut pieces, and the cutting of every
 * tile (which pieces it gives, where they lie in it, what goes to waste). A click on a piece lights it in the
 * scheme and in its tile, and the other pieces cut from the same tile. Switches: factory edges only / offcuts
 * with finished edges. The start of the layout can be set here with a click (snaps to corners, edge middles,
 * openings, drains) or on the plan with the command «Начало раскладки» (НАЧАЛОРАСКЛАДКИ).
 *
 * The numbers are the same as in the specification: both read tileLayout() (walls) and coverStats() (floors).
 */
import { uiHooks } from '../../core/document.js';
import { inPoly } from '../../core/geom.js';
import { changed, pushUndo } from '../../core/history.js';
import { query, queryFirst } from '../../core/query.js';
import { byId, clipBox, wallInfo } from '../building/index.js';
import { defineTools, kw, startCmd } from '../commands/index.js';
import { esc, log, openWindow, paperCss, scrollMode } from '../uikit/index.js';
import { wallSideAt, zoneCuts, zoneRects } from './finishing.js';
import { COVER_MAT, COVER_PAT, coverCfg, coverLayout, coverSize, coverStats } from './floor-cover.js';
import { holeOutline, tileCfg, tileGlue, tileGrout, tileLayout } from './tiles.js';

const LYV = { kind: null, id: null, i: 0, hl: null, pick: false };
const lvPct = v => (v * 100).toLocaleString('ru-RU', { maximumFractionDigits: 1 }) + '%';
const lvN2 = v => (Math.round(v * 100) / 100).toLocaleString('ru-RU');
const lvMm = v => Math.round(v).toLocaleString('ru-RU');

/* ---------- the data of a layout, in one shape for walls and floors ---------- */
/**
 * { title, sub, outline: [[x,y]][], holes: [[x,y]][], pieces: [{ poly, no, lbl, full, sheet, grp, w, h, mit, slope }],
 *   groups: [{ W, H, src, sheets, full, label }], lines: { mit: [[a,b]], slope: [[a,b]] }, origin: [x,y],
 *   snaps: [[x,y]], stats: [[label, value]], cfg, reuse }
 * Coordinates: wall — x along the wall, y — height; floor — plan x, y. Y goes up.
 */
function layoutData() {
  if (LYV.kind === 'wall') {
    const w = byId(LYV.id);
    const z = w && (w.zones || [])[LYV.i];
    if (!z) return null;
    const L = tileLayout(w, z),
      c = L.c;
    const R = zoneRects(w, z);
    const ops = zoneCuts(w, z.side)
      .map(o => ({
        x0: Math.max(o.x0, z.x0),
        x1: Math.min(o.x1, z.x1),
        z0: Math.max(o.z0, z.z0),
        z1: Math.min(o.z1, z.z1),
        ...(o.arch ? { arch: o.arch } : {})
      }))
      .filter(o => o.x1 > o.x0 && o.z1 > o.z0);
    const rq = r => [
      [r.x0, r.z0],
      [r.x1, r.z0],
      [r.x1, r.z1],
      [r.x0, r.z1]
    ];
    const pieces = L.pieces.map(p => ({
      poly: p.poly || rq(p),
      no: p.no,
      lbl: p.full ? '' : String(p.no),
      full: p.full,
      sheet: p.sheet,
      grp: 0,
      w: p.w,
      h: p.h,
      mit: p.mit || [],
      rot: p.rot
    }));
    const snaps = [];
    for (const r of [{ x0: z.x0, x1: z.x1, z0: z.z0, z1: z.z1 }, ...ops])
      for (const x of [r.x0, (r.x0 + r.x1) / 2, r.x1])
        for (const y of [r.z0, (r.z0 + r.z1) / 2, r.z1]) snaps.push([x, y]);
    const mat = z.k === 'stone' ? 'Керамогранит' : 'Плитка';
    return {
      title: `${mat} ${L.W}×${L.H}×${c.t} — стена №${w.id}, сторона ${z.side > 0 ? 'А' : 'Б'}, зона ${LYV.i + 1}`,
      outline: [rq({ x0: z.x0, x1: z.x1, z0: z.z0, z1: z.z1 })],
      holes: ops.map(o => (o.arch ? clipBox(holeOutline(o), z) : rq(o))),
      area: R,
      pieces,
      groups: [
        { W: L.W, H: L.H, src: rq({ x0: 0, x1: L.W, z0: 0, z1: L.H }), sheets: L.sheets || [], full: L.full, label: '' }
      ],
      lines: {
        mit: (L.mit || []).map(m =>
          m.v
            ? [
                [m.x, m.a],
                [m.x, m.b]
              ]
            : [
                [m.a, m.z],
                [m.b, m.z]
              ]
        ),
        slope: []
      },
      // the point the user picked (not the tile corner shifted by the anchor)
      origin: [c.ax === 'pt' && isFinite(+c.px) ? +c.px : L.ox, c.ay === 'pt' && isFinite(+c.pz) ? +c.pz : L.oz],
      originSet: c.ax === 'pt' || c.ay === 'pt',
      snaps,
      reuse: c.reuse === 'reuse' ? 'reuse' : 'factory',
      col: z.col || '#e8e4dc',
      jcol: c.jcol || '#cfd0cc',
      stats: [
        ['Площадь облицовки', lvN2(L.net) + ' м²'],
        ['Плиток всего', `${L.total} шт (целых ${L.full}, на подрезки ${L.tilesCut})`],
        ['С запасом ' + c.waste + '%', `<b>${L.order} шт</b> · ${lvN2((L.order * L.W * L.H) / 1e6)} м²`],
        ['В выброс', `${lvN2(L.wasteA)} м² · ${lvPct(L.waste)}`],
        ['Подрезанных деталей', `${L.cutN} · резов ${L.nCuts} · пропил ${lvMm(L.kerfLoss)} мм`],
        ...(L.mitLen ? [['Запил 45°', lvN2(L.mitLen / 1000) + ' м']] : []),
        ...(L.slivers ? [['Узкие подрезки', `<b class="bad">${L.slivers} шт уже ${esc(c.minCut)} мм</b>`]] : []),
        ['Мин. подрезка', isFinite(L.minCut) ? lvMm(L.minCut) + ' мм' : '—'],
        ['Клей / затирка', `≈${tileGlue(L).toFixed(0)} кг / ≈${lvN2(tileGrout(L))} кг`]
      ]
    };
  }
  if (LYV.kind === 'floor') {
    const z = byId(LYV.id);
    if (!z || !z.pts) return null;
    const R = coverLayout(z),
      c = R.c,
      st = coverStats(z),
      M = COVER_MAT[c.mat] || COVER_MAT.stone;
    const groups = (R.cutting || []).map((g, gi, a) => ({
      W: g.W,
      H: g.H,
      src: g.src,
      sheets: g.sheets,
      full: g.full,
      col: g.col,
      label: a.length > 1 ? (g.lab ? g.lab + ' ' : g.ins ? 'вставка ' : 'плитка ') + lvMm(g.W) + '×' + lvMm(g.H) : '',
      pre: a.length > 1 ? String.fromCharCode(1040 + gi) : ''
    }));
    const gi = new Map((R.cutting || []).map((g, i) => [g.k, i]));
    const pieces = R.pieces.map(p => {
      const g = gi.get(p.skey) || 0;
      const xs = (p.loc || []).map(v => v[0]),
        ys = (p.loc || []).map(v => v[1]);
      return {
        poly: p.pts.map(q => [q.x, q.y]),
        no: p.no,
        lbl: p.full ? '' : (groups[g] ? groups[g].pre : '') + p.no,
        full: p.full,
        sheet: p.sheet,
        grp: g,
        w: xs.length ? Math.max(...xs) - Math.min(...xs) : 0,
        h: ys.length ? Math.max(...ys) - Math.min(...ys) : 0,
        slope: !!p.slope,
        rot: p.rot,
        col: p.col
      };
    });
    const snaps = [];
    const pts = z.pts;
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % pts.length];
      snaps.push([p.x, p.y], [(p.x + q.x) / 2, (p.y + q.y) / 2]);
    });
    const cx = pts.reduce((a, p) => a + p.x, 0) / pts.length,
      cy = pts.reduce((a, p) => a + p.y, 0) / pts.length;
    snaps.push([cx, cy]);
    for (const t of R.trans || []) snaps.push([(t.line[0].x + t.line[1].x) / 2, (t.line[0].y + t.line[1].y) / 2]);
    for (const e of query('fix')) if (e.kind === 'fdrain' && e.p && inPoly(e.p, pts)) snaps.push([e.p.x, e.p.y]);
    const sz = coverSize(c);
    return {
      title:
        c.pat === 'cst'
          ? `${M.n} — ${z.name || 'пол №' + z.id}, конструктор: бордюр ${c.cst.n ? c.cst.n + ' пояс(а)' : 'нет'}, поле ${c.cst.fsize.replace('x', '×')}`
          : `${M.n} ${lvMm(sz.w)}×${lvMm(sz.l)} — ${z.name || 'пол №' + z.id}, ${COVER_PAT[c.pat].toLowerCase()}`,
      outline: [pts.map(p => [p.x, p.y])],
      holes: (R.trans || []).filter(t => t.depth > 0).map(t => t.rect.map(p => [p.x, p.y])),
      transIsArea: true,
      pieces,
      groups,
      lines: {
        mit: [],
        slope: (R.slope || []).map(L => [
          [L[0].x, L[0].y],
          [L[1].x, L[1].y]
        ])
      },
      origin: c.org === 'pt' && isFinite(+c.px) ? [+c.px, +c.py] : R.O ? [R.O.x, R.O.y] : null,
      originSet: c.org === 'pt',
      snaps,
      reuse: c.reuse,
      col: c.col,
      jcol: M.wood ? '#6b4f33' : '#bcbab4',
      stats: [
        ['Площадь укладки', lvN2(st.net) + ' м²'],
        [
          'Деталей',
          `целых ${st.full}, подрезанных плиток ${st.cut}${st.cutPieces !== st.cut ? `, деталей из них ${st.cutPieces}` : ''}`
        ],
        ['Плиток по раскрою', `${st.tiles} шт · ${lvN2(st.usedA)} м²`],
        ['Закупка с запасом ' + st.wasteP + '%', `<b>${lvN2(st.buy)} м²</b>${st.packs ? ` · ${st.packs} уп.` : ''}`],
        ['В выброс', `${lvN2(st.wasteA)} м² · ${lvPct(st.wastePct)}`],
        ...(st.slopeLen ? [['Подрезка под уклон', lvN2(st.slopeLen / 1000) + ' м']] : []),
        ...(st.glue ? [['Клей', '≈' + lvN2(st.glue) + ' кг']] : []),
        ...(st.grout ? [['Затирка', '≈' + lvN2(st.grout) + ' кг']] : [])
      ]
    };
  }
  return null;
}

/* ---------- drawing ---------- */
function lvFit(D) {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const q of D.outline.concat(D.holes))
    for (const [x, y] of q) {
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
  return { x0, y0, x1, y1 };
}
const lvPts = (q, T) =>
  q
    .map(v =>
      T(v)
        .map(a => a.toFixed(1))
        .join(',')
    )
    .join(' ');
/** Outline with overall sizes. */
function outlineSvg(D) {
  const B = lvFit(D),
    Wd = 520,
    k = Math.min(Wd / Math.max(1, B.x1 - B.x0), 300 / Math.max(1, B.y1 - B.y0));
  const H = (B.y1 - B.y0) * k + 70,
    W = (B.x1 - B.x0) * k + 90;
  const T = ([x, y]) => [50 + (x - B.x0) * k, 20 + (B.y1 - y) * k];
  let s = `<svg class="lvsvg" viewBox="0 0 ${W.toFixed(0)} ${H.toFixed(0)}" width="${W.toFixed(0)}">`;
  for (const q of D.outline) s += `<polygon points="${lvPts(q, T)}" fill="#f4f2ee" stroke="#222" stroke-width="1.6"/>`;
  for (const q of D.holes)
    s += `<polygon points="${lvPts(q, T)}" fill="${D.transIsArea ? '#ece7dc' : '#fff'}" stroke="#222" stroke-width="1" ${D.transIsArea ? 'stroke-dasharray="4 3"' : ''}/>`;
  // edge lengths of the outline
  for (const q of D.outline)
    q.forEach((a, i) => {
      const b = q[(i + 1) % q.length],
        L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 50) return;
      const A = T(a),
        Bp = T(b),
        mx = (A[0] + Bp[0]) / 2,
        my = (A[1] + Bp[1]) / 2;
      const ang = (Math.atan2(Bp[1] - A[1], Bp[0] - A[0]) * 180) / Math.PI;
      const rot = ang > 90 || ang < -90 ? ang + 180 : ang;
      s += `<text x="${mx.toFixed(1)}" y="${(my - 4).toFixed(1)}" font-size="11" text-anchor="middle" transform="rotate(${rot.toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)})" fill="#333">${lvMm(L)}</text>`;
    });
  return s + '</svg>';
}
/** The layout scheme: pieces, numbers, sizes, mitre and slope lines, the start point. */
function schemeSvg(D) {
  const B = lvFit(D),
    Wd = 1000;
  const k = Math.min(Wd / Math.max(1, B.x1 - B.x0), 620 / Math.max(1, B.y1 - B.y0));
  const W = (B.x1 - B.x0) * k + 120,
    H = (B.y1 - B.y0) * k + 110;
  const T = ([x, y]) => [60 + (x - B.x0) * k, 30 + (B.y1 - y) * k];
  LYV.T = { B, k, ox: 60, oy: 30 };
  let s = `<svg class="lvsvg lvsch${LYV.pick ? ' picking' : ''}" id="lvScheme" viewBox="0 0 ${W.toFixed(0)} ${H.toFixed(0)}" width="${W.toFixed(0)}">`;
  s += `<defs><pattern id="lvHatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#fbe3e0"/><line x1="0" y1="0" x2="0" y2="6" stroke="#d9534f" stroke-width="1.4"/></pattern></defs>`;
  for (const q of D.outline) s += `<polygon points="${lvPts(q, T)}" fill="${esc(D.jcol)}" stroke="none"/>`;
  for (const p of D.pieces) {
    const cls = p.full ? 'lvp full' : 'lvp cut' + (p.slope ? ' slope' : '');
    s += `<polygon class="${cls}" ${p.full ? '' : `data-no="${esc(p.grp)}:${esc(p.no)}" data-sh="${esc(p.grp)}:${esc(p.sheet)}"`} points="${lvPts(p.poly, T)}" fill="${esc(p.col || D.col)}"/>`;
  }
  for (const q of D.outline) s += `<polygon points="${lvPts(q, T)}" fill="none" stroke="#111" stroke-width="1.6"/>`;
  for (const q of D.holes)
    s += D.transIsArea
      ? `<polygon points="${lvPts(q, T)}" fill="none" stroke="#555" stroke-dasharray="4 3"/>`
      : `<polygon points="${lvPts(q, T)}" fill="#fff" stroke="#111" stroke-width="1.2"/>`;
  // numbers and sizes of the cut pieces
  for (const p of D.pieces) {
    if (p.full) continue;
    const c = p.poly.reduce((a, v) => [a[0] + v[0] / p.poly.length, a[1] + v[1] / p.poly.length], [0, 0]);
    const [X, Y] = T(c);
    const bw = (Math.max(...p.poly.map(v => v[0])) - Math.min(...p.poly.map(v => v[0]))) * k;
    const bh = (Math.max(...p.poly.map(v => v[1])) - Math.min(...p.poly.map(v => v[1]))) * k;
    const fs = Math.max(7, Math.min(13, Math.min(bw, bh) * 0.42));
    s += `<text class="lvno" data-no="${esc(p.grp)}:${esc(p.no)}" x="${X.toFixed(1)}" y="${(Y + fs * 0.35).toFixed(1)}" font-size="${fs.toFixed(1)}" text-anchor="middle">${esc(p.lbl)}</text>`;
    if (bw > 46 && bh > 26)
      s += `<text class="lvsz" x="${X.toFixed(1)}" y="${(Y + fs * 0.35 + 10).toFixed(1)}" font-size="8.5" text-anchor="middle">${lvMm(p.w)}×${lvMm(p.h)}</text>`;
  }
  for (const L of D.lines.mit)
    s += `<line x1="${T(L[0])[0]}" y1="${T(L[0])[1]}" x2="${T(L[1])[0]}" y2="${T(L[1])[1]}" stroke="#c0392b" stroke-width="3" stroke-dasharray="6 3" opacity=".85"><title>Запил 45°</title></line>`;
  for (const L of D.lines.slope)
    s += `<line x1="${T(L[0])[0]}" y1="${T(L[0])[1]}" x2="${T(L[1])[0]}" y2="${T(L[1])[1]}" stroke="#2563eb" stroke-width="1.6" stroke-dasharray="7 4"><title>Линия уклона — подрезка плитки</title></line>`;
  // overall sizes
  const [ax, ay] = T([B.x0, B.y0]),
    [bx, by] = T([B.x1, B.y1]);
  s += lvDimH(ax, bx, ay + 26, lvMm(B.x1 - B.x0)) + lvDimV(ax - 30, by, ay, lvMm(B.y1 - B.y0));
  // the start of the layout: offsets from the outline
  if (D.origin) {
    const [X, Y] = T(D.origin);
    if (X > -20 && X < W + 20 && Y > -20 && Y < H + 20) {
      s += `<g class="lvorg"><circle cx="${X.toFixed(1)}" cy="${Y.toFixed(1)}" r="7" fill="none" stroke="#e11d48" stroke-width="2"/><path d="M${X - 11} ${Y}h22M${X} ${Y - 11}v22" stroke="#e11d48" stroke-width="1.6"/></g>`;
      s += `<text x="${(X + 10).toFixed(1)}" y="${(Y - 10).toFixed(1)}" font-size="10" fill="#e11d48">начало: ${lvMm(D.origin[0] - B.x0)} / ${lvMm(D.origin[1] - B.y0)}</text>`;
    }
  }
  return s + '</svg>';
}
function lvDimH(x0, x1, y, t) {
  return `<g class="lvdim"><line x1="${x0}" y1="${y}" x2="${x1}" y2="${y}"/><line x1="${x0}" y1="${y - 5}" x2="${x0}" y2="${y + 5}"/><line x1="${x1}" y1="${y - 5}" x2="${x1}" y2="${y + 5}"/><text x="${(x0 + x1) / 2}" y="${y - 4}" text-anchor="middle">${t}</text></g>`;
}
function lvDimV(x, y0, y1, t) {
  const m = (y0 + y1) / 2;
  return `<g class="lvdim"><line x1="${x}" y1="${y0}" x2="${x}" y2="${y1}"/><line x1="${x - 5}" y1="${y0}" x2="${x + 5}" y2="${y0}"/><line x1="${x - 5}" y1="${y1}" x2="${x + 5}" y2="${y1}"/><text x="${x - 4}" y="${m}" text-anchor="middle" transform="rotate(-90 ${x - 4} ${m})">${t}</text></g>`;
}
/** One cut tile: the pieces it gives and what goes to waste. */
function sheetSvg(D, g, gi, sh) {
  const G = D.groups[gi];
  const k = Math.min(170 / Math.max(G.W, 1), 170 / Math.max(G.H, 1));
  const W = G.W * k + 16,
    H = G.H * k + 16;
  const T = ([x, y]) => [8 + x * k, 8 + (G.H - y) * k];
  let s = `<svg viewBox="0 0 ${W.toFixed(0)} ${H.toFixed(0)}" width="${W.toFixed(0)}" class="lvsvg">`;
  s += `<polygon points="${lvPts(G.src, T)}" fill="url(#lvHatch2)" stroke="#333" stroke-width="1"/>`;
  for (const it of sh.items) {
    const p = it.piece;
    const pc = D.pieces.find(q => q.grp === gi && q.no === p.no && !q.full);
    s += `<polygon class="lvp cut" data-no="${gi}:${esc(p.no)}" data-sh="${gi}:${esc(sh.n)}" points="${lvPts(it.poly, T)}" fill="${esc(g.col || D.col)}" stroke="#333" stroke-width=".8"/>`;
    const c = it.poly.reduce((a, v) => [a[0] + v[0] / it.poly.length, a[1] + v[1] / it.poly.length], [0, 0]);
    const [X, Y] = T(c);
    s += `<text class="lvno" data-no="${gi}:${esc(p.no)}" x="${X.toFixed(1)}" y="${(Y + 4).toFixed(1)}" font-size="11" text-anchor="middle">${esc(pc ? pc.lbl : String(p.no))}</text>`;
    if (pc && pc.w * k > 40 && pc.h * k > 22)
      s += `<text class="lvsz" x="${X.toFixed(1)}" y="${(Y + 14).toFixed(1)}" font-size="8" text-anchor="middle">${lvMm(pc.w)}×${lvMm(pc.h)}</text>`;
  }
  return s + '</svg>';
}
function cuttingHtml(D) {
  let h = `<svg width="0" height="0" style="position:absolute"><defs><pattern id="lvHatch2" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#fbe3e0"/><line x1="0" y1="0" x2="0" y2="6" stroke="#d9534f" stroke-width="1.4"/></pattern></defs></svg>`;
  D.groups.forEach((g, gi) => {
    if (g.label) h += `<h4 class="lvh4">${esc(g.label)}</h4>`;
    h += `<div class="lvcards">`;
    if (g.full)
      h += `<div class="lvcard full"><div class="lvct">Целые плитки</div><div class="lvbig">${esc(g.full)} шт</div><div class="hint">${lvMm(g.W)}×${lvMm(g.H)} — без резки</div></div>`;
    for (const sh of g.sheets) {
      const wa = sh.wasteA / 1e6;
      const waT = wa > 0 && wa < 0.01 ? wa.toFixed(3).replace('.', ',') : lvN2(wa);
      const nos = sh.items.map(it => {
        const pc = D.pieces.find(q => q.grp === gi && q.no === it.piece.no && !q.full);
        return pc ? pc.lbl : it.piece.no;
      });
      h += `<div class="lvcard" data-card="${gi}:${esc(sh.n)}"><div class="lvct">Плитка ${esc(g.pre || '')}${esc(sh.n)} · дет. ${nos.join(', ')}</div>${sheetSvg(D, g, gi, sh)}<div class="hint">в выброс ${waT} м² · ${((sh.wasteA / (sh.wasteA + sh.usedA || 1)) * 100).toFixed(0)} %${sh.items.some(it => it.rot) ? ' · деталь повёрнута' : ''}</div></div>`;
    }
    h += '</div>';
  });
  return h;
}
function tableHtml(D) {
  const rows = D.pieces
    .filter(p => !p.full)
    .map(
      p =>
        `<tr data-no="${esc(p.grp)}:${esc(p.no)}"><td><b>${esc(p.lbl)}</b></td><td>${lvMm(p.w)}×${lvMm(p.h)}</td><td>${(D.groups[p.grp] || {}).pre || ''}${esc(p.sheet)}</td><td>${esc(p.rot ? 'повёрнута ' + p.rot + '°' : 'на месте')}</td><td>${[
          ...(p.mit && p.mit.length
            ? ['запил 45°: ' + p.mit.map(s => ({ l: 'слева', r: 'справа', t: 'сверху', b: 'снизу' })[s]).join(', ')]
            : []),
          ...(p.slope ? ['подрезка под уклон'] : [])
        ].join('; ')}</td></tr>`
    );
  return `<table class="lvtbl"><thead><tr><th>Деталь</th><th>Размер, мм</th><th>Из плитки</th><th>Положение</th><th>Обработка</th></tr></thead><tbody>${rows.join('')}</tbody></table>`;
}

/* ---------- the window ---------- */
function openLayoutView(kind, id, i = 0) {
  LYV.kind = kind;
  LYV.id = +id;
  LYV.i = +i || 0;
  LYV.hl = null;
  LYV.pick = false;
  let d = document.getElementById('lvdlg');
  if (!d) {
    // the three main buttons in the header, «Авто» in «⋮»; the switch of the cutting mode is a bar above the page
    const w = openWindow({
      id: 'lvdlg',
      title: 'Раскладка',
      size: 'xl',
      over: true,
      cls: 'lvwin',
      closeId: 'lvClose',
      actions: [
        { n: 'Печать / PDF', id: 'lvPrint', pri: true, a: printLayout },
        {
          n: 'Начало в схеме',
          id: 'lvPick',
          title: 'Щёлкните на схеме — привязка к углам, серединам сторон, проёмам и трапам',
          a: () => {
            LYV.pick = !LYV.pick;
            renderLayoutView();
          }
        },
        {
          n: 'Начало на плане',
          id: 'lvPlan',
          title: 'Указать точку начала на плане с привязками',
          a: wn => {
            wn.close();
            startCmd('layorg', mkLayOrg({ kind: LYV.kind, id: LYV.id, i: LYV.i, back: true }));
          }
        },
        { n: 'Авто', id: 'lvAuto', title: 'Вернуть автоматический выбор начала', a: () => setLayoutCfg({ auto: true }) }
      ],
      body: `<div class="lv-bar"><div class="seg" id="lvMode"><button class="btn" data-m="factory" title="Видимые кромки деталей — только заводские: деталь берётся из плитки на своём месте, две детали из одной плитки — только с противоположных краёв">Заводские кромки</button><button class="btn" data-m="reuse" title="Мастер обрабатывает торцы: годные обрезки идут на другие детали">Обрезки в дело</button></div></div><div id="lvBody" class="lvbody"></div>`
    });
    d = w.el;
    w.el.querySelector('.win-sub').id = 'lvTitle';
    d.querySelectorAll('#lvMode [data-m]').forEach(b => (b.onclick = () => setLayoutCfg({ reuse: b.dataset.m })));
    d.querySelector('#lvBody').addEventListener('click', onBodyClick);
  }
  d.hidden = false;
  renderLayoutView();
}
function renderLayoutView() {
  const D = layoutData();
  const body = document.getElementById('lvBody');
  if (!D || !body) return;
  document.getElementById('lvTitle').textContent = D.title;
  document.querySelectorAll('#lvMode [data-m]').forEach(b => b.classList.toggle('pri', b.dataset.m === D.reuse));
  document.getElementById('lvPick').classList.toggle('pri', LYV.pick);
  body.innerHTML = `<div class="lvtop"><section><h4 class="lvh4">Контур</h4><div class="lvscroll">${outlineSvg(D)}</div></section><section class="lvst"><h4 class="lvh4">Расход</h4><dl>${D.stats
    .map(([a, b]) => `<dt>${esc(a)}</dt><dd>${b}</dd>`)
    .join(
      ''
    )}</dl><p class="hint">${D.reuse === 'reuse' ? 'Раскрой с использованием обрезков: мастер обрабатывает торцы.' : 'Раскрой только с заводскими кромками к швам.'} Щёлкните деталь — подсветится она и плитка, из которой она вырезана. Заштриховано — уходит в выброс.</p></section></div>
  <section><h4 class="lvh4">Схема раскладки${LYV.pick ? ' — щёлкните точку начала' : ''}</h4><div class="lvscroll">${schemeSvg(D)}</div><div class="lvleg"><span><i class="lg full"></i>целая</span><span><i class="lg cut"></i>подрезка</span>${D.lines.mit.length ? '<span><i class="lg mit"></i>запил 45°</span>' : ''}${D.lines.slope.length ? '<span><i class="lg slope"></i>линия уклона</span>' : ''}<span><i class="lg org"></i>начало раскладки</span></div></section>
  <section><h4 class="lvh4">Раскрой плиток</h4>${cuttingHtml(D)}</section>
  <section><h4 class="lvh4">Детали</h4>${tableHtml(D)}</section>`;
  if (LYV.hl) lvHighlight(LYV.hl);
}
function lvHighlight(key) {
  LYV.hl = key;
  const body = document.getElementById('lvBody');
  if (!body) return;
  body.querySelectorAll('.hl,.hlsh').forEach(el => el.classList.remove('hl', 'hlsh'));
  if (!key) return;
  const el = body.querySelector(`.lvp[data-no="${key}"]`);
  const sh = el && el.dataset.sh;
  if (sh) body.querySelectorAll(`.lvp[data-sh="${sh}"]`).forEach(x => x.classList.add('hlsh'));
  body.querySelectorAll(`[data-no="${key}"]`).forEach(x => x.classList.add('hl'));
  const card = sh && body.querySelector(`[data-card="${sh}"]`);
  if (card) card.classList.add('hl');
  return card;
}
function onBodyClick(ev) {
  if (LYV.pick) {
    const svg = ev.target.closest && ev.target.closest('#lvScheme');
    if (svg) {
      pickInScheme(svg, ev);
      return;
    }
  }
  const t = ev.target.closest && ev.target.closest('[data-no]');
  if (!t) return;
  const key = t.dataset.no;
  const fromCard = !!t.closest('.lvcard');
  const card = lvHighlight(LYV.hl === key ? null : key);
  const body = document.getElementById('lvBody');
  if (fromCard) {
    const p = body.querySelector(`#lvScheme [data-no="${key}"]`);
    if (p && p.scrollIntoView) p.scrollIntoView({ block: 'center', inline: 'center', behavior: scrollMode() });
  } else if (card && card.scrollIntoView) card.scrollIntoView({ block: 'nearest', behavior: scrollMode() });
}
function pickInScheme(svg, ev) {
  const r = svg.getBoundingClientRect(),
    vb = svg.viewBox.baseVal;
  const sx = ((ev.clientX - r.left) / r.width) * vb.width,
    sy = ((ev.clientY - r.top) / r.height) * vb.height;
  const { B, k, ox, oy } = LYV.T;
  let x = B.x0 + (sx - ox) / k,
    y = B.y1 - (sy - oy) / k;
  // snap within 12 px of the drawing
  const D = layoutData();
  let best = null,
    bd = 12 / k;
  for (const p of D.snaps) {
    const d = Math.hypot(p[0] - x, p[1] - y);
    if (d < bd) {
      bd = d;
      best = p;
    }
  }
  if (best) [x, y] = best;
  LYV.pick = false;
  setLayoutCfg({ pt: [Math.round(x), Math.round(y)] });
  log(`Начало раскладки: ${best ? 'привязка, ' : ''}${lvMm(x)} / ${lvMm(y)}`);
}
/** Changes the layout settings of the zone being viewed. */
function setLayoutCfg(o) {
  const tgt = lvTarget(LYV);
  if (!tgt) return;
  pushUndo();
  lvApply(tgt, o);
  changed();
  renderLayoutView();
}
function lvTarget(t) {
  if (t.kind === 'wall') {
    const w = byId(t.id),
      z = w && (w.zones || [])[t.i];
    return z ? { kind: 'wall', w, z } : null;
  }
  const z = byId(t.id);
  return z ? { kind: 'floor', z } : null;
}
function lvApply(T, o) {
  if (T.kind === 'wall') {
    const z = T.z;
    z.tile = Object.assign(tileCfg(z), z.tile || {});
    if (o.reuse) z.tile.reuse = o.reuse;
    if (o.auto) {
      z.tile.ax = 'auto';
      z.tile.ay = 'bottom';
    }
    if (o.pt) {
      z.tile.ax = 'pt';
      z.tile.px = Math.round(o.pt[0] * 10) / 10;
      if (o.pt[1] != null) {
        z.tile.ay = 'pt';
        z.tile.pz = Math.round(o.pt[1] * 10) / 10;
      }
    }
  } else {
    const z = T.z;
    z.cover = { ...coverCfg(z), ...(z.cover || {}) };
    if (o.reuse) z.cover.reuse = o.reuse;
    if (o.auto) {
      z.cover.org = 'center';
      z.cover.ox = 0;
      z.cover.oy = 0;
    }
    if (o.pt) {
      z.cover.org = 'pt';
      z.cover.px = Math.round(o.pt[0] * 10) / 10;
      z.cover.py = Math.round(o.pt[1] * 10) / 10;
      z.cover.ox = 0;
      z.cover.oy = 0;
    }
  }
}
function printLayout() {
  const body = document.getElementById('lvBody');
  if (!body) return;
  const html = `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>Раскладка</title><style>:root{--fg:#111;--muted:#555;--line:#ddd;--panel:#fff;--panel2:#f2f2f2;--canvas:#fff;--accent:#2563eb;--warn:#b26b00;--danger:#c0392b}${paperCss(/\.lv/)}body{font:12px system-ui,sans-serif;color:#111;background:#fff;margin:12mm}.lvbody{background:#fff;color:#111}@page{size:A3 landscape;margin:10mm}section{page-break-inside:avoid}</style></head><body><h2>${esc(document.getElementById('lvTitle').textContent)}</h2><div class="lvbody">${body.innerHTML}</div></body></html>`;
  let f = document.getElementById('lvPrintFrame');
  if (f) f.remove();
  f = document.createElement('iframe');
  f.id = 'lvPrintFrame';
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0';
  document.body.appendChild(f);
  f.srcdoc = html;
  f.onload = () => {
    try {
      f.contentWindow.focus();
      f.contentWindow.print();
    } catch (e) {
      log('Печать недоступна в этом окне', true);
    }
  };
}

/* ---------- the command: start of the layout on the plan ---------- */
/** Finds the tiled wall zone / floor zone under a plan point. */
function layoutAt(p) {
  const ws = wallSideAt(p);
  if (ws && ws.w.zones) {
    const i = ws.w.zones.findIndex(
      z => z.side === ws.side && (z.k === 'tile' || z.k === 'stone') && ws.t >= z.x0 - 50 && ws.t <= z.x1 + 50
    );
    if (i >= 0) return { kind: 'wall', id: ws.w.id, i };
  }
  const f = queryFirst('floorz', e => e.pts && inPoly(p, e.pts));
  if (f) return { kind: 'floor', id: f.id };
  return null;
}
function mkLayOrg(t0) {
  let T = t0 || null,
    stage = T ? 1 : 0,
    wallPt = null;
  return {
    name: 'layorg',
    prompt: () =>
      stage === 0
        ? 'Начало раскладки: щёлкните по зоне плитки на стене или по полу:'
        : stage === 1
          ? T.kind === 'wall'
            ? 'Точка начала на стене (привязки работают):'
            : 'Точка начала раскладки (привязки работают):'
          : `Высота точки начала от низа зоны, мм [Низ/Верх/Центр] <0>:`,
    onPoint(p) {
      if (stage === 0) {
        T = layoutAt(p);
        if (!T) {
          log('Здесь нет плиточной зоны стены или пола', true);
          return;
        }
        stage = 1;
        return;
      }
      if (stage === 1) {
        const tg = lvTarget(T);
        if (!tg) return 'end';
        if (T.kind === 'floor') {
          pushUndo();
          lvApply(tg, { pt: [p.x, p.y] });
          changed();
          log('Начало раскладки пола задано');
          return this.done();
        }
        const wi = wallInfo(tg.w);
        wallPt = Math.max(0, Math.min(wi.L, (p.x - tg.w.a.x) * wi.u.x + (p.y - tg.w.a.y) * wi.u.y));
        stage = 2;
        return;
      }
    },
    onInput(s) {
      if (stage !== 2) return false;
      const tg = lvTarget(T);
      const z = tg.z;
      let v = parseFloat(String(s).replace(',', '.'));
      if (kw(s, 'н', 'низ', 'b')) v = 0;
      else if (kw(s, 'в', 'верх', 't')) v = z.z1 - z.z0;
      else if (kw(s, 'ц', 'центр', 'c')) v = (z.z1 - z.z0) / 2;
      if (!isFinite(v)) {
        log('Введите высоту, мм', true);
        return true;
      }
      pushUndo();
      lvApply(tg, { pt: [wallPt, z.z0 + v] });
      changed();
      log(`Начало раскладки: ${lvMm(wallPt)} мм вдоль стены, ${lvMm(v)} мм от низа зоны`);
      return this.done();
    },
    onEnter() {
      if (stage === 2) return this.onInput('0');
      return 'end';
    },
    done() {
      if (T && T.back) setTimeout(() => openLayoutView(T.kind, T.id, T.i), 0);
      return 'end';
    }
  };
}

defineTools({
  layorg: {
    command: { t: 'НАЧАЛОРАСКЛАДКИ', m: () => mkLayOrg(null), a: ['layorg', 'началораскладки', 'начало раскладки'] },
    title: 'Начало раскладки плитки — точка на стене или на полу, с привязками · НАЧАЛОРАСКЛАДКИ',
    help: 'Начало раскладки: щёлкните по плиточной зоне стены или по полу, затем укажите точку (привязки работают). Для стены — ещё высота от низа зоны.'
  }
});

/**
 * Own texture of a tile face (the buttons of the panel of a tile zone / a floor covering): «add» picks a picture file and puts it into the
 * store of the project (S.x.pics, once per content) and into the list `pics` of the tile configuration — several pictures give a spread of
 * variants (one is picked per tile); «clear» empties the list. data-lay = «pic:<wall|floor>:<id>:<zone index>|clear».
 * @param {string} kind 'wall' | 'floor'
 * @param {string} id entity id
 * @param {string} i zone index of a wall, or 'clear' to drop the pictures
 */
function tilePicAction(kind, id, i) {
  const e = byId(+id);
  if (!e) return;
  const clear = i === 'clear' || String(i).endsWith('c');
  const zi = parseInt(i, 10) || 0;
  const cfg = () => {
    if (kind === 'floor') return (e.cover = { ...coverCfg(e), ...(e.cover || {}) });
    const z = (e.zones || [])[zi];
    return z ? (z.tile = Object.assign(tileCfg(z), z.tile || {})) : null;
  };
  if (clear) {
    const c = cfg();
    if (!c) return;
    pushUndo();
    c.pics = [];
    changed();
    return;
  }
  if (!uiHooks.picFromFile) return;
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = 'image/png,image/jpeg,image/webp,image/svg+xml';
  inp.multiple = true;
  inp.onchange = async () => {
    const c = cfg();
    if (!c) return;
    pushUndo();
    const pics = Array.isArray(c.pics) ? c.pics.slice() : [];
    for (const f of [...inp.files].slice(0, 6)) {
      const r = await uiHooks.picFromFile(f);
      if (!r.ok) log(r.msg);
      else if (!pics.includes(r.ref) && pics.length < 6) pics.push(r.ref);
    }
    c.pics = pics;
    changed();
  };
  inp.click();
}

/** Wires the module: the buttons «Раскладка детально» / «Начало…» in Properties. Called once by app/boot.js. */
export function initLayoutView() {
  try {
    document.addEventListener('click', ev => {
      const b = ev.target.closest && ev.target.closest('[data-lay]');
      if (!b) return;
      const [act, kind, id, i] = b.dataset.lay.split(':');
      if (act === 'pic') tilePicAction(kind, id, i);
      else if (act === 'view') openLayoutView(kind, id, i);
      else if (act === 'org') startCmd('layorg', mkLayOrg({ kind, id: +id, i: +i || 0 }));
    });
  } catch (e) {}
}
