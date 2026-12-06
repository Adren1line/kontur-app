// @timeout 900
// Coaxial joints of the pipes with the fittings and the fixtures in 3D: the measurement of every joint «pipe end — fitting port / radiator connection point» on the real 3D
// paths of the pipes (pipePath3 → fitPlan, the way build3 sweeps them):
//   axis — the distance of the end of the pipe from the axis of the port (mm),
//   ang  — the angle between the direction of the last piece of the pipe and the direction of the port (deg),
//   gap  — the clearance (+) or the overlap (−) along the axis to the stop of the fitting (meta.pipe[].stop) or to the connection point of the radiator (mm).
// Scenes: the demo projects house / flat / villa; the radiators of all the hook-up schemes (hk × Ø of the tubes × bypass) with the pipe from the side, from the floor, from above,
// at an angle, at another height, the radiator turned 0 / 90 / 37° and mirrored; the water fittings (coupling, reducer, elbow, tees, the wall elbow at a fixture port, the euro-cone of
// a manifold, the turns elbow / bend / auto) in the exact position and with the ends off the axis by some mm and degrees; the ports of the hook-up models against their meshes.
// Tolerances: axis ≤ 0.5 mm, ang ≤ 1°, |gap| ≤ 1 mm. FIT_REPORT=1 prints the table of all the joints (and the failed ones) without failing.
(async () => {
  try {
    const path = require('path');
    const REPORT = !!process.env.FIT_REPORT;
    const TOL = { axis: 0.5, ang: 1, gap: 1 };
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;
    const ROOT = path.join(__dirname, '..', '..');
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const built = baker.buildAll();
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    const inject = () => {
      for (const m of built.models) libModelInject(m.id, kmbDecode(ab(m.rawBuf)));
      documentState.docVer++;
    };
    const PEX = 'PE-Xc (PEX) сшитый полиэтилен';
    // --- vectors
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    const add = (a, b, t = 1) => [a[0] + b[0] * t, a[1] + b[1] * t, a[2] + b[2] * t];
    const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const len3 = a => Math.hypot(a[0], a[1], a[2]);
    const nrm = a => {
      const l = len3(a) || 1;
      return [a[0] / l, a[1] / l, a[2] / l];
    };
    const DEG = 180 / Math.PI;
    /** Joint of the pipe end (E, d: the direction from the end into the pipe) with the port (Q, D: the direction out of the fitting into the pipe). */
    const joint = (E, d, Q, D) => {
      const w = sub(E, Q);
      const along = dot3(w, D);
      return {
        axis: len3(sub(w, [D[0] * along, D[1] * along, D[2] * along])),
        ang: Math.acos(Math.max(-1, Math.min(1, dot3(d, D)))) * DEG,
        gap: along
      };
    };
    // --- the 3D paths of a pipe the way build3 sweeps them
    const pathsOf = e => fitPlan(e, pipePath3(e, pipeModules(e), pipeZ(e)).pts).paths.filter(p => p.length > 1);
    /** Ends of the swept paths of the pipe: [{ E, d, k: 'head' | 'tail', path }] (d — from the end into the pipe). */
    const endsOf = e => {
      const out = [];
      for (const p of pathsOf(e)) {
        out.push({ E: p[0], d: nrm(sub(p[1], p[0])), path: p, head: true });
        out.push({ E: p[p.length - 1], d: nrm(sub(p[p.length - 2], p[p.length - 1])), path: p, head: false });
      }
      return out;
    };
    /** The straight piece of the path at the end (mm). */
    const straightAt = (p, head) => {
      const n = p.length;
      return head ? len3(sub(p[1], p[0])) : len3(sub(p[n - 1], p[n - 2]));
    };
    // --- the table
    const rows = [];
    const addRow = (grp, name, m, extra) => rows.push({ grp, name, ...m, ...(extra || {}) });
    const bad = r => r.axis > TOL.axis || r.ang > TOL.ang || Math.abs(r.gap) > TOL.gap;
    // --- the water fittings: world ports of a job
    const jobPorts = job =>
      job.m.ports
        .filter(p => fitPipePort0(job.m, p.id))
        .map(p => {
          const a = job.xf(...p.p),
            b = job.xf(p.p[0] + p.dir[0], p.p[1] + p.dir[1], p.p[2] + p.dir[2]);
          const D = nrm(sub(b, a)),
            cw = job.xf(...job.m.meta.c),
            t = dot3(sub(cw, a), D);
          const foot = add(a, D, t);
          return { id: p.id, Q: add(foot, D, fitPipePort0(job.m, p.id).stop), D };
        });
    const fitPipePort0 = (m, id) => (m.meta.pipe || []).find(p => p.id === id);
    /** The ends of the pipe against the ports of the jobs of the pipe. */
    const measureFit = (e, grp, name, filter) => {
      const s = fitSites().get(e.id);
      if (!s) return 0;
      const ps = s.jobs.flatMap(j => jobPorts(j).map(q => ({ ...q, job: j })));
      const ens = endsOf(e);
      // every end of a path goes to the nearest free port of the jobs of the pipe, every port to one end
      const pairs = [];
      ens.forEach((en, i) =>
        ps.forEach((q, k) => {
          const d = len3(sub(en.E, q.Q));
          if (d < 60) pairs.push({ d, i, k });
        })
      );
      pairs.sort((a, b) => a.d - b.d);
      const usedE = new Set(),
        usedP = new Set();
      let n = 0;
      for (const { i, k } of pairs) {
        if (usedE.has(i) || usedP.has(k)) continue;
        usedE.add(i);
        usedP.add(k);
        const en = ens[i],
          q = ps[k];
        if (filter && !filter(q.job)) continue;
        n++;
        addRow(grp, `${name} [${q.job.kind}:${q.job.m.art}/${q.id}${en.head ? ' head' : ' tail'}]`, joint(en.E, en.d, q.Q, q.D), {
          straight: straightAt(en.path, en.head)
        });
      }
      // the press sleeves: the axis of the sleeve against the axis of the nearest port of its job
      for (const j of s.jobs)
        if (j.owner === e.id)
          for (const sl of j.sleeves) {
            const jp = jobPorts(j)
              .map(q => ({ q, d: len3(sub(sl.P, q.Q)) }))
              .sort((a, b) => a.d - b.d)[0];
            if (jp && jp.d < 60) addRow(grp + '-sleeve', `${name} [${j.kind}:${j.m.art}/${jp.q.id} гильза]`, joint(sl.P, sl.dir, jp.q.Q, jp.q.D));
          }
      return n;
    };
    // --- 1. the radiators
    const wall = addEnt({ type: 'wall', a: P(-5000, 0), b: P(60000, 0), th: 200, h: 2700, z: 0, layer: 'Стены' });
    void wall;
    const radAt = (x, y, cfg, rot, mir) => {
      const pl = placeOnWall(P(x, 150), 'wall');
      const e = addEnt({
        type: 'rad',
        kind: 'panel',
        p: P(x, y),
        rot: pl.rot + rot,
        host: pl.host,
        z: null,
        cfg: { ...radDefaults('panel'), ...cfg },
        layer: 'Отопление'
      });
      if (mir) {
        // the command ЗЕРКАЛО: the point goes to the other side of the axis, rot = 2·th − rot
        const th = 0.3;
        e.rot = 2 * th - e.rot;
        e.p = P(e.p.x, -e.p.y + 2000);
      }
      return e;
    };
    const SCHEMES = [
      ['side', 'vw'],
      ['side', 'vf'],
      ['side', 'vt'],
      ['side', 'vp'],
      ['diag', 'vw'],
      ['diag', 'vf'],
      ['bottom', 'bvf'],
      ['bottom', 'bvw'],
      ['bottom', 'bu'],
      ['bottom', 'bw'],
      ['bottom', 'bc'],
      ['bottom', 'bcv'],
      ['bottom', 'bh']
    ];
    /** The pipe to the connection point q of the radiator by the kind of approach; the end is at the point, the other points at distance L. */
    const APPROACH = {
      axial: (Q, D) => [add(Q, D, 600), Q],
      side: (Q, D, S) => [add(Q, S, 600), Q],
      out: (Q, D, S, F) => [add(Q, F, 600), Q],
      floor: Q => [add(Q, [0, 0, 1], -400), Q],
      top: Q => [add(Q, [0, 0, 1], 400), Q],
      angle: (Q, D, S, F) => [add(Q, nrm(add(S, F, 1)), 700), Q],
      lowside: (Q, D, S) => [add(add(Q, S, 600), [0, 0, 1], -250), add(Q, [0, 0, 1], -250)],
      corner: (Q, D, S, F) => [add(add(Q, S, 500), F, 400), add(Q, F, 400), Q]
    };
    const radPipe = (e, q, how) => {
      const Q = [q.p.x, q.p.y, q.z];
      const S = [Math.cos(e.rot || 0), Math.sin(e.rot || 0), 0],
        F = [Math.sin(e.rot || 0), -Math.cos(e.rot || 0), 0];
      const pts = APPROACH[how](Q, q.dir, S, F);
      // the end at the port has the height of the other end unless the approach says otherwise (lowside: the pipe at another height)
      return addEnt({
        type: 'pipe',
        sys: q.s,
        d: q.d,
        mat: PEX,
        pts: pts.map(p => Object.assign(P(p[0], p[1]), { z: p[2] })),
        z: 1000,
        layer: 'Отопление',
        ins: 0
      });
    };
    S.ents.length = 0;
    wall.id = addEnt({ type: 'wall', a: P(-5000, 0), b: P(90000, 0), th: 200, h: 2700, z: 0, layer: 'Стены' }).id;
    inject();
    let gx = 0;
    const radScene = (conn, hk, extra, rot, mir, hows) => {
      gx += 2600;
      const e = radAt(gx, 400, { conn, hk, ...extra }, rot, mir);
      documentState.docVer++;
      const qs = radPorts(e);
      const tag = `${conn}/${hk}${extra && extra.dp ? ' Ø' + extra.dp : ''}${extra && extra.byp ? ' +байпас' : ''} rot${Math.round(((rot * DEG) % 360) * 10) / 10}${mir ? ' зерк.' : ''}`;
      const pipes = [];
      for (const how of hows) for (const q of qs.filter(q => !q.thru)) pipes.push([how, q, radPipe(e, q, how)]);
      documentState.docVer++;
      for (const [how, q, p] of pipes) {
        const Q = [q.p.x, q.p.y, q.z],
          D = nrm(q.dir);
        const ends = endsOf(p).filter(x => len3(sub(x.E, Q)) < 400 || true);
        // the end of the pipe at the port: the swept end nearest to the connection point
        const en = ends.sort((a, b) => len3(sub(a.E, Q)) - len3(sub(b.E, Q)))[0];
        addRow('rad', `${tag} ${q.k === 'wsup' ? 'Т1' : 'Т2'} ${how}`, joint(en.E, en.d, Q, D), { straight: straightAt(en.path, en.head) });
      }
      return e;
    };
    const HOWS = ['axial', 'side', 'out', 'floor', 'top', 'angle', 'lowside', 'corner'];
    // every scheme × Ø × bypass, rot 0, all the approaches
    for (const [conn, hk] of SCHEMES) {
      for (const dp of [16, 20, 25]) radScene(conn, hk, { dp }, 0, false, HOWS);
      if (/^b[uwch]/.test(hk) && hk !== 'bvf' && hk !== 'bvw') radScene(conn, hk, { dp: 16, byp: true }, 0, false, HOWS);
    }
    // the turned and the mirrored radiators
    for (const [conn, hk] of [['side', 'vw'], ['side', 'vf'], ['side', 'vp'], ['bottom', 'bu'], ['bottom', 'bw'], ['bottom', 'bh'], ['bottom', 'bvw']])
      for (const [rot, mir] of [[Math.PI / 2, false], [(37 * Math.PI) / 180, false], [0, true], [(37 * Math.PI) / 180, true]])
        radScene(conn, hk, { dp: 16 }, rot, mir, ['axial', 'side', 'floor', 'angle']);
    // --- 2. the water fittings
    const fpipe = (d, pts, extra) =>
      addEnt({
        type: 'pipe',
        sys: 'hvs',
        d,
        mat: PEX,
        pts: pts.map(p => Object.assign(P(p[0], p[1]), p[2] != null ? { z: p[2] } : {})),
        z: 1000,
        layer: 'Водоснабжение',
        ins: 0,
        ...(extra || {})
      });
    const FW = [];
    let fy = 0;
    const fscene = (name, defs, off) => {
      // defs: list of [d, pts, extra]; off — the lateral offset / angle variants are in the points
      fy += 1500;
      const es = defs.map(([d, pts, extra]) => fpipe(d, pts.map(p => [p[0] + 1000, p[1] + fy + 70000, p[2]]), { turns: 'bend', ...(extra || {}) }));
      FW.push([name, es]);
      void off;
    };
    // exact position
    fscene('муфта 16/16', [[16, [[0, 0], [500, 0]]], [16, [[500, 0], [1000, 0]]]]);
    fscene('муфта 20/20', [[20, [[0, 0], [500, 0]]], [20, [[500, 0], [1000, 0]]]]);
    fscene('переход 20/16', [[20, [[0, 0], [500, 0]]], [16, [[500, 0], [1000, 0]]]]);
    fscene('переход 25/20', [[25, [[0, 0], [500, 0]]], [20, [[500, 0], [1000, 0]]]]);
    fscene('уголок 16 план', [[16, [[0, 0], [500, 0]]], [16, [[500, 0], [500, 500]]]]);
    fscene('уголок 20 вертикаль', [[20, [[0, 0, 1000], [500, 0, 1000]]], [20, [[500, 0, 1000], [500, 0, 1500]]]]);
    fscene('уголок 25 вниз', [[25, [[0, 0, 1000], [500, 0, 1000]]], [25, [[500, 0, 1000], [500, 0, 500]]]]);
    fscene('тройник 20/16/20', [[20, [[0, 0], [500, 0]]], [20, [[500, 0], [1000, 0]]], [16, [[500, 0], [500, 500]]]]);
    fscene('тройник 25/16/20', [[25, [[0, 0], [500, 0]]], [20, [[500, 0], [1000, 0]]], [16, [[500, 0], [500, 500]]]]);
    fscene('тройник на трубе 20/16', [[20, [[0, 0], [1000, 0]]], [16, [[500, 0], [500, 500]]]]);
    fscene('тройник на трубе, ответвление вниз', [[20, [[0, 0, 1000], [1000, 0, 1000]]], [16, [[500, 0, 1000], [500, 0, 400]]]]);
    // the ends off the axis: the lateral offset and the slant of the way a user draws it
    fscene('муфта: боковой сдвиг 8 мм', [[16, [[0, 0], [500, 0]]], [16, [[500, 8], [1000, 8]]]]);
    fscene('муфта: вертикальный сдвиг 15 мм', [[16, [[0, 0, 1000], [500, 0, 1000]]], [16, [[500, 0, 1015], [1000, 0, 1015]]]]);
    fscene('муфта: излом 3°', [[16, [[0, 0], [500, 0]]], [16, [[500, 0], [1000, 26]]]]);
    fscene('уголок: 93°', [[16, [[0, 0], [500, 0]]], [16, [[500, 0], [530, 500]]]]);
    fscene('уголок: сдвиг 10 мм', [[16, [[0, 0], [500, 0]]], [16, [[510, 0], [510, 500]]]]);
    fscene('тройник: ответвление 87°', [[20, [[0, 0], [500, 0]]], [20, [[500, 0], [1000, 0]]], [16, [[500, 0], [530, 500]]]]);
    // the turns of a pipe: elbow / bend / auto
    fscene('поворот elbow 16', [[16, [[0, 0], [600, 0], [600, 600]], { turns: 'elbow' }]]);
    fscene('поворот elbow 25', [[25, [[0, 0], [600, 0], [600, 600]], { turns: 'elbow' }]]);
    fscene('поворот elbow вертикаль', [[20, [[0, 0, 1000], [600, 0, 1000], [600, 0, 1600]], { turns: 'elbow' }]]);
    fscene('поворот bend 16', [[16, [[0, 0], [600, 0], [600, 600]], { turns: 'bend' }]]);
    fscene('поворот auto 16', [[16, [[0, 0], [600, 0], [600, 600]], { turns: 'auto' }]]);
    fscene('поворот auto 20 вертикаль', [[20, [[0, 0, 1000], [600, 0, 1000], [600, 0, 1600]], { turns: 'auto' }]]);
    fscene('два поворота elbow 16', [[16, [[0, 0], [600, 0], [600, 600], [1200, 600]], { turns: 'elbow' }]]);
    documentState.docVer++;
    for (const [name, es] of FW) for (const e of es) measureFit(e, 'fit', name + ' #' + e.id);
    // the wall elbow at a fixture port and the eurocone of the manifold
    {
      const wi = wallInfo(wall);
      void wi;
      const WL = (y, th) => addEnt({ type: 'wall', a: P(-1500, y), b: P(400000, y), th, h: 2700, z: 0, wt: 'wt_gb', layer: 'Стены' });
      const w2 = WL(-60000, 200);
      let X = 80000;
      const inst = (model, side) => {
        X += 1500;
        const f = addEnt({
          type: 'fix',
          kind: 'wcinst',
          p: P(X, w2.a.y - 100),
          rot: 0,
          host: w2.id,
          z: 0,
          cfg: { ...FIXK.wcinst.cfg(), mount: 'wall', inst: model, inSide: side, pan: 'roca-meridian-w' },
          layer: 'Сантехника'
        });
        documentState.docVer++;
        return portsOf(f).find(x => x.s === 'hvs');
      };
      for (const [model, side] of [['tece-9300000', 'left'], ['tece-9300000', 'right'], ['grohe-38340001', 'back']]) {
        const q = inst(model, side);
        for (const [how, pts] of [
          ['снизу', [[q.p.x, q.p.y, 200], [q.p.x, q.p.y, q.z]]],
          ['сбоку', [[q.p.x + 600, q.p.y, q.z], [q.p.x, q.p.y, q.z]]],
          ['с экрана (z ниже порта)', [[q.p.x + 600, q.p.y - 500, 300], [q.p.x, q.p.y - 500, 300], [q.p.x, q.p.y, 300]]]
        ]) {
          const e = fpipe(20, pts);
          documentState.docVer++;
          measureFit(e, 'port', `бачок ${model.slice(-7)} ${side} ${how}`);
        }
      }
    }
    // --- 3. the demo projects
    const DEMOS = ['house', 'flat', 'villa'];
    for (const name of DEMOS) {
      window.__legacySample = false;
      sample(name);
      inject();
      documentState.docVer++;
      const pipes = S.ents.filter(e => e.type === 'pipe' && visible(e));
      let nFit = 0,
        nRad = 0;
      for (const e of pipes) {
        nFit += measureFit(e, 'demo-' + name, `#${e.id} ${e.sys} Ø${e.d}`);
        // the ends at the connection points of the radiators
        const ps = allInstPorts().filter(q => q.inst && q.inst.type === 'rad' && q.dir);
        for (const en of endsOf(e)) {
          let best = null;
          for (const q of ps) {
            const Q = [q.p.x, q.p.y, q.z],
              d = len3(sub(en.E, Q));
            if (d < 30 && (!best || d < best.d)) best = { d, Q, q };
          }
          if (!best) continue;
          nRad++;
          addRow('demo-' + name, `#${e.id} ${e.sys} Ø${e.d} → радиатор #${best.q.inst.id} ${best.q.k}`, joint(en.E, en.d, best.Q, nrm(best.q.dir)), {
            straight: straightAt(en.path, en.head)
          });
        }
      }
      void nFit;
      void nRad;
    }
    // --- 4. the ports of the hook-up models against their meshes: the centre of the opening and the plane of the face
    const meshRows = [];
    for (const m of built.models.filter(m => (m.header ? m.header.type : '') === 'radconn' || /^tece-(7|87)/.test(m.id) || true)) {
      const info = libModelInfo(m.id);
      if (!info || info.type !== 'radconn' || !info.ports.length) continue;
      const g = libModel(m.id);
      if (!g) continue;
      const vs = [];
      for (const pid in g.parts) for (const c of g.parts[pid]) for (let k = 0; k < c.v.length; k += 3) vs.push([c.v[k], c.v[k + 1], c.v[k + 2]]);
      for (const q of info.ports) {
        const D = nrm(q.dir),
          R = Math.max(q.d * 0.9, 10);
        // the vertices in a ring around the axis near the face plane
        const ring = vs.filter(v => {
          const w = sub(v, q.p),
            t = dot3(w, D);
          const r = len3(sub(w, [D[0] * t, D[1] * t, D[2] * t]));
          return Math.abs(t) <= 1.2 && r <= R;
        });
        if (ring.length < 6) {
          meshRows.push({ id: m.id, port: q.id, note: 'no ring' });
          continue;
        }
        // the centre of the ring: the middle of the extent in two directions perpendicular to the axis
        const u = nrm(Math.abs(D[2]) < 0.9 ? [-D[1], D[0], 0] : [0, -D[2], D[1]]),
          v2 = [D[1] * u[2] - D[2] * u[1], D[2] * u[0] - D[0] * u[2], D[0] * u[1] - D[1] * u[0]];
        const us = ring.map(x => dot3(sub(x, q.p), u)),
          vv = ring.map(x => dot3(sub(x, q.p), v2));
        const cu = (Math.min(...us) + Math.max(...us)) / 2,
          cv = (Math.min(...vv) + Math.max(...vv)) / 2;
        meshRows.push({ id: m.id, port: q.id, off: Math.hypot(cu, cv), ext: Math.max(...us) - Math.min(...us), n: ring.length });
      }
    }
    // --- the output
    const fmt = x => (x == null ? '   —  ' : (Math.abs(x) < 10 ? x.toFixed(2) : x.toFixed(1)).padStart(6));
    const failed = rows.filter(bad);
    if (REPORT) {
      const grpOf = r => r.grp.replace(/-.*/, '');
      const sum = {};
      for (const r of rows) {
        const k = r.grp;
        sum[k] = sum[k] || { n: 0, bad: 0, maxAxis: 0, maxAng: 0, maxGap: 0 };
        sum[k].n++;
        if (bad(r)) sum[k].bad++;
        sum[k].maxAxis = Math.max(sum[k].maxAxis, r.axis);
        sum[k].maxAng = Math.max(sum[k].maxAng, r.ang);
        sum[k].maxGap = Math.max(sum[k].maxGap, Math.abs(r.gap));
      }
      console.log('FITTABLE-BEGIN');
      for (const k in sum) console.log(`SUM ${k.padEnd(12)} joints ${String(sum[k].n).padStart(4)}  bad ${String(sum[k].bad).padStart(4)}  max axis ${fmt(sum[k].maxAxis)} mm  ang ${fmt(sum[k].maxAng)}°  gap ${fmt(sum[k].maxGap)} mm`);
      for (const r of rows) console.log(`${bad(r) ? 'BAD' : 'ok '} ${r.grp.padEnd(11)} axis ${fmt(r.axis)}  ang ${fmt(r.ang)}  gap ${fmt(r.gap)}  straight ${fmt(r.straight)}  ${r.name}`);
      for (const r of meshRows) console.log(`MESH ${r.id} ${r.port}: ${r.note || `centre offset ${fmt(r.off)} mm, ring extent ${fmt(r.ext)} (${r.n} vertices)`}`);
      void grpOf;
      console.log('FITTABLE-END');
    } else {
      if (failed.length)
        throw new Error(
          `${failed.length} of ${rows.length} joints off the tolerance:\n` +
            failed
              .slice(0, 25)
              .map(r => `${r.grp} ${r.name}: axis ${r.axis.toFixed(2)} ang ${r.ang.toFixed(2)} gap ${r.gap.toFixed(2)}`)
              .join('\n')
        );
      if (!rows.length) throw new Error('no joints measured');
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
