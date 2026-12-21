#!/usr/bin/env bash
# Arma los reels del panel de brixx (posts 3, 4, 9 y 11) a pantalla completa, 720×1280 (9:16), en
# public/material/panel-redes/brixx/. Ningún reel muestra nombres ni logos de clientes.
# Uso: scripts/panel-redes-brixx/reels.sh <trabajo>   (en <trabajo>: fr/ de reel-obras y reel-11.mp4 de reel-explica)
set -euo pipefail
T=$1; R=$(cd "$(dirname "$0")/../.." && pwd); M=$R/public/material; D=$M/panel-redes/brixx; cd "$T"
X="-c:v libx264 -pix_fmt yuv420p -movflags +faststart"
# Post 3 (Carta 3D): tramos del video de Eddie's donde no aparece su nombre (la burger en la mesa, las burgers grandes y
# "Ver en tu mesa"), sin la voz, que lo nombra
ffmpeg -loglevel error -y -i "$M/video-eddies.mp4" -filter_complex "[0:v]trim=0.6:5.0,setpts=PTS-STARTPTS[a];[0:v]trim=35.2:52.8,setpts=PTS-STARTPTS[b];[a][b]concat=n=2:v=1,scale=720:1280,fps=30[v]" -map "[v]" -an $X -crf 24 "$D/post-03.mp4"
# Post 4 (Tienda 3D): el tráiler entero (marca inventada), con su música
ffmpeg -loglevel error -y -i "$M/trailer-tienda-3d-vertical.mp4" -vf scale=720:1280 $X -crf 29 -c:a aac -b:a 128k "$D/post-04.mp4"
# Post 9 (Landing premium): el recorrido grabado (4:5) sobre su propio fondo desenfocado
ffmpeg -loglevel error -y -framerate 30 -i fr/f%04d.jpg -filter_complex "[0:v]crop=iw-48:ih-48:24:24,split[a][b];[a]scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,boxblur=30:2,eq=brightness=-0.12[bg];[b]scale=720:-2[fg];[bg][fg]overlay=0:(H-h)/2[v]" -map "[v]" $X -crf 24 "$D/post-09.mp4"
# Post 11 (Video explicativo): las escenas del video de Nueve rearmadas sin el cliente (reel-explica/)
ffmpeg -loglevel error -y -i reel-11.mp4 $X -crf 25 "$D/post-11.mp4"
