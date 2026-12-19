// V2: pārvietojot starpsienu, tā neuzbrauc mēbelēm, bet stumj tās līdzi un atduras pret pretējo sienu
const T = require('./lib'); const path = require('path');
(async () => {
  const html = T.build(path.join(__dirname, 'modeli', 'lievenis-stabi.json'), m => {
    m.rooms = [{ n: 'Kreisā', r: [[272.5, 272.5, 3000, 6491]] }, { n: 'Labā', r: [[3417.5, 272.5, 9383, 6491]] }];
    m.doors = []; m.windows = []; m.furniture = [['wardrobe', 3417.5, 2500, 1200, 600, 's'], ['bed', 1072.5, 2500, 2000, 1600, 'w']];
    delete m.wallCuts; delete m.freeWalls; delete m.poly; delete m.porch; m.terraces = []; m.posts = [];
    m.stampAt = {}; m.stampScale = {};
  });
  const { browser, page, errs } = await T.open(html, { width: 1600, height: 1150 });
  await T.isoPlan(page);
  await page.keyboard.press('a');
  // 1. Starpsienu velk pa labi par +500 mm → skapis tiek pastumts pa labi par +500 mm
  await T.drag(page, 'plan', 3345, 2000, 3845, 2000); await T.ready(page);
  let m = await T.model(page), w = m.furniture.find(q => q[0] === 'wardrobe');
  T.ok(w && Math.abs(w[1] - 3917.5) < 5, 'skapis tiek pastumts pa labi kopā ar starpsienu', w);
  // 2. Starpsienu velk tālu pa kreisi (-2500 mm) → gulta tiek pastumta līdz kreisajai ārsienai (272.5) un siena apstājas pie 2272.5
  await T.drag(page, 'plan', 3845, 2000, 1345, 2000); await T.ready(page);
  m = await T.model(page);
  const bed = m.furniture.find(q => q[0] === 'bed'), fw = (m.freeWalls || [])[0];
  T.ok(bed && Math.abs(bed[1] - 272.5) < 5, 'gulta tiek pastumta līdz kreisajai ārsienai', bed);
  T.ok(fw && Math.abs(fw[0] - 2272.5) < 5, 'starpsiena apstājas pie gultas un neuzbrauc tai', fw);
  await browser.close(); T.done(errs);
})().catch(e => { console.error(e); process.exit(1); });
