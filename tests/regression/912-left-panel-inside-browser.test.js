// The left palette of the sections («Сантехника», «Черчение», «Виды», «Листы», …) stays inside the main left block (#tools): no
// tool or caption leaves it by width, and when the window is too low (1440×700, 1280×600, 1024×600) every tool can be scrolled
// into the block by height (the block scrolls inside itself). The section list opened by the plaque lies inside the window and
// scrolls when it is taller than the free place. Pictures: tests/out/ub1-left-<size>-<section>.png.
// @timeout 300
(async () => {
  try {
    const path = require('path');
    const A = require(path.join(__dirname, '..', '..', 'tests', 'browser', 'ui-audit.js'));
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await A.start();
    try {
      for (const [w, h, touch] of [[1440, 700, 0], [1280, 600, 0], [1024, 600, 1], [400, 800, 1]]) {
        const pg = await A.open(w, h, { touch: !!touch });
        for (const ws of ['draft', 'arch', 'gkl', 'int', 'elec', 'plumb', 'hvac', 'views', 'proj']) {
          const tag = `${w}x${h} ${ws}`;
          await pg.evaluate(id => window.__kontur.setWS(id), ws);
          await pg.waitForTimeout(250);
          const r = await pg.evaluate(() => {
            const tools = document.getElementById('tools');
            const tb = tools.getBoundingClientRect();
            const phone = document.documentElement.dataset.form === 'phone';
            const els = [...tools.querySelectorAll('.tool, .tcap')].filter(e => e.getBoundingClientRect().width > 0);
            const bad = [];
            for (const e of els) {
              e.scrollIntoView({ block: 'nearest', inline: 'nearest' });
              const b = e.getBoundingClientRect();
              if (b.left < tb.left - 1 || b.right > tb.right + 1 || b.top < tb.top - 1 || b.bottom > tb.bottom + 1) bad.push((e.title || e.textContent).trim().slice(0, 18) + ' ' + [b.left, b.top, b.right, b.bottom].map(Math.round));
            }
            return { n: els.length, bad, tb: [tb.left, tb.top, tb.right, tb.bottom].map(Math.round), phone };
          });
          ok(r.n > 0, tag + ': no tools');
          ok(r.bad.length === 0, `${tag}: tools leave the left block ${JSON.stringify(r.tb)}: ${r.bad.slice(0, 5).join(' | ')}`);
          if (ws === 'plumb') await pg.screenshot({ path: path.join(A.OUT, `ub1-left-${w}x${h}-${ws}.png`) });
          // the list of sections
          await pg.evaluate(() => { document.getElementById('tools').querySelectorAll('*').forEach(e => { e.scrollTop = 0; e.scrollLeft = 0; }); });
          await pg.click('#wsBtn');
          await pg.waitForTimeout(200);
          const m = await pg.evaluate(() => {
            const e = document.getElementById('wsmenu');
            const b = e.getBoundingClientRect();
            const tl = document.getElementById('tools').getBoundingClientRect(), pq = document.getElementById('wsBtn'), pb = pq.getBoundingClientRect();
            return { phone: document.documentElement.dataset.form === 'phone', tl: tl.left, tr: tl.right, tbm: tl.bottom, pl: pb.left, pr: pb.right, pcut: pq.scrollWidth > pq.clientWidth + 1, hidden: e.hidden, l: b.left, t: b.top, r: b.right, b: b.bottom, sh: e.scrollHeight, ch: e.clientHeight, oy: getComputedStyle(e).overflowY, vw: innerWidth, vh: innerHeight };
          });
          if (!m.phone) {
            ok(m.l >= m.tl - 1 && m.r <= m.tr + 1 && m.b <= m.tbm + 1, `${tag}: the section list leaves the left block ${JSON.stringify(m)}`);
            ok(m.pr <= m.tr + 1 && m.pl >= m.tl - 1 && !m.pcut, `${tag}: the section plaque leaves the left block or is cut ${JSON.stringify(m)}`);
          }
          ok(!m.hidden && m.l >= -0.5 && m.t >= -0.5 && m.r <= m.vw + 0.5 && m.b <= m.vh + 0.5, `${tag}: the section list leaves the window ${JSON.stringify(m)}`);
          ok(m.sh <= m.ch + 1 || /(auto|scroll)/.test(m.oy), `${tag}: the section list is cut and does not scroll ${JSON.stringify(m)}`);
          if (ws === 'plumb' || ws === 'draft') await pg.screenshot({ path: path.join(A.OUT, `ub1-left-${w}x${h}-${ws}-menu.png`) });
          await pg.keyboard.press('Escape');
          await pg.evaluate(() => { const e = document.getElementById('wsmenu'); if (e) e.hidden = true; });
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
