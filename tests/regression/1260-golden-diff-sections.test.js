// The golden comparison (tools/golden.js, diff) prints every difference: two sections with the same name are both compared (the second is
// «… #2»), two rows with the same name and unit are both compared, a repeated issue is counted. Before, the Map kept the last of the same
// name, so only one line of villa was printed while the update changed about thirty.
setTimeout(() => {
  try {
    const path = require('path');
    const G = require(path.join(__dirname, '..', '..', 'tools', 'golden.js'));
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const sec = (section, rows) => ({ section, rows });
    const row = (name, q, u = 'шт') => ({ name, q, u });
    const A = {
      spec: [
        sec('Вентиляция', [row('Хомут', 2), row('Заглушка', 1), row('Заглушка', 1)]),
        sec('Трубы', [row('Труба', 3, 'м')]),
        sec('Вентиляция', [row('Переход', 1), row('Ниппель', 3)])
      ],
      issues: ['warn: x', 'warn: x']
    };
    const B = {
      spec: [
        sec('Вентиляция', [row('Хомут', 2), row('Заглушка', 2)]),
        sec('Трубы', [row('Труба', 3, 'м')]),
        sec('Вентиляция', [row('Переход', 1), row('Ниппель', 4)])
      ],
      issues: ['warn: x']
    };
    const L = G.diff(A, B);
    const txt = L.join('\n');
    ok(L.includes('  [Вентиляция] ~ Заглушка: 1 -> 2 шт'), 'the first of two equal rows is compared: ' + txt);
    ok(L.includes('  [Вентиляция] - Заглушка: 1 шт'), 'the second of two equal rows is reported as removed: ' + txt);
    ok(L.includes('  [Вентиляция #2] ~ Ниппель: 3 -> 4 шт'), 'the second section of the same name is compared: ' + txt);
    ok(L.includes('  issue - warn: x'), 'a repeated issue is counted: ' + txt);
    ok(!txt.includes('Хомут') && !txt.includes('Переход') && !txt.includes('Труба'), 'an equal row shows in the difference: ' + txt);
    ok(L.length === 4, 'the difference has the lines of every change and no more: ' + L.length);
    // a section that appears a second time is reported, the same name is not merged into the first one
    const C = { spec: [sec('Трубы', [row('Труба', 3, 'м')])], issues: [] };
    const D = { spec: [sec('Трубы', [row('Труба', 3, 'м')]), sec('Трубы', [row('Муфта', 2)])], issues: [] };
    const L2 = G.diff(C, D);
    ok(L2.length === 1 && L2[0] === '  + section "Трубы #2" (1 rows)', 'an added repeat of a section: ' + L2.join(' | '));
    // one row repeated more times in the new snapshot: the extra one is added
    const E = { spec: [sec('Вентиляция', [row('Заглушка', 1)])], issues: [] };
    const F = { spec: [sec('Вентиляция', [row('Заглушка', 1), row('Заглушка', 1)])], issues: [] };
    const L3 = G.diff(E, F);
    ok(L3.length === 1 && L3[0] === '  [Вентиляция] + Заглушка: 1 шт', 'an added copy of a row: ' + L3.join(' | '));
    // the same snapshot gives no lines
    ok(G.diff(A, A).length === 0, 'equal snapshots differ in nothing');
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
}, 0);
