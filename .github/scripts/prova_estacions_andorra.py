"""Prova de scripts/estacions_andorra.py sense xarxa: hores sense dades, zeros que són lectures perdudes i lectura d'ara."""
import sys
from datetime import datetime, timezone
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'scripts'))
import estacions_andorra as E  # noqa: E402

CAP = '<tr><th>Data<br>(DD/MM/AA)</th><th>Hora (UTC)</th><th>Temperatura\r\n (ºC)</th><th>Velocitat del vent (m/s)</th><th>Velocitat màxima del vent (m/s)</th><th>Gruix de neu (cm)</th></tr>'
fila = lambda h, t, v, r, g: '<tr><td>22/12/2026</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td></tr>' % (h, t, v, r, g)   # noqa: E731
t = lambda h: int(datetime(2026, 12, 22, h, tzinfo=timezone.utc).timestamp())   # noqa: E731

files = E.llegeix_hores('<table>' + CAP + fila('17:00', '-3,4', '1,2', '9,3', '45') + fila('18:00', '-3,5', '1,0', '8,0', '0') +
                        fila('19:00', '0', '0', '2,5', '46') + fila('20:00', '', '', '', '0') + '</table>')
assert [f['t'] for f in files] == [t(17), t(18), t(19)], files          # l'hora en curs, buida, no hi és
assert files[0]['temp'] == -3.4 and files[0]['vent'] == 1.2 and files[0]['ratxa'] == 9.3 and files[2]['temp'] == 0, files

js = r'[null,["99130020","\u003cspan\u003e(2090m)\u003cbr\u003e22/12/2026\u003c/span\u003e\u003cbr\u003e20:00 (UTC) - 21:00 (GMT+1)","Grau Roig - FEDA","","46cm","","True"],["99130014","sense hora","Sorteny","","-","","True"],["99130004","22/12/2026 20:00 (UTC)","Ransol - FEDA","","33cm","","True"]]'
ara = E.llegeix_ara(js)
assert ara == {'99130020': (t(20), 46.0)}, ara

e = E.estacio('99130020', ara, files)
assert e['gruix'] == [[t(17), 45], [t(19), 46], [t(20), 46]], e['gruix']   # el 0 de les 18 h era una lectura perduda
assert e['meteo'] == {'t': t(19), 'temp': 0, 'vent': 0, 'ratxa': 2.5}, e['meteo']
assert E.treu_perdudes([(t(1), 0), (t(2), 0), (t(3), 1)]) == [(t(1), 0), (t(2), 0), (t(3), 1)]   # sense neu de debò: es queda
assert E.treu_perdudes([(t(1), 999), (t(2), -5)]) == []
assert E.estacio('99130020', {}, []) is None
hores = lambda *vr: [{'t': t(i), 'g': 40, 'temp': -5, 'vent': v, 'dir': 90, 'ratxa': r} for i, (v, r) in enumerate(vr)]   # noqa: E731
assert E.estacio('99130027', {}, hores((3, 5), (0, 0), (0, 0), (0, 0), (0, 0)))['meteo'] == {'t': t(4), 'temp': -5, 'glacat': True}
assert E.estacio('99130027', {}, hores((0, 0), (0, 0), (0, 0), (0, 1.2)))['meteo']['vent'] == 0    # amb ratxa, és vent fluix
print("Estacions d'Andorra: lectures perdudes, hores buides i lectura d'ara, bé.")
