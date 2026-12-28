#!/usr/bin/env python3
"""Prova de posar i treure un dia de reserva, en un repositori git inventat (no toca les dades del web ni baixa res)."""
import contextlib
import hashlib
import io
import json
import os
import subprocess
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import motor  # noqa: E402
import publica  # noqa: E402

errors = 0


def prova(nom, cert):
    global errors
    errors += not cert
    print(('bé      ' if cert else 'MALAMENT') + ' ' + nom)


def escriu(contingut, *p):
    os.makedirs(os.path.dirname(os.path.join(*p)), exist_ok=True)
    with open(os.path.join(*p), 'w', encoding='utf-8') as f:
        f.write(contingut if isinstance(contingut, str) else json.dumps(contingut, ensure_ascii=False, separators=(',', ':')))


def empremta(*fora):
    """Contingut de tots els fitxers de dades/, menys els que es diuen."""
    r = {}
    for d, _, fs in os.walk(os.path.join(ARREL, 'dades')):
        for f in fs:
            p = os.path.relpath(os.path.join(d, f), ARREL)
            if p not in fora:
                r[p] = hashlib.sha256(open(os.path.join(ARREL, p), 'rb').read()).hexdigest()
    return r


def desa_commit(text):
    publica.git('add', '-A')
    publica.git('-c', 'user.name=prova', '-c', 'user.email=prova@prova', 'commit', '-q', '-m', text)


def fes(*args):
    with contextlib.redirect_stdout(io.StringIO()) as s:
        codi = publica.main(list(args))
    return codi, s.getvalue()


TOTA = "Tota l'àrea"


def dia(data, ha, visible=100):
    return {'data': data, 'visible': visible, 'zones': {TOTA: {'neu_est_ha': ha, 'pct_nevat': 10.0, 'cota_text': '2.000 m'}}}


def reserva(data, ha, visible=100, fitxers=('mapa_neu.jpg', 'neu/a.png')):
    escriu({'actual': dia(data, ha, visible), 'perfils': {TOTA: {}}}, CARPETA, 'reserva_%s.json' % data)
    escriu({'data': data, 'fitxer': 'dades/mapa_neu.jpg', 'px': 100}, CARPETA, data, 'mapa.json')
    for f in fitxers:
        escriu('reserva ' + data, CARPETA, data, 'dades', f)


with tempfile.TemporaryDirectory() as tmp:
    ARREL, CARPETA = os.path.join(tmp, 'web'), os.path.join(tmp, 'reserva')
    publica.ARREL = motor.web.ARREL = ARREL
    motor.web.corregeix_cota_text = lambda *a: None       # el text de la cota ja el prova prova_calcul.py
    escriu({'zones': [TOTA], 'dies': [dia('2026-12-07', 76600)]}, ARREL, 'dades', 'serie.json')
    escriu({'dies': {}}, ARREL, 'dades', 'perfils.json')
    escriu({}, ARREL, 'dades', 'passades_s2.json')
    escriu(dict(dia('2026-12-07', 76600), mapa={'data': '2026-12-07', 'fitxer': 'dades/mapa_neu.jpg', 'px': 100}, properes=['2026-12-10']), ARREL, 'dades', 'actual.json')
    for f in ('mapa_neu.jpg', 'neu/a.png', 'portada.jpg'):
        escriu('web', ARREL, 'dades', f)
    subprocess.run(['git', 'init', '-q', ARREL], check=True)
    desa_commit('web')
    abans, original = empremta(), publica.git('rev-parse', 'HEAD')

    # ---- dies que no es poden posar: no canvia res
    reserva('2026-12-09', 50000, visible=40)
    codi, text = fes('--posa', CARPETA, '2026-12-09')
    prova('un dia massa ennuvolat no es posa', codi == 1 and '40 %' in text and empremta() == abans)
    reserva('2026-12-07', 50000)
    codi, _ = fes('--posa', CARPETA, '2026-12-07')
    prova('un dia que el càlcul habitual ja té no es posa', codi == 1 and empremta() == abans)

    # ---- posar-ne un
    reserva('2026-12-12', 50200, fitxers=('mapa_neu.jpg', 'neu/a.png', 'neu/nou.png'))
    codi, _ = fes('--posa', CARPETA, '2026-12-12')
    a = publica.llegeix('dades', 'actual.json')
    prova('un dia bo es posa, amb l\'origen i l\'estat d\'abans', codi == 0 and a['data'] == a['mapa']['data'] == '2026-12-12'
          and a['origen'] == 'reserva' and a['reserva']['commit'] == original)
    prova('la reserva no entra a la sèrie ni als perfils', all(empremta()[f] == abans[f] for f in ('dades/serie.json', 'dades/perfils.json')))
    desa_commit('reserva')

    # ---- Earth Engine ha tornat?
    prova('si Earth Engine no ha calculat el dia, la reserva es manté', fes('--ha-tornat')[0] == 1)
    act, serie = publica.llegeix('dades', 'actual.json'), publica.llegeix('dades', 'serie.json')
    prova('un dia que Earth Engine té pendent encara no compta', not publica.ha_tornat(act, serie, {'2026-12-12': {'pendent': True}}))
    prova('un dia que Earth Engine ha descartat per núvols treu la reserva', publica.ha_tornat(act, serie, {'2026-12-12': {'pendent': False}}))
    prova('un dia que Earth Engine ha calculat treu la reserva', publica.ha_tornat(act, {'dies': [{'data': '2026-12-12'}]}, {}))
    prova('sense reserva no hi ha res a esperar', publica.ha_tornat({'data': '2026-12-12'}, serie, {}))

    # ---- una segona reserva sobre la primera: es torna al mateix punt
    reserva('2026-12-15', 53200)
    codi, _ = fes('--posa', CARPETA, '2026-12-15')
    a = publica.llegeix('dades', 'actual.json')
    prova('una segona reserva substitueix la primera', codi == 0 and a['data'] == '2026-12-15' and a['reserva']['commit'] == original)
    prova('no queden mapes de la primera', 'dades/neu/nou.png' not in empremta())
    a['properes'] = ['2026-12-17']                       # mentrestant, passades.py ha posat les passades al dia
    publica.desa(a, 'dades', 'actual.json')
    desa_commit('segona reserva')

    # ---- treure-la
    codi, _ = fes('--treu')
    a = publica.llegeix('dades', 'actual.json')
    prova('en treure-la, tot torna a ser com abans', codi == 0 and empremta('dades/actual.json') == {k: v for k, v in abans.items() if k != 'dades/actual.json'})
    prova('torna la imatge d\'abans, amb les passades del satèl·lit d\'ara', a['data'] == '2026-12-07' and 'origen' not in a
          and 'reserva' not in a and a['properes'] == ['2026-12-17'])
    ara = empremta()
    prova('treure-la dos cops no fa res', fes('--treu')[0] == 0 and empremta() == ara)

# ---- on el dia de reserva no ha d'arribar, i on s'ha de dir que ho és (amb les dades del web, sense escriure res)
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'scripts'))
import dades_csv  # noqa: E402
import llocs_pagines  # noqa: E402

llegeix = dades_csv.llegeix


def amb_reserva(nom):
    d = llegeix(nom)
    if nom == 'actual.json':
        d['origen'] = 'reserva'
    if nom == 'parcs.json':
        d['data'] = '2099-01-01'
    return d


dades_csv.llegeix = amb_reserva
prova('el CSV dels parcs no guarda el dia de reserva',
      dades_csv.parcs('x')['neu_parcs_naturals.csv'] == {l: dades_csv.llegeix_csv(l, 'neu_parcs_naturals.csv') for l in dades_csv.IDIOMES})
dades_csv.llegeix = llegeix
with tempfile.TemporaryDirectory() as tmp:
    llocs_pagines.ARREL = tmp
    escriu({'data': '2026-12-12', 'origen': 'reserva'}, tmp, 'dades', 'actual.json')
    prova('la pàgina d\'un lloc diu que és un càlcul de reserva', llocs_pagines.marca_reserva('ca', '2026-12-12') == ' · càlcul de reserva')
    prova('un lloc amb una imatge més nova no ho diu', llocs_pagines.marca_reserva('ca', '2026-12-14') == '')
    escriu({'data': '2026-12-12'}, tmp, 'dades', 'actual.json')
    prova('amb el càlcul habitual no es diu enlloc', llocs_pagines.marca_reserva('ca', '2026-12-12') == '')

print('%d errors' % errors)
sys.exit(1 if errors else 0)
