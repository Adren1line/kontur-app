// Turns the SVG sheets of the assembly instruction (tests/out/asm-*.svg, written by test 262) into PNG for a look. usage: node tools/asm-shots.js [name-part …]
const fs = require('fs'),
  path = require('path');
const { chromium } = require('/opt/node-tools/node_modules/playwright');
(async () => {
  const dir = path.join(__dirname, '..', 'tests', 'out');
  const want = process.argv.slice(2);
  const files = fs
    .readdirSync(dir)
    .filter(f => /^asm-.*\.svg$/.test(f) && (!want.length || want.some(w => f.includes(w))));
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 1680, height: 1188 } });
  for (const f of files) {
    const svg = fs
      .readFileSync(path.join(dir, f), 'utf8')
      .replace('width="420mm" height="297mm"', 'width="1680" height="1188"');
    await pg.setContent('<body style="margin:0">' + svg + '</body>');
    await pg.screenshot({ path: path.join(dir, f.replace('.svg', '.png')) });
  }
  await b.close();
  console.log(files.length + ' PNG in tests/out');
})();
