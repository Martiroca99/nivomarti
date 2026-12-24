"""Per què la portada no dona la cota de VIIRS per orientacions (24-12-2026).

Recalcula la neu de VIIRS dels dies amb imatge Sentinel-2 (novembre-abril, des del novembre del 2018, zona tapada
≤ 30 % a Sentinel-2 i ≤ 50 % a VIIRS, sense els dies dubtosos), amb el mateix codi que la portada (scripts/modis_diari.py),
i en compara la cota amb la de Sentinel-2 del mateix dia (dades/serie.json): total, obaga (N) i solana (S), de tota l'àrea.

Sense Earth Engine: baixa unes 150 dates de NASA GIBS (1 minut) i triga uns 3 minuts a calcular.
  python qualitat/viirs/orientacions.py        → qualitat/viirs/orientacions.json
"""
import json
import os
import sys
import types
from concurrent.futures import ThreadPoolExecutor

import numpy as np

ARREL = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ARREL, 'scripts'))
try:
    import ee  # noqa: F401
except ImportError:
    sys.modules['ee'] = types.ModuleType('ee')   # actualitza_neu l'importa, però aquí no es fa servir
import modis_diari as md  # noqa: E402

TOT = md.ZONA_TOTA


def resum(difs):
    x = np.array(difs, float)
    return {'n': len(x), 'biaix_m': round(float(x.mean())), 'error_mitja_m': round(float(abs(x).mean())),
            'dins_200m': round(float((abs(x) <= 200).mean()), 3)}


def main():
    g = dict(np.load(md.F_GRAELLA))
    pal = md.paleta(md.PALETA)
    serie = json.load(open(os.path.join(ARREL, 'dades', 'serie.json'), encoding='utf-8'))['dies']
    dies = [d for d in serie if d['data'] >= '2018-11-01' and d['data'][5:7] in ('11', '12', '01', '02', '03', '04')
            and d['zones'].get(TOT) and (d['zones'][TOT].get('pct_sense_dades') or 0) <= 30]

    def dia(d):
        r = md.calcula_dia(d['data'], g, pal)
        return (r, d['zones'][TOT]) if r and not r['dubtos'] and (r['zones'][TOT]['pct_sense_dades'] or 0) <= 50 else None
    with ThreadPoolExecutor(8) as ex:
        bons = [x for x in ex.map(dia, dies) if x]
    parells = [(r['zones'][TOT], s) for r, s in bons]

    def cota(z, o):
        return z['cota'] if o == 'total' else z['orient'][o]['cota']
    out = {'dies_provats': len(dies), 'dies_bons': len(bons), 'cota_viirs_menys_sentinel2': {}}
    for o in ('total', 'N', 'E', 'S', 'O'):
        out['cota_viirs_menys_sentinel2'][o] = resum([cota(v, o) - cota(s, o) for v, s in parells if cota(v, o) and cota(s, o)])
    ns = np.array([(cota(v, 'S') - cota(v, 'N'), cota(s, 'S') - cota(s, 'N')) for v, s in parells
                   if all(cota(z, o) for z in (v, s) for o in 'NS')], float)
    out['solana_menys_obaga'] = {'n': len(ns), 'viirs_m': round(ns[:, 0].mean()), 'sentinel2_m': round(ns[:, 1].mean()),
                                 'viirs_al_reves': round(float((ns[:, 0] < 0).mean()), 2), 'sentinel2_al_reves': round(float((ns[:, 1] < 0).mean()), 2)}
    json.dump(out, open(os.path.join(ARREL, 'qualitat', 'viirs', 'orientacions.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(json.dumps(out, ensure_ascii=False, indent=1))


if __name__ == '__main__':
    main()
