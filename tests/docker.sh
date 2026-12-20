#!/usr/bin/env bash
set -euo pipefail

image=$(docker build --platform linux/amd64 -q - < tests/Dockerfile)
# Use the mounted directory's owner inside Docker. Rootless engines can
# map the developer's UID differently inside and outside the container.
exec docker run --rm --init --platform linux/amd64 --network none --shm-size=1g \
  -e HOME=/tmp -e CI -e GITHUB_ACTIONS \
  -v "$PWD:/repo:ro" -v "$PWD/tests:/repo/tests" "$image" \
  sh -c 'exec setpriv --reuid="$(stat -c %u tests)" --regid="$(stat -c %g tests)" --clear-groups "$@"' sh "$@"
