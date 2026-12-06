// fa1: «Отметка потолка» of the junction box in the ceiling (on the slab) works: the box in 3D sits under the slab or at the typed mark, never above the
// underside of the slab; the entries, the cable drops and the cache keys of the box and of the cable that comes to it follow; an old box without a mark
// sits as the room height held it. The wall box stays inside its wall.
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    const zr = o => {
      let lo = Infinity,
        hi = -Infinity;
      const walk = (m, oz) => {
        const z0 = oz + ((m.position && m.position.z) || 0);
        const p = m.geometry && m.geometry.attributes && m.geometry.attributes.position;
        if (p && p.array)
          for (let i = 2; i < p.array.length; i += 3) {
            lo = Math.min(lo, p.array[i] + z0);
            hi = Math.max(hi, p.array[i] + z0);
          }
        for (const c of m.children || []) walk(c, z0);
      };
      walk(o, 0);
      return [Math.round(lo), Math.round(hi)];
    };
    const room = [P(0, 0), P(6000, 0), P(6000, 4000), P(0, 4000)];
    /** A room of height h (walls, panel, box, the cable between them); the ceiling slab has its underside at `under` (null — no slab). */
    const mk = (h, under) => {
      S.ents.length = 0;
      S.ceil = h;
      S.elec.eng = true;
      documentState.docVer++;
      const wt = S.wtypes[0].id;
      for (const [a, b] of [
        [P(0, 0), P(6000, 0)],
        [P(6000, 0), P(6000, 4000)],
        [P(6000, 4000), P(0, 4000)],
        [P(0, 4000), P(0, 0)]
      ])
        addEnt({ type: 'wall', a, b, th: 200, h, z: 0, wt, layer: 'Стены' });
      if (under != null)
        addEnt({ type: 'slab', pts: room.map(p => P(p.x, p.y)), th: 200, z: under + 200, role: 'ceil', name: 'Плита потолка', layer: 'Перекрытия' });
      const pn = addEnt({ type: 'dev', kind: 'panel', p: P(500, 100), rot: 0, z: 1500, group: null, layer: 'Электрика' });
      const jb = addEnt({ type: 'dev', kind: 'jboxc', p: P(3000, 2000), rot: 0, z: h, group: 2, layer: 'Электрика' });
      const w = addEnt({ type: 'wire', pts: [pn.p, jb.p], group: 2, cable: 'ВВГнг(А)-LS 3×2,5', method: 'ceil', z: methodZ('ceil'), from: pn.id, to: jb.id, layer: 'Электрика' });
      return { pn, jb, w };
    };
    const body = jb => {
      documentState.docVer++;
      return zr(build3(jb));
    };
    const top = jb => body(jb)[1];

    // 1. the owner's room: the ceiling is high (3650), the slab underside is lower (3400), 2600 is typed
    {
      const { jb, w } = mk(3650, 3400);
      ok(top(jb) <= 3400, `box under the slab by default: ${top(jb)}`);
      near(top(jb), 3398, 1, 'default: the box at the underside of the slab');
      fieldSet(jb, 'z', '2600');
      ok(jb.z === 2600, 'the typed mark is kept');
      near(top(jb), 2598, 1, 'the box hangs from the typed 2600 (not high at the top of the walls)');
      const e0 = jbPorts(jb).map(p => p.z);
      ok(Math.max(...e0) < 2600, 'the entries are at the box: ' + Math.max(...e0));
      delete w.rt;
      documentState.docVer++;
      // the conduit comes into the entry of the box: the last point of the drawn axis is at the height of the entry, not at the old height
      const end = () => {
        const a = wireAxis3(w).flat();
        return a[a.length - 1];
      };
      near(end()[2], e0[0], 1, 'the cable ends at the entry of the box (2600)');
      fieldSet(jb, 'z', '3000');
      delete w.rt;
      documentState.docVer++;
      near(end()[2], jbPorts(jb)[0].z, 1, 'the cable follows the box when the mark is changed (3000)');
      ok(end()[2] > e0[0] + 300, 'the end of the cable moved up with the box');
      fieldSet(jb, 'z', '2600');
      // 2. the mark above the slab is held
      fieldSet(jb, 'z', '3600');
      ok(jb.z <= 3400, 'above the slab: held (' + jb.z + ')');
      near(top(jb), 3398, 1, 'held box under the slab');
    }
    // 3. no slab: the room height; the typed mark still works
    {
      const { jb } = mk(2700, null);
      near(top(jb), 2698, 1, 'no slab: under the room height as before');
      fieldSet(jb, 'z', '2600');
      near(top(jb), 2598, 1, 'no slab: the typed mark works');
    }
    // 4. a slab put in after the mark was typed: the box and the cable follow (the cache keys change), the panel shows what is drawn
    {
      const { jb, w } = mk(2700, null);
      const k0 = [key3(jb), key3(w)];
      addEnt({ type: 'slab', pts: room.map(p => P(p.x, p.y)), th: 200, z: 2800, role: 'ceil', name: 'Плита потолка', layer: 'Перекрытия' });
      documentState.docVer++;
      delete w.rt;
      ok(key3(jb) !== k0[0], 'the cache key of the box follows the slab');
      ok(key3(w) !== k0[1], 'the cache key of the cable follows the slab over its box');
      near(top(jb), 2598, 1, 'the box is under the new slab: ' + top(jb));
      ok(fieldGet(jb, 'z') === 2600, 'the panel shows the drawn mark');
    }
    // 5. an old box without a mark and the three kinds of the box
    {
      const { jb } = mk(2700, 2600);
      delete jb.z;
      near(top(jb), 2598, 1, 'a box without a mark hangs under the slab');
      for (const [jt, lid] of [['surf', null], ['flushR', 2600], ['flushG', 2600]]) {
        jb.jt = jt;
        fieldSet(jb, 'z', '9000');
        ok(jb.z === 2600, `${jt}: held`);
        const b = body(jb);
        if (lid != null) near(b[0], lid, 60, `${jt}: the lid in the plane of the ceiling`);
        ok(b[1] <= 2600 + 60, `${jt}: nothing goes through the slab: ${b}`);
        if (jt !== 'surf') ok(b[1] > 2600 - 1, `${jt}: the body of a flush box goes up into the slab`);
      }
    }
    // 6. the wall box
    {
      const { jb } = mk(2700, 2600);
      const jw = addEnt({ type: 'dev', kind: 'jbox', p: P(0, 2000), rot: 0, z: 2550, group: 2, layer: 'Электрика' });
      fieldSet(jw, 'z', '9000');
      ok(jw.z <= 2700, 'the wall box stays inside the wall');
      fieldSet(jw, 'z', '1800');
      near(zr(build3(jw))[1], 1850, 60, 'the wall box follows its height');
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 0);
