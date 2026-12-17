// av7: the choice of the AVENTOS lift in the kitchen (the wall modules with a flap) and in the sheet furniture, as in the casework (aventos.js: R13 — the same fields avLiftFields,
// avHint, avChecks, avBill): the data (the sizes of the flap), the fields of the choice (the kind, the mechanism with «рекомендуется», the lever, the weight of the handle), the checks, the
// specification (no choice — the old row; «нет» — no row; a kind — the set), the model of the mechanism on both side panels of the kitchen module (by the instruction of Blum, as 1441),
// an old project (no keys) builds as before.
(async () => {
  try {
    const fs = require('fs'),
      path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    const ROOT = path.join(__dirname, '..', '..');
    const built = require(path.join(ROOT, 'tools', 'models.js')).buildAll();
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    const inj = id => libModelInject(id, kmbDecode(ab(built.models.find(x => x.id === id).rawBuf)));
    // ---- the shared fields: the same html for any window
    const F = { sel: (l, k, v, o) => `<sel ${k}=${v}>${o.map(x => x[0] + ':' + x[1]).join('|')}</sel>`, num: (l, k, v) => `<num ${k}=${v}>`, esc: s => s };
    const h0 = avLiftFields({ lift: '' }, null, F);
    ok(/<sel lift=>/.test(h0) && !/liftArt/.test(h0), 'no kind: only the kind');
    const h1 = avLiftFields({ lift: 'hk', liftArt: '22K2300', liftHg: 0.4 }, { KH: 450, KB: 900, FG: 5 }, F);
    ok(/<sel liftArt=22K2300>/.test(h1) && /рекомендуется/.test(h1) && /<num liftHg=0.4>/.test(h1) && /LF = KH × FG/.test(h1), 'HK: mechanism, recommended, handle, hint');
    ok(/<sel liftArm=/.test(avLiftFields({ lift: 'hl' }, { KH: 450, KB: 900, FG: 5 }, F)), 'HL: the lever');
    const cfg0 = { lift: 'hk', liftArt: 'x', liftArm: 'y' };
    avFieldChanged(cfg0, 'liftArt');
    ok(cfg0.liftArt === 'x', 'another key: kept');
    avFieldChanged(cfg0, 'lift');
    ok(cfg0.liftArt === '' && cfg0.liftArm === '', 'a new kind clears the articles');
    // ---- the kitchen
    window.__legacySample = false;
    sample('villa');
    S.ents.length = 0;
    const kc = { ...kitDefaults(), handle: 'bar' };
    const k = addEnt({ type: 'kitchen', runs: [{ a: P(0, 0), b: P(1200, 0) }], cfg: kc, mods: [], layer: ensureLayer('Мебель') });
    kitAutofill(k);
    const it0 = kitLayout(k).items.find(q => q.row === 'up' && !q.m.parts && q.m.kind !== 'wgap');
    it0.m.kind = 'w_lift';
    it0.m.w = 900;
    const FL = kitFlaps(k);
    ok(FL.length === 1 && FL[0].f.kind === 'flap', 'one flap of the kitchen: ' + FL.length);
    const d = kitLiftDims(k, FL[0].f, 900);
    near(d.KH, k.cfg.wallH, 0.01, 'KH = the flap and a gap = the height of the wall module');
    near(d.LW, 900 - 32, 0.01, 'the inner width');
    ok(d.FG > 5 && d.FG < 15 && d.HG === 0 && d.push === false, 'the weight of the front by the program data: ' + JSON.stringify(d));
    const rows = () => kitHardware(k);
    const names = () => rows().map(r => r.n || r[0]);
    ok(names().some(n => /AVENTOS (HF|HK top)/.test(n)), 'no choice: the old row: ' + names().filter(n => /AVENTOS/.test(n)));
    k.cfg.lift = 'none';
    ok(!names().some(n => /AVENTOS/.test(n)), '«нет»: no AVENTOS row');
    k.cfg.lift = 'hk';
    k.cfg.liftArt = '22K2300';
    const r1 = rows().find(r => /AVENTOS HK top 22K2300 — силовые механизмы/.test(r.n || r[0]));
    ok(r1, 'HK: the set of the mechanisms: ' + names().filter(n => /AVENTOS|22K/.test(n)));
    ok(!names().some(n => /\(подъёмник\)|складной подъёмник/.test(n)), 'HK: the old row is replaced');
    // checks: the power factor of the chosen set (a warning, not a ban)
    const ck = () => kitChecks(k).map(c => c[1]).filter(t => /AVENTOS|подъёмник/i.test(t));
    k.cfg.liftArt = '22K2300';
    const w1 = kitChecks(k).filter(c => /LF = \d+ вне диапазона|высота корпуса/.test(c[1]));
    const h = avHint('hk', kitLiftDims(k, FL[0].f, 900));
    if (h.rec && h.rec !== '22K2300') ok(w1.length > 0 && w1.every(c => c[0] === 'warn'), 'HK: LF out of the chosen set: ' + JSON.stringify(kitChecks(k)));
    k.cfg.liftArt = h.rec || '22K2300';
    ok(!kitChecks(k).some(c => /LF = \d+ вне диапазона/.test(c[1])), 'the recommended set: no warning');
    k.cfg.lift = 'hl';
    k.cfg.liftArt = '22L2510';
    k.cfg.liftArm = '22L3800';
    ok(kitChecks(k).some(c => /высота корпуса 7\d\d мм вне диапазона каталога \(300–580/.test(c[1])), 'HL at 720: out of the range');
    // the model of the mechanism on both side panels, by the instruction of Blum (as 1441: HK top — 3 mm under the top panel, the front end at the front edge)
    k.cfg.lift = 'hk';
    k.cfg.liftArt = '22K2300';
    const tagOf = re => ms => ms.filter(m => re.test(m.tag || ''));
    const box = ms => {
      const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
      for (const m of ms)
        for (let i = 0; i < m.pos.length; i += 3)
          for (let a = 0; a < 3; a++) {
            b[a] = Math.min(b[a], m.pos[i + a]);
            b[a + 3] = Math.max(b[a + 3], m.pos[i + a]);
          }
      return b;
    };
    const mk = () => {
      const mb = MB();
      kitBuild(k, mb);
      return mb.meshes();
    };
    ok(tagOf(/22K2300/)(mk()).length === 0, 'no model loaded: builds without the unit');
    inj('blum-22k2300');
    const ms = tagOf(/22K2300/)(mk());
    ok(ms.length > 0 && ms.every(m => m.hw), 'the units are hardware (x-ray)');
    const all = box(ms),
      zTop = k.cfg.wallZ + k.cfg.wallH - 16;
    near(all[5], zTop - 3, 0.7, 'the top of the unit 3 mm under the top panel');
    const m0 = it0.m,
      L1 = kitLayout(k),
      q = L1.items.find(x => x.m === m0);
    near(all[3] - all[0], 900 - 32 + 0, 40, 'the units stand on both side panels (the width of the module)');
    const dep = k.cfg.wallD;
    near(all[4], dep, 0.7, 'the front end of the unit at the front edge of the panel');
    ok(q && all[0] >= q.s0 - 1 && all[3] <= q.s0 + 900 + 1, 'inside the module');
    k.cfg.lift = '';
    k.cfg.liftArt = '';
    ok(tagOf(/22K2300/)(mk()).length === 0, 'an old project (no lift): no unit');
    // HF: two fronts and the unit of its own
    k.cfg.lift = 'hf';
    k.cfg.liftArt = '22F2510';
    k.cfg.liftArm = '22F3200';
    ok(mk().length > 0, 'HF builds');
    // ---- the sheet furniture
    const sc = { ...cbDefaults('commode'), own: true, w: 900, h: 450, d: 350 };
    sc.parts = sheetPreset('wall', sc);
    const dr = sc.parts.find(p => p.k === 'door');
    dr.hinge = 'T';
    const R = sheetParts(sc);
    const fl = R.fronts.find(f => f.kind === 'flap');
    ok(fl && fl.ft && fl.ft.kg > 5, 'the flap of the sheet item has the weight of the board: ' + JSON.stringify(fl));
    const sd = sheetLiftDims(sc, fl);
    near(sd.KH, 450, 0.01, 'KH of the sheet flap');
    near(sd.LW, 900 - 32, 0.01, 'LW of the sheet flap');
    const D = cabDrill(sc, R);
    const sn = () => sheetHardware(sc, R, D).map(r => r[0]);
    ok(sn().some(n => /HK-S/.test(n)), 'sheet, no choice: the old row');
    sc.lift = 'none';
    ok(!sn().some(n => /AVENTOS|HK-S/.test(n)), 'sheet, «нет»: no row');
    sc.lift = 'hk';
    sc.liftArt = '22K2300';
    ok(sn().some(n => /AVENTOS HK top 22K2300 — силовые механизмы/.test(n)), 'sheet: the set: ' + sn().filter(n => /AVENTOS|22K/.test(n)));
    ok(!sn().some(n => /HK-S \/ петли/.test(n)), 'sheet: the old row is replaced');
    sc.liftArt = '22S2510';
    ok(sheetChecks(sc, R).some(c => /механизм 22S2510 не из вида/.test(c[1])), 'sheet: the mechanism of another kind');
    sc.liftArt = avHint('hk', sd).rec || '22K2300';
    ok(!sheetChecks(sc, R).some(c => /механизм .* не из вида|LF = \d+ вне диапазона/.test(c[1])), 'sheet: the recommended set — no warning');
    console.log('ALL OK');
  } catch (e) {
    console.log('FAIL: ' + e.message);
    process.exitCode = 1;
  }
})();
