// Margas: atlasītai margai ir galu rokturi; gala vilkšana maina garumu pa posma asi (otrs gals paliek)
const T = require('./lib'); const path = require('path');
(async () => {
  const html = T.build(path.join(__dirname, 'modeli', 'lievenis-stabi.json'), m => {
    m.railings = [{ lv: 'main', pts: [[3000, 3000], [3000, 5000]], h: 1000, rail: true, bal: 45, gap: 50 }];
    m.doors = []; m.windows = []; m.furniture = []; delete m.innerDims; m.stampAt = {}; m.stampScale = {};
  });
  const { browser, page, errs } = await T.open(html, { width: 1600, height: 1150 }); await T.isoPlan(page);
  await page.keyboard.press('a'); await T.click(page, 'plan', 3000, 4000); await T.ready(page);
  const s = await T.sel(page); T.ok(s && s.k === 'rail', 'marga atlasīta', s);
  const fr = await T.live(page), [a, b] = await T.pt(page, 'plan', 3000, 5000);
  await page.mouse.move(a, b); await page.waitForTimeout(100);
  const cur = await fr.evaluate(() => document.body.style.cursor); T.ok(/ns-resize/.test(cur), 'uz gala kursors maina izskatu', cur);
  await T.drag(page, 'plan', 3000, 5000, 3150, 6000); await T.ready(page);
  const r = (await T.model(page)).railings[0];
  T.ok(r.pts[0].join() === '3000,3000' && r.pts[1][0] === 3000 && r.pts[1][1] > 5800, 'gals pagarināts pa asi, otrs gals paliek', r.pts);
  await browser.close(); T.done(errs);
})().catch(e => { console.error(e); process.exit(1); });
