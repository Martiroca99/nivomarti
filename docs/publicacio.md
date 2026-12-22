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

L'edat de les dades no atura la publicació (al web ja s'indica); la vigila la revisió diària.

## Casos especials

- **Un workflow nou que escriu a `main`** s'ha d'afegir a la llista de `publica.yml` (ho comprova `prova_robots.py`).
- **Un recàlcul que treu dies o llocs a propòsit**: llançar `publica.yml` a mà amb «accepta_perdues».
- **Tornar a publicar directament des de `main`** (emergència): Settings › Pages › Branch: `main`.
