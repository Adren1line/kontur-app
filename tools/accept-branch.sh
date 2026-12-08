#!/bin/sh
# Приём ветки исполнителя в master (порядок — .claude/skills/accept-branch/SKILL.md).
# usage: sh tools/accept-branch.sh <ветка> "<сообщение>" [vNEXT]
#   <ветка>  — рабочая папка .claude/worktrees/<ветка> (исполнитель коммитов не делает: коммит ветки — здесь);
#   vNEXT    — версия, с которой выйдет правка (для строк «Журнала базы знаний», где стоит «уточнить»);
#              без него — следующая за последней «## vX.Y» в docs/ROADMAP.md.
# Делает: коммит ветки (без TASK / NOTES / MISSING), слияние без коммита, объединение docs/atlas-hooks.json
# по id (tools/hooks-union.py), разбор производных файлов (tools/merge-resolve.sh), перегенерацию паспортов,
# указателя и атласа, проверку tests/blocks.json. Печатает файлы, где конфликт остался, — их разобрать руками,
# затем `git add -A && git commit`. Подпись коммитов — work/trailer.txt.
set -e
B=$1; M=$2
SRC=$(cd "$(dirname "$0")/.." && pwd)
[ -n "$B" ] && [ -d "$SRC/.claude/worktrees/$B" ] || { echo "нет рабочей папки .claude/worktrees/$B"; exit 1; }
if [ -n "$3" ]; then V=${3#v}; else
  V=$(grep -oE '^## v[0-9]+\.[0-9]+' "$SRC/docs/ROADMAP.md" | sed 's/## v//' | sort -t. -k1,1n -k2,2n | tail -1 | awk -F. '{print $1"."$2+1}')
fi
if [ -f "$SRC/work/trailer.txt" ]; then T=$(cat "$SRC/work/trailer.txt"); else T="Co-Authored-By: Claude <noreply@anthropic.com>"; fi
cd "$SRC/.claude/worktrees/$B"
git checkout CHANGELOG.md 2>/dev/null || true
J="База знаний Контур/99 История/Журнал базы знаний.md"
[ -f "$J" ] && sed -i -E "s/^(\| [0-9]+ \| [0-9-]+ \| )уточнить/\1$V/" "$J"
git add -A -- . ':!TASK-*.md' ':!NOTES-*.md' ':!MISSING-*.md'
git commit -qm "$B: $M

$T" || true
cd "$SRC"
git merge --no-ff --no-commit "$B" >/dev/null 2>&1 || true
if git diff --name-only --diff-filter=U | grep -q atlas-hooks; then python3 tools/hooks-union.py; fi
sh tools/merge-resolve.sh >/dev/null 2>&1 || true
[ -f "$J" ] && sed -i -E "s/^(\| [0-9]+ \| [0-9-]+ \| )уточнить/\1$V/" "$J"
npm run -s docs:blocks >/dev/null 2>&1 || true
npm run -s docs:index >/dev/null 2>&1 || true
node tools/atlas.js >/dev/null 2>&1 || true
node -e "JSON.parse(require('fs').readFileSync('tests/blocks.json'))"
echo "версия журнала: $V; конфликты:"
git diff --name-only --diff-filter=U
