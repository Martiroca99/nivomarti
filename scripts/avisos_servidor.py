"""Publica el servidor d'avisos (avisos-servidor/servidor.mjs) a Cloudflare amb la seva API, sense cap dependència.

Es pot executar tants cops com calgui: crea el que falta i actualitza la resta.
  1. Troba el compte a què dona accés CLOUDFLARE_API_TOKEN.
  2. Crea la base de dades «avisos-neu», restringida a la Unió Europea, si no hi és.
  3. Registra l'adreça workers.dev del compte si encara no en té.
  4. Puja el servidor i comprova que respon.
  5. Desa l'adreça i la clau pública a dades/avisos-servidor.json (sense tocar «actiu»).

La clau amb què scripts/avisos.py s'identifica (clau_envia) es calcula a partir del mateix token: així només cal un secret.
Si es canvia el token, s'ha de tornar a executar això.
"""
import hashlib
import hmac
import json
import os
import sys
import time
import urllib.error
import urllib.request

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
API = os.environ.get('CLOUDFLARE_API', 'https://api.cloudflare.com/client/v4')
FITXER = os.path.join(ARREL, 'dades', 'avisos-servidor.json')
NOM = 'avisos-neu'
SUBDOMINIS = ['laneuenxifres', 'la-neu-en-xifres', 'neuenxifres-cat']
AGENT = 'neu-en-xifres-avisos'


def clau_envia(token):
    return hmac.new(token.encode(), b'avisos-neu: enviament', hashlib.sha256).hexdigest()


def crida(token, metode, cami, cos=None, tipus='application/json'):
    dades = json.dumps(cos).encode('utf-8') if isinstance(cos, dict) else cos
    req = urllib.request.Request(API + cami, data=dades, method=metode,
                                 headers={'Authorization': 'Bearer ' + token, 'Content-Type': tipus, 'User-Agent': AGENT})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.load(r)['result']
    except urllib.error.HTTPError as e:
        try:
            motiu = '; '.join('%s %s' % (x.get('code'), x.get('message')) for x in json.load(e).get('errors', []))
        except ValueError:
            motiu = ''
        raise RuntimeError('%s %s: %d %s' % (metode, cami.split('?')[0].replace(token, '***'), e.code, motiu)) from None


def compte(token):
    v = crida(token, 'GET', '/accounts')
    if len(v) != 1:
        raise RuntimeError('El permís ha de donar accés a un sol compte, i en dona a %d. Comprova que tingui «Account Settings: Read».' % len(v))
    return v[0]['id']


def base_dades(token, c):
    for d in crida(token, 'GET', '/accounts/%s/d1/database?name=%s' % (c, NOM)):
        if d['name'] == NOM:
            return d['uuid']
    # La restricció a la Unió Europea només es pot posar en crear-la
    return crida(token, 'POST', '/accounts/%s/d1/database' % c, {'name': NOM, 'jurisdiction': 'eu'})['uuid']


def subdomini(token, c):
    try:
        s = (crida(token, 'GET', '/accounts/%s/workers/subdomain' % c) or {}).get('subdomain')
        if s:
            return s
    except RuntimeError as e:
        print('Encara no hi ha adreça workers.dev (%s)' % e)
    error = None
    for s in SUBDOMINIS:
        try:
            return crida(token, 'PUT', '/accounts/%s/workers/subdomain' % c, {'subdomain': s})['subdomain']
        except RuntimeError as e:      # el nom ja és d'algú altre
            error = e
    raise error


def puja(token, c, bd):
    with open(os.path.join(ARREL, 'avisos-servidor', 'servidor.mjs'), 'rb') as fh:
        codi = fh.read()
    meta = {'main_module': 'servidor.mjs', 'compatibility_date': '2026-01-01', 'bindings': [
        {'type': 'd1', 'name': 'BD', 'id': bd},
        {'type': 'secret_text', 'name': 'CLAU_ENVIA', 'text': clau_envia(token)}]}
    sep = 'avisos' + hashlib.sha256(codi).hexdigest()[:32]
    cos = b''.join([
        ('--%s\r\nContent-Disposition: form-data; name="metadata"\r\nContent-Type: application/json\r\n\r\n%s\r\n' % (sep, json.dumps(meta))).encode(),
        ('--%s\r\nContent-Disposition: form-data; name="servidor.mjs"; filename="servidor.mjs"\r\nContent-Type: application/javascript+module\r\n\r\n' % sep).encode(),
        codi, ('\r\n--%s--\r\n' % sep).encode()])
    crida(token, 'PUT', '/accounts/%s/workers/scripts/%s' % (c, NOM), cos, 'multipart/form-data; boundary=' + sep)
    crida(token, 'POST', '/accounts/%s/workers/scripts/%s/subdomain' % (c, NOM), {'enabled': True})


def servidor(url, cami, clau=None, cos=None):
    cap = {'User-Agent': AGENT, 'Content-Type': 'application/json'}
    if clau:
        cap['Authorization'] = 'Bearer ' + clau
    req = urllib.request.Request(url + cami, data=None if cos is None else json.dumps(cos).encode('utf-8'), headers=cap)
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def main():
    token = os.environ.get('CLOUDFLARE_API_TOKEN', '').strip()
    if not token:
        print('::warning::Falta el secret CLOUDFLARE_API_TOKEN: no es publica res.')
        return
    c = compte(token)
    bd = base_dades(token, c)
    url = os.environ.get('AVISOS_URL') or 'https://%s.%s.workers.dev' % (NOM, subdomini(token, c))
    puja(token, c, bd)
    for intent in range(12):            # una adreça nova pot trigar uns minuts a respondre
        try:
            clau = servidor(url, '/clau')['clau']
            n = servidor(url, '/estat', clau_envia(token))['subscripcions']
            break
        except (OSError, ValueError, KeyError) as e:
            if intent == 11:
                raise
            print('Encara no respon (%s)' % e)
            time.sleep(float(os.environ.get('AVISOS_ESPERA', 15)))
    try:
        with open(FITXER, encoding='utf-8') as fh:
            abans = json.load(fh)
    except OSError:
        abans = {}
    if abans.get('clau') and abans['clau'] != clau:
        sys.exit('La clau pública ha canviat: les subscripcions fetes deixarien de funcionar. No es desa res.')
    with open(FITXER, 'w', encoding='utf-8') as fh:
        json.dump({'url': url, 'clau': clau, 'actiu': bool(abans.get('actiu'))}, fh, indent=1)
        fh.write('\n')
    print('Servidor publicat a %s · %d subscripcions' % (url, n))


if __name__ == '__main__':
    main()
