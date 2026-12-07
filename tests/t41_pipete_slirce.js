// ArchiCAD pipete (Alt) un šļirce: paņem izmērus + iestatījumus no durvīm, mēbelēm un logiem un uzliek uz citiem
const T = require('./lib'); const path = require('path');
(async () => {
  const html = T.build(path.join(T.ROOT, 'MĀJAS', '60m2', 'MM-60-01', 'model.json'));
  const { browser, page, errs } = await T.open(html);
  await page.evaluate(() => { const b = document.querySelector('#viewTabs button[data-vb=plan]'); if (b) b.click(); });
  await page.waitForTimeout(400);

  // 1. Turot Alt, kursors uzreiz pārslēdzas uz zilo pipeti (PIC)
  await page.keyboard.down('Alt');
  await page.waitForTimeout(150);
  const curAlt = await page.evaluate(() => window.MMAPI.frame().contentDocument.body.style.cursor);
  T.ok(/2266d8/i.test(curAlt), 'turot Alt, parādās zilā pipete (PIC)');
  await page.keyboard.up('Alt');
  await page.waitForTimeout(120);

  // 2. Iekšdurvis: Alt+klikšķis paņem izmērus un stilu, klikšķis uzliek citām durvīm
  const di = await page.evaluate(() => {
    const m = JSON.parse(JSON.stringify(window.MMAPI.model()));
    const idx = m.doors.map((d, i) => [d, i]).filter(([d]) => !d.entry).map(([, i]) => i);
    const a = idx[0], b = idx[1];
    m.doors[a].w = 900; m.doors[a].h = 2200; m.doors[a].stils = 'metals';
    m.doors[b].w = 750; m.doors[b].h = 2000; delete m.doors[b].stils;
    window.MMAPI.commit(m);
    const pt = d => d.o === 'h' ? [d.x + d.w / 2, d.y + (d.th || 195) / 2] : [d.x + (d.th || 195) / 2, d.y + d.w / 2];
    return { a, b, pa: pt(m.doors[a]), pb: pt(m.doors[b]) };
  });
  await T.ready(page);
  const [dax, day] = await T.pt(page, 'plan', di.pa[0], di.pa[1]);
  await page.keyboard.down('Alt'); await page.mouse.click(dax, day); await page.keyboard.up('Alt');
  await page.waitForTimeout(200);
  const st1 = await page.evaluate(() => ({ cur: window.MMAPI.frame().contentDocument.body.style.cursor, bar: document.getElementById('toolOpt').textContent }));
  T.ok(/f97316/i.test(st1.cur) && /Šļirce.*Durvis.*900.*2200/.test(st1.bar), 'Alt+klikšķis uz durvīm pārslēdz uz oranžo šļirci un parāda izmērus');
  const [dbx, dby] = await T.pt(page, 'plan', di.pb[0], di.pb[1]);
  await page.mouse.click(dbx, dby);
  await T.ready(page);
  const db = (await T.model(page)).doors[di.b];
  T.ok(db.w === 900 && db.h === 2200 && db.stils === 'metals', 'šļirce pārnesa durvju izmērus un stilu', db);

  // 3. Mēbeles: pārnes izmērus, saglabājot mērķa skapja orientāciju pret sienu
  const fi = await page.evaluate(() => {
    const m = JSON.parse(JSON.stringify(window.MMAPI.model()));
    const ai = m.furniture.findIndex(f => f[0] === 'wardrobe' && f[5] === 'e');
    const bi = m.furniture.findIndex((f, i) => i !== ai && f[0] === 'wardrobe' && f[5] === 'w');
    m.furniture[ai][3] = 720; m.furniture[ai][4] = 1750;
    window.MMAPI.commit(m);
    const fa = m.furniture[ai], fb = m.furniture[bi];
    return { ai, bi, pa: [fa[1] + fa[3] / 2, fa[2] + fa[4] / 2], pb: [fb[1] + fb[3] / 2, fb[2] + fb[4] / 2] };
  });
  await T.ready(page);
  const [fax, fay] = await T.pt(page, 'plan', fi.pa[0], fi.pa[1]);
  await page.keyboard.down('Alt'); await page.mouse.click(fax, fay); await page.keyboard.up('Alt');
  await page.waitForTimeout(200);
  const [fbx, fby] = await T.pt(page, 'plan', fi.pb[0], fi.pb[1]);
  await page.mouse.click(fbx, fby);
  await T.ready(page);
  const fb = (await T.model(page)).furniture[fi.bi];
  T.ok(fb[3] === 720 && fb[4] === 1750 && fb[5] === 'w', 'šļirce pārnesa mēbeles izmērus, saglabājot tās virzienu pret sienu', fb);

  // 4. Esc izslēdz šļirces režīmu
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
  const barHid = await page.evaluate(() => document.getElementById('toolOpt').hidden);
  T.ok(barHid, 'Esc izslēdz šļirces režīmu');

  await browser.close(); T.done(errs);
})();
