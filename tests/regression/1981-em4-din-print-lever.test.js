// em4 (the owner: «если автомат задействован, то у него положение вкл, а если он не задействован, то у него положение выкл»; the RCBO: «нужно связать» — the flag follows the lever): the position of
// the levers of the panel — by the use of the device or chosen by hand, one part of the model turned round its axis, the flag red / green; the print of the devices — from their data only.
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await new Promise(r => setTimeout(r, 300));
    const baker = require(path.join(__dirname, '..', '..', 'tools', 'models.js')),
      src = baker.findModels(path.join(__dirname, '..', '..', 'models', 'src'));
    for (const id of ['em-av-1p', 'em-av-2p', 'em-uzo-2p', 'em-avdt-2', 'em-vn-2p']) {
      const x = src.find(k => k.json.id === id),
        u = baker.buildModel(x.dir, x.json).kmb;
      libModelInject(id, kmbDecode(u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength)));
    }
    const P_ = S.x.panel;
    S.ents.length = 0;
    S.elec.groups = [1, 2].map(n => ({ n, name: 'г' + n, brk: 'C16', cable: 'ВВГнг(А)-LS 3×2,5' }));
    const mk = (id, k, g) => ({ id, k, r: dinKind(k).r, g: g || [], label: '', row: 0 });
    const use = mods =>
      Object.assign(P_, { auto: false, box: 24, mount: 'flush', cover: false, wires: [], comb: {}, autoW: true, mods });
    use([mk('in', 'main2'), mk('rcd', 'uzo'), mk('a', 'mcb1', [1]), mk('spare', 'mcb1'), mk('d', 'rcbo', [2])]);
    let on = panelOn();
    ok(
      ['in', 'rcd', 'a', 'd'].every(id => on.has(id)) && !on.has('spare'),
      'in use — on, a spare one — off: ' + [...on]
    );
    // a spare breaker that only takes the feed of the comb stays off
    use([mk('in', 'main2'), mk('spare', 'mcb1'), mk('a', 'mcb1', [1])]);
    ok(!panelOn().has('spare') && panelOn().has('a'), 'the first breaker of a comb without a group is a spare one');
    // by hand; back to auto
    P_.mods[1].pos = 'on';
    P_.mods[2].pos = 'off';
    ok(panelOn().has('spare') && !panelOn().has('a'), 'the position chosen by hand');
    P_.mods[1].pos = P_.mods[2].pos = '';
    ok(!panelOn().has('spare') && panelOn().has('a'), 'auto again');
    P_.mods = [mk('x', 'mcb1')];
    ok(!panelOn().size, 'an empty panel: everything is off');
    // ---- 3D: the handle goes up, the rest does not move, the triangles are the same
    const draw = (k, w, up) => {
      const mb = MB();
      module3D(mb, k, 0, w * 17.5, 500, -80, 'x', { r: dinKind(k).r, on: up });
      const M = mb.meshes(),
        z = c => {
          const v = M.filter(m =>
            m.color.every((v, i) => Math.abs(v - parseInt(c.slice(1 + 2 * i, 3 + 2 * i), 16) / 255) < 0.003)
          ).flatMap(m => [...m.pos].filter((_, i) => i % 3 === 2));
          return v.length ? [Math.min(...v) - 500, Math.max(...v) - 500] : null;
        };
      return {
        n: M.reduce((a, m) => a + m.pos.length / 9, 0),
        lever: z('#23272b') || z('#666a70'),
        red: z('#d23c2e'),
        green: z('#3f9a50')
      };
    };
    for (const [k, w] of [
      ['mcb1', 1],
      ['main2', 2],
      ['uzo', 2],
      ['rcbo', 2],
      ['sw2', 2]
    ]) {
      const a = draw(k, w, false),
        b = draw(k, w, true);
      ok(a.n === b.n, `${k}: one model for both positions: ${a.n} / ${b.n}`);
      ok(
        b.lever[1] > a.lever[1] + 6 && b.lever[0] > a.lever[0] + 4,
        `${k}: the lever goes up: ${a.lever} → ${b.lever}`
      );
    }
    // the drawing of the maker: the arc of the lever ends about 1.5 mm over the axis of the rail
    ok(Math.abs(draw('mcb1', 1, true).lever[1] - 1.5) < 1.5, 'the lever up: ' + draw('mcb1', 1, true).lever);
    ok(draw('rcbo', 2, true).red && !draw('rcbo', 2, true).green, 'on — the flag is red');
    ok(draw('rcbo', 2, false).green && !draw('rcbo', 2, false).red, 'off — the flag is green');
    // ---- the drawing of the front: the same position and the same words
    use([mk('a', 'mcb1', [1]), mk('spare', 'mcb1')]);
    const svg = panelSvgMM(null),
      part = id => svg.slice(svg.indexOf(`data-mi="${id}"`)).split('</g>')[0];
    ok(part('a').includes('>I·ON<') && !part('a').includes('>O·OFF<'), 'the front: on');
    ok(part('spare').includes('>O·OFF<') && !part('spare').includes('>I·ON<'), 'the front: off');
    // ---- the print: every kind with a model gives its marks; the words come from its record, no maker, no conformity signs
    let n = 0;
    for (const q of DIN_KINDS) {
      const r = dinModelOf(q.k, q.w);
      if (!r || !r.meta.print) continue;
      const L = dinPrint({ k: q.k, r: q.r }, q, r.meta);
      ok(L && L[0][0] === 's' && L[0][1] === r.meta.w, q.k + ': the print');
      const t = L.filter(m => m[0] === 't').map(m => m[4]);
      ok(
        !/schneider|resi|acti|merlin|\bABB\b|\bIEK\b|\bEKF\b|\bCE\b|EAC|VDE/i.test(t.join(' ')),
        q.k + ': ' + t.join(' ')
      );
      if (r.meta.print.f || !r.meta.print.t) ok(t.includes(dinArt({ k: q.k, r: q.r })), q.k + ': the internal article');
      // the breaking capacity is printed only where the sample gives it
      ok(t.includes('6000') === !!(q.mk && q.mk.icn), q.k + ': the breaking capacity');
      n++;
    }
    ok(n > 60, 'printed kinds: ' + n);
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
