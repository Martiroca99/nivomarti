# Salut del web: errors i lentitud dels visitants

Compta quins errors i quina lentitud troben els mòbils i ordinadors de debò, sense dades personals.

- `../comu.js`, bloc «Salut del web»: què s'envia. Per cada pàgina vista, com a molt un enviament amb tres notes (be, regular o malament) i un per error, fins a tres.
- `servidor.mjs`: un Cloudflare Worker amb una base de dades D1 a la Unió Europea. Només hi suma comptadors per dia i els esborra al cap de 30 dies.
- `publica.py`: el publica i en treu l'informe. Fa servir el mateix secret que els avisos, `CLOUDFLARE_API_TOKEN`.
- `../.github/workflows/salut.yml`: ho prova, ho publica i en treu l'informe cada dia. `revisio/guardia.py` en llegeix els avisos.
- `../.github/scripts/prova_salut_servidor.mjs` i `prova_salut_web.py`: les proves, sense Cloudflare.

No es fa amb GoatCounter perquè els esdeveniments hi sumen al total de visites que surt al peu de pàgina.

**Què no es desa:** IP, navegador, hora, idioma, text dels errors, mesures exactes ni cap identificador. Com qualsevol servidor, Cloudflare rep la IP en fer la connexió; el nostre codi no la llegeix.

**Límits.** Els errors que passen abans que es carregui `comu.js` no es veuen. A l'iPhone, la velocitat només la mesura Safari 26.2 o posterior; els errors, tots.

## Activar-ho

1. Cal el secret `CLOUDFLARE_API_TOKEN` (el mateix pas que per als avisos). Després, executar `salut.yml`: diu l'adreça.
2. En un sol canvi: posar l'adreça a `SALUT` (`comu.js`) i canviar el paràgraf de visites de la privacitat a `sobre.html` i a `i18n/`. Abans no, perquè no seria cert.

- ca: <strong>Visites, errors i velocitat.</strong> El comptador GoatCounter compta les visites de manera anònima, sense galetes i sense guardar dades personals. A més, un comptador nostre suma quantes vegades falla o va lenta cada pàgina, separant només iPhone, Android i ordinador. No desa la teva IP, cap identificador ni res del que hi fas, i els recomptes s'esborren al cap de 30 dies. És a Cloudflare, amb les dades a la Unió Europea.
- es: <strong>Visitas, errores y velocidad.</strong> El contador GoatCounter cuenta las visitas de forma anónima, sin cookies y sin guardar datos personales. Además, un contador propio suma cuántas veces falla o va lenta cada página, separando solo iPhone, Android y ordenador. No guarda tu IP, ningún identificador ni nada de lo que haces, y los recuentos se borran a los 30 días. Está en Cloudflare, con los datos en la Unión Europea.
- en: <strong>Visits, errors and speed.</strong> The GoatCounter counter counts visits anonymously, without cookies and without storing personal data. Our own counter also adds up how often each page fails or runs slowly, split only into iPhone, Android and computer. It does not store your IP address, any identifier or anything you do, and the counts are deleted after 30 days. It is hosted on Cloudflare, with the data in the European Union.

3. A Google Play Console, «Seguretat de les dades»: revisar si cal declarar «Registres d'errors» i «Diagnòstic» (recollits, no compartits, no lligats a la persona).

Per desactivar-ho: `SALUT = ''`.
