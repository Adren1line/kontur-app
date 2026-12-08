// ec2: eccentric shelf supports in the cabinet modules (type 'cab', cfg.shelfFix). The views are the same as in the casework (shelf-ecc.js): the number of the supports in the 3D
// = the holes of the drilling (cabDrill, k 'pin' in the side panels / 'cam' in the shelves) = the rows of the bill (cabHardware); the default (no key / '') is as before:
// the same bill, the same drilling, the same 3D; the check of the thickness of the shelf (cabChecks); the models are drawn as hardware (mb.hw).
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const ROOT = path.join(__dirname, '..', '..');
    const built = require(path.join(ROOT, 'tools', 'models.js')).buildAll();
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    window.__legacySample = false;
    sample('villa');
    S.ents.length = 0;
    const mk = (kind, t) => {
      const e = { type: 'cab', id: S.nextId++, p: P(1000, 300), rot: 0, z: 0, cfg: { ...cbDefaults(kind) }, layer: 'Мебель' };
      if (t) e.cfg.t = t;
      S.ents.push(e);
      return e;
    };
    const e = mk('wardrobe');
    ok(!('shelfFix' in e.cfg), 'a new module has no shelfFix key (the default is the pins)');
    const R0 = cabParts(e.cfg);
    ok(R0.parts.some(p => p.name === 'Полка'), 'the wardrobe module has loose shelves');
    const snap = () => {
      const R = cabParts(e.cfg),
        D = cabDrill(e.cfg, R);
      const ms = XT.cab.build3(e);
      let nv = 0;
      ms.traverse(m => m.geometry && m.geometry.attributes.position && (nv += m.geometry.attributes.position.count));
      return JSON.stringify({ bill: cabHardware(e.cfg, R), chk: cabChecks(e.cfg, R), N: D.N, nv });
    };
    const a0 = snap();
    e.cfg.shelfFix = '';
    ok(snap() === a0, "shelfFix '' = no key");
    e.cfg.shelfFix = 'unknown';
    ok(snap() === a0, 'an unknown value = the pins');
    delete e.cfg.shelfFix;
    ok(JSON.parse(a0).N.pin > 0 && JSON.parse(a0).N.ecc === 0, 'the pins are drilled as before');
    ok(JSON.parse(a0).bill.some(r => /Полкодержатель Häfele Ø5/.test(r[0])), 'the bill has the pins');
    for (const id of ['shelfecc-a-housing', 'shelfecc-a-pin', 'shelfecc-b-cam', 'shelfecc-b-rod'])
      libModelInject(id, kmbDecode(ab(built.models.find(x => x.id === id).rawBuf)));
    ok(snap() === a0, 'models loaded: the default is the same');
    const nSup = (obj, re) => {
      let n = 0;
      obj.traverse(m => m.userData && m.userData.part && re.test(m.userData.part) && m.geometry && n++);
      return n;
    };
    for (const [fix, reSh, reScr, rowSh, rowScr] of [
      ['housing', /корпус \(пластик\)/, /Штифт-винт полкодержателя/, /Полкодержатель эксцентриковый в пластиковом корпусе/, /Штифт-винт 20 мм/],
      ['cam', /Эксцентрик полкодержателя/, /Шток стяжки/, /Полкодержатель эксцентриковый \(стяжка\)/, /Шток к полкодержателю .* 44 мм/]
    ]) {
      e.cfg.shelfFix = fix;
      const R = cabParts(e.cfg),
        D = cabDrill(e.cfg, R);
      const cam = D.W.reduce((a, w) => a + (w.holes || []).filter(h => h.k === 'cam').length, 0);
      ok(cam > 0 && cam === D.N.ecc, fix + ': the holes in the shelves = N.ecc ' + cam + ' ' + D.N.ecc);
      ok(D.N.pin > 0, fix + ': the pin holes of the side panels');
      const bill = cabHardware(e.cfg, R);
      ok(!bill.some(r => /Häfele Ø5/.test(r[0]) && /Полкодержатель/.test(r[0])), fix + ': no pins in the bill');
      const a = bill.find(r => rowSh.test(r[0])),
        b = bill.find(r => rowScr.test(r[0]));
      ok(a && b && a[1] === D.N.pin && b[1] === D.N.pin, fix + ': the bill = the holes: ' + (a && a[1]) + ' ' + (b && b[1]) + ' ' + D.N.pin);
      ok(D.N.pin === cam, fix + ': one side hole per shelf hole');
      // the 3D: the part names of the supports; every support is one mesh per part of the model (housing: 2 parts)
      const obj = XT.cab.build3(e);
      const parts = new Set();
      obj.traverse(m => m.userData && m.userData.part && parts.add(m.userData.part));
      ok([...parts].some(p => reScr.test(p)), fix + ': the screws are in the 3D');
      const ms = (() => {
        const R2 = cabParts(e.cfg),
          mb = MB((x, y, z) => [x, y, z]);
        cabBuild(e.cfg, mb, R2);
        return mb.meshes();
      })();
      // the supports are put per mesh tag: the number of vertices of a tag = (the number of supports) × (the vertices of one support, from one shelf of sfPut: 4 supports)
      const vt = (list, re) => list.filter(m => re.test(m.tag || '')).reduce((n, m) => n + m.pos.length / 3, 0);
      const one = MB((x, y, z) => [x, y, z]);
      ok(sfPut(one, [0, 0, 0, 500, 300, 16], fix), fix + ': sfPut draws');
      const o1 = one.meshes();
      for (const re of [reScr, reSh]) {
        const per = vt(o1, re) / 4;
        ok(per > 0 && Math.abs(vt(ms, re) - per * (re === reScr ? D.N.pin : D.N.ecc)) < 1e-6, fix + ': the 3D = the drilling ' + re + ' ' + vt(ms, re) + ' ' + per);
      }
      ok(ms.filter(m => reScr.test(m.tag || '')).every(m => m.hw), fix + ': hardware (x-ray)');
    }
    // the thickness of the shelf: 16 is in the passport (both views); 18 → a remark
    e.cfg.shelfFix = 'housing';
    e.cfg.t = 16;
    ok(cabChecks(e.cfg, cabParts(e.cfg)).length === 0, '16: no remark');
    e.cfg.t = 18;
    const ck = cabChecks(e.cfg, cabParts(e.cfg));
    ok(ck.length === 1 && ck[0][0] === 'warn' && /18 мм/.test(ck[0][1]), '18: a remark ' + JSON.stringify(ck));
    e.cfg.shelfFix = '';
    ok(cabChecks(e.cfg, cabParts(e.cfg)).length === 0, 'pins: no remark');
    // a module without loose shelves: no supports, no pin row
    e.cfg.t = 16;
    e.cfg.shelfFix = 'cam';
    const e2 = mk('bedside');
    e2.cfg.shelfFix = 'cam';
    const R2 = cabParts(e2.cfg);
    if (!R2.parts.some(p => /^Полка/.test(p.name))) {
      const D2 = cabDrill(e2.cfg, R2);
      ok(D2.N.ecc === 0 && !cabHardware(e2.cfg, R2).some(r => /эксцентриков/.test(r[0]) && r[1]), 'no shelves: no supports');
    }
    // the project file keeps the choice
    const back = JSON.parse(JSON.stringify(e));
    ok(back.cfg.shelfFix === 'cam' && cabHardware(back.cfg, cabParts(back.cfg)).some(r => /Шток .* 44 мм/.test(r[0])), 'saved and restored');
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
})();
