setTimeout(() => {
  try {
    window.__legacySample = false;
    S.ents.length = 0;
    documentState.docVer++;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    // an L-shaped room: the bands follow the inner corner too
    const pts = [P(0, 0), P(5000, 0), P(5000, 3000), P(3000, 3000), P(3000, 5000), P(0, 5000)];
    const z = addEnt({ type: 'floorz', pts, pre: 'stone', name: 'Холл', ffl: 0, layers: floorLayersOf('stone'), slope: { mode: 'none' }, layer: ensureLayer('Полы') });
    z.cover = { mat: 'stone', pat: 'cst', joint: 2, gap: 5, col: '#e6e1d6', col2: '#3a3c40', cst: { n: 2, b0w: 100, b0l: 600, b0c: '#3a3c40', b1w: 60, b1l: 300, b1c: '#c9b38a', corner: 'square', cc: '#202225', fpat: 'octa', fsize: '600x600', frot: true, ins: 100 } };
    changed();
    const c = coverCfg(z);
    ok(c.pat === 'cst' && c.cst.n === 2 && c.cst.frot === true, 'constructor settings');
    // the inset of the outline
    const ins = cstInset([[0, 0], [1000, 0], [1000, 1000], [0, 1000]], 100);
    ok(Math.abs(ins[0][0] - 100) < 1e-6 && Math.abs(ins[2][1] - 900) < 1e-6, 'inset ' + JSON.stringify(ins));
    const R = coverLayout(z);
    const kinds = new Set(R.pieces.map(p => p.lab));
    for (const k of ['бордюр 1', 'бордюр 2', 'угловой элемент бордюра 1', 'поле', 'вставка']) ok(kinds.has(k), 'piece kind ' + k + ' in ' + [...kinds].join(','));
    // 5 outer corners of the L: corner tiles of each band only there (the inner corner is mitred)
    const cn = R.pieces.filter(p => p.lab === 'угловой элемент бордюра 1').length;
    ok(cn === 5, 'corner tiles at the 5 outer corners: ' + cn);
    // every border tile lies in its band: the first band within 100 mm of the walls
    const dWall = q => {
      let m = 1e9;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i],
          b = pts[(i + 1) % pts.length];
        const dx = b.x - a.x,
          dy = b.y - a.y,
          L2 = dx * dx + dy * dy;
        const t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / L2));
        m = Math.min(m, Math.hypot(q.x - a.x - dx * t, q.y - a.y - dy * t));
      }
      return m;
    };
    // at the inner corner of the L the band goes round a square: its far vertex is 100·√2 from the corner
    const bad = R.pieces.filter(p => p.lab === 'бордюр 1' && !p.pts.every(q => dWall(q) > 4.5 && dWall(q) < 149));
    ok(!bad.length, 'band 1 at the walls: ' + bad.slice(0, 2).map(p => p.pts.map(q => Math.round(q.x) + ',' + Math.round(q.y)).join(' ')).join(' | '));
    ok(R.pieces.filter(p => p.lab === 'бордюр 2').every(p => p.pts.every(q => dWall(q) > 106 && dWall(q) < 238)), 'band 2 inside band 1 with the joint');
    ok(R.pieces.filter(p => p.lab === 'поле' || p.lab === 'вставка').every(p => p.pts.every(q => dWall(q) > 168)), 'field inside the border');
    // the expansion gap: nothing closer than 5 mm to the walls
    ok(R.pieces.every(p => p.pts.every(q => dWall(q) > 4.5)), 'gap at the walls');
    // the pieces cover the room: area of pieces + joints ≈ the room
    const A = Math.abs(polyArea(pts));
    ok(R.area > A * 0.93 && R.area < A * 1.0001, 'covered ' + (R.area / A).toFixed(3));
    // colours and the cutting by tile kind
    ok(R.pieces.some(p => p.col === '#c9b38a') && R.pieces.some(p => p.col === '#202225'), 'colours of the bands');
    ok((R.cutting || []).length >= 5, 'cutting groups by kind: ' + R.cutting.length);
    // the specification: every kind in pieces
    const rows = [];
    coverSpec(z, (s_, k, o, f) => {
      const r = { ...o, q: 0, ids: [] };
      f(r);
      rows.push(r);
    });
    ok(rows.some(r => /бордюр 1/.test(r.name) && r.u === 'шт' && r.q > 0), 'spec: band tiles');
    ok(rows.some(r => /вставка/.test(r.name) && r.u === 'шт'), 'spec: inserts');
    // the panel offers the bands and the field
    const html = coverPanel(z).map(g => g[2]).join('');
    ok(/Пояс 2: ширина/.test(html) && /Поле: рисунок/.test(html) && /Вставка, мм/.test(html), 'panel rows');
    // miter corners: no corner tiles; no bands: only the field; diagonal field
    z.cover.cst.corner = 'miter';
    documentState.docVer++;
    ok(!coverLayout(z).pieces.some(p => /угловой/.test(p.lab)), 'mitred corners');
    z.cover.cst.n = 0;
    z.cover.cst.fpat = 'diag';
    documentState.docVer++;
    const R2 = coverLayout(z);
    ok(R2.pieces.length && R2.pieces.every(p => p.lab === 'поле'), 'field only');
    ok(buildMeshOk(z), '3D');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
function buildMeshOk(z) {
  const g = build3(z);
  return !!g;
}
