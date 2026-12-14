// Door hardware models of the owner's drawings (dh1, 2026-12-14; docs/MODELS.md, section «Дверная фурнитура»): Morelli HH hidden hinge, PUNTO 100 card hinge,
// the mortise locks (magnetic, backsets 35 / 50 / 60; under a euro cylinder, 85) and the euro cylinders 60 / 70 / 80 (key–thumbturn). The models are only in the library
// (not connected to the door generators). The test reads the baked files: the boxes of the parts and the ports must match the numbers of the drawings.
setTimeout(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    const ROOT = path.join(__dirname, '..', '..');
    const built = require(path.join(ROOT, 'tools', 'models.js')).buildAll();
    const M = id => {
      const m = built.models.find(x => x.id === id);
      ok(m, 'model ' + id);
      return m.header;
    };
    const R = id => {
      const r = built.recs.find(x => x.id === id);
      ok(r, 'record ' + id);
      return r;
    };
    const box = (h, ids) => {
      const ps = h.parts.filter(p => ids.includes(p.id));
      ok(ps.length === ids.length, 'parts ' + ids.join());
      return [0, 1, 2, 3, 4, 5].map(i => (i < 3 ? Math.min : Math.max)(...ps.map(p => p.box[i])));
    };
    const port = (h, id) => {
      const p = h.ports.find(x => x.id === id);
      ok(p, 'port ' + id);
      return p;
    };
    const ALL = ['punto-100x70x25', 'morelli-hh', 'lockcyl-85-196', 'lockmag-196-e35', 'lockmag-196-e50', 'lockmag-196-e60', 'cyl-euro-60-30x30', 'cyl-euro-70-35x35', 'cyl-euro-80-40x40'];
    for (const id of ALL) {
      const r = R(id);
      ok(r.section === 'building' && /^door(hinge|lock|cyl)$/.test(r.type), 'type ' + id);
      ok(r.meta && r.meta.use && r.meta.use.includes('door-interior') && !r.meta.use.includes('door-entry'), 'only interior doors: ' + id);
      ok(r.tris > 100 && r.tris < 6000, 'triangles ' + id + ' ' + r.tris);
    }
    // --- PUNTO 100×70×2,5: leaf 100, barrel 105 Ø12, width 70, holes Ø6 (8 pcs), 4 bearings
    {
      const h = M('punto-100x70x25');
      const b = box(h, ['plateA', 'plateB']);
      near(b[3] - b[0], 70, 0.05, 'PUNTO width 70');
      near(b[5] - b[2], 100, 0.05, 'PUNTO leaf 100');
      near(b[4] - b[1], 2.5, 0.05, 'PUNTO leaf thickness 2.5');
      const k = box(h, h.parts.filter(p => /^kn/.test(p.id)).map(p => p.id));
      near(k[5] - k[2], 105, 0.05, 'PUNTO barrel 105');
      near(k[3] - k[0], 12, 0.05, 'PUNTO barrel Ø12');
      ok(h.parts.filter(p => /^brg/.test(p.id)).length === 4, '4 bearings');
      ok(h.parts.filter(p => /^plate/.test(p.id)).length === 2, 'two leaves');
      const ax = port(h, 'axis');
      ok(ax.dir[2] === 1 && Math.abs(ax.p[0]) < 0.05, 'axis along Z');
      ok(port(h, 'leafA') && port(h, 'leafB'), 'two leaf planes');
      ok(R('punto-100x70x25').meta.kin.moving.includes('plateB'), 'moving leaf');
    }
    // --- Morelli HH: cards 24 | 13 | 24, length 110 / 105, depth 26 / 25,5, holes step 92
    {
      const h = M('morelli-hh');
      const L = box(h, ['plateL', 'bodyLU', 'bodyLD']), Rr = box(h, ['plateR', 'bodyRU', 'bodyRD']);
      near(box(h, ['plateL'])[3] - box(h, ['plateL'])[0], 24, 0.05, 'plate L 24');
      near(box(h, ['plateR'])[3] - box(h, ['plateR'])[0], 24, 0.05, 'plate R 24');
      near(box(h, ['plateR'])[0] - box(h, ['plateL'])[3], 13, 0.05, 'gap 13');
      near(box(h, ['plateL'])[4] - box(h, ['plateL'])[1], 110, 0.05, 'left card 110');
      near(box(h, ['plateR'])[4] - box(h, ['plateR'])[1], 105, 0.05, 'right card 105');
      near(L[5] - L[2], 26, 0.05, 'left depth 26');
      near(Rr[5] - Rr[2], 25.5, 0.05, 'right depth 25.5');
      ok(h.parts.filter(p => /^link/.test(p.id)).length === 2, 'two links');
      ok(R('morelli-hh').meta.holeStep === 92, 'hole step 92');
      ok(port(h, 'axis') && port(h, 'cardL') && port(h, 'cardR'), 'axis and two cards');
    }
    // --- lock under a cylinder: plate 196×18×3, case 132 / depth 77, backset 50, axes 85 apart, bolt 12 / 25,5
    {
      const h = M('lockcyl-85-196');
      const f = box(h, ['faceplate']);
      near(f[5] - f[2], 196, 0.05, 'plate 196');
      near(f[4] - f[1], 18, 0.05, 'plate 18');
      near(f[3] - f[0], 3, 0.05, 'plate 3');
      const c = box(h, ['case']);
      near(c[5] - c[2], 132, 0.05, 'case 132');
      near(c[3], 77, 0.05, 'case depth 77 from the outer plane');
      const l = box(h, ['latch']);
      near(-l[0], 12, 0.05, 'bolt protrudes 12');
      near(l[5] - l[2], 25.5, 0.05, 'bolt 25.5');
      const cy = port(h, 'cyl'), hd = port(h, 'handle');
      near(cy.p[0], 50, 0.05, 'backset 50');
      near(hd.p[2] - cy.p[2], 85, 0.05, 'axes 85');
      near(hd.p[2], 45, 0.05, 'handle +45');
      const s = box(h, ['strike']);
      near(s[5] - s[2], 82, 0.05, 'strike 82');
      near(s[4] - s[1], 30, 0.2, 'strike 22 + tab 8 = 30');
    }
    // --- magnetic locks: backsets 35 / 50 / 60, case depth E + 25,5, axes 45 / 51
    for (const E of [35, 50, 60]) {
      const h = M('lockmag-196-e' + E);
      const f = box(h, ['faceplate']);
      near(f[5] - f[2], 196, 0.05, 'mag plate 196');
      const c = box(h, ['case']);
      near(c[3], E + 25.5, 0.05, 'case depth E + 25.5 (' + E + ')');
      near(c[5] - c[2], 132, 0.05, 'mag case 132');
      near(port(h, 'handle').p[0], E, 0.05, 'handle axis at the backset ' + E);
      near(port(h, 'handle').p[2], 45, 0.05, 'handle 45');
      near(port(h, 'turn').p[2], -51, 0.05, 'turn 51');
      ok(h.parts.some(p => p.id === 'tongue'), 'magnetic tongue');
    }
    ok(R('lockmag-196-e50').def, 'backset 50 is the default');
    // --- cylinders: L = A + B, cam plane at x = A (10 wide), profile 17 × 33, three lengths
    for (const [id, A, B] of [['cyl-euro-60-30x30', 30, 30], ['cyl-euro-70-35x35', 35, 35], ['cyl-euro-80-40x40', 40, 40]]) {
      const h = M(id), r = R(id);
      ok(r.meta.A === A && r.meta.B === B && r.meta.L === A + B, 'L = A + B ' + id);
      const bd = box(h, ['collarA', 'body', 'collarB']);
      near(bd[3] - bd[0], A + B, 0.05, 'length ' + id);
      const body = box(h, ['body']);
      near(body[5] - body[2], 33, 0.05, 'profile height 33');
      near(body[4] - body[1], 17, 0.05, 'profile Ø17');
      const cam = box(h, ['cam']);
      near(cam[3] - cam[0], 10, 0.05, 'cam width 10');
      near((cam[0] + cam[3]) / 2, A, 0.05, 'cam at x = A');
      near(port(h, 'cam').p[0], A, 0.05, 'cam port');
      ok(port(h, 'axis') && port(h, 'm5'), 'axis and M5');
      ok(r.meta.doorThickness && r.meta.doorThickness.min < r.meta.doorThickness.max, 'door thickness range');
      ok(h.parts.some(p => p.id === 'knob') && h.parts.some(p => p.id === 'bridge'), 'thumbturn and the M5 bridge under the cam window');
      const br = box(h, ['bridge']);
      near((br[0] + br[3]) / 2, A, 0.05, 'M5 bridge at x = A');
      near(br[3] - br[0], 10, 0.05, 'cam window 10 wide');
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 120);
