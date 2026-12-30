// Vienslīpu un parapeta jumts ar 0° slīpumu: redaktorā var ievadīt 0, abas sienas vienā augstumā, rakstlaukumā 0°, bez kļūdām
const T = require('./lib'); const path = require('path');
(async () => {
  const html = T.build(path.join(T.ROOT, 'MĀJAS', '100m2', 'MM-100-01', 'model.json'), m => {
    m.loft = null; m.gableWins = [];
    m.jumts = { forma: 'vienslipa', krit: 'north', h_zema: 2500, h_augsta: 2700, ov: 0, pitch: 2 };
  });
  const { browser, page, errs } = await T.open(html);
  const slope = async v => {
    const found = await page.evaluate(v => {
      const i = document.querySelector('[data-lab="Jumta slīpums, °"]'); if (!i) return false;
      const inp = i.matches('input') ? i : i.querySelector('input'); inp.value = v; inp.dispatchEvent(new Event('change', { bubbles: true })); return true;
    }, v);
    await T.ready(page); return found;
  };
  T.ok(await slope('0'), 'slīpuma lauks ir');
  let j = (await T.model(page)).jumts;
  T.ok(j.pitch === 0 && j.h_zema === j.h_augsta, 'vienslīpu jumtam 0°: sienas vienā augstumā', j);
  await page.evaluate(() => { const m = JSON.parse(JSON.stringify(window.MMAPI.model())); Object.assign(m.jumts, { forma: 'parapets', dz: 300, h_augsta: m.jumts.h_zema + 300 }); window.MMAPI.commit(m); });
  await T.ready(page);
  T.ok(await slope('0'), 'parapetam slīpuma lauks ir');
  j = (await T.model(page)).jumts;
  T.ok(j.pitch === 0 && j.h_augsta - j.h_zema === 300, 'parapets ar 0°', j);
  const txt = await (await T.live(page)).evaluate(() => document.querySelector('svg.a3').textContent);
  T.ok(!/NaN|Infinity|undefined/.test(txt), 'lapā nav NaN');
  await browser.close(); T.done(errs);
})();
