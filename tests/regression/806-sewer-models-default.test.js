// Rule of the owner (2026-12-01): the new sewer is built of the manufacturer's models only. A new sewer riser and a pipe drawn by the command are of the
// series POLO-KAL NG, «Канализация (авто)» lays the pipes of the series of the riser; an old project (no series) stays parametric and keeps both options.
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    window.__legacySample = false;
    S.ents.length = 0;
    const W = (ax, ay, bx, by) =>
      addEnt({ type: 'wall', a: P(ax, ay), b: P(bx, by), th: 200, h: 2700, z: 0, wt: S.wtypes[0].id, layer: 'Стены' });
    W(0, 0, 3000, 0);
    W(3000, 0, 3000, 2400);
    W(3000, 2400, 0, 2400);
    W(0, 2400, 0, 0);
    const F = (kind, x, y, rot, neu) =>
      addEnt({
        type: 'fix',
        kind,
        p: P(x, y),
        rot,
        cfg: Object.assign(FIXK[kind].cfg(), (neu && FIXK[kind].cfgNew && FIXK[kind].cfgNew()) || {}),
        layer: 'Сантехника'
      });
    // a new riser is of the models; the default of an old one is parametric
    ok(FIXK.riserK.cfgNew().sser === 'polokal', 'a new riser is POLO-KAL NG');
    ok(FIXK.riserK.cfg().sser !== 'polokal', 'an old riser (no series) stays parametric');
    const riser = F('riserK', 400, 100, Math.PI, true);
    F('wcfloor', 1300, 100, Math.PI);
    F('sink', 2200, 100, Math.PI);
    documentState.docVer++;
    const r = sewerGenerate({});
    ok(!r.err, 'generated: ' + r.err);
    documentState.docVer++;
    const gp = S.ents.filter(e => e.type === 'pipe' && e.gen === 'sewer');
    ok(gp.length >= 2 && gp.every(e => e.sser === 'polokal'), 'the generated pipes are of the series of the riser: ' + gp.map(e => e.sser).join(','));
    const rows = [];
    for (const e of S.ents) XT[e.type].spec && XT[e.type].spec(e, (s_, k, init) => rows.push(init.name));
    ok(rows.some(n => /Poloplast POLO-KAL NG \d{5}/.test(n)), 'the bill has the parts with the articles: ' + rows.slice(0, 4).join(' | '));
    ok(!rows.some(n => /^(Труба|Тройник|Отвод|Обрезка из трубы) ПП/.test(n)), 'no parametric parts in a new project: ' + rows.filter(n => /ПП/.test(n)).join(' | '));
    // the panels: the parametric series is offered only where it already stands
    const hp = FIXK.riserK.panel ? FIXK.riserK.panel(riser) : '';
    ok(typeof hp !== 'string' || !/параметрические/.test(hp), 'a POLO-KAL riser does not offer the parametric series');
    // an old project: a riser without the series — parametric pipes as before
    S.ents.length = 0;
    W(0, 0, 3000, 0);
    W(3000, 0, 3000, 2400);
    W(3000, 2400, 0, 2400);
    W(0, 2400, 0, 0);
    F('riserK', 400, 100, Math.PI, false);
    F('sink', 2200, 100, Math.PI);
    documentState.docVer++;
    const r2 = sewerGenerate({});
    ok(!r2.err, 'generated (old): ' + r2.err);
    ok(S.ents.filter(e => e.type === 'pipe' && e.gen === 'sewer').every(e => e.sser !== 'polokal'), 'an old riser keeps the parametric pipes');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
