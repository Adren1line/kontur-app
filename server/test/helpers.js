'use strict';
// Helpers of the server tests: a tiny runner, a server on a free port with a temporary data folder, a client with a cookie.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert/strict');
const { createApp } = require('../lib/app.js');
const ws = require('../lib/ws.js');

const tests = [];
const test = (name, fn) => tests.push([name, fn]);
/** Runs the registered tests one after another; prints ALL OK when every one passes (the regression test looks for it). */
async function run(file) {
  let bad = 0;
  for (const [name, fn] of tests) {
    try {
      await fn();
      console.log('ok  ', name);
    } catch (e) {
      bad++;
      console.log('FAIL', name, '\n    ', (e && e.stack ? e.stack.split('\n').slice(0, 4).join('\n     ') : e));
    }
  }
  console.log(bad ? `${path.basename(file)}: ${bad} FAILED` : 'ALL OK');
  process.exit(bad ? 1 : 0);
}
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'kontur-srv-'));
const rm = d => fs.rmSync(d, { recursive: true, force: true });

/** A server on 127.0.0.1 and a free port. opts as createApp; `dir` — reuse a data folder (restart tests). */
async function start(opts = {}) {
  const dir = opts.dir || tmp();
  const app = createApp({ dataDir: dir, scrypt: { N: 1024, r: 8, p: 1, len: 32 }, ...opts });
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const port = app.server.address().port;
  return { app, dir, port, base: 'http://127.0.0.1:' + port, stop: () => app.close(), clean: () => (app.close(), rm(dir)) };
}
/** An HTTP client with its own cookie. */
function client(base) {
  const c = { cookie: '', base };
  c.req = (method, p, body, headers = {}) =>
    new Promise((resolve, reject) => {
      const data = body === undefined ? null : Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
      const u = new URL(base + p);
      const r = http.request({ host: u.hostname, port: u.port, path: u.pathname + u.search, method, headers: { 'X-Kontur': '1', ...(data ? { 'Content-Type': 'application/json', 'Content-Length': data.length } : {}), ...(c.cookie ? { Cookie: c.cookie } : {}), ...headers } }, res => {
        const ch = [];
        res.on('data', d => ch.push(d));
        res.on('end', () => {
          const sc = res.headers['set-cookie'];
          if (sc) c.cookie = sc[0].split(';')[0].endsWith('=') ? '' : sc[0].split(';')[0];
          const text = Buffer.concat(ch).toString('utf8');
          let json = null;
          try {
            json = JSON.parse(text);
          } catch (_) {}
          resolve({ status: res.statusCode, headers: res.headers, text, json, body: Buffer.concat(ch) });
        });
      });
      r.on('error', reject);
      if (data) r.write(data);
      r.end();
    });
  c.login = async (login, password) => {
    const r = await c.req('POST', '/api/login', { login, password });
    assert.equal(r.status, 200, 'login ' + login + ': ' + r.text);
    return r;
  };
  return c;
}
/** A WebSocket session of a client: send(obj), next(type) resolves with the next message of the type, all — what arrived. */
async function socket(cl, project, { hello = true, since = null, origin } = {}) {
  const conn = await ws.connect(cl.base.replace('http', 'ws') + '/ws?project=' + project, { Cookie: cl.cookie, Origin: origin || cl.base });
  const s = { conn, all: [], waiters: [], closed: null };
  conn.onmessage = t => {
    const m = JSON.parse(t);
    s.all.push(m);
    for (const w of [...s.waiters]) if (w.pred(m)) (s.waiters.splice(s.waiters.indexOf(w), 1), w.res(m));
  };
  conn.onclose = c => {
    s.closed = c;
    for (const w of s.waiters) w.rej(new Error('closed ' + c));
  };
  s.send = o => conn.send(JSON.stringify(o));
  s.next = (pred, ms = 3000) => {
    const f = typeof pred === 'string' ? m => m.t === pred : pred;
    const had = s.all.find(m => f(m) && !m.__taken);
    if (had) return (had.__taken = true), Promise.resolve(had);
    return new Promise((res, rej) => {
      const w = { pred: m => f(m) && !m.__taken, res: m => ((m.__taken = true), res(m)), rej };
      s.waiters.push(w);
      setTimeout(() => rej(new Error('timeout waiting for ' + (typeof pred === 'string' ? pred : 'message'))), ms).unref();
    });
  };
  s.close = () => conn.close();
  if (hello) {
    s.send({ t: 'hello', since });
    s.welcome = await s.next('welcome');
  }
  return s;
}
/** Makes a user straight in the store (fast scrypt of the test server). */
function addUser(app, login, password, role = 'user') {
  const auth = require('../lib/auth.js');
  return app.store.createUser({ login, pass: auth.hashPassword(password, { N: 1024, r: 8, p: 1, len: 32 }), role });
}
const wait = ms => new Promise(r => setTimeout(r, ms));
module.exports = { test, run, start, client, socket, addUser, tmp, rm, wait, assert };
