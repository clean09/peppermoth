#!/bin/sh
# Web versions of the rendered films: sh demos/tools/web.sh [out folder]
# <out>/web/*.mp4 go into the GitHub release "demos", the posters into demos/media, the README loops into docs.
set -e
out=${1:-demos/out}; mkdir -p "$out/web" demos/media
for f in cuts match tunnel pulse type; do
  ffmpeg -y -v error -i "$out/$f.mp4" -vf "scale=1280:-2:flags=area" -c:v libx264 -threads 4 -preset slow -crf 28 -pix_fmt yuv420p -c:a aac -b:a 160k -movflags +faststart "$out/web/$f.mp4"
done
poster() { ffmpeg -y -v error -ss "$2" -i "$out/$1.mp4" -vf "scale=1280:-2:flags=area" -frames:v 1 -q:v 4 "demos/media/$1.jpg"; }
poster cuts 3.8; poster match 5.9; poster tunnel 2.6; poster pulse 3.0; poster type 3.6
webp() { ffmpeg -y -v error -i "$out/$1.mp4" -vf "$2" -an -c:v libwebp_anim -threads 4 -quality "$3" -loop 0 "docs/$1.webp"; }
webp cuts "select='between(n,48,215)+between(n,264,311)+between(n,360,599)',setpts=N/30/TB,fps=15,scale=560:-2:flags=area" 30
webp match "fps=10,scale=480:-2:flags=area" 45
webp pulse "fps=15,scale=480:-2:flags=area" 45
