// Inner windows and the right panel keep to their containers and to one scale. (1) Nothing inside a window is wider than the box
// that holds it: no sideways scroll in the kitchen and island windows (the left column), the object window (its section row wraps),
// the molding editor (the tool row wraps), the climate calculation (the cold tab), the list of commands (help), the tables of
// the systems and groups (cards on a tablet too) — at 1440×900, 1024×768 and 390×844; the strips of tabs may scroll. (2) The fields
// of the right panel are one height (--h-ctl-s; touch --tap) and one type size; the buttons of a window head and its × are one height
// (the × is a square).
(async () => {
  try {
    const path = require('path');
    const A = require(path.join(__dirname, '..', '..', 'tests', 'browser', 'ui-audit.js'));
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const byT = (pg, t) =>
      pg.evaluate(t => {
        const e = window.__kontur.S.ents.find(x => x.type === t);
        return e ? e.id : null;
      }, t);
    const OPEN = {
      kitchen: async pg => pg.evaluate(id => window.__kontur.openKitchen(id), await byT(pg, 'kitchen')),
      island: async pg => pg.evaluate(id => window.__kontur.openKitchen(id), await byT(pg, 'kisland')),
      casework: async pg => pg.evaluate(id => window.__kontur.openCasework(id), await byT(pg, 'casework')),
      objdoor: async pg => pg.evaluate(id => window.__kontur.openObj(window.__kontur.byId(id)), await byT(pg, 'door')),
      objwin: async pg => pg.evaluate(id => window.__kontur.openObj(window.__kontur.byId(id)), await byT(pg, 'window')),
      molding: async pg => pg.evaluate(id => window.__kontur.openMoldingEditor(window.__kontur.byId(id)), await byT(pg, 'molding')),
      air: async pg =>
        pg.evaluate(() => {
          const b = document.createElement('button');
          b.dataset.avopen = 'air';
          document.body.appendChild(b);
          b.click();
          b.remove();
        }),
      mep: async pg => pg.evaluate(() => window.__kontur.openMEP('el')),
      help: async pg => pg.evaluate(() => window.__kontur.openHelp()),
      catalog: async pg => pg.evaluate(() => window.__kontur.openCatalog())
    };
    const wide = pg =>
      pg.evaluate(() => {
        const out = [];
        for (const e of document.querySelectorAll('.modal:not([hidden]) *')) {
          const c = getComputedStyle(e);
          if (!(e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 2) || !/(auto|scroll)/.test(c.overflowX)) continue;
          if (e.closest('svg') || /^(CANVAS|SVG|INPUT|SELECT|BUTTON|TEXTAREA)$/i.test(e.tagName)) continue;
          // strips of tabs scroll by design; an ellipsis is a cut text, not a wide box
          if (/(^|\s)(win-tabs|wtabs|tabsrow)(\s|$)/.test(String(e.className)) || c.textOverflow === 'ellipsis') continue;
          out.push((e.id ? '#' + e.id : '') + '.' + String(e.className).split(' ').slice(0, 2).join('.') + ' ' + e.scrollWidth + '/' + e.clientWidth);
        }
        return out;
      });
    await A.start();
    const bad = [];
    try {
      for (const [w, h, touch] of [[1440, 900, 0], [1024, 768, 1], [390, 844, 1]]) {
        const tag = `${w}x${h}`;
        const pg = await A.open(w, h, { touch: !!touch, scene: 'villa' });
        for (const [name, fn] of Object.entries(OPEN)) {
          await fn(pg);
          await pg.waitForTimeout(800);
          const opened = await pg.evaluate(() => !!document.querySelector('.modal:not([hidden]) .dlg'));
          if (!opened) {
            bad.push(`${tag} ${name}: not opened`);
            continue;
          }
          (await wide(pg)).forEach(x => bad.push(`${tag} ${name}: ${x}`));
          const tabs = await pg.evaluate(() => [...document.querySelectorAll('.modal:not([hidden]) .win-tabs button')].map(b => b.textContent.trim()));
          for (let i = 0; i < Math.min(tabs.length, 8); i++) {
            await pg.evaluate(i => [...document.querySelectorAll('.modal:not([hidden]) .win-tabs button')][i].click(), i);
            await pg.waitForTimeout(800);
            (await wide(pg)).forEach(x => bad.push(`${tag} ${name}/${tabs[i]}: ${x}`));
          }
          // buttons of the head of the window: one height, the close button is a square
          const hd = await pg.evaluate(() => {
            const d = document.querySelector('.modal:not([hidden]) .dlg:last-of-type');
            const r = e => {
              const b = e.getBoundingClientRect();
              return [Math.round(b.width * 10) / 10, Math.round(b.height * 10) / 10];
            };
            return [...d.querySelectorAll('.win-head .btn, .win-head .x, .dlgh .btn, .dlgh .x')].filter(e => e.getBoundingClientRect().width > 0).map(e => [e.className, ...r(e)]);
          });
          const hs = [...new Set(hd.map(x => x[2]))];
          if (hs.length > 1) bad.push(`${tag} ${name}: head controls differ in height ${JSON.stringify(hd)}`);
          const x = hd.find(q => /(^|\s)x(\s|$)/.test(q[0]));
          if (x && Math.abs(x[1] - x[2]) > 1) bad.push(`${tag} ${name}: the close button is not a square ${x[1]}x${x[2]}`);
          await pg.evaluate(() => document.querySelectorAll('.modal').forEach(m => (m.hidden = true)));
        }
        // the right panel: fields of one height
        await pg.evaluate(() => {
          if (document.getElementById('app').classList.contains('sidehide')) document.getElementById('sideTog').click();
        });
        for (const t of ['wall', 'door', 'window', 'roof', 'inst']) {
          if (!(await byT(pg, t))) continue;
          await pg.evaluate(id => window.__kontur.selectAndShow(id), await byT(pg, t));
          await pg.waitForTimeout(350);
          const f = await pg.evaluate(() =>
            [...document.querySelectorAll('#side select, #side input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=hidden])')]
              .filter(e => e.getBoundingClientRect().width > 0 && !e.closest('[hidden]'))
              .map(e => Math.round(e.getBoundingClientRect().height) + '/' + getComputedStyle(e).fontSize)
          );
          const set = [...new Set(f)];
          const want = touch ? (w >= 768 ? '44' : '40') : '28';
          if (set.length > 1 || (set.length === 1 && set[0].split('/')[0] !== want)) bad.push(`${tag} panel ${t}: field sizes ${set.join(' ')} (want ${want})`);
        }
        await pg.context().close();
      }
    } finally {
      await A.stop();
    }
    console.log('problems', bad.length);
    ok(bad.length === 0, bad.slice(0, 20).join(' | '));
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
})();
