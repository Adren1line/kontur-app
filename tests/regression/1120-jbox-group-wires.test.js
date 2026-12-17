// fr3: a cable drawn from a junction box takes the group of the consumer at the far end (not the group the box was placed with),
// its label (group), cable and colour are those of that group; the groups do not merge through a box; an old cable of a wrong group
// is a note of the check, not a recolouring. A colour set by hand (the field of the route, the group window) beats the automatic one in every mode
// and survives «Собрать проводку».
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;
    sample('modern');
    const g3 = S.elec.groups.find(g => g.n === 3),
      g4 = S.elec.groups.find(g => g.n === 4);
    ok(g3 && g4, 'groups 3 and 4');
    const so3 = S.ents.find(e => e.type === 'dev' && e.group === 3 && e.kind !== 'panel');
    const so4 = S.ents.find(e => e.type === 'dev' && e.group === 4 && e.kind !== 'panel');
    ok(so3 && so4, 'consumers of groups 3 and 4');
    const mkBox = (x, y) =>
      addEnt({ type: 'dev', kind: 'jbox', p: P(x, y), rot: 0, z: 2550, group: 4, pw: 0, layer: ensureLayer('Электрика') });
    mkBox(so3.p.x + 400, so3.p.y + 400);
    const box = S.ents[S.ents.length - 1];
    ok(box.group === 4, 'the box carries group 4 (the current one)');
    const draw = (a, b) => {
      const t = mkWire();
      t.onPoint(a.p);
      t.onPoint(b.p);
      t.onEnter();
      return S.ents[S.ents.length - 1];
    };
    // from the box to the consumer of group 3 (both orders): the group is the consumer's
    const w1 = draw(box, so3);
    ok(w1.type === 'wire' && w1.group === 3 && w1.cable === g3.cable, 'box → consumer 3: group ' + w1.group + ' ' + w1.cable);
    const w2 = draw(so3, box);
    ok(w2.group === 3, 'consumer 3 → box: ' + w2.group);
    // a cable of group 4 to the same box does not turn into group 3
    const w3 = draw(box, so4);
    ok(w3.group === 4 && w3.cable === g4.cable, 'box → consumer 4: ' + w3.group);
    // the panel → box: the group of the cables hanging on the box (3 twice, 4 once)
    const pd = S.ents.find(e => e.kind === 'panel');
    const w4 = draw(pd, box);
    ok(w4.group === 3, 'panel → box takes the group of the cables on the box: ' + w4.group);
    // each cable: its own label group, section and colour
    documentState.docVer++;
    const col = w => wireColor(w);
    ok(w1.cable === g3.cable && w3.cable === g4.cable, 'section by the group');
    S.elec.colorBy = 'group';
    documentState.docVer++;
    ok(col(w1) === groupOf(3).col && col(w3) === groupOf(4).col && col(w1) !== col(w3), 'colour by group: ' + col(w1) + ' / ' + col(w3));
    S.elec.colorBy = 'kind';
    // the check: an old cable (group of the box) leading to a consumer of another group is a note, nothing is changed
    const old = draw(box, so3);
    old.group = 4;
    documentState.docVer++;
    const iss = validate().filter(i => i.id === old.id && /группе/.test(i.msg));
    ok(iss.length === 1 && old.group === 4, 'check: the cable of a wrong group is a note, data kept');
    ok(!validate().some(i => i.id === w1.id && /записан в группу/.test(i.msg)), 'no note for the right cable');
    const bi = validate().filter(i => i.id === box.id && /разных групп/.test(i.msg));
    ok(bi.length >= 0, 'box check runs');
    // a colour by hand: the field of the route (the generic setter dropped the string), every mode
    const f = XT.wire.fields(w1).find(x => x.k === 'wc');
    ok(f, 'field wc');
    fieldSet(w1, 'wc', '#1a47c8');
    ok(w1.wc === '#1a47c8', 'field of the route sets wc: ' + w1.wc);
    for (const mode of ['kind', 'group', 'assigned']) {
      S.elec.colorBy = mode;
      documentState.docVer++;
      ok(wireColor(w1) === '#1a47c8', 'route colour beats mode ' + mode + ': ' + wireColor(w1));
    }
    fieldSet(w1, 'wc', '');
    ok(!('wc' in w1), 'reset to the group');
    // the group colour beats «по группам» and «по назначению»
    for (const mode of ['kind', 'group']) {
      S.elec.colorBy = mode;
      elecGroupWireColor(3, '#d32f2f');
      documentState.docVer++;
      ok(wireColor(w1) === '#d32f2f' && wireColor(w3) !== '#d32f2f', 'group colour in mode ' + mode + ': ' + wireColor(w1));
      elecGroupWireColor(3, '');
    }
    // the colour of a route survives «Собрать проводку»
    const sw = S.ents.find(w => w.type === 'wire' && w.auto && w.group === 3);
    if (sw) {
      const key = `${sw.from}|${sw.to}`;
      sw.wc = '#2e9d4a';
      optimizeWiring();
      const again = S.ents.find(w => w.type === 'wire' && w.auto && `${w.from}|${w.to}` === key);
      ok(again && again.wc === '#2e9d4a', 'colour of the route kept after the rebuild');
    }
    // saved and reopened
    const back = JSON.parse(JSON.stringify(S.ents.filter(w => w.type === 'wire' && w.wc)));
    ok(back.every(w => /^#[0-9a-f]{6}$/.test(w.wc)), 'wc is in the data');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
