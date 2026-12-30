#!/usr/bin/env python3
"""On hi ha arbres, per al mapa 3D (img/fons-regions/arbres/).

S'executa a mà, un sol cop (el bosc canvia poc). NO toca cap xifra de neu: el 3D ho fa servir per dibuixar els arbres que surten de la neu, amb la
textura de l'ortofoto. Pel color sol, un prat fosc i un bosc d'avets són iguals.
  pip install rasterio numpy pillow
  python scripts/arbres_3d.py

FONT
  ESA WorldCover 10 m 2021 v200 (CC BY 4.0), fet amb Sentinel-1 i Sentinel-2: classe 10, «Tree cover» (arbres que cobreixen el 10 % o més del píxel).
  Cobreix igual els dos vessants del Pirineu; el mapa de bosc dens de dades/bosc/ (ICGC i CREAF) només arriba a Catalunya.

SORTIDA
  {zoom}/{x}/{y}.webp  peces Web Mercator de 256 px, en gris: 0, cap arbre; 255, tot arbres. Zoom 11 (56 m per píxel) i 9 (226 m)
  llista.json          les peces que hi ha, amb la font. Les que no tenen cap arbre no s'escriuen
"""
import io, json, os
import numpy as np
import rasterio
from PIL import Image, ImageFilter

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SORTIDA = os.path.join(ARREL, 'img', 'fons-regions', 'arbres')
FONT = 'https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_%s_Map.tif'
FULLS = ('N42W003', 'N42E000', 'N42E003')
QUALITAT = 8     # amb un desenfocament de 0,8 píxels: 4,8 kB per peça en lloc de 15, i de prop ja mana la textura de l'ortofoto


N = 4096   # mostres per costat d'una peça de zoom 9 (14 m): 4 x 4 per a cada píxel de les del zoom 11


def bloc(fonts, x, y):
    """1 on hi ha arbres, en una quadrícula de N x N mostres de la peça 9/x/y."""
    v = (np.arange(N) + 0.5) / N
    lon = (x + v) / 512 * 360 - 180
    lat = np.degrees(np.arctan(np.sinh(np.pi * (1 - 2 * (y + v) / 512))))
    r = np.zeros((N, N), bool)
    for f in fonts:
        T = ~f.transform
        c, l = np.floor(T.a * lon + T.c).astype(int), np.floor(T.e * lat + T.f).astype(int)
        ic, il = np.nonzero((c >= 0) & (c < f.width))[0], np.nonzero((l >= 0) & (l < f.height))[0]
        if not len(ic) or not len(il):
            continue
        c, l = c[ic], l[il]
        d = f.read(1, window=((l[0], l[-1] + 1), (c[0], c[-1] + 1)))
        r[np.ix_(il, ic)] = d[np.ix_(l - l[0], c - c[0])] == 10
    return r


def main():
    # L'àmbit és el del relleu fi (dades/relleu/fi/): tot el Pirineu amb neu
    fi = json.load(open(os.path.join(ARREL, 'dades', 'relleu', 'fi', 'index.json')))['peces']['12']
    z11 = {(x >> 1, int(y) >> 1) for y, trams in fi.items() for a, b in trams for x in range(a, b + 1)}
    fonts = [rasterio.open(FONT % f) for f in FULLS]
    llista, pes = {'9': [], '11': []}, 0

    def escriu(z, x, y, g):
        k = len(g) // 256
        g = g.reshape(256, k, 256, k).mean((1, 3))
        if g.max() < 0.02:
            return 0
        d = os.path.join(SORTIDA, str(z), str(x))
        os.makedirs(d, exist_ok=True)
        im = Image.fromarray(np.round(g * 255).astype(np.uint8), 'L').filter(ImageFilter.GaussianBlur(0.8))
        im.save(os.path.join(d, '%d.webp' % y), 'WEBP', quality=QUALITAT, method=6)
        llista[str(z)].append('%d/%d' % (x, y))
        return os.path.getsize(os.path.join(d, '%d.webp' % y))

    for X, Y in sorted({(x >> 2, y >> 2) for x, y in z11}):
        B = bloc(fonts, X, Y).astype(np.float32)
        pes += escriu(9, X, Y, B)
        for x, y in sorted(p for p in z11 if (p[0] >> 2, p[1] >> 2) == (X, Y)):
            i, j = (x & 3) * 1024, (y & 3) * 1024
            pes += escriu(11, x, y, B[j:j + 1024, i:i + 1024])
        print(X, Y, 'arbres: %.0f %%' % (100 * B.mean()), flush=True)
    json.dump({'font': 'ESA WorldCover 10 m 2021 v200 (CC BY 4.0)', 'llista': llista}, open(os.path.join(SORTIDA, 'llista.json'), 'w'), separators=(',', ':'), ensure_ascii=False)
    print({z: len(v) for z, v in llista.items()}, 'peces,', round(pes / 1024), 'kB')


if __name__ == '__main__':
    main()
