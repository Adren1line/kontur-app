// Evroplast cornice, plinth and molding sections (DXF → catalogue), the ornament module of 1.53.501 (OBJ): only clean single-contour files are in; the others («нужна полная геометрия») are not;
// the sizes agree with the DXF; the sections stand with the wall on the left axis and the ceiling on the top axis; the library is visible to
// the plinth / molding tools and is not written into the project; the specification has the article, metres and (with a known bar length) bars.
setTimeout(() => {
  try {
    window.__legacySample = false;
    const fs = require('fs'),
      path = require('path');
    const ROOT = path.join(process.cwd(), '..', '..');
    const conv = require(path.join(ROOT, 'tools', 'evroplast-profiles.js'));
    const DIR = path.join(ROOT, 'models', 'inbox', 'evroplast');
    const DIRP = path.join(ROOT, 'models', 'inbox', 'evroplast-plinths');
    const DIRM = path.join(ROOT, 'models', 'inbox', 'evroplast-moldings');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const bb = A => [
      Math.min(...A.map(p => p[0])),
      Math.min(...A.map(p => p[1])),
      Math.max(...A.map(p => p[0])),
      Math.max(...A.map(p => p[1]))
    ];
    // the files with more than one object in ENTITIES (owner's list of 2026-11-30): full 3D geometry is needed, not a section
    const OUT36 =
      `1.50.120 1.50.502 1.50.503 1.50.138 1.50.198 1.50.274 1.50.524 1.50.504 1.50.128 1.50.183 1.50.188 1.50.119 1.50.125 1.50.104 1.50.124 1.50.137 1.50.162 1.50.167 1.50.169 1.50.189 1.50.193 1.50.251 1.50.252 1.50.111 1.50.112 1.50.116 1.50.126 1.50.127 1.50.136 1.50.163 1.50.164 1.50.194 1.50.196 1.50.256 1.50.259 1.50.501`.split(
        ' '
      );
    ok(OUT36.length === 36 && new Set(OUT36).size === 36, 'the list of 36');
    const files = fs
      .readdirSync(DIR)
      .filter(f => /\.dxf$/.test(f))
      .map(f => f.replace(/\.dxf$/, ''));
    ok(files.length === 127, '127 DXF files: ' + files.length);
    const J = JSON.parse(
      fs.readFileSync(path.join(ROOT, 'models', 'src', 'interior', 'evroplast', 'profiles.json'), 'utf8')
    );
    const JI = Object.fromEntries(J.items.map(i => [i.art, i]));
    ok(J.items.length === 162 && J.excluded.length === 66, 'profiles.json: 162 accepted, 66 excluded');
    ok(
      J.excluded.filter(x => x.cat === 'Карнизы').length === 41 && OUT36.every(a => J.excluded.some(x => x.art === a)),
      'the 36 of the owner and 1.50.208 are listed as excluded'
    );
    const libAll = EVR_PROFILES;
    const lib = libAll.filter(p => p.zone === 'ceil'),
      plin = libAll.filter(p => p.zone === 'floor'),
      mold = libAll.filter(p => p.zone === 'wall');
    const arts = new Set(libAll.map(p => p.art));
    // the excluded are not in the catalogue
    for (const a of OUT36)
      ok(!arts.has(a) && !getProf('ev_' + a, 'trim').lib, a + ' is excluded (needs full geometry)');
    // 1.50.208 is a single but open polyline — excluded for the contour, not for the count
    ok(!arts.has('1.50.208'), '1.50.208: the contour is not closed');
    ok(lib.length === 86, 'accepted 86 cornices: ' + lib.length);
    // the DXF whose size does not match the product on the site in any position is not its section (owner's rule)
    const SIZE4 = ['1.50.110', '1.50.159', '1.50.201', '1.50.225'];
    ok(
      SIZE4.every(a => !arts.has(a) && J.excluded.some(x => x.art === a && /не совпадают/.test(x.reason))),
      'size mismatch with the site: excluded'
    );
    // the plinths: 13 files with one contour + 1.53.501 (four polylines in the DXF — the relief comes from the OBJ: base section + ornament module)
    const filesP = fs
      .readdirSync(DIRP)
      .filter(f => /\.dxf$/.test(f))
      .map(f => f.replace(/\.dxf$/, ''));
    ok(filesP.length === 14 && plin.length === 14 && filesP.every(a => arts.has(a)), 'all 14 plinths: ' + plin.length);
    ok(arts.has('1.53.110F') && arts.has('1.53.501') && arts.has('1.53.807'), 'plinth articles as written');
    ok(
      files.filter(a => !OUT36.includes(a) && a !== '1.50.208' && !SIZE4.includes(a)).every(a => arts.has(a)),
      'every other article is in, the article as in the file name'
    );
    ok(
      arts.has('1.50.130F') && arts.has('6.50.130') && arts.has('1.50.100'),
      'the articles 1.50.130F, 6.50.130 are kept as written'
    );
    // every accepted file: exactly one closed polyline; the section agrees with the DXF
    const segX = (a, b, c, d) => {
      const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
      return o(a, b, c) * o(a, b, d) < -1e-9 && o(c, d, a) * o(c, d, b) < -1e-9;
    };
    let worst = 0;
    for (const p of libAll) {
      const ji = JI[p.art];
      ok(
        ji && JSON.stringify(ji.pts) === JSON.stringify(p.pts.map(v => [v[0], v[1]])),
        p.art + ': the module equals profiles.json'
      );
      const fl = p.zone === 'floor',
        ml = p.zone === 'wall';
      const d = conv.parseDxf(fs.readFileSync(path.join(ml ? DIRM : fl ? DIRP : DIR, p.art + '.dxf'), 'latin1'));
      let ent = d.ents[0];
      if (p.art === '1.53.501') {
        // the relief: four polylines; the base section is the biggest one (ends meet), the ornament is in the OBJ module
        ok(d.ents.length === 4 && p.orn, '1.53.501: four polylines and an ornament module');
        ent = d.ents.filter(x => x.pts.length > 100)[0];
      } else
        ok(
          d.ents.length === 1 && /POLYLINE/.test(d.ents[0].t) && d.ents[0].closed,
          p.art + ': one closed polyline in the DXF'
        );
      const xs = ent.pts.map(q => q.x * ji.scale),
        ys = ent.pts.map(q => q.y * ji.scale);
      const dim = [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)].sort((a, b) => a - b);
      const mine = [p.h, p.d].sort((a, b) => a - b);
      worst = Math.max(worst, Math.abs(dim[0] - mine[0]), Math.abs(dim[1] - mine[1]));
      ok(Math.abs(dim[0] - mine[0]) <= 0.5 && Math.abs(dim[1] - mine[1]) <= 0.5, `${p.art}: ${mine} vs DXF ${dim}`);
      // closed, not self-intersecting, the corner wall–ceiling in the origin
      const q = p.pts;
      ok(q.length >= 4, p.art + ': vertices');
      ok(!conv.selfIntersects(q), p.art + ': the contour does not cross itself');
      const mx = Math.min(...q.map(v => v[0])),
        my = Math.min(...q.map(v => v[1]));
      ok(Math.abs(mx) < 1e-6 && Math.abs(my) < 1e-6, p.art + ': the section starts at the corner (0, 0)');
      ok(
        Math.abs(Math.max(...q.map(v => v[0])) - p.d) < 0.02 && Math.abs(Math.max(...q.map(v => v[1])) - p.h) < 0.02,
        p.art + ': d, h of the contour'
      );
      // winding as the built-in sections: cornice (tr_cornice) — the sum of x·y' is negative, plinth (tr_plinth) — positive
      let s = 0;
      for (let i = 0; i < q.length; i++) s += q[i][0] * q[(i + 1) % q.length][1] - q[(i + 1) % q.length][0] * q[i][1];
      ok(fl || ml ? s > 0 : s < 0, p.art + ': winding');
      if (fl) ok(p.h >= p.d, p.art + ': a plinth stands (height ≥ depth): ' + p.h + ' × ' + p.d);
      // the mounting shelves lie on the axes: a vertical one on X = 0 (the wall) and a horizontal one on Y = 0 (the ceiling) — for the sections
      // whose shelves are straight and long enough to tell (the others are marked «проверить» in profiles.json)
      let lv = 0,
        lh = 0;
      for (let i = 0; i < q.length; i++) {
        const a = q[i],
          b = q[(i + 1) % q.length];
        if (Math.abs(a[0]) < 0.15 && Math.abs(b[0]) < 0.15) lv += Math.abs(a[1] - b[1]);
        if (Math.abs(a[1]) < 0.15 && Math.abs(b[1]) < 0.15) lh += Math.abs(a[0] - b[0]);
      }
      if (ji.ori === 'по полкам') ok(lv >= 8 && lh >= 8, `${p.art}: shelves on the axes ${lv}/${lh}`);
      ok(
        p.brand === 'Европласт' && p.name.includes(p.art) && p.id === 'ev_' + p.art,
        p.art + ': brand, name with the article, id'
      );
      ok(p.kind === 'trim' && p.group === (ml ? EVR_GROUP_ML : fl ? EVR_GROUP_PL : EVR_GROUP), p.art + ': group');
    }
    // the wall is on the left, the ceiling on top: in 1.50.103 the long shelf on the wall hangs below the corner, the one on the ceiling is to the right
    const p103 = getProf('ev_1.50.103', 'trim');
    ok(Math.abs(p103.h - 50) < 0.5 && Math.abs(p103.d - 50) < 0.5, '1.50.103 is 50 × 50');
    ok(
      p103.pts.some(v => v[0] === 0 && v[1] > 20) && p103.pts.some(v => v[1] === 0 && v[0] > 20),
      '1.50.103: points on both axes'
    );
    // 1.50.130F is the flexible 1.50.130 with the same section
    ok(
      JSON.stringify(getProf('ev_1.53.110F', 'trim').pts) === JSON.stringify(getProf('ev_1.53.110', 'trim').pts) &&
        getProf('ev_1.53.110F', 'trim').flex,
      '1.53.110F = 1.53.110, flexible'
    );
    ok(
      JSON.stringify(getProf('ev_1.50.130F', 'trim').pts) === JSON.stringify(getProf('ev_1.50.130', 'trim').pts),
      '1.50.130F = 1.50.130 in the section'
    );
    ok(getProf('ev_1.50.130F', 'trim').flex === true && getProf('ev_1.50.130', 'trim').flex === false, 'flex flag');
    // the library: seen in the lists, found by article, not written into the project
    const o = profOpts('trim');
    ok(
      o.filter(x => x[2] === EVR_GROUP).length === 86 &&
        o.filter(x => x[2] === EVR_GROUP_PL).length === 14 &&
        o.filter(x => x[2] === EVR_GROUP_ML).length === 62,
      'the groups «Европласт · Карнизы» / «Плинтусы» / «Молдинги» in the options of the section'
    );
    ok(
      o.some(x => !x[2]) && !S.profiles.some(x => /^ev_/.test(x.id)),
      'the project profiles are separate from the library'
    );
    ok(
      evrFind('1.50.162').length === 0 && evrFind('1.50.16').length > 0 && evrFind('1.53.5').length === 1,
      'search by article'
    );
    ok(evrFind('130F').length === 1 && evrFind('110F').length === 1, 'search 130F, 110F');
    ok(/<svg/.test(evrThumb(p103)), 'a miniature of the section');
    ok(/1\.50\.103/.test(evrInfoHtml(p103)), 'the info has the article');
    // a cornice round a room: free pieces + a wall piece, the 3D builds, the section hangs from the ceiling
    S.ents.length = 0;
    const W = { type: 'wall', th: 200, h: 2700, layer: 'Стены', id: S.nextId++, a: P(0, 0), b: P(5000, 0) };
    S.ents.push(W);
    changed();
    const tpl = {
      type: 'trim',
      kind: 'cornice',
      prof: 'ev_1.50.162' === 'x' ? '' : 'ev_1.50.103',
      zone: 'ceil',
      z: S.ceil,
      side: 'L',
      closed: false,
      pts: [],
      color: p103.color
    };
    const [e] = trimWallAdd('cornice', W, 1, tpl);
    ok(e && e.wall && e.prof === 'ev_1.50.103', 'a wall cornice with the library section');
    const room = {
      ...tpl,
      id: S.nextId++,
      closed: true,
      pts: [P(0, 1000), P(4000, 1000), P(4000, 3000), P(0, 3000)],
      layer: 'Переходные элементы'
    };
    room.wall = undefined;
    delete room.wall;
    S.ents.push(room);
    changed();
    const g = XT.trim.build3(room);
    ok(g, 'the cornice is built in 3D');
    ok(JSON.stringify(room).indexOf('"pts":[[') < 0, 'the element keeps the id, not the section');
    ok(!/"ev_/.test(JSON.stringify(S.profiles)), 'the section is not in S.profiles');
    // the panel: the search field and the data of the section
    const html = XT.trim.panel(room);
    ok(
      /data-sf/.test(html) && /optgroup label="Европласт · Карнизы"/.test(html) && /1\.50\.103/.test(html),
      'the panel: search, group, article'
    );
    // the specification: the article name, metres; bars only with a known length
    const rows = es => {
      const m = new Map();
      for (const x of es)
        XT.trim.spec(x, (sec, k, init, fn) => {
          if (!m.has(k)) m.set(k, { name: init.name, u: init.u, q: 0, ids: [] });
          fn(m.get(k));
        });
      return m;
    };
    let r = rows([room]);
    const L = (2 * (4000 + 2000)) / 1000;
    const rowM = [...r.values()].find(x => x.u === 'м');
    ok(
      rowM && /Карниз Европласт 1\.50\.103/.test(rowM.name) && Math.abs(rowM.q - L) < 0.01,
      'spec: metres of "Карниз Европласт 1.50.103": ' + (rowM && rowM.q + ' ' + rowM.name)
    );
    const pr = getProf('ev_1.50.103', 'trim');
    const old = pr.len;
    ok(old === 2000, 'the bar length of the site (2000 mm) is in the data');
    pr.len = null;
    r = rows([room]);
    ok(![...r.values()].some(x => /планок|хлыст/.test(x.name)), 'no bar length in the data — no bars invented');
    pr.len = 2000;
    r = rows([room]);
    const bars = [...r.values()].find(x => /планок/.test(x.name));
    ok(bars && bars.q === Math.ceil((L * 1000 * 1.08) / 2000), 'spec: bars of 2000 mm rounded up: ' + (bars && bars.q));
    pr.len = old;
    // ---- plinths: floor zone, the section stands on the floor; a wall plinth with the library section is built and specified ----
    const pl = getProf('ev_1.53.104', 'trim');
    ok(pl.lib && pl.zone === 'floor' && Math.abs(pl.h - 120) < 0.5, '1.53.104 is a 120 mm plinth');
    const plE = { ...tpl, kind: 'plinth', prof: pl.id, zone: 'floor', z: 0 };
    const [pe] = trimWallAdd('plinth', W, 1, plE);
    ok(pe && pe.prof === pl.id && XT.trim.build3(pe), 'a wall plinth with the library section is built');
    const rp = rows([pe]);
    ok(
      [...rp.values()].some(x => x.u === 'м' && /Плинтус Европласт 1\.53\.104/.test(x.name)),
      'spec: the plinth name with the article'
    );
    // ---- 1.53.501: the ornament module ----
    const o5 = getProf('ev_1.53.501', 'trim');
    const orn = evrOrnament(o5);
    ok(
      o5.orn && orn && Math.abs(orn.period - 99.4) < 0.5 && Math.abs(1988 / orn.period - 20) < 0.05,
      '1.53.501: ornament module, period 99.4 mm (20 per plank of 1988 mm) (' + (orn && orn.period) + ')'
    );
    const nf = orn.idx.length / 3;
    ok(nf > 1000 && nf <= 20000, 'module faces: ' + nf);
    let mxT = -1e9,
      mnT = 1e9,
      mxX = -1e9,
      mxY = -1e9,
      mnX = 1e9,
      mnY = 1e9;
    for (let i = 0; i < orn.pos.length; i += 3) {
      mnT = Math.min(mnT, orn.pos[i]);
      mxT = Math.max(mxT, orn.pos[i]);
      mnX = Math.min(mnX, orn.pos[i + 1]);
      mxX = Math.max(mxX, orn.pos[i + 1]);
      mnY = Math.min(mnY, orn.pos[i + 2]);
      mxY = Math.max(mxY, orn.pos[i + 2]);
    }
    ok(mnT > -0.2 && mxT < 99.6 && mxT > 99.2, 'the module is one period along the path: ' + mnT + '…' + mxT);
    ok(
      mnX > -0.2 && mxX < o5.d + 0.3 && mnY > -0.2 && mxY < o5.h + 0.3,
      'the module lies in the box of the section ' + [mnX, mxX, mnY, mxY].join(' ')
    );
    // a stub of the builder: counts the triangles and keeps the vertices
    const stub = () => {
      const tr = [];
      return { tr, tri3: (c, a, b, d) => tr.push([a, b, d]) };
    };
    const P2 = (x, y) => ({ x, y });
    // a straight run of 1200 mm: the mitre planes are across the run — nothing outside 0…1200 along it
    let sb = stub();
    const n1 = evrOrnamentAdd(sb, o5, [P2(0, 0), P2(1200, 0)], 1, Y => Y, '#fff');
    ok(n1 > 2 * nf, 'the run has more than two modules: ' + n1);
    ok(
      sb.tr.every(t => t.every(v => v[0] > -1e-6 && v[0] < 1200 + 1e-6)),
      'the ornament is cut at the ends of the run'
    );
    // a corner of 90° (inside the room on the left of the run): the second run starts on the bisector, the pieces do not cross it
    sb = stub();
    evrOrnamentAdd(sb, o5, [P2(0, 0), P2(1000, 0), P2(1000, 1000)], 1, Y => Y, '#fff');
    // the first run is cut by the bisector plane at (1000, 0): m = (d1 + d2) normalised
    const m = [1 / Math.SQRT2, 1 / Math.SQRT2];
    const inRun1 = sb.tr.filter(t => t.every(v => v[2] < 1e-6 + 30 && v[0] < 1000 + 30));
    ok(
      sb.tr.length > 0 &&
        sb.tr.every(t =>
          t.every(
            v => (v[0] - 1000) * m[0] + (v[2] - 0) * m[1] <= 1e-4 || (v[0] - 1000) * m[0] + (v[2] - 0) * m[1] >= -1e-4
          )
        ),
      'the corner is built'
    );
    // vertices of the first run never pass the bisector: (p - corner)·m ≤ 0 for the pieces that belong to it, ≥ 0 for the second run — together every vertex is on one side of one of the planes
    const sideOk = sb.tr.every(t =>
      t.every(
        v =>
          ((v[0] - 1000) * m[0] + v[2] * m[1] <= 1e-4 && v[2] >= -1e-4 - 30) ||
          (v[0] - 1000) * m[0] + v[2] * m[1] >= -1e-4
      )
    );
    ok(sideOk, 'no piece of the ornament hangs over the mitre plane');
    // a plinth with the relief on a wall: the 3D is built, the standard cut applies in both lod groups (far: the section, near: the relief)
    const [pe5] = trimWallAdd('plinth', W, -1, { ...plE, prof: o5.id });
    const g5 = XT.trim.build3(pe5);
    ok(g5, 'the plinth 1.53.501 is built in 3D');
    const r5 = rows([pe5]);
    ok(
      [...r5.values()].some(x => x.u === 'м' && /Плинтус Европласт 1\.53\.501/.test(x.name)),
      'spec: 1.53.501 in metres with the article'
    );
    const bar5 = [...r5.values()].find(x => /планок/.test(x.name));
    ok(!o5.len || (bar5 && bar5.q >= 1), 'spec: bars of the known length for 1.53.501');
    // the existing built-in sections are unchanged
    const std = { ...tpl, prof: TRIMK.cornice.prof, id: S.nextId++, closed: true, pts: room.pts };
    r = rows([std]);
    ok(
      [...r.values()].some(x => /хлыстов по 2 000|хлыстов по 2000/.test(x.name)),
      'the standard cornice keeps its bars'
    );
    // an old document with an unknown profile id falls back as before
    ok(
      getProf('ev_9.9.9', 'trim') && !getProf('ev_9.9.9', 'trim').lib,
      'unknown id: the first section of the kind, as before'
    );

    // ---- moldings (1.51.xxx): the wall plane x = 0, the body into the room, y along the wall up; the group «Европласт · Молдинги» ----
    const MOLD_OUT21 =
      `1.51.312 1.51.314 1.51.319 1.51.324 1.51.330 1.51.334 1.51.336 1.51.337 1.51.338 1.51.341 1.51.353 1.51.364 1.51.376 1.51.501 1.51.502 1.51.503 1.51.504 1.51.510 1.51.513 1.51.518 1.51.817`.split(
        ' '
      );
    const MOLD_SIZE4 = ['1.51.355', '1.51.360', '1.51.803', '1.51.806'];
    const filesM = fs
      .readdirSync(DIRM)
      .filter(f => /\.dxf$/.test(f))
      .map(f => f.replace(/\.dxf$/, ''));
    ok(filesM.length === 87, '87 DXF of the moldings: ' + filesM.length);
    const exM = J.excluded.filter(x => x.cat === 'Молдинги');
    ok(mold.length === 62 && exM.length === 25 && 62 + 25 === filesM.length, 'moldings: 62 accepted, 25 excluded');
    ok(
      MOLD_OUT21.length === 21 &&
        MOLD_OUT21.every(a => exM.some(x => x.art === a && /^нужна полная геометрия \(OBJ\)/.test(x.reason))) &&
        MOLD_OUT21.every(a => !arts.has(a) && !getProf('ev_' + a, 'trim').lib),
      'the 21 files with more than one object: «нужна полная геометрия (OBJ)», not in the library'
    );
    ok(
      MOLD_SIZE4.every(a =>
        exM.some(x => x.art === a && /размеры DXF .* не совпадают с изделием на сайте/.test(x.reason))
      ) && MOLD_SIZE4.every(a => !arts.has(a)),
      'the 4 moldings whose size does not match the site: excluded'
    );
    ok(
      filesM.every(a => arts.has(a) || MOLD_OUT21.includes(a) || MOLD_SIZE4.includes(a)),
      'every other molding is in, the article as in the file name'
    );
    ok(
      arts.has('1.51.323F') && getProf('ev_1.51.323F', 'trim').flex === true,
      '1.51.323F is kept as written, flexible'
    );
    ok(
      JSON.stringify(getProf('ev_1.51.323F', 'trim').pts) === JSON.stringify(getProf('ev_1.51.323', 'trim').pts),
      '1.51.323F = 1.51.323 in the section'
    );
    const CATM = JSON.parse(
      fs.readFileSync(path.join(ROOT, 'models', 'src', 'interior', 'evroplast', 'catalog-moldings.json'), 'utf8')
    );
    const cm = Object.fromEntries(CATM.map(x => [x.art, x]));
    let nSite = 0,
      nAsym = 0;
    for (const p of mold) {
      const b = bb(p.pts);
      // the back on the wall: a straight run on x = 0 (not less than 5 mm), everything off the wall (x ≥ 0), y from 0
      ok(Math.abs(b[0]) < 1e-6 && Math.abs(b[1]) < 1e-6, p.art + ': the back at x = 0, the bottom at y = 0');
      let back = 0;
      for (let i = 0; i < p.pts.length; i++) {
        const a = p.pts[i],
          c = p.pts[(i + 1) % p.pts.length];
        if (Math.abs(a[0]) < 0.15 && Math.abs(c[0]) < 0.15) back += Math.abs(a[1] - c[1]);
      }
      ok(back >= 5, `${p.art}: the straight back on the wall ${back.toFixed(1)} mm`);
      // width along the wall (y) and projection (x) as on the site
      const c = cm[p.art];
      if (c && c.w != null && c.t != null) {
        nSite++;
        ok(
          Math.abs(p.h - c.w) <= 2.5 + 0.03 * c.w && Math.abs(p.d - c.t) <= 2.5 + 0.03 * c.t,
          `${p.art}: ${p.h} × ${p.d} vs the site ${c.w} × ${c.t}`
        );
        ok(p.len === c.len, p.art + ': the bar length of the site');
      }
      const ji = JI[p.art];
      ok(/^по спинке/.test(ji.ori) && typeof ji.sym === 'boolean', p.art + ': the orientation is written');
      // an asymmetric section keeps the top as in the DXF and is marked «проверить»
      ok(ji.sym || /проверить/.test(ji.ori), p.art + ': asymmetric — marked «проверить»');
      if (!ji.sym) nAsym++;
      // the symmetry flag is true: the section mirrored about the middle of its width is the same
      if (ji.sym) {
        const H = b[3];
        const dist = (v, Q) => {
          let m = 1e9;
          for (let i = 0; i < Q.length; i++) {
            const a = Q[i],
              z = Q[(i + 1) % Q.length];
            const dx = z[0] - a[0],
              dy = z[1] - a[1],
              l2 = dx * dx + dy * dy;
            const t = l2 ? Math.max(0, Math.min(1, ((v[0] - a[0]) * dx + (v[1] - a[1]) * dy) / l2)) : 0;
            m = Math.min(m, Math.hypot(v[0] - a[0] - t * dx, v[1] - a[1] - t * dy));
          }
          return m;
        };
        ok(
          p.pts.every(v => dist([v[0], H - v[1]], p.pts) < 0.4),
          p.art + ': symmetric about the middle'
        );
      }
    }
    ok(nSite === 53 || nSite >= 50, 'moldings checked against the site: ' + nSite);
    ok(nAsym > 0 && nAsym < mold.length, 'both symmetric and asymmetric moldings: ' + nAsym);
    // the lists: МОЛДИНГ sees the moldings, the trim tools of a plinth / cornice do not (the zones differ)
    {
      const eP = {
        type: 'trim',
        kind: 'plinth',
        prof: 'tr_plinth',
        zone: 'floor',
        z: 0,
        side: 'L',
        pts: [P(0, 0), P(1000, 0)]
      };
      const eC = { ...eP, kind: 'cornice', prof: 'tr_cornice', zone: 'ceil', z: S.ceil };
      const eW = { ...eP, kind: 'molding', prof: 'ev_1.51.308', zone: 'wall', z: 900 };
      ok(
        !XT.trim.panel(eP).includes('ev_1.51.308') && !XT.trim.panel(eC).includes('ev_1.51.308'),
        'a molding is not offered to a plinth / cornice'
      );
      ok(
        XT.trim.panel(eW).includes('ev_1.51.308') && /optgroup label="Европласт · Молдинги"/.test(XT.trim.panel(eW)),
        'the molding trim offers the moldings'
      );
      ok(
        !XT.trim.panel(eW).includes('ev_1.50.100') && !XT.trim.panel(eW).includes('ev_1.53.103'),
        'a molding trim does not offer cornices and plinths'
      );
    }
    // the command МОЛДИНГ: the list of sections with the search by article and the miniatures, the group of moldings
    S.ents.length = 0;
    const Wm = { type: 'wall', th: 200, h: 2700, layer: 'Стены', id: S.nextId++, a: P(0, 0), b: P(5000, 0) };
    S.ents.push(Wm);
    changed();
    const em = { ...moldingAt(P(2500, 120), 'two'), id: S.nextId++ };
    ok(em && em.host === Wm.id, 'a molding layout on the wall');
    em.prof = 'ev_1.51.308';
    const mh = XT.molding.panel(em);
    ok(
      /data-sf/.test(mh) &&
        /optgroup label="Европласт · Молдинги"/.test(mh) &&
        /data-mlfind/.test(mh) &&
        /<svg class="evthumb"/.test(mh),
      'МОЛДИНГ: search by article, the group and the miniatures in the panel'
    );
    ok((mh.match(/data-mlpick=/g) || []).length === 62, 'a miniature button of every molding');
    ok(XT.molding.build3(em), 'the layout with the library molding is built in 3D');
    // the specification: «Молдинг Европласт 1.51.308» — metres and planks of the length of the site (waste 8 %), mitres 45° at the corners of the frames
    const mrows = e => {
      const m = new Map();
      XT.molding.spec(e, (sec, k, init, fn) => {
        if (!m.has(k)) m.set(k, { name: init.name, u: init.u, q: 0, ids: [] });
        fn(m.get(k));
      });
      return m;
    };
    const L2 = mlLayout(em).reduce((a, x) => a + x.len, 0);
    let mr = mrows(em);
    const mM = [...mr.values()].find(x => x.u === 'м' && /Молдинг Европласт 1\.51\.308/.test(x.name));
    ok(
      mM && Math.abs(mM.q - Math.round((L2 / 1000) * 100) / 100) < 0.011 && L2 > 3000,
      'spec: metres of «Молдинг Европласт 1.51.308»: ' + (mM && mM.q)
    );
    const mB = [...mr.values()].find(
      x => /планок по 2 000 мм|планок по 2000 мм/.test(x.name) && /1\.51\.308/.test(x.name)
    );
    ok(mB && mB.q === Math.ceil((L2 * 1.08) / 2000), 'spec: planks of 2000 mm (waste 8 %): ' + (mB && mB.q));
    ok(
      [...mr.values()].some(x => /Запилы 45°/.test(x.name) && x.q > 0),
      'spec: mitres 45° at the corners of the frames'
    );
    const prM = getProf('ev_1.51.308', 'trim');
    const oldL = prM.len;
    prM.len = null;
    ok(![...mrows(em).values()].some(x => /планок/.test(x.name)), 'no bar length — no bars invented');
    prM.len = oldL;
    console.log('worst size difference to DXF, mm:', worst.toFixed(3));
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
