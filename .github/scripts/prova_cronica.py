#!/usr/bin/env python3
"""La crònica quan arriba més d'una imatge clara la mateixa setmana (assaig del 23-XII-2026).

  - Si entre la imatge nova i la que es compara n'hi ha una altra de clara, no es pot dir «la imatge clara anterior».
  - El rànquing MODIS no surt si és d'abans de la imatge o si diu el contrari que Sentinel-2.
"""
import copy, datetime as dt, os, sys

ARREL = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ARREL, 'scripts'))
import cronica as C  # noqa: E402

errors = []


def mira(nom, surt, espera):
    print(('ok    ' if surt == espera else 'ERROR ') + nom + ('' if surt == espera else ': surt %r' % (surt,)))
    if surt != espera:
        errors.append(nom)


D = C.Dades()
D.s2 = [d for d in D.s2 if d['data'] <= '2026-12-15']      # sempre les mateixes dades, encara que n'arribin de noves
base = D.s2[-1]


def imatge(data, factor):
    d = copy.deepcopy(base)
    d['data'] = data
    for z in d['zones'].values():
        z['neu_est_ha'] = round(z['neu_est_ha'] * factor)
    return d


frase = {'ca': 'imatge clara anterior', 'es': 'imagen despejada anterior', 'en': 'previous clear image'}
for nom, extra, espera in (('una sola imatge nova', [imatge('2026-12-27', 3)], True),
                           ('dues imatges noves en una setmana', [imatge('2026-12-25', 2), imatge('2026-12-27', 3)], False)):
    E = copy.copy(D)
    E.s2 = D.s2 + extra
    c = C.cronica(E, dt.date(2026, 12, 28), True)
    for l in C.T:
        text = ' '.join(c['paragrafs'][l])
        mira('%s, %s: diu «%s»' % (nom, l, frase[l]), frase[l] in text, espera)
        mira('%s, %s: cap forat per omplir' % (nom, l), '{' in text, False)

h = {'lloc': 2, 'de': 7}
mira('MODIS d\'abans de la imatge: no surt', C.modis_encaixa({'dia': '2026-12-17', 'rang': 5, 'n': 27}, h, '2026-12-27'), False)
mira('MODIS diu el contrari: no surt', C.modis_encaixa({'dia': '2026-12-28', 'rang': 26, 'n': 27}, h, '2026-12-27'), False)
mira('MODIS hi encaixa: surt', C.modis_encaixa({'dia': '2026-12-28', 'rang': 5, 'n': 27}, h, '2026-12-27'), True)
mira('sense posició de Sentinel-2: surt', C.modis_encaixa({'dia': '2026-12-28', 'rang': 26, 'n': 27}, {}, '2026-12-27'), True)
print('%d errors' % len(errors))
sys.exit(1 if errors else 0)
