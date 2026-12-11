'use strict';
const { test, run, assert, start, client, socket, addUser, wait, tmp, rm } = require('./helpers.js');

const wall = (id, x = 0) => ({ id, type: 'wall', a: { x, y: 0 }, b: { x: x + 3000, y: 0 }, th: 200, h: 2700, layer: '0' });
const doc0 = { ents: [wall(1), wall(2, 5000)], layers: [{ name: '0' }], cur: '0', nextId: 3, x: {} };

/** A server with users anna (owner of a project), boris, vera and a project of anna's; returns the clients and the project id. */
async function world(opts) {
  const s = await start(opts);
  for (const n of ['anna', 'boris', 'vera']) addUser(s.app, n, n + '-password');
  const [a, b, v] = ['anna', 'boris', 'vera'].map(() => client(s.base));
  await a.login('anna', 'anna-password');
  await b.login('boris', 'boris-password');
  await v.login('vera', 'vera-password');
  const pr = await a.req('POST', '/api/projects', { name: 'Квартира', doc: doc0 });
  assert.equal(pr.status, 201, pr.text);
  return { s, a, b, v, pid: pr.json.id };
}
const share = (a, pid, login, role) => a.req('POST', `/api/projects/${pid}/members`, { login, role });

test('projects: list, create, load, save with If-Match, conflict on a stale version', async () => {
  const { s, a, b, pid } = await world();
  assert.deepEqual((await a.req('GET', '/api/projects')).json.projects.map(p => [p.name, p.role]), [['Квартира', 'owner']]);
  assert.equal((await b.req('GET', '/api/projects')).json.projects.length, 0, 'boris sees nothing of anna');
  const d = await a.req('GET', `/api/projects/${pid}/doc`);
  assert.equal(d.headers['x-kontur-version'], '0');
  assert.equal(d.json.ents.length, 2);
  assert.equal((await a.req('PUT', `/api/projects/${pid}/doc`, { ...d.json, cur: '0' })).status, 428, 'If-Match is required');
  const put = await a.req('PUT', `/api/projects/${pid}/doc`, { ...d.json, ents: [...d.json.ents, wall(3, 9000)], nextId: 4 }, { 'If-Match': '0' });
  assert.equal(put.status, 200, put.text);
  assert.equal(put.json.version, 1);
  const stale = await a.req('PUT', `/api/projects/${pid}/doc`, d.json, { 'If-Match': '0' });
  assert.equal(stale.status, 409);
  assert.equal(stale.json.version, 1);
  assert.equal((await a.req('GET', `/api/projects/${pid}/doc`)).json.ents.length, 3);
  s.clean();
});
test('someone else\'s project does not exist for a user who is not a member (any route, REST and WebSocket)', async () => {
  const { s, a, b, pid } = await world();
  for (const [m, p] of [['GET', ''], ['GET', '/doc'], ['PUT', '/doc'], ['GET', '/ops?since=0'], ['POST', '/ops'], ['GET', '/history'], ['PATCH', ''], ['DELETE', ''], ['POST', '/members']])
    assert.equal((await b.req(m, `/api/projects/${pid}${p}`, m === 'GET' ? undefined : {})).status, 404, m + ' ' + p);
  assert.equal((await b.req('GET', `/api/projects/${pid}/blob/${'0'.repeat(64)}`)).status, 404);
  await assert.rejects(socket(b, pid), /404/);
  assert.equal((await a.req('GET', `/api/projects/${pid}`)).status, 200);
  s.clean();
});
test('WebSocket: no cookie — 401; a foreign Origin — 403', async () => {
  const { s, a, pid } = await world();
  await assert.rejects(socket(client(s.base), pid), /401/);
  await assert.rejects(socket(a, pid, { origin: 'http://evil.example' }), /403/);
  const ok = await socket(a, pid, { origin: s.base });
  assert.equal(ok.welcome.role, 'owner');
  ok.close();
  s.clean();
});
test('two clients: an operation of one reaches the other; the author gets an ack, not an echo', async () => {
  const { s, a, b, pid } = await world();
  assert.equal((await share(a, pid, 'boris', 'editor')).status, 200);
  const sa = await socket(a, pid, { since: 0 }),
    sb = await socket(b, pid, { since: 0 });
  assert.equal(sa.welcome.v, 0);
  assert.equal((await sa.next(m => m.t === 'presence' && m.list.length === 2)).list.map(p => p.user).sort().join(), 'anna,boris');
  sa.send({ t: 'ops', seq: 1, bid: 'b1', base: 0, ops: [{ k: 'ent.add', ent: wall(10, 12000) }, { k: 'ent.set', id: 1, set: { th: 300 } }] });
  const ack = await sa.next('ack');
  assert.deepEqual([ack.seq, ack.v, ack.dup], [1, 1, false]);
  const got = await sb.next('ops');
  assert.equal(got.v, 1);
  assert.equal(got.user, 'anna');
  assert.equal(got.ops.length, 2);
  assert.equal(sa.all.filter(m => m.t === 'ops').length, 0, 'no echo to the author');
  // the other way, and the document on the server holds both
  sb.send({ t: 'ops', seq: 7, base: 1, ops: [{ k: 'ent.del', id: 2 }, { k: 'set', path: ['x', 'title'], val: 'Квартира 12' }] });
  assert.equal((await sb.next('ack')).v, 2);
  await sa.next('ops');
  const d = (await a.req('GET', `/api/projects/${pid}/doc`)).json;
  assert.deepEqual(d.ents.map(e => e.id).sort((x, y) => x - y), [1, 10]);
  assert.equal(d.ents.find(e => e.id === 1).th, 300);
  assert.equal(d.x.title, 'Квартира 12');
  sa.close();
  sb.close();
  s.clean();
});
test('catch-up after a reconnect: the missed batches come in order', async () => {
  const { s, a, b, pid } = await world();
  await share(a, pid, 'boris', 'editor');
  const sa = await socket(a, pid, { since: 0 });
  let sb = await socket(b, pid, { since: 0 });
  sb.send({ t: 'ops', seq: 1, ops: [{ k: 'ent.add', ent: wall(20) }] });
  await sb.next('ack');
  sb.close(); // boris goes away at version 1
  await wait(50);
  for (let i = 1; i <= 3; i++) {
    sa.send({ t: 'ops', seq: i, ops: [{ k: 'ent.set', id: 20, set: { th: 200 + i } }] });
    await sa.next('ack');
  }
  sb = await socket(b, pid, { since: 1 });
  assert.equal(sb.welcome.v, 4);
  assert.equal(sb.welcome.resync, false);
  assert.deepEqual(sb.welcome.entries.map(e => e.v), [2, 3, 4]);
  assert.equal(sb.welcome.entries[2].ops[0].set.th, 203);
  // the same through HTTP
  const h = await b.req('GET', `/api/projects/${pid}/ops?since=3`);
  assert.deepEqual(h.json.entries.map(e => e.v), [4]);
  // up to date: nothing; ahead of the server: an error
  const sc = await socket(b, pid, { since: 4 });
  assert.deepEqual(sc.welcome.entries, []);
  sc.close();
  const bad = await socket(b, pid, { hello: false });
  bad.send({ t: 'hello', since: 99 });
  assert.equal((await bad.next('nack')).error, 'bad-since');
  sa.close();
  sb.close();
  s.clean();
});
test('a retried batch (same bid) is applied once', async () => {
  const { s, a, pid } = await world();
  const sa = await socket(a, pid, { since: 0 });
  const ops = [{ k: 'ent.add', ent: wall(30) }];
  sa.send({ t: 'ops', seq: 1, bid: 'same', ops });
  const r1 = await sa.next('ack');
  sa.send({ t: 'ops', seq: 2, bid: 'same', ops });
  const r2 = await sa.next('ack');
  assert.deepEqual([r1.v, r1.dup, r2.v, r2.dup], [1, false, 1, true]);
  assert.equal((await a.req('GET', `/api/projects/${pid}/doc`)).json.ents.filter(e => e.id === 30).length, 1);
  sa.close();
  s.clean();
});
test('roles: a viewer reads and sees changes but cannot write; an editor writes; access can be taken away', async () => {
  const { s, a, b, v, pid } = await world();
  await share(a, pid, 'boris', 'viewer');
  await share(a, pid, 'vera', 'editor');
  const sb = await socket(b, pid, { since: 0 }),
    sv = await socket(v, pid, { since: 0 });
  assert.equal(sb.welcome.role, 'viewer');
  sb.send({ t: 'ops', seq: 1, ops: [{ k: 'ent.del', id: 1 }] });
  assert.equal((await sb.next('nack')).error, 'read-only');
  assert.equal((await b.req('POST', `/api/projects/${pid}/ops`, { ops: [{ k: 'ent.del', id: 1 }] })).status, 403);
  assert.equal((await b.req('PUT', `/api/projects/${pid}/doc`, doc0, { 'If-Match': '0' })).status, 403);
  assert.equal((await b.req('POST', `/api/projects/${pid}/members`, { login: 'boris', role: 'editor' })).status, 403, 'a viewer cannot promote himself');
  sv.send({ t: 'ops', seq: 1, ops: [{ k: 'ent.del', id: 1 }] });
  await sv.next('ack');
  assert.equal((await sb.next('ops')).ops[0].id, 1, 'the viewer sees it');
  await a.req('DELETE', `/api/projects/${pid}/members`, { login: 'boris' });
  await wait(100);
  assert.ok(sb.closed, 'boris is disconnected when access is taken away');
  assert.equal((await b.req('GET', `/api/projects/${pid}/doc`)).status, 404);
  sv.close();
  s.clean();
});
test('presence: who is in the project, selection and cursor, leaving', async () => {
  const { s, a, b, pid } = await world();
  await share(a, pid, 'boris', 'editor');
  const sa = await socket(a, pid, { since: 0 });
  const sb = await socket(b, pid, { since: 0 });
  sb.send({ t: 'presence', sel: [1, 2, 'x', 3.5], cur: { x: 100, y: 200 }, lv: 'L2' });
  const p = await sa.next(m => m.t === 'presence' && m.list.some(x => x.user === 'boris' && x.cur));
  const me = p.list.find(x => x.user === 'boris');
  assert.deepEqual([me.sel, me.cur, me.lv], [[1, 2], { x: 100, y: 200 }, 'L2']);
  assert.deepEqual((await a.req('GET', '/api/projects')).json.projects[0].online.sort(), ['anna', 'boris']);
  sb.close();
  await sa.next(m => m.t === 'presence' && m.list.length === 1);
  sa.close();
  s.clean();
});
test('a harmful operation is refused with a reason and changes nothing; the connection stays', async () => {
  const { s, a, pid } = await world();
  const sa = await socket(a, pid, { since: 0 });
  for (const [ops, code] of [
    [[{ k: 'ent.add', ent: { ...wall(40), col: '"><script>alert(1)</script>' } }], 'bad-ent'],
    [[{ k: 'ent.add', ent: { id: '1;drop', type: 'wall' } }], 'bad-ent'],
    [[{ k: 'ent.add', ent: wall(1) }], 'exists'],
    [[{ k: 'ent.set', id: 1, set: { th: 'abc' } }], 'bad-field'],
    [[{ k: 'set', path: ['x', 'pics', 'ab12'], val: { image: 'data:text/html;base64,PHNjcmlwdD4=', w: 1, h: 1, n: '' } }], 'bad-val'],
    [[{ k: 'set', path: ['__proto__', 'polluted'], val: 1 }], 'bad-path'],
    [[{ k: 'rm -rf' }], 'bad-op']
  ]) {
    sa.send({ t: 'ops', seq: 5, ops });
    const n = await sa.next('nack');
    assert.equal(n.error, code, JSON.stringify(ops));
    assert.equal(n.seq, 5);
  }
  assert.equal(({}).polluted, undefined);
  assert.equal((await a.req('GET', `/api/projects/${pid}`)).json.version, 0, 'the version did not move');
  sa.send({ t: 'ops', seq: 6, ops: [{ k: 'ent.add', ent: wall(41) }] });
  assert.equal((await sa.next('ack')).v, 1, 'the connection still works');
  sa.close();
  s.clean();
});
test('a harmful whole document (PUT, create) is cleaned by the sanitizer of the program', async () => {
  const { s, a, pid } = await world();
  const evil = { ents: [wall(1), { type: 'wall' }, { id: 5, type: '<img onerror=x>' }, { id: 6, type: 'wall', col: 'red;background:url(//x)', photo: 'javascript:alert(1)' }], layers: [], __proto__: { a: 1 } };
  const put = await a.req('PUT', `/api/projects/${pid}/doc`, JSON.stringify(evil), { 'If-Match': '0' });
  assert.equal(put.status, 200);
  assert.ok(put.json.dropped >= 2, 'dropped ' + put.json.dropped);
  const d = (await a.req('GET', `/api/projects/${pid}/doc`)).json;
  assert.deepEqual(d.ents.map(e => e.id), [1, 6]);
  assert.equal(d.ents[1].col, '#888888');
  assert.equal(JSON.stringify(d).includes('javascript:'), false);
  assert.equal((await a.req('PUT', `/api/projects/${pid}/doc`, 'not json', { 'If-Match': '1' })).status, 400);
  assert.equal((await a.req('PUT', `/api/projects/${pid}/doc`, '[1,2]', { 'If-Match': '1' })).status, 400);
  assert.equal((await a.req('POST', '/api/projects', { name: 'z', doc: { ents: [{ id: 1, type: '<x>' }] } })).status, 201);
  s.clean();
});
test('a whole-document save resets the others; a client behind a save must load again', async () => {
  const { s, a, b, pid } = await world();
  await share(a, pid, 'boris', 'editor');
  const sa = await socket(a, pid, { since: 0 }),
    sb = await socket(b, pid, { since: 0 });
  const d = (await a.req('GET', `/api/projects/${pid}/doc`)).json;
  await a.req('PUT', `/api/projects/${pid}/doc`, d, { 'If-Match': '0' });
  assert.equal((await sb.next('reset')).v, 1);
  const late = await socket(b, pid, { since: 0 });
  assert.equal(late.welcome.resync, true, 'the log does not cover the save');
  assert.equal((await b.req('GET', `/api/projects/${pid}/ops?since=0`)).status, 410);
  sa.close();
  sb.close();
  late.close();
  s.clean();
});
test('overlap: the answer names elements another client changed after the version of the batch', async () => {
  const { s, a, b, pid } = await world();
  await share(a, pid, 'boris', 'editor');
  const sa = await socket(a, pid, { since: 0 }),
    sb = await socket(b, pid, { since: 0 });
  sa.send({ t: 'ops', seq: 1, base: 0, ops: [{ k: 'ent.set', id: 1, set: { th: 250 } }] });
  await sa.next('ack');
  sb.send({ t: 'ops', seq: 1, base: 0, ops: [{ k: 'ent.set', id: 1, set: { th: 300 } }, { k: 'ent.set', id: 2, set: { th: 300 } }] });
  const ack = await sb.next('ack');
  assert.deepEqual(ack.overlap, ['e1'], 'element 1 was changed by anna after boris\'s base; 2 was not');
  assert.equal((await a.req('GET', `/api/projects/${pid}/doc`)).json.ents.find(e => e.id === 1).th, 300, 'the last write wins');
  sa.close();
  sb.close();
  s.clean();
});
test('reserve: two clients never get the same ids', async () => {
  const { s, a, b, pid } = await world();
  await share(a, pid, 'boris', 'editor');
  const sa = await socket(a, pid, { since: 0 }),
    sb = await socket(b, pid, { since: 0 });
  sa.send({ t: 'reserve', seq: 1, n: 100 });
  sb.send({ t: 'reserve', seq: 1, n: 100 });
  const [ra, rb] = [await sa.next('ids'), await sb.next('ids')];
  assert.equal(ra.n, 100);
  assert.ok(ra.from + 100 <= rb.from || rb.from + 100 <= ra.from, JSON.stringify([ra, rb]));
  sa.close();
  sb.close();
  s.clean();
});
test('the server restarts: the document, versions, users and sessions are all there', async () => {
  const dir = tmp();
  let w = await world({ dir });
  const sa = await socket(w.a, w.pid, { since: 0 });
  sa.send({ t: 'ops', seq: 1, ops: [{ k: 'ent.add', ent: wall(50) }] });
  await sa.next('ack');
  sa.send({ t: 'ops', seq: 2, ops: [{ k: 'ent.set', id: 50, set: { th: 333 } }] });
  await sa.next('ack');
  const cookie = w.a.cookie;
  w.s.stop(); // a clean stop writes the snapshot; the second part below is a crash
  const s2 = await start({ dir });
  const a2 = client(s2.base);
  a2.cookie = cookie;
  assert.equal((await a2.req('GET', '/api/me')).json.user.login, 'anna', 'the session survived');
  const d = await a2.req('GET', `/api/projects/${w.pid}/doc`);
  assert.equal(d.headers['x-kontur-version'], '2');
  assert.equal(d.json.ents.find(e => e.id === 50).th, 333);
  // a crash: operations are in the log, the snapshot is old
  const s3a = await socket(a2, w.pid, { since: 2 });
  s3a.send({ t: 'ops', seq: 1, ops: [{ k: 'ent.set', id: 50, set: { th: 444 } }] });
  await s3a.next('ack');
  s2.app.store.close(); // no flush: the snapshot on disk stays at version 2
  s2.app.server.close();
  s2.app.server.closeAllConnections();
  const s4 = await start({ dir });
  const a4 = client(s4.base);
  a4.cookie = cookie;
  const d4 = await a4.req('GET', `/api/projects/${w.pid}/doc`);
  assert.equal(d4.headers['x-kontur-version'], '3');
  assert.equal(d4.json.ents.find(e => e.id === 50).th, 444, 'replayed from the log');
  s4.clean();
});
test('history and blobs: who changed what; a picture is stored by its hash, once, and only as an image', async () => {
  const crypto = require('node:crypto');
  const { s, a, b, pid } = await world();
  await share(a, pid, 'boris', 'viewer');
  await a.req('POST', `/api/projects/${pid}/ops`, { bid: 'h1', ops: [{ k: 'ent.add', ent: wall(60) }] });
  const h = (await b.req('GET', `/api/projects/${pid}/history`)).json.entries;
  assert.deepEqual([h[0].v, h[0].user, h[0].kind, h[0].count, h[0].touched], [1, 'anna', 'ops', 1, ['e60']]);
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
  const hash = crypto.createHash('sha256').update(png).digest('hex');
  assert.equal((await a.req('PUT', `/api/projects/${pid}/blob/${hash}`, png, { 'Content-Type': 'application/octet-stream' })).status, 200);
  assert.equal((await a.req('PUT', `/api/projects/${pid}/blob/${'a'.repeat(64)}`, png)).status, 400, 'the name must be the hash of the content');
  const html = Buffer.from('<script>alert(1)</script>');
  assert.equal((await a.req('PUT', `/api/projects/${pid}/blob/${crypto.createHash('sha256').update(html).digest('hex')}`, html)).status, 415);
  assert.equal((await b.req('PUT', `/api/projects/${pid}/blob/${hash}`, png)).status, 403);
  const g = await b.req('GET', `/api/projects/${pid}/blob/${hash}`);
  assert.deepEqual(g.body, png);
  assert.match(g.headers['content-disposition'], /attachment/);
  s.clean();
});
test('a project is deleted by its owner only; connected clients are told', async () => {
  const { s, a, b, pid } = await world();
  await share(a, pid, 'boris', 'editor');
  const sb = await socket(b, pid, { since: 0 });
  assert.equal((await b.req('DELETE', `/api/projects/${pid}`)).status, 403);
  assert.equal((await a.req('DELETE', `/api/projects/${pid}`)).status, 200);
  assert.equal((await sb.next('gone')).t, 'gone');
  assert.equal((await a.req('GET', `/api/projects/${pid}`)).status, 404);
  assert.equal((await a.req('GET', '/api/projects')).json.projects.length, 0);
  s.clean();
});
test('the same on the JSONL journal (Node without node:sqlite)', async () => {
  const { s, a, pid } = await world({ storeKind: 'jsonl' });
  assert.equal(s.app.store.kind, 'jsonl');
  const sa = await socket(a, pid, { since: 0 });
  sa.send({ t: 'ops', seq: 1, ops: [{ k: 'ent.add', ent: wall(70) }] });
  assert.equal((await sa.next('ack')).v, 1);
  assert.equal((await a.req('GET', `/api/projects/${pid}/doc`)).json.ents.length, 3);
  sa.close();
  s.clean();
});
test('WebSocket ends with the session: logout, password change and a disabled user close it, and a late operation is refused', async () => {
  const { s, a, b, pid } = await world({ heartbeatMs: 100 });
  await share(a, pid, 'boris', 'editor');
  // logout
  const sa = await socket(a, pid, { since: 0 });
  await a.req('POST', '/api/logout');
  await wait(100);
  assert.ok(sa.closed, 'closed at logout');
  // password change
  const b2 = client(s.base);
  await b2.login('boris', 'boris-password');
  const sb = await socket(b2, pid, { since: 0 });
  assert.equal((await b2.req('POST', '/api/me/password', { old: 'boris-password', password: 'boris-new-password' })).status, 200);
  await wait(100);
  assert.ok(sb.closed, 'closed at password change');
  // a user disabled by another process (the store, no API): the heartbeat finds it
  await b2.login('boris', 'boris-new-password');
  const sc = await socket(b2, pid, { since: 0 });
  s.app.store.setDisabled(s.app.store.getUserByLogin('boris').id, true);
  await wait(400);
  assert.ok(sc.closed, 'closed by the heartbeat');
  // the session ends without a close event reaching the socket: an operation is refused and the connection closed
  await a.login('anna', 'anna-password');
  const sd = await socket(a, pid, { since: 0 });
  s.app.store.deleteSession(require('../lib/auth.js').tokenHash(a.cookie.split('=')[1]));
  sd.send({ t: 'ops', seq: 1, ops: [{ k: 'ent.add', ent: wall(80) }] });
  await wait(100);
  assert.ok(sd.closed && !sd.all.some(m => m.t === 'ack'), 'no ack after the session is gone');
  assert.equal(s.app.hub.runtime(pid).pd.get(80), null);
  s.clean();
});
test('limits: login body 4 KB, pictures quota per project, document size after operations', async () => {
  const crypto = require('node:crypto');
  const { s, a, pid } = await world({ blobQuota: 100, maxDoc: 3000 });
  const c = client(s.base);
  assert.equal((await c.req('POST', '/api/login', { login: 'anna', password: 'x'.repeat(5000) })).status, 413);
  const png = n => Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(n, 1)]);
  const put = b => a.req('PUT', `/api/projects/${pid}/blob/${crypto.createHash('sha256').update(b).digest('hex')}`, b);
  assert.equal((await put(png(60))).status, 200);
  assert.equal((await put(png(60))).status, 200, 'the same picture again takes nothing');
  assert.equal((await put(png(70))).status, 507, 'over the quota');
  const sa = await socket(a, pid, { since: 0 });
  sa.send({ t: 'ops', seq: 1, ops: [{ k: 'set', path: ['x', 'title'], val: 'я'.repeat(5000) }] });
  assert.equal((await sa.next('nack')).error, 'too-big');
  sa.close();
  s.clean();
});
run(__filename);
