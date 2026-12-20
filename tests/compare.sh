#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
# Only the immutable historical build supplies reference images. Render both
# on the same runner to avoid cross-platform browser and font differences.
reference=$(mktemp -d .baseline/reference-XXXXXXXX)
trap 'rm -rf "$reference"' EXIT
export HME_REFERENCE_DIR="${reference##*/}"
npm run test:baseline -- --update-snapshots=all
# Keep a complete reference set for subsequent npm test runs.
rm -rf .baseline/screenshots
mv "$reference" .baseline/screenshots
unset HME_REFERENCE_DIR
npm test
