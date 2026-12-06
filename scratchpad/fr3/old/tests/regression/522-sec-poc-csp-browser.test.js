// SEC-7 / SEC-14: the audit's PoC files (tests/fixtures/sec) in the published page dist/kontur-offline.html — built-in
// libraries and Content-Security-Policy: nothing runs, no injected element, no request leaves the machine (tests/sec-poc.js).
// @timeout 600
(async () => {
  try {
    await require('./sec-poc.js')(['kontur-offline.html'], false);
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e && e.message);
    process.exit(1);
  }
})();
