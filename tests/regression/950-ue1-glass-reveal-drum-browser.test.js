// ue1 in a real browser (playwright): material and movement of the frame (docs/UI-LAYOUT.md, «Движение и материал»).
//  1. glass: the panels that float over the drawing have a translucent fill and backdrop-filter (the tall right panel blurs at rest and not while the field moves, html.k-busy), with a fallback under @supports; the text keeps 4.5:1
//     over the worst field (black and white) under the fill;
//  2. circular reveal: the menu of the burger and the right panel grow as a clip-path circle from their button (a middle radius at the middle
//     of the animation, 300–380 ms), the panel ends whole with no clip-path and takes clicks; they close by the reverse shrink; with
//     prefers-reduced-motion there is no animation; on a phone the drawer of the burger is a circle too;
//  3. highlight: a hover on a button of the palette fills it with the accent pill (the shared pill of the group, 160–220 ms to glide) and shows the caption plaque, the system title is not shown at the same time;
//  4. drum (phone): the tool in the middle of the common tools is bigger and brighter than the ones at the edge, after a scroll to the end the last tool is in
//     the middle, a tap on a tool off the middle starts its command, the touch area keeps ≥ --tap.
// Pictures: tests/out/ue1-950-*.png. No page errors.
// @timeout 300
(async () => {
  try {
    const path = require('path');
    const A = require(path.join(__dirname, '..', '..', 'tests', 'browser', 'ui-audit.js'));
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const shot = (pg, n, o) => pg.screenshot(Object.assign({ path: path.join(A.OUT, 'ue1-950-' + n + '.png') }, o || {}));
    const circle = c => {
      const m = /^circle\(([\d.]+)px at ([\d.-]+)px ([\d.-]+)px\)$/.exec(c || '');
      return m ? { r: +m[1], x: +m[2], y: +m[3] } : null;
    };
    await A.start();
    try {
      // ---------- 1. glass ----------
      const pg = await A.open(1440, 900);
      const gl = await pg.evaluate(() => {
        const rgba = c => {
          const m = /color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?\)/.exec(c);
          if (m) return [+m[1] * 255, +m[2] * 255, +m[3] * 255, m[4] == null ? 1 : +m[4]];
          const q = c.match(/[\d.]+/g).map(Number);
          return [q[0], q[1], q[2], q.length > 3 ? q[3] : 1];
        };
        const lum = ([r, g, b]) => {
          const f = v => ((v /= 255) <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
          return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
        };
        const cr = (a, b) => {
          const x = lum(a),
            y = lum(b);
          return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
        };
        const out = {};
        for (const id of ['#dock', '#v3bar', '#rotw', '#side', '#sideTog', '#wsPlaque .wsbtn']) {
          const e = document.querySelector(id),
            cs = getComputedStyle(e);
          const bg = rgba(cs.backgroundColor),
            fg = rgba(cs.color);
          const worst = [0, 255].map(f => cr(fg, bg.slice(0, 3).map(v => v * bg[3] + f * (1 - bg[3]))));
          out[id] = { bf: cs.backdropFilter || cs.webkitBackdropFilter, a: bg[3], worst: Math.min(...worst) };
        }
        let sup = false,
          fallback = false;
        const walk = rules => {
          for (const r of rules) {
            if (r.type === 12 && /backdrop-filter/.test(r.conditionText) && /blur/.test(r.cssText)) sup = true;
            if (r.cssRules) walk(r.cssRules);
          }
        };
        for (const sh of document.styleSheets) {
          try {
            walk(sh.cssRules);
          } catch (e) {}
        }
        // the fallback: the same elements have an opaque fill outside @supports (the rule of the frame)
        fallback = [...document.styleSheets].some(sh => {
          try {
            return [...sh.cssRules].some(r => r.selectorText && /#dock/.test(r.selectorText) && /var\(--dock\)/.test(r.style.background || r.style.backgroundColor));
          } catch (e) {
            return false;
          }
        });
        return { out, sup, fallback };
      });
      for (const [id, v] of Object.entries(gl.out)) {
        ok(/blur\(/.test(v.bf) && /saturate\(/.test(v.bf), id + ' has no backdrop-filter: ' + JSON.stringify(v));
        ok(v.a > 0.5 && v.a < 1, id + ' fill is not translucent: ' + JSON.stringify(v));
        ok(v.worst >= 4.5, id + ' text contrast over the worst field ' + v.worst.toFixed(2));
      }
      ok(gl.sup, 'no @supports (backdrop-filter) rule');
      ok(gl.fallback, 'no opaque fallback fill of the dock outside @supports');
      await shot(pg, 'glass-desk');
      // while the field is panned the right panel has no blur (the cost of the frame), at rest it has
      await pg.evaluate(() => document.documentElement.classList.add('k-busy'));
      ok(/none|^$/.test(await pg.evaluate(() => getComputedStyle(document.querySelector('#side')).backdropFilter)), '#side blurs the field while it moves');
      await pg.evaluate(() => document.documentElement.classList.remove('k-busy'));
      await pg.mouse.move(700, 400);
      await pg.mouse.down({ button: 'middle' });
      await pg.mouse.move(720, 410);
      ok(await pg.evaluate(() => document.documentElement.classList.contains('k-busy')), 'no k-busy class while panning');
      await pg.mouse.up({ button: 'middle' });
      await pg.waitForTimeout(500);
      ok(!(await pg.evaluate(() => document.documentElement.classList.contains('k-busy'))), 'k-busy stays after the pan');

      // ---------- 2. circular reveal: the menu of the burger ----------
      const revealOf = (sel, extra) =>
        pg.evaluate(
          ([sel, extra]) => {
            const e = document.querySelector(sel);
            const a = e.getAnimations().filter(x => x.effect && x.effect.getKeyframes().some(k => k.clipPath));
            if (!a.length) return null;
            a.forEach(x => {
              x.pause();
              x.currentTime = (x.effect.getTiming().duration * (extra && extra.at)) || 0;
            });
            const r = e.getBoundingClientRect(),
              cs = getComputedStyle(e);
            return { dur: a[0].effect.getTiming().duration, clip: cs.clipPath, left: r.left, top: r.top, w: r.width, h: r.height };
          },
          [sel, extra]
        );
      const finish = () => pg.evaluate(() => document.getAnimations().forEach(a => a.finish()));
      const bm = await pg.evaluate(() => {
        const r = document.querySelector('#bMenu').getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      });
      await pg.click('#bMenu');
      const m1 = await revealOf('#mbmenu', { at: 0.2 });
      ok(m1, 'the menu opens without the reveal');
      ok(m1.dur >= 300 && m1.dur <= 380, 'menu reveal duration ' + m1.dur);
      const c1 = circle(m1.clip);
      ok(c1 && c1.r > 0 && c1.r < Math.hypot(m1.w, m1.h) - 20, 'the menu is not a circle of a middle radius: ' + m1.clip);
      ok(Math.abs(c1.x + m1.left - bm.x) < 3 && Math.abs(c1.y + m1.top - bm.y) < 3, 'the circle does not grow from the burger: ' + m1.clip);
      await shot(pg, 'menu-mid', { clip: { x: 0, y: 0, width: 620, height: 900 } });
      await finish();
      await pg.waitForTimeout(150);
      const m2 = await pg.evaluate(() => {
        const e = document.querySelector('#mbmenu');
        const b = e.querySelector('button:not([disabled])');
        const r = b.getBoundingClientRect();
        const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return { clip: getComputedStyle(e).clipPath, hit: !!top && (top === b || b.contains(top)), burger: document.querySelector('#bMenu').classList.contains('open') };
      });
      ok(m2.clip === 'none' && m2.hit && m2.burger, 'the menu is not whole after the reveal: ' + JSON.stringify(m2));
      await shot(pg, 'menu-open');
      // closing: the reverse shrink (the middle radius), then hidden; the burger turns back at once
      await pg.click('#bMenu');
      const m3 = await revealOf('#mbmenu', { at: 0.5 });
      ok(m3 && circle(m3.clip) && circle(m3.clip).r > 0, 'the menu closes without the shrink: ' + JSON.stringify(m3));
      ok(!(await pg.evaluate(() => document.querySelector('#bMenu').classList.contains('open'))), 'the burger waits for the end of the shrink');
      await finish();
      await pg.waitForTimeout(150);
      ok(await pg.evaluate(() => document.querySelector('#mbmenu').hidden), 'the menu is not hidden after the shrink');

      // ---------- the right panel ----------
      const tg = await pg.evaluate(() => {
        const r = document.querySelector('#sideTog').getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      });
      await pg.click('#sideTog');
      const s1 = await revealOf('#side', { at: 0.25 });
      ok(s1 && s1.dur >= 300 && s1.dur <= 380, 'side reveal ' + JSON.stringify(s1));
      const cs1 = circle(s1.clip);
      ok(cs1 && cs1.r > 0 && cs1.r < Math.hypot(s1.w, s1.h) - 20, 'the panel is not a circle of a middle radius: ' + s1.clip);
      ok(Math.abs(cs1.x + s1.left - tg.x) < 30 && Math.abs(cs1.y + s1.top - tg.y) < 30, 'the circle does not grow from the panel button: ' + s1.clip + ' ' + JSON.stringify(tg));
      await shot(pg, 'side-mid');
      await finish();
      await pg.waitForTimeout(150);
      const s2 = await pg.evaluate(() => {
        const e = document.querySelector('#side');
        const sr = e.getBoundingClientRect();
        // some button that lies inside the visible part of the panel must be the target of a click at its centre
        const b = [...e.querySelectorAll('button')].find(x => {
          const r = x.getBoundingClientRect();
          return r.width > 10 && r.top > sr.top + 60 && r.bottom < sr.bottom - 10 && r.left > sr.left && r.right < sr.right;
        });
        const r = b.getBoundingClientRect();
        const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        const cs = getComputedStyle(e);
        return { clip: cs.clipPath, vis: cs.visibility, pe: cs.pointerEvents, hit: !!top && (top === b || b.contains(top)) };
      });
      ok(s2.clip === 'none' && s2.vis === 'visible' && s2.pe === 'auto' && s2.hit, 'the panel is not whole after the reveal: ' + JSON.stringify(s2));
      await shot(pg, 'side-open');
      await pg.click('#sideTog');
      const s3 = await revealOf('#side', { at: 0.5 });
      ok(s3 && circle(s3.clip), 'the panel closes without the shrink: ' + JSON.stringify(s3));
      ok((await pg.evaluate(() => getComputedStyle(document.querySelector('#side')).visibility)) === 'visible', 'the panel is hidden before the shrink is over');
      await finish();
      await pg.waitForTimeout(500);
      ok((await pg.evaluate(() => getComputedStyle(document.querySelector('#side')).visibility)) === 'hidden', 'the panel stays visible after the shrink');

      // ---------- 3. highlight and the caption plaque ----------
      const tool = await pg.$('#tools .tool');
      await tool.hover();
      await pg.waitForTimeout(350);
      const hv = await pg.evaluate(() => {
        const b = document.querySelector('#tools .tool'),
          cs = getComputedStyle(b),
          t = document.getElementById('ktip');
        const ds = cs.transitionDuration.split(',').map(x => parseFloat(x) * (/ms/.test(x) ? 1 : 1000));
        const pill = document.querySelector('#tools .k-pill');
        return { bg: pill ? getComputedStyle(pill).backgroundColor : cs.backgroundColor, pillOn: !!pill && pill.classList.contains('shown'), ds, title: b.getAttribute('title'), tip: t && !t.hidden ? t.textContent : '', tipOn: t && t.classList.contains('on') };
      });
      ok(hv.pillOn && /color\(srgb|rgba/.test(hv.bg) && !/rgba\(0, 0, 0, 0\)/.test(hv.bg), 'no highlight pill on hover: ' + JSON.stringify(hv));
      ok(hv.tip.length > 2 && hv.tipOn && hv.title == null, 'caption plaque: ' + JSON.stringify(hv));
      await shot(pg, 'hover');
      await pg.mouse.move(700, 500);
      await pg.waitForTimeout(250);
      ok((await pg.evaluate(() => document.querySelector('#tools .tool').getAttribute('title'))) != null, 'the title is not put back');
      ok(!pg.errs.length, 'page errors: ' + pg.errs.join(' | '));
      await pg.context().close();

      // ---------- no motion ----------
      const rd = await A.open(1440, 900, { reduced: true });
      await rd.click('#bMenu');
      await rd.waitForTimeout(30);
      ok((await rd.evaluate(() => document.querySelector('#mbmenu').getAnimations().length)) === 0 && !(await rd.evaluate(() => document.querySelector('#mbmenu').hidden)), 'reduced motion: the menu is animated');
      await rd.click('#bMenu');
      await rd.click('#sideTog');
      await rd.waitForTimeout(30);
      ok((await rd.evaluate(() => document.querySelector('#side').getAnimations().length)) === 0 && (await rd.evaluate(() => getComputedStyle(document.querySelector('#side')).visibility)) === 'visible', 'reduced motion: the panel is animated');
      await rd.click('#sideTog');
      await rd.waitForTimeout(30);
      ok((await rd.evaluate(() => getComputedStyle(document.querySelector('#side')).visibility)) === 'hidden', 'reduced motion: the panel closes slowly');
      await rd.context().close();

      // ---------- phone: the drawer and the drum ----------
      const ph = await A.open(400, 800, { touch: true, fullDock: true });
      await ph.click('#bMenu');
      const d1 = await ph.evaluate(() => {
        const e = document.querySelector('#mbar');
        const a = e.getAnimations().filter(x => x.effect && x.effect.getKeyframes().some(k => k.clipPath));
        if (!a.length) return null;
        a.forEach(x => {
          x.pause();
          x.currentTime = x.effect.getTiming().duration * 0.3;
        });
        return { clip: getComputedStyle(e).clipPath, dur: a[0].effect.getTiming().duration };
      });
      ok(d1 && circle(d1.clip) && d1.dur >= 300 && d1.dur <= 380, 'the drawer of the phone is not a circle: ' + JSON.stringify(d1));
      await ph.evaluate(() => document.getAnimations().forEach(a => a.finish()));
      await ph.waitForTimeout(100);
      await ph.click('#bMenu');
      await ph.evaluate(() => document.getAnimations().forEach(a => a.finish()));
      await ph.waitForTimeout(200);
      ok(!(await ph.evaluate(() => document.documentElement.classList.contains('mopen'))), 'the drawer does not close');
      // the drum
      const drum = () =>
        ph.evaluate(() => {
          const sc = document.querySelector('#sceneTools');
          const sr = sc.getBoundingClientRect();
          const mid = sr.left + sr.width / 2;
          const tools = [...sc.querySelectorAll('.tool')].map(t => {
            const r = t.getBoundingClientRect(),
              s = t.querySelector('svg');
            const m = new DOMMatrix(getComputedStyle(s).transform);
            return { c: t.dataset.c, d: Math.abs(r.left + r.width / 2 - mid), w: r.width, h: r.height, sc: m.a, op: +getComputedStyle(s).opacity, x: r.left + r.width / 2, y: r.top + r.height / 2 };
          });
          return { drum: document.querySelector('#toolsWrap').classList.contains('drum'), snap: getComputedStyle(sc).scrollSnapType, tools, left: sc.scrollLeft, max: sc.scrollWidth - sc.clientWidth, mid };
        });
      let dr = await drum();
      ok(dr.drum && /x/.test(dr.snap) && dr.tools.length >= 9, 'no drum on the phone: ' + JSON.stringify({ d: dr.drum, s: dr.snap, n: dr.tools.length }));
      const tap = parseFloat(await ph.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--tap'))) || 40;
      const near = a => a.slice().sort((p, q) => p.d - q.d);
      const edge0 = dr.tools.slice().sort((p, q) => q.d - p.d)[0];
      let cen = near(dr.tools)[0];
      ok(cen.d < 6, 'at the start the first tool is not in the middle: ' + cen.d);
      ok(cen.sc > edge0.sc + 0.3 && cen.op > edge0.op + 0.3, 'the middle tool is not bigger and brighter: ' + JSON.stringify([cen.sc, cen.op, edge0.sc, edge0.op]));
      ok(dr.tools.every(t => t.w >= tap - 0.5 && t.h >= tap - 0.5), 'the touch area is below --tap ' + tap + ': ' + JSON.stringify(dr.tools.map(t => [t.w, t.h])));
      await shot(ph, 'drum-start');
      await ph.evaluate(() => {
        const s = document.querySelector('#sceneTools');
        s.scrollLeft = (s.scrollWidth - s.clientWidth) / 2;
      });
      await ph.waitForTimeout(500);
      dr = await drum();
      await shot(ph, 'drum-mid');
      await ph.evaluate(() => {
        const s = document.querySelector('#sceneTools');
        s.scrollLeft = s.scrollWidth;
      });
      await ph.waitForTimeout(500);
      dr = await drum();
      cen = near(dr.tools)[0];
      ok(cen.c === dr.tools[dr.tools.length - 1].c && cen.d < 6, 'after the scroll to the end the last tool is not in the middle: ' + JSON.stringify(cen));
      await shot(ph, 'drum-end');
      // a tap on a tool off the middle starts its command at once
      const off = dr.tools.filter(t => t.d > 20 && t.d < 120 && t.x > 0 && t.x < 400)[0];
      ok(off, 'no visible tool beside the middle');
      const hist0 = await ph.evaluate(() => (document.querySelector('#hist') || {}).textContent || '');
      await ph.touchscreen.tap(off.x, off.y);
      await ph.waitForTimeout(300);
      const act = await ph.evaluate(() => {
        const b = document.querySelector('#sceneTools .tool.on');
        return { on: b && b.dataset.c, hist: ((document.querySelector('#hist') || {}).textContent || '') };
      });
      // the command of the tool is logged in the history (a tool that waits for objects has no «on» mark)
      ok(act.on === off.c || (act.hist.split('Команда:').length > hist0.split('Команда:').length), 'the tap on «' + off.c + '» did not start its command: ' + JSON.stringify(act));
      ok(!ph.errs.length, 'page errors: ' + ph.errs.join(' | '));
    } finally {
      await A.stop();
    }
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR ' + (e && e.stack ? e.stack : e));
    process.exit(1);
  }
})();
