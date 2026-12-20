// pv2: the front of the devices on the 2D drawing of the panel like the owner's sample (2026-12-20: «Чуть поправь отрисовку в 2D автоматов ближе к примеру»):
// a white body with a thin dark outline, a big screw in a square window per pole top and bottom (the centres Y + 9 / Y + 81 — where the wires and the
// sleeves come), the plate with the brand in the brand colour (a device without a library model — a grey plate with the short name of the kind), the big lever
// in the brand colour (without a model — blue), joined on a multi-pole device, the indicator window, «T» and «Test regularly» of an RCD, the display «230» of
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
    const front = (k, n, r) => moduleSvg({ id: 'x', k, r: r ?? (MODL[k] || {}).r ?? '' }, k, X, Y, n * 17.5, '#999999', false, 'QF1', null, 'гр. 1');
    /** The clamps: one window a pole top and bottom, centred on the pole at Y + 9 and Y + 81. */
    const clamps = (k, n) => {
      const s = front(k, n),
        poles = modPoles(k, n),
        pw = (n * 17.5) / poles;
      const cs = tags(s, 'dinclamp').map(t => [attr(t, 'x') + attr(t, 'width') / 2, attr(t, 'y') + attr(t, 'height') / 2]);
      ok(cs.length === poles * 2, k + ': a clamp a pole top and bottom: ' + cs.length + ' / ' + poles);
      for (let i = 0; i < poles; i++)
        for (const y of [Y + 9, Y + 81])
          ok(cs.some(c => Math.abs(c[0] - (X + pw * (i + 0.5))) < 0.02 && Math.abs(c[1] - y) < 0.02), k + ': the clamp of pole ' + (i + 1) + ' at ' + y);
      return s;
    };
    // a breaker of the maker of the library (Merlin Gerin Multi 9): the plate in the brand colour, the lever in the brand colour (model.mtl)
    const mg = clamps('mcb1', 1);
    ok(/class="dinbody"[^>]*fill="#ffffff"/.test(mg), 'the white body');
    ok(tags(mg, 'dinplate').length === 1 && fillOf(tags(mg, 'dinplate')[0]) === DIN_LOOK['Merlin Gerin'].acc, 'the plate of the brand in its colour');
    ok(/>Merlin Gerin</.test(mg) && />Multi 9</.test(mg) && />C16</.test(mg) && />230 V~</.test(mg), 'the brand, the series, the rating, the voltage');
    ok(tags(mg, 'dinlever').length === 1 && fillOf(tags(mg, 'dinlever')[0]) === DIN_LOOK['Merlin Gerin'].lever, 'the lever in the brand colour');
    ok(tags(mg, 'dinind').length === 1, 'the indicator window');
    ok(/>QF1</.test(mg) && />гр\. 1</.test(mg), 'the designation and the group');
    // a device without a model: the grey plate with the short name, a blue lever; three poles — three levers and the common bar, 400 V~
    const q3 = clamps('mcb3', 3);
    ok(fillOf(tags(q3, 'dinplate')[0]) === DIN_LOOK0.acc && />АВ</.test(q3), 'a device without a model: the grey plate «АВ»');
    ok(tags(q3, 'dinlever').length === 3 && tags(q3, 'dinlever').every(t => fillOf(t) === DIN_LOOK0.lever) && q3.includes('fill="' + DIN_LOOK0.lever + '" stroke="#1f2328" stroke-width="0.3"/>'), 'three blue levers');
    ok((q3.match(/fill="#2a62c9"/g) || []).length === 4, 'the levers joined by the common bar');
    ok(/>400 V~</.test(q3) && tags(q3, 'dinind').length === 3, '400 V~, the indicator of every pole');
    // the RCD and the RCBO: «T», «Test regularly», the leakage current
    const uz = clamps('uzo', 2);
    ok(tags(uz, 'dintest').length === 1 && />T</.test(uz) && />Test regularly</.test(uz) && />IΔn 30 мА</.test(uz), 'the RCD: T, Test regularly, IΔn');
    const rc = clamps('rcbo', 1);
    ok(tags(rc, 'dintest').length === 1 && tags(rc, 'dinlever').length === 1, 'the RCBO in one module: T and one lever');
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
    ok((svg.match(/class="dinplate"/g) || []).length >= nBrk, 'the plates of the devices of the demo panel');
    ok((svg.match(/class="dinlever"/g) || []).length >= nBrk, 'the levers of the devices of the demo panel');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
