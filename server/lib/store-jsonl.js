'use strict';
/**
 * server/lib/store-jsonl.js — the same storage contract as store-sqlite.js for a Node without node:sqlite (< 22.5): the state
 * lives in memory, every change is appended as one JSON line to `journal.jsonl` and replayed at start; compact() rewrites the
 * journal from the state (maybeCompact at the start of the server). One process only.
 *
 * Contract (both stores): createUser getUserByLogin getUser listUsers setPassword setDisabled · createSession getSession
 * touchSession deleteSession purgeSessions · createProject getProject listProjects renameProject deleteProject · setMember
 * getRole listMembers · appendLog logSince saveSnap trimLog · backup close.
 */
const fs = require('node:fs');
const path = require('node:path');

class JsonlStore {
  constructor(dir) {
    fs.mkdirSync(dir, { recursive: true });
    this.kind = 'jsonl';
    this.file = path.join(dir, 'journal.jsonl');
    this.users = new Map(); // id -> {id, login, pass, role, disabled, created}
    this.sessions = new Map(); // hash -> {uid, exp}
    this.projects = new Map(); // id -> project + {members: Map(uid->role), log: [entries]}
    this.nextUser = 1;
    if (fs.existsSync(this.file)) {
      for (const line of fs.readFileSync(this.file, 'utf8').split('\n')) {
        if (!line) continue;
        try {
          this._apply(JSON.parse(line));
        } catch (_) {
          // a half-written last line (power loss) is skipped
        }
      }
    }
    this.fd = fs.openSync(this.file, 'a');
  }
  _w(rec) {
    this._apply(rec);
    fs.writeSync(this.fd, JSON.stringify(rec) + '\n');
  }
  _apply(r) {
    switch (r.t) {
      case 'user':
        this.users.set(r.id, { id: r.id, login: r.login, pass: r.pass, role: r.role, disabled: 0, created: r.created });
        this.nextUser = Math.max(this.nextUser, r.id + 1);
        break;
      case 'pass': {
        const u = this.users.get(r.id);
        if (u) u.pass = r.pass;
        for (const [h, s] of this.sessions) if (s.uid === r.id) this.sessions.delete(h);
        break;
      }
      case 'dis': {
        const u = this.users.get(r.id);
        if (u) u.disabled = r.on ? 1 : 0;
        if (r.on) for (const [h, s] of this.sessions) if (s.uid === r.id) this.sessions.delete(h);
        break;
      }
      case 'sess':
        this.sessions.set(r.h, { uid: r.uid, exp: r.exp });
        break;
      case 'sessdel':
        this.sessions.delete(r.h);
        break;
      case 'purge':
        for (const [h, s] of this.sessions) if (s.exp < r.now) this.sessions.delete(h);
        break;
      case 'proj':
        this.projects.set(r.id, { id: r.id, name: r.name, owner: r.owner, created: r.created, updated: r.created, version: 0, snapVersion: 0, snap: r.snap || '', floor: 0, members: new Map([[r.owner, 'owner']]), log: [] });
        break;
      case 'ren': {
        const p = this.projects.get(r.id);
        if (p) p.name = r.name;
        break;
      }
      case 'pdel':
        this.projects.delete(r.id);
        break;
      case 'mem': {
        const p = this.projects.get(r.pid);
        if (p) r.role ? p.members.set(r.uid, r.role) : p.members.delete(r.uid);
        break;
      }
      case 'log': {
        const p = this.projects.get(r.pid);
        if (!p) break;
        p.log.push(r.e);
        p.version = r.e.v;
        p.updated = r.e.ts;
        if (r.snap != null) {
          p.snap = r.snap;
          p.snapVersion = r.e.v;
        }
        break;
      }
      case 'snap': {
        const p = this.projects.get(r.pid);
        if (p) {
          p.snap = r.snap;
          p.snapVersion = r.v;
        }
        break;
      }
      case 'trim': {
        const p = this.projects.get(r.pid);
        if (p) {
          p.log = p.log.filter(e => e.v > r.cut);
          p.floor = r.cut;
        }
        break;
      }
    }
  }
  createUser({ login, pass, role }) {
    if (this.getUserByLogin(login)) throw new Error('exists');
    const id = this.nextUser;
    this._w({ t: 'user', id, login, pass, role, created: Date.now() });
    return { id, login, role };
  }
  getUserByLogin(login) {
    for (const u of this.users.values()) if (u.login === login) return { ...u };
    return null;
  }
  getUser(id) {
    const u = this.users.get(id);
    return u ? { ...u } : null;
  }
  listUsers() {
    return [...this.users.values()].map(u => ({ id: u.id, login: u.login, role: u.role, disabled: u.disabled }));
  }
  setPassword(id, pass) {
    this._w({ t: 'pass', id, pass });
  }
  setDisabled(id, on) {
    this._w({ t: 'dis', id, on: !!on });
  }
  createSession(h, uid, exp) {
    this._w({ t: 'sess', h, uid, exp });
  }
  getSession(h) {
    const s = this.sessions.get(h);
    return s ? { ...s } : null;
  }
  touchSession(h, exp) {
    const s = this.sessions.get(h);
    if (s) this._w({ t: 'sess', h, uid: s.uid, exp });
  }
  deleteSession(h) {
    this._w({ t: 'sessdel', h });
  }
  purgeSessions(now) {
    this._w({ t: 'purge', now });
  }
  createProject({ id, name, owner, snap = '' }) {
    this._w({ t: 'proj', id, name, owner, created: Date.now(), snap });
    return this.getProject(id);
  }
  getProject(id) {
    const p = this.projects.get(id);
    return p ? { id: p.id, name: p.name, owner: p.owner, created: p.created, updated: p.updated, version: p.version, snapVersion: p.snapVersion, snap: p.snap, floor: p.floor } : null;
  }
  listProjects(uid) {
    const out = [];
    for (const p of this.projects.values())
      if (p.members.has(uid)) out.push({ id: p.id, name: p.name, owner: p.owner, role: p.members.get(uid), version: p.version, updated: p.updated, size: p.snap.length });
    return out.sort((a, b) => b.updated - a.updated);
  }
  renameProject(id, name) {
    this._w({ t: 'ren', id, name });
  }
  deleteProject(id) {
    this._w({ t: 'pdel', id });
  }
  setMember(pid, uid, role) {
    this._w({ t: 'mem', pid, uid, role: role || null });
  }
  getRole(pid, uid) {
    const p = this.projects.get(pid);
    return (p && p.members.get(uid)) || null;
  }
  listMembers(pid) {
    const p = this.projects.get(pid);
    return p ? [...p.members].map(([uid, role]) => ({ uid, login: (this.users.get(uid) || {}).login, role })).sort((a, b) => a.uid - b.uid) : [];
  }
  appendLog(pid, e, snap) {
    this._w({ t: 'log', pid, e: { v: e.v, ts: e.ts, uid: e.uid, cid: e.cid || null, bid: e.bid || null, body: e.body }, snap: snap == null ? undefined : snap });
  }
  logSince(pid, v, limit = 100000) {
    const p = this.projects.get(pid);
    return p ? p.log.filter(e => e.v > v).slice(0, limit).map(e => ({ ...e })) : [];
  }
  saveSnap(pid, v, snap) {
    this._w({ t: 'snap', pid, v, snap });
  }
  trimLog(pid, keep) {
    const p = this.projects.get(pid);
    if (!p) return;
    const cut = Math.min(p.snapVersion, p.version - keep);
    if (cut > p.floor) this._w({ t: 'trim', pid, cut });
  }
  /** The serving process calls it at start: a journal over 32 MB is rewritten from the state. Never from a second process (backup, CLI). */
  maybeCompact() {
    if (fs.statSync(this.file).size > 32 * 1024 * 1024) this.compact();
  }
  /** Rewrites the journal from the state (the history of snapshots is dropped). */
  compact() {
    const lines = [];
    for (const u of this.users.values()) lines.push({ t: 'user', id: u.id, login: u.login, pass: u.pass, role: u.role, created: u.created }, ...(u.disabled ? [{ t: 'dis', id: u.id, on: true }] : []));
    for (const [h, s] of this.sessions) lines.push({ t: 'sess', h, uid: s.uid, exp: s.exp });
    for (const p of this.projects.values()) {
      lines.push({ t: 'proj', id: p.id, name: p.name, owner: p.owner, created: p.created, snap: '' });
      for (const [uid, role] of p.members) lines.push({ t: 'mem', pid: p.id, uid, role });
      lines.push({ t: 'snap', pid: p.id, v: p.snapVersion, snap: p.snap });
      for (const e of p.log) lines.push({ t: 'log', pid: p.id, e });
      if (p.floor) lines.push({ t: 'trim', pid: p.id, cut: p.floor });
    }
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, lines.map(l => JSON.stringify(l)).join('\n') + '\n');
    if (this.fd != null) fs.closeSync(this.fd);
    fs.renameSync(tmp, this.file);
    this.fd = fs.openSync(this.file, 'a');
  }
  backup(dir, name = 'journal.jsonl') {
    fs.mkdirSync(dir, { recursive: true });
    const f = path.join(dir, name);
    fs.copyFileSync(this.file, f);
    return f;
  }
  close() {
    if (this.fd != null) fs.closeSync(this.fd);
    this.fd = null;
  }
}
module.exports = { JsonlStore };
