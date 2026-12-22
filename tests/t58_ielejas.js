// T un U mājas: jumts ar ielejām (JS un Python dod to pašu), pārkare redzama fasādēs, 3D bez kļūdām, ražošanas karkass un tāme sader
const T = require('./lib'); const path = require('path'), fs = require('fs'), os = require('os'), { execFileSync } = require('child_process');
const M = path.join(T.ROOT, 'MĀJAS', '100m2', 'MM-100-01', 'model.json'), W = 14000, D = 11000;
const F = { t: [[0, 0], [W, 0], [W, 6000], [9500, 6000], [9500, D], [4500, D], [4500, 6000], [0, 6000]], u: [[0, 0], [W, 0], [W, D], [9500, D], [9500, 6000], [4500, 6000], [4500, D], [0, D]],
  plus: [[0, 3000], [4500, 3000], [4500, 0], [8500, 0], [8500, 3000], [W, 3000], [W, 8000], [8500, 8000], [8500, D], [4500, D], [4500, 8000], [0, 8000]] };
const set = (m, P, ov) => { Object.assign(m, { W, D, poly: P, rooms: [{ n: 'Telpa 1', en: 'Room 1', r: [[4800, 3500, 3000, 2000]] }], doors: [], windows: [], furniture: [], gableWins: [], stampAt: {}, stampScale: {}, levelAt: [5000, 4000], axes: { x: [[0, '1'], [W, '2']], y: [[0, 'A'], [D, 'B']] } }); delete m.loft; delete m.recess;
  m.jumts = { forma: 'divslipju', pitch: 30, ov, eave: 2700, L: true }; delete m.projekts.pamati; };
(async () => {
  const R = new Function(fs.readFileSync(path.join(T.ROOT, 'bot', 'sablons', 'mm-roofl.js'), 'utf8') + ';return { roofL, roofLGrid, roofWingsBig };')();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'iel-')), pts = [...Array(80)].map((_, i) => [(i * 1733) % W, (i * 977) % D]);
  for (const [k, n] of [['t', 1], ['u', 2], ['plus', 2]]) {
    const m = JSON.parse(fs.readFileSync(M, 'utf8')); set(m, F[k], 400); const r = R.roofL(m); fs.writeFileSync(path.join(dir, k + '.json'), JSON.stringify(m));
    T.ok(r && r.sparni === n && r.slopes.length === 2 + 2 * n, k + ': galvenā jumta un spārnu slīpnes', r && r.slopes.length);
    const py = JSON.parse(execFileSync('python3', ['-c', `import sys,json
sys.path.insert(0,sys.argv[1]); import karkass as K, tame as T
m=json.load(open(sys.argv[2])); g=K.generate(m); r=g['jumts']; s=T.stock_plan(m,g); t=T.compute(m,g)
print(json.dumps({'z':[r['z'](x,y) for x,y in json.loads(sys.argv[3])],'n':len(r['planes']),'tm':[sum(q[2] for q in s),t['kokmateriali'][0]],'fl':sum((p['box'][2]-p['box'][0])*(p['box'][3]-p['box'][1]) for p in K.floor_panels(m,g)[0])/1e6}))`, path.join(T.ROOT, 'bot'), path.join(dir, k + '.json'), JSON.stringify(pts)], { encoding: 'utf8' }));
    T.ok(py.n === r.slopes.length && py.z.every((z, i) => Math.abs(z - r.z(...pts[i])) < .01), k + ': karkass un redaktors rēķina vienu jumtu');
    T.ok(Math.abs(py.tm[0] - py.tm[1]) < 1.5, k + ': pirkšanas saraksts sakrīt ar tāmi (tm)', py.tm);
    const A = Math.abs(F[k].reduce((s, p, i) => { const q = F[k][(i + 1) % F[k].length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2e6; T.ok(py.fl < A && py.fl > A * .955, k + ': grīdas paneļi tikai pa mājas kontūru', [py.fl, A]);
    const pf = R.roofLGrid(m).prof; T.ok(['south', 'north', 'west', 'east'].every(s => pf[s].edge[0][0] === -400), k + ': pārkare fasāžu profilā');
  }
  T.ok(!R.roofWingsBig({ W, D, poly: [[0, 0], [W, 0], [W, D], [8000, D], [8000, D - 1500], [6000, D - 1500], [6000, D], [0, D]] }), 'ieejas robs nav spārni');
  const html = T.build(M, m => set(m, F.u, 400)), { browser, page, errs } = await T.open(html), fr = await T.live(page);
  const lab = await page.evaluate(() => [...document.querySelectorAll('label')].some(l => /Ielejas starp korpusiem/.test(l.textContent))); T.ok(lab, 'panelī izvēle „Ielejas starp korpusiem”');
  await page.click('#bTop3d'); await page.waitForTimeout(1200); T.ok(await page.locator('#v3canvas').isVisible(), '3D atveras');
  await browser.close(); T.done(errs);
})();
