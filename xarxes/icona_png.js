// PNG de la icona de l'app a partir de img/app/icona*.svg (xarxes/icona.py). Ús: node xarxes/icona_png.js
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const app = path.join(__dirname, '..', 'img', 'app');
const FETES = [['icona.svg', 'icona-512.png', 512, true], ['icona.svg', 'icona-192.png', 192, true],
  ['icona-mascara.svg', 'icona-mascara-512.png', 512, false], ['icona-mascara.svg', 'icona-mascara-192.png', 192, false],
  ['icona-mascara.svg', 'apple-touch-icon.png', 180, false], ['icona.svg', 'favicon-32.png', 32, true]];
(async () => {
  const b = await chromium.launch();
  for (const [svg, png, mida, transp] of FETES) {
    const p = await b.newPage({ viewport: { width: mida, height: mida }, deviceScaleFactor: 1 });
    const s = fs.readFileSync(path.join(app, svg), 'utf8').replace('width="512" height="512"', `width="${mida}" height="${mida}"`);
    await p.setContent(`<html><body style="margin:0;background:transparent">${s}</body></html>`);
    await p.screenshot({ path: path.join(app, png), omitBackground: transp, clip: { x: 0, y: 0, width: mida, height: mida } });
    await p.close();
  }
  await b.close();
  console.log('icones PNG fetes');
})();
