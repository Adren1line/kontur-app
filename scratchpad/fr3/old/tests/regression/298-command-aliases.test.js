// Command aliases belong to one command each (case and ё/е do not count); a line with spaces is tried whole first
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const own = new Map();
    for (const [k, v] of Object.entries(CMDS))
      for (const a of new Set([...v.a, v.t].filter(Boolean).map(cmdWord))) {
        if (!own.has(a)) own.set(a, new Set());
        own.get(a).add(k);
      }
    const dup = [...own].filter(([, ks]) => ks.size > 1).map(([a, ks]) => a + ': ' + [...ks].join(', '));
    ok(!dup.length, 'an alias of two commands: ' + dup.join('; '));
    const is = (s, id) => ok(resolveCmd(s) === id, `«${s}» -> ${resolveCmd(s)}, expected ${id}`);
    is('переход', 'ztrans');
    is('переходник', 'reducer');
    is('точка', 'point');
    is('точкадоступа', 'wap');
    is('коллектор', 'coll');
    is('распркороб', 'distbox');
    is('смещение', 'offset');
    is('утка', 'rjog');
    is('короб', 'gbody');
    // spaces: the whole line first, then without the spaces; ё = е; the Latin layout
    is('тёплый пол', 'ufh');
    is('Теплый  Пол', 'ufh');
    is('тёплыйпол', 'ufh');
    is('вент. устройство', 'vterm');
    ok(resolveCmd('тёплый пол абв') === null, 'a line that is no command');
    ok(cmdContinues('тёплый') && cmdContinues('вент.') && !cmdContinues('тёплый пол абв'), 'a space inside a name is a letter');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
