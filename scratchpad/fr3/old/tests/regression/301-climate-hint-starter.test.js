// «Расчёт климата» without rooms says what to do; the starter library has no duplicate table and no baked thumbnails
setTimeout(() => {
  try {
    const fs = require('fs'),
      path = require('path');
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    S.ents.length = 0;
    documentState.docVer++;
    ok(/Нет помещений: поставьте пол \/ помещение/.test(avAirTab()), 'air tab hint');
    ok(/Нет помещений: поставьте пол \/ помещение/.test(avCoolTab()), 'cool tab hint');
    sample('flat');
    documentState.docVer++;
    ok(!/Нет помещений/.test(avAirTab()), 'no hint with rooms');
    const lib = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'library', 'starter.json'), 'utf8'));
    ok(!lib.assets.some(a => /^Стол обеденный 1600×900$/.test(a.name)), 'no duplicate dining table');
    ok(lib.assets.every(a => !a.thumb), 'thumbnails are made by the program, not baked');
    const names = lib.assets.map(a => a.name);
    ok(new Set(names).size === names.length, 'unique names');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
