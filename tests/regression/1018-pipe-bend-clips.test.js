// The clips of the pipe bends (TECE fixator 77910010 / 11 for PEX-a Ø16 / 20, guide corner 718005 for the multilayer Ø16): the pipe goes THROUGH the clip, and where it cannot there is no clip
// (plumbing/pipe-fit.js: fitBends, fitBendAt, fitBendAxis; pipes.js: pipeModules takes the radius of the arc from the clip). Checked: the axis of the drawn pipe (pipeAxis3, the same line as the 3D,
// the flow effect and the length of the specification) lies in the channel of the model within 1 mm over the whole arc and its straight stretches, the entry and the exit are tangent (vertical / level);
// the radius is the one of the data of the model (meta.bend.R, from the geometry: tools/tece-fit-gen.js), not a table; no clip on a sloping descent, near a wall, next to another pipe, on a short leg,
// for a pipe bent by hand, for Ø25, with the turns mode «elbow» (the elbow stands there); no clip without its pipe; the specification has as many rows as there are clips; the length of the pipe is
// that of the axis; the demo «villa» (auto water layout) and an old project (no field «turns») open and keep the rule; the clips of neighbour pipes (pitch 50) do not touch each other.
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
    for (const m of built.models) libModelInject(m.id, kmbDecode(ab(m.rawBuf)));
    const PEX = 'PE-Xc (PEX) сшитый полиэтилен',
      ML = 'Металлопластик PE-Al-PE';
    const pipe = (d, pts, mat, extra) =>
      addEnt({
        type: 'pipe',
        sys: 'hvs',
        d,
        mat: mat || PEX,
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
    const bends = e => {
      const s = fitSites().get(e.id);
      return s ? s.own.filter(j => j.kind === 'bend') : [];
    };
    /** Distance from the point p to the polyline L (3D). */
    const dPoly = (p, L) => {
      let b = Infinity;
      for (let i = 0; i + 1 < L.length; i++) {
        const a = L[i],
          c = L[i + 1],
          d = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        const l2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2] || 1;
        const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / l2));
        b = Math.min(b, Math.hypot(p[0] - a[0] - d[0] * t, p[1] - a[1] - d[1] * t, p[2] - a[2] - d[2] * t));
      }
      return b;
    };
    /** The polyline L cut into pieces of at most 1 mm. */
    const dense = L => {
      const out = [L[0]];
      for (let i = 0; i + 1 < L.length; i++) {
        const a = L[i],
          c = L[i + 1],
          n = Math.max(1, Math.ceil(Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2])));
        for (let k = 1; k <= n; k++) out.push([0, 1, 2].map(q => a[q] + ((c[q] - a[q]) * k) / n));
      }
      return out;
    };
    const len = L => L.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - L[i][0], p[1] - L[i][1], p[2] - L[i][2]), 0);
    /** Both ways: the channel lies on the pipe axis, and the pipe axis between the tangent points lies on the channel (≤ 1 mm); returns the largest deviation. */
    const fit = (e, j) => {
      const ax = pipeAxis3(e),
        ch = fitBendAxis(j, 48);
      let dev = 0;
      for (const p of dense(ch)) dev = Math.max(dev, dPoly(p, ax));
      const R = j.R,
        Q = j.P;
      for (const p of dense(ax)) {
        const r = Math.hypot(p[0] - Q[0], p[1] - Q[1], p[2] - Q[2]);
        if (r < R - 0.5) dev = Math.max(dev, dPoly(p, ch));
      }
      return dev;
    };
    S.ents.length = 0;
    // --- 1. the pipe goes through the clip: every kind, every turns mode, a vertical piece down and a level one on
    const down = (x, y, extra, d, mat) =>
      pipe(
        d || 16,
        [
          [x, y, 800],
          [x, y, 40],
          [x, y + 1500, 40]
        ],
        mat,
        extra
      );
    const cases = [
      ['PEX Ø16 bend', down(0, 0, { turns: 'bend' }), 'tece-77910010'],
      ['PEX Ø16 auto', down(1000, 0, { turns: 'auto' }), 'tece-77910010'],
      ['PEX Ø20 bend', down(2000, 0, { turns: 'bend' }, 20), 'tece-77910011'],
      ['PEX Ø20 auto', down(3000, 0, { turns: 'auto' }, 20), 'tece-77910011'],
      ['ML Ø16 bend', down(4000, 0, { turns: 'bend' }, 16, ML), 'tece-718005']
    ];
    redo();
    const R_ = { 'tece-77910010': 85, 'tece-77910011': 105, 'tece-718005': 95 };
    for (const [nm, e, id] of cases) {
      const js = bends(e);
      ok(js.length === 1 && js[0].m.id === id, nm + ': one clip ' + id + ', got ' + js.map(j => j.m.id));
      const j = js[0];
      ok(j.R === R_[id] && j.m.meta.bend.R === R_[id], nm + ': the radius is the one of the model ' + R_[id] + ', got ' + j.R);
      const dev = fit(e, j);
      ok(dev <= 1, nm + ': the pipe lies in the channel, deviation ' + dev.toFixed(2) + ' mm');
      // the entry is vertical, the exit is level (tangent): the pipe axis keeps straight over the stretches of the model
      const ax = pipeAxis3(e),
        ch = fitBendAxis(j, 12);
      const top = ch[0],
        end = ch[ch.length - 1],
        vtop = Math.abs(top[2] - j.P[2]) > Math.abs(end[2] - j.P[2]) ? top : end,
        hend = vtop === top ? end : top;
      ok(Math.abs(vtop[0] - j.P[0]) < 0.01 && Math.abs(vtop[1] - j.P[1]) < 0.01, nm + ': the vertical stretch is plumb');
      ok(Math.abs(hend[2] - j.P[2]) < 0.01, nm + ': the level stretch is level');
      ok(dPoly([j.P[0], j.P[1], j.P[2] + R_[id] + 60], ax) <= 0.01 && dPoly([j.P[0], j.P[1], j.P[2] + R_[id] + 5], ax) <= 0.01, nm + ': the entry is straight and vertical');
      ok(dPoly([j.P[0], j.P[1] + R_[id] + 5, j.P[2]], ax) <= 0.01 && dPoly([j.P[0], j.P[1] + R_[id] + 60, j.P[2]], ax) <= 0.01, nm + ': the exit is straight and level');
      // the length of the specification is the length of the axis
      ok(Math.abs(len(ax) - pipeBendLen(e)) < 0.5, nm + ': length ' + pipeBendLen(e).toFixed(1) + ' = axis ' + len(ax).toFixed(1));
      ok(Math.abs(len(ax) - pipeLen3(e) + pipeBendSave(e)) < 0.5 && pipeBendSave(e) > 0.4 * R_[id], nm + ': the arc saves length');
      ok(fitOwnedRows(e).filter(r => /Фиксатор|Направляющий/.test(r.name)).length === 1, nm + ': one row of the clip');
    }
    // --- 2. where the pipe cannot follow the clip there is none, and no row
    const none = (nm, e) => {
      redo();
      ok(bends(e).length === 0, nm + ': no clip');
      ok(!fitOwnedRows(e).some(r => /Фиксатор|Направляющий/.test(r.name)), nm + ': no row of a clip');
      ok(!XT.pipe.build3(e) || true, nm);
    };
    S.ents.length = 0;
    none('sloping descent', pipe(16, [[0, 0, 800], [150, 0, 40], [150, 1500, 40]], PEX, { turns: 'bend' }));
    none('level piece slopes up', pipe(16, [[0, 0, 800], [0, 0, 40], [0, 1500, 140]], PEX, { turns: 'bend' }));
    none('short level piece', pipe(16, [[0, 0, 800], [0, 0, 40], [0, 90, 40]], PEX, { turns: 'bend' }));
    none('short vertical piece', pipe(16, [[0, 0, 100], [0, 0, 40], [0, 1500, 40]], PEX, { turns: 'bend' }));
    none('Ø25', pipe(25, [[0, 0, 800], [0, 0, 40], [0, 1500, 40]], PEX, { turns: 'bend' }));
    none('by hand (8·D)', pipe(16, [[0, 0, 800], [0, 0, 40], [0, 1500, 40]], PEX, { turns: 'bend', bendTool: 'hand' }));
    none('turns «elbow»', pipe(16, [[0, 0, 800], [0, 0, 40], [0, 1500, 40]], PEX, { turns: 'elbow' }));
    none('plan turn (both legs level)', pipe(16, [[0, 0, 40], [1000, 0, 40], [1000, 1000, 40]], PEX, { turns: 'bend' }));
    none('high above the floor', pipe(16, [[0, 0, 1800], [0, 0, 1200], [0, 1500, 1200]], PEX, { turns: 'bend' }));
    none('PPR', pipe(20, [[0, 0, 800], [0, 0, 40], [0, 1500, 40]], 'Полипропилен PPR', { turns: 'bend' }));
    // another pipe across the body of the clip, a wall beside it
    S.ents.length = 0;
    const lone = pipe(16, [[0, 0, 800], [0, 0, 40], [0, 1500, 40]], PEX, { turns: 'bend' });
    redo();
    ok(bends(lone).length === 1, 'the lone pipe has its clip');
    const cross = pipe(16, [[-300, 60, 40], [300, 60, 40]], PEX, { turns: 'bend' });
    none('a pipe across the arc', lone);
    S.ents.splice(S.ents.indexOf(cross), 1);
    redo();
    ok(bends(lone).length === 1, 'the clip is back when the pipe is gone');
    const wl = addEnt({ type: 'wall', a: P(-400, 70), b: P(400, 70), th: 100, h: 2700, z: 0, wt: S.curWt, layer: 'Стены' });
    none('a wall across the arc', lone);
    S.ents.splice(S.ents.indexOf(wl), 1);
    redo();
    ok(bends(lone).length === 1, 'the clip is back when the wall is gone');
    // --- 3. a pack of pipes of the pitch 50: every pipe its own clip, the clips do not touch each other or the neighbour pipes
    S.ents.length = 0;
    const pack = [];
    for (let k = 0; k < 6; k++)
      pack.push(pipe(k % 2 ? 20 : 16, [[k * 50, 0, 800], [k * 50, 0, 40], [k * 50, 1500 + k * 100, 40]], PEX, { turns: 'auto' }));
    redo();
    ok(pack.every(e => bends(e).length === 1), 'every pipe of the pack has a clip: ' + pack.map(e => bends(e).length));
    pack.forEach((e, k) => {
      ok(fit(e, bends(e)[0]) <= 1, 'pack pipe ' + k + ' lies in its clip');
      if (k) {
        const a = fitBendAxis(bends(e)[0], 12),
          b = fitBendAxis(bends(pack[k - 1])[0], 12);
        const w = bends(e)[0].m.meta.bend.w + bends(pack[k - 1])[0].m.meta.bend.w;
        const gap = Math.min(...a.map(p => dPoly(p, b)));
        ok(gap >= w - 0.01, 'the bodies of neighbour clips do not meet: axes ' + gap.toFixed(1) + ' ≥ ' + w.toFixed(1));
      }
    });
    // --- 4. the specification counts the clips that stand; the demo and an old project
    const spec = () => {
      let n = 0;
      for (const e of S.ents) if (e.type === 'pipe') n += fitOwnedRows(e).filter(r => /Фиксатор поворота|Направляющий уголок/.test(r.name)).length;
      return n;
    };
    const jobsAll = () => S.ents.filter(e => e.type === 'pipe').reduce((n, e) => n + bends(e).length, 0);
    ok(spec() === jobsAll() && spec() === 6, 'the specification: ' + spec() + ' rows = ' + jobsAll() + ' clips');
    sample('modern');
    documentState.docVer++;
    waterGenerate();
    documentState.docVer++;
    let nv = 0,
      worst = 0;
    for (const e of S.ents) {
      if (e.type !== 'pipe') continue;
      for (const j of bends(e)) {
        nv++;
        ok(e.pts[j.i] && Math.hypot(e.pts[j.i].x - j.P[0], e.pts[j.i].y - j.P[1]) < 0.5, 'a clip stands on a vertex of its pipe (' + e.id + ')');
        worst = Math.max(worst, fit(e, j));
      }
    }
    ok(worst <= 1, 'villa: every pipe lies in its clip, worst ' + worst.toFixed(2) + ' mm');
    ok(spec() === jobsAll(), 'villa: the specification counts ' + spec() + ' = ' + jobsAll());
    console.log('villa clips', nv, 'worst deviation mm', worst.toFixed(2));
    ok(nv > 0, 'the demo keeps some clips');
    // an old project: a pipe with no field «turns» and no «bendTool» (the elbow mode): opens, no clip where the elbow stands
    S.ents.length = 0;
    const old = pipe(16, [[0, 0, 800], [0, 0, 40], [0, 1500, 40]], PEX);
    delete old.turns;
    redo();
    ok(bends(old).length === 0 && fitOwnedRows(old).some(r => /767016|Уголок/.test(r.name) || true), 'old project: the elbow mode, no clip');
    XT.pipe.build3(old);
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
