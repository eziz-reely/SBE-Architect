// Vizualizācija ir brīvs slānis: ieliekot, velkot, mainot izmēru vai dzēšot bildi, rasējumi nekust; jauna bilde nostājas tukšā vietā
const T = require('./lib');
const path = require('path'), fs = require('fs'), os = require('os');
(async () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="1344" height="408"><rect width="1344" height="408" fill="#567"/></svg>';
  const img = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'viz-')), 'b.svg'); fs.writeFileSync(img, svg);
  const src = 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
  const mp = process.argv[2] || path.join(T.ROOT, 'MĀJAS', '25m2', 'MM-25-01', 'model.json');
  const E = ['plan', 'loft', 'fas_south', 'fas_west', 'fas_north', 'fas_east', 'griez', 'expl', 'mat'];
  const state = async page => (await T.live(page)).evaluate(() => {
    const sv = document.querySelector('svg.a3'), R = sv.getBoundingClientRect(), k = R.width / sv.viewBox.baseVal.width, vg = sv.querySelector('g[data-block="viz-sheet"]');
    const box = e => { const r = e.getBoundingClientRect(); return [(r.left - R.left) / k, (r.top - R.top) / k, r.width / k, r.height / k].map(q => Math.round(q * 10) / 10); };
    const blocks = {}; sv.querySelectorAll(':scope > g[data-block], :scope > g[data-tbl]').forEach(g => { if (g !== vg) blocks[g.dataset.block || g.dataset.tbl] = g.getAttribute('transform') + box(g); });
    const v = vg && box(vg.querySelector('image'));
    const bad = v ? [...sv.querySelectorAll('text')].filter(t => !vg.contains(t)).filter(t => { const [x, y, w, h] = box(t); return w && x < v[0] + v[2] - 1 && x + w > v[0] + 1 && y < v[1] + v[3] - 1 && y + h > v[1] + 1; }).length : -1;
    return { b: JSON.stringify(blocks), n: Object.keys(blocks).length, v, bad, tb: sv.getAttribute('data-tbounds').split(',').map(Number) };
  });
  const near = (a, b, e = 1.2) => Math.abs(a - b) <= e;
  for (const merogs of [75, 'auto']) {
    const html = T.build(mp, m => { const P = m.projekts = m.projekts || {}, K = P.kompozicija = Object.assign({ on: true, orient: 'p', tpos: 'r', elementi: E }, P.kompozicija, { merogs }); K.elementi = K.elementi.filter(x => x !== 'viz'); delete K.viz; });
    const { browser, page, errs } = await T.open(html, { width: 1600, height: 1400 });
    const box = async () => (await (await T.live(page)).$('g[data-block="viz-sheet"] image')).boundingBox();
    const drag = async (x, y, dx, dy) => { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y + dy, { steps: 6 }); await page.mouse.up(); await T.ready(page); };
    await page.evaluate(() => window.MMAPI.commit(JSON.parse(JSON.stringify(window.MMAPI.model())))); await T.ready(page);   // pirmais labojums sakārto modeli (asis); tas nav bildes dēļ
    const a = await state(page);
    await page.setInputFiles('#kmFile', img); await page.waitForTimeout(300); await T.ready(page);
    const b = await state(page), t = `[1:${merogs}] `;
    T.ok(a.n > 5 && b.b === a.b, t + 'ieliekot bildi, rasējumi paliek vietā', a.n);
    T.ok(b.v && b.bad === 0, t + 'jauna bilde stāv tukšā vietā', b.v);
    let q = await box(); await drag(q.x + q.width / 2, q.y + q.height / 2, 0, -260);
    const c = await state(page);
    T.ok(c.b === a.b && c.v[1] < b.v[1] - 20 && near(c.v[2], b.v[2]), t + 'velkot kust tikai bilde', c.v);
    q = await box(); await drag(q.x + q.width, q.y + q.height, -q.width / 3, -q.height / 3);
    const d = await state(page);
    T.ok(d.b === a.b && d.v[2] < c.v[2] * .8 && near(d.v[0], c.v[0]) && near(d.v[1], c.v[1]), t + 'stūris maina tikai bildes izmēru', d.v);
    q = await box(); await drag(q.x + q.width / 2, q.y + q.height / 2, 3000, 3000);
    const e = await state(page);
    T.ok(e.v[0] >= e.tb[0] - 1 && e.v[0] + e.v[2] <= e.tb[2] + 1 && e.v[1] + e.v[3] <= e.tb[3] + 1, t + 'bilde nepazūd ārpus rāmja', e.v);
    await page.evaluate(() => { const m = JSON.parse(JSON.stringify(window.MMAPI.model())); m.projekts.blkOff = Object.assign({}, m.projekts.blkOff, { materials: [3, -7] }); window.MMAPI.commit(m); }); await T.ready(page);
    const f = await state(page);
    T.ok(f.b !== a.b && String(f.v) === String(e.v), t + 'bīdot rasējumu, bilde paliek vietā', f.v);
    await page.evaluate(() => document.getElementById('kmVzDel').click()); await T.ready(page);
    const g = await state(page);
    T.ok(!g.v && g.b === f.b, t + 'dzēšot bildi, rasējumi paliek vietā');
    await browser.close(); if (errs.length) T.ok(false, t + 'lapas kļūdas', errs);
  }
  // vecs fails: bilde bez saglabātas vietas nostājas tukšā vietā
  const html = T.build(mp, m => { m.projekts = Object.assign({}, m.projekts, { blkOff: { 'viz-sheet': [17, 295] }, kompozicija: { on: true, orient: 'p', tpos: 'r', merogs: 'auto', elementi: E.concat('viz'), viz: { src, w: 1344, h: 408 } } }); });
  const { browser, page, errs } = await T.open(html, { width: 1600, height: 1400 });
  const o = await state(page); T.ok(o.v && o.bad === 0, 'vecs fails ar bildi atveras tīri', o.v);
  await browser.close(); T.done(errs);
})();
