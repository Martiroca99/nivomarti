#!/usr/bin/env python3
"""Taula «Tots els paràmetres del mètode» de com-funciona.html, generada des del codi.

  python qualitat/parametres.py            escriu la taula entre <!-- parametres:inici --> i <!-- parametres:fi -->
  python qualitat/parametres.py --comprova surt amb error si els valors de la taula no coincideixen amb el codi

Els VALORS es llegeixen dels scripts i del JavaScript (no s'escriuen a mà), perquè el text del web i el
codi no puguin divergir mai. La justificació de cada paràmetre és la de l'auditoria de rigor
(desembre 2026) i les validacions de dades/validacio.json i dades/validacio_productes.json.
Després d'executar-lo, cal tornar a generar les traduccions: python scripts/idiomes.py
"""
import ast
import datetime
import html
import json
import math
import os
import re
import sys
from decimal import ROUND_HALF_UP, Decimal

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'scripts'))
import unitats  # noqa: E402

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAGINA = os.path.join(ARREL, 'com-funciona.html')
INICI, FI = '<!-- parametres:inici -->', '<!-- parametres:fi -->'


def font(f):
    with open(os.path.join(ARREL, f), encoding='utf-8') as fh:
        return fh.read()


def py(f, nom):
    """Valor d'una constant de nivell de mòdul d'un script Python (literal)."""
    arbre = ast.parse(font(f))
    for n in arbre.body:
        if isinstance(n, ast.Assign):
            for t in n.targets:
                if isinstance(t, ast.Name) and t.id == nom:
                    return ast.literal_eval(n.value)
                if isinstance(t, ast.Tuple) and nom in [e.id for e in t.elts if isinstance(e, ast.Name)]:
                    i = [e.id for e in t.elts].index(nom)
                    return ast.literal_eval(n.value)[i]
    raise KeyError('%s: %s' % (f, nom))


def js(f, nom):
    m = re.search(r'\b%s\s*=\s*(-?[0-9.]+)' % re.escape(nom), font(f))
    if not m:
        raise KeyError('%s: %s' % (f, nom))
    v = float(m.group(1))
    return int(v) if v.is_integer() else v


def n(x, d=None):
    """Número amb coma decimal (com la resta del web en català)."""
    if isinstance(x, float) and d is None:
        s = ('%.3f' % x).rstrip('0').rstrip('.')
    elif d is not None:
        s = '%.*f' % (d, x)
    else:
        s = str(x)
    ent, _, dec = s.partition('.')
    if len(ent.lstrip('-')) > 3:
        ent = ent[:-3] + '.' + ent[-3:]
    return ent + (',' + dec if dec else '')


def dades(f):
    try:
        with open(os.path.join(ARREL, 'dades', f), encoding='utf-8') as fh:
            return json.load(fh)
    except OSError:
        return {}


def encert(m):
    """% d'encert com l'escriu la pàgina Validació (validacio.js: el valor desat, i la meitat cap amunt; round() de Python la fa cap avall)."""
    return n(float((100 * Decimal(str(m['exactitud']))).quantize(Decimal('0.1'), ROUND_HALF_UP)))


BETA = '<a class="beta" href="com-funciona.html#estat-validacio" title="Estimació encara no validada. Mira l\'estat de validació de cada dada.">BETA</a>'
ESTATS = {'ok': '<span class="estat-ok">Validat</span>', 'propi': '<span class="estat-ok">Validació pròpia</span>',
          'pub': 'Publicat', 'oficial': 'Font oficial', 'externa': 'Font externa', 'conv': 'Convenció', 'triat': 'Valor triat, sense prova pròpia', 'glob': 'Dins la validació global', 'beta': BETA,
          'contrast': '<span class="estat-ok">Contrast propi</span>'}   # comparat amb les nostres pròpies imatges, no amb mesures independents


def llindars_viirs():
    with open(os.path.join(ARREL, 'qualitat', 'viirs', 'llindars.json'), encoding='utf-8') as fh:
        v = [math.ceil(x) for sat in json.load(fh)['llindars'].values() for mes in sat.values() for x in mes.values()]
    return n(min(v)), n(max(v))


def files():
    A = 'scripts/actualitza_neu.py'
    par = py(A, 'PAR')
    resc, ombra, prof = py(A, 'RESCAT_NEU'), py(A, 'NEU_OMBRA'), py(A, 'NEU_OMBRA_PROFUNDA')
    barr, clap = py(A, 'NEU_BARREJA'), py(A, 'CLAPES')
    val = dades('validacio.json')
    bosc = dades('bosc/index.json')['validacio']
    pe = dades('persistencia.json')['validacio']
    av = json.loads(font('qualitat/avisos/prova_neu_mesurada.json'))['zones']['reserva']
    s2 = (val.get('s2') or {}).get('global') or {}
    vp = dades('validacio_productes.json')
    ce = (vp.get('cota_estacions') or {})
    fi, r2b, ini = ce.get('fiable') or {}, ce.get('r2_baix') or {}, ce.get('inici_20') or {}
    fu = vp.get('fusio') or {}
    fm, fc = fu.get('metode') or {}, fu.get('creuada') or {}
    ri = vp.get('regla_isoterma') or {}
    cp = vp.get('cota_prevista') or {}
    er = vp.get('erhin') or {}
    # Alguns parts de la CHE surten amb dues dates seguides: les comparacions són més que les setmanes
    er_setmanes = len({datetime.date.fromisoformat(x['data']).isocalendar()[:2] for x in er.get('setmanes') or []})
    hab = (vp.get('habitual') or {}).get("Tota l'àrea") or {}
    so = vp.get('soroll_superficie') or {}
    ep = vp.get('episodis') or {}
    pc = dades('clima/resum.json')['periode_clima']   # temporades MODIS completes
    n_modis = pc[1] - pc[0] + 1
    # Prova de l'indicador de confiança (qualitat/proves/confianca.py): error de l'estimació sota núvols segons la part visible
    try:
        with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'proves', 'confianca.json'), encoding='utf-8') as fh:
            ev = json.load(fh).get('error_sota_nuvols_segons_visible') or {}
    except (OSError, ValueError):
        ev = {}
    ev_ok = all(k in ev and ev[k].get('n') for k in ('90-100', '70-90', '50-70', '0-50'))
    ev_mig = '%s a %s' % tuple(n(x) for x in sorted([ev['70-90']['mediana'], ev['50-70']['mediana']])) if ev_ok else ''
    glob = 'Inclòs a la validació global (%s %% d\'encert, kappa %s)' % (encert(s2), n(round(s2['kappa'], 2))) if s2 else 'Inclòs a la validació global'
    mg = val['modis']['global']
    kp = {k: n(v, 3) for k, v in val['millora']['kappa_prova'].items()}   # temporades de prova, amb la regla sencera i sense una part
    pr = val['millora']['prova']
    cl = {k: n(round(100 * v['amb_neu'] / v['n'])) for k, v in val['millora']['clapes'].items()}
    ndsi = par['ndsi']
    ndsi_just = ('Hall et al. (2002) i Gascoin et al. (2019) fan servir 0,4. Amb les parelles satèl·lit–estació, 0,4 i 0,5 '
                 'donen el mateix resultat (kappa %s a les temporades de prova)' % (kp['regla'] if kp['regla'] == kp['llindar_04'] else '%s i %s' % (kp['llindar_04'], kp['regla']))
                 if abs(ndsi - 0.4) > 1e-9 else 'Hall et al. (2002); Gascoin et al. (2019)')
    F = [
        # (grup, paràmetre, valor, fitxer, justificació, estat)
        ('Detecció de neu (Sentinel-2)', 'Índex de neu', 'NDSI = (B3 − B11) / (B3 + B11)', A, 'Dozier (1989); Hall et al. (1995)', 'pub'),
        ('Detecció de neu (Sentinel-2)', 'Llindar NDSI general', 'NDSI ≥ ' + n(ndsi), A, ndsi_just, 'propi' if abs(ndsi - 0.4) > 1e-9 else 'pub'),
        ('Detecció de neu (Sentinel-2)', 'Llindar NDSI al bosc', 'NDSI ≥ ' + n(par['ndsiBosc']), A, '0,4 és el llindar general de Gascoin et al. (2019). Klein et al. (1998) mostren que al bosc la neu es detecta pitjor i hi combinen l\'NDSI amb l\'NDVI, que aquí no es fa servir. Triat amb 2016–21 i comprovat amb 2021–27', 'propi'),
        ('Detecció de neu (Sentinel-2)', 'Reflectància mínima a l\'infraroig proper', 'B8 > ' + n(py(A, 'LLINDAR_NIR')), A, 'Hall et al. (2002): banda 2 de MODIS ≥ 11 %', 'pub'),
        ('Detecció de neu (Sentinel-2)', 'Neu barrejada amb roca', 'NDSI ≥ %s i B4 > %s' % (n(barr['ndsi']), n(barr['vermell'])), A, 'Passada 1 de Theia (Gascoin et al. 2019). Temporades de prova: kappa %s → %s' % (kp['sense_barreja'], kp['regla']), 'pub'),
        ('Detecció de neu (Sentinel-2)', 'Neu a l\'ombra', 'NDSI ≥ %s, B8 > %s, B3 > %s, fora de l\'aigua (JRC Global Surface Water)' % (n(ombra['ndsi']), n(ombra['nir']), n(ombra['verd'])), A, 'Temporades de prova: sense la regla, la kappa baixa de %s a %s' % (kp['regla'], kp['sense_ombra']), 'propi'),
        ('Detecció de neu (Sentinel-2)', 'Neu a l\'ombra profunda', 'NDSI ≥ %s, B11 ≤ %s, B3 ≥ %s, fora de l\'aigua' % (n(prof['ndsi']), n(prof['swir_max']), n(prof['verd'])), A, 'Triat amb 2016–21, comprovat amb 2021–27: kappa %s → %s%s' % (n(round(pr['abans']['kappa'], 2)), n(round(pr['despres']['kappa'], 2)), ', cap falsa alarma nova a les estacions' if pr['despres']['fp'] == pr['abans']['fp'] else ''), 'propi'),
        ('Detecció de neu (Sentinel-2)', 'Neu que el filtre de núvols marca com a núvol', 'NDSI ≥ %s, B3 > %s, B11 < %s' % (n(resc['ndsi']), n(resc['verd']), n(resc['swir_max'])), A, 'Els núvols d\'aigua són brillants a l\'infraroig d\'ona curta i la neu no (Dozier 1989); els de gel s\'hi poden confondre. Valors sense prova separada. ' + glob, 'glob'),
        ('Detecció de neu (Sentinel-2)', 'Núvols', 'Cloud Score+ < ' + n(par['nuvols']), A, 'Pasquarella et al. (2023); Google recomana de 0,50 a 0,65', 'pub'),
        ('Detecció de neu (Sentinel-2)', 'Bosc', 'ESA WorldCover 2021, classe 10', A, 'Zanaga et al. (2022)', 'oficial'),
        ('Detecció de neu (Sentinel-2)', 'Bosc dens (només un avís, no canvia cap xifra)', 'Recobriment arbori ≥ %s %%' % n(py('scripts/bosc.py', 'LLINDAR')), 'scripts/bosc.py',
         'Mapes de variables biofísiques de l\'arbrat 2016–2017 (ICGC i CREAF). On el terreny obert surt nevat, el bosc dens de la mateixa zona, altitud i orientació hi surt el %s %% de les vegades; '
         'amb un recobriment del 20 al 40 %%, el %s %%' % (n(bosc['bosc_dens']), n([t['pct_nevat'] for t in bosc['trams'] if t['de'] == 20][0])), 'contrast'),
        ('Detecció de neu (Sentinel-2)', 'Clapes de neu (només al mapa, no compten)', 'NDSI ≥ %s, B3 ≥ %s, B4 > %s' % (n(clap['ndsi']), n(clap['verd']), n(clap['vermell'])), A, 'A les estacions, el %s %% d\'aquests píxels tenen neu (%s casos), davant d\'un %s %% dels altres que surten sense neu' % (cl['clapes'], n(val['millora']['clapes']['clapes']['n']), cl['resta']), 'propi'),
        ('Detecció de neu (Sentinel-2)', 'Dia vàlid', '≥ %s %% de l\'àrea visible' % n(round(100 * py(A, 'MIN_VISIBLE'))), A,
         ('Amb menys de la meitat visible, el %% nevat d\'una zona s\'allunya %s punts (mediana, %s casos) de la interpolació entre dies clars, '
          'davant de %s punts amb un 50–90 %% visible i %s amb dies clars' % (n(ev['0-50']['mediana']), ev['0-50']['n'], ev_mig, n(ev['90-100']['mediana'])))
         if ev_ok else 'Cada xifra diu quina part de l\'àrea era visible', 'contrast' if ev_ok else 'triat'),
        ('Detecció de neu (Sentinel-2)', 'Superfície sota núvols', 'La part tapada de cada franja es comporta com la part vista, si es veu almenys la meitat de la zona', A,
         ('Amb un 50–90 %% de la zona visible, el %% nevat s\'allunya %s punts (mediana, %s casos) de la interpolació entre dies clars, '
          'com els dies clars (%s): la hipòtesi aguanta. Amb menys de la meitat visible, l\'estimació tendeix a sortir alta (auditoria del 21-XII-2026: +14 punts de mitjana amb el 50–90 %% tapat), perquè sota els núvols només es pot veure la neu molt brillant: aquells dies d\'una zona no entren a les mitjanes, al %% de l\'habitual ni als rànquings. La xifra la porta separada (km² vistos i estimats)' % (ev_mig, ev['70-90']['n'] + ev['50-70']['n'], n(ev['90-100']['mediana'])))
         if ev_ok else 'Hipòtesi sense prova pròpia: la xifra la porta separada (km² vistos i estimats)', 'contrast' if ev_ok else 'beta'),
        ('Detecció de neu (Sentinel-2)', 'Resolució del càlcul de les xifres', '%s m' % py(A, 'ESCALA'), A, 'El mapa es dibuixa a %s m' % py(A, 'MIDA_PIXEL_NEU'), 'conv'),
        ('Cota de neu', 'Cota de neu', 'Altitud on el % nevat val 50 %', A, 'Krajčí et al. (2014). Ajust logístic: 29 m de diferència mitjana amb el seu mètode en 195 dies', 'pub'),
        ('Cota de neu', 'Comparació amb les estacions', 'Estació per sobre de la cota = neu', 'qualitat/valida_productes.py',
         ('%s parelles: %s %% d\'encert; quan falla, l\'estació és a %s m de la cota (mediana)' % (n(fi['n']), n(fi['encert']), n(fi['mal_classificades_mediana_m']))) if fi else 'Pendent', 'propi'),
        ('Cota de neu', 'Franges que compten a l\'ajust', '≥ %s ha observades, franges de %s m' % (py(A, 'MIN_HA_AJUST'), py(A, 'PAS')), A, 'Convenció', 'conv'),
        ('Cota de neu', 'Qualitat mínima per donar la cota', '≥ %s %% nevat i R² ≥ %s' % (n(js('index.html', 'MIN_PCT_COTA')), n(js('index.html', 'MIN_R2_COTA'))), 'index.html',
         ('Prudència: amb una cota i menys del 2 %% nevat només hi ha %s parelles i %s (a %s m de la cota, davant de %s m de mediana amb més neu), massa poques per provar el llindar. El de l\'R² no s\'ha pogut provar: gairebé cap ajust amb R² < 0,7 no arriba a donar una cota. Amb les franges del 5 al 95 %% nevat, l\'R² medià és 0,99' % (r2b.get('n'), (lambda k: '1 error' if k == 1 else '%s errors' % n(k))(round(r2b.get('n', 0) * (100 - r2b.get('encert', 100)) / 100)), n(r2b.get('mal_classificades_mediana_m')), n(fi.get('mal_classificades_mediana_m')))) if r2b and fi else 'Valors triats', 'triat'),
        ('Cota de neu', 'Cota on comença la neu (quan no hi ha cota del 50 %)', 'Primera franja amb ≥ %s %% nevat' % js('index.html', 'LLINDAR_INICI'), 'index.html',
         ('%s parelles: %s %% d\'encert a les estacions' % (n(ini['n']), n(ini['encert']))) if ini else 'Valor triat', 'propi'),
        ('Cota de neu', 'Orientacions', 'N, E, S, O de 90°; pla si el pendent < %s°' % py(A, 'PENDENT_PLA'), A, 'Convenció habitual', 'conv'),
        ('% de l\'habitual', 'Dies entre imatges clares', 'Recta dia a dia entre dues imatges clares separades %s dies o menys; més enllà, la data queda sense valor. Sense zero forçat l\'1 de novembre' % js('serie-s2.js', 'MAX_FORAT'), 'serie-s2.js',
         'Més enllà, una recta entre dues imatges pot amagar una nevada o una fusió', 'conv'),
        ('% de l\'habitual', 'Franges dels gràfics', 'Sentinel-2: mitjana, mínim i màxim (amb 3 temporades o més) i franja P25–P75 (amb 5 o més). MODIS: mitjana i franja P10–P90', 'index.html',
         'Amb 9 temporades, el P10 i el P90 són pràcticament el mínim i el màxim; amb les %d de MODIS sí que tenen sentit' % n_modis, 'conv'),
        ('% de l\'habitual', 'Referència', 'Mitjana de les altres temporades Sentinel-2 (des del 2017) a la mateixa data. En calen %s o més amb valor; si la mitjana és de menys de %s km², no es dona cap %%' % (py('scripts/serie_s2.py', 'MIN_TEMPORADES'), py('scripts/serie_s2.py', 'MIN_MITJANA')), 'scripts/serie_s2.py', '9 temporades com a molt: és l\'habitual dels últims anys, no una normal climàtica de 30 anys', 'conv'),
        ('% de l\'habitual', 'Posició entre temporades', 'Lloc de la temporada, de més a menys neu, entre les que tenen valor el mateix dia. Calen %s altres temporades o més, veure almenys la meitat de la zona i que la mitjana d\'aquell dia sigui del 5 %% de la zona o més' % py('scripts/serie_s2.py', 'MIN_POSICIO'), 'serie-s2.js',
         'Amb menys temporades, un lloc diu molt poc. Són les mateixes sèries i la mateixa data que el % de l\'habitual', 'conv'),
        ('% de l\'habitual', '«Dins del que és habitual»', 'Dins el terç central de les altres temporades a la mateixa data, eixamplat fins al 100 % si la mitjana en queda fora (85–115 % si n\'hi ha menys de 5)', 'scripts/serie_s2.py',
         'Com els butlletins climàtics, que classifiquen per terços o percentils dels anys de referència i no per un % fix' + ((': aquí els terços cauen, de mediana, al %s %% i al %s %%' % (hab.get('tercil_baix_pct'), hab.get('tercil_alt_pct'))) if hab else ''), 'conv'),
        ('% de l\'habitual', '«Molt per sota / molt per sobre»', 'Fora del terç central i, a més, el 50 % o menys o el 150 % o més de la mitjana', 'scripts/serie_s2.py',
         ('La temporada més pobra i la més rica a la mateixa data queden, de mediana, al %s %% i al %s %%. Quan les temporades són molt desiguals, un 150 %% encara pot ser dins del terç central, i llavors és normal' % (hab.get('minim_pct'), hab.get('maxim_pct'))) if hab else 'Valors triats', 'contrast'),
        ('Crònica setmanal', '«Setmana estable»', 'Canvi < %s km²' % py('scripts/cronica.py', 'CANVI'), 'scripts/cronica.py',
         ('Entre imatges seguides sense nevada ni fusió, la superfície varia %s km² de mediana i %s km² al percentil 80 (%s parelles): un canvi més petit pot ser soroll' % (so.get('mediana_km2'), so.get('p80_km2'), so.get('n'))) if so else '', 'contrast'),
        ('Evolució de la temporada', 'Nevades i fusions marcades al gràfic de superfície',
         'Canvi entre imatges seguides (≤ %s %% sense dades) ≥ percentil 90 del soroll de la zona, i ERA5-Land ≥ %s mm de neu caiguda (nevada) o de fusió algun dia' % (js('index.html', 'EPISODI_MAX_NUVOLS'), n(js('index.html', 'EPISODI_ERA5_MM'))), 'index.html',
         ('Soroll de cada zona mesurat entre imatges sense nevada ni fusió. Amb les estacions XEMA de la zona (≥ %s m): el %s %% dels intervals marcats com a nevada tenen ≥ %s cm de neu nova (%s %% dels no marcats) i el %s %% dels de fusió perden ≥ %s cm (%s %% dels no marcats)' % (
             n(ep['alt_min']), ep['nevades']['amb_neu_nova_pct'], ep['gruix_cm'], ep['sense_marca']['amb_neu_nova_pct'],
             ep['fusions']['amb_baixada_pct'], ep['gruix_cm'], ep['sense_marca']['amb_baixada_pct'])) if ep else 'Sense validar', 'beta'),
        ('Clima (MODIS, ERA5-Land, estacions)', 'Neu MODIS', 'NDSI_Snow_Cover ≥ %s' % py('scripts/clima_neu.py', 'NDSI_MODIS'), 'scripts/clima_neu.py', 'Hall et al. (2002). Comparat amb les estacions: %s %% d\'encert, kappa %s' % (encert(mg), n(round(mg['kappa'], 2))), 'propi'),
        ('Clima (MODIS, ERA5-Land, estacions)', 'Neu als hiverns des del 2024-25 (VIIRS)', 'NDSI Snow Cover ≥ %s–%s %%, segons la zona i el mes' % llindars_viirs(), 'scripts/clima_viirs.py',
         'Ajust nostre perquè doni la mateixa superfície que MODIS del 2017-18 al 2021-22. Comparat amb Sentinel-2, millora al novembre i al desembre i queda gairebé igual al gener i al febrer', 'contrast'),
        ('Clima (MODIS, ERA5-Land, estacions)', 'Dia MODIS vàlid', '≥ %s %% sense núvols' % n(round(100 * py('scripts/clima_neu.py', 'MIN_CLAR'))), 'scripts/clima_neu.py', 'Comparat amb Sentinel-2 el mateix dia, l\'error quadràtic mitjà és de 6,3 punts els dies que ho compleixen (194) i de 16,4 els que no (30)', 'contrast'),
        ('Clima (MODIS, ERA5-Land, estacions)', 'Albedo de la neu', 'Només píxels amb NDSI ≥ %s' % n(py('scripts/clima_neu.py', 'NDSI_ALBEDO') / 100), 'scripts/clima_neu.py', 'Filtre nostre per treure bosc i clapes, sense prova separada', 'beta'),
        ('Clima (MODIS, ERA5-Land, estacions)', 'Isoterma de 0 °C', 'Recta temperatura–altitud, %s estacions XEMA fixes ≥ %s m, des del 2002-03' % (len(py('scripts/clima_neu.py', 'XEMA_FIXES')), n(py('scripts/clima_neu.py', 'XEMA_ALT_MIN'))), 'scripts/clima_neu.py', 'Gradient lineal, mètode estàndard. Sempre les mateixes estacions, perquè els canvis de la xarxa no alterin la sèrie. Correlació de 0,96 amb la isoterma d\'hivern d\'ERA5 (Hersbach et al., 2020). Sense comparar amb sondejos', 'pub'),
        ('Clima (MODIS, ERA5-Land, estacions)', 'Neu a l\'ombra amb Landsat', 'NDSI ≥ %s' % n(py('qualitat/landsat/passades.py', 'OMBRA_NDSI')), 'qualitat/landsat/passades.py', 'Ajust nostre: la diferència amb Sentinel-2 el mateix dia baixa de 1,6 a 0,6 punts (16 dies); en 8 dies que no es van fer servir per triar-lo, de 1,8 a 0,9', 'beta'),
        ('Clima (MODIS, ERA5-Land, estacions)', 'Aigua a la neu, neu caiguda i fosa', 'ERA5-Land, cel·les de 9 km', 'scripts/clima_neu.py', 'Muñoz-Sabater et al. (2021). Es queda curt a la muntanya: només per comparar anys', 'externa'),
        ('Quan es fondrà la neu', 'Data de fusió d\'una franja', 'Quan baixa del %s %% nevat a la primavera' % py('scripts/fusio.py', 'LLINDAR'), 'scripts/fusio.py',
         ('A les estacions XEMA la neu dura més: %s dies de mediana (%s casos). Validació creuada: error mitjà de %s dies; només el %s %% de les dates cau dins la franja que es mostra' % (n(abs(fm.get('mediana', 0))), fm.get('n'), n(round(fc.get('eam', 0))), fc.get('dins_p20_p80'))) if fm and fc else 'Pendent', 'beta'),
        ('Quan es fondrà la neu', 'Avançada o endarrerida aquesta temporada', 'Es dona si r ≥ %s' % n(py('scripts/fusio.py', 'R_MIN')), 'scripts/fusio.py', 'r és la correlació, en les temporades des del 2000, entre l\'aigua a la neu d\'ERA5-Land el mateix dia i la data en què MODIS deixa de veure neu. Valor triat', 'beta'),
        ('Avisos al mòbil', 'Avís de neu nova al teu racó (estacions)',
         'El gruix puja %s cm o més en 24 hores a una estació de la zona, amb %s °C o menys, sense cap salt de més de %s cm entre dues lectures, i a una altra estació a menys de %s km també puja %s cm o més. Un avís cada %s hores com a molt, si no és que el gruix puja %s cm més' % tuple(
             py('scripts/neu_mesurada.py', x) for x in ('MIN_CM', 'T_MAX', 'SALT', 'VEINA_KM', 'VEINA_CM', 'ESPERA', 'MES_CM')), 'scripts/neu_mesurada.py',
         'Provat amb %s hiverns que no es van fer servir per triar-lo: de %s avisos, %s els confirma la precipitació mesurada o ERA5-Land, %s són dubtosos i %s, falsos. De %s nevades de %s cm o més, comptades zona per zona, %s es queden sense avís' % (
             av['hiverns'], n(av['avisos']), n(av['bons']), av['dubtosos'], av['falsos'], n(av['nevades']), py('scripts/neu_mesurada.py', 'MIN_CM'), av['perdudes']), 'contrast'),
        ('Avisos al mòbil', 'Avís de neu nova al teu racó (Sentinel-2)',
         'Canvi entre imatges seguides (≤ %s %% sense dades) ≥ percentil 90 del soroll de la zona, i el model Open-Meteo (hores ja passades, no previsió) ≥ %s cm de neu a %s m algun dia de l\'interval' % (py('scripts/avisos.py', 'S2_MAX_NUVOLS'), n(py('scripts/avisos.py', 'S2_NEU_CM')), n(py('scripts/avisos.py', 'ALT'))), 'scripts/avisos.py',
         'La regla de les nevades del gràfic de superfície, amb Open-Meteo en lloc d\'ERA5-Land (que arriba amb una setmana de retard). Sense validar a part', 'beta'),
        ('Avisos al mòbil', 'Avís d\'allaus', 'Perill ≥ %s (marcat)' % py('scripts/avisos.py', 'GRAU_MIN'), 'scripts/avisos.py', 'Escala europea de perill d\'allaus (EAWS), butlletí de l\'ICGC', 'oficial'),
        ('A la muntanya', 'Terreny d\'allaus (planificador, rutes i fitxa de cada punt)', 'Pendent ≥ 30° amb relleu de 30 m', 'ruta.js', 'Cal un pendent d\'uns 30° perquè surti una allau de placa (Schweizer et al. 2021). Un relleu de 30 m suavitza els pendents. No és una valoració del perill: mana el BPA i el Geoíndex d\'allaus de l\'ICGC', 'pub'),
        ('A la muntanya', 'Neu habitual a cada punt i «On falta la neu» (calendari per píxel)', 'Fotogrames setmanals del timelapse (Sentinel-2, mateixa regla de neu que el mapa), 9 temporades completes des del 2017; forats de núvol ≤ 2 setmanes omplerts; mediana si hi ha ≥ 5 temporades vistes', 'scripts/neu_punt.py', 'Setmanes amb neu al píxel vs setmanes amb ≥ 5 cm de gruix a 16 estacions XEMA (86 temporades-estació): el satèl·lit en compta 2,6 setmanes més de mitjana, error absolut mitjà de 5,1 setmanes, r = 0,62. A Boí, Bonaigua, Certascan i Lac Redon, la diferència mitjana no arriba a 2 setmanes; a Ulldeter i Núria, el satèl·lit en compta 11 més que l\'estació, segurament perquè l\'estació no representa el píxel (vent, terreny del voltant)', 'beta'),
        ('A la muntanya', 'Dies seguits amb neu', 'Tirada més llarga de setmanes amb neu; no la talla una sola setmana sense neu ni un forat de núvol de %s setmanes o menys. Franges de %s m, sense bosc dens' % (py('scripts/neu_punt.py', 'FORAT_MAX'), py('scripts/persistencia.py', 'PAS')), 'scripts/persistencia.py',
         'A les estacions XEMA, quan el satèl·lit veu una sola setmana sense neu entre dues amb neu, el 52 %% de les vegades n\'hi havia (29 de 56 casos). Contra %s hiverns-estació: el satèl·lit en compta %s més de mitjana, error mitjà de %s dies i r = %s' % (pe['n'], '1 dia' if n(pe['biaix_dies']) == '1' else '%s dies' % n(pe['biaix_dies']), n(pe['mae_dies']), n(pe['r'])), 'beta'),
        ('A la muntanya', 'Parcs naturals: temporada «semblant»', 'Diferència ≤ %s %% de la mitjana del parc o ≤ %s km²' % (n(round(100 * py('scripts/parcs.py', 'SEMBLANT'))), n(py('scripts/parcs.py', 'SEMBLANT_KM2'))), 'scripts/parcs.py', 'Valor triat, més gran que l\'error de la graella de ~72 m dels mapes setmanals (un 3 % en 20 mapes de prova)', 'triat'),
        ('Aigua a la neu (hidrologia)', 'Densitat de la neu', 'Model alpí', 'hidrologia/swe_alta.py', 'Sturm et al. (2010)', 'pub'),
        ('Aigua a la neu (hidrologia)', 'Gruix fora de les estacions', 'Factor de cota amb estacions ≥ %s m' % n(py('hidrologia/swe_alta.py', 'ALT_REF')), 'hidrologia/swe_alta.py', 'Ajust nostre sense habilitat espacial demostrada' + ('. Contra la CHE (ERHIN, %s comparacions en %s setmanes) segueix l\'evolució (r = %s); en conques diferents, dona el %s %% del seu volum total i el %s %% per km² (medianes)' % (er['n'], er_setmanes, n(er['r']), round(100 * er['mediana_ratio']), round(100 * er['mediana_ratio_per_km2'])) if er.get('n') else '') + '. Per això només se\'n dona l\'ordre de magnitud', 'beta'),
    ]
    return F


def taula(F):
    out = ['<details class="parametres plec mf" id="parametres"><summary><h3>Tots els paràmetres del mètode, un per un</h3> <span>El valor de cada llindar, d\'on surt i si l\'hem comprovat.</span></summary>',
           '  <p class="peu">Taula generada automàticament a partir del codi del web (qualitat/parametres.py): els valors són exactament els que es fan servir. «Validació pròpia» vol dir comparat per nosaltres amb mesures independents (estacions XEMA); «Contrast propi», comparat amb les nostres mateixes imatges o amb altres dades que no mesuren la neu a terra.</p>',
           '  <div class="taula-wrap"><table class="taula taula-estat taula-par">',
           '    <thead><tr><th style="width:17%">Paràmetre</th><th style="width:24%">Valor</th><th style="width:44%">Justificació</th><th>Estat</th></tr></thead>',
           '    <tbody>']
    grup = None
    for g, p, v, f, j, e in F:
        if g != grup:
            out.append('      <tr class="grup"><th colspan="4">%s</th></tr>' % html.escape(g, quote=False))
            grup = g
        out.append('      <tr><td class="ajusta">%s</td><td class="ajusta">%s</td><td class="ajusta">%s</td><td class="ajusta">%s</td></tr>'
                   % (html.escape(p, quote=False), html.escape(v, quote=False), html.escape(j, quote=False), ESTATS[e]))
    out += ['    </tbody></table></div>', '</details>']
    return '\n'.join(out)


def main():
    pag = font('com-funciona.html')
    if INICI not in pag:
        sys.exit('No trobo %s a com-funciona.html' % INICI)
    nou = unitats.html(taula(files()))   # el nombre i la unitat, junts (com a tot el web)
    a, resta = pag.split(INICI, 1)
    _, b = resta.split(FI, 1)
    actual = resta.split(FI, 1)[0].strip()
    if '--comprova' in sys.argv:
        # Només els valors (columnes Paràmetre i Valor) han de ser idèntics al codi: les xifres de la
        # justificació venen de les validacions, que es recalculen cada mes, i es posen al dia quan es regenera.
        fila = re.compile(r'<tr><td class="ajusta">(.*?)</td><td class="ajusta">(.*?)</td>')
        if fila.findall(actual) != fila.findall(nou):
            print('La taula de paràmetres de com-funciona.html no coincideix amb el codi: executa python qualitat/parametres.py')
            sys.exit(1)
        print('Taula de paràmetres al dia.')
        return
    with open(PAGINA, 'w', encoding='utf-8') as fh:
        fh.write(a + INICI + '\n' + nou + '\n' + FI + b)
    print('Taula de paràmetres escrita (%d files).' % len(files()))


if __name__ == '__main__':
    main()
