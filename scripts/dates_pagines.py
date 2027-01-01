#!/usr/bin/env python3
"""Data real de l'últim canvi de cada pàgina, per al <lastmod> del sitemap.

Google només fa cas del lastmod si és fiable. La data d'un commit no ho és: pujar un ?v= o tocar el menú canvia totes les pàgines
sense canviar-ne res del que s'hi llegeix. Aquí es guarda una empremta del que es llegeix a cada pàgina (títol, descripció i text de
<main>) i de les dades principals que el navegador hi pinta, i la data només canvia quan canvia l'empremta.

Les dates són a dades/dates_pagines.json. Només les posa al dia el robot de main (idiomes.py i llocs.py a GitHub Actions): el canvi
compta des que es publica, i així les branques no xoquen per aquest fitxer. La portada, «A la muntanya» i les fitxes tenen la data
de les dades del dia, i la hi posen scripts/llocs_pagines.py i scripts/fitxes_gruix.py.

python3 scripts/dates_pagines.py                       torna a escriure les dates desades al sitemap
python3 scripts/dates_pagines.py --historia CLON.git   refà totes les dates amb l'historial de main d'un clon
"""
import datetime as dt, hashlib, html, json, os, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = 'https://laneuenxifres.cat/'
DESAT = 'dades/dates_pagines.json'
LLENGUES = ('', 'es/', 'en/')
# Pàgina -> dades que en són el contingut principal i que pinta el navegador (la resta ja és a l'HTML)
DADES = {
    'hidrologia.html': ['dades/swe_alta.json'], 'clima.html': ['dades/web/resum_ara.json'], 'cronica.html': ['dades/croniques/index.json'],
    'laboratori.html': ['dades/web/serie_ara.json'], 'neu3d.html': ['dades/actual.json'], 'postals.html': ['dades/postals.json'],
    'validacio.html': ['dades/validacio.json', 'dades/validacio_productes.json'], 'premsa.html': ['dades/informes/index.json'],
    'com-funciona.html': [], 'glaceres.html': [], 'sobre.html': [],
    'andorra/': ['andorra/dades/actual.json'], 'arago/': ['arago/dades/actual.json'], 'luchon-navarra/': ['luchon-navarra/dades/actual.json'], 'catalunya-nord-arieja/': ['catalunya-nord-arieja/dades/actual.json'],
}
VOLATILS = {'actualitzat', 'generat', 'calibrat', 'revisat', 'properes', 'passat'}     # canvien cada cop que es torna a calcular, encara que surti el mateix


def text_pagina(src):
    """El que es llegeix a la pàgina: títol, descripció i text de <main>, sense etiquetes, scripts ni dibuixos."""
    cap = [m[1] for m in (re.search(r'<title>(.*?)</title>', src, re.S), re.search(r'<meta name="description" content="([^"]*)"', src)) if m]
    cos = re.search(r'<main\b.*</main>', src, re.S)
    cos = re.sub(r'<!--.*?-->|<(script|style|svg|template)\b.*?</\1>', ' ', cos[0] if cos else '', flags=re.S)
    return re.sub(r'\s+', ' ', html.unescape(' '.join(cap) + ' ' + re.sub(r'<[^>]+>', ' ', cos))).strip()


def neteja(x):
    if isinstance(x, dict):
        return {k: neteja(v) for k, v in x.items() if k not in VOLATILS}
    return [neteja(v) for v in x] if isinstance(x, list) else x


def fitxer(pag):
    return pag + 'index.html' if pag.endswith('/') else pag


def empremta(pag, llengua, llegeix):
    """llegeix(camí) torna el text d'un fitxer, o None si no hi és."""
    src = llegeix(llengua + fitxer(pag))
    if src is None:
        return None
    parts = [text_pagina(src)]
    for f in DADES[pag]:
        d = llegeix(f)
        parts.append(json.dumps(neteja(json.loads(d)), sort_keys=True) if d else '')
    return hashlib.md5('\n'.join(parts).encode()).hexdigest()[:12]


def del_disc(cami):
    p = os.path.join(ARREL, cami)
    return open(p, encoding='utf-8').read() if os.path.exists(p) else None


def desades():
    return json.loads(del_disc(DESAT) or '{}')


def desa(d):
    with open(os.path.join(ARREL, DESAT), 'w', encoding='utf-8') as f:
        f.write(json.dumps(d, indent=0, sort_keys=True) + '\n')


def dates():
    """{pàgina amb la llengua: 'AAAA-MM-DD'}. Al robot de main, abans hi apunta les que han canviat."""
    d = desades()
    if os.environ.get('GITHUB_ACTIONS') == 'true' and os.environ.get('GITHUB_REF') == 'refs/heads/main':
        avui, nou = dt.datetime.now(dt.timezone.utc).date().isoformat(), {}
        for pag in DADES:
            for l in LLENGUES:
                h = empremta(pag, l, del_disc)
                if h:
                    vell = d.get(l + pag)
                    nou[l + pag] = vell if vell and vell[1] == h else [avui, h]
        if nou != d:
            desa(nou)
        d = nou
    return {k: v[0] for k, v in d.items()}


def posa(sitemap):
    """Posa al text del sitemap la data de cada pàgina de DADES."""
    d = dates()

    def una(m):
        pag = m[2][len(URL):]
        return m[1] + ('<lastmod>%s</lastmod>' % d[pag] if pag in d else m[3] or '')
    return re.sub(r'(<url>\s*<loc>([^<]*)</loc>)(<lastmod>[^<]*</lastmod>)?', una, sitemap)


def historia(clon):
    git = lambda *a: subprocess.run(['git', '-C', clon, *a], capture_output=True, text=True, check=True).stdout

    def a(rev):
        def llegeix(cami):
            r = subprocess.run(['git', '-C', clon, 'show', '%s:%s' % (rev, cami)], capture_output=True, text=True)
            return r.stdout if r.returncode == 0 else None
        return llegeix

    def una(x):
        pag, l = x
        data, h0 = None, empremta(pag, l, a('HEAD'))
        for linia in filter(None, git('log', '--first-parent', '--format=%H %cI', 'HEAD', '--', l + fitxer(pag), *DADES[pag]).split('\n')):
            rev, quan = linia.split()
            if empremta(pag, l, a(rev)) != h0:
                break
            data = dt.datetime.fromisoformat(quan).astimezone(dt.timezone.utc).date().isoformat()
        return l + pag, [data, h0]
    with ThreadPoolExecutor(6) as ex:
        res = dict(x for x in ex.map(una, [(p, l) for p in DADES for l in LLENGUES]) if x[1][1])
    desa(res)


if __name__ == '__main__':
    if '--historia' in sys.argv:
        historia(sys.argv[sys.argv.index('--historia') + 1])
    p = os.path.join(ARREL, 'sitemap.xml')
    s = open(p, encoding='utf-8').read()
    open(p, 'w', encoding='utf-8').write(posa(s))
