// The direction of the sewer outlet of a fixture an assembly starts from (plumbing/asm-sewer-mep.js: pkmXPort) for turned fixtures — 0 / 90 / 180 /
// 270° and an arbitrary angle; a toilet, a sink, a bath, a shower tray, a riser: an outlet over the floor at the origin of the fixture looks back into
// the wall the fixture stands at (its own −y, turned with the fixture), an outlet off the origin looks outward from it, an outlet in the floor — down.
// A port that names its direction itself (the installation of a wall-hung toilet) keeps it.
// An elbow started from the outlet of a turned toilet stands on the outlet with its socket.
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    window.__legacySample = false;
    S.ents.length = 0;
    documentState.docVer++;
    const Y = asmSys('polokal');
    const F = (kind, rot, cfg) =>
      addEnt({
        type: 'fix',
        kind,
        p: P(2000, 3000),
        rot,
        cfg: { ...FIXK[kind].cfg(), ...(cfg || {}) },
        layer: 'Сантехника'
      });
    const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-6;
    const rots = [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2, (37 * Math.PI) / 180];
    let n = 0;
    const base = new Map();
    for (const kind of ['wcfloor', 'wcinst', 'sink', 'ksink', 'bath', 'shower', 'washer', 'riserK'])
      for (const rot of rots) {
        const f = F(kind, rot);
        documentState.docVer++;
        const w = entPorts(f).find(q => q.s === 'k');
        ok(w, kind + ': has a sewer port');
        const k = Y.xport(w);
        // the frame of the fixture in the level, measured by its own function of placing
        const o = LP(f, 0, 0),
          ex = LP(f, 1, 0),
          ey = LP(f, 0, 1);
        ok(Math.abs(Math.hypot(ex.x - o.x, ex.y - o.y) - 1) < 1e-9, 'the frame is a turn');
        const off = [w.p.x - f.p.x, w.p.y - f.p.y];
        const dl = w.dirW ? Math.hypot(...w.dirW) : 0;
        const want =
          dl > 1e-6
            ? w.dirW.map(v => v / dl)
            : Math.hypot(...off) > 1
              ? [off[0] / Math.hypot(...off), off[1] / Math.hypot(...off), 0]
              : w.z - (f.z || 0) > 30
                ? [-(ey.x - o.x), -(ey.y - o.y), 0]
                : [0, 0, -1];
        ok(
          near(k.dir, want),
          `${kind} at ${Math.round((rot * 180) / Math.PI)}°: the outlet looks ${k.dir.map(v => v.toFixed(3))}, expected ${want.map(v => v.toFixed(3))}`
        );
        ok(
          Math.abs(Math.hypot(...k.dir) - 1) < 1e-9 &&
            k.conn === (kind === 'riserK' ? 'sock' : 'spig') &&
            k.sink === (kind === 'riserK'),
          kind + ': the kind of the joint'
        );
        // the same outlet of the same fixture turned by the angle is the outlet of the unturned one turned by the angle. The unturned one is measured
        // as a fixture of its own (the angle 0 comes first): a copy of the turned fixture put beside it would not do for a washer — the side of its
        // connections is the side with more free wall (wmSides0), and the copy would see the turned fixture itself as an obstacle (at 270° it does)
        if (!rot) base.set(kind, { dir: k.dir.slice(), off: [w.p.x - f.p.x, w.p.y - f.p.y] });
        else {
          const k0 = base.get(kind);
          const c = Math.cos(rot),
            s = Math.sin(rot);
          ok(
            near(k.dir, [k0.dir[0] * c - k0.dir[1] * s, k0.dir[0] * s + k0.dir[1] * c, k0.dir[2]]),
            `${kind}: the direction turns with the fixture (${Math.round((rot * 180) / Math.PI)}°)`
          );
          ok(
            Math.hypot(off[0] - (k0.off[0] * c - k0.off[1] * s), off[1] - (k0.off[0] * s + k0.off[1] * c)) < 1e-6,
            `${kind}: the outlet itself turns with the fixture (${Math.round((rot * 180) / Math.PI)}°)`
          );
        }
        n++;
        eraseIds([f.id]);
      }
    ok(n === 40, 'eight fixtures by five angles');
    // an elbow from the outlet of a toilet turned by 127°: its socket takes the outlet, the outlet stands in it
    const wc = F('wcfloor', (127 * Math.PI) / 180);
    documentState.docVer++;
    const x = mepmXPorts(null, Y)
      .map(q => ({ ...q, ...(k => ({ conn: k.conn, dw: k.dir }))(Y.xport(q.raw)) }))
      .find(q => q.ent === wc.id);
    const m = pkFind('elbow', mt => mt.dn.a === 110 && mt.ang === 87.5);
    const r = mepmStartAt(Y, null, { kind: 'lib', prm: { rec: m.id }, n: m.name }, x, 0, 0, 'К1');
    const sock = Y.kit.ports(r.part).find(q => q.kind === 'sock');
    const W = asmW(r.e);
    const back = W.vec(sock.d).map(v => -v);
    ok(
      Math.hypot(back[0] - x.dw[0], back[1] - x.dw[1], back[2] - x.dw[2]) < 1e-3 && asmDocks(r.e)[0].gap < 1,
      'the socket of the elbow looks against the outlet of the turned toilet and holds it: ' +
        JSON.stringify([back, x.dw, asmDocks(r.e)[0].gap])
    );
    ok(Math.abs(Y.kit.ports(r.part).find(q => q.id === r.next.port).d[2]) < 0.02, 'and its free end is level');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack || err);
  }
}, 0);
