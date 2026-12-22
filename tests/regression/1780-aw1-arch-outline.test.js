// aw1: геометрия арочного верха — один контур у проёма и у окна: площади, длины дуг, радиусы, зажим размеров, вложенные контуры, раскладка.
try {
  const ok = (c, m) => {
    if (!c) throw new Error(m);
  };
  const near = (a, b, d, m) => ok(Math.abs(a - b) <= d, `${m}: ${a} вместо ${b}`);
  const W = (shape, w, h, rise, x) => ({ type: 'window', shape, w, h, sill: 0, rise, ...x });
  // полуциркульное 2500×2800: R1250, пята 1550
  const a = W('arch', 2500, 2800);
  let A = archOf(a);
  ok(A.rTxt === 'R1250' && A.straight === 1550 && A.rise === 1250, 'полуциркульная: ' + JSON.stringify(A));
  near(A.len, Math.PI * 1250, 3, 'длина полуокружности');
  near(opArea(a), (2500 * 1550 + (Math.PI * 1250 * 1250) / 2) / 1e6, 0.002, 'площадь полуциркульного');
  // лучковая: R = (f² + a²) / 2f
  A = archOf(W('segment', 1500, 1500, 300));
  near(A.R[0], (300 * 300 + 750 * 750) / 600, 0.01, 'R лучковой');
  near(A.len, 2 * A.R[0] * Math.asin(750 / A.R[0]), 1, 'длина лучковой дуги');
  // трёхцентровая: дуги сходятся, касательные вертикальна у пяты и горизонтальна в ключе, контур выпуклый
  const T = threeRadii(1000, 600);
  near(Math.hypot(1000 - T.r, T.R - 600), T.R - T.r, 0.01, 'сопряжение трёхцентровой');
  ok(T.r < 600 && T.R > 1000, 'радиусы трёхцентровой');
  for (const s of ['arch', 'segment', 'three', 'ellipse', 'gothic']) {
    const o = W(s, 2000, 2400, s === 'gothic' ? 1500 : 600),
      p = opOutline(o),
      B = boxXZ(p);
    near(B.x0, -1000, 0.5, s + ' лево');
    near(B.x1, 1000, 0.5, s + ' право');
    near(B.z1, 2400, 0.5, s + ' верх');
    near(B.z0, 0, 0.5, s + ' низ');
    for (let i = 0; i < p.length; i++) {
      const [u, v, w] = [p[i], p[(i + 1) % p.length], p[(i + 2) % p.length]];
      ok((v[0] - u[0]) * (w[1] - v[1]) - (v[1] - u[1]) * (w[0] - v[0]) > -1, s + ': контур не выпуклый у точки ' + i);
    }
    // у проёма и у окна контур один
    const q = opOutline({ ...o, type: 'opening' }, 16);
    ok(JSON.stringify(q) === JSON.stringify(p), s + ': контур окна и проёма');
    // вложенный контур: столько же точек, все на расстоянии не меньше d от сторон
    for (const d of [15, 77, -8]) {
      const r = insetRun(p, d);
      ok(r.length === p.length, 'точек контура');
      near(areaXZ(r), areaXZ(insetXZ(p, d)), areaXZ(p) * 0.002, `${s}: площадь вложенного контура ${d}`);
    }
    // углы над аркой + проём = габарит
    const c = openingCorners(o, 5000).reduce((t, q2) => t + areaXZ(q2), 0);
    near((c + areaXZ(p)) / 1e6, 2 * 2.4, 0.001, s + ': углы над аркой');
  }
  // зажим
  let H = archHold(W('segment', 1000, 1500, 900));
  ok(H.rise === 500 && H.notes.length === 1, 'стрела больше половины ширины');
  H = archHold(W('segment', 2000, 500, 700));
  ok(H.rise === 500 && /высоты/.test(H.notes[0]), 'стрела больше высоты ' + JSON.stringify(H));
  H = archHold(W('arch', 2000, 800));
  ok(H.h === 1000 && H.notes.length === 1, 'полуциркульная ниже половины ширины');
  H = archHold(W('gothic', 1000, 1500, 300));
  ok(H.rise === 501, 'стрельчатая не ниже половины ширины');
  ok(!archHold(W('three', 1500, 1500, 400)).notes.length, 'верные размеры без замечаний');
  // раскладка: 4×3 до пяты и два луча под 45°
  const glass = insetXZ(opOutline(a), 77),
    m = { ...muntDefaults(), on: true, nx: 4, nz: 3, rays: 2, ray0: 45 };
  const bars = muntLayout(glass, m, { cx: 0, zs: 1550 });
  const n = t => bars.filter(b => b.t === t).length;
  ok(n('v') === 3 && n('h') === 2 * 4 + 1 && n('ray') === 2, 'состав раскладки ' + JSON.stringify([n('v'), n('h'), n('ray')]));
  near(bars.find(b => b.t === 'ray').len, 1250 - 77, 15, 'длина луча');
  for (const b of bars) for (const [x, z] of b.poly) ok(z > 70 && Math.hypot(x, Math.max(0, z - 1550)) < 1250 - 76, 'планка вне стекла');
  ok(muntLayout(glass, { ...m, ring: true }, { cx: 0, zs: 1550 }).some(b => b.t === 'ring'), 'внутренняя дуга');
  ok(!muntLayout(glass, { ...m, on: false }, null).length, 'раскладка выключена');
  ok(rayAngles(3, 0).map(v => Math.round((v * 180) / Math.PI)).join() === '45,90,135', 'лучи поровну');
  // плитка у арки: остаток прямоугольника = площадь прямоугольника − вырез
  const op = { o: a, s0: 1000, s1: 3500 },
    hole = { x0: 1000, x1: 3500, z0: 0, z1: 2800, arch: { zs: 1550, op } };
  let sum = 0;
  for (let x = 800; x < 3700; x += 300)
    for (let z = 0; z < 3000; z += 600) for (const q of cutByArch({ x0: x, x1: x + 300, z0: z, z1: z + 600 }, hole)) sum += areaXZ(q);
  near(sum / 1e6, 3 * 3 - areaXZ(opOutline(a)) / 1e6, 0.01, 'плитка вокруг арки');
  console.log('ALL OK');
} catch (err) {
  console.log('ERR', err.stack);
}
