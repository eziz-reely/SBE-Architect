// Slīpais (5 stūru) gala logs: augstuma maiņa "pēc jumta" saglabā formu (maina atkāpi no jumta), augšmalu var vilkt, atkāpe redzama mērā
const T = require('./lib');
(async () => {
  const html = T.build(require('path').join(__dirname, 'modeli', 'lievenis-stabi.json'), m => {
    m.jumts = { forma: 'divslipju', pitch: 30, ov: 0, eave: 2367 }; m.gableWins = [{ side: 'east', u0: 3000, u1: 4036, z0: 3300, kind: 'fixed' }];
  });
  const { browser, page, errs } = await T.open(html, { width: 1600, height: 1150 });
  let m = await T.model(page); const sp = m.D, g0 = m.gableWins[0];
  const fr = await T.live(page);
  const blk = await fr.evaluate(() => [...document.querySelectorAll('svg.a3 g[data-block^=elev][transform]')].map(g => g.getAttribute('data-block')));
  const eb = blk.find(b => /east/.test(b)) || blk[0];
  // augšmala: virsotne vidū (5 stūri), virsotnes z = jumta augša − 245
  const J = m.jumts, top = (J.eave || 2600) + Math.min(sp / 2, sp / 2) * Math.tan((J.pitch || 30) * Math.PI / 180) - 245;
  const u = (g0.u0 + g0.u1) / 2, ux = eb.includes('east') ? sp - u : u;   // austrumu fasādē u ass var būt apgriezta
  await page.keyboard.press('a'); await T.click(page, eb, ux, -(g0.z0 + 300)); await T.ready(page);
  let s = await T.sel(page); T.ok(s && s.k === 'gw', 'slīpais logs atlasīts', s);
  await T.drag(page, eb, ux, -(top - 30), ux, -(top - 330)); await T.ready(page);
  m = await T.model(page); const g = m.gableWins[0];
  T.ok(g.h == null && g.gap > 450 && g.gap < 700, 'augšmalas vilkšana maina atkāpi (forma pēc jumta paliek)', g);
  await browser.close(); T.done(errs);
})().catch(e => { console.error(e); process.exit(1); });
