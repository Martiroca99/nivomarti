#!/usr/bin/env python3
"""El sitemap: XML vàlid, cap adreça repetida, totes les pàgines indexables en els tres idiomes, i dates que no menteixen.

python3 .github/scripts/prova_sitemap.py
"""
import collections, datetime as dt, os, re, subprocess, sys
import xml.etree.ElementTree as ET

ARREL = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ARREL, 'scripts'))
import dates_pagines as D

S, X = '{http://www.sitemaps.org/schemas/sitemap/0.9}', '{http://www.w3.org/1999/xhtml}'
errors = []


def mira(ok, text):
    if not ok:
        errors.append(text)


urls = ET.parse(os.path.join(ARREL, 'sitemap.xml')).getroot().findall(S + 'url')
locs = [u.find(S + 'loc').text for u in urls]
mira(not (rep := [k for k, n in collections.Counter(locs).items() if n > 1]), 'adreces repetides: %s' % rep)
dema = (dt.datetime.now(dt.timezone.utc).date() + dt.timedelta(1)).isoformat()
for u, loc in zip(urls, locs):
    data = u.findtext(S + 'lastmod') or ''
    mira(re.fullmatch(r'\d{4}-\d\d-\d\d', data) and data <= dema, '%s: lastmod «%s»' % (loc, data))
    alt = {a.get('hreflang'): a.get('href') for a in u.findall(X + 'link')}
    mira(set(alt) == {'ca', 'es', 'en'} and loc in alt.values() and all(a in locs for a in alt.values()), '%s: versions en altres idiomes %s' % (loc, alt))

# Les pàgines indexables són les que tenen canonical cap a elles mateixes i no porten noindex
canoniques = set()
for f in subprocess.check_output(['git', 'ls-files', '*.html'], cwd=ARREL, text=True).split():
    cap = open(os.path.join(ARREL, f), encoding='utf-8', errors='ignore').read().split('</head>')[0]
    m = re.search(r'<link rel="canonical" href="([^"]+)"', cap)
    if m and not re.search(r'<meta name="robots" content="[^"]*noindex', cap) and m[1] == D.URL + re.sub(r'(^|/)index\.html$', r'\1', f):
        canoniques.add(m[1])
mira(not (canoniques - set(locs)), 'pàgines que falten: %s' % sorted(canoniques - set(locs))[:10])
mira(not (set(locs) - canoniques), 'adreces que no són cap pàgina indexable: %s' % sorted(set(locs) - canoniques)[:10])

# La data només canvia si canvia el que es llegeix: ni ?v=, ni el menú, ni una dada recalculada que surt igual
P, dada = open(os.path.join(ARREL, 'hidrologia.html'), encoding='utf-8').read(), '{"actualitzat": "%s", "x": %d}'
emp = lambda html, d: D.empremta('hidrologia.html', '', lambda c: html if c.endswith('.html') else d)
base = emp(P, dada % ('ahir', 1))
mira(base == emp(re.sub(r'\?v=\w+', '?v=zz', P).replace('<nav', '<nav data-x="1"', 1), dada % ('avui', 1)), "l'empremta canvia per un ?v= o una hora de càlcul")
mira(base != emp(P.replace('</main>', '<p>Text nou</p></main>'), dada % ('ahir', 1)), "l'empremta no veu un text nou")
mira(base != emp(P, dada % ('ahir', 2)), "l'empremta no veu una dada nova")

for x in errors:
    print('::error::Sitemap: ' + x)
print('%d adreces al sitemap, %d errors' % (len(locs), len(errors)))
sys.exit(bool(errors))
