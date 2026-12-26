"""Gruix de neu dels punts amb una lectura al dia, de tot el Pirineu, per al mapa de la portada (xema-mapa.js, capaVeines).

python3 scripts/estacions_veines.py sortida.json     (dependència: pillow, per al gràfic de Pastuïra)

- ICGC: Pastuïra, estació manual. Només en publica el gràfic: vegeu gruix_pastuira.py.
- Météo-France (llicència oberta Etalab 2.0): estacions automàtiques, amb lectures cada hora però publicades un cop al dia, i
  la xarxa nivometeorològica, amb lectures fetes a mà, sobretot a les estacions d'esquí. Les manuals surten a dos fitxers: el
  de la xarxa, amb l'hora exacta, i els horaris de cada departament, que sovint van un dia més avançats. S'ajunten per la
  posició. Els noms acabats en «-S-» (dalt de l'estació d'esquí) repeteixen el valor de baix i no es llegeixen.
  Alguns punts només tenen lectures de la primavera passada: no es dona res de més de DIES dies.
- AEMET (OpenData): les estacions automàtiques del Pirineu que donin gruix, amb la lectura de cada hora. Cal la clau gratuïta, a la variable
  AEMET_API_KEY; sense clau se les salta. Se n'ha de citar l'autoria.
- Confederació Hidrogràfica de l'Ebre (API Open Data del SAIH): telenivòmetres. Cal la clau, a la variable SAIH_API_KEY;
  sense clau se'ls salta. Dades provisionals; l'avís legal en permet la reproducció citant l'origen. Només dona l'última
  lectura: les anteriors surten del fitxer que ja teníem desat. El 23-12-2026 el seu servidor no acceptava connexions des de
  GitHub, ni amb la clau: per això es prova un sol cop, i els punts sortiran sols el dia que les accepti.
- Refugis de l'Aragó (Federació Aragonesa de Muntanyisme, alberguesyrefugios.com): el gruix que cada refugi apunta al matí. Només
  se'n llegeix el gruix i el dia, un sol cop al dia, i se'n cita la font. No tenen llicència oberta: no han d'entrar al gruix estimat ni a cap descàrrega.
  Per treure'ls tots de cop del mapa: REFUGIS = False.
El robot (.github/workflows/estacions-veines.yml) ho desa a la branca «veines-ara». Si una font falla, es conserven les
seves lectures anteriors mentre no caduquin.
"""
import csv
import gzip
import html
import io
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path
from zoneinfo import ZoneInfo

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gruix_pastuira  # noqa: E402

ANTERIOR = 'https://raw.githubusercontent.com/Martiroca99/nivomarti/veines-ara/estacions.json'
AEMET = 'https://opendata.aemet.es/opendata/api/observacion/convencional/todas'
SAIH = 'https://www.saihebro.com/datos/apiopendata'
FRANCA = 'https://meteofrance.s3.sbg.io.cloud.ovh.net/data/'
MADRID = ZoneInfo('Europe/Madrid')
DIES, MAX, ALT_MIN = 4, 600, 1400
MARC = (42.08, 43.20, -1.90, 3.00)         # latituds i longituds: tot el Pirineu

PASTUIRA = {'codi': 'pastuira', 'nom': 'Pastuïra', 'alt': 2000, 'lat': 42.4209, 'lon': 2.2697, 'font': 'icgc', 'manual': True}
NOMS_AEMET = {'9195C': 'Astún · la Raca', '9445L': 'Formigal · Sarrios', '9451F': 'Panticosa · Petrosos', '9590D': 'Cap de Rec', '9677': "Port Ainé · l'Orri",
              '9814I': 'Torla · el Cebollar', '9839V': 'Cerler-Cogulla', '9988B': 'Cap de Vaquèira'}   # les altres surten amb el nom que els dona AEMET
# Coordenades i altitud de la fitxa de cada telenivòmetre
TELENIVOMETRES = {
    'N006': ('Ordiceto', 2380, 42.6685, 0.2768),
    'N010': ('Airoto', 2380, 42.7032, 1.0255),
    'N011': ('Aixeus', 2400, 42.6100, 1.3676),
    'N015': ('La Besurta', 1930, 42.6767, 0.6542),
}
REFUGIS = True                             # False: es treuen tots del mapa, també els ja desats
REFUGIS_URL = 'https://www.alberguesyrefugios.com/'
REFUGIS_HORA = 13                          # hora de Madrid: al matí els refugis encara hi van entrant les dades
# Clau de la taula de cada refugi: pàgina, nom, altitud i lloc (© col·laboradors d'OpenStreetMap, ODbL)
REFUGIS_LLOCS = {
    'angelorus': ('angelorus', 'Refugi Ángel Orús', 2150, 42.6274, 0.4574),
    'goriz': ('goriz', 'Refugi de Góriz', 2200, 42.6633, 0.0150),
    'larenclusa': ('larenclusa', 'Refugi de la Renclusa', 2140, 42.6693, 0.6508),
    'ibonesdebachimaña': ('ibonesdebachimana', 'Refugi de Bachimaña', 2200, 42.7800, -0.2276),
    'casadepiedra': ('casadepiedra', 'Refugi Casa de Piedra', 1636, 42.7627, -0.2335),
    'estos': ('estos', "Refugi d'Estós", 1890, 42.6755, 0.4852),
    'lizara': ('lizara', 'Refugi de Lizara', 1540, 42.7641, -0.6341),
    'pineta': ('pineta', 'Refugi de Pineta', 1240, 42.6662, 0.1037),
    'respomuso': ('respomuso', 'Refugi de Respomuso', 2200, 42.8170, -0.2877),
    'capdellauset': ('capdellauset', 'Refugi Cap de Llauset', 2425, 42.5963, 0.6832),
}
AUTOMATIQUES = {
    '09': {'09024004': 'Aston', '09285400': "Port d'Aula"},
    '31': {},
    '64': {},
    '65': {'65059022': 'La Mongie', '65138005': 'Cauterets', '65283001': 'Loudervielle', '65413400': "Lac d'Ardiden"},
    '66': {'66067402': 'Puigmal', '66082004': 'Formiguères', '66202001': 'Targasona', '66204400': 'Canigó'},
}
NOMS = {'ARETTE LA-PIERRE-SAINT-MARTIN': 'La Pierre-Saint-Martin', 'AX SAQUET': 'Ax · Saquet', 'Ascou Pailheres': 'Ascou-Pailhères',
        'Bareges': 'Barèges', 'Boutx le Mourtis': 'Le Mourtis', 'CAUTERETS_LYS': 'Cauterets · Lys', 'GAVARNIE_ESPECIERES': 'Gavarnie · Espécières', 'CAMBRE AZE': "Cambra d'Ase", 'CAPCIR NORDIQUE': 'Capcir Nordique',
        'FONT-ROMEU-GALINERA': 'Font-romeu · Galinera', 'LE CHIOULA': 'Le Chioula', 'Les Angles': 'Els Angles', 'Mijanes': 'Mijanès',
        'Mont d Olmes': "Mont d'Olmes", 'PORTE-PUYMORENS': 'Portè-Pimorent', 'ST LARY LITA': 'Saint-Lary · Lita',
        'STATION FORMIGUERES': "Formiguères · estació d'esquí", 'Superbagneres': 'Superbagnères'}


def baixa(url, intents=3, temps=45, **capcaleres):
    """(contingut, data de modificació) d'un fitxer."""
    for intent in range(intents):
        try:
            r = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (compatible; open-data-reader)', **capcaleres})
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


def dins(lat, lon, alt):
    return alt >= ALT_MIN and MARC[0] < lat < MARC[1] and MARC[2] < lon < MARC[3]


def aemet(dades):
    """Lectures de les últimes hores de totes les estacions del Pirineu, en UTC. Sense el camp «nieve» no hi ha lectura: no vol dir 0."""
    per = {}
    for r in json.loads(dades.decode('cp1252', 'replace')):      # AEMET no fa servir UTF-8
        if r.get('nieve') is None or r.get('lat') is None or r.get('lon') is None or r.get('alt') is None:
            continue
        codi, lat, lon, alt = r['idema'], float(r['lat']), float(r['lon']), float(r['alt'])
        if not dins(lat, lon, alt):
            continue
        t = datetime.fromisoformat(r['fint'][:19]).replace(tzinfo=timezone.utc)
        e = per.setdefault(codi, estacio(codi, NOMS_AEMET.get(codi) or r['ubi'].strip().title(), alt, lat, lon, 'aemet', False, []))
        e['gruix'].append([int(t.timestamp()), round(float(r['nieve']))])
    return list(per.values())


def baixa_aemet(clau):
    """AEMET respon amb l'adreça on ha deixat les dades."""
    r = json.loads(baixa(AEMET, api_key=clau)[0].decode('utf-8', 'replace'))
    if r.get('estado') != 200 or not r['datos'].startswith('https://opendata.aemet.es/'):
        raise ValueError(f"resposta {r.get('estado')}")
    return baixa(r['datos'])[0]


def saih(dades):
    """Última altura de neu de cada telenivòmetre (senyal N006Z02NIEVE i semblants), en hora peninsular."""
    llista = []
    r = json.loads(dades.decode('utf-8', 'replace'))
    if not isinstance(r, list):
        raise ValueError('resposta que no és una llista de senyals')
    for s in r:
        codi, valor = str(s.get('senal'))[:4], str(s.get('valor') if s.get('valor') is not None else '').strip().replace(',', '.')
        if codi not in TELENIVOMETRES or s['senal'] != codi + 'Z02NIEVE' or not re.fullmatch(r'\d+(\.\d+)?', valor):
            continue
        t = data_saih(s['fecha']).replace(tzinfo=MADRID)
        nom, alt, lat, lon = TELENIVOMETRES[codi]
        llista.append(estacio(codi, nom, alt, lat, lon, 'che', False, [[int(t.timestamp()), round(float(valor))]]))
    return llista


def refugis(dades):
    """Gruix (fila «Espesores») dels últims dies de cada refugi. La data és la del matí que es mesura, cap a les 10 h.
    Una casella buida, un text o un valor negatiu no són cap lectura."""
    llista, taules = [], 0
    for tros in re.split(r'<div id="collapse', dades.decode('utf-8', 'replace'))[1:]:
        clau, taula = tros.split('"', 1)[0], re.search(r'<table.*?</table>', tros, re.S)
        if clau not in REFUGIS_LLOCS or not taula:
            continue
        files = [[html.unescape(re.sub(r'<[^>]+>', '', c)).strip() for c in re.findall(r'<t[hd]\b[^>]*>(.*?)</t[hd]>', f, re.S)]
                 for f in re.findall(r'<tr\b.*?</tr>', taula[0], re.S)]
        gruix = [f for f in files if f and f[0].startswith('Espesores') and f[0].rstrip('.').endswith('cm')]
        if len(gruix) != 1 or len(gruix[0]) != len(files[0]):
            continue
        taules += 1
        lectures = [[int(datetime.strptime(d, '%d/%m/%Y').replace(hour=10, tzinfo=MADRID).timestamp()), round(float(g.replace(',', '.')))]
                    for d, g in zip(files[0][1:], gruix[0][1:]) if re.fullmatch(r'\d+([.,]\d+)?', g)]
        pagina, nom, alt, lat, lon = REFUGIS_LLOCS[clau]
        if lectures:
            llista.append(dict(estacio('fam-' + pagina, nom, alt, lat, lon, 'fam', True, sorted(lectures)), web=REFUGIS_URL + pagina + '/'))
    if not taules:
        raise ValueError('la pàgina no té les taules de sempre')
    return llista


def toca_refugis(ara, llegit):
    """Una sola petició al dia, la primera vegada que el robot passa després de REFUGIS_HORA (encara que falli)."""
    m = ara.astimezone(MADRID)
    des = m.replace(hour=REFUGIS_HORA, minute=0, second=0, microsecond=0)
    if des > m:
        des -= timedelta(days=1)
    return llegit < des.timestamp()


def data_saih(text):
    for f in ('%d/%m/%Y %H:%M', '%d/%m/%Y %H:%M:%S', '%Y-%m-%d %H:%M:%S', '%Y-%m-%dT%H:%M:%S', '%Y-%m-%d %H:%M'):
        try:
            return datetime.strptime(text, f)
        except ValueError:
            pass
    raise ValueError(f'data desconeguda: {text!r}')


def departament(dades, noms, ara):
    """Fitxer horari d'un departament: les automàtiques de «noms» i, a més, les lectures a mà dels punts del Pirineu.
    El codi de qualitat 2 és una dada dubtosa."""
    per, des = {}, (ara - timedelta(days=DIES)).strftime('%Y%m%d%H')
    with gzip.open(io.BytesIO(dades), 'rt', encoding='utf-8') as f:
        for r in csv.DictReader(f, delimiter=';'):
            if r['AAAAMMJJHH'] < des or not r['NEIGETOT'].strip() or r['QNEIGETOT'].strip() == '2':
                continue
            codi, nom, lat, lon, alt = r['NUM_POSTE'].strip(), r['NOM_USUEL'].strip(), float(r['LAT']), float(r['LON']), float(r['ALTI'])
            if codi not in noms and (nom.endswith('-S-') or not dins(lat, lon, alt)):
                continue
            t = datetime.strptime(r['AAAAMMJJHH'], '%Y%m%d%H').replace(tzinfo=timezone.utc)
            e = per.setdefault(codi, estacio(codi, noms.get(codi) or NOMS.get(nom, nom), alt, lat, lon, 'mf', codi not in noms, []))
            e['gruix'].append([int(t.timestamp()), round(float(r['NEIGETOT']))])
    return list(per.values())


def manuals(dades, ara):
    """Xarxa nivometeorològica: tots els punts del Pirineu que hagin donat una lectura aquests dies (ht_neige, en metres)."""
    per, des = {}, ara - timedelta(days=DIES)
    with gzip.open(io.BytesIO(dades), 'rt', encoding='utf-8') as f:
        for r in csv.DictReader(f, delimiter=';'):
            if not r['ht_neige'] or not r['lat'] or not r['Altitude']:
                continue
            lat, lon, alt = float(r['lat']), float(r['lon']), float(r['Altitude'])
            t = datetime.fromisoformat(r['validity_time'].replace('Z', '+00:00'))
            if t < des or not dins(lat, lon, alt):
                continue
            codi = 'mf' + r['geo_id_wmo']
            e = per.setdefault(codi, estacio(codi, NOMS.get(r['name'], r['name']), alt, lat, lon, 'mf', True, []))
            e['gruix'].append([int(t.timestamp()), round(float(r['ht_neige']) * 100)])
    return list(per.values())


def mateix_codi(llista):
    """Una estació manual de Météo-France té un codi diferent a cada fitxer: totes les del mateix lloc queden amb un de sol.
    Als horaris l'hora és arrodonida: si aquell dia la xarxa ja en dona la lectura, val la seva, que té l'hora exacta."""
    lloc = lambda e: (round(e['lat'], 3), round(e['lon'], 3))   # noqa: E731
    dia = lambda t: t // 86400   # noqa: E731
    xarxa = {}
    for e in llista:
        if e['codi'].startswith('mf'):
            codi, dies = xarxa.setdefault(lloc(e), (e['codi'], set()))
            dies.update(dia(t) for t, _ in e['gruix'] if t % 21600)      # les 6, 12 i 18 h en punt són les arrodonides
    r = []
    for e in llista:
        if e['font'] == 'mf' and e['manual'] and lloc(e) in xarxa:
            codi, dies = xarxa[lloc(e)]
            e = dict(e, codi=codi, gruix=[[t, g] for t, g in e['gruix'] if t % 21600 or dia(t) not in dies])
        r.append(e)
    return r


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
        desat = json.loads(baixa(ANTERIOR)[0])
        anteriors, llegit = desat['estacions'], desat.get('refugis', 0)
    except (OSError, ValueError, KeyError):
        anteriors, llegit = [], 0
    fonts = {
        'ICGC': lambda: icgc(ara),
        'Météo-France, manuals': lambda: [e for a in sorted({ara.year, (ara - timedelta(days=DIES)).year})
                                          for e in manuals(baixa(FRANCA + f'OBS/NIVOSE/nivo_{a}.csv.gz')[0], ara)],
    }
    if not REFUGIS:
        anteriors = [e for e in anteriors if e['font'] != 'fam']
    elif toca_refugis(ara, llegit):
        llegit = int(ara.timestamp())
        fonts["Refugis de l'Aragó"] = lambda: refugis(baixa(REFUGIS_URL + 'datosmeteo', 1)[0])
    else:
        print("Refugis de l'Aragó: ja s'han llegit avui")
    clau = os.environ.get('AEMET_API_KEY', '').strip()
    if clau:
        fonts['AEMET'] = lambda: aemet(baixa_aemet(clau))
    else:
        print('AEMET: sense clau, no es llegeix')
    clau_saih = os.environ.get('SAIH_API_KEY', '').strip()
    if clau_saih:
        senyals = ','.join(c + 'Z02NIEVE' for c in TELENIVOMETRES)
        fonts["Confederació de l'Ebre"] = lambda: saih(baixa(SAIH + '?' + urllib.parse.urlencode({'senal': senyals, 'inicio': '', 'apikey': clau_saih}), 1, 20)[0])
    else:
        print("Confederació de l'Ebre: sense clau, no es llegeix")
    for dep, noms in AUTOMATIQUES.items():
        # El nom del fitxer porta els dos anys que cobreix i canvia al gener
        def llegeix(dep=dep, noms=noms):
            for a in (ara.year, ara.year - 1):
                try:
                    r = departament(baixa(FRANCA + f'synchro_ftp/BASE/HOR/H_{dep}_latest-{a - 1}-{a}.csv.gz')[0], noms, ara)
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
    llista = ajunta([], mateix_codi(anteriors + noves), ara)
    for e in llista:
        t, g = e['gruix'][-1]
        print(f"{e['font']:5}{e['nom']:32}{e['alt']:5} m {g:4} cm  {datetime.fromtimestamp(t, MADRID):%d/%m %H:%M}  {e['codi']} {e['lat']} {e['lon']}  {len(e['gruix'])} lectures, de {min(g for _, g in e['gruix'])} a {max(g for _, g in e['gruix'])} cm")
    Path(sortida).write_text(json.dumps({'quan': int(ara.timestamp()), 'refugis': llegit, 'estacions': llista}, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main(sys.argv[1])
