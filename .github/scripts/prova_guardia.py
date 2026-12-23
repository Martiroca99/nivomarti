"""Prova del guardià (revisio/guardia.py) amb un GitHub de mentida: què compta com l'actualització del dia i què llança.

No fa cap petició ni llança res de debò.   python3 .github/scripts/prova_guardia.py
"""
import contextlib
import datetime as dt
import io
import json
import os
import sys

ARREL = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path.insert(0, os.path.join(ARREL, 'revisio'))
import guardia as G  # noqa: E402

errors = []


def mira(nom, val, esperat):
    ok = val == esperat
    print(('ok    ' if ok else 'ERROR ') + nom + ('' if ok else ': %r, i havia de ser %r' % (val, esperat)))
    if not ok:
        errors.append(nom)


class Github:
    """Execucions per workflow (la més nova primer). En llançar l'actualització, encadena la revisió com fa GitHub."""
    def __init__(self, ara, runs):
        self.ara, self.runs, self.llancats = ara, {}, []
        for fitxer, _, _ in G.TASQUES:   # per defecte, tot el que no és la prova ja ha corregut fa una estona
            self.runs[fitxer] = [self.run('schedule', ara - dt.timedelta(minutes=5))]
        for fitxer, llista in runs.items():
            self.runs[fitxer] = [self.run(*x) for x in llista]

    def run(self, event, quan, estat='completed', final='success'):
        return {'event': event, 'created_at': quan.strftime('%Y-%m-%dT%H:%M:%SZ'), 'status': estat,
                'conclusion': final if estat == 'completed' else None, 'html_url': 'https://exemple/' + event}

    def gh(self, *args, dades=None):
        assert args[:2] == ('-X', 'POST') and args[2].endswith('/dispatches'), args
        fitxer = args[2].split('/')[-2]
        self.llancats.append(fitxer)
        self.ara += dt.timedelta(minutes=2)
        self.runs[fitxer].insert(0, self.run('workflow_dispatch', self.ara))
        if fitxer == 'actualitza.yml':
            self.runs['revisio.yml'].insert(0, self.run('workflow_run', self.ara + dt.timedelta(minutes=1)))


def guardia(github, estacions=lambda: {'noves': [], 'en_curs': []}):
    """Executa el guardià sencer a l'hora de `github` i torna (workflows llançats en aquesta passada, informe)."""
    class Rellotge(dt.datetime):
        @classmethod
        def now(cls, tz=None):
            return github.ara

    abans = len(github.llancats)
    G.dt = type('dt', (), {'datetime': Rellotge, 'timedelta': dt.timedelta, 'timezone': dt.timezone})
    G.time = type('time', (), {'time': staticmethod(lambda: 0), 'sleep': staticmethod(lambda s: None)})
    G.gh, G.execucions = github.gh, lambda fitxer: github.runs[fitxer]
    G.publicacio = lambda prova: (True, 'publicació al dia')
    G.workflows_fallats = lambda: []
    G.avisos_captures = G.avisos_visitants = lambda: ([], None)
    G.estacions = type('estacions', (), {'informe': staticmethod(estacions)})
    sortida, argv = io.StringIO(), sys.argv
    sys.argv = ['guardia.py']
    try:
        with contextlib.redirect_stdout(sortida):
            G.main()
    finally:
        sys.argv = argv
    text = sortida.getvalue().split('=====GUARDIA_JSON=====')[1].split('=====FI_GUARDIA_JSON=====')[0]
    return github.llancats[abans:], json.loads(text)


def hora(h, m, dia=23):
    return dt.datetime(2026, 12, dia, h, m, tzinfo=dt.timezone.utc)


# El cas del 23-12-2026: un canvi de codi fusionat a les 04:48 UTC no és l'actualització del dia
g = Github(hora(5, 42), {'actualitza.yml': [('push', hora(4, 48)), ('schedule', hora(13, 52, 22))],
                         'revisio.yml': [('workflow_run', hora(4, 49))]})
llancats, informe = guardia(g)
mira('un push de matinada no compta: es llança l\'actualització', llancats, ['actualitza.yml'])
mira('s\'espera la revisió encadenada, no la d\'abans', [x for x in informe['llancats'] if x.startswith('revisio.yml: encadenada')] != [], True)
mira('sense errors', informe['errors'], [])
mira('una segona passada el mateix matí no la torna a llançar', guardia(g)[0], [])

# Un push després de l'actualització no l'amaga
g = Github(hora(6, 30), {'actualitza.yml': [('push', hora(6, 10)), ('workflow_dispatch', hora(5, 42))]})
mira('ja llançada, amb un push posterior: no es repeteix', guardia(g)[0], [])

# L'horari de GitHub compta, i també una execució en marxa
g = Github(hora(7, 30), {'actualitza.yml': [('schedule', hora(6, 7))]})
mira('l\'horari de GitHub compta', guardia(g)[0], [])
g = Github(hora(5, 42), {'actualitza.yml': [('workflow_dispatch', hora(5, 40), 'in_progress')]})
mira('en marxa: no se\'n llança una altra', guardia(g)[0], [])

# La d'ahir al migdia no compta per avui
g = Github(hora(5, 42), {'actualitza.yml': [('schedule', hora(13, 52, 22))]})
mira('la d\'ahir no compta per avui', guardia(g)[0], ['actualitza.yml'])

# Les estacions amb lectures estranyes surten a l'informe sense ser cap error; si la XEMA no respon, sí que ho és
g = Github(hora(7, 30), {})
informe = guardia(g, lambda: {'noves': ['Boí (2.537 m): prova'], 'en_curs': []})[1]
mira('una estació estranya no és un error', (informe['estacions']['noves'], informe['errors']), (['Boí (2.537 m): prova'], []))


def sense_xarxa():
    raise OSError('sense xarxa')


mira('sense XEMA, la resta de l\'informe surt igual', [x[:11] for x in guardia(g, sense_xarxa)[1]['errors']], ['[estacions]'])

if errors:
    sys.exit('%d proves fallades' % len(errors))
print('Tot bé.')
