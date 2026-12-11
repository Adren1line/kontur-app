'use strict';
// One contract, both storages: node:sqlite and the JSONL journal.
const { test, run, assert, tmp, rm } = require('./helpers.js');
const fs = require('node:fs');
const path = require('node:path');
const { SqliteStore } = require('../lib/store-sqlite.js');
const { JsonlStore } = require('../lib/store-jsonl.js');

for (const [kind, Cls] of [['sqlite', SqliteStore], ['jsonl', JsonlStore]]) {
  test(kind + ': users, sessions, projects, members', () => {
    const dir = tmp();
    const s = new Cls(dir);
    const a = s.createUser({ login: 'anna', pass: 'h1', role: 'user' });
    const b = s.createUser({ login: 'boris', pass: 'h2', role: 'admin' });
    assert.throws(() => s.createUser({ login: 'anna', pass: 'x', role: 'user' }));
    assert.equal(s.getUserByLogin('boris').role, 'admin');
    s.createSession('hash1', a.id, Date.now() + 1000);
    assert.equal(s.getSession('hash1').uid, a.id);
    s.setDisabled(a.id, true);
    assert.equal(s.getSession('hash1'), null, 'sessions of a disabled user are gone');
    s.createProject({ id: 'p1', name: 'Квартира', owner: a.id, snap: '{"ents":[]}' });
    assert.equal(s.getRole('p1', a.id), 'owner');
    assert.equal(s.getRole('p1', b.id), null);
    s.setMember('p1', b.id, 'viewer');
    assert.equal(s.listProjects(b.id)[0].role, 'viewer');
    assert.deepEqual(s.listMembers('p1').map(m => m.login), ['anna', 'boris']);
    s.setMember('p1', b.id, null);
    assert.equal(s.listProjects(b.id).length, 0);
    s.renameProject('p1', 'Дом');
    assert.equal(s.getProject('p1').name, 'Дом');
    s.close();
    rm(dir);
  });
  test(kind + ': log, snapshot, trim, reopen', () => {
    const dir = tmp();
    let s = new Cls(dir);
    const a = s.createUser({ login: 'a', pass: 'h', role: 'user' });
    s.createProject({ id: 'p', name: 'n', owner: a.id, snap: '{}' });
    for (let v = 1; v <= 10; v++) s.appendLog('p', { v, ts: v, uid: a.id, cid: 'c', bid: 'b' + v, body: '{"ops":[]}' });
    assert.equal(s.getProject('p').version, 10);
    assert.deepEqual(s.logSince('p', 7).map(e => e.v), [8, 9, 10]);
    s.saveSnap('p', 10, '{"x":1}');
    s.trimLog('p', 3);
    assert.equal(s.getProject('p').floor, 7);
    assert.deepEqual(s.logSince('p', 0).map(e => e.v), [8, 9, 10]);
    s.appendLog('p', { v: 11, ts: 11, uid: a.id, body: '{"k":"put"}' }, '{"whole":1}');
    assert.equal(s.getProject('p').snapVersion, 11);
    s.close();
    s = new Cls(dir);
    const p = s.getProject('p');
    assert.equal(p.version, 11);
    assert.equal(p.snap, '{"whole":1}');
    assert.equal(p.floor, 7);
    assert.equal(s.getUserByLogin('a').id, a.id);
    s.close();
    rm(dir);
  });
  test(kind + ': backup gives a readable copy', () => {
    const dir = tmp(),
      out = tmp();
    let s = new Cls(dir);
    const a = s.createUser({ login: 'a', pass: 'h', role: 'user' });
    s.createProject({ id: 'p', name: 'копия', owner: a.id, snap: '{"k":1}' });
    const f = s.backup(out);
    assert.ok(fs.existsSync(f));
    s.close();
    const copy = new Cls(path.dirname(f).replace(/$/, ''));
    assert.equal(copy.getProject('p').name, 'копия');
    copy.close();
    rm(dir);
    rm(out);
  });
}
test('jsonl: a half-written last line is skipped', () => {
  const dir = tmp();
  let s = new JsonlStore(dir);
  s.createUser({ login: 'a', pass: 'h', role: 'user' });
  s.close();
  fs.appendFileSync(path.join(dir, 'journal.jsonl'), '{"t":"user","id":2,"login":"b');
  s = new JsonlStore(dir);
  assert.equal(s.listUsers().length, 1);
  s.close();
  rm(dir);
});
run(__filename);
