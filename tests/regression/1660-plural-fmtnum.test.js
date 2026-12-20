// The common text formatters of core/geom.js: plural (a Russian noun agreeing with a number) and fmtNum (a number with a decimal comma).
// The texts of the interface use them instead of local copies («2 кусков», «5 стены», «2.5 м» were the errors they replace).
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const w = n => plural(n, 'труба', 'трубы', 'труб');
    const want = { 0: 'труб', 1: 'труба', 2: 'трубы', 5: 'труб', 11: 'труб', 12: 'труб', 21: 'труба', 22: 'трубы', 25: 'труб', 111: 'труб', 1001: 'труба' };
    for (const [n, f] of Object.entries(want)) ok(w(+n) === f, `plural(${n}) → ${f}, got ${w(+n)}`);
    ok(w(14) === 'труб' && w(104) === 'трубы' && w(-3) === 'трубы' && w(2.5) === 'трубы', 'plural: 14, 104, a negative number, a fraction');
    ok(fmtNum(2.5) === '2,5' && fmtNum(2.5, 2) === '2,50' && fmtNum(3, 0) === '3' && fmtNum(0.125, 2) === '0,13', 'fmtNum: comma and digits as toFixed');
    ok(fmtNum(-0.01, 1) === '0,0' && fmtNum(-1.25, 1) === '-1,3', 'fmtNum: no minus on a zero');
    ok(fmtNum(12) === '12,0' && fmtNum('7.04', 1) === '7,0', 'fmtNum: default one digit; a string number');
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
}, 50);
