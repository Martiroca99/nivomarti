"""Pendent i hores de sol a l'hivern, per a les capes «Terreny d'allaus nevat» i «Hores de sol» dels mapes.

S'executa una sola vegada (el relleu no canvia) i no fa servir Earth Engine:
  pip install rasterio numpy pillow
  python scripts/terreny.py DIR_TIFS

DIR_TIFS: fulles del Copernicus DEM GLO-30 N41-N43 x E000-E002 (9 fitxers), de
https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N4X_00_E00Y_00_DEM/...
(el marge fora del mapa serveix perquè les muntanyes veïnes també facin ombra).

Genera, amb les mateixes peces i la mateixa graella que r_FILA_COL.webp (512 x 512 píxels d'1 segon d'arc,
~30 m, WebP sense pèrdua, en grisos):
  dades/relleu/p_FILA_COL.webp  pendent en graus - 25, entre 0 i 30 (Horn 1981, el mateix que el navegador per a la ruta)
  dades/relleu/s_FILA_COL.webp  hores de sol directe el 21 de desembre (solstici d'hivern) x 4
Hores de sol: per a cada instant (cada 5 minuts, de la sortida a la posta del sol) un píxel té sol si
  (1) el sol és per sobre del pla del vessant (no està de cara a l'ombra) i
  (2) cap relleu en la direcció del sol no el tapa (ombra projectada, raigs fins a 40 km).
Posició del sol: declinació -23,44°, hora solar, latitud de cada fila. No es compten els núvols ni la
refracció atmosfèrica: és el sol que hi arribaria en un dia serè.
"""
import glob, json, os, sys, time
import numpy as np
import rasterio
from rasterio.merge import merge
from PIL import Image

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REL = os.path.join(ARREL, 'dades', 'relleu')
MARGE = 0.2           # graus de relleu al voltant que poden fer ombra
DECL = -23.44         # declinació solar el 21 de desembre (graus)
PAS_MIN = 5           # minuts entre instants
DIST_MAX = 40000.0    # metres màxims del raig d'ombra


def main(dir_tifs):
    idx = json.load(open(os.path.join(REL, 'index.json'), encoding='utf-8'))
    pas = idx['pas_lon']
    W, H, P = idx['ample'], idx['alt'], idx['peca']
    M = int(round(MARGE / pas))
    oest, nord = idx['oest'] - M * pas, idx['nord'] + M * pas
    fonts = [rasterio.open(f) for f in sorted(glob.glob(os.path.join(dir_tifs, '*.tif')))]
    dem, tr = merge(fonts, bounds=(oest, nord - (H + 2 * M) * pas, oest + (W + 2 * M) * pas, nord), res=pas)
    z = dem[0].astype('float32')
    z[~np.isfinite(z)] = 0
    z = z[:H + 2 * M, :W + 2 * M]
    assert z.shape == (H + 2 * M, W + 2 * M), z.shape
    # Comprova que la graella coincideix amb la de r_*.webp
    k = idx['peces'][len(idx['peces']) // 2]
    fy, fx = map(int, k.split('_'))
    r = np.asarray(Image.open(os.path.join(REL, 'r_%s.webp' % k)).convert('RGB')).astype('int32')
    rr = r[..., 0] * 256 + r[..., 1]
    zz = z[M + fy * P:M + fy * P + rr.shape[0], M + fx * P:M + fx * P + rr.shape[1]]
    dif = np.abs(np.round(zz) - rr)
    print('Diferència amb r_%s: mitjana %.2f m, màx %.1f m' % (k, dif.mean(), dif.max()))
    assert dif.mean() < 1, 'la graella no coincideix'

    lat = nord - (np.arange(z.shape[0]) + 0.5) * pas                      # latitud de cada fila
    ddy = pas * 110574.0
    ddx = (pas * 111320.0 * np.cos(np.radians(lat))).astype('float32')[:, None]
    # Pendent (Horn)
    zp = np.pad(z, 1, mode='edge')
    a, b, c = zp[:-2, :-2], zp[:-2, 1:-1], zp[:-2, 2:]
    d, f = zp[1:-1, :-2], zp[1:-1, 2:]
    g, h, i = zp[2:, :-2], zp[2:, 1:-1], zp[2:, 2:]
    dzdx = ((c + 2 * f + i) - (a + 2 * d + g)) / (8 * ddx)               # cap a l'est
    dzdn = ((a + 2 * b + c) - (g + 2 * h + i)) / (8 * ddy)               # cap al nord
    pend = np.degrees(np.arctan(np.hypot(dzdx, dzdn))).astype('float32')
    del zp, a, b, c, d, f, g, h, i

    # Només calculem el sol dins el mapa (els receptors); el marge només fa ombra
    zi = z[M:M + H, M:M + W]
    ex = dzdx[M:M + H, M:M + W]
    en = dzdn[M:M + H, M:M + W]
    lati = np.radians(lat[M:M + H])[:, None]
    hores = np.zeros((H, W), 'float32')
    dec = np.radians(DECL)
    zmax, zmin = float(z.max()), float(zi[zi > 0].min())
    # Distàncies del raig: fines a prop, cada cop més espaiades lluny
    dists, dd = [], ddy * 0.75
    while dd < DIST_MAX:
        dists.append(dd)
        dd = dd + ddy * 0.75 if dd < 40 * ddy else dd * 1.04
    t0 = time.time()
    for minut in np.arange(PAS_MIN / 2, 24 * 60, PAS_MIN):
        hang = np.radians((minut / 60.0 - 12) * 15)                       # angle horari
        sin_e = np.sin(lati) * np.sin(dec) + np.cos(lati) * np.cos(dec) * np.cos(hang)
        if float(sin_e.max()) <= 0:
            continue
        e = np.arcsin(np.clip(sin_e, -1, 1))
        # Azimut des del nord, en sentit horari
        cos_az = (np.sin(dec) - np.sin(lati) * sin_e) / (np.cos(lati) * np.cos(e))
        az = np.arccos(np.clip(cos_az, -1, 1))
        if hang > 0:
            az = 2 * np.pi - az
        se, ce = np.sin(e), np.cos(e)
        sx, sn = np.sin(az) * ce, np.cos(az) * ce                         # vector cap al sol (est, nord, amunt=se)
        # (1) de cara al sol: normal (-dz/dx, -dz/dn, 1) · sol > 0
        sol = ((-ex * sx - en * sn + se) > 0) & (se > 0)
        # (2) ombra projectada: algun punt en direcció al sol més alt que la línia del sol
        azm, em = float(np.median(az)), float(np.median(e))
        tg = np.tan(e).astype('float32')
        for dm in dists:
            if dm * np.tan(em) > zmax - zmin:
                break
            oy = int(round(-dm * np.cos(azm) / ddy))
            ox = int(round(dm * np.sin(azm) / float(ddx[M + H // 2, 0])))
            y0, y1 = max(0, -(M + oy)), min(H, z.shape[0] - M - oy)
            x0, x1 = max(0, -(M + ox)), min(W, z.shape[1] - M - ox)
            if y1 <= y0 or x1 <= x0:
                break
            alt = z[M + oy + y0:M + oy + y1, M + ox + x0:M + ox + x1]
            tapa = alt > zi[y0:y1, x0:x1] + dm * tg[y0:y1]
            sol[y0:y1, x0:x1] &= ~tapa
            if not sol.any():
                break
        hores += sol * (PAS_MIN / 60.0)
        print('  %02d:%02d  sol a %.0f %%  (%.0f s)' % (minut // 60, minut % 60, sol.mean() * 100, time.time() - t0), flush=True)

    pi = pend[M:M + H, M:M + W]
    PE = np.round(np.clip(pi, 25, 55) - 25).astype('uint8')             # pendent: 25° (o menys) a 55° (o més), en graus
    # Mediana 3 x 3: treu el gra que deixen els raigs d'ombra sobre una graella discreta, sense moure les vores
    hp = np.pad(hores, 1, mode='edge')
    hores = np.median(np.stack([hp[1 + dy:1 + dy + H, 1 + dx:1 + dx + W] for dy in (-1, 0, 1) for dx in (-1, 0, 1)]), axis=0)
    SO = np.clip(np.round(hores * 4), 0, 255).astype('uint8')            # hores de sol, en quarts d'hora
    for k in idx['peces']:
        fy, fx = map(int, k.split('_'))
        sl = (slice(fy * P, (fy + 1) * P), slice(fx * P, (fx + 1) * P))
        Image.fromarray(PE[sl], 'L').save(os.path.join(REL, 'p_%s.webp' % k), 'WEBP', lossless=True, quality=100, method=6)
        Image.fromarray(SO[sl], 'L').save(os.path.join(REL, 's_%s.webp' % k), 'WEBP', lossless=True, quality=100, method=6)
    idx['terreny'] = {
        'pendent': 'p_FILA_COL.webp: pendent en graus = valor + 25 (0 = 25° o menys, 30 = 55° o més). Horn (1981), 3 x 3 píxels',
        'sol': 's_FILA_COL.webp: hores de sol directe el 21 de desembre = valor / 4. Cada %d min, ombra projectada fins a %d km, cel serè' % (PAS_MIN, DIST_MAX / 1000)
    }
    json.dump(idx, open(os.path.join(REL, 'index.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('Fet: %d peces. Hores de sol: mitjana %.1f h, %.0f %% dels píxels amb menys de 2 h' % (
        len(idx['peces']), hores.mean(), (hores < 2).mean() * 100))


if __name__ == '__main__':
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    main(sys.argv[1])
