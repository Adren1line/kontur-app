setTimeout(() => {
  try {
    S.ents.length = 0;
    documentState.docVer++;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    if (!S.wtypes.length) S.wtypes = defaultWallTypes();
    ensureLayer('Слаботочка');
    agApply(
      [
        { op: 'wall', ref: 'a', a: [0, 0], b: [8000, 0], th: 300, kind: 'ext', src: 'text' },
        { op: 'wall', ref: 'b', a: [8000, 0], b: [8000, 4000], th: 300, kind: 'ext', src: 'text' },
        { op: 'wall', ref: 'c', a: [8000, 4000], b: [0, 4000], th: 300, kind: 'ext', src: 'text' },
        { op: 'wall', ref: 'd', a: [0, 4000], b: [0, 0], th: 300, kind: 'ext', src: 'text' }
      ],
      { runId: 't' }
    );
    const put = (kind, x, y, model, extra = {}) => {
      const e = { ...netDefaults(kind, model), p: P(x, y), rot: 0, mount: kind === 'repeater' ? 'outlet' : 'desk', z: kind === 'repeater' ? 300 : 1100, ...extra };
      e.id = S.nextId++;
      S.ents.push(e);
      documentState.docVer++;
      return e;
    };
    const router = put('router', 1000, 2000, 'rt-ax3000');
    const lv1 = LV().cur;
    // the second floor over the first one
    const lv2 = addLevel({ copyFrom: lv1 });
    ok(LV().cur === lv2.id, 'on the second floor');
    documentState.docVer++;
    // 1. the router below counts through the slab: no walls of the other floor, the slab and the clutter
    const srcs = wifiSources('5');
    const s = srcs.find(x => x.id === router.id);
    ok(s && s.other, 'the router of the first floor is a source');
    const slab = LV().list.find(l => l.id === lv2.id).slab || 200;
    const loss = SLAB_LOSS.c + SLAB_LOSS.k * slab + FLOOR_CLUTTER;
    ok(Math.abs(s.extra - loss) < 1e-9, `slab loss ${s.extra} vs ${loss}`);
    const z = 1000;
    const v = bestAt(wifiScene(), srcs, '5', 1000, 2000, z).v;
    const d = Math.hypot(0, 0, z + (LV().list.find(l => l.id === lv2.id).z - LV().list.find(l => l.id === lv1).z) - 1100) / 1000;
    ok(Math.abs(v - (netEirp(router) - pathLoss('5', d) - loss)) < 1e-6, `level through the slab ${v}`);
    // 2. a repeater on the second floor hears the router below through the slab and relays
    const rp = put('repeater', 1500, 3900, 'rp-ac1200');
    const rl = wifiRelay(rp);
    ok(rl.state === 'ok' && rl.parent.id === router.id && rl.parent.other, 'repeater above hears the router below: ' + rl.state);
    ok(rl.rx < -45 && rl.rx > -70, 'reception through the slab ' + rl.rx);
    // 3. an access point on the second floor with no router / switch there: a hint about the riser, not a warning
    const ap = put('ap', 4000, 2000, 'ap-ax3000-c', { mount: 'ceil', z: 2600 });
    const m = validate().filter(i => i.id === ap.id).map(i => i.msg + '/' + i.lvl);
    ok(m.some(x => /на этом этаже нет роутера.*стояк.*\/info/.test(x)) && !m.some(x => /нет кабеля до роутера/.test(x)), 'riser hint ' + m);
    // 4. back on the first floor: the repeater above is a source through the slab
    switchLevel(lv1, true);
    documentState.docVer++;
    const up = wifiSources('5').find(x => x.id === rp.id);
    ok(up && up.other && up.rep && up.cap > 0, 'the repeater of the second floor is a relay source ' + JSON.stringify(up));
    ok(wifiRelay(S.ents.find(e => e.id === router.id)).state === 'root', 'router is a root');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
