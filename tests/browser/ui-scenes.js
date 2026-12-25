// The screens and windows for the layout audit (tools/ui-audit.js, test 1900-ux1): how each of them is opened and which element is measured.
// A scene is { k: name, root: selector of the measured element (default — the upper open window), open(arg) — a page-side function,
// menu: 'text of a menu item' instead of open, tab: number of the tab of the window, form: 'phone' | 'desk' — only there }.
const byType = f => `(() => { const K = window.__kontur, S = K.S; const e = S.ents.find(${f}); return e; })()`;
const ent = (k, f, o = {}) => ({ ...o, k, js: `(() => { const K = window.__kontur, e = ${byType(f)}; if (!e) return; ${o.js || ''} })()` });
const props = (k, f) => ({
  k: 'props-' + k,
  root: '#side',
  js: `(() => { const K = window.__kontur; K.setWS('arch'); ${f ? `const e = K.S.ents.find(${f}); if (e) K.selectAndShow(e.id);` : 'K.S.sel.clear();'} K.updateProps();
    if (!document.getElementById('side').classList.contains('open')) document.getElementById('sideTog').click();
    document.querySelectorAll('#props details.cfg').forEach(d => (d.open = true)); })()`
});
const obj = (k, f) => ent('obj-' + k, f, { js: 'K.openObj(e);' });
const lay = v => `const b = document.createElement('button'); b.dataset.lay = v; document.body.appendChild(b); b.click(); b.remove();`.replace('= v', '= ' + v);
const mep = (t, sub) => ({ k: 'mep-' + t + (sub === undefined ? '' : '-' + sub), js: `window.__kontur.openMEP('${t}')`, sub });
const SCENES = [
  { k: 'frame', root: '#app > :not(#stage), #v3bar, #dock, #status', js: '1' },
  { k: 'frame3d', root: '#app > :not(#stage), #v3bar, #dock, #status', js: `window.__kontur.setView('3d')`, wait: 1200, after: `window.__kontur.setView('plan')` },
  { k: 'spec', root: '#spec', js: `window.__kontur.setView('spec')`, wait: 900, after: `window.__kontur.setView('plan')` },
  ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => ({ k: 'menu' + i, root: '#mbmenu', mi: i })),
  { k: 'pop-issues', root: '#issPop', click: '#bIss' },
  { k: 'pop-layers', root: '#layersPop', click: '#lcMore' },
  { k: 'pop-levels', root: '#flymenu', click: '#lvName' },
  { k: 'pop-modes', root: '.pop, .hpop', click: '#bModes' },
  { k: 'pop-lsw', root: '#lswPop', click: '#v3bar .lswbtn', fb: 1 },
  { k: 'pop-view', root: '.v3menu', click: '#v3bar .fbp:nth-of-type(2) .v3g', fb: 1 },
  { k: 'pop-ceil', js: `window.__kontur.setView('3d')`, wait: 900, root: '.v3menu', click: '#v3bar .fbp:nth-of-type(4) .v3g', fb: 1 },
  { k: 'pop-show', js: `window.__kontur.setView('3d')`, wait: 900, root: '.v3menu', click: '#v3bar .fbp:nth-of-type(5) .v3g', fb: 1 },
  { k: 'pop-ws', root: '.wslist, #wsMenu, #popmenu', click: '#wsBtn' },
  { k: 'pop-dock', root: '#popmenu', click: '#dockMore' },
  { k: 'pop-modesmore', root: '#popmenu', click: '#smMore' },
  ...['draft', 'arch', 'gkl', 'int', 'elec', 'plumb', 'hvac', 'views', 'proj'].map(w => ({ k: 'pal-' + w, root: '#tools, #wsPlaque', js: `window.__kontur.setWS('${w}')`, after: `window.__kontur.setWS('arch')` })),
  { k: 'cmdphone', root: '#cmdline', click: '#dockKb' },
  props('none'),
  ...Object.entries({
    wall: `e => e.type === 'wall'`, door: `e => e.type === 'door'`, window: `e => e.type === 'window'`, room: `e => e.type === 'floorz'`, ceil: `e => e.type === 'ceil' && e.kind === 'gkl'`,
    slab: `e => e.type === 'slab'`, roof: `e => e.type === 'roof'`, glass: `e => e.type === 'glass'`, mirror: `e => e.type === 'mirror'`, ufh: `e => e.type === 'ufh'`, kitchen: `e => e.type === 'kitchen'`,
    casework: `e => e.type === 'casework'`, cab: `e => e.type === 'cab'`, molding: `e => e.type === 'molding'`, curtain: `e => e.type === 'curtain'`, rad: `e => e.type === 'rad'`, coll: `e => e.kind === 'manifold'`,
    boiler: `e => e.kind === 'boiler'`, sink: `e => e.kind === 'sink'`, wc: `e => e.kind === 'wcinst'`, panel: `e => e.kind === 'panel'`, light: `e => e.kind === 'lspot'`, sock: `e => e.kind === 'sock2'`,
    sw: `e => e.kind === 'sw2'`, track: `e => e.type === 'track'`, wire: `e => e.type === 'wire'`, pipe: `e => e.type === 'pipe'`, duct: `e => e.type === 'duct'`, hvu: `e => e.type === 'hvu'`, ac: `e => e.type === 'ac'`,
    dim: `e => e.type === 'dim'`, text: `e => e.type === 'text'`, sect: `e => e.type === 'sect'`, note: `e => e.type === 'note'`
  }).map(([k, f]) => props(k, f)),
  obj('door', `e => e.type === 'door'`),
  obj('window', `e => e.type === 'window'`),
  obj('wc', `e => e.kind === 'wcinst'`),
  obj('rad', `e => e.type === 'rad'`),
  obj('light', `e => e.kind === 'lspot'`),
  obj('sink', `e => e.kind === 'sink'`),
  obj('wall', `e => e.type === 'wall'`),
  mep('el'), mep('vt'), mep('coll'), mep('com'),
  mep('panel', 0), mep('panel', 1), mep('panel', 2), mep('panel', 3), mep('panel', 4),
  ...[0, 1, 2, 3, 4, 5].map(i => ({ k: 'air-' + i, js: `(() => { const b = document.createElement('button'); b.dataset.avopen = 'air'; document.body.appendChild(b); b.click(); b.remove(); })()`, tab: i })),
  { k: 'catalog', js: 'window.__kontur.openCatalog()', wait: 900 },
  { k: 'sanlib', js: 'window.__kontur.openSanLib()', wait: 700 },
  { k: 'walltypes', js: 'window.__kontur.openWT()' },
  { k: 'profiles', js: 'window.__kontur.openProfiles()' },
  { k: 'views', js: 'window.__kontur.openViews()' },
  { k: 'skins', item: 'Свои модели изделий…', wait: 700 },
  { k: 'textstyles', js: 'window.__kontur.openTextStyles()' },
  { k: 'help', js: 'window.__kontur.openHelp()' },
  { k: 'vault', item: 'Защита паролем…' },
  { k: 'cadexport', item: 'Экспорт в DWG / DXF…' },
  { k: 'prices', item: 'Цены спецификации…' },
  { k: 'ved', js: 'window.__kontur.openVed({})', wait: 900 },
  { k: 'about', item: 'О программе' },
  { k: 'ui', item: 'Интерфейс…' },
  { k: 'arnotes', item: 'Заметки с объекта…', root: '#arnDlg' },
  { k: 'levels', js: 'window.__kontur.openLevels()' },
  { k: 'specalbum', js: 'window.__kontur.openSpecAlbum()' },
  { k: 'albumeditor', js: 'window.__kontur.openAlbumEditor()' },
  { k: 'stage', click: '#stgMore', root: '#stageMenu, #popmenu' },
  { k: 'stagemenu', click: '#stageBtn', root: '#stageMenu' },
  { k: 'array', js: `(() => { const K = window.__kontur; const e = K.S.ents.find(e => e.type === 'cab'); K.S.sel.clear(); K.S.sel.add(e.id); K.startCmd('array'); })()`, root: '#arraymenu' },
  { k: 'matchprop', js: `(() => { const K = window.__kontur; const e = K.S.ents.find(e => e.type === 'wall'); K.S.sel.clear(); K.S.sel.add(e.id); K.startCmd('matchprop'); })()`, root: '#mpmenu', click: '[data-mpset], [data-opt]' },
  { k: 'finish', js: `window.__kontur.startCmd('finish')`, root: '#finpop' },
  ent('floorparts', `e => e.type === 'floorz'`, { js: 'K.fpOpen(e);', root: '#fppop' }),
  ent('kitchen', `e => e.type === 'kitchen'`, { js: 'K.openKitchen(e.id);', wait: 900 }),
  ent('island', `e => e.type === 'kisland'`, { js: 'K.openKitchen(e.id);', wait: 900 }),
  ent('casework', `e => e.type === 'casework'`, { js: 'K.openCasework(e.id);', wait: 900 }),
  ent('furndraw', `e => e.type === 'kitchen'`, { js: `K.openFurnDraw('kitchen', e.id);`, wait: 900 }),
  ent('molding', `e => e.type === 'molding'`, { js: 'K.openMoldingEditor(e);' }),
  ent('layfloor', `e => e.type === 'floorz'`, { js: lay('"view:floor:" + e.id'), wait: 700 }),
  { k: 'solid', js: `(() => { const K = window.__kontur, P = K.P; const e = K.S.ents.find(e => e.type === 'solid') || K.addEnt(K.newSolid([P(0, 0), P(1200, 0), P(1200, 600), P(0, 600)])); K.openSolidEditor(e); })()`, wait: 700 },
  ent('glass', `e => e.type === 'glass'`, { js: `K.setWS('arch'); K.selectAndShow(e.id); K.updateProps();`, click: '#props [data-xa="gview"]', wait: 500 }),
  { k: 'ar', js: `(() => { const K = window.__kontur; for (const [n, x, y] of [['A', 1000, 1000], ['B', 3000, 1000], ['C', 1000, 3000]]) K.addEnt({ type: 'arpt', n, p: K.P(x, y), layer: 'Аннотации' }); K.arStart(); })()`, root: '#arView', wait: 1500, fresh: 1 },
  { k: 'sheet', root: '#side', js: `(() => { const K = window.__kontur; if (!K.S.sheets || !K.S.sheets.length) K.addStarterSet(); K.S.sel.clear(); K.setWS('proj'); if (!document.getElementById('side').classList.contains('open')) document.getElementById('sideTog').click(); })()`, wait: 1000, fresh: 1 },
  { k: 'shtpl', pre: 'sheet', click: '[data-sa="tpl"]' },
  { k: 'stamp', pre: 'shtpl', click: '#shStampEd', wait: 500 }
];
/** Runs a click on the first visible match of a selector (a page-side click: it works in a closed panel too). */
const click = (pg, s) => pg.evaluate(s => { const l = [...document.querySelectorAll(s)]; const e = l.find(x => x.getBoundingClientRect().width > 0) || l[0]; if (e) e.click(); return !!e; }, s);
/** Opens a scene and returns the selector of the element to measure, or null when it did not open. */
async function openScene(pg, s) {
  if (s.pre) await openScene(pg, SCENES.find(x => x.k === s.pre));
  const phone = await pg.evaluate(() => document.documentElement.dataset.form === 'phone');
  if (s.mi !== undefined || s.item) {
    if (phone) await click(pg, '#bMenu');
    const find = s.item
      ? await pg.evaluate(async t => {
          // the bar is drawn anew at every press: the buttons are asked for by their numbers
          for (const i of [...document.querySelectorAll('[data-mi]')].map(b => b.dataset.mi)) {
            document.querySelector(`[data-mi="${i}"]`).click();
            await new Promise(r => setTimeout(r, 60));
            const x = [...document.querySelectorAll('#mbmenu button')].find(q => q.textContent.trim().startsWith(t));
            if (x) return (x.click(), true);
          }
          return false;
        }, s.item)
      : await click(pg, `[data-mi="${s.mi}"]`);
    if (!find) return null;
  }
  if (s.fb && phone) await click(pg, '#v3bar .fbpbtn');
  if (s.js && !s.item) await pg.evaluate(s.js);
  if (s.click) {
    await pg.waitForTimeout(150);
    if (!(await click(pg, s.click)) && !s.js) return null;
  }
  await pg.waitForTimeout(s.wait || 350);
  if (s.tab !== undefined || s.sub !== undefined) {
    const n = s.tab !== undefined ? s.tab : s.sub;
    const ok = await pg.evaluate(([n, sub]) => { const d = [...document.querySelectorAll('.modal:not([hidden])')].pop(); const b = d && [...d.querySelectorAll(sub ? '.wtabs.sub button' : '.win-tabs:not(.sub) button')].filter(x => x.getBoundingClientRect().width)[n]; if (b) b.click(); return !!b; }, [n, s.tab === undefined]);
    if (!ok) return null;
    await pg.waitForTimeout(400);
  }
  return pg.evaluate(r => {
    if (r) return [...document.querySelectorAll(r)].some(e => !e.hidden && e.getBoundingClientRect().width > 2) ? r : null;
    const m = [...document.querySelectorAll('.modal:not([hidden])')].filter(e => e.getBoundingClientRect().width > 2).sort((a, b) => (+getComputedStyle(a).zIndex || 0) - (+getComputedStyle(b).zIndex || 0)).pop();
    return m ? '#' + m.id : null;
  }, s.root || null);
}
/** Closes everything a scene opened: windows, menus, a running command, AR. */
async function closeScene(pg, s) {
  if (s && s.after) await pg.evaluate(s.after);
  await pg.evaluate(() => {
    const K = window.__kontur;
    const x = document.querySelector('#arView [data-ar="exit"], #arView [data-ar="close"], #arView .arx');
    if (x) x.click();
    document.querySelectorAll('.modal:not([hidden]), .win-float:not([hidden])').forEach(m => { const b = m.querySelector('[data-win="close"]'); if (b) b.click(); m.hidden = true; });
    const lsw = document.getElementById('lswPop');
    if (lsw) lsw.hidden = true;
    if (K.setView && document.body.classList.contains('mode-spec')) K.setView('plan');
  });
  await pg.keyboard.press('Escape');
  await pg.keyboard.press('Escape');
  await pg.evaluate(() => {
    const K = window.__kontur;
    if (document.querySelector('#v3.on, body.v3d')) K.setView('plan');
    document.querySelectorAll('.modal:not([hidden])').forEach(m => (m.hidden = true));
    if (document.documentElement.classList.contains('mopen')) document.getElementById('bMenu').click();
    if (document.getElementById('side').classList.contains('open')) document.getElementById('sideTog').click();
    const v = document.querySelector('#v3bar.fbopen .fbpbtn');
    if (v) v.click();
  });
  await pg.evaluate(() => window.__kontur.setView('plan'));
  await pg.waitForTimeout(120);
}
module.exports = { SCENES, openScene, closeScene };
