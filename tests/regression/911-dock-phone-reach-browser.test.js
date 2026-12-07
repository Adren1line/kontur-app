// A phone and a small tablet (360×740, 400×800, 768×1024): every tool of the palette and of the bottom panel can be reached.
// The palette strip (phone) or column (tablet) scrolls until its last tool lies inside it and is not covered by anything;
// the same for the common tools of the bottom panel, collapsed and expanded; the panel stays inside the window; the collapsed
// panel keeps its buttons in one line. Pictures: tests/out/ub1-reach-<size>-<state>.png.
(async () => {
  try {
    const path = require('path');
    const A = require(path.join(__dirname, '..', '..', 'tests', 'browser', 'ui-audit.js'));
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await A.start();
    try {
      for (const [w, h] of [[360, 740], [400, 800], [768, 1024]]) {
        const pg = await A.open(w, h, { touch: true, fullDock: true });
        for (const st of ['collapsed', 'expanded']) {
          const tag = `${w}x${h} ${st}`;
          const isCol = await pg.evaluate(() => document.getElementById('dock').classList.contains('collapsed'));
          if ((st === 'collapsed') !== isCol) {
            await pg.click('#dockTog');
            await pg.waitForTimeout(400);
          }
          const r = await pg.evaluate(() => {
            const vw = innerWidth, vh = innerHeight;
            const dock = document.getElementById('dock').getBoundingClientRect();
            const phone = document.documentElement.dataset.form === 'phone';
            const hit = e => {
              const b = e.getBoundingClientRect();
              const top = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
              return !!top && (top === e || e.contains(top));
            };
            // the common tools
            const st = document.getElementById('sceneTools');
            st.scrollLeft = 99999;
            const lastS = [...st.querySelectorAll('.tool')].pop();
            const sb = st.getBoundingClientRect(), lb = lastS.getBoundingClientRect();
            const user = e => /(auto|scroll)/.test(getComputedStyle(e).overflowX);
            const scene = { user: user(st), inside: lb.right <= sb.right + 1 && lb.left >= sb.left - 1, hit: hit(lastS), over: st.scrollWidth > st.clientWidth };
            // the palette
            const tools = document.getElementById('tools');
            const tm = tools.querySelector('.tmain');
            const sc = phone ? tools : tm;
            sc.scrollLeft = 99999;
            sc.scrollTop = 99999;
            const all = [...tools.querySelectorAll('.tool')].filter(e => e.getBoundingClientRect().width > 0);
            const lastT = all[all.length - 1];
            const tb = tools.getBoundingClientRect(), pb = lastT.getBoundingClientRect();
            const pal = { user: phone ? user(sc) : /(auto|scroll)/.test(getComputedStyle(sc).overflowY), n: all.length, phone, inside: pb.right <= tb.right + 1 && pb.left >= tb.left - 1 && pb.bottom <= tb.bottom + 1 && pb.top >= tb.top - 1, hit: hit(lastT), onscreen: pb.right <= vw + 1 && pb.bottom <= vh + 1 };
            const ids = ['dockTog', 'dockCur', 'dockKb', 'dockMore'];
            const line = document.getElementById('dock').classList.contains('collapsed') ? ids.map(id => { const q = document.getElementById(id).getBoundingClientRect(); return { id, w: q.width, c: q.top + q.height / 2 }; }) : [];
            return { dockIn: dock.left >= -0.5 && dock.right <= vw + 0.5 && dock.bottom <= vh + 0.5 && dock.top >= 0, dock: [dock.left, dock.right, dock.bottom], scene, pal, line };
          });
          console.log(tag, JSON.stringify({ scene: r.scene, pal: r.pal }));
          ok(r.dockIn, tag + ': the bottom panel is outside the window ' + JSON.stringify(r.dock));
          ok(r.scene.user && r.scene.inside && r.scene.hit, tag + ': the last common tool is not reachable ' + JSON.stringify(r.scene));
          ok(r.pal.user && r.pal.n > 3 && r.pal.inside && r.pal.hit && r.pal.onscreen, tag + ': the last palette tool is not reachable ' + JSON.stringify(r.pal));
          if (st === 'collapsed') {
            ok(r.line.every(x => x.w > 0) && r.line.every(x => Math.abs(x.c - r.line[0].c) <= 1.5), tag + ': buttons are not in one line ' + JSON.stringify(r.line));
          }
          await pg.evaluate(() => { document.getElementById('sceneTools').scrollLeft = 0; });
          await pg.screenshot({ path: path.join(A.OUT, `ub1-reach-${w}x${h}-${st}.png`) });
        }
        ok(pg.errs.length === 0, 'page errors ' + pg.errs.join(' | '));
        await pg.context().close();
      }
    } finally {
      await A.stop();
    }
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
})();
