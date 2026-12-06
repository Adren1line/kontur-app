// the recomposed window (docs/UI-LAYOUT.md): every old element keeps its id and moved to a new place;
// the burger holds «Файл»; the checks chip shows the count; the layer chip shows the current layer and switches its
// visibility and lock; the section choice changes the palette; the view switch sits in the mode strip
setTimeout(() => {
  try {
    const fs = require('fs'),
      path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const root = path.resolve(process.cwd(), '..', '..');
    const html = fs.readFileSync(path.join(root, 'src', 'index.html'), 'utf8');
    // 1. the ids that code and tests depend on are in the markup
    const ids = [
      'mbar',
      'top',
      'views',
      'lvName',
      'lvDn',
      'lvUp',
      'bWT',
      'bMEP',
      'hModes',
      'bModes',
      'bNV',
      'bLC',
      'bAC',
      'bIss',
      'issN',
      'bCat',
      'bFile',
      'bUndo',
      'bRedo',
      'bPanel',
      'tools',
      'stage',
      'tabs',
      'v3bar',
      'sideTog',
      'secWS',
      'secLayers',
      'secIss',
      'secAgent',
      'secBrowser',
      'status',
      'coords',
      'bAllSec',
      'polarInc',
      'bOs',
      'cmdline',
      'hist',
      'cin',
      'prompt',
      'bMenu',
      'layerChip',
      'lcName',
      'lcEye',
      'lcLock',
      'stgChip',
      'stageBtn',
      'dock',
      'dockTog',
      'fbpBtn'
    ];
    for (const id of ids) ok(new RegExp('id="' + id + '"').test(html), 'id lost: ' + id);
    // the view switch is in the mode strip (footer #status), the burger is outside the menu bar row
    const f0 = html.indexOf('<footer id="status">');
    const st = html.slice(f0, html.indexOf('</footer>', f0));
    ok(/id="views"/.test(st) && /data-v="3d"/.test(st), 'views are not in the mode strip');
    // 2. the burger opens the «Файл» menu with its items
    ok(MENUS[0].n === 'Файл', 'first menu is not Файл');
    const names = MENUS[0].it.map(i => i && i.n);
    ok(
      names.includes('Новый чертёж') && names.includes('Открыть проект…') && names.includes('О программе'),
      'Файл items: ' + names.join('|')
    );
    // 3. the checks chip shows the count of errors and warnings
    ok(checksChipText(0, 14) === '14' && checksChipText(2, 3) === '5' && checksChipText() === '0', 'checks text');
    // 4. the layer chip: the current layer, its visibility and lock
    const L = curLayer();
    ok(L && L.name === S.cur, 'current layer');
    const on0 = L.on,
      lk0 = !!L.lock;
    layerChipToggle('eye');
    ok(L.on === !on0, 'eye did not toggle');
    layerChipToggle('eye');
    ok(L.on === on0, 'eye did not return');
    layerChipToggle('lock');
    ok(!!L.lock === !lk0, 'lock did not toggle');
    layerChipToggle('lock');
    ok(!!L.lock === lk0, 'lock did not return');
    const other = S.layers.find(l => l.name !== S.cur);
    const was = S.cur;
    ok(layerChipPick(other.name) && S.cur === other.name && curLayer().name === other.name, 'layer pick');
    layerChipPick(was);
    ok(!layerChipPick('нет такого слоя'), 'pick of an unknown layer');
    // 5. the section choice changes the palette (the section plaque of the tool column)
    const before = curWS;
    const next = WS.find(w => w.id !== before).id;
    setWS(next);
    ok(curWS === next, 'section did not change');
    setWS(before);
    ok(curWS === before, 'section did not return');
    // 6. the panel over the field follows the view
    ok(
      fbarState('plan').cut === false &&
        fbarState('3d').cut === true &&
        fbarState('split').top === true &&
        fbarState('plan').layers === true,
      'fbar state'
    );
    ok(fbarState('spec').fit === false, 'fit in the sheet view');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
