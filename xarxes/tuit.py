"""Tuits automàtics per al compte d'X de La neu en xifres.

Dos tipus de tuit, tots dos en català i fets només amb les dades que el web ja ha calculat (cap crida a Earth Engine):
  - «imatge»: quan arriba una imatge clara nova de Sentinel-2 (dades/actual.json). Mateixes xifres que la portada i la
    targeta (targeta.py): km² nevats, % del terreny, % de l'habitual i cota de neu. Si la imatge no és d'avui diu
    «Última imatge clara · 7 des.» (la regla de comu.js, quanImatge). Si hi ha un rècord d'aquesta imatge
    (dades/records.json), s'hi afegeix. Imatges: la targeta img/og.jpg i el mapa dades/mapa_neu.jpg.
  - «cronica»: quan surt una crònica setmanal nova (dades/croniques/AAAA-MM-DD.json, cada dilluns). Títol + primeres
    frases de la crònica, amb la targeta img/og/cronica.jpg.
Mai cap previsió pròpia ni cap consell d'allaus: només el que ha vist el satèl·lit.

Cap enllaç dins del text: a l'API d'X un tuit amb enllaç costa 0,20 $ i sense, 0,015 $. L'adreça del web ja surt
dibuixada a les targetes i a la bio del compte.

L'estat (què ja s'ha publicat) és a dades/xarxes_x.json, perquè cada imatge i cada crònica es publiquin una sola vegada.

Ús:
  python xarxes/tuit.py             mostra els tuits que tocaria publicar (no publica res)
  python xarxes/tuit.py --publica   els publica (cal X_API_KEY, X_API_SECRET, X_ACCESS_TOKEN, X_ACCESS_SECRET)
  python xarxes/tuit.py --mostra    mostra els dos tuits amb les dades d'ara, encara que ja estiguin publicats
"""
import json
import os
import re
import sys
from datetime import date, datetime
from zoneinfo import ZoneInfo

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from targeta import ZONA, mostra_cota, num, respecte_habitual  # noqa: E402  (les mateixes regles que la targeta)

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ESTAT = os.path.join(ARREL, 'dades', 'xarxes_x.json')
MESOS_CURTS = ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.']
MAX = 280
ETIQUETES = '#Pirineu #neu #Sentinel2'


def llegeix(*cami):
    with open(os.path.join(ARREL, *cami), encoding='utf-8') as f:
        return json.load(f)


def avui_madrid():
    return datetime.now(ZoneInfo('Europe/Madrid')).date()


def curta(d):
    dt = date.fromisoformat(d)
    return f'{dt.day} {MESOS_CURTS[dt.month - 1]}'


def longitud(text):
    """Llargada com la compta X: els emojis i els caràcters de fora del llatí compten doble."""
    n = 0
    for c in text:
        o = ord(c)
        n += 1 if (o <= 0x10FF or 0x2000 <= o <= 0x200D or 0x2010 <= o <= 0x201F or 0x2032 <= o <= 0x2037) else 2
    return n


def tuit_imatge(avui=None):
    act = llegeix('dades', 'actual.json')
    serie = llegeix('dades', 'serie.json')
    # Com targeta.py: només 1 de novembre – 1 de juny, perquè el % de l'habitual sigui exactament el de la portada
    serie['dies'] = [d for d in serie['dies'] if int(d['data'][5:7]) >= 11 or int(d['data'][5:7]) <= 5 or d['data'][5:10] == '06-01']
    hab, terc = respecte_habitual(serie, act['data'])
    z = act['zones'][ZONA]
    avui = avui or avui_madrid()
    dies = (avui - date.fromisoformat(act['data'])).days
    cap = "Imatge d'avui de Sentinel-2" if dies <= 0 else f'Última imatge clara de Sentinel-2 · {curta(act["data"])}'
    linies = [f'❄️ Neu al Pirineu de Catalunya', cap, '']
    pct = f' ({str(z["pct_nevat"]).replace(".", ",")} % del terreny)' if z.get('pct_nevat') is not None else ''
    linies.append(f'· {num(z["neu_est_ha"] / 100, "ca")} km² nevats{pct}')
    if hab is not None:
        lo, hi = terc if terc else (85, 115)        # la regla de la portada i la targeta (judiciHabitual)
        judici = 'per sobre' if hab > hi else 'per sota' if hab < lo else 'dins la mitjana'
        linies.append(f"· {hab} % de l'habitual per a la data: {judici}")
    if mostra_cota(z) and z.get('cota'):
        linies.append(f'· Cota de neu: {num(z["cota"], "ca")} m')
    try:
        rec = llegeix('dades', 'records.json')
        if rec.get('imatge') == act['data'] and rec.get('records'):
            linies += ['', '🏆 ' + rec['records'][0]['text']['ca']]
    except (OSError, ValueError, KeyError):
        pass
    text = '\n'.join(linies)
    if longitud(text + '\n\n' + ETIQUETES) <= MAX:
        text += '\n\n' + ETIQUETES
    imatges = [os.path.join(ARREL, 'img', 'og.jpg'), os.path.join(ARREL, 'dades', 'mapa_neu.jpg')]
    return {'clau': act['data'], 'text': retalla(text), 'imatges': [i for i in imatges if os.path.exists(i)]}


def frases(paragraf):
    return [f.strip() for f in re.split(r'(?<=[.!?])\s+(?=[A-ZÀ-Ú«])', paragraf.replace('\xa0', ' ')) if f.strip()]


def tuit_cronica():
    index = llegeix('dades', 'croniques', 'index.json')
    if not index:
        return None
    darrera = max(index, key=lambda c: c['data'])
    cr = llegeix('dades', 'croniques', darrera['data'] + '.json')
    text = f'📅 Crònica de la setmana · {curta(cr["data"])}\n{cr["titol"]["ca"]}\n'
    for f in frases(cr['paragrafs']['ca'][0]):
        if longitud(text + '\n' + f + '\n\n' + ETIQUETES) > MAX:
            break
        text += '\n' + f
    if longitud(text + '\n\n' + ETIQUETES) <= MAX:
        text += '\n\n' + ETIQUETES
    img = os.path.join(ARREL, 'img', 'og', 'cronica.jpg')
    return {'clau': cr['data'], 'text': retalla(text), 'imatges': [img] if os.path.exists(img) else []}


def retalla(text):
    while longitud(text) > MAX:
        text = text[:-2].rstrip() + '…'
    return text


def publica(text, imatges):
    import requests
    from requests_oauthlib import OAuth1
    auth = OAuth1(os.environ['X_API_KEY'], os.environ['X_API_SECRET'],
                  os.environ['X_ACCESS_TOKEN'], os.environ['X_ACCESS_SECRET'])
    ids = []
    for cami in imatges[:4]:
        with open(cami, 'rb') as f:
            r = requests.post('https://api.x.com/2/media/upload', auth=auth, timeout=60,
                              files={'media': (os.path.basename(cami), f, 'image/jpeg')},
                              data={'media_category': 'tweet_image'})
        if r.status_code >= 300:
            raise SystemExit(f'Error en pujar {cami}: {r.status_code} {r.text[:500]}')
        ids.append(r.json()['data']['id'])
    cos = {'text': text}
    if ids:
        cos['media'] = {'media_ids': ids}
    r = requests.post('https://api.x.com/2/tweets', auth=auth, json=cos, timeout=60)
    if r.status_code >= 300:
        raise SystemExit(f'Error en publicar: {r.status_code} {r.text[:500]}')
    return r.json()['data']['id']


def main():
    args = set(sys.argv[1:])
    try:
        estat = llegeix('dades', 'xarxes_x.json')
    except (OSError, ValueError):
        estat = {}
    pendents, fallat = [], False
    for tipus, fes in (('imatge', tuit_imatge), ('cronica', tuit_cronica)):
        t = fes()
        if not t:
            continue
        if '--mostra' in args or estat.get(tipus) is None or t['clau'] > estat[tipus]:
            pendents.append((tipus, t))
    if not pendents:
        print('Res de nou per publicar.')
    for tipus, t in pendents:
        print(f'--- {tipus} ({t["clau"]}) · {longitud(t["text"])}/{MAX} caràcters · imatges: '
              + ', '.join(os.path.relpath(i, ARREL) for i in t['imatges']))
        print(t['text'])
        print()
        if '--publica' in args and '--mostra' not in args:
            try:
                idt = publica(t['text'], t['imatges'])
            except (SystemExit, Exception) as err:      # un error en un tuit no ha d'aturar l'altre
                print(f'::error::No s\'ha pogut publicar el tuit «{tipus}»: {err}')
                fallat = True
                continue
            print(f'Publicat: https://x.com/i/status/{idt}')
            estat[tipus] = t['clau']
            with open(ESTAT, 'w', encoding='utf-8') as f:
                json.dump(estat, f, ensure_ascii=False, indent=1)
                f.write('\n')
    if fallat:
        sys.exit(1)


if __name__ == '__main__':
    main()
