#!/usr/bin/env bash
# Removes old project images and build cache. Keeps images of the current IMAGE_TAG.
# Usage: ./scripts/docker-clean.sh
set -euo pipefail
cd "$(dirname "$0")/.."
TAG="$(grep -E '^IMAGE_TAG=' .env 2>/dev/null | cut -d= -f2 | cut -d' ' -f1)"; TAG="${TAG:-1.0.0}"
for img in db backend api-mock frontend; do
  docker image ls "mood-swing/$img" --format '{{.Repository}}:{{.Tag}}' | grep -v ":$TAG$" |
    while read -r old; do docker image rm "$old" || true; done || true
done
docker image prune -f      # dangling layers
docker builder prune -f    # unused build cache
