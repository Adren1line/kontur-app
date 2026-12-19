// The docking of an assembly with the ports of other elements by the id of the element and the name of the port (routing: portHooks.ent, entPorts,
// entPortAt — the extension of portHooks.ext): the ports of a fixture and of a riser have stable names; an assembly docks its free port with one; the
// docking survives a move of both together and is reported as torn when the fixture goes away or is deleted; the free ports of an assembly are connection
// points for the pipe command and for other assemblies.
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    window.__legacySample = false;
    S.ents.length = 0;
    documentState.docVer++;
    const wt = S.wtypes[0].id;
    const W = (ax, ay, bx, by) => addEnt({ type: 'wall', a: P(ax, ay), b: P(bx, by), th: 200, h: 2700, z: 0, wt, layer: 'Стены' });
    W(0, 0, 3000, 0);
    W(3000, 0, 3000, 2400);
    W(3000, 2400, 0, 2400);
    W(0, 2400, 0, 0);
    const F = (kind, x, y, rot) => addEnt({ type: 'fix', kind, p: P(x, y), rot, cfg: FIXK[kind].cfg(), layer: 'Сантехника' });
    const sink = F('sink', 900, 100, Math.PI);
    const riser = F('riserK', 2700, 150, Math.PI);
    documentState.docVer++;
    // --- 1. the ports of an element with stable names
    const sp = entPorts(sink);
    ok(sp.length >= 3 && sp.every(q => typeof q.id === 'string'), 'the ports of the sink are named: ' + sp.map(q => q.id));
    ok(new Set(sp.map(q => q.id)).size === sp.length, 'the names are unique');
    const sk = sp.find(q => q.s === 'k');
    ok(sk.id === 'k' && sk.fix === sink, 'the sewer outlet of the sink is «k»');
    ok(entPortAt(sink.id, 'k') && Math.abs(entPortAt(sink.id, 'k').z - sk.z) < 1e-9, 'a port by the id of the element and its name');
    ok(entPortAt(sink.id, 'nope') === null && entPortAt(99999, 'k') === null, 'a missing port / element');
    const rp = entPorts(riser).filter(q => q.s === 'k');
    ok(rp.length >= 1 && rp[0].id === 'k' && (rp.length < 2 || rp[1].id === 'k2'), 'the tees of the riser: k, k2 …: ' + rp.map(q => q.id));
    // the old readers are not touched: the ports of a fixture are not doubled among the instance ports
    ok(allInstPorts().every(q => q.inst !== sink && q.fix !== sink), 'portHooks.ext did not get the fixtures (no doubled snaps)');
    // --- 2. an assembly whose pipe ends at the outlet of the sink
    const Y = asmSys('polokal'),
      kit = Y.kit;
    const e = asmAdd('polokal', {
      name: 'К1',
      p: P(sk.p.x, sk.p.y),
      z: sk.z,
      fill(a) {
        // a pipe DN40 from the outlet along the wall: its socket takes the outlet of the sink
        asmLine(Y, a, [500, 0, 0], [0, 0, 0], 40);
      }
    });
    const pipe = e.parts[e.parts.length - 1];
    const ref = { part: pipe.id, port: 'b' };
    const before = asmChecks(e).filter(c => /открыт/.test(c.msg)).length;
    ok(before === 2, 'two open ports before the docking');
    // the ports of the assembly are connection points for the pipe command (portHooks.ext) and have names
    const mine = allInstPorts().filter(q => q.inst === e);
    ok(mine.length === 2 && mine.every(q => q.port && q.s === 'k' && q.d === 40 && /^p.+:[ab]$/.test(q.id)), 'the free ports of the assembly are offered to the pipe command: ' + JSON.stringify(mine.map(q => [q.id, q.d])));
    ok(entPorts(e).length === 2 && entPortAt(e.id, mine[0].id), 'and are found by the id of the assembly and the name «part:port»');
    // docking by the nearest port
    const depth = documentState.undoS.length;
    let r;
    asmDo(e, a => {
      r = asmDockNear(a, ref, 10);
    });
    ok(r.ok && r.to.ent === sink.id && r.to.port === 'k', 'docked with the outlet of the sink: ' + JSON.stringify(r));
    ok(documentState.undoS.length === depth + 1, 'the docking is one undo step');
    ok(JSON.stringify(e.ext) === JSON.stringify([{ part: pipe.id, port: 'b', to: { ent: sink.id, port: 'k' } }]), 'kept by the id and the name: ' + JSON.stringify(e.ext));
    ok(!asmDock(e, ref, sink.id, 'k').ok, 'a docked port is busy');
    ok(!asmDock(e, { part: pipe.id, port: 'a' }, sink.id, 'nope').ok, 'no such port on the element');
    ok(asmChecks(e).filter(c => /открыт/.test(c.msg)).length === 1, 'a docked port is not open');
    ok(allInstPorts().filter(q => q.inst === e).length === 1, 'and is not offered to the pipes any more');
    ok(asmDocks(e)[0].gap < 1 && asmSummary(e).docks === 1, 'the state of the docking: the outlet stands in the socket: ' + asmDocks(e)[0].gap);
    // --- 3. the docking is by the id, not by the place: the two moved together stay docked, the fixture moved alone tears it
    const g0 = asmDocks(e)[0].gap;
    sink.p = P(sink.p.x + 400, sink.p.y);
    e.p = P(e.p.x + 400, e.p.y);
    documentState.docVer++;
    ok(Math.abs(asmDocks(e)[0].gap - g0) < 0.01 && !asmChecks(e).some(c => /стыковка/.test(c.msg)), 'moved together: still docked');
    sink.p = P(sink.p.x + 300, sink.p.y);
    documentState.docVer++;
    const torn = asmChecks(e).filter(c => /стыковка разорвана — порт ушёл на 300 мм/.test(c.msg));
    ok(torn.length === 1 && torn[0].sev === 'warn' && torn[0].part === pipe.id, 'the fixture moved away: the docking is reported as torn: ' + JSON.stringify(asmChecks(e).map(c => c.msg)));
    ok(validate().some(i => i.id === e.id && /К1: .*стыковка разорвана/.test(i.msg)), 'in the project checks too');
    sink.p = P(sink.p.x - 300, sink.p.y);
    documentState.docVer++;
    ok(!asmChecks(e).some(c => /стыковка/.test(c.msg)), 'back in place: docked again (nothing was lost)');
    // the fixture is deleted: the docking has no port
    eraseIds([sink.id]);
    documentState.docVer++;
    ok(asmChecks(e).some(c => /стыковка разорвана — элемент или его порт удалён/.test(c.msg)), 'the fixture is deleted: reported');
    ok(asmUndock(e, ref) && e.ext.length === 0 && !asmUndock(e, ref), 'undocking');
    // --- 4. an assembly docks with another assembly; docked elements are not an intersection
    const o = asmAdd('polokal', {
      name: 'К2',
      p: P(e.p.x + 504.5, e.p.y),
      z: e.z,
      fill(a) {
        asmLine(Y, a, [300, 0, 0], [0, 0, 0], 40);
      }
    });
    // the socket of К2 stands on the plain end of К1 (the start of its pipe at x = 500 of its axes)
    const oref = { part: o.parts[0].id, port: 'b' };
    const far = asmPortsW(e).find(q => q.id === 'a');
    const got = asmDockNear(o, oref, 10);
    ok(got.ok && got.to.ent === e.id && got.to.port === far.part + ':a', 'an assembly docks with the port of another assembly: ' + JSON.stringify(got));
    ok(asmClashOthers(o).length === 0, 'the docked assembly is not an intersection');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack || err);
  }
}, 0);
