// Les frases de sobre dels gràfics de la portada (grafics-diu.js): cada cas, en els tres idiomes, i les xifres que han de quadrar entre elles.
// Ús: node .github/scripts/prova_grafics_diu.js
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const ARREL = path.join(__dirname, '..', '..');
require(path.join(ARREL, 'grafics-diu.js'));
const F = globalThis.diuGrafic.frase, net = (t) => t.replace(/\u00a0/g, ' ');
const n = (x) => Math.round(x).toLocaleString('de-DE');
const d = (que, o, l) => net(F(que, o, l || 'ca', n));
let fets = 0;
const es = (a, b) => { assert.strictEqual(a, b); fets++; };

const sup = { enCurs: true, data: '2026-12-15', km: 531.7, ant: { data: '2026-12-07', km: 765.9 }, max: { data: '2026-11-27', km: 1658 } };
es(d('sup', sup), 'El 15 de desembre hi havia *532 km²* de neu, *234 km² menys* que el 7 de desembre. El màxim de la temporada, fins ara: 1.658 km², el 27 de novembre.');
es(d('sup', sup, 'es'), 'El 15 de diciembre había *532 km²* de nieve, *234 km² menos* que el 7 de diciembre. El máximo de la temporada, hasta ahora: 1.658 km², el 27 de noviembre.');
es(d('sup', sup, 'en'), 'On 15 December there were *532 km²* of snow, *234 km² less* than on 7 December. Season maximum so far: 1.658 km², on 27 November.');
es(d('sup', { enCurs: true, data: '2027-01-11', km: 60, ant: { data: '2027-01-01', km: 60.2 }, max: { data: '2027-01-11', km: 60 } }),
  "L'11 de gener hi havia *60 km²* de neu, gairebé la mateixa que l'1 de gener. És el màxim de la temporada fins ara.");
es(d('sup', { enCurs: true, data: '2026-11-01', km: 0, ant: null, max: { data: '2026-11-01', km: 0 } }), "L'1 de novembre *no hi havia neu*.");
es(d('sup', { enCurs: false, temp: '2023-24', data: '2024-05-09', km: 740, max: { data: '2024-03-05', km: 2079 } }), 'Temporada 2023-24: el màxim va ser de *2.079 km²*, el 5 de març de 2024.');
es(d('sup', { enCurs: true, data: '2026-11-08', km: 0, ant: { data: '2026-11-01', km: 0 }, max: { data: '2026-11-01', km: 0 } }).split('.')[0], "El 8 de novembre *no hi havia neu*, ni tampoc l'1 de novembre");
es(d('comp', { nom: '', a: { data: '2026-11-01', km: 0 }, b: { data: '2026-11-08', km: 0 } }), "L'1 de novembre no hi havia neu, ni tampoc el 8 de novembre.");
es(d('comp', { nom: '', a: { data: '2026-11-01', km: 0 }, b: { data: '2026-11-08', km: 0 } }, 'en'), 'On 1 November there was no snow, nor on 8 November.');
es(d('sup', { enCurs: true, data: '2026-11-08', km: 0.4, ant: null, max: { data: '2026-11-08', km: 0.4 } }, 'en'), 'On 8 November there was *less than 1 km²* of snow. This is the season maximum so far.');
es(d('perfil', { data: '2027-02-08', max: { pct: 100, a: 2000, b: 2100 }, inici: 1000, meitat: 1500 }), "El 8 de febrer hi havia neu *des dels 1.000 m*, l'altitud més baixa que s'analitza, i, a partir dels *1.500 m*, cobria més de la meitat del terreny.");
// Qui resti les dues xifres escrites ha de trobar la diferència escrita (46,6 − 8,2 són 38,4, però 47 − 8 són 39)
es(d('comp', { nom: 'Prepirineu', a: { data: '2026-12-07', km: 46.6 }, b: { data: '2026-12-15', km: 8.2 } }), 'Prepirineu. El 7 de desembre hi havia 47 km² de neu; el 15 de desembre, 8 km²: *39 km² menys*.');
es(d('comp', { nom: '', any: true, a: { data: '2023-12-10', km: 900 }, b: { data: '2026-12-15', km: 532 } }, 'en'), 'On 10 December 2023 there were 900 km² of snow; on 15 December 2026, 532 km²: *368 km² less*.');
es(d('comp', { nom: '', a: { data: '2026-12-07', km: 11 }, b: { data: '2026-12-15', km: 0.56 } }), "El 7 de desembre hi havia 11 km² de neu; el 15 de desembre, menys d'1 km²: *10 km² menys*.");
// Un mapa setmanal porta observacions de 14 dies: la frase no diu «aquell dia hi havia» (deia 520 km² el 6 de desembre i, al costat, 766 el 7)
var set = { nom: '', a: { data: '2026-12-06', km: 520, setm: true }, b: { data: '2026-12-24', km: 1010, setm: true } };
es(d('comp', set), 'Al mapa setmanal del 6 de desembre hi ha 520 km² de neu; al del 24 de desembre, 1.010 km²: *490 km² més*.');
set.b.setm = false;   // el dia de l'última imatge no és cap mapa setmanal (dades/timelapse/index.json, «ara»)
es(d('comp', set), 'Al mapa setmanal del 6 de desembre hi ha 520 km² de neu; a la imatge del 24 de desembre, 1.010 km²: *490 km² més*.');
es(d('comp', set, 'es'), 'En el mapa semanal del 6 de diciembre hay 520 km² de nieve; en la imagen del 24 de diciembre, 1.010 km²: *490 km² más*.');
es(d('comp', set, 'en'), 'The weekly map of 6 December shows 520 km² of snow; the image of 24 December, 1.010 km²: *490 km² more*.');
set.b.setm = true;
es(d('comp', set, 'es'), 'En el mapa semanal del 6 de diciembre hay 520 km² de nieve; en el del 24 de diciembre, 1.010 km²: *490 km² más*.');
es(d('comp', set, 'en'), 'The weekly map of 6 December shows 520 km² of snow; the one of 24 December, 1.010 km²: *490 km² more*.');
es(d('comp', { nom: '', a: { data: '2026-11-01', km: 3, setm: true }, b: { data: '2026-11-11', km: 0, setm: true } }), "Al mapa setmanal de l'1 de novembre hi ha 3 km² de neu; al de l'11 de novembre, 0 km²: *3 km² menys*.");
// La xifra més nova d'una zona de l'est va a la mateixa frase que la comparació
es(d('comp', { nom: 'Ter - Freser', a: { data: '2026-12-07', km: 11 }, b: { data: '2026-12-15', km: 2 }, nova: { data: '2026-12-24', km: 130 } }), "Ter - Freser. El 7 de desembre hi havia 11 km² de neu; el 15 de desembre, 2 km²: *9 km² menys*. El 24 de desembre n'hi havia *130 km²*.");
// Una zona que gairebé no es veia: la xifra és una estimació, i ni es compara ni és cap rècord (Coserans, 24-12-2026: «És el màxim de la temporada» amb el 81 % tapat)
const cec = { enCurs: true, data: '2026-12-24', km: 677.3, cec: 80.9, ant: { data: '2026-12-15', km: 138 }, max: { data: '2026-12-24', km: 677.3 } };
es(d('sup', cec), 'El 24 de desembre no es veia el *81 %* de la zona: els *677 km²* de neu són una estimació i no es comparen amb els altres dies.');
es(d('cota', { enCurs: true, data: '2026-12-24', cota: 1500, cec: 80.9 }), 'El 24 de desembre no es veia el *81 %* de la zona: la cota de neu, *1.500 m*, és només la del terreny que es veia.');
es(d('cota', { enCurs: true, data: '2026-12-24', motiu: 'clapes', cec: 80.9 }), 'El 24 de desembre no es veia el *81 %* de la zona: amb el terreny que es veia no es pot dir cap cota de neu.');
const ult = { data: '2026-12-07', cota: 2300 };
es(d('cota', { enCurs: true, data: '2026-12-24', cota: 1950 }), 'El 24 de desembre, la neu cobria més de la meitat del terreny a partir dels *1.950 m*.');
es(d('cota', { enCurs: true, data: '2026-12-15', motiu: 'clapes', ultima: ult }), "El 15 de desembre *no hi havia cota de neu*: la neu només cobria la meitat del terreny en algunes altituds. L'última que es va poder mesurar: 2.300 m, el 7 de desembre.");
// Amb la meitat del terreny nevada només dalt de tot, la frase no pot negar el que diu la del perfil («a partir dels 2.900 m, cobria més de la meitat»)
const clapes = { enCurs: true, data: '2026-12-15', motiu: 'clapes', fins: 2900, ultima: ult };
es(d('cota', clapes), "El 15 de desembre *no hi havia una cota de neu clara*: la neu no cobria més de la meitat del terreny fins als 2.900 m. L'última que es va poder mesurar: 2.300 m, el 7 de desembre.");
for (const l of ['es', 'en']) { const t = d('cota', clapes, l); assert(t.includes('2.900 m') && t.includes('2.300 m') && t !== d('cota', Object.assign({}, clapes, { fins: null }), l), t); fets++; }
es(d('cota', { enCurs: true, data: '2026-11-08', motiu: 'gairebe' }), 'El 8 de novembre *no hi havia cota de neu*: gairebé no hi havia neu.');
es(d('cota', { enCurs: true, data: '2027-02-08', baix: true }), 'El 8 de febrer, la neu cobria més de la meitat del terreny *ja des dels 1.000 m*.');
es(d('cota', { enCurs: false, temp: '2024-25', min: { data: '2025-03-15', cota: 1200 } }, 'es'), 'Temporada 2024-25: la cota más baja estuvo hacia los *1.200 m*, el 15 de marzo de 2025.');
const mx = { pct: 81, a: 3000, b: 3100 };
es(d('perfil', { data: '2026-12-15', max: mx, inici: 2100, meitat: 2900, n: 1900, s: 2300 }), 'El 15 de desembre la neu començava cap als *2.100 m* i, a partir dels *2.900 m*, cobria més de la meitat del terreny. A les obagues (nord) començava a 1.900 m; a les solanes (sud), a 2.300 m.');
es(d('perfil', { data: '2026-12-15', max: mx, inici: 2100, meitat: 2100, n: 2000, s: 2100 }), 'El 15 de desembre la neu cobria més de la meitat del terreny a partir dels *2.100 m*.');
es(d('perfil', { data: '2024-05-09', any: true, max: mx, inici: null, meitat: 2600 }), 'El 9 de maig de 2024 només hi havia clapes de neu, excepte a partir dels *2.600 m*, on cobria més de la meitat del terreny.');
es(d('perfil', { data: '2026-05-31', any: true, max: { pct: 1, a: 2600, b: 2700 }, inici: null, meitat: null }), "El 31 de maig de 2026 només hi havia clapes de neu. On més n'hi havia era a 2.600–2.700 m: 1 % del terreny.");
es(d('perfil', { data: '2026-11-08', max: { pct: 0, a: 1000, b: 1100 }, inici: null, meitat: null }), 'El 8 de novembre *no es veia neu* a cap altitud.');
es(d('perfil', { data: '2027-02-08', max: { pct: 100, a: 2000, b: 2100 }, inici: 1000, meitat: 1000 }), 'El 8 de febrer la neu cobria més de la meitat del terreny *a totes les altituds*.');
es(d('est', { data: '2026-12-15', est: 'Bonaigua', pct: 71, cm: 14 }), "El 15 de desembre, a l'altitud de l'estació Bonaigua, el satèl·lit veia neu al *71 %* del terreny i l'estació en mesurava *14 cm*.");
es(d('est', { data: '2026-05-31', any: true, est: 'Núria', pct: 0, cm: 0 }), "El 31 de maig de 2026, a l'altitud de l'estació Núria, el satèl·lit *no veia neu* i l'estació en mesurava *0 cm*.");
// Cap cas no deixa forats ni barreja idiomes
const casos = { sup: [sup, cec], cota: ['gairebe', 'mai', 'clapes'].map((m) => ({ enCurs: true, data: '2026-12-15', motiu: m, ultima: ult })).concat([clapes, { enCurs: true, data: '2026-12-24', cota: 1500, cec: 80.9 }, { enCurs: true, data: '2026-12-24', motiu: 'mai', cec: 80.9 }, { enCurs: true, data: '2026-12-15', baix: true }, { enCurs: false, temp: '2024-25', min: { data: '2025-03-15', baix: true } }]),
  perfil: [1000, 2100, null].flatMap((i) => [null, 1000, 2100, 2600].map((m) => ({ data: '2026-12-15', max: mx, inici: i, meitat: m, n: 1900, s: 2300 }))), est: [{ data: '2026-12-15', est: 'Boí', pct: 0, cm: 3 }, { data: '2026-12-15', est: 'Boí', pct: 46, cm: 9 }] };
for (const l of ['ca', 'es', 'en']) {
  for (const q in casos) { casos[q].forEach((o) => { const t = d(q, o, l); assert(!/undefined|null|NaN|  /.test(t) && t.split('*').length % 2 === 1 && /\.$/.test(t), t); if (l !== 'ca') { assert(!/ (neu|amb|dels|cobria|desembre)\b/.test(t), t); } fets++; }); }
}
// La raó «cap franja no arriba al 50 %» arriba tal com l'escriu actualitza_neu.py, amb l'espai normal: valorCota (index.html) l'ha de reconèixer.
// Amb l'espai dur que hi va posar la correcció d'unitats, 270 dies de zona sense cota desapareixien del gràfic
const motiu = /COTA_NO_ARRIBA = '([^']+)'/.exec(fs.readFileSync(path.join(ARREL, 'scripts', 'actualitza_neu.py'), 'utf8'))[1];
const cerca = /t\.indexOf\('>'\) === 0 \|\| t\.indexOf\('([^']+)'\) >= 0/.exec(fs.readFileSync(path.join(ARREL, 'index.html'), 'utf8'));
assert(cerca && motiu.includes(JSON.parse('"' + cerca[1] + '"')), 'index.html no reconeix «' + motiu + '»: el dia sense cota desapareix del gràfic'); fets++;
// A Andorra s'analitza des de 800 m: ni «1.000 m, l'altitud més baixa que s'analitza» ni «a totes les altituds» quan la neu comença als 1.000
globalThis.cotaBaixa = 800;
const neuA = (inici, meitat) => ({ data: '2026-12-24', max: { pct: 100, a: 2000, b: 2100 }, inici: inici, meitat: meitat });
es(d('perfil', neuA(800, 1500)), "El 24 de desembre hi havia neu *des dels 800 m*, l'altitud més baixa que s'analitza, i, a partir dels *1.500 m*, cobria més de la meitat del terreny.");
es(d('perfil', neuA(1000, 1500)), 'El 24 de desembre la neu començava cap als *1.000 m* i, a partir dels *1.500 m*, cobria més de la meitat del terreny.');
es(d('perfil', neuA(900, 1000), 'es'), 'El 24 de diciembre la nieve empezaba hacia los *900 m* y, a partir de los *1.000 m*, cubría más de la mitad del terreno.');
es(d('perfil', neuA(800, 800), 'en'), 'On 24 December snow covered more than half of the terrain *at every altitude*.');
for (const [l, t] of [['ca', '800 m o menys'], ['es', '800 m o menos'], ['en', '800 m or below']]) {
  assert(d('cota', { enCurs: false, temp: '2024-25', min: { data: '2025-03-15', baix: true } }, l).includes(t)); fets++;
}
delete globalThis.cotaBaixa;
console.log(fets + ' comprovacions, 0 errors');
