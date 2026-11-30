/** Reads the interface metadata from the built program (dist/kontur-offline.html) for docs/KONTUR.md. */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 1500, height: 950 } });
  await pg.route(/^https?:/, r => r.abort());
  pg.on('pageerror', e => console.log('PAGEERR', e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../dist/kontur-offline.html')); await pg.waitForTimeout(2000);
  const r = await pg.evaluate(async () => {
    const K = window.__kontur, M = K.meta(), S = K.S;
    const fn = v => (typeof v === 'function' ? 'ƒ' : v);
    const XT = {};
    for (const k in M.XT) { const t = M.XT[k]; XT[k] = { layer: t.layer || null, hosted: !!t.hosted, net: typeof t.net === 'string' ? t.net : t.net ? 'ƒ' : null, struct: !!t.struct, anno: !!t.anno, has: Object.keys(t).filter(x => typeof t[x] === 'function') }; }
    const CMDS = {}; for (const k in M.CMDS) CMDS[k] = { t: M.CMDS[k].t, a: M.CMDS[k].a };
    const MENUS = M.MENUS.map(m => ({ n: m.n, it: (m.it || []).map(i => (i === '-' ? '-' : { h: i.h, n: i.n, k: i.k, sub: i.sub ? i.sub.map(s => s && s.n) : undefined })) }));
    const GRP = {}; for (const k in M.GRP) GRP[k] = { n: M.GRP[k].n, m: Array.isArray(M.GRP[k].m) ? M.GRP[k].m : (M.GRP[k].m() || []).map(x => x.n) };
    const types = {}; for (const e of S.ents) types[e.type] = (types[e.type] || 0) + 1;
    const ex = {}; for (const e of S.ents) if (!ex[e.type]) ex[e.type] = Object.keys(e);
    const top = Object.keys(S).map(k => [k, Array.isArray(S[k]) ? 'array' : typeof S[k]]);
    const x = Object.keys(S.x || {});
    const layers = S.layers.map(l => l.name || l.n);
    const DEVK = {}; for (const k in M.DEVK) DEVK[k] = { f: M.DEVK[k].f, n: M.DEVK[k].n, kw: M.DEVK[k].kw, mount: M.DEVK[k].mount, pw: M.DEVK[k].pw };
    // checks of the sample
    K.setWS('elec'); await new Promise(r => setTimeout(r, 300));
    const tabs = [...document.querySelectorAll('button')].filter(b => /Проверки/.test(b.textContent));
    if (tabs[0]) tabs[0].click(); await new Promise(r => setTimeout(r, 400));
    const side = document.querySelector('#side') || document.body;
    const issues = (document.querySelector('#rp') || side).innerText.slice(0, 6000);
    const wsbar = [...document.querySelectorAll('#wsbar button')].map(b => b.textContent.trim());
    const views = [...document.querySelectorAll('button')].map(b => b.textContent.trim()).filter(t => /^(План|План \+ 3D|3D|Спецификация)$/.test(t));
    const status = (document.querySelector('#status') || {}).innerText || '';
    return { WSDEF: M.WSDEF, TT: M.TT, TLBL: M.TLBL, HELP: M.HELP, CMDHELP: M.CMDHELP, CMDS, MENUS, TN: M.TN, DEVK, FAMS: M.FAMS, SHORT: M.SHORT, WCAT: M.WCAT, XT, GRP, GRPL: M.GRPL, types, ex, top, x, layers, issues, wsbar, views, status, elec: S.elec, vent: S.vent };
  });
  fs.mkdirSync(path.dirname(process.argv[2]), { recursive: true });
  fs.writeFileSync(process.argv[2], JSON.stringify(r, null, 1));
  await b.close();
})();
