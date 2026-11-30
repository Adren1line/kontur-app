setTimeout(() => {
  try {
    S.ents.length = 0;
    documentState.docVer++;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const L = (...a) => console.log(...a);
    if (!S.wtypes.length) S.wtypes = defaultWallTypes();
    // flat 16×4 m: four rooms, concrete partitions at x = 4000, 8000, 12000
    agApply(
      [
        { op: 'wall', ref: 'a', a: [0, 0], b: [16000, 0], th: 300, kind: 'ext', src: 'text' },
        { op: 'wall', ref: 'b', a: [16000, 0], b: [16000, 4000], th: 300, kind: 'ext', src: 'text' },
        { op: 'wall', ref: 'c', a: [16000, 4000], b: [0, 4000], th: 300, kind: 'ext', src: 'text' },
        { op: 'wall', ref: 'd', a: [0, 4000], b: [0, 0], th: 300, kind: 'ext', src: 'text' },
        { op: 'wall', ref: 'e', a: [4000, 0], b: [4000, 4000], th: 100, kind: 'gkl', src: 'text' },
        { op: 'wall', ref: 'f', a: [8000, 0], b: [8000, 4000], th: 100, kind: 'gkl', src: 'text' },
        { op: 'wall', ref: 'g', a: [12000, 0], b: [12000, 4000], th: 100, kind: 'gkl', src: 'text' }
      ],
      { runId: 't' }
    );
    for (const w of S.ents.filter(e => e.type === 'wall' && e.a.x === e.b.x && e.a.x > 0 && e.a.x < 16000)) {
      w.wt = 'wt_rc';
      w.th = computeType(typeOf(w)).total;
    }
    documentState.docVer++;
    ensureLayer('Слаботочка');
    ensureLayer('Покрытие Wi-Fi');
    const put = (kind, x, y, model, extra = {}) => {
      const e = { ...netDefaults(kind, model), p: P(x, y), rot: 0, mount: kind === 'repeater' ? 'outlet' : 'desk', z: kind === 'repeater' ? 300 : 1100, ...extra };
      S.ents.push(e);
      e.id = S.nextId++;
      documentState.docVer++;
      return e;
    };
    const lvl = (x, y, band = '5') => bestAt(wifiScene(), wifiSources(band), band, x, y, 1000);
    const kill = e => {
      S.ents.splice(S.ents.indexOf(e), 1);
      documentState.docVer++;
    };
    // 1. no reception at all: a repeater with no radio source has no zone and an error
    const lone = put('repeater', 3900, 3000, 'rp-ac1200');
    ok(wifiRelay(lone).state === 'none', 'lone repeater without sources: ' + wifiRelay(lone).state);
    ok(wifiSources('5').length === 0 && wifiSources('2.4').length === 0, 'a repeater without a source is not a source');
    const r2 = put('router', 1000, 2000, 'rt-ax3000');
    // 2. a repeater next to the router hears it, relays at its own level; the zone around it
    const A = S.ents.find(e => e.id === lone.id);
    ok(wifiRelay(A).state === 'ok' && wifiRelay(A).hops === 1, 'A works ' + JSON.stringify(wifiRelay(A) && wifiRelay(A).state));
    ok(wifiRelay(A).rx > -70 && wifiRelay(A).band === '5', 'A hears on 5 GHz ' + wifiRelay(A).rx + wifiRelay(A).band);
    const srcA = wifiSources('5').find(s => s.id === A.id);
    ok(srcA && srcA.rep && srcA.cap > 0 && srcA.cap < Infinity, 'A is a relay source with a cap ' + JSON.stringify(srcA));
    // the level beside A is the repeater's own level (EIRP 21), not the router's
    const near = lvl(4300, 3000);
    ok(near.s && near.s.id === A.id, 'the best source beside A is A ' + (near.s && near.s.name));
    // 3. the speed behind a repeater is at most half of what it received and never above the uplink
    const up = rateAt(wifiRelay(A).rx, '5', 'ac', 'ax');
    ok(srcA.cap <= up * 0.5 + 1e-6 && srcA.cap > up * 0.45, `cap ${srcA.cap} vs half of the uplink ${up / 2}`);
    const sp = lvl(4300, 3000);
    ok(sp.sp <= srcA.cap + 1e-6, 'speed behind A is capped ' + sp.sp);
    // the router itself is not capped
    const rr = lvl(1500, 2000);
    ok(rr.s.id === r2.id && rr.sp > srcA.cap, 'router speed ' + rr.sp);
    // 4. a chain: B behind A hears A (the best source for it), the speed halves again
    const B = put('repeater', 7900, 3000, 'rp-ac1200');
    const rb = wifiRelay(B);
    ok(rb.state === 'ok' && rb.hops === 2 && rb.parent.id === A.id, 'B behind A ' + JSON.stringify([rb.state, rb.hops, rb.parent && rb.parent.name]));
    const capB = wifiSources('5').find(s => s.id === B.id).cap;
    ok(capB < srcA.cap * 0.5 + 1e-6 && capB > 0, `chain halves again ${capB} < ${srcA.cap / 2}`);
    // 5. a repeater far away: no reception, no zone, the error, a place at about -65 dBm
    const C = put('repeater', 15900, 3000, 'rp-ac1200');
    const rc = wifiRelay(C);
    ok(rc.state === 'weak' || rc.state === 'none', 'C does not work ' + rc.state);
    ok(!wifiSources('5').some(s => s.id === C.id) && !wifiSources('2.4').some(s => s.id === C.id), 'C has no zone');
    ok(lvl(15500, 3000).v < -75 || lvl(15500, 3000).s.id !== C.id, 'no coverage around C');
    const iss = validate().filter(i => i.id === C.id && /приёма|слабой зоне/.test(i.msg));
    ok(iss.length === 1 && iss[0].msg.includes('Переставить сюда'), 'issue for C with the place ' + JSON.stringify(iss));
    ok(rc.state !== 'none' || iss[0].lvl === 'bad', 'no reception is an error');
    const spot = netRelaySpot(C);
    ok(spot && spot.v >= -66.5 && spot.v <= -60, 'place at about -65 dBm ' + JSON.stringify(spot && spot.v));
    ok(spot.p.x > 7900 && spot.p.x < 15900, 'the place is between the source and C ' + spot.p.x);
    // the button: moves the repeater to the place; after that it works
    XT.net.action(C, 'moverelay');
    ok(Math.abs(C.p.x - spot.p.x) < 1 && wifiRelay(C).state === 'ok', 'moved: ' + C.p.x + ' ' + wifiRelay(C).state);
    // 6. cycles: two repeaters that only hear each other get nothing
    S.ents.length = 0;
    documentState.docVer++;
    agApply([{ op: 'wall', ref: 'a', a: [0, 0], b: [16000, 0], th: 300, kind: 'ext', src: 'text' }], { runId: 't2' });
    const p1 = put('repeater', 3000, 500, 'rp-ac1200'),
      p2 = put('repeater', 4000, 500, 'rp-ac1200');
    ok(wifiRelay(p1).state === 'none' && wifiRelay(p2).state === 'none', 'a pair of repeaters hears no one: ' + wifiRelay(p1).state + wifiRelay(p2).state);
    ok(wifiSources('5').length === 0 && wifiSources('2.4').length === 0, 'no cycle gives sources');
    const rt = put('router', 500, 500, 'rt-ax3000');
    ok(wifiRelay(p1).hops === 1 && wifiRelay(p2).hops === 2 && wifiRelay(p2).parent.id === p1.id, 'chain from the router out');
    // 7. mesh: by Wi-Fi 2 bands loses less than a repeater, 3 bands almost nothing, a cable none
    S.ents.length = 0;
    documentState.docVer++;
    agApply([{ op: 'wall', ref: 'a', a: [0, 0], b: [16000, 0], th: 300, kind: 'ext', src: 'text' }], { runId: 't3' });
    put('router', 500, 500, 'rt-ax3000');
    const m2 = put('mesh', 5000, 500, 'ms-ax1800'),
      m3 = put('mesh', 5000, 1500, 'ms-axe5400'),
      mc = put('mesh', 5000, 2500, 'ms-ax1800', { link: 'cable' }),
      rp = put('repeater', 5000, 3500, 'rp-ax1800');
    const cap = e => wifiSources('5').find(s => s.id === e.id).cap;
    ok(wifiRelay(mc).state === 'root' && cap(mc) === Infinity, 'mesh by cable is a root with no losses');
    ok(Math.abs(netShare(rp) - 0.5) < 1e-9 && Math.abs(netShare(m2) - 0.65) < 1e-9 && Math.abs(netShare(m3) - 0.95) < 1e-9, 'shares');
    ok(cap(m3) / rateAt(wifiRelay(m3).rx, wifiRelay(m3).band, 'axe', 'ax') > 0.9, 'tri-band ≈ no loss ' + cap(m3));
    const k2 = cap(m2) / rateAt(wifiRelay(m2).rx, wifiRelay(m2).band, 'ax', 'ax');
    ok(k2 > 0.6 && k2 < 0.7, 'two bands ≈ 65 % ' + k2);
    ok(cap(rp) / rateAt(wifiRelay(rp).rx, wifiRelay(rp).band, 'ax', 'ax') < 0.51, 'a repeater halves');
    // the speed map mode: the best rate wins, the level mode keeps the strongest source
    const zone = { type: 'wcalc', pts: [P(0, 0), P(10000, 0), P(10000, 4000), P(0, 4000)], band: '5', h: 1000, step: 250, mode: 'speed', show: true, layer: 'Покрытие Wi-Fi', id: S.nextId++ };
    S.ents.push(zone);
    documentState.docVer++;
    const R = wcalcRun(zone);
    ok(R.speed > 0 && R.scls.length === 5 && R.pts.every(q => q.spb >= q.sp - 1e-9), 'speed fields');
    L('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
