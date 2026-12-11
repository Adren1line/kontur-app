#!/bin/sh
# Архив выпуска для ВМ: server/ (без тестов и данных) + dist/ (собранная программа).  usage: sh server/install/pack.sh [куда.tar.gz]
# Запускать на компьютере разработчика после `npm run build`. Архив копируется в ВМ и ставится `sudo sh server/install/install.sh` (первый раз)
# или `sudo kontur-update <архив>` (обновление).
set -eu
cd "$(dirname "$0")/../.."
out=${1:-kontur-server.tar.gz}
node tools/build-server.js --check
[ -f dist/kontur-offline.html ] || { echo "нет dist/: сначала npm run build"; exit 1; }
tar -czf "$out" --exclude='server/test' --exclude='server/data' --exclude='dist/atlas.html' --exclude='dist/app.js' server dist
echo "$out: $(du -h "$out" | cut -f1)"
