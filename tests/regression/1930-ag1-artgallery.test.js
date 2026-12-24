// ArtGallery from the library (ag1): the outline of every article of the series by the passports (71 across, the face, the depth), one face level of the flat mechanisms under the frame;
// blocks of 1–5 posts across and upright, one window of the frame for all the faces side by side; the frames (83,5 / 154,5 / 225,5 / 296,5 / 367,5; Aqua IP44; Pure 90…374); mechanisms of
// AtlasDesign in the adapter GAL00••08 with its row in the specification; the thermostat without a frame; articles, colours, remarks; old projects (the material of the frame, no versions).
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;
    const ROOT = path.join(__dirname, '..', '..');
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    S.ents.length = 0;
    S.wtypes.push({ id: 'wt_ag1', kind: 'layers', layers: [{ m: 'Газобетон D500', th: 200 }], name: 'Газобетон 200', auto: false });
    addEnt({ type: 'wall', a: P(0, 0), b: P(6000, 0), th: 200, h: 2700, z: 0, wt: 'wt_ag1', layer: 'Стены' });
    const GAL = SERIES[1];
    const dev = (mods, o = {}, kind = 'sock1') => {
      const e = addEnt({ type: 'dev', kind, p: P(2000, 100), rot: 0, z: 600, group: 1, layer: 'Электрика', blk: { posts: mods.length, orient: 'h', series: GAL, col: 'белый', mods, box: 'auto', ...o } });
      uiHooks.onChanged();
      documentState.docVer++;
      return e;
    };
    sceneState.raw = true;
    const meshes = e => blkMeshes(e).raw;
    const pts = L => L.flatMap(m => Array.from({ length: m.pos.length / 3 }, (_, i) => [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2] - 600]));
    const box = P_ => {
      const lo = [1e9, 1e9, 1e9],
        hi = [-1e9, -1e9, -1e9];
      for (const p of P_) for (let i = 0; i < 3; i++) (lo[i] = Math.min(lo[i], p[i])), (hi[i] = Math.max(hi[i], p[i]));
      return { lo, hi };
    };
    const model = L => L.filter(m => m.lod === 'n'),
      frm = L => L.filter(m => /^(Рамка|Уплотнительная|Плита из|Основание:)/.test(m.tag || '')),
      mech = L => L.filter(m => !frm([m]).length && !/^Подрозетник/.test(m.tag || ''));
    // the stand-ins while the files are loading: the frame round one window, the faces fill it
    {
      const L = meshes(dev(['s', 'sw1', 'tel']));
      ok(!model(L).length, 'no models yet');
      const f = box(pts(frm(L)));
      near(f.hi[0] - f.lo[0], 225.5, 0.1, 'the stand-in of the frame');
      near(-f.lo[1], 12, 0.1, 'its face');
      const m = box(pts(mech(L)));
      ok(m.hi[0] > 104 && m.hi[0] < 106.7 && m.lo[0] < -104, 'the stand-ins of the faces fill the window: ' + m.hi[0]);
    }
    baker
      .findModels(path.join(ROOT, 'models', 'src', 'electrical'))
      .filter(k => /^(backbox|mech)/.test(k.json.type))
      .forEach(x => libModelInject(x.json.id, kmbDecode(ab(baker.buildModel(x.dir, x.json).kmb))));

    // every article of ArtGallery: [front, back] — the passports GAL00.. and the table of the catalogue, p. 212
    const FLAT = 10.4;
    const NEED = {
      11: [15.6, 23], 13: [15.6, 23], 15: [15.6, 23], 16: [15.6, 23], 61: [15.6, 23], 71: [15.6, 23], 51: [15.6, 23], 53: [15.6, 23], 17: [15.6, 23], 19: [15.6, 23], 65: [15.6, 23], 73: [15.6, 23],
      14: [15.7, 23], 83: [FLAT, 28], 86: [FLAT, 28], 85: [FLAT, 28], 88: [FLAT, 28], 84: [FLAT, 22], 90: [FLAT, 22], 91: [FLAT, 22], 92: [FLAT, 22], 93: [FLAT, 22], 89: [FLAT, 21.5], 80: [FLAT, 22],
      29: [FLAT, 30.3], 27: [FLAT, 30.3], 32: [10.7, 27.9], 23: [16, 30.5], 35: [FLAT, 28.5], 38: [14.5, 28.5], 99: [17, 9.6], '09': [FLAT, 9.6], 46: [17, 30]
    };
    const bad = [];
    const seen = new Set();
    let ad = 0;
    for (const k of Object.keys(MODK)) {
      if (['s', 's32'].includes(k)) continue;
      const V = postVersions({ series: GAL, mods: [k], posts: 1 }, 0).filter(v => !/^..S$/.test(v[0]));
      ok(V.length, k + ' has an article');
      for (const [v, label] of V) {
        const L = model(mech(meshes(dev([k], { vers: { 0: v } })))),
          b = box(pts(L)),
          n = L.reduce((s, m) => s + m.pos.length / 9, 0);
        ok(n > 700 && n <= 9500, v + ' triangles ' + n);
        if (/ATN/.test(label)) {
          ad++;
          ok(/через адаптер/.test(label), label);
          const a = box(pts(L.filter(m => m.tag === 'Адаптер')));
          near(a.hi[0] - a.lo[0], 70.2, 0.1, v + ' the adapter');
          near(-a.lo[1], 11.8, 0.05, v + ' the adapter, level with the plate of AtlasDesign');
          continue;
        }
        seen.add(v);
        const W = v === '38' ? 87 : 71;
        for (const [x, y, t, m] of [
          [b.hi[0] - b.lo[0], W, 0.15, 'width'],
          [b.hi[2] - b.lo[2], W, 0.15, 'height'],
          [-b.lo[1], NEED[v][0], 0.25, 'the face'],
          [b.hi[1], NEED[v][1], 1.05, 'behind the finish']
        ])
          if (Math.abs(x - y) > t) bad.push(`${v} ${m}: ${x} vs ${y}`);
      }
    }
    ok(!bad.length, bad.join('; '));
    ok(Object.keys(NEED).every(v => seen.has(v)) && seen.size === Object.keys(NEED).length, 'the articles: ' + [...seen].join());
    ok(ad >= 9, 'the mechanisms of AtlasDesign in the adapter: ' + ad);

    // blocks: the faces side by side in one window, under the face of the frame; the keys and the lid stand out of it
    const SIZE = [83.5, 154.5, 225.5, 296.5, 367.5],
      MIX = ['s', 'rj', 'tv', 'hdmi', 'usb'];
    for (const orient of ['h', 'v'])
      for (let n = 1; n <= 5; n++) {
        const L = model(meshes(dev(MIX.slice(0, n), { orient }))),
          F = pts(frm(L)),
          b = box(F),
          W = orient === 'h' ? 0 : 2,
          H = 2 - W;
        near(b.hi[W] - b.lo[W], SIZE[n - 1], 0.05, n + orient + ' along');
        near(b.hi[H] - b.lo[H], 83.5, 0.05, n + orient + ' across');
        near(b.hi[1], 0, 0.01, 'the frame lies on the finish');
        near(-b.lo[1], 12, 0.01, 'the face of the frame');
        const face = box(pts(L.filter(m => m.tag === 'Накладка')));
        near(face.hi[W] - face.lo[W], 71 * n - 0.1, 0.1, n + orient + ' the faces fill the window');
        near(-face.lo[1], FLAT, 0.12, n + orient + ' the faces are 1,6 mm under the frame');
        // nothing of the frame between the posts higher than its bottom under the plates
        const mid = F.filter(p => Math.abs(p[W]) < 35.5 * n - 0.1 && Math.abs(p[H]) < 35);
        ok(Math.max(...mid.map(p => -p[1])) < 3, n + orient + ' no bars between the posts');
      }

    const spec = e => {
      const rows = {};
      XT.dev.spec(e, (t, k, init, f) => f((rows[k] = rows[k] || { ...init, q: 0, ids: [] })));
      return Object.values(rows).map(r => r.name + ' × ' + r.q);
    };
    const issues = e => {
      const r = [];
      mechCatalogIssues(e, (a, lvl, t) => r.push([lvl, t]));
      return r;
    };
    for (const [frame, n, L, H, col, art] of [
      ['std', 5, 367.5, 83.5, 'белый', 'GAL000105'],
      ['aqua', 2, 154.5, 83.5, 'белый', 'GAL440102'],
      ['pure', 5, 374, 90, 'металл алюминий', 'GAL312105']
    ]) {
      const e = dev(Array(n).fill(frame === 'aqua' ? 'swp' : 'blank'), { frame }),
        b = box(pts(frm(model(meshes(e)))));
      near(b.hi[0] - b.lo[0], L, 0.05, frame + ' width');
      near(b.hi[2] - b.lo[2], H, 0.05, frame + ' height');
      const s = spec(e)[0];
      ok(s.includes(art) && s.includes(col) && s.includes(`${String(L).replace('.', ',')} × ${String(H).replace('.', ',')} мм`), frame + ': ' + s);
      ok(blkPanel(e).includes(art) && !issues(e).length, frame + ' in the panel; ' + issues(e));
    }
    ok(/золото, GAL001602/.test(spec(dev(['s', 's'], { fcol: 'золото' }))[0]), 'the golden frame');

    // the articles, the colours, the versions
    const e = dev(['sw1', 's', 'tel'], { vers: { 0: '13S', 2: '81' }, term: '45S', col: 'карбон' });
    let s = spec(e);
    for (const x of ['Рамка 3-постовая горизонтальная 225,5 × 83,5 мм · Schneider ArtGallery, карбон, GAL001003 × 1', 'Выключатель 1-клавишный с подсветкой · Schneider ArtGallery, карбон, GAL001013S × 1'])
      ok(s.includes(x), x + ' | ' + s.join('; '));
    ok(s.some(x => /GAL001045S/.test(x)) && s.some(x => /RJ11 · Schneider AtlasDesign, карбон, ATN001081 × 1/.test(x)), s.join('; '));
    ok(s.includes('Адаптер для механизма AtlasDesign · Schneider ArtGallery, карбон, GAL001008 × 1'), 'the adapter: ' + s.join('; '));
    ok(meshes(e).some(m => m.tag === 'Шторки') && !meshes(dev(['s'], { term: '43' })).some(m => m.tag === 'Шторки'), 'the shutters by the article');
    const put = (p, v) => (setPathX(e, p, v), onBlockFieldSet(e, p, v));
    put('blk.mods.0', 'usb');
    ok(e.blk.vers[0] === '29', 'a new mechanism takes the first article of its series: ' + e.blk.vers[0]);
    put('blk.series', SERIES[0]);
    ok(!spec(e).some(x => /GAL|Адаптер/.test(x)) && spec(e).some(x => /ATN001029/.test(x)), 'back to AtlasDesign: ' + spec(e).join('; '));

    // what does not fit: IP20 in the frame IP44, the number of posts, the thermostat without a frame in a row, a colour the maker does not have
    const aq = dev(['sc', 'swp', 's'], { frame: 'aqua', col: 'алюминий' }),
      q = issues(aq).map(x => x[1]);
    ok(q.length === 2 && /на 3 поста/.test(q[0]) && /IP20/.test(q[1]) && /«Розетка 2К\+З»\. Своих/.test(q[1]), 'Aqua: ' + q);
    ok(spec(aq).some(x => /GAL440346/.test(x)) && spec(aq).some(x => /GAL440361/.test(x)) && meshes(aq).some(m => m.tag === 'Маркировка IP44'), spec(aq).join('; '));
    ok(!meshes(dev(['sc'])).some(m => m.tag === 'Маркировка IP44'), 'no mark on the ordinary one');
    const mono = dev(['therm'], { vers: { 0: '38' } });
    ok(!frm(meshes(mono)).length && spec(mono).some(x => /GAL000138/.test(x)) && !spec(mono).some(x => /Рамка/.test(x)), 'no frame: ' + spec(mono).join('; '));
    ok(/без рамки/.test(issues(dev(['therm', 's'], { vers: { 0: '38' } }))[0][1]), 'not in a row');
    ok(/мокко/.test(issues(dev(['therm'], { vers: { 0: '35' }, col: 'мокко' }))[0][1]), 'the thermostat is white or carbon');
    ok(!issues(dev(['s', 'sw1', 'dim'], { term: '45S', vers: { 1: '11', 2: '23' } })).length, 'nothing to say');
    const deep = e => {
      const r = [];
      mechDepthIssues(e, (a, lvl, t) => r.push(t));
      return r;
    };
    ok(!deep(dev(['sw1', 'rj', 'usb', 'su', 's'])).length, 'the box 40 is deep enough');

    // an old project: the material of the frame and the names as they were, drawn by the flat plate; nothing written to the block
    const old = dev(['s', 'sw2'], { series: 'Дизайн: стекло', col: undefined, fcol: 'стекло серое' });
    s = spec(old);
    ok(s[0] === 'Рамка 2-постовая горизонтальная 161 × 90 мм · Schneider ArtGallery · стекло, белый × 1', s[0]);
    ok(s.slice(1, 3).join() === 'Розетка 2К+З · Schneider ArtGallery, белый × 1,Выключатель 2-клавишный · Schneider ArtGallery, белый × 1', s.join('; '));
    ok(!('frame' in old.blk) && !('vers' in old.blk) && old.blk.fmat === 'glass' && /прежняя: стекло/.test(blkPanel(old)) && !issues(old).length, 'not changed');
    setPathX(old, 'blk.frame', 'std');
    onBlockFieldSet(old, 'blk.frame', 'std');
    ok(old.blk.fmat === 'plastic' && /GAL000102/.test(spec(old)[0]), 'a frame of the maker replaces the old material: ' + spec(old)[0]);
    const lat = dev(['s'], { col: 'латунь' });
    ok(lat.blk.col === 'латунь' && /латунь × 1$/.test(spec(lat)[0]) && /нет в каталоге/.test(blkPanel(lat)), 'an old colour stays');

    // AtlasDesign takes nothing of ArtGallery
    const at = dev(['s', 'sw1'], { series: SERIES[0] });
    near(box(pts(frm(model(meshes(at))))).hi[2], 41.5, 0.01, 'AtlasDesign');
    ok(spec(at)[0].includes('ATN000102') && !postVersions(at.blk, 1).some(v => /GAL/.test(v[1])), spec(at)[0]);
    console.log('ALL OK ag1 ArtGallery');
  } catch (e) {
    console.error(e);
    process.exit(1);
  }
})();
