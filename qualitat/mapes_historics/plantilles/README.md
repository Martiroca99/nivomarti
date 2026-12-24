{{AVIS}}# Snow cover maps of the Catalan Pyrenees at 20 m from clear-sky Sentinel-2 images ({{ANY0}}–{{ANY1}})

Version {{VERSIO}} · {{N}} maps, {{PRIMER}} to {{ULTIM}} · Martí Roca Camps, La neu en xifres (https://laneuenxifres.cat/) · CC BY 4.0

## What it contains

One snow / no snow map for each clear Sentinel-2 day from November to May. The maps cover the seven nivoclimatic zones that the
Institut Cartogràfic i Geològic de Catalunya (ICGC) uses in its avalanche bulletin.

| File | Content |
|---|---|
| `snow_maps_YYYY-YY.zip` | The maps of one season, one GeoTIFF per day: `pyrenees_snow_s2_YYYY-MM-DD.tif` |
| `static_layers.tif` | Same grid. Band 1: zone (1–7, 0 = outside). Band 2: 1 = pixel counted in the areas of the tables. Band 3: 1 = forest. Band 4: 1 = permanent water |
| `maps.csv` | One row per map: satellite, time, orbit, source products, snow-covered area and part not observed |
| `zones.csv` | The same areas for each zone |
| `SHA256SUMS.txt` | Checksums |

### Pixel values

| Value | Meaning |
|---|---|
| 0 | No snow |
| 1 | Snow |
| 2 | Not observed: cloud, or no image. It does not mean "no snow" |
| 255 | Outside the study area (no data) |

Cloud Optimized GeoTIFF, 8 bits, 20 m pixels aligned with the Sentinel-2 grid, WGS 84 / UTM zone 31N (EPSG:32631). Each file
carries its own metadata: source products, thresholds, licence and limitations.

### Zones

1 Aran – Franja Nord de la Pallaresa (`aran`) · 2 Ribagorçana – Vall Fosca (`ribagorcana`) · 3 Pallaresa (`pallaresa`) ·
4 Perafita – Puigpedrós (`perafita`) · 5 Vessant Nord del Cadí – Moixeró (`cadi`) · 6 Ter – Freser (`ter`) · 7 Prepirineu (`prepirineu`)

### Columns that need an explanation

- `area_km2`, `snow_km2`: only pixels inside the zones and between 1,000 and 3,200 m (band 2 of `static_layers.tif`),
  {{AREA}} km² in total. The maps themselves also cover the lower ground inside the zones. `snow_km2` is snow actually seen: nothing is added for the part under cloud.
- `not_observed_percent`, `not_observed_km2`: part of that area with value 2.
- `snow_from_cloud_flag_percent`, `snow_from_cloud_flag_km2`: snow in pixels that the Sentinel-2 scene classification had marked as
  cloud and that the cloud rescue rule below recovered. It can be bright snow or an icy cloud taken for snow. Check the image when this value is high.
- `website_snow_km2`: figure published at laneuenxifres.cat for that day. It uses the same snow rule with another cloud mask and
  terrain model, and it does estimate the part under cloud.

## Method

Input: Sentinel-2 Level-1C (top-of-atmosphere reflectance), bands B03, B04, B08 and B11. The 10 m bands are averaged to 20 m.
NDSI = (B03 − B11) / (B03 + B11). A pixel is snow when any of these conditions is true (reflectance from 0 to 1):

1. NDSI ≥ {{ndsi_open_min}} ({{ndsi_forest_min}} in forest) and B08 > {{b08_min}}
2. Snow mixed with rock or soil: NDSI ≥ {{mixed.ndsi_min}} and B04 > {{mixed.b04_min}}
3. Shade, outside permanent water: NDSI ≥ {{shade.ndsi_min}}, B08 > {{shade.b08_min}} and B03 > {{shade.b03_min}}
4. Deep shade, outside permanent water: NDSI ≥ {{deep_shade.ndsi_min}}, B11 ≤ {{deep_shade.b11_max}} and B03 ≥ {{deep_shade.b03_min}}

Cloud: classes {{NUVOLS}} of the scene classification (SCL) of the Level-2A product. Pixels with NDSI ≥ {{cloud_rescue.ndsi_min}}, B03 > {{cloud_rescue.b03_min}} and
B11 < {{cloud_rescue.b11_max}} are kept as snow even if the SCL calls them cloud. When two satellites pass on the same day, the later clear
observation is used. Rule version {{MASCARA}}. The method is explained at https://laneuenxifres.cat/com-funciona.html

Selection of days: at least 90 % of the area visible and no more than 10 % without data in the processing of the website, which uses
the Cloud Score+ mask. With the SCL mask used here the part not observed can be larger; it is given for each map.

## How good it is

- The same snow rule, in the processing of the website, agrees with {{ESTACIONS}} automatic snow-depth stations on {{EXACTITUD}} % of
  {{PARELLES}} station-days (Cohen's kappa {{KAPPA}}; a station has snow when it measures 2 cm or more). These are points, mostly on open ground,
  and the test uses the pixels of the website, not these files. Details by altitude and month: https://laneuenxifres.cat/validacio.html
- Compared with the figure published for the same day, the snow-covered area of these maps differs by {{DIF_MITJANA}} percentage points on average and
  {{DIF_MAXIMA}} at most, over the whole area.

## Limitations

- Under dense forest the satellite does not see the ground: snow is underestimated there.
- In deep winter shade, above all on the north side of Cadí – Moixeró, snow can be missed or false.
- Thin cloud and icy cloud can be taken for snow.
- Patchy snow that covers a small part of a 20 m pixel counts as no snow.
- The series only has clear days, so it is not a regular sampling of the winter. A mean of these maps is not a mean of the season.
- On two days of autumn 2024 (15 November and 15 December) the public archive lacks Level-1C images of Sentinel-2C, and only Sentinel-2A is used in the tiles where they are missing.
- These maps show snow presence, not snow depth. They must not be used to decide whether a route is safe or to assess avalanche
  danger: see the official bulletin at https://bpa.icgc.cat/

## Sources and licence

Maps and tables: Creative Commons Attribution 4.0 International (CC BY 4.0). To cite them, use the citation and DOI shown on the Zenodo page.

- Contains modified Copernicus Sentinel data {{ANY0}}–{{ANY1}} (Sentinel-2 Level-1C and Level-2A scene classification).
- Nivoclimatic zones: Institut Cartogràfic i Geològic de Catalunya (ICGC).
- Forest: ESA WorldCover 10 m 2021 v200 (Zanaga et al., 2022), https://doi.org/10.5281/zenodo.7254221, CC BY 4.0.
- Permanent water: Global Surface Water, EC JRC/Google (Pekel et al., 2016), https://doi.org/10.1038/nature20584
- Altitude range: Copernicus DEM GLO-30, © DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018, provided under COPERNICUS by the European Union and ESA; all rights reserved.

## Resum en català

{{N}} mapes de neu dels dies clars de Sentinel-2, del {{PRIMER}} al {{ULTIM}}, a 20 m, de les set zones nivoclimàtiques del Pirineu
català. Valors: 0, sense neu; 1, neu; 2, no vist (núvol o sense imatge; no vol dir que no n'hi hagi); 255, fora de l'àrea. Les superfícies
de les taules compten entre 1.000 i 3.200 m. Dins del bosc dens hi pot faltar neu, i a l'ombra profunda n'hi pot faltar o sobrar. No
diuen el gruix ni serveixen per valorar el perill d'allaus: consulteu el butlletí de l'ICGC. Llicència CC BY 4.0.
