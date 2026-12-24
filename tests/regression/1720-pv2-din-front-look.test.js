// pv2: the front of the devices on the 2D drawing of the panel like the owner's sample (2026-12-20: «Чуть поправь отрисовку в 2D автоматов ближе к примеру»):
// a white body with a thin dark outline, a big screw in a square window per pole top and bottom (the centres Y + 9 / Y + 81 — where the wires and the
// sleeves come), the big lever, joined on a multi-pole device, the display «230» of
// a voltage relay, the phase lamps of a surge protector and of the phase indicator.
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const attr = (tag, a) => +(tag.match(new RegExp(' ' + a + '="([-\\d.]+)"')) || [])[1];
    const tags = (s, cls) => s.match(new RegExp('<rect class="' + cls + '"[^>]*>', 'g')) || [];
    const fillOf = t => (t.match(/ fill="([^"]+)"/) || [])[1];
    const X = 100,
      Y = 200;
    /** The front of a device of kind k, width in modules n. */
    const front = (k, n, r) =>
      moduleSvg(
        { id: 'x', k, r: r ?? (MODL[k] || {}).r ?? '' },
        k,
        X,
        Y,
        n * 17.5,
        '#999999',
        false,
        'QF1',
        'гр. 1'
      );
    /** The clamps: one window a pole top and bottom, centred on the pole at Y + 9 and Y + 81. */
    const clamps = (k, n) => {
      const s = front(k, n),
        poles = modPoles(k, n),
        pw = (n * 17.5) / poles;
      const cs = tags(s, 'dinclamp').map(t => [
        attr(t, 'x') + attr(t, 'width') / 2,
        attr(t, 'y') + attr(t, 'height') / 2
      ]);
      ok(cs.length === poles * 2, k + ': a clamp a pole top and bottom: ' + cs.length + ' / ' + poles);
      for (let i = 0; i < poles; i++)
        for (const y of [Y + 9, Y + 81])
          ok(
            cs.some(c => Math.abs(c[0] - (X + pw * (i + 0.5))) < 0.02 && Math.abs(c[1] - y) < 0.02),
            k + ': the clamp of pole ' + (i + 1) + ' at ' + y
          );
      return s;
    };
    // em4 (the owner: the marking «не такой мультяшной, а скорее реалистичной, но информативной»; the same marks as on the 3D, din-print.js): the rating, the voltage, the breaking capacity with the
    // class, the scheme with the numbers of the clamps, the internal article, the position on the drum of the lever; no maker
    const mg = clamps('mcb1', 1);
    ok(/class="dinbody"[^>]*fill="#ffffff"/.test(mg), 'the white body');
    for (const t of ['ЭМ-АВ-1P-C16', 'C16', '230 V~', '6000', '3', 'O·OFF', 'QF1', 'гр. 1'])
      ok(mg.includes('>' + t + '<'), 'printed on the breaker: ' + t);
    ok(!/Merlin|Multi 9|Schneider|Resi/i.test(mg) && !tags(mg, 'dinplate').length, 'no maker, no plate');
    ok(tags(mg, 'dinlever').length === 1 && fillOf(tags(mg, 'dinlever')[0]) === DIN_LOOK.lever, 'the lever');
    // three poles — a drum a pole and one handle, 400 V~
    const q3 = clamps('mcb3', 3);
    ok(tags(q3, 'dindrum').length === 3 && tags(q3, 'dinlever').length === 1, 'three drums under one handle');
    ok(/>400 V~</.test(q3) && />C25</.test(q3), '400 V~, C25');
    // the RCD and the RCBO: «T», the request to test, the leakage current, the type
    const uz = clamps('uzo', 2);
    for (const t of ['40 A', 'IΔn 30 mA', 'AC', 'T', 'Проверять регулярно', 'ЭМ-УЗО-2P-40/30'])
      ok(uz.includes('>' + t + '<'), 'printed on the RCD: ' + t);
    ok(clamps('uzoA', 2).includes('>A<'), 'the type A');
    const rc = clamps('rcbo', 1);
    ok(rc.includes('>IΔn 30 mA<') && tags(rc, 'dinlever').length === 1, 'the RCBO in one module');
    clamps('rcbo', 2);
    // the voltage relay: the display «230» and the buttons; the surge protector: a lamp a pole by phase; the phase indicator: three lamps
    const kv = clamps('relay', 2);
    ok(/>230</.test(kv) && />РН</.test(kv) && />≡</.test(kv), 'the voltage relay: 230, the buttons');
    const fv = clamps('surge', 2);
    ok(tags(fv, 'dinlamp').map(fillOf).join() === '#f2d230,#2f6fd6', 'the surge protector 1P+N: L1 yellow, N blue');
    const hl = front('ind', 1);
    ok(tags(hl, 'dinlamp').map(fillOf).join() === '#f2d230,#3fbf6a,#e44b3c', 'the phase indicator: yellow, green, red');
    clamps('dinsock', 2.5);
    // the demo panel: every breaker has the plate and the lever, the sleeves and the wires are where they were (1710)
    sample('modern');
    documentState.docVer++;
    if (!S.x.panel.mods.length) buildPanel();
    const svg = panelSvgMM(null);
    const nBrk = S.x.panel.mods.filter(m => /^(mcb|main2|rcbo|uzo)/.test(m.k)).length;
    ok((svg.match(/class="dinlever"/g) || []).length >= nBrk, 'the levers of the devices of the demo panel');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
