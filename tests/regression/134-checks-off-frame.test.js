// v59.21: the checks of the whole project never run inside a frame or the edit — they run once the user pauses
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    sample('modern');
    changed();
    const L0 = validate();
    ok(L0.length > 0 && issuesFresh(), 'the sample has issues, computed on demand');
    // an edit: the list becomes one edit old, nothing is computed in the edit or in the frame
    const w = S.ents.find(e => e.type === 'wall');
    pushUndo();
    w.b = { ...w.b, x: w.b.x + 1 };
    changed();
    ok(!issuesFresh(), 'not recomputed inside changed()');
    render();
    xRenderOverlay();
    renderIssues();
    ok(!issuesFresh(), 'not recomputed by the frame, the plan marks or the panel');
    ok(issuesNow() === L0, 'they show the last result meanwhile');
    // a second edit restarts the wait: one computation for a burst of edits
    setTimeout(() => {
      pushUndo();
      w.b = { ...w.b, x: w.b.x - 1 };
      changed();
    }, 150);
    setTimeout(() => {
      ok(!issuesFresh(), 'still waiting 200 ms after the second edit');
    }, 350);
    // under machine load the timers drift: wait for the computation up to 4 s instead of a fixed moment
    const until = (cond, t0, fn) =>
      cond() || Date.now() - t0 > 4000 ? fn() : setTimeout(() => until(cond, t0, fn), 50);
    setTimeout(
      () =>
        until(issuesFresh, Date.now(), () => {
          ok(issuesFresh(), 'computed after the pause');
          ok(issuesNow() !== L0, 'a new list');
          // adding an element still reports its issues in the command line, after the pause
          xAfterAdd(w);
          ok(!issuesFresh(), 'xAfterAdd does not compute now');
          setTimeout(
            () =>
              until(issuesFresh, Date.now(), () => {
                ok(issuesFresh(), 'and computes after the pause');
                console.log('ALL OK');
              }),
            500
          );
        }),
      900
    );
  } catch (e) {
    console.log('ERR', e.message, e.stack);
  }
}, 50);
