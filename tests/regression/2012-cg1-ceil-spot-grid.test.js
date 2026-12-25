// Owner, 2026-12-25: «если спот попал на профиль, программа может: либо сказать об этом, либо автоматически откорректировать раскладку профилей, либо предложить обрамление».
// The field `spf` of a plasterboard ceiling: '' — a remark with buttons; 'grid' — the profiles go round the spots, the step is never larger than given; 'frame' — cut profile, lintels on crabs.
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    S.ents.length = 0;
    const bump = () => documentState.docVer++;
    const box = (x, y, w, h) => [P(x, y), P(x + w, y), P(x + w, y + h), P(x, y + h)];
    const C = (o = {}) =>
      addEnt({
        type: 'ceil',
        kind: 'gkl',
        pts: box(70, 70, 4660, 3460),
        z: 2450,
        gap: 250,
        sys: 'П113',
        layers: 1,
        sheet: 'ГКЛ',
        stepB: 1000,
        stepC: 500,
        stepH: 900,
        layer: 'Потолки',
        ...o
      });
    const D = (x, y) => addEnt({ type: 'dev', kind: 'lspot', p: P(x, y), rot: 0, z: 2450, layer: 'Электрика' });
    const iss = () => {
      const out = [];
      lightCeilIssues((e, lvl, msg, p, acts) => out.push({ id: e.id, msg, acts: acts || [] }));
      return out;
    };
    const bb = r => r.bb;
    // the steps of the lines and the gaps at the walls
    const gaps = (v, a, b) => {
      const u = [...new Set(v.map(x => Math.round(x)))].sort((p, q) => p - q);
      return [u[0] - a, ...u.slice(1).map((x, i) => x - u[i]), b - u[u.length - 1]];
    };
    const good = (c, sC, sB, nm) => {
      const r = ceilLayout(c);
      ok(
        Math.max(
          ...gaps(
            r.bear.map(l => l[0].x),
            bb(r).x0,
            bb(r).x1
          )
        ) <=
          sC + 1,
        nm +
          ': a bearing step ' +
          gaps(
            r.bear.map(l => l[0].x),
            bb(r).x0,
            bb(r).x1
          )
      );
      ok(
        Math.max(
          ...gaps(
            r.base.map(l => l[0].y),
            bb(r).y0,
            bb(r).y1
          )
        ) <=
          sB + 1,
        nm + ': a base step'
      );
      return r;
    };

    // --- 1. a row of four spots right on the bearing profiles: the remark and two buttons
    const c = C();
    const row = [1020, 1920, 2820, 3720].map(x => D(x, 2070));
    row[2].p = P(2820, 2070);
    bump();
    const was = JSON.stringify(ceilLayout(c).bear);
    ok(
      row.some(d => spotHits(c, d).length),
      'a spot stands on a profile'
    );
    const i0 = iss().find(i => /Спот попадает на/.test(i.msg));
    ok(
      i0 && i0.acts.map(a => a.l).join() === 'Сдвинуть раскладку профилей,Сделать обрамление',
      'the buttons: ' + JSON.stringify(i0)
    );
    ok(!ceilLayout(c).lint.length, 'without the choice nothing is framed');

    // --- 2. the button moves the grid: the spots stay, nothing is hit, the steps are kept
    const at = JSON.stringify(row.map(d => d.p));
    i0.acts[0].run();
    ok(byId(c.id).spf === 'grid', 'the way is written to the ceiling');
    bump();
    let q = byId(c.id);
    ok(!iss().some(i => /Спот попадает на/.test(i.msg)), 'no spot on a profile');
    good(q, 500, 1000, 'a row');
    ok(
      JSON.stringify(ceilLayout(q).bear) !== was && JSON.stringify(row.map(d => byId(d.id).p)) === at,
      'the profiles have moved, the spots have not'
    );
    ok(ceilLayout(q).conn === ceilLayout(q).cross.length && ceilLayout(q).cross.length > 0, 'the crabs follow');
    undo();
    ok(!byId(c.id).spf, 'undo gives the old layout back');

    // --- 3. spots everywhere: single lines are moved when the whole grid can not
    let left = 0;
    for (let k = 0; k < 40; k++) {
      S.ents.length = 0;
      let z = 7 + k * 13;
      const rnd = () => (z = (z * 1103515245 + 12345) % 2147483648) / 2147483648;
      const w = C({
        spf: 'grid',
        pts: box(0, 0, 3000 + 3000 * rnd(), 2500 + 2000 * rnd()),
        sys: k % 2 ? 'П112' : 'П113'
      });
      const m = 3 + (k % 6);
      const L = Array.from({ length: m }, () => D(300 + 2300 * rnd(), 300 + 1900 * rnd()));
      bump();
      good(w, 500, 1000, 'random ' + k);
      const bad = L.filter(d => spotHits(w, d).length);
      left += bad.length;
    }
    ok(left === 0, 'spots left on profiles: ' + left);

    // --- 4. the framing: the profile is cut, the lintels reach the neighbours, a crab on every joint
    for (const [x, y, sys] of [
      [2820, 2070, 'П113'],
      [2820, 2070, 'П112'],
      [2600, 1570, 'П113'],
      [330, 2070, 'П113']
    ]) {
      S.ents.length = 0;
      const f = C({ sys }),
        n0 = (bump(), ceilLayout(f));
      const d = D(x, y);
      bump();
      const hit = spotHits(f, d);
      ok(hit.length === 1, `${sys} ${x} ${y}: one profile is hit: ${hit.length}`);
      f.spf = 'frame';
      bump();
      const r = ceilLayout(f);
      ok(!spotHits(f, d).length, 'the hole is free');
      ok(r.lint.length >= 1 && r.lint.length <= 2, 'the lintels: ' + r.lint.length);
      ok(r.bear.length + r.base.length === n0.bear.length + n0.base.length + 1, 'one profile is parted in two');
      ok(r.lcross.length >= 2 * r.lint.length, 'the crabs of the lintels: ' + r.lcross.length);
      ok(!spotSeat(d, lcOf(d)).clash, 'the clamps have a place');
      ok(!r.hang.some(h => Math.hypot(h.x - r.R.to(d.p).x, h.y - r.R.to(d.p).y) < 60), 'no hanger over the hole');
      ok(r.lintL > 0 && r.lintL < 5, 'the length of the lintels');
      ok(!iss().some(i => i.id === d.id), 'no remark: ' + JSON.stringify(iss()));
    }
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
    process.exitCode = 1;
  }
}, 150);
