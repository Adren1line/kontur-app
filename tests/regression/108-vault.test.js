setTimeout(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    // no IndexedDB here: the vault is off until a password gives it a key
    ok((await vaultInit()) === 'none' && vaultState.mode === 'none', 'no storage → vault off');
    ok((await vaultSeal('x')) === null, 'no key → nothing sealed');
    await vaultSetPassword('пароль-12345');
    ok(vaultState.mode === 'pass' && vaultState.key && vaultFileOn(), 'password mode');
    // text boxes
    const text = JSON.stringify({
      ents: Array.from({ length: 300 }, (_, i) => ({ id: i, type: 'wall', name: 'Стена ' + i }))
    });
    const box = await vaultSeal(text);
    ok(box.v === 1 && box.iv.length === 12 && box.ct.length < text.length, 'sealed and compressed ' + box.ct.length);
    ok(!Buffer.from(box.ct).toString('latin1').includes('wall'), 'no plain text in the box');
    ok((await vaultOpen(box)) === text, 'opens back');
    const box2 = await vaultSeal(text);
    ok(Buffer.from(box.iv).toString('hex') !== Buffer.from(box2.iv).toString('hex'), 'a fresh iv every time');
    const bad = { ...box, ct: Uint8Array.from(box.ct) };
    bad.ct[5] ^= 1;
    let thrown = false;
    try {
      await vaultOpen(bad);
    } catch (_) {
      thrown = true;
    }
    ok(thrown, 'a changed byte is refused');
    const s = await vaultSealText('sk-ant-secret-key');
    ok(s.startsWith('KV1:') && !s.includes('secret') && (await vaultOpenText(s)) === 'sk-ant-secret-key', 'text form');
    ok((await vaultOpenText('plain')) === 'plain', 'legacy plain text passes through');
    // files
    const raw = new Uint8Array(5000).map((_, i) => (i * 7) & 255);
    const w = await vaultWrapFile(raw);
    ok(
      vaultIsWrapped(w) && !vaultIsWrapped(raw) && w.length === raw.length + 10 + 4 + 16 + 12 + 16, // format 2: + u32 iterations (SEC-17)
      'wrapped file ' + w.length
    );
    const eq = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
    ok(eq(await vaultUnwrapFile(w, () => null), raw), 'opens with the password of this browser');
    ok(eq(await vaultUnwrapFile(raw, () => null), raw), 'a plain file passes through');
    // another browser: no password in memory → asks
    const pw = vaultState.pw;
    vaultState.pw = null;
    let asked = 0;
    ok(
      eq(await vaultUnwrapFile(w, () => (asked++ ? 'пароль-12345' : 'не тот')), raw) && asked === 2,
      'asks until it fits ' + asked
    );
    ok((await vaultUnwrapFile(w, () => null)) === null, 'cancel');
    thrown = false;
    try {
      await vaultUnwrapFile(w, () => 'мимо');
    } catch (_) {
      thrown = true;
    }
    ok(thrown, 'gives up after wrong passwords');
    const w2 = Uint8Array.from(w);
    w2[w2.length - 3] ^= 4;
    thrown = false;
    try {
      await vaultUnwrapFile(w2, () => 'пароль-12345');
    } catch (_) {
      thrown = true;
    }
    ok(thrown, 'a tampered file is refused');
    vaultState.pw = pw;
    // an attached file goes to the store encrypted and comes back
    const rec = { id: 'f_1', kind: 'file', name: 'смета.pdf', data: 'data:application/pdf;base64,AAAA' };
    const out = await idb.seal(rec);
    ok(out.enc && !out.name && !out.data && out.id === 'f_1', 'attached file sealed');
    ok((await vaultAssetIn(out)).name === 'смета.pdf', 'attached file opens');
    // SEC-17: under a password the user's models are sealed too (built-in ones stay as they are)
    const sm = await idb.seal({ id: 'm1', name: 'Стул', meshes: [{ color: '#888888', op: 1, pos: new Float32Array([1, 2, 3]) }] });
    ok(sm.enc && !sm.meshes && !sm.name, 'user model sealed under the password');
    const sb = await vaultAssetIn(sm);
    ok(sb && sb.name === 'Стул' && sb.meshes[0].pos instanceof Float32Array && sb.meshes[0].pos[2] === 3, 'sealed model opens');
    ok((await idb.seal({ id: 'b_1', builtin: true, meshes: [] })).meshes, 'built-in models are stored as they are');
    // with a password the open JSON export is refused
    const n0 = S.ents.length;
    exportProject();
    ok(S.ents.length === n0, 'export refused quietly');
    // the password is removed: files are saved in the clear again
    await vaultSetPassword('');
    ok(vaultState.mode === 'device' && !vaultFileOn() && vaultState.key, 'device key');
    let t2 = false;
    try {
      await vaultOpen(box);
    } catch (_) {
      t2 = true;
    }
    ok(t2, 'another key does not open the old box');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
