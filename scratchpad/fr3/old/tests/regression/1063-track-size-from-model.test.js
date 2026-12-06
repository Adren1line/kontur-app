// Recessed track: the size of the channel is taken from the model (owner 2026-12-06, «приведи к модели»): body 26.3 × 46.9, flanges 72.3 at 12.5 mm
// above the open side — from `meta.dim` of the record «track-gs-inmag-25», not constants of the program. It drives the plan outline, the check of the room above a GKL
// ceiling, the cut in the GKL, the framing profiles beside the flanges and the stretch-ceiling insert. The model is the same for the magnetic 12, 24 and 48 V
// (meta.volts); in the program it is chosen for the system mag48, «Магнитный 24 В (slim)» keeps its own size (22 × 50) until the owner says it is the same profile.
// The cutting plan, the power supply and the specification do not depend on it.
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    const ID = 'track-gs-inmag-25';
    const rec = libModelInfo(ID);
    // --- 1. the numbers are data of the record and agree with the geometry of the section
    const d = rec.meta.dim;
    ok(d && d.w === 26.3 && d.h === 46.9 && d.fl === 72.3 && d.flOff === 12.5, 'meta.dim: ' + JSON.stringify(d));
    near(rec.profile.h, d.h, 0.1, 'height of the section = meta.dim.h');
    near(rec.profile.w, d.fl, 0.1, 'width of the section = meta.dim.fl');
    ok(rec.meta.volts.join() === '12,24,48', 'one model for 12, 24 and 48 V');
    ok(TRK.mag48.W.recessed === undefined && TRK.mag48.H.recessed === undefined, 'no recessed constants in the code');
    // --- 2. trackSize: the model for the version that has it, TRK for the others (numbers of the program are not changed)
    const sz = (kind, mount) => trackSize({ kind, mount });
    let s = sz('mag48', 'recessed');
    ok(s.W === 26.3 && s.H === 46.9 && s.FL === 72.3 && s.OFF === 12.5, 'mag48 recessed from the model: ' + JSON.stringify(s));
    s = sz('mag48', 'surface');
    ok(s.W === 20 && s.H === 45 && s.FL === 20, 'surface 48 V as before');
    s = sz('mag48', 'susp');
    ok(s.W === 20 && s.H === 45, 'suspended 48 V as before');
    s = sz('mag24', 'recessed');
    ok(s.W === 22 && s.H === 50 && s.FL === 34, 'slim 24 V recessed is not replaced silently: ' + JSON.stringify(s));
    s = sz('ph1', 'recessed');
    ok(s.W === 42 && s.H === 40, '230 V recessed as before');
    // the choice of the model is by data: every recessed magnetic system of the program that has the record
    const withModel = Object.keys(TRK).filter(k => trackModelId({ kind: k, mount: 'recessed' }) === ID);
    ok(withModel.join() === 'mag48', 'systems with the model: ' + withModel);
    // a changed record changes the size (no copy in the code)
    const keep = rec.meta.dim;
    rec.meta.dim = { w: 30, h: 60, fl: 42, flOff: 12.5 };
    ok(sz('mag48', 'recessed').H === 60, 'the size follows the record');
    rec.meta.dim = keep;
    // --- 3. the check of the room above a GKL ceiling: H + 20 mm
    S.ents.length = 0;
    const room = [P(0, 0), P(6000, 0), P(6000, 4000), P(0, 4000)];
    const ceil = gap =>
      addEnt({ type: 'ceil', kind: 'gkl', pts: room.map(p => P(p.x, p.y)), z: 2700, gap, sys: 'П112', layers: 1, sheet: 'ГКЛ', stepB: 1000, stepC: 500, stepH: 900, layer: 'Потолки' });
    const c = ceil(60);
    const tr = addEnt({ type: 'track', kind: 'mag48', mount: 'recessed', col: 'black', z: 2700, drop: 400, stocks: [3000, 2000], pts: [P(500, 500), P(3500, 500), P(3500, 2500)], layer: 'Освещение' });
    const bad = () => trackChecks(tr).filter(r => r[0] === 'bad' && /Мало места над ГКЛ/.test(r[1]));
    ok(bad().length === 1 && /≥ 66\.9 мм/.test(bad()[0][1]), 'gap 60 < 66.9: ' + JSON.stringify(bad()));
    c.gap = 66;
    ok(bad().length === 1, 'gap 66 is not enough (was enough with 80 only)');
    c.gap = 67;
    ok(bad().length === 0, 'gap 67 is enough (the old number asked 80)');
    c.gap = 79;
    ok(bad().length === 0, 'gap 79 is enough now');
    // --- 4. the niche in the GKL: the cut is the body, the framing is beside the flanges
    const mb = MB();
    ceilExtras(c, mb);
    const ms = mb.meshes();
    const yr = tag => {
      const a = ms.filter(m => m.tag === tag);
      let lo = 1e9,
        hi = -1e9;
      for (const m of a) for (let i = 0; i < m.pos.length; i += 3) if (m.pos[i] < 3400) (lo = Math.min(lo, m.pos[i + 1])), (hi = Math.max(hi, m.pos[i + 1]));
      return [lo, hi];
    };
    let [lo, hi] = yr('Вырез в ГКЛ под трек');
    near(hi - lo, 26.3 + 2, 0.05, 'cut in the GKL = body + 2');
    near((hi + lo) / 2, 500, 0.05, 'cut is centred on the axis');
    [lo, hi] = yr('Обрамление ниши трека: ПП 60/27 по двум сторонам');
    near(hi - lo, 2 * (72.3 / 2 + 30) + 60, 0.05, 'framing profiles stand beside the flanges (72.3 / 2 + 30 from the axis)');
    // --- 5. the cutting plan, the power and the specification do not depend on the size
    const C = trackCut(tr);
    ok(C.L > 0 && C.buy && C.drivers, 'cutting plan');
    const spec = [];
    XT.track.spec(tr, (sec, key, row, f) => {
      const r = { q: 0, ids: [] };
      f(r);
      spec.push(key + ':' + row.name + ':' + r.q);
    });
    ok(spec.some(x => /Обрамление ниши встроенного трека в ГКЛ/.test(x)), 'GKL framing row stays');
    ok(spec.every(x => !/46\.9|26\.3|72\.3/.test(x)), 'no size in the names of the rows');
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack.split('\n').slice(0, 3).join(' | '));
  }
})();
