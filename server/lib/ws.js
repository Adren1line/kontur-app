'use strict';
/**
 * server/lib/ws.js — a minimal WebSocket (RFC 6455) for the collaboration server: server side only, text frames, ping / pong,
 * close, fragmented messages, client frames must be masked, size limit. Written by hand because the environment has no
 * packages (no network); about 150 lines, covered by server/test/ws.test.js. Also holds a small client used by the tests.
 */
const crypto = require('node:crypto');
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const OP = { CONT: 0, TEXT: 1, BIN: 2, CLOSE: 8, PING: 9, PONG: 10 };

/** Encodes one unmasked (server) or masked (client) frame. */
function frame(op, payload, mask) {
  const p = Buffer.isBuffer(payload) ? payload : Buffer.from(payload);
  const n = p.length;
  const head = n < 126 ? 2 : n < 65536 ? 4 : 10;
  const buf = Buffer.alloc(head + (mask ? 4 : 0) + n);
  buf[0] = 0x80 | op;
  const m = mask ? 0x80 : 0;
  if (n < 126) buf[1] = m | n;
  else if (n < 65536) {
    buf[1] = m | 126;
    buf.writeUInt16BE(n, 2);
  } else {
    buf[1] = m | 127;
    buf.writeBigUInt64BE(BigInt(n), 2);
  }
  if (mask) {
    const k = crypto.randomBytes(4);
    k.copy(buf, head);
    for (let i = 0; i < n; i++) buf[head + 4 + i] = p[i] ^ k[i & 3];
  } else p.copy(buf, head);
  return buf;
}

/**
 * A WebSocket connection over a socket after the handshake. Events through callbacks: onmessage(text), onclose(code).
 * `expectMasked` — true on the server (a client frame without a mask is a protocol error).
 */
class Conn {
  constructor(socket, { expectMasked = true, maxMessage = 8 * 1024 * 1024 } = {}) {
    this.socket = socket;
    this.expectMasked = expectMasked;
    this.maxMessage = maxMessage;
    this.buf = Buffer.alloc(0);
    this.parts = [];
    this.partsLen = 0;
    this.closed = false;
    this.lastRx = Date.now();
    this.onmessage = () => {};
    this.onclose = () => {};
    socket.setNoDelay(true);
    socket.on('data', d => this._data(d));
    socket.on('close', () => this._end(1006));
    socket.on('error', () => this._end(1006));
  }
  /** Sends a text message; false when the connection is closed. */
  send(text) {
    if (this.closed) return false;
    this.socket.write(frame(OP.TEXT, text, !this.expectMasked));
    return true;
  }
  /** Sends the close frame and ends the connection. */
  close(code = 1000, reason = '') {
    if (this.closed) return;
    const r = Buffer.from(reason).subarray(0, 100);
    const p = Buffer.alloc(2 + r.length);
    p.writeUInt16BE(code, 0);
    r.copy(p, 2);
    try {
      this.socket.write(frame(OP.CLOSE, p, !this.expectMasked));
    } catch (_) {}
    this.socket.end();
    this._end(code);
  }
  ping() {
    if (!this.closed) this.socket.write(frame(OP.PING, '', !this.expectMasked));
  }
  _end(code) {
    if (this.closed) return;
    this.closed = true;
    this.socket.destroy();
    this.onclose(code);
  }
  _data(d) {
    this.lastRx = Date.now();
    this.buf = this.buf.length ? Buffer.concat([this.buf, d]) : d;
    try {
      for (;;) {
        const b = this.buf;
        if (b.length < 2) return;
        const fin = !!(b[0] & 0x80),
          op = b[0] & 15,
          masked = !!(b[1] & 0x80);
        if (b[0] & 0x70) throw new Error('reserved bits');
        if (masked !== this.expectMasked) throw new Error('mask');
        let n = b[1] & 127,
          at = 2;
        if (n === 126) {
          if (b.length < 4) return;
          n = b.readUInt16BE(2);
          at = 4;
        } else if (n === 127) {
          if (b.length < 10) return;
          const big = b.readBigUInt64BE(2);
          if (big > BigInt(this.maxMessage)) throw new Error('too big');
          n = Number(big);
          at = 10;
        }
        if (op >= 8 && (!fin || n > 125)) throw new Error('bad control frame');
        if (n + this.partsLen > this.maxMessage) throw new Error('too big');
        const need = at + (masked ? 4 : 0) + n;
        if (b.length < need) return;
        let p = b.subarray(at + (masked ? 4 : 0), need);
        if (masked) {
          const k = b.subarray(at, at + 4);
          p = Buffer.from(p);
          for (let i = 0; i < p.length; i++) p[i] ^= k[i & 3];
        }
        this.buf = b.subarray(need);
        if (op === OP.PING) this.socket.write(frame(OP.PONG, p, !this.expectMasked));
        else if (op === OP.PONG) continue;
        else if (op === OP.CLOSE) {
          this.close(1000);
          return;
        } else if (op === OP.TEXT || op === OP.CONT || op === OP.BIN) {
          if (op === OP.BIN) throw new Error('binary frames are not accepted');
          if (op === OP.CONT && !this.parts.length) throw new Error('unexpected continuation');
          if (op === OP.TEXT && this.parts.length) throw new Error('unfinished message');
          this.parts.push(p);
          this.partsLen += p.length;
          if (fin) {
            const text = Buffer.concat(this.parts).toString('utf8');
            this.parts = [];
            this.partsLen = 0;
            this.onmessage(text);
          }
        } else throw new Error('unknown opcode');
      }
    } catch (e) {
      this.close(e.message === 'too big' ? 1009 : 1002, e.message);
    }
  }
}

/** The Sec-WebSocket-Accept value for a key. */
const acceptKey = key => crypto.createHash('sha1').update(key + GUID).digest('base64');

/** Answers a valid upgrade request and returns the Conn; null (and 400) when it is not a WebSocket upgrade. */
function upgrade(req, socket, opts) {
  const key = req.headers['sec-websocket-key'];
  if (
    String(req.headers.upgrade || '').toLowerCase() !== 'websocket' ||
    !key ||
    req.headers['sec-websocket-version'] !== '13'
  ) {
    socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
    return null;
  }
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' +
      acceptKey(key) +
      '\r\n\r\n'
  );
  return new Conn(socket, opts);
}

/** Test client: connects to http://host:port/path with headers, resolves with a Conn (expectMasked=false) once upgraded. */
function connect(url, headers = {}) {
  const http = require('node:http');
  const u = new URL(url);
  return new Promise((resolve, reject) => {
    const key = crypto.randomBytes(16).toString('base64');
    const req = http.request({
      host: u.hostname,
      port: u.port,
      path: u.pathname + u.search,
      headers: {
        Connection: 'Upgrade',
        Upgrade: 'websocket',
        'Sec-WebSocket-Key': key,
        'Sec-WebSocket-Version': '13',
        ...headers
      }
    });
    req.on('upgrade', (res, socket, head) => {
      if (res.headers['sec-websocket-accept'] !== acceptKey(key)) return reject(new Error('bad accept'));
      const c = new Conn(socket, { expectMasked: false });
      if (head && head.length) c._data(head);
      resolve(c);
    });
    req.on('response', res => reject(new Error('refused: HTTP ' + res.statusCode)));
    req.on('error', reject);
    req.end();
  });
}

module.exports = { Conn, upgrade, connect, frame, acceptKey, OP };
