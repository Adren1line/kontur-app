// ew2: the fork lug (the owner 2026-12-06: where the ring lugs overlap, a fork one of the same sizes) — the open contour, the slot A, faces outwards, the choice ring / fork by the overlap on the bar, no contact between the neighbours, the specification row (flag on only here).
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await new Promise(r => setTimeout(r, 500));
    // the lug models (electrical / lug) are loaded for the picture of the plates
    {
      const path = require('path');
      const ROOT = path.join(__dirname, '..', '..');
      const baker = require(path.join(ROOT, 'tools', 'models.js'));
      const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
      for (const r of libModelsOf('electrical', 'lug')) {
        const x = baker.findModels(path.join(ROOT, 'models', 'src')).find(k => k.json.id === r.id);
        libModelInject(r.id, kmbDecode(ab(baker.buildModel(x.dir, x.json).kmb)));
      }
    }
    const inPoly = (P, x, y) => {
      let w = false;
      for (let i = 0, j = P.length - 1; i < P.length; j = i++)
        if (P[i][1] > y !== P[j][1] > y && x < ((P[j][0] - P[i][0]) * (y - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) w = !w;
      return w;
    };
    // the contour and the faces of the fork plate are the model's now (tests 1190, 1191)
    // the choice on a bar: the overlap of the rings at the pitch 7 against the threshold
    const r501 = RINGS.find(r => r.type === 'KYK-501'),
      r502 = RINGS.find(r => r.type === 'KYK-502'),
      r401 = RINGS.find(r => r.type === 'KYK-401');
    ok(BUS_PITCH === 7 && FORK_OVERLAP === 0.1, 'the pitch and the threshold are in one place');
    ok(Math.abs(ringOverlap(r502, r502) - 2.5 / 9.5) < 1e-9 && Math.abs(ringOverlap(r501, r501) - 1 / 8) < 1e-9 && ringOverlap(r401, r401) === 0, 'the overlap by B and the pitch');
    ok(busLugKinds([r502, r502, r502]).join() === 'fork,fork,fork', 'B 9.5: forks');
    ok(busLugKinds([r501, r501]).join() === 'fork,fork', 'B 8: 12.5 % is a fork at the threshold 10 % (owner 2026-12-06)');
    ok(busLugKinds([r401, r401]).join() === 'ring,ring', 'B 6: no overlap');
    ok(busLugKinds([r502, null, r502]).join() === 'ring,,ring' || busLugKinds([r502, null, r502]).join() === 'ring,,ring', 'not neighbours: rings');
    ok(busLugKinds([null, r502]).join() === ',ring', 'a single lug: a ring');
    // the same sizes as the ring one: the row of the table (A, B, D, L, l, colour)
    const lf = lugOf('fork', 4),
      lr = lugOf('ring', 4);
    ok(lf.row === lr.row && lf.kind === 'fork' && lr.kind === 'ring', 'a fork takes the row of the ring lug of the same section and screw');
    // the panel: the N bar of 2.5 mm² wires — forks; neighbours on different planes, tails to opposite sides
    S.x.panel.box = 0;
    S.x.panel.mods = [
      { id: uid(), k: 'main2', r: 'C40', g: [], label: '' },
      { id: uid(), k: 'mcb1', r: 'C16', g: [1], label: '' },
      { id: uid(), k: 'mcb1', r: 'C16', g: [2], label: '' },
      { id: uid(), k: 'mcb1', r: 'C16', g: [3], label: '' },
      { id: uid(), k: 'nbus', r: '', g: [], label: '' },
      { id: uid(), k: 'pebus', r: '', g: [], label: '' }
    ];
    S.elec.groups = [1, 2, 3].map(n => ({ n, name: 'G' + n, brk: 'C16', cable: 'ВВГнг(А)-LS 3×2,5', col: '#fff' }));
    const L = panelLayout();
    const lugs = panelLugs(L);
    const forks = lugs.filter(l => l.kind === 'fork'),
      rings = lugs.filter(l => l.kind === 'ring');
    // the bar of the model (ШНИ-6: screws 6–7 mm apart, 12 mm between the two threes): the neighbours are forks, the screw after the 12 mm gap keeps a ring
    ok(forks.length >= 4 && rings.length <= 2 && forks.concat(rings).every(l => /\|bus$/.test(l.key)), 'forks on the bar: ' + forks.length + ' rings ' + rings.length);
    const T = panelTerms(L);
    const keys = forks.map(l => l.key).filter((k, i, a) => a.indexOf(k) === i);
    const byBar = {};
    for (const k of keys) (byBar[k.split('|')[0]] = byBar[k.split('|')[0]] || []).push(+k.split('|')[1]);
    let pairs = 0;
    for (const id in byBar) {
      const ix = byBar[id].sort((a, b) => a - b);
      for (let i = 0; i + 1 < ix.length; i++)
        if (ix[i + 1] === ix[i] + 1) {
          pairs++;
          ok(Math.abs(busLugLayer(ix[i]) - busLugLayer(ix[i + 1])) >= RING_T + 0.05, 'the plates of the neighbours do not touch');
          const ga = T.get(`${id}|${ix[i]}|bus`).g,
            gb = T.get(`${id}|${ix[i + 1]}|bus`).g;
          ok(ga !== gb, 'the tails of the neighbours go to opposite sides');
        }
    }
    ok(pairs >= 1, 'neighbouring forks found: ' + pairs);
    // the picture: the plates in the mesh lie on two planes, a plate step apart
    const mb2 = MB();
    wires3D(mb2, L, 0, -96, 120);
    const pl = new Set();
    for (const m of mb2.meshes())
      if (/^Наконечник вилочный .*лапка/.test(m.tag || '')) for (let i = 1; i < m.pos.length; i += 3) pl.add(Math.round(m.pos[i] * 100) / 100);
    ok(pl.size >= 3, 'fork plates are built: ' + [...pl].join());
    const sorted = [...pl].sort((a, b) => a - b);
    const gaps = sorted.slice(1).map((v, i) => v - sorted[i]);
    ok(gaps.every(d => d < 1e-6 || d >= RING_T - 1e-6 || Math.abs(d - RING_T) < 0.02 || d >= 0.1 - 1e-6), 'plate faces');
    // the specification (the flag is off by default; on only in this test)
    const rows = () => specRowsPriced().filter(r => /Щит/.test(r.sec) && /аконечник/.test(r.name));
    S.ents.push({ id: uid(), type: 'dev', kind: 'panel', p: P(1500, 0), rot: 0, z: 1700, layer: 'Электрика' });
    ok(LUGS.spec === false && rows().length === 0, 'off by default');
    LUGS.spec = true;
    const Rw = rows();
    LUGS.spec = false;
    const fr = Rw.filter(r => /^Наконечник вилочный изолированный \d,?\d?–\d,?\d? мм², под винт M5$/.test(r.name) && r.u === 'шт');
    ok(fr.length >= 1 && fr.reduce((q, r) => q + r.q, 0) === forks.length, 'fork rows: ' + Rw.map(r => r.name + ' ' + r.q).join(' | '));
    ok(Rw.filter(r => /кольцевой/.test(r.name)).reduce((q, r) => q + r.q, 0) === rings.length, 'ring rows are only the screws after the 12 mm gap of the model');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
