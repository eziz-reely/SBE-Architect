// Vizualizācija: automātika neuzbrauc tekstiem; rokas pārbīde un izmērs paliek; pārējie bloki nepārkārtojas un nepazūd
const T = require('./lib');
const path = require('path');
(async () => {
  const src = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900"><rect width="1600" height="900" fill="#567"/></svg>');
  const mp = path.join(T.ROOT, 'MĀJAS', '100m2', 'MM-100-01', 'model.json');
  const html = T.build(mp, m => { m.projekts = m.projekts || {}; m.projekts.kompozicija = { elementi: ['plan', 'fas', 'griez', 'expl', 'mat', 'viz'], viz: { src, w: 1600, h: 900 } }; });
  const { browser, page, errs } = await T.open(html, { width: 1600, height: 1400 });
  const state = async () => (await T.live(page)).evaluate(() => {
    const sv = document.querySelector('svg.a3'), R = sv.getBoundingClientRect(), k = R.width / sv.viewBox.baseVal.width, vg = sv.querySelector('g[data-block="viz-sheet"]');
    const box = e => { const r = e.getBoundingClientRect(); return [(r.left - R.left) / k, (r.top - R.top) / k, r.width / k, r.height / k].map(Math.round); };
    const tb = sv.getAttribute('data-tbounds').split(',').map(Number);
    const blocks = {}; sv.querySelectorAll(':scope > g[data-block]').forEach(g => { if (g !== vg) blocks[g.dataset.block] = box(g); });
    const v = vg && box(vg.querySelector('image'));
    const bad = v ? [...sv.querySelectorAll('text')].filter(t => !vg.contains(t)).filter(t => { const [x, y, w, h] = box(t); return w && x < v[0] + v[2] - 1 && x + w > v[0] + 1 && y < v[1] + v[3] - 1 && y + h > v[1] + 1; }).length : -1;
    return { blocks, v, bad, tb };
  });
  const set = async p => { await page.evaluate(p => { const m = JSON.parse(JSON.stringify(window.MMAPI.model())); if (p.off) m.projekts.blkOff = p.off; if (p.bw) m.projekts.kompozicija.viz.bw = p.bw; window.MMAPI.commit(m); }, p); await T.ready(page); return state(); };
  const a = await state();
  T.ok(a.v && a.bad === 0, 'automātiski neuzbrauc tekstiem', a.v);
  const b = await set({ bw: 90 });
  T.ok(JSON.stringify(a.blocks) === JSON.stringify(b.blocks), 'mainot bildes izmēru, pārējie bloki paliek vietā', Object.keys(b.blocks));
  T.ok(b.v && Math.abs(b.v[2] - 90) <= 1, 'bilde ir prasītajā izmērā', b.v);
  const c = await set({ off: { 'viz-sheet': [10, 60] } });
  T.ok(c.v && Math.abs(c.v[1] - b.v[1] - 60) <= 1 && Math.abs(c.v[0] - b.v[0] - 10) <= 1, 'rokas pārbīde paliek, kā nolikta', { b: b.v, c: c.v });
  const inside = (bx, tb) => bx[0] >= tb[0] - 1 && bx[1] >= tb[1] - 1 && bx[0] + bx[2] <= tb[2] + 1 && bx[1] + bx[3] <= tb[3] + 1;
  const sec = Object.keys(a.blocks).find(k => k.startsWith('sec-'));
  const d = await set({ off: { [sec]: [400, 500], 'viz-sheet': [500, -500] } });
  T.ok(d.blocks[sec] && inside(d.blocks[sec], d.tb), 'aizvilkts griezums paliek lapā, ne zem rakstlauka', d.blocks[sec]);
  T.ok(d.v && inside(d.v, d.tb), 'aizvilkta bilde paliek lapā', d.v);
  // velk bildi ar peli: paliek tur, kur nolaista
  await set({ off: {} });
  const e = await state(), at = await T.pt(page, 'viz-sheet', 0, 0).catch(() => null);
  const bb = await (await (await T.live(page)).$('g[data-block="viz-sheet"] image')).boundingBox();
  await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.mouse.down();
  await page.mouse.move(bb.x + bb.width / 2 + 40, bb.y + bb.height / 2 + 40, { steps: 6 }); await page.mouse.up(); await T.ready(page);
  const f = await state();
  T.ok(f.v && (f.v[0] !== e.v[0] || f.v[1] !== e.v[1]), 'bildi var pārvilkt ar peli', { e: e.v, f: f.v });
  await browser.close(); T.done(errs);
})();
