// V2: mēbele pielīp starpsienai (brīvajai sienai) arī tad, ja zona tai nepieskaras vai zonu nav
const T = require('./lib'); const path = require('path');
(async () => {
  const html = T.build(path.join(__dirname, 'modeli', 'lievenis-stabi.json'), m => {
    m.rooms = [{ n: 'Kreisā', r: [[272.5, 272.5, 3000, 6491]] }, { n: 'Labā', r: [[3417.5, 272.5, 9383, 6491]] }];
    m.doors = []; m.windows = []; m.furniture = [['wardrobe', 4500, 3000, 1200, 600, 's']]; delete m.wallCuts; delete m.freeWalls; delete m.poly; delete m.porch; m.terraces = []; m.posts = [];
    m.stampAt = {}; m.stampScale = {};
  });
  const { browser, page, errs } = await T.open(html, { width: 1600, height: 1150 });
  await T.isoPlan(page);
  // zonu nav: mēbeli velk 40 mm no starpsienas → pielīp tai (x = 3417.5)
  await page.evaluate(() => { const n = JSON.parse(JSON.stringify(MMAPI.model())); n.rooms = []; n.stampAt = {}; n.stampScale = {}; MMAPI.commit(n); }); await T.ready(page);
  await page.keyboard.press('a');
  await T.drag(page, 'plan', 5100, 3300, 5100 - 1043, 3300); await T.ready(page);
  const m = await T.model(page), f = m.furniture[0];
  // skapis var pagriezties ar muguru pret sienu: ņem pagrieztā taisnstūra kreiso malu
  let x0 = null; { let g = f, a = 0, c = null; while (g && g[0] === '_rot') { a += g[1]; c = [g[2], g[3]]; g = g[4]; } if (g) { const w = g[3], h = g[4], q = (a % 180) ? [h, w] : [w, h]; x0 = c ? c[0] - q[0] / 2 : g[1]; } }
  T.ok(x0 != null && Math.abs(x0 - 3417.5) < 1, 'skapis pielīp starpsienai bez zonām', f);
  await browser.close(); T.done(errs);
})().catch(e => { console.error(e); process.exit(1); });
