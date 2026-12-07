// Interaktīvs elektrības plāna redaktors: pievienot punktu, saglabāt modelī, pārrēķināt grupas un eksportēt
const T = require('./lib'); const path = require('path');
(async () => {
  const html = T.build(path.join(T.ROOT, 'MĀJAS', '100m2', 'MM-100-01', 'model.json'));
  const { browser, page, errs } = await T.open(html);
  const n0 = await page.evaluate(() => window.MM_PROD.elecPtsOf(window.MMAPI.model()).length);
  await page.evaluate(() => window.MM_PROD.openElec());
  await page.waitForTimeout(200);
  T.ok(await page.locator('#elecEd').isVisible(), 'elektrības plāna redaktors atveras');
  // pievieno jaunu kontaktligzdu
  await page.click('#elTools button[data-et=socket]');
  const bb = await page.locator('#elWrap svg').boundingBox();
  await page.mouse.click(bb.x + bb.width * 0.45, bb.y + bb.height * 0.45);
  await page.waitForTimeout(150);
  await page.click('#elSave');
  await T.ready(page);
  const m = await T.model(page);
  T.ok(Array.isArray(m.projekts.elektriba) && m.projekts.elektriba.length === n0 + 1, 'pievienotā ligzda saglabāta projekts.elektriba', m.projekts.elektriba && m.projekts.elektriba.length);
  const files = await page.evaluate(() => window.MM_PROD.build({ elektr: true }));
  T.ok(files.length === 1 && /pielāgots izkārtojums/.test(files[0][1]), 'ražošanas eksports izmanto pielāgoto elektrības plānu');
  await browser.close(); T.done(errs);
})();
