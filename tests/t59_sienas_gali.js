// Viena starpsiena = divi stiepšanas punkti tās īstajos galos: krustojumā ar šķērssienu roktura nav; galu velkot mainās visa siena;
// dzēšgumija dzēš tikai posmu līdz krustojumam, Delete zem kursora dzēš iezīmēto (visu) sienu
const T = require('./lib'); const path = require('path');
const html = T.build(path.join(__dirname, 'modeli', 'lievenis-stabi.json'), m => {
  m.rooms = [{ n: 'A', r: [[272.5, 272.5, 3000, 2000]] }, { n: 'B', r: [[3400.5, 272.5, 9400, 2000]] }, { n: 'C', r: [[272.5, 2400.5, 3000, 4363]] }, { n: 'D', r: [[3400.5, 2400.5, 9400, 4363]] }];
  m.wallCuts = [['v', 3336.5, 4500, 6763.5]];
  m.doors = []; m.windows = []; m.furniture = []; for (const k of ['freeWalls', 'poly', 'porch', 'innerDims']) delete m[k]; m.terraces = []; m.posts = []; m.stampAt = {}; m.stampScale = {};
});
(async () => {
  const { browser, page, errs } = await T.open(html, { width: 1600, height: 1150 }); await T.isoPlan(page); await page.keyboard.press('a');
  const wall = async () => ((await T.model(page)).freeWalls || []).filter(f => f[4] === 'v').map(f => [Math.round(f[1]), Math.round(f[1] + f[3])]);
  const move = async (x, y) => { const [a, b] = await T.pt(page, 'plan', x, y); await page.mouse.move(a + 3, b); await page.mouse.move(a, b); await page.waitForTimeout(100); };
  const ends = async () => { const fr = await T.live(page); return fr.evaluate(() => [...document.querySelectorAll('g.mm-ov rect.hv')].filter(r => r.getAttribute('fill') === '#fff').map(r => Math.round(+r.getAttribute('y') + +r.getAttribute('height') / 2))); };
  const W0 = await wall(); T.ok(W0.length === 1 && W0[0][1] === 4500, 'viena siena pāri krustojumam', W0);
  for (const y of [1200, 3700]) { await move(3336, y); const e = await ends(); T.ok(e.length === 2 && Math.abs(e[0] - W0[0][0]) < 2 && Math.abs(e[1] - 4500) < 2, 'rokturi tikai īstajos galos (y ' + y + ')', e); }
  await T.click(page, 'plan', 3336, 3900); await T.ready(page); await move(3336, 1200);
  T.ok(!(await ends()).some(y => y > 1500 && y < 3500), 'arī atlasītai sienai krustojumā roktura nav', await ends());
  await page.keyboard.press('Escape'); await T.ready(page);
  await move(3336, 1200); await T.drag(page, 'plan', 3336, 4500, 3336, 5500);   // neatlasītas sienas gals
  let w = await wall(); T.ok(w.length === 1 && w[0][0] === W0[0][0] && Math.abs(w[0][1] - 5500) <= 150, 'apakšējo galu velkot pagarinās visa siena', w);
  await T.drag(page, 'plan', 3336, w[0][1], 3336, 4000); w = await wall();
  T.ok(w.length === 1 && w[0][0] === W0[0][0] && Math.abs(w[0][1] - 4000) <= 150, 'saīsinās', w);
  const fr = await T.live(page), y1 = w[0][1];
  await page.keyboard.press('Escape'); await fr.evaluate(() => window.postMessage({ mmPlace: { t: 'erase' } }, '*')); await move(3336, 3300); await T.click(page, 'plan', 3336, 3300); await T.ready(page);
  w = await wall(); T.ok(w.length === 1 && w[0][1] > 2200 && w[0][1] < 2450 && y1 > 3800, 'dzēšgumija dzēš tikai posmu līdz krustojumam', w);
  T.ok(!((await T.model(page)).wallCuts || []).length, 'nepaliek slēptu izgriezumu');
  const f2 = await T.live(page); await f2.evaluate(() => window.postMessage({ mmPlace: null }, '*')); await page.keyboard.press('Escape'); await page.keyboard.press('a');
  await move(3336, 1200); await page.keyboard.press('Delete'); await T.ready(page);
  w = await wall(); T.ok(w.length === 0, 'Delete zem kursora dzēš iezīmēto sienu', w);
  await browser.close(); T.done(errs);
})().catch(e => { console.error(e); process.exit(1); });
