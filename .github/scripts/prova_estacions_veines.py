"""Prova de scripts/estacions_veines.py sense xarxa: gràfic de Pastuïra, lectures velles, valors buits i fonts que fallen."""
import gzip
import io
import json
import sys
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from PIL import Image, ImageDraw

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'scripts'))
import estacions_veines as V  # noqa: E402
import gruix_pastuira as P  # noqa: E402

ara = datetime(2026, 12, 23, 9, tzinfo=timezone.utc)
ts = lambda d, h: int(datetime(2026, 12, d, h, tzinfo=timezone.utc).timestamp())   # noqa: E731


def grafic(barres, linies=5):
    """Un gràfic com els de l'ICGC: eix de 0 a 180 cm, de l'1 de novembre a l'1 de juny."""
    im = Image.new('RGB', (870, 525), 'white')
    d = ImageDraw.Draw(im)
    for k in range(1, linies + 1):
        for x in range(86, 867, 7):
            d.line((x, 36 + round(388 * k / 6), x + 4, 36 + round(388 * k / 6)), fill=(190, 190, 190))
    for dia, cm in barres.items():
        i, dalt = (dia - date(2026, 11, 1)).days, 424.4 - cm * 388 / 180
        x0, x1 = 86 + 781 * i / 212, 86 + 781 * (i + 1) / 212
        d.rectangle((round(x0), int(dalt) + 1, round(x1) - 1, 423), fill=P.BARRA)
        f = 1 - dalt % 1
        d.line((round(x0), int(dalt), round(x1) - 1, int(dalt)), fill=tuple(round(255 - (255 - c) * f) for c in P.BARRA))
    d.line((81, 36, 867, 36), fill=(134, 134, 134))
    d.line((81, 424, 867, 424), fill=(134, 134, 134))
    d.line((86, 36, 86, 424), fill=(134, 134, 134))
    b = io.BytesIO()
    im.save(b, 'PNG')
    return b.getvalue()


quan = datetime(2026, 12, 22, 11, 29, tzinfo=timezone.utc)
barres = {date(2026, 11, 3): 2, date(2026, 12, 20): 57, date(2026, 12, 21): 150, date(2026, 12, 22): 5}
assert P.llegeix(Image.open(io.BytesIO(grafic(barres))), 2026) == barres
assert P.ultima(grafic(barres), quan) == (ts(22, 7), 5)                                   # les 8 h de Madrid
assert P.ultima(grafic(barres), quan + timedelta(days=1)) is None                          # avui no hi ha barra: no se sap si és 0
for dolent in (grafic(barres, 3), grafic({}, 0)):
    try:
        P.ultima(dolent, quan)
        raise SystemExit('un gràfic amb un altre eix no s\'ha de llegir')
    except ValueError:
        pass

hor = 'NUM_POSTE;NOM_USUEL;LAT;LON;ALTI;AAAAMMJJHH;NEIGETOT;QNEIGETOT\n' + ''.join(f"09285400;PORT D'AULA-NIVOSE;42.77;1.114333;2140;{h};{g};{q}\n" for h, g, q in (
    ('2026121003', 50, 9), ('2026122302', 98, 9), ('2026122303', 300, 2), ('2026122304', '', ''))) + '\n'.join((
        '09032403;AX SAQUET;42.674167;1.791333;1997;2026122212;75;9', '09032403;AX SAQUET;42.674167;1.791333;1997;2026122306;80;9',
        '65138401;Cauterets -S-;42.8855;-0.163667;1955;2026122306;125;9', '64024001;BIARRITZ;43.469;-1.534;71;2026122306;0;9')) + '\n'
r = V.departament(gzip.compress(hor.encode()), {'09285400': "Port d'Aula"}, ara)
assert [(e['nom'], e['manual'], e['gruix']) for e in r] == [("Port d'Aula", False, [[ts(23, 2), 98]]), ('Ax · Saquet', True, [[ts(22, 12), 75], [ts(23, 6), 80]])], r
horaris = r

lloc = {'lat': 42.555, 'lon': 0.5431, 'alt': 2374, 'ubi': 'CERLER, COGULLA'}
obs = [{**lloc, 'idema': '9839V', 'fint': '2026-12-23T08:00:00+0000', 'nieve': 23.8}, {**lloc, 'idema': '9839V', 'fint': '2026-12-23T09:00:00', 'ta': -4.5},
       {**lloc, 'alt': 1100, 'idema': '9838B', 'fint': '2026-12-23T08:00:00+0000', 'nieve': 3.0},
       {**lloc, 'lat': 40.8, 'idema': '2462', 'fint': '2026-12-23T08:00:00+0000', 'nieve': 9.0}]
r = V.aemet(json.dumps(obs).encode())
assert [(e['nom'], e['font'], e['gruix']) for e in r] == [('Cerler-Cogulla', 'aemet', [[ts(23, 8), 24]])], r     # sense «nieve» no és un 0
assert V.aemet(json.dumps(obs[1:]).encode()) == []

senyal = lambda codi, valor: {'senal': codi, 'valor': valor, 'unidades': 'cm', 'fecha': '22/12/2026 12:45', 'tendencia': 'estable'}   # noqa: E731
r = V.saih(json.dumps([senyal('N011Z02NIEVE', '37,4'), senyal('N006Z02NIEVE', 0), senyal('N010Z02NIEVE', None), senyal('N015Z02NIEVE', ''),
                       senyal('N011Z01NAGUA', '75,7'), senyal('N001Z02NIEVE', '144')]).encode())
assert [(e['nom'], e['font'], e['gruix']) for e in r] == [('Aixeus', 'che', [[ts(22, 11) + 45 * 60, 37]]), ('Ordiceto', 'che', [[ts(22, 11) + 45 * 60, 0]])], r
try:
    V.saih(b'{"error": "clau no valida"}')
    raise SystemExit("un error de l'API no s'ha de prendre com una llista buida")
except ValueError:
    pass

def taula(clau, dies, gruix):
    f = lambda et, v, t: '<tr>\n<%s class="x">%s</%s>' % (t, et, t) + ''.join(f'<{t} class="text-center">\n {x} </{t}>' for x in v) + '</tr>'   # noqa: E731
    return f'<div id="collapse{clau}" class="collapse"><table class="table"><thead>{f("", dies, "th")}</thead><tbody>{f("Temp. max ºC", dies, "td")}{f("Espesores cm.", gruix, "td")}</tbody></table></div>'


dies = ['23/12/2026', '22/12/2026', '21/12/2026']
pagina = taula('goriz', dies, ['', '19', '0']) + taula('angelorus', dies, ['-30', '20', '-']) + taula('rabadaynavarro', dies, [1, 2, 3]) + taula('estos', dies, [5, 6])
r = V.refugis(pagina.encode())
assert [(e['codi'], e['font'], e['manual'], e['gruix']) for e in r] == [      # buit, text i negatiu no són 0; columnes que no quadren, fora
    ('fam-goriz', 'fam', True, [[ts(21, 9), 0], [ts(22, 9), 19]]), ('fam-angelorus', 'fam', True, [[ts(22, 9), 20]])], r
try:
    V.refugis(b'<html>manteniment</html>')
    raise SystemExit("una pàgina sense taules no s'ha de prendre com una llista buida")
except ValueError:
    pass
assert V.toca_refugis(ara, 0) and V.toca_refugis(ara, ts(22, 11)) and not V.toca_refugis(ara, ts(22, 13))     # ara són les 10 h de Madrid
assert V.toca_refugis(ara + timedelta(hours=4), ts(22, 13)) and not V.toca_refugis(ara + timedelta(hours=9), ts(23, 12))

niv = 'lat;lon;geo_id_wmo;Altitude;name;validity_time;ht_neige\n' + '\n'.join((
    '42.674167;1.791333;07972;1997;AX SAQUET;2026-12-22T10:10:00Z;0.75', '42.535167;2.021;07980;2144;FONT-ROMEU-GALINERA;2026-04-11T08:00:00Z;1.73',
    '42.778833;1.300833;07971;1384;Guzet;2026-12-22T07:32:00Z;0.34', '45.0255;6.288667;7915;2420;La Grave;2026-12-22T08:58:00Z;0.8',
    '42.7265;2.017;07976;1530;Mijanes;2026-12-22T08:00:00Z;')) + '\n'
r = V.manuals(gzip.compress(niv.encode()), ara)
assert [(e['nom'], e['gruix'][0][1], e['manual']) for e in r] == [('Ax · Saquet', 75, True)], r     # la primavera, el pla, els Alps i els buits, fora

r = V.ajunta([], V.mateix_codi(r + horaris), ara)      # la mateixa estació als dos fitxers: un sol punt, amb l'hora exacta si se sap
assert [(e['codi'], e['gruix']) for e in r] == [('mf07972', [[ts(22, 10) + 600, 75], [ts(23, 6), 80]]), ('09285400', [[ts(23, 2), 98]])], r

vella = dict(V.PASTUIRA, gruix=[[ts(10, 7), 40], [ts(21, 7), 4]])
r = V.ajunta([vella], [dict(V.PASTUIRA, gruix=[[ts(22, 7), 5], [ts(22, 8), 999]])], ara)
assert r[0]['gruix'] == [[ts(21, 7), 4], [ts(22, 7), 5]], r
assert V.ajunta([dict(vella, gruix=[[ts(10, 7), 40]])], [], ara) == []
assert V.ajunta([vella], [], ara)[0]['gruix'] == [[ts(21, 7), 4]]                          # la font falla: queda l'anterior
print('Punts amb una lectura al dia: gràfic de Pastuïra, lectures velles i fonts que fallen, bé.')
