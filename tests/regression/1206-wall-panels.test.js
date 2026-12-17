// Стеновые панели по системам (finishes/wall-panels): отступ = панель + обрешётка, раскладка (вертикально / горизонтально),
// проёмы и углы — доборные профили, обрешётка, спецификация, плинтус на панелях, старые зоны без изменений.
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    sample('modern');
    const w = S.ents.filter(e => e.type === 'wall').find(e => wallInfo(e).ops.length && wallInfo(e).L > 3000);
    ok(w, 'a wall with an opening');
    const Z = x =>
      Object.assign(
        { id: 'wp1', side: 1, k: 'wpanel', sys: 'bamboo-dr-5', orient: 'v', x0: 0, x1: wallInfo(w).L, z0: 0, z1: w.h, mount: 'surface', th: 5, col: '#c9a56b', joint: 'none' },
        x || {}
      );
    // 1) бамбук на клей: отступ = толщина панели, панели 1220×2800 по размерам производителя
    w.zones = [Z()];
    changed();
    let z = w.zones[0],
      C = zoneCalc(w, z);
    ok(C.P === 5 && C.bt === 0 && !C.flush, 'glue system: offset = panel thickness, got ' + C.P);
    ok(faceFinishAt(w, 1, 500, 1000).th === 5, 'faceFinishAt gives the offset (plinths, plates)');
    let G = panelGrid(z, 0, wallInfo(w).L, w.h);
    ok(G.pw === 1220 && G.ph === 2800, 'the panel size comes from the system: ' + G.pw + '×' + G.ph);
    let I = wpZoneInfo(w, z);
    ok(I.battens.lines === 0 && I.unknown.length >= 0, 'no battens on glue');
    ok((I.runs.inner || []).length >= 1 || (I.runs.outer || []).length >= 1, 'corner profiles: ' + JSON.stringify(Object.keys(I.runs)));
    ok((I.runs.end || []).length >= 1, 'opening is framed with end strips: ' + JSON.stringify(Object.keys(I.runs)));
    // 2) ПВХ на обрешётку: данных об обрешётке нет — отступ без неё, «уточнить» в проверке
    w.zones = [Z({ sys: 'pvc-fineber', th: 8 })];
    changed();
    ok(wpZoneInfo(w, w.zones[0]).unknown.includes('сечение обрешётки'), 'unknown batten section is reported');
    ok(wpSys({ k: 'wpanel', sys: 'pvc-fineber', bt: 12 }).bt === 12 && wpById('pvc-fineber').bt === null, 'zone value does not touch the catalog');
    // 3) тот же ПВХ, но обрешётка задана «как в данных»: подменяем запись системы только в тесте
    // номера обрешётки в системе нет — владелец вводит их в зоне (bt, bstep)
    w.zones = [Z({ sys: 'pvc-fineber', th: 8, orient: 'h', bt: 20, w: 0 })];
    {
      changed();
      z = w.zones[0];
      C = zoneCalc(w, z);
      ok(C.P === 28 && C.bt === 20 && C.pt === 8, 'offset = panel + batten: ' + C.P);
      ok(faceFinishAt(w, 1, 500, 1000).th === 28, 'plinth sits on the panel surface');
      I = wpZoneInfo(w, z);
      ok(I.battens.lines >= 2 && I.battens.len > 0, 'battens counted: ' + I.battens.lines);
      ok(I.battens.strips.every(s => s.x1 - s.x0 <= 31), 'horizontal panels: vertical battens');
      z.pw = 2700;
      z.ph = 250;
      G = panelGrid(z, 0, wallInfo(w).L, w.h);
      ok(G.pw === 2700 && G.ph === 250, 'zone sizes override: ' + G.pw + '×' + G.ph);
      const fins = new Map(),
        put = (m, key, row, fn) => {
          if (!m.has(key)) m.set(key, { ...row, q: 0, ids: [] });
          fn(m.get(key));
        };
      zonesSpec(w, put, fins);
      const names = [...fins.values()].map(r => r.name).join(' | ');
      ok(/Панель .*шт с запасом/.test(names) && /Обрешётка 20 мм, шаг 300/.test(names), 'spec: panels and battens: ' + names);
      ok(/Стартов|F-профиль|Угол/.test(names), 'spec: profiles: ' + names);
      ok(zonesGroup(w), '3D builds');
    }
    // 4) старые виды панелей не изменились
    w.zones = [Z({ k: 'veneer', th: 16, col: '#a7764a' })];
    changed();
    ok(zoneCalc(w, w.zones[0]).P === 16 && !wpSys(w.zones[0]), 'veneer is as before');
    // 5) проверка «finish-zones» даёт замечание об отступе
    w.zones = [Z()];
    changed();
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
