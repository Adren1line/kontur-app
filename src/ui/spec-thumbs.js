/**
 * ui/spec-thumbs.js
 *
 * Miniatures of the specification rows: a row of a catalogue item (`asset`) or of a library model (`lib`) gets a 96×96 picture
 * rendered from the geometry of the model (the same renderer as the catalogue cards, makeThumb). The picture is cached by the
 * view of the specification. A model that is not loaded yet gives nothing now and is drawn on the next redraw.
 */
import { ASSETS, libModel, libModelInfo, libModelPut } from '../blocks/catalog/index.js';
import { specThumbProvider } from '../blocks/spec/index.js';
import { MB } from '../core/mesh.js';
import { makeThumb } from './catalog.js';

/** Edge of a miniature, pixels. */
const SIZE = 96;

/** A picture of a library model by its id: null while the geometry is not loaded. */
function libThumb(id) {
  if (!libModelInfo(id)) return null;
  const m = libModel(id);
  if (!m || !m.bbox) return null;
  const mb = MB();
  libModelPut(mb, m, Object.keys(m.parts), (x, y, z) => [x, y, z]);
  const b = m.bbox;
  return makeThumb(
    { meshes: mb.meshes(), bbox: { min: [b[0], b[1], b[2]], max: [b[3], b[4], b[5]] }, tris: m.tris || 0 },
    SIZE
  );
}

specThumbProvider(r => {
  if (r.asset) {
    const a = ASSETS.get(r.asset);
    return a && a.meshes && a.bbox ? makeThumb(a, SIZE) : null;
  }
  return r.lib ? libThumb(r.lib) : null;
});
