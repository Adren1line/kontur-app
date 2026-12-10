// SolidCraft OBJ → intake OBJ + MTL (tools/sc-obj.js, skill .claude/skills/solidcraft): every body gets its own material
// named after the body (the intake selects parts by `usemtl`), names are made safe and unique, `mtllib model.mtl` is written,
// faces before any `o` line go to a material `body`, colours from --color reach Kd, grey otherwise.
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const { convert } = require(path.join(process.cwd(), '..', '..', 'tools', 'sc-obj.js'));
    const src = ['# SolidCraft', 'mtllib x.mtl', 'v 0 0 0', 'v 1 0 0', 'v 0 1 0', 'f 1 2 3', 'o Корпус шкафа', 'usemtl old', 'f 1 2 3', 'o Fasad', 'f 1 2 3', 'o Fasad', 'f 1 2 3'].join('\n');
    const r = convert(src, { Fasad: '#ff0000' });
    const lines = r.obj.split('\n');
    ok(lines[0] === 'mtllib model.mtl', 'mtllib first: ' + lines[0]);
    ok(!lines.includes('mtllib x.mtl') && !lines.includes('usemtl old'), 'old material lines dropped');
    ok(r.mats.map(m => m.mat).join(',') === 'body,body_2,Fasad,Fasad_2', 'materials: ' + r.mats.map(m => m.mat).join(','));
    ok(lines.indexOf('usemtl body') < lines.indexOf('f 1 2 3'), 'faces before o get material body');
    ok(/newmtl Fasad\nKd 1\.000 0\.000 0\.000/.test(r.mtl), 'colour reaches Kd');
    ok(/newmtl body_2\nKd 0\.7 0\.7 0\.7/.test(r.mtl), 'grey by default');
    ok(r.obj.split('\n').filter(l => l.startsWith('f ')).length === 4, 'all faces kept');
    console.log('ALL OK');
  } catch (e) {
    console.log('FAIL', e.message);
    process.exitCode = 1;
  }
})();
