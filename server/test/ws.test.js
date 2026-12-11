'use strict';
const { test, run, assert, wait } = require('./helpers.js');
const net = require('node:net');
const http = require('node:http');
const ws = require('../lib/ws.js');

/** A tiny server that upgrades and echoes. */
function echoServer() {
  const srv = http.createServer();
  const got = [];
  srv.on('upgrade', (req, socket) => {
    const c = ws.upgrade(req, socket, { maxMessage: 1000 });
    if (!c) return;
    c.onmessage = t => (got.push(t), c.send('echo:' + t));
    c.onclose = code => got.push('closed:' + code);
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r({ srv, got, url: 'http://127.0.0.1:' + srv.address().port + '/' })));
}
test('accept key from RFC 6455 section 1.3', () => {
  assert.equal(ws.acceptKey('dGhlIHNhbXBsZSBub25jZQ=='), 's3pPLMBiTxaQ9kYGzzhZRbK+xOo=');
});
test('echo, a long message, a fragmented message', async () => {
  const { srv, url } = await echoServer();
  const c = await ws.connect(url);
  const inbox = [];
  c.onmessage = t => inbox.push(t);
  c.send('привет');
  const long = 'x'.repeat(700);
  c.send(long);
  // 3 fragments of "ab" "cd" "ef"
  const part = (op, fin, s) => {
    const f = ws.frame(op, s, true);
    f[0] = (fin ? 0x80 : 0) | op;
    return f;
  };
  c.socket.write(Buffer.concat([part(1, false, 'ab'), part(0, false, 'cd'), part(0, true, 'ef')]));
  await wait(150);
  assert.deepEqual(inbox, ['echo:привет', 'echo:' + long, 'echo:abcdef']);
  c.close();
  srv.close();
});
test('an unmasked client frame closes the connection', async () => {
  const { srv, got, url } = await echoServer();
  const c = await ws.connect(url);
  c.socket.write(ws.frame(1, 'hi', false));
  await wait(150);
  assert.ok(got.includes('closed:1002'), got.join());
  srv.close();
});
test('a message over the limit closes with 1009', async () => {
  const { srv, got, url } = await echoServer();
  const c = await ws.connect(url);
  c.send('y'.repeat(2000));
  await wait(150);
  assert.ok(got.includes('closed:1009'), got.join());
  srv.close();
});
test('ping is answered with pong; binary frames are refused', async () => {
  const { srv, got, url } = await echoServer();
  const c = await ws.connect(url);
  let pong = false;
  c.socket.on('data', d => (pong = pong || (d[0] & 15) === 10));
  c.ping();
  await wait(100);
  assert.ok(pong, 'pong');
  c.socket.write(ws.frame(2, Buffer.from([1, 2]), true));
  await wait(100);
  assert.ok(got.includes('closed:1002'));
  srv.close();
});
test('a plain request without Upgrade headers gets 400', async () => {
  const { srv, url } = await echoServer();
  const u = new URL(url);
  const s = net.connect(+u.port, u.hostname);
  const bad = new Promise(r => s.once('data', d => r(String(d))));
  s.write('GET / HTTP/1.1\r\nHost: x\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n');
  assert.match(await bad, /^HTTP\/1\.1 400/);
  s.destroy();
  srv.close();
});
run(__filename);
