// Palīglīnijas pārbīde: velkot redzams mērs; pēc atlaišanas lauks, kurā var ierakstīt precīzu nobīdi mm
const T = require('./lib'); const path = require('path');
(async () => {
  const html = T.build(path.join(T.ROOT, 'MĀJAS', '100m2', 'MM-100-01', 'model.json'), m => { m.projekts = m.projekts || {}; m.projekts.guides = []; });
  const { browser, page, errs } = await T.open(html); await T.isoPlan(page);
  const fr = await T.live(page);
  const planY = async y => (await T.pt(page, 'plan', 2000, y));
  // palīglīnija lapas koordinātēs pie plāna y = -800
  await page.evaluate(async () => {});
  const at = await fr.evaluate(() => { const sv = document.querySelector('svg.a3'), g = sv.querySelector('g[data-block=plan][transform]'); const p = new DOMPoint(0, 2000).matrixTransform(g.getScreenCTM()).matrixTransform(sv.getScreenCTM().inverse()); return p.y; });
  await page.evaluate(at => { const m = JSON.parse(JSON.stringify(window.MMAPI.model())); m.projekts.guides = [{ o: 'h', at: +at.toFixed(2) }]; window.MMAPI.commit(m); }, at);
  await T.ready(page);
  const a = await planY(2000), b = await planY(2500);
  await page.mouse.move(a[0] + 150, a[1]); await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(a[0] + 150, a[1] + (b[1] - a[1]) * i / 8);
  const lbl = await (await T.live(page)).evaluate(() => (document.querySelector('text.mm-gd-mm') || {}).textContent);
  T.ok(lbl && Math.abs(parseInt(lbl, 10) - 500) <= 200, 'velkot redzams nobīdes mērs', lbl);
  await page.mouse.up(); await page.waitForTimeout(900);
  const f2 = await T.live(page);
  T.ok(await f2.evaluate(() => !!document.querySelector('input.mm-gd-ed')), 'pēc atlaišanas ir ievades lauks');
  await f2.fill('input.mm-gd-ed', '1200'); await f2.press('input.mm-gd-ed', 'Enter'); await T.ready(page);
  const g = (await T.model(page)).projekts.guides[0];
  const now = await (await T.live(page)).evaluate(y => { const sv = document.querySelector('svg.a3'), gg = sv.querySelector('g[data-block=plan][transform]'); return new DOMPoint(0, y).matrixTransform(sv.getScreenCTM()).matrixTransform(gg.getScreenCTM().inverse()).y; }, g.at);
  T.ok(Math.abs(now - 3200) <= 5, 'ierakstītie 1200 mm pārbīda precīzi', { now });
  // velkot raksta uzreiz: 900 + Enter, peles pogu neatlaižot
  const sheetY = async y => (await T.live(page)).evaluate(y => { const sv = document.querySelector('svg.a3'), gg = sv.querySelector('g[data-block=plan][transform]'); return new DOMPoint(0, y).matrixTransform(sv.getScreenCTM()).matrixTransform(gg.getScreenCTM().inverse()).y; }, y);
  const c = await planY(3200);
  await page.mouse.move(c[0] + 150, c[1]); await page.mouse.down();
  for (let i = 1; i <= 6; i++) await page.mouse.move(c[0] + 150, c[1] - 6 * i);
  await page.keyboard.type('900');
  const l2 = await (await T.live(page)).evaluate(() => (document.querySelector('text.mm-gd-mm') || {}).textContent);
  T.ok(/^900 mm/.test(l2 || ''), 'rakstītais skaitlis redzams pie kursora', l2);
  await page.keyboard.press('Enter'); await page.mouse.up(); await T.ready(page);
  const n2 = await sheetY((await T.model(page)).projekts.guides[0].at);
  T.ok(Math.abs(n2 - 2300) <= 5, 'Enter pārbīda par 900 mm vilkšanas virzienā', { n2 });
  await browser.close(); T.done(errs);
})();
