// Blakus slīpie logi: atstarpe ne mazāka par 2 × ailas uzlaide + 90 (divi 45 mm statņi); virs 1. stāva loga: 2 × uzlaide augstumā + 90 + palodzes profils
const T = require('./lib');
(async () => {
  const html = T.build(require('path').join(__dirname, 'modeli', 'lievenis-stabi.json'), m => {
    m.jumts = { forma: 'divslipju', pitch: 30, ov: 0, eave: 2367 };
    m.gableWins = [{ side: 'east', u0: 2000, u1: 3000, z0: 3000, kind: 'fixed' }, { side: 'east', u0: 4000, u1: 5000, z0: 3000, kind: 'fixed' }];
    m.projekts = Object.assign({}, m.projekts, { karkass_iest: { uzlaide_w: 20, uzlaide_h: 20 } });
  });
  const { browser, page, errs } = await T.open(html, { width: 1600, height: 1150 });
  const fr = await T.live(page), sp = (await T.model(page)).D;
  const blk = await fr.evaluate(() => [...document.querySelectorAll('svg.a3 g[data-block^=elev][transform]')].map(g => g.getAttribute('data-block')));
  const eb = blk.find(b => /east/.test(b));
  const gap = m => { const [a, b] = m.gableWins; return Math.max(a.u0, b.u0) - Math.min(a.u1, b.u1); };
  const ux = u => sp - u;
  await page.keyboard.press('a'); await T.click(page, eb, ux(2500), -3300); await T.ready(page);
  const s = await T.sel(page); T.ok(s && s.k === 'gw', 'slīpais logs atlasīts', s);
  const i = s.i, other = 1 - i, m0 = await T.model(page), du = m0.gableWins[other].u0 > m0.gableWins[i].u0 ? 1 : -1;
  await T.drag(page, eb, ux(2500), -3300, ux(2500) - du * 950, -3300); await T.ready(page);
  const m = await T.model(page);
  T.ok(Math.abs(gap(m) - 130) < 1, 'atstarpe 130 mm (2×20 + 90)', [gap(m), m.gableWins]);
  // vertikāli: logs 2250..4820 (augša 2100) zem slīpā loga 4000..5000 → z0 ne zemāk par 2100 + 40 + 90 + 30
  const g1 = m.gableWins[other], uc = (g1.u0 + g1.u1) / 2;
  await T.click(page, eb, ux(uc), -3300); await T.ready(page);
  await T.drag(page, eb, ux(uc), -3300, ux(uc), -2500); await T.ready(page);
  const m2 = await T.model(page);
  T.ok(Math.abs(m2.gableWins[other].z0 - 2260) < 1, 'slīpā loga apakša ne zemāk par 2260 virs 1. stāva loga', m2.gableWins[other]);
  await browser.close(); T.done(errs);
})().catch(e => { console.error(e); process.exit(1); });
