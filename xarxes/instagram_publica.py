#!/usr/bin/env python3
"""Tria el post d'Instagram que toca ara i avisa Make perquè el publiqui.

Llegeix pla.json de la branca «instagram-diari» (el paquet que fa cada matí xarxes/instagram.py), busca el post o el reel
de l'hora actual (hora de Madrid) i envia a un webhook de Make el tipus, l'adreça pública de la imatge o del vídeo i el text.
Make el publica al compte amb «Instagram for Business: Create a photo post» o «Create a reel post».

  python xarxes/instagram_publica.py --pla /tmp/pla.json --commit <sha> --repo Usuari/repo
      [--hora 13] [--post 2] [--prova]

  --hora   hora de Madrid (0-23); per defecte, l'actual
  --post   número de peça (1-4, posts i reels per ordre d'hora) que es vol publicar ara, sigui l'hora que sigui
  --prova  no envia res: només ensenya què publicaria

L'adreça del webhook es llegeix de la variable d'entorn MAKE_WEBHOOK_INSTAGRAM (un secret del repositori).
Surt amb 0 si ha enviat el post o si a aquesta hora no en toca cap; amb 1 si el paquet no és d'avui,
si la peça s'ha descartat a la revisió o si Make no accepta l'avís.
"""
import argparse
import datetime
import json
import os
import re
import sys
import urllib.error
import urllib.request
from zoneinfo import ZoneInfo

MAX_TEXT = 2200      # límit d'Instagram per al text d'un post
MAX_ETIQUETES = 5    # límit d'Instagram des del desembre del 2025


def tria(pla, avui, hora=None, post=None):
    """Retorna (peça, motiu). peça és None si no s'ha de publicar res; motiu ho explica."""
    if pla.get('dia') != avui:
        raise ValueError("el paquet és del %s i avui és %s: no es publica res" % (pla.get('dia'), avui))
    posts = [p for p in pla.get('peces', []) if p.get('tipus') in ('post', 'reel')]
    if post is not None:
        if not 1 <= post <= len(posts):
            raise ValueError('no hi ha cap post número %d (n\'hi ha %d)' % (post, len(posts)))
        peca = posts[post - 1]
    else:
        de_lhora = [p for p in posts if int(p['hora'].split(':')[0]) == hora]
        if not de_lhora:
            return None, 'a les %d h no toca cap post' % hora
        peca = de_lhora[0]
    descartades = {d['fitxer'] for d in pla.get('descartades', [])}
    if peca['fitxer'] in descartades:
        raise ValueError('la revisió automàtica ha descartat %s: no es publica' % peca['fitxer'])
    text = peca.get('text', '').strip()
    if not text:
        raise ValueError('%s no té text' % peca['fitxer'])
    if len(text) > MAX_TEXT:
        raise ValueError('el text de %s fa %d caràcters (màxim %d)' % (peca['fitxer'], len(text), MAX_TEXT))
    etiquetes = re.findall(r'(?<!\w)#\w+', text)
    if len(etiquetes) > MAX_ETIQUETES:
        raise ValueError('%s té %d etiquetes (màxim %d)' % (peca['fitxer'], len(etiquetes), MAX_ETIQUETES))
    ext = ('.mp4',) if peca['tipus'] == 'reel' else ('.jpg', '.jpeg')
    if not peca['fitxer'].lower().endswith(ext):
        raise ValueError('%s no és un %s' % (peca['fitxer'], 'MP4' if peca['tipus'] == 'reel' else 'JPEG'))
    return peca, '%s de les %s' % (peca['tipus'], peca['hora'])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--pla', required=True)
    ap.add_argument('--commit', required=True, help='commit de la branca instagram-diari (adreça fixa de la imatge)')
    ap.add_argument('--repo', required=True)
    ap.add_argument('--hora', type=int)
    ap.add_argument('--post', type=int)
    ap.add_argument('--prova', action='store_true')
    a = ap.parse_args()

    ara = datetime.datetime.now(ZoneInfo('Europe/Madrid'))
    hora = ara.hour if a.hora is None else a.hora
    pla = json.load(open(a.pla, encoding='utf-8'))
    try:
        peca, motiu = tria(pla, ara.strftime('%Y-%m-%d'), hora, a.post)
    except ValueError as e:
        print('::error::' + str(e))
        return 1
    if peca is None:
        print(motiu)
        return 0

    reel = peca['tipus'] == 'reel'
    adreca = 'https://raw.githubusercontent.com/%s/%s/%s' % (a.repo, a.commit, peca['fitxer'])
    dades = {
        'tipus': peca['tipus'],
        'image_url': '' if reel else adreca,
        'video_url': adreca if reel else '',
        'caption': peca['text'].strip(),
        'dia': pla['dia'],
        'fitxer': peca['fitxer'],
    }
    print('%s: %s' % (motiu, peca['fitxer']))
    print(adreca)
    print('---\n' + dades['caption'] + '\n---')

    # La imatge ha de ser pública: Instagram la baixa d'aquesta adreça.
    try:
        with urllib.request.urlopen(urllib.request.Request(adreca, method='HEAD'), timeout=30) as r:
            if not reel and r.headers.get('content-type') != 'image/jpeg':
                print('::error::la imatge no és un JPEG públic (%s)' % r.headers.get('content-type'))
                return 1
    except urllib.error.URLError as e:
        print('::error::no es pot llegir la imatge: %s' % e)
        return 1

    if a.prova:
        print('Prova: no s\'ha enviat res a Make.')
        return 0
    webhook = os.environ.get('MAKE_WEBHOOK_INSTAGRAM', '').strip()
    if not webhook:
        print('::error::falta el secret MAKE_WEBHOOK_INSTAGRAM')
        return 1
    req = urllib.request.Request(webhook, data=json.dumps(dades).encode('utf-8'),
                                 headers={'Content-Type': 'application/json'}, method='POST')
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            print('Make ha rebut l\'avís (%d).' % r.status)
    except urllib.error.HTTPError as e:
        # No s'ensenya l'adreça del webhook: és el secret.
        print('::error::Make ha rebutjat l\'avís (%d)' % e.code)
        return 1
    except urllib.error.URLError as e:
        print('::error::no s\'ha pogut avisar Make: %s' % type(e.reason).__name__)
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
