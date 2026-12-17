// v59.42: a duct through a block / monolithic wall gets a drilled or cut hole, through a framed wall a framed
// opening; the gap is foamed (counted); the 3D shows the foam and the frame
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    sample('modern');
    changed();
    const walls = S.ents.filter(e => e.type === 'wall');
    const core = walls.find(w => wallPassKind(w) === 'core');
    ok(core, 'a block / monolithic wall in the sample');
    // a duct across that wall, round Ø125, at 2400
    const wi = wallInfo(core);
    let sx = 400;
    while (sx < wi.L - 400 && wi.ops.some(o => sx > o.s0 - 200 && sx < o.s1 + 200)) sx += 100;
    const m = P(core.a.x + wi.u.x * sx, core.a.y + wi.u.y * sx);
    const d = {
      type: 'duct',
      id: S.nextId++,
      shape: 'round',
      d: 125,
      z: 2400,
      sys: 'П1',
      mat: 'Оцинкованная сталь',
      layer: 'Вентиляция',
      pts: [P(m.x - wi.n.x * 800, m.y - wi.n.y * 800), P(m.x + wi.n.x * 800, m.y + wi.n.y * 800)]
    };
    S.ents.push(d);
    changed();
    const C = ductWallCrossings(d).filter(c => c.w === core);
    ok(
      C.length === 1 && C[0].kind === 'core' && C[0].hole.D === 145,
      'core drilling Ø145 (' + JSON.stringify(C[0] && C[0].hole) + ')'
    );
    let R = penetrationRows(d);
    ok(
      R.some(r => /Алмазное бурение отверстия Ø145/.test(r.name)) &&
        R.some(r => /Пена монтажная/.test(r.name) && r.q > 0),
      'drilling and foam in the rows'
    );
    // rectangular PVC channel: a cut opening
    Object.assign(d, { shape: 'rect', w: 100, hh: 50, mat: PVC_MAT });
    R = penetrationRows(d);
    ok(
      R.some(r => /Вырезка проёма 120×70/.test(r.name)),
      'cut opening 120×70'
    );
    // a framed wall: the frame goes round the duct
    const fw = { ...JSON.parse(JSON.stringify(core)), id: S.nextId++, a: P(30000, -2000), b: P(30000, 2000) };
    const kt = (S.wtypes || []).find(t => t.kind === 'knauf');
    ok(kt, 'a Knauf wall type exists');
    fw.wt = kt.id;
    S.ents.push(fw);
    d.pts = [P(29000, 0), P(31000, 0)];
    changed();
    const F = ductWallCrossings(d).find(c => c.w === fw);
    ok(F && F.kind === 'frame', 'framed wall: frame round the duct');
    ok(
      penetrationRows(d).some(r => /Обход в каркасе стены/.test(r.name)),
      'framed opening in the rows'
    );
    // in the ventilation quantities
    ok(
      hvacQty().some(r => r.grp === 'Проходки' && /Обход в каркасе/.test(r.name)),
      'in the specification'
    );
    ok(build3(d), '3D with the foam ring and the frame');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
