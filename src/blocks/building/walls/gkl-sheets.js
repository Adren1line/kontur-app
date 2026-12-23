/**
 * blocks/building/walls/gkl-sheets.js
 *
 * GKL sheet layout and stock packing for partitions and ceilings.
 */
import { STOCK_MAX, stdStock } from './profile-stock.js';

/* ---------- sheet layout (ГКЛ 1200 × L) — simplified, piece-based ---------- */
export const SH_LEN = [2000, 2500, 2700, 3000],
  SH_W = 1200,
  SH_T = 12.5;
export const sheetLen = H => SH_LEN.find(l => l >= H) || 3000;
/** The joints of a row of sheets (the first sheet is cut by `off`) nearer than 150 mm to an edge of an opening: how many. */
export function jointsAtOps(Wd, ops, off) {
  let v = 0;
  for (let x = SH_W - off; x < Wd - 1; x += SH_W)
    for (const o of ops) if (Math.abs(x - o.x0) < 150 || Math.abs(x - o.x1) < 150) v++;
  return v;
}
export function chooseOff(Wd, ops, base) {
  let best = base,
    bv = Infinity;
  for (let j = 0; j < 12; j++) {
    const off = (((base + j * 100) % SH_W) + SH_W) % SH_W;
    const v = jointsAtOps(Wd, ops, off);
    if (v < bv) {
      bv = v;
      best = off;
    }
    if (!v) break;
  }
  return { off: best, bad: bv };
}
export function surfPieces(Wd, Hh, ops, off, Ls, alt) {
  const cols = [];
  let x = -off;
  while (x < Wd - 1) {
    const x0 = Math.max(0, x),
      x1 = Math.min(Wd, x + SH_W);
    if (x1 - x0 > 1) cols.push([x0, x1]);
    x += SH_W;
  }
  const out = [];
  cols.forEach(([x0, x1], ci) => {
    const zs = [0];
    if (Hh > Ls) {
      const first = (ci + alt) % 2 === 0 ? Ls : Math.max(400, Hh - Ls);
      let z = first;
      while (z < Hh - 1) {
        zs.push(z);
        z += Ls;
      }
    }
    zs.push(Hh);
    for (let i = 0; i < zs.length - 1; i++) {
      const z0 = zs[i],
        z1 = zs[i + 1],
        A = (x1 - x0) * (z1 - z0);
      let cut = 0;
      for (const o of ops) {
        const ix = Math.max(0, Math.min(x1, o.x1) - Math.max(x0, o.x0)),
          iz = Math.max(0, Math.min(z1, o.z1) - Math.max(z0, o.z0));
        cut += ix * iz;
      }
      if (A - cut < A * 0.02) continue;
      out.push({ x0, x1, z0, z1, w: x1 - x0, h: z1 - z0, cut: cut > 1, ci });
    }
  });
  return out;
}
export function pack1D(lengths, stock) {
  const bins = [];
  for (const h of lengths.slice().sort((a, b) => b - a)) {
    if (h > stock) {
      bins.push(0);
      continue;
    }
    let i = bins.findIndex(r => r >= h);
    if (i < 0) {
      bins.push(stock - h);
    } else bins[i] -= h;
  }
  return bins.length;
}
export function packSheets(pieces, Ls) {
  let n = 0;
  const full = [],
    nar = [];
  for (const p of pieces) {
    if (p.w >= SH_W - 1 && p.h >= Ls - 1) {
      n++;
      continue;
    }
    if (p.w >= SH_W - 1) full.push(p.h);
    else nar.push(p);
  }
  n += pack1D(full, Ls);
  nar.sort((a, b) => b.h - a.h);
  const sb = [];
  for (const p of nar) {
    let ok = false;
    for (const s of sb) {
      for (const st of s.st)
        if (st.h >= p.h && st.w >= p.w) {
          st.w -= p.w;
          ok = true;
          break;
        }
      if (ok) break;
      if (s.hl >= p.h) {
        s.st.push({ h: p.h, w: SH_W - p.w });
        s.hl -= p.h;
        ok = true;
        break;
      }
    }
    if (!ok) sb.push({ st: [{ h: p.h, w: SH_W - p.w }], hl: Ls - p.h });
  }
  return n + sb.length;
}
/** Standard bar length for a stud of height h (STOCK_STD: 2750 / 3000 / 4000 / 4500); a taller wall takes the longest bar and is spliced (profile-stock.js barPlan). */
export function studStock(h) {
  return stdStock(h) || STOCK_MAX;
}

/* ---------- Knauf partition breakdown: frame + sheets per side/layer ---------- */
/** Mutable state of this module that other modules read or change. */
export const gklSheetsState = {
  gkCache: new Map(),
  gkVer: -1
};
