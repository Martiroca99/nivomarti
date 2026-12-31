#!/usr/bin/env python3
"""Fitxes de rutes i de refugis: els errors trobats a la revisió del 30-12-2026, perquè no tornin.

  - cap traçat passa per dins d'un estany (deu ho feien; el del Certascan, 330 m) mirant cada tram, no només les mostres;
  - la descripció que ensenya Google hi cap sencera (160 caràcters) i porta la data de la imatge;
  - els núvols, el bosc i la data van al primer paràgraf: al mòbil, el segon surt plegat;
  - una ruta tapada pels núvols no diu «de cap a peus», «cap tram» ni on es calcen els esquís com si s'hagués vist tota;
  - «neu continuada» només si no hi falta neu, i el porteig és la suma de les dues parts que en surten escrites;
  - una ruta que surt de les zones diu per quin país i n'enllaça el butlletí d'allaus oficial;
  - quan la imatge i el gruix semblen contradir-se, la pàgina ho explica, i llocs.js ho decideix igual que Python;
  - el que diuen els textos de l'estació que mesura el gruix és cert a cada fitxa, i la nota del vent només surt amb la lectura d'Ulldeter.

Ús:  python3 .github/scripts/prova_rutes_refugis.py     (cal pillow, numpy i node; sense xarxa)
"""
import contextlib, copy, glob, html, io, json, math, os, re, subprocess, sys

ARREL = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ARREL, 'scripts'))
import llocs, llocs_pagines as lp  # noqa: E402

mal = []


def ok(be, text, detall=''):
    print(('  bé   ' if be else '  MAL  ') + text + ('' if be else ' · %s' % str(detall)[:600]))
    if not be:
        mal.append(text)


# ---------- L'aigua ----------
MARGE = 15      # m: el gruix de la línia de la vora al mapa; més endins, el traçat és a l'aigua
# Metres que sí que hi són de debò: la ruta del Montardo passa per la coronació de la presa de la Restanca, que la vora de l'embassament inclou
PRESES = {'montardo-restanca': 120}


def endins(la, lo, vores):
    """Metres des del punt fins a la vora més propera, si és dins de l'estany (0 si és fora o en una illa)."""
    kx, dins, d = 111320 * math.cos(math.radians(la)), False, 1e9
    for a in vores:
        q = [((y - lo) * kx, (x - la) * 110574) for x, y in a]
        for (x0, y0), (x1, y1) in zip(q, q[1:] + q[:1]):
            if (y0 > 0) != (y1 > 0) and x0 - y0 * (x1 - x0) / (y1 - y0) > 0:
                dins = not dins
            L = (x1 - x0) ** 2 + (y1 - y0) ** 2
            t = 0 if not L else max(0, min(1, -(x0 * (x1 - x0) + y0 * (y1 - y0)) / L))
            d = min(d, math.hypot(x0 + t * (x1 - x0), y0 + t * (y1 - y0)))
    return d if dins else 0


estanys = [(min(p[0] for p in v[0]), max(p[0] for p in v[0]), min(p[1] for p in v[0]), max(p[1] for p in v[0]), v)
           for v in llocs.llegeix('dades', 'rutes', 'aigua.json')['aigua']]


def metres_a_laigua(punts):
    n = 0
    for (a, b), (c, d) in zip(punts, punts[1:]):
        m = math.hypot((c - a) * 110574, (d - b) * 111320 * math.cos(math.radians(a)))
        k = max(1, int(m // 10))
        for i in range(k):
            la, lo = a + (c - a) * i / k, b + (d - b) * i / k
            if any(s <= la <= n_ and o <= lo <= e and endins(la, lo, v) > MARGE for s, n_, o, e, v in estanys):
                n += m / k
    return n


traces = llocs.llegeix('dades', 'rutes', 'rutes.json')['rutes']
molls = {t['id']: round(metres_a_laigua([(q[1], q[2]) for q in t['mostres']])) for t in traces}
ok(not {k: v for k, v in molls.items() if v > PRESES.get(k, 0)}, 'cap de les %d rutes passa per dins de cap dels %d estanys' % (len(traces), len(estanys)),
   {k: v for k, v in molls.items() if v > PRESES.get(k, 0)})
ok(endins(0.0005, 0.0005, [[(0, 0), (0, .001), (.001, .001), (.001, 0)]]) > 50
   and endins(0.0005, 0.0005, [[(0, 0), (0, .001), (.001, .001), (.001, 0)], [(.0004, .0004), (.0004, .0006), (.0006, .0006), (.0006, .0004)]]) == 0,
   'la mesura mateixa: dins d\'un estany compta, en una illa no')

# ---------- Les pàgines publicades ----------
pag = {l: {c: sorted(glob.glob(os.path.join(ARREL, lp.pre(l) + c, '*.html'))) for c in ('rutes', 'refugis')} for l in lp.IDIOMES}
ll = llocs.llegeix('dades', 'llocs.json')
nou = lambda k, i: (ll.get('est') or {}).get(k, {}).get(i) or ll[k][i]        # a l'est, la fitxa pot sortir d'una imatge més nova
MESOS = '|'.join(('gener|febrer|març|abril|maig|juny|juliol|agost|setembre|octubre|novembre|desembre',
                  'enero|febrero|marzo|mayo|junio|julio|septiembre|noviembre|diciembre',
                  'January|February|March|April|May|June|July|August|September|October|November|December'))
llargues, sense_data, amagat, forats, sumes = [], [], [], [], []
net = lambda s: html.unescape(re.sub(r'<[^>]+>', '', s)).replace('\u00a0', ' ')
for l, cs in pag.items():
    for carpeta, fitxers in cs.items():
        for p in fitxers:
            nom, s = os.path.relpath(p, ARREL), open(p, encoding='utf-8').read()
            d = html.unescape(re.search(r'<meta name="description" content="([^"]*)"', s).group(1))
            if len(d) > 160:
                llargues.append((nom, len(d)))
            if not re.search(r"\d (?:de |d')?(?:%s)" % MESOS, d.replace('\u00a0', ' ')):
                sense_data.append(nom)
            ps = [net(x) for x in re.findall(r'<p class="m-explica">(.*?)</p>', s, re.S)]
            idd = os.path.basename(p)[:-5]
            if carpeta == 'refugis':
                if not 1 <= len(ps) <= 2 or not re.search(r'Sentinel-2.*(?:%s)' % MESOS, ps[0]):
                    amagat.append(nom)
                c = dict(ll['refugis'][idd], **nou('refugis', idd))
                if c['bosc'] >= lp.BOSC_DENS and re.search(r'<p class="m-frase">(?:Sense neu|Sin nieve|No snow|Gairebé sense neu|Casi sin nieve|Almost no snow)</p>', s):
                    forats.append(nom)
            else:
                c = dict(ll['rutes'][idd], **nou('rutes', idd))
                if c['calca'] and c['calca']['nu_pct'] >= 5 and c['parts']['nuvol'] < lp.NUVOL_PART and re.search(r'la neu (hi )?és continuada|la nieve es continua|snow is continuous', ps[0]):
                    forats.append(nom)
                t = lp.TR[l]['k_port']
                caixa = re.search(r'<span class="etiqueta">%s</span><span class="valor">(.*?)</span><span class="detall">(.*?)</span>' % re.escape(html.escape(t)), s)
                q = [float(x.replace(',', '.')) for x in re.findall(r'(\d+[.,]\d) km', net(caixa[1]) + ' ' + net(caixa[2]))]
                if len(q) == 3 and abs(q[0] - q[1] - q[2]) > 0.001:
                    sumes.append((nom, q))
n = sum(len(f) for cs in pag.values() for f in cs.values())
ok(n >= 200 and not llargues, 'les %d descripcions fan 160 caràcters o menys' % n, llargues)
ok(not sense_data, 'totes porten la data de la imatge', sense_data)
ok(not amagat, 'refugis: els avisos i la data de la imatge, al primer paràgraf', amagat)
ok(not forats, 'ni «neu continuada» si en falta, ni «sense neu» on el bosc no deixa veure-ho', forats)
ok(not sumes, 'el porteig és la suma de les dues parts escrites', sumes)
sant_maurici = [t for t in traces if t['sortida'] == 'Refugi Ernest Mallafré']
ok(len(sant_maurici) >= 1 and all('Prat de Pierró' in open(os.path.join(ARREL, 'rutes', t['id'] + '.html'), encoding='utf-8').read() for t in sant_maurici),
   'les rutes que surten d\'on no arriba el cotxe diuen com s\'hi va')

# ---------- Una ruta amb núvols ----------
with contextlib.redirect_stderr(io.StringIO()), contextlib.redirect_stdout(io.StringIO()):
    r = llocs.calcula()
    T = lp.prepara(r)
P = {l: lp.plantilla(l) for l in lp.IDIOMES}
# Qualsevol dia i qualsevol xifra, no només els d'avui: una nit de dades noves no ha de poder deixar una descripció tallada
fora_mida = []
sintaxi = {'re': re, 'mal': 0}       # la lectura que en fa comprova_sintaxi.py, que també atura la publicació
exec(re.search(r'def gruix_escrit.*?\n\n\n(?=fitxers)', open(os.path.join(ARREL, '.github', 'scripts', 'comprova_sintaxi.py'), encoding='utf-8').read(), re.S).group(0), sintaxi)
for l in lp.IDIOMES:
    for tipus, on in (('refugi', 'refugis'), ('ruta', 'rutes')):
        for k, c in r[on].items():
            for pct in (None, 0, 58, 100):
                for v in (None, [0], [15], [0, 15], [15, 120], [120, 185]):
                    for vist in (0, 1):
                        for dia in ('2026-12-15', '2027-02-28', '2026-09-30'):
                            q = dict(c, pct=pct, _gx=[[[2000, 0, vist]] * 9], _gd={'dia': '2027-02-28', 'grups': [{'g': x} for x in v]} if v else None)
                            t, data = dict(lp.T[l], **lp.TF[l]) if tipus == 'refugi' else lp.TR[l], lp.data_curta(dia, l)
                            d = lp.descripcio(q, l, t, tipus, *((lp.al_refugi(c['nom'], l), lp.nf(c['alt'], l), data) if tipus == 'refugi' else (lp.nom_ruta(c['nom'], l), data)))
                            if len(d) > 160 or data not in d or (pct is not None and '%d\u00a0%%' % pct not in d) or re.search('Gruix|Espesor|depth', d) and not re.search('stima', d) or not d.endswith('.'):
                                fora_mida.append((l, k, len(d), d))
                            g = sintaxi['gruix_escrit'](d)
                            if bool(g) != bool(re.search(r'\d\s*cm\b|%s' % lp.TGX[l]['gens'], d)) or g and ((re.findall(r'\d+', g[1]) or ['0']) != [str(x) for x in lp.cm_gruix(q)] or g[2] != '28' or len(lp.cm_gruix(q)) == 2 and not re.search('baix a dalt|abajo arriba|bottom to top', g[1])):
                                fora_mida.append((l, k, 'gruix', d))
ok(not fora_mida, 'les descripcions, també amb xifres i dates d\'altres dies', fora_mida[:3])
# Un refugi tapat pels núvols, tot o en part: els avisos i la data, encara al primer paràgraf
for l in lp.IDIOMES:
    dolents = []
    for k, c0 in r['refugis'].items():
        for canvis in ({'pct': None, 'local': None, 'tapat': 100, 'cim': None}, {'pct': 60, 'local': None, 'tapat': 70}, {'pct': 60, 'nuvol': 20, 'local': 60}, {'pct': 0, 'local': 0.0}, {'pct': 100, 'local': 100.0}):
            c = copy.deepcopy(c0)
            c.update(canvis)
            s = lp.pagina_refugi(P[l], lp.r_de(r, c), l, k, c)
            ps = [net(x) for x in re.findall(r'<p class="m-explica">(.*?)</p>', s, re.S)]
            if not ps or not re.search(r'Sentinel-2.*(?:%s)' % MESOS, ps[0]) or 'None' in net(s[s.index('id="neu"'):]) or re.search(r'>– %<', s):
                dolents.append((k, canvis, ps[:1]))
    ok(not dolents, l + ': refugis tapats, sense neu i amb tota la neu: avís i data a la vista', dolents[:2])
idd = next(iter(r['rutes']))


def ruta(l, **canvis):
    c = copy.deepcopy(r['rutes'][idd])
    c.update(canvis)
    s = lp.pagina_ruta(P[l], lp.r_de(r, c), l, idd, c, T[idd])
    sintaxi['comprova_gruix'](s, 'file=rutes/%s.html' % idd)
    s = s[s.index('<main') if '<main' in s else 0:]
    return net(re.search(r'<p class="m-frase">(.*?)</p>', s).group(1)), net(re.search(r'<p class="m-explica">(.*?)</p>', s).group(1)), s


n = len(r['rutes'][idd]['estat'])
baix, dalt = 'v' * (4 * n // 10) + 'n' * (n - 4 * n // 10), 's' * (6 * n // 10) + 'v' * (n - 6 * n // 10)
port = lambda m: {'m': m, 'puja': 300, 'dalt': 0, 'tapat': m}
cal = {'d': 25 * (4 * n // 10), 'alt': 2000, 'nu_pct': 0, 'tall_m': 0}
for l in lp.IDIOMES:
    t = lp.TR[l]
    a = ruta(l, pct=100, parts={'neu': 60, 'clapes': 0, 'sense': 0, 'nuvol': 40, 'fora': 0}, estat=baix, calca=cal, porteig=port(cal['d']))
    ok(a[0] == t['fr_part'][0] and '40 %' in a[1] and t['fr'][0] != a[0], l + ': 40 % tapat a baix, la resta nevada: només parla del que es veu', a[:2])
    b = ruta(l, pct=0, parts={'neu': 0, 'clapes': 0, 'sense': 60, 'nuvol': 40, 'fora': 0}, estat=dalt, calca=None, porteig=None)
    ok(b[0] == t['fr_part'][3] and net(lp.e(t['calca_no'])) not in b[1], l + ': 40 % tapat a dalt: no diu que no hi hagi cap tram llarg de neu', b[:2])
    c = ruta(l, pct=None, parts={'neu': 0, 'clapes': 0, 'sense': 0, 'nuvol': 100, 'fora': 0}, estat='v' * n, calca=None, porteig=None, dret_pct=None)
    ok(c[0] == lp.T[l]['fr_tapat'] and '– %' not in net(c[2]) and 'None' not in net(c[2]) and '100 %' in c[1], l + ': tota tapada: «no se sap», sense «– %» enlloc', c[:2])
    d = ruta(l, pct=100, parts={'neu': 40, 'clapes': 0, 'sense': 0, 'nuvol': 60, 'fora': 0}, estat='n' * (4 * n // 10) + 'v' * (n - 4 * n // 10), calca=dict(cal, d=0), porteig={'m': 0, 'puja': 0, 'dalt': 0, 'tapat': 0})
    ok(net(lp.e(t['calca0_amunt'])).replace('\u00a0', ' ') in d[1] and not re.search(r'\b0[.,]0 km', d[1]), l + ': neu des de la sortida i núvols a dalt: no diu «a 0,0 km de la sortida»', d[1])
    d = ruta(l, pct=None, parts={'neu': 8, 'clapes': 0, 'sense': 0, 'nuvol': 92, 'fora': 0}, estat='v' * (n - n // 12) + 'n' * (n // 12), calca=dict(cal, d=25 * (n - n // 12)), porteig=port(25 * (n - n // 12)), dret_pct=None)
    ok('</svg>%s</span>' % lp.e(t['m_calca']) not in d[2] and 'class="rt-calca-ic"' not in d[2] and not re.search(r'"calca": ?\{', d[2]), l + ': sense xifra, tampoc no es marca on es calcen els esquís')
    fi = 25 * (n - 5)
    d = ruta(l, pct=7, parts={'neu': 5, 'clapes': 0, 'sense': 65, 'nuvol': 30, 'fora': 0}, estat='v' * (3 * n // 10) + 's' * (n - 5 - 3 * n // 10) + 'n' * 5, calca=dict(cal, d=fi), porteig=dict(port(fi), tapat=25 * (3 * n // 10)))
    ok(t['port_quasi'] not in net(d[2]) and lp.f(t['port_max'], '').strip() in net(d[2]), l + ': una part de baix tapada: el porteig és «com a molt»')
    # Fora de les zones: el país i el seu butlletí
    dolents = []
    for k, c in r['rutes'].items():
        if c.get('apart', 0) >= 1:
            s = lp.pagina_ruta(P[l], lp.r_de(r, c), l, k, c, T[k])
            if k not in lp.PAIS_FORA or 'href="%s"' % lp.FORA[lp.PAIS_FORA[k]]['url'] not in s:
                dolents.append(k)
    ok(not dolents, l + ': les rutes que surten de les zones enllacen el butlletí d\'allaus de l\'altre costat', dolents)
    # Al novembre, abans de la primera setmana de la temporada nova, «aquesta temporada» no pot ser la passada
    vella = dict(r, data='%d-11-05' % (int(str(r['_historia']['actual'])[:4]) + 1))
    ok(lp.TH[l]['ultima'].split('{0}')[0] not in html.unescape(lp.bloc_historia(vella, l, 'rutes', idd)), l + ': al novembre, la nota de la fila d\'aquesta temporada no parla de la passada')

ok(not sintaxi['mal'], 'amb núvols, comprova_sintaxi.py també dona per bo el gruix de les descripcions')

# ---------- La imatge i el gruix, el mateix avís a Python i a llocs.js ----------
js = open(os.path.join(ARREL, 'llocs.js'), encoding='utf-8').read()
triats = re.search(r"var amb = L0\.tipus.*?\n.*?\n", js).group(0)       # els punts de baix on la imatge no hi veia neu
pelat = re.search(r"var pelat = .*?\n", js).group(0)
regla = re.search(r"var nova = amb.*?textContent = (L0\.pct == null.*?);\n", js, re.S)
casos = []
for tipus in ('ruta', 'refugi'):
    for pct in (None, 0, 3, 39, 40, 99):
        for calca in (None, {'d': 500}):
            for v in ([0], [5], [10], [0, 10], [15], [0, 15], [10, 30]):
                for vistes in (0, 1, 5, 6, 10):
                    for g in (0, 7.4, 7.5, 18):
                        casos.append((tipus, pct, calca, v, [[2000, 0, 1]] * vistes + [[2000, 0, 0]] * (10 - vistes), g))
py = [lp.avis_gruix({'pct': p, 'calca': k, '_gx': [q], '_gd': {'grups': [{'g': x} for x in v], **({'pelat': g} if lp.punts_pelats(q) else {})}}, tp) for tp, p, k, v, q, g in casos]
cos = regla.group(0)[:regla.group(0).index("gx.querySelector('.gx-nova')")]
prog = """const casos = %s; const t = { nova: "nova", poca: "poca" };
console.log(JSON.stringify(casos.map(([tipus, pct, calca, v, q, g]) => { const L0 = { tipus, pct, calca, gx: { p: [q] } };
%s
const r = { grups: (pelats.length ? [{ g }] : []).concat(v.map((x) => ({ g: x }))) };
%s
%s
return %s; })));""" % (json.dumps(casos), triats, pelat, cos, regla.group(1))
fora = subprocess.run(['node', '-'], input=prog, capture_output=True, text=True)
js_r = json.loads(fora.stdout) if fora.returncode == 0 else fora.stderr
ok(js_r == py and {'nova', 'poca', ''} == set(py), 'l\'avís del gruix surt igual a la pàgina i al navegador en %d casos' % len(casos),
   js_r if isinstance(js_r, str) else [(c[:4], c[5], a, b) for c, a, b in zip(casos, py, js_r) if a != b][:3])
ok(all(a != 'nova' for c, a in zip(casos, py) if c[5] < 7.5), 'la neu vella dels punts on ja n\'hi havia no fa dir que ha nevat després')

# ---------- L'estació que mesura el gruix: què en diuen els textos (cims, estacions, refugis i rutes) ----------
# El botó «Fitxa completa» promet el gruix d'una estació propera de 1.900 m o més: és la regla de muntanya.js, i n'hi ha d'haver una per a cada lloc.
# No és sempre la més propera de totes (Espot i Salòria no hi compten) ni «de més de 1.900 m» (Setúria és a 1.900 m justos)
mj = open(os.path.join(ARREL, 'muntanya.js'), encoding='utf-8').read()
alt_min = int(re.search(r'ALT_ESTACIO = (\d+)', mj).group(1))
escombrades = re.findall(r"'(\w+)'", re.search(r'ESCOMBRADES = \[(.*?)\]', mj).group(1))
v6 = llocs.llegeix('dades', 'gruix_v6.json')['est']
est = {c: x for c, x in v6.items() if x['z'] >= alt_min and c not in escombrades}
km = lambda x, c: math.hypot((x['lon'] - c['lon']) * 82.1, (x['lat'] - c['lat']) * 111.3)      # com muntanya.js
llocs_f = [(k, i, c) for k in ('cims', 'estacions', 'refugis') for i, c in ll[k].items()]
prop = {(k, i): min((km(x, c), n, x['z']) for n, x in est.items()) for k, i, c in llocs_f}
ok(len(prop) >= 78 and all(d <= 40 and z >= alt_min for d, _, z in prop.values()), 'els %d llocs tenen una estació de %d m o més a prop (la que queda més lluny, a %.0f km)' % (len(prop), alt_min, max(prop.values())[0]),
   [(k, v) for k, v in prop.items() if v[0] > 40][:5])
abans = {'ca': 'estació més propera', 'es': 'estación más cercana', 'en': 'nearest station'}
dolents = []
for l in lp.IDIOMES:
    if lp.nf(alt_min, l) + '\u00a0m' not in lp.T[l]['b_fitxa_d']:
        dolents.append((l, lp.T[l]['b_fitxa_d']))
    for k, i, _ in llocs_f:
        s = html.unescape(open(os.path.join(ARREL, lp.pre(l) + k, i + '.html'), encoding='utf-8').read())
        if lp.T[l]['b_fitxa_d'] not in s or abans[l] in s:
            dolents.append((l, k, i))
ok(not dolents, 'cap fitxa promet «l\'estació més propera»: diu «una estació propera de %s m o més»' % lp.nf(alt_min, 'ca'), dolents[:5])

# La nota del vent, només al costat de la lectura d'Ulldeter: ni en falta cap ni surt amb una altra estació. Quina estació hi ha escrita canvia segons les lectures del dia
ok(not v6[lp.VENT_SOVINT]['vent'], 'Ulldeter no és un «punt ventat»: la nota és la suau')
dolents, amb_nota = [], 0
for l in lp.IDIOMES:
    for f in sorted(x for k in ('cims', 'estacions', 'refugis', 'rutes') for x in glob.glob(os.path.join(ARREL, lp.pre(l) + k, '*.html'))):
        s = open(f, encoding='utf-8').read()
        caixa = re.search(r'<div class="gx-m"( hidden)?>(.*?)</div>', s, re.S)
        mes = bool(caixa and not caixa[1] and 'gruix/ulldeter.html' in caixa[2])
        nota = re.search(r'<span class="gx-vent" data-codi="%s"( hidden)?>(.*?)</span>' % lp.VENT_SOVINT, s)
        amb_nota += bool(nota)
        if mes != bool(nota and not nota[1]) or nota and html.unescape(nota[2]) != lp.TGX[l]['vent']:
            dolents.append((os.path.relpath(f, ARREL), mes, nota and nota[0][:60]))
ok(not dolents and amb_nota, 'la nota del vent surt a totes les fitxes que ensenyen la lectura d\'Ulldeter i a cap més', dolents[:5] or amb_nota)
linia = re.search(r"var av = gx\.querySelector\('\.gx-vent'\);.*?\}(?=\s)", js)
prog = """const f = (codi, nota) => { const m = { codi }, e = nota ? { hidden: codi === '%s', dataset: { codi: '%s' } } : null, gx = { querySelector: () => e };
%s
return e && e.hidden; };
console.log(JSON.stringify([f('%s', 1), f('DG', 1), f('DG', 0)]));""" % (lp.VENT_SOVINT, lp.VENT_SOVINT, linia.group(0) if linia else '', lp.VENT_SOVINT)
fora = subprocess.run(['node', '-'], input=prog, capture_output=True, text=True)
ok(fora.stdout.strip() == '[false,true,null]', 'si les lectures d\'ara són d\'una altra estació, el navegador amaga la nota; si passen a ser d\'Ulldeter, l\'ensenya', fora.stdout + fora.stderr)
print('%d errors.' % len(mal))
sys.exit(1 if mal else 0)
