"""Els cinc tuits del dia per a X: text (280 caràcters) i imatge (1080 x 1350, estil «Carena»).

  python xarxes/x_dia.py [--dia AAAA-MM-DD] [--out carpeta] [--xema fitxer.json] [--sense-imatges]

Cada franja té un tema fix (hora de Madrid) i una llista de peces possibles; tria() agafa la que fa més dies que no surt
(historial a dades/xarxes_x.json), així no es repeteix res fins que s'acaba la llista:
  09:00  gruix    el gruix de neu de les estacions del Meteocat, amb el canvi en 24 hores (dada del dia)
  11:30  zona     una zona a l'última imatge clara de Sentinel-2: extensió, obaga i solana, o neu per altitud
  14:00  lloc     un cim o una ruta, amb l'enllaç a la fitxa
  17:30  arxiu    altres hiverns: gruix del mateix dia a una estació, mapa de la mateixa setmana o foto Landsat
  20:30  sabies   una curiositat amb gràfic (nevades grosses, fins quan dura la neu, Nadals, gruix màxim…) o com ho mesurem
Si una franja no té dades (estacions aturades, estiu…), la cobreix «sabies»: sempre n'hi ha cinc.

Regles: cap crida a Earth Engine, cap previsió i cap xifra que no surti dels fitxers del web. Tota xifra porta data. Si ha nevat
després de l'última imatge, el tuit ho diu. MODIS només com a context, amb el nom. Les rutes remeten al BPA de l'ICGC.
Cada text i cada imatge passen la revisió d'instagram_revisio.py; una peça amb errors no surt i entra la següent de la llista.
Publicar-los és feina de tuit.py.
"""
import argparse
import datetime as dt
import json
import os
import re
import sys
from zoneinfo import ZoneInfo

from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import instagram_reels as V  # noqa: E402
import instagram_carena as C  # noqa: E402
import instagram_carena_dades as G  # noqa: E402
import instagram_foto as F  # noqa: E402
import instagram_revisio as R  # noqa: E402
from instagram_carena import ALBA, DIA, HP, MARGE, NEU, NIT, TINTA, W, T, cos, lamina, signa, titol  # noqa: E402
from tuit import MAX, longitud  # noqa: E402

I = V.I                             # el mòdul «instagram» que fan servir tots els altres (estat compartit)
FRANGES = [('09:00', 'gruix'), ('11:30', 'zona'), ('14:00', 'lloc'), ('17:30', 'arxiu'), ('20:30', 'sabies')]
WEB = 'laneuenxifres.cat'
TAGS = '#Pirineu #neu'
AMPLE = W - 2 * MARGE
BLAU = (120, 165, 212)              # barres apagades sobre el cel de dia
MADRID = ZoneInfo('Europe/Madrid')
IMATGE_VELLA = 21                   # dies
INESTABLES = {'YT'}                 # Bonabé: el sensor puja i baixa desenes de cm en hores (vegeu instagram_xema.js)


# Els de la crònica. Al voltant d'un cim no es dona la xifra habitual: a la fitxa surt de tota la franja de la zona, no del mateix terreny
JUDICIS = {'molt_mes': 'molta més neu que de costum', 'mes': 'més neu que de costum', 'normal': 'una quantitat normal',
           'menys': 'menys neu que de costum', 'molt_menys': 'molta menys neu que de costum'}


class Peca:
    """clau (per no repetir), text del tuit i funció que en dibuixa la imatge."""
    def __init__(self, clau, linies, dibuix, cua=TAGS, alt=''):
        self.clau, self.dibuix = clau, dibuix
        self.text = '\n\n'.join(x for x in linies if x)
        if cua and longitud(self.text + '\n\n' + cua) <= MAX:
            self.text += '\n\n' + cua
        self.imatge = None


def D_(D, d=None, any_=False):
    return I.dllarga(d or D.img, any_)


def el(d=None, any_=False):
    """«el 15 de desembre», «l'11 de gener»."""
    return V.el(d, any_)


def al_pct(v):
    """«al 41 %», «a l'1 %», «a l'11 %»."""
    t = G.pct(v)
    return ("a l'" if t.split(' ')[0].split(',')[0] in ('1', '11') else 'al ') + t


def el_pct(v):
    """«el 60 %», «l'11 %»."""
    return al_pct(v).replace("a l'", "l'").replace('al ', 'el ')


def interval(a, b):
    """«del 2 a l'11 de desembre de 2021», «del 25 de març a l'1 d'abril de 2024»."""
    ini = I.dllarga(a, a[:4] != b[:4]) if a[:7] != b[:7] else str(int(a[8:10]))
    return ("de l'" if int(a[8:10]) in (1, 11) else 'del ') + ini + (" a l'" if int(b[8:10]) in (1, 11) else ' al ') + I.dllarga(b)


def cap(t):
    return t[:1].upper() + t[1:]


def a50(m):
    return I.num(int(m / 50 + .5) * 50)


def a_lloc(nom):
    """«al Port del Comte», «a Malniu», «a la Bonaigua»."""
    if nom.startswith('el '):
        return 'al ' + nom[3:]
    return 'a la Bonaigua' if nom == 'Bonaigua' else 'al Lac Redon' if nom == 'Lac Redon' else 'al Cadí Nord' if nom.startswith('Cadí Nord') else 'a ' + nom


def nevada_posterior(D, data=None):
    """Si alguna nevada ha acabat després de la imatge, la superfície vista ja no és la d'ara: s'ha de dir."""
    try:
        N = I.J('dades/nevades/%s.json' % max(D.tl['temporades']))['nevades']
    except (OSError, ValueError):
        return ''
    return 'Des de llavors ha tornat a nevar al Pirineu.' if any(n['fi'] > (data or D.img) for n in N) else ''


def vella(D):
    """Amb més de tres setmanes d'imatge, la superfície ja no s'ensenya com a notícia: la franja passa a la reserva."""
    return (dt.date.fromisoformat(D.dia) - dt.date.fromisoformat(D.img)).days > IMATGE_VELLA


# ---------------------------------------------------------------- dibuix
def paragraf(d, x, y, t, f, ample, color, lh):
    """Com I.paragraf, però sense separar mai la xifra de la unitat («un 10 %», «1.000 m») al canvi de línia."""
    linia = ''
    for w in re.sub(r'(\d) (%|m|cm|km²|h)(?![\w·])', '\\1\xa0\\2', t).split(' ') + [None]:
        prova = w if not linia else '%s %s' % (linia, w)
        if w is None or (linia and d.textlength(prova, font=f) > ample):
            d.text((x, y), linia.replace('\xa0', ' '), font=f, fill=color)
            y, linia = y + lh, w
        else:
            linia = prova
    return y


def tela(cel=NIT, y0=1210, alt=90):
    im, d = lamina(cel, NEU, HP, y0, alt)
    signa(d, cel)
    return im, d


def grafic(tit, frase, cu, nota, cel=NIT):
    """Títol, frase, barres i nota. cu: el diccionari de barres de C.barres."""
    im, d = tela(cel)
    y = titol(d, MARGE, 122, tit, 120, cel[1])
    y = paragraf(d, MARGE, y + 22, frase, cos(34), AMPLE, cel[2], 48)
    base = 990
    C.barres(d, cu, base, min(440, base - y - 90), cel, (60, 96, 160) if cel is NIT else BLAU)
    paragraf(d, MARGE, base + 86, nota, cos(28), AMPLE, cel[2], 40)
    return im


def fotografia(cel, foto, tit, sub, y0=480, mida=120):
    im, d = lamina(cel, foto(HP - y0) if callable(foto) else foto, HP, y0)
    signa(d, cel)
    y = titol(d, MARGE, 112, tit, mida, cel[1])
    paragraf(d, MARGE, y + 14, sub, cos(34, 'SemiBold'), AMPLE, cel[2], 46)
    return im


# ---------------------------------------------------------------- 09:00 gruix
def franja_gruix(D):
    E = I.estacions_xema(D, 5)
    if len(E) < 3 or E[0]['gruix'] < 5:
        return []
    t = dt.datetime.fromisoformat(D.xema['ara'].replace('Z', '+00:00')).astimezone(MADRID)
    if t.date().isoformat() != D.dia:                   # lectures d'un altre dia: no és el gruix d'avui
        return []
    n = D.n
    ganxo = ['Quanta neu hi ha ara al Pirineu?', 'Bon dia! El gruix de neu d\'aquest matí:', 'El Pirineu, en centímetres de neu:',
             'Així es desperta el Pirineu:'][n % 4] if t.hour < 12 else 'Quanta neu hi ha ara al Pirineu?'
    llista = '\n'.join('· %s (%s m): %d cm' % (cap(e['nom']), I.num(e['alt']), e['gruix']) for e in E)
    # Canvi en 24 h: només a partir de 5 cm i si dues estacions van en el mateix sentit (la regla de «Des d'ahir…» de la portada)
    tots = [e for e in D.xema['est'] if e['comarca'] in I.COMARQUES_PIRINEU and e.get('d24') is not None]
    puja, baixa = [e for e in tots if e['d24'] >= 5], [e for e in tots if e['d24'] <= -5]
    ganxo = {'12-25': "Bon Nadal! El gruix de neu d'avui:", '01-01': "Bon any! El gruix de neu d'avui:"}.get(D.dia[5:], ganxo)
    canvi = ''
    if len(puja) >= 2 and not baixa:
        m = max(puja, key=lambda e: e['d24'])
        canvi = 'En 24 hores: +%d cm %s.' % (m['d24'], a_lloc(m['nom']))
    elif len(baixa) >= 2 and not puja:
        m = min(baixa, key=lambda e: e['d24'])
        canvi = 'En 24 hores: %d cm menys %s.' % (-m['d24'], a_lloc(m['nom']))
    return [Peca('gruix-' + D.dia, [ganxo, llista, canvi, 'Dades: Meteocat, %s a les %d h' % (D_(D, D.dia), t.hour)],
                 lambda: _gruix(D, E, t))]


def _gruix(D, E, t):
    im = Image.new('RGB', (W, HP), DIA[0])
    im.paste((146, 187, 226), (0, 0), C.mascara(W, HP, 600, 170))
    im.paste(NEU, (0, 1010, W, HP))
    d = ImageDraw.Draw(im)
    signa(d, DIA)
    titol(d, MARGE, 122, ['Quanta neu hi ha', 'ara mateix?'], 136, TINTA)
    C.perxes(d, E, 1010, 520)
    paragraf(d, MARGE, 1186, 'Centímetres de neu a les %d estacions del Meteocat amb més gruix, %s a les %d h. Cada franja de la perxa són 10 cm.'
               % (len(E), el(D.dia), t.hour), cos(32), AMPLE, (60, 76, 104), 46)
    return im


# ---------------------------------------------------------------- 11:30 zona
def zona_mapa(D, zona, tit, sub):
    y0 = 520
    im, d = lamina(DIA, G.enquadra(D, zona, W, HP - y0, 0 if I.CURT[zona] == 'Aran' else 80), HP, y0, 80)     # al nord de l'Aran s'acaba el mapa
    signa(d, DIA)
    y = titol(d, MARGE, 112, tit, 124, TINTA)
    paragraf(d, MARGE, y + 24, sub, cos(34, 'SemiBold'), AMPLE, DIA[2], 46)
    return im


def franja_zona(D):
    if vella(D):
        return []
    act, out = I.J('dades/actual.json'), []
    A = {**act['zones'], **I.nota_est.zones(act)}       # cada zona, a la seva última imatge
    for zona in I.CURT:
        z, curt, on, dia = D.ultima[zona], I.CURT[zona], I.de_zona(zona), D.dia_zona(zona)
        des, font = nevada_posterior(D, dia), 'Imatge Sentinel-2 %s' % V.del_(dia, False)
        hab = (D.cronica.get('zones') or {}) if D.cronica.get('imatge') == dia else {}
        if z.get('pct_nevat') is None or z.get('visible', 0) < 90:
            continue
        p, km = al_pct(z['pct_nevat']), ("menys d'1" if A[zona]['neu_est_ha'] < 95 else I.num(z['km2']))
        h = hab.get(zona, {}).get('hab')
        frase_h = '' if h is None else ("És el %d %% de la superfície nevada habitual per aquestes dates." % h if h >= 1
                                        else "És menys de l'1 % de la superfície nevada habitual per aquestes dates.")
        if h is None and zona in D.est and z.get('posicio'):
            frase_h = 'És la %da de %d temporades, de més a menys neu, per aquestes dates.' % (z['posicio']['lloc'], z['posicio']['de'])
        out.append(Peca('zona-extensio-' + curt,
                        ['%s: neu %s del terreny.' % (curt, p), '%s el satèl·lit hi va veure %s km² nevats. %s' % (cap(el(dia)), km, frase_h), des,
                         'Imatge: Copernicus Sentinel-2'],
                        lambda zona=zona, curt=curt, p=p, km=km, font=font: zona_mapa(D, zona, ['%s: neu' % curt, '%s del terreny' % p],
                                                                           '%s km² nevats. %s.' % (cap(km), font))))
        o = A[zona]['orient']
        cn, cs = o['N'].get('cota'), o['S'].get('cota')
        poca = 'no arriba al 50' in (o['S'].get('cota_text') or '')
        if cn and cs and cs - cn >= 100:
            dif = int((cs - cn) / 50 + .5) * 50
            out.append(Peca('zona-vessants-' + curt,
                            ["Obaga o solana? %s la diferència és de %s metres." % (cap(on), I.num(dif)),
                             '%s, la meitat del terreny era nevat a partir de:\n· Cara nord: %s m\n· Cara sud: %s m' % (cap(el(dia)), a50(cn), a50(cs)), des],
                            lambda zona=zona, on=on, cn=cn, cs=cs, font=font: zona_mapa(D, zona, ['Nord: %s m' % a50(cn), 'Sud: %s m' % a50(cs)],
                                                                             'Altitud a partir de la qual la meitat del terreny té neu, %s. %s.' % (on, font))))
        elif cn and poca:
            out.append(Peca('zona-vessants-' + curt,
                            ['Obaga i solana, dos mons.', '%s, %s:\n· Cara nord: més de la meitat del terreny nevat a partir dels %s m\n'
                             '· Cara sud: enlloc no arriba a la meitat' % (cap(on), el(dia), a50(cn)), des],
                            lambda zona=zona, on=on, cn=cn, font=font: zona_mapa(D, zona, ['Nord: %s m' % a50(cn), 'Sud: enlloc'],
                                                                      'Altitud a partir de la qual la meitat del terreny té neu, %s. A la cara sud no hi arriba. %s.' % (on, font))))
    for zona, on in ([] if D.est else [(I.TOT, 'al Pirineu català')]) + [(z, I.de_zona(z)) for z in I.CURT]:
        P = A[zona]['perfil']
        B = [(f.split('-')[0], v) for f, v in zip(P['franges'], P['total']) if v is not None and int(f.split('-')[0]) <= 2800]
        q, dia = dict(B), D.dia_zona(zona)
        des, font = nevada_posterior(D, dia), 'Imatge Sentinel-2 %s' % V.del_(dia, False)
        if D.ultima[zona].get('visible', 0) < 90 or q.get('2000') is None or q.get('2500') is None or q['2500'] < 5 or q['2500'] - q['2000'] < 8:
            continue
        lo, hi = round(q['2000']), round(q['2500'])
        cu = {'barres': [('%s' % I.num(int(a)), v) for a, v in B], 'max': '2.500', 'min': '2.000', 'unitat': ' %', 'cada': 5, 'sufix': ' m'}
        out.append(Peca('zona-altitud-' + I.CURT.get(zona, 'tot'),
                        ['Pujar 500 metres ho canvia tot.', '%s, %s hi havia neu:\n· A 2.000 m, %s del terreny\n· A 2.500 m, %s' % (cap(on), el(dia), al_pct(lo), al_pct(hi)),
                         des, 'Imatge: Copernicus Sentinel-2'],
                        lambda cu=cu, on=on, lo=lo, hi=hi, font=font: grafic(['A 2.000 m, %d %%.' % lo, 'A 2.500 m, %d %%.' % hi],
                                                                  'Part del terreny amb neu a cada altitud, %s.' % on, cu,
                                                                  '%s. Franges de 100 metres.' % font, DIA)))
    return out


# ---------------------------------------------------------------- 14:00 cim o ruta
def enllac(carpeta, ident):
    return '%s/%s/%s.html' % (WEB, carpeta, ident) if os.path.exists(os.path.join(I.ARREL, carpeta, ident + '.html')) else WEB


def franja_lloc(D):
    if vella(D):
        return []
    out = []
    fotos = I.J('dades/cims_foto.json')
    for cid in F.ordre_cims(D):
        c = D.llocs['cims'][cid]
        if c['pct'] is None or fotos[cid]['data'] != c['data']:         # la foto i la xifra han de ser del mateix dia
            continue
        h = c.get('habitual') or {}
        sol = 'Per aquestes dates, és %s.' % JUDICIS[h['judici']] if h.get('judici') in JUDICIS and h.get('n', 0) >= 4 else ''
        p = 'no hi havia neu al voltant del cim' if c['pct'] == 0 else 'hi havia neu %s del voltant del cim' % al_pct(c['pct'])
        nom = 'Vulturó, al Cadí' if cid == 'vulturo' else c['nom']
        out.append(Peca('cim-' + cid, ["%s (%s m), vist des de l'espai." % (nom, I.num(c['alt'])),
                                       '%s %s. %s' % (cap(el(c['data'])), p, sol), nevada_posterior(D, c['data']), enllac('cims', cid)],
                        lambda cid=cid, c=c, p=p: _cim(D, cid, c, p)))
    rutes = []
    for rid in sorted(D.llocs['rutes'], key=lambda r: (hash_estable(r), r)):
        l, r = D.llocs['rutes'][rid], D.rutes.get(rid)
        if not r or l.get('pct') is None or (l.get('parts') or {}).get('nuvol', 0) > 10:
            continue
        calca = ', contínua des dels %s m' % I.num(l['calca']['alt']) if l.get('calca') else ''
        neu = ('%s no hi havia neu al recorregut.' % cap(el(l['data'])) if l['pct'] == 0 else
               '%s hi havia neu %s del recorregut%s.' % (cap(el(l['data'])), al_pct(l['pct']), calca))
        rutes.append(Peca('ruta-' + rid, ['Ruta: %s.' % l['nom'], neu, nevada_posterior(D, l['data']).replace(' al Pirineu', ''),
                                          "No diu res del perill d'allaus: mira el BPA de l'ICGC.", enllac('rutes', rid)],
                          lambda rid=rid, l=l: G.story_ruta(D, None, rid, HP, 1010, 60, lambda im: im,
                                                                       '%d %% amb neu %s' % (l['pct'], el(l['data']))), cua=None))
    # un cim, una ruta, un cim, una ruta…
    par = []
    for i in range(max(len(out), len(rutes))):
        par += out[i:i + 1] + rutes[i:i + 1]
    return par


def hash_estable(t):
    return sum((i + 1) * ord(c) for i, c in enumerate(t)) % 997


def _cim(D, cid, c, p):
    y0 = 420
    f, (px, py) = C.foto_cim(cid, HP - y0, 1.0, .5)
    im = fotografia(DIA, f, [c['nom'], ], '%s m. %s %s. Imatge Sentinel-2, amb el nord a dalt.' % (I.num(c['alt']), cap(el(c['data'])), p), y0)
    C.anella(ImageDraw.Draw(im), px, y0 + py)
    return im


# ---------------------------------------------------------------- 17:30 arxiu
def gruixos():
    """{any d'inici: (primer dia, {codi: estació})} de dades/gruix/dies, només les estacions de la XEMA."""
    out, d = {}, os.path.join(I.ARREL, 'dades', 'gruix', 'dies')
    for f in sorted(os.listdir(d)):
        if f.endswith('.json'):
            H = I.J('dades/gruix/dies/' + f)
            out[int(f[:4])] = (dt.date.fromisoformat(H['inici']), {c: e for c, e in H['est'].items() if len(c) == 2})
    return out


def franja_arxiu(D):
    vent = {c for c, e in I.J('dades/gruix_v6.json')['est'].items() if e.get('vent')}
    H, avui = gruixos(), dt.date.fromisoformat(D.dia)
    ahir = avui - dt.timedelta(days=1)                  # l'últim dia sencer
    t_ara = ahir.year - (ahir.month < 8)
    est = []
    for c, e in sorted(H.get(t_ara, (None, {}))[1].items(), key=lambda x: -x[1]['z']):
        if c in vent or e['z'] < 1900:
            continue
        S = []
        for a, (ini, E) in H.items():
            i = (ahir.replace(year=ahir.year - t_ara + a, day=min(ahir.day, 28) if ahir.month == 2 else ahir.day) - ini).days
            g = E[c]['g'][i] if c in E and 0 <= i < len(E[c]['g']) else None
            if g is not None:
                S.append((a, round(g)))
        q = dict(S)
        if len(S) < 4 or t_ara not in q or max(q.values()) < 15:
            continue
        ara, abans = q[t_ara], [v for a, v in S if a != t_ara]
        lloc = 1 + sum(v > ara for v in abans)
        if sum(v == 0 for v in q.values()) > 1:         # amb més d'un hivern a zero, el rànquing no diu res
            continue
        mx = max((v, a) for a, v in S if a != t_ara)
        any_ = lambda a: a if ahir.month >= 8 else a + 1     # noqa: E731  (any natural d'aquell dia)
        if ara in abans:
            tit = ''
        elif ara > mx[0]:
            tit = 'És el valor més alt dels %d hiverns.' % len(S)
        elif ara < min(abans):
            tit = 'És el valor més baix dels %d hiverns.' % len(S)
        else:
            tit = 'El d\'ara és el %s valor més alt dels %d hiverns.' % (V.ordinal(lloc), len(S))
        nom = cap(e['n'])
        est.append(Peca('gruix-anys-' + c, ['Un %s %s, any rere any.' % (D_(D, ahir.isoformat()), a_lloc(e['n'])),
                                            'Gruix del dia:\n%s' % '\n'.join('· %d: %d cm' % (any_(a), v) for a, v in S), tit, 'Dades: Meteocat'],
                        lambda S=S, nom=nom, e=e, any_=any_, on=a_lloc(e['n']): _anys(D, ahir, nom, on, e['z'], [(any_(a), v) for a, v in S])))
    mapes, km_b = [], D.z[I.TOT].get('km2')
    for a in sorted(D.tl['temporades'], reverse=True):
        w = D.setmana_passada(a) if a != max(D.tl['temporades']) else None
        if not w or w.get('neu_ha') is None or not km_b:
            continue
        km_a = w['neu_ha'] / 100
        r = km_a / km_b
        # percentatge i no «1,7 vegades més», que es pot entendre com 2,7 vegades la superfície
        comp = ('gairebé com' if .8 < r < 1.25 else '%s de' % el_pct(round(100 / r))) + " la de l'hivern %s" % I.temporada(w['d'])
        mapes.append(Peca('mapa-any-' + str(a), ['El mateix Pirineu, dos hiverns.',
                                                 '· Setmana %s: %s km² de neu\n· %s: %s km²' % (V.del_(w['d']), I.num(km_a), D_(D, None, True), I.num(km_b)),
                                                 "La superfície nevada d'aquest hivern és %s." % comp,
                                                 'Un sol hivern no fa tendència. Imatges: Copernicus Sentinel-2'],
                          lambda w=w, km_a=km_a: _mapes(D, w, km_a, km_b)))
    fotos, (p, _) = [], F.hiverns_nets()
    ordre = sorted(p.values(), reverse=True)
    for d in sorted(p, key=lambda x: hash_estable(x)):
        lloc = ordre.index(p[d]) + 1
        q = ('És una de les més nevades de les %d fotos netes que tenim, una per hivern.' if lloc <= 5
             else 'És una de les menys nevades de les %d fotos netes que tenim, una per hivern.' if lloc > len(ordre) - 5
             else 'De fotos netes en tenim %d, una per hivern: aquesta és cap a la meitat.') % len(ordre)
        fotos.append(Peca('landsat-' + d, ["Així era el Pirineu %s." % el(d, True),
                                           'Neu %s del terreny. %s' % (al_pct(p[d]), q), 'Imatge: Landsat (USGS/NASA)'],
                          lambda d=d: fotografia(NIT, lambda h: C.foto_landsat(d, 'centre', h), [d[:4]],
                                                 '%s. Neu %s del terreny. Imatge Landsat (USGS/NASA).' % (cap(D_(D, d)), al_pct(p[d])), 460, 200)))
    out = []
    for i in range(max(len(est), len(mapes), len(fotos))):
        out += est[i:i + 1] + fotos[2 * i:2 * i + 1] + mapes[i:i + 1] + fotos[2 * i + 1:2 * i + 2]
    return out


def _anys(D, dia, nom, on, z, S):
    im = Image.new('RGB', (W, HP), NIT[0])
    im.paste((22, 52, 108), (0, 0), C.mascara(W, HP, 560, 170))
    im.paste(NEU, (0, 1010, W, HP))
    d = ImageDraw.Draw(im)
    signa(d, NIT)
    y = titol(d, MARGE, 112, ['Neu %s,' % on, 'cada %s' % D_(D, dia.isoformat())], 124, NEU)
    paragraf(d, MARGE, y + 24, "Gruix del dia a l'estació, a %s m." % I.num(z), cos(34, 'SemiBold'), AMPLE, NIT[2], 46)
    ample, mx = AMPLE / len(S), max(v for _, v in S)
    k = 480 / max(mx, 1)
    for i, (a, v) in enumerate(S):
        x, ara = MARGE + ample * i, i == len(S) - 1
        d.rectangle((x + 10, 1010 - v * k, x + ample - 10, 1012), fill=NEU if ara else (128, 168, 220))
        d.text((x + ample / 2, 1010 - v * k - 14), '%d' % v, font=T(76), fill=NEU, anchor='ms')
        d.text((x + ample / 2, 1030), str(a), font=T(52, 700), fill=TINTA if ara else (80, 95, 120), anchor='ma')
    paragraf(d, MARGE, 1150, 'Centímetres de neu, mediana de les hores centrals del dia. Estació automàtica del Meteocat; hi ha dades comparables des del novembre del 2021.', cos(30), AMPLE,
               (60, 76, 104), 44)
    return im


def _mapes(D, w, km_a, km_b):
    im = Image.new('RGB', (W, HP), NIT[0])
    d = ImageDraw.Draw(im)
    signa(d, NIT)
    y = titol(d, MARGE, 112, ['%s km² i %s km²' % (I.num(km_a), I.num(km_b))], 110, NEU) + 26
    alt = 420 if D.nota else 470
    for dia, capa in (('Setmana ' + V.del_(w['d']), w['hd']), (D_(D, None, True), 'dades/mapa_neu_capa_blanc.webp')):
        d.text((MARGE, y), dia, font=T(46, 700), fill=NIT[2])
        m = D.mapa_neu(capa)
        im.paste(m.resize((W, round(m.height * W / m.width)), Image.LANCZOS).crop((0, 70, W, 70 + alt)), (0, y + 58))
        y += 58 + alt + 18
    if D.nota:
        paragraf(d, MARGE, y + 6, 'Imatges Sentinel-2. ' + D.nota, cos(28), AMPLE, NIT[2], 38)
    return im


# ---------------------------------------------------------------- 20:30 sabies
def nits(v):
    return dt.date(2001, 10, 1) + dt.timedelta(days=int(v))


def dia_mes(d):
    return I.dllarga(d.isoformat(), False)


def sabies_instagram(D):
    out = []
    for cu in I.curiositats(D):
        if cu['id'].startswith('nadal-'):
            zona = cu['id'][6:]
            on = 'al Pirineu' if zona == 'tot' else I.de_zona(zona)
            cu = dict(cu, titol=['El Nadal més blanc', '%s: el %s' % (on, cu['max'])], frase=cu['frase'].replace(' del terreny.', ' del terreny %s.' % on, 1))
            nota = 'Des del 2000, amb el satèl·lit MODIS (NASA), que fem servir com a context.'
        else:
            nota = 'Mitjana dels hiverns des del 2017, Sentinel-2.'
        out.append(Peca('sabies-' + cu['id'], [' '.join(cu['titol']) + '.', cu['frase'], nota], lambda cu=cu: grafic(cu['titol'], cu['frase'], cu, cu['nota'])))
    return out


def sabies_obaga(D):
    fu, out = I.J('dades/fusio.json'), []
    for zona, on in [(I.TOT, 'al Pirineu català')] + [(z, I.de_zona(z)) for z in I.CURT]:
        n, s = fu['zones'][zona]['N'], fu['zones'][zona]['S']
        B, qui = [], {}
        for f, a, b, na, nb in zip(fu['franges'], n['tipica'], s['tipica'], n['n'], s['n']):
            if isinstance(a, (int, float)) and isinstance(b, (int, float)) and min(na, nb) >= 8 and a >= b:
                B.append((I.num(int(f.split('-')[0])), a - b))
                qui[B[-1][0]] = (a, b)
        if len(B) < 4:
            continue
        alt, dif = max(B, key=lambda x: x[1])
        if dif < 14:
            continue
        a, b = qui[alt]
        cu = {'barres': B, 'max': alt, 'min': None, 'unitat': ' dies', 'cada': 1 if len(B) < 9 else 2, 'sufix': ' m'}
        nota = 'Dia típic en què cada franja baixa del 50 %% nevat, hiverns %d-%d. Sentinel-2.' % (fu['temporades'][0], fu['temporades'][-1])
        out.append(Peca('sabies-obaga-' + I.CURT.get(zona, 'tot'),
                        ['La mateixa altitud i %d dies de diferència.' % dif,
                         '%s, a %s m, la neu sol durar fins al:\n· %s a la cara nord\n· %s a la cara sud' % (cap(on), alt, dia_mes(nits(a)), dia_mes(nits(b))),
                         'Mitjana dels hiverns des del %d, Sentinel-2.' % fu['temporades'][0]],
                        lambda cu=cu, on=on, dif=dif, nota=nota: grafic(['%d dies més de neu' % dif, 'a la cara nord'],
                                                                       'Dies que la neu dura de més a la cara nord que a la cara sud, %s, segons l\'altitud.' % on, cu, nota)))
    return out


def sabies_zones(D):
    fu, out = I.J('dades/fusio.json'), []
    for alt in ('1800', '2000', '2200'):
        i = [f.split('-')[0] for f in fu['franges']].index(alt)
        L = [(I.CURT[z], fu['zones'][z]['total']['tipica'][i]) for z in I.CURT if fu['zones'][z]['total']['n'][i] >= 8]
        L = sorted([x for x in L if isinstance(x[1], (int, float))], key=lambda x: -x[1])
        if len(L) < 5:
            continue
        a, b = L[0], L[-1]
        files = [(nom, dia_mes(nits(v)), v) for nom, v in L]
        out.append(Peca('sabies-zones-' + alt,
                        ['On dura més la neu a %s m?' % I.num(int(alt)), 'Fins quan sol aguantar:\n%s\n%s' % tuple('· %s: %s' % (n_, dia_mes(nits(v))) for n_, v in (a, b)),
                         'Són %d dies de diferència a la mateixa altitud. Mitjana des del %d, Sentinel-2.' % (a[1] - b[1], fu['temporades'][0])],
                        lambda files=files, alt=alt: _llista_dates(files, alt, fu)))
    return out


def _llista_dates(files, alt, fu):
    im, d = lamina(NIT, NEU, HP, 390, 110)
    signa(d, NIT)
    titol(d, MARGE, 112, ['Fins quan dura la neu', 'a %s m' % I.num(int(alt))], 118, NEU)
    y, mn, mx = 540, min(f[2] for f in files) - 25, max(f[2] for f in files)
    for nom, txt, v in files:
        d.text((MARGE, y), nom, font=T(50, 650), fill=TINTA)
        d.text((W - MARGE, y), txt, font=T(50), fill=TINTA, anchor='ra')
        d.rectangle((MARGE, y + 58, MARGE + AMPLE * (v - mn) / (mx - mn), y + 63), fill=TINTA)
        y += 92
    paragraf(d, MARGE, y + 24, 'Dia típic en què la franja baixa del 50 %% nevat, hiverns %d-%d. Sentinel-2.' % (fu['temporades'][0], fu['temporades'][-1]),
               cos(28), AMPLE, G.GRIS, 40)
    return im


def sabies_nevades(D):
    out, d = [], os.path.join(I.ARREL, 'dades', 'nevades')
    for f in sorted(x for x in os.listdir(d) if x.endswith('.json')):
        N = I.J('dades/nevades/' + f)
        bona = lambda n: [e for e in n['est'] if not e.get('vent') and e['codi'] not in INESTABLES and len(e['codi']) == 2 and e['z'] >= 1400]   # noqa: E731
        gran = lambda n: n['altes']['cm']       # noqa: E731  (mitjana de les estacions de 2.000 m o més: la xifra de la crònica)
        t = '%d-%s' % (N['temporada'], str(N['temporada'] + 1)[2:])
        acabat = N['temporada'] < int(max(D.tl['temporades']))
        for k, n in enumerate(sorted((n for n in N['nevades'] if not n.get('en_curs')), key=gran, reverse=True)[:3 if acabat else 0]):
            E = sorted(bona(n), key=lambda e: -e['cm'])[:6]
            if E[0]['cm'] < 30 or gran(n) < 15:         # «la tercera més grossa» d'un hivern fluix no és notícia
                continue
            quan = interval(n['inici'], n['fi'])
            nom = ['La nevada més grossa', 'La segona nevada més grossa', 'La tercera nevada més grossa'][k]
            out.append(Peca('sabies-nevada-' + n['id'],
                            ["%s de l'hivern %s." % (nom, t), '%s, el gruix va créixer:\n%s' % (cap(quan), '\n'.join('· %s: %d cm' % (cap(e['nom']), e['cm']) for e in E[:3])),
                             'Mitjana a 2.000 m o més: %d cm. Dades: Meteocat' % round(n['altes']['cm'])],
                            lambda E=E, quan=quan, t=t: _nevada(E, quan, t)))
    return out


def _nevada(E, quan, t):
    im = Image.new('RGB', (W, HP), NIT[0])
    im.paste((22, 52, 108), (0, 0), C.mascara(W, HP, 600, 170))
    im.paste(NEU, (0, 1010, W, HP))
    d = ImageDraw.Draw(im)
    signa(d, NIT)
    y = titol(d, MARGE, 112, ['+%d cm de neu' % E[0]['cm'], a_lloc(E[0]['nom'])], 130, NEU)
    paragraf(d, MARGE, y + 24, cap(quan) + '.', cos(34, 'SemiBold'), AMPLE, NIT[2], 46)
    C.perxes(d, [{'gruix': e['cm'], 'nom': e['nom'], 'alt': e['z']} for e in E[:5]], 1010, 480, NEU)
    paragraf(d, MARGE, 1186, 'Centímetres que va guanyar el gruix durant la nevada. Estacions del Meteocat, hivern %s.' % t, cos(30), AMPLE,
               (60, 76, 104), 44)
    return im


def sabies_maxims(D):
    """El gruix més alt de cada hivern acabat, a cada estació sense vent (migdies de l'1 de novembre al 31 de maig)."""
    vent = {c for c, e in I.J('dades/gruix_v6.json')['est'].items() if e.get('vent')}
    H, per = gruixos(), {}
    for a, (ini, E) in H.items():
        if a >= int(max(D.tl['temporades'])):
            continue
        for c, e in E.items():
            g = [(v, i) for i, v in enumerate(e['g']) if v is not None]
            if c not in vent and e['z'] >= 1900 and len(g) >= 190:
                v, i = max(g)
                per.setdefault(c, (e['n'], e['z'], []))[2].append((a, round(v), ini + dt.timedelta(days=i)))
    out = []
    for c, (nom, z, S) in sorted(per.items(), key=lambda x: hash_estable(x[0])):
        if len(S) < 4:
            continue
        mx, mn = max(S, key=lambda s: s[1]), min(S, key=lambda s: s[1])
        et = lambda a: '%d-%s' % (a, str(a + 1)[2:])     # noqa: E731
        cu = {'barres': [(et(a), v) for a, v, _ in S], 'max': et(mx[0]), 'min': et(mn[0]), 'unitat': ' cm', 'cada': 1}
        out.append(Peca('sabies-maxim-' + c, ['%s cm de neu %s.' % (mx[1], a_lloc(nom)),
                                              'És el gruix més alt dels %d hiverns amb dades completes des del 2021: %s. Al més fluix, el %s, no va passar de %d cm.'
                                              % (len(S), el(mx[2].isoformat(), True), et(mn[0]), mn[1]), 'Gruix del dia, a %s m. Dades: Meteocat.' % I.num(z)],
                        lambda cu=cu, nom=nom, z=z, mx=mx, on=a_lloc(nom): grafic(['%d cm de neu' % mx[1], on], 'El gruix més alt de cada hivern, a %s m d\'altitud.' % I.num(z), cu,
                                                                  'Gruix del dia, de novembre a maig. Estació automàtica del Meteocat.')))
    return out


# Com ho mesurem: el mateix que diu com-funciona.html (glossari i mètode), en curt. (clau, títol de la imatge, text)
METODE = [
    ('satellit', ['La neu, vista des', 'de 786 km amunt'], 'Com sabem quanta neu hi ha al Pirineu? Des de 786 km amunt.',
     'El satèl·lit Sentinel-2 el fotografia cada pocs dies, amb un detall de fins a 10 m. Cada punt de la foto es classifica: neu o no neu.'),
    ('ndsi', ['Neu i núvols', 'són blancs tots dos'], 'La neu i els núvols són blancs. Com els distingeix el satèl·lit?',
     "Amb una llum que no veiem: l'infraroig d'ona curta. La neu l'absorbeix gairebé tota i molts núvols la reflecteixen."),
    ('superficie', ['Molta superfície', 'no és molta neu'], 'Un Pirineu ben blanc no vol dir molta neu.',
     'El satèl·lit veu si hi ha neu, però no quin gruix fa: 5 cm i 2 m es veuen igual de blancs. El gruix el mesuren les estacions, en un sol punt.'),
    ('cota', ['Què és la cota', 'de neu?'], 'La cota de neu no és on comença la neu.',
     "Al nostre web és l'altitud a partir de la qual més de la meitat del terreny està nevat. Més avall encara hi pot haver clapes."),
    ('bosc', ['La neu que', 'no es veu'], 'Hi ha neu que el satèl·lit no pot veure: la de sota el bosc dens.',
     'El bosc dens és el 23 % del terreny per sobre dels 1.000 m. Sota les capçades hi pot haver neu encara que des de dalt es vegi verd.'),
    ('data', ["Per què la imatge", "no és d'avui?"], 'Per què la nostra última imatge no sempre és la del dia?',
     'Perquè el satèl·lit no passa cada dia i els núvols tapen la muntanya. Només fem servir passades clares i sempre en diem la data.'),
]


def sabies_metode(D):
    cims = [c for c in F.ordre_cims(D)]
    return [Peca('sabies-metode-' + clau, [ganxo, text], lambda t=tit, k=k, g=text: fotografia(
        ALBA, lambda h: C.foto_cim(cims[k % len(cims)], h, 1.0, .5)[0], t, g, 620, 120)) for k, (clau, tit, ganxo, text) in enumerate(METODE)]


def franja_sabies(D):
    grups = [f(D) for f in (sabies_instagram, sabies_nevades, sabies_obaga, sabies_maxims, sabies_metode, sabies_zones)]
    if any(p.clau.startswith('sabies-nadal') for p in grups[0]):        # els Nadals només tenen gràcia ara: van davant
        nadal = [p for p in grups[0] if p.clau.startswith('sabies-nadal')]
        grups[0] = [p for p in grups[0] if p not in nadal]
        grups = [nadal] + grups
    out = []
    for i in range(max(map(len, grups))):
        for g in grups:
            out += g[i:i + 1]
    return out


TEMES = {'gruix': franja_gruix, 'zona': franja_zona, 'lloc': franja_lloc, 'arxiu': franja_arxiu, 'sabies': franja_sabies}


# ---------------------------------------------------------------- tria i revisió
def revisa(D, p, imatge=True):
    """Errors del text i, si cal, dibuixa la imatge i en revisa els textos."""
    avui = D.img == D.dia
    e = R.revisa_text(re.sub(re.escape(WEB) + r'\S*', '', p.text), avui, I.NOMS[0])
    if longitud(p.text) > MAX:
        e.append('%d caràcters' % longitud(p.text))
    if imatge and not e:
        im = p.dibuix()
        e = R.maquetacio(im)
        for t in R.textos(im):
            e += R.revisa_text(t, avui, I.NOMS[0])
        R.oblida(im)
        p.imatge = im.convert('RGB')
    return e


def ordena(peces, historial):
    """La que fa més que no surt, primer; les que no han sortit mai, en l'ordre de la llista."""
    return [p for _, _, p in sorted((historial.get(p.clau, ''), i, p) for i, p in enumerate(peces))]


def prepara(dia, xema=None):
    D = I.Dades(dia, xema)
    I.AVUI_IMG[0] = D.img == dia
    I.NOMS[0] = I.noms_propis(D) | {'laneuenxifres', 'cat', 'BPA', 'Landsat', 'USGS', 'NASA'}
    for _, E in gruixos().values():                     # totes les estacions, també les que avui no donen lectura
        I.NOMS[0] |= {t for e in E.values() for t in re.split(r'[^\w·]+', e['n']) if t}
    return D


DESCANS = 14         # dies que un tuit no es repeteix si a la reserva n'hi ha un altre


def pla(dia, historial, xema=None, nomes=None, imatges=True):
    """[(hora, Peca)] del dia. nomes: hores que falten (None = totes). Les peces amb errors queden descartades (i es diu)."""
    D, out, fetes, descartades = prepara(dia, xema), [], set(), []
    for hora, tema in FRANGES:
        if nomes is not None and hora not in nomes:
            continue
        candidates = ordena(TEMES[tema](D), historial)
        if tema != 'sabies':
            sab, arx = ordena(franja_sabies(D), historial)[1:], ordena(franja_arxiu(D), historial)[1:]
            candidates += ordena(sab + arx, historial)                  # reserva; les primeres són les de les 20:30 i les 17:30
        fa_poc = (dt.date.fromisoformat(dia) - dt.timedelta(days=DESCANS)).isoformat()
        candidates.sort(key=lambda p: historial.get(p.clau, '') > fa_poc)       # amb núvols hi pot haver una sola zona: abans la reserva que repetir-la
        for p in candidates:
            if p.clau in fetes:
                continue
            e = revisa(D, p, imatges)
            if e:
                descartades.append((p.clau, e))
                continue
            fetes.add(p.clau)
            out.append((hora, p))
            break
    return out, descartades


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dia', default=dt.datetime.now(MADRID).date().isoformat())
    ap.add_argument('--out', default='/tmp/x')
    ap.add_argument('--xema')
    ap.add_argument('--hores', help='només aquestes hores, separades per comes')
    ap.add_argument('--sense-imatges', action='store_true')
    a = ap.parse_args()
    try:
        estat = I.J('dades/xarxes_x.json')
    except (OSError, ValueError):
        estat = {}
    fets, dolents = pla(a.dia, estat.get('historial', {}), a.xema, a.hores.split(',') if a.hores else None, not a.sense_imatges)
    os.makedirs(a.out, exist_ok=True)
    llista = []
    for hora, p in fets:
        f = '%s_%s.jpg' % (a.dia, hora.replace(':', ''))
        if p.imatge:
            p.imatge.save(os.path.join(a.out, f), quality=93, subsampling=0)
        llista.append({'dia': a.dia, 'hora': hora, 'clau': p.clau, 'text': p.text, 'imatge': f if p.imatge else None})
        print('--- %s  %s  %d/%d\n%s\n' % (hora, p.clau, longitud(p.text), MAX, p.text))
    for clau, e in dolents:
        print('::warning::Tuit descartat %s: %s' % (clau, ' | '.join(e)))
    with open(os.path.join(a.out, 'pla.json'), 'w', encoding='utf-8') as fo:
        json.dump(llista, fo, ensure_ascii=False, indent=1)


if __name__ == '__main__':
    main()
