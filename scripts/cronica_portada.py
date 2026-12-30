#!/usr/bin/env python3
"""Escriu el principi de l'última crònica (data, títol i mapa) a l'HTML de cronica.html, en català, castellà i anglès.

Sense això, la pàgina arribava buida i el mapa no es començava a baixar fins que el navegador havia executat cronica.js i
llegit quatre JSON, un darrere l'altre (al mòbil, més de 4 segons). Ara la imatge ja és a la pàgina. Quan arriben les dades,
cronica.js torna a escriure el mateix i hi afegeix l'animació; si aquest HTML s'ha quedat enrere, hi posa la crònica bona.

No calcula cap xifra ni fa servir Earth Engine: llegeix dades/croniques/ i dades/timelapse/imatges.json. Els textos són els
mateixos que els de cronica.js (T). scripts/idiomes.py crida «neutre» abans de traduir la pàgina i «aplica» després.

També fa les versions lleugeres del relleu de fons (dades/timelapse/fons_<empremta>_1200.webp i _1600.webp), a partir del de
3.000 px (fons_hd.jpg). El navegador tria la que la pantalla pot ensenyar sencera; el nom canvia si canvia la imatge.

Ús: python scripts/cronica_portada.py
"""
import datetime as dt
import glob
import hashlib
import html as H
import json
import os
import re
import sys

import unitats           # número i unitat, sempre a la mateixa línia

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAGINES = {'ca': 'cronica.html', 'es': 'es/cronica.html', 'en': 'en/cronica.html'}
DIR_FONS = os.path.join(ARREL, 'dades', 'timelapse')
AMPLES = (1200, 1600)
QUALITAT = 84
SIZES = '(max-width: 600px) calc(100vw - 66px), (max-width: 1000px) calc(100vw - 80px), 900px'

# Els mateixos textos i formats de data que cronica.js (toLocaleDateString)
T = {
    'ca': {'setmana': 'Setmana del {0} al {1}', 'img': 'Imatge Sentinel-2 · {0}', 'imgE': "Sentinel-2 · {0}<em class=\"cr-e\">a l'est, {1}</em>", 'nova': 'sense imatge nova', 'neu': 'Neu', 'stories': 'Mira-la en stories',
           'mesos': ['de gener', 'de febrer', 'de març', 'd’abril', 'de maig', 'de juny', 'de juliol', 'd’agost', 'de setembre', 'd’octubre', 'de novembre', 'de desembre'],
           'curts': ['de gen.', 'de febr.', 'de març', 'd’abr.', 'de maig', 'de juny', 'de jul.', 'd’ag.', 'de set.', 'd’oct.', 'de nov.', 'de des.'],
           'dies': ['dl.', 'dt.', 'dc.', 'dj.', 'dv.', 'ds.', 'dg.'], 'llarga': '{d} {m} del {a}'},
    'es': {'setmana': 'Semana del {0} al {1}', 'img': 'Imagen Sentinel-2 · {0}', 'imgE': 'Sentinel-2 · {0}<em class="cr-e">en el este, {1}</em>', 'nova': 'sin imagen nueva', 'neu': 'Nieve', 'stories': 'Mírala en stories',
           'mesos': ['de enero', 'de febrero', 'de marzo', 'de abril', 'de mayo', 'de junio', 'de julio', 'de agosto', 'de septiembre', 'de octubre', 'de noviembre', 'de diciembre'],
           'curts': ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'],
           'dies': ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'], 'llarga': '{d} {m} de {a}'},
    'en': {'setmana': 'Week of {0}–{1}', 'img': 'Sentinel-2 image · {0}', 'imgE': 'Sentinel-2 · {0}<em class="cr-e">east, {1}</em>', 'nova': 'no new image', 'neu': 'Snow', 'stories': 'View as stories',
           'mesos': ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
           'curts': ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'],
           'dies': ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], 'llarga': '{d} {m} {a}'},
}
# La mateixa icona que SVG.play de cronica.js
PLAY = ('<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" stroke-width="1.8"/>'
        '<path d="M10 8.5 L15.5 12 L10 15.5 Z" fill="currentColor"/></svg>')

# La pàgina sense crònica escrita (el que hi ha a cronica.html abans d'«aplica»)
CAP_BUIT = '<p class="cr-data etiqueta" id="cr-data">Carregant…</p>\n    <h2 class="cr-titol" id="cr-titol"></h2>\n    '
FILM_BUIT = '<figure class="cr-film espera" id="cr-film"><div class="cr-film-marc"></div><div class="cr-film-reserva"></div></figure>'
RE_CAP = re.compile(r'<p class="cr-data[^"]*" id="cr-data".*?(?=<figure class="cr-film)', re.S)
RE_FILM = re.compile(r'<figure class="cr-film[^>]*id="cr-film".*?</figure>', re.S)


def llegeix(*cami):
    with open(os.path.join(ARREL, *cami), encoding='utf-8') as fh:
        return json.load(fh)


def llarga(iso, l):
    a, m, d = map(int, iso.split('-'))
    return T[l]['llarga'].format(d=d, m=T[l]['mesos'][m - 1], a=a)


def curta(iso, l):
    _, m, d = map(int, iso.split('-'))
    return '%d %s' % (d, T[l]['curts'][m - 1])


def setmana(iso, l):
    """«Setmana del 21 al 28 de desembre del 2026» per a la crònica del dilluns 28: els set dies d'abans (setm() de cronica.js).
    Si canvia l'any, cada data porta el seu: «del 28 de desembre del 2026 al 4 de gener del 2027»."""
    a = (dt.date.fromisoformat(iso) - dt.timedelta(7)).isoformat()
    igual = a[:7] == iso[:7]
    t = T[l]['setmana'].format(int(a[8:]) if igual else llarga(a, l) if a[:4] != iso[:4] else '%d %s' % (int(a[8:]), T[l]['mesos'][int(a[5:7]) - 1]), llarga(iso, l)).replace('\u2019', "'")
    if l == 'en' and not igual:
        t = t.replace('–', ' – ')
    return re.sub(r"\b(d?e|a)l (11?) (?=al |de |d['’])", lambda m: ('' if m[1] == 'e' else m[1] + ' ') + "l'" + m[2] + ' ', t) if l == 'ca' else t


def dia_set(iso, l):
    return T[l]['dies'][dt.date.fromisoformat(iso).weekday()]


def fons():
    """L'etiqueta <img> del relleu: les versions lleugeres si hi són; si no, la de sempre. Prioritat baixa: que l'estil arribi
    abans (amb la normal, la primera pintada es feia 0,25 s més tard i el mapa no sortia abans)."""
    prefix = 'dades/timelapse/fons_%s_' % empremta()
    fets = [(w, prefix + '%d.webp' % w) for w in AMPLES if os.path.exists(os.path.join(ARREL, prefix + '%d.webp' % w))]
    src = 'src="dades/timelapse/fons.jpg"'
    if fets:
        srcset = ', '.join('%s %dw' % (f, w) for w, f in fets) + ', dades/timelapse/fons_hd.jpg 3000w'
        src = 'srcset="%s" sizes="%s" src="%s"' % (srcset, SIZES, fets[-1][1])
    return '<img class="cr-film-fons" fetchpriority="low" %s alt="" decoding="async">' % src


def empremta():
    with open(os.path.join(DIR_FONS, 'fons_hd.jpg'), 'rb') as fh:
        return hashlib.sha256(fh.read()).hexdigest()[:8]


def fes_fons():
    from PIL import Image
    nous = [os.path.join(DIR_FONS, 'fons_%s_%d.webp' % (empremta(), w)) for w in AMPLES]
    if not all(map(os.path.exists, nous)):
        with Image.open(os.path.join(DIR_FONS, 'fons_hd.jpg')) as im:
            im = im.convert('RGB')
            for w, f in zip(AMPLES, nous):
                im.resize((w, round(w * im.height / im.width)), Image.LANCZOS).save(f, quality=QUALITAT, method=6)
    for f in glob.glob(os.path.join(DIR_FONS, 'fons_*_*.webp')):
        if f not in nous:
            os.remove(f)


def mapa(c):
    """(el fotograma de la crònica, si és l'únic mapa que hi surt), amb la mateixa regla que film() de cronica.js: l'última imatge
    sola de la temporada fins aquell dilluns, i només si és la del text; amb l'est de la seva imatge més nova si n'hi ha el mapa
    («base»). (None, True) si no n'hi ha."""
    fi = c['data']
    t0 = '%d-10-01' % (int(fi[:4]) - (fi[5:] < '10-01'))
    cat, x = llegeix('dades', 'timelapse', 'imatges.json'), c.get('xifres') or {}
    ims = sorted((e for e in cat.get('imatges', []) if e.get('f') and t0 <= e['d'] <= fi), key=lambda e: e['d'])
    if not ims or ims[-1]['d'] != x.get('imatge'):
        return None, True
    est = [e for e in cat.get('est', []) if e.get('f') and e['d'] == (x.get('est') or {}).get('data') and e.get('base') == x['imatge']]
    ini = (dt.date.fromisoformat(fi) - dt.timedelta(7)).isoformat()
    return est[0] if est else ims[-1], not est and (len(ims) == 1 or ims[-1]['d'] <= ini)


def neutre(html):
    return posa(html, CAP_BUIT, FILM_BUIT)


def aplica(html, l):
    """La pàgina en l'idioma l amb l'última crònica escrita (sense cap crònica, com estava)."""
    index = llegeix('dades', 'croniques', 'index.json')
    if not index:
        return html
    c, t = llegeix('dades', 'croniques', index[0]['data'] + '.json'), T[l]
    cap = ('<p class="cr-data etiqueta" id="cr-data" data-dia="%s"><span translate="no">%s</span></p>\n    <h2 class="cr-titol" id="cr-titol" translate="no">%s</h2>\n    '
           '<button type="button" id="cr-st-obre" class="m-comparteix cr-st-obre" translate="no">%s<span>%s</span></button>\n    ') % (
        c['data'], H.escape(setmana(c['data'], l)), H.escape(c['titol'].get(l) or c['titol']['ca']), PLAY, t['stories'])
    m, sol = mapa(c)
    film = FILM_BUIT
    if m:
        # L'est té una imatge més nova que no surt al mapa: no es diu «sense imatge nova» i, si només hi ha un mapa, tampoc el dia
        # de la crònica, que semblaria el del mapa (com pinta() de cronica.js)
        est = 'base' not in m and (c.get('xifres') or {}).get('est')
        dia = '%s %s' % (dia_set(c['data'], l), curta(c['data'], l)) + ('' if m['d'] == c['data'] or est else ' <small>· %s</small>' % t['nova'])
        amaga = est and sol
        film = ('<figure class="cr-film espera" id="cr-film" translate="no"><div class="cr-film-marc">%s'
                '<img class="cr-film-capa vis" fetchpriority="low" src="%s" alt="" decoding="async">'
                '<span class="cr-film-dia%s"%s>%s</span><span class="cr-film-font">%s</span><span class="cr-film-ll"><i></i>%s</span>'
                '</div><div class="cr-film-reserva"></div></figure>') % (
            fons(), H.escape(m['f']), '' if m['d'] == c['data'] else ' vell', ' hidden' if amaga else '', dia,
            t['imgE'].format(curta(m['base'], l), curta(m['d'], l)) if 'base' in m else t['img'].format(curta(m['d'], l)), t['neu'])
    return posa(html, unitats.html(cap), film)


def posa(html, cap, film):
    for re_, nou in ((RE_CAP, cap), (RE_FILM, film)):
        html, n = re_.subn(lambda _: nou, html, count=1)
        if n != 1:
            raise ValueError('no trobo a cronica.html: ' + re_.pattern)
    return html


def main():
    fes_fons()
    for l, pag in PAGINES.items():
        ruta = os.path.join(ARREL, pag)
        with open(ruta, encoding='utf-8') as fh:
            html = fh.read()
        nou = aplica(html, l)
        if nou != html:
            with open(ruta, 'w', encoding='utf-8') as fh:
                fh.write(nou)
            print('Última crònica escrita a', pag)
    return 0


if __name__ == '__main__':
    sys.exit(main())
