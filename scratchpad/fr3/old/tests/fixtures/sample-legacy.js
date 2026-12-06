// Test fixture: the older demo project, the state most regression tests start from.
// tools/test.js puts it at the top of the bundle scope; with __legacySample set, sample() builds this project.
function sampleOld() {
  S.layers = defaultLayers();
  S.cur = 'Стены';
  S.ents = [];
  S.nextId = 1;
  S.sel.clear();
  S.wtypes = defaultWallTypes();
  S.elec = defaultElec();
  S.vent = defaultVent();
  S.ceil = 2700;
  S.curWt = 'wt_gb';
  S.profiles = defaultProfiles();
  S.x = defaultX();
  const E = (layer, o) => {
    o.id = S.nextId++;
    o.layer = layer;
    S.ents.push(o);
    return o;
  };
  const W = (ax, ay, bx, by, fa) =>
    E('Стены', {
      type: 'wall',
      a: P(ax, ay),
      b: P(bx, by),
      th: 200,
      h: 2700,
      z: 0,
      wt: 'wt_gb',
      fa: fa || { k: 'paint', ral: 'RAL 1013', col: '#e3d9c6' },
      fb: { k: 'none', ral: '', col: '#d3d0c9' }
    });
  const w1 = W(-100, -100, 6100, -100),
    w2 = W(6100, -100, 6100, 4300),
    w3 = W(6100, 4300, -100, 4300, { k: 'paint', ral: 'RAL 7044', col: '#cac4b0' });
  W(-100, 4300, -100, -100);
  E('Двери', {
    type: 'door',
    host: w1.id,
    t: 1290,
    w: 866,
    h: 2041,
    sill: 0,
    flip: false,
    hand: false,
    cfg: defDoorCfg()
  });
  E('Окна', { type: 'window', host: w3.id, t: 3100, w: 2000, h: 1500, sill: 900, cfg: defWinCfg(2000) });
  E('Окна', { type: 'window', host: w2.id, t: 2300, w: 1200, h: 1500, sill: 900, cfg: defWinCfg(1200) });
  E('Перекрытия', { type: 'slab', pts: [P(-200, -200), P(6200, -200), P(6200, 4400), P(-200, 4400)], th: 200, z: 0 });
  const I = (asset, x, y, rot = 0, layer) => {
    const a = ASSETS.get('b_' + asset);
    return E(layer || (a ? a.cat : 'Мебель'), { type: 'inst', asset: 'b_' + asset, p: P(x, y), rot, z: 0 });
  };
  I('rug', 4700, 1750, 0);
  I('sofa', 4700, 620, Math.PI);
  I('tv', 4700, 3950, 0);
  I('armchair', 3250, 1700, Math.PI / 2);
  I('dtable', 1550, 2750, 0);
  I('chair', 1150, 2180, Math.PI);
  I('chair', 1950, 2180, Math.PI);
  I('chair', 1150, 3320, 0);
  I('chair', 1950, 3320, 0);
  I('plant', 5700, 3800);
  I('radiator', 3100, 4120, 0);
  const DV = (kind, x, y, rot, x2 = {}) => {
    const d = DEVK[kind];
    return E(FAMS[d.f].cat, {
      type: 'dev',
      kind,
      p: P(x, y),
      rot,
      z: d.mount === 'ceil' ? 2700 : d.z,
      group: d.f === 'vterm' ? null : (x2.group ?? 2),
      sys: d.f === 'vterm' ? x2.sys || 'П1' : null,
      pw: d.pw || 0,
      flow: x2.flow ?? (d.flow || 0),
      size: x2.size || d.size || ''
    });
  };
  const pan = DV('panel', 0, 600, Math.PI / 2, { group: null });
  const sA = DV('sock2', 3200, 0, Math.PI),
    sB = DV('sock1', 3900, 0, Math.PI),
    sC = DV('sock1', 5600, 0, Math.PI),
    sD = DV('sock1', 0, 2750, Math.PI / 2),
    sTV = DV('sock2', 4300, 4200, 0);
  const tv = DV('tv', 4650, 4200, 0, { group: 4 }),
    net = DV('rj45', 4950, 4200, 0, { group: 4 });
  const sw = DV('sw2', 1950, 0, Math.PI, { group: 1 });
  const lp = DV('lpend', 1550, 2750, 0, { group: 1 });
  const sp = [
    [3900, 1100],
    [5500, 1100],
    [3900, 2900],
    [5500, 2900]
  ].map(([x, y]) => DV('lspot', x, y, 0, { group: 1 }));
  const gc = n => defaultElec().groups.find(g => g.n === n).cable;
  const WR = (pts, group, method, from, to) =>
    E('Электрика', {
      type: 'wire',
      pts: pts.map(([x, y]) => P(x, y)),
      group,
      cable: gc(group),
      method,
      z: method === 'floor' ? 30 : method === 'ceil' ? 2600 : 2550,
      from: from.id,
      to: to.id
    });
  WR(
    [
      [0, 600],
      [1950, 600],
      [1950, 0]
    ],
    1,
    'ceil',
    pan,
    sw
  );
  WR(
    [
      [1950, 0],
      [1950, 1100],
      [3900, 1100]
    ],
    1,
    'ceil',
    sw,
    sp[0]
  );
  WR(
    [
      [3900, 1100],
      [5500, 1100]
    ],
    1,
    'ceil',
    sp[0],
    sp[1]
  );
  WR(
    [
      [3900, 1100],
      [3900, 2900]
    ],
    1,
    'ceil',
    sp[0],
    sp[2]
  );
  WR(
    [
      [3900, 2900],
      [5500, 2900]
    ],
    1,
    'ceil',
    sp[2],
    sp[3]
  );
  WR(
    [
      [1950, 0],
      [1950, 2750],
      [1550, 2750]
    ],
    1,
    'ceil',
    sw,
    lp
  );
  WR(
    [
      [0, 600],
      [150, 600],
      [150, 150],
      [3200, 150],
      [3200, 0]
    ],
    2,
    'floor',
    pan,
    sA
  );
  WR(
    [
      [3200, 0],
      [3200, 150],
      [3900, 150],
      [3900, 0]
    ],
    2,
    'floor',
    sA,
    sB
  );
  WR(
    [
      [3900, 0],
      [3900, 150],
      [5600, 150],
      [5600, 0]
    ],
    2,
    'floor',
    sB,
    sC
  );
  WR(
    [
      [5600, 0],
      [5600, 150],
      [5850, 150],
      [5850, 4050],
      [4300, 4050],
      [4300, 4200]
    ],
    2,
    'floor',
    sC,
    sTV
  );
  WR(
    [
      [0, 600],
      [150, 600],
      [150, 2750],
      [0, 2750]
    ],
    2,
    'floor',
    pan,
    sD
  );
  WR(
    [
      [0, 600],
      [90, 700],
      [90, 4110],
      [4950, 4110],
      [4950, 4200]
    ],
    4,
    'floor',
    pan,
    net
  );
  WR(
    [
      [4950, 4200],
      [4950, 4110],
      [4650, 4110],
      [4650, 4200]
    ],
    4,
    'floor',
    net,
    tv
  );
  const d1 = DV('vdiff', 4700, 2300, 0, { sys: 'П1', flow: 90, size: '160' }),
    g1 = DV('vgrille', 800, 3700, 0, { sys: 'В1', flow: 60, size: '300x150' });
  E('Вентиляция', {
    type: 'duct',
    pts: [P(6000, 3500), P(4700, 3500), P(4700, 2300)],
    shape: 'round',
    d: 160,
    w: 200,
    hh: 100,
    z: 2550,
    sys: 'П1',
    flow: 90,
    mat: 'Оцинкованная сталь',
    ins: 0,
    from: null,
    to: d1.id
  });
  E('Вентиляция', {
    type: 'duct',
    pts: [P(800, 3700), P(800, 4020), P(0, 4020)],
    shape: 'rect',
    d: 160,
    w: 200,
    hh: 100,
    z: 2580,
    sys: 'В1',
    flow: 60,
    mat: 'Оцинкованная сталь',
    ins: 0,
    from: g1.id,
    to: null
  });
  E('Размеры', { type: 'dim', a: P(-200, -200), b: P(6200, -200), loc: P(3000, -900) });
  E('Размеры', { type: 'dim', a: P(6200, -200), b: P(6200, 4400), loc: P(6900, 2100) });
  E('Текст', { type: 'text', p: P(250, 1150), h: 220, s: 'Гостиная', rot: 0 });
  E('Текст', { type: 'text', p: P(250, 870), h: 150, s: '25.20 м²', rot: 0 });
  sampleV5(E);
  documentState.undoS = [];
  documentState.redoS = [];
}
function sampleV5(E) {
  S.x = defaultX();
  for (const n of [
    'Конструкции',
    'Потолки',
    'Переходные элементы',
    'Водоснабжение',
    'Канализация',
    'Усиления',
    'Аннотации'
  ])
    ensureLayer(n);
  const W = (ax, ay, bx, by, wt) => {
    const t = S.wtypes.find(x => x.id === wt);
    return E('Стены', {
      type: 'wall',
      a: P(ax, ay),
      b: P(bx, by),
      th: computeType(t).total,
      h: 2700,
      z: 0,
      wt,
      fa: { k: 'tile', ral: '', col: '#d9dcd8' },
      fb: { k: 'paint', ral: 'RAL 9016', col: '#f1f0ea' }
    });
  };
  // bathroom on Knauf partitions
  const b1 = W(-100, 2000, -2300, 2000, 'wt_c112w'),
    b2 = W(-2300, 2000, -2300, -100, 'wt_c112w'),
    b3 = W(-2300, -100, -100, -100, 'wt_c112w');
  b1.fa = { k: 'paint', ral: 'RAL 9016', col: '#f1f0ea' };
  b1.fb = { k: 'tile', ral: '', col: '#d9dcd8' };
  b2.fb = { k: 'tile', ral: '', col: '#d9dcd8' };
  b3.fa = { k: 'tile', ral: '', col: '#d9dcd8' };
  E('Двери', {
    type: 'door',
    host: b1.id,
    t: 1550,
    w: 766,
    h: 2041,
    sill: 0,
    flip: true,
    hand: false,
    cfg: defDoorCfg('hidden')
  });
  for (const e of S.ents)
    if (e.type === 'door' && e.host === S.ents.find(w => w.type === 'wall').id) {
      e.cfg.mode = 'entry';
      applyDoorMode(e.cfg, 'entry');
    }
  const FX = (kind, x, y, rot, host, cfg) =>
    E('Сантехника', {
      type: 'fix',
      kind,
      p: P(x, y),
      rot,
      host: host ? host.id : null,
      z: 0,
      cfg: Object.assign(FIXK[kind].cfg(), cfg || {})
    });
  const rot = n => ang(n) + Math.PI / 2;
  const wc = FX('wcinst', -2300 + computeType(typeOf(b2)).total / 2, 1450, rot(P(1, 0)), b2, { mount: 'wall' });
  const sk = FX('sink', -900, -100 + computeType(typeOf(b3)).total / 2, rot(P(0, 1)), b3);
  const sh = FX('shower', -1800, -100 + computeType(typeOf(b3)).total / 2, rot(P(0, 1)), b3, {
    w: 900,
    d: 900,
    base: 'channel',
    glass: 'fixed',
    screed: 90
  });
  const mx = FX('mixhid', -2300 + computeType(typeOf(b2)).total / 2, 350, rot(P(1, 0)), b2, { trop: 'ceil' });
  const rk = FX('riserK', -200, 1700, rot(P(-1, 0)), null);
  const rw = FX('riserW', -200, 1250, rot(P(-1, 0)), null);
  const PP = (sys, d, pts, z, slope) =>
    E(PSYS[sys].kind === 'sewer' ? 'Канализация' : 'Водоснабжение', {
      type: 'pipe',
      sys,
      mat: PMAT[PSYS[sys].kind][0],
      d,
      pts,
      z,
      slope: slope || 0,
      ins: sys === 'gvs'
    });
  const port = (f, s) => portsOf(f).find(q => q.s === s);
  const kr = port(rk, 'k').p,
    kwc = port(wc, 'k').p,
    ksh = port(sh, 'k').p,
    ksk = port(sk, 'k').p;
  PP('k', 110, [kwc, P(kwc.x + 250, kwc.y), P(kr.x, kwc.y), kr], port(wc, 'k').z + 60, 0.02);
  PP(
    'k',
    50,
    [ksh, P(ksh.x, ksh.y + 250), P(ksk.x - 150, ksh.y + 250), P(ksk.x - 150, ksk.y + 120), P(ksk.x, ksk.y + 120), ksk],
    -20,
    0.03
  );
  PP(
    'k',
    50,
    [ksk, P(ksk.x, ksk.y + 300), P(kr.x - 160, ksk.y + 300), P(kr.x - 160, kr.y - 200), P(kr.x, kr.y - 200)],
    port(sk, 'k').z - 200,
    0.03
  );
  const hr = port(rw, 'hvs').p,
    gr = port(rw, 'gvs').p;
  PP(
    'hvs',
    20,
    [
      hr,
      P(hr.x - 120, hr.y),
      P(hr.x - 120, port(sk, 'hvs').p.y + 200),
      P(port(sk, 'hvs').p.x, port(sk, 'hvs').p.y + 200),
      port(sk, 'hvs').p
    ],
    300
  );
  PP(
    'gvs',
    20,
    [
      gr,
      P(gr.x - 160, gr.y),
      P(gr.x - 160, port(sk, 'gvs').p.y + 240),
      P(port(sk, 'gvs').p.x, port(sk, 'gvs').p.y + 240),
      port(sk, 'gvs').p
    ],
    340
  );
  PP(
    'hvs',
    20,
    [
      P(hr.x - 120, port(sk, 'hvs').p.y + 200),
      P(port(mx, 'hvs').p.x + 200, port(sk, 'hvs').p.y + 200),
      P(port(mx, 'hvs').p.x + 200, port(mx, 'hvs').p.y),
      port(mx, 'hvs').p
    ],
    300
  );
  E('Усиления', { type: 'reinf', host: b3.id, kind: 'osb', th: 18, side: 1, t0: 1000, t1: 1800, z0: 1200, z1: 1900 });
  E('Усиления', {
    type: 'load',
    host: b3.id,
    t: 1400,
    z: 1550,
    side: 1,
    kg: 25,
    k: 'static',
    dir: 'down',
    angle: 0,
    ecc: 150,
    n: 4,
    s: 300
  });
  E('Усиления', {
    type: 'reinf',
    host: b2.id,
    kind: 'tube',
    size: '40x40x2',
    orient: 'v',
    t: 1700,
    z0: 0,
    z1: 2700,
    fix: 'slab',
    side: 1
  });
  // structure
  E('Конструкции', {
    type: 'col',
    p: P(6100, -100),
    rot: 0,
    shape: 'rect',
    w: 400,
    d: 400,
    h: 2700,
    z: 0,
    mat: 'rc',
    rebar: { n: 8, d: 16, cover: 25 }
  });
  E('Конструкции', {
    type: 'beam',
    a: P(-100, 2150),
    b: P(6100, 2150),
    w: 250,
    h: 300,
    zt: 2700,
    mat: 'rc',
    rebar: { n: 4, d: 16, cover: 25 }
  });
  // ceilings, trims, GKL body
  E('Потолки', {
    type: 'ceil',
    kind: 'stretch',
    pts: [P(0, 0), P(6000, 0), P(6000, 4200), P(0, 4200)],
    z: 2650,
    gap: 50,
    sys: 'П112',
    layers: 1,
    sheet: 'ГКЛ',
    stepB: 1000,
    stepC: 500,
    stepH: 900,
    str: { mat: 'pvc', fin: 'mat', prof: 'shadow', col: '#f4f4f2' },
    fin: { col: '#f1f0ea' }
  });
  E('Потолки', {
    type: 'ceil',
    kind: 'gkl',
    pts: [P(-2200, 0), P(-200, 0), P(-200, 1900), P(-2200, 1900)],
    z: 2500,
    gap: 200,
    sys: 'П112',
    layers: 1,
    sheet: 'ГКЛВ',
    stepB: 1000,
    stepC: 500,
    stepH: 900,
    str: { mat: 'pvc', fin: 'mat', prof: 'shadow', col: '#f4f4f2' },
    fin: { col: '#f1f0ea' }
  });
  E('Переходные элементы', {
    type: 'trim',
    kind: 'hplinth',
    prof: 'tr_hplinth',
    zone: 'floor',
    z: 0,
    side: 'L',
    closed: false,
    color: '#c3c8ce',
    pts: [P(1623, 0), P(5900, 0), P(5900, 200), P(6000, 200), P(6000, 4200), P(0, 4200), P(0, 0), P(757, 0)]
  });
  E('Переходные элементы', {
    type: 'trim',
    kind: 'shadowC',
    prof: 'tr_shadowC',
    zone: 'ceil',
    z: 2650,
    side: 'L',
    closed: true,
    color: '#24282d',
    pts: [P(0, 0), P(6000, 0), P(6000, 4200), P(0, 4200)]
  });
  const fp = E('Конструкции', {
    type: 'gbody',
    name: 'Подвесной камин',
    pts: [P(1200, 3750), P(2600, 3750), P(2600, 4200), P(1200, 4200)],
    z0: 350,
    z1: 1050,
    mount: 'wall',
    ly: 2,
    sheet: 'ГКЛО',
    step: 400,
    top: true,
    bot: true,
    ops: [{ face: 0, c: 0.5, w: 900, z0: 500, z1: 850, depth: 300 }],
    against: [2],
    fin: { col: '#e9e6df' }
  });
  E('Аннотации', {
    type: 'note',
    target: fp.id,
    a: P(1900, 3750),
    p: P(2300, 3000),
    text: 'Камин: био-топка 900, обшивка ГКЛО 2 слоя'
  });
  E('Аннотации', { type: 'sect', a: P(-2600, 900), b: P(6600, 900), flip: false, name: 'А' });
  E('Аннотации', {
    type: 'node',
    c: P(-1800, 350),
    r: 500,
    tag: P(-1100, -900),
    num: '1',
    sheet: 'Д-3',
    title: 'Лоток душевой'
  });
  E('Аннотации', {
    type: 'sect',
    kind: 'elev',
    a: P(6000, 3500),
    b: P(0, 3500),
    flip: true,
    name: 'Р1',
    vw: { scale: 20, depth: 900, sheet: '', layers: {} }
  });
  const s2 = E('Электрика', {
    type: 'dev',
    kind: 'sock2',
    p: P(6100, 100),
    rot: 0,
    z: 300,
    group: 2,
    sys: null,
    pw: 1000,
    flow: 0,
    size: '',
    host: null
  });
  for (const e of S.ents) if (e.type === 'dev' && !e.blk && DEF_MODS[e.kind]) e.blk = defBlk(e.kind);
  const pc = placeOnCol(P(5800, 150));
  if (pc) {
    s2.p = pc.p;
    s2.rot = pc.rot;
    s2.host = pc.host;
  }
  xMigrate();
}

window.__sampleFixture = sampleOld;
