// Karkasa Ghost (1. stāvs): statņi un pieslēgumu kastes 1. stāva plānā, durvju/logu pielipšana kastei un tīrs eksports
const T = require('./lib'); const path = require('path');
(async () => {
  const html = T.build(path.join(T.ROOT, 'MĀJAS', '60m2', 'MM-60-01', 'model.json'));
  const { browser, page, errs } = await T.open(html);
  await page.click('#rail button[data-id=vkghost]');
  await page.evaluate(() => { const b = document.querySelector('#viewTabs button[data-vb=plan]'); if (b) b.click(); });
  await page.waitForTimeout(450);
  const fr = await T.live(page);
  const info = await fr.evaluate(() => {
    const g = document.querySelector('g.mm-kar-ghost');
    const boxes = g ? [...g.querySelectorAll('[data-kbox]')].map(r => [+r.getAttribute('x'), +r.getAttribute('y'), +r.getAttribute('width'), +r.getAttribute('height')]) : [];
    return { on: !!g, rects: g ? g.querySelectorAll('rect').length : 0, boxes };
  });
  T.ok(info.on && info.rects > 30 && info.boxes.length >= 4, 'Karkasa Ghost uzzīmē statņus un kastes 1. stāvā', { rects: info.rects, boxes: info.boxes.length });
  const expClean = await page.evaluate(() => !/mm-kar-ghost/.test(window.MM_SVG()));
  T.ok(expClean, 'SVG/PDF eksports automātiski noņem Karkasa Ghost slāni');
  // velkot 6. guļamistabas durvis tuvu T-mezgla kastei, aila pielīp tieši kastei (0 mm)
  const m0 = await T.model(page);
  const di = m0.doors.findIndex(d => d.o === 'v' && d.x > 6000 && d.y > 2800);
  const vb = info.boxes.find(b => b[2] < 200 && b[0] > 6000 && b[1] > 2500 && b[1] < 3200);
  T.ok(di >= 0 && !!vb, 'atrastas durvis un T-mezgla kaste pie guļamistabu starpsienas');
  if (di >= 0 && vb) {
    const boxBot = +(vb[1] + vb[3]).toFixed(1);
    await page.evaluate(([i, y]) => { const m = JSON.parse(JSON.stringify(window.MMAPI.model())); m.doors[i].y = y; window.MMAPI.commit(m); }, [di, boxBot + 240]);
    await T.ready(page);
    const d0 = (await T.model(page)).doors[di];
    const cx = d0.x + (d0.th || 195) / 2, cy = d0.y + d0.w / 2;
    await T.drag(page, 'plan', cx, cy, cx, cy - 215);
    const d1 = (await T.model(page)).doors[di];
    T.ok(Math.abs(d1.y - boxBot) <= 2, 'durvju aila pielīp tieši pie kastes malas (0 mm)', { boxBot, before: d0.y, after: d1.y });
  }
  await browser.close(); T.done(errs);
})();
