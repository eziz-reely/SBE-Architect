// Griezuma atzīmes un mēri ir rediģējami ar klikšķi: griesti, dzega/parapets, cokols
const T = require('./lib');
(async () => {
  const html = T.build(require('path').join(T.ROOT, 'MĀJAS', '100m2', 'MM-100-01', 'model.json'), m => { m.projekts.pamati = 'stabveida'; });
  const { browser, page, errs } = await T.open(html, { width: 1600, height: 950 });
  await page.evaluate(() => document.querySelector('#topMode button[data-m="ar"]').click()); await T.ready(page);
  await page.waitForTimeout(500);
  const find = async (k, seg) => {
    const fr = await T.live(page);
    for (const el of await fr.$$(`[data-sech="${k}"]`)) { const isSeg = await el.evaluate(e => e.dataset.base != null); if (isSeg === seg) return el; }
    return null;
  };
  const edit = async (k, seg, v) => {
    const el = await find(k, seg); T.ok(el, `griezumā ir klikšķināms ${k} ${seg ? 'mērs' : 'atzīme'}`); if (!el) return;
    await el.scrollIntoViewIfNeeded(); await (await el.$('text') || el).click({ force: true }); await page.waitForTimeout(150);
    await page.keyboard.type(String(v)); await page.keyboard.press('Enter'); await T.ready(page);
  };
  await edit('ceil', true, 2400);
  T.ok((await T.model(page)).ceiling === 2400, 'mērs maina griestu augstumu', (await T.model(page)).ceiling);
  await edit('eave', false, 2900);
  T.ok(Math.abs((await T.model(page)).jumts.eave - 2900) <= 2, 'atzīme maina dzegas augstumu', (await T.model(page)).jumts.eave);
  const h0 = (await T.model(page)).ievade.augstums_0;
  const k = await find('kore', false), kz = await k.evaluate(e => +e.dataset.z);
  await edit('kore', false, kz + 200);
  T.ok(Math.abs((await T.model(page)).ievade.augstums_0 - h0 - 200) <= 2, 'atzīme maina kores augstumu');
  await edit('pl', false, '-0,7');
  T.ok(Math.abs(((await T.model(page)).projekts.pamatu_augstums || 600) - 700) <= 1, 'atzīme maina cokola augstumu', (await T.model(page)).projekts.pamatu_augstums);
  await browser.close(); T.done(errs);
})();
