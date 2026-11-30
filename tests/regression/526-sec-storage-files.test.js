// SEC-8/12, SEC-13, SEC-15, SEC-17: the API key is never stored in the clear, never put into the page, never in an error
// text; «Сохранить проект» lists what goes into the file and «Без служебных данных» leaves out agent runs, note photos,
// geolocation and attachments; a compressed chunk that unpacks past its declared length or 200 MB is refused while read;
// the vault: PBKDF2 600 000 for new storages and files, files of format 1 (310 000) and storages without a count still
// open, an old storage is re-encrypted after the password (vaultRekey), «Заблокировать» forgets the key.
setTimeout(async () => {
  try {
    const ok = (c, m) => { if (!c) throw new Error(m); };
    const zlib = require('zlib');
    const LS = new Map(), ls0 = global.localStorage;
    global.localStorage = { getItem: k => (LS.has(k) ? LS.get(k) : null), setItem: (k, v) => LS.set(k, String(v)), removeItem: k => LS.delete(k) };
    // in-memory key-value store in place of IndexedDB
    const KV = new Map();
    const g0 = idb.get, p0 = idb.put, db0 = idb.db;
    idb.get = async (st, k) => KV.get(st + ':' + k);
    idb.put = async (st, v, k) => (KV.set(st + ':' + (k || v.id), v), 1);
    idb.db = {};

    // SEC-8/12: no encryption here (mode none) → the key lives only in memory
    await vaultInit();
    vaultState.mode = 'none';
    vaultState.key = null;
    localStorage.removeItem('kontur.agent.apiKey');
    agApiKey('sk-ant-test-0123456789');
    await new Promise(r => setTimeout(r, 30));
    ok(!localStorage.getItem('kontur.agent.apiKey'), 'key stored without encryption');
    ok(!agKeyStored(), 'agKeyStored on an http page');
    // the panel: no key in the markup
    const box = document.createElement('div');
    box.innerHTML = agKeySettings();
    ok(!box.innerHTML.includes('0123456789'), 'key in the page markup');
    ok(/●●●●/.test(box.innerHTML) && /Заменить/.test(box.innerHTML) && /Удалить/.test(box.innerHTML), 'stored key not shown as dots with buttons');
    ok(/не сохраняется/.test(box.innerHTML), 'no warning on a page without encryption');
    ok(!agErrText({ message: 'bad key sk-ant-test-0123456789' }).includes('0123456789'), 'key in an error text');
    // with a device key: stored only sealed; «на время сеанса» — not stored
    vaultState.mode = 'device';
    vaultState.key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    agApiKey('sk-ant-test-0123456789');
    for (let i = 0; i < 40 && !localStorage.getItem('kontur.agent.apiKey'); i++) await new Promise(r => setTimeout(r, 50));
    const st = localStorage.getItem('kontur.agent.apiKey') || '';
    ok(st.startsWith('KV1:') && !st.includes('0123456789'), 'key not sealed: ' + st.slice(0, 12));
    agKeyMode('session');
    await new Promise(r => setTimeout(r, 30));
    ok(!localStorage.getItem('kontur.agent.apiKey'), 'session mode still stores the key');
    agKeyMode('pass');
    await new Promise(r => setTimeout(r, 30));
    ok(!localStorage.getItem('kontur.agent.apiKey'), '«под паролем» without a password stores the key');
    agKeyMode('browser');
    agApiKey('');

    // SEC-13: what goes into the file, lean snapshot
    xInit();
    S.x.arNotes = [{ id: 'n1', no: 1, text: 'т', photo: 'data:image/jpeg;base64,AAAA' }];
    S.x.ar = Object.assign({}, S.x.ar, { geo: { lat: 55.7, lon: 37.6, north: 0 } });
    S.x.agRuns = [{ id: 'r1', task: 'задание', status: 'review', notes: [] }];
    S.ents[0].meta = { files: [{ id: 'f1', name: 'паспорт.pdf', size: 10 }] };
    const c = saveContents();
    ok(c.notes === 1 && c.photos === 1 && c.geo && c.runs === 1 && c.files === 1, 'contents: ' + JSON.stringify(c));
    const full = JSON.parse(saveSnapshot(false)), lean = JSON.parse(saveSnapshot(true));
    ok(full.x.agRuns.length === 1 && full.x.ar.geo && full.x.arNotes[0].photo, 'full snapshot lost data');
    ok(!lean.x.agRuns && !lean.x.ar.geo && lean.x.arNotes[0].photo === null && !lean.ents[0].meta.files.length, 'lean snapshot keeps service data');
    ok(S.x.agRuns.length === 1 && S.x.arNotes[0].photo, 'lean snapshot changed the document');
    // the agent keeps only the number of attached plans, not their names
    ok(!/run\.img = imgs\.map\(f => f\.name/.test(agUnderstand.toString() + agCheckProject.toString()), 'plan file names kept');
    delete S.x.agRuns;
    delete S.ents[0].meta;

    // SEC-15: limited inflate
    const big = zlib.deflateRawSync(Buffer.alloc(3000000));
    let e1 = '';
    try { await inflateLimited(new Uint8Array(big), 1000); } catch (e) { e1 = e.message; }
    ok(/размер/.test(e1), 'output past the declared length accepted: ' + e1);
    let e2 = '';
    try { await inflateLimited(new Uint8Array(big), null, 1000000); } catch (e) { e2 = e.message; }
    ok(/200 МБ/.test(e2), 'output past the limit accepted: ' + e2);
    ok((await inflateLimited(new Uint8Array(big), 3000000)).length === 3000000, 'a normal chunk is refused');
    // SEC-17: iterations, old format, rekey, lock
    await vaultSetPassword('пароль-12345');
    ok(KV.get('kv:vault').it === 600000, 'new storage without the iteration count 600 000');
    const w = await vaultWrapFile(new Uint8Array([1, 2, 3]));
    ok(w[9] === 2 && new DataView(w.buffer).getUint32(10, true) === 600000, 'file not in format 2 / 600 000');
    // a format-1 file (310 000 iterations, as v58 wrote it) still opens
    const enc = new TextEncoder();
    const pwk = await crypto.subtle.importKey('raw', enc.encode('пароль-12345'), 'PBKDF2', false, ['deriveKey']);
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const k1 = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 310000 }, pwk, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    const sig1 = new Uint8Array([0x4b, 0x4f, 0x4e, 0x54, 0x55, 0x52, 0x45, 0x4e, 0x43, 0x01]);
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: sig1 }, k1, new Uint8Array([7, 8, 9])));
    const f1 = new Uint8Array(10 + 28 + ct.length);
    f1.set(sig1, 0); f1.set(salt, 10); f1.set(iv, 26); f1.set(ct, 38);
    ok(vaultIsWrapped(f1), 'format-1 file not recognised');
    const o1 = await vaultUnwrapFile(f1, async () => 'пароль-12345');
    ok(o1 && o1[2] === 9, 'format-1 file does not open');
    // a storage of v58 (no count): unlock works, then rekey writes 600 000
    const check = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k1, enc.encode('kontur-vault'));
    KV.set('kv:vault', { mode: 'pass', salt, check: { iv, ct: new Uint8Array(check) } });
    ok(await vaultUnlock('пароль-12345'), 'old storage does not unlock');
    ok(vaultState.rekey, 'old storage not marked for re-encryption');
    ok(await vaultRekey(), 'rekey did nothing');
    ok(KV.get('kv:vault').it === 600000 && !vaultState.rekey, 'rekey did not write the new count');
    ok(await vaultVerify('пароль-12345'), 'password does not fit after rekey');
    // «Заблокировать»
    ok(vaultLock() && !vaultState.key && vaultState.locked, 'lock did not forget the key');
    ok(await vaultUnlock('пароль-12345') && vaultState.key, 'unlock after lock');
    await vaultSetPassword('');
    idb.get = g0;
    idb.put = p0;
    idb.db = db0;
    global.localStorage = ls0;
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e && e.stack);
  }
}, 50);
