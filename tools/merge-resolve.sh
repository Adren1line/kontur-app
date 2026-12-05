#!/bin/sh
# Разбор типовых конфликтов при вливании ветки исполнителя (`git merge --no-ff --no-commit <ветка>`).
# Производные файлы (указатель, паспорта, база моделей, docs/KONTUR.md) берутся наши — потом перегенерируются;
# в остальных файлах берутся обе стороны (метки конфликта убираются).
# ВНИМАНИЕ: «обе стороны» годится для журналов, базы знаний и tests/blocks.json. Файлы кода (src/, tools/, tests/*.js)
# после скрипта проверить вручную: `git checkout --conflict=merge <файл>` вернёт метки.
for f in $(git diff --name-only --diff-filter=U | grep -E "^docs/index/|BLOCK.md$|model-db.js$|^docs/KONTUR.md$"); do git checkout --ours -- "$f"; done
git diff --name-only --diff-filter=U -z | python3 -c "
import sys,re,json
for p in sys.stdin.buffer.read().decode().split('\0'):
    if not p: continue
    s=open(p,encoding='utf8').read()
    s=re.sub(r'^<<<<<<< .*\n|^=======\n|^>>>>>>> .*\n','',s,flags=re.M)
    if p.endswith('blocks.json'):
        s=re.sub(r'(\"\n)(  \"[0-9a-z])', r'\"\n  ],\n\2', s) if False else s
        try: json.loads(s)
        except Exception as e:
            s=re.sub(r'(\n    \"[a-z0-9-]+\")\n(  \"[^\"]+\": \[)', r'\1\n  ],\n\2', s)
            json.loads(s)
    open(p,'w',encoding='utf8').write(s); print('union', p)
"
