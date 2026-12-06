// The current group is kept separately for lights/switches and for sockets: lights are not put into «Розетки гостиной»
setTimeout(() => {
  try {
    window.__legacySample = false;
    S.ents.length = 0;
    S.elec = defaultElec();
    documentState.docVer++;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const wt = S.wtypes[0].id;
    addEnt({ type: 'wall', a: P(0, 0), b: P(6000, 0), th: 200, h: 2700, z: 0, wt, layer: 'Стены' });
    const put = (fam, kind, x) => {
      mkDevice.last = { [fam]: kind };
      const t = mkDevice(fam);
      t.onPoint(P(x, 100));
      return S.ents[S.ents.length - 1];
    };
    const l = put('light', 'lspot', 1000),
      sw = put('switch', 'sw1', 2000),
      so = put('socket', 'sock1', 3000);
    ok(l.group === 1, 'light group ' + l.group);
    ok(sw.group === 1, 'switch group ' + sw.group);
    ok(so.group === 2, 'socket group ' + so.group);
    // choosing a group for sockets does not move the lights, and the other way round
    let t = mkDevice('socket');
    t.onInput('г');
    t.onValue(3);
    ok(S.elec.cur === 3 && S.elec.curL === 1, 'socket choice: ' + S.elec.cur + '/' + S.elec.curL);
    t = mkDevice('light');
    t.onInput('г');
    t.onValue(4);
    ok(S.elec.cur === 3 && S.elec.curL === 4, 'light choice: ' + S.elec.cur + '/' + S.elec.curL);
    ok(put('light', 'lspot', 4000).group === 4, 'the light group is remembered');
    ok(put('socket', 'sock1', 5000).group === 3, 'the socket group is remembered');
    // an old project without «curL»: lights go to group 1
    delete S.elec.curL;
    ok(put('light', 'lspot', 5500).group === 1, 'old project');
    // a cable between a light and its switch takes the group of the devices, not the sockets' one
    S.elec.curL = 1;
    const w = mkWire();
    w.onPoint(P(l.p.x, l.p.y));
    w.onPoint(P(sw.p.x, sw.p.y));
    w.onEnter();
    const wr = S.ents.filter(e => e.type === 'wire').pop();
    ok(wr && wr.group === 1, 'cable group ' + (wr && wr.group));
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
