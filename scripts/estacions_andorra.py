"""Gruix de neu de les estacions automàtiques d'Andorra, per als punts del mapa de la portada (xema-mapa.js).

python3 scripts/estacions_andorra.py sortida.json     (sense dependències)

Font: Servei Meteorològic Nacional d'Andorra, dades obertes (https://www.meteo.ad/climatologia demana citar-lo).
meteo.ad no deixa que el navegador d'un altre web en llegeixi les dades (no hi ha CORS): les llegeix un robot
(.github/workflows/estacions-andorra.yml) i les desa a la branca «andorra-ara», fora de main i de la publicació del web.
- Lectura d'ara: /home/DadesActuals (pestanya 10 = gruix). Últims 4 dies, hora a hora: /climatologia/list2.
- meteo.ad escriu «0» quan falta la lectura. Un 0 amb 3 cm o més en les 3 hores del voltant és una lectura perduda, no
  terra sense neu, i es treu; també l'hora en curs, que surt amb totes les altres variables buides.
- Ransol - FEDA no hi és: dona 33 cm a la lectura d'ara i 0 a la sèrie horària de la mateixa hora (22-XII-2026), i la seva
  fitxa només declara el gruix fins al 2002.
"""
import html
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone

BASE = 'https://www.meteo.ad'
# Coordenades i altitud de la fitxa de cada estació (meteo.ad/estacions/<codi>). Totes hi declaren el gruix de neu
ESTACIONS = {
    '99130011': ('Aixàs', 1538, 42.4837, 1.4771),
    '99130026': ('Setúria', 1900, 42.5470, 1.4438),
    '99130022': ('Coll Ordino', 1901, 42.5564, 1.5686),
    '99130012': ('Bony de les Neres', 2080, 42.5494, 1.5717),
    '99130020': ('Grau Roig', 2090, 42.5488, 1.6980),
    '99130024': ('Caborreu', 2250, 42.4349, 1.5471),
    '99130014': ('Sorteny', 2271, 42.6117, 1.5710),
    '99130025': ('Coll Pa', 2280, 42.5127, 1.4760),
    '99130010': ('Perafita', 2402, 42.4689, 1.5837),
    '99130019': ('Tossa Espiolets', 2446, 42.5587, 1.6573),
    '99130023': ('La Solana', 2470, 42.5789, 1.7509),
    '99130027': ('Envalira Antenes', 2510, 42.5330, 1.7168),
    '99130013': ("Les Fonts d'Arinsal", 2681, 42.5992, 1.4773),
}
COLUMNES = {'Gruix de neu': 'g', 'Temperatura': 'temp', 'Velocitat del vent': 'vent', 'Direcció del vent': 'dir',
            'Velocitat màxima del vent': 'ratxa'}
DADES = ('gruix_neu', 'temp', 'vel_vent_mitj10min', 'dir_vent_mitj10min', 'vel_vent_ratxa_max')
MAX, HORA = 400, 3600


def baixa(cami, params):
    url = BASE + cami + '?' + urllib.parse.urlencode(params)
    for intent in range(3):
        try:
            r = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (compatible; open-data-reader)'})
            with urllib.request.urlopen(r, timeout=30) as f:
                return f.read().decode('utf-8')
        except OSError:
            if intent == 2:
                raise
            time.sleep(5 * (intent + 1))


def baixa_hores(codi, inici, fi):
    """Pàgina amb la taula horària d'una estació, dies sencers d'inici a fi (també la fa servir revisio/estacions.py)."""
    return baixa('/climatologia/list2', [
        ('estacio', codi), ('dia_desde', inici.day), ('mes_desde', inici.month), ('any_desde', inici.year), ('mesura', 1),
        ('dia_hasta', fi.day), ('mes_hasta', fi.month), ('any_hasta', fi.year)] + [('dades', d) for d in DADES])


def numero(t):
    m = re.match(r'\s*(-?\d+(?:[.,]\d+)?)', t)
    return float(m.group(1).replace(',', '.')) if m else None


def temps(dia, hora):
    return int(datetime.strptime(dia + ' ' + hora, '%d/%m/%Y %H:%M').replace(tzinfo=timezone.utc).timestamp())


def text(t):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', t))).strip()


def llegeix_ara(js):
    """{codi: (temps, cm)} de la lectura d'ara."""
    ara = {}
    for r in json.loads(js):
        if not r or r[0] not in ESTACIONS:
            continue
        q, g = re.search(r'(\d\d/\d\d/\d{4}) (\d\d:\d\d) \(UTC\)', text(r[1])), re.fullmatch(r'(-?\d+(?:[.,]\d+)?) ?cm', r[4].strip())
        if q and g:
            ara[r[0]] = (temps(*q.groups()), numero(g.group(1)))
    return ara


def llegeix_hores(pagina):
    """Files de la taula horària: {t, g, temp, vent, dir, ratxa}, sense les hores que encara no tenen dades."""
    files, cap = [], None
    for tr in re.findall(r'<tr.*?</tr>', pagina, re.S):
        c = [text(x) for x in re.findall(r'<t[dh].*?</t[dh]>', tr, re.S)]
        if any(x.startswith('Gruix de neu') for x in c):
            cap = {i: COLUMNES[n] for i, x in enumerate(c) for n in [x.split(' (')[0]] if n in COLUMNES}
            continue
        dia, hora = next((x for x in c if re.fullmatch(r'\d\d/\d\d/\d{4}', x)), None), next((x for x in c if re.fullmatch(r'\d\d:\d\d', x)), None)
        if not cap or not dia or not hora:
            continue
        f = {n: numero(c[i]) for i, n in cap.items() if i < len(c)}
        if f.get('g') is None or all(v is None for n, v in f.items() if n != 'g'):
            continue
        files.append(dict(f, t=temps(dia, hora)))
    return sorted(files, key=lambda f: f['t'])


def treu_perdudes(serie):
    """serie: [(t, cm)]. Treu els zeros que són lectures perdudes i els valors impossibles."""
    return [(t, g) for t, g in serie if 0 <= g <= MAX and
            (g > 0 or not any(h >= 3 and abs(u - t) <= 3 * HORA for u, h in serie))]


def glacat(files):
    """Anemòmetre glaçat: les quatre últimes hores a zero, també la ratxa. Aquí la mitjana sola no serveix: amb vent fluix
    marca zero sovint (Aixàs, 30 hores seguides el desembre del 2026) i la ratxa de la mateixa hora diu que n'hi havia."""
    return len(files) >= 4 and all(f.get('vent') == 0 and f.get('ratxa') == 0 for f in files[-4:])


def estacio(codi, ara, files):
    nom, alt, lat, lon = ESTACIONS[codi]
    serie = [(f['t'], f['g']) for f in files]
    if codi in ara and (not serie or ara[codi][0] > serie[-1][0]):
        serie.append(ara[codi])
    serie = treu_perdudes(serie)
    if not serie:
        return None
    e = {'codi': codi, 'nom': nom, 'alt': alt, 'lat': lat, 'lon': lon, 'gruix': [[t, round(g)] for t, g in serie]}
    if files:
        u = files[-1]
        parat = glacat(files)
        e['meteo'] = {'t': u['t'], **{n: u[n] for n in ('temp', 'vent', 'dir', 'ratxa') if u.get(n) is not None and (n == 'temp' or not parat)}}   # vent en m/s
        if parat:
            e['meteo']['glacat'] = True
    return e


def main(sortida):
    avui = datetime.now(timezone.utc)
    inici = avui - timedelta(days=4)
    ara = llegeix_ara(baixa('/home/DadesActuals', {'idioma': 0, 'pestanya': 10, 'privat': '', 'data': '', 'esDiaries': 'false'}))
    llista = []
    for codi in ESTACIONS:
        try:
            files = llegeix_hores(baixa_hores(codi, inici, avui))
        except OSError as err:
            print('%s: sense sèrie horària (%s)' % (codi, err))
            files = []
        e = estacio(codi, ara, files)
        if e:
            llista.append(e)
            print('%-20s %4d m  %3d cm  %s UTC  %d lectures' % (e['nom'], e['alt'], e['gruix'][-1][1],
                  datetime.fromtimestamp(e['gruix'][-1][0], timezone.utc).strftime('%d/%m %H:%M'), len(e['gruix'])))
        time.sleep(0.5)
    if len(llista) < 5:
        sys.exit('Només %d estacions amb dades: no es desa res i es queda la lectura anterior' % len(llista))
    with open(sortida, 'w', encoding='utf-8') as f:
        json.dump({'font': "Servei Meteorològic Nacional d'Andorra (dades obertes)", 'url': BASE + '/climatologia',
                   'llegit': int(avui.timestamp()), 'estacions': llista}, f, ensure_ascii=False, separators=(',', ':'))


if __name__ == '__main__':
    main(sys.argv[1])
