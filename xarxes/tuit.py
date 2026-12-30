"""Tuits de novetat per al compte d'X de La neu en xifres. Els cinc de cada dia els fan x_dia.py i x_publica.py.

Dos tipus de tuit, tots dos en català i fets només amb les dades que el web ja ha calculat (cap crida a Earth Engine):
  - «imatge»: quan arriba una imatge clara nova de Sentinel-2 (dades/actual.json). Mateixes xifres que la portada i la
    targeta (targeta.py): km² nevats, % del terreny, % de l'habitual i cota de neu. Si la imatge no és d'avui diu
    «Última imatge clara · 7 des.» (la regla de comu.js, quanImatge). Si hi ha un rècord d'aquesta imatge
    (dades/records.json), s'hi afegeix. Imatges: la targeta img/og.jpg i el mapa dades/mapa_neu.jpg.
  - «cronica»: quan surt una crònica setmanal nova (dades/croniques/AAAA-MM-DD.json, cada dilluns). Títol + primeres
    frases de la crònica, amb la targeta img/og/cronica.jpg.
Mai cap previsió pròpia ni cap consell d'allaus: només el que ha vist el satèl·lit.

Es publica a través de Buffer (pla gratuït, que inclou X i la seva API): cal el secret BUFFER_API_KEY, una clau de
publish.buffer.com/settings/api del compte de Buffer on hi ha connectat el compte d'X. Les imatges es passen a Buffer
per adreça pública (raw.githubusercontent.com fixada al commit, perquè no hi hagi memòria cau d'una versió vella).
Si no hi ha BUFFER_API_KEY però sí els quatre secrets X_*, es publica directament a l'API d'X (de pagament).

Cap enllaç dins del text: a l'API d'X un tuit amb enllaç costa 0,20 $ i sense, 0,015 $, i a més així queda net.
L'adreça del web ja surt dibuixada a les targetes i a la bio del compte.

L'estat (què ja s'ha publicat) és a dades/xarxes_x.json, perquè cada imatge i cada crònica es publiquin una sola vegada.

Ús:
  python xarxes/tuit.py             mostra els tuits que tocaria publicar (no publica res)
  python xarxes/tuit.py --publica   els publica (cal BUFFER_API_KEY, o bé X_API_KEY, X_API_SECRET, X_ACCESS_TOKEN, X_ACCESS_SECRET)
  python xarxes/tuit.py --comprova  comprova la clau de Buffer i diu quin canal d'X faria servir (no publica res)
  python xarxes/tuit.py --mostra    mostra els dos tuits amb les dades d'ara, encara que ja estiguin publicats
"""
import json
import os
import re
import sys
from datetime import date, datetime
from zoneinfo import ZoneInfo

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import targeta  # noqa: E402,F401  (posa scripts/ al camí)
import nota_est  # noqa: E402
from targeta import ZONA, mostra_cota, num, posicio, respecte_habitual, text_posicio  # noqa: E402  (les mateixes regles que la targeta)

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
    if act.get('origen') == 'reserva':      # només es publica sol el càlcul habitual
        return None
    serie = llegeix('dades', 'serie.json')
    # Com targeta.py: només 1 de novembre – 1 de juny, perquè el % de l'habitual sigui exactament el de la portada
    serie['dies'] = [d for d in serie['dies'] if int(d['data'][5:7]) >= 11 or int(d['data'][5:7]) <= 5 or d['data'][5:10] == '06-01']
    hab, terc = respecte_habitual(serie, act['data'])
    z = act['zones'][ZONA]
    avui = avui or avui_madrid()
    dies = (avui - date.fromisoformat(act['data'])).days
    cap = "Imatge d'avui de Sentinel-2" if dies <= 0 else f'Última imatge clara de Sentinel-2 · {curta(act["data"])}'
    n = nota_est.nota(act)
    if n:                                       # la data que ja tenen algunes zones; el total és el de la imatge de tota l'àrea
        cap += f' ({n["curta"]})'.replace('\u00a0', ' ')
    linies = [f'❄️ Neu al Pirineu de Catalunya', cap, '']
    pct = f' ({str(z["pct_nevat"]).replace(".", ",")} % del terreny)' if z.get('pct_nevat') is not None else ''
    linies.append(f'· {num(z["neu_est_ha"] / 100, "ca")} km² nevats{pct}')
    p = posicio(serie, act['data'])
    if p:
        linies.append(f'· {text_posicio(p, "ca")} temporades en aquesta data, de més a menys neu')
    if hab is not None:
        lo, hi = terc if terc else (85, 115)        # la regla de la portada i la targeta (judiciHabitual)
        judici = 'per sobre' if hab > hi else 'per sota' if hab < lo else 'dins la mitjana'
        linies.append(f"· {hab} % de l'habitual per a la data: {judici}")
    if mostra_cota(z) and z.get('cota'):
        linies.append(f'· Cota de neu: {num(round(z["cota"] / 50) * 50, "ca")} m')
    try:
        rec = llegeix('dades', 'records.json')
        if rec.get('imatge') == act['data'] and rec.get('records'):
            frase = '🏆 ' + rec['records'][0]['text']['ca']
            if longitud('\n'.join(linies + ['', frase])) <= MAX:      # sencera o res: mai una frase tallada
                linies += ['', frase]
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
    p = cr['tipus'].index(cr['titol_de']) if cr.get('titol_de') else 0      # el paràgraf d'on surt el titular
    # Les frases que hi càpiguen amb les etiquetes. Si no n'hi cap cap (titular i primera frase llargs), la primera sense etiquetes:
    # una piulada amb només el titular no diu ni el dia de la imatge
    fr = frases(cr['paragrafs']['ca'][p])
    n = 0
    while n < len(fr) and longitud('\n'.join([text] + fr[:n + 1]) + '\n\n' + ETIQUETES) <= MAX:
        n += 1
    if not n and fr and longitud(text + '\n' + fr[0]) <= MAX:
        n = 1
    text = '\n'.join([text] + fr[:n]) if n else text.rstrip()
    if longitud(text + '\n\n' + ETIQUETES) <= MAX:
        text += '\n\n' + ETIQUETES
    img = os.path.join(ARREL, 'img', 'og', 'cronica.jpg')
    return {'clau': cr['data'], 'text': retalla(text), 'imatges': [img] if os.path.exists(img) else []}


def retalla(text):
    while longitud(text) > MAX:
        text = text[:-2].rstrip() + '…'
    return text


BUFFER_API = 'https://api.buffer.com'
BUFFER_PUJADES = 'https://uploads.buffer.com/uploads/url'
REPO = os.environ.get('GITHUB_REPOSITORY', 'Martiroca99/nivomarti')


class Enum(str):
    """Valor d'enumeració de GraphQL: s'escriu sense cometes."""


def gql(v):
    """Literal de GraphQL a partir de dades de Python."""
    if isinstance(v, Enum):
        return str(v)
    if isinstance(v, dict):
        return '{' + ', '.join(f'{k}: {gql(x)}' for k, x in v.items()) + '}'
    if isinstance(v, list):
        return '[' + ', '.join(gql(x) for x in v) + ']'
    return json.dumps(v, ensure_ascii=False)


def buffer_gql(consulta, variables=None):
    import requests
    r = requests.post(BUFFER_API, timeout=60, json={'query': consulta, 'variables': variables or {}},
                      headers={'Authorization': f'Bearer {os.environ["BUFFER_API_KEY"]}'})
    try:
        cos = r.json()
    except ValueError:
        raise SystemExit(f'Buffer ha respost {r.status_code}: {r.text[:500]}')
    if r.status_code >= 300 or cos.get('errors'):
        raise SystemExit(f'Buffer ha respost {r.status_code}: {json.dumps(cos.get("errors") or cos)[:800]}')
    return cos['data']


def buffer_canal():
    """(organització, canal d'X). BUFFER_CANAL fixa el canal si n'hi ha més d'un d'X."""
    orgs = buffer_gql('query { account { organizations { id name } } }')['account']['organizations']
    triat = os.environ.get('BUFFER_CANAL', '').strip()
    for org in orgs:
        canals = buffer_gql('query { channels(input: {organizationId: %s}) { id name service } }'
                            % json.dumps(org['id']))['channels']
        for c in canals:
            if (triat and c['id'] == triat) or (not triat and c['service'].lower() in ('twitter', 'x')):
                return org['id'], c
    vistos = ', '.join(o['name'] for o in orgs) or 'cap'
    raise SystemExit(f"No trobo cap canal d'X a Buffer (organitzacions: {vistos}). Connecta-hi el compte d'X.")


def url_publica(cami):
    """Adreça raw fixada al commit actual (git rev-parse HEAD); el fitxer ha d'estar pujat a GitHub."""
    import subprocess
    sha = subprocess.run(['git', 'rev-parse', 'HEAD'], cwd=ARREL, capture_output=True, text=True).stdout.strip()
    rel = os.path.relpath(cami, ARREL).replace(os.sep, '/')
    return f'https://raw.githubusercontent.com/{REPO}/{sha or "main"}/{rel}'


def buffer_puja(org, cami, url=None):
    """Passa una imatge a Buffer per adreça pública: la del repositori o, si es dona, «url»."""
    import requests
    cami = cami or url
    r = requests.post(BUFFER_PUJADES, timeout=120,
                      headers={'Authorization': f'Bearer {os.environ["BUFFER_API_KEY"]}'},
                      json={'url': url or url_publica(cami), 'metadata': {'name': os.path.basename(cami), 'organizationId': org}})
    if r.status_code >= 300:
        raise SystemExit(f'Error en passar {os.path.basename(cami)} a Buffer: {r.status_code} {r.text[:500]}')
    cos = r.json()
    actiu = cos.get('asset') or cos.get('data') or cos
    if not actiu.get('id'):
        raise SystemExit(f'Buffer no ha tornat cap id per a {os.path.basename(cami)}: {r.text[:500]}')
    if r.status_code == 202 or str(actiu.get('status', '')).lower() == 'processing':
        import time
        time.sleep(15)                          # imatges petites: Buffer les té a punt en pocs segons
    return actiu['id']


def crea_buffer(canal, text, actius, quan=None):
    """Crea el tuit a Buffer: ara mateix o, si «quan» és una data amb fus horari, programat."""
    entrada = {'text': text, 'channelId': canal, 'schedulingType': Enum('automatic'),
               'mode': Enum('customScheduled' if quan else 'shareNow')}
    if quan:
        entrada['dueAt'] = quan.astimezone(ZoneInfo('UTC')).strftime('%Y-%m-%dT%H:%M:%S.000Z')
    if actius:
        entrada['assets'] = [{'image': {'id': i}} for i in actius]
    # L'entrada va escrita dins la consulta (no com a variable) per no dependre del nom intern del tipus d'entrada.
    mutacio = ('mutation { createPost(input: %s) { __typename '
               '... on PostActionSuccess { post { id } } ... on MutationError { message } } }' % gql(entrada))
    res = buffer_gql(mutacio)['createPost']
    if res.get('__typename') != 'PostActionSuccess':
        raise SystemExit(f'Buffer no ha publicat: {res.get("message") or res}')
    return res['post']['id']


def publica_buffer(text, imatges):
    org, canal = buffer_canal()
    actius = [buffer_puja(org, cami) for cami in imatges[:4]]
    ara = datetime.now(ZoneInfo('Europe/Madrid'))
    # De matinada no el llegeix ningú: espera a les 8 h
    return 'buffer:' + crea_buffer(canal['id'], text, actius, ara.replace(hour=8, minute=0, second=0) if ara.hour < 8 else None)


def publica(text, imatges):
    if os.environ.get('BUFFER_API_KEY'):
        return publica_buffer(text, imatges)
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
    if '--comprova' in args:
        org, canal = buffer_canal()
        print(f"Clau de Buffer correcta. Canal d'X: {canal['name']} (id {canal['id']}, organització {org}).")
        return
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
            print(f'Publicat a Buffer (id {idt[7:]}): surt al compte d\'X en pocs segons (de matinada, a les 8 h).' if idt.startswith('buffer:')
                  else f'Publicat: https://x.com/i/status/{idt}')
            estat[tipus] = t['clau']
            with open(ESTAT, 'w', encoding='utf-8') as f:
                json.dump(estat, f, ensure_ascii=False, indent=1)
                f.write('\n')
    if fallat:
        sys.exit(1)


if __name__ == '__main__':
    main()
