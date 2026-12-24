# Mapes de neu històrics en GeoTIFF

Fa un mapa de neu a 20 m per a cada dia clar de Sentinel-2 des del novembre del 2017 i en prepara el paquet per dipositar-lo a Zenodo.
No fa servir Earth Engine: les imatges surten dels arxius públics, amb el motor de `../recalcul/`. **No puja res enlloc.**

## Quan s'ha de fer la sèrie sencera

Un DOI publicat no es pot esborrar, i Zenodo només deixa retocar els fitxers durant els primers 30 dies. Per això la sèrie es fa quan:

1. El web ja té publicat el recàlcul del gener del 2027 (`VERSIO_MASCARA` 6 a tots els dies). `--tot` s'atura si encara no hi és.
2. S'ha resolt el dubte de l'ombra profunda al Cadí-Moixeró: amb el llindar nou podria faltar-hi neu real dins del bosc.
3. S'ha repetit la revisió científica amb les xifres noves.

## Com es fa

```
python prova.py                                                              # imatges inventades, uns segons
python mapes_historics.py fes --tot --surt mapes --cau cau --part 1/3        # tres alhora: 1/3, 2/3 i 3/3
python mapes_historics.py empaqueta --surt mapes --versio 1.0
```

Cada mapa baixa uns 20 fitxers i triga cap a un minut i mig. Si s'atura, la mateixa ordre continua on era. La primera vegada, cal fer la
part 1/3 fins que hagi escrit `static_layers.tif` abans d'engegar les altres, perquè totes comparteixen les capes de `--cau`.
Amb `--dies` es fan dies solts, que surten marcats com a mostra.

`empaqueta` torna a obrir cada fitxer i s'atura si:

- la superfície del mapa no és la de la taula, o la graella o els valors no són els que toca;
- hi ha mapes fets amb llindars diferents, o el web té el dia calculat amb una altra versió de la regla;
- falta algun dia clar (se'n poden acceptar amb `--sense`);
- un mapa s'aparta més de 2,5 punts de la xifra publicada. Si s'ha mirat i és correcte, s'afegeix `"accepted": true` a la seva fitxa.

El paquet és a `mapes/paquet/`. Tot es puja a Zenodo menys `fitxa-zenodo.md`, que diu què cal posar a cada casella.

## Decisions

- **Dies**: els que el web dona per clars (90 % visible o més i 10 % sense dades com a màxim). El 24-XII-2026 n'hi ha 136 de 224.
- **Núvols**: classes 8, 9 i 10 de l'SCL, perquè Cloud Score+ només és a Earth Engine. Per això la part no vista no és igual que al web.
- **Valors**: només neu, sense neu i no vist. La neu en clapes que pinta el web no hi és: no està validada ni compta a cap xifra.
- **Sentinel-2C**: a l'arxiu públic li falten les imatges L1C del 15-XI-2024 i d'una tessel·la del 15-XII-2024. Hi queda la de Sentinel-2A.
- **Altitud**: no s'hi inclou el model del terreny, només quins píxels compten (de 1.000 a 3.200 m), per no redistribuir dades d'altri.
- **Límits de les zones**: `static_layers.tif` els porta en ràster. El web els cita com a dades de l'ICGC amb llicència CC BY 4.0; cal confirmar-ho
  amb l'ICGC abans de dipositar-ho.
- **Lliurament**: el paquet s'ha de passar sempre dins d'un zip. La carpeta de fitxers del projecte afegeix uns 6 kB als GeoTIFF solts: els
  píxels i les etiquetes no canvien, però la suma de control deixa de quadrar. Abans de pujar-lo, `sha256sum -c SHA256SUMS.txt`.
