// fk2, in a real browser (playwright): the tool «Копирование свойств». Spot → three spots (one click, then a box), spot → socket (refused with the message, nothing changes),
// dimension → dimension (the style), wall → wall (the type); one Ctrl+Z returns one application; the button of the «Модель» bar and the item of the «Изменить» menu.
// Pictures tests/out/fk2-*.png. @timeout 600
(async () => {
  try {
    const K = require('../fu2-kit.js');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    K.PRE = 'fk2';
    const H = await K.start();
    try {
      const pg = await H.open(1366, 800);
      await pg.evaluate(() => {
        const k = window.__kontur;
        k.S.ents.length = 0;
        k.setView('plan');
        k.setWS('elec');
        const P = k.P;
        const add = o => k.addEnt(o);
        const wt2 = k.S.wtypes.find(t => t.id !== k.S.wtypes[0].id);
        window.__ids = {
          src: add({ type: 'dev', kind: 'lspot', p: P(1000, 3000), rot: 0, z: 2300, group: 2, pw: 35, layer: 'Электрика' }).id,
          a: add({ type: 'dev', kind: 'lspot', p: P(2500, 3000), rot: 0, z: 2700, group: 1, pw: 10, layer: 'Освещение' }).id,
          b: add({ type: 'dev', kind: 'lspot', p: P(4000, 3000), rot: 0, z: 2700, group: 1, pw: 10, layer: 'Освещение' }).id,
          c: add({ type: 'dev', kind: 'lspot', p: P(4800, 3000), rot: 0, z: 2700, group: 1, pw: 10, layer: 'Освещение' }).id,
          sock: add({ type: 'dev', kind: 'sock1', p: P(6000, 3000), rot: 0, z: 300, group: 1, layer: 'Освещение' }).id,
          d1: add({ type: 'dim', kind: 'al', a: P(0, 0), b: P(3000, 0), loc: P(0, 600), layer: 'Размеры', ds: { end: 'tick', th: 5 } }).id,
          d2: add({ type: 'dim', kind: 'h', a: P(0, 1500), b: P(3000, 1500), loc: P(0, 2100), layer: 'Размеры' }).id,
          w1: add({ type: 'wall', a: P(0, 5000), b: P(3000, 5000), th: 200, h: 2700, z: 0, wt: wt2 ? wt2.id : k.S.wtypes[0].id, layer: 'Стены' }).id,
          w2: add({ type: 'wall', a: P(3500, 5000), b: P(6500, 5000), th: 200, h: 2700, z: 0, wt: k.S.wtypes[0].id, layer: 'Стены' }).id
        };
        k.S.sel.clear();
        k.dirty();
      });
      await pg.click('.tool[data-c="zoomext"]');
      await pg.waitForTimeout(600);
      const scr = id =>
        pg.evaluate(i => {
          const k = window.__kontur,
            e = k.byId(window.__ids[i]);
          const p = e.p || { x: (e.a.x + e.b.x) / 2, y: e.loc ? e.loc.y : (e.a.y + e.b.y) / 2 };
          const s = k.w2s(p),
            r = document.querySelector('#cv').getBoundingClientRect();
          return { x: r.left + s.x, y: r.top + s.y };
        }, id);
      const get = (id, f) => pg.evaluate(([i, f]) => new Function('e', 'return ' + f)(window.__kontur.byId(window.__ids[i])), [id, f]);
      const hist = () => pg.evaluate(() => document.querySelector('#hist').innerText);
      await H.shot(pg, 'before');
      ok(await pg.evaluate(() => !!document.querySelector('#sceneTools .tool[data-c="matchprop"]')), 'the button is in the «Модель» bar');
      ok(await pg.evaluate(() => JSON.stringify(window.__kontur.meta().MENUS).includes('Копировать свойства')), 'the item is in a menu');
      ok(await pg.evaluate(() => !!window.__kontur.meta().CMDS.matchprop && /КОПИРОВАТЬСВОЙСТВА/.test(window.__kontur.meta().CMDS.matchprop.t)), 'the command');

      // the source is the click on the first spot, after the button
      await pg.click('#sceneTools .tool[data-c="matchprop"]');
      ok(await pg.evaluate(() => window.__kontur.commandsState.cmd && window.__kontur.commandsState.cmd.name === 'matchprop'), 'the command started');
      let p = await scr('src');
      await pg.mouse.click(p.x, p.y);
      ok(await pg.evaluate(() => !!window.__kontur.commandsState.cmd.srcEnt()), 'the source is set');
      await pg.waitForTimeout(300);
      await H.shot(pg, 'source');
      // a click on a receiver
      p = await scr('a');
      await pg.mouse.click(p.x, p.y);
      ok((await get('a', 'e.pw')) === 35 && (await get('a', 'e.group')) === 2, 'receiver 1: power and group');
      ok((await get('a', 'e.layer')) === 'Электрика', 'receiver 1: layer');
      // a box over two spots (left → right: whole objects)
      const pb = await scr('b'),
        pc = await scr('c');
      await pg.mouse.move(pb.x - 30, pb.y - 40);
      await pg.mouse.down();
      await pg.mouse.move(pc.x + 30, pc.y + 40, { steps: 6 });
      await pg.mouse.up();
      ok((await get('b', 'e.pw')) === 35 && (await get('c', 'e.pw')) === 35, 'box: receivers 2 and 3');
      ok((await get('c', 'e.group')) === 2, 'box: group');
      await H.shot(pg, 'after-spots');
      // a socket: refused
      const before = await get('sock', 'JSON.stringify(e)');
      p = await scr('sock');
      await pg.mouse.click(p.x, p.y);
      ok((await get('sock', 'JSON.stringify(e)')) === before, 'the socket is untouched');
      const msg = await hist();
      ok(/другой вид объекта: .*источник — /.test(msg), 'the message: ' + msg);
      await H.shot(pg, 'refused');
      // one Ctrl+Z: the box (two spots) is returned in one step
      await pg.keyboard.press('Control+z');
      ok((await get('b', 'e.pw')) === 10 && (await get('c', 'e.pw')) === 10, 'one undo returns the whole box');
      ok((await get('a', 'e.pw')) === 35, 'the click before it stays');
      await pg.keyboard.press('Escape');
      ok(await pg.evaluate(() => !window.__kontur.commandsState.cmd), 'Esc ends the command');

      // dimension → dimension, wall → wall (from the command line, the selected object is the source)
      await pg.evaluate(() => {
        const k = window.__kontur;
        k.S.sel.clear();
        k.S.sel.add(window.__ids.d1);
        k.startCmd('matchprop');
      });
      p = await scr('d2');
      await pg.mouse.click(p.x, p.y + 0);
      const ds = await get('d2', 'JSON.stringify(e.ds || null)');
      ok(/"th":5/.test(ds) && /tick/.test(ds), 'the style of the dimension is copied: ' + ds);
      ok((await get('d2', 'e.kind')) === 'h', 'the dimension keeps its kind');
      await pg.keyboard.press('Escape');
      await pg.evaluate(() => {
        const k = window.__kontur;
        k.S.sel.clear();
        k.S.sel.add(window.__ids.w1);
        k.startCmd('matchprop');
      });
      p = await scr('w2');
      await pg.mouse.click(p.x, p.y);
      ok((await get('w2', 'e.wt')) === (await get('w1', 'e.wt')), 'the wall type is copied');
      ok((await get('w2', 'JSON.stringify([e.a,e.b])')) !== (await get('w1', 'JSON.stringify([e.a,e.b])')), 'the wall keeps its place');
      await H.shot(pg, 'wall-dim');
      await pg.keyboard.press('Escape');
      ok(!pg.__errs.length, 'page errors: ' + pg.__errs.join('; '));
    } finally {
      await H.close();
    }
    console.log('ALL OK');
  } catch (e) {
    console.log('FAIL', e.message);
  }
})();
