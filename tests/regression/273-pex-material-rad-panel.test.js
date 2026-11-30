// BUGS-A 8 and 10: one name of the PE-Xc pipe material (the pipe list, the fittings, the specification, the old projects are read with the new name), a select of the
// property panel shows a value that is not in its list (a radiator of length 1300 is not shown as 400), the radiator has a name in the «Выбрано» line and a colour.
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const NEW = 'PE-Xc (PEX) сшитый полиэтилен';
    ok(PMAT.water[0] === NEW && PMAT.heat[0] === NEW, 'the material in the lists: ' + PMAT.water[0]);
    ok(!JSON.stringify(PMAT).includes('PEX-a') && plib({ sys: 'hvs', mat: NEW }) && plib({ sys: 'hvs', mat: NEW }).t === 'flex', 'the library of the pipe knows the new name');
    // an old project: the pipes carry the old name, and read from the file they get the new one
    const p = S.ents.find(e => e.type === 'pipe') || addEnt({ type: 'pipe', sys: 'hvs', d: 16, pts: [{ x: 0, y: 0, z: 100 }, { x: 1000, y: 0, z: 100 }], layer: ensureLayer('Водоснабжение') });
    p.mat = 'PEX-a сшитый полиэтилен';
    xMigrate();
    ok(p.mat === NEW, 'an old pipe is read with the new name: ' + p.mat);
    // a select shows a value that is not in the list
    const r = addEnt({ type: 'rad', kind: 'panel', p: { x: 500, y: 500 }, rot: 0, z: 100, cfg: { type: '22', h: 1600, L: 1300, conn: 'side', valve: 'thermo' }, layer: ensureLayer('Отопление') });
    const html = XT.rad.panel(r);
    ok(/<option value="1300" selected>1300<\/option>/.test(html), 'the length 1300 is shown: ' + html.slice(0, 200));
    ok(/<option value="1600" selected>1600<\/option>/.test(html), 'the height 1600 is shown');
    ok(!/<option value="400" selected/.test(html), 'not the first item of the list');
    const own = xRows({ a: { b: 700 } }, [['x', 'a.b', 's', [[400, '400'], [700, '700']]]]);
    ok(/value="700" selected/.test(own) && (own.match(/<option/g) || []).length === 2, 'a value from the list is not doubled');
    ok(typeof XT.rad.name === 'function' && XT.rad.name(r).length > 4, 'the name of a radiator for the «Выбрано» line: ' + XT.rad.name(r));
    ok(/type="color" data-x="cfg.col" value="#f1f1ef"/.test(html), 'the colour shows the colour that is drawn');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.message.replace(/\n/g, ' ; '), (err.stack || '').split('\n')[1]);
  }
}, 0);
