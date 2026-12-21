// dd2: the technical task of a door is a set of drawings, not a screen: the leaf on an upright A3 (form 1) with the section А–А
// hatched by GOST 2.306 and the isometry from the 3D with the balloons of the positions of the specification; the nodes on sheets
// of their own (no more than four, at 1:1 or 1:2); the specification (GOST 2.106) and the list of the millings on A4; black lines,
// no colours of the interface, the draughting type; every sheet goes to DXF at its own size.
(async () => {
  try {
    await new Promise(r => setTimeout(r, 300)); // the program finishes its start (the levels of the document) after the first timers
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    window.__legacySample = false;
    S.ents.length = 0;
    const w = addEnt({ type: 'wall', a: P(0, 0), b: P(6000, 0), th: 120, h: 2700, z: 0, wt: S.curWt, layer: 'Стены' });
    const mk = (cfg, t = 1000) => {
      const c = defDoorCfg();
      Object.assign(c.hinges, cfg.hinges || {});
      if (cfg.lock) c.lock.type = cfg.lock;
      if (cfg.handle) c.handle.type = cfg.handle;
      if (cfg.mode) applyDoorMode(c, cfg.mode);
      const d = addEnt({ type: 'door', host: w.id, t, w: 900, h: 2100, cfg: c, layer: 'Двери' });
      changed();
      return d;
    };
    const d = mk({ hinges: { type: 'card', count: 3 }, lock: 'cyl', handle: 'norose' });
    const D = doorDrawModel(d);
    const SH = doorSheets(D);
    const TZ = SH.filter(s => /^ТЗ/.test(s.n));
    const sv = s => s.svg();
    // 1. the first sheet: the vertical door on an upright sheet, form 1, the section and the isometry
    const main = TZ[0];
    ok(
      main.n === 'ТЗ: полотно и фурнитура' && main.h > main.w && main.w === 297 && main.h === 420,
      'upright A3 ' + main.w + '×' + main.h
    );
    const m = sv(main);
    ok(/viewBox="0 0 297 420"/.test(m) && /Формат A3/.test(m), 'the paper of the sheet');
    ok(m.includes('Разраб.') && m.includes('Масштаб') && m.includes('Листов'), 'form 1 of the title block');
    ok(m.includes('А–А (1:'), 'the section А–А with its scale');
    ok((m.match(/stroke-width="0\.18"/g) || []).length > 60, 'the hatching of the section is drawn by lines');
    ok(
      /<path d="M[^"]{2000,}" fill="none" stroke="#000" stroke-width="0\.35"/.test(m),
      'the isometry: the visible lines of the 3D'
    );
    // the balloons: the numbers of the positions (5 mm) are the positions of the specification; the hinges with their quantity
    const nums = [
      ...new Set(
        (m.match(/font-size="5"[^>]*>(\d+)<\/text>/g) || []).map(t => +t.replace(/<[^>]+>/g, '').replace(/.*>/, ''))
      )
    ];
    const hw = n => D.parts.length + 1 + D.hw.findIndex(h => n.test(h.name));
    for (const [re, nm] of [
      [/^Петля/, 'hinge'],
      [/^Ручка/, 'handle'],
      [/цилиндром/, 'lock'],
      [/^Цилиндр/, 'cylinder'],
      [/^Уплотнитель/, 'seal']
    ])
      ok(nums.includes(hw(re)), 'balloon of the ' + nm + ' ' + hw(re) + ' in ' + nums.join(','));
    ok(nums.includes(D.parts.find(p => p.key === 'leaf').no), 'balloon of the leaf');
    ok(m.includes(`${D.hz.length} шт.`) && D.hz.length === 3, 'the hinges with their quantity');
    const spec = TZ.filter(s => /спецификация/.test(s.n));
    ok(spec.length >= 1 && spec.every(s => s.w === 210 && s.h === 297), 'the specification on A4 upright');
    const sp = spec.map(sv).join('');
    for (const n of nums)
      ok(new RegExp(`text-anchor="middle"[^>]*>${n}</text>`).test(sp), 'position ' + n + ' is in the specification');
    // 2. the specification: the columns of GOST 2.106, the sections, «уточнить» as plain text in the remark
    for (const t of [
      'Формат',
      'Зона',
      'Поз.',
      'Обозначение',
      'Наименование',
      'Кол.',
      'Приме-',
      'Детали',
      'Прочие изделия',
      '>артикул<',
      '>уточнить<'
    ])
      ok(sp.includes(t), 'specification: «' + t + '»');
    ok(!/Уточнить:/.test(TZ.map(sv).join('')), 'no red «Уточнить:» of the interface');
    // 3. the nodes: no more than four a sheet, at 1:1 or 1:2, the section of every node hatched
    const nodes = TZ.filter(s => /узлы врезки/.test(s.n));
    ok(nodes.length >= 1, 'sheets of the nodes');
    let total = 0;
    for (const s of nodes) {
      const t = sv(s);
      const n = (t.match(/>Узел поз\./g) || []).length;
      total += n;
      ok(n >= 1 && n <= 4, 'nodes on a sheet: ' + n);
      const sc = (t.match(/>М 1:([\d,]+)</g) || []).map(x => parseFloat(x.split(':')[1].replace(',', '.')));
      ok(sc.length === n && sc.every(v => v <= 2), 'the scales of the nodes ' + sc.join(','));
      ok((t.match(/Сечение по выборке/g) || []).length >= 1, 'the section of a node');
      ok(s.w === 420 && s.h === 297 && /Изм\./.test(t) && !/Разраб\./.test(t), 'A3 landscape, form 2a');
    }
    ok(total >= 4, 'the nodes of the hinge, the lock and the strike: ' + total);
    // 4. the list of the millings: every placed feature with its X / Y
    const ml = TZ.filter(s => /фрезеровок/.test(s.n))
      .map(sv)
      .join('');
    ok(
      ml.includes('Ведомость фрезеровок') && ml.includes('Стойка притворная') && ml.includes('Источники размеров'),
      'the list of the millings'
    );
    for (const z of D.hz)
      ok(
        ml.includes('>' + Math.round((z - D.M.zb) * 10) / 10 + '<') ||
          ml.includes('>' + String(Math.round((z - D.M.zb) * 10) / 10).replace('.', ',') + '<'),
        'hinge height ' + z
      );
    // 5. a drawing: black lines, no colours and fills of the interface; the draughting type everywhere
    for (const s of TZ) {
      const t = sv(s);
      ok(!/NaN|undefined|Infinity/.test(t), 'clean ' + s.n);
      const cols = [
        ...new Set(
          (t.match(/(?:stroke|fill)="(#[0-9a-fA-F]{3,6})"/g) || []).map(x =>
            x.replace(/.*"(#[^"]+)"/, '$1').toLowerCase()
          )
        )
      ];
      ok(
        cols.every(c => c === '#000' || c === '#fff'),
        s.n + ': colours ' + cols.join(',')
      );
      ok(!/fill-opacity|#d0451b|#0b5cad|#f1ece2/.test(t), s.n + ': no fills of the interface');
      ok(!/IBM Plex/.test(t) && /GOST type B/.test(t), s.n + ': the draughting type');
    }
    // 5b. the other sheets of the door are drawings too; the old sheet of the millings is gone where the task has its nodes
    for (const s of SH.filter(q => !/^ТЗ/.test(q.n))) {
      const t = sv(s);
      const cols = [
        ...new Set(
          (t.match(/(?:stroke|fill)="(#[0-9a-fA-F]{3,6})"/g) || []).map(x =>
            x.replace(/.*"(#[^"]+)"/, '$1').toLowerCase()
          )
        )
      ];
      ok(
        cols.every(c => c === '#000' || c === '#fff'),
        s.n + ': colours ' + cols.join(',')
      );
      ok(
        !/IBM Plex|font-family="ISOCPEUR/.test(t) && /GOST type B/.test(t) && /Изм\./.test(t),
        s.n + ': the draughting type and the title block'
      );
    }
    ok(!SH.some(q => q.n.startsWith('Узлы врезки')), 'no old sheet of the millings next to the nodes of the task');
    ok(/Разраб\./.test(sv(SH[0])) && !/Разраб\./.test(sv(SH[1])), 'form 1 on the sketch, form 2a on the next sheets');
    // 6. DXF: all the sheets, each at its own width
    const cad = furnCad('door', d.id, undefined, { M: D, SH });
    const txt = cad.ents.filter(e => e.t === 'text').map(e => e.s);
    ok(
      txt.includes('Формат A4') && txt.includes('Формат A3') && txt.some(t => /Ведомость фрезеровок/.test(t)),
      'DXF: the sheets of the set'
    );
    let xMax = -1e9;
    for (const e of cad.ents) for (const p of [e.a, e.b, e.p, e.c].filter(Boolean)) xMax = Math.max(xMax, p[0]);
    const width = SH.reduce((a, s) => a + s.w + 20, -20);
    ok(Math.abs(xMax - width) < 30, 'DXF: the sheets side by side ' + Math.round(xMax) + ' / ' + width);
    ok(writeDXF(cad).length > 1000, 'DXF written');
    // 6b. the section goes through the latch: the pocket of the strike is cut out of the lock-side post
    ok(m.includes('сечение по оси защёлки'), 'the section through the latch');
    // 6c. the entry door: its steel frame in the section and the stamp; its old sheet of the millings stays (no nodes of the task)
    {
      const en = mk({ mode: 'entry' }, 2500);
      const E = doorSheets(doorDrawModel(en));
      const em = E.find(q => q.n === 'ТЗ: полотно и фурнитура').svg();
      ok(/Коробка стальная/.test(em), 'entry: the steel frame');
      ok(
        E.some(q => q.n.startsWith('Узлы врезки')),
        'entry: the sheet of the millings stays'
      );
      S.ents.splice(S.ents.indexOf(en), 1);
    }
    // 7. every hinge, lock and mode builds its set; the entry door too
    for (const ht of Object.keys(HINGE_T))
      for (const mode of ['normal', 'hidden', 'entry']) {
        const x = mk({ hinges: { type: ht }, lock: 'magnetic', mode: mode === 'normal' ? null : mode }, 2500);
        const X = doorDrawModel(x);
        for (const s of doorSheets(X).filter(q => /^ТЗ/.test(q.n)))
          ok(!/NaN|undefined|Infinity/.test(s.svg()), ht + ' ' + mode + ': ' + s.n);
        S.ents.splice(S.ents.indexOf(x), 1);
      }
    console.log('ALL OK');
  } catch (e) {
    console.log('FAIL: 1310 — ' + String(e.stack).split('\n').slice(0, 4).join(' | '));
  }
})();
