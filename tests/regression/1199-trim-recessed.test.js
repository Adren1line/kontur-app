// tm1 stage 1: a recessed (встраиваемый) plinth / profile — the groove in the finish of the wall: a niche in the build-up of a GKL wall (the sheets are cut),
// the finish of the zone ends on the profile (faceCut → sideObstacles), the plan shows the groove, the rows «— встраиваемый» of the specification (corners inner / outer,
// end caps, connectors) and of the ведомость fin-trims; an overlay plinth stays as it was.
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    sample('villa');
    // a wall of a GKL system (Knauf) long enough for two bars
    const w = S.ents.find(
      e => e.type === 'wall' && !arcOf(e) && typeOf(e) && typeOf(e).kind === 'knauf' && wallInfo(e).L > 3200
    );
    ok(w, 'a long GKL wall in the villa');
    const sd = 1;
    // a decorative plaster zone on the side (the finish 3 mm thick: the section of the hidden plinth goes deeper than that)
    w.zones = [{ id: 'zt', side: sd, k: 'plaster', x0: 0, x1: 1e6, z0: 0, z1: 2000, mount: 'surface', joint: 'none' }];
    documentState.docVer++;
    const z = w.zones[0];
    const area = rs => rs.reduce((a, r) => a + (r.x1 - r.x0) * (r.z1 - r.z0), 0);
    const sheetArea = () => {
      documentState.docVer++;
      const G = gklWall(w);
      let a = 0;
      for (const s of G.sides) for (const ly of s.layers) for (const p of ly.pieces) if (p.cut) a++;
      return a;
    };
    const A0 = area(zoneRects(w, z)),
      SA0 = sheetArea(),
      N0 = wallNiches(w).length;
    ok(A0 > 1e6, 'the zone has an area: ' + A0);
    // an overlay plinth: nothing is cut
    const tpl = { type: 'trim', kind: 'hplinth', prof: 'tr_hplinth', zone: 'floor', z: 0, side: 'L', closed: false, color: '#c3c8ce' };
    const made = trimWallAdd('hplinth', w, sd, { ...tpl });
    ok(made.length >= 1, 'a plinth along the wall');
    const E = made.map(m => S.ents.find(x => x.id === (m.id || m)) || m);
    documentState.docVer++;
    ok(!E[0].rec && !trimRecess(E[0]), 'not recessed by default');
    ok(wallNiches(w).length === N0, 'overlay: no niche');
    ok(Math.abs(area(zoneRects(w, z)) - A0) < 1, 'overlay: the finish is whole');
    ok(Math.abs(sheetArea() - SA0) < 1, 'overlay: the sheets are whole');
    const spec0 = specRowsPriced({ thumbs: false }).filter(r => /Скрытый плинтус/.test(r.name));
    ok(spec0.length >= 1 && spec0.every(r => !/встраиваемый/.test(r.name)), 'overlay: the rows are the old ones: ' + spec0.map(r => r.name));
    ok(!validate().some(i => /Встраиваемый профиль/.test(i.msg)), 'overlay: no checks of a recessed profile');
    const planBefore = JSON.stringify(XT.trim.prims(E[0]));

    // recessed
    for (const e of E) e.rec = true;
    documentState.docVer++;
    const R = trimRecess(E[0]);
    ok(R && R.depth > 10 && R.fin > 0 && R.fin < R.depth && R.body > 0, 'the groove: ' + JSON.stringify(R));
    ok(Math.abs(R.body - (R.depth - R.fin)) < 0.11, 'the groove in the wall is what is deeper than the finish');
    const box = trimSecBox(getProf('tr_hplinth', 'trim'));
    ok(Math.abs(R.depth + box.x0) < 1e-6 && Math.abs(R.z1 - R.z0 - (box.y1 - box.y0)) < 1e-6, 'the size of the groove is the section: ' + JSON.stringify(box));
    // the niche in the wall: the side, the heights, the depth under the finish, no frame
    const nn = wallNiches(w).filter(n => n.trim);
    ok(nn.length === E.length, 'a niche per piece: ' + nn.length + ' / ' + E.length);
    ok(nn.every(n => n.side === sd && n.noFrame && Math.abs(n.z1 - n.z0 - (box.y1 - box.y0)) < 1e-6 && Math.abs(n.depth - R.body) < 0.11), 'the niche: ' + JSON.stringify(nn[0]));
    ok(nn.every(n => n.x0 >= 0 && n.x1 <= wallInfo(w).L + 0.5 && n.x1 > n.x0), 'the niche is in the wall');
    ok(sheetArea() > SA0, 'the sheets are cut (pieces with a cut-out): ' + SA0 + ' → ' + sheetArea());
    // the finish ends on the profile: the strip of the groove is out of the zone
    const rs = zoneRects(w, z);
    const gv = sideObstacles(w, sd).filter(o => o.by === 'groove');
    ok(gv.length === E.length && gv.every(o => Math.abs(o.z1 - o.z0 - (box.y1 - box.y0)) < 1e-6), 'the finish obstacles are the grooves');
    const strip = (R.x1 - R.x0) * (R.z1 - R.z0);
    const exp = E.reduce((a, e) => a + (Math.min(wallInfo(w).L, trimRecess(e).x1) - Math.max(0, trimRecess(e).x0)) * (box.y1 - box.y0), 0);
    ok(A0 - area(rs) <= exp + 5 && A0 - area(rs) > exp * 0.9, 'the zone lost the strip of the profile (less what an abutting wall covers anyway): ' + (A0 - area(rs)) + ' vs ' + exp);
    ok(rs.every(r => !(r.z0 < R.z1 - 0.5 && r.z1 > R.z0 + 0.5 && r.x0 < R.x1 - 1 && r.x1 > R.x0 + 1) || r.x1 <= R.x0 + 1 || r.x0 >= R.x1 - 1), 'no finish over the profile');
    // the plan: the same path, the drawing adds the groove (the dashed line); the 3D does not change
    ok(JSON.stringify(XT.trim.prims(E[0])) === planBefore, 'the path of the trim is the same');
    ok(XT.trim.draw && XT.trim.panel(E[0]).includes('Встраиваемый') && XT.trim.panel(E[0]).includes('Паз'), 'the panel shows the switch and the groove');
    ok(/уточнить/.test(XT.trim.panel(E[0])), 'the panel: the joint and the size of the section — «уточнить»');
    // the checks: the sizes of the section are not from a passport
    const is = validate().filter(i => /Встраиваемый профиль/.test(i.msg));
    ok(is.some(i => i.lvl === 'info' && /не из паспорта/.test(i.msg)), 'the check: not a passport: ' + JSON.stringify(is.map(i => i.msg)));

    // the specification: its own rows «— встраиваемый»; the metres; the bars; the corners by kind; the caps; the connectors
    const L = E.reduce((a, e) => a + trimLen(e), 0) / 1000;
    const sp = specRowsPriced({ thumbs: false });
    const rec = sp.filter(r => /встраиваемый/.test(r.name));
    const m = rec.find(r => r.u === 'м');
    ok(m && Math.abs(m.q - L) < 0.005, 'metres of the recessed: ' + (m && m.q) + ' / ' + L);
    ok(!sp.some(r => /Скрытый плинтус/.test(r.name) && !/встраиваемый/.test(r.name) && r.u === 'м' && r.q > 0), 'no overlay rows left for these pieces');
    const bars = rec.find(r => / — хлыстов/.test(r.name));
    ok(bars && bars.q === Math.ceil((L * 1000 * 1.08) / 3000), 'bars of 3000 mm: ' + (bars && bars.q));
    const inn = rec.filter(r => /^Углы внутренние/.test(r.name)).reduce((a, r) => a + r.q, 0),
      out = rec.filter(r => /^Углы внешние/.test(r.name)).reduce((a, r) => a + r.q, 0);
    const kinds = E.reduce((a, e) => a + (e.wall.w0 ? 0.5 : 0) + (e.wall.w1 ? 0.5 : 0), 0);
    ok(inn + out <= Math.ceil(kinds) + 1 && inn >= 0 && out >= 0, 'corners by kind: in ' + inn + ' out ' + out);
    const caps = rec.find(r => /^Заглушки торцевые/.test(r.name));
    const capsN = E.reduce((a, e) => a + (e.wall.w0 ? 0 : 1) + (e.wall.w1 ? 0 : 1), 0);
    ok(capsN === 0 ? !caps : caps && caps.q === capsN, 'end caps: ' + (caps && caps.q) + ' / ' + capsN);
    const joints = E.reduce((a, e) => a + Math.max(0, Math.ceil(trimLen(e) / 3000 - 1e-9) - 1), 0);
    const conn = rec.find(r => /^Соединители/.test(r.name));
    ok(joints === 0 ? !conn : conn && conn.q === joints, 'connectors between the bars: ' + (conn && conn.q) + ' / ' + joints);
    // the ведомость fin-trims: a row «встраиваемый», the same metres, the planks, the corners, the connectors
    const V = vedRows('fin-trims').filter(r => /встраиваемый/.test(r.view));
    ok(V.length >= 1 && V.every(r => r.view === 'Плинтус скрытый, встраиваемый'), 'the ведомость: ' + JSON.stringify(vedRows('fin-trims').map(r => r.view)));
    ok(Math.abs(V.reduce((a, r) => a + r.len, 0) - L) < 0.005, 'the ведомость: metres');
    ok(V.reduce((a, r) => a + (r.bars || 0), 0) >= bars.q && V.every(r => r.bars > 0), 'the ведомость: bars (counted per room, so not less than over the whole project)');
    ok(V.reduce((a, r) => a + (r.cin || 0) + (r.cout || 0), 0) === inn + out, 'the ведомость: corners by kind');
    ok(V.reduce((a, r) => a + (r.conn || 0), 0) === (conn ? conn.q : 0), 'the ведомость: connectors');
    ok(vedRows('fin-rooms').every(r => typeof r.plinth === 'string'), 'the column «Плинтус» is still computed');

    // back to overlay: everything as before
    for (const e of E) delete e.rec;
    documentState.docVer++;
    ok(!wallNiches(w).some(n => n.trim) && Math.abs(area(zoneRects(w, z)) - A0) < 1 && Math.abs(sheetArea() - SA0) < 1, 'overlay again: whole');

    // a recessed trim off a wall cuts nothing and is warned about; a section with nothing under the surface is warned about too
    const free = { ...tpl, id: newId(), kind: 'plinth', prof: 'tr_plinth', rec: true, pts: [{ x: 0, y: 0 }, { x: 1000, y: 0 }] };
    S.ents.push(free);
    const fw = { ...free, id: newId(), wall: { id: w.id, side: sd, s0: 0, s1: 800, w0: false, w1: false }, pts: [] };
    S.ents.push(fw);
    documentState.docVer++;
    const is2 = validate().filter(i => /Встраиваемый профиль/.test(i.msg) && i.lvl === 'warn').map(i => i.id);
    ok(is2.includes(free.id) && is2.includes(fw.id), 'warnings: off a wall / a section with nothing under the surface: ' + is2);
    ok(!trimRecess(free) && !trimRecess(fw), 'nothing is cut');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 80);
