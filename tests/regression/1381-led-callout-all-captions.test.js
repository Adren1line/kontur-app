// led2: the callouts of LED strips keep off the captions of every type that draws one on the plan — the cable, the pipe, the ceiling,
// the curtain rod, the moulding, the dimension, the note, the section mark (the hook labelBox of each type); on the demo projects the
// callout of no strip lies on the box of another caption.
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;
    const ov = (a, b) => !(a.x1 < b.x0 || b.x1 < a.x0 || a.y1 < b.y0 || b.y1 < a.y0);
    for (const t of ['wire', 'pipe', 'ceil', 'curtain', 'molding', 'dim', 'note', 'sect'])
      ok(typeof XT[t].labelBox === 'function', 'the type ' + t + ' has the hook labelBox');
    for (const name of ['villa', 'modern', 'house', 'studio']) {
      sample(name);
      for (const l of S.layers) l.on = true;
      view.k = 0.12;
      for (const o of S.ents.slice())
        if (o.type === 'wniche' || o.type === 'casework')
          S.ents.push({ id: S.nextId++, type: 'ledline', src: o.id, mode: o.type === 'wniche' ? 'shelves' : 'top', wpm: 9.6, volt: 24, ct: 3000, prof: 'surf', psu: 'local', ctl: 'sw', layer: 'Освещение' });
      for (const w of S.ents.filter(e => e.type === 'wall').slice(0, 6)) {
        const dx = w.b.x - w.a.x, dy = w.b.y - w.a.y, l = Math.hypot(dx, dy) || 1, ox = (-dy / l) * 400, oy = (dx / l) * 400;
        S.ents.push({ id: S.nextId++, type: 'ledline', segs: [[[w.a.x + dx * 0.2 + ox, w.a.y + dy * 0.2 + oy, 2200], [w.a.x + dx * 0.8 + ox, w.a.y + dy * 0.8 + oy, 2200]]], wpm: 9.6, volt: 24, ct: 3000, prof: 'surf', psu: 'local', ctl: 'sw', layer: 'Освещение' });
      }
      documentState.docVer++;
      const caps = [];
      for (const o of S.ents)
        if (o.type !== 'ledline' && XT[o.type] && XT[o.type].labelBox)
          for (const b of [].concat(XT[o.type].labelBox(o) || [])) if (b) caps.push({ b, t: o.type });
      ok(caps.length > 5, name + ': captions are measured: ' + caps.length);
      const leds = S.ents.filter(e => e.type === 'ledline');
      ok(leds.length >= 4, name + ': strips are there');
      for (const e of leds) {
        const L = ledCallout(e);
        if (!L) continue;
        const bad = caps.filter(c => ov(L.box, c.b));
        ok(!bad.length, name + ': callout of strip ' + e.id + ' lies on a caption of ' + (bad[0] && bad[0].t));
      }
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
