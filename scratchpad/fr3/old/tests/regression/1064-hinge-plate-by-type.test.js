// Mounting plate of the Blum hinges by data (owner 2026-12-06: «погугли»). Blum plans the overlay (71M2580 / 71B3550), half overlay (…2680 / …3650) and inset
// (…2780 / …3750) hinges of the 110° series with the same plate: the planning data are «based on factory setting, mounting plate spacing = 0 mm» (cruciform 37/32, 173H7100,
// height 8.5); the crank of the arm differs (cupIn 6.5 / 16 / 24.5), not the plate. A 3 mm plate (173H7130) takes 3 mm off the overlay. The program takes the plate from `meta.plate`
// of the hinge record (tools/gen-blum.js), not from the code; without it — the default plate. The gap between a plate and a shelf (10 mm) stays the rule of the owner:
// Blum gives no number for it (comment at HW_CLEAR); the specification names are as before.
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    // --- 1. data: the three hinge types of the series and the 110° hinges of CLIP top
    const hs = libModelsOf('furniture', 'hinge').filter(m => m.meta && /^(71M2|71B3|73B3)[567]/.test(m.art) && m.meta.frame === 'plate');
    ok(hs.length >= 8, 'hinges of the series: ' + hs.length);
    for (const h of hs) {
      ok(h.meta.plate === '173H7100', 'plate of ' + h.art + ': ' + h.meta.plate);
      ok(/152/.test(h.meta.plateSrc) && /0 мм/.test(h.meta.plateSrc), 'source of the plate ' + h.art);
    }
    const pl = libModelsOf('furniture', 'plate').find(m => m.art === '173H7100');
    ok(pl && pl.meta.lift === 0 && pl.meta.height === 8.5, 'plate 173H7100: 0 mm, 8.5');
    const p3 = libModelsOf('furniture', 'plate').find(m => m.art === '173H7130');
    ok(p3 && p3.meta.lift === 3 && p3.meta.height === 11.5, 'plate 173H7130: 3 mm, 11.5');
    // --- 2. the pick: all three overlays get the same plate, the hinge is by the position of the cup
    const want = { накладная: '71M2580', полунакладная: '71M2680', вкладная: '71M2780' };
    for (const [ov, name] of [[16, 'накладная'], [6.5, 'полунакладная'], [-2, 'вкладная']]) {
      const r = hwHingePick(ov);
      ok(r.hinge.meta.overlay === name && r.hinge.art === want[name], `hinge for overlay ${ov}: ${r.hinge.art}`);
      ok(r.plate.art === '173H7100', `plate for ${name}: ${r.plate.art}`);
    }
    // --- 3. data decide: another plate in the record is taken, without it — the default
    const h = hwHingePick(16).hinge;
    const keep = h.meta.plate;
    h.meta.plate = '173H7130';
    ok(hwHingePick(16).plate.art === '173H7130', 'the plate follows meta.plate');
    delete h.meta.plate;
    ok(hwHingePick(16).plate.art === libModelDef('furniture', 'plate').art, 'no meta.plate: the default plate');
    h.meta.plate = keep;
    ok(hwHingePick(16).plate.art === '173H7100', 'restored');
    // --- 4. the gap to the shelf stays 10 mm (the rule of the owner; Blum names no number)
    const half = libModelDef('furniture', 'plate').meta.size[2] / 2;
    const r = hwHingePlace(1200, 3, [{ z0: 592, z1: 608, name: 'Полка' }]);
    ok(r.moved === 1 && (r.zs[1] + half + 10 <= 592 + 1e-9 || r.zs[1] - half - 10 >= 608 - 1e-9), 'plate keeps 10 mm: ' + r.zs[1]);
    // --- 5. the specification name of the hinge is as before
    const R = { fronts: [{ kind: 'door', z0: 0, z1: 720, x0: 0, x1: 400, hinge: 'L' }], parts: [] };
    const hw = cabHardware({ handle: 'grip', drawer: 'legrabox' }, R);
    ok(hw.some(x => x[0] === 'Петля Blum CLIP top BLUMOTION 110° + ответная планка'), 'name of the hinge row');
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack.split('\n').slice(0, 3).join(' | '));
  }
})();
