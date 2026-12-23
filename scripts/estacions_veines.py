"""Gruix de neu dels punts amb una lectura al dia, dins del marc del mapa de la portada (xema-mapa.js, capaVeines).

python3 scripts/estacions_veines.py sortida.json     (dependència: pillow, per al gràfic de Pastuïra)

- ICGC: Pastuïra, estació manual. Només en publica el gràfic: vegeu gruix_pastuira.py.
- Confederació Hidrogràfica de l'Ebre (saihebro.com): telenivòmetres. Dades provisionals; l'avís legal en permet la
  reproducció citant l'origen. Només dona l'última lectura: les anteriors surten del fitxer que ja teníem desat.
- Météo-France (llicència oberta Etalab 2.0): estacions automàtiques, amb lectures cada hora però publicades un cop al dia, i
  la xarxa nivometeorològica, amb lectures fetes a mà, sobretot a les estacions d'esquí.
  Alguns punts només tenen lectures de la primavera passada: no es dona res de més de DIES dies.
El robot (.github/workflows/estacions-veines.yml) ho desa a la branca «veines-ara». Si una font falla, es conserven les
seves lectures anteriors mentre no caduquin.
"""
import csv
import gzip
import io
import json
import re
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path
from zoneinfo import ZoneInfo

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gruix_pastuira  # noqa: E402

ANTERIOR = 'https://raw.githubusercontent.com/Martiroca99/nivomarti/veines-ara/estacions.json'
EBRE = 'https://www.saihebro.com/api/mapa/getDatosMapa?slug=mapa-telenivometros-TNG-telenivometros-general'
FRANCA = 'https://meteofrance.s3.sbg.io.cloud.ovh.net/data/'
MADRID = ZoneInfo('Europe/Madrid')
DIES, MAX, ALT_MIN = 4, 600, 1400
MARC = (42.08, 42.90, 0.22, 2.83)          # latituds i longituds del marc del mapa de la portada

PASTUIRA = {'codi': 'pastuira', 'nom': 'Pastuïra', 'alt': 2000, 'lat': 42.4209, 'lon': 2.2697, 'font': 'icgc', 'manual': True}
# Coordenades i altitud de la fitxa de cada telenivòmetre
TELENIVOMETRES = {
    'N006': ('Ordiceto', 2380, 42.6685, 0.2768),
    'N010': ('Airoto', 2380, 42.7032, 1.0255),
    'N011': ('Aixeus', 2400, 42.6100, 1.3676),
    'N015': ('La Besurta', 1930, 42.6767, 0.6542),
}
AUTOMATIQUES = {
    '09': {'09024004': 'Aston', '09285400': "Port d'Aula"},
    '65': {'65283001': 'Loudervielle'},
    '66': {'66067402': 'Puigmal', '66082004': 'Formiguères', '66202001': 'Targasona', '66204400': 'Canigó'},
}
NOMS = {'AX SAQUET': 'Ax · Saquet', 'Ascou Pailheres': 'Ascou-Pailhères', 'CAMBRE AZE': "Cambra d'Ase", 'CAPCIR NORDIQUE': 'Capcir Nordique',
        'FONT-ROMEU-GALINERA': 'Font-romeu · Galinera', 'LE CHIOULA': 'Le Chioula', 'Les Angles': 'Els Angles', 'Mijanes': 'Mijanès',
        'Mont d Olmes': "Mont d'Olmes", 'PORTE-PUYMORENS': 'Portè-Pimorent', 'ST LARY LITA': 'Saint-Lary · Lita',
        'STATION FORMIGUERES': "Formiguères · estació d'esquí", 'Superbagneres': 'Superbagnères'}


def baixa(url, intents=3, temps=45):
    """(contingut, data de modificació) d'un fitxer."""
    for intent in range(intents):
        try:
            r = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (compatible; open-data-reader)'})
            with urllib.request.urlopen(r, timeout=temps) as f:
                m = f.headers.get('Last-Modified')
                return f.read(), parsedate_to_datetime(m) if m else None
        except OSError:
            if intent == intents - 1:
                raise
            time.sleep(5 * (intent + 1))


def estacio(codi, nom, alt, lat, lon, font, manual, lectures):
    return {'codi': codi, 'nom': nom, 'alt': round(alt), 'lat': round(lat, 4), 'lon': round(lon, 4), 'font': font, 'manual': manual, 'gruix': lectures}


def icgc(ara):
    dades, modificat = baixa(gruix_pastuira.URL % (gruix_pastuira.temporada(ara.astimezone(MADRID).date())[1], 'pastuira'))
    u = gruix_pastuira.ultima(dades, modificat)
    return [dict(PASTUIRA, gruix=[list(u)])] if u else []


def ebre(js):
    llista = []
    for e in json.loads(js)['DATOS']:
        if e['CW_REMOTA_TXT'] not in TELENIVOMETRES:
            continue
        for s in e['TAGS']:
            if s['LS_TIPO_SENAL'] != 'NIEVE' or not re.fullmatch(r'\d+(,\d+)?', s['VALOR'] or '') or s['LS_UNID_ING'] != 'cm':
                continue
            t = datetime.strptime(s['ULTIMA_FECHA'], '%Y-%m-%d %H:%M:%S').replace(tzinfo=MADRID)
            nom, alt, lat, lon = TELENIVOMETRES[e['CW_REMOTA_TXT']]
            llista.append(estacio(e['CW_REMOTA_TXT'], nom, alt, lat, lon, 'che', False, [[int(t.timestamp()), round(float(s['VALOR'].replace(',', '.')))]]))
    return llista


def automatiques(dades, noms, ara):
    """Fitxer horari d'un departament. El codi de qualitat 2 és una dada dubtosa."""
    per, des = {}, (ara - timedelta(days=DIES)).strftime('%Y%m%d%H')
    with gzip.open(io.BytesIO(dades), 'rt', encoding='utf-8') as f:
        for r in csv.DictReader(f, delimiter=';'):
            codi = r['NUM_POSTE'].strip()
            if codi not in noms or r['AAAAMMJJHH'] < des or not r['NEIGETOT'].strip() or r['QNEIGETOT'].strip() == '2':
                continue
            t = datetime.strptime(r['AAAAMMJJHH'], '%Y%m%d%H').replace(tzinfo=timezone.utc)
            e = per.setdefault(codi, estacio(codi, noms[codi], float(r['ALTI']), float(r['LAT']), float(r['LON']), 'mf', False, []))
            e['gruix'].append([int(t.timestamp()), round(float(r['NEIGETOT']))])
    return list(per.values())


def manuals(dades, ara):
    """Xarxa nivometeorològica: tots els punts del marc que hagin donat una lectura aquests dies (ht_neige, en metres)."""
    per, des = {}, ara - timedelta(days=DIES)
    with gzip.open(io.BytesIO(dades), 'rt', encoding='utf-8') as f:
        for r in csv.DictReader(f, delimiter=';'):
            if not r['ht_neige'] or not r['lat'] or not r['Altitude']:
                continue
            lat, lon, alt = float(r['lat']), float(r['lon']), float(r['Altitude'])
            t = datetime.fromisoformat(r['validity_time'].replace('Z', '+00:00'))
            if t < des or alt < ALT_MIN or not (MARC[0] < lat < MARC[1] and MARC[2] < lon < MARC[3]):
                continue
            codi = 'mf' + r['geo_id_wmo']
            e = per.setdefault(codi, estacio(codi, NOMS.get(r['name'], r['name']), alt, lat, lon, 'mf', True, []))
            e['gruix'].append([int(t.timestamp()), round(float(r['ht_neige']) * 100)])
    return list(per.values())


def ajunta(anteriors, noves, ara):
    """Les lectures noves i les que ja teníem, ordenades, sense repetir-ne cap, sense valors impossibles ni caducades."""
    per, t0, t1 = {}, (ara - timedelta(days=DIES)).timestamp(), ara.timestamp() + 3600
    for e in anteriors + noves:
        x = per.setdefault(e['codi'], dict(e, gruix={}))
        lectures = x['gruix']
        x.update({k: v for k, v in e.items() if k != 'gruix'})
        lectures.update({t: g for t, g in e['gruix'] if t0 <= t <= t1 and 0 <= g <= MAX})
    return [dict(e, gruix=[[t, e['gruix'][t]] for t in sorted(e['gruix'])]) for e in per.values() if e['gruix']]


def main(sortida):
    ara = datetime.now(timezone.utc)
    try:
        anteriors = json.loads(baixa(ANTERIOR)[0])['estacions']
    except (OSError, ValueError, KeyError):
        anteriors = []
    fonts = {
        'ICGC': lambda: icgc(ara),
        "Confederació de l'Ebre": lambda: ebre(baixa(EBRE, 1, 20)[0]),
        'Météo-France, manuals': lambda: [e for a in sorted({ara.year, (ara - timedelta(days=DIES)).year})
                                          for e in manuals(baixa(FRANCA + f'OBS/NIVOSE/nivo_{a}.csv.gz')[0], ara)],
    }
    for dep, noms in AUTOMATIQUES.items():
        # El nom del fitxer porta els dos anys que cobreix i canvia al gener
        def llegeix(dep=dep, noms=noms):
            for a in (ara.year, ara.year - 1):
                try:
                    r = automatiques(baixa(FRANCA + f'synchro_ftp/BASE/HOR/H_{dep}_latest-{a - 1}-{a}.csv.gz')[0], noms, ara)
                    if r:
                        return r
                except urllib.error.HTTPError as err:
                    if err.code != 404:
                        raise
            return []
        fonts['Météo-France, ' + dep] = llegeix
    noves, bones = [], 0
    for nom, f in fonts.items():
        try:
            r = f()
            bones += 1
            noves += r
            print(f'{nom}: {len(r)} punts', flush=True)
        except Exception as err:      # una font que falla no ha de deixar el mapa sense les altres
            print(f'::warning::{nom}: {type(err).__name__} {err}', flush=True)
    if not bones:
        sys.exit('Cap font no ha respost')
    llista = ajunta(anteriors, noves, ara)
    for e in llista:
        t, g = e['gruix'][-1]
        print(f"{e['font']:5}{e['nom']:32}{e['alt']:5} m {g:4} cm  {datetime.fromtimestamp(t, MADRID):%d/%m %H:%M}")
    Path(sortida).write_text(json.dumps({'quan': int(ara.timestamp()), 'estacions': llista}, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main(sys.argv[1])
