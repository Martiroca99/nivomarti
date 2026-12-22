#!/usr/bin/env python3
"""Dades velles, errors de càrrega i textos: el que ha de veure la gent quan alguna cosa no és com sempre.

Amb el rellotge canviat i fitxers que fallen a propòsit, comprova que:
  - una dada de més de 10 dies (o de fora de temporada) ho diu a la portada, les fitxes, Clima, Hidrologia, el giny i el panell,
    i una de recent no;
  - Clima i el giny diuen clarament que no han pogut carregar les dades (i el giny ensenya l'última desada, amb la data);
  - una zona amb més de la meitat tapada no es compara amb altres dies ni surt com la més nevada;
  - no surt mai «0 %» on hi ha neu, ni codis d'error, ni «la més seca»;
  - la pantalla d'entrada surt a la primera visita del dia i no a la segona.
Les xifres surten de les dades del repositori: la prova no depèn del dia que es passa.

Ús:  python .github/scripts/prova_estats.py      (cal: pip install playwright && playwright install chromium)
"""
import datetime as dt, functools, http.server, json, os, re, sys, threading
from concurrent.futures import ThreadPoolExecutor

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
                return r.fulfill(status=200, content_type='application/json', body=v)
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
    for ruta, sel in (('index.html', '#estat .avis[data-avis-dada]'), ('muntanya.html', '#tria .avis[data-avis-dada]'), ('hidrologia.html', '#reserva .avis[data-avis-dada]'),
                      ('clima.html', '#context .avis[data-avis-dada]'), ('cims/pica-estats.html', '.ll-pag > .avis')):
        for ara, vol in ((FA30, 'de fa %d dies' % N if VELLA else 'Fora de temporada'), (ESTIU, 'Fora de temporada'), (FA3, '')):
            pg = Pagina(br, B, ruta, ara)
            if vol:
                t = pg.text(sel, conte=vol)
                ok(vol in t and DATA_CA in t, '%s, %s: avís d\'edat' % (ruta, ara.date()), t)
            else:
                pg.p.wait_for_timeout(1500)
                t = pg.text(sel, espera=False)
                ok(t == '', '%s: dada recent, sense avís' % ruta, t)
            pg.p.close(); pg.ctx.close()
    for idi, vol in (('es', 'de hace %d días' % N if VELLA else 'Fuera de temporada'), ('en', '%d days ago' % N if VELLA else 'Out of season')):
        pg = Pagina(br, B, idi + '/index.html', FA30)
        t = pg.text('#estat .avis[data-avis-dada]', conte=vol)
        ok(vol in t, 'portada %s: avís d\'edat' % idi, t)
        pg.ctx.close()


def portada(br, B, ok):
    pg = Pagina(br, B, 'index.html', FA30)
    t = pg.text('#ra-quan', conte='fa %d dies' % N)
    ok(t.startswith(DATA_CA), 'resum de la portada: comença per la data', t)
    t = pg.text('#ra-frase', conte='era la zona')
    ok('era la zona' in t and 'és la zona' not in t, 'resum de la portada: en passat', t)
    t = pg.cru('#rank-nota', 'nevada')
    ok('La menys nevada: ' in t and 'seca' not in t, 'rànquing: «la menys nevada»', t)
    pg.ctx.close()
    # Una zona mig tapada: ni comparació amb altres dies ni «la més nevada»
    pg = Pagina(br, B, 'index.html', FA3, dades={'dades/actual.json': te(zona_tapada=TER)})
    t = pg.text('#ra-frase', conte='zona més nevada')
    ok('Ter' not in t and 'més nevada' in t, 'zona tapada: no surt com la més nevada', t)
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
        list(ex.map(passa, (edat, portada, errors, giny_i_panell, entrada)))
    print('%d de %d proves bé.' % (sum(res), len(res)))
    return 0 if all(res) else 1


if __name__ == '__main__':
    sys.exit(main())
