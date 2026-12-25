// em1 in a real browser: a panel of its own scene (no demo) — the enclosure and the devices by the models of tools/sc-din.py. Three stages by the distance, the limits of triangles (the rule of the owner:
// a device ≤ 1 500 a module near (em4), ≤ 40 in the middle, an enclosure ≤ 1500), nothing behind the cover is built while it is on, the models that were replaced are never asked for.
// Pictures tests/out/em1-*.png. @timeout 600
(async () => {
  try {
    const fs = require('fs'),
      path = require('path'),
      http = require('http');
    const { chromium } = require('/opt/node-tools/node_modules/playwright');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const ROOT = path.join(__dirname, '..', '..'),
      DIST = process.env.KONTUR_DIST || path.join(ROOT, 'dist'),
      OUT = path.join(ROOT, 'tests', 'out'),
      THREE_DIR = process.env.THREE_DIR || '/tmp/three',
      ONLY = process.env.EM1_ONLY || '';
    fs.mkdirSync(OUT, { recursive: true });
    ok(fs.existsSync(path.join(DIST, 'models', 'es-v-24.kmb')), 'the models are not built (npm run build)');
    const hits = [];
    const srv = http.createServer((q, r) => {
      const f = path.join(DIST, decodeURIComponent(q.url.split('?')[0]));
      if (/\.kmb$/.test(f)) hits.push(path.basename(f, '.kmb'));
      if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
        r.statusCode = 404;
        return r.end();
      }
      r.setHeader('content-type', f.endsWith('.html') ? 'text/html' : 'application/octet-stream');
      r.end(fs.readFileSync(f));
    });
    await new Promise(r => srv.listen(0, '127.0.0.1', r));
    const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
    try {
      const pg = await (await b.newContext({ viewport: { width: 1300, height: 1000 } })).newPage();
      const errs = [];
      pg.on('pageerror', e => errs.push(e.message));
      await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
        const m = r
          .request()
          .url()
          .match(/three@0\.128\.0\/(.*)$/);
        if (m && fs.existsSync(path.join(THREE_DIR, m[1])))
          return r.fulfill({
            body: fs.readFileSync(path.join(THREE_DIR, m[1])),
            contentType: 'application/javascript'
          });
        return r.abort();
      });
      await pg.goto(`http://127.0.0.1:${srv.address().port}/kontur.html`);
      await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
      const idle = async () => {
        await pg.waitForFunction(
          () => {
            const K = window.__kontur;
            return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
          },
          null,
          { timeout: 300000 }
        );
        await pg.waitForTimeout(2500);
      };
      const cam = (dist, az, el, z = 1700, x = 1500) =>
        pg.evaluate(
          ({ dist, az, el, z, x }) => {
            const K = window.__kontur,
              V3 = K.V3,
              t = new THREE.Vector3(x, -40, z),
              dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), -Math.cos(az) * Math.cos(el), Math.sin(el));
            V3.ctl.target.copy(t);
            V3.cam.position.copy(t).addScaledVector(dir, dist);
            V3.cam.lookAt(t);
            V3.ctl.update();
            V3.ctl.dispatchEvent({ type: 'change' });
            K.req3 && K.req3();
          },
          { dist, az, el, z, x }
        );
      const shot = async name => {
        await pg.waitForTimeout(700);
        await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
        await pg
          .locator('[data-visual3d]')
          .screenshot({ path: path.join(OUT, 'em1-' + name + '.png'), timeout: 180000 });
      };
      /** Triangles of the panel seen now and all of them, by the stage and the part. */
      const count = () =>
        pg.evaluate(() => {
          const K = window.__kontur,
            id = K.S.ents.find(e => e.type === 'dev' && e.kind === 'panel').id,
            g = K.V3.objs.get(id),
            R = { seen: 0, all: 0, n: 0, m: 0, f: 0, calls: 0, parts: {} };
          const root = g.obj || g.g || g;
          root.traverse(o => {
            if (!o.isMesh || !o.geometry) return;
            const t = (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
            let v = o.visible;
            for (let p = o.parent; p && v; p = p.parent) v = p.visible;
            R.all += t;
            if (o.userData.lod) R[o.userData.lod] += t;
            if (v) {
              R.seen += t;
              R.calls++;
              const p = (o.userData.part || '')
                .replace(/^Провод .*/, 'Провода')
                .replace(/^(Втулка|Наконечник).*/, 'Наконечники');
              R.parts[p] = (R.parts[p] || 0) + t;
            }
          });
          return R;
        });
      const setup = o =>
        pg.evaluate(o => {
          const K = window.__kontur,
            S = K.S;
          S.ents.length = 0;
          S.elec.groups = Array.from({ length: 9 }, (_, i) => ({
            n: i + 1,
            name: 'Группа ' + (i + 1),
            brk: i < 3 ? 'Дифавтомат C16 30 мА' : 'C16',
            cable: 'ВВГнг(А)-LS 3×2,5'
          }));
          K.addEnt({
            type: 'wall',
            a: K.P(-200, 100),
            b: K.P(3200, 100),
            th: 200,
            h: 2700,
            z: 0,
            wt: S.curWt,
            layer: 'Стены'
          });
          let n = 1;
          S.x.panel = {
            auto: false,
            head: {},
            wires: [],
            comb: {},
            autoW: true,
            ...o,
            mods: o.mods.map(([k, r, row, g, e]) => ({
              id: 'm' + n++,
              k,
              r: r || '',
              g: g || [],
              label: '',
              ...(row == null ? {} : { row }),
              ...(e || {})
            }))
          };
          K.addEnt({ type: 'dev', kind: 'panel', p: K.P(1500, 0), rot: 0, z: 1700, layer: 'Электрика' });
          K.changed();
          K.setView('3d');
        }, o);
      const A = [
        ['main2', 'C40', 0],
        ['uzoF', '63 А / 100 мА', 0],
        ['relay', '63 А', 0],
        ['surge', '', 0],
        ['cont', '20 А', 0],
        ['imp', '16 А', 0],
        ['rcbo', 'C16 / 30 мА', 1, [1]],
        ['rcbo', 'C16 / 30 мА', 1, [2], { wd: 1 }],
        ['mcb1', 'C16', 1, [4]],
        ['mcb1', 'C16', 1, [5]],
        ['mcb1', 'C10', 1, [6]],
        ['mcb1', 'C10', 1, [7]],
        ['dinsock', '16 А', 1]
      ];
      const res = {};
      const run = async (name, o, views) => {
        if (ONLY && !name.match(ONLY)) return;
        await setup(o);
        await idle();
        for (const [v, ...c] of views) {
          await cam(...c);
          await pg.waitForTimeout(500);
          res[name + '-' + v] = await count();
          await shot(name + '-' + v);
        }
      };
      await run('flush24', { box: 24, mount: 'flush', door: 'open', mods: A }, [
        ['open', 1100, 0.35, 0.12],
        ['close', 430, 0.25, 0.2],
        ['mid', 5200, 0.35, 0.12],
        ['far', 12000, 0.35, 0.12]
      ]);
      await run('closed24', { box: 24, mount: 'flush', door: 'closed', mods: A }, [['closed', 1100, 0.35, 0.12]]);
      await run('wires24', { box: 24, mount: 'flush', door: 'none', cover: false, mods: A }, [
        ['wires', 900, 0.3, 0.2],
        ['wires-close', 330, 0.35, 0.5, 1740, 1430]
      ]);
      await run(
        'surface36',
        {
          box: 36,
          mount: 'surface',
          door: 'open',
          mods: [...A, ['meter3', '', 2], ['timer', '', 2], ['gw', '', 2], ['smart', '16 А', 2]]
        },
        [['open', 1200, 0.35, 0.12]]
      );
      await run('ip65', { box: 24, mount: 'ip65', door: 'closed', mods: A }, [['closed', 1100, 0.35, 0.12]]);
      await run('micro6', { box: 6, mount: 'micro', cover: true, mods: A.slice(6, 10) }, [['small', 600, 0.35, 0.12]]);
      // em2: the light cross module, its lid is glass over the bars
      const CR = [
        ['main2', 'C40', 0],
        ['cross', '100 А', 0],
        ['cross1', '125 А', 0],
        ['sw2', '63 А', 0],
        ['chg2', '63 А', 0]
      ];
      const wr = [
        { a: 'm1|0|b', b: 'm2|0|b', c: 'L' },
        { a: 'm1|1|b', b: 'm2|3|b', c: 'N' },
        { a: 'm2|1|t', b: 'm4|0|t', c: 'L' }
      ];
      await run('cross', { box: 24, mount: 'flush', door: 'none', cover: false, autoW: false, wires: wr, mods: CR }, [
        ['bars', 380, 0.35, 0.25, 1760, 1500]
      ]);
      if (!ONLY || /cross/.test(ONLY)) {
        const c4 = res['cross-bars'].parts['Модуль: Кросс-модуль распределительный'];
        ok(c4 > 300 && c4 <= 350 * 4, 'the cross module is light: ' + JSON.stringify(res['cross-bars'].parts));
        ok(res['cross-bars'].parts['Провода'] > 0, 'the wires of an old project come to it');
      }
      // pb1: the terminals N / PE and the place of the former conditional Wi-Fi device
      const BU = [...A.slice(0, 2), ['nbus', '', 0], ['pebus', '', 0], ['wifi', '', 0], ...A.slice(6)];
      await run('bus', { box: 24, mount: 'flush', door: 'none', cover: false, mods: BU }, [
        ['all', 900, 0.3, 0.2],
        ['close', 300, 0.5, 0.25, 1760, 1480]
      ]);
      if (!ONLY || /bus/.test(ONLY)) {
        const q = res['bus-all'],
          sum = t => Object.entries(q.parts).reduce((a, [p, v]) => a + (t.test(p) ? v : 0), 0);
        const n = sum(/^(Клеммы (N|PE)|Перемычка)$/);
        ok(n > 300 && n <= 25000, 'the terminals: ' + n + ' ' + JSON.stringify(q.parts));
        // em4: detailed near the camera (6 modules; the owner's limit is 1500 a module)
        ok(sum(/Wi-Fi/) > 100 && sum(/Wi-Fi/) <= 2000, 'the controller is light: ' + JSON.stringify(q.parts));
      }
      await run(
        'media36',
        {
          box: 36,
          mount: 'media',
          door: 'open',
          mods: [
            ['gw', '', 0],
            ['smart', '16 А', 0],
            ['psu3', '24 В', 1]
          ]
        },
        [['open', 1200, 0.35, 0.12]]
      );
      // the window of the panel: the choice by groups, the internal article and the scheme of the picked device
      if (!ONLY || /ui/.test(ONLY)) {
        await setup({ box: 24, mount: 'flush', door: 'closed', mods: A });
        await pg.evaluate(async () => {
          const wait = t => new Promise(r => setTimeout(r, t));
          const bt = [...document.querySelectorAll('#mbar [data-mi]')].find(e => /Сервис/.test(e.textContent));
          bt.hidden = false;
          bt.click();
          await wait(300);
          [...document.querySelectorAll('#mbmenu *')]
            .find(e => e.children.length < 3 && /^Щит…/.test(e.textContent.trim()))
            .click();
          await wait(1200);
        });
        await pg
          .locator('#pnSvg [data-mi="m1"]')
          .first()
          .click({ force: true, position: { x: 6, y: 30 } });
        await pg.waitForTimeout(500);
        const ui = await pg.evaluate(() => ({
          groups: [...document.querySelectorAll('details.pngr > summary')].map(e => e.textContent.trim()),
          sch: !!document.querySelector('svg.dinsch'),
          art: /ЭМ-АВ-2P-C40/.test(document.body.innerText)
        }));
        await pg.screenshot({ path: path.join(OUT, 'em1-ui.png') });
        ok(ui.groups.length === 6 && ui.sch && ui.art, 'the window of the panel: ' + JSON.stringify(ui));
      }
      if (ONLY) return void console.log(JSON.stringify(res, null, 1), '\nALL OK');
      const box = Object.entries(res['flush24-open'].parts)
        .filter(([p]) => /Щит |Корпус|Рамка|Дверца|Лицевая|рейки|Заглушки/.test(p))
        .reduce((a, [, t]) => a + t, 0);
      ok(
        box > 0 && box <= 1500,
        'the enclosure with its door and rails: ' + box + ' ' + JSON.stringify(res['flush24-open'].parts)
      );
      // em4: the detailed form near — up to 1 500 triangles a module, the light one in its place farther (`lite`), the middle stage and the far one as before
      ok(res['flush24-close'].seen - box <= 1500 * 23.5, 'the devices near: ' + res['flush24-close'].seen);
      ok(
        res['flush24-mid'].seen <= box + 40 * A.length + 60,
        'the middle stage: ' + JSON.stringify(res['flush24-mid'])
      );
      ok(res['flush24-far'].seen <= box + 10 * A.length + 60, 'the far stage: ' + JSON.stringify(res['flush24-far']));
      ok(
        // em5: the entries of the enclosure near — up to 400 triangles more
        res['closed24-closed'].seen <= box + 40 * A.length + Math.min(400, res['closed24-closed'].parts['Ввод щита'] || 0),
        'behind a closed door: ' + JSON.stringify(res['closed24-closed'])
      );
      ok(
        !Object.keys(res['flush24-open'].parts).some(p => /Провод|Кабель-канал|гребёнк/.test(p)),
        'the wires are not built under the cover'
      );
      ok(res['wires24-wires'].parts['Провода'] > 0, 'the wires are there without the cover');
      ok(
        res['wires24-wires'].parts['Провода'] <= 6000,
        'the wires of the panel are light: ' + res['wires24-wires'].parts['Провода']
      );
      ok(!hits.some(h => /merlin/i.test(h)), 'the replaced models are not asked for: ' + hits.join());
      ok(!errs.length, 'page errors: ' + errs.join(' | '));
      for (const [k, v] of Object.entries(res))
        console.log(k, v.seen, 'triangles seen of', v.all, '·', v.calls, 'meshes', JSON.stringify(v.parts));
      console.log('ALL OK');
    } finally {
      await b.close();
      srv.close();
    }
  } catch (err) {
    console.log('ERR', err.stack);
    process.exit(1);
  }
})();
