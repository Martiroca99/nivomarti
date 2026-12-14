"""Comprova els enllaços del web.

- Interns (sempre): cada href/src d'una pàgina (ca, es, en, cims, estacions, rutes…) apunta a un fitxer que
  existeix al repositori, i cada #àncora a un id de la pàgina de destí. Les pàgines que llegeixen
  location.hash (muntanya.html#pica-estats, postals.html#2026-12-07…) poden rebre qualsevol àncora.
- Externs (amb --externs): cada adreça d'un altre web respon (un cop cada adreça). Només avisa: els
  webs dels altres cauen sense que nosaltres hi puguem fer res.

python3 .github/scripts/comprova_enllacos.py            # interns; surt amb 1 si n'hi ha de trencats
python3 .github/scripts/comprova_enllacos.py --externs  # també els externs
"""
import concurrent.futures
import os
import re
import sys
import urllib.error
import urllib.request
from html.parser import HTMLParser
from urllib.parse import unquote, urlsplit

ARREL = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
URL_WEB = 'https://martiroca99.github.io/nivomarti/'
SALTA = ('mailto:', 'tel:', 'data:', 'javascript:', 'blob:', '#')
# Scripts de totes les pàgines: que llegeixin location.hash no vol dir que la pàgina faci servir l'àncora com a adreça
COMUNS = {'comu.js', 'punt.js', 'raco.js', 'targeta.js', 'avisos-web.js', 'grafics.js', 'descarrega.js'}
FORA = ('/.git', '/vendor', '/node_modules', '/qualitat', '/docs')


class Pagina(HTMLParser):
    def __init__(self):
        super().__init__()
        self.enllacos, self.ids, self.base, self.scripts = [], set(), '', []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if a.get('id'):
            self.ids.add(a['id'])
        if tag == 'a' and a.get('name'):
            self.ids.add(a['name'])
        if tag == 'base' and a.get('href'):
            self.base = a['href']
        if tag == 'script' and a.get('src'):
            self.scripts.append(a['src'])
        for k in ('href', 'src'):
            v = a.get(k)
            if v and tag in ('a', 'link', 'script', 'img', 'source', 'iframe') and not (tag == 'link' and a.get('rel') in ('canonical', 'alternate')):
                self.enllacos.append(v)


def pagines():
    res = {}
    for d, _, fs in os.walk(ARREL):
        if any(x in d[len(ARREL):] for x in FORA):
            continue
        for f in fs:
            if f.endswith('.html'):
                p = os.path.join(d, f)
                pg = Pagina()
                pg.feed(open(p, encoding='utf-8', errors='replace').read())
                pg.text = open(p, encoding='utf-8', errors='replace').read()
                res[os.path.relpath(p, ARREL).replace(os.sep, '/')] = pg
    return res


def llegeix_hash(rel, pg, cache={}):
    """La pàgina (o algun dels seus scripts) llegeix location.hash: qualsevol #àncora hi és vàlida."""
    if rel not in cache:
        txt = pg.text
        for s in pg.scripts:
            f = os.path.join(ARREL, os.path.normpath(os.path.join(os.path.dirname(rel), pg.base, s.split('?')[0])))
            if os.path.exists(f) and 'vendor' not in f and os.path.basename(f) not in COMUNS and '/i18n/' not in f:
                txt += open(f, encoding='utf-8', errors='replace').read()
        cache[rel] = 'location.hash' in txt
    return cache[rel]


def interns(pags):
    trencats = []
    for rel, pg in sorted(pags.items()):
        for u in pg.enllacos:
            if '${' in u or '{{' in u or u.startswith(SALTA) or u.startswith('//'):
                continue
            if u.startswith(URL_WEB):
                u = u[len(URL_WEB) - len('/nivomarti/'):]
            elif re.match(r'^[a-z]+:', u):
                continue
            sp = urlsplit(u)
            cami = unquote(sp.path)
            if cami.startswith('/nivomarti/'):
                desti = cami[len('/nivomarti/'):]
            elif cami.startswith('/'):
                trencats.append((rel, u, 'camí absolut fora del web'))
                continue
            elif cami == '':
                desti = rel
            else:
                desti = os.path.normpath(os.path.join(os.path.dirname(rel), pg.base, cami)).replace(os.sep, '/')
            if desti.startswith('..'):
                trencats.append((rel, u, 'surt del web'))
                continue
            if desti in ('.', '') or cami.endswith('/'):
                desti = (desti.rstrip('/') + '/index.html').lstrip('./') if desti not in ('.', '') else 'index.html'
            if not os.path.exists(os.path.join(ARREL, desti)):
                trencats.append((rel, u, 'no existeix'))
                continue
            if sp.fragment and desti.endswith('.html') and desti in pags:
                dp = pags[desti]
                if sp.fragment not in dp.ids and not llegeix_hash(desti, dp):
                    trencats.append((rel, u, 'l\'àncora no existeix'))
    return trencats


def externs(pags):
    urls = set()
    for pg in pags.values():
        for u in pg.enllacos:
            u = u.replace('&amp;', '&')
            if u.startswith(('http://', 'https://')) and not u.startswith(URL_WEB) and '${' not in u:
                urls.add(u.split('#')[0])

    def prova(u):
        req = urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36',
                                                 'Accept': 'text/html,application/xhtml+xml,*/*;q=0.8', 'Accept-Language': 'ca,es;q=0.8,en;q=0.5'})
        try:
            with urllib.request.urlopen(req, timeout=25) as r:
                return u, r.status
        except urllib.error.HTTPError as e:
            return u, e.code
        except Exception as e:  # noqa: BLE001
            return u, type(e).__name__
    dolents = []
    with concurrent.futures.ThreadPoolExecutor(8) as ex:
        for u, estat in ex.map(prova, sorted(urls)):
            # 401/403/429/999: webs que no deixen entrar robots (LinkedIn, Instagram…), no vol dir que no hi siguin
            if not (isinstance(estat, int) and (estat < 400 or estat in (401, 403, 405, 429, 999))):
                dolents.append((u, estat))
    return len(urls), dolents


def main():
    pags = pagines()
    trencats = interns(pags)
    vistos = {}
    for rel, u, motiu in trencats:
        vistos.setdefault((u, motiu), []).append(rel)
    for (u, motiu), rels in sorted(vistos.items()):
        print('::error::%s → %s (%s; %d pàgines, p. ex. %s)' % (rels[0], u, motiu, len(rels), ', '.join(rels[:3])))
    print('%d pàgines, %d enllaços interns trencats' % (len(pags), len(vistos)))
    codi = 1 if vistos else 0
    if '--externs' in sys.argv:
        n, dolents = externs(pags)
        for u, e in dolents:
            print('::warning::enllaç extern que no respon: %s (%s)' % (u, e))
        print('%d adreces externes, %d no responen' % (n, len(dolents)))
    return codi


if __name__ == '__main__':
    sys.exit(main())
