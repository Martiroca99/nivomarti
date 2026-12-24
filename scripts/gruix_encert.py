#!/usr/bin/env python3
"""Encert del mapa «Gruix de neu», dia a dia: què calculava a cada estació i què hi ha mesurat (dades/gruix/encert/AAAA.json).

  python scripts/gruix_encert.py                          posa al dia la temporada (actualitza.yml, després de gruix_dies)
  python scripts/gruix_encert.py --prova DES FINS FITXER  els dies que es demanin, en un altre fitxer (proves; no toca el del web)

Cada estació es calcula SENSE la seva lectura ni la de cap altra a menys de 300 m, amb el mateix càlcul que el web (scripts/gruix_encert.js),
i com es pinta un dia passat: amb el gruix del migdia i retallat amb el mapa setmanal del satèl·lit. Les franceses no es retallen, perquè el
mapa no hi arriba. Estacions de 1.400 m o més, també les de carena ventosa, i de desembre a abril: com a la prova final (com-funciona.html).

Els últims DIES_REFES dies es refan, perquè el Meteocat encara hi pot corregir lectures. Els d'abans ja no es toquen mai.
Comença el 24-12-2026: cap dia d'aquests no ha servit per ajustar el càlcul. NO s'ha de fer servir per triar ni ajustar-ne cap versió: les
mesures des d'aquella data són la prova en directe, i qui la vulgui guanyar no les pot haver mirat.

Surt: {"calcul", "inici", "fins", "noms": {codi: [nom, altitud]}, "temporada": {...}, "dies": [{"d", "n", "franca", "error", "mesura", "mapa", "dins",
"est": {codi: [mesurat, calculat, 1 si la mesura és dins del marge de 8 de cada 10]}}]}, en cm.
"""
import datetime as dt
import json
import math
import os
import subprocess
import sys

import numpy as np
from PIL import Image

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PRIMER = '2026-12-24'
MESOS, ALT_MIN = (12, 1, 2, 3, 4), 1400
DIES_REFES, MIN_ESTACIONS, FOTO_DIES = 6, 12, 20


def ruta(*p):
    return os.path.join(ARREL, *p)


def llegeix(*p):
    return json.load(open(ruta(*p), encoding='utf-8'))


def temporada(d):
    return d.year - (d.month < 8)


def merc(lat):
    return math.log(math.tan(math.pi / 4 + math.radians(lat) / 2))


class Fotos:
    """Mapes setmanals del satèl·lit d'una regió: la mateixa tria i la mateixa lectura dels colors que gruix.js (triaFoto i retalla)."""

    def __init__(self, carpeta):
        self.carpeta, self.j, self.im = carpeta, llegeix(carpeta, 'timelapse', 'index.json'), {}

    def tria(self, d):
        f = [x for x in self.j['temporades'].get(str(temporada(d)), []) if x.get('f') and not x.get('amaga') and x['d'] <= d.isoformat()]
        return f[-1] if f and (d - dt.date.fromisoformat(f[-1]['d'])).days <= FOTO_DIES else None

    def neu(self, foto, lat, lon):
        """False només si la imatge veia el punt i no hi havia neu, ni clapes, ni núvol."""
        u = foto.get('hd') or foto['f']
        if u not in self.im:
            self.im[u] = np.asarray(Image.open(ruta(self.carpeta, u.split('dades/', 1)[1])).convert('RGBA'))
        p, ((s, w), (n, e)) = self.im[u], self.j['limits']
        y, x = math.floor((merc(n) - merc(lat)) / (merc(n) - merc(s)) * p.shape[0]), math.floor((lon - w) / (e - w) * p.shape[1])
        return bool(p[y, x, 3] > 40) if 0 <= y < p.shape[0] and 0 <= x < p.shape[1] else None


def un_dia(H, V, d, regions):
    """Estacions amb lectura aquell dia i, a les nostres, què hi veia la imatge."""
    k, mesures, llocs = (d - dt.date.fromisoformat(H['inici'])).days, {}, {}
    for grup in ('est', 'fr'):
        for c, e in H.get(grup, {}).items():
            x = V[c] if c in V else None
            if not x or x['z'] < ALT_MIN or k >= len(e['g']) or e['g'][k] is None:
                continue
            mesures[c], llocs[c] = e['g'][k], {'foto': None, 'neu': False}
            if grup == 'est':
                r = regions['andorra' if len(c) > 2 else 'pirineu']
                foto = r.tria(d)
                neu = r.neu(foto, x['lat'], x['lon']) if foto else None
                if neu is not None:
                    llocs[c] = {'foto': foto['d'], 'neu': neu}
    return mesures, llocs


def calcula(H, dies):
    V = llegeix('dades', 'gruix_v6.json')['est']
    regions = {'pirineu': Fotos('dades'), 'andorra': Fotos(os.path.join('andorra', 'dades'))}
    q = {d.isoformat(): un_dia(H, V, d, regions) for d in dies}
    q = {d: x for d, x in q.items() if sum(c in H['est'] for c in x[0]) >= MIN_ESTACIONS}
    if not q:
        return []
    r = subprocess.run(['node', ruta('scripts', 'gruix_encert.js')], capture_output=True, text=True, check=True, timeout=600,
                       input=json.dumps({'h': H, 'dies': [{'d': d, 'llocs': x[1]} for d, x in q.items()]}))
    R, out = json.loads(r.stdout), []
    for d, (m, _) in q.items():
        est = {c: [m[c], round(g), int(p10 <= m[c] <= p90)] for c, (g, p10, p90) in sorted(R[d].items())}
        if est:
            out.append(resum(d, est, H))
    return out


def resum(d, est, H):
    v = np.array(list(est.values()), float)
    return {'d': d, 'n': len(est), 'franca': sum(c not in H['est'] for c in est), 'error': round(float(np.abs(v[:, 1] - v[:, 0]).mean()), 1),
            'mesura': round(float(v[:, 0].mean()), 1), 'mapa': round(float(v[:, 1].mean()), 1), 'dins': int(v[:, 2].sum()), 'est': est}


def de_temporada(dies):
    """Com a la prova final: la mitjana de l'error de cada estació, i totes les estacions pesen igual."""
    E = {}
    for x in dies:
        for c, (m, g, dins) in x['est'].items():
            E.setdefault(c, []).append((abs(g - m), m, g, dins))
    t = np.array([np.mean(v, 0) for v in E.values()])
    return dict(zip(('error', 'mesura', 'mapa'), (round(float(x), 1) for x in t.mean(0)[:3])), dies=len(dies), estacions=len(E), dins_pct=round(100 * float(t[:, 3].mean())))


def document(H, dies):
    codis = {c for x in dies for c in x['est']}
    return {'calcul': 'v6', 'inici': dies[0]['d'], 'fins': dies[-1]['d'], 'noms': {c: [e['n'], e['z']] for c, e in H['est'].items() if c in codis},
            'temporada': de_temporada(dies), 'dies': dies}


def desa(fitxer, J):
    os.makedirs(os.path.dirname(os.path.abspath(fitxer)), exist_ok=True)
    with open(fitxer, 'w', encoding='utf-8') as f:
        json.dump(J, f, ensure_ascii=False, separators=(',', ':'))
    t = J['temporada']
    print(f"{fitxer}: {t['dies']} dies fins al {J['fins']}, error {t['error']} cm amb {t['mesura']} cm de mitjana, {t['dins_pct']} % dins del marge")


def dies_entre(a, b):
    return [a + dt.timedelta(i) for i in range((b - a).days + 1) if (a + dt.timedelta(i)).month in MESOS]


def al_dia():
    ahir = dt.date.today() - dt.timedelta(1)
    any_ = temporada(ahir)
    origen, fitxer = ruta('dades', 'gruix', 'dies', f'{any_}.json'), ruta('dades', 'gruix', 'encert', f'{any_}.json')
    if ahir.month not in MESOS or not os.path.exists(origen):
        print('Fora de temporada: res a fer')
        return
    H = json.load(open(origen, encoding='utf-8'))
    fins = min(ahir, dt.date.fromisoformat(H['inici']) + dt.timedelta(max(len(e['g']) for e in H['est'].values()) - 1))
    vells = json.load(open(fitxer, encoding='utf-8'))['dies'] if os.path.exists(fitxer) else []
    limit = (ahir - dt.timedelta(DIES_REFES - 1)).isoformat()
    fets = {x['d']: x for x in vells}
    primer = max(dt.date.fromisoformat(PRIMER), dt.date(any_, 12, 1))
    nous = calcula(H, [d for d in dies_entre(primer, fins) if d.isoformat() >= limit or d.isoformat() not in fets])
    fets.update({x['d']: x for x in nous})
    if not fets:
        print('Encara no hi ha cap dia per comparar')
        return
    desa(fitxer, document(H, [fets[d] for d in sorted(fets)]))


if __name__ == '__main__':
    if '--prova' in sys.argv:
        a, b, f = sys.argv[sys.argv.index('--prova') + 1:][:3]
        a, b = dt.date.fromisoformat(a), dt.date.fromisoformat(b)
        H_ = llegeix('dades', 'gruix', 'dies', f'{temporada(a)}.json')
        desa(f, document(H_, calcula(H_, dies_entre(a, b))))
    else:
        al_dia()
