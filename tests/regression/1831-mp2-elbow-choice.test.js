// mp2. The elbow of a wall outlet on a TECE plate (the owner 2026-12-23: a longer elbow, not an extension): «auto» takes the shortest whose thread comes to the finished face or stays ≤ 5 mm under it; one that is too
// long — the remark with the millimetres and what to do (the plate deeper, another plate, the cutter 740131); no longer elbow for Ø20 — the extension with a remark; the port is the mouth of the thread.
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t = 0.06) => Math.abs(a - b) <= t;
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;
    S.ents.length = 0;
    S.wtypes = defaultWallTypes();
    const base = S.wtypes.find(t => t.id === 'wt_c111');
    S.wtypes.push({ ...base, id: 'wt_ps75', prof: 75 }, { ...base, id: 'wt_ps50', prof: 50 });
    const W = {};
    ['ps50', 'ps75', 'gb'].forEach((k, i) => {
      const th = computeType(S.wtypes.find(t => t.id === 'wt_' + k)).total;
      W[k] = addEnt({
        type: 'wall',
        a: P(-3000, i * 4000),
        b: P(3000, i * 4000),
        th,
        h: 2700,
        z: 0,
        wt: 'wt_' + k,
        layer: 'Стены'
      });
    });
    const tile = (k, on) => {
      const w = W[k];
      w.zones = on
        ? [
            newZone({ w, wi: wallInfo(w), side: -1 }, 0, 6000, 0, 2400, {
              k: 'tile',
              col: '#ddd',
              joint: 'tile',
              mount: 'surface'
            })
          ]
        : [];
      documentState.docVer++;
    };
    const mk = (k, cfg, x = 300) => {
      const w = W[k];
      const e = addEnt({
        type: 'fix',
        kind: 'wout',
        p: P(x, w.a.y - w.th / 2),
        rot: 0,
        host: w.id,
        z: 0,
        cfg: { ...FIXK.wout.cfg(), ...FIXK.wout.cfgNew(), sinkA: false, sew: 0, ...cfg },
        layer: 'Сантехника'
      });
      documentState.docVer++;
      return e;
    };
    const rows = e => FIXK.wout.spec(e).map(r => r[1] + ' × ' + r[2]);
    const LEN = { null: 42, 768503: 54, 768502: 82, 708614: 82 };
    const chk = (k, cfg, art, elb, over) => {
      const e = mk(k, cfg),
        s = woutSeat(e),
        m = k + JSON.stringify(cfg);
      ok(s.art === art && s.elb.art === elb, `${m}: ${s.art} ${s.elb.art}`);
      ok(near(s.over, over), `${m}: over ${s.over}`);
      // the chain of sizes: the back of the sheet, the sheet, the insulation, the elbow
      ok(near(s.yT + s.cut, s.y0 + s.P.t + s.stand + LEN[s.elb.art]), m + ' chain');
      ok(near(s.axis, s.y0 + s.P.t + s.stand + 15), m + ' axis: L3 − L2 = 15');
      // no shorter elbow would do
      if (elb) ok(s.yT - LEN[elb] + (elb === '768503' ? 42 : 54) < s.fin - 5, m + ' the shortest one');
      for (const q of portsOf(e)) ok(near(q.y, s.port), m + ' port ' + q.y);
      ok(s.port === (s.ext > 5 ? s.fin : s.yT), m + ' the port is the mouth');
      return e;
    };
    // --- 1. no finish
    chk('gb', { sys: 'hgc', pitch: 75 }, '721005', null, 0); // the ordinary one is 0.8 mm deep: enough
    chk('gb', { pitch: 150 }, '720528', '768503', 0);
    let e = chk('ps50', { pitch: 150 }, '721005', '768503', 5.7);
    let I = woutIssues(e);
    ok(
      I.length === 1 && I[0].lvl === 'warn' && /768503 \(54 мм\) торчит .* на 6 мм/.test(I[0].msg),
      I.map(i => i.msg).join()
    );
    ok(
      !/утопите|740131/.test(I[0].msg),
      '54 mm is not cut (its thread is 14 mm), ПС50 has no depth for the plate: ' + I[0].msg
    );
    // --- 2. a tile (13 mm with the glue)
    for (const k of ['ps50', 'ps75', 'gb']) tile(k, true);
    chk('gb', { sys: 'hgc', pitch: 75 }, '721005', '768503', 0);
    e = chk('ps75', { pitch: 150 }, '720528', '768502', 8.7);
    ok(
      rows(e).some(r => /^TECE 768502 .* × 2$/.test(r)) && !rows(e).some(r => /768516|Удлинитель/.test(r)),
      rows(e).join('; ')
    );
    I = woutIssues(e).find(i => /торчит/.test(i.msg));
    ok(/на 9 мм/.test(I.msg) && /утопите пластину ещё на 9 мм/.test(I.msg) && /740131/.test(I.msg), I.msg);
    // the advice works: the plate deeper …
    const e2 = mk('ps75', { pitch: 150, sink: 9 });
    ok(!woutIssues(e2).some(i => /торчит/.test(i.msg)) && woutSeat(e2).elb.art === '768502', 'sunk by 9');
    ok(
      mk('ps75', { pitch: 150, sink: 60 }) && woutIssues(S.ents[S.ents.length - 1]).some(i => i.lvl === 'bad'),
      'too deep'
    );
    // … or the thread is cut
    const e3 = mk('ps75', { pitch: 150, trim: true }),
      s3 = woutSeat(e3);
    ok(near(s3.yT, 13) && near(s3.cut, 8.7) && !woutIssues(e3).some(i => /торчит/.test(i.msg)), 'cut ' + s3.cut);
    ok(
      rows(e3).some(r => /740131, 9 мм × 2/.test(r)),
      rows(e3).join('; ')
    );
    // another plate
    ok(
      /другая пластина: TECE 721005/.test(
        woutIssues(mk('gb', { pitch: 150 }))
          .map(i => i.msg)
          .join()
      ),
      'another plate'
    );
    // --- 3. Ø20: no longer elbow, the extension with a remark, the port on the finished face
    e = chk('ps75', { d: 20 }, '720528', null, 0);
    ok(
      rows(e).some(r => /^Удлинитель ½″.* 31 мм/.test(r)),
      rows(e).join('; ')
    );
    ok(
      woutIssues(e).some(i => i.lvl === 'info' && /31 мм глубже/.test(i.msg) && /Ø20/.test(i.msg)),
      'remark'
    );
    // --- 4. by hand, bronze, a kit
    e = mk('ps75', { elb: '708614' });
    ok(
      rows(e).some(r => /^TECE 708614/.test(r)),
      'bronze'
    );
    e = mk('ps75', { elb: 'std' });
    ok(woutSeat(e).elb.art === null && rows(e).some(r => /Удлинитель/.test(r)), 'std by hand');
    e = mk('ps75', { fix: '765130' });
    ok(
      woutSeat(e).elb.art === null && woutIssues(e).some(i => /в комплекте TECE 765130/.test(i.msg)),
      'a kit has its elbows'
    );
    e = mk('ps75', { snd: 'foam' });
    ok(rows(e).some(r => /718022/.test(r)) && !rows(e).some(r => /718017/.test(r)), 'the element for the longer elbow');
    // --- 5. «auto»: the plate goes deeper exactly as far as the thread stands out, while there is room; the rest is cut (info), no warning
    e = mk('ps75', { pitch: 150, sinkA: true });
    let s = woutSeat(e);
    ok(
      near(s.rec, 8.7) && near(s.yT, 13) && s.cut === 0 && s.over === 0 && !woutIssues(e).length,
      'ps75: exactly ' + s.rec
    );
    ok(s.W.skin + s.W.cav + s.y0 >= 1 + 12 - s.P.t - s.stand - 0.01, 'the tips of the screws are off the other board');
    e = mk('ps50', { pitch: 150, sinkA: true });
    s = woutSeat(e);
    ok(s.rec === 1 && near(s.cut, 19.7) && near(s.port, 13), `ps50: ${s.rec} ${s.cut}`);
    I = woutIssues(e);
    ok(
      I.length === 1 && I[0].lvl === 'info' && /подрезать по плитке на 20 мм \(фреза TECE 740131\)/.test(I[0].msg),
      JSON.stringify(I)
    );
    ok(
      rows(e).some(r => /740131, 20 мм/.test(r)),
      'the cut in the specification'
    );
    e = mk('gb', { pitch: 150, sinkA: true });
    s = woutSeat(e);
    ok(near(s.rec, 13.2) && s.deep <= W.gb.th / 2 && !woutIssues(e).length, 'gb: ' + s.rec + ' deep ' + s.deep);
    // 54 mm is not cut: the rest — a warning
    tile('ps50', false);
    I = woutIssues(mk('ps50', { pitch: 150, sinkA: true }));
    ok(I.length === 1 && I[0].lvl === 'warn' && /глубже нельзя: мешает лист/.test(I[0].msg), JSON.stringify(I));
    tile('ps50', true);
    // the tips of the screws 720524 count: one outlet in ПС50 — 721005 (43 + 4.8), not 720527 (47 + 5.8 > 50); by hand — a warning with the plate that suits
    e = mk('ps50', { sys: 'h', sinkA: true });
    s = woutSeat(e);
    ok(s.art === '721005' && !woutIssues(e).some(i => /саморезы/.test(i.msg)), 'ps50, one outlet: ' + s.art);
    I = woutIssues(mk('ps50', { sys: 'h', sinkA: true, fix: '720527' })).find(i => /саморезы/.test(i.msg));
    ok(I && I.lvl === 'warn' && /заходят в лист с другой стороны на 3 мм; возьмите 721005/.test(I.msg), I && I.msg);
    ok(woutSeat(mk('ps75', { sys: 'h', sinkA: true })).art === '720527', 'ps75 has room for 720527');
    for (const k of ['ps50', 'ps75'])
      for (const c of [{ sys: 'h' }, { pitch: 150 }, { sys: 'hgc', pitch: 75 }])
        ok(!woutIssues(mk(k, { ...c, sinkA: true })).some(i => /саморезы/.test(i.msg)), k + ' auto: no clash');
    ok(
      woutSeat(mk('ps50', { sys: 'h', elb: undefined, sinkA: undefined })).art === '720527',
      'an older outlet is not changed'
    );
    // an outlet on the other side of the wall: the two plates share the depth and do not meet
    {
      S.ents = S.ents.filter(x => x.type === 'wall');
      const a = mk('ps75', { fix: '721005', pitch: 150, sinkA: true });
      const alone = woutSeat(a).rec;
      const b = mk('ps75', { fix: '721005', pitch: 150, sinkA: true, h: 900 });
      b.rot = 180;
      b.p = P(300, W.ps75.a.y + W.ps75.th / 2);
      documentState.docVer++;
      ok(near(woutSeat(a).rec, alone), 'at another height it does not matter');
      b.cfg.h = 0;
      documentState.docVer++;
      const sa = woutSeat(a);
      ok(
        sa.W.sgn !== woutSeat(b).W.sgn && sa.rec < alone && woutIssues(a).some(i => /с другой стороны/.test(i.msg)),
        'shared: ' + sa.rec
      );
    }
    // to the manual depth: the plate stays where it was
    S.ents = S.ents.filter(x => x.type === 'wall');
    e = mk('ps75', { pitch: 150, sinkA: true });
    e.cfg.sinkA = false;
    XT.fix.onSet(e, 'cfg.sinkA', false);
    ok(e.cfg.sink === 9, 'manual ' + e.cfg.sink);
    // --- 6. the shelves are flush with the studs: the board lies flat
    for (const cfg of [{ pitch: 150 }, { sys: 'h' }, { fix: '720550' }, { sys: 'hgc', pitch: 75 }])
      for (const k of ['ps50', 'ps75']) {
        const s = woutSeat(mk(k, cfg));
        ok(near(s.front, -s.W.skin), `${k} ${s.art} front ${s.front}`);
        ok(-s.y0 <= s.W.skin + s.W.cav + 1e-6, 'inside the cavity');
      }
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
