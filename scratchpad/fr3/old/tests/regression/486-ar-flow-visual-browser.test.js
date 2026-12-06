// The look of the flow in AR: water is a cloud of light particles with bands of light running inside (colour of the system, speed from the design flow of the program), a cable has
// running amber pulses (brightness from the load of the group); the card of the selected piece has only the numbers the program counts (pipe: Ø, material,
// design flow and velocity; cable: mark, cross-section, voltage, load, group, breaker; nothing else); three viewing modes «Обзор» / «Работа системы» /
// «Инженерный» replace the old «Течение» button (the animation stands in «Обзор», the data tags come in «Инженерный»); a line without a source gets a red
// mark with the warning icon and its text in the card; everything is released on the exit. Phone 390×844 and a tablet, the dark and the light theme.
// Pictures: tests/out/ar2-*.png.
// @timeout 900
(async () => {
  let cur = null;
  try {
    let H;
    try {
      H = require('./ar-browser.js');
    } catch (e) {
      H = require('../ar-browser.js');
    }
    const path = require('path');
    const ok = (c, m) => { if (!c) throw new Error(m); if (process.env.AR_DEBUG) console.log('ok', m); };
    const SETUP = () => {
      const K = window.__kontur;
      K.sample('villa');
      for (const [n, x, y] of [['A', 1000, 1000], ['B', 3000, 1000], ['C', 1000, 3000]]) K.addEnt({ type: 'arpt', n, p: K.P(x, y), layer: 'Аннотации' });
    };
    // luminance of a css colour string "rgb(a)(r, g, b[, a])"
    const lum = c => { const m = c.match(/[\d.]+/g).map(Number); if (/^color\(/.test(c)) for (let i = 0; i < 3; i++) m[i] *= 255; const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); };
    for (const dev of [{ n: 'phone', viewport: { width: 390, height: 844 } }, { n: 'tablet', viewport: { width: 820, height: 1180 } }]) {
      for (const theme of ['dark', 'light']) {
        const t = await H.open({ viewport: dev.viewport, sample: 'villa' });
        cur = t;
        const { pg } = t;
        await pg.addInitScript(th => localStorage.setItem('kontur.ui', JSON.stringify({ theme: th, skin31: 1, skin30: 1 })), theme);
        await pg.reload();
        await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
        await pg.evaluate(SETUP);
        const tag = `${dev.n}-${theme}`;
        // the mode switches are checked once (phone, dark); the other sessions check the look: the card, the pictures, the fault, the exit
        const deep = dev.n === 'phone' && theme === 'dark';
        const shot = n => pg.screenshot({ path: path.join(H.OUT, `ar2-${tag}-${n}.png`) });
        await H.enter(pg);
        const vp = await pg.evaluate(() => [innerWidth, innerHeight]);
        if (dev.n === 'phone') ok(vp[0] === 390 && vp[1] === 844, 'the phone is 390×844: ' + vp);
        // a view of a path from the side at the distance `dist` mm, a little above
        const frame = async (dist, up) => {
          const A = await pg.evaluate(([dist, up]) => {
            const P = window.__kontur.flowFxState.path;
            let best = null, bl = 0;
            for (const r of P.runs) for (let i = 0; i + 1 < r.pts.length; i++) { const a = r.pts[i], b = r.pts[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > bl && Math.abs(b[2] - a[2]) < 50) { bl = l; best = [a, b]; } }
            const [a, b] = best, mid = a.map((v, i) => (v + b[i]) / 2), L = bl || 1, nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L;
            const w = p => [p[0] / 1000, p[2] / 1000, -p[1] / 1000];
            return { tgt: w(mid), cam: w([mid[0] + nx * dist, mid[1] + ny * dist, mid[2] + up]) };
          }, [dist, up]);
          await H.aim(pg, A.tgt, A.cam);
          await pg.waitForTimeout(900);
        };
        // the crosshair search is off while a panel is open: the card then shows the selected piece (the test keeps it so, the crosshair may meet a wall)
        const sel = async id => { await pg.evaluate(id => { const K = window.__kontur; K.selectAndShow(id); K.arState().panel = 'hold'; K.arState().focusT = 0; }, id); await pg.waitForTimeout(700); };
        // 1) the bar: three modes, «Работа системы» is on, the old single «Течение» button of the bar is gone
        const bar = await pg.evaluate(() => [...document.querySelectorAll('.arbar .arseg [data-fm]')].map(b => [b.dataset.fm, b.textContent.trim(), b.classList.contains('on')]));
        ok(JSON.stringify(bar.map(x => x.slice(0, 2))) === JSON.stringify([['view', 'Обзор'], ['run', 'Работа системы'], ['eng', 'Инженерный']]) && bar[1][2], 'three modes in the bar, the system runs: ' + JSON.stringify(bar));
        ok(await pg.evaluate(() => !document.querySelector('.arbar > [data-ar="flow"]')), 'no separate «Течение» button in the bar');
        // 2) water: a glass pipe (shader material, shared time), the speed follows the design flow of the program
        const pid = await pg.evaluate(() => window.__kontur.S.ents.find(e => e.type === 'pipe' && e.sys === 'hvs').id);
        await sel(pid);
        const W = await pg.evaluate(() => {
          const K = window.__kontur, F = K.flowFxState, line = F.group.children[0], m = line.material, u = m.uniforms;
          return { shader: !!m.isShaderMaterial, kind: F.path.kind, act: F.path.act, q: F.path.load && F.path.load.q, speed: (u.uSpd.value * 1600) / 450, points: !!F.group.children[0].isPoints, col: '#' + u.uCol.value.getHexString(), sys: F.path.col, t: u.uTime.value, markers: K.flowFxParticles(), blending: m.blending, dw: m.depthWrite };
        });
        ok(W.shader && W.points && W.kind === 'water' && W.markers > 50, 'the water path is a cloud of particles: ' + JSON.stringify(W));
        ok(typeof W.q === 'number' && W.q > 0 && W.act >= 0.15 && W.act <= 1, 'the load comes from the hydraulics of the program: ' + JSON.stringify([W.q, W.act]));
        ok(Math.abs(W.speed - Math.round((0.55 + 1.2 * W.act) * 4) / 4) < 1e-6, 'the speed follows the load: ' + W.speed);
        ok(W.col === W.sys.toLowerCase(), 'the colour is the one of the system: ' + W.col + ' / ' + W.sys);
        ok(W.blending === 5 && !W.dw, 'glow without a pass over the frame: custom blending, no depth write');
        await frame(1500, 450);
        const t1 = await pg.evaluate(() => window.__kontur.flowFxState.group.children[0].material.uniforms.uTime.value);
        await pg.waitForTimeout(400);
        const t2 = await pg.evaluate(() => window.__kontur.flowFxState.group.children[0].material.uniforms.uTime.value);
        ok(t2 > t1, 'the flow runs by the uniform of time, not by new meshes: ' + [t1, t2]);
        // the card of the pipe: only the numbers the program counts
        await pg.evaluate(() => (window.__kontur.arState().focusT = 0));
        await pg.waitForFunction(() => document.querySelector('.arhover .arh-grid'), null, { timeout: 8000 });
        const card = await pg.evaluate(() => ({ cells: [...document.querySelectorAll('.arhover .arh-cell')].map(c => [c.querySelector('i').textContent, c.querySelector('b').textContent]), text: document.querySelector('.arhover').innerText }));
        const names = card.cells.map(c => c[0]);
        ok(names.includes('Ø') && names.includes('Материал') && names.includes('Расход (расч.)') && names.includes('Скорость'), 'the card has Ø, material, flow, velocity: ' + names);
        ok(!/Давление|Температура/i.test(card.text), 'no pressure / temperature that the program does not count: ' + card.text);
        ok(/^\d+ мм$/.test(card.cells[0][1]) && /^\d+,\d\d л\/с$/.test(card.cells.find(c => c[0] === 'Расход (расч.)')[1]), 'the numbers are formatted: ' + JSON.stringify(card.cells));
        const cs = await pg.evaluate(() => { const h = document.querySelector('.arhover'), s = getComputedStyle(h), r = h.getBoundingClientRect(); return { bg: s.backgroundColor, fg: s.color, r: [r.x, r.y, r.right, r.bottom], vw: innerWidth, vh: innerHeight, bar: document.querySelector('.arbar').getBoundingClientRect().bottom }; });
        ok(Math.abs(lum(cs.bg) - lum(cs.fg)) > 0.35, `the card is readable in the ${theme} theme: ${cs.bg} / ${cs.fg}`);
        ok(theme === 'dark' ? lum(cs.bg) < 0.2 : lum(cs.bg) > 0.5, `the glass follows the theme: ${cs.bg}`);
        ok(cs.r[0] >= 0 && cs.r[2] <= cs.vw && cs.r[3] <= cs.vh && cs.r[1] > cs.bar, 'the card is on the screen, clear of the bar: ' + JSON.stringify(cs));
        await shot('water-run');
        // 3, 4) the viewing modes
        if (deep) {
          // 3) «Обзор»: the animation stands, the path stays lit; «Работа системы» (the old toggle) brings it back
          await H.click(pg, '[data-fm="view"]');
          await pg.waitForTimeout(300);
          const v1 = await pg.evaluate(() => { const F = window.__kontur.flowFxState; return { mode: F.mode, anim: F.anim, path: !!F.path, t: F.group.children[0].material.uniforms.uTime.value, on: document.querySelector('.arseg .on').dataset.fm }; });
          await pg.waitForTimeout(500);
          const v2 = await pg.evaluate(() => window.__kontur.flowFxState.group.children[0].material.uniforms.uTime.value);
          ok(v1.mode === 'view' && !v1.anim && v1.path && v1.on === 'view' && v1.t === v2, 'overview: nothing moves, the path stays: ' + JSON.stringify(v1));
          const rowsView = await pg.evaluate(() => document.querySelectorAll('.arhover .arh-cell').length);
          await shot('water-view');
          await H.click(pg, '[data-ar="flow"]');
          ok(await pg.evaluate(() => window.__kontur.flowFxState.mode === 'run' && window.__kontur.flowFxState.anim), '«Работа системы» runs it again');
          // 4) «Инженерный»: the data tags of the pieces on the path, more data in the card
          const lab0 = await pg.evaluate(() => window.__kontur.flowFxState.labels.length);
          await H.click(pg, '[data-fm="eng"]');
          await pg.waitForFunction(n => document.querySelectorAll('.arhover .arh-cell').length > n, rowsView, { timeout: 8000 });
          const eng = await pg.evaluate(() => { const F = window.__kontur.flowFxState; return { mode: F.mode, anim: F.anim, labels: F.labels.length, small: F.labels.filter(l => l.userData.size[0] < 800).length, cells: document.querySelectorAll('.arhover .arh-cell').length }; });
          ok(eng.mode === 'eng' && eng.anim && eng.small > 0 && eng.labels > lab0, 'engineering: the data tags of the pieces: ' + JSON.stringify(eng) + ' vs ' + lab0);
          ok(eng.cells > rowsView, `the card has more data than in the overview: ${eng.cells} > ${rowsView}`);
          await frame(1800, 600);
          await shot('water-eng');
          await H.click(pg, '[data-fm="run"]');
        }
        // 5) the cable: pulses, brightness and speed from the load, the card of the cable
        const wid = await pg.evaluate(() => window.__kontur.S.ents.find(e => e.type === 'wire' && e.group === 1).id);
        await sel(wid);
        const E = await pg.evaluate(() => {
          const K = window.__kontur, F = K.flowFxState, P = F.path, u = F.group.children[0].material.uniforms;
          return { kind: P.kind, load: P.load, act: P.act, inten: u.uGain.value * u.uAR.value, brk: (K.S.elec.groups.find(g => g.n === 1) || {}).brk, cable: K.S.ents.find(e => e.id === K.S.ents.find(x => x.id === [...K.S.sel][0]).id).cable };
        });
        ok(E.kind === 'power' && E.load && E.load.w > 0 && Math.abs(E.load.a - E.load.w / 230) < 1e-9, 'the load of the group is P / 230 of the panel checks: ' + JSON.stringify(E));
        ok(Math.abs(E.inten - (0.65 + 0.6 * E.act) * 2.0) < 1e-6, 'the brightness follows the load: ' + E.inten);
        await frame(1500, 500);
        await pg.evaluate(() => (window.__kontur.arState().focusT = 0));
        await pg.waitForFunction(() => /Сечение/.test((document.querySelector('.arhover') || {}).innerText || ''), null, { timeout: 8000 });
        const cells = () => pg.evaluate(() => [...document.querySelectorAll('.arhover .arh-cell')].map(c => [c.querySelector('i').textContent, c.querySelector('b').textContent]));
        const wr = await cells();
        ok(['Кабель', 'Сечение', 'Напряжение', 'Нагрузка'].every(n => wr.some(c => c[0] === n)), 'the card of the cable (work): ' + JSON.stringify(wr));
        await shot('wire-run');
        await H.click(pg, '[data-fm="eng"]');
        await pg.waitForFunction(n => document.querySelectorAll('.arhover .arh-cell').length > n, wr.length, { timeout: 15000 });
        const wc = await cells();
        ok(['Кабель', 'Сечение', 'Напряжение', 'Нагрузка', 'Группа', 'Автомат'].every(n => wc.some(c => c[0] === n)), 'the card of the cable (engineering): ' + JSON.stringify(wc));
        ok(wc.find(c => c[0] === 'Кабель')[1] === E.cable && /^\d+ Вт · \d+,\d А$/.test(wc.find(c => c[0] === 'Нагрузка')[1]), 'mark and load are the program\'s: ' + JSON.stringify(wc));
        await frame(2200, 800);
        await shot('wire-eng');
        await H.click(pg, '[data-fm="run"]');
        // 6) a fault: a cable cut from the panel gets a red mark and its text in the card
        const lone = await pg.evaluate(() => {
          const K = window.__kontur, A = K.arState();
          let x = Math.round(A.pos[0] * 1000) + 600, y = Math.round(-A.pos[2] * 1000) - 2200;
          // a place clear of every other line (the camera stands where the path under test is, and the drawn axis moves it)
          const near = () => K.S.ents.some(w => w.type === 'wire' && w.pts.some(q => Math.abs(q.y - y) < 1500 && q.x > x - 1500 && q.x < x + 3000));
          for (let i = 0; i < 12 && near(); i++) y -= 1500;
          const e = K.addEnt({ type: 'wire', pts: [{ x, y }, { x: x + 1500, y }], group: 1, cable: 'ВВГнг 3×1,5', method: 'wall', z: 1200, from: null, to: null, layer: 'Электрика' });
          K.S.sel = new Set([e.id]);
          K.flowFxSync();
          return e.id;
        });
        await pg.waitForFunction(() => window.__kontur.flowFxState.marks.length > 0, null, { timeout: 8000 });
        const fm = await pg.evaluate(() => { const F = window.__kontur.flowFxState; return { marks: F.marks.length, texts: F.marks.map(m => m.userData.msg), inRoot: F.fgroup && F.fgroup.parent === window.__kontur.V3.root, lite: F.group.children.every(c => c.userData.fx) }; });
        ok(fm.marks >= 1 && fm.inRoot && fm.texts.some(x => /Щит не найден/.test(x)), 'a red mark at the line with no panel: ' + JSON.stringify(fm));
        await pg.evaluate(() => (window.__kontur.arState().focusT = 0));
        await pg.waitForFunction(() => document.querySelector('.arhover .arh-fault'), null, { timeout: 8000 });
        ok(await pg.evaluate(() => /Щит не найден/.test(document.querySelector('.arhover .arh-fault').innerText)), 'the card says what is wrong');
        const sel2 = await pg.evaluate(() => { const K = window.__kontur, P = K.flowFxState.path; const p = P.runs[0].pts[0]; return [p[0] / 1000, p[2] / 1000, -p[1] / 1000]; });
        await H.aim(pg, sel2, [sel2[0] + 0.4, sel2[1] + 0.5, sel2[2] + 1.6]);
        await pg.waitForTimeout(800);
        await shot('fault');
        // the engineering mode writes the text of the fault on the mark
        await H.click(pg, '[data-fm="eng"]');
        await pg.waitForTimeout(500);
        ok(await pg.evaluate(() => window.__kontur.flowFxState.mlabels.length > 0), 'the text of the fault on the mark in the engineering mode');
        await shot('fault-eng');
        // the faults do not depend on the animation: «Обзор» keeps the marks
        await H.click(pg, '[data-fm="view"]');
        await pg.waitForTimeout(300);
        ok(await pg.evaluate(() => window.__kontur.flowFxState.marks.length > 0), 'the marks stay in the overview mode');
        await H.click(pg, '[data-fm="run"]');
        await pg.evaluate(() => { const K = window.__kontur; K.arState().panel = null; K.S.sel = new Set(); K.flowFxSync(); });
        // 7) the exit releases everything: the effect group, the marks, the materials
        const before = await pg.evaluate(() => { const r = window.__kontur.arState().r; return r ? r.info.memory.textures : -1; });
        await H.click(pg, '[data-ar="exit"]');
        await pg.waitForTimeout(500);
        const gone = await pg.evaluate(() => { const K = window.__kontur, F = K.flowFxState; let fx = 0; K.V3.root.children.forEach(c => { if (c.userData && c.userData.fx) fx++; }); return { ext: F.external, fgroup: !!F.fgroup, marks: F.marks.length, mlabels: F.mlabels.length, fx, ov: F.overview }; });
        ok(!gone.ext && !gone.fgroup && gone.marks === 0 && gone.mlabels === 0 && !gone.ov && gone.fx === 0, 'AR left: marks and overview gone: ' + JSON.stringify(gone));
        ok(before >= 0, 'textures counted');
        ok(!t.errs.length, 'no page errors: ' + t.errs.join('|'));
        await t.close();
      }
    }
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
    if (cur) await cur.close().catch(() => {});
    process.exit(1);
  }
})();
