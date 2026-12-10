#!/usr/bin/env bash
# Turns the masters in out/ into the light, muted files the website serves.
set -euo pipefail
cd "$(dirname "$0")/.."
DEST=../public/media
mkdir -p "$DEST"

# 16:9 for tablets and desktops
ffmpeg -y -loglevel error -i out/recepta-ad-1080p.mp4 -an -c:v libx264 -preset veryslow -crf 26 \
  -profile:v high -pix_fmt yuv420p -movflags +faststart -tune film "$DEST/recepta-film-16x9.mp4"
# 4:5 for phones, at a phone-friendly size
ffmpeg -y -loglevel error -i out/recepta-ad-vertical.mp4 -an -vf scale=864:1080:flags=lanczos -c:v libx264 -preset veryslow -crf 26 \
  -profile:v high -pix_fmt yuv420p -movflags +faststart -tune film "$DEST/recepta-film-4x5.mp4"

# Posters: the moment Recepta is on the call
ffmpeg -y -loglevel error -ss 7.6 -i out/recepta-ad-1080p.mp4 -frames:v 1 -c:v libwebp -quality 72 "$DEST/recepta-film-16x9.webp"
ffmpeg -y -loglevel error -ss 7.6 -i out/recepta-ad-vertical.mp4 -frames:v 1 -vf scale=864:1080 -c:v libwebp -quality 72 "$DEST/recepta-film-4x5.webp"
ls -la "$DEST"
