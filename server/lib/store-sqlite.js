'use strict';
/**
 * server/lib/store-sqlite.js — storage in one SQLite file (the built-in node:sqlite, Node >= 22.5). The contract is the same as
 * store-jsonl.js (see its head); the shared tests are server/test/store.test.js. Backup: VACUUM INTO — a consistent copy
 * while the server works.
 */
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, login TEXT UNIQUE NOT NULL, pass TEXT NOT NULL, role TEXT NOT NULL, disabled INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(h TEXT PRIMARY KEY, uid INTEGER NOT NULL, exp INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY, name TEXT NOT NULL, owner INTEGER NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL, version INTEGER NOT NULL DEFAULT 0, snapv INTEGER NOT NULL DEFAULT 0, snap TEXT NOT NULL DEFAULT '', floor INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS members(pid TEXT NOT NULL, uid INTEGER NOT NULL, role TEXT NOT NULL, PRIMARY KEY(pid, uid));
CREATE TABLE IF NOT EXISTS log(pid TEXT NOT NULL, v INTEGER NOT NULL, ts INTEGER NOT NULL, uid INTEGER NOT NULL, cid TEXT, bid TEXT, body TEXT NOT NULL, PRIMARY KEY(pid, v));
`;

class SqliteStore {
  constructor(dir) {
    fs.mkdirSync(dir, { recursive: true });
    this.kind = 'sqlite';
    this.file = path.join(dir, 'kontur.db');
    this.db = new DatabaseSync(this.file);
    this.db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA foreign_keys=OFF;');
    this.db.exec(SCHEMA);
    this.q = {};
  }
  _p(sql) {
    return this.q[sql] || (this.q[sql] = this.db.prepare(sql));
  }
  _tx(fn) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const r = fn();
      this.db.exec('COMMIT');
      return r;
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }
  createUser({ login, pass, role }) {
    if (this.getUserByLogin(login)) throw new Error('exists');
    const r = this._p('INSERT INTO users(login,pass,role,created) VALUES(?,?,?,?)').run(login, pass, role, Date.now());
    return { id: Number(r.lastInsertRowid), login, role };
  }
  getUserByLogin(login) {
    return this._p('SELECT id,login,pass,role,disabled FROM users WHERE login=?').get(login) || null;
  }
  getUser(id) {
    return this._p('SELECT id,login,pass,role,disabled FROM users WHERE id=?').get(id) || null;
  }
  listUsers() {
    return this._p('SELECT id,login,role,disabled FROM users ORDER BY id').all();
  }
  setPassword(id, pass) {
    this._p('UPDATE users SET pass=? WHERE id=?').run(pass, id);
    this._p('DELETE FROM sessions WHERE uid=?').run(id);
  }
  setDisabled(id, on) {
    this._p('UPDATE users SET disabled=? WHERE id=?').run(on ? 1 : 0, id);
    if (on) this._p('DELETE FROM sessions WHERE uid=?').run(id);
  }
  createSession(h, uid, exp) {
    this._p('INSERT OR REPLACE INTO sessions(h,uid,exp) VALUES(?,?,?)').run(h, uid, exp);
  }
  getSession(h) {
    return this._p('SELECT uid,exp FROM sessions WHERE h=?').get(h) || null;
  }
  touchSession(h, exp) {
    this._p('UPDATE sessions SET exp=? WHERE h=?').run(exp, h);
  }
  deleteSession(h) {
    this._p('DELETE FROM sessions WHERE h=?').run(h);
  }
  purgeSessions(now) {
    this._p('DELETE FROM sessions WHERE exp<?').run(now);
  }
  createProject({ id, name, owner, snap = '' }) {
    const now = Date.now();
    this._tx(() => {
      this._p('INSERT INTO projects(id,name,owner,created,updated,snap) VALUES(?,?,?,?,?,?)').run(id, name, owner, now, now, snap);
      this._p('INSERT INTO members(pid,uid,role) VALUES(?,?,?)').run(id, owner, 'owner');
    });
    return this.getProject(id);
  }
  getProject(id) {
    const r = this._p('SELECT * FROM projects WHERE id=?').get(id);
    return r ? { id: r.id, name: r.name, owner: r.owner, created: r.created, updated: r.updated, version: r.version, snapVersion: r.snapv, snap: r.snap, floor: r.floor } : null;
  }
  listProjects(uid) {
    return this._p(
      'SELECT p.id,p.name,p.owner,m.role,p.version,p.updated,length(p.snap) AS size FROM projects p JOIN members m ON m.pid=p.id WHERE m.uid=? ORDER BY p.updated DESC'
    ).all(uid);
  }
  renameProject(id, name) {
    this._p('UPDATE projects SET name=? WHERE id=?').run(name, id);
  }
  deleteProject(id) {
    this._tx(() => {
      for (const t of ['projects', 'members', 'log']) this._p(`DELETE FROM ${t} WHERE ${t === 'projects' ? 'id' : 'pid'}=?`).run(id);
    });
  }
  setMember(pid, uid, role) {
    if (role) this._p('INSERT OR REPLACE INTO members(pid,uid,role) VALUES(?,?,?)').run(pid, uid, role);
    else this._p('DELETE FROM members WHERE pid=? AND uid=?').run(pid, uid);
  }
  getRole(pid, uid) {
    const r = this._p('SELECT role FROM members WHERE pid=? AND uid=?').get(pid, uid);
    return r ? r.role : null;
  }
  listMembers(pid) {
    return this._p('SELECT m.uid,u.login,m.role FROM members m JOIN users u ON u.id=m.uid WHERE m.pid=? ORDER BY m.uid').all(pid);
  }
  /** Appends the log entry {v, ts, uid, cid, bid, body} (v = version + 1) and, with `snap`, the snapshot of the document at v. */
  appendLog(pid, e, snap) {
    this._tx(() => {
      this._p('INSERT INTO log(pid,v,ts,uid,cid,bid,body) VALUES(?,?,?,?,?,?,?)').run(pid, e.v, e.ts, e.uid, e.cid || null, e.bid || null, e.body);
      if (snap != null) this._p('UPDATE projects SET version=?,updated=?,snapv=?,snap=? WHERE id=?').run(e.v, e.ts, e.v, snap, pid);
      else this._p('UPDATE projects SET version=?,updated=? WHERE id=?').run(e.v, e.ts, pid);
    });
  }
  logSince(pid, v, limit = 100000) {
    return this._p('SELECT v,ts,uid,cid,bid,body FROM log WHERE pid=? AND v>? ORDER BY v LIMIT ?').all(pid, v, limit);
  }
  saveSnap(pid, v, snap) {
    this._p('UPDATE projects SET snapv=?,snap=? WHERE id=?').run(v, snap, pid);
  }
  /** Drops the log entries older than the snapshot, keeping the last `keep` versions; the floor says where the log starts. */
  trimLog(pid, keep) {
    const p = this.getProject(pid);
    if (!p) return;
    const cut = Math.min(p.snapVersion, p.version - keep);
    if (cut <= p.floor) return;
    this._tx(() => {
      this._p('DELETE FROM log WHERE pid=? AND v<=?').run(pid, cut);
      this._p('UPDATE projects SET floor=? WHERE id=?').run(cut, pid);
    });
  }
  /** A consistent copy of the database into `dir` (the file name is returned). */
  backup(dir, name = 'kontur.db') {
    fs.mkdirSync(dir, { recursive: true });
    const f = path.join(dir, name);
    if (fs.existsSync(f)) fs.rmSync(f);
    this.db.exec(`VACUUM INTO '${f.replace(/'/g, "''")}'`);
    return f;
  }
  close() {
    this.db.close();
  }
}
module.exports = { SqliteStore };
