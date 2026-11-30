// v59.48: the finish of a bath screen / podium — any wall finish with its tile layout, the hatch cut out, 45° mitres
// on the outer corners of the screen, specification by material
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    S.ents.length = 0;
    const wt = S.wtypes[0].id;
    S.ents.push({ type: 'wall', id: S.nextId++, a: P(0, 0), b: P(4000, 0), th: 200, h: 2700, z: 0, wt, layer: 'Стены' });
    changed();
    const pl = placeOnWall(P(1500, 380), 'wall');
    const e = { type: 'fix', kind: 'bath', id: S.nextId++, p: pl.p, rot: pl.rot, host: pl.host, z: 0, cfg: FIXK.bath.cfg(), layer: 'Сантехника' };
    S.ents.push(e);
    changed();
    const spec = () => {
      const rows = FIXK.bath.spec(e);
      return rows.map(r => r[1]).join(' | ');
    };
    // default: tiles 300×600 on the GKL screen
    const F = bathFinFaces(e);
    ok(F.length === 1 && F[0].L && F[0].L.pieces.length > 4, 'front face tiled: ' + (F[0] && F[0].L && F[0].L.pieces.length));
    ok(/Плитка 300×600 на щит ванны/.test(spec()), 'tile row: ' + spec());
    ok(!/м², +10%|Плитка на щит ванны \(\+10%\)/.test(spec()), 'old fixed row gone');
    // the hatch: no tiles behind its door
    FIXK.bath.action(e, 'bathHatch');
    changed();
    const h = S.ents.find(x => x.type === 'rhatch');
    ok(h && h.tileTh === bathFin(e.cfg).th, 'hatch door thickness = finish: ' + (h && h.tileTh));
    const F2 = bathFinFaces(e)[0];
    const hx0 = h.lx - h.w / 2 - F2.R.a,
      hx1 = h.lx + h.w / 2 - F2.R.a;
    ok(!F2.L.pieces.some(p => p.x0 < hx1 - 1 && p.x1 > hx0 + 1 && p.z0 < h.z + h.h - 1 && p.z1 > h.z + 1), 'no tiles in the hatch');
    // an open end: the side is tiled too, the outer corner gets a 45° mitre
    e.cfg.endR = false;
    changed();
    const F3 = bathFinFaces(e);
    ok(F3.length === 2 && F3.some(f => f.L.mitLen > 0), 'side face and mitre');
    ok(/Запил плитки под 45° на углах щита/.test(spec()), 'mitre in the spec');
    setPathX(e, 'cfg.sfin.tile.miter', 'off');
    ok(!bathFinFaces(e).some(f => f.L.mitLen > 0), 'mitre off');
    // format from the properties
    FIXK.bath.onSet(e, 'cfg.sfin.fmt', '200×400');
    ok(bathFinFaces(e)[0].L.W === 200 && bathFinFaces(e)[0].L.H === 400, 'format changed');
    // another material: paint on the screen
    e.cfg.sfin.k = 'paint';
    FIXK.bath.onSet(e, 'cfg.sfin.k', 'paint');
    ok(/Покраска на щит ванны/.test(spec()) && !/Плитка 200/.test(spec()), 'paint: ' + spec());
    ok(build3(e), '3D with paint');
    e.cfg.sfin.k = 'stone';
    FIXK.bath.onSet(e, 'cfg.sfin.k', 'stone');
    ok(/Керамогранит 600×1200 на щит ванны/.test(spec()), 'porcelain: ' + spec());
    // a podium with tiles
    e.cfg.inst = 'podium';
    e.cfg.sfin = { k: 'tile' };
    changed();
    ok(/Плитка 300×600 на обстройку ванны/.test(spec()), 'podium: ' + spec());
    ok(build3(e), '3D of the podium');
    // the panel has the finish fields
    const fl = FIXK.bath.panel(e).map(f => f[1]);
    ok(fl.includes('cfg.sfin.k') && fl.includes('cfg.sfin.fmt'), 'fields: ' + fl.join(','));
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
