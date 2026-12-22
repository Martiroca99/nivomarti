#!/usr/bin/env bash
# Instal·la Playwright i Chromium. Un repositori d'apt del runner de vegades respon 403: es torna a provar i, si cal,
# s'instal·la el navegador sense les dependències del sistema (la imatge d'Ubuntu ja en porta la majoria).
pip install -q playwright==1.66.1   # versió fixada: una de nova no ha de poder aturar la publicació
python -m playwright install --with-deps chromium || { sleep 30; python -m playwright install --with-deps chromium; } || python -m playwright install chromium
