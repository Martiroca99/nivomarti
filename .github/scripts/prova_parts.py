#!/usr/bin/env python3
"""La feina «estats» de fum.yml va repartida en unes quantes màquines: que cap prova no es quedi sense fer.

Un pas amb la part mal escrita, o sense part, no donaria cap error: senzillament no correria enlloc, o correria a tot arreu. Es mira que cada
prova digui exactament una part que existeix, que cap part no estigui buida i que cap prova no hi surti dues vegades.

Ús:  python .github/scripts/prova_parts.py
"""
import collections
import os
import re
import sys

FUM = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'workflows', 'fum.yml')


def problemes(text):
    feina = re.search(r'^  estats:\n(.*?)(?=^  \S|\Z)', text, re.M | re.S)
    llista = feina and re.search(r'^        part: \[(.+)\]$', feina.group(1), re.M)
    if not llista:
        return ['no trobo la feina «estats» amb les seves parts'], 0
    parts, mal, vistes, plenes = [p.strip() for p in llista.group(1).split(',')], [], collections.Counter(), set()
    for pas in re.split(r'^      - ', feina.group(1), flags=re.M)[1:]:
        proves = set(re.findall(r'\bprova_\w+\.py', pas)) - {'prova_parts.py'}
        if not proves:
            continue
        nom, vistes = ', '.join(sorted(proves)), vistes + collections.Counter(proves)
        cond = re.search(r"^        if: matrix\.part == '([^']+)'$", pas, re.M)
        if not cond:
            mal.append(nom + ': no diu a quina part va')
        elif cond.group(1) not in parts:
            mal.append('%s: la part «%s» no existeix' % (nom, cond.group(1)))
        else:
            plenes.add(cond.group(1))
    mal += ['%s surt en %d passos' % x for x in vistes.items() if x[1] > 1]
    mal += ['la part «%s» no té cap prova' % p for p in parts if p not in plenes]
    return mal, len(vistes)


if __name__ == '__main__':
    with open(FUM, encoding='utf-8') as f:
        mal, n = problemes(f.read())
    print('\n'.join('::error::' + m for m in mal) or '%d proves repartides, cap de perduda' % n)
    sys.exit(1 if mal else 0)
