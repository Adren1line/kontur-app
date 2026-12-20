// TASK-mal1 in a real browser (playwright), by the real mouse and keyboard: a line from the outlet of an installation (a pipe, a coupling, a pipe)
// and a locked piece further on its axis; in the MEP mode the key В (D) arms «Выставить», a click on the free end of the line, a click on the port of
// the locked piece — the editable chain is shown, then the ghost of the result and the card «Что изменится» with «Применить»; Enter applies it as one
// undo step: the ports are linked, the locked piece and the outlet stay. Pictures: scratchpad/mal1/*.png (before, the chain, the ghost, after).
// @timeout 600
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
    const OUT = path.join(ROOT, 'scratchpad', 'mal1');
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    for (const id of ['poloplast-02144', 'poloplast-02230', 'poloplast-01812'])
      ok(
        fs.existsSync(path.join(DIST, 'models', id + '.kmb')),
        'dist/models/' + id + '.kmb is not built (npm run build)'
      );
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
    const pg = await (await b.newContext({ viewport: { width: 1500, height: 900 } })).newPage();
    const errs = [];
    pg.on('pageerror', e => errs.push(e.message));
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
    await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
    const idle = () =>
      pg.waitForFunction(
        () => {
          const K = window.__kontur;
          return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
        },
        null,
        { timeout: 240000 }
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
    let nShot = 0,
      nFrame = 0;
    const shot = async name => {
      await pg.waitForTimeout(350);
      await pg.screenshot({ path: path.join(OUT, String(++nShot).padStart(2, '0') + '-' + name + '.png') });
    };
    const frame = async () => {
      await pg.waitForTimeout(250);
      await pg.screenshot({
        path: path.join(OUT, 'f-' + String(++nFrame).padStart(2, '0') + '.png'),
        clip: { x: 370, y: 150, width: 840, height: 540 }
      });
    };
    // the screen point of a level point / of a point in the axes of the assembly
    const posW = w =>
      pg.evaluate(w => {
        const K = window.__kontur;
        const q = K.mep.mepmProjW(w),
          r = K.V3.r.domElement.getBoundingClientRect();
        return { x: r.left + q.x, y: r.top + q.y };
      }, w);
    const posA = p =>
      pg.evaluate(p => {
        const K = window.__kontur,
          M = K.mep;
        const q = M.mepmProjW(M.mepmW().pt(p)),
          r = K.V3.r.domElement.getBoundingClientRect();
        return { x: r.left + q.x, y: r.top + q.y };
      }, p);
    // a real click on the 3D window (the point must be on the canvas, not under a panel)
    const click3 = async (p, o) => {
      const on = await pg.evaluate(p => {
        const el = document.elementFromPoint(p.x, p.y);
        return el ? el.tagName + '#' + el.id : '';
      }, p);
      ok(
        /^CANVAS/.test(on),
        'the point of the click is on the 3D window, not under a panel: ' + on + ' ' + JSON.stringify(p)
      );
      await pg.mouse.move(p.x - 3, p.y - 2);
      await pg.mouse.move(p.x, p.y);
      await pg.waitForTimeout(180);
      await pg.mouse.click(p.x, p.y, o || {});
      await pg.waitForTimeout(450);
    };
    const close = async name => {
      await pg.waitForTimeout(500);
      await pg.screenshot({ path: path.join(OUT, name + '.png') });
    };
    void shot;
    void frame;
    const undoN = () => pg.evaluate(() => window.__kontur.mep.MEPUNDO());
    // --- the scene: an installation, the line from its outlet (750 + coupling + 500) and a locked piece 180 mm further on the axis
    const sc = await pg.evaluate(() => {
      const K = window.__kontur,
        A = K.asm;
      K.sample('villa');
      K.S.ents.length = 0;
      const wt = K.S.wtypes[0].id;
      const W = (ax, ay, bx, by) =>
        K.addEnt({ type: 'wall', a: K.P(ax, ay), b: K.P(bx, by), th: 200, h: 2700, z: 0, wt, layer: 'Стены' });
      W(0, 0, 4200, 0);
      W(4200, 0, 4200, 2400);
      W(4200, 2400, 0, 2400);
      W(0, 2400, 0, 0);
      const f = K.addEnt({
        type: 'fix',
        kind: 'wcinst',
        p: K.P(3600, 200),
        rot: 0,
        cfg: K.FIXK.wcinst.cfg(),
        layer: 'Сантехника'
      });
      K.changed();
      const Y = A.asmSys('polokal'),
        kit = Y.kit;
      const xw = K.mep.mepmXPorts(null, Y).find(x => x.ent === f.id);
      const conn = Y.xport(xw.raw).conn;
      const dir = xw.dw || [-1, 0, 0];
      let p1 = null;
      const e = A.asmAdd('polokal', {
        name: 'К1',
        p: K.P(xw.pw[0], xw.pw[1]),
        z: xw.pw[2],
        fill(a) {
          p1 = A.asmLine(Y, a, [0, 0, 0], [dir[0] * 750, dir[1] * 750, -15], 110, { rev: conn !== 'sock' }).ids[0];
          const ps = kit.ports(a.parts[0]);
          for (const q of ps) A.asmDockNear(a, { part: p1, port: q.id }, 12);
        }
      });
      const fr = e.ext[0].port === 'a' ? 'b' : 'a';
      const jn = Y.joinOf(110);
      const cpl = A.asmChain(Y, e, jn.kind, { part: p1, port: fr }, 0, { ...jn.prm });
      const p2 = A.asmLine(Y, e, null, null, 110, { from: cpl.next, len: 500 }).ids[0];
      const fq = kit.ports(A.asmPart(e, p2)).find(q => !A.asmLinkOf(e, { part: p2, port: q.id }));
      // the target: a piece from 180 mm beyond the free end on its axis; its end that faces the line must join it by the rules
      const at = s => fq.p.map((v, i) => v + fq.d[i] * s);
      let t = null;
      for (const rev of [false, true]) {
        const tmp = JSON.parse(JSON.stringify(e));
        const r = A.asmLine(Y, tmp, at(180), at(580), 110, { rev });
        const id = r.ids[0];
        const q = kit.ports(A.asmPart(tmp, id)).find(x => Math.hypot(...x.p.map((v, i) => v - at(180)[i])) < 60);
        const j = q && A.asmJointOf(fq, q);
        if (r.ok && j && (j.st === 'ok' || j.st === 'free')) {
          t = { rev, port: q.id };
          break;
        }
      }
      const tr = A.asmLine(Y, e, at(180), at(580), 110, { rev: t.rev });
      const cp = tr.ids[0];
      A.asmPart(e, cp).lock = true;
      K.changed();
      K.setView('3d');
      return { asm: e.id, p1, p2, cp, A: { part: p2, port: fq.id }, B: { part: cp, port: t.port }, mid: at(90) };
    });
    await idle();
    const midW = await pg.evaluate(
      sc => window.__kontur.asm.asmW(window.__kontur.S.ents.find(x => x.id === sc.asm)).pt(sc.mid),
      sc
    );
    await cam(midW[0], midW[1], midW[2], 2200, Math.PI + 0.45, 0.5);
    await pg.click('#bModes');
    await pg.click('#bMepMode');
    await pg.waitForTimeout(800);
    await idle();
    ok(
      await pg.evaluate(() => window.__kontur.mep.MEPM.on && window.__kontur.mep.MEPM.asm != null),
      'the mode is on with the assembly'
    );
    await cam(midW[0], midW[1], midW[2], 1600, Math.PI + 0.45, 0.5);
    await close('01-before');
    const portP = ref =>
      pg.evaluate(ref => {
        const q = window.__kontur.mep.MEPM.ed.ports.find(x => x.part === ref.part && x.port === ref.port);
        return q.p;
      }, ref);
    const tgt0 = await pg.evaluate(
      id => JSON.stringify(window.__kontur.mep.mepmAsm().parts.find(p => p.id === id).p),
      sc.cp
    );
    // --- В (the key D): the command «Выставить»; the button of the bar is pressed
    await pg.mouse.move(700, 450);
    await pg.keyboard.press('d');
    await pg.waitForTimeout(300);
    ok((await pg.evaluate(() => (window.__kontur.mep.MEPM.ed.tool || {}).k)) === 'align', 'В arms «Выставить»');
    ok(/Выставить/.test(await pg.textContent('#mepmAlign')), 'the card of the command');
    // --- the first port: the free end of the line
    await click3(await posA(await portP(sc.A)));
    ok(
      JSON.stringify(await pg.evaluate(() => window.__kontur.mep.MEPM.ed.tool.A)) === JSON.stringify(sc.A),
      'the first port is taken'
    );
    // --- the hover over the second port shows the editable chain
    const pb = await posA(await portP(sc.B));
    await pg.mouse.move(pb.x - 4, pb.y);
    await pg.mouse.move(pb.x, pb.y);
    await pg.waitForTimeout(400);
    const ch = await pg.evaluate(() => window.__kontur.mep.MEPM.ed.tool.chain);
    ok(ch && ch.parts.includes(sc.p2) && !ch.parts.includes(sc.cp), 'the chain that may change: ' + JSON.stringify(ch));
    await close('02-chain');
    // --- the second port: the plan, the ghost, «что изменится»
    const u0 = await undoN();
    await click3(pb);
    const txt = await pg.textContent('#mepmAlignText');
    ok(/длина/.test(txt), 'what changes: ' + txt);
    ok((await undoN()) === u0, 'the plan leaves no undo step');
    ok(await pg.evaluate(() => !!window.__kontur.mep.MEPV.g3), 'the ghost of the result is in the scene');
    ok(await pg.isVisible('#mepmAlign [data-c="alignOk"]'), '«Применить» is shown');
    await close('03-ghost');
    // --- Enter applies
    await pg.keyboard.press('Enter');
    await pg.waitForTimeout(700);
    const r = await pg.evaluate(sc => {
      const K = window.__kontur,
        e = K.mep.mepmAsm();
      const l = K.asm.asmLinkOf(e, sc.A);
      return {
        linked: !!l && (l.a.part === sc.cp || l.b.part === sc.cp),
        tgt: JSON.stringify(e.parts.find(p => p.id === sc.cp).p),
        gap: K.asm.asmDocks(e)[0].gap,
        tool: K.mep.MEPM.ed.tool
      };
    }, sc);
    ok(r.linked, 'the ports are linked');
    ok((await undoN()) === u0 + 1, 'one undo step');
    ok(r.tgt === tgt0 && r.gap < 1, 'the locked piece and the outlet stayed');
    ok(!r.tool, 'the command ended');
    await close('04-after');
    // a close picture of the joint
    const jw = await pg.evaluate(sc => {
      const M = window.__kontur.mep;
      const q = M.MEPM.ed.ports.find(x => x.part === sc.A.part && x.port === sc.A.port);
      return M.mepmW().pt(q.p);
    }, sc);
    await cam(jw[0], jw[1], jw[2], 700, Math.PI + 0.45, 0.45);
    await close('05-after-close');
    ok(!errs.length, 'no errors on the page: ' + errs.join(' / '));
    await b.close();
    srv.close();
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack || err);
    process.exit(1);
  }
})();
