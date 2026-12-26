"""Colors dels píxels que el satèl·lit no va veure i que el mapa pinta amb la neu de l'última imatge que sí que els va veure.

A les capes de neu de les altres regions (scripts/parcials_regio.py) aquests píxels són d'un blau gairebé igual que el de la neu:
a la pantalla es veuen com la neu, i les pàgines que tenen una versió vella els llegeixen com a neu. El vermell diu de quin dia és
(la posició a capes.omple) i el verd, per què no es veia: un núvol o la imatge, que no hi arribava. Així, en tocar el punt, la fitxa
diu que aquell dia no es veia i quan es va veure (punt.js, neu3d-tesseles.js), i els càlculs (sense_omple) el compten com a no vist.
"""
NO_VIST, FORA = (250, 204, 21), (200, 170, 120)     # els de qualitat/recalcul/mapes.py
OPAC = 141
VERMELL, PAS, MAX_DIES = 36, 6, 8                   # vermell 36, 42… 78: ni el 29 de la neu ni els 90 a partir dels quals ja són clapes
VERD_NUVOL, VERD_FORA, BLAU = 78, 86, 216


def color(i, fora):
    """Color del dia número i (0…7)."""
    return VERMELL + PAS * i, VERD_FORA if fora else VERD_NUVOL, BLAU


COLORS = {color(i, fora): (FORA if fora else NO_VIST) for i in range(MAX_DIES) for fora in (False, True)}


def sense_omple(im):
    """La capa tal com la va veure el satèl·lit: els píxels omplerts tornen a ser no vistos. im: Image; torna una Image."""
    if im.mode == 'P':
        pal = im.getpalette() or []
        t = im.info.get('transparency')
        alfa = list(t) if isinstance(t, (bytes, bytearray)) else None
        canvi = False
        for i in range(len(pal) // 3):
            nou = COLORS.get(tuple(pal[3 * i:3 * i + 3]))
            if nou and alfa is not None and i < len(alfa):
                pal[3 * i:3 * i + 3], alfa[i], canvi = nou, OPAC, True
        if canvi:
            im = im.copy()
            im.putpalette(pal)
            im.info['transparency'] = bytes(alfa)
    return im
