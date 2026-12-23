// Render docs/assets/*.svg to 2x PNG for the README.
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

let pw;
for (const name of [
  process.env.PW_CORE,
  'playwright-core',
  'D:/AAAAAA/Agent/身体运行台-1214-R3/node_modules/playwright-core',
].filter(Boolean)) {
  try { pw = require(name); break; } catch { /* keep looking */ }
}
if (!pw) {
  console.error('playwright-core not found; set PW_CORE to your playwright-core path');
  process.exit(1);
}

(async () => {
  const dir = path.resolve(__dirname, '..', 'docs', 'assets');
  const b = await pw.chromium.launch({ channel: 'chrome', headless: true });
  try {
    const p = await b.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 });
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.svg')).sort()) {
      await p.goto(pathToFileURL(path.join(dir, f)).href);
      await p.evaluate(async () => { await document.fonts.ready; });
      const overflow = await p.evaluate(() => {
        const out = [];
        for (const t of [...document.querySelectorAll('text')]) {
          const r = t.getBBox();
          if (r.x < 0 || r.y < 0 || r.x + r.width > 1600 || r.y + r.height > 900) out.push(t.textContent);
        }
        return out;
      });
      await p.screenshot({ path: path.join(dir, f.replace('.svg', '.png')) });
      console.log(f, overflow.length ? 'OVERFLOW: ' + JSON.stringify(overflow) : 'ok');
    }
  } finally {
    await b.close();
  }
})();
