"""Prova de les dades del paquet d'Instagram: cap estació amb el sensor inestable i cap pista que contradigui la solució.

  python3 .github/scripts/prova_instagram_dades.py
"""
import datetime as dt
import json
import os
import subprocess
import sys
import tempfile

ARREL = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ARA = dt.datetime(2026, 12, 24, 7, 30)
# Lectures reals de Bonabé del 23 al 24-12-2026 (cada 30 min), que el filtre de pics del web deixa passar
BONABE = [50, 49, 49, 48, 49, 49, 48, 48, 48, 48, 48, 49, 48, 64, 69, 48, 59, 48, 47, 66, 57, 55, 54, 61, 52]
CASOS = {   # codi: (lectures, surt al paquet?)
    'BONABE': (BONABE, False),
    'ESTABLE': ([62] * 24 + [63], True),
    'NEVADA': ([20 + 2 * i for i in range(25)], True),               # 48 cm en 12 h, sempre amunt
    'ASSENTA': ([90 - i for i in range(25)], True),
    'SOROLL': ([40 + i % 2 for i in range(25)], True),               # 1 cm amunt i avall: normal en un sensor d'ultrasons
}


def main():
    errors = []
    with tempfile.TemporaryDirectory() as t:
        L = [{'codi_estacio': c, 'valor_lectura': str(v), 'codi_estat': 'T',
              'data_lectura': (ARA - dt.timedelta(minutes=30 * (len(s) - 1 - i))).isoformat() + '.000'}
             for c, (s, _) in CASOS.items() for i, v in enumerate(s)]
        E = [{'codi_estacio': c, 'nom_estacio': c, 'altitud': '2000', 'nom_comarca': 'Pallars Sobirà'} for c in CASOS]
        f = [os.path.join(t, n) for n in ('l.json', 'e.json', 's.json')]
        for cami, dades in zip(f, (L, E)):
            with open(cami, 'w', encoding='utf-8') as fh:
                json.dump(dades, fh)
        subprocess.run(['node', os.path.join(ARREL, 'xarxes', 'instagram_xema.js'), *f], check=True)
        with open(f[2], encoding='utf-8') as fh:
            surten = {e['codi']: e['gruix'] for e in json.load(fh)['est']}
    for c, (s, ha_de_sortir) in CASOS.items():
        if (c in surten) != ha_de_sortir:
            errors.append('%s: %s' % (c, 'falta al paquet' if ha_de_sortir else 'no hauria de sortir'))
        elif ha_de_sortir and surten[c] != s[-1]:
            errors.append('%s: surt %s i ha de sortir %s' % (c, surten[c], s[-1]))
    sys.path.insert(0, os.path.join(ARREL, 'xarxes'))
    try:
        import instagram_foto as F
    except ImportError as ex:
        print('Pistes dels cims sense provar (falta %s)' % ex.name)
    else:
        with open(os.path.join(ARREL, 'dades', 'llocs.json'), encoding='utf-8') as fh:
            cims = json.load(fh)['cims']
        for cid, c in cims.items():
            if 'Cadí' in c['nom'] and 'Cadí' not in F.on_es(cid, c):
                errors.append('%s: la pista diu «%s»' % (c['nom'], F.on_es(cid, c)))
            if c['nom'].replace('Pic de ', '').replace('Tuc de ', '').split()[0] in F.on_es(cid, c):
                errors.append('%s: la pista «%s» ja diu la resposta' % (c['nom'], F.on_es(cid, c)))
        bons = {"a l'Aran", 'a la Ribagorçana', 'a la Pallaresa', 'a Perafita-Puigpedrós', 'al Cadí-Moixeró', 'al Ter-Freser', 'al Prepirineu'}
        errors += ['zona mal escrita: «%s»' % x for x in {F.I.de_zona(z) for z in F.I.CURT} ^ bons]
        for z in F.I.J('dades/timelapse/index.json')['temporades'].values():
            if any(w.get('amaga') and F.V.compta(w) for w in z):
                errors.append('una setmana amagada al web compta als reels')
        D = F.I.Dades(ARA.date().isoformat())
        for z in F.I.CURT:
            if D.anells(z):
                foto = D.retall(*F.centre_zona(D, z), 1080, 820)[0].convert('L')
                if sum(foto.histogram()[:2]) > .02 * 1080 * 820:
                    errors.append('%s: la foto té un tros sense imatge' % z)
    print('\n'.join('ERROR ' + e for e in errors) or "Dades d'Instagram: correcte")
    sys.exit(1 if errors else 0)


if __name__ == '__main__':
    main()
