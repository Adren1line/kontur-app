// Models «Interrupteur différentiel» as the RCD 2P (owner decision 2026-12-06, batch ek2): the kinds uzo, uzoA, uzoF (2 modules) are drawn by the model, the 4-pole RCD stays drawn by the program.
// The record, the choice by the kind, the width of 2 modules, no overlap, the stub, the specification / checks / wires / designations do not change, an old project.
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    await new Promise(r => setTimeout(r, 500));
    const ROOT = path.join(__dirname, '..', '..');
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    const load = id => {
      const x = baker.findModels(path.join(ROOT, 'models', 'src')).find(k => k.json.id === id);
      ok(x, 'no source of ' + id);
      libModelInject(id, kmbDecode(ab(baker.buildModel(x.dir, x.json).kmb)));
    };
    const draw = (k, x0 = 100, zr = 500, yM = -80) => {
      const mb = MB();
      module3D(mb, k, x0, MODL[k].w * 17.5, zr, yM, '#3a6fd8', MODL[k].n);
      const lo = [1e9, 1e9, 1e9],
        hi = [-1e9, -1e9, -1e9];
      let tris = 0;
      const tags = new Set();
      for (const m of mb.meshes()) {
        tags.add(m.tag);
        tris += (m.idx || m.index || m.pos).length / 3;
        for (let i = 0; i < m.pos.length; i += 3) for (let a = 0; a < 3; a++) (lo[a] = Math.min(lo[a], m.pos[i + a])), (hi[a] = Math.max(hi[a], m.pos[i + a]));
      }
      return { lo, hi, tris, tags: [...tags] };
    };
    const mk = (k, r) => ({ id: uid(), k, r: r ?? MODL[k].r, g: [], label: '' });
    const specRows = () =>
      specRowsPriced()
        .filter(r => /Щит/.test(r.sec))
        .map(r => [r.sec, r.name, r.q].join('|'))
        .join('\n');
    const snap = () => JSON.stringify([specRows(), panelChecks().map(c => [c.lvl || c.l || '', c.msg || c.m || c.t || c.title || c]), panelLayout().rowsL.map(R => R.items.map(i => [i.m.k, i.x, i.w])), autoWires(), panelDesignations().byMod.size]);
    const rec = libModelInfo('merlin-gerin-rcd-2p');
    ok(rec && rec.brand === 'Merlin Gerin' && rec.series === 'Multi 9' && rec.art === 'уточнить' && rec.meta.mod === 2, 'the record');
    ok(/DPN vigi/.test(rec.meta.note) && /УЗО/.test(rec.meta.note), 'the note of the owner decision: ' + rec.meta.note);
    for (const k of ['uzo', 'uzoA', 'uzoF']) {
      ok((dinModelOf(k) || {}).id === rec.id, k + ' is drawn by the RCD model');
      ok(MODL[k].w === 2, k + ' is 2 modules');
    }
    ok(!dinModelOf('uzo4') && MODL.uzo4.w === 4, 'the 4-pole RCD has no model');
    ok(dinModelOf('rcbo').id === 'merlin-gerin-rcbo-dpn-vigi', 'the RCBO stays on its own model');
    S.x.panel.box = 0;
    S.x.panel.mods = ['main2', 'uzo', 'mcb1', 'uzoF', 'mcb1', 'uzoA', 'uzo4', 'rcbo', 'mcb1'].map(k => mk(k));
    S.x.panel.mods.forEach((m, i) => (m.g = [i + 1]));
    const before = snap();
    ok(/УЗО 2P/.test(before) && /УЗО противопожарное/.test(before), 'the specification has the RCDs');
    // stub
    for (const k of ['uzo', 'uzoA', 'uzoF']) {
      const r = draw(k);
      near(r.hi[0] - r.lo[0], 35 - 0.2, 0.01, k + ' stub width 2 modules');
      near(r.hi[1], -10, 0.01, k + ' stub on the rail');
      ok(r.tris < 100, k + ' stub is a plain block: ' + r.tris);
    }
    ok(draw('uzo4').tris > 1500, 'the 4-pole RCD is drawn by the program');
    load(rec.id);
    for (const k of ['uzo', 'uzoA', 'uzoF']) {
      const r = draw(k);
      near(r.hi[0] - r.lo[0], 35 - 0.2, 0.3, k + ' fills 2 modules');
      ok(r.lo[0] >= 100 - 1e-6 && r.hi[0] <= 135 + 1e-6, k + ' inside its place');
      near(r.hi[1], -10 - rec.meta.rail.y, 0.05, k + ' feet on the rail (the groove floor on the flange faces, batch dr1)');
      ok(r.tris > 800 && r.tags.every(t => /^Аппарат щита: /.test(t)), k + ' is the model');
    }
    // the row: the RCDs and the neighbours do not overlap
    const L = panelLayout();
    for (const R of L.rowsL.filter(R => R.items.length)) {
      const sp = R.items.map(it => {
        const r = draw(it.m.k, L.x0 + it.x * 17.5, 0, 0);
        return [r.lo[0], r.hi[0], it.m.k];
      });
      for (let i = 1; i < sp.length; i++) ok(sp[i][0] >= sp[i - 1][1] - 1e-6, `no overlap ${sp[i - 1][2]} / ${sp[i][2]}`);
    }
    ok(snap() === before, 'the specification, the checks, the layout, the wires and the designations do not change');
    buildPanel();
    ok(panelMeshes({ z: 1700 }), 'an old project builds its panel with RCDs');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
