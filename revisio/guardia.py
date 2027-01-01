#!/usr/bin/env python3
"""Guardià de les automatitzacions.

Els horaris («cron») de GitHub Actions no són fiables en aquest repositori: del 7 a l'11 de
desembre de 2026 GitHub només va disparar 2 execucions programades en tot el repo (una 14 h
tard, l'altra 2 h tard), tot i tenir la configuració correcta (branca main, minuts no rodons,
workflows actius). Per això aquest guardià és el rellotge real: ho comprova des de fora i
llança a mà (workflow_dispatch) tot el que s'hauria d'haver executat i no ho ha fet, en ordre, esperant que cada un acabi.

L'executa cada dia una tasca programada de Claude (fora de GitHub), amb `gh` autenticat.

    python3 revisio/guardia.py            # comprova i llança el que falti
    python3 revisio/guardia.py --prova    # només diu què faria

A més:
  - mira l'última execució a main de TOTS els workflows (no només els programats): si n'hi ha cap que
    ha fallat (p. ex. la targeta per a xarxes), és un error;
  - llegeix els avisos de les captures d'ahir/avui (job «captures» de revisio.yml: text trepitjat o tallat,
    menú incomplet al mòbil, text sense traduir, imatges trencades...) i els compta com a errors, perquè
    la tasca que l'executa els arregli abans que els vegi ningú;
  - mira si alguna estació de la XEMA o d'Andorra dona lectures estranyes (revisio/estacions.py). Surten a «estacions» de l'informe, no
    als errors: no hi ha res per arreglar, però les «noves» s'han de dir al responsable del web.

Surt amb codi 0 si tot està bé al final, 1 si alguna cosa ha fallat o no s'ha pogut llançar.
L'últim bloc impreso entre =====GUARDIA_JSON===== i =====FI_GUARDIA_JSON===== és l'informe.
"""
import datetime as dt
import json
import subprocess
import sys
import time

import estacions

REPO = 'martiroca99/nivomarti'
UTC = dt.timezone.utc

# (fitxer, freqüència, hora UTC a partir de la qual ja hauria d'haver corregut [h, min])
# L'ordre importa: els setmanals es llancen un darrere l'altre (cadascun fa commits a main).
# L'actualització va primer: en acabar, GitHub encadena la revisió (workflow_run), que així
# mira les dades del dia; si ja ha corregut, la revisió no es torna a llançar.
TASQUES = [
    # L'actualització compta des de les 4:50 UTC d'avui (no des de l'horari de GitHub, 06:07): el
    # guardià corre a les 6:41 de Madrid i és qui fa que la neu del dia surti abans de les 7 h.
    # Així, l'execució programada d'ahir (que GitHub sol disparar cap a les 12 UTC) no compta per avui.
    ('actualitza.yml', 'diari', (4, 50)),
    ('revisio.yml', 'diari', (5, 41)),
    ('observacions.yml', 'diari', (5, 23)),
    ('avisos.yml', 'diari', (6, 17)),
    ('salut.yml', 'diari', (7, 23)),
    ('clima.yml', 'diari', (7, 37)),
    ('swe_alta.yml', 'dilluns', (8, 43)),
    ('timelapse.yml', 'dilluns', (9, 47)),
    ('recalcul.yml', 'dilluns', (10, 23)),
    ('validacio.yml', 'mensual-4', (8, 13)),
    ('qualitat.yml', 'mensual-5', (9, 29)),
]
# En aquests, una execució per «push» és una prova d'un canvi, no la feina del dia. L'actualització, quan ve
# d'un «push», gairebé mai no mira si hi ha imatge nova (no fa servir Earth Engine): va passar el 23-12-2026.
NOMES_PROGRAMADES = {'actualitza.yml', 'revisio.yml'}
MARGE = dt.timedelta(minutes=40)   # temps que deixem a GitHub per si arriba tard
ESPERA_MAX = 30 * 60               # segons màxims que esperem que acabi una execució


def gh(*args, dades=None):
    r = subprocess.run(['gh', 'api', *args], capture_output=True, text=True,
                       input=dades)
    if r.returncode != 0:
        raise RuntimeError(f"gh api {' '.join(args)}: {r.stderr.strip()[:300]}")
    return json.loads(r.stdout) if r.stdout.strip() else None


def data(s):
    return dt.datetime.fromisoformat(s.replace('Z', '+00:00'))


def inici_finestra(freq, hm, ara):
    """Moment des del qual comptem una execució com «la d'aquest període», o None si
    encara no toca (no ha passat l'hora + el marge)."""
    avui = ara.replace(hour=hm[0], minute=hm[1], second=0, microsecond=0)
    if freq == 'diari':
        inici = avui
    elif freq == 'dilluns':
        inici = avui - dt.timedelta(days=ara.weekday())
    else:  # 'mensual-N': el dia N de cada mes
        dia = int(freq.split('-')[1])
        inici = avui.replace(day=dia)
    if ara < inici + MARGE:
        # encara no toca en aquest període: mirem el període anterior
        if freq == 'diari':
            inici -= dt.timedelta(days=1)
        elif freq == 'dilluns':
            inici -= dt.timedelta(days=7)
        else:
            inici = (inici.replace(day=1) - dt.timedelta(days=1)).replace(day=dia)
    # comptem també les execucions una mica abans de l'hora (push a main, llançaments a mà)
    return inici - dt.timedelta(hours=2)


def execucions(fitxer):
    r = gh(f'repos/{REPO}/actions/workflows/{fitxer}/runs?branch=main&per_page=30')
    return r.get('workflow_runs', [])


def espera(fitxer, despres_de):
    """Espera que aparegui i acabi una execució de `fitxer` creada després de `despres_de`."""
    limit = time.time() + ESPERA_MAX
    while time.time() < limit:
        time.sleep(20)
        noves = [x for x in execucions(fitxer) if data(x['created_at']) >= despres_de]
        if noves and noves[0]['status'] == 'completed':
            return noves[0]
    return None


# Workflows que no són feina nostra o que fallar no vol dir res
IGNORA_WORKFLOWS = {'pages build and deployment', 'Copilot', 'Dependabot Updates'}


def workflows_fallats():
    """Errors dels workflows l'última execució dels quals a main (sense comptar PR) ha fallat."""
    errors = []
    wfs = gh(f'repos/{REPO}/actions/workflows?per_page=100').get('workflows', [])
    for w in wfs:
        if w.get('state') != 'active' or w['name'] in IGNORA_WORKFLOWS:
            continue
        runs = gh(f"repos/{REPO}/actions/workflows/{w['id']}/runs?branch=main&status=completed&per_page=10").get('workflow_runs', [])
        runs = [x for x in runs if x['event'] != 'pull_request' and x['conclusion'] not in ('cancelled', 'skipped')]
        if runs and runs[0]['conclusion'] != 'success':
            errors.append(f"[workflow] {w['name']}: l'última execució a main ha acabat en «{runs[0]['conclusion']}» "
                          f"({runs[0]['event']}, {runs[0]['created_at']}) {runs[0]['html_url']}")
    return errors


def publicacio(prova):
    """El web surt de la branca «publicat» (publica.yml): si main hi va per davant, llança la publicació i mira que hi arribi.
    Torna (correcte, text)."""
    def pendents():
        c = gh(f'repos/{REPO}/compare/publicat...main')
        return c['ahead_by'], c['merge_base_commit']['commit']['committer']['date']
    pausa = [i for i in gh(f'repos/{REPO}/issues?state=open&creator=github-actions%5Bbot%5D&per_page=100') if i['title'] == 'Web tornat enrere']
    if pausa:
        return False, (f"[publicació] el web es va tornar enrere i està en pausa des del {pausa[0]['created_at']}: no surt res de nou, "
                       f"tampoc la neu del dia. Un cop arreglat l'error, tanca {pausa[0]['html_url']}")
    n, des = pendents()
    if n and not prova:
        abans = dt.datetime.now(UTC) - dt.timedelta(seconds=5)
        gh('-X', 'POST', f'repos/{REPO}/actions/workflows/publica.yml/dispatches', '-f', 'ref=main')
        r = espera('publica.yml', abans)
        n, des = pendents()
        if r is not None and r['conclusion'] != 'success':
            return False, f"[publicació] aturada: {n} canvis de main sense publicar; el web és el del {des}. Prova fallada: {r['html_url']}"
    if n and dt.datetime.now(UTC) - data(des) > dt.timedelta(hours=2):
        return False, f'[publicació] {n} canvis de main sense publicar; el web és el del {des}'
    return True, f'publicació al dia ({n} canvis en camí)' if n else 'publicació al dia'


def bloc_del_registre(fitxer, feina, marca):
    """(dades, enllaç) del bloc JSON =====MARCA_JSON===== que va deixar al registre l'última execució bona d'un job a main."""
    runs = gh(f'repos/{REPO}/actions/workflows/{fitxer}/runs?branch=main&status=completed&per_page=10').get('workflow_runs', [])
    for run in runs:
        jobs = gh(f"repos/{REPO}/actions/runs/{run['id']}/jobs").get('jobs', [])
        job = next((j for j in jobs if j['name'] == feina and j['conclusion'] == 'success'), None)
        if not job:
            continue
        r = subprocess.run(['gh', 'api', f"repos/{REPO}/actions/jobs/{job['id']}/logs"], capture_output=True, text=True)
        # cada línia del registre comença amb l'hora: la traiem
        text = '\n'.join(l.split(' ', 1)[1] if l[:4].isdigit() and ' ' in l else l for l in r.stdout.splitlines())
        obre = f'====={marca}_JSON====='
        ini, fi = text.rfind(obre), text.rfind(f'=====FI_{marca}_JSON=====')
        if ini < 0 or fi < ini:
            continue
        return json.loads(text[ini + len(obre):fi]), run['html_url']
    return {}, None


def avisos_captures():
    """Avisos de l'última execució del job «captures» (revisio.yml). Llista de textos i enllaç."""
    dades, url = bloc_del_registre('revisio.yml', 'captures', 'CAPTURES')
    return [f'[captures] {pag}: {x}' for pag, xs in dades.get('avisos', {}).items() for x in xs], url


def avisos_visitants():
    """Errors i lentitud que han trobat els visitants (salut.yml, salut-servidor/LLEGEIX-ME.md)."""
    dades, url = bloc_del_registre('salut.yml', 'informe', 'SALUT')
    return [f'[visitants] {x}' for x in dades.get('avisos', [])], url


def main():
    prova = '--prova' in sys.argv
    ara = dt.datetime.now(UTC)
    informe = {'data': ara.strftime('%Y-%m-%dT%H:%MZ'), 'ok': [], 'llancats': [],
               'errors': []}
    encadena_desde = None   # moment en què hem llançat l'actualització (la revisió va darrere)
    for fitxer, freq, hm in TASQUES:
        desde = inici_finestra(freq, hm, ara)
        try:
            runs = [x for x in execucions(fitxer) if data(x['created_at']) >= desde
                    and not (fitxer in NOMES_PROGRAMADES and x['event'] == 'push')]
        except RuntimeError as e:
            informe['errors'].append(f'{fitxer}: no puc llegir l\'historial ({e})')
            continue
        if fitxer == 'revisio.yml' and encadena_desde:
            runs = []   # una revisió d'abans de l'actualització no ha vist les dades d'avui: esperem l'encadenada
        if runs:
            ult = runs[0]
            if ult['status'] != 'completed':
                informe['ok'].append(f"{fitxer}: s'està executant ara ({ult['event']})")
            elif ult['conclusion'] in ('success', 'skipped'):
                informe['ok'].append(f"{fitxer}: correcte ({ult['event']}, {ult['created_at']})")
            else:
                informe['errors'].append(
                    f"{fitxer}: l'última execució ha acabat en «{ult['conclusion']}» "
                    f"({ult['event']}, {ult['created_at']}) {ult['html_url']}")
            continue
        # Si acabem de llançar l'actualització, la revisió arriba sola (workflow_run): l'esperem.
        if fitxer == 'revisio.yml' and encadena_desde and not prova:
            r = espera(fitxer, encadena_desde)
            if r is not None:
                if r['conclusion'] == 'success':
                    informe['llancats'].append(f"{fitxer}: encadenada després de l'actualització i correcta {r['html_url']}")
                else:
                    informe['errors'].append(
                        f"{fitxer}: encadenada després de l'actualització i ha acabat en «{r['conclusion']}» {r['html_url']}")
                continue
        # No ha corregut en aquest període: el llancem a mà.
        if prova:
            informe['llancats'].append(f'{fitxer}: el llançaria (prova)')
            continue
        abans = dt.datetime.now(UTC) - dt.timedelta(seconds=5)
        try:
            opcions = []
            if fitxer == 'clima.yml' and desde.weekday() != 0:
                # Entre revisions de dilluns només cal recuperar la temporada oberta.
                any_inici = ara.year - int(ara.month < 10)
                opcions = ['-f', f'inputs[des_de]={any_inici}']
            gh('-X', 'POST', f'repos/{REPO}/actions/workflows/{fitxer}/dispatches',
               '-f', 'ref=main', *opcions)
        except RuntimeError as e:
            informe['errors'].append(f'{fitxer}: no s\'ha pogut llançar ({e})')
            continue
        r = espera(fitxer, abans)
        if fitxer == 'actualitza.yml' and r is not None:
            encadena_desde = abans
        if r is None:
            informe['errors'].append(f'{fitxer}: llançat però no ha acabat en {ESPERA_MAX // 60} min')
        elif r['conclusion'] == 'success':
            informe['llancats'].append(f"{fitxer}: no s'havia executat; llançat a mà i correcte {r['html_url']}")
        else:
            informe['errors'].append(
                f"{fitxer}: no s'havia executat; llançat a mà i ha acabat en «{r['conclusion']}» {r['html_url']}")

    try:
        be, text = publicacio(prova)
        informe['ok' if be else 'errors'].append(text)
    except RuntimeError as e:
        informe['errors'].append(f'[publicació] no puc comparar main amb el que hi ha publicat ({e})')
    try:
        informe['errors'] += workflows_fallats()
    except RuntimeError as e:
        informe['errors'].append(f'[workflow] no puc llegir els workflows ({e})')
    try:
        avisos, url = avisos_captures()
        informe['errors'] += avisos
        if url:
            informe['ok'].append(f'captures llegides de {url}')
    except (RuntimeError, ValueError) as e:
        informe['errors'].append(f'[captures] no puc llegir l\'informe ({e})')

    try:
        avisos, url = avisos_visitants()
        informe['errors'] += avisos
        if url:
            informe['ok'].append(f'errors i lentitud dels visitants llegits de {url}')
    except (RuntimeError, ValueError) as e:
        informe['errors'].append(f"[visitants] no puc llegir l'informe ({e})")

    try:
        informe['estacions'] = estacions.informe()
    except (OSError, ValueError, KeyError, RuntimeError) as e:   # si només falta Andorra, surt a «sense_font»
        informe['errors'].append(f"[estacions] no puc llegir les lectures de la XEMA ({e})")

    print('=====GUARDIA_JSON=====')
    print(json.dumps(informe, ensure_ascii=False, indent=1))
    print('=====FI_GUARDIA_JSON=====')
    return 1 if informe['errors'] else 0


if __name__ == '__main__':
    sys.exit(main())
