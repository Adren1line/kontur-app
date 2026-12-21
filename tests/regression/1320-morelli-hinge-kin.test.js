// The concealed hinge Morelli HH in a door (hh6, 2026-12-22): which half goes where (the plate 110 and the body 26 in the frame, 105 / 25,5
// in the leaf), the jamb under it, the scissor of its links (`meta.kin`, type 'scissor': two links joined by a common axis, each with a fixed
// axis in one half and a slider in the slot of the other): the solution is exact at 0 … 180°, the gap of the closed door is within the
// 1,6 … 4,6 of the maker, the links go through no other part of the hinge (by the closed solids tests/fixtures/morelli-hh-solids.json — the
// meshes of the model are open, their hidden faces are not built) and are drawn at every angle, the leaf moves with no jump. The gap of the
// door on the side of the hinges is the gap of the hinge, 3 mm (the owner, 2026-12-22): the cards are flush with the wood, the corner of the
// leaf passes the corner of the jamb with 1,0 mm at the least at 0 … 110°. The drawing set takes the numbers of HINGE_MILL (the scheme of the maker), not `meta.cut`.
setTimeout(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    window.__legacySample = false;
    const ROOT = path.join(__dirname, '..', '..');
    const built = require(path.join(ROOT, 'tools', 'models.js')).buildAll();
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    const DOOR = /^(doorhinge|doorlock|doorcyl)$/;
    for (const m of built.models) if (DOOR.test((built.recs.find(r => r.id === m.id) || {}).type)) libModelInject(m.id, kmbDecode(ab(m.rawBuf)));
    THREE.ShapeUtils.triangulateShape = pts => {
      const P = pts.map(v => [v.x, v.y]);
      let A = 0;
      for (let i = 0; i < P.length; i++) A += P[i][0] * P[(i + 1) % P.length][1] - P[(i + 1) % P.length][0] * P[i][1];
      const idx = P.map((_, i) => i);
      if (A < 0) idx.reverse();
      const cr = (a, b, c) => (P[b][0] - P[a][0]) * (P[c][1] - P[a][1]) - (P[b][1] - P[a][1]) * (P[c][0] - P[a][0]);
      const inT = (p, a, b, c) => cr(a, b, p) >= -1e-9 && cr(b, c, p) >= -1e-9 && cr(c, a, p) >= -1e-9;
      const out = [];
      let g = 0;
      while (idx.length > 3 && g++ < 10000) {
        for (let i = 0; i < idx.length; i++) {
          const a = idx[(i + idx.length - 1) % idx.length], b = idx[i], c = idx[(i + 1) % idx.length];
          if (cr(a, b, c) <= 1e-9) continue;
          if (idx.some(k => k !== a && k !== b && k !== c && inT(k, a, b, c))) continue;
          out.push([a, b, c]);
          idx.splice(i, 1);
          break;
        }
      }
      out.push(idx.slice());
      return out;
    };
    S.ents.length = 0;
    documentState.docVer++;
    const w = addEnt({ type: 'wall', a: P(0, 0), b: P(6000, 0), th: 120, h: 2700, z: 0, wt: S.curWt, layer: 'Стены' });
    const mk = (t, cfg) => addEnt({ type: 'door', host: w.id, t, w: 900, h: 2100, cfg, layer: 'Двери' });
    const build = d => {
      const CAP = [];
      const _mg = meshGroup;
      meshGroup = (ms, o) => {
        CAP.push(...ms);
        return _mg(ms, o);
      };
      try {
        buildDoor3(d);
      } finally {
        meshGroup = _mg;
      }
      return CAP;
    };
    const vol = ms => {
      let v = 0;
      for (const m of ms) {
        const p = m.pos;
        for (let i = 0; i < p.length; i += 9)
          v += p[i] * (p[i + 4] * p[i + 8] - p[i + 5] * p[i + 7]) + p[i + 1] * (p[i + 5] * p[i + 6] - p[i + 3] * p[i + 8]) + p[i + 2] * (p[i + 3] * p[i + 7] - p[i + 4] * p[i + 6]);
      }
      return v / 6;
    };
    const cutVol = (ms, tag) => vol(ms.filter(m => m.tag === tag && m.lod === 'f')) - vol(ms.filter(m => m.tag === tag && m.lod === 'n'));
    // a point inside a closed mesh (ray parity along a slightly tilted direction); "deep" — the point and its six neighbours `tol` away are inside
    const solidOf = ms => {
      const T = [];
      let lo = [1e18, 1e18, 1e18], hi = [-1e18, -1e18, -1e18];
      for (const m of ms)
        for (let i = 0; i < m.pos.length; i += 9) {
          const t = Array.from(m.pos.slice(i, i + 9));
          T.push(t);
          for (let k = 0; k < 9; k++) {
            lo[k % 3] = Math.min(lo[k % 3], t[k]);
            hi[k % 3] = Math.max(hi[k % 3], t[k]);
          }
        }
      const D = [1, 0.000123, 0.000371];
      const inside = p => {
        if (p[0] < lo[0] || p[1] < lo[1] || p[2] < lo[2] || p[0] > hi[0] || p[1] > hi[1] || p[2] > hi[2]) return false;
        let n = 0;
        for (const t of T) {
          // the ray runs along +x and rises a little in y and z: a triangle wholly below the point is never hit
          if ((t[1] < p[1] && t[4] < p[1] && t[7] < p[1]) || (t[2] < p[2] && t[5] < p[2] && t[8] < p[2])) continue;
          const e1 = [t[3] - t[0], t[4] - t[1], t[5] - t[2]], e2 = [t[6] - t[0], t[7] - t[1], t[8] - t[2]];
          const h = [D[1] * e2[2] - D[2] * e2[1], D[2] * e2[0] - D[0] * e2[2], D[0] * e2[1] - D[1] * e2[0]];
          const a = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
          if (Math.abs(a) < 1e-12) continue;
          const s = [p[0] - t[0], p[1] - t[1], p[2] - t[2]];
          const u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / a;
          if (u < 0 || u > 1) continue;
          const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]];
          const v = (D[0] * q[0] + D[1] * q[1] + D[2] * q[2]) / a;
          if (v < 0 || u + v > 1) continue;
          if ((e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / a > 0) n++;
        }
        return n % 2 === 1;
      };
      return { lo, hi, deep: (p, tol) => inside(p) && [[tol, 0, 0], [-tol, 0, 0], [0, tol, 0], [0, -tol, 0], [0, 0, tol], [0, 0, -tol]].every(o => inside([p[0] + o[0], p[1] + o[1], p[2] + o[2]])) };
    };
    // the hardware vertices deep inside the leaf or the frame (cut, near the camera): [] when nothing pierces them
    const clash = (ms, tol) => {
      const L = solidOf(ms.filter(m => m.tag === 'Полотно' && m.lod !== 'f')), F = solidOf(ms.filter(m => m.tag === 'Коробка' && m.lod !== 'f'));
      const seen = new Set(), bad = [];
      for (const m of ms.filter(m => m.hw))
        for (let i = 0; i < m.pos.length; i += 3) {
          const p = [m.pos[i], m.pos[i + 1], m.pos[i + 2]];
          const k = p.map(v => v.toFixed(2)).join();
          if (seen.has(k)) continue;
          seen.add(k);
          if (L.deep(p, tol)) bad.push(['leaf', m.tag, k]);
          else if (F.deep(p, tol)) bad.push(['frame', m.tag, k]);
        }
      return bad;
    };
    const morelli = libModel('morelli-hh');
    ok(morelli, 'the Morelli model is loaded');
    const rec = libModelInfo('morelli-hh');
    const pbox = ids => {
      const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      for (const id of ids) for (const c of morelli.parts[id]) for (let i = 0; i < c.v.length; i++) { lo[i % 3] = Math.min(lo[i % 3], c.v[i]); hi[i % 3] = Math.max(hi[i % 3], c.v[i]); }
      return [lo, hi];
    };
    // 1. which half goes where: the deeper one (110, 26) into the frame, the thinner one (105, 25,5) into the leaf
    const L_ = pbox(['plateL', 'bodyLU', 'bodyLD']), R_ = pbox(['plateR', 'bodyRU', 'bodyRD']);
    const depL = -L_[0][2], depR = -R_[0][2];
    ok(Math.abs(L_[1][1] - L_[0][1] - 110) < 0.05 && Math.abs(R_[1][1] - R_[0][1] - 105) < 0.05, 'plates 110 / 105');
    ok(Math.abs(depL - 26) < 0.05 && Math.abs(depR - 25.5) < 0.05 && depL > depR, 'bodies 26 / 25,5: the left half is the deeper one');
    const mov = new Set(rec.meta.kin.moving);
    ok(!mov.has('plateL') && !mov.has('bodyLD') && mov.has('plateR') && mov.has('bodyRD'), 'the deeper half is the fixed one (the frame)');
    ok(rec.meta.cut.filter(c => c.host === 'frame').every(c => /plateL|bodyLU/.test(c.n)) && rec.meta.cut.filter(c => c.host === 'leaf').every(c => /plateR|bodyRU/.test(c.n)) && rec.meta.cut.length === 4, 'the frame is milled for the left half, the leaf for the right one');
    const ch = defDoorCfg();
    applyDoorMode(ch, 'hidden');
    ch.lock.type = 'none';
    ch.handle.type = 'none';
    const d = mk(2500, ch);
    changed();
    // where doorHingesPut puts each part: the frame builder or the leaf one
    const putLog = [];
    const lmp = libModelPut;
    const plan0 = (() => {
      const M = doorModel(d), l = M.leaves[0];
      return { M, l, plan: XT.door.hwPlan(l, M, d.cfg, [1000]) };
    })();
    const fb = MB(), lb = MB();
    libModelPut = (b, m, ids, ...r) => {
      putLog.push([b === fb ? 'frame' : b === lb ? 'leaf' : '?', ...ids]);
      return lmp(b, m, ids, ...r);
    };
    try {
      doorHingesPut(plan0.plan, fb, lb);
    } finally {
      libModelPut = lmp;
    }
    const inB = (b, id) => putLog.some(q => q[0] === b && q.includes(id));
    ok(inB('frame', 'plateL') && inB('frame', 'bodyLD') && inB('leaf', 'plateR') && inB('leaf', 'bodyRD'), 'in the door: 110 / 26 in the frame, 105 / 25,5 in the leaf ' + JSON.stringify(putLog.map(q => q.slice(0, 3))));
    ok(['link1', 'link2', 'pinC', 'pin1R', 'pin2L'].every(id => inB('frame', id) && !inB('leaf', id)), 'closed: the links and the sliders are drawn too');
    ok(putLog.flatMap(q => q.slice(1)).sort().join() === Object.keys(morelli.parts).sort().join(), 'every part is drawn once');

    // 2. the frame under the hidden hinges: the jamb = the pocket of the frame + 3 at the least, the same in the plan (frPts) and in 3D
    const M = plan0.M;
    const jamb = M.fr.an.C[0] - (M.fr.an.B || [0, 0])[0];
    ok(HINGE_MILL.hidden.frameDepth === 27 && FRAME_FLOOR === 3, 'the pocket of the frame by the maker: 27, the floor 3');
    ok(jamb >= depL + 3 && jamb === 27 + 3, 'the jamb of the hidden frame ' + jamb + ' ≥ the body 26 + 3');
    ok(getProf('fr_hid', 'frame').an.C[0] === 13, 'the profile fr_hid itself is not changed');
    const g = d.cfg.frame.gap || 0;
    ok(M.Lx === jamb + 1 + g && M.frPts.some(p => Math.abs(p[0] - (jamb + (d.cfg.frame.gap || 0))) < 1e-9), 'the leaf stops at the thickened jamb, the plan takes the same outline: Lx ' + M.Lx);
    const fcuts = plan0.plan.frameCuts.filter(c => c.a === 0);
    const floor = Math.min(...fcuts.map(c => Math.min(c.t0, c.t1))) - g;
    ok(floor >= 3 - 0.01, 'the 3D pocket of the body leaves the floor of the jamb: ' + floor.toFixed(2));
    const cn = defDoorCfg();
    const dn = mk(4200, cn);
    ok(doorModel(dn).fr.an.C[0] === getProf(cn.frame.prof, 'frame').an.C[0], 'a frame with card hinges is not thickened');
    const cardHid = JSON.parse(JSON.stringify(ch));
    cardHid.hinges.type = 'card';
    ok(frameForHinges(getProf('fr_hid', 'frame'), cardHid).an.C[0] === 13, 'a hidden frame on other hinges keeps its 13');
    S.ents.splice(S.ents.indexOf(dn), 1);

    // 3. the scissor: exact at 0 … 180°, the gap of the closed door by the maker, no jumps
    const K = rec.meta.kin;
    const kq = a => hingeKinOf(rec, a);
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, m + ': ' + a + ' vs ' + b);
    const turnBy = (q, i, x, z) => {
      const u = x - K.c[0], v = z - K.c[1], cs = Math.cos(q.t[i]), sn = Math.sin(q.t[i]);
      return [q.c[0] + u * cs - v * sn, q.c[1] + u * sn + v * cs];
    };
    ok(K.type === 'scissor' && K.gap >= 1.6 && K.gap <= 4.6, 'the gap of the hinge within 1,6 … 4,6: ' + K.gap);
    near(Math.hypot(K.p[0], K.c[1] - K.p[1]), K.arms[0], 0.001, 'the arm axis — common axis');
    near(Math.hypot(K.s[0], K.c[1] - K.s[1]), K.arms[1], 0.001, 'the arm slider — common axis');
    let prev = null, off = 0;
    for (let a = 0; a <= 180; a += 1) {
      const q = kq(a);
      near(q.turn, ((180 - a) * Math.PI) / 180, 1e-6, a + '°: the turn of the right half');
      // link 1: its axis stands still in the left half, its slider is in the slot of the right half; link 2 — the other way round
      const p1 = turnBy(q, 0, -K.p[0], K.p[1]), s1 = turnBy(q, 0, K.s[0], K.s[1]), p2 = turnBy(q, 1, K.p[0], K.p[1]), s2 = turnBy(q, 1, -K.s[0], K.s[1]);
      near(Math.hypot(p1[0] + K.p[0], p1[1] - K.p[1]), 0, 1e-6, a + '°: the axis of link 1');
      const r2 = q.right(K.p[0], K.p[1]);
      near(Math.hypot(p2[0] - r2[0], p2[1] - r2[1]), 0, 1e-6, a + '°: the axis of link 2');
      near(s2[0], -K.s[0], 1e-6, a + '°: the slider of link 2 in its slot');
      const e = [q.right(K.s[0], 0), q.right(K.s[0], -10)];
      const d1 = Math.abs((e[1][0] - e[0][0]) * (s1[1] - e[0][1]) - (e[1][1] - e[0][1]) * (s1[0] - e[0][0])) / 10;
      off = Math.max(off, d1);
      const dep = Math.hypot(s1[0] - e[0][0], s1[1] - e[0][1]);
      ok(q.slide <= -10.5 && q.slide >= -21 && Math.abs(dep + q.slide) < 0.002, a + '°: both sliders at one depth inside the slots: ' + q.slide + ' / ' + dep);
      const now = [...q.right(18.5, 0), ...q.c, q.slide];
      if (prev) ok(now.every((v, i) => Math.abs(v - prev[i]) < 0.5), a + '°: no jump between 1° steps: ' + now.map((v, i) => (v - prev[i]).toFixed(2)));
      prev = now;
    }
    ok(off < 0.001, 'the slider of link 1 keeps to the slot of the right half: ' + off);
    const z0 = kq(0).right(18.5, 0);
    near(z0[0], -18.5, 0.002, 'closed: card against card');
    near(z0[1], K.gap, 0.002, 'closed: the gap between the cards');
    const kinAt = a => {
      d.cfg.open = a;
      changed();
      const M = doorModel(d), l = M.leaves[0];
      const plan = XT.door.hwPlan(l, M, d.cfg, [1000, 1500]);
      l.hw = plan;
      return { M, l, plan };
    };
    {
      // the seat: the cards 4 from the face of the opening side, sunk alike under the wood; the closed leaf in its place
      const { l, plan, M } = kinAt(0);
      const sh = plan.shiftAt(0);
      ok(Math.hypot(...sh) < 0.003, 'closed: the leaf stays in its place: ' + sh);
      near(plan.kin.seat.clear, 3, 1e-6, 'the gap between the leaf and the jamb');
      ok(HINGE_MILL.hidden.clear === K.gap, 'the gap of the door is the gap of the hinge');
      near(plan.kin.seat.sink, 0, 1e-6, 'the cards are not sunk');
      const pl = plan.hinges[0];
      near(l.dp - pl.P([-6.5, 0, 0], false)[1], 4, 1e-6, 'the card of the frame 4 from the face');
      near(l.dp - pl.P([6.5, 0, 0], true)[1], 4, 1e-6, 'the card of the leaf 4 from the face');
      near((pl.P([18.5, 0, 0], true)[0] - l.hs) * l.dir, 0, 1e-6, 'the card of the leaf flush with its edge');
      near((l.hs - l.dir * 3 - pl.P([-18.5, 0, 0], false)[0]) * l.dir, 0, 1e-6, 'the card of the frame flush with the jamb');
      void M;
      // a left and a right door, both halves by the scissor: every hinge of the leaf alike
      for (const hand of [0, 1]) {
        d.hand = hand;
        for (const a of [20, 90]) {
          const { l, plan } = kinAt(a);
          const q = plan.kin;
          for (const pl of plan.hinges) {
            const w = q.right(K.p[0], K.p[1]), A = pl.P([w[0], 0, w[1]], false), B = pl.P([K.p[0], 0, K.p[1]], true), C = leafRot(l, B[0], B[1], a);
            ok(Math.hypot(A[0] - C[0], A[1] - C[1]) < 1e-6, 'hand ' + hand + ', ' + a + '°: the leaf holds the axis of link 2');
            const w2 = q.right(28, -20), A2 = pl.P([w2[0], 0, w2[1]], false), B2 = pl.P([28, 0, -20], true), C2 = leafRot(l, B2[0], B2[1], a);
            ok(Math.hypot(A2[0] - C2[0], A2[1] - C2[1]) < 0.003, 'hand ' + hand + ', ' + a + '°: the leaf turns with the right half');
          }
        }
      }
      d.hand = 0;
    }

    // 4. nothing pierces: the links in the parts of the hinge (0 … 180°), the hardware in the wood, the leaf in the frame (0 … 110°)
    const parts = Object.keys(morelli.parts);
    const SOL = JSON.parse(require('fs').readFileSync(path.join(ROOT, 'tests', 'fixtures', 'morelli-hh-solids.json'), 'utf8')).parts;
    ok(parts.every(id => SOL[id]) && Object.keys(SOL).length === parts.length, 'the closed solids hold the parts of the model');
    const solTris = id => {
      const { v, t } = SOL[id], T = [];
      for (let i = 0; i < t.length; i += 3) T.push({ pos: [0, 1, 2].flatMap(k => v.slice(t[i + k] * 3, t[i + k] * 3 + 3)) });
      return T;
    };
    for (const id of parts) {
      const E = new Map(), t = SOL[id].t;
      for (let i = 0; i < t.length; i += 3) for (let k = 0; k < 3; k++) { const p = t[i + k], q = t[i + ((k + 1) % 3)], key = Math.min(p, q) + '_' + Math.max(p, q); E.set(key, (E.get(key) || 0) + 1); }
      ok([...E.values()].every(n => n === 2), 'the solid of ' + id + ' is closed');
      const b = pbox([id]), s = solidOf(solTris(id));
      ok([0, 1, 2].every(k => s.lo[k] <= b[0][k] + 0.05 && s.hi[k] >= b[1][k] - 0.05), 'the model of ' + id + ' lies in its solid');
    }
    const solid = Object.fromEntries(parts.map(id => [id, solidOf(solTris(id))]));
    const linkOf = {};
    K.links.forEach((k, i) => k.parts.forEach(id => (linkOf[id] = i)));
    const fixed = parts.filter(id => linkOf[id] == null && !mov.has(id)), moving = parts.filter(id => mov.has(id));
    ok(fixed.length === K.fixed.length && moving.length === K.moving.length, 'the lists of the halves hold the parts');
    // the points of a link: its vertices and the points of its volume (a grid of 1 mm)
    const linkPts = {};
    for (const id of ['link1', 'link2']) {
      const P = [];
      for (let j = 0; j < SOL[id].v.length; j += 3) P.push(SOL[id].v.slice(j, j + 3));
      const S0 = solid[id];
      for (let x = S0.lo[0] + 0.4; x < S0.hi[0]; x += 1) for (let y = S0.lo[1] + 0.1; y < S0.hi[1]; y += 1.5) for (let z = S0.lo[2] + 0.4; z < S0.hi[2]; z += 1) if (S0.deep([x, y, z], 0.05)) P.push([x, y, z]);
      ok(P.length > 1500, id + ': the points ' + P.length);
      linkPts[id] = P;
    }
    // a point of the left half → the drawing pose of the right half
    const back = q => {
      const o = q.right(0, 0), cs = Math.cos(q.turn), sn = Math.sin(q.turn);
      return (x, z) => [(x - o[0]) * cs + (z - o[1]) * sn, -(x - o[0]) * sn + (z - o[1]) * cs];
    };
    const linkIn = (id, a, extra) => {
      const q0 = kq(a), i = linkOf[id], q = { ...q0, t: q0.t.map((v, k) => (k === i ? v + (extra || 0) : v)) }, bk = back(q0), hit = {};
      let n = 0;
      for (const p of linkPts[id]) {
        const w = turnBy(q, i, p[0], p[2]), L = [w[0], p[1], w[1]], r = bk(w[0], w[1]), R = [r[0], p[1], r[1]];
        for (const [ids, x] of [[fixed, L], [moving, R]])
          for (const o of ids) if (!/^pin/.test(o) && solid[o].deep(x, 0.04)) (n++, (hit[o] = (hit[o] || 0) + 1));
      }
      return [n, hit];
    };
    for (let a = 0; a <= 180; a += 5)
      for (const id of ['link1', 'link2']) {
        const [n, hit] = linkIn(id, a, 0);
        ok(!n, a + '°: ' + id + ' goes through no part of the halves: ' + n + ' ' + JSON.stringify(hit));
      }
    {
      const [n, hit] = linkIn('link1', 90, 0.5);
      ok(n > 50, 'the control: a link turned 0,5 rad further is caught: ' + n + ' ' + JSON.stringify(hit));
    }
    let into = 1e9, intoAt = 0;
    for (let a = 0; a <= 110; a += 5) {
      const { l } = kinAt(a);
      const ms = build(d);
      const bad = clash(ms, 0.3);
      ok(!bad.length, a + '°: nothing pierces the leaf or the frame: ' + bad.length + ' ' + JSON.stringify(bad.slice(0, 3)));
      ok(['Звено петли', 'Ось шарнира звена'].every(t => ms.some(m => m.hw && m.tag === t)), a + '°: the links and their axes are drawn');
      const F = solidOf(ms.filter(m => m.tag === 'Коробка' && m.lod !== 'f'));
      let lf = 0;
      for (const m of ms.filter(m => m.tag === 'Полотно' && m.lod !== 'f'))
        for (let i = 0; i < m.pos.length; i += 3) if (F.deep([m.pos[i], m.pos[i + 1], m.pos[i + 2]], 0.3)) lf++;
      ok(!lf, a + '°: the leaf does not go into the frame: ' + lf);
      // the corners at the face of the opening side: the corner of the jamb in the axes of the turned leaf (the hinge edge s ≥ 0, the face d ≤ 0)
      const jamb = [l.hs - 3 * l.dir, l.dp], o = leafRot(l, l.hs, l.dp, a), sx = leafRot(l, l.hs + l.dir, l.dp, a), dx = leafRot(l, l.hs, l.dp - 1, a);
      const u = (jamb[0] - o[0]) * (sx[0] - o[0]) + (jamb[1] - o[1]) * (sx[1] - o[1]), v = (jamb[0] - o[0]) * (dx[0] - o[0]) + (jamb[1] - o[1]) * (dx[1] - o[1]);
      // the same of the corner of the leaf in the axes of the jamb: the nearest of the two is the gap between the corners
      const u2 = (jamb[0] - o[0]) * l.dir, v2 = jamb[1] - o[1];
      const gapOf = (x, y) => (x >= 0 && y >= 0 ? -Math.min(x, y) : Math.hypot(Math.min(x, 0), Math.min(y, 0)));
      const sep = Math.min(gapOf(u, v), gapOf(u2, v2));
      if (sep < into) (into = sep), (intoAt = a);
    }
    ok(into > 0.95 && into < 1.1, 'the least gap between the corners of the leaf and of the jamb: ' + into.toFixed(2) + ' at ' + intoAt + '°');
    console.log('least gap of the corners', into.toFixed(3), 'at', intoAt);
    d.cfg.open = 0;

    // 4a. lf1: the light build of a phone (meshState.lite) keeps the leaf and the frame of the hidden door — plain solids at any distance,
    // where the usual build puts its plain leaf afar (the shift of the hinge too); v59.218–v59.220 lost them near the camera
    {
      const grab = () => {
        const ms = [],
          _mg = meshGroup;
        meshGroup = m => (ms.push(...m), null); // the meshes only: the light build dedups the geometry of three.js, not in this mock
        try {
          buildDoor3(d);
        } finally {
          meshGroup = _mg;
        }
        return ms;
      };
      const box = ms => {
        const lo = [1e18, 1e18, 1e18], hi = [-1e18, -1e18, -1e18];
        for (const m of ms) for (let i = 0; i < m.pos.length; i++) (lo[i % 3] = Math.min(lo[i % 3], m.pos[i])), (hi[i % 3] = Math.max(hi[i % 3], m.pos[i]));
        return lo.concat(hi);
      };
      const lite0 = meshState.lite;
      try {
        for (const a of [0, 45, 90]) {
          d.cfg.open = a;
          changed();
          meshState.lite = false;
          const full = grab();
          meshState.lite = true;
          const lt = grab();
          for (const tag of ['Полотно', 'Коробка']) {
            const t = lt.filter(m => m.tag === tag);
            ok(t.length && t.every(m => !m.lod) && vol(t) > 1e6, `lite ${a}°: ${tag} at any distance with its volume: ` + JSON.stringify(t.map(m => m.lod || '')) + ' ' + Math.round(vol(t)));
          }
          const bf = box(full.filter(m => m.tag === 'Полотно' && m.lod === 'f')), bl = box(lt.filter(m => m.tag === 'Полотно'));
          ok(bf.every((v, i) => Math.abs(v - bl[i]) < 0.01), `lite ${a}°: the leaf where the far leaf of the usual build is: ` + JSON.stringify([bf, bl]));
        }
      } finally {
        meshState.lite = lite0;
      }
      d.cfg.open = 0;
    }

    // 5. the drawing set: the node of Morelli and the list of the millings by HINGE_MILL (the maker), not by meta.cut of the model
    changed();
    const nodes = hwNodes('door-hinge', HINGE_MILL.hidden);
    const txt = JSON.stringify(nodes);
    const fr = nodes.find(n => /коробка/.test(n.title)), lf = nodes.find(n => /полотно/.test(n.title));
    ok(fr && lf && /110/.test(fr.title) && /26/.test(fr.title) && /105/.test(lf.title) && /25,5/.test(lf.title), 'the nodes name the halves: the frame 110 / 26, the leaf 105 / 25,5');
    const dims = ns => ns.prim.filter(p => p.k === 'dim').map(p => p.val);
    for (const v of [110, 92, 78, 24, 12, 27]) ok(dims(fr).includes(v) && dims(lf).includes(v), 'the node: ' + v + ' (HINGE_MILL)');
    ok(dims(fr).includes(5) && dims(lf).includes(7), 'the plate pocket 5 in the frame, 7 in the leaf');
    // the numbers of the model that are not on the scheme of the mortise (the thickness of the cards 4,9 / 6,9) are not on the sheet
    for (const v of [4.9, 6.9, 22, 19]) ok(!dims(fr).includes(v) && !dims(lf).includes(v), 'no number of meta.cut: ' + v);
    const DD = doorDrawModel(d);
    const hl = DD.mills.find(m => m.kind === 'hinge' && m.part === 'leaf'), hf = DD.mills.find(m => m.kind === 'hinge' && m.part === 'post-h');
    ok(hl.d.steps[0].L === 110 && hl.d.steps[0].D === 7 && hl.d.steps[1].L === 78 && hl.d.steps[1].D === 27, 'the leaf milling by HINGE_MILL: 110 × 24 × 7 + 78 × 24 × 27');
    ok(hf.d.steps[0].D === 5 && hf.d.steps[1].D === 27, 'the frame milling by HINGE_MILL: 110 × 24 × 5 + 78 × 24 × 27');
    void txt;
    // the sheet of the nodes for the picture of the browser test (1321): tests/out/mh3-tz-nodes.svg
    const shN = doorSheets(DD).filter(q => /^ТЗ/.test(q.n)).find(q => /Morelli HH/.test(q.svg()));
    ok(shN, 'the sheet of the nodes of Morelli');
    const svN = shN.svg();
    ok(/картой 110 и корпусом 26/.test(svN) && /картой 105 и корпусом 25,5/.test(svN), 'the sheet names the halves: коробка / полотно');
    require('fs').mkdirSync(path.join(ROOT, 'tests', 'out'), { recursive: true });
    require('fs').writeFileSync(path.join(ROOT, 'tests', 'out', 'mh3-tz-nodes.svg'), svN);
    S.ents.length = 0;
    documentState.docVer++;
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 5).join(' | '));
  }
}, 300);
