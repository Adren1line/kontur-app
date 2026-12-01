// TECE pack part 2 (w3), the data: heating collectors 712540…712550 (square, 2–12 loops), 340152…340162 (with thermostatic valves), the universal 8730006 / 8730007,
// ball valves 133000xx (female / female, female / male, with the union), the air vent 13300051, the shower drains TECEdrainline / TECEdrainprofile / TECEdrainpoint S
// (channels, bases, profiles, siphons, supports, grates). The generator tools/gen-tece-w3.js is up to date, every model is baked under 0.6 MB, the records
// (type, article, meta, ports) agree with the geometry of the file: the outlets and the ends of the threads are where the vertices end.
(async () => {
  try {
    const path = require('path'),
      fs = require('fs'),
      zlib = require('zlib');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;
    const ROOT = path.join(__dirname, '..', '..');
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const gen = require(path.join(ROOT, 'tools', 'gen-tece-w3.js'));
    const list = gen.build();
    // --- 1. the generator is up to date, the whole table is on disk (the pack: 22 collectors + 2 universal + 9 balls + 1 vent + 34 drain articles)
    ok(list.length === gen.TABLE.length && list.length === 68, 'all the articles of the table are in models/src: ' + list.length);
    for (const { file, json } of list)
      ok(fs.readFileSync(file, 'utf8') === JSON.stringify(json, null, 2) + '\n', 'model.json is out of date: ' + file);
    // --- 2. the baker: every model under 0.6 MB (gzip), the record has no geometry; the vertices of the file for the checks of the ports
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    const V = {}; // art → [x, y, z…] of all vertices (mm, axes of Контур)
    for (const { file, json, art } of list) {
      const m = baker.buildModel(path.dirname(file), json);
      ok(zlib.gzipSync(m.kmb, { level: 9 }).length <= 600 * 1024, art + ': larger than 0.6 MB');
      const d = kmbDecode(ab(m.kmb));
      libModelInject('tece-' + art, d);
      const pts = [];
      for (const id in d.parts) for (const c of d.parts[id]) for (let i = 0; i < c.v.length; i += 3) pts.push([c.v[i], c.v[i + 1], c.v[i + 2]]);
      V[art] = pts;
      const r = libModelInfo('tece-' + art);
      ok(r && r.type === json.type && r.brand === 'TECE' && r.art === art && r.section === 'plumbing', art + ': db record (run node tools/models.js)');
      ok(JSON.stringify(r).length < 9000, art + ': the record has no geometry');
      ok((json.type === 'drleg' ? ['sole', 'nut', 'rod'].every(x => r.parts.includes(x)) && !r.parts.includes('drop') : r.parts.includes('body')) && !r.parts.includes('other'), art + ': parts');
      ok(r.ports.length === json.ports.length, art + ': ports in the record');
    }
    /** The extreme of the vertices in a window around a port: sel(p) picks the vertices, axis k, sign s (1 max, −1 min). */
    const ext = (art, sel, k, s) => {
      const v = V[art].filter(sel).map(p => p[k] * s);
      ok(v.length > 0, art + ': no vertices near the port');
      return Math.max(...v) * s;
    };
    const port = (art, id) => libModelInfo('tece-' + art).ports.find(p => p.id === id);
    // --- 3. the collectors
    for (const [base, fam] of [
      [712540, 'square'],
      [340152, 'valves']
    ])
      for (let n = 2; n <= 12; n++) {
        const art = String(base + n - 2),
          r = libModelInfo('tece-' + art);
        ok(r.type === 'mfcomb' && r.meta.n === n && r.meta.comb === 'pair' && r.meta.fam === fam, art + ': meta');
        ok(r.ports.length === 2 * (n + 2), art + ': ports ' + r.ports.length);
        ok(r.name.includes(`${n} `) && /1″×¾″/.test(r.name), art + ': name ' + r.name);
        for (const pre of ['s', 'r']) {
          const sys = pre === 's' ? 'ot' : 'otr';
          for (let k = 0; k < n; k++) {
            const q = port(art, pre + k);
            ok(q.s === sys && q.d === 20, art + ': outlet system');
            near(q.p[0], 50 * k, 0.01, art + ': the pitch of the outlets is 50 mm');
            ok(q.dir[2] === -1 && !q.dir[0] && !q.dir[1], art + ': the outlets look down');
            // the geometry: the vertices of the outlet end at the port
            const z = ext(art, p => Math.abs(p[0] - q.p[0]) < 12 && Math.abs(p[1] - q.p[1]) < 12 && p[2] < q.p[2] + 20 && p[2] > q.p[2] - 6, 2, -1);
            near(z, q.p[2], 1.2, art + ' ' + pre + k + ': the end of the thread');
          }
          const S = port(art, pre + 'S'),
            F = port(art, pre + 'F');
          ok(S.dir[0] === -1 && F.dir[0] === 1 && S.s === sys, art + ': the ends of the bar');
          near(S.p[1], F.p[1], 0.01, art + ': the bar is straight');
          near(F.p[0] - S.p[0], r.meta.w, 0.05, art + ': the width of the bar');
          const xs = ext(art, p => Math.abs(p[1] - S.p[1]) < 20 && Math.abs(p[2] - S.p[2]) < 20 && p[0] < 0, 0, -1);
          near(xs, S.p[0], 1.2, art + ': the union nut');
        }
        const gap = port(art, 's0').p[2] - port(art, 'r0').p[2];
        near(gap, fam === 'square' ? 200 : 212, 0.01, art + ': the bars are 200 / 212 mm apart');
        ok(port(art, 's0').p[1] < port(art, 'r0').p[1], art + ': the supply bar is nearer to the wall');
        ok(r.meta.closed.join() === 'sF,rF' && r.meta.thrIn === '1″' && r.meta.thrOut === '3/4″', art + ': threads');
      }
    for (const [art, n] of [
      ['8730006', 2],
      ['8730007', 3]
    ]) {
      const r = libModelInfo('tece-' + art);
      ok(r.meta.comb === 'single' && r.meta.n === n && r.ports.length === n + 2, art + ': single bar');
      near(port(art, 'S').p[0], -29, 0.01, art + ': the inlet on the left');
      ok(port(art, 'S').dir[0] === -1 && port(art, 'F').dir[0] === 1, art + ': ends');
      for (let k = 0; k < n; k++) {
        const q = port(art, 'o' + k);
        near(q.p[0], 40 * k, 0.01, art + ': the pitch is 40 mm');
        near(ext(art, p => Math.abs(p[0] - q.p[0]) < 12 && Math.abs(p[1]) < 14 && p[2] < 0, 2, -1), -35, 1, art + ': the outlet end');
      }
      near(ext(art, p => Math.abs(p[1]) < 16 && Math.abs(p[2]) < 16 && p[0] < 0, 0, -1), port(art, 'S').p[0], 1.2, art + ': inlet face');
    }
    // --- 4. ball valves and the air vent
    const BALLS = {
      13300007: ['1/2″', 'ff', 53],
      13300008: ['3/4″', 'ff', 60],
      13300009: ['1″', 'ff', 74.3],
      13300011: ['1/2″', 'fm', 63.5],
      13300012: ['3/4″', 'fm', 71.7],
      13300013: ['1″', 'fm', 83.3],
      13300021: ['1/2″', 'mf', 74.8],
      13300022: ['3/4″', 'mf', 83.6],
      13300023: ['1″', 'mf', 96.6]
    };
    for (const art in BALLS) {
      const [thr, ends, len] = BALLS[art],
        r = libModelInfo('tece-' + art);
      ok(r.type === 'mfball' && r.meta.thr === thr && r.meta.ends === ends && r.ports.length === 2, art + ': ball meta');
      const a = port(art, 'a'),
        b = port(art, 'b');
      ok(a.dir[0] === -1 && b.dir[0] === 1 && !a.p[0] && Math.abs(b.p[0] - len) < 0.01, art + ': ports on the axis');
      // the ends of the body (under the handle) are the ports
      near(ext(art, p => p[2] < 20, 0, -1), a.p[0], 0.8, art + ': the left end');
      near(ext(art, p => p[2] < 20, 0, 1), b.p[0], 0.8, art + ': the right end');
      const rad = (x0, x1) => ext(art, p => p[2] < 20 && p[0] >= x0 && p[0] <= x1, 0, 1) && Math.max(...V[art].filter(p => p[2] < 20 && p[0] >= x0 && p[0] <= x1).map(p => Math.hypot(p[1], p[2])));
      const rl = rad(a.p[0], a.p[0] + 4),
        rr = rad(b.p[0] - 4, b.p[0]);
      ok(ends === 'ff' ? Math.abs(rl - rr) < 0.5 : ends === 'fm' ? rl > rr + 2 : rr > rl + 2, art + ': a male end is thinner than a female one: ' + ends + ' ' + rl + ' ' + rr);
    }
    const air = libModelInfo('tece-13300051');
    ok(air.type === 'mfair' && air.ports.length === 1 && air.meta.thr === '1/2″', 'air vent: record');
    ok(air.ports[0].dir[2] === -1 && !air.ports[0].p[2], 'air vent: the thread looks down from z = 0');
    near(ext('13300051', p => Math.hypot(p[0], p[1]) < 12 && p[2] > -1 && p[2] < 19, 2, 1), 18.5, 0.6, 'air vent: the thread is 18.5 mm');
    // --- 5. drains: the tops of the units on z = 0, the siphons on the floor, the ports at the ends of the spigots
    for (const { art, json } of list.filter(x => ['drch', 'drbase', 'drprof', 'drpt', 'drptb'].includes(x.type))) {
      const r = libModelInfo('tece-' + art);
      near(r.bbox[5], json.type === 'drpt' ? 0.0 : 0, json.type === 'drpt' || json.type === 'drptb' ? 0.1 : 0.01, art + ': the top is on z = 0');
      if (json.type === 'drch' || json.type === 'drprof') near(r.bbox[3] - r.bbox[0], r.meta.L + (json.type === 'drch' ? 11 : 0), 1, art + ': length');
    }
    for (const { art } of list.filter(x => x.type === 'drsif')) {
      const r = libModelInfo('tece-' + art),
        P = r.ports[0];
      near(r.bbox[2], 0, 0.1, art + ': the bottom is on z = 0');
      ok(P.s === 'k' && [40, 50].includes(P.d) && P.d === r.meta.dn, art + ': the sewer port');
      const k = Math.abs(P.dir[0]) ? 0 : 1,
        s = P.dir[0] + P.dir[1];
      near(ext(art, p => Math.hypot(p[1 - k] - P.p[1 - k], p[2] - P.p[2]) < P.d / 2 + 3 && p[k] * s > 0, k, s), P.p[k], 1.5, art + ': the spigot ends at the port');
      near(ext(art, () => true, 2, 1), r.meta.h, 0.6, art + ': the height');
      ok(r.meta.seat > 0 && r.meta.seat <= r.meta.h + 0.01, art + ': the seat is inside the siphon');
      ok(libModelInfo('tece-' + r.meta.legs), art + ': the supports of the siphon exist');
    }
    for (const art of ['660003', '660004', '674000', '3690007']) {
      const m = libModelInfo('tece-' + art).meta;
      ok(m.kit === (art === '674000' ? 3 : 4) && m.min < m.max, art + ': the kit and the range');
    }
    ok(libModelInfo('tece-674002').meta.kit === 2, 'hair grate: the kit of 2');
    // the lengths: five channels (700 / 800 / 900 / 1200 / 1500), six bases (plate II), four profiles × two finishes
    const cnt = t => list.filter(x => x.type === t).length;
    ok(cnt('drch') === 5 && cnt('drbase') === 6 && cnt('drprof') === 8 && cnt('drsif') === 6 && cnt('drleg') === 4, 'drain articles by type');
    console.log('ALL OK');
  } catch (e) {
    console.log('FAIL', e.stack || e);
    process.exit(1);
  }
})();
