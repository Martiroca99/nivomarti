# Meteorologia del mapa diari de neu

Precipitació i temperatura de cada dia a les set zones, Andorra i el vessant francès, a partir de **mesures d'estacions**: la XEMA del Servei Meteorològic de Catalunya, Météo-France (Etalab 2.0) i el Servei Meteorològic Nacional d'Andorra. No són previsions ni reanàlisi, i no fan servir Earth Engine ni cap lectura de gruix de neu. El mètode és a la capçalera de `meteo.py`.

- `model.json`: mitjana diària de cada pluviòmetre (`p` tal com mesura, `pc` corregida pel vent) i vent mitjà, setembre del 2021 a desembre del 2026. Es refà amb `meteo.py model`.
- El robot `meteo-diari.yml` desa un fitxer per dia a la branca `meteo-diari` (`dies/meteo_AAAAMMDD.npz`): graella de 0,02° a 2.000 m, amb `provisional = 1` mentre hi falten les estacions franceses, que arriben l'endemà cap a les 7 UTC.

## Error, amb cada estació amagada
Estacions de 1.900 m o més, novembre a maig. Cada estació es calcula sense les seves lectures ni les de cap altra a menys d'1 km i 100 m de desnivell.

| | 2021-2026 | 2011-13 i 2017-21 |
|---|---|---|
| Temperatura del dia | 0,6-0,7 °C | 0,6-0,7 °C |
| Precipitació del dia | 1,2-1,8 mm | 1,4-2,5 mm |
| Dies de 10 mm o més (uns 20-25 mm de mitjana) | 6,6-8,1 mm | 6,3-11,4 mm |
| Total de l'hivern | 14-26 % | 12-21 % (sense el 2020-21, amb Grau Roig espatllat) |

Queda curt a Certascan i Lac Redon (entre 0,5 i 0,8 del que mesuren) i llarg a Boí i Salòria.

## La neu que es perd pel vent
La P de referència va **sense corregir**. `P_corr` és el límit alt.

- Es van comparar quatre opcions: sense corregir, pantalla simple i sense pantalla (Kochendorfer et al. 2017, HESS 21, 3525) i cassoletes a Formigal (Buisán et al. 2017, AMT 10, 1079). Com més corregeixen, menys s'assemblen les estacions entre elles: la dispersió del total de l'hivern passa de 0,23 a 0,28, 0,34 i 0,35.
- Els dies freds amb 8 cm o més de neu nova, precipitació dividida per augment de gruix (hiverns 2021-2025) dona 107, 150, 194 i 274 kg/m³ de mediana. Les dues últimes són massa per a neu acabada de caure. És una comprovació: no s'hi ha ajustat cap paràmetre.
- Els pluviòmetres d'Envalira i Tossa Espiolets, amb fred, recullen entre el 2 i el 30 % del que toca pels veïns i no hi entren. Engolasters, Grau Roig i Boí (amb vent de 5 m/s o més) no hi entren els dies freds.
- Límit: comparar estacions entre elles no veu una pèrdua igual a totes. Falta saber quin pluviòmetre i quina pantalla té cada estació de la XEMA (cal demanar-ho a l'SMC).

## Per què no hi ha radar ni reanàlisi
- COMEPHORE (Météo-France, radar corregit amb pluviòmetres, 1 km): als pluviòmetres alts de la XEMA dona entre un 15 i un 40 % menys, i surt amb un mes de retard.
- S2M (SAFRAN-Crocus): s'actualitza un cop l'any.
