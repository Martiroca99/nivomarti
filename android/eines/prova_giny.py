"""Compara el giny Android amb el web i el giny web. Requereix JDK 17 i Node, sense emulador.
Des de l'arrel del repositori: python3 android/eines/prova_giny.py
"""
import json
import re
import subprocess
import tempfile
from pathlib import Path

ARREL = Path(__file__).resolve().parents[2]
APP = ARREL / 'android/app/src/main'
JAVA = APP / 'java/io/github/martiroca99/neuenxifres'


def llegeix(path):
    return path.read_text(encoding='utf-8')


def prova():
    llocs = json.loads(llegeix(ARREL / 'dades/llocs.json'))
    giny = json.loads(llegeix(APP / 'res/raw/giny_llocs.json'))
    for grup in ('cims', 'estacions'):
        esperat = {k: {c: v[c] for c in ('nom', 'alt', 'zona') if c in v} for k, v in llocs[grup].items()}
        assert giny[grup] == esperat, 'Actualitza el catàleg amb python3 android/eines/llocs_giny.py'
    print('Catàleg correcte:', len(giny['cims']), 'cims i', len(giny['estacions']), 'estacions')

    # Mateix nombre de dies a les tres funcions. -1 representa la visibilitat desconeguda d’Android.
    zones = json.loads(llegeix(ARREL / 'dades/avui.json'))['zones']
    casos = [(2, z.get('visible') if z.get('visible') is not None else -1) for z in zones.values()]
    casos += [(dies, vis) for dies in (5, 6, 10, 11) for vis in (49, 50, 69, 70, -1)]
    codi = llegeix(JAVA / 'GinyDades.java')
    regla = re.search(r'static int nivellConfianca\(.*?\n    }', codi, re.S).group()
    with tempfile.TemporaryDirectory() as tmp:
        prova_java = Path(tmp) / 'ProvaGiny.java'
        prova_java.write_text('class ProvaGiny {\n' + regla + """
        public static void main(String[] args) {
            for (String cas : args) {
                String[] x = cas.split(",");
                int n = nivellConfianca(Integer.parseInt(x[0]), Integer.parseInt(x[1]));
                System.out.println(new String[]{"alta", "mitjana", "baixa"}[n]);
            }
        }
        }""", encoding='utf-8')
        android = subprocess.check_output(['java', str(prova_java)] + [f'{d},{v}' for d, v in casos], text=True).splitlines()

    comu = llegeix(ARREL / 'comu.js')
    web = re.search(r'window\.CONFIANCA = .*?;', comu).group()
    web += re.search(r'window\.confianca = function .*?\n};', comu, re.S).group()
    incrustat = re.search(r'function conf\(d, vis\).*?\n  }', llegeix(ARREL / 'widget.html'), re.S).group()
    codi_js = """
    const window={diesDes:d=>d}, document={createElement:()=>({})};
    const diesDes=d=>d, fw=()=>'', T={conf:{}};
    """ + web + incrustat + """
    for (let [d,v] of JSON.parse(process.argv[1])) {
        if (v === -1) v = null;
        const nivell = window.confianca(d,v,true).nivell;
        if (!conf(d,v).includes('conf ' + nivell + '"')) throw Error('Discrepància entre el web i el giny web');
        console.log(nivell);
    }"""
    nivells = subprocess.check_output(['node', '-e', codi_js, json.dumps(casos)], text=True).splitlines()
    assert len(android) == len(nivells) == len(casos)
    for cas, giny_android, web in zip(casos, android, nivells):
        assert giny_android == web, (cas, giny_android, web)
    print('Confiança coherent a les tres versions:', len(casos), 'casos')


if __name__ == '__main__':
    prova()
