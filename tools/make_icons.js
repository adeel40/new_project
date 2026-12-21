// Renders tools/icon.html with headless Chromium and writes all Android launcher icons + the Play Store icon.
// Usage: CHROME=/path/to/chrome node tools/make_icons.js   (needs the playwright-core package)
const path = require('path');
const fs = require('fs');
const { chromium } = require(process.env.PW_MODULE || 'playwright-core');

const ROOT = path.join(__dirname, '..');
const RES = path.join(ROOT, 'android/app/src/main/res');
const DENS = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-gl=angle', '--use-angle=swiftshader', '--no-sandbox'] });
  const page = await browser.newPage();
  await page.goto('file://' + path.join(__dirname, 'icon.html'));
  await page.waitForFunction('window.ready === true');
  const layers = await page.evaluate(() => ({ fgSafe: renderLayer('fg', 0.92), fgFull: renderLayer('fg', 1.18), bg: renderBg() }));

  // Compose / resize inside the page with canvas 2D.
  const out = await page.evaluate(async ({ layers, dens }) => {
    const load = src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = src; });
    const [fgSafe, fgFull, bg] = await Promise.all([load(layers.fgSafe), load(layers.fgFull), load(layers.bg)]);
    const draw = (size, parts, mask) => {
      const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d');
      g.imageSmoothingQuality = 'high';
      if (mask === 'round') { g.beginPath(); g.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2); g.clip(); }
      if (mask === 'squircle') { const r = size * 0.22; g.beginPath(); g.roundRect(0, 0, size, size, r); g.clip(); }
      parts.forEach(p => g.drawImage(p, 0, 0, size, size));
      return c.toDataURL('image/png');
    };
    const res = {};
    for (const [d, k] of Object.entries(dens)) {
      res[`mipmap-${d}/ic_launcher.png`] = draw(48 * k, [bg, fgFull], 'squircle');
      res[`mipmap-${d}/ic_launcher_round.png`] = draw(48 * k, [bg, fgFull], 'round');
      res[`mipmap-${d}/ic_launcher_foreground.png`] = draw(108 * k, [fgSafe]);
      res[`mipmap-${d}/ic_launcher_background.png`] = draw(108 * k, [bg]);
    }
    res['playstore'] = draw(512, [bg, fgFull]);
    res['preview'] = draw(1024, [bg, fgFull], 'squircle');
    return res;
  }, { layers, dens: DENS });

  for (const [rel, url] of Object.entries(out)) {
    const buf = Buffer.from(url.split(',')[1], 'base64');
    const file = rel === 'playstore' ? path.join(ROOT, 'store/play_store_icon_512.png')
      : rel === 'preview' ? path.join(ROOT, 'store/icon_preview_1024.png') : path.join(RES, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, buf);
  }
  await browser.close();
  console.log('icons written:', Object.keys(out).length);
})();
