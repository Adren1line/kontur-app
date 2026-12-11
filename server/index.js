#!/usr/bin/env node
'use strict';
/**
 * server/index.js — the collaboration server of Контур (ADR-003, stage 1: prototype). Node without packages.
 *   node server/index.js [serve]                      listen (KONTUR_HOST, KONTUR_PORT, KONTUR_DATA, KONTUR_DIST)
 *   node server/index.js user add <login> [--admin]   a new user (password: KONTUR_PASSWORD, a pipe, or asked on the terminal)
 *   node server/index.js user list | passwd <login> | disable <login> | enable <login>
 *   node server/index.js backup <dir> [--keep N]      a consistent copy of the database (+ pictures) into <dir>/kontur-<date>/, old copies are removed
 * KONTUR_TLS_CERT + KONTUR_TLS_KEY (files) switch the server to HTTPS.
 * Defaults are safe: it listens on 127.0.0.1 only; the installer (server/install) sets KONTUR_HOST=0.0.0.0 for the local network.
 */
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const auth = require('./lib/auth.js');
const { openStore } = require('./lib/store.js');

const env = process.env;
const cfg = {
  host: env.KONTUR_HOST || '127.0.0.1',
  port: +(env.KONTUR_PORT || 8080),
  data: path.resolve(env.KONTUR_DATA || path.join(__dirname, 'data')),
  dist: path.resolve(env.KONTUR_DIST || path.join(__dirname, '..', 'dist'))
};

async function password(prompt) {
  if (env.KONTUR_PASSWORD) return env.KONTUR_PASSWORD;
  if (!process.stdin.isTTY) {
    const rl = readline.createInterface({ input: process.stdin });
    for await (const line of rl) return line;
    return '';
  }
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  rl._writeToOutput = s => (s.includes(prompt) ? process.stdout.write(s) : null); // not echoed
  return new Promise(r => rl.question(prompt, a => (rl.close(), process.stdout.write('\n'), r(a))));
}

async function main() {
  const [cmd = 'serve', sub, arg] = process.argv.slice(2);
  if (cmd === 'serve') {
    const { createApp } = require('./lib/app.js');
    const tls = env.KONTUR_TLS_CERT && env.KONTUR_TLS_KEY ? { cert: fs.readFileSync(env.KONTUR_TLS_CERT), key: fs.readFileSync(env.KONTUR_TLS_KEY) } : null;
    const app = createApp({ tls, secureCookie: !!tls, dataDir: cfg.data, distDir: fs.existsSync(cfg.dist) ? cfg.dist : null, log: (...a) => console.log(new Date().toISOString(), ...a) });
    app.server.listen(cfg.port, cfg.host, () => console.log(`Контур: сервер совместной работы ${tls ? 'https' : 'http'}://${cfg.host}:${cfg.port}  (данные ${cfg.data}, хранилище ${app.store.kind}, страница ${fs.existsSync(cfg.dist) ? cfg.dist : 'нет dist/'})`));
    const stop = () => {
      app.close();
      process.exit(0);
    };
    process.on('SIGTERM', stop);
    process.on('SIGINT', stop);
    return;
  }
  const store = openStore(cfg.data);
  try {
    if (cmd === 'user') {
      if (sub === 'list') for (const u of store.listUsers()) console.log(u.id, u.login, u.role, u.disabled ? '(отключён)' : '');
      else if (sub === 'add' || sub === 'passwd') {
        if (!arg) throw new Error('нужен логин');
        const pw = await password('Пароль (не короче 8 знаков): ');
        if (pw.length < 8) throw new Error('пароль короче 8 знаков');
        if (sub === 'add') {
          if (!/^[\p{L}\p{N}_.@-]{3,40}$/u.test(arg)) throw new Error('логин: 3–40 знаков — буквы, цифры, _ . @ -');
          const u = store.createUser({ login: arg, pass: auth.hashPassword(pw), role: process.argv.includes('--admin') ? 'admin' : 'user' });
          console.log('создан', u.login, u.role);
        } else {
          const u = store.getUserByLogin(arg);
          if (!u) throw new Error('нет такого пользователя');
          store.setPassword(u.id, auth.hashPassword(pw));
          console.log('пароль изменён, сессии закрыты');
        }
      } else if (sub === 'disable' || sub === 'enable') {
        const u = store.getUserByLogin(arg || '');
        if (!u) throw new Error('нет такого пользователя');
        store.setDisabled(u.id, sub === 'disable');
        console.log(sub === 'disable' ? 'отключён' : 'включён');
      } else throw new Error('user add|list|passwd|disable|enable');
    } else if (cmd === 'backup') {
      process.umask(0o077); // copies on the share are readable by the service user only
      if (!sub) throw new Error('нужна папка для копий');
      const keep = Math.max(1, +(process.argv[process.argv.indexOf('--keep') + 1] || 14)) || 14;
      const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 13);
      const dest = path.join(path.resolve(sub), 'kontur-' + stamp);
      store.backup(dest);
      const blobs = path.join(cfg.data, 'blobs');
      if (fs.existsSync(blobs)) fs.cpSync(blobs, path.join(dest, 'blobs'), { recursive: true });
      const old = fs.readdirSync(path.resolve(sub)).filter(f => /^kontur-\d{8}-\d{4}$/.test(f)).sort();
      for (const f of old.slice(0, Math.max(0, old.length - keep))) fs.rmSync(path.join(path.resolve(sub), f), { recursive: true, force: true });
      console.log('копия:', dest);
    } else throw new Error('команды: serve | user … | backup <папка>');
  } finally {
    store.close();
  }
}
main().catch(e => {
  console.error('Ошибка:', e.message);
  process.exit(1);
});
