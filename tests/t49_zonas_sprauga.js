// V2: vienas zonas gabali ar spraugu bez sienas saplūst (sprauga neizskatās pēc starpsienas); ja spraugā ir siena, paliek
const T = require('./lib'); const path = require('path');
(async () => {
  const html = T.build(path.join(__dirname, 'modeli', 'lievenis-stabi.json'), m => {
    m.rooms = [{ n: 'Virtuve', r: [[3000, 272.5, 9800, 1300], [272.5, 1772.5, 12528, 4991]] }];
    m.freeWalls = [[272.5, 1572.5, 2600, 200, 'h', 'i']]; m.sienas_v2 = true;
    m.doors = []; m.windows = []; m.furniture = []; delete m.wallCuts; delete m.poly; delete m.porch; delete m.innerDims; m.terraces = []; m.posts = []; m.stampAt = {}; m.stampScale = {};
  });
  const { browser, page, errs } = await T.open(html, { width: 1600, height: 1150 });
  const m = await T.model(page), R = m.rooms[0].r;
  T.ok(R.some(q => q[0] === 3000 && q[1] === 1572.5 && q[3] === 200), 'sprauga bez sienas aizpildīta', R);
  T.ok(!R.some(q => q[0] < 2800 && q[1] === 1572.5), 'spraugā ar sienu zona nav', R);
  await browser.close(); T.done(errs);
})().catch(e => { console.error(e); process.exit(1); });
