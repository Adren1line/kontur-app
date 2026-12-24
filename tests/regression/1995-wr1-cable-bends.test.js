// The cables in the rooms (wr1): every conduit bends by its radius, two cables do not touch each other, no cable goes back beside itself — measured on the whole axis (`R.pts3` and the drawn one).
// The scene of the owner (two switches back to back on a partition) and a floor of three rooms with the cables under the ceiling, in the walls, in the screed.
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    /** Measures the whole route of every cable in 3D. */
    const wrMeasure = axis => {
      const ws = S.ents.filter(e => e.type === 'wire');
      const len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const L = ws.map(e => {
        const R = wireRoute(e);
        const pts = (axis ? wireAxis3(e) : [R.pts3]).map(P => P.filter((p, i) => !i || len(p, P[i - 1]) > 0.05));
        return { e, R, pieces: pts.filter(p => p.length > 1), g: R.gof, rmin: Math.max(3 * R.gof, 7.5 * R.od) };
      });
      const kinks = [],
        back = [],
        clash = [];
      for (const w of L)
        for (const P of w.pieces) {
          // the turn of the axis over any 40 mm of the way is not more than an arc of the least radius makes (and one step of the drawn arc)
          const V = [];
          let s3 = 0;
          for (let i = 1; i + 1 < P.length; i++) {
            const u = P[i].map((v, k) => v - P[i - 1][k]),
              v = P[i + 1].map((q, k) => q - P[i][k]),
              l1 = Math.hypot(...u),
              l2 = Math.hypot(...v);
            s3 += l1;
            const th = Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / l1 / l2)));
            if (th > 0.01) V.push([s3, th, P[i]]);
          }
          for (let i = 0; i < V.length; i++) {
            let q = 0,
              k = i;
            while (k < V.length && V[k][0] - V[i][0] <= 40) q += V[k++][1];
            if (q > 40 / w.rmin + 0.14) {
              kinks.push({
                w: w.e.id,
                at: V[i][2].map(Math.round),
                deg: Math.round(q * 57.3),
                r: Math.round(40 / Math.max(0.01, q - 0.07))
              });
              i = k - 1;
            }
          }
          // the way in plan: out and back beside itself (the pieces between the drops)
          const runs = [[]];
          for (let i = 1; i < P.length; i++) {
            const h = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]),
              v = Math.abs(P[i][2] - P[i - 1][2]);
            if (v > h) {
              runs.push([]);
              continue;
            }
            const r = runs[runs.length - 1];
            if (!r.length) r.push(P[i - 1]);
            r.push(P[i]);
          }
          for (const F of runs) {
            if (F.length < 2) continue;
            const cum = [0];
            for (let i = 1; i < F.length; i++)
              cum.push(cum[i - 1] + Math.hypot(F[i][0] - F[i - 1][0], F[i][1] - F[i - 1][1]));
            const at = s => {
              let i = 1;
              while (i < F.length - 1 && cum[i] < s) i++;
              const t = (s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
              return F[i].map((v, k) => F[i - 1][k] + (v - F[i - 1][k]) * t);
            };
            let last = -1e9;
            const T = cum[cum.length - 1];
            for (let s = 0; s + 320 <= T; s += 15) {
              const a = at(s),
                b = at(s + 320);
              if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 125 && s - last > 400) {
                back.push({ w: w.e.id, at: at(s + 160).map(Math.round) });
                last = s;
              }
            }
          }
        }
      const segD = (p1, q1, p2, q2) => {
        const d1 = q1.map((v, k) => v - p1[k]),
          d2 = q2.map((v, k) => v - p2[k]),
          r = p1.map((v, k) => v - p2[k]);
        const D = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
          cl = v => Math.max(0, Math.min(1, v));
        const a = D(d1, d1),
          e = D(d2, d2),
          f = D(d2, r),
          c = D(d1, r),
          b = D(d1, d2),
          den = a * e - b * b;
        let s = den > 1e-9 ? cl((b * f - c * e) / den) : 0,
          t = (b * s + f) / e;
        if (t < 0) {
          t = 0;
          s = cl(-c / a);
        } else if (t > 1) {
          t = 1;
          s = cl((b - c) / a);
        }
        const p = p1.map((v, k) => v + d1[k] * s),
          q = p2.map((v, k) => v + d2[k] * t);
        return [Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), p];
      };
      const segs = w => w.pieces.flatMap(P => P.slice(1).map((p, i) => [P[i], p]));
      for (const w of L) w.s = segs(w);
      for (let i = 0; i < L.length; i++)
        for (let j = i + 1; j < L.length; j++) {
          const lim = (L[i].g + L[j].g) / 2 - 0.5;
          let n = 0,
            best = null;
          for (const [a, b] of L[i].s)
            for (const [c, d] of L[j].s) {
              if (
                [0, 1, 2].some(
                  k =>
                    Math.min(a[k], b[k]) > Math.max(c[k], d[k]) + lim ||
                    Math.max(a[k], b[k]) < Math.min(c[k], d[k]) - lim
                )
              )
                continue;
              const [q, p] = segD(a, b, c, d);
              if (q < lim) {
                n++;
                if (!best || q < best[0]) best = [q, p];
              }
            }
          if (n) clash.push({ a: L[i].e.id, b: L[j].e.id, d: +best[0].toFixed(1), at: best[1].map(Math.round), n });
        }
      return { n: L.length, len: Math.round(L.reduce((s, w) => s + w.R.len, 0)), kinks, back, clash };
    };
    const wrScene = (o = {}) => {
      S.ents.length = 0;
      S.x.screed = o.screed ?? 0;
      S.elec.defMethod = o.method || 'ceil';
      S.elec.sockMethod = o.sock || '';
      S.ceil = 2700;
      S.wtypes.push({
        id: 'wt_wr',
        kind: 'layers',
        layers: [{ m: 'Газобетон D500', th: 150 }],
        name: 'Газобетон 150',
        auto: false
      });
      const W = (x0, y0, x1, y1) =>
        addEnt({ type: 'wall', a: P(x0, y0), b: P(x1, y1), th: 150, h: 2700, z: 0, wt: 'wt_wr', layer: 'Стены' });
      W(0, 0, 9000, 0);
      W(9000, 0, 9000, 6000);
      W(9000, 6000, 0, 6000);
      W(0, 6000, 0, 0);
      W(4500, 0, 4500, 6000);
      W(4500, 3000, 9000, 3000);
      addEnt({
        type: 'slab',
        pts: [P(-75, -75), P(9075, -75), P(9075, 6075), P(-75, 6075)],
        th: 200,
        z: 0,
        layer: 'Перекрытия'
      });
      addEnt({
        type: 'ceil',
        kind: 'gkl',
        pts: [P(75, 75), P(8925, 75), P(8925, 5925), P(75, 5925)],
        z: 2600,
        layer: 'Потолки'
      });
      const D = (kind, x, y, rot, z, g, q = {}) =>
        addEnt({ type: 'dev', kind, p: P(x, y), rot, z, group: g, layer: 'Электрика', ...q });
      const up = 0,
        dn = Math.PI;
      D('panel', 1000, 75, up, 1700, null);
      const sock = [
        [2200, 75, 'S'],
        [2500, 75, 'S'],
        [3600, 75, 'S'],
        [75, 2000, 'W'],
        [75, 4200, 'W'],
        [1800, 5925, 'N'],
        [3300, 5925, 'N'],
        [4425, 4600, 'E'],
        [6200, 75, 'S'],
        [7800, 75, 'S'],
        [8925, 1500, 'E'],
        [5600, 5925, 'N'],
        [7400, 5925, 'N'],
        [8925, 4500, 'E']
      ];
      const rot = { S: 0, N: Math.PI, W: -Math.PI / 2, E: Math.PI / 2 };
      sock.forEach(([x, y, r], i) => D('sock1', x, y, rot[r], 300, i < 8 ? 2 : 3));
      const sw = [
        D('sw1', 4425, 2500, rot.E, 900, 1),
        D('sw1', 4575, 2500, rot.W, 900, 1),
        D('sw2', 4425, 2350, rot.E, 900, 1),
        D('sw1', 4575, 3400, rot.W, 900, 1)
      ];
      const lt = [
        [1500, 1500],
        [3000, 1500],
        [1500, 4500],
        [3000, 4500],
        [6000, 1500],
        [7500, 1500],
        [6000, 4500],
        [7500, 4500]
      ].map(([x, y]) => D('lspot', x, y, 0, 2600, 1));
      uiHooks.onChanged();
      const key = (s, i) => s.id + '|' + switchKeys(s)[i].id;
      [
        [0, 0],
        [0, 0],
        [2, 0],
        [2, 1],
        [1, 0],
        [1, 0],
        [3, 0],
        [3, 0]
      ].forEach(([s, k], i) => (lt[i].swk = key(sw[s], k)));
      S.elec.groups = [1, 2, 3].map(n => ({
        n,
        name: 'Г' + n,
        brk: n === 1 ? 'C10' : 'C16',
        cable: n === 1 ? 'ВВГнг(А)-LS 3×1,5' : 'ВВГнг(А)-LS 3×2,5',
        col: '#888'
      }));
      documentState.docVer++;
      autoWirePanel();
    };

    const wrOwner = () => {
      S.ents.length = 0;
      S.x.screed = 0;
      S.elec.defMethod = 'ceil';
      S.elec.sockMethod = '';
      S.ceil = 2700;
      const w = (a, b, th = 120) => addEnt({ type: 'wall', a, b, th, h: 2700, z: 0, wt: S.curWt, layer: 'Стены' });
      w(P(0, 0), P(6200, 0));
      w(P(6200, 0), P(6200, 3600));
      w(P(6200, 3600), P(0, 3600));
      w(P(0, 3600), P(0, 0));
      w(P(4300, 0), P(4300, 3600));
      addEnt({
        type: 'slab',
        pts: [P(-60, -60), P(6260, -60), P(6260, 3660), P(-60, 3660)],
        th: 200,
        z: 0,
        layer: ensureLayer('Перекрытия')
      });
      S.elec.groups = ['Кухня', 'Розетки комнаты', 'Свет', 'Розетки прихожей', 'Кондиционер'].map((n, i) => ({
        n: i + 1,
        name: n,
        brk: i == 2 ? 'C10' : 'C16',
        cable: i == 2 ? 'ВВГнг(А)-LS 3×1,5' : 'ВВГнг(А)-LS 3×2,5'
      }));
      const D = (kind, x, y, z, g, o = {}) => {
        const q = placeOnWall(P(x, y), 'wall') || { p: P(x, y), rot: 0 };
        return addEnt({
          type: 'dev',
          kind,
          p: q.p,
          rot: q.rot,
          host: q.host,
          z,
          group: g,
          sys: null,
          pw: kind.startsWith('sock') ? 600 : 0,
          flow: 0,
          size: '',
          layer: 'Электрика',
          ...o
        });
      };
      const B = mods => ({
        blk: {
          posts: mods.length,
          orient: 'h',
          series: 'Schneider AtlasDesign',
          col: 'белый',
          frame: 'std',
          mods,
          box: 'auto'
        }
      });
      const out = {};
      out.panel = D('panel', 5300, 80, 1500, 2).id;
      D('sock1', 1400, 80, 300, 2, B(['s', 's', 'usb']));
      D('sock1', 3000, 80, 300, 2, B(['s', 's']));
      D('sock1', 80, 2000, 300, 2, B(['s', 's']));
      out.sw = D('sw2', 4220, 900, 900, 3, B(['sw2'])).id;
      out.sh = D('sw1', 4380, 900, 900, 3, B(['sw1'])).id;
      D('sock1', 6120, 2000, 300, 4, B(['s']));
      [
        [1200, 1100],
        [3000, 1100],
        [1200, 2500],
        [3000, 2500]
      ].forEach(([x, y]) =>
        addEnt({
          type: 'dev',
          kind: 'lspot',
          p: P(x, y),
          rot: 0,
          z: 2600,
          group: 3,
          sys: null,
          pw: 7,
          flow: 600,
          size: '',
          layer: 'Электрика',
          sw: out.sw
        })
      );
      addEnt({
        type: 'dev',
        kind: 'lsurf',
        p: P(5250, 1800),
        rot: 0,
        z: 2700,
        group: 3,
        sys: null,
        pw: 20,
        flow: 1500,
        size: '',
        layer: 'Электрика',
        sw: out.sh
      });
      changed();
      autoWirePanel();
      return out;
    };

    const reroute = () => {
      documentState.docVer++;
      RTE.v = -1;
      routeAll();
    };
    const clean = name => {
      for (const ax of [0, 1]) {
        const M = wrMeasure(ax);
        ok(M.n > 10, name + ': cables ' + M.n);
        ok(!M.kinks.length, name + ': a bend sharper than the radius ' + JSON.stringify(M.kinks.slice(0, 2)));
        ok(!M.clash.length, name + ': cables in one another ' + JSON.stringify(M.clash.slice(0, 2)));
        ok(!M.back.length, name + ': a cable goes back beside itself ' + JSON.stringify(M.back.slice(0, 2)));
      }
    };
    const all = () =>
      JSON.stringify(
        [...RTE.m].map(([k, R]) => [k, R.pts3, R.drops.map(d => [d.st, d.p])]),
        (k, v) => (typeof v === 'number' ? Math.round(v) : v)
      );

    // ---- 1. the place of the owner's remark: the switches back to back
    const o = wrOwner();
    clean('back to back');
    const at2300 = S.ents
      .filter(e => e.type === 'wire' && [e.from, e.to].some(i => i === o.sw || i === o.sh))
      .flatMap(e => {
        const A = wireRoute(e).pts3,
          r = [];
        for (let i = 1; i < A.length; i++)
          if ((A[i][2] - 2300) * (A[i - 1][2] - 2300) <= 0 && Math.abs(A[i][0] - 4300) < 60)
            r.push({ y: A[i][1], x: A[i][0] });
        return r;
      });
    ok(
      at2300.length >= 4,
      'the drops in the partition: ' +
        JSON.stringify([at2300, S.ents.filter(e => e.type === 'wire').map(e => [e.id, e.from, e.to])])
    );
    for (const a of at2300)
      for (const b of at2300)
        if (a.x < 4300 && b.x > 4300)
          ok(
            Math.abs(a.y - b.y) > 40,
            'the chases of the two faces are not one behind the other: ' + Math.abs(a.y - b.y).toFixed(0)
          );
    // the chase goes along the cable: its width is over the axis all the way of the drop, it does not go through the partition
    for (const e of S.ents.filter(e => e.type === 'wire' && wireRoute(e).drops.some(d => d.d && d.d.id === o.sw))) {
      const P = [];
      wireEng3D(e).traverse(q => {
        if (!q.isMesh || !/Штроба/.test((q.userData && q.userData.part) || '')) return;
        const A = q.geometry.attributes.position.array;
        for (let i = 0; i < A.length; i += 3) P.push([A[i], A[i + 1], A[i + 2]]);
      });
      const L = P.filter(p => p[0] < 4300);
      ok(L.length, 'cable ' + e.id + ' has a chase');
      ok(
        L.every(p => p[0] > 4230 && p[0] < 4280),
        'cable ' + e.id + ': the chase is not deeper than its drop: ' + Math.max(...L.map(p => p[0])).toFixed(0)
      );
      const X = wireAxis3(e)
        .flat()
        .filter(p => p[0] < 4300 && p[0] > 4240 && p[2] > 960 && p[2] < 2600);
      for (const p of X)
        ok(
          L.some(q => Math.abs(q[1] - p[1]) < 60 && Math.abs(q[2] - p[2]) < 1400),
          'cable ' + e.id + ': the chase follows the cable'
        );
    }

    // ---- 2. the same from the saved routes; a project saved before (no corners in the wire) is routed again
    let a = all();
    reroute();
    ok(all() === a, 'the saved routes give the same axes');
    for (const w of S.ents) if (w.rt) (delete w.rt.sk, (w.rt.sig = 'old'));
    reroute();
    clean('an old project');

    // ---- 3. three rooms: 14 sockets, 4 switches (2 back to back), 8 lights
    for (const [n, q] of [
      ['ceiling', { sock: 'ceil' }],
      ['walls', { sock: 'wall' }],
      ['screed', { sock: 'floor', screed: 70 }]
    ]) {
      wrScene(q);
      clean(n);
      // the length of a cable is the length of its axis
      for (const e of S.ents.filter(e => e.type === 'wire')) {
        const R = wireRoute(e);
        let l = 0;
        for (let i = 1; i < R.pts3.length; i++) l += Math.hypot(...R.pts3[i].map((v, k) => v - R.pts3[i - 1][k]));
        ok(Math.abs(l - R.len) < 1, n + ': the length ' + R.len.toFixed(0) + ' / ' + l.toFixed(0));
      }
    }

    // ---- 3a. the entries of the panel (a place of its own for every cable, `pin` of the end): the cables come to them, not to a row round the middle
    wrOwner();
    {
      const pn = S.ents.find(e => e.kind === 'panel'),
        L = S.ents.filter(e => e.type === 'wire' && [e.from, e.to].includes(pn.id)),
        s = devS(pn),
        want = new Map();
      L.forEach((e, k) => {
        const R = wireRoute(e),
          st = e.from === pn.id,
          x = -90 + 60 * k,
          E = R.sk[st ? 'A' : 'B'],
          Q = R.sk.Q;
        E.pin = [pn.p.x + s.x * x + (E.pin[0] - pn.p.x), pn.p.y + s.y * x + (E.pin[1] - pn.p.y)];
        const q = Q[st ? 0 : Q.length - 1];
        q[0] += s.x * x;
        q[1] += s.y * x;
        want.set(e, [st, x]);
      });
      ok(L.length > 1, 'cables of the panel ' + L.length);
      wireStackPass();
      wireHopPass();
      for (const [e, [st, x]] of want) {
        const A = wireRoute(e).pts3,
          p = A[st ? 0 : A.length - 1],
          g = (p[0] - pn.p.x) * s.x + (p[1] - pn.p.y) * s.y;
        ok(Math.abs(g - x) < 1, 'the cable comes to its entry: ' + g.toFixed(0) + ' / ' + x);
      }
      clean('the entries of the panel');
    }

    // ---- 4. a manual route keeps its way: the corners only get their arcs
    S.ents.length = 0;
    documentState.docVer++;
    const pts = [P(1000, 1000), P(3000, 1000), P(3000, 2500), P(5000, 2500)],
      m = addEnt({
        type: 'wire',
        pts,
        group: 1,
        cable: 'ВВГнг(А)-LS 3×1,5',
        method: 'ceil',
        manual: true,
        layer: 'Электрика'
      });
    reroute();
    const R = wireRoute(m),
      far = p =>
        Math.min(
          ...pts.slice(1).map((b, i) => {
            const c = pts[i],
              L = Math.hypot(b.x - c.x, b.y - c.y),
              t = Math.max(0, Math.min(L, ((p[0] - c.x) * (b.x - c.x) + (p[1] - c.y) * (b.y - c.y)) / L));
            return Math.hypot(p[0] - c.x - ((b.x - c.x) * t) / L, p[1] - c.y - ((b.y - c.y) * t) / L);
          })
        );
    ok(
      R.pts3.every(p => far(p) < 0.3 * wireBendR(R.gof, R.od)),
      'a manual route is not moved'
    );
    ok(R.pts3.length > 10 && R.len < 5500 && R.len > 5400, 'its corners are rounded: ' + R.len.toFixed(0));

    // ---- 5. the radii: 3 diameters of the conduit and 7.5 of the cable at least
    for (const [g, d] of [
      [16, 8.3],
      [20, 9.6],
      [25, 12.5],
      [32, 17]
    ])
      ok(wireBendR(g, d) >= 3 * g && wireBendR(g, d) >= 7.5 * d, 'radius Ø' + g);
    const C = [
        [0, 0],
        [500, 0],
        [500, 500]
      ],
      K = planCurve(C, 80);
    ok(Math.abs(K.L - (1000 - 160 + (80 * Math.PI) / 2)) < 0.5, 'planCurve: the length ' + K.L);
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.stack);
  }
}, 100);
