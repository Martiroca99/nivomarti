#!/usr/bin/env python3
"""Vigila quant creix el repositori i quant ocupa el web publicat. Explicació: docs/pes-repositori.md

  python3 .github/scripts/pes_repositori.py            el que afegeix la branca respecte d'origin/main (versions.yml, a cada proposta)
  python3 .github/scripts/pes_repositori.py --prova    comprova la mateixa eina amb un repositori de mentida

Tot el que entra a Git s'hi queda per sempre, encara que després s'esborri. Per això es miren tots els commits
de la branca, i no només els fitxers que hi queden al final.
Si el pes és volgut, una línia «Pes-acceptat: <motiu>» al missatge d'un dels commits deixa passar la proposta.
"""
import fnmatch
import os
import re
import subprocess
import sys
import tempfile

MB = 1e6
MAX_PROPOSTA = 8 * MB       # el que pot afegir una proposta (les de cada dia n'afegeixen menys d'1)
MAX_FITXER = 3 * MB         # un sol fitxer
MAX_PAQUET = 1 * MB         # vídeos, comprimits i programes: van a un release o als fitxers del projecte
PAQUETS = ('.mp4', '.mov', '.m4v', '.mkv', '.webm', '.avi', '.zip', '.gz', '.tar', '.7z', '.aab', '.apk', '.tif', '.tiff', '.psd')
LIMIT_WEB = 1000 * MB       # GitHub Pages: el web publicat no pot passar d'1 GB
AVIS_WEB = 700 * MB


def git(*args, **k):
    return subprocess.run(['git', '-c', 'core.quotePath=false', *args], check=True, capture_output=True, text=True, **k).stdout


def nous(base, cap='HEAD', carpeta=None):
    """Fitxers (totes les versions) que hi ha a «cap» i no a «base»: [(bytes que ocupen a Git, camí)], els grossos primer."""
    # Una branca que continua després de fusionar-se en un sol commit porta fitxers que main ja té: es miren tots els de la base
    vells = {li.split(' ', 1)[0] for li in git('rev-list', '--objects', base, cwd=carpeta).splitlines()}
    objectes = '\n'.join(li for li in git('rev-list', '--objects', cap, '--not', base, cwd=carpeta).splitlines()
                         if li.split(' ', 1)[0] not in vells)
    if not objectes:
        return []
    linies = git('cat-file', '--batch-check=%(objecttype) %(objectsize:disk) %(rest)', input=objectes, cwd=carpeta).splitlines()
    parts = [li.split(' ', 2) for li in linies]
    return sorted(((int(p[1]), p[2]) for p in parts if p[0] == 'blob'), reverse=True)


def problemes(fitxers):
    p = ['%s: %.1f MB (màxim %.0f)' % (cami, mida / MB, limit / MB) for mida, cami in fitxers
         for limit in [MAX_PAQUET if cami.lower().endswith(PAQUETS) else MAX_FITXER] if mida > limit]
    total = sum(m for m, _ in fitxers)
    if total > MAX_PROPOSTA:
        p.append('en total, %.1f MB (màxim %.0f)' % (total / MB, MAX_PROPOSTA / MB))
    return p


def acceptat(base, cap='HEAD', carpeta=None):
    m = re.search(r'^Pes-acceptat:[ \t]*(\S.*)$', git('log', '--format=%B', cap, '--not', base, cwd=carpeta), re.M)
    return m.group(1).strip() if m else None


def exclosos(arrel):
    """Les carpetes d'«exclude» de _config.yml, que no es publiquen."""
    text = open(os.path.join(arrel, '_config.yml'), encoding='utf-8').read()
    bloc = re.search(r'^exclude:[^\n]*\n((?:[ \t]+[^\n]*\n?|[ \t]*#[^\n]*\n|\n)+)', text, re.M)
    return [x.strip('"\'/') for x in re.findall(r'^\s*-\s*([^\s#]+)', bloc.group(1), re.M)] if bloc else []


def pes_web(arrel, cap='HEAD'):
    """Bytes que es publiquen: els fitxers del commit, menys els exclosos i els que Jekyll no copia (comencen per . o _)."""
    fora, total = exclosos(arrel), 0
    for li in git('ls-tree', '-r', '-l', cap, cwd=arrel).splitlines():
        dades, cami = li.split('\t', 1)
        primer = cami.split('/')[0]
        if (primer[0] in '._' and primer != '.well-known') or any(cami == x or cami.startswith(x + '/') or fnmatch.fnmatch(cami, x) for x in fora):
            continue
        total += int(dades.split()[3])
    return total


def main():
    arrel = git('rev-parse', '--show-toplevel').strip()
    web = pes_web(arrel)
    print('Web publicat: %.0f MB de %.0f' % (web / MB, LIMIT_WEB / MB))
    if web > AVIS_WEB:
        print('::warning::El web publicat ocupa %.0f MB i GitHub Pages no en deixa passar de %.0f' % (web / MB, LIMIT_WEB / MB))
    fitxers = nous('origin/main')
    print('Pes que s\'afegeix per sempre al repositori: %.2f MB' % (sum(m for m, _ in fitxers) / MB))
    for mida, cami in fitxers[:8]:
        print('  %7.2f MB  %s' % (mida / MB, cami))
    p = problemes(fitxers)
    motiu = acceptat('origin/main') if p else None
    if motiu:
        print('::warning::Pes acceptat (%s): %s' % (motiu, '; '.join(p[:4])))
    elif p:
        print('::error::Massa pes per a Git: ' + '; '.join(p[:8]) + '. Què s\'hi pot fer: docs/pes-repositori.md')
        return 1
    return 0


def prova():
    with tempfile.TemporaryDirectory() as d:
        def desa(nom, mida, missatge):
            os.makedirs(os.path.dirname(os.path.join(d, nom)) or d, exist_ok=True)
            with open(os.path.join(d, nom), 'wb') as fh:
                fh.write(os.urandom(int(mida)))
            git('add', '-A', cwd=d)
            git('-c', 'user.name=p', '-c', 'user.email=p@p', 'commit', '-qm', missatge, cwd=d)
        git('init', '-qb', 'main', cwd=d)
        with open(os.path.join(d, '_config.yml'), 'w', encoding='utf-8') as fh:
            fh.write('include: [".well-known"]\n# comentari\nexclude:\n  - videos   # nota\n\n  - "eines/"\n')
        desa('a.jpg', 1000, 'base')
        desa('videos/v.mp4', 5000, 'vídeo que no es publica')
        desa('.github/x', 5000, 'no es publica')
        assert exclosos(d) == ['videos', 'eines'], exclosos(d)
        config = os.path.getsize(os.path.join(d, '_config.yml'))
        assert pes_web(d) == 1000, (pes_web(d), config)
        git('tag', 'base', cwd=d)
        assert problemes(nous('base', carpeta=d)) == []
        desa('petita à.jpg', 0.5 * MB, 'normal')
        assert problemes(nous('base', carpeta=d)) == []
        desa('b.mp4', 1.5 * MB, 'vídeo')
        os.remove(os.path.join(d, 'b.mp4'))
        desa('c.txt', 10, 'esborrat: el pes hi continua sent')
        p = problemes(nous('base', carpeta=d))
        assert len(p) == 1 and p[0].startswith('b.mp4'), p
        for i in range(4):
            desa('foto%d.jpg' % i, 2 * MB, 'foto')
        p = problemes(nous('base', carpeta=d))
        assert len(p) == 2 and p[1].startswith('en total'), p
        assert acceptat('base', carpeta=d) is None
        desa('d.txt', 10, 'títol\n\nPes-acceptat:   \n')
        assert acceptat('base', carpeta=d) is None        # sense motiu no val
        desa('e.txt', 10, 'títol\n\nPes-acceptat: fotos noves de la pàgina X\n')
        assert acceptat('base', carpeta=d) == 'fotos noves de la pàgina X'
        # Tot fusionat en un sol commit, i després esborrat de la base: la branca vella no hi torna a comptar
        arbre = git('rev-parse', 'HEAD^{tree}', cwd=d).strip()
        aixafat = git('-c', 'user.name=p', '-c', 'user.email=p@p', 'commit-tree', arbre, '-p', 'base', '-m', 'fusió', cwd=d).strip()
        buit = git('-c', 'user.name=p', '-c', 'user.email=p@p', 'commit-tree', 'base^{tree}', '-p', aixafat, '-m', 'esborra', cwd=d).strip()
        nomes = {c for _, c in nous(buit, carpeta=d)}
        assert nomes == {'b.mp4'}, nomes
    print('pes_repositori.py: correcte')
    return 0


if __name__ == '__main__':
    sys.exit(prova() if '--prova' in sys.argv else main())
