// Track from the model of the owner (docs/MODELS.md, card «Трек: профиль из модели»): the recessed magnetic track is drawn from the section
// of the model «Track GS-inMAG-25 Ver 2» (profileExtrude along the route), the old procedural graphics of that version is gone (a plain box
// stands in while the model loads); other versions (surface, suspended, 230 V, slim 24 V) stay drawn by the program; the cutting plan, the
// power, the checks and the specification do not depend on the model; a model of another mount is chosen by its data alone.
setTimeout(async () => {
  try {
    const path = require('path');
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    const ROOT = path.join(__dirname, '..', '..');
    const built = require(path.join(ROOT, 'tools', 'models.js')).buildAll();
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    libState.fetcher = id => Promise.resolve(ab(built.models.find(m => m.id === id).file));
    meshGroup = m => m;
    const ID = 'track-gs-inmag-25';
    // --- 1. the record
    const rec = libModelInfo(ID);
    ok(rec && rec.section === 'electrical' && rec.type === 'profile', 'record');
    ok(rec.art === 'уточнить', 'article is not invented');
    ok(
      rec.meta.kind === 'track' && rec.meta.mount === 'recessed' && rec.meta.systems.includes('mag48'),
      'meta of the choice'
    );
    near(rec.profile.w, 72.3, 0.1, 'section width with the flanges');
    near(rec.profile.h, 46.9, 0.1, 'section height');
    // --- 2. which tracks have the model (by data)
    const mk = (kind, mount, pts, extra = {}) =>
      addEnt({
        type: 'track',
        kind,
        mount,
        col: 'black',
        z: 2700,
        drop: 400,
        stocks: [3000, 2000],
        pts,
        layer: S.cur,
        ...extra
      });
    S.ents.length = 0;
    const L = [P(0, 0), P(3000, 0), P(3000, 2000)];
    const tr = mk('mag48', 'recessed', L);
    ok(trackModelId(tr) === ID, 'recessed 48 V has the model');
    for (const [k, m] of [
      ['mag48', 'surface'],
      ['mag48', 'susp'],
      ['mag24', 'recessed'],
      ['ph1', 'recessed'],
      ['ph1', 'surface']
    ])
      ok(trackModelId({ kind: k, mount: m }) === null, `no model for ${k} ${m}`);
    // --- 3. before the load: a plain box of the size, no connectors, no frame
    const tags = ms => [...new Set(ms.map(m => m.tag))];
    const spec0 = JSON.stringify(trackCut(tr));
    const chk0 = JSON.stringify(trackChecks(tr));
    const before = XT.track.build3(tr);
    ok(
      tags(before).some(t => /заглушка по габариту/.test(t)),
      'stand-in before the load'
    );
    ok(
      !tags(before).some(t => /Соединитель|Заглушка торцевая|Ввод питания \(торцевой\)/.test(t)),
      'no old connectors in the stand-in'
    );
    // --- 4. after the load
    libModel(ID);
    for (let i = 0; i < 80 && !profileReady(ID); i++) await new Promise(r => setTimeout(r, 50));
    ok(profileReady(ID), 'model loaded');
    const ms = XT.track.build3(tr);
    const sec = ms.filter(m => m.tag === 'Шинопровод встроенный (рамка)');
    ok(sec.length && sec.every(m => m.pos.length > 0), 'profile drawn from the model');
    ok(
      !tags(ms).some(t => /Соединитель|Заглушка торцевая|Ввод питания \(торцевой\)|заглушка по габариту/.test(t)),
      'old graphics of the version is gone'
    );
    const bb = a => {
      const b = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9];
      for (const m of a)
        for (let i = 0; i < m.pos.length; i += 3)
          for (let k = 0; k < 3; k++) {
            b[2 * k] = Math.min(b[2 * k], m.pos[i + k]);
            b[2 * k + 1] = Math.max(b[2 * k + 1], m.pos[i + k]);
          }
      return b;
    };
    const b = bb(sec);
    near(b[4], 2700, 0.01, 'open side flush with the ceiling');
    near(b[5], 2700 + 46.9, 0.1, 'body in the thickness of the ceiling');
    near(b[0], -0.0, 0.01, 'starts at the power input'); // the first arm starts at x = 0 (the cap is flat)
    near(b[1], 3000 + 36.15, 0.1, 'outer mitre reaches the flange width');
    near(b[3], 2000, 0.01, 'ends at the last point');
    near(b[2], -36.15, 0.1, 'flange of the first arm');
    // the length along the route: the two arms add up to the length of the route (no gap, no overlap)
    // the mitre of the corner: both arms end on the same bisector line, the ends of the line are vertices of the profile (no gap, no overlap)
    const has = (x, y) =>
      sec.some(m => m.pos.some((_, i) => i % 3 === 0 && Math.hypot(m.pos[i] - x, m.pos[i + 1] - y) < 0.01));
    ok(has(3000 - 36.15, 36.15) && has(3000 + 36.15, -36.15), 'mitre line ends on the flange edges');
    const trisOf = a => a.reduce((s, m) => s + m.pos.length / 9, 0);
    ok(trisOf(sec) > 100, 'triangles');
    // the cutting plan: sticks make joints inside the segment, they are one channel too
    const long = mk('mag48', 'recessed', [P(0, 5000), P(7000, 5000)]);
    const lm = XT.track.build3(long).filter(m => m.tag === 'Шинопровод встроенный (рамка)');
    const lb = bb(lm);
    near(lb[0], 0, 0.01, 'long track start');
    near(lb[1], 7000, 0.01, 'long track length');
    // the cable of the power input leaves the top of the profile (the open channel is empty)
    const cab = ms.filter(m => /кабель/.test(m.tag || ''));
    ok(cab.length && bb(cab)[4] >= 2700 + 46.9 - 0.01, 'cable starts at the top of the profile');
    // --- 5. the white track: the colour of the part
    const wh = XT.track.build3({ ...tr, col: 'white' }).filter(m => m.tag === 'Шинопровод встроенный (рамка)');
    const colKey = a => JSON.stringify([...new Set(a.map(m => JSON.stringify(m.color)))]);
    ok(wh.length && colKey(wh) !== colKey(sec), 'white track has another colour than the black one');
    // --- 6. the other versions stay drawn
    const sf = mk('mag48', 'surface', L);
    ok(
      tags(XT.track.build3(sf)).some(t => /Шинопровод накладной/.test(t)),
      'surface track is drawn by the program'
    );
    const p1 = mk('ph1', 'recessed', L);
    ok(
      tags(XT.track.build3(p1)).some(t => /Соединитель угловой/.test(t)),
      '230 V recessed track is drawn by the program'
    );
    // --- 7. the spec, the cutting plan, the checks do not depend on the model
    ok(JSON.stringify(trackCut(tr)) === spec0, 'cutting plan the same');
    ok(JSON.stringify(trackChecks(tr)) === chk0, 'checks the same');
    // (fm2, owner 2026-12-06: «приведи к модели») the recessed size is not in TRK any more: it comes from meta.dim of the model (test 1063)
    ok(TRK.mag48.W.recessed === undefined && TRK.mag48.W.surface === 20 && TRK.mag24.W.recessed === 22, 'the recessed 48 V size is taken from the model, the others are not changed');
    // --- 8. old project: a track without new fields opens and is drawn
    const old = { type: 'track', kind: 'mag48', mount: 'recessed', pts: L };
    ok(XT.track.build3(old).length > 0, 'old track draws');
    // --- 9. a model of the surface track is taken by data alone (a record with the meta of the choice, no code change)
    const fake = {
      id: 'fake-surface',
      section: 'electrical',
      type: 'profile',
      brand: 'x',
      meta: { kind: 'track', mount: 'surface', systems: ['mag48', 'mag24'] }
    };
    LIBMODELS.push(fake);
    ok(trackModelId(sf) === 'fake-surface', 'surface model is chosen by the meta');
    ok(trackModelId({ kind: 'mag24', mount: 'surface' }) === 'fake-surface', 'by the system');
    ok(trackModelId({ kind: 'ph1', mount: 'surface' }) === null, 'not for 230 V');
    LIBMODELS.pop();
    ok(trackModelId(sf) === null, 'removed');
    console.log('tris', trisOf(sec), 'bbox', b.map(x => Math.round(x * 10) / 10).join(' '));
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 120);
