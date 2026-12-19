// Starpsienu mezgli: pārbīde neatstāj baltas kastītes krustojumā; "Savienot sienas" T / L / X (precīzi, bez pakāpiena, atdalītais gabals pāriet pareizajai telpai);
// dzēšana X mezglā dzēš tikai klikšķināto pusi; karkasā X mezglā viena siena dalās
const T = require('./lib'); const path = require('path'); const { execFileSync } = require('child_process');
const base = path.join(__dirname, 'modeli', 'lievenis-stabi.json');
const clean = rooms => m => { m.rooms = rooms; m.doors = []; m.windows = []; m.furniture = []; delete m.wallCuts; delete m.freeWalls; delete m.poly; delete m.porch; delete m.innerDims; m.terraces = []; m.posts = []; m.stampAt = {}; m.stampScale = {}; };
async function openRooms(rooms) { const o = await T.open(T.build(base, clean(rooms)), { width: 1600, height: 1150 }); await T.isoPlan(o.page); await o.page.keyboard.press('a'); return o; }
async function pick2(page, a, b) {
  await page.keyboard.press('a'); await T.click(page, 'plan', a[0], a[1]); await T.ready(page);
  await page.keyboard.down('Shift'); await T.click(page, 'plan', b[0], b[1]); await page.keyboard.up('Shift'); await T.ready(page);
}
async function join(page) { const fr = await T.live(page); await fr.evaluate(() => window.postMessage({ mmWallJoin: 1 }, '*')); await T.ready(page); }
const R = (m, n) => m.rooms.find(r => r.n === n).r;
(async () => {
  const errs = [];
  { // 1) šķērssienas pārbīde: vertikālās sienas posmi abpus jaunā T mezgla ir viena siena (agrāk krustojumā palika balta kastīte)
    const o = await openRooms([{ n: 'A', r: [[272.5, 272.5, 3000, 3000]] }, { n: 'B', r: [[272.5, 3400.5, 3000, 3363]] },
      { n: 'C', r: [[3400.5, 272.5, 4000, 2500]] }, { n: 'D', r: [[3400.5, 2900.5, 9400, 3863]] }, { n: 'F', r: [[7528.5, 272.5, 5272, 2500]] }]);
    T.ok((await T.holes(o.page)).length === 0, 'sākumā plānā nav caurumu');
    await T.click(o.page, 'plan', 1500, 3336); await T.drag(o.page, 'plan', 1500, 3336, 1500, 2864);
    const m = await T.model(o.page), a = R(m, 'A')[0];
    T.ok(a[3] < 2800, 'siena pārbīdīta', a);
    T.ok((await T.holes(o.page)).length === 0, 'pēc pārbīdes krustojumā nav baltas kastītes', await T.holes(o.page));
    errs.push(...o.errs); await o.browser.close();
  }
  { // 2) T: horizontālā siena 400 mm no vertikālās; Savienot -> gabals virs sienas pāriet augšējai telpai
    const o = await openRooms([{ n: 'Kreisā', r: [[272.5, 272.5, 3000, 6491]] }, { n: 'Augša', r: [[3800.5, 272.5, 9000, 2000]] },
      { n: 'Koridors', r: [[3400.5, 272.5, 400, 6491], [3800.5, 2400.5, 9000, 4363]] }]);
    await pick2(o.page, [11000, 2336], [3336, 5000]); await join(o.page);
    const m = await T.model(o.page);
    T.ok(R(m, 'Augša').length === 1 && R(m, 'Augša')[0].join() === [3400.5, 272.5, 9400, 2000].join(), 'augšējā telpa sniedzas līdz vertikālajai sienai', R(m, 'Augša'));
    T.ok(R(m, 'Koridors').every(q => q[1] >= 2400.5), 'koridorā nepaliek atdalīts gabals virs sienas', R(m, 'Koridors'));
    T.ok((await T.holes(o.page)).length === 0, 'T mezglā nav caurumu');
    errs.push(...o.errs); await o.browser.close();
  }
  { // 3) L stūris: abas sienas pagarinās precīzi līdz otras sienas tālajai virsmai (bez 10 mm noapaļošanas pakāpiena)
    const o = await openRooms([{ n: 'A', r: [[272.5, 272.5, 2727.5, 2727.5]] }, { n: 'B', r: [[3128, 272.5, 9672.5, 2199.5]] },
      { n: 'C', r: [[272.5, 3128, 2199.5, 3635.5]] }, { n: 'K', r: [[3000, 2600, 9800.5, 4163.5], [2600, 3000, 400, 3763.5]] }]);
    await pick2(o.page, [3064, 1000], [1000, 3064]); await join(o.page);
    const m = await T.model(o.page), ys = R(m, 'K').flatMap(q => [q[1], q[1] + q[3]]);
    T.ok(ys.includes(3128) && !ys.some(y => y > 3100 && y < 3200 && y !== 3128), 'stūrī malas tieši 3128 (nav 3130)', R(m, 'K'));
    T.ok((await T.holes(o.page)).length === 0, 'L stūrī nav caurumu');
    errs.push(...o.errs); await o.browser.close();
  }
  { // 4) X ar 40 mm nobīdi: pēc Savienot labā horizontālā izlīdzinās ar kreiso (viens krusts, nav pakāpiena)
    const o = await openRooms([{ n: 'KA', r: [[272.5, 272.5, 4727.5, 2727.5]] }, { n: 'KL', r: [[272.5, 3128, 4727.5, 3635.5]] },
      { n: 'LA', r: [[5528, 272.5, 7272.5, 2767.5]] }, { n: 'LL', r: [[5128, 3168, 7672.5, 3595.5], [5128, 272.5, 400, 2895.5]] }]);
    await pick2(o.page, [9000, 3104], [5064, 1500]); await join(o.page);
    const m = await T.model(o.page);
    T.ok(R(m, 'LA').length === 1 && R(m, 'LA')[0][1] + R(m, 'LA')[0][3] === 3000 && R(m, 'LL').length === 1 && R(m, 'LL')[0][1] === 3128, 'X mezgls izlīdzināts (labās telpas malas 3000 / 3128)', { LA: R(m, 'LA'), LL: R(m, 'LL') });
    T.ok((await T.holes(o.page)).length === 0, 'X mezglā nav caurumu');
    errs.push(...o.errs); await o.browser.close();
  }
  { // 5) dzēšana X mezglā: Delete uz labās horizontālās dzēš tikai to (līdz krustojumam), kreisā paliek
    const o = await openRooms([{ n: 'KA', r: [[272.5, 272.5, 4727.5, 2727.5]] }, { n: 'KL', r: [[272.5, 3128, 4727.5, 3635.5]] },
      { n: 'LA', r: [[5128, 272.5, 7672.5, 2727.5]] }, { n: 'LL', r: [[5128, 3128, 7672.5, 3635.5]] }]);
    await T.click(o.page, 'plan', 9000, 3064); await T.ready(o.page); await o.page.keyboard.press('Delete'); await T.ready(o.page);
    const m = await T.model(o.page), h = (m.freeWalls || []).filter(f => f[4] === 'h');   // V2: starpsienas ir brīvās sienas
    T.ok(h.length === 1 && h[0][0] < 300 && h[0][0] + h[0][2] >= 5127 && h[0][0] + h[0][2] <= 5130, 'dzēsta tikai labā puse', m.freeWalls);
    errs.push(...o.errs); await o.browser.close();
  }
  { // 5b) siena turpinās abpus T mezgla: klikšķis uz apakšējās daļas atlasa visu līniju, pārbīde pārbīda abas daļas (viena siena)
    const o = await openRooms([{ n: 'Kreisā', r: [[272.5, 272.5, 3000, 6491]] }, { n: 'Augša', r: [[3400.5, 272.5, 9400, 2000]] }, { n: 'Koridors', r: [[3400.5, 2400.5, 9400, 4363]] }]);
    await T.click(o.page, 'plan', 3336, 5000); await T.ready(o.page);
    const s = await T.sel(o.page); T.ok(s && s.w && s.w.v0 < 300 && s.w.v1 > 6700, 'atlasīta visa siena pāri T mezglam', s && s.w);
    await T.drag(o.page, 'plan', 3336, 5000, 3636, 5000);
    const m = await T.model(o.page), a = R(m, 'Augša')[0][0], k = R(m, 'Koridors')[0][0];
    T.ok(a === k && a > 3500, 'abas daļas pārbīdītas kopā', { Augša: a, Koridors: k });
    errs.push(...o.errs); await o.browser.close();
  }
  { // 6) karkass: X mezglā horizontālā iet cauri, vertikālā dalās divos paneļos (agrāk abas gāja cauri un krustojās)
    const py = process.platform === 'win32' ? 'python' : 'python3';
    const code = "import json,sys,copy\nsys.path.insert(0,'.')\nimport karkass\nm=json.load(open(sys.argv[1],encoding='utf-8'))\n" +
      "for k in ['doors','windows','furniture']: m[k]=[]\nfor k in ['wallCuts','freeWalls','porch']: m.pop(k,None)\nm['terraces']=[]; m['posts']=[]\n" +
      "m['rooms']=[{'n':'KA','r':[[272.5,272.5,4727.5,2727.5]]},{'n':'KL','r':[[272.5,3128,4727.5,3635.5]]},{'n':'LA','r':[[5128,272.5,7672.5,2727.5]]},{'n':'LL','r':[[5128,3128,7672.5,3635.5]]}]\n" +
      "r=karkass.generate(m)\nprint(json.dumps([list(p.axis) for p in r['paneli'] if p.kind=='starpsiena']))";
    const ax = JSON.parse(execFileSync(py, ['-c', code, base], { cwd: path.join(T.ROOT, 'bot'), env: Object.assign({}, process.env, { PYTHONIOENCODING: 'utf-8' }) }).toString().trim().split('\n').pop());
    const hz = ax.filter(a => a[0]), vt = ax.filter(a => !a[0]);
    T.ok(hz.length === 1 && vt.length === 2 && vt.every(a => a[3] <= 3064 - 20 || a[2] >= 3064 + 20), 'karkass: X mezglā vertikālā siena dalīta pie horizontālās', ax);
    // spraugu, ko daļēji aizpilda telpas taisnstūris (dzēsta zona), karkass par sienu neuzskata (agrāk tur palika spoku panelis)
    const code2 = code.replace(/m\['rooms'\]=\[.*\]\n/, "m['rooms']=[{'n':'A','r':[[272.5,272.5,2200,1300],[272.5,1700.5,2200,1500],[272.5,1572.5,1100,128]]},{'n':'C','r':[[2600.5,272.5,10200,6491]]}]\n");
    const ax2 = JSON.parse(execFileSync(py, ['-c', code2, base], { cwd: path.join(T.ROOT, 'bot'), env: Object.assign({}, process.env, { PYTHONIOENCODING: 'utf-8' }) }).toString().trim().split('\n').pop());
    const h2 = ax2.filter(a => a[0]);
    T.ok(h2.length === 1 && h2[0][2] >= 1300, 'karkass: aizpildītā spraugas daļā nav sienas (siena tikai no 1372)', ax2);
  }
  T.done(errs);
})().catch(e => { console.error(e); process.exit(1); });
