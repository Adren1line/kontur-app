import { assetSanitize } from '../../core/doc-sanitize.js';

/**
 * io/asset-intake.js
 *
 * Models and attached files that come with a project file (.kontur, .json): they are checked (assetSanitize) and become
 * models of the project only — not the catalogue: inCatalog from the file is ignored, an element of the catalogue or of
 * the program with the same id is never replaced (the incoming model gets a new id and the project's references follow it).
 */


/** A cheap signature of a model to tell the same model from a different one with the same id. */
function assetSig(a) {
  const m = a.meshes || [];
  return [a.name, a.kind, a.tris, a.size, m.length, m.reduce((s, x) => s + ((x.pos && x.pos.length) || 0), 0)].join(
    '|'
  );
}
/**
 * Takes the models of a project file (already unpacked; ASSETS — the models in the browser, a Map by id): returns { assets — to add, remap — old id → new id }.
 * Invalid models are dropped; same id and same model as in the browser — the browser's copy stays and is used.
 */
export function projectAssetsIn(list, ASSETS) {
  const assets = [],
    remap = {};
  for (const a0 of list || []) {
    const a = assetSanitize(a0);
    if (!a) continue;
    a.inCatalog = false;
    delete a.builtin;
    const old = ASSETS.get(a.id);
    if (old) {
      if (!old.builtin && assetSig(old) === assetSig(a)) continue;
      let n = 1,
        id;
      do id = a.id + '~p' + n++;
      while (ASSETS.has(id));
      remap[a.id] = id;
      a.id = id;
    }
    assets.push(a);
  }
  return { assets, remap };
}
/** Points the elements of a parsed project (all levels) at the renamed models and files of projectAssetsIn. */
export function projectRemapAssets(proj, remap) {
  if (!proj || !remap || !Object.keys(remap).length) return proj;
  const fix = e => {
    if (!e || typeof e !== 'object') return;
    if (typeof e.asset === 'string' && remap[e.asset]) e.asset = remap[e.asset];
    for (const f of (e.meta && Array.isArray(e.meta.files) && e.meta.files) || [])
      if (f && remap[f.id]) f.id = remap[f.id];
  };
  (proj.ents || []).forEach(fix);
  const lv = proj.x && proj.x.lv && proj.x.lv.ents;
  if (lv && typeof lv === 'object') for (const k of Object.keys(lv)) if (Array.isArray(lv[k])) lv[k].forEach(fix);
  return proj;
}

