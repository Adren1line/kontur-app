// Speed bench: opens the built program in a headless browser, loads a sample project (and its copies ×2, ×4 side by
// side), measures the plan frame, the cursor, one edit (the frame right after it, long tasks of the page) and the
// 3D scene, and prints one table. The numbers depend on the machine: compare runs on the same machine only.
// usage: node tools/perf.js [--sample villa|modern|house|flat] [--scale 1,2,4] [--no3d] [--md docs/PERF.md --label v59.21]
// The 3D libraries are taken from THREE_DIR (a checkout of three.js r128) — the bench works without a network.
const fs = require('fs');
const path = require('path');
const arg = (k, d) => {
  const i = process.argv.indexOf('--' + k);
  return i < 0 ? d : process.argv[i + 1] === undefined || process.argv[i + 1].startsWith('--') ? true : process.argv[i + 1];
};
const SAMPLE = arg('sample', 'villa');
const SCALES = String(arg('scale', '1')).split(',').map(Number);
const NO3D = !!arg('no3d', false);
const MD = arg('md', '');
const LABEL = arg('label', '');
const THREE_DIR =
  process.env.THREE_DIR ||
  ['/tmp/three', path.join(__dirname, '..', 'node_modules', 'three')].find(p => fs.existsSync(p + '/build')) ||
  '';
const HTML = path.join(__dirname, '..', 'dist', 'kontur-offline.html');

async function start(chromium) {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 1500, height: 950 } });
  await pg.route(/^https?:\/\//, r => {
    const m = r.request().url().match(/three@0\.128\.0\/(.*)$/);
    if (m && THREE_DIR && fs.existsSync(THREE_DIR + '/' + m[1]))
      return r.fulfill({ body: fs.readFileSync(THREE_DIR + '/' + m[1]), contentType: 'application/javascript' });
    return r.abort();
  });
  pg.on('pageerror', e => console.log('PAGEERR', e.message));
  await pg.goto('file://' + HTML);
  await pg.waitForTimeout(2500);
  return { b, pg };
}

async function plan(pg, scale) {
  await pg.evaluate(
    ({ SAMPLE, scale }) => {
      const K = window.__kontur;
      K.sample(SAMPLE);
      // copies side by side: every element JSON-cloned and shifted along X by the plan width
      if (scale > 1) {
        const S = K.S;
        let x0 = Infinity,
          x1 = -Infinity;
        for (const e of S.ents) for (const p of K.perf.pts(e)) (x0 = Math.min(x0, p.x)), (x1 = Math.max(x1, p.x));
        const W = x1 - x0 + 3000,
          base = S.ents.slice();
        for (let k = 1; k < scale; k++) {
          const map = new Map();
          for (const e of base) map.set(e.id, S.nextId++);
          for (const e of base) {
            const c = JSON.parse(JSON.stringify(e), (key, v) =>
              v && typeof v === 'object' && typeof v.x === 'number' && typeof v.y === 'number' ? { ...v, x: v.x + W * k } : v
            );
            c.id = map.get(e.id);
            for (const f of ['host', 'wall', 'parent', 'room', 'dev', 'from', 'to'])
              if (typeof c[f] === 'number' && map.has(c[f])) c[f] = map.get(c[f]);
            S.ents.push(c);
          }
        }
      }
      K.changed();
      K.zoomExtents && K.zoomExtents();
    },
    { SAMPLE, scale }
  );
  await pg.waitForTimeout(6000);
  const r0 = await pg.evaluate(async () => {
    const K = window.__kontur,
      Pf = K.perf,
      S = K.S,
      out = {};
    const T = (n, f) => {
      const t0 = performance.now();
      for (let i = 0; i < n; i++) f();
      return +((performance.now() - t0) / n).toFixed(1);
    };
    out.elements = S.ents.length;
    K.wsView.all = true;
    K.render();
    out.frame_all = T(15, () => K.render());
    K.wsView.all = false;
    K.setWS('arch');
    out.frame_arch = T(15, () => K.render());
    const v0 = { ...K.view };
    K.view.k *= 6;
    K.wsView.all = true;
    out.frame_zoom6 = T(15, () => K.render());
    Object.assign(K.view, v0);
    out.cursor = T(30, () => Pf.updateCursor(300 + Math.random() * 700, 200 + Math.random() * 500));
    out.snapshot_KB = Math.round(Pf.snapshot().length / 1024);
    return out;
  });
  await pg.waitForTimeout(1500);
  // one edit: a wall end moved by 1 mm, as a command does it — in a task of its own, so the long tasks counted
  // after it are the edit's (the observer also reports the task it was started in)
  const ed = await pg.evaluate(
    () =>
      new Promise(res => {
        const K = window.__kontur,
          S = K.S,
          out = {},
          longs = [];
        new PerformanceObserver(l => {
          for (const e of l.getEntries()) longs.push(Math.round(e.duration));
        }).observe({ entryTypes: ['longtask'] });
        setTimeout(() => {
          const w = S.ents.find(e => e.type === 'wall');
          let t0 = performance.now();
          K.perf.pushUndo();
          w.b = { ...w.b, x: w.b.x + 1 };
          K.changed();
          out.edit_sync = +(performance.now() - t0).toFixed(1);
          t0 = performance.now();
          K.render();
          out.frame_after_edit = +(performance.now() - t0).toFixed(1);
          setTimeout(() => {
            out.longest_task = longs.length ? Math.max(...longs) : 0;
            out.long_tasks = longs.join(' ');
            res(out);
          }, 2500);
        }, 300);
      })
  );
  return { ...r0, ...ed };
}

async function three(pg) {
  const t0 = Date.now();
  const longs = await pg.evaluate(() => {
    window.__longs = [];
    new PerformanceObserver(l => {
      for (const e of l.getEntries()) window.__longs.push(Math.round(e.duration));
    }).observe({ entryTypes: ['longtask'] });
    return 0;
  });
  void longs;
  await pg.click('[data-v="3d"]');
  await pg.waitForFunction(() => {
      const K = window.__kontur;
      return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
    }, null, { timeout: 400000 });
  await pg.waitForTimeout(1500);
  return pg.evaluate(t => {
    const K = window.__kontur,
      V3 = K.V3;
    let draw = 0,
      tris = 0;
    const mats = new Set();
    V3.root.traverse(o => {
      if (o.isMesh || o.isLineSegments) {
        draw++;
        mats.add(o.material && o.material.uuid);
        const g = o.geometry;
        if (o.isMesh && g) tris += (g.index ? g.index.count : g.attributes.position ? g.attributes.position.count : 0) / 3;
      }
    });
    return {
      enter3d_s: +((Date.now() - t) / 1000).toFixed(1),
      build3d_ms: K.perf.s3Stat ? K.perf.s3Stat.sumMs : '',
      build3d_slice_max: K.perf.s3Stat ? K.perf.s3Stat.maxMs : '',
      longest_task_3d: Math.max(0, ...window.__longs),
      drawables: draw,
      triangles_k: Math.round(tris / 1000),
      materials: mats.size
    };
  }, t0);
}

(async () => {
  const { chromium } = require('playwright');
  if (!THREE_DIR) console.log('! THREE_DIR not found — 3D will not load');
  const rows = [];
  for (const sc of SCALES) {
    const { b, pg } = await start(chromium);
    const r = { scale: '×' + sc, ...(await plan(pg, sc)) };
    if (!NO3D && THREE_DIR) Object.assign(r, await three(pg));
    rows.push(r);
    await b.close();
  }
  const keys = [...new Set(rows.flatMap(Object.keys))];
  const w = Math.max(...keys.map(k => k.length));
  for (const k of keys) console.log(k.padEnd(w), ...rows.map(r => String(r[k] ?? '').padStart(12)));
  if (MD) {
    const head = `\n## ${LABEL || new Date().toISOString().slice(0, 10)} · ${SAMPLE}\n\n| | ${rows.map(r => r.scale).join(' | ')} |\n|---|${rows.map(() => '---').join('|')}|\n`;
    const body = keys
      .filter(k => k !== 'scale')
      .map(k => `| ${k} | ${rows.map(r => r[k] ?? '').join(' | ')} |`)
      .join('\n');
    fs.appendFileSync(MD, head + body + '\n');
  }
})();
