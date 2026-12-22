// aw1: арочное окно в отделке и на листе: ГКЛ-перегородка с каркасом по дуге, плитка и шпон вокруг арки, развёртка на листе с размерами (ширина, высота, до
// пяты, R), строка спецификации и ведомости, панель свойств на компьютере и телефоне (поля только нужные для формы, лист без прокрутки вбок).
// Снимки tests/out/aw1-*.png.
// @timeout 900
(async () => {
  let env, env2;
  const path = require('path'),
    fs = require('fs');
  const ok = (c, m) => {
    if (!c) throw new Error(m);
  };
  const setup = require(path.join(__dirname, '..', 'regression', '_fa4-setup.js'));
  const scene = pg =>
    pg.evaluate(() => {
      const K = window.__kontur,
        S = K.S;
      K.sample('villa');
      S.ents.length = 0;
      S.wtypes.push({ id: 'wt_aw1', kind: 'knauf', sys: 'С112', prof: 75, step: 600, sa: 'ГКЛ', sb: 'ГКЛ', ins: false, name: 'Перегородка aw1', auto: false });
      const w1 = K.addEnt({ type: 'wall', a: K.P(0, 0), b: K.P(4200, 0), th: 300, h: 3000, z: 0, wt: S.curWt, layer: 'Стены' });
      const w2 = K.addEnt({ type: 'wall', a: K.P(0, 6000), b: K.P(4200, 6000), th: 125, h: 3000, z: 0, wt: 'wt_aw1', layer: 'Стены' });
      const mk = (w, t, o, s, rise) => {
        const e = K.addEnt({ type: 'window', host: w.id, t, flip: false, hand: false, layer: 'Окна', ...o });
        K.XT.window.panel(e);
        K.XT.window.set(e, 'shape', s);
        if (rise) K.XT.window.set(e, 'rise', rise);
        return e;
      };
      const a = mk(w1, 1100, { w: 1500, h: 1800, sill: 700 }, 'arch');
      const b = mk(w1, 3100, { w: 1400, h: 1700, sill: 700 }, 'segment', 250);
      const g = mk(w2, 2100, { w: 1600, h: 1800, sill: 700 }, 'arch');
      w1.zones = [
        { k: 'tile', side: 1, x0: 0, x1: 2050, z0: 0, z1: 2800, col: '#d8e0e4' },
        { k: 'veneer', side: 1, x0: 2050, x1: 4200, z0: 0, z1: 2900, col: '#a7764a', mount: 'over', pw: 600 }
      ];
      K.changed();
      window.__aw = { w1: w1.id, w2: w2.id, a: a.id, b: b.id, g: g.id };
      K.setView('3d');
      return window.__aw;
    });
  const idle = async pg => {
    await pg.waitForFunction(() => {
      const K = window.__kontur;
      return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
    }, null, { timeout: 300000 });
    await pg.waitForTimeout(500);
  };
  const cam = (pg, c) =>
    pg.evaluate(c => {
      const V = window.__kontur.V3,
        t = new THREE.Vector3(c.x, c.y, c.z);
      const dir = new THREE.Vector3(Math.sin(c.az) * Math.cos(c.el), -Math.cos(c.az) * Math.cos(c.el), Math.sin(c.el));
      V.ctl.target.copy(t);
      V.cam.position.copy(t).addScaledVector(dir, c.d);
      V.cam.up.set(0, 0, 1);
      V.cam.lookAt(t);
      V.ctl.update();
    }, c);
  const grab = async (pg, OUT, name) => {
    await pg.waitForTimeout(500);
    const d = await pg.evaluate(() => {
      const V = window.__kontur.V3;
      V.r.render(V.scene, V.cam);
      return V.r.domElement.toDataURL('image/png');
    });
    fs.writeFileSync(path.join(OUT, `aw1-${name}.png`), Buffer.from(d.split(',')[1], 'base64'));
  };
  try {
    env = await setup({ ctx: { viewport: { width: 1500, height: 900 } } });
    const { pg, OUT, errs } = env;
    await scene(pg);
    await idle(pg);
    await cam(pg, { x: 2100, y: 0, z: 1500, az: Math.PI - 0.25, el: 0.08, d: 5000 });
    await grab(pg, OUT, 'finish');
    await cam(pg, { x: 2100, y: 6000, z: 1600, az: Math.PI - 0.3, el: 0.08, d: 3600 });
    await grab(pg, OUT, 'gkl');
    await pg.evaluate(() => {
      const K = window.__kontur,
        V = K.V3;
      const fr = K.gklFrame3D(K.byId(window.__aw.w2));
      V.scene.add(fr);
const keep = new Set();
      fr.traverse(m => m.isMesh && /ПС|ПН|тойк|аправл/.test(m.userData.part || '') && !/Лист|Серп/.test(m.userData.part) && keep.add(m));
      V.scene.traverse(m => {
        if (!(m.isMesh || m.isLine || m.isLineSegments) || keep.has(m) || !m.visible) return;
        for (let q = m; q; q = q.parent) if (q === V.objs.get(window.__aw.g).obj) return;
        m.visible = false;
        (window.__hid = window.__hid || []).push(m);
      });
      V.objs.get(window.__aw.w2).obj.visible = false;
      window.__fr = fr;
    });
    await grab(pg, OUT, 'gkl-frame');
    // ---- the elevation on a sheet ----
    const n = await pg.evaluate(async () => {
      const K = window.__kontur;
      K.V3.scene.remove(window.__fr);
      window.__hid.forEach(m => (m.visible = true));
      const s = K.addEnt({ type: 'sect', kind: 'elev', name: 'А', a: K.P(-200, 1500), b: K.P(4400, 1500), flip: true, vw: { scale: 20, depth: 2000, f: 1 }, layer: 'Виды' });
      K.changed();
      const sh = K.addSheet('Развёртка', { fmt: 'A3', orient: 'land' });
      const it = K.addCamVp(sh, { from: s.id, w: 270, h: 190, x: 25, y: 60, scale: 20 });
      it.src.persp = false;
      let q = K.vpArchDims(it);
      if (!q) {
        s.flip = !s.flip;
        it.src.dir = it.src.dir.map(v => -v);
        q = K.vpArchDims(it);
      }
      K.changed();
      K.sheetCanvas(sh, 6);
      await new Promise(r => setTimeout(r, 1500));
      const cv = K.sheetCanvas(sh, 6);
      window.__png = cv.toDataURL('image/png');
      return { q, txt: it.dims3.map(d => d.txt || ''), n2: K.vpArchDims(it), left: it.dims3.length };
    });
    fs.writeFileSync(path.join(OUT, 'aw1-elev.png'), Buffer.from((await pg.evaluate(() => window.__png)).split(',')[1], 'base64'));
    console.log(JSON.stringify(n));
    ok(n.q === 8 && n.n2 === 8 && n.left === 8, 'размеры двух окон: по четыре, повтор не удваивает');
    ok(n.txt.includes('R750') && n.txt.some(t => /^250 \(R\d+\)$/.test(t)), 'радиусы в размерах ' + n.txt);
    // ---- properties, specification ----
    const spec = await pg.evaluate(() => {
      const K = window.__kontur;
      return K.specRowsPriced({ thumbs: false }).filter(r => /арк|арочн/i.test(r.name)).map(r => [r.sec, r.name, r.q, r.u]);
    });
    console.log(spec.map(r => r.join(' | ')).join('\n'));
    ok(spec.some(r => /^Окно арочное .*арка полуциркульная R750/.test(r[1])), 'строка окна');
    const sel = pg2 =>
      pg2.evaluate(() => {
        const K = window.__kontur;
        K.setView('plan');
        K.S.sel = new Set([window.__aw.b]);
        K.view.x = 2100;
        K.view.y = 0;
        K.view.k = pg_k();
        K.view.a = 0;
        K.changed();
        K.perf.updateProps();
        function pg_k() {
          return innerWidth < 600 ? 0.07 : 0.2;
        }
      });
    await sel(pg);
    await pg.mouse.click(1440, 132); // the side panel
    await pg.waitForTimeout(700);
    const F = await pg.evaluate(() => ({
      shape: document.querySelector('[data-f="shape"]')?.value,
      rise: document.querySelector('[data-f="rise"]')?.value,
      arch: !!document.querySelector('[data-c="arch.t"]'),
      door: !!document.querySelector('[data-c="door.on"]'),
      transom: !!document.querySelector('[data-c="transom"]')
    }));
    console.log(JSON.stringify(F));
    ok(F.shape === 'segment' && F.rise === '250' && F.arch && !F.door && !F.transom, 'поля арочного окна ' + JSON.stringify(F));
    await pg.screenshot({ path: path.join(OUT, 'aw1-props.png') });
    // ---- the schedule of openings ----
    await pg.evaluate(() => window.__kontur.openVed({ src: 'arch-openings' }));
    await pg.waitForTimeout(1200);
    const ved = await pg.evaluate(() => document.querySelector('#vedWin table.vedtab')?.textContent || '');
    ok(/Окно арочное/.test(ved) && /1500×1800, R750/.test(ved), 'ведомость проёмов: ' + ved.slice(0, 300));
    await pg.screenshot({ path: path.join(OUT, 'aw1-ved.png') });
    ok(!errs.length, 'page errors: ' + errs.join(' | '));
    // ---- phone ----
    env2 = await setup({ ctx: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } });
    await scene(env2.pg);
    await env2.pg.waitForTimeout(500);
    await sel(env2.pg);
    await env2.pg.waitForTimeout(900);
    await env2.pg.touchscreen.tap(35, 645); // «Свойства»
    await env2.pg.waitForTimeout(900);
    await env2.pg.screenshot({ path: path.join(OUT, 'aw1-phone.png') });
    const ph = await env2.pg.evaluate(() => {
      const f = document.querySelector('[data-f="shape"]'),
        r = f && f.getBoundingClientRect();
      const dt = document.querySelector('[data-f="rise"]')?.closest('dd');
      return { r: r && [r.left, r.right, r.width], w: innerWidth, sw: document.documentElement.scrollWidth, adv: dt?.className };
    });
    console.log(JSON.stringify(ph));
    ok(ph.sw <= ph.w + 1, 'прокрутка вбок на телефоне');
    ok(ph.r && !/adv/.test(ph.adv || ''), 'поле стрелы видно без «Дополнительно»');
    ok(!env2.errs.length, 'phone errors: ' + env2.errs.join(' | '));
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
  for (const x of [env, env2]) if (x) (await x.b.close(), x.srv.close());
  process.exit(0);
})();
