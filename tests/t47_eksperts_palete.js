// Eksperta panelis (vērtējums, režīms, atradumi), komandu palete (Ctrl+K), Ctrl+S, globālie iestatījumi blakus atlasītajam logam.
// Analīzi rēķina bot/eksperts.py; testā to izsauc python un iedod lapai caur window.MM_EKSPERTS (kā serveris /api/eksperts).
const T = require('./lib');
const { execFileSync } = require('child_process');
const path = require('path');
(async () => {
  const mp = path.join(T.ROOT, 'MĀJAS', '100m2', 'MM-100-01', 'model.json');
  const html = T.build(mp);
  const py = process.platform === 'win32' ? 'python' : 'python3';
  const analize = (m, rz) => JSON.parse(execFileSync(py, ['-c', 'import sys,json; sys.path.insert(0,"bot"); import eksperts; print(json.dumps(eksperts.analize(json.load(sys.stdin), sys.argv[1]), ensure_ascii=False))', rz],
    { cwd: T.ROOT, input: JSON.stringify(m), env: Object.assign({}, process.env, { PYTHONIOENCODING: 'utf-8' }) }).toString());
  const { chromium } = (() => { try { return require('playwright'); } catch (_) { return require('/opt/node22/lib/node_modules/playwright'); } })();
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1600, height: 950 } });
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  let calls = [];
  await page.exposeFunction('__eks', (m, rz) => { calls.push(rz); return analize(m, rz); });
  await page.addInitScript(() => { window.MM_EKSPERTS = (m, rz) => window.__eks(m, rz); localStorage.setItem('mmEksOpen', '1'); });
  await page.goto('file://' + html); await T.ready(page);
  await page.waitForFunction(() => window.MMEKS && window.MMEKS.data(), null, { timeout: 15000 });
  const d0 = await page.evaluate(() => window.MMEKS.data());
  T.ok(d0.rezims === 'standarts' && d0.punkti >= 0 && d0.punkti <= 100, 'eksperta vērtējums standarta režīmā', d0.kopsavilkums);
  T.ok(await page.evaluate(() => { const b = document.getElementById('eksBadge'); return !b.hidden && +b.textContent >= 0; }), 'sadaļas virsrakstā punktu nozīmīte');
  T.ok(await page.locator('#eksPane .ekcat > div').count() === 7, '7 kategorijas ar joslām');
  await page.click('#trTabs [data-tt="parb"]');   // eksperts ir cilnē Pārbaude
  // režīma maiņa: projekts.plan_rezims, atsaucama, vērtējums pārrēķinās komfortā
  await page.click('#eksPane .ekseg button[data-rz="komforts"]');
  await page.waitForFunction(() => (window.MMEKS.data() || {}).rezims === 'komforts', null, { timeout: 15000 });
  const m1 = await T.model(page);
  T.ok((m1.projekts || {}).plan_rezims === 'komforts', 'režīms saglabājas modelī (projekts.plan_rezims)');
  T.ok(await page.evaluate(() => document.querySelector('#eksPane .ekseg button[data-rz="komforts"]').getAttribute('aria-pressed') === 'true'), 'komforta poga ieslēgta');
  await page.keyboard.press('Control+z'); await T.ready(page);
  T.ok(!((await T.model(page)).projekts || {}).plan_rezims, 'Ctrl+Z atgriež standarta režīmu');
  // atradums ar telpu: klikšķis atlasa telpu
  const li = page.locator('#eksPane li[data-ri]').first();
  if (await li.count()) { const ri = +(await li.getAttribute('data-ri')); await li.click(); await page.waitForTimeout(300); const s = await T.sel(page); T.ok(s && s.k === 'stamp' && s.i === ri, 'atradums atlasa telpu rasējumā', s); }
  else T.ok(true, 'nav atradumu ar telpu');
  await page.keyboard.press('Escape');
  // komandu palete
  await page.keyboard.press('Control+k'); await page.waitForSelector('#cmdk input');
  T.ok(await page.evaluate(() => document.activeElement && document.activeElement.closest('#cmdk') !== null), 'Ctrl+K atver paleti ar fokusu meklēšanā');
  await page.keyboard.type('logs');
  const first = await page.locator('#cmdk li[aria-selected="true"]').innerText();
  T.ok(/Logs/.test(first), 'meklēšana "logs" pirmais ir rīks Logs', first);
  await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  T.ok(await page.evaluate(() => !document.getElementById('cmdk')), 'Enter aizver paleti');
  T.ok(await page.evaluate(() => { return !!document.querySelector('#rail button.on[data-id="G_win"]'); }), 'logu rīks ieslēgts no paletes');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+k'); await page.waitForSelector('#cmdk input'); await page.keyboard.type('pirag'); await page.waitForTimeout(100);
  T.ok(/Konstrukcijas/.test(await page.locator('#cmdk li[aria-selected="true"]').innerText()), 'palete atrod Māja › Konstrukcijas (pīrāgi)');
  await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  T.ok(await page.evaluate(() => document.querySelector('details.tr[data-pane="house"]').open), 'iestatījuma komanda atver Māja sadaļu');
  T.ok((await page.evaluate(() => window.MMCMD.items().filter(x => x.g === 'Ievietot').length)) > 5, 'palete ietver mēbeļu bibliotēku');
  // globālie iestatījumi blakus atlasītajam logam
  await page.evaluate(() => window.MMAPI.select({ k: 'win', i: 0 })); await page.waitForTimeout(400);
  T.ok(await page.evaluate(() => { const g = document.querySelector('#ctxPin .group.ctxhl'); return !!g && /Visi logi/.test(g.textContent) && !!document.querySelector('#ctxPin .ctxchip') && document.querySelector('details.tr[data-pane="house"]').open; }), 'atlasot logu, Mājas paneļa augšā piesprausts "Visi logi" (globāli)');
  T.ok(await page.evaluate(() => ['Logu aplodas', 'Palodzes', 'Ailu odere (iekšpuse)'].every(n => document.querySelector(`#ctxPin [data-lab="${n}"]`))), 'piespraudē arī logu krāsas, palodzes un odere');
  { const p0 = await page.evaluate(() => JSON.stringify(window.MMAPI.model().projekts || {}));
    await page.evaluate(() => { const s = document.querySelector('#ctxPin [data-lab="Ailu odere (iekšpuse)"]'); const sel = s.tagName === 'SELECT' ? s : s.closest('label').querySelector('select'); sel.selectedIndex = (sel.selectedIndex + 1) % sel.options.length; sel.dispatchEvent(new Event('change', { bubbles: true })); });
    await page.waitForTimeout(300);
    T.ok(await page.evaluate(p0 => JSON.stringify(window.MMAPI.model().projekts || {}) !== p0, p0) && await page.$('#ctxPin'), 'piespraudes iestatījums maina modeli, piesprauda paliek'); }
  await page.evaluate(() => window.MMAPI.select(null)); await page.waitForTimeout(200);
  T.ok(await page.evaluate(() => !document.querySelector('#ctxPin') && [...document.querySelectorAll('#mats .group > .cap')].some(c => c.textContent.trim() === 'Visi logi')), 'atceļot atlasi, "Visi logi" atgriežas savā vietā');
  await page.evaluate(() => window.MMAPI.select(null)); await page.waitForTimeout(200);
  // Ctrl+S: saglabāšana (bezsaistē statuss mainās uz "Saglabāts …")
  await page.evaluate(() => { const n = JSON.parse(JSON.stringify(window.MMAPI.model())); n.projekts.plan_rezims = 'taupiba'; window.MMAPI.commit(n); });
  await page.keyboard.press('Control+s'); await page.waitForTimeout(600);
  T.ok(/Saglab/.test(await page.evaluate(() => document.getElementById('status').textContent)), 'Ctrl+S saglabā');
  T.ok(calls.length >= 2, 'vērtējums pārrēķināts pēc izmaiņām', calls.length);
  await browser.close();
  T.done(errs);
})().catch(e => { console.error(e); process.exit(1); });
