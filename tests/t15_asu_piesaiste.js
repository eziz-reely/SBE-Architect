// Būvasu piesaiste: Māja → Izmēri → Būvasu piesaiste maina ārējās asis
const L = require('./lib.js');
(async () => {
  const { browser, page, errs } = await L.open(L.build(__dirname + '/modeli/lievenis-stabi.json'));
  const m0 = await L.model(page);
  const fas = () => page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => x.title === 'Asis uz fasādes ārmalas'); if (b) b.click(); return !!b; });
  await page.click('#bRib'); await page.waitForTimeout(300);   // Noformējuma panelis
  const ok0 = await page.evaluate(() => !![...document.querySelectorAll('button')].find(x => x.title === 'Asis uz fasādes ārmalas'));
  L.ok(ok0, 'grupa "Būvasu izvietojums" ir (poga "Fasāde")');
  if (ok0) {
    await fas();
    await L.ready(page);
    const m = await L.model(page);
    L.ok(m.axes.x[0][0] === 0 && m.axes.x[m.axes.x.length - 1][0] === m.W && m.axes.y[0][0] === 0, 'asis uz fasādes ārmalas', [m.axes.x[0][0], m.axes.x.slice(-1)[0][0], m.W]);
    // c24 ir noklusējums: asis ar sienu pie ārmalas (arī starpasis pie ārsienas) tiek pārliktas uz fasādes malu, asu skaits nemainās
    L.ok(m.axes.x.length === m0.axes.x.length && m.axes.y.length === m0.axes.y.length, 'asu skaits nemainās', [m0.axes.x.length, m.axes.x.length]);
  }
  L.done(errs); await browser.close();
})();
