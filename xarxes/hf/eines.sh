# source xarxes/hf/eines.sh: el navegador (CHROME) i HyperFrames
bash .github/scripts/navegador.sh
CHROME=$(python -c "from playwright.sync_api import sync_playwright as s
with s() as p: print(p.chromium.executable_path)")
export CHROME
(cd xarxes/hf && PUPPETEER_SKIP_DOWNLOAD=1 npm ci --no-audit --no-fund)
