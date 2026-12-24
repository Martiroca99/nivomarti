"""Història de la neu vista pel satèl·lit a les estacions d'esquí i a les rutes d'esquí de muntanya
(dades/llocs_historia.json), a partir dels fotogrames setmanals del timelapse. Sense Earth Engine: numpy + Pillow.

Fonts (totes ja al repositori):
  dades/timelapse/index.json       llista de fotogrames per temporada (diumenges de novembre a maig)
  dades/timelapse/AAAA/DATA_hd.png fotograma de 2000 x 1146 píxels en Web Mercator (~72 m de costat al Pirineu), límits a
                                   index.json["limits"]; si no hi ha la versió HD, la de 1000 x 573 (~145 m)
  dades/pistes/ID.json             traçat de les pistes d'OpenStreetMap de cada estació (el mateix del mapa de la pàgina,
                                   scripts/llocs.py: alpí si l'estació en té, si no nòrdic)
  dades/rutes/rutes.json           traçat aproximat de cada ruta, amb una mostra cada 25 m i la seva altitud (relleu
                                   Copernicus GLO-30, scripts/rutes_traca.py); les mostres de fora de l'àmbit no compten
                                   (el tram final d'alguns cims de la ratlla) i la «cota des del cim» comença a l'última de dins.
                                   Tampoc no compten les de dins que cauen en un píxel retallat pel límit (mostres_retallades)
  dades/zones.geojson              àmbit (zones nivoclimàtiques de l'ICGC): els punts de fora no compten

Mètode:
  Fotograma = la setmana. Cada fotograma (scripts/timelapse_neu.py) és l'última observació clara Sentinel-2 de cada píxel
  dels 14 dies anteriors al diumenge: neu = blau (29,78,216) amb opacitat >= 50 %, no vist (núvol tots 14 dies) =
  groc (250,204,21) amb opacitat >= 25 %, transparent = sense neu.
  Estació: els píxels del fotograma que toca alguna pista (mostra cada 15 m al llarg de cada pista, un sol cop per píxel,
       només dins l'àmbit). % de pistes amb neu = píxels amb neu / píxels vistos. Els no vistos no compten ni com a neu ni
       com a terra; si més de la meitat dels píxels de pistes no es veuen, la setmana és «sense dades» (null).
  Ruta: les mostres de 25 m del traçat. % de la ruta amb neu = mostres amb neu / mostres vistes (mateixa regla del no vist).
       Cota de neu contínua des del cim: es baixa pel traçat des del cim i s'atura al primer tram de 100 m o més (4 mostres)
       vist i sense neu; la cota és l'altitud més baixa amb neu abans d'aquest tall (els trams no vistos no tallen ni
       allarguen). Un tall més curt que 100 m és d'un sol píxel i pot ser una cresta escombrada pel vent.
  Setmana del calendari: 0 = la que comença el 7 de novembre (7-13 nov.), 29 = la que acaba cap a l'1 de juny.
  Resum per temporada: setmanes amb >= 50 % de les pistes nevades (estació) o >= 90 % de la ruta nevada (ruta, «finestra»),
       primera i última. Per a les temporades completes (totes menys l'actual): mediana, mínim i màxim (amb la temporada) de
       les setmanes, i la «finestra típica» = setmanes del calendari en què ho és en almenys 5 de 9 temporades (si en
       falta alguna, la majoria simple). Una setmana sense dades compta com a «no» (no ho podem dir).

Limitacions (també a com-funciona.html):
  - El satèl·lit no distingeix la neu natural de la fabricada ni de la trepitjada: a les estacions és «neu vista pel
    satèl·lit a les pistes», mai «neu natural», i no és el que diu el comunicat de neu de l'estació.
  - Píxel de ~72 m: les pistes estretes (camins, enllaços, pistes de bosc) queden barrejades amb el bosc del costat; als
    boscos tancats el satèl·lit sovint no veu la neu de terra.
  - Setmana = l'última observació clara de 14 dies: una nevada o una fusió dels últims dies pot no sortir-hi encara.
  - El traçat de les rutes és aproximat. No diu res de l'estat de la neu, de si s'hi pot esquiar ni de la seguretat: per a
    l'allau, el butlletí (BPA) i el Geoíndex Allaus de l'ICGC.
"""
import datetime as dt, json, math, os, statistics, sys
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from llocs import Zones, km, llocs, ruta, llegeix, toca_limit  # noqa: E402

LLINDAR_EST, LLINDAR_RUTA = 50, 90       # % de pistes / % de ruta
MAX_NO_VIST = 0.5
TALL_M = 100                             # un tram sense neu de 100 m o més talla la neu contínua des del cim
SETMANES = 30
MIN_FOTOGRAMES = 50                      # amb menys, «mai nevada» no demostra que el fotograma s'acabi allà
VORA_M = 75                              # un píxel del fotograma fa ~72 m: més enllà el límit no el pot retallar


def merc(lat):
    return math.log(math.tan(math.pi / 4 + math.radians(lat) / 2))


def setmana(d):
    """Setmana del calendari de la temporada: 0 = 7-13 de novembre."""
    t = d.year if d.month >= 8 else d.year - 1
    return (d - dt.date(t, 11, 7)).days // 7


class Projeccio:
    def __init__(self, limits, mida):
        (self.s, self.w), (self.n, self.e) = limits
        self.W, self.H = mida
        self.ms, self.mn = merc(self.s), merc(self.n)

    def px(self, lat, lon):
        x = int((lon - self.w) / (self.e - self.w) * self.W)
        y = int((self.mn - merc(lat)) / (self.mn - self.ms) * self.H)
        return (x, y) if 0 <= x < self.W and 0 <= y < self.H else None


def classes(fitxer):
    """Matriu de classes: 1 = neu, 2 = no vist, 0 = sense neu (o fora)."""
    a = np.asarray(Image.open(ruta(fitxer)).convert('RGBA'))
    r, g, b, al = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
    neu = (b > r + 100) & (al >= 128)
    nuvol = (r > 200) & (g > 150) & (b < 100) & (al >= 64)
    out = np.zeros(al.shape, np.uint8)
    out[nuvol] = 2
    out[neu] = 1
    return out


def pixels_pistes(linies, proj, zones):
    vist = set()
    for l in linies:
        for (a, b), (c, d) in zip(l, l[1:]):
            n = max(1, int(km(a, b, c, d) * 1000 / 15))
            for k in range(n + 1):
                lat, lon = a + (c - a) * k / n, b + (d - b) * k / n
                p = proj.px(lat, lon)
                if p and p not in vist:
                    z = zones.de(lat, lon)
                    if z and z['dins']:
                        vist.add(p)
    return vist


def pct_estacio(cl, idx):
    v = cl[idx[1], idx[0]]
    n = len(v)
    nv = int((v == 2).sum())
    if not n or nv > MAX_NO_VIST * n:
        return None
    return round(100 * int((v == 1).sum()) / (n - nv))


def mostres_retallades(vs, vora):
    """Mostres que tenen el límit de les zones a tocar i que no surten nevades en cap fotograma: el fotograma hi és buit perquè
    acaba allà, no perquè no hi hagi neu. Totes dues condicions calen: lluny del límit, un lloc sempre sense neu és una dada."""
    return np.array(vora, bool) & ~np.any([v == 1 for v in vs], axis=0)


def ruta_setmana(v, alts):
    n = len(v)
    nv = int((v == 2).sum())
    if not n or nv > MAX_NO_VIST * n:
        return None, None
    pct = round(100 * int((v == 1).sum()) / (n - nv))
    # Des del cim cap avall
    cota, sec = None, 0
    tall = TALL_M // 25
    for i in range(n - 1, -1, -1):
        if v[i] == 1:
            sec = 0
            cota = alts[i] if cota is None else min(cota, alts[i])
        elif v[i] == 0:
            sec += 1
            if sec >= tall:
                break
    return pct, (None if cota is None else int(round(cota)))


def resum(temporades, llindar, actual):
    """temporades: {any: [[data, pct, ...], ...]}"""
    res, per_set = {}, {}
    completes = [t for t in sorted(temporades) if t != actual]
    for t, ll in temporades.items():
        ll = list({setmana(dt.date.fromisoformat(x[0])): x for x in ll}.values())    # el fotograma «ara» cau a la setmana d'un diumenge: compta un cop
        si = [x for x in ll if x[1] is not None and x[1] >= llindar]
        res[t] = {'n': len(si), 'primera': si[0][0] if si else None, 'ultima': si[-1][0] if si else None,
                  'sense_dades': sum(1 for x in ll if x[1] is None), 'setmanes': len(ll)}
        if t != actual:
            for x in si:
                k = setmana(dt.date.fromisoformat(x[0]))
                per_set.setdefault(k, set()).add(t)
    ns = [(res[t]['n'], t) for t in completes]
    calen = None
    if ns:
        mn = min(ns, key=lambda q: (q[0], -int(q[1])))     # en empat, la més recent
        mx = max(ns, key=lambda q: (q[0], int(q[1])))
        cal_min = 5 if len(completes) == 9 else len(completes) // 2 + 1
        tipic = sorted(k for k, s in per_set.items() if len(s) >= cal_min and 0 <= k < SETMANES)
        calen = {'temporades': len(completes), 'mediana': statistics.median([q[0] for q in ns]),
                 'min': [mn[0], mn[1]], 'max': [mx[0], mx[1]], 'llindar_temporades': cal_min,
                 'tipic': tipic, 'tipic_ini': tipic[0] if tipic else None, 'tipic_fi': tipic[-1] if tipic else None,
                 'per_setmana': {str(k): len(per_set.get(k, ())) for k in range(SETMANES)}}
    return res, calen


def main():
    idx = llegeix('dades', 'timelapse', 'index.json')
    temps = idx['temporades']
    actual = max(temps, key=int)
    zones = Zones()
    projs = {'hd': Projeccio(idx['limits'], idx['mida_hd']), 'sd': Projeccio(idx['limits'], idx['mida'])}
    # Geometries
    ests = {}
    noms = {x['id']: x['nom'] for x in llocs()}
    for f in sorted(os.listdir(ruta('dades', 'pistes'))):
        if f.endswith('.json'):
            k = f[:-5]
            ls = llegeix('dades', 'pistes', f)
            if not ls:               # estació sense pistes a OpenStreetMap (scripts/llocs.py, SENSE_PISTES)
                continue
            ests[k] = {q: pixels_pistes(ls, p, zones) for q, p in projs.items()}
    rts = {}
    for r in llegeix('dades', 'rutes', 'rutes.json')['rutes']:
        # Només les mostres dins l'àmbit (com scripts/llocs.py): alguns cims de la ratlla queden fora (Finestrelles, Molières)
        ms = [m for m in r['mostres'] if m[6] and (zones.de(m[1], m[2]) or {}).get('dins')]
        vora = [toca_limit(m[1], m[2], zones, VORA_M) for m in ms]
        geo = {}
        for q, p in projs.items():
            pp = [(p.px(m[1], m[2]), m[3], vora[i]) for i, m in enumerate(ms)]
            pp = [x for x in pp if x[0]]
            geo[q] = ((np.array([x[0][0] for x in pp]), np.array([x[0][1] for x in pp])), [x[1] for x in pp], [x[2] for x in pp])
        rts[r['id']] = {'nom': r['nom'], 'geo': geo, 'cim_alt': r['cim_alt'], 'alt_ini': r['alt_ini']}
    idx_est = {k: {q: (np.array([p[0] for p in s]), np.array([p[1] for p in s])) for q, s in g.items()} for k, g in ests.items()}

    out_e = {k: {} for k in ests}
    out_r = {k: {} for k in rts}
    lect = {k: [] for k in rts}              # (temporada, dia, mida, classe de cada mostra)
    for t in sorted(temps, key=int):
        for fr in temps[t]:
            if fr.get('amaga'):      # posterior a l'última imatge clara: la resta del web tampoc no el mostra (timelapse_ara.py)
                continue
            q = 'hd' if fr.get('hd') and os.path.exists(ruta(fr['hd'])) else 'sd'
            fitxer = fr['hd'] if q == 'hd' else fr['f']
            if not os.path.exists(ruta(fitxer)):
                continue
            cl = classes(fitxer)
            for k in ests:
                out_e[k].setdefault(t, []).append([fr['d'], pct_estacio(cl, idx_est[k][q])])
            for k, r in rts.items():
                ii = r['geo'][q][0]
                lect[k].append((t, fr['d'], q, cl[ii[1], ii[0]]))
    for k, r in rts.items():
        bones = {}
        for q, (_, alts, vora) in r['geo'].items():
            vs = [v for _, _, q_, v in lect[k] if q_ == q]
            bones[q] = ~mostres_retallades(vs, vora) if len(vs) >= MIN_FOTOGRAMES else np.ones(len(alts), bool)
        r['mostres'] = int(bones['hd'].sum())
        for t, d, q, v in lect[k]:
            p, c = ruta_setmana(v[bones[q]], np.array(r['geo'][q][1])[bones[q]])
            out_r[k].setdefault(t, []).append([d, p, c])
    res = {'generat': dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ'), 'actual': actual,
           'llindar_estacio': LLINDAR_EST, 'llindar_ruta': LLINDAR_RUTA, 'setmana0': '11-07',
           'font': 'Fotogrames setmanals del timelapse Sentinel-2 (dades/timelapse, última observació clara de 14 dies), scripts/llocs_historia.py',
           'estacions': {}, 'rutes': {}}
    for k, tt in out_e.items():
        r_, c_ = resum(tt, LLINDAR_EST, actual)
        res['estacions'][k] = {'nom': noms.get(k, k), 'pixels': len(ests[k]['hd']), 'temporades': tt, 'resum': r_, 'calendari': c_}
    for k, tt in out_r.items():
        r_, c_ = resum(tt, LLINDAR_RUTA, actual)
        # Cota mediana de neu contínua des del cim, per temporada (setmanes amb dada)
        for t, ll in tt.items():
            cs = [x[2] for x in ll if x[2] is not None]
            r_[t]['cota_mediana'] = int(statistics.median(cs)) if cs else None
        res['rutes'][k] = {'nom': rts[k]['nom'], 'mostres': rts[k]['mostres'], 'alt_ini': rts[k]['alt_ini'], 'cim_alt': rts[k]['cim_alt'],
                           'temporades': tt, 'resum': r_, 'calendari': c_}
    json.dump(res, open(ruta('dades', 'llocs_historia.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    for k, v in res['estacions'].items():
        c = v['calendari']
        print('%-14s px=%4d  %s  mediana %s, min %s, max %s' % (k, v['pixels'], ' '.join('%s:%d' % (t[2:], v['resum'][t]['n']) for t in sorted(v['resum'])), c['mediana'], c['min'], c['max']))
    for k, v in res['rutes'].items():
        c = v['calendari']
        print('%-24s %s  mediana %s  tipic %s-%s' % (k, ' '.join('%s:%d' % (t[2:], v['resum'][t]['n']) for t in sorted(v['resum'])), c['mediana'], c['tipic_ini'], c['tipic_fi']))


if __name__ == '__main__':
    main()
