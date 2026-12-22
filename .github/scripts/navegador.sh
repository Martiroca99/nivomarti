#!/usr/bin/env bash
# Instal·la Playwright i Chromium. La imatge d'Ubuntu de GitHub ja porta les biblioteques que calen: només es demanen a apt
# (que de vegades respon 403 o es penja) si el navegador no arrenca. Cada baixada té un límit de temps i es repeteix.
pip install -q playwright==1.66.1   # versió fixada: una de nova no ha de poder aturar la publicació
pip install -q -c requirements.txt pillow   # prova_estats.py: les imatges de núvols i scripts/llocs.py
for i in 1 2 3; do timeout 120 python -m playwright install chromium && break; sleep 10; done
arrenca() { python -c "from playwright.sync_api import sync_playwright as s
with s() as p: p.chromium.launch().close()"; }
arrenca || { timeout 240 python -m playwright install-deps chromium; arrenca; }
