setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    // a recorder in place of the mesh builder: the boxes it was asked for
    const rec = () => {
      const boxes = [];
      return {
        boxes,
        tag() {},
        lod() {},
        cyl() {},
        tube() {},
        rbox(x0, y0, z0, x1, y1, z1) {
          boxes.push([x0, y0, z0, x1, y1, z1]);
        },
        box(x0, y0, z0, x1, y1, z1) {
          boxes.push([x0, y0, z0, x1, y1, z1]);
        }
      };
    };
    // the leaf: faces at dlo = 0 and dhi = 40 (dp — the face of the knuckles), hinge side at x = 0
    const l = { dp: 40, hs: 0, dir: 1, dlo: 0, dhi: 40 };
    const c = { hinges: { type: 'card', color: '#aaa' } };
    const mb = rec(),
      lm = rec();
    hingeSet(mb, lm, l, null, c, [300, 1800]);
    const cards = [...mb.boxes, ...lm.boxes];
    ok(cards.length === 4, 'two cards per hinge: ' + cards.length);
    // the cards go into the thickness of the leaf and of the frame, not out of the face
    for (const b of cards) ok(b[1] >= l.dlo - 1 && b[4] <= l.dhi + 1, 'card inside the thickness: y ' + b[1] + '…' + b[4]);
    // labels over a 3D view: two at one place are moved apart
    const L = labelsApart([
      { x: 100, y: 100, t: 'Наличник Б' },
      { x: 105, y: 104, t: 'Доборы' },
      { x: 400, y: 100, t: 'Петли' },
      null
    ]);
    ok(L.length === 3, 'three labels');
    const a = L.find(q => q.t === 'Наличник Б'),
      b = L.find(q => q.t === 'Доборы');
    ok(Math.abs(a.y - b.y) >= 20, 'apart by a row: ' + a.y + ' / ' + b.y);
    ok(L.find(q => q.t === 'Петли').y === 100, 'a free label stays');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.stack);
  }
}, 0);
