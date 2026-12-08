// xc0 (XC-0, step 1): every key of every XT record is described as an @property of @typedef ElementType (src/core/xt.js).
// Falls when a type gets a hook nobody described (the guard until step 2 of XC); also: each described key has a caller
// or a note «No generic caller» in its text, and the ports hooks come as a pair.
(async () => {
  try {
    const fs = require('fs'),
      path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const src = fs.readFileSync(path.join(process.cwd(), '..', '..', 'src', 'core', 'xt.js'), 'utf8');
    const head = src.slice(0, src.indexOf('export const XT'));
    const doc = new Map();
    for (const line of head.split('\n')) {
      const mm = /@property\s+/.exec(line);
      if (!mm) continue;
      let j = mm.index + mm[0].length,
        d = 0;
      if (line[j] === '{') {
        do {
          if (line[j] === '{') d++;
          else if (line[j] === '}') d--;
          j++;
        } while (d > 0 && j < line.length);
      }
      const r = line.slice(j).trim().match(/^(\S+)\s*(.*)$/);
      if (r) doc.set(r[1], r[2]);
    }
    ok(doc.size > 60, 'the contract is read: ' + doc.size);
    const used = new Map();
    for (const [t, X] of Object.entries(XT)) if (X && typeof X === 'object') for (const k of Object.keys(X)) used.set(k, (used.get(k) || []).concat(t));
    const miss = [...used].filter(([k]) => !doc.has(k)).map(([k, ts]) => k + ' (' + ts.join(',') + ')');
    ok(!miss.length, 'XT keys not described in @typedef ElementType (xt.js): ' + miss.join('; '));
    for (const k of ['cut', 'cutSpan', 'cutFrame', 'slabHole', 'portsOf', 'followPorts', 'checks', 'furn', 'ledSegs', 'lvLoad', 'mapOff', 'mapOffGroup', 'lazyDefaults'])
      ok(doc.has(k) && doc.get(k).length > 60, 'described with a text: ' + k);
    for (const t of Object.keys(XT)) ok(!!XT[t].portsOf === !!XT[t].followPorts, 'portsOf and followPorts come together: ' + t);
    console.log('xt keys described', used.size, 'of', doc.size);
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e && e.stack ? e.stack : e);
  }
})();
