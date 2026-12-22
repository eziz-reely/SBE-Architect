// Māja no nulles: ārsienas ar ierakstītiem garumiem (arī ārpus esošās mājas), dzega nemainās, L jumts pats; gatavās formas no augšējās joslas
const T = require('./lib'); const path = require('path');
const M = path.join(T.ROOT, 'MĀJAS', '100m2', 'MM-100-01', 'model.json');
(async () => {
  const html = T.build(M, m => { Object.assign(m, { W: 9000, D: 7000, poly: [[0, 0], [9000, 0], [9000, 7000], [0, 7000]], rooms: [{ n: 'Telpa 1', en: 'Room 1', r: [[283.5, 283.5, 8433, 6433]] }], doors: [], windows: [], furniture: [], gableWins: [], stampAt: {}, stampScale: {}, levelAt: [1000, 1000], axes: { x: [[0, '1'], [9000, '2']], y: [[0, 'A'], [7000, 'B']] } }); m.projekts.sakt_zimet = true; });
  const { browser, page, errs } = await T.open(html);
  await page.waitForTimeout(700);
  T.ok(await page.locator('.hforms button').count() === 4, 'tukša māja atveras ārsienu rīkā ar gatavām formām');
  const eave = (await T.model(page)).jumts.eave;
  await T.click(page, 'plan', 0, 0);
  const side = async (x, y, v) => { const [a, b] = await T.pt(page, 'plan', x, y); await page.mouse.move(a, b); await page.waitForTimeout(60); await page.keyboard.type(v); await page.keyboard.press('Enter'); await page.waitForTimeout(60); };
  await side(4000, 100, '13000'); await side(12900, 3000, '8000'); await side(9000, 8000, '6500'); await side(6500, 6000, '3000'); await side(3000, 5000, '6500');
  await page.keyboard.press('Enter'); await T.ready(page);
  let m = await T.model(page);
  T.ok(JSON.stringify(m.poly) === '[[0,0],[13000,0],[13000,8000],[6500,8000],[6500,5000],[0,5000]]', 'kontūra pēc ierakstītajiem garumiem', m.poly);
  T.ok(m.rooms.length === 1 && Math.abs(m.rooms[0].r.reduce((s, q) => s + q[2] * q[3], 0) / 1e6 - 72.9) < 0.2, 'telpa aizpilda kontūru', m.rooms[0].r);
  T.ok(Math.abs(m.jumts.eave - eave) <= 1 && m.jumts.L === true, 'dzega paliek, L jumts ieslēdzas', m.jumts);
  T.ok((await T.holes(page)).length === 0, 'plānā nav caurumu');
  T.ok(!m.projekts.sakt_zimet, 'zīmēšanas sākums vairs neatkārtojas');
  await page.evaluate(() => [...document.querySelectorAll('button')].find(b => /^Mājas kontūra/.test(b.title)).click()); await page.waitForTimeout(200);
  for (const [k, n] of [['t', 8], ['u', 8], ['r', 4]]) {
    if (!await page.locator('.hforms').count()) { await page.evaluate(() => [...document.querySelectorAll('button')].find(b => /^Mājas kontūra/.test(b.title)).click()); await page.waitForTimeout(200); }
    await page.click(`.hforms [data-hf=${k}]`); await T.ready(page); m = await T.model(page);
    T.ok(m.poly.length === n && !!m.jumts.L === (k !== 'r') && (await T.holes(page)).length === 0, 'forma ' + k, m.poly.length);
  }
  await browser.close(); T.done(errs);
})();
