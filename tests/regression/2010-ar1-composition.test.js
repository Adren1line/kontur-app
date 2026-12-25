// ar1: the composition of walls and plasterboard ceilings in AR («Слои → Состав»): the presets are the ones of «Показ → Состав…», the panel offers
// them, the insulation goes away with the sheets; on a phone (meshState.lite) the profiles of the frame are drawn as their section at any distance
// (before: near-only parts were not built and the far box was hidden near — the frame disappeared).
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    window.__legacySample = false;
    await new Promise(r => setTimeout(r, 300));
    ok(catPreset('') === null && catPreset('all') === null, 'nothing to hide — null');
    ok(catPreset('nosheet').gkl === 'off' && catPreset('frame').gkl === 'off' && !('frame' in catPreset('nosheet')), 'presets');
    const h = layersPanel();
    ok(/data-comp="1"/.test(h) && /value="nosheet"/.test(h) && /value="frame"/.test(h) && /value="xray"/.test(h), 'the choice in the panel of layers');
    // a square section of four points: near + far on a computer, the section alone on a phone
    const v = new Float32Array([0, 0, 0, 0, 10, 0, 0, 10, 10, 0, 0, 10]);
    const keep = SRC.model;
    SRC.model = id =>
      id === 'x' ? { profile: { part: 'p', axis: 'x', loops: [[0, 1, 2, 3]] }, parts: { p: [{ v, i: [0, 1, 2, 0, 2, 3], col: '#999999', op: 1, tag: 'p' }] } } : keep(id);
    const lods = lite => {
      const was = meshState.lite;
      meshState.lite = lite;
      try {
        const mb = MB();
        ok(profileExtrude(mb, 'x', (s, a, b) => [s, a, b], 0, 1000, { tag: 'Стойка', far: true, flat: true }), 'built');
        return mb.meshes().map(m => m.lod || '');
      } finally {
        meshState.lite = was;
      }
    };
    ok(lods(false).sort().join() === 'f,n', 'a computer: near and far ' + lods(false));
    ok(lods(true).join() === '', 'a phone: one part for any distance ' + lods(true));
    ok(lods(true).length === 1, 'the part is there');
    SRC.model = keep;
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
