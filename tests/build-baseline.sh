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

# Node Sass 8 needs Node 18. Keep it separate from the test runner.
if [[ $(uname -sm) == 'Linux x86_64' ]]; then
  npm install --prefix "$work/tools" --no-save --no-audit --no-fund node-linux-x64@18.20.8 npm@9.9.4
  export PATH="$work/tools/node_modules/.bin:$PATH"
  export npm_config_nodedir="$work/tools/node_modules/node-linux-x64"
elif [[ $(node -p 'process.versions.node.split(".")[0]') != 18 ]]; then
  echo 'Run this build under Node 18 on this platform.' >&2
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
