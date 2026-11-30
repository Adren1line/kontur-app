#!/bin/sh
# Regenerates docs/KONTUR.md from the built program: npm run build && sh tools/docs.sh
set -e
cd "$(dirname "$0")/.."
VER=$(sed -n "s/.*APP_VER = '\([^']*\)'.*/\1/p" src/core/env.js)
node tools/docs-meta.js tests/out/docs-meta.json
python3 tools/gendoc.py tests/out/docs-meta.json docs/KONTUR.md "$VER"
