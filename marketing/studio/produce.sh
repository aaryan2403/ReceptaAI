#!/usr/bin/env bash
# One command to produce every scenario that does not have a finished video yet.
#   ./produce.sh                 # all missing videos, 3 in parallel
#   ./produce.sh scenarios/x.json [--force]
set -euo pipefail
cd "$(dirname "$0")"
export NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=${NODE_EXTRA_CA_CERTS:-/root/.ccr/ca-bundle.crt} NODE_NO_WARNINGS=1
[ -e node_modules/playwright ] || { mkdir -p node_modules; ln -sfn "$(dirname "$(node -e "console.log(require.resolve('playwright/package.json'))" 2>/dev/null || echo /opt/node-tools/node_modules/playwright/package.json)")" node_modules/playwright; }
one() {
  local f=$1; shift; local id; id=$(basename "$f" .json)
  node tts.mjs "$f" "$@" 2>&1 | grep -v "attempt\|TTS ok"
  [ -f "../assets/video/$id.mp4" ] && [ "${1:-}" != --force ] || node render.mjs "$f" | tail -1
  [ -f "../assets/video/$id-short.mp4" ] && [ "${1:-}" != --force ] || node render.mjs "$f" --short | tail -1
}
export -f one
if [ $# -gt 0 ]; then one "$@"; exit; fi
for f in scenarios/*.json; do id=$(basename "$f" .json); { [ -f "../assets/video/$id.mp4" ] && [ -f "../assets/video/$id-short.mp4" ]; } || echo "$f"; done | xargs -r -P 3 -I{} bash -c 'one {}'
