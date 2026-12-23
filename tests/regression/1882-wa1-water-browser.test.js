// TASK wa1 in a real browser (playwright): the water of a bathroom and a kitchen (tests/wa1-scene.js) by a sketch drawn by real clicks in the 3D window — a pair from the manifold to the washbasin with
// a branch to the kitchen, a single line of the toilet, a branch of the hot water refused by a cold line; «Собрать» in TECEflex and in PPR; a red reason; a vertex moved and the second assembly.
// Pictures — shots/wa1-*.png of the working folder.
// @timeout 900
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
      DIST = path.join(ROOT, 'dist'),
      OUT = path.join(ROOT, 'shots');
    const scene = require(path.join(ROOT, 'tests', 'wa1-scene.js'));
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    ok(fs.existsSync(path.join(DIST, 'models', 'tece-767016.kmb')), 'dist/models is not built (npm run build)');
    const srv = http.createServer((q, r) => {
      const f = path.join(DIST, decodeURIComponent(q.url.split('?')[0]));
      if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
        r.statusCode = 404;
        return r.end();
      }
      r.setHeader('content-type', f.endsWith('.html') ? 'text/html' : 'application/octet-stream');
      r.end(fs.readFileSync(f));
    });
    await new Promise(r => srv.listen(0, '127.0.0.1', r));
    const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
    const pg = await (await b.newContext({ viewport: { width: 1360, height: 860 } })).newPage();
    pg.setDefaultTimeout(90000);
    const errs = [];
    pg.on('pageerror', e => errs.push(e.message));
    pg.on('dialog', d => d.accept());
    await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
      const m = r
        .request()
        .url()
        .match(/three@0\.128\.0\/(.*)$/);
      if (m && fs.existsSync(path.join(THREE_DIR, m[1])))
        return r.fulfill({ body: fs.readFileSync(path.join(THREE_DIR, m[1])), contentType: 'application/javascript' });
      return r.abort();
    });
    await pg.goto(`http://127.0.0.1:${srv.address().port}/kontur.html`);
    await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 90000 });
    const idle = () =>
      pg.waitForFunction(
        () => {
          const K = window.__kontur;
          return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
        },
        null,
        { timeout: 300000 }
      );
    const cam = async (x, y, z, dist, az, el) => {
      await pg.evaluate(
        ({ x, y, z, dist, az, el }) => {
          const K = window.__kontur,
            V3 = K.V3,
            t = new THREE.Vector3(x, y, z);
          V3.ctl.target.copy(t);
          V3.cam.position
            .copy(t)
            .addScaledVector(
              new THREE.Vector3(Math.sin(az) * Math.cos(el), -Math.cos(az) * Math.cos(el), Math.sin(el)),
              dist
            );
          V3.cam.lookAt(t);
          V3.ctl.update();
          V3.ctl.dispatchEvent({ type: 'change' });
          K.req3 && K.req3();
        },
        { x, y, z, dist, az, el }
      );
      await idle();
    };
    const shot = async name => {
      await idle();
      await pg.waitForTimeout(700);
      await pg.screenshot({ path: path.join(OUT, 'wa1-' + name + '.png'), timeout: 240000 });
    };
    /** A real click at a point of the level; returns what the tool has snapped to. */
    const click = async p => {
      const q = await pg.evaluate(p => {
        const K = window.__kontur,
          q = K.mep.mepmProjW(p),
          r = K.V3.r.domElement.getBoundingClientRect();
        return { x: r.left + q.x, y: r.top + q.y };
      }, p);
      await pg.mouse.move(q.x - 3, q.y - 2);
      await pg.mouse.move(q.x, q.y);
      await pg.waitForTimeout(60);
      const s = await pg.evaluate(() => {
        const T = window.__kontur.mep.MEPM.ed.tool;
        return T && T.cur ? { kind: T.cur.kind, n: T.cur.n } : { kind: '-' };
      });
      await pg.mouse.down();
      await pg.mouse.up();
      await pg.waitForTimeout(60);
      return s;
    };
    /** The point of the drawn line (the sketch of the system id) nearest to the place x, y of the plan. */
    const onLine = (id, x, y) =>
      pg.evaluate(
        ({ id, x, y }) => {
          const k = window.__kontur.mep.skOf(id),
            N = i => k.nodes.find(n => n.id === i).p;
          let best = null,
            bd = 1e9;
          for (const e of k.edges)
            for (let t = 0.05; t < 0.96; t += 0.01) {
              const p = [0, 1, 2].map(i => N(e.a)[i] + (N(e.b)[i] - N(e.a)[i]) * t),
                g = Math.hypot(p[0] - x, p[1] - y);
              if (g < bd) {
                bd = g;
                best = p;
              }
            }
          return best;
        },
        { id, x, y }
      );
    const key = async k => {
      await pg.keyboard.press(k);
      await pg.waitForTimeout(80);
    };
    const typed = async (p, ax, n) => {
      await key(ax);
      const q = await pg.evaluate(p => {
        const K = window.__kontur,
          q = K.mep.mepmProjW(p),
          r = K.V3.r.domElement.getBoundingClientRect();
        return { x: r.left + q.x, y: r.top + q.y };
      }, p);
      await pg.mouse.move(q.x - 3, q.y - 2);
      await pg.mouse.move(q.x, q.y);
      await pg.waitForTimeout(60);
      await pg.keyboard.type(String(n)[0]);
      await pg.waitForTimeout(80);
      await pg.keyboard.type(String(n).slice(1));
      await key('Enter');
      await pg.waitForTimeout(100);
    };
    const build = async () => {
      await pg.click('#mepmTools [data-c="skbuild"]');
      await pg.waitForFunction(() => document.querySelector('#mepmProg').hidden, null, { timeout: 120000 });
      await pg.waitForTimeout(200);
    };
    const built = id =>
      pg.evaluate(id => {
        const K = window.__kontur,
          k = K.mep.skOf(id),
          B = k && k.built,
          a = B && K.S.ents.find(e => e.id === B.asm);
        return {
          sum: B && B.sum,
          mate: B && B.mate,
          probs: B ? B.probs : [],
          notes: B ? B.notes.map(n => n.msg) : [],
          bad: a ? K.asm.asmChecks(a).filter(c => c.sev !== 'info').map(c => c.msg) : [],
          clash: a ? K.asm.asmClash(a).length : 0
        };
      }, id);
    const start = async (sys, pipe) => {
      const I = await pg.evaluate(
        ({ src, pipe }) => {
          const K = window.__kontur;
          if (K.mep.MEPM.on) K.mep.mepmExit();
          const module = {};
          const f = new Function('module', src + '; return module.exports;')(module);
          K.S.x.mepSk = {};
          return f(K, pipe);
        },
        { src: fs.readFileSync(path.join(ROOT, 'tests', 'wa1-scene.js'), 'utf8'), pipe }
      );
      await pg.evaluate(() => window.__kontur.setView('3d'));
      await idle();
      await pg.evaluate(sys => window.__kontur.mep.mepmEnter({ sys }), sys);
      await idle();
      const Q = await pg.evaluate(
        ({ I, sys }) => {
          const K = window.__kontur,
            of = id => [...K.mep.skPorts(K.asm.asmSys(id)).values()],
            c = of(sys),
            h = of(sys + '-gvs');
          const f = (l, e, n) => l.find(v => v.ent === e && (!n || v.n.includes(n))).seat;
          return {
            mf: f(c, I.mf, 'вых. 1'),
            basin: f(c, I.basin),
            sink: f(c, I.sink),
            wc: f(c, I.wc),
            hot: f(h, I.basin),
            hmf: f(h, I.mf, 'вых. 1')
          };
        },
        { I, sys }
      );
      return { I, Q };
    };
    ok(typeof scene === 'function', 'the scene');
    for (const [sys, pipe] of [
      ['teceflex', 'pex'],
      ['ppr', 'ppr']
    ]) {
      const { Q } = await start(sys, pipe);
      if (sys === 'teceflex') await key('b');
      // the first floor of the camera: from the south over the manifold, all the outlets are seen
      await cam(1700, 1500, 200, 7600, 0.05, 1.15);
      // --- the pair: the manifold → the floor → the washbasin
      await pg.click('#mepmTools [data-c="sketch"]');
      ok((await click(Q.mf)).kind === 'port', sys + ': the outlet of the manifold');
      ok(
        await pg.evaluate(() => /у вывода есть обе/.test(document.querySelector('#mepmSk').innerText)),
        'the card offers a pair at a double outlet'
      );
      await pg.click('[data-f="skpair"]');
      const z = 20;
      // straight down from the manifold: the axis Z and the length by a number
      await typed([Q.mf[0], Q.mf[1], z], 'z', Math.round(Q.mf[2]) - z);
      for (const p of [
        [Q.mf[0], 1500, z],
        [1825, 1500, z],
        [1825, 2840, z]
      ])
        await click(p);
      ok((await click(Q.basin)).kind === 'port', 'the outlet of the washbasin');
      // --- a branch of the pair to the kitchen
      ok((await click(await onLine(sys, 1500, 1500))).kind === 'edge', 'a branch from the segment of the pair');
      await click([1500, 1250, z]);
      await click([2700, 1250, z]);
      ok((await click(Q.sink)).kind === 'port', 'the outlet of the kitchen');
      // --- the toilet: a single line of the cold water
      await pg.click('[data-f="skpair"]');
      const e2 = await click(await onLine(sys, Q.mf[0], 1150));
      ok(e2.kind === 'edge', 'a branch of a single line: ' + JSON.stringify(e2));
      await click([600, 1150, z]);
      await click([600, 2560, z]);
      ok((await click(Q.wc)).kind === 'port', 'the outlet of the toilet');
      await key('Escape');
      const sk = await pg.evaluate(id => {
        const k = window.__kontur.mep.skOf(id);
        return { n: k.edges.length, pair: k.edges.filter(e => e.pair).length, at: k.nodes.filter(n => n.at).length };
      }, sys);
      ok(sk.at === 4 && sk.pair === 10 && sk.n === 13, 'the sketch: ' + JSON.stringify(sk));
      await shot(`01-sketch-${sys}`);
      if (sys === 'teceflex') {
        // a branch of the hot water to the cold line is refused with a reason
        await pg.evaluate(() => window.__kontur.mep.mepmSystem('teceflex-gvs'));
        await idle();
        await pg.click('#mepmTools [data-c="sketch"]');
        await click(Q.hot);
        const no = await click(await onLine(sys, 600, 1800));
        ok(no.kind === 'no' && /ХВС/.test(no.n), 'another medium is not joined: ' + JSON.stringify(no));
        ok(
          (await pg.evaluate(() => window.__kontur.mep.MEPM.ed.tool.pts.length)) === 1,
          'the point is not put on the line of the cold water'
        );
        await key('Escape');
        await key('Escape');
        await pg.evaluate(() => window.__kontur.mep.mepmSystem('teceflex'));
        await idle();
      }
      await build();
      const c = await built(sys),
        h = await built(sys + '-gvs');
      ok(c.sum && c.sum.ok === 3 && c.sum.all === 3 && !c.probs.length && !c.bad.length, sys + ': ' + JSON.stringify(c));
      ok(h.sum && h.sum.ok === 2 && !h.probs.length && !h.bad.length && !h.clash, 'the hot water: ' + JSON.stringify(h));
      ok(c.mate && c.mate.ok === 2, 'the card tells of the hot line');
      console.log(sys + ': ' + JSON.stringify([c.sum, h.sum]) + ' ' + c.notes.join('; '));
      await shot(`02-built-${sys}`);
      await cam(1900, 2750, 250, 1500, -0.6, 0.45);
      await shot(`03-pair-at-plate-${sys}`);
      await cam(1500, 1900, 100, 5200, -0.6, 0.7);
      await shot(`04-side-${sys}`);
      if (sys !== 'teceflex') continue;
      // --- a vertex of the kitchen branch moved, assembled again: the toilet keeps its parts
      const parts = () =>
        pg.evaluate(() => {
          const K = window.__kontur,
            B = K.mep.skOf('teceflex').built;
          return K.S.ents.find(e => e.id === B.asm).parts.map(p => [p.id, JSON.stringify([p.k, p.p, p.r, p.prm])]);
        });
      const p1 = new Map(await parts());
      await pg.evaluate(() => {
        const K = window.__kontur,
          k = K.mep.skOf('teceflex');
        for (const n of k.nodes) if (!n.at && Math.abs(n.p[1] - 1250) < 60) n.p[1] = 1010;
        K.changed();
        K.mep.mepmRefresh();
      });
      await cam(1700, 1500, 200, 7600, 0.05, 1.15);
      await build();
      const c2 = await built(sys);
      ok(c2.sum.ok === 3 && !c2.bad.length, 'assembled again: ' + JSON.stringify(c2));
      const p2 = new Map(await parts());
      console.log('kept ' + [...p1].filter(([id, v]) => p2.get(id) === v).length + ' of ' + p1.size);
      ok([...p1].some(([id, v]) => p2.get(id) !== v) && [...p1].some(([id, v]) => p2.get(id) === v), 'only a part is laid anew');
      await shot('05-rebuilt');
      // --- a red reason: a beam on the way to the washbasin
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.addEnt({ type: 'beam', a: K.P(1500, 2700), b: K.P(2300, 2700), w: 600, h: 1100, zt: 900, layer: 'Стены' });
        K.changed();
        K.mep.mepmRefresh();
      });
      await build();
      const c3 = await built(sys);
      ok(
        c3.sum.ok === 2 && c3.probs.some(p => p.code === 'clash' && /на \d+ мм/.test(p.msg)),
        'a red reason, the others are assembled: ' + JSON.stringify(c3)
      );
      console.log(c3.probs.map(p => p.msg + ' — ' + p.hint).join('\n'));
      await pg.click('#mepmSide [data-sk="p0"]');
      await cam(1700, 1900, 200, 5200, -0.5, 0.8);
      await shot('06-red-reason');
    }
    ok(!errs.length, 'page errors: ' + errs.join('; '));
    await b.close();
    srv.close();
    console.log('ALL OK');
    process.exit(0);
  } catch (e) {
    console.log('ERR', e.stack);
    process.exit(1);
  }
})();
