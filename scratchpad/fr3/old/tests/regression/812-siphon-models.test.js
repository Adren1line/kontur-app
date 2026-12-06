// Models of the manufacturer instead of the generated graphics (owner rule 2026-12-05): the Viega Advantix Vario drain (profile section stretched to the cut length, end pieces, siphon, legs),
// the siphons of basins (Grohe open / McAlpine in a vanity), the built-in siphon Alca APS6 of the washing machine, the drain and overflow kit Viega Multiplex of a built-in bath. The ports, the heights,
// the checks and the bill of materials stay; the old procedural graphics are gone (no models loaded — nothing of them is drawn); an old project (cfg without new fields) is built.
(async () => {
  try {
    const path = require('path'),
      fs = require('fs');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    await new Promise(r => setTimeout(r, 500));
    const ROOT = path.join(__dirname, '..', '..');
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    const load = id => {
      const x = baker.findModels(path.join(ROOT, 'models', 'src')).find(k => k.json.id === id);
      ok(x, 'no source of ' + id);
      libModelInject(id, kmbDecode(ab(baker.buildModel(x.dir, x.json).kmb)));
    };
    const layer = ensureLayer('Сантехника');
    const mk = (kind, cfg, p = P(300, 300), z = 0) =>
      addEnt({ type: 'fix', kind, p, rot: 0, z, cfg: { ...FIXK[kind].cfg(), ...cfg }, layer });
    const build = e => {
      const mb = MB(xfLocal(e, e.z || 0));
      FIXK[e.kind].build(mb, e);
      // the meshes are in the world frame: bring x and y to the frame of the fixture (unrotated: local y is the world -y)
      return mb.meshes().map(m => {
        const pos = Float32Array.from(m.pos);
        for (let i = 0; i < pos.length; i += 3) {
          pos[i] -= e.p.x;
          pos[i + 1] = e.p.y - pos[i + 1]; // local y runs out of the wall: the world -y
        }
        return { tag: m.tag, pos };
      });
    };
    const ext = (ms, f = () => true) => {
      const lo = [1e9, 1e9, 1e9],
        hi = [-1e9, -1e9, -1e9];
      for (const m of ms.filter(f))
        for (let i = 0; i < m.pos.length; i += 3)
          for (let k = 0; k < 3; k++) {
            lo[k] = Math.min(lo[k], m.pos[i + k]);
            hi[k] = Math.max(hi[k], m.pos[i + k]);
          }
      return { lo, hi };
    };
    const tagged = (ms, re) => ms.filter(m => re.test(m.tag || ''));
    // --- 0. the records
    for (const [id, type] of [
      ['grohe-siphon-open', 'wsif'],
      ['mcalpine-siphon-closed', 'wsif'],
      ['alca-aps6', 'wmsif'],
      ['viega-multiplex', 'bsif'],
      ['viega-vario-70', 'vdr'],
      ['viega-vario-70-leg', 'vleg']
    ]) {
      const r = libModelInfo(id);
      ok(r && r.type === type && r.section === 'plumbing', id + ': the record of type ' + type);
      ok(r.art === 'уточнить', id + ': the article is not known — «уточнить»');
      ok(r.tris > 0 && r.tris < 25000, id + ': simplified (' + r.tris + ' triangles)');
    }
    const vr = libModelInfo('viega-vario-70');
    ok(
      vr.profile && Math.abs(vr.profile.len - 1202) < 0.5 && vr.parts.includes('sif'),
      'the section of the profile of 1202 mm'
    );
    near(libModelInfo('grohe-siphon-open').bbox[5], 0, 0.1, 'Grohe: the seat of the basin drain is z = 0');
    // --- 1. the Vario drain
    const t = S.ents.find(e => e.type === 'text' && /Гостиная|Санузел|Ванная/.test(e.s));
    const pin = t ? t.p : P(250, 1150);
    const poly = roomPolyAt(pin);
    const fz = addFloorZ(poly || [P(0, 0), P(3000, 0), P(3000, 2500), P(0, 2500)], 'wet', pin);
    const c0 = polyCentroid(fz.pts);
    const top0 = floorAt(c0).slabTop;
    const dr = mk('fdrain', { model: 'vario', L: 800 }, c0);
    const H0 = drainH(dr),
      ports0 = JSON.stringify(FIXK.fdrain.ports(dr)),
      spec0 = JSON.stringify(FIXK.fdrain.spec(dr));
    ok(H0 === 95, 'the mounting height of Vario stays 95: ' + H0);
    ok(build(dr).length === 0, 'no models — nothing of the old graphics is drawn');
    for (const id of ['viega-vario-70', 'viega-vario-70-leg']) load(id);
    const z = floorAt(c0).ffl - (dr.z || 0);
    for (const L of [300, 800, 1200]) {
      dr.cfg.L = L;
      documentState.docVer++;
      const ms = build(dr);
      ok(ms.length > 0, 'Vario ' + L + ': built');
      ok(
        !tagged(ms, /Корпус лотка|Монтажные ножки|Щель стока|Гидроизоляционная манжета/).length,
        'Vario ' + L + ': no old procedural parts'
      );
      const ch = ext(ms, m => /профиль|торец/.test(m.tag || ''));
      near(ch.hi[2], z, 0.2, 'Vario ' + L + ': the top of the profile is the level of the floor');
      near(ch.hi[0] - ch.lo[0], L + 90, 1.5, 'Vario ' + L + ': the channel is the cut length plus two end pieces');
      near((ch.hi[0] + ch.lo[0]) / 2, 0, 1, 'Vario ' + L + ': centred');
      const legs = tagged(ms, /Опора Viega Vario: стопа/);
      const xs = [];
      for (const m of legs) for (let i = 0; i < m.pos.length; i += 3) xs.push(m.pos[i]);
      xs.sort((a, b) => a - b);
      let nLegs = xs.length ? 1 : 0;
      for (let i = 1; i < xs.length; i++) if (xs[i] - xs[i - 1] > 40) nLegs++;
      ok(nLegs === (L >= 822 ? 4 : 2), `Vario ${L}: legs ${nLegs}`);
      near(
        ext(legs).lo[2],
        floorAt(c0).slabTop - (dr.z || 0) + 0.8,
        0.3,
        'Vario ' + L + ': the foot of the legs stands on the slab'
      );
      const sf = ext(ms, m => /сифон/.test(m.tag || ''));
      near(
        sf.hi[0] - sf.lo[0] > 100 ? (sf.hi[0] + sf.lo[0]) / 2 : 0,
        0,
        160,
        'Vario ' + L + ': the siphon is in the middle'
      );
    }
    dr.cfg.L = 800;
    ok(JSON.stringify(FIXK.fdrain.ports(dr)) === ports0, 'the ports of Vario are in their places');
    ok(JSON.stringify(FIXK.fdrain.spec(dr)) === spec0, 'the bill of materials of Vario is the same');
    ok(
      FIXK.fdrain.panel(dr).some(r => /Набор по модели/.test(r[0])),
      'the panel shows the kit height of the model'
    );
    // an old project: a drain of the old file has no new fields
    const old = mk('fdrain', { model: 'vario', L: 1000 }, c0);
    delete old.cfg.sd;
    ok(build(old).length > 0, 'an old Vario drain is built');
    old.deleted = true;
    dr.deleted = true;
    // the other generator drains still have their graphics (no models for them)
    const cl = mk('fdrain', { model: 'cleviva', L: 800 }, c0);
    ok(tagged(build(cl), /Корпус лотка/).length > 0, 'Cleviva keeps the generator graphics');
    cl.deleted = true;
    // --- 2. the siphons of basins
    const sinkCfg = { w: 600, d: 460, h: 850 };
    const sk = mk('sink', { ...sinkCfg, type: 'wall' }, P(2000, 300));
    ok(
      !tagged(build(sk), /Сифон/).length && !tagged(build(sk), /бутылочный/).length,
      'basin without the models: no stand-in siphon'
    );
    load('grohe-siphon-open');
    load('mcalpine-siphon-closed');
    const by = 460 * 0.52;
    for (const [ty, re, other] of [
      ['wall', /Grohe/, /McAlpine/],
      ['top', /Grohe/, /McAlpine/],
      ['cab', /McAlpine/, /Grohe/]
    ]) {
      const e = mk('sink', { ...sinkCfg, type: ty }, P(2000, 300));
      const ms = build(e);
      const tr = tagged(ms, re),
        zt = ty === 'top' ? 850 - 30 : 850 - 138;
      ok(tr.length > 0 && !tagged(ms, other).length, `basin ${ty}: the siphon of its mounting`);
      ok(!tagged(ms, /бутылочный|Отражатель/).length, `basin ${ty}: no old procedural trap`);
      const x = ext(tr);
      near(x.hi[2], zt, 0.3, `basin ${ty}: the top of the siphon at the drain`);
      near(x.hi[1], by + 28, 30, `basin ${ty}: the drain axis`);
      const zo = tagged(ms, /Труба сифона/).length ? 1 : 0;
      void zo;
      near(x.lo[1], 0, 0.6, `basin ${ty}: the end of the outlet is at the wall face`);
      const P_ = FIXK.sink.ports(e).find(q => q.s === 'k');
      ok(P_ && P_.x === 0 && P_.y === 0 && P_.z === 450, 'the sewer port of the basin is where it was');
      ok(
        FIXK.sink.spec(e).some(r => r[0] === 'sf50'),
        'the bill of materials keeps the siphon'
      );
      e.deleted = true;
    }
    sk.deleted = true;
    // --- 3. the built-in siphon of the washing machine
    const wm = mk('washer', { type: 'front', water: 'c', sup: 'in' }, P(2600, 300));
    const msw0 = build(wm);
    ok(!tagged(msw0, /Сифон для стиральной машины/).length, 'washer without the model: no stand-in box');
    load('alca-aps6');
    documentState.docVer++;
    const msw = build(wm);
    ok(tagged(msw, /Сифон Alca APS6/).length > 0, 'washer: the siphon Alca APS6 from the model');
    ok(!tagged(msw, /Сифон для стиральной машины/).length, 'washer: no old box');
    const sx = ext(tagged(msw, /Alca APS6: лицевая плита/));
    near(sx.hi[1] - sx.lo[1], 5, 1.5, 'washer: the plate is 5 mm thick');
    const wp = FIXK.washer.ports(wm).filter(q => q.s === 'k');
    ok(wp.length === 1 && wp[0].d === 50, 'washer: the sewer port is the same');
    ok(FIXK.washer.spec(wm).length > 0, 'washer: the bill of materials is built');
    wm.deleted = true;
    // --- 4. the kit of the built-in bath
    const bt = mk('bath', { type: 'built', w: 1700, d: 750, h: 600 }, P(300, 2200));
    const msb0 = build(bt);
    ok(
      !tagged(msb0, /Слив-перелив/).length && !tagged(msb0, /Viega Multiplex/).length,
      'bath without the model: no stand-in drain'
    );
    const bp0 = JSON.stringify(FIXK.bath.ports(bt)),
      bs0 = JSON.stringify(FIXK.bath.spec(bt));
    load('viega-multiplex');
    documentState.docVer++;
    const msb = build(bt);
    const sif = tagged(msb, /Multiplex: корпус/),
      hd = tagged(msb, /накладка перелива/);
    ok(sif.length > 0 && hd.length > 0, 'bath: the siphon and the cover of the overflow from the model');
    ok(!tagged(msb, /Слив-перелив/).length, 'bath: the old drain and overflow cylinders are gone');
    const dp = FIXK.bath.ports(bt)[0];
    const sxb = ext(sif);
    ok(
      sxb.lo[0] <= dp.x && dp.x <= sxb.hi[0] && Math.abs(sxb.hi[2] - (600 - 430)) < 3,
      'bath: the strainer under the drain at the bowl bottom'
    );
    ok(
      JSON.stringify(FIXK.bath.ports(bt)) === bp0 && JSON.stringify(FIXK.bath.spec(bt)) === bs0,
      'bath: ports and bill of materials as before'
    );
    const hx = ext(hd);
    near((hx.lo[2] + hx.hi[2]) / 2, 505, 60, 'bath: the cover of the overflow at the overflow height');
    // a free-standing bath has the floor outlet of its own: no kit
    const fb = mk('bath', { type: 'free', w: 1700, d: 750, h: 600 }, P(300, 3200));
    ok(!tagged(build(fb), /Multiplex/).length, 'free-standing bath: no kit for built-in baths');
    fb.deleted = true;
    bt.deleted = true;
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack || e.message);
  }
})();
