// Slīpais logs vidū: velkot vienu malu, otra seko simetriski un mala pielīp apakšējā loga malai (abi logi vienā platumā)
const T = require('./lib');
(async () => {
  const html = T.build(require('path').join(__dirname, 'modeli', 'lievenis-stabi.json'), m => {
    m.jumts = { forma: 'divslipju', pitch: 30, ov: 0, eave: 2367 };
    m.windows = m.windows.filter(w => !(w.o === 'v' && w.x > 12000)).concat([{ len: 1400, sill: 0, head: 2100, kind: 'fixed', x: 12802, y: (7036 - 1400) / 2, o: 'v', out: 1 }]);
    m.gableWins = [{ side: 'east', u0: (7036 - 1460) / 2, u1: (7036 + 1460) / 2, z0: 3000, kind: 'fixed' }];
  });
  const { browser, page, errs } = await T.open(html, { width: 1600, height: 1150 });
  const fr = await T.live(page), sp = (await T.model(page)).D;
  const blk = await fr.evaluate(() => [...document.querySelectorAll('svg.a3 g[data-block^=elev][transform]')].map(g => g.getAttribute('data-block')));
  const eb = blk.find(b => /east/.test(b)), ux = u => sp - u;
  await page.keyboard.press('a'); await T.click(page, eb, ux(sp / 2), -3200); await T.ready(page);
  const s = await T.sel(page); T.ok(s && s.k === 'gw', 'slīpais logs atlasīts', s);
  const g0 = (await T.model(page)).gableWins[0];
  { const [x0, y0] = await T.pt(page, eb, ux(g0.u1) + 10, -3200), [x1] = await T.pt(page, eb, ux(g0.u1) + 400, -3200), [x2] = await T.pt(page, eb, ux(g0.u1) + 130, -3200);   // pāri vilkšanas slieksnim un atpakaļ pie apakšējā loga malas
    await page.mouse.move(x0, y0); await page.mouse.down(); for (let i = 1; i <= 6; i++) await page.mouse.move(x0 + (x1 - x0) * i / 6, y0); for (let i = 1; i <= 6; i++) await page.mouse.move(x1 + (x2 - x1) * i / 6, y0); await page.mouse.up(); await T.ready(page); }
  const g = (await T.model(page)).gableWins[0];
  T.ok(Math.abs(g.u1 - g.u0 - 1400) < 1 && Math.abs(g.u0 + g.u1 - sp) < 1, 'platums 1400 un vidū (kā apakšējais logs)', g);
  await browser.close(); T.done(errs);
})().catch(e => { console.error(e); process.exit(1); });
