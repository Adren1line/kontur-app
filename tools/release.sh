#!/bin/sh
# Выпуск версии одним вызовом (порядок — .claude/skills/release/SKILL.md).
# usage: sh tools/release.sh vNEW vPREV NN "сообщение"
#   заметки выпуска: work/rel/eNN.md (журнал), work/rel/aNN.md (архитектура), work/rel/bNN.md (ошибки, может быть пустым).
# Перед вызовом: правки добавлены (`git add -A`), быстрые проверки пройдены (`sh tools/quick-check.sh`).
# Подпись коммитов берётся из work/trailer.txt (если файла нет — только Co-Authored-By).
set -e
SRC=$(cd "$(dirname "$0")/.." && pwd)
cd "$SRC"
N="work/rel"
for f in "$N/e$3.md" "$N/a$3.md" "$N/b$3.md"; do [ -f "$f" ] || { echo "нет файла $f"; exit 1; }; done
python3 -W ignore tools/release-notes.py "$1" "$2" "$N/e$3.md" "$N/b$3.md" "$N/a$3.md"
# паспорта блоков, указатель и атлас — до коммита (устаревший BLOCK.md уронил CI v59.177);
# строки журнала базы знаний с «уточнить» получают версию выпуска
npm run -s docs:blocks >/dev/null; npm run -s docs:index >/dev/null; node tools/atlas.js >/dev/null
J="База знаний Контур/99 История/Журнал базы знаний.md"
[ -f "$J" ] && sed -i -E "s/^(\| [0-9]+ \| [0-9-]+ \| )уточнить/\1${1#v}/" "$J"
if [ -f work/trailer.txt ]; then T=$(cat work/trailer.txt); else T="Co-Authored-By: Claude <noreply@anthropic.com>"; fi
git add -A && git commit -qm "$1: $4

$T"
npm run -s build 2>&1 | tail -1
npm run -s docs 2>&1 | tail -1
sh tools/release-pages.sh "Контур $1" 2>&1 | tail -1
git add -A && git commit -qm "$1: справка

$T" || true
K="$SRC/База знаний Контур"
cp docs/MODELS.md "$K/30 Модели/Правила загрузки моделей.md"
cp docs/KONTUR.md "$K/40 Программа/Документация программы.md"
git add -A && git commit -qm "$1: база знаний

$T" || true
# копии для проекта claude.ai и архивы для владельца
OUT=${KONTUR_OUT:-$(dirname "$SRC")}
mkdir -p "$OUT/pw"
cp docs/ROADMAP.md "$OUT/pw/roadmap.md"; cp docs/KONTUR.md "$OUT/pw/kontur-docs.md"
cp docs/BUGS.md "$OUT/pw/bugs.md"; cp docs/MODELS.md "$OUT/pw/models-rules.md"
rm -f "$OUT/База знаний Контур.zip"; zip -qr "$OUT/База знаний Контур.zip" "База знаний Контур"
rm -f "$OUT/kontur-src.zip"
(cd "$OUT" && zip -qr kontur-src.zip "$(basename "$SRC")" -x '*/node_modules/*' '*/.git/*' '*/tests/out/*' '*/tests/visual/*' '*/.claude/worktrees/*' '*/pwtmp/*' '*/work/*' '*/dist/*')
echo "выпущено $1"
