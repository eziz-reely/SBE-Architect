// Fasādes augstuma atzīme pielīp stūra punktam (vienslīpu jumta zemā mala gala fasādē): agrāk pielipa tikai kontūru bbox malām, tāpēc jumta stūris nebija sasniedzams
const T = require('./lib'); const path = require('path');
(async () => {
  const html = T.build(path.join(T.ROOT, 'MĀJAS', '25m2', 'MM-25-01', 'model.json'));
  const { browser, page, errs } = await T.open(html, { width: 1600, height: 1150 });
  const fr = await T.live(page);
  const pts = await fr.evaluate(() => { const g = document.querySelector('svg.a3 g[data-block=elev-west][transform]'); return [...g.querySelectorAll('polygon')].filter(n => !n.closest('clipPath,defs')).flatMap(n => [...n.points].map(q => [q.x, q.y])); });
  const tgt = pts.filter(q => Math.abs(q[0]) < 1 && q[1] < -2000 && q[1] > -3000).sort((a, b) => a[1] - b[1])[0];   // jumta zemās malas augšējais stūris pie rietumu fasādes kreisās malas
  T.ok(!!tgt, 'gala fasādē atrasts jumta stūris', tgt);
  await fr.evaluate(() => postMessage({ mmPlace: { t: 'dim' } }, '*')); await page.waitForTimeout(300);
  const [x, y] = await T.pt(page, 'elev-west', tgt[0] + 20, tgt[1] - 15);   // nedaudz blakus stūrim
  await page.mouse.move(x, y); await page.waitForTimeout(150); await page.mouse.click(x, y); await page.waitForTimeout(300);
  const btn = (await T.live(page)).locator('.fdc button').first(); await btn.click(); await T.ready(page);
  const m = await T.model(page), f = ((m.projekts || {}).fdims || []).filter(q => q.k === 'lvl').pop();
  T.ok(f && f.s === 'west' && f.z === Math.round(-tgt[1]), 'augstuma atzīme pielipusi stūrim (' + Math.round(-tgt[1]) + ')', f);
  await browser.close(); T.done(errs);
})().catch(e => { console.error(e); process.exit(1); });
