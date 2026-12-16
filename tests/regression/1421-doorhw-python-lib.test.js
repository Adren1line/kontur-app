// dhf1 (2026-12-15): the common python library of the door hardware models, models/src/building/doorhw/dhlib.py, was broken by merges
// (a "return outside function", three classes Ctx2 glued from different branches). Every .py in the folder must compile, and dhlib.py has
// no repeated top-level definition (class / def) and no repeated method in a class — the later one silently hides the earlier one.
// Without python3 the test is skipped (noted, not failed). The compile is in memory: nothing is written to the tracked __pycache__.
(async () => {
  try {
    const fs = require('fs'),
      path = require('path'),
      cp = require('child_process');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const root = path.join(process.cwd(), '..', '..');
    const dir = path.join(root, 'models', 'src', 'building', 'doorhw');
    const py = cp.spawnSync('python3', ['-I', '-c', 'import sys; print(sys.version_info[0])'], { encoding: 'utf8' });
    if (py.error || py.status !== 0) {
      console.log('ALL OK (skipped: python3 not found)');
      return;
    }
    const files = fs.readdirSync(dir).filter(f => f.endsWith('.py'));
    ok(files.includes('dhlib.py') && files.includes('build_cyl.py') && files.includes('build_locks.py') && files.includes('build_punto.py'), 'the library and its builders are in the folder: ' + files);
    const COMPILE = 'import sys\nfor f in sys.argv[1:]:\n    try:\n        compile(open(f, encoding="utf-8").read(), f, "exec")\n    except SyntaxError as e:\n        print("%s:%s: %s" % (f, e.lineno, e.msg)); sys.exit(1)\n';
    const c = cp.spawnSync('python3', ['-I', '-c', COMPILE, ...files.map(f => path.join(dir, f))], { encoding: 'utf8' });
    ok(c.status === 0, 'a .py of the door hardware does not compile: ' + (c.stdout || c.stderr).trim());
    // the repeated definitions: top level of the module and the methods of each class
    const DUPS = [
      'import ast, sys, collections',
      'src = open(sys.argv[1], encoding="utf-8").read() if sys.argv[1] != "-" else sys.stdin.read()',
      't = ast.parse(src)',
      'def dup(body, where):',
      '    n = collections.Counter(x.name for x in body if isinstance(x, (ast.FunctionDef, ast.ClassDef)))',
      '    return ["%s%s x%d" % (where, k, v) for k, v in n.items() if v > 1]',
      'out = dup(t.body, "")',
      'for x in t.body:',
      '    if isinstance(x, ast.ClassDef):',
      '        out += dup(x.body, x.name + ".")',
      'print("\\n".join(out))'
    ].join('\n');
    const dups = (file, stdin) => cp.spawnSync('python3', ['-I', '-c', DUPS, file], { encoding: 'utf8', input: stdin }).stdout.trim();
    const real = dups(path.join(dir, 'dhlib.py'));
    ok(real === '', 'dhlib.py has repeated definitions: ' + real);
    // control: the check does see a repeated class, a repeated function and a repeated method
    const bad = dups('-', 'class Ctx2:\n    def slab(self): pass\n    def slab(self): pass\nclass Ctx2: pass\ndef ring_offset(): pass\ndef ring_offset(): pass\n');
    ok(/Ctx2 x2/.test(bad) && /ring_offset x2/.test(bad) && /Ctx2\.slab x2/.test(bad), 'the control broken source is caught: ' + bad);
    const lib = fs.readFileSync(path.join(dir, 'dhlib.py'), 'utf8');
    ok((lib.match(/^class Ctx2\(Ctx\):/gm) || []).length === 1, 'one class Ctx2');
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e && e.stack ? e.stack : e);
  }
})();
