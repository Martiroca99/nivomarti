"""Cap número se separa de la seva unitat en canviar de línia: hi posa un espai no separable (12 cm, 50 %, 1.000 km²).

Toca els textos de les pàgines en català i els literals dels scripts que escriuen a la pantalla. El castellà i l'anglès
surten de scripts/idiomes.py (que crida html()) i d'i18n/idioma.js. Es pot passar tantes vegades com calgui.

python3 scripts/unitats.py             ho arregla
python3 scripts/unitats.py --comprova  només ho mira i falla si en queda cap
"""
import glob
import os
import re
import sys

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DUR = '\u00a0'
# «%» davant d'una lletra («35 %d») és codi; «m» seguit de ² o ³ ja és una altra unitat de la llista
UNITAT = r'(?:%(?![\w(])|(?:km²|km/h|km|m²|m³|m|cm|mm|hm³|ha|h|°C)(?![\w²³°\'’-]))'
NUM = re.compile(r'(?<=[\d½}]) (?=' + UNITAT + ')')
SIGNE = re.compile(r'(?<=[≈≥≤]) (?=[\d{−-])')
SIGNE_HTML = re.compile(r'(?<=&[lg]t;) (?=[\d−-])')
SALTA = re.compile(r'<(script|style|pre|code|textarea|svg)\b.*?</\1\s*>|<!--.*?-->|<[^>]+>', re.S | re.I)

# Textos de les dades (classes de validacio.json, motius de cota_text) que els scripts busquen lletra per lletra: han de quedar igual
DADES = {'2-10 cm', '10-30 cm', '30-100 cm', '>= 100 cm', 'el % nevat no arriba al 50 %'}
# Scripts que no escriuen text de la pàgina, que refan els fitxers de dades o que en fan per a altres programes (GPX, GeoTIFF, issues)
FORA = {'dades-web.js', 'sw.js', 'gpx-neu.js', 'gruix-geotiff.js', 'neu3d-tesseles.js', 'camp.js', 'ruta-importa.js', 'ruta-encaminador.js'}


def text(t):
    return SIGNE_HTML.sub(DUR, SIGNE.sub(DUR, NUM.sub(DUR, t)))


def html(s):
    """Només els nodes de text: ni etiquetes, ni scripts, ni codi."""
    res, i = [], 0
    for m in SALTA.finditer(s):
        res += [text(s[i:m.start()]), m.group(0)]
        i = m.end()
    return ''.join(res + [text(s[i:])])


def literals(js):
    """(inici, final) del contingut de cada cadena «'…'» o «"…"» d'un script, sense comentaris, expressions regulars ni plantilles."""
    i, n, ant, res = 0, len(js), '', []
    while i < n:
        c = js[i]
        if js.startswith('//', i):
            i = js.find('\n', i)
            if i < 0:
                break
        elif js.startswith('/*', i):
            i = js.index('*/', i) + 2
        elif c in '\'"`':
            j = i + 1
            while js[j] != c:
                j += 2 if js[j] == '\\' else 1
            if c != '`':
                res.append((i + 1, j))
            i, ant = j + 1, c
        elif c == '/' and (ant in '(,=:[!&|?{};+' or ant == '' or re.search(r'\breturn\s*$', js[max(0, i - 12):i])):
            j, classe = i + 1, False
            while classe or js[j] != '/':
                classe = (classe or js[j] == '[') and js[j] != ']'
                j += 2 if js[j] == '\\' else 1
            i, ant = j + 1, '/'
        else:
            if not c.isspace():
                ant = c
            i += 1
    return res


INICI = re.compile(r'^ (?=' + UNITAT + ')')


def script(js):
    """Dins dels literals: «{0} cm», «12 cm» i el tros que ve després d'un número (n + ' cm')."""
    res, i = [], 0
    for a, b in literals(js):
        t = js[a:b]
        if t in DADES:
            continue
        nou = SIGNE.sub(r'\\u00a0', NUM.sub(r'\\u00a0', t))
        if re.search(r'\+\s*$', js[max(0, a - 12):a - 1]):
            nou = INICI.sub(r'\\u00a0', nou)
        if re.match(r'\s*\+', js[b + 1:b + 8]):
            nou = re.sub(r'(?<=[≈≥≤]) $', r'\\u00a0', nou)
        res += [js[i:a], nou]
        i = b
    return ''.join(res + [js[i:]])


def pagina(s):
    """Text de la pàgina i scripts de dins."""
    s = html(s)
    return re.sub(r'(<script(?![^>]*\b(?:src|type)=)[^>]*>)(.*?)(</script\s*>)', lambda m: m.group(1) + script(m.group(2)) + m.group(3), s, flags=re.S)


def main():
    comprova, canvis = '--comprova' in sys.argv, []
    for p in sorted(glob.glob(os.path.join(ARREL, '*.html')) + glob.glob(os.path.join(ARREL, '*.js'))):
        if os.path.basename(p) in FORA:
            continue
        s = open(p, encoding='utf-8').read()
        nou = (pagina if p.endswith('.html') else script)(s)
        if nou != s:
            canvis.append(os.path.basename(p))
            if not comprova:
                open(p, 'w', encoding='utf-8').write(nou)
    print('Números i unitats: %d fitxers %s' % (len(canvis), 'per arreglar' if comprova else 'arreglats'), *canvis)
    return 1 if comprova and canvis else 0


if __name__ == '__main__':
    sys.exit(main())
