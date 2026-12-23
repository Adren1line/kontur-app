// The solver of the sketched routes (assembly/asm-route.js) on 72 hand-drawn sketches of the demo «modern» (tests/sk1-sketches.js: a fixed seed, the vertices shaken by up to 150 mm):
// both ends stand in their ports (≤ 1 mm, ≤ 1,5°), the joints are of the series, the slope is not under 1/D, no intersections, the second run gives the same; the reason of every
// line that was not assembled is checked by a calculation of its own. The table goes to the output.
// @timeout 900
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    eval(require('fs').readFileSync('sk1-sketches.js', 'utf8') + ';globalThis.sk1Run=sk1Run');
    window.__legacySample = false;
    sample('modern');
    documentState.docVer++;
    const t = globalThis.sk1Run('modern', 72, 6000);
    ok(t.sketches >= 60, 'sketches: ' + t.sketches);
    ok(t.errors === 0, 'errors of the assembled lines: ' + t.errors);
    ok(t.repeat === 0, 'the second run differs: ' + t.repeat);
    ok(t.no === 0, 'reasons not confirmed: ' + t.no);
    ok(t.built / t.lines >= 0.9, 'assembled lines: ' + t.built + ' of ' + t.lines);
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
  process.exit();
}, 0);
