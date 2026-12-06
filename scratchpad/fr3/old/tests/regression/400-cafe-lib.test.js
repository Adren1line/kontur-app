// v59.110: the café furniture set («Кафе»): 48+ parametric recipes in 9 subcategories, built lazily; every model builds without
// errors, its bounding box equals the declared size, the seat / table-top surface stands at the declared height, it has a plan
// outline (hull), a category, a code, an IFC class; the record stays small until the geometry is used.
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const rs = cafeRecipes();
    const as = cafeAssets();
    ok(rs.length >= 40 && as.length === rs.length, 'recipes: ' + rs.length);
    ok(new Set(rs.map(r => r.id)).size === rs.length, 'unique recipe ids');
    ok(new Set(as.map(a => a.props['Код'])).size === as.length, 'unique codes');
    const subs = new Set(rs.map(r => r.sub));
    ok(CAFE_SUBS.every(s => subs.has(s[0])) && subs.size === CAFE_SUBS.length, 'all subcategories filled');
    const bad = [];
    for (const a of as) {
      const r = rs.find(x => x.id === a.recipe);
      ok(a.cat === 'Кафе' && a.cls.cat === 'Кафе' && a.cls.sub === r.sub && a.props['Подкатегория'] === r.sub, a.id + ': category');
      ok(/^IfcFurniture\.[A-Z]+$/.test(a.props['Класс IFC']), a.id + ': IFC class');
      ok(JSON.stringify(a).length < 1500, a.id + ': record is small before use ' + JSON.stringify(a).length);
      ok(!Object.keys(a).includes('meshes'), a.id + ': lazy');
      const t0 = Date.now();
      const bb = a.bbox;
      const dt = Date.now() - t0;
      const d = [bb.max[0] - bb.min[0], bb.max[1] - bb.min[1], bb.max[2] - bb.min[2]];
      const dec = [r.w, r.d, r.h];
      if (process.env.CAFE_PRINT) console.log(a.id.padEnd(22), d.map(Math.round).join('×').padEnd(16), dec.join('×').padEnd(16), a.tris, dt + 'ms');
      for (let i = 0; i < 3; i++) if (Math.abs(d[i] - dec[i]) > 2) bad.push(`${a.id}: size ${d.map(Math.round)} vs ${dec}`);
      if (Math.abs(bb.min[2]) > 0.01 || Math.abs(bb.min[0] + bb.max[0]) > 0.01 || Math.abs(bb.min[1] + bb.max[1]) > 0.01) bad.push(a.id + ': not centred');
      if (a.hull.length < 3) bad.push(a.id + ': hull');
      if (!(a.tris > 20 && a.tris < 25000)) bad.push(a.id + ': tris ' + a.tris);
      for (const m of a.meshes) for (let i = 0; i < m.pos.length; i++) if (!Number.isFinite(m.pos[i])) bad.push(a.id + ': NaN');
      // the surface of the seat or of the table top
      const want = r.seat || r.top;
      if (want) {
        const z0 = bb.min[2];
        let top = -1;
        for (const m of a.meshes) if (/Сиденье|Столешница/.test(m.tag || '')) for (let i = 2; i < m.pos.length; i += 3) top = Math.max(top, m.pos[i]);
        if (Math.abs(top - want) > 3) bad.push(`${a.id}: surface ${Math.round(top)} vs ${want}`);
      }
    }
    if (bad.length) throw new Error('\n' + bad.join('\n'));
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 120);
