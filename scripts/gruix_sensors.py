"""Trams en què un sensor de gruix no mesurava neu. Els fan servir gruix_dies.py, fitxes_gruix.py i qualitat/gruix/historia.py."""
import datetime as dt

# Trams en què el sensor no mesurava neu, revisats un per un contra els dies del costat i les estacions veïnes. S'hi posa null:
# un zero o una herba no són un gruix. Els fan servir el mapa dels dies passats, la crònica i les fitxes de les estacions (fitxes_gruix.py).
NO_ES_NEU = (
    ('99130014', '2024-01-07', '2024-01-09'),      # Sorteny: zero fix entre 57 i 48 cm
    ('99130014', '2026-03-29', '2026-04-18'),      # Sorteny: zero fix entre 228 i 250 cm
    ('99130019', '2022-11-01', '2023-05-31'),      # Tossa Espiolets: zero tot l'hivern, amb neu a totes les veïnes
    ('99130025', '2025-04-16', '2025-04-27'),      # Coll Pa: zero fix entre 57 i 53 cm
    ('99130025', '2025-11-01', '2025-12-17'),      # Coll Pa: zero fix fins que passa a 46 cm de cop
    # Revisats el 30-12-2026 amb les lectures hora a hora de meteo.ad, la temperatura i les veïnes
    ('99130024', '2025-11-01', '2025-11-21'),      # Caborreu: el zero desplaçat uns 18 cm des de l'octubre, amb 12 °C i sense neu enlloc; el dia 22 passa de 28 a 11 cm a -10 °C
    ('99130024', '2026-04-06', '2026-05-31'),      # Caborreu: es queda en 13-18 cm amb màximes de 10 a 14 °C, puja a 21-25 sense nevar i el 10 de juny cau a zero de cop
    ('99130024', '2026-11-19', '2026-12-01'),      # Caborreu: 14-18 cm fixos, de 0 a 4 a les veïnes, fins que cau a zero de cop
    ('99130027', '2023-12-13', '2023-12-27'),      # Envalira: salta entre dos nivells separats uns 20 cm (24 i 44, 28 i 46), també tres o quatre cops el mateix dia, amb zeros pel mig
    ('99130027', '2024-01-03', '2024-03-03'),      # Envalira: el mateix (5 i 26, i zeros amb valors de 54 a 224) fins al 9 de gener; 23,0 cm totes les hores de 44 dies, de -10 a 11 °C, mentre Grau Roig baixa de 26 a 3; i del 23 de febrer al 3 de març, entre 8 i 43
    ('99130027', '2024-04-01', '2024-04-01'),      # Envalira: 5-8 cm mig matí, entre 41 i 38
    ('99130027', '2026-04-27', '2026-05-31'),      # Envalira: de 10 a 20 cm fins al juliol, amb 21 °C: el zero desplaçat uns 15 cm quan se'n va la neu
    ('99130024', '2023-03-09', '2023-04-01'),      # Caborreu: 9-12 cm fixos durant 24 dies, amb màximes de 13 °C, mentre Bony de les Neres en perd 48; se'n van en un dia i mig, a -6 °C
    ('99130024', '2023-04-09', '2023-05-17'),      # Caborreu: de 6 a 9 cm fixos, amb màximes de 10 a 16 °C i zero a les veïnes; cau a zero de cop al juny
    ('99130024', '2024-05-10', '2024-05-31'),      # Caborreu: 18-27 cm amb zeros pel mig, i la temperatura, també espatllada, de -30 a 37 °C
    ('99130025', '2024-05-11', '2024-05-31'),      # Coll Pa: 23-27 cm fixos, amb màximes de 2 a 14 °C, fins que el 3 de juny cau a 4 de cop
    ('99130011', '2022-11-01', '2022-12-13'),      # Aixàs: valors a l'atzar de 0 a 46 cm d'una hora a l'altra des de l'octubre, també amb 20 °C
    ('99130011', '2025-11-01', '2025-11-08'),      # Aixàs: 15-17 cm fixos des del 23 d'octubre, amb màximes de 18 a 21 °C, fins que cau a 2 de cop
    ('99130023', '2022-11-01', '2022-11-15'),      # La Solana: de 5 a 22 cm que van i venen des del setembre, amb 10 °C, fins que cau a zero de cop
    ('99130023', '2023-11-01', '2023-11-01'),      # La Solana: salts de 0 a 220 cm d'una hora a l'altra
    ('99130023', '2023-11-10', '2023-11-15'),      # La Solana: el mateix
    ('99130025', '2025-05-02', '2025-05-04'),      # Coll Pa: zero fix des de les 20 h del dia 1, que n'hi havia 35 cm
    ('99130025', '2026-02-12', '2026-02-18'),      # Coll Pa: de 127 a 187 cm en quatre hores i amunt i avall (de 0 a 245) fins que el dia 18 cau de 190 a 100 en dues; les veïnes no es mouen
    ('99130025', '2026-05-01', '2026-05-11'),      # Coll Pa: 46-51 cm fixos, amb màximes de 6 a 12 °C, fins que cau a 2 en una hora
    ('99130026', '2021-12-11', '2022-04-27'),      # Setúria: de 26 a 140 cm en una nit i a partir d'aquí salta de 90 a 130 i de 47 a 85 d'un dia a l'altre; el 22 d'abril en marca 84 sense neu a cap veïna de la seva alçada
    ('99130022', '2026-11-04', '2026-11-11'),      # Coll Ordino: de 0 a 19 cm i a zero en una hora, amb 4-10 °C i zero a Bony de les Neres, a 800 m
    ('99130014', '2024-12-08', '2024-12-09'),      # Sorteny: zeros entre lectures de 46 a 57 cm, en plena nevada
    # Dies solts: les lectures de 8 a 14 h UTC no s'assemblen (zeros o el doble i el triple pel mig) i la mediana cau en un gruix que no hi va ser en cap hora
    ('99130014', '2021-12-13', '2021-12-13'),      # Sorteny: zeros i 230 cm (sortia 114)
    ('99130014', '2023-01-08', '2023-01-08'),      # Sorteny: zeros i 47 cm (20)
    ('99130014', '2023-01-21', '2023-01-21'),      # Sorteny: zeros i 157 cm (78)
    ('99130014', '2026-02-20', '2026-02-20'),      # Sorteny: zeros i 248 cm (124)
    ('99130022', '2022-03-02', '2022-03-02'),      # Coll Ordino: 27 cm entre 66 i 60
    ('99130022', '2023-02-13', '2023-02-13'),      # Coll Ordino: 11 cm entre 42 i 43
    ('99130022', '2024-04-03', '2024-04-04'),      # Coll Ordino: zeros i 20 cm (10 i 0)
    ('99130022', '2024-04-06', '2024-04-06'),      # Coll Ordino: zeros i 14 cm (7)
    ('99130022', '2024-12-23', '2024-12-23'),      # Coll Ordino: de 0 a 172 cm, amb 26 el dia abans i 24 l'endemà (58)
    ('99130022', '2025-03-29', '2025-03-29'),      # Coll Ordino: de 0 a 229 cm, amb 47-60 cm bons (86, que era el màxim de l'hivern)
    ('99130022', '2026-01-09', '2026-01-09'),      # Coll Ordino: de 0 a 228 cm, amb 36 cm bons (83)
    ('99130022', '2026-02-20', '2026-02-20'),      # Coll Ordino: zeros i 113 cm (57)
    ('99130022', '2026-04-01', '2026-04-01'),      # Coll Ordino: de 0 a 237 cm, amb 75 cm bons (111)
    ('99130022', '2026-04-13', '2026-04-13'),      # Coll Ordino: de 0 a 176 cm, amb 34 cm bons (58)
    ('99130022', '2026-05-24', '2026-05-24'),      # Coll Ordino: de 0 a 57 cm, amb 7 cm bons (31)
    ('99130013', '2023-11-22', '2023-11-22'),      # Les Fonts d'Arinsal: de 0 a 75 cm, amb 4 cm bons (28)
    ('99130013', '2023-12-01', '2023-12-01'),      # Les Fonts d'Arinsal: de 0 a 196 cm (29)
    ('99130013', '2024-05-18', '2024-05-18'),      # Les Fonts d'Arinsal: de 0 a 177 cm, amb 7 cm bons (40)
    ('99130013', '2024-05-21', '2024-05-21'),      # Les Fonts d'Arinsal: de 0 a 127 cm, amb 7 cm bons (30)
    ('99130013', '2024-12-13', '2024-12-13'),      # Les Fonts d'Arinsal: de 0 a 240 cm, amb 60 cm bons (99)
    ('99130013', '2025-11-20', '2025-11-20'),      # Les Fonts d'Arinsal: de 0 a 222 cm, amb zero la resta del dia (31)
    ('99130026', '2026-01-31', '2026-01-31'),      # Setúria: 112-116 cm de les 7 a les 11 h i zero fins a les 14, amb 76-85 cm la resta del dia (114, que hauria estat el rècord)
    ('99130019', '2024-03-10', '2024-03-11'),      # Tossa Espiolets: zero durant 33 hores entre 14 i 15 cm
    ('99130019', '2025-03-10', '2025-03-10'),      # Tossa Espiolets: zero entre 18 i 16 cm
    ('99130019', '2025-12-23', '2025-12-23'),      # Tossa Espiolets: zero entre 22 i 20 cm
    ('99130019', '2025-12-28', '2025-12-28'),      # Tossa Espiolets: zero entre 34 i 32 cm
    ('99130019', '2025-12-31', '2026-01-01'),      # Tossa Espiolets: zero entre 32 i 32 cm
    ('99130019', '2026-01-11', '2026-01-11'),      # Tossa Espiolets: zero entre 32 i 32 cm
    ('99130019', '2026-01-13', '2026-01-13'),      # Tossa Espiolets: zero entre 32 i 31 cm
    ('99130019', '2026-12-23', '2026-12-23'),      # Tossa Espiolets: zero durant 14 hores entre 23 i 22 cm
    ('99130013', '2026-12-18', '2026-12-18'),      # Les Fonts d'Arinsal: 17 hores a zero, de tant en tant, entre 11 i 12 cm
    ('CG', '2024-11-01', '2025-05-31'),            # Molló - Fabert: de 5 a 15 cm fixos tot l'hivern, amb la terra nua
    ('DP', '2025-04-19', '2025-04-30'),            # Das: l'herba, de 3 a 6 cm, amb màximes de 12 a 24 °C i zero a Aixàs (1.564 m)
)
# Molló - Fabert (1.405 m): al maig el sensor mesura l'herba que creix (30 cm el 15-5-2020, 27 el 20-5-2025). Das (1.096 m, l'aeròdrom): fins a 17 cm el maig del 2024.
# Vielha - Elipòrt (1.029 m): de 5 a 15 cm amb màximes de 23 °C, fins que el 21-5-2025 cau a zero, com quan se sega.
# Setúria (1.900 m): cada maig de 5 el sensor puja a poc a poc fins a 13-22 cm el dia 31, amb màximes de més de 15 °C, i el juny del 2026 arriba a 44
HERBA = {'CG': (5,), 'DP': (5,), 'YN': (5,), '99130026': (5,)}


def no_es_neu(c, dia):
    return dia.month in HERBA.get(c, ()) or any(c == k and a <= dia.isoformat() <= b for k, a, b in NO_ES_NEU)


def treu_no_neu(d):
    """Treu d'una temporada els trams de NO_ES_NEU i els mesos de HERBA. La neu nova (p) i el canvi (c) són les 24 h que acaben al migdia:
    també surten els de l'endemà del tram, que comencen amb una lectura dolenta."""
    ini = dt.date.fromisoformat(d['inici'])
    for c, e in d['est'].items():
        for i in range(len(e['g'])):
            dia = ini + dt.timedelta(i)
            if no_es_neu(c, dia):
                e['g'][i] = e['p'][i] = e['c'][i] = None
            elif i and no_es_neu(c, dia - dt.timedelta(1)):
                e['p'][i] = e['c'][i] = None
