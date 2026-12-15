"""Teselles de camins per al planificador de sortides (muntanya.html#ruta, ruta-encaminador.js): dades/camins/.

Entrada: un extracte d'OpenStreetMap filtrat i exportat amb osmium a GeoJSON seqüencial (vegeu .github/workflows/camins.yml):
  osmium export f.osm.pbf -f geojsonseq -a type,id -o f.geojsonseq
amb les vies highway=path,footway,track,bridleway,steps,unclassified,service,residential,tertiary,secondary,primary i
piste:type=skitour,nordic,hike,sled. Per a proves locals també llegeix GeoJSON (FeatureCollection, mateixes propietats) i
GeoParquet de segments d'Overture Maps (tema transportation/segment, que ve d'OpenStreetMap).

Sortida:
  dades/camins/index.json  {"v":2,"font":"© OpenStreetMap contributors (ODbL)","data":"AAAA-MM-DD","peces":[...]}
  dades/camins/c_FILA_COL.json  {"v":2,"k":"FILA_COL","w":[[id,cls,sac,nomIdx,"polilínia"],...],"n":[noms]}
La graella és la del relleu (dades/relleu/index.json, peces de 512×512 píxels d'1"). Coordenades en enters de 1e-5 graus
(el primer parell absolut, la resta diferències). Una via va sencera a totes les peces que toca.
v:2 (per defecte) desa aquests enters com a text amb l'algorisme «Encoded Polyline» de Google (lat, lon, dlat, dlon...;
un ~40 % menys que la llista JSON); amb --v1 es desen com a llista d'enters [lat0,lon0,dlat1,dlon1,...] (format v:1).

Graf: dos vèrtexs amb les mateixes coordenades enteres són el mateix node. Es conserven sempre els extrems i els vèrtexs
compartits per >= 2 vies (cruïlles; osmium export no dona ids de node, es detecten per coordenades idèntiques), i la resta es
simplifica amb Douglas–Peucker (tolerància 3 m), de manera que el graf queda tan connectat com l'original.
Exclusions: area=yes; carreteres (cls 8 i 9) amb access=private/no si no tenen foot=yes/designated/permissive; foot=no/private
(llevat de les pistes d'esquí de muntanya).

Ús:
  python scripts/camins_ruta.py f.geojsonseq [--sortida dades/camins] [--data AAAA-MM-DD]
  python scripts/camins_ruta.py segments.parquet --overture --sortida /tmp/camins     (proves amb Overture Maps)
  python scripts/camins_ruta.py comprova dades/camins LAT0 LAT1 LON0 LON1             (components connexos d'una zona)
Dades © OpenStreetMap contributors (ODbL).
"""
import argparse, collections, datetime, heapq, json, math, os, struct, sys, time

ARREL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOL_M = 3.0  # tolerància de Douglas–Peucker (m)
CLS_HW = {'path': 1, 'footway': 2, 'track': 3, 'bridleway': 4, 'steps': 5,
          'unclassified': 8, 'service': 8, 'residential': 8, 'tertiary': 8, 'secondary': 9, 'primary': 9}
CLS_PISTA = {'skitour': 6, 'nordic': 7, 'hike': 7, 'sled': 7}
SAC = {'hiking': 1, 'mountain_hiking': 2, 'demanding_mountain_hiking': 3, 'alpine_hiking': 4,
       'demanding_alpine_hiking': 5, 'difficult_alpine_hiking': 6}
PEU_SI = ('yes', 'designated', 'permissive')


def graella():
    g = json.load(open(os.path.join(ARREL, 'dades', 'relleu', 'index.json'), encoding='utf-8'))
    return g['oest'], g['nord'], g['pas_lon'], g['pas_lat'], g['peca'], -(-g['alt'] // g['peca']), -(-g['ample'] // g['peca'])


# ---------- lectura ----------

def classifica(t):
    """(cls, sac) d'una via a partir de les seves etiquetes OSM, o None si s'exclou."""
    if t.get('area') == 'yes':
        return None
    pista = t.get('piste:type')
    cls = CLS_PISTA.get(pista) or CLS_HW.get(t.get('highway'))
    if not cls:
        return None
    if cls >= 8 and t.get('access') in ('private', 'no') and t.get('foot') not in PEU_SI:
        return None
    if cls != 6 and t.get('foot') in ('no', 'private'):
        return None
    return cls, SAC.get(t.get('sac_scale'), 0)


def nom(t):
    return t.get('name') or t.get('name:ca') or t.get('piste:name') or ''


def id_estable(text):
    """Enter estable (< 2^53, segur en JavaScript) derivat d'un identificador de text."""
    import hashlib
    return int(hashlib.sha1(text.encode()).hexdigest()[:13], 16)


def linies_geojson(g):
    tipus, c = g.get('type'), g.get('coordinates') or []
    if tipus == 'LineString':
        return [c]
    if tipus == 'MultiLineString':
        return c
    if tipus == 'Polygon':  # via tancada que osmium ha exportat com a àrea
        return c[:1]
    return []


def llegeix_geojson(fitxer):
    """Vies d'un GeoJSON seqüencial d'osmium (o d'un FeatureCollection): (id, etiquetes, [[lon,lat],...])."""
    with open(fitxer, encoding='utf-8') as f:
        primer = f.read(1)
        f.seek(0)
        if primer == '{' and fitxer.endswith(('.geojson', '.json')):
            fs = json.load(f).get('features', [])
        else:
            fs = (json.loads(l.strip().lstrip('\x1e')) for l in f if l.strip().lstrip('\x1e'))
        for ft in fs:
            t = ft.get('properties') or {}
            if t.get('@type', 'way') != 'way':
                continue
            for i, l in enumerate(linies_geojson(ft.get('geometry') or {})):
                vid = t.get('@id') or ft.get('id')
                if isinstance(vid, str):
                    vid = int(vid.lstrip('w')) if vid.lstrip('w').isdigit() else id_estable(vid)
                if vid is None or i:
                    vid = id_estable(json.dumps(l[:2]) + str(i))
                yield vid, t, l


def wkb_linies(b):
    """LineString / MultiLineString de WKB (2D) a llistes de [lon, lat]."""
    def una(o):
        e = '<' if b[o] == 1 else '>'
        tipus = struct.unpack_from(e + 'I', b, o + 1)[0] % 1000
        o += 5
        if tipus == 2:
            n = struct.unpack_from(e + 'I', b, o)[0]
            v = struct.unpack_from(e + '%dd' % (2 * n), b, o + 4)
            return [[list(v[2 * i:2 * i + 2]) for i in range(n)]], o + 4 + 16 * n
        if tipus == 5:
            n, o, out = struct.unpack_from(e + 'I', b, o)[0], o + 4, []
            for _ in range(n):
                l, o = una(o)
                out += l
            return out, o
        return [], len(b)
    return una(0)[0]


def llegeix_overture(fitxer):
    """Segments d'Overture Maps (GeoParquet, tema transportation/segment) amb etiquetes equivalents a les d'OSM.
    Les cruïlles d'Overture (connectors) són vèrtexs compartits de la geometria: es detecten igual, per coordenades."""
    import pyarrow.parquet as pq
    t = pq.read_table(fitxer, columns=['id', 'names', 'subtype', 'class', 'access_restrictions', 'geometry'])
    for r in t.to_pylist():
        if r['subtype'] != 'road':
            continue
        e = {'highway': r['class'], 'name': (r['names'] or {}).get('primary') or ''}
        for a in r['access_restrictions'] or []:
            w = a.get('when') or {}
            modes = w.get('mode') or []
            if a['access_type'] == 'denied' and not modes and not w.get('heading') and not w.get('using'):
                e['access'] = 'no'
            elif a['access_type'] == 'denied' and 'as_private' in (w.get('using') or []) or a['access_type'] == 'denied' and 'private' in (w.get('recognized') or []):
                e['access'] = 'private'
            if 'foot' in modes:
                e['foot'] = 'yes' if a['access_type'] != 'denied' else 'no'
        for l in wkb_linies(r['geometry']):
            yield id_estable(r['id']), e, l


# ---------- geometria ----------

def polilinia(cs):
    """Enters (el primer parell absolut, la resta diferències) amb l'algorisme «Encoded Polyline» de Google
    (developers.google.com/maps/documentation/utilities/polylinealgorithm): 5 bits per caràcter, ASCII 63–126."""
    out = []
    for v in cs:
        v = ~(v << 1) if v < 0 else v << 1
        while v >= 0x20:
            out.append(chr((0x20 | (v & 0x1f)) + 63))
            v >>= 5
        out.append(chr(v + 63))
    return ''.join(out)


def dp(p, tol2, kx):
    """Douglas–Peucker iteratiu sobre punts enters [(lat, lon)]; distància en m² amb projecció local (kx = cos(lat))."""
    n = len(p)
    if n < 3:
        return p
    conserva = [False] * n
    conserva[0] = conserva[-1] = True
    pila = [(0, n - 1)]
    m = 1.11195  # m per 1e-5 graus de latitud
    while pila:
        a, b = pila.pop()
        ay, ax = p[a][0] * m, p[a][1] * m * kx
        dy, dx = p[b][0] * m - ay, p[b][1] * m * kx - ax
        l2 = dx * dx + dy * dy
        imax, dmax = -1, tol2
        for i in range(a + 1, b):
            y, x = p[i][0] * m - ay, p[i][1] * m * kx - ax
            if l2:
                u = max(0.0, min(1.0, (x * dx + y * dy) / l2))
                ex, ey = x - u * dx, y - u * dy
            else:
                ex, ey = x, y
            d = ex * ex + ey * ey
            if d > dmax:
                imax, dmax = i, d
        if imax >= 0:
            conserva[imax] = True
            pila += [(a, imax), (imax, b)]
    return [q for q, c in zip(p, conserva) if c]


def genera(vies, sortida, data, versio=2):
    t0 = time.time()
    oest, nord, plon, plat, peca, nfil, ncol = graella()
    # 1) Lectura, classificació i arrodoniment a enters de 1e-5 graus
    llista, comptador, nexcl = [], collections.Counter(), 0
    for vid, t, l in vies:
        c = classifica(t)
        if not c:
            nexcl += 1
            continue
        p = []
        for lon, lat in l:
            q = (round(lat * 1e5), round(lon * 1e5))
            if not p or p[-1] != q:
                p.append(q)
        if len(p) < 2:
            continue
        llista.append((vid, c[0], c[1], nom(t), p))
        comptador.update(set(p))
        comptador.update(q for q, n in collections.Counter(p).items() if n > 1)  # una via que passa dues vegades pel mateix node
    # 2) Simplificació conservant extrems i cruïlles
    tol2 = TOL_M * TOL_M
    peces = collections.defaultdict(list)
    nv0 = nv1 = 0
    vistos = set()
    for vid, cls, sac, nm, p in llista:
        if vid in vistos:  # una via que surt dues vegades (p. ex. dues geometries amb el mateix id)
            vid = id_estable('%d-%d-%d' % (vid, p[0][0], p[0][1]))
        vistos.add(vid)
        kx = math.cos(math.radians(p[0][0] * 1e-5))
        talls = [i for i, q in enumerate(p) if i == 0 or i == len(p) - 1 or comptador[q] > 1]
        s = [p[0]]
        for a, b in zip(talls, talls[1:]):
            s += dp(p[a:b + 1], tol2, kx)[1:]
        nv0 += len(p)
        nv1 += len(s)
        # 3) Peces que toca (amb mostres sobre els segments llargs, per no saltar-ne cap)
        claus = set()
        for (la0, lo0), (la1, lo1) in zip(s, s[1:] + s[-1:]):
            n = max(1, int(max(abs(la1 - la0) * 1e-5 / plat, abs(lo1 - lo0) * 1e-5 / plon) // (peca / 4)) + 1)
            for k in range(n + 1):
                la = (la0 + (la1 - la0) * k / n) * 1e-5
                lo = (lo0 + (lo1 - lo0) * k / n) * 1e-5
                f, c = int((nord - la) / plat // peca), int((lo - oest) / plon // peca)
                if 0 <= f < nfil and 0 <= c < ncol:
                    claus.add('%d_%d' % (f, c))
        if not claus:
            continue
        cs = [s[0][0], s[0][1]]
        for (a0, b0), (a1, b1) in zip(s, s[1:]):
            cs += [a1 - a0, b1 - b0]
        for k in claus:
            peces[k].append((vid, cls, sac, nm, cs))
    # 4) Escriptura
    os.makedirs(sortida, exist_ok=True)
    for f in os.listdir(sortida):
        if f.startswith('c_') and f.endswith('.json'):
            os.remove(os.path.join(sortida, f))
    mides = {}
    for k, vv in peces.items():
        noms, w = [], []
        idx = {}
        for vid, cls, sac, nm, cs in sorted(vv, key=lambda x: x[0]):
            if nm and nm not in idx:
                idx[nm] = len(noms)
                noms.append(nm)
            w.append([vid, cls, sac, idx[nm] if nm else -1, polilinia(cs) if versio == 2 else cs])
        text = json.dumps({'v': versio, 'k': k, 'w': w, 'n': noms}, ensure_ascii=False, separators=(',', ':'))
        open(os.path.join(sortida, 'c_%s.json' % k), 'w', encoding='utf-8').write(text)
        mides[k] = len(text.encode())
    claus = sorted(peces, key=lambda k: tuple(map(int, k.split('_'))))
    json.dump({'v': versio, 'font': '© OpenStreetMap contributors (ODbL)', 'data': data, 'peces': claus},
              open(os.path.join(sortida, 'index.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    gran = max(mides, key=mides.get) if mides else None
    print('%d vies (%d excloses), %d vèrtexs -> %d després de simplificar; %d peces, %.1f MB en total, la més gran %s %.0f kB; %.0f s'
          % (len(llista), nexcl, nv0, nv1, len(mides), sum(mides.values()) / 1e6, gran, mides.get(gran, 0) / 1e3, time.time() - t0))


# ---------- comprovació de connectivitat ----------

def despolilinia(text):
    out, v, sh = [], 0, 0
    for ch in text:
        b = ord(ch) - 63
        v |= (b & 0x1f) << sh
        sh += 5
        if b < 0x20:
            out.append(~(v >> 1) if v & 1 else v >> 1)
            v = sh = 0
    return out


def carrega_graf(carpeta, lat0, lat1, lon0, lon1):
    """Vies (deduplicades per id) de les peces que cobreixen el rectangle: {id: (cls, nom, [(lat, lon) enters])}."""
    oest, nord, plon, plat, peca, nfil, ncol = graella()
    f0, f1 = int((nord - lat1) / plat // peca), int((nord - lat0) / plat // peca)
    c0, c1 = int((lon0 - oest) / plon // peca), int((lon1 - oest) / plon // peca)
    vies = {}
    for f in range(f0, f1 + 1):
        for c in range(c0, c1 + 1):
            fitxer = os.path.join(carpeta, 'c_%d_%d.json' % (f, c))
            if not os.path.exists(fitxer):
                continue
            d = json.load(open(fitxer, encoding='utf-8'))
            for vid, cls, sac, ni, cs in d['w']:
                if isinstance(cs, str):
                    cs = despolilinia(cs)
                p, a, b = [], 0, 0
                for i in range(0, len(cs), 2):
                    a, b = (cs[i], cs[i + 1]) if i == 0 else (a + cs[i], b + cs[i + 1])
                    p.append((a, b))
                vies[vid] = (cls, d['n'][ni] if ni >= 0 else '', p)
    return vies


def comprova(carpeta, lat0, lat1, lon0, lon1):
    vies = carrega_graf(carpeta, lat0, lat1, lon0, lon1)
    dins = lambda q: lat0 * 1e5 <= q[0] <= lat1 * 1e5 and lon0 * 1e5 <= q[1] <= lon1 * 1e5
    sel = {k: v for k, v in vies.items() if any(dins(q) for q in v[2])}
    pare = {}
    def arrel(x):
        while pare.setdefault(x, x) != x:
            pare[x] = pare[pare[x]]
            x = pare[x]
        return x
    for cls, nm, p in sel.values():
        for a, b in zip(p, p[1:]):
            pare[arrel(a)] = arrel(b)
    comps = collections.Counter(arrel(q) for q in pare)
    mides = sorted(comps.values(), reverse=True)
    print('%d vies a la zona, %d nodes, %d components connexos (nodes del més gran: %d; mides: %s)'
          % (len(sel), len(pare), len(mides), mides[0] if mides else 0, mides[:10]))
    return sel


def cami_mes_curt(vies, origen, desti, classes=None):
    """Dijkstra sobre les vies (opcionalment només d'unes classes) entre els nodes més pròxims a dos punts (lat, lon)."""
    adj = collections.defaultdict(list)
    for vid, (cls, nm, p) in vies.items():
        if classes and cls not in classes:
            continue
        kx = math.cos(math.radians(p[0][0] * 1e-5))
        for a, b in zip(p, p[1:]):
            d = 1.11195 * math.hypot(a[0] - b[0], (a[1] - b[1]) * kx)
            adj[a].append((b, d, vid))
            adj[b].append((a, d, vid))
    # Els punts s'enganxen al node més pròxim del component connex més gran (no a un tros solt, com una andana)
    comp, gran = {}, []
    for n0 in adj:
        if n0 in comp:
            continue
        pila, membres = [n0], []
        comp[n0] = n0
        while pila:
            n = pila.pop()
            membres.append(n)
            for m, _, _ in adj[n]:
                if m not in comp:
                    comp[m] = n0
                    pila.append(m)
        if len(membres) > len(gran):
            gran = membres
    prop = lambda q: min(gran, key=lambda n: (n[0] - q[0] * 1e5) ** 2 + ((n[1] - q[1] * 1e5) * math.cos(math.radians(q[0]))) ** 2)
    o, t = prop(origen), prop(desti)
    dist, prev, cua = {o: 0.0}, {}, [(0.0, o)]
    while cua:
        d, n = heapq.heappop(cua)
        if n == t:
            break
        if d > dist[n]:
            continue
        for m, w, vid in adj[n]:
            if d + w < dist.get(m, 1e18):
                dist[m], prev[m] = d + w, (n, vid)
                heapq.heappush(cua, (d + w, m))
    if t not in dist:
        return o, t, None, []
    trams, n = [], t
    while n != o:
        n, vid = prev[n]
        if not trams or trams[-1] != vid:
            trams.append(vid)
    return o, t, dist[t], trams[::-1]


def main():
    if sys.argv[1:2] == ['comprova']:
        carpeta, la0, la1, lo0, lo1 = sys.argv[2], *map(float, sys.argv[3:7])
        comprova(carpeta, la0, la1, lo0, lo1)
        return
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('entrada', help='GeoJSON seqüencial d\'osmium, GeoJSON o (amb --overture) GeoParquet d\'Overture')
    ap.add_argument('--overture', action='store_true', help='l\'entrada és GeoParquet de segments d\'Overture Maps')
    ap.add_argument('--sortida', default=os.path.join(ARREL, 'dades', 'camins'))
    ap.add_argument('--v1', action='store_true', help='coordenades com a llista d\'enters (format v:1) en lloc de polilínia (v:2)')
    ap.add_argument('--data', default=datetime.date.today().isoformat(), help='data de les dades (AAAA-MM-DD)')
    a = ap.parse_args()
    vies = llegeix_overture(a.entrada) if a.overture or a.entrada.endswith('.parquet') else llegeix_geojson(a.entrada)
    genera(vies, a.sortida, a.data, 1 if a.v1 else 2)


if __name__ == '__main__':
    main()
