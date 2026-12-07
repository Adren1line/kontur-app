// mv1: the rule «basic / advanced» of the property fields on a phone (ui/properties.js isBasicField): by default the first six fields and the
// plain sizes are basic; `XT.<тип>.basic` (a list of keys) decides for its type; `adv: true|false` of a field decides before everything.
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    XT.__t = {};
    // default: the first six
    for (let i = 0; i < 6; i++) ok(isBasicField('__t', { k: 'q' + i }, i), 'first six are basic: ' + i);
    ok(!isBasicField('__t', { k: 'rare' }, 6), 'the seventh ordinary field is advanced');
    ok(!isBasicField('__t', { k: 'rare' }, 30), 'the thirtieth ordinary field is advanced');
    // plain sizes stay basic even far down the list
    for (const k of ['w', 'h', 'th', 'len', 'z', 'sill', 'rotd']) ok(isBasicField('__t', { k }, 20), 'size ' + k + ' is basic');
    // the flag of a field wins
    ok(!isBasicField('__t', { k: 'w', adv: true }, 0), 'adv:true folds even the first field');
    ok(isBasicField('__t', { k: 'rare', adv: false }, 25), 'adv:false keeps a far field');
    // the list of the type replaces the default
    XT.__t.basic = ['a', 'b'];
    ok(isBasicField('__t', { k: 'a' }, 40) && isBasicField('__t', { k: 'b' }, 41), 'listed keys are basic');
    ok(!isBasicField('__t', { k: 'c' }, 0) && !isBasicField('__t', { k: 'w' }, 1), 'unlisted keys are advanced, even the first and the sizes');
    ok(!isBasicField('__t', { k: 'a', adv: true }, 0), 'the flag wins over the list');
    delete XT.__t;
    // an unknown type has the default rule
    ok(isBasicField('no-such-type', { k: 'x' }, 0) && !isBasicField('no-such-type', { k: 'x' }, 9), 'unknown type: default');
    // the wall has its list: the arc and the rest are advanced
    ok(Array.isArray(XT.wall.basic) && XT.wall.basic.includes('wt') && XT.wall.basic.includes('h'), 'wall basic list');
    const w = { type: 'wall', id: 1, a: P(0, 0), b: P(4000, 0), th: 200, h: 2700, z: 0, wt: S.wtypes[0].id, layer: 'Стены' };
    const F = fieldsFor(w);
    const basic = F.filter((f, i) => isBasicField('wall', f, i)).map(f => f.k);
    ok(basic.includes('wt') && basic.includes('len'), 'wall: type and length are shown: ' + basic);
    ok(basic.length < F.length, 'wall: something is folded: ' + basic.length + ' of ' + F.length);
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
