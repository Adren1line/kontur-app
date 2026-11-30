#!/bin/sh
# Publishes Kontur to GitHub (repository Adren1line/kontur-app, branch main): the whole source tree
# (everything tracked by git in this repository, at HEAD) plus the built page index.html and the model
# library models/*.kmb(.txt) next to it. GitHub Pages serves index.html from the root of main.
# Usage: tools/release-pages.sh "Контур v35.1" — run after `npm run -s build` and a commit.
set -e
SRC=$(cd "$(dirname "$0")/.." && pwd)
APP=${KONTUR_APP:-/home/claude/kontur-app}
cd "$APP"
git fetch -q origin main
git checkout -q -B main FETCH_HEAD
git rm -rq --ignore-unmatch . >/dev/null
git clean -fdq
(cd "$SRC" && git archive HEAD) | tar -x
cp "$SRC/dist/kontur-offline.html" index.html
# the library of manufacturer models: separate files next to the page, loaded on first use (blocks/catalog/model-lib.js)
mkdir -p models && cp "$SRC"/dist/models/*.kmb "$SRC"/dist/models/*.kmb.txt models/
touch .nojekyll
git add -A
git -c user.name="Adren1line" -c user.email="Adren1line@users.noreply.github.com" commit -qm "$1

Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01ARbRFbFkfc3cN16gVwR1qB" || true
git push -q origin main
git log --oneline -1
