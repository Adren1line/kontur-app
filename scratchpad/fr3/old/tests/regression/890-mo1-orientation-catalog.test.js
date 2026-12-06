// The remarks of the owner after the look at the window «Коллектор…» (task mo1): the models of the node stand the right way to the wall (by the signs of the geometry:
// the side of the brackets, the direction of the handle / the motor, the face of the dial, the bowl of a filter, the side of the nipple of a tank), the new category of
// the expansion vessels, the electric ball valve among the leak protection, the strainer by both its names, the models that replace the generated «Группа безопасности» /
// «Расходомер» / «Концевая группа» / «Переходник-евроконус», the sizes of a pump; the old kinds stay in the nodes and the bill does not change.
(async () => {
  try {
    const fs = require('fs'),
      path = require('path'),
      zlib = require('zlib');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;
    const ROOT = path.join(__dirname, '..', '..');
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    const found = baker.findModels(path.join(ROOT, 'models', 'src'));
    for (const x of found) if (x.json.section === 'plumbing') libModelInject(x.json.id, kmbDecode(ab(baker.buildModel(x.dir, x.json).kmb)));
    const R = id => libModelInfo(id);
    const DIR = id => found.find(x => x.json.id === id);

    // ---- 1. the catalogue
    const cg = mpCatalogCards();
    const cardsOf = c => (cg.find(g => g.cat === c) || { cards: [] }).cards;
    ok(cg.every(g => g.cards.length <= 18), 'cards per category: ' + cg.map(g => g.cards.length));
    const tk = cardsOf('Расширительные баки и гидроаккумуляторы');
    ok(tk.length === 1 && tk[0].label === 'Бак расширительный' && tk[0].variants.length >= 6, 'the expansion vessels have their own category: ' + tk.map(c => c.label));
    ok(!cardsOf('Насосы и смесительные узлы').some(c => /Бак/.test(c.label)), 'no vessels among the pumps');
    const tv = tk[0].variants.map(v => v.label).join('|');
    ok(/отопление/.test(tv) && /водоснабжение/.test(tv) && /\d+ л/.test(tv), 'vessels by the volume and the purpose (an assumption by the colour): ' + tv);
    const lk = cardsOf('Защита от протечек');
    const ev = lk.find(c => c.label === 'Электрокран защиты от протечек');
    ok(ev && ev.variants.length >= 3 && ev.variants.some(v => v.kind === 'evalve') && ev.variants.filter(v => v.kind === 'xvlv').length === 2, 'the electric ball valve is next to Neptun in one card');
    ok(!cardsOf('Краны и вентили').some(c => /электропривод/.test(c.label)), 'no electric valve among the taps');
    const flt = cardsOf('Фильтры и водоподготовка').find(c => /сетчатый косой/.test(c.label));
    ok(flt && /грубой очистки/.test(flt.label), 'the strainer is found by both names: ' + (flt && flt.label));
    const kinds = new Set(mpCatalog().flatMap(g => g.items).map(i => i.kind));
    for (const k of ['sgroup', 'flowm', 'adapter']) ok(!kinds.has(k), 'the generated position is replaced by a model: ' + k);
    ok(!kinds.has('endgrp') && cardsOf('Фитинги и переходы').some(c => c.variants.some(v => v.kind === 'xfit' && /Концевая группа/.test(v.label))), 'end group: the model, not the generated kind');
    ok(cardsOf('Редукторы, манометры, термометры').some(c => c.label === 'Расходомер (ротаметр)' && c.variants[0].kind === 'xrdc'), 'the flow meter is a model');
    ok(cardsOf('Насосы и смесительные узлы').some(c => c.label === 'Группа безопасности' && c.variants[0].kind === 'xpmp'), 'the safety group is a model');

    // ---- 2. the new models: the ports (one for the safety group and the end group), the length of the flow meter, the pump sizes
    const sg = R('mfpmp-sgroup-1'),
      fm = R('mfrdc-flowm-1'),
      eg = R('mffit-endgrp-1');
    ok(sg.ports.length === 1 && sg.ports[0].dir[2] === -1 && sg.meta.tp.a === '3/4″' && sg.meta.as === 'sgroup', 'safety group: one port at the bottom, ¾″ by the form');
    ok(eg.ports.length === 1 && eg.ports[0].dir[2] === -1 && eg.meta.as === 'endgrp', 'end group: one port (the body stands along +z from it)');
    ok(fm.ports.length === 2 && fm.meta.as === 'flowm', 'flow meter: two ports');
    near(fm.meta.len, 53.5, 0.01, 'flow meter length');
    ok(R('tece-713020').meta.as === 'adapter' && R('tece-713020').meta.len === 21.6, 'the euro-cone end 713020 draws the adapter of the chain');
    ok(mfArmGeo('adapter', 13.4, MF_DNR).rec.id === 'tece-713020' && mfArmGeo('flowm', 13.4, MF_DNR).rec.id === 'mfrdc-flowm-1', 'the chain takes the models');
    ok(mfArmGeo('sgroup', 13.4, MF_DNR) && mfArmGeo('endgrp', 13.4, MF_DNR), 'one-port kinds have a model');
    const ps = mfPumpSizes();
    ok(ps.length >= 6 && ps.every((p, i) => !i || ps[i - 1].len <= p.len), 'pump sizes by the length: ' + ps.map(p => p.sz));
    for (const p of ps) {
      const g = mfArmGeo('pump', 13.4, MF_DNR, false, undefined, p.id);
      ok(g.rec.id === p.id && g.s === 1 && g.len === R(p.id).meta.len, 'the size ' + p.id + ' is drawn by its own model as it is');
    }
    ok(mfArmGeo('pump', 13.4, MF_DNR).rec.type === 'mfarm', 'without a size the pump of the line is drawn as before');
    ok(mfLenS({ k: 'pump', mid: ps[ps.length - 1].id }, 13.4, 'hvs') === ps[ps.length - 1].len, 'the layout takes the length of the chosen size');
    ok(R('mfpmp-green-34').ports.length === 2 && R('mfpmp-green-union'), 'the file with two pumps is two records');

    // ---- 3. the orientation by the geometry (the frame of the node: the wall is −y, the room +y, the top +z)
    const luma = c => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
    const mtl = f => {
      const m = {};
      let c = null;
      if (fs.existsSync(f))
        for (const l of fs.readFileSync(f, 'utf8').split('\n')) {
          const t = l.trim().split(/\s+/);
          if (t[0] === 'newmtl') m[(c = t[1])] = [0.7, 0.7, 0.7];
          else if (t[0] === 'Kd' && c) m[c] = [+t[1], +t[2], +t[3]];
        }
      return m;
    };
    /** The triangles of a model in the frame of the node: [{ p: [3 points], c: colour, n: normal, a: area }]. */
    const tris = id => {
      const x = DIR(id),
        J = x.json;
      const f = path.join(x.dir, 'model.obj');
      const txt = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : zlib.gunzipSync(fs.readFileSync(f + '.gz')).toString('utf8');
      const M = mtl(path.join(x.dir, 'model.mtl')),
        sc = J.units === 'm' ? 1000 : J.units === 'cm' ? 10 : J.units === 'in' ? 25.4 : 1;
      const ax = (J.axes || ['x', 'y', 'z']).map(s => ({ i: 'xyz'.indexOf(s.replace('-', '')), s: s[0] === '-' ? -1 : 1 })),
        org = J.origin || [0, 0, 0];
      const conv = p => ax.map(a => (p[a.i] * sc - org[a.i]) * a.s);
      // a mirrored frame turns the winding of the faces over (the baker reverses it): the normals are turned back
      const inv = ax.map(a => a.i).reduce((c, v, i, A) => c + A.slice(i + 1).filter(u => u < v).length, 0) % 2;
      const flip = ax.reduce((d, a) => d * a.s, 1) * (inv ? -1 : 1) < 0 ? -1 : 1;
      const V = [],
        T = [];
      let mat = '';
      for (const l of txt.split('\n')) {
        if (l.startsWith('v ')) V.push(l.split(/\s+/).slice(1, 4).map(Number));
        else if (l.startsWith('usemtl')) mat = l.split(/\s+/)[1];
        else if (l.startsWith('f ')) {
          const ix = l.split(/\s+/).slice(1).filter(Boolean).map(t => {
            const i = parseInt(t, 10);
            return i > 0 ? i - 1 : V.length + i;
          });
          for (let k = 1; k + 1 < ix.length; k++) {
            const p = [ix[0], ix[k], ix[k + 1]].map(i => conv(V[i]));
            const u = p[1].map((v, i) => v - p[0][i]),
              w = p[2].map((v, i) => v - p[0][i]);
            const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
            const a = Math.hypot(...n) / 2;
            if (a > 1e-9) T.push({ p, c: M[mat] || [0.7, 0.7, 0.7], n: n.map(v => (flip * v) / (2 * a)), a });
          }
        }
      }
      return T;
    };
    const ext = T => {
      const lo = [1e9, 1e9, 1e9],
        hi = [-1e9, -1e9, -1e9];
      for (const t of T) for (const p of t.p) for (let k = 0; k < 3; k++) (lo[k] = Math.min(lo[k], p[k])), (hi[k] = Math.max(hi[k], p[k]));
      return { lo, hi };
    };
    /** The reach of the model from the middle of its mass (the median of y by the area of the faces) to the wall side (−y) and to the room side (+y), mm. */
    const reach = T => {
      const { lo, hi } = ext(T);
      const A = T.reduce((a, t) => a + t.a, 0);
      const s = T.map(t => [(t.p[0][1] + t.p[1][1] + t.p[2][1]) / 3, t.a]).sort((u, v) => u[0] - v[0]);
      let acc = 0,
        med = 0;
      for (const [y, a] of s) {
        acc += a;
        if (acc >= A / 2) {
          med = y;
          break;
        }
      }
      return [med - lo[1], hi[1] - med];
    };
    // a. the brackets and the mounting plates go to the wall: the collector blocks, the hydraulic collector, the big flask with the wall bracket (they reach further into the wall than into the room)
    /** The area of the faces that look along ±y within d mm of the extreme plane of the side (−1: the wall side, +1: the room side). */
    const plate = (T, side, d) => {
      const { lo, hi } = ext(T);
      const lim = side < 0 ? lo[1] + d : hi[1] - d;
      return T.filter(t => Math.abs(t.n[1]) > 0.95 && t.p.every(p => (side < 0 ? p[1] <= lim : p[1] >= lim))).reduce((a, t) => a + t.a, 0);
    };
    {
      const T = tris('mffil-flask-big-1');
      ok(plate(T, -1, 4) > 3 * plate(T, 1, 4), `flask with the bracket: the plate is on the wall side: ${plate(T, -1, 4).toFixed(0)} vs ${plate(T, 1, 4).toFixed(0)} mm²`);
    }
    const wall = ['mfcol-hydro-3', ...found.map(x => x.json.id).filter(i => /^mfcol-blk-/.test(i))];
    const info = {};
    for (const id of wall) {
      const [a, b] = reach(tris(id));
      info[id] = [Math.round(a), Math.round(b)];
      ok(a > b, `${id}: the brackets / the plate stick out to the wall (−y): ${a.toFixed(0)} mm, to the room ${b.toFixed(0)} mm`);
    }
    // b. the handles, the motors and the actuators look to the room or up, never into the wall: the far point of the part from the axis of the flow
    const far = id => {
      const T = tris(id);
      let best = null,
        bd = -1;
      for (const t of T)
        for (const p of t.p) {
          const d = Math.hypot(p[1], p[2]);
          if (d > bd) (bd = d), (best = p);
        }
      return { d: bd, y: best[1], z: best[2] };
    };
    const hand = found.map(x => x.json.id).filter(i => /^(mfvlv-(lever|butterfly|el|rad-straight|balance)|mfpmp-(blue|green|red-34|red-union|red-vert))/.test(i));
    for (const id of hand) {
      const f = far(id);
      ok(f.y > -0.5 * f.d, `${id}: the handle / the motor is not turned to the wall (far point y ${f.y.toFixed(1)} of ${f.d.toFixed(1)})`);
    }
    // c. the face of the dial looks to the room: the lighter side of the head of a gauge is +y
    for (const id of ['arm-gauge', 'mffil-valtec-389-04']) {
      const T = tris(id),
        { hi } = ext(T);
      const head = T.filter(t => t.p.every(p => p[2] > hi[2] - 40) && Math.abs(t.n[1]) > 0.9);
      const L = s => head.filter(t => t.n[1] * s > 0).reduce((a, t) => a + luma(t.c) * t.a, 0) / (head.filter(t => t.n[1] * s > 0).reduce((a, t) => a + t.a, 0) || 1);
      ok(L(1) > L(-1), `${id}: the dial (the light face) looks to the room: ${L(1).toFixed(2)} vs ${L(-1).toFixed(2)}`);
    }
    // d. the bowls of the filters hang down, the vessels hang on the nipple, the air vent stands on its port
    for (const id of found.map(x => x.json.id).filter(i => /^mffil-(flask|geyser)/.test(i))) {
      const T = tris(id),
        r = R(id);
      const A = T.reduce((a, t) => a + t.a, 0),
        zc = T.reduce((a, t) => a + (t.p[0][2] + t.p[1][2] + t.p[2][2]) / 3 * t.a, 0) / A;
      ok(zc < r.ports[0].p[2], `${id}: the bowl is below the head (centre ${zc.toFixed(0)} < port ${r.ports[0].p[2].toFixed(0)})`);
    }
    for (const id of found.map(x => x.json.id).filter(i => /^mftnk-/.test(i))) {
      const T = tris(id),
        q = R(id).ports[0];
      const A = T.reduce((a, t) => a + t.a, 0);
      const c = [0, 1, 2].map(k => T.reduce((a, t) => a + (t.p[0][k] + t.p[1][k] + t.p[2][k]) / 3 * t.a, 0) / A);
      const dot = [0, 1, 2].reduce((a, k) => a + (c[k] - q.p[k]) * q.dir[k], 0);
      ok(dot < 0, `${id}: the body is on the other side of the port from its direction (${dot.toFixed(0)})`);
    }
    // e. the one-port parts stand along +z from the port (the frame of the stands): the safety group, the gauge, the thermometer, the vent
    for (const id of ['mfpmp-sgroup-1', 'arm-gauge', 'arm-air-12']) {
      const { lo, hi } = ext(tris(id)),
        z0 = R(id).ports[0].p[2];
      ok(lo[2] - z0 > -12 && hi[2] - z0 > 30, `${id}: the body is above the port (z ${(lo[2] - z0).toFixed(1)}…${(hi[2] - z0).toFixed(1)} from the port)`);
    }
    // f. the end group: the body from the port along +z, the vent at the top (+y of the frame = the face), the drain below
    {
      const { lo, hi } = ext(tris('mffit-endgrp-1'));
      ok(lo[2] - R('mffit-endgrp-1').ports[0].p[2] > -12 && hi[2] > 40 && hi[1] > 40 && lo[1] < -40, 'end group: the stub from the port along +z, the vent up (+y), the drain down (−y)');
    }
    // the info for the report
    console.log(JSON.stringify(info));
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
    process.exit(1);
  }
})();
