"""Prova dels cinc tuits diaris (xarxes/x_dia.py i xarxes/x_publica.py), sense publicar res ni trucar a Buffer.

  python3 .github/scripts/prova_x.py [--dies 60] [--imatges]

1. Textos: durant «dies» dies seguits amb les dades d'ara, cinc tuits cada dia, de 280 caràcters com a màxim, sense faltes, sense cap
   text repetit en 14 dies i sense que la reserva s'acabi.
2. Horaris: matí normal, GitHub tard, segona execució del dia i nit.
3. Buffer de mentida: programa els que falten i no repeteix els que ja hi són, encara que l'estat no s'hagués desat.
--imatges dibuixa també les d'avui i en revisa la maquetació (cal rasterio i xarxa).
"""
import argparse
import contextlib
import datetime as dt
import io
import json
import os
import sys
import tempfile

ARREL = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ARREL, 'xarxes'))
import x_dia as X  # noqa: E402
import x_publica as P  # noqa: E402
import tuit  # noqa: E402

ERRORS = []
SEPARACIO = 14                          # dies mínims entre dos tuits iguals


def ok(cond, que, detall=''):
    if not cond:
        ERRORS.append('%s %s' % (que, detall))


def xema(dia, carpeta):
    """Lectures inventades del matí d'aquell dia."""
    t = dt.datetime.combine(dia, dt.time(6, 30), X.MADRID).astimezone(dt.timezone.utc).isoformat().replace('+00:00', 'Z')
    n = dia.toordinal() % 9
    est = [{'codi': c, 'nom': nom, 'alt': alt, 'comarca': 'Pallars Sobirà', 'gruix': g + n, 't': t, 'b': g, 'd24': n * 2 - 6}
           for c, nom, alt, g in (('Z1', 'Bonaigua', 2262, 60), ('Z2', 'Certascan', 2398, 50), ('Z3', 'Boí', 2537, 40), ('Z4', 'Malniu', 2229, 30),
                                  ('Z5', 'Núria', 1971, 20))]
    f = os.path.join(carpeta, 'xema.json')
    with open(f, 'w', encoding='utf-8') as fh:
        json.dump({'ara': t, 'est': est}, fh)
    return f


def textos(dies, inici):
    historial, vist, minim = {}, {}, 999
    with tempfile.TemporaryDirectory() as t:
        for i in range(dies):
            dia = inici + dt.timedelta(days=i)
            fets, dolents = X.pla(dia.isoformat(), historial, xema(dia, t), imatges=False)
            ok([h for h, _ in fets] == [h for h, _ in X.FRANGES], '%s: franges' % dia, [h for h, _ in fets])
            for clau, e in dolents:
                ok(False, '%s: descartat %s' % (dia, clau), e)
            for h, p in fets:
                ok(tuit.longitud(p.text) <= 280, p.clau, 'massa llarg')
                if p.text in vist:
                    fa = (dia - vist[p.text]).days
                    minim = min(minim, fa)
                    ok(fa >= SEPARACIO, '%s: %s' % (dia, p.clau), 'repetit al cap de %d dies' % fa)
                vist[p.text] = historial[p.clau] = dia
            historial = {c: str(d) for c, d in historial.items()}
    print('%d dies, %d tuits, %d textos diferents, repetició més propera: %s dies' % (dies, dies * 5, len(vist), 'cap' if minim == 999 else minim))


def horaris():
    ok(P.HORES == [h for h, _ in X.FRANGES], 'les hores de x_publica.py no són les de x_dia.py')
    a = lambda h: dt.datetime.combine(dt.date(2027, 1, 7), dt.time.fromisoformat(h), P.MADRID)      # noqa: E731
    hm = lambda q: {h: t.strftime('%H:%M') for h, t in q.items()}                                    # noqa: E731
    ok(P.horari(a('05:00'), {}) == {}, 'de matinada encara no')
    ok(hm(P.horari(a('07:10'), {})) == {h: h for h in P.HORES}, 'matí normal', hm(P.horari(a('07:10'), {})))
    ok(P.horari(a('07:40'), dict.fromkeys(P.HORES)) == {}, 'segona execució')
    ok(P.horari(a('23:00'), {}) == {}, 'a la nit ja no')
    for hora in ('09:05', '13:00', '16:00', '19:00'):
        q = P.horari(a(hora), {})
        t = sorted(q.values())
        ok(len(q) == 5 or hora == '19:00', 'tard, a les %s' % hora, hm(q))
        ok(all(y - x >= P.SEPARA for x, y in zip(t, t[1:])) and t[0] > a(hora) and t[-1] <= a('22:30'), 'tuits massa junts', hm(q))


def buffer():
    """Un Buffer de mentida: desa el que es crea i ho torna quan se li demana la cua."""
    posts, ara = [], dt.datetime(2027, 1, 7, 7, 10, tzinfo=P.MADRID)

    def gql(q, variables=None):
        return {'posts': {'edges': [{'node': dict(p)} for p in posts]}}

    def crea(canal, text, actius, quan=None):
        ok(len(actius) == 1 and quan > ara, 'cada tuit porta una imatge i una hora futura')
        posts.append({'id': str(len(posts)), 'text': text, 'status': 'scheduled',
                      'dueAt': quan.astimezone(dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.000Z')})
        return posts[-1]['id']
    with tempfile.TemporaryDirectory() as t:
        P.buffer_gql, P.buffer_canal, P.puja, tuit.crea_buffer = gql, lambda: ('o', {'id': 'c', 'name': 'x'}), lambda org, url: url, crea
        P.ESTAT, os.environ['X_IMATGES'] = os.path.join(t, 'estat.json'), 'https://exemple'
        P.desa_estat({'imatge': '2026-12-15', 'cronica': '2026-12-21'})
        with open(os.path.join(t, 'pla.json'), 'w', encoding='utf-8') as f:
            json.dump([{'dia': '2027-01-07', 'hora': h, 'clau': 'c' + h, 'text': 'text ' + h, 'imatge': 'i.jpg'} for h in P.HORES], f)
        with contextlib.redirect_stdout(io.StringIO()):
            P.programa(t, ara)
            e = P.llegeix_estat()
            ok(len(posts) == 5 and sorted(p['dueAt'][11:16] for p in posts) == ['08:00', '10:30', '13:00', '16:30', '19:30'], 'cinc a Buffer, en UTC', posts)
            ok(e['imatge'] == '2026-12-15' and len(e['dia']['2027-01-07']) == 5 and len(e['historial']) == 5, 'estat', e)
            P.programa(t, ara)
            ok(len(posts) == 5, 'segona execució: no repeteix')
            P.desa_estat({})
            P.programa(t, ara)
            ok(len(posts) == 5, "estat perdut: no repeteix")
            P.desa_estat({})
            posts[:] = posts[:2]
            P.programa(t, ara)
            ok(len(posts) == 5, 'mig fet: acaba els que falten', len(posts))

            posts.append({'id': 'e', 'text': 'tuit d\'ahir', 'status': 'error', 'dueAt': '2027-01-06T19:30:00.000Z'})
            ok(P.programa(t, ara) == 1 and len(posts) == 6, "avisa del tuit d'ahir que Buffer no va publicar, sense repetir els d'avui")
            posts.pop()

            def cau(*a):
                raise SystemExit('Buffer ha respost 500')
            P.buffer_gql = cau
            P.desa_estat({})
            ok(P.programa(t, ara) == 1 and len(posts) == 5, 'sense poder llegir la cua no programa res')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dies', type=int, default=60)
    ap.add_argument('--imatges', action='store_true')
    ap.add_argument('--inici', help='AAAA-MM-DD; buit = avui')
    a = ap.parse_args()
    avui = dt.date.fromisoformat(a.inici) if a.inici else dt.datetime.now(X.MADRID).date()
    horaris()
    textos(a.dies, avui)
    if a.imatges:
        with tempfile.TemporaryDirectory() as t:
            fets, dolents = X.pla(avui.isoformat(), {}, xema(avui, t))
            ok(len(fets) == 5 and all(p.imatge and p.imatge.size == (1080, 1350) for _, p in fets), 'imatges', len(fets))
            for clau, e in dolents:
                ok(False, 'imatge descartada: ' + clau, e)
    buffer()
    print('\n'.join('ERROR: ' + e for e in ERRORS) or 'Tot correcte')
    sys.exit(bool(ERRORS))


if __name__ == '__main__':
    main()
