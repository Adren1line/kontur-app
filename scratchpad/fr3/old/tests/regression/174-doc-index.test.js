// v59.73: the code index docs/index (tools/doc-index.js): hvFollow with the right line, XT.duct in types.md, the command ПОДВОДКА,
// S.vent with ventSet in doc-keys.md; the --check mode fails when a new function without a description appears (outside the baseline)
{
  const fs = require('fs'),
    os = require('os'),
    path = require('path'),
    { spawnSync } = require('child_process');
  const ok = (c, m) => {
    if (!c) throw new Error(m);
  };
  const root = path.resolve(process.cwd(), '..', '..');
  const run = (cwd, ...args) => spawnSync('node', ['tools/doc-index.js', ...args], { cwd, encoding: 'utf8' });
  const lineOf = (file, re) => {
    const i = fs
      .readFileSync(path.join(root, file), 'utf8')
      .split('\n')
      .findIndex(l => re.test(l));
    ok(i >= 0, 'not found in ' + file + ': ' + re);
    return i + 1;
  };
  const idx = f => fs.readFileSync(path.join(root, 'docs', 'index', f), 'utf8');

  // the index is current
  let r = run(root, '--check');
  ok(r.status === 0, 'doc-index --check: ' + r.stdout + r.stderr);

  // function with the exact line, in the table of its file
  const ln = lineOf('src/blocks/hvac/air-units.js', /^export function hvFollow\b/);
  ok(new RegExp('\\| `hvFollow` \\| ' + ln + ' \\| э \\|').test(idx('hvac.md')), 'hvFollow row with line ' + ln);
  ok(/### src\/blocks\/hvac\/air-units\.js \(\d+ строк\)/.test(idx('hvac.md')), 'file heading with the size');

  // type: record XT.duct with its line and hooks
  const lx = lineOf('src/blocks/hvac/duct-xt.js', /^XT\.duct = \{/);
  const row = idx('types.md')
    .split('\n')
    .find(l => l.startsWith('| `duct` |'));
  ok(row && row.includes('src/blocks/hvac/duct-xt.js:' + lx) && row.includes('| hvac |'), 'types.md duct: ' + row);
  ok(/draw:\d+/.test(row) && /portsOf → ductPorts \(src\/blocks\/hvac\/air-units\.js:\d+\)/.test(row), 'duct hooks: ' + row);
  ok(/\| `XT\.duct` \| \d+ \|/.test(idx('hvac.md')) || idx('hvac.md').includes('`XT.duct` | ' + lx), 'XT.duct registration row in hvac.md');

  // command
  const cmd = idx('commands.md')
    .split('\n')
    .find(l => l.startsWith('| `ПОДВОДКА` |'));
  ok(cmd && cmd.includes('flexconn') && cmd.includes('Климат'), 'commands.md ПОДВОДКА: ' + cmd);

  // document key: the function that writes it
  const key = idx('doc-keys.md')
    .split('\n')
    .find(l => l.startsWith('| `S.vent` |'));
  ok(key && key.includes('| hvac |') && key.includes('ventSet (src/blocks/hvac/vent-api.js:'), 'doc-keys.md S.vent: ' + key);

  // hooks
  const hooks = idx('hooks.md');
  ok(hooks.includes('## afterChange') && hooks.includes('## checkRule') && hooks.includes('`hvac-clash`'), 'hooks.md sections');

  // a new function without a description in a temporary copy fails --check; with a description it passes
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kontur-docidx-'));
  try {
    for (const d of ['src', 'tools', 'docs']) fs.cpSync(path.join(root, d), path.join(tmp, d), { recursive: true });
    fs.symlinkSync(path.join(root, 'node_modules'), path.join(tmp, 'node_modules'));
    const target = path.join(tmp, 'src/core/geom.js');
    ok(fs.existsSync(target), 'a module to extend');
    r = run(tmp, '--check');
    ok(r.status === 0, 'the copy is current: ' + r.stdout);
    fs.appendFileSync(target, '\n/** A documented function added by the test. */\nexport function zzDocumentedByTest() {}\n');
    run(tmp);
    r = run(tmp, '--check');
    ok(r.status === 0, 'a new function with a description passes: ' + r.stdout);
    fs.appendFileSync(target, '\nexport function zzUndocumentedByTest() {}\n');
    run(tmp);
    r = run(tmp, '--check');
    ok(r.status !== 0 && r.stdout.includes('zzUndocumentedByTest') && r.stdout.includes('Новые функции без описания'), 'a new function without a description fails: ' + r.stdout);
    ok(!r.stdout.includes('zzDocumentedByTest'), 'the documented one is not reported');
    // a stale index fails with the hint
    fs.appendFileSync(target, '\n/** One more. */\nexport function zzStale() {}\n');
    r = run(tmp, '--check');
    ok(r.status !== 0 && r.stdout.includes('npm run docs:index'), 'stale index: ' + r.stdout);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  console.log('ALL OK');
}
