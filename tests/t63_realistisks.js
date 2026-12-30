// Reālistiskais 3D skats: pārslēgšana, gaisma, bildes saglabāšana; tehniskais skats, arhīva momentuzņēmums un Gemini PNG nemainās
const T = require('./lib'); const path = require('path');
(async () => {
  const { browser, page, errs } = await T.open(T.build(path.join(__dirname, 'modeli', 'lievenis-stabi.json')), { width: 760, height: 520 });
  await page.evaluate(() => { document.getElementById('b3d').click(); Object.assign(window.MM_REAL.state, { nView: 3, nSave: 2 }); });
  const pix = () => page.evaluate(() => document.getElementById('v3canvas').toDataURL('image/png'));
  const press = k => page.evaluate(k => document.querySelector(`#v3real button[data-k="${k}"]`).click(), k);
  const wait = () => page.waitForFunction(() => window.MM_REAL.state.n >= 3, null, { timeout: 60000 });
  await page.waitForTimeout(500); const a = await pix(), m0 = JSON.stringify(await T.model(page));
  await press(1); await wait(); const b = await pix();
  const r = await page.evaluate(() => { const V = window.MM_VIZ3D.state; let std = 0, lam = 0, lines = 0; V.grp.traverse(o => { if (o.isLineSegments && o.visible) lines++; if (o.isMesh && o.visible) [].concat(o.material).forEach(m => m.isMeshStandardMaterial ? std++ : lam++); }); return { std, lam, lines, grass: window.MM_REAL.state.grass.count, box: !document.getElementById('v3rBox').hidden }; });
  T.ok(b !== a && r.std > 50 && r.lam === 0 && r.lines === 0, 'reālistiskais skats: PBR materiāli, bez melnajām līnijām', r);
  T.ok(r.grass > 1000 && r.box, 'zāle iesēta, gaismas izvēle redzama', r.grass);
  const c = await page.evaluate(async () => { const c = document.createElement('canvas'); c.width = 60; c.height = 40; const x = c.getContext('2d'); x.drawImage(document.getElementById('v3canvas'), 0, 0, 60, 40); const d = x.getImageData(0, 0, 60, 40).data; let s = 0, dk = 0; for (let i = 0; i < d.length; i += 4) { const l = (d[i] + d[i + 1] + d[i + 2]) / 3; s += l; if (l < 3) dk++; } return { mean: s / 2400, dark: dk / 2400 }; });
  T.ok(c.mean > 60 && c.mean < 215 && c.dark < .05, 'attēls nav melns vai pārgaismots', c);
  await page.evaluate(() => { const s = document.getElementById('v3rLight'); s.value = 'vakars'; s.dispatchEvent(new Event('change')); }); await wait();
  T.ok(await pix() !== b, 'gaismas maiņa maina attēlu');
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 100000 }), page.evaluate(() => document.getElementById('v3rSave').click())]);
  const buf = require('fs').readFileSync(await d.path()); let w = 0, h = 0; for (let i = 2; i < buf.length;) { const k = buf[i + 1], l = buf.readUInt16BE(i + 2); if (k === 0xC0 || k === 0xC2) { h = buf.readUInt16BE(i + 5); w = buf.readUInt16BE(i + 7); break; } i += 2 + l; }
  T.ok(/_vakars\.jpg$/.test(d.suggestedFilename()) && w === 2400 && h === 1600, 'saglabā 2400×1600 JPG', [d.suggestedFilename(), w, h]);
  await page.waitForFunction(() => !document.getElementById('v3rSave').disabled);
  const s = await page.evaluate(async () => { const o = await window.MM_VIZ3D.snap(['peleks']); return { size: o[0].blob.size, real: window.MM_VIZ3D.state.real }; });
  T.ok(s.size > 5000 && s.real === true, 'arhīva momentuzņēmums no tehniskā skata, režīms paliek', s);
  await press(0); await page.waitForTimeout(400);
  T.ok(await pix() === a, 'tehniskais skats pēc atgriešanās pikselis pikselī tāds pats');
  T.ok(JSON.stringify(await T.model(page)) === m0, 'modelis nav mainīts');
  await page.evaluate(() => document.querySelector('#v3mode button[data-k="1"]').click());
  T.ok(await page.evaluate(() => document.getElementById('v3real').hidden && document.getElementById('v3rBox').hidden), 'karkasa režīmā reālistiskais slēdzis paslēpts');
  await browser.close(); T.done(errs);
})();
