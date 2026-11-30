import { esc, escNum } from '../uikit/dom.js';
import { camOf, soft3dGeo, soft3dPaint } from './soft3d.js';

/**
 * blocks/views/mf-iso
 *
 * The output graphic of a collector node on a sheet: an isometric picture of the node in the style of the manufacturers' assembly drawings (white
 * background, thin dark contours, the colours of the parts, no grid) with the callouts of the positions and the table of positions, as one SVG for an
 * inserted drawing of a sheet (src.k = 'mfiso'). Two variants: «Сборка» (the node as it stands) and «С выносом» (the meters, the leak-protection valves and
 * the controller are taken out to the left with thin lines to their places). The meshes come from plumbing (mfIsoModel); the picture is painted by the
 * z-buffer painter of soft3d.js into a PNG that is embedded in the SVG, the callouts and the table stay vector.
 */



/** Direction of the view (from the eye to the node): from the room, from the right and from above, X of the node goes to the left. */
const MFISO_DIR = [0.55, -0.78, -0.42];
/** Size of the drawing on the sheet, mm (the sheet A3: the frame 20 / 5 mm, the stamp below). */
const MFISO_DW = 375,
  MFISO_DH = 255;
/** Width of the table of positions, mm, and the title height. */
const MFISO_TW = 112,
  MFISO_TH = 11;
const MFISO_CACHE = new Map();
/** Hooks set by the shell: build(e, mode) — the model of the node (plumbing: mfIsoModel). */
export const mfIsoState = { build: null };
/** Marks a string that is ready markup (its pieces are escaped where it is built), for the HTML lint. */
const mfIsoMarkup = s => s;

/** A short hash of a string (the key of the picture cache). */
function mfIsoHash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}
/** Triangles of the parts as raw meshes of soft3d, the parts of the group `exp` shifted by the vector d in the world (the copies of the arrays). */
function mfIsoRaw(model, d) {
  const out = [];
  for (const p of model.parts) {
    // the line stays whole: a tube in the place of a part that is taken out
    if (p.exp && d && p.bridge) out.push({ m: p.bridge });
    for (const m of p.meshes) {
      if (!(p.exp && d)) {
        out.push({ m });
        continue;
      }
      const q = new Float32Array(m.pos.length);
      for (let i = 0; i < q.length; i += 3) {
        q[i] = m.pos[i] + d[0];
        q[i + 1] = m.pos[i + 1] + d[1];
        q[i + 2] = m.pos[i + 2] + d[2];
      }
      out.push({ m: { pos: q, color: m.color, op: m.op } });
    }
  }
  return out;
}
/** The screen box [x0, y0, x1, y1] (mm of the paper at the scale 1, from the target) of the meshes of the parts (a filter on the part), by the basis of the camera. */
function mfIsoBox(model, cam, d, only) {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const p of model.parts) {
    if (only && !only(p)) continue;
    const sh = p.exp && d;
    for (const m of p.meshes)
      for (let i = 0; i < m.pos.length; i += 3) {
        const x = m.pos[i] + (sh ? d[0] : 0),
          y = m.pos[i + 1] + (sh ? d[1] : 0),
          z = m.pos[i + 2] + (sh ? d[2] : 0);
        const a = x * cam.r[0] + y * cam.r[1] + z * cam.r[2],
          b = x * cam.u[0] + y * cam.u[1] + z * cam.u[2];
        if (a < x0) x0 = a;
        if (a > x1) x1 = a;
        if (b < y0) y0 = b;
        if (b > y1) y1 = b;
      }
  }
  return [x0, y0, x1, y1];
}
/** The anchor of the callout of a part (screen mm at the scale 1): a point of its surface nearest to the viewer, in the middle of the near third. */
function mfIsoAnchor(p, cam, d) {
  const pts = [];
  const sh = p.exp && d;
  for (const m of p.meshes)
    for (let i = 0; i + 8 < m.pos.length; i += 9) {
      const x = (m.pos[i] + m.pos[i + 3] + m.pos[i + 6]) / 3 + (sh ? d[0] : 0),
        y = (m.pos[i + 1] + m.pos[i + 4] + m.pos[i + 7]) / 3 + (sh ? d[1] : 0),
        z = (m.pos[i + 2] + m.pos[i + 5] + m.pos[i + 8]) / 3 + (sh ? d[2] : 0);
      pts.push([
        x * cam.r[0] + y * cam.r[1] + z * cam.r[2],
        x * cam.u[0] + y * cam.u[1] + z * cam.u[2],
        x * cam.f[0] + y * cam.f[1] + z * cam.f[2]
      ]);
    }
  if (!pts.length) return null;
  pts.sort((a, b) => a[2] - b[2]);
  const near = pts.slice(0, Math.max(3, Math.ceil(pts.length / 3)));
  const mx = near.reduce((a, q) => a + q[0], 0) / near.length,
    my = near.reduce((a, q) => a + q[1], 0) / near.length;
  let best = near[0],
    bd = Infinity;
  for (const q of near) {
    const dd = Math.hypot(q[0] - mx, q[1] - my);
    if (dd < bd) {
      bd = dd;
      best = q;
    }
  }
  return [best[0], best[1]];
}
/** The words of a text wrapped to lines of at most n characters. */
function mfIsoWrap(t, n) {
  const out = [];
  let cur = '';
  for (const w of String(t).split(/\s+/)) {
    if (cur && (cur + ' ' + w).length > n) {
      out.push(cur);
      cur = w;
    } else cur = cur ? cur + ' ' + w : w;
  }
  if (cur) out.push(cur);
  return out;
}
/** The bubbles of the callouts moved apart (anchors a: [{ x, y, ax, ay, no }] in mm of the picture box) and kept inside the box. */
function mfIsoBubbles(list, box, R) {
  const [bx0, by0, bx1, by1] = box;
  const cx = (bx0 + bx1) / 2,
    cy = (by0 + by1) / 2;
  for (const b of list) {
    let vx = b.ax - cx,
      vy = b.ay - cy;
    const l = Math.hypot(vx, vy) || 1;
    vx /= l;
    vy /= l;
    b.x = b.ax + vx * (R * 4);
    b.y = b.ay + vy * (R * 4);
  }
  for (let it = 0; it < 80; it++) {
    let moved = false;
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i],
          c = list[j];
        let dx = c.x - a.x,
          dy = c.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d < R * 2.6) {
          if (d < 1e-6) {
            dx = 1;
            dy = 0;
          }
          const k = (R * 2.6 - d) / 2 / (d || 1);
          a.x -= dx * k;
          a.y -= dy * k;
          c.x += dx * k;
          c.y += dy * k;
          moved = true;
        }
      }
    for (const b of list) {
      b.x = Math.min(bx1 - R, Math.max(bx0 + R, b.x));
      b.y = Math.min(by1 - R, Math.max(by0 + R, b.y));
    }
    if (!moved) break;
  }
}
/**
 * The drawing of a collector node (a node of version 2) as { svg, w, h } in mm, or null without the browser canvas. mode: 'asm' — the assembly, 'exp' — with the
 * parts taken out; the model of the node comes from mfIsoState.build (plumbing: mfIsoModel, set by the shell: the views block does not import plumbing). The result is cached by the node record and the mode.
 */
export function mfIsoDrawing(e, mode) {
  const build = mfIsoState.build;
  if (typeof document === 'undefined' || !build || !e || !e.cfg || e.cfg.v !== 2) return null;
  const mdl0 = mode === 'exp' ? 'exp' : 'asm';
  let key;
  try {
    key = mfIsoHash(JSON.stringify([e.id, e.cfg, mdl0]));
  } catch (err) {
    key = String(Math.random());
  }
  const hit = MFISO_CACHE.get(key);
  if (hit) return hit;
  const model = build(e, mdl0);
  if (!model.parts.length) return null;
  const DW = MFISO_DW,
    DH = MFISO_DH,
    TH = MFISO_TH;
  const cam0 = camOf({ dir: MFISO_DIR, tgt: [0, 0, 0], N: 1 });
  // a wide node (the usual one): the table goes under the picture in three columns and the parts taken out go over the node; a tall one: the table on the right, the parts to the left
  const b0 = mfIsoBox(model, cam0, null, p => !p.exp || !model.moved);
  const wide = (b0[2] - b0[0]) / Math.max(1, b0[3] - b0[1]) > 1.35;
  const tab = mfIsoTable(model.rows, wide ? 3 : 1, wide ? (DW - 16) / 3 : MFISO_TW, DH - TH - 18, wide);
  const AX = 0,
    AY = TH,
    AW = wide ? DW : DW - MFISO_TW - 8,
    AH = wide ? DH - TH - tab.h - 4 : DH - TH;
  let d = null;
  if (model.moved) {
    const rest = mfIsoBox(model, cam0, null, p => !p.exp);
    const grp = mfIsoBox(model, cam0, null, p => p.exp);
    const gap = Math.max(50, (rest[2] - rest[0]) * 0.06);
    const dx = wide ? 0 : rest[0] - gap - grp[2],
      dy = wide ? rest[3] + gap - grp[1] : 0;
    d = [cam0.r[0] * dx + cam0.u[0] * dy, cam0.r[1] * dx + cam0.u[1] * dy, cam0.r[2] * dx + cam0.u[2] * dy];
  }
  const bb = mfIsoBox(model, cam0, d, null);
  const wmm = bb[2] - bb[0],
    hmm = bb[3] - bb[1];
  const N = Math.max(wmm / (AW * 0.92), hmm / (AH * 0.92), 0.01);
  const ctrX = (bb[0] + bb[2]) / 2,
    ctrY = (bb[1] + bb[3]) / 2;
  const tgt = [
    cam0.r[0] * ctrX + cam0.u[0] * ctrY,
    cam0.r[1] * ctrX + cam0.u[1] * ctrY,
    cam0.r[2] * ctrX + cam0.u[2] * ctrY
  ];
  const cam = camOf({ dir: MFISO_DIR, tgt, N });
  const G = soft3dGeo({ parts: mfIsoRaw(model, d), pkey: key });
  // the picture of the model: 8 px per mm of the drawing
  const k = 8;
  const cv = document.createElement('canvas');
  cv.width = Math.round(AW * k);
  cv.height = Math.round(AH * k);
  const c2 = cv.getContext('2d');
  c2.fillStyle = '#ffffff';
  c2.fillRect(0, 0, cv.width, cv.height);
  soft3dPaint(c2, G, cam, { k, w: AW, h: AH, style: 'color' });
  const png = cv.toDataURL('image/png');
  // callouts: one per position (the first part of the name); the parts taken out always get their own
  const X = a => AX + AW / 2 + (a - ctrX) / N,
    Y = b => AY + AH / 2 - (b - ctrY) / N;
  const byId = new Map(model.parts.map(p => [p.id, p]));
  const bub = [];
  for (const r of model.rows) {
    const ids = r.ids.filter((id, i) => i === 0 || (byId.get(id).exp && r.ids.length <= 3));
    for (const id of ids) {
      const a = mfIsoAnchor(byId.get(id), cam0, d);
      if (a) bub.push({ no: r.no, ax: X(a[0]), ay: Y(a[1]) });
    }
  }
  const R = 3.3;
  mfIsoBubbles(bub, [AX + 2, AY + 2, AX + AW - 2, AY + AH - 2], R);
  let svg = '';
  for (const b of bub) {
    const l = Math.hypot(b.ax - b.x, b.ay - b.y) || 1;
    const sx = b.x + ((b.ax - b.x) / l) * R,
      sy = b.y + ((b.ay - b.y) / l) * R;
    svg += `<line x1="${sx.toFixed(2)}" y1="${sy.toFixed(2)}" x2="${b.ax.toFixed(2)}" y2="${b.ay.toFixed(2)}" stroke="#222" stroke-width="0.25"/><circle cx="${b.ax.toFixed(2)}" cy="${b.ay.toFixed(2)}" r="0.7" fill="#222"/>`;
  }
  for (const b of bub)
    svg += `<circle cx="${b.x.toFixed(2)}" cy="${b.y.toFixed(2)}" r="${escNum(R)}" fill="#fff" stroke="#222" stroke-width="0.35"/><text x="${b.x.toFixed(2)}" y="${(b.y + 1.2).toFixed(2)}" font-size="3.4" font-weight="700" text-anchor="middle" fill="#111">${esc(b.no)}</text>`;
  // the thin lines from the places of the taken-out parts to their new places
  if (d)
    for (const p of model.parts) {
      if (!p.exp) continue;
      const a0 = mfIsoAnchor({ ...p, exp: false }, cam0, null),
        a1 = mfIsoAnchor(p, cam0, d);
      if (a0 && a1)
        svg += `<line x1="${X(a0[0]).toFixed(2)}" y1="${Y(a0[1]).toFixed(2)}" x2="${X(a1[0]).toFixed(2)}" y2="${Y(a1[1]).toFixed(2)}" stroke="#7a838c" stroke-width="0.2" stroke-dasharray="1.6 1.2"/>`;
    }
  svg += tab.svg(wide ? 4 : DW - MFISO_TW, wide ? DH - tab.h : TH);
  const what =
    mdl0 === 'exp' && model.moved
      ? `Изометрия, с выносом: ${[...new Set(model.parts.filter(p => p.exp).map(p => p.name.replace(/\s+\d.*$/, '').toLowerCase()))].slice(0, 4).join(', ')} показаны отдельно; остальной узел — как в сборке`
      : 'Изометрия, общий вид (сборка)';
  const head = `<text x="0" y="6" font-size="5" font-weight="700" fill="#111">${esc(model.title)}</text><text x="0" y="10.2" font-size="3.2" fill="#555">${esc(what)}</text>`;
  const out = {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${escNum(DW)} ${escNum(DH)}" width="${escNum(DW)}" height="${escNum(DH)}" font-family="Arial, Helvetica, sans-serif">${mfIsoMarkup(head)}<image x="${escNum(AX)}" y="${escNum(AY)}" width="${escNum(AW)}" height="${escNum(AH)}" href="${esc(png)}" xlink:href="${esc(png)}"/>${mfIsoMarkup(svg)}</svg>`,
    w: DW,
    h: DH,
    rows: model.rows,
    moved: model.moved
  };
  if (MFISO_CACHE.size > 6) MFISO_CACHE.clear();
  MFISO_CACHE.set(key, out);
  return out;
}
/**
 * The table of positions in `cols` columns of the width cw mm (the rows go down the columns): { h (height, mm), svg(x, y) (the markup at the corner x, y) }. The row height
 * shrinks to fit maxH; the names are wrapped.
 */
function mfIsoTable(rows, cols, cw, maxH, wide) {
  const per = Math.ceil(rows.length / cols);
  const chars = Math.max(24, Math.floor((cw - 26) / 1.75));
  const cells = rows.map(r => ({ r, lines: mfIsoWrap(r.name, chars) }));
  const colsOf = Array.from({ length: cols }, (_, i) => cells.slice(i * per, (i + 1) * per));
  const nl = Math.max(...colsOf.map(c => c.reduce((a, x) => a + x.lines.length, 0)), 1);
  const lh = Math.min(4.6, Math.max(3.1, (maxH - 15) / (nl + 0.4)));
  const fs = Math.min(3.2, lh * 0.72);
  const h = 14.5 + nl * lh + 2;
  return {
    h: Math.min(h, maxH),
    svg(x, y) {
      let o = `<text x="${escNum(x)}" y="${escNum(y + 3)}" font-size="3.6" font-weight="700" fill="#111">Позиции</text>`;
      colsOf.forEach((col, ci) => {
        const cx = x + ci * (cw + (wide ? 4 : 0));
        o += `<line x1="${escNum(cx)}" y1="${escNum(y + 9)}" x2="${escNum(cx + cw)}" y2="${escNum(y + 9)}" stroke="#222" stroke-width="0.35"/>`;
        o += `<text x="${escNum(cx + 1)}" y="${escNum(y + 8)}" font-size="${escNum(fs)}" fill="#555">Поз.</text><text x="${escNum(cx + 11)}" y="${escNum(y + 8)}" font-size="${escNum(fs)}" fill="#555">Наименование</text><text x="${cx + cw - 1}" y="${escNum(y + 8)}" font-size="${escNum(fs)}" fill="#555" text-anchor="end">Кол.</text>`;
        let ty = y + 9;
        for (const { r, lines } of col) {
          ty += lh;
          o += `<text x="${escNum(cx + 1)}" y="${ty.toFixed(2)}" font-size="${escNum(fs)}" font-weight="700" fill="#111">${esc(r.no)}</text>`;
          lines.forEach((t, i) => {
            o += `<text x="${escNum(cx + 11)}" y="${(ty + i * lh).toFixed(2)}" font-size="${escNum(fs)}" fill="#111">${esc(t)}</text>`;
          });
          o += `<text x="${cx + cw - 1}" y="${ty.toFixed(2)}" font-size="${escNum(fs)}" fill="#111" text-anchor="end">${esc(r.qty)}</text>`;
          ty += (lines.length - 1) * lh;
          o += `<line x1="${escNum(cx)}" y1="${(ty + lh * 0.35).toFixed(2)}" x2="${escNum(cx + cw)}" y2="${(ty + lh * 0.35).toFixed(2)}" stroke="#bbb" stroke-width="0.15"/>`;
        }
      });
      return o;
    }
  };
}

