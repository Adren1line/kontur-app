// v59.79: a curtain rail hidden in a ceiling cuts a niche out of every ceiling it touches; the niche has its own frame
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    const spec = e => {
      const out = {};
      XT.ceil.spec(e, (s, k, o, f) => {
        out[k] = out[k] || { q: 0, ids: [], name: o.name };
        f(out[k]);
      });
      return out;
    };
    const room = () => {
      S.ents.length = 0;
      documentState.docVer++;
      const W = (a, b) => addEnt({ type: 'wall', a, b, th: 200, h: 3000, z: 0, wt: S.wtypes[0].id, layer: 'Стены' });
      W(P(-100, 0), P(4100, 0));
      W(P(4000, -100), P(4000, 3100));
      W(P(4100, 3000), P(-100, 3000));
      W(P(0, 3100), P(0, -100));
    };
    const C = (x0, x1, z, kind, o = {}) =>
      addEnt({
        type: 'ceil',
        kind,
        pts: [P(x0, 100), P(x1, 100), P(x1, 2900), P(x0, 2900)],
        z,
        gap: 400,
        sys: 'П112',
        layers: 1,
        sheet: 'ГКЛ',
        stepB: 1000,
        stepC: 500,
        stepH: 900,
        str: { mat: 'pvc', fin: 'mat', prof: 'shadow', col: '#f4f4f2' },
        fin: { col: '#f1f0ea' },
        layer: 'Потолки',
        ...o
      });
    const R = (a, b, kind, y = 100, o = {}) =>
      addEnt({
        type: 'curtain',
        kind,
        a: P(a, y),
        b: P(b, y),
        rows: 2,
        gap: CRK[kind].gap,
        off: 110,
        z: S.ceil,
        ceil: S.ceil,
        rd: 25,
        layer: 'Отделка',
        ...o
      });
    const area = e => Math.abs(polyArea(ceilOutline(e))) / 1e6;
    const inRect = (p, r) => p.x > r.x0 + 1 && p.x < r.x1 - 1 && p.y > r.y0 + 1 && p.y < r.y1 - 1;
    const strip = cu => {
      const q = XT.curtain.cut(cu, 'ceil');
      return {
        x0: Math.min(...q.map(p => p.x)),
        x1: Math.max(...q.map(p => p.x)),
        y0: Math.min(...q.map(p => p.y)),
        y1: Math.max(...q.map(p => p.y))
      };
    };
    const profInside = (e, rc) => {
      const r = ceilLayout(e);
      let n = 0;
      for (const [a, b] of [...r.bear, ...r.base]) {
        for (let i = 0; i <= 30; i++) {
          const q = r.R.back(P(a.x + ((b.x - a.x) * i) / 30, a.y + ((b.y - a.y) * i) / 30));
          if (inRect(q, rc)) {
            n++;
            break;
          }
        }
      }
      return n;
    };

    // 1. a rail in a plasterboard niche along the wall, over the joint of two ceilings (plasterboard 2600 | plasterboard 2400)
    room();
    const A = C(100, 2000, 2600, 'gkl'),
      B = C(2000, 3900, 2400, 'gkl');
    const full = area(A) + area(B);
    near(full, 5.32 + 5.32, 0.01, 'whole ceilings');
    const cu = R(1000, 3000, 'niche');
    documentState.docVer++;
    const rc = strip(cu);
    const w = rc.y1 - 100;
    near(rc.x1 - rc.x0, 2010, 0.1, 'niche length');
    near(full - area(A) - area(B), (2010 * w) / 1e6, 0.02, 'area of the niche strip');
    ok(profInside(A, rc) === 0 && profInside(B, rc) === 0, 'frame runs through the niche');
    // the outlines of the two ceilings do not overlap
    const oa = ceilOutline(A),
      ob = ceilOutline(B);
    for (const p of oa)
      ok(
        !(inPoly(p, ob) && !ob.some(q => Math.hypot(q.x - p.x, q.y - p.y) < 1) && !onEdge(p, ob)),
        'ceilings overlap at ' + JSON.stringify(p)
      );
    function onEdge(p, poly) {
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i],
          b = poly[(i + 1) % poly.length];
        const L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        const t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / (L * L)));
        if (Math.hypot(a.x + (b.x - a.x) * t - p.x, a.y + (b.y - a.y) * t - p.y) < 1.5) return true;
      }
      return false;
    }
    for (const p of ob) ok(!(inPoly(p, oa) && !onEdge(p, oa)), 'ceilings overlap (B in A)');
    // each ceiling has its own edge of the niche; the joint is still a joint
    const fa = ceilFrameEdges(A),
      fb = ceilFrameEdges(B);
    ok(fa.length === 2 && fb.length === 2, 'niche edges: ' + fa.length + '/' + fb.length);
    near(
      fa.reduce((t, f) => t + f.len, 0),
      1005 + w,
      12,
      'A: niche edges length'
    );
    near(
      fb.reduce((t, f) => t + f.len, 0),
      1005 + w,
      12,
      'B: niche edges length'
    );
    ok(ceilGroup(A).length === 2, 'joint frame kept');
    // the board of the niche counts the higher ceiling: from 2400 up to 2600 + 100, from 2600 up to 2700
    const bA = ceilBoards(A).filter(b => b.kind === 'niche'),
      bB = ceilBoards(B).filter(b => b.kind === 'niche');
    ok(bA.length && bB.length, 'niche boards');
    ok(
      bA.every(b => b.z0 === 2600 && b.z1 === 2700),
      'A board ' + JSON.stringify(bA.map(b => [b.z0, b.z1]))
    );
    ok(
      bB.every(b => b.z0 === 2400 && b.z1 === 2700),
      'B board ' + JSON.stringify(bB.map(b => [b.z0, b.z1]))
    );
    ok(
      ceilBoards(A).every(b => b.kind !== 'free') && ceilBoards(B).every(b => b.kind !== 'free'),
      'niche edge taken as a free edge'
    );
    // the transition between them (the step 2400 | 2600) stays a step and does not run over the niche
    const stepA = ceilBoards(B).filter(b => b.kind === 'ceil');
    near(
      stepA.reduce((t, b) => t + b.len, 0),
      2800 - w,
      12,
      'step of the transition without the niche'
    );
    // specification: frame of the niche, board, angle
    const sa = spec(A),
      sb = spec(B);
    for (const s of [sa, sb]) {
      ok(s.cnf && s.cnu && s.cnbГКЛ && s.cns, 'niche lines ' + Object.keys(s).join());
    }
    near(sb.cnbГКЛ.q, ((1005 + w) * 300) / 1e6, 0.02, 'B board area');
    near(sa.cnbГКЛ.q, ((1005 + w) * 100) / 1e6, 0.02, 'A board area');
    near(sa.cП1121ГКЛ.q, area(A), 0.01, 'A area in the specification');
    // the hangers along the niche edge, at most 600 mm apart
    const rA = ceilLayout(A);
    ok(rA.hangTrack >= Math.ceil(1005 / 600) + 1, 'hangers along the niche: ' + rA.hangTrack);
    // 2. the curtain draws no board of its own where the ceiling does
    ok(ceilNicheTaken(cu.id), 'niche taken by the ceiling');
    ok(XT.curtain.build3(cu), 'curtain 3d');
    ok(XT.ceil.build3(A) && XT.ceil.parts3(A), 'ceiling 3d');

    // 3. a rail hidden in a stretch ceiling: the stretch ceiling is cut, no board, the profile is not counted twice
    room();
    const SA = C(100, 3900, 2600, 'stretch');
    const base = spec(SA);
    const wholeA = area(SA);
    const cs = R(1000, 3000, 'stretch');
    documentState.docVer++;
    const rs = strip(cs);
    near(wholeA - area(SA), (2010 * (rs.y1 - 100)) / 1e6, 0.02, 'stretch niche area');
    const ss = spec(SA);
    const key = 'spshadow';
    const pm = ceilLayout(SA).Pm;
    near(ss[key].q, pm - (2 * (rs.y1 - 100) + 2010) / 1000, 0.05, 'edge profile without the niche');
    ok(ss[key].q < base[key].q + 0.05, 'edge profile not doubled by the niche');
    ok(
      ceilBoards(SA).every(b => b.kind !== 'niche' || b.z1 === b.z0),
      'no board in a stretch niche'
    );
    ok(!ss.cnf, 'no plasterboard frame in a stretch ceiling');

    // 4. a niche inside the ceiling: a hole, taken off the area, nothing runs through it, a closed frame
    room();
    const H = C(100, 3900, 2600, 'gkl');
    const whole = ceilLayout(H).A;
    const ch = R(1000, 3000, 'niche', 600);
    documentState.docVer++;
    const rh = strip(ch);
    ok(ceilCut(H).holes.length === 1, 'hole');
    near(whole - ceilLayout(H).A, ((rh.x1 - rh.x0) * (rh.y1 - rh.y0)) / 1e6, 0.01, 'area of the hole');
    ok(profInside(H, rh) === 0, 'frame runs through the hole');
    ok(ceilFrameEdges(H).length === 4 && ceilFrameEdges(H).every(f => f.hole), 'closed frame of the hole');
    ok(ceilBoards(H).filter(b => b.kind === 'niche').length === 4, 'board round the hole');
    near(ceilLayout(H).frameL, (2 * (rh.x1 - rh.x0) + 2 * (rh.y1 - rh.y0)) / 1000, 0.05, 'frame length');

    // 5. transition lines (ПЕРЕХОД) do not run over the niche
    room();
    const T = C(100, 3900, 2600, 'gkl');
    T.joins = [{ a: P(2000, 100), b: P(2000, 2900), kind: 't' }];
    const ct = R(1000, 3000, 'niche');
    documentState.docVer++;
    const js = ceilJoins(T);
    ok(
      js.length === 1 && Math.abs(js[0].a.y - rc.y1) < 1 && Math.abs(js[0].b.y - 2900) < 1,
      'transition cut at the niche: ' + JSON.stringify(js)
    );
    ct.a = P(2500, 100);
    ct.b = P(3500, 100);
    documentState.docVer++;
    ok(ceilJoins(T)[0].a.y === 100, 'transition kept when the niche is away');

    // 6. checks: a niche too deep for the space above the ceiling, a rail with no ceiling, a stretch rail in plasterboard
    room();
    const D = C(100, 3900, 2600, 'gkl', { gap: 60 });
    const cd = R(1000, 3000, 'niche');
    documentState.docVer++;
    let iss = validate().filter(i => i.id === cd.id);
    ok(
      iss.some(i => /не помещается/.test(i.msg)),
      'deep niche check: ' + iss.map(i => i.msg).join('|')
    );
    D.gap = 400;
    documentState.docVer++;
    ok(!validate().some(i => i.id === cd.id), 'no remark when it fits');
    S.ents.splice(S.ents.indexOf(D), 1);
    documentState.docVer++;
    ok(
      validate().some(i => i.id === cd.id && /потолка под ним нет/.test(i.msg)),
      'rail with no ceiling'
    );
    const D2 = C(100, 3900, 2600, 'gkl');
    cd.kind = 'stretch';
    documentState.docVer++;
    ok(
      validate().some(i => i.id === cd.id && /только для натяжного/.test(i.msg)),
      'stretch rail in plasterboard'
    );
    cd.kind = 'ceil_pl';
    documentState.docVer++;
    ok(!ceilFrameEdges(D2).length && Math.abs(area(D2) - 10.64) < 0.01, 'a surface rail cuts nothing');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 4).join(' | '));
  }
}, 0);
