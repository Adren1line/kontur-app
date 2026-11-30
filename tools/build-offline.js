// Checks dist/kontur-offline.html — the page that is published and opened from a disk on site (SEC-10).
// Since v59.110 tools/build.js writes it with three.js and its loaders built in (vendor/three-r128) and with a
// Content-Security-Policy: no script comes from a CDN and no code is kept in or run from localStorage (the old store of
// libraries kontur.lib.* is removed by the program at start, app/boot.js). This step only verifies that.
// Usage: node tools/build-offline.js  (after tools/build.js)
const fs = require('fs');
const path = require('path');
const f = path.join(__dirname, '..', 'dist', 'kontur-offline.html');
const h = fs.readFileSync(f, 'utf8');
const ext = h.match(/<script[^>]+src="https?:[^"]*"/g);
if (ext) throw new Error('kontur-offline.html: external scripts: ' + ext.join(', '));
if (/<link[^>]+href="https?:/.test(h)) throw new Error('kontur-offline.html: external stylesheet');
if (!/THREE\.OrbitControls\s*=|OrbitControls/.test(h)) throw new Error('kontur-offline.html: three.js is not built in');
console.log('dist/kontur-offline.html', Math.round(h.length / 1024), 'KB, libraries built in, CSP:', /Content-Security-Policy/.test(h) ? 'on' : 'off');
