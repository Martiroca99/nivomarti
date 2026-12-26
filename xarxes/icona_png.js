// PNG del logo a partir de img/app/*.svg (xarxes/icona.py): web, app d'Android i logos de premsa. Ús: node xarxes/icona_png.js
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ARREL = path.join(__dirname, '..');
const FETES = [
  // [svg, png, mida del llenç, fons transparent]
  ['icona.svg', 'img/app/icona-512.png', 512, true], ['icona.svg', 'img/app/icona-192.png', 192, true],
  ['icona-mascara.svg', 'img/app/icona-mascara-512.png', 512, false], ['icona-mascara.svg', 'img/app/icona-mascara-192.png', 192, false],
  ['icona-mascara.svg', 'img/app/apple-touch-icon.png', 180, false], ['icona.svg', 'img/app/favicon-32.png', 32, true],
  ['insignia.svg', 'img/app/insignia-96.png', 96, true], ['icona.svg', 'android/store_icon.png', 512, true]
];
const RES = 'android/app/src/main/res/';
[['mdpi', 1], ['hdpi', 1.5], ['xhdpi', 2], ['xxhdpi', 3], ['xxxhdpi', 4]].forEach(([d, k]) => {
  FETES.push(['icona.svg', `${RES}mipmap-${d}/ic_launcher.png`, 48 * k, true],
    ['icona-mascara.svg', `${RES}mipmap-${d}/ic_maskable.png`, Math.round(82 * k), false],
    ['insignia.svg', `${RES}drawable-${d}/ic_notification_icon.png`, 24 * k, true],
    ['icona.svg', `${RES}drawable-${d}/splash.png`, 300 * k, true]);
  [0, 1, 2].forEach((n) => FETES.push(['icona.svg', `${RES}drawable-${d}/shortcut_${n}.png`, 48 * k, true]));
});
const uri = (svg) => 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(ARREL, 'img/app', svg)).toString('base64');

(async () => {
  const b = await chromium.launch();
  const foto = async (w, h, cos, desti, transp) => {
    const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    await p.setContent(`<html><body style="margin:0;background:transparent;overflow:hidden">${cos}</body></html>`);
    await p.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth));
    await p.screenshot({ path: path.join(ARREL, desti), omitBackground: transp, clip: { x: 0, y: 0, width: w, height: h } });
    await p.close();
  };
  for (const [svg, png, mida, transp] of FETES) {
    await foto(mida, mida, `<img style="display:block;width:${mida}px;height:${mida}px" src="${uri(svg)}">`, png, transp);
  }
  // Logos de premsa: només canvia la icona (quadrat de 280 px a l'esquerra); el nom és el mateix PNG
  for (const l of ['logo-clar', 'logo-fosc']) {
    const f = `img/premsa/${l}.png`, vell = 'data:image/png;base64,' + fs.readFileSync(path.join(ARREL, f)).toString('base64');
    await foto(1724, 400, `<img style="position:absolute;left:0;top:0;clip-path:inset(0 0 0 380px)" src="${vell}">
      <img style="position:absolute;left:60px;top:60px;width:280px;height:280px" src="${uri('icona.svg')}">`, f, true);
  }
  await b.close();
  console.log(FETES.length + 2, 'PNG fets');
})();
