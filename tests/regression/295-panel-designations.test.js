// One set of apparatus designations (ГОСТ 2.710, through numbering over the panel) for the single-line diagram and the list
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const plain = m => JSON.stringify([...m.byGroup.entries()]) + m.kind.main2 + m.kind.relay + m.kind.uzoF;
    for (const kind of ['flat', 'house', 'villa', 'modern']) {
      sample(kind);
      documentState.docVer++;
      S.x.panel.mods = [];
      const virt = panelDesignations();
      const svg0 = elecSchemeSvg().svg;
      buildPanel();
      const real = panelDesignations();
      ok(plain(virt) === plain(real), kind + ': the diagram before the assembly = the assembled panel');
      const svg = elecSchemeSvg().svg;
      ok(svg0 === svg, kind + ': the diagram does not change with the assembly');
      ok(!/QF0/.test(svg), kind + ': no QF0');
      const G = S.elec.groups.filter(g => String(g.brk) !== '—');
      const list = listHTML();
      const seen = new Set();
      for (const g of G) {
        const d = real.byGroup.get(g.n);
        const one = d.qfd || d.qf;
        ok(one, kind + ': group ' + g.n + ' has an apparatus');
        ok(svg.includes('>' + one), kind + ': the diagram has ' + one);
        ok(list.includes('<b>' + one + '</b>'), kind + ': the list has ' + one);
        ok(!seen.has(one), kind + ': ' + one + ' is unique');
        seen.add(one);
        if (d.qd) ok(svg.includes('>' + d.qd) && list.includes('<b>' + d.qd + '</b>'), kind + ': ' + d.qd);
      }
      ok(svg.includes(real.kind.main2) && list.includes('<b>' + real.kind.main2 + '</b>'), kind + ': the input');
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
