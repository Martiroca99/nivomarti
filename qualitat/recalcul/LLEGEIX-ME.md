# Recàlcul sense Google Earth Engine

`motor.py` torna a calcular la superfície nevada d'un dia de Sentinel-2 a partir d'arxius públics, sense Earth Engine. Fa
servir els llindars i l'anàlisi per franges de `scripts/actualitza_neu.py`; la resta (lectura de les imatges, núvols, terreny,
recompte) és un altre programa. Té dos usos:

- **Comprovació setmanal** (`recalcul.yml` → `dades/recalcul.json` → `validacio.html#recalcul`): la imatge clara més recent.
- **Càlcul de reserva** (`recalcul.yml` a mà, amb «reserva»): calcula un dia si Earth Engine falla o s'acaba la quota. El
  resultat queda com a adjunt de l'execució: `reserva_<dia>.json`, amb el format de `serie.json` i `perfils.json`, i la
  carpeta `<dia>/`, amb els mapes i `mapa.json` (el bloc `mapa` d'`actual.json`). **No es publica sol.**

| | Web | `l1c` (reserva) | `l2a` (via independent) |
|---|---|---|---|
| Imatge | Sentinel-2 L1C | la mateixa, de Google Cloud Storage | L2A, d'AWS (Element 84) |
| Núvols | Cloud Score+ | SCL: classes 8 i 9, i la 10 si té núvols al voltant | la mateixa |
| Terreny | ICGC 5 m | Copernicus DEM 30 m | Copernicus DEM 30 m |

La capa de bosc (WorldCover 2021), la d'aigua (JRC) i les zones són les mateixes a tot arreu.

## Què es va mesurar el 22-XII-2026

Punts de % nevat de diferència amb la xifra publicada, a tota l'àrea:

- **`l1c`, sense cap filtre de núvols, el 22-XI-2025** (dia del tot clar): 0,0 punts, i com a màxim 0,1 en una zona. El càlcul
  és el mateix; tota la diferència que queda ve del filtre de núvols.
- **`l1c`, 13 dies clars** (`dades/recalcul.json`): 0,4 punts de mitjana i 1,7 com a màxim; en una zona, 3,8. Els ennuvolats, a sota.
- **`l2a`, 13 dies clars**: entre −5,6 i +0,8 punts (2,1 de mitjana en valor absolut). El 93 % de la diferència entre `l1c` i
  `l2a` és dins del bosc: a terreny obert les dues imatges donen pràcticament la mateixa neu. Per zones, la més sensible és el
  vessant nord del Cadí-Moixeró, amb bosc i ombra: fins a 20 punts (16-XII-2021). No se sap quina de les dues s'acosta més a la realitat dins del bosc: no hi ha prou estacions.

| Dia ennuvolat | Visible | Web | `l1c` | Diferència | Zona més diferent |
|---|---|---|---|---|---|
| 2023-03-06 | 86 % | 38,4 % | 38,5 % | +0,1 | 0,8 |
| 2024-03-20 | 70 % | 24,0 % | 25,2 % | +1,2 | 1,2 |
| 2025-02-08 | 53 % | 94,3 % | 94,1 % | −0,2 | 0,1 |
| 2025-12-10 | 65 % | 18,6 % | 18,3 % | −0,3 | 0,5 |
| 2026-01-29 | 70 % | 73,6 % | 74,1 % | +0,5 | 6,3 |
| 2026-03-10 | 60 % | 46,4 % | 46,3 % | −0,1 | 1,2 |
| 2026-11-30 | 93 % | 23,6 % | 23,3 % | −0,3 | 0,6 |
| 2026-12-05 | 73 % | 13,3 % | 13,4 % | +0,1 | 1,4 |

(Zones amb menys del 50 % tapat.) Altres filtres provats: només les classes 8 i 9, 9 i 10, o 9; i s2cloudless (en un sol dia).
Cap no millora de manera clara tots els dies, i s'ha deixat el conjunt habitual en lloc d'ajustar-lo a aquests onze dies.

Prova a GitHub Actions el mateix dia: dos dies recalculats en 3,5 minuts, amb les mateixes xifres que en un altre ordinador.

La taula és d'abans del 24-XII-2026, quan la classe 10 sempre comptava com a núvol.

## El vel prim (24-XII-2026)

La classe 10 de l'SCL (cirrus) és un vel prim: el terreny s'hi veu a sota. A les imatges d'Andorra, l'SCL només la marca per sota
de 1.500 m, encara que la banda de cirrus (B10) hi sigui igual o més alta als cims. El 24-XII-2026 tapava el 74 % del terreny entre 1.400 i
1.500 m i el 0 % entre 1.500 i 1.600 m. Com que els píxels amb aspecte de neu es rescaten del núvol i els de sense neu no, a les
valls només quedava a la vista la neu, i l'estimació s'inflava: 365 km² en lloc de 349.

Regla (`motor.es_nuvol`): la classe 10 només compta com a núvol si, en un quadrat d'uns 5 km al voltant, el 30 % o més del terreny
que no és cirrus és núvol de debò (classes 8 i 9). Provada a Andorra en 30 dies del 2018 al 2023, en blocs de 600 m i només amb el
terreny on la imatge clara d'abans i la de després (12 dies o menys) coincideixen:

| Terreny | Blocs | S'hi reconeix el terreny | Encert de neu | Neu falsa |
|---|---|---|---|---|
| Vel que ara es dona per vist | 2.447 | 98 % | 99,8 % | 0,0 % |
| Vel que es continua tapant | 885 | 73 % | 94,7 % | 5,1 % |
| Núvol (classes 8 i 9), sense canvis | 8.729 | 47 % | 78,4 % | 9,1 % |
| Terreny clar per sota de 1.500 m, per comparar | 728 | 94 % | 99,3 % | 0,6 % |

«S'hi reconeix»: la correlació de B08 amb les imatges clares veïnes passa de 0,8. Al Pirineu català, la part sense veure s'acosta a
la de Cloud Score+: el 10-IV-2022, 0,3 % al web, 14,0 % abans i 0,3 % ara; el 25-III-2026, 0,4 %, 3,4 % i 0,5 %.

Límits: sota el vel es perd bona part de la poca neu que hi ha dins del bosc i a l'ombra (era el 0,3 % del terreny provat). La classe 8
també marca com a núvol algun bosc nevat amb vel (el 24-XII-2026, uns 9 km²), però sota aquesta classe la neu surt massa sovint
malament per donar-la per vista.

## Mapes de la reserva

`mapes.py` escriu els mateixos fitxers que `mapes_neu` del web (noms, mides, colors i límits) amb els mateixos píxels que la
xifra. Comparats amb els publicats del 15-XII-2026 (dia clar), a la capa de neu a resolució completa: el 98,6 % dels píxels
pintats tenen la mateixa classe, i la superfície pintada de neu difereix d'un 0,2 %. A la vista general (3.000 px) coincideixen menys als
marges de la neu, perquè Earth Engine hi calcula la neu amb la imatge ja reduïda i aquí es redueix el mapa de 20 m.

## Límits

- Els contorns de zona dels mapes estàtics surten de `dades/zones.geojson`, una mica més simplificats que els d'Earth Engine.
- No fa la postal del dia. Les versions en blanc i el fons de la portada els fan els scripts de sempre a partir de les capes.
- Les imatges arriben als arxius públics unes 3 hores després del pas del satèl·lit (vist a cinc passades del desembre de 2026).
- L'ESA de vegades reparteix una passada en dues carpetes SAFE de la mateixa versió i cadascuna només té un tros de la imatge.
  `motor.primera_versio` les agafa totes. Fins al 22-XII-2026 només se'n llegia una: a Andorra afectava una xifra (5-IV-2023,
  132 km² en lloc de 111) i havia fet descartar deu dies.
- Falten alguns dies antics a l'arxiu L2A (p. ex. el 22-III-2018): aquells no es poden comparar.
- Si canvia un llindar del web, el recàlcul el fa servir tot sol i els dies ja comparats es van refent (tres per setmana).
