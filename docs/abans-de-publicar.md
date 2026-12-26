# Què s'ha de mirar abans de publicar un canvi

Llista curta, feta després dels errors del 23 de desembre de 2026. Les proves automàtiques aturen la publicació si torna a passar
cap dels de la taula, però no veuen els errors nous: per això hi ha la llista.

## Sempre

1. **Un canvi a la vegada.** El següent no entra a `main` fins que l'anterior s'ha mirat al web publicat (laneuenxifres.cat).
2. **Mirar-ho com ho fa servir la gent.** Al mòbil (360 i 412 px, i de costat) i a l'ordinador (de 768 a 1.920 px), en català, castellà i anglès,
   baixant la pàgina sencera. Mirar les captures, no només si hi ha errors.
3. **Amb la versió d'ahir a la memòria.** Obrir el web d'abans, publicar i tornar-hi: s'ha de veure el canvi.
4. **Cada error trobat, una prova.** Es torna a posar l'error i es comprova que la prova falla. Si no falla, no serveix.

## Segons què es toca

| Si canvia… | també s'ha de mirar |
|---|---|
| **un mapa** o un botó del mapa | arrossegar-lo amb el dit cap als quatre costats, a la pàgina i a pantalla completa, amb cada capa oberta; i sense la foto de fons |
| **un límit, una màscara o una regió** | totes les capes que en surten: mapa d'ara, setmanes, «On falta la neu», relleu del gruix, 3D, porteig i històries de les rutes |
| **una imatge amb la mateixa adreça** | que l'adreça canviï (`?v=`); si no, els mòbils ensenyen la vella |
| **un càlcul o una xifra** | tornar-la a calcular a part, i que surti igual a la portada, les fitxes, la crònica, el giny i els tres idiomes |
| **un text sobre «la més…» o «l'última…»** | un dia amb una zona tapada pels núvols i un dia sense imatge nova |
| **una font externa** | la pàgina amb la font caiguda, buida i lenta: ha de dir que hi falta, i mai semblar una dada |
| **un robot o una prova** | que passi amb una altra data i amb la imatge següent |

## Els errors del 23 de desembre i la prova que els atura

| Error | Prova |
|---|---|
| Límits de l'Aragó, França i Andorra amb forats i ratlles dobles | `prova_limits.py` |
| Neu, setmanes i relleu calculats amb els límits vells, o amb la mateixa adreça | `prova_capes_regions.py` |
| El mapa del mòbil no es podia moure cap a l'Aragó i França | `prova_mapa_gran.py` («moure») |
| Botons que tapaven el mapa | `prova_mapa_gran.py` |
| Text sense justificar | `prova_justificat.js` (des de la PR 697 també atura la publicació, amb `fum.yml`) |
| Imatges velles al mòbil | `prova_cau_ahir.py` (també un servidor de GitHub endarrerit i una versió nova de `sw.js` amb la pàgina oberta) |
| «No s'han pogut carregar les dades d'avui» a la portada, just després d'una publicació | `prova_cau_ahir.py` (`comu.js` arriba l'últim) |
| Porteig massa llarg i històries massa curtes a la ratlla de França | `prova_ratlla.py` |
| Sense la foto de l'ICGC, tot Catalunya semblava nevat | `prova_estats.py` |
| «La zona més nevada», amb una altra zona tapada pels núvols | `prova_estats.py` |
| La neu ballava i feia pampallugues en fer zoom al mapa (26 de desembre) | `prova_zoom_neu.py` |
| En canviar de pestanya al mòbil, la pàgina es veia esborrada mig segon i el contingut feia un salt (26 de desembre) | `prova_canvi_pagina.py` |
| «A la muntanya» baixava dues capes de neu, la portada les pintava sis vegades més grans del que es veu i Clima saltava en arribar les dades (26 de desembre) | `prova_carrega_neta.py` |

Totes són a `.github/scripts/` i corren abans de cada publicació ([publicacio.md](publicacio.md)).
