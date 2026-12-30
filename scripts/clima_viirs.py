#!/usr/bin/env python3
"""Correcció de la neu falsa del MODIS a la sèrie de Clima i tendències (sense Earth Engine).

Terra i Aqua han canviat d'hora i des del 2024-25 passen, a l'hivern, amb el sol més baix: a l'ombra veuen neu on no
n'hi ha. De novembre a febrer, des d'aquella temporada, la neu es treu dels VIIRS de NOAA-20 i Suomi NPP, que no han
canviat d'hora. La resta de l'any, i totes les temporades anteriors, continuen sent MODIS.

  1. Baixa de NASA GIBS (públic, sense compte) l'NDSI Snow Cover diari de Terra, Aqua, NOAA-20 i Suomi NPP, d'octubre a
     març, i en desa les hectàrees nevades i vistes de cada dia per zona i orientació: dades/clima/viirs/AAAA.json.
     Són els mateixos productes de la NASA que fa servir clima_neu.py (MOD10A1 i MYD10A1).
  2. VIIRS no dona exactament la mateixa superfície que MODIS amb el mateix llindar: el seu llindar de neu es va ajustar
     per zona i mes perquè, del 2017-18 al 2021-22, doni la mateixa que MODIS (qualitat/viirs/calibra.py).
     Un dia amb un sol VIIRS i un dia amb tots dos tenen llindars diferents.
  3. Calcula la temporada dues vegades igual que clima_neu.py (omplir núvols i suavitzar), amb MODIS i amb VIIRS a l'hivern,
     i suma la diferència a la sèrie publicada. Així no hi entra la petita diferència fixa entre la graella de GIBS i la
     d'Earth Engine, i fora de l'hivern no canvia res.

La sèrie de MODIS sense corregir queda desada a dades/clima/viirs/AAAA.json («original») i es llegeix amb modis_original.py.

  python scripts/clima_viirs.py --temporada 2026     # baixa els dies que falten, corregeix la temporada i refà resum.json
  python scripts/clima_viirs.py --sense-xarxa        # torna a aplicar la correcció amb el que ja hi ha desat
"""
import argparse
import datetime as dt
import io
import json
import os
import sys
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import clima_neu as cn          # noqa: E402
import modis_diari as md        # noqa: E402
from actualitza_neu import ARREL, desa, llegeix  # noqa: E402

VERSIO = 1
PRIMERA = 2024                  # primera temporada amb el sol massa baix (2024-25)
MESOS = (11, 12, 1, 2)
SERIES = ('total', 'N', 'E', 'S', 'O')
CAPES = {'terra': 'MODIS_Terra_L3_NDSI_Snow_Cover_Daily', 'aqua': 'MODIS_Aqua_L3_NDSI_Snow_Cover_Daily',
         'n20': 'VIIRS_NOAA20_NDSI_Snow_Cover', 'snpp': 'VIIRS_SNPP_NDSI_Snow_Cover'}
DIR = os.path.join(cn.DIR, 'viirs')
F_LLINDARS = os.path.join(ARREL, 'qualitat', 'viirs', 'llindars.json')
REVISA = 10                     # els últims dies es tornen a baixar: la NASA encara els pot completar
MARGE = (10, 3)                 # d'octubre a març: els mesos del costat calen per omplir els núvols i suavitzar


def fitxer(any_ini):
    return os.path.join(DIR, '%d.json' % any_ini)


def te_correccio(any_ini):
    return any_ini >= PRIMERA


# ---------- graella: cada cel·la de 500 m reparteix les seves hectàrees de terreny (> 1.000 m) per zona i orientació
class Graella:
    def __init__(self):
        g = dict(np.load(md.F_GRAELLA))
        self.g = g
        self.noms = [str(x) for x in g['noms']]
        self.f0, self.c0, self.amp = int(g['fila0']), int(g['col0']), int(g['amplada'])
        self.alt = int(g['px'].max()) // self.amp + 1
        n = self.alt * self.amp
        clau = g['zona'].astype(int) * 10 + g['orient']
        self.claus, self.ci = np.unique(clau, return_inverse=True)
        self.tot = np.bincount(self.ci, g['ha'], len(self.claus))
        per_zona = np.stack([np.bincount(g['px'], g['ha'] * (g['zona'] == z), n) for z in range(len(self.noms) + 1)])
        self.zona = per_zona.argmax(0) * (per_zona.sum(0) > 0)      # zona de cada cel·la: la que hi té més terreny

    def suma(self, cel):
        """Hectàrees per (zona, orientació) de les cel·les marcades."""
        return np.bincount(self.ci, self.g['ha'] * cel.ravel()[self.g['px']], len(self.claus))


def taula_colors(pal):
    ks = np.array(sorted((r << 16) | (v << 8) | b for (r, v, b), x in pal.items() if x >= 0))
    return ks, np.array([pal[(k >> 16, (k >> 8) & 255, k & 255)] for k in ks], 'int16')


def mosaic(capa, data, G, colors):
    """NDSI 0-100 de cada cel·la, o -1 si no es veu. Com modis_diari.mosaic, però amb una cerca ordenada: és molt més ràpid."""
    ks, vs = colors
    T = md.TESSEL
    out = np.full((G.alt, G.amp), -1, 'int16')
    hi_ha = False
    for tf in range(G.f0 // T, (G.f0 + G.alt - 1) // T + 1):
        for tc in range(G.c0 // T, (G.c0 + G.amp - 1) // T + 1):
            st, cos, tipus = md.baixa('%s/wmts/epsg4326/best/%s/default/%s/500m/%d/%d/%d.png' % (md.GIBS, capa, data, md.NIVELL, tf, tc))
            if st != 200 or not cos or 'image' not in tipus:
                continue
            a0, a1 = max(G.f0, tf * T), min(G.f0 + G.alt, tf * T + T)
            b0, b1 = max(G.c0, tc * T), min(G.c0 + G.amp, tc * T + T)
            im = np.asarray(Image.open(io.BytesIO(cos)).convert('RGBA'))[a0 - tf * T:a1 - tf * T, b0 - tc * T:b1 - tc * T].astype('int64')
            codi = (im[..., 0] << 16) | (im[..., 1] << 8) | im[..., 2]
            j = np.clip(np.searchsorted(ks, codi), 0, len(ks) - 1)
            out[a0 - G.f0:a1 - G.f0, b0 - G.c0:b1 - G.c0] = np.where(ks[j] == codi, vs[j], -1)
            hi_ha = True
    return out if hi_ha else None


def llindar_cel(G, llindars, mes, n_sat):
    t = llindars['llindars'][str(n_sat)][str(mes)]
    v = np.array([101] + [int(np.ceil(t[z])) for z in G.noms])
    return v[G.zona].reshape(G.alt, G.amp)


def resum_dia(vals, data, G, llindars):
    """Hectàrees nevades i vistes d'un dia, amb MODIS (Terra i Aqua) i, de novembre a febrer, amb VIIRS."""
    out = {}
    mod = [vals[k] for k in ('terra', 'aqua') if vals.get(k) is not None]
    if mod:
        m = np.maximum.reduce(mod)
        out['m'] = [G.suma(m >= cn.NDSI_MODIS), G.suma(m >= 0)]
    mes = int(data[5:7])
    if mes in MESOS:
        n20, snpp = vals.get('n20'), vals.get('snpp')
        # Els llindars són els de NOAA-20 sol o de tots dos: sense NOAA-20, el dia es queda sense dada i s'omple
        if n20 is not None:
            dos = snpp is not None and bool((snpp >= 0).any())
            v = np.maximum(n20, snpp) if dos else n20
            out['v'] = [G.suma(v >= llindar_cel(G, llindars, mes, 2 if dos else 1)), G.suma(v >= 0)]
            out['n'] = 2 if dos else 1
    return {k: ([[int(round(x)) for x in y] for y in v] if k != 'n' else v) for k, v in out.items()}


def dies_marge(any_ini, dies):
    fi = '%d-%02d-31' % (any_ini + 1, MARGE[1])
    return [d for d in dies if d <= fi]


def baixa_dies(any_ini, dies, vell, G, llindars):
    fets = dict(vell.get('dies') or {}) if vell.get('versio') == VERSIO and vell.get('claus') == [int(c) for c in G.claus] else {}
    limit = (dt.date.today() - dt.timedelta(days=REVISA)).isoformat()
    falten = [d for d in dies if d not in fets or d >= limit]
    if not falten:
        return fets
    colors = taula_colors(md.paleta(md.PALETA))

    def un(d):
        capes = [k for k in CAPES if k in ('terra', 'aqua') or int(d[5:7]) in MESOS]
        return d, resum_dia({k: mosaic(CAPES[k], d, G, colors) for k in capes}, d, G, llindars)
    with ThreadPoolExecutor(8) as ex:
        for d, r in ex.map(un, falten):
            fets[d] = r
    print('  %d: %d dies baixats de GIBS' % (any_ini, len(falten)))
    return {d: fets[d] for d in sorted(fets)}


def serie(dies, desats, G, viirs):
    """% nevat per zona amb les mateixes funcions que clima_neu.py. viirs=True: VIIRS de novembre a febrer."""
    diari = {}
    for d in dies:
        r = desats.get(d) or {}
        p = r.get('v') if viirs and int(d[5:7]) in MESOS else r.get('m')
        neu, clar = p or ([0] * len(G.claus), [0] * len(G.claus))
        diari[d] = [[int(c), neu[i], clar[i], G.tot[i], 0, 0] for i, c in enumerate(G.claus)]
    zones, clar, _ = cn.agrega_modis(diari, dies, G.noms)
    return zones, clar


def corregeix(t, desats, orig, G):
    """Sèrie corregida de la temporada: original + (amb VIIRS a l'hivern - només MODIS), entre 0 i 100."""
    n = len(orig['clar'])
    ini = dt.date.fromisoformat(t['inici'])
    dies = [(ini + dt.timedelta(days=i)).isoformat() for i in range(n)]
    marge = dies_marge(t['temporada'], dies)
    falten = [d for d in marge if d not in desats]
    if falten:
        raise RuntimeError('falten %d dies de GIBS (el primer, %s)' % (len(falten), falten[0]))
    mod, _ = serie(marge, desats, G, False)
    vii, clar_v = serie(marge, desats, G, True)
    zones = {}
    for z, v in t['modis']['zones'].items():
        zones[z] = dict(v)
        for s in SERIES:
            o = orig['zones'][z][s]
            a, b = mod[z][s], vii[z][s]
            zones[z][s] = [x if i >= len(marge) or x is None or a[i] is None or b[i] is None
                           else round(min(100.0, max(0.0, x + b[i] - a[i])), 1) for i, x in enumerate(o)]
    clar = [clar_v[i] if i < len(marge) and int(d[5:7]) in MESOS else orig['clar'][i] for i, d in enumerate(dies)]
    return zones, clar


def ultims_clars(dies, desats, G, clar):
    """{zona: últim dia que se n'ha vist almenys la meitat (MIN_CLAR)}. Després d'aquest dia la sèrie només en repeteix el
    valor: qui digui «l'última dada» (clima.js, atles.js, indicadors_neu.py) s'ha d'aturar aquí. Els dies sense les sumes de
    GIBS (d'abril a juliol) compten amb la fracció clara de tota l'àrea, que ja és al fitxer de la temporada."""
    out = {}
    for zi, nom in enumerate([cn.ZONA_TOTA] + G.noms):
        sel = [i for i, c in enumerate(G.claus) if zi == 0 or c // 10 == zi]
        tot = sum(G.tot[i] for i in sel)
        for d, c in reversed(list(zip(dies, clar))):
            if d in desats:
                r = desats[d].get('v' if int(d[5:7]) in MESOS else 'm')
                vist = sum(r[1][i] for i in sel) / tot >= cn.MIN_CLAR if r else False
            else:
                vist = c is not None and c >= 100 * cn.MIN_CLAR
            if vist:
                out[nom] = d
                break
    return out


def aplica(any_ini, xarxa=True):
    f = cn.fitxer_temporada(any_ini)
    t = llegeix(f, None)
    if not t or not te_correccio(any_ini):
        return False
    G = Graella()
    llindars = llegeix(F_LLINDARS, None)
    vell = llegeix(fitxer(any_ini), {}) or {}
    if t['modis'].get('correccio'):
        orig = vell['original']
    else:                       # acabada de calcular amb Earth Engine: encara és la sèrie de MODIS
        orig = {'actualitzat': t['actualitzat'], 'clar': t['modis']['clar'],
                'zones': {z: {s: v[s] for s in SERIES} for z, v in t['modis']['zones'].items()}}
    ini = dt.date.fromisoformat(t['inici'])
    dies = [(ini + dt.timedelta(days=i)).isoformat() for i in range(len(orig['clar']))]
    desats = baixa_dies(any_ini, dies_marge(any_ini, dies), vell, G, llindars) if xarxa else vell.get('dies') or {}
    zones, clar = corregeix(t, desats, orig, G)
    hivern = [d for d in dies if int(d[5:7]) in MESOS]
    os.makedirs(DIR, exist_ok=True)
    nou = {'temporada': any_ini, 'versio': VERSIO, 'font': 'NASA GIBS: ' + ', '.join(CAPES.values()),
           'camps': 'dies: m = MODIS, v = VIIRS: [hectàrees nevades, hectàrees vistes] per clau (zona·10 + orientació); n = VIIRS que hi ha',
           'claus': [int(c) for c in G.claus], 'original': orig, 'dies': desats}
    if nou != vell:
        with open(fitxer(any_ini), 'w', encoding='utf-8') as fh:
            json.dump(nou, fh, ensure_ascii=False, separators=(',', ':'))
    correccio = {'font': 'VIIRS (NOAA-20 i Suomi NPP)', 'versio': VERSIO, 'des_de': hivern[0], 'fins': hivern[-1]} if hivern else None
    abans = json.dumps(t['modis'], sort_keys=True)
    t['modis'] = dict({'correccio': correccio} if correccio else {}, clar=clar, zones=zones)
    if not t.get('complet'):
        t['modis']['ultim_clar'] = ultims_clars(dies, desats, G, clar)
    if json.dumps(t['modis'], sort_keys=True) != abans:
        desa(f, t)
    s0, s1 = orig['zones'][cn.ZONA_TOTA]['total'], zones[cn.ZONA_TOTA]['total']
    print('  %d-%d: %.1f dies de neu amb MODIS, %.1f amb la correcció' % (
        any_ini, any_ini + 1, sum(x or 0 for x in s0) / 100, sum(x or 0 for x in s1) / 100))
    return True


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--temporada', type=int, action='append', help="any d'inici (es pot repetir); per defecte, totes les que en tenen")
    ap.add_argument('--sense-xarxa', action='store_true', help='no baixa res: aplica la correcció amb el que ja hi ha desat')
    args = ap.parse_args()
    avui = dt.date.today()
    anys = args.temporada or range(PRIMERA, avui.year + (avui.month >= 10))
    if any([aplica(a, not args.sense_xarxa) for a in anys]):
        cn.fes_resum()
    return 0


if __name__ == '__main__':
    sys.exit(main())
