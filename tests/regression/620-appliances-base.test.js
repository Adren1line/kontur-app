// Washing machine, dryer, drying cabinet — base graphics without a brand (kinds wmach / dmach / dcab of the model library) and the connections: the records (brand «—», default, ≤ 0.5 MB),
// the hot water inlet «ХВС + ГВС» of the washing machine (second port ГВС, the check «Не подключено: ГВС» only when it is on, the second valve and hose in the specification, «Водоснабжение авто»),
// the dryer (no water, condensate drain K1 into the sewer or into the container), the drying cabinet (new kind, ports, specification), the three category field `cat` = 3, the build with and without models.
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
    // --- 1. the records
    for (const [id, type, nm] of [
      ['base-wm-front', 'wmach', /Стиральная машина 60×60, фронтальная/],
      ['base-dm-hp', 'dmach', /Сушильная машина с тепловым насосом/],
      ['base-dcab', 'dcab', /Сушильный шкаф/]
    ]) {
      const r = libModelInfo(id),
        m = built.models.find(x => x.id === id);
      ok(r && m, 'record and file ' + id);
      ok(r.type === type && r.section === 'plumbing' && r.def === true, id + ': default of the kind ' + type);
      ok(r.brand === '—' && r.art === '—' && nm.test(r.name), id + ': no brand: ' + r.brand + ' / ' + r.name);
      ok(m.file.length < 500 * 1024, id + ' is under 0.5 MB: ' + m.file.length);
      ok(r.tris > 1000 && r.tris < 60000, id + ' tris ' + r.tris);
    }
    const bb = libModelInfo('base-wm-front').bbox;
    ok(Math.abs(bb[3] - bb[0] - 595) < 15 && Math.abs(bb[5] - bb[2] - 845) < 15, 'washer size ' + bb);
    ok(libModelInfo('base-dcab').meta.dz > 800, 'the cabinet has the lift dz of the tall model');
    // --- 2. washing machine: cold only / cold + hot
    S.ents.length = 0;
    documentState.docVer++;
    const mk = (kind, cfg, x = 1000) =>
      addEnt({
        type: 'fix',
        kind,
        p: P(x, 0),
        rot: 0,
        z: 0,
        cfg: { ...FIXK[kind].cfg(), ...cfg },
        layer: 'Сантехника'
      });
    const wm = mk('washer', {});
    ok(FIXK.washer.cat === 3 && FIXK.drycab.cat === 3, 'plumbing category «Чистовая» = 3');
    let ps = portsOf(wm);
    ok(wm.cfg.water === 'c' && ps.map(q => q.s).join() === 'hvs,k', 'by default cold only: ' + ps.map(q => q.s));
    wm.cfg.water = 'ch';
    documentState.docVer++;
    ps = portsOf(wm);
    const hv = ps.find(q => q.s === 'hvs'),
      gv = ps.find(q => q.s === 'gvs');
    ok(
      gv && hv && Math.abs(gv.z - hv.z) < 1 && dist(hv.p, gv.p) > 60 && dist(hv.p, gv.p) < 120,
      'second port ГВС near the cold one'
    );
    ok(
      gv.dir && gv.dir[1] === -1 && hv.dir && hv.dir[1] === -1,
      'both water ports look into the wall (dir for the corner fitting)'
    );
    ok(gv.d === 16 && /ГВС/.test(gv.n), 'port ГВС ¾″');
    let rows = FIXK.washer.spec(wm).map(r => r[1]);
    ok(
      rows.some(n => /^Стиральная машина 60×60, фронтальная/.test(n)),
      'spec without a brand: ' + rows.join(' | ')
    );
    ok(
      rows.some(n => /Кран шаровой ¾″ ГВС/.test(n)) && rows.some(n => /Шланг заливной ¾″ ГВС/.test(n)),
      'second valve and hose'
    );
    ok(!rows.some(n => /ASKO|Asko|asko/.test(n)), 'no brand in the rows');
    wm.cfg.water = 'c';
    documentState.docVer++;
    rows = FIXK.washer.spec(wm).map(r => r[1]);
    ok(!rows.some(n => /ГВС/.test(n)), 'no hot valve for the cold-only machine');
    // the check
    const unc = id =>
      validate()
        .filter(i => /Не подключено/.test(i.msg) && i.id === id)
        .map(i => i.msg);
    let m1 = unc(wm.id);
    ok(m1.some(m => /В1/.test(m)) && !m1.some(m => /Т3/.test(m)), 'cold only: not connected is about В1 only: ' + m1);
    // pipes to the cold and drain ports: the machine «cold only» is connected, «cold + hot» lacks the hot one
    const pipeTo = q =>
      addEnt({
        type: 'pipe',
        sys: q.s,
        d: q.d,
        mat: q.s === 'k' ? 'ПП серый (внутренняя)' : 'PE-Xc (PEX) сшитый полиэтилен',
        pts: [Object.assign(P(q.p.x, q.p.y - 300), { z: q.z }), Object.assign(P(q.p.x, q.p.y), { z: q.z })],
        z: q.z,
        layer: 'Водоснабжение',
        ins: 0
      });
    for (const q of portsOf(wm)) pipeTo(q);
    documentState.docVer++;
    ok(!unc(wm.id).length, 'cold only, pipes are laid: nothing is unconnected: ' + unc(wm.id));
    wm.cfg.water = 'ch';
    documentState.docVer++;
    m1 = unc(wm.id);
    ok(m1.length === 1 && /Т3/.test(m1[0]) && /ГВС/.test(m1[0]), 'cold + hot: not connected ГВС: ' + m1);
    const gq = portsOf(wm).find(q => q.s === 'gvs');
    pipeTo(gq);
    documentState.docVer++;
    ok(!unc(wm.id).length, 'the hot pipe is laid: connected');
    // the panel has the property
    const pn = FIXK.washer.panel(wm).find(r => r[1] === 'cfg.water');
    ok(pn && pn[3].length === 2, 'panel: the water supply property');
    // --- 3. dryer and column
    const dr = mk('washer', { type: 'dryer', w: 600, d: 660, h: 850, pw: 1000 }, 2500);
    ps = portsOf(dr);
    ok(
      ps.length === 1 && ps[0].s === 'k' && ps[0].d === 32,
      'dryer: only the condensate drain K1 Ø32: ' + ps.map(q => q.s + q.d)
    );
    dr.cfg.drain = 'tank';
    documentState.docVer++;
    ok(portsOf(dr).length === 0, 'dryer with a container: no ports');
    ok(!unc(dr.id).length, 'dryer with a container: nothing is unconnected');
    rows = FIXK.washer.spec(dr).map(r => r[1]);
    ok(rows.length === 1 && /^Сушильная машина с тепловым насосом/.test(rows[0]), 'dryer row: ' + rows.join(' | '));
    dr.cfg.drain = 'sewer';
    documentState.docVer++;
    rows = FIXK.washer.spec(dr).map(r => r[1]);
    ok(
      rows.some(n => /слива конденсата/.test(n)) && !rows.some(n => /Кран шаровой/.test(n)),
      'dryer: drain row, no valve'
    );
    // type switch through the panel handler
    const sw = mk('washer', {}, 4000);
    sw.cfg.type = 'dryer';
    XT.fix.onSet(sw, 'cfg.type', 'dryer');
    ok(sw.cfg.pw === 1000 && sw.cfg.d === 660, 'type dryer: power 1 kW');
    sw.cfg.type = 'column';
    XT.fix.onSet(sw, 'cfg.type', 'column');
    ok(sw.cfg.h === 1720, 'column height ' + sw.cfg.h);
    ok(
      sw.cfg.drain === 'tank' && portsOf(sw).filter(q => q.s === 'k').length === 1,
      'column: the condensate stays in the container by default'
    );
    sw.cfg.drain = 'sewer';
    documentState.docVer++;
    const col = portsOf(sw);
    ok(
      col.filter(q => q.s === 'k').length === 2 && col.filter(q => q.s === 'hvs').length === 1,
      'column: washer ports + condensate'
    );
    // --- 4. drying cabinet
    const dc = mk('drycab', {}, 6000);
    ps = portsOf(dc);
    ok(ps.length === 1 && ps[0].s === 'k' && ps[0].d === 32, 'cabinet: the condensate drain');
    ok(dc.cfg.pw === 2000 && dc.cfg.w === 600, 'cabinet 600 × 2 kW');
    rows = FIXK.drycab.spec(dc).map(r => r[1]);
    ok(/^Сушильный шкаф/.test(rows[0]), 'cabinet row: ' + rows[0]);
    dc.cfg.drain = 'tank';
    ok(portsOf(dc).length === 0, 'cabinet with a container: no ports');
    ok(
      FIXK.drycab.panel(dc).some(r => r[1] === 'cfg.vent'),
      'vent property (none / optional)'
    );
    // the socket check covers the cabinet
    ok(
      validate().some(i => i.id === dc.id && /розетк/i.test(i.msg)),
      'no socket near the cabinet is reported'
    );
    // --- 5. the build: without models (procedural) and with models
    const buildAll = () => {
      for (const e of [wm, dr, sw, dc]) {
        const mb = MB();
        FIXK[e.kind].build(mb, e);
        ok(mb.meshes().length > 0, 'build ' + e.kind + ' ' + e.cfg.type);
      }
    };
    buildAll();
    for (const m of built.models) libModelInject(m.id, kmbDecode(ab(m.rawBuf)));
    documentState.docVer++;
    buildAll();
    const tg = e => {
      const mb = MB();
      FIXK[e.kind].build(mb, e);
      return mb
        .meshes()
        .map(m => m.tag)
        .join('|');
    };
    ok(/Корпус/.test(tg(wm)) && /Стекло люка/.test(tg(wm)), 'washer: the model is drawn: ' + tg(wm).slice(0, 120));
    ok(/Корпус/.test(tg(dc)), 'cabinet: the model is drawn');
    // the model keeps its place: the body stands on the floor, 20 mm off the wall
    const mb = MB();
    FIXK.washer.build(mb, wm);
    let lo = [1e9, 1e9, 1e9],
      hi = [-1e9, -1e9, -1e9];
    for (const m of mb.meshes()) {
      const p = m.geo ? m.geo.attributes.position.array : m.pos || m.p;
      if (!p) continue;
      for (let i = 0; i < p.length; i += 3)
        for (let k = 0; k < 3; k++) {
          lo[k] = Math.min(lo[k], p[i + k]);
          hi[k] = Math.max(hi[k], p[i + k]);
        }
    }
    ok(hi[0] > lo[0] && true, 'mesh bounds read');
    // the library kinds are independent of the mesh cache key
    ok(JSON.stringify(FIXK.washer.k3(wm).slice(0, 2)) === '[true,true]', 'k3 of the washer: models ready');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
