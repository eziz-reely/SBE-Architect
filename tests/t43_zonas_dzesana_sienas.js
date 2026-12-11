// Zonas dzēšana: blakus telpas (WC) sienas nedrīkst pazust; atbrīvotā vieta pievienojas telpai, kurai nodzēš vismazāk sienu
const T = require('./lib'); const path = require('path');
(async () => {
  const html = T.build(path.join(__dirname, 'modeli', 'lievenis-stabi.json'), m => {
    m.rooms = [{ n: 'Dušas telpa', r: [[272.5, 272.5, 1000, 2200]] }, { n: 'WC', r: [[1417.5, 272.5, 2000, 1227]] },
      { n: 'Virtuve', r: [[3562.5, 272.5, 1500, 2200], [1417.5, 1645.5, 3645, 827]] }];
    m.doors = []; m.windows = []; m.furniture = []; delete m.wallCuts; delete m.freeWalls; delete m.poly; delete m.porch; m.terraces = []; m.posts = [];
    m.stampAt = {}; m.stampScale = {};
  });
  const { browser, page, errs } = await T.open(html, { width: 1600, height: 1150 });
  await page.evaluate(() => MMAPI.select({ k: 'stamp', i: 2, lv: 'main' })); await T.ready(page);
  await page.keyboard.press('Delete'); await T.ready(page);
  const m = await T.model(page), names = m.rooms.map(r => r.n);
  const wc = m.rooms.find(r => r.n === 'WC'), du = m.rooms.find(r => r.n === 'Dušas telpa');
  T.ok(!names.includes('Virtuve'), 'zona nodzēsta', names);
  T.ok(wc.r.length === 1 && wc.r[0].join() === [1417.5, 272.5, 2000, 1227].join(), 'WC telpa un tās sienas nemainās', wc.r);
  T.ok(du.r.some(q => q[2] > 1000), 'atbrīvotā vieta pievienota telpai, kurai nodzēš vismazāk sienu', du.r);
  await browser.close(); T.done(errs);
})().catch(e => { console.error(e); process.exit(1); });
