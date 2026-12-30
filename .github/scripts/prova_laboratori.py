#!/usr/bin/env python3
"""El Laboratori (laboratori.html): que les corbes, les frases i les taules diguin el que diuen les dades publicades.

Cada cas és un error que va sortir a la revisió del 30-12-2026. L'esperat es torna a calcular aquí, en Python, des dels fitxers de dades:
  - la corba d'una estació és la de la seva fitxa (s'havia quedat al 10 de desembre, i a Boí deia «màxim de 39 cm» un hivern de 174);
  - la superfície mitjana de cada temporada és la del rànquing de la portada, i el màxim no compta els dies amb més de mitja zona tapada;
  - la línia és puntejada on fa més de 15 dies que no hi ha cap imatge, i enlloc més (del 23 de febrer al 10 de març n'hi ha 15, no 16);
  - amb poques temporades, una r que pot sortir per casualitat es diu (prova t al 95 %, recalculada aquí per integració numèrica);
  - «Temporades semblants» diu quines temporades no s'han pogut comparar;
  - «Gruix per cota» s'obre amb l'últim dia sencer de les estacions i compara dos dies només amb les estacions que hi són tots dos; una
    consulta penjada es torna a demanar, i si la font falla es diu;
  - la temporada en curs de MODIS i VIIRS s'atura a l'últim dia clar (els dies tapats en repetien el valor i sortia com si fos del 23-12);
  - amb dues unitats i la diferència amb l'habitual, el zero dels dos eixos és a la mateixa altura;
  - amb el teclat s'ordena la taula i el focus no es perd; la zona triada es recupera després d'un indicador que només és de tota l'àrea;
  - als mòbils petits la llegenda no talla cap nom (a 320 px, de «29 des. 2026» i «29 des. 2025» no se'n veia l'any);
  - amb la connexió lenta es veu el mode de l'enllaç amb «Carregant…», els clics no es perden i, si les dades fallen, es poden tornar a demanar;
  - tots els textos del codi tenen castellà i anglès.

Ús:  python .github/scripts/prova_laboratori.py     (cal playwright)
"""
import datetime as dt, functools, http.server, json, math, os, re, sys, threading
from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from prova_estats import ACTUAL, ARREL, CHROMIUM, Silenci, llegeix, migdia  # noqa: E402
sys.path.insert(0, os.path.join(ARREL, 'scripts'))
from serie_s2 import MAX_FORAT, MAX_TAPAT, interpola, temporada  # noqa: E402

SERIE = llegeix('dades/serie.json')
DIES, ZONES = SERIE['dies'], SERIE['zones']
ANYS = sorted({temporada(d['data']) for d in DIES})
ACT = temporada(DIES[-1]['data'])
ARA = migdia(dt.date.fromisoformat(ACTUAL['data']) + dt.timedelta(days=3))
res = []


def ok(be, nom, detall=''):
    res.append(bool(be))
    print(('  bé   ' if be else '  MAL  ') + nom + ('' if be else ' · «%s»' % str(detall)[:600]), flush=True)


def nt(a):
    return '%d-%02d' % (a, (a + 1) % 100)


def num(t):
    """El primer número d'un text en català: «1.663 km²» → 1663, «−0,59» → -0.59."""
    m = re.search(r'[−-]?\d[\d.]*(?:,\d+)?', t)
    return float(m.group(0).replace('.', '').replace(',', '.').replace('−', '-')) if m else None


def net(s):
    return ' '.join((s or '').replace('\xa0', ' ').split())


# ---------- la pàgina
ESTAT = """() => {
  const m = [...document.querySelectorAll('.lab-mode')].find((x) => !x.hidden), b = m.querySelector('.sense-dades:not([hidden])'), c = m.querySelector('canvas');
  const g = window.Chart && Chart.getChart && Chart.getChart(c), id = m.id.slice(-1), t = (s) => { const e = document.getElementById(s); return e ? e.textContent : ''; };
  return { mode: id, espera: !!m.querySelector('.lab-espera'), buit: b ? b.textContent : '', frase: t(id === 's' ? 's-frase' : id + '-veredicte'), nota: t(id + '-nota'), aria: c.getAttribute('aria-label') || '',
    corbes: g ? g.data.datasets.filter((d) => !d.amagaLlegenda).map((d) => ({ nom: d.label, tipus: d.type, punts: d.data.filter((p) => p !== null).map((p) => typeof p === 'number' ? { y: p } : ({ x: +p.x, y: p.y === undefined || Number.isNaN(p.y) ? null : p.y, d: p.d, a: p.a })) })) : [],
    zeros: g ? Object.values(g.scales).filter((s) => !s.isHorizontal()).map((s) => s.getPixelForValue(0)) : [] };
}"""
A_PUNT = """(h) => { const m = [...document.querySelectorAll('.lab-mode')].find((x) => !x.hidden), b = m && m.querySelector('.sense-dades'); if (!m || m.querySelector('.lab-espera')) { return false; }
  if (b && !b.hidden && /…/.test(b.textContent)) { return false; }
  const c = m.querySelector('canvas'); return (b && !b.hidden) || !!(window.Chart && Chart.getChart && Chart.getChart(c)); }"""


class Lab:
    """Una pestanya del laboratori amb el rellotge i les respostes que vol la prova."""

    def __init__(self, br, base, hash_='', pre='', ara=ARA, ruta=None, ample=1280, espera=True):
        self.ctx = br.new_context(viewport={'width': ample, 'height': 1000}, service_workers='block', locale='ca-ES', timezone_id='Europe/Madrid', reduced_motion='reduce')
        self.ctx.add_init_script("try{sessionStorage.setItem('portada-vista','1');localStorage.setItem('app-avis','no')}catch(e){}")
        self.base, self.ruta, self.errors = base, ruta, []
        self.ctx.route('**/*', self.respon)
        self.p = self.ctx.new_page()
        self.p.on('pageerror', lambda e: self.errors.append(str(e)))
        self.p.clock.install(time=ara)
        self.p.goto(base + pre + 'laboratori.html' + hash_, wait_until='load')
        if espera:
            self.llest()

    def respon(self, r):
        u = r.request.url
        if 'dades/actual.json' in u:      # sense la imatge més nova de l'est, que té la seva prova (prova_est_dades.py)
            return r.fulfill(json=ACTUAL)
        if self.ruta and self.ruta(r, u):
            return None
        return r.continue_() if u.startswith(self.base) else r.abort()

    def llest(self):
        """Ha acabat de demanar i el gràfic hi és (es dibuixa quan s'hi arriba, per això s'hi va)."""
        for _ in range(3):
            self.p.evaluate("() => { const m = [...document.querySelectorAll('.lab-mode')].find((x) => !x.hidden); m.querySelector('canvas').scrollIntoView({ behavior: 'instant', block: 'center' }); }")
            try:
                self.p.wait_for_function(A_PUNT, timeout=12000)
                break
            except Exception:
                pass
        return self.p.evaluate(ESTAT)

    def va(self, hash_):
        """Un altre enllaç a la mateixa pestanya (les dades ja hi són)."""
        self.p.evaluate("(h) => { if (location.hash === h) { return; } document.querySelectorAll('.lab-mode canvas').forEach((c) => { const g = Chart.getChart(c); if (g) { g.destroy(); } }); location.hash = h; }", hash_)
        self.p.wait_for_timeout(120)
        return self.llest()

    def tria(self, sel, v):
        self.p.evaluate("([s, v]) => { const e = document.getElementById(s); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }", [sel, str(v)])

    def taula(self):
        """[[text de cada cel·la]] de «Temporada a temporada»."""
        return self.p.evaluate("() => [...document.querySelectorAll('#t-files tr')].map((r) => [...r.cells].map((c) => c.textContent))")

    def __enter__(self):
        return self

    def __exit__(self, tipus, *_):
        if not tipus:
            ok(not self.errors, 'sense errors de JavaScript', self.errors)
        self.ctx.close()


# ---------- 1. estacions
def estacions(br, B):
    val, hist = llegeix('dades/validacio.json'), llegeix('dades/gruix/historia_2009_2020.json')
    anys = [int(t[:4]) for t in val['temporades']]
    # La temporada més nova, Boí el 2016-17 (dies de més de 60 cm), una estació que abans del 2021 només és als fitxers de la validació i
    # Molló - Fabert el 2024-25, sense cap valor bo a la seva fitxa (sortien els de la validació, que el filtre de la fitxa descarta)
    casos = [('Z1', anys[-1]), ('Z2', 2016), ('Z2', 2023), ('DP', 2017), ('CG', 2024)]
    with Lab(br, B, '#m=s') as lab:
        for codi, a in casos:
            e = lab.va('#m=s&c=est.%s.t.%d' % (codi, a))
            nom = '%s, %s' % (codi, nt(a))
            if a >= 2021:
                f = 'dades/gruix/dies/%d.json' % a
                g = llegeix(f)['est'].get(codi, {}).get('g') if os.path.exists(os.path.join(ARREL, f)) else None
            else:
                g = hist.get(codi, {}).get(str(a))
            pts = {p['d']: p['y'] for p in e['corbes'][0]['punts'] if p['d'] and p['y'] is not None} if e['corbes'] else {}
            if g and any(y is not None for y in g):
                bo = {str(dt.date(a, 11, 1) + dt.timedelta(days=i)): y for i, y in enumerate(g) if y is not None}
                ok(pts == bo, 'estació %s: cada dia, el gruix de la seva fitxa (%d dies, fins al %s)' % (nom, len(bo), max(bo)), {d: (pts.get(d), bo.get(d)) for d in sorted(set(pts) | set(bo)) if pts.get(d) != bo.get(d)})
                if a != ACT:        # al novembre, les estacions ja mesuren i de la temporada nova encara no hi ha cap imatge
                    ok(num(e['frase'].split('màxim de')[-1]) == round(max(bo.values())) and 'dies amb dades' not in e['frase'], 'estació %s: el màxim de la frase' % nom, (e['frase'], max(bo.values())))
                else:
                    ok(num(e['frase'].split(': ')[1]) == round(bo[max(bo)]), 'estació %s: la frase dona l\'última lectura' % nom, (e['frase'], bo[max(bo)]))
            elif g:
                ok(not pts and 'Sense dades' in e['nota'], 'estació %s: sense cap valor bo a la seva fitxa, cap corba' % nom, (len(pts), e['frase'], e['nota']))
            elif pts:
                ok('només entre els dies amb dades' in e['frase'] and '): fins al 15 de novembre del 2021 falten els dies amb més de 60 cm' in net(e['nota']), 'estació %s: sense els dies de més de 60 cm, el màxim ho diu' % nom, (e['frase'], e['nota']))
        e = lab.va('#m=s&c=est.XX.t.%d' % anys[-1])
        ok(e['corbes'] and e['corbes'][0]['punts'], 'un enllaç amb una estació que no existeix n\'ensenya una que sí', e['buit'])


# ---------- 2. superfície de Sentinel-2: forats, màxims i mitjanes
def bons(z, a):
    """Els dies de la temporada que compten: la meitat de la zona o més a la vista."""
    return [(d['data'], d['zones'][z]['neu_est_ha'] / 100) for d in DIES if temporada(d['data']) == a and (d['zones'].get(z) or {}).get('neu_est_ha') is not None and (d['zones'][z].get('pct_sense_dades') or 0) <= MAX_TAPAT]


def tots(z, a):
    return [(d['data'], d['zones'][z]['neu_est_ha'] / 100) for d in DIES if temporada(d['data']) == a and (d['zones'].get(z) or {}).get('neu_est_ha') is not None]


def dies_entre(a, b):
    return (dt.date.fromisoformat(b) - dt.date.fromisoformat(a)).days


def superficie(br, B):
    # Una temporada on el valor més alt és d'un dia massa tapat (si n'hi ha cap): el màxim de la frase no pot ser aquell
    enganyosos = [(k, a) for k, z in enumerate(ZONES) for a in ANYS if a != ACT and bons(z, a) and max(y for _, y in tots(z, a)) > max(y for _, y in bons(z, a)) + 1]
    casos = enganyosos[:3] + [(0, a) for a in ANYS if a != ACT][-2:]
    with Lab(br, B, '#m=s') as lab:
        for k, a in casos:
            e, z = lab.va('#m=s&c=s2_km2.%d.t.%d' % (k, a)), ZONES[k]
            t = tots(z, a)
            forats = sum(dies_entre(p[0], q[0]) > MAX_FORAT for p, q in zip(t, t[1:]))
            pts = e['corbes'][0]['punts']
            ok(sum(p['y'] is None for p in pts) == forats and sum(p['y'] is not None for p in pts) == len(t), '%s, %s: línia tallada als %d forats de més de 15 dies' % (z, nt(a), forats), [p for p in pts if p['y'] is None])
            ok(('Línia de punts' in e['nota']) == (forats > 0), '%s, %s: la nota explica la línia de punts només si n\'hi ha' % (z, nt(a)), e['nota'])
            ok(abs(num(e['frase'].split('màxim de')[-1]) - max(y for _, y in bons(z, a))) <= 0.51, '%s, %s: el màxim, sense els dies massa tapats' % (z, nt(a)), (e['frase'], max(y for _, y in bons(z, a))))
            nb, buits = len(t) - len(bons(z, a)), lab.p.evaluate("() => { const c = Chart.getChart('g-lab-s'); return c.getDatasetMeta(0).data.filter((x, i) => c.data.datasets[0].data[i].y != null && x.options.backgroundColor !== c.data.datasets[0].borderColor).length; }")
            lab.p.wait_for_timeout(260)      # la descripció del gràfic s'escriu una mica després
            aria = net(lab.p.evaluate(ESTAT)['aria'])
            ok(net(e['frase']) in aria, '%s, %s: la descripció del gràfic diu el mateix que la frase' % (z, nt(a)), aria)
            ok(buits == nb and ('Punts buits (%d)' % nb in e['nota']) == (nb > 0), '%s, %s: els %d dies massa tapats, amb el punt buit i explicats' % (z, nt(a), nb), (buits, e['nota']))
        # «Temporada a temporada»: totes les zones i temporades
        mal_mitjana, mal_max, n = [], [], 0
        for k, z in enumerate(ZONES):
            e = lab.va('#m=t&x=s2_max&y=s2_mitjana&z=%d' % k)
            sers = {a: s for a, s in ((a, interpola(DIES, a, z, 100)) for a in ANYS) if s}
            pts = {p['a']: p for c in e['corbes'] for p in c['punts'] if p['a']}
            for a, s in sers.items():
                v = []
                for i, x in enumerate(s):
                    if x is None and a != ACT:
                        o = [sers[b][i] for b in sers if b not in (a, ACT) and sers[b][i] is not None]
                        x = sum(o) / len(o) if o else None
                    if x is not None:
                        v.append(x)
                n += 1
                if a not in pts or abs(pts[a]['y'] - sum(v) / len(v)) > 0.01:
                    mal_mitjana.append((z, a, pts.get(a), sum(v) / len(v)))
                if a not in pts or abs(pts[a]['x'] - max([0] + [y for _, y in bons(z, a)])) > 0.01:
                    mal_max.append((z, a, pts.get(a)))
        ok(n > 40 and not mal_mitjana, 'la superfície mitjana és la del rànquing de la portada (%d zones i temporades)' % n, mal_mitjana[:4])
        ok(n > 40 and not mal_max, 'la superfície màxima no compta els dies massa tapats (%d)' % n, mal_max[:4])


# ---------- 3. relacions entre indicadors
def p_valor(r, n):
    """Probabilitat de veure una |r| així o més gran si no hi hagués relació (t de Student, dues cues), per integració numèrica."""
    if abs(r) >= 1:
        return 0.0
    gl = n - 2
    t = abs(r) * math.sqrt(gl / (1 - r * r))
    c = math.exp(math.lgamma((gl + 1) / 2) - math.lgamma(gl / 2)) / math.sqrt(gl * math.pi)
    m, h = 4000, t / 4000
    f = [c * (1 + (i * h) ** 2 / gl) ** (-(gl + 1) / 2) for i in range(m + 1)]
    return 1 - 2 * h / 3 * (f[0] + f[-1] + 4 * sum(f[1:-1:2]) + 2 * sum(f[2:-1:2]))


def pearson(pp):
    n, mx, my = len(pp), sum(p[0] for p in pp) / len(pp), sum(p[1] for p in pp) / len(pp)
    sxx, syy = sum((p[0] - mx) ** 2 for p in pp), sum((p[1] - my) ** 2 for p in pp)
    return sum((p[0] - mx) * (p[1] - my) for p in pp) / math.sqrt(sxx * syy), n


def relacions(br, B):
    casos, mal, vistos = [], [], set()
    for x, y in (('s2_max', 's2_mitjana'), ('s2_mitjana', 'dies_neu'), ('alta_max', 's2_mitjana'), ('t_hivern', 'dies_neu'), ('neu_caiguda_mm', 's2_max'), ('swe_max_mm', 'dies_neu'), ('inici', 'dies_neu'), ('t_hivern', 'alta_max')):
        casos += [(x, y, k) for k in (0, 2, 5, 7)]
    with Lab(br, B, '#m=t') as lab:
        for x, y, k in casos:
            e = lab.va('#m=t&x=%s&y=%s&z=%d' % (x, y, k))
            f = net(e['frase'])
            pp = [(p['x'], p['y']) for p in (e['corbes'][0]['punts'] if e['corbes'] else [])]
            if len(pp) < 5:
                if 'Calen almenys 5' not in f and e['corbes']:
                    mal.append((x, y, k, f))
                continue
            r, n = pearson(pp)
            tipus = 'cap' if abs(r) < 0.4 else 'atzar' if p_valor(r, n) > 0.05 else 'junts' if r > 0 else 'revés'
            diu = 'cap' if 'No hi ha cap relació clara' in f else 'atzar' if 'podria ser casualitat' in f else 'junts' if 'Van junts' in f else 'revés' if 'Van al revés' in f else '?'
            vistos.add(tipus)
            m = re.search(r'r = (−?\d,\d\d)', f)
            if diu != tipus or not m or abs(num(m.group(1)) - r) > 0.0051 or not re.search(r'\b%d temporades acabades' % n, f):
                mal.append((x, y, ZONES[k], f, round(r, 3), n, tipus))
            elif tipus != 'cap' and 'Relació no vol dir causa' not in e['nota']:
                mal.append((x, y, ZONES[k], e['nota']))
        ok(not mal and len(vistos) > 1, 'relació entre indicadors: r, temporades i si pot ser casualitat, en %d casos (%s)' % (len(casos), ', '.join(sorted(vistos))), mal[:3])
        ok(all(abs(p_valor(t / math.sqrt(gl + t * t), gl + 2) - 0.05) < 0.0002 for gl, t in taula_t()), 'els valors crítics de la t de Student del codi són els del 95 %', taula_t())
        # La temporada en curs no té data de fusió, ni de màxim, ni d'arribada: encara no se saben (de l'agost a l'octubre ja és acabada)
        fi = llegeix('dades/clima/resum.json')['indicadors'].get(str(ACT), {}).get("Tota l'àrea", {}).get('complet')
        for k in () if fi else ('inici', 'data_max', 'data_swe_max', 'fusio'):
            e = lab.va('#m=t&x=any&y=%s&z=0' % k)
            ok(len(e['corbes']) == 1 and 'La temporada en curs no hi és' in e['nota'], '«%s»: la temporada en curs no hi és, i es diu' % k, (e['nota'], [c['nom'] for c in e['corbes']]))
        # Un indicador que només és de tota l'àrea: el menú ho ensenya i després torna la zona triada
        lab.va('#m=t&x=any&y=dies_neu&z=3')
        z = lambda: lab.p.evaluate("() => { const s = document.getElementById('t-zona'); return [s.value, s.disabled, document.getElementById('t-veredicte').textContent]; }")
        lab.tria('t-x', 'isoterma_hivern')
        amb = z()
        lab.tria('t-x', 'any')
        despres = z()
        ok(amb[0] == '0' and amb[1] and amb[2].startswith('Tot el Pirineu') and despres[0] == '3' and not despres[1] and despres[2].startswith(ZONES[3]), 'la isoterma és de tota l\'àrea, i la zona triada es recupera', (amb, despres))
        # Ordenar amb el teclat
        for tecla in ('Enter', 'Space'):
            lab.p.focus('#t-cap button[data-c="y"]')
            lab.p.keyboard.press(tecla)
            c, s, fil = lab.p.evaluate("() => [document.activeElement.dataset.c || '', document.querySelector('#t-cap th[data-k=y]').getAttribute('aria-sort'), [...document.querySelectorAll('#t-files tr')].map((r) => r.cells[1].textContent)]")
            v = [num(x) for x in fil]
            ok(c == 'y' and s == ('descending' if tecla == 'Enter' else 'ascending') and v == sorted(v, reverse=tecla == 'Enter') and len(v) > 5, 'la taula s\'ordena amb el teclat (%s) i el focus no es perd' % tecla, (c, s, v))


def taula_t():
    with open(os.path.join(ARREL, 'laboratori.js'), encoding='utf-8') as f:
        return [(i + 1, float(x)) for i, x in enumerate(re.search(r'var T95 = \[([^\]]+)\]', f.read()).group(1).split(','))]


# ---------- 4. temporades semblants
def semblants(br, B):
    mal, n = [], 0
    with Lab(br, B, '#m=p') as lab:
        for k in (0, 2, 5):
            for a in ANYS[-4:]:
                e = lab.va('#m=p&z=%d&f=s2&a=%d' % (k, a))
                sers = {b: s for b, s in ((b, interpola(DIES, b, ZONES[k], 100)) for b in ANYS) if s}
                t = sers.get(a)
                if not t or sum(x is not None for x in t) < 20:
                    continue
                difs = {}
                for b, s in sers.items():
                    d = [abs(p - q) for p, q in zip(t, s) if p is not None and q is not None]
                    if b != a and len(d) >= 0.8 * sum(x is not None for x in t):
                        difs[b] = sum(d) / len(d)
                ordre, fora = sorted(difs, key=difs.get), [b for b in sers if b != a and b not in difs]
                files = lab.p.evaluate("() => [...document.querySelectorAll('#p-llista li')].map((l) => [l.querySelector('.nom-t').textContent, l.querySelector('.val').textContent])")
                f = net(e['frase'])
                n += 1
                if [x[0] for x in files] != [nt(b) for b in ordre] or any(abs(num(v) - difs[b]) > 0.51 for (_, v), b in zip(files, ordre)):
                    mal.append((k, a, files, difs))
                elif ordre and (nt(ordre[0]) not in f or ((("Només s'ha pogut comparar una de les altres %d" % (len(sers) - 1) if len(ordre) == 1 else 'Només s\'han pogut comparar %d de les altres %d' % (len(ordre), len(sers) - 1))) in f) != bool(fora)):
                    mal.append((k, a, f, fora))
                elif any(nt(b) not in e['nota'] for b in fora):
                    mal.append((k, a, e['nota'], fora))
                elif not ordre and 'cap altra temporada' not in f:
                    mal.append((k, a, f))
    ok(n and not mal, 'temporades semblants: l\'ordre, les diferències i les que no es poden comparar (%d casos)' % n, mal[:2])


# ---------- 5. gruix per cota
class Xema:
    """El catàleg i les lectures del Meteocat, a mida: {dia: {codi: cm}}. «penja»: les primeres consultes no contesten mai; «falla»: totes donen error."""
    EST = {'A1': ('Alta', 2500), 'A2': ('Mitjana', 2100), 'A3': ('Baixa', 1500), 'A4': ('Nova', 2400)}

    def __init__(self, dies, penja=0, falla=False):
        self.dies, self.penja, self.falla, self.vistes = dies, penja, falla, 0

    def __call__(self, r, u):
        if 'transparenciacatalunya' not in u:
            return False
        self.vistes += 1
        if self.falla:
            r.fulfill(status=503, body='x')
        elif self.vistes <= self.penja:
            pass        # penjada: ningú no la contesta
        elif 'yqwd-vj5e' in u:
            r.fulfill(json=[{'codi_estacio': c, 'nom_estacio': n, 'altitud': str(h), 'latitud': '42.5', 'longitud': '1'} for c, (n, h) in self.EST.items()], headers={'access-control-allow-origin': '*'})
        else:
            m = re.search(r'(\d{4}-\d\d-\d\d)T06', u)
            d = m.group(1) if m else ''
            r.fulfill(json=[{'codi_estacio': c, 'valor_lectura': str(cm), 'data_lectura': '%sT%02d:00:00.000' % (d, h), 'codi_estat': 'V'} for h in range(6, 16) for c, cm in self.dies.get(d, {}).items()], headers={'access-control-allow-origin': '*'})
        return True


def cota(br, B):
    dia = dt.date(ACT if ACT > 2020 else 2026, 12, 20)     # qualsevol dia: les lectures són inventades
    ahir, abans = str(dia - dt.timedelta(days=1)), str(dia.replace(year=dia.year - 1) - dt.timedelta(days=1))
    dades = {ahir: {'A1': 100, 'A2': 60, 'A3': 10, 'A4': 200}, abans: {'A1': 80, 'A2': 40, 'A3': 5}}
    hora = lambda h: dt.datetime.combine(dia, dt.time(h, 30), dt.timezone.utc)
    f = lambda lab: net(lab.p.evaluate("() => document.getElementById('g-veredicte').textContent"))
    with Lab(br, B, '#m=g', ara=hora(11), ruta=Xema(dades)) as lab:
        ok(lab.p.evaluate("() => document.getElementById('g-dia').value") == ahir and 'uns 120 cm de mitjana (de 60 a 200 cm' in f(lab), 'gruix per cota: s\'obre amb l\'últim dia sencer de les estacions', f(lab))
        lab.tria('g-dia2', abans)
        lab.p.wait_for_timeout(200)
        e = lab.llest()
        # L'estació nova (200 cm) no hi era l'any passat: sense ella, 80 cm contra 60
        ok('uns 80 cm de mitjana' in f(lab) and 'Són 20 cm més' in f(lab) and '3 estacions que tenen dades tots dos' in net(e['nota']), 'dos dies: només les estacions que hi són tots dos', (f(lab), e['nota']))
        ok(e['mode'] == 'g' and 'dia=' + ahir in lab.p.url, 'el dia és a l\'enllaç', lab.p.url)
    with Lab(br, B, '#m=g', ara=hora(15), ruta=Xema({str(dia): {'A1': 90, 'A2': 50}})) as lab:
        ok(lab.p.evaluate("() => document.getElementById('g-dia').value") == str(dia) and 'uns 70 cm' in f(lab), 'a partir de les 14 h UTC, el dia d\'avui', f(lab))
    x = Xema(dades, penja=2)
    with Lab(br, B, '#m=g', ara=hora(11), ruta=x) as lab:
        ok('uns 120 cm' in f(lab) and x.vistes > 3, 'una consulta penjada es torna a demanar', (f(lab), x.vistes))
    with Lab(br, B, '#m=g', ara=hora(11), ruta=Xema({}, falla=True)) as lab:
        e = lab.p.evaluate(ESTAT)
        ok('No s\'han pogut consultar les estacions' in e['buit'] and f(lab) == '', 'si les estacions no contesten, es diu', (e['buit'], f(lab)))


# ---------- 6. sèries: dos eixos, teclat i botons
def ultim_clar(br, B):
    # La temporada en curs, preparada: 84 dies d'una de sencera i els set últims amb núvols (la sèrie hi repeteix el valor, com omple())
    temps = llegeix('dades/clima/resum.json')['temporades']
    a, n = temps[-1], 84
    t = llegeix('dades/clima/temporada_%d.json' % temps[-2])
    t.update(temporada=a, inici='%d-10-01' % a, complet=False)
    dia = lambda i: str(dt.date(a, 10, 1) + dt.timedelta(days=i))
    for o in t['modis']['zones'].values():
        for k in [k for k in o if isinstance(o[k], list)]:
            v = [x if x is not None else 0 for x in o[k][:n]]
            o[k] = v[:n - 7] + [v[n - 8]] * 7
    t['modis']['clar'] = [90] * (n - 7) + [40, 10, 0, 5, 30, 45, 20]
    t['modis'].pop('ultim_clar', None)
    ultims = "() => { const p = Chart.getChart('g-lab-s').data.datasets.filter((d) => !d.amagaLlegenda && !d.clauHab).map((d) => d.data.filter((q) => q && q.y != null).pop().d); return p; }"
    for clars in (None, {ZONES[0]: dia(n - 8), ZONES[1]: dia(n - 4)}):      # sense la data de cada zona i amb la data (scripts/clima_viirs.py)
        if clars:
            t['modis']['ultim_clar'] = clars
        fi = [clars[z] if clars else dia(n - 8) for z in ZONES[:2]]

        def ruta(r, u):
            if 'dades/clima/temporada_%d.json' % a not in u:
                return False
            r.fulfill(json=t)
            return True
        nom = 'amb la data de cada zona' if clars else 'sense la data de cada zona'
        with Lab(br, B, '#m=s&c=modis_pct.0.t.%d~modis_pct.1.N.%d~modis_pct.0.t.%d' % (a, a, temps[-3]), ruta=ruta) as lab:
            e, u = lab.p.evaluate(ESTAT), lab.p.evaluate(ultims)
            ok(u[:2] == fi, 'MODIS i VIIRS, %s: la corba s\'atura a l\'últim dia clar' % nom, (u, fi))
            ok(net(e['nota']).count('MODIS i VIIRS arriben fins') == 2, 'MODIS i VIIRS, %s: la nota ho diu, i només de la temporada en curs' % nom, e['nota'])
            e = lab.va('#m=p&z=1&f=modis&a=%d' % a)
            d = dt.date.fromisoformat(fi[1])
            ok(re.search(r'Fins (al |a l.)%d \S+ %d' % (d.day, d.year), net(e['frase'])), 'temporades semblants amb MODIS, %s: compara fins a l\'últim dia clar' % nom, (e['frase'], fi[1]))


def series(br, B):
    a = [x for x in llegeix('dades/clima/resum.json')['temporades']][-2]
    with Lab(br, B, '#m=s&c=era5_t.0.t.%d~era5_swe.0.t.%d&d=1' % (a, a)) as lab:
        e = lab.p.evaluate(ESTAT)
        ok(len(e['zeros']) == 2 and abs(e['zeros'][0] - e['zeros'][1]) < 1, 'diferència amb dues unitats: el zero dels dos eixos, a la mateixa altura', e['zeros'])
        focus = "() => { const f = document.activeElement.closest('.lab-corba'); return [f && f.dataset.i, document.activeElement.dataset.c || (document.activeElement.hasAttribute('data-treu') ? 'treu' : document.activeElement.id)]; }"
        lab.p.focus('.lab-corba[data-i="1"] select[data-c="a"]')
        lab.p.keyboard.press('ArrowDown')
        lab.llest()
        ok(lab.p.evaluate(focus) == ['1', 'a'], 'canviar una corba amb el teclat no fa perdre el lloc', lab.p.evaluate(focus))
        lab.p.focus('.lab-corba[data-i="1"] [data-treu]')
        lab.p.keyboard.press('Enter')
        lab.llest()
        ok(lab.p.evaluate(focus)[1] == 's-afegeix', 'treure una corba amb el teclat porta al botó d\'afegir-ne', lab.p.evaluate(focus))
        lab.p.evaluate("() => { const b = document.querySelector('#mode-s [data-acc=link]'); Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.resolve() } }); b.click(); setTimeout(() => b.click(), 300); }")
        lab.p.wait_for_timeout(700)
        entre = lab.p.evaluate("() => document.querySelector('#mode-s [data-acc=link]').textContent")
        lab.p.wait_for_timeout(2200)
        t = lab.p.evaluate("() => document.querySelector('#mode-s [data-acc=link]').textContent")
        ok('✓' in entre and t == "Copia l'enllaç", 'dos clics seguits a «Copia l\'enllaç»: el botó recupera el seu text', (entre, t))


def llegendes(br, B):
    dia = dt.date(2026, 12, 20)
    dades = {str(dia): {'A1': 100}, '2025-12-20': {'A1': 50}}
    talls = "() => { const g = Chart.getChart([...document.querySelectorAll('.lab-mode')].find((x) => !x.hidden).querySelector('canvas')); return g.legend.legendHitBoxes.map((c, i) => [g.legend.legendItems[i].text, Math.round(c.left), Math.round(c.left + c.width), g.width]).filter((x) => x[1] < 0 || x[2] > x[3] + 1); }"
    rètols = "() => Chart.getChart([...document.querySelectorAll('.lab-mode')].find((x) => !x.hidden).querySelector('canvas')).legend.legendItems.map((x) => x.text)"
    for pre in ('', 'es/', 'en/'):
        mal, iguals = [], []
        for ample in (320, 390):
            with Lab(br, B, '#m=g&z=0&dia=2026-12-20&dia2=2025-12-20', pre=pre, ara=migdia(dia + dt.timedelta(days=3)), ruta=Xema(dades), ample=ample) as lab:
                for h in (None, '#m=s&c=s2_km2.0.t.%d~s2_km2.0.t.%d&h=1' % (ANYS[-1], ANYS[-2]), '#m=z&za=1&zb=5', '#m=t&x=s2_max&y=s2_mitjana&z=0', '#m=p&z=0&f=s2&a=%d' % ANYS[-2],
                          '#m=s&c=s2_km2.1.t.2019&h=1', '#m=s&c=est.DP.t.2023~s2_km2.1.t.2019~modis_pct.5.t.2022&h=1',
                          # La mateixa variable de dues fonts, dues orientacions i dues variables amb l'habitual: escurçades, es deien igual
                          '#m=s&c=alta_mm.0.t.2024~era5_swe.0.t.2024~alta_mm.4.t.2024', '#m=s&c=s2_km2.5.t.2024~modis_pct.5.t.2024~s2_km2.1.t.2023',
                          '#m=s&c=modis_pct.7.N.2024~modis_pct.7.S.2024~modis_pct.4.N.2023', '#m=s&c=era5_swe.6.t.2022~era5_t.5.t.2024&h=1'):
                    if h:
                        lab.va(h)
                    mal += [(ample, h, x) for x in lab.p.evaluate(talls)]
                    noms = lab.p.evaluate(rètols)
                    if len(set(noms)) != len(noms):
                        iguals.append((ample, h, noms))
        ok(not iguals, (pre or 'ca/') + ' mòbils de 320 i 390 px: cada corba, amb un nom diferent a la llegenda', iguals)
        ok(not mal, (pre or 'ca/') + ' mòbils de 320 i 390 px: cap nom de la llegenda tallat', mal)
    # Al mòbil les notes llargues es pleguen (comu.js) i la nota canvia amb cada tria: cap «Llegeix més» sense text amagat
    botons = "() => [...document.querySelectorAll('.lab-mode:not([hidden]) .plega-boto')].filter((b) => b.getClientRects().length).map((b) => { const p = b.previousElementSibling; return [p.id, p.scrollHeight - p.clientHeight, Math.round(b.getBoundingClientRect().top - p.getBoundingClientRect().bottom)]; })"
    with Lab(br, B, '#m=s&c=est.DP.t.2023~s2_km2.1.t.2019~modis_pct.5.t.2022&h=1', ample=390) as lab:
        lab.p.wait_for_function("() => document.querySelector('#s-nota.plega-p')", timeout=15000)
        lab.p.wait_for_timeout(300)
        v = lab.p.evaluate(botons)
        ok(len(v) == 1 and v[0][0] == 's-nota' and v[0][1] > 4 and 0 <= v[0][2] < 20, 'mòbil: el «Llegeix més» és sota la nota que amaga', v)
        ok(lab.p.is_visible('#s-titol'), 'mòbil: el títol del gràfic no es plega')
        lab.va('#m=s&c=est.Z1.t.2016')
        lab.p.wait_for_timeout(300)
        v = lab.p.evaluate(botons)
        ok(not v, 'mòbil: amb una nota curta o buida, cap «Llegeix més» sol', v)


# ---------- 7. càrrega lenta i dades que no arriben
def carrega(br, B):
    penjades, atura = [], {'mode': 'penja'}

    def ruta(r, u):
        if not re.search(r'/dades/(web/)?(serie|resum)', u) or atura['mode'] == 'passa':
            return False
        if atura['mode'] == 'penja':
            penjades.append(r)
        else:
            r.fulfill(status=500, body='x')
        return True
    vist = lambda lab: lab.p.evaluate("() => { const m = [...document.querySelectorAll('.lab-mode')].filter((x) => !x.hidden); return [m.map((x) => x.id.slice(-1)).join(''), m[0].querySelector('.sense-dades:not([hidden])') ? m[0].querySelector('.sense-dades').textContent.trim() : '', document.querySelector('#lab-modes [aria-pressed=true]').dataset.mode]; }")
    with Lab(br, B, '#m=t&x=any&y=dies_neu&z=2', ruta=ruta, espera=False) as lab:
        lab.p.wait_for_timeout(300)
        v = vist(lab)
        ok(v[0] == 't' and v[2] == 't' and 'Carregant' in v[1], 'connexió lenta: es veu el mode de l\'enllaç, carregant', v)
        lab.p.click('#lab-modes [data-mode="p"]')
        v = vist(lab)
        ok(v[0] == 'p' and 'Carregant' in v[1], 'connexió lenta: es pot canviar de mode', v)
        atura['mode'] = 'passa'
        for r in penjades:
            r.continue_()
        e = lab.llest()
        ok(e['mode'] == 'p' and e['corbes'] and not e['buit'], 'quan arriben les dades, el mode que s\'ha clicat', (e['mode'], e['buit']))
    atura['mode'] = 'falla'
    with Lab(br, B, '#m=t&x=any&y=dies_neu&z=2', ruta=ruta, espera=False) as lab:
        lab.p.wait_for_function("() => /pogut/.test(document.getElementById('t-buit').textContent)", timeout=60000)
        v = vist(lab)
        ok(v[0] == 't' and "No s'han pogut carregar" in v[1], 'si les dades fallen, es diu al mode que es mira', v)
        atura['mode'] = 'passa'
        lab.p.click('#lab-modes [data-mode="t"]')
        e = lab.llest()
        ok(e['mode'] == 't' and e['corbes'] and not e['buit'], 'i tornar-hi les torna a demanar', (e['mode'], e['buit']))

    # Una casella i un botó tocats abans que arribin les dades: cap error i, quan arriben, el que deia l'enllaç
    penjades.clear()
    atura['mode'] = 'penja'
    with Lab(br, B, '#m=s&c=s2_km2.1.t.%d' % ANYS[-2], ruta=ruta, espera=False) as lab:
        lab.p.wait_for_timeout(300)
        lab.p.evaluate("() => { document.getElementById('s-habitual').click(); document.getElementById('s-afegeix').click(); document.getElementById('p-font').dispatchEvent(new Event('change')); }")
        atura['mode'] = 'passa'
        for r in penjades:
            r.continue_()
        e = lab.llest()
        ok(e['corbes'] and ZONES[1] in e['frase'] and nt(ANYS[-2]) in e['frase'], 'tocar els controls abans d\'hora no fa perdre l\'enllaç', e['frase'])
    # Els fitxers de MODIS no arriben: la conclusió de Sentinel-2 d'abans no s'hi pot quedar
    with Lab(br, B, '#m=p&z=0&f=s2&a=%d' % ANYS[-2], ruta=lambda r, u: 'dades/clima/temporada_' in u and (r.fulfill(status=500, body='x') or True)) as lab:
        abans = lab.p.evaluate(ESTAT)
        e = lab.va('#m=p&z=0&f=modis')
        ok(abans['frase'] and "No s'han pogut carregar" in e['buit'] and not e['frase'] and not e['corbes'], 'temporades semblants: si MODIS no arriba, es diu i no queda la conclusió d\'abans', (e['buit'], e['frase']))


# ---------- 8. idiomes
def idiomes(br, B):
    with open(os.path.join(ARREL, 'laboratori.js'), encoding='utf-8') as f:
        codi = f.read()
    treu = lambda s: net(json.loads('"' + s.replace("\\'", "'").replace('"', '\\"').replace('\\\\"', '\\"') + '"'))
    fr = {treu(m) for m in re.findall(r"^    '((?:[^'\\]|\\.)+)': \[", codi, re.M)} | {treu(m) for m in re.findall(r'^    "([^"]+)": \[', codi, re.M)}
    # Els textos que passen per F(…), amb les condicions «a ? 'x' : 'y'» incloses, i els noms i descripcions dels indicadors
    usats = {treu(m) for x in re.findall(r"\bF\(((?:'(?:[^'\\]|\\.)*'|[^',()]|\([^()']*\))*)", codi) for m in re.findall(r"'((?:[^'\\]|\\.)+)'", x)}
    inds = re.search(r'var INDS = \[(.*?)^  \];', codi, re.M | re.S).group(1)
    usats |= {treu(m) for m in re.findall(r"\b(?:desc|nom): '((?:[^'\\]|\\.)+)'", inds)} | {treu(m) for m in re.findall(r'\b(?:desc|nom): "([^"]+)"', inds)}
    usats = {u for u in usats if re.search(r'[a-zà-ú]{3}', u, re.I) and not re.fullmatch(r'[\w²³/%°·. -]{1,6}', u)}
    for l in ('es', 'en'):
        d = {net(k) for k in llegeix('i18n/%s.json' % l)}
        falten = sorted(u for u in usats if u not in d and u not in fr)
        ok(len(usats) > 120 and not falten, '%s: els %d textos del codi tenen traducció' % (l, len(usats)), falten)
        with Lab(br, B, '#m=t&x=s2_max&y=s2_mitjana&z=1', pre=l + '/') as lab:
            mal = []
            for h in ('#m=t&x=s2_max&y=s2_mitjana&z=1', '#m=t&x=any&y=data_max&z=0', '#m=t&x=isoterma_hivern&y=dies_neu&z=0', '#m=p&z=0&f=s2&a=%d' % ANYS[-2], '#m=s&c=est.DP.t.2017~est.Z2.t.2016', '#m=s&c=s2_km2.1.t.2019~s2_km2.1.t.2021&h=1'):
                lab.va(h)
                lab.p.wait_for_timeout(500)      # el traductor repassa el que s'acaba d'escriure
                e = lab.p.evaluate(ESTAT)
                for q in ('frase', 'nota', 'aria'):
                    m = re.search(r"\b(amb|els|dels|temporades|dies|només|la més|més|superfície|gràfic|i l')\b", net(e[q]), re.I)
                    if m or len(e[q]) < 15 and q != 'nota':
                        mal.append((h, q, m and m.group(0), e[q][:200]))
            ok(not mal, l + ': frases, notes i descripció dels gràfics, sense català', mal[:3])


def main():
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Silenci, directory=ARREL))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    B = 'http://127.0.0.1:%d/' % srv.server_port
    proves = [estacions, superficie, relacions, semblants, cota, ultim_clar, series, llegendes, carrega, idiomes]
    if len(sys.argv) > 1:       # només algunes: python prova_laboratori.py cota series
        proves = [p for p in proves if p.__name__ in sys.argv[1:]]
    with sync_playwright() as pw:
        br = pw.chromium.launch(**({'executable_path': CHROMIUM} if os.path.exists(CHROMIUM) else {}))
        for p in proves:
            print(p.__name__ + ':', flush=True)
            p(br, B)
        br.close()
    print('%d de %d proves bé.' % (sum(res), len(res)))
    return 0 if res and all(res) else 1


if __name__ == '__main__':
    sys.exit(main())
