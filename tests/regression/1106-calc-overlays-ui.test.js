// Calculation overlays: the section «Расчёты и подписи» in the layer popup (model) and in the properties of a plan viewport,
// «Всё скрыть» / «Как в модели», the project view (cfg.ovl) goes to the viewport on «На лист»; the settings survive a save
// (docParse) and an old project without them opens as before.
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    S.ents.length = 0;
    delete S.x.ovl;
    documentState.docVer++;
    // the model: the registry rows and the setter of the popup
    ovlSet('lux', 'dim');
    ok(S.x.ovl.lux === 'dim' && overlayVis('lux') === 'dim', 'popup setter: dim');
    ovlSet('lux', 'on');
    ok(!S.x.ovl, 'on is not stored');
    ovlSet(null, 'off');
    ok(
      OVERLAYS.every(o => overlayVis(o.id) === 'off'),
      'all off'
    );
    ovlSet(null, 'on');
    ok(OVERLAYS.every(o => overlayVis(o.id) === 'on') && !S.x.ovl, 'all on');
    // the viewport panel
    const sh = addSheet('Панель');
    const vp = addPlanVp(sh, { x: 20, y: 20, w: 100, h: 100, scale: 50 });
    const html = vpOvlHTML(vp, esc);
    ok(
      html.includes('Расчёты и подписи') && html.includes('data-iova="off"') && html.includes('data-iova="model"'),
      'panel: header and quick buttons'
    );
    for (const o of OVERLAYS) ok(html.includes(`data-iov="${o.id}" data-iovs="dim"`), 'panel: row ' + o.id);
    ok(/class="on" data-iov="lux" data-iovs="model"/.test(html), 'panel: «как в модели» by default');
    vpOvlSet(vp, 'lux', 'dim');
    ok(/class="on" data-iov="lux" data-iovs="dim"/.test(vpOvlHTML(vp, esc)), 'panel: dim marked');
    ok(vp.ovl.lux === 'dim' && Object.keys(vp.ovl).length === 1, 'only what is set is stored');
    // the project view with its own overlays → the viewport
    const v = viewsList().find(x => x.type === 'plan');
    ok(v, 'the plan view exists');
    const cfg = vwOf(v);
    delete cfg.ovl;
    let it = addViewVp(sh, v.id);
    ok(it.ovl && it.ovl.lux === 'on' && it.layers, 'view without overlays: the new viewport takes a snapshot (own state), not a live link');
    cfg.ovl = { marks: 'off', lux: 'dim' };
    it = addViewVp(sh, v.id);
    ok(
      it.ovl && it.ovl.marks === 'off' && it.ovl.lux === 'dim' && it.ovl !== cfg.ovl,
      'view overlays copied to the viewport'
    );
    delete cfg.ovl;
    // save and open
    S.x.ovl = { wifi: 'off', air: 'dim' };
    const back = docParse(JSON.stringify({ ...S, sel: [] }));
    ok(back.x.ovl && back.x.ovl.wifi === 'off' && back.x.ovl.air === 'dim', 'model state survives the file');
    const pj = back.x.proj.sheets.find(s => s.id === sh.id);
    const pv = pj.items.find(i => i.id === vp.id);
    ok(pv.ovl && pv.ovl.lux === 'dim', 'viewport state survives the file');
    const old = docParse(JSON.stringify({ ents: [], layers: S.layers, nextId: 1, x: {} }));
    ok(!old.x.ovl, 'an old file: no overlay settings');
    S.x.ovl = old.x.ovl;
    ok(
      OVERLAYS.every(o => overlayVis(o.id) === 'on'),
      'an old project: everything is shown'
    );
    delete S.x.ovl;
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
