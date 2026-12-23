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

senyal = lambda tipus, valor, unitat: {'LS_TIPO_SENAL': tipus, 'VALOR': valor, 'LS_UNID_ING': unitat, 'ULTIMA_FECHA': '2026-12-22 12:45:00'}   # noqa: E731
r = V.ebre(json.dumps({'DATOS': [
    {'CW_REMOTA_TXT': 'N011', 'TAGS': [senyal('NAGUA', '75,70', 'mm'), senyal('NIEVE', '37', 'cm')]},
    {'CW_REMOTA_TXT': 'N015', 'TAGS': [senyal('NIEVE', '', '')]}, {'CW_REMOTA_TXT': 'N001', 'TAGS': [senyal('NIEVE', '144', 'cm')]}]}))
assert [(e['nom'], e['gruix']) for e in r] == [('Aixeus', [[ts(22, 11) + 45 * 60, 37]])], r     # hora de Madrid; sense valor o fora del marc, no hi és

hor = 'NUM_POSTE;LAT;LON;ALTI;AAAAMMJJHH;NEIGETOT;QNEIGETOT\n' + ''.join(f'09285400;42.77;1.114333;2140;{h};{g};{q}\n' for h, g, q in (
    ('2026121003', 50, 9), ('2026122302', 98, 9), ('2026122303', 300, 2), ('2026122304', '', '')))
r = V.automatiques(gzip.compress(hor.encode()), {'09285400': "Port d'Aula"}, ara)
assert len(r) == 1 and r[0]['gruix'] == [[ts(23, 2), 98]] and not r[0]['manual'], r

niv = 'lat;lon;geo_id_wmo;Altitude;name;validity_time;ht_neige\n' + '\n'.join((
    '42.674167;1.791333;07972;1997;AX SAQUET;2026-12-22T10:10:00Z;0.75', '42.535167;2.021;07980;2144;FONT-ROMEU-GALINERA;2026-04-11T08:00:00Z;1.73',
    '42.778833;1.300833;07971;1384;Guzet;2026-12-22T07:32:00Z;0.34', '45.0255;6.288667;7915;2420;La Grave;2026-12-22T08:58:00Z;0.8',
    '42.7265;2.017;07976;1530;Mijanes;2026-12-22T08:00:00Z;')) + '\n'
r = V.manuals(gzip.compress(niv.encode()), ara)
assert [(e['nom'], e['gruix'][0][1], e['manual']) for e in r] == [('Ax · Saquet', 75, True)], r     # la primavera, el pla, els Alps i els buits, fora

vella = dict(V.PASTUIRA, gruix=[[ts(10, 7), 40], [ts(21, 7), 4]])
r = V.ajunta([vella], [dict(V.PASTUIRA, gruix=[[ts(22, 7), 5], [ts(22, 8), 999]])], ara)
assert r[0]['gruix'] == [[ts(21, 7), 4], [ts(22, 7), 5]], r
assert V.ajunta([dict(vella, gruix=[[ts(10, 7), 40]])], [], ara) == []
assert V.ajunta([vella], [], ara)[0]['gruix'] == [[ts(21, 7), 4]]                          # la font falla: queda l'anterior
print('Punts amb una lectura al dia: gràfic de Pastuïra, lectures velles i fonts que fallen, bé.')
