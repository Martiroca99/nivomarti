"""Munta els reels de xarxes/reels-dia amb HyperFrames i en comprova el resultat.

  python xarxes/hf/renderitza.py --out carpeta [dia ...]       els projectes d'aquells dies (tots, si no se'n diu cap)

Cada projecte és una carpeta xarxes/reels-dia/<dia>_<HH>/ amb index.html i dades.js (l'animació i les xifres, ja aprovades),
reel.json (nom, text, portada, durada i música) i portada.jpg (com ha de ser el fotograma de portada). Les imatges es baixen o
es fan en el moment (mon.py) i el vídeo no va a Git (docs/pes-repositori.md): surt a <out>/<dia>_<HH>.mp4, d'on l'agafa
instagram.py. Un vídeo que no s'assembla a la portada aprovada, o que no té la mida i la durada que toquen, no es desa.
Cal haver fet abans «npm ci» en aquesta carpeta; el navegador es diu amb CHROME.
"""
import argparse
import glob
import json
import os
import shutil
import subprocess
import sys
import tempfile

import numpy as np
from PIL import Image

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
import mon  # noqa: E402  (posa xarxes/ al camí)
import instagram_musica  # noqa: E402

FPS = 30
GSAP = '<!-- GSAP: el posa xarxes/hf/renderitza.py -->'


def comprova(mp4, projecte, r):
    """Problemes del vídeo acabat; una llista buida vol dir que pot sortir."""
    q = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'stream=codec_type,codec_name,width,height:format=duration', '-of', 'json', mp4],
                       capture_output=True, text=True, check=True)
    d = json.loads(q.stdout)
    v = [s for s in d['streams'] if s['codec_type'] == 'video']
    p = []
    if not v or (v[0]['codec_name'], v[0]['width'], v[0]['height']) != ('h264', 1080, 1920):
        p.append('no és un H.264 de 1080 × 1920')
    if not any(s['codec_type'] == 'audio' for s in d['streams']):
        p.append('no té so')
    if abs(float(d['format']['duration']) - r['durada']) > .15:
        p.append('dura %s s i n\'havia de durar %s' % (d['format']['duration'], r['durada']))
    if not os.path.exists(os.path.join(projecte, 'portada.jpg')):
        return p
    cru = subprocess.run(['ffmpeg', '-v', 'error', '-ss', str(r['portada_ms'] / 1000), '-i', mp4, '-frames:v', '1', '-vf', 'scale=270:480',
                          '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], capture_output=True, check=True).stdout
    a = np.frombuffer(cru, 'uint8').reshape(480, 270, 3).astype('int16')
    b = np.asarray(Image.open(os.path.join(projecte, 'portada.jpg')).convert('RGB').resize((270, 480))).astype('int16')
    dif = float(np.abs(a - b).mean())
    print('  portada: diferència mitjana %.1f de 255' % dif)
    if dif > 8:
        p.append("la portada no s'assembla a l'aprovada (%.1f)" % dif)
    return p


def munta(projecte, c):
    """La carpeta c amb tot el que cal per renderitzar: el projecte, les imatges originals, la música, la lletra i GSAP."""
    r = json.load(open(os.path.join(projecte, 'reel.json'), encoding='utf-8'))
    shutil.copytree(projecte, c)
    os.makedirs(c + '/img', exist_ok=True)
    os.makedirs(c + '/lletra', exist_ok=True)
    shutil.copy(os.path.join(mon.ARREL, 'xarxes', 'lletra', 'SofiaSansSemiCondensed.ttf'), c + '/lletra')
    shutil.copy(os.path.join(AQUI, 'relleu.webp'), c + '/img')
    shutil.copy(os.path.join(AQUI, 'node_modules', 'gsap', 'dist', 'gsap.min.js'), c)
    h = open(c + '/index.html', encoding='utf-8').read()
    if GSAP not in h:
        raise ValueError('a index.html li falta la línia «%s»' % GSAP)
    open(c + '/index.html', 'w', encoding='utf-8').write(h.replace(GSAP, '<script src="gsap.min.js"></script>'))
    json.dump({'name': r['nom'].replace('_', '-')}, open(c + '/hyperframes.json', 'w'))
    if r['fotos']:
        mon.fotos(r['fotos'], c + '/img')
    if r.get('sentinel'):
        mon.sentinel(r['sentinel'], c + '/img')
    instagram_musica.desa(c + '/musica.wav', r['durada'], r['musica'])
    return r


def fes(projecte, desti):
    with tempfile.TemporaryDirectory() as t:
        c, mp4 = os.path.join(t, 'reel'), os.path.join(t, 'reel.mp4')
        try:
            r = munta(projecte, c)
        except (OSError, ValueError) as e:
            return ['%s: %s' % (type(e).__name__, e)]
        if not os.path.exists(os.path.join(projecte, 'portada.jpg')):       # reel automàtic: no l'ha mirat ningú
            import revisa_quadre
            p = revisa_quadre.revisa(c)
            if p:
                return p
        nav = os.environ.get('CHROME')
        entorn = dict(os.environ, **({'PUPPETEER_EXECUTABLE_PATH': nav, 'HYPERFRAMES_BROWSER_PATH': nav} if nav else {}))
        s = subprocess.run(['node', os.path.join(AQUI, 'node_modules', 'hyperframes', 'bin', 'hyperframes.mjs'), 'render', '-f', str(FPS), '-q', 'high',
                            '--crf', '18', '-w', '4', '--experimental-fast-capture', '-o', mp4], cwd=c, env=entorn, capture_output=True, text=True, timeout=900)
        if s.returncode or not os.path.exists(mp4):
            return ['HyperFrames ha fallat: ' + (s.stdout + s.stderr)[-1500:]]
        p = comprova(mp4, projecte, r)
        if not p:
            shutil.move(mp4, desti)
            shutil.copy(os.path.join(projecte, 'reel.json'), desti[:-4] + '.json')
        return p


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('dies', nargs='*')
    ap.add_argument('--out', required=True)
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    malament = 0
    for f in sorted(glob.glob(os.path.join(mon.ARREL, 'xarxes', 'reels-dia', '*', 'reel.json'))):
        projecte = os.path.dirname(f)
        nom = os.path.basename(projecte)
        desti = os.path.join(a.out, nom + '.mp4')
        if (a.dies and nom[:10] not in a.dies) or os.path.exists(desti):
            continue
        print(nom, flush=True)
        p = fes(projecte, desti)
        malament += bool(p)
        for x in p:
            print('::error::%s: %s' % (nom, x))
    return 1 if malament else 0


if __name__ == '__main__':
    sys.exit(main())
