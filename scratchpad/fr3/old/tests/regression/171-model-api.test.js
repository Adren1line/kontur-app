setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const saved = { sel: S.sel, ents: S.ents, nextId: S.nextId, layers: S.layers, cur: S.cur, x: S.x };
    try {
      // selection: selSet makes a NEW Set, selAssign takes this very Set
      const old = S.sel;
      selSet([3, 4, 4]);
      ok(S.sel !== old && S.sel instanceof Set && S.sel.size === 2 && S.sel.has(3) && S.sel.has(4), 'selSet: new Set');
      ok(old === old && S.sel !== old, 'selSet: the old Set is left alone');
      selSet();
      ok(S.sel.size === 0 && S.sel instanceof Set, 'selSet(): empty Set');
      const mine = new Set([9]);
      selAssign(mine);
      ok(S.sel === mine, 'selAssign: the same object');

      // selection: in place
      const ref = S.sel;
      ok(selAdd(5) === ref && S.sel === ref && ref.has(5) && ref.has(9), 'selAdd: in place, returns the Set');
      ok(
        selDel(5) === true && selDel(5) === false && S.sel === ref && !ref.has(5),
        'selDel: in place, returns boolean'
      );
      selClear();
      ok(S.sel === ref && ref.size === 0, 'selClear: in place');

      // id counter
      S.nextId = 10;
      ok(newId() === 10 && S.nextId === 11, 'newId returns the old value and increases');
      ok(newId() === 11 && newId() === 12 && S.nextId === 13, 'newId: sequence');
      setNextId(100);
      ok(S.nextId === 100, 'setNextId');
      const lit = { id: newId(), v: newId() };
      ok(lit.id === 100 && lit.v === 101 && S.nextId === 102, 'newId inside a literal: evaluation order');

      // elements
      const a = { id: 1, type: 'x' },
        b = { id: 2, type: 'x' },
        c = { id: 3, type: 'x' },
        d = { id: 4, type: 'x' };
      const arr = [a];
      entsSet(arr);
      ok(S.ents === arr, 'entsSet: the same array, no copy');
      ok(
        entsPush(b, c) === 3 && S.ents === arr && arr.length === 3 && arr[2] === c,
        'entsPush: in place, returns length'
      );
      ok(entsPush() === 3, 'entsPush(): nothing added');
      const gone = entsSplice(1, 1);
      ok(gone.length === 1 && gone[0] === b && arr.length === 2 && S.ents === arr, 'entsSplice: remove in place');
      entsSplice(1, 0, d, b);
      ok(arr.map(e => e.id).join() === '1,4,2,3', 'entsSplice: insert');
      const rep = entsSplice(0, 1, ...[b, c]);
      ok(rep[0] === a && arr.map(e => e.id).join() === '2,3,4,2,3', 'entsSplice: replace with several');

      // layers, current layer
      const lays = [{ name: 'A' }];
      layersSet(lays);
      ok(S.layers === lays, 'layersSet: the same array');
      ok(
        layersPush({ name: 'B' }) === 2 && lays.length === 2 && lays[1].name === 'B',
        'layersPush: in place, returns length'
      );
      curSet('B');
      ok(S.cur === 'B', 'curSet');

      // settings
      xSet(null);
      const x1 = xInit();
      ok(x1 && S.x === x1 && Object.keys(x1).length === 0, 'xInit creates {} when S.x is empty');
      x1.k = 1;
      ok(xInit() === x1 && S.x.k === 1, 'xInit keeps the existing object');
      const o = { z: 1 };
      xSet(o);
      ok(S.x === o, 'xSet: the same object');

      // the module is in the model block, and the sample still works through it
      sample('flat');
      ok(
        S.ents.length > 0 && S.nextId > S.ents.length && S.sel.size === 0 && S.layers.length > 0 && S.x,
        'sample() via the API'
      );
      const fs = require('fs'),
        path = require('path');
      const root = path.resolve(__dirname, '..', '..');
      const mod = JSON.parse(fs.readFileSync(path.join(root, 'src', 'blocks', 'model', 'block.json'), 'utf8'));
      ok(mod.files.includes('src/core/model-api.js'), 'core/model-api.js is a file of the model block');
      ok(
        JSON.parse(fs.readFileSync(path.join(root, 'src', 'modules.json'), 'utf8')).includes('core/model-api'),
        'in modules.json'
      );
    } finally {
      Object.assign(S, saved);
    }
    console.log('ALL OK');
  } catch (e) {
    console.error('TEST ERR', e);
  }
}, 300);
