#!/bin/bash
# Requires ImageMagick 7. The source is a square PNG.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
source_image="${1:-$root/icon.png}"
for size in 16 32 48 64 128 300; do
  magick "$source_image" -filter Lanczos -resize "${size}x${size}" -strip "$root/src/icons/icon$size.png"
done
