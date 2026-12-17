// dx2: the pattern hatching (<pattern>, fill="url(#…)") of the old door sheets is not lost in the DXF: every hatched
// shape of the sheet comes out as hatch lines clipped to its outline, at the angle and the step of the pattern.
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    window.__legacySample = false;
    S.ents.length = 0;
    const w = addEnt({ type: 'wall', a: P(0, 0), b: P(6000, 0), th: 120, h: 2700, z: 0, wt: S.curWt, layer: 'Стены' });
    const mk = (mode, t) => {
      const c = defDoorCfg();
      if (mode) applyDoorMode(c, mode);
      const d = addEnt({ type: 'door', host: w.id, t, w: 900, h: 2100, cfg: c, layer: 'Двери' });
      changed();
      return d;
    };
    const rep = [];
    let total = 0;
    for (const [nm, d] of [
      ['interior', mk(null, 1000)],
      ['entry', mk({ mode: 'entry' }, 2500)]
    ]) {
      const D = doorDrawModel(d);
      const SH = doorSheets(D);
      for (const sh of SH) {
        const svg = sh.svg();
        const uses = (svg.match(/fill="url\(#[^)]+\)"/g) || []).length;
        if (!uses) continue;
        const cad = furnCad('door', d.id, SH.indexOf(sh), { M: D, SH });
        const lines = cad.ents.filter(e => e.t === 'line').length;
        const base = svg.replace(/fill="url\(#[^)]+\)"/g, 'fill="none"');
        const SH2 = { ...sh, svg: () => base };
        const cad0 = furnCad('door', d.id, 0, { M: D, SH: [SH2] });
        const extra = lines - cad0.ents.filter(e => e.t === 'line').length;
        rep.push(`${nm} | ${sh.n} | fills ${uses} | hatch lines ${extra}`);
        const diag = cad.ents.filter(
          e => e.t === 'line' && Math.abs(Math.abs(e.b[0] - e.a[0]) - Math.abs(e.b[1] - e.a[1])) < 1e-6
        ).length;
        ok(diag >= extra, `${nm} / ${sh.n}: the hatch at 45° like the pattern (${diag} / ${extra})`);
        ok(extra > uses * 3, `${nm} / ${sh.n}: hatch lines in the DXF ${extra} for ${uses} fills`);
        total += uses;
      }
    }
    ok(total > 0, 'there are pattern fills on the old sheets');
    console.log(rep.join('\n'));
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR ' + String(e.stack).split('\n').slice(0, 5).join(' | '));
  }
}, 0);
