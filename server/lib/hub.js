'use strict';
/**
 * server/lib/hub.js — projects in memory: the document, the version, the log of operations, the connected clients and who is where.
 *
 * Version: a number that grows by one with every accepted batch of operations (and with every whole-document save). A client
 * that knows version N gets the batches N+1… to catch up; if N is older than the log kept (trimLog) it must load the document again.
 * Order of operations is the order the server accepted them (one Node process, one thread): the last write of a field wins, and
 * the answer tells the author which elements somebody else changed after the version the author based the batch on (`overlap`).
 */
const crypto = require('node:crypto');
const { ProjectDoc, OpError, cleanDoc, emptyDoc } = require('./doc.js');

const KEEP_LOG = 5000; // versions kept behind the snapshot
const SNAP_EVERY = 200; // operations between snapshots
const SNAP_MS = 5000;
const RECENT = 2000; // entries remembered for the overlap hint and for dedupe of retried batches
const PRESENCE_MAX_SEL = 200;

class Hub {
  constructor(store, { now = Date.now, maxDoc = 200 * 1024 * 1024 } = {}) {
    this.maxDoc = maxDoc;
    this.store = store;
    this.now = now;
    this.open = new Map();
  }
  /** The runtime of a project (loaded from the snapshot + log on first use) or null when it does not exist. */
  runtime(pid) {
    let r = this.open.get(pid);
    if (r) return r;
    const p = this.store.getProject(pid);
    if (!p) return null;
    let doc;
    if (p.snap) doc = cleanDoc(p.snap).doc;
    else doc = emptyDoc();
    const pd = new ProjectDoc(doc);
    let version = p.snapVersion;
    const recent = [];
    const bids = new Map();
    for (const e of this.store.logSince(pid, Math.max(p.floor, Math.min(p.snapVersion, p.version - RECENT)))) {
      const body = JSON.parse(e.body);
      if (e.v > p.snapVersion && body.ops) {
        pd.apply(body.ops);
        version = e.v;
      }
      if (body.ops) recent.push({ v: e.v, cid: e.cid, t: ProjectDoc.touched(body.ops) });
      if (e.bid) bids.set(e.bid, e.v);
    }
    if (version < p.version) version = p.version; // entries of whole-document saves are covered by the snapshot
    r = { id: pid, size: (p.snap || '').length, pd, version, floor: p.floor, recent, bids, conns: new Map(), opsSinceSnap: version - p.snapVersion, timer: null };
    this.open.set(pid, r);
    return r;
  }
  /** Document JSON and version of a project (for GET). */
  read(pid) {
    const r = this.runtime(pid);
    return r ? { version: r.version, json: r.pd.json() } : null;
  }
  /** Accepts a batch of operations. Returns { v, overlap, dup }; throws OpError. `bid` (client-made unique id) makes a retry harmless. */
  submit(pid, { uid, login, cid, bid, base, ops }) {
    const r = this.runtime(pid);
    if (!r) throw new OpError('no-project');
    if (bid && r.bids.has(bid)) return { v: r.bids.get(bid), overlap: [], dup: true };
    const clean = r.pd.check(ops);
    // the size of the document only grows by what is added (a cheap upper bound; the exact size is taken at every snapshot)
    const grow = JSON.stringify(clean).length;
    if (r.size + grow > this.maxDoc) throw new OpError('too-big', 'the project would be larger than ' + Math.round(this.maxDoc / 1048576) + ' MB');
    r.size += grow;
    r.pd.apply(clean);
    const v = ++r.version;
    const ts = this.now();
    this.store.appendLog(pid, { v, ts, uid, cid, bid, body: JSON.stringify({ ops: clean }) });
    const t = ProjectDoc.touched(clean);
    // elements of this batch that another client changed after `base`
    let overlap = [];
    if (Number.isInteger(base) && base < v - 1) {
      const mine = new Set(t);
      const o = new Set();
      for (const e of r.recent) if (e.v > base && e.cid !== cid) for (const x of e.t) if (mine.has(x)) o.add(x);
      overlap = [...o];
    }
    r.recent.push({ v, cid, t });
    if (r.recent.length > RECENT) r.recent.shift();
    if (bid) {
      r.bids.set(bid, v);
      if (r.bids.size > RECENT) r.bids.delete(r.bids.keys().next().value);
    }
    r.opsSinceSnap++;
    this._snapLater(r);
    this._broadcast(r, { t: 'ops', v, cid, user: login, ops: clean, ts }, cid);
    return { v, overlap, dup: false };
  }
  /** Replaces the whole document (save from the program). `ifMatch` — the version the client based it on. */
  put(pid, { uid, login, cid, raw, ifMatch }) {
    const r = this.runtime(pid);
    if (!r) throw new OpError('no-project');
    if (ifMatch !== r.version) throw Object.assign(new OpError('version', 'the project changed: version is ' + r.version), { version: r.version });
    const { doc, san } = cleanDoc(raw);
    r.pd = new ProjectDoc(doc);
    const js = r.pd.json();
    r.size = js.length;
    const v = ++r.version;
    const ts = this.now();
    this.store.appendLog(pid, { v, ts, uid, cid, body: JSON.stringify({ k: 'put' }) }, js);
    r.opsSinceSnap = 0;
    r.recent.length = 0;
    this._broadcast(r, { t: 'reset', v, cid, user: login, ts }, cid);
    return { v, san };
  }
  /** Reserves a block of element ids for a client (so two clients never make the same id). */
  reserve(pid, args, n) {
    n = Math.max(1, Math.min(10000, n | 0));
    const r = this.runtime(pid);
    const from = r.pd.doc.nextId;
    const res = this.submit(pid, { ...args, ops: [{ k: 'set', path: ['nextId'], val: from + n }] });
    return { from, n, v: res.v };
  }
  /** Log entries after version `since` as messages; null when the log no longer reaches back that far (load the document again). */
  since(pid, since) {
    const r = this.runtime(pid);
    if (!r || since > r.version) return null;
    if (since < r.floor) return null;
    const out = [];
    for (const e of this.store.logSince(pid, since)) {
      const b = JSON.parse(e.body);
      if (!b.ops) return null; // a whole-document save in between: load again
      out.push({ v: e.v, cid: e.cid, uid: e.uid, ts: e.ts, ops: b.ops });
    }
    return out;
  }
  /** History: who changed what (no operation bodies). */
  history(pid, limit = 200) {
    const r = this.runtime(pid);
    const from = Math.max(r.floor, r.version - limit);
    const names = new Map();
    return this.store.logSince(pid, from).map(e => {
      const b = JSON.parse(e.body);
      if (!names.has(e.uid)) names.set(e.uid, (this.store.getUser(e.uid) || {}).login || '?');
      return { v: e.v, ts: e.ts, user: names.get(e.uid), kind: b.ops ? 'ops' : 'put', count: b.ops ? b.ops.length : 0, touched: b.ops ? [...new Set(ProjectDoc.touched(b.ops))].slice(0, 20) : [] };
    });
  }

  /** A client joins a project. `send(obj)` delivers a message to it. Returns the connection record. */
  join(pid, { uid, login, role, send, close }) {
    const r = this.runtime(pid);
    if (!r) throw new OpError('no-project');
    const cid = crypto.randomBytes(6).toString('hex');
    const c = { cid, uid, login, role, send, close, pres: { sel: [], cur: null, lv: null }, seen: 0 };
    r.conns.set(cid, c);
    this._presence(r);
    return c;
  }
  leave(pid, c) {
    const r = this.open.get(pid);
    if (!r || !r.conns.delete(c.cid)) return;
    this._presence(r);
    if (!r.conns.size) this.flush(pid);
  }
  /** A client reports where it is: selection, cursor (plan coordinates), level. Small and not stored. */
  setPresence(pid, c, p) {
    const sel = Array.isArray(p.sel) ? p.sel.filter(Number.isInteger).slice(0, PRESENCE_MAX_SEL) : [];
    const cur = p.cur && Number.isFinite(p.cur.x) && Number.isFinite(p.cur.y) ? { x: p.cur.x, y: p.cur.y } : null;
    const lv = typeof p.lv === 'string' || Number.isFinite(p.lv) ? String(p.lv).slice(0, 40) : null;
    c.pres = { sel, cur, lv };
    const r = this.open.get(pid);
    if (r) this._broadcast(r, { t: 'presence', list: this.presence(r), cid: c.cid }, null);
  }
  presence(r) {
    return [...r.conns.values()].map(c => ({ cid: c.cid, user: c.login, role: c.role, ...c.pres }));
  }
  _presence(r) {
    this._broadcast(r, { t: 'presence', list: this.presence(r) }, null);
  }
  /** Users connected to a project (login list). */
  who(pid) {
    const r = this.open.get(pid);
    return r ? [...new Set([...r.conns.values()].map(c => c.login))] : [];
  }
  _broadcast(r, msg, exceptCid) {
    const s = JSON.stringify(msg);
    for (const c of r.conns.values()) if (c.cid !== exceptCid) c.send(s);
  }
  _snapLater(r) {
    if (r.opsSinceSnap >= SNAP_EVERY) return this.flush(r.id);
    if (!r.timer) {
      r.timer = setTimeout(() => this.flush(r.id), SNAP_MS);
      r.timer.unref();
    }
  }
  /** Writes the snapshot of a project now (the log behind it can be trimmed). */
  flush(pid) {
    const r = this.open.get(pid);
    if (!r) return;
    if (r.timer) clearTimeout(r.timer);
    r.timer = null;
    if (r.opsSinceSnap > 0) {
      const js = r.pd.json();
      r.size = js.length;
      this.store.saveSnap(pid, r.version, js);
      this.store.trimLog(pid, KEEP_LOG);
      r.floor = this.store.getProject(pid).floor;
      r.opsSinceSnap = 0;
    }
    if (!r.conns.size) this.open.delete(pid);
  }
  flushAll() {
    for (const pid of [...this.open.keys()]) this.flush(pid);
  }
  /** Disconnects the connections of one user (access removed). */
  kick(pid, uid) {
    const r = this.open.get(pid);
    if (r) for (const c of [...r.conns.values()]) if (c.uid === uid && c.close) c.close();
  }
  /** The project was deleted: disconnect everyone. */
  drop(pid, why = 'project deleted') {
    const r = this.open.get(pid);
    if (!r) return;
    this._broadcast(r, { t: 'gone', why }, null);
    for (const c of r.conns.values()) if (c.close) c.close();
    if (r.timer) clearTimeout(r.timer);
    this.open.delete(pid);
  }
}
module.exports = { Hub, KEEP_LOG };
