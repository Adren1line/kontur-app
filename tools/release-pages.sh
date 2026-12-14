#!/bin/sh
# Publishes Kontur to GitHub (repository Adren1line/kontur-app, branch main): the whole source tree
# (everything tracked by git in this repository, at HEAD) plus the built page index.html and the model
# library models/*.kmb next to it. GitHub Pages serves index.html from the root of main.
# Usage: tools/release-pages.sh "Контур v35.1" — run after `npm run -s build` and a commit.
set -e
SRC=$(cd "$(dirname "$0")/.." && pwd)
APP=${KONTUR_APP:-/home/claude/kontur-app}
cd "$APP"
git fetch -q origin main
git checkout -q -B main FETCH_HEAD
# share/ — отдельные страницы владельца (например, share/door-double), которых нет в исходниках Контура:
# сохраняются из опубликованной ветки, иначе выпуск их удалит
KEEP=$(mktemp -d); [ -d share ] && cp -r share "$KEEP/"
git rm -rq --ignore-unmatch . >/dev/null
git clean -fdq
(cd "$SRC" && git archive HEAD) | tar -x
[ -d "$KEEP/share" ] && cp -r "$KEEP/share" . ; rm -rf "$KEEP"
cp "$SRC/dist/kontur-offline.html" index.html
# the isolated DWG reader (own CSP with eval for LibreDWG; opened by index.html in a sandboxed iframe) — next to index.html
cp "$SRC/dist/dwg-reader.html" dwg-reader.html
# the library of manufacturer models: one file <id>.kmb per model next to the page, loaded on first use (blocks/catalog/model-lib.js).
# The packs <pack>.pak.txt are for the artifact page only (its limit is 511 files) and are not published here.
mkdir -p models && cp "$SRC"/dist/models/*.kmb models/
touch .nojekyll
git add -A
git -c user.name="Adren1line" -c user.email="Adren1line@users.noreply.github.com" commit -qm "$1

Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01ARbRFbFkfc3cN16gVwR1qB" || true
git push -q origin main
git log --oneline -1
