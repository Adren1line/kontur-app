// TASK sk1 in a real browser (playwright): the bathroom of the demo villa assembled by a sketch drawn by real clicks in the 3D window — the outlets of the toilet, of the shower, of the
// washbasin and of the bath → the axis of the riser; «Собрать»; the result; a red reason for a line without height; a vertex dragged and the
// second assembly; a part changed by hand that survives it; the simulation of the sewer on the assembly. Pictures — shots/*.png of the working folder.
// @timeout 900
(async () => {
  try {
    const fs = require('fs'),
      path = require('path'),
      http = require('http');
    const { chromium } = require('/opt/node-tools/node_modules/playwright');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const ROOT = path.join(__dirname, '..', '..');
    const DIST = path.join(ROOT, 'dist');
    const OUT = path.join(ROOT, 'shots');
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    ok(fs.existsSync(path.join(DIST, 'models', 'poloplast-02144.kmb')), 'dist/models is not built (npm run build)');
    const srv = http.createServer((q, r) => {
      const f = path.join(DIST, decodeURIComponent(q.url.split('?')[0]));
      if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
        r.statusCode = 404;
        return r.end();
      }
      r.setHeader('content-type', f.endsWith('.html') ? 'text/html' : 'application/octet-stream');
      r.end(fs.readFileSync(f));
    });
    await new Promise(r => srv.listen(0, '127.0.0.1', r));
    const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
    const pg = await (await b.newContext({ viewport: { width: 1360, height: 860 } })).newPage();
    pg.setDefaultTimeout(90000);
    const errs = [];
    pg.on('pageerror', e => errs.push(e.message));
    pg.on('dialog', d => d.accept());
    await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
      const m = r
        .request()
        .url()
        .match(/three@0\.128\.0\/(.*)$/);
      if (m && fs.existsSync(path.join(THREE_DIR, m[1])))
        return r.fulfill({ body: fs.readFileSync(path.join(THREE_DIR, m[1])), contentType: 'application/javascript' });
      return r.abort();
    });
    await pg.goto(`http://127.0.0.1:${srv.address().port}/kontur.html`);
    await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 90000 });
    const idle = () =>
      pg.waitForFunction(
        () => {
          const K = window.__kontur;
          return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
        },
        null,
        { timeout: 300000 }
      );
    const cam = (x, y, z, dist, az, el) =>
      pg.evaluate(
        ({ x, y, z, dist, az, el }) => {
          const K = window.__kontur,
            V3 = K.V3;
          const t = new THREE.Vector3(x, y, z);
          const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), -Math.cos(az) * Math.cos(el), Math.sin(el));
          V3.ctl.target.copy(t);
          V3.cam.position.copy(t).addScaledVector(dir, dist);
          V3.cam.lookAt(t);
          V3.ctl.update();
          V3.ctl.dispatchEvent({ type: 'change' });
          K.req3 && K.req3();
        },
        { x, y, z, dist, az, el }
      );
    const shot = async name => {
      await idle();
      await pg.waitForTimeout(700);
      await pg.screenshot({ path: path.join(OUT, name + '.png'), timeout: 240000 });
    };
    /** The place of a point of the level on the page. */
    const at = p =>
      pg.evaluate(p => {
        const K = window.__kontur,
          q = K.mep.mepmProjW(p),
          r = K.V3.r.domElement.getBoundingClientRect();
        return { x: r.left + q.x, y: r.top + q.y, ok: q.ok };
      }, p);
    /** A real click at a point of the level: move, then press and release; returns what the tool has snapped to. */
    const click = async p => {
      const q = await at(p);
      await pg.mouse.move(q.x - 3, q.y - 2);
      await pg.mouse.move(q.x, q.y);
      await pg.waitForTimeout(60);
      const s = await pg.evaluate(() => {
        const T = window.__kontur.mep.MEPM.ed.tool;
        return T && T.cur ? { kind: T.cur.kind, p: T.cur.p.map(Math.round) } : null;
      });
      await pg.mouse.down();
      await pg.mouse.up();
      await pg.waitForTimeout(60);
      return s;
    };
    const key = async k => {
      await pg.keyboard.press(k);
      await pg.waitForTimeout(80);
    };
    await pg.evaluate(() => {
      const K = window.__kontur;
      window.__legacySample = false;
      K.sample('villa');
      K.changed();
      K.setView('3d');
    });
    await idle();
    await pg.evaluate(() => window.__kontur.mep.mepmEnter({ sys: 'polokal' }));
    await idle();
    // the outlets
    const P = await pg.evaluate(() => {
      const K = window.__kontur;
      const Y = K.asm.asmSys('polokal'),
        ps = [...K.mep.skPorts(Y).values()];
      const f = (kind, x, y) => {
        const q = ps.find(v => {
          const e = K.S.ents.find(e => e.id === v.ent);
          return e.kind === kind && Math.hypot(v.seat[0] - x, v.seat[1] - y) < 200;
        });
        return q.seat;
      };
      return {
        wc: f('wcinst', 42, 7990),
        sh: f('shower', 500, 7230),
        sn: f('sink', 2950, 8100),
        ba: f('bath', 198, 10625),
        riser: K.S.ents.find(e => e.view === 'riser').id
      };
    });

    const built = () =>
      pg.evaluate(() => {
        const K = window.__kontur,
          b = K.mep.skOf('polokal').built,
          a = K.mep.mepmAsm();
        return {
          sum: b.sum,
          probs: b.probs,
          notes: b.notes.map(p => p.msg),
          bad: a
            ? K.asm
                .asmChecks(a)
                .filter(c => c.sev !== 'info')
                .map(c => c.msg)
            : [],
          undo: K.mep.MEPUNDO()
        };
      });
    /** «Собрать» by its button; the strip of the progress is there until it is over. */
    const build = async () => {
      await pg.click('#mepmTools [data-c="skbuild"]');
      await pg.waitForFunction(() => document.querySelector('#mepmProg').hidden, null, { timeout: 120000 });
      await pg.waitForTimeout(150);
    };
    await key('b');
    await cam(1300, 7100, 0, 13500, -0.35, 1.1);
    await idle();
    const hov = async p => {
      const q = await at(p);
      await pg.mouse.move(q.x - 3, q.y - 2);
      await pg.mouse.move(q.x, q.y);
      await pg.waitForTimeout(60);
    };
    const typed = async (p, ax, n) => {
      await key(ax);
      await hov(p);
      await pg.keyboard.type(String(n)[0]);
      await pg.waitForTimeout(80);
      await pg.keyboard.type(String(n).slice(1));
      await key('Enter');
      await pg.waitForTimeout(100);
    };
    // the red reason: the shower has no height left to come to the line of the toilet that stands right at the riser; the toilet itself is assembled
    await pg.evaluate(() => {
      const K = window.__kontur,
        ps = [...K.mep.skPorts(K.asm.asmSys('polokal')).values()];
      const f = (kind, x, y) => {
        const q = ps.find(
          v => K.S.ents.find(e => e.id === v.ent).kind === kind && Math.hypot(v.seat[0] - x, v.seat[1] - y) < 200
        );
        return { p: q.seat, at: { ent: q.ent, port: q.port } };
      };
      const sk = K.mep.skOf('polokal', true),
        rz = K.S.ents.find(e => e.view === 'riser').id;
      K.mep.skAddLine(sk, [
        f('wcinst', 42, 5540),
        { p: [42, 5400, 220] },
        { p: [42, 5400, -80] },
        { p: [250, 4950, -85] },
        { p: [250, 5260, -85], at: { ent: rz, ax: 1 } }
      ]);
      const c = sk.nodes.find(n => n.p[1] === 4950).id;
      K.mep.skAddLine(sk, [
        f('shower', 500, 7230),
        { p: [500, 7000, -40] },
        { p: [500, 4950, -60] },
        { p: [250, 4950, -85], node: c }
      ]);
      K.changed();
      K.mep.mepmRefresh();
    });
    await build();
    const red = await built();
    ok(
      red.probs.length === 1 &&
        red.probs[0].code === 'height' &&
        /не хватает \d+ мм высоты/.test(red.probs[0].msg) &&
        red.probs[0].edges.length === 1,
      'the red reason: ' + JSON.stringify(red.probs)
    );
    console.log(red.probs[0].msg + ' — ' + red.probs[0].hint);
    await pg.click('#mepmSide [data-sk="p0"]');
    await cam(900, 6500, 0, 7500, -0.5, 0.8);
    await shot('05-red-reason');
    // one undo step takes the assembly, the tee of the riser and the variant of the level back
    await key('Control+z');
    ok(
      await pg.evaluate(() => {
        const K = window.__kontur;
        return !K.mep.skOf('polokal').built && !K.S.ents.some(e => e.type === 'asm' && e.view !== 'riser');
      }),
      'one undo step'
    );
    await pg.click('#mepmSide [data-c="skclear"]');
    await idle();
    await cam(1300, 7100, 0, 13500, -0.35, 1.1);
    await idle();
    await pg.click('#mepmTools [data-c="sketch"]');
    ok(['port', 'axis'].includes((await click(P.wc)).kind), 'wc');
    await typed([42, 7300, 220], 'y', 390);
    await typed([42, 7600, -80], 'z', 300);
    await typed([1100, 7600, -80], 'x', 1058);
    await typed([1100, 5260, -80], 'y', 2340);
    ok(['port', 'axis'].includes((await click([250, 5260, 1500])).kind), 'axis');
    ok(['port', 'axis'].includes((await click(P.sh)).kind), 'sh');
    await typed([500, 6900, -40], 'y', 330);
    ok((await click([1100, 6900, -80])).kind === 'edge', 'a branch into a segment');
    ok(['port', 'axis'].includes((await click(P.sn)).kind), 'sn');
    await typed([3000, 8100, 450], 'x', 50);
    await typed([3000, 8100, -40], 'z', 490);
    await click([1100, 8100, -40]);
    ok((await click([1100, 7600, -80])).kind === 'node', 'a branch at a vertex');
    ok(['port', 'axis'].includes((await click(P.ba)).kind), 'ba');
    await click([1100, 10200, 0]);
    ok((await click([1100, 8100, -40])).kind === 'node', 'a branch at a vertex');
    await key('Escape');
    await shot('01-sketch');
    // Esc while it is assembled: nothing is changed, the mode stays
    const was = await pg.evaluate(() => {
      const K = window.__kontur;
      const v = JSON.stringify([K.S.ents.length, K.S.x.mepSk, K.mep.MEPUNDO()]);
      document.querySelector('#mepmTools [data-c="skbuild"]').click();
      return {
        v,
        on: !document.querySelector('#mepmProg').hidden,
        text: document.querySelector('#mepmProg span').textContent
      };
    });
    ok(was.on && /^Собираю/.test(was.text), 'the strip of the progress: ' + JSON.stringify(was));
    await key('Escape');
    await pg.waitForFunction(() => document.querySelector('#mepmProg').hidden, null, { timeout: 30000 });
    ok(
      was.v ===
        (await pg.evaluate(() => {
          const K = window.__kontur;
          return JSON.stringify([K.S.ents.length, K.S.x.mepSk, K.mep.MEPUNDO()]);
        })) && (await pg.evaluate(() => window.__kontur.mep.MEPM.on)),
      'Esc stops the assembling, nothing is changed'
    );
    await build();
    const b1 = await built();
    ok(
      b1.sum.ok === 4 && b1.sum.all === 4 && !b1.probs.length && !b1.bad.length,
      'the bathroom is assembled: ' + JSON.stringify(b1)
    );
    console.log('assembled: ' + JSON.stringify(b1.sum) + ' ' + b1.notes.join('; '));
    await idle();
    await pg.waitForTimeout(400);
    ok(
      await pg.evaluate(() => {
        const f = document.querySelector('[data-f="skshow"]');
        return f && !f.checked && window.__kontur.mep.skOf('polokal').off === 2 && !!window.__kontur.mep.MEPV.xr;
      }),
      'the sketch is hidden, the pipes are seen through the floor'
    );
    ok(
      b1.notes.some(n => /^Ванна: Ø50 (вместо Ø40|с запасом)/.test(n)),
      'the bath has a pipe DN50'
    );
    ok(
      await pg.evaluate(() => {
        const far = window.__kontur.mep.skOf('polokal').built.notes.filter(n => n.code === 'far').length;
        const d = document.querySelectorAll('#mepmSk .mepm-far');
        return far < 2 || (d.length === 1 && !d[0].open && d[0].querySelectorAll('[data-sk]').length === far);
      }),
      'the shifts are one line that opens'
    );
    await shot('02-built');
    // close: from above and from the side, as the user sees it
    await cam(900, 7000, 0, 8200, 0, 1.5);
    await shot('09-bathroom-top');
    await cam(1300, 7700, 0, 7200, -0.7, 0.55);
    await shot('10-bathroom-side');
    await cam(1300, 7600, 0, 7500, -0.75, 0.6);
    const hide = on =>
      pg.evaluate(on => {
        const K = window.__kontur;
        const f = o => {
          let q = o;
          while (q && q.userData.id === undefined) q = q.parent;
          return q && K.S.ents.find(e => e.id === q.userData.id);
        };
        K.V3.root.traverse(o => {
          if (!o.isMesh) return;
          const e = f(o);
          if (!e || (e.type !== 'asm' && e.type !== 'fix')) {
            if (on) {
              o.userData.sk1v = o.visible;
              o.visible = false;
            } else if (o.userData.sk1v !== undefined) o.visible = o.userData.sk1v;
          }
        });
        K.req3();
      }, on);
    await hide(true);
    await cam(1300, 7600, 0, 7500, -0.75, 0.5);
    await pg.waitForTimeout(500);
    await shot('03-built-side');
    await cam(1300, 7800, 0, 8000, 2.4, 0.5);
    await shot('04-built-back');
    await hide(false);
    await cam(1300, 7100, 0, 13500, -0.35, 1.1);
    await idle();
    // a part changed by hand: an elbow locked and another replaced
    const info = () =>
      pg.evaluate(() => {
        const K = window.__kontur,
          a = K.mep.mepmAsm(),
          W = K.mep.mepmW();
        return a.parts.map(p => ({
          id: p.id,
          k: p.k,
          p: W.pt(p.p),
          man: p.man || 0,
          lock: !!p.lock,
          sig: JSON.stringify([p.p, p.r, p.prm]),
          n: K.asm.asmSys('polokal').kit.name(a, p)
        }));
      });
    const parts = await info();
    const leaf = await pg.evaluate(() => {
      const K = window.__kontur,
        sk = K.mep.skOf('polokal');
      return 'k' + sk.nodes.find(n => n.at && K.S.ents.find(e => e.id === n.at.ent).kind === 'bath').id;
    });
    const el = parts.filter(p => p.id.startsWith(leaf + '_e')).pop();
    await pg.evaluate(id => window.__kontur.mep.MEPED.select([id]), el.id);
    await pg.waitForTimeout(200);
    await key('l');
    const locked = (await info()).find(p => p.id === el.id);
    ok(locked.lock, 'the elbow at the bath is locked');
    await key('Escape');
    // a corner is dragged with the pointer: the sketch is shown again
    await pg.click('[data-f="skshow"]');
    await pg.waitForTimeout(200);
    const n0 = await pg.evaluate(() =>
      window.__kontur.mep.skOf('polokal').nodes.map(n => n.id + ':' + n.p.map(Math.round))
    );
    const A = await at([1100, 5260, -80]),
      B = await at([1300, 5260, -80]);
    await pg.mouse.move(A.x, A.y);
    await pg.mouse.down();
    for (let i = 1; i <= 6; i++) await pg.mouse.move(A.x + ((B.x - A.x) * i) / 6, A.y + ((B.y - A.y) * i) / 6);
    await pg.waitForTimeout(100);
    await pg.mouse.up();
    await pg.waitForTimeout(200);
    const n1 = await pg.evaluate(() =>
      window.__kontur.mep.skOf('polokal').nodes.map(n => n.id + ':' + n.p.map(Math.round))
    );
    ok(n1.filter((v, i) => v !== n0[i]).length === 1, 'one vertex is dragged: ' + n1.join(' '));
    await shot('06-dragged');
    await build();
    const b2 = await built();
    ok(
      b2.sum.ok === 4 && b2.sum.hand === 1 && !b2.bad.length,
      'assembled again round the locked elbow: ' + JSON.stringify(b2)
    );
    console.log('again: ' + JSON.stringify(b2.sum) + ' ' + b2.notes.join('; '));
    const p2 = await info();
    const hand = p2.find(p => p.id === el.id);
    ok(hand && hand.sig === el.sig && hand.lock, 'the locked elbow stays where it was');
    await pg.evaluate(id => window.__kontur.mep.MEPED.select([id]), el.id);
    await hide(true);
    await cam(1000, 8300, 0, 8500, -0.75, 0.7);
    await shot('07-rebuilt-hand-part');
    await hide(false);
    // the simulation: all the fixtures of the assembly at once
    await pg.evaluate(() => window.__kontur.mep.MEPED.select([]));
    await pg.click('#mepsimBtn');
    await pg.waitForTimeout(400);
    const btn = t =>
      pg.evaluate(t => {
        const r = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === t && b.offsetParent);
        if (r) r.click();
        return !!r;
      }, t);
    ok(await btn('Все'), '«Все»');
    await pg.waitForTimeout(300);
    ok(await btn('▶ Запустить'), '«Запустить»');
    await pg.waitForTimeout(1500);
    await hide(true);
    await shot('08-simulation');
    const txt = await pg.evaluate(() => {
      const e = [...document.querySelectorAll('[id^=mepsim]')]
        .filter(x => x.innerText && x.innerText.length > 80)
        .pop();
      return e ? e.innerText : '';
    });
    console.log('simulation: ' + txt.replace(/\s+/g, ' ').slice(0, 900));
    ok(!/контруклон|уклон[^.]*меньше/i.test(txt), 'the simulation has no error of the slope');
    // three crooked sketches side by side with what is made of them
    await pg.click('#mepsimBtn');
    await hide(false);
    const undoAll = await pg.evaluate(() => JSON.stringify(window.__kontur.mep.skOf('polokal').nodes));
    ok(undoAll, 'the sketch');
    for (let i = 0; i < 3; i++) {
      await pg.evaluate(i => {
        const K = window.__kontur,
          sk = K.mep.skOf('polokal');
        // the sketch as drawn by hand with every free vertex shaken by up to 150 mm
        let s = 11 + i * 17;
        const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1;
        const a = K.S.ents.find(e => sk.built && e.id === sk.built.asm);
        if (a) K.S.ents.splice(K.S.ents.indexOf(a), 1);
        for (const n of sk.nodes) if (!n.at) n.p = (n.p0 || (n.p0 = n.p.slice())).map(v => v + rnd() * 150);
        delete sk.built;
        delete sk.off;
        K.mep.MEPM.asm = null;
        K.changed();
        K.mep.mepmRefresh();
      }, i);
      await cam(900, 7000, 0, 9000, -0.2, 1.25);
      await shot('ex' + (i + 1) + 'a');
      await build();
      const q = await built();
      console.log('crooked ' + (i + 1) + ': ' + JSON.stringify(q.sum) + ' ' + q.probs.map(p => p.msg));
      ok(q.sum.ok === 4 && !q.bad.length, 'a crooked sketch is assembled: ' + JSON.stringify([q.probs, q.bad]));
      await shot('ex' + (i + 1) + 'b');
    }
    ok(!errs.length, 'errors of the page: ' + errs);
    await b.close();
    srv.close();
    console.log('ALL OK');
    process.exit(0);
  } catch (e) {
    console.log('ERR', e.stack);
    process.exit(1);
  }
})();
