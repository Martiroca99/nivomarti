"""Traçat de les rutes clàssiques d'esquí de muntanya (rutes/), una sola vegada: dades/rutes/rutes.json.

Per a cada ruta (llista RUTES: sortida, punts de pas, cim):
  El camí de menys cost sobre el relleu (vegeu sota), on els trams d'esquí de muntanya d'OpenStreetMap
  (piste:type=skitour, dades/rutes/osm.json) costen un 35 %: si n'hi ha, el traçat els segueix (font = 'osm' si en
  segueix com a mínim el 60 %). Si no, és un traçat APROXIMAT: el camí de menys cost sobre el relleu Copernicus GLO-30 (30 m) entre els punts de pas,
     que evita els pendents forts (cost = distància × (1 + ((pendent − 20°) / 8)²) a partir de 20°; >45° gairebé prohibit).
     No és la traça d'una guia: només indica per on passa la ruta habitual (font = 'relleu').
  Alguns trams (punt de pas marcat 'camins') no surten del relleu: segueixen punt per punt els camins d'OpenStreetMap
  (context_osm.json), on el relleu de 30 m no distingeix el pas bo d'una paret.
Coordenades dels cims: dades/cims.json (OpenStreetMap); refugis: dades/refugis.json; sortides: dades/rutes/sortides_osm.json.
Les dades del dia (neu sobre la ruta) les calcula scripts/llocs.py.
"""
import heapq, json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
R = os.path.join(ARREL, 'dades', 'relleu')

# id, nom de la ruta, cim (nom a cims.json o [lat, lon]), sortida (nom, [lat, lon] de reserva), punts de pas [[nom, lat, lon]], id de cims/ si en té
# Un punt de pas pot dur un quart camp, que diu com es va d'allà al següent:
#   'camins'  pels camins d'OpenStreetMap, el més curt (cap de grimpada difícil: SAC_FORA)
#   'camins+' igual, però amb les grimpades: només on la via normal n'és una (Peguera, Comaloforno, Molières)
#   'recta'   en línia recta: per on el mapa de camins no arriba i el relleu de 30 m no hi veu el pas (la corona de la presa de Cavallers)
#   'nom'     no és cap punt del traçat, només s'anomena (un estany que la ruta voreja)
# Un punt sense nom (None) només força el traçat i no surt a la fitxa.
# Els de Certascan, Bassiero, Ratera i Vulturó fixen la variant contrastada: dues opcions costen gairebé igual i un canvi petit del relleu
# (docs/relleu.md) en triava una altra, sense camí a sota o per una altra vall.
# La sortida també pot dur-lo. Els trams que surten del relleu voregen els estanys i els embassaments de dades/rutes/aigua.json
# (scripts/aigua_rutes.py). On la ruta passa per la corona d'una presa, el mapa d'aigua hi arriba arran i és correcte: la Restanca i
# Cavallers. .github/scripts/prova_rutes_refugis.py mira que cap traçat no torni a passar per dins d'un llac.
# Rutes contrastades amb guies i ressenyes el desembre del 2026: docs/rutes-contrast.md.
# Pica d'Estats: del Port de Sotllo NO es puja per la cresta. Es baixa uns metres al vessant francès, es flanqueja per
# sota la cara nord fins al coll de Riufred (2.981 m) i d'allà al cim pel carener (guia de Rutes Pirineus i camins
# d'OpenStreetMap, que hi coincideixen). A OpenStreetMap el coll es diu «Col de Riufret»; el «Port de Riufred» és un altre pas.
RUTES = [
    ['puigmal-nuria', 'Puigmal des de Núria', "Puigmal d'Err", ['Núria', 42.3970, 2.1535], [], 'puigmal'],
    ['puigmal-fontalba', 'Puigmal des de Fontalba', "Puigmal d'Err", ['Collada de Fontalba', 42.36678, 2.15212], [], 'puigmal'],
    ['finestrelles-nuria', 'Pic de Finestrelles des de Núria', 'Pic de Finestrelles', ['Núria', 42.3970, 2.1535], [['Coll de Finestrelles', 42.40844, 2.12487, 'camins']], None],
    ['bastiments-vallter', 'Bastiments des de Vallter', 'Bastiments', ['Vallter 2000', 42.4255, 2.2648], [["Refugi d'Ulldeter", 42.4197, 2.2577]], 'bastiments'],
    ['gra-fajol-vallter', 'Gra de Fajol des de Vallter', 'Gra de Fajol', ['Vallter 2000', 42.4255, 2.2648], [["Refugi d'Ulldeter", 42.4197, 2.2577]], 'gra-fajol'],
    ['tossa-plana-lles', 'Tossa Plana de Lles des del Cap del Rec', 'Tossa Plana de Lles', ['Refugi del Cap del Rec', 42.4313, 1.6683], [], None],
    ['puigpedros-malniu', 'Puigpedrós des de Malniu', 'Puigpedrós', ['Refugi de Malniu', 42.4644, 1.7860], [], 'puigpedros'],
    ['puigllancada-coll-pal', 'Puigllançada des del Coll de Pal', 'Puigllançada', ['Coll de Pal', 42.3039, 1.9222], [], None],
    ['vulturo-prat-aguilo', "Vulturó des del Prat d'Aguiló", 'Vulturó', ["Refugi Prat d'Aguiló", 42.2972, 1.7141], [[None, 42.29175, 1.71485]], 'vulturo'],
    ['pica-estats-vallferrera', "Pica d'Estats des de la Vallferrera", "Pica d'Estats", ['Aparcament de la Molinassa', 42.62379, 1.38392, 'camins'], [['Refugi de Vallferrera', 42.6251, 1.3879, 'camins'], ['Estany de Sotllo', 42.651, 1.38335, 'nom'],
        ["Estany d'Estats", 42.65754, 1.38978, 'nom'], ['Port de Sotllo', 42.66877, 1.39187, 'camins'], ['Coll de Riufred', 42.6708, 1.40223, 'camins']], 'pica-estats'],
    ['monteixo-pla-selva', 'Monteixo des del Pla de la Selva', 'Monteixo', ['Pla de la Selva', 42.6210, 1.3435], [], 'monteixo'],
    ['certascan-graus', 'Certascan des de Graus', 'Pic de Certascan', ['Masia Bordes de Graus', 42.6706, 1.2351], [['Cabana de Guerossos', 42.69918, 1.25802], [None, 42.69832, 1.27307], ['Coll de Certascan', 42.70591, 1.28116]], 'certascan'],
    ['peguera-sant-maurici', 'Peguera des de Sant Maurici', 'Pic de Peguera', ['Refugi Ernest Mallafré', 42.5788, 1.0091], [['Collada de Monestero', 42.54351, 1.0167, 'camins+']], 'peguera'],
    ['bassiero-amitges', "Bassiero per Amitges", 'Pics de Bassiero - Punta Brulle', ['Refugi Ernest Mallafré', 42.5788, 1.0091], [[None, 42.58936, 0.99078], ["Refugi d'Amitges", 42.5967, 0.9846, 'camins'], ['Canal de la Trampa', 42.60837, 0.99211, 'camins']], 'bassiero'],
    ['gran-tuc-colomers', 'Gran Tuc de Colomèrs des dels Banhs de Tredòs', 'Gran Tuc de Colomèrs', ['Banhs de Tredòs', 42.6480, 0.9350], [['Refugi de Colomèrs', 42.6243, 0.9206, 'camins'],
        [None, 42.59843, 0.94388], [None, 42.59766, 0.94443, 'camins'], ['Portau de Colomèrs', 42.59304, 0.9506, 'camins']], None],
    ['montardo-restanca', 'Montardo per la Restanca', 'Montardo', ['Pònt deth Ressèc', 42.65463, 0.87023, 'camins'], [['Refugi de la Restanca', 42.6347, 0.8547], ['Coret de Uelhicrestada', 42.62621, 0.87546]], 'montardo'],
    ['molieres-hospital', 'Tuc de Molières des de l\'Hospital de Vielha', 'Tuc de Molières', ['Hospital de Vielha', 42.6230, 0.7680], [['Refugi de Molières', 42.62805, 0.7193, 'camins+'],
        ['Coret de Molières', 42.63165, 0.69988, 'camins+']], 'molieres'],
    ['comaloforno-cavallers', 'Comaloforno des de Cavallers', 'Pic de Comaloforno', ['Aparcament de la presa de Cavallers', 42.58423, 0.85512, 'camins'], [[None, 42.58411, 0.85586, 'recta'], [None, 42.58436, 0.85648, 'recta'], [None, 42.58489, 0.85707, 'camins'], ['Estany de Malavesina', 42.60378, 0.83784, 'nom'],
        [None, 42.60491, 0.83767], [None, 42.59236, 0.82669, 'camins+']], 'comaloforno'],
    ['mauberme-bagergue', 'Maubèrme des de Bagergue', 'Pic de Maubermé', ['Bagergue', 42.7290, 0.9150], [['Còth de Maubèrme', 42.78496, 0.91827, 'camins']], 'mauberme'],
    ['vaciver-beret', 'Tuc de Bacivèr des del Pla de Beret', 'Tuc de Bacivèr', ['Pla de Beret', 42.7112, 0.9472], [], None],
    ['pic-dona-vallter', 'Pic de la Dona des de Vallter', 'Pic de la Dona', ['Vallter 2000', 42.4265, 2.2651], [['Portella de Mentet', 42.4329, 2.2736]], None],
    ['cap-verd-gosol', 'Cap del Verd des de Gósol', 'Cap del Verd', ['Gósol', 42.23651, 1.66055], [['Coll de Mola', 42.2297, 1.6260], ['Clot de Prat Salvatge', 42.2120, 1.6185]], None],
    ['montsent-sallente', 'Montsent de Pallars des de Sallente', 'Montsent', ['Pantà de Sallente', 42.50031, 0.99355], [['Pigolo', 42.50142, 1.00107], ['Tossalet de la Coma', 42.4964, 1.0228], ['Collada de Coma Plana', 42.4954, 1.0228]], None],
    ['campirme-gavas', 'Campirme des de Gavàs', 'Campirme', ['Gavàs', 42.64161, 1.16024], [['Pleta de les Mules', 42.6572, 1.1788]], None],
    ['coma-forn-pleta-prat', 'Pic de la Coma del Forn des de la Pleta del Prat', 'Pic de la Coma del Forn', ['Pleta del Prat', 42.67793, 1.21887], [['Estany de Mascarida', 42.6681, 1.1962, 'nom'], ['Estanys de Mascarida de Dalt', 42.6722, 1.1925, 'nom'], [None, 42.66922, 1.19617], [None, 42.67188, 1.19270]], None],
    ['colilla-aransa', "Pic de la Colilla des d'Aransa", 'Pic de la Colilla', ["Estació d'Aransa", 42.42248, 1.63551], [['les Pollineres', 42.4457, 1.6104], ['Refugi dels Estanys de la Pera', 42.4566, 1.5988]], None],
    ['moro-sant-marti', 'Tuc de Moró des de la Vall de Sant Martí', 'Tuc de Moró', ['Aparcament de Sant Martí', 42.50906, 0.87575], [['Passada de Moró', 42.4806, 0.8986]], None],
    ['ratera-amitges', 'Tuc de Ratera per Amitges', 'Tuc de Ratera', ['Refugi Ernest Mallafré', 42.5788, 1.0091], [[None, 42.58936, 0.99078], ["Refugi d'Amitges", 42.5967, 0.9846], ['Port de Ratera', 42.6037, 0.9586]], None],
    ['rosari-orri', "Tuc deth Rosari des de l'Orri", 'Tuc deth Rosari', ['Orri', 42.7064, 0.95559], [['Coll del Rosari', 42.6989, 1.0087]], None],
    ['carabassa-campllong', 'La Carabassa des del Pla de Campllong', ['la Carabassa', 42.45301, 1.72697, 2736], ['Pla de Campllong', 42.45289, 1.76193], [['Refugi Fontberenella', 42.4489, 1.7493]], None],
]


def llegeix(*c):
    return json.load(open(os.path.join(ARREL, *c), encoding='utf-8'))


I = llegeix('dades', 'relleu', 'index.json')


def mosaic(s, w, n, e):
    """Altituds (float32) del rectangle, amb píxels de 1"; NaN on no hi ha peça."""
    x0, x1 = int((w - I['oest']) / I['pas_lon']), int((e - I['oest']) / I['pas_lon']) + 1
    y0, y1 = int((I['nord'] - n) / I['pas_lat']), int((I['nord'] - s) / I['pas_lat']) + 1
    A = np.full((y1 - y0, x1 - x0), np.nan, np.float32)
    P = I['peca']
    for f in range(y0 // P, (y1 - 1) // P + 1):
        for c in range(x0 // P, (x1 - 1) // P + 1):
            k = '%d_%d' % (f, c)
            if k not in I['peces']:
                continue
            a = np.asarray(Image.open(os.path.join(R, 'r_%s.webp' % k)).convert('RGB')).astype(np.float32)
            z = a[:, :, 0] * 256 + a[:, :, 1]
            ya, yb = max(y0, f * P), min(y1, (f + 1) * P)
            xa, xb = max(x0, c * P), min(x1, (c + 1) * P)
            A[ya - y0:yb - y0, xa - x0:xb - x0] = z[ya - f * P:yb - f * P, xa - c * P:xb - c * P]
    A[A <= 0] = np.nan
    return A, x0, y0


def pendent(A, lat):
    dx = I['pas_lon'] * 111320 * math.cos(math.radians(lat))
    dy = I['pas_lat'] * 110574
    gy, gx = np.gradient(np.nan_to_num(A, nan=0.0), dy, dx)
    return np.degrees(np.arctan(np.hypot(gx, gy)))


def aigua(forma, x0, y0):
    """Els estanys i embassaments (dades/rutes/aigua.json, scripts/aigua_rutes.py): les cel·les del relleu amb una cinquena part d'aigua
    o més, i una funció que diu si una recta entre dos punts en travessa. Abans era un mapa mundial de 30 m (JRC) que no en veia la vora
    ni els estanys petits, i set traçats els travessaven."""
    H, W = forma
    K = 5       # cada cel·la, en 5 x 5 trossos
    im = Image.new('L', (W * K, H * K), 0)
    d = ImageDraw.Draw(im)
    px = lambda a: [((lo - I['oest']) / I['pas_lon'] * K - x0 * K - 0.5, (I['nord'] - la) / I['pas_lat'] * K - y0 * K - 0.5) for la, lo in a]
    for vores in llegeix('dades', 'rutes', 'aigua.json')['aigua']:
        for k, a in enumerate(vores):       # la primera vora és la de fora; les altres, illes
            q = px(a)
            if max(x for x, _ in q) < 0 or min(x for x, _ in q) > W * K or max(y for _, y in q) < 0 or min(y for _, y in q) > H * K:
                break
            d.polygon(q, fill=0 if k else 1)
    fi = np.asarray(im)

    def mulla(p, q):
        n = max(1, int(math.hypot((q[0] - p[0]) * 110574, (q[1] - p[1]) * 111320 * math.cos(math.radians(p[0]))) / 4))
        for k in range(n + 1):
            i = int(((I['nord'] - p[0] - (q[0] - p[0]) * k / n) / I['pas_lat'] - y0) * K)
            j = int(((p[1] + (q[1] - p[1]) * k / n - I['oest']) / I['pas_lon'] - x0) * K)
            if 0 <= i < H * K and 0 <= j < W * K and fi[i, j]:
                return True
        return False
    return fi.reshape(H, K, W, K).mean(axis=(1, 3)) >= 0.2, mulla


def marca_osm(A, x0, y0, trams):
    """Màscara de les cel·les per on passa un traçat d'esquí de muntanya d'OpenStreetMap (amb 1 cel·la de marge)."""
    H, W = A.shape
    M = np.zeros((H, W), bool)
    for _, _, l in trams:
        for (a, b), (c, d) in zip(l, l[1:]):
            n = max(1, int(math.hypot((c - a) * 110574, (d - b) * 82000) / 10))
            for k in range(n + 1):
                la, lo = a + (c - a) * k / n, b + (d - b) * k / n
                i, j = int((I['nord'] - la) / I['pas_lat']) - y0, int((lo - I['oest']) / I['pas_lon']) - x0
                if 1 <= i < H - 1 and 1 <= j < W - 1:
                    M[i - 1:i + 2, j - 1:j + 2] = True
    return M


# Camins d'OpenStreetMap (dades/rutes/context_osm.json): a l'hivern la traça sol anar per on va el camí d'estiu (accessos pel bosc,
# colls, passos entre estanys). Costen un 60 %; els de grau alpí (sac_scale alpine_*: grimpades, roca) no tenen avantatge.
FAC_CAMI = 0.6
SAC_ALPI = ('alpine_hiking', 'demanding_alpine_hiking', 'difficult_alpine_hiking')
SAC_FORA = ('demanding_alpine_hiking', 'difficult_alpine_hiking')     # els trams 'camins' no hi passen mai


def per_camins(camins, a, b, grimpades=False):
    """El camí més curt de a a b [(lat, lon)] pels camins d'OpenStreetMap, sense els de SAC_FORA (tret que `grimpades`). Els extrems, al node més proper."""
    m = lambda p, q: math.hypot((p[0] - q[0]) * 110574, (p[1] - q[1]) * 111320 * math.cos(math.radians(p[0])))
    G = {}
    for _, sac, _, l in camins:
        if sac in SAC_FORA and not grimpades:
            continue
        for p, q in zip(l, l[1:]):
            p, q = tuple(p), tuple(q)
            G.setdefault(p, {})[q] = G.setdefault(q, {})[p] = m(p, q)
    na, nb = (min(G, key=lambda q: m(p, q)) for p in (a, b))
    for p, q in ((a, na), (b, nb)):
        if m(p, q) > 60:
            raise SystemExit('Cap camí d\'OpenStreetMap a menys de 60 m de %s' % (p,))
    dist, prev, cua = {na: 0.0}, {}, [(0.0, na)]
    while cua:
        d, u = heapq.heappop(cua)
        if u == nb:
            break
        if d > dist[u]:
            continue
        for v, w in G[u].items():
            if d + w < dist.get(v, float('inf')):
                dist[v], prev[v] = d + w, u
                heapq.heappush(cua, (d + w, v))
    if nb not in dist:
        raise SystemExit('Els camins d\'OpenStreetMap no uneixen %s i %s' % (a, b))
    out = [nb]
    while out[-1] != na:
        out.append(prev[out[-1]])
    return [a] + out[::-1] + [b]


def cami(A, S, a, b, lat, M=None):
    """Dijkstra 8-veïns de a a b (fila, col)."""
    H, W = A.shape
    dx = I['pas_lon'] * 111320 * math.cos(math.radians(lat))
    dy = I['pas_lat'] * 110574
    pen = np.where(S > 20, ((S - 20) / 8.0) ** 2, 0) + np.where(S > 45, 200, 0)
    pen = np.where(S >= 90, 1e4, pen)       # aigua: abans un pas dret que travessar-la
    pen = np.where(np.isnan(A), 1e6, pen)
    fac = (M if M is not None else np.ones(A.shape)).tolist()
    pen = pen.tolist()
    Al = np.nan_to_num(A, nan=0).tolist()
    INF = float('inf')
    dist = [[INF] * W for _ in range(H)]
    prev = {}
    dist[a[0]][a[1]] = 0
    q = [(0.0, a)]
    veins = [(di, dj, math.hypot(di * dy, dj * dx)) for di in (-1, 0, 1) for dj in (-1, 0, 1) if di or dj]
    while q:
        d, (i, j) = heapq.heappop(q)
        if (i, j) == b:
            break
        if d > dist[i][j]:
            continue
        for di, dj, h in veins:
            y, x = i + di, j + dj
            if 0 <= y < H and 0 <= x < W:
                dz = Al[y][x] - Al[i][j]
                c = math.hypot(h, dz) * (1 + 0.5 * (pen[i][j] + pen[y][x])) * 0.5 * (fac[i][j] + fac[y][x])
                nd = d + c
                if nd < dist[y][x]:
                    dist[y][x] = nd
                    prev[(y, x)] = (i, j)
                    heapq.heappush(q, (nd, (y, x)))
    out, k = [b], b
    while k != a:
        k = prev[k]
        out.append(k)
    return out[::-1]


def simplifica(p, tol, mulla=lambda a, b: False):
    """Douglas-Peucker sobre [[lat, lon]] (tolerància en metres), sense escurçar per dins d'un estany."""
    if len(p) < 3:
        return p
    la0 = p[0][0]
    cx = 111320 * math.cos(math.radians(la0))
    def d(q, a, b):
        ax, ay, bx, by, qx, qy = a[1] * cx, a[0] * 110574, b[1] * cx, b[0] * 110574, q[1] * cx, q[0] * 110574
        L = (bx - ax) ** 2 + (by - ay) ** 2
        t = 0 if L == 0 else max(0, min(1, ((qx - ax) * (bx - ax) + (qy - ay) * (by - ay)) / L))
        return math.hypot(qx - ax - t * (bx - ax), qy - ay - t * (by - ay))
    dm, im = 0, 0
    for i in range(1, len(p) - 1):
        v = d(p[i], p[0], p[-1])
        if v > dm:
            dm, im = v, i
    if dm <= tol and not mulla(p[0], p[-1]):
        return [p[0], p[-1]]
    im = im or len(p) // 2
    return simplifica(p[:im + 1], tol, mulla)[:-1] + simplifica(p[im:], tol, mulla)


def horn(A, lat):
    """Pendent (graus) i orientació (graus, 0 = nord) de Horn (1981), com ruta.js pendentPix."""
    dx = I['pas_lon'] * 111320 * math.cos(math.radians(lat))
    dy = I['pas_lat'] * 110574
    Z = np.pad(np.nan_to_num(A, nan=0.0), 1, mode='edge')
    z = lambda i, j: Z[1 + i:Z.shape[0] - 1 + i, 1 + j:Z.shape[1] - 1 + j]
    gx = ((z(-1, 1) + 2 * z(0, 1) + z(1, 1)) - (z(-1, -1) + 2 * z(0, -1) + z(1, -1))) / (8 * dx)
    gn = ((z(-1, -1) + 2 * z(-1, 0) + z(-1, 1)) - (z(1, -1) + 2 * z(1, 0) + z(1, 1))) / (8 * dy)
    return np.degrees(np.arctan(np.hypot(gx, gn))), (np.degrees(np.arctan2(-gx, -gn)) + 360) % 360


PAS = 25            # m entre mostres (com ruta.js)
RADI_PENDENT = 2    # píxels (~60 m): «terreny de 30° o més dins o a tocar», com ruta.js
ORIENT = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO']


def mostres(ll, A, x0, y0, lat, zones):
    """Cada 25 m: distància, lat, lon, altitud, pendent màxim a ~60 m i la seva orientació, zona."""
    P, Or = horn(A, lat)
    H, W = A.shape
    out, acum = [], 0.0
    def afegeix(la, lo, d):
        i, j = int((I['nord'] - la) / I['pas_lat']) - y0, int((lo - I['oest']) / I['pas_lon']) - x0
        pm, om = 0.0, None
        for dj in range(-RADI_PENDENT, RADI_PENDENT + 1):
            for di in range(-RADI_PENDENT, RADI_PENDENT + 1):
                if di * di + dj * dj > RADI_PENDENT ** 2 + 1:
                    continue
                y, x = i + dj, j + di
                if 0 <= y < H and 0 <= x < W and P[y, x] > pm:
                    pm, om = float(P[y, x]), float(Or[y, x])
        z = zones.de(la, lo)
        out.append([round(d), round(la, 5), round(lo, 5), None if np.isnan(A[i, j]) else int(A[i, j]), round(pm, 1),
                    ORIENT[int(round(om / 45)) % 8] if om is not None else None, z['nom'] if z and (z['dins'] or z['km'] < 1.5) else None])
    afegeix(ll[0][0], ll[0][1], 0)
    seg = 0.0
    for (a, b), (c, d) in zip(ll, ll[1:]):
        dd = math.hypot((c - a) * 110574, (d - b) * 111320 * math.cos(math.radians(a)))
        if not dd:
            continue
        t = PAS - seg
        while t <= dd:
            f = t / dd
            afegeix(a + (c - a) * f, b + (d - b) * f, acum + t)
            t += PAS
        seg = dd - (t - PAS)
        acum += dd
    if acum - out[-1][0] > 1:
        afegeix(ll[-1][0], ll[-1][1], acum)
    return out


def cim_coord(nom, cims):
    if isinstance(nom, list):       # un cim que no és a cims.json: [nom, lat, lon, altitud]
        return tuple(nom[1:])
    for c in cims:
        if c[0] == nom:
            return c[1], c[2], c[3]
    raise SystemExit('Cim no trobat a cims.json: ' + nom)


def sortida_coord(s, osm):
    """La sortida d'OpenStreetMap amb el mateix nom més propera al punt de reserva (a menys de 3 km), o el punt de reserva."""
    nom, la, lo = s[:3]
    millor, dm = None, 3.0
    for n, a, b, _ in osm:
        if n and n.lower() == nom.lower():
            d = math.hypot((a - la) * 110.6, (b - lo) * 81.7)
            if d < dm:
                millor, dm = (a, b), d
    return (millor or (la, lo)), ('osm' if millor else 'reserva')


def lloc_osm(nom, la, lo, llocs):
    """El lloc d'OpenStreetMap amb aquest nom més proper al punt de reserva (a menys de 3 km): coordenades traçables."""
    millor, dm = None, 3.0
    for n, a, b, _ in llocs:
        if n == nom or n.startswith(nom + ' / '):     # noms bilingües de la ratlla: «Port de Sotllo / Port de Sullo»
            d = math.hypot((a - la) * 110.6, (b - lo) * 81.7)
            if d < dm:
                millor, dm = (a, b), d
    return millor or (la, lo)


def main():
    cims = llegeix('dades', 'cims.json')['cims']
    try:
        sort_osm = llegeix('dades', 'rutes', 'sortides_osm.json')['llocs']
    except FileNotFoundError:
        sort_osm = []
    try:
        trams = llegeix('dades', 'rutes', 'osm.json')['trams']
    except FileNotFoundError:
        trams = []
    try:
        ctx = llegeix('dades', 'rutes', 'context_osm.json')['rutes']
    except FileNotFoundError:
        ctx = {}
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from llocs import Zones
    zones = Zones()
    nomes = set(sys.argv[1:])
    vell = {}
    p = os.path.join(ARREL, 'dades', 'rutes', 'rutes.json')
    if os.path.exists(p):
        vell = {r['id']: r for r in json.load(open(p, encoding='utf-8'))['rutes']}
    out = []
    for idd, nom, cim, sort, pas, idcim in RUTES:
        if nomes and idd not in nomes and idd in vell:
            out.append(vell[idd])
            continue
        cl, co, calt = cim_coord(cim, cims)
        (sl, so), font_s = sortida_coord(sort, sort_osm)
        cx = ctx.get(idd, {})
        fites = [q for q in pas if q[3:] != ['nom']]
        punts = [(sl, so)] + [lloc_osm(q[0], q[1], q[2], cx.get('llocs', [])) if q[0] else (q[1], q[2]) for q in fites] + [(cl, co)]
        la = [q[0] for q in punts]
        lo = [q[1] for q in punts]
        m = 0.02
        s, n, w, e = min(la) - m, max(la) + m, min(lo) - m * 1.35, max(lo) + m * 1.35
        A, x0, y0 = mosaic(s, w, n, e)
        S = pendent(A, (s + n) / 2)
        cel = lambda q: (int((I['nord'] - q[0]) / I['pas_lat']) - y0, int((q[1] - I['oest']) / I['pas_lon']) - x0)
        M = marca_osm(A, x0, y0, trams)
        Mc = marca_osm(A, x0, y0, [[c[2], '', c[3]] for c in cx.get('camins', []) if c[1] not in SAC_ALPI])
        F = np.where(M, 0.35, np.where(Mc, FAC_CAMI, 1.0))
        coord = lambda i, j: [I['nord'] - (i + y0 + 0.5) * I['pas_lat'], I['oest'] + (j + x0 + 0.5) * I['pas_lon']]
        tot, ll = [], []
        com = [sort[3:]] + [q[3:] for q in fites]       # com es va de cada punt al següent
        Ag, mulla = aigua(A.shape, x0, y0)
        Sa = np.where(Ag, 90, S)    # l'aigua, com una paret: el traçat la voreja
        for k, (q1, q2) in enumerate(zip(punts, punts[1:])):
            if com[k] == ['recta']:
                t, c = [list(q1), list(q2)], [cel(q1), cel(q2)]
            elif com[k]:
                t = [list(q) for q in per_camins(cx['camins'], q1, q2, com[k] == ['camins+'])]
                c = [cel(q) for q in t]
            else:
                c = cami(A, Sa, cel(q1), cel(q2), (s + n) / 2, F)
                t = [coord(i, j) for i, j in c]
            tot += c if not tot else c[1:]
            ll += t if not ll else t[1:]
        part_osm = sum(1 for i, j in tot if M[i, j]) / len(tot)
        part_cami = sum(1 for i, j in tot if M[i, j] or Mc[i, j]) / len(tot)
        ll[0], ll[-1] = [sl, so], [cl, co]
        ll = simplifica(ll, 12, mulla)
        ll = [[round(a, 5), round(b, 5)] for a, b in ll]
        ms = mostres(ll, A, x0, y0, (s + n) / 2, zones)
        alts = [m[3] for m in ms]
        suau = [sum(alts[max(0, k - 2):k + 3]) / len(alts[max(0, k - 2):k + 3]) for k in range(len(alts))]   # com ruta.js
        puja = sum(max(0, b - a) for a, b in zip(suau, suau[1:]))
        zc = {}
        for m in ms:
            if m[6]:
                zc[m[6]] = zc.get(m[6], 0) + 1
        r = {'id': idd, 'nom': nom, 'cim': cim if isinstance(cim, str) else cim[0], 'cim_alt': calt, 'cim_id': idcim, 'sortida': sort[0], 'sortida_font': font_s,
             'pas': [q[0] for q in pas if q[0]], 'dist': ms[-1][0], 'puja': int(round(puja, -1)), 'alt_ini': ms[0][3], 'alt_max': max(alts),
             'zona': max(zc, key=zc.get) if zc else None, 'mostres': ms, 'font': 'osm' if part_osm >= 0.6 else 'relleu', 'part_osm': round(part_osm, 2), 'part_cami': round(part_cami, 2), 'traca': ll}
        print(idd, font_s, len(ll), 'punts', 'OSM %.0f %%' % (100 * part_osm), 'camins %.0f %%' % (100 * part_cami), file=sys.stderr)
        out.append(r)
    os.makedirs(os.path.join(ARREL, 'dades', 'rutes', 'gpx'), exist_ok=True)
    for r in out:
        gpx = ('<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="La neu en xifres" xmlns="http://www.topografix.com/GPX/1/1">\n'
               '<metadata><name>%s</name><desc>Traçat APROXIMAT (relleu Copernicus GLO-30 i OpenStreetMap), no és la traça d\'una guia. '
               'Comprova el butlletí d\'allaus (ICGC) i les condicions abans de sortir.</desc></metadata>\n<trk><name>%s</name><trkseg>\n%s\n</trkseg></trk>\n</gpx>\n') % (
            r['nom'].replace('&', '&amp;'), r['nom'].replace('&', '&amp;'),
            '\n'.join('<trkpt lat="%.5f" lon="%.5f"><ele>%d</ele></trkpt>' % (m[1], m[2], m[3] or 0) for m in r['mostres']))
        open(os.path.join(ARREL, 'dades', 'rutes', 'gpx', r['id'] + '.gpx'), 'w', encoding='utf-8').write(gpx)
    json.dump({'font': 'Traçats aproximats: camí de menys cost sobre el relleu Copernicus GLO-30 entre la sortida, els punts de pas i el cim '
                       '(scripts/rutes_traca.py). Cims, refugis i sortides: © OpenStreetMap contributors (ODbL).', 'rutes': out},
              open(p, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))


if __name__ == '__main__':
    main()
