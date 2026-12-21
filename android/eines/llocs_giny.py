"""Llista de cims i estacions que porta l'app per al giny (res/raw/giny_llocs.json), de dades/llocs.json.
L'app fa servir la llocs.json baixada quan en té; aquesta és només per si el telèfon encara no n'ha baixat cap.

Ús: python3 android/eines/llocs_giny.py
"""
import json
import os

ARREL = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ll = json.load(open(os.path.join(ARREL, 'dades', 'llocs.json'), encoding='utf-8'))
out = {m: {k: {c: v[c] for c in ('nom', 'alt', 'zona') if c in v} for k, v in ll[m].items()} for m in ('cims', 'estacions')}
desti = os.path.join(ARREL, 'android', 'app', 'src', 'main', 'res', 'raw', 'giny_llocs.json')
json.dump(out, open(desti, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(desti, sum(len(v) for v in out.values()), 'llocs')
