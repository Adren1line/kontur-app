// mh3 (2026-12-14): the concealed hinge Morelli HH in a door — which half goes where, the frame under it, its links and their folding.
// The deeper half (the plate 110, the body 26, the holes A) is in the frame, the thinner one (105, 25,5, the ovals B) in the leaf (the
// instruction of the maker HH-2 and the owner); the jamb of the hidden frame is as thick as the pocket of the frame (HINGE_MILL, the
// scheme of the mortise of the maker: 27) + 3 at the least (frameForHinges), in the plan and in 3D alike; the links are drawn in an
// open door, each turned round its axis in the frame to its axis on the moving half (the four-bar of `meta.kin.links`: the lengths
// kept), from 10° on (mz5, the owner 2026-12-15: the axes of the links lie deep in the bodies — `meta.kin.showFrom`; folded, not drawn,
// below it); nothing pierces the leaf or the frame at 0 … 110°, the leaf does not go into the frame, the links go through no other part
// of the hinge at 0, 5, 10 … 110° (mz4: by the vertices and by the volume of the links against the closed solids of the parts,
// tests/fixtures/morelli-hh-solids.json — the meshes of the model itself are open, their hidden faces are not built), the four-bar does
// not jam (the angle between the links is not less than `meta.kin.minLinkAngle` at 10 … 110°), the hump of the links is 9,7; the drawing set takes the numbers of HINGE_MILL (the scheme of the maker), not the `meta.cut` of the model.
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
    ok(rec.meta.cut.filter(c => c.host === 'frame').every(c => /\((plateL|bodyL[UD])\)$/.test(c.n)) && rec.meta.cut.filter(c => c.host === 'leaf').every(c => /\((plateR|bodyR[UD])\)$/.test(c.n)), 'the frame is milled for the left half, the leaf for the right one');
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
    ok(!inB('frame', 'link1') && !inB('frame', 'link2') && !inB('leaf', 'link1'), 'closed: the links folded (not drawn)');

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

    // 3. the links by the four-bar: drawn when open, the lengths kept, their ends on the axes of the moving half, turned by the angle
    const links = rec.meta.kin.links;
    ok(links && links.length === 2 && links[0].L === 27.94 && links[1].L === 27.704, 'meta.kin.links: 27,94 and 27,704');
    // mz5: the axes lie deep in the bodies (z −3 … −10, inside the bodies 22 wide), the length of a link is the distance of its axes
    for (const lk of links) {
      ok(Math.abs(Math.hypot(lk.b[0] - lk.a[0], lk.b[2] - lk.a[2]) - lk.L) < 0.001, lk.part + ': L is the distance of its axes');
      ok(lk.a[2] <= -3 && lk.a[2] >= -10 && lk.b[2] <= -3 && lk.b[2] >= -10, lk.part + ': the axes are deep in the bodies: ' + lk.a[2] + ' / ' + lk.b[2]);
      ok(lk.a[0] > -29.5 + 2.7 && lk.a[0] < -7.5 - 2.7 && lk.b[0] > 7.5 + 2.7 && lk.b[0] < 29.5 - 2.7, lk.part + ': the eyes are inside the bodies');
    }
    const SHOW = rec.meta.kin.showFrom, GMIN = rec.meta.kin.minLinkAngle;
    ok(SHOW === 10 && GMIN >= 20, 'the links are drawn from 10°, the margin of the four-bar ' + GMIN + '°');
    // the look of the drawing is kept: the hump of the links 9,7 over the face, the pocket of the links 9,5 deep, the links 16 wide
    {
      const b1 = pbox(['link1']), b2 = pbox(['link2']), bu = pbox(['bodyLU', 'bodyRU']);
      ok(Math.abs(b1[1][2] - 9.7) < 0.01 && Math.abs(b2[1][2] - 9.7) < 0.01 && rec.meta.humpH === 9.7, 'the hump of the links 9,7: ' + b1[1][2] + ' / ' + b2[1][2]);
      ok(Math.abs(b1[1][1] - b1[0][1] - 16) < 0.01 && Math.abs(b2[1][1] - b2[0][1] - 16) < 0.01, 'the links 16 wide');
      ok(b1[0][2] > -9.5 && b2[0][2] > -9.5 && Math.abs(bu[0][2] + 14) < 0.01, 'the links lie in the pocket as it was (no deeper cavity)');
    }
    const kinAt = a => {
      d.cfg.open = a;
      changed();
      const M = doorModel(d), l = M.leaves[0];
      const plan = XT.door.hwPlan(l, M, d.cfg, [1000]);
      l.hw = plan;
      return { M, l, plan };
    };
    const turns = {};
    for (const a of [0, 45, 90]) {
      const { l, plan } = kinAt(a);
      if (!a) {
        ok(!plan.kin || !plan.kin.show, 'closed: the links are folded');
        continue;
      }
      ok(plan.kin && plan.kin.show, a + '°: the links are drawn');
      const k = plan.kin.per[0], pl = plan.hinges[0];
      links.forEach((lk, i) => {
        const len = Math.hypot(k.E[i][0] - k.A[i][0], k.E[i][1] - k.A[i][1]);
        ok(Math.abs(len - lk.L) < 0.01, a + '°: the link ' + lk.part + ' keeps its length: ' + len.toFixed(3));
        const pin = leafRot(l, ...pl.P(lk.b, true).slice(0, 2), a);
        ok(Math.hypot(pin[0] - k.E[i][0], pin[1] - k.E[i][1]) < 0.01, a + '°: the end of ' + lk.part + ' is on its axis in the leaf');
        turns[a + lk.part] = Math.atan2(k.E[i][1] - k.A[i][1], k.E[i][0] - k.A[i][0]) - Math.atan2(k.R[i][1] - k.A[i][1], k.R[i][0] - k.A[i][0]);
      });
    }
    for (const lk of links) ok(Math.abs(turns['45' + lk.part] - turns['90' + lk.part]) > 0.1, lk.part + ' turns with the leaf: ' + (turns['45' + lk.part] * 57.3).toFixed(1) + '° / ' + (turns['90' + lk.part] * 57.3).toFixed(1) + '°');
    // the drawn links: the mesh of 90° holds the link vertices where the four-bar puts them
    {
      const { plan } = kinAt(90);
      const f2 = MB(), l2 = MB(), log2 = [];
      libModelPut = (b, m, ids, ...r) => {
        log2.push([b === f2 ? 'frame' : 'leaf', ...ids]);
        return lmp(b, m, ids, ...r);
      };
      try {
        doorHingesPut(plan, f2, l2);
      } finally {
        libModelPut = lmp;
      }
      ok(log2.filter(q => q[0] === 'frame' && (q.includes('link1') || q.includes('link2'))).length === 2, '90°: both links into the frame builder (one hinge)');
      ok(log2.some(q => q[0] === 'leaf' && q.includes('pin1R')) && log2.some(q => q[0] === 'frame' && q.includes('pin2L')), '90°: their axes drawn');
    }

    // 4. nothing pierces: the hardware in the leaf or the frame, the links in the other parts of the hinge, the leaf in the frame
    const partTris = (ids, f) => {
      const T = [];
      for (const id of ids) for (const c of morelli.parts[id]) for (let t = 0; t < c.i.length; t += 3) {
        const a = f(c.v.slice(c.i[t] * 3, c.i[t] * 3 + 3)), b = f(c.v.slice(c.i[t + 1] * 3, c.i[t + 1] * 3 + 3)), e = f(c.v.slice(c.i[t + 2] * 3, c.i[t + 2] * 3 + 3));
        T.push({ pos: [...a, ...b, ...e] });
      }
      return T;
    };
    const parts = Object.keys(morelli.parts);
    // the closed solids of the parts (all the faces; the model keeps only the visible ones): written with the model by install_morelli.py
    const SOL = JSON.parse(require('fs').readFileSync(path.join(ROOT, 'tests', 'fixtures', 'morelli-hh-solids.json'), 'utf8')).parts;
    const solTris = (id, f) => {
      const { v, t } = SOL[id], T = [];
      for (let i = 0; i < t.length; i += 3) T.push({ pos: [0, 1, 2].flatMap(k => f(v.slice(t[i + k] * 3, t[i + k] * 3 + 3))) });
      return T;
    };
    ok(parts.every(id => SOL[id]) && Object.keys(SOL).length === parts.length, 'the closed solids hold the parts of the model');
    for (const id of parts) {
      // the solids are the model: the same box of every part, each edge shared by two triangles
      const b = pbox([id]), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      for (let i = 0; i < SOL[id].v.length; i++) { lo[i % 3] = Math.min(lo[i % 3], SOL[id].v[i]); hi[i % 3] = Math.max(hi[i % 3], SOL[id].v[i]); }
      // the stems of the bolts are in the solids only (hidden in the model): the box may go deeper along z
      const stem = /^bolt[LED]/.test(id);
      ok([0, 1, 2].every(k => (stem && k === 2 ? lo[k] <= b[0][k] + 0.05 : Math.abs(lo[k] - b[0][k]) < 0.05) && Math.abs(hi[k] - b[1][k]) < 0.05), 'the solid of ' + id + ' has the box of the part: ' + JSON.stringify([lo, hi, b]));
    }
    const linkIdsAll = links.map(q => q.part);
    for (const id of linkIdsAll) {
      const E = new Map(), t = SOL[id].t;
      for (let i = 0; i < t.length; i += 3) for (let k = 0; k < 3; k++) { const p = t[i + k], q = t[i + ((k + 1) % 3)], key = Math.min(p, q) + '_' + Math.max(p, q); E.set(key, (E.get(key) || 0) + 1); }
      ok([...E.values()].every(n => n === 2), 'the solid of ' + id + ' is closed');
    }
    // the points of a link: its vertices (the model and the solid) and the points of its volume (a grid of 0,8 mm inside the closed solid)
    const linkPts = {};
    for (const id of linkIdsAll) {
      const P = [];
      for (const c of morelli.parts[id]) for (let j = 0; j < c.v.length; j += 3) P.push(Array.from(c.v.slice(j, j + 3)));
      const nv = P.length;
      const S0 = solidOf(solTris(id, p => p));
      for (let x = S0.lo[0] + 0.4; x < S0.hi[0]; x += 0.8) for (let y = S0.lo[1] + 0.4; y < S0.hi[1]; y += 0.8) for (let z = S0.lo[2] + 0.4; z < S0.hi[2]; z += 0.8) if (S0.deep([x, y, z], 0.05)) P.push([x, y, z]);
      ok(nv > 100 && P.length - nv > 2000, id + ': the vertices and the points of the volume: ' + nv + ' + ' + (P.length - nv));
      linkPts[id] = P;
    }
    // how many points of a link (turned by `extra` more, for the control) lie deeper than 0,05 mm in the solids of the other parts
    const linkIn = (a, l, plan, lk, i, extra) => {
      const pl = plan.hinges[0], k = plan.kin.per[0];
      const fixP = p => pl.P(p, false);
      const movP = p => {
        const q = pl.P(p, true);
        const r = leafRot(l, q[0], q[1], a);
        return [r[0], r[1], q[2]];
      };
      const A = k.A[i], r = Math.atan2(k.R[i][1] - A[1], k.R[i][0] - A[0]), e = Math.atan2(k.E[i][1] - A[1], k.E[i][0] - A[0]) + (extra || 0);
      const cs = Math.cos(e - r), sn = Math.sin(e - r);
      const linkP = p => {
        const q = pl.P(p, false), u = q[0] - A[0], v = q[1] - A[1];
        return [A[0] + u * cs - v * sn, A[1] + u * sn + v * cs, q[2]];
      };
      const others = parts.filter(id => id !== lk.part && !lk.pins.includes(id) && !linkIdsAll.includes(id));
      const sol = others.map(id => [id, solidOf(solTris(id, mov.has(id) ? movP : fixP))]);
      const hit = {};
      let n = 0;
      for (const p0 of linkPts[lk.part]) {
        const p = linkP(p0);
        for (const [id, s] of sol) if (s.deep(p, 0.05)) { n++; hit[id] = (hit[id] || 0) + 1; }
      }
      return [n, hit];
    };
    let gMin = 1e9, gAt = 0;
    for (let a = 0; a <= 110; a += 5) {
      const { l, plan } = kinAt(a);
      const ms = build(d);
      const bad = clash(ms, 0.3);
      ok(!bad.length, a + '°: nothing pierces the leaf or the frame: ' + bad.length + ' ' + JSON.stringify(bad.slice(0, 3)));
      // the leaf in the frame
      const F = solidOf(ms.filter(m => m.tag === 'Коробка' && m.lod !== 'f'));
      let lf = 0;
      for (const m of ms.filter(m => m.tag === 'Полотно' && m.lod !== 'f'))
        for (let i = 0; i < m.pos.length; i += 3) if (F.deep([m.pos[i], m.pos[i + 1], m.pos[i + 2]], 0.3)) lf++;
      ok(!lf, a + '°: the leaf does not go into the frame: ' + lf);
      ok(a < SHOW || (plan.kin && plan.kin.show), a + '°: the links are drawn');
      if (a < SHOW) {
        // folded: the links and their axes are not in the door at all — nothing of them can go through the bodies or the plates
        ok(!plan.kin || !plan.kin.show, a + '°: the links are folded (not drawn)');
        ok(!ms.some(m => m.hw && /Звено петли|Ось шарнира звена/.test(m.tag)), a + '°: no mesh of a link or of its axis in the door');
        continue;
      }
      // the drawn links: no vertex and no point of the volume in the bodies, the plates, the blocks, the bolts or the axes of the other link
      links.forEach((lk, i) => {
        const [n, hit] = linkIn(a, l, plan, lk, i, 0);
        ok(!n, a + '°: ' + lk.part + ' goes through no other part of the hinge: ' + n + ' ' + JSON.stringify(hit));
      });
      ok(ms.some(m => m.hw && /Звено петли/.test(m.tag)), a + '°: the meshes of the links are in the door');
      // the margin of the four-bar: the angle between the lines of the links (parallel links — the dead point of a leaf-driven four-bar)
      const k = plan.kin.per[0];
      const u = [0, 1].map(i => [k.E[i][0] - k.A[i][0], k.E[i][1] - k.A[i][1]]);
      const g = (Math.asin(Math.min(1, Math.abs(u[0][0] * u[1][1] - u[0][1] * u[1][0]) / (links[0].L * links[1].L))) * 180) / Math.PI;
      if (g < gMin) (gMin = g), (gAt = a);
      ok(g >= GMIN, a + '°: the four-bar is far from jamming: the links ' + g.toFixed(1) + '° apart (not less than ' + GMIN + '°)');
      if (a === 10) {
        // the shift of the leaf where the links appear: along the wall from the hinge jamb and across it
        const T = plan.kin.shift;
        ok(Math.abs(T[0] - 16.43) < 0.05 && Math.abs(T[1] + 0.7) < 0.05, '10°: the shift of the leaf 16,43 / −0,70: ' + T.map(v => v.toFixed(2)));
      }
      // the leaf goes no further out of the wall and along it than before mz5 (13,05 and 20,45)
      ok(plan.kin.shift[1] <= 1.3 && plan.kin.shift[0] <= 16.5, a + '°: the shift of the leaf is within its limits: ' + plan.kin.shift.map(v => v.toFixed(2)));
    }
    ok(gMin >= GMIN && gMin < GMIN + 0.2, 'the least angle between the links ' + gMin.toFixed(2) + '° at ' + gAt + '° is the margin of the data');
    {
      // the threshold itself: 9,9° — folded, 10° — drawn; a model without `showFrom` keeps 30°
      ok(!kinAt(9.9).plan.kin.show && kinAt(10).plan.kin.show, 'the links appear at 10°');
      const sf = rec.meta.kin.showFrom;
      delete rec.meta.kin.showFrom;
      try {
        ok(!kinAt(29).plan.kin.show && kinAt(30).plan.kin.show, 'a model without showFrom: from 30°');
      } finally {
        rec.meta.kin.showFrom = sf;
      }
    }
    {
      // the control of the check itself: a link turned 3 rad further (back into its own half) goes through the bodies and is caught
      const { l, plan } = kinAt(90);
      const [n, hit] = linkIn(90, l, plan, links[0], 0, 3);
      ok(n > 500 && hit.bodyLU > 100 && hit.bodyLD > 100, 'the control: a link turned into the body is caught: ' + n + ' ' + JSON.stringify(hit));
    }
    d.cfg.open = 0;

    // 4a. lf1: the light build of a phone (meshState.lite) keeps the leaf and the frame of the hidden door — plain solids at any distance,
    // where the usual build puts its plain leaf afar (the shift of the four-bar too); v59.218–v59.220 lost them near the camera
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
    // the numbers of meta.cut that are not on the drawing of the maker (the steps of the bodies 22 / 19, 14, 3,7, 103, 99) are not on the sheet
    for (const v of [22, 19, 14, 3.7, 103, 99, 108, 104]) ok(!dims(fr).includes(v) && !dims(lf).includes(v), 'no number of meta.cut: ' + v);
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
