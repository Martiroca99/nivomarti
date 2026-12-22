#!/usr/bin/env bash
# Abans de treure xifres fora del web (X, Instagram): les dades de main han de passar la prova de publicació
# (revisio.py --local). Mentre un altre robot acaba d'escriure poden no quadrar: s'espera fins a 10 minuts.
for i in $(seq 1 11); do
  git fetch -q --depth=1 origin main && git reset -q --hard origin/main
  python3 revisio/revisio.py --local && exit 0
  if [ "$i" -lt 11 ]; then echo "Les dades encara no quadren: espero 60 s"; sleep 60; fi
done
echo "::error::Les dades no passen la prova: no es publica res"
exit 1
