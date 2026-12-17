// Visual regression of the plan and the 3D view for the demo projects (house, flat, villa).
// For each project: the plan (#cv) in four workspaces after zoomExtents, and the 3D view (#v3 canvas) from a fixed
// camera. `ref` saves the PNGs as the reference; `cur` saves them again and compares each with the reference inside
// the browser: a pixel counts as different when a channel differs by more than 24. A diff PNG (differing pixels red,
// the rest faded) goes to tests/visual/diff/. Exit 1 when an image differs by more than 0.05 % of its pixels.
// The PNGs live in tests/visual/ of THIS repo (gitignored); the build and the page come from the tree given.
// usage: node tools/visual.js ref <treeDir> [--samples modern] [--out <folder>]
//        node tools/visual.js cur <treeDir>
// --samples — only these demo projects (any kind of sample()); --out — the folder for the PNGs of this run instead of
// tests/visual/<mode> (new references to look at, without touching tests/visual/ref).
// The 3D libraries are taken from THREE_DIR (a checkout of three.js r128, default /tmp/three) — no network needed.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const MODE = process.argv[2];
const TREE = process.argv[3] ? path.resolve(process.argv[3]) : '';
if (!['ref', 'cur'].includes(MODE) || !TREE) {
  console.log('usage: node tools/visual.js ref|cur <treeDir>');
  process.exit(2);
}
const argOf = k => {
  const i = process.argv.indexOf('--' + k);
  return i < 0 ? '' : process.argv[i + 1] || '';
};
const SAMPLES = argOf('samples') ? argOf('samples').split(',') : ['house', 'flat', 'villa', 'modern'];
const WS = ['arch', 'elec', 'plumb', 'hvac'];
const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
const OUT = path.join(__dirname, '..', 'tests', 'visual');
const SHOTS = argOf('out') ? path.resolve(argOf('out')) : path.join(OUT, MODE);
const REF = path.join(OUT, 'ref');
const DIFF = path.join(OUT, 'diff');
const HTML = path.join(TREE, 'dist', 'kontur-offline.html');
const FAIL_PCT = 0.05;

function build() {
  for (const s of ['tools/build.js', 'tools/build-offline.js'])
    execFileSync(process.execPath, [s], { cwd: TREE, stdio: 'inherit' });
}

async function openPage(b) {
  const ctx = await b.newContext({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1 });
  const pg = await ctx.newPage();
  // a fixed sequence instead of Math.random: the same app run gives the same ids and layouts
  await pg.addInitScript(() => {
    let s = 12345;
    Math.random = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x80000000);
  });
  await pg.route(/^https?:\/\//, r => {
    const m = r.request().url().match(/three@0\.128\.0\/(.*)$/);
    if (m && fs.existsSync(path.join(THREE_DIR, m[1])))
      return r.fulfill({ body: fs.readFileSync(path.join(THREE_DIR, m[1])), contentType: 'application/javascript' });
    return r.abort();
  });
  pg.on('pageerror', e => console.log('PAGEERR', e.message));
  await pg.goto('file://' + HTML);
  await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
  // no transitions or animations; the pointer stays off the canvases
  await pg.addStyleTag({
    content: '*,*::before,*::after{transition:none!important;animation:none!important;caret-color:transparent!important}'
  });
  await pg.mouse.move(1, 1);
  return pg;
}

async function shootSample(b, sample) {
  const pg = await openPage(b);
  await pg.evaluate(s => {
    const K = window.__kontur;
    K.sample(s);
    K.changed();
  }, sample);
  await pg.waitForTimeout(2500);
  for (const ws of WS) {
    await pg.evaluate(w => {
      const K = window.__kontur;
      K.setWS(w);
      K.wsView.all = false;
      K.zoomExtents();
      K.render();
    }, ws);
    await pg.waitForTimeout(400);
    await pg.locator('#cv').screenshot({ path: path.join(SHOTS, `plan-${sample}-${ws}.png`) });
  }
  await pg.click('[data-v="3d"]');
  await pg.waitForFunction(
    () => {
      const K = window.__kontur;
      return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
    },
    null,
    { timeout: 400000 }
  );
  // fixed camera: looks at the centre of the model box from a fixed direction, distance from its size
  await pg.evaluate(() => {
    const V3 = window.__kontur.V3;
    const box = new THREE.Box3().setFromObject(V3.root);
    const c = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const D = Math.max(size.x, size.y, size.z) || 10000;
    const dir = new THREE.Vector3(-0.55, -0.75, 0.6).normalize();
    V3.ctl.target.copy(c);
    V3.cam.position.copy(c).addScaledVector(dir, D * 1.3);
    V3.cam.lookAt(c);
    V3.ctl.update();
    V3.ctl.dispatchEvent({ type: 'change' });
  });
  await pg.waitForTimeout(1500);
  await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
  await pg.locator('[data-visual3d]').screenshot({ path: path.join(SHOTS, `3d-${sample}.png`) });
}

// compares two PNGs (data URLs) inside the browser; returns the count of differing pixels and the diff image
async function compareIn(pg, a, b) {
  return pg.evaluate(
    async ([a, b]) => {
      const load = src =>
        new Promise((res, rej) => {
          const i = new Image();
          i.onload = () => res(i);
          i.onerror = rej;
          i.src = src;
        });
      const [A, B] = await Promise.all([load(a), load(b)]);
      if (A.width !== B.width || A.height !== B.height)
        return { size: [A.width, A.height, B.width, B.height] };
      const w = A.width,
        h = A.height;
      const px = img => {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const x = c.getContext('2d');
        x.drawImage(img, 0, 0);
        return x.getImageData(0, 0, w, h).data;
      };
      const da = px(A),
        db = px(B);
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const cx = c.getContext('2d');
      const out = cx.createImageData(w, h);
      const o = out.data;
      let n = 0;
      for (let i = 0; i < da.length; i += 4) {
        const d = Math.max(
          Math.abs(da[i] - db[i]),
          Math.abs(da[i + 1] - db[i + 1]),
          Math.abs(da[i + 2] - db[i + 2])
        );
        if (d > 24) {
          n++;
          o[i] = 255;
          o[i + 1] = 0;
          o[i + 2] = 0;
        } else {
          for (let k = 0; k < 3; k++) o[i + k] = 255 - (255 - da[i + k]) * 0.25;
        }
        o[i + 3] = 255;
      }
      cx.putImageData(out, 0, 0);
      return { n, total: w * h, diff: c.toDataURL('image/png') };
    },
    [a, b]
  );
}

const dataUrl = f => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');

(async () => {
  const t0 = Date.now();
  const { chromium } = require('/opt/node-tools/node_modules/playwright');
  if (!fs.existsSync(path.join(THREE_DIR, 'build'))) console.log('! THREE_DIR not found — 3D will not load');
  build();
  for (const d of [OUT, SHOTS, REF, DIFF]) fs.mkdirSync(d, { recursive: true });
  // with --samples only the pictures of those demo projects are cleared: the references of the others (not in git) stay
  for (const f of fs.readdirSync(SHOTS)) if (!argOf('samples') || SAMPLES.some(k => f.endsWith('-' + k + '.png'))) fs.unlinkSync(path.join(SHOTS, f));
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    for (const s of SAMPLES) {
      console.log('shooting', s);
      await shootSample(b, s);
    }
  } finally {
    await b.close();
  }
  const names = fs.readdirSync(SHOTS).filter(f => f.endsWith('.png')).sort();
  if (MODE === 'ref') {
    console.log(`saved ${names.length} reference images to ${SHOTS}`);
    console.log(`time ${((Date.now() - t0) / 1000).toFixed(0)} s`);
    return;
  }
  for (const f of fs.readdirSync(DIFF)) fs.unlinkSync(path.join(DIFF, f));
  const cb = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await cb.newPage();
  await pg.setContent('<!doctype html><html><body></body></html>');
  const rows = [];
  let bad = false;
  for (const f of names) {
    const refFile = path.join(REF, f);
    if (!fs.existsSync(refFile)) {
      rows.push({ f, note: 'no reference' });
      bad = true;
      continue;
    }
    const r = await compareIn(pg, dataUrl(refFile), dataUrl(SHOTS + '/' + f));
    if (r.size) {
      rows.push({ f, note: `size ${r.size.join('x')}` });
      bad = true;
      continue;
    }
    const pct = (100 * r.n) / r.total;
    if (r.n > 0) fs.writeFileSync(path.join(DIFF, f), Buffer.from(r.diff.split(',')[1], 'base64'));
    const fail = pct > FAIL_PCT;
    if (fail) bad = true;
    rows.push({ f, n: r.n, pct: pct.toFixed(4), note: fail ? 'FAIL' : 'ok' });
  }
  await cb.close();
  const w = Math.max(...rows.map(r => r.f.length));
  console.log('image'.padEnd(w), 'diff px'.padStart(10), '%'.padStart(10), ' ');
  for (const r of rows)
    console.log(
      r.f.padEnd(w),
      String(r.n ?? '').padStart(10),
      String(r.pct ?? '').padStart(10),
      ' ',
      r.note || ''
    );
  console.log(`threshold ${FAIL_PCT} %, time ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  if (bad) process.exitCode = 1;
})().catch(e => {
  console.error(e);
  process.exitCode = 2;
});
