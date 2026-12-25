// pv1: the front drawing of the panel like the owner's sample (2026-12-20: «сделай её такой же у 2D-схемы щита. Обрати внимание, как показаны провода и соединения»):
// the wires are laid in lanes of the gutters and the side channels — no two parallel wires lie on each other (the demo panels and a dense panel of three rows),
// every wire has a marker sleeve at both ends with the same marking (the outgoing lines «4» / «N4» / «PE4»), the colours go by the phase (L1 yellow, L2 black,
// L3 red, N blue, PE yellow with green dashes), the bends are rounded, the width goes by the section; the drawing has the rails with the end stops, the comb strips
// «1P» / «3P», the input block and the internal article on the devices (no maker, em1). The 3D routes are not touched (1185 checks them).
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    // ph1: one table of the cores for the drawing and the 3D (panel-wiring.js PANEL_CORE)
    const PF_COL = {
      L1: PANEL_CORE.L1.col,
      L2: PANEL_CORE.L2.col,
      L3: PANEL_CORE.L3.col,
      N: PANEL_CORE.N.col,
      PE: PANEL_CORE.PE.col,
      PEg: PANEL_CORE.PE.alt,
      X: PANEL_CORE.X.col
    };
    /** Parallel pieces of two different wires that lie on each other: [{ i, j, at }]. */
    const overlaps = plan => {
      const segs = [];
      for (const q of plan.wires)
        for (let k = 0; k + 1 < q.pts.length; k++) {
          const [a, b] = [q.pts[k], q.pts[k + 1]];
          const h = Math.abs(a[1] - b[1]) < 1e-6,
            v = Math.abs(a[0] - b[0]) < 1e-6;
          ok(
            h || v,
            'every piece is horizontal or vertical (crossings only at a right angle): ' + JSON.stringify([a, b])
          );
          segs.push({
            i: q.i,
            h,
            c: h ? a[1] : a[0],
            lo: Math.min(h ? a[0] : a[1], h ? b[0] : b[1]),
            hi: Math.max(h ? a[0] : a[1], h ? b[0] : b[1]),
            sw: q.sw
          });
        }
      const out = [];
      for (let p = 0; p < segs.length; p++)
        for (let r = p + 1; r < segs.length; r++) {
          const A = segs[p],
            B = segs[r];
          if (A.i === B.i || A.h !== B.h) continue;
          if (Math.abs(A.c - B.c) >= (A.sw + B.sw) / 2) continue;
          if (Math.min(A.hi, B.hi) - Math.max(A.lo, B.lo) > 0.3)
            out.push({ i: A.i, j: B.i, at: [A.h ? 'h' : 'v', +A.c.toFixed(1), +Math.max(A.lo, B.lo).toFixed(1)] });
        }
      return out;
    };
    /** Marker sleeves that overlap each other. */
    const tagClash = plan => {
      const R = [];
      for (const q of plan.wires)
        for (const t of q.tags) {
          const L = t.len,
            x0 = t.ux < 0 ? t.x - L : t.ux > 0 ? t.x : t.x - t.w / 2,
            y0 = t.uy < 0 ? t.y - L : t.uy > 0 ? t.y : t.y - t.w / 2;
          R.push({ i: q.i, x0, y0, x1: x0 + (t.ux ? L : t.w), y1: y0 + (t.ux ? t.w : L) });
        }
      let n = 0;
      for (let a = 0; a < R.length; a++)
        for (let b = a + 1; b < R.length; b++) {
          const A = R[a],
            B = R[b];
          if (Math.min(A.x1, B.x1) - Math.max(A.x0, B.x0) > 0.05 && Math.min(A.y1, B.y1) - Math.max(A.y0, B.y0) > 0.05)
            n++;
        }
      return n;
    };
    const check = (name, plan) => {
      ok(plan.wires.length > 0, name + ': wires');
      const ov = overlaps(plan);
      const who = i => {
        const q = plan.wires.find(z => z.i === i);
        return (
          q.w.c +
          ':' +
          String(q.a).slice(-8) +
          '>' +
          String(q.b).slice(-8) +
          ' ' +
          JSON.stringify(q.pts.map(p => p.map(v => +v.toFixed(1))))
        );
      };
      ok(
        ov.length === 0,
        name +
          ': parallel wires lie on each other: ' +
          JSON.stringify(ov.slice(0, 3)) +
          ' ' +
          ov
            .slice(0, 2)
            .map(o => who(o.i) + ' / ' + who(o.j))
            .join(' | ')
      );
      ok(tagClash(plan) === 0, name + ': marker sleeves overlap: ' + tagClash(plan));
      for (const q of plan.wires) {
        ok(q.tags.length === 2, name + ': a sleeve at both ends of wire ' + q.i);
        ok(
          q.cells.length > 0 && q.cells.map(c => c.t).join('') === q.mark,
          name + ': the sleeve carries the marking ' + q.mark
        );
        const want =
          q.w.c === 'N' ? PF_COL.N : q.w.c === 'PE' ? PF_COL.PE : q.w.c === 'L' ? PF_COL['L' + q.ph] : PF_COL.X;
        ok(q.col === want, name + ': the colour of ' + q.w.c + ' ' + q.col);
        ok(q.w.c === 'PE' ? q.dash === PF_COL.PEg : !q.dash, name + ': PE — green dashes');
        ok(
          Math.abs(q.sw - pfSw(wireSection(q.w, panelTerms(panelLayout())))) < 1e-9,
          name + ': the width by the section'
        );
        if (q.w.g != null)
          ok(
            q.mark === (q.w.c === 'L' ? '' : q.w.c) + q.w.g,
            name + ': the line out of group ' + q.w.g + ' is marked ' + q.mark
          );
        // the drawing stays inside its box (plus the wires out through the top and the bottom)
        for (const p of q.pts)
          ok(
            p[0] >= 0 && p[0] <= plan.Wd && p[1] >= -13 && p[1] <= plan.Hd + 13,
            name + ': a point out of the drawing ' + p
          );
      }
    };
    // the first layout of pv1 (acceptance 2026-12-20: «пучки слишком разрежены и петляют вокруг всего щита»): the total length of the wires and the area
    // of the drawing must not grow back (mm, mm²)
    // (em5: every core goes to the cable of its line, not straight down «в никуда» — the wires are longer, the drawing is not bigger)
    const BEFORE = { flat: [8100, 121353], house: [8100, 121353], villa: [17521, 247585], modern: [17521, 247585] };
    const wireLen = plan =>
      plan.wires.reduce(
        (a, q) =>
          a + q.pts.reduce((b, p, k) => b + (k ? Math.hypot(p[0] - q.pts[k - 1][0], p[1] - q.pts[k - 1][1]) : 0), 0),
        0
      );
    // the demo projects
    for (const kind of ['flat', 'house', 'villa', 'modern']) {
      sample(kind);
      documentState.docVer++;
      // the cables from below (em5: by themselves the terminals stand on the side of the cables)
      S.x.panel.lineSide = 'b';
      if (!S.x.panel.mods.length) buildPanel();
      const L = panelLayout();
      const plan = pfPlan(L);
      check(kind, plan);
      const len = wireLen(plan),
        area = plan.Wd * plan.Hd;
      console.log(
        `${kind}: wires ${Math.round(len)} mm (before ${BEFORE[kind][0]}), drawing ${Math.round(area)} mm² (before ${BEFORE[kind][1]})`
      );
      ok(
        len <= BEFORE[kind][0] && area <= BEFORE[kind][1],
        kind + ': the wires are not longer and the drawing is not bigger than before'
      );
      // a tight bundle: the lane is its thickest wire and a gap of 0.5 mm
      const maxSw = Math.max(...plan.wires.map(q => q.sw));
      ok(Math.abs(plan.P - (maxSw + 0.5)) < 1e-9, kind + ': the pitch of the bundle ' + plan.P);
      ok(
        plan.laneH.every(hs => hs.every(h => h <= maxSw + 0.5 + 1e-9 && h >= 1.7 - 1e-9)),
        kind + ': every lane is a wire and 0.5 mm'
      );
      // (em5: the input comes from above to its own cable and may step aside over the row; a cable from above — to its lines too)
      // the lines out of the groups go down to the exit by the shortest way: never up through the gutter above the rows
      const yTop = plan.rowY[0] - 45;
      ok(
        plan.wires.filter(q => q.b === 'out' && q.pts[q.pts.length - 1][1] > yTop).every(q => q.pts.every(p => p[1] >= yTop || p[1] < 30)),
        kind + ': no line out goes round the top'
      );
      // single-phase panels: every L is L1 (yellow)
      ok(
        plan.wires.filter(q => q.w.c === 'L').every(q => q.ph === 1 && q.col === '#f2b705'),
        kind + ': L1 yellow'
      );
      ok(plan.wires.some(q => q.w.c === 'N') && plan.wires.some(q => q.w.c === 'PE'), kind + ': N and PE wires');
      const svg = panelSvgMM(null);
      ok(
        (svg.match(/class="pftag"/g) || []).length === plan.wires.length * 2,
        kind + ': two sleeves a wire in the SVG'
      );
      ok(/ Q[\d.-]+ [\d.-]+ [\d.-]+ [\d.-]+/.test(svg), kind + ': the bends are rounded');
      ok(/class="pnstop"/.test(svg), kind + ': the end stops of the rails');
      ok(/class="pnin"/.test(svg) && />Ввод</.test(svg), kind + ': the input block');
      ok(/class="pncomb"[\s\S]*?>1P</.test(svg), kind + ': the comb strip «1P»');
      ok(
        />ЭМ-/.test(svg) && !/Merlin|Multi 9/.test(svg),
        kind + ': the internal article on the front of the devices, no maker (em1)'
      );
      ok(/stroke-dasharray="3 3"/.test(svg), kind + ': PE dashed');
      ok(
        plan.Wd >= L.W && plan.Hd >= L.H && plan.rowY.every((y, i) => y >= L.rowsL[i].y),
        kind + ': the drawing only grows'
      );
    }
    // a dense panel of three rows: a 3P breaker with a comb «3P», three phases by hand, a control wire
    sample('flat');
    documentState.docVer++;
    const P_ = S.x.panel;
    const mk = (k, g, row) => ({ id: uid(), k, r: MODL[k].r, g: g || [], label: '', row });
    const main = mk('main2', [], 0),
      q3 = mk('mcb3', [20], 0),
      q3b = mk('mcb3', [21], 0),
      nb = mk('nbus', [], 2),
      pe = mk('pebus', [], 2);
    const r0 = [main, mk('uzo', [1, 2, 3], 0), q3, q3b];
    const r1 = [1, 2, 3, 4, 5, 6, 7, 8].map(n => mk('mcb1', [n], 1));
    // the N bar at the start of the row, the PE bar at its end: both have a free side
    const r2 = [nb, ...[9, 10, 11].map(n => mk('mcb1', [n], 2)), pe];
    P_.auto = false;
    P_.box = 54;
    P_.mods = [...r0, ...r1, ...r2];
    P_.wires = [
      { a: `${q3.id}|0|b`, b: { exit: { x: 200 } }, c: 'L' },
      { a: `${q3.id}|1|b`, b: { exit: { x: 206 } }, c: 'L' },
      { a: `${q3.id}|2|b`, b: { exit: { x: 212 } }, c: 'L' },
      { a: `${r1[0].id}|0|t`, b: `${r2[1].id}|0|t`, c: 'X' }
    ];
    documentState.docVer++;
    const L = panelLayout();
    ok(L.rowsL.length >= 3, 'three rows: ' + L.rowsL.length);
    const plan = pfPlan(L);
    check('dense', plan);
    const man = plan.wires.filter(q => q.w.man != null);
    ok(man.length === 4, 'the wires by hand are drawn');
    ok(man[0].ph === 1 && man[1].ph === 2 && man[2].ph === 3, 'the poles of the 3P breaker are L1, L2, L3');
    ok(man[0].col === PF_COL.L1 && man[1].col === PF_COL.L2 && man[2].col === PF_COL.L3, 'yellow, black, red');
    ok(man[0].mark === 'L1' && man[1].mark === 'L2' && man[2].mark === 'L3', 'the sleeves L1 L2 L3');
    ok(man[3].mark === 'MC1' && man[3].col === PF_COL.X, 'the control wire MC1');
    const svg = panelSvgMM(null);
    ok(/class="pncomb"[\s\S]*?>3P</.test(svg), 'the comb strip «3P» over the 3P breakers');
    ok(plan.bands.every(n => n >= 0) && plan.chans.l + plan.chans.r >= 0, 'the lanes are counted');
    // the marking helpers
    ok(
      pfMark({ c: 'N', g: 4 }, 0, 0) === 'N4' &&
        pfMark({ c: 'L', g: 4 }, 1, 0) === '4' &&
        pfMark({ c: 'PE', g: 12 }, 0, 0) === 'PE12',
      'the line marks'
    );
    ok(
      pfMark({ c: 'L' }, 3, 0) === 'L3' && pfMark({ c: 'X' }, 0, 2) === 'MC2' && pfMark({ c: 'N' }, 0, 0) === 'N',
      'the other marks'
    );
    ok(
      JSON.stringify(pfCells('PE12')) ===
        JSON.stringify([
          { t: 'PE', d: false },
          { t: '1', d: true },
          { t: '2', d: true }
        ]),
      'the cells of a sleeve'
    );
    ok(pfSw(1.5) < pfSw(6) && pfSw(10) <= 2.6, 'the width grows with the section');
    ok(
      /Q/.test(
        pfPathD(
          [
            [0, 0],
            [0, 10],
            [10, 10]
          ],
          2.6
        )
      ) &&
        !/Q/.test(
          pfPathD(
            [
              [0, 0],
              [0, 10]
            ],
            2.6
          )
        ),
      'pfPathD rounds the bends'
    );
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
