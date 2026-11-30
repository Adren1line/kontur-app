// Contact of a profile with the wall and with the ceiling / floor, measured on the real 3D mesh of the trim (XT.trim.build3 → sweepProfile):
// for every section (all built-in ones and all Evroplast ones) and every way of putting it (the room in one click, the tool by points counter-clockwise
// and clockwise, the tool along a wall on both sides of the wall, a chain of walls, an arc wall, a rotated and a mirrored room, inside and outside corners)
// the cross-section of the mesh at the end of the path (perpendicular to the path) is taken in the true frame: dx — from the finished face of the wall
// into the room, dy — from the ceiling down (cornices) or from the floor up (plinths) — and compared with the section of the library (x = 0 — the wall,
// y = 0 — the ceiling / floor): every point must match within 0.6 mm (no gap, no penetration into the wall or the ceiling, no mirroring, no turn).
// Moldings of Evroplast (zone «wall», 1.51.xxx: x = 0 — the back on the wall, the body into the room, y — along the wall up) are checked the same way: as a trim of the kind
// «Молдинг настенный» and in the command МОЛДИНГ — a rail and frames on both sides of a straight and of an arc wall (the back on the face within 0.6 mm, the body into the room, not mirrored, the top up).
// With -- verbose in the environment KONTUR_CONTACT=1 the table of the failures is printed.
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    sceneState.raw = true;
    const TOL = 0.6;
    const th = 200,
      H = 2700;
    S.ceil = H;
    const rotP = (p, a) => [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a)];
    const area2 = C =>
      C.reduce((s, a, i) => s + (a[0] * C[(i + 1) % C.length][1] - C[(i + 1) % C.length][0] * a[1]), 0);
    /** Room faces: the centre line polygon C (walls of thickness th) → the inner faces [{a, b, u, n (into the room), L}]. */
    const innerFaces = C => {
      const ar = area2(C) > 0 ? 1 : -1;
      const ls = C.map((a, i) => {
        const b = C[(i + 1) % C.length];
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
        const n = [-u[1] * ar, u[0] * ar];
        return { p: [a[0] + (n[0] * th) / 2, a[1] + (n[1] * th) / 2], u, n };
      });
      const V = ls.map((l, i) => {
        const m = ls[(i - 1 + ls.length) % ls.length];
        const d = m.u[0] * l.u[1] - m.u[1] * l.u[0];
        const t = ((l.p[0] - m.p[0]) * l.u[1] - (l.p[1] - m.p[1]) * l.u[0]) / d;
        return [m.p[0] + m.u[0] * t, m.p[1] + m.u[1] * t];
      });
      return V.map((a, i) => {
        const b = V[(i + 1) % V.length];
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        return { a, b, u: [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n: ls[i].n, L, k: 'line' };
      });
    };
    const makeWalls = C => {
      const ws = [];
      for (let i = 0; i < C.length; i++) {
        const a = C[i],
          b = C[(i + 1) % C.length];
        ws.push(addEnt({ type: 'wall', th, h: H, z: 0, a: P(a[0], a[1]), b: P(b[0], b[1]), layer: 'Стены' }));
      }
      changed();
      return ws;
    };
    /** The face of a wall on a side (sd = ±1, towards the left normal): a line or an arc, with dx — distance from the face into the free space. */
    const wallFace = (w, sd) => {
      const A = arcOf(w);
      if (A) {
        const g = sd * A.dir;
        const rf = A.R - (g * th) / 2;
        return { k: 'arc', C: A.C, rf, g };
      }
      const L = dist(w.a, w.b);
      const u = [(w.b.x - w.a.x) / L, (w.b.y - w.a.y) / L];
      const n = [-u[1] * sd, u[0] * sd];
      const a = [w.a.x + (n[0] * th) / 2, w.a.y + (n[1] * th) / 2];
      return { k: 'line', a, b: [w.b.x + (n[0] * th) / 2, w.b.y + (n[1] * th) / 2], u: [u[0], u[1]], n, L };
    };
    const dxOf = (F, v) =>
      F.k === 'arc'
        ? F.g * (F.rf - Math.hypot(v[0] - F.C.x, v[1] - F.C.y))
        : (v[0] - F.a[0]) * F.n[0] + (v[1] - F.a[1]) * F.n[1];
    /** Section of the mesh in a plane perpendicular to the path at its point q (tangent u): the set of [dx, dy]. */
    const slice = (e, F, q, u) => {
      const g = XT.trim.build3(e);
      const out = [];
      const seen = new Set();
      for (const m of g.raw) {
        if (m.lod === 'n') continue;
        const p = m.pos;
        for (let i = 0; i < p.length; i += 3) {
          const v = [p[i], p[i + 1]];
          if (Math.abs((v[0] - q.x) * u[0] + (v[1] - q.y) * u[1]) > 0.4 || Math.hypot(v[0] - q.x, v[1] - q.y) > 450)
            continue;
          const dx = dxOf(F, v);
          const dy = e.zone === 'ceil' ? e.z - p[i + 2] : p[i + 2] - e.z;
          const key = Math.round(dx * 5) + '|' + Math.round(dy * 5);
          if (seen.has(key)) continue;
          seen.add(key);
          out.push([dx, dy]);
        }
      }
      return out;
    };
    const expected = e => {
      const pr = getProf(e.prof, 'trim');
      const W0 = (pr.an && pr.an.W) || [0, 0];
      let pts = pr.pts.map(([x, y]) => [x - W0[0], y - W0[1]]);
      for (const pt of pr.parts || []) pts = pts.concat(pt.pts.map(([x, y]) => [x - W0[0], y - W0[1]]));
      return pts;
    };
    const near = (a, b) => Math.abs(a[0] - b[0]) <= TOL && Math.abs(a[1] - b[1]) <= TOL;
    const same = (A, B) => A.every(a => B.some(b => near(a, b))) && B.every(b => A.some(a => near(a, b)));
    const bb = A => [
      Math.min(...A.map(p => p[0])),
      Math.min(...A.map(p => p[1])),
      Math.max(...A.map(p => p[0])),
      Math.max(...A.map(p => p[1]))
    ];
    /** Verdict for a measured section against the expected one: '' when equal, else the reason. */
    const verdict = (M, X) => {
      if (!M.length) return 'нет сечения в плоскости';
      if (same(M, X)) return '';
      const bm = bb(M),
        bx = bb(X);
      const sh = [bm[0] - bx[0], bm[1] - bx[1]];
      const shifted = X.map(p => [p[0] + sh[0], p[1] + sh[1]]);
      const mir = X.map(p => [bx[0] + bx[2] - p[0] + sh[0], p[1] + sh[1]]);
      const flip = X.map(p => [p[0] + sh[0], bx[1] + bx[3] - p[1] + sh[1]]);
      const rot = X.map(p => [bx[0] + bx[2] - p[0] + sh[0], bx[1] + bx[3] - p[1] + sh[1]]);
      const parts = [];
      if (same(M, shifted)) parts.push('сдвиг');
      else if (same(M, mir)) parts.push('зеркало по X');
      else if (same(M, flip)) parts.push('перевёрнуто по Y');
      else if (same(M, rot)) parts.push('развёрнуто на 180°');
      else parts.push('форма не совпала');
      parts.push(`dx ${sh[0].toFixed(1)} dy ${sh[1].toFixed(1)}`);
      return parts.join(', ');
    };
    // all sections: [id, kind, zone]
    const KIND_OF = {
      tr_plinth: 'plinth',
      tr_hplinth: 'hplinth',
      tr_shadowF: 'shadowF',
      tr_shadowC: 'shadowC',
      tr_cornice: 'cornice',
      tr_curtain: 'curtain',
      tr_led: 'led',
      tr_ledR: 'ledR',
      tr_molding: 'molding'
    };
    const SECT = [
      ...trimProfiles().map(p => [p.id, KIND_OF[p.id], TRIMK[KIND_OF[p.id]].zone]),
      ...EVR_PROFILES.map(p => [
        p.id,
        p.zone === 'floor' ? 'plinth' : p.zone === 'wall' ? 'molding' : 'cornice',
        p.zone
      ])
    ];
    ok(SECT.length === 171, 'sections: ' + SECT.length);
    ok(EVR_PROFILES.filter(p => p.zone === 'wall').length === 62, 'the moldings in the library');
    const apply = (e, [prof, kind, zone]) => {
      e.prof = prof;
      e.kind = kind;
      e.zone = zone;
      e.z = zone === 'ceil' ? S.ceil : zone === 'wall' ? 900 : 0;
      e.color = getProf(prof, 'trim').color;
    };
    const soft = (c, label, v) => {
      checked++;
      if (!c) fails.push({ label, art: '', zone: '', end: 0, v });
    };
    const TYPICAL = ['ev_1.50.100', 'ev_1.53.103', 'ev_1.51.308', 'ev_1.51.301', 'tr_plinth', 'tr_cornice'];
    const fails = [];
    let checked = 0;
    /**
     * Checks entities against their face for every section. faceOf(e, end) → { F, q, u } of the path end (0 — start, 1 — end).
     */
    const check = (label, ents, faceOf, full) => {
      ents.forEach((e, ei) =>
        SECT.forEach(s => {
          // the placement does not depend on the section: every section on the first piece of a way (full), a few typical ones elsewhere
          if (!(full && ei === 0) && !TYPICAL.includes(s[0])) return;
          apply(e, s);
          const X = expected(e);
          for (const end of [0, 1]) {
            const f = faceOf(e, end);
            if (!f) continue;
            const M = slice(e, f.F, f.q, f.u);
            checked++;
            const v = verdict(M, X);
            if (v && process.env.DBG && fails.length < 3)
              console.log(
                'DBG',
                label,
                s[0],
                end,
                JSON.stringify(f.q),
                f.u,
                JSON.stringify(f.F),
                JSON.stringify(M.slice(0, 6)),
                JSON.stringify(X.slice(0, 6))
              );
            if (v) fails.push({ label, art: s[0].replace(/^ev_/, ''), zone: s[2], end, v });
          }
        })
      );
    };
    const pathEnd = (e, end) => {
      const p = trimPath(e);
      const n = p.length;
      const a = end ? p[n - 1] : p[0],
        b = end ? p[n - 2] : p[1];
      const L = Math.hypot(b.x - a.x, b.y - a.y);
      return { q: a, u: [(b.x - a.x) / L, (b.y - a.y) / L] };
    };
    /** Room faces as the truth for free paths: the face along the path end. */
    const roomFaceOf = faces => (e, end) => {
      if (e.closed) return null;
      const { q, u } = pathEnd(e, end);
      let best = null,
        bd = 1e9;
      for (const F of faces) {
        if (Math.abs(F.u[0] * u[0] + F.u[1] * u[1]) < 0.999) continue;
        const d = Math.abs(dxOf(F, [q.x, q.y]));
        const t = (q.x - F.a[0]) * F.u[0] + (q.y - F.a[1]) * F.u[1];
        if (t < -3 || t > F.L + 3) continue;
        if (d < bd) {
          bd = d;
          best = F;
        }
      }
      return best ? { F: best, q, u } : null;
    };
    const wallFaceOf = (e, end) => {
      const w = byId(e.wall.id);
      const { q, u } = pathEnd(e, end);
      return { F: wallFace(w, e.wall.side), q, u };
    };
    const rooms = [];
    const rect = [
      [0, 0],
      [4000, 0],
      [4000, 3000],
      [0, 3000]
    ];
    const Lroom = [
      [0, 0],
      [4000, 0],
      [4000, 1500],
      [2000, 1500],
      [2000, 3000],
      [0, 3000]
    ];
    const a37 = (37 * Math.PI) / 180;
    const rev = C => C.slice().reverse();
    const mir = C => C.map(p => [p[0], -p[1]]);
    rooms.push(['прямоугольник против часовой', rect]);
    rooms.push(['прямоугольник, стены по часовой', rev(rect)]);
    rooms.push(['прямоугольник повёрнут 37°', rect.map(p => rotP(p, a37))]);
    rooms.push(['прямоугольник повёрнут 37°, зеркально', mir(rect.map(p => rotP(p, a37)))]);
    rooms.push(['Г-образная (внутренний и внешний углы)', Lroom]);
    rooms.push(['Г-образная по часовой', rev(Lroom)]);
    rooms.push(['Г-образная, зеркально 37°', mir(Lroom.map(p => rotP(p, a37)))]);
    const drop = es => {
      for (const x of es) {
        const i = S.ents.indexOf(x);
        if (i >= 0) S.ents.splice(i, 1);
      }
      documentState.docVer++;
    };
    rooms.forEach(([name, C], ri) => {
      S.ents.length = 0;
      documentState.docVer++;
      const ws = makeWalls(C);
      const faces = innerFaces(C);
      const poly = faces.map(f => P(f.a[0], f.a[1]));
      const cen = polyCentroid(poly);
      ok(inPoly(cen, poly), name + ': centroid inside');
      // 1. the room in one click (plinth), then the other kinds on the same path
      fillRoom(cen, { plinth: true });
      const rf = S.ents.filter(e => e.type === 'trim');
      ok(rf.length >= faces.length, name + ': room fill made ' + rf.length);
      check('Помещение одним щелчком · ' + name, rf, roomFaceOf(faces), ri === 0);
      drop(rf);
      // 2. the tool by points, counter-clockwise and clockwise along the faces (the room is where the points surround it), open and closed
      for (const dir of ['против часовой', 'по часовой']) {
        for (const closed of [false, true]) {
          const pts = (dir === 'против часовой' ? faces.map(f => f.a) : rev(faces.map(f => f.a))).map(p =>
            P(p[0], p[1])
          );
          const t = mkTrim();
          for (const p of pts) t.onPoint(p);
          if (closed) t.onInput('замкнуть');
          else {
            t.onEnter();
          }
          const e = S.ents[S.ents.length - 1];
          ok(e.type === 'trim', 'a trim was made');
          // an open run: split into its segments for the faces (each cross-section is at the path ends)
          if (!closed) {
            // the path is the closed loop given as an open polyline: ends coincide at pts[0]; the faces of the first and last segment
            check('ПРОФИЛЬ по точкам ' + dir + ' · ' + name, [e], roomFaceOf(faces), ri === 0);
          } else {
            // a closed path has no ends: measure on a copy cut open at every vertex
            const n = e.pts.length;
            for (let i = 0; i < n; i++) {
              const o = { ...e, closed: false, pts: [e.pts[i], e.pts[(i + 1) % n]] };
              check('ПРОФИЛЬ по точкам замкнуть ' + dir + ' · ' + name, [o], roomFaceOf(faces));
            }
          }
          S.ents.pop();
        }
      }
      // 3. the tool along a wall: both sides of every wall
      for (const w of ws)
        for (const sd of [1, -1]) {
          const tpl = {
            type: 'trim',
            kind: 'plinth',
            prof: TRIMK.plinth.prof,
            zone: 'floor',
            z: 0,
            side: 'L',
            closed: false,
            pts: []
          };
          const made = trimWallAdd('plinth', w, sd, tpl);
          check(
            'ПРОФИЛЬ по [Стене] ' + (sd > 0 ? 'слева' : 'справа') + ' · ' + name,
            made,
            wallFaceOf,
            ri === 0 && w === ws[0]
          );
          drop(made);
        }
    });
    // an arc wall, both sides, and a chain of walls with an arc
    for (const sag of [-290, 290]) {
      S.ents.length = 0;
      documentState.docVer++;
      const base = { type: 'wall', th, h: H, layer: 'Стены' };
      const A_ = addEnt({ ...base, a: P(0, 0), b: P(3000, 0) }),
        B_ = addEnt({ ...base, a: P(3000, 0), b: P(4000, 1000), arc: sag }),
        C_ = addEnt({ ...base, a: P(4000, 1000), b: P(4000, 3000) });
      changed();
      for (const w of [A_, B_, C_])
        for (const sd of [1, -1]) {
          const tpl = {
            type: 'trim',
            kind: 'plinth',
            prof: TRIMK.plinth.prof,
            zone: 'floor',
            z: 0,
            side: 'L',
            closed: false,
            pts: []
          };
          const made = trimWallAdd('plinth', w, sd, tpl);
          check(
            'ПРОФИЛЬ по [Стене], радиусная стена (sag ' + sag + ') ' + (sd > 0 ? 'слева' : 'справа'),
            made,
            wallFaceOf,
            w === B_
          );
          drop(made);
        }
    }

    // ---- the whole body of a closed trim round the L-shaped room (inside and outside corners) lies on the room side, within the ceiling / floor ----
    const segDist = (a, b, v) => {
      const L2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2;
      const t = Math.max(0, Math.min(1, ((v[0] - a[0]) * (b[0] - a[0]) + (v[1] - a[1]) * (b[1] - a[1])) / L2));
      return Math.hypot(v[0] - a[0] - t * (b[0] - a[0]), v[1] - a[1] - t * (b[1] - a[1]));
    };
    const bodyCheck = (label, e, faces) => {
      const poly = faces.map(f => P(f.a[0], f.a[1]));
      for (const s of SECT) {
        apply(e, s);
        const X = expected(e),
          b = bb(X);
        let pen = 0,
          vz = 0;
        for (const m of XT.trim.build3(e).raw) {
          if (m.lod === 'n') continue;
          for (let i = 0; i < m.pos.length; i += 3) {
            const v = [m.pos[i], m.pos[i + 1]];
            if (b[0] >= -0.01 && !inPoly(P(v[0], v[1]), poly)) {
              const d = Math.min(...faces.map(f => segDist(f.a, f.b, v)));
              if (d > 0.6) pen = Math.max(pen, d);
            }
            const dy = e.zone === 'ceil' ? e.z - m.pos[i + 2] : m.pos[i + 2] - e.z;
            if (b[1] >= -0.01 && dy < -0.6) vz = Math.max(vz, -dy);
          }
        }
        checked++;
        if (pen > 0 || vz > 0)
          fails.push({
            label,
            art: s[0].replace(/^ev_/, ''),
            zone: s[2],
            end: 0,
            v: `тело вне помещения на ${pen.toFixed(1)} мм, за потолком / полом на ${vz.toFixed(1)} мм`
          });
      }
    };
    for (const [nm, C] of [
      ['Г-образная', Lroom],
      ['Г-образная повёрнута 37° зеркально', mir(Lroom.map(p => rotP(p, a37)))]
    ]) {
      S.ents.length = 0;
      documentState.docVer++;
      makeWalls(C);
      const faces = innerFaces(C);
      for (const dir of ['против часовой', 'по часовой']) {
        const ps = (dir === 'против часовой' ? faces.map(f => f.a) : rev(faces.map(f => f.a))).map(p => P(p[0], p[1]));
        const t = mkTrim();
        for (const p of ps) t.onPoint(p);
        t.onInput('замкнуть');
        const e = S.ents[S.ents.length - 1];
        ok(e.closed, 'a closed trim');
        const want = area2(C) > 0 === (dir === 'против часовой') ? 'L' : 'R';
        soft(
          e.side === want,
          `ПРОФИЛЬ по точкам: сторона помещения (${dir}) · ${nm}`,
          `ожидалась ${want}, получена ${e.side}`
        );
        bodyCheck('ПРОФИЛЬ по точкам, углы целиком (' + dir + ') · ' + nm, e, faces);
        S.ents.pop();
      }
    }
    // ---- the command «Зеркало»: a trim is mirrored with the room, the section stays on the room side ----
    for (const [name, C] of [
      ['прямоугольник', rect],
      ['Г-образная', Lroom]
    ]) {
      S.ents.length = 0;
      documentState.docVer++;
      const ws = makeWalls(C);
      const faces = innerFaces(C);
      const cen = polyCentroid(faces.map(f => P(f.a[0], f.a[1])));
      fillRoom(cen, { plinth: true });
      const t = mkTrim();
      for (const f of faces) t.onPoint(P(f.a[0], f.a[1]));
      t.onInput('замкнуть');
      const src = S.ents.filter(e => e.type === 'trim');
      const ax = [P(-5000, 0), P(-5000, 1000)];
      const f = reflectFn(ax[0], ax[1]),
        th_ = ang(sub(ax[1], ax[0]));
      const C2 = C.map(p => [-10000 - p[0], p[1]]);
      const faces2 = innerFaces(C2);
      const mirrored = src.map(e => mirrorEnt(e, f, th_));
      for (const e of mirrored) e.id = S.nextId++;
      // the walls are mirrored too (they carry the faces the trim stands on)
      S.ents.length = 0;
      for (const w of ws) S.ents.push(mirrorEnt(w, f, th_));
      documentState.docVer++;
      changed();
      const open = mirrored.filter(e => !e.closed);
      check('Зеркало · ПОМЕЩЕНИЕ+ПРОФИЛЬ · ' + name, open, roomFaceOf(faces2), true);
      const closedOne = mirrored.find(e => e.closed);
      bodyCheck('Зеркало · замкнутый контур · ' + name, closedOne, faces2);
    }
    // ---- the side the tool takes by the walls ----
    {
      S.ents.length = 0;
      documentState.docVer++;
      makeWalls(rect);
      const f = innerFaces(rect);
      const ccw = f.map(q => P(q.a[0], q.a[1]));
      ok(
        trimSideAt(ccw, true) === 'L' && trimSideAt(rev(ccw), true) === 'R',
        'side by walls: the room is where the free space is'
      );
      ok(
        trimSideAt([P(100, 100), P(3900, 100)], false) === 'L' &&
          trimSideAt([P(3900, 100), P(100, 100)], false) === 'R',
        'one wall, both hands'
      );
      ok(
        trimSideAt([P(100, -100), P(3900, -100)], false) === 'R' &&
          trimSideAt([P(3900, -100), P(100, -100)], false) === 'L',
        'the outer face: the room is outside'
      );
      ok(trimSideAt([P(500, 1500), P(3500, 1500)], false) === 'L', 'in the open: the default is the left');
      const sec = getProf('ev_1.50.100', 'trim'),
        plin = getProf('ev_1.53.103', 'trim');
      ok(sec.zone === 'ceil' && plin.zone === 'floor', 'the zones of the library');
      const opts = e => profOpts('trim').filter(o => true) && XT.trim.panel(e);
      const eC = {
        type: 'trim',
        kind: 'cornice',
        prof: 'ev_1.50.100',
        zone: 'ceil',
        z: S.ceil,
        side: 'L',
        pts: [P(0, 0), P(1000, 0)],
        color: '#fff'
      };
      const html = XT.trim.panel(eC);
      soft(
        html.includes('1.50.100') && !html.includes('ev_1.53.103'),
        'Свойства: список сечений карниза',
        'в списке сечения плинтусов'
      );
      const eP = { ...eC, kind: 'plinth', prof: 'ev_1.53.103', zone: 'floor', z: 0 };
      soft(
        XT.trim.panel(eP).includes('ev_1.53.103') && !XT.trim.panel(eP).includes('ev_1.50.100'),
        'Свойства: список сечений плинтуса',
        'в списке сечения карнизов'
      );
      void opts;
    }
    // ---- moldings (МОЛДИНГ) on both sides of a wall: the section stands on the face, the right way up ----
    const MSECT = SECT.filter(([id]) => {
      const X = expected({ prof: id });
      const b = bb(X);
      return b[0] >= 0 && b[1] >= 0;
    }).filter(([id]) => id.startsWith('ev_') || id.startsWith('tr_molding'));
    /** The section of the molding mesh in the plane across the path at q (tangent u): the set of [dx from the face, z - lowest z]. */
    const moldSlice = (g, F, q, u) => {
      const pts = [];
      let zmin = 1e9;
      for (const mm of g.raw) {
        for (let i = 0; i < mm.pos.length; i += 3) {
          const v = [mm.pos[i], mm.pos[i + 1]];
          if (Math.abs((v[0] - q.x) * u[0] + (v[1] - q.y) * u[1]) > 0.4 || Math.hypot(v[0] - q.x, v[1] - q.y) > 450)
            continue;
          pts.push([dxOf(F, v), mm.pos[i + 2]]);
          zmin = Math.min(zmin, mm.pos[i + 2]);
        }
      }
      const Mx = [];
      const seen = new Set();
      for (const [dx, z] of pts) {
        const k = Math.round(dx * 5) + '|' + Math.round((z - zmin) * 5);
        if (!seen.has(k)) {
          seen.add(k);
          Mx.push([dx, z - zmin]);
        }
      }
      return Mx;
    };
    /** A point of the face at s, z and the unit tangent of the path along s there. */
    const moldFrameAt = (M, s_, z_) => {
      const q = mlAt(M, s_, 0, z_);
      const q2 = mlAt(M, s_ + 1, 0, z_);
      const l = Math.hypot(q2.x - q.x, q2.y - q.y);
      return { q, u: [(q2.x - q.x) / l, (q2.y - q.y) / l] };
    };
    const moldCheck = (label, w, sd, full) => {
      const wi = wallInfo(w);
      const mid_ = add(mul(add(w.a, w.b), 0.5), P(0, 0));
      const A = arcOf(w);
      const nrmv = wi.n;
      const probe = A ? arcPt(A, A.L / 2, sd * (th / 2 + 20)) : add(mid_, mul(nrmv, sd * (th / 2 + 20)));
      const m0 = moldingAt(probe, 'rail');
      ok(m0 && m0.host === w.id, label + ': a molding on the wall');
      ok(m0.side === sd, `${label}: the molding is on the clicked side (${m0.side} vs ${sd})`);
      const e = { ...m0, id: S.nextId++ };
      const F = wallFace(w, sd);
      const mf = { ...moldingAt(probe, 'frames'), id: S.nextId++ };
      MSECT.forEach(([id], si) => {
        const isMold = id.startsWith('ev_1.51.');
        if (!full && !isMold && si > 3 && si % 17) return;
        e.prof = id;
        const pr = getProf(id, 'trim');
        const X = pr.pts.map(([x, y]) => [x + 0.5, y]);
        const pw = Math.max(...pr.pts.map(p => p[1]));
        const Lr = mlLayout(e).find(it => it.rail);
        ok(Lr, label + ': the rail');
        const M = mlWall(e);
        const g = XT.molding.build3(e);
        // upright: the flat of a plinth or molding section (y = 0) is at the bottom, of the cornices (y = 0) at the top
        const up = pr.zone === 'floor' || pr.zone === 'wall';
        const Xz = X.map(([x, y]) => [x, up ? y : pw - y]);
        for (const end of [0, 1]) {
          const [s_, z_] = end ? Lr.path[Lr.path.length - 1] : Lr.path[0];
          const { q, u } = moldFrameAt(M, s_, z_);
          if (end) {
            u[0] = -u[0];
            u[1] = -u[1];
          }
          const Mx = moldSlice(g, F, q, u);
          checked++;
          const v = verdict(Mx, Xz);
          if (v) fails.push({ label: 'МОЛДИНГ ' + label, art: id.replace(/^ev_/, ''), zone: pr.zone || '', end, v });
        }
        // the frames of the molding section: the back on the face, the body into the room, both horizontal sides the right way up
        if (isMold) {
          mf.prof = id;
          const FL = mlLayout(mf).filter(it => it.frame);
          ok(FL.length > 0, label + ': frames');
          const gf = XT.molding.build3(mf);
          let dmin = 1e9,
            dmax = -1e9;
          for (const mm of gf.raw)
            for (let i = 0; i < mm.pos.length; i += 3) {
              const dd = dxOf(F, [mm.pos[i], mm.pos[i + 1]]);
              dmin = Math.min(dmin, dd);
              dmax = Math.max(dmax, dd);
            }
          const dd_ = Math.max(...pr.pts.map(p => p[0]));
          checked++;
          if (dmin < -0.1 || dmin > 0.6 || Math.abs(dmax - (dd_ + 0.5)) > 0.6)
            fails.push({
              label: 'МОЛДИНГ рамки ' + label,
              art: id.replace(/^ev_/, ''),
              zone: 'wall',
              end: 0,
              v: `спина dx ${dmin.toFixed(2)}, выступ ${dmax.toFixed(2)} (ожидалось 0.5 / ${(dd_ + 0.5).toFixed(2)})`
            });
          // the sides of the first frame: bottom (lowest z) and top (highest z), a segment of the path between two vertices with the same z
          const path = FL[0].path;
          const zs = path.map(p => p[1]);
          for (const [side, zz] of [
            ['низ', Math.min(...zs)],
            ['верх', Math.max(...zs)]
          ]) {
            const on = path.filter(p => Math.abs(p[1] - zz) < 0.01).map(p => p[0]);
            const sm = (Math.min(...on) + Math.max(...on)) / 2;
            const { q, u } = moldFrameAt(M, sm, zz);
            const Mx = moldSlice(gf, F, q, u);
            const Xt = Xz; // both horizontal sides of a frame keep the top of the section up (the sweep does not turn with the path)
            checked++;
            const v = verdict(Mx, Xt);
            if (v)
              fails.push({
                label: 'МОЛДИНГ рамки ' + label + ', ' + side,
                art: id.replace(/^ev_/, ''),
                zone: 'wall',
                end: 0,
                v
              });
          }
        }
      });
      // the whole body of the frames and the rail is off the wall (the wall face is the plane of dx = 0)
      for (const mode of ['two', 'frames']) {
        const e2 = { ...moldingAt(probe, mode), id: S.nextId++ };
        let bad = 0;
        for (const mm of XT.molding.build3(e2).raw)
          for (let i = 0; i < mm.pos.length; i += 3) if (dxOf(F, [mm.pos[i], mm.pos[i + 1]]) < 0.3) bad++;
        checked++;
        if (bad)
          fails.push({
            label: 'МОЛДИНГ ' + label + ' (' + mode + ')',
            art: e2.prof,
            zone: '',
            end: 0,
            v: `вершин в стене: ${bad}`
          });
      }
    };
    for (const [name, C] of [
      ['прямоугольник против часовой', rect],
      ['прямоугольник по часовой', rev(rect)]
    ]) {
      S.ents.length = 0;
      documentState.docVer++;
      const ws = makeWalls(C);
      ws.forEach((w, wi_) => {
        for (const sd of [1, -1]) moldCheck(`${name}, стена ${wi_}, ${sd > 0 ? 'слева' : 'справа'}`, w, sd, wi_ === 0);
      });
    }
    for (const sag of [-290, 290]) {
      S.ents.length = 0;
      documentState.docVer++;
      const base = { type: 'wall', th, h: H, layer: 'Стены' };
      addEnt({ ...base, a: P(0, 0), b: P(3000, 0) });
      const B_ = addEnt({ ...base, a: P(3000, 0), b: P(4000, 1000), arc: sag });
      addEnt({ ...base, a: P(4000, 1000), b: P(4000, 3000) });
      changed();
      for (const sd of [1, -1]) moldCheck(`радиусная стена ${sag}, ${sd > 0 ? 'слева' : 'справа'}`, B_, sd, true);
    }
    // ---- the relief module of the plinth 1.53.501 (lod «n»): on the room side of the wall, between the floor and the top of the section ----
    {
      S.ents.length = 0;
      documentState.docVer++;
      const ws = makeWalls(rect);
      const pr = getProf('ev_1.53.501', 'trim');
      const d_ = Math.max(...pr.pts.map(p => p[0])),
        h_ = Math.max(...pr.pts.map(p => p[1]));
      const tpl = {
        type: 'trim',
        kind: 'plinth',
        prof: pr.id,
        zone: 'floor',
        z: 0,
        side: 'L',
        closed: false,
        pts: [],
        color: pr.color
      };
      for (const w of ws)
        for (const sd of [1, -1]) {
          const made = trimWallAdd('plinth', w, sd, tpl);
          for (const e of made) {
            const F = wallFace(w, sd);
            let n = 0,
              lo = 1e9,
              hi = -1e9,
              zl = 1e9,
              zh = -1e9;
            for (const m of XT.trim.build3(e).raw)
              if (m.lod === 'n')
                for (let i = 0; i < m.pos.length; i += 3) {
                  const dx = dxOf(F, [m.pos[i], m.pos[i + 1]]);
                  lo = Math.min(lo, dx);
                  hi = Math.max(hi, dx);
                  zl = Math.min(zl, m.pos[i + 2]);
                  zh = Math.max(zh, m.pos[i + 2]);
                  n++;
                }
            soft(
              n > 0 && lo >= -0.6 && hi <= d_ + 0.6 && zl >= -0.6 && zh <= h_ + 0.6,
              'Орнамент 1.53.501: рельеф в пределах сечения на стороне помещения (' +
                (sd > 0 ? 'слева' : 'справа') +
                ')',
              `вершин ${n}, dx ${lo.toFixed(1)}…${hi.toFixed(1)} (сечение 0…${d_.toFixed(1)}), z ${zl.toFixed(1)}…${zh.toFixed(1)} (0…${h_.toFixed(1)})`
            );
          }
          drop(made);
        }
    }
    // ---- the data of the library: the flats on the wall (x = 0) and on the ceiling / floor (y = 0) ----
    {
      const NOFLAT = ['1.50.257', '1.50.295', '1.53.109']; // the converter marks these «проверить»: the contact is not a straight flat
      for (const p of EVR_PROFILES) {
        const b = bb(p.pts);
        ok(
          Math.abs(b[0]) < 0.01 && Math.abs(b[1]) < 0.01,
          p.art + ': the section starts at the wall and at the ceiling / floor'
        );
        let lv = 0,
          lh = 0;
        for (let i = 0; i < p.pts.length; i++) {
          const a = p.pts[i],
            c = p.pts[(i + 1) % p.pts.length];
          if (Math.abs(a[0]) < 0.15 && Math.abs(c[0]) < 0.15) lv += Math.abs(a[1] - c[1]);
          if (Math.abs(a[1]) < 0.15 && Math.abs(c[1]) < 0.15) lh += Math.abs(a[0] - c[0]);
        }
        // a molding stands on the wall with its straight back (x = 0); the other flat is not required
        if (p.zone === 'wall') ok(lv > 5, `${p.art}: the straight back on the wall ${lv.toFixed(1)}`);
        else if (!NOFLAT.includes(p.art))
          ok(
            lv > 1 && lh > 1,
            `${p.art}: flats on the wall ${lv.toFixed(1)} and on the ceiling / floor ${lh.toFixed(1)}`
          );
      }
    }

    console.log('checked slices:', checked, 'failures:', fails.length);
    const byLabel = {};
    for (const f of fails) (byLabel[f.label] = byLabel[f.label] || []).push(f);
    for (const [l, fs] of Object.entries(byLabel)) {
      const reasons = {};
      for (const f of fs) reasons[f.v.replace(/dx .*$/, '')] = (reasons[f.v.replace(/dx .*$/, '')] || 0) + 1;
      console.log('FAILS', l, fs.length, JSON.stringify(reasons), fs[0].art, fs[0].v);
    }
    ok(fails.length === 0 || process.env.KONTUR_BEFORE, 'contact failures: ' + fails.length);
    if (fails.length === 0) console.log('ALL OK');
    else if (process.env.KONTUR_CONTACT) console.log(JSON.stringify(fails.slice(0, 40)));
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 4).join(' | '));
  }
}, 0);
