#!/usr/bin/env python3
"""Dades velles, errors de càrrega i textos: el que ha de veure la gent quan alguna cosa no és com sempre.

Amb el rellotge canviat i fitxers que fallen a propòsit, comprova que:
  - una dada de més de 10 dies (o de fora de temporada) ho diu a la portada, les fitxes, Clima, Hidrologia, el giny i el panell,
    i una de recent no;
  - Clima i el giny diuen clarament que no han pogut carregar les dades (i el giny ensenya l'última desada, amb la data);
  - una zona amb més de la meitat tapada no es compara amb altres dies, i llavors no es diu quina zona és la més nevada;
  - no surt mai «0 %» on hi ha neu, ni codis d'error, ni «la més seca»;
  - si els núvols tapaven tot l'entorn d'un lloc, la fitxa i la finestreta del mapa diuen que no se sap, i no «0 % de neu»;
  - una passada d'avui ja descartada per núvols no s'anuncia com a «propera imatge possible»;
  - amb entre el 50 i el 70 % visible, la confiança no és alta (portada, giny i panell);
  - el rècord de la pàgina de la crònica només hi surt si és de la mateixa imatge que la crònica;
  - sense la foto de fons de l'ICGC, el mapa ho diu i el que no és neu no es veu blanc;
  - a la portada, la dada que no arriba (sèrie, gràfics, resposta.js, mapes setmanals, neu, estacions, butlletí) no se n'emporta la
    resta, es diu què hi falta i, si la font torna, es refà (29-12-2026: una sèrie que fallava amagava tota la portada, i sense la
    capa de neu o sense les estacions el mapa semblava complet);
  - la pantalla d'entrada surt a la primera visita del dia i no a la segona;
  - un enllaç a una nevada d'un altre hivern l'obre encara que les seves dades arribin després de la crònica (24-12-2026: la crònica
    esborrava l'enllaç de l'adreça i no s'obria);
  - «Abans i ara» hi cap al mòbil amb qualsevol zona triada (24-12-2026: amb el Cadí feia 505 px en una pantalla de 390);
  - un enllaç directe a una secció la deixa a la vista també a l'ordinador, encara que els blocs de sobre creixin després;
  - amb el teclat, les estacions del mapa són una sola parada, i s'hi va amb les fletxes, Retorn i Escapada;
  - el butlletí imprès no tapa el peu de cap full, ni amb la setmana amb més text (28-12-2026: una setmana de núvols, el text hi passava per sobre);
  - Hidrologia reparteix l'aigua per zones amb una sola setmana (29-12-2026: amb dues, la Pallaresa hi sortia amb el 48 % del total).
  - Validació avisa, amb botó per reintentar, si no li arriben els resultats, i no hi deixa cap gràfic buit ni cap «Calculant…» (30-12-2026).
Les xifres surten de les dades del repositori: la prova no depèn del dia que es passa.

Ús:  python .github/scripts/prova_estats.py      (cal: pip install playwright pillow && playwright install chromium)
"""
import base64
import datetime as dt, functools, http.server, io, json, os, re, sys, threading
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import unquote

from PIL import Image
from playwright.sync_api import sync_playwright

ARREL = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CHROMIUM = '/opt/pw-browsers/chromium'


class Silenci(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def llegeix(f):
    with open(os.path.join(ARREL, f), encoding='utf-8') as fh:
        return json.load(fh)


ACTUAL, AVUI = llegeix('dades/actual.json'), llegeix('dades/avui.json')
ACTUAL.pop('est', None)     # les zones de l'est amb una imatge més nova tenen la seva prova (prova_est_web.py); aquí, una sola data
IMATGE = dt.date.fromisoformat(ACTUAL['data'])
TER = 'Ter - Freser'
VISIBLE = "(s) => { const e = document.querySelector(s); return e && e.offsetParent !== null ? e.innerText.replace(/\\s+/g, ' ').trim() : ''; }"


def migdia(d):
    return dt.datetime.combine(d, dt.time(11, 0), dt.timezone.utc)


def en_temporada(d):
    return d.month >= 11 or (d.month, d.day) <= (6, 1)


# Dada vella dins de la temporada: 30 dies després de la imatge, o 11 si amb 30 ja s'ha acabat (al final de maig, cap dels dos: es passa
# amb 30 i el que s'espera és «Fora de temporada», com fa el web)
N = next((n for n in (30, 11) if en_temporada(IMATGE + dt.timedelta(days=n))), 30)
FA3, FA30 = migdia(IMATGE + dt.timedelta(days=3)), migdia(IMATGE + dt.timedelta(days=N))
VELLA = en_temporada(FA30.date())
ESTIU = migdia(dt.date(IMATGE.year + (IMATGE.month >= 7), 7, 15))
MESOS = ('gener febrer març abril maig juny juliol agost setembre octubre novembre desembre').split()
DATA_CA = '%d d%s%s' % (IMATGE.day, "'" if MESOS[IMATGE.month - 1][0] in 'ao' else 'e ', MESOS[IMATGE.month - 1])


def te(zona_tapada=None, ter_petit=False):
    """actual.json i la sèrie amb canvis a propòsit: una zona molt tapada o el Ter-Freser gairebé sense neu."""
    a = json.loads(json.dumps(ACTUAL))
    # Les altres zones, destapades: la prova no pot dependre dels núvols de la imatge del dia
    for z in a['zones'].values():
        z['pct_sense_dades'] = min(z.get('pct_sense_dades') or 0, 10)
    if zona_tapada:
        a['zones'][zona_tapada].update(pct_sense_dades=80, pct_nevat=99)
    if ter_petit:
        a['zones'][TER].update(neu_est_ha=12, pct_nevat=0.0)
    return json.dumps(a)


class Pagina:
    """Una pàgina amb el rellotge i les respostes que vol la prova."""

    def __init__(self, br, base, ruta, ara, falla=None, dades=None, entrada=False, ample=390, ctx=None):
        self.ctx = ctx or br.new_context(viewport={'width': ample, 'height': 844}, service_workers='block', locale='ca-ES', timezone_id='Europe/Madrid')
        self.falla, self.dades, self.base = falla, dades or {}, base
        if not ctx:
            if not entrada:
                self.ctx.add_init_script("try{sessionStorage.setItem('portada-vista','1')}catch(e){}")
        self.ctx.unroute_all()
        self.ctx.route('**/*', self.respon)
        self.p = self.ctx.new_page()
        self.p.clock.install(time=ara)
        self.p.goto(base + ruta, wait_until='load')

    def respon(self, r):
        u = r.request.url
        for k, v in self.dades.items():
            if k in u:
                return r.fulfill(status=200, content_type='image/png' if isinstance(v, bytes) else 'application/json', body=v)
        if self.falla and re.search(self.falla, u):
            return r.fulfill(status=500, body='x')
        return r.continue_() if u.startswith(self.base) else r.abort()

    def cru(self, sel, conte):
        """El text tal com és al codi, encara que l'estil el posi en majúscules o el bloc estigui plegat."""
        try:
            self.p.wait_for_function("([s, c]) => { const e = document.querySelector(s); return e && e.textContent.includes(c); }", arg=[sel, conte], timeout=15000)
        except Exception:
            pass
        return self.p.evaluate("(s) => (document.querySelector(s) || { textContent: '' }).textContent", sel)

    def text(self, sel, espera=True, conte=''):
        if espera:
            try:
                self.p.wait_for_function("([s, c]) => { const e = document.querySelector(s); return e && e.offsetParent !== null && e.innerText.replace(/\\s+/g, ' ').includes(c); }", arg=[sel, conte], timeout=15000)
            except Exception:
                pass
        return self.p.evaluate(VISIBLE, sel)


def edat(br, B, ok):
    UNA = {'dades/actual.json': json.dumps(ACTUAL)}     # amb dues dates al mapa, l'avís és el de la més nova (prova_est_web.py)
    for ruta, sel in (('index.html', '#estat .avis[data-avis-dada]'), ('muntanya.html', '#tria .avis[data-avis-dada]'), ('hidrologia.html', '#reserva .avis[data-avis-dada]'),
                      ('clima.html', '#context .avis[data-avis-dada]'), ('cims/pica-estats.html', '.ll-pag > .avis')):
        for ara, vol in ((FA30, 'de fa %d dies' % N if VELLA else 'Fora de temporada'), (ESTIU, 'Fora de temporada'), (FA3, '')):
            pg = Pagina(br, B, ruta, ara, dades=UNA)
            if vol:
                t = pg.text(sel, conte=vol)
                ok(vol in t and DATA_CA in t, '%s, %s: avís d\'edat' % (ruta, ara.date()), t)
            else:
                pg.p.wait_for_timeout(1500)
                t = pg.text(sel, espera=False)
                ok(t == '', '%s: dada recent, sense avís' % ruta, t)
            pg.p.close(); pg.ctx.close()
    for idi, vol in (('es', 'de hace %d días' % N if VELLA else 'Fuera de temporada'), ('en', '%d days ago' % N if VELLA else 'Out of season')):
        pg = Pagina(br, B, idi + '/index.html', FA30, dades=UNA)
        t = pg.text('#estat .avis[data-avis-dada]', conte=vol)
        ok(vol in t, 'portada %s: avís d\'edat' % idi, t)
        pg.ctx.close()


def portada(br, B, ok):
    pg = Pagina(br, B, 'index.html', FA30, dades={'dades/actual.json': te()})
    t = pg.text('.bs-data', conte='fa %d dies' % N)
    ok('fa %d dies' % N in t and '%d ' % IMATGE.day in t, 'xifres del satèl·lit: comencen per la data de la imatge i els dies que fa', t)
    t = pg.text('#rd-quan', conte=str(FA30.day))
    ok(t.startswith('%d ' % FA30.day), '«Avui al Pirineu» porta la data d\'avui, no la de la imatge', t)
    t = pg.text('#ra-frase', conte='era la zona')
    ok('era la zona' in t and 'és la zona' not in t, 'resum de la portada: en passat', t)
    t = pg.cru('#rank-nota', 'nevada')
    ok('La menys nevada: ' in t and 'seca' not in t, 'rànquing: «la menys nevada»', t)
    pg.ctx.close()
    # Una zona mig tapada: ni comparació amb altres dies ni cap «zona més nevada» (podria ser la que no es veu)
    pg = Pagina(br, B, 'index.html', FA3, dades={'dades/actual.json': te(zona_tapada=TER)})
    pinta = pg.text('#ra-pct', conte='%')     # el resum es pinta de cop: quan hi ha el percentatge, la frase ja hi és (o no)
    pg.p.wait_for_timeout(600)
    t = pg.text('#ra-frase', espera=False)
    ok('%' in pinta and 'més nevada' not in t, 'zona tapada: no es diu quina és la més nevada', t)
    pg.p.select_option('#sel-zona', TER)
    pg.p.wait_for_timeout(600)
    d = pg.p.evaluate("document.getElementById('ra-detall').textContent")
    ok('80' in d and 'no es compara' in d and 'Hi ha' not in d, 'zona tapada: no es compara amb altres dies', d)
    pg.ctx.close()
    # Neu, però menys del 0,1 %
    pg = Pagina(br, B, 'index.html', FA3, dades={'dades/actual.json': te(ter_petit=True)})
    pg.text('#ra-frase', conte='zona més nevada')
    pg.p.select_option('#sel-zona', TER)
    pg.p.wait_for_timeout(600)
    t = pg.text('#ra-pct')
    ok(t.replace('\u00a0', ' ') == '< 0,1 %', 'menys del 0,1 % nevat no és «0 %»', t)
    pg.ctx.close()


def errors(br, B, ok):
    pg = Pagina(br, B, 'clima.html', FA3, falla=r'clima/resum|web/resum')
    t = pg.text('#c-error', conte='No s\'han pogut')
    ok('Torna-ho a provar' in t and not pg.text('#tria', espera=False) and not pg.text('#context', espera=False), 'Clima sense dades: error clar i cap gràfic buit', t)
    pg.ctx.close()
    pg = Pagina(br, B, 'clima.html', FA3, falla=r'clima/temporada_')
    t = pg.text('#c-error-temp', conte='No s\'han pogut')
    ok('temporada' in t and not pg.text('#aigua', espera=False), 'Clima: falla una temporada', t)
    pg.falla = None
    pg.p.evaluate("(document.querySelector('#c-error-temp button') || { click: () => 0 }).click()")     # pot haver-se refet sol amb un altre repintat
    t = pg.text('#k-sup', conte='km²')
    ok('km²' in t and not pg.text('#c-error-temp', espera=False), 'Clima: «Torna-ho a provar» carrega la temporada', t)
    pg.ctx.close()
    # El botó es prem mentre una altra petició que fallarà encara és a mig fer: n'ha de fer una de nova i no fer cas de l'error vell
    pg = Pagina(br, B, 'clima.html', FA3, falla=r'clima/temporada_')
    pg.text('#c-error-temp', conte='No s\'han pogut')
    pg.p.wait_for_load_state('networkidle')
    retinguda = []
    pg.ctx.route('**/clima/temporada_*', lambda r: retinguda.append(r) if not retinguda else r.continue_())
    pg.p.evaluate("document.dispatchEvent(new Event('canvitema'))")     # un repintat qualsevol la demana
    for _ in range(50):
        if retinguda:
            break
        pg.p.wait_for_timeout(100)
    pg.p.evaluate("document.querySelector('#c-error-temp button').click()")
    pg.p.wait_for_timeout(500)
    if retinguda:
        retinguda[0].fulfill(status=500, body='x')
    pg.p.wait_for_timeout(500)
    t = pg.text('#k-sup', conte='km²')
    ok(bool(retinguda) and 'km²' in t and not pg.text('#c-error-temp', espera=False), 'Clima: «Torna-ho a provar» amb una altra petició a mig fer', t)
    pg.ctx.close()
    pg = Pagina(br, B, 'muntanya.html', FA3, falla=r'dades/actual\.json')
    t = pg.text('#m-mapa .carregant.error', conte='No s\'han pogut')
    ok('No s\'han pogut' in t and '500' not in t and 'dades/' not in t, 'A la muntanya: error sense codis', t)
    pg.ctx.close()
    # Sense la foto de l'ICGC, la neu blanca no es pot veure sobre un fons clar (tot Catalunya semblava nevat) i s'ha de dir que hi falta.
    # La foto pròpia de les altres regions sí que arriba, i no ha de comptar com si hi hagués fons
    pg = Pagina(br, B, 'index.html', FA3)
    pg.p.evaluate("document.getElementById('mapa-neu').scrollIntoView()")
    pg.p.wait_for_selector('.neu-blanca img.leaflet-tile-loaded[src*="fons-regions"]', state='attached', timeout=15000)
    t = pg.text('.fons-ko', conte='mapa de fons')
    clar = pg.p.evaluate("Math.max(...getComputedStyle(document.querySelector('.leaflet-container.neu-blanca')).backgroundColor.match(/\\d+/g).slice(0, 3).map(Number))")
    ok('mapa de fons' in t and clar < 128, 'portada sense la foto de l\'ICGC: ho diu, i el fons no sembla neu', '%s · %s' % (t, clar))
    pg.ctx.close()


def giny_i_panell(br, B, ok):
    pg = Pagina(br, B, 'widget.html', FA30, ample=360)
    t = pg.text('.gran', conte=str(N))
    ok(t.startswith('Fa %d dies: ' % N), 'giny: el titular comença per l\'edat', t)
    pg.p.close()
    ctx = pg.ctx
    pg = Pagina(br, B, 'widget.html', FA30, falla=r'avui\.json', ctx=ctx)
    t = pg.text('#w', conte='desada')
    ok('dada desada del %d' % IMATGE.day in t and 'km²' in t, 'giny sense connexió: l\'última dada desada, amb la data', t)
    ctx.close()
    pg = Pagina(br, B, 'widget.html', FA3, falla=r'avui\.json', ample=360)
    t = pg.text('.gran', conte='Ara no')
    ok('no es poden carregar' in t, 'giny sense res desat: missatge clar', t)
    pg.ctx.close()
    pg = Pagina(br, B, 'widget.html?zona=ter', ESTIU, ample=360)
    t = pg.text('#w', conte='Fora')
    ok('Fora de temporada' in t, 'giny a l\'estiu: fora de temporada', t)
    pg.ctx.close()
    for ara, vol in ((FA30, 'de fa %d dies' % N if VELLA else 'Fora de temporada'), (ESTIU, 'Fora de temporada')):
        pg = Pagina(br, B, 'panell.html', ara, ample=1280)
        t = pg.text('.edat', conte=vol)
        ok(vol in t and DATA_CA in t, 'panell, %s: avís d\'edat' % ara.date(), t)
        pg.ctx.close()
    pg = Pagina(br, B, 'panell.html', FA3, ample=1280)
    t = pg.text('table.zones', conte='Ter')
    ok(not pg.text('.edat', espera=False), 'panell: dada recent, sense avís')
    zero = re.findall(r'(?<![\d,.])0 %', t.replace('\u00a0', ' '))
    ok(not zero or not all(z['km2'] > 0 for z in AVUI['zones'].values()), 'panell: cap «0 %» de l\'habitual on hi ha neu', t[:200])
    pg.ctx.close()


def nuvols(br, B, ok):
    """Un cim amb tot l'entorn sota els núvols, primer amb la seva franja vista a la resta de la zona i després sense."""
    sys.path.insert(0, os.path.join(ARREL, 'scripts'))
    import llocs, llocs_pagines
    cim = json.loads(json.dumps(llegeix('dades/llocs.json')['cims']['mauberme']))
    i, b = llocs.franja(cim['alt']), io.BytesIO()
    Image.new('RGBA', (64, 64), (250, 204, 21, 255)).save(b, 'PNG')      # el groc dels núvols (COLOR_DUBTE)
    capes = {'mapa_neu_capa.png': b.getvalue(), 'dades/neu/neu_': b.getvalue()}
    PUNT = "([a, o]) => Punt.info(a, o).then((x) => { return Punt.html(x).replace(/<[^>]*>/g, ''); })"
    for vista in (True, False):
        a = json.loads(json.dumps(ACTUAL))
        p = a['zones'][cim['zona']]['perfil']
        for k in ('total', 'N', 'E', 'S', 'O'):
            p[k] = [0.0] * 10 + [40.0 if vista else None] * (len(p[k]) - 10)     # a baix, sense neu
        for idi, no_sap, entorn in (('', 'No se sap', 'no se sap: els núvols en tapaven el 100 %'), ('es/', 'No se sabe', 'no se sabe: las nubes tapaban el 100 %'), ('en/', 'Unknown', 'it is unknown: clouds hid 100 %')):
            pg = Pagina(br, B, idi + 'muntanya.html#mauberme', FA3, dades={'dades/actual.json': json.dumps(a), **capes})
            pct = pg.cru('#f-pct', '40' if vista else '–').replace('\u00a0', ' ')
            expl, frase = pg.text('#f-explica', conte='Sentinel-2' if vista else '').replace('\u00a0', ' '), pg.text('#f-frase', conte='' if vista else no_sap)
            nom = 'fitxa %s sota els núvols, %s' % (idi or 'ca', 'franja vista' if vista else 'franja tapada')
            if vista:
                ok(pct == '40 %' and entorn in expl, nom, pct + ' ' + expl)
            else:
                ok(pct == '–' and frase == no_sap and ' 0 %' not in expl and len(expl) > 60 and not pg.text('#f-confianca', espera=False), nom, ' '.join((pct, frase, expl)))
            if not idi:
                t = pg.p.evaluate(PUNT, [cim['lat'], cim['lon']]).replace('\u00a0', ' ')
                ok(('40 % del terreny' in t) if vista else ('no se sap quanta neu hi ha' in t and 'neu al 0 %' not in t), 'finestreta del mapa: ' + nom, t)
            pg.ctx.close()
        # Les pàgines fixes dels cims (scripts/llocs.py) han de dir el mateix que la fitxa
        pct, k, pf, loc, tapat = llocs.valor_cim(p['N'], i, {'neu': 0.0, 'dubte': 100.0})
        ok(tapat == 100 and loc is None and pct == (40.0 if vista else None), 'llocs.py: entorn tapat', repr((pct, k, pf, loc, tapat)))
        c = dict(cim, pct=pct and round(pct), franja=pf, local=None, tapat=100, franja_de=1000 + 100 * i)
        r = {'data': ACTUAL['data'], 'generat': ACTUAL['data'], 'cims': {'mauberme': c}, 'estacions': {}, 'rutes': {}}
        h = llocs_pagines.veredicte(c['pct'], 'x', []) + llocs_pagines.explica_cim(r, 'ca', c, 'cara nord')
        h = h.replace('\u00a0', ' ')
        ok(('no se sap: els núvols en tapaven el 100 %' in h) if vista else ('no es pot dir si hi ha neu' in h and ' 0 %' not in h), 'pàgina del cim: entorn tapat', h[-300:])
    # Mig tapat: compta només el que es veu (tot neu), i si se'n veu menys de la meitat, només la franja (40 %)
    a = json.loads(json.dumps(ACTUAL))
    p = a['zones'][cim['zona']]['perfil']
    for k in ('total', 'N', 'E', 'S', 'O'):
        p[k] = [40.0] * len(p[k])
    W, H = 3000, 1720
    for n_nuvol, xifra in ((2, 70), (3, 40)):       # columnes de núvol de cada 5; la resta, neu
        im = Image.new('RGBA', (W, H), (29, 78, 216, 255))
        for x in range(W):
            if x % 5 < n_nuvol:
                im.paste((250, 204, 21, 255), (x, 0, x + 1, H))
        b = io.BytesIO()
        im.save(b, 'PNG', compress_level=1)
        gen = object.__new__(llocs.NeuGeneral)
        gen.w, gen.h, gen.px, gen.lim = W, H, im.load(), a['mapa']['limits']
        loc = gen.local(cim['lat'], cim['lon'], 500)
        pct, _, _, usat, tapat = llocs.valor_cim(p['N'], i, loc)
        ok(pct == xifra and loc['neu'] == 100 and (usat is None) == bool(tapat) == (n_nuvol == 3), 'llocs.py: entorn mig tapat, %d de 5' % n_nuvol, repr((pct, loc, tapat)))
        for idi, tros in (('', 'els núvols en tapaven el'), ('es/', 'las nubes tapaban el'), ('en/', 'clouds hid')):
            pg = Pagina(br, B, idi + 'muntanya.html#mauberme', FA3, dades={'dades/actual.json': json.dumps(a), 'mapa_neu_capa.png': b.getvalue()})
            pct = pg.cru('#f-pct', str(xifra)).replace('\u00a0', ' ')
            expl = pg.text('#f-explica', conte='Sentinel-2').replace('\u00a0', ' ')
            ok(pct == '%d %%' % xifra and '%s %d %%' % (tros, round(loc['dubte'])) in expl and (' 100 %' in expl) == (n_nuvol == 2), 'fitxa %s mig tapada, %d de 5' % (idi or 'ca', n_nuvol), pct + ' ' + expl)
            if n_nuvol == 2 or not idi:
                print('       ' + expl)
            pg.ctx.close()
    # Amb l'entorn vist, la franja de sota encara val per als cims més alts
    ok(llocs.valor_cim([10.0, None], 1, {'neu': 50.0, 'dubte': 50.0})[:2] == (30.0, 0), 'llocs.py: entorn vist prou, la franja de sota val')


def imatge_nova(br, B, ok):
    """El dia que passa el satèl·lit: la passada tapada, la imatge mig tapada i el rècord d'una imatge més nova que la crònica."""
    passa, seguent = IMATGE + dt.timedelta(days=5), IMATGE + dt.timedelta(days=10)
    a = dict(ACTUAL, properes=[passa.isoformat(), seguent.isoformat()], parcials=[])
    serie = llegeix('dades/web/serie_ara.json')
    for nom, fetes, espera in (('encara no ha arribat', {}, True), ('ja descartada per núvols', {passa.isoformat(): 34}, False)):
        s = dict(serie, passades=dict({k: v for k, v in (serie.get('passades') or {}).items() if k <= IMATGE.isoformat()}, **fetes))
        pg = Pagina(br, B, 'index.html', migdia(passa), dades={'dades/actual.json': json.dumps(a), 'dades/web/serie_ara.json': json.dumps(s)})
        t = pg.cru('#e-propera', 'Propera')
        ok(t.startswith('Propera imatge possible') and ('avui' in t) == espera, 'propera imatge, la passada d\'avui ' + nom, t)
        pg.ctx.close()
    for visible, espera in ((69, 'mitjana'), (70, 'alta')):
        d = json.loads(json.dumps(ACTUAL))
        d['visible'] = visible
        d['zones']["Tota l'àrea"]['pct_sense_dades'] = 100 - visible
        v = json.loads(json.dumps(AVUI))
        v['zones']["Tota l'àrea"]['visible'] = visible
        dades = {'dades/actual.json': json.dumps(d), 'dades/avui.json': json.dumps(v)}
        for ruta, sel in (('index.html', '.confianca'), ('widget.html', '.conf'), ('panell.html', '.cap .conf')):
            pg = Pagina(br, B, ruta, FA3, dades=dades, ample=1200 if ruta == 'panell.html' else 390)
            t = pg.cru(sel, espera)
            ok(espera in t, 'confiança amb el %d %% visible: %s' % (visible, ruta), t[:200])
            pg.ctx.close()
    ultima = llegeix('dades/croniques/index.json')[0]['data']
    im = llegeix('dades/croniques/%s.json' % ultima)['xifres']['imatge']
    rec = {'imatge': im, 'records': [{'id': 'x', 'text': {'ca': 'Rècord de prova: <b>1 km²</b>.'}}]}
    for nom, imatge, espera in (('de la mateixa imatge', im, True), ("d'una imatge més nova", (dt.date.fromisoformat(im) + dt.timedelta(days=5)).isoformat(), False)):
        pg = Pagina(br, B, 'cronica.html', FA3, dades={'dades/records.json': json.dumps(dict(rec, imatge=imatge))})
        pg.p.wait_for_function("!document.getElementById('cr-records').classList.contains('reserva')", timeout=15000)
        ok(('Rècord de prova' in pg.text('#cr-records', espera=False)) == espera, 'crònica: rècord ' + nom, pg.text('#cr-records', espera=False))
        pg.ctx.close()


def entrada(br, B, ok):
    oberta = "() => !document.getElementById('portada').hidden"
    pg = Pagina(br, B, 'index.html', FA3, entrada=True)
    ok(pg.p.evaluate(oberta), 'pantalla d\'entrada: surt a la primera visita del dia')
    ctx = pg.ctx
    pg.p.close()
    p2 = Pagina(br, B, 'index.html', FA3 + dt.timedelta(hours=2), ctx=ctx)      # pestanya nova: sessionStorage buit
    ok(not p2.p.evaluate(oberta), 'pantalla d\'entrada: se salta a la segona visita')
    p2.p.close()
    p3 = Pagina(br, B, 'index.html', FA3 + dt.timedelta(days=1), ctx=ctx)
    ok(p3.p.evaluate(oberta), 'pantalla d\'entrada: torna a sortir l\'endemà')
    ctx.close()
    pg = Pagina(br, B, 'index.html', FA30, entrada=True)
    t = pg.cru('.pt-eti', 'fa %d dies' % N)
    ok(t.startswith(DATA_CA), 'pantalla d\'entrada amb dada vella: comença per la data', t)
    pg.ctx.close()


def enllac_nevada(br, B, ok):
    nevada = llegeix('dades/nevades/2023.json')['nevades'][-1]['id']
    ctx = br.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
    p = ctx.new_page()
    p.clock.set_fixed_time(FA3)
    p.route(lambda u: not u.startswith(B), lambda r: r.abort())
    retinguda = []
    p.route(re.compile(r'/dades/nevades/\d{4}\.json'), lambda r: retinguda.append(r))
    p.goto(B + 'cronica.html#nevada-' + nevada)
    p.wait_for_function("() => document.getElementById('cr-cos').children.length > 0")      # la crònica ja és oberta
    p.unroute(re.compile(r'/dades/nevades/\d{4}\.json'))
    for r in retinguda:
        r.continue_()
    try:
        p.wait_for_selector('.nv-hivern [data-nv="%s"][aria-pressed="true"]' % nevada, timeout=8000)
        be = True
    except Exception:
        be = False
    ok(be, 'enllaç a una nevada d\'un altre hivern: s\'obre encara que arribi després de la crònica', p.url)
    ctx.close()



def butlleti_ple(br, B, ok):
    """La setmana amb més text (molts núvols i estacions que pugen i baixen), amb frases de mida fixa: no depèn de la crònica del dia."""
    c = llegeix('dades/croniques/2026-12-28.json')
    mida = {'setmana': 700, 'zones': 470, 'cota': 330, 'gruix': 600, 'gruix_cims': 760, 'habitual': 600, 'cims': 580, 'aigua': 260}
    c['tipus'] = list(mida)
    c['paragrafs'] = {l: [('El gruix de la neu puja i baixa ' * 30)[:n] for n in mida.values()] for l in ('ca', 'es', 'en')}
    c['xifres']['gruix']['est'] = [['Z6', 'Sasseuva', 35, 52]]
    ctx = br.new_context(viewport={'width': 703, 'height': 1050}, service_workers='block')      # l'amplada útil d'un A4
    for l in ('ca', 'es', 'en'):
        p = ctx.new_page()
        p.route(lambda u: not u.startswith(B), lambda r: r.abort())
        p.route('**/dades/croniques/2026-12-28.json*', lambda r: r.fulfill(json=c))
        p.goto(B + 'butlleti.html?dia=2026-12-28&idioma=' + l)
        p.wait_for_selector('.full .mapa svg')
        p.emulate_media(media='print')
        lliure = p.evaluate("""() => [...document.querySelectorAll('.full')].map(f => Math.round(f.querySelector('.peu-full').getBoundingClientRect().top
            - Math.max(...[...f.querySelectorAll('p, svg, td')].filter(e => !e.closest('.peu-full')).map(e => e.getBoundingClientRect().bottom))))""")
        ok(len(lliure) == 2 and min(lliure) >= 0, 'butlletí %s amb molt text: imprès, no tapa el peu de cap full' % l, lliure)
        p.close()
    ctx.close()


def comparador_mobil(br, B, ok):
    ctx = br.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
    p = ctx.new_page()
    p.route(lambda u: not u.startswith(B), lambda r: r.abort())
    p.goto(B + 'index.html')
    p.wait_for_function("() => document.querySelectorAll('#sel-zona option').length > 6")
    p.evaluate("() => document.getElementById('comparador-neu').scrollIntoView({ block: 'center' })")
    p.wait_for_function("() => document.querySelector('#comparador-neu img')?.getAttribute('src')")
    for zona in p.eval_on_selector_all('#sel-zona option', 'o => o.map(x => x.value)'):
        p.select_option('#sel-zona', zona)
        p.wait_for_timeout(400)
        r = p.evaluate("() => { const r = document.getElementById('comparador-neu').getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), Math.round(r.width)]; }")
        ok(r[2] > 250 and r[0] >= 0 and r[1] <= 390, 'mòbil, «Abans i ara» amb «%s»: hi cap' % zona, r)
    ctx.close()


def enllac_seccio(br, B, ok):
    ctx = br.new_context(viewport={'width': 1440, 'height': 900}, service_workers='block')
    for url in ('index.html#visor', 'index.html#observacio', 'cronica.html#nevades', 'com-funciona.html#glossari'):
        p = ctx.new_page()
        p.route(lambda u: not u.startswith(B), lambda r: r.abort())
        p.goto(B + url)
        p.wait_for_timeout(5000)      # els blocs de sobre ja s'han omplert i la pàgina s'ha recol·locat
        dalt = p.evaluate("id => Math.round(document.getElementById(id).getBoundingClientRect().top)", url.split('#')[1])
        ok(20 <= dalt <= 200, 'ordinador, enllaç a %s: la secció queda a dalt de la pantalla' % url, dalt)


def butlleti_est(br, B, ok):
    """Zones de l'est amb una imatge més nova que la de tot el Pirineu (xifres.est de la crònica): cada fila amb el seu dia, el mapa compost,
    les dues dates a la capçalera i el peu lliure. Quan arriba una imatge de tot el Pirineu (actual.json sense «est»), diu el mateix."""
    sys.path.insert(0, os.path.join(ARREL, 'scripts'))
    import nota_est
    vell, nou = '2026-12-15', '2026-12-24'
    c = llegeix('dades/croniques/2026-12-28.json')
    z = {'neu_est_ha': 7700, 'pct_nevat': 17.7, 'pct_sense_dades': 1, 'cota': 2140, 'cota_text': None, 'r2': .9, 'orient': {o: {'cota': 2140} for o in 'NESO'}}
    c['xifres'].update(imatge=vell, est={'data': nou, 'km2': 77, 'km2_ant': 0, 'zones': {TER: z}})
    sense = json.loads(json.dumps(c))
    del sense['xifres']['est']
    capes = {'data': vell, 'limits': ACTUAL['mapa']['limits'], 'capes': ACTUAL['mapa']['capes']}
    act = dict(ACTUAL, data=vell, mapa=capes)
    act.pop('est', None)
    amb = dict(act, est={'data': nou, 'zones': {TER: z}, 'mapa': dict(capes, data=nou, capes={'neu': 'dades/mapa_neu_capa.png?compost'})})
    dona = lambda d: lambda r: r.fulfill(json=d)
    ctx = br.new_context(viewport={'width': 703, 'height': 1050}, service_workers='block')
    for l in ('ca', 'es', 'en'):
        for nom, cr, a in (('amb «est»', c, amb), ('sense «est» a actual.json', c, act), ('sense zones noves', sense, act)):
            p, errors = ctx.new_page(), []
            p.on('pageerror', lambda e: errors.append(str(e)))
            p.route(lambda u: not u.startswith(B), lambda r: r.abort())
            p.route('**/dades/croniques/2026-12-28.json*', dona(cr))
            p.route('**/dades/actual.json*', dona(a))
            p.goto(B + 'butlleti.html?dia=2026-12-28&idioma=' + l)
            p.wait_for_selector('.full .temporada')
            p.emulate_media(media='print')
            v = p.evaluate("""() => ({cap: document.querySelector('.dates').innerText, tot: document.getElementById('fulls').innerText, est: (document.querySelector('.est') || {}).innerText || '',
                mapa: (document.querySelector('.mapa img') || {src: ''}).src, peu: document.querySelector('.mapa p').innerText,
                files: [...document.querySelectorAll('tbody tr')].map(r => [...r.cells].slice(0, 3).map(c => c.innerText)),
                lliure: [...document.querySelectorAll('.full')].map(f => Math.round(f.querySelector('.peu-full').getBoundingClientRect().top
                    - Math.max(...[...f.querySelectorAll('p, svg, td')].filter(e => !e.closest('.peu-full')).map(e => e.getBoundingClientRect().bottom))))})""")
            n = nota_est.nota({'data': vell, 'est': {'data': nou, 'zones': {TER: z}}}, l)
            t = 'butlletí %s, %s: ' % (l, nom)
            ok(not errors and 'undefined' not in v['tot'] and 'NaN' not in v['tot'] and '{' not in v['tot'], t + 'sense errors', errors)
            ok(min(v['lliure']) >= 0, t + 'imprès, no tapa el peu', v['lliure'])
            if cr is sense:
                ok(n['curta'] not in v['cap'] and not v['est'] and nota_est.curta(nou, l) not in v['tot'].split(c['paragrafs'][l][0][:20])[0], t + 'com sempre, cap resta de l\'est', v['cap'])
                continue
            ok(n['curta'] in v['cap'] and '77' in v['est'], t + 'la capçalera i la línia de l\'est, amb les mateixes paraules que nota_est.py', (v['cap'], v['est']))
            ter = [f for f in v['files'] if f[0] == TER]
            ok(bool(ter) and ter[0][1:] == [nota_est.curta(nou, l), '77'] and all(f[1] == nota_est.curta(vell, l) for f in v['files'] if f[0] != TER), t + 'cada fila, amb el dia de la seva imatge', v['files'])
            ok(('compost' in v['mapa']) == (a is amb) and ('24' in v['peu']) == (a is amb), t + 'el mapa i el seu peu diuen el mateix', (v['mapa'], v['peu']))
            p.close()
    ctx.close()


def cronica_est(br, B, ok):
    """La mateixa setmana a la crònica: ni el peu del mapa ni les stories diuen que no hi ha cap imatge nova, i cap xifra de dies diferents surt sense data.
    Es prova amb el mapa compost (l'est de la seva imatge, a la llista «est» d'imatges.json) i sense, com quan no s'ha pogut fer."""
    sys.path.insert(0, os.path.join(ARREL, 'scripts'))
    import nota_est
    vell, nou = '2026-12-15', '2026-12-24'
    c = llegeix('dades/croniques/2026-12-28.json')
    c['xifres'].update(imatge=vell, km2=532, est={'data': nou, 'km2': 77, 'km2_ant': 0, 'zones': {TER: {'neu_est_ha': 7700, 'pct_nevat': 17.7}}})
    cat = llegeix('dades/timelapse/imatges.json')
    capa = next(e['f'] for e in cat['imatges'] if e['d'] == vell)
    ctx = br.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True, reduced_motion='reduce', service_workers='block')
    for l, compost in [(l, k) for l in ('ca', 'es', 'en') for k in (True, False)]:
        qui = '%s%s' % (l, '' if compost else ', sense el mapa compost')
        p, errors = ctx.new_page(), []
        p.on('pageerror', lambda e: errors.append(str(e)))
        p.route(lambda u: not u.startswith(B), lambda r: r.abort())
        p.route('**/dades/croniques/2026-12-28.json*', lambda r: r.fulfill(json=c))
        p.route('**/dades/timelapse/imatges.json*', lambda r: r.fulfill(json=dict(cat, est=[{'d': nou, 'f': capa, 'base': vell}] if compost else [])))
        p.goto(B + ('' if l == 'ca' else l + '/') + 'cronica.html#2026-12-28')
        p.wait_for_selector('#cr-film figcaption')
        n = nota_est.nota({'data': vell, 'est': {'data': nou, 'zones': {TER: {}}}}, l)
        dies = [nota_est.del_dia(d, l).split(' ', 1)[1] for d in (vell, nou)]
        t = p.inner_text('#cr-film figcaption')
        if compost:
            ok(all(d in t for d in dies), 'crònica %s: el peu del mapa diu el dia de cada part' % qui, t)
            f, x = p.inner_text('#cf-font'), p.inner_text('.cr-film-xifres').replace('\u00a0', ' ')
            ok('15' in f and '24' in f, 'crònica %s: el mapa porta les dues dates' % qui, f)
            ok(bool(re.match(r'77\s.*\n\+77\s.*15.*\n532\s.*15', re.sub(r'\n(?=km)', ' ', re.sub(r'\n+', '\n', x)))), 'crònica %s: les xifres de l\'est i la de tot el Pirineu, amb el seu dia' % qui, x)
            frase = ''      # a la portada de les stories el mapa no es mou: la frase no és ben bé la mateixa, però diu els dos dies
        else:
            frase = n['frase']
            ok(frase in t and dies[0] in t.split(frase)[0], 'crònica %s: el peu del mapa diu de quin dia és i que l\'est té una imatge més nova' % qui, t)
            ok(p.evaluate("document.getElementById('cf-dia').hidden"), 'crònica %s: el mapa no porta la data de la crònica' % qui)
        z = p.inner_text('.cr-zones')
        ok(bool(re.search(r'24.*Ter-Freser.*\b15 .*Pallaresa', z, re.S)) and z.count('Ter-Freser') == 1, 'crònica %s: la taula de zones, en dos grups amb el seu dia i cap zona dues vegades' % qui, z)
        p.click('#cr-st-obre')
        p.wait_for_selector('.cr-st-sl .cr-st-tit')
        x = p.inner_text('.cr-st-sl .cr-st-sub')
        ok(frase in x and (not compost or all(d in x for d in dies)), 'stories %s: la portada diu el mateix que el peu del mapa' % qui, x)
        p.wait_for_timeout(300)
        ok(bool(p.query_selector('.cr-st-sl .cr-st-tit')), 'stories %s: amb «reduir moviment» no passen soles' % qui)
        v = []
        for _ in c['paragrafs'][l]:
            p.keyboard.press('ArrowRight')
            v.append(p.evaluate("(document.querySelector('.cr-st-vis') || {innerText: ''}).innerText.replace(/\\s+/g, ' ')"))
        v = dict(zip(c['tipus'], v))
        ok('77km²' in v['setmana'] and '24' in v['setmana'] and '15' in v['setmana'], 'stories %s: cada xifra de km², amb el seu dia' % qui, v['setmana'])
        z = v['zones']
        ok(bool(re.search(r'^24.*Ter-Freser.*\b15 .*Pallaresa', z)) and z.count('Ter-Freser') == 1, 'stories %s: les zones, en dos grups amb el seu dia' % qui, z)
        ok(not errors, 'crònica %s: sense errors' % qui, errors)
        p.close()
    ctx.close()


def stories_petites(br, B, ok):
    """Les stories de l'última crònica en un mòbil petit: no hi ha scroll, i tot el text hi ha de cabre. Amb «reduir moviment», la lletra
    es quedava sempre a la mida mínima o el text sortia per sota (la mida nova no es mesurava fins al fotograma següent)."""
    ctx = br.new_context(viewport={'width': 320, 'height': 568}, has_touch=True, is_mobile=True, reduced_motion='reduce', service_workers='block')
    for l in ('ca', 'es', 'en'):
        p = ctx.new_page()
        p.route(lambda u: not u.startswith(B), lambda r: r.abort())
        p.goto(B + ('' if l == 'ca' else l + '/') + 'cronica.html')
        p.wait_for_selector('#cr-film figcaption')
        p.click('#cr-st-obre')
        p.wait_for_selector('.cr-st-sl .cr-st-tit')
        surt = []
        for i in range(p.locator('.cr-st-barres i').count()):
            p.wait_for_timeout(120)
            d = p.evaluate("(() => { const e = document.querySelector('.cr-st-sl'); return e.scrollHeight - e.clientHeight; })()")
            if d > 1:
                surt.append((i, d, p.inner_text('.cr-st-sl')[:60]))
            p.keyboard.press('ArrowRight')
        ok(not surt, 'stories %s, 320 × 568: tot el text hi cap' % l, surt)
        p.close()
    ctx.close()


def cronica_xarxa(br, B, ok):
    """La crònica quan la xarxa és lenta o falla (auditoria del 30-12-2026): dos tocs no obren dues stories, un mapa que no arriba no deixa la
    data i les xifres d'un altre, i una setmana que no es pot baixar es torna a demanar. També el botó d'aturar les stories (WCAG 2.2.2)."""
    ctx = br.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True, service_workers='block')

    def pagina(hash_='', **rutes):
        p, errors = ctx.new_page(), []
        p.on('pageerror', lambda e: errors.append(str(e)))
        p.route(lambda u: not u.startswith(B), lambda r: r.abort())
        for patro, f in rutes.get('rutes', ()):
            p.route(patro, f)
        p.goto(B + 'cronica.html' + hash_)
        return p, errors

    esperen = []
    p, errors = pagina(rutes=[('**/timelapse/imatges.json*', lambda r: esperen.append(r))])
    p.wait_for_selector('#cr-cos p')
    p.tap('#cr-st-obre')
    p.tap('#cr-st-obre')
    p.wait_for_timeout(200)
    for r in esperen:
        r.continue_()
    p.wait_for_selector('.cr-st-tit')
    p.wait_for_timeout(300)
    ok(p.locator('.cr-st').count() == 1, 'stories: dos tocs amb la xarxa lenta n\'obren una de sola')
    marxa = "getComputedStyle(document.querySelector('.cr-st-barres .ara b')).animationPlayState"
    v = [p.evaluate(marxa)]
    p.tap('.cr-st-p')
    p.keyboard.press('ArrowRight')
    v.append(p.evaluate(marxa))
    ok(v == ['running', 'paused'], 'stories: el botó les atura, també la següent', v)
    p.tap('.cr-st-t')
    p.wait_for_function("!document.querySelector('.cr-st')")
    ok(not p.evaluate("[...document.body.children].some(e => e.inert)"), 'stories: en tancar-les, la pàgina torna a respondre')
    ok(not errors, 'stories amb la xarxa lenta: sense errors', errors)
    p.close()

    c, cat = llegeix('dades/croniques/2026-12-28.json'), llegeix('dades/timelapse/imatges.json')
    capa = next(e['f'] for e in cat['imatges'] if e['d'] == '2026-12-15')
    c['xifres'].update(imatge='2026-12-15', km2=532, est={'data': '2026-12-24', 'ref': '2026-12-23', 'km2': 77, 'km2_ant': 90, 'dif_km2': -13, 'zones': {TER: {'neu_est_ha': 7700, 'pct_nevat': 17.7}}})
    rutes = [('**/dades/croniques/2026-12-28.json*', lambda r: r.fulfill(json=c)),
             ('**/dades/timelapse/imatges.json*', lambda r: r.fulfill(json=dict(cat, est=[{'d': d, 'f': capa + '?' + d, 'base': '2026-12-15'} for d in ('2026-12-23', '2026-12-24')])))]
    p, errors = pagina('#2026-12-28', rutes=rutes)
    p.wait_for_selector('#cf-ll')
    p.wait_for_timeout(300)
    veu = "(i) => { const e = document.getElementById('cf-ll'); e.value = i; e.dispatchEvent(new Event('input')); return document.getElementById('cf-font').textContent; }"
    v = [p.evaluate(veu, i) for i in (2, 3)]
    ok('23' in v[0] and '24' in v[1], 'crònica: dues imatges seguides de l\'est, cadascuna des del seu dia', v)
    p.wait_for_timeout(600)
    ok(re.sub(r'\s', '', p.inner_text('.cr-film-xifres')).startswith('77km²nevatsal\'est·24dedes.−13km²desdel23'), 'crònica: el canvi és des de la imatge anterior de l\'est', p.inner_text('.cr-film-xifres'))
    ok(not errors, 'crònica amb dues imatges de l\'est: sense errors', errors)
    p.close()
    p, errors = pagina('#2026-12-28', rutes=rutes + [('**/*?2026-12-2*', lambda r: r.fulfill(status=404, body=''))])
    p.wait_for_function("(document.getElementById('cf-font') || {textContent: '24'}).textContent.search(/24|23/) < 0")
    ok('15' in p.inner_text('#cf-font') and p.evaluate("document.querySelector('.cr-film-capa.vis').naturalWidth > 0"), 'crònica: si el mapa de l\'est no arriba, el del 15 amb la seva data', p.inner_text('#cf-font'))
    p.close()

    falla = [1]
    p, errors = pagina(rutes=[('**/dades/croniques/2026-12-21.json*', lambda r: r.fulfill(status=500, body='') if falla else r.continue_())])
    p.wait_for_selector('#cr-film figcaption')
    p.evaluate("document.querySelector('#cr-arxiu a[data-dia=\"2026-12-21\"]').click()")
    p.wait_for_selector('#cr-cos button')
    ok(p.evaluate("['cr-film', 'cr-grafic', 'cr-titol'].every(i => document.getElementById(i).hidden) && location.hash") == '#2026-12-21', 'crònica que no es pot baixar: res de la d\'abans, i l\'adreça és la seva')
    falla.clear()
    p.click('#cr-cos button')      # torna a carregar la pàgina
    p.wait_for_function("(document.getElementById('cr-data') || {textContent: ''}).textContent.includes('14 al 21')")
    ok(not errors, 'crònica que no es pot baixar: «Torna-ho a provar» porta la mateixa', errors)
    p.close()

    # Les stories d'una setmana no s'obren sobre una altra, ni quan ja s'ha tornat enrere (revisió del 30-12-2026)
    esperen = []
    p, errors = pagina(rutes=[('**/timelapse/imatges.json*', lambda r: esperen.append(r))])
    p.wait_for_selector('#cr-cos p')
    p.tap('#cr-st-obre')
    p.evaluate("document.getElementById('cr-ant').click()")
    p.wait_for_function("document.getElementById('cr-data').textContent.includes('14 al 21')")
    for r in esperen:
        r.continue_()
    p.wait_for_timeout(500)
    ok(p.locator('.cr-st').count() == 0, 'stories: si mentrestant s\'ha triat una altra setmana, no s\'obren les de la d\'abans')
    ok(not errors, 'stories d\'una altra setmana: sense errors', errors)
    p.close()
    esperen = []
    p, errors = pagina(rutes=[('**/dades/croniques/2026-12-21.json*', lambda r: esperen.append(r))])
    p.wait_for_selector('#cr-cos p')
    p.wait_for_function("!document.getElementById('cr-st-obre').hidden && document.querySelector('.cr-film-xifres')")
    p.tap('#cr-st-obre')
    p.wait_for_selector('.cr-st')
    for _ in range(12):
        p.keyboard.press('ArrowRight') if not p.locator('[data-acc="ant"]').count() else None
    p.tap('[data-acc="ant"]')
    p.wait_for_function("!document.querySelector('.cr-st')")
    p.evaluate('history.back()')
    p.wait_for_timeout(300)
    for r in esperen:
        r.continue_()
    p.wait_for_function("document.getElementById('cr-data').textContent.includes('14 al 21')")
    p.wait_for_timeout(500)
    ok(p.locator('.cr-st').count() == 0 and 'cronica.html' in p.url, 'stories: «enrere» mentre arriba la setmana anterior les deixa tancades', p.url)
    ok(not errors, 'stories i «enrere»: sense errors', errors)
    p.close()

    # Un avís de la crònica que ja es veu també hi porta; i al mòbil es veu el nom de tots els apartats
    av = llegeix('dades/avisos.json')
    av['darrers'] = [{'tipus': 'cronica', 'data': d + 'T07:00Z', 'click': {'ca': B + 'cronica.html'}, 'titol': {'ca': 'Prova'}} for d in ('2026-12-28', '2026-12-21')]
    p, errors = pagina('#2026-12-21', rutes=[('**/dades/avisos.json*', lambda r: r.fulfill(json=av))])
    p.wait_for_selector('#av-darrers a >> nth=1')
    p.wait_for_selector('#cr-cos .plega-boto')
    ok(p.evaluate("[...document.querySelectorAll('#cr-cos .cr-et')].length > 3 && [...document.querySelectorAll('#cr-cos .cr-et')].every(e => e.checkVisibility())"), 'crònica al mòbil: el nom de cada apartat es veu, amb el text plegat')
    v = []
    for i, dia in ((1, '14 al 21'), (0, '21 al 28'), (0, '21 al 28')):
        p.evaluate('window.scrollTo(0, document.body.scrollHeight)')
        p.locator('#av-darrers a').nth(i).evaluate('e => e.click()')
        p.wait_for_function("document.activeElement.id === 'cr-titol' && document.getElementById('cr-data').textContent.includes('%s')" % dia)
        p.wait_for_function("Math.abs(document.getElementById('cronica').getBoundingClientRect().top) < 200")
        v.append(dia)
        p.evaluate('document.activeElement.blur()')
    ok(len(v) == 3 and not errors, 'avisos: porten a la seva crònica, encara que sigui la que ja es veu', errors)
    p.close()

    # Chart.js que arriba tard no torna a pintar la corba d'una altra setmana
    esperen = []
    p, errors = pagina(rutes=[('**/chart.umd*', lambda r: esperen.append(r))])
    p.wait_for_selector('#cr-film figcaption')
    p.locator('#cr-grafic').scroll_into_view_if_needed()
    p.wait_for_timeout(300)
    p.evaluate("document.querySelector('#cr-arxiu a[data-dia=\"2026-11-09\"]').click()")
    p.wait_for_function("location.hash === '#2026-11-09'")
    ok(len(esperen) == 1, 'crònica: el gràfic espera Chart.js', len(esperen))
    for r in esperen:
        r.continue_()
    p.wait_for_function('!!window.Chart')
    p.wait_for_timeout(500)
    ok(p.evaluate("document.getElementById('cr-grafic').hidden") and not errors, 'crònica amb una sola imatge: el gràfic d\'una altra setmana no hi surt', errors)
    ctx.close()


# Cinc estacions en creu (la del mig, més a prop del centre del mapa), i un parell més a la vora
CREU = {'Z1': ('Mig', 42.50, 1.20), 'Z2': ('Oest', 42.50, 0.90), 'Z3': ('Est', 42.50, 1.50), 'Z5': ('Nord', 42.70, 1.20), 'Z6': ('Sud', 42.30, 1.20)}


def estacions_xema(ara):
    """Les respostes del Meteocat amb les estacions de CREU i 20 cm a totes."""
    lectures = [{'codi_estacio': c, 'valor_lectura': '20', 'data_lectura': (ara - dt.timedelta(minutes=30 * i)).isoformat() + '.000', 'codi_estat': 'T'}
                for c in CREU for i in range(100, 0, -1)]
    estacions = [{'codi_estacio': c, 'nom_estacio': n, 'altitud': '2200', 'latitud': str(la), 'longitud': str(lo)} for c, (n, la, lo) in CREU.items()]

    def xema(r):
        u = r.request.url
        r.fulfill(json=estacions if 'yqwd-vj5e' in u else lectures if 'codi_estat' in u and 'codi_variable%3D' in u else [])
    return xema


def sense_dades(br, B, ok):
    """Una dada de la portada que no arriba no se n'emporta la resta, i sempre es diu què hi falta."""
    veu = "(s) => [...document.querySelectorAll(s)].some(e => e.offsetParent !== null)"
    for nom, falla in (('la sèrie', r'dades/(web/serie|serie\.json)'), ('la llibreria dels gràfics', r'chart\.umd')):
        pg = Pagina(br, B, 'index.html', FA3, falla=falla)
        if nom == 'la llibreria dels gràfics':
            # Fins que ens acostem al primer gràfic no es demana Chart.js.
            pg.p.wait_for_function("() => /[0-9]/.test(document.querySelector('#e-data').textContent)")
            ok(not pg.p.evaluate("() => !!document.querySelector('script[src*=\"chart.umd\"]')"),
               'portada: el mapa i les xifres arriben abans de demanar Chart.js', '')
            pg.p.locator('#g-sup').evaluate("e => e.scrollIntoView({block:'center', behavior:'instant'})")
        t, x = pg.text('#estat .estat-error', conte='evolució'), pg.text('#resum-ara', conte='km²')
        ok('evolució de la temporada' in t and 'Torna-ho a provar' in t and 'km²' in x and pg.text('#resposta-curta', espera=False) and pg.p.evaluate(veu, '#mapa-neu .leaflet-pane *')
           and not pg.p.evaluate(veu, '.barra-evol ~ .grafics, #mes-context, .barra-evol .accions'), 'portada sense %s: el mapa i les xifres hi són, i ho diu un sol avís' % nom, '%s · %s' % (t, x))
        ok(('no s\'han pogut llegir' in x) == (nom == 'la sèrie'), 'portada sense %s: la comparació amb l\'habitual' % nom, x)
        pg.ctx.close()
    pg = Pagina(br, B, 'index.html', FA3, falla=r'resposta\.js')
    t = pg.text('#rd-allaus', conte='ICGC')
    ok('ICGC' in t and not pg.p.evaluate(veu, '.esq-k, .rd-ahir'), 'portada sense resposta.js: cap rajola en gris per sempre', t)
    pg.ctx.close()
    pg = Pagina(br, B, 'index.html', FA3, falla=r'timelapse/index\.json')
    pg.p.evaluate("document.querySelector('[data-pest=\"tl-bloc\"]').scrollIntoView()")
    pg.p.evaluate("document.querySelector('[data-pest=\"tl-bloc\"]').click()")
    t = pg.text('#tl-bloc', conte='mapes setmanals')
    ok('No s\'han pogut carregar els mapes setmanals' in t, 'portada sense els mapes setmanals: ho diu', t)
    pg.ctx.close()


def sense_resposta(br, B, ok):
    """Un servidor que no contesta, ni tan sols amb un error."""
    ctx = br.new_context(viewport={'width': 390, 'height': 844}, service_workers='block', locale='ca-ES', timezone_id='Europe/Madrid')
    ctx.add_init_script("try{sessionStorage.setItem('portada-vista','1')}catch(e){}")
    p = ctx.new_page()
    p.clock.install(time=FA3)
    p.route(lambda u: not u.startswith(B), lambda r: r.abort())
    p.route(B + 'dades/actual.json', lambda r: None)
    p.goto(B + 'index.html', wait_until='commit')
    p.wait_for_timeout(3000)
    abans = p.evaluate(VISIBLE, '.estat-error')
    p.clock.run_for(31000)
    p.wait_for_timeout(1500)
    t = p.evaluate(VISIBLE, '.estat-error')
    ok(not abans and 'dades d\'avui' in t and not p.evaluate(VISIBLE, '#boto-gruix'), 'portada: si actual.json no contesta en 30 s, ho diu', '%s · %s' % (abans, t))
    ctx.close()
    # El butlletí d'allaus que no contesta: la rajola no desapareix, porta a l'ICGC
    ctx = br.new_context(viewport={'width': 390, 'height': 844}, service_workers='block', locale='ca-ES', timezone_id='Europe/Madrid')
    p = ctx.new_page()
    p.clock.install(time=FA3)
    p.route(lambda u: not u.startswith(B), lambda r: None if 'bpa.icgc.cat' in r.request.url else r.abort())
    p.goto(B + 'index.html', wait_until='commit')
    p.wait_for_selector('#resposta-dia:not(.espera)', state='attached', timeout=15000)
    p.wait_for_timeout(1500)
    p.clock.run_for(13000)
    v = p.evaluate("() => { const a = document.getElementById('rd-allaus'); return [a.hidden, a.classList.contains('esq-k'), a.href, a.textContent]; }")
    ok(v[:2] == [False, False] and v[2] == 'https://bpa.icgc.cat/' and 'butlletí de l\'ICGC' in v[3], 'portada: si el butlletí d\'allaus no contesta, la rajola porta a l\'ICGC', str(v))
    ctx.close()


def mapa_incomplet(br, B, ok):
    """Un mapa sense neu o sense cercles no pot passar per «no n'hi ha»: ho diu, i es refà quan torna la font."""
    png = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==')
    pg = Pagina(br, B, 'index.html', FA3, falla=r'mapa_neu[^/]*\.(webp|png)', dades={'geoserveis.icgc.cat': png})
    t = pg.text('.fons-ko', conte='capa de neu')
    ok('La capa de neu no s\'ha pogut carregar' in t and 'Torna-ho a provar' in t, 'portada: si la capa de neu no arriba, el mapa ho diu', t)
    pg.falla = None
    pg.p.evaluate("(document.querySelector('.fons-ko button') || { click: () => 0 }).click()")
    try:
        pg.p.wait_for_function("() => !document.querySelector('.fons-ko') && [...document.querySelectorAll('img.capa-neu')].some(i => i.naturalWidth > 1 && i.style.visibility !== 'hidden')", timeout=15000)
        be = True
    except Exception:
        be = False
    ok(be, 'portada: «Torna-ho a provar» torna a posar la neu', pg.text('.fons-ko', espera=False))
    pg.ctx.close()
    ara = dt.datetime.now(dt.timezone.utc).replace(microsecond=0, tzinfo=None)
    pg = Pagina(br, B, 'index.html', ara)
    t, g = pg.text('#mapa-falten', conte='Meteocat'), pg.text('#rd-gruix', conte='responen')
    ok('no responen' in t and 'no responen' in g, 'portada sense les estacions: ho diuen la nota del mapa i «Gruix ara»', '%s · %s' % (t, g))
    z = pg.cru('#zones-avui .za-nota', 'Meteocat')
    ok('hi falta el gruix de cada zona' in z, 'portada sense les estacions: «Zona per zona» diu que hi falta el gruix', z)
    pg.ctx.route('https://analisi.transparenciacatalunya.cat/**', estacions_xema(ara))
    pg.p.clock.run_for(41000)
    try:
        pg.p.wait_for_function("() => document.querySelectorAll('.xm-marca').length >= 5 && document.getElementById('mapa-falten').hidden", timeout=15000)
    except Exception:
        pass
    t = pg.text('#rd-gruix', conte='20')
    ok('20\xa0cm' in t.replace(' ', '\xa0') and not pg.text('#mapa-falten', espera=False), 'portada: quan les estacions tornen, els cercles i el gruix hi surten sols', t)
    pg.ctx.close()
    # El servidor no contesta res, ni un error: al cap de 25 s es diu a tots dos llocs, i 4 s després «Gruix ara» ja ho torna a provar
    pg = Pagina(br, B, 'index.html', ara)
    pg.ctx.route('https://analisi.transparenciacatalunya.cat/**', lambda r: None)
    pg.p.reload(wait_until='load')
    pg.p.wait_for_function('() => window.XemaMapa && window.insisteix')
    for _ in range(28):     # d'un en un, perquè el mapa engegui i demani les estacions al començament i no al final
        pg.p.clock.run_for(1000)
        pg.p.wait_for_timeout(50)
    t, g = pg.text('#mapa-falten', conte='Meteocat'), pg.text('#rd-gruix', conte='responen')
    ok('no responen' in t and 'no responen' in g, 'portada amb el Meteocat mut: abans de 30 s ho diuen la nota del mapa i «Gruix ara»', '%s · %s' % (t, g))
    pg.ctx.route('https://analisi.transparenciacatalunya.cat/**', estacions_xema(ara))
    pg.p.clock.run_for(5000)
    t = pg.text('#rd-gruix', conte='20')
    ok('20\xa0cm' in t.replace(' ', '\xa0'), 'portada amb el Meteocat mut: el gruix surt de seguida que torna', t)
    pg.ctx.close()


def teclat_mapa(br, B, ok):
    xema = estacions_xema(dt.datetime.now(dt.timezone.utc).replace(microsecond=0, tzinfo=None))
    ctx = br.new_context(viewport={'width': 1440, 'height': 900}, service_workers='block')
    p = ctx.new_page()
    p.route(lambda u: not u.startswith(B), lambda r: r.abort())
    p.route('https://analisi.transparenciacatalunya.cat/**', xema)
    p.goto(B + 'index.html')
    p.wait_for_selector('.xm-marca', state='attached', timeout=20000)
    p.wait_for_timeout(2500)
    # Els noms surten al títol de la marca («Mig · 20 cm»). DG i Z9, que sempre hi han de sortir, no hi són perquè la llista d'estacions no les porta
    parades = "() => [...document.querySelectorAll('.xm-marca')].filter(e => e.tabIndex === 0).map(e => e.title.split(' ')[0])"
    actiu = "() => (document.activeElement.title || '').split(' ')[0]"
    ok(p.locator('.xm-marca').count() == 5 and len(p.evaluate(parades)) == 1, 'mapa amb teclat: les estacions són una sola parada', p.evaluate(parades))
    p.evaluate("() => [...document.querySelectorAll('.xm-marca')].find(e => e.title.startsWith('Mig')).focus()")
    y = p.evaluate('scrollY')
    for tecla, on in (('ArrowRight', 'Est'), ('ArrowRight', 'Est'), ('ArrowLeft', 'Mig'), ('ArrowUp', 'Nord'), ('ArrowDown', 'Mig'), ('ArrowDown', 'Sud')):
        p.keyboard.press(tecla)
        p.wait_for_timeout(400)
        ok(p.evaluate(actiu) == on, 'mapa amb teclat: %s porta a «%s»' % (tecla, on), p.evaluate(actiu))
    ok(p.evaluate(parades) == ['Sud'] and abs(p.evaluate('scrollY') - y) < 2, 'mapa amb teclat: la parada és on s\'ha arribat i la pàgina no es mou', p.evaluate(parades))
    p.keyboard.press('Enter')
    p.wait_for_selector('.xm-pop', timeout=5000)
    p.keyboard.press('Escape')
    p.wait_for_timeout(600)
    ok(p.locator('.xm-pop').count() == 0 and p.evaluate(actiu) == 'Sud', 'mapa amb teclat: Escapada tanca la fitxa i torna a l\'estació', p.evaluate(actiu))
    ctx.close()


def dues_setmanes(d):
    """La temporada en curs de swe_alta.json, amb dues setmanes com a mínim: a l'octubre encara en té una i les proves en comparen dues."""
    any_ = max(d['temporades'])
    t = d['temporades'][any_]
    while len(t['dies']) < 2:
        t['dies'].append(str(dt.date.fromisoformat(t['dies'][-1]) + dt.timedelta(7)) if t['dies'] else '%s-10-01' % any_)
    return t


def aigua_zones(br, B, ok):
    """Els núvols deixen l'Aran sense estimació l'última setmana: les barres comparen totes les zones la setmana d'abans, i ho diuen."""
    TOT, ARAN = "Tota l'àrea", 'Aran - Franja Nord de la Pallaresa'
    for buida in (True, False):
        d = llegeix('dades/swe_alta.json')
        t = dues_setmanes(d)
        vist = {}
        for k, (z, s) in enumerate(sorted(t['zones'].items())):
            # Dues setmanes inventades: a la primera mana l'Aran; a la segona ha nevat a tot arreu
            for camp in s:
                s[camp] = [0] * len(t['dies'])
            s['mm'][-2:] = [40 if z == ARAN else 2 + k, None if buida and z == ARAN else 60 + k]
            vist[z] = [v and v * d['arees_km2'][z] / 1000 for v in s['mm'][-2:]]
        i = 0 if buida else 1
        zones = {z: v[i] for z, v in vist.items() if z != TOT}
        mes = max(zones, key=zones.get)
        dia = [dt.date.fromisoformat(x).day for x in t['dies'][-2:]]
        for pre, setmana in (('', 'setmana del %d '), ('es/', 'semana del %d '), ('en/', 'week of %d ')):
            q = '%shidrologia, %s: ' % (pre, 'una zona sense estimació' if buida else 'totes les zones')
            pg = Pagina(br, B, pre + 'hidrologia.html', FA3, dades={'dades/swe_alta.json': json.dumps(d)}, ample=1280)
            pg.p.wait_for_function("() => /\\d/.test(document.getElementById('n-barres').textContent)", timeout=30000)
            pg.p.wait_for_timeout(600)
            net = lambda s: re.sub(r'\s+', ' ', pg.p.evaluate('(s) => document.querySelector(s).textContent', s))
            f, n = net('#f-barres'), re.sub(r"de l'(11?) ", r'del \1 ', net('#n-barres'))      # «de l'11 febr.» també val
            ok(mes in f and '(%d %%' % round(100 * zones[mes] / sum(zones.values())) in f, q + 'la zona amb més aigua', f)
            ok(setmana % dia[i] in n.split('. ')[0] + ' ' and (setmana % dia[1] in n) and ('dalt' in n or 'arriba' in n or 'above' in n) == buida, q + 'de quina setmana és', n)
            # En una línia pròpia: en anglès la frase d'abans no acaba en punt i es llegien enganxades
            linies = [x for x in pg.p.evaluate("() => document.getElementById('n-barres').innerText").split('\n') if x.strip()]
            ok(len(linies) == (2 if buida else 1), q + 'cada frase de la nota a la seva línia', ' / '.join(linies))
            fila = net('#c-taula tr[data-z="%s"] td:nth-child(2)' % ARAN)
            ok(bool(re.search(r'hm³ ?%d ' % dia[0], fila)) == buida, q + 'la data de la zona a la taula', fila)
            pg.ctx.close()


def validacio_caiguda(br, B, ok):
    """Sense un dels fitxers de resultats, Validació ho diu i amaga el que en depèn; la resta es continua llegint."""
    PENDENT = """() => [...document.querySelectorAll('main *')].filter((e) => !e.children.length && /Calculant|Calculando|Calculating|undefined|NaN/.test(e.textContent) && !e.closest('script, style, [hidden]')).map((e) => e.id + ': ' + e.textContent.slice(0, 60))"""
    for pre in ('', 'es/', 'en/'):
        for falla, avis, grafics in ((r'/dades/validacio\.json', '#v-avis', 0), (r'/dades/validacio_productes\.json', '#t-productes', 6)):
            q = '%svalidacio sense %s: ' % (pre, falla.split('/')[-1].replace('\\', ''))
            pg = Pagina(br, B, pre + 'validacio.html', FA3, falla=falla)
            boto = pg.text(avis + ' .carregant.error button')
            ok(bool(boto), q + "ho diu i es pot tornar a provar", pg.text(avis, False))
            pg.p.wait_for_timeout(1500)
            vistos = pg.p.evaluate("() => [...document.querySelectorAll('main .grafic canvas')].filter((c) => c.offsetParent !== null).length")
            ok(vistos == grafics, q + 'gràfics a la vista', '%s en lloc de %s' % (vistos, grafics))
            queden = pg.p.evaluate(PENDENT)
            ok(not queden, q + 'cap text a mig calcular', queden)
            pg.ctx.close()


def aigua_tria(br, B, ok):
    """Hidrologia: la nota de les barres parla de la zona triada, la tria es conserva, el 29 de febrer no corre els dies i un volum nul no surt."""
    ARAN = 'Aran - Franja Nord de la Pallaresa'
    d = llegeix('dades/swe_alta.json')
    t = dues_setmanes(d)
    for k, (z, s) in enumerate(sorted(t['zones'].items())):
        for camp in s:
            s[camp] = [0] * len(t['dies'])
        s['mm'][-2:] = [40 if z == ARAN else 2 + k, None if z == ARAN else 60 + k]
    abans, ultima = [dt.date.fromisoformat(x).day for x in t['dies'][-2:]]
    # L'ACA, amb el volum d'un embassament buit l'últim dia (el camp no hi és, com fa el servidor)
    avui = dt.datetime.now(dt.timezone.utc).date()
    emb = re.findall(r"'(Embassament [^']+)'", open(os.path.join(ARREL, 'hidrologia.js'), encoding='utf-8').read())[:5]
    aca = [dict({'dia': '%sT00:00:00.000' % (avui - dt.timedelta(n)), 'estaci': e, 'percentatge_volum_embassat': '60'}, **({} if n == 0 and e == emb[3] else {'volum_embassat': '60'})) for n in (2, 1, 0) for e in emb]
    pg = Pagina(br, B, 'hidrologia.html#zona=Aran%20-%20Franja%20Nord%20de%20la%20Pallaresa&unitats=mm', FA3, dades={'dades/swe_alta.json': json.dumps(d), 'gn9e-3qhr.json': json.dumps(aca)}, ample=1280)
    net = lambda s: re.sub(r'\s+', ' ', pg.p.evaluate('(s) => document.querySelector(s).textContent', s))
    tria = lambda: pg.p.evaluate("() => ['h-zona', 'h-temp', 'h-unitat'].map((i) => document.getElementById(i).value)")
    pinta = lambda: (pg.p.wait_for_function("() => /\\d/.test(document.getElementById('n-barres').textContent)", timeout=30000), pg.p.wait_for_timeout(600))
    pinta()
    ok(tria()[0] == ARAN and tria()[2] == 'mm', "hidrologia: l'enllaç amb la zona i les unitats les obre", str(tria()))
    n = net('#n-barres')
    ok('%d ' % abans in n and 'setmana del %d ' % ultima not in n, "hidrologia: amb l'Aran triat, la nota de les barres no parla d'una setmana que l'Aran no té", n)
    e = net('#k-emb') + ' ' + net('#k-emb-d')
    ok('60' in e and 'NaN' not in e and str((avui - dt.timedelta(1)).day) in e, "hidrologia: el dia amb el volum buit d'un embassament no surt", e)
    # La tria és a l'adreça: en recarregar no es perd
    pg.p.select_option('#h-temp', '2022')
    pg.p.select_option('#h-unitat', 'hm3')
    pg.p.reload(wait_until='load')
    pinta()
    ok(tria() == [ARAN, '2022', 'hm3'], 'hidrologia: en recarregar es conserven la zona, la temporada i les unitats', str(tria()))
    # Enrere: torna la tria d'abans, i el que hi ha pintat també
    pg.p.evaluate("() => { location.hash = '#metode'; }")
    pg.p.wait_for_timeout(400)
    pg.p.select_option('#h-zona', 'Pallaresa')
    pg.p.go_back()
    ok(ARAN in pg.text('#r-zona', conte=ARAN) and tria()[0] == ARAN, "hidrologia: en tornar enrere, la pàgina ensenya la zona del selector", net('#r-zona') + ' / ' + tria()[0])
    # 2023-24 té 29 de febrer: el pic dibuixat és el dia que diu la frase i el que hi ha a les dades (sortia un dia tard)
    s = llegeix('dades/clima/temporada_2023.json')['era5']["Tota l'àrea"]['swe']
    pic = dt.date(2023, 10, 1) + dt.timedelta(max(range(len(s)), key=lambda k: s[k] or 0))
    dia = '%d %s' % (pic.day, MESOS[pic.month - 1][:3])
    pg.p.evaluate("() => { for (const [i, v] of [['h-zona', \"Tota l'àrea\"], ['h-temp', '2023']]) { const e = document.getElementById(i); e.value = v; e.dispatchEvent(new Event('change')); } document.getElementById('g-corba').scrollIntoView(); }")
    pg.p.wait_for_function("() => { const c = window.Chart && Chart.getChart('g-corba'); return c && c.data.datasets.at(-1).label === '2023-24'; }", timeout=20000)
    g = pg.p.evaluate("() => { const c = Chart.getChart('g-corba').data, d = c.datasets.at(-1).data; return c.labels[d.indexOf(Math.max(...d.filter((x) => x != null)))]; }")
    ok(g[:len(dia)] == dia and dia in net('#f-corba'), 'hidrologia: amb un 29 de febrer, el pic surt el dia que toca (%s)' % dia, g + ' / ' + net('#f-corba'))
    pg.ctx.close()


def obre_portada(br, B, ample, xema, tactil=False):      # «/» i no «/index.html»: és l'adreça de qui hi entra
    ctx = br.new_context(viewport={'width': ample, 'height': 900}, service_workers='block', locale='ca-ES', **({'has_touch': True, 'is_mobile': True} if tactil else {}))
    ctx.add_init_script("try { sessionStorage.setItem('portada-vista', '1'); localStorage.setItem('app-avis', 'no'); } catch (e) {}")
    p = ctx.new_page()
    p.route(lambda u: not u.startswith(B), lambda r: r.abort())
    p.route('https://analisi.transparenciacatalunya.cat/**', xema)
    p.goto(B)
    p.wait_for_function("document.querySelectorAll('path.zona-contorn').length > 6 && document.querySelector('#sel-zona').options.length > 5", timeout=20000)
    return ctx, p


def quiet(p, js, ms=700):
    """Espera que el que dona js (una posició) no canviï durant ms: amb la màquina carregada, les animacions duren més."""
    p.wait_for_function("""([js, ms]) => { const v = JSON.stringify(eval(js)), q = window.QUIET;
      if (!q || q.v !== v || q.js !== js) { window.QUIET = { v, js, t: performance.now() }; return false; } return performance.now() - q.t > ms; }""", arg=[js, ms], timeout=20000)


def gestos_estacions(br, B, ok):
    """Els últims 15 dies d'una estació: el gràfic és el de l'estació del títol, i en triar-la es veu (29-12-2026)."""
    ara, tardes, rete = dt.datetime.now(dt.timezone.utc).replace(microsecond=0, tzinfo=None), [], []
    xema = estacions_xema(ara)

    def lenta(r):       # la primera sèrie de 15 dies de l'estació «Mig» no arriba fins que la prova ho diu
        u = unquote(r.request.url)
        if 'max(data_lectura)' in u:
            return r.fulfill(json=[{'codi_estacio': c, 'ultima': ara.isoformat()} for c in CREU])
        if "codi_estacio='" in u:
            codi = re.search(r"codi_estacio='(\w+)'", u).group(1)
            files = [{'codi_variable': '38', 'valor_lectura': str(10 if codi == 'Z1' else 77), 'data_lectura': (ara - dt.timedelta(hours=i)).isoformat() + '.000', 'codi_estat': 'V'} for i in range(48, 0, -1)]
            if codi == 'Z1' and rete and not tardes:
                return tardes.append((r, files))
            return r.fulfill(json=files)
        if 'codi_estacio in' in u and 'codi_variable' in u:
            return r.fulfill(json=[{'codi_estacio': c, 'codi_variable': '38', 'valor_lectura': '20', 'data_lectura': (ara - dt.timedelta(minutes=30 * i)).isoformat() + '.000', 'codi_estat': 'V'} for c in CREU for i in range(1, 100)])
        return xema(r)

    ctx, p = obre_portada(br, B, 390, lenta, True)
    p.evaluate("document.getElementById('tab-xema').click()")
    p.wait_for_selector('#x-files tr[data-codi="Z2"]', timeout=20000)
    p.wait_for_timeout(1000)      # la primera estació de la taula es tria sola
    rete.append(1)
    p.evaluate("document.querySelector('#x-files tr[data-codi=\"Z3\"]').click()")
    p.wait_for_timeout(300)
    p.evaluate("document.querySelector('#x-files tr[data-codi=\"Z1\"]').click()")
    p.wait_for_function("document.querySelector('#x-titol').textContent.startsWith('Mig')")
    p.wait_for_timeout(500)
    p.evaluate("document.querySelector('#x-files tr[data-codi=\"Z2\"]').click()")
    dada = "() => { const g = window.Chart && Chart.getChart('x-graf'); return g ? g.data.datasets[0].data.at(-1).y : null; }"
    p.wait_for_function("(%s)() === 77" % dada, timeout=10000)
    ok(len(tardes) == 1, 'últims 15 dies: la prova reté la primera sèrie', len(tardes))
    for r, files in tardes:
        r.fulfill(json=files)
    p.wait_for_timeout(1500)
    ok(p.evaluate(dada) == 77 and p.evaluate("document.querySelector('#x-titol').textContent").startswith('Oest'), 'últims 15 dies: el gràfic és el de l\'estació del títol', p.evaluate(dada))
    ok(p.evaluate("(() => { const r = document.querySelector('#x-graf').getBoundingClientRect(); return r.top >= -5 && r.bottom <= innerHeight + 5; })()"), 'últims 15 dies: en tocar una estació de la taula es veu el gràfic')
    ctx.close()


def gestos_zona(br, B, ok):
    """L'adreça recorda la zona que es veu, i ni el mapa ni la pàgina salten en triar-la (29-12-2026)."""
    # 1. La zona triada al mapa queda a l'adreça, el mapa no es mou sota el punter i Clima s'obre amb la mateixa zona
    ctx, p = obre_portada(br, B, 1440, estacions_xema(dt.datetime.now(dt.timezone.utc).replace(microsecond=0, tzinfo=None)))
    p.evaluate("document.getElementById('mapa-int').scrollIntoView({ block: 'center', behavior: 'instant' })")
    p.wait_for_timeout(1500)
    y = p.evaluate("document.getElementById('mapa-int').getBoundingClientRect().top")
    p.evaluate("""() => { const e = document.querySelectorAll('path.zona-contorn')[2];      
      e.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 700, clientY: 400 })); }""")
    p.wait_for_function("document.getElementById('sel-zona').selectedIndex > 0")
    dy = p.evaluate("document.getElementById('mapa-int').getBoundingClientRect().top") - y
    zona = p.evaluate("document.getElementById('sel-zona').value")
    ok('zona=' + zona in unquote(p.url), 'clic en una zona del mapa: l\'adreça la recorda', unquote(p.url))
    ok(abs(dy) < 2, 'clic en una zona del mapa: el mapa no es mou sota el punter', dy)
    ok(unquote(p.evaluate("document.getElementById('avanc-clima').href")).endswith('clima.html#zona=' + zona), 'clic en una zona del mapa: «Clima i tendències» s\'obre amb la mateixa zona')
    # 2. Amb una zona triada, «enrere» des d'un enllaç intern torna on era
    p.evaluate("document.getElementById('zones-avui').scrollIntoView({ block: 'center', behavior: 'instant' })")
    p.wait_for_timeout(600)
    abans = p.evaluate('scrollY')
    p.evaluate("location.hash = '#mapa-neu'")
    p.wait_for_function('(y) => Math.abs(scrollY - y) > 200', arg=abans, timeout=8000)
    quiet(p, 'scrollY')
    p.go_back()
    try:
        p.wait_for_function('(y) => Math.abs(scrollY - y) < 40', arg=abans, timeout=8000)
    except Exception:
        pass
    p.wait_for_timeout(1200)      # i s'hi ha de quedar
    ok(abs(p.evaluate('scrollY') - abans) < 40 and 'zona=' in p.url, 'amb una zona triada, «enrere» torna on era', '%s i era %s' % (p.evaluate('scrollY'), abans))
    # 3. Triar una altra zona al cercador no torna a carregar la portada
    p.evaluate("window.MARCA = 1")
    p.keyboard.press('/')
    p.wait_for_selector('.cr-r', timeout=10000)
    p.keyboard.type('Aran')
    p.wait_for_function("[...document.querySelectorAll('.cr-r')].some((a) => /#zona=Aran/.test(a.getAttribute('href')))", timeout=10000)
    p.evaluate("[...document.querySelectorAll('.cr-r')].find((a) => /#zona=Aran/.test(a.getAttribute('href'))).click()")
    try:
        p.wait_for_function("document.getElementById('sel-zona') && document.getElementById('sel-zona').value.startsWith('Aran')", timeout=8000)
    except Exception:
        pass
    p.wait_for_timeout(500)
    ok(p.evaluate("window.MARCA === 1 && document.getElementById('sel-zona').value.startsWith('Aran')") and 'zona=Aran' in p.url, 'zona triada al cercador des de la portada: no es torna a carregar', p.url)
    p.reload()
    p.wait_for_function("document.getElementById('sel-zona').value.startsWith('Aran')", timeout=15000)
    ok(True, 'recarregar conserva la zona')
    # 4. L'historial no pot dir «mapa gran» amb el mapa petit
    p.evaluate("history.replaceState({ mg: 1 }, '')")
    p.reload()
    p.wait_for_timeout(800)
    ok(not p.evaluate("history.state && history.state.mg"), 'en tornar a la portada, l\'historial no diu «mapa gran»')
    ctx.close()
    # 5. Al mòbil, «Fitxa de la zona» surt del full d'un punt (i del mapa gran), que tenen la seva entrada a l'historial
    for gran in (False, True):
        ctx, p = obre_portada(br, B, 390, estacions_xema(dt.datetime.now(dt.timezone.utc).replace(microsecond=0, tzinfo=None)), True)
        p.evaluate("location.hash = '#zona=Prepirineu'")
        p.wait_for_function("document.getElementById('sel-zona').value === 'Prepirineu'", timeout=8000)
        p.evaluate("document.getElementById('mapa-int').scrollIntoView({ block: 'center', behavior: 'instant' })")
        p.wait_for_timeout(800)
        if gran:
            p.evaluate("document.querySelector('#mapa-int .mg-obre').click()")
            p.wait_for_timeout(800)
        quiet(p, "(() => { const r = document.querySelectorAll('path.zona-contorn')[6].getBoundingClientRect(); return [r.left, r.top, r.width]; })()", 1200)
        # Un punt de ben endins d'una altra zona (el contorn també rep el toc, i pot caure fora)
        x, y = p.evaluate("""() => { const zones = [...document.querySelectorAll('path.zona-contorn')], c = document.getElementById('mapa-int').getBoundingClientRect();
          for (let y = c.top + 90; y < Math.min(c.bottom, innerHeight - 80) - 40; y += 6) { for (let x = c.left + 20; x < c.right - 80; x += 6) { const e = document.elementFromPoint(x, y), n = zones.indexOf(e);
            if (n >= 0 && n < 6 && [[-9, 0], [9, 0], [0, -9], [0, 9]].every((d) => document.elementFromPoint(x + d[0], y + d[1]) === e)) { return [x, y]; } } } return [0, 0]; }""")
        p.touchscreen.tap(x, y)
        p.wait_for_selector('.punt-zbtn', timeout=10000)
        p.wait_for_timeout(600)
        p.evaluate("document.querySelector('.punt-zbtn').click()")
        p.wait_for_function("document.getElementById('sel-zona').value !== 'Prepirineu'", timeout=8000)
        p.wait_for_timeout(1500)
        if gran:        # el mapa gran continua obert, enquadrat a la zona: en tancar-lo, l'adreça ja l'ha de dir
            p.evaluate("document.querySelector('.mg-tanca').click()")
            p.wait_for_timeout(1200)
        diu = [p.evaluate("document.getElementById('sel-zona').value"), unquote(p.url).split('#')[-1], p.evaluate("!(history.state && (history.state.fa || history.state.mg))")]
        ok(diu[0] != 'Prepirineu' and diu[1:] == ['zona=' + diu[0], True], 'mòbil%s: «Fitxa de la zona» també queda a l\'adreça' % (', mapa gran' if gran else ''), diu)
        ctx.close()


def main():
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Silenci, directory=ARREL))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    B, res = 'http://127.0.0.1:%d/' % srv.server_port, []

    def ok(be, nom, detall=''):
        res.append(be)
        print(('  bé   ' if be else '  MAL  ') + nom + ('' if be else ' · «%s»' % detall), flush=True)

    def passa(prova):
        with sync_playwright() as pw:
            br = pw.chromium.launch(**({'executable_path': CHROMIUM} if os.path.exists(CHROMIUM) else {}))
            try:
                prova(br, B, ok)
            except Exception as e:
                ok(False, prova.__name__, repr(e)[:300])
            br.close()

    with ThreadPoolExecutor(3) as ex:
        list(ex.map(passa, (edat, portada, errors, giny_i_panell, nuvols, sense_dades, sense_resposta, mapa_incomplet, gestos_estacions, gestos_zona, imatge_nova, entrada, enllac_nevada, comparador_mobil, enllac_seccio, teclat_mapa, butlleti_ple, butlleti_est, cronica_est, stories_petites, cronica_xarxa, aigua_zones, aigua_tria, validacio_caiguda)))
    print('%d de %d proves bé.' % (sum(res), len(res)))
    return 0 if all(res) else 1


if __name__ == '__main__':
    sys.exit(main())
