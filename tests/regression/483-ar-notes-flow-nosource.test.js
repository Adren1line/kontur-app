// Small things of AR and of the flow: a line without a panel / a source says so (plaque text, label in 3D, no arrows); the demo flat reaches the panel;
// the house demo has no networks; the callouts of the notes on the plan do not lie on each other and
// long text ends with «…»; the list of notes names the empty filter; the note form hides the state for information and questions.
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    // the demo flat: every wire of the lighting group is on a line that reaches the panel
    sample('flat');
    changed();
    const ws = S.ents.filter(e => e.type === 'wire' && e.group === 1);
    ok(ws.length > 8, 'the lighting group of the flat has wires: ' + ws.length);
    const panel = S.ents.find(e => e.type === 'dev' && e.kind === 'panel');
    for (const w of ws) {
      const P = flowPathOf(w);
      ok(P && !P.noSource && P.sources.length === 1 && P.sources[0].ent === panel.id, 'wire ' + w.id + ' of the flat reaches the panel');
      ok(P.runs.every(r => r.known), 'wire ' + w.id + ' has a direction');
    }
    // a wire cut from the panel: the plaque says so, no arrows
    const lone = addEnt({ type: 'wire', pts: [{ x: 50000, y: 50000 }, { x: 51500, y: 50000 }], group: 1, cable: 'ВВГнг 3×1,5', method: 'wall', z: 300, from: null, to: null, layer: 'Электрика' });
    const PL = flowPathOf(lone);
    ok(PL.noSource && PL.notes[0] === 'Щит не найден: линия не подключена к щиту' && PL.noSourceText === PL.notes[0], 'a line without the panel: ' + PL.notes[0]);
    ok(PL.runs.every(r => !r.known), 'and without a direction (no arrows)');
    // a pipe network with no source
    const lonePipe = addEnt({ type: 'pipe', pts: [{ x: 50000, y: 50000 }, { x: 51500, y: 50000 }], sys: 'hvs', d: 20, layer: 'Сантехника' });
    const PP = flowPathOf(lonePipe);
    if (PP) ok(PP.noSource ? /Источник не найден/.test(PP.notes[0]) && !!PP.noSourceText : true, 'a network without a source says so: ' + PP.notes[0]);
    // the house has no networks
    sample('house');
    changed();
    ok(!S.ents.some(e => (e.type === 'pipe' || e.type === 'wire') && flowPathOf(e)), 'the house demo has no networks');
    // the notes
    sample('modern');
    changed();
    const door = S.ents.find(e => e.type === 'door');
    arNoteAdd({ p: { x: 2000, y: 0, z: 0 }, kind: 'info', text: 'Короткая', ent: door.id });
    // the empty filter of a non-empty list
    ok(!/Нет заметок/.test(uiHooks.arNotesPanel()), 'the full list is not "no notes"');
    const forms = uiHooks.arNoteForm({ x: 1, y: 2, z: 3 }, door, null);
    ok(/data-arnst/.test(forms) && /<label hidden>Состояние/.test(forms), 'the form opens with «Информация» and the state hidden');
    const sel = { dataset: { arnk: '1' }, value: 'issue', closest: () => pn };
    const lab = { hidden: true };
    const pn = { querySelector: () => ({ closest: () => lab }) };
    uiHooks.arPanelChange(sel);
    ok(lab.hidden === false, 'the state is shown for a problem');
    sel.value = 'question';
    uiHooks.arPanelChange(sel);
    ok(lab.hidden === true, 'and hidden for a question');
    // the list of notes with a filter that matches none
    uiHooks.arPanelClick({ dataset: { arnf: 'done' } }, h => (window.__h = h));
    ok(/Нет заметок по фильтру/.test(window.__h), 'the filter with no matches: ' + window.__h.slice(0, 200));
    uiHooks.arPanelClick({ dataset: { arnf: 'all' } }, h => (window.__h = h));
    // callouts: long text is cut with «…», the bubbles do not overlap
    const long = 'Очень длинная заметка про зазор у косяка двери в прихожей и про всё остальное';
    ok(calloutText(long).length === 38 && calloutText(long).endsWith('…'), 'long text ends with …: ' + calloutText(long));
    ok(calloutText('Коротко') === 'Коротко', 'short text stays');
    for (const [x, y] of [[2000, 100], [2050, 130], [2100, 160], [2120, 100]]) arNoteAdd({ p: { x, y, z: 0 }, kind: 'issue', text: long });
    const rects = [];
    const orig = ctx.fillRect;
    ctx.fillRect = (x, y, w, h) => {
      if (h === 18) rects.push({ x, y, w, h });
    };
    arCfg().planNotes = true;
    uiHooks.planOverlay();
    ctx.fillRect = orig;
    ok(rects.length >= 5, 'bubbles drawn: ' + rects.length);
    for (let i = 0; i < rects.length; i++)
      for (let j = i + 1; j < rects.length; j++) {
        const a = rects[i],
          b = rects[j];
        ok(!(a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y), 'bubbles ' + i + ' and ' + j + ' do not overlap');
      }
    arCfg().planNotes = false;
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 0);
