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
    const setPart = id => {
      part.wt = id;
      part.th = computeType(typeOf(part)).total;
      documentState.docVer++;
    };
    const sig = (x, y, band = '5') => bestAt(wifiScene(), wifiSources(band), band, x, y, 1000).v;
    // an access point on the ceiling of the living room, by the command
    const apc = mkNet('ap');
    apc.onPoint(P(2000, 2000));
    const ap = S.ents.find(e => e.type === 'net' && e.kind === 'ap');
    ok(ap && ap.mount === 'ceil' && ap.z > 2600, 'ap on the ceiling ' + JSON.stringify(ap));
    // the level falls with the distance
    const v1 = sig(2500, 2000),
      v2 = sig(3500, 2000),
      v3 = sig(3900, 3800);
    ok(v1 > v2 && v2 > v3, `distance ${v1} ${v2} ${v3}`);
    // a concrete wall between the point and the cell gives less signal than a plasterboard one
    setPart('wt_c111');
    const gkl = sig(6000, 2000);
    setPart('wt_rc');
    const rc = sig(6000, 2000);
    ok(gkl - rc >= 8, `concrete vs gkl ${rc} ${gkl}`);
    ok(gkl > -75, 'gkl wall passes the signal ' + gkl);
    // 5 GHz fades faster than 2,4
    ok(sig(6000, 2000, '5') < sig(6000, 2000, '2.4') - 3, 'band ' + sig(6000, 2000, '5') + ' ' + sig(6000, 2000, '2.4'));
    // an opening instead of a wall: a door in the partition lets more through
    const rcWall = sig(6000, 2000);
    agApply([{ op: 'door', wall: String(part.id), at: 2000, w: 900, src: 'text' }], { runId: 't2', allowForeign: true });
    documentState.docVer++;
    ok(sig(6000, 2000) > rcWall + 5, 'door in the wall ' + sig(6000, 2000) + ' vs ' + rcWall);
    S.ents.splice(S.ents.findIndex(e => e.type === 'door'), 1);
    documentState.docVer++;
    // two sources: the best one is taken
    const only = sig(6000, 2000);
    const mc = mkNet('mesh');
    mc.onPoint(P(6000, 2000));
    const mesh = S.ents.find(e => e.type === 'net' && e.kind === 'mesh');
    ok(mesh, 'mesh placed');
    const sc = wifiScene(),
      ss = wifiSources('5');
    ok(ss.length === 2, 'two sources ' + ss.length);
    const best = bestAt(sc, ss, '5', 6000, 2300, 1000);
    const each = ss.map(s => signalFrom(sc, s, '5', 6000, 2300, 1000));
    ok(Math.abs(best.v - Math.max(...each)) < 1e-9 && best.v > only + 5, `best of two ${each} ${best.v}`);
    // dead zone: a zone over the bedroom, the access point is behind the concrete wall
    S.ents.splice(S.ents.indexOf(mesh), 1);
    documentState.docVer++;
    const zc = mkWcalc();
    zc.onPoint(P(6000, 2000));
    const zone = S.ents.find(e => e.type === 'wcalc');
    ok(zone && zone.band === '5' && zone.h === 1000, 'zone ' + JSON.stringify(zone && { b: zone.band, h: zone.h }));
    const R = wcalcRun(zone);
    ok(R.pts.length > 150 && R.step === 250, 'grid ' + R.pts.length + ' ' + R.step);
    const msgs = () => validate().filter(i => /хуже −67/.test(i.msg));
    ok(msgs().length === 1 && /Спальня/.test(msgs()[0].msg) && /mesh/.test(msgs()[0].msg), 'dead zone note ' + JSON.stringify(msgs()));
    // ...and it goes after a mesh node in the bedroom
    const mc2 = mkNet('mesh');
    mc2.onPoint(P(6000, 2000));
    ok(msgs().length === 0, 'note gone ' + JSON.stringify(msgs()));
    // other bands switch the map
    zone.band = '2.4';
    ok(wcalcRun(zone).band === '2.4' && wcalcRun(zone).avg > R.avg, 'band switch');
    zone.band = '5';
    // power and cable: a PoE access point without a cable, then with a cable to a PoE switch
    const warn = () => validate().filter(i => i.id === ap.id).map(i => i.msg);
    ok(warn().some(m => /PoE/.test(m)), 'poe without cable ' + warn());
    const swc = mkNet('switch');
    swc.onInput('м');
    swc.onPoint(P(1000, 150));
    const sw = S.ents.find(e => e.type === 'net' && e.kind === 'switch');
    ok(sw && sw.mount === 'wall' && sw.model === 'sw-8-poe', 'switch on the wall ' + JSON.stringify(sw && [sw.mount, sw.model]));
    const lc = mkNetLine();
    lc.onPoint(P(sw.p.x, sw.p.y));
    lc.onPoint(P(2000, 150));
    lc.onPoint(P(2000, 2000));
    lc.onEnter();
    const line = S.ents.find(e => e.type === 'netline');
    ok(line && netLineLen(line) > 3000, 'cable length ' + (line && netLineLen(line)));
    ok(!warn().some(m => /PoE|кабеля/.test(m)), 'poe ok ' + warn());
    // a repeater far behind the concrete wall is in a weak zone
    const rp = mkNet('repeater');
    rp.onPoint(P(7950, 3000));
    const rep = S.ents.find(e => e.type === 'net' && e.kind === 'repeater');
    ok(rep && rep.mount === 'outlet', 'repeater in the outlet');
    ok(!validate().some(i => i.id === rep.id && /слабой зоне/.test(i.msg)), 'repeater with a good uplink is fine');
    Object.assign(rep, { model: 'rp-ac1200', b5: true, b24: false }); // 5 GHz only: no fallback of the uplink to 2,4 GHz
    ap.tx = 6;
    S.ents.splice(S.ents.indexOf(mesh2()), 1);
    function mesh2() {
      return S.ents.filter(e => e.type === 'net' && e.kind === 'mesh')[0];
    }
    documentState.docVer++;
    ok(validate().some(i => i.id === rep.id && /слабой зоне/.test(i.msg)), 'repeater weak ' + JSON.stringify(validate().filter(i => i.id === rep.id)));
    // the specification has the equipment and the cable
    const sp = xSpec().find(x => x[0] === 'Сеть и Wi-Fi');
    ok(sp, 'spec table');
    const names = sp[1].map(x => x.name).join(' | ');
    ok(/Точка доступа потолочная/.test(names) && /Коммутатор/.test(names) && /витая пара/.test(names) && /RJ45/.test(names), 'spec rows ' + names);
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
