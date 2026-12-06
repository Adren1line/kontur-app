// Corrugated stainless pipe (task fg1) in a real browser (playwright): the crests along two bends, the brass tee with the union nuts, an elbow in a tight place, the end at a fixture
// port, the view from afar. Pictures tests/out/fg1-*.png. The pipe has the crests (the part «Труба» is built with the ribs), the fittings are the models of the collector set
// (no TECE sleeves), the union nuts are drawn, each model is requested once, no console message about a failed load.
// @timeout 300
(async () => {
  try {
    const fs = require('fs'),
      path = require('path'),
      http = require('http');
    const { chromium } = require('/opt/node-tools/node_modules/playwright');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const ROOT = path.join(__dirname, '..', '..');
    const DIST = path.join(ROOT, 'dist'),
      OUT = path.join(ROOT, 'tests', 'out'),
      PFX = 'fg1-';
    fs.mkdirSync(OUT, { recursive: true });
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
    const port = srv.address().port;
    const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
    const errs = [], warns = [], hits = [];
    try {
      const pg = await (await b.newContext({ viewport: { width: 1100, height: 760 } })).newPage();
      pg.on('pageerror', e => errs.push(e.message));
      pg.on('console', m => {
        if (/Model library/.test(m.text())) warns.push(m.text());
      });
      pg.on('request', q => {
        if (/\.kmb$/.test(q.url())) hits.push(path.basename(q.url()));
      });
      await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
        const m = r.request().url().match(/three@0\.128\.0\/(.*)$/);
        const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
        if (m && fs.existsSync(path.join(THREE_DIR, m[1])))
          return r.fulfill({ body: fs.readFileSync(path.join(THREE_DIR, m[1])), contentType: 'application/javascript' });
        return r.abort();
      });
      await pg.goto(`http://127.0.0.1:${port}/kontur.html`);
      await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
      const where = await pg.evaluate(() => {
       const K=window.__kontur;K.sample('villa');K.S.ents.length=0;
       const MAT='Нержавеющая гофра';
       const pipe=(d,pts,extra)=>K.addEnt({type:'pipe',sys:'hvs',d,mat:MAT,pts:pts.map(p=>{const q=K.P(p[0],p[1]);if(p[2]!=null)q.z=p[2];return q}),z:1000,layer:'Водоснабжение',ins:0,...(extra||{})});
       const w={};
       // bends + tee
       pipe(20,[[0,0],[1200,0],[1200,900],[2400,900],[2400,0],[3600,0]],{turns:'auto'});
       pipe(20,[[600,0],[600,-700]],{});
       w.bends=[1800,450,1000];w.tee=[600,0,1000];w.far=[1800,300,1000];
       // tight corner (elbow)
       pipe(32,[[5000,0],[6000,0],[6000,150],[7000,150]],{turns:'auto'});
       w.tight=[6000,75,1000];
       // sink port
       const f=K.addEnt({type:'fix',kind:'sink',p:K.P(9000,400),rot:0,host:null,z:0,cfg:K.FIXK.sink.cfg(),layer:'Сантехника'});
       const q=K.portsOf(f).find(x=>x.s==='hvs'&&x.dir);
       if(q){const vertical=Math.abs(q.dir[2])<0.5;
        pipe(16,vertical?[[q.p.x,q.p.y,q.z-400],[q.p.x,q.p.y,q.z]]:[[q.p.x,q.p.y-500,q.z],[q.p.x,q.p.y,q.z]],{});w.port=[q.p.x,q.p.y,q.z]}
       const rs=K.addEnt({type:'fix',kind:'riserW',p:K.P(12000,300),rot:0,host:null,z:0,cfg:{...K.FIXK.riserW.cfg(),mat:'stainless'},layer:'Сантехника'});
       w.riser=[12000,300,1500];
       K.changed();K.setView('3d');return w});
            await pg.waitForFunction(() => {
        const K = window.__kontur;
        return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
      }, null, { timeout: 240000 });
      await pg.waitForTimeout(6000);

      const cam = (x, y, z, dist, az, el) =>
        pg.evaluate(
          ({ x, y, z, dist, az, el }) => {
            const K = window.__kontur, V3 = K.V3;
            const t = new THREE.Vector3(x, y, z);
            const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), -Math.cos(az) * Math.cos(el), Math.sin(el));
            V3.ctl.target.copy(t);
            V3.cam.position.copy(t).addScaledVector(dir, dist);
            V3.cam.lookAt(t);
            V3.ctl.update();
            V3.ctl.dispatchEvent({ type: 'change' });
            K.req3 && K.req3();
          },
          { x, y, z, dist, az, el }
        );
      const shot = async n => {
        await pg.waitForTimeout(1200);
        await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
        const f = path.join(OUT, PFX + n + '.png');
        await pg.locator('[data-visual3d]').screenshot({ path: f, timeout: 180000 });
        ok(fs.statSync(f).size > 5000, 'the picture is not empty: ' + n);
      };
      const tags = await pg.evaluate(() => {
        const out = {};
        for (const [, o] of window.__kontur.V3.objs)
          o.obj.traverse(m => {
            if (m.userData && m.userData.part) {
              const k = m.userData.part.replace(/:.*/, '');
              out[k] = (out[k] || 0) + 1;
            }
          });
        return out;
      });
      const has = re => Object.keys(tags).filter(k => re.test(k));
      ok(has(/^Труба Ø20/).length, 'the pipe is drawn: ' + Object.keys(tags).slice(0, 12));
      ok(has(/^Гайка накидная/).length, 'the union nuts are drawn');
      ok(has(/^Тройник резьбовой/).length && has(/^Угольник 90° 1″/).length, 'the fittings of the collector set are drawn: ' + has(/резьбов|Угольник/));
      ok(!has(/TECE|Пресс|press/i).length, 'no press fitting parts');
      for (const [n, c, d, az, el] of [
        ['bends', where.bends, 2600, 0.3, 0.9],
        ['bends-close', [1200, 450, 1000], 700, 0.5, 0.5],
        ['tee', where.tee, 420, 0.6, 0.5],
        ['tight', where.tight, 420, 0.6, 0.5],
        ['port', where.port || [9000, 400, 1000], 420, 0.5, 0.45],
        ['riser', where.riser, 900, 0.5, 0.3],
        ['far', where.far, 9000, 0.3, 0.7]
      ]) {
        await cam(...c, d, az, el);
        await shot(n);
      }
      ok(new Set(hits).size === hits.length, 'each model is requested once: ' + hits.join(', '));
      ok(!errs.length, 'page errors: ' + errs.join('; '));
      ok(!warns.length, 'no message about a failed load: ' + warns.join('; '));
      await pg.context().close();
    } finally {
      await b.close();
      srv.close();
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
    process.exit(1);
  }
})();
