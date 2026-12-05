#!/bin/sh
# Разбор типовых конфликтов при вливании ветки исполнителя (`git merge --no-ff --no-commit <ветка>`).
# - производные файлы (указатель docs/index, паспорта BLOCK.md, база моделей model-db.js, docs/KONTUR.md) — наши:
#   их перегенерирует `sh tools/quick-check.sh` и `sh tools/docs.sh`;
# - tests/blocks.json — объединение двух карт (ключи обеих сторон);
# - «Журнал базы знаний» — строки обеих сторон, номера строк таблицы идут подряд;
# - остальные файлы — обе стороны (метки конфликта убираются).
# ВНИМАНИЕ: «обе стороны» годится для журналов и базы знаний. Файлы кода (src/, tools/, tests/*.js) после скрипта
# проверить вручную: `git checkout --conflict=merge <файл>` вернёт метки.
git diff --name-only --diff-filter=U -z | python3 -c "
import sys, re, json, subprocess
for p in sys.stdin.buffer.read().decode().split('\0'):
    if not p: continue
    if re.search(r'^docs/index/|BLOCK\.md$|model-db\.js$|^docs/KONTUR\.md$', p):
        subprocess.check_call(['git', 'checkout', '--ours', '--', p]); print('ours ', p); continue
    if p.endswith('tests/blocks.json'):
        a = json.loads(subprocess.check_output(['git', 'show', ':2:' + p]))
        b = json.loads(subprocess.check_output(['git', 'show', ':3:' + p]))
        for k, v in b.items():
            if k not in a: a[k] = v
        open(p, 'w', encoding='utf8').write(json.dumps(a, ensure_ascii=False, indent=2) + '\n'); print('merge', p); continue
    s = open(p, encoding='utf8').read()
    s = re.sub(r'^<<<<<<< .*\n|^=======\n|^>>>>>>> .*\n', '', s, flags=re.M)
    if 'Журнал базы знаний' in p:
        out, n = [], None
        for l in s.split('\n'):
            m = re.match(r'^\| *(\d+) *\|(.*)$', l)
            if m:
                n = int(m.group(1)) if n is None else n + 1
                l = '| %d |%s' % (n, m.group(2))
            out.append(l)
        s = '\n'.join(out); print('rows ', p, '→', n); 
    else: print('union', p)
    open(p, 'w', encoding='utf8').write(s)
"
