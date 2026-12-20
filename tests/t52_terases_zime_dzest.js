// Terases zīme ar novecojušu pozīciju (Nr. mainījies) nav tālu no terases; Delete uz terases zīmes atgriež to terasē (nevis klusē)
const T = require('./lib'); const path = require('path');
(async () => {
  const html = T.build(path.join(__dirname, 'modeli', 'lievenis-stabi.json'), m => {
    delete m.porch; m.terraces = [{ name: 'Terase', poly: [[13073, 1569], [15073, 1569], [15073, 7036], [13073, 7036]], th: 300, corners: false, texRot: 0 }];
    m.stampAt = Object.assign({}, m.stampAt, { [m.rooms.length + 1]: [-3000, 3000] });   // vecs atlikums ārpus mājas
  });
  const { browser, page, errs } = await T.open(html, { width: 1600, height: 1150 });
  const fr = await T.live(page), box = () => fr.evaluate(() => { const e = document.querySelector('g[data-block=plan] [data-tstamp]'), g = document.querySelector('g[data-block=plan][transform]'), bb = e.getBBox(), m = g.getCTM().inverse().multiply(e.getCTM()), p = new DOMPoint(bb.x + bb.width / 2, bb.y + bb.height / 2).matrixTransform(m); return [p.x, p.y, +e.getAttribute('data-tstamp')]; });
  const c = await box();
  T.ok(c[0] > 13073 && c[0] < 15073, 'novecojusi zīmes pozīcija ignorēta, zīme terasē', c);
  await T.drag(page, 'plan', c[0], c[1], c[0], c[1] + 1000);
  let m = await T.model(page); T.ok(m.stampAt[c[2]], 'zīme pārvietota', m.stampAt[c[2]]);
  await page.evaluate(i => MMAPI.select({ k: 'stamp', i, lv: 'main' }), c[2]); await T.ready(page);
  await page.keyboard.press('Delete'); await T.ready(page);
  m = await T.model(page); T.ok(!m.stampAt[c[2]] && m.terraces.length === 1, 'Delete atgriež zīmi terasē, terase paliek', m.stampAt);
  await browser.close(); T.done(errs);
})().catch(e => { console.error(e); process.exit(1); });
