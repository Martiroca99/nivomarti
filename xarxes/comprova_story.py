"""Comprova que la story del dia (img/story*.jpg) diu el mateix que la portada (una sola veritat).

Compara les xifres que xarxes/story.py ha dibuixat (dades/story.json) amb dades/avui.json (les de la portada, el widget i
la targeta) i amb la data de l'última imatge (dades/actual.json): data, km² nevats, % nevat i % de l'habitual.
Si alguna no coincideix, surt amb error i la feina queda en vermell. No fa servir Earth Engine.

Ús: python xarxes/comprova_story.py   (després de targeta.py i story.py)
"""
import json
import os
import sys

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ZONA = "Tota l'àrea"


def llegeix(nom):
    with open(os.path.join(ARREL, 'dades', nom), encoding='utf-8') as fh:
        return json.load(fh)


def diferencies(story, avui, act):
    z = (avui.get('zones') or {}).get(ZONA) or {}
    parells = [
        ("data de la imatge (actual.json)", story.get('data'), act.get('data')),
        ("data de la imatge (avui.json)", story.get('data'), avui.get('data')),
        ('km² nevats', story.get('km2'), z.get('km2')),
        ('% nevat', story.get('pct_nevat'), z.get('pct_nevat')),
        ('posició entre temporades', story.get('posicio'), z.get('posicio')),
        ("% de l'habitual", story.get('habitual'), avui.get('habitual')),
    ]
    return [f'{nom}: la story diu {a!r} i la portada {b!r}' for nom, a, b in parells if a != b]


def main():
    try:
        story, avui, act = llegeix('story.json'), llegeix('avui.json'), llegeix('actual.json')
    except (OSError, ValueError) as e:
        print('No es poden llegir les xifres de la story:', e)
        return 1
    dif = diferencies(story, avui, act)
    for d in dif:
        print('::error title=Story diferent de la portada::' + d)
    if not dif:
        print(f"Story = portada: {story['data']}, {story['km2']} km², {story['pct_nevat']} %, {story['habitual']} % de l'habitual")
    return 1 if dif else 0


if __name__ == '__main__':
    sys.exit(main())
