// fe2: the field «Отметка трассы» of a route without a typed height shows the height of the axis the 3D draws (not S.ceil − 100); the stored z and
// the length of the cable do not change; a typed height is shown as typed.
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    S.ents.length = 0;
    S.ceil = 2700;
    S.elec.eng = true;
    documentState.docVer++;
    const wt = S.wtypes[0].id;
    for (const [a, b] of [
      [P(0, 0), P(6000, 0)],
      [P(6000, 0), P(6000, 4000)],
      [P(6000, 4000), P(0, 4000)],
      [P(0, 4000), P(0, 0)]
    ])
      addEnt({ type: 'wall', a, b, th: 200, h: 2700, z: 0, wt, layer: 'Стены' });
    const room = [P(0, 0), P(6000, 0), P(6000, 4000), P(0, 4000)];
    addEnt({
      type: 'ceil',
      kind: 'gkl',
      pts: room.map(p => P(p.x, p.y)),
      z: 2400,
      gap: 300,
      sys: 'П112',
      layers: 1,
      sheet: 'ГКЛ',
      stepB: 1000,
      stepC: 500,
      stepH: 900,
      layer: 'Потолки'
    });
    const pn = addEnt({ type: 'dev', kind: 'panel', p: P(500, 100), rot: 0, z: 1500, group: null, layer: 'Электрика' });
    const so = addEnt({ type: 'dev', kind: 'sock1', p: P(4500, 100), rot: 0, z: 300, group: 2, layer: 'Электрика' });
    const w = addEnt({
      type: 'wire',
      pts: [pn.p, P(4500, 100)],
      group: 2,
      cable: 'ВВГнг(А)-LS 3×2,5',
      method: 'ceil',
      z: methodZ('ceil'),
      from: pn.id,
      to: so.id,
      layer: 'Электрика'
    });
    const upd = () => {
      delete w.rt;
      documentState.docVer++;
      changed();
    };
    const zmax = () =>
      Math.max(
        ...wireAxis3(w)
          .flat()
          .map(p => p[2])
      );
    const lenOf = () => wireLen(w);
    const specQ = () => {
      renderSpec();
      const el = $('#spec')
        .innerHTML.split('<h3>')
        .slice(1)
        .find(p => /^Электрика</.test(p));
      const row = (el.match(/<tr data-ids=[\s\S]*?<\/tr>/g) || [])
        .map(tr => (tr.match(/<td[^>]*>[\s\S]*?<\/td>/g) || []).slice(1).map(c => c.replace(/<[^>]*>/g, '')))
        .find(r => /^Кабель ВВГнг/.test(r[0]));
      return row ? parseFloat(row[2].replace(',', '.')) : NaN;
    };
    upd();
    const shown = () => XT.wire.get(w, 'z');
    near(shown(), zmax(), 0.6, 'the panel shows the axis the 3D draws');
    ok(shown() !== S.ceil - 100, 'not the old S.ceil - 100: ' + shown());
    // the stored height and the length of the drops are those of before (the goldens do not move)
    const z0 = w.z,
      L0 = lenOf();
    ok(z0 === methodZ('ceil') && !w.zu, 'stored z and the flag unchanged');
    shown();
    near(lenOf().total, L0.total, 1e-9, 'asking the field does not change the length');
    // the wall method: the axis of the wall route
    fieldSet(w, 'method', 'wall');
    upd();
    near(shown(), zmax(), 0.6, 'wall: shown = drawn');
    // typed: shown as typed (held under the slab)
    fieldSet(w, 'z', '2000');
    upd();
    near(shown(), 2000, 0.6, 'typed height shown');
    near(zmax(), 2000, 0.6, 'typed height drawn');
    // a screed route has its own field (read only): no value from the hook
    fieldSet(w, 'method', 'floor');
    ok(XT.wire.get(w, 'z') === undefined, 'floor: nothing from the hook');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 0);
