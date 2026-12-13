"""Validació de la neu diària MODIS (scripts/modis_diari.py) sense Earth Engine.

Fa servir l'arxiu extret per validacio/extreu_modis_diari.py (validacio/modis_diari/) i compara:
  1. Lectura de la paleta: Terra de GIBS contra Terra d'Earth Engine (dades/validacio_parelles.csv)
     a les mateixes estacions i dies: han de coincidir.
  2. Aqua de GIBS contra el gruix de neu de les estacions XEMA (mateixa regla que validacio/valida_neu.py).
  3. La cota de neu diària (Aqua, mateix càlcul que la pàgina) contra la de Sentinel-2 el mateix dia,
     per zona, sense filtre i amb els filtres candidats. Els filtres es trien amb les temporades
     2017-18 a 2020-21 i es comproven amb les de 2021-22 en endavant (com les regles de Sentinel-2).
Desa dades/validacio_modis_diari.json.
"""
import csv
import datetime as dt
import json
import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'scripts'))
import modis_diari as md  # noqa: E402
from actualitza_neu import resum_zona  # noqa: E402

DIR = os.path.join(md.ARREL, 'validacio', 'modis_diari')
SORTIDA = os.path.join(md.ARREL, 'dades', 'validacio_modis_diari.json')
TALL = '2021-08-01'          # abans: per triar; després: per comprovar
MAX_NUVOLS = 50


def temporada(d):
    y, m = int(d[:4]), int(d[5:7])
    return y if m >= 8 else y - 1


def kappa(vp, fp, fn, vn):
    n = vp + fp + fn + vn
    if not n:
        return None
    po = (vp + vn) / n
    pe = ((vp + fp) * (vp + fn) + (fn + vn) * (fp + vn)) / n / n
    return (po - pe) / (1 - pe) if pe < 1 else None


def matriu(parells):
    vp = sum(1 for s, o in parells if s and o); fp = sum(1 for s, o in parells if s and not o)
    fn = sum(1 for s, o in parells if not s and o); vn = sum(1 for s, o in parells if not s and not o)
    n = vp + fp + fn + vn
    return {'n': n, 'exactitud': round((vp + vn) / n, 3) if n else None, 'kappa': round(kappa(vp, fp, fn, vn), 3) if n else None,
            'pod': round(vp / (vp + fn), 3) if vp + fn else None, 'far': round(fp / (vp + fp), 3) if vp + fp else None}


def resultat(v, claus, inv, ha, noms):
    """Mateix càlcul que modis_diari.calcula_dia a partir dels valors per píxel de la graella."""
    clar = v >= 0
    neu = clar & (v >= md.NDSI_NEU)
    n = len(claus)
    sn = np.bincount(inv, weights=ha * neu, minlength=n)
    so = np.bincount(inv, weights=ha * clar, minlength=n)
    st = np.bincount(inv, weights=ha, minlength=n)
    files = [{'zona': int(k // 160), 'bosc': 0, 'orient': int((k // 32) % 5), 'franja': int(k % 32),
              'neu': float(sn[j]), 'obs': float(so[j]), 'tot': float(st[j])} for j, k in enumerate(claus)]
    z = {md.ZONA_TOTA: resum_zona(files, lambda f: True)}
    for i, nom in enumerate(noms, start=1):
        z[nom] = resum_zona(files, lambda f, i=i: f['zona'] == i)
    return z


def main():
    g = dict(np.load(md.F_GRAELLA))
    a = np.load(os.path.join(DIR, 'dies.npz'))
    dies = [str(x) for x in a['dies']]
    capes = {k: a[k].astype('int16') for k in ('aqua', 'snpp', 'n20', 'n21') if k in a.files}

    def combina(llista):
        # Com clima_neu.py amb Terra i Aqua: un píxel és vist si algun sensor el veu, i neu si algun el veu nevat
        m = None
        for k in llista:
            x = capes[k]
            if m is None:
                m = x.copy()
            else:
                vist = (x >= 0) & ((m < 0) | ((x >= md.NDSI_NEU) & (m < md.NDSI_NEU)))
                m[vist] = x[vist]
        return m
    COMBOS = {'aqua': ['aqua']}
    if 'n20' in capes:
        COMBOS['viirs'] = [k for k in ('snpp', 'n20', 'n21') if k in capes]
        COMBOS['aqua_viirs'] = ['aqua'] + COMBOS['viirs']
    sortida_combos = {}
    for nom_combo, llista in COMBOS.items():
        aqua = combina(llista)
        sortida_combos[nom_combo] = avalua(aqua, a, g, llista)
    md.desa(SORTIDA, {'generat': dt.date.today().isoformat(), 'combinacions': sortida_combos})
    for k, v in sortida_combos.items():
        print('==', k, json.dumps({x: v[x] for x in v if x != 'pitjors'}, ensure_ascii=False)[:3000])


def avalua(aqua, a, g, llista):
    dies = [str(x) for x in a['dies']]
    idx = {d: i for i, d in enumerate(dies)}
    noms = [str(x) for x in g['noms']]
    ha = g['ha'].astype('float64')
    # Clau per (zona, orientació, franja) per píxel de la graella; per fer-ho ràpid, agregats per clau
    clau = (g['zona'].astype('int64') * 5 + g['orient']) * 32 + g['franja']
    claus, inv = np.unique(clau, return_inverse=True)
    sortida = {'generat': dt.date.today().isoformat(), 'dies_arxiu': len(dies)}

    # ---------- 1 i 2: estacions
    parelles = {}
    for r in csv.DictReader(open(os.path.join(md.ARREL, 'dades', 'validacio_parelles.csv'), encoding='utf-8')):
        if r['sensor'].startswith('MODIS'):
            parelles[(r['data'], r['codi_estacio'])] = r
    est = list(csv.DictReader(open(os.path.join(DIR, 'estacions.csv'))))
    dec, aq, te = [], [], []
    for r in (est if llista == ['aqua'] else []):
        p = parelles.get((r['data'], r['codi']))
        if not p:
            continue
        obs = p['neu_terreny'] == '1'
        if r['terra'] not in ('', None):
            t = int(r['terra'])
            if t >= 0 and p['satel_lit_clar'] == '1':
                dec.append((t >= md.NDSI_NEU, p['satel_lit_neu'] == '1'))
                te.append((t >= md.NDSI_NEU, obs))
        q = int(r['aqua'])
        if q >= 0:
            aq.append((q >= md.NDSI_NEU, obs))
    sortida['lectura_paleta_terra_gibs_vs_ee'] = matriu(dec)
    sortida['estacions_aqua'] = matriu(aq)
    sortida['estacions_terra_gibs'] = matriu(te)

    # ---------- 3: cota de neu contra Sentinel-2
    serie = json.load(open(os.path.join(md.ARREL, 'dades', 'serie.json'), encoding='utf-8'))
    s2 = {d['data']: d for d in serie['dies']}

    def filtre_temporal(i, v):
        """Neu sense suport temporal: es treu si el píxel es veu sense neu el dia abans i el dia després."""
        d = dt.date.fromisoformat(dies[i])
        ant = idx.get((d - dt.timedelta(days=1)).isoformat()); seg = idx.get((d + dt.timedelta(days=1)).isoformat())
        if ant is None or seg is None:
            return v
        a0, a1 = aqua[ant], aqua[seg]
        v = v.copy()
        treu = (v >= md.NDSI_NEU) & (a0 >= 0) & (a0 < md.NDSI_NEU) & (a1 >= 0) & (a1 < md.NDSI_NEU)
        v[treu] = 0
        return v

    def boira(v):
        """Part de l'àrea vista amb NDSI entre 0,1 i 0,4 (neu fina, bosc o núvol prim)."""
        c = v >= 0
        return float(ha[c & (v >= 10) & (v < md.NDSI_NEU)].sum() / max(ha[c].sum(), 1))

    dies_s2 = [d for d in sorted(s2) if d in idx]
    files = []
    for d in dies_s2:
        i = idx[d]
        v0 = aqua[i]
        r0 = resultat(v0, claus, inv, ha, noms)
        r1 = resultat(filtre_temporal(i, v0), claus, inv, ha, noms)
        b = boira(v0)
        vis = float(ha[v0 >= 0].sum() / ha.sum())
        for nom in [md.ZONA_TOTA] + noms:
            zs = s2[d]['zones'].get(nom) or {}
            if zs.get('cota') is None or (zs.get('pct_sense_dades') or 0) > MAX_NUVOLS:
                continue
            for f, r in (('cap', r0), ('temporal', r1)):
                zm = r.get(nom)
                if not zm or zm.get('cota') is None or (zm.get('pct_sense_dades') or 0) > MAX_NUVOLS:
                    continue
                files.append({'data': d, 'zona': nom, 'filtre': f, 's2': zs['cota'], 'modis': zm['cota'],
                              'pct_s2': zs.get('pct_nevat'), 'pct_modis': zm.get('pct_nevat'),
                              'boira': round(b, 3), 'visible': round(vis, 3)})

    def resum(ff):
        if not ff:
            return {'n': 0}
        e = np.array([f['modis'] - f['s2'] for f in ff], float)
        return {'n': len(ff), 'dies': len({f['data'] for f in ff}), 'biaix_m': round(float(e.mean())),
                'eam_m': round(float(np.abs(e).mean())), 'mediana_abs_m': round(float(np.median(np.abs(e)))),
                'dins_200m': round(float((np.abs(e) <= 200).mean()), 3), 'pitjor_m': round(float(np.abs(e).max()))}

    cota = {}
    for f in ('cap', 'temporal'):
        for part, cond in (('tria', lambda x: x['data'] < TALL), ('prova', lambda x: x['data'] >= TALL)):
            ff = [x for x in files if x['filtre'] == f and cond(x)]
            cota['%s_%s' % (f, part)] = {'tota': resum([x for x in ff if x['zona'] == md.ZONA_TOTA]),
                                        'zones': resum([x for x in ff if x['zona'] != md.ZONA_TOTA])}
    # Llindar de «boira» (dia descartat): es tria amb les temporades de tria i es comprova amb les de prova
    millor = None
    for llindar in (0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.5, 1.01):
        ff = [x for x in files if x['filtre'] == 'cap' and x['data'] < TALL and x['boira'] < llindar]
        r = resum(ff)
        if r['n'] and r['dies'] >= 0.6 * cota['cap_tria']['zones'].get('dies', 1) and (millor is None or r['eam_m'] < millor[1]):
            millor = (llindar, r['eam_m'])
        cota.setdefault('boira', {})[str(llindar)] = {'tria': r, 'prova': resum([x for x in files if x['filtre'] == 'cap' and x['data'] >= TALL and x['boira'] < llindar])}
    cota['boira_triat'] = millor[0] if millor else None
    llb = cota['boira_triat'] or 1.01
    cota['per_temporada'] = {str(t): {'sense_filtre': resum([x for x in files if x['filtre'] == 'cap' and temporada(x['data']) == t]),
                                      'amb_filtre': resum([x for x in files if x['filtre'] == 'cap' and temporada(x['data']) == t and x['boira'] < llb])}
                             for t in sorted({temporada(x['data']) for x in files})}
    sortida['cota_vs_sentinel2'] = cota
    sortida['pitjors'] = sorted([x for x in files if x['filtre'] == 'cap' and x['zona'] == md.ZONA_TOTA],
                                key=lambda x: -abs(x['modis'] - x['s2']))[:12]
    # Dies útils: més de la meitat de l'àrea vista i sense senyal de boira (tots els dies de l'arxiu)
    vis_d = np.array([ha[v >= 0].sum() / ha.sum() for v in aqua])
    boi_d = np.array([ha[(v >= 10) & (v < md.NDSI_NEU)].sum() / max(ha[v >= 0].sum(), 1) for v in aqua])
    hivern = np.array([d[5:7] in ('11', '12', '01', '02') for d in dies])
    sortida['dies_utils'] = {'tots': round(float(((vis_d >= 0.5) & (boi_d < llb)).mean()), 3),
                             'nov_feb': round(float(((vis_d >= 0.5) & (boi_d < llb))[hivern].mean()), 3),
                             'vistos_50_nov_feb': round(float((vis_d >= 0.5)[hivern].mean()), 3)}
    return sortida


if __name__ == '__main__':
    main()
