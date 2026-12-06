setTimeout(() => {
  try {
    S.ents.length = 0;
    documentState.docVer++;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    ensureLayer('Слаботочка');
    const put = (kind, x, y, model, extra = {}) => {
      const e = { ...netDefaults(kind, model), p: P(x, y), rot: 0, mount: kind === 'ap' ? 'ceil' : 'wall', z: kind === 'ap' ? 2600 : 1500, ...extra };
      e.id = S.nextId++;
      S.ents.push(e);
      documentState.docVer++;
      return e;
    };
    const wire = (a, b, cable = 'cat6') => {
      const l = { type: 'netline', pts: [P(a.p.x, a.p.y), P(b.p.x, b.p.y)], cable, z: 2500, layer: 'Слаботочка', id: S.nextId++ };
      S.ents.push(l);
      documentState.docVer++;
      return l;
    };
    const msgs = e => validate().filter(i => i.id === e.id).map(i => i.msg);
    // 1. a switch of 8 ports with 4 PoE ports and 60 W: five 15 W access points exceed both the ports and the budget
    const sw = put('switch', 0, 0, 'sw-8-poe');
    const aps = [];
    for (let i = 0; i < 5; i++) {
      const a = put('ap', 1500 + i * 2000, 3000, 'ap-ax3000-c');
      aps.push(a);
      wire(sw, a);
    }
    ok(netPoeDraw(aps[0]) === 15 && netPoeBudget(sw) === 60 && netPoePorts(sw) === 4, 'model numbers');
    const m1 = msgs(sw).join(' | ');
    ok(/PoE-бюджет превышен.*75 Вт.*60 Вт/.test(m1), 'budget ' + m1);
    ok(/PoE-устройств 5, а PoE-портов 4/.test(m1), 'poe ports ' + m1);
    const G = netGraph();
    ok(G.ports.get(sw.id) === 5, 'ports in use ' + G.ports.get(sw.id));
    ok(!/занято/.test(m1), 'five cables fit eight ports ' + m1);
    // one point less: 60 W of 60 W is in the budget (an info at 80 % and more), the ports fit
    S.ents.splice(S.ents.findIndex(e => e.type === 'netline' && e.pts[1].x === aps[4].p.x), 1);
    S.ents.splice(S.ents.indexOf(aps[4]), 1);
    documentState.docVer++;
    const m2 = msgs(sw).join(' | ');
    ok(!/превышен|PoE-устройств/.test(m2) && /занят на 100 %/.test(m2), 'in the budget ' + m2);
    // an access point of 25 W (PoE+ Wi-Fi 7) makes the budget heavier
    aps[0].model = 'ap-be5000-c';
    documentState.docVer++;
    ok(netPoeDraw(aps[0]) === 25 && /превышен.*70 Вт/.test(msgs(sw).join('|')), 'be5000 ' + msgs(sw).join('|'));
    // 2. a plain switch of 5 ports with 7 cables
    const s5 = put('switch', 0, 8000, 'sw-5');
    for (let i = 0; i < 7; i++) wire(s5, put('ap', 1000 + i * 500, 9000, 'ap-ax3000-c', { pwr: 'outlet' }));
    ok(msgs(s5).some(m => /занято 7 портов, а их 5/.test(m)), 'ports ' + msgs(s5));
    // 3. a router has WAN + 4 LAN: 5 ports; a repeater has none
    const rt = put('router', 20000, 0, 'rt-ax3000');
    ok(netPorts(rt) === 5 && netPorts(put('repeater', 30000, 0, 'rp-ac1200', { mount: 'outlet', z: 300 })) === 0, 'port counts');
    const rep = S.ents[S.ents.length - 1];
    wire(rt, rep);
    ok(msgs(rep).some(m => /нет LAN-порта/.test(m)), 'repeater has no port ' + msgs(rep));
    // 4. the panel shows the use of ports and the PoE load
    const html = XT.net.panel(sw);
    ok(/Порты LAN/.test(html) && /занято 4 из 8/.test(html) && /PoE/.test(html), 'panel rows ' + html.slice(-500));
    // 5. a twisted pair longer than 90 m
    const far = put('ap', 100000, 0, 'ap-ax3000-c');
    const long = wire(sw, far);
    ok(netLineLen(long) > 90000 && validate().some(i => i.id === long.id && /предел витой пары/.test(i.msg)), 'a long link');
    S.ents.splice(S.ents.indexOf(long), 1);
    wire(sw, far, 'fiber');
    ok(!validate().some(i => /предел витой пары/.test(i.msg)), 'fiber is not limited');
    // 6. the length of a cable: (plan + rise) · 1,1 + 0,5 m at each end
    S.ents.length = 0;
    documentState.docVer++;
    const a = put('switch', 0, 0, 'sw-5'),
      b = put('ap', 5000, 0, 'ap-ax3000-c');
    const l = wire(a, b);
    const rise = Math.abs(2500 - a.z) + Math.abs(2500 - b.z);
    ok(Math.abs(netLineLen(l) - ((5000 + rise) * 1.1 + 1000)) < 1, 'length ' + netLineLen(l));
    // 7. the specification: a socket and a patch cord at the access point, a plug at the switch, a patch cord between neighbours
    put('router', 5200, 150, 'rt-ax3000');
    const sp = xSpec().find(x => x[0] === 'Сеть и Wi-Fi')[1];
    const q = re => (sp.find(r => re.test(r.name)) || { q: 0 }).q;
    ok(q(/Розетка компьютерная RJ45/) === 1 && q(/Патч-корд RJ45 cat.6, 1 м/) === 1, 'socket and 1 m cord');
    ok(q(/Коннектор RJ45/) === 1, 'one plug at the switch');
    ok(q(/Патч-корд RJ45 cat.6, 0,5 м/) === 1, 'a cord between the neighbours');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
