# Servidor d'avisos

Envia els avisos del web als mòbils (Web Push) des d'un Cloudflare Worker propi, amb una base de dades D1 restringida a la Unió Europea.

- `servidor.mjs`: el servidor. A dalt de tot hi ha les rutes i què es desa.
- `../scripts/avisos_servidor.py`: el publica o l'actualitza, i escriu l'adreça i la clau pública a `dades/avisos-servidor.json`.
- `../.github/workflows/avisos-servidor.yml`: ho executa. Necessita el secret `CLOUDFLARE_API_TOKEN` amb els permisos Workers Scripts (edit), D1 (edit) i Account Settings (read).
- `../.github/scripts/prova_avisos_servidor.mjs`: la prova, sense Cloudflare.

**Qui el fa servir.** `avisos-web.js` llegeix `dades/avisos-servidor.json`. El fitxer ha d'existir sempre, encara que només digui `"actiu": false`: si falta, la crònica dona un 404. Amb `"actiu": false`, el web continua amb ntfy.sh; només el fan servir els aparells que han obert `cronica.html?avisos=nou`. Amb `"actiu": true`, tothom hi passa: les altes noves de seguida i les antigues quan la persona obre el web.

**Tornar enrere.** Posa `"actiu": false`: les altes noves tornen a ntfy.sh. `scripts/avisos.py` envia pels dos camins mentre `NTFY_FINS` no hagi passat.

**No esborris la base de dades** `avisos-neu`: hi ha la clau VAPID, i sense ella totes les subscripcions deixen de funcionar.

**Quan s'activi**, en el mateix canvi que posa `"actiu": true` cal actualitzar el paràgraf de privacitat (`sobre.html` i les traduccions a `i18n/`). Abans no, perquè encara no seria cert:

- ca: <strong>Avisos al mòbil.</strong> Si actives «Avisa'm al mòbil», es guarda l'adreça d'enviament que el navegador dona al teu aparell i els avisos que has triat, sense nom, correu ni ubicació. Ho desa el nostre servidor d'avisos, allotjat a Cloudflare amb les dades a la Unió Europea, i s'esborra quan els desactives. Mentre dura el canvi, una part dels avisos encara passa pel servei ntfy.sh.
- es: <strong>Avisos en el móvil.</strong> Si activas «Avísame en el móvil», se guarda la dirección de envío que el navegador da a tu dispositivo y los avisos que has elegido, sin nombre, correo ni ubicación. Lo guarda nuestro servidor de avisos, alojado en Cloudflare con los datos en la Unión Europea, y se borra cuando los desactivas. Mientras dura el cambio, una parte de los avisos todavía pasa por el servicio ntfy.sh.
- en: <strong>Phone alerts.</strong> If you turn on “Alert me on my phone”, we store the delivery address your browser gives your device and the alerts you chose, with no name, email or location. Our alert server keeps them, hosted on Cloudflare with the data in the European Union, and deletes them when you turn alerts off. During the changeover, some alerts still go through the ntfy.sh service.
