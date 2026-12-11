'use strict';
/**
 * server/lib/doc.js — the server's copy of a project document and the operations over it (ADR-003, "operations").
 *
 * The document is the object that snapshot() of the program writes: { ents, layers, cur, nextId, wtypes, elec, vent, ceil, curWt,
 * profiles, x }. An operation is one JSON object:
 *   { k: 'ent.add', ent }                 — a new element (its id must be free)
 *   { k: 'ent.set', id, set: {f: v, …}, unset: [f, …] }   — fields of an element (a nested field is replaced whole)
 *   { k: 'ent.del', id }                  — delete an element
 *   { k: 'set', path: ['x','pics','ab12'], val }   — a value inside a document key (not ents); { k: 'del', path }
 * Every incoming value is cleaned by the SAME sanitizer as a project file (doc-sanitize.gen.js, built from src/core/doc-sanitize.js):
 * an operation with something the sanitizer would drop or change is refused as a whole, so the document on the server is always clean.
 * A batch is atomic: checked first, applied only when all of it is good.
 */
const { docParse, DOC_NUM_PATHS } = require('./doc-sanitize.gen.js');

/** Point fields of an element type ({x, y} in the sanitizer's number paths: a, b, p, pts …): never removed, always with numbers. */
function pointRoots(type) {
  const roots = new Set();
  for (const p of (DOC_NUM_PATHS['E<' + type + '>'] || '').split(' '))
    for (const m of [/^\.([A-Za-z_]+)\.[xy]$/.exec(p), /^\.([A-Za-z_]+)\[\]\.[xy]$/.exec(p)]) if (m) roots.add(m[1]);
  return roots;
}

const LIMITS = { ops: 500, path: 6, key: 80 };
const BAD_KEY = new Set(['__proto__', 'constructor', 'prototype']);
/** First path steps that may be written by `set` / `del` (S keys of the program except the elements). */
const DOC_KEYS = new Set(['layers', 'cur', 'nextId', 'wtypes', 'elec', 'vent', 'ceil', 'curWt', 'profiles', 'x']);

/** Error of a refused operation: code is a short word for the client, message — for people. */
class OpError extends Error {
  constructor(code, msg) {
    super(msg || code);
    this.code = code;
  }
}
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const clone = v => JSON.parse(JSON.stringify(v));

/** Cleans a project document from outside (a file, PUT): the sanitizer of the program; returns { doc, san } or throws OpError. */
function cleanDoc(raw) {
  let o;
  try {
    o = docParse(typeof raw === 'string' ? raw : JSON.stringify(raw));
  } catch (e) {
    throw new OpError('bad-doc', e.message);
  }
  return { doc: o, san: o.__san };
}
/** An empty project document. */
const emptyDoc = () => ({ ents: [], layers: [{ name: '0' }], cur: '0', nextId: 1, x: {} });

/** Sanitizes ONE element through the document sanitizer; returns the clean element or throws. */
function cleanEnt(ent) {
  if (!isObj(ent)) throw new OpError('bad-op', 'element is not an object');
  const { doc, san } = cleanDoc({ ents: [ent], layers: [] });
  if (san.dropped || !doc.ents.length) throw new OpError('bad-ent', 'element refused by the sanitizer');
  // what the sanitizer would repair is not accepted silently: the author must know that its element is not what the file rules allow
  if (!same(doc.ents[0], JSON.parse(JSON.stringify(ent)))) throw new OpError('bad-ent', 'element changed by the sanitizer');
  return doc.ents[0];
}
/** True for {x, y} with finite numbers, or a non-empty list of such. */
function validPoint(v) {
  if (Array.isArray(v)) return v.every(validPoint);
  return isObj(v) && Number.isFinite(v.x) && Number.isFinite(v.y);
}
/** Deep-equal of two JSON values (a sanitizer that changes a value means the value was not clean). */
function same(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

class ProjectDoc {
  /** @param {object} doc a clean document (cleanDoc), owned by this object from now on */
  constructor(doc) {
    this.doc = doc;
    this.index = null;
  }
  _idx() {
    if (!this.index) {
      this.index = new Map();
      this.doc.ents.forEach((e, i) => this.index.set(e.id, i));
    }
    return this.index;
  }
  get(id) {
    const i = this._idx().get(id);
    return i == null ? null : this.doc.ents[i];
  }
  /** Checks a batch and returns the cleaned operations (not applied). Throws OpError. */
  check(ops) {
    if (!Array.isArray(ops) || !ops.length) throw new OpError('bad-op', 'no operations');
    if (ops.length > LIMITS.ops) throw new OpError('too-many', 'more than ' + LIMITS.ops + ' operations in a batch');
    const added = new Map(); // id -> the clean element as it is after the operations of this batch so far (added or changed in it)
    const cur = id => (added.has(id) ? added.get(id) : this.get(id));
    const gone = new Set();
    const exists = id => (added.has(id) ? true : gone.has(id) ? false : !!this.get(id));
        const out = [];
    for (const op of ops) {
      if (!isObj(op) || typeof op.k !== 'string') throw new OpError('bad-op', 'operation without kind');
      if (op.k === 'ent.add') {
        const ent = cleanEnt(op.ent);
        if (exists(ent.id)) throw new OpError('exists', 'element ' + ent.id + ' already exists');
        added.set(ent.id, ent);
        gone.delete(ent.id);
        out.push({ k: 'ent.add', ent });
      } else if (op.k === 'ent.set') {
        if (!Number.isInteger(op.id) || !exists(op.id)) throw new OpError('missing', 'no element ' + op.id);
        const set = isObj(op.set) ? op.set : {};
        const unset = Array.isArray(op.unset) ? op.unset : [];
        const keys = Object.keys(set);
        for (const k of [...keys, ...unset])
          if (typeof k !== 'string' || BAD_KEY.has(k) || k === 'id' || k === 'type' || k.length > LIMITS.key) throw new OpError('bad-field', 'field ' + k + ' is not writable');
        if (!keys.length && !unset.length) throw new OpError('bad-op', 'empty ent.set');
        // the element AFTER set + unset must be clean for the sanitizer (unset of a required field, e.g. a.x or layer, is refused too)
        const merged = { ...clone(cur(op.id)), ...set };
        for (const k of unset) delete merged[k];
        const before = cur(op.id);
        // fields without which the element is not an element: its layer and its points (the sanitizer would let the absence pass)
        for (const k of ['layer', ...pointRoots(before.type)])
          if (k in before && (!(k in merged) || (k !== 'layer' && !validPoint(merged[k])))) throw new OpError('bad-field', 'field ' + k + ' is required');
        let probe;
        try {
          probe = cleanEnt(merged);
        } catch (e) {
          throw new OpError('bad-field', 'the element would not be clean after the change: ' + e.message);
        }
        for (const k of keys) if (!(k in probe) || !same(probe[k], set[k])) throw new OpError('bad-field', 'field ' + k + ' refused by the sanitizer');
        added.set(op.id, probe);
        out.push({ k: 'ent.set', id: op.id, set: Object.fromEntries(keys.map(k => [k, probe[k]])), unset: unset.map(String) });
      } else if (op.k === 'ent.del') {
        if (!Number.isInteger(op.id) || !exists(op.id)) throw new OpError('missing', 'no element ' + op.id);
        added.delete(op.id);
        gone.add(op.id);
        out.push({ k: 'ent.del', id: op.id });
      } else if (op.k === 'set' || op.k === 'del') {
        const path = op.path;
        if (!Array.isArray(path) || !path.length || path.length > LIMITS.path) throw new OpError('bad-path', 'bad path');
        for (const s of path) if (typeof s !== 'string' || !s || s.length > LIMITS.key || BAD_KEY.has(s)) throw new OpError('bad-path', 'bad path step');
        if (!DOC_KEYS.has(path[0])) throw new OpError('bad-path', 'key ' + path[0] + ' is not writable by set / del');
        if (op.k === 'del') {
          out.push({ k: 'del', path: path.map(String) });
          continue;
        }
        if (op.val === undefined) throw new OpError('bad-op', 'set without value');
        // the value goes through the sanitizer inside the same path, so the rules of the place apply (x.pics, x.proj.sheets …)
        let probe = op.val;
        for (let i = path.length - 1; i >= 0; i--) probe = { [path[i]]: probe };
        const { doc, san } = cleanDoc(probe);
        if (san.dropped) throw new OpError('bad-val', 'value refused by the sanitizer');
        let v = doc;
        for (const s of path) v = v == null ? undefined : v[s];
        if (v === undefined || !same(v, op.val)) throw new OpError('bad-val', 'value changed by the sanitizer');
        out.push({ k: 'set', path: path.map(String), val: v });
      } else throw new OpError('bad-op', 'unknown operation ' + op.k);
    }
    return out;
  }
  /** Applies cleaned operations (the result of check). */
  apply(ops) {
    const d = this.doc;
    for (const op of ops) {
      if (op.k === 'ent.add') {
        this._idx().set(op.ent.id, d.ents.length);
        d.ents.push(op.ent);
        if (d.nextId <= op.ent.id) d.nextId = op.ent.id + 1;
      } else if (op.k === 'ent.set') {
        const e = this.get(op.id);
        Object.assign(e, clone(op.set));
        for (const f of op.unset) delete e[f];
      } else if (op.k === 'ent.del') {
        d.ents.splice(this._idx().get(op.id), 1);
        this.index = null;
      } else if (op.k === 'set' || op.k === 'del') {
        let o = d;
        for (let i = 0; i < op.path.length - 1; i++) {
          const s = op.path[i];
          if (!isObj(o[s]) && !Array.isArray(o[s])) {
            if (op.k === 'del') {
              o = null;
              break;
            }
            o[s] = {};
          }
          o = o[s];
        }
        if (!o) continue;
        const last = op.path[op.path.length - 1];
        if (op.k === 'set') o[last] = clone(op.val);
        else if (Array.isArray(o) && /^\d+$/.test(last)) o.splice(+last, 1);
        else delete o[last];
      }
    }
  }
  /** Ids of elements and paths a batch touches: for the overlap hint ("someone changed this after your base"). */
  static touched(ops) {
    const t = [];
    for (const op of ops) {
      if (op.k === 'ent.add') t.push('e' + op.ent.id);
      else if (op.k === 'ent.set' || op.k === 'ent.del') t.push('e' + op.id);
      else if (op.path) t.push('p' + op.path.slice(0, 2).join('.'));
    }
    return t;
  }
  json() {
    return JSON.stringify(this.doc);
  }
}

module.exports = { ProjectDoc, OpError, cleanDoc, cleanEnt, emptyDoc, DOC_KEYS, LIMITS };
