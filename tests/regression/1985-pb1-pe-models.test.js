// pb1: the models of the bars and terminals N / PE (tools/sc-pe.py): the sizes of the drawings, no maker, the ports, the weight, and that the
// present panel does not pick them before they are connected (`meta.roles`, not `meta.kinds`).
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const fs = require('fs'),
      path = require('path'),
      ROOT = path.join(__dirname, '..', '..');
    const D = libModelsOf('electrical', 'din');
    const get = id => {
      const r = D.find(q => q.id === id);
      ok(r, 'no record ' + id);
      ok(r.brand === 'уточнить' && !/iek|ekf|wago|hager|schneider|шни/i.test(r.name), id + ': a maker in the name');
      ok(!r.meta.kinds && !r.meta.bus, id + ': the panel must not pick it yet');
      const txt = fs.readFileSync(path.join(ROOT, 'models/src/electrical/din', id, 'model.obj'), 'utf8');
      const V = [],
        q = { n: 0, b: [1e9, -1e9, 1e9, -1e9, 1e9, -1e9] };
      let near = false;
      for (const l of txt.split('\n'))
        if (l.startsWith('v ')) V.push(l.split(' ').slice(1).map(Number));
        else if (l.startsWith('o ')) near = !/^o (mid|far)_/.test(l);
        else if (l.startsWith('f ') && near) {
          q.n++;
          for (const i of l.split(' ').slice(1))
            for (let k = 0; k < 3; k++) {
              q.b[2 * k] = Math.min(q.b[2 * k], V[i - 1][k]);
              q.b[2 * k + 1] = Math.max(q.b[2 * k + 1], V[i - 1][k]);
            }
        }
      return { r, n: q.n, s: [0, 1, 2].map(k => q.b[2 * k + 1] - q.b[2 * k]) };
    };
    const size = (id, m, w, tol) => w.forEach((v, k) => ok(Math.abs(m.s[k] - v) <= tol, `${id}: ${m.s} vs ${w}`));
    const P = (m, s) => m.r.ports.filter(p => p.s === s);
    // everything lies along the row (the owner, 2026-12-24): no block across the rail
    ok(!D.some(q => /^em-bk-\d/.test(q.id)) && D.filter(q => q.meta.roles).every(q => (q.meta.rail || {}).axis !== 'z'), 'no upright blocks');
    // the quick block: W × 34 × 33, the places = springs + screws
    for (const [n, w] of [[6, 30], [10, 45], [14, 60], [18, 75], [22, 90], [26, 105]]) {
      const m = get('em-bk-b' + n);
      size('em-bk-b' + n, m, [w, 34, 33], 0.1);
      ok(P(m, 'terminal').length === n && m.n <= 200 * n, `em-bk-b${n}: ${P(m, 'terminal').length}, ${m.n}`);
    }
    // the terminals: the width is the pitch of the row, two wires from the face
    for (const [id, w, h, d] of [['em-kl-25', 5.2, 50.8, 32.9], ['em-kl-60', 7.5, 57.4, 32.9], ['em-kl-160', 12, 69.8, 36.9]]) {
      const m = get(id);
      ok(m.r.meta.w === w && Math.abs(m.s[2] - h) < 0.1 && m.r.meta.bd === d && m.n <= 900, `${id}: ${m.s}, ${m.n}`);
      ok(P(m, 'terminal').length === 2 && P(m, 'terminal').every(p => p.dir[1] === 1), id + ': the wires come from the face');
      ok(['N', 'PE', 'L'].every(k => m.r.meta.colors[k].ins), id + ' colours');
      ok(['N', 'L'].every(k => m.r.meta.colors[k].str === m.r.meta.colors[k].ins) && m.r.meta.colors.PE.str !== m.r.meta.colors.PE.ins, id + ': the stripes are of PE only');
    }
    size('cover', get('em-kl-kr-25'), [0.8, 28.9, 48.3], 0.1);
    ok(get('em-kl-fix').r.meta.w === 6 && get('em-kl-pm-2').r.meta.w === 8.6, 'the stop and the jumper');
    // the open bar: the insulators outwards, L = A + 33
    for (const [n, L] of [[8, 110], [12, 138], [16, 166], [24, 222]]) {
      const m = get('em-sho-' + n);
      size('em-sho-' + n, m, [L, 29.3, 15], 0.1);
      const f = P(m, 'mount');
      ok(P(m, 'screw').length === n && f.length === 2 && f[1].p[0] - f[0].p[0] === L - 15 && m.n <= 150 * n + 800, 'em-sho ' + n);
    }
    // the print is data: places on the face and marks, no maker; the metal shines by the colour
    for (const id of ['em-bk-b14', 'em-kl-25', 'em-sho-12']) {
      const M = D.find(q => q.id === id).meta;
      ok(M.print.q.length && M.marks.length && M.marks.every(k => k[0] === 't' && !/iek|wago|hager/i.test(k[4])), id + ': the print');
      ok(M.marks.some(k => k[4].includes('{роль}')) && Object.values(M.fin).every(f => f === 'semi'), id + ': the role and the metal');
    }
    ok(['em-bk-b14', 'em-sho-12'].every(id => D.find(q => q.id === id).meta.colors.PE.ins === '#b9c22e'), 'the blocks of PE are yellow-green (the owner, 2026-12-24)');
    // the rail TS 35 × 7.5: a period of 25 mm with a slot, a plain strip and the end
    const R = get('em-rail-35');
    size('em-rail-35', R, [25, 7.5, 35], 0.01);
    ok(R.r.meta.pitch === 25 && ['near', 'plain', 'cap', 'mid', 'far'].every(p => R.r.parts.includes(p)), 'the parts of the rail: ' + R.r.parts);
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 0);
