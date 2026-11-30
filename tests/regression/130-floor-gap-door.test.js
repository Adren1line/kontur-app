setTimeout(() => {
  try {
    window.__legacySample = false;
    S.ents.length = 0;
    documentState.docVer++;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const w = addEnt({ type: 'wall', a: P(0, 0), b: P(4000, 0), th: 120, h: 2700, z: 0, wt: S.curWt, layer: 'Стены' });
    addEnt({ type: 'door', host: w.id, t: 2000, w: 900, h: 2100, cfg: defDoorCfg(), layer: 'Двери' });
    // the zone drawn into the wall (to its axis): it already covers the opening
    const z = addEnt({ type: 'floorz', pts: [P(0, -60), P(4000, -60), P(4000, 3000), P(0, 3000)], pre: 'stone', name: 'А', ffl: 0, layers: floorLayersOf('stone'), slope: { mode: 'none' }, layer: ensureLayer('Полы') });
    z.cover = { mat: 'stone', pat: 'grid', size: '600x600', gap: 0, joint: 2 };
    changed();
    const R = coverLayout(z);
    const A = Math.abs(polyArea(z.pts));
    ok(R.area <= A * 1.001, 'no tile laid twice in the opening: ' + (R.area / A).toFixed(4));
    // the gap at the walls shrinks the layout
    const z2 = addEnt({ type: 'floorz', pts: [P(0, 4000), P(3000, 4000), P(3000, 7000), P(0, 7000)], pre: 'stone', name: 'Б', ffl: 0, layers: floorLayersOf('stone'), slope: { mode: 'none' }, layer: ensureLayer('Полы') });
    z2.cover = { mat: 'stone', pat: 'grid', size: '600x600', gap: 10, joint: 0 };
    changed();
    const R2 = coverLayout(z2);
    ok(Math.abs(R2.area - 2980 * 2980) < 2, 'gap 10 mm: covered ' + R2.area);
    ok(R2.pieces.every(p => p.pts.every(q => q.x > 9.9 && q.x < 2990.1 && q.y > 4009.9 && q.y < 6990.1)), 'pieces keep the gap');
    // the cut count says how many details the scheme numbers when a tile gives several
    const st = coverStats(z2);
    ok(st.cutPieces === R2.pieces.filter(p => !p.full).length, 'cut details counted');
    ok(/подрезанных/.test(coverPanel(z2)[0][2]), 'panel line');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
