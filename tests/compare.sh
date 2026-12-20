#!/usr/bin/env bash
set -euo pipefail

# Only the immutable historical build supplies reference images. Render both
# on the same runner to avoid cross-platform browser and font differences.
reference=$(mktemp -d tests/.baseline/reference-XXXXXXXX)
trap 'rm -rf "$reference"' EXIT
export HME_REFERENCE_DIR="${reference##*/}"
EXTENSION_DIR=.baseline/build node_modules/.bin/playwright test --update-snapshots=all
# Keep a complete reference set for subsequent npm test runs.
rm -rf tests/.baseline/screenshots
mv "$reference" tests/.baseline/screenshots
unset HME_REFERENCE_DIR
node_modules/.bin/playwright test
