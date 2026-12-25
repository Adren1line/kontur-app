// Layout audit of the interface: node tools/ui-audit.js [out.json] — opens the screens and every window of the program in the sizes of docs/UI-LAYOUT.md,
// measures cut texts, controls off the grid and spacings out of the scale (tests/browser/ui-measure.js) and prints a table of the numbers.
// The numbers and all the violations go to the JSON (default /tmp/ui-audit.json).
//   VPS=1440x900,390x844   only these sizes        SCENES=coll,prices   only these scenes (names of tests/browser/ui-scenes.js)
//   THEME=mac|dark|…       theme                   ZOOM=1.25            zoom of the browser (the page gets width / zoom)
//   SHOTS=<folder>         a picture of every scene (SHOTSBAD=1 — only of the scenes with violations); PREFIX — a prefix of the file names
//   LIST=1                 prints the violations themselves, not only the numbers
// Uses dist/ of the tree (UI_DIST=<folder> — another build, for «before»). One browser, one page per size.
const fs = require('fs'),
  path = require('path');
const A = require('../tests/browser/ui-audit.js');
const { measureLayout } = require('../tests/browser/ui-measure.js');
const { SCENES, openScene, closeScene } = require('../tests/browser/ui-scenes.js');
const OUT = process.argv[2] || '/tmp/ui-audit.json';
const VPS = (process.env.VPS || '1440x900,1280x720,1024x768,900x1180,390x844,360x640,844x390').split(',').map(s => s.split('x').map(Number));
const ZOOM = +(process.env.ZOOM || 1);
const ONLY = process.env.SCENES ? process.env.SCENES.split(',') : null;
const SHOTS = process.env.SHOTS;
const PER = 22;
(async () => {
  await A.start();
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  const all = [],
    miss = [];
  for (const [W, H] of VPS) {
    const w = Math.round(W / ZOOM),
      h = Math.round(H / ZOOM),
      touch = W <= 1024;
    const list = SCENES.filter(s => !ONLY || ONLY.includes(s.k));
    const tag = `${W}x${H}`;
    let pg = null,
      used = 0;
    /** A new page: the windows with pictures and 3D fill the memory, so a page serves PER scenes at most. */
    const fresh = async () => {
      if (pg) {
        pg.errs.forEach(e => miss.push(`${tag} page error: ${e}`));
        await Promise.race([pg.context().close().catch(() => {}), new Promise(r => setTimeout(r, 5000))]);
      }
      // the browser itself may have run out of memory: a new one then
      const opt = { touch, scene: 'villa', theme: process.env.THEME || 'mac', reduced: true };
      pg = await A.open(w, h, opt).catch(async () => {
        await A.stop().catch(() => {});
        await A.start();
        return A.open(w, h, opt);
      });
      used = 0;
    };
    /** One scene on the open page: opens it, measures, takes the picture, closes it. */
    const scene = async s => {
      const root = await openScene(pg, s);
      if (!root) miss.push(`${tag} ${s.k}`);
      else {
        const v = await pg.evaluate(measureLayout, { root, touch });
        v.forEach(x => all.push({ vp: tag, scene: s.k, ...x }));
        if (SHOTS && (!process.env.SHOTSBAD || v.length)) await pg.screenshot({ path: path.join(SHOTS, `${process.env.PREFIX || ''}${tag}-${s.k}.jpg`), type: 'jpeg', quality: 80 });
      }
      await closeScene(pg, s);
    };
    for (const s of list) {
      let tm;
      try {
        if (!pg || used >= PER || s.fresh) await fresh();
        used++;
        // a page that ran out of memory does not answer at all: no longer than 90 s for a scene
        await Promise.race([scene(s), new Promise((_, no) => (tm = setTimeout(() => no(new Error('no answer')), 90000)))]);
      } catch (e) {
        miss.push(`${tag} ${s.k}: ${e.message.split('\n')[0]}`);
        used = PER;
      } finally {
        clearTimeout(tm);
      }
    }
    if (pg) {
      pg.errs.forEach(e => miss.push(`${tag} page error: ${e}`));
      await pg.context().close().catch(() => {});
    }
  }
  await A.stop();
  fs.writeFileSync(OUT, JSON.stringify({ all, miss }, null, 1));
  const kinds = [...new Set(all.map(x => x.kind))].sort();
  const row = (n, l) => n.padEnd(16) + kinds.map(k => String(l.filter(x => x.kind === k).length || '·').padStart(9)).join('') + String(l.length).padStart(8);
  console.log(' '.repeat(16) + kinds.map(k => k.padStart(9)).join('') + '     all');
  for (const s of SCENES) {
    const l = all.filter(x => x.scene === s.k);
    if (l.length) console.log(row(s.k, l));
  }
  for (const [W, H] of VPS) console.log(row(`${W}x${H}`, all.filter(x => x.vp === `${W}x${H}`)));
  console.log(row('ALL', all));
  if (process.env.LIST) {
    const g = {};
    for (const x of all) (g[`${x.scene} | ${x.kind} | ${x.el} | ${x.d}`] = g[`${x.scene} | ${x.kind} | ${x.el} | ${x.d}`] || []).push(x.vp);
    for (const [k, v] of Object.entries(g)) console.log(k + ' | ' + v.join(' '));
  }
  if (miss.length) console.log('NOT OPENED / ERRORS:\n' + miss.join('\n'));
  process.exit(0);
})();
