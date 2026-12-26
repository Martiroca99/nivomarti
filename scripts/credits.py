#!/usr/bin/env python3
"""Un sol text per a cada font de dades (i18n/credits.json), a tots els mapes, gràfics i imatges, en ca/es/en.

Ús:  python scripts/credits.py              (escriu els textos a comu.js i sota els gràfics de les pàgines en català)
     python scripts/credits.py --comprova   (no escriu res: falla si algun gràfic no diu la font o si un text no és el de credits.json)

- Als gràfics: <p class="g-fonts" data-fonts="s2 icgc"></p> dins de cada .grafic. Aquí només s'hi posen les claus; el text l'escriu
  aquest script (català), idiomes.py i regions.py (es/en i regions) i els generadors de fitxes (llocs_pagines.py, fitxes_gruix.py).
- Als mapes i a les imatges per compartir: window.credit(...) i window.credit.text(...), al bloc de comu.js que escriu aquest script.
"""
import html as htmlmod, json, os, re, sys
from html.parser import HTMLParser

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IDIOMES = ('ca', 'es', 'en')
TITOL = {'ca': 'Fonts', 'es': 'Fuentes', 'en': 'Sources'}
with open(os.path.join(ARREL, 'i18n', 'credits.json'), encoding='utf-8') as _f:
    CREDITS = json.load(_f)
FONTS, GRUPS = CREDITS['fonts'], CREDITS['grups']
ANY = '2026'          # el que surt sense JavaScript; comu.js hi posa el de les últimes dades (.cr-any)
LINIA = re.compile(r'(<p class="g-fonts"(?: id="[\w-]+")? data-fonts="([\w -]*)"[^>]*>)(.*?)(</p>)', re.S)
# A les pàgines que no carreguen comu.js el text va dins del seu JavaScript: /* credits:ca s2 dem */ 'Fonts: …'
SOLTES = re.compile(r"(/\* credits:(ca|es|en) ([\w -]+) \*/ )'((?:[^'\\]|\\.)*)'")
INICI, FI = '  // credits:inici (ho escriu scripts/credits.py a partir de i18n/credits.json: no ho editis aquí)\n', '  // credits:fi\n'
# Maneres antigues d'escriure les fonts, que no han de tornar
PROHIBIT = [
    (re.compile(r'Sentinel-2 © Copernicus|Sentinel-2 · [^\'"<]*© Copernicus|\(© Copernicus\)'), 'fes servir window.credit(\'s2\') o credits.linia'),
    (re.compile(r'Projecte 4 Estacions(?:</a>)?[^.<]{0,45}CC BY-SA'), 'la llicència del Projecte 4 Estacions és CC BY-NC-SA 4.0'),
    (re.compile(r'attribution: *[\'"](?=[^\'"])'), 'l\'atribució de les capes surt de window.credit(...)'),
]


def claus(ks):
    ks = ks.split() if isinstance(ks, str) else ks
    return [x for k in ks for x in GRUPS.get(k, [k])]


def linia(ks, l='ca'):
    """El que va dins de <p class="g-fonts">: «Fonts: …», amb l'enllaç a la llista completa de crèdits i llicències."""
    if not ks:
        return ''
    cos = ' · '.join(htmlmod.escape(FONTS[k][l], quote=False).replace('{any}', '<span class="cr-any">%s</span>' % ANY) for k in claus(ks))
    return '<a href="%scom-funciona.html#dades">%s</a>: %s' % ('' if l == 'ca' else l + '/', TITOL[l], cos)


def text(ks, l='ca', any_=ANY):
    """La mateixa línia sense enllaços ni etiquetes, per a PDF i pàgines soltes."""
    return '%s: %s' % (TITOL[l], ' · '.join(FONTS[k][l].replace('{any}', any_) for k in claus(ks)))


def paragraf(ks, l='ca'):
    return '<p class="g-fonts" data-fonts="%s">%s</p>' % (ks, linia(ks, l))


def posa(html, l='ca'):
    html = SOLTES.sub(lambda m: "%s'%s'" % (m[1], text(m[3], m[2]).replace("'", "\\'")), html)
    return LINIA.sub(lambda m: m[1] + linia(m[2], l) + m[4], html)


def anys(h, carpeta, torna=False):
    """La sèrie d'Andorra comença el novembre del 2016, un any abans que les altres: els seus crèdits ho han de dir (com fa comu.js).
    torna: el text de tot el web, que és el de credits.json i el del diccionari."""
    if carpeta != 'andorra':
        return h
    vell, nou = (2016, 2017) if torna else (2017, 2016)
    return re.sub(r'(Copernicus Sentinel(?: data)? )%d–' % vell, r'\g<1>%d–' % nou, h)


def buida(html):
    """Sense els textos: idiomes.py no els ha de buscar al diccionari."""
    return LINIA.sub(lambda m: m[1] + m[4], html)


def bloc_js():
    out = {}
    for k, x in FONTS.items():
        curt = [x[l] for l in IDIOMES]
        out[k] = [x['url'], x.get('mapa', '')] + (curt[:1] if len(set(curt)) == 1 else curt)
    files = ',\n'.join('    %s: %s' % (json.dumps(k), json.dumps(v, ensure_ascii=False)) for k, v in out.items())
    return '%s  var FONTS = {\n%s\n  }, GRUPS = %s;\n%s' % (INICI, files, json.dumps(GRUPS), FI)


def posa_js(js):
    a, b = js.index(INICI), js.index(FI) + len(FI)
    return js[:a] + bloc_js() + js[b:]


class Grafics(HTMLParser):
    """Busca els .grafic que no tenen cap línia de fonts a dins."""
    def __init__(self):   # data-fonts-dins: el text de la targeta ja diu la font amb la seva llicència (webcams)
        super().__init__()
        self.pila, self.falten = [], []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        cl = (a.get('class') or '').split()
        if tag == 'div':
            self.pila.append([self.getpos()[0], a.get('id', '')] if 'grafic' in cl and 'data-fonts-dins' not in a else None)
        if 'g-fonts' in cl and (a.get('data-fonts') or 'data-dinamic' in a):
            for x in self.pila:
                if x:
                    x[1] = None

    def handle_endtag(self, tag):
        if tag == 'div' and self.pila:
            x = self.pila.pop()
            if x and x[1] is not None:
                self.falten.append(x[0])


def arxius(*carpetes, ext='.html'):
    for c in carpetes:
        d = os.path.join(ARREL, c)
        for f in sorted(os.listdir(d)) if os.path.isdir(d) else []:
            if f.endswith(ext):
                yield os.path.join(c, f) if c else f


def llegeix(p):
    with open(os.path.join(ARREL, p), encoding='utf-8') as f:
        return f.read()


def comprova():
    mal = []
    pags = ['', 'andorra', 'arago', 'luchon-navarra', 'catalunya-nord-arieja', 'cims', 'estacions', 'refugis', 'rutes', 'gruix']
    for l in IDIOMES:
        for p in arxius(*(pags if l == 'ca' else [os.path.join(l, c) if c else l for c in pags])):
            s = llegeix(p)
            c = os.path.basename(os.path.dirname(p))
            if anys(posa(anys(s, c, torna=True), l), c) != s:
                mal.append('%s: les fonts d\'algun gràfic no són les de i18n/credits.json' % p)
            for k in {k for m in LINIA.finditer(s) for k in claus(m[2])} - set(FONTS):
                mal.append('%s: font desconeguda «%s»' % (p, k))
            g = Grafics()
            g.feed(s)
            mal += ['%s:%d: gràfic sense fonts (<p class="g-fonts" data-fonts="…">)' % (p, n) for n in g.falten]
            mal += lletja(p, s)
    for p in arxius('', ext='.js'):
        mal += lletja(p, llegeix(p))
        # Una constant ATR_… que algú ha tret i que codi nou encara fa servir deixa el mapa en blanc (neu3d.js, 25-12-2026)
        js = llegeix(p)
        mal += ['%s: %s no existeix; fes servir window.credit(...)' % (p, c) for c in sorted(set(re.findall(r'\bATR_\w+', js)) - set(re.findall(r'\b(?:const|let|var) (ATR_\w+)', js)))]
    js = llegeix('comu.js')
    if posa_js(js) != js:
        mal.append('comu.js: el bloc de crèdits no és el de i18n/credits.json')
    for x in mal[:40]:
        print('::error::' + x)
    print('Fonts: %s' % ('%d errors. Executa python scripts/credits.py, idiomes.py i regions.py' % len(mal) if mal else 'tots els gràfics i mapes les citen igual'))
    return 1 if mal else 0


def lletja(p, s):
    return ['%s:%d: «%s»: %s' % (p, s.count('\n', 0, m.start()) + 1, m[0][:60], que) for r, que in PROHIBIT for m in r.finditer(s)]


def main():
    if '--comprova' in sys.argv:
        return comprova()
    for p in list(arxius('')) + ['comu.js']:
        s = llegeix(p)
        nou = posa_js(s) if p == 'comu.js' else posa(s)
        if nou != s:
            with open(os.path.join(ARREL, p), 'w', encoding='utf-8') as f:
                f.write(nou)
            print(p, 'actualitzat')
    return 0


if __name__ == '__main__':
    sys.exit(main())
