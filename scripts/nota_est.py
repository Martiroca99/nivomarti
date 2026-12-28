"""«Hi ha zones amb una imatge més nova»: la frase que acompanya tot total d'una sola data, en els tres idiomes.

L'última imatge de tota l'àrea (actual.json, avui.json: «data») pot ser més vella que la d'algunes zones (el bloc «est»). Cap peça no
ha de fer pensar que aquelles zones són del dia del total. És la mateixa frase que comu.js (window.notaEst) diu al navegador.
"""
MESOS = {'ca': ['de gener', 'de febrer', 'de març', "d'abril", 'de maig', 'de juny', 'de juliol', "d'agost", 'de setembre', "d'octubre", 'de novembre', 'de desembre'],
         'es': ['de enero', 'de febrero', 'de marzo', 'de abril', 'de mayo', 'de junio', 'de julio', 'de agosto', 'de septiembre', 'de octubre', 'de noviembre', 'de diciembre'],
         'en': ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']}
CURTS = {'ca': ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.'],
         'es': ['ene.', 'feb.', 'mar.', 'abr.', 'may.', 'jun.', 'jul.', 'ago.', 'sept.', 'oct.', 'nov.', 'dic.'],
         'en': ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec']}
T = {'ca': ("a l'est, %s", "A les zones de l'est n'hi ha una de més nova, %s.", 'Més nou: %s.'),
     'es': ('en el este, %s', 'En las zonas del este hay una más reciente, %s.', 'Más reciente: %s.'),
     'en': ('east, %s', 'The eastern zones have a newer one, %s.', 'Newer: %s.')}


def curta(iso, l):
    return '%d\u00a0%s' % (int(iso[8:10]), CURTS[l][int(iso[5:7]) - 1])


def del_dia(iso, l):
    """«del 24 de desembre», «de l'11 de desembre», «from 24 December»."""
    d, t = int(iso[8:10]), '%d %s' % (int(iso[8:10]), MESOS[l][int(iso[5:7]) - 1])
    return 'from ' + t if l == 'en' else "de l'" + t if l == 'ca' and d in (1, 11) else 'del ' + t


def zones(act):
    """{zona: dades} de les zones amb una imatge més nova que la de tota l'àrea. {} si no n'hi ha. act: actual.json o avui.json."""
    e = (act or {}).get('est')
    return e['zones'] if e and e.get('zones') and e['data'] > act['data'] else {}


def dia(act, zona):
    """La data de la imatge que toca a una zona."""
    z = zones(act).get(zona)
    return (z.get('data') or act['est']['data']) if z else act['data']


def nota(act, l='ca', regio=False):
    """{'data', 'curta', 'frase'} o None. regio: en una altra regió cada zona pot ser d'un dia i es diuen totes."""
    zs = zones(act)
    if not zs:
        return None
    if regio:
        ordre = sorted(zs, key=lambda n: dia(act, n), reverse=True)
        t = T[l][2] % '; '.join('%s, %s' % (n, curta(dia(act, n), l)) for n in ordre)
        t = t.rstrip('.')
        return {'data': act['est']['data'], 'curta': t, 'frase': t + '.'}
    d = act['est']['data']
    return {'data': d, 'curta': T[l][0] % curta(d, l), 'frase': T[l][1] % del_dia(d, l)}
