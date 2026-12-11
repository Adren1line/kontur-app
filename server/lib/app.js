'use strict';
/**
 * server/lib/app.js — the HTTP and WebSocket interface of the collaboration server (ADR-003). `createApp(opts)` returns
 * { server, store, hub, close() }; server/index.js listens, server/test/*.js use the same object on a free port.
 *
 *   GET  /                      the cabinet page (login, projects) — server/web
 *   GET  /app                   the program page (dist/kontur-offline.html) for a signed-in user; /models/… and other dist files likewise
 *   POST /api/login | /api/logout · GET /api/me · POST /api/me/password
 *   GET|POST /api/users         administrator: list / create users
 *   GET|POST /api/projects · GET|PATCH|DELETE /api/projects/:id
 *   GET|PUT /api/projects/:id/doc       the whole document (PUT needs If-Match: version)
 *   GET|POST /api/projects/:id/ops      catch-up since version / send a batch (the same as the WebSocket message)
 *   GET  /api/projects/:id/history · POST|DELETE /api/projects/:id/members
 *   GET|PUT /api/projects/:id/blob/:hash   pictures and attachments by sha256 (once per project)
 *   GET  /ws?project=ID         WebSocket: hello / ops / presence / reserve / ping (see docs/adr/ADR-003-collaboration.md)
 * Every state-changing request needs the header X-Kontur: 1 (a page of another site cannot send it) and the cookie is SameSite=Strict.
 */
const http = require('node:http');
const https = require('node:https');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const auth = require('./auth.js');
const { openStore } = require('./store.js');
const { Hub } = require('./hub.js');
const { OpError, cleanDoc, emptyDoc } = require('./doc.js');
const ws = require('./ws.js');

const ROLES = ['owner', 'editor', 'commenter', 'viewer'];
const CAN_WRITE = new Set(['owner', 'editor']);
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.kmb': 'application/octet-stream', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8' };
const WEB_CSP = "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
const SEC = { 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'Cross-Origin-Opener-Policy': 'same-origin' };
const ID_RE = /^[a-f0-9]{16}$/;
const LOGIN_RE = /^[\p{L}\p{N}_.@-]{3,40}$/u;

class HttpError extends Error {
  constructor(status, msg, extra) {
    super(msg);
    this.status = status;
    this.extra = extra;
  }
}
const sha256 = b => crypto.createHash('sha256').update(b).digest('hex');
const imageMagic = b => (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) || (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) || (b.length > 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP');

/**
 * Creates the application. opts: dataDir, tls ({key, cert}: serve HTTPS; then also secureCookie), distDir (the built program, optional), webDir, port-free; limits: maxDoc (bytes), secureCookie.
 * Does not listen: call app.server.listen(port, host).
 */
function createApp(opts = {}) {
  const dataDir = opts.dataDir || path.join(process.cwd(), 'data');
  const distDir = opts.distDir ? path.resolve(opts.distDir) : null;
  const webDir = opts.webDir || path.join(__dirname, '..', 'web');
  const maxDoc = opts.maxDoc || 200 * 1024 * 1024;
  const log = opts.log || (() => {});
  const store = opts.store || openStore(dataDir, opts.storeKind);
  if (store.maybeCompact) store.maybeCompact();
  const hub = new Hub(store, { maxDoc });
  const blobQuota = opts.blobQuota || 500 * 1024 * 1024;
  /** Open WebSocket connections: { uid, sid, conn } — closed when the session ends or the user is disabled. */
  const live = new Set();
  const dropLive = (pred, code = 4004, why = 'session ended') => {
    for (const l of [...live]) if (pred(l)) l.conn.close(code, why);
  };
  /** True while the session of a connection is valid and the user is not disabled (the CLI is another process: the check reads the store). */
  const sessionLive = l => {
    const s = store.getSession(l.sid);
    const u = s && store.getUser(s.uid);
    return !!(s && s.exp > Date.now() && u && !u.disabled);
  };
  const limiter = new auth.LoginLimiter(opts.loginMax || 5, opts.loginWindowMs || 5 * 60 * 1000);
  const blobDir = path.join(dataDir, 'blobs');
  const scryptParams = opts.scrypt;

  const send = (res, status, body, headers = {}) => {
    const buf = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
    res.writeHead(status, { ...SEC, 'Content-Length': buf.length, 'Cache-Control': 'no-store', ...(typeof body === 'string' || Buffer.isBuffer(body) ? {} : { 'Content-Type': 'application/json; charset=utf-8' }), ...headers });
    res.end(buf);
  };
  const readBody = (req, limit) =>
    new Promise((resolve, reject) => {
      const chunks = [];
      let n = 0;
      req.on('data', c => {
        n += c.length;
        if (n > limit) {
          // the rest of the body is read and thrown away (the answer is sent with Connection: close, then the socket ends)
          if (chunks.length) chunks.length = 0;
          if (n - c.length <= limit) reject(new HttpError(413, 'too large'));
        } else chunks.push(c);
      });
      req.on('end', () => resolve(Buffer.concat(chunks)));
      req.on('error', reject);
    });
  const readJson = async (req, limit = 1024 * 1024) => {
    const b = await readBody(req, limit);
    if (!b.length) return {};
    try {
      const o = JSON.parse(b.toString('utf8'));
      if (!o || typeof o !== 'object') throw 0;
      return o;
    } catch (_) {
      throw new HttpError(400, 'bad JSON');
    }
  };

  /** The signed-in user of a request (cookie → session) or null. */
  function userOf(req) {
    const t = auth.parseCookies(req.headers.cookie)[auth.COOKIE];
    if (!t) return null;
    const h = auth.tokenHash(t);
    const s = store.getSession(h);
    const now = Date.now();
    if (!s || s.exp < now) return null;
    const u = store.getUser(s.uid);
    if (!u || u.disabled) return null;
    if (s.exp - now < (auth.SESSION_DAYS - 1) * 86400000) store.touchSession(h, now + auth.SESSION_DAYS * 86400000);
    return { id: u.id, login: u.login, role: u.role, sid: h };
  }
  const need = req => {
    const u = userOf(req);
    if (!u) throw new HttpError(401, 'login required');
    return u;
  };
  /** Project + role of the user in it; 404 for a project the user is not a member of (does not reveal that it exists). */
  const projectOf = (u, pid, roles) => {
    const role = ID_RE.test(pid) ? store.getRole(pid, u.id) : null;
    if (!role) throw new HttpError(404, 'no such project');
    if (roles && !roles.includes(role)) throw new HttpError(403, 'not allowed for your role');
    return role;
  };
  const sameOrigin = req => {
    const o = req.headers.origin;
    return !o || (() => { try { return new URL(o).host === req.headers.host; } catch (_) { return false; } })();
  };
  const ipOf = req => req.socket.remoteAddress || '?';

  // ---------- API ----------
  async function api(req, res, url) {
    const m = req.method;
    const p = url.pathname;
    if (m !== 'GET' && m !== 'HEAD') {
      if (req.headers['x-kontur'] !== '1' || !sameOrigin(req)) throw new HttpError(403, 'missing X-Kontur header or foreign origin');
    }
    if (p === '/api/login' && m === 'POST') {
      const b = await readJson(req, 4096);
      const login = String(b.login || '').trim();
      const k1 = ipOf(req) + '|' + login.toLowerCase(),
        k2 = ipOf(req) + '|*';
      const wait = Math.max(limiter.wait(k1), limiter.wait(k2, Date.now()));
      if (wait > 0) throw new HttpError(429, 'too many attempts, wait', { retryAfterSec: Math.ceil(wait / 1000) });
      const u = store.getUserByLogin(login);
      const okPw = auth.verifyPassword(b.password, u ? u.pass : auth.DUMMY);
      if (!u || !okPw || u.disabled) {
        limiter.fail(k1);
        limiter.fail(k2);
        log('login failed', login);
        throw new HttpError(401, 'wrong login or password');
      }
      limiter.ok(k1);
      const { token, hash } = auth.newToken();
      store.createSession(hash, u.id, Date.now() + auth.SESSION_DAYS * 86400000);
      store.purgeSessions(Date.now());
      return send(res, 200, { user: { id: u.id, login: u.login, role: u.role } }, { 'Set-Cookie': auth.sessionCookie(token, { secure: !!opts.secureCookie }) });
    }
    if (p === '/api/logout' && m === 'POST') {
      const u = userOf(req);
      if (u) {
        store.deleteSession(u.sid);
        dropLive(l => l.sid === u.sid);
      }
      return send(res, 200, { ok: true }, { 'Set-Cookie': auth.clearCookie() });
    }
    const u = need(req);
    if (p === '/api/me' && m === 'GET') return send(res, 200, { user: { id: u.id, login: u.login, role: u.role } });
    if (p === '/api/me/password' && m === 'POST') {
      const b = await readJson(req);
      const row = store.getUser(u.id);
      if (!auth.verifyPassword(b.old, row.pass)) throw new HttpError(403, 'wrong password');
      checkPassword(b.password);
      store.setPassword(u.id, auth.hashPassword(b.password, scryptParams));
      dropLive(l => l.uid === u.id);
      return send(res, 200, { ok: true }, { 'Set-Cookie': auth.clearCookie() });
    }
    if (p === '/api/users') {
      if (u.role !== 'admin') throw new HttpError(403, 'administrator only');
      if (m === 'GET') return send(res, 200, { users: store.listUsers() });
      if (m === 'POST') {
        const b = await readJson(req);
        const login = String(b.login || '').trim();
        if (!LOGIN_RE.test(login)) throw new HttpError(400, 'login: 3–40 letters, digits, _ . @ -');
        checkPassword(b.password);
        const role = b.role === 'admin' ? 'admin' : 'user';
        try {
          return send(res, 201, { user: store.createUser({ login, pass: auth.hashPassword(b.password, scryptParams), role }) });
        } catch (_) {
          throw new HttpError(409, 'login is taken');
        }
      }
    }
    if (p === '/api/projects') {
      if (m === 'GET') return send(res, 200, { projects: store.listProjects(u.id).map(x => ({ ...x, online: hub.who(x.id) })) });
      if (m === 'POST') {
        const b = await readJson(req, maxDoc);
        const name = String(b.name || '').trim().slice(0, 120);
        if (!name) throw new HttpError(400, 'name is required');
        const doc = b.doc ? cleanDoc(b.doc).doc : emptyDoc();
        const id = crypto.randomBytes(8).toString('hex');
        store.createProject({ id, name, owner: u.id, snap: JSON.stringify(doc) });
        return send(res, 201, { id, name, version: 0 });
      }
    }
    let mm = /^\/api\/projects\/([^/]+)(?:\/([a-z]+)(?:\/([^/]+))?)?$/.exec(p);
    if (!mm) throw new HttpError(404, 'no such route');
    const [, pid, sub, arg] = mm;
    const role = projectOf(u, pid);
    if (!sub) {
      if (m === 'GET') {
        const pr = store.getProject(pid);
        return send(res, 200, { id: pid, name: pr.name, role, version: hub.runtime(pid).version, owner: pr.owner, updated: pr.updated, members: store.listMembers(pid), online: hub.who(pid) });
      }
      if (m === 'PATCH') {
        projectOf(u, pid, ['owner']);
        const b = await readJson(req);
        const name = String(b.name || '').trim().slice(0, 120);
        if (!name) throw new HttpError(400, 'name is required');
        store.renameProject(pid, name);
        return send(res, 200, { ok: true });
      }
      if (m === 'DELETE') {
        projectOf(u, pid, ['owner']);
        hub.drop(pid);
        store.deleteProject(pid);
        fs.rmSync(path.join(blobDir, pid), { recursive: true, force: true });
        return send(res, 200, { ok: true });
      }
    }
    if (sub === 'doc') {
      if (m === 'GET') {
        const d = hub.read(pid);
        return send(res, 200, d.json, { 'Content-Type': 'application/json; charset=utf-8', 'X-Kontur-Version': String(d.version) });
      }
      if (m === 'PUT') {
        projectOf(u, pid, ['owner', 'editor']);
        const im = req.headers['if-match'];
        if (!/^\d+$/.test(String(im || ''))) throw new HttpError(428, 'If-Match: <version> is required');
        const raw = (await readBody(req, maxDoc)).toString('utf8');
        const r = hub.put(pid, { uid: u.id, login: u.login, cid: null, raw, ifMatch: +im });
        return send(res, 200, { version: r.v, fixed: r.san.fixed, dropped: r.san.dropped });
      }
    }
    if (sub === 'ops') {
      if (m === 'GET') {
        const since = +url.searchParams.get('since');
        if (!Number.isInteger(since) || since < 0) throw new HttpError(400, 'since=<version>');
        const list = hub.since(pid, since);
        if (!list) throw new HttpError(410, 'the log does not reach that far: load the document', { version: hub.runtime(pid).version });
        return send(res, 200, { version: hub.runtime(pid).version, entries: list });
      }
      if (m === 'POST') {
        projectOf(u, pid, ['owner', 'editor']);
        const b = await readJson(req, 16 * 1024 * 1024);
        const r = hub.submit(pid, { uid: u.id, login: u.login, cid: 'http-' + u.id, bid: typeof b.bid === 'string' ? b.bid.slice(0, 64) : null, base: b.base, ops: b.ops });
        return send(res, 200, { v: r.v, overlap: r.overlap, dup: r.dup });
      }
    }
    if (sub === 'history' && m === 'GET') return send(res, 200, { entries: hub.history(pid, Math.min(1000, +url.searchParams.get('limit') || 200)) });
    if (sub === 'members') {
      projectOf(u, pid, ['owner']);
      if (m === 'POST' || m === 'DELETE') {
        const b = await readJson(req);
        const t = store.getUserByLogin(String(b.login || ''));
        if (!t) throw new HttpError(404, 'no such user');
        if (store.getRole(pid, t.id) === 'owner') throw new HttpError(400, 'the owner stays');
        if (m === 'DELETE') {
          store.setMember(pid, t.id, null);
          hub.kick(pid, t.id);
        } else {
          if (!ROLES.includes(b.role) || b.role === 'owner') throw new HttpError(400, 'role: editor, commenter, viewer');
          store.setMember(pid, t.id, b.role);
          hub.kick(pid, t.id); // reconnects with the new role
        }
        return send(res, 200, { members: store.listMembers(pid) });
      }
    }
    if (sub === 'blob') {
      if (!/^[a-f0-9]{64}$/.test(arg || '')) throw new HttpError(400, 'blob name is the sha256 in hex');
      const f = path.join(blobDir, pid, arg);
      if (m === 'GET') {
        if (!fs.existsSync(f)) throw new HttpError(404, 'no such blob');
        const b = fs.readFileSync(f);
        return send(res, 200, b, { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'private, max-age=31536000, immutable', 'Content-Disposition': 'attachment' });
      }
      if (m === 'PUT') {
        projectOf(u, pid, ['owner', 'editor']);
        const b = await readBody(req, 12 * 1024 * 1024);
        if (sha256(b) !== arg) throw new HttpError(400, 'content does not match the hash');
        if (!imageMagic(b)) throw new HttpError(415, 'only png / jpeg / webp pictures');
        fs.mkdirSync(path.dirname(f), { recursive: true });
        if (!fs.existsSync(f)) {
          const used = fs.readdirSync(path.dirname(f)).reduce((n, x) => n + fs.statSync(path.join(path.dirname(f), x)).size, 0);
          if (used + b.length > blobQuota) throw new HttpError(507, 'the pictures of the project take too much (limit ' + Math.round(blobQuota / 1048576) + ' MB)');
        }
        fs.writeFileSync(f, b, { mode: 0o600 });
        return send(res, 200, { ok: true, size: b.length });
      }
    }
    throw new HttpError(404, 'no such route');
  }
  function checkPassword(pw) {
    if (typeof pw !== 'string' || pw.length < 8 || pw.length > 200) throw new HttpError(400, 'password: 8–200 characters');
  }

  // ---------- static files ----------
  function serveFile(res, file, headers = {}) {
    let b;
    try {
      b = fs.readFileSync(file);
    } catch (_) {
      throw new HttpError(404, 'not found');
    }
    send(res, 200, b, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', ...headers });
  }
  function web(req, res, url) {
    let p;
    try {
      p = decodeURIComponent(url.pathname);
    } catch (_) {
      throw new HttpError(400, 'bad path');
    }
    if (p === '/' || p === '/index.html') return serveFile(res, path.join(webDir, 'index.html'), { 'Content-Security-Policy': WEB_CSP });
    if (/^\/(cabinet\.(js|css))$/.test(p)) return serveFile(res, path.join(webDir, p.slice(1)), { 'Content-Security-Policy': WEB_CSP });
    if (p === '/health') return send(res, 200, { ok: true, store: store.kind });
    // the program and its files: for signed-in users only
    const u = userOf(req);
    if (!u) {
      if (p === '/app') return send(res, 302, '', { Location: '/' });
      throw new HttpError(401, 'login required');
    }
    if (!distDir) throw new HttpError(404, 'the program is not built here (dist/ is missing)');
    if (p === '/app') p = '/kontur-offline.html';
    const f = path.resolve(distDir, '.' + p);
    if (f !== distDir && !f.startsWith(distDir + path.sep)) throw new HttpError(404, 'not found');
    if (path.basename(f).startsWith('.') || /\.(map|sh)$/.test(f) || !fs.existsSync(f) || !fs.statSync(f).isFile()) throw new HttpError(404, 'not found');
    serveFile(res, f, { 'Cache-Control': p.endsWith('.html') ? 'no-cache' : 'private, max-age=3600' });
  }

  const handler = async (req, res) => {
    const t0 = Date.now();
    let url;
    try {
      url = new URL(req.url, 'http://x');
      if (req.method !== 'GET' && req.method !== 'HEAD' && !url.pathname.startsWith('/api/')) throw new HttpError(405, 'method not allowed');
      if (url.pathname.startsWith('/api/')) await api(req, res, url);
      else web(req, res, url);
    } catch (e) {
      const status = e.status || (e instanceof OpError ? (e.code === 'version' ? 409 : 400) : 500);
      if (status === 500) log('ERROR', req.method, req.url, e && e.stack);
      if (status === 413 && !res.headersSent) res.setHeader('Connection', 'close');
      if (!res.headersSent) send(res, status, { error: e instanceof OpError ? e.code : e.message || 'error', message: e.message, ...(e.extra || {}), ...(e.version != null ? { version: e.version } : {}) }, status === 429 && e.extra ? { 'Retry-After': String(e.extra.retryAfterSec) } : {});
    }
    log(req.method, req.url.split('?')[0], res.statusCode, Date.now() - t0 + 'ms');
  };
  // HTTPS when opts.tls = { key, cert } (the browser gives WebXR, Bluetooth, the camera and WebCrypto only to a secure page: ADR-003)
  const server = opts.tls ? https.createServer(opts.tls, handler) : http.createServer(handler);

  // ---------- WebSocket ----------
  server.on('upgrade', (req, socket) => {
    socket.on('error', () => {});
    const reject = (code, text) => socket.end(`HTTP/1.1 ${code} ${text}\r\nConnection: close\r\n\r\n`);
    let u, pid;
    try {
      const url = new URL(req.url, 'http://x');
      if (url.pathname !== '/ws') return reject(404, 'Not Found');
      if (!sameOrigin(req) || !req.headers.origin && opts.requireOrigin !== false) return reject(403, 'Forbidden');
      u = userOf(req);
      if (!u) return reject(401, 'Unauthorized');
      pid = url.searchParams.get('project');
      if (!ID_RE.test(pid || '') || !store.getRole(pid, u.id)) return reject(404, 'Not Found');
    } catch (_) {
      return reject(400, 'Bad Request');
    }
    const conn = ws.upgrade(req, socket, { expectMasked: true, maxMessage: 16 * 1024 * 1024 });
    if (!conn) return;
    const role = store.getRole(pid, u.id);
    const sendJson = o => conn.send(typeof o === 'string' ? o : JSON.stringify(o));
    const me = hub.join(pid, { uid: u.id, login: u.login, role, send: sendJson, close: () => conn.close(4001, 'access changed') });
    const lv = { uid: u.id, sid: u.sid, conn };
    live.add(lv);
    let hello = false,
      burst = 0,
      burstAt = Date.now();
    const hb = setInterval(() => {
      if (Date.now() - conn.lastRx > 70000) conn.close(1001, 'timeout');
      else if (!sessionLive(lv)) conn.close(4004, 'session ended');
      else conn.ping();
    }, opts.heartbeatMs || 25000);
    hb.unref();
    const helloTimer = setTimeout(() => !hello && conn.close(4002, 'hello expected'), 10000);
    helloTimer.unref();
    conn.onclose = () => {
      live.delete(lv);
      clearInterval(hb);
      clearTimeout(helloTimer);
      hub.leave(pid, me);
    };
    conn.onmessage = text => {
      const now = Date.now();
      if (now - burstAt > 1000) (burstAt = now), (burst = 0);
      if (++burst > 300) return conn.close(4003, 'too fast');
      let m;
      try {
        m = JSON.parse(text);
      } catch (_) {
        return conn.close(1003, 'JSON expected');
      }
      const rep = o => sendJson({ ...o, ...(m && m.seq != null ? { seq: m.seq } : {}) });
      try {
        if (!m || typeof m.t !== 'string') throw new OpError('bad-msg');
        if (m.t === 'ping') return rep({ t: 'pong' });
        if (m.t === 'hello') {
          if (hello) throw new OpError('bad-msg', 'second hello');
          hello = true;
          const rt = hub.runtime(pid);
          const since = m.since == null ? null : +m.since;
          let ops = null,
            resync = false;
          if (since == null) resync = true;
          else if (!Number.isInteger(since) || since > rt.version) throw new OpError('bad-since', 'version is ahead of the server: load the document');
          else if (since < rt.version) {
            ops = hub.since(pid, since);
            if (!ops) resync = true;
          } else ops = [];
          return sendJson({ t: 'welcome', cid: me.cid, user: u.login, role, v: rt.version, resync, entries: resync ? [] : ops, presence: hub.presence(rt) });
        }
        if (!hello) throw new OpError('bad-msg', 'hello first');
        if (m.t === 'presence') return hub.setPresence(pid, me, m);
        if (m.t === 'ops' || m.t === 'reserve') {
          if (!sessionLive(lv)) return conn.close(4004, 'session ended');
          if (!CAN_WRITE.has(role)) throw new OpError('read-only', 'your role does not allow changes');
          const a = { uid: u.id, login: u.login, cid: me.cid, bid: typeof m.bid === 'string' ? m.bid.slice(0, 64) : null, base: m.base };
          if (m.t === 'reserve') return rep({ t: 'ids', ...hub.reserve(pid, a, m.n) });
          const r = hub.submit(pid, { ...a, ops: m.ops });
          return rep({ t: 'ack', v: r.v, overlap: r.overlap, dup: r.dup });
        }
        throw new OpError('bad-msg', 'unknown message ' + m.t);
      } catch (e) {
        if (!(e instanceof OpError)) {
          log('ERROR ws', e && e.stack);
          return rep({ t: 'nack', error: 'internal' });
        }
        rep({ t: 'nack', error: e.code, message: e.message });
      }
    };
  });

  return {
    server,
    store,
    hub,
    limiter,
    /** Writes the snapshots, closes the connections and the storage. */
    close() {
      hub.flushAll();
      for (const r of hub.open.values()) for (const c of r.conns.values()) c.close && c.close();
      server.close();
      server.closeAllConnections && server.closeAllConnections();
      store.close();
    }
  };
}
module.exports = { createApp, HttpError, ROLES };
