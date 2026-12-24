"""Música de fons dels reels: 15 peces d'autors i estils diferents, amb llicència CC0 (xarxes/musica/musica.json en diu la font).

  python xarxes/instagram_musica.py peça sortida.wav [--durada 20]

Cada hora de publicació té el seu grup de peces, sense cap en comú, i dins de cada grup van per torns: la mateixa peça no surt mai dos
dies seguits. «migdia» és el reel de les 13 h, «vespre» el de les 21 h (el dels hiverns en té una de fixa, perquè les fotos canvien a
80 pulsacions per minut) i «puja», «baixa» i «dades», els de les 18 h (xarxes/hf/historia.py), segons la història.
Les peces són a -14 LUFS, com demanen les xarxes. Per treure'n una, n'hi ha prou d'esborrar-la del seu torn.

Els números són la música antiga, feta amb sintetitzador; només els fa servir el reel del 24 de desembre de 2026."""
import argparse
import json
import os
import subprocess
import wave

import numpy as np

SR = 44100
CARPETA = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'musica')
M = json.load(open(os.path.join(CARPETA, 'musica.json'), encoding='utf-8'))
# Progressions de quatre acords (graus sobre l'escala major): cada acord dura un compàs.
PROGRESSIONS = [
    [(9, 'm'), (5, 'M'), (0, 'M'), (7, 'M')],      # vi  IV  I   V
    [(0, 'M'), (9, 'm'), (5, 'M'), (7, 'M')],      # I   vi  IV  V
    [(9, 'm'), (0, 'M'), (5, 'M'), (7, 'M')],      # vi  I   IV  V
    [(0, 'M'), (7, 'M'), (9, 'm'), (5, 'M')],      # I   V   vi  IV
    [(5, 'M'), (0, 'M'), (9, 'm'), (7, 'M')],      # IV  I   vi  V
]
ARPEGIS = [[0, 2, 1, 2, 3, 2, 1, 2], [0, 1, 2, 3, 2, 1, 2, 1], [0, 2, 3, 2, 1, 2, 3, 1], [3, 2, 1, 0, 1, 2, 3, 2]]


def hz(midi):
    return 440.0 * 2 ** ((midi - 69) / 12)


def passa_baix(x, tall, pendent=2.0):
    """Filtre suau fet a l'espectre: deixa passar per sota de «tall» (Hz)."""
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    return np.fft.irfft(X / (1 + (f / tall) ** (2 * pendent)) ** .5, len(x))


def passa_alt(x, tall):
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    return np.fft.irfft(X * (f / tall) ** 2 / (1 + (f / tall) ** 4) ** .5, len(x))


def posa(pista, so, t0, pan=0.0, guany=1.0):
    """Suma «so» (mono) a la pista estèreo a partir del segon t0, amb panoràmica -1…1."""
    i = max(0, int(t0 * SR))
    if i >= pista.shape[1]:
        return
    so = so[:pista.shape[1] - i]
    pista[0, i:i + len(so)] += so * guany * np.cos((pan + 1) * np.pi / 4)
    pista[1, i:i + len(so)] += so * guany * np.sin((pan + 1) * np.pi / 4)


def coixi(freq, durada, rng):
    """Nota llarga de coixí: tres oscil·ladors una mica desafinats, amb harmònics suaus i entrada lenta."""
    t = np.arange(int(durada * SR)) / SR
    so = np.zeros_like(t)
    for des in (-.06, 0, .07):
        f = freq * 2 ** (des / 12)
        fase = rng.uniform(0, 2 * np.pi)
        for n in range(1, 7):
            so += np.sin(2 * np.pi * f * n * t + fase * n) / n ** 1.7
    at, re = min(1.2, durada * .35), min(1.6, durada * .4)
    env = np.minimum(1, t / at) * np.minimum(1, (durada - t) / re)
    return so * env ** 1.5 * (1 + .08 * np.sin(2 * np.pi * .23 * t + rng.uniform(0, 6)))


def pols(freq, durada=1.6, to=.42):
    """Nota curta d'arpegi, entre piano elèctric i arpa: atac ràpid i cua que s'apaga."""
    t = np.arange(int(durada * SR)) / SR
    so = np.sin(2 * np.pi * freq * t) + .35 * np.sin(2 * np.pi * 2 * freq * t) * np.exp(-t / (to * .5)) \
        + .12 * np.sin(2 * np.pi * 3 * freq * t) * np.exp(-t / (to * .3))
    return so * np.exp(-t / to) * np.minimum(1, t / .004)


def campana(freq, durada=4.0):
    t = np.arange(int(durada * SR)) / SR
    so = sum(a * np.sin(2 * np.pi * freq * r * t) * np.exp(-t / d) for r, a, d in ((1, 1, 1.6), (2.01, .4, .9), (2.99, .18, .5), (4.2, .08, .3)))
    return so * np.minimum(1, t / .006)


def bombo():
    t = np.arange(int(.32 * SR)) / SR
    f = 46 + 60 * np.exp(-t / .035)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / .11)


def reverberacio(pista, rng, cua=2.6, mescla=.32):
    """Sala gran: convolució amb soroll que s'apaga (una resposta diferent per a cada canal)."""
    n = int(cua * SR)
    t = np.arange(n) / SR
    out = np.empty_like(pista)
    for c in range(2):
        ir = rng.standard_normal(n) * np.exp(-t / (cua / 5.5))
        ir[:int(.012 * SR)] = 0
        ir = passa_baix(ir, 5200)
        ir /= np.sqrt((ir ** 2).sum())
        m = pista.shape[1] + n
        humit = np.fft.irfft(np.fft.rfft(pista[c], m) * np.fft.rfft(ir, m), m)[:pista.shape[1]]
        out[c] = pista[c] * (1 - mescla * .4) + passa_alt(humit, 180) * mescla
    return out


def peca(durada, llavor=0):
    """Retorna la peça com a matriu estèreo (2 x mostres) entre -1 i 1."""
    rng = np.random.default_rng(1000 + llavor)
    tonica = 57 + [0, 2, 3, 5, -2, 7, -4][llavor % 7]           # la, si, do, re, sol, mi, fa (octava 3)
    prog = PROGRESSIONS[(llavor // 7 + llavor) % len(PROGRESSIONS)]
    arp = ARPEGIS[(llavor // 3) % len(ARPEGIS)]
    bpm = [72, 80, 76, 84, 68][llavor % 5]
    temps = 60 / bpm
    compas = 4 * temps
    N = int((durada + 3) * SR)
    sec = np.zeros((2, N))        # instruments que van a la reverberació
    ritme = np.zeros((2, N))      # baix i pols: gairebé secs
    n_compassos = int(np.ceil((durada + 1) / compas))
    for b in range(n_compassos):
        grau, mode = prog[b % 4]
        arrel = tonica + (grau if grau <= 7 else grau - 12)       # l'acord queda a prop de la tònica
        notes = [arrel, arrel + (3 if mode == 'm' else 4), arrel + 7, arrel + 12, arrel + 14]   # amb la novena a dalt
        t0 = b * compas
        # coixí: quatre veus que es trepitgen una mica amb l'acord següent
        for k, n in enumerate(notes[:4]):
            posa(sec, coixi(hz(n), compas * 1.35, rng), t0, pan=(-.6, .6, -.25, .25)[k], guany=.05)
        # baix
        tb = np.arange(int(compas * SR)) / SR
        fb = hz(arrel - 12 if arrel - 12 >= 43 else arrel)       # prou agut perquè se senti a l'altaveu d'un mòbil
        baix = (np.sin(2 * np.pi * fb * tb) + .3 * np.sin(4 * np.pi * fb * tb)) * np.minimum(1, tb / .03) * np.exp(-tb / (compas * .7))
        posa(ritme, baix, t0, guany=.2)
        # arpegi de corxeres amb eco de corxera amb punt
        if True:
            for i, p in enumerate(arp):
                n = notes[p] + 12
                tt = t0 + i * temps / 2 + rng.uniform(-.006, .006)
                v = .16 * (1.0 if i % 2 == 0 else .72) * rng.uniform(.85, 1.0)
                so = pols(hz(n))
                posa(sec, so, tt, pan=-.35 if i % 2 else .35, guany=v)
                posa(sec, so, tt + temps * .75, pan=.5 if i % 2 else -.5, guany=v * .38)
                posa(sec, so, tt + temps * 1.5, pan=-.5 if i % 2 else .5, guany=v * .16)
        # campana a l'inici de cada compàs (la quinta o la novena, alternant)
        posa(sec, campana(hz(notes[2 if b % 2 == 0 else 4] + 12)), t0, pan=.15 if b % 2 else -.15, guany=.07)
        # pols suau: bombo als temps 1 i 3 a partir del segon compàs
        if b >= 1:
            for k in (0, 2):
                posa(ritme, bombo(), t0 + k * temps, guany=.5)
            for k in range(8):
                if k % 2:
                    s = passa_alt(rng.standard_normal(int(.05 * SR)), 6000) * np.exp(-np.arange(int(.05 * SR)) / (.012 * SR))
                    posa(ritme, s, t0 + k * temps / 2, pan=.3, guany=.035)
    sec = np.stack([passa_baix(sec[0], 9000), passa_baix(sec[1], 9000)])
    mix = reverberacio(sec, rng) + ritme
    mix = mix[:, :int(durada * SR)]
    mix = np.stack([passa_alt(mix[0], 38), passa_alt(mix[1], 38)])
    t = np.arange(mix.shape[1]) / SR
    mix *= np.minimum(1, t / .05) * np.minimum(1, (durada - t) / 2.6) ** 1.5
    mix /= np.abs(mix).max() + 1e-9
    return np.tanh(mix * 1.6) / np.tanh(1.6) * .6           # una mica de compressió; queda cap a -14 LUFS, com demanen les xarxes


def torn(grup, n):
    """La peça que toca el dia número n."""
    g = M['torns'][grup]
    return g[n % len(g)]


def credit(peca_):
    p = M['peces'][peca_]
    return 'Música: «%s», de %s (CC0).' % (p['titol'], p['autor'])


def desa(cami, durada, musica):
    if isinstance(musica, str):        # si el reel fos més llarg que el tros, torna a començar: sense so, «-shortest» tallaria el vídeo
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-stream_loop', '-1', '-i', os.path.join(CARPETA, musica + '.opus'), '-t', '%.4f' % durada, '-af',
                        'volume=-1dB,afade=t=out:st=%.4f:d=2.2' % max(0, durada - 2.2), '-ar', str(SR), '-ac', '2', cami], check=True)
        return cami
    x = (peca(durada, musica).T * 32767).astype('<i2')
    with wave.open(cami, 'wb') as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(x.tobytes())
    return cami


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('peca')
    ap.add_argument('sortida')
    ap.add_argument('--durada', type=float, default=20)
    a = ap.parse_args()
    desa(a.sortida, a.durada, a.peca)
