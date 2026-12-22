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
| Núvols | Cloud Score+ | SCL: classes 8, 9 i 10 | SCL: classes 8, 9 i 10 |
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
- Falten alguns dies antics a l'arxiu L2A (p. ex. el 22-III-2018): aquells no es poden comparar.
- Si canvia un llindar del web, el recàlcul el fa servir tot sol i els dies ja comparats es van refent (tres per setmana).
