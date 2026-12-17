// fa1: revision of every height / mark field of the properties panel. A field must act: in the 3D model (the extent along Z moves, the cache
// key changes), in what depends on it (cable drops, lengths), and it must respect the slab over the room: a thing on / under the ceiling is never
// held above the underside of the slab («Плита потолка»), a wall thing never above its wall, a thing in the floor has no height to type.
// Part A scans the demo project: every element kind, every height-like field the panel offers. Parts B–D are the rules by type.
setTimeout(() => {
  const fails = [];
  const ok = (c, m) => {
    if (!c) fails.push(m);
  };
  let checked = 0;
  /** A part of the audit that breaks (a function the old build does not have, an error in the model) is a defect of its own, the rest goes on. */
  const guard = (tag, fn) => {
    try {
      fn();
    } catch (x) {
      fails.push(`${tag}: broke (${x.message})`);
    }
  };
  try {
    window.__legacySample = false;
    /** Z extent of a model: [min, max] over all vertices (a node without vertices — a slab, a ceiling — counts as its own height). */
    const ext = o => {
      let lo = Infinity,
        hi = -Infinity;
      const put = z => {
        lo = Math.min(lo, z);
        hi = Math.max(hi, z);
      };
      const hash = [];
      const walk = (m, oz) => {
        const z0 = oz + ((m.position && m.position.z) || 0);
        const g = m.geometry;
        const p = g && g.attributes && g.attributes.position;
        if (p && p.array) for (let i = 2; i < p.array.length; i += 3) (put(p.array[i] + z0), hash.push(Math.round(p.array[i] + z0)));
        else if (g) (put(z0), hash.push(Math.round(z0)));
        for (const c of m.children || []) walk(c, z0);
      };
      walk(o, 0);
      return lo === Infinity ? null : { z: [Math.round(lo), Math.round(hi)], set: [...new Set(hash)].sort((a, b) => a - b) };
    };
    const snap = e => {
      documentState.docVer++;
      delete e.rt;
      let g = null;
      try {
        g = build3(e);
      } catch (x) {
        return { k: key3(e), m: null, err: x.message };
      }
      return { k: key3(e), m: g ? ext(g) : null };
    };
    /** Writes a field the way the panel does: a simple field through fieldSet, a form field through the path writer and the onSet of the type. */
    const panelSet = (e, k, v, via) => {
      const X = XT[e.type];
      if (via === 'f' && fieldsFor(e).some(f => f.k === k)) fieldSet(e, k, String(v));
      else {
        setPathX(e, k, v);
        if (X.onSet) X.onSet(e, k, v);
      }
    };

    // ---------- A. the demo project: every kind, every height-like field ----------
    sample('modern');
    const HEI = /Отметк|Высот|От пола|Низ|Верх|Ось штанги|центра экрана|Подоконник|Уровень/i;
    const MARK = /Отметк|Низ|От пола|Высота установки|центра|Ось штанги|Подоконник|Верх карниза|Высота врезки|Высота оси/i;
    // fields that are not the height of a thing in the model: the plane of a calculation, the size of a text on the sheet
    const NOT3D = new Set(['wire:|z', 'lcalc:|h', 'acalc:|h', 'dim:|dth', 'text:|h', 'opening:|r', 'molding:|railZ', 'rhatch:plastic|h']);
    // the height is inside a part of the model that the extent cannot tell (a stub in a riser, a glass that is not drawn in this variant)
    const INSIDE = /^fix:riser[WK]\|cfg\.(nodes|tees|rev)|^fix:shower\|cfg\.glassH|^ac:(duct|split)\|z$|^kisland/;
    const seen = new Set();
    const rowsA = [];
    for (const e of S.ents.slice()) {
      const key = e.type + ':' + (e.kind || '');
      if (seen.has(key)) continue;
      seen.add(key);
      const X = XT[e.type];
      let html = '';
      try {
        html = X && X.panel ? X.panel(e) : '';
      } catch (err) {}
      const re = /<(?:dt|label|div class="[^"]*")[^>]*>([^<]{2,80})<\/(?:dt|label|div)>\s*(?:<dd[^>]*>)?\s*<(?:input|select)[^>]*data-([xf])="([^"]+)"/g;
      let m;
      while ((m = re.exec(html))) rowsA.push({ e, key, l: m[1], k: m[3], via: m[2] === 'f' ? 'f' : 'x' });
      for (const f of X && X.fields ? X.fields(e) : []) if (f.k && f.num) rowsA.push({ e, key, l: f.l, k: f.k, via: 'f' });
    }
    for (const r of rowsA) {
      if (!HEI.test(r.l)) continue;
      const tag = `${r.key}|${r.k}`;
      const E = addEnt(Object.assign(JSON.parse(JSON.stringify(r.e)), { id: undefined }));
      const v0 = getPath(E, r.k);
      if (v0 != null && typeof v0 !== 'number' && !/^-?\d/.test(String(v0))) {
        S.ents.splice(S.ents.indexOf(E), 1);
        continue;
      }
      // a field that is empty (the default of the type) is first given a value, then moved
      if (v0 == null || v0 === '') panelSet(E, r.k, 300, r.via);
      const a = snap(E);
      let dz = 150;
      const base0 = +getPath(E, r.k) || 0;
      panelSet(E, r.k, base0 + dz, r.via);
      let b = snap(E);
      // fh2: a field that sits at its limit (a rail on the ceiling, a fitting under the slab) cannot go up: it is moved down instead
      if (a.m && b.m && a.m.set.join() === b.m.set.join()) {
        dz = -150;
        panelSet(E, r.k, base0 + dz, r.via);
        b = snap(E);
      }
      S.ents.splice(S.ents.indexOf(E), 1);
      if (NOT3D.has(tag) || INSIDE.test(tag)) continue;
      checked++;
      const was = a.m && a.m.set.join(),
        now = b.m && b.m.set.join();
      ok(a.k !== b.k, `A ${tag} «${r.l}»: the 3D cache key did not change`);
      if (a.m && b.m) {
        ok(was !== now, `A ${tag} «${r.l}»: the 3D model did not move (${JSON.stringify(a.m.z)} → ${JSON.stringify(b.m.z)})`);
        if (MARK.test(r.l)) {
          const sh = a.m.set.filter(z => b.m.set.includes(z + dz)).length;
          ok(sh > 0, `A ${tag} «${r.l}»: a mark must shift the model by the typed difference`);
        }
      }
    }
    const nA = checked;

    // ---------- the room for B–D: 6 × 4 m, walls 2700, a ceiling slab (top 2800, 200 thick: underside 2600) ----------
    const room = [P(0, 0), P(6000, 0), P(6000, 4000), P(0, 4000)];
    const mkRoom = withSlab => {
      S.ents.length = 0;
      S.ceil = 2700;
      S.elec.eng = true;
      documentState.docVer++;
      const wt = S.wtypes[0].id;
      for (const [a, b] of [
        [P(0, 0), P(6000, 0)],
        [P(6000, 0), P(6000, 4000)],
        [P(6000, 4000), P(0, 4000)],
        [P(0, 4000), P(0, 0)]
      ])
        addEnt({ type: 'wall', a, b, th: 200, h: 2700, z: 0, wt, layer: 'Стены' });
      if (withSlab)
        addEnt({ type: 'slab', pts: room.map(p => P(p.x, p.y)), th: 200, z: 2800, role: 'ceil', name: 'Плита потолка', layer: 'Перекрытия' });
    };
    mkRoom(true);
    const UNDER = 2600;

    // ---------- B. devices: every kind, the typed height is held (under the slab / inside the wall / none in the floor) ----------
    for (const kind of Object.keys(DEVK)) {
      const d = DEVK[kind];
      const e = addEnt({
        type: 'dev',
        kind,
        p: P(3000, 2000),
        rot: 0,
        z: d.mount === 'ceil' ? S.ceil : d.z,
        group: 1,
        sys: d.f === 'vterm' ? 'П1' : null,
        size: d.size || '',
        pw: d.pw || 0,
        flow: d.flow || 0,
        layer: 'Электрика'
      });
      checked++;
      const f = fieldsFor(e).find(x => /Отметка потолка|Высота установки/.test(x.l));
      ok(!!f, `B ${kind}: the height field is in the panel`);
      if (d.noZ) {
        ok(f && f.ro && !f.k, `B ${kind}: a device without a height of its own: read only`);
        continue;
      }
      if (d.mount === 'floor') {
        ok(f && f.ro && !f.k, `B ${kind}: a device in the floor has no height to type (read only with a reason)`);
        const z0 = e.z;
        fieldSet(e, 'z', '3500');
        ok(e.z === z0, `B ${kind}: the typed value is ignored in the floor`);
        continue;
      }
      const top = d.mount === 'ceil' ? UNDER : 2700;
      const at = z => {
        fieldSet(e, 'z', String(z));
        const s = snap(e);
        return { z: e.z, s };
      };
      const hi = at(9000);
      ok(e.z <= top, `B ${kind}: the typed 9000 is held at ${top} (now ${e.z})`);
      const ref = at(top);
      ok(hi.s.m && ref.s.m && hi.s.m.set.join() === ref.s.m.set.join(), `B ${kind}: the model at 9000 is the model at the limit`);
      const lo = at(top - 400);
      ok(e.z === top - 400, `B ${kind}: a value inside the limits is kept`);
      ok(lo.s.k !== ref.s.k, `B ${kind}: the cache key follows the height`);
      if (lo.s.m && ref.s.m) ok(lo.s.m.set.join() !== ref.s.m.set.join(), `B ${kind}: the model follows the height`);
      // an old project: the height was typed, then a slab was put in over it — drawn held, the panel shows what is drawn
      e.z = 9000;
      const old = snap(e);
      ok(old.m && ref.s.m && old.m.set.join() === ref.s.m.set.join(), `B ${kind}: a stale height above the limit is drawn held`);
      ok(fieldGet(e, 'z') <= top, `B ${kind}: the panel shows the held height`);
    }

    // ---------- C. the box in the ceiling (the owner's case) and what comes to it ----------
    mkRoom(true);
    guard('C jboxc', () => {
      const jb = addEnt({ type: 'dev', kind: 'jboxc', p: P(3000, 2000), rot: 0, z: 2700, group: 2, layer: 'Электрика' });
      const pn = addEnt({ type: 'dev', kind: 'panel', p: P(500, 100), rot: 0, z: 1500, group: null, layer: 'Электрика' });
      const w = addEnt({ type: 'wire', pts: [pn.p, jb.p], group: 2, cable: 'ВВГнг(А)-LS 3×2,5', method: 'ceil', z: methodZ('ceil'), from: pn.id, to: jb.id, layer: 'Электрика' });
      const upd = () => {
        delete w.rt;
        documentState.docVer++;
        changed();
      };
      const body = () => {
        documentState.docVer++;
        return ext(build3(jb)).z;
      };
      const entry = () => jbPorts(jb).map(p => p.z);
      const dropTo = () => {
        upd();
        return wireLen(w).drops;
      };
      checked += 6;
      upd();
      ok(body()[1] <= UNDER, `C jboxc: the box does not go above the slab (top ${body()[1]})`);
      const z0 = body();
      fieldSet(jb, 'z', '2300');
      const z1 = body();
      ok(jb.z === 2300, 'C jboxc: 2300 is kept');
      ok(z1[1] < z0[1] - 250, `C jboxc: the box follows the mark (${z0} → ${z1})`);
      ok(z1[1] <= 2300, `C jboxc: the box hangs from its mark (top ${z1[1]})`);
      const d1 = dropTo();
      ok(entry().every(z => z <= 2300), 'C jboxc: the entries are at the box');
      fieldSet(jb, 'z', '3300');
      ok(jb.z <= UNDER, `C jboxc: 3300 is held under the slab (${jb.z})`);
      ok(body()[1] <= UNDER, 'C jboxc: the held box is under the slab');
      const d2 = dropTo();
      ok(d2 !== d1, `C jboxc: the drop of the cable to the box follows the mark (${d1} → ${d2})`);
      // the cable ends at the entry, not at the old height
      const R = wireRoute(w);
      const dr = R.drops[R.drops.length - 1];
      ok(dr && Math.abs(Math.max(dr.z0, dr.z1) - Math.max(...entry())) < 60, 'C jboxc: the drop of the route reaches the entry of the box');
      // flush kind: the lid in the plane of the ceiling
      jb.jt = 'flushG';
      fieldSet(jb, 'z', '3300');
      ok(body()[1] <= UNDER + 50 && jb.z <= UNDER, 'C jboxc flush: held under the slab too');
      delete jb.jt;
      // the wire, the cache key and the old project (no typed height): the box at the underside of the slab as the room height held it before
      delete jb.z;
      upd();
      ok(Math.abs(body()[1] - (UNDER - 2)) <= 1, 'C jboxc: no height — the box under the slab');
      // the wall box (the old «Распаячная коробка»)
      const jw = addEnt({ type: 'dev', kind: 'jbox', p: P(0, 2000), rot: 0, z: 2550, group: 2, layer: 'Электрика' });
      fieldSet(jw, 'z', '9000');
      ok(jw.z <= 2700, 'C jbox: the wall box stays inside the wall');
    });
    // the wires of a wall device follow its height
    mkRoom(true);
    guard('C sock1', () => {
      const pn = addEnt({ type: 'dev', kind: 'panel', p: P(500, 100), rot: 0, z: 1500, group: null, layer: 'Электрика' });
      const so = addEnt({ type: 'dev', kind: 'sock1', p: P(4500, 100), rot: 0, z: 300, group: 2, layer: 'Электрика' });
      const w = addEnt({ type: 'wire', pts: [pn.p, P(4500, 100)], group: 2, cable: 'ВВГнг(А)-LS 3×2,5', method: 'ceil', z: methodZ('ceil'), from: pn.id, to: so.id, layer: 'Электрика' });
      const dr = () => {
        delete w.rt;
        documentState.docVer++;
        return wireLen(w).drops;
      };
      checked += 2;
      const d0 = dr();
      fieldSet(so, 'z', '1200');
      ok(dr() < d0, 'C sock1: the drop of the cable follows the height');
      const R = wireRoute(w);
      ok(R.drops.some(x => Math.abs(Math.min(x.z0, x.z1) - 1200) < 40), 'C sock1: the route ends at the new height');
    });

    // ---------- D. the rest, by type ----------
    mkRoom(true);
    guard('D track', () => {
      // a track hangs from the plane of the ceiling: held under the slab
      const tr = addEnt({ type: 'track', kind: 'mag48', mount: 'surf', col: '#222', z: '', drop: 0, stocks: [3000, 2000], pts: [P(1000, 1000), P(3000, 1000)], layer: 'Освещение' });
      checked++;
      tr.z = 3500;
      ok(trackZ(tr) <= UNDER, `D track: held under the slab (${trackZ(tr)})`);
      tr.z = 2300;
      ok(trackZ(tr) === 2300, 'D track: a lower mark is kept');
    });
    guard('D ceil', () => {
      // a ceiling: the mark and the space to the slab are one thing
      const c = addEnt({ type: 'ceil', kind: 'gkl', pts: room.map(p => P(p.x, p.y)), z: 2400, gap: 200, sys: 'П112', layers: 1, sheet: 'ГКЛ', stepB: 1000, stepC: 500, stepH: 900, layer: 'Потолки' });
      checked += 3;
      panelSet(c, 'z', 2300, 'x');
      ok(c.z === 2300 && c.gap === 300, `D ceil: the space to the slab follows the mark (${c.z} + ${c.gap})`);
      panelSet(c, 'gap', 500, 'x');
      ok(c.z === 2100 && c.gap === 500, `D ceil: the mark follows the space (${c.z} + ${c.gap})`);
      panelSet(c, 'z', 3000, 'x');
      ok(c.z === UNDER && c.gap === 0, `D ceil: a mark above the slab is held (${c.z} + ${c.gap})`);
    });
    guard('D rhatch', () => {
      // a hatch in the ceiling
      const hh = addEnt({ type: 'rhatch', kind: 'plastic', plane: 'ceil', p: P(1000, 1000), rot: 0, w: 400, h: 600, z: 2600, open: 'push', hinge: 'left', tileTh: 0, layer: 'Ревизионные люки' });
      checked++;
      panelSet(hh, 'z', 3500, 'x');
      ok(hh.z <= UNDER, `D rhatch (ceiling): held under the slab (${hh.z})`);
    });
    guard('D duct', () => {
      // a duct: the axis under the slab
      const du = addEnt({ type: 'duct', sys: 'П1', shape: 'round', d: 160, ins: 0, z: 2400, pts: [P(1000, 3000), P(4000, 3000)], layer: 'Вентиляция' });
      checked++;
      fieldSet(du, 'z', '3500');
      ok(ductAxisZ(du) + 80 <= UNDER + 1, `D duct: the axis is held under the slab (${ductAxisZ(du)})`);
    });
    guard('D pipe', () => {
      // a pipe: «Отметка оси в начале» moves the run (the points carry their own heights)
      const pi = addEnt({ type: 'pipe', sys: 'hvs', mat: PMAT.water[0], d: 20, z: 300, lay: '', pts: [Object.assign(P(1000, 500), { z: 300 }), Object.assign(P(2000, 500), { z: 300 })], layer: 'Водоснабжение' });
      checked++;
      panelSet(pi, 'z', 450, 'x');
      ok(pipeZ(pi)[0] === 450 && pipeZ(pi)[1] === 450, `D pipe: the start mark moves the run (${pipeZ(pi)})`);
    });
    console.log(`fields checked: ${checked} (demo scan ${nA}, rules ${checked - nA})`);
    if (fails.length) throw new Error(fails.length + ' defects:\n' + fails.join('\n'));
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.message);
    console.log('fields checked so far: ' + checked);
  }
}, 0);
