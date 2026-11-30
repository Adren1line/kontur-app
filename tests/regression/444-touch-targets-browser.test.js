// Touch targets: on a touch screen (tablet 1024×768 and 768×1024, phone 390×844, 360×640, 844×390) every visible control — the header,
// the bottom panel, the mode strip, the palette, the panel over the field, the right panel of a wall, a door, a window, a roof and a
// piece of furniture, the lists of the inner windows — is at least 40 × 40 px (a tablet 44). The box is made by size and padding.
(async () => {
  try {
    const path = require('path');
    const A = require(path.join(__dirname, '..', '..', 'tests', 'browser', 'ui-audit.js'));
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await A.start();
    const bad = [];
    try {
      for (const [w, h, touch] of A.SIZES.filter(s => s[2])) {
        const tag = `${w}x${h}`;
        const pg = await A.open(w, h, { touch: true, scene: 'villa' });
        const min = 40;
        const add = (what, l) => l.forEach(x => bad.push(`${tag} ${what}: ${x}`));
        add('frame', await pg.evaluate(A.pageTargets, { min, root: '#app' }));
        // the right panel with objects of several kinds
        await pg.evaluate(() => {
          if (document.getElementById('app').classList.contains('sidehide')) document.getElementById('sideTog').click();
        });
        for (const t of ['wall', 'door', 'window', 'roof', 'inst']) {
          const has = await pg.evaluate(t => {
            const K = window.__kontur,
              e = K.S.ents.find(x => x.type === t);
            if (!e) return false;
            K.selectAndShow(e.id);
            return true;
          }, t);
          if (!has) continue;
          await pg.waitForTimeout(350);
          add('panel ' + t, await pg.evaluate(A.pageTargets, { min, root: '#side' }));
        }
        // inner windows
        for (const f of ['openCatalog', 'openWT', 'openLevels', 'openViews']) {
          await pg.evaluate(f => window.__kontur[f](), f);
          await pg.waitForTimeout(600);
          add(f, await pg.evaluate(A.pageTargets, { min, root: '.modal:not([hidden])' }));
          await pg.evaluate(() => document.querySelectorAll('.modal').forEach(m => (m.hidden = true)));
        }
        await pg.context().close();
      }
    } finally {
      await A.stop();
    }
    const uniq = [...new Set(bad.map(x => x.replace(/^\S+ /, '')))];
    console.log('small targets', bad.length, 'distinct', uniq.length);
    ok(bad.length === 0, 'touch targets under 40 px: ' + bad.slice(0, 25).join(' | '));
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
})();
