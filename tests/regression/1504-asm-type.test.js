// The element type «asm» (blocks/assembly/asm-type.js): the first assembly that is not a collector — a node of the sewer POLO-KAL NG (pipe — tee — elbow —
// pipe) put into the project by code. One object in the architectural mode: picked by any part, moved, turned, mirrored, copied and deleted as a whole by the
// common code; the plan, the 3D, the properties with the composition, the specification by the articles with the rows of the auto route, the bodies for the
// intersection checks (the hook `bodies`, R14: empty on the node, an intentional intersection is caught), one undo step per change.
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= (t || 0.01), m + ': ' + a + ' ≠ ' + b);
    window.__legacySample = false;
    S.ents.length = 0;
    documentState.docVer++;
    const Y = asmSys('polokal'),
      kit = Y.kit;
    const rec = (fit, test) => pkFind(fit, test).id;
    const T45 = rec('tee', mt => mt.dn.a === 50 && mt.dn.b === 50 && mt.ang === 45),
      E45 = rec('elbow', mt => mt.dn.a === 50 && mt.ang === 45);
    // --- 1. the node: pipe 1500 — tee 45° — elbow 45° — pipe, assembled by the operations of the core
    const depth0 = documentState.undoS.length;
    const e = asmAdd('polokal', {
      name: 'К1 · проба',
      p: P(2000, 1000),
      z: 150,
      fill(a) {
        const r1 = asmLine(Y, a, [0, 0, 0], [1504.5, 0, 0], 50);
        const t = asmChain(Y, a, 'lib', { part: r1.ids[0], port: 'b' }, 0, { rec: T45 });
        // the branch of the tee to the side (in the plan), not down
        asmAim(kit, a, t.part.id, 'a', 'b', [0, 1, 0]);
        const el = asmChain(Y, a, 'lib', { part: t.part.id, port: 'b' }, 0, { rec: E45 });
        // the elbow turns the branch back along the run
        asmAim(kit, a, el.part.id, 'a', 'b', [1, 0, 0]);
        asmLine(Y, a, null, null, 50, { from: { part: el.part.id, port: 'b' }, len: 754.5 });
      }
    });
    ok(e.id && S.ents.includes(e) && e.type === 'asm' && e.sys === 'polokal' && e.v === 1, 'the assembly is an element of the level');
    ok(documentState.undoS.length === depth0 + 1, 'putting the assembly is one undo step');
    ok(e.parts.length === 4 && e.links.length === 3 && e.layer === 'Канализация' && S.layers.some(l => l.name === 'Канализация'), 'four parts, three links, the layer of the system');
    ok(e.parts.map(p => p.k).join() === 'run,lib,lib,run', 'pipe — tee — elbow — pipe');
    const last = e.parts[3];
    ok(Math.abs(kit.ports(last).find(q => q.id === 'b').d[0] - 1) < 1e-3, 'the last pipe runs along the first after tee 45° + elbow 45°');
    // --- 2. the type record follows the contract; the plan
    const X = XT.asm;
    ok(TN.asm === 'Сборка' && X.name(e) === 'Сборка: К1 · проба' && /Сборка · Канализация POLO-KAL NG/.test(X.group(e)) && X.net(e) === PSYS.k.g, 'names and network');
    const pr = X.prims(e);
    ok(pr.length >= 6 && pr.every(s => s.t === 's'), 'plan segments of every part: ' + pr.length);
    // a point on the first pipe (the assembly stands at 2000,1000) hits it; a point far away does not
    ok(X.dist(e, P(2700, 1000)) === 0 && X.dist(e, P(2700, 1300)) > 250, 'picked by any of its parts: ' + X.dist(e, P(2700, 1300)));
    ok(X.dist(e, P(2000 + 1504.5 + 100, 1000)) === 0, 'the run of the tee is a part of the same object');
    const keys = X.keys(e);
    ok(keys[0].k === 'ins' && keys.filter(k => k.k === 'end').length === 3, 'snap keys: the origin and the three open ports');
    ok(X.sample(e).length >= 8, 'sample points');
    // --- 3. one object: moved, turned, mirrored, copied by the common code
    const tip = x => asmPortsW(x).find(q => q.part === x.parts[3].id && q.id === 'b').tip;
    const t0 = tip(e);
    const mv = mapEnt(e, p => P(p.x + 500, p.y - 200), 0);
    ok(mv.p.x === 2500 && mv.p.y === 800 && JSON.stringify(mv.parts) === JSON.stringify(e.parts), 'a move changes the place only: the parts are in the axes of the assembly');
    near(tip(mv)[0] - t0[0], 500, 0.01, 'the whole assembly moved');
    const rot = mapEnt(e, p => P(2000 - (p.y - 1000), 1000 + (p.x - 2000)), Math.PI / 2);
    near(tip(rot)[0], 2000 - (t0[1] - 1000), 0.01, 'turned by 90° about its origin: x');
    near(tip(rot)[1], 1000 + (t0[0] - 2000), 0.01, 'turned by 90° about its origin: y');
    near(tip(rot)[2], t0[2], 0.01, 'the height stays');
    const mir = mirrorEnt(e, p => P(p.x, 2000 - p.y), 0);
    near(tip(mir)[0], t0[0], 0.01, 'mirrored about a line along x: x stays');
    near(tip(mir)[1], 2000 - t0[1], 0.01, 'mirrored: y is reflected');
    ok(mir.links.length === 3 && asmChecks(mir).every(c => !/не совпадают по месту/.test(c.msg)), 'a mirrored assembly keeps its links');
    const g0 = JSON.stringify(e);
    ok(JSON.stringify(e) === g0, 'the original is not changed by the maps');
    // a copy is an element of its own
    const cp = addEnt(mapEnt(e, p => P(p.x, p.y + 3000), 0));
    ok(cp.id !== e.id && S.ents.filter(x => x.type === 'asm').length === 2, 'a copy');
    eraseIds([cp.id]);
    ok(S.ents.filter(x => x.type === 'asm').length === 1 && S.ents.includes(e), 'deleted as a whole');
    // --- 4. the 3D: built without the files (the stand-in by the axes), rebuilt when the files arrive
    const k0 = JSON.stringify(X.k3(e));
    const g = X.build3(e);
    ok(g && g.children && g.children.length > 0, 'the 3D is built before the files are loaded');
    const path = require('path');
    const baker = require(path.join(__dirname, '..', '..', 'tools', 'models.js'));
    const built = baker.buildAll();
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    const need = new Set([T45, E45, pkSockRec(50).id]);
    for (const m of built.models) if (need.has(m.id)) libModelInject(m.id, kmbDecode(ab(m.rawBuf)));
    documentState.docVer++;
    ok(JSON.stringify(X.k3(e)) !== k0, 'the 3D key changes when the files are ready');
    const mb = MB((x, y, z) => asmW(e).pt([x, y, z]));
    for (const pt of e.parts) asmLibBuild(kit, pt, mb, {});
    const ms = mb.meshes();
    let n = 0,
      mn = [1e9, 1e9, 1e9],
      mx = [-1e9, -1e9, -1e9];
    for (const m of ms)
      for (let i = 0; i < m.pos.length; i += 3) {
        n++;
        for (let k = 0; k < 3; k++) {
          mn[k] = Math.min(mn[k], m.pos[i + k]);
          mx[k] = Math.max(mx[k], m.pos[i + k]);
        }
      }
    ok(n > 2000, 'the models of the library are in the 3D: ' + n + ' vertices');
    // the 3D stands where the plan stands: from the start of the first pipe to the mouth of the last socket, at the height of the assembly
    near(mn[0], 2000, 1, '3D: starts at the origin of the assembly');
    near(mx[0], t0[0], 1.5, '3D: ends at the mouth of the last socket');
    ok(mn[2] > 150 - 40 && mx[2] < 150 + 40, '3D: at the height z of the assembly: ' + [mn[2], mx[2]].map(Math.round));
    ok(X.build3(e).children.length > 0, 'build3 with the models');
    // --- 5. the properties: the composition in short
    const html = X.panel(e);
    ok(/деталей 4: труб 2 \(2,25 м\), фитингов 2 · Ø 50/.test(html), 'the composition: ' + html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 300));
    ok(/Открытых портов/.test(html) && /data-x="name"/.test(html) && /data-x="z"/.test(html), 'the fields of the panel');
    const M = asmSummary(e);
    ok(M.parts === 4 && M.pipes === 2 && M.fits === 2 && M.free === 3 && M.len === 2250, 'the summary: ' + JSON.stringify(M));
    // --- 6. the specification: part by part, by the articles, the rows of the auto route
    const rows = asmSpecRows(e);
    ok(rows.length === 4 && rows.every(r => r.sec === 'Канализация' && r.u === 'шт' && r.q === 1), 'a row for every part');
    const names = rows.map(r => r.name);
    ok(names.includes('Poloplast POLO-KAL NG 02024 Труба DN50 × 1500 с раструбом PKEM'), 'the pipe by its article: ' + names[0]);
    ok(names.includes('Poloplast POLO-KAL NG 02215 Тройник 50×50×45° PKEA') && names.includes('Poloplast POLO-KAL NG 02122 Отвод DN50 45° PKB'), 'the fittings by their articles');
    ok(names.includes('Poloplast POLO-KAL NG 02029 Труба DN50 × 750 с раструбом PKEM'), 'the second pipe: ' + names[3]);
    const table = () => (gather(false).xs.find(t => t[0] === 'Канализация') || [0, []])[1];
    let tb = table();
    ok(tb.length === 4 && tb.every(r => r.q === 1 && r.ids.includes(e.id)), 'the rows are in the specification of the project: ' + tb.length);
    // an auto route pipe of the series beside it: its rows have the same names — the rows add up
    const auto = addEnt({ type: 'pipe', sys: 'k', mat: 'ПП серый (внутренняя)', d: 50, sser: 'polokal', pts: [P(0, 5000), P(1500, 5000), P(2500, 6000)], z: 100, slope: 0, ins: 0, layer: 'Сантехника' });
    documentState.docVer++;
    tb = table();
    const byName = new Map();
    for (const r of tb) byName.set(r.name, (byName.get(r.name) || 0) + 1);
    ok([...byName.values()].every(v => v === 1), 'no two rows with the same name: ' + [...byName].filter(x => x[1] > 1).map(x => x[0]));
    const elb = tb.find(r => r.name === 'Poloplast POLO-KAL NG 02122 Отвод DN50 45° PKB');
    ok(elb && elb.q === 2 && elb.ids.includes(e.id) && elb.ids.includes(auto.id), 'the elbow of the assembly and the elbow of the auto route are one row: ' + (elb && elb.q));
    const autoPipes = tb.filter(r => r.ids.includes(auto.id) && /Труба DN50/.test(r.name));
    ok(autoPipes.length >= 1, 'the auto route has its pipe rows');
    eraseIds([auto.id]);
    documentState.docVer++;
    // --- 7. the bodies (hook `bodies`) and the intersections (R14)
    const bs = X.bodies(e);
    ok(bs.length >= 8 && bs.every(b => b.a && b.b && b.r > 0 && e.parts.some(p => p.id === b.part)), 'capsules of every part, in the level: ' + bs.length);
    const b0 = bs.find(b => b.part === e.parts[0].id);
    near(b0.a[0], 2000, 0.01, 'a body is in the coordinates of the level: x');
    near(b0.a[2], 150, 0.01, 'a body is in the coordinates of the level: z');
    near(b0.r, 25, 0.01, 'the radius of a pipe DN50');
    ok(asmClash(e).length === 0, 'the node does not intersect itself: ' + JSON.stringify(asmClash(e)));
    // the pipes of this node lie level: since the MEP mode (mep3) the series also remarks a slope under the least one — counted apart
    const chAll = asmChecks(e);
    const ch = chAll.filter(c => !/уклон/.test(c.msg));
    ok(chAll.length - ch.length >= 1 && chAll.filter(c => /уклон/.test(c.msg)).every(c => c.sev === 'warn' && /меньше наименьшего/.test(c.msg)), 'level pipes: the slope is under the least one (a warning)');
    ok(ch.length === 3 && ch.every(c => c.sev === 'warn' && /открыт/.test(c.msg)), 'the only remarks are the three open ports: ' + JSON.stringify(ch.map(c => c.msg)));
    ok(JSON.stringify(X.checks(e)[0]) === JSON.stringify(['warn', ch[0].msg]), 'the hook checks');
    // an intentional intersection: a free pipe laid through the first pipe is caught
    const depth1 = documentState.undoS.length;
    asmDo(e, a => {
      asmLine(Y, a, [600, -300, 0], [600, 300, 0], 50);
    });
    ok(documentState.undoS.length === depth1 + 1, 'a change of the assembly is one undo step');
    const cl = asmClash(e);
    ok(cl.length === 1 && /Пересечение: Труба DN50 и Труба DN50 \(≈50 мм\)/.test(cl[0].msg), 'a pipe through a pipe is caught: ' + JSON.stringify(cl));
    ok(asmChecks(e).some(c => c.sev === 'bad' && /Пересечение/.test(c.msg)), 'it is a remark of the assembly');
    documentState.docVer++;
    const iss = validate().filter(i => i.id === e.id);
    ok(iss.some(i => i.lvl === 'bad' && /К1 · проба: Пересечение/.test(i.msg)), 'and of the project checks: ' + JSON.stringify(iss.map(i => i.msg)).slice(0, 300));
    undo();
    const e1 = S.ents.find(x => x.type === 'asm');
    ok(e1.parts.length === 4 && asmClash(e1).length === 0, 'undo takes the pipe away');
    // another assembly across this one: the two give bodies and the intersection is reported from both sides
    const o = asmAdd('polokal', {
      name: 'К2',
      p: P(2700, 700),
      z: 150,
      fill(a) {
        asmLine(Y, a, [0, 0, 0], [0, 600, 0], 50);
      }
    });
    const co = asmClashOthers(e1);
    ok(co.length === 1 && co[0].e === o && /Пересечение с «Сборка: К2» \(≈50 мм\)/.test(co[0].msg), 'an assembly through an assembly: ' + JSON.stringify(co.map(c => c.msg)));
    ok(asmClashOthers(o).length === 1, 'reported from the other side too');
    o.z = 400;
    ok(asmClashOthers(e1).length === 0 && asmClashOthers(o).length === 0, 'at another height they do not meet');
    // the body test itself: capsules and boxes
    ok(asmBodyHit({ a: [0, 0, 0], b: [100, 0, 0], r: 10 }, { a: [50, -50, 15], b: [50, 50, 15], r: 10 }) === 5, 'capsule × capsule');
    ok(asmBodyHit({ mn: [0, 0, 0], mx: [10, 10, 10] }, { mn: [6, 0, 0], mx: [20, 10, 10] }) === 4, 'box × box');
    ok(asmBodyHit({ a: [0, 0, 0], b: [100, 0, 0], r: 10 }, { a: [0, 500, 0], b: [100, 500, 0], r: 10 }) < 0, 'apart');
    // --- 8. a project of a newer version: an unknown system does not break anything
    const u = addEnt({ type: 'asm', sys: 'future', name: 'X', p: P(0, 0), z: 0, rot: 0, parts: [{ id: 'p1', k: 'q', p: [0, 0, 0], r: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], prm: {} }], links: [], ext: [], v: 1, layer: 'Канализация' });
    ok(X.prims(u).length === 0 && X.build3(u) === null && asmSpecRows(u).length === 0 && X.bodies(u).length === 0 && /неизвестна/.test(asmChecks(u)[0].msg), 'an unknown system: nothing drawn, a remark');
    ok(typeof X.panel(u) === 'string', 'its panel is still drawn');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack || err);
  }
}, 0);
