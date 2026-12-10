"""Вставляет заметки выпуска в журналы и поднимает номер версии.

usage: python3 tools/release-notes.py vNEW vPREV entry.md bugs.md arch.md
  entry.md — запись для CHANGELOG.md и docs/ROADMAP.md (заголовок «## vX.Y — текст», с тире);
  arch.md  — запись для журнала ARCHITECTURE.md (тот же вид заголовка);
  bugs.md  — строки для docs/BUGS.md (может быть пустым).
Записи вставляются перед записью версии vPREV; версия пишется в src/core/env.js и package.json.
"""
import os, re, sys

ver, prev, entry, bugs, arch = sys.argv[1:6]
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..') + '/'
E_ = open(entry, encoding='utf8').read().rstrip() + '\n\n'
A_ = open(arch, encoding='utf8').read().rstrip() + '\n\n'
B_ = open(bugs, encoding='utf8').read().rstrip() + '\n'
if not E_.startswith('## ' + ver + ' — '):
    sys.exit('entry: первая строка должна быть «## ' + ver + ' — …»')
# запись архитектуры — с тем же заголовком: без него следующий выпуск не найдёт якорь «## vPREV —» (v59.195–196)
if not A_.startswith('## ' + ver + ' — '):
    sys.exit('arch: первая строка должна быть «## ' + ver + ' — …» (пустой aNN.md тоже нельзя)')
for path in ('CHANGELOG.md', 'ARCHITECTURE.md', 'docs/ROADMAP.md'):
    if '## ' + prev + ' —' not in open(root + path, encoding='utf8').read():
        sys.exit(path + ': нет записи «## ' + prev + ' —» — ничего не вставлено')


def ins(path, anchor, text):
    s = open(root + path, encoding='utf8').read()
    if anchor not in s:
        sys.exit(path + ': нет записи «' + anchor + '»')
    i = s.index(anchor)
    open(root + path, 'w', encoding='utf8').write(s[:i] + text + s[i:])


ins('CHANGELOG.md', '## ' + prev + ' —', E_)
ins('ARCHITECTURE.md', '## ' + prev + ' —', A_)
ins('docs/ROADMAP.md', '## ' + prev + ' —', E_)
if B_.strip():
    s = open(root + 'docs/BUGS.md', encoding='utf8').read()
    i = s.index('\n- **') + 1
    open(root + 'docs/BUGS.md', 'w', encoding='utf8').write(s[:i] + B_ + s[i:])
for p, rx, to in (
    ('src/core/env.js', r"APP_VER = '[^']*'", "APP_VER = '" + ver[1:] + "'"),
    ('package.json', r'"version": "[^"]*"', '"version": "' + ver[1:] + '.0"'),
):
    s = open(root + p, encoding='utf8').read()
    open(root + p, 'w', encoding='utf8').write(re.sub(rx, to, s, 1))
print('ok')
