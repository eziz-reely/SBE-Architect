// Pirms-eksporta pārbaude (Preflight), automātiskā melnraksta rezerves kopija un nosaukta Undo vēsture
const T = require('./lib'); const path = require('path');
(async () => {
  const html = T.build(path.join(T.ROOT, 'MĀJAS', '100m2', 'MM-100-01', 'model.json'));
  const { browser, page, errs } = await T.open(html);
  // 1) Preflight uztver logu pārklāšanos (P1) un apgrieztus vienslīpu jumta augstumus (P4)
  const pfBad = await page.evaluate(() => {
    const m = JSON.parse(JSON.stringify(window.MMAPI.model()));
    m.windows.push(Object.assign({}, m.windows[0]));
    m.jumts = { forma: 'vienslipa', krit: 'south', h_zema: 3200, h_augsta: 2500 };
    return window.MM_PREFLIGHT.run(m);
  });
  T.ok(pfBad.errors.some(e => e.code === 'P1'), 'Preflight atrod pārklātus logus (P1)', pfBad.errors);
  T.ok(pfBad.errors.some(e => e.code === 'P4'), 'Preflight atrod kļūdainus vienslīpu jumta augstumus (P4)', pfBad.errors);

  // 2) Commit nosauc Undo darbību un saglabā automātisko rezerves kopiju localStorage
  const x0 = (await T.model(page)).windows[0].x;
  await page.evaluate(() => { const m = JSON.parse(JSON.stringify(window.MMAPI.model())); m.windows[0].x += 120; window.MMAPI.commit(m); });
  await T.ready(page);
  await page.waitForTimeout(400);
  const st = await page.evaluate(() => ({ undoTitle: document.getElementById('bUndo').title, draft: window.MM_PREFLIGHT.loadDraft() }));
  T.ok(/Logi/.test(st.undoTitle), 'Undo rīkpadoms rāda izmainīto sadaļu (Logi)', st.undoTitle);
  T.ok(st.draft && st.draft.model.windows[0].x === x0 + 120, 'automātiskā rezerves kopija saglabāta localStorage', st.draft && st.draft.model.windows[0].x);

  // 3) Pārlādējot lapu parādās rezerves kopijas atjaunošanas josla
  await page.reload(); await T.ready(page);
  const barVisible = await page.locator('#mmDraftBar').isVisible();
  T.ok(barVisible, 'pēc pārlādes redzama rezerves kopijas atjaunošanas josla');
  await page.click('#mmDraftBar button.pri'); await T.ready(page);
  T.ok((await T.model(page)).windows[0].x === x0 + 120, 'klikšķis uz Atjaunot atgriež nesaglabātās izmaiņas');
  await browser.close(); T.done(errs);
})();
