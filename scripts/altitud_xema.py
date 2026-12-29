"""Altitud de les estacions del catàleg de la XEMA (dades obertes, taula yqwd-vj5e), en metres.

El 28-12-2026 a la nit la font va perdre el punt decimal: Núria hi surt a «19710» en lloc de «1971.0», i Montmeló, desada com
a real de 32 bits, a «7519999694824219» en lloc de 75,2. corregeix() ho desfà a tot el catàleg quan hi ha altituds impossibles
i no toca res quan la font és bona. Al navegador ho fa altXema() (comu.js), estació per estació.
"""
import struct

MAX = 3150   # la Pica d'Estats, el punt més alt de Catalunya, fa 3.143 m


def metres(text):
    """Un valor que ha perdut el punt: sempre tenia un decimal, exacte o amb la cua d'un real de 32 bits."""
    n = str(text)
    if '.' in n:
        return float(n)
    if len(n) <= 5:
        return float(n) / 10
    for k in range(1, 5):
        z = float(n[:k] + '.' + n[k:])
        if abs(struct.unpack('f', struct.pack('f', round(z, 1)))[0] - z) < 1e-9 * max(z, 1):
            return round(z, 1)
    raise ValueError('altitud de la XEMA que no s\'entén: %s' % n)


def corregeix(files):
    """El catàleg sencer (o les seves estacions de muntanya), amb «altitud» en metres."""
    if not any(float(e['altitud']) > MAX for e in files if e.get('altitud')):
        return files
    bones = [dict(e, altitud=metres(e['altitud'])) if e.get('altitud') else e for e in files]
    mal = [e.get('codi_estacio') for e in bones if e.get('altitud') and not 0 <= float(e['altitud']) <= MAX]
    if mal:
        raise ValueError('altituds de la XEMA impossibles: %s' % ', '.join(map(str, mal)))
    print('Altituds de la XEMA sense punt decimal a la font: corregides (%d estacions)' % len(bones))
    return bones
