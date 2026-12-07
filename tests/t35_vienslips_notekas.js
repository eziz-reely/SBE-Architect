// Vienslīpu jumts: šaurā skārda mala sānskatā bez baltās spraugas un sānskata notekcaurules projekcija (tālākā caurule paliek redzama, kad tuvākā nodzēsta)
const T = require('./lib'); const path = require('path');
(async () => {
  const html = T.build(path.join(T.ROOT, 'MĀJAS', '100m2', 'MM-100-01', 'model.json'), m => {
    m.W = 10000; m.D = 4000;
    m.poly = [[0, 0], [10000, 0], [10000, 4000], [0, 4000]];
    m.axes = { x: [[0, '1'], [10000, '2']], y: [[0, 'A'], [4000, 'B']] };
    m.rooms = [{ n: 'Dzīvojamā istaba', r: [[283.5, 283.5, 9433, 3433]] }];
    m.windows = [{ len: 1000, sill: 900, head: 2100, kind: 'tilt', x: 1500, y: 3716.5, o: 'h', side: 'south' }];
    m.doors = [{ x: 4500, y: 3716.5, o: 'h', hinge: 's', side: 1, w: 1000, th: 283.5, entry: true }];
    m.gableWins = []; m.furniture = []; m.loft = null;
    m.jumts = { forma: 'vienslipa', krit: 'south', h_zema: 2601, h_augsta: 3501, ov: 0, vejkaste: true };
    m.projekts.notekas = {}; m.projekts.ar = { on: false };
  });
  const { browser, page, errs } = await T.open(html);
  const count = async () => (await T.live(page)).evaluate(() => {
    const o = {};
    document.querySelectorAll("g[data-block^='elev-']").forEach(g => {
      const k = g.getAttribute('data-block').replace('elev-', '');
      o[k] = {
        sidePipes: g.querySelectorAll("path[stroke='#2f3438'][data-keep='1']").length,
        longPipes: [...g.querySelectorAll("rect[fill='#2f3438']")].filter(r => +r.getAttribute('width') === 100).length,
        cups: g.querySelectorAll("path[fill='#2f3438']").length,
      };
    });
    return o;
  });
  const c0 = await count();
  T.ok(c0.south.longPipes === 2 && c0.west.sidePipes === 1 && c0.east.sidePipes === 1, 'sākumā abas notekcaurules redzamas 1-2, A-B un B-A', c0);
  // nodzēš tikai se: B-A fasādē joprojām redzama sw caurule aizmugurē
  await page.evaluate(() => { const m = JSON.parse(JSON.stringify(window.MMAPI.model())); m.projekts.notekas = { se: false }; window.MMAPI.commit(m); });
  await T.ready(page);
  const c1 = await count();
  T.ok(c1.south.longPipes === 1 && c1.west.sidePipes === 1 && c1.east.sidePipes === 1, 'nodzēšot se, B-A fasādē paliek redzama pretējā sw caurule', c1);
  // nodzēš arī sw: abās sānskata fasādēs caurules pazūd, teknes šķērsgriezums paliek
  await page.evaluate(() => { const m = JSON.parse(JSON.stringify(window.MMAPI.model())); m.projekts.notekas = { se: false, sw: false }; window.MMAPI.commit(m); });
  await T.ready(page);
  const c2 = await count();
  T.ok(c2.south.longPipes === 0 && c2.west.sidePipes === 0 && c2.east.sidePipes === 0 && c2.west.cups === 1 && c2.east.cups === 1, 'nodzēšot abas caurules, sānskatā paliek tikai tekne', c2);
  await browser.close(); T.done(errs);
})();
