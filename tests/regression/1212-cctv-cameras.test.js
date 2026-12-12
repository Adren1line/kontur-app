// cc1: video surveillance as devices of the network (kinds cam / nvr of the type net): the field of view with the shadow of a wall, the DORI distances of the datasheet,
// PoE budget of a switch / a recorder, the archive of a recorder, the checks (no power, no data, weak Wi-Fi, channels), the specification.
setTimeout(() => {
  try {
    S.ents.length = 0;
    documentState.docVer++;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    if (!S.wtypes.length) S.wtypes = defaultWallTypes();
    const r = agApply(
      [
        { op: 'wall', ref: 'a', a: [0, 0], b: [8000, 0], th: 300, kind: 'ext', src: 'text' },
        { op: 'wall', ref: 'b', a: [8000, 0], b: [8000, 4000], th: 300, kind: 'ext', src: 'text' },
        { op: 'wall', ref: 'c', a: [8000, 4000], b: [0, 4000], th: 300, kind: 'ext', src: 'text' },
        { op: 'wall', ref: 'd', a: [0, 4000], b: [0, 0], th: 300, kind: 'ext', src: 'text' },
        { op: 'wall', ref: 'e', a: [4000, 0], b: [4000, 4000], th: 100, kind: 'gkl', src: 'text' }
      ],
      { runId: 't' }
    );
    ok(!r.errors.length, 'scene ' + JSON.stringify(r.errors));
    ensureLayer('Слаботочка');
    const put = (kind, x, y, model, extra = {}) => {
      const e = { ...netDefaults(kind, model), p: P(x, y), rot: -Math.PI / 2, mount: 'wall', z: kind === 'cam' ? 2500 : 1500, ...extra };
      e.id = S.nextId++;
      S.ents.push(e);
      documentState.docVer++;
      return e;
    };
    const wire = (a, b) => {
      const l = { type: 'netline', pts: [P(a.p.x, a.p.y), P(b.p.x, b.p.y)], cable: 'cat6', z: 2500, layer: 'Слаботочка', id: S.nextId++ };
      S.ents.push(l);
      documentState.docVer++;
      return l;
    };
    const msgs = e => validate().filter(i => i.id === e.id).map(i => i.msg).join(' | ');
    // 1. DORI distances of the datasheet (Dahua IPC-HFW2441S-S, 2.8 mm: 63.6 / 25.4 / 12.7 / 6.4 m), looking along +x
    const cam = put('cam', 300, 2000, 'cam-dh-hfw2441s');
    const d = [25, 63, 125, 250].map(px => camDist(cam, px));
    ok(Math.abs(d[0] - 63.6) < 0.1 && Math.abs(d[1] - 25.2) < 0.4 && Math.abs(d[2] - 12.7) < 0.1 && Math.abs(d[3] - 6.4) < 0.1, 'dori ' + d);
    ok(camFov(cam) === 95 && DORI.map(l => l.px).join() === '25,63,125,250', 'angle and levels');
    // a zoom lens: a wider angle gives a shorter reach (K ~ 1 / tan(fov / 2)); at the tele end it is the datasheet detection distance 180 m
    const ptz = put('cam', 300, 1000, 'cam-hik-2de2a404', { fov: 32.8 });
    ok(Math.abs(camDist(ptz, 25) - 180) < 0.01, 'ptz tele ' + camDist(ptz, 25));
    ptz.fov = 99.4;
    ok(camDist(ptz, 25) < 50 && camDist(ptz, 25) > 40, 'ptz wide ' + camDist(ptz, 25));
    S.ents.splice(S.ents.indexOf(ptz), 1);
    // 2. the shadow of the wall: a point in the same room is seen (the 3 m point gives identification), the point behind the partition is not
    const near = camSees(cam, 3000, 2000),
      far = camSees(cam, 6000, 2000),
      side = camSees(cam, 3000, 3900);
    ok(near.see && DORI[near.level].id === 'identify', 'near ' + JSON.stringify(near));
    ok(!far.see && far.why === 'wall', 'behind the partition ' + JSON.stringify(far));
    ok(!camSees(cam, -2000, 2000).see && camSees(cam, -2000, 2000).why === 'angle', 'behind the back');
    const zone = camZone(cam);
    const detect = zone.levels[0];
    ok(detect.poly.length > 10 && Math.max(...detect.poly.map(p => p.x)) < 4000 - 40, 'the zone stops at the partition ' + Math.max(...detect.poly.map(p => p.x)));
    // without the partition the zone reaches the far wall
    const part = S.ents.find(e => e.type === 'wall' && e.a.x === 4000);
    S.ents.splice(S.ents.indexOf(part), 1);
    documentState.docVer++;
    ok(camSees(cam, 6000, 2000).see, 'seen without the partition');
    ok(Math.max(...camZone(cam).levels[0].poly.map(p => p.x)) > 7000, 'the zone grows without the partition');
    S.ents.push(part);
    documentState.docVer++;
    // 3. power and data: an adapter without a socket and a cable; a PoE camera without a cable
    cam.pwr = 'outlet';
    documentState.docVer++;
    ok(/камера без питания.*нет розетки/.test(msgs(cam)), 'no power ' + msgs(cam));
    ok(/нет кабеля \(ЛАН\)/.test(msgs(cam)), 'no data ' + msgs(cam));
    // a PoE camera without a cable: no power, no data
    const pc = put('cam', 300, 3000, 'cam-hik-2143g2');
    ok(pc.pwr === 'poe' && /камера без питания.*PoE/.test(msgs(pc)) && /без данных/.test(msgs(pc)), 'poe without a cable ' + msgs(pc));
    // 4. PoE budget of a switch: 8 PTZ cameras (9,2 W each) are 73,6 W of 60 W and 8 devices on 4 PoE ports
    const sw = put('switch', 1000, 1000, 'sw-8-poe');
    const ptzs = [];
    for (let i = 0; i < 8; i++) {
      const c = put('cam', 500 + i * 300, 3500, 'cam-hik-2de2a404');
      ptzs.push(c);
      wire(sw, c);
    }
    ok(netPoeDraw(ptzs[0]) === 9.2, 'ptz draw ' + netPoeDraw(ptzs[0]));
    const m4 = msgs(sw);
    ok(/PoE-бюджет превышен/.test(m4) && /PoE-устройств \d, а PoE-портов 4/.test(m4), 'budget ' + m4);
    ok(!/без питания/.test(msgs(ptzs[0])), 'a cable gives the power ' + msgs(ptzs[0]));
    // 5. a recorder: 8 channels, the archive from the bit rate, the disks and the days
    for (let i = S.ents.length - 1; i >= 0; i--) if (S.ents[i].type === 'net' || S.ents[i].type === 'netline') S.ents.splice(i, 1);
    documentState.docVer++;
    const nvr = put('nvr', 1000, 1000, 'nvr-hik-7608', { mount: 'desk', z: 1000, hdd: 1, hddTb: 4, days: 14 });
    const cams = [];
    for (let i = 0; i < 8; i++) {
      const c = put('cam', 500 + i * 300, 3800, 'cam-dh-hfw2441s');
      cams.push(c);
      wire(nvr, c);
    }
    let G = netGraph(),
      L = nvrLoad(G, nvr);
    ok(L.cams.length === 8 && L.kbps === 8 * 6144 && Math.abs(L.perDay - (8 * 6144 * 1000 * 86400) / 8) < 1, 'load ' + JSON.stringify(L));
    ok(Math.abs(L.days - (4e12 / L.perDay)) < 1e-9 && L.days > 7.5 && L.days < 7.6, 'days ' + L.days);
    ok(/архива хватит на 7,5 сут.*нужно 14/.test(msgs(nvr)), 'archive check ' + msgs(nvr));
    nvr.hdd = 2;
    documentState.docVer++;
    ok(nvrLoad(netGraph(), nvr).days > 15 && !/архива хватит/.test(msgs(nvr)), 'two disks ' + msgs(nvr));
    // the recorder gives PoE to its cameras: 8 × 5,1 W = 40,8 W of 80 W, no budget message
    ok(netPoeLoads(netGraph()).get(nvr.id).w === 8 * 5.1 && !/PoE-бюджет превышен/.test(msgs(nvr)), 'recorder poe ' + msgs(nvr));
    // a ninth camera: no channel left
    wire(nvr, put('cam', 3500, 3800, 'cam-dh-hfw2441s'));
    ok(/камер 9, а каналов 8/.test(msgs(nvr)), 'channels ' + msgs(nvr));
    // 6. Wi-Fi camera: the level at its place from the coverage calculation
    S.ents.length = 0;
    documentState.docVer++;
    put('router', 100, 100, 'rt-ax3000', { mount: 'desk', z: 1100 });
    const wc = put('cam', 3500, 3500, 'cam-hik-2cv2041w');
    ok(wc.link === 'wifi' && wc.pwr === 'outlet', 'wifi camera defaults');
    const v1 = camWifiLevel(wc);
    ok(v1 != null && v1 > -67 && !/слабый Wi-Fi/.test(msgs(wc)), 'near the router ' + v1 + ' ' + msgs(wc));
    wc.p = P(90000, 100);
    documentState.docVer++;
    ok(camWifiLevel(wc) < -67 && /слабый Wi-Fi/.test(msgs(wc)), 'far from the router ' + camWifiLevel(wc) + ' ' + msgs(wc));
    ok(!/нет кабеля \(ЛАН\)/.test(msgs(wc)), 'a Wi-Fi camera needs no cable');
    // 7. the specification: cameras, the recorder, disks, brackets
    S.ents.length = 0;
    documentState.docVer++;
    put('nvr', 1000, 1000, 'nvr-hik-7608', { mount: 'desk', z: 1000, hdd: 2, hddTb: 4 });
    put('cam', 300, 2000, 'cam-dh-hfw2441s');
    put('cam', 300, 3000, 'cam-hik-2143g2', { mount: 'ceil', z: 2650 });
    const sp = xSpec().find(x => x[0] === 'Сеть и Wi-Fi')[1];
    const q = re => (sp.find(r => re.test(r.name)) || { q: 0 }).q;
    ok(q(/DS-7608NXI-K2\/8P/) === 1 && q(/IPC-HFW2441S-S/) === 1 && q(/DS-2CD2143G2-I/) === 1, 'models in the specification');
    ok(q(/Жёсткий диск для видеонаблюдения, 4 ТБ/) === 2 && q(/Кронштейн для цилиндрической камеры/) === 1 && q(/Монтажная коробка для купольной/) === 1, 'disks and brackets');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
