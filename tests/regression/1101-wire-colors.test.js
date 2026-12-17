// fs2: the owner assigns the colour of the wires: to a group (the «Группы…» window) and to one cable route; it acts on the plan, in 3D, in the flow of the line,
// on the single-line scheme of the panel and in the ведомости; the mode «по группам (назначенные цвета)»; an old project is «авто»; «Копирование свойств» carries the colour.
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;
    sample('modern');
    const ws = S.ents.filter(e => e.type === 'wire' && e.group != null);
    ok(ws.length > 5, 'wires of the villa: ' + ws.length);
    const groups = [...new Set(ws.map(w => w.group))];
    ok(groups.length >= 2, 'groups with wires: ' + groups.length);
    // an old project: no colours assigned, the colours are those of before
    ok(!S.elec.groups.some(g => g.wc) && !ws.some(w => w.wc), 'old project: auto');
    const before = new Map(ws.map(w => [w.id, wireColor(w)]));
    const mode0 = S.elec.colorBy || 'kind';
    ok(mode0 === 'kind', 'mode by purpose by default: ' + mode0);
    const g1 = groups[0],
      g2 = groups[1];
    // the group colour: the plan colour, the mode switches to «assigned», the other groups keep the purpose colours
    ok(elecGroupWireColor(g1, '#d32f2f'), 'group colour is set');
    ok(S.elec.colorBy === 'assigned', 'the mode «по группам (назначенные цвета)» is on: ' + S.elec.colorBy);
    documentState.docVer++;
    for (const w of ws) {
      if (w.group === g1) ok(wireColor(w) === '#d32f2f', 'wire of the group on the plan: ' + wireColor(w));
      else ok(wireColor(w) === before.get(w.id), 'the other groups keep the colour');
    }
    // 3D: the key and the mesh of the route carry the colour
    const w1 = ws.find(w => w.group === g1);
    ok(JSON.stringify(XT.wire.k3(w1)).includes('#d32f2f'), '3D: the colour is in the key of the route');
    const grp3 = XT.wire.build3(w1);
    let hexes = [];
    if (grp3 && grp3.traverse) grp3.traverse(o => o.material && o.material.color && typeof o.material.color.getHexString === 'function' && hexes.push(o.material.color.getHexString()));
    ok(!grp3 || !hexes.length || hexes.includes('d32f2f'), '3D: the mesh colour ' + hexes.join(','));
    // IFC and flow
    const ifc = XT.wire.ifcSolids(w1);
    ok(!ifc || ifc[0].col === '#d32f2f', 'ifc colour');
    const fp = flowPathOf(w1);
    ok(!fp || fp.col === '#d32f2f', 'the flow takes the colour of the group: ' + (fp && fp.col));
    // the single-line scheme of the panel: the line of the group
    const svg = elecSchemeSvg().svg;
    ok(svg.includes('stroke="#d32f2f"'), 'scheme: the line of the group');
    // the ведомости: the sample of the line in the groups and in the cable journal
    const gv = vedAdd('el-groups');
    const gl = vedRows('el-groups').find(r => r.n === g1);
    ok(gl && gl.sym.col === '#d32f2f', 'ведомость of groups: the line sample ' + (gl && gl.sym.col));
    const cr = vedRows('el-cables').find(r => r.ids[0] === w1.id);
    ok(cr && cr.sym.col === '#d32f2f', 'cable journal: the line sample');
    // a route of its own colour beats the group
    elecWireColor(w1, '#1a47c8');
    documentState.docVer++;
    ok(wireColor(w1) === '#1a47c8', 'the colour of the route');
    ok(vedRows('el-cables').find(r => r.ids[0] === w1.id).sym.col === '#1a47c8', 'cable journal: the colour of the route');
    elecWireColor(w1, '');
    ok(wireColor(w1) === '#d32f2f', 'as the group again');
    // the field of the route and «Копирование свойств»: the colour is a simple field of the panel (the tool copies the fields of the panel)
    const f = XT.wire.fields(w1).find(x => x.k === 'wc');
    ok(f && f.sel.length >= 13 && /Цвет/.test(f.l), 'field «Цвет провода» with the palette');
    ok(WIRE_PALETTE.length >= 12 && WIRE_PALETTE.length <= 16, 'palette: ' + WIRE_PALETTE.length);
    // the contrast warning: white and nearly black — a warning, not a ban
    ok(wireColorWarn('#ffffff') && wireColorWarn('#101010') && !wireColorWarn('#d32f2f'), 'warnings of the palette');
    ok(elecGroupWireColor(g2, '#ffffff') && S.elec.groups.find(g => g.n === g2).wc === '#ffffff', 'a white colour is accepted');
    // a reset: «авто», the colours are those of before
    elecGroupWireColor(g1, '');
    elecGroupWireColor(g2, '');
    S.elec.colorBy = 'kind';
    documentState.docVer++;
    ok(ws.every(w => wireColor(w) === before.get(w.id)), 'reset: the colours are as before');
    // saved and reopened: the colours are kept in the data of the group and the route (not in the ведомость)
    elecGroupWireColor(g1, '#2e9d4a');
    elecWireColor(w1, '#8e24aa');
    const back = JSON.parse(JSON.stringify({ groups: S.elec.groups, w: w1 }));
    ok(back.groups.find(g => g.n === g1).wc === '#2e9d4a' && back.w.wc === '#8e24aa', 'the colours are in the data');
    ok(!JSON.stringify(vedList()).includes('#2e9d4a'), 'the ведомость keeps no colours');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
