// A read of the riser links does not write into the document: a project without links stays as it was (the snapshot of a failed
// opening is compared with the one before it, test 501), the first record creates the list
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    S.ents.length = 0;
    documentState.docVer++;
    delete S.x.rl;
    const s0 = snapshot();
    ok(rlinkList().length === 0 && rlinkList('vent').length === 0, 'no links');
    ok(rlinkGet(1) === null && rlinkAt('l1', 1).length === 0, 'no link by id, none at an element');
    ok(rlinkDel(1) === null, 'nothing to remove');
    ok(!('rl' in S.x) && snapshot() === s0, 'the reads left the document as it was');
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
}, 0);
