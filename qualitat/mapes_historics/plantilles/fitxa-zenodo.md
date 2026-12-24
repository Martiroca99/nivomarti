{{AVIS}}# Què cal posar a cada casella de Zenodo

| Casella | Text |
|---|---|
| Do you already have a DOI? | No |
| Resource type | Dataset |
| Title | Snow cover maps of the Catalan Pyrenees at 20 m from clear-sky Sentinel-2 images ({{ANY0}}–{{ANY1}}) |
| Creators | Roca Camps, Martí (i el teu ORCID, si en tens) |
| Licence | Creative Commons Attribution 4.0 International |
| Version | {{VERSIO}} |
| Languages | English, Catalan |
| Keywords | snow cover; Sentinel-2; NDSI; remote sensing; Pyrenees; Catalonia; mountain; GeoTIFF |
| Related works | «Is described by»: https://laneuenxifres.cat/com-funciona.html (URL) · «Is derived from»: 10.5281/zenodo.7254221 (DOI) |
| Visibility | Public |

## Description

{{N}} snow cover maps of the Catalan Pyrenees, one for each clear Sentinel-2 day (November to May) from {{PRIMER}} to {{ULTIM}}. Each map is a Cloud Optimized GeoTIFF with 20 m pixels (EPSG:32631) and four values: no snow, snow, not observed, and outside the area. The maps cover the seven nivoclimatic zones of the Institut Cartogràfic i Geològic de Catalunya (ICGC).

Snow is detected with the Normalized Difference Snow Index (NDSI ≥ {{ndsi_open_min}}, and {{ndsi_forest_min}} in forest) on Sentinel-2 Level-1C images, with extra rules for shade and for snow mixed with rock. Clouds come from the Level-2A scene classification. The tables give the snow-covered area between 1,000 and 3,200 m ({{AREA}} km²), by map and by zone, and the source products of each map.

The same snow rule, in the processing of the website La neu en xifres, agrees with {{ESTACIONS}} automatic snow-depth stations on {{EXACTITUD}} % of {{PARELLES}} station-days (kappa {{KAPPA}}). Snow is underestimated under dense forest, and it can be missed or false in deep shade. The maps show snow presence, not depth, and must not be used to assess avalanche danger. Only clear days are included, so the series is not a regular sampling of the winter.

Read README.md for the full method and the limitations. Contains modified Copernicus Sentinel data {{ANY0}}–{{ANY1}}.

Resum: {{N}} mapes de neu a 20 m del Pirineu català, un per cada dia clar de Sentinel-2 del {{PRIMER}} al {{ULTIM}}, en GeoTIFF i amb taules de superfície nevada per zona. Més informació a https://laneuenxifres.cat/

## Fitxers que s'hi han de pujar

Tots els de la carpeta del paquet, menys aquest.
