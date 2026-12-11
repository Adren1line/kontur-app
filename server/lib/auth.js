'use strict';
/**
 * server/lib/auth.js — passwords (scrypt from node:crypto), session tokens, the cookie, a limit of failed logins.
 * A password is never stored: `scrypt$N$r$p$salt$hash` (base64). A session token is 32 random bytes; the store keeps only its
 * sha256, so a copy of the database does not give a working cookie.
 */
const crypto = require('node:crypto');

const SCRYPT = { N: 16384, r: 8, p: 1, len: 64 };
const COOKIE = 'kontur_sid';
const SESSION_DAYS = 30;

/** Hash of a password for storage. */
function hashPassword(pw, params = SCRYPT) {
  const salt = crypto.randomBytes(16);
  const h = crypto.scryptSync(String(pw), salt, params.len, { N: params.N, r: params.r, p: params.p });
  return ['scrypt', params.N, params.r, params.p, salt.toString('base64'), h.toString('base64')].join('$');
}
/** True when the password matches the stored hash (constant time). */
function verifyPassword(pw, stored) {
  const a = String(stored || '').split('$');
  if (a.length !== 6 || a[0] !== 'scrypt') return false;
  const [N, r, p] = [+a[1], +a[2], +a[3]];
  const want = Buffer.from(a[5], 'base64');
  let got;
  try {
    got = crypto.scryptSync(String(pw), Buffer.from(a[4], 'base64'), want.length, { N, r, p });
  } catch (_) {
    return false;
  }
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}
/** A hash to compare against when the login does not exist, so the answer takes the same time. */
const DUMMY = hashPassword('x');

/** New session token (given to the browser) and its stored form. */
function newToken() {
  const t = crypto.randomBytes(32).toString('base64url');
  return { token: t, hash: tokenHash(t) };
}
const tokenHash = t => crypto.createHash('sha256').update(String(t)).digest('hex');

/** Parses the Cookie header. */
function parseCookies(h) {
  const o = {};
  for (const part of String(h || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) o[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return o;
}
/** Set-Cookie value of a session: HttpOnly, SameSite=Strict (no cross-site sends); `secure` when the server is behind HTTPS. */
function sessionCookie(token, { secure = false, days = SESSION_DAYS } = {}) {
  return `${COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${days * 86400}${secure ? '; Secure' : ''}`;
}
const clearCookie = () => `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`;

/** Limit of failed logins: `max` failures in `windowMs` for one key (login + address) block it until the window passes. */
class LoginLimiter {
  constructor(max = 5, windowMs = 5 * 60 * 1000) {
    this.max = max;
    this.windowMs = windowMs;
    this.m = new Map();
  }
  /** Milliseconds to wait (0 — allowed). */
  wait(key, now = Date.now()) {
    const e = this.m.get(key);
    if (!e) return 0;
    if (now - e.first > this.windowMs) {
      this.m.delete(key);
      return 0;
    }
    return e.n >= this.max ? e.first + this.windowMs - now : 0;
  }
  fail(key, now = Date.now()) {
    const e = this.m.get(key);
    if (!e || now - e.first > this.windowMs) this.m.set(key, { n: 1, first: now });
    else e.n++;
    if (this.m.size > 5000) for (const [k, v] of this.m) if (now - v.first > this.windowMs) this.m.delete(k);
  }
  ok(key) {
    this.m.delete(key);
  }
}

module.exports = { hashPassword, verifyPassword, DUMMY, newToken, tokenHash, parseCookies, sessionCookie, clearCookie, LoginLimiter, COOKIE, SESSION_DAYS };
