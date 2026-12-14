// lf1 (2026-12-14): 1340 in the usual build (desktop 1000×700): the leaf and the frame of every door of the demo projects in the 3D,
// closed and open 90°, near and far (the test itself is 1340-door-leaf-visible-browser.test.js).
// @timeout 600
global.__lf1Forms = ['desktop'];
require(require('path').join(__dirname, '..', 'regression', '1340-door-leaf-visible-browser.test.js'));
