#!/bin/sh
# Быстрые проверки перед коммитом и выпуском (без регрессионных тестов и снимков).
# usage: sh tools/quick-check.sh        — пересобрать производные файлы и проверить
#        sh tools/quick-check.sh --check — только проверить, ничего не переписывая
# Эталоны (tools/golden.js) только сверяются; обновлять их можно лишь с согласия владельца.
cd "$(dirname "$0")/.."
bad=0
run() { out=$("$@" 2>&1) || { bad=1; echo "НЕ ПРОШЛО: $*"; echo "$out" | tail -15; }; }
if [ "$1" != "--check" ]; then
  run npm run -s imports
  run npm run -s build
  run node tools/models.js
  run npm run -s docs:blocks
  run npm run -s docs:index
  run node tools/atlas.js
fi
run node tools/boundaries.js
run node tools/imports.js --check
run node tools/block-docs.js --check
run node tools/doc-index.js --check
run node tools/models.js --check
run node tools/models.js --check-packs
run node tools/atlas.js --check
run node tools/html-lint.js
run node tools/xt-contract.js
run node tools/build-server.js --check
run node tools/golden.js
for g in ppr-fit-gen gen-mfarm gen-siphons gen-mfx gen-blum gen-blum-aventos gen-tvswivel gen-closet gen-aquilo-fmk gen-shelf-ecc gen-lugs; do run node tools/$g.js --check; done
[ $bad = 0 ] && echo "быстрые проверки пройдены" || exit 1
