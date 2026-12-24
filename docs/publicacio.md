# Com es publica el web

El web (laneuenxifres.cat) surt de la branca **`publicat`**. Ningú no hi escriu a mà: ho fa el workflow
[`publica.yml`](../.github/workflows/publica.yml), i només amb commits de `main` que han passat les proves.

1. Una persona o un robot desa un canvi a `main`, com sempre.
2. `publica.yml` prova aquell commit:
   - **dades**: `revisio/revisio.py --local` (fitxers sencers, valors dins de rang, les mateixes xifres a tot arreu,
     cap dia ni lloc perdut respecte del que hi ha publicat);
   - **codi**: `versions.yml` (versions `?v=`, CSS, sintaxi, sèries partides, enllaços interns);
   - **pàgines**: `fum.yml` (totes les pàgines al mòbil en ca/es/en sense errors, i el perill d'allaus).
3. Si tot passa, `publicat` avança fins a aquell commit i GitHub Pages el publica. Triga uns 6 minuts en total.
4. Si alguna prova falla, `publicat` no es mou: el web continua ensenyant l'última versió bona. S'obre una issue
   «Publicació del web aturada», que es tanca sola quan es torna a publicar.

Abans de proposar un canvi: [què s'ha de mirar](abans-de-publicar.md).

L'edat de les dades no atura la publicació (al web ja s'indica); la vigila la revisió diària.

## Proves que miren i no aturen

A cada proposta de canvi, a més, hi ha dues proves informatives, i una altra cada setmana. El resultat és a la pestanya «Checks» de la proposta:

- **Abans i després** (`compara.yml`): fa la mateixa captura de totes les pàgines, al mòbil i a l'ordinador, amb el web d'abans i
  el d'ara, i ensenya només les zones que han canviat. El mapa 3D i els mapes de fons no hi surten.
  També es pot fer a mà: `python3 .github/scripts/compara_captures.py` (compara la carpeta de treball amb `origin/main`).
- **Android simulat** (`mobils.yml`), a cada proposta, i **iPhone simulat** (`mobils-iphone.yml`), cada dimarts i quan es demana:
  el Chrome i el Safari de cada sistema. Troben errors de codi i de disseny propis d'aquells navegadors; no diuen res de la
  velocitat, la memòria ni la pantalla d'un mòbil físic.

## Després de publicar

`prova-viu.yml` obre laneuenxifres.cat amb el navegador que va desar la prova anterior, com un mòbil que ja hi havia entrat, i
comprova que rebi sencera la versió nova. També hi entra com algú nou a qui un fitxer arriba tard. Si falla dos cops seguits,
obre la issue «El web publicat té un error», que es tanca sola quan torna a anar bé.

## Posar una proposta al dia amb `main`

Quan una altra proposta es publica abans, la teva xoca en 100 o 200 fitxers, gairebé tots generats. No els resolguis a mà:

```
python3 scripts/fusiona.py
git push origin HEAD
```

L'script porta `main` a la branca, torna a generar `es/`, `en/` i la resta, tria els números `?v=` i ho comprova. Només demana
ajuda si dues persones han canviat el mateix de debò. Si no s'hi ha tocat res a mà, les dues proves que només miren (Android i
abans i després) no es repeteixen; les que aturen la publicació, sempre.

GitHub deixa córrer 20 màquines alhora per a tot el repositori, i cada `push` a una proposta n'ocupa fins a 7. Val més
pujar un sol cop, amb tot a punt, que anar pujant commits petits.

## Tornar a la versió anterior

Si s'ha publicat una cosa que no està bé:

1. Obre [«Torna a la versió anterior»](https://github.com/martiroca99/nivomarti/actions/workflows/torna-enrere.yml),
   prem **Run workflow** i, al requadre que surt, el botó verd **Run workflow**. No cal omplir res.
2. En un parell de minuts el web torna a ser el d'abans de l'últim canvi. Queda **en pausa**: no surt res de nou, tampoc
   la neu de cada dia, i s'obre l'avís «Web tornat enrere».
3. Quan l'error estigui arreglat, **tanca aquell avís**. El web passa les proves i es torna a posar al dia sol.

Si encara no n'hi ha prou, torna-ho a prémer: cada cop va una versió més enrere. Al desplegable també es pot triar:

- **automatic**: abans de l'últim canvi fet per una persona, si és de fa menys de dos dies; si no, la publicació anterior;
- **anterior**: la publicació d'abans, encara que només canviés les dades;
- **ahir**: el web tal com es veia fa 24 hores;
- **torna a la normalitat**: el mateix que tancar l'avís.

La casella «Només digues-me què faria» ho explica sense tocar res. No s'esborra res: les versions noves continuen a `main`.
Ho fa `.github/scripts/torna_enrere.py`; la prova és `prova_torna_enrere.py`, amb un repositori i un GitHub de mentida.

## Casos especials

- **Un workflow nou que escriu a `main`** s'ha d'afegir a la llista de `publica.yml` (ho comprova `prova_robots.py`).
- **Un recàlcul que treu dies o llocs a propòsit**: llançar `publica.yml` a mà amb «accepta_perdues».
- **Tornar a publicar directament des de `main`** (emergència): Settings › Pages › Branch: `main`.
