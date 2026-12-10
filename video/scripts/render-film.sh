#!/usr/bin/env bash
# Renders a composition in short chunks, each in a fresh browser, then joins them without
# re-encoding. Long single sessions with software WebGL can corrupt frames late in the render.
# Usage: scripts/render-film.sh <CompositionId> <output.mp4> [extra remotion flags...]
set -euo pipefail
cd "$(dirname "$0")/.."
COMP=$1; OUT=$2; shift 2
CHUNK=${CHUNK:-100}
TOTAL=600
WORK=out/chunks/$COMP
rm -rf "$WORK"; mkdir -p "$WORK"
[ -d build ] || npx remotion bundle --out-dir build >/dev/null
: > "$WORK/list.txt"
for ((s=0; s<TOTAL; s+=CHUNK)); do
  e=$((s+CHUNK-1)); [ $e -ge $TOTAL ] && e=$((TOTAL-1))
  npx remotion render build "$COMP" "$WORK/part-$s.mp4" --frames=$s-$e --codec=h264 --crf=16 --jpeg-quality=95 "$@" 2>&1 | tail -1
  echo "file 'part-$s.mp4'" >> "$WORK/list.txt"
done
ffmpeg -y -loglevel error -f concat -safe 0 -i "$WORK/list.txt" -c copy "$OUT"
python3 scripts/check-frames.py "$OUT"
