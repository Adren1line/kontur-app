// SEC-7 / SEC-9: the audit's proofs of concept (tests/fixtures/sec/P1…P10, harmless marker window.__xss) opened through
// the real file input in Chromium and driven to the place where each fired: plan click (finish colour), specification,
// catalogue (card and detail, again after a restart and a new project), AR notes list, profiles, groups and systems,
// converter, sheets (again after a restart). Nothing runs and no element with an injected handler appears — in
// kontur.html (sanitizer + escaping; kontur-offline.html with CSP — test 522). Then the escaping alone: the same payloads put
// straight into the document (past the sanitizer) and the same windows opened. No request leaves the machine.
// @timeout 600
(async () => {
  try {
    await require('./sec-poc.js')(['kontur.html'], true);
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e && e.message);
    process.exit(1);
  }
})();
