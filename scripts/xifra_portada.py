#!/usr/bin/env python3
"""Escriu la xifra del dia (i la data de la imatge) a l'HTML de la portada, en català, castellà i anglès.

Perquè un cercador, o qui no executa JavaScript, la trobi a la pàgina tal com arriba del servidor: a la metadescripció i
al resum de sota el mapa (#resum-ara). Quan arriben les dades, el codi de la portada (pintaResum) hi torna a escriure les
mateixes xifres.

No calcula res ni fa servir Earth Engine: llegeix dades/avui.json, que escriu xarxes/targeta.py amb les mateixes regles
que la portada. Les plantilles són senceres en cada idioma (com RESUM_TXT d'index.html); scripts/idiomes.py crida
«neutre» abans de traduir la pàgina i «aplica» després, i així es/ i en/ no perden la xifra quan es regeneren.

Ús:
    python scripts/xifra_portada.py              # escriu index.html, es/index.html i en/index.html si han canviat
    python scripts/xifra_portada.py --comprova   # no escriu res; falla si alguna pàgina no diu el que diu avui.json
"""
import json
import os
import re
import sys

import nota_est

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ZONA = "Tota l'àrea"
PAGINES = {'ca': 'index.html', 'es': 'es/index.html', 'en': 'en/index.html'}
NB = '\u00a0'

T = {
    'ca': {
        'mesos': ['de gener', 'de febrer', 'de març', "d'abril", 'de maig', 'de juny', 'de juliol', "d'agost", 'de setembre', "d'octubre", 'de novembre', 'de desembre'],
        'data': '{d} {m} de {a}',
        'pct_t': 'del terreny per sobre de 1.000' + NB + 'm',
        'hab_t': "de l'habitual", 'hab_no': "de l'habitual (sense prou temporades)",
        'frase': "A l'última imatge clara del satèl·lit Sentinel-2, {data}, hi ha {km}" + NB + "km² de neu al Pirineu català: {pct}" + NB + "% del terreny per sobre de 1.000" + NB + "m{hab}.",
        'frase_tot': "A l'última imatge del satèl·lit Sentinel-2 que veu tot el Pirineu, {data}, hi ha {km}" + NB + "km² de neu al Pirineu català: {pct}" + NB + "% del terreny per sobre de 1.000" + NB + "m{hab}.",
        'desc_tot': "Estat de la neu al Pirineu de Catalunya, última imatge de tot el Pirineu, {data} ({est}): {km} km² de neu ({pct0} % del terreny per sobre de 1.000 m){pos}{hab}. Mapa, cota i gruix de neu estimat.",
        'frase_hab': ' i {hab}' + NB + '% de la superfície nevada habitual per aquesta data',
        'frase_pos': ' Per aquesta data, és la {lloc} més nevada de {de} temporades.', 'frase_posn': ' Per aquesta data, és la menys nevada de {de} temporades.', 'frase_pos1': ' Per aquesta data, és la més nevada de {de} temporades.',
        'desc': "Estat de la neu al Pirineu de Catalunya, imatge {data}: {km} km² de neu ({pct0} % del terreny per sobre de 1.000 m){pos}{hab}. Mapa, cota i gruix de neu estimat.",
        'desc_pos': ', {lloc} de {de} temporades de més a menys neu', 'desc_hab': " i {hab} % de l'habitual",
        'pos': '{lloc} de {de}', 'pos_t': 'temporades, de més a menys neu', 'ord': '%da',
        'reserva': ' Càlcul de reserva.',
    },
    'es': {
        'mesos': ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
        'data': '{d} de {m} de {a}',
        'pct_t': 'del terreno por encima de 1.000' + NB + 'm',
        'hab_t': 'de lo habitual', 'hab_no': 'de lo habitual (sin suficientes temporadas)',
        'frase': 'En la última imagen despejada del satélite Sentinel-2, del {data}, hay {km}' + NB + 'km² de nieve en el Pirineo catalán: el {pct}' + NB + '% del terreno por encima de 1.000' + NB + 'm{hab}.',
        'frase_tot': 'En la última imagen del satélite Sentinel-2 que ve todo el Pirineo, del {data}, hay {km}' + NB + 'km² de nieve en el Pirineo catalán: el {pct}' + NB + '% del terreno por encima de 1.000' + NB + 'm{hab}.',
        'desc_tot': 'Estado de la nieve en el Pirineo de Cataluña, última imagen de todo el Pirineo, del {data} ({est}): {km} km² de nieve ({pct0} % del terreno por encima de 1.000 m){pos}{hab}. Mapa, cota y espesor de nieve estimado.',
        'frase_hab': ' y el {hab}' + NB + '% de la superficie nevada habitual para esta fecha',
        'frase_pos': ' Para esta fecha, es la {lloc} más nevada de {de} temporadas.', 'frase_posn': ' Para esta fecha, es la menos nevada de {de} temporadas.', 'frase_pos1': ' Para esta fecha, es la más nevada de {de} temporadas.',
        'desc': 'Estado de la nieve en el Pirineo de Cataluña, imagen del {data}: {km} km² de nieve ({pct0} % del terreno por encima de 1.000 m){pos}{hab}. Mapa, cota y espesor de nieve estimado.',
        'desc_pos': ', {lloc} de {de} temporadas de más a menos nieve', 'pos': '{lloc} de {de}', 'pos_t': 'temporadas, de más a menos nieve', 'ord': '%d.ª',
        'reserva': ' Cálculo de reserva.',
        'desc_hab': ' y el {hab} % de lo habitual',
    },
    'en': {
        'mesos': ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
        'data': '{d} {m} {a}',
        'pct_t': 'of terrain above 1,000' + NB + 'm',
        'hab_t': 'of normal', 'hab_no': 'of normal (not enough seasons)',
        'frase': 'In the latest clear Sentinel-2 satellite image, from {data}, there are {km}' + NB + 'km² of snow in the Catalan Pyrenees: {pct}' + NB + '% of the terrain above 1,000' + NB + 'm{hab}.',
        'frase_tot': 'In the latest Sentinel-2 satellite image of the whole Pyrenees, from {data}, there are {km}' + NB + 'km² of snow in the Catalan Pyrenees: {pct}' + NB + '% of the terrain above 1,000' + NB + 'm{hab}.',
        'desc_tot': 'Snow conditions in the Catalan Pyrenees, latest image of the whole Pyrenees, from {data} ({est}): {km} km² of snow ({pct0} % of the terrain above 1,000 m){pos}{hab}. Snow map, snow line and estimated snow depth.',
        'frase_hab': ' and {hab}' + NB + '% of the normal snow-covered area for this date',
        'frase_pos': ' For this date, it is the {lloc} snowiest of {de} seasons.', 'frase_posn': ' For this date, it is the least snowy of {de} seasons.', 'frase_pos1': ' For this date, it is the snowiest of {de} seasons.',
        'desc': 'Snow conditions in the Catalan Pyrenees, image from {data}: {km} km² of snow ({pct0} % of the terrain above 1,000 m){pos}{hab}. Snow map, snow line and estimated snow depth.',
        'desc_pos': ', {lloc} of {de} seasons from most to least snow', 'pos': '{lloc} of {de}', 'pos_t': 'seasons, most to least snow', 'ord': 'en',
        'reserva': ' Backup calculation.',
        'desc_hab': ' and {hab} % of normal',
    },
}

# El text de la pàgina quan no hi ha xifra. La descripció en català és clau de i18n/es.json i i18n/en.json.
DESC_CA = ("Hi ha neu al Pirineu? Mira on n'hi ha i a partir de quina cota: mapa de la neu al Pirineu de Catalunya amb cada imatge "
           "del satèl·lit Sentinel-2, cota de neu per orientació i % de l'habitual.")
BUIT = {'km': '–', 'pos': '–', 'pos_t': 'temporades, de més a menys neu', 'pct': '–', 'pct_t': 'del terreny', 'hab': '–', 'hab_t': "de l'habitual", 'frase': '', 'desc': DESC_CA}


def llegeix_avui(carpeta=''):
    """avui.json del Pirineu català o d'una regió. Si no porta «est» (les zones amb una imatge més nova), el d'actual.json, si és del mateix total."""
    def llegeix(nom):
        with open(os.path.join(ARREL, carpeta, 'dades', nom), encoding='utf-8') as fh:
            return json.load(fh)
    avui = llegeix('avui.json')
    if not avui.get('est'):
        try:
            act = llegeix('actual.json')
        except FileNotFoundError:
            return avui
        if act.get('est') and act.get('data') == avui.get('data'):
            avui['est'] = act['est']
    return avui


def num(x, l):
    """Com toLocaleString a la portada: separador de milers i coma o punt decimal de l'idioma, sense zeros de més."""
    s = f'{x:,.3f}'.rstrip('0').rstrip('.')
    return s if l == 'en' else s.replace(',', '_').replace('.', ',').replace('_', '.')


def art(s, l):
    """En català, l'article davant d'un número que es llegeix «u…» o «onze…»: «l'1,4 %», «l'11 %»; si no, «el 14 %»."""
    if l != 'ca':
        return s
    return ("l'" if re.match(r'(1|11)(\D|$)', s) and not re.match(r'1\.\d', s) else 'el ') + s


def ordinal(n, l):
    if l == 'en':
        return '%d%s' % (n, 'th' if 10 <= n % 100 <= 20 else {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th'))
    return T[l]['ord'] % n


def textos(avui, l, regio=False):
    """Els textos de la portada en l'idioma l, o None si no hi ha xifra (llavors no es toca res). regio: en una altra regió, cada zona
    amb una imatge més nova pot ser d'un dia diferent (nota_est.py)."""
    z = (avui.get('zones') or {}).get(ZONA) or {}
    data = str(avui.get('data') or '')
    if z.get('km2') is None or z.get('pct_nevat') is None or not re.fullmatch(r'\d{4}-\d{2}-\d{2}', data):
        return None
    t, (a, m, d) = T[l], map(int, data.split('-'))
    hab = avui.get('habitual')
    km, pct = num(z['km2'], l), num(z['pct_nevat'], l)
    # «del 15 de desembre», però «de l'1» i «de l'11»
    quan = t['data'].format(d=('del ' + str(d) if d not in (1, 11) else "de l'%d" % d) if l == 'ca' else d, m=t['mesos'][m - 1], a=a)
    # El % de l'habitual només va a les frases quan és «per aquesta data»: dins de la temporada (1 nov. – 1 juny)
    en_temporada = m >= 11 or m <= 5 or (m, d) == (6, 1)
    amb_hab = hab is not None and en_temporada
    h, ht = ('–', t['hab_no']) if hab is None else (num(hab, l) + NB + '%', t['hab_t'])

    # Posició entre les temporades que es poden comparar aquell dia (targeta.py): va davant del % de l'habitual
    p = z.get('posicio')
    pd = {'lloc': ordinal(p['lloc'], l), 'de': p['de']} if p else {}

    # La xifra és de l'última imatge de tota l'àrea: si hi ha zones amb una de més nova, es diu tot
    nota = nota_est.nota(avui, l, regio)

    def omple(k):
        est = nota['curta'].replace(NB, ' ') if nota else ''
        return t[k + '_tot' if nota else k].format(est=est[:1].lower() + est[1:], data=quan, km=km, pct=art(pct, l), pct0=pct, pos=t[k + '_pos'].format(**pd) if p and en_temporada and k == 'desc' else '', hab=t[k + '_hab'].format(hab=art(num(hab, l), l)) if amb_hab else '')
    frase = omple('frase') + (' ' + nota['frase'] if nota else '')
    if not nota and z.get('visible') is not None and z['visible'] < 90:
        frase = frase.replace('imatge clara', 'imatge parcial').replace('imagen despejada', 'imagen parcial').replace('clear Sentinel-2', 'partial Sentinel-2')
    if p and en_temporada:
        frase += t['frase_pos1' if p['lloc'] == 1 else 'frase_posn' if p['lloc'] == p['de'] else 'frase_pos'].format(**pd)
    if avui.get('origen') == 'reserva':
        frase += t['reserva']
    return {'km': km, 'pos': t['pos'].format(**pd) if p else '–', 'pos_t': t['pos_t'], 'pct': pct + NB + '%', 'pct_t': t['pct_t'], 'hab': h, 'hab_t': ht, 'frase': frase, 'desc': omple('desc')}


def _posa(html, x):
    def canvia(patro, valor, html):
        html, n = re.subn(patro, lambda m: m.group(1) + valor + m.group(2), html, count=1, flags=re.S)
        if n != 1:
            raise ValueError("no trobo a la portada: " + patro)
        return html
    html = canvia(r'(<meta name="description" content=")[^"]*(")', x['desc'].replace('&', '&amp;').replace('"', '&quot;'), html)
    for ident, clau in (('ra-km', 'km'), ('ra-pos', 'pos'), ('ra-pct', 'pct'), ('ra-hab', 'hab')):
        html = canvia(r'(<b id="%s">)[^<]*(</b>)' % ident, x[clau], html)
    for ident, clau in (('ra-pos-t', 'pos_t'), ('ra-pct-t', 'pct_t'), ('ra-hab-t', 'hab_t')):
        html = canvia(r'(<span id="%s">)[^<]*(</span>)' % ident, x[clau], html)
    return canvia(r'(<p class="ra-frase" id="ra-frase" translate="no")(?: hidden)?>[^<]*(</p>)',
                  ('>' if x['frase'] else ' hidden>') + x['frase'], html)


def neutre(html):
    """La portada en català sense la xifra del dia (el text que té traducció al diccionari)."""
    return _posa(html, BUIT)


def aplica(html, l, avui, regio=False):
    x = textos(avui, l, regio)
    return _posa(html, x) if x else html


def diferencies(avui=None):
    """Pàgines que no diuen el que diu avui.json. Serveix també a revisio/revisio.py."""
    avui, mal = avui or llegeix_avui(), []
    for l, pag in PAGINES.items():
        with open(os.path.join(ARREL, pag), encoding='utf-8') as fh:
            html = fh.read()
        if aplica(html, l, avui) != html:
            mal.append(pag)
    return mal


def main():
    avui = llegeix_avui()
    if '--comprova' in sys.argv:
        mal = diferencies(avui)
        for pag in mal:
            print('::error::%s no porta escrita la xifra de dades/avui.json (python scripts/xifra_portada.py)' % pag)
        return 1 if mal else 0
    for l, pag in PAGINES.items():
        ruta = os.path.join(ARREL, pag)
        with open(ruta, encoding='utf-8') as fh:
            html = fh.read()
        nou = aplica(html, l, avui)
        if nou != html:
            with open(ruta, 'w', encoding='utf-8') as fh:
                fh.write(nou)
            print('Xifra del dia escrita a', pag)
    x = textos(avui, 'ca')
    print(x['desc'] if x else '::warning::avui.json no té xifra: la portada es queda com estava')
    return 0


if __name__ == '__main__':
    sys.exit(main())
