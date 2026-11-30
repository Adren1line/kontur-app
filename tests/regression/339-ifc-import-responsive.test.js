// IFC import without the freeze: numeric lists are read at once (same values as token by token), the hull of an asset ignores repeated
// vertices, lines of catalogue models are made within a time budget per frame (the rest wait for their own task)
setTimeout(() => {
  try {
    const eq = (a, b, m) => {
      if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(m + ': ' + JSON.stringify(a) + ' vs ' + JSON.stringify(b));
    };
    eq(parseArgs('(1.5,-2,3E2)'), [1.5, -2, 300], 'flat list');
    eq(parseArgs('((1.,2.,3.),(4.,5.,6.))'), [[1, 2, 3], [4, 5, 6]], 'nested');
    eq(parseArgs("('a',.T.,#5,$,1)"), ['a', { e: 'T' }, { r: 5 }, null, 1], 'mixed');
    eq(parseArgs('(1,2,#3)'), [1, 2, { r: 3 }], 'number then reference');
    eq(parseArgs('(0,1,.F.)'), [0, 1, { e: 'F' }], 'number then enum');
    eq(parseArgs('()'), [], 'empty');
    eq(parseArgs("(IFCLABEL('x'),12)"), ['x', 12], 'typed value');
    // hull: the soup repeats the vertices of a box 6 times
    const box = [0, 0, 0, 100, 0, 0, 100, 50, 0, 0, 0, 0, 100, 50, 0, 0, 50, 0];
    const a = assetGeomInfo({ meshes: [{ pos: new Float32Array([...box, ...box, ...box]) }] });
    eq(a.hull.length, 4, 'hull of the box');
    eq(a.tris, 6, 'triangles');
    // budget of the lines made at once
    const mk = id => {
      const pos = [];
      for (let i = 0; i < 2000; i++) pos.push(i % 50, (i / 50) | 0, 0, (i % 50) + 1, (i / 50) | 0, 0, i % 50, ((i / 50) | 0) + 1, 1);
      const x = assetGeomInfo({ id, name: id, meshes: [{ pos: new Float32Array(pos), color: [1, 1, 1], op: 1 }] });
      ASSETS.set(id, x);
      return x;
    };
    const as = ['zz-ml-1', 'zz-ml-2', 'zz-ml-3'].map(mk);
    const real = performance.now.bind(performance);
    let clock = 0;
    performance.now = () => (clock += 40); // every reading is 40 ms later: the first model uses the whole budget of the frame
    let got;
    try {
      got = as.map(x => assetLines(x));
    } finally {
      performance.now = real;
    }
    if (!got[0]) throw new Error('the first model must be made at once');
    if (got[1] || got[2]) throw new Error('models over the budget must wait for their task');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 120);
