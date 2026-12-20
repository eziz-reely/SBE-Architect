// Eksplikācija ↔ zona: zonas atlase izceļ rindu, klikšķis uz rindas atlasa zonu, dubultklikšķis ļauj pārdēvēt
const T = require('./lib'); const path = require('path');
(async () => {
  const html = T.build(path.join(T.ROOT, 'MĀJAS', '100m2', 'MM-100-01', 'model.json'));
  const { browser, page, errs } = await T.open(html, { width: 1600, height: 1150 });
  await page.evaluate(() => MMAPI.select({ k: 'stamp', i: 2, lv: 'main' })); await T.ready(page);
  const fr = await T.live(page);
  T.ok(await fr.evaluate(() => !!document.querySelector('g.mm-ov rect.mm-erow')), 'atlasītā zona izcelta eksplikācijā');
  const at = async i => { const b = await fr.evaluate(i => { const r = document.querySelector(`[data-erow="${i}"][data-elv=main]`).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, i); const o = await page.evaluate(() => { const r = MMAPI.frame().getBoundingClientRect(); return [r.left, r.top]; }); return [o[0] + b[0], o[1] + b[1]]; };
  let [x, y] = await at(4); await page.mouse.click(x, y); await T.ready(page);
  const s = await T.sel(page); T.ok(s && s.k === 'stamp' && s.i === 4, 'klikšķis rindā atlasa zonu', s);
  [x, y] = await at(4); await page.mouse.dblclick(x, y); await page.waitForTimeout(200);
  await page.keyboard.press('Control+A'); await page.keyboard.type('Kabinets'); await page.keyboard.press('Enter'); await T.ready(page);
  const m = await T.model(page); T.ok(m.rooms[4].n === 'Kabinets', 'nosaukums mainīts eksplikācijā', m.rooms[4].n);
  await browser.close(); T.done(errs);
})().catch(e => { console.error(e); process.exit(1); });
