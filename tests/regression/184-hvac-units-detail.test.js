// v59.84: the climate machines in detail — a fan coil (2- and 4-pipe) with water ports of the heating T1/T2 and cooling T11/T21 circuits, drain and power;
// pipes connect to the ports (portHooks of the routing block); a port left free is reported; the «Управление» group (wired panel as a device with the
// control cable, IR remote, phone module with the Wi-Fi check); the 3D models with the control board, drain, valves and the piping
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    S.ents.length = 0;
    documentState.docVer++;
    S.ceil = 2700;
    S.vent = defaultVent();
    S.sel = new Set();
    const specRows = () => {
      const rows = [];
      for (const e of S.ents)
        if (XT[e.type] && XT[e.type].spec) XT[e.type].spec(e, (s_, k, init) => rows.push(init.name));
      return rows;
    };
    const setProp = (e, p, v) => {
      setPathX(e, p, v);
      if (XT[e.type].onSet) XT[e.type].onSet(e, p, v);
      documentState.docVer++;
    };
    const tags = g => {
      const t = new Set();
      g.traverse(o => o.userData && o.userData.part && t.add(o.userData.part));
      return [...t];
    };
    // fan coil 4-pipe
    const fc = addEnt({ type: 'ac', kind: 'duct', fc: 'water', fcp: '4', cap: 3.5, p: P(3000, 0), rot: 0, z: 2300 });
    const ps = climPorts(fc);
    const water = ps.filter(q => q.s && q.s !== 'k');
    ok(water.length === 4, '4 water ports: ' + water.length);
    ok(
      ['ot', 'otr', 'chs', 'chr'].every(s => water.some(q => q.s === s)),
      'T1/T2/T11/T21'
    );
    ok(ps.some(q => q.k === 'drain') && ps.some(q => q.k === 'pwr'), 'drain and power');
    ok(allInstPorts().filter(q => q.inst === fc).length === ps.length, 'ports reach the routing block');
    // 2-pipe: two water ports
    const fc2 = addEnt({ type: 'ac', kind: 'split', fc: 'water', cap: 2.5, p: P(7000, 0), rot: 0 });
    ok(climPorts(fc2).filter(q => q.s && q.s !== 'k').length === 2, '2-pipe: 2 water ports');
    // a pipe T1 at the supply port: connected; the others are reported
    const sup = water.find(q => q.s === 'ot');
    addEnt({
      type: 'pipe',
      sys: 'ot',
      d: 16,
      mat: 'PE-Xc (PEX) сшитый полиэтилен',
      pts: [P(sup.p.x, sup.p.y), P(sup.p.x - 800, sup.p.y)],
      z: sup.z
    });
    documentState.docVer++;
    let st = climPortStatus(fc);
    ok(st.find(s => s.port.k === 'wsup').ok, 'T1 connects to the supply port');
    ok(!st.find(s => s.port.k === 'wret').ok, 'return is free');
    let msgs = acChecks(fc).map(m => m[1]);
    ok(
      msgs.some(m => /Не подключено: Т2 обратка/.test(m)),
      'free port is reported: ' + msgs.join('|')
    );
    ok(!msgs.some(m => /Не подключено: Т1 подача/.test(m)), 'connected port is not reported');
    // a pipe of another system at the port
    const ret = water.find(q => q.s === 'otr');
    addEnt({
      type: 'pipe',
      sys: 'ot',
      d: 16,
      mat: 'PE-Xc (PEX) сшитый полиэтилен',
      pts: [P(ret.p.x, ret.p.y), P(ret.p.x - 800, ret.p.y)],
      z: ret.z
    });
    documentState.docVer++;
    ok(
      acChecks(fc).some(m => /другой системы/.test(m[1])),
      'wrong system'
    );
    // control: wired panel
    setProp(fc, 'ctl.wired', true);
    const pa = S.ents.find(e => e.kind === 'acrc' && e.acu === fc.id);
    ok(pa && pa.type === 'dev' && pa.mdl === 't86', 'wired panel is made (fan coil thermostat)');
    ok(
      specRows().some(r => /Кабель управления пульта/.test(r)),
      'control cable row'
    );
    ok(/Термостат фанкойла 86×86/.test(DEVK.acrc.specName(pa)), 'panel row');
    ok(
      specRows().some(r => /кран шаровой Ø16/.test(r) && true) && specRows().some(r => /клапан 3-ходовой/.test(r)),
      'piping rows'
    );
    ok(DEVK.acrc.mesh(pa).children.length > 0, 'panel 3D');
    setProp(fc, 'ctl.wired', false);
    ok(!S.ents.some(e => e.kind === 'acrc'), 'panel removed');
    // phone and IR
    setProp(fc, 'ctl.wifi', true);
    setProp(fc, 'ctl.ir', true);
    ok(
      specRows().some(r => /Wi‑Fi модуль/.test(r)),
      'Wi-Fi module row'
    );
    ok(
      specRows().some(r => /Пульт ИК/.test(r)),
      'IR row'
    );
    ok(
      acChecks(fc).some(m => /Wi-Fi|Wi‑Fi/.test(m[1])),
      'Wi-Fi check'
    );
    // 3D of an air conditioner with an outdoor unit
    const ac = addEnt({
      type: 'ac',
      kind: 'duct',
      cap: 3.5,
      p: P(3000, 4000),
      rot: 0,
      z: 2300,
      out: { p: P(3000, 6000), mount: 'facade', rot: 0 }
    });
    const tg = tags(XT.ac.build3(ac)).join('|');
    ok(/Щиток управления/.test(tg) && /дренажн/.test(tg) && /Сервисный клапан/.test(tg), '3D tags: ' + tg);
    ok(/Ревизионный люк/.test(tg), 'filter hatch');
    ok(
      /дренажный поддон/.test(tags(XT.ac.build3(fc)).join('|')) &&
        /Клапан 3-ходовой/.test(tags(XT.ac.build3(fc)).join('|')),
      'fan coil piping in 3D'
    );
    // an air handling unit: the Komfovent with its model has no drain on the sheet of the maker (hv1), the Breezart has the outlet Ø16, a drawn unit — the general one
    const kinds = u =>
      climPorts(u)
        .map(q => q.k)
        .sort()
        .join();
    const ahu = addEnt({ type: 'hvu', kind: 'ahu', model: 'komf-r700f', p: P(9000, 3000), rot: 0 });
    ok(kinds(ahu) === 'ctl,pwr,sens', 'ports of the unit by its drawing');
    ok(/Маркировка/.test(tags(XT.hvu.build3(ahu)).join('|')), 'ahu 3D');
    const brz = addEnt({ type: 'hvu', kind: 'ahu', model: 'brz-500rp', p: P(12000, 3000), rot: 0 });
    ok(kinds(brz) === 'ctl,drain,pwr,sens' && climPorts(brz).find(q => q.k === 'drain').d === 16, 'drain of the sheet');
    const gen = addEnt({ type: 'hvu', kind: 'ahu', model: 'brz-900re', p: P(15000, 3000), rot: 0 });
    ok(kinds(gen) === 'ctl,drain,pwr,sens', 'ports of a drawn unit');
    ok(
      /дренажный патрубок/.test(tags(XT.hvu.build3(gen)).join('|')) &&
        /Маркировка/.test(tags(XT.hvu.build3(gen)).join('|')),
      'drawn unit 3D'
    );
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 4).join(' | '));
  }
}, 0);
