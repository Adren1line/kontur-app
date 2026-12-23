/**
 * blocks/plumbing/pipe-holder-models
 *
 * The holders of the PPR / PE pipes drawn by the library models (plumbing/pclip, built by tools/sc-clips.py from the owner's drawings): the single and the
 * double PP-R clip, a section of the comb with the bridges to its neighbours. pipe-holders.js decides where a holder stands and calls holderModelPut first;
 * while the file is not loaded (or the diameter has no model) it answers false and the drawn holder stays.
 * Item frame: x across the pipe (N), y along it, z from the base to the pipe; the origin on the base plane under the axis (a double — the middle of the pair).
 */
import { libModel, libModelPut, libModelReady, libModelsOf } from '../catalog/index.js';

/** The library record of a holder: kind — 'ppr' (single), 'ppr2' (double), 'pex' (a comb section); d — the diameter of the pipe; null — no model for it. */
function holderRec(kind, d) {
  return libModelsOf('plumbing', 'pclip').find(m => m.meta.kind === kind && m.meta.d === d) || null;
}
/** The key of the readiness of the models a pipe Ø d of the family ('ppr' | 'pex' | null) may be held by (a part of the 3D key of the pipe). */
export function holderModelsKey(family, d) {
  if (!family) return 0;
  return (family === 'ppr' ? ['ppr', 'ppr2'] : ['pex']).map(k => {
    const r = holderRec(k, d);
    return r && libModelReady(r.id) ? 1 : 0;
  });
}
/**
 * Puts the model of the holder h (pipe-holders.js pipeHolders: p, U, N, W, d, t; pitch of a double; wL / wR, first / last of a comb section).
 * A double at a pitch other than its own (the pair of an old project) gives or takes the difference in the post between the two bodies, so both pipes stay in
 * their seats; the bridges of a comb section reach the border with the neighbour.
 * @returns {boolean} false — the model is not ready, the caller draws the holder itself
 */
export function holderModelPut(mb, h) {
  const rec = holderRec(h.t === 'x' ? 'pex' : h.t === 'd' ? 'ppr2' : 'ppr', h.d);
  const m = rec && libModel(rec.id);
  if (!m) return false;
  const { p, U, N, W } = h,
    M = rec.meta,
    a = M.axis;
  // N, U and −W must make a right-handed frame: the model is turned round, never mirrored
  const det =
    -W[0] * (N[1] * U[2] - N[2] * U[1]) - W[1] * (N[2] * U[0] - N[0] * U[2]) - W[2] * (N[0] * U[1] - N[1] * U[0]);
  const s = det < 0 ? -1 : 1;
  const at = fx => (x, y, z) => {
    const X = fx ? fx(x) : x,
      Y = y * s,
      Z = a - z;
    return [
      p[0] + N[0] * X + U[0] * Y + W[0] * Z,
      p[1] + N[1] * X + U[1] * Y + W[1] * Z,
      p[2] + N[2] * X + U[2] * Y + W[2] * Z
    ];
  };
  let fx = null;
  if (h.t === 'd' && Math.abs(h.pitch - M.L1) > 0.05) {
    const g = (h.pitch - M.L1) / 2,
      k = (M.xi + g) / M.xi;
    fx = x => (Math.abs(x) >= M.xi ? x + Math.sign(x) * g : x * k);
  }
  libModelPut(mb, m, ['body', 'screw'], at(fx));
  if (h.t === 'x') {
    const x0 = M.sec / 2,
      L = M.P / 2 - x0;
    for (const [free, w, sg] of [
      [h.last, h.wR, 1],
      [h.first, h.wL, -1]
    ])
      if (!free && w > x0 + 0.05)
        libModelPut(
          mb,
          m,
          ['link'],
          at(x => sg * (x0 + ((x - x0) * (w - x0)) / L)),
          sg < 0
        );
  }
  return true;
}
