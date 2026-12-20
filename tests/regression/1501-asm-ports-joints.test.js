// The port of an assembly part and the registry of the joint rules (blocks/assembly/asm-ports.js): the common record of a port is a superset of what the kinds
// already give (a collector part: thr / pd / sys; a model of the library: id, n, p, dir, s, d and meta.pipe kind / stop); asmJoint / asmJointOf — «ok», «via»
// (through a transition part with its article), «bad» (and why), «free» (no rule); a rule of a medium goes before a common one; the registry of the systems.
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    // --- 1. the port of a collector part: the old fields stay, the common ones are added
    const bar = mpNew('bar', {});
    const q = mpPorts(bar).find(x => x.id === 'S');
    const p = asmPort(q);
    ok(p.id === 'S' && p.thr === q.thr && p.pd === q.pd && p.sys === q.sys, 'the fields of the kind stay');
    ok(p.conn === 'thr' && p.size === q.thr && p.med === 'hvs' && p.flow === 'any' && p.stop === 0 && p.closed === false, 'the common fields: ' + JSON.stringify(p));
    const pe = asmPort(mpPorts(mpNew('pipe', { d: 20 }))[0]);
    ok(pe.conn === 'pipe' && pe.size === 20, 'a plain pipe end: ' + JSON.stringify(pe));
    ok(asmPort(p) === p, 'a port that is already common is returned as it is');
    // --- 2. the port of a model of the library (POLO-KAL NG): the socket stands where the pipe stops
    const Y = asmSys('polokal'),
      kit = Y.kit;
    const el = pkFind('elbow', mt => mt.dn.a === 50 && mt.ang === 45);
    const pt = kit.make('lib', { prm: { rec: el.id } });
    const ps = kit.ports(pt).map(asmPort);
    const a = ps.find(x => x.id === 'a'),
      b = ps.find(x => x.id === 'b');
    ok(a.conn === 'spig' && b.conn === 'sock' && a.med === 'k' && b.med === 'k' && a.size === 50 && b.size === 50, 'kinds of the ports: ' + JSON.stringify([a.conn, b.conn, a.size]));
    const rb = el.ports.find(x => x.id === 'b'),
      st = el.meta.pipe.find(x => x.id === 'b').stop;
    ok(b.stop === st && st > 40, 'the stop of the socket is the stop of the record: ' + b.stop);
    ok(Math.hypot(b.tip[0] - rb.p[0], b.tip[1] - rb.p[1], b.tip[2] - rb.p[2]) < 0.01, 'the mouth of the socket is the port of the record');
    ok(Math.abs(Math.hypot(b.tip[0] - b.p[0], b.tip[1] - b.p[1], b.tip[2] - b.p[2]) - st) < 0.01, 'the port stands on the bottom of the socket');
    ok(a.stop === 0 && Math.hypot(a.p[0] - a.tip[0], a.p[1] - a.tip[1], a.p[2] - a.tip[2]) < 1e-9, 'a plain end stands at its tip');
    // --- 3. the rules: ok, via with the article, bad with the reason
    const port = (conn, d, med = 'k') => ({ id: 'x', p: [0, 0, 0], d: [1, 0, 0], kind: conn, pd: d, sys: med, stop: 40 });
    let j = asmJointOf(port('sock', 50), port('spig', 50));
    ok(j.st === 'ok' && j.seat === 40, 'a plain end in a socket of the same DN: ' + JSON.stringify(j.st));
    j = asmJointOf(port('spig', 50), port('sock', 50));
    ok(j.st === 'ok', 'the order of the pair does not matter');
    j = asmJointOf(port('sock', 110), port('spig', 50));
    const red = pkFind('reducer', mt => mt.dn.a === 110 && mt.dn.b === 50);
    ok(j.st === 'via' && j.via.art === red.art && /DN110/.test(j.why) && /DN50/.test(j.why), 'another DN: through the reducer of the series, with its article: ' + JSON.stringify(j.via));
    j = asmJointOf(port('sock', 110), port('spig', 40));
    ok(j.st === 'bad' && /перехода DN110×DN40 в серии нет/.test(j.why), 'no reducer for the pair: ' + j.why);
    // the verdict names the part an operation puts between by itself: the plain end `a` of the reducer stands in the socket, its socket `b` takes the pipe
    j = asmJointOf(port('sock', 110), port('spig', 50));
    ok(j.via.part.prm.rec === red.id && j.via.part.a === 'a' && j.via.part.b === 'b', 'the reducer as a part: ' + JSON.stringify(j.via.part));
    j = asmJointOf(port('spig', 50), port('sock', 110));
    ok(j.st === 'via' && j.via.part.a === 'b' && j.via.part.b === 'a', 'for the other order of the pair its ports are swapped');
    // a larger plain end does not go into a smaller socket: the reducers of the series do not narrow the line along the flow
    j = asmJointOf(port('sock', 50), port('spig', 110));
    ok(j.st === 'bad' && /не входит в раструб DN50/.test(j.why) && /сужение/.test(j.why), 'no narrowing: ' + j.why);
    j = asmJointOf(port('sock', 110), port('spig', 90));
    ok(j.st === 'via' && /PKRK/.test(j.via.name), 'DN110 × DN90: the short reducer: ' + j.via.name);
    j = asmJointOf(port('spig', 50), port('spig', 50));
    const cp = pkFind('coupling', mt => mt.dn.a === 50);
    ok(j.st === 'via' && j.via.art === cp.art && j.via.part.kind === 'lib' && j.via.part.prm.rec === cp.id, 'two plain ends: through the coupling: ' + JSON.stringify(j.via));
    j = asmJointOf(port('sock', 50), port('sock', 50));
    ok(j.st === 'bad' && /Раструб в раструб/.test(j.why), 'a socket into a socket: ' + j.why);
    // --- 4. a pair without a rule is not judged; a rule of the medium goes before a common one; the same pair replaces the rule
    ok(asmJointOf(port('flange', 100, 'air'), port('nipple', 100, 'air')).st === 'free', 'no rule: free');
    ok(asmJointOf(port('sock', 50, 'x9'), port('spig', 40, 'x9')).st === 'free', 'the rule of the sewer does not judge another medium');
    asmJoint({ a: 'tA', b: 'tB', test: () => ({ st: 'bad', why: 'общее' }) });
    asmJoint({ a: 'tA', b: 'tB', med: 'm1', test: () => ({ st: 'ok' }) });
    ok(asmJointOf(port('tA', 1, 'm1'), port('tB', 1, 'm1')).st === 'ok', 'the rule of the medium first');
    ok(asmJointOf(port('tA', 1, 'm2'), port('tB', 1, 'm2')).why === 'общее', 'the common rule for the other media');
    const n0 = asmJoints().length;
    asmJoint({ a: 'tB', b: 'tA', test: () => ({ st: 'ok' }) });
    ok(asmJoints().length === n0 && asmJointOf(port('tA', 1, 'm2'), port('tB', 1, 'm2')).st === 'ok', 'the same pair replaces the rule');
    // the thread rule of the node
    const thr = t => ({ id: 'x', p: [0, 0, 0], d: [1, 0, 0], thr: t, sys: 'hvs' });
    ok(asmJointOf(thr('1″'), thr('1″')).st === 'ok', 'the same thread');
    j = asmJointOf(thr('1″'), thr('3/4″'));
    ok(j.st === 'bad' && j.why === 'Не совпадает резьба' && j.sa === '1″' && j.sb === '3/4″', 'another thread: ' + JSON.stringify(j.why));
    ok(asmJointOf(thr('1″'), { id: 'x', p: [0, 0, 0], d: [1, 0, 0], pd: 20, sys: 'hvs' }).st === 'free', 'a thread and a plain end are not judged (as before)');
    // --- 5. the systems
    ok(JSON.stringify(asmSystems().slice(0, 2)) === '["mf","polokal"]', 'the systems: ' + asmSystems());
    ok(Y.med === 'k' && Y.sec === 'Канализация' && Y.var === 'k' && typeof Y.stock === 'function', 'the record of the sewer system');
    const pal = Y.palette();
    ok(pal.filter(x => x.kind === 'lib').length >= 60 && pal.filter(x => x.kind === 'run').length === 4, 'the palette: fittings and pipes by DN: ' + pal.length);
    ok(pal.every(x => x.kind === 'run' || /^\d{5}$/.test(x.art)), 'every fitting of the palette has its article');
    ok(asmSys('nope') === null, 'an unknown system');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack || err);
  }
}, 0);
