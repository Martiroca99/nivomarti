"""Comprova la lectura dels gràfics d'InfoGruixNEU (scripts/gruix_pastuira.py) amb estacions que sí que donen la xifra.

python3 qualitat/gruix/comprova_grafic_icgc.py [temporada, p. ex. 2025]

Compara cada barra llegida amb la lectura de les 8 h de l'estació automàtica del mateix lloc (XEMA). La diferència inclou
l'error de llegir el gràfic i el de l'ICGC, que revisa les dades abans de publicar-les. Aquests
gràfics van de l'1 d'octubre a l'1 de juliol; el màxim de l'eix es llegeix a la imatge.
"""
import io
import json
import statistics
import sys
import urllib.parse
import urllib.request
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'scripts'))
import gruix_pastuira as g  # noqa: E402

ESTACIONS = {'bonaigua': ('Z1', 400), 'cadi': ('Z9', 240)}      # codi XEMA i màxim de l'eix, en cm


def baixa(url):
    with urllib.request.urlopen(url, timeout=60) as r:
        return r.read()


def xema(codi, any0):
    """{dia: cm} a les 8 h de Madrid."""
    p = {'$select': 'data_lectura, valor_lectura', '$limit': 20000,
         '$where': f"codi_estacio='{codi}' AND codi_variable='38' AND data_lectura between '{any0}-11-01T00:00:00' and '{any0 + 1}-06-01T00:00:00'"
                   " AND date_extract_hh(data_lectura) in (6, 7) AND date_extract_mm(data_lectura) = 0"}
    r = json.loads(baixa('https://analisi.transparenciacatalunya.cat/resource/nzvn-apee.json?' + urllib.parse.urlencode(p)))
    s = {}
    for f in r:
        t = datetime.fromisoformat(f['data_lectura'][:19] + '+00:00').astimezone(ZoneInfo('Europe/Madrid'))
        if t.hour == 8:
            s[t.date()] = float(f['valor_lectura'])
    return s


def main():
    any0 = int(sys.argv[1]) if len(sys.argv) > 1 else 2025
    tt = '%02d%02d' % (any0 % 100, (any0 + 1) % 100)
    for nom, (codi, eix) in ESTACIONS.items():
        im, s = Image.open(io.BytesIO(baixa(g.URL % (tt, nom)))), xema(codi, any0)
        d = [v - s[k] for k, v in g.llegeix(im, any0, eix, (10, 7), False).items() if k in s]
        print(f"{nom:10} {len(d)} dies · diferència mediana {statistics.median(d):+.0f} cm · iguals (1 cm) "
              f"{100 * sum(abs(x) <= 1 for x in d) / len(d):.0f} % · a 5 cm o menys {100 * sum(abs(x) <= 5 for x in d) / len(d):.0f} %")


if __name__ == '__main__':
    main()
