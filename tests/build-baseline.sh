#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
revision=c63890f762649377929c755f4bc277ef97805a1c
git cat-file -e "$revision^{commit}"
mkdir -p .baseline
work=$(mktemp -d "$PWD/.baseline/build-XXXXXXXX")
trap 'rm -rf "$work"' EXIT
mkdir "$work/source"
git -C .. archive "$revision" | tar -x -C "$work/source"

if [[ $(node -p 'process.versions.node.split(".")[0]') != 18 ]]; then
  echo 'Use Node 18 as specified in .nvmrc.' >&2
  exit 1
fi
(
  cd "$work/source"
  npm ci --no-audit --no-fund
  npm run build
  node -e "require('node:assert').strictEqual(require('./build/manifest.json').version, '1.2.9')"
  for file in popup.html popup.css popup.bundle.js contentScript.css contentScript.bundle.js background.bundle.js; do
    test -s "build/$file"
  done
)
mkdir -p .baseline/build
cp -R "$work/source/build/." .baseline/build/
