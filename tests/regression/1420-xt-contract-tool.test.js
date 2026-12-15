// xc2 (XC-0/XC-1): tools/xt-contract.js — a typo in a hook, a wrong shape, an incomplete role and a bare hook of one type
// are violations; the real records have none beyond the baseline (tools/xt-contract-baseline.json).
(async () => {
  try {
    const fs = require('fs'),
      path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const root = path.join(process.cwd(), '..', '..');
    const T = require(path.join(root, 'tools', 'xt-contract.js'));
    const contract = T.readContract(fs.readFileSync(path.join(root, 'src', 'core', 'xt.js'), 'utf8'));
    ok(contract.roles.size >= 3 && contract.roles.get('plan').join() === 'prims,draw', 'roles are read');
    ok(contract.roles.get('ports').join() === 'portsOf,followPorts', 'ports role');
    const fn = { type: 'ArrowFunctionExpression' };
    const rec = (type, keys, open) => ({ type, mod: { block: 'x', path: 'x.js' }, line: 1, open: !!open, keys: new Map(Object.entries(keys).map(([k, node]) => [k, { node, line: 1, mod: { block: 'x', path: 'x.js', comments: [], code: '' }, prop: {} }])) });
    const run = r => T.check({ mods: [] }, contract, new Map([[r.type, r]])).map(v => v.code + ':' + v.key);
    ok(run(rec('t', { prims: fn, draw: fn, k3: fn, build3: fn })).length === 0, 'a complete record is clean');
    ok(run(rec('t', { prims: fn, draw: fn, drwa: fn })).join() === 'unknown:drwa', 'a typo: ' + run(rec('t', { prims: fn, draw: fn, drwa: fn })));
    ok(run(rec('t', { prims: fn })).join() === 'role:plan', 'an incomplete role');
    ok(run(rec('t', { prims: fn, draw: fn, portsOf: fn })).join() === 'role:ports,requires:portsOf'.split(',').reverse().join() || run(rec('t', { prims: fn, draw: fn, portsOf: fn })).some(x => x === 'role:ports'), 'ports without followPorts');
    ok(run(rec('t', { prims: fn, draw: fn, struct: fn })).join() === 'shape:struct', 'a function where a flag is expected');
    ok(run(rec('t', { prims: fn, draw: fn, build3: fn })).join() === 'requires:build3', 'build3 without k3');
    ok(run(rec('t', { prims: fn }, true)).length === 0, 'an open record (spread) is not checked for roles');
    ok(run(rec('t', { cut: fn })).join() === 'jsdoc:cut', 'a hook of single types without JSDoc');
    const real = require('child_process').spawnSync('node', [path.join(root, 'tools', 'xt-contract.js')], { encoding: 'utf8' });
    ok(real.status === 0, 'the real records: ' + real.stdout);
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e && e.stack ? e.stack : e);
  }
})();
