// Telpas kontūra maiņa (Mainīt kontūru) ar izgrieztu eju: eja saglabājas wallCuts (siena neatjaunojas un nerodas lieka telpa)
const T = require('./lib'); const path = require('path');
(async () => {
  const html = T.build(path.join(T.ROOT, 'MĀJAS', '60m2', 'MM-60-01', 'model.json'), m => {
    m.rooms[0].r.push([4050, 2095, 195, 1775]);
    m.doors = (m.doors || []).filter(d => !(d.o === 'v' && Math.abs(d.x - 4050) < 5 && d.y >= 2090 && d.y <= 3875));
  });
  const { browser, page, errs } = await T.open(html);
  const r0Len = (await T.model(page)).rooms.length;
  await page.evaluate(() => window.MMAPI.select({ k: 'stamp', i: 0, lv: 'main' }));
  await T.ready(page);
  await page.evaluate(() => [...document.querySelectorAll('#panel button')].find(b => b.textContent === 'Mainīt kontūru').click());
  await page.waitForTimeout(150);
  await T.click(page, 'plan', 283.5, 283.5);
  await T.click(page, 'plan', 4050, 5716.5);
  await T.ready(page);
  const m = await T.model(page);
  T.ok(m.rooms.length === r0Len, 'nerodas lieka jauna telpa', [r0Len, m.rooms.length]);
  T.ok(m.rooms[0].r.length === 1, 'telpas kontūrs ir tīrs taisnstūris', m.rooms[0].r);
  T.ok(Array.isArray(m.wallCuts) && m.wallCuts.some(c => c[0] === 'v' && Math.abs(c[1] - 4147.5) < 5 && c[2] <= 2100 && c[3] >= 3865), 'atvere saglabāta wallCuts', m.wallCuts);
  const blocked = await (await T.live(page)).evaluate(() => [...document.querySelectorAll("g[data-block=plan] clipPath[id*='-wv'] rect")].some(r => {
    const x = +r.getAttribute('x'), y = +r.getAttribute('y'), h = +r.getAttribute('height');
    return x >= 4040 && x <= 4250 && Math.min(y + h, 3850) - Math.max(y, 2115) > 20;
  }));
  T.ok(!blocked, 'starpsiena neatjaunojas izgrieztajā ejā');
  await browser.close(); T.done(errs);
})();
