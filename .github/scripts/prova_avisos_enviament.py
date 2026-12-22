"""Prova, sense xarxa, la publicació del servidor d'avisos (scripts/avisos_servidor.py) amb una API de Cloudflare simulada
i l'enviament per tandes i els reintents de scripts/avisos.py."""
import datetime as dt
import json
import os
import re
import sys
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ARREL = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ARREL, 'scripts'))
errors = []
E = {'bd': [], 'sub': None, 'crides': [], 'env': [], 'ntfy': [], 'cau': 0, 'clau': 'CLAU1', 'puja': b'', 'tr': 0}
TOKEN = 'token-de-prova'


def mira(nom, bo, detall=''):
    print(('ok    ' if bo else 'ERROR ') + nom + ('' if bo else ': %r' % (detall,)))
    if not bo:
        errors.append(nom)


class S(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def torna(self, estat, cos):
        b = json.dumps(cos).encode()
        self.send_response(estat)
        self.send_header('Content-Length', str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def fes(self):
        cos = self.rfile.read(int(self.headers.get('Content-Length') or 0))
        p, m = self.path, self.command
        if p.startswith('/api/'):
            if self.headers['Authorization'] != 'Bearer ' + TOKEN:
                return self.torna(403, {'errors': [{'code': 10000, 'message': 'Authentication error'}]})
            E['crides'].append((m, p, cos if len(cos) < 500 else b''))
            r = None
            if p == '/api/accounts':
                r = [{'id': 'C1'}]
            elif p.startswith('/api/accounts/C1/d1/database'):
                if m == 'POST':
                    E['bd'].append({'name': json.loads(cos)['name'], 'uuid': 'BD1'})
                    r = E['bd'][-1]
                else:
                    r = E['bd']
            elif p == '/api/accounts/C1/workers/subdomain':
                if m == 'PUT':
                    nom = json.loads(cos)['subdomain']
                    if nom == 'laneuenxifres':
                        return self.torna(409, {'errors': [{'code': 10031, 'message': 'taken'}]})
                    E['sub'] = nom
                elif not E['sub']:
                    return self.torna(404, {'errors': [{'code': 10007, 'message': 'no subdomain'}]})
                r = {'subdomain': E['sub']}
            elif p == '/api/accounts/C1/workers/scripts/avisos-neu':
                E['puja'] = cos
            return self.torna(200, {'result': r})
        if p == '/clau':
            return self.torna(200, {'clau': E['clau']})
        if p == '/ntfy':
            E['ntfy'].append(json.loads(cos))
            return self.torna(200, {})
        if self.headers['Authorization'] != 'Bearer ' + SRV.clau_envia(TOKEN):
            return self.torna(401, {'error': 'clau'})
        if p == '/estat':
            return self.torna(200, {'subscripcions': 7})
        j = json.loads(cos)
        if E['cau'] and j.get('despres'):       # cau a la segona tanda
            E['cau'] -= 1
            return self.torna(500, {'error': 'intern'})
        E['env'].append((j['tema'], j.get('despres') or 0))
        return self.torna(200, {'enviats': 15, 'morts': 0, 'errors': 0, 'seguent': 15 if not j.get('despres') else None})
    do_GET = do_POST = do_PUT = fes


h = ThreadingHTTPServer(('127.0.0.1', 0), S)
threading.Thread(target=h.serve_forever, daemon=True).start()
BASE = 'http://127.0.0.1:%d' % h.server_port
os.environ.update(CLOUDFLARE_API=BASE + '/api', AVISOS_URL='', AVISOS_ESPERA='0', NTFY_SERVIDOR=BASE + '/ntfy')
import avisos as A              # noqa: E402
import avisos_servidor as SRV   # noqa: E402

tmp = tempfile.mkdtemp()
SRV.FITXER = os.path.join(tmp, 'avisos-servidor.json')
A.ESPERA = 0

# ---------- 1. Publicació ----------
os.environ.pop('CLOUDFLARE_API_TOKEN', None)
SRV.main()
mira('sense secret no fa res i no falla', not E['crides'] and not os.path.exists(SRV.FITXER))
real = json.load(open(os.path.join(ARREL, 'dades', 'avisos-servidor.json')))      # el web el demana sempre: si falta, dona un 404
mira('el fitxer del web existeix i, si és actiu, porta adreça i clau', isinstance(real.get('actiu'), bool) and (not real['actiu'] or (real.get('url') and real.get('clau'))), real)
json.dump({'actiu': False}, open(SRV.FITXER, 'w'))      # el web abans de publicar el servidor
os.environ['CLOUDFLARE_API_TOKEN'] = TOKEN
mira('adreça workers.dev: si el nom és d\'algú altre, prova el següent', SRV.subdomini(TOKEN, 'C1') == 'la-neu-en-xifres', E['sub'])
os.environ['AVISOS_URL'] = BASE
SRV.main()
f = json.load(open(SRV.FITXER))
mira('desa l\'adreça i la clau, sense activar-ho', f == {'url': BASE, 'clau': 'CLAU1', 'actiu': False}, f)
crea = [json.loads(c[2]) for c in E['crides'] if c[0] == 'POST' and c[1].endswith('/d1/database')]
mira('base de dades a la Unió Europea', crea == [{'name': 'avisos-neu', 'jurisdiction': 'eu'}], crea)
meta = json.loads(re.search(rb'application/json\r\n\r\n(.*?)\r\n--', E['puja'], re.S).group(1))
mira('puja el servidor amb la base de dades i la clau d\'enviament', {b['name'] for b in meta['bindings']} == {'BD', 'CLAU_ENVIA'} and b'export default' in E['puja'], meta)
mira('el token no surt del secret', TOKEN.encode() not in E['puja'])
json.dump(dict(f, actiu=True), open(SRV.FITXER, 'w'))
SRV.main()
mira('tornar-lo a publicar no duplica la base de dades ni el desactiva', len(E['bd']) == 1 and json.load(open(SRV.FITXER))['actiu'] is True)
E['clau'] = 'CLAU2'
try:
    SRV.main()
    mira('si la clau canvia, s\'atura', False)
except SystemExit:
    mira('si la clau canvia, s\'atura', json.load(open(SRV.FITXER))['clau'] == 'CLAU1')

# ---------- 2. Enviament ----------
A.llegeix_json = lambda *c: json.load(open(SRV.FITXER)) if c[-1] == 'avisos-servidor.json' else {}
tri = {l: 'x' for l in A.IDI}
av = {'titol': tri, 'text': tri, 'click': tri, 'tags': 'warning', 'prioritat': 4}
estat = {}
A.envia(av, estat)
mira('tres idiomes, dues tandes cadascun', sorted(E['env']) == sorted(('neu-en-xifres-' + l, d) for l in A.IDI for d in (0, 15)), E['env'])
mira('mentre dura el canvi també surt per ntfy', [x['topic'] for x in E['ntfy']] == ['neu-en-xifres-' + l for l in A.IDI], E['ntfy'])
mira('res pendent', estat['pendents'] == [])
E['env'].clear()
E['cau'] = 3
A.envia(dict(av, zona=1), estat)
mira('si cau a mig enviar, queda pendent des d\'on era', [(m['tema'], m['despres']) for m in estat['pendents']] == [('neu-en-xifres-z1-ca', 15)], estat)
mira('els altres idiomes surten igual', {t for t, _ in E['env']} == {'neu-en-xifres-z1-ca', 'neu-en-xifres-z1-es', 'neu-en-xifres-z1-en'}, E['env'])
E['env'].clear()
A.pendents(estat)
mira('a la propera execució acaba sense repetir la primera tanda', E['env'] == [('neu-en-xifres-z1-ca', 15)] and estat['pendents'] == [], (E['env'], estat))
estat = {'pendents': [{'tema': 'neu-en-xifres-ca', 'missatge': {}, 'quan': time.time() - 13 * 3600}]}
E['env'].clear()
A.pendents(estat)
mira('un avís de fa més de 12 hores ja no s\'envia', not E['env'] and estat['pendents'] == [], estat)
A.NTFY_FINS = (dt.date.today() - dt.timedelta(days=1)).isoformat()
E['ntfy'].clear()
A.envia(av, {})
mira('passada la data, ntfy deixa de rebre avisos', not E['ntfy'])
os.remove(SRV.FITXER)
E['env'].clear()
estat = {}
A.envia(av, estat)
mira('sense servidor publicat, els avisos continuen com ara', not E['env'] and estat['pendents'] == [], estat)

json.dump({'actiu': False}, open(SRV.FITXER, 'w'))
A.envia(av, estat)
mira('fitxer sense adreça (servidor encara no publicat): no hi envia res ni falla', not E['env'] and estat['pendents'] == [], estat)

print('%d errors' % len(errors))
sys.exit(1 if errors else 0)
