# El relleu del web i tot el que en surt

Font: Copernicus DEM GLO-30, fulles N41–N43 × W002–E002 (`https://copernicus-dem-30m.s3.amazonaws.com/`). Els centres dels píxels són als
segons d'arc enters; les vores, a mig segon. `scripts/relleu_dem.py` retalla per la vora i comprova píxel a píxel que cada fulla és al seu lloc.

Fins al desembre del 2026 el retall es demanava per segons enters: tot el relleu quedava mig píxel (15 m) al nord i mig píxel (11 m) a l'est
(a l'oest del meridià 1° E) o a l'oest (a l'est del meridià), i hi faltava una columna a 1° E, que feia una ratlla de pendent fals.

## Si es torna a tocar el relleu

Cal refer tot això, en aquest ordre. Cap pas no fa servir Earth Engine.

| Ordre | Script | Què n'escriu |
|---|---|---|
| 1 | `scripts/relleu_ruta.py FULLES` (N42, E000–E002) | `dades/relleu/r_*`, `index.json` |
| 2 | `scripts/relleu_regions.py FULLES` (N42 i N43) | `dades/relleu/regions/`, `dades/relleu/oest/` |
| 3 | `scripts/relleu_nivells.py` | peces reduïdes `n*` |
| 4 | `scripts/terreny.py FULLES` (N41–N43, E000–E002; 10 min) | pendent `p_*` i hores de sol `s_*`. Després del 3: tots dos reescriuen `index.json` |
| 5 | `scripts/simulador_cota.py` | `dades/cota/hipsometria.json`, `relleu_*.webp` |
| 6 | `scripts/franges_ha.py --cau CARPETA` | `dades/cota/franges_ha.json` i el camp `ha` d'`actual.json`. Del relleu del web només en surt la part de Catalunya |
| 7 | `scripts/modis_graella.py` | `dades/modis/graella.npz` |
| 8 | `qualitat/gruix/calibra_gruix.py --relleu`, `scripts/gruix_peces.py` | `dades/gruix/relleu_*`, `peces/` i l'orientació de cada estació a `gruix_model.json`. No torna a calibrar res |
| 9 | `scripts/bosc.py` | `dades/bosc/` (el tall de 1.000 m) |
| 10 | `qualitat/gruix/fiabilitat_mapa.py FULLES` | `dades/gruix/fiable.*` |
| 11 | esborrar `dades/nevades/relleu.webp` i `scripts/nevades.py --tot` | l'ombra dels mapes de nevades |
| 12 | `scripts/rutes_traca.py`, i després `scripts/bosc.py` un altre cop | traçats de les rutes, GPX i el % de bosc de cada ruta. Compareu els traçats amb els d'abans. La làmina d'aigua (`scripts/aigua_rutes.py`) no depèn del relleu: només cal refer-la si una ruta va per un lloc nou |
| 13 | `scripts/neu_rutes.py`, `scripts/llocs_historia.py`, `scripts/persistencia.py --forca` | neu de les rutes, història i dies seguits amb neu |
| 14 | `scripts/panorama.py estatic` i `scripts/panorama.py` | vistes des del cim |
| 15 | `scripts/llocs.py` | fitxes de cims, estacions, rutes i refugis |
| 16 | el workflow `camins.yml` | peces de camins i altitud de les sortides (`GRAELLA` a `ruta-capes.js` és la mateixa graella). Si el relleu només s'ha mogut mig píxel no cal córrer: les peces serveixen igual fins que toqui refer-les |
| 17 | `qualitat/valida_productes.py` | `dades/validacio_productes.json` |

En acabat, `python3 .github/scripts/prova_relleu.py`, i puja `RELLEU` a `sw.js`: el navegador no torna a demanar el relleu que ja té.

## El relleu fi del mapa 3D

`dades/relleu/fi/` és a part: ve dels models oficials de 5 m (ICGC, IGN Espanya i IGN França), no del GLO-30, i només serveix per dibuixar la malla de
prop i la llum del mapa 3D. Cap altitud, pendent ni orientació del web en surt. El fa `scripts/relleu_fi.py CARPETA`, que diu les fonts, les correccions i
el format dels fitxers. El 29 de desembre del 2026 se n'han refet nou blocs de cap a peus (Catalunya, Aragó, Andorra, França i les vores) i surten idèntics,
octet per octet. L'endemà se'n van tornar a codificar 1.396 peces, les que feien graons on se n'ajunten dues (`referencia` a `relleu_fi.py`); les altres són
les d'abans, i refer-les totes dona el mateix terreny amb el doble de pes al repositori.

Els zooms 4 a 11 de la mateixa carpeta són el relleu llunyà: `scripts/relleu_lluny.py CARPETA`, que s'executa després. Surt del relleu fi on n'hi ha i del
Copernicus GLO-30 a la resta, i arriba fins a on es pot veure des del Pirineu. Si canvia el relleu fi, cal tornar-lo a fer.

## El que no en surt

- La neu publicada (km², %, cotes per zona): surt de les imatges amb el model del terreny ben alineat (Earth Engine i `qualitat/recalcul/`).
- El patró i els paràmetres del model de gruix v6 (`dades/gruix/patro_*`, `gruix_v6.json`): són congelats i surten directament de les fulles.
- La carena de la capçalera (`scripts/skyline.py`): el canvi hi seria de menys d'un quart de píxel.
