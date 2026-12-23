// The hand-drawn sketches of routes for the tests 1842–1844 of the task sk1 («Собрать» of the MEP mode) and the checks of what the solver has made of them, independent of the solver.
// The file is read into the scope of a test (eval): the names of the application are at hand. mkHuman draws like a person: from the outlet of a fixture along its direction, a drop
// where it is high, straight pieces along the walls to the riser or to a line drawn before; then every vertex is shaken by up to 150 mm by a fixed generator of numbers.
let SNAP = null;
let tapN = 0;
/** The generator of numbers 0…1 with the seed s. */
const sk1Rng = s => () => {
  s |= 0;
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
function snapTake() {
  SNAP = JSON.stringify(S.ents);
}
function snapBack() {
  mkHuman.env = null;
  const a = JSON.parse(SNAP);
  S.ents.splice(0, S.ents.length, ...a);
  documentState.docVer++;
}
/** Independent checks of a solution. */
function verify(Y, R, r, g) {
  const errs = [];
  const c = { parts: r.parts, links: r.links, ext: r.ext, sys: 'polokal', p: P(0, 0), z: 0, rot: 0 };
  const kit = Y.kit;
  let mg = 0,
    ma = 0;
  for (const e of asmLinkEnds(kit, c)) {
    const d = Math.hypot(...asmSub(e.qa.p, e.qb.p)),
      a = 180 - rtAngle(e.qa.d, e.qb.d);
    mg = Math.max(mg, d);
    ma = Math.max(ma, a);
    if (asmJointOf(e.qa, e.qb).st !== 'ok') errs.push('joint ' + asmJointOf(e.qa, e.qb).why);
  }
  for (const x of r.ext) {
    if (x.to.tap) {
      tapN++;
      const pn = Y.route.tapSet(x.to.ent, x.to.tap, x.to.tap.z);
      documentState.docVer++;
      const w = pn && asmPortsW(byId(x.to.ent)).find(q => q.part + ':' + q.id === pn);
      if (!w) {
        errs.push('tap');
        continue;
      }
      x.pose = { p: w.p, d: w.d };
    }
    const q = kit.ports(r.parts.find(p => p.id === x.part)).find(q => q.id === x.port);
    const n = x.pose
      ? { port: x.pose }
      : g.nodes.find(n => n.port && n.port.ent === x.to.ent && n.port.port === x.to.port);
    const d = Math.hypot(...asmSub(q.p, n.port.p)),
      a = 180 - rtAngle(q.d, n.port.d);
    mg = Math.max(mg, d);
    ma = Math.max(ma, a);
  }
  if (mg > 1) errs.push('gap ' + mg);
  if (ma > 1.51) errs.push('ang ' + ma);
  for (const l of r.links) for (const e of [l.a, l.b]) if (!r.parts.some(p => p.id === e.part)) errs.push('nolink');
  const fp = asmFreePorts(kit, c).filter(x => !r.ext.some(q => q.part === x.pt.id && q.port === x.q.id));
  if (fp.length) errs.push('free ' + fp.map(x => x.pt.id + ':' + x.q.id));
  for (const x of pkmChecks(kit, c)) errs.push(x.msg);
  for (const x of asmClash(c)) errs.push(x.msg);
  const mn = Math.min(...r.parts.filter(p => p.k === 'run').map(p => p.prm.len));
  return { errs, mg, ma, mn };
}
/** The rough obstacles the sketches were drawn by when the bench was made (hulls 400 mm high): they stay as they were, so that a seed gives the same sketch whatever the solver learns. */
function sk1Env() {
  const env = { walls: Y0().route.env(new Set()).walls, prisms: [], caps: [], slab: null };
  const nm = e => (FIXK[e.kind] || {}).n || e.type;
  const pl = ps => ps.map(p => (p.x != null ? [p.x, p.y] : [p[0], p[1]]));
  for (const o of sewObstacles()) {
    const e = o.e;
    if (o.cls === 'wall' || e.type === 'asm') continue;
    const h = (e.cfg && (+e.cfg.h || +e.cfg.H)) || +e.h || 0;
    let z0 = +e.z || 0,
      z1 = z0 + (h > 0 ? h : e.type === 'col' ? 5000 : 400);
    if (e.type === 'fix' && e.cfg && +e.cfg.z > 0) {
      const zs = [+e.cfg.z, ...portsOf(e).map(q => +q.z || 0)];
      z0 = Math.min(...zs) - 60;
      z1 = Math.max(...zs) + 60;
    }
    env.prisms.push({ id: e.id, n: nm(e), poly: pl(o.poly), z0, z1, soft: o.cls === 'soft' });
  }
  for (const e of S.ents) {
    const X = XT[e.type];
    const hook = X && (e.type === 'duct' ? X.routeBodies : X.frameBodies);
    if (!visible(e) || !hook) continue;
    for (const b of hook(e) || [])
      if (b.poly) env.prisms.push({ id: e.id, n: nm(e), ...b, soft: false });
      else if (b.a) env.caps.push({ id: e.id, n: nm(e), a: b.a, b: b.b, r: b.r });
  }
  const t = lvCur().top == null ? -80 : +lvCur().top;
  env.slab = { z1: t, z0: t - (+lvCur().slab || 200) };
  return env;
}
const Y0 = () => asmSys('polokal');
/** A sketch as a person draws it: straight pieces along the walls, the run a little over the riser branch. */
function mkHuman(Y, rnd, amp) {
  snapBack();
  const xs = mepmXPorts(null, Y).map(x => ({ ...x, ...Y.xport(x.raw) }));
  const seat = x => (x.raw.seat ? x.raw.seat.slice() : x.pw.slice());
  const sinks = xs.filter(x => x.sink && x.conn === 'sock' && Math.abs(x.dir[2]) < 0.1);
  const src = xs.filter(x => !x.sink && x.conn === 'spig' && x.pd >= 40 && byId(x.ent).type === 'fix');
  if (!sinks.length || !src.length) return { err: 'none' };
  const k = 1 + Math.floor(rnd() * Math.min(4, src.length));
  const deep = (lvCur().top || 0) <= -120 && rnd() < 0.6;
  let sk = sinks[Math.floor(rnd() * sinks.length)];
  let B = seat(sk);
  let tapped = rnd() < 0.75;
  if (tapped) {
    const rz = S.ents.find(e => e.id === sk.ent);
    const w = asmW(rz).pt([0, rz.cfg.y, 0]);
    sk = { ...sk, pd: 110 };
    B = [w[0], w[1], 0];
  }
  const pool = src
    .filter(x => x.pd <= sk.pd)
    .sort((a, b) => Math.hypot(a.pw[0] - B[0], a.pw[1] - B[1]) - Math.hypot(b.pw[0] - B[0], b.pw[1] - B[1]))
    .slice(0, 6);
  if (!pool.length) return { err: 'none' };
  const pick = [];
  for (let i = 0; i < k && pool.length; i++) pick.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
  pick.sort((a, b) => b.pd - a.pd);
  {
    const need = Math.min(
      ...pick.map(x => x.pw[2] - (Math.abs(x.pw[0] - B[0]) + Math.abs(x.pw[1] - B[1]) + 500) / x.pd)
    );
    const beh = pick.some(x => (x.pw[0] - B[0]) * sk.dir[0] + (x.pw[1] - B[1]) * sk.dir[1] < 150);
    if (!tapped && (B[2] > need || beh) && rnd() < 0.9) {
      tapped = true;
      const rz = S.ents.find(e => e.id === sk.ent);
      const w = asmW(rz).pt([0, rz.cfg.y, 0]);
      sk = { ...sk, pd: 110 };
      B = [w[0], w[1], 0];
    }
  }
  const nodes = [],
    edges = [];
  let id = 1;
  const N = i => nodes.find(n => n.id === i);
  const add = (p, port) => {
    const n = { id: id++, p: p.slice() };
    if (port) n.port = port;
    nodes.push(n);
    return n.id;
  };
  const link = (a, b) => {
    edges.push({ id: 'e' + id++, a, b });
  };
  const portOf = x => ({
    sink: !!x.sink,
    p: seat(x),
    d: x.dir,
    dn: x.pd,
    n: x.sink ? 'Стояк' : (FIXK[byId(x.ent).kind] || {}).n || byId(x.ent).kind,
    ent: x.ent,
    port: x.port
  });
  const run = (pts, from, to) => {
    let a = from;
    for (const p of pts) {
      const b = add(p);
      link(a, b);
      a = b;
    }
    link(a, to);
  };
  if (tapped) {
    const lens = pick.map(x => x.pw[2] - (Math.abs(x.pw[0] - B[0]) + Math.abs(x.pw[1] - B[1]) + 300) / x.pd - 60);
    B = [B[0], B[1], deep ? (lvCur().top || 0) + 70 : Math.max((lvCur().top || 0) + 80, Math.min(...lens))];
  }
  const sinkId = add(
    B,
    tapped
      ? {
          sink: true,
          p: B,
          d: sk.dir,
          dn: 110,
          n: 'Стояк',
          ent: sk.ent,
          port: null,
          tapsOf: (d, k) => Y.route.taps(sk.ent, d, B[2], k)
        }
      : portOf(sk)
  );
  const step = (p, d, l) => [p[0] + d[0] * l, p[1] + d[1] * l, p[2] + d[2] * l];
  const F = step(B, sk.dir, 250 + rnd() * 150);
  let fId = null;
  const main = [];
  pick.forEach((x, i) => {
    const A = seat(x),
      a = add(A, portOf(x));
    const st = 100 + rnd() * 60;
    const A1 = step(A, x.dir, st);
    const pts = [A1];
    let tgt = F,
      join = null;
    if (i && rnd() < 0.8) {
      // to the main run: the nearest of its level pieces
      let best = null;
      for (const e of edges) {
        const p = N(e.a),
          q = N(e.b);
        if (p.port || q.port) continue;
        const v = asmSub(q.p, p.p);
        const h = Math.hypot(v[0], v[1]);
        if (h < 500 || Math.abs(v[2]) > h * 0.3) continue;
        const t = Math.max(0.25, Math.min(0.75, ((A1[0] - p.p[0]) * v[0] + (A1[1] - p.p[1]) * v[1]) / (h * h)));
        const m = p.p.map((c, j) => c + v[j] * t);
        const d = Math.hypot(m[0] - A1[0], m[1] - A1[1]);
        if (!best || d < best.d) best = { d, m, e };
      }
      if (best) {
        join = best;
        tgt = best.m;
      }
    }
    const L = Math.abs(tgt[0] - A1[0]) + Math.abs(tgt[1] - A1[1]);
    const zr = Math.min(A[2], tgt[2] + L / x.pd + (deep ? 0 : 10));
    if (A[2] - zr > 120) pts.push([A1[0], A1[1], zr]);
    let xf = join ? Math.abs(asmSub(N(join.e.b).p, N(join.e.a).p)[0]) < 1 : rnd() < 0.5;
    {
      const env = mkHuman.env || (mkHuman.env = sk1Env());
      const z = (tgt[2] + zr) / 2,
        own = new Set([x.ent, sk.ent]);
      const bad = f => {
        const c = f ? [A1[0], tgt[1], z] : [tgt[0], A1[1], z];
        return [
          [[A1[0], A1[1], z], c],
          [c, [tgt[0], tgt[1], z]]
        ].reduce(
          (n, [a, b]) =>
            n +
            (Math.hypot(...asmSub(a, b)) < 1
              ? 0
              : routeHits({ a, b, r: x.pd / 2, pipe: true }, env, own).filter(h => !h.soft).length),
          0
        );
      };
      const b0 = bad(xf),
        b1 = join ? 9 : bad(!xf);
      if (b1 < b0) xf = !xf;
      if (Math.min(b0, b1) > 0 && rnd() < 0.85) {
        nodes.splice(
          nodes.findIndex(n => n.id === a),
          1
        );
        return;
      }
    }
    const c = xf ? [A1[0], tgt[1], 0] : [tgt[0], A1[1], 0];
    // a branch comes to the run square: the corner is on the side of the fixture
    const last = pts[pts.length - 1];
    if (Math.hypot(c[0] - last[0], c[1] - last[1]) > 150 && Math.hypot(c[0] - tgt[0], c[1] - tgt[1]) > 150)
      pts.push([c[0], c[1], (last[2] + tgt[2]) / 2]);
    if (join) {
      const j = add(tgt);
      const e = join.e,
        o = e.b;
      e.b = j;
      link(j, o);
      run(pts, a, j);
    } else {
      if (fId == null) {
        fId = add(F);
        link(fId, sinkId);
      }
      run(pts, a, fId);
    }
  });
  if (!nodes.some(n => n.port && !n.port.sink)) return { err: 'none' };
  for (const n of nodes) if (!n.port) n.p = n.p.map(v => v + (rnd() * 2 - 1) * amp);
  return { g: { nodes, edges }, pick: pick.map(x => byId(x.ent).kind) };
}

/**
 * Is the reason p of a chain that was not assembled true, by a calculation of its own: 'yes' | 'no' | '?' (a reason of the form of the bends is not judged).
 * height — the drop from the outlet to the lowest place the riser may take the line at is less than the slope 1/D over the drawn way and 130 mm of the fittings, or the numbers
 * of the reason agree with that drop and with the size of two elbows; clash — the body named
 * does stand in the object named (by points 10 mm apart) and the object is by the drawn way.
 */
function truth(p, g, env) {
  const N = new Map(g.nodes.map(n => [n.id, n]));
  const e = g.edges.find(e => e.id === p.edges[0]);
  if (p.code === 'height') {
    const leaf = g.nodes.find(n => n.port && !n.port.sink && Math.hypot(...asmSub(n.port.p, p.p)) < 1);
    if (!leaf) return 'no';
    const T = routeTree(g).trees.find(t => t.order.includes(leaf.id));
    if (!T) return 'no';
    let L = 0,
      id = leaf.id;
    for (let u = T.up.get(id); u; u = T.up.get(id)) {
      const a = N.get(id).p,
        b = N.get(u.node).p;
      L += Math.hypot(a[0] - b[0], a[1] - b[1]);
      id = u.node;
    }
    const S = N.get(T.sink).port,
      d = leaf.port.dn;
    const z = S.tapsOf ? Math.min(...S.tapsOf(d, []).flatMap(t => t.ts.map(q => q[0]))) : S.p[2];
    // a branch: its line cannot be lower than the lowest place of the riser, what it has is no more than that
    const have = leaf.port.p[2] - z;
    if (have < L / d + 130) return 'yes';
    // the slope alone would do: the height is taken by the elbows of a drop (two elbows 87,5° one in another: 243 mm for DN110, 134 mm for DN50) — the numbers of the message have to agree
    return p.have <= have + 15 && p.have + p.mm <= (L / d) * 1.4 + 260 ? 'yes' : 'no';
  }
  if (p.code === 'clash') {
    if (!p.body) return '?';
    const b = p.body,
      o = [...env.caps, ...env.prisms, ...env.walls].find(o => o.id === p.obj && (o.a ? 1 : 1));
    if (!o) return /эскиза|Своя|Плита/.test(p.msg) ? '?' : 'no';
    let deep = -1e9;
    const n = Math.max(2, Math.ceil(Math.hypot(...asmSub(b.a, b.b)) / 10));
    const objs = [...env.caps, ...env.prisms].filter(q => q.id === p.obj);
    if (!objs.length) return '?';
    for (let i = 0; i <= n; i++) {
      const q = [0, 1, 2].map(k => b.a[k] + ((b.b[k] - b.a[k]) * i) / n);
      for (const c of objs) {
        let dd;
        if (c.a) dd = rtSegDist(q, c.a, c.b) - c.r;
        else {
          let inn = false,
            m = 1e9;
          const P = c.poly;
          for (let x = 0, y = P.length - 1; x < P.length; y = x++) {
            if (
              P[x][1] > q[1] !== P[y][1] > q[1] &&
              q[0] < ((P[y][0] - P[x][0]) * (q[1] - P[x][1])) / (P[y][1] - P[x][1]) + P[x][0]
            )
              inn = !inn;
            m = Math.min(m, rtSegDist([q[0], q[1], 0], [...P[x], 0], [...P[y], 0]));
          }
          const hz = inn ? 0 : m,
            vz = Math.max(0, c.z0 - q[2], q[2] - c.z1);
          dd = Math.hypot(hz, vz);
        }
        deep = Math.max(deep, b.r - dd);
      }
    }
    return deep > 1 ? 'yes' : 'no';
  }
  if (p.code === 'dn') return 'yes';
  if (p.code === 'short') return p.mm < p.need ? 'yes' : 'no';
  return '?';
}
/** Runs n sketches of the open demo with the seeds from s0 and prints the table; returns the sums. */
function sk1Run(demo, n, s0) {
  const Y = asmSys('polokal'),
    R = routeSeries(Y);
  for (let i = S.ents.length - 1; i >= 0; i--)
    if (S.ents[i].type === 'pipe' && S.ents[i].gen === 'sewer') S.ents.splice(i, 1);
  snapTake();
  const t = {
    demo,
    sketches: 0,
    whole: 0,
    lines: 0,
    built: 0,
    far: 0,
    errors: 0,
    repeat: 0,
    yes: 0,
    no: 0,
    unknown: 0,
    gap: 0,
    ang: 0,
    shift: 0,
    shiftMax: 0,
    elbows: 0,
    cut: 0,
    maxMs: 0,
    ms: 0,
    codes: {}
  };
  for (let i = 0; i < n; i++) {
    const rnd = sk1Rng(s0 + i);
    const s = mkHuman(Y, rnd, 150 * rnd());
    if (s.err) continue;
    const env = Y.route.env(new Set());
    const js = JSON.stringify(s.g.nodes.map(q => q.p));
    const cp = () => {
      const u = process.cpuUsage();
      return (u.user + u.system) / 1000;
    };
    const t0 = cp();
    const r = routeSolve(R, s.g, env, {});
    const ms = cp() - t0;
    if (t.sketches % 5 === 0) {
      const r2 = routeSolve(R, s.g, env, {});
      if (JSON.stringify([r.parts, r.links, r.probs]) !== JSON.stringify([r2.parts, r2.links, r2.probs])) {
        t.repeat++;
        console.log('REPEAT differs', demo, i);
      }
    }
    if (js !== JSON.stringify(s.g.nodes.map(q => q.p))) {
      t.errors++;
      console.log('the sketch was changed', i);
    }
    t.sketches++;
    t.ms += ms;
    t.maxMs = Math.max(t.maxMs, ms);
    const all = s.g.nodes.filter(q => q.port && !q.port.sink).length,
      ok = r.chains.filter(c => c.ok).length;
    t.lines += all;
    t.built += ok;
    if (ok === all) t.whole++;
    for (const c of r.chains)
      if (c.ok) {
        t.shift += c.shift;
        t.shiftMax = Math.max(t.shiftMax, Math.round(c.shift));
        if (c.shift > 150) t.far++;
      }
    t.elbows += r.parts.filter(p => p.prm.len == null).length;
    t.cut += r.notes.filter(n => n.code === 'soft' && n.what).length;
    for (const p of r.probs) {
      if (p.code === 'parent') continue;
      t.codes[p.code] = (t.codes[p.code] || 0) + 1;
      const v = truth(p, s.g, env);
      t[v === '?' ? 'unknown' : v]++;
      if (v === 'no') console.log('REASON not confirmed', demo, i, p.msg);
    }
    const v = verify(Y, R, r, s.g);
    t.gap = Math.max(t.gap, v.mg);
    t.ang = Math.max(t.ang, v.ma);
    if (v.errs.length) {
      t.errors++;
      console.log('ERRORS', demo, i, v.errs.slice(0, 3).join(' ; '));
    }
  }
  t.shift = Math.round(t.shift / Math.max(1, t.built));
  t.elbows = +(t.elbows / Math.max(1, t.built)).toFixed(2);
  t.ms = Math.round(t.ms / Math.max(1, t.sketches));
  t.maxMs = Math.round(t.maxMs);
  t.gap = +t.gap.toFixed(3);
  t.ang = +t.ang.toFixed(2);
  console.log(JSON.stringify(t));
  return t;
}
