import { ASSETS, idb } from './assets.js';

/**
 * core/vault.js
 *
 * Encryption of what the program keeps and saves.
 *
 * - In the browser the project (autosave), the files attached to objects and the agent's API key are stored
 *   encrypted (AES-GCM 256). Without a password the key is a device key: generated once, kept in IndexedDB as a
 *   non-extractable CryptoKey — the stored bytes are unreadable outside this browser profile, and the key itself
 *   cannot be exported by a script.
 * - With a project password the key is derived from the password (PBKDF2-SHA-256) and lives only in memory: the
 *   program asks for the password at start, and saved project files are encrypted with the same password.
 *   The password is never stored; without it the data cannot be recovered.
 *
 * Where WebCrypto or IndexedDB is missing (an insecure page, a private window) the vault is off (mode 'none') and
 * the program works as before, saying so in the protection dialog.
 */


/** mode: 'none' — no encryption here; 'device' — the device key; 'pass' — a password; locked — a password is needed. */
export const vaultState = { mode: 'none', key: null, pw: null, salt: null, locked: false, why: '', rekey: false };
/** PBKDF2 iterations for new storages and files (SEC-17); records and files keep their own count, 310 000 before v59.110. */
const VAULT_IT = 600000;
const VAULT_IT_OLD = 310000;
/** «KONTURENC» + format: 1 — 310 000 iterations; 2 — the count follows as u32 (part of the authenticated data). */
const VAULT_SIG = [0x4b, 0x4f, 0x4e, 0x54, 0x55, 0x52, 0x45, 0x4e, 0x43, 0x02];
const VAULT_CHECK = 'kontur-vault';
const vaultTE = new TextEncoder(),
  vaultTD = new TextDecoder();
const vaultSubtle = () => (typeof crypto !== 'undefined' && crypto.subtle ? crypto.subtle : null);
const vaultRand = n => crypto.getRandomValues(new Uint8Array(n));

async function vaultPipe(u8, stream) {
  const w = stream.writable.getWriter();
  w.write(u8);
  w.close();
  return new Uint8Array(await new Response(stream.readable).arrayBuffer());
}
const vaultZip = u8 =>
  typeof CompressionStream === 'undefined' ? null : vaultPipe(u8, new CompressionStream('deflate-raw'));
const vaultUnzip = u8 => vaultPipe(u8, new DecompressionStream('deflate-raw'));

async function vaultPwKey(password) {
  return vaultSubtle().importKey('raw', vaultTE.encode(String(password).normalize('NFKC')), 'PBKDF2', false, [
    'deriveKey'
  ]);
}
/** The AES key of a password key `pw` and a salt; it — PBKDF2 iterations (default: the current count). */
function vaultDerive(pw, salt, it = VAULT_IT) {
  return vaultSubtle().deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: it },
    pw,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}
async function vaultEnc(key, u8, aad) {
  const iv = vaultRand(12);
  const p = aad ? { name: 'AES-GCM', iv, additionalData: aad } : { name: 'AES-GCM', iv };
  return { iv, ct: new Uint8Array(await vaultSubtle().encrypt(p, key, u8)) };
}
async function vaultDec(key, iv, ct, aad) {
  const p = aad ? { name: 'AES-GCM', iv, additionalData: aad } : { name: 'AES-GCM', iv };
  return new Uint8Array(await vaultSubtle().decrypt(p, key, ct));
}

/** Text → an encrypted box { v, z, iv, ct } with the current key (compressed first). Null when there is no key. */
export async function vaultSeal(text) {
  if (!vaultState.key) return null;
  let u8 = vaultTE.encode(text),
    z = 0;
  const zz = await vaultZip(u8);
  if (zz && zz.length < u8.length) {
    u8 = zz;
    z = 1;
  }
  const { iv, ct } = await vaultEnc(vaultState.key, u8);
  return { v: 1, z, iv, ct };
}
/** A box back to text; throws when the key does not fit or the data was changed. */
export async function vaultOpen(box) {
  if (!vaultState.key) throw new Error('Хранилище закрыто');
  let u8 = await vaultDec(vaultState.key, new Uint8Array(box.iv), new Uint8Array(box.ct));
  if (box.z) u8 = await vaultUnzip(u8);
  return vaultTD.decode(u8);
}
const vaultB64 = u8 => {
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
};
const vaultUnB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
/** The same as a string, for localStorage: «KV1:…». */
export async function vaultSealText(text) {
  const b = await vaultSeal(text);
  if (!b) return null;
  const u = new Uint8Array(1 + 12 + b.ct.length);
  u[0] = b.z;
  u.set(b.iv, 1);
  u.set(b.ct, 13);
  return 'KV1:' + vaultB64(u);
}
export async function vaultOpenText(s) {
  if (typeof s !== 'string' || !s.startsWith('KV1:')) return s;
  const u = vaultUnB64(s.slice(4));
  return vaultOpen({ z: u[0], iv: u.subarray(1, 13), ct: u.subarray(13) });
}

/**
 * Start: finds the key of this browser or makes one. Returns 'ready', 'locked' (a password is set — call
 * vaultUnlock) or 'none' (no encryption in this window).
 */
export async function vaultInit() {
  vaultState.mode = 'none';
  vaultState.key = vaultState.pw = null;
  vaultState.locked = false;
  if (!vaultSubtle()) {
    vaultState.why = 'В этом окне нет шифрования браузера (страница открыта не по https)';
    return 'none';
  }
  if (!idb.db) {
    vaultState.why = 'В этом окне нет хранилища браузера (приватный режим)';
    return 'none';
  }
  try {
    let m = await idb.get('kv', 'vault');
    if (m && m.mode === 'pass' && m.salt && m.check) {
      vaultState.mode = 'pass';
      vaultState.salt = new Uint8Array(m.salt);
      vaultState.locked = true;
      return 'locked';
    }
    if (!m || m.mode !== 'device' || !m.key) {
      const key = await vaultSubtle().generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      m = { mode: 'device', key };
      if ((await idb.put('kv', m, 'vault')) == null) throw new Error('ключ не сохранился');
    }
    vaultState.mode = 'device';
    vaultState.key = m.key;
    return 'ready';
  } catch (err) {
    vaultState.mode = 'none';
    vaultState.why = 'Хранилище ключа недоступно: ' + ((err && err.message) || err);
    return 'none';
  }
}
/** Opens a password-protected storage. False when the password is wrong. */
export async function vaultUnlock(password) {
  const m = await idb.get('kv', 'vault');
  if (!m || m.mode !== 'pass') return false;
  try {
    const pw = await vaultPwKey(password);
    const it = m.it || VAULT_IT_OLD;
    const key = await vaultDerive(pw, new Uint8Array(m.salt), it);
    const t = vaultTD.decode(await vaultDec(key, new Uint8Array(m.check.iv), new Uint8Array(m.check.ct)));
    if (t !== VAULT_CHECK) return false;
    // a storage of an earlier version (fewer iterations) is re-encrypted once the stored data is read (vaultRekey)
    Object.assign(vaultState, {
      mode: 'pass',
      key,
      pw,
      salt: new Uint8Array(m.salt),
      locked: false,
      rekey: it < VAULT_IT
    });
    return true;
  } catch (_) {
    return false;
  }
}
/** Does the password open this storage (asked before changing or removing it). */
export async function vaultVerify(password) {
  const m = await idb.get('kv', 'vault');
  if (!m || m.mode !== 'pass') return false;
  try {
    const key = await vaultDerive(await vaultPwKey(password), new Uint8Array(m.salt), m.it || VAULT_IT_OLD);
    return vaultTD.decode(await vaultDec(key, new Uint8Array(m.check.iv), new Uint8Array(m.check.ct))) === VAULT_CHECK;
  } catch (_) {
    return false;
  }
}
/**
 * Sets (a non-empty string) or removes (empty) the project password. The caller re-saves what is stored
 * (vaultRestore) right after: the key has changed.
 */
export async function vaultSetPassword(password) {
  if (!vaultSubtle()) throw new Error('В этом окне нет шифрования браузера');
  if (password) {
    const salt = vaultRand(16);
    const pw = await vaultPwKey(password);
    const key = await vaultDerive(pw, salt);
    const check = await vaultEnc(key, vaultTE.encode(VAULT_CHECK));
    if (idb.db) await idb.put('kv', { mode: 'pass', salt, check, it: VAULT_IT }, 'vault');
    Object.assign(vaultState, { mode: 'pass', key, pw, salt, locked: false, rekey: false });
  } else {
    const key = await vaultSubtle().generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    if (idb.db) await idb.put('kv', { mode: 'device', key }, 'vault');
    Object.assign(vaultState, { mode: 'device', key, pw: null, salt: null, locked: false, rekey: false });
  }
}
/**
 * Re-encrypts a password storage of an earlier version with the current iteration count: a new salt and key from the
 * password key in memory. The caller writes the stored data again right after (the key has changed). False — nothing to do.
 */
export async function vaultRekey() {
  if (vaultState.mode !== 'pass' || !vaultState.rekey || !vaultState.pw) return false;
  const salt = vaultRand(16);
  const key = await vaultDerive(vaultState.pw, salt);
  const check = await vaultEnc(key, vaultTE.encode(VAULT_CHECK));
  if (idb.db) await idb.put('kv', { mode: 'pass', salt, check, it: VAULT_IT }, 'vault');
  Object.assign(vaultState, { key, salt, rekey: false });
  return true;
}
/** «Заблокировать»: forgets the key in memory until the password is entered again (a password storage only). */
export function vaultLock() {
  if (vaultState.mode !== 'pass') return false;
  Object.assign(vaultState, { key: null, pw: null, locked: true });
  return true;
}
/** Forgets the stored project and the password: a fresh device key (the way out of a forgotten password). */
export async function vaultWipe() {
  await idb.put('kv', null, 'project');
  for (const a of [...ASSETS.values()]) if (a.kind === 'file') ASSETS.delete(a.id);
  const all = (await idb.all('assets')) || [];
  const gone = all.filter(a => a.kind === 'file' || a.encModel).map(a => a.id);
  if (gone.length) await idb.delMany('assets', gone);
  try {
    localStorage.removeItem('kontur.agent.apiKey');
  } catch (_) {
    /* no storage */
  }
  await vaultSetPassword('');
}

/* ---------- attached files in the asset store ---------- */
/**
 * An asset record as it goes to IndexedDB: a file attached to an object is stored encrypted; under a project password
 * the user's own catalogue models too (meshes as base64 inside the box; built-in models stay open).
 */
async function vaultAssetOut(a) {
  if (!a || a.enc || !vaultState.key) return a;
  if (a.kind === 'file') return { id: a.id, kind: 'file', enc: await vaultSeal(JSON.stringify(a)) };
  if (vaultState.mode !== 'pass' || a.builtin) return a;
  const meshes = (a.meshes || []).map(m => ({
    ...m,
    pos: vaultB64(new Uint8Array(m.pos.buffer, m.pos.byteOffset, m.pos.byteLength))
  }));
  return { id: a.id, kind: 'model', encModel: 1, enc: await vaultSeal(JSON.stringify({ ...a, meshes })) };
}
/** And back, after reading the store; a record that does not open is dropped with its name kept for the message. */
export async function vaultAssetIn(a) {
  if (!a || !a.enc) return a;
  try {
    const o = JSON.parse(await vaultOpen(a.enc));
    if (a.encModel && Array.isArray(o.meshes))
      for (const m of o.meshes) {
        const u = vaultUnB64(String(m.pos || ''));
        m.pos = new Float32Array(u.buffer, u.byteOffset, u.byteLength >> 2);
      }
    return o;
  } catch (_) {
    return null;
  }
}
idb.seal = vaultAssetOut;
/** Writes the attached files and the user's models again with the current key (after the password was set, changed or removed). */
export async function vaultRestoreFiles() {
  const files = [...ASSETS.values()].filter(a => a.kind === 'file' || (!a.builtin && a.meshes));
  if (files.length) await idb.putMany('assets', files);
}

/* ---------- project files ---------- */
export const vaultFileOn = () => vaultState.mode === 'pass' && !!vaultState.pw;
/** True for a file encrypted with a project password (format 1 or 2). */
export function vaultIsWrapped(u8) {
  const n = VAULT_SIG.length;
  return (
    u8.length > n + 28 && VAULT_SIG.slice(0, n - 1).every((b, i) => u8[i] === b) && (u8[n - 1] === 1 || u8[n - 1] === 2)
  );
}
/** The bytes of a file encrypted with the project password, format 2: signature, u32 iterations, salt, iv, AES-GCM. */
export async function vaultWrapFile(u8) {
  const salt = vaultRand(16);
  const key = await vaultDerive(vaultState.pw, salt, VAULT_IT);
  const sig = new Uint8Array(VAULT_SIG.length + 4);
  sig.set(VAULT_SIG, 0);
  new DataView(sig.buffer).setUint32(VAULT_SIG.length, VAULT_IT, true);
  const { iv, ct } = await vaultEnc(key, u8, sig);
  const out = new Uint8Array(sig.length + 16 + 12 + ct.length);
  out.set(sig, 0);
  out.set(salt, sig.length);
  out.set(iv, sig.length + 16);
  out.set(ct, sig.length + 28);
  return out;
}
/**
 * Opens an encrypted file: tries the project password of this browser, then asks (ask() → a password or null).
 * Returns the plain bytes, or null when the user gave up.
 */
export async function vaultUnwrapFile(u8, ask) {
  if (!vaultIsWrapped(u8)) return u8;
  if (!vaultSubtle()) throw new Error('Файл зашифрован, а в этом окне нет шифрования браузера');
  const v2 = u8[VAULT_SIG.length - 1] === 2;
  const n = VAULT_SIG.length + (v2 ? 4 : 0);
  const it = v2 ? new DataView(u8.buffer, u8.byteOffset).getUint32(VAULT_SIG.length, true) : VAULT_IT_OLD;
  if (it < 1000 || it > 10000000) throw new Error('Файл повреждён: параметры шифрования');
  const sig = u8.subarray(0, n),
    salt = u8.subarray(n, n + 16),
    iv = u8.subarray(n + 16, n + 28),
    ct = u8.subarray(n + 28);
  const tryPw = async pw => {
    try {
      return await vaultDec(await vaultDerive(pw, salt, it), iv, ct, sig);
    } catch (_) {
      return null;
    }
  };
  if (vaultState.pw) {
    const r = await tryPw(vaultState.pw);
    if (r) return r;
  }
  for (let i = 0; i < 5; i++) {
    const p = await ask(i > 0);
    if (p == null) return null;
    const r = await tryPw(await vaultPwKey(p));
    if (r) return r;
  }
  throw new Error('Пароль не подошёл');
}

