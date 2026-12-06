setTimeout(async () => {
  try {
    S.ents.length = 0;
    documentState.docVer++;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const asked = [];
    let checks = 0;
    AG.mock = async (p, o) => {
      asked.push(o.what);
      if (o.what === 'understand') return { summary: ['Комната 4×3'], questions: [], assumptions: [], scope: 'комната' };
      if (o.what === 'build')
        return {
          ops: [
            { op: 'wall', ref: 'a', a: [0, 0], b: [4000, 0], th: 100, kind: 'gkl', src: 'text' },
            { op: 'wall', ref: 'b', a: [4000, 0], b: [4000, 3000], th: 100, kind: 'gkl', src: 'text' }
          ]
        };
      if (o.what === 'check')
        return checks++ < 5
          ? { verdict: 'fix', notes: [{ lvl: 'warn', msg: 'ещё' }], ops: [{ op: 'ceil', h: 2700 }] }
          : { verdict: 'ok', notes: [] };
      if (o.what === 'ask') return /погод/.test(p) ? { ignore: true } : { answer: 'да' };
    };
    // paid: understand → build → check (max 3 rounds) → accept
    const run = await agUnderstand('Комната 4 на 3');
    ok(AGS.phase === 'confirm' && run.und.summary.length === 1, 'understand');
    ok(S.ents.length === 0, 'nothing built before confirmation');
    await agBuild('');
    ok(S.ents.filter(e => e.type === 'wall').length === 2, 'built');
    ok(run.rounds === 3, 'check rounds capped at 3: ' + run.rounds);
    ok(agRuns().includes(run) && run.notes.length === 1, 'notes kept');
    agAcceptRun(run.id);
    ok(!S.ents.some(e => e._aiLayer) && run.status === 'accepted', 'accepted');
    // not paid: constructor refuses, checker works
    AG.paid = false;
    let refused = false;
    try {
      await agUnderstand('ещё стена');
    } catch (e) {
      refused = e.code === 'not_paid';
    }
    ok(refused, 'not paid → no constructor');
    const c = await agCheckProject('');
    ok(c.status === 'checked' && S.ents.filter(e => e.type === 'wall').length === 2, 'checker read-only');
    AG.paid = true;
    // bot
    ok((await agentAsk('Сколько стен?')) === 'да', 'ask');
    ok((await agentAsk('Какая погода?')) === null, 'offtopic ignored');
    // a plan picture goes with every step of the run and is described in the prompt
    const seen = [];
    AG.mock = async (p, o) => {
      seen.push([o.what, (o.images || []).length, /изображений планировки: 1/.test(p)]);
      return o.what === 'understand' ? { summary: ['план'] } : o.what === 'build' ? { ops: [] } : { verdict: 'ok', notes: [] };
    };
    const pic = new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' });
    const ri = await agUnderstand('', { images: [pic] });
    ok(ri.task && ri.img.length === 1, 'image-only task accepted');
    await agBuild('');
    ok(seen.length >= 3 && seen.every(x => x[1] === 1 && x[2]), 'image in every step ' + JSON.stringify(seen));
    AG.mock = null;
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err && (err.stack || err.message || JSON.stringify(err)));
  }
}, 150);
