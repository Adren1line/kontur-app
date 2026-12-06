// fh2 (v59.164): the limit by the slab / wall / floor for the rest of the elements — windows and doors, air conditioners, supply units and fittings, heaters,
// wall cabinets and kitchen, TV, mirrors, curtains, pipes — by the same mechanism as the devices (v59.161) and the walls (v59.163): the hook
// `XT.<type>.zLim` (the form and fieldSet hold the typed value, the log says it), `heldZ` / `holdBuild` (a height typed long ago is drawn at the limit
// when a slab was put in later), a check for what is not drawn held (an opening above the wall, a pipe in the slab, a kitchen above the ceiling).
// A thing without a typed value behaves as before. The audit lists every defect («до» — the list of failures).
setTimeout(() => {
  const fails = [];
  const ok = (c, m) => {
    if (!c) fails.push(m);
  };
  let checked = 0;
  const guard = (tag, fn) => {
    try {
      fn();
    } catch (x) {
      fails.push(`${tag}: broke (${x.message})`);
    }
  };
  try {
    window.__legacySample = false;
    /** The highest vertex of a 3D model, mm. */
    const topOf = e => {
      documentState.docVer++;
      delete e.rt;
      const g = build3(e);
      let hi = -Infinity;
      const walk = (m, oz) => {
        const z0 = oz + ((m.position && m.position.z) || 0);
        const p = m.geometry && m.geometry.attributes && m.geometry.attributes.position;
        if (p && p.array) for (let i = 2; i < p.array.length; i += 3) hi = Math.max(hi, p.array[i] + z0);
        for (const c of m.children || []) walk(c, z0);
      };
      walk(g, 0);
      return Math.round(hi);
    };
    const key = e => (documentState.docVer++, key3(e));
    const room = [P(0, 0), P(6000, 0), P(6000, 4000), P(0, 4000)];
    let wS;
    const mkRoom = (slab = true) => {
      S.ents.length = 0;
      S.ceil = 2700;
      documentState.docVer++;
      const wt = S.wtypes[0].id;
      const ws = [];
      for (const [a, b] of [
        [P(0, 0), P(6000, 0)],
        [P(6000, 0), P(6000, 4000)],
        [P(6000, 4000), P(0, 4000)],
        [P(0, 4000), P(0, 0)]
      ])
        ws.push(addEnt({ type: 'wall', a, b, th: 200, h: 2700, z: 0, wt, layer: 'Стены' }));
      wS = ws[0];
      if (slab)
        addEnt({ type: 'slab', pts: room.map(p => P(p.x, p.y)), th: 200, z: 2800, role: 'ceil', name: 'Плита потолка', layer: 'Перекрытия' });
    };
    const GAP = typeof OP_TOP_GAP === 'number' ? OP_TOP_GAP : 50;
    const UNDER = 2600; // the underside of the slab
    const CEIL = 2400; // a finished ceiling
    /** Writes a field the way the panel does: a simple one through fieldSet, a form one through the form writer (zHold) and the onSet of the type. */
    const form = (e, k, v) => {
      if (typeof zHold === 'function') v = zHold(e, k, v);
      setPathX(e, k, v);
      const X = XT[e.type];
      if (X.onSet) X.onSet(e, k, v);
    };
    const fin = () => addEnt({ type: 'ceil', kind: 'gkl', pts: room.map(p => P(p.x, p.y)), z: CEIL, gap: 200, sys: 'П112', layers: 1, sheet: 'ГКЛ', stepB: 1000, stepC: 500, stepH: 900, layer: 'Потолки' });

    // ---------- windows and doors: the top not above the top of the wall, the bottom not under the clean floor ----------
    mkRoom(true);
    guard('window', () => {
      const w = addEnt({ type: 'window', host: wS.id, t: 2000, w: 1200, h: 1400, sill: 900, cfg: defWinCfg(1200), layer: 'Окна' });
      checked += 4;
      fieldSet(w, 'h', '3000');
      ok(w.sill + w.h <= 2700 - GAP, `window: the typed height 3000 is held under the wall (${w.sill}+${w.h})`);
      w.h = 1400;
      fieldSet(w, 'sill', '2500');
      ok(w.sill + w.h <= 2700 - GAP && w.h === 1400, `window: the typed sill 2500 is held, the size stays (${w.sill}+${w.h})`);
      fieldSet(w, 'sill', '-200');
      ok(w.sill >= 0, `window: a sill under the floor is held (${w.sill})`);
      // the slab cut the wall later: the window stays as it is, the check says it is above the wall
      w.sill = 900;
      w.h = 1700;
      wS.h = 2400;
      documentState.docVer++;
      ok(w.sill === 900 && w.h === 1700, 'window: the geometry is not changed silently');
      ok(openingChecks(w).some(c => /Проём выше стены/.test(c[1])), 'window: the check «проём выше стены» is there');
    });
    mkRoom(true);
    guard('door', () => {
      const d = addEnt({ type: 'door', host: wS.id, t: 3500, w: 900, h: 2100, cfg: defDoorCfg(), layer: 'Двери' });
      checked += 2;
      fieldSet(d, 'h', '3500');
      ok(d.h <= 2700 - GAP, `door: the typed height 3500 is held under the wall (${d.h})`);
      wS.h = 2000;
      d.h = 2100;
      documentState.docVer++;
      ok(d.h === 2100 && openingChecks(d).some(c => /Проём выше стены/.test(c[1])), 'door: stays as it is, the check is there');
    });
    mkRoom(true);
    guard('opening', () => {
      const o = addEnt({ type: 'opening', host: wS.id, t: 2000, w: 1000, h: 2100, sill: 0, shape: 'rect', layer: 'Стены' });
      checked++;
      form(o, 'h', 5000);
      ok(o.sill + o.h <= 2700 - GAP, `opening: the typed height is held (${o.h})`);
    });

    // ---------- air conditioners, supply units, fittings: the top of the body under the slab ----------
    mkRoom(true);
    guard('ac split', () => {
      const a = addEnt({ type: 'ac', kind: 'split', cap: 3.5, p: P(3000, 110), rot: 0, z: 2000, layer: 'Кондиционирование' });
      checked += 3;
      const H = acDim(a)[2];
      form(a, 'z', 4000);
      ok(a.z + H <= UNDER, `ac split: the typed bottom 4000 is held, the top of the body ${a.z + H} ≤ ${UNDER}`);
      a.z = 4000; // a slab put in over an old height
      ok(acZ(a) + H <= UNDER, `ac split: a stale height is drawn held (${acZ(a)} + ${H})`);
      ok(topOf(a) <= UNDER + 1, `ac split: the 3D body is under the slab (${topOf(a)})`);
    });
    guard('hvu', () => {
      const u = addEnt({ type: 'hvu', kind: 'ahu', model: 'komf-r700f', flow: 535, sysS: 'П1', sysE: 'В1', p: P(1200, 1200), rot: 0, z: 1500, layer: 'Вентиляция' });
      checked += 3;
      const H = hvDim(u)[2];
      form(u, 'z', 4000);
      ok(u.z + H <= UNDER, `hvu ahu: the typed bottom 4000 is held (${u.z} + ${H})`);
      u.z = 4000;
      ok(hvZ(u) + H <= UNDER, `hvu ahu: a stale height is drawn held (${hvZ(u)})`);
      const top0 = topOf(u);
      u.z = UNDER - H;
      ok(Math.abs(top0 - topOf(u)) <= 1, `hvu ahu: a stale height is drawn as at the limit (${top0} vs ${topOf(u)})`);
      const t = addEnt({ type: 'hvu', kind: 'tee', d: 200, d2: 160, ang: 90, sys: 'П1', p: P(3000, 3000), rot: 0, z: 2400, layer: 'Вентиляция' });
      checked++;
      form(t, 'z', 4000);
      ok(t.z + hvDim(t)[2] / 2 <= UNDER, `hvu tee: the fitting is held under the slab (${t.z})`);
    });

    // ---------- heaters: the top not above the wall, the bottom not under the clean floor ----------
    mkRoom(true);
    guard('rad', () => {
      const r = addEnt({ type: 'rad', kind: 'panel', p: P(2000, 140), rot: 0, host: wS.id, z: null, cfg: radDefaults('panel'), layer: 'Отопление' });
      checked += 4;
      const H = radModel(r).H;
      form(r, 'z', 4000);
      ok(r.z + H <= UNDER, `rad: the typed bottom 4000 is held under the top (${r.z} + ${H})`);
      form(r, 'z', -300);
      ok(r.z >= 0, `rad: a bottom under the floor is held (${r.z})`);
      r.z = 4000;
      ok(radModel(r).z0 + H <= UNDER, `rad: a stale bottom is drawn held (${radModel(r).z0})`);
      ok(topOf(r) <= UNDER + 5, `rad: the 3D body is under the top (${topOf(r)})`);
    });

    // ---------- wall furniture, kitchen, TV, mirror: the top under the finished ceiling ----------
    mkRoom(true);
    fin();
    guard('cab', () => {
      const c = addEnt({ type: 'cab', p: P(2000, 300), rot: 0, host: wS.id, z: 1400, cfg: cbDefaults('commode'), layer: 'Мебель' });
      checked += 3;
      form(c, 'z', 3000);
      ok(c.z + c.cfg.h <= CEIL, `cab: the typed bottom 3000 is held under the finished ceiling (${c.z} + ${c.cfg.h})`);
      c.z = 3000;
      ok(topOf(c) <= CEIL + 1, `cab: the 3D body of a stale height is under the finished ceiling (${topOf(c)})`);
      c.z = 1400;
      form(c, 'cfg.h', 3000);
      ok(c.z + c.cfg.h <= CEIL, `cab: the typed height is held (${c.z} + ${c.cfg.h})`);
    });
    guard('kitchen', () => {
      const k = addEnt({ type: 'kitchen', runs: [{ a: P(500, 3800), b: P(3500, 3800), n: P(0, -1) }], cfg: kitDefaults(), mods: [], layer: 'Кухня' });
      checked += 2;
      form(k, 'cfg.wallH', 3000);
      ok(k.cfg.wallZ + k.cfg.wallH <= CEIL, `kitchen: the typed height of the wall cabinets is held (${k.cfg.wallZ} + ${k.cfg.wallH})`);
      k.cfg.wallH = 1200;
      documentState.docVer++;
      ok(kitChecks(k).some(c => /выше чистового потолка/.test(c[1])), 'kitchen: the check «выше чистового потолка» is there');
    });
    guard('kisland / casework', () => {
      const i = { type: 'kisland', p: P(3000, 2000), cfg: {} };
      const w = { type: 'casework', p: P(3000, 2000), z: 0, cfg: {} };
      checked += 2;
      const hold = (e, k, v) => (typeof zHold === 'function' ? zHold(e, k, v) : v);
      ok(hold(i, 'cfg.H', 5000) <= CEIL, 'kisland: the height of the worktop is held under the finished ceiling');
      ok(hold(w, 'cfg.H', 5000) <= CEIL, 'casework: the height of the product is held under the finished ceiling');
    });
    guard('tv', () => {
      const t = addEnt({ type: 'tv', mount: 'wall', bracket: 'swivel', diag: 43, zc: 1300, p: P(500, 2000), rot: 0, layer: 'Мебель' });
      checked += 2;
      form(t, 'zc', 5000);
      ok(t.zc < CEIL, `tv: the centre of the screen is held (${t.zc})`);
      t.zc = 5000;
      ok(topOf(t) <= CEIL + 1, `tv: a stale height is drawn under the finished ceiling (${topOf(t)})`);
    });
    guard('mirror', () => {
      const m = addEnt({ type: 'mirror', host: wS.id, side: 1, p: P(2500, 100), pre: 'bath', th: 5, layer: 'Отделка', ...MRPRE.bath[1] });
      checked += 2;
      m.z = 1000;
      form(m, 'h', 5000);
      ok(m.z + m.h <= CEIL, `mirror: the typed height is held under the finished ceiling (${m.z} + ${m.h})`);
      m.z = 3000;
      ok(topOf(m) <= CEIL + 80, `mirror: a stale height is drawn held (${topOf(m)})`);
    });
    guard('curtain', () => {
      const c = addEnt({ type: 'curtain', kind: 'wall_rod', a: P(1000, 120), b: P(3000, 120), rows: 1, gap: CRK.wall_rod.gap, off: 90, z: 2200, rd: 25, layer: 'Отделка' });
      checked += 2;
      form(c, 'z', 3000);
      ok(c.z <= CEIL, `curtain: the typed top of the rod is held under the finished ceiling (${c.z})`);
      c.z = 3000;
      ok(topOf(c) <= CEIL + 80, `curtain: a stale height is drawn held (${topOf(c)})`);
    });

    // ---------- pipes: the axis with the insulation between the slab of the floor and the slab over it ----------
    mkRoom(true);
    guard('pipe', () => {
      const p = addEnt({ type: 'pipe', sys: 'hvs', mat: PMAT.water[0], d: 20, z: 300, lay: '', ins: 0, pts: [Object.assign(P(1000, 500), { z: 300 }), Object.assign(P(2000, 500), { z: 300 })], layer: 'Водоснабжение' });
      checked += 4;
      form(p, 'z', 5000);
      ok(pipeZ(p)[0] + 10 <= UNDER, `pipe: the typed mark 5000 is held under the slab (${pipeZ(p)[0]})`);
      form(p, 'z', -500);
      ok(pipeZ(p)[0] - 10 >= lvCur().top, `pipe: a mark under the slab of the floor is held (${pipeZ(p)[0]})`);
      for (const q of p.pts) q.z = 2700;
      documentState.docVer++;
      ok(validate().some(i => /уходит в плиту над ней/.test(i.msg)), 'pipe: a stale height — the check «в плиту над ней»');
      // a riser through the slab and a pipe in the screed are not judged
      p.pts = [Object.assign(P(1000, 500), { z: 300 }), Object.assign(P(1000, 500), { z: 2900 })];
      documentState.docVer++;
      ok(!validate().some(i => /уходит в плиту/.test(i.msg)), 'pipe: a vertical run is not judged');
    });

    // ---------- the old behaviour: no typed value, no slab — nothing is held ----------
    mkRoom(false);
    guard('no slab', () => {
      const r = addEnt({ type: 'rad', kind: 'panel', p: P(2000, 140), rot: 0, host: wS.id, z: null, cfg: radDefaults('panel'), layer: 'Отопление' });
      checked += 2;
      const a = key(r);
      ok(radModel(r).z0 === 120, `no typed height: the default of the type (${radModel(r).z0})`);
      ok(key(r) === a, 'no typed height: the cache key is stable');
    });
    console.log(`kinds checked: ${checked}`);
    if (fails.length) throw new Error(fails.length + ' defects:\n' + fails.join('\n'));
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.message);
    console.log('checked so far: ' + checked);
  }
}, 0);
