// Divas kolineāras starpsienas ar nobīdi: atlasa pirmo, Shift+klikšķis uz otru, "Savienot sienas" -> otrā izlīdzinās pret pirmo
const T = require('./lib'); const path = require('path');
(async () => {
  const html = T.build(path.join(__dirname, 'modeli', 'lievenis-stabi.json'), m => {
    m.rooms = [{ n: 'Kreisā', r: [[272.5, 272.5, 3835, 2828], [272.5, 3100.5, 4035, 3664]] },
      { n: 'Augša', r: [[4252.5, 272.5, 8548, 2683]] }, { n: 'Apakša', r: [[4452.5, 3100.5, 8348, 3664]] }];
    m.doors = []; m.windows = []; m.furniture = []; delete m.wallCuts; delete m.freeWalls; delete m.poly; delete m.porch; m.terraces = []; m.posts = [];
  });
  const { browser, page, errs } = await T.open(html, { width: 1600, height: 1150 });
  await T.isoPlan(page); await page.keyboard.press('a');
  await T.click(page, 'plan', 4180, 1500); await T.ready(page);
  const s1 = await T.sel(page); T.ok(s1 && s1.k === 'wall' && !s1.w.ext, 'pirmā siena atlasīta', s1 && s1.w);
  await page.keyboard.down('Shift'); await T.click(page, 'plan', 4380, 5000); await page.keyboard.up('Shift'); await T.ready(page);
  const s2 = await T.sel(page); T.ok(s2 && s2.w2 && s2.w2.w.axis === 'x', 'otrā siena atlasīta (Shift)', s2 && s2.w2);
  const fr = await T.live(page); await fr.evaluate(() => window.postMessage({ mmWallJoin: 1 }, '*')); await T.ready(page);
  const m = await T.model(page), R = m.rooms.map(r => r.r);
  const ap = R[2][0], au = R[1][0];   // apakšas un augšas telpas kreisā mala
  T.ok(Math.abs(ap[0] - au[0]) < 1, 'abu sienu viduslīnija sakrīt', { augsa: au[0], apaksa: ap[0] });
  const left = R[0]; T.ok(left.every(q => Math.abs(q[0] + q[2] - (left[0][0] + left[0][2])) < 1), 'kreisā telpa kļuvusi taisna (nav pakāpiena)', left);
  const mk = await T.model(page); T.ok(mk.W === 13073 && mk.D === 7036, 'mājas gabarīts nemainās');
  await browser.close(); T.done(errs);
})().catch(e => { console.error(e); process.exit(1); });
