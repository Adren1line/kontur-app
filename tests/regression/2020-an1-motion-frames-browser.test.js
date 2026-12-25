// an1: the movements of the interface frame by frame, in a real browser (playwright). What is checked:
//  - the checks list keeps its height while it shrinks (its content used to go at once: 481 → 18 px);
//  - a second press on the way turns a list, the right panel and the bottom panel back from where they are, and they end at rest;
//  - the first frame never shows the whole panel (the backward fill), the last one jumps by no more than 2 px;
//  - what stands beside the right panel moves by transform only and the rotation widget aims at its place at the end;
//  - on a phone the sheet of properties stays in view while it slides away, its backdrop fades, the card «Вид» opens from its button;
//  - at the end no animation, no inline style and no mark is left; with reduced motion nothing moves.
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
      /** A press as the mouse does it (pointerdown and click in one turn: the time between them must not count). */
      const press = (pg, s) =>
        pg.evaluate(s => {
          const e = document.querySelector(s),
            r = e.getBoundingClientRect();
          const o = { bubbles: true, pointerType: 'mouse', clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
          e.dispatchEvent(new PointerEvent('pointerdown', o));
          e.click();
        }, s);
      /** Stops every running animation of the frame at the time t (ms; Infinity — the end) and reads the boxes of `sels`. */
      const at = (pg, t, sels) =>
        pg.evaluate(
          ([t, sels]) => {
            for (const a of document.getAnimations()) {
              const end = a.effect.getComputedTiming().endTime;
              if (!isFinite(end) || !(a.effect.target && a.effect.target.isConnected)) continue;
              a.pause();
              if (t == null) a.finish();
              else a.currentTime = Math.min(t, end - 0.01);
            }
            return sels.map(s => {
              const e = document.querySelector(s),
                r = e.getBoundingClientRect(),
                c = getComputedStyle(e);
              const m = /circle\((\S+?)px at/.exec(c.clipPath);
              return { x: r.left, y: r.top, w: r.width, h: r.height, r: m ? +m[1] : null, op: +c.opacity, vis: c.visibility === 'visible' && c.display !== 'none' && r.width > 0 };
            });
          },
          [t === Infinity ? null : t, sels]
        );
      /** The real end: the finish events run, then the state at rest. */
      const rest = async (pg, sels) => {
        await at(pg, Infinity, sels);
        await pg.waitForTimeout(150);
        return at(pg, Infinity, sels);
      };
      const len = (pg, sel) =>
        pg.evaluate(s => {
          const a = document.querySelector(s).getAnimations()[0];
          return a ? a.effect.getComputedTiming().endTime : 0;
        }, sel);
      const near = (a, b, d = 2) => ['x', 'y', 'w', 'h'].every(k => Math.abs(a[k] - b[k]) <= d);
      const J = JSON.stringify;

      const pg = await A.open(1440, 900);
      // ---------- a list ----------
      await press(pg, '#bIss');
      let [p] = await at(pg, -1, ['#issPop']);
      ok(p.r != null && p.r < 5, 'the first frame shows the whole list: ' + J(p));
      const [full] = await rest(pg, ['#issPop']);
      ok(full.r == null && full.h > 100, 'the list is not whole at rest: ' + J(full));
      await press(pg, '#bIss');
      [p] = await at(pg, 60, ['#issPop']);
      ok(near(p, full, 1) && p.r > 0, 'the list collapses while it shrinks: ' + J([full, p]));
      // turned back on the way: from the radius it has, not from the start
      await press(pg, '#bIss');
      const [t0] = await at(pg, 0, ['#issPop']);
      ok(Math.abs(t0.r - p.r) <= 2, 'the list does not turn back from its place: ' + J([p, t0]));
      await at(pg, 60, ['#issPop']);
      await press(pg, '#bIss');
      const [e0] = await rest(pg, ['#issPop']);
      ok(!e0.vis && (await pg.evaluate(() => document.querySelector('#issPop').hasAttribute('hidden') && document.querySelector('#secIss').hidden)), 'the list hangs after quick presses: ' + J(e0));

      // ---------- the right panel and what stands beside it ----------
      const S = ['#side', '#sideTog', '#rotw'];
      const s0 = await at(pg, 0, S);
      await press(pg, '#sideTog');
      const props = await pg.evaluate(() =>
        ['#sideTog', '#rotw'].map(s => document.querySelector(s).getAnimations().map(a => a.transitionProperty)).flat()
      );
      ok(props.includes('transform') && !props.some(x => /^(right|left|top|bottom)$/.test(x)), 'the neighbours move by layout: ' + props);
      const m1 = await at(pg, 120, S);
      const d1 = await len(pg, '#side');
      await at(pg, d1 - 16, S);
      const l1 = await at(pg, d1 - 16, S);
      const s1 = await rest(pg, S);
      ok(m1[0].r > 20 && m1[1].x < s0[1].x - 20 && m1[1].x > s1[1].x + 5, 'the middle of the opening: ' + J([s0, m1, s1]));
      ok(near(l1[1], s1[1]) && near(l1[2], s1[2]), 'a jump at the end of the opening: ' + J([l1, s1]));
      const dock = (await at(pg, 0, ['#dock']))[0];
      ok(s1[2].x + s1[2].w <= s1[0].x && (s1[2].y + s1[2].h <= dock.y || s1[2].x >= dock.x + dock.w), 'the widget is not at its free place: ' + J([s1, dock]));
      await pg.waitForTimeout(400); // the timer of the widget (150 ms) finds nothing to correct
      ok(near((await at(pg, 0, ['#rotw']))[0], s1[2], 0.5), 'the widget is corrected after the movement');
      await press(pg, '#sideTog');
      const c1 = (await at(pg, 100, S))[0];
      ok(c1.vis && c1.r > 0, 'the panel is out of sight while it closes: ' + J(c1));
      await press(pg, '#sideTog');
      const c2 = (await at(pg, 0, S))[0];
      ok(Math.abs(c2.r - c1.r) <= 2, 'the panel does not turn back from its place: ' + J([c1, c2]));
      await rest(pg, S);
      await press(pg, '#sideTog');
      const s2 = await rest(pg, S);
      ok(!s2[0].vis && near(s2[1], s0[1], 0.5) && near(s2[2], s0[2], 0.5), 'the frame does not return: ' + J([s0, s2]));

      // ---------- the bottom panel ----------
      const [k0] = await at(pg, 0, ['#dock']);
      await press(pg, '#dockTog');
      const [k1] = await at(pg, 80, ['#dock']);
      await press(pg, '#dockTog');
      const [k2] = await at(pg, 0, ['#dock']);
      ok(near(k1, k2), 'the bottom panel jumps at the second press: ' + J([k1, k2]));
      const dk = await len(pg, '#dock');
      const [k3] = await at(pg, dk - 16, ['#dock']);
      const [k4] = await rest(pg, ['#dock']);
      ok(near(k3, k4) && near(k4, k0, 0.5), 'the bottom panel jumps at the end: ' + J([k0, k3, k4]));
      // the history grows, the command row under it stays
      const R = ['#dock', '#cmdline .row'];
      const h0 = await at(pg, 0, R);
      await press(pg, '#histTog');
      const h1 = await at(pg, 80, R);
      const h2 = await at(pg, 264, R);
      const h3 = await rest(pg, R);
      ok(h1[0].h > h0[0].h + 5 && h1[0].h < h3[0].h - 5, 'the history does not grow smoothly: ' + J([h0[0], h1[0], h3[0]]));
      ok(near(h2[0], h3[0]) && [h1, h2, h3].every(q => near(q[1], h0[1], 1)), 'the command row moves or the history jumps at the end: ' + J([h0, h1, h2, h3]));
      await press(pg, '#histTog');
      await rest(pg, R);

      // ---------- nothing is left ----------
      const left = await pg.evaluate(() => ({
        dock: document.querySelector('#dock').getAttribute('style'),
        hist: document.querySelector('#hist').getAttribute('style'),
        rot: document.querySelector('#rotw').getAttribute('style'),
        side: document.querySelector('#side').getAttribute('style'),
        mb: [...document.querySelectorAll('*')].filter(e => e.__rv || e.__mb || e.__mbTo).length,
        cl: document.querySelectorAll('.rv-closing, .k-menu-up').length
      }));
      ok(!left.dock && !left.hist && !left.rot && !left.side && !left.mb && !left.cl, 'marks are left: ' + J(left));
      ok(!pg.errs.length, 'page errors: ' + pg.errs.join(' | '));
      await pg.context().close();

      // ---------- phone ----------
      const ph = await A.open(390, 844, { touch: true });
      const P = ['#side', '#sheetShade'];
      await press(ph, '#sideTog');
      const q1 = await at(ph, 80, P);
      const q2 = await rest(ph, P);
      ok(q1[0].y > q2[0].y + 20 && q1[1].op > 0 && q1[1].op < 1 && q2[1].op === 1, 'the sheet and its backdrop do not go together: ' + J([q1, q2]));
      await press(ph, '#sideHandle');
      const q3 = await at(ph, 80, P);
      ok(q3[0].vis && q3[1].vis && q3[0].y > q2[0].y + 20 && q3[0].y < 844 && q3[1].op < 1, 'the sheet vanishes when it is closed: ' + J(q3));
      const q4 = await rest(ph, P);
      ok(!q4[0].vis && !q4[1].vis, 'the sheet stays: ' + J(q4));
      await press(ph, '#fbpBtn');
      const [v1] = await at(ph, 60, ['#v3bar']);
      ok(v1.r > 40 && v1.h > 200, 'the card does not open from its button: ' + J(v1));
      await press(ph, '#fbpBtn');
      const [v2] = await at(ph, 0, ['#v3bar']);
      ok(Math.abs(v1.r - v2.r) <= 2, 'the card does not turn back: ' + J([v1, v2]));
      const [v3] = await rest(ph, ['#v3bar']);
      ok(v3.r == null && v3.h < 60, 'the card stays open: ' + J(v3));
      ok(!ph.errs.length, 'page errors (phone): ' + ph.errs.join(' | '));
      await ph.context().close();

      // ---------- no motion ----------
      for (const [w, h, touch, list] of [
        [1440, 900, false, ['#bIss', '#sideTog', '#dockTog', '#dockTog', '#histTog']],
        [390, 844, true, ['#sideTog', '#sideHandle', '#fbpBtn', '#bMenu']]
      ]) {
        const rd = await A.open(w, h, { touch, reduced: true });
        for (const s of list) {
          await press(rd, s);
          const n = await rd.evaluate(() =>
            document.getAnimations().filter(a => a.effect.getComputedTiming().endTime > 1 && isFinite(a.effect.getComputedTiming().endTime)).map(a => (a.effect.target.id || a.effect.target.className) + ':' + (a.transitionProperty || a.animationName || 'js'))
          );
          ok(!n.length, 'reduced motion, ' + s + ': ' + n);
        }
        await rd.context().close();
      }
    } finally {
      await A.stop();
    }
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR ' + (e && e.stack ? e.stack : e));
    process.exit(1);
  }
})();
