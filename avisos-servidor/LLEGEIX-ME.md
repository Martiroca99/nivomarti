# Servidor d'avisos

Envia els avisos del web als mòbils (Web Push) des d'un Cloudflare Worker propi, amb una base de dades D1 restringida a la Unió Europea.

- `servidor.mjs`: el servidor. A dalt de tot hi ha les rutes i què es desa.
- `../scripts/avisos_servidor.py`: el publica o l'actualitza, i escriu l'adreça i la clau pública a `dades/avisos-servidor.json`.
- `../.github/workflows/avisos-servidor.yml`: ho executa. Necessita el secret `CLOUDFLARE_API_TOKEN` amb els permisos Workers Scripts (edit), D1 (edit) i Account Settings (read).
- `../.github/scripts/prova_avisos_servidor.mjs`: la prova, sense Cloudflare.

**Qui el fa servir.** `avisos-web.js` llegeix `dades/avisos-servidor.json`. Amb `"actiu": false`, el web continua amb ntfy.sh; només el fan servir els aparells que han obert `cronica.html?avisos=nou`. Amb `"actiu": true`, tothom hi passa: les altes noves de seguida i les antigues quan la persona obre el web.

**Tornar enrere.** Posa `"actiu": false`: les altes noves tornen a ntfy.sh. `scripts/avisos.py` envia pels dos camins mentre `NTFY_FINS` no hagi passat.

**No esborris la base de dades** `avisos-neu`: hi ha la clau VAPID, i sense ella totes les subscripcions deixen de funcionar.
