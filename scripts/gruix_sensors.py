"""Trams en què un sensor de gruix no mesurava neu. Els fan servir gruix_dies.py, fitxes_gruix.py i qualitat/gruix/historia.py."""
import datetime as dt

# Trams en què el sensor no mesurava neu, revisats un per un (23-12-2026) contra els dies del costat i les estacions veïnes. S'hi posa null:
# un zero o una herba no són un gruix. Els fan servir el mapa dels dies passats, la crònica i les fitxes de les estacions (fitxes_gruix.py).
NO_ES_NEU = (
    ('99130014', '2024-01-07', '2024-01-09'),      # Sorteny: zero fix entre 57 i 48 cm
    ('99130014', '2026-03-29', '2026-04-18'),      # Sorteny: zero fix entre 228 i 250 cm
    ('99130019', '2022-11-01', '2023-05-31'),      # Tossa Espiolets: zero tot l'hivern, amb neu a totes les veïnes
    ('99130025', '2025-04-16', '2025-04-27'),      # Coll Pa: zero fix entre 57 i 53 cm
    ('99130025', '2025-11-01', '2025-12-17'),      # Coll Pa: zero fix fins que passa a 46 cm de cop
    ('CG', '2024-11-01', '2025-05-31'),            # Molló - Fabert: de 5 a 15 cm fixos tot l'hivern, amb la terra nua
    ('DP', '2025-04-19', '2025-04-30'),            # Das: l'herba, de 3 a 6 cm, amb màximes de 12 a 24 °C i zero a Aixàs (1.538 m)
)
# Molló - Fabert (1.405 m): al maig el sensor mesura l'herba que creix (30 cm el 15-5-2020, 27 el 20-5-2025). Das (1.096 m, l'aeròdrom): fins a 17 cm el maig del 2024
HERBA = {'CG': (5,), 'DP': (5,)}


def treu_no_neu(d):
    """Treu d'una temporada els trams de NO_ES_NEU i els mesos de HERBA."""
    ini = dt.date.fromisoformat(d['inici'])
    for c, e in d['est'].items():
        for i in range(len(e['g'])):
            dia = ini + dt.timedelta(i)
            if dia.month in HERBA.get(c, ()) or any(c == k and a <= dia.isoformat() <= b for k, a, b in NO_ES_NEU):
                e['g'][i] = e['p'][i] = e['c'][i] = None
