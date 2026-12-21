// dm1 (2026-12-14): the hardware models of an interior door in 3D (docs/MODELS.md «Дверная фурнитура», door-models.js): chosen from the library
// by `use: door-interior` and the key of the choice (`meta.door.key`), placed by `meta.door`, milled out of the leaf and the frame by `meta.cut`
// (MB.cuts → core/csg.js, the cut solid near the camera, the plain one from afar), the moving parts turning with the leaf; no part pierces the
// leaf or the frame closed and open 90°; the cylinder by the leaf thickness; a new model of a type is a new choice; the entry door untouched.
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
    const hwTags = ms => new Set(ms.filter(m => m.hw).map(m => m.tag));

    // 1. the choice: the models of the library by the key of the door
    const c0 = defDoorCfg();
    let pk = doorHwPick(c0);
    ok(pk.hinge && pk.hinge.id === 'punto-100x70x25', 'card hinge model: ' + (pk.hinge && pk.hinge.id));
    ok(pk.lock && pk.lock.id === 'lockmag-196-e50', 'magnetic lock of the backset 50: ' + (pk.lock && pk.lock.id));
    ok(!pk.cyl, 'no cylinder for a magnetic lock');
    const cc = defDoorCfg();
    cc.lock.type = 'cyl';
    pk = doorHwPick(cc);
    ok(pk.lock.id === 'lockcyl-85-196' && pk.cyl.id === 'cyl-euro-60-30x30', 'leaf 40: lock under a cylinder, cylinder 60: ' + pk.cyl.id);
    cc.leaf.th = 60;
    ok(doorHwPick(cc).cyl.id === 'cyl-euro-70-35x35', 'leaf 60: cylinder 70 (shortest whose range holds the leaf)');
    cc.leaf.th = 75;
    ok(doorHwPick(cc).cyl.id === 'cyl-euro-80-40x40', 'leaf 75: the nearest cylinder 80');
    const ch = defDoorCfg();
    applyDoorMode(ch, 'hidden');
    ok(doorHwPick(ch).hinge.id === 'morelli-hh', 'hidden hinge model');

    // 2. a normal door, card hinges, magnetic lock: the models in 3D, the parametric graphics gone, the mortises cut
    const d1 = mk(1000, defDoorCfg());
    changed();
    let ms = build(d1);
    const tg = hwTags(ms);
    ok(tg.has('Петля карточная PUNTO 100×70×2,5 (4 подшипника)') || [...tg].some(t => /PUNTO/.test(t)), 'PUNTO in 3D: ' + [...tg].join(' / '));
    ok(!ms.some(m => m.tag === 'Замок (корпус)' && !m.hw), 'the parametric lock body is replaced by the model');
    ok(!ms.some(m => m.tag === 'Ответная планка' && !m.hw), 'the parametric strike is replaced by the model');
    ok(ms.some(m => m.tag === 'Полотно' && m.lod === 'n') && ms.some(m => m.tag === 'Полотно' && m.lod === 'f'), 'cut leaf near, plain leaf afar');
    const v1 = cutVol(ms, 'Полотно');
    // the pockets of the leaf: 2 cards 31,5 × 100 × 4,5 and the lock (faceplate 196 × 18 × 3, pocket 16 × 150 × 78 minus the faceplate part, two holes Ø18)
    ok(v1 > 2 * 31.5 * 100 * 4.5 + 16 * 150 * 75, 'leaf milled for the hinges and the lock: ' + Math.round(v1));
    ok(cutVol(ms, 'Коробка') > 2 * 31.5 * 100 * 2, 'frame milled for the hinges and the strike: ' + Math.round(cutVol(ms, 'Коробка')));
    let bad = clash(ms, 0.3);
    ok(!bad.length, 'closed card door: nothing pierces the leaf or the frame: ' + bad.length + ' ' + JSON.stringify(bad.slice(0, 3)));
    // the tongue of the magnetic lock is out when the door is closed and in the case when it is open (`meta.door.slide`)
    const ctr = (ms, re) => {
      const c = [0, 0, 0];
      let n = 0;
      for (const m of ms.filter(x => x.hw && re.test(x.tag || '')))
        for (let i = 0; i < m.pos.length; i += 3, n++) for (let k = 0; k < 3; k++) c[k] += m.pos[i + k];
      return c.map(v => v / Math.max(1, n));
    };
    const gap = ms => {
      const a = ctr(ms, /^Язычок магнитный/), b = ctr(ms, /^Замок магнитный/);
      return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    };
    const g0 = gap(ms);
    d1.cfg.open = 90;
    changed();
    ms = build(d1);
    ok(Math.abs(g0 - gap(ms) - 10.5) < 1.5, 'the tongue goes 10,5 into the case when the door is open: ' + (g0 - gap(ms)).toFixed(2));
    bad = clash(ms, 0.3);
    ok(!bad.length, 'card door open 90°: nothing pierces: ' + bad.length + ' ' + JSON.stringify(bad.slice(0, 3)));

    // 3. hidden door: the leaf loses exactly the stepped pockets of the right halves of the Morelli hinges (± 1 %)
    const c2 = defDoorCfg();
    applyDoorMode(c2, 'hidden');
    c2.lock.type = 'none';
    c2.handle.type = 'none';
    const d2 = mk(2500, c2);
    changed();
    ms = build(d2);
    // the oval card 24 × 105 × 6,9 flush with the edge and the body 24 × 78 down to 25,5 under the card face
    const oval = L => 24 * (L - 24) + Math.PI * 144;
    const VR = oval(105) * 6.9 + oval(78) * (25.5 - 6.9);
    const v2 = cutVol(ms, 'Полотно');
    ok(Math.abs(v2 - 3 * VR) <= 0.01 * 3 * VR, 'leaf volume less by the pockets: ' + Math.round(v2) + ' vs ' + Math.round(3 * VR));
    bad = clash(ms, 0.3);
    ok(!bad.length, 'closed hidden door: nothing pierces: ' + bad.length + ' ' + JSON.stringify(bad.slice(0, 3)));
    // the check sees a clash: the same door with no mortises in the leaf
    const hp0 = XT.door.hwPlan;
    XT.door.hwPlan = (...a) => {
      const pl = hp0(...a);
      if (pl) pl.leafCuts = [];
      return pl;
    };
    try {
      ok(clash(build(d2), 0.3).length > 100, 'without the mortises the hinges pierce the leaf');
    } finally {
      XT.door.hwPlan = hp0;
    }
    // the moving halves turn with the leaf: open 90° the right card stands across the left one
    d2.cfg.open = 90;
    changed();
    const ms90 = build(d2);
    bad = clash(ms90, 0.3);
    ok(!bad.length, 'hidden door open 90°: nothing pierces: ' + bad.length + ' ' + JSON.stringify(bad.slice(0, 3)));
    const box = (ms, f) => {
      const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      for (const m of ms.filter(f)) for (let i = 0; i < m.pos.length; i++) { lo[i % 3] = Math.min(lo[i % 3], m.pos[i]); hi[i % 3] = Math.max(hi[i % 3], m.pos[i]); }
      return [lo, hi];
    };
    const hb0 = box(ms, m => m.hw), hb90 = box(ms90, m => m.hw);
    ok(hb90[1][1] - hb90[0][1] > hb0[1][1] - hb0[0][1] + 15, 'open 90°: the hinge parts reach across the wall (turned with the leaf)');

    // 3a. the mortises follow the outline of the item (the owner, 2026-12-14: «скругления при вычитании превращаются в прямоугольные углы»):
    // the oval card of Morelli (R12) in the leaf and the frame, the faceplate of the lock (R9) in the leaf edge, the strike (R11) in the frame —
    // the walls of the cut solids (local coordinates of the door) have vertices on the arc (R ± 0,2) and none at the corner of the box of the outline
    const arcs = (ms, ctr, r, corner, sIn) => {
      let on = 0,
        cor = 0;
      // the walls of the mortises (the darker group of the cut solid: the faces of the body are white here); a face of the body is split by
      // the planes of the cuts anywhere, its vertices say nothing about the shape of the mortise
      for (const m of ms.filter(m => m.lod !== 'f' && m.color[0] < 0.9))
        for (let i = 0; i < m.pos.length; i += 3) {
          const p = [m.pos[i], m.pos[i + 1], m.pos[i + 2]];
          if (!sIn(p[0])) continue;
          if (Math.abs(Math.hypot(p[1] - ctr[1], p[2] - ctr[2]) - r) <= 0.2) on++;
          if (Math.hypot(p[1] - corner[1], p[2] - corner[2]) < 0.5) cor++;
        }
      return [on, cor];
    };
    const local = (d, put) => {
      const M = doorModel(d),
        l = M.leaves[0],
        pl = XT.door.hwPlan(l, M, d.cfg, [1000]);
      const lb = MB(),
        fb = MB();
      lb.cuts(pl.leafCuts);
      leafBody(lb, l, M, d.cfg, '#ffffff');
      fb.cuts(pl.frameCuts);
      fb.solid(() => sweepProfile(fb, M.frPts, '#ffffff', [P(0, 0), P(0, M.H), P(M.W, M.H), P(M.W, 0)], y => M.Dm(y)));
      return { M, l, pl, leaf: lb.meshes(), frame: fb.meshes() };
    };
    {
      d2.cfg.open = 0;
      const { l, pl, leaf, frame } = local(d2);
      const h = pl.hinges[0],
        hs = l.hs;
      let [on, cor] = arcs(leaf, h.P([18.5, 40.5, 0], true), 12, h.P([30.5, 52.5, 0], true), s => s >= hs - 0.1 && s <= hs + 3.8);
      ok(on >= 12 && !cor, 'Morelli card pocket in the leaf: on the arc R12 ' + on + ', at the corner ' + cor);
      [on, cor] = arcs(frame, h.P([-18.5, 43, 0], false), 12, h.P([-30.5, 55, 0], false), s => s <= hs + 0.1 && s >= hs - 3.8);
      ok(on >= 12 && !cor, 'Morelli card pocket in the frame: on the arc R12 ' + on + ', at the corner ' + cor);
      // the check sees the old box mortise (the box of the outline): the corner is there, the arc is not
      const bb = pl.leafCuts.map(c => {
        if (!c.poly) return c;
        const u = c.poly.map(q => q[0]), v = c.poly.map(q => q[1]), lo = [0, 0, 0], hi = [0, 0, 0], ib = (c.a + 1) % 3, ic = (c.a + 2) % 3;
        lo[c.a] = Math.min(c.t0, c.t1); hi[c.a] = Math.max(c.t0, c.t1);
        lo[ib] = Math.min(...u); hi[ib] = Math.max(...u); lo[ic] = Math.min(...v); hi[ic] = Math.max(...v);
        return { box: [...lo, ...hi] };
      });
      const bm = MB();
      bm.cuts(bb);
      leafBody(bm, l, doorModel(d2), d2.cfg, '#ffffff');
      [on, cor] = arcs(bm.meshes(), h.P([18.5, 40.5, 0], true), 12, h.P([30.5, 52.5, 0], true), s => s >= hs - 0.1 && s <= hs + 3.8);
      ok(cor > 0 && on < 12, 'a box mortise is seen as one: at the corner ' + cor + ', on the arc ' + on);
    }
    {
      d1.cfg.hinges.model = '';
      const { l, pl, leaf, frame } = local(d1);
      const L = pl.lock.pl,
        free = l.dir > 0 ? l.sb : l.sa;
      let [on, cor] = arcs(leaf, L.P([0, 0, 89]), 9, L.P([0, 9, 98]), s => Math.abs(s - free) <= 3.2);
      ok(on >= 12 && !cor, 'faceplate mortise R9 in the leaf edge: on the arc ' + on + ', at the corner ' + cor);
      [on, cor] = arcs(frame, L.P([0, 0, 30]), 11, L.P([0, 11, 41]), s => Math.abs(s - free) <= 2);
      ok(on >= 12 && !cor, 'strike mortise R11 in the frame: on the arc ' + on + ', at the corner ' + cor);
    }

    // 4. lock under a cylinder: the cylinder by the leaf thickness, its profile hole through the leaf
    for (const [th, L] of [[40, 60], [60, 70]]) {
      const c3 = defDoorCfg();
      c3.lock.type = 'cyl';
      c3.leaf.th = th;
      const d3 = mk(4000, c3);
      changed();
      const m3 = build(d3);
      const cyl = box(m3, m => m.hw && /Цилиндр|цилиндр|Вертушка|вертушка|ключ/i.test(m.tag || ''));
      ok(cyl[0][0] < 1e8, 'cylinder in 3D, leaf ' + th);
      const span = cyl[1][1] - cyl[0][1];
      ok(span > L - 1 && span < L + 30, 'cylinder ' + L + ' across a leaf ' + th + ': ' + span.toFixed(1));
      bad = clash(m3, 0.5);
      ok(!bad.length, 'cylinder lock, leaf ' + th + ': nothing pierces: ' + bad.length + ' ' + JSON.stringify(bad.slice(0, 3)));
      S.ents.splice(S.ents.indexOf(d3), 1);
      documentState.docVer++;
    }

    // 5. a new model of the same type is a new choice with no change of the code
    const rec = JSON.parse(JSON.stringify(libModelInfo('punto-100x70x25')));
    rec.id = 'test-hinge-card';
    rec.name = 'Петля карточная тестовая';
    rec.def = false;
    LIBMODELS.push(rec);
    libModelInject('test-hinge-card', libModel('punto-100x70x25'));
    ok(doorModelsOf('doorhinge', 'card').some(m => m.id === 'test-hinge-card'), 'the new model is in the choice');
    ok(/test-hinge-card/.test(doorPanel(d1)), 'the new model is an option of the door panel');
    d1.cfg.hinges.model = 'test-hinge-card';
    ok(doorHwPick(d1.cfg).hinge.id === 'test-hinge-card', 'the chosen model is placed');
    d1.cfg.open = 0;
    changed();
    ok(hwTags(build(d1)).size > 0, 'the new model is drawn');
    LIBMODELS.splice(LIBMODELS.indexOf(rec), 1);

    // 6. the entry door is not touched
    const ce = defDoorCfg();
    applyDoorMode(ce, 'entry');
    const de = mk(5200, ce);
    changed();
    const pe = doorHwPick(ce);
    ok(!pe.hinge && !pe.lock && !pe.cyl, 'no models for the entry door');
    const me = build(de);
    ok(!me.some(m => m.hw && /PUNTO|Morelli|магнитн|цилиндр/i.test(m.tag || '')) && !me.some(m => m.lod === 'f' && m.tag === 'Полотно'), 'entry door without models and cuts');

    // 7. lf1: the light build of a phone (meshState.lite) builds no near-only part — the leaf and the frame are the plain solids at any
    // distance (a far-only stand-in with nothing near left the leaf out of the 3D of a phone, v59.218–v59.220)
    const lite0 = meshState.lite;
    try {
      meshState.lite = true;
      const dh = mk(3000, ch);
      for (const [nm, d] of [['card', d1], ['hidden', dh]])
        for (const a of [0, 90]) {
          d.cfg.open = a;
          changed();
          // the meshes only (the light build dedups the geometry of three.js, not in this mock)
          const ml = [],
            _mg = meshGroup;
          meshGroup = ms => (ml.push(...ms), null);
          try {
            buildDoor3(d);
          } finally {
            meshGroup = _mg;
          }
          for (const tag of ['Полотно', 'Коробка']) {
            const t = ml.filter(m => m.tag === tag);
            ok(t.length && t.every(m => !m.lod), `lite ${nm} ${a}°: ${tag} drawn at any distance: ` + JSON.stringify(t.map(m => m.lod || '')));
            ok(vol(t) > 1e6, `lite ${nm} ${a}°: ${tag} has its volume: ` + Math.round(vol(t)));
          }
        }
    } finally {
      meshState.lite = lite0;
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 5).join(' | '));
  }
}, 300);
