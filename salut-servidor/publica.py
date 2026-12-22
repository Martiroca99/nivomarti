"""Publica el comptador d'errors i lentitud (servidor.mjs) a Cloudflare, i en treu l'informe.

python3 salut-servidor/publica.py            el crea o l'actualitza
python3 salut-servidor/publica.py informe    què han trobat els visitants els últims 7 dies (també ho llegeix revisio/guardia.py)

Fa servir el mateix secret que el servidor d'avisos (CLOUDFLARE_API_TOKEN) i les seves funcions; la base de dades és una altra.
La clau de lectura es calcula a partir del token: si el token canvia, s'ha de tornar a publicar.
"""
import datetime as dt
import hashlib
import hmac
import json
import os
import sys
import time
import urllib.request
from collections import defaultdict
from pathlib import Path

ACI = Path(__file__).resolve().parent
sys.path.insert(0, str(ACI.parent / 'scripts'))
from avisos_servidor import AGENT, compte, crida, subdomini  # noqa: E402

NOM = 'salut-neu'
MESURES = {'lcp': 'triga a sortir', 'inp': 'triga a respondre', 'cls': 'la pàgina salta'}
MIN_ERRORS = 3          # vegades que ha de sortir un error en 7 dies perquè sigui un avís
MIN_VISITES = 30        # visites que calen per jutjar la velocitat d'una pàgina
MAX_MALAMENT = 0.25     # el criteri de Google (percentil 75) és que 3 de cada 4 visites vagin bé


def clau_llegeix(token):
    return hmac.new(token.encode(), b'salut-neu: lectura', hashlib.sha256).hexdigest()


def adreca(token, c):
    return os.environ.get('SALUT_URL') or f'https://{NOM}.{subdomini(token, c)}.workers.dev/'


def llegeix(token, url):
    req = urllib.request.Request(url, headers={'User-Agent': AGENT, 'Authorization': 'Bearer ' + clau_llegeix(token)})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)['recompte']


def publica(token, c):
    bds = [d for d in crida(token, 'GET', f'/accounts/{c}/d1/database?name={NOM}') if d['name'] == NOM]
    bd = bds[0] if bds else crida(token, 'POST', f'/accounts/{c}/d1/database', {'name': NOM, 'jurisdiction': 'eu'})
    codi = (ACI / 'servidor.mjs').read_bytes()
    meta = {'main_module': 'servidor.mjs', 'compatibility_date': '2026-01-01', 'bindings': [
        {'type': 'd1', 'name': 'BD', 'id': bd['uuid']}, {'type': 'secret_text', 'name': 'CLAU', 'text': clau_llegeix(token)}]}
    sep = 'salut' + hashlib.sha256(codi).hexdigest()[:32]
    cos = (f'--{sep}\r\nContent-Disposition: form-data; name="metadata"\r\nContent-Type: application/json\r\n\r\n{json.dumps(meta)}\r\n'
           f'--{sep}\r\nContent-Disposition: form-data; name="servidor.mjs"; filename="servidor.mjs"\r\nContent-Type: application/javascript+module\r\n\r\n'
           ).encode() + codi + f'\r\n--{sep}--\r\n'.encode()
    crida(token, 'PUT', f'/accounts/{c}/workers/scripts/{NOM}', cos, 'multipart/form-data; boundary=' + sep)
    crida(token, 'POST', f'/accounts/{c}/workers/scripts/{NOM}/subdomain', {'enabled': True})
    url = adreca(token, c)
    for intent in range(12):            # una adreça nova pot trigar uns minuts a respondre
        try:
            llegeix(token, url)
            break
        except (OSError, ValueError, KeyError) as e:
            if intent == 11:
                raise
            print(f'Encara no respon ({e})')
            time.sleep(float(os.environ.get('SALUT_ESPERA', 15)))
    print(f'Publicat. Per activar-ho, posa aquesta adreça a SALUT (comu.js): {url}')


def informe(recompte, avui):
    """(text, avisos) dels últims 7 dies."""
    des = (avui - dt.timedelta(days=7)).isoformat()
    errors, notes = defaultdict(int), defaultdict(lambda: defaultdict(int))
    for r in recompte:
        if r['dia'] <= des:
            continue
        que, pag, sis, valor = r['clau'].split('|', 3)
        if que == 'error':
            errors[valor, pag, sis] += r['n']
        else:
            notes[pag, sis, que][valor] += r['n']
    avisos = []
    text = ['### Errors i lentitud dels visitants, últims 7 dies', '']
    if not notes and not errors:
        return '\n'.join(text + ['Encara no hi ha cap dada.']), avisos
    text += ['| Error | Pàgina | Aparell | Vegades |', '|---|---|---|---|'] if errors else ['Cap error.']
    for (err, pag, sis), n in sorted(errors.items(), key=lambda e: -e[1]):
        text.append(f'| `{err}` | {pag} | {sis} | {n} |')
        if n >= MIN_ERRORS:
            avisos.append(f'{pag} ({sis}): {err}, {n} vegades')
    text += ['', '| Pàgina | Aparell | Què | Visites | Bé | Regular | Malament |', '|---|---|---|---|---|---|---|']
    for (pag, sis, que), v in sorted(notes.items()):
        n = sum(v.values())
        text.append(f'| {pag} | {sis} | {MESURES[que]} | {n} | ' + ' | '.join(f'{100 * v[x] / n:.0f} %' for x in ('be', 'regular', 'malament')) + ' |')
        if n >= MIN_VISITES and v['malament'] / n > MAX_MALAMENT:
            avisos.append(f'{pag} ({sis}): {MESURES[que]} massa en {100 * v["malament"] / n:.0f} % de {n} visites')
    return '\n'.join(text), avisos


def main():
    token = os.environ.get('CLOUDFLARE_API_TOKEN', '').strip()
    if not token:
        print('::notice::Falta el secret CLOUDFLARE_API_TOKEN: encara no hi ha comptador d\'errors i lentitud.')
        return
    c = compte(token)
    if sys.argv[1:] != ['informe']:
        publica(token, c)
        return
    text, avisos = informe(llegeix(token, adreca(token, c)), dt.datetime.now(dt.timezone.utc).date())
    print(text)
    if os.environ.get('GITHUB_STEP_SUMMARY'):
        Path(os.environ['GITHUB_STEP_SUMMARY']).write_text(text + '\n', encoding='utf-8')
    print('=====SALUT_JSON=====\n' + json.dumps({'avisos': avisos}, ensure_ascii=False) + '\n=====FI_SALUT_JSON=====')


if __name__ == '__main__':
    main()
