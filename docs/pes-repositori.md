# El pes del repositori

Tot el que entra a Git s'hi queda per sempre: esborrar un fitxer no allibera espai. El 23 de desembre del 2026 el
repositori feia 880 MB i el web publicat, 368 MB.

| Límit de GitHub | Valor |
|---|---|
| [Web publicat](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) | 1 GB, no es pot passar |
| [Repositori d'un web](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) | 1 GB, recomanat |
| [Repositori](https://docs.github.com/en/repositories/creating-and-managing-repositories/repository-limits) | 10 GB |

## La comprovació

`.github/scripts/pes_repositori.py` mira cada proposta de canvi (`versions.yml`) i l'atura si afegeix més de 8 MB en total,
un fitxer de més de 3 MB o un vídeo, un comprimit o un programa de més d'1 MB. Compta tots els commits de la branca. Els
robots que desen les dades de cada dia no hi passen.

Si s'atura:

- **Vídeos, comprimits i programes**: a un release, com `video-setmanal` i `app-android`.
- **Captures per revisar un canvi**: mai en una branca. Van als fitxers del projecte o com a artefacte de l'execució.
- **Fotos del web**: WebP, i a la mida en què es veuen. Generar-les un sol cop, quan ja són definitives: cada versió compta sencera.
- **El fitxer gros ja és en un commit de la branca**: cal refer la branca sense aquell commit; esborrar-lo després no serveix.
- **El pes és volgut**: una línia `Pes-acceptat: <motiu>` al missatge d'un commit.
- **Moltes pàgines generades de nou diverses vegades** (també cada cop que es posa la branca al dia amb `fusiona.py`): les versions intermèdies compten, però en fusionar-ho en un sol commit no
  entren a `main`. El pes de debò, abans d'acceptar-lo:
  `C=$(git commit-tree HEAD^{tree} -p origin/main -m x); printf '%s\n^%s\n' $C origin/main | git pack-objects --revs --thin --stdout -q | wc -c`.

## Què no es publica

`_config.yml` deixa fora del web les carpetes que cap pàgina no baixa. Continuen al repositori i els robots les fan servir igual.
Abans d'afegir-n'hi una, cal comprovar que cap pàgina ni servei no en baixa res des de laneuenxifres.cat.

## El que creix amb cada imatge

La foto del satèl·lit dels mapes (`img/foto-dia/`, `scripts/foto_dia.py`) fa 3,7 MB. Quan una zona té una imatge nova, només
canvien les rajoles que la toquen. No s'ha de refer a mà si cap imatge no ha canviat.

La neu reduïda que els mapes pinten de lluny (`mapa_neu_capa_lluny.webp`, `lluny()` a `scripts/neu_blanca.py`) fa entre 12 i 55 kB
per regió, i se'n fa una de nova cada cop que canvia la capa de neu. Les franges (`_lluny_0.webp`…) són la mateixa imatge tallada, i
pesen el mateix en total; la blava (`_lluny_blau.webp`) només es fa al Pirineu català i en fa uns 50.
