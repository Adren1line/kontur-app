// Flow path of cable routes on the demo villa: the whole line of the group from the panel through the switches to the devices,
// oriented from the panel; the end devices are named with their power, the breaker of the group is in the summary.
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    sample('villa');
    changed();
    const panel = S.ents.find(e => e.type === 'dev' && e.kind === 'panel');
    const d2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    for (const g of [1, 3, 5, 6]) {
      const ws = S.ents.filter(e => e.type === 'wire' && e.group === g);
      // any cable of the group gives the same whole line
      const P = flowPathOf(ws[ws.length - 1]);
      ok(P && P.kind === 'power', 'group ' + g + ' has a path');
      ok(P.ids.length === ws.length, 'group ' + g + ': the whole line, ' + P.ids.length + ' of ' + ws.length + ' cables');
      ok(flowPathOf(ws[0]) === P || flowPathOf(ws[0]).ids.length === P.ids.length, 'group ' + g + ': same line from the first cable');
      ok(P.sources.length === 1 && P.sources[0].ent === panel.id, 'group ' + g + ' starts at the panel');
      const grp = S.elec.groups.find(x => x.n === g);
      ok(P.notes.join(' ').includes(grp.brk), 'group ' + g + ': the breaker ' + grp.brk + ' is named');
      ok(P.sinks.length >= 1 && P.sinks.every(s => s.name && s.ent != null), 'group ' + g + ': the end devices are named');
      // the direction: every cable starts at the panel or where another cable ends, and no cable ends at the panel
      const ends = P.runs.map(r => r.pts[r.pts.length - 1]);
      for (const r of P.runs) {
        ok(r.known, 'group ' + g + ': cable ' + r.id + ' has a direction');
        const s = r.pts[0];
        const fromPanel = d2(s, [panel.p.x, panel.p.y]) < 400;
        ok(fromPanel || ends.some(e => e !== r.pts[r.pts.length - 1] && d2(e, s) < 400), 'group ' + g + ': cable ' + r.id + ' starts at the panel or at the end of another cable');
      }
      for (const r of P.runs) ok(d2(r.pts[r.pts.length - 1], [panel.p.x, panel.p.y]) > 200, 'group ' + g + ': no cable runs into the panel');
    }
    // lights: the end devices of the lighting group are the light fittings, with their power
    const P1 = flowPathOf(S.ents.find(e => e.type === 'wire' && e.group === 1));
    ok(P1.sinks.every(s => /Светильник/.test(s.name) && /Вт/.test(s.note)), 'lighting ends are fittings with watts');
    // the cooktop line: one socket 7000 W on its own breaker
    const P6 = flowPathOf(S.ents.find(e => e.type === 'wire' && e.group === 6));
    ok(P6.sinks.length === 1 && /32 А/.test(P6.sinks[0].name) && P6.sinks[0].note === '7000 Вт', 'cooktop: ' + P6.sinks[0].name + ' ' + P6.sinks[0].note);
    ok(/C32/.test(P6.notes[1]), 'cooktop breaker C32: ' + P6.notes[1]);
    // a cable drawn backwards (the panel is its «to») still flows from the panel
    const w = S.ents.find(e => e.type === 'wire' && e.group === 6);
    [w.from, w.to] = [w.to, w.from];
    w.pts.reverse();
    if (w.rt && w.rt.pts3) w.rt.pts3.reverse();
    changed();
    const Pb = flowPathOf(w);
    ok(d2(Pb.runs[0].pts[0], [panel.p.x, panel.p.y]) < 400, 'a reversed cable still flows from the panel');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 80);
