// The thermostats of the three series (th1): the outlines and the depth by the passports, the glass and the shining signs, their colours by the colour of the mechanism; the device without a
// frame (AtlasDesign 138, ArtGallery ..38) stands alone: it is not offered in a row, a grown block and the button of the remark change it for the ordinary one; the rows of the
// specification; BTicino 4441 in both ways of installation, without a cover of its own; the depth of the box.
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
    baker
      .findModels(path.join(ROOT, 'models', 'src', 'electrical'))
      .filter(k => /^(backbox|mech)/.test(k.json.type))
      .forEach(x => libModelInject(x.json.id, kmbDecode(ab(baker.buildModel(x.dir, x.json).kmb))));
    S.ents.length = 0;
    S.wtypes.push({ id: 'wt_th1', kind: 'layers', layers: [{ m: 'Газобетон D500', th: 200 }], name: 'Газобетон 200', auto: false });
    addEnt({ type: 'wall', a: P(0, 0), b: P(6000, 0), th: 200, h: 2700, z: 0, wt: 'wt_th1', layer: 'Стены' });
    const [AT, GAL] = SERIES,
      BT = 'BTicino Living Now';
    const dev = (series, mods, o = {}) => {
      const e = addEnt({ type: 'dev', kind: 'sock1', p: P(2000, 100), rot: 0, z: 600, group: 1, layer: 'Электрика', blk: { posts: mods.length, orient: 'h', series, col: 'белый', mods, box: 'auto', ...o } });
      uiHooks.onChanged();
      documentState.docVer++;
      return e;
    };
    sceneState.raw = true;
    const near3 = e => blkMeshes(e).raw.filter(m => m.lod === 'n' && !/^Подрозетник/.test(m.tag || ''));
    const box = L => {
      const lo = [1e9, 1e9, 1e9],
        hi = [-1e9, -1e9, -1e9];
      for (const m of L) for (let i = 0; i < m.pos.length; i++) (lo[i % 3] = Math.min(lo[i % 3], m.pos[i])), (hi[i % 3] = Math.max(hi[i % 3], m.pos[i]));
      return { w: hi[0] - lo[0], h: hi[2] - lo[2], front: -lo[1], back: hi[1] };
    };
    const hex = m => '#' + Array.from(m.color).map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
    const by = (L, t) => L.filter(m => (m.tag || '').startsWith(t));
    const spec = e => {
      const rows = {};
      XT.dev.spec(e, (t, k, init, f) => f((rows[k] = rows[k] || { ...init, q: 0, ids: [] })));
      return Object.values(rows).map(r => r.name + ' × ' + r.q);
    };
    const issues = e => {
      const r = [];
      mechCatalogIssues(e, (a, lvl, t, p, acts) => r.push({ lvl, t, acts: acts || [] }));
      return r;
    };
    // the sizes: [series, version, side, front, back]
    for (const [ser, v, w, front, back] of [
      [GAL, '38', 87, 14.5, 28.5],
      [GAL, '35', 83.5, 12, 28.5],
      [AT, '38', 86, 17, 26],
      [AT, '35', 83, 17.9, 33.6]
    ]) {
      const L = near3(dev(ser, ['therm'], { vers: { 0: v } })),
        b = box(L);
      near(b.w, w, 0.1, ser + v + ' width');
      near(b.h, w, 0.1, ser + v + ' height');
      near(b.front, front, 0.15, ser + v + ' the face');
      near(b.back, back, 0.15, ser + v + ' the depth');
      const n = L.reduce((s, m) => s + m.pos.length / 9, 0);
      ok(n < 9000, ser + v + ' triangles ' + n);
    }
    // the glass and the light: the colours by the mechanism, a dark face — light signs
    const lum = h => parseInt(h.slice(1, 3), 16) + parseInt(h.slice(3, 5), 16) + parseInt(h.slice(5, 7), 16);
    for (const v of ['38', '35'])
      for (const col of ['белый', 'карбон']) {
        const L = near3(dev(GAL, ['therm'], { vers: { 0: v }, col })),
          g = by(L, 'Стекло лица')[0],
          s = by(L, 'Экран: светящиеся знаки')[0];
        ok(g.surf && g.surf.k === 'glass' && s.surf && s.surf.k === 'lit', v + col + ': glass and light');
        ok(lum(hex(s)) - lum(hex(g)) > 140, `${v} ${col}: the signs are lighter than the glass: ${hex(s)} ${hex(g)}`);
        ok(col === 'карбон' ? lum(hex(g)) < 120 : lum(hex(g)) > 450, v + col + ' glass ' + hex(g));
      }
    ok(by(near3(dev(GAL, ['therm'], { vers: { 0: '35' } })), 'Экран: зелёный значок').length === 1, 'the green sign of ..35');
    // the relief scale in the colour of the plate, a little darker
    for (const col of ['белый', 'мокко']) {
      const L = near3(dev(AT, ['therm'], { vers: { 0: '35' }, col })),
        d = lum(hex(by(L, 'Накладка')[0])) - lum(hex(by(L, 'Шкала')[0]));
      ok(d > 40 && d < 160, col + ': the scale ' + d);
    }
    ok(by(near3(dev(AT, ['therm'], { vers: { 0: '38' } })), 'Экран')[0].surf.k === 'lit', 'the screen of ATN000138 shines');
    ok(!near3(dev(AT, ['s', 'sw1', 'rj'])).some(m => m.surf), 'the other mechanisms are as they were');

    // alone — both kinds, in a row — the ordinary one only
    for (const [ser, art] of [
      [GAL, 'GAL'],
      [AT, 'ATN']
    ]) {
      const one = postVersions({ series: ser, mods: ['therm'], posts: 1 }, 0),
        row = postVersions({ series: ser, mods: ['s', 'therm'], posts: 2 }, 1);
      ok(one.length === 2 && one[0][0] === '35' && one[1][0] === '38' && row.length === 1 && row[0][0] === '35', art + ': ' + one + ' | ' + row);
      const e = dev(ser, ['therm'], { vers: { 0: '38' } });
      let s = spec(e);
      ok(!s.some(x => /Рамка/.test(x)) && s.some(x => x.includes(art + '000138')), 'no frame: ' + s.join('; '));
      ok(!issues(e).length && blkPanel(e).includes(art === 'GAL' ? '87 × 87 мм' : '86 × 86 мм'), 'alone — all is well ' + issues(e).map(x => x.t));
      // the block grows
      setPathX(e, 'blk.posts', '2');
      onBlockFieldSet(e, 'blk.posts', '2');
      ok(e.blk.vers[0] === '35' && e.blk.vers[1] === '35' && !issues(e).length, 'a grown block: ' + JSON.stringify(e.blk.vers));
      s = spec(e);
      ok(s.some(x => /Рамка 2/.test(x)), s.join('; '));
      // an old project: the remark with the button
      const old = dev(ser, ['s', 'therm'], { vers: { 1: '38' } }),
        q = issues(old);
      ok(q.length === 1 && /без рамки/.test(q[0].t) && q[0].acts.length === 1 && q[0].acts[0].l.includes('35'), 'the remark: ' + JSON.stringify(q));
      ok(postVersions(old.blk, 1).some(x => x[0] === '38'), 'the chosen one stays in the list');
      q[0].acts[0].run();
      ok(old.blk.vers[1] === '35' && !issues(old).length, 'the button');
      // nothing chosen in a row — the ordinary one
      near(box(near3(dev(ser, ['therm', 's']))).h, ser === GAL ? 83.5 : 83, 0.1, 'the default in a row');
    }
    ok(issues(dev(AT, ['therm'], { vers: { 0: '38' }, col: 'мокко' })).some(x => /мокко/.test(x.t)), 'ATN000138 is white only');

    // BTicino in both ways
    const r = dev(BT, ['therm'], { inst: 'round', sup: 1, vers: { 0: 'K•4441' } }),
      t = dev(BT, ['blank', 'therm'], { inst: 'bt', sup: 3, vers: { 1: 'K•4441' }, col: 'песочный' });
    for (const [e, art] of [
      [r, 'KW4441'],
      [t, 'KM4441']
    ]) {
      const s = spec(e);
      ok(s.filter(x => x.includes(art)).length === 1 && !issues(e).length, s.join('; ') + issues(e).map(x => x.t));
      ok(!s.some(x => /undefined|null|NaN/.test(x)), s.join('; '));
      const L = near3(e),
        g = by(L, 'Стекло лица');
      near(box(g).w, 44.9, 0.1, 'two modules');
      near(box(g).h, 86, 0.1, 'the height');
      ok(by(L, 'Экран: светящиеся знаки')[0].surf.k === 'lit', 'the digits shine');
      ok(/4441/.test(blkPanel(e)), 'in the panel');
    }
    ok(spec(r).filter(x => /^Клавиша/.test(x)).length === 0 && spec(t).filter(x => /^Клавиша/.test(x)).length === 1, 'its face is not a separate cover');
    const deep = [];
    mechDepthIssues(r, (a, l, x) => deep.push(x));
    ok(deep.length === 1 && /Термостат/.test(deep[0]), 'a deeper round box is needed: ' + deep);
    deep.length = 0;
    mechDepthIssues(t, (a, l, x) => deep.push(x));
    ok(!deep.length, 'the box 503E is deep enough: ' + deep);

    // from afar: the digits over the glass, not a dark spot
    for (const e of [dev(GAL, ['therm'], { vers: { 0: '38' } }), dev(GAL, ['therm'], { vers: { 0: '35' }, col: 'карбон' }), dev(AT, ['therm'], { vers: { 0: '38' } }), r]) {
      const F = blkMeshes(e).raw.filter(m => m.lod === 'f');
      ok(new Set(F.map(hex)).size >= 3, 'the stand-in has a screen and digits');
    }
    console.log('ALL OK th1 thermostats');
  } catch (e) {
    console.error(e);
    process.exit(1);
  }
})();
