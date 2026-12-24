#!/usr/bin/env bash
# munta.sh <dia> <carpeta>: els reels fixats d'aquell dia i dels dos següents. Si no n'hi ha cap per fer, no instal·la res.
set -e
cd "$(dirname "$0")/../.."
dies=(); for i in 0 1 2; do dies+=("$(date -d "$1 +$i day" +%F)"); done
falten=0
for d in "${dies[@]}"; do for p in xarxes/reels-dia/"$d"_*/; do
  [ -d "$p" ] && [ ! -f "$2/$(basename "$p").mp4" ] && falten=1
done; done
[ $falten = 0 ] && { echo "Cap reel per muntar"; exit 0; }
source xarxes/hf/eines.sh
python xarxes/hf/renderitza.py --out "$2" "${dies[@]}"
