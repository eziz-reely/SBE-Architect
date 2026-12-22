// Četrslīpju jumts: lapa (plāns, fasādes) un 3D lieto to pašu formu; pārkare pa malām nozīmē divslīpju jumtu; L jumta fasādē nav tukšas joslas
const T = require('./lib'); const path = require('path');
const M = path.join(T.ROOT, 'MĀJAS', '100m2', 'MM-100-01', 'model.json');
const hip = page => T.live(page).then(f => f.evaluate(() => (window.AR.roof || {}).hip));
(async () => {
  const html = T.build(M, m => { m.jumts.forma = 'cetrslipju'; m.jumts.ov = 600; });
  const { browser, page, errs } = await T.open(html);
  T.ok(await hip(page) === 30, 'četrslīpju forma nonāk lapā', await hip(page));
  await page.evaluate(() => { const n = JSON.parse(JSON.stringify(MMAPI.model())); n.jumts.forma = 'divslipju'; MMAPI.commit(n); }); await T.ready(page);
  T.ok(await hip(page) === 0, 'pārslēdzot uz divslīpju, lapa seko', await hip(page));
  await page.evaluate(() => { const n = JSON.parse(JSON.stringify(MMAPI.model())); n.jumts.forma = 'cetrslipju'; n.projekts.ov_side = { west: 1000 }; MMAPI.commit(n); }); await T.ready(page);
  T.ok(await hip(page) === 0, 'forma ar pārkari pa malām paliek divslīpju', await hip(page));
  await page.evaluate(() => { const n = JSON.parse(JSON.stringify(MMAPI.model())); delete n.projekts.ov_side; n.W = 6000; n.D = 9000; n.poly = null; n.rooms = [{ n: 'A', en: 'A', r: [[283.5, 283.5, 5433, 8433]] }]; n.doors = []; n.windows = []; n.gableWins = []; n.furniture = []; MMAPI.commit(n); }); await T.ready(page);
  const h = await hip(page), g = await (await T.live(page)).evaluate(() => { const R = window.AR.roof, t = a => Math.tan(a * Math.PI / 180); return (9000 / 2 + R.ov) * t(R.pitch) / t(R.hip); });
  T.ok(h > 30 && g <= 3601, 'šaurai mājai gala slīpnes satiekas korē', [h, g]);
  await browser.close(); T.done(errs);
})();
