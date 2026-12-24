"""Programa a Buffer els cinc tuits del dia que ha preparat x_dia.py. Buffer fa de rellotge: les execucions de GitHub arriben
amb hores de retard, però els tuits surten a l'hora de cada franja.

  python xarxes/x_publica.py --pendents            escriu les franges d'avui que encara falten («09:00,11:30…»), o res
  python xarxes/x_publica.py --programa carpeta    les programa (cal BUFFER_API_KEY i X_IMATGES, l'adreça pública de la carpeta)
  python xarxes/x_publica.py --cua                 ensenya el que Buffer té programat i publicat (no publica res)

Si una franja ja ha passat perquè GitHub ha arribat tard, el tuit va al primer forat lliure del dia (45 minuts entre tuits, fins
a les 22.30 h). L'estat és a dades/xarxes_x.json: «dia» diu què s'ha programat cada dia i «historial», quan va sortir cada peça per
última vegada. Abans de programar res es mira què té Buffer: si l'estat no s'hagués desat, no surt cap tuit repetit.
"""
import datetime as dt
import json
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tuit  # noqa: E402
from tuit import ESTAT, buffer_canal, buffer_gql, gql, Enum  # noqa: E402
from zoneinfo import ZoneInfo  # noqa: E402

MADRID = ZoneInfo('Europe/Madrid')
HORES = ['09:00', '11:30', '14:00', '17:30', '20:30']   # les de FRANGES, a x_dia.py (la prova comprova que siguin les mateixes)
COMENCA, ACABA = dt.time(6, 30), dt.time(22, 30)        # abans de les 6.30 h no hi ha lectures del matí
MARGE, SEPARA = dt.timedelta(minutes=10), dt.timedelta(minutes=45)
MAX_CUA = 10                                            # pla gratuït de Buffer: tuits programats alhora per canal


def llegeix_estat():
    try:
        with open(ESTAT, encoding='utf-8') as f:
            return json.load(f)
    except FileNotFoundError:
        return {}


def desa_estat(estat):
    with open(ESTAT, 'w', encoding='utf-8') as f:
        json.dump(estat, f, ensure_ascii=False, indent=1)
        f.write('\n')


def a_les(ara, hora):
    return dt.datetime.combine(ara.date(), dt.time.fromisoformat(hora), MADRID)


def horari(ara, fetes, ocupades=()):
    """{franja: moment en què ha de sortir} de les franges que falten. ocupades: moments d'altres tuits del mateix dia."""
    if ara.time() < COMENCA:
        return {}
    falten = [h for h in HORES if h not in fetes]
    out = {h: a_les(ara, h) for h in falten if a_les(ara, h) >= ara + MARGE}
    presos = [a_les(ara, h) for h in HORES if a_les(ara, h) >= ara - SEPARA and (h in fetes or h in out)] + list(ocupades)
    final = dt.datetime.combine(ara.date(), ACABA, MADRID)
    t = ara.replace(second=0, microsecond=0) + MARGE
    for h in [h for h in falten if h not in out]:
        while t <= final and any(abs(t - p) < SEPARA for p in presos):
            t += dt.timedelta(minutes=5)
        if t > final:
            break
        out[h] = t
        presos.append(t)
    return out


def cua(org, canal):
    """Tuits que Buffer té programats, publicats o amb error, del més nou al més vell; si no els vol donar tots, els programats."""
    q = ('query { posts(first: %d, input: {organizationId: %s, sort: [{field: dueAt, direction: %s}], '
         'filter: {channelIds: [%s], status: [%s]}}) { edges { node { id text status dueAt } } } }')
    try:
        posts = buffer_gql(q % (50, json.dumps(org), 'desc', json.dumps(canal), 'scheduled, sent, error'))['posts']
    except SystemExit as err:
        print('::warning::Buffer no dona els tuits publicats, miro només els programats: %s' % err)
        posts = buffer_gql(q % (20, json.dumps(org), 'asc', json.dumps(canal), 'scheduled'))['posts']
    out = []
    for e in posts['edges']:
        n = e['node']
        n['quan'] = dt.datetime.fromisoformat(n['dueAt'].replace('Z', '+00:00')).astimezone(MADRID) if n.get('dueAt') else None
        out.append(n)
    return out


def puja(org, url):
    """La imatge acabada de pujar a GitHub pot trigar uns segons a ser pública: tres intents."""
    for intent in range(3):
        try:
            return tuit.buffer_puja(org, None, url)
        except SystemExit:
            if intent == 2:
                raise
            time.sleep(20)


def programa(carpeta, ara=None):
    ara = ara or dt.datetime.now(MADRID)
    avui, estat = ara.date().isoformat(), llegeix_estat()
    with open(os.path.join(carpeta, 'pla.json'), encoding='utf-8') as f:
        pla = {p['hora']: p for p in json.load(f) if p['dia'] == avui}
    org, canal = buffer_canal()
    try:
        posts = cua(org, canal['id'])
    except (SystemExit, KeyError, TypeError, ValueError) as err:
        # Sense poder mirar la cua no se sap si ja hi són: val més esperar la propera execució que repetir tuits en públic
        print('::error::No es pot llegir la cua de Buffer, no es programa res: %s' % err)
        return 1
    fets = estat.setdefault('dia', {}).setdefault(avui, {})
    vius = [p for p in posts if p['status'] != 'error']
    fallat = 0
    recents = [p for p in posts if p['quan'] and dt.timedelta(0) <= ara - p['quan'] <= dt.timedelta(hours=26)]
    print('Últimes 26 hores: %d tuits publicats.' % sum(p['status'] == 'sent' for p in recents))
    for p in recents:                                   # acaba en vermell: si no, un tuit que Buffer no publica no el veuria ningú
        if p['status'] == 'error':
            print("::error::Buffer no ha pogut publicar el tuit de les %s: %s" % (p['quan'].strftime('%d-%m %H:%M'), p['text'][:60]))
            fallat = 1
    for h, p in pla.items():                            # programats en una execució que no va poder desar l'estat
        if h not in fets and any(v['quan'] == a_les(ara, h) or v['text'].strip() == p['text'].strip() for v in vius):
            print('%s ja és a Buffer.' % h)
            fets[h] = p['clau']
    lliures = MAX_CUA - sum(p['status'] == 'scheduled' for p in vius)
    quan = horari(ara, fets, [p['quan'] for p in vius if p['quan'] and p['quan'].date() == ara.date()])
    for h, t in sorted(quan.items(), key=lambda x: x[1]):
        p = pla.get(h)
        if not p:
            print('::warning::No hi ha cap tuit preparat per a les %s' % h)
            continue
        if lliures <= 0:
            print("::warning::La cua de Buffer és plena: el tuit de les %s haurà d'esperar" % h)
            break
        try:
            actiu = puja(org, os.environ['X_IMATGES'].rstrip('/') + '/' + p['imatge'])
            idt = tuit.crea_buffer(canal['id'], p['text'], [actiu], t)
        except (Exception, SystemExit) as err:          # un error en un tuit no ha d'aturar els altres
            print("::error::No s'ha pogut programar el tuit de les %s (%s): %s" % (h, p['clau'], err))
            fallat = 1
            continue
        lliures -= 1
        fets[h] = p['clau']
        if not p['clau'].startswith('gruix-2'):         # la del gruix és nova cada dia: no cal recordar-la
            estat.setdefault('historial', {})[p['clau']] = avui
        print('%s programat per a les %s (%s, Buffer %s)' % (h, t.strftime('%H:%M'), p['clau'], idt))
        desa_estat(estat)
    for d in sorted(estat['dia'])[:-7]:
        del estat['dia'][d]
    desa_estat(estat)
    return fallat


def main():
    a = sys.argv[1:]
    if a[:1] == ['--pendents']:
        ara = dt.datetime.now(MADRID)
        print(','.join(sorted(horari(ara, llegeix_estat().get('dia', {}).get(ara.date().isoformat(), {})))))
    elif a[:1] == ['--programa'] and len(a) == 2:
        sys.exit(programa(a[1]))
    elif a[:1] == ['--cua']:
        org, canal = buffer_canal()
        for p in cua(org, canal['id']):
            print(p['status'], p['quan'], p['text'][:70].replace('\n', ' '))
    else:
        sys.exit(__doc__)


if __name__ == '__main__':
    main()
