"""Tria la història del dia per al reel de les 18 h i n'escriu els textos i les escenes (escenes.html les dibuixa).

La fan servir automatic.py (cada dia) i prova_historia.py (amb dies passats).

Totes les xifres surten de les dades del web (dades/) i de les estacions del Meteocat, amb les mateixes funcions que el web
(instagram_xema.js). Cada història posa una condició: si cap no la compleix, no es fa res i surt el reel de sempre. Puntua la més
destacada; la mateixa mena d'història no torna a sortir fins al cap d'uns dies (ESPERA), i una que depèn de la imatge del satèl·lit no
es repeteix amb la mateixa imatge. Les frases porten sempre la data: el reel es prepara el dia abans i mai no diu «avui».
"""
import datetime as dt
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mon  # noqa: E402
import instagram as I  # noqa: E402
import instagram_carena as C  # noqa: E402
import instagram_reels as V  # noqa: E402
import instagram_revisio as R  # noqa: E402

DES_DE = '2026-12-27'       # primer dia amb aquests reels a les 18 h: el 26 s'acaben els vídeos de xarxes/reels-marti
HORA = '18'
P = 60 / 76                 # la música va a 76 pulsacions: tots els canvis d'escena cauen a temps
ESCALA = 1.376              # ampliació del món a les escenes d'estacions
LLOC = {'Aran - Franja Nord de la Pallaresa': "a l'Aran i el nord del Pallars", 'Ribagorçana - Vall Fosca': 'a la Ribagorçana i la Vall Fosca',
        'Pallaresa': 'a la Pallaresa', 'Perafita - Puigpedrós': 'a Perafita-Puigpedrós', 'Vessant Nord del Cadí - Moixeró': 'al nord del Cadí-Moixeró',
        'Ter - Freser': 'al Ter-Freser', 'Prepirineu': 'al Prepirineu'}
NOM = {'Aran - Franja Nord de la Pallaresa': 'Aran i nord del Pallars', 'Ribagorçana - Vall Fosca': 'Ribagorçana i Vall Fosca',
       'Vessant Nord del Cadí - Moixeró': 'Nord del Cadí-Moixeró'}
NOMBRE = {2: 'dos', 3: 'tres', 4: 'quatre', 5: 'cinc', 6: 'sis', 7: 'set', 8: 'vuit', 9: 'nou', 10: 'deu', 11: 'onze', 12: 'dotze', 13: 'tretze', 14: 'catorze'}


def nombre(n):
    return NOMBRE.get(n, str(n))


def dies_enrere(d, n):
    return (dt.date.fromisoformat(d) - dt.timedelta(days=n)).isoformat()


def mx(lo):
    return (lo * 111319.49079327358 + mon.R0) / mon.T - mon.C0


def px(lo, la):
    """Punt del món (2.560 px d'ample) d'una longitud i una latitud."""
    return [round(mx(lo) * 512, 1), round((mon.R0 / mon.T - mon.F0 - I.my(la) * 6378137 / mon.T) * 512, 1)]


# ---------------------------------------------------------------- text de cada escena
def linia(t, mida, pes=750, dalt=0, suau=False):
    """Una frase, partida perquè hi càpiga i sense deixar cap paraula sola a l'última línia."""
    f, d = C.T(mida, pes), I.ImageDraw.Draw(I.Image.new('L', (8, 8)))
    parts = [x for tros in t.split('\n') for x in I.parteix(d, tros, f, 940)]
    if len(parts) == 2 and '\n' not in t:       # dues línies equilibrades
        ps = t.split()
        parts = min(([' '.join(ps[:i]), ' '.join(ps[i:])] for i in range(1, len(ps))), key=lambda q: max(d.textlength(x, font=f) for x in q))
    if max(d.textlength(x, font=f) for x in parts) > 945:
        raise ValueError('no hi cap: %s' % t)
    return [{'t': x, 'mida': mida, 'pes': pes, 'dalt': dalt if i == 0 else 0, 'suau': suau} for i, x in enumerate(parts)]


def alcada(ls):
    return sum(x['mida'] + x.get('dalt', 0) for x in ls)


def bloc(titol=None, xifra=None, sub=None, nota=None):
    """Titular o xifra que compta, frase i nota, entre la marca i la carena (380 px); redueix el titular si no hi cap."""
    for m in (112, 104, 96, 88, 80, 72):
        ls = []
        if xifra:
            a, b, u = xifra[:3]
            ls.append({'compta': [a, b], 'unitat': u, 'signe': xifra[3] if len(xifra) > 3 else '', 'mida': round(m * 1.45), 'pes': 750})
        if titol:
            ls += linia(titol, m)
        if sub:
            ls += linia(sub, 54 if m > 80 else 50, 700, 8)
        if nota:
            ls += linia(nota, 35, 600, 14, True)
        if alcada(ls) <= 378:
            return ls
    raise ValueError('text massa llarg: %s' % (titol or sub))


# ---------------------------------------------------------------- dades
class Dia:
    def __init__(self, dia, lectures, estacions):
        self.dia = dia
        self.D = I.Dades(dia, None)
        self.L, self.E = lectures, {e['codi_estacio']: e for e in estacions}
        self.fi = max(l['data_lectura'] for l in lectures)[:19] if lectures else None
        self._g = {}
        self.vistes = []        # parelles d'estacions comparades fa poc
        self.repetides = set()  # estacions protagonistes dels últims dies, de qualsevol història
        self.zones_vistes = {}  # dies que fa que va sortir cada zona (h_zona)
        self.fa_nevada = 999
        self.fotos = {x['data']: x for x in I.J('dades/modis_diari.json')['dies']}
        self.ultima_foto = max(d for d in self.fotos if d <= dia)

    def gruix(self, enrere=0):
        """Gruix de cada estació fa «enrere» dies, a la mateixa hora, com el diu el web. Sense les que fallen."""
        if enrere not in self._g:
            f = dt.datetime.fromisoformat(self.fi) - dt.timedelta(days=enrere)
            ll = [l for l in self.L if f - dt.timedelta(days=4) < dt.datetime.fromisoformat(l['data_lectura'][:19]) <= f]
            n = {}
            for l in ll:
                if f - dt.datetime.fromisoformat(l['data_lectura'][:19]) < dt.timedelta(days=3):
                    n[l['codi_estacio']] = n.get(l['codi_estacio'], 0) + 1
            with tempfile.TemporaryDirectory() as t:
                p = [os.path.join(t, x) for x in ('l.json', 'e.json', 's.json')]
                json.dump(ll, open(p[0], 'w'))
                json.dump(list(self.E.values()), open(p[1], 'w'))
                if ll:
                    subprocess.run(['node', os.path.join(mon.ARREL, 'xarxes', 'instagram_xema.js'), *p], check=True, capture_output=True)
                s = json.load(open(p[2])) if ll else {'est': []}
            # 80 % de les lectures dels últims tres dies (una cada mitja hora)
            self._g[enrere] = {e['codi']: e for e in s['est'] if n.get(e['codi'], 0) >= .8 * 144}
        return self._g[enrere]

    def canvis(self, dies):
        a, b = self.gruix(dies), self.gruix()
        out = []
        for c, e in b.items():
            if c in a and 'longitud' in self.E[c]:
                out.append(dict(codi=c, nom=nom_estacio(e['nom']), alt=int(e['alt']), abans=a[c]['gruix'], ara=e['gruix'], dif=e['gruix'] - a[c]['gruix'],
                                comarca=e['comarca'], p=px(float(self.E[c]['longitud']), float(self.E[c]['latitud']))))
        return sorted(out, key=lambda e: -e['dif'])

    def hora(self):
        """L'hora oficial de l'última lectura (la XEMA la dona en temps universal)."""
        from zoneinfo import ZoneInfo
        t = dt.datetime.fromisoformat(self.fi).replace(tzinfo=dt.timezone.utc).astimezone(ZoneInfo('Europe/Madrid'))
        return t.date().isoformat(), '%d.%02d h' % (t.hour, t.minute)

    def foto_neta(self, d):
        x = self.fotos.get(d)
        return bool(x and x.get('visible', 0) >= 90 and not x.get('dubtos'))


A_LLOC = {'VS': 'al Lac Redon', 'Z1': 'a la Bonaigua', 'Z9': "al Prat d'Aguiló", 'ZE': 'al Port del Comte'}     # les que porten article


def nom_estacio(n):
    return C.nom_curt(re.sub(r'^(?:.* - )?(?:el )?', '', n, flags=re.I))


def on(e):
    """«a Sasseuva», «a la Bonaigua»… i l'altitud."""
    return A_LLOC.get(e['codi'], 'a ' + e['nom']), '%s m' % I.num(e['alt'])


def dues_dates(a, b):
    """«el 15 i el 24 de desembre», «el 28 de desembre i l'11 de gener»."""
    return '%s i %s' % (V.el(a, False).rsplit(' de', 1)[0].rsplit(" d'", 1)[0] if a[:7] == b[:7] else V.el(a, False), V.el(b, False))


# ---------------------------------------------------------------- escenes
TERRA, TERRA2 = [1110, 2110, 1190, .85], [1125, 2115, 1190, .89]
AMPLA, PROP = [1200, 2080, 1035, .585], [1130, 2080, 1045, .70]


def cam_est(e, s=ESCALA):
    """Càmera d'estacions: l'estació a la meitat de baix, sense ensenyar res fora del relleu."""
    x = min(max(e['p'][0] + 130, 218.45 + 540 / s + 10), 1723 - 540 / s - 10)
    y = min(max(e['p'][1] + 120, 1930), 2260)
    return [x, y, 1235, s]


def deriva(c, dx=16, dy=5, z=1.0):
    return [c[0] + dx, c[1] + dy, c[2], c[3] * z]


def esc(tipus, beats, text, cam, cam2=None, **k):
    return dict(tipus=tipus, beats=beats, text=text, cam=cam, cam2=cam2 or deriva(cam), **k)


def esc_pelicula(X, dies, titol, beats=6):
    nets = all(X.foto_neta(d) for d in dies)
    nota = 'Una foto cada dia, satèl·lit NOAA-20 (NASA)' + ('' if nets else '.\nEl blanc pot ser neu o núvols')
    return esc('pelicula', max(beats, 2 + len(dies) * .5), bloc(titol, nota=nota), AMPLA, PROP, dies=dies, etiquetes=[I.dcurta(d) for d in dies])


def cam_s2(X, zona=None, baix=False):
    b = X.s2
    if not zona:
        if baix:        # tot el mapa, amb la recta dels hiverns a sota
            c = [b[0] + b[2] / 2, b[1] + b[3] / 2, 1012, .845]
            return c, [c[0] - 12, c[1], 1012, .87]
        k = 1262 / b[3]     # de la carena fins a baix de tot, fent camí de ponent a llevant
        return [[b[0] + x, b[1] + b[3] / 2, 1305, k] for x in (540 / k + 12, 540 / k + 190)]
    n = [float(v) for p in X.zones[zona] for v in re.findall(r'[\d.]+', p)]
    x0, x1, y0, y1 = min(n[::2]), max(n[::2]), min(n[1::2]), max(n[1::2])
    s = max(1262 / b[3], min(1.9, 900 / (x1 - x0), 560 / (y1 - y0)))
    cx = min(max((x0 + x1) / 2, b[0] + 540 / s), b[0] + b[2] - 540 / s)
    cy = (y0 + y1) / 2
    y = min(1030, 680 + (cy - b[1]) * s)        # que el mapa arribi sempre fins a la carena
    return [cx, cy, y, s], [cx, cy, y, s * 1.04]


def esc_mapa(X, text, beats=6, zona=None, recta=None):
    a, b = cam_s2(X, zona, bool(recta))
    return esc('mapa', beats, text, a, b, **({'zona': zona} if zona else {}), **({'recta': recta} if recta else {}))


def hiverns(X):
    """[temporada, km²] dels hiverns que es poden comparar el dia de la imatge i, al final, el d'ara: els de la portada i la crònica
    (I.mateix_dia). None si la portada no en dona la posició."""
    A = I.mateix_dia(X.D)
    return [[I.nom_hivern(a), I.desenes(A[a])] for a in sorted(A)] + [[I.temporada(X.D.img), X.D.z[I.TOT]['km2']]] if A else None


def recta_hiverns(X):
    H = X.hiverns
    vs = [v for _, v in H]
    mx_, mn = max(vs), min(vs)
    marge = (mx_ - mn) * .06 or 1
    punts = []
    for i, (t, v) in enumerate(H):
        u = i == len(H) - 1
        extrem = v == mx_ and not u and abs(v - H[-1][1]) > .28 * (mx_ - mn)
        punts.append(dict(v=v, fort=u, txt='%s km²' % I.num(v) if u or extrem else '', nom='Aquest hivern' if u else t if extrem else ''))
    for p in punts:
        r = (p['v'] - mn) / ((mx_ - mn) or 1)
        p['ancora'] = 'start' if r < .1 else 'end' if r > .9 else 'middle'
    return dict(titol='Superfície amb neu %s, hivern per hivern' % I.epoca(X.D.img).lower().replace('mitjans', 'a mitjans').replace('principis', 'a principis').replace('finals', 'a finals'),
                min=mn - marge, max=mx_ + marge, punts=punts)


def esc_tanca(X, titol, sub, beats=3):
    """Tancament, amb els límits de les zones: l'última foto si és neta; si no, el mapa Sentinel-2 mentre encara val, o el relleu."""
    d = X.ultima_foto
    if X.foto_neta(d) and d != X.D.img:
        return esc('foto', beats, bloc(titol, nota=sub + '.\nFoto: NOAA-20, NASA, ' + I.dllarga(d, False)), [1115, 2110, 1045, .72], [1115, 2110, 1045, .76], dia=d, zona='*')
    if prou_vist(X):
        a, b = cam_s2(X)
        return esc('mapa', beats, bloc(titol, nota=sub + '.\nImatge: Sentinel-2, ' + I.dllarga(X.D.img, False)), b, a, zona='*')
    return esc('relleu', beats, bloc(titol, nota=sub), TERRA, TERRA2, zona='*')


TANCAMENTS = [('Tota la neu del Pirineu, a laneuenxifres.cat', 'Mapes, gruixos i hiverns passats'),
              ('I a la teva vall?\nlaneuenxifres.cat', "Busca-hi cims, refugis i estacions d'esquí"),
              ('Mira-ho zona a zona', 'laneuenxifres.cat, la neu mesurada des del satèl·lit'),
              ('Les dades de cada dia, a laneuenxifres.cat', 'Sentinel-2 i estacions del Meteocat')]


def tanca(X):
    return esc_tanca(X, *TANCAMENTS[X.D.n % len(TANCAMENTS)])


# ---------------------------------------------------------------- històries: cada una torna None o (punts, clau, escenes, estacions, peu, etiquetes)
FONT_XEMA = 'Gruix: estacions automàtiques del Meteocat, dades provisionals (%s, %s).'
FONT_FOTO = 'Fotos: satèl·lit NOAA-20, NASA.'
FONT_S2 = 'Superfície amb neu: Copernicus Sentinel-2, imatge %s.'


def font_xema(X):
    d, h = X.hora()
    return FONT_XEMA % (I.dllarga(d), h)


def nota_xema(X, dies):
    d, h = X.hora()
    return 'Estacions del Meteocat. En blau, el gruix %s;\nen blanc, el canvi fins %s, %s' % (V.del_(dies_enrere(d, dies), False), V.el(d, False).replace('el ', 'al ', 1) if V.el(d).startswith('el ') else 'a ' + V.el(d, False), h)


def veines(L, e, n=7):
    """L'estació protagonista i les que es veuen senceres al mateix pla, prou separades perquè els textos no es toquin."""
    c, cm, f = cam_est(e), min(3.9, 235 / max(max(q['abans'], q['ara']) for q in L + [e])), C.carena(1080, 170)

    def quadre(q):      # el que ocupa a la pantalla: xifra, columna i nom
        x, y = 540 + (q['p'][0] - c[0]) * c[3], c[2] + (q['p'][1] - c[1]) * c[3]
        w = C.T(32, 650).getlength(q['nom'])
        baix = len(q['nom']) > 11 or q['p'][0] > 1150
        return (x - (w / 2 if baix else 30) - 8, y - max(q['abans'], q['ara']) * cm - (72 if q is e else 52), x + (w / 2 if baix else 34 + w) + 8, y + (48 if baix else 12))
    out, plens = [e], [quadre(e)]
    for q in L:
        a = quadre(q)
        if q is e or len(out) >= n or a[0] < 34 or a[2] > 1000 or a[3] > 1640 or a[1] < 700 + f[int(min(1079, max(0, (a[0] + a[2]) / 2)))]:
            continue
        if all(a[2] < b[0] or b[2] < a[0] or a[3] < b[1] or b[3] < a[1] for b in plens):
            out.append(q)
            plens.append(a)
    return out


def h_nevada(X):
    millor = None
    for dies in (3, 7) if X.fa_nevada > 7 else (3,):       # el mateix episodi no s'explica dos cops
        L = [e for e in X.canvis(dies) if e['alt'] >= 1700]
        if len(L) >= 5 and L[0]['dif'] >= 15 and L[2]['dif'] >= 8:
            punts = 45 + min(45, L[0]['dif']) + (8 if dies == 3 else 0)
            if not millor or punts > millor[0]:
                millor = (punts, dies, L)
    if not millor:
        return None
    punts, dies, L = millor
    a = L[0]
    lloc, alt = on(a)
    # la mateixa altitud i molta menys neu nova: el contrast de l'episodi
    B = [e for e in L[1:] if abs(e['alt'] - a['alt']) <= 120 and e['dif'] <= a['dif'] * .5 and abs(e['p'][0] - a['p'][0]) > 250]
    b = min(B, key=lambda e: (abs(e['alt'] - a['alt']) > 40, e['dif'])) if B else L[1]
    la, lb = veines(L, a), veines(L, b)
    d, h = X.hora()
    fotos = [dies_enrere(X.ultima_foto, k) for k in range(dies, -1, -1)]
    c = cam_est(a)
    s = [esc('estacions', 4, bloc(I.variant(X.D, 'On ha pujat més la neu?', 'On ha crescut més el gruix de neu?', 'Quina estació ha guanyat més neu?'),
                                  nota='Mira com canvia el gruix en %s dies.\nEstacions del Meteocat' % nombre(dies)), deriva(c), c, codis=[e['codi'] for e in la], pregunta=1),
         esc('estacions', 5, bloc(xifra=[0, a['dif'], 'cm', '+'], sub='de gruix %s, a %s, en %s dies' % (lloc, alt, nombre(dies)), nota=nota_xema(X, dies)), c, codis=[e['codi'] for e in la])]
    lb_, altb = on(b)
    if B:
        t = bloc(xifra=[0, b['dif'], 'cm', '+'] if b['dif'] > 0 else [0, b['dif'], 'cm'], sub='%s, a %s:\ngairebé la mateixa altitud' % (lb_, altb), nota='De %d a %d cm, segons el sensor del Meteocat' % (b['abans'], b['ara']))
        frase = '%s (%s), gairebé a la mateixa altitud, %s.' % (C.nom_curt(lb_), altb, 'ha pujat %d cm' % b['dif'] if b['dif'] > 0 else 'no ha pujat')
    else:
        t = bloc(xifra=[0, b['dif'], 'cm', '+'], sub='%s, a %s:\nel segon canvi més gran' % (lb_, altb), nota='De %d a %d cm, segons el sensor del Meteocat' % (b['abans'], b['ara']))
        frase = 'És on més ha pujat. El segon canvi més gran és %s (%s): %d cm.' % (lb_, altb, b['dif'])
    s += [esc('estacions', 5, t, cam_est(b), codis=[e['codi'] for e in lb])]
    if any(X.foto_neta(f) for f in fotos[-3:]):       # si l'episodi acaba tapat, les fotos només ensenyen núvols
        s.append(esc_pelicula(X, fotos, I.variant(X.D, 'Així ho ha vist el satèl·lit', "%s dies, des de l'espai" % nombre(dies).capitalize(), 'Dia a dia, des del satèl·lit')))
    s.append(tanca(X))
    peu = ['El gruix de neu ha pujat %d cm %s (%s) en %s dies.' % (a['dif'], lloc, alt, nombre(dies)), frase,
           "És el canvi del gruix que mesura el sensor, no tota la neu que ha caigut: la neu nova s'assenta i el vent la mou.",
           "Com l'has trobada, si hi has anat aquests dies?", font_xema(X) + (' ' + FONT_FOTO if any('dies' in e or 'dia' in e for e in s) else '')]
    return punts, 'nevada', s, la + lb, dies, peu, ('gruix', '#catalunya')


def h_baixada(X):
    dies = 7
    L = sorted((e for e in X.canvis(dies) if e['alt'] >= 1700 and e['abans'] >= 10), key=lambda e: e['dif'])
    if len(L) < 5 or L[0]['dif'] > -10 or L[2]['dif'] > -6 or L[-1]['dif'] > 8:
        return None
    a, b = L[0], min(L[1:], key=lambda e: (abs(e['dif']), -e['ara']))       # menys canvi, cap amunt o cap avall: l'última de la llista pot ser la que més ha pujat
    lloc, alt = on(a)
    lb_, altb = on(b)
    la, lb = veines(L, a), veines(L, b)
    fotos = [dies_enrere(X.ultima_foto, k) for k in range(dies, -1, -1)]
    s = [esc_pelicula(X, fotos, I.variant(X.D, 'Què li ha passat a la neu en una setmana?', 'Una setmana de neu, dia a dia')),
         esc('estacions', 6, bloc(xifra=[0, -a['dif'], 'cm', '−'], sub='de gruix %s, a %s, en set dies' % (lloc, alt), nota='Estacions del Meteocat. Amb línia discontínua,\nel gruix que hi havia fa set dies'), cam_est(a), codis=[e['codi'] for e in la]),
         esc('estacions', 6, bloc(xifra=[b['abans'], b['ara'], 'cm'], sub='%s, a %s:\non menys ha canviat' % (lb_, altb), nota="El gruix baixa quan la neu es fon,\nperò també quan s'assenta o se l'emporta el vent"), cam_est(b), codis=[e['codi'] for e in lb]),
         tanca(X)]
    peu = ['En una setmana, el gruix ha baixat %d cm %s (%s): de %d a %d.' % (-a['dif'], lloc, alt, a['abans'], a['ara']),
           'On menys ha canviat és %s (%s): %s.' % (lb_, altb, 'de %d a %d cm' % (b['abans'], b['ara']) if b['dif'] else 'continua en %d cm' % b['ara']),
           "Que el gruix baixi no vol dir que tota aquesta neu s'hagi fos: també s'assenta i el vent la mou.",
           font_xema(X) + ' ' + FONT_FOTO]
    return 42 - a['dif'] * .8, 'baixada', s, la + lb, dies, peu, ('gruix', '#catalunya')


def h_contrast(X):
    L = [e for e in X.canvis(7) if e['alt'] >= 1700]
    P_ = [(a['ara'] - b['ara'], a, b) for a in L for b in L if abs(a['alt'] - b['alt']) <= 60 and a['ara'] >= 25 and b['ara'] <= a['ara'] * .45
          and abs(a['p'][0] - b['p'][0]) > 200 and {a['codi'], b['codi']} not in X.vistes and not {a['codi'], b['codi']} & X.repetides]
    if not P_:
        return None
    dif, a, b = max(P_, key=lambda q: q[0])
    (la_, alta), (lb_, altb) = on(a), on(b)
    va, vb = veines(L, a), veines(L, b)
    s = [esc('estacions', 6, bloc(xifra=[0, a['ara'], 'cm'], sub='de neu %s,\na %s' % (la_, alta), nota='Gruix %s, estacions del Meteocat' % V.del_(X.hora()[0], False)), cam_est(a), codis=[e['codi'] for e in va]),
         esc('estacions', 6, bloc(xifra=[0, b['ara'], 'cm'], sub='%s, a %s:\npràcticament la mateixa altitud' % (lb_, altb), nota='Gruix %s, estacions del Meteocat' % V.del_(X.hora()[0], False)), cam_est(b), codis=[e['codi'] for e in vb]),
         esc_mapa(X, bloc("L'altitud no ho explica tot", nota='Pirineu català, %s, satèl·lit Sentinel-2' % I.dllarga(X.D.img, False)), 6) if prou_vist(X)
         else esc_pelicula(X, [dies_enrere(X.ultima_foto, k) for k in range(5, -1, -1)], "L'altitud no ho explica tot"), tanca(X)]
    peu = ['Dues estacions gairebé a la mateixa altitud: %s (%s) hi ha %d cm de neu; %s (%s), %d.' % (la_, alta, a['ara'], lb_, altb, b['ara']),
           "L'altitud compta, però també d'on venen les nevades, l'orientació i el vent.", 'Quina de les dues coneixes millor?',
           font_xema(X) + ' ' + (FONT_S2 % V.del_(X.D.img) if prou_vist(X) else FONT_FOTO)]
    return 30 + min(30, dif * .6), 'contrast', s, va + vb, 7, peu, ('gruix', '#catalunya')


def fila_zones(X, camp, unitat):
    zs = sorted((z for z in I.CURT if X.D.z[z].get(camp) is not None), key=lambda z: -X.D.z[z][camp])
    return zs, [dict(nom=NOM.get(z, z.replace(' - ', '-')), v=X.D.z[z][camp], fort=i == 0,
                     txt=(I.coma(X.D.z[z][camp]) if unitat == '%' else I.num(X.D.z[z][camp])) + ' ' + unitat) for i, z in enumerate(zs)]


def prou_vist(X):
    """La imatge clara encara explica la neu d'ara: és recent i, des d'aquell dia, el gruix no ha canviat gaire enlloc.
    Després d'una nevada, dir que és l'hivern amb menys neu seria enganyós encara que hi posem la data. I si alguna zona ja té una
    imatge més nova, o no es va veure prou bé, la del total no val ni per comparar zones ni per dir com va l'hivern."""
    if not X.D.comparables:
        return False
    dies = (dt.date.fromisoformat(X.fi[:10]) - dt.date.fromisoformat(X.D.img)).days
    if dies > 16:
        return False
    L = X.canvis(dies) if dies > 0 else []
    return dies <= 0 or len(L) >= 5 and all(abs(e['dif']) < 15 for e in L)


def h_imatge(X):
    """Ha arribat una imatge nova del Sentinel-2: quanta neu hi ha i què ha canviat des de l'anterior."""
    D = X.D
    S = [w for w in D.tl['temporades'][max(D.tl['temporades'])] if V.compta(w) and w['d'] < D.img]
    edat = (dt.date.fromisoformat(X.dia) - dt.date.fromisoformat(D.img)).days
    if edat > 3 or D.est or not S or D.z[I.TOT].get('visible', 0) < 90:
        return None
    ant = max(S, key=lambda w: w['d'])
    km, k0 = D.z[I.TOT]['km2'], round(ant['neu_ha'] / 100)
    dies = (dt.date.fromisoformat(D.img) - dt.date.fromisoformat(ant['d'])).days
    zs, files = fila_zones(X, 'pct_nevat', '%')
    verb = 'més' if km > k0 else 'menys'
    s = [esc_mapa(X, bloc(xifra=[k0, km, 'km²'], sub='de neu al Pirineu català.\nEl %s, %s' % (I.dllarga(ant['d'], False), I.num(k0)), nota='Satèl·lit Sentinel-2, %s' % V.el(D.img)), 7),
         esc('barres', 8, bloc('On és la neu?', nota='Part del terreny amb neu a cada zona, %s.\nSentinel-2' % I.dllarga(D.img, False)), TERRA, TERRA2, barres=dict(max=100, files=files))]
    if X.hiverns:
        s.append(esc_mapa(X, bloc(titol_rang(X), nota='Comparat amb els hiverns que tenen una imatge clara\nper aquestes dates'), 7, recta=recta_hiverns(X)))
    s.append(tanca(X))
    peu = ['Imatge nova del Sentinel-2: %s hi havia %s km² de neu al Pirineu català.' % (V.el(D.img, False), I.num(km)),
           'Són %s km² %s que a la imatge clara anterior, de fa %s dies.' % (I.num(abs(km - k0)), verb, nombre(dies)) if km != k0 else "La mateixa superfície que a la imatge clara anterior.",
           'La zona amb més terreny nevat: %s, el %s %%.' % (NOM.get(zs[0], zs[0].replace(' - ', '-')), I.coma(D.z[zs[0]]['pct_nevat'])),
           'La superfície no diu quin gruix hi ha, només on hi ha neu.', FONT_S2 % V.del_(D.img)]
    return 95 - 5 * edat, 'imatge', s, [], 0, peu, ('neu', '#catalunya')


def titol_rang(X):
    p = X.D.z[I.TOT]['posicio']
    n = nombre(p['de'])
    if p['lloc'] == p['de']:
        return "L'hivern amb menys neu dels %s comparables" % n
    if p['lloc'] == 1:
        return "L'hivern amb més neu dels %s comparables" % n
    return 'El %s hivern amb més neu dels %s comparables' % (V.ordinal(p['lloc']), n)


def h_hiverns(X):
    if not X.hiverns or not prou_vist(X):
        return None
    p, km = X.D.z[I.TOT]['posicio'], X.D.z[I.TOT]['km2']
    extrem = p['lloc'] in (1, p['de'])
    altre = sorted((v for _, v in X.hiverns[:-1]), reverse=p['lloc'] == 1)
    zs, files = fila_zones(X, 'km2', 'km²')
    s = [esc_mapa(X, bloc(titol_rang(X), nota='Pirineu català, imatges Sentinel-2 %s' % recta_hiverns(X)['titol'].split('neu ')[1].split(',')[0]), 8, recta=recta_hiverns(X)),
         esc('barres', 7, bloc(xifra=[0, km, 'km²'], sub='de neu, repartits així', nota='Sentinel-2, %s' % V.el(X.D.img)), TERRA, TERRA2, barres=dict(max=max(f['v'] for f in files) or 1, files=files)), tanca(X)]
    peu = [titol_rang(X) + '.', '%s hi havia %s km² de neu al Pirineu català.' % (C.nom_curt(V.el(X.D.img, False)), I.num(km))]
    if extrem:
        peu[-1] += " El següent és d'uns %s km²." % I.num(altre[0])
    peu += ["Només comparem els hiverns que tenen una imatge clara per aquestes dates. Són pocs: no serveixen per parlar de tendències.", FONT_S2 % V.del_(X.D.img)]
    return 58 if extrem else 28, 'hiverns', s, [], 0, peu, ('neu', '#catalunya')


def h_repartiment(X):
    if not prou_vist(X) or not X.D.z[I.TOT]['km2']:
        return None
    km = X.D.z[I.TOT]['km2']
    zs, files = fila_zones(X, 'pct_nevat', '%')
    z = max(I.CURT, key=lambda q: X.D.z[q]['km2'])
    part = round(100 * X.D.z[z]['km2'] / km)
    if part < 35:
        return None
    s = [esc_mapa(X, bloc(xifra=[0, part, '%'], sub='de la neu del Pirineu català\nés %s' % LLOC[z], nota='Superfície, satèl·lit Sentinel-2, %s' % V.el(X.D.img, False)), 7, zona=z),
         esc('barres', 8, bloc('I dins de cada zona?', nota='Part del terreny amb neu, %s. Sentinel-2' % I.dllarga(X.D.img, False)), TERRA, TERRA2, barres=dict(max=100, files=files)), tanca(X)]
    peu = ['El %d %% de la superfície nevada del Pirineu català és %s: %s dels %s km².' % (part, LLOC[z], I.num(X.D.z[z]['km2']), I.num(km)),
           "I dins de cada zona? La que té més terreny nevat: %s (%s %%). La que menys: %s (%s %%)." % (
               NOM.get(zs[0], zs[0].replace(' - ', '-')), I.coma(X.D.z[zs[0]]['pct_nevat']), NOM.get(zs[-1], zs[-1].replace(' - ', '-')), I.coma(X.D.z[zs[-1]]['pct_nevat'])),
           'Les set zones són les nivoclimàtiques de l\'ICGC.', FONT_S2 % V.del_(X.D.img)]
    return 26 + part * .2, 'repartiment', s, [], 0, peu, ('neu', I.LLOC_ZONA[z])


def h_orientacio(X):
    A = I.J('dades/actual.json')
    if A['data'] != X.D.img or not prou_vist(X):
        return None
    Q = []
    for z in I.CURT:
        o = A['zones'][z]['orient']
        n, s_ = o['N']['cota'], o['S']['cota']
        if n and s_ and s_ - n >= 150:
            Q.append((s_ - n, z, n, s_))
    if not Q:
        return None
    dif, z, n, s_ = max(Q)
    r10 = lambda v: round(v / 10) * 10
    n, s_ = r10(n), r10(s_)
    recta = dict(fons=True, titol='Altitud a partir de la qual la neu és contínua', min=min(1500, n - 100), max=max(2900, s_ + 100),
                 punts=[dict(v=n, fort=True, txt='%s m' % I.num(n), nom='Obaga', ancora='end' if s_ - n < 330 else 'middle'),
                        dict(v=s_, fort=True, txt='%s m' % I.num(s_), nom='Solana', ancora='start' if s_ - n < 330 else 'middle')])
    s = [esc_mapa(X, bloc(xifra=[0, s_ - n, 'metres'], sub="de diferència entre l'obaga\ni la solana, %s" % LLOC[z], nota='Satèl·lit Sentinel-2, %s' % V.el(X.D.img, False)), 7, zona=z),
         esc_mapa(X, bloc("La mateixa zona, dues muntanyes diferents", nota='Neu contínua: quan cobreix més de la meitat del terreny'), 8, zona=z, recta=recta), tanca(X)]
    peu = ["%s, la neu contínua comença a %s m a l'obaga i a %s m a la solana: %s metres de diferència." % (C.nom_curt(LLOC[z]), I.num(n), I.num(s_), I.num(s_ - n)),
           "L'obaga és el vessant que mira al nord. A l'hivern el sol hi toca poc i la neu hi aguanta més avall.",
           "Diem que és contínua a partir de l'altitud on cobreix més de la meitat del terreny.", FONT_S2 % V.del_(X.D.img)]
    return 30 + min(18, dif / 20), 'orientacio', s, [], 0, peu, ('neu', I.LLOC_ZONA[z])


def h_altitud(X):
    pf = I.J('dades/perfils.json')
    v = pf['dies'].get(X.D.img, {}).get(I.TOT)
    if not v or not prou_vist(X):
        return None
    fr = pf['franges']
    Q = [(f, v[0][fr.index(f)]) for f in ('1500-1600', '1800-1900', '2100-2200', '2400-2500', '2700-2800', '3000-3100')]
    if any(p is None for _, p in Q) or Q[-1][1] - Q[0][1] < 30:
        return None
    files = [dict(nom='De %s a %s m' % tuple(I.num(int(x)) for x in f.split('-')), v=p, txt='%d %%' % p, fort=i == len(Q) - 1) for i, (f, p) in enumerate(Q)]
    B = [(f, p) for f, p in zip(fr, v[0]) if p is not None]
    mig = next((B[i][0] for i in range(len(B)) if all(p >= 50 for _, p in B[i:])), None)
    s = [esc('barres', 8, bloc('Quant has de pujar per trobar neu?', nota='Part del terreny amb neu a cada altitud, Pirineu català.\nSentinel-2, %s' % I.dllarga(X.D.img, False)), TERRA, TERRA2, barres=dict(max=100, files=files))]
    if mig:
        m = I.num(int(mig.split('-')[0]))
        s.append(esc_mapa(X, bloc(xifra=[1000, int(mig.split('-')[0]), 'm'], sub="d'altitud: a partir d'aquí la neu ja\ncobreix més de la meitat del terreny", nota='Conjunt del Pirineu català, %s' % I.dllarga(X.D.img, False)), 7))
        frase = 'A partir dels %s metres, la neu ja cobreix més de la meitat del terreny.' % m
    else:
        return None
    s.append(tanca(X))
    peu = ['Entre 1.500 i 1.600 metres hi havia neu al %d %% del terreny. Entre 3.000 i 3.100, al %d %%.' % (Q[0][1], Q[-1][1]), frase,
           "És el conjunt del Pirineu català: d'una vall a l'altra canvia molt.", FONT_S2 % V.del_(X.D.img)]
    return 31, 'altitud', s, [], 0, peu, ('neu', '#catalunya')


def h_dues_fotos(X):
    """Dues fotos netes del NOAA-20, separades entre 5 i 15 dies, amb un canvi clar de la neu entremig."""
    b = X.ultima_foto
    if not X.foto_neta(b) or b < dies_enrere(X.dia, 2):
        return None
    pct = lambda d: X.fotos[d]['zones'][I.TOT]['pct_nevat']
    Q = [(abs(pct(b) - pct(a)), a) for a in (dies_enrere(b, k) for k in range(5, 16)) if X.foto_neta(a)]
    if not Q or max(Q)[0] < 12:
        return None
    dif, a = max(Q)
    dies = (dt.date.fromisoformat(b) - dt.date.fromisoformat(a)).days
    mes = pct(b) > pct(a)
    s = [esc('cortina', 7, bloc(I.variant(X.D, '%s dies entre una foto i l\'altra' % nombre(dies).capitalize(), 'Busca les diferències', 'El mateix Pirineu, %s dies després' % nombre(dies)),
                                nota='El Pirineu des del satèl·lit NOAA-20,\n%s. Imatges: NASA' % dues_dates(a, b)), AMPLA, PROP, a=a, b=b, etiquetes=[I.dcurta(a), I.dcurta(b)]),
         esc_pelicula(X, [dies_enrere(b, k) for k in range(dies, -1, -1)][-11:], 'I això és el que va passar entremig', 7),
         esc_mapa(X, bloc(xifra=[0, X.D.z[I.TOT]['km2'], 'km²'], sub="de neu a l'última imatge clara\ndel Sentinel-2, %s" % V.el(X.D.img, False), nota='El Sentinel-2 hi veu més detall i és el que fem servir\nper mesurar la superfície'), 6), tanca(X)]
    peu = ['El mateix Pirineu, %s: la segona foto, amb %s neu.' % (dues_dates(a, b), 'més' if mes else 'menys'),
           'Són fotos en color real. Els dies de núvols, el blanc que es veu entremig no sempre és neu.',
           "Quina vall has mirat primer?", (FONT_FOTO + ' ' + FONT_S2 % V.del_(X.D.img) + ' ' + X.D.avis).strip()]
    return 50 + min(25, dif), 'dues_fotos', s, [], 0, peu, ('abansiara', '#catalunya')


def h_rang(X):
    """On hi ha més gruix, entre les estacions d'alta muntanya."""
    L = sorted((e for e in X.canvis(0) if e['alt'] >= 1700), key=lambda e: -e['ara'])
    if len(L) < 7 or L[0]['ara'] < 20 or L[0]['ara'] == L[1]['ara']:
        return None
    a, b = L[0], L[-1]
    (la_, alta), (lb_, altb) = on(a), on(b)
    va = veines(L, a)
    quan = 'Estacions del Meteocat, %s, %s' % (V.el(X.hora()[0], False), X.hora()[1])
    files = [dict(nom='%s, %s m' % (e['nom'], I.num(e['alt'])), v=e['ara'], fort=i == 0, txt='%d cm' % e['ara']) for i, e in enumerate(L[:7])]
    s = [esc('barres', 8, bloc(I.variant(X.D, 'On hi ha més gruix de neu?', 'Quina estació té més neu?'), nota=quan), TERRA, TERRA2, barres=dict(max=a['ara'], files=files)),
         esc('estacions', 7, bloc(xifra=[0, a['ara'], 'cm'], sub='%s, a %s:\nel gruix més alt' % (la_, alta), nota='Entre les %s estacions per sobre de 1.700 m\namb dades fiables' % nombre(len(L))), cam_est(a), codis=[e['codi'] for e in va]),
         tanca(X)]
    peu = ['On hi ha més gruix de neu? %s (%s), amb %d cm.' % (C.nom_curt(la_), alta, a['ara']),
           "A l'altre extrem de la llista, %s (%s) n'hi ha %d." % (lb_, altb, b['ara']) if b['ara'] else "A l'altre extrem de la llista, %s (%s) el sensor marca 0." % (lb_, altb),
           "Són %s estacions per sobre de 1.700 m. El gruix és el del punt on hi ha el sensor: uns metres més enllà pot ser molt diferent." % nombre(len(L)), font_xema(X)]
    return 27, 'rang', s, va, 0, peu, ('gruix', '#catalunya')


def h_zona(X):
    """La fitxa d'una zona, cada cop una altra: la que fa més que no surt i, a igualtat, la que té més neu."""
    if not prou_vist(X) or X.D.z[I.TOT].get('visible', 0) < 90:
        return None
    z = max((q for q in I.CURT if X.D.z[q]['km2']), key=lambda q: (X.zones_vistes.get(q, 999), X.D.z[q]['km2']), default=None)
    if not z or X.zones_vistes.get(z, 999) < 12:
        return None
    q = X.D.z[z]
    _, files = fila_zones(X, 'pct_nevat', '%')
    for f in files:
        f['fort'] = f['nom'] == NOM.get(z, z.replace(' - ', '-'))
    dia = I.dllarga(X.D.img, False)
    s = [esc_mapa(X, bloc(xifra=[0, q['km2'], 'km²'], sub='de neu %s' % LLOC[z], nota='Satèl·lit Sentinel-2, %s' % dia), 8, zona=z),
         esc('barres', 8, bloc(xifra=[0, round(q['pct_nevat']), '%'], sub='del terreny amb neu', nota='Comparat amb les altres zones, %s. Sentinel-2' % dia), TERRA, TERRA2, barres=dict(max=100, files=files)), tanca(X)]
    A = I.J('dades/actual.json')
    n = A['zones'].get(z, {}).get('orient', {}).get('N', {}).get('cota') if A['data'] == X.D.img else None
    peu = ['%s hi havia %s km² de neu %s: el %s %% del terreny.' % (C.nom_curt(V.el(X.D.img, False)), I.num(q['km2']), LLOC[z], I.coma(q['pct_nevat']))]
    if n:
        peu.append("Als vessants que miren al nord, la neu hi és contínua a partir d'uns %s m." % I.num(round(n / 50) * 50))
    peu += ['La superfície no diu quin gruix hi ha, només on hi ha neu.', 'Les set zones són les nivoclimàtiques de l\'ICGC. ' + FONT_S2 % V.del_(X.D.img)]
    return 25, 'zona', s, [], 0, peu, ('neu', I.LLOC_ZONA[z])


HISTORIES = [h_imatge, h_nevada, h_dues_fotos, h_hiverns, h_baixada, h_contrast, h_orientacio, h_repartiment, h_altitud, h_rang, h_zona]
DE_IMATGE = {'imatge', 'hiverns', 'repartiment', 'orientacio', 'altitud'}


# ---------------------------------------------------------------- tria i munta
ESPERA = {'nevada': 3, 'baixada': 6, 'dues_fotos': 6, 'contrast': 8, 'rang': 5, 'zona': 2}       # dies que han de passar per repetir la mena d'història

DESCANS = 3        # dies que una estació protagonista no torna a sortir en una comparació


def ajusta(h, dia, img, historial):
    """Els punts de la història, o None si s'assembla massa a una que ha sortit fa poc."""
    for d, x in historial.items():
        fa = (dt.date.fromisoformat(dia) - dt.date.fromisoformat(d)).days
        if fa <= 0 or x['clau'] != h[1]:
            continue
        if h[1] in DE_IMATGE and x['imatge'] == img or fa < ESPERA.get(h[1], 2):
            return None
    return h[0]


def prepara(X):
    D = X.D
    (s, w), (n, e) = D.lim
    a, b = px(w, n), px(e, s)
    X.s2 = [a[0], a[1], round(b[0] - a[0], 2), round(b[1] - a[1], 2)]
    X.zones = {z: ['M' + 'L'.join('%g %g' % tuple(px(*p[:2])) for p in r) + 'Z' for r in D.anells(z)] for z in I.CURT}
    X.hiverns = hiverns(X)


def recorda(X, historial):
    """El que ha sortit abans d'aquest dia, perquè les històries no es repeteixin."""
    for d, x in historial.items():
        fa = (dt.date.fromisoformat(X.dia) - dt.date.fromisoformat(d)).days
        if fa <= 0:
            continue
        if x['clau'] == 'contrast':
            X.vistes.append(set(x['codis']))
        if fa <= DESCANS:
            X.repetides |= set(x.get('codis') or [])
        if x['clau'] == 'zona':
            X.zones_vistes[x['zona']] = min(fa, X.zones_vistes.get(x['zona'], 999))
        if x['clau'] == 'nevada':
            X.fa_nevada = min(X.fa_nevada, fa)


def candidates(X):
    out = []
    for f in HISTORIES:
        try:
            h = f(X)
        except (KeyError, ValueError, StopIteration) as e:
            print('::warning::%s: %s: %s' % (f.__name__, type(e).__name__, e))
            continue
        if h:
            out.append(h)
    return out


def projecte(X, h, desti):
    _, clau, escenes, est, dies, peu, etq = h
    t, falta = 0, max(0, 19 - sum(e['beats'] for e in escenes))      # 19 pulsacions = 15 segons: de mitjana se'n miren 7 o 8
    for i in range(int(falta + .99)):
        escenes[i % (len(escenes) - 1)]['beats'] += 1
    for e in escenes:
        e['inici'], e['final'] = t, t + e.pop('beats')
        t = e['final']
    for e in escenes:
        e['cam'], e['cam2'] = ([round(v, 4) for v in e[k]] for k in ('cam', 'cam2'))
    durada = round(t * P, 4)
    E = {e['codi']: dict(e) for e in est}
    grans = {e['codis'][0] for e in escenes if e['tipus'] == 'estacions'}
    mxcm = max([max(e['abans'], e['ara']) for e in E.values()] + [1])
    for e in E.values():
        e['gran'] = e['codi'] in grans
        e['costat'] = 'b' if len(e['nom']) > 11 or e['p'][0] > 1150 else 'r'
        if clau in ('contrast', 'rang'):          # aquí només compta el gruix d'ara
            e['abans'] = 0
    if clau in ('contrast', 'rang'):
        for e in escenes:
            e.pop('zona', None) if e['tipus'] == 'estacions' else None
    dfotos = sorted({d for e in escenes for d in e.get('dies', []) + [e[k] for k in ('a', 'b', 'dia') if k in e]})
    f = C.carena(1080, 170)
    nuvols = []
    if any(e['tipus'] == 'mapa' for e in escenes):      # 300 m per sota de la primera franja amb un 5 % de neu
        pf = I.J('dades/perfils.json')
        v = pf['dies'].get(X.D.img, {}).get(I.TOT)
        baixa = next((int(f.split('-')[0]) for f, p in zip(pf['franges'], v[0]) if p and p >= 5), None) if v else None
        nuvols = [[round(X.s2[0] + x * X.s2[2], 1), round(X.s2[1] + y * X.s2[3], 1)] for x, y in mon.nuvols(baixa - 300)] if baixa else []
    dades = dict(nuvols=nuvols, durada=durada, escala_est=ESCALA, px_cm=min(3.9, 235 / mxcm), dies=dfotos, est=list(E.values()), zones=X.zones, s2=X.s2 if any(e['tipus'] == 'mapa' for e in escenes) else None,
                 mon=dict(w=2560, h=(mon.F1 - mon.F0 + 1) * 512), relleu=[218.45, 1504.98, 1929.67, 1526.73], escenes=escenes,
                 carena='M0 0H1080V%gL' % (690 + f[-1]) + 'L'.join('%d %.1f' % (x, 690 + f[x]) for x in range(1079, -1, -2)) + 'L0 %.1fZ' % (690 + f[0]))
    text = '\n\n'.join(peu) + '\n.\n' + I.etiquetes(X.D.n, *etq)
    noms = I.noms_propis(X.D) | set(R.paraules(' '.join(q.get('nom_estacio', '') + ' ' + str(q.get('nom_comarca', '')) for q in X.E.values()))) | {'NOAA', 'Puigpedrós', 'obaga', 'nivoclimàtiques'}
    textos = [text] + [l['t'] for e in escenes for l in e['text'] if 't' in l] + [' '.join(l['t'] for l in e['text'] if 't' in l) for e in escenes]
    errors = list(dict.fromkeys(x for q in textos for x in R.revisa_text(q, False, noms) if not x.startswith('minúscula')))
    os.makedirs(desti, exist_ok=True)
    pagina = open(os.path.join(mon.ARREL, 'xarxes', 'hf', 'escenes.html'), encoding='utf-8').read()
    open(os.path.join(desti, 'index.html'), 'w', encoding='utf-8').write(pagina.replace('<!-- DADES: les posa xarxes/hf/historia.py -->', '<script src="dades.js"></script>'))
    open(os.path.join(desti, 'dades.js'), 'w', encoding='utf-8').write('window.DADES=' + json.dumps(dades, ensure_ascii=False))
    r = dict(nom=clau, clau=clau, imatge=X.D.img, portada_ms=round((min(1.95, escenes[0]['final'] * P - .5) if escenes[0]['tipus'] != 'pelicula' and 'pregunta' not in escenes[0] else escenes[0]['final'] * P - .5) * 1000), durada=durada, musica=10 + X.D.n % 97, fotos=dfotos, text=text,
             codis=[e['codis'][0] for e in escenes if e['tipus'] == 'estacions'],
             zona=next((e['zona'] for e in escenes if e.get('zona', '*') != '*'), None))
    if dades['s2']:
        r['sentinel'] = X.D.img
    json.dump(r, open(os.path.join(desti, 'reel.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    return errors
