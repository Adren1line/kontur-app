'use strict';
const { test, run, assert, start, client, addUser, wait } = require('./helpers.js');
const auth = require('../lib/auth.js');

test('scrypt: right password passes, wrong one does not, hashes differ by salt, nothing readable is stored', () => {
  const p = { N: 1024, r: 8, p: 1, len: 32 };
  const h1 = auth.hashPassword('correct horse', p),
    h2 = auth.hashPassword('correct horse', p);
  assert.notEqual(h1, h2);
  assert.ok(auth.verifyPassword('correct horse', h1));
  assert.ok(!auth.verifyPassword('correct horsf', h1));
  assert.ok(!auth.verifyPassword('', h1));
  assert.ok(!auth.verifyPassword('x', 'plain-text'));
  assert.ok(!h1.includes('correct'));
});
test('login: right password gives an HttpOnly SameSite=Strict cookie; me, logout', async () => {
  const s = await start();
  addUser(s.app, 'anna', 'secret-pass-1');
  const c = client(s.base);
  assert.equal((await c.req('GET', '/api/me')).status, 401);
  const r = await c.login('anna', 'secret-pass-1');
  const sc = r.headers['set-cookie'][0];
  assert.match(sc, /^kontur_sid=[\w-]{40,}/);
  assert.match(sc, /HttpOnly/);
  assert.match(sc, /SameSite=Strict/);
  assert.equal((await c.req('GET', '/api/me')).json.user.login, 'anna');
  assert.equal(r.text.includes('pass'), false, 'the answer holds no hash');
  await c.req('POST', '/api/logout');
  assert.equal((await c.req('GET', '/api/me')).status, 401, 'the session is closed on the server');
  s.clean();
});
test('wrong password and unknown login give the same answer; the token is stored only as a hash', async () => {
  const s = await start();
  addUser(s.app, 'anna', 'secret-pass-1');
  const c = client(s.base);
  const a = await c.req('POST', '/api/login', { login: 'anna', password: 'nope-nope-1' });
  const b = await c.req('POST', '/api/login', { login: 'nobody', password: 'nope-nope-1' });
  assert.equal(a.status, 401);
  assert.equal(b.status, 401);
  assert.equal(a.text, b.text);
  await c.login('anna', 'secret-pass-1');
  const token = c.cookie.split('=')[1];
  assert.equal(s.app.store.getSession(token), null, 'the cookie value is not the stored key');
  assert.ok(s.app.store.getSession(auth.tokenHash(token)));
  s.clean();
});
test('five failures lock the login for a while, even with the right password', async () => {
  const s = await start({ loginMax: 3 });
  addUser(s.app, 'anna', 'secret-pass-1');
  const c = client(s.base);
  for (let i = 0; i < 3; i++) assert.equal((await c.req('POST', '/api/login', { login: 'anna', password: 'bad-bad-bad' })).status, 401);
  const r = await c.req('POST', '/api/login', { login: 'anna', password: 'secret-pass-1' });
  assert.equal(r.status, 429);
  assert.ok(+r.headers['retry-after'] > 0);
  s.clean();
});
test('an expired session and a disabled user do not pass', async () => {
  const s = await start();
  const u = addUser(s.app, 'anna', 'secret-pass-1');
  const c = client(s.base);
  await c.login('anna', 'secret-pass-1');
  s.app.store.createSession(auth.tokenHash(c.cookie.split('=')[1]), u.id, Date.now() - 1000); // expire it
  assert.equal((await c.req('GET', '/api/me')).status, 401);
  await c.login('anna', 'secret-pass-1');
  s.app.store.setDisabled(u.id, true);
  assert.equal((await c.req('GET', '/api/me')).status, 401);
  assert.equal((await c.req('POST', '/api/login', { login: 'anna', password: 'secret-pass-1' })).status, 401);
  s.clean();
});
test('a state-changing request without X-Kontur, or from a foreign Origin, is refused', async () => {
  const s = await start();
  addUser(s.app, 'anna', 'secret-pass-1');
  const c = client(s.base);
  await c.login('anna', 'secret-pass-1');
  const r1 = await c.req('POST', '/api/projects', { name: 'x' }, { 'X-Kontur': '' });
  assert.equal(r1.status, 403);
  const r2 = await c.req('POST', '/api/projects', { name: 'x' }, { Origin: 'http://evil.example' });
  assert.equal(r2.status, 403);
  assert.equal((await c.req('POST', '/api/projects', { name: 'x' }, { Origin: s.base })).status, 201);
  s.clean();
});
test('users: only an administrator creates them; short password and bad login are refused; password change closes sessions', async () => {
  const s = await start();
  addUser(s.app, 'root', 'root-pass-123', 'admin');
  addUser(s.app, 'anna', 'secret-pass-1');
  const a = client(s.base),
    r = client(s.base);
  await a.login('anna', 'secret-pass-1');
  await r.login('root', 'root-pass-123');
  assert.equal((await a.req('POST', '/api/users', { login: 'x1x', password: 'longenough1' })).status, 403);
  assert.equal((await r.req('POST', '/api/users', { login: 'bob', password: 'short' })).status, 400);
  assert.equal((await r.req('POST', '/api/users', { login: 'b<b', password: 'longenough1' })).status, 400);
  assert.equal((await r.req('POST', '/api/users', { login: 'bob', password: 'longenough1' })).status, 201);
  assert.equal((await r.req('POST', '/api/users', { login: 'bob', password: 'longenough1' })).status, 409);
  assert.deepEqual((await r.req('GET', '/api/users')).json.users.map(u => u.login), ['root', 'anna', 'bob']);
  const b = client(s.base);
  await b.login('bob', 'longenough1');
  assert.equal((await b.req('POST', '/api/me/password', { old: 'wrong-wrong', password: 'new-password-1' })).status, 403);
  assert.equal((await b.req('POST', '/api/me/password', { old: 'longenough1', password: 'new-password-1' })).status, 200);
  assert.equal((await b.req('GET', '/api/me')).status, 401, 'the cookie is cleared');
  await b.login('bob', 'new-password-1');
  s.clean();
});
test('the page of the program is for signed-in users only; files stay inside dist', async () => {
  const fs = require('node:fs'),
    path = require('node:path');
  const { tmp, rm } = require('./helpers.js');
  const dist = tmp();
  fs.writeFileSync(path.join(dist, 'kontur-offline.html'), '<html>kontur</html>');
  fs.mkdirSync(path.join(dist, 'models'));
  fs.writeFileSync(path.join(dist, 'models', 'a.kmb'), 'KMB');
  fs.writeFileSync(path.join(path.dirname(dist), 'secret-outside.txt'), 'top secret');
  const s = await start({ distDir: dist });
  addUser(s.app, 'anna', 'secret-pass-1');
  const c = client(s.base);
  assert.equal((await c.req('GET', '/models/a.kmb')).status, 401);
  assert.equal((await c.req('GET', '/app')).status, 302);
  assert.equal((await c.req('GET', '/')).status, 200, 'the cabinet itself is open');
  assert.match((await c.req('GET', '/')).headers['content-security-policy'], /script-src 'self'/);
  await c.login('anna', 'secret-pass-1');
  assert.equal((await c.req('GET', '/app')).text, '<html>kontur</html>');
  assert.equal((await c.req('GET', '/models/a.kmb')).text, 'KMB');
  const name = path.basename(dist);
  for (const bad of ['/../secret-outside.txt', '/%2e%2e/secret-outside.txt', '/..%2fsecret-outside.txt', '/models/../../secret-outside.txt', '/' + name + '/../x'])
    assert.notEqual((await c.req('GET', bad)).text, 'top secret', bad);
  assert.equal((await c.req('GET', '/%2e%2e%2fsecret-outside.txt')).status, 404);
  s.clean();
  rm(dist);
  fs.rmSync(path.join(path.dirname(dist), 'secret-outside.txt'));
});
test('HTTPS: the cookie is Secure and the cabinet answers over TLS (skipped without openssl)', async () => {
  const { spawnSync } = require('node:child_process');
  const fs = require('node:fs'),
    path = require('node:path'),
    https = require('node:https');
  const { tmp, rm } = require('./helpers.js');
  const d = tmp();
  const r = spawnSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', path.join(d, 'k.pem'), '-out', path.join(d, 'c.pem'), '-days', '2', '-subj', '/CN=127.0.0.1', '-addext', 'subjectAltName=IP:127.0.0.1'], { encoding: 'utf8' });
  if (r.status !== 0) return console.log('     (no openssl, skipped)');
  const cert = fs.readFileSync(path.join(d, 'c.pem'));
  const s = await start({ tls: { key: fs.readFileSync(path.join(d, 'k.pem')), cert }, secureCookie: true });
  addUser(s.app, 'anna', 'secret-pass-1');
  const res = await new Promise((ok, bad) => {
    const body = JSON.stringify({ login: 'anna', password: 'secret-pass-1' });
    const q = https.request({ host: '127.0.0.1', port: s.port, path: '/api/login', method: 'POST', ca: cert, headers: { 'X-Kontur': '1', 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } }, x => (x.resume(), x.on('end', () => ok(x))));
    q.on('error', bad);
    q.end(body);
  });
  assert.equal(res.statusCode, 200);
  assert.match(res.headers['set-cookie'][0], /; Secure/);
  s.clean();
  rm(d);
});
run(__filename);
