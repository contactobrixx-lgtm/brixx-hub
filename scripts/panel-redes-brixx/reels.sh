#!/usr/bin/env bash
# Arma los reels del panel de brixx (posts 3, 4, 9 y 11) a 720×900 en public/material/panel-redes/brixx/.
# Uso: scripts/panel-redes-brixx/reels.sh <trabajo>   (en <trabajo>: base-*.png de bases.cjs, mask*.png y fr/ de reel-obras)
set -euo pipefail
T=$1; R=$(cd "$(dirname "$0")/../.." && pwd); M=$R/public/material; D=$M/panel-redes/brixx; cd "$T"
# Máscaras de esquinas redondeadas (cuadro del recorrido 680×850 y del video vertical 504×896)
ffmpeg -loglevel error -y -f lavfi -i "color=black:s=680x850" -vf "format=gray,geq=lum='if(gt(abs(X-339.5),310)*gt(abs(Y-424.5),395),if(lte(hypot(abs(X-339.5)-310,abs(Y-424.5)-395),30),255,0),255)'" -frames:v 1 mask.png
ffmpeg -loglevel error -y -f lavfi -i "color=black:s=504x896" -vf "format=gray,geq=lum='if(gt(abs(X-251.5),226)*gt(abs(Y-447.5),420),if(lte(hypot(abs(X-251.5)-226,abs(Y-447.5)-420),26),255,0),255)'" -frames:v 1 mask2.png
final(){ ffmpeg -loglevel error -y -i "reel-$1.mp4" -vf scale=720:900 -an -c:v libx264 -crf 27 -preset slow -movflags +faststart "$D/post-$2.mp4"
  ffmpeg -loglevel error -y -ss "$3" -i "reel-$1.mp4" -frames:v 1 -vf scale=864:1080 -q:v 4 "$D/post-$2.jpg"; }
# Post 9: el recorrido de Sauna Valli (del plano a la obra y al lugar), con las 3 etapas como pastillas
ffmpeg -loglevel error -y -framerate 30 -i fr/f%04d.jpg -framerate 30 -loop 1 -t 19.5 -i base-0.png -framerate 30 -loop 1 -t 19.5 -i base-1.png -framerate 30 -loop 1 -t 19.5 -i base-2.png -loop 1 -framerate 30 -t 19.5 -i mask.png -filter_complex "[0]scale=680:850,format=rgba,tpad=stop_mode=clone:stop_duration=1.5[v];[4]format=gray[m];[v][m]alphamerge[vm];[1][2]overlay=enable='gte(t,3.5)'[b1];[b1][3]overlay=enable='gte(t,10.5)'[b2];[b2][vm]overlay=200:430,format=yuv420p" -t 19.5 -r 30 -c:v libx264 -crf 25 -preset medium reel-obras.mp4
final obras 09 6
# Posts 3, 4 y 11: recortes de videos de brixx dentro del cuadro vertical
reel(){ ffmpeg -loglevel error -y -i "$2" -framerate 30 -loop 1 -t "$4" -i "base-$1.png" -framerate 30 -loop 1 -t "$4" -i mask2.png -filter_complex "$3,scale=504:896:force_original_aspect_ratio=increase,crop=504:896,fps=30,format=rgba[v];[2]format=gray[m];[v][m]alphamerge[vm];[1][vm]overlay=288:430,format=yuv420p" -an -t "$4" -r 30 -c:v libx264 -crf 25 -preset medium "reel-$1.mp4"; }
reel carta "$M/video-eddies.mp4" "[0]split[a][b];[a]trim=21:36,setpts=PTS-STARTPTS[x];[b]trim=45:57,setpts=PTS-STARTPTS[y];[x][y]concat=n=2" 27; final carta 03 8
reel tienda "$M/trailer-tienda-3d-vertical.mp4" "[0]trim=3:25,setpts=PTS-STARTPTS" 22; final tienda 04 6
reel explica "$M/video-nueve-vertical.mp4" "[0]split[a][b];[a]trim=0:6,setpts=PTS-STARTPTS[x];[b]trim=36:52,setpts=PTS-STARTPTS[y];[x][y]concat=n=2" 22; final explica 11 8
