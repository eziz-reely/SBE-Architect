// 3D skats: loga izmēra maiņas rokturi (4 malas) un staba atlase + pārvietošana ar taustiņiem
const T = require('./lib'); const path = require('path');
(async () => {
  const html = T.build(path.join(__dirname, 'modeli', 'lievenis-stabi.json'));
  const { browser, page, errs } = await T.open(html);
  await page.click('#bTop3d'); await page.waitForTimeout(900);
  // 1) izvēlas logu 3D skatā -> parādās 4 oranži rokturi (l, r, t, b) uz V.scene (ārpus V.grp)
  const gInfo = await page.evaluate(() => {
    const V = window.MM_VIZ3D.state;
    const wm = V.picks.find(p => p.userData.ref && p.userData.ref.k === 'win');
    const c = wm.geometry.boundingBox || (wm.geometry.computeBoundingBox(), wm.geometry.boundingBox);
    const mid = c.getCenter(new window.THREE.Vector3()).applyMatrix4(wm.matrixWorld).project(V.cam);
    return { hasWin: !!wm, sx: (mid.x + 1) / 2, sy: (1 - mid.y) / 2 };
  });
  T.ok(gInfo.hasWin, '3D skatā atrasts logs');
  const bb = await page.locator('#v3canvas').boundingBox();
  await page.mouse.click(bb.x + bb.width * gInfo.sx, bb.y + bb.height * gInfo.sy);
  await page.waitForTimeout(300);
  const giz = await page.evaluate(() => {
    const V = window.MM_VIZ3D.state;
    return {
      picked: V.picked && V.picked.userData.ref,
      edges: V.gizmo ? V.gizmo.children.map(c => c.userData.handle && c.userData.handle.edge) : [],
      outsideGrp: V.gizmo ? V.gizmo.parent === V.scene && V.gizmo.parent !== V.grp : false,
    };
  });
  T.ok(giz.picked && giz.picked.k === 'win', 'logs izvēlēts 3D skatā', giz.picked);
  T.ok(giz.edges.join(',') === 'l,r,t,b' && giz.outsideGrp, 'parādās 4 izmēra rokturi (l,r,t,b) ārpus ēkas grupas', giz);

  // 2) izvēlas stabu 3D skatā un pabīda ar bultiņu + maina augstumu ar PageUp
  const p0 = (await T.model(page)).posts[0];
  const pPos = await page.evaluate(() => {
    const V = window.MM_VIZ3D.state;
    const pm = V.picks.find(p => p.userData.ref && p.userData.ref.k === 'post');
    if (!pm) return null;
    const pt = pm.position.clone().project(V.cam);
    return { sx: (pt.x + 1) / 2, sy: (1 - pt.y) / 2, idx: pm.userData.ref.i };
  });
  T.ok(!!pPos, 'stabs iekļauts 3D atlasāmajos objektos', pPos);
  await page.mouse.click(bb.x + bb.width * pPos.sx, bb.y + bb.height * pPos.sy);
  await page.waitForTimeout(250);
  await page.keyboard.press('Shift+ArrowRight'); await page.waitForTimeout(300);
  await page.keyboard.press('PageUp'); await page.waitForTimeout(300);
  const p1 = (await T.model(page)).posts[pPos.idx];
  T.ok(p1.x === p0.x + 100, '3D stabs pabīdīts par +100 mm ar Shift+ArrowRight', [p0.x, p1.x]);
  T.ok((+p1.h || 0) > (+p0.h || 0), '3D staba augstums palielināts ar PageUp', [p0.h, p1.h]);
  await browser.close(); T.done(errs);
})();
