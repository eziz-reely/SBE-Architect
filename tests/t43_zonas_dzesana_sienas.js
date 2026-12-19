// Zonas dzēšana: starpsienas nedrīkst pazust (sprauga kļūst par brīvo sienu), blakus telpas nemainās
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
  T.ok(du.r.length === 1 && du.r[0].join() === [272.5, 272.5, 1000, 2200].join(), 'dzēšana nepaplašina blakus telpu pāri sienai', du.r);
  T.ok((m.freeWalls || []).length >= 2 && m.freeWalls.every(f => f[5] === 'i'), 'sprauga starp telpām palikusi kā starpsiena', m.freeWalls);
  await browser.close(); T.done(errs);
})().catch(e => { console.error(e); process.exit(1); });
