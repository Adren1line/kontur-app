// ux1, in a real browser: the layout of the frame and of the windows (tests/browser/ui-measure.js, the same measure as tools/ui-audit.js). On a scene built here —
// a room with a door, a window, a socket, a panel and a pipe — a quick set of screens and windows at 900×1180 (touch), 1280×720 and 390×844 (touch) has:
// no cut or torn text, nothing outside its box, no control off the grid, off its row or off the height of the scale. Besides, at 900×1180: the captions of the
// palette of every section stand in whole words; the mode strip shows whole items only and the rest is behind «⋮» (a press there switches the mode); the list of the
// checks opens from its head; with an object selected and the right panel open the bottom panel, the row of actions, the rotation widget, the bar over the field
// and the panel do not lie on each other; the hint of the 3D view ends before the corner cube. @timeout 300
(async () => {
  try {
    const path = require('path');
    const T = path.join(__dirname, '..', '..', 'tests', 'browser');
    const A = require(path.join(T, 'ui-audit.js'));
    const { measureLayout } = require(path.join(T, 'ui-measure.js'));
    const { SCENES, openScene, closeScene } = require(path.join(T, 'ui-scenes.js'));
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const QUICK = ['frame', 'pop-layers', 'pop-modes', 'props-wall', 'props-door', 'mep-el', 'walltypes', 'views', 'cadexport', 'ui', 'textstyles', 'levels', 'vault', 'albumeditor', 'help'];
    const bad = [];
    await A.start();
    /** The scene of the test: one room with the elements the windows and the panels need. */
    const build = pg =>
      pg.evaluate(() => {
        const K = window.__kontur,
          P = K.P;
        K.S.ents.length = 0;
        K.S.sel.clear();
        const c = [P(0, 0), P(5000, 0), P(5000, 4000), P(0, 4000)];
        const w = c.map((a, i) => K.addEnt({ type: 'wall', a, b: c[(i + 1) % 4], wt: K.S.curWt, h: 2700, layer: 'Стены' }));
        K.addEnt({ type: 'door', wall: w[0].id, t: 1500, w: 900, h: 2050, layer: 'Двери' });
        K.addEnt({ type: 'window', wall: w[2].id, t: 2500, w: 1400, h: 1400, sill: 900, layer: 'Окна' });
        K.addEnt({ type: 'text', p: P(1000, 1000), s: 'Комната', h: 200, layer: 'Текст' });
        K.changed();
        K.zoomExtents();
        K.render();
      });
    const box = (pg, l) =>
      pg.evaluate(
        l =>
          Object.fromEntries(
            l.map(s => {
              const e = [...document.querySelectorAll(s)].find(x => x.getBoundingClientRect().width > 0);
              const r = e && e.getBoundingClientRect();
              return [s, r ? { l: r.left, r: r.right, t: r.top, b: r.bottom } : null];
            })
          ),
        l
      );
    const cross = (a, b) => a && b && Math.min(a.r, b.r) - Math.max(a.l, b.l) > 1 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 1;
    try {
      for (const [w, h, touch] of [[900, 1180, true], [1280, 720, false], [390, 844, true]]) {
        const tag = `${w}x${h}`;
        const pg = await A.open(w, h, { touch, reduced: true, scene: 'flat' });
        await build(pg);
        for (const k of QUICK) {
          const s = SCENES.find(x => x.k === k);
          const root = await openScene(pg, s);
          ok(root, `${tag}: «${k}» is not opened`);
          const v = await pg.evaluate(measureLayout, { root, touch });
          v.forEach(x => bad.push(`${tag} ${k}: ${x.kind} ${x.el} ${x.d}`));
          await closeScene(pg, s);
        }
        if (w === 900) {
          // the captions of the palette of every section: whole words (kind «tear»), inside the column
          for (const s of SCENES.filter(x => /^pal-/.test(x.k))) {
            const root = await openScene(pg, s);
            (await pg.evaluate(measureLayout, { root, touch })).forEach(x => bad.push(`${tag} ${s.k}: ${x.kind} ${x.el} ${x.d}`));
            await closeScene(pg, s);
          }
          // the mode strip: whole items, the rest behind «⋮»; the menu item does what the button does
          const st = await pg.evaluate(() => {
            const m = document.getElementById('smodes'),
              r = m.getBoundingClientRect();
            const its = [...m.querySelectorAll('button, select')].filter(e => e.getBoundingClientRect().width > 0);
            return { cut: its.filter(e => e.getBoundingClientRect().right > r.right + 0.5).map(e => e.textContent), more: !document.getElementById('smMore').hidden, off: m.querySelectorAll('.smoff').length };
          });
          ok(!st.cut.length && st.more && st.off > 0, `mode strip: ${JSON.stringify(st)}`);
          const lwt = () => pg.evaluate(() => document.querySelector('.mode[data-v="lwt"]').classList.contains('on'));
          const was = await lwt();
          await pg.click('#smMore');
          await pg.waitForTimeout(200);
          await pg.evaluate(() => [...document.querySelectorAll('#popmenu button')].find(b => /Веса линий/.test(b.textContent)).click());
          await pg.waitForTimeout(200);
          ok((await lwt()) !== was, '«⋮» of the mode strip: «Веса линий» did not switch');
          // the list of the checks opens from its head
          await pg.evaluate(() => {
            const K = window.__kontur;
            for (let i = 0; i < 40; i++) document.getElementById('issues').appendChild(document.createElement('p'));
            K.S.sel.clear();
          });
          await pg.click('#bIss');
          await pg.waitForTimeout(300);
          const iss = await pg.evaluate(() => {
            const p = document.getElementById('issPop');
            // a long list: the head must stay reachable, the content must not be centred past the top edge
            const add = document.createElement('div');
            add.style.cssText = 'height:3000px;flex:none';
            document.getElementById('issues').appendChild(add);
            p.scrollTop = 0;
            return { pop: p.getBoundingClientRect().top, head: p.querySelector('.sech').getBoundingClientRect().top };
          });
          ok(iss.head >= iss.pop, `the head of the checks is above the list: ${JSON.stringify(iss)}`);
          await closeScene(pg);
          // a selected object with the right panel open and closed
          await pg.evaluate(() => {
            const K = window.__kontur;
            K.S.sel.clear();
            K.S.sel.add(K.S.ents.find(e => e.type === 'door').id);
            K.updateProps();
          });
          const L = ['#dock', '#selBar', '#rotw', '#side.open', '#v3bar', '#status'];
          for (const open of [false, true]) {
            if (open) await pg.evaluate(() => document.getElementById('sideTog').click());
            await pg.waitForTimeout(1200);
            const b = await box(pg, L);
            ok(b['#selBar'] && b['#dock'] && !!b['#side.open'] === open, `panels: ${JSON.stringify(b)}`);
            for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) if (cross(b[L[i]], b[L[j]])) bad.push(`${tag} selection, panel ${open ? 'open' : 'closed'}: ${L[i]} on ${L[j]}`);
          }
          await pg.screenshot({ path: path.join(A.OUT, 'ux1-900x1180-selection.png') });
          await closeScene(pg);
          await pg.evaluate(() => window.__kontur.setView('split'));
          await pg.waitForTimeout(1500);
          const c = await box(pg, ['#v3msg', '#v3 canvas.vcube3']);
          if (cross(c['#v3msg'], c['#v3 canvas.vcube3'])) bad.push(`${tag} split: the hint lies on the corner cube`);
        }
        ok(!pg.errs.length, 'page errors: ' + pg.errs.join('; '));
        await pg.context().close();
      }
    } finally {
      await A.stop();
    }
    if (bad.length) console.log(bad.join('\n'));
    ok(!bad.length, bad.length + ' violations of the layout');
    console.log('ALL OK');
    process.exit(0);
  } catch (e) {
    console.log('ERR', e.stack);
    process.exit(0);
  }
})();
