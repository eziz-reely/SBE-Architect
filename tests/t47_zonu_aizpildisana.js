// Zonu aizpildīšana ar klikšķi: zona aizpilda vietu starp sienām, nosaukums pēc mēbelēm; "visas" aizpilda visu plānu
const T = require('./lib'); const path = require('path');
(async () => {
  const html = T.build(path.join(__dirname, 'modeli', 'lievenis-stabi.json'), m => {
    m.rooms = [{ n: 'Dušas telpa', r: [[272.5, 272.5, 1000, 2200]] }, { n: 'WC', r: [[1417.5, 272.5, 2000, 1227]] },
      { n: 'Virtuve', r: [[3562.5, 272.5, 1500, 2200], [1417.5, 1645.5, 3645, 827]] }];
    m.doors = []; m.windows = []; m.furniture = [['toilet', 2400, 283.5, 1], ['kitchen', 6000, 3000, 2600, 600, ['sink', 'dish', 'hob4', 'fridge']], ['sofa', 8000, 5000, 2000, 900, 'n']]; delete m.wallCuts; delete m.freeWalls; delete m.poly; delete m.porch; m.terraces = []; m.posts = [];
    m.stampAt = {}; m.stampScale = {};
  });
  const { browser, page, errs } = await T.open(html, { width: 1600, height: 1150 });
  let m = await T.model(page);
  T.ok(m.sienas_v2 && (m.freeWalls || []).length >= 2, 'V2: starpsienas ir objekti', m.freeWalls);
  // izdzēš visas zonas → sienas paliek
  for (let k = 0; k < 3; k++) { await page.evaluate(() => MMAPI.select({ k: 'stamp', i: 0, lv: 'main' })); await T.ready(page); await page.keyboard.press('Delete'); await T.ready(page); }
  m = await T.model(page);
  T.ok(!m.rooms.length && m.freeWalls.length >= 2, 'zonas dzēstas, sienas paliek', [m.rooms.length, m.freeWalls.length]);
  const fr = await T.live(page);
  await fr.evaluate(() => postMessage({ mmPlace: { t: 'zone', fill: true } }, '*')); await page.waitForTimeout(200);
  await T.click(page, 'plan', 2400, 900); await T.ready(page);
  m = await T.model(page);
  const z = m.rooms[0], A = z ? z.r.reduce((s, q) => s + q[2] * q[3], 0) / 1e6 : 0;
  T.ok(m.rooms.length === 1 && Math.abs(A - 2.0 * 1.227) < 0.05, 'viens klikšķis aizpilda WC vietu', [m.rooms.length, A, z && z.r]);
  await (await T.live(page)).evaluate(() => postMessage({ mmPlace: { t: 'zone', fill: 'all' } }, '*')); await page.waitForTimeout(200);
  await T.click(page, 'plan', 700, 1200); await T.ready(page);
  m = await T.model(page);
  T.ok(m.rooms.length === 2 && m.rooms.some(r => r.n === 'WC') && m.rooms.some(r => r.n === 'Virtuve + dzīvojamā'), 'visas zonas aizpildītas, nosaukumi pēc mēbelēm', m.rooms.map(r => [r.n, r.r]));
  const holes = await T.holes(page);
  T.ok(!holes.length, 'nav caurumu', holes);
  await browser.close(); T.done(errs);
})().catch(e => { console.error(e); process.exit(1); });
