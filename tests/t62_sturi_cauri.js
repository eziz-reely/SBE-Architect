// Stūros caurejošās sienas pēc izvēles (projekts.karkass_iest.sturi_cauri): lauks redaktorā un karkasa paneļu garumi
const T = require('./lib'); const path = require('path'); const fs = require('fs'), os = require('os'); const { execFileSync } = require('child_process');
(async () => {
  const src = path.join(T.ROOT, 'MĀJAS', '100m2', 'MM-100-01', 'model.json');
  let M;
  const html = T.build(src, m => {
    m.W = m.D = 4000; m.poly = [[0, 0], [4000, 0], [4000, 4000], [0, 4000]]; m.rooms = [{ n: 'Telpa', r: [[283.5, 283.5, 3433, 3433]] }];
    m.windows = []; m.doors = []; m.furniture = []; m.gableWins = []; m.loft = null; m.freeWalls = []; delete m.kontura; delete m.recess; M = m;
  });
  const { browser, page, errs } = await T.open(html);
  T.ok(await page.evaluate(() => !!document.querySelector('[data-lab="Stūros cauri iet"]')), 'redaktorā ir lauks "Stūros cauri iet"');
  await browser.close();
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sbe-')), 'm.json'); fs.writeFileSync(f, JSON.stringify(M));
  const out = execFileSync(process.platform === 'win32' ? 'python' : 'python3', ['-c', `
import json,sys,karkass
for v in ('zd','ar'):
    m=json.load(open(sys.argv[1],encoding='utf-8')); m.setdefault('projekts',{})['karkass_iest']={'sturi_cauri':v}
    L={p.side:p.L for p in karkass.generate(m)['paneli'] if p.kind=='arsiena'}
    print(json.dumps(L))`, f], { cwd: path.join(T.ROOT, 'bot') }).toString().trim().split('\n').map(JSON.parse);
  const [zd, ar] = out;
  T.ok(zd.north > zd.east && zd.south > zd.west, 'zd: ziemeļu un dienvidu paneļi garāki (cauri)', zd);
  T.ok(ar.east > ar.north && ar.west > ar.south, 'ar: austrumu un rietumu paneļi garāki (cauri)', ar);
  T.done(errs);
})();
