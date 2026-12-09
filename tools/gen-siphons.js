// Generator of the models of siphons and of the Viega Advantix Vario drain (docs/MODELS.md, cards «Сифоны раковины», «Сифон ванны Viega Multiplex», «Сифон стиральной
// машины Alca APS6», «Трап Viega Advantix Vario»): takes the OBJ files of the owner (folder inbox-models/sel), cuts them into the pieces that the program moves (the tube of a siphon
// is stretched between its pieces, the end pieces of the channel stand at its ends), drops what is not seen, simplifies the mesh (tools/mesh-simplify.js) and writes
// into models/src/plumbing/<type>/<id>/ the files model.obj.gz, model.mtl, model.json, NAME.txt. Then run node tools/models.js.
// Usage: node tools/gen-siphons.js [--src /home/claude/inbox-models/sel] [--only grohe,mcalpine,alca,multiplex,vario]
'use strict';
const fs = require('fs'),
  path = require('path'),
  zlib = require('zlib');
const { simplifyObj } = require('./mesh-simplify.js');

const ROOT = path.join(__dirname, '..');
const arg = (k, d) => {
  const i = process.argv.indexOf(k);
  return i > 0 ? process.argv[i + 1] : d;
};
const SRC = arg('--src', '/home/claude/inbox-models/sel');
const ONLY = (arg('--only', '') || '').split(',').filter(Boolean);

/** Reads an OBJ: { V: [[x, y, z]], F: [{ m, v: [i, j, k] }] } (polygons are fanned). */
function readObj(file) {
  const V = [],
    F = [];
  let m = '';
  for (const l of fs.readFileSync(file, 'utf8').split('\n')) {
    const c = l.charCodeAt(0);
    if (c === 118 && l.charCodeAt(1) === 32) {
      const a = l.split(/\s+/);
      V.push([+a[1], +a[2], +a[3]]);
    } else if (l.startsWith('usemtl ')) m = l.slice(7).trim();
    else if (c === 102 && l.charCodeAt(1) === 32) {
      const a = l
        .trim()
        .split(/\s+/)
        .slice(1)
        .map(s => parseInt(s, 10) - 1);
      for (let k = 1; k + 1 < a.length; k++) F.push({ m, v: [a[0], a[k], a[k + 1]] });
    }
  }
  return { V, F };
}
/** Connected components of the faces of one material (vertices welded by 0.05 mm), biggest first: [{ mat, tris: [face index], lo, hi }]. */
function components(o) {
  const key = v => v.map(x => Math.round(x * 20)).join();
  const id = new Map(),
    w = new Int32Array(o.V.length);
  o.V.forEach((v, i) => {
    const k = key(v);
    if (!id.has(k)) id.set(k, id.size);
    w[i] = id.get(k);
  });
  const par = Int32Array.from({ length: id.size }, (_, i) => i);
  const find = x => {
    while (par[x] !== x) x = par[x] = par[par[x]];
    return x;
  };
  const groups = new Map();
  for (const f of o.F) {
    const a = find(w[f.v[0]]);
    par[find(w[f.v[1]])] = a;
    par[find(w[f.v[2]])] = a;
  }
  o.F.forEach((f, i) => {
    const k = f.m + '|' + find(w[f.v[0]]);
    if (!groups.has(k)) groups.set(k, { mat: f.m, tris: [], lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] });
    const g = groups.get(k);
    g.tris.push(i);
    for (const vi of f.v)
      for (let a = 0; a < 3; a++) {
        g.lo[a] = Math.min(g.lo[a], o.V[vi][a]);
        g.hi[a] = Math.max(g.hi[a], o.V[vi][a]);
      }
  });
  return [...groups.values()].sort((a, b) => b.tris.length - a.tris.length);
}
/** The faces of a list of components as point triples: components of the material `mat` by their number in the list of that material (biggest first); all — every face of the material. */
function pick(o, comps, mat, nums) {
  const per = {};
  const out = [];
  for (const c of comps) {
    per[c.mat] = per[c.mat] || 0;
    const k = per[c.mat]++;
    if (c.mat === mat && (nums === 'all' || nums.includes(k)))
      for (const i of c.tris) out.push(o.F[i].v.map(v => o.V[v]));
  }
  return out;
}
/** Cuts triangles by the plane axis = c: { lo (axis < c), hi (axis >= c) } (a triangle crossing the plane is split, the pieces are fanned). */
function cut(tris, ax, c) {
  const lo = [],
    hi = [];
  const fan = (p, out) => {
    for (let k = 1; k + 1 < p.length; k++) out.push([p[0], p[k], p[k + 1]]);
  };
  for (const t of tris) {
    const l = [],
      h = [];
    for (let i = 0; i < 3; i++) {
      const a = t[i],
        b = t[(i + 1) % 3];
      const ia = a[ax] < c,
        ib = b[ax] < c;
      (ia ? l : h).push(a);
      if (ia !== ib) {
        const s = (c - a[ax]) / (b[ax] - a[ax]);
        const q = [0, 1, 2].map(k => (k === ax ? c : a[k] + (b[k] - a[k]) * s));
        l.push(q);
        h.push(q);
      }
    }
    if (l.length >= 3) fan(l, lo);
    if (h.length >= 3) fan(h, hi);
  }
  return { lo, hi };
}
/** The triangles whose centre is inside the box [x0, x1, y0, y1, z0, z1] (and the rest). */
function inBox(tris, b) {
  const yes = [],
    no = [];
  for (const t of tris) {
    const c = [0, 1, 2].map(k => (t[0][k] + t[1][k] + t[2][k]) / 3);
    (c[0] >= b[0] && c[0] <= b[1] && c[1] >= b[2] && c[1] <= b[3] && c[2] >= b[4] && c[2] <= b[5] ? yes : no).push(t);
  }
  return { yes, no };
}
/** Simplifies point triples to about `faces` triangles (the mesh is welded; the open edges and the borders stay): point triples. */
function simp(tris, faces) {
  if (!tris.length) return [];
  const id = new Map(),
    V = [];
  const F = [];
  for (const t of tris) {
    const ix = t.map(p => {
      const k = p.map(x => Math.round(x * 2000)).join();
      if (!id.has(k)) {
        id.set(k, V.length);
        V.push(p);
      }
      return id.get(k);
    });
    if (ix[0] !== ix[1] && ix[1] !== ix[2] && ix[0] !== ix[2]) F.push(ix);
  }
  const txt =
    V.map(p => `v ${p[0]} ${p[1]} ${p[2]}`).join('\n') +
    '\ng p\n' +
    F.map(f => `f ${f[0] + 1} ${f[1] + 1} ${f[2] + 1}`).join('\n') +
    '\n';
  const r = simplifyObj(txt, { faces: faces && tris.length > faces ? faces : 0, eps: 0.001 });
  const W = [],
    out = [];
  for (const l of r.obj.split('\n')) {
    if (l.startsWith('v ')) W.push(l.split(' ').slice(1).map(Number));
    else if (l.startsWith('f ')) {
      const a = l.split(' ').slice(1).map(Number);
      out.push(a.map(i => W[i - 1]));
    }
  }
  return out;
}
const bbox = tris => {
  const lo = [1e9, 1e9, 1e9],
    hi = [-1e9, -1e9, -1e9];
  for (const t of tris)
    for (const p of t) for (let k = 0; k < 3; k++) ((lo[k] = Math.min(lo[k], p[k])), (hi[k] = Math.max(hi[k], p[k])));
  return { lo, hi };
};
const move = (tris, d) => tris.map(t => t.map(p => [p[0] + d[0], p[1] + d[1], p[2] + d[2]]));
/** Writes the model: pieces = [{ mat, col, tag, tris }] (every piece is a material of its own), json — model.json without the materials; files go to models/src/plumbing/<type>/<id>/. */
function emit(json, pieces, name) {
  const dir = path.join(ROOT, 'models', 'src', json.section, json.type, json.id);
  fs.mkdirSync(dir, { recursive: true });
  const out = ['mtllib model.mtl'],
    mtl = [];
  let n = 0;
  const faces = [];
  const materials = {};
  for (const P of pieces) {
    const ix = new Map();
    const fl = [];
    for (const t of P.tris) {
      const a = t.map(p => {
        const k = p.map(x => Math.round(x * 2000)).join();
        if (!ix.has(k)) {
          ix.set(k, ++n);
          out.push(`v ${+p[0].toFixed(4)} ${+p[1].toFixed(4)} ${+p[2].toFixed(4)}`);
        }
        return ix.get(k);
      });
      if (a[0] !== a[1] && a[1] !== a[2] && a[0] !== a[2]) fl.push(`f ${a.join(' ')}`);
    }
    faces.push(`usemtl ${P.mat}`, ...fl);
    const c = P.col;
    mtl.push(
      `newmtl ${P.mat}\nKd ${[1, 3, 5].map(i => +(parseInt(c.slice(i, i + 2), 16) / 255).toFixed(4)).join(' ')}\nd 1\n`
    );
    materials[P.mat] = { tag: P.tag, col: P.col };
    json.parts = (json.parts || []).concat(P.part ? [P.part] : []);
    console.log(`  ${json.id}/${P.mat}: ${fl.length} triangles`);
  }
  fs.writeFileSync(path.join(dir, 'model.obj.gz'), zlib.gzipSync(out.concat(faces).join('\n') + '\n', { level: 9 }));
  fs.writeFileSync(path.join(dir, 'model.mtl'), mtl.join('\n'));
  fs.writeFileSync(path.join(dir, 'NAME.txt'), name + '\n');
  json.materials = materials;
  fs.writeFileSync(path.join(dir, 'model.json'), JSON.stringify(json, null, 2) + '\n');
}
const load = d => {
  const o = readObj(path.join(SRC, d, 'model.obj'));
  return { o, comps: components(o) };
};
const part = (mat, tag, extra) => ({ id: mat, tag, select: { mat }, ...extra });

/** Pieces by cuts: cutZ splits off `top` (above), cutY splits off `arm` (side armSide of the plane cutY) from the rest `body`; every piece is simplified to `faces`. */
function basinPieces(tris, K, col, tag, faces) {
  const z = cut(tris, 2, K.cutZ);
  const y = cut(z.lo, 1, K.cutY);
  const arm = K.armSide > 0 ? y.hi : y.lo,
    body = K.armSide > 0 ? y.lo : y.hi;
  const mk = (id, t, f) => ({
    mat: id,
    col,
    tag: `${tag}: ${id === 'top' ? 'верх' : id === 'arm' ? 'выпуск' : 'корпус'}`,
    tris: simp(t, f),
    part: { id, tag: `${tag}: ${id === 'top' ? 'верх' : id === 'arm' ? 'выпуск' : 'корпус'}`, select: { mat: id } }
  });
  return [mk('body', body, faces), mk('top', z.hi, Math.round(faces / 4)), mk('arm', arm, Math.round(faces / 4))];
}
const base = (id, type, brand, series, name, source, axes, origin, meta) => ({
  id,
  section: 'plumbing',
  type,
  brand,
  series,
  art: 'уточнить',
  name,
  default: true,
  source,
  units: 'mm',
  axes,
  origin,
  meta,
  ports: []
});
const want = k => !ONLY.length || ONLY.includes(k);

if (want('grohe')) {
  const { o, comps } = load('Grohe_Siphon_сифон_для_открытых_мест');
  const tris = pick(o, comps, 'mat0', 'all').concat(pick(o, comps, 'mat1', 'all'));
  const K = { cutZ: 190, cutY: -60, armSide: -1 };
  emit(
    base(
      'grohe-siphon-open',
      'wsif',
      'Grohe',
      'Siphon',
      'Сифон Grohe бутылочный для открытого монтажа, выпуск в стену',
      'owner model «Grohe_Siphon сифон для открытых мест» (SketchUp), mm, Z up; drain axis x = y = 0, the seat of the basin drain is the origin, wall rosette at y = -250 (wall at -y); simplified by tools/gen-siphons.js',
      ['x', 'y', 'z'],
      [0, 0, 263.5],
      { mount: 'open', cutZ: 190 - 263.5, cutY: -60, rv: 16, rh: 16, zOut: 93.5 - 263.5, yEnd: -250, dn: 32 }
    ),
    basinPieces(tris, K, '#b4b7ba', 'Сифон Grohe', 3000),
    'Grohe_Siphon сифон для открытых мест'
  );
}
if (want('mcalpine')) {
  const { o, comps } = load('McAlpine_Siphone_сифон_для_закрытых_мест');
  const tris = pick(o, comps, 'mat0', 'all');
  const K = { cutZ: 160, cutY: 150, armSide: 1 };
  // the file: the outlet to +Y, the drain axis x = 39.0, y = 28.3, the end of the pipe y = 193, its axis z = 106; the program has the wall at -y: axes x, -y, z
  emit(
    base(
      'mcalpine-siphon-closed',
      'wsif',
      'McAlpine',
      'Siphone',
      'Сифон McAlpine трубный для закрытого монтажа (в тумбе), выпуск DN40',
      'owner model «McAlpine Siphone сифон для закрытых мест» (SketchUp), mm, Z up; drain axis at x = 39.0, y = 28.3 of the file (the origin), the outlet to +Y of the file = to the wall (-y); simplified by tools/gen-siphons.js',
      ['x', '-y', 'z'],
      [39.0, 28.3, 206.3],
      {
        mount: 'closed',
        cutZ: 160 - 206.3,
        cutY: -(150 - 28.3),
        rv: 20,
        rh: 20,
        zOut: 106 - 206.3,
        yEnd: -(193 - 28.3),
        dn: 40
      }
    ),
    basinPieces(tris, K, '#f1f2f3', 'Сифон McAlpine', 7000),
    'McAlpine Siphone сифон для закрытых мест'
  );
}
if (want('alca')) {
  const { o, comps } = load('Сфион_для_стиральной_машины_Alca_APS6');
  const colr = { mat0: '#f2f3f4', mat1: '#9ca09f', mat2: '#aaaaaa', mat3: '#c0c0c0', mat4: '#ff3232', mat5: '#1e1e1e' };
  const tg = {
    mat0: 'штуцеры',
    mat1: 'лицевая плита',
    mat2: 'крепёж',
    mat3: 'накладка',
    mat4: 'кольцо',
    mat5: 'корпус и выпуск'
  };
  const pieces = Object.keys(colr).map(m => {
    const t = pick(o, comps, m, 'all');
    return {
      mat: m,
      col: colr[m],
      tag: 'Сифон Alca APS6: ' + tg[m],
      tris: simp(t, m === 'mat0' ? 5000 : 3000),
      part: { id: m, tag: 'Сифон Alca APS6: ' + tg[m], select: { mat: m } }
    };
  });
  // mat6 (red box, 68 mm in front of the plate) is the protective cover of the build site: not drawn
  emit(
    base(
      'alca-aps6',
      'wmsif',
      'Alca',
      'APS6',
      'Сифон Alca APS6 встраиваемый для стиральной машины',
      'owner model «Сфион для стиральной машины Alca APS6» (SketchUp), mm, Z up; front (hoses) to -Y of the file; the red protective box (mat6) is dropped; origin: middle of the plate, its front face (y = 123), axis of the nozzles (z = 218.2)',
      ['x', '-y', 'z'],
      [71, 123, 218.2],
      {
        mount: 'in',
        hose: { x: +(98.2 - 71).toFixed(1), y: +(123 - 79.2).toFixed(1), z: +(178.7 - 218.2).toFixed(1) },
        dn: 40
      }
    ),
    pieces,
    'Сфион для стиральной машины Alca APS6'
  );
}
if (want('multiplex')) {
  const { o, comps } = load('Viega_Multiplex_сифон_для_ванной');
  // mat0: 0 siphon body, 1 overflow (head with the bent tube), 2 outlet elbow, 3.. screws of the siphon; mat1 coupling; mat2 blue pipe
  const m0 = [0, 2];
  const sifT = pick(o, comps, 'mat0', m0).concat(
    pick(
      o,
      comps,
      'mat0',
      Array.from({ length: 40 }, (_, i) => i + 3)
    ).filter(t => t[0][0] > 200) // the screws of the siphon (x > 200 of the file)
  );
  const ovT = pick(o, comps, 'mat0', [1]);
  const head = cut(ovT, 2, 470);
  const pipeAll = head.lo.concat(pick(o, comps, 'mat1', 'all'), pick(o, comps, 'mat2', 'all'));
  // the overflow tube of the kit (a straight run from the siphon, a bend, a slanted corrugated tube up to the cover) does not fit the bath of the program (the cover is 15 mm from the drain, not 353):
  // only the sleeve at the siphon (up to STUB mm from its end) is kept as the part `pipe`; the rest of the way is a tube of the same radius laid by the program between the ports (plumbing/baths.js)
  const STUB = 40;
  const ring = (tris, ax, c, tol) => {
    // the centre and the radius of the vertices of the triangles on the plane axis = c (the section of a tube)
    const pts = [].concat(...tris).filter(p => Math.abs(p[ax] - c) <= tol);
    const k = [0, 1, 2].filter(a => a !== ax);
    const mid = a => (Math.min(...pts.map(p => p[a])) + Math.max(...pts.map(p => p[a]))) / 2;
    const rad = a => (Math.max(...pts.map(p => p[a])) - Math.min(...pts.map(p => p[a]))) / 2;
    return { c: [0, 1, 2].map(a => (a === ax ? c : mid(a))), r: Math.max(rad(k[0]), rad(k[1])) };
  };
  const endCut = 288 - 106.6 - STUB; // file x of the cut (the sleeve end of the pipe is at x = -106.6 of the model)
  // the kit is exploded (30 mm between the pieces): the sleeve is moved 30 mm to the siphon, so that it sits in the socket without a gap
  const pipeT = move(cut(pipeAll, 0, endCut).hi, [30, 0, 0]);
  const hb = bbox(head.hi);
  const pieces = [
    { mat: 'sif', col: '#eceff1', tag: 'Сифон Viega Multiplex: корпус и выпуск', tris: simp(sifT, 9000) },
    { mat: 'head', col: '#f2f3f4', tag: 'Сифон Viega Multiplex: накладка перелива', tris: simp(head.hi, 5000) },
    { mat: 'pipe', col: '#bfdfee', tag: 'Сифон Viega Multiplex: труба перелива', tris: simp(pipeT, 4000) }
  ];
  for (const p of pieces) p.part = { id: p.mat, tag: p.tag, select: { mat: p.mat } };
  const sb = bbox(sifT);
  const O = [288, 582, 48.2];
  const rel = p => p.map((v, a) => +(v - O[a]).toFixed(1));
  // the ports of the overflow tube, read off the geometry (file frame, shown relative to O): the inlet of the siphon, the end of the sleeve of the pipe, the lower mouth of the cover
  const inl = ring(sifT, 0, sb.lo[0], 0.5); // the socket of the siphon: its mouth faces -x
  const stub = ring(pipeT, 0, endCut + 30, 0.01); // the section of the pipe at the end of the kept sleeve (after the move)
  const mouth = ring(head.hi, 2, hb.lo[2], 1.5); // the tube of the cover leaves it downwards
  emit(
    base(
      'viega-multiplex',
      'bsif',
      'Viega',
      'Multiplex',
      'Сифон Viega Multiplex для ванны (выпуск + перелив)',
      'owner model «Viega Multiplex сифон для ванной» (SketchUp), mm, Z up, exploded kit (gaps 25-28 mm between the pieces); origin: axis of the strainer, its top; simplified by tools/gen-siphons.js; the overflow tube is cut at z = 470 (the head with the bend is kept)',
      ['x', 'y', 'z'],
      O,
      {
        head: {
          x: +((hb.lo[0] + hb.hi[0]) / 2 - O[0]).toFixed(1),
          y: +((hb.lo[1] + hb.hi[1]) / 2 - O[1]).toFixed(1),
          z: +((540 + hb.hi[2]) / 2 - O[2]).toFixed(1),
          d: +(hb.hi[1] - hb.lo[1]).toFixed(1)
        },
        siphon: {
          x0: +(sb.lo[0] - O[0]).toFixed(1),
          x1: +(sb.hi[0] - O[0]).toFixed(1),
          y0: +(sb.lo[1] - O[1]).toFixed(1),
          y1: +(sb.hi[1] - O[1]).toFixed(1),
          z0: +(sb.lo[2] - O[2]).toFixed(1)
        },
        overflow: { dx: -353, dz: 532 },
        // the overflow tube: r — the radius of the tube of the kit, `sif` — the mouth of the siphon (the tube enters it going +x), `stub` — the end of the sleeve kept in the part `pipe`
        // (the tube goes on from there along -x), `head` — the mouth of the tube of the cover (the tube comes to it from below); all in the frame of the model
        ovf: {
          r: +stub.r.toFixed(1),
          sif: rel(inl.c),
          stub: rel(stub.c),
          head: rel(mouth.c)
        }
      }
    ),
    pieces,
    'Viega Multiplex сифон для ванной'
  );
}
if (want('vario')) {
  const { o, comps } = load('Advantix_Vario_70_без_металлического_разделителя');
  const X0 = -150.4,
    Y0 = 1081.2,
    Z0 = 175.45,
    LIFT = 152.1; // the siphon of the exploded kit goes up to the foot level of the legs
  const cover = pick(o, comps, 'mat0', 'all');
  const cx = t => (t[0][0] + t[1][0] + t[2][0]) / 3;
  const near = (t, x) => t.every(p => Math.abs(p[0] - x) < 0.05);
  const sec = cover
    .filter(t => near(t, -751.4) || near(t, 450.6))
    .map(t => t.map(p => [near([p], -751.4) ? -751.4 : 450.6, p[1], p[2]]));
  const rest = cover.filter(t => !(near(t, -751.4) || near(t, 450.6)));
  const endl = rest.filter(t => cx(t) < -751.45),
    endr = rest.filter(t => cx(t) > 450.65);
  const KC = '#262626';
  const sifT = move(pick(o, comps, 'mat1', 'all'), [0, 0, LIFT]);
  const spT = move(pick(o, comps, 'mat2', 'all'), [0, 0, LIFT]);
  const pieces = [
    {
      mat: 'sec',
      col: KC,
      tag: 'Трап Viega Advantix Vario: профиль',
      tris: sec,
      part: { id: 'sec', tag: 'Трап Viega Advantix Vario: профиль', select: { mat: 'sec' }, profile: { axis: 'x' } }
    },
    { mat: 'endl', col: KC, tag: 'Трап Viega Advantix Vario: торец', tris: simp(endl, 3500) },
    { mat: 'endr', col: KC, tag: 'Трап Viega Advantix Vario: торец', tris: simp(endr, 3500) },
    { mat: 'sif', col: '#aaaaba', tag: 'Трап Viega Advantix Vario: сифон', tris: simp(sifT, 8000) },
    { mat: 'spout', col: '#565656', tag: 'Трап Viega Advantix Vario: выпуск сифона', tris: simp(spT, 4000) }
  ];
  for (const p of pieces) if (!p.part) p.part = { id: p.mat, tag: p.tag, select: { mat: p.mat } };
  const sb = bbox(sifT),
    pb = bbox(spT);
  emit(
    base(
      'viega-vario-70',
      'vdr',
      'Viega',
      'Advantix Vario',
      'Трап Viega Advantix Vario 70 (профиль, торцы, сифон)',
      'owner model «Advantix Vario 70 без металлического разделителя» (SketchUp), mm, Z up, exploded kit; the siphon is lifted by 152.1 mm (its foot to the level of the feet of the legs), the plug is dropped; origin: middle of the profile, its axis, its top; the profile is the cross-section of the file between the end pieces (len 1202), simplified by tools/gen-siphons.js',
      ['x', '-y', 'z'],
      [X0, Y0, Z0],
      {
        len: 1202,
        endLen: 45,
        legSpan: [505, 215],
        stack: 175.4,
        siphon: {
          z0: +(sb.lo[2] - Z0).toFixed(1),
          z1: +(sb.hi[2] - Z0).toFixed(1),
          outZ: +((pb.lo[2] + pb.hi[2]) / 2 - Z0).toFixed(1),
          outY: +(-(pb.lo[1] - Y0)).toFixed(1)
        }
      }
    ),
    pieces,
    'Advantix Vario 70 без металлического разделителя'
  );
  const leg = pick(o, comps, 'mat4', 'all').filter(t => t.every(p => p[0] > 40 && p[0] < 90 && p[1] > 1020));
  const lz = cut(leg, 2, 35);
  const LC = '#4a4f55';
  const lp = [
    { mat: 'foot', col: LC, tag: 'Опора Viega Vario: стопа', tris: simp(lz.lo, 1800) },
    { mat: 'up', col: LC, tag: 'Опора Viega Vario: зажим', tris: simp(lz.hi, 3500) }
  ];
  for (const p of lp) p.part = { id: p.mat, tag: p.tag, select: { mat: p.mat } };
  emit(
    base(
      'viega-vario-70-leg',
      'vleg',
      'Viega',
      'Advantix Vario',
      'Опора трапа Viega Advantix Vario (одна ножка)',
      'owner model «Advantix Vario 70» (SketchUp), mm, Z up; one of the four legs; origin: the axis of the leg on the foot (z = 0); cut at z = 35 (the rods), the upper part rides with the body; simplified by tools/gen-siphons.js',
      ['x', '-y', 'z'],
      [64.15, Y0, 0],
      {
        cutZ: 35,
        top: 137.8,
        rods: [
          { y: -42, r: 3.5 },
          { y: 42, r: 3.5 }
        ]
      }
    ),
    lp,
    'Advantix Vario 70, опора'
  );
}
