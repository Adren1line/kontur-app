// v59.79: realistic joints of galvanised ducts — round spiral-wound: a slit over the nipple's stop bead, two rolled
// beads on each pipe, a thin tape, the spiral seam; rectangular: two thin L-flanges with a gasket, corner plates with
// bolts, C-clips; the galvanised shaft draws its section joints with the same function
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const ZC = 2500;
    const mk = (shape, a, b) => {
      S.ents.length = 0;
      const d = {
        type: 'duct',
        id: S.nextId++,
        shape,
        z: ZC,
        sys: 'П1',
        mat: 'Оцинкованная сталь',
        layer: 'Вентиляция',
        pts: [P(0, 0), P(6000, 0)]
      };
      if (shape === 'rect') Object.assign(d, { w: a, hh: b });
      else d.d = a;
      S.ents.push(d);
      changed();
      return d;
    };
    // vertices and triangle count of the details of a duct
    const details = (d, W, H) => {
      const mb = MB();
      ductDetails3(mb, d, W, H, '#66cc66', '#336633');
      const v = [];
      let tris = 0;
      for (const m of mb.meshes()) {
        tris += m.pos.length / 9;
        for (let i = 0; i < m.pos.length; i += 3) v.push([m.pos[i], m.pos[i + 1], m.pos[i + 2] - ZC]);
      }
      return { v, tris };
    };
    // round: the beads sit at r+1.5…r+3 in a narrow strip at the joint, nothing sticks out more than r+4
    for (const D of [200, 400]) {
      const r = D / 2,
        d = mk('round', D),
        { v, tris } = details(d, D, D);
      const rho = p => Math.hypot(p[1], p[2]);
      ok(Math.max(...v.map(rho)) <= r + 4, `Ø${D}: nothing past r+4 (${Math.max(...v.map(rho)) - r})`);
      const nearJ = v.filter(p => Math.abs(p[0] - 3000) <= 60);
      const bead = (lo, hi) =>
        nearJ.some(
          p => Math.abs(p[0] - 3000) >= lo && Math.abs(p[0] - 3000) <= hi && rho(p) >= r + 1.5 && rho(p) <= r + 3
        );
      ok(bead(0, 4), `Ø${D}: the stop bead under the slit`);
      ok(bead(23, 30) && bead(48, 55), `Ø${D}: two rolled beads on each pipe, 25 and 50 mm from the end`);
      ok(
        nearJ.every(p => rho(p) < r + 1.5 || Math.abs(p[0] - 3000) < 60),
        'all of it in the strip'
      );
      // the tape is almost flush (≤ 1 mm) and 45 mm wide
      ok(
        v.some(p => Math.abs(Math.abs(p[0] - 3000) - 22.5) < 0.01 && rho(p) > r && rho(p) < r + 1),
        `Ø${D}: the tape 45 mm, flush`
      );
      // the spiral seam: crest points follow a helix of the pitch of 137 mm (Ø ≤ 315) and more beyond
      const pitch = D <= 315 ? 137 : Math.round(137 + (D - 315) * 0.35);
      const crest = v.filter(p => p[0] > 100 && p[0] < 2900 && rho(p) >= r + 1.2).sort((a, b) => a[0] - b[0]);
      ok(crest.length > 50, `Ø${D}: the spiral seam is there`);
      let turns = 0,
        last = Math.atan2(crest[0][2], crest[0][1]);
      for (const p of crest) {
        let a = Math.atan2(p[2], p[1]) - last;
        while (a > Math.PI) a -= 2 * Math.PI;
        while (a < -Math.PI) a += 2 * Math.PI;
        turns += a;
        last = Math.atan2(p[2], p[1]);
      }
      const want = (crest[crest.length - 1][0] - crest[0][0]) / pitch;
      ok(
        Math.abs(Math.abs(turns) / (2 * Math.PI) - want) < 0.1 * want,
        `Ø${D}: pitch ${pitch}: ${Math.abs(turns) / (2 * Math.PI)} turns vs ${want}`
      );
      // weight: the joint (the seam left out) stays light, the whole 6 m of details is bounded
      const L = ductLayout(d);
      ok(L.joints.length === 1 && L.runs.length === 1, 'one joint, one run');
      const mb = MB();
      ductDetails3(mb, d, D, D, '#66cc66', '#336633');
      let jtris = 0;
      for (const m of mb.meshes())
        for (let i = 0; i < m.pos.length; i += 9) if (Math.abs(m.pos[i] - 3000) < 70 && !/шов/.test(m.tag)) jtris++;
      ok(tris < 7000, `Ø${D}: details of a 6 m duct ${tris} triangles`);
      console.log(`Ø${D}: joint ${jtris} triangles, details of 6 m ${tris}`);
      ok(jtris <= 1500, `Ø${D}: the round joint is light: ${jtris}`);
    }
    // rectangular: the flanges within 20 / 30 mm from the wall, no cubes, clips ≥ 100 mm from the corners
    for (const [W, H, R] of [
      [400, 200, 20],
      [1200, 400, 30]
    ]) {
      const d = mk('rect', W, H),
        { v } = details(d, W, H);
      const jv = v.filter(p => Math.abs(p[0] - 1250) < 40);
      const off = p => Math.max(Math.abs(p[1]) - W / 2, Math.abs(p[2]) - H / 2);
      ok(Math.max(...jv.map(off)) <= R + 3, `${W}×${H}: flanges within ${R} mm (${Math.max(...jv.map(off))})`);
      ok(Math.max(...jv.map(off)) >= R - 0.5, `${W}×${H}: the flange is ${R} mm`);
      ok(Math.max(...jv.map(p => Math.abs(p[0] - 1250))) < 20, `${W}×${H}: the joint is short along the duct`);
      // the gasket: its faces 3.5 mm apart
      ok(
        jv.some(p => Math.abs(Math.abs(p[0] - 1250) - 1.75) < 0.01),
        `${W}×${H}: the gasket gap of 3.5 mm`
      );
      // clips: points past the flange edge stay ≥ 100 mm from the corners
      const hw = W / 2 + R,
        hh = H / 2 + R;
      const top = jv.filter(p => Math.abs(p[2]) > hh + 0.2);
      const side = jv.filter(p => Math.abs(p[1]) > hw + 0.2);
      ok(top.length > 0 || W / 1 + 2 * R < 290, `${W}×${H}: clips on the long sides`);
      ok(
        top.every(p => Math.abs(p[1]) <= hw - 100 + 0.01),
        `${W}×${H}: clips ≥ 100 mm from the corners (top)`
      );
      ok(
        side.every(p => Math.abs(p[2]) <= hh - 100 + 0.01),
        `${W}×${H}: clips ≥ 100 mm from the corners (side)`
      );
      // no cubes: every connected piece is thin in at least one direction (< 40 mm)
      const mb = MB();
      ductDetails3(mb, d, W, H, '#66cc66', '#336633');
      const key = (x, y, z) => [x, y, z].map(q => Math.round(q * 100)).join(',');
      const par = new Map();
      const find = k => {
        while (par.get(k) !== k) {
          par.set(k, par.get(par.get(k)));
          k = par.get(k);
        }
        return k;
      };
      const tri = [];
      for (const m of mb.meshes())
        for (let i = 0; i < m.pos.length; i += 9) {
          if (Math.abs(m.pos[i] - 1250) > 40) continue;
          const ks = [0, 3, 6].map(o => key(m.pos[i + o], m.pos[i + o + 1], m.pos[i + o + 2]));
          ks.forEach(k => par.has(k) || par.set(k, k));
          par.set(find(ks[1]), find(ks[0]));
          par.set(find(ks[2]), find(ks[0]));
          tri.push([ks[0], [0, 3, 6].map(o => [m.pos[i + o], m.pos[i + o + 1], m.pos[i + o + 2]])]);
        }
      const box = new Map();
      for (const [k, ps] of tri) {
        const g = find(k);
        const b = box.get(g) || [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
        for (const p of ps)
          for (let a = 0; a < 3; a++) ((b[a] = Math.min(b[a], p[a])), (b[a + 3] = Math.max(b[a + 3], p[a])));
        box.set(g, b);
      }
      for (const b of box.values()) {
        const dim = [b[3] - b[0], b[4] - b[1], b[5] - b[2]];
        ok(Math.min(...dim) <= 40, `${W}×${H}: a cube-like piece ${dim.map(Math.round)}`);
      }
      let n = 0;
      for (const m of mb.meshes()) for (let i = 0; i < m.pos.length; i += 9) if (Math.abs(m.pos[i] - 1250) < 40) n++;
      console.log(`${W}×${H}: joint ${n} triangles`);
      ok(n <= 1800, `${W}×${H}: the joint is light: ${n}`);
    }
    // the same function in the galvanised shaft: section joints are the rail joints (flanges, gasket, bolts, clips)
    {
      const vs = addEnt({
        type: 'vshaft',
        ...vsDefaults('galv'),
        ins: 'none',
        p: P(0, 3000),
        rot: 0,
        layer: ensureLayer('Вентиляция')
      });
      const g = XT.vshaft.build3(vs);
      ok(g, '3D of the galvanised shaft');
      const parts = new Set();
      g.traverse(o => o.userData && o.userData.part && parts.add(o.userData.part));
      ok(
        ['Шинное соединение', 'Уплотнитель', 'Уголки', 'Болты', 'Клипсы'].every(t =>
          [...parts].some(p => p.startsWith(t))
        ),
        'shaft joints drawn by the shared function: ' + [...parts].join(' | ')
      );
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
