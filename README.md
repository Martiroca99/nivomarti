# La neu en xifres

Snow-covered area, snow line and snow by aspect in the Catalan Pyrenees, updated every day from
Sentinel-2 images: **https://laneuenxifres.cat/** (Catalan, [Spanish](https://laneuenxifres.cat/es/),
[English](https://laneuenxifres.cat/en/)).

*Superfície nevada, cota de neu i neu per orientació al Pirineu de Catalunya, actualitzades cada dia
amb les imatges Sentinel-2.*

## Data

All figures on the website come from files in `dades/`, regenerated automatically
(daily, or weekly for the climate series). They have stable URLs.

| What | CSV (stable URL) | JSON |
|---|---|---|
| Sentinel-2 snow cover and snow line by zone and aspect, every image since 2017 | [`dades/csv/en/neu_sentinel2_zones.csv`](https://laneuenxifres.cat/dades/csv/en/neu_sentinel2_zones.csv) | [`dades/serie.json`](https://laneuenxifres.cat/dades/serie.json) |
| Season indicators since 2000 (MODIS, ERA5-Land, XEMA) | [`dades/csv/en/indicadors_temporada.csv`](https://laneuenxifres.cat/dades/csv/en/indicadors_temporada.csv) | [`dades/clima/resum.json`](https://laneuenxifres.cat/dades/clima/resum.json) |
| Daily snow by zone, one file per season since 2000 | `dades/csv/en/neu_diaria_temporada_YYYY.csv` | `dades/clima/temporada_YYYY.json` |
| Snow water equivalent by basin, weekly (BETA) | [`dades/csv/en/aigua_neu_conques.csv`](https://laneuenxifres.cat/dades/csv/en/aigua_neu_conques.csv) | `dades/swe_alta/temporada_YYYY.json` |
| Validation pairs satellite vs XEMA station | [`dades/validacio_parelles.csv`](https://laneuenxifres.cat/dades/validacio_parelles.csv) | [`dades/validacio.json`](https://laneuenxifres.cat/dades/validacio.json) |

- The CSV files exist in `ca/`, `es/` and `en/`: the data rows are identical, only the `#` header
  lines (source, method version, zone areas, citation, licence, meaning of every column and flag)
  are translated. The list of files is in [`dades/csv/index.json`](https://laneuenxifres.cat/dades/csv/index.json).
- Column names and zone names are in Catalan; `zona_id` gives a short ASCII id per zone.
- `qualitat` (A/B/C) says how much of the zone was seen cloud-free; `cota_flag` says why a snow line
  is empty (`no_arriba_50` = little snow, `sota_1000` = a lot of snow, below the analysis range…).
- Field meanings for the JSON files: https://laneuenxifres.cat/en/com-funciona.html#descarrega

```python
import pandas as pd
url = "https://laneuenxifres.cat/dades/csv/en/neu_sentinel2_zones.csv"
df = pd.read_csv(url, comment="#")
```

## Method

Method version **2.0** ([technical note, PDF, in Catalan](https://laneuenxifres.cat/docs/nota-tecnica-metode.pdf)).
The published Sentinel-2 series still uses the general NDSI threshold 0.5 (identifier `2.0-ndsi0.5`
in the data files); the recomputation with 0.4 will be version 2.1.
Validation against XEMA snow-depth stations: https://laneuenxifres.cat/en/validacio.html

## How to cite

Roca Camps, M. (2026). *La neu en xifres: superfície nevada del Pirineu de Catalunya* [Snow in Numbers:
snow cover of the Catalan Pyrenees] (method v2.0) [website and dataset]. https://laneuenxifres.cat/

See also [`CITATION.cff`](CITATION.cff). Please cite the original data sources too
(Copernicus, NASA, USGS, ECMWF, Meteocat, ICGC, Météo-France, OpenStreetMap…): exact wording per source in
[`i18n/credits.json`](i18n/credits.json) and at https://laneuenxifres.cat/en/com-funciona.html#dades

## Licence

Data, maps and charts: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Source data
keep their own licences. Details in [`LICENSE`](LICENSE).

## Repository

Static website served by GitHub Pages. `scripts/` holds the processing (Google Earth Engine for the
satellite steps, plain Python for the rest), `.github/workflows/` the scheduled jobs, and `es/` and
`en/` are generated from the Catalan pages by `scripts/idiomes.py`.
