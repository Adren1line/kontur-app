// Speed bench of the MEP mode (companion of tools/perf.js, which measures the plan and the 3D scene): opens the built program in a headless
// browser, loads a demo project (modern — the house, flat — the flat), turns its auto route of the sewer into an assembly of the mode
// (mepmFromAuto) and measures every action of the mode: the entry, the exit, the hover of a port, the insert of a part, the move, the length,
// the turn, undo / redo, the presets of the view and of the cut, the run of the simulation and the frames of its animation.
// For each action: the time of the call itself (sync), the time until the scene is quiet again (the 3D rebuilt, two frames drawn — total),
// the long tasks of the main thread, and what the time was spent on (the CPU profile of the action: the functions of the program with the
// largest inclusive time). The numbers depend on the machine: compare runs on the same machine only.
// usage: node tools/mep-perf.js [--sample modern|flat] [--json out.json] [--prof 8 (0 — no profile)] [--dist dir] [--w 960 --h 600] [--short] [--quiet]
// The 3D libraries are taken from THREE_DIR (a checkout of three.js r128) — the bench works without a network.
const fs = require('fs');
const path = require('path');
const http = require('http');
const arg = (k, d) => {
  const i = process.argv.indexOf('--' + k);
  return i < 0
    ? d
    : process.argv[i + 1] === undefined || process.argv[i + 1].startsWith('--')
      ? true
      : process.argv[i + 1];
};
const SAMPLE = arg('sample', 'modern');
const JSON_OUT = arg('json', '');
const PROF = +arg('prof', 8);
const QUIET = !!arg('quiet', false);
// without the profile: the timings of a run with the profiler on are longer, and its samples take the memory of the page
const NOPROF = PROF === 0;
const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
const DIST = path.resolve(arg('dist', path.join(__dirname, '..', 'dist')));
// the functions that only pass the time on (the event loop, the wrappers of the bench): left out of the list of causes
const SKIP = /^(\(root\)|\(program\)|\(idle\)|evaluate|anonymous|)$/;

/**
 * Starts the browser on the built page and returns { b, pg, cdp, srv }.
 * @returns {Promise<object>}
 */
async function start() {
  const { chromium } = require('/opt/node-tools/node_modules/playwright');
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
  const ctx = await b.newContext({ viewport: { width: +arg('w', 960), height: +arg('h', 600) } });
  const pg = await ctx.newPage();
  pg.on('pageerror', e => console.log('PAGEERR', e.message));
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
  await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
  const cdp = await ctx.newCDPSession(pg);
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 2000 });
  await pg.evaluate(() => {
    window.__LT = [];
    new PerformanceObserver(l => {
      for (const e of l.getEntries()) window.__LT.push([e.startTime, e.duration]);
    }).observe({ entryTypes: ['longtask'] });
    // waits until the scene is quiet: no 3D build in progress, two frames drawn
    window.__settle = async () => {
      const K = window.__kontur;
      const raf = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
      await raf();
      for (let i = 0; i < 4000 && K.perf.sync3DBusy && K.perf.sync3DBusy(); i++)
        await new Promise(r => setTimeout(r, 5));
      await raf();
      await raf();
      return performance.now();
    };
  });
  // the memory of the page: the largest resident size of a renderer process, sampled while the bench runs (MB)
  const R = { b, pg, cdp, srv, peak: 0 };
  const rss = () => {
    try {
      const out = require('child_process')
        .execSync("ps -eo rss,args | grep -- '--type=renderer' | grep -v grep")
        .toString();
      return Math.round(
        Math.max(
          0,
          ...out
            .trim()
            .split('\n')
            .map(l => +l.trim().split(/\s+/)[0])
        ) / 1024
      );
    } catch (e) {
      return 0;
    }
  };
  R.timer = setInterval(() => (R.peak = Math.max(R.peak, rss())), 400);
  return R;
}

/**
 * The functions with the largest inclusive time in a CPU profile (each function counted once per sample): [[name, ms], …].
 * @param {object} prof the profile of Profiler.stop
 * @param {number} n how many
 * @returns {Array<[string, number]>}
 */
function topOf(prof, n) {
  if (!prof) return [];
  const byId = new Map(prof.nodes.map(x => [x.id, x]));
  const parent = new Map();
  for (const x of prof.nodes) for (const c of x.children || []) parent.set(c, x.id);
  const incl = new Map();
  const dts = prof.timeDeltas || [];
  prof.samples.forEach((id, i) => {
    const dt = (dts[i + 1] != null ? dts[i + 1] : 0) / 1000;
    const seen = new Set();
    for (let k = id; k != null; k = parent.get(k)) {
      const fn = byId.get(k).callFrame.functionName;
      if (seen.has(fn) || SKIP.test(fn)) continue;
      seen.add(fn);
      incl.set(fn, (incl.get(fn) || 0) + dt);
    }
  });
  return [...incl.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([f, t]) => [f, Math.round(t)]);
}
/**
 * The time the main thread ran JavaScript (and its garbage collector) in a CPU profile, ms: the samples whose function is not the idle
 * loop or the browser itself ((program) — layout, painting, the wait for the software renderer of the 3D).
 * @param {object} prof the profile of Profiler.stop
 * @returns {number}
 */
function busyOf(prof) {
  if (!prof) return 0;
  const byId = new Map(prof.nodes.map(x => [x.id, x]));
  const dts = prof.timeDeltas || [];
  let t = 0;
  prof.samples.forEach((id, i) => {
    const fn = byId.get(id).callFrame.functionName;
    if (!/^\((idle|program|root)\)$/.test(fn)) t += (dts[i + 1] != null ? dts[i + 1] : 0) / 1000;
  });
  return Math.round(t);
}

/**
 * Measures one action: fn is evaluated in the page (it returns nothing or data), then the bench waits for the scene to settle.
 * @param {object} R the browser of start()
 * @param {string} name the name of the action
 * @param {Function} fn the action, run in the page by pg.evaluate(fn, a)
 * @param {*} [a] its argument
 * @returns {Promise<object>} { name, sync, total, long, longMax, top, data }
 */
async function measure(R, name, fn, a) {
  const { pg, cdp } = R;
  await pg.evaluate(() => window.__settle());
  R.peak = 0;
  if (!NOPROF) await cdp.send('Profiler.start');
  const t0 = await pg.evaluate(() => performance.now());
  const src = fn.toString();
  const out = await pg.evaluate(
    ([src, a]) => {
      const t = performance.now();
      // eslint-disable-next-line no-new-func
      const data = new Function('a', 'return (' + src + ')(a)')(a);
      return { sync: performance.now() - t, data };
    },
    [src, a]
  );
  const t1 = await pg.evaluate(() => window.__settle());
  const { profile } = NOPROF ? { profile: null } : await cdp.send('Profiler.stop');
  const lt = await pg.evaluate(([t0, t1]) => window.__LT.filter(x => x[0] >= t0 - 1 && x[0] <= t1), [t0, t1]);
  const r = {
    name,
    sync: Math.round(out.sync),
    total: Math.round(t1 - t0),
    long: Math.round(lt.reduce((s, x) => s + x[1], 0)),
    longMax: Math.round(Math.max(0, ...lt.map(x => x[1]))),
    top: topOf(profile, PROF),
    js: busyOf(profile),
    rss: R.peak,
    data: out.data
  };
  if (!QUIET) console.log(JSON.stringify(r));
  return r;
}

/**
 * The hover: real moves of the mouse over the 3D window near the ports of the assembly; the delay from the event to the end of the next
 * frame, and the time of the handler of the 3D window.
 * @param {object} R the browser
 * @returns {Promise<object>}
 */
async function hover(R) {
  const { pg, cdp } = R;
  const pts = await pg.evaluate(() => {
    const K = window.__kontur,
      M = K.mep;
    const r = K.V3.r.domElement.getBoundingClientRect();
    return M.MEPM.ed.ports
      .map(q => M.mepmProjW(M.mepmW().pt(q.p)))
      .filter(q => q && q.ok && q.x > 40 && q.y > 40 && q.x < r.width - 40 && q.y < r.height - 40)
      .filter(q => {
        const el = document.elementFromPoint(r.left + q.x, r.top + q.y);
        return el && el.tagName === 'CANVAS';
      })
      .slice(0, 12)
      .map(q => ({ x: r.left + q.x, y: r.top + q.y }));
  });
  await pg.evaluate(() => {
    window.__HV = [];
    const c = window.__kontur.V3.r.domElement;
    c.addEventListener(
      'pointermove',
      () => {
        const t = performance.now();
        requestAnimationFrame(() => setTimeout(() => window.__HV.push(performance.now() - t), 0));
      },
      true
    );
  });
  if (!NOPROF) await cdp.send('Profiler.start');
  const t0 = await pg.evaluate(() => performance.now());
  for (let k = 0; k < 3; k++)
    for (const p of pts) {
      await pg.mouse.move(p.x + 9, p.y + 7);
      await pg.mouse.move(p.x, p.y, { steps: 3 });
    }
  const t1 = await pg.evaluate(() => window.__settle());
  const { profile } = NOPROF ? { profile: null } : await cdp.send('Profiler.stop');
  const r = await pg.evaluate(
    ([t0, t1]) => {
      const h = window.__HV.slice().sort((a, b) => a - b);
      const lt = window.__LT.filter(x => x[0] >= t0 && x[0] <= t1);
      return {
        moves: h.length,
        med: Math.round(h[h.length >> 1] || 0),
        p90: Math.round(h[Math.floor(h.length * 0.9)] || 0),
        max: Math.round(h[h.length - 1] || 0),
        long: Math.round(lt.reduce((s, x) => s + x[1], 0)),
        longMax: Math.round(Math.max(0, ...lt.map(x => x[1])))
      };
    },
    [t0, t1]
  );
  r.name = 'hover';
  r.top = topOf(profile, PROF);
  r.js = busyOf(profile);
  if (!QUIET) console.log(JSON.stringify(r));
  return r;
}

/**
 * The frames of the animation of the simulation: frames per second (requestAnimationFrame) and renders of the 3D window per second over 3 s.
 * @param {object} R the browser
 * @returns {Promise<object>}
 */
async function fps(R) {
  const { pg, cdp } = R;
  if (!NOPROF) await cdp.send('Profiler.start');
  const r = await pg.evaluate(
    () =>
      new Promise(res => {
        const K = window.__kontur,
          V3 = K.V3;
        const r0 = V3.r.render.bind(V3.r);
        let n = 0,
          f = 0,
          rt = 0;
        V3.r.render = (...a) => {
          const t = performance.now();
          r0(...a);
          rt += performance.now() - t;
          n++;
        };
        const t0 = performance.now();
        const lt0 = window.__LT.length;
        const tick = () => {
          f++;
          if (performance.now() - t0 < 3000) requestAnimationFrame(tick);
          else {
            V3.r.render = r0;
            const s = (performance.now() - t0) / 1000;
            const lt = window.__LT.slice(lt0);
            res({
              fps: +(f / s).toFixed(1),
              renders: +(n / s).toFixed(1),
              renderMs: +(rt / Math.max(1, n)).toFixed(1),
              longMax: Math.round(Math.max(0, ...lt.map(x => x[1])))
            });
          }
        };
        requestAnimationFrame(tick);
      })
  );
  const { profile } = NOPROF ? { profile: null } : await cdp.send('Profiler.stop');
  r.name = 'anim';
  r.top = topOf(profile, PROF);
  r.js = busyOf(profile);
  if (!QUIET) console.log(JSON.stringify(r));
  return r;
}

/**
 * Runs the whole bench on one sample and returns the rows.
 * @param {string} sample the demo project
 * @returns {Promise<object[]>}
 */
async function bench(sample) {
  const R = await start();
  const { pg } = R;
  const rows = [];
  await pg.evaluate(s => {
    const K = window.__kontur;
    K.sample(s);
    if (s === 'flat') K.sewerGenerate();
    K.changed();
    K.setView('3d');
  }, sample);
  await pg.waitForFunction(
    () => {
      const K = window.__kontur;
      return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
    },
    null,
    { timeout: 400000 }
  );
  await pg.waitForTimeout(1500);
  // the assembly: the auto route opened in the mode (converted to POLO-KAL NG), the camera on it
  const info = await pg.evaluate(() => {
    const K = window.__kontur,
      M = K.mep;
    M.mepmEnter({ sys: 'polokal' });
    M.mepmFromAuto();
    const e = M.mepmAsm();
    return { parts: e ? e.parts.length : 0, id: e && e.id };
  });
  await pg.evaluate(() => window.__settle());
  if (!QUIET) console.log('converted: ' + info.parts + ' parts, peak rss ' + R.peak + ' MB');
  // the libraries of the parts load once (a first sight of a model), then the bench runs from the mode left
  await pg.waitForTimeout(3000);
  await pg.evaluate(() => {
    const K = window.__kontur,
      M = K.mep,
      W = M.mepmW(),
      e = M.mepmAsm();
    const pts = e.parts.map(p => W.pt(p.p));
    const lo = [0, 1, 2].map(i => Math.min(...pts.map(p => p[i]))),
      hi = [0, 1, 2].map(i => Math.max(...pts.map(p => p[i])));
    const c = lo.map((v, i) => (v + hi[i]) / 2),
      s = Math.max(hi[0] - lo[0], hi[1] - lo[1], 1500);
    const V3 = K.V3,
      t = new THREE.Vector3(...c);
    V3.ctl.target.copy(t);
    // the camera stays in the band of the surface quality of the start (farther than 7,5 m: view3d/quality.js), so the setup rebuilds nothing
    V3.cam.position.copy(t).add(new THREE.Vector3(-0.5, -1.0, 1.0).setLength(Math.max(1.5 * s, 8000)));
    V3.cam.lookAt(t);
    V3.ctl.update();
    V3.ctl.dispatchEvent({ type: 'change' });
    K.req3();
    M.mepmExit();
  });
  await pg.evaluate(() => window.__settle());
  await pg.waitForTimeout(1500);
  rows.push({ name: 'parts', sync: info.parts, total: 0, long: 0, longMax: 0, top: [] });
  rows.push(await measure(R, 'enter', id => window.__kontur.mep.mepmEnter({ asm: id }), info.id));
  rows.push(await hover(R));
  // a pipe of the assembly (the longest one) and its free port
  const pick = () => {
    const M = window.__kontur.mep,
      e = M.mepmAsm();
    const runs = e.parts.filter(p => p.k === 'run').sort((a, b) => b.prm.len - a.prm.len);
    return { pipe: runs[0] && runs[0].id, len: runs[0] && runs[0].prm.len };
  };
  const p = await pg.evaluate(pick);
  // the zoom to the assembly and back (the camera crosses the bands of the surface quality: 7,5 m and 2,2 m)
  const zoom = d => {
    const K = window.__kontur,
      V3 = K.V3;
    const v = V3.cam.position.clone().sub(V3.ctl.target).setLength(d);
    V3.cam.position.copy(V3.ctl.target).add(v);
    V3.ctl.update();
    V3.ctl.dispatchEvent({ type: 'change' });
    K.req3();
  };
  const d0 = await pg.evaluate(() => window.__kontur.V3.cam.position.distanceTo(window.__kontur.V3.ctl.target));
  rows.push(await measure(R, 'zoom-in', zoom, 1800));
  // the change of the quality is asked 450 ms after the camera stops
  await pg.waitForTimeout(700);
  rows.push(await measure(R, 'zoom-wait', () => 0));
  rows.push(await measure(R, 'zoom-out', zoom, d0));
  await pg.waitForTimeout(700);
  rows.push(await measure(R, 'zoom-wait2', () => 0));
  rows.push(await measure(R, 'select', id => window.__kontur.mep.MEPED.select([id]), p.pipe));
  rows.push(await measure(R, 'length', a => window.__kontur.mep.mepmPartLen(a.pipe, Math.round(a.len - 40)), p));
  rows.push(await measure(R, 'undo', () => window.__kontur.mep.mepmCmd('undo')));
  rows.push(await measure(R, 'redo', () => window.__kontur.mep.mepmCmd('redo')));
  rows.push(await measure(R, 'turn', id => window.__kontur.mep.mepmPartTurn(id, 15), p.pipe));
  if (arg('short', false)) {
    clearInterval(R.timer);
    await R.b.close();
    R.srv.close();
    return rows;
  }
  rows.push(await measure(R, 'undo2', () => window.__kontur.mep.mepmCmd('undo')));
  // the move: the selected pipe and what hangs on it by 50 mm sideways, as the command «Перенести» does it (V.op → asmMove)
  rows.push(
    await measure(
      R,
      'move',
      id => {
        const M = window.__kontur.mep,
          A = window.__kontur.asm,
          Y = M.mepmSys();
        M.MEPED.V.op(a => A.asmMove(Y.kit, a, [id], [0, 50, 0]));
      },
      p.pipe
    )
  );
  rows.push(await measure(R, 'undo3', () => window.__kontur.mep.mepmCmd('undo')));
  // the insert: an elbow of the palette into a free port (or a tee into the pipe when no port is free)
  rows.push(
    await measure(R, 'insert', () => {
      const K = window.__kontur,
        M = K.mep,
        Y = M.mepmSys(),
        e = M.mepmAsm();
      const q = K.asm.asmPortsW(e).find(x => x.free);
      const it = Y.palette().find(f => /^Отвод DN110 45/.test(f.n)) || Y.palette().find(f => /^Отвод/.test(f.n));
      if (!q) {
        const run = e.parts.find(x => x.k === 'run' && x.prm.d === 110);
        const tee = Y.palette().find(f => /^Тройник DN110/.test(f.n));
        M.MEPED.V.op(a =>
          M.mepmInsert(Y, a, { kind: tee.kind, prm: tee.prm }, { cut: run.id, s: run.prm.len / 2 }, 0, 0)
        );
        return 'tee';
      }
      M.MEPED.V.op(a => M.mepmInsert(Y, a, { kind: it.kind, prm: it.prm }, { part: q.part, port: q.id }, 0, 0));
      return 'elbow';
    })
  );
  rows.push(await measure(R, 'undo4', () => window.__kontur.mep.mepmCmd('undo')));
  for (const v of ['sys', 'str', 'all', 'fix'])
    rows.push(await measure(R, 'show:' + v, v => window.__kontur.mep.mepmShow(v), v));
  for (const v of ['room', 'level', 'house'])
    rows.push(await measure(R, 'scope:' + v, v => window.__kontur.mep.mepmScope(v), v));
  rows.push(
    await measure(R, 'sim:run', () => {
      const K = window.__kontur;
      K.sim.mepsimOpen && K.sim.mepsimOpen();
      K.sim.mepsimRun();
    })
  );
  rows.push(await fps(R));
  rows.push(await measure(R, 'length+sim', a => window.__kontur.mep.mepmPartLen(a.pipe, Math.round(a.len - 80)), p));
  rows.push(await measure(R, 'undo5', () => window.__kontur.mep.mepmCmd('undo')));
  rows.push(await measure(R, 'sim:stop', () => window.__kontur.sim.mepsimStop()));
  rows.push(await fps(R));
  rows[rows.length - 1].name = 'idle-frames';
  rows.push(await measure(R, 'exit', () => window.__kontur.mep.mepmExit()));
  clearInterval(R.timer);
  await R.b.close();
  R.srv.close();
  return rows;
}

if (require.main !== module) module.exports = { start, measure, hover, fps, topOf, busyOf };
else
  (async () => {
    const rows = await bench(SAMPLE);
    console.log('\n' + SAMPLE);
    for (const r of rows) {
      const t =
        r.name === 'hover'
          ? `med ${r.med} p90 ${r.p90} max ${r.max} ms`
          : r.fps != null
            ? `${r.fps} fps, ${r.renders} renders/s, ${r.renderMs} ms/render`
            : `sync ${r.sync} total ${r.total} js ${r.js || 0} ms`;
      console.log(
        r.name.padEnd(12),
        t.padEnd(44),
        `long ${r.long || 0}/${r.longMax || 0}`.padEnd(14),
        (r.top || []).map(x => x[0] + ' ' + x[1]).join(', ')
      );
    }
    if (JSON_OUT) fs.writeFileSync(JSON_OUT, JSON.stringify(rows, null, 1));
  })().catch(e => {
    console.error(e);
    process.exit(1);
  });
