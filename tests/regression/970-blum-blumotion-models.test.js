// Blum CLIP top BLUMOTION (71B / 73B / 79B), the rest of the mounting plates, shims 171A and caps (tools/gen-blum.js --import-add): the records
// (article from the file name, series, fixing, overlay by the cup position, the angle from the catalogue), the kinematics where the file splits into
// the parts of the four-bar (cup with the BLUMOTION damper / arm with the insert / two links; meta.kin), the hinges that stay whole and why (71B7 — a wide
// angle, 79B — angled cups), the choice by the overlay (the default stays 71M, hwHingeUse for the pictures), the pose at 0 / 45 / 90° and at the
// catalogue angle (links keep their length, the door does not enter the panel, the cup pocket stands where the cup is), an old project builds, the
// specification rows are as before.
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    const ROOT = path.join(__dirname, '..', '..');
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const built = baker.buildAll();
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    const load = id => {
      const m = built.models.find(x => x.id === id);
      ok(m, 'baked ' + id);
      const d = kmbDecode(ab(m.rawBuf));
      libModelInject(id, d);
      return d;
    };
    const D = a => (a * Math.PI) / 180;
    const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const art = a => LIBMODELS.find(m => m.type === 'hinge' && m.art === a);
    // --- 1. records
    const H = libModelsOf('furniture', 'hinge').filter(m => m.series === 'CLIP top BLUMOTION');
    ok(H.length === 29, 'CLIP top BLUMOTION hinges: ' + H.length);
    ok(libModelsOf('furniture', 'hinge').length === 92 + 1 + 16, // 71M258E (bl4), 16 CLIP top hinges 79A / 79T (bl5)
      'hinges in all: ' + libModelsOf('furniture', 'hinge').length);
    for (const m of H) ok(m.brand === 'Blum' && m.art === m.id.replace(/^blum-/, '').toUpperCase().replace(/^(\w+)-/, '$1') || m.art.length >= 7, 'article ' + m.id);
    for (const a of ['71B3780', '71B3790', '71B9590', '73B3580', '79B9496', '71B7580']) ok(art(a), 'record ' + a);
    // plates: the eight of the pack (173H9100.16 was in the library already and is not replaced)
    const PL = libModelsOf('furniture', 'plate');
    for (const a of ['173H9130.14', '173H9130.18', '175H6000', '175H6060', '175H7130', '175H9190', '175L6600.24', '173H9100.16']) ok(PL.some(m => m.art === a), 'plate ' + a);
    // fm3 added the three TIP-ON adapters 956 (type plate): they are counted apart
    ok(PL.filter(m => !/^956/.test(m.art)).length === 35 + 7 + 4 + 2, 'plates + shims: ' + PL.length);
    ok(PL.filter(m => /^956/.test(m.art)).length === 3, 'TIP-ON adapters 956 in plate');
    // shims 171A: wedge ±5° measured on the normals, the thickness range of the tilted face
    const sh = a => PL.find(m => m.art === a);
    ok(['171A5010', '171A5040', '171A5070'].every(a => sh(a).meta.kind === 'shim' && sh(a).meta.wedge === 5), 'shim +5°');
    ok(sh('171A5500').meta.kind === 'shim' && sh('171A5500').meta.wedge === -5, 'shim −5°');
    ok(sh('171A5070').meta.height > sh('171A5040').meta.height && sh('171A5040').meta.height > sh('171A5010').meta.height, 'shim heights grow with the number');
    // the default plate does not change
    ok(libModelDef('furniture', 'plate').art === '173H7100' && libModelDef('furniture', 'hinge').art === '71M2580', 'defaults stay');
    // caps: the new .BP of the arm cap and the cap 90M2103.01 (the other files of the pack are the ones the library had)
    const caps = libModelsOf('furniture', 'cap').map(m => m.art);
    ok(caps.includes('70.1503.BP') && caps.includes('90M2103.01') && caps.length === 12, 'caps: ' + caps.join());
    // overlay by the cup position agrees with the row …5 / …6 / …7 of the catalogue
    for (const m of H.filter(x => /^71B/.test(x.art) && x.meta.frame === 'plate')) {
      const d = m.art[4];
      const want = { 5: 'накладная', 6: 'полунакладная', 7: 'вкладная', 3: 'накладная' }[d];
      if (d === '3') continue;
      ok(m.meta.overlay === want || /^71B3/.test(m.art), `overlay ${m.art}: ${m.meta.overlay} vs ${want}`);
    }
    ok(['71B9750', '71B9780', '71B9790', '71B3780', '71B3790'].every(a => art(a).meta.overlay === 'вкладная'), 'inset ones');
    ok(['71B9650', '71B9690'].every(a => art(a).meta.overlay === 'полунакладная'), 'half-overlay ones');
    ok(['73B3550', '73B3580', '73B358E', '73B3590', '71B9590', '71B7580'].every(a => art(a).meta.overlay === 'накладная'), 'overlay ones');
    ok(art('71B3780').meta.fix === 'press' && art('71B3550') === undefined && art('73B3550').meta.fix === 'screw' && art('71B9690').meta.fix === 'inserta', 'fixing by the suffix');
    // --- 2. what has the kinematics and what stays whole (and says why)
    const kin = H.filter(m => m.meta.kin);
    ok(kin.map(m => m.art).join() === ['71B3780', '71B3790', '71B9590', '71B9650', '71B9690', '71B9750', '71B9780', '71B9790', '73B3550', '73B3580', '73B358E', '73B3590'].join(), 'with kinematics: ' + kin.map(m => m.art));
    const whole = H.filter(m => !m.meta.kin);
    ok(whole.length === 17 && whole.every(m => /^(71B7|79B)/.test(m.art)), 'whole: ' + whole.map(m => m.art));
    ok(whole.every(m => m.parts.join() === 'body'), 'whole hinges are one part');
    ok(whole.filter(m => /^79B/.test(m.art)).every(m => m.meta.frame === 'angled' && m.meta.cupIn === undefined), '79B: angled cups, no straight-cup numbers');
    const pin = (r, id) => r.meta.kin.pins.find(p => p.id === id);
    for (const r of kin) {
      const k = r.meta.kin;
      ok(k.type === '4bar' && k.axis === 'z' && k.pins.length === 4, 'kin ' + r.art);
      ok(r.parts.join() === 'cup,arm,linkA,linkB', 'parts of ' + r.art + ': ' + r.parts);
      for (const p of k.pins) {
        ok(p.r > 2 && p.r < 3.6 + 1 && p.z[0] < -3 && p.z[1] > 3, 'pin ' + r.art + ' ' + p.id + ' ' + JSON.stringify(p));
        ok(p.p[1] < -30 && p.p[1] > -50, 'pins lie between the cup and the arm ' + p.id + ' ' + r.art);
      }
      // the family of the file: the same links in all the hinges of the same angle
      const a110 = /^(71|73)B3/.test(r.art);
      near(k.len.A, a110 ? 18.99 : 18.28, 0.05, 'link A ' + r.art);
      near(k.len.B, a110 ? 16.61 : 11.14, 0.05, 'link B ' + r.art);
      ok(r.meta.angle === (a110 ? 110 : 95) && r.meta.angleSrc, 'angle of the catalogue ' + r.art);
      ok(r.meta.blumotion === true && r.meta.spring === true, 'BLUMOTION flags ' + r.art);
      // the cup pins move with the cup (offset from the cup centre is the same in all hinges of the family)
      near(pin(r, 'cupA').p[0] - r.meta.cupX, a110 ? 8.4 : 6.95, 0.3, 'cup pin A from the cup centre ' + r.art);
      ok(/демпфер/.test(k.note) && /BLUMOTION/.test(k.note) && /cup:/.test(k.note), 'the note names the damper parts');
    }
    const fs = require('fs');
    const jf = r => JSON.parse(fs.readFileSync(path.join(ROOT, 'models', 'src', 'furniture', 'hinge', r.id, 'model.json'), 'utf8'));
    for (const r of whole) ok(/не разделён|угловая петля/.test(jf(r).note || ''), 'every whole hinge says why: ' + r.art);
    for (const r of whole.filter(m => /^71B7/.test(m.art))) ok(/125°/.test(jf(r).note), 'why ' + r.art);
    // --- 3. baked: nothing lost, nothing in the 'body', size under the limit
    for (const r of kin) {
      const d = load(r.id);
      ok(!d.parts.body && ['cup', 'arm', 'linkA', 'linkB'].every(p => d.parts[p] && d.parts[p].length), 'baked parts of ' + r.art);
      ok(d.tris < 8000, 'size ' + r.art + ' ' + d.tris);
    }
    // the damper sits in the cup: the cup part of 71B3790 has the damper material too (several materials), the arm does not carry it
    const d3 = load('blum-71b3790');
    ok(d3.parts.cup.length >= 3 && d3.parts.arm.length >= 1, 'cup of 71B3790 holds the damper pieces: ' + d3.parts.cup.length);
    // --- 4. the choice: the default stays 71M (the set of the 110° BLUMOTION is incomplete: no half-overlay 71B3680 in the pack)
    ok(hwHingePick(14).hinge.art === '71M2580' && hwHingePick(6.5).hinge.art === '71M2680' && hwHingePick(-2).hinge.art === '71M2780', 'default choice as before');
    const set = ['73B3580', '71B9690', '71B3780'];
    hwHingeUse(set);
    const picks = [14, 6.5, -2].map(ov => hwHingePick(ov));
    hwHingeUse(null);
    ok(picks.map(p => p.hinge.art).join() === set.join(), 'hwHingeUse picks the set by the overlay: ' + picks.map(p => p.hinge.art));
    ok(hwHingePick(14).hinge.art === '71M2580', 'hwHingeUse(null) brings back the choice');
    // --- 5. the pose at 0 / 45 / 90° and at the catalogue angle, the door does not enter the panel, the pocket
    for (const [pk, ov] of picks.map((p, i) => [p, [14, 6.5, -2][i]])) {
      const r = pk.hinge,
        k = r.meta.kin;
      load(r.id);
      load(pk.plate.id);
      const P0 = hwHingePose(r, 0);
      near(Math.hypot(P0.t[0], P0.t[1]), 0, 1e-9, 'closed pose is the identity ' + r.art);
      let tPrev = null;
      for (const deg of [0, 20, 45, 70, 90, r.meta.angle]) {
        const P = hwHingePose(r, D(deg));
        ok(P, 'pose ' + r.art + ' ' + deg);
        near(P.phi, D(deg), 1e-12, 'angle');
        const cp = id => {
          const q = pin(r, id).p;
          return [P.c * q[0] - P.s * q[1] + P.t[0], P.s * q[0] + P.c * q[1] + P.t[1]];
        };
        near(dist(pin(r, 'armA').p, cp('cupA')), k.len.A, 0.01, `link A length ${r.art} ${deg}`);
        near(dist(pin(r, 'armB').p, cp('cupB')), k.len.B, 0.01, `link B length ${r.art} ${deg}`);
        if (tPrev) ok(dist(P.t, tPrev) < 30, 'continuous ' + r.art + ' ' + deg);
        tPrev = P.t;
      }
      ok(hwHingePose(r, D(200)).phi <= D(r.meta.angle) + 1e-12, 'the angle is held by meta.angle ' + r.art);
      // the door (18 mm, from the edge to the free end) does not enter the front of the panel
      const xi = 100,
        yD = 500,
        edge = xi - ov;
      let worst = 1e9;
      for (let deg = 0; deg <= r.meta.angle; deg += 2.5) {
        const mot = hwDoorMotion(pk, 'L', xi, yD, D(deg));
        for (let u = 0; u <= 400; u += 4)
          for (const v of [0, 18]) {
            const q = mot(edge + u, yD + v, 300);
            if (q[0] <= xi + 0.01 && q[0] >= xi - 16 && q[2] > 0) worst = Math.min(worst, q[1] - yD);
          }
      }
      // the 18 mm door at an inset position with the real hinge: allowed to touch the panel front, not to go in by more than the clearance of the hinge
      ok(worst >= -1.5, `the door does not enter the front of the panel ${r.art} at ${ov}: ${worst}`);
      // the pocket of the cup sits where the cup is: centre cupIn from the inner face, radius cupD / 2, depth cupDepth
      const pocket = hwCupPockets(pk, 'L', xi, yD, 0, [100])[0];
      ok(pocket && Math.abs(pocket.x - (xi + r.meta.cupIn)) < 1e-9 && Math.abs(pocket.r - r.meta.cupD / 2) < 1e-9 && pocket.d === r.meta.cupDepth, 'pocket ' + r.art);
      // placed in the carcass: the hinge builds, the cup bottom is cupDepth inside the door
      const mh = { P: [], cur: '', tag(t) { this.cur = t; }, smooth() {}, tri3(c, a, b, cc) { this.P.push(a, b, cc); } },
        mp = { P: [], cur: '', tag(t) { this.cur = t; }, smooth() {}, tri3(c, a, b, cc) { this.P.push(a, b, cc); } };
      ok(hwPutHinges(mh, mp, pk, 'L', xi, yD, 0, [100], D(90)), 'put ' + r.art);
      near(Math.max(...mh.P.map(p => p[1])), yD + r.meta.cupDepth, 0.3, 'cup bottom ' + r.art + ' (cup rides with the door at 90°: y of the closed bottom is moved by the pose)');
    }
    // --- 6. old project: no models loaded → the old graphics, the specification as before; the rows do not mention the model articles
    sample('modern');
    const runs = [{ a: P(500, 300), b: P(2100, 300) }];
    const arr = [];
    const e = cwCreate(runs, 'wardrobe', x => (arr.push(x), (x.id = S.nextId++), S.ents.push(x), x));
    delete e.cfg.drawer;
    const G = cwGeom(e);
    const rows = () => [...cwHardware(e, G).values()].filter(h => /CLIP top|Петля/.test(h.n)).map(h => h.n + '×' + h.q);
    const r0 = rows();
    ok(r0.length && r0.every(n => !/3D-модель|71M2|71B|73B/.test(n)), 'hinge rows keep their names: ' + r0.join(' | '));
    hwHingeUse(set);
    const r1 = rows();
    hwHingeUse(null);
    ok(r1.join() === r0.join(), 'the rows do not depend on the model chosen');
    const m0 = cwMeshes(e);
    ok(m0.length > 5, 'builds');
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.message);
  }
})();
