// SEC-7, layer 1: a project or a model from outside is cleaned before it becomes the document (core/doc-sanitize.js).
// The demo projects pass unchanged; every PoC of the audit (tests/fixtures/sec/P1…P10) loses its markup: colours → safe
// colour, ids that are not integers → element / sheet dropped, photos → data:image only, numbers → numbers;
// __proto__ keys, Infinity, too deep nesting; models of a project file stay project models (SEC-9); esc() escapes «'».
(() => {
  const fs = require('fs'), path = require('path');
  const ok = (c, m) => { if (!c) throw new Error(m); };
  const FX = path.join(__dirname, '..', 'fixtures', 'sec');
  const poc = n => JSON.parse(fs.readFileSync(path.join(FX, fs.readdirSync(FX).find(f => f.startsWith(n + '-') && f.endsWith('.json'))), 'utf8'));
  const markup = o => /onerror|<img|<\/option|"><|javascript:/i.test(JSON.stringify(o));

  // 1. demo projects are not changed by the sanitizer
  window.__legacySample = false;
  for (const k of ['house', 'villa', 'modern', 'flat']) {
    sample(k);
    const a = snapshot();
    const o = docSanitize(JSON.parse(a));
    ok(JSON.stringify(o) === a, 'demo ' + k + ' changed by docSanitize: ' + JSON.stringify(o.__san));
    restore(a, true); // keepView: the same document, no sanitizer
    const raw = snapshot();
    restore(a);
    ok(snapshot() === raw, 'demo ' + k + ': restore with the sanitizer differs from restore without it');
  }
  window.__legacySample = true;

  // 2. PoC payloads
  const p1 = docSanitize(poc('P1').project);
  ok(p1.ents[0].fa.col === '#888888', 'P1 finish colour kept markup: ' + p1.ents[0].fa.col);
  const p2 = docSanitize(poc('P2').project);
  ok(p2.ents.length === 1 && p2.ents.every(e => Number.isInteger(e.id)), 'P2 element with markup id not dropped');
  const p4 = docSanitize(poc('P4').project);
  ok(p4.x.arNotes[0].photo === null, 'P4 photo kept: ' + p4.x.arNotes[0].photo);
  const p5 = docSanitize(poc('P5').project);
  ok(!markup(p5.profiles), 'P5 profile colour kept markup');
  const p6 = docSanitize(poc('P6').project);
  ok(!markup(p6.elec), 'P6 group colour kept markup');
  const p8 = docSanitize(poc('P8').project);
  ok(p8.x.arNotes[0].no === 0, 'P8 note number not a number: ' + p8.x.arNotes[0].no);
  const p10 = docSanitize(poc('P10').project);
  ok(p10.x.proj.sheets.length === 0, 'P10 sheet with markup id kept');
  for (const n of ['P1', 'P2', 'P4', 'P5', 'P6', 'P8', 'P10']) ok(!markup(docSanitize(poc(n).project)), n + ': markup left in the project');

  // 3. models (SEC-9): bad id → dropped, tris → number, thumbnail → data:image only, project models are not catalogue models
  ok(assetSanitize(poc('P3').assets[0]) === null, 'P3 model with markup id accepted');
  const m9 = unpackAsset(poc('P9').assets[0]);
  ok(m9 && m9.tris === 0 && m9.meshes[0].pos.length === 9, 'P9 model: tris not cleaned or mesh lost');
  ok(assetSanitize({ id: 'q1', thumb: 'javascript:alert(1)', meshes: [] }).thumb === null, 'thumbnail not checked');
  const own = { id: 'own1', name: 'Мой стул', inCatalog: true, tris: 12, meshes: [{ color: '#888888', op: 1, pos: new Float32Array(9) }] };
  ASSETS.set(own.id, own);
  const pin = projectAssetsIn([{ id: 'own1', name: 'Чужой', inCatalog: true, tris: 1, meshes: [] }, { id: 'new1', name: 'Новый', inCatalog: true, meshes: [] }], ASSETS);
  ok(ASSETS.get('own1') === own && ASSETS.get('own1').name === 'Мой стул', 'catalogue model replaced from a project file');
  ok(pin.remap.own1 && pin.remap.own1 !== 'own1', 'same id not renamed');
  ok(pin.assets.every(a => a.inCatalog === false), 'project model put into the catalogue');
  const pr = projectRemapAssets({ ents: [{ id: 1, type: 'inst', asset: 'own1' }], x: {} }, pin.remap);
  ok(pr.ents[0].asset === pin.remap.own1, 'reference to a renamed model not followed');
  ASSETS.delete('own1');

  // 4. generic rules
  const g = docSanitize(JSON.parse('{"ents":[{"id":1,"type":"wall","th":1e999,"__proto__":{"polluted":1},"a":{"x":0,"y":0},"b":{"x":1,"y":0},"fa":{"k":"paint","col":"red;background:url(x)"}},{"id":"2","type":"line"},{"id":"x","type":"line"},{"id":3,"type":"<b>"}],"layers":[{"name":"Стены"}],"nextId":1,"x":{"__proto__":{"a":1}}}'));
  ok(g.ents.length === 2 && g.ents[1].id === 2, 'ids: numeric string not converted or bad element kept');
  ok(g.ents[0].th === 0 && g.ents[0].fa.col === '#888888', 'Infinity or colour not cleaned');
  ok(!Object.prototype.hasOwnProperty.call(g.ents[0], '__proto__') && !({}).polluted, '__proto__ kept');
  ok(g.nextId > 2, 'nextId not raised above the ids');
  let deep = {};
  const root = deep;
  for (let i = 0; i < 200; i++) deep = deep.a = {};
  const d = docSanitize({ ents: [], layers: [], x: { deep: root } });
  ok(JSON.stringify(d).length < 2000, 'depth not limited');
  const long = docSanitize({ ents: [{ id: 1, type: 'text', txt: 'а'.repeat(50000) }], layers: [] });
  ok(long.ents[0].txt.length === DOC_LIMITS.str, 'string length not limited');
  // a text where a number belongs (fuzz: cfg.alu.gap, x.panel.box, wtypes[].layers[].th)
  window.__legacySample = false;
  sample('villa');
  const v = JSON.parse(snapshot());
  window.__legacySample = true;
  const win = v.ents.find(e => e.type === 'window');
  win.cfg.alu = { gap: '<img src=x onerror=alert(1)>' };
  v.wtypes[0].layers = [{ th: '"><b>', m: 'x' }];
  v.x.panel = Object.assign({}, v.x.panel, { box: '<svg onload=alert(1)>' });
  v.x.proj.sheets[0].items[0].id = '12';
  const vs = docSanitize(v);
  ok(!markup(vs), 'number fields kept markup');
  ok(vs.x.proj.sheets[0].items[0].id === 12, 'numeric string in a number field not converted');

  // 5. restore() cleans what it loads; esc / escNum
  restore(JSON.stringify(poc('P10').project));
  ok(S.x.proj.sheets.length === 0, 'restore() did not clean the project');
  restore(JSON.stringify(poc('P1').project));
  ok(S.ents[0].fa.col === '#888888', 'restore(): colour not cleaned');
  ok(esc(`a'b"<`) === 'a&#39;b&quot;&lt;', 'esc does not escape quotes: ' + esc(`a'b"<`));
  ok(escNum('<b>') === 0 && escNum('12') === 12 && escNum(3.5) === 3.5 && escNum(undefined, 7) === 7, 'escNum');
  ok(safeCol('#abc') === '#abc' && safeCol('red"><b>', '#000') === '#000', 'safeCol');
  ok(safeImg('data:image/png;base64,AAAA') && !safeImg('data:text/html;base64,AAAA') && !safeImg('x" onerror="1'), 'safeImg');
  console.log('ALL OK');
})();
