"""Gruix de neu de la XEMA (variable 38): mil·límetres fins al 14-11-2021 i centímetres des del 15-11-2021 a les 00:00 UTC.

python3 .github/scripts/prova_gruix_xema.py     (sense dependències de Python; cal node)

Comprova que gruixCm() (comu.js) i gruix_cm() (validacio/valida_neu.py, que també fa servir hidrologia/swe_alta.py) converteixen
igual al voltant del canvi, que el control de qualitat de tots dos càlculs mira centímetres i que els fitxers desats ja hi són.
"""
import json
import subprocess
import sys
from pathlib import Path

ARREL = Path(__file__).resolve().parents[2]
sys.dont_write_bytecode = True
sys.path[:0] = [str(ARREL / 'validacio'), str(ARREL / 'hidrologia')]
import swe_alta  # noqa: E402
import valida_neu  # noqa: E402

# (valor de la font, data UTC, cm). Ulldeter passa de 190 a 19 aquella mitjanit
CASOS = [(1720, '2017-02-10T10:00:00.000', 172), (190, '2021-11-14T23:30:00.000', 19), (19, '2021-11-15T00:00:00.000', 19),
         (19, '2021-11-15T00:30:00.000', 19), (0, '2021-11-14', 0), (190, '2021-11-14', 19), (19, '2021-11-15', 19), (85, '2026-12-15T11:00:00.000', 85)]


def js(casos):
    codi = ("const fs=require('fs'),vm=require('vm'),s=fs.readFileSync(process.argv[1],'utf8'),i=s.indexOf('window.gruixCm = function'),"
            "w={};vm.runInNewContext(s.slice(i,s.indexOf('\\n};',i)+3),{window:w,Date,Number});"
            "console.log(JSON.stringify(JSON.parse(process.argv[2]).map(c=>w.gruixCm(String(c[0]),c[1]))))")
    return json.loads(subprocess.run(['node', '-e', codi, str(ARREL / 'comu.js'), json.dumps(casos)], check=True, capture_output=True, text=True).stdout)


def diaris(files):
    """Què en fan els dos càlculs, amb una resposta de la font simulada: [gruix], o res si el control de qualitat el descarta."""
    valida_neu.socrata = lambda url, params: files if "2021-11-01T" in params['$where'] else []
    v = valida_neu.gruix_diari({'ZC': {}}, 2021).get('ZC', {})
    s = swe_alta.gruix_xema(['ZC'], ['2021-11-20'])
    return {d: g[0] for d, g in v.items()}, {d: e['ZC'] for d, e in s.items()}


def main():
    py = [valida_neu.gruix_cm(v, d) for v, d, _ in CASOS]
    assert py == [c[2] for c in CASOS], py
    assert js(CASOS) == py, js(CASOS)

    f = lambda d, g, mi, ma: {'codi_estacio': 'ZC', 'dia': d + 'T00:00:00.000', 'g': str(g), 'gmin': str(mi), 'gmax': str(ma), 'n': '8'}   # noqa: E731
    # 172 cm en mm es queda (abans queia pel tall de 600); un salt de 10 cm també; el de 50 cm cau amb les dues unitats
    val, swe = diaris([f('2021-11-12', 1720, 1700, 1740), f('2021-11-13', 250, 200, 300), f('2021-11-14', 700, 400, 900),
                       f('2021-11-15', 19, 19, 20), f('2021-11-16', 70, 40, 90), f('2021-11-17', 650, 650, 650)])
    assert val == swe == {'2021-11-12': 172.0, '2021-11-13': 25.0, '2021-11-15': 19.0}, (val, swe)

    # Fitxers desats: en mil·límetres, Das (1.096 m) hi tenia 416 «cm» i cap estació no baixava de 599 de màxim
    for a in range(2016, 2022):
        t = json.loads((ARREL / 'dades' / 'validacio' / ('temporada_%d.json' % a)).read_text(encoding='utf-8'))
        baixes = [r[2] for r in t['s2'] + t['modis'] if r[1] < valida_neu.CANVI_UNITAT and t['estacions'][r[0]]['alt'] < 1500]
        assert max(baixes or [0]) < 150, 'temporada %d: gruix de %s cm per sota de 1.500 m; sembla que és en mm' % (a, max(baixes))
    print('Gruix de la XEMA: JS i Python converteixen igual, i els fitxers desats són en cm.')


if __name__ == '__main__':
    main()
