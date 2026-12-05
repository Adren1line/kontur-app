// Holders of water pipes by the material (owner 2026-12-05) in place of the dark generic clips: PPR — the clip supports of PP-R pipes (a double one only for a pair of
// equal pipes, singles for one, three and more), PEX — the comb holder (a strip of sections, one per pipe). Sizes of the table, the pitch of a new pipe in a row,
// the places (the modular clips of a bundle and the single clamps of a level run), the specification rows, other materials keep the generic clips.
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const ROOT = path.join(__dirname, '..', '..');
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const built = baker.buildAll();
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    const inject = () => {
      for (const m of built.models) libModelInject(m.id, kmbDecode(ab(m.rawBuf)));
    };
    const PPR = 'PPR PN20 армированный';
    const pipe = (d, pts, extra) =>
      addEnt({
        type: 'pipe',
        sys: 'hvs',
        d,
        mat: PPR,
        pts: pts.map(p => {
          const q = P(p[0], p[1]);
          if (p[2] != null) q.z = p[2];
          return q;
        }),
        z: 1000,
        layer: 'Водоснабжение',
        ins: 0,
        ...(extra || {})
      });
    const redo = () => {
      changed();
      documentState.docVer++;
    };
    const jobsOf = e => (fitSites().get(e.id) ? fitSites().get(e.id).own : []);
    const names = e => pipeFittings(e).map(f => f.name);
    const len = ps => ps.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - ps[i][0], p[1] - ps[i][1], p[2] - ps[i][2]), 0);
    const pts3 = (e, z) => e.pts.map(p => [p.x, p.y, z == null ? 1000 : z]);
    const near = (a, b, t) => Math.abs(a - b) <= (t || 0.5);
    S.ents.length = 0;
    redo();

    const PEX = 'PE-Xc (PEX) сшитый полиэтилен';
    const rows = e => holderRows(e);
    // --- 1. the tables
    ok(PPR_CLIP.single[20].L === 30 && PPR_CLIP.single[20].a === 18 && PPR_CLIP.double[20].L1 === 40 && PPR_CLIP.double[25].L === 80, 'the sizes of the picture');
    ok(holderKind({ mat: PPR }) === 'ppr' && holderKind({ mat: PEX }) === 'pex' && holderKind({ mat: 'Медь' }) === null && holderKind({ mat: 'Металлопластик PE-Al-PE' }) === null, 'families');
    // --- 2. a pair of PPR Ø20 at the pitch of the double clip: one double, owned by the first pipe
    let a1 = pipe(20, [[0, 0], [2000, 0]]),
      a2 = pipe(20, [[0, 40], [2000, 40]]);
    redo();
    let h1 = pipeHolders(a1),
      h2 = pipeHolders(a2);
    ok(h1.length > 1 && h1.every(h => h.t === 'd') && near(h1[0].pitch, 40) && near(h1[0].p[1], 20), 'doubles between the two axes: ' + JSON.stringify(h1[0]));
    ok(h2.filter(h => h.t !== 's' || h.single).length === h2.length && !h2.some(h => h.t === 'd'), 'the second pipe owns no double');
    ok(rows(a1).some(r => /двойная/.test(r.name) && r.q === h1.length) && !rows(a2).some(r => /двойная/.test(r.name)), 'rows of the pair: ' + JSON.stringify([rows(a1), rows(a2)]));
    // --- 3. three PPR pipes: singles for each
    const a3 = pipe(20, [[0, 70], [2000, 70]]);
    redo();
    for (const e of [a1, a2, a3]) {
      const h = pipeHolders(e).filter(x => !x.single);
      ok(h.length > 1 && h.every(x => x.t === 's'), 'singles in a row of three');
      ok(rows(e).some(r => /одинарная/.test(r.name)) && !rows(e).some(r => /двойная/.test(r.name)), 'single rows');
    }
    // --- 4. the pitch of a new pipe in a row: the pair at the double pitch, the third at the width of the single clip
    S.ents.length = 0;
    a1 = pipe(20, [[0, 0], [2000, 0]]);
    a2 = pipe(20, [[0, 22], [2000, 22]]);
    redo();
    ok(bundleSnap(a2) === 1 && near(a2.pts[0].y, 40, 0.01), 'the second PPR pipe goes to the pitch of the double clip: ' + a2.pts[0].y);
    const a4 = pipe(20, [[0, 55], [2000, 55]]);
    redo();
    ok(bundleSnap(a4) === 1 && near(a4.pts[0].y, 70, 0.01), 'the third goes at the width of a single clip: ' + a4.pts[0].y);
    // --- 5. a single PPR pipe on a level run above the floor: a single clip at every clamp place, the generic row is gone
    S.ents.length = 0;
    const s1 = pipe(25, [[0, 0], [3000, 0]]);
    redo();
    const hs = pipeHolders(s1);
    ok(hs.length === pipeClamps(s1).length && hs.every(h => h.t === 's' && h.single && h.W[2] === -1), 'a clip at every clamp of the run, the base down');
    ok(holderClampCount(s1) === hs.length, 'the generic clamps are taken');
    // a vertical run keeps the generic clamp
    const v1 = pipe(20, [[5000, 0, 300], [5000, 0, 2300]]);
    redo();
    ok(pipeHolders(v1).length === 0 && pipeClamps(v1).length > 0 && holderClampCount(v1) === 0, 'a vertical run: the generic clamps');
    // --- 6. PEX: a comb of four sections, the pitch of a new pipe, one section per pipe
    S.ents.length = 0;
    const px = [0, 24.5, 49, 73.5].map(y => pipe(16, [[0, y], [2000, y]], { mat: PEX, z: 20 }));
    redo();
    for (const e of px) {
      const h = pipeHolders(e);
      ok(h.length > 1 && h.every(x => x.t === 'x'), 'comb sections');
      ok(rows(e).length === 1 && /гребёнка/.test(rows(e)[0].name) && rows(e)[0].q === h.length, 'PEX rows');
    }
    const hx = pipeHolders(px[1])[0];
    ok(near(hx.wL, 12.25) && near(hx.wR, 12.25) && !hx.first && !hx.last && pipeHolders(px[0])[0].first, 'the sections fill the pitch, the ends are marked');
    const p5 = pipe(16, [[0, 95], [2000, 95]], { mat: PEX, z: 20 });
    redo();
    ok(bundleSnap(p5) === 1 && near(p5.pts[0].y, 98, 0.01), 'a new PEX pipe goes to the pitch of the comb (D + 8.5): ' + p5.pts[0].y);
    // --- 7. other materials keep the modular clips
    S.ents.length = 0;
    const m1 = pipe(16, [[0, 0], [2000, 0]], { mat: 'Металлопластик PE-Al-PE', z: 20 }),
      m2 = pipe(16, [[0, 22], [2000, 22]], { mat: 'Металлопластик PE-Al-PE', z: 20 });
    redo();
    ok(!pipeHolders(m1).length && pipeModuleClips(m1).mods.length > 1 && !holderRows(m2).length, 'metal-plastic: the modular clips');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
