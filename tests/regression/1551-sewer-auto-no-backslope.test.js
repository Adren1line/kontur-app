// The auto route of the sewer never builds a back slope nor a slope under 1/D (sewer-gen.js, sewer-fit.js; the owner's decision). On every level of the four
// demo projects (house, flat, villa, modern) the route of POLO-KAL NG, opened in the MEP mode, has no piece that rises along the flow and no piece under
// 1/D: the heights are those of the real fittings (an elbow 87,5° under a drop turns by its own angle and its exit lies on the leg, a tee is turned
// about its run so that its branch keeps the slope of its leg). An outlet too low for gravity (the tray −40 and the floor drain −60 of the flat, under
// the lowest tee the riser can have over the slab) is not laid: the generator says why at its place, and the checks show it at the fixture while it
// stays free. The check of a pipe sees a back slope by the real heights of its points, not by its field `slope` only.
// @timeout 600
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    window.__legacySample = false;
    const seen = [];
    for (const k of ['house', 'flat', 'villa', 'modern']) {
      sample(k);
      documentState.docVer++;
      for (const id of LV().list.map(l => l.id)) {
        switchLevel(id, true);
        documentState.docVer++;
        const label = k + ' ' + LV().list.find(l => l.id === id).n;
        if (!S.ents.some(e => (e.type === 'fix' && e.kind === 'riserK') || rsIs(e))) {
          seen.push(label + ': no riser');
          continue;
        }
        for (const e of S.ents) if (e.type === 'fix' && e.kind === 'riserK') e.cfg.sser = 'polokal';
        documentState.docVer++;
        const g = sewerGenerate();
        documentState.docVer++;
        ok(g && !g.err, label + ': the route is laid: ' + (g && g.err));
        const ps = S.ents.filter(e => e.type === 'pipe' && e.gen === 'sewer');
        // the pipes of the route: every segment falls along the flow by not less than 1/D (the field and the real heights)
        for (const e of ps) {
          ok(
            e.slope >= sewSlopeMin(e.d) - SEW_SLOPE_TOL,
            label + ': the slope of a line is 1/D: ' + e.d + ' ' + e.slope
          );
          const zs = pipeZ(e);
          for (let i = 0; i + 1 < e.pts.length; i++) {
            const L = dist(e.pts[i], e.pts[i + 1]);
            if (L < 1 || Math.abs(zs[i] - zs[i + 1]) > L) continue;
            ok((zs[i] - zs[i + 1]) / L >= sewSlopeMin(e.d) - SEW_SLOPE_TOL, label + ': a segment falls by 1/D');
          }
        }
        ok(
          !g.warn.some(w => /контруклон|не хватает высоты/i.test(w.msg)),
          label + ': no back slope, no squeezed slope'
        );
        const bad = validate().filter(i => /Контруклон канализации|Уклон канализации/.test(i.msg));
        ok(!bad.length, label + ': the checks of the pipes: ' + bad.map(i => i.msg).join(' | '));
        // the route as an assembly: no piece rises, no piece under 1/D
        MEPM.sysId = 'polokal';
        const st = mepmFromAuto();
        const a = S.ents.find(e => e.type === 'asm');
        ok(st && a, label + ': opened in the MEP mode');
        const sl = asmChecks(a).filter(c => /уклон/i.test(c.msg));
        ok(!sl.length, label + ': no piece rises or falls under 1/D: ' + sl.map(c => c.msg).join(' | '));
        seen.push(label + ': ' + ps.length + ' lines');
        undo();
      }
    }
    ok(seen.filter(s => /lines/.test(s)).length >= 5, 'the levels with a riser were checked: ' + seen.join('; '));
    // --- the flat: the tray and the floor drain cannot run by gravity
    sample('flat');
    documentState.docVer++;
    for (const e of S.ents) if (e.type === 'fix' && e.kind === 'riserK') e.cfg.sser = 'polokal';
    // the demo flat stands its tray on a podium and its floor outlet in the plinth of the island (TASK mrs1): here they are on the floor again
    for (const e of S.ents) if (e.type === 'fix' && (e.kind === 'shower' || e.kind === 'floorout')) e.z = 0;
    documentState.docVer++;
    const depth = documentState.undoS.length;
    const g = sewerGenerate();
    documentState.docVer++;
    ok(documentState.undoS.length === depth + 1, 'the passes of the generator are one undo step');
    const no = g.warn.filter(w => /прокладка самотёком невозможна/.test(w.msg));
    ok(
      no.length === 2 &&
        no.some(w =>
          /Душевая зона: выпуск на −40 ниже самой низкой врезки в стояк над плитой на \d+ мм при уклоне 1\/D/.test(
            w.msg
          )
        ) &&
        no.every(w => w.lvl === 'bad' && w.p),
      'said at the place of each outlet: ' + g.warn.map(w => w.msg).join(' | ')
    );
    const tray = S.ents.find(e => e.type === 'fix' && e.kind === 'shower');
    ok(
      !S.ents.some(e => e.type === 'pipe' && e.gen === 'sewer' && e.fid === tray.id),
      'the line of the tray is not laid'
    );
    const iss = validate().filter(i => /прокладка самотёком невозможна/.test(i.msg));
    ok(iss.length === 2 && iss.every(i => i.lvl === 'bad'), 'the checks show it at the fixtures: ' + iss.length);
    // --- the check of a pipe by the real heights: a pipe whose second point is set higher rises along the flow
    const up = addEnt({
      type: 'pipe',
      sys: 'k',
      mat: 'ПП серый (внутренняя)',
      d: 50,
      pts: [Object.assign(P(0, 0), { z: 200 }), Object.assign(P(1000, 0), { z: 230 })],
      z: 200,
      slope: 0.02,
      layer: 'Канализация'
    });
    documentState.docVer++;
    const bk = validate().filter(i => /Контруклон канализации Ø50/.test(i.msg));
    ok(bk.length === 1 && bk[0].lvl === 'bad', 'the field says 0,02, the heights rise: a back slope is seen');
    up.pts[1].z = 185; // falls by 0,015 < 1/50
    documentState.docVer++;
    ok(
      validate().some(i => /Уклон канализации Ø50 0,015 меньше минимального 0,02/.test(i.msg)),
      'a slope under 1/D by the heights'
    );
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack || err);
  }
}, 0);
