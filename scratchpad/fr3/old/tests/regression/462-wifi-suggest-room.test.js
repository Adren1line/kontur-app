// Wi-Fi dead-zone note and the mesh button: the point is inside a room (not on the face of a wall), the text names the room, the coordinates are metres and the same in the button.
setTimeout(() => {
  try {
    S.ents.length = 0;
    documentState.docVer++;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    if (!S.wtypes.length) S.wtypes = defaultWallTypes();
    // flat 8×4 m: two rooms, a partition at x = 4000 (its type is changed below)
    const r = agApply(
      [
        { op: 'wall', ref: 'a', a: [0, 0], b: [8000, 0], th: 300, kind: 'ext', src: 'text' },
        { op: 'wall', ref: 'b', a: [8000, 0], b: [8000, 4000], th: 300, kind: 'ext', src: 'text' },
        { op: 'wall', ref: 'c', a: [8000, 4000], b: [0, 4000], th: 300, kind: 'ext', src: 'text' },
        { op: 'wall', ref: 'd', a: [0, 4000], b: [0, 0], th: 300, kind: 'ext', src: 'text' },
        { op: 'wall', ref: 'e', a: [4000, 0], b: [4000, 4000], th: 100, kind: 'gkl', src: 'text' },
        { op: 'room', name: 'Гостиная', p: [2000, 2000], src: 'text' },
        { op: 'room', name: 'Спальня', p: [6000, 2000], src: 'text' }
      ],
      { runId: 't' }
    );
    ok(!r.errors.length, 'scene ' + JSON.stringify(r.errors));
    const part = S.ents.find(e => e.type === 'wall' && e.a.x === 4000);
    part.wt = 'wt_rc';
    part.th = computeType(typeOf(part)).total;
    documentState.docVer++;
    mkNet('ap').onPoint(P(2000, 2000));
    const zc = mkWcalc();
    zc.onPoint(P(6000, 2000));
    const zone = S.ents.find(e => e.type === 'wcalc');
    const m = validate().filter(i => /хуже −67/.test(i.msg));
    ok(m.length === 1, 'one note ' + m.length);
    const msg = m[0].msg;
    const re = /mesh-модуль в помещении «([^»]+)», у стены \(около (-?[\d,]+); (-?[\d,]+) м\)/;
    ok(re.test(msg), 'text: ' + msg);
    ok(!/рядом с у/.test(msg), 'no «рядом с у»');
    const [, room, xs, ys] = re.exec(msg);
    const num = s => +s.replace(',', '.') * 1000;
    const p = P(num(xs), num(ys));
    // the point is inside a room (not on the face of a wall: 100 mm clear of every wall axis stretch half-thickness)
    const fz = S.ents.filter(e => e.type === 'floorz' && e.pts && e.pts.length > 2 && inPoly(p, e.pts));
    ok(fz.length === 1 && fz[0].name === room, 'inside the room «' + room + '»: ' + JSON.stringify(p));
    for (const w of S.ents.filter(e => e.type === 'wall'))
      ok(dist(segPt(w.a, w.b, p), p) >= w.th / 2 - 1, 'not inside a wall ' + w.id);
    // the button: metres, the same point
    const html = XT.wcalc.panel(zone);
    const bm = /Поставить mesh-модуль в «([^»]+)»: у стены, около (-?[\d,]+); (-?[\d,]+) м<\/button>/.exec(html);
    ok(bm && bm[1] === room && bm[2] === xs && bm[3] === ys, 'button: ' + (bm ? bm.slice(1) : html.slice(-300)));
    // the action puts the module on the wall near the point
    const n0 = S.ents.filter(e => e.type === 'net' && e.kind === 'mesh').length;
    XT.wcalc.action(zone, 'addmesh');
    const mesh = S.ents.filter(e => e.type === 'net' && e.kind === 'mesh');
    ok(mesh.length === n0 + 1, 'module added');
    ok(dist(mesh[mesh.length - 1].p, p) < 700, 'module near the point ' + JSON.stringify(mesh[mesh.length - 1].p));
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.message.replace(/\n/g, ' ; '), (err.stack || '').split('\n')[1]);
  }
}, 150);
