// Griezuma slāņi (Slāņi / Vienkāršs / Aizkrāsots), klikšķis uz elementa griezumā atver pīrāga redaktoru un ļauj labot slāņus.
const T = require('./lib');
const path = require('path');

(async () => {
  const mp = path.join(T.ROOT, 'MĀJAS', '100m2', 'MM-100-01', 'model.json');
  const html = T.build(mp);
  const { chromium } = (() => { try { return require('playwright'); } catch (_) { return require('/opt/node22/lib/node_modules/playwright'); } })();
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1600, height: 950 } });
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });

  await page.goto('file://' + html);
  await T.ready(page);

  // Pārslēdz uz AR režīmu un atver Griezumi lapu
  await page.evaluate(() => document.querySelector('#topMode button[data-m="ar"]').click());   // slēdzis ir aizvērtā panelī (kā t65)
  await T.ready(page);
  const arGriez = page.locator('#arParts button, #arParts .ar-item, #arParts li').filter({ hasText: /Griezum/i }).first();
  if (await arGriez.count()) {
    await arGriez.click();
    await T.ready(page);
  }

  let fr = await T.live(page);
  const layersStats = await fr.evaluate(() => {
    const sb = document.querySelector('g[data-block="sec-1"]');
    if (!sb) return null;
    const count = id => {
      const gs = [...sb.querySelectorAll('g[data-sec-el="' + id + '"]')];
      return {
        n: gs.length,
        rects: gs.reduce((a, g) => a + g.querySelectorAll('rect').length, 0),
        lines: gs.reduce((a, g) => a + g.querySelectorAll('line').length, 0),
        paths: gs.reduce((a, g) => a + g.querySelectorAll('path').length, 0),
      };
    };
    return { G1: count('G1'), S1: count('S1'), J1: count('J1'), S2: count('S2') };
  });
  T.ok(layersStats && layersStats.G1.rects > 3, 'G1 grīdai griezumā redzami slāņi', layersStats && layersStats.G1);
  T.ok(layersStats && layersStats.S1.rects > 5 && layersStats.S1.lines >= 2, 'S1 ārsienai redzami slāņi un membrānas', layersStats && layersStats.S1);
  T.ok(layersStats && layersStats.J1.rects > 5, 'J1 jumtam redzami slāņi', layersStats && layersStats.J1);

  // Klikšķis uz S1 griezumā atlasa elementu un atver pīrāga redaktoru
  const s1Box = await fr.locator('g[data-block="sec-1"] g[data-sec-el="S1"]').first().boundingBox();
  T.ok(s1Box && s1Box.width > 1, 'S1 elements atrodams griezumā', s1Box);
  await page.mouse.click(s1Box.x + s1Box.width / 2, s1Box.y + s1Box.height / 2);
  await page.waitForTimeout(300);

  const sel1 = await T.sel(page);
  T.ok(sel1 && sel1.k === 'secel' && sel1.id === 'S1' && sel1.li != null, 'klikšķis atlasa S1 pīrāgu un konkrēto slāni', sel1);
  const panel1 = await page.evaluate(() => {
    const det = document.querySelector('#mats details[data-sk="S1"]');
    const hi = det ? det.querySelector('tr.sec-hi') : null;
    return {
      open: !!(det && det.open),
      hasHi: !!hi,
      rows: det ? det.querySelectorAll('table tr').length : 0,
    };
  });
  T.ok(panel1.open && panel1.hasHi && panel1.rows >= 8, 'labajā pusē atveras S1 pīrāgs ar izceltu slāni', panel1);

  // Labo pirmā slāņa biezumu tieši labajā pusē -> saglabājas model.projekts.piragi_layers.S1
  const thInp = page.locator('#mats details[data-sk="S1"] table input.n').first();
  await thInp.fill('30');
  await thInp.dispatchEvent('change');
  await T.ready(page);
  const mEdit = await T.model(page);
  T.ok(mEdit.projekts && mEdit.projekts.piragi_layers && mEdit.projekts.piragi_layers.S1[0][1] === 30, 'slāņa biezuma labojums saglabājas modelī');

  // Pārslēdz uz "Aizkrāsots" -> pazūd slāņi un elementi ir vienlaidus aizkrāsoti
  await page.locator('button').filter({ hasText: /^Aizkrāsots$/ }).first().click();
  await T.ready(page);
  fr = await T.live(page);
  const fillStats = await fr.evaluate(() => {
    const sb = document.querySelector('g[data-block="sec-1"]');
    const g1 = sb.querySelector('g[data-sec-el="G1"]');
    const s1 = sb.querySelector('g[data-sec-el="S1"]');
    const j1 = sb.querySelector('g[data-sec-el="J1"]');
    return {
      g1Fill: g1.querySelector('rect').getAttribute('fill'),
      g1Rects: g1.querySelectorAll('rect').length,
      g1Paths: g1.querySelectorAll('path').length,
      s1Fill: s1.querySelector('rect').getAttribute('fill'),
      s1Rects: s1.querySelectorAll('rect').length,
      j1Fill: j1.querySelector(':scope > polygon').getAttribute('fill'),
      j1Paths: j1.querySelectorAll('path').length,
    };
  });
  T.ok(fillStats.g1Fill === '#2f3338' && fillStats.g1Paths === 0, 'G1 aizkrāsots bez slāņiem', fillStats);
  T.ok(fillStats.s1Fill === '#2f3338' && fillStats.s1Rects === 1, 'S1 aizkrāsots bez slāņiem', fillStats);
  T.ok(fillStats.j1Fill === '#2f3338' && fillStats.j1Paths === 0, 'J1 aizkrāsots bez slāņiem', fillStats);

  // Pārslēdz uz "Vienkāršs" -> bez detalizētiem slāņiem, tikai kontūra + vate
  await page.locator('button').filter({ hasText: /^Aizkrāsots$/ }).first().locator('xpath=..').locator('button').filter({ hasText: /^Vienkāršs$/ }).click();
  await T.ready(page);
  fr = await T.live(page);
  const simpleStats = await fr.evaluate(() => {
    const sb = document.querySelector('g[data-block="sec-1"]');
    const s1 = sb.querySelector('g[data-sec-el="S1"]');
    return { rects: s1.querySelectorAll('rect').length, paths: s1.querySelectorAll('path').length, lines: s1.querySelectorAll('line').length };
  });
  T.ok(simpleStats.rects <= 2 && simpleStats.paths === 1 && simpleStats.lines === 0, 'Vienkāršais režīms nerāda detalizētos slāņus', simpleStats);

  T.ok(errs.length === 0, 'nav konsoles vai JS kļūdu', errs);
  await browser.close();
  T.done();
})();
