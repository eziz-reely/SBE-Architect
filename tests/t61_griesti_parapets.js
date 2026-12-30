// Griestu augstuma lauks redzams arī bez griestiem; 0 = starpsienas līdz parapeta jumta apakšai (3D un karkass), ar vērtību: līdz griestiem
const T = require('./lib'); const path = require('path'); const fs = require('fs'), os = require('os'); const { execFileSync } = require('child_process');
(async () => {
  let M;
  const html = T.build(path.join(T.ROOT, 'MĀJAS', '100m2', 'MM-100-01', 'model.json'), m => {
    m.loft = null; m.gableWins = []; m.ceiling = 0;
    m.jumts = { forma: 'parapets', krit: 'north', h_zema: 2400, h_augsta: 3000, dz: 300, ov: 0, pitch: 2 }; M = m;
  });
  const { browser, page, errs } = await T.open(html);
  const has = await page.evaluate(() => !!document.querySelector('[data-lab="Griestu augstums, mm"]'));
  T.ok(has, 'griestu augstuma lauks redzams, ja griestu nav');
  await browser.close();
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sbe-')), 'm.json'); fs.writeFileSync(f, JSON.stringify(M));
  const out = execFileSync(process.platform === 'win32' ? 'python' : 'python3', ['-c',
    'import json,sys,karkass\nr=karkass.generate(json.load(open(sys.argv[1],encoding="utf-8")))\nprint("OK")', f], { cwd: path.join(T.ROOT, 'bot') }).toString();
  T.ok(/OK/.test(out), 'karkass ar starpsienām līdz jumtam');
  T.done(errs);
})();
