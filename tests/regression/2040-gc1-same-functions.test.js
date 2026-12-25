// gc1: identical functions of different files were replaced by one. The deleted copies are kept here word for word and compared
// with the function that is left, on a spread of inputs (degenerate ones included): the behaviour is the same.
setTimeout(() => {
  let bad = 0,
    n = 0;
  const ok = (c, t) => {
    n++;
    if (!c) {
      bad++;
      console.log('FAIL', t);
    }
  };
  /** Same result or the same kind of error on every set of arguments. */
  const same = (name, a, b, sets) =>
    sets.forEach((mk, i) => {
      const run = f => {
        try {
          return JSON.stringify(f(...mk()));
        } catch (e) {
          return 'throws ' + e.name;
        }
      };
      const x = run(a),
        y = run(b);
      ok(x === y, `${name} #${i}: ${x} ≠ ${y}`);
    });
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const R = (a, b) => a + (b - a) * rnd();
  const pts = k => Array.from({ length: k }, () => [Math.round(R(-9, 9)), Math.round(R(-9, 9))]);
  const many = (k, f) =>
    Array.from({ length: k }, () =>
      (
        v => () =>
          structuredClone(v)
      )(f())
    );

  /* ---- the deleted copies ---- */
  const old = {
    lcHull(P_) {
      const p = P_.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      if (p.length < 3) return p;
      const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
      const lo = [],
        up = [];
      for (const q of p) {
        while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop();
        lo.push(q);
      }
      for (let i = p.length - 1; i >= 0; i--) {
        const q = p[i];
        while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop();
        up.push(q);
      }
      return lo.slice(0, -1).concat(up.slice(0, -1));
    },
    clipF(poly, f) {
      const out = [];
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i],
          b = poly[(i + 1) % poly.length];
        const fa = f(a),
          fb = f(b);
        if (fa >= 0) out.push(a);
        if (fa >= 0 !== fb >= 0) {
          const k = fa / (fa - fb);
          out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]);
        }
      }
      return out;
    },
    gInsideEO(loops, x, y) {
      let c = false;
      for (const P of loops)
        for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
          const [xi, yi] = P[i],
            [xj, yj] = P[j];
          if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
        }
      return c;
    },
    tzWrap(s, n) {
      const out = [];
      let cur = '';
      for (const w of String(s).split(/\s+/)) {
        if (cur && (cur + ' ' + w).length > n) {
          out.push(cur);
          cur = w;
        } else cur = cur ? cur + ' ' + w : w;
      }
      if (cur) out.push(cur);
      return out;
    },
    vedInPoly(p, pts) {
      let r = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const a = pts[i],
          b = pts[j];
        if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) r = !r;
      }
      return r;
    },
    helpB64(bytes) {
      let s = '';
      for (let i = 0; i < bytes.length; i += 0x8000)
        s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
      return btoa(s);
    },
    lvSortedAll: () =>
      LV()
        .list.slice()
        .sort((a, b) => a.z - b.z),
    asmDet3: r =>
      r[0][0] * (r[1][1] * r[2][2] - r[1][2] * r[2][1]) -
      r[0][1] * (r[1][0] * r[2][2] - r[1][2] * r[2][0]) +
      r[0][2] * (r[1][0] * r[2][1] - r[1][1] * r[2][0]),
    mpPt: (pt, x = 0, y = 0, z = 0) => {
      const [a, b, c] = pt.r;
      return [0, 1, 2].map(i => pt.p[i] + a[i] * x + b[i] * y + c[i] * z);
    },
    mpDir: (pt, x = 0, y = 0, z = 0) => {
      const [a, b, c] = pt.r;
      return [0, 1, 2].map(i => a[i] * x + b[i] * y + c[i] * z);
    },
    asmShiftBy: d => ({ pt: p => [p[0] + d[0], p[1] + d[1], p[2] + d[2]], vec: v => v }),
    wcDevPw: d =>
      d && d.type === 'dev'
        ? d.pw != null && d.pw !== '' && isFinite(+d.pw)
          ? +d.pw
          : (DEVK[d.kind] || {}).pw || 0
        : 0,
    isJboxDev: d => !!d && d.type === 'dev' && (d.kind === 'jbox' || d.kind === 'jboxc'),
    aluHingeHigh: (M, k) => (k.hg === 'L' ? M.leftAtS1 : !M.leftAtS1),
    mfHot: s => s === 'gvs' || s === 'gvc' || s === 'ot',
    teceSize: () => ((profileInfo(profileId()) || {}).profile || {}).w || 33,
    armSensRec: () => libModelsOf('plumbing', 'mfarm').find(r => r.meta && r.meta.kind === 'leaksens') || null
  };

  /* ---- geometry ---- */
  const polys = [
    ...[0, 1, 2, 3].map(k => () => [pts(k)]),
    () => [
      [
        [0, 0],
        [1, 0],
        [2, 0],
        [3, 0]
      ]
    ],
    ...many(60, () => [pts(3 + Math.floor(R(0, 8)))])
  ];
  same(
    'hull',
    old.lcHull,
    cutHull,
    many(3, () => [pts(2)]).concat(
      many(60, () => [pts(3 + Math.floor(R(0, 9)))]),
      [
        () => [[]],
        () => [
          [
            [0, 0],
            [1, 0],
            [2, 0]
          ]
        ]
      ]
    )
  );
  for (const [a, b, c] of [
    [1, 0, 0],
    [0, 1, 3],
    [1, 1, -2],
    [-1, 2, 50],
    [1, 0, -50]
  ])
    same(
      'half-plane clip',
      p => old.clipF(p, q => a * q[0] + b * q[1] + c),
      p => clipHP(p, q => a * q[0] + b * q[1] + c),
      polys.slice(4)
    );
  same(
    'inside even-odd',
    old.gInsideEO,
    insideEO,
    many(200, () => [[pts(5), pts(4)], R(-9, 9), R(-9, 9)])
  );
  same(
    'inside a polygon',
    old.vedInPoly,
    inPoly,
    many(200, () => [{ x: R(-9, 9), y: R(-9, 9) }, pts(6).map(([x, y]) => ({ x, y }))])
  );

  /* ---- text, bytes ---- */
  const T = [
    '',
    'слово',
    'очень-длинное-слово-без-пробелов',
    'Стена из профиля 75 мм,  два листа ГКЛ',
    'a b c d e f g',
    null,
    12.5
  ];
  same(
    'wrap',
    old.tzWrap,
    gWrap,
    T.flatMap(t => [1, 8, 20, 200].map(k => () => [t, k]))
  );
  same(
    'base64',
    old.helpB64,
    picB64,
    [0, 1, 2, 3, 0x8000, 0x8001, 70000].map(k => () => [Uint8Array.from({ length: k }, (_, i) => (i * 31) & 255)])
  );

  /* ---- frames of parts ---- */
  const fr = () => ({ p: [R(-9, 9), R(-9, 9), R(-9, 9)], r: [0, 1, 2].map(() => [R(-1, 1), R(-1, 1), R(-1, 1)]) });
  same(
    'det',
    old.asmDet3,
    asmDet,
    many(40, () => [fr().r])
  );
  same(
    'local point',
    old.mpPt,
    asmLocal,
    many(40, () => [fr(), R(-9, 9), R(-9, 9), R(-9, 9)]).concat(many(3, () => [fr()]))
  );
  same(
    'local direction',
    old.mpDir,
    asmLocalDir,
    many(40, () => [fr(), R(-9, 9), R(-9, 9), R(-9, 9)]).concat(many(3, () => [fr()]))
  );
  const sh = f => (d, p) => [f(d).pt(p), f(d).vec(p)];
  same(
    'shift',
    sh(old.asmShiftBy),
    sh(asmShift),
    many(20, () => [fr().p, fr().p])
  );

  /* ---- devices, sashes, systems, records ---- */
  const dv = [
    null,
    undefined,
    { type: 'wall' },
    ...Object.keys(DEVK).flatMap(kind => [
      { type: 'dev', kind },
      { type: 'dev', kind, pw: 0 },
      { type: 'dev', kind, pw: '' },
      { type: 'dev', kind, pw: '150' },
      { type: 'dev', kind, pw: 'x' }
    ]),
    { type: 'dev', kind: 'нет' }
  ];
  same(
    'device power',
    old.wcDevPw,
    devPw,
    dv.map(d => () => [d])
  );
  same(
    'junction box',
    old.isJboxDev,
    isBoxDev,
    dv.map(d => () => [d])
  );
  same(
    'hinge side',
    old.aluHingeHigh,
    hingeAtHigh,
    [true, false].flatMap(l => ['L', 'R', undefined].map(hg => () => [{ leftAtS1: l }, { hg }]))
  );
  same(
    'hot side',
    old.mfHot,
    hotSys,
    [...Object.keys(PSYS), 'gvc', '', undefined].map(s => () => [s])
  );
  same('TECE section', old.teceSize, teceSide, [() => []]);
  same('leak sensor record', old.armSensRec, leakSensRec, [() => []]);
  same('levels', old.lvSortedAll, lvSorted, [() => []]);
  const L = LV().list,
    keep = L.slice();
  L.push({ id: 'gcA', n: 'A', z: 6000 }, { id: 'gcB', n: 'B', z: -3000 }, { id: 'gcC', n: 'C', z: 3000 });
  same('levels, unsorted', old.lvSortedAll, lvSorted, [() => []]);
  ok(lvSorted()[0].id === 'gcB', 'the lowest level is first');
  L.length = 0;
  L.push(...keep);

  console.log(n, 'checks');
  console.log(bad ? bad + ' FAILED' : 'ALL OK');
}, 0);
