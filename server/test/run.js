'use strict';
// Runs every server/test/*.test.js in its own Node process; prints ALL OK when all pass.
// usage: node server/test/run.js [filter]
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const want = process.argv[2];
let bad = 0,
  n = 0;
for (const f of fs.readdirSync(__dirname).filter(f => f.endsWith('.test.js') && (!want || f.includes(want))).sort()) {
  n++;
  const r = spawnSync(process.execPath, [path.join(__dirname, f)], { encoding: 'utf8', timeout: 120000, env: { ...process.env, NODE_NO_WARNINGS: '1' } });
  const out = (r.stdout || '') + (r.stderr || '');
  if (r.status !== 0 || !out.includes('ALL OK')) {
    bad++;
    console.log('FAIL', f + '\n' + out.split('\n').filter(l => /FAIL|Error|^\s{4,}/.test(l)).slice(0, 12).join('\n'));
  } else console.log('ok  ', f, (out.match(/^ok /gm) || []).length, 'tests');
}
console.log(bad ? `${bad} of ${n} files FAILED` : 'ALL OK');
process.exit(bad ? 1 : 0);
