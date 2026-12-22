// aw1: окно и витраж с арочным верхом: модель полей, зажим размеров в свойствах, деление, спецификация, ведомость, теплопотери по площади, проверки,
// молдинг и плитка у арки; прямое окно и старый проект — без изменений.
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, d, m) => ok(Math.abs(a - b) <= d, `${m}: ${a} вместо ${b}`);
    S.ents.length = 0;
    const w = addEnt({ type: 'wall', a: P(0, 0), b: P(12000, 0), th: 300, h: 3000, z: 0, wt: S.curWt, layer: 'Стены' });
    const mk = (t, o) => addEnt({ type: 'window', host: w.id, t, w: 1500, h: 1600, sill: 800, flip: false, hand: false, cfg: defWinCfg(1500), layer: 'Окна', ...o });
    // ---- прямое окно: ничего нового в данных, модели, ключе стены
    const p = mk(1000, {});
    const M0 = winModel(p);
    ok(M0.arch === null && !M0.secs.some(s => s.poly) && !openingFills(p, 0).length && opArea(p) === 2.4, 'прямое окно');
    const k0 = JSON.stringify(XT.window.k3(p));
    ok(!/"shape"/.test(k0) && !('shape' in p) && !('munt' in p.cfg), 'прямое окно без новых полей');
    ok(!winBars(M0, M0.secs[0]).length, 'раскладки нет');
    // ---- поле «Верх»
    const a = mk(3200, {});
    ok(XT.window.set(a, 'shape', 'arch') === true && a.shape === 'arch' && !('rise' in a), 'полуциркульное');
    let M = winModel(a);
    ok(M.arch.trZ === 800 + 850 && M.arch.zs === 1650, 'импост на пяте ' + M.arch.trZ);
    ok(M.secs.length === 3 && !M.secs[0].poly && !M.secs[1].poly && M.secs[2].poly && M.secs[2].t === 'fixed', 'створки прямые, фрамуга арочная');
    ok(XT.window.fields(a).some(f => /пяты/.test(f.l) && /^850 мм, R750/.test(f.ro)) && !XT.window.fields(a).some(f => f.k === 'rise'), 'поля полуциркульного');
    XT.window.set(a, 'w', '2000');
    ok(a.w === 2000 && a.h === 1600, 'ширина 2000');
    XT.window.set(a, 'h', '700');
    ok(a.h === 1000, 'высота зажата половиной ширины: ' + a.h);
    ok(winModel(a).arch.low && winArchChecks(a).some(q => /не остаётся высоты/.test(q[1])), 'под импостом нет места — замечание');
    // 5000 в ширину не помещается по высоте до верха стены
    XT.window.set(a, 'w', '5000');
    ok(a.w === 2000, 'арка выше стены не принимается: ' + a.w);
    XT.window.set(a, 'h', '1600');
    XT.window.set(a, 'w', '1500');
    XT.window.set(a, 'shape', 'segment');
    ok(a.rise === 300, 'стрела по умолчанию');
    XT.window.set(a, 'rise', 900);
    ok(a.rise === 750, 'стрела зажата: ' + a.rise);
    XT.window.set(a, 'rise', 300);
    M = winModel(a);
    ok(M.arch.trZ + M.mw / 2 <= sideXZ(M.arch.inn, true).z1 + 0.5, 'импост под внутренним углом лучковой рамы');
    XT.window.set(a, 'shape', 'gothic');
    ok(a.rise === 1299, 'равносторонняя стрельчатая ' + a.rise);
    XT.window.set(a, 'shape', 'rect');
    ok(!('shape' in a) && !('rise' in a) && !winModel(a).arch, 'обратно прямое');
    // ---- целиком: поля и створки по контуру
    XT.window.set(a, 'shape', 'arch');
    a.cfg.arch = { t: 'whole' };
    a.cfg.cols = [{ r: 1, t: 'turn', hg: 'L', net: true }, { r: 1, t: 'fixed', hg: 'R', net: false }];
    M = winModel(a);
    ok(M.secs.length === 2 && M.secs.every(s => s.poly) && M.arch.trZ === null, 'два поля до арки');
    const g = winGlassOf(M.secs[0]);
    ok(g.poly && g.sash.sw === 70 && areaXZ(g.poly) < areaXZ(g.sash.poly), 'стекло створки по контуру');
    ok(!winArchChecks(a).some(q => q[0] === 'bad'), 'петли помещаются');
    // ---- раскладка и спецификация
    a.cfg.munt = { ...muntDefaults(), on: true };
    documentState.docVer++;
    const rows = specRowsPriced({ thumbs: false });
    const row = re => rows.find(r => re.test(r.name));
    ok(row(/^Окно REHAU Grazio 1470×1570, 4-16-4, /), 'строка прямого окна не изменилась');
    ok(row(/^Окно арочное REHAU Grazio 1470×1570, арка полуциркульная R750/), 'строка арочного');
    near(row(/гнутый по арке R750, по наружной кромке/).q, (Math.PI * 735) / 1000, 0.01, 'рама по дуге');
    ok(row(/^Штапик гнутый по арке R750/) && row(/^Стеклопакет .* по шаблону/) && row(/^Раскладка 26 мм, внутри/), 'штапик, стеклопакеты, раскладка');
    const area = winModel(a).secs.reduce((t, s) => t + areaXZ(winGlassOf(s).poly), 0) / 1e6;
    near(row(/^Остекление арочных окон/).q, area, 0.01, 'площадь остекления');
    // ---- площадь стены
    near(wallSpecArea(w).A, 36 - 2.4 - opArea(a), 0.001, 'площадь стены без проёмов');
    ok(opArea(a) < 2.4 - 0.2, 'площадь по форме');
    const o = opInfo(a);
    ok(o.outline && Math.abs(o.area / 1e6 - opArea(a)) < 1e-9 && !opInfo(p).outline, 'контур проёма в opInfo');
    // ---- зона отделки и плитка
    w.zones = [{ k: 'paint', side: 1, x0: 2000, x1: 4400, z0: 0, z1: 3000, col: '#ffffff' }];
    documentState.docVer++;
    near(zonesArea(w, 1), (2.4 * 3 - opArea({ ...a, type: 'opening' })), 0.01, 'краска вокруг арки');
    const z = { k: 'tile', side: 1, x0: 2000, x1: 4400, z0: 0, z1: 3000, col: '#dddddd', tile: { w: 300, h: 600 } };
    w.zones = [z];
    documentState.docVer++;
    const L = tileLayout(w, z);
    const cut = L.pieces.filter(q => q.poly);
    ok(cut.length >= 4 && L.net < 2.4 * 3 - opArea(a) + 0.01, 'плитки, подрезанные аркой: ' + cut.length);
    ok(!L.pieces.some(q => q.x0 > 2500 && q.x1 < 3900 && q.z0 > 850 && q.z1 < 1600), 'в проёме плитки нет');
    ok(XT.wall.build3(w), '3D стены с плиткой');
    delete w.zones;
    // ---- молдинг вокруг арки: две стойки, дуга, низ
    const fr = mleArchFrame({ outline: opOutline(a), o: a, z0: 800 }, 50);
    ok(fr.filter(q => q.k === 'a').length === 1 && fr.filter(q => q.k === 'l').length === 3, 'обрамление ' + JSON.stringify(fr.map(q => q.k)));
    near(mlPathLen(mlArc3(fr.find(q => q.k === 'a').a, fr.find(q => q.k === 'a').m, fr.find(q => q.k === 'a').b)), Math.PI * 800, 5, 'дуга молдинга');
    // ---- витраж
    const v = addEnt({ type: 'window', host: w.id, t: 8000, w: 2400, h: 2600, sill: 0, flip: false, hand: false, shape: 'arch', cfg: winAluCfg(2400, 2600, 'arch'), layer: 'Окна' });
    documentState.docVer++;
    ok(v.cfg.alu.rows === '1360, 0', 'ригель на пяте: ' + v.cfg.alu.rows);
    XT.window.set(v, 'shape', 'segment');
    XT.window.set(v, 'rise', 500);
    ok(v.cfg.alu.rows === '2060, 0', 'ригель следует за пятой: ' + v.cfg.alu.rows);
    v.cfg.alu.cells['0,1'] = { t: 'tt', hg: 'L', open: 'in' };
    documentState.docVer++;
    ok(aluChecks(v).some(q => /заходит на арку/.test(q[1])), 'створка в арочном поле — замечание');
    ok(XT.window.build3(v), '3D витража');
    const r2 = specRowsPriced({ thumbs: false });
    ok(r2.some(r => /^Витраж .*арочный 2370×2570, арка лучковая, стрела 500/.test(r.name)) && r2.some(r => /гнутый по арке R1690/.test(r.name)), 'витраж в спецификации');
    // ---- размеры на листе, ведомость
    const D = archSheetDims(a, [0, -1, 0]);
    ok(D.length === 4 && D.some(d => d.txt === 'R750') && !archSheetDims(p, [0, -1, 0]).length && !archSheetDims(a, [1, 0, 0]).length, 'размеры вида');
    // ---- балконный блок и арка несовместимы
    p.cfg.door = { ...winDoorDefaults(), on: true };
    ok(!XT.window.fields(p).some(f => f.k === 'shape'), 'у балконного блока верх прямой');
    // ---- проём: та же трёхцентровая арка и зажим
    const q = addEnt({ type: 'opening', host: w.id, t: 11000, ...opDefaults(), shape: 'three', rise: 900 });
    XT.opening.onSet(q, 'shape');
    ok(q.rise === 450 && opArea(q) > 0, 'проём: стрела зажата ' + q.rise);
    // ---- команды «Окно арочное» и «Витраж арочный»
    const w2 = addEnt({ type: 'wall', a: P(0, 9000), b: P(9000, 9000), th: 300, h: 3000, z: 0, wt: S.curWt, layer: 'Стены' });
    documentState.docVer++;
    const put = (kind, t) => {
      const c = mkOpening(kind, 'arch');
      ok(/арка/.test(c.prompt()), 'подсказка ' + c.prompt());
      c.onPoint(P(t, 9000));
      return S.ents[S.ents.length - 1];
    };
    const c1 = put('window', 1500),
      c2 = put('vitrage', 5000);
    ok(c1.host === w2.id && c1.shape === 'arch' && winModel(c1).arch, 'команда окна');
    ok(c2.shape === 'arch' && c2.cfg.kind === 'alu' && /, 0$/.test(c2.cfg.alu.rows), 'команда витража');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
  process.exit(0);
}, 300);
