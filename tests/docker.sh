#!/usr/bin/env bash
set -euo pipefail

image=$(docker build --platform linux/amd64 -q - < tests/Dockerfile)
# Keep reports and screenshots owned by the developer on bind mounts.
user="$(id -u):$(id -g)"
if docker info --format '{{.SecurityOptions}}' | grep -q rootless; then
  user=0:0
fi

exec docker run --rm --init --platform linux/amd64 --network none --shm-size=1g \
  --user "$user" -e HOME=/tmp -e CI -e GITHUB_ACTIONS \
  -v "$PWD:/repo:ro" -v "$PWD/tests:/repo/tests" "$image" "$@"
