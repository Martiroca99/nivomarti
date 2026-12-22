#!/usr/bin/env python3
"""Posa al web un dia calculat sense Earth Engine (càlcul de reserva) i el treu quan Earth Engine torna.

  python qualitat/recalcul/publica.py --posa <carpeta> <dia>   # carpeta: el --surt de recalcula.py --reserva
  python qualitat/recalcul/publica.py --treu                   # torna a l'última imatge del càlcul habitual (si n'hi ha de reserva)
  python qualitat/recalcul/publica.py --ha-tornat              # després d'actualitza_neu.py: codi 1 si encara cal la reserva

Un dia de reserva només es posa a dades/actual.json (origen: 'reserva') i als seus mapes. No s'escriu mai a serie.json ni a
perfils.json: així no pot entrar a rècords, rànquings, mitjanes, gràfics de temporada, crònica ni CSV. dades/actual.json
guarda a «reserva.commit» l'estat del web d'abans, i d'allà es recupera quan es treu.

--posa el llança una persona (reserva.yml), un cop per dia i amb el sí d'en Martí. --treu i --ha-tornat els fa sols
actualitza.yml, i no necessiten cap llibreria.
"""
import datetime as dt
import json
import os
import shutil
import subprocess
import sys

ARREL = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
# Tot el que canvia --posa (o els scripts que es fan a partir de la capa del mapa) i s'ha de recuperar en treure la reserva
FITXERS = ['dades/actual.json', 'dades/mapa_*', 'dades/neu', 'dades/portada*']


def cami(*p):
    return os.path.join(ARREL, *p)


def llegeix(*p):
    with open(cami(*p), encoding='utf-8') as f:
        return json.load(f)


def desa(contingut, *p):
    with open(cami(*p) + '.tmp', 'w', encoding='utf-8') as f:
        json.dump(contingut, f, ensure_ascii=False, separators=(',', ':'), allow_nan=False)
    os.replace(cami(*p) + '.tmp', cami(*p))


def git(*a):
    return subprocess.run(('git',) + a, cwd=ARREL, check=True, capture_output=True, text=True).stdout.strip()


def es_reserva(actual):
    return actual.get('origen') == 'reserva'


def motiu_no(dia, mapa, serie, min_visible):
    """Per què aquest dia no es pot posar al web, o None si es pot."""
    if dia['visible'] < 100 * min_visible:
        return 'només es veu el %d %% de l\'àrea; el web en demana el %d %%' % (dia['visible'], 100 * min_visible)
    if serie['dies'] and dia['data'] <= serie['dies'][-1]['data']:
        return 'el càlcul habitual ja té una imatge igual o més nova (%s)' % serie['dies'][-1]['data']
    if mapa['data'] != dia['data']:
        return 'el mapa és del %s' % mapa['data']
    if set(dia['zones']) != set(serie['zones']):
        return 'les zones no són les del web'
    return None


def posa(carpeta, data):
    import motor
    web = motor.web
    with open(os.path.join(carpeta, 'reserva_%s.json' % data), encoding='utf-8') as f:
        dades = json.load(f)
    dia = dades['actual']
    web.corregeix_cota_text(dia['zones'], dades['perfils'])
    with open(os.path.join(carpeta, data, 'mapa.json'), encoding='utf-8') as f:
        mapa = json.load(f)
    serie, vell = llegeix('dades', 'serie.json'), llegeix('dades', 'actual.json')
    motiu = motiu_no(dia, mapa, serie, web.MIN_VISIBLE)
    if motiu:
        print('::error::La reserva del %s no es pot posar al web: %s.' % (data, motiu))
        return 1
    if es_reserva(vell):            # ja n'hi havia una altra: la nova la substitueix i es torna al mateix punt
        commit = vell['reserva']['commit']
        treu()
        vell = llegeix('dades', 'actual.json')
    else:
        commit = git('rev-parse', 'HEAD')
    visibles = {d['data']: d.get('visible', 0) for d in serie['dies']}
    visibles[data] = dia['visible']
    mapa.update(web.roda_abans_ara(data, vell['mapa'], visibles))       # copia el mapa d'ara abans de sobreescriure'l
    shutil.copytree(os.path.join(carpeta, data, 'dades'), cami('dades'), dirs_exist_ok=True)
    ara = dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ')
    nou = dict(dia, mapa=mapa, origen='reserva', reserva={'commit': commit, 'calculat': ara}, actualitzat=ara)
    nou.update({k: vell[k] for k in ('properes', 'parcials') if k in vell})
    desa(nou, 'dades', 'actual.json')
    print('Posat el càlcul de reserva del %s: %.0f km².' % (data, dia['zones']["Tota l'àrea"]['neu_est_ha'] / 100))
    return 0


def treu():
    """Torna els fitxers a com eren abans de la reserva. Sense reserva no fa res."""
    ara = llegeix('dades', 'actual.json')
    if not es_reserva(ara):
        return 0
    commit = ara['reserva']['commit']
    try:
        git('cat-file', '-e', commit + '^{commit}')
    except subprocess.CalledProcessError:
        git('fetch', '-q', '--depth', '1', 'origin', commit)
    git('rm', '-r', '-q', '--cached', '--ignore-unmatch', '--', *FITXERS)
    abans = set(git('ls-tree', '-r', '--name-only', commit, 'dades/').split('\n'))
    git('checkout', '-q', commit, '--', *FITXERS)
    for f in git('ls-files', '--others', '--exclude-standard', '--', *FITXERS).split('\n'):
        if f and f not in abans:
            os.remove(cami(f))          # fitxers que només tenia la reserva
    vell = llegeix('dades', 'actual.json')
    vell.update({k: ara[k] for k in ('properes', 'parcials') if k in ara})      # les passades del satèl·lit són les d'ara
    desa(vell, 'dades', 'actual.json')
    print('Tret el càlcul de reserva del %s: torna la imatge del %s.' % (ara['data'], vell['data']))
    return 0


def ha_tornat(publicat, serie, passades):
    """Earth Engine ja ha resolt el dia de la reserva: l'ha calculat, en té un de més nou o l'ha descartat per núvols."""
    if not es_reserva(publicat):
        return True
    dia, p = publicat['data'], passades.get(publicat['data'])
    return bool(serie['dies'] and serie['dies'][-1]['data'] >= dia) or bool(p and p.get('pendent') is False)


def main(args):
    if args[:1] == ['--posa'] and len(args) == 3:
        return posa(args[1], args[2])
    if args == ['--treu']:
        return treu()
    if args == ['--ha-tornat']:
        publicat = json.loads(git('show', 'HEAD:dades/actual.json'))
        if ha_tornat(publicat, llegeix('dades', 'serie.json'), llegeix('dades', 'passades_s2.json')):
            return 0
        print('::warning::Earth Engine encara no ha pogut calcular el %s: es manté el càlcul de reserva.' % publicat['data'])
        return 1
    print(__doc__)
    return 2


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
