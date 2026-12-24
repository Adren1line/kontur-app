// Batch cb1 (owner 2026-12-20): the three-phase PIN comb bus (3P, 63 A, pitch 17.8 mm), modelled in SolidCraft (tools/sc-comb3p.py), next to
// the single-phase comb. The record of the library, the choice 1P / 3P of a row (авто: 3P for a run with a three-pole breaker), the comb over
// a row of 12 breakers: a tooth in every pole at the pitch of the poles, the phases L1, L2, L3 by turns, the housing behind the pins,
// the stub until the model is loaded, the specification (bars of 1 m, end caps), the clash box of the wires.
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    await new Promise(r => setTimeout(r, 500));
    const ROOT = path.join(__dirname, '..', '..');
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    const load = id => {
      const x = baker.findModels(path.join(ROOT, 'models', 'src')).find(k => k.json.id === id);
      ok(x, 'no source of ' + id);
      const b = baker.buildModel(x.dir, x.json);
      ok(b.kmb.length <= 600 * 1024, id + ' is over 0.6 MB: ' + b.kmb.length);
      libModelInject(id, kmbDecode(ab(b.kmb)));
    };
    // ---- the record: kinds, parts, the numbers of the sources
    const recs = libModelsOf('electrical', 'din');
    const r3 = recs.find(r => r.id === 'comb-3p-bus');
    ok(r3 && r3.meta.kinds.join() === 'comb3', 'the 3P comb is a record of electrical/din with the kind comb3');
    ok(r3.parts.slice().sort().join() === 'head,mid,tail,tooth1,tooth2,tooth3', 'parts: ' + r3.parts);
    const C = r3.meta.comb;
    ok(
      C.pitch === 17.8 &&
        C.pinW === 4 &&
        C.pinL === 11.5 &&
        C.t === 1.4 &&
        C.w === 15.5 &&
        C.h === 13.5 &&
        C.perBar === 54,
      'numbers of the drawing / EKF'
    );
    ok(r3.art === 'уточнить', 'the article is not invented');
    ok(recs.find(r => r.id === 'comb-1p-bus').meta.kinds.join() === 'comb', 'the 1P comb stays');
    // ---- the choice
    ok(
      combPhases(['mcb1', 'mcb1']) === 1 && combPhases(['mcb1', 'mcb3']) === 3 && combPhases(['mcb4']) === 3,
      'авто: 3P for a three-pole breaker'
    );
    ok(combPhases(['mcb3'], '1p') === 1 && combPhases(['mcb1', 'mcb1'], '3p') === 3, 'the choice of the row wins');
    // ---- 3D: the comb over 12 breakers of 1 module
    const draw = (f, ...a) => {
      const mb = MB();
      f(mb, ...a);
      const out = [];
      for (const m of mb.meshes()) out.push(m);
      return out;
    };
    const box = ms => {
      const lo = [1e9, 1e9, 1e9],
        hi = [-1e9, -1e9, -1e9];
      for (const m of ms)
        for (let i = 0; i < m.pos.length; i += 3)
          for (let a = 0; a < 3; a++)
            ((lo[a] = Math.min(lo[a], m.pos[i + a])), (hi[a] = Math.max(hi[a], m.pos[i + a])));
      return { lo, hi };
    };
    const XA = 200,
      ZR = 500,
      YM = -80;
    const stub = draw(comb3D, XA, XA + 17.5 * 12, ZR, YM, 'mcb1', 3);
    ok(
      stub.length === 1 && stub[0].tag === 'Шина-гребёнка 3P (по габариту)',
      'the stub until the model is loaded: ' + stub.map(m => m.tag)
    );
    const sb = box(stub);
    near(sb.hi[1] - sb.lo[1], 15.5, 0.01, 'the stub: the width of the housing');
    load('comb-3p-bus');
    const ms = draw(comb3D, XA, XA + 17.5 * 12, ZR, YM, 'mcb1', 3);
    const tris = ms.reduce((s, m) => s + (m.idx ? m.idx.length / 3 : m.pos.length / 9), 0);
    ok(tris > 2000 && tris < 15000, 'the model, not the stub: ' + tris + ' triangles');
    const b = box(ms);
    const wy = YM + 70 - 17,
      wz = ZR + 40.4; // the window of the breaker by the ports of its record (em1)
    near(b.lo[0], XA - 2 * (17.5 / 17.8), 0.2, 'the left end cap at the start of the run');
    near(b.hi[0], XA + 17.5 * 12 + 2 * (17.5 / 17.8), 0.2, 'the right end cap at the end of the run');
    near(b.hi[1], wy + 2, 0.05, 'the housing: 2 mm behind the axis of the pins');
    near(
      b.lo[1],
      wy - 13.5,
      0.05,
      'the housing: 13.5 mm in front of the axis of the pins (to the face of the breaker)'
    );
    near(b.lo[2], wz + 0.4 - 11.5, 0.05, 'the pins go 11.5 mm down into the windows');
    near(b.hi[2], wz + 0.4 + 13.5, 0.05, 'the housing 13.5 mm high over the face of the terminals');
    // the pins: the copper below the open face, one per pole at the pitch of the poles, centred on the poles
    const V = [];
    for (const m of ms)
      for (let i = 0; i < m.pos.length; i += 3) if (m.pos[i + 2] < wz + 0.4 - 3) V.push([m.pos[i], m.pos[i + 1]]);
    const poles = Array.from({ length: 12 }, () => []);
    for (const [x, y] of V) {
      const i = Math.floor((x - XA) / 17.5);
      ok(i >= 0 && i < 12, 'a pin outside the run: ' + x);
      poles[i].push([x, y]);
      near(y, wy, 0.71, 'the pin on the axis of the windows');
    }
    poles.forEach((P, i) => {
      ok(P.length > 0, 'pole ' + (i + 1) + ' has its pin');
      const xs = P.map(p => p[0]);
      near(
        (Math.min(...xs) + Math.max(...xs)) / 2,
        XA + 17.5 * (i + 0.5),
        0.01,
        'pin ' + (i + 1) + ' in the middle of its pole'
      );
      near(Math.max(...xs) - Math.min(...xs), 4, 0.01, 'pin ' + (i + 1) + ' is 4 mm wide');
    });
    // the phases by turns: the tooth of pole i reaches the plate of the phase (i mod 3) + 1 — the depth of the tooth grows L1 < L2 < L3
    const reach = Array.from({ length: 12 }, () => 1e9);
    for (const m of ms)
      for (let i = 0; i < m.pos.length; i += 3) {
        const x = m.pos[i],
          z = m.pos[i + 2];
        const p = Math.floor((x - XA) / 17.5);
        // the teeth only: the copper within the width of the pin and under the plates (the housing and the plates run along the whole row)
        if (p < 0 || p > 11 || Math.abs(x - (XA + 17.5 * (p + 0.5))) > 2.01 || z > wz + 0.4 + 7.01) continue;
        if (!/зуб/.test(m.tag || '')) continue;
        if (m.pos[i + 1] < reach[p]) reach[p] = m.pos[i + 1];
      }
    const ph = reach.map(y => wy - y);
    for (let i = 0; i < 12; i++)
      near(ph[i], ph[i % 3], 0.05, 'pole ' + (i + 1) + ': the tooth of the phase ' + ((i % 3) + 1));
    ok(
      ph[0] < ph[1] - 3 && ph[1] < ph[2] - 3,
      'the teeth of L1, L2, L3 reach three plates: ' + ph.slice(0, 3).map(v => v.toFixed(1))
    );
    // every pole adds one period of the housing and one tooth
    const t = n =>
      draw(comb3D, XA, XA + 17.5 * n, ZR, YM, 'mcb1', 3).reduce(
        (s, m) => s + (m.idx ? m.idx.length / 3 : m.pos.length / 9),
        0
      );
    ok(t(7) - t(6) === t(6) - t(5) || Math.abs(t(7) - t(6) - (t(6) - t(5))) < 120, 'one period and one tooth per pole');
    // ---- the panel: a row of 12 single-pole breakers, the choice of the row, the 3D, the specification
    const P_ = S.x.panel;
    const mk = (k, g) => ({ id: uid(), k, r: MODL[k].r, g: g || [], label: '', row: 0 });
    P_.box = 0;
    P_.auto = false;
    P_.mods = [
      ...Array.from({ length: 12 }, (_, i) => mk('mcb1', [i + 1])),
      { ...mk('nbus'), row: 1 },
      { ...mk('pebus'), row: 1 }
    ];
    delete P_.comb;
    P_.cover = false; // the inside is drawn without the cover only (em1)
    let runs = panelCombRuns();
    ok(
      runs.length === 1 && runs[0].poles === 12 && runs[0].ph === 1,
      'авто: 12 single-pole breakers get the 1P comb: ' + JSON.stringify(runs)
    );
    const specRows = () => specRowsPriced().filter(r => /Щит/.test(r.sec));
    ok(!specRows().some(r => /PIN 3P/.test(r.name)), 'no 3P line for the 1P comb');
    P_.comb = { 0: '3p' };
    runs = panelCombRuns();
    ok(runs[0].ph === 3 && runs[0].poles === 12, 'the row chosen 3P');
    const rows = specRows();
    const bar = rows.find(r =>
      /^Шина соединительная PIN 3P 63 А, 1 м \(шаг 17,8 мм\), отрезки 12 полюс\.$/.test(r.name)
    );
    ok(bar && bar.q === 1 && bar.u === 'шт', 'the bar line: ' + rows.map(r => r.name + ' ' + r.q).join(' | '));
    const cap = rows.find(r => r.name === 'Заглушка торцевая для шины 3P');
    ok(cap && cap.q === 2, 'two end caps');
    ok(
      rows.some(r => /Шины N и PE, гребёнка \(комплект\)/.test(r.name)),
      'the kit line is as it was'
    );
    // the bars of 1 m: 54 poles a bar (EKF pin-03-63)
    const s2 = comb3Spec([30, 30, 20]);
    ok(s2.bars === 2 && s2.caps === 6, 'pieces 30 + 30 + 20 → 2 bars, 6 caps: ' + JSON.stringify(s2));
    ok(comb3Spec([60]).bars === 2 && comb3Spec([]) === null, 'a piece longer than a bar takes two');
    // the 3D of the panel: the 3P comb (the model) is drawn, the single-phase one is not
    const e = { z: 1700, meshes: [] };
    panelMeshes(e);
    const tags = new Set((e.meshes || []).map(m => m.tag));
    ok(
      [...tags].some(t => /Шина-гребёнка 3P/.test(t)),
      'the panel has the 3P comb: ' + [...tags].filter(t => /гребёнка/.test(t))
    );
    ok(![...tags].includes('Шина-гребёнка'), 'and not the 1P one');
    // the wires do not pass through the housing of the 3P comb (the rule R14)
    const ck = panelWireClash();
    ok(
      !ck.some(c => c.kind === 'comb'),
      'no wire through the comb: ' + JSON.stringify(ck.filter(c => c.kind === 'comb')).slice(0, 300)
    );
    // a three-pole breaker in the run: авто 3P
    delete P_.comb;
    P_.mods.splice(0, 3, mk('mcb3'));
    ok(panelCombRuns()[0].ph === 3, 'авто: the run with mcb3 gets 3P');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
