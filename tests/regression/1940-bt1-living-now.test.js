// BTicino Living Now (bt1): the two ways of installation — in a box of BTicino (one support of 2 / 3 / 4 / 6 modules) and in ordinary round boxes (a row of K4702, 71 mm): the
// supports, plates and boxes of both, the hole in the wall and the knock-outs, what does not fit is not offered and is told about with a button, the keys follow their
// mechanisms, the specification, the depth of the box, the choice kept for the next device, an old project as before.
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;
    const ROOT = path.join(__dirname, '..', '..');
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    S.ents.length = 0;
    S.wtypes.push({ id: 'wt_bt1a', kind: 'layers', layers: [{ m: 'Газобетон D500', th: 200 }], name: 'Газобетон 200', auto: false });
    S.wtypes.push({ id: 'wt_bt1k', kind: 'knauf', sys: 'С111', prof: 100, step: 600, sa: 'ГКЛ', sb: 'ГКЛ', ins: false, auto: true });
    const w = addEnt({ type: 'wall', a: P(0, 0), b: P(6000, 0), th: 200, h: 2700, z: 0, wt: 'wt_bt1a', layer: 'Стены' });
    const wk = addEnt({ type: 'wall', a: P(0, 3000), b: P(6000, 3000), th: 125, h: 2700, z: 0, wt: 'wt_bt1k', layer: 'Стены' });
    const BT = 'BTicino Living Now';
    const dev = (blk, kind = 'sock1', x = 2000, wall = w) => {
      const e = addEnt({ type: 'dev', kind, p: P(x, wall.a.y + wall.th / 2), rot: 0, z: 600, group: 1, layer: 'Электрика', blk, host: wall.id });
      uiHooks.onChanged();
      documentState.docVer++;
      return e;
    };
    const set = (e, p, v) => {
      setPathX(e, p, v);
      onBlockFieldSet(e, p, v);
      documentState.docVer++;
    };
    const spec = e => {
      const rows = {};
      XT.dev.spec(e, (t, k, init, f) => f((rows[k] = rows[k] || { ...init, q: 0, ids: [] })));
      return Object.values(rows).map(r => r.name + ' × ' + r.q);
    };
    const has = (L, re) => ok(L.some(s => re.test(s)), re + ' in ' + L.join('; '));
    const issues = e => {
      const r = [];
      const add = (a, lvl, t, p, acts) => r.push({ lvl, t, acts: acts || [] });
      mechCatalogIssues(e, add);
      mechDepthIssues(e, add);
      return r;
    };
    /** The options of a select of the panel: { value: text }. */
    const opts = (e, p) => {
      const h = new RegExp(`<select data-x="${p.replace(/\./g, '\\.')}"[^>]*>([\\s\\S]*?)</select>`).exec(blkPanel(e));
      return h ? Object.fromEntries([...h[1].matchAll(/<option value="([^"]*)"[^>]*>([^<]*)/g)].map(m => [m[1], m[2]])) : null;
    };

    // the records by the sheets of the maker
    const box = mark => libModelsOf('electrical', 'backbox-bt').find(r => r.meta.mark === mark);
    for (const [k, L, H, E, dep] of [['502e', 71, 71, 52.7, 48], ['503e', 107, 74, 51.3, 50], ['504e', 132, 74, 51.3, 50], ['506l', 186, 90, 51.3, 50], ['pb502n', 71, 71, 50, 48], ['pb503n', 110, 71, 52, 50], ['pb504n', 132, 71, 52, 50], ['pb506n', 183, 71, 52, 50]]) {
      const r = box(k);
      near(r.bbox[5] - r.bbox[2], L, 0.6, k + ' long');
      near(r.bbox[3] - r.bbox[0], H, 0.6, k + ' short');
      near(-r.bbox[1], E, 0.2, k + ' deep');
      ok(r.meta.dep === dep, k + ' inside');
    }
    ok(!backboxRecs().some(r => /^(50|pb)/.test(r.meta.mark)), 'the boxes of BTicino are not offered to the other series');
    for (const r of libModelsOf('electrical', 'mech-bt')) ok(r.tris <= 9000 && r.meta.arts.every(a => a.back > 0 && a.w >= 1 && a.w <= 3), r.id);

    // the new block of both ways
    const T = {};
    for (const inst of ['bt', 'round']) for (const k of ['sock1', 'sock2', 'sockUSB', 'tv', 'rj45', 'sw1', 'sw2', 'swp', 'swp2', 'swx', 'dim']) {
      const b = btNew(k, inst);
      T[inst + k] = b;
      ok(!btLayout(b).bad && btLayout(b).used === btLayout(b).cap && b.posts === b.mods.length, inst + k + JSON.stringify(b));
    }
    ok(T.btsock1.sup === 3 && T.btsock1.vers[0] === 'K•4141-3' && T.btsock1.mods.join() === 's', 'the socket with its cover of 3 modules');
    ok(T.btsw1.mods.join() === 'blank,sw1,blank' && T.btsw2.mods.join() === 'sw1,blank,sw1' && T.btsock2.sup === 4, 'modules of the box of BTicino');
    ok(T.roundsock1.sup === 1 && T.roundsw1.vers[0] === 'K4001M2A' && T.roundsw2.sup === 1 && T.roundsock2.sup === 2, 'modules of the round boxes');

    // both ways in masonry and in plasterboard: the box, the hole, the plate, the frame of the wall
    const D = {};
    for (const [n, inst, kind, wall] of [['a', 'bt', 'sock1', w], ['b', 'round', 'sock2', w], ['c', 'bt', 'sock2', wk], ['d', 'round', 'sw2', wk]]) D[n] = dev(btNew(kind, inst), kind, 1000 + Object.keys(D).length * 900, wall);
    ok(devBackbox(D.a).meta.mark === '503e' && devBackbox(D.b).meta.mark === 'ku1103' && devBackbox(D.c).meta.mark === 'pb504n' && devBackbox(D.d).meta.mark === 'gkl', 'the boxes by the way and the wall');
    ok(boxLayout(D.a).posts.length === 1 && boxLayout(D.b).posts.length === 2 && boxLayout(D.c).posts.length === 1, 'one box of BTicino, a round one for every support');
    near(boxLayout(D.b).posts[1].x - boxLayout(D.b).posts[0].x, 71, 0.01, 'the step of the round boxes');
    const hole = e => boxWallHoles(e)[0];
    ok(hole(D.a).w === 113 && hole(D.a).h === 80 && hole(D.a).depth === 53, 'a rectangular niche: ' + JSON.stringify([hole(D.a).w, hole(D.a).h, hole(D.a).depth]));
    ok(hole(D.b).row.n === 2 && hole(D.b).row.r === 32, 'two round niches');
    ok(hole(D.c).row.n === 2 && hole(D.c).row.pitch === 63.5 && hole(D.c).row.r === 34, 'two holes Ø68 at 63,5 for PB504N');
    ok(wallPassGeom(hole(D.a)).dep === 53 && wallPassGeom(hole(D.c)).row, 'the holes can be cut');
    ok(blkSize(D.a.blk) && btPlate(D.a.blk).L === 125 && btPlate(D.b.blk).L === 173.5 && btPlate(D.c.blk).L === 147.5 && btPlate(D.d.blk).L === 102.5, 'the plates');
    const fb = XT.dev.frameBodies(D.c)[0];
    near(Math.hypot(fb.sec[0][0], fb.sec[0][1]), 66, 0.01, 'half the box for the studs');

    // the specification
    let s = spec(D.a);
    has(s, /^Рамка 3 мод\. 125 × 86 мм .*белый, KA4803KW × 1$/);
    has(s, /K4703 × 1$/), has(s, /KW4141 × 1$/), has(s, /KW04M3 × 1$/), has(s, /K4949 × 2$/), has(s, /BTicino 503E .*× 1$/);
    s = spec(D.b);
    has(s, /^Рамка 2\+2 мод\. 173,5 × 86 мм .*KA4802M2KW × 1$/), has(s, /K4702 × 2$/), has(s, /KW4141 × 2$/), has(s, /KW04 × 2$/), has(s, /КУ1103.* × 2$/);
    ok(!s.some(x => /503E|K4703/.test(x)), 'nothing of the other way');
    set(D.a, 'blk.col', 'чёрный');
    set(D.a, 'blk.fin', 'сталь');
    has(spec(D.a), /сталь, KA4803ZG × 1$/), has(spec(D.a), /KG4141 × 1$/), has(spec(D.a), /KG04M3 × 1$/);

    // the change of the way: the support, the box, the number of modules; there and back
    set(D.a, 'blk.inst', 'round');
    ok(D.a.blk.sup === 1 && D.a.blk.vers[0] === 'K•4141' && devBackbox(D.a).meta.mark === 'ku1103' && btPlate(D.a.blk).L === 102.5, 'to the round box: ' + JSON.stringify(D.a.blk));
    set(D.a, 'blk.inst', 'bt');
    ok(D.a.blk.sup === 3 && D.a.blk.vers[0] === 'K•4141-3' && devBackbox(D.a).meta.mark === '503e', 'and back: ' + JSON.stringify(D.a.blk));

    // only what fits is offered
    ok(Object.keys(opts(D.a, 'blk.sup')).join() === '3,4,6', 'a cover of 3 modules needs 3: ' + JSON.stringify(opts(D.a, 'blk.sup')));
    ok(/KA4806ZG/.test(opts(D.a, 'blk.sup')[6]), 'the plate is told in the list');
    const rb = dev(btNew('sw2', 'round'), 'sw2', 5000);
    let o = opts(rb, 'blk.mods.0');
    ok(o.rj && o.hdmi && !o.s && !o.card && !o.sc && !o.sw3, 'one module is free: ' + Object.keys(o));
    ok(!('card' in opts(D.b, 'blk.mods.0')), '3 modules are not for a round box');
    ok('card' in opts(D.a, 'blk.mods.0') && Object.keys(opts(D.a, 'blk.box')).join() === 'auto,503e,pb503n,none', 'the box of BTicino holds them');
    ok('ku1104' in opts(rb, 'blk.box') && !('503e' in opts(rb, 'blk.box')), 'the ordinary boxes of the program');
    ok(Object.values(opts(D.b, 'blk.inst')).length === 2, 'the way in the properties');

    // the keys go with their mechanisms: a light and a cable of the second switch
    const l1 = addEnt({ type: 'dev', kind: 'lspot', p: P(1000, 1500), z: 2700, group: 2, swk: rb.id + '|2.1', layer: 'Электрика' });
    const c1 = addEnt({ type: 'wire', pts: [P(5000, 100), P(1000, 1500)], from: rb.id, to: l1.id, sw: { dev: rb.id, key: '1.1' }, group: 2, layer: 'Электрика' });
    set(rb, 'blk.inst', 'bt');
    ok(rb.blk.mods.join() === 'sw1,sw1,blank' && l1.swk === rb.id + '|2.1', rb.blk.mods.join());
    set(rb, 'blk.mods.2', 'swp');
    set(rb, 'blk.sup', '4');
    ok(rb.blk.mods.join() === 'sw1,sw1,swp,blank', rb.blk.mods.join());
    set(rb, 'blk.vers.0', 'K4001M2A');
    ok(rb.blk.mods.join() === 'sw1,sw1,swp' && !btLayout(rb.blk).bad, 'the blank gives way: ' + rb.blk.mods);
    set(rb, 'blk.inst', 'round');
    ok(rb.blk.sup === 2 && rb.blk.mods.join() === 'sw1,sw1,swp,blank' && l1.swk === rb.id + '|2.1' && c1.sw.key === '1.1', JSON.stringify([rb.blk, l1.swk]));
    const lone = dev(btNew('sw1', 'round'), 'sw1', 5500);
    l1.swk = lone.id + '|1';
    set(lone, 'blk.inst', 'bt');
    ok(lone.blk.mods.join() === 'blank,sw1,blank' && l1.swk === lone.id + '|2.1', 'the light follows its key: ' + JSON.stringify([l1.swk, lone.id, lone.blk]));
    ok(switchKeys(lone).length === 1 && keyRows(lone).includes('№' + l1.id), 'and is seen in the panel');

    // a block that cannot be put together: told with buttons that put it right
    ok(!issues(D.b).length && !issues(rb).length, 'nothing to say: ' + JSON.stringify([issues(D.b), issues(rb)]));
    const J = JSON.parse(snapshot());
    const LJ = J.ents || J.S.ents;
    Object.assign(LJ.find(e => e.id === D.b.id).blk, { sup: 1 });
    Object.assign(LJ.find(e => e.id === D.d.id).blk, { mods: ['card'], posts: 1, vers: { 0: 'K4549' } });
    restore(JSON.stringify(J));
    const B = S.ents.find(e => e.id === D.b.id),
      C = S.ents.find(e => e.id === D.d.id);
    ok(B.blk.mods.join() === 's,s' && B.blk.sup === 1, 'the project is not changed when it is opened');
    let q = issues(B);
    ok(q.length === 1 && /не помещаются в суппорт: занято 4 мод\., есть 2/.test(q[0].t) && q[0].acts.length >= 1, JSON.stringify(q));
    ok(validate().some(i => i.id === B.id && i.acts && i.acts.length), 'in the list of the checks');
    q[0].acts[0].run();
    const B2 = S.ents.find(e => e.id === D.b.id);
    ok(B2.blk.sup === 2 && !issues(B2).length, 'the support is chosen by the button');
    q = issues(C);
    ok(/на 3 модуля «Выключатель карточный» не ставится в обычный подрозетник/.test(q[0].t) && q[0].acts.length === 1, JSON.stringify(q));
    q[0].acts[0].run();
    const C2 = S.ents.find(e => e.id === D.d.id);
    ok(C2.blk.inst === 'bt' && C2.blk.sup === 3 && devBackbox(C2).meta.mark === 'pb503n' && !issues(C2).length, 'moved to the box of BTicino: ' + JSON.stringify(C2.blk));

    // the depth: a socket with USB is 48 mm deep
    const u = dev(btNew('sockUSB', 'round'), 'sockUSB', 3500);
    ok(issues(u).length === 1 && issues(u)[0].lvl === 'bad' && /48 мм, глубина коробки 40 мм/.test(issues(u)[0].t), JSON.stringify(issues(u)));
    set(u, 'blk.box', 'ku1104');
    ok(!issues(u).length, 'the deep box is enough');
    set(u, 'blk.inst', 'bt');
    ok(issues(u)[0].lvl === 'warn' && /остаётся 2 мм/.test(issues(u)[0].t), 'the box of BTicino leaves 2 mm');

    // a kind the series has not
    const x = dev(defBlk('sockIP'), 'sockIP', 4300);
    set(x, 'blk.series', BT);
    ok(/нет механизма «Розетка 2К\+З с крышкой IP44»/.test(issues(x)[0].t) && issues(x)[0].acts.some(a => /Вернуть/.test(a.l)), JSON.stringify(issues(x)));
    // a block of AtlasDesign turned into BTicino and back: the two keys become two switches with their lights
    const y = dev(defBlk('sw2'), 'sw2', 4600);
    l1.swk = null;
    const l2 = addEnt({ type: 'dev', kind: 'lspot', p: P(1500, 1500), z: 2700, group: 2, swk: y.id + '|2', layer: 'Электрика' });
    set(y, 'blk.series', BT);
    ok(y.blk.mods.filter(k => k === 'sw1').length === 2 && !btLayout(y.blk).bad && l2.swk === y.id + '|2.1', JSON.stringify([y.blk, l2.swk]));
    set(y, 'blk.series', SERIES[0]);
    ok(y.blk.mods.join() === 'sw1,sw1' && y.blk.posts === 2 && !('inst' in y.blk) && l2.swk === y.id + '|2.1', JSON.stringify([y.blk, l2.swk]));
    has(spec(y), /^Рамка 2-постовая .*AtlasDesign/);

    // conduits: into the real knock-outs of the rectangular box
    const v = dev(btNew('sock1', 'bt'), 'sock1', 3000);
    const ways = [[v, ['T1', 'T2', 'T3']], [dev({ ...btNew('sock1', 'bt'), orient: 'v' }, 'sock1', 3300), null], [dev(btNew('sock2', 'bt'), 'sock2', 4500, S.ents.find(e => e.id === wk.id)), null]];
    for (const [d, ids] of ways) {
      // an upright box has two knock-outs in its top wall
      const ws = Array.from({ length: d.blk.orient === 'v' ? 2 : 3 }, (_, i) => i).map(i => addEnt({ type: 'wire', pts: [P(d.p.x, d.p.y), P(600 + i * 600, 1800)], from: d.id, to: null, method: 'ceil', cable: 'ВВГнг-LS 3×2.5', group: 1, z: 2650 }));
      documentState.docVer++;
      const E = boxEntries(d),
        L = boxLayout(d),
        H = boxHalf(L);
      ok(E.length === ws.length && new Set(E.map(o => o.slot.id)).size === ws.length && !E.some(o => o.over), 'every conduit has its knock-out: ' + JSON.stringify(E.map(o => [o.slot.id, o.over])));
      if (ids) ok(E.every(o => Math.abs(o.slot.kz - 636) < 0.1 && o.slot.dir[2] === 1), 'through the top wall: ' + JSON.stringify(E.map(o => o.slot)));
      for (const [i, r] of ws.entries()) {
        const pp = boxConduitEnd([[d.p.x, d.p.y - 8, 600], [d.p.x, d.p.y - 8, 2500]], d, r, true);
        ok(Math.abs(pp[0][0] - d.p.x) <= H.x && Math.abs(pp[0][2] - 600) <= H.z && d.p.y - pp[0][1] > 25 && d.p.y - pp[0][1] < L.rec.meta.dep, i + ' the end is at the wall of the box: ' + pp[0]);
      }
      for (const r of ws) S.ents.splice(S.ents.indexOf(r), 1);
    }
    documentState.docVer++;
    ok(boxRoom(v).up >= 3, 'three conduits from above: ' + JSON.stringify(boxRoom(v)));

    // the sheet of a framed wall with two boxes side by side and a row under both of them, one box over the joint of two sheets: no triangles one over another
    {
      const keep = S.ents.splice(0);
      const wq = addEnt({ type: 'wall', a: P(0, 50), b: P(3300, 50), th: 100, h: 2700, z: 0, wt: 'wt_bt1k', layer: 'Стены' });
      const put = (x, z, b) => addEnt({ type: 'dev', kind: 'sock1', p: P(x, 0), rot: 0, z, group: 1, layer: 'Электрика', host: wq.id, blk: { series: BT, orient: 'h', vers: {}, box: 'auto', posts: b.mods.length, ...b } });
      const blanks = n => Array(n).fill('blank');
      sceneState.raw = true;
      const err = (lo, hi) => {
        documentState.docVer++;
        const C = wallPassCuts(wq),
          mb = MB();
        mb.cuts(C, { whole: true });
        passPrism(mb, [[lo, -50], [hi, -50], [hi, -37.5], [lo, -37.5]], 0, 2600, '#cccccc', C);
        mb.cuts(null);
        const M = mb.meshes();
        let area = 0,
          back = 0;
        for (const m of M.raw || M)
          for (let i = 0; i < m.pos.length; i += 9) {
            const [a, b, c] = [0, 3, 6].map(k => [0, 1, 2].map(j => m.pos[i + k + j]));
            if (![a, b, c].every(p => Math.abs(p[1] + 50) < 1e-3)) continue;
            const s2 = (b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0]);
            area += Math.abs(s2) / 2;
            if (s2 < -1) back++;
          }
        const cut = (Q, x, sg) => Q.flatMap((p, i) => {
          const q = Q[(i + 1) % Q.length],
            da = sg * (p[0] - x),
            db = sg * (q[0] - x),
            r = da >= 0 ? [p] : [];
          if (da * db < 0) r.push([x, p[1] + ((q[1] - p[1]) * da) / (da - db)]);
          return r;
        });
        const hole = C.reduce((sum, c) => {
          const Q = cut(cut(c.poly.map(p => [c.fr.o[0] + c.fr.u[0] * p[0] + c.fr.v[0] * p[1], c.fr.o[2] + c.fr.u[2] * p[0] + c.fr.v[2] * p[1]]), lo, 1), hi, -1);
          return sum + Math.abs(Q.reduce((r, p, i) => r + p[0] * Q[(i + 1) % Q.length][1] - Q[(i + 1) % Q.length][0] * p[1], 0)) / 2;
        }, 0);
        return [Math.round((hi - lo) * 2600 - hole - area), back];
      };
      put(1000, 1200, { inst: 'bt', sup: 6, mods: blanks(6) });
      put(1350, 1200, { inst: 'bt', sup: 2, mods: blanks(2) });
      for (const [lo, hi, m] of [[50, 2450, 'one sheet'], [50, 1000, 'left of the joint'], [1000, 2450, 'right of the joint']]) {
        const r = err(lo, hi);
        ok(Math.abs(r[0]) < 20 && !r[1], m + ', two boxes: ' + r);
      }
      put(1180, 900, { inst: 'round', sup: 4, mods: blanks(8) });
      for (const [lo, hi, m] of [[50, 2450, 'one sheet'], [50, 1000, 'left of the joint'], [1000, 2450, 'right of the joint'], [50, 1180, 'the joint in the lower row']]) {
        const r = err(lo, hi);
        ok(Math.abs(r[0]) < 20 && !r[1], m + ', a row under both: ' + r);
      }
      S.ents.splice(0, S.ents.length, ...keep);
      documentState.docVer++;
    }

    // 3D: the plain stand-in first, then the models: the outline of the plate, the face, the depth; upright — the same turned
    sceneState.raw = true;
    const pts = L => L.flatMap(m => Array.from({ length: m.pos.length / 3 }, (_, i) => [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2] - 600]));
    const bb = P_ => [0, 1, 2].map(i => P_.reduce((r, p) => [Math.min(r[0], p[i]), Math.max(r[1], p[i])], [1e9, -1e9]));
    const k0 = XT.dev.k3tail(v);
    ok(!blkMeshes(v).raw.some(m => m.lod === 'n') && blkMeshes(v).raw.length, 'the stand-in');
    baker
      .findModels(path.join(ROOT, 'models', 'src', 'electrical'))
      .filter(k => /^(backbox|mech)/.test(k.json.type))
      .forEach(z => libModelInject(z.json.id, kmbDecode(ab(baker.buildModel(z.dir, z.json).kmb))));
    ok(XT.dev.k3tail(v) !== k0, 'built again');
    for (const [inst, kind, L, F] of [['bt', 'sock1', 125, 9.7], ['bt', 'sock2', 147.5, 9.7], ['round', 'sock1', 102.5, 10.7], ['round', 'sock2', 173.5, 11.3]])
      for (const orient of ['h', 'v']) {
        const e = dev({ ...btNew(kind, inst), orient }, kind, 2500);
        const R = blkMeshes(e).raw.filter(m => m.lod === 'n'),
          b = bb(pts(R.filter(m => /^Рамка: (полоса|средняя)/.test(m.tag)))),
          a = orient === 'h' ? 0 : 2;
        near(b[a][1] - b[a][0], L, 0.3, inst + kind + orient + ' along');
        near(b[2 - a][1] - b[2 - a][0], 86, 0.05, 'across');
        near(-b[1][0], F, 0.05, 'the face of the plate');
        near(b[1][1], 0, 0.05, 'on the finish');
        near(bb(pts(R.filter(m => /корпус/.test(m.tag))))[1][1], 31.5, 0.2, 'the depth of the socket');
        near(-bb(pts(R.filter(m => /^Клавиша/.test(m.tag))))[1][0], F, 0.05, 'the covers in the plane of the plate');
        S.ents.splice(S.ents.indexOf(e), 1);
      }

    // placing: the series and the way are options of the command, the last choice stays for the next device
    const place = (cmd, inputs, at) => {
      const c = mkDevice(cmd);
      for (const i of inputs) c.onInput(i);
      const n = S.ents.length;
      c.onPoint(at);
      return S.ents[n];
    };
    let e = place('socket', [], P(700, 100));
    ok(/AtlasDesign/.test(e.blk.series), 'the usual series');
    ok(/Серия/.test(mkDevice('socket').prompt()) && /Установка/.test(mkDevice('socket').prompt()), mkDevice('socket').prompt());
    e = place('socket', ['Установка', 'Обычный'], P(1300, 100));
    ok(e.blk.series === BT && e.blk.inst === 'round', 'chosen: ' + JSON.stringify(e.blk));
    e = place('socket', [], P(1900, 100));
    ok(e.blk.series === BT && e.blk.inst === 'round', 'kept for the next one');
    e = place('switch', ['Установка', 'BTicino'], P(2300, 100));
    ok(e.blk.inst === 'bt' && devBackbox(e).meta.mark === '503e', 'the other way');
    ok(place('switch', [], P(2700, 100)).blk.inst === 'bt', 'and kept');
    e = place('socket', ['Серия', 'AtlasDesign'], P(3300, 100));
    ok(/AtlasDesign/.test(e.blk.series), 'back to the usual series');

    const bar = () => mkDevice('socket').bar();
    ok(bar().length === 1 && bar()[0].v === '', 'the bar of the command: the usual series');
    bar()[0].a('bt');
    ok(bar().length === 2 && bar()[1].sel.length === 2, 'the way of installation is shown with BTicino');
    bar()[1].a('round');
    ok(place('socket', [], P(3700, 100)).blk.inst === 'round', 'chosen in the bar');
    bar()[0].a('');
    ok(!mkDevice('light').bar(), 'the lights have no such bar');

    // an old project: nothing changes in a block of posts
    const old = dev({ posts: 2, orient: 'h', series: SERIES[0], col: 'белый', mods: ['s', 'sw1'], box: 'brick' }, 'sock2', 5700);
    has(spec(old), /^Рамка 2-постовая горизонтальная 154 × 83 мм · Schneider AtlasDesign, белый, ATN000102 × 1$/);
    has(spec(old), /КУ1103.* × 2$/);
    ok(!('inst' in old.blk) && !('sup' in old.blk) && !issues(old).length && /Пост 1/.test(blkPanel(old)), 'as before');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
