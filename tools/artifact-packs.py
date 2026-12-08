#!/usr/bin/env python3
"""Сверка пакетов моделей страницы-артефакта с dist/models (после каждого выпуска).

usage: python3 -I tools/artifact-packs.py <ответ list_files.json> [dist/models]
Ответ инструмента list_files артефакта (JSON, как его сохранил инструмент) сравнивается по sha256 с
dist/models/*.pak.txt. Печатает JSON {"version", "up": [{"as", "path"}], "remove": [...]}: «up» — пакеты,
которых на странице нет или они другие, «remove» — файлы models/ на странице, которых в сборке нет
(в т. ч. старые .kmb.txt). Отправка — publish_files (не больше 256 путей в files + remove за вызов).
"""
import hashlib, json, os, sys

src = json.load(open(sys.argv[1]))
if isinstance(src, list):
    src = json.loads(src[0]['text'])
D = os.path.abspath(sys.argv[2] if len(sys.argv) > 2 else 'dist/models')
have = {f['path']: f.get('sha256') for f in src['files']}
up, local = [], set()
for x in sorted(os.listdir(D)):
    if not x.endswith('.pak.txt'):
        continue
    p = 'models/' + x
    local.add(p)
    if have.get(p) != hashlib.sha256(open(os.path.join(D, x), 'rb').read()).hexdigest():
        up.append({'as': p, 'path': os.path.join(D, x)})
rm = [p for p in have if p.startswith('models/') and p not in local]
print(json.dumps({'version': src.get('version'), 'up': up, 'remove': rm}, ensure_ascii=False))
