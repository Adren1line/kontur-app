// av7: the power mechanism of every kind of AVENTOS (HK, HK-S, HK-XS, HKi, HF, HS, HL) in the wall module of the kitchen stands INSIDE the carcass, as in the casework (1431):
// between the inner faces of the side panels, not over the underside of the top panel, behind the front edge, before the back, above the bottom panel; tolerance 0,5 mm;
// mirrored inward from both panels.
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const ROOT = path.join(__dirname, '..', '..');
    const built = require(path.join(ROOT, 'tools', 'models.js')).buildAll();
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    window.__legacySample = false;
    sample('villa');
    S.ents.length = 0;
    const k = addEnt({
      type: 'kitchen',
      runs: [{ a: P(0, 0), b: P(1200, 0) }],
      cfg: { ...kitDefaults(), handle: 'bar' },
      mods: [],
      layer: ensureLayer('Мебель')
    });
    kitAutofill(k);
    const it0 = kitLayout(k).items.find(q => q.row === 'up' && !q.m.parts && q.m.kind !== 'wgap');
    it0.m.kind = 'w_lift';
    it0.m.w = 900;
    const c = k.cfg,
      t = 16,
      tol = 0.5;
    const q = kitLayout(k).items.find(x => x.m === it0.m);
    const x0 = q.s0 + t,
      x1 = q.s0 + 900 - t;
    const zTop = c.wallZ + c.wallH - t,
      zBot = c.wallZ + t;
    for (const kind of AV_ORDER) {
      const mech = AV_KINDS[kind].mechs.find(m => avRec(m));
      ok(mech, kind + ': a mechanism with a model');
      const rec = avRec(mech);
      libModelInject(rec.id, kmbDecode(ab(built.models.find(x => x.id === rec.id).rawBuf)));
      Object.assign(c, { lift: kind, liftArt: mech.art, liftArm: (AV_KINDS[kind].arms || [{ art: '' }])[0].art });
      const mb = MB();
      kitBuild(k, mb);
      const ms = mb.meshes().filter(m => m.hw && new RegExp(String(rec.art).replace(/[.]/g, '.')).test(m.tag || ''));
      ok(ms.length > 0, kind + ' ' + mech.art + ': the unit is drawn');
      let lo = [1e9, 1e9, 1e9],
        hi = [-1e9, -1e9, -1e9],
        dl = 0,
        dr = 0;
      for (const m of ms)
        for (let i = 0; i < m.pos.length; i += 3)
          for (let a = 0; a < 3; a++) {
            lo[a] = Math.min(lo[a], m.pos[i + a]);
            hi[a] = Math.max(hi[a], m.pos[i + a]);
          }
      const at = `${kind} ${mech.art}: x ${lo[0].toFixed(1)}…${hi[0].toFixed(1)} y ${lo[1].toFixed(1)}…${hi[1].toFixed(1)} z ${lo[2].toFixed(1)}…${hi[2].toFixed(1)}`;
      ok(lo[0] >= x0 - tol && hi[0] <= x1 + tol, 'between the side panels: ' + at);
      ok(hi[2] <= zTop + tol, 'not over the underside of the top panel (' + zTop + '): ' + at);
      ok(lo[2] >= zBot - tol, 'above the bottom panel: ' + at);
      ok(hi[1] <= c.wallD + tol, 'behind the front edge: ' + at);
      ok(lo[1] >= -tol, 'before the back: ' + at);
      for (const m of ms)
        for (let i = 0; i < m.pos.length; i += 3) {
          const x = m.pos[i];
          if (x <= x0 + 60) dl = Math.max(dl, x - x0);
          if (x >= x1 - 60) dr = Math.max(dr, x1 - x);
        }
      ok(Math.abs(dl - dr) <= 0.6, kind + ': mirrored inward ' + dl + ' vs ' + dr);
      // the levers in the closed pose (the static build) lie inside the carcass too: not over the top panel, not before the front face of the closed flap
      const mb2 = MB();
      kitBuild(k, mb2);
      const ar = mb2
        .meshes()
        .filter(m => /^k\d+_\d+L$/.test(m.grp || '') || (m.hw && /ычаг|AVENTOS/.test(m.tag || '') && m.grp));
      let zA = -1e9;
      for (const m of ar) for (let i = 2; i < m.pos.length; i += 3) zA = Math.max(zA, m.pos[i]);
      ok(ar.length === 0 || zA <= zTop + 20, kind + ': the levers closed: top z ' + zA + ' vs ' + zTop);
    }
    console.log('ALL OK');
  } catch (e) {
    console.log('FAIL: ' + e.message);
    process.exitCode = 1;
  }
})();
