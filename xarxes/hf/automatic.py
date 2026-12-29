"""El reel automàtic de les 18 h, d'avui i de demà: tria la història (historia.py), la revisa al navegador i en munta el vídeo.

  python xarxes/hf/automatic.py --dia AAAA-MM-DD --out carpeta [--prova]

historial.json, a la branca instagram-diari, diu què ha sortit cada dia. El paquet es refà diversos cops al dia, però el vídeo només
es torna a muntar si cal: el de demà, quan arriba una imatge nova; el d'avui, un cop al matí amb els gruixos del dia i quan arriba una
imatge nova; després de les 18 h ja no es toca. Si res no surt bé, no hi ha vídeo i a les 18 h surt el reel de sempre.
--prova: sense historial ni data d'inici, munta només el d'aquell dia."""
import argparse
import datetime as dt
import json
import os
import re
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from zoneinfo import ZoneInfo

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import historia as H  # noqa: E402
import mon  # noqa: E402
import renderitza  # noqa: E402

BASE = 'https://raw.githubusercontent.com/Martiroca99/nivomarti/instagram-diari/'
XEMA = 'https://analisi.transparenciacatalunya.cat/resource/'
GUARDA = 60         # dies d'historial


def baixa(url, intents=4):
    for i in range(intents):
        try:
            with urllib.request.urlopen(url, timeout=90) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            err = e
        except OSError as e:
            err = e
        time.sleep(5 * (i + 1))
    raise err


def lectures(dia):
    """Gruix de les estacions dels últims 21 dies (els mateixos camps que instagram.yml) i la fitxa de cada estació."""
    des = (dt.date.fromisoformat(dia) - dt.timedelta(days=21)).isoformat()
    q = urllib.parse.urlencode({'$select': 'codi_estacio, valor_lectura, data_lectura, codi_estat', '$order': 'data_lectura', '$limit': 100000,
                                '$where': "codi_variable='38' AND data_lectura >= '%sT00:00:00'" % des})
    e = urllib.parse.urlencode({'$limit': 1000})
    return json.loads(baixa(XEMA + 'nzvn-apee.json?' + q)), json.loads(baixa(XEMA + 'yqwd-vj5e.json?' + e))


def val(historial, d, ara, imatge, est=None):
    """El vídeo que ja hi ha per al dia d encara val? imatge i est: les dates de l'última imatge de tota l'àrea i, si n'hi ha una de més
    nova d'algunes zones, d'aquesta (dades/avui.json)."""
    entrada = historial.get(d)
    if not entrada:
        return False
    if re.search(r'\b\d{2,}\.\d{3} m\b', entrada['text']) and not (d == ara.date().isoformat() and ara.hour >= int(H.HORA)):
        return False        # una altitud de 10.000 m o més: fet amb el catàleg de la XEMA sense punt decimal (scripts/altitud_xema.py)
    avui = ara.date().isoformat()
    if d == avui and ara.hour >= int(H.HORA):
        return True
    if historial.get(H.dies_enrere(d, 1), {}).get('clau') == entrada['clau']:
        return False
    return entrada['imatge'] == imatge and entrada.get('est') == est and (d > avui or entrada['fet'] == avui)


def fes(X, d, historial, out, clau=None):
    """Prova les històries del dia, de més a menys punts, fins que una passa totes les revisions. Torna l'entrada de l'historial."""
    H.recorda(X, historial)
    C = [(H.ajusta(h, d, X.D.img, historial), h) for h in H.candidates(X) if clau in (None, h[1])]
    for q, h in sorted(C, key=lambda x: -(x[0] or -1)):
        print('  %-12s %s' % (h[1], 'ja ha sortit' if q is None else '%.1f' % q), flush=True)
    for q, h in sorted(((q, h) for q, h in C if q is not None and q >= 20), key=lambda x: -x[0])[:3]:
        with tempfile.TemporaryDirectory() as t:
            p = H.projecte(X, h, os.path.join(t, 'p')) or renderitza.fes(os.path.join(t, 'p'), os.path.join(out, '%s_%s.mp4' % (d, H.HORA)))
        if not p:
            return json.load(open(os.path.join(out, '%s_%s.json' % (d, H.HORA)), encoding='utf-8'))
        print('::warning::Reel automàtic %s, %s descartada: %s' % (d, h[1], '; '.join(p)[:900]), flush=True)
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dia', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--prova', action='store_true')
    ap.add_argument('--clau', help='amb --prova, força una història')
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    ara = dt.datetime.now(ZoneInfo('Europe/Madrid'))
    dema = (dt.date.fromisoformat(a.dia) + dt.timedelta(days=1)).isoformat()
    fh = os.path.join(a.out, 'historial.json')
    historial = {} if a.prova else json.loads(baixa(BASE + 'historial.json') or b'{}')
    if not a.prova:     # es desa abans de fer res: si després falla, l'historial no es perd
        json.dump(historial, open(fh, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    dies = [a.dia] if a.prova else [d for d in (a.dia, dema) if d >= H.DES_DE
                                    and not os.path.exists(os.path.join(mon.ARREL, 'xarxes', 'reels-dia', '%s_%s' % (d, H.HORA), 'reel.json'))]
    LE = None
    for d in dies:
        A = json.load(open(os.path.join(mon.ARREL, 'dades', 'avui.json'), encoding='utf-8'))
        imatge, est = A['data'], (A.get('est') or {}).get('data')
        desti, e = os.path.join(a.out, '%s_%s' % (d, H.HORA)), historial.get(d)
        if val(historial, d, ara, imatge, est):
            v = baixa(BASE + 'dies/%s/reel_%s_%s.mp4' % (d, H.HORA, e['nom']))
            if v:
                open(desti + '.mp4', 'wb').write(v)
                json.dump({k: e[k] for k in ('nom', 'text', 'portada_ms')}, open(desti + '.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
                print('%s: %s, ja fet' % (d, e['clau']), flush=True)
                continue
        if d == ara.date().isoformat() and ara.hour >= int(H.HORA) and not a.prova:
            continue        # l'hora ja ha passat: el que ha sortit no es canvia
        print(d, flush=True)
        LE = LE or lectures(a.dia)
        X = H.Dia(d, *LE)
        H.prepara(X)
        r = fes(X, d, historial, a.out, a.clau if a.prova else None)
        historial.pop(d, None)
        if r:
            historial[d] = {k: r[k] for k in ('clau', 'imatge', 'codis', 'zona', 'nom', 'text', 'portada_ms')} | {'fet': ara.date().isoformat(), 'est': est}
            print('%s: %s' % (d, r['clau']), flush=True)
        else:
            print('%s: cap història; surt el reel de sempre' % d, flush=True)
        if not a.prova:
            limit = (dt.date.fromisoformat(a.dia) - dt.timedelta(days=GUARDA)).isoformat()
            historial = {k: v for k, v in sorted(historial.items()) if k >= limit}
            json.dump(historial, open(fh, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    return 0


if __name__ == '__main__':
    sys.exit(main())
