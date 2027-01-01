"""«On comença la neu»: la mateixa regla a index.html, panell.html, butlleti.html (iniciZona) i scripts/franges_ha.py (inici), amb
tots els perfils publicats de Catalunya i els d'avui de cada regió. I la del 15-12-2026 al Prepirineu i a Perafita, que gairebé
tota la neu era per sota de l'altitud que s'anunciava: no se n'ha de donar cap."""
import json
import re
import subprocess
import sys
from pathlib import Path

ARREL = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ARREL / 'scripts'))
import franges_ha as F  # noqa: E402


def llegeix(p):
    return json.loads((ARREL / p).read_text(encoding='utf-8'))


per, ha, casos = llegeix('dades/perfils.json'), F.taula(), []
for d, zs in per['dies'].items():
    casos += [(d + ' ' + n, dict(zip(per['ordre'], p), franges=per['franges'], ha=ha[n])) for n, p in zs.items()]
for r in (F.CATALUNYA,) + F.REGIONS:
    act = llegeix(('' if r == F.CATALUNYA else r + '/') + 'dades/actual.json')
    for n, z in act['zones'].items():
        assert z['perfil'].get('ha') == F.taula(r)[n], '%s, %s: actual.json no porta les hectàrees de cada franja' % (r, n)
        assert len(z['perfil']['ha']) == len(z['perfil']['franges']), '%s, %s: franges i hectàrees no quadren' % (r, n)
        # resum() compta franges amb qualsevol observació. resum_zona() amaga el % si es veu menys d'1 ha.
        # Un nul no diu 0 %. Contrastem sempre la superfície amb el % global i les hectàrees de la taula.
        pf, est, lloc = z['perfil'], z['neu_est_ha'], '%s, %s' % (r, n)
        val, hect = pf['total'], pf['ha']
        assert len(val) == len(hect) and all(v is None or 0 <= v <= 100 for v in val), lloc
        s = sum(v * h / 100 for v, h in zip(val, hect) if v is not None)
        marge = max(100, 0.05 * est)
        assert 0 <= z['neu_obs_ha'] <= est and 0 <= z['pct_nevat'] <= 100, lloc
        assert abs(sum(hect) * z['pct_nevat'] / 100 - est) <= marge, lloc + ': % nevat incoherent'
        if abs(s - est) > marge:
            # La diferència ha de cabre en les franges ocultes i coincidir amb les dues sèries del mateix dia.
            ocult = sum(h for v, h in zip(val, hect) if v is None)
            assert z['pct_sense_dades'] > 0 and 0 < est - s <= ocult + marge, '%s: %d ha del perfil i %d publicades' % (lloc, s, est)
            base = ('' if r == F.CATALUNYA else r + '/') + 'dades/web/'
            perf = llegeix(base + 'perfils_ara.json')
            ref = perf['dies'][act['data']][n][perf['ordre'].index('total')]
            assert pf['franges'] == perf['franges'] and len(val) == len(ref), lloc
            assert all((v is None) == (w is None) and (v is None or abs(v - w) <= 0.56) for v, w in zip(val, ref)), lloc
            dies = llegeix(base + 'serie_ara.json')['dies']
            assert dies[-1]['data'] == act['data'] and dies[-1]['m'] == act['m'], lloc
            assert all(dies[-1]['zones'][n][k] == z[k] for k in ('neu_est_ha', 'neu_obs_ha', 'pct_nevat', 'pct_sense_dades')), lloc
            # Amb la mateixa màscara, totes les parelles (ha, %) han d'admetre una superfície comuna
            # de zona compatible, amb l'arrodoniment a l'hectàrea i a la dècima de punt percentual.
            parelles = [(q['neu_est_ha'], q['pct_nevat']) for d in dies if d['m'] == act['m']
                        and (q := d['zones'].get(n)) and q['pct_nevat']]
            assert len(parelles) > 1 and max((h - .5) / (p + .05) for h, p in parelles) <= min((h + .5) / (p - .05) for h, p in parelles), lloc
        casos.append((r + ' ' + n, z['perfil']))

bons = [F.inici(p) for _, p in casos]
for f in ('index.html', 'panell.html', 'butlleti.html'):
    t = (ARREL / f).read_text(encoding='utf-8')
    fn = '\n'.join(re.search(r'  function %s\(.*?\n  }\n' % n, t, re.S).group() for n in ('iniciNeu', 'iniciZona'))
    js = 'const LLINDAR_INICI = %d, COTA_TOP = %d;\n%s\nconst c = JSON.parse(require("fs").readFileSync(0, "utf8")); console.log(JSON.stringify(c.map(iniciZona)));' % (F.LLINDAR_INICI, F.COTA_TOP, fn)
    out = json.loads(subprocess.run(['node', '-e', js], input=json.dumps([p for _, p in casos]), capture_output=True, text=True, check=True).stdout)
    dif = [(c[0], a, b) for c, a, b in zip(casos, out, bons) if a != b]
    assert not dif, '%s no diu el mateix que franges_ha.py: %s' % (f, dif[:3])
    assert re.search(r'LLINDAR_INICI = %d, COTA_TOP = %d' % (F.LLINDAR_INICI, F.COTA_TOP), t), f + ': els llindars han canviat'

bo = dict(zip([c[0] for c in casos], bons))
assert bo['2026-12-15 Prepirineu'] is None and bo['2026-12-15 Perafita - Puigpedrós'] is None, 'neu a clapes: torna a donar una altitud'
assert bo["2026-12-15 Tota l'àrea"] == 2000, 'tot el Pirineu, 15-12-2026 (perfil en enters): hauria de ser 2.000 m'
vells = [F.inici(dict(p, ha=None)) for _, p in casos]
print('%d perfils: les quatre còpies coincideixen; en %d la neu era sobretot més avall i no es dona altitud' % (len(casos), sum(a is not None and b is None for a, b in zip(vells, bons))))
