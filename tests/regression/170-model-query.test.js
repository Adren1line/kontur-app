setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const js = o => JSON.stringify(o);
    const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
    sample('flat');
    const types = [...new Set(S.ents.map(e => e.type))];
    ok(types.includes('wall') && types.includes('door') && types.includes('window'), 'sample types ' + js(types));

    // a string: the same as filter by type, a new array in the original order
    const walls = query('wall');
    ok(
      walls.length > 0 &&
        same(
          walls,
          S.ents.filter(e => e.type === 'wall')
        ),
      'query(string)'
    );
    ok(walls !== S.ents && Array.isArray(walls), 'a new array');
    const n0 = S.ents.length;
    walls.length = 0;
    ok(S.ents.length === n0, 'changing the result does not touch S.ents');
    ok(query('no-such-type').length === 0, 'unknown type: empty');

    // an array of types
    const both = query(['door', 'window']);
    ok(
      same(
        both,
        S.ents.filter(e => e.type === 'door' || e.type === 'window')
      ),
      'query(array)'
    );
    ok(both.some(e => e.type === 'door') && both.some(e => e.type === 'window'), 'both types present');
    let idx = -1;
    ok(
      both.every(e => {
        const i = S.ents.indexOf(e);
        const r = i > idx;
        idx = i;
        return r;
      }),
      'order of S.ents kept'
    );
    ok(query([]).length === 0, 'empty list of types');

    // pred: called only for elements of the type, filters further
    const seen = [];
    const thick = query('wall', e => {
      seen.push(e.type);
      return e.th >= 200;
    });
    ok(
      seen.length === S.ents.filter(e => e.type === 'wall').length && seen.every(t => t === 'wall'),
      'pred only for the type'
    );
    ok(
      same(
        thick,
        S.ents.filter(e => e.type === 'wall' && e.th >= 200)
      ),
      'query(string, pred)'
    );
    ok(
      same(
        query(['wall', 'door'], e => e.id % 2 === 0),
        S.ents.filter(e => (e.type === 'wall' || e.type === 'door') && e.id % 2 === 0)
      ),
      'array + pred'
    );

    // from: another array instead of S.ents
    const pool = S.ents.filter((e, i) => i % 2 === 0);
    ok(
      same(
        query('wall', null, pool),
        pool.filter(e => e.type === 'wall')
      ),
      'from, no pred'
    );
    ok(
      same(
        query(['wall', 'door'], e => !!e.id, pool),
        pool.filter(e => (e.type === 'wall' || e.type === 'door') && !!e.id)
      ),
      'from + pred'
    );
    ok(query('wall', undefined, []).length === 0, 'from: empty array');
    const own = [
      { type: 'x', id: 1 },
      { type: 'y', id: 2 },
      { type: 'x', id: 3 }
    ];
    ok(js(query('x', null, own).map(e => e.id)) === '[1,3]', 'from: foreign array');

    // queryFirst: like find
    const w1 = query('wall')[0];
    ok(queryFirst('wall') === w1 && w1 === S.ents.find(e => e.type === 'wall'), 'queryFirst');
    ok(
      queryFirst('wall', e => e.th >= 200) === S.ents.find(e => e.type === 'wall' && e.th >= 200),
      'queryFirst + pred'
    );
    ok(
      queryFirst(['door', 'window']) === S.ents.find(e => e.type === 'door' || e.type === 'window'),
      'queryFirst array'
    );
    ok(queryFirst('no-such-type') === undefined, 'queryFirst: undefined');
    ok(queryFirst('wall', () => false) === undefined, 'queryFirst: pred false');
    ok(queryFirst('x', e => e.id > 1, own) === own[2], 'queryFirst from');
    let calls = 0;
    queryFirst('wall', () => (calls++, true));
    ok(calls === 1, 'queryFirst stops at the first');

    // queryAny: like some
    ok(queryAny('wall') === true && queryAny('no-such-type') === false, 'queryAny');
    ok(queryAny(['no-such-type', 'door']) === true, 'queryAny array');
    ok(queryAny('wall', e => e.th > 1e9) === false && queryAny('wall', e => e.th > 0) === true, 'queryAny + pred');
    ok(queryAny('y', null, own) === true && queryAny('y', e => e.id === 1, own) === false, 'queryAny from');

    // no side effects, no caches: a change of S.ents is seen at once
    const added = { type: 'wall', id: S.nextId++, a: P(0, 0), b: P(10, 0), th: 100, h: 2700, z: 0, layer: S.cur };
    const before = query('wall').length;
    S.ents.push(added);
    ok(query('wall').length === before + 1 && query('wall').includes(added), 'sees a new element');
    S.ents.pop();
    ok(query('wall').length === before, 'sees the removal');

    // the analyzer sees the calls as kind "query" (the boundary check treats them by depends of the block)
    const fs = require('fs'),
      path = require('path');
    const root = path.resolve(__dirname, '..', '..');
    const { analyze } = require(path.join(root, 'tools', 'lib', 'blocks-analysis.js'));
    const A = analyze();
    const q = A.tHits.filter(h => h.kind === 'query');
    ok(q.length > 0, 'analyze() finds query hits');
    ok(q.some(h => h.type === 'wall') && q.some(h => h.type === 'door'), 'literal and array of literals');
    ok(!q.some(h => h.module === 'core/query'), 'the module itself has no literal types');
    ok(
      A.tHits.every(h => typeof h.type === 'string' && typeof h.line === 'number'),
      'hit shape'
    );
    const mod = fs.readFileSync(path.join(root, 'src', 'blocks', 'model', 'block.json'), 'utf8');
    ok(JSON.parse(mod).files.includes('src/core/query.js'), 'core/query.js is a file of the model block');

    console.log('ALL OK');
  } catch (e) {
    console.error('TEST ERR', e);
  }
}, 300);
