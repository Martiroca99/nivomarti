"""Altituds de les estacions de la XEMA: el catàleg de la font pot arribar sense el punt decimal (28-12-2026: Núria, «19710»).

python3 .github/scripts/prova_altitud_xema.py     (sense dependències de Python ni xarxa; cal node)

Comprova que corregeix() (scripts/altitud_xema.py) i altXema() (comu.js) tornen els metres bons amb la font trencada i amb la font
bona, que cap codi llegeix «altitud» del catàleg sense passar-hi i que cap altitud desada és impossible.
"""
import json
import re
import subprocess
import sys
from pathlib import Path

ARREL = Path(__file__).resolve().parents[2]
sys.dont_write_bytecode = True
sys.path[:0] = [str(ARREL / 'scripts')]
import altitud_xema  # noqa: E402

# (codi, com arriba trencada, com arriba bé, metres). Valors reals de la font; Montmeló hi és com a real de 32 bits
CASOS = [('DG', '19710', '1971.0', 1971), ('Z2', '25370', '2537.0', 2537), ('DP', '10960', '1096.0', 1096), ('YN', '10290', '1029.0', 1029),
         ('Z1', '22620', '2262.0', 2262), ('CG', '14050', '1405.0', 1405)]
BAIXES = [('MONT', '7519999694824219', '75.19999694824219', 75.2), ('MAR', '30', '3.0', 3)]


def js(valors):
    codi = ("const fs=require('fs'),vm=require('vm'),s=fs.readFileSync(process.argv[1],'utf8'),i=s.indexOf('window.altXema = function'),"
            "w={};vm.runInNewContext(s.slice(i,s.indexOf('};',i)+2),{window:w,Math,Number});"
            "console.log(JSON.stringify(JSON.parse(process.argv[2]).map(v=>w.altXema(v))))")
    return json.loads(subprocess.run(['node', '-e', codi, str(ARREL / 'comu.js'), json.dumps(valors)], check=True, capture_output=True, text=True).stdout)


def main():
    cat = lambda i, casos: [{'codi_estacio': c[0], 'altitud': c[i]} for c in casos]   # noqa: E731
    metres = lambda files: [float(e['altitud']) for e in files]   # noqa: E731
    tots = CASOS + BAIXES
    esperat = [float(c[3]) for c in tots]
    assert metres(altitud_xema.corregeix(cat(1, tots))) == esperat, 'font trencada'
    bona = cat(2, tots)
    assert altitud_xema.corregeix(bona) is bona, 'amb la font bona no s\'ha de tocar res'
    assert js([c[1] for c in CASOS]) == js([c[2] for c in CASOS]) == [c[3] for c in CASOS], 'altXema() de comu.js'
    assert js([None, '']) == [None, None], 'sense altitud no pot ser 0 m'
    try:
        altitud_xema.corregeix([{'codi_estacio': 'X', 'altitud': '99999'}])
    except ValueError:
        pass
    else:
        raise AssertionError('una altitud que continua sent impossible ha d\'aturar el càlcul')

    # Qui llegeix el catàleg (taula yqwd-vj5e) ha de passar per la correcció
    noms = [f for f in subprocess.check_output(['git', 'ls-files', '--cached', '--others', '--exclude-standard', '*.js', '*.py', '*.html'], cwd=ARREL, text=True).split('\n')
            if f and not re.match(r'(es|en|vendor|\.github/scripts)/', f)]
    sense = []
    for f in noms:
        t = (ARREL / f).read_text(encoding='utf-8')
        if 'yqwd-vj5e' in t and re.search(r'\.altitud\b|\[.altitud.\]', t) and f != 'scripts/altitud_xema.py' and not re.search(r'altXema\(|corregeix\(', t):
            sense.append(f)
    assert not sense, 'llegeixen l\'altitud del catàleg sense altXema() ni corregeix(): %s' % ', '.join(sense)

    # El que hi ha desat
    mal = []
    for f in sorted((ARREL / 'dades' / 'gruix' / 'dies').glob('*.json')):
        mal += ['%s %s: %s m' % (f.name, c, e['z']) for c, e in json.loads(f.read_text(encoding='utf-8')).get('est', {}).items() if not 0 < e['z'] <= 3400]
    assert not mal, 'altituds impossibles desades: %s' % '; '.join(mal[:8])
    print('Altituds de la XEMA: iguals al navegador i a Python, amb la font trencada i amb la bona; les desades són possibles.')


if __name__ == '__main__':
    main()
