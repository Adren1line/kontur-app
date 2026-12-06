// Generator of model.json for the TECE pipe fittings (models/src/plumbing/fit/<id>/): reads NAME.txt (the full name with the
// article) and the OBJ of every folder, sorts the model into a kind (sleeve, tee, coupling, elbow, wall elbow …), takes the
// diameters and threads from the name and finds the pipe ports in the geometry (tips of the barbs, collar planes, the point where
// the axes meet), so a whole size family is described by data and nothing is typed by hand (docs/MODELS.md, «Фитинг трубопровода»).
// Usage: node tools/tece-fit-gen.js [--dir models/src/plumbing/fit] [--only 760509,767016] [--list]   (units of the pack: inches)
'use strict';
const fs = require('fs'),
  path = require('path'),
  zlib = require('zlib');

const ROOT = path.join(__dirname, '..');
const UNIT = 25.4; // the whole TECE pack is in inches
/** Outer radius of the press sleeve by pipe diameter, mm (704xxx / 734xxx: the collar of a fitting has the same radius). */
const SLEEVE_R = { 16: 11, 20: 13, 25: 16.4, 32: 20 };
/** Nominal bore of a thread, mm (G 3/8, 1/2, 3/4, 1). */
const THR_BORE = { '3/8': 10, '1/2': 15, '3/4': 20, '1': 25 };
const r2 = x => Math.round(x * 100) / 100;

/** Restores the signs that the file name lost (every forbidden character became «_»): 90°, 1/2″, commas. */
function cleanName(raw) {
  let s = raw.replace(/^\d+\s+/, '');
  const frac = { '1/2': '½″', '3/4': '¾″', '3/8': '⅜″', '1/4': '¼″' };
  s = s.replace(/90_{1,2}/g, m => (m.length === 4 ? '90°,' : '90°'));
  s = s.replace(/(\d+)_(\d+)_(_?)/g, (m, a, b, c) => {
    const f = a + '/' + b;
    if (frac[f]) return frac[f] + (c ? ',' : '');
    return a + '/' + b + (m.length > a.length + b.length + 1 ? ',' : '');
  });
  s = s.replace(/ (\d+)__/g, ' $1″,');
  s = s.replace(/_(?=\s|$)/g, ',').replace(/_/g, '/');
  return s.replace(/,\s*$/, '').replace(/\s+/g, ' ').trim();
}
/** Thread text of the name («1_2_» → '1/2'). */
function threadsOf(raw) {
  const out = [];
  for (const m of raw.matchAll(/(\d+)_(\d+)_/g)) {
    const f = m[1] + '/' + m[2];
    if (THR_BORE[f]) out.push(f);
  }
  for (const m of raw.matchAll(/ (\d+)__/g)) if (THR_BORE[m[1]]) out.push(m[1]);
  return out;
}
const thrText = t => ({ '1/2': '½″', '3/4': '¾″', '3/8': '⅜″', 1: '1″' })[t] || t;
/** Kind and diameters of a model by its name: { kind, d: [pipe diameters in the order of the ports], thr, mat }. */
function classify(art, raw) {
  const n = raw.replace(/^\d+\s+/, '');
  const nums = [...n.matchAll(/(\d+) х (\d+)(?:_)? х (\d+)/g)][0];
  const thr = threadsOf(n);
  let m;
  if (/Пресс-втулка/.test(n)) {
    const d = +n.match(/(\d+)\s*$/)[1];
    return { kind: 'sleeve', d: [d], mat: /PE-Xc/.test(n) ? 'xc' : 'ml' };
  }
  if (/Тройник угловой с настенным/.test(n)) return { kind: 'wallt', d: [16, 16], thr: thr[0] };
  if (/Тройник 90/.test(n) && /резьбой/.test(n)) {
    m = n.match(/(\d+) х [\d_]+ х (\d+)/);
    return { kind: 'teet', d: [+m[1], +m[2]], thr: thr[0] };
  }
  if (/Тройник 90/.test(n)) return { kind: 'tee', d: [+nums[1], +nums[2], +nums[3]] };
  if (/Соединение труба-труба редукционное/.test(n)) {
    m = n.match(/(\d+) х (\d+)/);
    return { kind: 'reducer', d: [+m[1], +m[2]] };
  }
  if (/Соединение труба-труба/.test(n)) {
    m = n.match(/(\d+)_(\d+)_/);
    return { kind: 'coupling', d: [+m[1], +m[2]] };
  }
  if (/Соед\.прям\. с вн\.резьбой/.test(n)) return { kind: 'euro', d: [+n.match(/(\d+) ник/)[1]], thr: '3/4', nickel: true };
  if (/Евроконус/.test(n)) return { kind: 'euro', d: [+n.match(/(\d+) х/)[1]], thr: thr[0] };
  if (/Соединение прямое с внутренней резьбой/.test(n)) return { kind: 'thrf', d: [+n.match(/(\d+) х/)[1]], thr: thr[0] };
  if (/Соединение прямое с ниппелем/.test(n)) return { kind: 'thrm', d: [+n.match(/(\d+) х/)[1]], thr: thr[0] };
  if (/Соединение прямое с накидной гайкой/.test(n)) return { kind: 'nut', d: [+n.match(/(\d+) х/)[1]], thr: thr[0] };
  if (/Уголок соединительный 90/.test(n)) {
    m = n.match(/(\d+)_(\d+)_/);
    return { kind: 'elbow', d: [+m[1], +m[2]] };
  }
  if (/Уголок соединительный с ниппелем/.test(n)) return { kind: 'elbowm', d: [+n.match(/(\d+) х/)[1]], thr: thr[0] };
  if (/Уголок соединительный с муфтой/.test(n)) return { kind: 'elbowf', d: [+n.match(/(\d+) х/)[1]], thr: thr[0] };
  if (/Уголок с настенным креплением, удлиненный|Уголок с настенным креплением_ удлиненный/.test(n))
    return { kind: 'walle2', d: [+n.match(/(\d+) х/)[1]], thr: thr[0] };
  if (/Уголок с настенным креплением/.test(n)) return { kind: 'walle', d: [+n.match(/(\d+) х/)[1]], thr: thr[0] };
  if (/Монтажная пластина для 2-х/.test(n)) return { kind: 'plate2', thr: thr[0] };
  if (/Монтажная пластина/.test(n)) return { kind: 'plate1', thr: thr[0] };
  if (/Шумопоглощающий/.test(n)) return { kind: 'noise', thr: thr[0] };
  if (/Соединение концевое/.test(n)) return { kind: 'endconn', thr: thr[0] };
  if (/Направляющий уголок/.test(n)) return { kind: 'guide', d: [16] };
  if (/Фиксатор поворота/.test(n)) return { kind: 'fixator', d: [+n.match(/(\d+)\s*мм/)[1]] };
  throw new Error(`${art}: the kind of "${raw}" is not recognised`);
}
/** Vertices of an OBJ (gz allowed) in mm. */
function readVerts(dir) {
  const f = path.join(dir, 'model.obj');
  const txt = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : zlib.gunzipSync(fs.readFileSync(f + '.gz')).toString('utf8');
  const V = [];
  for (const l of txt.split('\n')) if (l.startsWith('v ')) V.push(l.split(/\s+/).slice(1, 4).map(x => +x * UNIT));
  return V;
}
const AX = { x: 0, y: 1, z: 2 };
/** A tip of an arm of the model: the ring of vertices on the extreme plane of an axis → { p: centre, dir, r }. */
function tip(V, axis, sign, within) {
  const i = AX[axis],
    o = [0, 1, 2].filter(k => k !== i);
  const pts = within ? V.filter(within) : V;
  const ext = sign > 0 ? Math.max(...pts.map(v => v[i])) : Math.min(...pts.map(v => v[i]));
  const ring = pts.filter(v => Math.abs(v[i] - ext) < 0.3);
  const c = o.map(k => (Math.min(...ring.map(v => v[k])) + Math.max(...ring.map(v => v[k]))) / 2);
  const p = [0, 0, 0];
  p[i] = ext;
  p[o[0]] = c[0];
  p[o[1]] = c[1];
  const r = Math.max(...ring.map(v => Math.hypot(v[o[0]] - c[0], v[o[1]] - c[1])));
  const dir = [0, 0, 0];
  dir[i] = sign;
  return { p, dir, r };
}
/**
 * Distance from the tip of an arm inward to the plane of the collar (the first slice whose radius reaches the sleeve radius):
 * the pipe stops there, the press sleeve stands on it. Only vertices near the axis count (the other arms are excluded).
 */
function collarAt(V, t, d) {
  const i = t.dir.findIndex(x => x !== 0),
    s = t.dir[i],
    o = [0, 1, 2].filter(k => k !== i);
  const rc = SLEEVE_R[d] - 0.6;
  let best = null;
  for (const v of V) {
    const along = (v[i] - t.p[i]) * -s; // inward from the tip
    if (along < 1) continue;
    const rad = Math.hypot(v[o[0]] - t.p[o[0]], v[o[1]] - t.p[o[1]]);
    if (rad < rc || rad > SLEEVE_R[d] + 1.2) continue;
    if (best === null || along < best) best = along;
  }
  if (best === null) throw new Error('no collar found for d' + d);
  return r2(best);
}
/** Port record of the database (the baker copies it). */
const port = (id, d, t, n, extra) => ({ id, s: '', d, p: t.p.map(r2), dir: t.dir, n, ...(extra || {}) });

/** Geometry of one model: ports, the point where the pipe axes meet (c), the pipe stops, boxes. */
function analyze(kind, V, P) {
  const lo = [0, 1, 2].map(k => Math.min(...V.map(v => v[k]))),
    hi = [0, 1, 2].map(k => Math.max(...V.map(v => v[k])));
  const out = { ports: [], pipe: [], c: [0, 0, 0], bbox: [...lo, ...hi].map(r2) };
  const addPipe = (id, d, t, n) => {
    const stop = collarAt(V, t, d);
    out.ports.push(port(id, d, t, n));
    out.pipe.push({ id, d, stop, tip: t });
  };
  const addThr = (id, thr, t, n) => out.ports.push(port(id, THR_BORE[thr], t, n, { thr }));
  const T = {
    xmin: () => tip(V, 'x', -1),
    xmax: () => tip(V, 'x', 1),
    ymax: filt => tip(V, 'y', 1, filt)
  };
  switch (kind) {
    case 'sleeve': {
      const t = tip(V, 'z', 1);
      out.ports.push(port('open', P.d[0], t, 'открытый торец: сюда заходит труба'));
      out.c = [0, 0, 0];
      break;
    }
    case 'coupling':
    case 'reducer': {
      const a = T.xmin(),
        b = T.xmax();
      addPipe('a', P.d[0], a, `труба Ø${P.d[0]}`);
      addPipe('b', P.d[1], b, `труба Ø${P.d[1]}`);
      const xa = a.p[0] + out.pipe[0].stop,
        xb = b.p[0] - out.pipe[1].stop;
      out.c = [(xa + xb) / 2, a.p[1], a.p[2]];
      out.pipe[0].stop = r2(out.c[0] - xa);
      out.pipe[1].stop = r2(xb - out.c[0]);
      break;
    }
    case 'thrf':
    case 'thrm':
    case 'nut':
    case 'euro': {
      const a = T.xmin(),
        b = T.xmax();
      addPipe('a', P.d[0], a, `труба Ø${P.d[0]}`);
      addThr('b', P.thr, b, `резьба ${thrText(P.thr)}`);
      out.c = [a.p[0] + out.pipe[0].stop, a.p[1], a.p[2]];
      out.pipe[0].stop = 0;
      break;
    }
    case 'elbow': {
      const a = T.xmin(),
        b = T.ymax();
      addPipe('a', P.d[0], a, `труба Ø${P.d[0]}`);
      addPipe('b', P.d[1], b, `труба Ø${P.d[1]}`);
      out.c = [b.p[0], a.p[1], a.p[2]];
      out.pipe[0].stop = r2(out.c[0] - a.p[0] - out.pipe[0].stop);
      out.pipe[1].stop = r2(b.p[1] - out.pipe[1].stop - out.c[1]);
      break;
    }
    case 'elbowm':
    case 'elbowf':
    case 'walle':
    case 'walle2': {
      const a = T.xmin(),
        b = T.ymax(v => v[0] > a.p[0] + 20);
      addPipe('a', P.d[0], a, `труба Ø${P.d[0]}`);
      addThr('b', P.thr, b, `резьба ${thrText(P.thr)}`);
      out.c = [b.p[0], a.p[1], a.p[2]];
      out.pipe[0].stop = r2(out.c[0] - a.p[0] - out.pipe[0].stop);
      break;
    }
    case 'tee': {
      const a = T.xmin(),
        c = T.xmax(),
        b = T.ymax();
      addPipe('a', P.d[0], a, `труба Ø${P.d[0]}, проход`);
      addPipe('b', P.d[1], b, `труба Ø${P.d[1]}, ответвление`);
      addPipe('c', P.d[2], c, `труба Ø${P.d[2]}, проход`);
      out.c = [b.p[0], a.p[1], a.p[2]];
      out.pipe[0].stop = r2(out.c[0] - a.p[0] - out.pipe[0].stop);
      out.pipe[2].stop = r2(c.p[0] - out.pipe[2].stop - out.c[0]);
      out.pipe[1].stop = r2(b.p[1] - out.pipe[1].stop - out.c[1]);
      break;
    }
    case 'teet': {
      const a = T.xmin(),
        c = T.xmax(),
        b = T.ymax();
      addPipe('a', P.d[0], a, `труба Ø${P.d[0]}, проход`);
      addPipe('c', P.d[1], c, `труба Ø${P.d[1]}, проход`);
      addThr('b', P.thr, b, `резьба ${thrText(P.thr)}, ответвление`);
      out.c = [b.p[0], a.p[1], a.p[2]];
      out.pipe[0].stop = r2(out.c[0] - a.p[0] - out.pipe[0].stop);
      out.pipe[1].stop = r2(c.p[0] - out.pipe[1].stop - out.c[0]);
      break;
    }
    case 'fixator': {
      // a 90° clip of the pipe bend in the plane XY: the vertical leg starts at y = 0, the horizontal one ends at x = max.
      // The channel of the pipe is a groove (half-circle, bore ri) in the plane z = 0: a straight stretch along the leg A (x = 0), a quarter circle
      // of the radius R, a straight stretch along the leg B (y = c.y). R is not taken from a table: it is c.y minus the length of the first straight
      // stretch (the groove edge x = ri ends there), and the edge points of the arc are checked to lie on that circle (±0.3 mm).
      const w = (hi[2] - lo[2]) / 2;
      out.c = [0, hi[1] - w, 0];
      const z0 = V.filter(v => Math.abs(v[2]) < 0.05 && Math.abs(v[1]) < 0.05 && Math.abs(v[0]) > 1);
      const ri = Math.min(...z0.map(v => Math.abs(v[0])));
      const edge = V.filter(v => Math.abs(v[2]) < 0.05 && Math.abs(v[0] - ri) < 0.05);
      const lenA = Math.max(...edge.map(v => v[1]));
      const R = out.c[1] - lenA;
      const lenB = hi[0] - R;
      const cx = R,
        cy = lenA;
      // the points of the groove edge of the arc: |z| = 0, on the circle R − ri (inner edge) or R − w (outer edge of the groove wall)
      let n = 0,
        res = 0;
      for (const v of V) {
        if (Math.abs(v[2]) > 0.05 || v[1] < lenA + 0.5 || v[0] > R - 0.5 || v[1] > out.c[1] - 0.5) continue;
        const r = Math.hypot(v[0] - cx, v[1] - cy);
        const e = Math.min(Math.abs(r - (R - ri)), Math.abs(r - (R - w)));
        if (e < 1.5) {
          n++;
          res = Math.max(res, e);
        }
      }
      if (n < 6 || res > 0.3) throw new Error(`fixator ${P.d[0]}: the channel is not a circle of R ${r2(R)} (points ${n}, residual ${r2(res)})`);
      out.bend = { corner: out.c.map(r2), legA: [0, -1, 0], legB: [1, 0, 0], aVert: true, R: r2(R), lenA: r2(lenA), lenB: r2(lenB), w: r2(w), bore: r2(ri) };
      break;
    }
    case 'guide': {
      // a sleeve bent in the plane XZ: the vertical axis x = tipB.x (z up to the top face), the horizontal axis z = tipA.z (to the end face x = max).
      // The end face is a half ring (the axis lies on its flat side), so the axis height is the height of the widest point of the ring.
      const a = tip(V, 'x', 1),
        b = tip(V, 'z', 1);
      const ring = V.filter(v => Math.abs(v[0] - a.p[0]) < 0.3);
      const wy = Math.max(...ring.map(v => Math.abs(v[1])));
      a.p[2] = ring.find(v => Math.abs(Math.abs(v[1]) - wy) < 0.05)[2];
      const rs = [...new Set(ring.map(v => r2(Math.hypot(v[1], v[2] - a.p[2]))))];
      const R = a.p[0] - b.p[0];
      out.c = [b.p[0], a.p[1], a.p[2]];
      const lenB = b.p[2] - (a.p[2] + R);
      // the points of the arc in the plane y = 0 lie on circles of R − (radius of the ring) about the centre (tipA.x, tipA.z + R)
      let n = 0,
        res = 0;
      for (const v of V) {
        if (Math.abs(v[1]) > 0.05 || v[2] < a.p[2] + 17 || v[2] > a.p[2] + R - 5 || v[0] < b.p[0] + 10 || v[0] > a.p[0] - 5) continue;
        const r = Math.hypot(v[0] - a.p[0], v[2] - (a.p[2] + R));
        const e = Math.min(...rs.map(q => Math.abs(r - (R - q))));
        if (e < 1.5) {
          n++;
          res = Math.max(res, e);
        }
      }
      if (n < 6 || res > 0.3) throw new Error(`guide: the sleeve is not an arc of R ${r2(R)} (points ${n}, residual ${r2(res)})`);
      out.bend = { corner: out.c.map(r2), legA: [1, 0, 0], legB: [0, 0, 1], aVert: false, R: r2(R), lenA: 0, lenB: r2(lenB), w: r2(wy), tipA: a.p.map(r2), tipB: b.p.map(r2) };
      out.ports.push(port('a', 16, a, 'труба Ø16, горизонтальный выход'), port('b', 16, b, 'труба Ø16, вертикальный выход'));
      break;
    }
    case 'plate1':
    case 'plate2':
    case 'noise':
    case 'endconn':
    default:
      break;
  }
  return out;
}

const MATS = {
  sleeve: { mat0: 'Втулка', mat1: 'Втулка (упор)' }
};
/** The model.json of one folder. */
function buildJson(id, art, raw, V, mtl) {
  const P = classify(art, raw);
  const A = analyze(P.kind, V, P);
  const name = cleanName(raw);
  const mats = Object.keys(mtl);
  const materials = {};
  for (const m of mats) {
    materials[m] = { tag: `TECE ${art}: ${name}` };
    if (/^(plate|noise|fixator)/.test(P.kind) || P.kind === 'guide') {
      if (P.kind.startsWith('plate')) materials[m].col = '#aeb4ba';
      if (P.kind === 'noise' || P.kind === 'fixator') materials[m].col = '#33363b';
      if (P.kind === 'guide') materials[m].col = '#eceff1';
    }
  }
  const meta = {
    fit: P.kind,
    ...(P.mat ? { mat: P.mat } : {}),
    ...(P.d ? { d: P.d } : {}),
    ...(P.thr ? { thr: P.thr } : {}),
    ...(P.nickel ? { nickel: true } : {}),
    c: A.c.map(r2),
    ...(A.pipe.length ? { pipe: A.pipe.map(q => ({ id: q.id, d: q.d, stop: q.stop })) } : {}),
    ...(A.bend ? { bend: A.bend } : {}),
    src: raw
  };
  return {
    id,
    section: 'plumbing',
    type: 'fit',
    brand: 'TECE',
    series: P.kind === 'sleeve' ? 'TECEflex' : 'TECEflex',
    art,
    name,
    default: false,
    source: 'official TECE model (SketchUp pack tece-p1), inches, Z up; axes of the model are kept; the pipe ports and the stops are found by tools/tece-fit-gen.js',
    units: 'in',
    axes: ['x', 'y', 'z'],
    materials,
    parts: [],
    meta,
    ports: A.ports
  };
}
/** Materials of an MTL file. */
function mtlNames(file) {
  const o = {};
  for (const l of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const a = l.trim().split(/\s+/);
    if (a[0] === 'newmtl') o[a[1]] = 1;
  }
  return o;
}
function main() {
  const args = process.argv.slice(2);
  const di = args.indexOf('--dir');
  const root = path.resolve(ROOT, di >= 0 ? args[di + 1] : 'models/src/plumbing/fit');
  const oi = args.indexOf('--only');
  const only = oi >= 0 ? args[oi + 1].split(',') : null;
  let n = 0;
  for (const f of fs.readdirSync(root).sort()) {
    const dir = path.join(root, f);
    const nf = path.join(dir, 'NAME.txt');
    if (!fs.existsSync(nf)) continue;
    const art = f.replace(/^tece-/, '');
    if (only && !only.includes(art)) continue;
    const raw = fs.readFileSync(nf, 'utf8').split(/\r?\n/)[0].trim();
    const J = buildJson(f.startsWith('tece-') ? f : 'tece-' + art, art, raw, readVerts(dir), mtlNames(path.join(dir, 'model.mtl')));
    if (args.includes('--list')) console.log(art.padEnd(9), J.meta.fit.padEnd(8), J.name, JSON.stringify(J.meta.pipe || ''), J.meta.c.join(','));
    else fs.writeFileSync(path.join(dir, 'model.json'), JSON.stringify(J, null, 2) + '\n');
    n++;
  }
  console.log(n + ' model.json ' + (args.includes('--list') ? 'listed' : 'written'));
}
if (require.main === module) main();
module.exports = { cleanName, classify, buildJson };
