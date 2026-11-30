// Generator of the base graphics of the household appliances (docs/MODELS.md, cards «Стиральная машина», «Сушильная машина», «Сушильный шкаф»): takes the heavy source
// files (two OBJ in cm, one 3DS in inches), drops the invisible parts, simplifies the mesh (tools/mesh-simplify.js, tools/3ds-to-obj.js) and writes into
// models/src/plumbing/<type>/<id>/ the files model.obj.gz, model.mtl and model.json. The models have no brand (brand and article «—»): they are the default graphics of the kind.
// Usage: node tools/w5-gen.js [--src /tmp/claude-0/appl/in] [--only wm,dm,dc] [--faces 36000]
'use strict';
const fs = require('fs'),
  path = require('path'),
  zlib = require('zlib');
const { simplifyObj } = require('./mesh-simplify.js');
const { load3ds, toObj } = require('./3ds-to-obj.js');

const ROOT = path.join(__dirname, '..');
const arg = (k, d) => {
  const i = process.argv.indexOf(k);
  return i > 0 ? process.argv[i + 1] : d;
};
const SRC = arg('--src', '/tmp/claude-0/appl/in');
const ONLY = (arg('--only', '') || '').split(',').filter(Boolean);
const FACES = +arg('--faces', 36000);

// materials of the base graphics: colour (hex), opacity, the name of the part in the properties and in the specification
const MATS = {
  body: { col: '#eceff1', op: 1, tag: 'Корпус' },
  rubber: { col: '#2b2e32', op: 1, tag: 'Манжета и уплотнители' },
  steel: { col: '#b9bec4', op: 1, tag: 'Кольцо люка и ручки' },
  glass: { col: '#3c4a56', op: 0.72, tag: 'Стекло люка' },
  disp: { col: '#14171a', op: 1, tag: 'Панель управления' },
  feet: { col: '#4a4f55', op: 1, tag: 'Регулируемые ножки' }
};
const NOTE =
  'base graphics (no brand): the simplified mesh of a source model, mm, the front at +Z of the file (Y up), the back plane of the housing is Z = origin';

const MODELS = [
  {
    key: 'wm',
    file: 'asko-wm-W560LDLT_3d_package.obj',
    dir: 'wmach/base-wm-front',
    id: 'base-wm-front',
    type: 'wmach',
    name: 'Стиральная машина 60×60, фронтальная',
    // numbers are the group numbers of the source file (the trailing number of the group name)
    keep: '0-16,21-24,31,32,35,36',
    mat: 'body=0,6,22,32,36;rubber=21,24,14,15,16,8,11,31;steel=9,10,13,1,23;glass=12;disp=2,3,4,5,7;feet=35',
    meta: { kind: 'wm', hot: true }
  },
  {
    key: 'dm',
    file: 'asko-td-T5HP117LDLG_3d_package.obj',
    dir: 'dmach/base-dm-hp',
    id: 'base-dm-hp',
    type: 'dmach',
    name: 'Сушильная машина с тепловым насосом',
    keep: '0-17,20-24,27-32,36,37',
    mat: 'body=1,7,21,22,37,30,32,20,36;rubber=23,9,10,14,16,12,27,28,29,31;steel=11,13,15,2,24,6;glass=17;disp=3,4,5,8,0',
    meta: { kind: 'dm', pump: true }
  }
];

/** Writes model.obj.gz, model.mtl and model.json of one model; r — the result of simplifyObj, up — which file axis is up ('y' or 'z'), unit — mm per file unit (already applied). */
function emit(M, r, o) {
  const dir = path.join(ROOT, 'models', 'src', 'plumbing', M.dir);
  fs.mkdirSync(dir, { recursive: true });
  // bounding box of the written mesh (mm)
  const lo = [1e9, 1e9, 1e9],
    hi = [-1e9, -1e9, -1e9];
  for (const l of r.obj.split('\n'))
    if (l.startsWith('v ')) {
      const a = l.split(' ').slice(1).map(Number);
      for (let k = 0; k < 3; k++) {
        lo[k] = Math.min(lo[k], a[k]);
        hi[k] = Math.max(hi[k], a[k]);
      }
    }
  const used = [...new Set(r.groups.map(g => g.mat))];
  const mtl = used
    .map(n => {
      const m = o.mats[n] || MATS[n];
      const c = [1, 3, 5].map(i => (parseInt(m.col.slice(i, i + 2), 16) / 255).toFixed(4));
      return `newmtl ${n}\nKd ${c.join(' ')}\nd ${m.op}\n`;
    })
    .join('\n');
  fs.writeFileSync(path.join(dir, 'model.mtl'), mtl);
  fs.writeFileSync(
    path.join(dir, 'model.obj.gz'),
    zlib.gzipSync(r.obj.replace(/^mtllib .*$/m, 'mtllib model.mtl'), { level: 9 })
  );
  // the coordinates of the baked file are limited to ±1638 mm: a model taller than that has its origin in the middle of the height (meta.dz lifts it back)
  const tall = hi[o.up === 'y' ? 1 : 2] - lo[o.up === 'y' ? 1 : 2] > 1500;
  const dz = tall ? Math.round((hi[o.up === 'y' ? 1 : 2] - lo[o.up === 'y' ? 1 : 2]) / 2) : 0;
  const origin = o.up === 'y' ? [(lo[0] + hi[0]) / 2, lo[1] + dz, lo[2]] : [(lo[0] + hi[0]) / 2, hi[1], lo[2] + dz];
  const J = {
    section: 'plumbing',
    type: M.type,
    brand: '—',
    series: '',
    art: '—',
    name: M.name,
    default: true,
    source: NOTE,
    units: 'mm',
    axes: o.axes,
    origin: origin.map(x => Math.round(x * 100) / 100),
    materials: Object.fromEntries(
      used.map(n => [n, { tag: (o.mats[n] || MATS[n]).tag, col: (o.mats[n] || MATS[n]).col }])
    ),
    parts: [],
    meta: {
      ...M.meta,
      ...(dz ? { dz } : {}),
      w: Math.round(hi[0] - lo[0]),
      d: Math.round(o.up === 'y' ? hi[2] - lo[2] : hi[1] - lo[1]),
      h: Math.round(o.up === 'y' ? hi[1] - lo[1] : hi[2] - lo[2])
    },
    ports: [],
    id: M.id
  };
  fs.writeFileSync(path.join(dir, 'model.json'), JSON.stringify(J, null, 2) + '\n');
  console.log(M.id, JSON.stringify(r.stat), 'bbox mm', lo.map(Math.round), hi.map(Math.round));
}

for (const M of MODELS) {
  if (ONLY.length && !ONLY.includes(M.key)) continue;
  const text = fs.readFileSync(path.join(SRC, M.file), 'utf8');
  const r = simplifyObj(text, { scale: 10, faces: FACES, keep: M.keep, mat: M.mat, eps: 0.001, minArea: 0 });
  emit(M, r, { axes: ['x', 'z', 'y'], up: 'y', mats: {} });
}
if (!ONLY.length || ONLY.includes('dc')) {
  // the drying cabinet: 3DS in inches, Z up, the front at −Y; a plain mesh, only converted
  const t = toObj(load3ds(path.join(SRC, 'DC7784V_w_3ds.3DS'), '/tmp/three'), 'x.mtl');
  const COL = {
    Whitewash: 'body',
    Material_212565: 'body',
    grey: 'steel',
    alu: 'steel',
    black: 'disp',
    onix234dd: 'steel'
  };
  // group names carry no numbers: the materials of the source (usemtl) are renamed by COL
  const renamed = t.obj.replace(/^usemtl (\S+)$/gm, (m, n) => 'usemtl ' + (COL[n] || 'body'));
  const r = simplifyObj(renamed, { scale: 25.4, keepMat: true, eps: 0.001 });
  emit(
    {
      dir: 'dcab/base-dcab',
      id: 'base-dcab',
      type: 'dcab',
      name: 'Сушильный шкаф',
      meta: { kind: 'dc', vent: 'none' }
    },
    r,
    { axes: ['x', '-y', 'z'], up: 'z', mats: {} }
  );
}
