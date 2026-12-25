#!/usr/bin/env bash
# automatic.sh <dia> <carpeta> [--prova]: els reels automàtics de les 18 h (automatic.py), amb les eines que els calen
set -e
cd "$(dirname "$0")/../.."
source xarxes/hf/eines.sh
python xarxes/hf/automatic.py --dia "$1" --out "$2" "${@:3}"
