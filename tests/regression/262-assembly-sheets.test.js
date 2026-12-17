// v59.104: sheets of the assembly instruction: the kit and the steps are drawn on A3 with the frame and the stamp; a wardrobe with drawers,
// a kitchen and an island are saved to tests/out as SVG (tools/asm-shots.js turns them into PNG for a look).
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const fs = require('fs');
    const path = require('path');
    const out = process.cwd();
    const save = (tag, M, only) => {
      const SH = furnSheets(M, null);
      let n = 0;
      SH.forEach((s, i) => {
        const g = s.svg();
        ok(!/NaN|undefined|Infinity/.test(g), `${tag}: «${s.n}» has NaN or undefined`);
        ok(/viewBox="0 0 420 297"/.test(g) && g.includes('Лист'), `${tag}: «${s.n}» has the frame`);
        if (/^Комплект|^Сборка/.test(s.n) && (!only || only.test(s.n))) {
          fs.writeFileSync(path.join(out, `asm-${tag}-${String(i + 1).padStart(2, '0')}.svg`), g);
          n++;
          ok(g.length > 3000, `${tag}: «${s.n}» is not empty`);
        }
      });
      return n;
    };
    sample('modern');
    changed();
    const runs = [{ a: P(500, 300), b: P(3100, 300) }];
    const e = cwCreate(runs, 'wardrobe', x => (((x.id = S.nextId++), S.ents.push(x)), x));
    documentState.docVer++;
    const nw = save('wardrobe', furnModel('casework', e.id));
    ok(nw >= 15, 'wardrobe sheets: ' + nw);
    const e2 = cwCreate(runs, 'wardrobe', x => (((x.id = S.nextId++), S.ents.push(x)), x));
    e2.cfg = { ...e2.cfg, join: 'minifix' };
    documentState.docVer++;
    save('wardrobe-minifix', furnModel('casework', e2.id));
    const kit = S.ents.find(x => x.type === 'kitchen');
    const nk = save('kitchen', furnModel('kitchen', kit.id));
    ok(nk >= 15, 'kitchen sheets: ' + nk);
    const isl = addEnt({
      type: 'kisland',
      kind: 'island',
      p: P(1903000, 2400),
      rot: 0,
      cfg: {},
      mods: null,
      kit: kit.id,
      layer: 'Кухня'
    });
    documentState.docVer++;
    const ni = save('island', furnModel('kitchen', isl.id));
    ok(ni >= 12, 'island sheets: ' + ni);
    // L- and U-shaped kitchens: the kitchen steps (bases, wall cabinets, worktop, plinth, handles) stand along all the walls
    const kstep = /^Сборка \d+: (Нижние|Навесные|Столешница|Цоколь|Ручки)/;
    const mkK = rs => {
      const k = addEnt({ type: 'kitchen', runs: rs, cfg: kitDefaults(), mods: [], layer: ensureLayer('Мебель') });
      kitAutofill(k);
      documentState.docVer++;
      return k;
    };
    const kL = mkK([
      { a: P(0, 5000), b: P(0, 3000) },
      { a: P(0, 3000), b: P(3500, 3000) }
    ]);
    ok(save('kitchen-l', furnModel('kitchen', kL.id), kstep) >= 4, 'L kitchen steps');
    const kU = mkK([
      { a: P(0, 9000), b: P(0, 7000) },
      { a: P(0, 7000), b: P(3500, 7000) },
      { a: P(3500, 7000), b: P(3500, 9000) }
    ]);
    ok(save('kitchen-u', furnModel('kitchen', kU.id), kstep) >= 4, 'U kitchen steps');
    // the step sheet holds the number, the title, the picture, the lists and the detail
    const st = furnSheets(furnModel('casework', e.id), null)
      .find(s => /^Сборка, шаг 1:/.test(s.n))
      .svg();
    ok(
      /Детали шага/.test(st) && /Фурнитура шага/.test(st) && /Узел А/.test(st) && /<polygon/.test(st),
      'step sheet content'
    );
    // printing / saving: the set goes into one HTML with the same sheets
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 4).join(' | '));
  }
}, 0);
