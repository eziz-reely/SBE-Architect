// Sienas pagarināšana cauri izgrieztam šķērssienas mezglam: pagarinātajā sienā nepaliek balta kastīte (izgrieztās šķērssienas posms to nepārklāj)
// un pēc vilkšanas modelī nepaliek 1..2 mm izgriezumu pārpalikumi (agrāk 1768.5..1770 no 10 mm noapaļošanas)
const T = require('./lib'); const path = require('path');
const base = path.join(__dirname, 'modeli', 'lievenis-stabi.json');
const W = async page => { const fr = await T.live(page); return fr.evaluate(() => { const ids = [...document.querySelectorAll('svg.a3 g[data-block=plan] > clipPath')].map(c => c.id); const S = window.__mmWalls; const k = Object.keys(S).find(k => ids.includes(k)); return { walls: S[k].walls, cuts: S[k].cuts }; }); };
const ov = (a, b) => Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]) > 2 && Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]) > 2;
(async () => {
  const html = T.build(base, m => {
    m.rooms = [{ n: 'Guļamistaba', r: [[272.5, 272.5, 1090, 6491]] }, { n: 'WC', r: [[1557.5, 272.5, 3500, 3000]] },
      { n: 'Dzīvojamā', r: [[5252.5, 272.5, 7547.5, 6491], [1557.3, 3467.5, 3695.2, 3296]] }];
    m.wallCuts = [['h', 3370, 1000, 1557.5], ['h', 3370, 1557.5, 2500], ['v', 1460, 272.5, 4000]];
    m.doors = []; m.windows = []; m.furniture = []; delete m.freeWalls; delete m.poly; delete m.porch; delete m.innerDims; m.terraces = []; m.posts = []; m.stampAt = {}; m.stampScale = {};
  });
  const { browser, page, errs } = await T.open(html, { width: 1600, height: 1150 }); await T.isoPlan(page);
  await page.keyboard.press('a'); await T.click(page, 'plan', 1460, 5500); await T.ready(page);
  T.ok((await T.sel(page) || {}).k === 'wall', 'vertikālā siena atlasīta');
  await T.drag(page, 'plan', 1460, 4000, 1460, 1100);
  const m = await T.model(page), w = await W(page);
  const v = w.walls.filter(q => q[4] === 'v' && Math.abs(q[0] - 1362.5) < 1);
  T.ok(v.length === 1 && v[0][1] <= 1101 && v[0][1] + v[0][3] >= 6763, 'pagarinātā siena ir viena, 1100..6763.5', v);
  T.ok(!(m.wallCuts || []).some(c => c[3] - c[2] < 20), 'nav sīku izgriezumu pārpalikumu', m.wallCuts);
  const bad = w.cuts.filter(c => w.walls.some(q => ov(c, q)));
  T.ok(bad.length === 0, 'izgriezums nepārklāj sienu (nav baltas kastītes)', bad);
  const hl = (await T.holes(page)).filter(h => Math.min(h.w, h.h) > 250);   // V2: šaura sprauga starp zonām atverē nav siena un nav caurums
  T.ok(hl.length === 0, 'plānā nav caurumu', hl);
  await browser.close(); T.done(errs);
})();
