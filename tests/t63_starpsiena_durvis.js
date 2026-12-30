// Starpsienas saīsināšana velkot galu: durvis pabīdās uz atlikušo posmu; ja neietilpst, tiek izdzēstas (nekarājas gaisā)
const T = require('./lib'); const path = require('path');
(async () => {
  const html = T.build(path.join(T.ROOT, 'MĀJAS', '100m2', 'MM-100-01', 'model.json'), m => {
    m.W = 5000; m.D = 4000; m.poly = [[0, 0], [5000, 0], [5000, 4000], [0, 4000]]; delete m.kontura; delete m.recess;
    m.rooms = [{ n: 'A', r: [[283.5, 283.5, 4433, 1600]] }, { n: 'B', r: [[283.5, 2078.5, 4433, 1638]] }];
    m.freeWalls = [[283.5, 1883.5, 4433, 195, 'h', 'i']]; m.sienas_v2 = true;
    m.doors = [{ x: 700, y: 1883.5, o: 'h', hinge: 's', side: 1, w: 800, th: 195 }];
    m.windows = []; m.furniture = []; m.gableWins = []; m.loft = null; m.innerDims = []; m.userDims = [];
  });
  const { browser, page, errs } = await T.open(html); await T.isoPlan(page);
  const shorten = async (from, to) => { await T.click(page, 'plan', 3500, 1981); await T.ready(page); await T.drag(page, 'plan', from, 1981, to, 1981); return T.model(page); };
  let m = await shorten(283.5, 1300);
  let w = m.freeWalls[0];
  T.ok(w[0] > 1000 && m.doors.length === 1 && m.doors[0].x >= w[0] && m.doors[0].x + 800 <= w[0] + w[2], 'durvis pabīdījās uz atlikušo posmu', { w, d: m.doors });
  m = await shorten(w[0] + w[2], 1900);
  w = m.freeWalls[0];
  T.ok(w[2] < 800 && m.doors.length === 0, 'īsā sienā durvis izdzēstas', { w, d: m.doors });
  await browser.close(); T.done(errs);
})();
