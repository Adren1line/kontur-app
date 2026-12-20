// Rule of the owner (2026-12-05): the categories of the plumbing do not cross. Every family of fixtures has its own tool of the palette, the command of a
// tool offers only the kinds of its family, the «Тип» of a placed fixture changes only inside the family (a riser never becomes an installation frame).
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    window.__legacySample = false;
    S.ents.length = 0;
    // every kind is in one family at the most; a kind of no family is alone
    const seen = {};
    for (const f of PLUMB_FAMILIES) for (const k of f) ok(!seen[k] && (seen[k] = 1), 'the kind ' + k + ' is in two families');
    ok(plumbFamily('riserW').join() === 'riserW' && plumbFamily('wcinst').join() === 'wcinst', 'a riser and a frame are alone');
    ok(plumbFamily('sink').join() === 'sink,ksink' && plumbFamily('ksink').join() === 'ksink,sink', 'sink and kitchen sink are one family');
    ok(!plumbFamily('riserK').includes('wcinst') && !plumbFamily('bath').includes('mixer'), 'the families do not cross');
    // the palette: the risers are not next to the installation frame, no «any fixture» button, every tool exists
    const ws = WSDEF.find(w => w.id === 'plumb');
    const grp = Object.fromEntries(ws.g);
    ok(grp['Инсталляции'].join() === 'inst', 'the installation frames have their own group');
    ok(grp['Стояки и ввод'].includes('riserw') && grp['Стояки и ввод'].includes('mepriser') && !grp['Стояки и ввод'].includes('inst'), 'the risers are apart');
    const all = ws.g.flatMap(g => g[1]);
    ok(!all.includes('fix'), 'no «any fixture» button on the palette');
    ok(new Set(all).size === all.length, 'a tool stands in one group');
    for (const t of ['manifold', 'wout', 'vtrap', 'wcfloor', 'sink', 'bath', 'mixer']) ok(CMDS[t] && TT[t], 'the tool ' + t);
    // the properties: «Тип» only inside the family
    const mkE = kind => addEnt({ type: 'fix', kind, p: P(1000, 500), rot: 0, cfg: FIXK[kind].cfg(), layer: 'Сантехника' });
    const hr = XT.fix.panel(mkE('riserW'));
    ok(!/Инсталляция \+ унитаз/.test(hr) && !/Ванна/.test(hr), 'a riser does not offer other kinds');
    const hs = XT.fix.panel(mkE('sink'));
    ok(/Мойка кухонная/.test(hs) && !/Стояк/.test(hs) && !/Инсталляция \+ унитаз/.test(hs), 'a sink offers the kitchen sink only');
    const hb = XT.fix.panel(mkE('bath'));
    ok(/Душевая зона/.test(hb) && !/Смеситель для раковины/.test(hb), 'a bath offers the shower only');
    // the command of a tool: the options of its family only
    const c1 = mkFix('riserW');
    ok(!/Инсталляция|Унитаз|Ванна/.test(c1.prompt()), 'the riser tool offers no other kinds: ' + c1.prompt());
    ok(c1.onInput('инсталляция') === false && c1.onInput('ванна') === false, 'the riser tool does not take other kinds');
    const c2 = mkFix('bath');
    ok(/Душ/.test(c2.prompt()) && !/Стояк|Смеситель/.test(c2.prompt()), 'the bath tool offers the shower: ' + c2.prompt());
    ok(c2.onInput('душ') === true && c2.onInput('стояк') === false, 'the bath tool takes the shower only');
    const c3 = mkFix('mixer');
    ok(/Гигиенический/.test(c3.prompt()) && c3.onInput('гигиенический') === true, 'the mixer tool takes the hygienic shower');
    // the typed command without a kind still knows every word
    const c0 = mkFix();
    ok(c0.onInput('ванна') === true && c0.onInput('стоякв') === true, 'САНТЕХПРИБОР takes any kind');
    mkFix.k = undefined;
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
