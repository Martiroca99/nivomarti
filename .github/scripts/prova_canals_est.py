"""Els canals (Instagram, X, avisos, targetes, CSV) amb zones que ja tenen una imatge més nova que la de tota l'àrea (el bloc «est»).

Cada zona, cim i ruta ha de sortir amb la seva última imatge i la data d'aquesta; un total, sempre amb la seva data i la frase de
scripts/nota_est.py. Sense «est» tot ha de ser com sempre. Les dades de l'est són inventades: la prova val qualsevol dia.

  python3 .github/scripts/prova_canals_est.py
"""
import datetime as dt
import json
import os
import sys
import types

ARREL = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path[:0] = [os.path.join(ARREL, 'xarxes'), os.path.join(ARREL, 'scripts'), os.path.join(ARREL, 'xarxes', 'hf')]
import instagram as I  # noqa: E402
import instagram_reels as RR  # noqa: E402
import avisos as AV  # noqa: E402
import dades_csv as CSV  # noqa: E402
import nota_est  # noqa: E402
import records  # noqa: E402
import serie_s2  # noqa: E402
import targeta  # noqa: E402
import tuit  # noqa: E402
import x_dia as X  # noqa: E402

errors = []
EST = ['Perafita - Puigpedrós', 'Vessant Nord del Cadí - Moixeró', 'Ter - Freser', 'Prepirineu']
J0 = I.J
IMG = J0('dades/avui.json')['data']
mes = lambda iso, n: (dt.date.fromisoformat(iso) + dt.timedelta(days=n)).isoformat()  # noqa: E731
NOVA = mes(IMG, 9)
DIA = mes(IMG, 12)


def mira(nom, bo, detall=''):
    print(('ok    ' if bo else 'ERROR ') + nom + ('' if bo else ': %r' % (detall,)))
    if not bo:
        errors.append(nom)


def amb(zones):
    """I.J amb un «est» inventat (el 42,4 % i 77 km² a cada zona; 91 % als cims i a les rutes) només a les zones que es demanen."""
    def j(cami):
        d = J0(cami)
        if cami not in ('dades/avui.json', 'dades/llocs.json', 'dades/actual.json') or not isinstance(d, dict):
            return d
        d.pop('est', None)
        if not zones:
            return d
        if cami == 'dades/llocs.json':
            d['est'] = {'data': NOVA, **{g: {k: {'pct': 91, 'data': NOVA} for k, v in d[g].items() if v.get('zona') in zones} for g in ('cims', 'estacions', 'refugis')},
                        'rutes': {'puigmal-nuria': {'pct': 91, 'data': NOVA}} if 'Ter - Freser' in zones else {}}
        else:
            z = {'pct_nevat': 42.4, 'cota': 1950, 'visible': 99}
            z.update({'km2': 77, 'posicio': {'lloc': 5, 'de': 8}} if cami.endswith('avui.json') else {'neu_est_ha': 7700, 'pct_sense_dades': 1})
            d['est'] = {'data': NOVA, 'zones': {n: dict(d['zones'][n], **z) for n in zones}}
        return d
    return j


def dades(zones):
    I.J = amb(zones)
    return I.Dades(DIA)


# ------------------------------------------------ Instagram: les dades
sense, una, quatre = (dades(z) for z in ([], ['Ter - Freser'], EST))
mira('sense «est», les zones són les de sempre', sense.ultima == sense.z and not sense.est and not sense.nota and {sense.dia_zona(z) for z in I.CURT} == {IMG})
mira('sense «est», cap lloc amb una altra data', {v['data'] for g in ('cims', 'estacions', 'refugis', 'rutes') for v in sense.llocs[g].values()} == {IMG})
for nom, D, zs in (('una zona', una, ['Ter - Freser']), ('quatre zones', quatre, EST)):
    mira(nom + ': cada zona, a la seva última imatge', all((D.ultima[z]['km2'] == 77) == (z in zs) and D.dia_zona(z) == (NOVA if z in zs else IMG) for z in I.CURT))
    mira(nom + ': cada cim, a la seva última imatge', all((c['data'] == NOVA and c['pct'] == 91) if c['zona'] in zs else c['data'] == IMG for c in D.llocs['cims'].values()))
    mira(nom + ': el total no canvia', D.z[I.TOT] == sense.z[I.TOT] and D.img == IMG)
    mira(nom + ': la nota diu la data', nota_est.del_dia(NOVA, 'ca') in D.nota, D.nota)
    mira(nom + ': no es comparen zones de dates diferents', I.zones_frase(D) == '' and 'zones' not in str(RR.reels_del_dia(D)[1:]), RR.reels_del_dia(D))
    mira(nom + ': el text de la neu porta la nota', D.nota in I.text_neu(D))
mira('sense «est», el text de la neu no en porta', "zones de l'est" not in I.text_neu(sense))
una_data, dues = ({'data': IMG}, {'data': IMG}), ({'data': IMG}, {'data': NOVA})
mira('peu d\'una llista amb una sola data', I.peu_dates(una_data, 'cim') == 'Imatge Sentinel-2 ' + nota_est.del_dia(IMG, 'ca'), I.peu_dates(una_data, 'cim'))
mira('peu d\'una llista amb dues dates', I.peu_dates(dues, 'cim').startswith('Cada cim, a la seva') and I.dllarga(NOVA, False) in I.peu_dates(dues, 'cim'), I.peu_dates(dues, 'cim'))
c = quatre.llocs['cims']['puigmal']
mira('el cim del dia porta la seva data', I.dllarga(NOVA, False) in I.text_cim(quatre, c, '') and I.dllarga(IMG, False) not in I.text_cim(quatre, c, ''), I.text_cim(quatre, c, ''))
if os.path.exists(os.path.join(ARREL, 'dades', 'est', 'mapa_neu_capa_blanc.webp')):
    mira('la foto d\'una zona amb imatge nova no és la de l\'altra data', quatre.rgb_zona('Ter - Freser') is not quatre.rgb() and quatre.rgb_zona(next(iter(I.CURT))) is quatre.rgb())

# ------------------------------------------------ X: cada piulada, amb la data de la imatge d'on surten les xifres
X.vella = lambda D: False
hist_z = lambda D: {p.clau: p.text for p in X.franja_zona(D)}  # noqa: E731
for nom, D, zs in (('sense «est»', sense, []), ('una zona', una, ['Ter - Freser']), ('quatre zones', quatre, EST)):
    T, dolents = hist_z(D), []
    for z in I.CURT:
        for clau, t in T.items():
            if clau.startswith('zona-extensio-') and clau.endswith(I.CURT[z]):
                bo, dolent = (NOVA, IMG) if z in zs else (IMG, NOVA)
                if I.dllarga(bo, False) not in t or I.dllarga(dolent, False) in t or ('42' in t and '77 km²' in t) != (z in zs):
                    dolents.append(t)
    mira('X, %s: extensió de cada zona' % nom, not dolents and (not zs or any(k.startswith('zona-extensio-') for k in T)), dolents or list(T))
    mira('X, %s: el mapa de totes les zones, només si són del mateix dia' % nom, not zs or 'zona-altitud-tot' not in T)
    dolents = [p.text for p in X.franja_lloc(D) if I.dllarga(IMG, False) in p.text and I.dllarga(NOVA, False) in p.text]
    mira('X, %s: cap lloc amb dues dates' % nom, not dolents, dolents)

# ------------------------------------------------ el reel del dia (xarxes/hf)
try:
    import automatic
    import historia
except ImportError as e:
    print('Reel del dia sense provar (falta %s)' % e.name)
else:
    hist = {DIA: {'clau': 'c', 'imatge': IMG, 'est': None, 'fet': DIA}}
    ara = dt.datetime.fromisoformat(DIA + 'T06:00:00')
    mira('el reel fet abans de la imatge de l\'est es torna a fer', automatic.val(hist, mes(DIA, 1), ara, IMG, NOVA) is False and
         automatic.val({mes(DIA, 1): hist[DIA]}, mes(DIA, 1), ara, IMG, NOVA) is False and automatic.val({mes(DIA, 1): hist[DIA]}, mes(DIA, 1), ara, IMG, None) is True)
    text = lambda t, h=6: automatic.val({mes(DIA, 1): dict(hist[DIA], text=t)}, mes(DIA, 1), dt.datetime.fromisoformat('%sT%02d:00:00' % (DIA, h)), IMG, None)   # noqa: E731
    mira('el reel amb una altitud impossible es torna a fer', text('Sasseuva (22.260 m), 50 cm') is False and text('Sasseuva (2.226 m), 50 cm') is True)
    mira('amb zones més noves, la imatge vella no explica com va l\'hivern', historia.prou_vist(types.SimpleNamespace(D=quatre, dia=DIA, fi=DIA)) is False)

# ------------------------------------------------ rècord, targeta i piulada de la imatge
r = records.F
mira('el rècord diu de quin dia és, dins la frase', all(r[l][k].startswith('{e}') for l in r for k in ('s2_max', 's2_min')) and records.el_dia('2026-12-15', 'ca') == 'El 15 de desembre'
     and records.el_dia('2026-12-11', 'ca') == "L'11 de desembre" and records.el_dia('2026-12-15', 'en') == 'On 15 December')
act = amb(EST)('dades/actual.json')
textos = []
original = targeta.escriu
targeta.escriu = lambda dr, reg, xy, text, *a, **k: (textos.append(text), original(dr, reg, xy, text, *a, **k))[1]
fons = targeta.fons_del_dia(act)
for a, bo in ((act, True), (amb([])('dades/actual.json'), False)):
    for l in ('ca', 'es', 'en'):
        textos.clear()
        targeta.pinta(l, a, 14, None, fons)
        mira('targeta %s %s «est»' % (l, 'amb' if bo else 'sense'), (nota_est.curta(NOVA, l) in ' '.join(textos)) == bo, textos)
targeta.escriu = original
obre = tuit.llegeix
for zones in ([], EST):
    tuit.llegeix = lambda *cami: amb(zones)('dades/actual.json') if cami[-1] == 'actual.json' else obre(*cami)
    t = tuit.tuit_imatge(dt.date.fromisoformat(DIA))['text']
    mira('la piulada de la imatge, amb %d zones més noves' % len(zones), (nota_est.curta(NOVA, 'ca').replace('\u00a0', ' ') in t) == bool(zones) and tuit.longitud(t) <= 280, t)

# ------------------------------------------------ avui.json: cada zona amb la seva data (a les altres regions poden ser diferents)
Z = {'neu_est_ha': 1000, 'pct_nevat': 10.0, 'cota': 2000, 'pct_sense_dades': 0}
bloc = serie_s2.avui_est({'data': IMG, 'est': {'data': NOVA, 'zones': {'A': dict(Z, data=NOVA), 'B': dict(Z, data=mes(NOVA, -2))}}}, [{'data': IMG, 'zones': {'A': Z, 'B': Z}}])
mira('avui.json: la data de cada zona', bloc['zones']['A'].get('data') == NOVA and bloc['zones']['B'].get('data') == mes(NOVA, -2), bloc)
bloc = serie_s2.avui_est({'data': IMG, 'est': {'data': NOVA, 'zones': {'A': Z}}}, [{'data': IMG, 'zones': {'A': Z}}])
mira('avui.json: si la data és la del bloc, com sempre', bloc['data'] == NOVA and 'data' not in bloc['zones']['A'], bloc)

# ------------------------------------------------ avisos: cap allau en estrenar-se, un per nevada
AVUI = dt.date(2026, 12, 28)


class Dia(dt.date):
    @classmethod
    def today(cls):
        return cls(AVUI.year, AVUI.month, AVUI.day)


AV.dt = types.SimpleNamespace(date=Dia, datetime=dt.datetime, timedelta=dt.timedelta, timezone=dt.timezone)
AV.ha_nevat = lambda estat, ara=None: []
ZT = 'Ter - Freser'
neu = lambda ha: {'neu_est_ha': ha, 'pct_nevat': ha / 434, 'pct_sense_dades': 0}  # noqa: E731
N = [{'zona': z, 'dies': {'2026-12-%02d' % d: 5 for d in range(1, 32)}} for z in AV.ZONES]


def passa(estat, dies, est=None):
    """Una execució dels avisos amb aquestes imatges: les claus del que s'enviaria."""
    fitxers = {'serie.json': {'dies': [{'data': d, 'visible': 100, 'zones': {ZT: z}} for d, z in dies]},
               'actual.json': dict({'data': dies[-1][0], 'zones': {ZT: dies[-1][1]}}, **({'est': {'data': est[0], 'zones': {ZT: est[1]}}} if est else {})),
               'validacio_productes.json': {'soroll_superficie': {'zones': {ZT: {'p90_km2': 5}}}}}
    AV.llegeix_json = lambda *cami: json.loads(json.dumps(fitxers[cami[-1]]))
    out = AV.racons(estat, N)
    estat['enviats'] += [a['clau'] for a in out]
    return out


VELLES = [('2026-12-05', neu(1000)), ('2026-12-15', neu(1500))]
estat = {'enviats': [], 'raco_s2': {ZT: '2026-12-15'}}
a = passa(estat, VELLES, ('2026-12-24', neu(9000)))
mira('en estrenar-se, la imatge parcial que ja hi havia no s\'avisa', a == [] and estat['raco_s2'][ZT] == '2026-12-24', a)
mira('i no s\'avisa tampoc la segona vegada', passa(estat, VELLES, ('2026-12-24', neu(9000))) == [])
a = passa(estat, VELLES, ('2026-12-27', neu(12000)))
mira('una imatge parcial nova amb neu nova s\'avisa un cop, amb les dates bones', len(a) == 1 and '24' in a[0]['text']['ca'] and '27' in a[0]['text']['ca'] and '30 km²' in a[0]['titol']['ca'] + a[0]['text']['ca'], a)
mira('i no es repeteix', passa(estat, VELLES, ('2026-12-27', neu(12000))) == [])
a = passa(estat, VELLES + [('2026-12-28', neu(12100))])
mira('quan arriba la de tota l\'àrea, la mateixa nevada no torna a sortir', a == [], a)
estat = {'enviats': [], 'raco_s2': {ZT: '2026-12-15'}}
passa(estat, VELLES)
a = passa(estat, VELLES + [('2026-12-26', neu(9000))])
mira('sense «est», els avisos són els de sempre', len(a) == 1 and '15' in a[0]['text']['ca'] and '26' in a[0]['text']['ca'], a)

# ------------------------------------------------ CSV: la sèrie no es barreja, però ho diu; als parcs, una fila amb la data de l'est
obre = CSV.llegeix
PARCS = [{'id': 'p', 'nom': 'Parc', 'km2_ambit': 10, 'neu_km2': 1.0, 'pct_nevat': 10.0, 'est': {'data': NOVA, 'neu_km2': 4.0, 'pct_nevat': 40.0}}]
if os.path.exists(os.path.join(ARREL, 'dades', 'parcs.json')):
    PJ = obre('parcs.json')
    PARCS = [dict({k: v for k, v in p.items() if k != 'est'}, **({'est': PARCS[0]['est']} if i == 0 else {})) for i, p in enumerate(PJ['parcs'])]
for zones in ([], ['Ter - Freser'], EST):
    CSV.llegeix = lambda rel: amb(zones)('dades/actual.json') if rel == 'actual.json' else dict(PJ, parcs=PARCS) if rel == 'parcs.json' else obre(rel)
    t = CSV.sentinel2(None)['neu_sentinel2_zones.csv']
    cap = '\n'.join(x for x in t['ca'].splitlines() if x.startswith('#'))
    files = [x for x in t['ca'].splitlines() if x.startswith(NOVA)]
    mira('CSV de zones amb %d zones més noves: nota a la capçalera i cap fila barrejada' % len(zones), (NOVA in cap) == bool(zones) and cap.count(NOVA) == len(zones) and not files, cap[-300:])
t = CSV.parcs('x')['neu_parcs_naturals.csv']['ca'].splitlines()
mira('CSV de parcs: una fila amb la data de l\'est', len([x for x in t if x.startswith(NOVA + ',imatge')]) == 1 and len([x for x in t if x.startswith(PJ['data'] + ',imatge')]) == len(PARCS))

print('\n%s' % ('Tot bé' if not errors else '%d errors' % len(errors)))
sys.exit(1 if errors else 0)
