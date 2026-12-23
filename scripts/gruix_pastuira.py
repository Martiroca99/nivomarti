"""Gruix de neu de Pastuïra (2.000 m, Ter-Freser), llegit del gràfic que publica l'ICGC.

Pastuïra és una estació manual de l'ICGC: una lectura cada matí a les 8 h. L'ICGC no en dona la xifra, només la barra del
dia en un gràfic (InfoGruixNEU). Aquí se'n mesura l'alçada en píxels: l'eix va de 0 a 180 cm i cada píxel fa mig centímetre; la
vora mig acolorida de dalt de la barra dona la fracció de píxel, i surt el centímetre exacte.
Comprovació: qualitat/gruix/comprova_grafic_icgc.py. Si el gràfic no és com s'espera, no es dona cap valor.
"""
import io
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

URL = 'https://app.icgc.cat/allauscomact/gruixos/gruixos%s_%s.png'
EIX = 180                    # cm a dalt de l'eix de Pastuïra (el mateix a tots els gràfics comprovats, del 2012 al 2026)
BARRA = (149, 179, 215)      # color de les barres de la temporada


def temporada(dia):
    a = dia.year if dia.month >= 9 else dia.year - 1
    return a, '%02d%02d' % (a % 100, (a + 1) % 100)


def quadre(im):
    """(esquerra, dalt, dreta, baix) de l'àrea del gràfic, en píxels, o None si no té la forma esperada."""
    w, h = im.size
    p = im.load()

    def tram(y):
        """El tram seguit de píxels no blancs més llarg de la fila."""
        millor, ini = (0, 0), None
        for x in range(w + 1):
            ple = x < w and min(p[x, y]) < 225
            if ple and ini is None:
                ini = x
            elif not ple and ini is not None:
                millor, ini = max(millor, (x - ini, ini)), None
        return millor
    files = [(y, *tram(y)) for y in range(h)]
    llargues = [(y, n, x) for y, n, x in files if 0.7 * w < n < 0.97 * w]
    if len(llargues) < 2:
        return None
    dalt, n, x = llargues[0]
    baix = llargues[-1][0]
    if not 0.6 * h < baix - dalt < 0.85 * h:
        return None
    # La fila de dalt comença a la marca de l'eix, uns píxels a l'esquerra: l'eix és la primera columna plena de dalt a baix
    for c in range(x, x + 15):
        if sum(min(p[c, y]) < 225 for y in range(dalt, baix)) > 0.95 * (baix - dalt):
            return c, dalt, x + n - 1, baix
    return None


def linies(im, q):
    """Quantes línies horitzontals de quadrícula hi ha entre dalt i baix, i si estan a la mateixa distància."""
    x0, y0, x1, y1 = q
    p = im.load()
    n = 0
    for k in range(1, 6):
        y = y0 + (y1 - y0) * k / 6
        gris = max(sum(1 for x in range(x0 + 3, x1 - 3) if p[x, yy] != (255, 255, 255)) for yy in range(round(y) - 1, round(y) + 2))
        n += gris > 0.4 * (x1 - x0)
    return n


def llegeix(im, any0, eix=EIX, mesos=(11, 6), quadricula=True):
    """{dia: cm} de totes les barres de la temporada any0-any0+1. Un dia sense barra no hi surt: pot ser zero o no tenir dada.
    mesos: el gràfic va del dia 1 del primer al dia 1 del segon."""
    im = im.convert('RGB')
    q = quadre(im)
    if not q or (quadricula and linies(im, q) < 5):
        raise ValueError("el gràfic de l'ICGC no té la forma esperada")
    x0, y0, x1, y1 = q
    ini, fi = date(any0, mesos[0], 1), date(any0 + 1, mesos[1], 1)
    p, n, dies = im.load(), (fi - ini).days, {}
    for i in range(n):
        x = round(x0 + (x1 - x0) * (i + 0.5) / n)
        ys = [y for y in range(y0 + 1, y1) if sum(abs(a - b) for a, b in zip(p[x, y], BARRA)) < 10]
        if ys:
            vora = min(1, (255 - p[x, ys[0] - 1][0]) / (255 - BARRA[0]))      # part acolorida del píxel de sobre
            dies[ini + timedelta(days=i)] = round((y1 + 0.4 - ys[0] + vora) * eix / (y1 - y0))
    return dies


def ultima(dades, modificat):
    """(instant de la lectura, cm) de l'última barra, o None. modificat: quan ha canviat el fitxer. El gràfic es refà cada
    matí: si l'última barra no és d'aquell dia, el gruix pot ser zero o faltar la dada, i no se sap quina de les dues."""
    from PIL import Image
    dia = modificat.astimezone(ZoneInfo('Europe/Madrid')).date()
    dies = llegeix(Image.open(io.BytesIO(dades)), temporada(dia)[0])
    if dia not in dies:
        return None
    t = datetime(dia.year, dia.month, dia.day, 8, tzinfo=ZoneInfo('Europe/Madrid')).astimezone(timezone.utc)
    return int(t.timestamp()), dies[dia]
