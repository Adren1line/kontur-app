// Collaboration server (server/, ADR-003 stage 1): the server tests (login, sessions, two clients, catch-up, foreign project, sanitizer),
// the sanitizer file of the server is up to date with src/core/doc-sanitize.js, and the elements and settings of a real project
// of the program pass the server's operation check without being "repaired" (otherwise the clients of stage 2 would be refused).
setTimeout(() => {
  try {
    const path = require('path');
    const { spawnSync } = require('child_process');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const root = path.join(process.cwd(), '..', '..');
    const chk = spawnSync(process.execPath, [path.join(root, 'tools', 'build-server.js'), '--check'], { encoding: 'utf8' });
    ok(chk.status === 0, 'server/lib/doc-sanitize.gen.js is out of date (node tools/build-server.js): ' + chk.stderr);

    // a real project: every element and every settings key goes through the same check as an operation from a client
    const { ProjectDoc, emptyDoc, cleanDoc } = require(path.join(root, 'server', 'lib', 'doc.js'));
    sample('flat');
    const snap = JSON.parse(snapshot());
    ok(snap.ents.length > 20, 'the sample project has elements: ' + snap.ents.length);
    const pd = new ProjectDoc(emptyDoc());
    const types = new Set();
    for (const e of snap.ents) {
      types.add(e.type);
      try {
        pd.apply(pd.check([{ k: 'ent.add', ent: JSON.parse(JSON.stringify(e)) }]));
      } catch (err) {
        throw new Error('element ' + e.type + ' #' + e.id + ' refused by the server check: ' + err.message);
      }
    }
    for (const k of Object.keys(snap.x))
      try {
        pd.apply(pd.check([{ k: 'set', path: ['x', k], val: JSON.parse(JSON.stringify(snap.x[k])) }]));
      } catch (err) {
        throw new Error('x.' + k + ' refused by the server check: ' + err.message);
      }
    ok(pd.doc.ents.length === snap.ents.length, 'all elements were taken');
    ok(JSON.stringify(pd.doc.ents) === JSON.stringify(snap.ents), 'the server copy of the elements equals the project');
    const c = cleanDoc(snapshot());
    ok(c.san.fixed === 0 && c.san.dropped === 0, 'the whole project is clean for the sanitizer: ' + JSON.stringify(c.san));

    const r = spawnSync(process.execPath, [path.join(root, 'server', 'test', 'run.js')], {
      encoding: 'utf8',
      timeout: 170000,
      env: { ...process.env, NODE_NO_WARNINGS: '1' }
    });
    const out = (r.stdout || '') + (r.stderr || '');
    ok(r.status === 0 && out.includes('ALL OK'), 'server tests:\n' + out.split('\n').slice(-30).join('\n'));
    console.log('ALL OK');
  } catch (e) {
    console.log('FAIL', e.message);
    process.exitCode = 1;
  }
}, 0);
