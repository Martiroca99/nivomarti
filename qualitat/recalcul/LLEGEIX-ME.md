# Recàlcul sense Google Earth Engine

`motor.py` torna a calcular la superfície nevada d'un dia de Sentinel-2 a partir d'arxius públics, sense Earth Engine. Fa
servir els llindars i l'anàlisi per franges de `scripts/actualitza_neu.py`; la resta (lectura de les imatges, núvols, terreny,
recompte) és un altre programa. Té dos usos:

- **Comprovació setmanal** (`recalcul.yml` → `dades/recalcul.json` → `validacio.html#recalcul`): la imatge clara més recent.
- **Càlcul de reserva** (`recalcul.yml` a mà, amb «reserva»): calcula un dia si Earth Engine falla o s'acaba la quota. El
  resultat queda com a adjunt de l'execució: `reserva_<dia>.json`, amb el dia en el format d'`actual.json` i els seus
  perfils, i la carpeta `<dia>/`, amb els mapes i `mapa.json` (el bloc `mapa` d'`actual.json`). **No es publica sol.**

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

## El vel prim (24-XII-2026, regla del 25-XII)

L'SCL dona per núvol valls senceres cobertes només per un vel prim, on el terreny es veu bé: en diu cirrus (classe 10), però també
«núvol probable» (classe 8). Com que els píxels amb aspecte de neu es rescaten del núvol i els de sense neu no, a les valls només
quedava a la vista la neu i l'estimació s'inflava. El 24-XII-2026, a la Catalunya Nord, l'SCL tapava el 18 % del terreny dins de la
imatge i la imatge real no hi ensenyava cap núvol, tret de l'extrem nord-oest.

Regla (`motor.es_nuvol`): és núvol si l'SCL ho diu (classes 8, 9 i 10) i, a més, el píxel és clar com un núvol (B03 de 0,18 o més).
Si és fosc, el que es veu és el terreny. La primera correcció (24-XII) només mirava la classe 10 i els seus voltants, i no n'hi havia prou.

Provada a Andorra en 58 dies amb vel o núvols, del 2018 ençà, només amb el terreny on la imatge clara d'abans i la de després
coincideixen. L'error és el de tot el càlcul (el que es veu més l'estimació per franges), en punts del % nevat:

| Dies | Regla | Terreny vist | Biaix | Error mitjà | Error del 90 % dels dies |
|---|---|---|---|---|---|
| Es veu la meitat o més (46) | 24-XII | 79 % | +2,6 | 4,7 | 10,8 |
| | **ara** | 85 % | +1,4 | 4,0 | 8,8 |
| Es veu menys de la meitat (12; no es publiquen) | 24-XII | 29 % | +7,4 | 13,1 | 36,5 |
| | **ara** | 38 % | +4,9 | 11,9 | 35,9 |

Del terreny que ara es dona per vist i abans no, el 2,5 % surt mal classificat (gairebé tot, neu que no es veu sota el vel). Amb un
tall de 0,20 l'error total és semblant (3,7), però aquest percentatge puja al 3,3 %. Mirar el terreny més fosc de cada bloc de 500 m, en
lloc de cada píxel, no hi guanya res. L'error inclou el que la neu canvia de debò entre les imatges clares.

| Dia | Regió | 24-XII | Ara |
|---|---|---|---|
| 24-XII-2026 | Catalunya Nord i Arieja | 2.002 km² (54,9 %), cota 1.559 m | 1.960 km² (53,8 %), cota 1.576 m |
| 24-XII-2026 | Andorra | 349 km² (74,7 %), cota 1.705 m | 347 km² (74,2 %), cota 1.725 m |
| 15-XII-2026 | Aragó | 602 km² (22,8 %) | 602 km² (22,8 %) |

Límits: sota el vel, el terreny clar que no és neu del tot (clapes, bosc nevat, roca clara) encara es dona per núvol; el 24-XII
és gairebé tot bosc nevat. Donar-lo per vist s'equivocaria entre el 16 i el 25 % de les vegades. També s'hi perd una part de la poca neu que
hi ha dins del bosc i a l'ombra.

### Hiverns passats (25-XII-2026)

Tots els dies d'Andorra i de la Catalunya Nord i l'Arieja (des del 2016-17), i de l'Aragó (des del 2017-18, amb la vall d'Astún a dins), estan calculats amb aquesta regla:

| Regió | Dies publicats | Canvi mitjà del % nevat | Dies que canvien més d'1 punt | Canvi més gran |
|---|---|---|---|---|
| Andorra | 447 -> 480 | -0,5 | 52 | -10,4 (10-II-2019) |
| Aragó | 217 -> 237 | -0,4 | 14 | -19,6 (21-XII-2021) |
| Catalunya Nord i Arieja | 322 -> 370 | -0,5 | 41 | -6,8 (7-IV-2021) |

No se'n perd cap. Els dies que canvien més d'1 punt ara s'assemblen més als del costat: la diferència amb la mitjana del dia d'abans i el
de després (a 11 dies com a molt) baixa de 8,3 a 7,6 punts a Andorra i de 12,2 a 8,5 a l'Aragó. A la Catalunya Nord i l'Arieja gairebé no canvia, però el terreny vist passa de mitjana del 74 % al 78 %. El 21-XII-2021, per exemple, passa del
84,5 % al 64,9 %, entre un 70,0 % i un 61,4 %.

La regió de Luchon a Navarra (25-XII-2026) ja s'ha calculat tota amb aquesta regla, des del 2017-18, només amb l'òrbita R051.

En refer dies passats d'Andorra cal tornar a passar `scripts/gruix_vist.py`: `dades/gruix/vist/` surt dels seus mapes setmanals.

## Els núvols de glaç (26-XII-2026)

Un núvol gruixut de glaç té el mateix aspecte que la neu a totes les bandes que es fan servir: blanc, i fosc a l'infraroig. L'SCL sovint el
dona per neu, i el dia sortia gairebé tot nevat: el 22-V-2023, Andorra sortia amb el 99,8 % del terreny nevat, entre un 29,3 % i un 5,3 %.

Regla (`motor.nuvol_de_glac`): es mira el bosc dens (tot de bosc fins a 2 píxels al voltant), que és fosc fins i tot just després d'una nevada
perquè les capçades tapen la neu del terra. Si la mediana del vermell (B04) del bosc dens que es dona per vist passa de 0,25, el dia és un
núvol i no es publica. Amb menys del 45 % del bosc dens a la vista no es jutja: llavors només en queda el tros amb vel.

| Regió | Dies publicats | Dies fora | Mediana dels dies fora | Mediana més alta dels que es queden |
|---|---|---|---|---|
| Andorra | 480 -> 466 | 14 | 0,28-0,74 | 0,23 (26-I-2026, nevada) |
| Aragó | 237 -> 232 | 5 | 0,34-0,68 | 0,16 (8-II-2025, nevada) |
| Catalunya Nord i Arieja | 370 -> 369 | 1 | 0,51 | 0,21 (15-I-2021, amb vel) |
| Luchon a Navarra | 204 -> 202 | 2 | 0,44-0,54 | 0,16 (25-I-2023, amb vel) |

Primer es van mirar tots els dies amb la imatge L2A a 160 m (a la Catalunya Nord i a Luchon-Navarra, bona part només si passaven del 40 % nevat),
i els de mediana més alta, amb la imatge L1C a 20 m, que és la que fa servir la regla.

Cada dia tret s'ha mirat també en color natural. La llista és a `nuvols_de_glac.json`, i `calcula_dia` també en fa cas: el 31-I-2019 a l'Aragó
només es veia el 31 % del bosc dens, la regla no el jutja, i s'ha tret a mà. `prova_nuvol_glac.py` vigila que cap no torni a la sèrie. Els
dies del costat, recalculats amb la regla nova, donen exactament la mateixa xifra que abans.

Límit: un núvol de glaç que només tapa un tros del bosc no fa descartar el dia, i aquell tros encara pot comptar com a neu (Andorra, 21-I-2019
i 27-I-2021; Aragó, 26-IV-2019).

## On la imatge no arriba

Cap òrbita no veu sencera la Catalunya Nord i l'Arieja. A la capa del mapa, el terreny on la passada no arriba porta un color propi
(`mapes.FORA`) i `mapa.fora_color` ho diu a les pàgines. A la pantalla no es pinta, com tampoc els núvols: s'hi veu l'ortofoto, i es diu en
paraules al costat de la data i en tocar un punt. El valor desat és expressament dels que les pàgines desades als mòbils llegeixen com a
«no es veu»: un gris el llegirien com a terreny sense neu.

## Mapes de la reserva

`mapes.py` escriu els mateixos fitxers que `mapes_neu` del web (noms, mides, colors i límits) amb els mateixos píxels que la
xifra. Comparats amb els publicats del 15-XII-2026 (dia clar), a la capa de neu a resolució completa: el 98,6 % dels píxels
pintats tenen la mateixa classe, i la superfície pintada de neu difereix d'un 0,2 %. A la vista general (3.000 px) coincideixen menys als
marges de la neu, perquè Earth Engine hi calcula la neu amb la imatge ja reduïda i aquí es redueix el mapa de 20 m.

## Posar un dia de reserva al web

Només amb el sí d'en Martí per a aquell dia concret. Cap robot ho fa tot sol.

1. Calcular-lo sense publicar-lo: `recalcul.yml` amb «reserva». Ensenyar-li les xifres i els mapes.
2. Si diu que sí: `reserva.yml` amb el dia. El web el mostra amb l'etiqueta «Càlcul de reserva» al costat de la data, sense cap avís.
3. Per treure'l abans d'hora: `reserva.yml` amb el dia buit.

El dia només es desa a `dades/actual.json` (`origen: "reserva"`) i als mapes, mai a `serie.json` ni a `perfils.json`: per això
no pot entrar a rècords, rànquings, mitjanes, gràfics de temporada, crònica ni CSV, i no porta «% de l'habitual» ni posició.
No es fan ni tuits ni publicacions automàtiques d'Instagram. No s'accepta un dia amb menys del 50 % visible ni un que el càlcul habitual ja tingui.

Quan Earth Engine torna i resol aquell dia, `actualitza.yml` treu la reserva i posa el càlcul habitual. Si Earth Engine
encara falla, la reserva es queda. `prova_publica.py` ho comprova en un repositori inventat.

## Límits

- Els contorns de zona dels mapes estàtics surten de `dades/zones.geojson`, una mica més simplificats que els d'Earth Engine.
- No fa la postal del dia. Les versions en blanc i el fons de la portada els fan els scripts de sempre a partir de les capes.
- Les imatges arriben als arxius públics unes 3 hores després del pas del satèl·lit (vist a cinc passades del desembre de 2026).
- L'ESA de vegades reparteix una passada en dues carpetes SAFE de la mateixa versió i cadascuna només té un tros de la imatge.
  `motor.primera_versio` les agafa totes. Fins al 22-XII-2026 només se'n llegia una: a Andorra afectava una xifra (5-IV-2023,
  132 km² en lloc de 111) i havia fet descartar deu dies.
- Falten alguns dies antics a l'arxiu L2A (p. ex. el 22-III-2018): aquells no es poden comparar.
- Si canvia un llindar del web, el recàlcul el fa servir tot sol i els dies ja comparats es van refent (tres per setmana).
