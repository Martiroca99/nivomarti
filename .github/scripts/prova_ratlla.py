"""Rutes que acaben a la ratlla de França o de l'Aragó: on el mapa de neu s'acaba no hi ha «sense neu», hi falten dades.

El 23-12-2026 unes quantes rutes hi sortien amb massa porteig i amb històries de neu massa curtes. Aquí es tornen a calcular amb el codi
d'ara (scripts/llocs.py i scripts/llocs_historia.py), sense desar res, i es comprova el resultat i també el que hi ha publicat:
  - arran del límit, una mostra que la capa a part (scripts/neu_rutes.py) veu nevada no pot sortir «sense neu»;
  - les mostres retallades pel límit no compten a la història, i dues rutes veïnes no poden tenir històries gaire diferents.

    python3 .github/scripts/prova_ratlla.py      (numpy i Pillow; uns 15 segons)
"""
import contextlib
import io
import os
import sys

ARREL = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.chdir(ARREL)
sys.path.insert(0, 'scripts')
import llocs  # noqa: E402
import llocs_historia as lh  # noqa: E402

mal = []
rutes = llocs.llegeix('dades', 'rutes', 'rutes.json')['rutes']
zones, actual = llocs.Zones(), llocs.llegeix('dades', 'actual.json')
vista = llocs.Vista(actual)


# ---------- la neu d'avui i el porteig
class SenseGruix:
    def baix_dalt(self, _):
        return None


fora = llocs.neu_de_fora({r['id']: vista.dia(*{m[6] for m in r['mostres'] if m[6]}) for r in rutes}.get)
ara = llocs.calcula_rutes(llocs.Neu20(vista.mapa), zones, SenseGruix(), vista)
desat = llocs.llegeix('dades', 'llocs.json')
for i, c in desat.get('est', {}).get('rutes', {}).items():
    desat['rutes'][i].update(c)
n = 0
for r in rutes:
    capa = fora.get(r['id'])
    if not capa:
        continue
    vora = [i for i, m in enumerate(r['mostres']) if zones.de(m[1], m[2])['dins'] and capa.pixel(m[1], m[2])
            and llocs.toca_limit(m[1], m[2], zones, 30) and capa.estat(m[1], m[2]) in ('neu', 'clapes')]
    n += len(vora)
    for nom, estat in (('codi', ara[r['id']]['estat']), ('publicat', desat['rutes'][r['id']]['estat'] if desat['rutes'][r['id']].get('data', desat['data']) == ara[r['id']].get('data', vista.data) else None)):
        if estat and any(estat[i] == 's' for i in vora):
            mal.append('%s (%s): a la ratlla surt «sense neu» on la imatge hi veu neu, als metres %s' % (r['id'], nom, [r['mostres'][i][0] for i in vora if estat[i] == 's'][:5]))

# ---------- la història
fet = {}
desa, lh.json.dump = lh.json.dump, lambda o, f, **k: fet.update(o)
obre, lh.open = open, lambda f, mode='r', **k: io.StringIO() if 'w' in mode else obre(f, mode, **k)
try:
    with contextlib.redirect_stdout(io.StringIO()):
        lh.main()
finally:
    lh.json.dump = desa
    del lh.open
dins = {r['id']: sum(bool(m[6] and (zones.de(m[1], m[2]) or {}).get('dins')) for m in r['mostres']) for r in rutes}
for nom, H in (('codi', fet['rutes']), ('publicat', llocs.llegeix('dades', 'llocs_historia.json')['rutes'])):
    if H['pic-dona-vallter']['mostres'] >= dins['pic-dona-vallter']:
        mal.append('història (%s): les mostres del Pic de la Dona que retalla el límit hi compten com a «sense neu»' % nom)
    a, b = (H[k]['calendari']['mediana'] for k in ('pic-dona-vallter', 'bastiments-vallter'))
    if abs(a - b) > 6:
        mal.append('història (%s): Pic de la Dona i Bastiments són veïns i tenen %s i %s setmanes' % (nom, a, b))

for x in mal:
    print('::error::' + x)
print('Rutes a la ratlla: %d mostres nevades arran del límit, %d problemes' % (n, len(mal)))
sys.exit(1 if mal else 0)
