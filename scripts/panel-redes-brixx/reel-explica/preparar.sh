#!/usr/bin/env bash
# Copia de las escenas del video de Nueve SIN el cliente (marca genérica "Punto Cel", el dueño "Martín", logo inventado),
# para el reel del post 11. La narración (y sus tiempos) no se toca: el reel va sin voz.
# Uso: reel-explica/preparar.sh <trabajo>   → <trabajo>/web/material/reel-explica/ ; después
#      (cd <trabajo>/web && python3 -m http.server 8766) y node reel-explica/tramos.cjs <trabajo>/reel-11.mp4 "<tramos>"
set -euo pipefail
T=$1; H=$(cd "$(dirname "$0")" && pwd); R=$(cd "$H/../../.." && pwd); V=$R/public/material/video-nueve
D=$T/web/material/reel-explica; mkdir -p "$D"; cp "$V"/{escenas.html,tiempos.json,brixx.png,qr.png} "$D/"
ln -sfn "$V/catalogo" "$D/catalogo"; ln -sfn "$V/cel" "$D/cel"
F=$D/escenas.html; N=$(grep -n '^const NARRACION' "$F" | cut -d: -f1); Z=$(awk -v n="$N" 'NR>n && /^\];/{print NR; exit}' "$F")
head -n "$((N - 1))" "$F" > "$T/antes.tmp"; sed -n "${N},${Z}p" "$F" > "$T/narr.tmp"; tail -n +"$((Z + 1))" "$F" > "$T/resto.tmp"
sed -i -e 's/Nueve Accesorios/Punto Cel/g' -e 's/nueve\.accesorios/puntocel/g' -e 's/COTIZACIÓN · NUEVE/COTIZACIÓN/g' \
  -e 's/Panel de Nueve/Tu panel/g' -e "s/\['Nueve', 28\]/['Vos', 28]/" -e "s/n === 'Nueve'/n === 'Vos'/g" \
  -e 's/\([^A-Za-z_]\)Nueve/\1Punto Cel/g' -e 's/Hernán/Martín/g' -e 's/>nueve</>punto</' "$T/antes.tmp" "$T/resto.tmp"
cat "$T/antes.tmp" "$T/narr.tmp" "$T/resto.tmp" > "$F"; rm -f "$T"/{antes,narr,resto}.tmp
node "$H/logo.cjs" "$D/logo-nueve.png"
