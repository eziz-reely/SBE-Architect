// ---------- MM rasējuma redaktors: darbojas rasējuma lapā (iframe) ----------
// Lapu zīmē tas pats SBE/MM kods. Šis skripts tikai atrod logus, durvis, mēbeles un sienas, ļauj tās pārvilkt
// un nosūta izmainīto model.json vecākajai lapai, kura lapu pārbūvē.
(function () {
  const ED = window.MM_ED, M = ED.model, NS = "http://www.w3.org/2000/svg", ACC = "#d9480f";
  let capEd = null;   // sienu savienošana: vairākus soļus savāc vienā labojumā
  const post = m => { if (m.t === "edit" && m.model && m.model.wallCuts) { m.model.wallCuts = m.model.wallCuts.filter(c => c[3] - c[2] >= 20); if (!m.model.wallCuts.length) delete m.model.wallCuts; }   // [MM] noapaļošanas pārpalikumi (< 20 mm) nav izgriezumi
    if (capEd && (m.t === "edit" || m.t === "hint")) { if (m.t === "edit") capEd.push(m); return; } parent.postMessage(Object.assign({ mmEd: 1 }, m), "*"); };
  const clone = o => JSON.parse(JSON.stringify(o));
  const r10 = v => Math.round(v / 10) * 10;
  const T = (() => { const t = Math.min(...(M.rooms || []).flatMap(r => r.r.map(q => q[0]))); return isFinite(t) ? t : (window.__TGEO || 283.5); })();   // ārsienas biezums (bez zonām: no ārsienas pīrāga)
  const SNAP = 60, MIN_ROOM_WIDTH_MM = 600, MINR = MIN_ROOM_WIDTH_MM, GWB = ED.gwBase || 0;      // mēbele pielīp sienai tuvāk par 150 mm; telpa ne šaurāka par MIN_ROOM_WIDTH_MM
  let sel = ED.sel || null, drag = null, clip = ED.clip || null, pick = ED.pick || null, pickMode = !!(ED.pick && ED.pickOn), loftGhost = !!ED.loftGhost, karGhost = !!ED.karGhost, karData = ED.karData || null, lvlAll = !!ED.lvlAll;   // loftGhost: 1. stāva starpsienas mansardā; karGhost: 1. stāva karkass (statņi, kastes, ailu pielipšana)
  { const st = document.createElement("style"); st.textContent = "body{-webkit-user-select:none;user-select:none;touch-action:none}"; document.head.appendChild(st); }

  const sheet = () => document.querySelector("svg.a3");
  const lv = (l, X = M) => (l === "loft" ? X.loft : X);
  // automātiskās mērķēdes [ass, novietojums]; mansards tās manto no 1. stāva, līdz to labo
  const idims = (l, X = M) => lv(l, X).innerDims || (l === "loft" ? X.innerDims : null);
  const idimsOwn = (l, N) => { const L = lv(l, N); if (!L.innerDims) L.innerDims = JSON.parse(JSON.stringify(N.innerDims || [])); return L.innerDims; };
  // mēra līnija pielīp citu tās pašas ass mēru līnijai (viena ķēde vienā taisnē)
  // pielipšanas rādiuss ekrāna pikseļos (tuvinot rādiuss mazinās, lai var uzlikt mēru precīzi uz sienas iekšpusi)
  function pxmm(l, px, cap) {
    try {
      const b = blocks().find(q => q.type === "plan" && q.lv === (l === "loft" ? "loft" : "main")), t = b && tr(b.g), sv = b && (b.g.ownerSVGElement || sheet());
      if (!t || !sv) return cap;
      const pxPerMm = t.k * sv.getBoundingClientRect().width / (sv.viewBox.baseVal.width || 297);
      return Math.min(cap, Math.max(6, px / pxPerMm));
    } catch (_) { return cap; }
  }
  function snapAt(l, axis, v, self, rad) {
    if (rad == null) rad = pxmm(l, 14, 320);
    const c = []; (idims(l) || []).forEach((d, i) => { if (d[0] === axis && !(self && self.k === "idim" && self.i === i)) c.push(d[1]); });
    (lv(l).userDims || []).forEach((d, i) => { if (d[0] === axis && !(self && self.k === "dim" && self.i === i)) c.push(d[1]); });
    // arī automātisko ārējo ķēžu līnijas (tās pašas ass): jauns mērs pielīp augšējai/apakšējai/sānu mērķēdei
    const cc = [], bk = document.querySelector("svg.a3 g[data-block=" + (l === "loft" ? "loft" : "plan") + "]");
    if (bk) bk.querySelectorAll("[data-chain]").forEach(e => { const q = e.getAttribute("data-chain").split(":"); if (q[0] === axis && !isNaN(+q[1])) cc.push(+q[1]); });
    let best = null; c.forEach(t => { if (Math.abs(t - v) < rad && (best == null || Math.abs(t - v) < Math.abs(best - v))) best = t; });
    cc.forEach(t => { if (Math.abs(t - v) < pxmm(l, 26, 700) && (best == null || Math.abs(t - v) < Math.abs(best - v))) best = t; });   // ārējās ķēdes: lielāks rādiuss, jo mēru nevar uzlikt tālu no plāna
    return best != null ? { v: best, hit: true } : { v: r10(v), hit: false };
  }
  const tr = g => { const m = /translate\(([-\d.e]+)[ ,]+([-\d.e]+)\)\s*scale\(([-\d.e]+)\)/.exec(g.getAttribute("transform") || ""); return m ? { tx: +m[1], ty: +m[2], k: +m[3] } : null; };
  function toLocal(g, cx, cy) {
    const sv = g.ownerSVGElement || sheet(), r = sv.getBoundingClientRect(), b = tr(g), vb = sv.viewBox.baseVal, vw = vb.width || 297, vh = vb.height || 420;
    return [((cx - r.left) / r.width * vw - b.tx) / b.k, ((cy - r.top) / r.height * vh - b.ty) / b.k];
  }
  // rokturu izmērs ekrānā nemainās, lai cik tuvināts: 1 vienība ≈ 4 px
  const wSide = (v, w) => (typeof w.side === "string" && w.side) || (w.o === "v" && w.x < 600 ? "west" : w.o === "v" && w.x > v.W - 600 ? "east" : null) || (w.o === "v" && w.out ? (w.out < 0 ? "west" : "east") : null) || (w.o === "h" ? (w.y < v.D / 2 && !w.porch ? "north" : "south") : (w.x < v.W / 2 ? "west" : "east"));   // loga fasādes puse arī vecajiem logiem bez side (kā zīmējumā)
  const ek = bl => { const sv = bl.g.ownerSVGElement || sheet(); return tr(bl.g).k * (sv.getBoundingClientRect().width / (sv.viewBox.baseVal.width || 297)) / 4; };
  const MP = () => (window.MODEL_SHEET ? "" : "ar:");   // fasāžu nobīdes atsevišķi Skicei un AR
  const blocks = () => {
    const sv = sheet(), out = [];
    const p = sv.querySelector("g[data-block=plan][transform]"); if (p) out.push({ g: p, type: "plan", lv: "main" });
    const l = sv.querySelector("g[data-block=loft]"); if (l && M.loft) out.push({ g: l, type: "plan", lv: "loft" });
    document.querySelectorAll("svg.a3 g[data-block^=elev-]").forEach(g => out.push({ g, type: "elev", side: g.getAttribute("data-block").slice(5) }));
    return out;
  };
  const span = side => (side === "east" || side === "west" ? M.D : M.W);
  const mapU = (side, a) => (side === "north" ? M.W - a : side === "east" ? M.D - a : a);
  const sgn = side => (side === "north" || side === "east" ? -1 : 1);
  function mergeBoxes(B) {   // vienas telpas taisnstūri ar kopīgu pilnu malu (bez sienas starp tiem) = viens taisnstūris: mēbeles un snap redz īsto sienu
    B = B.map(b => b.slice()); let ch = true;
    while (ch) { ch = false;
      for (let i = 0; i < B.length && !ch; i++) for (let j = i + 1; j < B.length; j++) { const a = B[i], b = B[j], e = (u, v) => Math.abs(u - v) < 1;
        if ((e(a[0], b[0]) && e(a[2], b[2]) && (e(a[3], b[1]) || e(b[3], a[1]))) || (e(a[1], b[1]) && e(a[3], b[3]) && (e(a[2], b[0]) || e(b[2], a[0])))) {
          B[i] = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]; B.splice(j, 1); ch = true; break; } } }
    return B;
  }
  const rects = (l, X = M) => (lv(l, X).rooms || []).flatMap(rm => mergeBoxes(rm.r.map(q => [q[0], q[1], q[0] + q[2], q[1] + q[3]])));

  // furniture: rendered bbox per model entry (one model entry can draw several shapes)
  function furnBoxes(bl) {
    const fm = (window.__FM || {})[bl.lv === "loft" ? 101 : 100] || [];
    const inv = bl.g.getCTM().inverse(), boxes = {};
    bl.g.querySelectorAll("[data-furn]").forEach(e => {
      const fi = +e.getAttribute("data-furn"), mi = fm.findIndex(r => fi >= r[0] && fi < r[1]);
      if (mi < 0) return;
      let bb; try { bb = e.getBBox(); } catch (_) { return; }
      const m = inv.multiply(e.getCTM());
      [[bb.x, bb.y], [bb.x + bb.width, bb.y], [bb.x, bb.y + bb.height], [bb.x + bb.width, bb.y + bb.height]].forEach(([x, y]) => {
        const p = new DOMPoint(x, y).matrixTransform(m), b = boxes[mi];
        boxes[mi] = b ? [Math.min(b[0], p.x), Math.min(b[1], p.y), Math.max(b[2], p.x), Math.max(b[3], p.y)] : [p.x, p.y, p.x, p.y];
      });
    });
    return boxes;
  }
  // room names: rendered bbox per room index, so a name can be moved off the furniture
  function stampBoxes(bl) {
    const inv = bl.g.getCTM().inverse(), boxes = {};
    bl.g.querySelectorAll("[data-stamp],[data-tstamp]").forEach(e => {
      const i = +(e.getAttribute("data-stamp") != null ? e.getAttribute("data-stamp") : e.getAttribute("data-tstamp")); let bb; try { bb = e.getBBox(); } catch (_) { return; }
      const m = inv.multiply(e.getCTM());
      [[bb.x, bb.y], [bb.x + bb.width, bb.y + bb.height]].forEach(([x, y]) => { const p = new DOMPoint(x, y).matrixTransform(m), b = boxes[i]; boxes[i] = b ? [Math.min(b[0], p.x), Math.min(b[1], p.y), Math.max(b[2], p.x), Math.max(b[3], p.y)] : [p.x, p.y, p.x, p.y]; });
    });
    return boxes;
  }
  const rotPts = (pts, f) => {
    if (!f || f[0] !== "_rot") return pts;
    const p1 = rotPts(pts, f[4]), a = f[1] * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a), cx = f[2], cy = f[3];
    return p1.map(([x, y]) => [cx + (x - cx) * cs - (y - cy) * sn, cy + (x - cx) * sn + (y - cy) * cs]);
  };
  // L-veida mēbeles (L dīvāns, L virtuve) sadala 2 īstajos taisnstūros, lai tukšais iekšējais stūris paliek brīvs (piem. kafijas galdiņam)
  function furnParts(f, o) {
    const q = baseF(f); if (!q) return [o];
    const t = String(q[0]).replace(/[13]$/, "");
    let ps = null;
    if (t === "sofaL") {
      const [, x, y, w, h, L = 900, side = "r"] = q, cx = side === "l" ? x : x + w - h;
      ps = [[x, y, x + w, y + h], [cx, y + h, cx + h, y + h + L]];
    } else if (t === "kitchenL") {
      const [, x, y, w = 2600, h = 600, L = 1800, side = "r"] = q, d = Math.min(h, w - 100, L - 100), cx = side === "l" ? x : x + w - d;
      ps = [[x, y, x + w, y + d], [cx, y + d, cx + d, y + L]];
    }
    if (!ps) return [o];
    return ps.map(r => {
      const pts = rotPts([[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]], f);
      return [Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1])), Math.max(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1]))];
    });
  }
  const contained = (boxes, i, furn) => {
    const b = boxes[i]; if (!b) return [];
    const parts = furn && furn[i] ? furnParts(furn[i], b) : [b];
    return Object.keys(boxes).map(Number).filter(j => j !== i && parts.some(p => boxes[j][0] >= p[0] - 5 && boxes[j][1] >= p[1] - 5 && boxes[j][2] <= p[2] + 5 && boxes[j][3] <= p[3] + 5));
  };
  // the walls drawn between rooms: a wall is the gap between two room rectangles (or an outer wall)
  // telpu sienas vidus punkti gar loga / durvju sienu (garuma virzienā), uz kuriem logs pielīp
  function wallCenters(l, o, th) {
    const H = o.o === "h", out = [];
    rects(l).forEach(r => {
      if (H) { if (Math.abs(r[1] - (o.y + th)) < 3 || Math.abs(r[3] - o.y) < 3) out.push((r[0] + r[2]) / 2); }
      else if (Math.abs(r[0] - (o.x + th)) < 3 || Math.abs(r[2] - o.x) < 3) out.push((r[1] + r[3]) / 2);
    });
    return out;
  }
  function wallAt(l, p) {
    const W = M.W, D = M.D, [x, y] = p;
    if (l !== "loft") { const fw = M.freeWalls || []; for (let i = 0; i < fw.length; i++) { const f = fw[i];   // brīvās sienas (arī ārpus mājas kontūras)
      if (x >= f[0] - 20 && x <= f[0] + f[2] + 20 && y >= f[1] - 20 && y <= f[1] + f[3] + 20)
        return f[4] === "v" ? { axis: "x", lo: f[0], hi: f[0] + f[2], v0: f[1], v1: f[1] + f[3], free: i } : { axis: "y", lo: f[1], hi: f[1] + f[3], v0: f[0], v1: f[0] + f[2], free: i }; } }
    if (x < -50 || y < -50 || x > W + 50 || y > D + 50) return null;
    const ext = [["x", -1, T, x < T + 20 && y > T && y < D - T], ["x", W - T, W + 1, x > W - T - 20 && y > T && y < D - T],
      ["y", -1, T, y < T + 20 && x > T && x < W - T], ["y", D - T, D + 1, y > D - T - 20 && x > T && x < W - T]].find(e => e[3]);
    if (ext) return { axis: ext[0], lo: Math.max(0, ext[1]), hi: Math.min(ext[0] === "x" ? W : D, ext[2]), ext: true };
    if (!ext && M.poly && M.poly.length > 4) {   // L/T formas mājas kontūras ārsienas (ne uz ierobežojošā taisnstūra): arī atlasāmas kā ārsienas
      const P = M.poly, n = P.length;
      for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], V = a[0] === b[0], H = a[1] === b[1];
        if (!V && !H) continue;
        if (V && (a[0] <= 0 || a[0] >= W)) continue; if (H && (a[1] <= 0 || a[1] >= D)) continue;   // ierobežojošā taisnstūra malas jau ir augstāk
        const u0 = Math.min(V ? a[1] : a[0], V ? b[1] : b[0]), u1 = Math.max(V ? a[1] : a[0], V ? b[1] : b[0]), c = V ? a[0] : a[1], mid = (u0 + u1) / 2;
        const inside = V ? inPoly([c + 5, mid], P) : inPoly([mid, c + 5], P), lo = inside ? c : c - T, hi = inside ? c + T : c;
        const t = V ? x : y, al = V ? y : x;
        if (t >= lo - 20 && t <= hi + 20 && al > u0 + T && al < u1 - T) return { axis: V ? "x" : "y", lo, hi, v0: u0, v1: u1, ext: true, poly: true };
      } }
    if (l === "loft") return null;
    const R = rects("main"), cl = w => { if (!w) return null; const X = w.axis === "x", u = X ? y : x;   // saīsinātās starpsienas: izgrieztais posms nav sienas daļa
      for (const [o, c, a, b] of (M.wallCuts || [])) { if (o !== (X ? "v" : "h") || Math.abs(c - (w.lo + w.hi) / 2) > 3) continue;
        if (u > a - 20 && u < b + 20 && !(a <= w.v0 + 1 && b >= w.v1 - 1)) { if (u >= a && u <= b) return null; }
        if (a <= w.v0 + 1 && b > w.v0) w = Object.assign({}, w, { v0: b }); if (b >= w.v1 - 1 && a < w.v1) w = Object.assign({}, w, { v1: a }); }
      if (w.v1 - w.v0 < 1 || (u < w.v0 - 20 || u > w.v1 + 20)) return null;
      const vs = wallSegs(w); if (!vs.some(q => u > q[0] - 20 && u < q[1] + 20)) return null;   // dzēsts posms (spraugu aizpilda telpa): tur sienas nav
      const ch = wallChains(linePairs(w.axis, w.lo, w.hi), true).find(s => u >= s[0] - 20 && u <= s[1] + 20);   // atlase un pārbīde: visa līnija pāri T/X mezgliem (savienotas sienas = viena siena); dzēšana — tikai līdz mezglam
      return ch ? Object.assign({}, w, { v0: ch[0], v1: ch[1] }) : w; };
    if (!M.sienas_v2) for (const a of R) for (const b of R) {
      if (b[0] - a[2] > 0 && b[0] - a[2] <= 300 && x >= a[2] - 20 && x <= b[0] + 20 && y >= Math.max(a[1], b[1]) && y <= Math.min(a[3], b[3])) { const r = cl({ axis: "x", lo: a[2], hi: b[0], v0: Math.max(a[1], b[1]), v1: Math.min(a[3], b[3]) }); if (r) return r; }
      if (b[1] - a[3] > 0 && b[1] - a[3] <= 300 && y >= a[3] - 20 && y <= b[1] + 20 && x >= Math.max(a[0], b[0]) && x <= Math.min(a[2], b[2])) { const r = cl({ axis: "y", lo: a[3], hi: b[1], v0: Math.max(a[0], b[0]), v1: Math.min(a[2], b[2]) }); if (r) return r; }
    }
    return null;
  }

  // every selectable thing in one block, in that block's local coordinates
  let AXB = 3150, AXC = {};
  function axBubbles(bl, X) {   // faktiskie uzzīmētie būvasu aplīši pa pusēm (n/s/w/e), bloka lokālajās koordinātās
    const out = { n: [], s: [], w: [], e: [] }, ov = overlay(bl.g);
    const hasTag = !!bl.g.querySelector('circle[data-axbub="1"]');
    let inv = null; try { inv = bl.g.getCTM().inverse(); } catch (_) {}
    bl.g.querySelectorAll("circle").forEach(c => {
      if (ov.contains(c)) return;
      const r0 = +c.getAttribute("r") || 0;
      if (hasTag ? c.getAttribute("data-axbub") !== "1" : Math.abs(r0 - 300) >= 1) return;
      let cx = +c.getAttribute("cx") || 0, cy = +c.getAttribute("cy") || 0, r = r0;
      if (inv && c.parentNode !== bl.g) {
        try {
          const m = inv.multiply(c.getCTM()), p0 = new DOMPoint(cx, cy).matrixTransform(m), p1 = new DOMPoint(cx + r0, cy).matrixTransform(m);
          cx = p0.x; cy = p0.y; r = Math.hypot(p1.x - p0.x, p1.y - p0.y);
        } catch (_) {}
      }
      if (cy < -100 && cy > -25000) out.n.push({ cx, cy, r });
      else if (cy > X.D + 100 && cy < X.D + 25000) out.s.push({ cx, cy, r });
      else if (cx < -100 && cx > -25000) out.w.push({ cx, cy, r });
      else if (cx > X.W + 100 && cx < X.W + 25000) out.e.push({ cx, cy, r });
    });
    return out;
  }
  function elevAxBubbles(bl) {   // fasādes būvasu aplīši bloka lokālajās koordinātās
    const g = bl.g.querySelector('g[data-fm="ax"]'), out = [];
    if (!g) return out;
    let inv = null; try { inv = bl.g.getCTM().inverse(); } catch (_) {}
    g.querySelectorAll("circle").forEach(c => {
      const r0 = +c.getAttribute("r") || 0;
      if (r0 <= 0) return;
      let cx = +c.getAttribute("cx") || 0, cy = +c.getAttribute("cy") || 0, r = r0;
      if (inv) {
        try {
          const m = inv.multiply(c.getCTM()), p0 = new DOMPoint(cx, cy).matrixTransform(m), p1 = new DOMPoint(cx + r0, cy).matrixTransform(m);
          cx = p0.x; cy = p0.y; r = Math.hypot(p1.x - p0.x, p1.y - p0.y);
        } catch (_) {}
      }
      out.push({ cx, cy, r });
    });
    return out;
  }
  function axOL(X) {   // [MM] mansarda asu galu attālums: loft.axOff, citādi pēc faktiskajiem mansarda plāna aplīšiem
    const r = Object.assign({}, axO(X)), bl = blocks().find(b => b.type === "plan" && b.lv === "loft");
    if (bl) { const B = axBubbles(bl, M); if (B.n.length) r.n = Math.round(Math.min(...B.n.map(c => -c.cy - c.r))); if (B.s.length) r.s = Math.round(Math.min(...B.s.map(c => c.cy - c.r - M.D))); if (B.w.length) r.w = Math.round(Math.min(...B.w.map(c => -c.cx - c.r))); if (B.e.length) r.e = Math.round(Math.min(...B.e.map(c => c.cx - c.r - M.W))); }
    return Object.assign(r, (X.loft && X.loft.axOff) || {});
  }
  function chainReach(k, lvn = "main") {   // [MM] cik tālu no fasādes (mm) sniedzas plāna ārējās mēru ķēdes pusē k (n/s/w/e)
    const bl = blocks().find(b => b.type === "plan" && b.lv === lvn); if (!bl) return 0;
    const inv = bl.g.getCTM().inverse(); let r = 0;
    bl.g.querySelectorAll("[data-dimrow]").forEach(e => { let bb; try { bb = e.getBBox(); } catch (_) { return; } const m = inv.multiply(e.getCTM()), P = [[bb.x, bb.y], [bb.x + bb.width, bb.y + bb.height]].map(([x, y]) => new DOMPoint(x, y).matrixTransform(m)), x0 = Math.min(P[0].x, P[1].x), x1 = Math.max(P[0].x, P[1].x), y0 = Math.min(P[0].y, P[1].y), y1 = Math.max(P[0].y, P[1].y);
      const d = k === "e" ? (x0 >= M.W - 1 ? x1 - M.W : 0) : k === "w" ? (x1 <= 1 ? -x0 : 0) : k === "s" ? (y0 >= M.D - 1 ? y1 - M.D : 0) : (y1 <= 1 ? -y0 : 0); if (d > r) r = d; });
    return Math.round(r);
  }
  function axO(X) {   // asu galu attālums katrā pusē (kā build_model: ārpus mērķēdēm un ārtelpām), X.axOff to pārraksta
    const pts = [].concat(X.porch ? [X.porch.poly] : [], (X.terraces || []).map(t => t.poly)).flat();
    const ex = { n: Math.max(0, ...pts.map(q => -q[1])), s: Math.max(0, ...pts.map(q => q[1] - X.D)), w: Math.max(0, ...pts.map(q => -q[0])), e: Math.max(0, ...pts.map(q => q[0] - X.W)) }, r = {};
    ["n", "s", "w", "e"].forEach(k => { r[k] = X === M && AXC[k] != null ? AXC[k] : (X.axOff && X.axOff[k] != null ? X.axOff[k] : (AXC[k] != null ? AXC[k] : AXB + (ex[k] > 0 ? ex[k] + 400 : 0))); });
    return r;
  }
  // [UI3] asu galu attālums no lapas zīmējuma katrā pusē: mēra pēc faktiskajiem asu aplīšiem, lai vilkšana sākas bez lēciena
  function axBaseSync(bl) {
    const B = axBubbles(bl, M);
    AXC = {};
    if (B.n.length) AXC.n = Math.round(Math.min(...B.n.map(c => -c.cy - c.r)));
    if (B.s.length) AXC.s = Math.round(Math.min(...B.s.map(c => c.cy - c.r - M.D)));
    if (B.w.length) AXC.w = Math.round(Math.min(...B.w.map(c => -c.cx - c.r)));
    if (B.e.length) AXC.e = Math.round(Math.min(...B.e.map(c => c.cx - c.r - M.W)));
    if (AXC.n != null && !(M.axOff && M.axOff.n != null)) {
      const pts = [].concat(M.porch ? [M.porch.poly] : [], (M.terraces || []).map(t => t.poly)).flat(), exn = Math.max(0, ...pts.map(q => -q[1]));
      AXB = AXC.n - (exn > 0 ? exn + 400 : 0);
    }
    return B;
  }
  function items(bl, X = M) {
    const out = [];
    if (bl.type === "plan") {
      const L = lv(bl.lv, X);
      (L.windows || []).forEach((w, i) => out.push({ k: "win", i, lv: bl.lv, b: w.o === "h" ? [w.x, w.y, w.x + w.len, w.y + T] : [w.x, w.y, w.x + T, w.y + w.len], pad: 120 }));
      (L.doors || []).forEach((d, i) => out.push({ k: "door", i, lv: bl.lv, b: d.o === "h" ? [d.x, d.y, d.x + d.w, d.y + d.th] : [d.x, d.y, d.x + d.th, d.y + d.w], pad: 120 }));
      const fb = X === M ? furnBoxes(bl) : {};
      Object.entries(fb).forEach(([i, b]) => out.push({ k: "furn", i: +i, lv: bl.lv, b, pad: 40 }));
      (idims(bl.lv, X) || []).forEach((d, i) => out.push({ k: "idim", i, lv: bl.lv, b: d[0] === "x" ? [0, d[1] - 160, M.W, d[1] + 160] : [d[1] - 160, 0, d[1] + 160, M.D], pad: 60 }));
      (X.railings || []).forEach((r, i) => { if ((r.lv || "main") !== bl.lv) return; r.pts.forEach((a, j) => { const c = r.pts[j + 1]; if (!c) return; out.push({ k: "rail", i, j, lv: bl.lv, b: [Math.min(a[0], c[0]) - 25, Math.min(a[1], c[1]) - 25, Math.max(a[0], c[0]) + 25, Math.max(a[1], c[1]) + 25], pad: 50 }); }); if (sel && sel.k === "rail" && sel.i === i) { const m0 = bl.g.getScreenCTM(), ep = m0 && m0.a ? Math.max(40, 8 / Math.abs(m0.a)) : 90; r.pts.forEach((q, j) => out.push({ k: "rvert", i: i * 100 + j, lv: bl.lv, b: [q[0] - ep, q[1] - ep, q[0] + ep, q[1] + ep], pad: 0 })); } });   // [MM] atlasītajai margai galu/stūru rokturi: velkot maina garumu   // margas: katrs posms atlasāms, atlasa visu margu
      (X.draw2d || []).forEach((d, i) => { if ((d.lv || "main") !== bl.lv) return;   // 2D zīmējumi: līnijas posmi (tuvu līnijai) un laukums (iekšpusē, zemākā prioritāte)
        const P = d2Pts(d);
        if (d.t === "circle") { const r = +d.r || 0; out.push({ k: "d2", i, lv: bl.lv, b: [d.c[0] - r, d.c[1] - r, d.c[0] + r, d.c[1] + r], pad: 60, circ: true, fill: !!d.hp }); return; }
        P.forEach((a, j) => { const c = P[j + 1] || (d.t !== "line" && P.length > 2 ? P[0] : null); if (!c) return; out.push({ k: "d2", i, j, lv: bl.lv, b: [Math.min(a[0], c[0]), Math.min(a[1], c[1]), Math.max(a[0], c[0]), Math.max(a[1], c[1])], pad: 60, seg: [a, c] }); });
        if (d.t !== "line" && d.hp && P.length > 2) { const xs = P.map(q => q[0]), ys = P.map(q => q[1]); out.push({ k: "d2", i, lv: bl.lv, b: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], pad: 0, poly: P }); }
      });
      (L.slantDims || []).forEach((d, i) => { const mx = (d[0] + d[2]) / 2, my = (d[1] + d[3]) / 2; out.push({ k: "sdim", i, lv: bl.lv, b: [mx - 250, my - 250, mx + 250, my + 250], pad: 40 }); });   // slīps mērs: atlasāms pie vidus (teksta)
      (L.userDims || []).forEach((d, i) => out.push({ k: "dim", i, lv: bl.lv, b: d[0] === "x" ? [d[2], d[1] - 160, d[3], d[1] + 160] : [d[1] - 160, d[2], d[1] + 160, d[3]], pad: 60 }));
      if (bl.lv === "loft" && X === M) {   // [MM] mansarda plāna būvasis: velkams atsevišķi (loft.axOff)
        const AB = axBubbles(bl, X);
        ["n", "s", "w", "e"].forEach(sd => { const bs = AB[sd] || []; if (!bs.length) return;
          out.push({ k: "axo", i: sd, lv: "loft", b: [Math.min(...bs.map(c => c.cx - c.r)), Math.min(...bs.map(c => c.cy - c.r)), Math.max(...bs.map(c => c.cx + c.r)), Math.max(...bs.map(c => c.cy + c.r))], pad: 80, bubs: bs }); });
      }
      if (bl.lv === "main") {
        const m0 = bl.g.getScreenCTM(), ep0 = m0 && m0.a ? Math.max(40, 7 / Math.abs(m0.a)) : 90;   // malas uztveršanas josla ≈ 7 px
        (X.terraces || []).forEach((t, i) => {   // terase: visa platība (zemākā prioritāte) un katra mala atsevišķi (velkama pa asi)
          if (t.hidePlan) return;
          const xs = t.poly.map(q => q[0]), ys = t.poly.map(q => q[1]);
          const tb = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], ep = Math.min(ep0, Math.max(30, 0.22 * Math.min(tb[2] - tb[0], tb[3] - tb[1])));   // josla nedrīkst aprīt visu platību
          out.push({ k: "ter", i, lv: "main", b: tb, pad: 0 });
          t.poly.forEach((q, j) => { const r = t.poly[(j + 1) % t.poly.length], Hh = Math.abs(q[1] - r[1]) < 1;
            out.push({ k: "tedge", i: i * 100 + j, lv: "main", b: Hh ? [Math.min(q[0], r[0]), q[1] - ep, Math.max(q[0], r[0]), q[1] + ep] : [q[0] - ep, Math.min(q[1], r[1]), q[0] + ep, Math.max(q[1], r[1])], pad: 0 }); });
          if (sel && sel.k === "ter" && sel.i === i) t.poly.forEach((q, j) => out.push({ k: "tvert", i: i * 100 + j, lv: "main", b: [q[0] - ep * 1.4, q[1] - ep * 1.4, q[0] + ep * 1.4, q[1] + ep * 1.4], pad: 0 }));
        });
        if (X.porch && X.porch.poly) { const xs = X.porch.poly.map(q => q[0]), ys = X.porch.poly.map(q => q[1]); out.push({ k: "porch", i: 0, lv: "main", b: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], pad: 0 }); }   // lievenis: atlasāms un dzēšams
        (X.posts || []).forEach((q, i) => out.push({ k: "post", i, lv: "main", b: [q.x, q.y, q.x + q.w, q.y + q.d], pad: 40 }));
        { const CH = { n: [], s: [], w: [], e: [] };   // automātiskās ārējās mēru ķēdes: velkamas uz āru/iekšā (projekts.chainOff), jo tās nedrīkst pārklāties ar māju
          bl.g.querySelectorAll("[data-chain]").forEach(e => { const q = e.getAttribute("data-chain").split(":"), at = +q[1]; if (isNaN(at)) return; const sd = q[0] === "x" ? (at < 0 ? "n" : at > X.D ? "s" : null) : (at < 0 ? "w" : at > X.W ? "e" : null); if (sd) CH[sd].push(at); });
          Object.entries(CH).forEach(([sd, a]) => { if (!a.length) return; const lo = Math.min(...a) - 260, hi = Math.max(...a) + 260;
            out.push({ k: "chn", i: sd, lv: "main", b: sd === "n" || sd === "s" ? [0, lo, X.W, hi] : [lo, 0, hi, X.D], pad: 0 }); }); }
        const AB = X === M ? axBaseSync(bl) : axBubbles(bl, X);
        const pb = Math.max(80, ep0 ? 6 * ep0 / 7 : 80);   // asu aplīši katrā pusē: uzvedot/atlasot iezīmējas paši aplīši zili, velkot pārvietojas visa puse
        ["n", "s", "w", "e"].forEach(sd => {
          const bs = AB[sd] || [];
          if (!bs.length) return;
          const x0 = Math.min(...bs.map(c => c.cx - c.r)), y0 = Math.min(...bs.map(c => c.cy - c.r));
          const x1 = Math.max(...bs.map(c => c.cx + c.r)), y1 = Math.max(...bs.map(c => c.cy + c.r));
          out.push({ k: "axo", i: sd, lv: "main", b: [x0, y0, x1, y1], pad: pb, bubs: bs });
        });
      }
      if (X === M) { const inv = bl.g.getCTM().inverse(); bl.g.querySelectorAll("[data-dimrow]").forEach(e => { let bb; try { bb = e.getBBox(); } catch (_) { return; } const m = inv.multiply(e.getCTM()), P = [[bb.x, bb.y], [bb.x + bb.width, bb.y + bb.height]].map(([x, y]) => new DOMPoint(x, y).matrixTransform(m));
          out.push({ k: "dchain", i: e.getAttribute("data-dimrow"), lv: bl.lv, b: [Math.min(P[0].x, P[1].x), Math.min(P[0].y, P[1].y), Math.max(P[0].x, P[1].x), Math.max(P[0].y, P[1].y)], pad: 0 }); }); }   // plāna ārējās mēru ķēdes: atlasāmas, Delete dzēš visu ķēdi
      { const inv = bl.g.getCTM().inverse(); bl.g.querySelectorAll("[data-pmk]").forEach(e => { let bb; try { bb = e.getBBox(); } catch (_) { return; } const m = inv.multiply(e.getCTM()), P = [[bb.x, bb.y], [bb.x + bb.width, bb.y + bb.height]].map(([x, y]) => new DOMPoint(x, y).matrixTransform(m));
          out.push({ k: "alvl", i: e.getAttribute("data-pmk"), lv: bl.lv, b: [Math.min(P[0].x, P[1].x), Math.min(P[0].y, P[1].y), Math.max(P[0].x, P[1].x), Math.max(P[0].y, P[1].y)], pad: 10 }); }); }   // plāna augstuma atzīmes: atlasāmas, Delete dzēš
      if (X === M) Object.entries(stampBoxes(bl)).forEach(([i, b]) => out.push({ k: "stamp", i: +i, lv: bl.lv, b, pad: 0 }));
    } else {
      const s = bl.side;
      (X.windows || []).forEach((w, i) => {
        if (wSide(X, w) !== s) return;
        const a = w.o === "h" ? w.x : w.y, u0 = Math.min(mapU(s, a), mapU(s, a + w.len)), u1 = Math.max(mapU(s, a), mapU(s, a + w.len));
        out.push({ k: "win", i, lv: "main", b: [u0, -(w.head ?? 2100), u1, -(w.sill ?? 0)], pad: 60, side: s });
      });
      (X.loft && X.loft.windows || []).forEach((w, i) => {
        if ((X.gableWins || []).some(gw => gwMatch(gw, w))) return;
        if (wSide(X, w) !== s) return;
        const a = w.o === "h" ? w.x : w.y, u0 = Math.min(mapU(s, a), mapU(s, a + w.len)), u1 = Math.max(mapU(s, a), mapU(s, a + w.len));
        out.push({ k: "win", i, lv: "loft", b: [u0, -(w.head ?? 2100), u1, -(w.sill ?? 0)], pad: 60, side: s });
      });
      (X.decor || []).forEach((d, i) => {   // [TRE] fasādes elementi
        if (d.side !== s || !d.pts) return;
        const us = d.pts.map(q => mapU(s, q[0])), zs = d.pts.map(q => q[1]);
        out.push({ k: "decor", i, lv: "main", b: [Math.min(...us), -Math.max(...zs), Math.max(...us), -Math.min(...zs)], pad: 20, side: s });
      });
      ((X.projekts && X.projekts.fdims) || []).forEach((d, i) => {   // [TRE] lietotāja fasādes mēri: atlasāmi, apgriežami un dzēšami
        if (d.s !== s) return;
        const ov = (X.jumts && X.jumts.ov) || 0, sp = span(s), uInfo = ((window.__FDU || {})[s] || {})[i];
        let b, up;
        if (d.k === "lvl") {
          up = uInfo ? uInfo.up : (d.up || (d.z < 0 ? -1 : 1));
          const FF = (window.__FDF || {})[s] || {}, lx = d.sd === "l" ? -ov - (FF.lc || 1200) : sp + ov + (FF.rc || 1300);
          b = uInfo ? uInfo.b : (d.sd === "l" ? [lx - 1250, -d.z - 260, lx + 130, -d.z + 60] : [sp + ov + 150, -d.z - 260, lx + 1500, -d.z + 60]);
        } else if (d.o === "h") b = [d.a, -d.at - 120, d.b, -d.at + 120];
        else b = [d.at - 120, -d.b, d.at + 120, -d.a];
        out.push({ k: "fdim", i, lv: "main", b, pad: 40, side: s, up });
      });
      ((window.__FDL || {})[s] || []).forEach(q => { if (((X.projekts || {}).lvlHide || []).includes(s + ":" + q.key)) return; out.push({ k: "alvl", i: s + ":" + q.key, lv: "main", b: q.b, pad: 80, side: s, up: q.up }); });   // automātiskās augstuma atzīmes: atlasāmas, apgriežamas, dzēšamas, vilkšana bīda atzīmi vai visu kolonnu
      const mE0 = bl.g.getScreenCTM(), pbE = mE0 && mE0.a ? Math.max(60, 6 / Math.abs(mE0.a)) : 80;
      ((window.__FDM || {})[s] || []).forEach(q => {   // fasādes mēri (mājas augstums, asis, slīpums): atlasāmi, dzēšami, bīdāmi
        if (((X.projekts || {}).fHide || []).includes(s + ":" + q.key)) return;
        const bs = q.key === "ax" ? elevAxBubbles(bl) : null;
        if (bs && bs.length) {
          const x0 = Math.min(...bs.map(c => c.cx - c.r)), y0 = Math.min(...bs.map(c => c.cy - c.r));
          const x1 = Math.max(...bs.map(c => c.cx + c.r)), y1 = Math.max(...bs.map(c => c.cy + c.r));
          out.push({ k: "fmk", i: s + ":" + q.key, lv: "main", b: [x0, y0, x1, y1], pad: pbE, side: s, bubs: bs });
        } else out.push({ k: "fmk", i: s + ":" + q.key, lv: "main", b: q.b, pad: 30, side: s });
      });
      out.push({ k: "fblk", i: s, lv: "main", b: [-((X.jumts && X.jumts.ov) || 0) - 100, 2200, span(s) + ((X.jumts && X.jumts.ov) || 0) + 100, 2980], pad: 0, side: s });   // fasādes virsraksts: vilkšana bīda visu bloku (ar augstuma atzīmēm)
      (X.gableWins || []).forEach((gw, i) => {
        if (gw.side !== s) return;
        const u0 = Math.min(mapU(s, gw.u0), mapU(s, gw.u1)), u1 = Math.max(mapU(s, gw.u0), mapU(s, gw.u1));
        out.push({ k: "gw", i, lv: "main", b: [u0, -(gw.z1 || gwHeights(X, gw).zTop), u1, -gw.z0], pad: 60, side: s });
      });
      const fwHide = q => { const XX = s === "west" || s === "east", pos = s === "south" || s === "east", c = XX ? q.y + q.d / 2 : q.x + q.w / 2, fr = XX ? (pos ? q.x + q.w : q.x) : (pos ? q.y + q.d : q.y);   // izbīdītā siena priekšā aizsedz stabu: to nevar atlasīt
        return (X.freeWalls || []).some(f => { const f0 = XX ? f[1] : f[0], f1 = XX ? f[1] + f[3] : f[0] + f[2], ff = XX ? (pos ? f[0] + f[2] : f[0]) : (pos ? f[1] + f[3] : f[1]); return c > f0 && c < f1 && (pos ? ff > fr + 50 : ff < fr - 50); }); };
      (X.posts || []).forEach((q, i) => { if (fwHide(q)) return;   // stabi fasādē: atlasāmi, velkami gar fasādi, sānu malas maina platumu, augšmala augstumu
        const a = s === "north" || s === "south" ? q.x : q.y, l = s === "north" || s === "south" ? q.w : q.d, u0 = Math.min(mapU(s, a), mapU(s, a + l)), u1 = Math.max(mapU(s, a), mapU(s, a + l));
        out.push({ k: "post", i, lv: "main", b: [u0, -postTop(s, q, u0, u1), u1, 0], pad: 30, side: s });
      });
      const NT = ((X.projekts || {}).notekas || {}), J = X.jumts || {};
      const mf = (J.forma === "vienslipa" || J.forma === "parapets") ? (["north", "south", "east", "west"].includes(J.krit) ? J.krit : "south") : null;
      const oppOf = { north: "south", south: "north", east: "west", west: "east" }, pkOf = (a, b) => (a === "north" || a === "south") ? a[0] + b[0] : b[0] + a[0];
      // notekas un notekcaurules: katra atsevišķi (north/south = noteka, nw/ne/sw/se = caurule stūrī); sānskatā redzama arī tālākā caurule, ja tuvākā nodzēsta
      const ez = J.eave || 2600, sp = span(s), on = key => NT[key] !== false, gut = (key, b) => { if (on(key)) out.push({ k: "gut", i: key, lv: "main", b, pad: 30, side: s }); };
      if (mf ? s === mf : (s === "north" || s === "south")) {
        gut(s, [-120, -(ez + 330), sp + 120, -(ez - 120)]);
        const ends = s === "north" ? ["east", "west"] : s === "south" ? ["west", "east"] : s === "east" ? ["south", "north"] : ["north", "south"];
        [180, sp - 180].forEach((u0, idx) => { const k0 = pkOf(s, ends[idx]), u = (((X.projekts || {}).notekas_u || {})[k0]) ?? u0; gut(k0, [u - 90, -(ez - 120), u + 90, 250]); });   // caurules pozīciju var pārbīdīt (notekas_u)
      } else if (!mf || s !== oppOf[mf]) [-1, 1].forEach(sd => {
        const LS = s === "west" ? (sd < 0 ? "north" : "south") : s === "east" ? (sd < 0 ? "south" : "north") : s === "south" ? (sd < 0 ? "west" : "east") : (sd < 0 ? "east" : "west");
        if (mf && LS !== mf) return;
        const ov_ = ((X.projekts || {}).ov_side || {})[LS] ?? (J.ov || 0), ue = sd < 0 ? -ov_ : sp + ov_, uc = ue + sd * 70, uw = sd < 0 ? -90 : sp + 90, px = Math.abs(uc - uw) > 160 ? uw : uc;
        gut(LS, sd < 0 ? [ue - 170, -(ez + 330), ue + 10, -(ez - 40)] : [ue - 10, -(ez + 330), ue + 170, -(ez - 40)]);
        const pk0 = pkOf(LS, s), pk1 = pkOf(LS, oppOf[s]);
        gut(on(pk0) ? pk0 : pk1, [px - 80, -(ez - 40), px + 80, 250]);
      });
      (X.doors || []).forEach((d, i) => {   // visas ārdurvis savā fasādē (klikšķis atlasa, panelī stils)
        const od = window.mmOutDoor ? window.mmOutDoor(X, d) : d.entry, sd = window.mmWinSide ? window.mmWinSide(X, d) : "south";
        if (!od || sd !== s) return;
        const a = d.o === "h" ? d.x : d.y, u0 = Math.min(mapU(s, a), mapU(s, a + d.w)), H = d.h || 2100;
        out.push({ k: "door", i, lv: "main", b: [u0, -H, u0 + d.w, 0], pad: 60, side: s });
      });
    }
    return out;
  }
  // vienslīpu jumta profils konkrētajai fasādei (vienota loģika ar cad.js monoFacade)
  function monoInfo(X, s) {
    const J = (X && X.jumts) || {};
    if (J.forma !== "vienslipa" && J.forma !== "parapets") return null;
    const fall = ["north", "south", "east", "west"].includes(J.krit) ? J.krit : "south";
    const hiSide = { north: "south", south: "north", east: "west", west: "east" }[fall];
    const run = (fall === "north" || fall === "south") ? X.D : X.W;
    const lo = +J.h_zema || +J.eave || 2600, hi = +J.h_augsta || (lo + (J.forma === "parapets" ? 500 : 900));
    const tn = (hi - lo) / (run || 1), role = s === fall ? "low" : s === hiSide ? "high" : "prof";
    const sd = role === "prof" ? (({ south: { east: 1, west: -1 }, north: { east: -1, west: 1 }, east: { south: -1, north: 1 }, west: { south: 1, north: -1 } }[fall] || {})[s] || 1) : 1;
    const zw = u => role === "low" ? lo : role === "high" ? hi : lo + (sd > 0 ? u : run - u) * tn;
    return { fall, role, sd, run, lo, hi, tn, zw, deg: Math.atan(tn) * 180 / Math.PI };
  }
  // staba augšmala fasādē: q.h (mm virs ±0,000), bet ne augstāk par jumta pārkares apakšu (gala fasādē pārkare iet pa slīpumu); bez q.h līdz dzegas pārkarei
  function postClip(s, u) {
    const mi = monoInfo(M, s); if (mi) return mi.zw(u);
    const F = (window.__FDF || {})[s] || {}, e = F.eEdge != null ? F.eEdge : ((M.jumts && M.jumts.eave) || 2400), z = F.pz;
    if (!z || !z[0]) return e;
    const sp = span(s); return e + (Math.min(u, sp - u) + (u < sp / 2 ? z[1] : z[2])) * z[3];
  }
  function postTop(s, q, u0, u1) {
    const F = (window.__FDF || {})[s] || {}, e = F.eEdge != null ? F.eEdge : ((M.jumts && M.jumts.eave) || 2400);
    return +q.h > 0 ? Math.max(Math.min(+q.h, postClip(s, u0)), Math.min(+q.h, postClip(s, u1))) : e;
  }
  const area = b => (b[2] - b[0]) * (b[3] - b[1]);
  const X0 = M;
  const inPoly = (p, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const inB = (p, b, pad) => p[0] >= b[0] - pad && p[0] <= b[2] + pad && p[1] >= b[1] - pad && p[1] <= b[3] + pad;

  function hit(cx, cy) {
    let best = null;
    const bls = blocks();
    // the handles of the selected item come first: × deletes, ↻ turns, edge squares resize
    if (sel && sel.k !== "stamp") for (const bl of bls) {
      const k = ek(bl), p = toLocal(bl.g, cx, cy), near = (q, r) => Math.hypot(p[0] - q[0], p[1] - q[1]) < r / k;
      for (const it of items(bl)) {
        if (!same(it, sel) && !linked(it, sel)) continue;
        if (it.k !== "axo" && it.k !== "chn" && near(delPos(it.b, k), 3)) return { it, bl, p, del: true };
        if (it.k === "decor") { for (const [z, q] of edgeHandles(it.b)) if (near(q, 2.4)) return { it, bl, p, rz: z }; continue; }   // [TRE] fasādes elementa malu rokturi
        if (it.k !== "furn") continue;
        if (near(handlePos(it.b, k), 3)) return { it, bl, p, rot: true };
        const sh = shHandlePos(lv(it.lv).furniture[it.i], k);
        if (sh && near(sh.pt, 2.8)) return { it, bl, p, shh: true };
        const km = kitHandleHit(lv(it.lv).furniture[it.i], p, k);
        if (km) return { it, bl, p, kitm: km };
        if (canSize(lv(it.lv).furniture[it.i])) for (const [z, q] of edgeHandles(it.b)) if (near(q, 2.4)) return { it, bl, p, rz: z };
      }
    }
    { // iekšējo mēru skaitļi (innerDims): klikšķis uz skaitļa vienmēr atlasa šo posmu, nevis mēbeli zem tā
      const pbl = bls.find(b => b.type === "plan" && b.lv === "main");
      if (pbl) {
        for (const t of pbl.g.querySelectorAll("text[data-seg]")) {
          if (t.closest("g[data-dimrow]") || t.closest("g.mm-ov")) continue;
          const r = t.getBoundingClientRect();
          if (cx < r.left - 4 || cx > r.right + 4 || cy < r.top - 4 || cy > r.bottom + 4) continue;
          const p = toLocal(pbl.g, cx, cy), sp = t.getAttribute("data-seg").split(":").map(Number);
          if (sp.length === 2 && isFinite(sp[0]) && isFinite(sp[1])) {
            let bi = -1, bd = 350;
            (idims("main") || []).forEach((d, i) => {
              const dist = d[0] === "x" ? Math.abs(p[1] - d[1]) : Math.abs(p[0] - d[1]);
              if (dist < bd) { bd = dist; bi = i; }
            });
            if (bi >= 0) {
              const d = idims("main")[bi];
              const it = { k: "idim", i: bi, lv: "main", b: d[0] === "x" ? [0, d[1] - 160, M.W, d[1] + 160] : [d[1] - 160, 0, d[1] + 160, M.D], pad: 60 };
              return { a: -1e10, it, bl: pbl, p, seg: { a: +Math.min(sp[0], sp[1]).toFixed(1), b: +Math.max(sp[0], sp[1]).toFixed(1) }, txt: t };
            }
          }
        }
      }
    }
    bls.forEach(bl => {
      const p = toLocal(bl.g, cx, cy);
      items(bl).forEach(it => {
        if (!inB(p, it.b, it.pad)) return;
        if (it.bubs && it.bubs.length) {
          const tol = it.pad || 80;
          if (!it.bubs.some(c => Math.hypot(p[0] - c.cx, p[1] - c.cy) <= c.r + tol)) return;
        }
        if (it.k === "stamp") { const rr = bl.g.getBoundingClientRect(); if (cx < rr.left || cx > rr.right || cy < rr.top || cy > rr.bottom) return; }   // zīmes tiek meklētas tikai savā blokā (citā blokā tās lokālās koordinātes var sakrist)
        if (it.k === "fblk" && place) return;
        if (it.k === "d2") {   // 2D: līnija tikai tuvu tai, laukums tikai iekšpusē
          const m0 = bl.g.getScreenCTM(), tol = m0 && m0.a ? Math.max(40, 7 / Math.abs(m0.a)) : 80;
          if (it.seg && segD(p, it.seg[0], it.seg[1]) > tol) return;
          if (it.poly && !inPoly(p, it.poly)) return;
          if (it.circ) { const D = M.draw2d[it.i], e = Math.hypot(p[0] - D.c[0], p[1] - D.c[1]); if (!(Math.abs(e - D.r) <= tol || (it.fill && e <= D.r))) return; }
          const a = it.seg || (it.circ && !it.fill) ? 1e3 : 3e8 + area(it.b) / 1e3;   // līnija pirms mēbelēm; laukums pēc mēbelēm un mēriem, bet pirms lapas bloka
          if (!best || a < best.a) best = { a, it, bl, p }; return;
        }
        if (it.k === "porch" && !inPoly(p, X0.porch.poly)) return;
        if (it.k === "ter" && X0.terraces && X0.terraces[it.i] && !inPoly(p, X0.terraces[it.i].poly)) return;   // terase atlasāma tikai savā kontūrā (L formas terase neaizsedz sienu, kas ir tās ierobežojošā taisnstūrī)
        const a = (it.bubs && it.bubs.length ? -2e7 : area(it.b)) + (it.k === "ter" || it.k === "porch" ? 2e9 : 0) - (it.k === "tvert" || it.k === "rvert" ? 1e10 : 0) - (it.k === "alvl" ? 1e7 : 0) - (it.k === "decor" && sel && sel.k === "decor" && sel.i === it.i ? 1e10 : 0) + (it.k === "furn" ? 1e8 : it.k === "stamp" ? 5e7 : it.k === "gut" ? 1e9 : it.k === "idim" ? 2e8 : it.k === "fblk" ? 4e8 : 0);   // logi, durvis un augstuma atzīmes pirms mēbelēm un fasādes bloka
        if (!best || a < best.a) best = { a, it, bl, p };
      });
    });
    const wallHit = () => {
      for (const bl of bls) {
        if (bl.type !== "plan") continue;
        const p = toLocal(bl.g, cx, cy), m0 = bl.g.getScreenCTM(), pad = m0 && m0.a ? 9 / Math.abs(m0.a) : 0;   // plānas sienas: 9 px uztveršanas josla
        const w = [[0, 0], [pad, 0], [-pad, 0], [0, pad], [0, -pad]].map(([dx, dy]) => wallAt(bl.lv, [p[0] + dx, p[1] + dy])).find(Boolean);
        if (w) { const e0 = w.v0 != null ? w.v0 : T, e1 = w.v1 != null ? w.v1 : (w.axis === "x" ? M.D : M.W) - T;   // tikai pati sienas posma garums, nevis visa lapa
        return { it: { k: "wall", lv: bl.lv, b: w.axis === "x" ? [w.lo, e0, w.hi, e1] : [e0, w.lo, e1, w.hi], w }, bl, p, wall: true }; }
      }
      return null;
    };
    if (best) {   // terase (platība, mala), lievenis un iekšējā mēra līnija neaizsedz sienu (mēra skaitlis atlasāms atsevišķi): siena ir augstāk, izņemot atlasītās terases malas/stūrus (tās var vilkt)
      const bk = best.it.k;
      if ((bk === "ter" || bk === "porch" || bk === "idim" || ((bk === "tedge" || bk === "tvert") && !(sel && sel.k === "ter" && sel.i === Math.floor(best.it.i / 100)))) ) { const wh = wallHit(); if (wh) return wh; }
      return best;
    }
    return wallHit();
  }
  function zone(h) {   // facade: which edge is grabbed
    if (h.wall) return h.it.w.axis === "x" ? "wx" : "wy";
    if (h.rot) return "rot";
    if (h.shh) return "shh";
    if (h.kitm) return "kitm";
    if (h.del) return "del";
    if (h.rz) return h.rz;
    if (h.it.k === "tvert") return "tc";
    if (h.it.k === "rvert") { const r = (M.railings || [])[Math.floor(h.it.i / 100)], j = h.it.i % 100, q = r && r.pts[j], n = r && (r.pts[j + 1] || r.pts[j - 1]); return !q || !n ? "tc" : Math.abs(q[1] - n[1]) < 1 ? "l" : Math.abs(q[0] - n[0]) < 1 ? "t" : "tc"; }
    if (h.it.k === "axo" || h.it.k === "chn") return h.it.i === "n" || h.it.i === "s" ? "t" : "l";
    if (h.it.k === "tedge") { const t = M.terraces[Math.floor(h.it.i / 100)], j = h.it.i % 100, a = t.poly[j], b = t.poly[(j + 1) % t.poly.length]; return Math.abs(a[1] - b[1]) < 1 ? "t" : Math.abs(a[0] - b[0]) < 1 ? "l" : "move"; }
    if (h.it.k === "gut" || h.it.k === "idim") return "move";
    if (h.it.k === "dim") {   // gali maina garumu, vidus pārvieto mēra līniju
      const d = lv(h.it.lv).userDims[h.it.i], [x, y] = h.p, e = 4 / ek(h.bl);
      if (d[0] === "x") return Math.abs(x - d[2]) < e ? "l" : Math.abs(x - d[3]) < e ? "r" : "move";
      return Math.abs(y - d[2]) < e ? "t" : Math.abs(y - d[3]) < e ? "b" : "move";
    }
    if (h.bl.type === "plan" && (h.it.k === "win" || h.it.k === "door")) {   // plānā loga/durvju gali maina platumu
      const o = lv(h.it.lv)[h.it.k === "win" ? "windows" : "doors"][h.it.i], b = h.it.b, H = o.o === "h", L = H ? b[2] - b[0] : b[3] - b[1], e = Math.min(L * .25, 5 / ek(h.bl)), v = H ? h.p[0] : h.p[1];
      return Math.abs(v - (H ? b[0] : b[1])) < e ? (H ? "l" : "t") : Math.abs(v - (H ? b[2] : b[3])) < e ? (H ? "r" : "b") : "move";
    }
    if (h.bl.type !== "elev" || h.it.k === "door") return "move";
    if (h.it.k === "post") { const [x, y] = h.p, b = h.it.b, e = Math.min((b[2] - b[0]) * .3, 5 / ek(h.bl)); return Math.abs(y - b[1]) < Math.min((b[3] - b[1]) * .2, Math.max(60, 2 / ek(h.bl))) ? "t" : Math.abs(x - b[0]) < e ? "l" : Math.abs(x - b[2]) < e ? "r" : "move"; }
    const [x, y] = h.p, b = h.it.b, ex = Math.max(90, (b[2] - b[0]) * .14), ey = Math.max(90, (b[3] - b[1]) * .14);
    if (Math.abs(x - b[0]) < ex) return "l";
    if (Math.abs(x - b[2]) < ex) return "r";
    if (h.it.k === "gw" && !M.gableWins[h.it.i].win) return Math.abs(y - b[3]) < ey ? "b" : Math.abs(y - b[1]) < ey ? "t" : "move";   // [MM] augšmala: velkot maina atkāpi no jumta (vai augstumu, ja ar roku)
    if (Math.abs(y - b[1]) < ey) return "t";
    if (Math.abs(y - b[3]) < ey) return "b";
    return "move";
  }
  const same = (a, b) => a && b && a.k === b.k && a.i === b.i && a.lv === b.lv;
  const handlePos = (b, k) => [b[2] + 4 / k, b[1] - 4 / k];
  const delPos = (b, k) => [b[0] - 4 / k, b[1] - 4 / k];
  const edgeHandles = b => [["l", [b[0], (b[1] + b[3]) / 2]], ["r", [b[2], (b[1] + b[3]) / 2]], ["t", [(b[0] + b[2]) / 2, b[1]]], ["b", [(b[0] + b[2]) / 2, b[3]]]];
  // dušas galvas un maisītāja rokturis (plānā): pārvilkšana uz jebkuru no 4 sienām un nobīde gar sienu
  function shToWorld(f, pt) { return f && f[0] === "_rot" ? rotPt(shToWorld(f[4], pt), [f[2], f[3]], f[1]) : pt; }
  function shToLocal(f, pt) { return f && f[0] === "_rot" ? shToLocal(f[4], rotPt(pt, [f[2], f[3]], -f[1])) : pt; }
  function shInfo(f) {
    const q = baseF(f); if (!q || String(q[0]).replace(/[13]$/, "") !== "shower") return null;
    const o = q[6] && typeof q[6] === "object" ? q[6] : {}, showMais = o.mais != null ? o.mais !== 0 : !!o.galva;
    if (!o.galva && !showMais) return null;
    const x = q[1], y = q[2], w = +q[3] || 900, d = +q[5] || w, gl = q[4] || [];
    const wl = DIRS.includes(o.siena) ? o.siena : (["n", "w", "e", "s"].find(s => !gl.includes(s)) || "n");
    const hz = wl === "n" || wl === "s", L = hz ? w : d, inD = hz ? d : w, lim = Math.max(0, L / 2 - 160);
    const off = Math.max(-lim, Math.min(lim, +o.pos || 0));
    const ax = wl === "w" ? x : wl === "e" ? x + w : x + w / 2 + off;
    const ay = wl === "n" ? y : wl === "s" ? y + d : y + d / 2 + off;
    const nrm = { n: [0, 1], s: [0, -1], w: [1, 0], e: [-1, 0] }[wl];
    const sc = Math.max(0.68, Math.min(1, inD / 880)), hr = 94 * sc, hy = Math.max(122 + hr, Math.min(242, inD * 0.275));
    return { f, q, o, x, y, w, d, wl, off, lim, inD, ax, ay, nrm, hr, hy, showMais };
  }
  function shHandlePos(f, k) {
    const s = shInfo(f); if (!s) return null;
    const dist = Math.min(s.inD * 0.42, Math.max(s.o.galva === "siena" ? s.hy : 85, 4.8 / k));
    return { pt: shToWorld(f, [s.ax + s.nrm[0] * dist, s.ay + s.nrm[1] * dist]), anchor: shToWorld(f, [s.ax, s.ay]), s };
  }
  // virtuves tehnikas komponentes (taisnai un L-veida virtuvei): pārvilkšana ar spoka režīmu uz jebkuru virsmas vietu / otru spārnu
  const KMOD_I = { fridge: 600, sink: 800, sink1: 550, sink1w: 700, sink2: 850, sink15d: 950, sink2d: 1150, dish: 600, hob2: 450, hob4: 600 };
  const KNAME_I = { fridge: "Ledusskapis", sink: "Izlietne", sink1: "Izlietne", sink1w: "Izlietne", sink2: "Izlietne", sink15d: "Izlietne", sink2d: "Izlietne", dish: "Trauku mašīna", hob2: "Plīts (2)", hob4: "Plīts (4)", cab: "Skapītis" };
  const isCabI = m => m === "cab" || /^cab:\d+(?:\.\d+)?$/.test(m);
  const cabWI = m => m === "cab" ? 0 : /^cab:(\d+(?:\.\d+)?)$/.test(m) ? +m.slice(4) : -1;
  function kitEff(f) {
    const q = baseF(f); if (!q) return null;
    const t = String(q[0]).replace(/[13]$/, "");
    if (t !== "kitchen" && t !== "kitchenL") return null;
    const isL = t === "kitchenL", mi = isL ? 7 : 5;
    const mods = Array.isArray(q[mi]) ? q[mi] : (isL ? ["fridge", "cab", "sink", "dish", "corner", "cab", "hob4", "cab"] : ["sink", "dish", "hob4", "fridge"]);
    if (isL) {
      if (mods.includes("corner")) return mods.filter(m => m === "corner" || isCabI(m) || KMOD_I[m]);
      const hb = mods.find(m => /^hob/.test(m)), sk = mods.find(m => /^sink/.test(m));
      return [mods.includes("fridge") && "fridge", "cab", sk, mods.includes("dish") && "dish", "corner", "cab", hb, "cab"].filter(Boolean);
    }
    if (mods.some(isCabI)) return mods.filter(m => isCabI(m) || KMOD_I[m]);
    const hb = mods.find(m => /^hob/.test(m)), sk = mods.find(m => /^sink/.test(m));
    return ["fridge", "cab", "sink", "dish", "cab", "hob", "cab"].map(k => k === "hob" ? hb : k === "sink" ? sk : k).filter(k => k === "cab" || (k && mods.includes(k)));
  }
  function kitLayout(f, effOv) {
    const q = baseF(f); if (!q) return null;
    const t = String(q[0]).replace(/[13]$/, "");
    if (t !== "kitchen" && t !== "kitchenL") return null;
    const isL = t === "kitchenL", mi = isL ? 7 : 5, eff = effOv || kitEff(f), items = [], runs = [];
    const layRun = (sub, rw, rh, wing, mapPt, toU) => {
      runs.push({ wing, rw, rh, mapPt, toU });
      if (rw < 1) return;
      const list = sub.slice();
      const appTot = list.reduce((a, q2) => a + (KMOD_I[q2.m] || 0), 0);
      const fixTot = list.reduce((a, q2) => a + (cabWI(q2.m) > 0 ? cabWI(q2.m) : 0), 0);
      if (!list.some(q2 => q2.m === "cab") && appTot + fixTot < rw - 1) list.push({ m: "cab", idx: -1 });
      const sc = appTot > rw ? rw / appTot : 1, rem = Math.max(0, rw - appTot * sc), scFix = fixTot > rem ? (fixTot > 0 ? rem / fixTot : 0) : 1;
      const left = Math.max(0, rem - fixTot * scFix), ncab = list.filter(q2 => q2.m === "cab").length || 1;
      let u = 0;
      list.forEach(q2 => {
        const cw = cabWI(q2.m);
        const mw = cw === 0 ? left / ncab : cw > 0 ? cw * scFix : (KMOD_I[q2.m] || 0) * sc; if (mw < 1) return;
        const pts = [[u, 0], [u + mw, 0], [u + mw, rh], [u, rh]].map(([a, b]) => shToWorld(f, mapPt(a, b)));
        const c = shToWorld(f, mapPt(u + mw / 2, rh / 2));
        items.push({ idx: q2.idx, m: q2.m, wing, u0: u, u1: u + mw, len: mw, rh, pts, c, mapPt, isApp: q2.idx >= 0 && !isCabI(q2.m) && q2.m !== "corner" });
        u += mw;
      });
    };
    if (!isL) {
      const [, x, y, w = 2600, h = 600] = q;
      layRun(eff.map((m, idx) => ({ m, idx })), w, h, "", (u, v) => [x + u, y + v], lp => { const u = lp[0] - x; return [u, Math.hypot(Math.max(0, -u, u - w), lp[1] - (y + h / 2))]; });
    } else {
      const [, x, y, w = 2600, h = 600, L = 1800, side = "r"] = q;
      const d = Math.min(h, w - 100, L - 100), lenA = Math.max(0, w - d), lenB = Math.max(0, L - d), left = side === "l";
      const ci = eff.indexOf("corner");
      const subA = (ci >= 0 ? eff.slice(0, ci) : eff).map((m, i) => ({ m, idx: i }));
      const subB = (ci >= 0 ? eff.slice(ci + 1) : []).map((m, i) => ({ m, idx: ci + 1 + i }));
      if (left) {
        layRun(subA, lenA, d, "A", (u, v) => [x + w - u, y + v], lp => { const u = (x + w) - lp[0]; return [u, Math.hypot(Math.max(0, -u, u - lenA), lp[1] - (y + d / 2))]; });
        layRun(subB, lenB, d, "B", (u, v) => [x + v, y + d + u], lp => { const u = lp[1] - (y + d); return [u, Math.hypot(Math.max(0, -u, u - lenB), lp[0] - (x + d / 2))]; });
      } else {
        layRun(subA, lenA, d, "A", (u, v) => [x + u, y + v], lp => { const u = lp[0] - x; return [u, Math.hypot(Math.max(0, -u, u - lenA), lp[1] - (y + d / 2))]; });
        layRun(subB, lenB, d, "B", (u, v) => [x + w - v, y + d + u], lp => { const u = lp[1] - (y + d); return [u, Math.hypot(Math.max(0, -u, u - lenB), lp[0] - (x + w - d / 2))]; });
      }
    }
    return { isL, mi, eff, items, runs };
  }
  function kitHandleHit(f, p, k) {
    const lay = kitLayout(f); if (!lay) return null;
    let best = null, bd = Infinity;
    lay.items.forEach(it => {
      if (!it.isApp) return;
      const r = Math.min(105, Math.min(it.len, it.rh) * 0.22, 1.35 / k), rad = Math.max(r * 1.5, 1.5 / k);
      const d = Math.hypot(p[0] - it.c[0], p[1] - it.c[1]);
      if (d < rad && d < bd) { bd = d; best = it; }
    });
    return best;
  }

  // ---- overlay drawing ----
  function overlay(g) {
    let o = g.querySelector(":scope > g.mm-ov");
    if (!o) { o = document.createElementNS(NS, "g"); o.setAttribute("class", "mm-ov"); o.setAttribute("pointer-events", "none"); g.appendChild(o); }
    return o;
  }
  const mk = (o, tag, at) => { const e = document.createElementNS(NS, tag); Object.entries(at).forEach(([a, v]) => e.setAttribute(a, v)); o.appendChild(e); return e; };
  // taisnstūru apvienojuma ārējā kontūra (tikai malas, kam vienā pusē ir platība, otrā nav): zonas, kas sastāv no vairākiem taisnstūriem, rāda kā vienu kontūru
  function unionPath(R) {
    const xs = [...new Set(R.flatMap(q => [q[0], q[0] + q[2]]))].sort((a, b) => a - b), ys = [...new Set(R.flatMap(q => [q[1], q[1] + q[3]]))].sort((a, b) => a - b);
    const cov = (xi, yi) => xi >= 0 && yi >= 0 && xi < xs.length - 1 && yi < ys.length - 1 && R.some(q => xs[xi] >= q[0] - 0.5 && xs[xi + 1] <= q[0] + q[2] + 0.5 && ys[yi] >= q[1] - 0.5 && ys[yi + 1] <= q[1] + q[3] + 0.5);
    let d = "";
    for (let xi = 0; xi < xs.length - 1; xi++) for (let yi = 0; yi < ys.length - 1; yi++) {
      if (!cov(xi, yi)) continue;
      if (!cov(xi, yi - 1)) d += `M${xs[xi]} ${ys[yi]}H${xs[xi + 1]}`;
      if (!cov(xi, yi + 1)) d += `M${xs[xi]} ${ys[yi + 1]}H${xs[xi + 1]}`;
      if (!cov(xi - 1, yi)) d += `M${xs[xi]} ${ys[yi]}V${ys[yi + 1]}`;
      if (!cov(xi + 1, yi)) d += `M${xs[xi + 1]} ${ys[yi]}V${ys[yi + 1]}`;
    }
    return d;
  }
  function rect(o, b, dash, k, pad = 1.2 / k) {   // ~1.2 mm uz papīra; mēbelēm 0, lai rāmis sakrīt ar mēbeli
    mk(o, "rect", { x: b[0] - pad, y: b[1] - pad, width: b[2] - b[0] + 2 * pad, height: b[3] - b[1] + 2 * pad, fill: dash ? "rgba(217,72,15,.10)" : "none", stroke: ACC, "stroke-width": 0.45 / k, "stroke-dasharray": dash ? `${1.4 / k} ${0.9 / k}` : "none" });
  }
  // elements zem kursora: gaiši zils, lai redz, ko paņems klikšķis
  let hovKey = "";
  function drawAxBubbles(o, bubs, k, isHov) {   // būvasu aplīšu zils izcēlums (uzvedot vai atlasot), bez taisnstūra kastes
    const cls = isHov ? "hv" : undefined;
    bubs.forEach(c => {
      mk(o, "circle", Object.assign(cls ? { class: cls } : {}, {
        cx: c.cx, cy: c.cy, r: c.r + (isHov ? 0.35 : 0.45) / k,
        fill: "#2266d8", "fill-opacity": isHov ? 0.18 : 0.24,
        stroke: "#2266d8", "stroke-width": (isHov ? 0.55 : 0.85) / k,
        "pointer-events": "none"
      }));
    });
  }
  function hover(h) {
    const key = h ? [h.it.k, h.it.i, h.it.lv, h.bl.type, h.it.w ? h.it.w.lo : "", h.it.w && h.it.w.v0 != null ? Math.round(h.it.w.axis === "x" ? h.p[1] / 200 : h.p[0] / 200) : ""].join("|") : "";
    if (!h) hovWall = null;
    if (key === hovKey) return; hovKey = key;
    document.querySelectorAll("g.mm-ov .hv").forEach(x => x.remove());
    if (!h || !h.it || !h.it.b || same(h.it, sel)) return;
    const k = ek(h.bl), b = h.it.b.slice();
    if (h.it.bubs && h.it.bubs.length) { drawAxBubbles(overlay(h.bl.g), h.it.bubs, k, true); return; }
    if (h.it.k === "wall") { b[0] = Math.max(b[0], 0); b[2] = Math.min(b[2], M.W); b[1] = Math.max(b[1], 0); b[3] = Math.min(b[3], M.D); }
    if (h.it.k === "wall" && !h.it.w.ext && h.it.w.v0 != null) {
      const w = h.it.w, X = w.axis === "x", u = X ? h.p[1] : h.p[0], er = !!(place && place.t === "erase"), pairs = linePairs(w.axis, w.lo, w.hi), segs = w.free != null && !er ? [[w.v0, w.v1]] : wallChains(pairs); let best = -1, bd = 1e9;   // sienas objekts: rokturi tikai tās īstajos galos, ne krustojumos; dzēšgumijai: posms līdz krustojumam
      if (w.free != null && er) { const cl = segs.map(q => [Math.max(q[0], w.v0), Math.min(q[1], w.v1)]).filter(q => q[1] - q[0] >= 20); segs.length = 0; segs.push(...(cl.length ? cl : [[w.v0, w.v1]])); }
      segs.forEach((q, i) => { const d = u < q[0] ? q[0] - u : u > q[1] ? u - q[1] : 0; if (d < bd) { bd = d; best = i; } });
      if (best >= 0) { hovWall = { bl: h.bl, w, pairs, seg: segs[best] }; if (X) { b[1] = segs[best][0]; b[3] = segs[best][1]; } else { b[0] = segs[best][0]; b[2] = segs[best][1]; } const c = (w.lo + w.hi) / 2, r = 2.4 / k;
        if (!er) segs[best].forEach(e => mk(overlay(h.bl.g), "rect", { class: "hv", x: (X ? c : e) - r, y: (X ? e : c) - r, width: 2 * r, height: 2 * r, fill: "#fff", stroke: "#3d8fe0", "stroke-width": 0.4 / k })); }
    }
    const pd = h.it.k === "furn" ? 0 : 0.8 / k;
    mk(overlay(h.bl.g), "rect", { class: "hv", x: b[0] - pd, y: b[1] - pd, width: b[2] - b[0] + 2 * pd, height: b[3] - b[1] + 2 * pd, rx: 0.6 / k, fill: "#5aa9ff", "fill-opacity": 0.2, stroke: "#3d8fe0", "stroke-width": 0.35 / k, "pointer-events": "none" });
  }
  function label(o, x, y, t, k) {
    mk(o, "text", { x, y, "font-size": 3 / k, "font-family": "Barlow, sans-serif", "font-weight": 600, fill: ACC, stroke: "#fff", "stroke-width": 0.7 / k, "paint-order": "stroke" }).textContent = t;
  }
  // durvīm un logiem plānā: pagaidu mēri līdz tuvākajām šķērssienām (telpas malām) abās pusēs
  function openDims(o, l, it, k, X = M) {
    const L = lv(l, X), ob = ((it.k === "door" ? L.doors : L.windows) || [])[it.i]; if (!ob) return;
    const H = ob.o === "h", a0 = H ? ob.x : ob.y, a1 = a0 + (it.k === "door" ? ob.w : ob.len), c = (a0 + a1) / 2, w0 = H ? ob.y : ob.x, w1 = w0 + (it.k === "door" ? ob.th : T);
    const R = rects(l, X).filter(q => (H ? q[0] <= c && q[2] >= c : q[1] <= c && q[3] >= c));
    const pre = it.k === "door" && ob.side > 0 ? 1 : -1;   // durvis: telpa, uz kuru veras; logs: iekštelpa
    const side = [pre, -pre].map(sd => { const face = sd > 0 ? w1 : w0, q = R.find(r => Math.abs((H ? (sd > 0 ? r[1] : r[3]) : (sd > 0 ? r[0] : r[2])) - face) < 40); return q && { sd, face, q }; }).find(Boolean);
    if (!side) return;
    o = mk(o, "g", { class: "od" });
    const { sd, face, q } = side, lo = H ? q[0] : q[1], hi = H ? q[2] : q[3], at = face + sd * 420, P = (u, v) => (H ? [u, v] : [v, u]);
    const ln = { stroke: ACC, "stroke-width": 0.35 / k };
    [[lo, a0], [a1, hi]].forEach(([u0, u1]) => {
      if (u1 - u0 < 1) return;
      const s0 = P(u0, at), s1 = P(u1, at); mk(o, "line", Object.assign({ x1: s0[0], y1: s0[1], x2: s1[0], y2: s1[1] }, ln));
      [u0, u1].forEach(u => { const e0 = P(u, face), e1 = P(u, at + sd * 120), t0 = P(u - 90, at + 90), t1 = P(u + 90, at - 90);
        mk(o, "line", Object.assign({ x1: e0[0], y1: e0[1], x2: e1[0], y2: e1[1] }, ln, { "stroke-width": 0.2 / k, "stroke-dasharray": `${0.8 / k} ${0.6 / k}` }));
        mk(o, "line", Object.assign({ x1: t0[0], y1: t0[1], x2: t1[0], y2: t1[1] }, ln)); });
      const m = P((u0 + u1) / 2, at - (H ? 1.2 / k : 0)); label(o, m[0] - (H ? 3 / k : -1.2 / k), m[1], `${Math.round(u1 - u0)}`, k);
    });
  }
  // logiem fasādē: pagaidu mēri līdz fasādes malām un no loga apakšas līdz grīdas līmenim (±0,000); tikai kamēr izvēlēts vai velk
  function elevDims(o, bl, it, k, X = M) {
    const b = it.b, sp = span(bl.side), u0 = b[0], u1 = b[2], zb = -b[3]; if (!(u1 > u0)) return;
    o = mk(o, "g", { class: "od" });
    const ln = { stroke: ACC, "stroke-width": 0.35 / k }, ext = { stroke: ACC, "stroke-width": 0.2 / k, "stroke-dasharray": `${0.8 / k} ${0.6 / k}` };
    const tick = (x, y) => mk(o, "line", Object.assign({ x1: x - 90, y1: y + 90, x2: x + 90, y2: y - 90 }, ln));
    const yh = (b[1] + b[3]) / 2;
    [[0, u0], [u1, sp]].forEach(([a, c]) => {
      if (c - a < 1) return;
      mk(o, "line", Object.assign({ x1: a, y1: yh, x2: c, y2: yh }, ln)); tick(a, yh); tick(c, yh);
      label(o, (a + c) / 2 - 3 / k, yh - 1.2 / k, `${Math.round(c - a)}`, k);
    });
    if (it.k === "gw" && X.gableWins[it.i] && !X.gableWins[it.i].z1) {   // slīpā loga augstumi: kreisā mala, vidus, labā mala
      const g = X.gableWins[it.i], H = gwHeights(X, g), z0 = -g.z0, nx = (u1 - u0) > 700 ? 350 : (u1 - u0) / 2;
      const vd = (x, h) => { if (h < 1) return; mk(o, "line", Object.assign({ x1: x, y1: z0, x2: x, y2: z0 - h }, ln)); tick(x, z0); tick(x, z0 - h); label(o, x + 1.2 / k, z0 - h / 2, `${h}`, k); };
      // tikai viens augstuma mērs (lielākais): malu augstumi (piem. 1059) nav vajadzīgi
      if (H.hMax > Math.max(H.hL, H.hR) + 1) vd((u0 + u1) / 2, H.hMax); else if (H.hL >= H.hR) vd(u0 + nx, H.hL); else vd(u1 - nx, H.hR);
      if (g.h == null) {   // [MM] atkāpe no jumta apakšējās plaknes (augšmala pēc jumta)
        const gp = g.gap != null ? +g.gap : 245, xa = H.hMax > Math.max(H.hL, H.hR) + 1 ? (u0 + u1) / 2 : H.hL >= H.hR ? u0 + nx : u1 - nx, ya = z0 - H.hMax;
        if (gp >= 1) { mk(o, "line", Object.assign({ x1: xa, y1: ya, x2: xa, y2: ya - gp }, ln)); tick(xa, ya - gp); label(o, xa + 1.2 / k, ya - gp / 2, `${Math.round(gp)}`, k); }
      }
    }
    if (it.k === "win" || it.k === "door" || (it.k === "gw" && X.gableWins[it.i] && X.gableWins[it.i].z1)) {   // loga / durvju augstums ailā (kā palodzes mērs)
      const x = u0 + (u1 - u0) * .22, hh = b[3] - b[1];
      if (hh > 1) { mk(o, "line", Object.assign({ x1: x, y1: b[1], x2: x, y2: b[3] }, ln)); tick(x, b[1]); tick(x, b[3]); label(o, x + 1.2 / k, (b[1] + b[3]) / 2, `${Math.round(hh)}`, k); }
    }
    if (zb > 1) {
      const x = u0 + (u1 - u0) * .78;
      mk(o, "line", Object.assign({ x1: x, y1: b[3], x2: x, y2: 0 }, ln)); tick(x, b[3]); tick(x, 0);
      mk(o, "line", Object.assign({ x1: x - 400, y1: 0, x2: x + 400, y2: 0 }, ext));
      label(o, x + 1.2 / k, b[3] / 2, `${Math.round(zb)}`, k);
    }
  }
  function rotHandle(o, b, k) {   // ↻ aplis pie mēbeles augšējā labā stūra: viens klikšķis = 90°
    const [x, y] = handlePos(b, k), r = 2.3 / k;
    mk(o, "circle", { cx: x, cy: y, r, fill: ACC, stroke: "#fff", "stroke-width": 0.35 / k });
    // pulksteņrādītāja virzienā: no kreisās puses pāri augšai uz leju, bultas gals apakšā rāda pa kreisi
    const a = r * .52;
    mk(o, "path", { d: `M ${x - a} ${y} A ${a} ${a} 0 1 1 ${x + r * .08} ${y + a}`, fill: "none", stroke: "#fff", "stroke-width": 0.35 / k, "stroke-linecap": "round" });
    mk(o, "path", { d: `M ${x + r * .38} ${y + a - r * .3} L ${x + r * .02} ${y + a} L ${x + r * .38} ${y + a + r * .3}`, fill: "none", stroke: "#fff", "stroke-width": 0.32 / k, "stroke-linejoin": "round", "stroke-linecap": "round" });
  }
  function delHandle(o, b, k) {   // × aplis kreisajā augšējā stūrī: viens klikšķis = dzēst
    const [x, y] = delPos(b, k), r = 2.3 / k, a = r * .36;
    mk(o, "circle", { cx: x, cy: y, r, fill: "#c92a2a", stroke: "#fff", "stroke-width": 0.35 / k });
    mk(o, "path", { d: `M ${x - a} ${y - a} L ${x + a} ${y + a} M ${x + a} ${y - a} L ${x - a} ${y + a}`, stroke: "#fff", "stroke-width": 0.4 / k, "stroke-linecap": "round" });
  }
  function sizeHandles(o, b, k) {
    const s = 2 / k;
    edgeHandles(b).forEach(([, q]) => mk(o, "rect", { x: q[0] - s / 2, y: q[1] - s / 2, width: s, height: s, fill: "#fff", stroke: ACC, "stroke-width": 0.35 / k }));
  }
  function shHandle(o, f, k) {   // zilais punkts uz dušas galvas/maisītāja: velkot maina sienu un vietu gar sienu
    const h = shHandlePos(f, k); if (!h) return;
    const [x, y] = h.pt, [ax, ay] = h.anchor, r = 2.0 / k, a = r * 0.45;
    mk(o, "line", { x1: ax, y1: ay, x2: x, y2: y, stroke: "#2266d8", "stroke-width": 0.35 / k, "stroke-dasharray": `${0.9 / k} ${0.7 / k}` });
    mk(o, "circle", { cx: ax, cy: ay, r: 0.7 / k, fill: "#2266d8" });
    mk(o, "circle", { cx: x, cy: y, r, fill: "#2266d8", stroke: "#fff", "stroke-width": 0.35 / k });
    mk(o, "path", { d: `M ${x - a} ${y} H ${x + a} M ${x} ${y - a} V ${y + a}`, stroke: "#fff", "stroke-width": 0.32 / k, "stroke-linecap": "round" });
  }
  function kitHandle(o, f, k) {   // zilie punkti uz katras virtuves tehnikas komponentes: velkot pārvieto pa virsmu / uz otru spārnu ar spoku
    const lay = kitLayout(f); if (!lay) return;
    const g = mk(o, "g", { class: "kmh" });
    lay.items.forEach(it => {
      if (!it.isApp) return;
      const [x, y] = it.c, r = Math.min(105, Math.min(it.len, it.rh) * 0.22, 1.35 / k), a = r * 0.44;
      mk(g, "circle", { cx: x, cy: y, r, fill: "#2266d8", "fill-opacity": 0.88, stroke: "#fff", "stroke-width": Math.min(22, 0.28 / k) });
      mk(g, "path", { d: `M ${x - a} ${y} H ${x + a} M ${x} ${y - a} V ${y + a}`, stroke: "#fff", "stroke-width": Math.min(18, 0.24 / k), "stroke-linecap": "round" });
    });
  }
  // ---- palīglīnijas: lapas koordinātās (mm uz papīra), tikai redaktorā; pielīp elementu malām un stūriem ----
  const GC = "#1a9bd7", GUIDES = () => ((M.projekts || {}).guides || []);
  const vbS = () => { const v = sheet().viewBox.baseVal; return [v.width || 297, v.height || 420]; };
  const toSheet = (cx, cy) => { const q = new DOMPoint(cx, cy).matrixTransform(sheet().getScreenCTM().inverse()); return [q.x, q.y]; };
  const pxU = () => sheet().getBoundingClientRect().width / vbS()[0];   // ekrāna pikseļi uz vienu lapas mm
  function guideEnds(gd) {
    const [W, H] = vbS();
    if (gd.o === "v") return [[gd.at, 0], [gd.at, H]];
    if (gd.o === "h") return [[0, gd.at], [W, gd.at]];
    const r = gd.a * Math.PI / 180, L = W + H; return [[gd.x - Math.cos(r) * L, gd.y - Math.sin(r) * L], [gd.x + Math.cos(r) * L, gd.y + Math.sin(r) * L]];
  }
  // [MM] pārbīdot noliktu palīglīniju: nobīde modeļa mm (pēc zīmējuma zem kursora), pēc atlaišanas to var ierakstīt precīzi (EZIZ 2026-12-30)
  function gdScale(cx, cy) {   // modeļa mm uz vienu lapas mm
    const B = blocks(), at = B.find(b => { const r = b.g.getBoundingClientRect(); return cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom; }) || B.find(b => b.type === "plan") || B[0];
    return at ? pxU() / Math.abs(at.g.getScreenCTM().a) : 100;
  }
  function gdOffset(a, b) {   // nobīde lapas mm no palīglīnijas a līdz b (slīpajai: perpendikulāri)
    if (a.o !== "s") return b.at - a.at;
    const r = a.a * Math.PI / 180; return -(b.x - a.x) * Math.sin(r) + (b.y - a.y) * Math.cos(r);
  }
  // [MM] velkot palīglīniju, mēru raksta uzreiz ar klaviatūru + Enter (kā SketchUp), bez klikšķiem (EZIZ 2026-12-30)
  function gdMoved(from, to, v, k) {   // palīglīnija v mm attālumā no sākuma vietas vilkšanas virzienā (mīnus = pretēji)
    const d = (gdOffset(from, to) < 0 ? -1 : 1) * v / k, g = Object.assign({}, from);
    if (from.o === "s") { const r = from.a * Math.PI / 180; g.x = +(from.x - Math.sin(r) * d).toFixed(3); g.y = +(from.y + Math.cos(r) * d).toFixed(3); } else g.at = +(from.at + d).toFixed(3);
    return g;
  }
  function gdKey(e) {
    if (!drag || drag.gi == null || drag.isNew || !drag.moved || !drag.ng || e.ctrlKey || e.metaKey || e.altKey) return false;
    const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    const t = drag.typed || "", v = parseFloat(t.replace(",", "."));
    if (/^[0-9]$/.test(e.key) || ((e.key === "," || e.key === ".") && t && !/[.,]/.test(t)) || (e.key === "-" && !t)) drag.typed = t + e.key;
    else if (e.key === "Backspace" && t) drag.typed = t.slice(0, -1);
    else if (e.key === "Escape") { stop(); drag = null; document.body.style.cursor = ""; drawGuides(); return true; }
    else if (e.key === "Enter" && t && isFinite(v)) {
      stop(); const d = drag, k = gdScale(d.cx, d.cy), N = clone(M); drag = null; document.body.style.cursor = "";
      const g = gdMoved(d.gd, d.ng, v, k); N.projekts.guides[d.gi] = g; post({ t: "edit", model: N, sel }); return true;
    } else return false;
    stop(); const n = parseFloat(drag.typed.replace(",", "."));
    drawGuides(isFinite(n) ? gdMoved(drag.gd, drag.ng, n, gdScale(drag.cx, drag.cy)) : drag.ng); return true;
  }
  function gdInput(i, from, to, cx, cy) {
    const off = gdOffset(from, to);
    drawGuides(to);
    document.querySelectorAll("input.mm-idim-ed").forEach(x => x.remove());
    const k = gdScale(cx, cy), old = Math.round(Math.abs(off) * k), sign = off < 0 ? -1 : 1, inp = document.createElement("input");
    inp.type = "text"; inp.inputMode = "decimal"; inp.className = "mm-idim-ed mm-gd-ed"; inp.value = String(old);
    inp.title = "Nobīde mm: ieraksti precīzu attālumu un Enter (mīnus = pretējā virzienā)";
    inp.style.cssText = `position:fixed;z-index:99999;left:${Math.round(cx + 14)}px;top:${Math.round(cy + 14)}px;width:84px;height:24px;font:600 13px system-ui;text-align:center;border:2px solid #2266d8;border-radius:4px;background:#fff;color:#111;outline:none;box-shadow:0 2px 8px rgba(0,0,0,.2)`;
    let done = false; const close = () => { if (!done) { done = true; inp.remove(); } };
    const go = () => {   // Enter vai klikšķis citur: ierakstītais attālums; nemainīts = kur nolikta velkot
      if (done) return;
      const v = parseFloat(String(inp.value).replace(",", ".")); close();
      const N = clone(M), g = ((N.projekts || {}).guides || [])[i]; if (!g) return;
      if (!isFinite(v) || v === old) { if (g.o === "s") { g.x = to.x; g.y = to.y; } else g.at = to.at; }
      else {
        const d = sign * v / k;
        if (g.o === "s") { const r = from.a * Math.PI / 180; g.x = +(from.x - Math.sin(r) * d).toFixed(3); g.y = +(from.y + Math.cos(r) * d).toFixed(3); } else g.at = +(from.at + d).toFixed(3);
      }
      post({ t: "edit", model: N, sel });
    };
    inp.addEventListener("keydown", e => { e.stopPropagation(); if (e.key === "Enter") { e.preventDefault(); go(); } else if (e.key === "Escape") { e.preventDefault(); close(); drawGuides(); } });
    inp.addEventListener("blur", go); inp.addEventListener("mousedown", e => e.stopPropagation()); inp.addEventListener("pointerdown", e => e.stopPropagation());
    document.documentElement.appendChild(inp); inp.focus(); inp.select();
  }
  function drawGuides(extra) {
    const sv = sheet(); if (!sv) return;
    sv.querySelectorAll(":scope > g.mm-gd").forEach(e => e.remove());
    const g = mk(sv, "g", { class: "mm-gd", "pointer-events": "none" });
    const [W, H] = vbS(); mk(g, "clipPath", { id: "mmGdClip" }).appendChild(Object.assign(document.createElementNS(NS, "rect"), {})).setAttribute("width", W);
    g.querySelector("#mmGdClip rect").setAttribute("height", H);
    // tālummaiņa ir CSS transform uz body, tāpēc vector-effect="non-scaling-stroke" Chrome nestrādā: biezumu pikseļos pārrēķina lapas mm
    const u = 1 / pxU();
    const line = (gd, col, w, dash, op) => { const [a, b] = guideEnds(gd); mk(g, "line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: col, "stroke-width": w * u, "stroke-opacity": op || 1, "clip-path": "url(#mmGdClip)", ...(dash ? { "stroke-dasharray": dash.map(v => v * u).join(" ") } : {}) }); };
    GUIDES().forEach((gd, i) => { const on = sel && sel.k === "guide" && sel.i === i; if (drag && drag.gi === i) return; line(gd, on ? ACC : GC, on ? 1.5 : 1, null, on ? 1 : .75); });
    if (extra) { line(extra, GC, 1, [5, 4]); if (extra.hit) mk(g, "circle", { cx: extra.hp[0], cy: extra.hp[1], r: 3.5 * u, fill: "#fff", stroke: GC, "stroke-width": 1.5 * u }); }
    if (extra && drag && drag.gi != null && drag.cx != null) {   // mērs: par cik pārbīdīta
      const from = drag.gd, off = gdOffset(from, extra), mm = Math.round(Math.abs(off) * gdScale(drag.cx, drag.cy)), [x, y] = toSheet(drag.cx, drag.cy);
      line(from, GC, 1, [2, 3], .6);
      const r = from.o === "s" ? from.a * Math.PI / 180 : 0, nx = from.o === "v" ? 1 : from.o === "h" ? 0 : -Math.sin(r), ny = from.o === "h" ? 1 : from.o === "v" ? 0 : Math.cos(r);
      const ex = from.o === "v" ? extra.at : x, ey = from.o === "h" ? extra.at : y;   // mēra līnija pie kursora, perpendikulāri palīglīnijai
      mk(g, "line", { x1: ex - nx * off, y1: ey - ny * off, x2: ex, y2: ey, stroke: GC, "stroke-width": 1.5 * u });
      const t = mk(g, "text", { class: "mm-gd-mm", x: x + 14 * u, y: y - 10 * u, "font-size": 13 * u, "font-weight": 700, "font-family": "system-ui,sans-serif", fill: "#0b6a99", stroke: "#fff", "stroke-width": 4 * u, "paint-order": "stroke" });
      t.textContent = drag.typed ? drag.typed + " mm ⏎" : mm + " mm";
    }
    document.querySelectorAll("g.mm-ov .gd-win").forEach(x => x.remove());
    if (place && (place.t === "win" || place.t === "gwin") && M.windows && M.windows.length) {
      for (const bl of blocks()) {
        if (bl.lv !== "loft" || !bl.plan) continue;
        const o = overlay(bl.g), k = ek(bl), gg = mk(o, "g", { class: "gd-win", "pointer-events": "none" });
        M.windows.forEach(w => {
          const hz = w.o === "h";
          mk(gg, "rect", { x: w.x, y: w.y, width: hz ? w.len : T, height: hz ? T : w.len, fill: "rgba(34,102,216,0.14)", stroke: ACC, "stroke-width": 1.2 / k, "stroke-dasharray": `${4 / k} ${3 / k}` });
        });
      }
    }
  }
  // 1. stāva starpsienas (sprauga 80..260 mm starp telpām + brīvās sienas): Ghost režīmam, mansarda paneļa pielipšanai un palīglīnijām
  function mainPartWalls(X = M) {
    const R = (X.rooms || []).flatMap(r => r.r || []), out = [], seen = new Set();
    const add = (axis, lo, hi, a, b) => {
      const k = `${axis}:${Math.round(lo)}:${Math.round(hi)}:${Math.round(a)}:${Math.round(b)}`;
      if (seen.has(k)) return; seen.add(k);
      out.push({ axis, lo: +lo.toFixed(1), hi: +hi.toFixed(1), mid: +((lo + hi) / 2).toFixed(1), a: +a.toFixed(1), b: +b.toFixed(1) });
    };
    if (!X.sienas_v2) R.forEach(p => R.forEach(q => {
      if (p === q) return;
      const gx = q[0] - (p[0] + p[2]), gy = q[1] - (p[1] + p[3]);
      if (gx >= 80 && gx <= 260) { const y0 = Math.max(p[1], q[1]), y1 = Math.min(p[1] + p[3], q[1] + q[3]); if (y1 - y0 > 50) add("x", p[0] + p[2], q[0], y0, y1); }
      if (gy >= 80 && gy <= 260) { const x0 = Math.max(p[0], q[0]), x1 = Math.min(p[0] + p[2], q[0] + q[2]); if (x1 - x0 > 50) add("y", p[1] + p[3], q[1], x0, x1); }
    }));
    (X.freeWalls || []).forEach(f => {
      if (f[2] <= 300) add("x", f[0], f[0] + f[2], f[1], f[1] + f[3]);
      else if (f[3] <= 300) add("y", f[1], f[1] + f[3], f[0], f[0] + f[2]);
    });
    return out;
  }
  // Ghost režīms mansarda plānā: caurspīdīgs 1. stāva pārklājums (starpsienas, to asis, telpu nosaukumi, durvis)
  function drawGhost() {
    document.querySelectorAll("g.mm-ghost").forEach(e => e.remove());
    if (!loftGhost || !M.loft) return;
    const bl = blocks().find(b => b.type === "plan" && b.lv === "loft"); if (!bl) return;
    const k = ek(bl), ov = bl.g.querySelector(":scope > g.mm-ov");
    const g = document.createElementNS(NS, "g");
    g.setAttribute("class", "mm-ghost"); g.setAttribute("pointer-events", "none");
    if (ov) bl.g.insertBefore(g, ov); else bl.g.appendChild(g);
    const C = "#2266d8";
    // 1. stāva telpu kontūras un nosaukumi
    (M.rooms || []).forEach(rm => {
      if (!rm.r || !rm.r.length) return;
      mk(g, "path", { d: unionPath(rm.r), fill: "none", stroke: C, "stroke-width": 0.4 / k, "stroke-opacity": 0.32, "stroke-dasharray": `${2 / k} ${1.5 / k}` });
      const big = rm.r.slice().sort((a, b) => b[2] * b[3] - a[2] * a[3])[0];
      if (rm.n && big && big[2] > 600 && big[3] > 500) {
        const tx = mk(g, "text", { x: big[0] + big[2] / 2, y: big[1] + big[3] / 2, fill: C, "fill-opacity": 0.42, "font-size": 2.4 / k, "font-family": "system-ui,sans-serif", "font-weight": 600, "text-anchor": "middle", "dominant-baseline": "central" });
        tx.textContent = rm.n;
      }
    });
    // 1. stāva starpsienas (pildīta josla + malas + vidus ass)
    mainPartWalls().forEach(w => {
      const X = w.axis === "x";
      mk(g, "rect", { x: X ? w.lo : w.a, y: X ? w.a : w.lo, width: X ? w.hi - w.lo : w.b - w.a, height: X ? w.b - w.a : w.hi - w.lo, fill: C, "fill-opacity": 0.16, stroke: C, "stroke-width": 0.55 / k, "stroke-opacity": 0.68 });
      mk(g, "line", { x1: X ? w.mid : w.a, y1: X ? w.a : w.mid, x2: X ? w.mid : w.b, y2: X ? w.b : w.mid, stroke: C, "stroke-width": 0.35 / k, "stroke-opacity": 0.55, "stroke-dasharray": `${2.6 / k} ${1.2 / k} ${0.6 / k} ${1.2 / k}` });
    });
    // 1. stāva iekšdurvis (ailu atzīmes)
    (M.doors || []).forEach(d => {
      if (d.entry) return;
      const th = +d.th || 195, H = d.o === "h";
      mk(g, "rect", { x: d.x, y: d.y, width: H ? d.w : th, height: H ? th : d.w, fill: "#fff", "fill-opacity": 0.55, stroke: C, "stroke-width": 0.4 / k, "stroke-opacity": 0.45, "stroke-dasharray": `${1.5 / k} ${1 / k}` });
    });
    // 1. stāva logi (ailu atzīmes ārsienās)
    (M.windows || []).forEach(w => {
      const H = w.o === "h";
      mk(g, "rect", { x: w.x, y: w.y, width: H ? w.len : T, height: H ? T : w.len, fill: C, "fill-opacity": 0.18, stroke: C, "stroke-width": 0.6 / k, "stroke-opacity": 0.75, "stroke-dasharray": `${2 / k} ${1.2 / k}` });
    });
    // mansarda paneļa velkamās malas (Ghost režīmā redzamas uzreiz, var satvert ar peli)
    const idx = (M.loft.rooms || []).findIndex(rm => !rm.void && rm.r && rm.r.length);
    if (idx >= 0 && !(sel && sel.k === "stamp" && sel.lv === "loft" && sel.i === idx)) {
      zoneHandlesFor("loft", idx).forEach(h => {
        const s0 = 2.4 / k;
        mk(g, "line", Object.assign(h.ax === "x" ? { x1: h.v, y1: h.s0, x2: h.v, y2: h.s1 } : { x1: h.s0, y1: h.v, x2: h.s1, y2: h.v }, { stroke: C, "stroke-width": 1.1 / k, "stroke-opacity": 0.72 }));
        mk(g, "rect", { x: h.pt[0] - s0 / 2, y: h.pt[1] - s0 / 2, width: s0, height: s0, fill: "#fff", stroke: C, "stroke-width": 0.45 / k });
      });
    }
  }
  // ---- Karkasa Ghost (1. stāvs): C24 statņi, T/L pieslēguma kastes, ailu konflikti un pielipšana kastēm ----
  function karLayerDims() {
    let dExt = 145, off = 71;
    try {
      const s1 = typeof LAYERS === "function" && LAYERS("S1") && LAYERS("S1").layers;
      if (Array.isArray(s1)) {
        let o = 0;
        for (const l of s1) {
          const t = +l[1] || 0, kd = l[2] || "";
          if (kd === "i" || (/^C24/i.test(String(l[0] || "")) && t >= 95)) { dExt = t; off = o; break; }
          if (kd !== "n") o += t;
        }
      }
    } catch (_) {}
    return { dExt, off };
  }
  function karPlanGeom(X) {
    X = X || M;
    const B = 45, { dExt, off } = karLayerDims(), W = +X.W || 0, D = +X.D || 0;
    const panels = [], boxes = [], studs = [], conflicts = [];
    const pushBox = (o, c, lo, hi, u0, u1, kind) => {
      if (u1 - u0 < 40) return;
      if (boxes.some(b => b.o === o && Math.abs(b.c - c) < 40 && Math.abs(b.u0 - u0) < 25 && Math.abs(b.u1 - u1) < 25)) return;
      boxes.push({ o, c: +c.toFixed(1), lo: +lo.toFixed(1), hi: +hi.toFixed(1), u0: +u0.toFixed(1), u1: +u1.toFixed(1), kind });
    };
    // 1) Ja ir svaigi karkass.py dati (karData no servera vai sākotnējā momentuzņēmuma), projicē reālās detaļas plānā
    if (karData && Array.isArray(karData.paneli) && Array.isArray(karData.det)) {
      const byPan = karData.paneli.map(() => []);
      karData.paneli.forEach((P, pi) => {
        const hz = Math.abs(P.d[0]) > Math.abs(P.d[1]), pD = +P.D || dExt, pL = +P.L || 0;
        if (pL > 0) {
          const pts = [[0, 0], [pL, 0], [pL, pD], [0, pD]].map(([u, v]) => [P.o[0] + P.d[0] * u + P.n[0] * v, P.o[1] + P.d[1] * u + P.n[1] * v]);
          const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]);
          panels.push({ x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys), id: P.id, kind: P.kind });
        }
        byPan[pi] = { P, hz, pD, juncs: [] };
      });
      karData.det.forEach(item => {
        const [pi, role, poly, hh, nos, sd] = item;
        if (!/^(stud|junction|junction_rot|king|jack|ridge)$/.test(role || "") && !(nos && /^VERT/.test(nos))) return;
        const info = byPan[pi]; if (!info) return;
        const { P, hz, pD } = info;
        const us = poly.map(q => q[0]), u0 = Math.min(...us), u1 = Math.max(...us);
        const isRot = role === "junction_rot";
        const v0 = isRot ? (sd < 0 ? 0 : Math.max(0, pD - B)) : 0, v1 = isRot ? (sd < 0 ? Math.min(B, pD) : pD) : pD;
        const pts = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => [P.o[0] + P.d[0] * u + P.n[0] * v, P.o[1] + P.d[1] * u + P.n[1] * v]);
        const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]);
        const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
        studs.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0, role });
        if (role === "junction" || role === "junction_rot") {
          const pU0 = hz ? x0 : y0, pU1 = hz ? x1 : y1, lo = hz ? Math.min(P.o[1], P.o[1] + P.n[1] * pD) : Math.min(P.o[0], P.o[0] + P.n[0] * pD);
          info.juncs.push({ u0: pU0, u1: pU1, lo, hi: lo + pD, c: lo + pD / 2 });
        }
      });
      byPan.forEach(info => {
        if (!info || !info.juncs.length) return;
        const js = info.juncs.slice().sort((a, b) => a.u0 - b.u0);
        let cur = Object.assign({}, js[0]);
        for (let i = 1; i < js.length; i++) {
          if (js[i].u0 <= cur.u1 + 55) cur.u1 = Math.max(cur.u1, js[i].u1);
          else { pushBox(info.hz ? "h" : "v", cur.c, cur.lo, cur.hi, cur.u0, cur.u1, "T"); cur = Object.assign({}, js[i]); }
        }
        pushBox(info.hz ? "h" : "v", cur.c, cur.lo, cur.hi, cur.u0, cur.u1, "T");
      });
    } else {
      // 2) Tūlītējs tiešsaistes C24 karkasa aprēķins no modeļa (strādā arī bez servera un reāllaikā velkot)
      const walls = [
        { o: "h", lo: off, hi: off + dExt, c: off + dExt / 2, u0: off, u1: W - off, ext: true, dp: dExt },
        { o: "h", lo: D - off - dExt, hi: D - off, c: D - off - dExt / 2, u0: off, u1: W - off, ext: true, dp: dExt },
        { o: "v", lo: off, hi: off + dExt, c: off + dExt / 2, u0: off + dExt, u1: D - off - dExt, ext: true, dp: dExt },
        { o: "v", lo: W - off - dExt, hi: W - off, c: W - off - dExt / 2, u0: off + dExt, u1: D - off - dExt, ext: true, dp: dExt },
      ];
      wallStrips("main").forEach(([wx, wy, ww, wh, wo]) => {
        if (wx < -10 || wy < -10 || wx + ww > W + 10 || wy + wh > D + 10) return;
        const v = wo === "v", th = v ? ww : wh, dp = Math.max(45, +(th - 50).toFixed(1)), pad = (th - dp) / 2;
        walls.push({ o: wo, lo: (v ? wx : wy) + pad, hi: (v ? wx : wy) + pad + dp, c: (v ? wx : wy) + th / 2, u0: v ? wy : wx, u1: v ? wy + wh : wx + ww, ext: false, dp });
      });
      walls.forEach((wl, wi) => {
        const hz = wl.o === "h";
        panels.push({ x: hz ? wl.u0 : wl.lo, y: hz ? wl.lo : wl.u0, w: hz ? wl.u1 - wl.u0 : wl.dp, h: hz ? wl.dp : wl.u1 - wl.u0, kind: wl.ext ? "arsiena" : "starpsiena" });
        const addS = (a, b, role, sd) => {
          if (b - a < 10) return;
          const v0 = role === "junction_rot" ? (sd < 0 ? wl.lo : wl.hi - B) : wl.lo;
          const v1 = role === "junction_rot" ? (sd < 0 ? wl.lo + B : wl.hi) : wl.hi;
          studs.push(hz ? { x: a, y: v0, w: b - a, h: v1 - v0, role } : { x: v0, y: a, w: v1 - v0, h: b - a, role });
        };
        addS(wl.u0, wl.u0 + B, "stud", 0); addS(wl.u1 - B, wl.u1, "stud", 0);
        const fixed = [[wl.u0, wl.u0 + B], [wl.u1 - B, wl.u1]];
        if (wl.ext && hz) {   // ārsienas stūru kastes
          const sd = wl.c < D / 2 ? 1 : -1;
          addS(wl.u0 + B, wl.u0 + B + dExt, "junction_rot", sd); addS(wl.u0 + B + dExt, wl.u0 + 2 * B + dExt, "junction", 0);
          addS(wl.u1 - B - dExt, wl.u1 - B, "junction_rot", sd); addS(wl.u1 - 2 * B - dExt, wl.u1 - B - dExt, "junction", 0);
          pushBox("h", wl.c, wl.lo, wl.hi, wl.u0, wl.u0 + 2 * B + dExt, "L");
          pushBox("h", wl.c, wl.lo, wl.hi, wl.u1 - 2 * B - dExt, wl.u1, "L");
          fixed.push([wl.u0, wl.u0 + 2 * B + dExt], [wl.u1 - 2 * B - dExt, wl.u1]);
        }
        // T-mezglu kastes: perpendikulārās starpsienas, kas pieslēdzas šai sienai
        walls.forEach((q, qi) => {
          if (qi === wi || q.o === wl.o || q.ext) return;
          [[q.u0, q.u1], [q.u1, q.u0]].forEach(([endC, othC]) => {
            if (Math.abs(endC - wl.c) > wl.dp / 2 + 80 || q.c < wl.u0 - 10 || q.c > wl.u1 + 10) return;
            const sd = othC > wl.c ? 1 : -1, jw = Math.max(45, q.dp), ju0 = q.c - jw / 2, ju1 = q.c + jw / 2;
            if (ju0 - B < wl.u0 - 5 || ju1 + B > wl.u1 + 5) return;
            addS(ju0 - B, ju0, "junction", 0); addS(ju0, ju1, "junction_rot", sd); addS(ju1, ju1 + B, "junction", 0);
            pushBox(wl.o, wl.c, wl.lo, wl.hi, ju0 - B, ju1 + B, "T");
            fixed.push([ju0 - B, ju1 + B]);
          });
        });
        // ailu statņi (durvis un logi šajā sienā)
        const ops = [];
        (X.doors || []).forEach(dr => { if (dr.o !== wl.o) return; const dc = (hz ? dr.y : dr.x) + (+dr.th || 195) / 2; if (Math.abs(dc - wl.c) > 95) return; const a0 = hz ? dr.x : dr.y, a1 = a0 + dr.w; if (a1 > wl.u0 && a0 < wl.u1) ops.push([a0, a1]); });
        if (wl.ext) (X.windows || []).forEach(wn => { if (wn.o !== wl.o) return; const wc = (hz ? wn.y : wn.x) + T / 2; if (Math.abs(wc - wl.c) > 120) return; const a0 = hz ? wn.x : wn.y, a1 = a0 + wn.len; if (a1 > wl.u0 && a0 < wl.u1) ops.push([a0, a1]); });
        ops.forEach(([a0, a1]) => {
          addS(a0 - B, a0, "king", 0); addS(a0 - 2 * B, a0 - B, "king", 0);
          addS(a1, a1 + B, "king", 0); addS(a1 + B, a1 + 2 * B, "king", 0);
          fixed.push([a0 - 2 * B, a1 + 2 * B]);
        });
        // parastie c/c 600 statņi brīvajos posmos
        for (let u = wl.u0 + 600; u < wl.u1 - B - 40; u += 600) {
          if (fixed.some(([f0, f1]) => u + B > f0 - 40 && u < f1 + 40)) continue;
          addS(u, u + B, "stud", 0);
        }
      });
    }
    // 3) Konfliktu pārbaude: vai kāda durvju vai loga aila pārklājas ar kasti vai atstāj < 45 mm spraugu
    const checkOp = (o, a0, a1, wc, name) => {
      boxes.forEach(b => {
        if (b.o !== o || Math.abs(b.c - wc) > 95) return;
        if (a0 < b.u1 - 1 && a1 > b.u0 + 1) {
          const c0 = Math.max(a0, b.u0), c1 = Math.min(a1, b.u1);
          conflicts.push({ x: o === "h" ? c0 : b.lo - 15, y: o === "h" ? b.lo - 15 : c0, w: o === "h" ? Math.max(30, c1 - c0) : b.hi - b.lo + 30, h: o === "h" ? b.hi - b.lo + 30 : Math.max(30, c1 - c0), msg: name + " pārklājas ar kasti" });
        } else {
          const g = a0 >= b.u1 ? a0 - b.u1 : b.u0 - a1;
          if (g > 1 && g < B - 1) {
            const c0 = a0 >= b.u1 ? b.u1 : a1, c1 = a0 >= b.u1 ? a0 : b.u0;
            conflicts.push({ x: o === "h" ? c0 : b.lo - 15, y: o === "h" ? b.lo - 15 : c0, w: o === "h" ? Math.max(25, c1 - c0) : b.hi - b.lo + 30, h: o === "h" ? b.hi - b.lo + 30 : Math.max(25, c1 - c0), msg: `${name}: sprauga ${Math.round(g)} mm līdz kastei (< 45 mm)` });
          }
        }
      });
    };
    (X.doors || []).forEach(dr => { const hz = dr.o === "h"; checkOp(dr.o, hz ? dr.x : dr.y, (hz ? dr.x : dr.y) + dr.w, (hz ? dr.y : dr.x) + (+dr.th || 195) / 2, "Durvis"); });
    (X.windows || []).forEach(wn => { const hz = wn.o === "h"; checkOp(wn.o, hz ? wn.x : wn.y, (hz ? wn.x : wn.y) + wn.len, (hz ? wn.y : wn.x) + T / 2, "Logs"); });
    return { panels, boxes, studs, conflicts };
  }
  function karSnapOpening(o, v, len, lim, th) {
    if (!karGhost) return null;
    const kg = karPlanGeom(M), hz = o.o === "h", wc = (hz ? o.y : o.x) + (th || T) / 2, B = 45;
    const cands = [];
    kg.boxes.forEach(b => {
      if (b.o !== o.o || Math.abs(b.c - wc) > 105) return;
      [[0, "Kaste (0 mm)", 0, 75], [B, "Kaste +45 mm", 1, 55], [2 * B, "Kaste +90 mm", 2, 40]].forEach(([gap, lbl, prio, rad]) => {
        cands.push({ nv: b.u1 + gap, lineAt: b.u1 + gap, lbl, prio, rad });
        cands.push({ nv: b.u0 - gap - len, lineAt: b.u0 - gap, lbl, prio, rad });
      });
    });
    kg.studs.forEach(st => {
      if (st.role !== "stud") return;
      const sc = hz ? st.y + st.h / 2 : st.x + st.w / 2;
      if (Math.abs(sc - wc) > 105) return;
      const s0 = hz ? st.x : st.y, s1 = hz ? st.x + st.w : st.y + st.h;
      cands.push({ nv: s1, lineAt: s1, lbl: "Statnis", prio: 3, rad: 32 });
      cands.push({ nv: s0 - len, lineAt: s0, lbl: "Statnis", prio: 3, rad: 32 });
    });
    let best = null;
    cands.forEach(c => {
      if (c.nv < T - 1 || c.nv > lim - T - len + 1) return;
      const d = Math.abs(c.nv - v);
      if (d > c.rad) return;
      if (!best || c.prio < best.prio || (c.prio === best.prio && d < best.d)) best = Object.assign({ d }, c);
    });
    return best ? { v: +Math.max(T, Math.min(lim - T - len, best.nv)).toFixed(1), lineAt: +best.lineAt.toFixed(1), lbl: best.lbl } : null;
  }
  function drawKarGhost() {
    document.querySelectorAll("g.mm-kar-ghost").forEach(e => e.remove());
    if (!karGhost) return;
    const bl = blocks().find(b => b.type === "plan" && b.lv === "main"); if (!bl) return;
    const k = ek(bl), ov = bl.g.querySelector(":scope > g.mm-ov");
    const g = document.createElementNS(NS, "g");
    g.setAttribute("class", "mm-ghost-ed mm-kar-ghost"); g.setAttribute("pointer-events", "none");
    if (ov) bl.g.insertBefore(g, ov); else bl.g.appendChild(g);
    const kg = karPlanGeom(M);
    // 1) Karkasa paneļu robežas
    kg.panels.forEach(p => { mk(g, "rect", { x: p.x, y: p.y, width: p.w, height: p.h, fill: "rgba(139,90,43,.07)", stroke: "#8b5a2b", "stroke-width": 0.35 / k, "stroke-opacity": 0.48, "stroke-dasharray": `${1.8 / k} ${1.2 / k}` }); });
    // 2) Visi C24 statņi (parastie, ailu un kastu)
    kg.studs.forEach(st => {
      const isBox = st.role === "junction" || st.role === "junction_rot", isOp = st.role === "king" || st.role === "jack";
      const col = isBox ? "#0b7285" : isOp ? "#d97706" : "#8b5a2b";
      const op = isBox ? 0.38 : isOp ? 0.36 : 0.28;
      mk(g, "rect", { x: st.x, y: st.y, width: st.w, height: st.h, fill: col, "fill-opacity": op, stroke: col, "stroke-width": (isBox ? 0.5 : 0.32) / k, "stroke-opacity": isBox ? 0.85 : 0.65 });
      if (st.role === "junction_rot") mk(g, "path", { d: `M ${st.x} ${st.y} L ${st.x + st.w} ${st.y + st.h} M ${st.x + st.w} ${st.y} L ${st.x} ${st.y + st.h}`, stroke: col, "stroke-width": 0.32 / k, "stroke-opacity": 0.75 });
    });
    // 3) Pieslēgumu kastes (T / L mezgli) — izceltas kontūras
    kg.boxes.forEach(b => {
      const hz = b.o === "h", x = hz ? b.u0 : b.lo, y = hz ? b.lo : b.u0, w = hz ? b.u1 - b.u0 : b.hi - b.lo, h = hz ? b.hi - b.lo : b.u1 - b.u0;
      mk(g, "rect", { x, y, width: w, height: h, fill: "none", stroke: "#0b7285", "stroke-width": 0.65 / k, "stroke-opacity": 0.9, "data-kbox": 1 });
    });
    // 4) Konflikti starp ailām un kastēm (kompakts sarkans izcēlums, neaizsedz durvis)
    kg.conflicts.forEach(cf => {
      mk(g, "rect", { x: cf.x, y: cf.y, width: cf.w, height: cf.h, fill: "rgba(220,38,38,.26)", stroke: "#dc2626", "stroke-width": 16, "stroke-dasharray": "45 30", "data-kconf": 1 });
      const cx = cf.x + cf.w / 2, cy = cf.y + cf.h / 2, r = Math.min(75, Math.max(45, 0.7 / k));
      mk(g, "circle", { cx, cy, r, fill: "#dc2626", stroke: "#fff", "stroke-width": 10 });
      const tx = mk(g, "text", { x: cx, y: cy, fill: "#fff", "font-size": r * 1.35, "font-family": "system-ui,sans-serif", "font-weight": 700, "text-anchor": "middle", "dominant-baseline": "central" });
      tx.textContent = "!";
    });
    post({ t: "karInfo", boxes: kg.boxes.length, conflicts: kg.conflicts.length });
  }
  // pielipšanas punkti lapas koordinātās: visu elementu malas plānos un fasādēs, sienu un telpu malas, stūri
  function guidePts() {
    const sv = sheet(), RI = sv.getScreenCTM().inverse(), xs = [], ys = [], pts = [];
    blocks().forEach(bl => {
      const m = RI.multiply(bl.g.getScreenCTM()), T2 = (x, y) => { const q = new DOMPoint(x, y).matrixTransform(m); return [q.x, q.y]; };
      const box = b => { if (b.some(v => !isFinite(v) || Math.abs(v) > 1e7)) return; const a = T2(b[0], b[1]), c = T2(b[2], b[3]), y0 = Math.min(a[1], c[1]), y1 = Math.max(a[1], c[1]), x0 = Math.min(a[0], c[0]), x1 = Math.max(a[0], c[0]); xs.push([a[0], y0, y1], [c[0], y0, y1]); ys.push([a[1], x0, x1], [c[1], x0, x1]); pts.push(a, c, [a[0], c[1]], [c[0], a[1]]); };
      try { items(bl).forEach(it => it.b && box(it.b)); } catch (e) {}
      if (bl.type === "plan") {
        rects(bl.lv).forEach(box); box([0, 0, M.W, M.D]);
        (M.poly || []).forEach(q => { const a = T2(q[0], q[1]); xs.push([a[0], a[1], a[1]]); ys.push([a[1], a[0], a[0]]); pts.push(a); });
        if (bl.lv === "loft") {   // mansarda plānā palīglīnijas pielīp arī pie 1. stāva starpsienu malām un asīm (Ghost režīmā)
          rects("main").forEach(box);
          mainPartWalls().forEach(w => {
            if (w.axis === "x") {
              [w.lo, w.mid, w.hi].forEach(vx => { const p0 = T2(vx, w.a), p1 = T2(vx, w.b); xs.push([p0[0], Math.min(p0[1], p1[1]), Math.max(p0[1], p1[1])]); pts.push(p0, p1); });
            } else {
              [w.lo, w.mid, w.hi].forEach(vy => { const p0 = T2(w.a, vy), p1 = T2(w.b, vy); ys.push([p0[1], Math.min(p0[0], p1[0]), Math.max(p0[0], p1[0])]); pts.push(p0, p1); });
            }
          });
        }
      }
      else { const sp = span(bl.side), mi = monoInfo(M, bl.side), e = mi ? mi.lo : ((M.jumts && M.jumts.eave) || 2600); if (mi) { box([0, -Math.max(mi.zw(0), mi.zw(sp)), sp, 0]); [[0, -mi.zw(0)], [sp, -mi.zw(sp)]].forEach(([ux, uy]) => { const r = T2(ux, uy); pts.push(r); xs.push([r[0], r[1], r[1]]); ys.push([r[1], r[0], r[0]]); }); } else { box([0, -e, sp, 0]); const r = T2(sp / 2, -e - sp / 2 * Math.tan(((M.jumts && M.jumts.pitch) || 30) * Math.PI / 180)); pts.push(r); xs.push([r[0], r[1], r[1]]); ys.push([r[1], r[0], r[0]]); } }
    });
    return { xs, ys, pts };
  }
  function guideAt(o, cx, cy, P) {   // jaunā/pārvietotā palīglīnija pie kursora, ar pielipšanu
    // pielipšana: vispirms malas, kas sniedzas līdz kursoram (±40 px), rādiuss 8 px; tālākas malas tikai pavisam tuvu (3 px)
    const [x, y] = toSheet(cx, cy), u = 1 / pxU(), reach = 40 * u, rad = 7 * u;
    const near = (arr, v, w) => { let b = null, bd = 8 * u; arr.forEach(([t, a, c]) => { if (w < a - reach || w > c + reach) return; const d = Math.abs(t - v); if (d < bd) { bd = d; b = t; } });
      if (b == null) { bd = 3 * u; arr.forEach(([t]) => { const d = Math.abs(t - v); if (d < bd) { bd = d; b = t; } }); } return b; };
    if (o === "v") { const b = near(P.xs, x, y); return { o, at: +(b ?? x).toFixed(2), hit: b != null, hp: [b ?? x, y] }; }
    if (o === "h") { const b = near(P.ys, y, x); return { o, at: +(b ?? y).toFixed(2), hit: b != null, hp: [x, b ?? y] }; }
    let bp = null, bd = rad * 1.5; P.pts.forEach(q => { const d = Math.hypot(q[0] - x, q[1] - y); if (d < bd) { bd = d; bp = q; } });
    const pt = bp || [x, y], pitch = (M.jumts && M.jumts.pitch) || 30, [W] = vbS();
    let side = -1; blocks().filter(b => b.type === "elev").forEach(bl => { const r = bl.g.getBoundingClientRect(); if (cx >= r.left && cx <= r.right) side = cx < r.left + r.width / 2 ? -1 : 1; }); void W;
    return { o, x: +pt[0].toFixed(2), y: +pt[1].toFixed(2), a: side < 0 ? -pitch : pitch, hit: !!bp, hp: pt };
  }
  function guideAuto(cx, cy, P, shift) {   // pati izvēlas vertikālu vai horizontālu: kurai tuvāks pielipšanas punkts, citādi vertikāla (Shift = horizontāla)
    const v = guideAt("v", cx, cy, P), h = guideAt("h", cx, cy, P), [x, y] = toSheet(cx, cy);
    if (v.hit && h.hit) return Math.abs(v.at - x) <= Math.abs(h.at - y) ? v : h;
    if (v.hit) return v; if (h.hit) return h;
    return shift ? h : v;
  }
  const guideNow = (pl, cx, cy, shift) => pl.o === "a" ? guideAuto(cx, cy, pl.P || (pl.P = guidePts()), shift) : guideAt(pl.o, cx, cy, pl.P || (pl.P = guidePts()));
  function guideHit(cx, cy) {   // palīglīnija tuvāk par 5 px
    const [x, y] = toSheet(cx, cy), rad = 5 / pxU(); let best = -1, bd = rad;
    GUIDES().forEach((gd, i) => {
      let d; if (gd.o === "v") d = Math.abs(x - gd.at); else if (gd.o === "h") d = Math.abs(y - gd.at);
      else { const r = gd.a * Math.PI / 180; d = Math.abs(-(x - gd.x) * Math.sin(r) + (y - gd.y) * Math.cos(r)); }
      if (d < bd) { bd = d; best = i; }
    });
    return best;
  }
  // [UI1] plāna ārsiena ⇄ fasādes plakne: viena siena, viena kartīte augšējā joslā (gan plānā, gan fasādē)
  function wallFace(w, at) {
    if (!w || !w.ext || w.free != null) return null;
    const X = w.axis === "x", side = X ? (w.lo <= 0 ? "west" : "east") : (w.lo <= 0 ? "north" : "south"), ed = typeof mmFacEdge === "function" && M.poly && M.poly.length > 4 && at ? mmFacEdge(M, at, T + 100) : null;
    return { side: ed ? ed.side : side, u0: ed ? ed.u0 : 0, u1: ed ? ed.u1 : span(side) };
  }
  function faceWall(side, u0, u1) {
    const um = (u0 + u1) / 2, h = T / 2; let p = null;
    if (typeof mmFacEdges === "function" && M.poly && M.poly.length > 4) { const ed = mmFacEdges(M).find(q => q.side === side && Math.abs(q.u0 - u0) < 2 && Math.abs(q.u1 - u1) < 2);
      if (ed) { const n = { north: [0, 1], south: [0, -1], west: [1, 0], east: [-1, 0] }[side]; p = [(ed.a[0] + ed.b[0]) / 2 + n[0] * h, (ed.a[1] + ed.b[1]) / 2 + n[1] * h]; } }
    if (!p) p = side === "north" ? [M.W - um, h] : side === "south" ? [um, M.D - h] : side === "west" ? [h, um] : [M.W - h, M.D - um];
    const w = wallAt("main", p); if (!w || !w.ext || w.free != null) return null;
    return { k: "wall", i: w.axis + ":" + Math.round(w.lo), lv: "main", w: { axis: w.axis, lo: w.lo, hi: w.hi, ext: true, poly: !!w.poly, v0: w.v0, v1: w.v1 }, at: p.map(Math.round), face: { side, u0, u1 } };
  }
  function secElHit(cx, cy) {   // griezuma konstrukcijas elements (S1, S2, G1, J1, P1…) un konkrētais slānis (data-sec-li)
    const els = document.elementsFromPoint ? document.elementsFromPoint(cx, cy) : [];
    for (const n of els) {
      const g = n && n.closest && n.closest("g[data-sec-el]");
      const sb = g && g.closest('g[data-block^="sec-"]');
      if (g && sb) {
        const liEl = n.closest && n.closest("[data-sec-li]");
        let li = liEl && g.contains(liEl) ? +liEl.getAttribute("data-sec-li") : null;
        if (li == null) {   // ja trāpīts uz kontūras/maliņas, atrod slāni pēc koordinātēm
          const hitL = [...g.querySelectorAll("[data-sec-li]")].reverse().find(x => { const r = x.getBoundingClientRect(); return r.width + r.height > 0 && cx >= r.left - 2 && cx <= r.right + 2 && cy >= r.top - 2 && cy <= r.bottom + 2; });
          if (hitL) li = +hitL.getAttribute("data-sec-li");
        }
        return { el: g, id: g.getAttribute("data-sec-el"), li, secBlk: sb, secKey: sb.getAttribute("data-block"), secI: Math.max(0, +sb.getAttribute("data-block").slice(4) - 1) };
      }
    }
    const sbs = [...document.querySelectorAll('svg.a3 g[data-block^="sec-"]')];
    for (const sb of sbs) {
      const gs = [...sb.querySelectorAll("g[data-sec-el]")].reverse();
      for (const g of gs) {
        const r = g.getBoundingClientRect();
        if (r.width > 0 && r.height > 0 && cx >= r.left - 3 && cx <= r.right + 3 && cy >= r.top - 3 && cy <= r.bottom + 3) {
          const hitL = [...g.querySelectorAll("[data-sec-li]")].reverse().find(x => { const lr = x.getBoundingClientRect(); return lr.width + lr.height > 0 && cx >= lr.left - 2 && cx <= lr.right + 2 && cy >= lr.top - 2 && cy <= lr.bottom + 2; });
          return { el: g, id: g.getAttribute("data-sec-el"), li: hitL ? +hitL.getAttribute("data-sec-li") : null, secBlk: sb, secKey: sb.getAttribute("data-block"), secI: Math.max(0, +sb.getAttribute("data-block").slice(4) - 1) };
        }
      }
    }
    return null;
  }
  function drawSel() {
    drawGhost(); drawKarGhost();
    drawGuides();
    document.querySelectorAll("g.mm-ov").forEach(o => o.remove());
    document.querySelectorAll("rect.mm-erow").forEach(o => o.remove());
    if (!sel) return;
    if (sel.k === "stamp") document.querySelectorAll(`[data-erow="${sel.i}"][data-elv="${sel.lv === "loft" ? "loft" : "main"}"]`).forEach(r => { const c = r.cloneNode(); c.removeAttribute("data-erow"); c.setAttribute("class", "mm-erow"); c.setAttribute("fill", "rgba(217,72,15,.13)"); c.setAttribute("stroke", ACC); c.setAttribute("stroke-width", ".35"); c.setAttribute("pointer-events", "none"); const w = document.createElementNS(NS, "g"); w.setAttribute("class", "mm-ov"); w.appendChild(c); r.parentNode.insertBefore(w, r); });   // zona izcelta arī eksplikācijā
    if (sel.k === "secel") {   // izvēlēts griezuma elements (un konkrētais slānis, ja uz tā klikšķināts)
      const sb = document.querySelector('g[data-block="' + sel.secKey + '"]'); if (!sb) return;
      const o = overlay(sb), k = Math.abs(sb.getScreenCTM().a) || 0.01, ctmInv = sb.getScreenCTM() && sb.getScreenCTM().inverse();
      sb.querySelectorAll('g[data-sec-el="' + sel.id + '"]').forEach(eg => {
        try { const bb = eg.getBBox(); if (bb.width > 0 && bb.height > 0) mk(o, "rect", { x: bb.x, y: bb.y, width: bb.width, height: bb.height, fill: sel.li != null ? "rgba(34,102,216,.07)" : "rgba(34,102,216,.14)", stroke: ACC, "stroke-width": (sel.li != null ? 0.9 : 1.4) / k }); } catch (_) {}
        if (sel.li != null && ctmInv) {
          eg.querySelectorAll('[data-sec-li="' + sel.li + '"]').forEach(le => {
            try {
              const r = le.getBoundingClientRect(); if (r.width + r.height <= 0) return;
              const p1 = new DOMPoint(r.left, r.top).matrixTransform(ctmInv), p2 = new DOMPoint(r.right, r.bottom).matrixTransform(ctmInv);
              const x = Math.min(p1.x, p2.x), y = Math.min(p1.y, p2.y), w = Math.max(Math.abs(p2.x - p1.x), 2 / k), h = Math.max(Math.abs(p2.y - p1.y), 2 / k);
              mk(o, "rect", { x, y, width: w, height: h, fill: "rgba(34,102,216,.28)", stroke: "#2266d8", "stroke-width": 1.6 / k });
            } catch (_) {}
          });
        }
      });
      return;
    }
    if (sel.k === "d2") {   // 2D zīmējums: kontūra zilā un virsotnes
      const d = (M.draw2d || [])[sel.i], bl = blocks().find(b => b.type === "plan" && b.lv === (sel.lv || "main")); if (!d || !bl) return;
      const k = ek(bl), o = overlay(bl.g), st = { fill: d.t === "line" ? "none" : "rgba(34,102,216,.10)", stroke: ACC, "stroke-width": 1.2 / k };
      if (d.t === "circle") { mk(o, "circle", Object.assign({ cx: d.c[0], cy: d.c[1], r: d.r }, st)); mk(o, "circle", { cx: d.c[0], cy: d.c[1], r: 1.2 / k, fill: ACC }); }
      else { const P = d2Pts(d); mk(o, d.t === "line" ? "polyline" : "polygon", Object.assign({ points: P.map(q => q.join(",")).join(" ") }, st)); P.forEach(q => mk(o, "rect", { x: q[0] - 1.1 / k, y: q[1] - 1.1 / k, width: 2.2 / k, height: 2.2 / k, fill: "#fff", stroke: ACC, "stroke-width": 0.4 / k })); }
      return;
    }
    if (sel.k === "fboard") {   // izvēlēts fascijas dēlis: kontūra pa jumta malu
      const bl = blocks().find(b => b.type === "elev" && b.side === sel.side); if (!bl) return;
      const k = ek(bl), F = (window.__FDF || {})[sel.side] || {}, o = overlay(bl.g), pz = F.pz || [0, 0, 0, 0], sp = span(sel.side), eT = F.eT != null ? F.eT : (F.eEdge || 2400) + 300, vt = (M.projekts || {}).fascia ? 220 : 100;
      const gT = F.govT, rg = F.ridge != null ? F.ridge : eT + (sp / 2 + pz[1]) * pz[3];
      const pts = pz[0] && gT && !(M.projekts || {}).fascia ? [[-pz[1], -(eT - 100)], [-pz[1], -(eT - 100 - gT)], [sp / 2, -(rg - 100 - gT)], [sp + pz[2], -(eT - 100 - gT)], [sp + pz[2], -(eT - 100)], [sp / 2, -(rg - 100)]] : pz[0] ? [[-pz[1], -(eT - vt)], [-pz[1], -eT], [sp / 2, -(F.ridge != null ? F.ridge : eT + (sp / 2 + pz[1]) * pz[3])], [sp + pz[2], -eT], [sp + pz[2], -(eT - vt)], [sp / 2, -((F.ridge != null ? F.ridge : eT + (sp / 2 + pz[1]) * pz[3]) - vt)]] : [[-pz[1], -eT], [sp + pz[2], -eT], [sp + pz[2], -(eT - vt)], [-pz[1], -(eT - vt)]];
      mk(o, "polygon", { points: pts.map(q => q.join(",")).join(" "), fill: "rgba(34,102,216,.22)", stroke: "#2266d8", "stroke-width": 1.4 / k });
      return;
    }
    const fsHi = (sel, noPlan) => {   // fasādes sienas (plaknes) zilais laukums; [UI1] arī plānā atlasītai ārsienai
      if (!noPlan && typeof mmFacEdges === "function") { const ed = mmFacEdges(M).find(q => q.side === sel.side && Math.abs(q.u0 - sel.u0) < 2 && Math.abs(q.u1 - sel.u1) < 2), pl = blocks().find(b => b.type === "plan" && b.lv === "main");   // tā pati siena plānā
        if (ed && pl) { const po = overlay(pl.g), kk = ek(pl); mk(po, "line", { x1: ed.a[0], y1: ed.a[1], x2: ed.b[0], y2: ed.b[1], stroke: "#2266d8", "stroke-opacity": 0.55, "stroke-width": Math.max(T, 4 / kk), "stroke-linecap": "butt" }); } }
      const bl = blocks().find(b => b.type === "elev" && b.side === sel.side); if (!bl) return;
      const k = ek(bl), F = (window.__FDF || {})[sel.side] || {}, eE = F.eEdge || 2400, o = overlay(bl.g);
      const sp = span(sel.side), pz = F.pz || [0, 0, 0, 0], eT = F.eT != null ? F.eT : eE;
      const top = u => (pz[0] ? (F.ridge != null ? F.ridge : eT + (sp / 2 + pz[1]) * pz[3]) - Math.abs(u - sp / 2) * pz[3] - 60 : eE);   // gala fasādē siena sniedzas līdz jumta līnijai (tā pati siena)
      const fb = F.fb != null ? F.fb : 0, fwg = [...document.querySelectorAll("svg.a3 g[data-fw][data-side=" + sel.side + "]")].find(g => Math.abs(+g.getAttribute("data-u0") - sel.u0) < 2 && Math.abs(+g.getAttribute("data-u1") - sel.u1) < 2);
      if (fwg) { const cp = fwg.querySelector("clipPath polygon"), P0 = cp ? cp.getAttribute("points").trim().split(/\s+/).map(q => q.split(",").map(Number)) : null;   // izbīdītā siena: visa kontūra līdz cokolam
        if (P0 && P0.length > 2) { const my = Math.max(...P0.map(q => q[1])); mk(o, "polygon", { points: P0.map(q => [q[0], q[1] === my ? fb : q[1]].join(",")).join(" "), fill: "rgba(34,102,216,.16)", stroke: "#2266d8", "stroke-width": 0.8 / k }); return; } }
      const pts = [[sel.u0, fb], [sel.u1, fb], [sel.u1, -top(sel.u1)]]; if (pz[0] && sel.u0 < sp / 2 && sel.u1 > sp / 2) pts.push([sp / 2, -top(sp / 2)]); pts.push([sel.u0, -top(sel.u0)]);
      const sgS = typeof mmFacSegs === "function" ? mmFacSegs(M, sel.side).find(q => Math.abs(q.u0 - sel.u0) < 2 && Math.abs(q.u1 - sel.u1) < 2) : null;   // ieliekuma siena: tikai zem karnīzes; ārējā siena: arī virs ieliekuma
      const PT = a => a.map(q => q.join(",")).join(" "), ST = { fill: "rgba(34,102,216,.16)", stroke: "#2266d8", "stroke-width": 0.8 / k };
      if (sgS && sgS.rec) mk(o, "polygon", Object.assign({ points: PT([[sel.u0, fb], [sel.u1, fb], [sel.u1, -eE], [sel.u0, -eE]]) }, ST));
      else mk(o, "polygon", Object.assign({ points: pts.map(q => q.join(",")).join(" ") }, ST));
      if (sgS && !sgS.rec) (sgS.ext || []).forEach(g => mk(o, "polygon", Object.assign({ points: PT([[g[0], -eE], [g[1], -eE], [g[1], -top(g[1])], [g[0], -top(g[0])]]) }, ST)));
      return;
    };
    if (sel.k === "fsien") { fsHi(sel); return; }
    if (sel.k === "wall") {   // izvēlēta siena: josla, garums un kustīgais gals (ārsienai)
      if (sel.lv === "main" && sel.w) { const fc = wallFace(sel.w, sel.at), f0 = sel.face;   // fasādes plakne seko sienai arī pēc izmēru maiņas
        if (fc && (!f0 || f0.side !== fc.side || Math.abs(f0.u0 - fc.u0) > 1 || Math.abs(f0.u1 - fc.u1) > 1)) { sel.face = fc; post({ t: "sel", sel }); } }
      const bl = blocks().find(b => b.type === "plan" && b.lv === sel.lv), w = sel.w; if (!bl || !w) return;
      const k = ek(bl), o = overlay(bl.g), X = w.axis === "x", S = X ? M.D : M.W, a = w.ext && !w.poly ? 0 : (w.v0 != null ? w.v0 : T), b = w.ext && !w.poly ? S : (w.v1 != null ? w.v1 : S - T);
      const bb = X ? [w.lo, a, w.hi, b] : [a, w.lo, b, w.hi];
      mk(o, "rect", { x: bb[0], y: bb[1], width: bb[2] - bb[0], height: bb[3] - bb[1], fill: "rgba(217,72,15,.18)", stroke: ACC, "stroke-width": 0.6 / k });
      if (sel.w2) { const w2 = sel.w2.w, [p0, p1] = wallSpan(w2), b2 = w2.axis === "x" ? [w2.lo, p0, w2.hi, p1] : [p0, w2.lo, p1, w2.hi]; mk(o, "rect", { x: b2[0], y: b2[1], width: b2[2] - b2[0], height: b2[3] - b2[1], fill: "rgba(217,72,15,.18)", stroke: ACC, "stroke-width": 0.6 / k, "stroke-dasharray": `${2 / k} ${1.2 / k}` }); }
      { const far = (X ? sel.at[1] : sel.at[0]) >= (a + b) / 2, e = far ? b : a, c = (w.lo + w.hi) / 2, q = X ? [c, e] : [e, c], r = 2.2 / k;   // kustīgais gals: tas, kuram tuvāk uzklikšķināts
        mk(o, "rect", { x: q[0] - r, y: q[1] - r, width: 2 * r, height: 2 * r, fill: ACC, stroke: "#fff", "stroke-width": 0.4 / k }); }
      label(o, X ? w.hi + 2 / k : (a + b) / 2, X ? (a + b) / 2 : w.lo - 2 / k, `${Math.round(b - a)} mm` + (wBuf ? `   ⌨ ${wBuf}` : ""), k);
      if (sel.face) fsHi(Object.assign({ k: "fsien", lv: "main" }, sel.face), true);
      return;
    }
    blocks().forEach(bl => items(bl).forEach(it => {
      if (!same(it, sel) && !linked(it, sel)) return;
      const k = ek(bl), o = overlay(bl.g);
      if (it.k !== "ter" && it.k !== "porch" && !(it.bubs && it.bubs.length)) rect(o, it.b, false, k, it.k === "furn" ? 0 : undefined);   // terase, lievenis, būvasis: savs izcēlums (nevis taisnstūris)
      if (it.bubs && it.bubs.length) drawAxBubbles(o, it.bubs, k, false);
      if (it.k === "ter") { const t = M.terraces[it.i]; mk(o, "polygon", { points: t.poly.map(q => q.join(",")).join(" "), fill: "rgba(34,102,216,.10)", stroke: ACC, "stroke-width": 1.2 / k, "stroke-dasharray": `${2.4 / k} ${1.6 / k}` }); t.poly.forEach(q => snapMark(o, q, true, k)); }
      if (it.k === "porch") mk(o, "polygon", { points: M.porch.poly.map(q => q.join(",")).join(" "), fill: "rgba(34,102,216,.10)", stroke: ACC, "stroke-width": 1.2 / k, "stroke-dasharray": `${2.4 / k} ${1.6 / k}` });
      if (it.k === "stamp" && (it.lv === "main" || it.lv === "loft")) zoneHandles().forEach(h => { const s0 = 2.6 / k; mk(o, "line", Object.assign(h.ax === "x" ? { x1: h.v, y1: h.s0, x2: h.v, y2: h.s1 } : { x1: h.s0, y1: h.v, x2: h.s1, y2: h.v }, { stroke: ACC, "stroke-width": 1.4 / k })); mk(o, "rect", { x: h.pt[0] - s0 / 2, y: h.pt[1] - s0 / 2, width: s0, height: s0, fill: "#fff", stroke: ACC, "stroke-width": 0.45 / k }); });
      if (it.k === "stamp") { const RR = (lv(it.lv, M).rooms[it.i] || { r: [] }).r; RR.forEach(q => mk(o, "rect", { x: q[0], y: q[1], width: q[2], height: q[3], fill: "rgba(34,102,216,.13)", stroke: "none", "pointer-events": "none" })); if (RR.length) mk(o, "path", { d: unionPath(RR), fill: "none", stroke: ACC, "stroke-width": 0.8 / k, "stroke-dasharray": `${2.4 / k} ${1.6 / k}`, "pointer-events": "none" }); }   // telpas apjoma kontūra: viena ārējā līnija (nevis katrs taisnstūris atsevišķi)
      if (it.k === "post" && bl.type === "elev") { const s0 = 2 / k; [[it.b[0], it.b[1] / 2], [it.b[2], it.b[1] / 2], [(it.b[0] + it.b[2]) / 2, it.b[1]]].forEach(q => mk(o, "rect", { x: q[0] - s0 / 2, y: q[1] - s0 / 2, width: s0, height: s0, fill: "#fff", stroke: ACC, "stroke-width": 0.35 / k })); }
      if (it.k === "post" && bl.type === "plan") gpts(it.b).forEach((q, j) => mk(o, "circle", { cx: q[0], cy: q[1], r: 1.3 / k, fill: j === 4 ? ACC : "#fff", stroke: ACC, "stroke-width": 0.4 / k }));
      if (it.k !== "stamp" && it.k !== "axo" && it.k !== "chn") delHandle(o, it.b, k);
      if (bl.type === "plan" && (it.k === "door" || it.k === "win")) openDims(o, bl.lv, it, k);
      if (bl.type === "elev" && (it.k === "win" || it.k === "gw" || it.k === "decor" || it.k === "door")) elevDims(o, bl, it, k);
      if (it.k === "decor") sizeHandles(o, it.b, k);
      if (it.k === "furn") { rotHandle(o, it.b, k); if (canSize(lv(it.lv).furniture[it.i])) sizeHandles(o, it.b, k); shHandle(o, lv(it.lv).furniture[it.i], k); kitHandle(o, lv(it.lv).furniture[it.i], k); }
      if (it.k === "idim" && sel.seg) { const dd = idims(it.lv)[it.i], Xd = dd[0] === "x", sg = sel.seg, hi = (sel.side || "hi") === "hi";   // izvēlētais posms un siena, kas kustēsies
        mk(o, "rect", Xd ? { x: sg.a, y: dd[1] - 70, width: sg.b - sg.a, height: 140, fill: "rgba(217,72,15,.22)", stroke: ACC, "stroke-width": 0.6 / k } : { x: dd[1] - 70, y: sg.a, width: 140, height: sg.b - sg.a, fill: "rgba(217,72,15,.22)", stroke: ACC, "stroke-width": 0.6 / k });
        const e0 = hi ? sg.b : sg.a, r2 = 2.2 / k; mk(o, "rect", Xd ? { x: e0 - r2, y: dd[1] - r2, width: 2 * r2, height: 2 * r2, fill: ACC, stroke: "#fff", "stroke-width": 0.4 / k } : { x: dd[1] - r2, y: e0 - r2, width: 2 * r2, height: 2 * r2, fill: ACC, stroke: "#fff", "stroke-width": 0.4 / k }); }
      const t = sizeText(it);
      if (t) { const at = selPt && selPt.g === bl.g ? [selPt.p[0] + 4 / k, selPt.p[1] - 4 / k] : [it.b[0] + 7 / k, it.b[1] - 2.5 / k]; label(o, at[0], at[1], t, k); }
    }));
    // grupa (Shift+klikšķis): pārējie atlasītie elementi
    (sel.more || []).forEach(m => blocks().forEach(bl => { items(bl).forEach(it => { if (same(it, m)) rect(overlay(bl.g), it.b, false, ek(bl), it.k === "furn" ? 0 : undefined); }); }));
  }
  // izvēlētā loga / durvju izmēri pie kursora, kontrolei
  let selPt = null;
  // [TRE] slīpā loga augstums: augšmala seko jumtam (jumta augstums pie malas − 200 mm), logs ir trapece; atgriež {hL, hR, hMax, zTop}
  // gala (profila) siena, kur der slīpais logs: divslīpu un L jumtam east/west, vienslīpam tā siena, kas nav ne krituma, ne augstā puse
  function gwEnd(X, s) { const J = (X && X.jumts) || {}; if (J.forma === "vienslipa") { const mi = monoInfo(X, s); return !!mi && mi.role === "prof"; } return s === "east" || s === "west"; }
  // slīpā loga augšmalas leņķis (°) pret horizontāli: ieraksts ar roku (gw.ang) vai pēc jumta
  function gwAng(X, gw) { if (gw.h != null) return +gw.ang || 0; const mi = monoInfo(X, gw.side); return mi && mi.role === "prof" ? mi.deg : (((X.jumts || {}).pitch) || 30); }
  function gwHeights(X, gw) {
    const s = gw.side, sp = (s === "east" || s === "west") ? X.D : X.W, J = X.jumts || {}, mi = monoInfo(X, s), gap = gw.gap != null ? +gw.gap : 245;
    if (gw.h != null) {   // ieraksts ar roku: augstums pie u0 malas un leņķis uz u1 pusi
      const hL = Math.max(0, +gw.h), hR = Math.max(0, hL + (gw.u1 - gw.u0) * Math.tan((+gw.ang || 0) * Math.PI / 180)), hMax = Math.max(hL, hR);
      return { hL: Math.round(hL), hR: Math.round(hR), hMax: Math.round(hMax), zTop: Math.round(gw.z0 + hMax) };
    }
    const ev = J.eave || 2600, tn = Math.tan((J.pitch ?? 30) * Math.PI / 180), top = mi && mi.role === "prof" ? (u => mi.zw(mapU(s, u)) - gap) : (u => ev + Math.min(u, sp - u) * tn - gap);
    const u0 = gw.u0, u1 = gw.u1, mid = sp / 2, hL = Math.max(0, top(u0) - gw.z0), hR = Math.max(0, top(u1) - gw.z0), hM = !mi && u0 < mid && u1 > mid ? Math.max(0, top(mid) - gw.z0) : 0, hMax = gw.z1 ? gw.z1 - gw.z0 : Math.max(hL, hR, hM);
    return { hL: Math.round(hL), hR: Math.round(hR), hMax: Math.round(hMax), zTop: Math.round(gw.z0 + hMax) };
  }

  function sizeText(it) {
    const L = lv(it.lv);
    if (it.k === "win") { const w = L.windows[it.i]; return `${Math.round(w.len)} × ${Math.round((w.head ?? 2100) - (w.sill ?? 0))} mm`; }
    if (it.k === "door") { const d = L.doors[it.i]; return `${Math.round(d.w)} × ${d.h || 2100} mm`; }
    if (it.k === "gw") { const g = M.gableWins[it.i], H = gwHeights(M, g); return g.z1 ? `${Math.round(g.u1 - g.u0)} × ${Math.round(g.z1 - g.z0)} mm` : `${Math.round(g.u1 - g.u0)} × ${H.hMax} mm`; }
    if (it.k === "decor") return `${Math.round(it.b[2] - it.b[0])} × ${Math.round(it.b[3] - it.b[1])} mm`;
    if (it.k === "post") { const q = M.posts[it.i]; return q ? `${Math.round(q.w)} × ${Math.round(q.d)} mm` + (it.side ? ` · ${+q.h > 0 && +q.h < 90000 ? "augstums " + Math.round(-it.b[1]) : "līdz pārkarei"}` : "") : ""; }
    return "";
  }
  // a loft gable window and its facade drawing are the same window
  function linked(it, s) {
    if (!s) return false;
    if (s.k === "gw" && it.k === "win" && it.lv === "loft") return loftFor(M.gableWins[s.i]) === M.loft.windows[it.i];
    if (it.k === "gw" && s.k === "win" && s.lv === "loft") return loftFor(M.gableWins[it.i]) === M.loft.windows[s.i];
    return false;
  }
  // a gable window and its loft plan opening are linked by wall side and position
  const gwMatch = (gw, w) => w.side === gw.side && Math.abs(w.y - Math.min(gw.u0, gw.u1)) < 2 && Math.abs(w.len - Math.abs(gw.u1 - gw.u0)) < 2;
  function loftFor(gw, X = M) { return X.loft && (X.loft.windows || []).find(w => gwMatch(gw, w)); }

  // ---- furniture geometry ----
  // a rotated piece is stored as ["_rot", grādi, cx, cy, [mēbele]]; build_model.py zīmē to tāpat
  function shiftF(f, dx, dy) {
    if (f[0] === "_rot") { f[2] = +(f[2] + dx).toFixed(1); f[3] = +(f[3] + dy).toFixed(1); shiftF(f[4], dx, dy); return; }
    f[1] = +(f[1] + dx).toFixed(1); f[2] = +(f[2] + dy).toFixed(1);
    if (f[0] === "Ln") { f[3] = +(f[3] + dx).toFixed(1); f[4] = +(f[4] + dy).toFixed(1); }
  }
  // which arguments set the drawn width (x) and depth (y) of a piece; null = fixed size
  const baseF = f => (f && f[0] === "_rot" ? baseF(f[4]) : f);
  const totDeg = f => (f && f[0] === "_rot" ? f[1] + totDeg(f[4]) : 0);
  const canSize = f => !!sizeSpec(baseF(f)) && (((totDeg(f) % 90) + 90) % 90) === 0;
  function sizeSpec(f) {
    if (!f) return null;
    const t = f[0].replace(/[13]$/, "");
    if (t === "bed") return f[5] === "n" || f[5] === "s" ? { x: 4, y: 3 } : { x: 3, y: 4 };
    if (t === "sofaL" || t === "kitchenL") return { x: 3, y: 5 };
    if (t === "kapnes" || t === "kapnesL" || t === "trepes") return { x: 3, y: 4 };
    if (t === "shower") return { x: 3, y: 5 };   // duša: platums [3], dziļums [5] (nav = kvadrāts)
    if (t === "armchair") return { x: 3, y: 3 };
    if (t === "Ci") return { x: 3, y: 3, ci: true };
    if (["R", "wardrobe", "desk", "basin", "ksink", "sofa", "galds", "kitchen", "mmF"].includes(t)) return { x: 3, y: 4 };
    return null;
  }
  // grow one end of a piece along its own x or y by g mm (negative shrinks)
  function grow(f, sp, ax, end, g) {
    const isSh = f[0].replace(/[13]$/, "") === "shower";
    if (isSh && !(+f[5])) { if (f[4] == null) f[4] = []; f[5] = f[3]; }
    const isKL = f[0].replace(/[13]$/, "") === "kitchenL";
    const i = sp[ax], pi = ax === "x" ? 1 : 2, min = sp.ci ? 100 : isSh ? 600 : isKL ? Math.max(900, (+f[4] || 600) + 300) : f[0].startsWith("sofaL") && ax === "y" ? 300 : 200;
    if (sp.ci) { const r = Math.max(min, f[3] + g / 2); g = (r - f[3]) * 2; f[3] = +r.toFixed(1); f[pi] = +(f[pi] + (end === "hi" ? g / 2 : -g / 2)).toFixed(1); return; }
    const v = Math.max(min, f[i] + g); g = v - f[i]; f[i] = +v.toFixed(1);
    if (end === "lo") f[pi] = +(f[pi] - g).toFixed(1);
    if (isSh && f[6] && typeof f[6] === "object" && f[6].pos) {
      const gl = f[4] || [], wl = DIRS.includes(f[6].siena) ? f[6].siena : (["n", "w", "e", "s"].find(q => !gl.includes(q)) || "n");
      const L = wl === "n" || wl === "s" ? +f[3] : (+f[5] || +f[3]), lm = Math.max(0, Math.floor((L / 2 - 160) / 10) * 10);
      const np = Math.max(-lm, Math.min(lm, Math.round(+f[6].pos / 10) * 10));
      if (np) f[6].pos = np; else delete f[6].pos;
    }
  }
  // a drawn edge of a turned piece is another edge of the piece itself (rotate about cx cy is rigid)
  const EDGE = { 0: { r: ["x", "hi"], l: ["x", "lo"], b: ["y", "hi"], t: ["y", "lo"] }, 90: { b: ["x", "hi"], t: ["x", "lo"], l: ["y", "hi"], r: ["y", "lo"] },
    180: { l: ["x", "hi"], r: ["x", "lo"], t: ["y", "hi"], b: ["y", "lo"] }, 270: { t: ["x", "hi"], b: ["x", "lo"], r: ["y", "hi"], l: ["y", "lo"] } };
  // taisnstūru starpība (izgriež brīvās starpsienas no telpas laukuma) un sadalīšana savienotajās telpās
  function subBox(B, W) {
    const out = [];
    for (const q of B) {
      if (W[2] <= q[0] + 0.5 || W[0] >= q[2] - 0.5 || W[3] <= q[1] + 0.5 || W[1] >= q[3] - 0.5) { out.push(q); continue; }
      if (W[0] > q[0] + 1) out.push([q[0], q[1], W[0], q[3]]);
      if (q[2] > W[2] + 1) out.push([W[2], q[1], q[2], q[3]]);
      const x0 = Math.max(q[0], W[0]), x1 = Math.min(q[2], W[2]);
      if (x1 - x0 > 1) {
        if (W[1] > q[1] + 1) out.push([x0, q[1], x1, W[1]]);
        if (q[3] > W[3] + 1) out.push([x0, W[3], x1, q[3]]);
      }
    }
    return out;
  }
  function splitConn(B) {
    if (B.length <= 1) return B.length ? [B] : [];
    const par = B.map((_, i) => i), find = i => (par[i] === i ? i : (par[i] = find(par[i])));
    const touch = (a, b) => {
      const ox = Math.min(a[2], b[2]) - Math.max(a[0], b[0]), oy = Math.min(a[3], b[3]) - Math.max(a[1], b[1]);
      return (ox > 1 && oy >= -1) || (oy > 1 && ox >= -1);
    };
    for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) if (touch(B[i], B[j])) { const ri = find(i), rj = find(j); if (ri !== rj) par[rj] = ri; }
    const mp = new Map();
    B.forEach((q, i) => { const r = find(i); if (!mp.has(r)) mp.set(r, []); mp.get(r).push(q); });
    return [...mp.values()].map(mergeBoxes);
  }
  // telpas mēbelēm: katras īstās (ne void) telpas taisnstūru apvienojums [x0, y0, x1, y1], lai L formas, mansarda telpas, brīvās starpsienas un ar wallCuts apvienotas telpas redz īstās sienas
  function furnRooms(l, X = M) {
    if (l === "main" && (X.sienas_v2 || !(lv(l, X).rooms || []).some(rm => rm.r && rm.r.length))) { try { const C = fillComps(X).filter(R => R.length); if (C.length) return C.map(R => mergeBoxes(R.map(q => [q[0], q[1], q[0] + q[2], q[1] + q[3]]))); } catch (_) {} }   // [MM] V2 vai bez zonām: mēbele pielīp sienām (laukumi starp sienām), ne zonu malām
    const all = (lv(l, X).rooms || []).filter(rm => rm.r && rm.r.length), solid = all.filter(rm => !rm.void);
    const list = solid.length ? solid : all;
    const groups = list.map(rm => rm.r.map(q => [q[0], q[1], q[0] + q[2], q[1] + q[3]]));
    const cuts = l === "main" ? (X.wallCuts || []) : [];
    let merged;
    if (!cuts.length || groups.length < 2) merged = groups.map(mergeBoxes);
    else {
      const par = groups.map((_, i) => i);
      const find = i => (par[i] === i ? i : (par[i] = find(par[i])));
      const uni = (i, j) => { i = find(i); j = find(j); if (i !== j) par[j] = i; };
      const bridges = [];
      for (const cut of cuts) {
        const [o, c, a, b] = cut;
        if ((o !== "h" && o !== "v") || b - a < 10) continue;
        const hz = o === "h", s1 = [], s2 = [];
        groups.forEach((B, ri) => B.forEach(q => {
          const qLo = hz ? q[0] : q[1], qHi = hz ? q[2] : q[3];
          if (Math.min(qHi, b) - Math.max(qLo, a) <= 10) return;
          const hiE = hz ? q[3] : q[2], loE = hz ? q[1] : q[0];
          if (hiE <= c + 5 && c - hiE <= 180) s1.push({ ri, q, qLo, qHi, edge: hiE });
          if (loE >= c - 5 && loE - c <= 180) s2.push({ ri, q, qLo, qHi, edge: loE });
        }));
        for (const p1 of s1) for (const p2 of s2) {
          const lo = Math.max(a, p1.qLo, p2.qLo), hi = Math.min(b, p1.qHi, p2.qHi);
          if (hi - lo <= 10 || p2.edge < p1.edge - 1) continue;
          uni(p1.ri, p2.ri);
          if (p2.edge > p1.edge + 0.5) bridges.push({ ri: p1.ri, box: hz ? [lo, p1.edge, hi, p2.edge] : [p1.edge, lo, p2.edge, hi] });
        }
      }
      const comp = new Map();
      groups.forEach((B, i) => { const r = find(i); if (!comp.has(r)) comp.set(r, []); comp.get(r).push(...B); });
      bridges.forEach(br => { const r = find(br.ri); if (comp.has(r)) comp.get(r).push(br.box); });
      merged = [...comp.values()].map(mergeBoxes);
    }
    const fw = l === "main" ? (X.freeWalls || []).filter(f => f && f[2] > 1 && f[3] > 1) : [];
    if (!fw.length) return merged;
    const out = [];
    for (let B of merged) {
      for (const f of fw) B = subBox(B, [f[0], f[1], f[0] + f[2], f[1] + f[3]]);
      if (B.length) out.push(...splitConn(mergeBoxes(B)));
    }
    return out;
  }
  const ptInR = (p, q, tol = 0.5) => p[0] >= q[0] - tol && p[0] <= q[2] + tol && p[1] >= q[1] - tol && p[1] <= q[3] + tol;
  const distToR = (p, q) => Math.hypot(Math.max(q[0] - p[0], 0, p[0] - q[2]), Math.max(q[1] - p[1], 0, p[1] - q[3]));
  const distToUnion = (p, RR) => Math.min(...RR.map(q => distToR(p, q)));
  function clampPtToUnion(p, RR) {
    let best = p, bd = 1e12;
    RR.forEach(q => { const c = [Math.max(q[0], Math.min(q[2], p[0])), Math.max(q[1], Math.min(q[3], p[1]))], d = Math.hypot(c[0] - p[0], c[1] - p[1]); if (d < bd) { bd = d; best = c; } });
    return best;
  }
  function uniqC(arr) {
    const s = arr.slice().sort((a, b) => a - b), out = [];
    for (const v of s) if (!out.length || v - out[out.length - 1] > 0.5) out.push(v);
    return out;
  }
  function boxInUnion(b, RR, tol = 1) {
    if (!RR || !RR.length) return true;
    if (RR.length === 1) { const q = RR[0]; return b[0] >= q[0] - tol && b[1] >= q[1] - tol && b[2] <= q[2] + tol && b[3] <= q[3] + tol; }
    const ex = Math.min(tol, (b[2] - b[0]) / 4), ey = Math.min(tol, (b[3] - b[1]) / 4);
    const x0 = b[0] + ex, y0 = b[1] + ey, x1 = b[2] - ex, y1 = b[3] - ey;
    if (x1 <= x0 || y1 <= y0) return RR.some(q => ptInR([(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], q, tol));
    const xs = uniqC([x0, x1, ...RR.flatMap(q => [q[0], q[2]]).filter(v => v > x0 + 0.2 && v < x1 - 0.2)]);
    const ys = uniqC([y0, y1, ...RR.flatMap(q => [q[1], q[3]]).filter(v => v > y0 + 0.2 && v < y1 - 0.2)]);
    for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < ys.length - 1; j++) {
      const mx = (xs[i] + xs[i + 1]) / 2, my = (ys[j] + ys[j + 1]) / 2;
      if (!RR.some(q => mx >= q[0] - 0.25 && mx <= q[2] + 0.25 && my >= q[1] - 0.25 && my <= q[3] + 0.25)) return false;
    }
    return true;
  }
  // telpas īstās robežsienas (bez iekšējās savienojuma līnijas starp vienas telpas taisnstūriem), apvienotas nepārtrauktos posmos
  function roomWallSegs(RR) {
    if (!RR || !RR.length) return [];
    if (RR.length === 1) { const r = RR[0]; return [{ side: "n", at: r[1], lo: r[0], hi: r[2] }, { side: "s", at: r[3], lo: r[0], hi: r[2] }, { side: "w", at: r[0], lo: r[1], hi: r[3] }, { side: "e", at: r[2], lo: r[1], hi: r[3] }]; }
    const xs = uniqC(RR.flatMap(q => [q[0], q[2]])), ys = uniqC(RR.flatMap(q => [q[1], q[3]]));
    const nx = xs.length - 1, ny = ys.length - 1;
    const cov = (i, j) => {
      if (i < 0 || j < 0 || i >= nx || j >= ny) return false;
      const mx = (xs[i] + xs[i + 1]) / 2, my = (ys[j] + ys[j + 1]) / 2;
      return RR.some(q => mx >= q[0] - 0.1 && mx <= q[2] + 0.1 && my >= q[1] - 0.1 && my <= q[3] + 0.1);
    };
    const raw = [];
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      if (!cov(i, j)) continue;
      if (!cov(i, j - 1)) raw.push({ side: "n", at: ys[j], lo: xs[i], hi: xs[i + 1] });
      if (!cov(i, j + 1)) raw.push({ side: "s", at: ys[j + 1], lo: xs[i], hi: xs[i + 1] });
      if (!cov(i - 1, j)) raw.push({ side: "w", at: xs[i], lo: ys[j], hi: ys[j + 1] });
      if (!cov(i + 1, j)) raw.push({ side: "e", at: xs[i + 1], lo: ys[j], hi: ys[j + 1] });
    }
    raw.sort((a, b) => a.side.localeCompare(b.side) || a.at - b.at || a.lo - b.lo);
    const out = [];
    for (const s of raw) {
      const prev = out[out.length - 1];
      if (prev && prev.side === s.side && Math.abs(prev.at - s.at) < 1 && Math.abs(prev.hi - s.lo) < 1) prev.hi = s.hi;
      else out.push({ side: s.side, at: s.at, lo: s.lo, hi: s.hi });
    }
    return out;
  }
  // maksimālie iekšējie taisnstūri telpas taisnstūru apvienojumā (L formai 2 gab.)
  function maxRects(RR) {
    if (!RR || RR.length <= 1) return RR ? RR.slice() : [];
    const xs = uniqC(RR.flatMap(q => [q[0], q[2]])), ys = uniqC(RR.flatMap(q => [q[1], q[3]]));
    const nx = xs.length - 1, ny = ys.length - 1;
    const cov = Array.from({ length: nx }, (_, i) => Array.from({ length: ny }, (_, j) => {
      const mx = (xs[i] + xs[i + 1]) / 2, my = (ys[j] + ys[j + 1]) / 2;
      return RR.some(q => mx >= q[0] - 0.1 && mx <= q[2] + 0.1 && my >= q[1] - 0.1 && my <= q[3] + 0.1);
    }));
    const all = [];
    for (let i0 = 0; i0 < nx; i0++) for (let j0 = 0; j0 < ny; j0++) {
      if (!cov[i0][j0]) continue;
      let maxJ = ny;
      for (let i1 = i0; i1 < nx; i1++) {
        if (!cov[i1][j0]) break;
        let j1 = j0;
        while (j1 < maxJ && cov[i1][j1]) j1++;
        maxJ = j1;
        all.push([xs[i0], ys[j0], xs[i1 + 1], ys[maxJ]]);
      }
    }
    return all.filter((a, i) => !all.some((b, j) => j !== i && b[0] <= a[0] + 0.5 && b[1] <= a[1] + 0.5 && b[2] >= a[2] - 0.5 && b[3] >= a[3] - 0.5 && (b[0] < a[0] - 0.5 || b[1] < a[1] - 0.5 || b[2] > a[2] + 0.5 || b[3] > a[3] + 0.5 || j < i)));
  }
  // posmi gar sienu seg, kuros bw × bh mēbele pilnībā ietilpst telpā RR (neiziet ārpus sienas vai kāpņu ailā)
  function wallIntervals(seg, RR, bw, bh) {
    const hz = seg.side === "n" || seg.side === "s", al = hz ? bw : bh;
    const v0 = seg.side === "n" ? seg.at : seg.side === "s" ? seg.at - bh : seg.side === "w" ? seg.at : seg.at - bw;
    const v1 = v0 + (hz ? bh : bw);
    const us = uniqC([seg.lo, seg.hi, ...RR.flatMap(q => hz ? [q[0], q[2]] : [q[1], q[3]]).filter(v => v > seg.lo + 0.5 && v < seg.hi - 0.5)]);
    const ivs = [];
    for (let i = 0; i < us.length - 1; i++) {
      const u0 = us[i], u1 = us[i + 1], strip = hz ? [u0, v0, u1, v1] : [v0, u0, v1, u1];
      if (boxInUnion(strip, RR, 1)) {
        if (ivs.length && Math.abs(ivs[ivs.length - 1][1] - u0) < 1) ivs[ivs.length - 1][1] = u1;
        else ivs.push([u0, u1]);
      }
    }
    return ivs.filter(([a, b]) => b - a >= al - 1);
  }
  function roomOf(l, b) {
    const c = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], rooms = furnRooms(l);
    const RR = rooms.find(R => R.some(q => ptInR(c, q, 0)));
    if (!RR) return null;
    if (RR.length === 1) return RR[0];
    const cont = maxRects(RR).filter(m => b[0] >= m[0] - 1 && b[1] >= m[1] - 1 && b[2] <= m[2] + 1 && b[3] <= m[3] + 1);
    if (cont.length) return [Math.min(...cont.map(m => m[0])), Math.min(...cont.map(m => m[1])), Math.max(...cont.map(m => m[2])), Math.max(...cont.map(m => m[3]))];
    return RR.find(q => ptInR(c, q, 0));
  }
  // resize by dragging an edge: the opposite edge stays, the piece stays in its room
  function resizeFurn(N, l, i, b, z, dq) {
    const L = lv(l, N), f = L.furniture[i], inner = baseF(f), sp = sizeSpec(inner); if (!sp) return null;
    let q = r10(dq); const r = roomOf(l, b);
    if (r) { if (z === "r") q = Math.min(q, r[2] - b[2]); if (z === "l") q = Math.max(q, r[0] - b[0]); if (z === "b") q = Math.min(q, r[3] - b[3]); if (z === "t") q = Math.max(q, r[1] - b[1]); }
    const g = z === "r" || z === "b" ? q : -q, deg = ((totDeg(f) % 360) + 360) % 360, [ax, end] = (EDGE[deg] || EDGE[0])[z];
    grow(inner, sp, ax, end, g);
    const nb = b.slice(); if (z === "r") nb[2] += q; if (z === "l") nb[0] += q; if (z === "b") nb[3] += q; if (z === "t") nb[1] += q;
    return { N, nb };
  }
  // mēbeles aizmugure (galvgalis, atzveltne, poda tvertne): kurā pusē tā ir pašlaik
  const DIRS = ["n", "e", "s", "w"], OPP = { n: "s", s: "n", e: "w", w: "e" };
  function backOf(f) {
    const q = baseF(f); if (!q) return null;
    const t = q[0].replace(/[13]$/, ""); let s = null;
    if (t === "bed") s = q[5] || "w";
    else if (t === "sofa") s = q[5] || "n";
    else if (t === "sofaL" || t === "kitchenL" || t === "nightstand") s = "n";
    else if (t === "toilet") s = q[4] || (q[3] < 0 ? "s" : "n");
    else if (t === "basin") s = q[5] || "n";
    else if (t === "wardrobe") s = OPP[q[5] || "s"];
    else if (t === "desk") s = OPP[q[5] || "e"];
    else if (t === "washer") s = "n";
    else if (t === "armchair") s = "e";
    else if (t === "tv" || t === "kitchen") s = "n";
    else if (t === "mmF" && !["zgalds", "kgalds", "kgaldsR", "bkresls", "augs"].includes(q[5])) s = "n";
    else if (t === "shower") { const o = q[6] && typeof q[6] === "object" ? q[6] : {}, gl = q[4] || []; s = DIRS.includes(o.siena) ? o.siena : (["n", "w", "e", "s"].find(x => !gl.includes(x)) || "n"); }   // duša: puse ar galvu/maisītāju (vai pirmā bez stikla)
    if (!DIRS.includes(s)) return null;
    const deg = ((Math.round(totDeg(f) / 90) % 4) + 4) % 4;
    return DIRS[(DIRS.indexOf(s) + deg) % 4];
  }
  // bīdot mēbeli ar aizmuguri: kursors vai mēbeles mala pie telpas sienas -> mēbele pagriežas ar aizmuguri pret to un pielīp
  const WALLR = 300;   // pagriešana pie sienas tuvu sienai; Alt vilkšanas laikā to izslēdz, bultiņas pārvieto bez pielipšanas
  function wallSnap(N, l, it, d, dx, dy, grp) {
    if (!d.h.p || d.alt) return null;
    const SN = Math.max(SNAP, pxmm(l, 12, 400));   // [MM] pielipšana ekrāna pikseļos (12 px), ne mazāk par 60 mm
    const L = lv(l, N), f = L.furniture[it.i], cur = backOf(f); if (!cur) return null;
    const p = [d.h.p[0] + dx, d.h.p[1] + dy], rooms = furnRooms(l);
    if (!rooms.length) return null;
    let RR = rooms.find(R => R.some(q => ptInR(p, q, 0)));
    if (!RR) {   // kursors ārsienā, starpsienā vai aiz ārsienas: ņem tuvāko telpu un projicē kursoru uz tās iekšmalas
      RR = rooms.slice().sort((a, b2) => distToUnion(p, a) - distToUnion(p, b2))[0]; if (!RR) return null;
      const cp = clampPtToUnion(p, RR); p[0] = cp[0]; p[1] = cp[1];
    }
    const b = it.b, mb = [b[0] + dx, b[1] + dy, b[2] + dx, b[3] + dy], mc = [(mb[0] + mb[2]) / 2, (mb[1] + mb[3]) / 2];
    const inSide = (s, q) => s.side === "n" ? q[1] >= s.at - 2 : s.side === "s" ? q[1] <= s.at + 2 : s.side === "w" ? q[0] >= s.at - 2 : q[0] <= s.at + 2;
    const segDist = s => !inSide(s, p) ? 1e9 : ((s.side === "n" || s.side === "s")
      ? Math.hypot(Math.max(s.lo - p[0], 0, p[0] - s.hi), Math.abs(p[1] - s.at))
      : Math.hypot(Math.abs(p[0] - s.at), Math.max(s.lo - p[1], 0, p[1] - s.hi)));
    const edgeDist = s => {
      if (!inSide(s, mc)) return 1e9;
      const hz = s.side === "n" || s.side === "s";
      const ov = hz ? Math.min(mb[2], s.hi) - Math.max(mb[0], s.lo) : Math.min(mb[3], s.hi) - Math.max(mb[1], s.lo);
      if (ov <= 10) return 1e9;
      const gap = s.side === "n" ? mb[1] - s.at : s.side === "s" ? s.at - mb[3] : s.side === "w" ? mb[0] - s.at : s.at - mb[2];
      return gap <= 120 ? Math.max(0, gap) : 1e9;
    };
    const cands = roomWallSegs(RR).map(s => { const pd = segDist(s), ed = edgeDist(s); return { s, pd, ed, dist: Math.min(pd, ed + 100) }; })
      .filter(q => q.pd <= WALLR || q.ed <= 120).sort((a, b2) => a.dist - b2.dist);
    if (!cands.length) return null;
    const c = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], cl = (v, a, z) => Math.max(a, Math.min(z, v));
    const others = Object.entries(d.boxes || {}).filter(([j]) => !grp.includes(+j) && !NOCOL.includes((baseF(L.furniture[+j]) || [""])[0])).flatMap(([j, o]) => furnParts(L.furniture[+j], o));
    for (const { s } of cands) {
      const side = s.side, hz = side === "n" || side === "s";
      const turn = ((DIRS.indexOf(side) - DIRS.indexOf(cur)) % 4 + 4) % 4 * 90;
      const rb = turn ? rotBox(b, c, turn) : b.slice(), bw = rb[2] - rb[0], bh = rb[3] - rb[1];
      const ivs = wallIntervals(s, RR, bw, bh);
      if (!ivs.length) continue;
      const pu = hz ? p[0] : p[1];
      const iv = ivs.slice().sort((a, b2) => Math.max(a[0] - pu, 0, pu - a[1]) - Math.max(b2[0] - pu, 0, pu - b2[1]))[0];
      let x0, y0;
      if (hz) { x0 = cl(p[0] - bw / 2, iv[0], iv[1] - bw); y0 = side === "n" ? s.at : s.at - bh; if (x0 - iv[0] < SN) x0 = iv[0]; else if (iv[1] - x0 - bw < SN) x0 = iv[1] - bw; }
      else { y0 = cl(p[1] - bh / 2, iv[0], iv[1] - bh); x0 = side === "w" ? s.at : s.at - bw; if (y0 - iv[0] < SN) y0 = iv[0]; else if (iv[1] - y0 - bh < SN) y0 = iv[1] - bh; }
      let ok = true;
      for (let pass = 0; pass < 4; pass++) {   // pie sienas var slīdēt tikai pa sienu un neiebraukt citā mēbelē
        const nb = [x0, y0, x0 + bw, y0 + bh], o = others.find(q => ovl(nb, q)); if (!o) break;
        if (hz) { const q = [o[0] - bw, o[2]].filter(v => v >= iv[0] - 1 && v + bw <= iv[1] + 1).sort((m, n) => Math.abs(m - x0) - Math.abs(n - x0))[0]; if (q == null) { ok = false; break; } x0 = q; }
        else { const q = [o[1] - bh, o[3]].filter(v => v >= iv[0] - 1 && v + bh <= iv[1] + 1).sort((m, n) => Math.abs(m - y0) - Math.abs(n - y0))[0]; if (q == null) { ok = false; break; } y0 = q; }
        if (pass === 3) ok = false;
      }
      if (!ok) continue;
      if (turn) grp.forEach(j => {
        const F = L.furniture[j];
        if (F[0] === "_rot" && Math.abs(F[2] - c[0]) < 1 && Math.abs(F[3] - c[1]) < 1) { F[1] = (((F[1] + turn) % 360) + 360) % 360; if (!F[1]) L.furniture[j] = F[4]; }
        else L.furniture[j] = ["_rot", turn, +c[0].toFixed(1), +c[1].toFixed(1), F];
      });
      let sx = r10(x0 - rb[0]), sy = r10(y0 - rb[1]);
      if (hz) { sy = +(y0 - rb[1]).toFixed(1); if (Math.abs(x0 - iv[0]) < 1 || Math.abs(x0 + bw - iv[1]) < 1 || rb[0] + sx < iv[0] - 0.5 || rb[2] + sx > iv[1] + 0.5) sx = +(x0 - rb[0]).toFixed(1); }
      else { sx = +(x0 - rb[0]).toFixed(1); if (Math.abs(y0 - iv[0]) < 1 || Math.abs(y0 + bh - iv[1]) < 1 || rb[1] + sy < iv[0] - 0.5 || rb[3] + sy > iv[1] + 0.5) sy = +(y0 - rb[1]).toFixed(1); }
      grp.forEach(j => shiftF(L.furniture[j], sx, sy));
      return { nb: [rb[0] + sx, rb[1] + sy, rb[2] + sx, rb[3] + sy], side };
    }
    return null;
  }
  // ---- WC / vannas istaba: pēc sienas pārbīdes santehnika pārkārtojas tā, lai priekšā paliek brīva vieta ----
  // pods: 700 platumā (350 no ass līdz sienai), 600 brīvi priekšā; duša, izlietne, veļasmašīna: 600 brīvi priekšā; durvju vēriens brīvs
  const BATH = ["toilet", "shower", "basin", "washer"];
  function bathSpec(f) {
    let rot = 0, q = f;
    if (f[0] === "_rot") { if (!f[4] || String(f[4][0]).replace(/[13]$/, "") !== "washer") return null; rot = f[1]; q = f[4]; }
    const t = String(q[0]).replace(/[13]$/, ""); if (!BATH.includes(t)) return null;
    if (t === "toilet") { const w = q[4] || (q[3] < 0 ? "s" : "n"), dp = q[5] === "k" ? 660 : 540; return { t, q, al: 700, dp, wall: w, c: w === "e" ? [q[1] - dp / 2, q[2]] : w === "w" ? [q[1] + dp / 2, q[2]] : w === "n" ? [q[1], q[2] + dp / 2] : [q[1], q[2] - dp / 2] }; }
    if (t === "basin") { const w = q[5] || "n", H = w === "n" || w === "s"; return { t, q, al: H ? q[3] : q[4], dp: H ? q[4] : q[3], wall: w, c: [q[1] + q[3] / 2, q[2] + q[4] / 2] }; }
    if (t === "shower") { const g = q[4] || [], d = +q[5] || q[3], wl = DIRS.find(x => !g.includes(x)) || "n", H = wl === "n" || wl === "s"; return { t, q, al: H ? q[3] : d, dp: H ? d : q[3], wall: wl, c: [q[1] + q[3] / 2, q[2] + d / 2] }; }
    return { t, q, al: 600, dp: 600, wall: DIRS[((Math.round(rot / 90) % 4) + 4) % 4], c: [q[1] + 300, q[2] + 300] };
  }
  const BATHMSG = "Tik šaurā telpā santehnika ar 600 mm brīvu vietu priekšā vairs nesaiet. Siena palika vietā: izdzēs kādu priekšmetu vai pabīdi mazāk.";
  const CLR = 600, ovl = (a, b) => Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 1 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 1;
  function bathBox(sp, r, w, u) {
    const { al, dp } = sp;
    if (w === "n") return [[r[0] + u, r[1], r[0] + u + al, r[1] + dp], [r[0] + u, r[1] + dp, r[0] + u + al, r[1] + dp + CLR]];
    if (w === "s") return [[r[0] + u, r[3] - dp, r[0] + u + al, r[3]], [r[0] + u, r[3] - dp - CLR, r[0] + u + al, r[3] - dp]];
    if (w === "w") return [[r[0], r[1] + u, r[0] + dp, r[1] + u + al], [r[0] + dp, r[1] + u, r[0] + dp + CLR, r[1] + u + al]];
    return [[r[2] - dp, r[1] + u, r[2], r[1] + u + al], [r[2] - dp - CLR, r[1] + u, r[2] - dp, r[1] + u + al]];
  }
  function doorZones(L, r) {
    const z = [];
    (L.doors || []).forEach(d => {
      const th = d.th || T;
      if (d.o === "h") { if (d.x + d.w <= r[0] || d.x >= r[2]) return;
        if (Math.abs(d.y + th - r[1]) < 6 && d.side > 0) z.push([d.x, r[1], d.x + d.w, r[1] + d.w]); else if (Math.abs(d.y - r[3]) < 6 && d.side < 0) z.push([d.x, r[3] - d.w, d.x + d.w, r[3]]); }
      else { if (d.y + d.w <= r[1] || d.y >= r[3]) return;
        if (Math.abs(d.x + th - r[0]) < 6 && d.side > 0) z.push([r[0], d.y, r[0] + d.w, d.y + d.w]); else if (Math.abs(d.x - r[2]) < 6 && d.side < 0) z.push([r[2] - d.w, d.y, r[2], d.y + d.w]); }
    });
    return z;
  }
  function bathLayout(L, r, list) {   // list: [{j, sp}] -> best [{j, sp, w, box}] or null
    const inR = b => b[0] >= r[0] - 0.5 && b[1] >= r[1] - 0.5 && b[2] <= r[2] + 0.5 && b[3] <= r[3] + 0.5;
    const dz = doorZones(L, r), ord = list.slice().sort((a, b) => b.sp.al * b.sp.dp - a.sp.al * a.sp.dp);
    let best = null, bestC = 1e12;
    const go = (k, placed, cost) => {
      if (cost >= bestC) return;
      if (k === ord.length) { best = placed.slice(); bestC = cost; return; }
      const { sp } = ord[k];
      for (const w of DIRS) {
        const H = w === "n" || w === "s", len = H ? r[2] - r[0] : r[3] - r[1], o0 = H ? r[0] : r[1], max = len - sp.al; if (max < -0.5) continue;
        const us = new Set([0, max, (H ? sp.c[0] : sp.c[1]) - o0 - sp.al / 2]);
        placed.forEach(P => [P.box, P.clr].forEach(b => { const a0 = H ? b[0] : b[1], a1 = H ? b[2] : b[3]; us.add(a1 - o0); us.add(a0 - o0 - sp.al); }));
        dz.forEach(b => { const a0 = H ? b[0] : b[1], a1 = H ? b[2] : b[3]; us.add(a1 - o0); us.add(a0 - o0 - sp.al); });
        for (let u of us) {
          u = Math.max(0, Math.min(max, u)); u = Math.round(u * 2) / 2;
          const [box, clr] = bathBox(sp, r, w, u);
          if (!inR(box) || !inR(clr)) continue;
          if (dz.some(z => ovl(z, box)) || dz.some(z => ovl(z, clr) && false)) continue;
          if (placed.some(P => ovl(P.box, box) || ovl(P.clr, box) || ovl(P.box, clr))) continue;
          const c = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2], cc = cost + Math.hypot(c[0] - sp.c[0], c[1] - sp.c[1]) + (w === sp.wall ? 0 : 800);
          placed.push({ j: ord[k].j, sp, w, box, clr }); go(k + 1, placed, cc); placed.pop();
        }
      }
    };
    go(0, [], 0);
    return best;
  }
  function bathEntry(P, r) {
    const { sp, w, box } = P, q = sp.q, cx = (box[0] + box[2]) / 2, cy = (box[1] + box[3]) / 2, n = q[0], f1 = v => +v.toFixed(1);
    if (sp.t === "toilet") { const e = w === "e" ? [n, f1(r[2]), f1(cy), 1, "e"] : w === "w" ? [n, f1(r[0]), f1(cy), 1, "w"] : w === "n" ? [n, f1(cx), f1(r[1]), 1] : [n, f1(cx), f1(r[3]), -1]; if (q[5] === "k") { while (e.length < 5) e.push(null); e.push("k"); } return e; }
    if (sp.t === "basin") return [n, f1(box[0]), f1(box[1]), f1(box[2] - box[0]), f1(box[3] - box[1]), w, ...q.slice(6)];
    if (sp.t === "shower") { const g = []; if (box[1] > r[1] + 1) g.push("n"); if (box[3] < r[3] - 1) g.push("s"); if (box[0] > r[0] + 1) g.push("w"); if (box[2] < r[2] - 1) g.push("e"); const bw = f1(box[2] - box[0]), bh = f1(box[3] - box[1]); return [n, f1(box[0]), f1(box[1]), bw, g, bw === bh && !(+q[5]) ? null : bh, ...q.slice(6)]; }
    const inner = [n, f1(cx - 300), f1(cy - 300), ...q.slice(3)], deg = { n: 0, e: 90, s: 180, w: 270 }[w];
    return deg ? ["_rot", deg, f1(cx), f1(cy), inner] : inner;
  }
  // N: jaunais modelis pēc sienas pārbīdes; telpām, kas mainījās, santehniku izkārto no jauna (ja esošā vieta der, paliek)
  let bathBad = [];   // telpas, kurās pēdējā bathFix santehnika nesaiet
  function bathFix(N) {
    let bad = false; bathBad = [];
    ["main", "loft"].forEach(l => {
      const L = lv(l, N), L0 = lv(l, M); if (!L || !L0 || !L.rooms || !L0.rooms) return;
      L.rooms.forEach((rm, i) => {
        const rm0 = L0.rooms[i]; if (!rm0 || rm.r.length !== 1 || rm0.r.length !== 1) return;
        const a = rm.r[0], b0 = rm0.r[0]; if (a.every((v, k) => Math.abs(v - b0[k]) < 0.5)) return;
        const r = [a[0], a[1], a[0] + a[2], a[1] + a[3]], r0 = [b0[0], b0[1], b0[0] + b0[2], b0[1] + b0[3]];
        const list = [];
        (L0.furniture || []).forEach((f, j) => { const s0 = bathSpec(f); if (!s0) return; if (s0.c[0] < r0[0] || s0.c[0] > r0[2] || s0.c[1] < r0[1] || s0.c[1] > r0[3]) return; const sp = bathSpec(L.furniture[j]); if (sp) list.push({ j, sp }); });
        if (!list.length) return;
        const res = bathLayout(L, r, list);
        if (!res) { bad = true; bathBad.push(rm.n || "Telpa"); return; }
        res.forEach(P => { L.furniture[P.j] = bathEntry(P, r); });
      });
    });
    return bad;
  }
  // furniture does not go into other furniture: push out of the nearest overlap, and close a small gap
  const NOCOL = ["Ln", "chair", "chair1", "chair3", "stool", "Pth", "Tx", "ksink"];
  function collide(l, b, dx, dy, boxes, group, rm, fresh) {
    const L = lv(l), F2 = 120, RR = !rm ? null : Array.isArray(rm[0]) ? rm : [rm];
    const inR = q => !RR || boxInUnion(q, RR, 1);
    const segs = RR ? roomWallSegs(RR) : [];
    const onWall = (q, side) => segs.some(s => s.side === side && Math.abs((side === "w" ? q[0] : side === "e" ? q[2] : side === "n" ? q[1] : q[3]) - s.at) < 1 && (side === "w" || side === "e" ? s.lo < q[3] - 1 && s.hi > q[1] + 1 : s.lo < q[2] - 1 && s.hi > q[0] + 1));
    if (group.length && (baseF(L.furniture[group[0]]) || [""])[0] === "ksink") return [dx, dy];   // virtuves izlietne stāv uz darba virsmas (R)
    let nb = [b[0] + dx, b[1] + dy, b[2] + dx, b[3] + dy];
    const dragParts = group.length === 1 && L.furniture[group[0]] ? furnParts(L.furniture[group[0]], b) : [b];
    const others = Object.entries(boxes || {}).filter(([j]) => !group.includes(+j) && !NOCOL.includes((baseF(L.furniture[+j]) || [""])[0]))
      .flatMap(([j, o]) => furnParts(L.furniture[+j], o))
      .filter(o => !(!fresh && o[0] <= b[0] + 1 && o[1] <= b[1] + 1 && o[2] >= b[2] - 1 && o[3] >= b[3] - 1));   // ja jau stāv uz tās (paklājs), neatgrūž
    for (let pass = 0; pass < 3; pass++) {
      let moved = false;
      for (const o of others) {
        for (const dp0 of dragParts) {
          const sx = nb[0] - b[0], sy = nb[1] - b[1], dp = [dp0[0] + sx, dp0[1] + sy, dp0[2] + sx, dp0[3] + sy];
          const ox = Math.min(dp[2], o[2]) - Math.max(dp[0], o[0]), oy = Math.min(dp[3], o[3]) - Math.max(dp[1], o[1]);
          if (ox <= 1 || oy <= 1) continue;
          const cs = [[o[0] - dp[2], 0], [o[2] - dp[0], 0], [0, o[1] - dp[3]], [0, o[3] - dp[1]]].sort((a, b2) => Math.abs(a[0] + a[1]) - Math.abs(b2[0] + b2[1]));
          const c = cs.find(q => inR([nb[0] + q[0], nb[1] + q[1], nb[2] + q[0], nb[3] + q[1]])) || cs[0];   // tikai tā, lai paliek telpā
          nb = [nb[0] + c[0], nb[1] + c[1], nb[2] + c[0], nb[3] + c[1]]; moved = true;
        }
      }
      if (!moved) break;
    }
    for (const o of others) {   // pielīp pie blakus mēbeles, ja sprauga mazāka par 120 mm
      const sx = nb[0] - b[0], sy = nb[1] - b[1];
      for (const dp0 of dragParts) {
        const dp = [dp0[0] + sx, dp0[1] + sy, dp0[2] + sx, dp0[3] + sy];
        const ovY = Math.min(dp[3], o[3]) - Math.max(dp[1], o[1]) > 0, ovX = Math.min(dp[2], o[2]) - Math.max(dp[0], o[0]) > 0;
        if (ovY) { const g1 = o[0] - dp[2], g2 = dp[0] - o[2]; if (g1 > 0 && g1 < F2 && !onWall(nb, "w") && inR([nb[0] + g1, nb[1], nb[2] + g1, nb[3]])) { nb[0] += g1; nb[2] += g1; break; } else if (g2 > 0 && g2 < F2 && !onWall(nb, "e") && inR([nb[0] - g2, nb[1], nb[2] - g2, nb[3]])) { nb[0] -= g2; nb[2] -= g2; break; } }
        if (ovX) { const g1 = o[1] - dp[3], g2 = dp[1] - o[3]; if (g1 > 0 && g1 < F2 && !onWall(nb, "n") && inR([nb[0], nb[1] + g1, nb[2], nb[3] + g1])) { nb[1] += g1; nb[3] += g1; break; } else if (g2 > 0 && g2 < F2 && !onWall(nb, "s") && inR([nb[0], nb[1] - g2, nb[2], nb[3] - g2])) { nb[1] -= g2; nb[3] -= g2; break; } }
      }
    }
    return [+(nb[0] - b[0]).toFixed(1), +(nb[1] - b[1]).toFixed(1)];
  }
  // mēra gals pielīp sienas virsmai (telpas malai) tuvāk par 120 mm
  // mēra gals pielīp: sienu virsmām, ārsienu ārmalai, logu un durvju malām, asīm; citur solis 10 mm
  function snapPts(l, axis) {
    const X = axis === "x", L = lv(l), c = rects(l).flatMap(q => (X ? [q[0], q[2]] : [q[1], q[3]]));
    if (l === "loft") { rects("main").forEach(q => c.push(...(X ? [q[0], q[2]] : [q[1], q[3]]))); mainPartWalls().forEach(w => { if (w.axis === axis) c.push(w.lo, w.mid, w.hi); }); (M.windows || []).forEach(w => { if ((w.o === "h") === X) c.push(X ? w.x : w.y, (X ? w.x : w.y) + w.len); }); }   // mansards pielīp 1. stāva starpsienu malām, asīm un logiem
    c.push(0, X ? M.W : M.D);
    (M.poly || []).forEach(q => c.push(X ? q[0] : q[1]));   // mājas kontūras (L, T formas) ārsienu malas
    (M.posts || []).forEach(q => c.push(X ? q.x : q.y, X ? q.x + q.w : q.y + q.d));   // stabu malas
    (M.terraces || []).forEach(t => { if (!t.hidePlan) t.poly.forEach(q => c.push(X ? q[0] : q[1])); });   // terases stūri
    (L.windows || []).forEach(w => { if ((w.o === "h") === X) c.push(X ? w.x : w.y, (X ? w.x : w.y) + w.len); });
    (L.doors || []).forEach(d => { if ((d.o === "h") === X) c.push(X ? d.x : d.y, (X ? d.x : d.y) + d.w); });
    ((M.axes || {})[axis] || []).forEach(a => c.push(a[0]));
    c.push(...wallEdges(l, axis));   // reālo sienu virsmas un gali (arī saīsinātām un brīvām sienām)
    { // C24 karkasa ārmala (fasādes apdares biezums no sienas konstrukcijas): pielipšana pret karkasu, ne tikai pret apšuvuma virsmu
      let c24 = 0; try { const PPc = (AR.projekts || {}).pamatu_plans || {}, S1 = (AR.layers && AR.layers.S1 && AR.layers.S1.layers) || [], ik = S1.findIndex(l => /karkas/i.test(l[0]));
        c24 = PPc.c24 != null ? +PPc.c24 : ik > 0 ? S1.slice(0, ik).reduce((q, l) => q + (l[2] === "n" ? 0 : +l[1] || 0), 0) : 0; } catch (_) { c24 = 0; }
      if (c24 > 5) c.push(c24, (X ? M.W : M.D) - c24);
    }
    { const bl = blocks().find(q => q.type === "plan" && q.lv === l); if (bl) c.push(...guidesLocal(bl.g, axis)); }   // palīglīnijas (lapas koordinātes → plāna): viegli pielīp
    return c;
  }
  window.MMSNAP = { pts: snapPts, walls: (l, a) => wallEdges(l, a), mids: (l, a) => wallMids(l, a) };   // pārbaudei (konsolē): visi pielipšanas punkti pa asi
  function furnEdges(l, axis) {   // mēbeļu malas (mēram un sienu galiem)
    const bl = blocks().find(b => b.type === "plan" && b.lv === l); if (!bl) return [];
    let bx; try { bx = furnBoxes(bl); } catch (_) { return []; }
    return Object.values(bx).flatMap(q => axis === "x" ? [q[0], q[2]] : [q[1], q[3]]);
  }
  function snapI(l, axis, v, rad) {
    if (rad == null) rad = pxmm(l, 8, 150);
    let best = null; snapPts(l, axis).concat(furnEdges(l, axis)).forEach(t => { if (Math.abs(t - v) < rad && (best == null || Math.abs(t - v) < Math.abs(best - v))) best = t; });
    return best != null ? { v: best, hit: true } : { v: r10(v), hit: false };
  }
  function snapAx(l, axis, v, rad) {
    if (rad == null) rad = pxmm(l, 8, 150);
    let best = null; snapPts(l, axis).concat(furnEdges(l, axis)).forEach(t => { if (Math.abs(t - v) < rad && (best == null || Math.abs(t - v) < Math.abs(best - v))) best = t; });
    return best != null ? best : r10(v);
  }
  function snapWallFirst(l, axis, v, rad0) {   // terases stūris/mala: vispirms pielīp mājas ārsienas malai (kontūra, C24 ārmala), tikai tad citiem punktiem (asis, logi, palīglīnijas)
    const X = axis === "x", wp = [0, X ? M.W : M.D]; (M.poly || []).forEach(q => wp.push(X ? q[0] : q[1]));
    try { const PPc = (AR.projekts || {}).pamatu_plans || {}, S1 = (AR.layers && AR.layers.S1 && AR.layers.S1.layers) || [], ik = S1.findIndex(q => /karkas/i.test(q[0])), c24 = PPc.c24 != null ? +PPc.c24 : ik > 0 ? S1.slice(0, ik).reduce((q, a) => q + (a[2] === "n" ? 0 : +a[1] || 0), 0) : 0; if (c24 > 5) wp.push(c24, (X ? M.W : M.D) - c24); } catch (_) { /* nav karkasa */ }
    const r1 = Math.max(pxmm(l, 10, 200), rad0 || 0); let best = null; wp.forEach(t => { if (Math.abs(t - v) < r1 && (best == null || Math.abs(t - v) < Math.abs(best - v))) best = t; });
    return best != null ? best : snapAx(l, axis, v, rad0 != null ? Math.min(rad0, pxmm(l, 6, 100)) : pxmm(l, 6, 100));
  }
  // keep a box inside the room it stands in, and pull it flush to a wall that is closer than SNAP
  function fit(l, b, dx, dy, free) {
    const SN = Math.max(SNAP, pxmm(l, 12, 400));   // [MM] pielipšana ekrāna pikseļos
    const nb = [b[0] + dx, b[1] + dy, b[2] + dx, b[3] + dy], c = [(nb[0] + nb[2]) / 2, (nb[1] + nb[3]) / 2];
    const rooms = furnRooms(l);
    let RR = rooms.find(R => R.some(q => ptInR(c, q, 0)));
    if (!RR) { let bd = 1e12; rooms.forEach(R => { const d = distToUnion(c, R); if (d < bd) { bd = d; RR = R; } }); }
    if (!RR) return [dx, dy, null];
    const w = nb[2] - nb[0], h = nb[3] - nb[1];
    if (RR.length === 1) {
      const r = RR[0];
      let x0 = nb[0], y0 = nb[1];
      if (w <= r[2] - r[0]) { x0 = Math.max(r[0], Math.min(r[2] - w, x0)); if (!free) { if (x0 - r[0] < SN) x0 = r[0]; else if (r[2] - (x0 + w) < SN) x0 = r[2] - w; } }
      if (h <= r[3] - r[1]) { y0 = Math.max(r[1], Math.min(r[3] - h, y0)); if (!free) { if (y0 - r[1] < SN) y0 = r[1]; else if (r[3] - (y0 + h) < SN) y0 = r[3] - h; } }
      return [x0 - b[0], y0 - b[1], RR];
    }
    // vairāku taisnstūru (L formas / mansarda) telpa: notur iekšā maksimālajos iekšējos taisnstūros un pielīp tikai īstajām robežsienām
    const MR = maxRects(RR), fitR = MR.filter(m => w <= m[2] - m[0] + 1 && h <= m[3] - m[1] + 1);
    const segs = roomWallSegs(RR);
    let x0 = nb[0], y0 = nb[1], r = null;
    if (fitR.length) {
      let bd = 1e12;
      fitR.forEach(m => {
        const cx = Math.max(m[0], Math.min(m[2] - w, nb[0])), cy = Math.max(m[1], Math.min(m[3] - h, nb[1])), d = Math.hypot(cx - nb[0], cy - nb[1]);
        if (d < bd) { bd = d; x0 = cx; y0 = cy; r = m; }
      });
    } else {
      r = MR.slice().sort((a, b2) => distToR(c, a) - distToR(c, b2))[0] || RR[0];
      if (w <= r[2] - r[0]) x0 = Math.max(r[0], Math.min(r[2] - w, x0));
      if (h <= r[3] - r[1]) y0 = Math.max(r[1], Math.min(r[3] - h, y0));
    }
    if (!free && r) {
      const hasW = (side, at, a, z) => segs.some(s => s.side === side && Math.abs(s.at - at) < 1 && s.lo < z - 1 && s.hi > a + 1);
      if (x0 - r[0] < SN && hasW("w", r[0], y0, y0 + h) && boxInUnion([r[0], y0, r[0] + w, y0 + h], RR, 1)) x0 = r[0];
      else if (r[2] - (x0 + w) < SN && hasW("e", r[2], y0, y0 + h) && boxInUnion([r[2] - w, y0, r[2], y0 + h], RR, 1)) x0 = r[2] - w;
      if (y0 - r[1] < SN && hasW("n", r[1], x0, x0 + w) && boxInUnion([x0, r[1], x0 + w, r[1] + h], RR, 1)) y0 = r[1];
      else if (r[3] - (y0 + h) < SN && hasW("s", r[3], x0, x0 + w) && boxInUnion([x0, r[3] - h, x0 + w, r[3]], RR, 1)) y0 = r[3] - h;
    }
    return [x0 - b[0], y0 - b[1], RR];
  }
  // pagriež mēbeli (un to, kas uz tās) ap tās centru par deg grādiem; pēc tam atpakaļ telpā
  const rotPt = (p, c, deg) => { const r = deg * Math.PI / 180, x = p[0] - c[0], y = p[1] - c[1]; return [c[0] + x * Math.cos(r) - y * Math.sin(r), c[1] + x * Math.sin(r) + y * Math.cos(r)]; };
  const rotBox = (b, c, deg) => { const q = [[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]]].map(p => rotPt(p, c, deg)); return [Math.min(...q.map(p => p[0])), Math.min(...q.map(p => p[1])), Math.max(...q.map(p => p[0])), Math.max(...q.map(p => p[1]))]; };
  function rotate(N, l, i, boxes, deg = 90) {
    const L = lv(l, N), b = boxes[i]; if (!b || !deg) return N;
    const c = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
    const turn = j => {
      const f = L.furniture[j];
      if (f[0] === "_rot" && Math.abs(f[2] - c[0]) < 1 && Math.abs(f[3] - c[1]) < 1) { f[1] = (((f[1] + deg) % 360) + 360) % 360; if (!f[1]) L.furniture[j] = f[4]; }
      else L.furniture[j] = ["_rot", (deg + 360) % 360, +c[0].toFixed(1), +c[1].toFixed(1), f];
    };
    const grp = [i, ...contained(boxes, i, L.furniture)];
    grp.forEach(turn);
    const [dx, dy] = fit(l, rotBox(b, c, deg), 0, 0);
    if (dx || dy) grp.forEach(j => shiftF(L.furniture[j], dx, dy));
    return N;
  }

  // ---- walls: move every coordinate that lies in the wall, and the rooms on both sides stretch with it ----
  function mapModel(N, axis, f, span) {
    const X = axis === "x", one = (o, k) => { if (o && typeof o[k] === "number") o[k] = +f(o[k]).toFixed(1); };
    const inS = (u0, u1) => !span || (u1 > span.v0 + 1 && u0 < span.v1 - 1);
    const rr = q => {
      if (!inS(X ? q[1] : q[0], X ? q[1] + q[3] : q[0] + q[2])) return;
      const a = X ? 0 : 1, s = X ? 2 : 3, v0 = f(q[a]), v1 = f(q[a] + q[s]); q[a] = +v0.toFixed(1); q[s] = +(v1 - v0).toFixed(1);
    };
    const furn = fl => (fl || []).forEach(F => {
      if (F[0] === "_rot") { if (!span || (F[X ? 3 : 2] >= span.v0 - 1 && F[X ? 3 : 2] <= span.v1 + 1)) F[X ? 2 : 3] = +f(F[X ? 2 : 3]).toFixed(1); furn([F[4]]); return; }
      if (span && (F[X ? 2 : 1] < span.v0 - 1 || F[X ? 2 : 1] > span.v1 + 1)) return;
      F[X ? 1 : 2] = +f(F[X ? 1 : 2]).toFixed(1);
      if (F[0] === "Ln") F[X ? 3 : 4] = +f(F[X ? 3 : 4]).toFixed(1);
    });
    const level = L => {
      if (!L) return;
      (L.rooms || []).forEach(rm => rm.r.forEach(rr));
      (L.doors || []).forEach(d => { const u = d[X ? "y" : "x"]; if (inS(u, u + (d.o === (X ? "v" : "h") ? (d.w || 0) : 0))) one(d, X ? "x" : "y"); });
      (L.windows || []).forEach(w => { const u = w[X ? "y" : "x"]; if (inS(u, u + (w.o === (X ? "v" : "h") ? (w.len || 0) : 0))) one(w, X ? "x" : "y"); });
      furn(L.furniture);
      if (L.levelAt && !span) L.levelAt[X ? 0 : 1] = +f(L.levelAt[X ? 0 : 1]).toFixed(1);
    };
    level(N); level(N.loft);
    if (!span && N.axes && N.axes[axis]) N.axes[axis].forEach(a => { a[0] = +f(a[0]).toFixed(1); });
    if (!span) (N.innerDims || []).forEach(d => { if (d[0] !== axis) d[1] = +f(d[1]).toFixed(1); });
    (N.wallCuts || []).forEach(c => { if ((c[0] === "v") === X) { if (inS(c[2], c[3])) c[1] = +f(c[1]).toFixed(1); } else if (!span) { c[2] = +f(c[2]).toFixed(1); c[3] = +f(c[3]).toFixed(1); } });
    if (!span) (N.freeWalls || []).forEach(fw => {
      if ((fw[4] === "v") === X) { fw[X ? 0 : 1] = +f(fw[X ? 0 : 1]).toFixed(1); }
      else { const a = X ? 0 : 1, s = X ? 2 : 3, v0 = f(fw[a]), v1 = f(fw[a] + fw[s]); fw[a] = +v0.toFixed(1); fw[s] = +(v1 - v0).toFixed(1); }
    });
    if (!X && !span) (N.gableWins || []).forEach(g => { g.u0 = +f(g.u0).toFixed(1); g.u1 = +f(g.u1).toFixed(1); });
  }
  function stamps(N0, N) {   // room names follow their room's centre
    [[N0, N], [N0.loft, N.loft]].forEach(([A, B]) => {
      if (!A || !B || !B.stampAt) return;
      (B.rooms || []).forEach((rm, i) => {
        const bx = r => { const q = r.r; return [Math.min(...q.map(t => t[0])), Math.min(...q.map(t => t[1])), Math.max(...q.map(t => t[0] + t[2])), Math.max(...q.map(t => t[1] + t[3]))]; };
        const a = bx(A.rooms[i]), b = bx(rm), s = B.stampAt[i];
        if (s) { s[0] = +(s[0] + ((b[0] + b[2]) - (a[0] + a[2])) / 2).toFixed(1); s[1] = +(s[1] + ((b[1] + b[3]) - (a[1] + a[3])) / 2).toFixed(1); }
      });
    });
  }
  function bandList(X) {   // visas iekšējās sienas josla: [ass, biezums, no, līdz]
    const R = roomRects(X), out = [];
    for (const a of R) for (const b of R) for (const ax of ["x", "y"]) {
      const A = a.b, B = b.b, g0 = ax === "x" ? A[2] : A[3], g1 = ax === "x" ? B[0] : B[1];
      if (g1 - g0 < 100 || g1 - g0 > 300) continue;
      const v0 = ax === "x" ? Math.max(A[1], B[1]) : Math.max(A[0], B[0]), v1 = ax === "x" ? Math.min(A[3], B[3]) : Math.min(A[2], B[2]); if (v1 - v0 < 50) continue;
      out.push(Math.round(g1 - g0) + ax);
    }
    return out.sort();
  }
  function sameBandSet(A, B) { return [...new Set(bandList(A))].join() === [...new Set(bandList(B))].join(); }
  function sameBands(A, B) { const a = bandList(A).join(), b = bandList(B).join(); return a === b; }
  function roomsTooNarrow(A, B) {
    return [[A, B], [A.loft, B.loft]].some(([X, Y]) => X && Y && (X.rooms || []).some((rm, ri) => rm.r.some((q, qi) => {
      const o = (((Y.rooms || [])[ri] || {}).r || [])[qi] || q;
      if (q[2] < 10 || q[3] < 10) return true;
      const joinX = rm.r.some((t, ti) => ti !== qi && t[1] < q[1] + q[3] - 1 && t[1] + t[3] > q[1] + 1 && (Math.abs(t[0] + t[2] - q[0]) < 1 || Math.abs(q[0] + q[2] - t[0]) < 1));
      const joinY = rm.r.some((t, ti) => ti !== qi && t[0] < q[0] + q[2] - 1 && t[0] + t[2] > q[0] + 1 && (Math.abs(t[1] + t[3] - q[1]) < 1 || Math.abs(q[1] + q[3] - t[1]) < 1));
      return (!joinX && q[2] < MINR && o[2] >= MINR) || (!joinY && q[3] < MINR && o[3] >= MINR);
    })));
  }
  // sienas posma pārbīde: telpas taisnstūri pie sienas, kas iziet ārpus posma, sadalās posma galos (citādi visa telpa mainītos un pārbīde tiktu aizliegta)
  function splitAtSpan(N, w, span) {
    const X = w.axis === "x", A = X ? 0 : 1, B = X ? 1 : 0, S = X ? 2 : 3, Lq = X ? 3 : 2, out = [];
    [N, N.loft].forEach(L => ((L && L.rooms) || []).forEach(rm => {
      const nr = []; let hit = false;
      rm.r.forEach(q => {
        if (!q) { nr.push(q); return; }
        const e0 = q[A], e1 = q[A] + q[S], p0 = q[B], p1 = q[B] + q[Lq];
        const atWall = Math.abs(e1 - w.lo) < 1 || Math.abs(e0 - w.hi) < 1;
        if (!atWall || p1 <= span.v0 + 1 || p0 >= span.v1 - 1 || (p0 >= span.v0 - 1 && p1 <= span.v1 + 1)) { nr.push(q); return; }
        let m0 = Math.max(p0, span.v0), m1 = Math.min(p1, span.v1); if (m0 - p0 < 100) m0 = p0; if (p1 - m1 < 100) m1 = p1;   // [MM] < 100 mm atlikums neatdalās (citādi paliek šaura telpas šķēpele, kas plānā izskatās kā robs sienā): tas pārbīdās kopā ar sienu
        if (m0 <= p0 + 1 && m1 >= p1 - 1) { nr.push(q); hit = true; return; }
        [[p0, m0], [m0, m1], [m1, p1]].forEach(([u0, u1]) => {
          if (u1 - u0 < 1) return; const c = q.slice(); c[B] = +u0.toFixed(1); c[Lq] = +(u1 - u0).toFixed(1); nr.push(c);
        });
        hit = true;
      });
      if (hit) { rm.r = nr; out.push(rm); }
    }));
    return out;
  }
  function mergeRects(rooms) {   // daļas atkal vienā taisnstūrī, ja tās sakrīt (siena atgriezta vietā)
    rooms.forEach(rm => { let ch = true;
      while (ch) { ch = false;
        for (let i = 0; i < rm.r.length && !ch; i++) for (let j = 0; j < rm.r.length && !ch; j++) { if (i === j) continue; const a = rm.r[i], b = rm.r[j];
          if (Math.abs(a[0] - b[0]) < .5 && Math.abs(a[2] - b[2]) < .5 && Math.abs(a[1] + a[3] - b[1]) < .5) { a[3] = +(a[3] + b[3]).toFixed(1); rm.r.splice(j, 1); ch = true; }
          else if (Math.abs(a[1] - b[1]) < .5 && Math.abs(a[3] - b[3]) < .5 && Math.abs(a[0] + a[2] - b[0]) < .5) { a[2] = +(a[2] + b[2]).toFixed(1); rm.r.splice(j, 1); ch = true; } } } });
  }
  // [MM] telpas gabals, ko jauna siena atdalījusi no pārējās telpas (piem. pēc "Savienot sienas" T mezglā), pievienojas telpai, ar kuru tas saskaras bez sienas
  function fixOrphans(N) {
    const ov = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0);
    const touch = (p, q) => (Math.abs(p[0] + p[2] - q[0]) < 1 || Math.abs(q[0] + q[2] - p[0]) < 1) && ov(p[1], p[1] + p[3], q[1], q[1] + q[3]) > 50 ? ov(p[1], p[1] + p[3], q[1], q[1] + q[3])
      : (Math.abs(p[1] + p[3] - q[1]) < 1 || Math.abs(q[1] + q[3] - p[1]) < 1) && ov(p[0], p[0] + p[2], q[0], q[0] + q[2]) > 50 ? ov(p[0], p[0] + p[2], q[0], q[0] + q[2]) : 0;
    (N.rooms || []).forEach((rm, ri) => {
      if (!rm.r || rm.r.length < 2 || rm.void) return;
      const comp = rm.r.map((_, i) => i);
      const root = i => comp[i] === i ? i : (comp[i] = root(comp[i]));
      const cutJoin = (p, q) => (N.wallCuts || []).some(([o, c, a, b]) => { const V = o === "v";   // izgriezts sienas posms starp abiem gabaliem: tā ir viena telpa
        for (const [A, B] of [[p, q], [q, p]]) { const e = V ? A[0] + A[2] : A[1] + A[3], f = V ? B[0] : B[1]; if (f - e < 1 || f - e > 300 || Math.abs((e + f) / 2 - c) > 3) continue;
          const lo = Math.max(V ? A[1] : A[0], V ? B[1] : B[0], a), hi = Math.min(V ? A[1] + A[3] : A[0] + A[2], V ? B[1] + B[3] : B[0] + B[2], b); if (hi - lo > 50) return true; }
        return false; });
      const over = (p, q) => ov(p[0], p[0] + p[2], q[0], q[0] + q[2]) > 1 && ov(p[1], p[1] + p[3], q[1], q[1] + q[3]) > 1;   // vienas telpas taisnstūri, kas pārklājas (vecos modeļos), arī ir kopā
      rm.r.forEach((p, i) => rm.r.forEach((q, j) => { if (j > i && (touch(p, q) || over(p, q) || cutJoin(p, q))) comp[root(j)] = root(i); }));
      const groups = {}; rm.r.forEach((q, i) => { (groups[root(i)] = groups[root(i)] || []).push(q); });
      const G = Object.values(groups); if (G.length < 2) return;
      const ar = g => g.reduce((s, q) => s + q[2] * q[3], 0); G.sort((a, b) => ar(b) - ar(a));
      G.slice(1).forEach(g => {
        let best = -1, bl = 0;
        N.rooms.forEach((o, oi) => { if (oi === ri || o.void) return; let L = 0; o.r.forEach(q => g.forEach(p => { L += touch(p, q); })); if (L > bl) { bl = L; best = oi; } });
        if (best < 0) return;
        rm.r = rm.r.filter(q => !g.includes(q)); g.forEach(q => N.rooms[best].r.push(q));
      });
    });
    mergeRects((N.rooms || []).filter(rm => rm.r && rm.r.every(q => q && q.length === 4)));   // gabali, kas atkal veido taisnstūri, apvienojas
    return N;
  }
  let wallPushInfo = null;
  function pushFurnByWall(N, B, X, lo, hi, s0, s1, d, freeIdx) {
    wallPushInfo = { boxes: [], blocked: false };
    const fl = N.furniture || [], flB = B.furniture || [];
    if (!fl.length) return true;
    const bl = blocks().find(q => q.type === "plan" && q.lv === "main");
    if (!bl) return true;
    let rawBoxes; try { rawBoxes = furnBoxes(bl); } catch (_) { return true; }
    const fPt = f => { while (f && f[0] === "_rot") f = f[4]; return f ? [+f[1] || 0, +f[2] || 0] : null; };
    const b0 = {}, parts0 = {}, cont = {}, sh = {}, idxs = [];
    for (let i = 0; i < fl.length; i++) {
      const rb = rawBoxes[i]; if (!rb) continue;
      let bx = rb.slice();
      if (B !== M && M.furniture && M.furniture[i] && flB[i]) {
        const p0 = fPt(M.furniture[i]), p1 = fPt(flB[i]);
        if (p0 && p1) { const ox = p1[0] - p0[0], oy = p1[1] - p0[1]; bx = [bx[0] + ox, bx[1] + oy, bx[2] + ox, bx[3] + oy]; }
      }
      b0[i] = bx; parts0[i] = furnParts(flB[i] || fl[i], bx); sh[i] = 0; idxs.push(i);
    }
    if (!idxs.length) return true;
    for (const i of idxs) cont[i] = contained(b0, i, flB);
    const dir = Math.sign(d), nlo = lo + d, nhi = hi + d, mid = (lo + hi) / 2;
    const shiftBox = (r, s) => X ? [r[0] + s, r[1], r[2] + s, r[3]] : [r[0], r[1] + s, r[2], r[3] + s];
    const partsOf = i => sh[i] ? parts0[i].map(p => shiftBox(p, sh[i])) : parts0[i];
    const pushItem = (i, target) => {
      const t = +target.toFixed(1);
      if (dir > 0 ? t <= sh[i] + 0.05 : t >= sh[i] - 0.05) return false;
      sh[i] = t;
      for (const c of cont[i] || []) if (sh[c] != null && (dir > 0 ? t > sh[c] + 0.05 : t < sh[c] - 0.05)) sh[c] = t;
      return true;
    };
    // 1. Starpsiena stumj mēbeles, kurām tā uzbrauc
    for (const i of idxs) {
      for (const p of parts0[i]) {
        const pu0 = X ? p[1] : p[0], pu1 = X ? p[3] : p[2];
        if (Math.min(pu1, s1) - Math.max(pu0, s0) <= 1) continue;
        const pk0 = X ? p[0] : p[1], pk1 = X ? p[2] : p[3];
        if (dir > 0) {
          if ((pk0 + pk1) / 2 >= mid && pk0 + sh[i] < nhi - 0.5) pushItem(i, nhi - pk0);
        } else {
          if ((pk0 + pk1) / 2 <= mid && pk1 + sh[i] > nlo + 0.5) pushItem(i, nlo - pk1);
        }
      }
    }
    // 2. Ķēdes stumšana: pabīdīta mēbele stumj tālāk blakus esošās mēbeles
    const isNoCol = i => NOCOL.includes((baseF(flB[i] || fl[i]) || [""])[0]);
    for (let pass = 0; pass < Math.min(20, idxs.length + 2); pass++) {
      let ch = false;
      for (const i of idxs) {
        if (!sh[i] || isNoCol(i)) continue;
        const piList = partsOf(i), pi0List = parts0[i];
        for (const j of idxs) {
          if (j === i || isNoCol(j) || (cont[i] && cont[i].includes(j)) || (cont[j] && cont[j].includes(i))) continue;
          const pjList = partsOf(j), pj0List = parts0[j];
          for (let a = 0; a < piList.length; a++) {
            const pi = piList[a], pi0 = pi0List[a];
            const piu0 = X ? pi[1] : pi[0], piu1 = X ? pi[3] : pi[2];
            const pik0 = X ? pi[0] : pi[1], pik1 = X ? pi[2] : pi[3];
            const pi0k0 = X ? pi0[0] : pi0[1], pi0k1 = X ? pi0[2] : pi0[3], pi0Mid = (pi0k0 + pi0k1) / 2;
            for (let b = 0; b < pjList.length; b++) {
              const pj = pjList[b], pj0 = pj0List[b];
              const pju0 = X ? pj[1] : pj[0], pju1 = X ? pj[3] : pj[2];
              if (Math.min(piu1, pju1) - Math.max(piu0, pju0) <= 1) continue;
              const pjk0 = X ? pj[0] : pj[1], pjk1 = X ? pj[2] : pj[3];
              const pj0k0 = X ? pj0[0] : pj0[1], pj0k1 = X ? pj0[2] : pj0[3];
              const pj0Mid = (pj0k0 + pj0k1) / 2;
              if (dir > 0) {
                if (pj0Mid >= pi0Mid - 1 && pjk0 < pik1 - 0.5 && pjk1 > pi0k0 + 0.5) {
                  if (pushItem(j, pik1 - pj0k0)) ch = true;
                }
              } else {
                if (pj0Mid <= pi0Mid + 1 && pjk1 > pik0 + 0.5 && pjk0 < pi0k1 - 0.5) {
                  if (pushItem(j, pik0 - pj0k1)) ch = true;
                }
              }
            }
          }
        }
      }
      if (!ch) break;
    }
    // 3. Pārbaude: pabīdīta mēbele nedrīkst ielīst ārsienā vai citā starpsienā
    const otherWalls = (N.freeWalls || []).map((fw, fi) => fi !== freeIdx && fw && fw[2] > 1 && fw[3] > 1 ? [fw[0], fw[1], fw[0] + fw[2], fw[1] + fw[3]] : null).filter(Boolean);
    const limMin = T, limMax = (X ? N.W : N.D) - T;
    const ovBox = (a, b) => Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 1 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 1;
    for (const i of idxs) {
      if (!sh[i]) continue;
      const pList = partsOf(i), p0List = parts0[i];
      for (let a = 0; a < pList.length; a++) {
        const p = pList[a], p0 = p0List[a];
        const pk0 = X ? p[0] : p[1], pk1 = X ? p[2] : p[3];
        const p0k0 = X ? p0[0] : p0[1], p0k1 = X ? p0[2] : p0[3];
        if ((dir > 0 && pk1 > limMax + 1 && p0k1 <= limMax + 2) || (dir < 0 && pk0 < limMin - 1 && p0k0 >= limMin - 2)) {
          wallPushInfo = { boxes: [], blocked: true }; return false;
        }
        const swept = X ? [Math.min(p0[0], p[0]), p[1], Math.max(p0[2], p[2]), p[3]] : [p[0], Math.min(p0[1], p[1]), p[2], Math.max(p0[3], p[3])];
        for (const wb of otherWalls) {
          if (ovBox(swept, wb) && !ovBox(p0, wb)) { wallPushInfo = { boxes: [], blocked: true }; return false; }
        }
      }
    }
    // 4. Pielieto nobīdes modelim
    const pushedBoxes = [];
    for (const i of idxs) {
      if (!sh[i]) continue;
      shiftF(fl[i], X ? sh[i] : 0, X ? 0 : sh[i]);
      pushedBoxes.push(shiftBox(b0[i], sh[i]));
    }
    wallPushInfo = { boxes: pushedBoxes, blocked: false };
    return true;
  }
  function moveWall(w, d, B = M, loose = false) {   // loose: sienu biezumus salīdzina kā kopu (telpas platības maiņā siena var iegūt lūzumu)   // B: modelis, no kura sāk (vairākas pārbīdes pēc kārtas)
    wallPushInfo = null;
    d = +(+d).toFixed(1); if (!d) return null;
    if (w.free != null) {
      const N = clone(B), f = N.freeWalls && N.freeWalls[w.free]; if (!f) return null;
      const X = w.axis === "x", k = X ? 0 : 1, lo = f[k], hi = f[k] + f[X ? 2 : 3], s0 = f[X ? 1 : 0], s1 = s0 + f[X ? 3 : 2];
      const o = X ? "v" : "h", pk = X ? "x" : "y", ak = X ? "y" : "x", mid = (lo + hi) / 2;
      f[k] = +(f[k] + d).toFixed(1);
      (N.doors || []).forEach(dr => {   // durvis šajā sienā pārbīdās līdzi sienai
        if (dr.o !== o) return;
        const dc = dr[pk] + (+dr.th || (hi - lo)) / 2, a0 = dr[ak], a1 = a0 + (dr.w || 0);
        if ((Math.abs(dr[pk] - lo) <= 5 || Math.abs(dc - mid) <= 25) && Math.min(a1, s1) - Math.max(a0, s0) > 10) dr[pk] = +(dr[pk] + d).toFixed(1);
      });
      (N.windows || []).forEach(wn => {   // logi šajā sienā pārbīdās līdzi sienai
        if (wn.o !== o) return;
        const wc = wn[pk] + (+wn.th || T) / 2, a0 = wn[ak], a1 = a0 + (wn.len || 0);
        if ((Math.abs(wn[pk] - lo) <= 5 || Math.abs(wc - mid) <= 25) && Math.min(a1, s1) - Math.max(a0, s0) > 10) wn[pk] = +(wn[pk] + d).toFixed(1);
      });
      if (f[5] === "i") {   /* [MM] zonas, kas pieskaras starpsienai, seko tai (m² pārrēķinās); garākas blakus telpas sadalās sienas galos */
        const cut = splitAtSpan(N, { axis: w.axis, lo, hi }, { v0: s0, v1: s1 });
        for (const rm of N.rooms || []) for (const q of rm.r || []) {
          const u0 = q[X ? 1 : 0], u1 = u0 + q[X ? 3 : 2]; if (Math.min(u1, s1) - Math.max(u0, s0) < 50) continue;
          const wi = X ? 2 : 3;
          if (Math.abs(q[k] + q[wi] - lo) < 1.5) q[wi] = +(q[wi] + d).toFixed(1);
          else if (Math.abs(q[k] - hi) < 1.5) { q[k] = +(q[k] + d).toFixed(1); q[wi] = +(q[wi] - d).toFixed(1); }
          else continue;
          if (q[wi] < MINR) return null;
        }
        if (cut.length) mergeRects(cut);
        if (roomsTooNarrow(N, B)) return null;
      }
      if (!pushFurnByWall(N, B, X, lo, hi, s0, s1, d, w.free)) return null;
      for (let gi = 0; gi < (N.freeWalls || []).length; gi++) {   // perpendikulārās starpsienas, kuru gals atduras pret šo sienu, seko līdzi
        if (gi === w.free) continue;
        const g = N.freeWalls[gi]; if (!g || g[4] === f[4]) continue;
        const sk = X ? 2 : 3, ak2 = X ? 1 : 0, ask2 = X ? 3 : 2;
        const ga = g[k], gb = ga + g[sk], gc = g[ak2], gd = gc + g[ask2];
        if (gd < s0 - 5 || gc > s1 + 5) continue;
        if (gb >= lo - 5 && gb <= hi + 5 && ga < lo - 5) { if (g[sk] + d < 50) return null; g[sk] = +(g[sk] + d).toFixed(1); }
        else if (ga >= lo - 5 && ga <= hi + 5 && gb > hi + 5) { if (g[sk] - d < 50) return null; g[k] = +(g[k] + d).toFixed(1); g[sk] = +(g[sk] - d).toFixed(1); }
      }
      stamps(B, N);
      return N;
    }   // brīva siena: pārbīda pati, durvis/logi un mēbeles seko līdzi
    // izsaucēji jau noapaļo; pielipinot citai sienai jāpaliek precīzi
    const N = clone(B), X = w.axis === "x", inW = v => v >= w.lo - 1 && v <= w.hi + 1, origin = w.lo <= 0;
    const f = origin ? (v => (inW(v) ? v : v - d)) : (v => (inW(v) ? v + d : v));
    const span = !w.ext && w.v0 != null && w.v1 != null ? { v0: w.v0, v1: w.v1 } : null;
    const cut = span ? splitAtSpan(N, w, span) : [];   // sienas posms: kaimiņtelpa, kas iet garām posmam, kļūst L formas (tikai posma daļa seko sienai)
    mapModel(N, w.axis, f, span);
    if (cut.length) mergeRects(cut);
    const key = X ? "W" : "D", old = N[key];
    N[key] = +(origin ? old - d : (w.hi >= old - 1 ? old + d : old)).toFixed(1);
    if (w.ext) {   // ārsiena: mājas kontūra (poly), lievenis, terases un brīvie stabi seko sienai (agrāk kontūra tika atmesta un ārtelpas palika vietā)
      // w.world: siena tiek izvilkta (kā ArchiCAD): kontūra seko tikai pašai sienai, bet terases, lievenis un stabi paliek savā vietā pasaulē
      const fo = origin ? (v => (v <= w.hi + 1 ? v : v - d)) : (w.world ? (v => (inW(v) ? v + d : v)) : (v => (v >= w.lo - 1 ? v + d : v))), ai = X ? 0 : 1, mp = P => P.map(q => { const c = q.slice(); c[ai] = +fo(c[ai]).toFixed(1); return c; });
      const fw = w.world ? (origin ? (v => v - d) : (v => v)) : fo, mq = P => P.map(q => { const c = q.slice(); c[ai] = +fw(c[ai]).toFixed(1); return c; });
      if (N.poly) N.poly = mp(N.poly);
      if (N.porch) { const pc = N.porch; if (pc.poly) pc.poly = mq(pc.poly); if (pc.stepPoly) pc.stepPoly = mq(pc.stepPoly); if (pc.posts) pc.posts = mq(pc.posts);
        if (pc.step) { pc.step[ai] = +fw(pc.step[ai]).toFixed(1); pc.step[ai + 2] = +fw(pc.step[ai + 2]).toFixed(1); } }
      (N.terraces || []).forEach(t => { t.poly = mq(t.poly); if (t.posts) t.posts = mq(t.posts); });
      (N.posts || []).forEach(q => { const k2 = X ? "x" : "y"; q[k2] = +fw(q[k2]).toFixed(1); });
    }
    if (!X && N[key] !== old) {   // jumta kore paliek tajā pašā augstumā; piecstūra logs paliek kores asī
      const t = Math.tan(((N.jumts && N.jumts.pitch) || 25) * Math.PI / 180);
      if (N.jumts && N.jumts.eave) N.jumts.eave = Math.round(N.jumts.eave - (N[key] - old) / 2 * t);
      (N.gableWins || []).forEach(g => { if (!g.win && g.u0 < old / 2 && g.u1 > old / 2) { const h = (g.u1 - g.u0) / 2; g.u0 = +(N.D / 2 - h).toFixed(1); g.u1 = +(N.D / 2 + h).toFixed(1); const lw = (N.loft && N.loft.windows || []).find(q => q.side === g.side && q.shape === "gable" && q.y < old / 2 && q.y + q.len > old / 2); if (lw) { lw.y = g.u0; } } });
    }
    if (N.ievade) { if (X) N.ievade.garums = N.W; else N.ievade.platums = N.D; }
    // par šauru kļūst tikai īsta telpa (< 600 mm); L-veida telpas apakštaisnstūrim pa savienoto (atklāto) malu neprasa 600 mm
    if (roomsTooNarrow(N, B)) return null;
    if (!w.ext && !(loose ? sameBandSet(B, N) : sameBands(B, N))) return null;   // citu sienu biezums nedrīkst mainīties
    stamps(B, N);
    return N;
  }

  // ---- edits (on a copy of the model) ----
  function syncGw(N, gi) {
    const gw = N.gableWins[gi], lw = loftFor(M.gableWins[gi], N);
    if (!lw) return;
    lw.y = gw.u0; lw.len = gw.u1 - gw.u0; lw.sill = gw.z0; if (gw.z1) lw.head = gw.z1;
  }
  function syncLoftWin(N, wi) {
    const lw = N.loft.windows[wi], gw = (N.gableWins || []).find(g => gwMatch(g, M.loft.windows[wi]));
    if (!gw) return;
    gw.u0 = lw.y; gw.u1 = lw.y + lw.len;
  }
  // Ctrl (vai Cmd) + vilkšana: kopija; oriģināls paliek vietā
  // atlasīta grupa (Shift+klikšķis): pārvieto vai (ar Ctrl) nokopē visus kopā; logi un durvis pa savu sienu, mēbeles brīvi
  const GRP = ["furn", "win", "door"];
  function applyGrp(d, dx, dy) {
    const N = clone(M), q = { x: r10(dx), y: r10(dy) }, out = [];
    d.grp.forEach(s => {
      const L = lv(s.lv, N), arr = L[s.k === "furn" ? "furniture" : s.k === "win" ? "windows" : "doors"];
      let o = arr[s.i], idx = s.i;
      if (d.copy) { o = clone(o); arr.push(o); idx = arr.length - 1; }
      if (s.k === "furn") shiftF(o, q.x, q.y);
      else { const ax = o.o === "h" ? "x" : "y", len = s.k === "win" ? o.len : o.w, lim = o.o === "h" ? M.W : M.D; o[ax] = +Math.max(T, Math.min(lim - T - len, o[ax] + (o.o === "h" ? q.x : q.y))).toFixed(1); }
      out.push({ k: s.k, i: idx, lv: s.lv });
    });
    d.ghost = out; d.fdx = q.x; d.fdy = q.y; return N;
  }
  function pasteGrp(list) {   // Ctrl+V: iekopē nokopētos elementus ar nobīdi
    const N = clone(M), out = [];
    list.forEach(c => {
      const L = lv(c.lv, N), arr = L[c.k === "furn" ? "furniture" : c.k === "win" ? "windows" : "doors"], o = clone(c.o);
      if (c.k === "furn") shiftF(o, 200, 200);
      else { const ax = o.o === "h" ? "x" : "y", len = c.k === "win" ? o.len : o.w, lim = o.o === "h" ? M.W : M.D; o[ax] = +Math.max(T, Math.min(lim - T - len, o[ax] + 300)).toFixed(1); }
      arr.push(o); out.push({ k: c.k, i: arr.length - 1, lv: c.lv });
    });
    return { N, sel: Object.assign({}, out[0], { more: out.slice(1) }) };
  }
  function delGrp() {
    const N = clone(M), all = [sel, ...(sel.more || [])];
    if (all.some(s => s.k === "post")) all.filter(s => s.k === "post").map(s => s.i).sort((a, b) => b - a).forEach(i => N.posts.splice(i, 1));
    if (all.some(s => s.k === "rail")) all.filter(s => s.k === "rail").map(s => s.i).sort((a, b) => b - a).forEach(i => N.railings.splice(i, 1));
    ["furn", "win", "door"].forEach(k => {
      const idx = all.filter(s => s.k === k).map(s => s.i).sort((a, b) => b - a), L = lv(sel.lv, N), arr = L[k === "furn" ? "furniture" : k === "win" ? "windows" : "doors"];
      idx.forEach(i => arr.splice(i, 1));
    });
    sel = null; post({ t: "edit", model: N, sel: null });
  }
  // stabu satveršanas punkti kā SketchUp: 4 stūri, 4 malu vidi, centrs
  const gpts = b => { const x = [b[0], (b[0] + b[2]) / 2, b[2]], y = [b[1], (b[1] + b[3]) / 2, b[3]]; return y.flatMap(v => x.map(u => [u, v])); };
  const nearestGrab = (b, p) => gpts(b).reduce((r, q) => (Math.hypot(q[0] - p[0], q[1] - p[1]) < r.d ? { d: Math.hypot(q[0] - p[0], q[1] - p[1]), q } : r), { d: 1e12, q: null }).q;
  // punkti, pie kuriem var pielipt un ko var izmantot par atsauci: mājas un telpu stūri, asu krustpunkti, terases / lievena stūri, citu stabu punkti
  function refPoints(skip) {
    const out = [[0, 0], [M.W, 0], [M.W, M.D], [0, M.D]];
    (M.poly || []).forEach(q => out.push([q[0], q[1]]));
    rects("main").forEach(q => out.push([q[0], q[1]], [q[2], q[1]], [q[2], q[3]], [q[0], q[3]]));
    const ax = (M.axes || {}); (ax.x || []).forEach(a => (ax.y || []).forEach(c => out.push([a[0], c[0]])));
    (M.terraces || []).forEach(t => { if (!t.hidePlan) t.poly.forEach(q => out.push([q[0], q[1]])); });
    ((M.porch && M.porch.poly) || []).forEach(q => out.push([q[0], q[1]]));
    (M.posts || []).forEach((q, i) => { if (i !== skip) gpts([q.x, q.y, q.x + q.w, q.y + q.d]).forEach(g => out.push(g)); });
    return out;
  }
  // mērķa punkta pielipšana: vispirms punkti (abas ass reizē), tad atsevišķi x un y (palīglīnijas, malas, atsauces)
  function snapTarget(d, tx, ty, lock, skip) {
    const m = d.h.bl.g.getScreenCTM(), thr = m && m.a ? 12 / Math.abs(m.a) : 120, refs = d.refs || [], res = { x: null, y: null, pt: null };
    const P = refPoints(skip).concat(refs);
    if (!lock) { let bd = thr; P.forEach(q => { const e = Math.hypot(q[0] - tx, q[1] - ty); if (e < bd) { bd = e; res.pt = q; } }); if (res.pt) { res.x = res.pt[0]; res.y = res.pt[1]; return res; } }
    const best = (axis, v) => { let b = null, bd = thr; snapPts("main", axis).concat(refs.map(q => q[axis === "x" ? 0 : 1]), P.map(q => q[axis === "x" ? 0 : 1])).forEach(c => { if (Math.abs(c - v) < bd) { bd = Math.abs(c - v); b = c; } }); return b; };
    if (lock !== "y") res.x = best("x", tx); if (lock !== "x") res.y = best("y", ty);
    if (lock === "x") res.y = null; if (lock === "y") res.x = null;
    return res;
  }
  function applyC(d, dx, dy) {
    if (d.grp && d.zone === "move") return applyGrp(d, dx, dy);
    if (d.copy && d.zone === "move" && d.h.it.k === "decor") {   // [TRE] fasādes elementa kopēšana (Ctrl+vilkt)
      if (!d.it0) d.it0 = d.h.it;
      const ni = M.decor.length; M.decor.push(clone(M.decor[d.it0.i])); let N;
      d.h = Object.assign({}, d.h, { it: Object.assign({}, d.it0, { i: ni }) });
      try { N = apply(d, dx, dy); } finally { M.decor.pop(); }
      d.cpI = ni; return N;
    }
    if (!d.copy || d.zone !== "move") return apply(d, dx, dy);
    if (!d.it0) { d.it0 = d.h.it; d.b0 = d.boxes; }
    const it = d.it0, key = it.k === "furn" ? "furniture" : it.k === "win" ? "windows" : it.k === "post" ? "posts" : "doors", L = it.k === "post" ? M : lv(it.lv), arr = L[key];
    const ni = arr.length; arr.push(clone(arr[it.i]));
    d.h = Object.assign({}, d.h, { it: Object.assign({}, it, { i: ni }) });
    if (d.b0) { d.boxes = Object.assign({}, d.b0, { [ni]: d.b0[it.i] }); delete d.boxes[it.i]; }
    let N; try { N = apply(d, dx, dy); } finally { arr.pop(); }
    d.cpI = ni; return N;
  }
  // palīglīnijas ir lapas koordinātās (mm uz papīra), elementi bloka (plāna) koordinātās: pārrēķina uz bloka g vietējām koordinātēm
  function guidesLocal(g, axis) {
    const b = g && tr(g); if (!b || !b.k) return [];
    return GUIDES().filter(q => (q.o === "v" && axis === "x") || (q.o === "h" && axis === "y")).map(q => (q.at - (axis === "x" ? b.tx : b.ty)) / b.k);
  }
  // palīglīnijas pievilkšana vilkšanas laikā: vals = elementa malas/centrs attiecīgajā ass virzienā; atgriež labojumu mm vai null
  function gSnap(d, axis, vals) {
    const m = d.h.bl.g.getScreenCTM(), thr = m && m.a ? 6 / Math.abs(m.a) : 40;
    let best = null;
    guidesLocal(d.h.bl.g, axis).forEach(at => { vals.forEach(v => { const df = at - v; if (Math.abs(df) <= thr && (best == null || Math.abs(df) < Math.abs(best.df))) best = { df, at }; }); });
    return best;
  }
  // visas pārējās iekšējās sienas vienā virzienā: [lo, hi] (lai pārbīdot siena nostātos vienā taisnē ar citu)
  function wallBands(axis, skip) {
    const R = roomRects(M), out = [], seen = new Set();
    for (const a of R) for (const b of R) {
      const A = a.b, B = b.b, X = axis === "x", g0 = X ? A[2] : A[3], g1 = X ? B[0] : B[1];
      if (g1 - g0 < 100 || g1 - g0 > 300) continue;
      const ov = X ? Math.min(A[3], B[3]) - Math.max(A[1], B[1]) : Math.min(A[2], B[2]) - Math.max(A[0], B[0]); if (ov < 50) continue;
      if (Math.abs(g0 - skip.lo) < 1) continue;
      const k = Math.round(g0) + "|" + Math.round(g1); if (seen.has(k)) continue; seen.add(k); out.push([g0, g1]);
    }
    return out;
  }
  function apply(d, dx, dy) {
    const it = d.h.it, z = d.zone;
    if (z === "wx" || z === "wy") {
      if (d.tbuf) { const w0 = it.w, v0 = parseFloat(d.tbuf) || 0; d.wd = v0; return v0 ? moveWall(w0.ext ? Object.assign({}, w0, { world: true }) : w0, v0) : null; }
      { const w0 = it.w;   // ārsienu velkot uz āru, tiek izvilkts tikai šīs sienas posms (sabiezinājums, model.wallPad); māja un telpas nemainās. Shift = pārbīda visu sienu kā agrāk
        if (w0.ext && w0.free == null && !d.shift) {
          const X0 = z === "wx", mv = X0 ? dx : dy, out = r10(w0.lo <= 0 ? -mv : mv);
          if (out >= 10) { const side = X0 ? (w0.lo <= 0 ? "west" : "east") : (w0.lo <= 0 ? "north" : "south"), along = X0 ? d.h.p[1] : d.h.p[0], S0 = X0 ? M.D : M.W;
            let a = Math.max(0, along - 1000), b = Math.min(S0, along + 1000);
            const rr = rects("main").filter(r => (X0 ? (side === "west" ? Math.abs(r[0] - w0.hi) < 400 : Math.abs(r[2] - w0.lo) < 400) && along >= r[1] && along <= r[3] : (side === "north" ? Math.abs(r[1] - w0.hi) < 400 : Math.abs(r[3] - w0.lo) < 400) && along >= r[0] && along <= r[2]));   // telpa pie šīs sienas: posms = telpas garums
            if (rr.length) { const r = rr[0]; a = Math.max(0, X0 ? r[1] : r[0]); b = Math.min(S0, X0 ? r[3] : r[2]); }
            const N = clone(M); N.wallPad = (N.wallPad || []).filter(q => !(q.side === side && Math.abs(q.a - a) < 50 && Math.abs(q.b - b) < 50)).concat([{ side, a: Math.round(a), b: Math.round(b), t: out }]);
            const sg = side === "west" || side === "north" ? -1 : 1, o0 = side === "west" ? w0.lo : side === "east" ? w0.hi : side === "north" ? w0.lo : w0.hi;
            d.pad = { b: X0 ? [Math.min(o0, o0 + sg * out), a, Math.max(o0, o0 + sg * out), b] : [a, Math.min(o0, o0 + sg * out), b, Math.max(o0, o0 + sg * out)], t: out, a, e: b }; d.wd = null; d.snapLine = null; return N; } d.pad = null; } }
      let q = r10(z === "wx" ? dx : dy); const w = it.w, ax = z === "wx" ? "x" : "y", sn = gSnap(d, ax, [w.lo + q, w.hi + q, (w.lo + w.hi) / 2 + q]);
      let al = null;   // pievilkšana citai sienai: abas vienā taisnē
      if (!w.ext && d.shift) wallBands(w.axis, w).forEach(([l2, h2]) => [[l2 - w.lo], [h2 - w.hi], [(l2 + h2) / 2 - (w.lo + w.hi) / 2]].forEach(([df]) => { const t = (() => { const m = d.h.bl.g.getScreenCTM(); return m && m.a ? 12 / Math.abs(m.a) : 80; })(); const e = df - q; if (Math.abs(e) <= t && (!al || Math.abs(e) < Math.abs(al.e))) al = { e, at: (l2 + h2) / 2 }; }));
      if (al && (!sn || Math.abs(al.e) <= Math.abs(sn.df))) { q = +(q + al.e).toFixed(1); d.wd = q; d.snapLine = [ax === "x" ? "y" : "x", al.at]; return moveWall(w, q); }
      if (sn) q = +(q + sn.df).toFixed(1);
      d.wd = q; d.snapLine = sn ? [ax === "x" ? "y" : "x", sn.at] : null;
      const wArg = w.ext ? Object.assign({}, w, { world: true }) : w;
      d.clamped = false; d.clampWhy = null;
      let res = moveWall(wArg, q);
      if (!res && q) {
        const why = wallPushInfo && wallPushInfo.blocked ? "furn" : "room";
        let lo = 0, hi = Math.abs(q), best = null, bestD = 0, bestPush = null;
        const sg = Math.sign(q);
        for (let i = 0; i < 16; i++) {
          const mid = +((lo + hi) / 2).toFixed(1);
          if (!mid) { lo = mid; continue; }
          const cand = moveWall(wArg, sg * mid);
          if (cand) { best = cand; bestD = sg * mid; bestPush = wallPushInfo; lo = mid; }
          else hi = mid;
        }
        if (best) { d.wd = bestD; d.clamped = true; d.clampWhy = why; wallPushInfo = bestPush; res = best; }
      }
      return res;
    }
    const N = clone(M);
    if (d.h.bl.type === "plan") {
      const L = lv(it.lv, N);
      if (it.k === "d2") {   // 2D zīmējums: pārvieto visu; Shift = tikai pa vienu asi
        const D = N.draw2d[it.i]; let ddx = r10(dx), ddy = r10(dy); if (d.shift) { if (Math.abs(dx) >= Math.abs(dy)) ddy = 0; else ddx = 0; }
        if (D.c) D.c = [+(D.c[0] + ddx).toFixed(1), +(D.c[1] + ddy).toFixed(1)];
        if (D.pts) D.pts = D.pts.map(q => [+(q[0] + ddx).toFixed(1), +(q[1] + ddy).toFixed(1)]);
        return N;
      }
      if (it.k === "post") {
        const q = N.posts[it.i], b0 = [q.x, q.y, q.x + q.w, q.y + q.d], gp = d.gp0 || [q.x + q.w / 2, q.y + q.d / 2];
        let ddx = dx, ddy = dy, lock = null;
        if (d.shift) { if (Math.abs(dx) >= Math.abs(dy)) { ddy = 0; lock = "x"; } else { ddx = 0; lock = "y"; } }
        let tx = gp[0] + r10(ddx), ty = gp[1] + r10(ddy), si = null;
        if (!d.nudge) { si = snapTarget(d, gp[0] + ddx, gp[1] + ddy, lock, it.i); if (si.x != null) tx = si.x; if (si.y != null) ty = si.y; }
        d.snapInfo = si;
        const mx = r10(tx - gp[0]) === tx - gp[0] ? tx - gp[0] : +(tx - gp[0]).toFixed(1), my = +(ty - gp[1]).toFixed(1);
        q.x = +(q.x + mx).toFixed(1); q.y = +(q.y + my).toFixed(1); d.fdx = mx; d.fdy = my; return N;
      }
      if (it.k === "porch") return null;   // lievenis ir mājas kontūras daļa: to atlasa, pārdēvē, krāso un dzēš, bet nepārvieto
      if (it.k === "ter") {
        const t = N.terraces[it.i]; let sx = r10(dx), sy = r10(dy);
        if (!d.nudge) {   // visa terase: tuvākā mala pielīp mājas sienām, stabiem, citām terasēm, asīm un palīglīnijām
          const sn = (axis, k, dv) => { const own = t.poly.map(q => q[k]), c = snapPts("main", axis).filter(v => !own.some(o => Math.abs(o - v) < .5)); let best = null;
            [Math.min(...own), Math.max(...own)].forEach(o => c.forEach(v => { const e = v - (o + dv); if (Math.abs(e) < 120 && (best == null || Math.abs(e) < Math.abs(best))) best = e; })); return best == null ? r10(dv) : dv + best; };
          sx = sn("x", 0, dx); sy = sn("y", 1, dy);
        }
        t.poly = t.poly.map(q => [q[0] + sx, q[1] + sy]); if (t.posts) t.posts = t.posts.map(q => [q[0] + sx, q[1] + sy, q[2]]);
        d.fdx = sx; d.fdy = sy; return N;
      }
      if (it.k === "rvert") {   // [MM] margas gals vai stūris: velkot maina garumu; blakus posmi paliek taisni (pa asīm)
        const r = N.railings[Math.floor(it.i / 100)], j = it.i % 100, v = r.pts[j], pv = r.pts[j - 1], nx = r.pts[j + 1], o = [v[0], v[1]];
        const segH = q => q && Math.abs(q[1] - v[1]) < 1, segV = q => q && Math.abs(q[0] - v[0]) < 1;
        const only = (pv ? 1 : 0) + (nx ? 1 : 0) === 1 ? (pv || nx) : null;   // gals: bīdās tikai pa sava posma asi
        let tx = v[0] + dx, ty = v[1] + dy;
        if (only && segH(only)) ty = v[1]; else if (only && segV(only)) tx = v[0]; else if (d.shift) { if (Math.abs(dx) > Math.abs(dy)) ty = v[1]; else tx = v[0]; }
        const ix = +snapWallFirst(it.lv, "x", tx).toFixed(1), iy = +snapWallFirst(it.lv, "y", ty).toFixed(1);
        [pv, nx].forEach(q => { if (!q || q === only) return; if (segH(q)) q[1] = iy; else if (segV(q)) q[0] = ix; });
        v[0] = ix; v[1] = iy; d.fdx = ix - o[0]; d.fdy = iy - o[1]; return N;
      }
      if (it.k === "tvert") {   // stūris: kaimiņu malas paliek paralēlas asīm
        const t = N.terraces[Math.floor(it.i / 100)], n = t.poly.length, j = it.i % 100, v = t.poly[j], pv = t.poly[(j + n - 1) % n], nx = t.poly[(j + 1) % n];
        const hp = Math.abs(pv[1] - v[1]) < 1, vp = Math.abs(pv[0] - v[0]) < 1, hn = Math.abs(nx[1] - v[1]) < 1, vn = Math.abs(nx[0] - v[0]) < 1;
        let tx = v[0] + dx, ty = v[1] + dy; if (d.shift) { if (Math.abs(dx) > Math.abs(dy)) ty = v[1]; else tx = v[0]; }
        const ix = snapWallFirst("main", "x", tx), iy = snapWallFirst("main", "y", ty);
        if (hp) pv[1] = iy; if (vp) pv[0] = ix; if (hn) nx[1] = iy; if (vn) nx[0] = ix;
        v[0] = ix; v[1] = iy; d.fdx = ix - it.b[0] - (it.b[2] - it.b[0]) / 2; d.fdy = 0; return N;
      }
      if (it.k === "tedge") {   // mala pa x vai y asi (pielīp mājas elementiem); slīpu malu bīda brīvi
        const t = N.terraces[Math.floor(it.i / 100)], n = t.poly.length, a = t.poly[it.i % 100], b = t.poly[(it.i % 100 + 1) % n];
        if (Math.abs(a[1] - b[1]) < 1) { const ny = snapWallFirst("main", "y", a[1] + dy); d.fdx = 0; d.fdy = ny - a[1]; a[1] = b[1] = ny; }
        else if (Math.abs(a[0] - b[0]) < 1) { const nx = snapWallFirst("main", "x", a[0] + dx); d.fdx = nx - a[0]; d.fdy = 0; a[0] = b[0] = nx; }
        else { a[0] += r10(dx); a[1] += r10(dy); b[0] += r10(dx); b[1] += r10(dy); d.fdx = r10(dx); d.fdy = r10(dy); }
        return N;
      }
      if (it.k === "chn") {
        N.projekts = N.projekts || {}; const o = N.projekts.chainOff = Object.assign({}, N.projekts.chainOff), sg = it.i === "n" || it.i === "w" ? -1 : 1, dv = it.i === "n" || it.i === "s" ? dy : dx;
        o[it.i] = r10((o[it.i] || 0) + sg * dv); d.fdx = r10(dx); d.fdy = r10(dy); return N;
      }
      if (it.k === "axo") {
        const lf = it.lv === "loft" && N.loft, o = lf ? (N.loft.axOff = axOL(M)) : (N.axOff = Object.assign({}, axO(M))), sg = it.i === "n" || it.i === "w" ? -1 : 1, dv = it.i === "n" || it.i === "s" ? dy : dx;
        o[it.i] = Math.max(400, chainReach(it.i, lf ? "loft" : "main") + 100, r10(o[it.i] + sg * dv)); d.fdx = r10(dx); d.fdy = r10(dy); return N;   // [MM] ass pievelkama līdz mēru ķēdei, bet ne tai virsū
      }
      if (it.k === "stamp") {
        const L2 = lv(it.lv, N), s1 = (L2.stampAt = L2.stampAt || {})[it.i], s0 = s1 && s1[0] >= it.b[0] - 300 && s1[0] <= it.b[2] + 300 && s1[1] >= it.b[1] - 300 && s1[1] <= it.b[3] + 300 ? s1 : null;   // novecojusi (nerādīta) terases zīmes pozīcija netiek ņemta
        const c = s0 || [(it.b[0] + it.b[2]) / 2, (it.b[1] + it.b[3]) / 2];
        L2.stampAt[it.i] = [+(c[0] + r10(dx)).toFixed(1), +(c[1] + r10(dy)).toFixed(1)];
        d.fdx = r10(dx); d.fdy = r10(dy);
        return N;
      }
      if (it.k === "idim") {
        const arr = idimsOwn(it.lv, N), dm = arr[it.i], sn = snapAt(it.lv, dm[0], dm[1] + (dm[0] === "x" ? dy : dx), it);
        dm[1] = +sn.v.toFixed(1); d.snapLine = sn.hit ? [dm[0], dm[1]] : null; return N;
      }
      if (it.k === "dim") {
        const dm = L.userDims[it.i], X = dm[0] === "x", par = X ? dx : dy, per = X ? dy : dx;
        if (z === "move") { const sn = snapAt(it.lv, dm[0], dm[1] + per, it); dm[1] = +sn.v.toFixed(1); d.snapLine = sn.hit ? [dm[0], dm[1]] : null; }
        else if (z === "l" || z === "t") dm[2] = Math.min(snapAx(it.lv, dm[0], dm[2] + par), dm[3] - 100);
        else dm[3] = Math.max(snapAx(it.lv, dm[0], dm[3] + par), dm[2] + 100);
        return N;
      }
      if (it.k === "furn") {
        const grp = [it.i, ...contained(d.boxes, it.i, lv(it.lv).furniture)];
        if (z !== "move") {
          const r = resizeFurn(N, it.lv, it.i, it.b, z, z === "l" || z === "r" ? dx : dy);
          if (!r) return null; d.nb = r.nb; return r.N;
        }
        if (d.nudge) {   // bultiņas: tieši pa 10 / 100 mm, bez pielipšanas un atgrūšanas, tikai paliek telpā
          const [nx, ny] = fit(it.lv, it.b, dx, dy, true);
          grp.forEach(j => shiftF(L.furniture[j], nx, ny)); d.fdx = nx; d.fdy = ny; return N;
        }
        const ws = wallSnap(N, it.lv, it, d, dx, dy, grp);
        if (ws) { d.nb = ws.nb; d.back = ws.side; return N; }
        d.nb = null; d.back = null;
        let [fx, fy, rm] = fit(it.lv, it.b, r10(dx), r10(dy));
        [fx, fy] = collide(it.lv, it.b, fx, fy, d.boxes, grp, rm);
        {   // pielīp palīglīnijām (malas vai centrs)
          const b0 = it.b, sx = gSnap(d, "x", [b0[0] + fx, b0[2] + fx, (b0[0] + b0[2]) / 2 + fx]), sy = gSnap(d, "y", [b0[1] + fy, b0[3] + fy, (b0[1] + b0[3]) / 2 + fy]);
          if (sx || sy) { let [gx, gy] = fit(it.lv, it.b, fx + (sx ? sx.df : 0), fy + (sy ? sy.df : 0)); [gx, gy] = collide(it.lv, it.b, gx, gy, d.boxes, grp, rm); fx = gx; fy = gy; }
        }
        grp.forEach(j => shiftF(L.furniture[j], fx, fy));
        d.fdx = fx; d.fdy = fy;
        return N;
      }
      const o = it.k === "win" ? L.windows[it.i] : L.doors[it.i], lk = it.k === "win" ? "len" : "w", len = o[lk];
      const key = o.o === "h" ? "x" : "y", lim = o.o === "h" ? M.W : M.D, dd = o.o === "h" ? dx : dy, q = r10(dd), mn = it.k === "win" ? 300 : 600;
      const loftWinSnap = (vals, rad) => {   // mansarda logu pielipšana 1. stāva logu malām un vidum (Ghost režīmā vai mansardā)
        if (it.k !== "win" || it.lv !== "loft" || d.alt || d.nudge) return null;
        const sd = wSide(M, o), tg = [];
        (M.windows || []).forEach(w => { if (w.o !== o.o || wSide(M, w) !== sd) return; const a0 = o.o === "h" ? w.x : w.y; tg.push(a0, a0 + w.len, a0 + w.len / 2); });
        let best = null;
        vals.forEach(v => tg.forEach(t => { const df = t - v; if (Math.abs(df) <= rad && (!best || Math.abs(df) < Math.abs(best.df))) best = { df, t }; }));
        return best;
      };
      d.snapLine = null; d.karSnap = null;
      if (z === "l" || z === "t") {
        let a = Math.max(T, Math.min(o[key] + len - mn, o[key] + q));
        const ls = loftWinSnap([a], Math.min(100, pxmm(it.lv, 8, 100)));
        if (ls) { a = Math.max(T, Math.min(o[key] + len - mn, +(a + ls.df).toFixed(1))); d.snapLine = [o.o === "h" ? "y" : "x", ls.t]; }
        o[lk] = +(o[key] + len - a).toFixed(1); o[key] = a;
      } else if (z === "r" || z === "b") {
        let nl = Math.max(mn, Math.min(lim - T - o[key], len + q));
        const ls = loftWinSnap([o[key] + nl], Math.min(100, pxmm(it.lv, 8, 100)));
        if (ls) { nl = Math.max(mn, Math.min(lim - T - o[key], +(nl + ls.df).toFixed(1))); d.snapLine = [o.o === "h" ? "y" : "x", ls.t]; }
        o[lk] = nl;
      } else {
        const DR = it.k === "door", th0 = DR ? (+o.th || T) : T, H0 = o.o === "h", cw = H0 ? [o.x + len / 2, o.y + th0 / 2] : [o.x + th0 / 2, o.y + len / 2], wOn = DR ? wallAt(it.lv, cw) : null;
        if (it.lv !== "loft" && (DR ? !!(wOn && wOn.ext && wOn.free == null) : !(o.parts && o.parts.length))) {   // [WM] logs / ārdurvis pāriet uz citu ārsienu (vertikāla ↔ horizontāla), ja pele aiziet līdz tai (kā ArchiCAD)
          const H = H0, c0 = cw, pp = [c0[0] + dx, c0[1] + dy];
          if ((H ? Math.abs(dy) : Math.abs(dx)) > 400) {
            const w2 = wallAt(it.lv, pp);
            if (w2 && w2.ext && w2.free == null && (w2.axis !== (H ? "y" : "x") || Math.abs(Math.max(0, w2.lo) - (H ? o.y : o.x)) > 1)) {
              const V2 = w2.axis === "x", lim2 = V2 ? M.D : M.W, a = Math.max(T, Math.min(lim2 - T - len, r10((V2 ? pp[1] : pp[0]) - len / 2))), sd = sideOfWall(w2);
              if (DR) {   // ārdurvis: biezums pēc jaunās sienas, vēršanās uz iekšu kā jaunām ārdurvīm
                o.o = V2 ? "v" : "h"; if (V2) { o.x = +Math.max(0, w2.lo).toFixed(1); o.y = a; } else { o.y = +Math.max(0, w2.lo).toFixed(1); o.x = a; }
                o.th = +(w2.hi - Math.max(0, w2.lo)).toFixed(1); o.side = sd === "south" || sd === "east" ? 1 : -1; d.snapLine = null; return N;
              }
              if (V2) { o.o = "v"; o.x = +Math.max(0, w2.lo).toFixed(1); o.y = a; o.out = sd === "west" ? -1 : 1; }
              else { o.o = "h"; o.y = +Math.max(0, w2.lo).toFixed(1); o.x = a; delete o.out; }
              o.side = sd; d.snapLine = null;
              return N;
            }
          }
        }
        let v = o[key] + q; v = Math.max(T, Math.min(lim - T - len, v));
        if (karGhost && it.lv === "main" && !d.alt && !d.nudge) {   // Karkasa Ghost: durvju / loga aila pielīp pie kastes vai statņa
          const ks = karSnapOpening(o, v, len, lim, it.k === "win" ? T : o.th);
          if (ks) { v = ks.v; d.snapLine = [o.o === "h" ? "y" : "x", ks.lineAt]; d.karSnap = ks.lbl; }
        }
        const ls = loftWinSnap([v, v + len, v + len / 2], Math.min(100, pxmm(it.lv, 8, 100)));
        if (ls) { v = Math.max(T, Math.min(lim - T - len, +(v + ls.df).toFixed(1))); d.snapLine = [o.o === "h" ? "y" : "x", ls.t]; }
        if (!d.karSnap && !d.snapLine && !d.alt && !d.shift && !d.nudge) {   // logs / durvis pielīp telpas sienas vidum (ar Alt vai Shift neliek)
          const c = v + len / 2, cs = wallCenters(it.lv, o, it.k === "win" ? T : o.th), best = cs.sort((a, b2) => Math.abs(a - c) - Math.abs(b2 - c))[0];
          if (best != null && Math.abs(best - c) < Math.min(60, pxmm(it.lv, 7, 60))) { v = Math.max(T, Math.min(lim - T - len, +(best - len / 2).toFixed(1))); d.snapLine = [o.o === "h" ? "y" : "x", best]; }   // pielipšana tikai tuvu (≈7 px, max 60 mm), nevis 220 mm
        }
        const gs = gSnap(d, key, [v, v + len, v + len / 2]);
        if (gs) v = Math.max(T, Math.min(lim - T - len, +(v + gs.df).toFixed(1)));
        o[key] = v;
      }
      if (o.parts && o.parts.length === 2) o.parts[1].len = Math.max(200, o.len - o.parts[0].len);
      if (it.k === "win" && it.lv === "loft") syncLoftWin(N, it.i);
      return N;
    }
    if (it.k === "gut") {   // notekcauruli (2 burti: ne/nw/se/sw) var pārbīdīt gar fasādi; pati noteka paliek
      if (String(it.i).length !== 2) return null;
      const u0 = (it.b[0] + it.b[2]) / 2, nu = Math.round(Math.max(150, u0 + dx) / 10) * 10;
      N.projekts = N.projekts || {}; (N.projekts.notekas_u = N.projekts.notekas_u || {})[it.i] = nu; return N;
    }
    const s = d.h.bl.side, du = dx, dz = -dy;
    if (it.k === "decor") {   // [TRE] fasādes elements: pārvieto vai maina izmēru; malas pielīp pie logiem, fasādes malām, ±0, dzegas un citiem elementiem
      const D = N.decor[it.i], b = it.b; let u0 = b[0], u1 = b[2], zt = -b[1], zb = -b[3];
      const alt = !!d.alt, rad = alt ? 0 : decRad(d.h.bl), R = v => alt ? Math.round(v) : r10(v);   // Alt: bez pielipšanas, solis 1 mm
      const sn = (vals, tg, dl) => { if (!rad) return null; let bd = null; vals.forEach(v => tg.forEach(t => { const e = t - (v + dl); if (Math.abs(e) <= rad && (bd == null || Math.abs(e) < Math.abs(bd))) bd = e; })); return bd; };
      const P = decSnapPts(s, it.i), mv = z === "move", du2 = R(du), dz2 = R(dz);
      if (mv || z === "l") { const e = sn(mv ? [u0, u1] : [u0], P.us, du2); u0 += du2 + (e || 0); if (mv) u1 += du2 + (e || 0); }
      if (z === "r") { const e = sn([u1], P.us, du2); u1 += du2 + (e || 0); }
      if (mv || z === "t") { const e = sn(mv ? [zt, zb] : [zt], P.zs, dz2); zt += dz2 + (e || 0); if (mv) zb += dz2 + (e || 0); }
      if (z === "b") { const e = sn([zb], P.zs, dz2); zb += dz2 + (e || 0); }
      if (!mv) { if (u1 - u0 < 50) { if (z === "l") u0 = u1 - 50; else u1 = u0 + 50; } if (zt - zb < 50) { if (z === "t") zt = zb + 50; else zb = zt - 50; } }
      if (zb < 0) { zt -= zb; zb = 0; }
      const ou = b[2] - b[0] || 1, oz = (-b[1]) - (-b[3]) || 1, fu = (u1 - u0) / ou, fz = (zt - zb) / oz;
      D.pts = D.pts.map(q => { const uu = mapU(s, q[0]), nu = u0 + (uu - b[0]) * fu, nz = zb + (q[1] - (-b[3])) * fz; return [R(mapU(s, nu)), Math.max(0, R(nz))]; });
      d.decInfo = { u0, u1, zb, zt }; return N;
    }
    if (it.k === "door") { const o = N.doors[it.i], kk = o.o === "h" ? "x" : "y", Lm = o.o === "h" ? M.W : M.D; o[kk] = Math.max(T, Math.min(Lm - T - o.w, o[kk] + sgn(s) * r10(du))); return N; }   // durvis gar savu fasādi (arī gala fasādēs)
    if (it.k === "post") {   // stabs fasādē: pārvieto gar fasādi, sānu malas maina platumu, augšmala augstumu (virs pārkares: nogriežas pie tās)
      const q = N.posts[it.i], Hs = s === "north" || s === "south", ak = Hs ? "x" : "y", lk = Hs ? "w" : "d"; let u0 = it.b[0], u1 = it.b[2];
      const alt = !!d.alt, rad = alt || d.nudge ? 0 : decRad(d.h.bl), R = v => (alt ? Math.round(v) : r10(v)), P = decSnapPts(s, -1), tg = P.us.slice();
      (M.posts || []).forEach((o, j) => { if (j === it.i) return; const a = Hs ? o.x : o.y, l = Hs ? o.w : o.d; tg.push(mapU(s, a), mapU(s, a + l)); });
      const sn = vals => { let bd = null; if (rad) vals.forEach(v => tg.forEach(t => { const e = t - v; if (Math.abs(e) <= rad && (bd == null || Math.abs(e) < Math.abs(bd))) bd = e; })); return bd || 0; };
      d.postCut = false; d.snapU = null;
      if (z === "t") {
        const lim = Math.max(postClip(s, u0), postClip(s, u1)); let h = Math.max(200, R(-it.b[1] + dz));
        if (!alt && Math.abs(h - lim) < Math.max(60, rad)) h = lim;
        if (h >= lim) { q.h = 99999; d.postCut = true; } else q.h = Math.round(h);
        return N;
      }
      if (z === "move") { const e = sn([u0 + R(du), u1 + R(du), (u0 + u1) / 2 + R(du)]); u0 += R(du) + e; u1 += R(du) + e; if (e) d.snapU = 1; }
      else if (z === "l") { u0 = Math.min(u0 + R(du), u1 - 40); u0 += sn([u0]); u0 = Math.min(u0, u1 - 40); }
      else if (z === "r") { u1 = Math.max(u1 + R(du), u0 + 40); u1 += sn([u1]); u1 = Math.max(u1, u0 + 40); }
      const a0 = Math.min(mapU(s, u0), mapU(s, u1)), a1 = Math.max(mapU(s, u0), mapU(s, u1));
      q[ak] = +a0.toFixed(1); q[lk] = +(a1 - a0).toFixed(1); return N;
    }
    const isG = it.k === "gw", o = isG ? N.gableWins[it.i] : lv(it.lv, N).windows[it.i];
    let [u0, u1] = [it.b[0], it.b[2]];
    const q = r10(du);   // solis 10 mm; nekustinātā mala paliek, kur bija
    if (z === "move") { u0 += q; u1 += q; } else if (z === "l") u0 = Math.min(u0 + q, u1 - 300); else if (z === "r") u1 = Math.max(u1 + q, u0 + 300);
    const sp = span(s);
    if (u0 < T) { u1 += T - u0; u0 = T; } if (u1 > sp - T) { u0 -= u1 - (sp - T); u1 = sp - T; }
    d.gwMid = false;
    if (isG) {
      if (z === "b" || z === "move") o.z0 = Math.max(0, o.z0 + (d.alt ? Math.round(dz) : r10(dz)));
      if (!o.win && !o.z1 && !d.alt && (z === "b" || z === "move")) {   // [TRE] slīpais logs pielīp citu slīpo logu apakšas un augšas līmenim (ar Alt – bez snapa)
        const m1 = d.h.bl.g.getScreenCTM(), rz = m1 && m1.a ? Math.min(150, 7 / Math.abs(m1.a)) : 60;
        const tgz = [];
        (M.gableWins || []).forEach((w, j) => { if (j === it.i || w.side !== s || w.win) return; tgz.push(w.z0, gwHeights(M, w).zTop); });
        let best = null;
        tgz.forEach(t => { const e2 = t - o.z0; if (Math.abs(e2) <= rz && (best == null || Math.abs(e2) < Math.abs(best))) best = e2; });
        d.gzSnap = null; if (best != null) { o.z0 = Math.max(0, Math.round(o.z0 + best)); d.gzSnap = o.z0; }
      }
      if (!o.win && !o.z1 && z === "t") {   // [MM] slīpā loga augšmala: pēc jumta → atkāpe no jumta apakšas mainās (forma paliek), ar roku → augstums
        if (o.h != null) o.h = Math.max(50, Math.round(+o.h + r10(dz)));
        else { const g0 = o.gap != null ? +o.gap : 245; o.gap = Math.max(0, Math.min(1500, Math.round(g0 - r10(dz)))); }
      }
      d.gwWarn = o.z0 < GWB;   // [TRE] zem mansarda paneļa augšas: brīdinājums, bet vilkt var tālāk
      if (o.z1 && (z === "t" || z === "move")) o.z1 = o.z1 + r10(dz);
      if (o.z1 && o.z1 < o.z0 + 300) o.z1 = o.z0 + 300;
      if (!o.win && !d.alt) {   // [TRE] slīpais logs pielīp apakšējo logu malām un vidum
        const tg = [];
        (M.windows || []).forEach(w => { if (wSide(M, w) !== s) return; const a = w.o === "h" ? w.x : w.y, q0 = Math.min(mapU(s, a), mapU(s, a + w.len)), q1 = Math.max(mapU(s, a), mapU(s, a + w.len)); tg.push(q0, q1, (q0 + q1) / 2); });
        const m0 = d.h.bl.g.getScreenCTM(), rr = m0 && m0.a ? Math.min(150, 6 / Math.abs(m0.a)) : 60, W0 = u1 - u0, cs = [];
        const pick = (vals, fn) => { let bd = null; vals.forEach(v => tg.forEach(t => { const e2 = t - v; if (Math.abs(e2) <= rr && (bd == null || Math.abs(e2) < Math.abs(bd))) bd = e2; })); return bd; };
        if (z === "l") { const e2 = pick([u0]); if (e2 != null) u0 += e2; }
        else if (z === "r") { const e2 = pick([u1]); if (e2 != null) u1 += e2; }
        else if (z === "move") { const e2 = pick([u0, u1, (u0 + u1) / 2]); if (e2 != null) { u0 += e2; u1 += e2; } }
        void W0; void cs;
      }
      if (!o.win) {
        // slīpais logs paliek gala trijstūrī (stūros var kļūt trijstūrains, ārā neiziet) un pielīp kores vidus līnijai
        const ev = (M.jumts && M.jumts.eave) || 2600, tn = Math.tan(((M.jumts && M.jumts.pitch) || 30) * Math.PI / 180), um = Math.max(T, (o.z0 + 200 - ev) / tn);
        if (um >= sp / 2 - 150) { o.z0 = Math.round(ev - 200 + (sp / 2 - 150) * tn); }
        const lo = Math.max(T, (o.z0 + 200 - ev) / tn), hi = sp - lo, mid = sp / 2, SN = 150;
        if (z === "move") { const w = Math.min(u1 - u0, hi - lo); let c = (u0 + u1) / 2; if (Math.abs(c - mid) < SN) c = mid; c = Math.max(lo + w / 2, Math.min(hi - w / 2, c)); u0 = c - w / 2; u1 = c + w / 2; }
        else if (z === "l") { u0 = Math.max(lo, u0); if (d.gwSym == null) d.gwSym = Math.abs(it.b[0] + it.b[2] - sp) < 2; if (d.gwSym) u1 = sp - u0; }   // [MM] logs vidū: velkot vienu malu, otra seko simetriski (paliek vidū)
        else if (z === "r") { u1 = Math.min(hi, u1); if (d.gwSym == null) d.gwSym = Math.abs(it.b[0] + it.b[2] - sp) < 2; if (d.gwSym) u0 = sp - u1; }
        else { u0 = Math.max(lo, u0); u1 = Math.min(hi, u1); }
        u0 = +u0.toFixed(1); u1 = +u1.toFixed(1);
        d.gwMid = Math.abs(u0 + u1 - sp) < 1;
      }
      if (!d.alt) {   // [MM] blakus slīpie logi: min. atstarpe = 2 × ailas uzlaide + 2 statņi 45 mm (karkasam vieta); Alt – bez ierobežojuma
        const KI = (M.projekts || {}).karkass_iest || {}, PP = (M.projekts || {}).palodzes_prof || {};
        if (z === "b" || z === "move") {   // [MM] virs 1. stāva loga: augšas uzlaide + 2 × 45 mm horizontāļi + apakšas uzlaide + palodzes profils; zemāk nevar
          const GZ = 2 * (+KI.uzlaide_h || 0) + 90 + (PP.on === false ? 0 : (+PP.h || 30));
          (M.windows || []).forEach(w => { if (wSide(M, w) !== s) return; const a = w.o === "h" ? w.x : w.y, q0 = Math.min(mapU(s, a), mapU(s, a + w.len)), q1 = Math.max(mapU(s, a), mapU(s, a + w.len));
            if (q1 <= u0 || q0 >= u1) return; const mz = (w.head ?? 2100) + GZ; if (o.z0 < mz && o.z0 > (w.sill ?? 0)) { if (o.z1) o.z1 += mz - o.z0; o.z0 = mz; d.gwGap = GZ; } });
        }
        const G = 2 * (+KI.uzlaide_w || 0) + 90, zt = gwHeights(N, o).zTop;
        (M.gableWins || []).forEach((w, j) => { if (j === it.i || w.side !== s || !(w.u1 > w.u0)) return;
          const zt2 = w.z1 || gwHeights(M, w).zTop; if (Math.min(zt, o.z1 || zt) <= w.z0 || zt2 <= o.z0) return;   // augstumā nepārklājas: drīkst tuvāk
          const q0 = Math.min(mapU(s, w.u0), mapU(s, w.u1)), q1 = Math.max(mapU(s, w.u0), mapU(s, w.u1));
          if (u1 + G <= q0 || u0 >= q1 + G) return;
          const left = (u0 + u1) / 2 < (q0 + q1) / 2;
          if (z === "move") { const sh = left ? q0 - G - u1 : q1 + G - u0; u0 += sh; u1 += sh; }
          else if (z === "r" && left) u1 = Math.max(u0 + 300, q0 - G);
          else if (z === "l" && !left) u0 = Math.min(u1 - 300, q1 + G);
          d.gwGap = G; });
        u0 = +u0.toFixed(1); u1 = +u1.toFixed(1);
      }
      const a0 = Math.min(mapU(s, u0), mapU(s, u1)), a1 = Math.max(mapU(s, u0), mapU(s, u1));
      o.u0 = a0; o.u1 = a1;
      syncGw(N, it.i);
    } else {
      if (it.lv === "loft" && !d.alt && !d.nudge) {   // mansarda logs fasādē pielīp 1. stāva logu malām un vidum
        const tg = [];
        (M.windows || []).forEach(w => { if (wSide(M, w) !== s) return; const a = w.o === "h" ? w.x : w.y, q0 = Math.min(mapU(s, a), mapU(s, a + w.len)), q1 = Math.max(mapU(s, a), mapU(s, a + w.len)); tg.push(q0, q1, (q0 + q1) / 2); });
        const m0 = d.h.bl.g.getScreenCTM(), rr = m0 && m0.a ? Math.min(150, 7 / Math.abs(m0.a)) : 60;
        const pick = vals => { let bd = null; vals.forEach(v => tg.forEach(t => { const e2 = t - v; if (Math.abs(e2) <= rr && (bd == null || Math.abs(e2) < Math.abs(bd))) bd = e2; })); return bd; };
        if (z === "l") { const e2 = pick([u0]); if (e2 != null) u0 += e2; }
        else if (z === "r") { const e2 = pick([u1]); if (e2 != null) u1 += e2; }
        else if (z === "move") { const e2 = pick([u0, u1, (u0 + u1) / 2]); if (e2 != null) { u0 += e2; u1 += e2; } }
      }
      const a0 = Math.min(mapU(s, u0), mapU(s, u1)), a1 = Math.max(mapU(s, u0), mapU(s, u1));
      if (o.o === "h") o.x = a0; else o.y = a0; o.len = a1 - a0;
      if (o.parts && o.parts.length === 2) o.parts[1].len = Math.max(200, o.len - o.parts[0].len);
      const sill = o.sill ?? 0, head = o.head ?? 2100;
      if (z === "move" && sill > 0) { o.sill = Math.max(0, sill + r10(dz)); o.head = o.sill + (head - sill); }
      if (z === "t") o.head = Math.max(sill + 300, head + r10(dz));
      if (z === "b") o.sill = Math.max(0, Math.min(head - 300, sill + r10(dz)));
      if (it.lv === "loft") syncLoftWin(N, it.i);
    }
    return N;
  }

  function rotGhost(d) {
    const bl = d.h.bl, k = ek(bl), o = overlay(bl.g), b = d.h.it.b;
    o.querySelectorAll(".gh").forEach(e => e.remove());
    const g = mk(o, "g", { class: "gh" });
    const q = [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]].map(p => rotPt(p, d.c, d.ang));
    mk(g, "polygon", { points: q.map(p => p.join(",")).join(" "), fill: "rgba(217,72,15,.10)", stroke: ACC, "stroke-width": 0.45 / k, "stroke-dasharray": `${1.4 / k} ${0.9 / k}` });
    label(g, d.c[0] + 3 / k, d.c[1] - 3 / k, (d.ang > 0 ? "+" : "") + d.ang + "°", k);
  }
  function shPick(f, pt, alt) {
    const s = shInfo(f); if (!s) return null;
    const p = shToLocal(f, pt), { x, y, w, d } = s, cl = (v, a, b) => Math.max(a, Math.min(b, v));
    const cands = [
      ["n", Math.hypot(p[0] - cl(p[0], x, x + w), p[1] - y)],
      ["e", Math.hypot(p[0] - (x + w), p[1] - cl(p[1], y, y + d))],
      ["s", Math.hypot(p[0] - cl(p[0], x, x + w), p[1] - (y + d))],
      ["w", Math.hypot(p[0] - x, p[1] - cl(p[1], y, y + d))],
    ].sort((a, b) => a[1] - b[1]);
    const wl = cands[0][0], hz = wl === "n" || wl === "s", L = hz ? w : d, inD = hz ? d : w;
    const lim = Math.max(0, Math.floor((L / 2 - 160) / 10) * 10);
    let raw = hz ? p[0] - (x + w / 2) : p[1] - (y + d / 2);
    if (!alt && Math.abs(raw) < 55) raw = 0;
    const pos = Math.max(-lim, Math.min(lim, r10(raw)));
    const ax = wl === "w" ? x : wl === "e" ? x + w : x + w / 2 + pos;
    const ay = wl === "n" ? y : wl === "s" ? y + d : y + d / 2 + pos;
    const nrm = { n: [0, 1], s: [0, -1], w: [1, 0], e: [-1, 0] }[wl], tan = hz ? [1, 0] : [0, 1];
    const sc = Math.max(0.68, Math.min(1, inD / 880)), hr = 94 * sc, hy = Math.max(122 + hr, Math.min(242, inD * 0.275));
    return { wl, pos, ax, ay, nrm, tan, hr, hy, isWallHead: s.o.galva === "siena", s };
  }
  function shGhost(d) {
    const bl = d.h.bl, k = ek(bl), o = overlay(bl.g), f = lv(d.h.it.lv).furniture[d.h.it.i], r = d.sh;
    o.querySelectorAll(".gh").forEach(e => e.remove());
    if (!r) return;
    const g = mk(o, "g", { class: "gh" });
    const p0 = shToWorld(f, [r.ax - r.tan[0] * 125, r.ay - r.tan[1] * 125]);
    const p1 = shToWorld(f, [r.ax + r.tan[0] * 125, r.ay + r.tan[1] * 125]);
    const anc = shToWorld(f, [r.ax, r.ay]);
    const hc = shToWorld(f, [r.ax + r.nrm[0] * (r.isWallHead ? r.hy : 65), r.ay + r.nrm[1] * (r.isWallHead ? r.hy : 65)]);
    mk(g, "line", { x1: p0[0], y1: p0[1], x2: p1[0], y2: p1[1], stroke: "#2266d8", "stroke-width": 2.4 / k, "stroke-linecap": "round" });
    mk(g, "line", { x1: anc[0], y1: anc[1], x2: hc[0], y2: hc[1], stroke: "#2266d8", "stroke-width": 0.5 / k, "stroke-dasharray": `${1.2 / k} ${0.8 / k}` });
    mk(g, "circle", { cx: hc[0], cy: hc[1], r: r.isWallHead ? r.hr : 2.2 / k, fill: "rgba(34,102,216,.16)", stroke: "#2266d8", "stroke-width": 0.55 / k, "stroke-dasharray": `${1.4 / k} ${0.9 / k}` });
    const rotStep = ((Math.round(totDeg(f) / 90) % 4) + 4) % 4;
    const scrSide = DIRS[(DIRS.indexOf(r.wl) + rotStep) % 4];
    const sName = { n: "Augšējā siena", e: "Labā siena", s: "Apakšējā siena", w: "Kreisā siena" }[scrSide];
    label(g, hc[0] + 3 / k, hc[1] - 3 / k, `${sName} · ${r.pos ? (r.pos > 0 ? "+" : "−") + Math.abs(r.pos) + " mm" : "vidū"}`, k);
  }
  function kitPick(f, srcIdx, pt) {
    const lay0 = kitLayout(f); if (!lay0) return null;
    const eff0 = lay0.eff, mod = eff0[srcIdx]; if (!mod || isCabI(mod) || mod === "corner") return null;
    const lp = shToLocal(f, pt);
    let run = null, uTarget = 0, bestD = Infinity;
    for (const r of lay0.runs) {
      if (r.rw < 1) continue;
      const [u, d] = r.toU(lp);
      if (d < bestD) { bestD = d; run = r; uTarget = u; }
    }
    if (!run) return null;
    const mw = KMOD_I[mod] || 600;
    const others = lay0.items.filter(it => it.wing === run.wing && it.isApp && it.idx !== srcIdx).map(it => ({ m: it.m, u0: it.u0, w: KMOD_I[it.m] || it.len }));
    const allW = others.reduce((s, a) => s + a.w, mw);
    const sc = allW > run.rw ? run.rw / allW : 1, mwEff = mw * sc;
    let u0 = r10(uTarget - mwEff / 2);
    // pielīp virsmas galiem un blakus esošajai tehnikai 35 mm attālumā, citādi brīva pozīcija pa 10 mm
    const snaps = [0, run.rw - mwEff];
    others.forEach(a => snaps.push(a.u0 + a.w * sc, a.u0 - mwEff));
    let bSnap = null, bErr = 35;
    for (const s of snaps) { const e = Math.abs(u0 - s); if (e < bErr) { bErr = e; bSnap = s; } }
    if (bSnap != null) u0 = bSnap;
    const leftApps = others.filter(a => a.u0 + a.w * sc / 2 < uTarget).sort((a, b) => a.u0 - b.u0);
    const rightApps = others.filter(a => a.u0 + a.w * sc / 2 >= uTarget).sort((a, b) => a.u0 - b.u0);
    const minL = leftApps.reduce((s, a) => s + a.w * sc, 0);
    const minR = rightApps.reduce((s, a) => s + a.w * sc, 0);
    u0 = Math.max(minL, Math.min(run.rw - minR - mwEff, u0));
    const L = leftApps.map(a => ({ m: a.m, u0: a.u0, w: a.w * sc }));
    for (let i = L.length - 1; i >= 0; i--) { const mx = i === L.length - 1 ? u0 : L[i + 1].u0; if (L[i].u0 + L[i].w > mx) L[i].u0 = mx - L[i].w; }
    for (let i = 0; i < L.length; i++) { const mn = i === 0 ? 0 : L[i - 1].u0 + L[i - 1].w; if (L[i].u0 < mn) L[i].u0 = mn; }
    const R = rightApps.map(a => ({ m: a.m, u0: a.u0, w: a.w * sc }));
    for (let i = 0; i < R.length; i++) { const mn = i === 0 ? u0 + mwEff : R[i - 1].u0 + R[i - 1].w; if (R[i].u0 < mn) R[i].u0 = mn; }
    for (let i = R.length - 1; i >= 0; i--) { const mx = i === R.length - 1 ? run.rw : R[i + 1].u0; if (R[i].u0 + R[i].w > mx) R[i].u0 = mx - R[i].w; }
    const seq = [...L, { m: mod, u0, w: mwEff, dragged: true }, ...R];
    const runMods = [];
    let cur = 0, insIdx = 0;
    for (const a of seq) {
      const gap = Math.round(a.u0 - cur);
      if (gap >= 5) runMods.push("cab:" + gap);
      if (a.dragged) insIdx = runMods.length;
      runMods.push(a.m);
      cur = a.u0 + a.w;
    }
    const tail = Math.round(run.rw - cur);
    if (tail >= 5) runMods.push("cab:" + tail);
    if (!runMods.some(isCabI)) runMods.push("cab");
    let cand, ins;
    if (!lay0.isL) {
      cand = runMods; ins = insIdx;
    } else {
      const ci = eff0.indexOf("corner");
      const rawA = (ci >= 0 ? eff0.slice(0, ci) : eff0).filter((_, i) => i !== srcIdx);
      const rawB = (ci >= 0 ? eff0.slice(ci + 1) : []).filter((_, i) => ci + 1 + i !== srcIdx);
      if (run.wing === "A") { cand = [...runMods, "corner", ...(rawB.length ? rawB : ["cab"])]; ins = insIdx; }
      else { const wA = rawA.length ? rawA : ["cab"]; cand = [...wA, "corner", ...runMods]; ins = wA.length + 1 + insIdx; }
    }
    const lay = kitLayout(f, cand);
    const tgt = lay && lay.items.find(q => q.idx === ins);
    if (!tgt) return null;
    return { ins, cand, lay, tgt, dist: bestD, mod, srcIdx, src: lay0.items.find(q => q.idx === srcIdx) };
  }
  function kitGhost(d) {
    const bl = d.h.bl, k = ek(bl), o = overlay(bl.g), f = lv(d.h.it.lv).furniture[d.h.it.i], r = d.km;
    o.querySelectorAll(".gh").forEach(e => e.remove());
    o.querySelectorAll(".kmh").forEach(e => e.setAttribute("opacity", "0.15"));
    if (!r || !r.tgt) return;
    const g = mk(o, "g", { class: "gh" });
    const poly = pts => pts.map(p => p.join(",")).join(" ");
    const toW = (it, u, v) => shToWorld(f, it.mapPt(it.u0 + u, v));
    const sw1 = Math.min(18, 0.26 / k), sw2 = Math.min(32, 0.42 / k), dsh = `${Math.min(75, 1.1 / k)} ${Math.min(50, 0.7 / k)}`;
    // 1) sākotnējā pozīcija (pieklusināta)
    if (r.src) mk(g, "polygon", { points: poly(r.src.pts), fill: "rgba(120,120,120,.14)", stroke: "#777", "stroke-width": sw1, "stroke-dasharray": dsh });
    // 2) visu pārkārtoto virsmas moduļu spoks
    r.lay.items.forEach(it => {
      if (it.idx === r.ins) return;
      mk(g, "polygon", { points: poly(it.pts), fill: "rgba(34,102,216,.06)", stroke: "rgba(34,102,216,.45)", "stroke-width": sw1, "stroke-dasharray": dsh });
    });
    // 3) velkamās komponentes spoks jaunajā vietā + tās simbols pareizajā orientācijā
    const t = r.tgt, mw = t.len, mh = t.rh;
    mk(g, "polygon", { points: poly(t.pts), fill: "rgba(34,102,216,.20)", stroke: "#2266d8", "stroke-width": sw2, "stroke-dasharray": dsh });
    const ln = (u0, v0, u1, v1) => { const a = toW(t, u0, v0), b = toW(t, u1, v1); mk(g, "line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: "#2266d8", "stroke-width": sw1 }); };
    const rc = (u0, v0, rw, rh) => { const ps = [[u0, v0], [u0 + rw, v0], [u0 + rw, v0 + rh], [u0, v0 + rh]].map(([a, b]) => toW(t, a, b)); mk(g, "polygon", { points: poly(ps), fill: "none", stroke: "#2266d8", "stroke-width": sw1 }); };
    const ci = (u0, v0, rad) => { const c = toW(t, u0, v0); mk(g, "circle", { cx: c[0], cy: c[1], r: rad, fill: "none", stroke: "#2266d8", "stroke-width": sw1 }); };
    if (r.mod === "fridge") {
      const sx = mw / 2, sy = mh / 2, sr = Math.min(mw, mh) * 0.27, arm = sr * 0.34;
      for (let a = 0; a < 3; a++) {
        const t = a * Math.PI / 3, dx = Math.cos(t), dy = Math.sin(t);
        ln(sx - dx * sr, sy - dy * sr, sx + dx * sr, sy + dy * sr);
        for (const end of [-1, 1]) for (const side of [-1, 1]) {
          const bx = sx + dx * sr * 0.62 * end, by = sy + dy * sr * 0.62 * end;
          const bt = t + (end < 0 ? Math.PI : 0) + Math.PI + side * Math.PI / 4;
          ln(bx, by, bx + Math.cos(bt) * arm, by + Math.sin(bt) * arm);
        }
      }
    }
    else if (r.mod === "dish") { rc(45, 45, mw - 90, mh - 90); ci(mw / 2, mh / 2 - 20, Math.min(85, mw * 0.16)); }
    else if (/^sink/.test(r.mod)) { rc(40, 50, mw - 80, mh - 100); rc(70, 95, Math.max(120, mw * 0.46), mh - 170); ln(mw * 0.35, 55, mw * 0.35, 140); }
    else if (/^hob/.test(r.mod)) {
      const two = r.mod === "hob2", hw = Math.min(mw - 40, two ? 300 : 540), hd = Math.min(mh - 60, 500), x0 = (mw - hw) / 2, y0 = (mh - hd) / 2;
      rc(x0, y0, hw, hd);
      (two ? [[.5, .28, 72], [.5, .72, 90]] : [[.28, .28, 86], [.72, .28, 70], [.28, .72, 70], [.72, .72, 86]]).forEach(([a, b, rad]) => ci(x0 + hw * a, y0 + hd * b, Math.min(rad, hw * 0.22)));
    }
    if (r.src && Math.hypot(r.src.c[0] - t.c[0], r.src.c[1] - t.c[1]) > 40) {
      mk(g, "line", { x1: r.src.c[0], y1: r.src.c[1], x2: t.c[0], y2: t.c[1], stroke: "#2266d8", "stroke-width": sw1, "stroke-dasharray": dsh });
    }
    mk(g, "circle", { cx: t.c[0], cy: t.c[1], r: Math.min(75, 1.1 / k), fill: "#2266d8", stroke: "#fff", "stroke-width": sw1 });
    const nm = KNAME_I[r.mod] || r.mod;
    const posTxt = r.lay.isL ? `· ${t.wing} spārns · ${Math.round(t.u0)} mm` : `· ${Math.round(t.u0)} mm`;
    label(g, t.c[0] + 3 / k, t.c[1] - 4 / k, `${nm} ${posTxt}`, k);
  }
  // [MM] fasādes bloka nobīde pa lapu (projekts.fasOff, lapas mm): bultas ← → un redaktora paneļa pogas
  function fasNudge(N, side, d) { N.projekts = N.projekts || {}; const F = N.projekts.fasOff = Object.assign({}, N.projekts.fasOff), k = MP() + side, v = Math.round(((+F[k] || 0) + d) * 2) / 2; if (v) F[k] = v; else delete F[k]; if (!Object.keys(F).length) delete N.projekts.fasOff; return N; }
  window.__fasNudge = (side, d) => { post({ t: "edit", model: fasNudge(clone(M), side, d), sel }); };
  window.__fasReset = side => { const N = clone(M); if (N.projekts && N.projekts.fasOff) { delete N.projekts.fasOff[MP() + side]; if (!Object.keys(N.projekts.fasOff).length) delete N.projekts.fasOff; } post({ t: "edit", model: N, sel }); };
  // [UI3] spoks mēriem un būvasīm: pašu zīmējumu (līnijas, skaitļi, asu apļi) puscaurspīdīgi rāda jaunajā vietā
  const GHK = ["chn", "axo", "dim", "idim"];
  function ghostEls(bl, it) {   // plāna mēri un asis: kuru zīmējumu ņemt spokam
    if (it.k === "axo" && it.bubs && it.bubs.length) {   // tikai pašu būvasu aplīši un numuri/burti (nevis citi elementi starp tiem)
      const inv = bl.g.getCTM().inverse(), ov = overlay(bl.g), out = [];
      bl.g.querySelectorAll("circle,text").forEach(e => {
        if (ov.contains(e)) return;
        let bb; try { bb = e.getBBox(); } catch (_) { return; }
        const m = inv.multiply(e.getCTM()), P = [[bb.x, bb.y], [bb.x + bb.width, bb.y + bb.height]].map(([x, y]) => new DOMPoint(x, y).matrixTransform(m));
        const x0 = Math.min(P[0].x, P[1].x), x1 = Math.max(P[0].x, P[1].x), y0 = Math.min(P[0].y, P[1].y), y1 = Math.max(P[0].y, P[1].y);
        if (it.bubs.some(c => x0 >= c.cx - c.r - 80 && x1 <= c.cx + c.r + 80 && y0 >= c.cy - c.r - 80 && y1 <= c.cy + c.r + 80)) out.push([e, m]);
      });
      return out;
    }
    const ch = it.k !== "axo" && bl.g.querySelector("[data-chain]"), row = ch && ch.closest("[data-dimrow]");
    const host = row ? row.parentNode : ch ? ch.parentNode : bl.g;   // mēriem: visa mēru grupa (visas puses), lai neķer mēbeles vai sienas
    return ghostIn(bl, it.b, host, it.k === "axo" ? 80 : it.k === "chn" ? 420 : 220);   // ķēžu līnijas iziet 120 mm aiz galiem, asu aplīši jau ir b robežās
  }
  function ghostIn(bl, b, host, pd) {   // zīmējuma elementi, kas pilnībā ir taisnstūrī b (+pd), bloka koordinātās
    const inv = bl.g.getCTM().inverse(), ov = overlay(bl.g), out = [];
    (host || bl.g).querySelectorAll("line,path,text,circle,ellipse,rect,polygon,polyline").forEach(e => {
      if (ov.contains(e)) return;
      let bb; try { bb = e.getBBox(); } catch (_) { return; }
      const m = inv.multiply(e.getCTM()), P = [[bb.x, bb.y], [bb.x + bb.width, bb.y + bb.height]].map(([x, y]) => new DOMPoint(x, y).matrixTransform(m));
      const x0 = Math.min(P[0].x, P[1].x), x1 = Math.max(P[0].x, P[1].x), y0 = Math.min(P[0].y, P[1].y), y1 = Math.max(P[0].y, P[1].y);
      if (x0 >= b[0] - pd && x1 <= b[2] + pd && y0 >= b[1] - pd && y1 <= b[3] + pd) out.push([e, m]);
    });
    return out;
  }
  function ghostShift(it, N) {   // cik tālu zīmējums pārvietojas (mm plānā)
    const sd = it.i, v = sd === "n" || sd === "s", sg = sd === "n" || sd === "w" ? -1 : 1;
    if (it.k === "chn") { const a = ((M.projekts || {}).chainOff || {})[sd] || 0, b2 = ((N.projekts || {}).chainOff || {})[sd] || 0, q = sg * (b2 - a); return v ? [0, q] : [q, 0]; }
    if (it.k === "axo") { const q = it.lv === "loft" ? sg * (((N.loft || {}).axOff || {})[sd] - axOL(M)[sd] || 0) : sg * (axO(N)[sd] - axO(M)[sd]); return v ? [0, q] : [q, 0]; }
    const A = it.k === "dim" ? (lv(it.lv, M).userDims || [])[it.i] : (idims(it.lv, M) || [])[it.i], B2 = it.k === "dim" ? (lv(it.lv, N).userDims || [])[it.i] : (lv(it.lv, N).innerDims || idims(it.lv, N) || [])[it.i];
    if (!A || !B2) return [0, 0]; const q = B2[1] - A[1]; return A[0] === "x" ? [0, q] : [q, 0];
  }
  function ghostClone(g, els, gx, gy) {   // elementu kopijas akcenta krāsā, pārbīdītas par gx, gy
    const w = mk(g, "g", { transform: `translate(${gx} ${gy})`, opacity: 0.6 });
    els.forEach(([e, m]) => { const c = e.cloneNode(true), h = mk(w, "g", { transform: `matrix(${m.a} ${m.b} ${m.c} ${m.d} ${m.e} ${m.f})` });
      if (c.getAttribute("stroke") && c.getAttribute("stroke") !== "none") c.setAttribute("stroke", ACC);
      if (c.tagName === "text" || (c.getAttribute("fill") && !/none|#fff|white|url/i.test(c.getAttribute("fill")))) c.setAttribute("fill", ACC);
      ["data-chain", "data-dimrow", "data-seg", "id"].forEach(a => c.removeAttribute(a)); h.appendChild(c); });
  }
  function ghostDraw(g, d, N, k) {
    const it = d.h.it; if (!d.ghEls) d.ghEls = ghostEls(d.h.bl, it);
    const [gx, gy] = ghostShift(it, N);
    ghostClone(g, d.ghEls, gx, gy);
    const dv = Math.round(gx || gy), out = it.k === "chn" || it.k === "axo" ? ((it.i === "n" || it.i === "w") ? -dv : dv) : null;   // ķēdēm un asīm: uz āru / uz iekšu no mājas
    const tx = !dv ? "" : out != null ? `  ·  ${out > 0 ? "uz āru" : "uz iekšu"} ${Math.abs(out)} mm` : `  ·  ${dv > 0 ? "+" : "−"}${Math.abs(dv)} mm`;
    label(g, it.b[0] + gx, it.b[1] + gy - 2.2 / k, (it.k === "axo" ? "Būvasis" : it.k === "chn" ? "Mēru ķēdes" : "Mērs") + tx, k);
  }
  // ghost while dragging: the new outline and its numbers
  function showGhost(d, N) {
    const bl = d.h.bl, it = d.h.it, k = ek(bl), o = overlay(bl.g);
    o.querySelectorAll(".gh").forEach(e => e.remove());
    const g = mk(o, "g", { class: "gh" });
    if (it.k === "wall" && d.pad) { rect(g, d.pad.b, true, k); label(g, d.pad.b[2] + 1.5 / k, (d.pad.b[1] + d.pad.b[3]) / 2, "+" + d.pad.t + " mm sabiezinājums (" + Math.round(d.pad.a) + "–" + Math.round(d.pad.e) + ")", k); return; }
    if (it.k === "wall") {
      const w = it.w, dd = d.wd != null ? d.wd : r10(d.zone === "wx" ? d.dx : d.dy), X = w.axis === "x";
      const b = X ? [w.lo + dd, 0, w.hi + dd, M.D] : [0, w.lo + dd, M.W, w.hi + dd];
      rect(g, b, true, k);
      if (N && wallPushInfo && wallPushInfo.boxes.length) wallPushInfo.boxes.forEach(gb => rect(g, gb, true, k, 0));
      const clTxt = d.clampWhy === "furn" ? "  · atduras pret mēbeli" : "  · par šauru (min " + MIN_ROOM_WIDTH_MM + " mm)";
      label(g, X ? b[2] + 1.5 / k : b[0] + 1.5 / k, X ? M.D / 2 : b[1] - 1.5 / k, (dd > 0 ? "+" : "") + dd + " mm" + (N ? (d.clamped ? clTxt : "") : (wallPushInfo && wallPushInfo.blocked ? "  · atduras pret mēbeli" : "  · nevar pārbīdīt")), k);
      return;
    }
    if (!N) return;
    if (d.grp && d.ghost) {
      d.ghost.forEach((m, j) => { const so = d.grp[j]; let gb;
        if (m.k === "furn") { const fb = d.boxes[so.i]; gb = fb && [fb[0] + d.fdx, fb[1] + d.fdy, fb[2] + d.fdx, fb[3] + d.fdy]; }
        else { const f = items(bl, N).find(x => same(x, m)); gb = f && f.b; }
        if (gb) rect(g, gb, true, k, m.k === "furn" ? 0 : undefined); });
      label(g, d.h.it.b[0], d.h.it.b[1] - 2.2 / k, (d.copy ? "Kopija " : "") + d.ghost.length + " gab.  ·  Δx " + d.fdx + "  Δy " + d.fdy, k);
      return;
    }
    if (GHK.includes(it.k) && (it.k !== "dim" || d.zone === "move")) {   // [UI3] mēru ķēdes, būvasis, mēri: spoks no paša zīmējuma
      if (d.snapLine) { const [ax, at] = d.snapLine, sc = d.karSnap ? "#0b7285" : ACC; mk(g, "line", Object.assign(ax === "x" ? { x1: -1500, y1: at, x2: M.W + 1500, y2: at } : { x1: at, y1: -1500, x2: at, y2: M.D + 1500 }, { stroke: sc, "stroke-width": (d.karSnap ? 0.55 : 0.3) / k, "stroke-dasharray": `${1.2 / k} ${0.8 / k}` })); }
      ghostDraw(g, d, N, k); return;
    }
    let b;
    if (d.snapLine) { const [ax, at] = d.snapLine; mk(g, "line", Object.assign(ax === "x" ? { x1: -1500, y1: at, x2: M.W + 1500, y2: at } : { x1: at, y1: -1500, x2: at, y2: M.D + 1500 }, { stroke: ACC, "stroke-width": 0.3 / k, "stroke-dasharray": `${1.2 / k} ${0.8 / k}` })); }
    if (d.snapInfo || (d.refs && d.refs.length)) {   // atsauces: punktētas x / y līnijas caur atsauces punktiem un pielipšanas vietu
      const dash = { stroke: ACC, "stroke-width": 0.3 / k, "stroke-dasharray": `${1.2 / k} ${0.8 / k}` }, si = d.snapInfo || {};
      (d.refs || []).forEach(q => { mk(g, "line", Object.assign({ x1: q[0], y1: -1500, x2: q[0], y2: M.D + 1500 }, dash, { opacity: 0.6 })); mk(g, "line", Object.assign({ x1: -1500, y1: q[1], x2: M.W + 1500, y2: q[1] }, dash, { opacity: 0.6 })); mk(g, "circle", { cx: q[0], cy: q[1], r: 1.6 / k, fill: ACC, stroke: "#fff", "stroke-width": 0.3 / k }); });
      if (si.x != null) mk(g, "line", Object.assign({ x1: si.x, y1: -1500, x2: si.x, y2: M.D + 1500 }, dash));
      if (si.y != null) mk(g, "line", Object.assign({ x1: -1500, y1: si.y, x2: M.W + 1500, y2: si.y }, dash));
      if (si.pt) mk(g, "circle", { cx: si.pt[0], cy: si.pt[1], r: 1.8 / k, fill: "none", stroke: ACC, "stroke-width": 0.5 / k });
    }
    if (it.k === "tedge" || it.k === "tvert") { const tt = N.terraces[Math.floor(it.i / 100)]; mk(g, "polygon", { points: tt.poly.map(q => q.join(",")).join(" "), fill: "rgba(34,102,216,.10)", stroke: ACC, "stroke-width": 0.8 / k, "stroke-dasharray": `${1.4 / k} ${0.9 / k}` }); label(g, it.b[0], it.b[1] - 2.2 / k, `${(Math.abs(tt.poly.reduce((s, q, j) => s + q[0] * tt.poly[(j + 1) % tt.poly.length][1] - tt.poly[(j + 1) % tt.poly.length][0] * q[1], 0)) / 2e6).toFixed(2)} m²`, k); return; }
    if (it.k === "dim" || it.k === "idim") b = (items(bl, N).find(x => same(x, it)) || it).b;
    else if (it.k === "furn" && d.nb) b = d.nb;
    else if (it.k === "furn" || it.k === "stamp") b = [it.b[0] + d.fdx, it.b[1] + d.fdy, it.b[2] + d.fdx, it.b[3] + d.fdy];
    else b = (items(bl, N).find(x => same(x, it)) || it).b;
    rect(g, b, true, k, it.k === "furn" ? 0 : undefined);
    if (it.k === "furn" && d.back) { const q = { n: [b[0], b[1], b[2], b[1]], s: [b[0], b[3], b[2], b[3]], w: [b[0], b[1], b[0], b[3]], e: [b[2], b[1], b[2], b[3]] }[d.back];
      mk(g, "line", { x1: q[0], y1: q[1], x2: q[2], y2: q[3], stroke: ACC, "stroke-width": 2.2 / k, "stroke-linecap": "round" }); }
    const L2 = lv(it.lv, N);
    let t;
    if (it.k === "win") { const w = L2.windows[it.i]; t = (bl.type === "elev" ? `${w.len} mm  ·  ${w.sill ?? 0}–${w.head ?? 2100}` : `${w.len} mm  ·  ${w.o === "h" ? w.x : w.y}`) + (d.karSnap ? `  ·  ${d.karSnap}` : ""); }
    else if (it.k === "gw") { const w = N.gableWins[it.i], H = gwHeights(N, w); t = `${w.u1 - w.u0} × ${H.hMax} mm  ·  ${w.z0}${w.z1 ? "–" + w.z1 : "–" + H.zTop}` + (d.gwWarn ? "  ⚠ zem mansarda paneļa augšas" : ""); }
    else if (it.k === "door") { const w = L2.doors[it.i]; t = `${w.o === "h" ? w.x : w.y}` + (d.karSnap ? `  ·  ${d.karSnap}` : ""); }
    else if (it.k === "decor") t = `${Math.round(b[2] - b[0])} × ${Math.round(b[3] - b[1])} mm`;
    else if (it.k === "post" && bl.type === "elev") t = d.zone === "t" ? (d.postCut ? "līdz jumta pārkarei (nogriezts pa pārkari)" : `augstums ${Math.round(-b[1])} mm`) : `platums ${Math.round(b[2] - b[0])} mm  ·  no stūra ${Math.round(b[0])}`;
    else if (it.k === "stamp") t = "Telpas nosaukums";
    else if (it.k === "dim") { const dm = L2.userDims[it.i]; t = `${Math.round(dm[3] - dm[2])} mm` + (d.snapLine ? "  · vienā ķēdē" : ""); }
    else if (it.k === "idim") t = "Mērķēde" + (d.snapLine ? "  · vienā ķēdē" : "");
    else if (d.nb) t = `${Math.round(b[2] - b[0])} × ${Math.round(b[3] - b[1])} mm`;
    else t = `Δx ${d.fdx}  Δy ${d.fdy}`;
    label(g, b[0], b[1] - 2.2 / k, t, k);
    if (bl.type === "plan" && (it.k === "door" || it.k === "win")) { o.querySelectorAll(".od").forEach(e => e.remove()); openDims(g, it.lv, it, k, N); }
    if (bl.type === "elev" && (it.k === "win" || it.k === "gw" || it.k === "decor")) {
      o.querySelectorAll(".od").forEach(e => e.remove());
      const nb = (items(bl, N).find(x => same(x, it)) || it); elevDims(g, bl, nb, k, N);
      if (d.gzSnap != null) { const sp = span(bl.side); mk(g, "line", { x1: 0, y1: -d.gzSnap, x2: sp, y2: -d.gzSnap, stroke: ACC, "stroke-width": 0.25 / k, "stroke-dasharray": `${1.2 / k} ${0.8 / k}` }); }
      if (d.gwMid) { const sp = span(bl.side), ev = (M.jumts && M.jumts.eave) || 2600, top = ev + sp / 2 * Math.tan(((M.jumts && M.jumts.pitch) || 30) * Math.PI / 180);
        mk(g, "line", { x1: sp / 2, y1: -top - 300, x2: sp / 2, y2: 300, stroke: ACC, "stroke-width": 0.3 / k, "stroke-dasharray": `${1.2 / k} ${0.8 / k}` });
        label(g, sp / 2 + 1.2 / k, -top - 150, "kores vidus", k); }
    }
  }

  const cur = z => (z === "l" || z === "r" || z === "wx" ? "ew-resize" : z === "t" || z === "b" || z === "wy" ? "ns-resize" : z === "rot" || z === "shh" || z === "kitm" ? "grab" : z === "del" ? "pointer" : z === "tc" ? "crosshair" : SELC);

  // lineāli kā ArchiCAD: izvelc palīglīniju no kreisās vai augšējās malas, atpakaļ uz lineālu to dzēš
  const RUL = 16;
  (function () {
    const css = document.createElement("style"); css.textContent = ".mm-rul{position:fixed;z-index:5;background-color:#eceef1;border:0 solid #b4bac2}.mm-rul.v{background-image:repeating-linear-gradient(to bottom,#9aa1a9 0 1px,transparent 1px 10px);background-size:5px 100%;background-repeat:no-repeat;background-position:right 0 top 0}.mm-rul.h{background-image:repeating-linear-gradient(to right,#9aa1a9 0 1px,transparent 1px 10px);background-size:100% 5px;background-repeat:no-repeat;background-position:left 0 bottom 0}.mm-rul.v{left:0;top:0;bottom:0;width:" + RUL + "px;border-right-width:1px;cursor:col-resize}.mm-rul.h{left:0;top:0;right:0;height:" + RUL + "px;border-bottom-width:1px;cursor:row-resize}.mm-rul:hover{background-color:#dde6f6}@media (prefers-color-scheme:dark){.mm-rul{background-color:#2a2e33;border-color:#454b52}.mm-rul:hover{background-color:#1f3354}}";
    document.head.appendChild(css);
    [["v", "v"], ["h", "h"]].forEach(([o]) => {
      const el = document.createElement("div"); el.className = "mm-rul " + o; el.title = o === "v" ? "Velc, lai ievilktu vertikālu palīglīniju" : "Velc, lai ievilktu horizontālu palīglīniju"; document.documentElement.appendChild(el);
      el.addEventListener("pointerdown", e => {
        if (e.button !== 0 || place) return; e.preventDefault(); e.stopPropagation(); try { el.setPointerCapture(e.pointerId); } catch (_) {}
        drag = { gi: -1, isNew: true, gd: { o }, x0: e.clientX, y0: e.clientY, moved: false, P: guidePts(), h: null };
      });
    });
  })();
  // ---- pamatu plāns: stabu izvēle ar klikšķi, bultiņas pārbīda (to dara vecākā lapa, šeit tikai izcelšana un pārsūtīšana) ----
  let pst = ED.pst || null;
  const pstOn = k => { if (!pst) return false; const m = /^(\d+\/)?([rc]):(\d+)$/.exec(pst); if (!m) return k === pst;   // [n/]r:j visa rinda, [n/]c:i visa kolona
    const pre = (m[1] || "").replace("/", "\\/"); return (m[2] === "r" ? new RegExp("^" + pre + "a?\\d+," + m[3] + "$") : new RegExp("^" + pre + "b?" + m[3] + ",\\d+$")).test(k); };
  const pstMark = () => {
    document.querySelectorAll("[data-pst]").forEach(c => { const on = pstOn(c.dataset.pst); c.setAttribute("fill", on ? ACC : "#8a8d90"); c.setAttribute("stroke", on ? ACC : C_INK); });
    document.querySelectorAll("[data-pkom] > [data-hit]").forEach(c => { const on = pst === "k:" + c.parentNode.dataset.pkom; c.setAttribute("stroke", on ? ACC : "none"); c.setAttribute("stroke-width", on ? 40 : 0); });
    document.querySelectorAll("[data-pax] > circle").forEach(c => { const on = pst === c.parentNode.dataset.pax; c.setAttribute("stroke", on ? ACC : C_INK); c.setAttribute("fill", on ? "#dfe9fb" : "#fff"); });
    document.querySelectorAll("rect[data-ppart]").forEach(r => { const on = pst === "p:" + r.dataset.ppart; r.setAttribute("fill", on ? "rgba(34,102,216,.08)" : "transparent"); r.style.outline = ""; r.setAttribute("stroke", on ? ACC : C_INK); });
    document.querySelectorAll("[data-pdim]").forEach(g => { const on = pst && pst[0] === "m" && g.dataset.pdim.endsWith(":u" + pst.slice(2)); g.style.filter = on ? "drop-shadow(0 0 1.5px " + ACC + ")" : ""; });
  };
  // ---- pamatu lapa: mēru ķēžu vilkšana, pievadu vilkšana, D mēri un pievadu likšana ar klikšķi ----
  const PPM = () => (M.projekts || {}).pamatu_plans || {};
  const pView = el => el && el.closest && el.closest("g[data-pview]");
  const pLocal = (g, cx, cy) => { const sv = g.ownerSVGElement, r = sv.getBoundingClientRect(), vb = sv.viewBox.baseVal, b = tr(g);
    return [((cx - r.left) / r.width * vb.width - b.tx) / b.k, ((cy - r.top) / r.height * vb.height - b.ty) / b.k]; };
  const pK = g => tr(g).k;
  function pSnap(g, p, lines, skip) {   // stabu centri un malas, kontūras stūri un malu vidi, asu krustpunkti; lines: arī atsevišķi pa X un Y (stabu līnijas, kontūru malas); skip: velkamais stabs
    const c = [], tol = 1.6 / pK(g);
    g.querySelectorAll("circle[data-pst]").forEach(e => { if (e === skip) return; const x = +e.getAttribute("cx"), y = +e.getAttribute("cy"), r = +e.getAttribute("r"); c.push([x, y], [x - r, y], [x + r, y], [x, y - r], [x, y + r]); });
    g.querySelectorAll("rect[data-snap]").forEach(e => { const x = +e.getAttribute("x"), y = +e.getAttribute("y"), w = +e.getAttribute("width"), h = +e.getAttribute("height"); c.push([x, y], [x + w, y], [x, y + h], [x + w, y + h], [x + w / 2, y], [x + w / 2, y + h], [x, y + h / 2], [x + w, y + h / 2]); });
    (M.axes.x || []).forEach(([x]) => (M.axes.y || []).forEach(([y]) => c.push([x, y])));
    const pend = pPoly && pPoly.g === g ? pPoly.pts : []; pend.forEach(q => c.push([q[0], q[1]]));   // zīmējamā poligona stūri (arī sākuma punkts, lai varētu noslēgt)
    let best = null, bd = tol; c.forEach(q => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < bd) { bd = d; best = q; } });
    if (best) return { p: best, hit: true };
    const r = [Math.round(p[0] / 10) * 10, Math.round(p[1] / 10) * 10], hx = [], hy = [];
    if (lines) {
      const X = [], Y = [], r = (+PPM().d || 120) / 2; g.querySelectorAll("circle[data-pst]").forEach(e => { if (e === skip) return; X.push(+e.getAttribute("cx")); Y.push(+e.getAttribute("cy")); });
      // kontūras malas un stabu centru līnijas gar malām (mala ± pusdiametrs)
      g.querySelectorAll("rect[data-snap]").forEach(e => { const x = +e.getAttribute("x"), y = +e.getAttribute("y"), w = +e.getAttribute("width"), h = +e.getAttribute("height"); X.push(x, x + w, x + r, x + w - r, x + w / 2); Y.push(y, y + h, y + r, y + h - r, y + h / 2); });
      (M.axes.x || []).forEach(([x]) => X.push(x)); (M.axes.y || []).forEach(([y]) => Y.push(y));
      pend.forEach(q => { X.push(q[0]); Y.push(q[1]); });   // līnijas pa zīmētā poligona stūriem
      const nb = (A, v) => A.reduce((b, a) => Math.abs(a - v) < tol && (b == null || Math.abs(a - v) < Math.abs(b - v)) ? a : b, null);
      const sx = nb(X, p[0]), sy = nb(Y, p[1]); if (sx != null) { r[0] = sx; hx.push(sx); } if (sy != null) { r[1] = sy; hy.push(sy); }
    }
    return { p: r, hit: false, hx, hy };
  }
  let pPlace = ED.pamMode || null, pDim = null, pDrag = null;   // pPlace: "dim" | "kom" | "rect" | "rect0" | "post"; pDim: { g, pts }
  // paliekošs režīms (kontūras, stabi) pēc pārzīmēšanas turpinās: vecākā lapa to atdod ED.pamMode
  const pEnd = () => { pPlace = null; document.body.style.cursor = ""; pHov(null); };
  // kontūras pabeigšana: R = [x, y, w, h]; jaunā kontūra kļūst izvēlēta, rīks paliek (nākamais panelis)
  let pBuf = "";
  function pRectDone(D, Rin) {
    D.el.remove(); D.tx.remove(); pHov(null); pBuf = "";
    const a = D.a, b = D.b, R = (Rin || [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])]).map(Math.round);
    if (R[2] < 300 || R[3] < 300) { pPlace = D.mode; post({ t: "hint", text: "Kontūra par mazu (vismaz 300 × 300 mm). Velc vai ieraksti izmērus." }); return; }
    pPlace = null;
    pEdit((Q, N) => {
      delete Q.zimet;
      // pirmā paša kontūra aizstāj sākuma taisnstūri (tas nav paša zīmēts)
      if (D.mode === "rect0" || !(Q.parts || []).length) { ["nx", "ny", "mov", "rmov", "cmov", "del", "doff"].forEach(f => delete Q[f]); Q.ext = (Q.ext || []).filter(q => Array.isArray(q)); Q.parts = [{ r: R }]; pst = "p:0"; }
      else { Q.parts.push({ r: R }); pst = "p:" + (Q.parts.length - 1); }
      void N;
    }, { pamMode: "rect" });
    post({ t: "hint", text: "Kontūra pievienota. Velc nākamo paneli, ieraksti izmērus, lai labotu šo, vai spied Esc." });
  }
  // poligona kontūra: taisnleņķa stūri ar klikšķiem (nākamais punkts pa x vai y no iepriekšējā), noslēdz klikšķis pirmajā punktā vai Enter; sadalās taisnstūros (katram savs stabu režģis)
  let pPoly = null;
  const polyClean = () => { if (pPoly) { pPoly.el.remove(); if (pPoly.dot) pPoly.dot.remove(); pPoly = null; } };
  function polyRects(P) {   // taisnleņķa daudzstūris -> taisnstūri (horizontālas joslas, vienādi blakus esošie apvienoti)
    const ys = [...new Set(P.map(q => q[1]))].sort((a, b) => a - b), out = [];
    for (let i = 0; i < ys.length - 1; i++) {
      const y0 = ys[i], y1 = ys[i + 1], xs = [];
      for (let j = 0; j < P.length; j++) { const a = P[j], b = P[(j + 1) % P.length]; if (a[0] === b[0] && Math.min(a[1], b[1]) <= y0 && Math.max(a[1], b[1]) >= y1) xs.push(a[0]); }
      xs.sort((a, b) => a - b); for (let k = 0; k + 1 < xs.length; k += 2) out.push([xs[k], y0, xs[k + 1] - xs[k], y1 - y0]);
    }
    const merged = []; out.forEach(r => { const m = merged.find(q => q[0] === r[0] && q[2] === r[2] && Math.abs(q[1] + q[3] - r[1]) < 1); if (m) m[3] += r[3]; else merged.push(r.slice()); });
    return merged;
  }
  function polyAdd(g, raw) {
    if (!pPoly || pPoly.g !== g) { polyClean(); const el = document.createElementNS(NS, "polyline"), k = pK(g); el.setAttribute("fill", "rgba(34,102,216,.10)"); el.setAttribute("stroke", ACC); el.setAttribute("stroke-width", .4 / k); el.setAttribute("stroke-dasharray", `${1.5 / k} ${1 / k}`); g.appendChild(el); pPoly = { g, pts: [], el }; }
    let p = pSnap(g, raw, true).p.map(Math.round);
    const P = pPoly.pts, last = P[P.length - 1];
    if (last) { if (Math.abs(p[0] - last[0]) >= Math.abs(p[1] - last[1])) p[1] = last[1]; else p[0] = last[0]; }   // taisnleņķis
    if (P.length >= 3 && Math.hypot(p[0] - P[0][0], p[1] - P[0][1]) * pK(g) < 3) return polyClose();
    if (last && p[0] === last[0] && p[1] === last[1]) return true;
    P.push(p); pPoly.el.setAttribute("points", P.map(q => q.join(",")).join(" "));
    if (P.length === 1) { const dot = document.createElementNS(NS, "circle"), k = pK(g); dot.setAttribute("cx", p[0]); dot.setAttribute("cy", p[1]); dot.setAttribute("r", 2.4 / k); dot.setAttribute("fill", "#fff"); dot.setAttribute("stroke", ACC); dot.setAttribute("stroke-width", .5 / k); g.appendChild(dot); pPoly.dot = dot; }
    post({ t: "hint", text: P.length < 3 ? "Poligons: nākamais stūris (taisnleņķis). Noslēdz ar klikšķi pirmajā punktā vai Enter." : "Poligons: vēl stūri vai Enter / klikšķis pirmajā punktā noslēdz." }); return true;
  }
  function polyClose() {
    if (!pPoly) return true; let P = pPoly.pts.slice();
    // slēgšana: pēdējam punktam jāsakrīt ar pirmā x vai y; pievieno stūri, ja vajag
    if (P.length >= 3) { const a = P[0], z = P[P.length - 1]; if (a[0] !== z[0] && a[1] !== z[1]) P.push([a[0], z[1]]); }
    P = P.filter((q, i, A) => { const o = A[(i + A.length - 1) % A.length], n = A[(i + 1) % A.length]; return !((o[0] === q[0] && q[0] === n[0]) || (o[1] === q[1] && q[1] === n[1])); });
    polyClean();
    if (P.length < 4) { post({ t: "hint", text: "Poligonam vajag vismaz 4 taisnleņķa stūrus." }); return true; }
    const R = polyRects(P).map(r => r.map(Math.round)).filter(r => r[2] >= 300 && r[3] >= 300);
    if (!R.length) { post({ t: "hint", text: "Poligons par mazu vai nav taisnleņķa." }); return true; }
    pEdit((Q) => {
      delete Q.zimet;
      if (!(Q.parts || []).length) { ["nx", "ny", "mov", "rmov", "cmov", "del", "doff"].forEach(f => delete Q[f]); Q.ext = (Q.ext || []).filter(q => Array.isArray(q)); Q.parts = []; }
      const i0 = Q.parts.length; R.forEach(r => Q.parts.push({ r })); pst = "p:" + i0;
    }, { pamMode: "poly" });
    post({ t: "hint", text: `Poligons pievienots (${R.length} ${R.length === 1 ? "kontūra" : "kontūras"}). Zīmē nākamo vai spied Esc.` }); return true;
  }
  // ierakstītie izmēri: "garums;platums" (arī ar x vai *), Enter. Velkot: no pirmā stūra uz peles pusi; pēc tam: maina izvēlētās kontūras izmērus
  function pType(e) {
    const rectOn = pPlace === "rect" || pPlace === "rect0" || (pDrag && pDrag.kind === "rect"); if (!rectOn) return false;
    const k = e.key;
    if (/^[0-9.;xX*]$/.test(k) || k === "," || k === "Backspace") { pBuf = k === "Backspace" ? pBuf.slice(0, -1) : pBuf + (k === "," || /[xX*]/.test(k) ? ";" : k); post({ t: "hint", text: "Izmēri: " + (pBuf || "…") + "  (garums;platums, Enter)" }); if (pDrag && pDrag.tx) pDrag.tx.textContent = pDrag.tx.textContent.replace(/\s+⌨.*$/, "") + (pBuf ? "   ⌨ " + pBuf : ""); return true; }
    if (k !== "Enter" || !pBuf) return false;
    const v = pBuf.split(";").map(t => parseFloat(t)).filter(n => n > 0); pBuf = ""; if (!v.length) return true;
    const w = v[0], h = v.length > 1 ? v[1] : v[0];
    if (pDrag && pDrag.kind === "rect") { const D = pDrag, sx = D.b[0] < D.a[0] ? -1 : 1, sy = D.b[1] < D.a[1] ? -1 : 1; pDrag = null;
      pRectDone(D, [sx < 0 ? D.a[0] - w : D.a[0], sy < 0 ? D.a[1] - h : D.a[1], w, h]); return true; }
    const m = /^p:(\d+)$/.exec(pst || ""); if (!m) { post({ t: "hint", text: "Vispirms klikšķini pirmo stūri, tad ieraksti izmērus." }); return true; }
    pEdit(Q => { const P = (Q.parts || [])[+m[1]]; if (P) { P.r[2] = Math.round(w); P.r[3] = Math.round(h); } }, { pamMode: pPlace || "rect" });
    return true;
  }
  let pHv = null;   // priekšskatījums pie kursora: pielipšanas punkts un palīglīnijas
  function pHov(g, sn) {
    if (pHv) { pHv.remove(); pHv = null; } if (!g || !sn) return;
    const k = pK(g), G = document.createElementNS(NS, "g"); G.setAttribute("pointer-events", "none");
    const ln = (x1, y1, x2, y2) => { const l = document.createElementNS(NS, "line"); Object.entries({ x1, y1, x2, y2, stroke: ACC, "stroke-width": .25 / k, "stroke-dasharray": `${1.2 / k} ${.8 / k}` }).forEach(([a, v]) => l.setAttribute(a, v)); G.appendChild(l); };
    (sn.hx || []).forEach(x => ln(x, -1e5, x, 1e5)); (sn.hy || []).forEach(y => ln(-1e5, y, 1e5, y));
    const c = document.createElementNS(NS, "circle"); Object.entries({ cx: sn.p[0], cy: sn.p[1], r: (pPlace === "post" ? (+PPM().d || 120) / 2 : 1 / k), fill: sn.hit ? ACC : "none", stroke: ACC, "stroke-width": .3 / k, "fill-opacity": .35 }).forEach(([a, v]) => c.setAttribute(a, v)); G.appendChild(c);
    g.appendChild(G); pHv = G;
  }
  const pMarks = [];
  const pMark = (g, p) => { const k = pK(g), c = document.createElementNS(NS, "circle"); c.setAttribute("cx", p[0]); c.setAttribute("cy", p[1]); c.setAttribute("r", 1.2 / k); c.setAttribute("fill", ACC); g.appendChild(c); pMarks.push(c); };
  const pClear = () => { pMarks.splice(0).forEach(c => c.remove()); pDim = null; };
  const pEdit = (f, extra) => { const N = clone(M); N.projekts = N.projekts || {}; N.projekts.pamatu_plans = N.projekts.pamatu_plans || {}; f(N.projekts.pamatu_plans, N); post(Object.assign({ t: "edit", model: N, sel: null, pst }, extra || {})); };
  const pKomList = Q => { if (!Q.kom) { const L = []; document.querySelectorAll("[data-pkom]").forEach(e => { L[+e.dataset.pkom] = JSON.parse(e.dataset.kom); }); Q.kom = L.filter(Boolean); } return Q.kom; };
  function pamHook(e) {   // true = notikums apstrādāts
    const dimMode = pPlace === "dim" || (place && place.t === "dim"), sv = e.target && e.target.closest && e.target.closest("svg.a3");
    // ārpus zīmējuma (tukšā lapas vietā) ņem tuvāko skatu: stabu plānu vai vienīgo skatu lapā
    // kontūras, stabi un asis vienmēr stabu plāna koordinātās (arī klikšķinot ārpus tā, piem. zem tā uz vainaga skata)
    const gs = sv && /^(rect0?|post|ax[xy]|poly)$/.test(pPlace || "") ? sv.querySelector("g[data-pview=stabi]") : null;
    const g = gs || pView(e.target) || ((pPlace || dimMode) && sv ? (sv.querySelector("g[data-pview=stabi]") || sv.querySelector("g[data-pview]")) : null);
    if (g && dimMode) {
      const sn = pSnap(g, pLocal(g, e.clientX, e.clientY));
      if (!pDim || pDim.g !== g) { pClear(); pDim = { g, pts: [] }; }
      if (pDim.pts.length < 2) { pDim.pts.push(sn.p); pMark(g, sn.p); post({ t: "hint", text: pDim.pts.length === 1 ? "Mērs: otrais punkts (pielīp stabu centriem un malām)" : "Mērs: klikšķis, kur novietot mēra līniju" }); return true; }
      const [a, b] = pDim.pts, q = pLocal(g, e.clientX, e.clientY), H = Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]), view = g.dataset.pview;
      pClear(); pEnd();
      pEdit(Q => { Q.udims = (Q.udims || []).concat([{ v: view, a, b, h: H, at: Math.round(H ? q[1] : q[0]) }]); }, { placed: true });
      return true;
    }
    if (pDrag && pDrag.kind === "rect" && pDrag.cl) { pDrag.b = pSnap(pDrag.g, pLocal(pDrag.g, e.clientX, e.clientY), true).p; pRectDone(pDrag); pDrag = null; return true; }   // otrais klikšķis
    if (g && pPlace === "poly") return polyAdd(g, pLocal(g, e.clientX, e.clientY));
    if (g && (pPlace === "rect" || pPlace === "rect0")) {   // kontūra: velk vai 2 klikšķi, pielīp stūriem; izmērus var ierakstīt (2450;600 Enter) kā SketchUp
      pHov(null); const a = pSnap(g, pLocal(g, e.clientX, e.clientY), true).p, r = document.createElementNS(NS, "rect"), k = pK(g);
      r.setAttribute("fill", "rgba(34,102,216,.10)"); r.setAttribute("stroke", ACC); r.setAttribute("stroke-width", .4 / k); r.setAttribute("stroke-dasharray", `${1.5 / k} ${1 / k}`); g.appendChild(r);
      const t = document.createElementNS(NS, "text"); t.setAttribute("font-size", 3 / k); t.setAttribute("fill", ACC); t.setAttribute("font-weight", 600); g.appendChild(t);
      pDrag = { kind: "rect", g, a, b: a, p0: a, el: r, tx: t, mode: pPlace, moved: true, cx: e.clientX, cy: e.clientY }; pBuf = ""; return true;
    }
    if (g && (pPlace === "axx" || pPlace === "axy")) {   // būvass: vertikāla (axx, pa X) vai horizontāla (axy, pa Y); pielīp kontūru malām un stabu līnijām
      const p = pSnap(g, pLocal(g, e.clientX, e.clientY), true).p.map(Math.round), X = pPlace === "axx"; pEnd();
      pEdit((Q, N) => { const A = N.axes = N.axes || {}, L = A[X ? "x" : "y"] = (A[X ? "x" : "y"] || []).slice(), pos = X ? p[0] : p[1];
        const LET = "ABCDEFGHIJKLMNOPRSTUVZ", nm = X ? String(Math.max(0, ...L.map(a => parseInt(a[1], 10) || 0)) + 1) : (LET.split("").find(c => !L.some(a => a[1] === c)) || "Y");
        L.push([pos, nm]); L.sort((a, b) => a[0] - b[0]); Q.asisMan = true; pst = (X ? "x:" : "y:") + L.findIndex(a => a[0] === pos && a[1] === nm); }, { placed: true });
      return true;
    }
    if (g && pPlace === "post" && g.dataset.pview === "stabi") {   // stabs ar klikšķi: pielīp stabu līnijām un centriem; režīms paliek līdz Esc
      const p = pSnap(g, pLocal(g, e.clientX, e.clientY), true).p.map(Math.round);
      pEdit(Q => { Q.ext = (Q.ext || []).concat([[p[0], p[1]]]); }, { pamMode: "post" });
      return true;
    }
    if (g && pPlace === "kom") {
      const p = pLocal(g, e.clientX, e.clientY).map(v => Math.round(v / 10) * 10), d = { n: p[1], s: M.D - p[1], w: p[0], e: M.W - p[0] };
      const side = Object.keys(d).sort((a, b) => d[a] - d[b])[0];
      pEnd();
      pEdit(Q => { const L = pKomList(Q); L.push({ n: "Jauns pievads", c: "#0b8a6a", side, x: p[0], y: p[1], sym: "ievads" }); pst = "k:" + (L.length - 1); }, { placed: true });
      post({ t: "pst", key: pst });
      return true;
    }
    if (place) return false;
    const dEl = e.target.closest && e.target.closest("[data-pdim]");
    if (dEl && g) { pDrag = { kind: "dim", el: dEl, g, id: dEl.dataset.pdim, h: dEl.dataset.h === "1", p0: pLocal(g, e.clientX, e.clientY), d: 0, moved: false }; return true; }
    const tEl = e.target.closest && e.target.closest("[data-ptag]");   // vainaga marķējums V1..: velk
    if (tEl && g) { const t0 = (tEl.getAttribute("transform") || "").match(/-?[\d.]+/g) || [0, 0]; pDrag = { kind: "tag", el: tEl, g, id: tEl.dataset.ptag, t0: t0.map(Number), p0: pLocal(g, e.clientX, e.clientY), d: [0, 0], moved: false }; return true; }
    const kEl = e.target.closest && e.target.closest("[data-pkom]");
    const sEl = e.target.closest && e.target.closest("circle[data-pst]");   // stabu velk ar peli; pielīp līnijām
    if (sEl && g) { pst = sEl.dataset.pst; pstMark(); if (sel) { sel = null; drawSel(); post({ t: "sel", sel: null }); } post({ t: "pst", key: pst });
      const c0 = [+sEl.getAttribute("cx"), +sEl.getAttribute("cy")]; pDrag = { kind: "post", el: sEl, g, key: pst, c0, p0: pLocal(g, e.clientX, e.clientY), d: [0, 0], moved: false }; return true; }
    if (kEl && g) { pDrag = { kind: "kom", el: kEl, g, i: +kEl.dataset.pkom, p0: pLocal(g, e.clientX, e.clientY), d: [0, 0], moved: false }; return true; }
    return false;
  }
  addEventListener("pointermove", e => {
    if (!pDrag && /^(post|rect0?|ax[xy]|poly)$/.test(pPlace || "")) { const sv = e.target && e.target.closest && e.target.closest("svg.a3"), g = sv && sv.querySelector("g[data-pview=stabi]"); pHov(g, g && pSnap(g, pLocal(g, e.clientX, e.clientY), true)); }
    if (pPoly && pPlace === "poly") { const g = pPoly.g, P = pPoly.pts, last = P[P.length - 1]; if (last) { const sn0 = pSnap(g, pLocal(g, e.clientX, e.clientY), true); pHov(g, sn0); let p = sn0.p; if (pPoly.dot) { const near = P.length >= 3 && Math.hypot(p[0] - P[0][0], p[1] - P[0][1]) * pK(g) < 3; pPoly.dot.setAttribute("fill", near ? ACC : "#fff"); if (near) p = P[0].slice(); } if (Math.abs(p[0] - last[0]) >= Math.abs(p[1] - last[1])) p = [p[0], last[1]]; else p = [last[0], p[1]]; pPoly.el.setAttribute("points", P.concat([p]).map(q => q.join(",")).join(" ")); } }
    if (!pDrag) return;
    const p = pLocal(pDrag.g, e.clientX, e.clientY), dx = p[0] - pDrag.p0[0], dy = p[1] - pDrag.p0[1];
    if (!pDrag.moved && Math.hypot(dx, dy) * pK(pDrag.g) < .6) return;
    pDrag.moved = true;
    if (pDrag.kind === "rect") { const sn = pSnap(pDrag.g, p, true), b = sn.p; pHov(pDrag.g, sn); a = pDrag.a, x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]), w = Math.abs(b[0] - a[0]), h = Math.abs(b[1] - a[1]); pDrag.b = b;
      Object.entries({ x, y, width: w, height: h }).forEach(([n, v]) => pDrag.el.setAttribute(n, v)); pDrag.tx.setAttribute("x", x + 2 / pK(pDrag.g)); pDrag.tx.setAttribute("y", y - 1.5 / pK(pDrag.g)); pDrag.tx.textContent = `${Math.round(w)} × ${Math.round(h)}` + (pBuf ? `   ⌨ ${pBuf}` : ""); return; }
    if (pDrag.kind === "post") { const sn = pSnap(pDrag.g, [pDrag.c0[0] + dx, pDrag.c0[1] + dy], true, pDrag.el); pDrag.d = [Math.round(sn.p[0] - pDrag.c0[0]), Math.round(sn.p[1] - pDrag.c0[1])];
      pDrag.el.setAttribute("cx", pDrag.c0[0] + pDrag.d[0]); pDrag.el.setAttribute("cy", pDrag.c0[1] + pDrag.d[1]); pHov(pDrag.g, sn); post({ t: "hint", text: `Stabs: ${pDrag.d[0] >= 0 ? "+" : ""}${pDrag.d[0]} / ${pDrag.d[1] >= 0 ? "+" : ""}${pDrag.d[1]} mm` }); return; }
    if (pDrag.kind === "dim") { pDrag.d = Math.round((pDrag.h ? dy : dx) / 10) * 10; pDrag.el.setAttribute("transform", pDrag.h ? `translate(0 ${pDrag.d})` : `translate(${pDrag.d} 0)`); }
    else { pDrag.d = [Math.round(dx / 10) * 10, Math.round(dy / 10) * 10]; const t0 = pDrag.t0 || [0, 0]; pDrag.el.setAttribute("transform", `translate(${t0[0] + pDrag.d[0]} ${t0[1] + pDrag.d[1]})`); }
  });
  addEventListener("pointerup", e => {
    const D = pDrag; pDrag = null; if (!D) return;
    if (D.kind === "rect") {
      if (!D.cl && Math.hypot(e.clientX - D.cx, e.clientY - D.cy) < 6) { D.cl = true; pDrag = D; post({ t: "hint", text: "Otrais stūris: klikšķini vai ieraksti izmērus, piem. 2450;600, un Enter." }); return; }   // klikšķis, ne vilkšana
      pRectDone(D); return;
    }
    if (D.kind === "tag") { if (!D.moved || !(D.d[0] || D.d[1])) return; pEdit(Q => { Q.toff = Q.toff || {}; const o = Q.toff[D.id] || [0, 0]; Q.toff[D.id] = [o[0] + D.d[0], o[1] + D.d[1]]; }); return; }
    if (D.kind === "post") { pHov(null); if (D.moved && (D.d[0] || D.d[1])) post({ t: "pstDrag", key: D.key, dx: D.d[0], dy: D.d[1] }); return; }
    if (D.kind === "dim") {
      const u = /:u(\d+)$/.exec(D.id);
      if (!D.moved) { if (u) { pst = "m:" + u[1]; pstMark(); post({ t: "pst", key: pst }); } return; }
      pEdit(Q => { if (u) { const q = (Q.udims || [])[+u[1]]; if (q) q.at += D.d; } else { Q.doff = Q.doff || {}; Q.doff[D.id] = (Q.doff[D.id] || 0) + D.d; if (!Q.doff[D.id]) delete Q.doff[D.id]; } });
    } else {
      if (!D.moved) { pst = "k:" + D.i; pstMark(); post({ t: "pst", key: pst }); return; }
      pEdit(Q => { const q = pKomList(Q)[D.i]; if (q) { q.x = (+q.x || 0) + D.d[0]; q.y = (+q.y || 0) + D.d[1]; } });
    }
  });
  const C_INK = "#111";
  addEventListener("keydown", e => {
    if (gdKey(e)) return;
    if (!e.ctrlKey && !e.metaKey && !e.altKey && pType(e)) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (pPlace === "poly" && pPoly && e.key === "Enter") { e.preventDefault(); e.stopImmediatePropagation(); polyClose(); return; }
    if (e.key === "Escape" && pPoly) polyClean();
    if (e.key === "Escape" && pDrag && pDrag.kind === "rect") { pDrag.el.remove(); pDrag.tx.remove(); pDrag = null; pBuf = ""; }
    if (e.key === "Escape" && (pPlace || pDim)) { pClear(); pEnd(); pBuf = ""; post({ t: "placed", pamMode: null }); }
    if (!pst || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^Arrow(Left|Right|Up|Down)$/.test(e.key) || e.key === "Delete" || e.key === "Escape") {
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.key === "Escape") { pst = null; pstMark(); post({ t: "pst", key: null }); }
      else post({ t: "pstKey", key: e.key, shiftKey: e.shiftKey });
    }
  }, true);
  addEventListener("message", e => { const m = e.data; if (m && "mmPst" in m) { pst = m.mmPst; pstMark(); }
    if (m && "mmPamPlace" in m) { pClear(); pHov(null); pPlace = m.mmPamPlace; document.body.style.cursor = pPlace === "dim" ? DIMC : pPlace ? "crosshair" : ""; }
    if (m && "mmPlace" in m && !m.mmPlace) { pClear(); pEnd(); } });
  addEventListener("load", () => { pstMark(); if (pPlace) document.body.style.cursor = "crosshair"; if (window.MM_PAM) post({ t: "pam", info: window.MM_PAM }); });
  // [MM] griezuma augstumi: atzīme = līmenis no ±0,000, mēru ķēdē = posma garums; Enter pielieto, Esc atceļ (EZIZ 2026-12-30)
  function secHInput(el, cx, cy) {
    const k = el.dataset.sech, z = +el.dataset.z, base = el.dataset.base != null ? +el.dataset.base : null, cur = base == null ? z : Math.abs(z - base);
    document.querySelectorAll(".mm-sech-ed").forEach(q => q.remove());
    const inp = document.createElement("input"); inp.className = "mm-sech-ed"; inp.value = cur; inp.title = base == null ? "Atzīme no ±0,000, mm" : "Augstums, mm";
    inp.style.cssText = `position:fixed;left:${Math.min(cx + 8, innerWidth - 90)}px;top:${cy - 12}px;width:74px;z-index:99;font:600 13px sans-serif;padding:3px 6px;border:2px solid #2266d8;border-radius:5px;background:#fff`;
    let done = false; const close = () => { done = true; inp.remove(); };
    const go = () => { if (done) return; let v = parseFloat(inp.value.replace(",", ".").replace("\u2212", "-")); close();
      if (!isFinite(v)) return; if (Math.abs(v) < 20) v *= 1000;   // ierakstīts metros (2,9)
      const nz = base == null ? v : base + (z < base ? -1 : 1) * Math.abs(v), d = Math.round(nz - z); if (d) post({ t: "secH", k, d }); };
    inp.addEventListener("keydown", e => { e.stopPropagation(); if (e.key === "Enter") { e.preventDefault(); go(); } else if (e.key === "Escape") { e.preventDefault(); close(); } });
    inp.addEventListener("blur", go); inp.addEventListener("mousedown", e => e.stopPropagation()); inp.addEventListener("pointerdown", e => e.stopPropagation());
    document.body.appendChild(inp); setTimeout(() => { window.focus(); inp.focus(); inp.select(); }, 0);
    post({ t: "hint", text: "Ieraksti jauno augstumu (mm) un spied Enter; Esc atceļ." });
  }
  window.MMZ_HOOK = e => {
    if (e.button !== 0) return false;
    if (pamHook(e)) return true;
    { const sh = !place && e.target && e.target.closest && e.target.closest("[data-sech]");   // [MM] griezuma atzīme / mērs: ieraksta jaunu augstumu
      if (sh) { e.preventDefault(); secHInput(sh, e.clientX, e.clientY); return true; } }
    { const er = !place && e.target && e.target.closest && e.target.closest("[data-erow]");   // eksplikācijas rinda: atlasa zonu
      if (er) { sel = { k: "stamp", i: +er.dataset.erow, lv: er.dataset.elv || "main" }; drawSel(); post({ t: "sel", sel }); return true; } }
    { const ax = !place && e.target && e.target.closest && e.target.closest("[data-pax]");
      if (ax) { pst = ax.dataset.pax; pstMark(); if (sel) { sel = null; drawSel(); post({ t: "sel", sel: null }); } post({ t: "pst", key: pst }); return true; } }
    { const pe = e.target && e.target.closest && e.target.closest("[data-pst]");
      if (pe && !place) { pst = pe.dataset.pst; pstMark(); if (sel) { sel = null; drawSel(); post({ t: "sel", sel: null }); } post({ t: "pst", key: pst }); return true; }
      // kontūras izvēle: klikšķis tās laukumā (arī uz režģa līnijām), ja nav trāpīts stabs, mērs vai pievads
      const gv = !place && pView(e.target), lp = gv && gv.dataset.pview === "stabi" ? pLocal(gv, e.clientX, e.clientY) : null;
      const pp = lp && [...gv.querySelectorAll("rect[data-ppart]")].reverse().find(r => { const x = +r.getAttribute("x"), y = +r.getAttribute("y"); return lp[0] >= x && lp[1] >= y && lp[0] <= x + +r.getAttribute("width") && lp[1] <= y + +r.getAttribute("height"); });
      if (pp) { pst = "p:" + pp.dataset.ppart; pstMark(); if (sel) { sel = null; drawSel(); post({ t: "sel", sel: null }); } post({ t: "pst", key: pst }); return true; }
      if (pst && e.target && e.target.closest && e.target.closest("svg[data-part=pamati]")) { pst = null; pstMark(); post({ t: "pst", key: null }); return false; } }
    endPick = false;
    if (!place && sel && sel.k === "wall" && !drag) { const sh = selEndHit(e); if (sh) { drag = { sext: true, sh, e0: sh.e, u: sh.e, x0: e.clientX, y0: e.clientY, moved: false }; document.body.style.cursor = sh.X ? "ns-resize" : "ew-resize"; return true; } }
    if (!place && zoneDown(e)) return true;
    if (drag && drag.wend && drag.sticky) { commitWend(); return true; }
    if (place && place.t === "erase") {
      const gi = guideHit(e.clientX, e.clientY);
      if (gi >= 0) { const N = clone(M); N.projekts.guides.splice(gi, 1); post({ t: "edit", model: N, sel: null }); return true; }
      { // plāna ārējā mēru ķēde: klikšķis uz ķēdes joslas to nodzēš (model.dimOff), pārējās ķēdes pieliecas tuvāk mājai
        let dk = null, da = Infinity; document.querySelectorAll("g[data-dimrow]").forEach(g => { const r = g.getBoundingClientRect(), m = 4; if (e.clientX >= r.left - m && e.clientX <= r.right + m && e.clientY >= r.top - m && e.clientY <= r.bottom + m && r.width * r.height < da) { da = r.width * r.height; dk = g.getAttribute("data-dimrow"); } });
        if (dk) { const N = clone(M); N.dimOff = (N.dimOff || []).filter(k => k !== dk).concat([dk]); post({ t: "edit", model: N, sel: null }); post({ t: "hint", text: "Mēru ķēde nodzēsta, atlikušās pieliecas tuvāk mājai. Atjaunot var mājas iestatījumos." }); return true; }
      }
      const h = hit(e.clientX, e.clientY); if (!h) return true;
      if (h.wall) {
        if (!hovWall || h.it.w.ext) { post({ t: "hint", text: "Ārsienu dzēst nevar. Starpsienu dzēs ar klikšķi uz tās." }); return true; }
        const hw = hovWall, N = clone(M); let did = 0;
        if (hw.w.free != null) { if (!cutFree(N, hw.w, hw.seg[0], hw.seg[1]).err) post({ t: "edit", model: N, sel: null }); return true; }
        linePairs(hw.w.axis, hw.w.lo, hw.w.hi).forEach(q => { const a0 = Math.max(q.v0, hw.seg[0]), b0 = Math.min(q.v1, hw.seg[1]); if (b0 - a0 >= 100 && !cutWall(N, q, a0, b0).err) did++; });
        if (did) post({ t: "edit", model: N, sel: null }); return true;
      }
      if (h.it.k === "stamp") return true;
      sel = { k: h.it.k, i: h.it.i, lv: h.it.lv }; post({ t: "sel", sel }); post({ t: "delete" }); return true;
    }
    if (place && place.t === "section") { secClick(e); return true; }
    if (place && place.t === "guide") {
      const gd = guideNow(place, e.clientX, e.clientY, e.shiftKey); delete gd.hit; delete gd.hp;
      const N = clone(M); N.projekts = N.projekts || {}; N.projekts.guides = (N.projekts.guides || []).concat([gd]);
      post({ t: "edit", model: N, sel }); return true;
    }
    if (!place) { const gi = guideHit(e.clientX, e.clientY);
      if (gi >= 0) { sel = { k: "guide", i: gi }; drawSel(); post({ t: "sel", sel }); window.focus(); drag = { gi, gd: GUIDES()[gi], x0: e.clientX, y0: e.clientY, moved: false, P: guidePts(), h: null }; return true; } }
    if (place && place.t === "bucket") return bucketClick(e);
    if (place && place.t === "post") return postClick(e);
    if (place && place.t === "terrace") return terClick(e);
    if (place && place.t === "rail") return railClick(e);
    if (e.altKey && e.button === 0 && (!place || place.t === "d2" || place.t === "d2paint") && (M.draw2d || []).length && d2AltClick(e)) return true;
    if (place && place.t === "d2paint") return d2PaintClick(e);
    if (place && place.t === "d2") return d2Click(e);
    if (place) {
      const r = placeAt(e.clientX, e.clientY);
      if (r.miss) { post({ t: "hint", text: r.miss }); return true; }
      if (r.pending) { post({ t: "hint", text: r.pending }); return true; }
      placeEdit(r); return true;
    }
    if (hovWall) {   // sienas posma gala rokturis
      const hw = hovWall, X = hw.w.axis === "x", ix = nearHandle(e);
      if (ix >= 0 && hw.w.free != null) {   // sienas objekts: atlasa sienu un velk tās īsto galu (tas pats, kas atlasītas sienas rokturis)
        const w = hw.w, en = hw.seg[ix], c = (w.lo + w.hi) / 2;
        sel = { k: "wall", i: w.axis + ":" + Math.round(w.lo), lv: hw.bl.lv, w: { axis: w.axis, lo: w.lo, hi: w.hi, ext: false, poly: false, v0: w.v0, v1: w.v1, free: w.free }, at: X ? [c, en] : [en, c] };
        drawSel(); post({ t: "sel", sel }); drag = { sext: true, sh: { bl: hw.bl, w: sel.w, X, far: ix === 1, e: en }, e0: en, u: en, x0: e.clientX, y0: e.clientY, moved: false }; document.body.style.cursor = X ? "ns-resize" : "ew-resize"; return true; }
      if (ix >= 0) { drag = { wend: true, hw, ix, e0: hw.seg[ix], fixed: hw.seg[1 - ix], u: hw.seg[ix], x0: e.clientX, y0: e.clientY, moved: false }; document.body.style.cursor = X ? "ns-resize" : "ew-resize"; return true; }
    }
    { const sx = (document.elementsFromPoint ? document.elementsFromPoint(e.clientX, e.clientY) : []).map(n => n.closest && n.closest("[data-sec]")).find(Boolean), bg = sx && sx.closest("[data-block]");
      if (sx && bg && !place) { drag = { secd: true, i: +sx.getAttribute("data-sec"), o: sx.getAttribute("data-so"), g: bg, x0: e.clientX, y0: e.clientY, at: null, moved: false };
        document.body.style.cursor = drag.o === "v" ? "ew-resize" : "ns-resize"; post({ t: "hint", text: "Bīdi griezuma līniju; griezums pārzīmējas visās lapās." }); return true; } }
    const h = hit(e.clientX, e.clientY); hover(null);
    if (!h && !place) {   // telpu eksplikācijas tabulu var pabīdīt pa lapu (projekts.tblOff); Alt+klikšķis atiestata
      const tb = [...document.querySelectorAll("svg.a3 g[data-tbl]")].reverse().find(g => { const r = g.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; });   // pēc ģeometrijas (svg elementiem hit-test nav)
      if (tb) {
        const key = MP() + tb.getAttribute("data-tbl"), sv = tb.ownerSVGElement || sheet();
        if (e.altKey) {
          const N = clone(M);
          if (N.projekts && N.projekts.tblOff && key in N.projekts.tblOff) {
            delete N.projekts.tblOff[key];
            if (!Object.keys(N.projekts.tblOff).length) delete N.projekts.tblOff;
            post({ t: "edit", model: N, sel });
          }
          return true;
        }
        const tm = /translate\(([-\d.e]+)[ ,]+([-\d.e]+)\)/.exec(tb.getAttribute("transform") || ""), t0 = tm && { tx: +tm[1], ty: +tm[2], k: 1 };
        if (t0) {
          const bx = tblBox(tb);
          const baseX = tb.hasAttribute("data-bx") ? +tb.getAttribute("data-bx") : null;
          const baseY = tb.hasAttribute("data-by") ? +tb.getAttribute("data-by") : null;
          drag = { tbl: true, g: tb, sv, key, t0, tw: bx.w, th: bx.h, baseX, baseY, mm: (sv.viewBox.baseVal.width || 297) / sv.getBoundingClientRect().width, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0, off0: (((M.projekts || {}).tblOff || {})[key]) || [0, 0], moved: false };
          document.body.style.cursor = "move";
          post({ t: "hint", text: "Bīdi eksplikāciju pa lapu (Shift: pa asi, Alt: brīvi). Alt+klikšķis atiestata." });
          return true;
        }
      }
    }
    if (!h && !place && window.MODEL_SHEET) {
      const vh_ = hitVizHandle(e.clientX, e.clientY);
      if (vh_) {
        const sv = document.querySelector("svg.a3"), vg = sv && sv.querySelector('g[data-block="viz-sheet"]');
        if (sv && vg) {
          if (e.altKey) {
            const N = clone(M);
            let chg = false;
            if (N.projekts && N.projekts.blkOff) {
              delete N.projekts.blkOff["viz-sheet"];
              if (!Object.keys(N.projekts.blkOff).length) delete N.projekts.blkOff;
              chg = true;
            }
            if (N.projekts && N.projekts.kompozicija && N.projekts.kompozicija.viz && N.projekts.kompozicija.viz.bw != null) {
              delete N.projekts.kompozicija.viz.bw;
              chg = true;
            }
            if (chg) post({ t: "edit", model: N, sel });
            return true;
          }
          const vx = +vg.getAttribute("data-vx"), vy = +vg.getAttribute("data-vy"), vw = +vg.getAttribute("data-vw"), vh = +vg.getAttribute("data-vh");
          const vr = +vg.getAttribute("data-vr") || (vw / Math.max(1, vh));
          const tm = /translate\(([-\d.e]+)[ ,]+([-\d.e]+)\)/.exec(vg.getAttribute("transform") || "");
          const tx = tm ? +tm[1] : 0, ty = tm ? +tm[2] : 0;
          const mm = (sv.viewBox.baseVal.width || 297) / sv.getBoundingClientRect().width;
          drag = { vizsz: true, vg, sv, hd: vh_.hd, mm, x0: e.clientX, y0: e.clientY, vx0: vx, vy0: vy, vw0: vw, vh0: vh, vr, tx0: tx, ty0: ty, nw: vw, nh: vh, nx: vx, ny: vy, moved: false };
          document.body.style.cursor = (vh_.hd === "nw" || vh_.hd === "se") ? "nwse-resize" : "nesw-resize";
          post({ t: "hint", text: "Velc stūri, lai mainītu vizualizācijas izmēru. Alt+klikšķis atiestata." });
          return true;
        }
      }
    }
    if (!h && !place && window.MODEL_SHEET) {   // Skices lapas bloku brīva pārbīde (projekts.blkOff); Alt+klikšķis atiestata
      const sv = sheet();
      if (sv) {
        const inR = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; };
        let key = null, blk = null, head = null;
        const hd = [...sv.querySelectorAll("g[data-head-for]")].find(inR);
        if (hd) {
          key = hd.getAttribute("data-head-for");
          blk = sv.querySelector('g[data-block="' + key + '"]');
          head = hd;
        } else {
          const el = [...sv.querySelectorAll('g[data-block="materials"], g[data-block="viz-sheet"], g[data-block^="sec-"]')].find(inR);
          if (el) {
            key = el.getAttribute("data-block");
            blk = el;
            const q = sv.querySelector('g[data-head-for="' + key + '"]');
            if (q && !el.contains(q)) head = q;
          }
        }
        if (key && (blk || head)) {
          if (e.altKey) {
            const N = clone(M);
            let chg = false;
            if (N.projekts && N.projekts.blkOff) {
              delete N.projekts.blkOff[key];
              if (!Object.keys(N.projekts.blkOff).length) delete N.projekts.blkOff;
              chg = true;
            }
            if (key === "viz-sheet" && N.projekts && N.projekts.kompozicija && N.projekts.kompozicija.viz && N.projekts.kompozicija.viz.bw != null) {
              delete N.projekts.kompozicija.viz.bw;
              chg = true;
            }
            if (chg) post({ t: "edit", model: N, sel });
            return true;
          }
          const parseT = el => { const t = el.getAttribute("transform") || "", m = /^\s*translate\(([-\d.e]+)[ ,]+([-\d.e]+)\)/.exec(t); return { tx: m ? +m[1] : 0, ty: m ? +m[2] : 0, rest: m ? t.slice(m[0].length) : (t ? " " + t : "") }; };
          const els = [blk, head].filter(Boolean);
          const secHit = /^sec-/.test(key) ? secElHit(e.clientX, e.clientY) : null;
          drag = { blk: true, key, secHit, els: els.map(g => ({ g, t0: parseT(g) })), mm: (sv.viewBox.baseVal.width || 297) / sv.getBoundingClientRect().width, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0, off0: (((M.projekts || {}).blkOff || {})[key]) || [0, 0], moved: false };
          document.body.style.cursor = secHit ? "pointer" : "move"; post({ t: "hint", text: secHit ? "Klikšķis atver konstrukcijas pīrāgu; vilkšana bīda griezumu pa lapu." : "Bīdi bloku pa lapu. Alt+klikšķis atiestata sākotnējo vietu." }); return true;
        }
      }
    }
    if (!h && !place) {   // klikšķis uz griezuma elementa (AR lapā): atlasa konstrukcijas pīrāgu un slāni
      const sh = secElHit(e.clientX, e.clientY);
      if (sh) { sel = { k: "secel", id: sh.id, li: sh.li, secKey: sh.secKey, secI: sh.secI, lv: "main" }; drawSel(); post({ t: "sel", sel }); return true; }
    }
    if (!h && !place) {   // klikšķis uz izbīdītās sienas fasādē: atlasa to kā sienas plakni (tonis panelī)
      const fwg = [...document.querySelectorAll("svg.a3 g[data-fw][data-side]")].find(g => { const r = g.getBoundingClientRect(); return r.width > 0 && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; });
      if (fwg) { const sd_ = fwg.getAttribute("data-side"), a0_ = +fwg.getAttribute("data-u0"), a1_ = +fwg.getAttribute("data-u1"), rg = (f, s_) => (s_ === "north" || s_ === "south" ? [f[0], f[0] + f[2]] : [f[1], f[1] + f[3]]).map(v => mapU(s_, v)).sort((x, y) => x - y),
          wf = (M.freeWalls || []).find(f => { const r_ = rg(f, sd_); return r_[0] <= a0_ + 2 && r_[1] >= a1_ - 2; });   // visas sienas plaknes: katrai fasādes pusei savs tonis
        sel = { k: "fsien", side: sd_, u0: a0_, u1: a1_, lv: "main" }; if (wf) sel.faces = ["south", "north", "west", "east"].map(s_ => { const r_ = rg(wf, s_); return { side: s_, u0: r_[0], u1: r_[1] }; }); drawSel(); post({ t: "sel", sel }); return true; }
    }
    if (!h) {
      const wt = !place && bucketTarget(e.clientX, e.clientY);
      if (wt && wt.k === "fas") {   // klikšķis uz fasādes sienas: atlasa tieši to sienu (plakni), tonis panelī
        const q = (typeof mmFacSegs === "function" && mmFacSegs(M, wt.side).length ? mmFacPick(M, wt.side, wt.u, wt.z, ((window.__FDF || {})[wt.side] || {}).eEdge || 2400) : null) || { u0: 0, u1: span(wt.side) };
        sel = faceWall(wt.side, q.u0, q.u1) || { k: "fsien", side: wt.side, u0: q.u0, u1: q.u1, lv: "main" }; drawSel(); post({ t: "sel", sel }); return true;
      }
      if (wt && wt.k === "fb") { sel = { k: "fboard", side: wt.side, lv: "main" }; drawSel(); post({ t: "sel", sel }); return true; }   // klikšķis uz fascijas dēļa: atlasa tā kontūru, tonis panelī
      if (sel) { sel = null; drawSel(); post({ t: "sel", sel: null }); } return false;
    }
    if (h.del) { post({ t: "delete" }); return true; }
    if (h.it.k === "dchain") { sel = { k: "dchain", i: h.it.i, lv: h.it.lv }; drawSel(); post({ t: "sel", sel });
      const ce = h.bl.g.querySelector(`[data-dimrow="${h.it.i}"] [data-chain]`), cq = ce ? ce.getAttribute("data-chain").split(":") : null, at = cq ? +cq[1] : NaN;   // puse pēc ķēdes vietas (rindas nosaukums var būt citā pusē)
      const sd = isNaN(at) ? String(h.it.i).split(":")[0] : cq[0] === "x" ? (at < 0 ? "n" : "s") : (at < 0 ? "w" : "e"), cn = items(h.bl).find(x => x.k === "chn" && x.i === sd);   // [UI3] ķēdi var arī vilkt: velk visas šīs puses ārējās ķēdes (ar spoku)
      if (cn) drag = { h: Object.assign({}, h, { it: cn }), x0: e.clientX, y0: e.clientY, dx: 0, dy: 0, zone: "move", boxes: null, moved: false, keepSel: 1 };
      return true; }
    if (h.it.k === "alvl" && String(h.it.i).startsWith("p:")) {   // plāna atzīme: atlase (Delete dzēš), vilkšana pārvieto tieši šo atzīmi (projekts.lvlPos)
      sel = { k: "alvl", i: h.it.i, lv: h.it.lv }; drawSel(); post({ t: "sel", sel });
      drag = { alvl: true, plan: true, h, x0: e.clientX, y0: e.clientY, p0: ((M.projekts || {}).lvlPos || {})[h.it.i] || [0, 0], dx: 0, dy: 0, moved: false };
      document.body.style.cursor = "move"; return true; }
    if (h.it.k === "alvl") {   // atzīme: klikšķis atlasa (apgriež augšu/apakšu vai dzēš); vilkšana pārvieto šo atzīmi (ar pielipšanu citu atzīmju rindai), Shift vai „Visas kopā” — visu kolonnu
      sel = { k: "alvl", i: h.it.i, lv: "main", up: h.it.up }; drawSel(); post({ t: "sel", sel });
      const all = !!(e.shiftKey || lvlAll), pk = MP() + h.it.i, fk = MP() + h.bl.side;
      const lgEl = h.bl.g.querySelector("[data-lvl=l]"), tm = lgEl && /translate\(([-\d.e]+)/.exec(lgEl.getAttribute("transform") || ""), autoD = tm ? +tm[1] : 0;
      const hasOff = !!((M.projekts || {}).lvlOff && fk in M.projekts.lvlOff);
      drag = { alvl: true, one: !all, h, x0: e.clientX, y0: e.clientY, offOne: +(((M.projekts || {}).lvlPos || {})[pk]) || 0, offCol: hasOff ? (+M.projekts.lvlOff[fk] || 0) : -autoD, autoD, dx: 0, snapX: null, moved: false };
      document.body.style.cursor = "ew-resize"; return true;
    }
    if (h.it.k === "fmk") {   // fasādes mērs: klikšķis atlasa (Delete dzēš), vilkšana pārbīda
      sel = { k: "fmk", i: h.it.i, lv: "main" }; drawSel(); post({ t: "sel", sel });
      drag = { fmk: true, h, x0: e.clientX, y0: e.clientY, off0: ((M.projekts || {}).fOff || {})[MP() + h.it.i] || [0, 0], dx: 0, dy: 0, moved: false };
      document.body.style.cursor = "move"; return true;
    }
    if (h.it.k === "fblk" && e.altKey) {   // Alt+klikšķis: bloks atpakaļ sākotnējā vietā
      const N = clone(M); let ch = false;
      if (N.projekts && N.projekts.fasOff) { delete N.projekts.fasOff[MP() + h.bl.side]; if (!Object.keys(N.projekts.fasOff).length) delete N.projekts.fasOff; ch = true; }
      if (N.projekts && N.projekts.blkOff) { delete N.projekts.blkOff["elev-" + h.bl.side]; if (!Object.keys(N.projekts.blkOff).length) delete N.projekts.blkOff; ch = true; }
      if (ch) post({ t: "edit", model: N, sel });
      return true;
    }
    if (h.it.k === "fblk") {   // fasādes bloka (ar augstuma atzīmēm) bīdīšana pa lapu; zemes līnija paliek viena
      sel = { k: "fblk", side: h.bl.side, i: h.bl.side, lv: "main" }; drawSel(); post({ t: "sel", sel });   // atlasīts: bultas ← → vai pogas panelī bīda bloku
      const t0 = tr(h.bl.g); if (!t0) return true;
      drag = { fblk: true, h, t0, x0: e.clientX, y0: e.clientY, off0: +(((M.projekts || {}).fasOff || {})[MP() + h.bl.side]) || 0, offY0: (+((((M.projekts || {}).blkOff || {})["elev-" + h.bl.side] || [0, 0])[1]) || 0), ds: 0, dy: 0, moved: false };
      document.body.style.cursor = "ew-resize"; post({ t: "hint", text: "Bīdi fasādes bloku pa kreisi/labi. Zemes līnija paliek nepārtraukta. Alt atiestata." }); return true;
    }
    if (h.rot) {   // klikšķis = 90°, vilkšana = brīvi (solis 15°, ar Shift 1°)
      const b = h.it.b, c = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
      drag = { h, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0, zone: "rot", c, a0: Math.atan2(h.p[1] - c[1], h.p[0] - c[0]), ang: 0, boxes: furnBoxes(h.bl), moved: false };
      document.body.style.cursor = "grabbing"; return true;
    }
    if (h.shh) {   // dušas galvas un maisītāja pārvilkšana uz citu sienu vai gar sienu
      drag = { h, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0, zone: "shh", sh: null, moved: false };
      document.body.style.cursor = "grabbing"; return true;
    }
    if (h.kitm) {   // virtuves komponentes pārvilkšana ar spoka režīmu uz citu virsmas pusi / spārnu
      drag = { h, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0, zone: "kitm", srcIdx: h.kitm.idx, km: null, moved: false };
      document.body.style.cursor = "grabbing"; return true;
    }
    const PK_OK = ["win", "door", "furn", "gw", "post", "ter", "tedge", "tvert"];
    if (pickMode && pick && !e.altKey && !e.ctrlKey && !e.metaKey && !h.wall && PK_OK.includes(h.it.k)) return pickInject(h, true);   // šļirces režīms: parasts klikšķis uzliek paņemtos iestatījumus un izmērus
    if (e.altKey && !h.wall && PK_OK.includes(h.it.k)) return pickInject(h, e.ctrlKey || e.metaKey);   // [TRE] Alt+klikšķis (pipete) paņem iestatījumus un izmērus; Ctrl+Alt+klikšķis vai klikšķis šļirces režīmā uzliek citam objektam
    const grpOk = h.bl.type === "plan" && !h.wall && GRP.includes(h.it.k) && h.it.lv !== "loft";
    const grpE = h.bl.type === "elev" && !h.wall && (h.it.k === "win" || h.it.k === "gw") && sel && (sel.k === "win" || sel.k === "gw");   // [TRE] fasādē logus var atlasīt grupā (Ctrl vai Shift + klikšķis) un mainīt kopīgus iestatījumus
    const grpP = !h.wall && h.it.k === "post" && sel && sel.k === "post";   // stabus (plānā vai fasādē) var atlasīt grupā ar Shift/Ctrl, kā SketchUp
    if ((e.shiftKey || e.ctrlKey || e.metaKey) && ((grpOk && sel && GRP.includes(sel.k) && sel.lv === h.it.lv) || grpE || grpP) && !same(h.it, sel)) {   // Shift/Ctrl+klikšķis: pievieno / noņem no atlasītās grupas
      const more = (sel.more || []).slice(), ix = more.findIndex(m => same(m, h.it));
      if (ix >= 0) more.splice(ix, 1); else more.push({ k: h.it.k, i: h.it.i, lv: h.it.lv });
      sel = Object.assign({}, sel, { more }); drawSel(); post({ t: "sel", sel }); return true;
    }
    const inGrp = grpOk && sel && sel.more && sel.more.length && (same(h.it, sel) || sel.more.some(m => same(m, h.it)));
    const inGrpP = grpP && sel.more && sel.more.some(m => same(m, h.it));   // klikšķis uz jau atlasīta grupas stabs neatceļ grupu
    if (!h.wall && !inGrp && !inGrpP) { sel = h.it.k === "tedge" || h.it.k === "tvert" ? { k: "ter", i: Math.floor(h.it.i / 100), lv: "main" } : h.it.k === "rvert" ? { k: "rail", i: Math.floor(h.it.i / 100), lv: h.it.lv } : { k: h.it.k, i: h.it.i, lv: h.it.lv }; selPt = { g: h.bl.g, p: h.p }; if (sel.k === "idim") { sel.seg = h.seg || idimSegAt(sel.lv, sel.i, h.p); sel.walls = sel.seg ? idimSides(sel.lv, sel.i, sel.seg) : null; sel.side = sel.seg ? idimDefSide(sel.walls) : "hi"; } drawSel(); post({ t: "sel", sel }); }
    drag = { h, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0, zone: inGrp ? "move" : zone(h), boxes: h.bl.type === "plan" ? furnBoxes(h.bl) : null, moved: false, copy: (e.ctrlKey || e.metaKey) && ["furn", "win", "door", "post", "decor"].includes(h.it.k), grp: inGrp ? [sel, ...sel.more] : null };
    if (h.it.k === "post" && drag.zone === "move") { const pq = M.posts[h.it.i]; drag.gp0 = nearestGrab([pq.x, pq.y, pq.x + pq.w, pq.y + pq.d], h.p); drag.refs = []; }
    if (h.it.k === "fdim") {   // fasādes mērs: atlasa (Delete dzēš); lineāro mēru var vilkt, lai pārbīdītu līniju (spoks)
      const fd = ((M.projekts || {}).fdims || [])[h.it.i];
      drag = fd && fd.k === "lin" ? { fdmv: true, h, o: fd.o, x0: e.clientX, y0: e.clientY, dv: 0, moved: false } : null;
      if (drag) document.body.style.cursor = fd.o === "h" ? "ns-resize" : "ew-resize";
      return true; }
    document.body.style.cursor = drag.copy ? CPC : h.wall || drag.zone === "move" ? MVC : cur(drag.zone);
    return true;
  };
  // ArchiCAD pipete (Alt+klikšķis) un šļirce (klikšķis): pārnes gan izmērus, gan iestatījumus logiem, durvīm, mēbelēm, stabiem, terasēm un gala logiem
  const PK_SKIP = { win: ["x", "y", "o", "side", "out", "id"], door: ["x", "y", "o", "th", "entry", "side", "hinge", "id"] };
  const PK_TXT = { win: "Logs", door: "Durvis", furn: "Mēbele", gw: "Slīpais logs", post: "Stabs", ter: "Terase" };
  const pkKind = it => (it.k === "tedge" || it.k === "tvert") ? "ter" : it.k;
  const pkIdx = it => (it.k === "tedge" || it.k === "tvert") ? Math.floor(it.i / 100) : it.i;
  const furnInner = f => Array.isArray(f) && f[0] === "_rot" ? f[4] : f;
  function pickObj(k, lvn, i, srcM) {
    const X = srcM || M;
    if (k === "gw") return (X.gableWins || [])[i];
    if (k === "post") return (X.posts || [])[i];
    if (k === "ter") return (X.terraces || [])[i];
    if (k === "furn") return lv(lvn, X).furniture[i];
    return lv(lvn, X)[k === "win" ? "windows" : "doors"][i];
  }
  function pickDesc(k, o) {
    if (!o) return PK_TXT[k] || k;
    if (k === "win") return `Logs (${Math.round(o.len || 0)} × ${Math.round((o.head ?? 2100) - (o.sill ?? 0))} mm)`;
    if (k === "door") return `Durvis (${Math.round(o.w || 0)} × ${Math.round(o.h || 2100)} mm)`;
    if (k === "furn") { const f = furnInner(o); if (!f) return "Mēbele"; if (f[0] === "Ci") return `Mēbele (Ø${Math.round(f[3] || 0)} mm)`; if (f[0] === "shower") return `Duša (${Math.round(f[3] || 0)} × ${Math.round(+f[5] || f[3] || 0)} mm)`; return (typeof f[3] === "number" && typeof f[4] === "number") ? `Mēbele (${Math.round(f[3])} × ${Math.round(f[4])} mm)` : "Mēbele"; }
    if (k === "post") return `Stabs (${Math.round(+o.w || 200)} × ${Math.round(+o.d || +o.w || 200)} mm)`;
    if (k === "gw") return `Slīpais logs (${Math.round(Math.abs((o.u1 || 0) - (o.u0 || 0)))} mm)`;
    if (k === "ter") return `Terase (${Math.round(+o.th || 120)} mm)`;
    return PK_TXT[k] || k;
  }
  function pickInject(h, inject) {
    const k = pkKind(h.it), idx = pkIdx(h.it);
    if (!inject) {
      const obj = pickObj(k, h.it.lv, idx);
      if (!obj) return true;
      const desc = pickDesc(k, obj);
      pick = { k, o: clone(obj), desc };
      pickMode = true; document.body.style.cursor = INJ; post({ t: "pick", pick, on: true });
      post({ t: "hint", text: `Šļirce gatava: ${desc}. Klikšķini uz cita tāda paša elementa, lai uzliktu; Alt+klikšķis paņem citu; Esc beidz.` }); return true;
    }
    if (!pick) { post({ t: "hint", text: "Vispirms turot Alt uzklikšķini uz elementa, lai paņemtu tā izmērus un iestatījumus." }); return true; }
    if (pick.k !== k) { post({ t: "hint", text: `Šļircē ir ${pick.desc || PK_TXT[pick.k]} — tos var uzlikt tikai tāda paša veida elementam (${PK_TXT[pick.k]}).` }); return true; }
    const N = clone(M), src = pick.o, tt = pickObj(k, h.it.lv, idx, N);
    if (!tt) return true;
    if (k === "furn") {
      const sf = furnInner(src), tf = furnInner(tt);
      if (sf && tf && typeof sf[3] === "number" && typeof tf[3] === "number") {
        if (sf[0] === "Ci" && tf[0] === "Ci") {
          tf[3] = sf[3];
        } else if (sf[0] === "shower" && tf[0] === "shower") {
          const sw = +sf[3] || 800, sd = +sf[5] || sw, tw = +tf[3] || 800, td = +tf[5] || tw, cx = tf[1] + tw / 2, cy = tf[2] + td / 2;
          tf[3] = sw; if (sf[4] !== undefined) tf[4] = clone(sf[4]); tf[5] = sd; if (sf[6] !== undefined) tf[6] = clone(sf[6]);
          tf[1] = +(cx - sw / 2).toFixed(1); tf[2] = +(cy - sd / 2).toFixed(1);
          if (Array.isArray(tt) && tt[0] === "_rot") { tt[2] = +cx.toFixed(1); tt[3] = +cy.toFixed(1); }
        } else if (sf[0] !== "Ln" && tf[0] !== "Ln" && typeof sf[4] === "number" && typeof tf[4] === "number") {
          const cx = tf[1] + tf[3] / 2, cy = tf[2] + tf[4] / 2;
          tf[3] = sf[3]; tf[4] = sf[4];
          tf[1] = +(cx - tf[3] / 2).toFixed(1); tf[2] = +(cy - tf[4] / 2).toFixed(1);
          if (Array.isArray(tt) && tt[0] === "_rot") { tt[2] = +cx.toFixed(1); tt[3] = +cy.toFixed(1); }
          if (sf[0] === tf[0]) { for (let j = 5; j < Math.max(sf.length, tf.length); j++) { if (j === 5 && typeof tf[5] === "string" && ["n", "e", "s", "w"].includes(tf[5])) continue; if (sf[j] === undefined) tf.length = Math.min(tf.length, j); else tf[j] = clone(sf[j]); } }
        }
      }
    } else if (k === "gw") {
      const sw = Math.abs((src.u1 || 0) - (src.u0 || 0)), mid = ((tt.u0 || 0) + (tt.u1 || 0)) / 2;
      if (sw >= 200) { const sp = (tt.side === "east" || tt.side === "west") ? N.D : N.W; tt.u0 = +Math.max(T, Math.min(sp - T - sw, mid - sw / 2)).toFixed(1); tt.u1 = +(tt.u0 + sw).toFixed(1); }
      ["z0", "z1", "gap", "kind", "casing", "casingAll"].forEach(f => { delete tt[f]; if (src[f] !== undefined) tt[f] = clone(src[f]); });
    } else if (k === "post") {
      const cx = tt.x + (+tt.w || 200) / 2, cy = tt.y + (+tt.d || +tt.w || 200) / 2;
      ["w", "d", "h", "col", "ral", "tex", "texW", "texRot"].forEach(f => { delete tt[f]; if (src[f] !== undefined) tt[f] = clone(src[f]); });
      tt.x = +(cx - (+tt.w || 200) / 2).toFixed(1); tt.y = +(cy - (+tt.d || +tt.w || 200) / 2).toFixed(1);
    } else if (k === "ter") {
      ["th", "preset", "col", "ral", "tex", "texRot", "texW", "corners", "apb", "up"].forEach(f => { delete tt[f]; if (src[f] !== undefined) tt[f] = clone(src[f]); });
    } else {
      const skip = PK_SKIP[k], lk = k === "win" ? "len" : "w", ak = tt.o === "h" ? "x" : "y", lim = tt.o === "h" ? N.W : N.D;
      const oldMid = (tt[ak] || 0) + (tt[lk] || 0) / 2;
      Object.keys(tt).forEach(f => { if (!skip.includes(f) && src[f] === undefined && ["casing", "casingAll", "kind", "tilt", "sill", "head", "h", "stils", "sprosi", "sprosiV", "color", "col", "colral", "cascol", "casral", "noLeaf", "parts"].includes(f)) delete tt[f]; });
      Object.keys(src).forEach(f => { if (!skip.includes(f)) tt[f] = clone(src[f]); });
      if (tt[lk] > 0) tt[ak] = +Math.max(T, Math.min(lim - T - tt[lk], oldMid - tt[lk] / 2)).toFixed(1);
      if (k === "win" && src.parts && src.parts.length) { const tot = src.parts.reduce((a, p) => a + p.len, 0) || 1; tt.parts = src.parts.map(p => Object.assign(clone(p), { len: Math.round(p.len / tot * tt.len) })); const df = tt.len - tt.parts.reduce((a, p) => a + p.len, 0); tt.parts[tt.parts.length - 1].len += df; }
    }
    sel = { k, i: idx, lv: h.it.lv };
    post({ t: "edit", model: N, sel }); post({ t: "hint", text: `Uzlikti iestatījumi: ${pick.desc || PK_TXT[k]} (vari turpināt klikšķināt uz citiem vai spiest Esc).` }); return true;
  }
  // ---- atveru mēru ķēdes izmērs: klikšķis uz skaitļa, ieraksti jaunu vērtību, Enter. Sprauga (starp malu/logu un logu) bīda blakus logu, loga platums maina loga garumu
  { const SIDE_OF = { n: "north", e: "west", w: "east", s: "south" };
    const segEdit = (txt, host) => {
      const row = host.closest("g[data-dimrow]"); if (!row) return false;
      const key = row.getAttribute("data-dimrow").split(":"), sd = SIDE_OF[key[0]]; if (key[1] !== "o" || !sd) return false;
      const [a0, a1] = txt.getAttribute("data-seg").split(":").map(Number), old = Math.round(a1 - a0), H = sd === "north" || sd === "south", pk = H ? "x" : "y", lim = H ? M.W : M.D;
      const idx = (M.windows || []).map((w, i) => i).filter(i => { const w = M.windows[i]; return (w.o === "h") === H && wSide(M, w) === sd && !w.shape; });
      const near = (u, v) => Math.abs(u - v) <= 2;
      const wi = idx.find(i => near(M.windows[i][pk], a0) && near(M.windows[i][pk] + M.windows[i].len, a1));   // visa atvere = loga platums
      const nxt = idx.find(i => near(M.windows[i][pk], a1)), prv = idx.find(i => near(M.windows[i][pk] + M.windows[i].len, a0));
      if (wi == null && nxt == null && prv == null) { post({ t: "hint", text: "Šo izmēru nevar mainīt (nav tieši saistīts ar vienu logu)." }); return true; }
      const r = txt.getBoundingClientRect(), inp = document.createElement("input"); inp.type = "text"; inp.inputMode = "numeric"; inp.value = String(old);
      inp.style.cssText = `position:fixed;z-index:99999;left:${Math.round(r.left + r.width / 2 - 36)}px;top:${Math.round(r.top + r.height / 2 - 12)}px;width:72px;height:24px;font:600 13px system-ui;text-align:center;border:2px solid #d9480f;border-radius:4px;background:#fff;color:#111;outline:none`;
      let done = false; const close = () => { if (!done) { done = true; inp.remove(); } };
      const apply = () => {
        const v = Math.round(parseFloat(String(inp.value).replace(",", "."))); close(); if (!(v >= 0) || v === old) return;
        const N = clone(M), W = N.windows, dl = v - old; let ok = true;
        if (wi != null) { const w = W[wi], o = w.len; w.len = Math.max(300, v); if (w.parts && w.parts.length === 2) w.parts[1].len = Math.max(200, w.parts[1].len + (w.len - o)); if (w[pk] + w.len > lim - T) { post({ t: "hint", text: "Logs neietilpst sienā." }); ok = false; } }
        else { const w = nxt != null ? W[nxt] : W[prv], sh = nxt != null ? dl : -dl, np = Math.round((w[pk] + sh) * 10) / 10; if (np < T || np + w.len > lim - T) { post({ t: "hint", text: "Logs iznāktu ārpus sienas." }); ok = false; } else w[pk] = np; }
        if (ok) { post({ t: "edit", model: N, sel }); post({ t: "hint", text: "Izmērs mainīts." }); }
      };
      inp.addEventListener("keydown", e => { e.stopPropagation(); if (e.key === "Enter") { e.preventDefault(); apply(); } else if (e.key === "Escape") { e.preventDefault(); close(); } });
      inp.addEventListener("blur", close); inp.addEventListener("mousedown", e => e.stopPropagation());
      document.documentElement.appendChild(inp); inp.focus(); inp.select(); return true;   // ne body: tam ir zoom transform, fixed elements aizmestos
    };
    document.addEventListener("mousedown", e => {
      if (e.button !== 0 || e.altKey || place || pickMode) return;
      for (const t of document.querySelectorAll("svg.a3 g[data-dimrow$=':o'] text[data-seg]")) {
        const r = t.getBoundingClientRect(); if (e.clientX < r.left - 3 || e.clientX > r.right + 3 || e.clientY < r.top - 3 || e.clientY > r.bottom + 3) continue;
        if (segEdit(t, t)) { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); return; }
      }
    }, true); }
  // ---- izvēlēta siena: ierakstīts skaitlis + Enter. Ārsiena: garuma izmaiņa (kustas gals, kuram tuvāk uzklikšķināts); starpsiena: pārbīde. Bultiņas: pārbīde pa 1 / 10 mm
  let wBuf = "";
  function wallDone(N, nsel) {
    if (!N) { post({ t: "hint", text: wallPushInfo && wallPushInfo.blocked ? "Tā nevar: mēbele atduras pret pretējo sienu." : "Tā nevar: kāda telpa kļūtu šaurāka par 600 mm vai mainītos citas sienas biezums." }); return; }
    if (bathFix(N)) { post({ t: "hint", text: (bathBad.length ? [...new Set(bathBad)].join(", ") + ": " : "") + BATHMSG }); return; }
    const w0 = sel && sel.k === "wall" && sel.w, g = (N.W || 0) - (M.W || 0), g2 = (N.D || 0) - (M.D || 0);
    sel = nsel || sel; post({ t: "edit", model: N, sel, resized: 1 });
    if (w0 && w0.ext && (g > 1 || g2 > 1)) {   // [S01] ārsiena izvilkta uz āru zem jumta pārkares: jautā, vai apgriezt ar jumtu vai pagarināt pārkari
      const X = w0.axis === "x", side = X ? (w0.lo <= 0 ? "west" : "east") : (w0.lo <= 0 ? "north" : "south"), d = X ? g : g2, ov0 = ((N.projekts || {}).ov_side || {})[side], ov = ov0 != null ? +ov0 : +((N.jumts || {}).ov) || 0;
      if (ov > 0) { pendTrim = { N, side, d, ov }; post({ t: "ask", id: "wtrim", text: "Siena iziet zem jumta pārkares. Trimot ar jumta pārkari?", opts: ["Jā, trimot ar jumta pārkari", "Nē, netrimot (siena iet līdz pārkares apakšējai slīpajai plaknei)"] }); }
    }
  }
  // mājas izmēra maiņa (Māja → Izmēri): pārvieto austrumu / dienvidu ārsienu; N0 = bez santehnikas pārkārtošanas, N = ar to
  function sizeTry(W, D) {
    let N = M;
    if (W && Math.abs(W - M.W) >= 0.5) N = moveWall({ axis: "x", lo: M.W - T, hi: M.W, ext: true }, W - M.W) || null;
    if (N === M && D && Math.abs(D - M.D) >= 0.5) N = moveWall({ axis: "y", lo: M.D - T, hi: M.D, ext: true }, D - M.D) || null;
    else if (N && D && Math.abs(D - N.D) >= 0.5) { const keep = Object.assign({}, M); Object.keys(M).forEach(k => delete M[k]); Object.assign(M, N);
      const N2 = moveWall({ axis: "y", lo: M.D - T, hi: M.D, ext: true }, D - M.D); Object.keys(M).forEach(k => delete M[k]); Object.assign(M, keep); N = N2; }
    if (!N || N === M) return { err: 1 };
    const N0 = clone(N), bad = bathFix(N);
    return { N, N0, bad, names: bathBad.slice() };
  }
  let pendSize = null;
  addEventListener("message", e => { const a = e.data && e.data.mmAnswer; if (!a || a.id !== "wsize" || !pendSize) return; const h = pendSize; pendSize = null;
    const k = h.map[a.i] || "cancel";
    if (k === "ok") { post({ t: "edit", model: h.ok, sel, resized: 1 }); post({ t: "hint", text: `Izmērs ${h.okV} mm: santehnika izkārtota no jauna.` }); return; }
    if (k === "force") { post({ t: "edit", model: h.N0, sel, resized: 1 }); post({ t: "hint", text: `Izmērs ${h.tgt} mm. Santehnikai nav ${CLR} mm brīvas vietas: sakārto to ar roku (noteikumu pārbaude to rāda).` }); return; }
    post({ t: "edit", model: clone(M), sel }); });
  let pendTrim = null;
  addEventListener("message", e => { const a = e.data && e.data.mmAnswer; if (!a || a.id !== "wtrim" || !pendTrim) return; const h = pendTrim; pendTrim = null; const N2 = clone(h.N); N2.projekts = N2.projekts || {}; N2.projekts.wall_trim = Object.assign({}, N2.projekts.wall_trim); N2.projekts.wall_trim[h.side] = a.i === 0; post({ t: "edit", model: N2, sel }); });
  function wallLen(d) {   // ārsienas garums +d mm: pārbīda šķērsenisko ārsienu kustīgajā galā
    const w = sel.w, X = w.axis === "x", S = X ? M.D : M.W, far = (X ? sel.at[1] : sel.at[0]) >= S / 2, ax = X ? "y" : "x";
    const N = far ? moveWall({ axis: ax, lo: S - T, hi: S, ext: true }, d) : moveWall({ axis: ax, lo: 0, hi: T, ext: true }, -d);
    const at = sel.at.slice(); if (far) at[X ? 1 : 0] += d;
    wallDone(N, Object.assign({}, sel, { at }));
  }
  // pagarināt (+) vai saīsināt (−) sienu izvēlētajā galā: telpas un citas sienas nekustas, pagarinājums ir brīva siena
  // siena pagarinās terasē: atrod terasi (taisnstūra), ar kuru pagarinājums pārklājas
  let pendExt = null;
  function terraceHit(w, far, end, d, X) {
    const R = X ? { x0: w.lo, x1: w.hi, y0: far ? end : end - d, y1: far ? end + d : end } : { y0: w.lo, y1: w.hi, x0: far ? end : end - d, x1: far ? end + d : end };
    for (let ti = 0; ti < (M.terraces || []).length; ti++) {
      const p = M.terraces[ti].poly; if (!p || p.length !== 4) continue;
      const xs = p.map(q => q[0]), ys = p.map(q => q[1]), T = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
      if (Math.min(R.x1, T.x1) - Math.max(R.x0, T.x0) > 20 && Math.min(R.y1, T.y1) - Math.max(R.y0, T.y0) > 20)
        return { ti, R, T, X, far, dEnter: Math.max(0, X ? (far ? T.y0 - end : end - T.y1) : (far ? T.x0 - end : end - T.x1)) };
    }
    return null;
  }
  function trimTerrace(N, h) {   // terasi apgriež pret sienas pagarinājumu: mala atkāpjas vai rodas ierobe
    const t = N.terraces[h.ti], { R, T, X, far } = h, A0 = X ? "y0" : "x0", A1 = X ? "y1" : "x1", B0 = X ? "x0" : "y0", B1 = X ? "x1" : "y1";
    const a0 = T[A0], a1 = T[A1], b0 = T[B0], b1 = T[B1], rb0 = Math.max(R[B0], b0), rb1 = Math.min(R[B1], b1), mk = (A, B) => X ? [B, A] : [A, B];
    const enterMin = far, e = enterMin ? Math.min(R[A1], a1) - a0 : a1 - Math.max(R[A0], a0), sg = enterMin ? 1 : -1, ae = enterMin ? a0 : a1, ao = enterMin ? a1 : a0;
    if (rb0 <= b0 + 1 && rb1 >= b1 - 1) { const na = enterMin ? Math.min(R[A1], a1) : Math.max(R[A0], a0); t.poly = [mk(na, b0), mk(na, b1), mk(ao, b1), mk(ao, b0)]; }   // pagarinājums šķērso visu terases platumu: mala atkāpjas
    else if (e < Math.abs(a1 - a0) - 1) t.poly = [mk(ae, b0), mk(ae, rb0), mk(ae + sg * e, rb0), mk(ae + sg * e, rb1), mk(ae, rb1), mk(ae, b1), mk(ao, b1), mk(ao, b0)].map(q => q.map(v => +v.toFixed(1)));
    else post({ t: "hint", text: "Terase pārāk šaura, lai to apgrieztu; apgriez to ar punktiem." });
    if (t.posts) delete t.posts;
  }
  addEventListener("message", e => { const a = e.data && e.data.mmAnswer; if (!a || a.id !== "wext" || !pendExt || !sel || sel.k !== "wall") return;
    const h = pendExt; if (a.i === 0) { if (h.dEnter < 50) post({ t: "hint", text: "Siena jau pieskaras terasei." }); else wallExtend(h.dEnter, "wall"); }
    else if (a.i === 1) wallExtend(h.d, "ter"); });
  let endPick = false;
  function selEndHit(e) {   // izvēlētās sienas gala rokturis (oranžais kvadrāts) ekrāna pikseļos
    const w = sel.w, bl = blocks().find(b => b.type === "plan" && b.lv === sel.lv); if (!w || !bl) return null;
    const X = w.axis === "x", S = X ? M.D : M.W, a = w.ext ? 0 : (w.v0 != null ? w.v0 : T), b = w.ext ? S : (w.v1 != null ? w.v1 : S - T), far = (X ? sel.at[1] : sel.at[0]) >= (a + b) / 2, en = far ? b : a, c = (w.lo + w.hi) / 2, m = bl.g.getScreenCTM(); if (!m) return null;
    const q = new DOMPoint(X ? c : en, X ? en : c).matrixTransform(m);
    return Math.hypot(q.x - e.clientX, q.y - e.clientY) < 11 ? { bl, w, X, far, e: en } : null;   // [MM] magnēts: rokturis "pievelk" kursoru 11 px rādiusā
  }
  function selFar() { const w = sel.w, X = w.axis === "x", S = X ? M.D : M.W, a = w.ext && !w.poly ? 0 : (w.v0 != null ? w.v0 : T), b = w.ext && !w.poly ? S : (w.v1 != null ? w.v1 : S - T); return (X ? sel.at[1] : sel.at[0]) >= (a + b) / 2; }
  function wallSpan(w) { const X = w.axis === "x", S = X ? M.D : M.W; return [w.ext && !w.poly ? 0 : (w.v0 != null ? w.v0 : T), w.ext && !w.poly ? S : (w.v1 != null ? w.v1 : S - T)]; }
  function joinExt(P, Q) {   // cik pagarināt sienas P galu līdz sienai Q: T savienojumā līdz tuvākajai Q virsmai, stūrī (L) līdz tālākajai
    const [a, b] = wallSpan(P), [qa, qb] = wallSpan(Q), cov = qa <= P.lo + 1 && qb >= P.hi - 1, c = (P.lo + P.hi) / 2, X = P.axis === "x";
    let e, d;
    if (Q.lo >= b - 1) { e = b; d = (cov ? Q.lo : Q.hi) - b; }
    else if (Q.hi <= a + 1) { e = a; d = a - (cov ? Q.hi : Q.lo); }
    else return null;
    return d > 0.5 ? { at: X ? [c, e] : [e, c], d } : null;
  }
  // [MM] divas kolineāras sienas ar nelielu šķērsnobīdi -> viena taisna siena: otrā (Shift+klikšķis) pārbīdās pret pirmās (atlasītās) viduslīniju
  function wallAlignInfo(A, B) {
    if (A.axis !== B.axis) return null;
    if (A.ext || B.ext) return { err: "Ārsienu ar citu sienu vienā līnijā nesaliek. Izvēlies divas starpsienas." };
    const [a0, a1] = wallSpan(A), [b0, b1] = wallSpan(B), d = +(((A.lo + A.hi) - (B.lo + B.hi)) / 2).toFixed(1);
    if (Math.min(a1, b1) - Math.max(a0, b0) > 50) return { err: "Šīs sienas iet blakus viena otrai, nevis vienā līnijā. Savienot var sienas, kas turpina viena otru." };
    if (Math.abs(d) > 600) return { err: "Sienu nobīde ir " + Math.abs(Math.round(d)) + " mm: pārāk liela, lai tās uzskatītu par vienu sienu." };
    return { d };
  }
  function wallAlign(A, B) {
    const r = wallAlignInfo(A, B);
    if (r.err) { post({ t: "hint", text: r.err }); return; }
    if (Math.abs(r.d) < 0.5) { post({ t: "hint", text: "Sienas jau ir vienā līnijā." }); return; }
    const N = moveWall(B, r.d) || moveWall(B, r.d, M, true);
    if (!N) { post({ t: "hint", text: "Otro sienu pārbīdīt nevar: blakus telpa kļūtu par šauru vai mainītos citu sienu biezums." }); return; }
    sel = { k: "wall", i: A.axis + ":" + Math.round(A.lo), lv: sel.lv, w: A, at: sel.at };
    post({ t: "edit", model: N, sel, resized: 1 });
    post({ t: "hint", text: "Sienas apvienotas vienā līnijā (otrā pārbīdīta par " + Math.abs(Math.round(r.d)) + " mm pret pirmo)." });
  }
  function lineSpan(w) {   // starpsienas visa līnija (pāri T/X mezgliem), kurā ir atlasītais posms
    if (!w || w.ext || w.free != null || w.v0 == null) return w;
    const ch = wallChains(linePairs(w.axis, w.lo, w.hi), true).find(q => q[0] <= w.v1 + 1 && q[1] >= w.v0 - 1);
    return ch ? Object.assign({}, w, { v0: Math.min(w.v0, ch[0]), v1: Math.max(w.v1, ch[1]) }) : w;
  }
  // [MM] divas brīvās starpsienas perpendikulāri: L stūrī abas līdz otras tālākajai virsmai (pilns stūris), T mezglā līdz tuvākajai virsmai
  function freeJoin(ia, ib) {
    const N = clone(M), F = N.freeWalls || [], A = F[ia], B = F[ib]; if (!A || !B || A[4] === B[4]) return false;
    const geo = f => { const v = f[4] === "v"; return { v, c: v ? f[0] + f[2] / 2 : f[1] + f[3] / 2, h: (v ? f[2] : f[3]) / 2, s0: v ? f[1] : f[0], s1: v ? f[1] + f[3] : f[0] + f[2] }; };
    const ga = geo(A), gb = geo(B), R = 600;
    const fit = (f, g, q) => {   // sienas f gals pie sienas q
      const near0 = Math.abs(g.s0 - q.c) <= Math.abs(g.s1 - q.c), e = near0 ? g.s0 : g.s1; if (Math.abs(e - q.c) > R + q.h) return false;
      if (g.c < q.s0 - R || g.c > q.s1 + R) return false;
      const corner = Math.min(Math.abs(q.s0 - g.c), Math.abs(q.s1 - g.c)) <= g.h + R && !(g.c > q.s0 + g.h + R && g.c < q.s1 - g.h - R), sg = near0 ? -1 : 1, t = q.c + sg * (corner ? q.h : -q.h);
      const k = g.v ? 1 : 0, L = g.v ? 3 : 2; if (near0) { const e1 = f[k] + f[L]; f[k] = +t.toFixed(1); f[L] = +(e1 - t).toFixed(1); } else f[L] = +(t - f[k]).toFixed(1);
      return f[L] > 50; };
    const ok1 = fit(A, ga, gb), ok2 = fit(B, gb, ga); if (!ok1 && !ok2) return false;
    let msg = "Sienas savienotas.";
    { // X mezgls: ja otrpus šķērssienas ir paralēla siena ar nelielu nobīdi (≤ 150 mm), pagarināto izlīdzina ar to
      for (const [f, q] of [ok1 ? [A, gb] : null, ok2 ? [B, ga] : null].filter(Boolean)) { const g = geo(f), k = g.v ? 0 : 1, th = g.v ? f[2] : f[3];
        const o = F.find(w => w !== f && w[4] === f[4] && Math.abs((g.v ? w[2] : w[3]) - th) < 2 && (() => { const h = geo(w), d = Math.abs(h.c - g.c); const band = v => v >= q.c - q.h - 3 && v <= q.c + q.h + 3, hl = (h.s0 + h.s1) / 2 < q.c, gl = (g.s0 + g.s1) / 2 < q.c;
          return d >= .5 && d <= 150 && hl !== gl && (hl ? band(h.s1) : band(h.s0)); })());
        if (o) { const d = +(geo(o).c - g.c).toFixed(1); f[k] = +(f[k] + d).toFixed(1); msg = "Sienas savienotas krustā (siena izlīdzināta par " + Math.abs(Math.round(d)) + " mm)."; break; } }
    }
    refitZones(N, M);
    post({ t: "edit", model: N, sel: null, resized: 1 }); post({ t: "hint", text: msg }); sel = null; return true;
  }
  // [MM] V2: pēc sienu savienošanas zona, kuras laukums mainījies, pielāgojas jaunajai kontūrai (ja laukumā ir tikai viena zona)
  function refitZones(N, B) {
    if (!N.sienas_v2 || !(N.rooms || []).length) return;
    let ca, cb; try { ca = fillComps(N); cb = fillComps(B); } catch (_) { return; }
    const key = R => R.map(q => q.map(v => Math.round(v)).join(",")).sort().join(";"), old = new Set(cb.map(key));
    const inR = (R, x, y) => R.some(q => x >= q[0] - 1 && x <= q[0] + q[2] + 1 && y >= q[1] - 1 && y <= q[1] + q[3] + 1);
    const ctr = rm => { const q = (rm.r || []).slice().sort((a, b) => b[2] * b[3] - a[2] * a[3])[0]; return q ? [q[0] + q[2] / 2, q[1] + q[3] / 2] : null; };
    ca.filter(R => !old.has(key(R))).forEach(R => {
      const hit = N.rooms.map((rm, i) => i).filter(i => { const c = ctr(N.rooms[i]); return c && inR(R, c[0], c[1]); });
      if (hit.length !== 1) return; const i = hit[0]; N.rooms[i].r = R.map(q => q.slice());
      const sa = (N.stampAt || {})[i]; if (sa && !inR(R, sa[0], sa[1])) delete N.stampAt[i];
    });
  }
  function wallJoin() {   // [MM] Savienot sienas: siena + Shift+klikšķis uz otras, labais klikšķis
    if (sel && sel.k === "wall" && sel.w2 && sel.w.free != null && sel.w2.w.free != null && sel.w.axis !== sel.w2.w.axis && freeJoin(sel.w.free, sel.w2.w.free)) return;
    if (sel && sel.k === "wall" && sel.w2 && sel.w.free != null && sel.w2.w.free != null && sel.w.axis === sel.w2.w.axis) {   // [MM] V2: paralēlas brīvās sienas ar nobīdi → otrā izlīdzinās pret pirmo (zonas seko)
      const F = M.freeWalls || [], fa = F[sel.w.free], fb = F[sel.w2.w.free], X = sel.w.axis === "x", c = f => X ? f[0] + f[2] / 2 : f[1] + f[3] / 2;
      if (fa && fb) { const d = +(c(fa) - c(fb)).toFixed(1); if (Math.abs(d) < 0.5) { post({ t: "hint", text: "Sienas jau vienā līnijā." }); return; }
        const N = moveWall(sel.w2.w, d); if (N) { refitZones(N, M); sel = null; post({ t: "edit", model: N, sel: null, resized: 1 }); post({ t: "hint", text: "Sienas izlīdzinātas vienā līnijā (" + Math.abs(Math.round(d)) + " mm)." }); return; } }
    }
    const A = lineSpan(sel && sel.k === "wall" && sel.w), B = lineSpan(sel && sel.w2 && sel.w2.w); if (!A || !B) return;
    if (A.axis === B.axis) { wallAlign(A, B); return; }
    const ja = joinExt(A, B), jb = joinExt(B, A); if (!ja && !jb) { post({ t: "hint", text: "Sienas jau savienotas." }); return; }
    const lvn = sel.lv, M0 = clone(M), out = [], setM = m => { Object.keys(M).forEach(k => delete M[k]); Object.assign(M, clone(m)); }, sw = (w, at) => ({ k: "wall", i: w.axis + ":" + Math.round(w.lo), lv: lvn, w, at: at.map(Math.round) });
    capEd = out;
    try {
      if (ja) { sel = sw(A, ja.at); wallExtend(ja.d, "tiesi"); }
      if (jb) { if (out.length) setM(out[out.length - 1].model); sel = sw(B, jb.at); wallExtend(jb.d, "tiesi"); }
    } finally { capEd = null; setM(M0); }
    const ed = out[out.length - 1]; if (!ed) { sel = sw(A, ja ? ja.at : jb.at); drawSel(); post({ t: "hint", text: "Sienas savienot neizdevās." }); return; }
    let NM = fixOrphans(clone(ed.model)), msg = "Sienas savienotas.";
    { // [MM] krustojums: ja otrpus šķērssienas ir tās pašas virziena siena ar nelielu nobīdi (≤ 150 mm), pagarināto sienu izlīdzina ar to — tīrs X mezgls bez pakāpiena
      const P = ja ? A : jb ? B : null, Q = P === A ? B : A, ew = ed.sel && ed.sel.w;
      if (P && ew && ew.axis === P.axis && ew.v0 != null) {
        const pc = (P.lo + P.hi) / 2, th = P.hi - P.lo;
        const W = mainPartWalls(NM).find(o => o.axis === P.axis && Math.abs(o.hi - o.lo - th) < 2 && Math.abs(o.mid - pc) >= .5 && Math.abs(o.mid - pc) <= 150 &&
          ((Math.abs(o.a - Q.hi) < 3 && Math.abs(ew.v1 - Q.lo) < 3) || (Math.abs(o.b - Q.lo) < 3 && Math.abs(ew.v0 - Q.hi) < 3)));
        if (W) { const d = +(W.mid - pc).toFixed(1), N2 = moveWall(Object.assign({}, ew, { lo: P.lo, hi: P.hi }), d, NM) || moveWall(Object.assign({}, ew, { lo: P.lo, hi: P.hi }), d, NM, true);
          if (N2) { NM = fixOrphans(N2); msg = "Sienas savienotas krustā (pagarinātā siena izlīdzināta par " + Math.abs(Math.round(d)) + " mm ar sienu otrā pusē)."; } }
      }
    }
    sel = ed.sel; post({ t: "edit", model: NM, sel, resized: 1 }); post({ t: "hint", text: msg });
  }
  addEventListener("message", e => { if (e.data && e.data.mmWallJoin) wallJoin(); });
  function wallExtend(d, mode) {
    const w = sel.w, X = w.axis === "x", S = X ? M.D : M.W, a = w.ext && !w.poly ? 0 : (w.v0 != null ? w.v0 : T), b = w.ext && !w.poly ? S : (w.v1 != null ? w.v1 : S - T);
    const far = (X ? sel.at[1] : sel.at[0]) >= (a + b) / 2, end = far ? b : a, th = +(w.hi - w.lo).toFixed(1), o = X ? "v" : "h", s = X ? 1 : 0, q = X ? 3 : 2;   // s: sākuma, q: garuma vieta masīvā
    d = +(+d).toFixed(1); if (!d) return;
    if (d > 0 && !mode) { const h = terraceHit(w, far, end, d, X); if (h) { h.d = d; pendExt = h; post({ t: "ask", id: "wext", text: "Siena sasniedz terasi. Ko apgriezt?", opts: ["Apgriezt sienu pret terasi (siena beidzas pie terases)", "Apgriezt terasi pret sienu (terasei ierobe)", "Atcelt"] }); return; } }
    const N = clone(M); N.freeWalls = N.freeWalls || []; let i = w.free;
    if (i == null) {
      const cuts = N.wallCuts = N.wallCuts || [], cc = (w.lo + w.hi) / 2, oc = X ? "v" : "h";
      if (d < 0) {   // saīsināt: izgriež sienas galu (telpas nemainās)
        if (w.ext) { post({ t: "hint", text: "Ārsienu saīsināt nevar. Pagarinājumu (brīvo sienu) var saīsināt." }); return; }
        const n = -d; if (b - a - n < 100) { post({ t: "hint", text: "Siena kļūtu par īsu." }); return; }
        const ci = cuts.findIndex(c => c[0] === oc && Math.abs(c[1] - cc) < 3 && (far ? Math.abs(c[2] - b) < 2 : Math.abs(c[3] - a) < 2));   // jau saīsināta šajā galā: turpina
        if (far) cuts.push([oc, cc, +(b - n).toFixed(1), +(b).toFixed(1)]); else cuts.push([oc, cc, +a.toFixed(1), +(a + n).toFixed(1)]);
        const na = far ? a : a + n, nb = far ? b - n : b, mid = (w.lo + w.hi) / 2;
        const nw = Object.assign({}, w, { v0: na, v1: nb }); sel = { k: "wall", i: nw.axis + ":" + Math.round(nw.lo), lv: sel.lv, w: nw, at: (X ? [mid, far ? nb : na] : [far ? nb : na, mid]).map(Math.round) };
        post({ t: "edit", model: N, sel, resized: 1 }); return;
      }
      const ci = cuts.findIndex(c => c[0] === oc && Math.abs(c[1] - cc) < 3 && (far ? Math.abs(c[2] - b) < 2 : Math.abs(c[3] - a) < 2));   // iepriekš saīsināta siena: vispirms atjauno izgriezto posmu
      if (ci >= 0) {
        const c = cuts[ci], room = c[3] - c[2], k2 = Math.min(d, room); if (far) c[2] = +(c[2] + k2).toFixed(1); else c[3] = +(c[3] - k2).toFixed(1);
        if (c[3] - c[2] < 1) cuts.splice(ci, 1); if (!cuts.length) delete N.wallCuts;
        const nb = far ? b + k2 : b, na = far ? a : a - k2, mid = (w.lo + w.hi) / 2, nw = Object.assign({}, w, { v0: na, v1: nb });
        sel = { k: "wall", i: nw.axis + ":" + Math.round(nw.lo), lv: sel.lv, w: nw, at: (X ? [mid, far ? nb : na] : [far ? nb : na, mid]).map(Math.round) };
        post({ t: "edit", model: N, sel, resized: 1 }); if (d > room + 1) post({ t: "hint", text: "Daļa atjaunota; vairāk pagarināt var no jaunās sienas gala." }); return;
      }
      if (!N.wallCuts.length) delete N.wallCuts;
      i = N.freeWalls.findIndex(f => f[4] === o && Math.abs(f[X ? 0 : 1] - w.lo) < 1 && Math.abs(f[X ? 2 : 3] - th) < 1 && Math.abs((far ? f[s] : f[s] + f[q]) - end) < 2);   // jau pagarināta: turpina to pašu
      if (i < 0 && !w.ext) {   // [MM] starpsienas pagarināšana mājas iekšpusē: vispirms īsta starpsiena (vienots posms ar pareizu biezumu un telpu sadalījumu)
        const tgt = +(far ? end + d : end - d).toFixed(1), inH = tgt >= -10 && tgt <= S + 10;
        if (inH) {
          const tgt2 = Math.max(T, Math.min(S - T, tgt)), N2 = clone(M);
          const rE = moveWallEnd(N2, Object.assign({}, w, { endIdx: far ? 1 : 0 }), end, tgt2, (a + b) / 2, th, mode === "tiesi");
          if (!rE.err) {
            const nm = fixOrphans(rE.N || N2), na = Math.max(T, far ? a : Math.min(a, tgt2)), nb = Math.min(S - T, far ? Math.max(b, tgt2) : b);
            const nw = Object.assign({}, w, { v0: +na.toFixed(1), v1: +nb.toFixed(1) });
            sel = { k: "wall", i: nw.axis + ":" + Math.round(nw.lo), lv: sel.lv, w: nw, at: (X ? [cc, far ? nb : na] : [far ? nb : na, cc]).map(Math.round) };
            post({ t: "edit", model: nm, sel, resized: 1 }); return;
          }
        }
      }
      if (i < 0) { N.freeWalls.push((X ? [w.lo, end, th, 0, o] : [end, w.lo, 0, th, o]).concat(w.ext ? [] : ["i"])); i = N.freeWalls.length - 1; }   // "i" = starpsienas pagarinājums (plānā kā starpsiena, fasādēs neredzams)
    }
    const f = N.freeWalls[i]; if (!f) return;
    const nl = +(f[q] + d).toFixed(1);
    // [MM] durvis šajā starpsienā seko sienas garumam (EZIZ 2026-12-30): ja vairs neietilpst, pabīda uz atlikušo posmu; ja posms par īsu, izdzēš
    const pk = X ? "x" : "y", ak = X ? "y" : "x", k = X ? 0 : 1, a0 = f[s], a1 = f[s] + f[q];
    const mine = (N.doors || []).filter(dr => dr.o === o && Math.abs(dr[pk] - f[k]) <= 5 && Math.min(dr[ak] + (dr.w || 0), a1) - Math.max(dr[ak], a0) > 10);
    const dropDoors = L => { if (!L.length) return; N.doors = N.doors.filter(dr => !L.includes(dr)); post({ t: "hint", text: "Durvis izdzēstas: atlikušajā sienā tās neietilpst (Ctrl+Z atgriež)." }); };
    if (nl < 100) { if (w.free == null) return; dropDoors(mine); N.freeWalls.splice(i, 1); sel = null; post({ t: "edit", model: N, sel: null }); return; }
    if (!far) f[s] = +(f[s] - d).toFixed(1);
    f[q] = nl;
    if (d < 0) dropDoors(mine.filter(dr => {
      const lo = f[s], hi = f[s] + f[q], W = dr.w || 0;
      if (dr[ak] >= lo - 1 && dr[ak] + W <= hi + 1) return false;   // joprojām ietilpst
      if (hi - lo < W + 100) return true;
      dr[ak] = +Math.max(lo + 50, Math.min(dr[ak], hi - W - 50)).toFixed(1); return false;
    }));
    const c = X ? f[0] + f[2] / 2 : f[1] + f[3] / 2, e = far ? f[s] + f[q] : f[s];
    const at = X ? [c, e] : [e, c], nw = X ? { axis: "x", lo: f[0], hi: f[0] + f[2], v0: f[1], v1: f[1] + f[3], free: i } : { axis: "y", lo: f[1], hi: f[1] + f[3], v0: f[0], v1: f[0] + f[2], free: i };
    sel = { k: "wall", i: nw.axis + ":" + Math.round(nw.lo), lv: sel.lv, w: nw, at: at.map(Math.round) };
    if (mode === "ter" && pendExt) { trimTerrace(N, pendExt); pendExt = null; }
    post({ t: "edit", model: N, sel, resized: 1 });
  }
  // [MM] iekšējā mērķēde: klikšķis uz telpas mēra atlasa posmu; pēc noklusējuma kustas starpsiena (nevis ārsiena), bet abas puses var pārslēgt panelī
  function idimSegAt(lvn, i, p) {
    const d = (idims(lvn) || [])[i]; if (!d || lvn === "loft") return null;
    const X = d[0] === "x", at = d[1], al = X ? p[0] : p[1], iv = [];
    (M.rooms || []).forEach((rm, ri) => rm.r.forEach(q => { if (X ? q[1] < at && q[1] + q[3] > at : q[0] < at && q[0] + q[2] > at) iv.push(X ? [q[0], q[0] + q[2], ri] : [q[1], q[1] + q[3], ri]); }));
    iv.sort((a, b) => a[0] - b[0]); const hit = [];
    iv.forEach(c => { const l = hit.find(h2 => h2[2] === c[2] && c[0] <= h2[1] + 60 && c[1] >= h2[0] - 60); if (l) { l[0] = Math.min(l[0], c[0]); l[1] = Math.max(l[1], c[1]); } else hit.push(c.slice()); });
    const s = hit.find(h2 => al >= h2[0] && al <= h2[1]);
    return s ? { a: +s[0].toFixed(1), b: +s[1].toFixed(1) } : null;
  }
  function idimWall(axis, edge, side, at, Mm = M) {
    const M = Mm, X = axis === "x", S = X ? M.W : M.D;
    const R = rects("main", M); let fb = null;
    if (!M.sienas_v2) for (const r1 of R) for (const r2 of R) {
      const g0 = X ? r1[2] : r1[3], g1 = X ? r2[0] : r2[1];
      if (g1 - g0 < 50 || g1 - g0 > 320) continue;
      if (side === "lo" ? Math.abs(g1 - edge) > 4 : Math.abs(g0 - edge) > 4) continue;
      const v0 = X ? Math.max(r1[1], r2[1]) : Math.max(r1[0], r2[0]), v1 = X ? Math.min(r1[3], r2[3]) : Math.min(r1[2], r2[2]);
      if (v1 - v0 < 50) continue;
      const cand = { axis, lo: +g0.toFixed(1), hi: +g1.toFixed(1), v0: +v0.toFixed(1), v1: +v1.toFixed(1) };
      if (at >= v0 - 60 && at <= v1 + 60) return cand;
      if (!fb) fb = cand;
    }
    for (let fi = 0; fi < (M.freeWalls || []).length; fi++) {
      const f = M.freeWalls[fi]; if (!f || f[4] !== (X ? "v" : "h")) continue;
      const lo = X ? f[0] : f[1], hi = lo + (X ? f[2] : f[3]);
      if (side === "lo" ? Math.abs(hi - edge) > 4 : Math.abs(lo - edge) > 4) continue;
      const v0 = X ? f[1] : f[0], v1 = v0 + (X ? f[3] : f[2]);
      if (v1 - v0 < 50) continue;
      const cand = { axis, lo: +lo.toFixed(1), hi: +hi.toFixed(1), v0: +v0.toFixed(1), v1: +v1.toFixed(1), free: fi };
      if (at >= v0 - 60 && at <= v1 + 60) return cand;
      if (!fb) fb = cand;
    }
    if (fb) return fb;
    if (side === "lo" && edge <= T + 4) return { axis, lo: 0, hi: T, ext: true };
    if (side === "hi" && edge >= S - T - 4) return { axis, lo: +(S - T).toFixed(1), hi: S, ext: true };
    if (M.poly && M.poly.length > 4) {
      const P = M.poly, n = P.length;
      for (let i = 0; i < n; i++) {
        const p1 = P[i], p2 = P[(i + 1) % n], ok = X ? p1[0] === p2[0] : p1[1] === p2[1]; if (!ok) continue;
        const c = X ? p1[0] : p1[1], u0 = Math.min(X ? p1[1] : p1[0], X ? p2[1] : p2[0]), u1 = Math.max(X ? p1[1] : p1[0], X ? p2[1] : p2[0]);
        if (at < u0 - 60 || at > u1 + 60) continue;
        const mid = (u0 + u1) / 2, inside = X ? inPoly([c + 5, mid], P) : inPoly([mid, c + 5], P), lo = inside ? c : c - T, hi = inside ? c + T : c;
        if (side === "lo" ? Math.abs(hi - edge) < 4 : Math.abs(lo - edge) < 4) return { axis, lo, hi, v0: u0, v1: u1, ext: true, poly: true };
      }
    }
    const pt = side === "hi" ? (X ? [edge + 40, at] : [at, edge + 40]) : (X ? [edge - 40, at] : [at, edge - 40]), w = wallAt("main", pt);
    return w && w.axis === axis ? w : null;
  }
  function idimSides(lvn, i, seg) {
    const d = (idims(lvn) || [])[i]; if (!d || !seg) return { lo: null, hi: null };
    const wLo = idimWall(d[0], seg.a, "lo", d[1]), wHi = idimWall(d[0], seg.b, "hi", d[1]);
    return { lo: wLo ? (wLo.ext ? "ext" : "int") : null, hi: wHi ? (wHi.ext ? "ext" : "int") : null };
  }
  function idimDefSide(w) {
    if (!w) return "hi";
    if (w.lo === "int" && w.hi !== "int") return "lo";
    if (w.hi === "int" && w.lo !== "int") return "hi";
    return "hi";
  }
  function parseIdimVal(raw, old) {
    const s = String(raw || "").trim().replace(/,/g, ".").replace(/−/g, "-").replace(/\s+/g, "");
    if (!s) return NaN;
    if (/^[+-]\d+(\.\d+)?$/.test(s)) return Math.round(old + parseFloat(s));
    const v = parseFloat(s);
    return isFinite(v) ? Math.round(v) : NaN;
  }
  function erowName(er) {   // [MM] zonas nosaukums tieši eksplikācijas rindā
    const i = +er.dataset.erow, lvn = er.dataset.elv || "main", rm = (lv(lvn, M).rooms || [])[i]; if (!rm) return;
    document.querySelectorAll("input.mm-idim-ed").forEach(x => x.remove());
    const r = er.getBoundingClientRect(), inp = document.createElement("input"); inp.type = "text"; inp.className = "mm-idim-ed"; inp.value = rm.n || "";
    inp.title = "Zonas nosaukums: Enter saglabā, Esc atceļ";
    inp.style.cssText = `position:fixed;z-index:99999;left:${Math.round(r.left + r.width * .09)}px;top:${Math.round(r.top + r.height / 2 - 12)}px;width:${Math.max(120, Math.round(r.width * .68))}px;height:24px;font:13px system-ui;border:2px solid ${ACC};border-radius:4px;background:#fff;color:#111;outline:none;padding:0 6px`;
    let done = false; const close = () => { if (!done) { done = true; inp.remove(); } };
    const go = () => { const v = inp.value.trim(); close(); if (v && v !== rm.n) { const N = clone(M); lv(lvn, N).rooms[i].n = v; sel = { k: "stamp", i, lv: lvn }; post({ t: "edit", model: N, sel }); } };
    inp.addEventListener("keydown", e => { e.stopPropagation(); if (e.key === "Enter") { e.preventDefault(); go(); } else if (e.key === "Escape") { e.preventDefault(); close(); } });
    inp.addEventListener("blur", go); inp.addEventListener("mousedown", e => e.stopPropagation()); inp.addEventListener("pointerdown", e => e.stopPropagation());
    document.documentElement.appendChild(inp); inp.focus(); inp.select();
  }
  function idimInline(txt) {
    if (!txt || !sel || sel.k !== "idim" || !sel.seg) return;
    document.querySelectorAll("input.mm-idim-ed").forEach(x => x.remove());
    const old = Math.round(sel.seg.b - sel.seg.a), r = txt.getBoundingClientRect(), inp = document.createElement("input");
    inp.type = "text"; inp.inputMode = "decimal"; inp.className = "mm-idim-ed"; inp.value = String(old);
    inp.title = "Ieraksti jaunu mēru (piem. 2500) vai +N / −N un Enter; virzienu maini panelī";
    inp.style.cssText = `position:fixed;z-index:99999;left:${Math.round(r.left + r.width / 2 - 42)}px;top:${Math.round(r.top + r.height / 2 - 12)}px;width:84px;height:24px;font:600 13px system-ui;text-align:center;border:2px solid #d9480f;border-radius:4px;background:#fff;color:#111;outline:none;box-shadow:0 2px 8px rgba(0,0,0,.2)`;
    let done = false; const close = () => { if (!done) { done = true; inp.remove(); } };
    const go = () => { const v = parseIdimVal(inp.value, old); close(); if (isFinite(v) && v !== old) idimSet(v, sel.side || "hi"); };
    inp.addEventListener("keydown", e => { e.stopPropagation(); if (e.key === "Enter") { e.preventDefault(); go(); } else if (e.key === "Escape") { e.preventDefault(); close(); } });
    inp.addEventListener("blur", close); inp.addEventListener("mousedown", e => e.stopPropagation()); inp.addEventListener("pointerdown", e => e.stopPropagation());
    document.documentElement.appendChild(inp); inp.focus(); inp.select();
  }
  // telpas platība: ieraksta m², izvēlas, uz kuru pusi aug (siena pabīdās) vai proporcionāli (→ un ↓)
  const roomA = (X, i) => ((X.rooms || [])[i] || { r: [] }).r.reduce((s_, q) => s_ + (q ? q[2] * q[3] : 0), 0);
  function roomGrow(B, i, dir, dA, noExt) {
    const rm = B.rooms[i], R = rm.r.filter(Boolean).map(q => [q[0], q[1], q[0] + q[2], q[1] + q[3]]);
    const X = dir === "e" || dir === "w", hi = dir === "e" || dir === "s", axis = X ? "x" : "y";
    const edge = hi ? Math.max(...R.map(q => X ? q[2] : q[3])) : Math.min(...R.map(q => X ? q[0] : q[1]));
    const ER = R.filter(q => Math.abs((X ? (hi ? q[2] : q[0]) : (hi ? q[3] : q[1])) - edge) < 1).map(q => X ? [q[1], q[3]] : [q[0], q[2]]);
    const ws = [];
    ER.forEach(([a, b]) => { for (let at = a + 25; at < b; at += 50) {
      const w = idimWall(axis, edge, hi ? "hi" : "lo", at, B); if (!w) continue;
      if (!w.ext && (at < w.v0 - 1 || at > w.v1 + 1)) continue;
      if (!ws.some(q => Math.abs(q.lo - w.lo) < 1 && q.v0 === w.v0 && q.free === w.free)) ws.push(w); } });
    if (!ws.length) return null;
    {   // vienas līnijas posmi (piem. pret divām telpām) = viens posms, apgriezts līdz šīs telpas malai: aug tikai šī telpa, kaimiņš kļūst L formas
      const e0 = Math.min(...ER.map(q => q[0])), e1 = Math.max(...ER.map(q => q[1])), by = {};
      ws.forEach(w => { const k = w.free != null ? "f" + w.free : w.ext ? "ext" + w.lo : String(Math.round(w.lo)); if (!by[k]) by[k] = Object.assign({}, w); else if (!w.ext && w.free == null) { by[k].v0 = Math.min(by[k].v0, w.v0); by[k].v1 = Math.max(by[k].v1, w.v1); } });
      ws.length = 0; Object.values(by).forEach(w => { if (!w.ext && w.free == null) { w.v0 = Math.max(w.v0, e0); w.v1 = Math.min(w.v1, e1); } ws.push(w); });
    }
    const ov = w => ER.reduce((s_, [a, b]) => s_ + Math.max(0, Math.min(b, w.ext || w.v1 == null ? b : w.v1) - Math.max(a, w.ext || w.v0 == null ? a : w.v0)), 0);
    if (noExt && ws.some(w => w.ext)) return null;
    const L = ws.reduce((s_, w) => s_ + ov(w), 0); if (L < 100) return null;
    const d = +(dA / L).toFixed(1); if (Math.abs(d) < 1) return B;
    let N = B;
    for (const w of ws) { N = moveWall(w, hi ? d : -d, N, true); if (!N) return null; }
    return N;
  }
  function roomArea(i, m2, dir) {
    if (!(m2 > 0)) return;
    const cur = roomA(M, i), tgt = m2 * 1e6; if (Math.abs(tgt - cur) < 5000) return;
    let N;
    if (dir === "scale") {   // proporcionāli: pa vienai sienai katrā virzienā, starpsienas priekšroka (māja nemainās)
      const k = Math.sqrt(tgt / cur), g1 = (B, d1, d2, dA) => roomGrow(B, i, d1, dA, true) || roomGrow(B, i, d2, dA, true) || roomGrow(B, i, d1, dA);
      const N1 = g1(M, "e", "w", cur * k - cur); N = N1 && g1(N1, "s", "n", tgt - roomA(N1, i));
    }
    else N = roomGrow(M, i, dir, tgt - cur);
    if (!N) { post({ t: "hint", text: "Platību neizdevās mainīt: šajā pusē siena nav atrasta vai blakus telpa kļūtu par šauru (min " + MIN_ROOM_WIDTH_MM + " mm)." }); post({ t: "sel", sel }); return; }
    wallDone(N, sel);
    post({ t: "hint", text: "Telpas platība: " + (roomA(N, i) / 1e6).toFixed(2).replace(".", ",") + " m²." + (N.W !== M.W || N.D !== M.D ? " Pabīdīta ārsiena: mājas izmērs tagad " + Math.round(N.W) + " × " + Math.round(N.D) + " mm." : "") });
  }
  addEventListener("message", e => { const m = e.data && e.data.mmRoomArea; if (!m || !sel || sel.k !== "stamp" || sel.lv === "loft") return; roomArea(sel.i, +m.m2, m.dir); });
  function idimSet(len, side) {
    if (!sel || sel.k !== "idim" || !sel.seg) { post({ t: "hint", text: "Uzklikšķini uz telpas mēra skaitļa (piem. 2419), lai to mainītu." }); return; }
    const d = idims(sel.lv)[sel.i], at = d[1], { a, b } = sel.seg, delta = +(Math.round(len) - (b - a)).toFixed(1);
    if (!delta || !(len >= 300)) return;
    side = side || sel.side || "hi";
    const w = idimWall(d[0], side === "hi" ? b : a, side, at), shift = side === "hi" ? delta : -delta;
    if (!w) { post({ t: "hint", text: "Šajā pusē siena nav atrasta." }); post({ t: "sel", sel }); return; }
    const origin = w.free == null && w.lo <= 0, N = moveWall(w, shift);
    if (!N) { post({ t: "hint", text: "Sienu nevar pārbīdīt: blakus telpa kļūtu šaurāka par 600 mm vai mainītos citas sienas biezums." }); post({ t: "sel", sel }); return; }
    const seg = side === "hi" ? { a, b: +(b + delta).toFixed(1) } : origin ? { a, b: +(b + delta).toFixed(1) } : { a: +(a - delta).toFixed(1), b };
    wallDone(N, Object.assign({}, sel, { seg, side, walls: sel.walls || idimSides(sel.lv, sel.i, seg) }));
  }
  addEventListener("message", e => { const m = e.data && e.data.mmIdim; if (!m || !sel || sel.k !== "idim") return;
    if (m.seg && !sel.seg) sel = Object.assign({}, sel, { seg: m.seg });
    if (m.side && m.len == null) { sel = Object.assign({}, sel, { side: m.side }); drawSel(); post({ t: "sel", sel }); return; }
    idimSet(+m.len, m.side); });
  function wallSelMoved(S, w, d) {   // [MM] atlase seko pārbīdītajai sienai (citādi sarkanā atzīme paliek vecajā vietā)
    if (!S || S.k !== "wall" || !d || !w || S.w.axis !== w.axis || Math.abs(S.w.lo - w.lo) > 1 || S.w.free != w.free || (w.ext && w.free == null && w.lo <= 0)) return S;
    const nw = Object.assign({}, S.w, { lo: +(S.w.lo + d).toFixed(1), hi: +(S.w.hi + d).toFixed(1) }), at = S.at ? S.at.slice() : S.at; if (at) at[w.axis === "x" ? 0 : 1] = Math.round(at[w.axis === "x" ? 0 : 1] + d);
    return Object.assign({}, S, { w: nw, i: nw.axis + ":" + Math.round(nw.lo), at });
  }
  function wallShift(d) {   // siena pa savu šķērsvirzienu (koordinātu virzienā); ārsienai mainās mājas izmērs
    const w = sel.w, origin = w.free == null && w.lo <= 0, N = moveWall(w.ext && w.free == null ? Object.assign({}, w, { world: true }) : w, d);
    const nw = origin ? w : Object.assign({}, w, { lo: +(w.lo + d).toFixed(1), hi: +(w.hi + d).toFixed(1) });
    wallDone(N, Object.assign({}, sel, { w: nw, i: nw.axis + ":" + Math.round(nw.lo) }));
  }
  // starpsienas biezums (sienas tips): siena paliek savā asī, abu pušu telpas kļūst šaurākas vai platākas; durvju biezums seko
  function wallThick(t) {
    const w = sel.w; if (!w || w.ext || w.free != null || !(t >= 50 && t <= 600)) return;
    const lo = w.lo, hi = w.hi, c = (lo + hi) / 2, nl = +(c - t / 2).toFixed(1), nh = +(c + t / 2).toFixed(1); if (Math.abs((hi - lo) - t) < 1) return;
    const N = clone(M), f = v => v <= lo - 1 || v >= hi + 1 ? v : v < lo + 1 ? nl : v > hi - 1 ? nh : nl + (v - lo) / (hi - lo) * (nh - nl);
    const span = !w.ext && w.v0 != null && w.v1 != null ? { v0: w.v0, v1: w.v1 } : null;
    const cut = span ? splitAtSpan(N, w, span) : [];   // sienas posms: kaimiņtelpa, kas iet garām posmam, kļūst L formas (tikai posma daļa seko sienai)
    mapModel(N, w.axis, f, span);
    if (cut.length) mergeRects(cut);
    [N, N.loft].forEach(L => L && (L.doors || []).forEach(d => { const k = w.axis === "x" ? "x" : "y"; if (d.o === (w.axis === "x" ? "v" : "h") && Math.abs(d[k] - nl) < 1) d.th = t; }));
    const bad = roomsTooNarrow(N, M);
    if (bad) { post({ t: "hint", text: "Tā nevar: kāda telpa kļūtu šaurāka par 600 mm." }); return; }
    stamps(M, N);
    wallDone(N, Object.assign({}, sel, { w: Object.assign({}, w, { lo: nl, hi: nh }), i: w.axis + ":" + Math.round(nl) }));
  }
  function wallKey(e) {
    if (!sel || sel.k !== "wall" || e.ctrlKey || e.metaKey || e.altKey) return false;
    const k = e.key, ext = sel.w.ext, show = () => { drawSel(); post({ t: "hint", text: (endPick ? "Gala pārbīde, mm (− uz rietumiem/ziemeļiem): " : ext && sel.w.free == null ? "Pārbīde, mm: " : "Pagarināt (+) / saīsināt (−), mm: ") + (wBuf || "…") + "   (Enter apstiprina, Esc atceļ)" }); };
    if (/^[0-9]$/.test(k) || ((k === "-" || k === "+") && !wBuf)) { wBuf += k; show(); return true; }
    if (k === "Backspace" && wBuf) { wBuf = wBuf.slice(0, -1); show(); return true; }
    if (k === "Enter" && wBuf) { const v = parseFloat(wBuf); wBuf = ""; const pk = endPick; endPick = false; if (v && pk) wallExtend(selFar() ? v : -v, "tiesi"); else if (v) (ext && sel.w.free == null ? wallShift : wallExtend)(v); else drawSel(); return true; }
    if (k === "Escape" && wBuf) { wBuf = ""; drawSel(); post({ t: "hint", text: "" }); return true; }
    const st = e.shiftKey ? 10 : 1, X = sel.w.axis === "x", dv = X ? { ArrowLeft: -st, ArrowRight: st }[k] : { ArrowUp: -st, ArrowDown: st }[k];
    if (dv) { wallShift(dv); return true; }
    if (/^Arrow/.test(k)) return true;
    if (k === "Delete" || k === "Backspace") {
      const w = sel.w, X = w.axis === "x", padSide = ext && w.free == null ? (X ? (w.lo <= 0 ? "west" : "east") : (w.lo <= 0 ? "north" : "south")) : null, al = X ? sel.at[1] : sel.at[0];
      if (w.free != null || (padSide && (M.wallPad || []).some(q => q.side === padSide && al >= q.a && al <= q.b))) { e.preventDefault(); post({ t: "delete" }); return true; }   // brīvā siena vai izbīdījuma posms: dzēšas
      if (!ext && w.v0 != null) { e.preventDefault(); delSelWall(); return true; }
      post({ t: "hint", text: "Ārsienu dzēst nevar. Garumu maini ar skaitli un Enter." }); return true; }
    return false;
  }
  function delSelWall() {   // atlasīts starpsienas posms: Delete dzēš to pašu posmu kā dzēšgumija (posms līdz krustojumiem)
    if (!sel || sel.k !== "wall" || sel.w.ext || sel.w.free != null || sel.w.v0 == null) return false;
    const w = sel.w, X = w.axis === "x", pairs = linePairs(w.axis, w.lo, w.hi), segs = wallChains(pairs), u = X ? sel.at[1] : sel.at[0];
    let seg = null, bd = 1e9; segs.forEach(q => { const d = u < q[0] ? q[0] - u : u > q[1] ? u - q[1] : 0; if (d < bd) { bd = d; seg = q; } });
    const N = clone(M); let did = 0;
    if (seg) pairs.forEach(q => { const a0 = Math.max(q.v0, seg[0]), b0 = Math.min(q.v1, seg[1]); if (b0 - a0 >= 100 && !cutWall(N, q, a0, b0).err) did++; });
    if (did) { sel = null; post({ t: "edit", model: N, sel: null }); post({ t: "hint", text: "Starpsienas posms dzēsts." }); } else post({ t: "hint", text: "Šo posmu dzēst neizdevās." });
    return true;
  }
  addEventListener("message", e => { if (e.data && e.data.mmWallDel) delSelWall(); });
  // piebūve ziemeļos vai rietumos: māja aug sākuma (0) pusē, viss pārējais pabīdās; spārna malas pēc tam izgriež ārējā lapa
  addEventListener("message", e => { const g = e.data && e.data.mmGrow; if (!g) return;
    const N = moveWall({ axis: g.side === "west" ? "x" : "y", lo: 0, hi: T, ext: true }, -Math.abs(+g.d));
    if (!N) { post({ t: "hint", text: "Piebūvi šajā pusē neizdevās pievienot." }); return; }
    sel = null; post({ t: "edit", model: N, resized: 1, wing: g }); });
  addEventListener("message", e => { if (e.data && e.data.mmDelGrp && sel && sel.more && sel.more.length) delGrp(); });
  addEventListener("message", e => { if (!(e.data && e.data.mmWallTone) || !sel || sel.k !== "wall" || !sel.w.ext) return;   // ārsienas tonis: pārslēdz uz tās pašas sienas atlasi fasādē
    const w = sel.w, X = w.axis === "x", side = X ? (w.lo <= 0 ? "west" : "east") : (w.lo <= 0 ? "north" : "south"), ed = typeof mmFacEdge === "function" && M.poly && M.poly.length > 4 ? mmFacEdge(M, sel.at, T + 100) : null;
    sel = { k: "fsien", side: ed ? ed.side : side, u0: ed ? ed.u0 : 0, u1: ed ? ed.u1 : span(side), lv: "main" }; drawSel(); post({ t: "sel", sel }); });
  addEventListener("message", e => { const m = e.data && e.data.mmWall; if (!m || !sel || sel.k !== "wall") return;
    if (m.end) { const X = sel.w.axis === "x", w = sel.w, S = X ? M.D : M.W, a = w.ext ? 0 : (w.v0 != null ? w.v0 : T), b = w.ext ? S : (w.v1 != null ? w.v1 : S - T), at = sel.at.slice(); at[X ? 1 : 0] = m.end === "hi" ? b : a; sel = Object.assign({}, sel, { at }); drawSel(); post({ t: "sel", sel }); }
    else if (m.size) wallLen(+m.size);
    else if (m.thick) wallThick(+m.thick);
    else if (m.len) { if (sel.w.ext && sel.w.free == null) wallLen(+m.len); else wallExtend(+m.len); }
    else if (m.shift) wallShift(+m.shift); });
  let moveMode = false;
  const SELC = "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='28' height='28' viewBox='0 0 28 28'><path d='M4 2l16 12.5-7 .9 4.2 8.1-3.6 1.8-4.2-8.2L4 22z' fill='%23d9480f' stroke='%23fff' stroke-width='1.4' stroke-linejoin='round'/></svg>\") 4 2, default";
  const MVC = "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 32 32'><g fill='%23e0201b' stroke='%23fff' stroke-width='1.2' stroke-linejoin='round'><path d='M16 2l5 6h-3.4v6.6H24V11l6 5-6 5v-3.6h-6.4V24H21l-5 6-5-6h3.4v-6.6H8V21l-6-5 6-5v3.6h6.4V8H11z'/></g></svg>\") 16 16, move";
  const ERC = "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='26' height='26' viewBox='0 0 40 40'><path d='M26 6l10 10-14 14H12l-6-6z' fill='%23fff' stroke='%23d9480f' stroke-width='3'/><path d='M14 14l10 10' stroke='%23d9480f' stroke-width='3'/></svg>\") 6 24, crosshair";
  addEventListener("pointermove", e => {
    altNow = e.altKey;
    if (zdrag) { zoneMove(e); return; }
    if (place && place.t === "erase") { document.body.style.cursor = ERC; const h = guideHit(e.clientX, e.clientY) >= 0 ? null : hit(e.clientX, e.clientY); hover(h); return; }
    if (place && place.t === "dim" && fdimMove(e)) return;
    if (place && place.t === "dim") { document.body.style.cursor = DIMC; if (place.p0) dimPreview(e.clientX, e.clientY); else dimHover(e.clientX, e.clientY); return; }
    if (place && place.t === "fwall") { fwallPreview(e.clientX, e.clientY); return; }
    if (place && (place.t === "wall" || place.t === "cut")) { wallPreview(e.clientX, e.clientY); return; }
    if (place && place.t === "post") { postPreview(e.clientX, e.clientY); return; }
    if (place && place.t === "rail") { railPreview(e.clientX, e.clientY, e.shiftKey); return; }
    if (place && place.t === "d2") { document.body.style.cursor = "crosshair"; d2Preview(e.clientX, e.clientY, e.shiftKey); return; }
    if (place && place.t === "d2paint") { document.body.style.cursor = "copy"; const h = hit(e.clientX, e.clientY); hover(h && h.it.k === "d2" ? h : null); return; }
    if (place && place.t === "terrace") { place.alt = e.altKey; place.lx = e.clientX; place.ly = e.clientY; terPreview(e.clientX, e.clientY, e.shiftKey); return; }
    if (place && place.t === "apbuve") { apbPreview(e.clientX, e.clientY); return; }
    if (place && place.t === "axis") { axPreview(e.clientX, e.clientY); return; }
    if (place && (place.t === "zone" || place.t === "hpoly")) { zonePreview(e.clientX, e.clientY); return; }
    if (place && place.t === "decor") { decPreview(e.clientX, e.clientY); return; }
    if (place && place.t === "section") { place.lx = e.clientX; place.ly = e.clientY; secPreview(e.clientX, e.clientY); return; }
    if (place && (place.t === "win" || place.t === "gwin" || place.t === "door")) { document.body.style.cursor = toolCur(place.t); winPreview(e.clientX, e.clientY); hover(null); return; }
    if (place && place.t === "guide") { document.body.style.cursor = GDC; drawGuides(guideNow(place, e.clientX, e.clientY, e.shiftKey)); return; }
    if (drag && drag.secd) {
      const m0 = drag.g.getScreenCTM(), sv = drag.g.ownerSVGElement, q0 = sv.createSVGPoint(); q0.x = e.clientX; q0.y = e.clientY; const a = (() => { const r = q0.matrixTransform(m0.inverse()); return [r.x, r.y]; })(), V = drag.o === "v", at = Math.round(a[V ? 0 : 1] / 10) * 10; drag.at = at;
      if (Math.abs(e.clientX - drag.x0) + Math.abs(e.clientY - drag.y0) > 3) drag.moved = true;
      if (drag.moved) { document.querySelectorAll("g.mm-ov .gh").forEach(x => x.remove()); const o = overlay(drag.g), k = Math.abs(m0.a) || 1, g = mk(o, "g", { class: "gh" }), n = V ? M.D : M.W;
        mk(g, "line", V ? { x1: at, y1: -2300, x2: at, y2: n + 2300, stroke: ACC, "stroke-width": 2 / k, "stroke-dasharray": `${6 / k} ${3 / k}` } : { x1: -2300, y1: at, x2: n + 2300, y2: at, stroke: ACC, "stroke-width": 2 / k, "stroke-dasharray": `${6 / k} ${3 / k}` }); }
      return;
    }
    if (drag && drag.fmk) {
      const bl = drag.h.bl, a = toLocal(bl.g, e.clientX, e.clientY), b0 = toLocal(bl.g, drag.x0, drag.y0);
      drag.dx = Math.round((a[0] - b0[0]) / 10) * 10; drag.dy = Math.round((a[1] - b0[1]) / 10) * 10;
      if (e.shiftKey) { if (Math.abs(drag.dx) >= Math.abs(drag.dy)) drag.dy = 0; else drag.dx = 0; }
      if (Math.abs(e.clientX - drag.x0) + Math.abs(e.clientY - drag.y0) > 3) drag.moved = true;
      if (drag.moved) {
        document.querySelectorAll("g.mm-ov .gh").forEach(x => x.remove());
        const o = overlay(bl.g), k = ek(bl), g = mk(o, "g", { class: "gh" }), q = drag.h.it.b;
        if (!drag.ghEls) {   // [UI3] spoks: pats mērs vai fasādes būvasis jaunajā vietā
          const fmg = drag.h.it.i.endsWith(":ax") && bl.g.querySelector('g[data-fm="ax"]');
          if (fmg) { const inv = bl.g.getCTM().inverse(); drag.ghEls = [...fmg.querySelectorAll("line,path,text,circle,ellipse,rect,polygon,polyline")].map(e => [e, inv.multiply(e.getCTM())]); }
          else drag.ghEls = ghostIn(bl, q, bl.g, 30);
        }
        if (drag.ghEls.length) ghostClone(g, drag.ghEls, drag.dx, drag.dy); else rect(g, [q[0] + drag.dx, q[1] + drag.dy, q[2] + drag.dx, q[3] + drag.dy], true, k);
        label(g, q[0] + drag.dx, q[1] + drag.dy - 2.2 / k, `${drag.h.it.i.endsWith(":ax") ? "Būvasis" : "Mērs"}  ·  Δx ${drag.dx}  Δz ${-drag.dy}`, k);
      }
      return;
    }
    if (drag && drag.fdmv) {   // [UI3] lietotāja fasādes mērs: velkot pārbīda mēra līniju (spoks)
      const bl = drag.h.bl, a = toLocal(bl.g, e.clientX, e.clientY), b0 = toLocal(bl.g, drag.x0, drag.y0), H = drag.o === "h";
      drag.dv = H ? Math.round((a[1] - b0[1]) / 10) * 10 : Math.round((a[0] - b0[0]) / 10) * 10;
      if (Math.abs(e.clientX - drag.x0) + Math.abs(e.clientY - drag.y0) > 3) drag.moved = true;
      if (drag.moved) {
        document.querySelectorAll("g.mm-ov .gh").forEach(x => x.remove());
        const o = overlay(bl.g), k = ek(bl), g = mk(o, "g", { class: "gh" }), q = drag.h.it.b;
        if (!drag.ghEls) drag.ghEls = ghostIn(bl, q, bl.g, 30);
        ghostClone(g, drag.ghEls, H ? 0 : drag.dv, H ? drag.dv : 0);
        label(g, q[0] + (H ? 0 : drag.dv), q[1] + (H ? drag.dv : 0) - 2.2 / k, `Mērs  ·  ${H ? (drag.dv < 0 ? "uz augšu " : "uz leju ") : (drag.dv < 0 ? "pa kreisi " : "pa labi ")}${Math.abs(drag.dv)} mm`, k);
      }
      return;
    }
    if (drag && drag.alvl) {
      const bl = drag.h.bl, a = toLocal(bl.g, e.clientX, e.clientY), b0 = toLocal(bl.g, drag.x0, drag.y0);
      drag.dx = Math.round((a[0] - b0[0]) / 10) * 10;
      if (drag.plan) {   // plāna atzīme: brīvi abos virzienos
        drag.dy = Math.round((a[1] - b0[1]) / 10) * 10;
        if (Math.abs(e.clientX - drag.x0) + Math.abs(e.clientY - drag.y0) > 3) drag.moved = true;
        if (drag.moved) { document.querySelectorAll("g.mm-ov .gh").forEach(x => x.remove()); const o = overlay(bl.g), k = ek(bl), g = mk(o, "g", { class: "gh" }), q = drag.h.it.b;
          if (!drag.ghEls) drag.ghEls = ghostIn(bl, q, bl.g, 30);
          ghostClone(g, drag.ghEls, drag.dx, drag.dy); label(g, q[0] + drag.dx, q[1] + drag.dy - 2.2 / k, `Atzīme  ·  Δx ${drag.dx}  Δy ${drag.dy}`, k); }
        return;
      }
      if (Math.abs(e.clientX - drag.x0) > 3) drag.moved = true;
      const wantAll = !!(e.shiftKey || lvlAll);
      if (wantAll !== !drag.one) { drag.one = !wantAll; drag.ghEls = null; drag.snapX = null; }
      if (drag.moved) {
        document.querySelectorAll("g.mm-ov .gh").forEach(x => x.remove());
        const o = overlay(bl.g), k = ek(bl), g = mk(o, "g", { class: "gh" });
        const hid = (M.projekts || {}).lvlHide || [], vis = ((window.__FDL || {})[bl.side] || []).filter(q => !hid.includes(bl.side + ":" + q.key));
        if (drag.one) {   // tikai šī atzīme: pielīp jebkuras citas (arī jau pārbīdītas) atzīmes kolonnai vai bāzes kolonnai
          const tip0 = drag.h.it.b[2] - 130, rawDx = drag.dx;
          const tgts = vis.filter(q => (bl.side + ":" + q.key) !== drag.h.it.i).map(q => q.b[2] - 130);
          tgts.push(tip0 - drag.offOne);   // sākotnējā kolonna (pdx = 0)
          const ctm = bl.g.getScreenCTM(), rad = ctm && ctm.a ? Math.max(80, Math.min(240, 16 / Math.abs(ctm.a))) : 150;
          let best = null, bd = rad + 1;
          if (!e.altKey) tgts.forEach(tx => { const dd = Math.abs((tip0 + rawDx) - tx); if (dd <= rad && dd < bd) { bd = dd; best = tx; } });
          if (best != null) { drag.dx = Math.round(best - tip0); drag.snapX = best; } else { drag.snapX = null; }
          if (!drag.ghEls) drag.ghEls = ghostIn(bl, drag.h.it.b, bl.g, 30);
          if (drag.snapX != null) {   // vertikāla izlīdzināšanas vadlīnija caur visu atzīmju kolonnu
            const ys = vis.flatMap(q => [q.b[1], q.b[3]]).concat([drag.h.it.b[1], drag.h.it.b[3]]);
            mk(g, "line", { x1: drag.snapX, y1: Math.min(...ys) - 180, x2: drag.snapX, y2: Math.max(...ys) + 180, stroke: "#2266d8", "stroke-width": 0.45 / k, "stroke-dasharray": `${2.4 / k} ${1.8 / k}` });
          }
          ghostClone(g, drag.ghEls, drag.dx, 0);
          label(g, drag.h.it.b[0] + drag.dx, drag.h.it.b[1] - 2.2 / k, `Atzīme  ·  ${drag.dx >= 0 ? "→" : "←"} ${Math.abs(drag.dx)} mm${drag.snapX != null ? "  ·  izlīdzināts" : ""}  (Shift: visas kopā)`, k);
          return;
        }
        if (!drag.ghEls) drag.ghEls = vis.flatMap(q => ghostIn(bl, q.b, bl.g, 30));   // [UI3] spoks: visa atzīmju kolonna
        if (drag.ghEls.length) ghostClone(g, drag.ghEls, drag.dx, 0);
        else vis.forEach(q => rect(g, [q.b[0] + drag.dx, q.b[1], q.b[2] + drag.dx, q.b[3]], true, k));
        label(g, drag.h.it.b[0] + drag.dx, drag.h.it.b[1] - 2.2 / k, `Visas atzīmes  ·  ${drag.dx >= 0 ? "→" : "←"} ${Math.abs(drag.dx)} mm`, k);
      }
      return;
    }
    if (drag && drag.tbl) {
      if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 3) drag.moved = true;
      const rawDx = Math.round((e.clientX - drag.x0) * drag.mm * 2) / 2, rawDy = Math.round((e.clientY - drag.y0) * drag.mm * 2) / 2;
      if (drag.moved) {
        const al = tblAlign(drag.sv, drag.g, drag.t0.tx, drag.t0.ty, drag.tw, drag.th, rawDx, rawDy, e.shiftKey, e.altKey);
        drag.dx = al.dx; drag.dy = al.dy; drag.snappedX = al.snappedX; drag.snappedY = al.snappedY;
        drag.g.setAttribute("transform", `translate(${drag.t0.tx + drag.dx} ${drag.t0.ty + drag.dy})` + (drag.t0.k !== 1 ? ` scale(${drag.t0.k})` : ""));
      }
      return;
    }
    if (drag && drag.vizsz) {
      if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 3) drag.moved = true;
      if (drag.moved) {
        const dx = (e.clientX - drag.x0) * drag.mm, dy = (e.clientY - drag.y0) * drag.mm;
        const sx = /e/.test(drag.hd) ? 1 : -1, sy = /s/.test(drag.hd) ? 1 : -1;
        const ax = sx > 0 ? drag.vx0 : drag.vx0 + drag.vw0, ay = sy > 0 ? drag.vy0 : drag.vy0 + drag.vh0;
        const s = Math.max(0.15, 1 + (Math.abs(dx / drag.vw0) >= Math.abs(dy / drag.vh0) ? (dx * sx) / drag.vw0 : (dy * sy) / drag.vh0));
        const vbW = drag.sv.viewBox.baseVal.width || 297, vbH = drag.sv.viewBox.baseVal.height || 420;
        const nw = Math.max(24, Math.min(Math.min(vbW - 32, (vbH - 32) * drag.vr), Math.round(drag.vw0 * s * 2) / 2));
        const nh = +(nw / drag.vr).toFixed(2);
        const nx = sx > 0 ? ax : ax - nw, ny = sy > 0 ? ay : ay - nh;
        drag.nw = nw; drag.nh = nh; drag.nx = nx; drag.ny = ny;
        drag.vg.querySelectorAll("image, rect").forEach(el => {
          el.setAttribute("x", nx); el.setAttribute("y", ny);
          el.setAttribute("width", nw); el.setAttribute("height", nh);
        });
        drag.vg.setAttribute("data-vx", nx); drag.vg.setAttribute("data-vy", ny);
        drag.vg.setAttribute("data-vw", nw); drag.vg.setAttribute("data-vh", nh);
        drawVizHandles();
      }
      return;
    }
    if (drag && drag.blk) {
      if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 3) drag.moved = true;
      let dx = Math.round((e.clientX - drag.x0) * drag.mm * 2) / 2, dy = Math.round((e.clientY - drag.y0) * drag.mm * 2) / 2;
      if (drag.moved) {
        const sv = drag.els[0] && (drag.els[0].g.ownerSVGElement || sheet());
        const b0 = drag.els[0], mK = b0 && /scale\(([-\d.e]+)/.exec(b0.t0.rest || ""), k0 = mK ? +mK[1] : 0;
        if (sv && (drag.key === "plan" || drag.key === "loft") && k0 > 0) {
          const al = vpAlign(sv, drag.key, b0.t0.tx, b0.t0.ty, k0, dx, dy, e.shiftKey, e.altKey);
          dx = al.dx; dy = al.dy; drag.snappedAx = al.snappedAx; drag.snappedRow = al.snappedRow;
        } else if (e.shiftKey) {
          if (Math.abs(dx) >= Math.abs(dy)) dy = 0; else dx = 0;
        }
        drag.dx = dx; drag.dy = dy;
        drag.els.forEach(({ g, t0 }) => g.setAttribute("transform", `translate(${t0.tx + dx} ${t0.ty + dy})${t0.rest}`));
      }
      return;
    }
    if (drag && drag.fblk) {
      const sv = drag.h.bl.g.ownerSVGElement || sheet(), r = sv.getBoundingClientRect(), mm = (sv.viewBox.baseVal.width || 297) / r.width;
      let ds = Math.round((e.clientX - drag.x0) * mm * 2) / 2;
      let dy = window.MODEL_SHEET ? Math.round((e.clientY - drag.y0) * mm * 2) / 2 : 0;
      if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 3) drag.moved = true;
      if (drag.moved) {
        const al = vpAlign(sv, "elev-" + drag.h.bl.side, drag.t0.tx, drag.t0.ty, drag.t0.k, ds, dy, e.shiftKey, e.altKey);
        ds = al.dx; dy = window.MODEL_SHEET ? al.dy : 0;
        drag.snappedAx = al.snappedAx; drag.snappedRow = al.snappedRow;
        drag.ds = ds; drag.dy = dy;
        drag.h.bl.g.setAttribute("transform", `translate(${drag.t0.tx + ds} ${drag.t0.ty + dy}) scale(${drag.t0.k})`);
      }
      return;
    }
    if (drag && drag.sext) {   // izvēlētas sienas gala rokturis: velk uz āru = pagarina (brīva siena), māja nemainās
      const sh = drag.sh, o = overlay(sh.bl.g), k = ek(sh.bl), p = toLocal(sh.bl.g, e.clientX, e.clientY);
      if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 3) drag.moved = true;
      drag.u = r10(snapAx("main", sh.X ? "y" : "x", sh.X ? p[1] : p[0], 150));
      o.querySelectorAll(".gh").forEach(q => q.remove()); if (!drag.moved) return;
      const g = mk(o, "g", { class: "gh" }), d = sh.far ? drag.u - drag.e0 : drag.e0 - drag.u, a = Math.min(drag.e0, drag.u), b = Math.max(drag.e0, drag.u);
      rect(g, sh.X ? [sh.w.lo, a, sh.w.hi, b] : [a, sh.w.lo, b, sh.w.hi], true, k, 0);
      label(g, sh.X ? sh.w.hi : a, sh.X ? a : sh.w.lo - 2.2 / k, (d >= 0 ? "+" : "−") + Math.abs(Math.round(d)) + " mm" + (d < 0 && sh.w.ext && sh.w.free == null ? "  ✕ ārsienu saīsināt nevar" : ""), k); return;
    }
    if (drag && drag.wend) {
      const hw = drag.hw, X = hw.w.axis === "x", p = toLocal(hw.bl.g, e.clientX, e.clientY), o = overlay(hw.bl.g), k = ek(hw.bl);
      if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 3) drag.moved = true;
      drag.u = Math.max(0, Math.min(X ? M.D : M.W, snapAx("main", X ? "y" : "x", X ? p[1] : p[0], 150)));
      o.querySelectorAll(".gh").forEach(q => q.remove()); const g = mk(o, "g", { class: "gh" }), a = Math.min(drag.fixed, drag.u), b = Math.max(drag.fixed, drag.u);
      rect(g, X ? [hw.w.lo, a, hw.w.hi, b] : [a, hw.w.lo, b, hw.w.hi], true, k, 0); let msg = `${Math.round(b - a)} mm`;
      if (Math.abs(drag.u - drag.e0) >= 10) { const rr = moveWallEnd(clone(M), endPair(hw, drag.ix), drag.e0, drag.u, (drag.e0 + drag.fixed) / 2); if (rr.err) msg += "  ✕ " + rr.err; }
      label(g, X ? hw.w.hi : a, X ? a : hw.w.lo - 2.2 / k, msg, k); return;
    }
    if (drag && drag.gi != null) {
      if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 3) drag.moved = true;
      if (drag.moved) { drag.cx = e.clientX; drag.cy = e.clientY; drag.ng = guideAt(drag.gd.o, e.clientX, e.clientY, drag.P); if (drag.gd.o === "s") drag.ng.a = drag.gd.a; drag.over = drag.gd.o === "v" ? e.clientX < RUL : drag.gd.o === "h" ? e.clientY < RUL : false; drawGuides(drag.over ? null : drag.ng); }
      return;
    }
    if (!drag && !place && sel && sel.k === "wall") { let sh = null; try { sh = selEndHit(e); } catch (_) {} if (sh) { document.body.style.cursor = sh.X ? "ns-resize" : "ew-resize"; hover(null); return; } }   // [MM] uz izvēlētās sienas gala roktura kursors mainās
    if (!drag && !place && hovWall && nearHandle(e) >= 0) { document.body.style.cursor = hovWall.w.axis === "x" ? "ns-resize" : "ew-resize"; return; }
    if (!drag && !place) { const zh = zoneHit(e); if (zh) { document.body.style.cursor = zh.h.ax === "x" ? "ew-resize" : "ns-resize"; hover(null); return; } }
    if (!drag && !place) { const gi = guideHit(e.clientX, e.clientY); if (gi >= 0) { document.body.style.cursor = GUIDES()[gi].o === "h" ? "ns-resize" : "ew-resize"; hover(null); return; } }
    if (place && place.t === "bucket") { document.body.style.cursor = e.altKey ? PIC : BKC; const t = bucketTarget(e.clientX, e.clientY); hover(t && !["fas", "ov", "roof"].includes(t.k) ? hit(e.clientX, e.clientY) : null); bktHover(t, e.clientX, e.clientY); return; }
    if (place) { document.body.style.cursor = e.altKey ? PIC : toolCur(place); hover(null); return; }
    if (!drag) {
      if (window.MODEL_SHEET) {
        const vh_ = hitVizHandle(e.clientX, e.clientY);
        if (vh_) { document.body.style.cursor = (vh_.hd === "nw" || vh_.hd === "se") ? "nwse-resize" : "nesw-resize"; hover(null); return; }
      }
      const h = hit(e.clientX, e.clientY);
      const shHov = !h && secElHit(e.clientX, e.clientY);
      document.body.style.cursor = e.altKey ? PIC : pickMode ? INJ : h ? (moveMode ? MVC : h.wall ? SELC : cur(zone(h))) : shHov ? "pointer" : (moveMode ? MVC : SELC); hover(h);   // Alt = pipete (paņemt), šļirces režīms = uzlikt, citādi atlases bulta
      document.querySelectorAll("g.mm-ov .gph").forEach(x => x.remove());
      if (h && h.it.k === "post" && sel && sel.k === "post") { const pq = M.posts[h.it.i], q = nearestGrab([pq.x, pq.y, pq.x + pq.w, pq.y + pq.d], h.p); mk(overlay(h.bl.g), "circle", { class: "gph", cx: q[0], cy: q[1], r: 1.9 / ek(h.bl), fill: ACC, "fill-opacity": 0.35, stroke: ACC, "stroke-width": 0.5 / ek(h.bl) }); }
      return;
    }
    const a = toLocal(drag.h.bl.g, e.clientX, e.clientY), b = toLocal(drag.h.bl.g, drag.x0, drag.y0);
    drag.dx = a[0] - b[0]; drag.dy = a[1] - b[1]; drag.alt = e.altKey; drag.shift = e.shiftKey;
    if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 3) drag.moved = true;
    if (drag.zone === "rot") {
      let g = (Math.atan2(a[1] - drag.c[1], a[0] - drag.c[0]) - drag.a0) * 180 / Math.PI;
      const st = e.shiftKey ? 1 : 15; g = Math.round(g / st) * st; g = ((g % 360) + 540) % 360 - 180; drag.ang = g;
      if (drag.moved) rotGhost(drag); return;
    }
    if (drag.zone === "shh") {
      const f = lv(drag.h.it.lv).furniture[drag.h.it.i];
      drag.sh = shPick(f, a, e.altKey);
      if (drag.moved) shGhost(drag); return;
    }
    if (drag.zone === "kitm") {
      const f = lv(drag.h.it.lv).furniture[drag.h.it.i];
      drag.km = kitPick(f, drag.srcIdx, a);
      if (drag.moved) kitGhost(drag); return;
    }
    if (drag.moved) showGhost(drag, applyC(drag, drag.dx, drag.dy));
    if (drag.moved && drag.gp0 && !drag.nudge) {   // kursors uz punkta ~0,6 s: tas kļūst par atsauci (SketchUp secinājums)
      clearTimeout(drag.dwT); const cp = a.slice();
      drag.dwT = setTimeout(() => {
        if (!drag || !drag.gp0) return;
        const m = drag.h.bl.g.getScreenCTM(), thr = m && m.a ? 14 / Math.abs(m.a) : 140; let bq = null, bd = thr;
        refPoints(drag.h.it.i).forEach(q => { const e = Math.hypot(q[0] - cp[0], q[1] - cp[1]); if (e < bd) { bd = e; bq = q; } });
        if (!bq) return;
        drag.refs = (drag.refs || []).filter(r => r[0] !== bq[0] || r[1] !== bq[1]); drag.refs.push(bq.slice()); if (drag.refs.length > 3) drag.refs.shift();
        post({ t: "hint", text: "Atsauce ņemta (" + Math.round(bq[0]) + ", " + Math.round(bq[1]) + "). Velc tālāk, stabs pielips pie tās x / y līnijām." });
        showGhost(drag, applyC(drag, drag.dx, drag.dy));
      }, 600);
    }
  });
  addEventListener("pointerup", e => {
    if (zdrag) { zoneUp(); return; }
    if (!drag) return;
    if (drag.secd) { const d = drag; drag = null; document.body.style.cursor = ""; document.querySelectorAll("g.mm-ov .gh").forEach(x => x.remove()); if (d.moved && d.at != null) post({ t: "secMove", i: d.i, at: d.at }); else if (!d.moved) secPick(d); return; }
    if (drag.fmk) {
      const d = drag; drag = null; document.body.style.cursor = "";
      document.querySelectorAll("g.mm-ov .gh").forEach(x => x.remove());
      if (!d.moved) return;
      const N = clone(M); N.projekts = N.projekts || {}; N.projekts.fOff = Object.assign({}, N.projekts.fOff);
      const o = [d.off0[0] + d.dx, d.off0[1] + d.dy]; if (o[0] || o[1]) N.projekts.fOff[MP() + d.h.it.i] = o; else delete N.projekts.fOff[MP() + d.h.it.i];
      post({ t: "edit", model: N, sel }); return;
    }
    if (drag.fdmv) {   // [UI3] fasādes lineārā mēra līnija jaunajā vietā (h: augstums at = z, v: at = u)
      const d = drag; drag = null; document.body.style.cursor = "";
      document.querySelectorAll("g.mm-ov .gh").forEach(x => x.remove());
      if (!d.moved || !d.dv) return;
      const N = clone(M), fd = ((N.projekts || {}).fdims || [])[d.h.it.i]; if (!fd) return;
      fd.at = Math.round((fd.o === "h" ? fd.at - d.dv : fd.at + d.dv) * 10) / 10;
      post({ t: "edit", model: N, sel }); return;
    }
    if (drag.alvl) {
      const d = drag; drag = null; document.body.style.cursor = "";
      document.querySelectorAll("g.mm-ov .gh").forEach(x => x.remove());
      if (!d.moved) return;
      if (d.plan || d.one) {   // [MM] viena atzīme: projekts.lvlPos (plānā [dx, dy], fasādē dx gar līmeni)
        const N = clone(M); N.projekts = N.projekts || {}; const LP = N.projekts.lvlPos = Object.assign({}, N.projekts.lvlPos), key = d.plan ? d.h.it.i : MP() + d.h.it.i;
        if (d.plan) { const v = [d.p0[0] + d.dx, d.p0[1] + d.dy]; if (v[0] || v[1]) LP[key] = v; else delete LP[key]; }
        else { const v = Math.round(d.offOne + d.dx); if (v) LP[key] = v; else delete LP[key]; }
        if (!Object.keys(LP).length) delete N.projekts.lvlPos;
        post({ t: "edit", model: N, sel }); return;
      }
      const N = clone(M); N.projekts = N.projekts || {}; N.projekts.lvlOff = Object.assign({}, N.projekts.lvlOff);
      const off = Math.round(d.offCol - d.dx); if (off || d.autoD) N.projekts.lvlOff[MP() + d.h.bl.side] = off; else delete N.projekts.lvlOff[MP() + d.h.bl.side];
      post({ t: "edit", model: N, sel }); return;
    }
    if (drag.tbl) {
      const d = drag; drag = null; document.body.style.cursor = ""; clearVpAlign();
      if (!d.moved) return;
      let ox = Math.round((d.baseX != null ? (d.t0.tx + d.dx - d.baseX) : (d.off0[0] + d.dx)) * 100) / 100;
      let oy = Math.round((d.baseY != null ? (d.t0.ty + d.dy - d.baseY) : (d.off0[1] + d.dy)) * 100) / 100;
      if (!d.snappedX && !d.snappedY && Math.hypot(ox, oy) < 0.3) { ox = 0; oy = 0; }
      const N = clone(M); N.projekts = N.projekts || {}; N.projekts.tblOff = Object.assign({}, N.projekts.tblOff);
      if (ox === 0 && oy === 0) delete N.projekts.tblOff[d.key];
      else N.projekts.tblOff[d.key] = [ox, oy];
      if (!Object.keys(N.projekts.tblOff).length) delete N.projekts.tblOff;
      post({ t: "edit", model: N, sel }); return;
    }
    if (drag.vizsz) {
      const d = drag; drag = null; document.body.style.cursor = "";
      if (!d.moved) return;
      const N = clone(M); N.projekts = N.projekts || {};
      N.projekts.kompozicija = Object.assign({}, N.projekts.kompozicija);
      N.projekts.kompozicija.viz = Object.assign({}, N.projekts.kompozicija.viz);
      N.projekts.kompozicija.viz.bw = Math.round(d.nw * 2) / 2;
      {   // stūris paliek tur, kur nolikts: jaunā bilde centrējas savā automātiskajā vietā, starpību saglabā blkOff
        const ds = d.vg.dataset, nh = d.nh, x = d.nx + d.tx0 - (+ds.bx + (+ds.bw - d.nw) / 2), y = d.ny + d.ty0 - (+ds.by + (+ds.bh - nh) / 2);
        N.projekts.blkOff = Object.assign({}, N.projekts.blkOff, { "viz-sheet": [+x.toFixed(2), +y.toFixed(2)] });
      }
      post({ t: "edit", model: N, sel }); return;
    }
    if (drag.blk) {
      const d = drag; drag = null; document.body.style.cursor = ""; clearVpAlign();
      if (!d.moved) {
        if (d.secHit) { sel = { k: "secel", id: d.secHit.id, li: d.secHit.li, secKey: d.secHit.secKey, secI: d.secHit.secI, lv: "main" }; drawSel(); post({ t: "sel", sel }); }
        return;
      }
      let ox = Math.round((d.off0[0] + d.dx) * 100) / 100, oy = Math.round((d.off0[1] + d.dy) * 100) / 100;
      if (!d.snappedAx && !d.snappedRow && Math.hypot(ox, oy) < 0.3) { ox = 0; oy = 0; }
      const N = clone(M); N.projekts = N.projekts || {}; N.projekts.blkOff = Object.assign({}, N.projekts.blkOff);
      if (ox === 0 && oy === 0) delete N.projekts.blkOff[d.key];
      else N.projekts.blkOff[d.key] = [ox, oy];
      if (d.key === "viz-sheet" && d.els[0]) {   // automātiski pielāgota bilde: velkot tā paliek tajā vietā un izmērā, kur redzama
        const ds = d.els[0].g.dataset, vx = +ds.vx, vy = +ds.vy, vw = +ds.vw;
        if (ds.bx != null && (Math.abs(vx - +ds.bx) > .05 || Math.abs(vy - +ds.by) > .05 || Math.abs(vw - +ds.bw) > .05)) {
          N.projekts.kompozicija = Object.assign({}, N.projekts.kompozicija); N.projekts.kompozicija.viz = Object.assign({}, N.projekts.kompozicija.viz, { bw: Math.round(vw * 2) / 2 });
          N.projekts.blkOff[d.key] = [+(ox + vx - (+ds.bx + (+ds.bw - vw) / 2)).toFixed(2), +(oy + vy - (+ds.by + (+ds.bh - +ds.vh) / 2)).toFixed(2)];
        }
      }
      if (!Object.keys(N.projekts.blkOff).length) delete N.projekts.blkOff;
      post({ t: "edit", model: N, sel }); return;
    }
    if (drag.fblk) {
      const d = drag; drag = null; document.body.style.cursor = ""; clearVpAlign();
      if (!d.moved) return;
      let off = Math.round((d.off0 + d.ds) * 100) / 100; if (!d.snappedAx && Math.abs(off) < 0.3) off = 0;   // pie sākuma vietas pielīp (bet būvašu izlīdzināšanu saglabā)
      const N = clone(M); N.projekts = N.projekts || {}; N.projekts.fasOff = Object.assign({}, N.projekts.fasOff);
      if (off) N.projekts.fasOff[MP() + d.h.bl.side] = off; else delete N.projekts.fasOff[MP() + d.h.bl.side];
      if (!Object.keys(N.projekts.fasOff).length) delete N.projekts.fasOff;
      if (window.MODEL_SHEET) {
        let oy = Math.round((d.offY0 + (d.dy || 0)) * 100) / 100; if (!d.snappedRow && Math.abs(oy) < 0.3) oy = 0;
        N.projekts.blkOff = Object.assign({}, N.projekts.blkOff);
        if (oy) N.projekts.blkOff["elev-" + d.h.bl.side] = [0, oy]; else delete N.projekts.blkOff["elev-" + d.h.bl.side];
        if (!Object.keys(N.projekts.blkOff).length) delete N.projekts.blkOff;
      }
      post({ t: "edit", model: N, sel }); return;
    }
    if (drag.sext) {
      const d = drag, dd = d.sh.far ? d.u - d.e0 : d.e0 - d.u; drag = null; document.body.style.cursor = ""; document.querySelectorAll("g.mm-ov .gh").forEach(x => x.remove());
      if (!d.moved) { endPick = true; wBuf = ""; drawSel(); post({ t: "hint", text: "Gala pārbīde, mm: ieraksti skaitli un Enter (− uz rietumiem/ziemeļiem, + uz austrumiem/dienvidiem)." }); return; }
      if (Math.abs(dd) < 10) return;
      if (dd < 0 && d.sh.w.ext && d.sh.w.free == null) { post({ t: "hint", text: "Ārsienu saīsināt nevar. Pagarinājumu (brīvo sienu) var saīsināt." }); return; }
      wallExtend(dd, "tiesi"); return;
    }
    if (drag.wend) {
      if (!drag.moved && !drag.sticky) { drag.sticky = true; post({ t: "hint", text: "Tagad uzklikšķini, kur siena beidzas. Esc atceļ." }); return; }   // klikšķis uz gala, tad klikšķis, cik gara
      if (drag.sticky) return;
      commitWend();
      return;
    }
    if (drag.gi != null) {
      const d = drag; drag = null; document.body.style.cursor = "";
      if (d.isNew) {   // jauna palīglīnija, izvilkta no lineāla: tukšums = atcelts
        if (d.moved && d.ng && d.over !== true) { const gd = Object.assign({}, d.ng); delete gd.hit; delete gd.hp; const N = clone(M); N.projekts = N.projekts || {}; N.projekts.guides = (N.projekts.guides || []).concat([gd]); post({ t: "edit", model: N, sel }); } else drawGuides();
        return;
      }
      if (d.moved && d.over === true) { const N = clone(M); N.projekts.guides.splice(d.gi, 1); sel = null; post({ t: "edit", model: N, sel: null }); return; }   // vilkta atpakaļ uz lineālu: dzēš
      const tv = parseFloat(String(d.typed || "").replace(",", "."));
      if (d.moved && d.ng && isFinite(tv)) { const N = clone(M); N.projekts.guides[d.gi] = gdMoved(d.gd, d.ng, tv, gdScale(e.clientX, e.clientY)); post({ t: "edit", model: N, sel }); }
      else if (d.moved && d.ng) gdInput(d.gi, d.gd, d.ng, e.clientX, e.clientY);   // rediģēšana ielādē rāmi no jauna, tāpēc vispirms lauks, tad saglabā
      else drawGuides();
      return;
    }
    const d = drag; drag = null; document.body.style.cursor = ""; clearTimeout(d.dwT);
    if (d.zone === "rot") { const deg = d.moved ? d.ang : 90; if (deg) post({ t: "edit", model: rotate(clone(M), d.h.it.lv, d.h.it.i, d.boxes, deg), sel }); else drawSel(); return; }
    if (d.zone === "shh") {
      document.querySelectorAll("g.mm-ov .gh").forEach(x => x.remove());
      if (!d.moved || !d.sh) { post({ t: "hint", text: "Velc zilo punktu uz jebkuru dušas sienu, lai mainītu galvas un maisītāja vietu." }); drawSel(); return; }
      const N = clone(M), f = baseF(lv(d.h.it.lv, N).furniture[d.h.it.i]);
      if (f[4] == null) f[4] = []; if (!(+f[5])) f[5] = f[3];
      if (!f[6] || typeof f[6] !== "object") f[6] = {};
      f[6].siena = d.sh.wl;
      if (d.sh.pos) f[6].pos = d.sh.pos; else delete f[6].pos;
      post({ t: "edit", model: N, sel }); return;
    }
    if (d.zone === "kitm") {
      document.querySelectorAll("g.mm-ov .gh").forEach(x => x.remove());
      if (!d.moved || !d.km) { post({ t: "hint", text: "Velc zilo punktu uz citu virtuves virsmas vietu (arī otru L spārnu), lai pārvietotu tehniku." }); drawSel(); return; }
      const N = clone(M), f = baseF(lv(d.h.it.lv, N).furniture[d.h.it.i]);
      const mi = String(f[0]).replace(/[13]$/, "") === "kitchenL" ? 7 : 5;
      f[mi] = d.km.cand;
      post({ t: "edit", model: N, sel }); return;
    }
    if (!d.moved && d.h && d.h.wall) {   // klikšķis uz sienas (bez vilkšanas): siena kļūst izvēlēta; tad var ierakstīt mm (piem. -1000 un Enter)
      const w = d.h.it.w; wBuf = "";
      if (e && e.shiftKey && sel && sel.k === "wall" && sel.lv === d.h.it.lv && !(sel.w.axis === w.axis && Math.abs(sel.w.lo - w.lo) < 1 && sel.w.free == w.free)) {   // Shift+klikšķis: otrā siena savienošanai (labais klikšķis -> Savienot sienas)
        sel = Object.assign({}, sel, { w2: { w: { axis: w.axis, lo: w.lo, hi: w.hi, ext: !!w.ext, poly: !!w.poly, v0: w.v0, v1: w.v1, free: w.free } } });
        drawSel(); post({ t: "sel", sel });
        const al = sel.w.axis === w.axis ? wallAlignInfo(sel.w, sel.w2.w) : null; post({ t: "hint", text: al && al.err ? al.err : al ? "Izvēlētas 2 sienas vienā virzienā. Labais klikšķis: Savienot sienas (otrā izlīdzinās pret pirmo)." : "Izvēlētas 2 sienas. Labais klikšķis: Savienot sienas." });
        return;
      }
      sel = { k: "wall", i: w.axis + ":" + Math.round(w.lo), lv: d.h.it.lv, w: { axis: w.axis, lo: w.lo, hi: w.hi, ext: !!w.ext, poly: !!w.poly, v0: w.v0, v1: w.v1, free: w.free }, at: [Math.round(d.h.p[0]), Math.round(d.h.p[1])] };
      if (d.h.it.lv === "main") { const fc = wallFace(sel.w, sel.at); if (fc) sel.face = fc; }
      drawSel(); post({ t: "sel", sel });
      post({ t: "hint", text: w.ext ? "Ārsiena izvēlēta. Velc to vai ieraksti mm (piem. -1000) un Enter: siena tiek izvilkta, terases un pārējā māja paliek vietā." : "Starpsiena izvēlēta. Ieraksti mm un Enter vai spied bultiņas: siena pārbīdās." });
      return;
    }
    if (!d.moved) { if (d.h && d.h.it && d.h.it.k === "idim" && d.h.txt && sel && sel.seg) idimInline(d.h.txt); return; }
    const N = applyC(d, d.dx, d.dy);
    if (N && d.grp && d.ghost) { if (d.copy) sel = Object.assign({}, d.ghost[0], { more: d.ghost.slice(1) }); post({ t: "edit", model: N, sel }); return; }
    if (N && d.cpI != null) { sel = { k: d.h.it.k, i: d.cpI, lv: d.h.it.lv }; if (d.h.it.k === "post") sel.from = d.it0.i; post({ t: "edit", model: N, sel }); return; }
    if (N && (d.zone === "wx" || d.zone === "wy") && bathFix(N)) { post({ t: "hint", text: (bathBad.length ? [...new Set(bathBad)].join(", ") + ": " : "") + BATHMSG }); document.querySelectorAll("g.mm-ov .gh").forEach(x => x.remove()); return; }
    if (N && d.h && d.h.wall && (d.zone === "wx" || d.zone === "wy") && d.wd) sel = wallSelMoved(sel, d.h.it.w, d.wd);
    if (N) { post({ t: "edit", model: N, sel }); if (d.gwWarn) setTimeout(() => post({ t: "hint", text: "Uzmanību: logs iet zem mansarda paneļa augšas (" + GWB + " mm). Vari turpināt vilkt uz leju." }), 300); }
    else document.querySelectorAll("g.mm-ov .gh").forEach(x => x.remove());
  });

  // keyboard: arrows move, R turns, Delete removes, Ctrl+Z / Ctrl+Y, Esc
  // stabu kopēšana kā SketchUp: Ctrl+vilkt kopē; /n sadala attālumu starp oriģinālu un kopiju ar n stabiem, *n atkārto to pašu soli n reizes
  let divBuf = null;
  function postDiv(n, op) {
    const src = M.posts[sel.from], cp = M.posts[sel.i]; if (!src || !cp) return;
    const N = clone(M), dx = cp.x - src.x, dy = cp.y - src.y, arr = [];
    if (op === "/") for (let k = 1; k < n; k++) arr.push([src.x + dx * k / n, src.y + dy * k / n]);
    else for (let k = 2; k <= n; k++) arr.push([src.x + dx * k, src.y + dy * k]);
    arr.forEach(([x, y]) => N.posts.push(Object.assign(clone(src), { x: +x.toFixed(1), y: +y.toFixed(1) })));
    post({ t: "edit", model: N, sel: { k: "post", i: sel.i, lv: "main" } });
  }
  // sienas vilkšanas laikā var ierakstīt precīzu attālumu (kā ArchiCAD): skaitlis, Enter
  addEventListener("keydown", e => {
    const d = drag; if (!d || !d.h || !d.h.wall || (d.zone !== "wx" && d.zone !== "wy") || !d.moved || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key, w = d.h.it.w; let hit = false;
    if (/^[0-9]$/.test(k) || ((k === "-" || k === "+") && !d.tbuf)) { d.tbuf = (d.tbuf || "") + k; hit = true; }
    else if (k === "Backspace" && d.tbuf) { d.tbuf = d.tbuf.slice(0, -1); hit = true; }
    else if (k === "Escape") { drag = null; document.body.style.cursor = ""; document.querySelectorAll("g.mm-ov .gh").forEach(x => x.remove()); post({ t: "hint", text: "" }); e.preventDefault(); e.stopImmediatePropagation(); return; }
    else if (k === "Enter" && d.tbuf) {
      const v = parseFloat(d.tbuf); drag = null; document.body.style.cursor = ""; document.querySelectorAll("g.mm-ov .gh").forEach(x => x.remove());
      e.preventDefault(); e.stopImmediatePropagation();
      if (v) wallDone(moveWall(w.ext ? Object.assign({}, w, { world: true }) : w, v), wallSelMoved(sel, w, v));
      return;
    }
    if (!hit) return;
    e.preventDefault(); e.stopImmediatePropagation();
    d.wd = parseFloat(d.tbuf) || 0; const N = moveWall(w.ext ? Object.assign({}, w, { world: true }) : w, d.wd);
    showGhost(d, N); post({ t: "hint", text: "Attālums, mm: " + (d.tbuf || "…") + "   (Enter apstiprina, Esc atceļ)" });
  }, true);
  // terases pārbīde ar ierakstītu izmēru: atlasītai terasei (vai vilkšanas laikā) Tab → asis un virziens, cipari, Enter
  let tTy = null;
  addEventListener("keydown", e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    let I = null;
    if (drag && drag.h && drag.h.it && drag.h.it.k === "ter") I = drag.h.it.i;
    else if (sel && sel.k === "ter" && !place && !drag) I = sel.i;
    if (I == null || !(M.terraces || [])[I]) { if (tTy && !drag && !(sel && sel.k === "ter")) tTy = null; return; }
    const k = e.key, eat = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    const show = () => post({ t: "hint", text: "Terases pārbīde " + (tTy.ax === "x" ? "horizontāli, " + (tTy.sg > 0 ? "→ uz austrumiem (+)" : "← uz rietumiem (−)") : "vertikāli, " + (tTy.sg > 0 ? "↓ uz dienvidiem (+)" : "↑ uz ziemeļiem (−)")) + ": " + (tTy.s || "…") + " mm   (Tab maina asi, − maina virzienu, Enter apstiprina, Esc atceļ)" });
    if (!tTy) {
      if (k !== "Tab") return;
      let ax = "x", sg = 1;
      if (drag && drag.moved) { ax = Math.abs(drag.dx) >= Math.abs(drag.dy) ? "x" : "y"; sg = (ax === "x" ? drag.dx : drag.dy) < 0 ? -1 : 1; drag = null; document.body.style.cursor = ""; document.querySelectorAll("g.mm-ov .gh").forEach(x => x.remove()); }
      tTy = { i: I, ax, sg, s: "" }; eat(); show(); return;
    }
    if (tTy.i !== I) { tTy = null; return; }
    if (/^[0-9.]$/.test(k)) { tTy.s += k; eat(); show(); return; }
    if (k === "Backspace") { tTy.s = tTy.s.slice(0, -1); eat(); show(); return; }
    if (k === "-") { tTy.sg = -tTy.sg; eat(); show(); return; }
    if (k === "+") { tTy.sg = 1; eat(); show(); return; }
    if (k === "Tab") { tTy.ax = tTy.ax === "x" ? "y" : "x"; eat(); show(); return; }
    if (k === "Escape") { tTy = null; eat(); post({ t: "hint", text: "" }); return; }
    if (k === "Enter") {
      const v = parseFloat(tTy.s) * tTy.sg, ax = tTy.ax; tTy = null; eat(); post({ t: "hint", text: "" });
      if (!v) return;
      const N = clone(M), t = N.terraces[I], dx = ax === "x" ? v : 0, dy = ax === "y" ? v : 0;
      t.poly = t.poly.map(q => [+(q[0] + dx).toFixed(1), +(q[1] + dy).toFixed(1)]); if (t.posts) t.posts = t.posts.map(q => [+(q[0] + dx).toFixed(1), +(q[1] + dy).toFixed(1), q[2]]);
      post({ t: "edit", model: N, sel }); return;
    }
  }, true);
  addEventListener("keydown", e => {
    if (place && place.t === "decor" && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === "q" || e.key === "Q")) { e.preventDefault(); e.stopImmediatePropagation(); decQ(); return; }
    if (!place && !drag && wallKey(e)) { e.preventDefault(); return; }
    if (sel && sel.k === "post" && sel.from != null && !divBuf && (e.key === "/" || e.key === "*") && !e.ctrlKey) { e.preventDefault(); divBuf = { op: e.key, s: "" }; post({ t: "hint", text: (e.key === "/" ? "Dalīt ar: " : "Atkārtot reizes: ") + "ieraksti skaitli un Enter" }); return; }
    if (divBuf) {
      if (/^[0-9]$/.test(e.key)) { e.preventDefault(); divBuf.s += e.key; post({ t: "hint", text: (divBuf.op === "/" ? "Dalīt ar: " : "Atkārtot reizes: ") + divBuf.s + "  (Enter apstiprina)" }); return; }
      if (e.key === "Backspace") { e.preventDefault(); divBuf.s = divBuf.s.slice(0, -1); return; }
      if (e.key === "Enter") { e.preventDefault(); const n = +divBuf.s, op = divBuf.op; divBuf = null; if (n >= (op === "/" ? 2 : 1)) postDiv(n, op); return; }
      if (e.key === "Escape") { divBuf = null; post({ t: "hint", text: "" }); return; }
    }
    if (place && place.t === "section" && !e.ctrlKey && !e.metaKey && (e.key === "Tab" || /^[vh]$/i.test(e.key))) { e.preventDefault(); place.so = e.key === "Tab" ? (place.so === "v" ? "h" : "v") : e.key.toLowerCase(); post({ t: "secSo", so: place.so }); secPreview(place.lx, place.ly); return; }
    if (secSel && !place && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === "Delete" || e.key === "Backspace" || /^[eE]$/.test(e.key))) { e.preventDefault(); const i = secSel.i; secClear(); post({ t: "secDel", i }); return; }
    if (secSel && e.key === "Escape") { secClear(); return; }
    if (place && place.t === "terrace" && place.step == null && !(place.pts || []).length && place.cur) {   // pirmais punkts bez klikšķa: attālums no tuvākās ārsienas (Tab maina asi, Enter fiksē, otrais Enter noliek punktu)
      if (/^[0-9]$/.test(e.key) && !e.ctrlKey) { e.preventDefault(); place.buf = (place.buf || "") + e.key; terFirstHint(); terPreview(place.lx, place.ly, false); return; }
      if (place.buf && e.key === "Backspace") { e.preventDefault(); place.buf = place.buf.slice(0, -1); terFirstHint(); terPreview(place.lx, place.ly, false); return; }
      if (e.key === "Tab" && !e.ctrlKey) { e.preventDefault(); const w = terWalls(place.cur); place.axSw = place.axSw === undefined ? (w.ax === 0 ? 1 : 0) : (place.axSw === 0 ? 1 : 0); terFirstHint(); terPreview(place.lx, place.ly, false); return; }
      if (e.key === "Enter" && (place.buf || place.fix)) { e.preventDefault(); terFirstEnter(); return; }
    }
    if (place && place.t === "terrace" && !place.rect && (place.pts || []).length && place.cur && e.key === "Tab" && !e.ctrlKey) { e.preventDefault(); place.tm = place.tm === "len" ? "wall" : "len"; place.buf = place.buf || ""; terTyHint(); terPreview(place.lx, place.ly, false); return; }
    if (place && place.t === "terrace" && !place.rect && (place.pts || []).length && place.cur && /^[0-9]$/.test(e.key) && !e.ctrlKey) { e.preventDefault(); place.tm = place.tm || "len"; place.buf = (place.buf || "") + e.key; terTyHint(); terPreview(place.lx, place.ly, false); return; }
    if (place && place.t === "terrace" && place.buf && e.key === "Backspace") { e.preventDefault(); place.buf = place.buf.slice(0, -1); terPreview(place.lx, place.ly, false); return; }
    if (place && place.t === "terrace" && place.buf && e.key === "Enter") {   // ierakstīts garums: nākamais punkts no pēdējā uz peles pusi (pa x vai y)
      e.preventDefault(); const a = place.pts[place.pts.length - 1], q = place.cur, v = +place.buf; place.buf = "";
      place.pts.push(terTypedPt(a, q, v)); place.tm = undefined; post({ t: "hint", text: "" }); terPreview(place.lx, place.ly, false); return;
    }
    if (place && place.t === "terrace" && e.key === "Enter") { e.preventDefault(); terFinish(); return; }
    if (place && (place.t === "hpoly" || (place.t === "zone" && place.poly)) && !e.ctrlKey && !e.metaKey && !e.altKey && polyKey(e)) { e.preventDefault(); return; }
    if (place && place.t === "rail" && e.key === "Enter") { e.preventDefault(); railFinish(); return; }
    if (place && place.t === "d2" && !e.ctrlKey && !e.metaKey && d2Key(e)) { e.preventDefault(); return; }
    if (place && place.t === "d2paint" && e.key === "Escape") { place = null; d2Mode(false); document.body.style.cursor = ""; hover(null); post({ t: "hint", text: "" }); return; }
    if (place && place.t === "rail" && e.key === "Backspace") { e.preventDefault(); (place.pts || []).pop(); return; }
    if (place && place.t === "terrace" && e.key === "Backspace") { e.preventDefault(); (place.pts || []).pop(); return; }
    if ((e.ctrlKey || e.metaKey) && (e.key === "z" || e.key === "Z")) { e.preventDefault(); post({ t: e.shiftKey ? "redo" : "undo" }); return; }
    if ((e.ctrlKey || e.metaKey) && (e.key === "y" || e.key === "Y")) { e.preventDefault(); post({ t: "redo" }); return; }
    if ((e.ctrlKey || e.metaKey) && !e.altKey && /^[kKsS]$/.test(e.key) && !(e.key === "S" || (e.key === "s" && e.shiftKey))) { e.preventDefault(); post({ t: "cmd", c: /k/i.test(e.key) ? "palette" : "save" }); return; }   // Ctrl+K komandas, Ctrl+S saglabāt
    if (e.key === "Escape" && drag) { if (drag.tbl && drag.g && drag.t0) drag.g.setAttribute("transform", `translate(${drag.t0.tx} ${drag.t0.ty})` + (drag.t0.k !== 1 ? ` scale(${drag.t0.k})` : "")); drag = null; document.body.style.cursor = ""; clearVpAlign(); document.querySelectorAll("g.mm-ov .gh").forEach(x => x.remove()); drawSel(); return; }
    if (e.key === "Escape" && pickMode && !drag && !place) { pickMode = false; document.body.style.cursor = ""; post({ t: "pick", pick, on: false }); post({ t: "hint", text: "Pipete izslēgta." }); return; }
    if (e.key === "Escape" && moveMode && !drag) { moveMode = false; document.body.style.cursor = ""; post({ t: "mvoff" }); }
    if (e.key === "Escape" && place) { place = null; document.body.style.cursor = ""; document.querySelectorAll("g.mm-ov .gh").forEach(x => x.remove()); drawGuides(); post({ t: "placed" }); return; }
    if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.length === 1) post({ t: "key", k: "combo", c: (e.shiftKey ? "shift+" : "") + e.key.toLowerCase() });   // taustiņus apstrādā ārējā lapa (pielāgojami)
    if ((e.ctrlKey || e.metaKey) && /^[cC]$/.test(e.key) && sel && GRP.includes(sel.k)) {   // Ctrl+C: nokopē atlasītos logus, durvis, mēbeles
      e.preventDefault(); const L = lv(sel.lv), list = [sel, ...(sel.more || [])].map(s => ({ k: s.k, lv: s.lv, o: clone(L[s.k === "furn" ? "furniture" : s.k === "win" ? "windows" : "doors"][s.i]) }));
      clip = list; post({ t: "clip", clip: list, n: list.length }); return;
    }
    if ((e.ctrlKey || e.metaKey) && /^[vV]$/.test(e.key) && clip && clip.length) { e.preventDefault(); const r = pasteGrp(clip); sel = r.sel; post({ t: "edit", model: r.N, sel }); return; }
    if (!sel && (e.key === "Delete" || e.key === "Backspace") && hovWall) {   // starpsienas posms zem kursora: Delete to izgriež
      e.preventDefault(); const hw = hovWall, N = clone(M); let did = 0;
      if (hw.w.free != null) { if (!cutFree(N, hw.w, hw.seg[0], hw.seg[1]).err) post({ t: "edit", model: N, sel: null }); return; }
      linePairs(hw.w.axis, hw.w.lo, hw.w.hi).forEach(q => { const a0 = Math.max(q.v0, hw.seg[0]), b0 = Math.min(q.v1, hw.seg[1]); if (b0 - a0 >= 100 && !cutWall(N, q, a0, b0).err) did++; });
      if (!did) post({ t: "hint", text: "Siena nav atrasta." }); else post({ t: "edit", model: N, sel: null }); return;
    }
    if (!sel) return;
    if (e.key === "Escape") { sel = null; drawSel(); post({ t: "sel", sel: null }); return; }
    if ((sel.k === "fblk" || (sel.k === "fsien" && !sel.faces && sel.side)) && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {   // [MM] fasādes bloks: bultas bīda pa lapu (2 mm, Shift 10 mm)
      e.preventDefault(); post({ t: "edit", model: fasNudge(clone(M), sel.side, (e.key === "ArrowLeft" ? -1 : 1) * (e.shiftKey ? 10 : 2)), sel }); return; }
    if ((e.key === "Delete" || e.key === "Backspace") && sel.more && sel.more.length) { e.preventDefault(); delGrp(); return; }
    if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); post({ t: "delete" }); return; }
    const bl = blocks().find(x => (sel.k === "gw" ? x.type === "elev" && x.side === M.gableWins[sel.i].side : x.type === "plan" && x.lv === sel.lv));
    const it = bl && items(bl).find(x => same(x, sel));
    if (!it) return;
    if (sel.k === "door" && /^[fFhH]$/.test(e.key)) { e.preventDefault(); post({ t: "edit", model: flipDoor(clone(M), sel, /[fF]/.test(e.key) ? "side" : "hinge"), sel }); return; }
    if (sel.k === "win" && /^[fF]$/.test(e.key)) { e.preventDefault(); post({ t: "edit", model: flipWin(clone(M), sel), sel }); return; }
    if ((e.key === "r" || e.key === "R") && sel.k === "furn") { e.preventDefault(); post({ t: "edit", model: rotate(clone(M), sel.lv, sel.i, furnBoxes(bl)), sel }); return; }
    const st = e.shiftKey ? 100 : 10, dir = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, -st], ArrowDown: [0, st] }[e.key];
    if (!dir) return;
    e.preventDefault();
    const d = { h: { it, bl }, dx: dir[0], dy: dir[1], zone: "move", nudge: true, boxes: bl.type === "plan" ? furnBoxes(bl) : null };
    const N = apply(d, d.dx, d.dy); if (N) post({ t: "edit", model: N, sel });
  });

  // durvis: vēršanās virziens (F, dubultklikšķis) un eņģu puse (H)
  function flipWin(N, s) {
    const w = lv(s.lv, N).windows[s.i]; if (!w) return N;
    if (w.parts && w.parts.length >= 2) w.parts = w.parts.slice().reverse().map(p => Object.assign({}, p, { hinge: p.hinge === "r" ? "l" : "r" }));
    else w.hinge = w.hinge === "e" ? "s" : "e";
    return N;
  }
  function flipDoor(N, s, what) {
    const d = lv(s.lv, N).doors[s.i];
    if (what === "side") d.side = -(d.side || 1); else d.hinge = d.hinge === "e" ? "s" : "e";
    return N;
  }
  // ---- izolēts skats: viens bloks (plāns, fasāde, eksplikācija) palielināts pa visu logu, pārējie pieklusināti un nav klikšķināmi ----
  let isoB = null;
  function iso(name, keep) {
    let st = document.getElementById("mmIso"); if (!st) { st = document.createElement("style"); st.id = "mmIso"; document.head.appendChild(st); }
    const g = name && [...document.querySelectorAll("svg.a3 g[data-block]")].find(x => x.getAttribute("data-block") === name);
    isoB = g ? name : null;
    st.textContent = isoB ? `@media screen{svg.a3 g[data-block]:not([data-block="${isoB}"]){opacity:.08;pointer-events:none}svg.a3 g[data-block="${isoB}"] g[data-block]{opacity:1;pointer-events:auto}}` : "";
    if (isoB && !keep && window.MMZ) { const r = g.getBoundingClientRect(), z = MMZ.get(), lx = (r.left - z.x) / z.s, ly = (r.top - z.y) / z.s, lw = r.width / z.s, lh = r.height / z.s, s2 = Math.min(innerWidth / lw, innerHeight / lh) * .88;
      MMZ.set({ s: s2, x: (innerWidth - lw * s2) / 2 - lx * s2, y: (innerHeight - lh * s2) / 2 - ly * s2 }); }
    if (!isoB && !keep && window.MMZ && MMZ.reset) MMZ.reset();
    if (!keep) post({ t: "iso", name: isoB });
  }
  addEventListener("message", e => { const d = e.data; if (d && "mmIso" in d) iso(d.mmIso, d.keep); });
  addEventListener("keydown", e => { if (e.key === "Escape" && isoB && !place && !sel && !drag) iso(null); });
  addEventListener("mousedown", e => { if (e.button === 0) post({ t: "ctxClose" }); }, true);
  addEventListener("contextmenu", e => {
    e.preventDefault();
    const el = document.elementFromPoint(e.clientX, e.clientY);
    let bg = el && el.closest && el.closest("g[data-block]");
    while (bg && bg.parentElement && bg.parentElement.closest && bg.parentElement.closest("g[data-block]")) bg = bg.parentElement.closest("g[data-block]");
    let block = bg ? bg.getAttribute("data-block") : null;
    if (place) { post({ t: "ctx", cx: e.clientX, cy: e.clientY, sel, block, hasClip: !!(clip && clip.length), isoB, placing: true }); return; }
    const h = hit(e.clientX, e.clientY);
    if (h && h.bl) block = h.bl.type === "elev" ? "elev-" + h.bl.side : h.bl.lv === "loft" ? "loft" : "plan";
    if (h && !h.wall && !h.del && !h.rot && !h.shh && !h.kitm) {
      const inGrp = sel && sel.more && sel.more.length && (same(h.it, sel) || sel.more.some(m => same(m, h.it)));
      if (!inGrp) {
        const ns = h.it.k === "tedge" || h.it.k === "tvert" ? { k: "ter", i: Math.floor(h.it.i / 100), lv: "main" } : { k: h.it.k, i: h.it.i, lv: h.it.lv, ...(h.it.up != null ? { up: h.it.up } : {}) };
        if (!sel || !same(sel, ns) || (sel.more && sel.more.length)) { sel = ns; selPt = { g: h.bl.g, p: h.p }; drawSel(); post({ t: "sel", sel }); }
      }
    }
    post({ t: "ctx", cx: e.clientX, cy: e.clientY, sel, block, hasClip: !!(clip && clip.length), isoB, hitOn: !!(h && !h.wall) });
  });
  addEventListener("dblclick", e => {
    { const er = !place && e.target && e.target.closest && e.target.closest("[data-erow]"); if (er) { erowName(er); return; } }   // eksplikācijā: nosaukuma maiņa uz vietas
    if (place && place.t === "terrace") { terFinish(); return; }
    if (place && place.t === "rail") { railFinish(); return; }
    if (place && place.t === "d2") { if (place.s === "line" || place.s === "area") d2Finish(); return; }
    const h = hit(e.clientX, e.clientY);
    if (!h && !place) { const el = document.elementFromPoint(e.clientX, e.clientY), g = el && el.closest && el.closest("g[data-block]"); if (isoB) iso(null); else if (g) iso(g.getAttribute("data-block")); return; }
    if (h && h.it.k === "tedge") {   // dubultklikšķis uz terases malas: jauns stūris (kontūru var lauzt un velkt)
      const t0 = M.terraces[Math.floor(h.it.i / 100)], j = h.it.i % 100, n0 = t0.poly.length, a = t0.poly[j], b = t0.poly[(j + 1) % n0], q = h.p;
      const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1, u = Math.max(.05, Math.min(.95, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / L2));
      const N = clone(M), ti = Math.floor(h.it.i / 100); N.terraces[ti].poly.splice(j + 1, 0, [Math.round(a[0] + dx * u), Math.round(a[1] + dy * u)]);
      sel = { k: "ter", i: ti, lv: "main" }; post({ t: "edit", model: N, sel }); post({ t: "hint", text: "Pievienots stūris. Terasei jābūt atlasītai: velc stūri, lai mainītu kontūru." }); return;
    }
    if (h && h.it.k === "stamp" && h.it.lv !== "loft" && !h.del) { sel = { k: "stamp", i: h.it.i, lv: h.it.lv, focusArea: true }; drawSel(); post({ t: "sel", sel }); return; }   // dubultklikšķis uz telpas zīmes: platības lauks augšā
    if (h && h.it.k === "door" && !h.del) { sel = { k: "door", i: h.it.i, lv: h.it.lv }; post({ t: "edit", model: flipDoor(clone(M), sel, e.shiftKey ? "hinge" : "side"), sel }); return; }
    if (h && h.it.k === "alvl" && !h.del && !String(h.it.i).startsWith("p:")) {   // dubultklikšķis uz fasādes augstuma atzīmes: apgriež bultu (no augšas / no apakšas)
      const N = clone(M), nxt = (h.it.up || 1) > 0 ? -1 : 1;
      N.projekts = N.projekts || {}; N.projekts.lvlFlip = Object.assign({}, N.projekts.lvlFlip, { [h.it.i]: nxt });
      sel = { k: "alvl", i: h.it.i, lv: "main", up: nxt }; post({ t: "edit", model: N, sel }); return;
    }
    if (h && h.it.k === "fdim" && !h.del) {
      const N = clone(M), fd = ((N.projekts || {}).fdims || [])[h.it.i];
      if (fd && fd.k === "lvl") { const nxt = (h.it.up || fd.up || 1) > 0 ? -1 : 1; fd.up = nxt; sel = { k: "fdim", i: h.it.i, lv: "main", up: nxt }; post({ t: "edit", model: N, sel }); return; }
    }
  });

  // ---- placing a new item from the library: the next click on the drawing says where ----
  let place = null;
  addEventListener("message", e => {
    const m = e.data;
    if (m && m.mmFlip && sel && sel.k === "door") { post({ t: "edit", model: flipDoor(clone(M), sel, m.mmFlip), sel }); return; }
    if (m && m.mmFlip && sel && sel.k === "win") { post({ t: "edit", model: flipWin(clone(M), sel), sel }); return; }
    if (m && m.mmRotate && sel && sel.k === "furn") { const bl = blocks().find(x => x.type === "plan" && x.lv === sel.lv); if (bl) post({ t: "edit", model: rotate(clone(M), sel.lv, sel.i, furnBoxes(bl)), sel }); return; }
    if (m && m.mmCopy && sel && GRP.includes(sel.k)) {
      const L = lv(sel.lv), list = [sel, ...(sel.more || [])].map(s => ({ k: s.k, lv: s.lv, o: clone(L[s.k === "furn" ? "furniture" : s.k === "win" ? "windows" : "doors"][s.i]) }));
      clip = list; post({ t: "clip", clip: list, n: list.length }); return;
    }
    if (m && m.mmPaste && clip && clip.length) { const r = pasteGrp(clip); sel = r.sel; post({ t: "edit", model: r.N, sel }); return; }
    if (m && m.mmDup && sel && GRP.includes(sel.k)) {
      const L = lv(sel.lv), list = [sel, ...(sel.more || [])].map(s => ({ k: s.k, lv: s.lv, o: clone(L[s.k === "furn" ? "furniture" : s.k === "win" ? "windows" : "doors"][s.i]) }));
      const r = pasteGrp(list); sel = r.sel; post({ t: "edit", model: r.N, sel }); return;
    }
    if (m && m.mmKey) { dispatchEvent(new KeyboardEvent("keydown", { key: m.mmKey.key, shiftKey: !!m.mmKey.shiftKey })); return; }
    if (m && m.mmDesel) { sel = null; drawSel(); return; }
    if (m && m.mmSize) {   // ievadīts garums / platums: pārvieto austrumu un dienvidu ārsienu, telpas stiepjas līdzi
      const { W, D } = m.mmSize, r = sizeTry(W, D);
      if (r.err) { post({ t: "hint", text: "Tik mazu māju nevar: kāda telpa kļūtu šaurāka par minimumu." }); post({ t: "edit", model: clone(M), sel }); return; }
      if (!r.bad) { post({ t: "edit", model: r.N, sel, resized: 1 }); return; }
      // santehnikas likums: atrod tuvāko izmēru, kur santehnika vēl saiet, un ļauj izvēlēties (vai tomēr mainīt)
      const dimW = !!(W && Math.abs(W - M.W) >= 0.5) && !(D && Math.abs(D - M.D) >= 0.5), cur = dimW ? M.W : M.D, tgt = dimW ? W : D, nm = dimW ? "garums" : "platums", nmG = dimW ? "garuma" : "platuma";
      let ok = cur, bd = tgt;
      for (let it = 0; it < 14 && Math.abs(ok - bd) > 10; it++) { const mid = Math.round((ok + bd) / 20) * 10; if (mid === ok || mid === bd) break; const t = dimW ? sizeTry(mid, M.D) : sizeTry(M.W, mid); if (!t.err && !t.bad) ok = mid; else bd = mid; }
      const rooms = [...new Set(r.names)].join(", ");
      pendSize = { N0: r.N0, ok: ok !== cur ? (dimW ? sizeTry(ok, M.D) : sizeTry(M.W, ok)).N : null, okV: ok, tgt };
      const opts = (pendSize.ok ? [`Likt ${nm} ${ok} mm (santehnika saiet)`] : []).concat([`Tomēr ${tgt} mm (santehniku sakārtošu pats)`, "Atcelt"]);
      pendSize.map = pendSize.ok ? ["ok", "force", "cancel"] : ["force", "cancel"];
      post({ t: "ask", id: "wsize", text: `${rooms}: santehnika ar ${CLR} mm brīvu vietu priekšā pie ${nmG} ${tgt} mm nesaiet.` + (pendSize.ok ? ` Tuvākais ${nm}, kur saiet: ${ok} mm.` : tgt > cur ? ` Santehnika šajā telpā jau tagad neatbilst likumam (tagad ${cur} mm): sakārto to vai maini telpu.` : ` Mazāku ${nmG} ar šo santehniku nevar (tagad ${cur} mm).`), opts });
      return;
    }
    if (m && "mmMove" in m) { moveMode = !!m.mmMove; document.body.style.cursor = moveMode ? MVC : (place ? toolCur(place) : pickMode ? INJ : SELC); return; }
    if (m && "mmGhost" in m) { loftGhost = !!m.mmGhost; drawGhost(); return; }
    if (m && "mmKarGhost" in m) { karGhost = !!m.mmKarGhost; if ("karData" in m) karData = m.karData; drawKarGhost(); return; }
    if (m && "mmPickOff" in m) { pickMode = false; document.body.style.cursor = ""; post({ t: "pick", pick, on: false }); return; }
    if (m && "mmAlt" in m) { altCur(!!m.mmAlt); return; }
    if (m && "mmLvlAll" in m) { lvlAll = !!m.mmLvlAll; return; }
    if (m && m.mmEditLoft && M.loft) {
      const idx = (M.loft.rooms || []).findIndex(rm => !rm.void && rm.r && rm.r.length);
      if (idx >= 0) { sel = { k: "stamp", i: idx, lv: "loft" }; drawSel(); post({ t: "sel", sel }); post({ t: "hint", text: "Mansarda panelis izvēlēts: velc tā atvērtās malas (tās pielīp 1. stāva starpsienām) vai spied „Mainīt kontūru”." }); }
      return;
    }
    if (m && m.mmGhostGuides && M.loft) {
      const bl = blocks().find(b => b.type === "plan" && b.lv === "loft"), sv = sheet();
      if (!bl || !sv) return;
      const mat = sv.getScreenCTM().inverse().multiply(bl.g.getScreenCTM());
      const T2 = (x, y) => { const q = new DOMPoint(x, y).matrixTransform(mat); return [q.x, q.y]; };
      const N = clone(M); N.projekts = N.projekts || {}; const gs = (N.projekts.guides = (N.projekts.guides || []).slice());
      let added = 0;
      const addG = (o, at) => { at = +at.toFixed(2); if (!gs.some(g => g.o === o && Math.abs(g.at - at) < 0.35)) { gs.push({ o, at }); added++; } };
      mainPartWalls(N).forEach(w => {
        if (w.axis === "x") { addG("v", T2(w.lo, w.a)[0]); addG("v", T2(w.hi, w.a)[0]); }
        else { addG("h", T2(w.a, w.lo)[1]); addG("h", T2(w.a, w.hi)[1]); }
      });
      if (added) { post({ t: "edit", model: N, sel }); post({ t: "hint", text: `Pievienotas ${added} palīglīnijas pa 1. stāva starpsienu malām.` }); }
      else post({ t: "hint", text: "Palīglīnijas pa 1. stāva starpsienām jau ir uzliktas." });
      return;
    }
    if (!m || !("mmPlace" in m)) return;
    document.querySelectorAll(".fdc").forEach(x => x.remove());
    document.querySelectorAll("g.mm-ov .gh").forEach(x => x.remove());   // iepriekšējā rīka priekšskatījums
    place = m.mmPlace; d2Mode(false); document.body.style.cursor = place ? toolCur(place) : (pickMode ? INJ : moveMode ? MVC : SELC); drawGuides();
  });
  addEventListener("message", e => { if (e.data && e.data.mmD2Off && place && place.t === "d2paint") { place = null; d2Mode(false); document.body.style.cursor = pickMode ? INJ : moveMode ? MVC : SELC; hover(null); post({ t: "hint", text: "" }); } });
  try { if (sessionStorage.getItem("mmD2Paint") && !place) place = { t: "d2paint" }; } catch (_) {}   // stila uzlikšana turpinās arī pēc lapas pārlādes
  const sideOfWall = w => (w.axis === "x" ? (w.lo <= 0 ? "west" : "east") : (w.lo <= 0 ? "north" : "south"));
  function newWin(N, side, a, z) {   // ordinary window in an outer wall, centred on a
    const len = 1000, sp = side === "east" || side === "west" ? N.D : N.W, at = Math.max(T, Math.min(sp - T - len, r10(a - len / 2)));
    const GH = +((N.projekts || {}).logu_augsa) || 2100, w = { len, sill: 900, head: GH, kind: "tilt", o: side === "north" || side === "south" ? "h" : "v", side };
    if (w.o === "h") { w.x = at; w.y = side === "north" ? 0 : N.D - T; } else { w.y = at; w.x = side === "west" ? 0 : N.W - T; w.out = side === "west" ? -1 : 1; }
    if (z != null && z > 0 && z < 2000) { w.sill = r10(z - 600); w.head = w.sill + 1200; if (w.sill < 0) { w.sill = 0; w.head = GH; } }
    N.windows.push(w); return { k: "win", i: N.windows.length - 1, lv: "main" };
  }
  function newGableWin(N, side, a, z, slope) {   // window in the gable above the eave; a sloped one follows the roof
    const len = 1000, u0 = r10(a - len / 2), z0 = slope && GWB ? GWB : Math.max(GWB, r10(z == null ? 2500 : z));
    const gw = slope ? { side, u0, u1: u0 + len, z0 } : { side, u0, u1: u0 + len, z0, win: 1, z1: z0 + 550, kind: "hopper" };
    N.gableWins = N.gableWins || []; N.gableWins.push(gw);
    if (N.loft && (side === "east" || side === "west")) { N.loft.windows = N.loft.windows || []; N.loft.windows.push(Object.assign({ len, sill: z0, head: slope ? z0 + 800 : z0 + 550, kind: slope ? "fixed" : "hopper", x: side === "west" ? 0 : N.W - T, y: u0, o: "v", out: side === "west" ? -1 : 1, side }, slope ? { shape: "gable" } : {})); }
    return { k: "gw", i: N.gableWins.length - 1, lv: "main" };
  }
  // mēra likšana: redzams, kur gals pielīp (pildīts kvadrāts = pielipis, aplis = brīvs), un kad līnija iet vienā ķēdē ar citu mēru
  function snapMark(g, q, hit, k) {
    if (hit) mk(g, "rect", { x: q[0] - 1.3 / k, y: q[1] - 1.3 / k, width: 2.6 / k, height: 2.6 / k, fill: ACC, stroke: "#fff", "stroke-width": 0.3 / k });
    else mk(g, "circle", { cx: q[0], cy: q[1], r: 1.2 / k, fill: "#fff", stroke: ACC, "stroke-width": 0.4 / k });
  }
  // plāna darba laukums: māja + terases, lievenis un stabi, kas var iziet ārpus mājas (mērīšanai, novietošanai)
  function outPlan(p) {
    let x0 = 0, y0 = 0, x1 = M.W, y1 = M.D;
    const add = q => { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); };
    (M.terraces || []).forEach(t => { if (!t.hidePlan) t.poly.forEach(add); }); ((M.porch && M.porch.poly) || []).forEach(add); (M.posts || []).forEach(q => { add([q.x, q.y]); add([q.x + q.w, q.y + q.d]); });
    return p[0] < x0 - 300 || p[1] < y0 - 300 || p[0] > x1 + 300 || p[1] > y1 + 300;
  }
  function dimHover(cx, cy) {
    for (const bl of blocks()) {
      if (bl.type !== "plan") continue;
      const p = toLocal(bl.g, cx, cy), o = overlay(bl.g); o.querySelectorAll(".gh").forEach(e => e.remove());
      if (outPlan(p)) continue;
      const k = ek(bl), g = mk(o, "g", { class: "gh" }), sx = snapI(bl.lv, "x", p[0]), sy = snapI(bl.lv, "y", p[1]), q = [sx.hit ? sx.v : p[0], sy.hit ? sy.v : p[1]];
      const gl = { stroke: ACC, "stroke-width": 0.25 / k, "stroke-dasharray": `${1 / k} ${0.7 / k}` };
      if (sx.hit) mk(g, "line", Object.assign({ x1: q[0], y1: q[1] - 6 / k, x2: q[0], y2: q[1] + 6 / k }, gl));
      if (sy.hit) mk(g, "line", Object.assign({ x1: q[0] - 6 / k, y1: q[1], x2: q[0] + 6 / k, y2: q[1] }, gl));
      snapMark(g, q, sx.hit || sy.hit, k);
    }
  }
  function dimPreview(cx, cy) {
    const bl = blocks().find(b => b.type === "plan" && b.lv === place.lv); if (!bl) return;
    const k = ek(bl), o = overlay(bl.g), p = toLocal(bl.g, cx, cy), a = place.p0, X = Math.abs(p[0] - a[0]) >= Math.abs(p[1] - a[1]), ax = X ? "x" : "y";
    o.querySelectorAll(".gh").forEach(e => e.remove());
    const g = mk(o, "g", { class: "gh" }), s0i = snapI(place.lv, ax, X ? a[0] : a[1]), s1i = snapI(place.lv, ax, X ? p[0] : p[1]), u0 = s0i.v, u1 = s1i.v, ai = snapAt(place.lv, ax, X ? a[1] : a[0]), at = ai.v;
    const P2 = (u, w) => (X ? [u, w] : [w, u]), s0 = P2(u0, at), s1 = P2(u1, at);
    if (ai.hit) mk(g, "line", Object.assign(X ? { x1: -1500, y1: at, x2: M.W + 1500, y2: at } : { x1: at, y1: -1500, x2: at, y2: M.D + 1500 }, { stroke: ACC, "stroke-width": 0.25 / k, "stroke-dasharray": `${1.2 / k} ${0.8 / k}` }));
    mk(g, "line", { x1: s0[0], y1: s0[1], x2: s1[0], y2: s1[1], stroke: ACC, "stroke-width": 0.5 / k });
    snapMark(g, s0, s0i.hit, k); snapMark(g, s1, s1i.hit, k);
    label(g, (s0[0] + s1[0]) / 2, (s0[1] + s1[1]) / 2 - 2 / k, `${Math.round(Math.abs(u1 - u0))} mm` + (ai.hit ? "  · vienā ķēdē" : ""), k);
  }

  // ---- starpsienas: telpas taisnstūris tiek sadalīts ar 195 mm sienu; sienas posmu var izgriezt (atvere bez durvīm) ----
  // starpsienas biezums no projekta pīrāga S2 (bez "n" kārtām), citādi MM 195; telpa blakus jaunai starpsienai ne šaurāka par PMINR
  const PTv = () => { try { const L = (AR.layers && AR.layers.S2 && AR.layers.S2.layers) || []; const t = L.reduce((a, l) => a + (l[2] === "n" ? 0 : +l[1] || 0), 0); return t >= 50 && t <= 400 ? t : 195; } catch (_) { return 195; } };
  let PMIN = 600; const PMINR = 300;
  function partC(l, axis, v) {   // sienas ass pielīp tā, lai viena virsma sakristu ar citas sienas virsmu
    const h = PTv() / 2; let best = null;
    const P = snapPts(l, axis), C = [];
    P.forEach(t => C.push(t + h, t - h));
    { const E = [...new Set(P.map(t => +(+t).toFixed(1)))].sort((a, b) => a - b);   // esošās sienas ass (vidus): jaunā starpsiena turpina to pašā līnijā
      E.forEach((a, i) => { for (let j = i + 1; j < E.length && E[j] - a <= 320; j++) if (E[j] - a >= 90) C.push((a + E[j]) / 2); }); }
    { const S = axis === "x" ? M.W : M.D; for (let i = C.length - 1; i >= 0; i--) if (C[i] - h < T + PMINR - 1 || C[i] + h > S - T - PMINR + 1) C.splice(i, 1); }   // [MM] ne pie ārsienas iekšpuses (siena cieši pie ārsienas vai tās iekšā nav jēgpilna)
    const rad = pxmm(l, 12, 150);   // [MM] pielipšanas rādiuss ekrāna pikseļos (tuvinot — precīzāk), ne fiksēti 150 mm
    C.forEach(cc => { if (Math.abs(cc - v) < rad && (best == null || Math.abs(cc - v) < Math.abs(best - v))) best = cc; });
    { const md = wallMids(l, axis); let bm = null; md.forEach(t => { if (Math.abs(t - v) < rad && (bm == null || Math.abs(t - v) < Math.abs(bm - v))) bm = t; });   // sienas vidus: priekšroka pret citiem punktiem
      if (bm != null) return { v: Math.round(bm * 10) / 10, hit: true, mid: true }; }
    return best != null ? { v: best, hit: true } : { v: r10(v), hit: false };
  }
  function roomRects(X) { return (X.rooms || []).flatMap((rm, ri) => rm.r.map((q, qi) => q && { ri, qi, b: [q[0], q[1], q[0] + q[2], q[1] + q[3]] }).filter(Boolean)); }   // tukšus (null) taisnstūrus izlaiž
  // kādā taisnstūrī ies starpsiena (centrs c, no a līdz b) un kā to sadalīt
  function partitionSpec(X, vertical, c, a, b, th) {
    if (b < a) [a, b] = [b, a];
    const h = (th || PTv()) / 2, mid = (a + b) / 2;
    for (const e of roomRects(X)) {
      const [x0, y0, x1, y1] = e.b, U0 = vertical ? x0 : y0, U1 = vertical ? x1 : y1, V0 = vertical ? y0 : x0, V1 = vertical ? y1 : x1;
      if (c < U0 || c > U1 || mid < V0 || mid > V1) continue;
      const fLo = Math.abs(c - h - U0) < 1, fHi = Math.abs(c + h - U1) < 1;   // siena precīzi pie telpas malas: tur paliekošas joslas nav
      if ((!fLo && c - h < U0 + PMINR) || (!fHi && c + h > U1 - PMINR)) return { err: "Starpsiena par tuvu sienai: telpa kļūtu šaurāka par " + PMINR + " mm." };
      let a2 = a <= V0 + 300 ? V0 : a, b2 = b >= V1 - 300 ? V1 : b, tA = a2 <= V0 + 1, tB = b2 >= V1 - 1;
      if (!tA && !tB) { if (a2 - V0 <= V1 - b2) { a2 = V0; tA = true; } else { b2 = V1; tB = true; } }   // siena pielīp tuvākajai telpas (zonas) malai; garumu vēlāk var pielāgot ar gala rokturi
      if (b2 - a2 < PMIN) return { err: "Siena par īsu." };
      const P = (u0, v0, u1, v1) => (vertical ? [u0, v0, u1 - u0, v1 - v0] : [v0, u0, v1 - v0, u1 - u0]);
      let parts;
      if (tA && tB) parts = [P(U0, V0, c - h, V1), P(c + h, V0, U1, V1)];
      else if (tA) parts = [P(U0, V0, c - h, b2), P(c + h, V0, U1, b2), P(U0, b2, U1, V1)];
      else parts = [P(U0, V0, U1, a2), P(U0, a2, c - h, V1), P(c + h, a2, U1, V1)];
      parts = parts.filter(q => q[2] > 1 && q[3] > 1);
      return { e, parts, full: tA && tB, a: a2, b: b2 };
    }
    return { err: "Uzklikšķini telpas iekšpusē." };
  }
  function addPartition(N, vertical, c, a, b, th) {
    const sp = partitionSpec(N, vertical, c, a, b, th); if (sp.err) return sp;
    if (!sp.parts.length) return { err: "Starpsiena aizpilda visu taisnstūri." };   // citādi r[qi] = undefined un roomRects met kļūdu
    const rm = N.rooms[sp.e.ri], q = rm.r[sp.e.qi], cen = r => [r[0] + r[2] / 2, r[1] + r[3] / 2];
    rm.r[sp.e.qi] = sp.parts[0];
    if (sp.full && rm.r.length === 1 && sp.parts.length === 2) {   // pilna siena vienā taisnstūrī: otra puse kļūst par jaunu telpu
      N.rooms.push({ n: "Telpa", en: "Room", r: [sp.parts[1]] });
      N.stampAt = N.stampAt || {}; N.stampScale = N.stampScale || {};
      const ni = N.rooms.length - 1, cn = cen(sp.parts[1]); N.stampAt[ni] = [+cn[0].toFixed(1), +cn[1].toFixed(1)]; N.stampScale[ni] = 0.4;
      const s0 = N.stampAt[sp.e.ri], f = sp.parts[0];
      if (s0 && !(s0[0] >= f[0] && s0[0] <= f[0] + f[2] && s0[1] >= f[1] && s0[1] <= f[1] + f[3])) { const cf = cen(f); N.stampAt[sp.e.ri] = [+cf[0].toFixed(1), +cf[1].toFixed(1)]; }
    } else sp.parts.slice(1).forEach(r => rm.r.push(r));
    void q; return { N };
  }

  // starpsiena drīkst šķērsot esošas sienas un telpas: tā tiek automātiski sadalīta pa telpām un savienota ar sienām
  function acrossPlan(X, vertical, c, a, b, th) {
    if (b < a) [a, b] = [b, a];
    const segs = [];
    roomRects(X).forEach(e => {
      const [x0, y0, x1, y1] = e.b, U0 = vertical ? x0 : y0, U1 = vertical ? x1 : y1, V0 = vertical ? y0 : x0, V1 = vertical ? y1 : x1;
      if (c < U0 || c > U1) return;
      const sa = Math.max(a, V0), sb = Math.min(b, V1); if (sb - sa < 1) return;
      segs.push([a <= V0 + 300 ? V0 : sa, b >= V1 - 300 ? V1 : sb]);
    });
    segs.sort((p, q) => p[0] - q[0]);
    const ok = segs.filter(sg => !partitionSpec(X, vertical, c, sg[0], sg[1], th).err);
    if (!ok.length) { const e = partitionSpec(X, vertical, c, a, b, th); return { err: e.err || "Šeit starpsienu likt nevar." }; }
    return { segs: ok, a: ok[0][0], b: ok[ok.length - 1][1] };
  }
  // starpsiena pāri zonu robežai bez sienas (piem. pēc kontūras maiņas vai dzēstas sienas): telpu malas tiek pārbīdītas līdz sienas virsmām, sprauga = siena
  function trimAcross(N, vertical, c, a, b, th) {
    if (b < a) [a, b] = [b, a];
    const h = (th || PTv()) / 2, lo = c - h, hi = c + h, hits = [];
    N.rooms.forEach((rm, ri) => (rm.r || []).forEach((q, qi) => {
      const U0 = vertical ? q[0] : q[1], U1 = U0 + (vertical ? q[2] : q[3]), V0 = vertical ? q[1] : q[0], V1 = V0 + (vertical ? q[3] : q[2]);
      if (Math.min(U1, hi) - Math.max(U0, lo) > 1 && Math.min(V1, b) - Math.max(V0, a) > 50) hits.push({ ri, qi, q, U0, U1, V0, V1 });
    }));
    if (hits.length < 2 || hits.some(e => (e.U0 < lo - 1 && e.U1 > hi + 1) || e.V0 < a - 300 || e.V1 > b + 300)) return null;   // kāda telpa iet pāri visai joslai: parastais ceļš
    if (!hits.some(e => e.U0 < lo - 1) || !hits.some(e => e.U1 > hi + 1)) return null;   // vajag telpas abās pusēs
    const set = (e, u0, u1) => { const q = e.q; if (vertical) { q[0] = +u0.toFixed(1); q[2] = +(u1 - u0).toFixed(1); } else { q[1] = +u0.toFixed(1); q[3] = +(u1 - u0).toFixed(1); } };
    const dead = [];
    for (const e of hits) {
      if (e.U0 >= lo - 1 && e.U1 <= hi + 1) { dead.push(e); continue; }
      if (e.U0 < lo) { set(e, e.U0, lo); e.U1 = lo; } else { set(e, hi, e.U1); e.U0 = hi; }
      if (e.U1 - e.U0 < PMINR) {   // šaura josla drīkst palikt, ja tā pieslēdzas tās pašas telpas taisnstūrim
        const edge = e.U1 === lo ? e.U0 : e.U1, ok = (N.rooms[e.ri].r || []).some(o => { if (o === e.q) return false; const oU0 = vertical ? o[0] : o[1], oU1 = oU0 + (vertical ? o[2] : o[3]), oV0 = vertical ? o[1] : o[0], oV1 = oV0 + (vertical ? o[3] : o[2]); return (Math.abs(oU1 - edge) < 1 || Math.abs(oU0 - edge) < 1) && oV0 <= e.V0 + 1 && oV1 >= e.V1 - 1; });
        if (!ok) return { err: "Starpsiena par tuvu sienai: telpa kļūtu šaurāka par " + PMINR + " mm." };
      }
    }
    dead.forEach(e => { N.rooms[e.ri].r = N.rooms[e.ri].r.filter(q => q !== e.q); });
    [...new Set(hits.map(e => e.ri))].forEach(ri => { const rm = N.rooms[ri]; if (rm.r.every(q => q.length === 4)) rm.r = mergeBoxes(rm.r.map(q => [q[0], q[1], q[0] + q[2], q[1] + q[3]])).map(b => [b[0], b[1], +(b[2] - b[0]).toFixed(1), +(b[3] - b[1]).toFixed(1)]); });   // apvieno telpas gabalus
    return { N };
  }
  // starpsiena dzēstas (izgrieztas) sienas vietā: izgriezumu atceļ, siena atgriežas (sprauga nepieder nevienai telpai, tāpēc parastais ceļš tur neder)
  function uncutSpec(X, vertical, c, a, b) {
    if (b < a) [a, b] = [b, a];
    const oc = vertical ? "v" : "h", L = (X.wallCuts || []).filter(q => q[0] === oc && Math.abs(q[1] - c) <= 110 && Math.min(q[3], b) - Math.max(q[2], a) > 100);
    if (!L.length) return null;
    const lo = Math.min(...L.map(q => q[2])), hi = Math.max(...L.map(q => q[3]));
    return { L, a: a <= lo + 300 ? lo : Math.max(a, lo), b: b >= hi - 300 ? hi : Math.min(b, hi) };
  }
  function uncutWall(N, vertical, c, a, b) {
    const sp = uncutSpec(N, vertical, c, a, b); if (!sp) return null;
    N.wallCuts = (N.wallCuts || []).flatMap(q => { if (!sp.L.includes(q)) return [q]; const o = []; if (sp.a - q[2] > 10) o.push([q[0], q[1], q[2], +sp.a.toFixed(1)]); if (q[3] - sp.b > 10) o.push([q[0], q[1], +sp.b.toFixed(1), q[3]]); return o; });
    if (!N.wallCuts.length) delete N.wallCuts;
    return { N };
  }
  // [MM] starpsiena vietā, kur nav nevienas zonas (piem. visas zonas dzēstas): brīvā siena [x, y, w, h, o, "i"], zonas nemainās
  // [MM] sienas v2: spraugas starp telpām (100–200 mm), kuras vēl nesedz brīvā siena, → brīvās starpsienas [x, y, w, h, o, "i"], pagarinātas caur mezgliem (kā plānā)
  function gapStrips(m, near) {
    const R = (m.rooms || []).flatMap(r => r.r || []), F = m.freeWalls || [], P = m.poly && m.poly.length > 2 ? m.poly : [[0, 0], [m.W, 0], [m.W, m.D], [0, m.D]];
    const Tw = (() => { const t = Math.min(...R.map(q => Math.min(q[0], q[1]))); return isFinite(t) && t > 50 && t < 600 ? t : 283.5; })();
    const inP = (x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
    const sd = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L)); return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy); };
    const inside = (x, y) => inP(x, y) && P.every((a, i) => sd(x, y, a, P[(i + 1) % P.length]) > Tw - 1);
    const inRoom = (x, y) => R.some(q => x > q[0] && x < q[0] + q[2] && y > q[1] && y < q[1] + q[3]);
    const reach = (x, y, dx, dy) => { for (let e = 0; e <= 260; e += 5) { const qx = x + dx * (e + 2.5), qy = y + dy * (e + 2.5); if (inRoom(qx, qy) || !inside(qx, qy)) return e; } return 0; };
    const out = [];
    R.forEach(a => R.forEach(b => { if (a === b) return;
      const gx = b[0] - (a[0] + a[2]), gy = b[1] - (a[1] + a[3]);
      let w = null;
      if (gx >= 100 && gx <= 200) { const y0 = Math.max(a[1], b[1]), y1 = Math.min(a[1] + a[3], b[1] + b[3]); if (y1 - y0 > 50) w = [a[0] + a[2], y0, gx, y1 - y0, "v"]; }
      if (gy >= 100 && gy <= 200) { const x0 = Math.max(a[0], b[0]), x1 = Math.min(a[0] + a[2], b[0] + b[2]); if (x1 - x0 > 50) w = [x0, a[1] + a[3], x1 - x0, gy, "h"]; }
      if (!w) return;
      const v = w[4] === "v", p = v ? 1 : 0, q = v ? 3 : 2, l = v ? 0 : 1, n = v ? 2 : 3;
      // posmi, ko sedz telpa (dzēsta siena), izgrieztie posmi (wallCuts) un jau esošās brīvās sienas — nav jauna siena
      const cov = R.filter(r => r[l] <= w[l] + 1 && r[l] + r[n] >= w[l] + w[n] - 1).map(r => [r[p], r[p] + r[q]])
        .concat((m.wallCuts || []).filter(c => c[0] === w[4] && Math.abs(c[1] - (w[l] + w[n] / 2)) <= 3).map(c => [c[2], c[3]]))
        .concat(F.filter(f => f[4] === w[4] && Math.min(f[l] + f[n], w[l] + w[n]) - Math.max(f[l], w[l]) > w[n] / 2).map(f => [f[p], f[p] + f[q]]))
        .sort((s, t) => s[0] - t[0]);
      let cur = w[p]; const e = w[p] + w[q], parts = [];
      cov.forEach(([s, t]) => { if (t <= cur) return; if (s > cur + 50) parts.push([cur, Math.min(s, e)]); cur = Math.max(cur, t); });
      if (e > cur + 50) parts.push([cur, e]);
      parts.forEach(([s, t]) => { if (t - s < 50) return; const r = w.slice(); r[p] = s; r[q] = t - s;
        if (near && !near(r)) return;
        const ex0 = (s - w[p] < 1) ? (v ? reach(r[0] + r[2] / 2, r[1], 0, -1) : reach(r[0], r[1] + r[3] / 2, -1, 0)) : 0, ex1 = (e - t < 1) ? (v ? reach(r[0] + r[2] / 2, r[1] + r[3], 0, 1) : reach(r[0] + r[2], r[1] + r[3] / 2, 1, 0)) : 0;
        r[p] -= ex0; r[q] += ex0 + ex1;
        const k = r.map(z => typeof z === "number" ? Math.round(z) : z).join(); if (out.some(o => o.k === k)) return;
        out.push({ k, f: r.map(z => typeof z === "number" ? +z.toFixed(1) : z).concat(["i"]) }); });
    }));
    const L = out.map(o => o.f);   // kolineāri posmi, kas satiekas mezglā (≤ 260 mm), ir viena siena — kā plānā
    for (let i = 0; i < L.length; i++) for (let j = L.length - 1; j > i; j--) { const A = L[i], B = L[j]; if (A[4] !== B[4]) continue;
      const v = A[4] === "v", p = v ? 1 : 0, q = v ? 3 : 2, l = v ? 0 : 1, n = v ? 2 : 3;
      if (Math.abs(A[l] - B[l]) > 0.5 || Math.abs(A[n] - B[n]) > 0.5 || B[p] > A[p] + A[q] + 260 || A[p] > B[p] + B[q] + 260) continue;
      const s0 = Math.min(A[p], B[p]), s1 = Math.max(A[p] + A[q], B[p] + B[q]); A[p] = +s0.toFixed(1); A[q] = +(s1 - s0).toFixed(1); L.splice(j, 1); j = L.length; }
    return L;
  }
  // [MM] kā ArchiCAD: starpsienas gals pielīp pie citas brīvās sienas gala (ass punkts); perpendikulāri: jaunās sienas ass iet caur galu un tā pārklāj stūri (L noslēdzas), paralēli: turpinājums
  function jSnap(X, vertical, c, v0, v1, pa, pb, er) {
    const ends = [];
    (X.freeWalls || []).forEach(f => { const fv = f[4] === "v", cx = f[0] + f[2] / 2, cy = f[1] + f[3] / 2, hf = (fv ? f[2] : f[3]) / 2;
      if (fv) ends.push({ fv, x: cx, y: f[1], hf }, { fv, x: cx, y: f[1] + f[3], hf }); else ends.push({ fv, x: f[0], y: cy, hf }, { fv, x: f[0] + f[2], y: cy, hf }); });
    const near = q => { let b = null, bd = Math.max(er, 120); ends.forEach(e => { const d = Math.hypot(e.x - q[0], e.y - q[1]); if (d < bd) { bd = d; b = e; } }); return b; };
    const A = near(pa), B = near(pb);
    const fix = (E, st) => { if (!E) return; const al = vertical ? E.y : E.x; if (st || !A) c = vertical ? E.x : E.y;
      const v = E.fv === vertical ? al : al - (Math.sign((st ? v1 : v0) - al) || 1) * E.hf; if (st) v0 = +v.toFixed(1); else v1 = +v.toFixed(1); };
    fix(A, true); fix(B, false);
    return { c: +(+c).toFixed(1), v0, v1, hit: !!(A || B) };
  }
  function freeSpec(X, vertical, c, a, b, th) {
    if (b < a) [a, b] = [b, a];
    const h = (th || PTv()) / 2, S = vertical ? X.D : X.W, lo = T, hi = S - T;
    if (roomRects(X).some(e => { const [x0, y0, x1, y1] = e.b, U0 = vertical ? x0 : y0, U1 = vertical ? x1 : y1, V0 = vertical ? y0 : x0, V1 = vertical ? y1 : x1; return Math.min(U1, c + h) - Math.max(U0, c - h) > 1 && Math.min(V1, b) - Math.max(V0, a) > 1; })) return null;
    const W2 = vertical ? X.W : X.D; if (c - h < T - 1 || c + h > W2 - T + 1) return null;
    a = a <= lo + 300 ? lo : Math.max(a, lo); b = b >= hi - 300 ? hi : Math.min(b, hi);
    if (b - a < PMIN) return { err: "Siena par īsu." };
    return { a, b, h };
  }
  function addFree(N, vertical, c, a, b, th) {
    const sp = freeSpec(N, vertical, c, a, b, th); if (!sp || sp.err) return sp;
    const f = vertical ? [c - sp.h, sp.a, 2 * sp.h, sp.b - sp.a, "v", "i"] : [sp.a, c - sp.h, sp.b - sp.a, 2 * sp.h, "h", "i"];
    (N.freeWalls = N.freeWalls || []).push(f.map(v => typeof v === "number" ? +v.toFixed(1) : v)); return { N };
  }
  function addPartitionAcross(N, vertical, c, a, b, th) {   // sienas v2: jaunā sprauga starp zonām uzreiz kļūst par starpsienas objektu
    const r = addPartitionAcross0(N, vertical, c, a, b, th); if (r && r.N && r.N.sienas_v2) { const lo = Math.min(a, b) - 300, hi = Math.max(a, b) + 300;
      const s = gapStrips(r.N, f => (f[4] === "v") === !!vertical && Math.abs((vertical ? f[0] + f[2] / 2 : f[1] + f[3] / 2) - c) < 5 && (vertical ? f[1] : f[0]) < hi && (vertical ? f[1] + f[3] : f[0] + f[2]) > lo);
      if (s.length) r.N.freeWalls = (r.N.freeWalls || []).concat(s); }
    return r;
  }
  function addPartitionAcross0(N, vertical, c, a, b, th) {
    { const u = uncutWall(N, vertical, c, a, b); if (u) return u; }
    { const t = trimAcross(N, vertical, c, a, b, th); if (t) return t; }
    const pl = acrossPlan(N, vertical, c, a, b, th); if (pl.err) { const f = addFree(N, vertical, c, a, b, th); return f || pl; }
    for (const sg of pl.segs) { const r = addPartition(N, vertical, c, sg[0], sg[1], th); if (r.err) return r; }
    return { N };
  }
  // sienas posms starp divām telpām: [ass, lo, hi, v0, v1, istaba]
  function cutFree(N, w, a, b) {   // sienas v2: starpsienas objekta posma izgriešana (atvere bez durvīm)
    const f = (N.freeWalls || [])[w.free]; if (!f) return { err: "Siena nav atrasta." }; if (b < a) [a, b] = [b, a];
    const v = f[4] === "v", p = v ? 1 : 0, q = v ? 3 : 2, s0 = f[p], s1 = f[p] + f[q]; a = Math.max(a, s0); b = Math.min(b, s1); if (b - a < 20) return { err: "Posms par īsu." };
    const parts = [[s0, a], [b, s1]].filter(([u, t]) => t - u >= 50).map(([u, t]) => { const g = f.slice(); g[p] = +u.toFixed(1); g[q] = +(t - u).toFixed(1); return g; });
    N.freeWalls.splice(w.free, 1, ...parts); if (!N.freeWalls.length) delete N.freeWalls; return { N };
  }
  function wallPair(p) {
    const R = roomRects(M), [x, y] = p;
    for (const a of R) for (const b of R) {
      const A = a.b, B = b.b;
      if (B[0] - A[2] > 0 && B[0] - A[2] <= 300 && x >= A[2] - 20 && x <= B[0] + 20) { const v0 = Math.max(A[1], B[1]), v1 = Math.min(A[3], B[3]); if (y >= v0 && y <= v1) return { axis: "x", lo: A[2], hi: B[0], v0, v1, ri: a.ri }; }
      if (B[1] - A[3] > 0 && B[1] - A[3] <= 300 && y >= A[3] - 20 && y <= B[1] + 20) { const v0 = Math.max(A[0], B[0]), v1 = Math.min(A[2], B[2]); if (x >= v0 && x <= v1) return { axis: "y", lo: A[3], hi: B[1], v0, v1, ri: a.ri }; }
    }
    return null;
  }
  function addWallCut(N, oc, cc, u0, u1) {
    if (u1 < u0) [u0, u1] = [u1, u0];
    if (u1 - u0 < 10) return;
    const cuts = N.wallCuts = N.wallCuts || [];
    let a = +u0.toFixed(1), b = +u1.toFixed(1), c = +cc.toFixed(1);
    for (let i = cuts.length - 1; i >= 0; i--) {
      const q = cuts[i];
      if (q[0] === oc && Math.abs(q[1] - c) <= 3 && q[3] >= a - 2 && q[2] <= b + 2) {
        a = Math.min(a, q[2]); b = Math.max(b, q[3]); cuts.splice(i, 1);
      }
    }
    cuts.push([oc, c, +a.toFixed(1), +b.toFixed(1)]);
  }
  function cutWall(N, w, u0, u1) {
    if (u1 < u0) [u0, u1] = [u1, u0];
    u0 = Math.max(w.v0, u0); u1 = Math.min(w.v1, u1);
    if (u1 - u0 < 100) return { err: "Posms par īsu." };
    const X = w.axis === "x";
    addWallCut(N, X ? "v" : "h", (w.lo + w.hi) / 2, u0, u1);
    N.doors = (N.doors || []).filter(d => { const dx = X ? d.o === "v" && Math.abs(d.x - w.lo) < 2 : d.o === "h" && Math.abs(d.y - w.lo) < 2, a = X ? d.y : d.x; return !(dx && a < u1 && a + d.w > u0); });
    return { N };
  }
  function toolPoint(l, axis, v) { const t = snapI(l, axis, v, 250); return t; }

  // ---- sienas posmu gali: velc rokturi, lai posmu pagarinātu (aizpilda izgriezto atveri) vai saīsinātu ----
  function wallSegs(w) {   // redzamie sienas posmi: v0..v1 mīnus izgrieztie laukumi (wallCuts un vecie telpu taisnstūri)
    const X = w.axis === "x", oc = X ? "v" : "h", cc = (w.lo + w.hi) / 2;
    const cov = roomRects(M).map(r => r.b).filter(b => X ? b[0] <= w.lo + 1 && b[2] >= w.hi - 1 : b[1] <= w.lo + 1 && b[3] >= w.hi - 1).map(b => X ? [b[1], b[3]] : [b[0], b[2]])
      .concat((M.wallCuts || []).filter(c => c[0] === oc && Math.abs(c[1] - cc) <= 3).map(c => [c[2], c[3]])).sort((a, c) => a[0] - c[0]);
    const out = []; let cur = w.v0;
    cov.forEach(([a, b]) => { if (a > cur + 1) out.push([cur, Math.min(a, w.v1)]); cur = Math.max(cur, b); });
    if (cur < w.v1 - 1) out.push([cur, w.v1]);
    return out.filter(q => q[1] - q[0] > 1);
  }
  // visa siena = visi vienas līnijas posmi, savienoti pāri krustojošām sienām (ne gabali starp krustojumiem)
  function linePairs(axis, lo, hi) {
    const R = roomRects(M), out = [], seen = new Set();
    for (const a of R) for (const b of R) {
      const A = a.b, B = b.b, X = axis === "x";
      const g0 = X ? A[2] : A[3], g1 = X ? B[0] : B[1];
      if (Math.abs(g0 - lo) > 1 || Math.abs(g1 - hi) > 1) continue;
      const v0 = X ? Math.max(A[1], B[1]) : Math.max(A[0], B[0]), v1 = X ? Math.min(A[3], B[3]) : Math.min(A[2], B[2]);
      if (v1 - v0 < 1) continue; const key = v0 + "|" + v1 + "|" + a.ri; if (seen.has(key)) continue; seen.add(key);
      out.push({ axis, lo, hi, v0, v1, ri: a.ri });
    }
    return out;
  }
  function wallChains(pairs, bridge) {   // bridge: posmus apvieno arī pāri T/X mezgliem (visa sienas līnija)
    const all = pairs.flatMap(p => wallSegs(p)).sort((p, q) => p[0] - q[0]), out = [];
    const w0 = pairs[0], X = w0 && w0.axis === "x", perp = w0 ? wallStrips("main").filter(s => (s[4] === "v") !== X) : [];
    const junc = (g0, g1) => perp.some(s => { const c = X ? s[1] + s[3] / 2 : s[0] + s[2] / 2, a = X ? s[0] : s[1], b = a + (X ? s[2] : s[3]);   // [MM] spraugā pieslēdzas šķērssiena (T/X mezgls): posms beidzas tur
      return c >= g0 - 1 && c <= g1 + 1 && Math.min(b, w0.hi + 5) - Math.max(a, w0.lo - 5) > 0; });
    all.forEach(q => { const l = out[out.length - 1]; if (l && q[0] - l[1] <= 300 && (bridge || !(q[0] - l[1] > 1 && junc(l[1], q[0])))) l[1] = Math.max(l[1], q[1]); else out.push([q[0], q[1]]); });
    return out;
  }
  function endPair(hw, ix) {   // posms, kurā beidzas sienas gals (no tā ņem robežu tālākai pagarināšanai)
    let best = null, bd = 1e9; const e = hw.seg[ix];
    hw.pairs.forEach(p => { const d = Math.abs((ix ? p.v1 : p.v0) - e); if (d < bd) { bd = d; best = p; } });
    return Object.assign({}, best || hw.w, { endIdx: ix });
  }
  function moveWallEnd(N, w, e0, uRaw, mid, th, exact) {   // exact: mērķis jau precīzs (Savienot sienas, ierakstīts mm) — nenoapaļo uz 10 mm, citādi pie otras sienas paliek 1..9 mm pakāpiens
    const X = w.axis === "x", cc = (w.lo + w.hi) / 2, wth = th || +(w.hi - w.lo).toFixed(1);
    uRaw = exact ? +(+uRaw).toFixed(1) : r10(uRaw); let u = Math.max(w.v0, Math.min(w.v1, uRaw)); const mn = exact ? .5 : 10; if (Math.abs(uRaw - e0) < mn) return { err: "Nav ko mainīt." };
    const beyond = w.endIdx === 1 ? uRaw > w.v1 + mn : uRaw < w.v0 - mn;   // aiz sienas robežas: turpina pa telpām un sienām
    if (beyond) {
      const lim = w.endIdx === 1 ? w.v1 : w.v0;
      if (Math.abs(lim - e0) >= mn) { const r1 = moveWallEnd(N, Object.assign({}, w), e0, lim, mid, wth, true); if (r1.err && r1.err !== "Šeit nav ko aizpildīt ar sienu.") return r1; }
      if (N.wallCuts && N.wallCuts.length) {
        const oc = X ? "v" : "h", ea = Math.min(lim, uRaw), eb = Math.max(lim, uRaw), next = [];
        let ch = 0;
        N.wallCuts.forEach(c => {
          if (c[0] !== oc || Math.abs(c[1] - cc) > 3 || c[3] <= ea + 1 || c[2] >= eb - 1) { next.push(c); return; }
          ch++;
          if (ea - c[2] > 1) next.push([c[0], c[1], c[2], +ea.toFixed(1)]);
          if (c[3] - eb > 1) next.push([c[0], c[1], +eb.toFixed(1), c[3]]);
        });
        if (next.length) N.wallCuts = next; else delete N.wallCuts;
        if (ch) return { N };
      }
      PMIN = 50; try { return addPartitionAcross(N, X, cc, lim, uRaw, wth); } finally { PMIN = 600; }   // pagarinot siena var būt īsa
    }
    if (Math.abs(u - e0) < mn) return { err: "Nav ko mainīt." };
    const shrink = (w.endIdx === 1 && u < e0) || (w.endIdx === 0 && u > e0);
    const a = Math.min(e0, u), b = Math.max(e0, u);
    if (shrink) {
      const ps = linePairs(w.axis, w.lo, w.hi).filter(q => q.v1 > a + 1 && q.v0 < b - 1); if (!ps.length) return { err: "Siena nav atrasta." };
      let did = 0, last = null;
      for (const q of ps) { if (Math.min(q.v1, b) - Math.max(q.v0, a) < 100) continue; const r1 = cutWall(N, q, a, b); if (r1.err) last = r1; else did++; }
      return did ? { N } : (last || { err: "Posms par īsu." });
    }
    let ch = 0;
    if (N.wallCuts && N.wallCuts.length) {
      const oc = X ? "v" : "h", next = [];
      N.wallCuts.forEach(c => {
        if (c[0] !== oc || Math.abs(c[1] - cc) > 3 || c[3] <= a + 1 || c[2] >= b - 1) { next.push(c); return; }
        ch++;
        if (a - c[2] > 1) next.push([c[0], c[1], c[2], +a.toFixed(1)]);
        if (c[3] - b > 1) next.push([c[0], c[1], +b.toFixed(1), c[3]]);
      });
      if (next.length) N.wallCuts = next; else delete N.wallCuts;
    }
    for (const rm of N.rooms || []) {
      const out = [];
      rm.r.forEach(q => {
        const y0 = X ? q[1] : q[0], y1 = y0 + (X ? q[3] : q[2]), x0 = X ? q[0] : q[1], x1 = x0 + (X ? q[2] : q[3]);
        if (Math.abs(x0 - w.lo) > 1 || Math.abs(x1 - w.hi) > 1 || y1 <= a + 1 || y0 >= b - 1) { out.push(q); return; }
        ch++;
        const mkq = (ya, yb) => X ? [q[0], ya, q[2], +(yb - ya).toFixed(1)] : [ya, q[1], +(yb - ya).toFixed(1), q[3]];
        if (a - y0 > 1) out.push(mkq(y0, a)); if (y1 - b > 1) out.push(mkq(b, y1));
      });
      if (!out.length && rm.r.length) return { err: "Telpa pazustu." };
      rm.r = out;
    }
    return ch ? { N } : { err: "Šeit nav ko aizpildīt ar sienu." };
  }
  let hovWall = null;
  function nearHandle(e) {   // tuvākais sienas gala rokturis ekrāna pikseļos (liels uztveršanas laukums)
    if (!hovWall) return -1;
    const hw = hovWall, X = hw.w.axis === "x", c = (hw.w.lo + hw.w.hi) / 2, m = hw.bl.g.getScreenCTM(); if (!m) return -1;
    let best = -1, bd = 18;
    hw.seg.forEach((v, i) => { const q = new DOMPoint(X ? c : v, X ? v : c).matrixTransform(m), d = Math.hypot(q.x - e.clientX, q.y - e.clientY); if (d < bd) { bd = d; best = i; } });
    return best;
  }
  function commitWend() {
    const d = drag; drag = null; document.body.style.cursor = ""; document.querySelectorAll("g.mm-ov .gh").forEach(x => x.remove());
    post({ t: "hint", text: "" });
    if (!d || Math.abs(d.u - d.e0) < 10) return;
    const N = clone(M), w = endPair(d.hw, d.ix), r = moveWallEnd(N, w, d.e0, d.u, (d.e0 + d.fixed) / 2);
    if (r.err) { post({ t: "hint", text: r.err }); return; }
    post({ t: "edit", model: fixOrphans(r.N || N), sel: null });
  }
  // ---- terases rīks: polilīnija plānā (klikšķi punktos; pēc noklusējuma taisni leņķi, Shift = brīvi) ----
  function terBlock() { return blocks().find(b => b.type === "plan" && b.lv === "main"); }
  function terPt(p, shift) {
    const cm = terBlock() && terBlock().g.getScreenCTM(), rad = place.alt ? 0 : Math.max(25, Math.min(150, 7 / ((cm && Math.abs(cm.a)) || .05)));   // pielipšana ≈ 7 ekrāna pikseļi (nevis 150 mm vienmēr), Alt izslēdz
    let x = rad ? snapWallFirst("main", "x", p[0], rad) : r10(p[0]), y = rad ? snapWallFirst("main", "y", p[1], rad) : r10(p[1]);
    const pts = place.pts || [];
    if (rad) pts.forEach(a => { if (Math.abs(x - a[0]) < rad) x = a[0]; if (Math.abs(y - a[1]) < rad) y = a[1]; });   // pielipšana arī pie jau uzliktajiem punktiem (kā ArchiCAD palīglīnija no punkta)
    if (pts.length && !shift && !place.rect) { const a = pts[pts.length - 1]; if (Math.abs(x - a[0]) >= Math.abs(y - a[1])) y = a[1]; else x = a[0]; }
    if (place.fix) { if (place.fix.ax === 0) x = place.fix.val; else y = place.fix.val; }   // pirmā punkta koordināta, ierakstīta kā attālums no ārsienas
    return [x, y];
  }
  // [TRE] fasādes elementu pielipšanas punkti: logu malas, fasādes malas, ±0, dzega, citu elementu punkti (u: gar fasādi, z: augstums)
  function decSnapPts(s, ex) {
    const sp = span(s), mi = monoInfo(M, s), ev = mi ? mi.lo : ((M.jumts && M.jumts.eave) || 2600), us = [0, sp], zs = mi ? [0, mi.lo, mi.hi] : [0, ev];
    (M.windows || []).forEach(w => { if (wSide(M, w) !== s) return; const a = w.o === "h" ? w.x : w.y; us.push(mapU(s, a), mapU(s, a + w.len)); zs.push(w.sill ?? 0, w.head ?? 2100); });
    (M.decor || []).forEach((q, i) => { if (q.side !== s || i === ex || !q.pts) return; q.pts.forEach(t => { us.push(mapU(s, t[0])); zs.push(t[1]); }); });
    if (place && place.t === "decor" && place.side === s) (place.pts || []).forEach(t => { us.push(mapU(s, t[0])); zs.push(t[1]); });
    if (place && place.t === "decor") (place.refs || []).forEach(r => { if (r.s === s) { us.push(r.u); zs.push(r.z); } });   // Q atsauces punkti: pielipšana to x un z līnijām
    return { us, zs };
  }
  // pielipšanas rādiuss ≈ 6 ekrāna pikseļi (tuvinot kļūst smalkāks), ne vairāk par 120 mm
  function decRad(bl) { const m = bl.g.getScreenCTM(); return m && m.a ? Math.min(120, 6 / Math.abs(m.a)) : 60; }
  let altNow = false;
  // Q: pašreizējais pielipšanas punkts kļūst par atsauci (kā ArchiCAD palīglīnijas); atkārtots Q uz tā paša punkta noņem
  function decQ() {
    const l = place && place.last; if (!l) { post({ t: "hint", text: "Pārvieto kursoru fasādē uz punktu (loga stūris, mala), tad spied Q." }); return; }
    place.refs = place.refs || []; const ix = place.refs.findIndex(r => r.s === l.s && Math.abs(r.u - l.u) < 30 && Math.abs(r.z - l.z) < 30);
    if (ix >= 0) place.refs.splice(ix, 1); else { place.refs.push({ s: l.s, u: l.u, z: l.z }); if (place.refs.length > 6) place.refs.shift(); }
    if (place.lastXY) decPreview(place.lastXY[0], place.lastXY[1]);
    post({ t: "hint", text: ix >= 0 ? "Atsauce noņemta." : `Atsauce (${Math.round(l.u)}; augstums ${Math.round(l.z)}). Elements pielips tās x un augstuma līnijām. Q uz tā paša punkta noņem.` });
  }
  function decSn(s, u, z, rad = 120, alt = altNow) {
    if (alt) return { u: Math.round(u), z: Math.round(z), su: null, sz: null };
    const P = decSnapPts(s, -1); let su = null, sz = null;
    P.us.forEach(t => { if (Math.abs(t - u) < rad && (su == null || Math.abs(t - u) < Math.abs(su - u))) su = t; });
    P.zs.forEach(t => { if (Math.abs(t - z) < rad && (sz == null || Math.abs(t - z) < Math.abs(sz - z))) sz = t; });
    return { u: su != null ? su : r10(u), z: sz != null ? sz : r10(z), su, sz };
  }
  function decPreview(cx, cy) {
    document.querySelectorAll("g.mm-ov .gh").forEach(x => x.remove());
    const bl = blocks().find(b => { if (b.type !== "elev") return false; const r = b.g.getBoundingClientRect(); return cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom; });
    if (!bl) return;
    const s = bl.side, p = toLocal(bl.g, cx, cy), o = overlay(bl.g), k = ek(bl), g = mk(o, "g", { class: "gh" }), sn = decSn(s, p[0], -p[1], decRad(bl)), q = [sn.u, -Math.max(0, sn.z)];
    const dash = { stroke: ACC, "stroke-width": 0.3 / k, "stroke-dasharray": `${1.2 / k} ${0.8 / k}` };
    if (sn.su != null) mk(g, "line", Object.assign({ x1: sn.su, y1: -9000, x2: sn.su, y2: 600 }, dash));
    if (sn.sz != null) mk(g, "line", Object.assign({ x1: -600, y1: -sn.sz, x2: span(s) + 600, y2: -sn.sz }, dash));
    place.last = { s, u: sn.u, z: Math.max(0, sn.z) }; place.lastXY = [cx, cy];
    (place.refs || []).forEach(r => { if (r.s !== s) return;
      mk(g, "line", Object.assign({ x1: r.u, y1: -9000, x2: r.u, y2: 600 }, dash, { stroke: "#d9480f" })); mk(g, "line", Object.assign({ x1: -600, y1: -r.z, x2: span(s) + 600, y2: -r.z }, dash, { stroke: "#d9480f" }));
      mk(g, "circle", { cx: r.u, cy: -r.z, r: 1.6 / k, fill: "#d9480f", stroke: "#fff", "stroke-width": 0.3 / k }); });
    const pts = (place.side === s ? place.pts || [] : []).map(a => [mapU(s, a[0]), -a[1]]);
    const all = place.rect && pts.length ? [pts[0], [q[0], pts[0][1]], q, [pts[0][0], q[1]], pts[0]] : pts.concat([q]);
    if (all.length > 1) mk(g, "polyline", { points: all.map(a => a.join(",")).join(" "), fill: all.length > 2 ? "rgba(34,102,216,.12)" : "none", stroke: ACC, "stroke-width": 1.2 / k, "stroke-dasharray": `${2.4 / k} ${1.6 / k}` });
    pts.forEach(a => snapMark(g, a, true, k)); snapMark(g, q, false, k);
    label(g, q[0] + 3 / k, q[1] - 3 / k, place.rect && pts.length ? `${Math.abs(Math.round(q[0] - pts[0][0]))} × ${Math.abs(Math.round(q[1] - pts[0][1]))} mm` : `${Math.round(q[0])} · augstums ${Math.round(-q[1])}`, k);
  }
  // [TRE] zona: jauns taisnleņķa punkts (pielīp pie asīm un iepriekšējā punkta x vai y)
  // redzamās sienas (kā cad.js): spraugas 100–200 mm starp telpu taisnstūriem, mīnus izgrieztie posmi, plus brīvās sienas
  function wallStrips(l) {
    const L = lv(l); if (!L) return [];
    const R = (L.rooms || []).flatMap(rm => rm.r || []), out = [];
    R.forEach(a => R.forEach(b => {
      if (a === b) return;
      const gx = b[0] - (a[0] + a[2]), gy = b[1] - (a[1] + a[3]);
      if (gx >= 100 && gx <= 200) { const y0 = Math.max(a[1], b[1]), y1 = Math.min(a[1] + a[3], b[1] + b[3]); if (y1 - y0 > 50) out.push([a[0] + a[2], y0, gx, y1 - y0, "v"]); }
      if (gy >= 100 && gy <= 200) { const x0 = Math.max(a[0], b[0]), x1 = Math.min(a[0] + a[2], b[0] + b[2]); if (x1 - x0 > 50) out.push([x0, a[1] + a[3], x1 - x0, gy, "h"]); }
    }));
    let W = out.flatMap(wl => {   // sprauga, ko (arī daļēji) aizpilda telpa (dzēsta siena / zona), nav siena — tāpat kā plānā un karkasā
      const v = wl[4] === "v", [p, q, l, m] = v ? [1, 3, 0, 2] : [0, 2, 1, 3];
      const cov = R.filter(r => r[l] <= wl[l] + 1 && r[l] + r[m] >= wl[l] + wl[m] - 1).map(r => [Math.max(wl[p], r[p]), Math.min(wl[p] + wl[q], r[p] + r[q])]).filter(c => c[1] - c[0] > 1).sort((a, b) => a[0] - b[0]);
      if (!cov.length) return [wl];
      const parts = []; let cur = wl[p]; cov.forEach(([a, b]) => { if (a > cur + 50) parts.push([cur, a]); cur = Math.max(cur, b); }); if (wl[p] + wl[q] > cur + 50) parts.push([cur, wl[p] + wl[q]]);
      return parts.map(([a, b]) => { const n = wl.slice(); n[p] = a; n[q] = b - a; return n; });
    });
    if (l !== "loft") {
      (M.wallCuts || []).forEach(([o, c, a, b]) => { W = W.flatMap(wl => { if (wl[4] !== o) return [wl]; const v = o === "v", [p, q, i, j] = v ? [1, 3, 0, 2] : [0, 2, 1, 3];
        if (Math.abs(wl[i] + wl[j] / 2 - c) > 3) return [wl]; const s0 = wl[p], s1 = wl[p] + wl[q]; if (b <= s0 || a >= s1) return [wl];
        const parts = []; if (a > s0 + 1) parts.push([s0, a]); if (b < s1 - 1) parts.push([b, s1]); return parts.map(([u0, u1]) => { const n = wl.slice(); n[p] = u0; n[q] = u1 - u0; return n; }); }); });
      (M.freeWalls || []).forEach(f => W.push([f[0], f[1], f[2], f[3], f[4]]));
    }
    W = W.map(w => w.slice());
    for (let i = 0; i < W.length; i++) for (let j = W.length - 1; j > i; j--) {   // vienas līnijas posmi pāri krustojumam = viena siena
      const A = W[i], B = W[j]; if (A[4] !== B[4]) continue;
      const [p, q, a, b] = A[4] === "v" ? [1, 3, 0, 2] : [0, 2, 1, 3];
      if (Math.abs(A[a] - B[a]) > 1 || Math.abs(A[b] - B[b]) > 1 || B[p] > A[p] + A[q] + 200 || A[p] > B[p] + B[q] + 200) continue;
      const s0 = Math.min(A[p], B[p]), s1 = Math.max(A[p] + A[q], B[p] + B[q]); A[p] = s0; A[q] = s1 - s0; W.splice(j, 1); j = W.length;
    }
    return W;
  }
  function wallMids(l, axis) {   // sienu vidus punkti gar sienu (kā ArchiCAD vidus snap)
    const X = axis === "x"; return wallStrips(l).filter(w => (w[4] === "h") === X).map(w => X ? w[0] + w[2] / 2 : w[1] + w[3] / 2);
  }
  function wallEdges(l, axis) {   // sienu virsmas un gali pa asi + ārsienas iekšpuse; mansardā arī 1. stāva starpsienu malas un asis
    const X = axis === "x", c = [T, (X ? M.W : M.D) - T];
    wallStrips(l).forEach(w => c.push(X ? w[0] : w[1], X ? w[0] + w[2] : w[1] + w[3]));
    if (l === "loft") mainPartWalls().forEach(w => { if (w.axis === axis) c.push(w.lo, w.mid, w.hi); });
    return c;
  }
  function snapWallPt(l, axis, v, rad) {   // vispirms reālās sienas (virsma, gals), tikai tad pārējie punkti
    const r1 = Math.max(pxmm(l, 10, 200), rad || 0); let best = null;
    wallEdges(l, axis).forEach(t => { if (Math.abs(t - v) < r1 && (best == null || Math.abs(t - v) < Math.abs(best - v))) best = t; });
    return best != null ? best : snapAx(l, axis, v, rad);
  }
  function zonePt(p, pts, l) {
    l = l || "main"; let x = snapWallPt(l, "x", p[0], 200), y = snapWallPt(l, "y", p[1], 200);
    if (pts.length) { const l = pts[pts.length - 1]; if (Math.abs(x - l[0]) >= Math.abs(y - l[1])) y = l[1]; else x = l[0];
      const v = place && +place.buf; if (v) { if (y === l[1]) x = l[0] + (p[0] < l[0] ? -v : v); else y = l[1] + (p[1] < l[1] ? -v : v); } }
    return [x, y];
  }
  // taisnleņķa daudzstūris → taisnstūru saraksts [x, y, w, h]
  function polyRects(pts) {
    const n = pts.length, ys = [...new Set(pts.map(q => q[1]))].sort((a, b) => a - b), out = [];
    for (let i = 0; i + 1 < ys.length; i++) {
      const y0 = ys[i], y1 = ys[i + 1], ym = (y0 + y1) / 2, xs = [];
      for (let j = 0; j < n; j++) { const a = pts[j], b = pts[(j + 1) % n]; if (Math.abs(a[0] - b[0]) < 1 && Math.min(a[1], b[1]) < ym && Math.max(a[1], b[1]) > ym) xs.push(a[0]); }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) if (xs[k + 1] - xs[k] > 1) { const m = out.find(r => Math.abs(r[0] - xs[k]) < 1 && Math.abs(r[2] - (xs[k + 1] - xs[k])) < 1 && Math.abs(r[1] + r[3] - y0) < 1); if (m) m[3] = +(m[3] + y1 - y0).toFixed(1); else out.push([xs[k], y0, +(xs[k + 1] - xs[k]).toFixed(1), +(y1 - y0).toFixed(1)]); }
    }
    return out.reduce((s, r) => s + r[2] * r[3], 0) < 250000 ? [] : out;
  }
  // jauna zona: vieta tiek nogriezta no visām esošajām telpām, nosaukumu raksta lietotājs
  function absorbRects(L, dead, skip) {
    if (!dead.length) return;
    const ov = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0);
    const adj = (q, d) => {   // [kopīgais garums, sprauga, virziens]
      let r = null;
      const gx1 = q[0] - (d[0] + d[2]), gx2 = d[0] - (q[0] + q[2]), gy1 = q[1] - (d[1] + d[3]), gy2 = d[1] - (q[1] + q[3]), ox = ov(q[1], q[1] + q[3], d[1], d[1] + d[3]), oy = ov(q[0], q[0] + q[2], d[0], d[0] + d[2]);
      if (ox > 50) { if (gx1 > -1 && gx1 <= 320) r = [ox, Math.max(0, gx1), "r"]; else if (gx2 > -1 && gx2 <= 320) r = [ox, Math.max(0, gx2), "l"]; }
      if (!r && oy > 50) { if (gy1 > -1 && gy1 <= 320) r = [oy, Math.max(0, gy1), "b"]; else if (gy2 > -1 && gy2 <= 320) r = [oy, Math.max(0, gy2), "t"]; }
      return r;
    };
    let best = -1, bs = 0, bz = false;
    L.rooms.forEach((rm, j) => { if (j === skip) return; let z0 = 0, z1 = 0;
      rm.r.forEach(q => dead.forEach(d => { const a = adj(q, d); if (a) { if (a[1] < 1) z0 += a[0]; else z1 += a[0]; } }));
      const zero = z0 > 0, sc = zero ? z0 : z1; if (sc > 0 && ((zero && !bz) || (zero === bz && (zero ? sc > bs : (best < 0 || sc < bs))))) { best = j; bs = sc; bz = zero; } });   // bez spraugas: lielākais kopīgais garums; ar sienu starpā: tā telpa, kurai nodzēš vismazāk sienas (citu telpu, piem. WC, sienas paliek)
    if (best < 0) return;
    dead.forEach(d => {
      let e = d.slice();
      for (const q of L.rooms[best].r) { const a = adj(q, d); if (!a || a[1] < 1) continue;
        if (a[2] === "r") e = [d[0], d[1], d[2] + a[1], d[3]]; else if (a[2] === "l") e = [d[0] - a[1], d[1], d[2] + a[1], d[3]]; else if (a[2] === "b") e = [d[0], d[1], d[2], d[3] + a[1]]; else e = [d[0], d[1] - a[1], d[2], d[3] + a[1]]; break; }
      L.rooms[best].r.push(e.map(v => +v.toFixed(1)));
    });
  }
  // ---- mājas kontūra no ārsienām (kā ArchiCAD): taisnleņķa slēgta polilīnija nosaka ārsienu loku; telpas tiek apgrieztas pa iekšējo malu ----
  function inPolyPt(P, x, y) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; }
  function distPoly(P, x, y) { let d = 1e9; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L2)); d = Math.min(d, Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy)); } return d; }
  function clipRectsTo(R, P) {   // taisnstūri [x,y,w,h] ∩ taisnleņķa daudzstūris → taisnstūri
    const out = [];
    R.forEach(([x, y, w, h]) => {
      const xs = [...new Set([x, x + w, ...P.map(q => q[0]).filter(v => v > x && v < x + w)])].sort((a, b) => a - b), ys = [...new Set([y, y + h, ...P.map(q => q[1]).filter(v => v > y && v < y + h)])].sort((a, b) => a - b), rows = [];
      for (let j = 0; j + 1 < ys.length; j++) {
        const runs = []; for (let i = 0; i + 1 < xs.length; i++) if (inPolyPt(P, (xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2)) { const l = runs[runs.length - 1]; if (l && Math.abs(l[1] - xs[i]) < .5) l[1] = xs[i + 1]; else runs.push([xs[i], xs[i + 1]]); }
        runs.forEach(([a, b]) => { const m = rows.find(r => Math.abs(r[0] - a) < .5 && Math.abs(r[2] - (b - a)) < .5 && Math.abs(r[1] + r[3] - ys[j]) < .5); if (m) m[3] = +(m[3] + ys[j + 1] - ys[j]).toFixed(1); else rows.push([a, ys[j], +(b - a).toFixed(1), +(ys[j + 1] - ys[j]).toFixed(1)]); });
      }
      rows.forEach(r => { if (r[2] >= 200 && r[3] >= 200) out.push(r); });
    });
    return out;
  }
  function insetPoly(poly, d) {   // taisnleņķa daudzstūris uz iekšu par d (tas pats, ko cad.js inset)
    const n = poly.length, s = Math.sign(poly.reduce((a, [x, y], i) => { const [x2, y2] = poly[(i + 1) % n]; return a + x * y2 - x2 * y; }, 0)) || 1;
    const nrm = i => { const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % n], L = Math.hypot(x2 - x1, y2 - y1); return [-(y2 - y1) / L * s, (x2 - x1) / L * s]; };
    return poly.map((p, i) => { const a = nrm((i - 1 + n) % n), b = nrm(i); return [p[0] + d * (a[0] + b[0]), p[1] + d * (a[1] + b[1])]; });
  }
  function houseContour(N, pts) {   // N: modelis (klons), pts: kontūra stūri; atgriež N vai { err }
    let c = pts.map(q => [q[0], q[1]]);
    const l = c[c.length - 1]; if (Math.abs(l[0] - c[0][0]) > 1 && Math.abs(l[1] - c[0][1]) > 1) c.push([c[0][0], l[1]]);
    c = c.filter((q, i) => { const a = c[(i + c.length - 1) % c.length], b = c[(i + 1) % c.length]; return !((Math.abs(a[0] - q[0]) < 1 && Math.abs(q[0] - b[0]) < 1) || (Math.abs(a[1] - q[1]) < 1 && Math.abs(q[1] - b[1]) < 1)); });   // taisnā leņķī neesošos punktus izmet
    if (c.length < 4 || c.some((q, i) => { const b = c[(i + 1) % c.length]; return Math.abs(q[0] - b[0]) > 1 && Math.abs(q[1] - b[1]) > 1; })) return { err: "Kontūram jābūt slēgtam ar taisniem leņķiem." };
    const x0 = Math.min(...c.map(q => q[0])), y0 = Math.min(...c.map(q => q[1])), x1 = Math.max(...c.map(q => q[0])), y1 = Math.max(...c.map(q => q[1]));
    if (x1 - x0 < 3000 || y1 - y0 < 2500) return { err: "Māja par mazu (vismaz 3 × 2,5 m)." };
    const dx = -x0, dy = -y0, sh = q => [+(q[0] + dx).toFixed(1), +(q[1] + dy).toFixed(1)];
    if (dx) mapModel(N, "x", v => v + dx); if (dy) mapModel(N, "y", v => v + dy);
    const shPts = a => (a || []).map(q => q.length > 2 ? [+(q[0] + dx).toFixed(1), +(q[1] + dy).toFixed(1), ...q.slice(2)] : sh(q));
    if (N.porch) { const pc = N.porch; if (pc.poly) pc.poly = shPts(pc.poly); if (pc.stepPoly) pc.stepPoly = shPts(pc.stepPoly); if (pc.posts) pc.posts = shPts(pc.posts); if (pc.step) { pc.step[0] += dx; pc.step[2] += dx; pc.step[1] += dy; pc.step[3] += dy; } }
    (N.terraces || []).forEach(t => { t.poly = shPts(t.poly); if (t.posts) t.posts = shPts(t.posts); });
    (N.posts || []).forEach(q => { q.x = +(q.x + dx).toFixed(1); q.y = +(q.y + dy).toFixed(1); });
    [N, N.loft].forEach(L => { if (L && L.stampAt) Object.keys(L.stampAt).forEach(k => { L.stampAt[k] = sh(L.stampAt[k]); }); });
    (N.freeWalls || []).forEach(f => { f[0] = +(f[0] + dx).toFixed(1); f[1] = +(f[1] + dy).toFixed(1); });
    (N.wallCuts || []).forEach(w => { const v = w[0] === "v"; w[1] = +(w[1] + (v ? dx : dy)).toFixed(1); w[2] = +(w[2] + (v ? dy : dx)).toFixed(1); w[3] = +(w[3] + (v ? dy : dx)).toFixed(1); });
    c = c.map(sh);
    const area = c.reduce((s, q, i) => s + q[0] * c[(i + 1) % c.length][1] - c[(i + 1) % c.length][0] * q[1], 0); if (area < 0) c.reverse();   // pulksteņrādītāja virzienā (kā pārējie modeļi)
    N.W = +(x1 - x0).toFixed(1); N.D = +(y1 - y0).toFixed(1); N.poly = c;
    const inner = insetPoly(c, T), blank = (N.rooms || []).length < 2;   // telpas sākas no ārsienas iekšējās malas
    [N, N.loft].forEach(L => { if (!L || !L.rooms) return; L.rooms.forEach(rm => { rm.r = clipRectsTo(rm.r, inner); });
      const keepIdx = L.rooms.map((rm, i) => rm.r.length || rm.void ? i : -1).filter(i => i >= 0);
      if (keepIdx.length !== L.rooms.length) { const map = {}; keepIdx.forEach((o, ni) => { map[o] = ni; }); ["stampAt", "stampScale"].forEach(k => { const o = L[k] || {}, r = {}; Object.keys(o).forEach(j => { if (map[j] != null) r[map[j]] = o[j]; }); L[k] = r; }); L.rooms = keepIdx.map(i => L.rooms[i]); }
      const near = (x, y) => distPoly(c, x, y) <= T + 60 || inPolyPt(inner, x, y);
      L.windows = (L.windows || []).filter(w => near(w.o === "h" ? w.x + w.len / 2 : w.x + T / 2, w.o === "h" ? w.y + T / 2 : w.y + w.len / 2));
      L.doors = (L.doors || []).filter(d => near(d.o === "h" ? d.x + d.w / 2 : d.x + d.th / 2, d.o === "h" ? d.y + d.th / 2 : d.y + d.w / 2)); });
    if (blank || !N.rooms.length) {   // tukša māja: viena telpa aizpilda visu jauno kontūru
      const r0 = (N.rooms || [])[0] || { n: "Telpa 1", en: "Room 1" }; r0.r = polyRects(inner); N.rooms = [r0]; N.stampAt = {}; N.levelAt = [N.rooms[0].r[0][0] + 700, N.rooms[0].r[0][1] + 700];
    }
    if (N.axes && N.axes.x && N.axes.x.length <= 2 && N.axes.y && N.axes.y.length <= 2) N.axes = { x: [[0, N.axes.x[0] ? N.axes.x[0][1] : "1"], [N.W, N.axes.x[1] ? N.axes.x[1][1] : "2"]], y: [[0, N.axes.y[0] ? N.axes.y[0][1] : "A"], [N.D, N.axes.y[1] ? N.axes.y[1][1] : "B"]] };
    return N;
  }
  // mansarda margu līnijas (sw >= 25) un atvērtās daļas krustlīnijas (dash: 1) pielāgojas mansarda paneļa robežai
  function loftSyncLines(N0) {
    if (!N0 || !N0.loft || !N0.loft.rooms) return;
    const L = N0.loft, sol = [], vd = [];
    L.rooms.forEach(rm => (rm.r || []).forEach(q => { if (q[2] > 1 && q[3] > 1) (rm.void ? vd : sol).push(q); }));
    if (!sol.length || !vd.length) return;
    const raw = [];
    sol.forEach(a => vd.forEach(b => {
      // vertikālā kopīgā mala
      if (Math.abs(a[0] + a[2] - b[0]) < 1.5 || Math.abs(b[0] + b[2] - a[0]) < 1.5) {
        const x = Math.abs(a[0] + a[2] - b[0]) < 1.5 ? a[0] + a[2] : a[0];
        const y0 = Math.max(a[1], b[1]), y1 = Math.min(a[1] + a[3], b[1] + b[3]);
        if (y1 - y0 > 20) raw.push({ o: "v", at: +x.toFixed(1), lo: +y0.toFixed(1), hi: +y1.toFixed(1) });
      }
      // horizontālā kopīgā mala
      if (Math.abs(a[1] + a[3] - b[1]) < 1.5 || Math.abs(b[1] + b[3] - a[1]) < 1.5) {
        const y = Math.abs(a[1] + a[3] - b[1]) < 1.5 ? a[1] + a[3] : a[1];
        const x0 = Math.max(a[0], b[0]), x1 = Math.min(a[0] + a[2], b[0] + b[2]);
        if (x1 - x0 > 20) raw.push({ o: "h", at: +y.toFixed(1), lo: +x0.toFixed(1), hi: +x1.toFixed(1) });
      }
    }));
    raw.sort((p, q) => p.o.localeCompare(q.o) || p.at - q.at || p.lo - q.lo);
    const segs = [];
    for (const s of raw) {
      const prev = segs[segs.length - 1];
      if (prev && prev.o === s.o && Math.abs(prev.at - s.at) < 1.5 && s.lo <= prev.hi + 1.5) prev.hi = Math.max(prev.hi, s.hi);
      else segs.push({ ...s });
    }
    const fl = L.furniture || [], hadRail = fl.some(f => f[0] === "Ln" && f[5] && +f[5].sw >= 25), hadDash = fl.some(f => f[0] === "Ln" && f[5] && f[5].dash);
    const keep = fl.filter(f => !(f[0] === "Ln" && f[5] && (+f[5].sw >= 25 || f[5].dash)));
    if (hadRail || segs.length) segs.forEach(s => keep.push(s.o === "v" ? ["Ln", s.at, s.lo, s.at, s.hi, { sw: 30 }] : ["Ln", s.lo, s.at, s.hi, s.at, { sw: 30 }]));
    if (hadDash) {
      const bigV = vd.slice().sort((a, b) => b[2] * b[3] - a[2] * a[3])[0];
      if (bigV) {
        const x0 = +bigV[0].toFixed(1), y0 = +bigV[1].toFixed(1), x1 = +(bigV[0] + bigV[2]).toFixed(1), y1 = +(bigV[1] + bigV[3]).toFixed(1);
        keep.push(["Ln", x0, y0, x1, y1, { dash: 1 }], ["Ln", x1, y0, x0, y1, { dash: 1 }]);
      }
    }
    L.furniture = keep;
  }
  // [MM] jaunā zona nepārklāj sienas: no tās izgriež ārsienu, brīvās sienas un starpsienas (spraugas starp citām telpām); paliek gabals, kas saistīts ar lielāko
  function zoneClip(N, R, redo) {
    const sub = (L, w) => L.flatMap(q => { const [x0, y0, x1, y1] = [q[0], q[1], q[0] + q[2], q[1] + q[3]], [a0, b0, a1, b1] = w;
      if (a1 <= x0 + 0.5 || a0 >= x1 - 0.5 || b1 <= y0 + 0.5 || b0 >= y1 - 0.5) return [q];
      const o = [], A = (u0, v0, u1, v1) => { if (u1 - u0 > 1 && v1 - v0 > 1) o.push([u0, v0, +(u1 - u0).toFixed(1), +(v1 - v0).toFixed(1)]); }, ix0 = Math.max(x0, a0), ix1 = Math.min(x1, a1);
      A(x0, y0, x1, Math.max(y0, b0)); A(x0, Math.min(y1, b1), x1, y1); A(x0, Math.max(y0, b0), ix0, Math.min(y1, b1)); A(ix1, Math.max(y0, b0), x1, Math.min(y1, b1)); return o; });
    const Tw = window.__TGEO || T;
    let L = R.map(q => { const x0 = Math.max(q[0], Tw), y0 = Math.max(q[1], Tw), x1 = Math.min(q[0] + q[2], N.W - Tw), y1 = Math.min(q[1] + q[3], N.D - Tw); return [x0, y0, +(x1 - x0).toFixed(1), +(y1 - y0).toFixed(1)]; }).filter(q => q[2] > 1 && q[3] > 1);
    const W = (N.freeWalls || []).map(f => [f[0], f[1], f[0] + f[2], f[1] + f[3]]), RR = (N.rooms || []).filter((rm, ri) => ri !== redo).flatMap(rm => rm.r || []);
    if (!N.sienas_v2) RR.forEach(p => RR.forEach(q => { if (p === q) return; const gx = q[0] - (p[0] + p[2]), gy = q[1] - (p[1] + p[3]);
      if (gx >= 100 && gx <= 200) { const y0 = Math.max(p[1], q[1]), y1 = Math.min(p[1] + p[3], q[1] + q[3]); if (y1 - y0 > 50) W.push([p[0] + p[2], y0, q[0], y1]); }
      if (gy >= 100 && gy <= 200) { const x0 = Math.max(p[0], q[0]), x1 = Math.min(p[0] + p[2], q[0] + q[2]); if (x1 - x0 > 50) W.push([x0, p[1] + p[3], x1, q[1]]); } }));
    W.forEach(w => { L = sub(L, w); });
    if (L.length < 2) return L;
    const big = L.slice().sort((a, b) => b[2] * b[3] - a[2] * a[3])[0], keep = [big], tch = (a, b) => Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]) >= -0.5 && Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]) >= -0.5 && (Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]) > 1 || Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]) > 1);
    for (let ch = true; ch;) { ch = false; L.forEach(q => { if (!keep.includes(q) && keep.some(k => tch(k, q))) { keep.push(q); ch = true; } }); }
    return keep;
  }
  function zoneAdd(N0, R, redo, lvn) {
    if (lvn !== "loft") { R = zoneClip(N0, R, redo); if (!R.length) return { miss: "Šeit ir siena: zonu liek telpas iekšpusē." }; }   // lvn = "loft": mansarda telpas kontūra maiņa (eksplikācija seko, jo laukums rēķinās no kontūra)
    const N = lvn === "loft" && N0.loft ? N0.loft : N0;
    N.rooms = N.rooms || [];
    const hasR = redo != null && N.rooms[redo], old = hasR ? N.rooms[redo].r : null;
    if (hasR) N.rooms[redo].r = [];
    N.rooms.forEach((rm, ri) => { if (ri === redo) return; R.forEach(([x0, y0, w, h]) => { const x1 = x0 + w, y1 = y0 + h, out = []; rm.r.forEach(q => {
      const qx1 = q[0] + q[2], qy1 = q[1] + q[3];
      if (x1 <= q[0] || x0 >= qx1 || y1 <= q[1] || y0 >= qy1) { out.push(q); return; }
      const ix0 = Math.max(x0, q[0]), ix1 = Math.min(x1, qx1), iy0 = Math.max(y0, q[1]), iy1 = Math.min(y1, qy1), A = (a, b, c, d) => c - a > 1 && d - b > 1 && out.push([a, b, +(c - a).toFixed(1), +(d - b).toFixed(1)]);
      A(q[0], q[1], qx1, iy0); A(q[0], iy1, qx1, qy1); A(q[0], iy0, ix0, iy1); A(ix1, iy0, qx1, iy1); }); rm.r = out; }); });
    if (N.rooms.some((rm, ri) => ri !== redo && !rm.r.length)) return { miss: "Zona pilnībā aizsedz citu telpu. Zīmē mazāku." };
    const big = R.slice().sort((a, b) => b[2] * b[3] - a[2] * a[3])[0], ctr = [+(big[0] + big[2] / 2).toFixed(1), +(big[1] + big[3] / 2).toFixed(1)];
    N.stampAt = N.stampAt || {}; N.stampScale = N.stampScale || {};
    N.rooms.forEach((rm, ri) => { if (ri === redo) return; const sa = N.stampAt[ri]; if (sa && !rm.r.some(q => sa[0] >= q[0] && sa[0] <= q[0] + q[2] && sa[1] >= q[1] && sa[1] <= q[1] + q[3])) { const b = rm.r.slice().sort((a, b) => b[2] * b[3] - a[2] * a[3])[0]; if (b) N.stampAt[ri] = [+(b[0] + b[2] / 2).toFixed(1), +(b[1] + b[3] / 2).toFixed(1)]; } });
    if (hasR) {   // esošas telpas kontūra maiņa: vecais laukums, kas vairs nav telpā, pievienojas blakus telpai (mansardā: atvērtajai zonai)
      N.rooms[redo].r = R.map(q => q.slice());
      let rest = old.map(q => q.slice());
      R.forEach(([x0, y0, w, h]) => { const x1 = x0 + w, y1 = y0 + h, out = []; rest.forEach(q => {
        const qx1 = q[0] + q[2], qy1 = q[1] + q[3];
        if (x1 <= q[0] || x0 >= qx1 || y1 <= q[1] || y0 >= qy1) { out.push(q); return; }
        const ix0 = Math.max(x0, q[0]), ix1 = Math.min(x1, qx1), iy0 = Math.max(y0, q[1]), iy1 = Math.min(y1, qy1), A = (a, b, c, d) => c - a > 1 && d - b > 1 && out.push([a, b, +(c - a).toFixed(1), +(d - b).toFixed(1)]);
        A(q[0], q[1], qx1, iy0); A(q[0], iy1, qx1, qy1); A(q[0], iy0, ix0, iy1); A(ix1, iy0, qx1, iy1); }); rest = out; });
      if (lvn !== "loft") {
        const allR = (N.rooms || []).flatMap(rm => rm.r || []);
        rest.forEach(q => {
          if (Math.min(q[2], q[3]) >= 400) return;
          const th = Math.min(q[2], q[3]), ln = Math.max(q[2], q[3]);
          if (th < 80 || th > 260 || ln < 100) return;
          const v = q[2] <= q[3], lo = v ? q[0] : q[1], hi = lo + th, u0 = v ? q[1] : q[0], u1 = u0 + ln;
          const touchLo = allR.some(r => Math.abs((v ? r[0] + r[2] : r[1] + r[3]) - lo) <= 5 && Math.min(v ? r[1] + r[3] : r[0] + r[2], u1) - Math.max(v ? r[1] : r[0], u0) > 50);
          const touchHi = allR.some(r => Math.abs((v ? r[0] : r[1]) - hi) <= 5 && Math.min(v ? r[1] + r[3] : r[0] + r[2], u1) - Math.max(v ? r[1] : r[0], u0) > 50);
          if (touchLo && touchHi) addWallCut(N, v ? "v" : "h", lo + th / 2, u0, u1);
        });
      }
      rest = rest.filter(q => Math.min(q[2], q[3]) >= 400);   // sienas platuma atlikumi nekļūst par jaunu telpu (atveres starp telpām saglabājas wallCuts)
      if (rest.length) {
        const vd = lvn === "loft" ? N.rooms.find((r, ri) => ri !== redo && r.void) : null;
        if (vd) {
          vd.r = mergeBoxes(vd.r.concat(rest).map(q => [q[0], q[1], q[0] + q[2], q[1] + q[3]])).map(b => [b[0], b[1], +(b[2] - b[0]).toFixed(1), +(b[3] - b[1]).toFixed(1)]);
        } else {
          const bg = rest.slice().sort((a, b) => b[2] * b[3] - a[2] * a[3])[0], ni = N.rooms.length;
          N.rooms.push({ n: "Telpa", en: "Room", r: rest }); N.stampAt[ni] = [+(bg[0] + bg[2] / 2).toFixed(1), +(bg[1] + bg[3] / 2).toFixed(1)]; N.stampScale[ni] = 0.7;
        }
      }
      const sa = N.stampAt[redo]; if (!sa || !R.some(q => sa[0] >= q[0] && sa[0] <= q[0] + q[2] && sa[1] >= q[1] && sa[1] <= q[1] + q[3])) N.stampAt[redo] = ctr;
      if (lvn === "loft") loftSyncLines(N0);
      return { N: N0, sel: { k: "stamp", i: redo, lv: lvn === "loft" ? "loft" : "main" } };
    }
    const lcnt = lvn === "loft" ? (N.rooms || []).filter(rm => !rm.void).length : 0;
    const nr = { n: lvn === "loft" ? (lcnt ? "LOFT " + (lcnt + 1) : "LOFT") : "Telpa", en: lvn === "loft" ? "Loft" : "Room", r: R.map(q => q.slice()) };
    const vi = lvn === "loft" ? N.rooms.findIndex(rm => rm.void) : -1;
    let ni;
    if (vi >= 0) {
      N.rooms.splice(vi, 0, nr); ni = vi;
      ["stampAt", "stampScale"].forEach(k => { const o = N[k] || {}, r = {}; Object.keys(o).forEach(j => { const n2 = +j; r[n2 >= vi ? n2 + 1 : n2] = o[j]; }); N[k] = r; });
    } else { N.rooms.push(nr); ni = N.rooms.length - 1; }
    N.stampAt[ni] = ctr; N.stampScale[ni] = 0.7;
    if (lvn === "loft") loftSyncLines(N0);
    return { N: N0, sel: { k: "stamp", i: ni, lv: lvn === "loft" ? "loft" : "main" }, nameFocus: true };
  }
  // būvasis manuāli: vieta = tuvākā mājas ārsienas mala (fasāde: 0, C24 ārmala: place.off uz iekšu), terases mala vai esoša ass
  function axisPos(v, o, off, free) {
    const X = o === "x", ix = X ? 0 : 1, P = M.poly && M.poly.length > 2 ? M.poly : [[0, 0], [M.W, 0], [M.W, M.D], [0, M.D]], c = [];
    P.forEach((p, i) => { const q = P[(i + 1) % P.length]; if (Math.abs(p[ix] - q[ix]) > 1) return; const e = p[ix], m = (p[1 - ix] + q[1 - ix]) / 2, pt = X ? [e + 5, m] : [m, e + 5]; c.push(free ? e : inPolyPt(P, pt[0], pt[1]) ? e + off : e - off); });
    (M.terraces || []).forEach(t => { if (!t.hidePlan) (t.poly || []).forEach(q => c.push(q[ix])); });
    ((M.axes || {})[o] || []).forEach(a => c.push(a[0]));
    let best = null; c.forEach(t => { if (Math.abs(t - v) < (free ? 120 : 300) && (best == null || Math.abs(t - v) < Math.abs(best - v))) best = t; });
    return best != null ? Math.round(best * 10) / 10 : r10(v);
  }
  function axPreview(cx, cy) {
    const bl = terBlock(); if (!bl) return;
    const p = toLocal(bl.g, cx, cy), o = overlay(bl.g); o.querySelectorAll(".gh").forEach(e => e.remove());
    const k = ek(bl), g = mk(o, "g", { class: "gh" }), X = place.o === "x", pos = axisPos(X ? p[0] : p[1], place.o, place.off || 0, place.snap === "brivi");
    mk(g, "line", X ? { x1: pos, y1: -1500, x2: pos, y2: M.D + 1500, stroke: ACC, "stroke-width": 1.2 / k, "stroke-dasharray": `${6 / k} ${2 / k} ${1 / k} ${2 / k}` } : { x1: -1500, y1: pos, x2: M.W + 1500, y2: pos, stroke: ACC, "stroke-width": 1.2 / k, "stroke-dasharray": `${6 / k} ${2 / k} ${1 / k} ${2 / k}` });
    label(g, (X ? pos : p[0]) + 3 / k, (X ? p[1] : pos) - 3 / k, `${Math.round(pos)} mm`);
  }
  function apbPreview(cx, cy) {
    const bl = terBlock(); if (!bl) return;
    const p = toLocal(bl.g, cx, cy), o = overlay(bl.g); o.querySelectorAll(".gh").forEach(e => e.remove());
    const k = ek(bl), g = mk(o, "g", { class: "gh" }), st = { fill: "rgba(34,102,216,.12)", stroke: ACC, "stroke-width": 1.2 / k, "stroke-dasharray": `${2.4 / k} ${1.6 / k}` };
    let all, q;
    if (place.mode === "rect") {
      q = [snapAx("main", "x", p[0], 200), snapAx("main", "y", p[1], 200)]; const a = place.p0;
      all = a ? [a, [q[0], a[1]], q, [a[0], q[1]]] : [q];
    } else { const pts = place.pts || []; q = zonePt(p, pts); all = pts.concat([q]); pts.forEach(a => snapMark(g, a, true, k)); }
    if (all.length > 1) mk(g, "polyline", Object.assign({ points: (all.length > 2 ? all.concat([all[0]]) : all).map(a => a.join(",")).join(" ") }, st));
    snapMark(g, q, false, k);
    let t = "Apbūves laukums: uzklikšķini pirmo stūri";
    if (all.length > 2) { const ar = Math.abs(all.reduce((a_, c, i) => a_ + c[0] * all[(i + 1) % all.length][1] - all[(i + 1) % all.length][0] * c[1], 0)) / 2e6; t = ar.toFixed(2).replace(".", ",") + " m²" + (place.mode === "rect" ? "" : "  · klikšķis pirmajā punktā noslēdz"); }
    label(g, q[0] + 3 / k, q[1] - 3 / k, t);
  }
  const T0 = T;
  // [MM] zonas aizpildīšana kā ArchiCAD: klikšķis vietā starp sienām → zona aizpilda visu norobežoto laukumu; nosaukums pēc mēbelēm
  function fillComps(N) {
    const T = window.__TGEO || T0;   // ārsienas biezums no pīrāga (T no zonām pēc dzēšanas var būt nepareizs)
    const W = N.W, D = N.D, P = N.poly && N.poly.length > 2 ? N.poly : [[0, 0], [W, 0], [W, D], [0, D]];
    const B = (N.freeWalls || []).map(f => [f[0], f[1], f[0] + f[2], f[1] + f[3]]);
    const inP = (x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
    const sd = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L)); return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy); };
    const free = (x, y) => inP(x, y) && P.every((a, i) => sd(x, y, a, P[(i + 1) % P.length]) > T - 0.5) && !B.some(b => x > b[0] && x < b[2] && y > b[1] && y < b[3]);
    const us = v => [...new Set(v.map(z => +(+z).toFixed(1)))].sort((a, b) => a - b);
    const xs = us([...P.flatMap(q => [q[0] - T, q[0] + T]), ...B.flatMap(b => [b[0], b[2]])].filter(x => x >= T - 0.5 && x <= W - T + 0.5));
    const ys = us([...P.flatMap(q => [q[1] - T, q[1] + T]), ...B.flatMap(b => [b[1], b[3]])].filter(y => y >= T - 0.5 && y <= D - T + 0.5));
    const nx = xs.length - 1, ny = ys.length - 1, ok = [], lab = new Int32Array(Math.max(0, nx * ny)).fill(-1);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) ok[j * nx + i] = xs[i + 1] - xs[i] > 0.05 && ys[j + 1] - ys[j] > 0.05 && free((xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2);
    const comps = [];
    for (let s = 0; s < nx * ny; s++) { if (!ok[s] || lab[s] >= 0) continue;
      const id = comps.length, st = [s], cells = []; lab[s] = id;
      while (st.length) { const c = st.pop(), i = c % nx, j = (c - i) / nx; cells.push(c);
        [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]].forEach(([a, b]) => { if (a < 0 || b < 0 || a >= nx || b >= ny) return; const q = b * nx + a; if (ok[q] && lab[q] < 0) { lab[q] = id; st.push(q); } }); }
      // šūnas → taisnstūri: rindās nepārtraukti posmi, tad vienādi posmi blakus rindās apvienojas
      const rows = {}; cells.forEach(c => { const i = c % nx, j = (c - i) / nx; (rows[j] = rows[j] || []).push(i); });
      let open = [], R = [];
      Object.keys(rows).map(Number).sort((a, b) => a - b).forEach(j => { const I = rows[j].sort((a, b) => a - b), segs = [];
        I.forEach(i => { const l = segs[segs.length - 1]; if (l && l[1] === i) l[1] = i + 1; else segs.push([i, i + 1]); });
        const nxt = []; segs.forEach(sg => { const o = open.find(q => q.a === sg[0] && q.b === sg[1] && q.j1 === j); if (o) { o.j1 = j + 1; nxt.push(o); } else nxt.push({ a: sg[0], b: sg[1], j0: j, j1: j + 1 }); });
        open.filter(o => !nxt.includes(o)).forEach(o => R.push(o)); open = nxt; });
      R = R.concat(open).map(o => [xs[o.a], ys[o.j0], +(xs[o.b] - xs[o.a]).toFixed(1), +(ys[o.j1] - ys[o.j0]).toFixed(1)]);
      comps.push(R); }
    return comps;
  }
  const ZNAMES = { wc: ["WC", "WC"], bath: ["Vannas istaba", "Bathroom"], kitliv: ["Virtuve + dzīvojamā", "Kitchen + living"], kit: ["Virtuve", "Kitchen"], liv: ["Dzīvojamā istaba", "Living room"], bed: ["Guļamistaba", "Bedroom"], wr: ["Garderobe", "Wardrobe"], hall: ["Gaitenis", "Hall"], room: ["Telpa", "Room"] };
  function zoneName(R, kinds) {
    const has = re => kinds.some(k => re.test(k)), A = R.reduce((s, q) => s + q[2] * q[3], 0) / 1e6;
    if (has(/shower|bath|tub/)) return ZNAMES.bath;
    if (has(/toilet|basin/)) return ZNAMES.wc;
    if (has(/kitchen|hob|fridge|sink/)) return ZNAMES[has(/sofa|galds|arm|tv/) || A > 12 ? "kitliv" : "kit"];
    if (has(/sofa|galds|arm|tv/)) return ZNAMES.liv;
    if (has(/bed/)) return ZNAMES.bed;
    if (has(/wardrobe/)) return ZNAMES[A < 4 ? "wr" : "room"];
    if (has(/trepes|kapnes/)) return ZNAMES.hall;
    return ZNAMES.room;
  }
  function zoneFill(N, p, all, bl) {
    const comps = fillComps(N).filter(R => R.reduce((s, q) => s + q[2] * q[3], 0) > 0.3e6);
    const inR = (R, x, y) => R.some(q => x >= q[0] - 1 && x <= q[0] + q[2] + 1 && y >= q[1] - 1 && y <= q[1] + q[3] + 1);
    const nNamed = R => (N.rooms || []).filter(rm => rm.n && rm.n !== "Telpa" && (rm.r || []).some(q => inR(R, q[0] + q[2] / 2, q[1] + q[3] / 2))).length;
    let pick = all ? comps : comps.filter(R => inR(R, p[0], p[1]));
    if (!pick.length) return { miss: "Šeit nav brīvas vietas starp sienām." };
    pick = pick.filter(R => nNamed(R) <= 1);   // laukumā vairākas nosauktas zonas (sienās atveres): neaiztiek
    if (!pick.length) return { miss: "Šajā laukumā jau ir vairākas zonas (starp tām sienās ir atveres). Aizver kontūru ar sienu vai zīmē zonu ar rokām." };
    const fb = (() => { try { return furnBoxes(bl); } catch (_) { return {}; } })(), kindsIn = R => Object.keys(fb).filter(i => { const b = fb[i]; return inR(R, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2); }).map(i => { let f = (N.furniture || [])[+i]; while (f && f[0] === "_rot") f = f[4]; return f ? String(f[0]) : ""; });
    const cen = r => [r[0] + r[2] / 2, r[1] + r[3] / 2];
    N.rooms = N.rooms || []; N.stampAt = N.stampAt || {}; N.stampScale = N.stampScale || {};
    const old = N.rooms.map((rm, i) => ({ rm, i, sa: N.stampAt[i], ss: N.stampScale[i] }));
    let keep = old, sel1 = null;
    const subR = (L, [x0, y0, w, h]) => { const x1 = x0 + w, y1 = y0 + h; return L.flatMap(q => { const qx1 = q[0] + q[2], qy1 = q[1] + q[3];
      if (x1 <= q[0] + 0.5 || x0 >= qx1 - 0.5 || y1 <= q[1] + 0.5 || y0 >= qy1 - 0.5) return [q];
      const o = [], ix0 = Math.max(x0, q[0]), ix1 = Math.min(x1, qx1), iy0 = Math.max(y0, q[1]), iy1 = Math.min(y1, qy1), A = (a, b, c, d) => c - a > 1 && d - b > 1 && o.push([a, b, +(c - a).toFixed(1), +(d - b).toFixed(1)]);
      A(q[0], q[1], qx1, iy0); A(q[0], iy1, qx1, qy1); A(q[0], iy0, ix0, iy1); A(ix1, iy0, qx1, iy1); return o; }); };
    const fwR = (N.freeWalls || []).map(f => [f[0], f[1], f[2], f[3]]);
    const made = pick.map(R => {   // esošās zonas, kuru centrs ir šajā laukumā, aizstāj; pārējām pārklātajām zonām nogriež aizpildīto daļu
      const ov = old.filter(o => (o.rm.r || []).some(q => inR(R, ...cen(q))));
      keep = keep.filter(o => !ov.includes(o));
      const named = ov.filter(o => o.rm.n && o.rm.n !== "Telpa").sort((a, b) => b.rm.r.reduce((s, q) => s + q[2] * q[3], 0) - a.rm.r.reduce((s, q) => s + q[2] * q[3], 0))[0];
      const nm = named ? [named.rm.n, named.rm.en || named.rm.n] : zoneName(R, kindsIn(R)), big = R.slice().sort((a, b) => b[2] * b[3] - a[2] * a[3])[0];
      return { rm: { n: nm[0], en: nm[1], r: R }, sa: named && named.sa && inR(R, named.sa[0], named.sa[1]) ? named.sa : cen(big).map(v => +v.toFixed(1)), ss: named ? named.ss : 0.7 };
    });
    const cutBox = pick.flat();
    keep = keep.filter(o => {
      const ovl = (o.rm.r || []).some(q => cutBox.some(c => Math.min(q[0] + q[2], c[0] + c[2]) - Math.max(q[0], c[0]) > 1 && Math.min(q[1] + q[3], c[1] + c[3]) - Math.max(q[1], c[1]) > 1));
      if (!ovl) return true;
      let rr = o.rm.r; cutBox.forEach(c => { rr = subR(rr, c); }); fwR.forEach(c => { rr = subR(rr, c); });
      o.rm.r = rr; if (!rr.length) return false;
      if (o.sa && !inR(rr, o.sa[0], o.sa[1])) { const bg = rr.slice().sort((a, b) => b[2] * b[3] - a[2] * a[3])[0]; o.sa = cen(bg).map(v => +v.toFixed(1)); }
      return true;
    });
    const list = keep.map(o => ({ rm: o.rm, sa: o.sa, ss: o.ss })).concat(made);
    N.rooms = list.map(o => o.rm); N.stampAt = {}; N.stampScale = {};
    list.forEach((o, i) => { if (o.sa) N.stampAt[i] = o.sa; if (o.ss != null) N.stampScale[i] = o.ss; });
    if (!all) sel1 = { k: "stamp", i: N.rooms.length - 1, lv: "main" };
    return { N, sel: sel1 };
  }
  function zonePreview(cx, cy) {
    const bl = place.lv ? blocks().find(b => b.type === "plan" && b.lv === place.lv)
      : blocks().find(b => { if (b.type !== "plan") return false; const r = b.g.getBoundingClientRect(); return cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom; }) || terBlock();
    if (!bl) return;
    const zlv = bl.lv === "loft" ? "loft" : "main", p = toLocal(bl.g, cx, cy);
    document.querySelectorAll("g.mm-ov .gh").forEach(e => e.remove());
    const o = overlay(bl.g), k = ek(bl), g = mk(o, "g", { class: "gh" });
    if (place.t === "zone" && place.fill) {   // aizpildīšana: iekrāso laukumu zem kursora (vai visus)
      if (zlv === "loft") { label(g, p[0] + 3 / k, p[1] - 3 / k, "Aizpildīšana tikai 1. stāvā", k); return; }
      const inR = (R, x, y) => R.some(q => x >= q[0] && x <= q[0] + q[2] && y >= q[1] && y <= q[1] + q[3]);
      let cs = []; try { cs = fillComps(M).filter(R => R.reduce((s, q) => s + q[2] * q[3], 0) > 0.3e6); } catch (_) {}
      const sh = place.fill === "all" ? cs : cs.filter(R => inR(R, p[0], p[1]));
      sh.forEach(R => R.forEach(q => mk(g, "rect", { x: q[0], y: q[1], width: q[2], height: q[3], fill: "rgba(34,102,216,.16)", stroke: "none" })));
      const A = sh.reduce((s, R) => s + R.reduce((t, q) => t + q[2] * q[3], 0), 0) / 1e6;
      label(g, p[0] + 3 / k, p[1] - 3 / k, sh.length ? (place.fill === "all" ? `${sh.length} zonas · ` : "") + A.toFixed(2).replace(".", ",") + " m²" : "Klikšķini vietā starp sienām", k);
      return;
    }
    if (place.t === "zone" && !place.poly) {
      const q = [snapWallPt(zlv, "x", p[0], 200), snapWallPt(zlv, "y", p[1], 200)], a = place.p0;
      if (a) {
        const x0 = Math.min(a[0], q[0]), y0 = Math.min(a[1], q[1]), w = Math.abs(q[0] - a[0]), h = Math.abs(q[1] - a[1]);
        mk(g, "rect", { x: x0, y: y0, width: w, height: h, fill: "rgba(34,102,216,.14)", stroke: ACC, "stroke-width": 1.2 / k, "stroke-dasharray": `${2.4 / k} ${1.6 / k}` });
        snapMark(g, a, true, k); snapMark(g, q, false, k);
        label(g, q[0] + 3 / k, q[1] - 3 / k, `${Math.round(w)} × ${Math.round(h)} mm · ${(w * h / 1e6).toFixed(2)} m²`, k);
      } else {
        snapMark(g, q, false, k);
        label(g, q[0] + 3 / k, q[1] - 3 / k, zlv === "loft" ? "Mansarda panelis: pirmais stūris" : "Zona: pirmais stūris", k);
      }
      return;
    }
    const pts = place.pts || [], q = zonePt(p, pts, zlv), all = pts.concat([q]); place.cur = q; place.lx = cx; place.ly = cy;
    if (all.length > 1) mk(g, "polyline", { points: all.map(a => a.join(",")).join(" "), fill: pts.length > 1 ? "rgba(34,102,216,.12)" : "none", stroke: ACC, "stroke-width": 1.2 / k, "stroke-dasharray": `${2.4 / k} ${1.6 / k}` });
    pts.forEach(a => snapMark(g, a, true, k)); snapMark(g, q, false, k);
    const l = pts[pts.length - 1]; label(g, q[0] + 3 / k, q[1] - 3 / k, l ? `${Math.round(Math.hypot(q[0] - l[0], q[1] - l[1]))} mm` + (place.buf ? "  · Enter noliek stūri" : pts.length > 2 ? "  · Enter noslēdz" : "  · vari ierakstīt garumu") : (place.t === "hpoly" ? "Māja: uzklikšķini pirmo ārsienas stūri" : zlv === "loft" ? "Mansarda panelis: pirmais stūris" : "Zona: uzklikšķini pirmo stūri"), k);
  }
  // [TRE] zonas (telpas) malu vilkšana: rokturi visām atvērtajām malām pret blakus zonu (arī mansarda kāpņu ailai); mansardā pielīp 1. stāva starpsienām
  const ZR = (X, lvn) => ((lvn || (sel && sel.lv)) === "loft" && X.loft ? X.loft : X).rooms;   // aktīvā stāva telpas (1. stāvs vai mansards)
  const zBlock = lvn => blocks().find(b => b.type === "plan" && b.lv === ((lvn || (sel && sel.lv)) === "loft" ? "loft" : "main"));
  function zoneHandlesFor(lvn, ri0) {
    const rooms = ZR(M, lvn), rm = rooms && rooms[ri0]; if (!rm) return [];
    const out = [];
    rm.r.forEach((q, j) => {
      const [x, y, w, h] = q;
      [["l", x, y, y + h, "x"], ["r", x + w, y, y + h, "x"], ["t", y, x, x + w, "y"], ["b", y + h, x, x + w, "y"]].forEach(([e, v, u0, u1, ax]) => {
        const front = e === "l" || e === "t";
        // posmi gar šo malu, kuri saskaras ar citu telpu (atvērtu zonu), atņemot tās pašas telpas iekšējās šuves
        let segs = [];
        rooms.forEach((r2, ri) => {
          if (ri === ri0) return;
          (r2.r || []).forEach(o => {
            const ov = ax === "x" ? (front ? o[0] + o[2] : o[0]) : (front ? o[1] + o[3] : o[1]);
            if (Math.abs(ov - v) >= 1.5) return;
            const a = Math.max(u0, ax === "x" ? o[1] : o[0]), b = Math.min(u1, ax === "x" ? o[1] + o[3] : o[0] + o[2]);
            if (b - a > 50) segs.push([a, b]);
          });
        });
        if (!segs.length) return;
        rm.r.forEach((o, k) => {
          if (k === j) return;
          const ov = ax === "x" ? (front ? o[0] + o[2] : o[0]) : (front ? o[1] + o[3] : o[1]);
          if (Math.abs(ov - v) >= 1.5) return;
          const ca = ax === "x" ? o[1] : o[0], cb = ax === "x" ? o[1] + o[3] : o[0] + o[2];
          segs = segs.flatMap(([a, b]) => cb <= a || ca >= b ? [[a, b]] : [[a, ca], [cb, b]].filter(p => p[1] - p[0] > 50));
        });
        segs.forEach(([s0, s1]) => {
          const mid = (s0 + s1) / 2;
          out.push({ j, e, ax, v, s0, s1, pt: ax === "x" ? [v, mid] : [mid, v], lv: lvn, ri: ri0 });
        });
      });
    });
    return out;
  }
  function zoneHandles() {
    if (!sel || sel.k !== "stamp" || (sel.lv !== "main" && sel.lv !== "loft") || place) return [];
    return zoneHandlesFor(sel.lv, sel.i);
  }
  // rects: nobīdes d pielietošana; atgriež jaunu telpu sarakstu vai null (par mazu)
  function zoneShift(h, d) {
    const lvn = h.lv || (sel && sel.lv) || "main", ri0 = h.ri != null ? h.ri : sel.i;
    const N = clone(M), rooms = ZR(N, lvn), rm = rooms[ri0], q = rm.r[h.j], X = h.ax === "x", MIN = 300;
    const ext = rooms.flatMap(r => r.r), lo = Math.min(...ext.map(a => X ? a[0] : a[1])), hi = Math.max(...ext.map(a => X ? a[0] + a[2] : a[1] + a[3]));
    let nv = Math.max(lo, Math.min(hi, h.v + d)); d = nv - h.v;
    const I = X ? 0 : 1, S = X ? 2 : 3, O = X ? 1 : 0, OS = X ? 3 : 2, front = h.e === "l" || h.e === "t";
    if (front) { q[I] = +(q[I] + d).toFixed(1); q[S] = +(q[S] - d).toFixed(1); } else q[S] = +(q[S] + d).toFixed(1);
    if (q[S] < MIN) return null;
    // tās pašas telpas blakus taisnstūri, kas pieskārās šai pašai iekšējai līnijai (piem. kāpņu ailas augšmala): seko līdzi bez spraugas
    rm.r.forEach((o, k) => {
      if (k === h.j) return;
      if (front) { if (Math.abs(o[I] + o[S] - h.v) < 1.5) o[S] = +(o[S] + d).toFixed(1); }
      else { if (Math.abs(o[I] - h.v) < 1.5) { o[I] = +(o[I] + d).toFixed(1); o[S] = +(o[S] - d).toFixed(1); } }
    });
    rooms.forEach((r, ri) => {
      if (ri === ri0) return;
      const done = new Set();
      r.r.forEach(o => {
        if (Math.min(q[O] + q[OS], o[O] + o[OS]) - Math.max(q[O], o[O]) <= 50) return;
        if (front) { const g = h.v - (o[I] + o[S]); if (g > -1.5 && g < 1.5) { o[S] = +(o[S] + d).toFixed(1); done.add(o); } }
        else { const g = o[I] - h.v; if (g > -1.5 && g < 1.5) { o[I] = +(o[I] + d).toFixed(1); o[S] = +(o[S] - d).toFixed(1); done.add(o); } }
      });
      if (done.size) r.r.forEach(o => {
        if (done.has(o)) return;
        if (front) { const g = o[I] - h.v; if (g > -1.5 && g < 1.5) { o[I] = +(o[I] + d).toFixed(1); o[S] = +(o[S] - d).toFixed(1); } }
        else { const g = h.v - (o[I] + o[S]); if (g > -1.5 && g < 1.5) o[S] = +(o[S] + d).toFixed(1); }
      });
      // mansardā: ja atvērtā kāpņu aila pilnībā saplok (piem. paneli pavelkot līdz guļamistabas sienai), to noņem un blakus paneļa daļu pielīdzina
      if (lvn === "loft" && r.void) {
        const drop = r.r.filter(o => o[2] < 50 || o[3] < 50);
        if (drop.length && r.r.length > drop.length) {
          r.r = r.r.filter(o => o[2] >= 50 && o[3] >= 50);
          rm.r.forEach(o => { if (!front && o[I] + o[S] > nv + 1) o[S] = +(nv - o[I]).toFixed(1); if (front && o[I] < nv - 1) { o[S] = +(o[I] + o[S] - nv).toFixed(1); o[I] = +nv.toFixed(1); } });
        }
      }
    });
    if (rooms.some(r => !r.r.length || r.r.some(o => o[2] < 50 || o[3] < 50))) return null;
    if (lvn === "loft") {
      // apvieno vienādas malas un atjauno margu/krusta līnijas
      rooms.forEach(r => { if (r.r.length > 1) r.r = mergeBoxes(r.r.map(a => [a[0], a[1], a[0] + a[2], a[1] + a[3]])).map(b => [b[0], b[1], +(b[2] - b[0]).toFixed(1), +(b[3] - b[1]).toFixed(1)]); });
      const L = N.loft, sa = L.stampAt && L.stampAt[ri0];
      if (sa && !rm.r.some(a => sa[0] >= a[0] && sa[0] <= a[0] + a[2] && sa[1] >= a[1] && sa[1] <= a[1] + a[3])) {
        const big = rm.r.slice().sort((a, b) => b[2] * b[3] - a[2] * a[3])[0];
        L.stampAt[ri0] = [+(big[0] + big[2] / 2).toFixed(1), +(big[1] + big[3] / 2).toFixed(1)];
      }
      loftSyncLines(N);
    }
    return { N, nv, q, rm };
  }
  function zoneHit(e) {
    if (place) return null;
    const hitIn = (hs, bl) => {
      if (!hs.length || !bl) return null;
      const p = toLocal(bl.g, e.clientX, e.clientY), k = ek(bl), tol = 3.2 / k;
      const h = hs.find(a => Math.hypot(a.pt[0] - p[0], a.pt[1] - p[1]) < tol || (a.ax === "x" ? Math.abs(p[0] - a.v) < tol * 0.75 && p[1] >= a.s0 && p[1] <= a.s1 : Math.abs(p[1] - a.v) < tol * 0.75 && p[0] >= a.s0 && p[0] <= a.s1));
      return h ? { h, bl, p } : null;
    };
    const r0 = hitIn(zoneHandles(), zBlock());
    if (r0) return r0;
    // Ghost režīmā mansarda paneļa atvērtās malas var satvert pa tiešo, arī iepriekš neizvēloties telpas zīmogu
    if (loftGhost && M.loft) {
      const idx = (M.loft.rooms || []).findIndex(rm => !rm.void && rm.r && rm.r.length);
      if (idx >= 0) return hitIn(zoneHandlesFor("loft", idx), zBlock("loft"));
    }
    return null;
  }
  let zdrag = null;
  function zoneDown(e) {
    const zh = zoneHit(e); if (!zh) return false;
    if (!sel || sel.k !== "stamp" || sel.lv !== zh.h.lv || sel.i !== zh.h.ri) {
      sel = { k: "stamp", i: zh.h.ri, lv: zh.h.lv }; drawSel(); post({ t: "sel", sel });
    }
    zdrag = { h: zh.h, bl: zh.bl, p0: zh.p, ok: null }; return true;
  }
  function zoneMove(e) {
    if (!zdrag) return false;
    const { h, bl } = zdrag, p = toLocal(bl.g, e.clientX, e.clientY), lvn = h.lv || (sel && sel.lv) || "main";
    const rad = e.altKey ? 0 : pxmm(lvn, lvn === "loft" ? 12 : 7, lvn === "loft" ? 180 : 80);
    let v = h.ax === "x" ? p[0] : p[1], snapTag = null;
    if (e.altKey) { v = Math.round(v); }
    else if (rad) {
      if (lvn === "loft") {   // vispirms pielīp 1. stāva starpsienu malām un asīm (Ghost), tad palīglīnijām, tad citiem punktiem
        let best = null, bd = rad;
        mainPartWalls().forEach(w => {
          if (w.axis !== h.ax) return;
          [[w.lo, "1. stāva starpsiena (mala)"], [w.hi, "1. stāva starpsiena (mala)"], [w.mid, "1. stāva starpsiena (centrs)"]].forEach(([tv, lbl]) => {
            const d = Math.abs(tv - v); if (d < bd) { bd = d; best = { v: tv, lbl }; }
          });
        });
        guidesLocal(bl.g, h.ax).forEach(tv => { const d = Math.abs(tv - v); if (d < bd) { bd = d; best = { v: tv, lbl: "palīglīnija" }; } });
        if (best) { v = best.v; snapTag = best.lbl; }
        else v = snapAx("loft", h.ax, v, rad);
      } else v = snapAx("main", h.ax, v, rad);
    }
    const r = zoneShift(h, v - h.v); zdrag.ok = r; zdrag.v = v;
    const o = overlay(bl.g), k = ek(bl); o.querySelectorAll(".gh").forEach(x => x.remove());
    const g = mk(o, "g", { class: "gh" });
    if (snapTag) {
      const X = h.ax === "x";
      mk(g, "line", Object.assign(X ? { x1: v, y1: -600, x2: v, y2: M.D + 600 } : { x1: -600, y1: v, x2: M.W + 600, y2: v }, { stroke: "#2266d8", "stroke-width": 1.1 / k, "stroke-dasharray": `${4 / k} ${2 / k}` }));
    }
    if (r) {
      const q = r.q, area = r.rm.r.reduce((s_, a) => s_ + a[2] * a[3], 0) / 1e6;
      r.rm.r.forEach(a => mk(g, "rect", { x: a[0], y: a[1], width: a[2], height: a[3], fill: "rgba(34,102,216,.14)", stroke: "none" }));
      mk(g, "path", { d: unionPath(r.rm.r), fill: "none", stroke: ACC, "stroke-width": 1 / k, "stroke-dasharray": `${2 / k} ${1.2 / k}` });
      label(g, q[0] + 2 / k, q[1] - 2 / k, `${Math.round(q[2])} × ${Math.round(q[3])} mm · ${area.toFixed(2)} m²` + (snapTag ? ` · ↳ ${snapTag}` : ""), k);
    }
    return true;
  }
  function zoneUp() {
    if (!zdrag) return false;
    const z = zdrag; zdrag = null; document.querySelectorAll("g.mm-ov .gh").forEach(x => x.remove());
    if (z.ok && Math.abs(z.v - z.h.v) >= 1) post({ t: "edit", model: z.ok.N, sel });
    else drawSel();
    return true;
  }
  // attālums no punkta uz ārsienas līnijas līdz tuvākās krustojošās sienas (telpas malas) vai sienas gala punktam
  function wallEndDist(q) {
    const eds = (M.poly && M.poly.length > 3 ? M.poly.map((a, i) => [a, M.poly[(i + 1) % M.poly.length]]) : [[[0, 0], [M.W, 0]], [[M.W, 0], [M.W, M.D]], [[M.W, M.D], [0, M.D]], [[0, M.D], [0, 0]]]), R = rects("main");
    let best = null;
    eds.forEach(([a, b]) => { const H = Math.abs(a[1] - b[1]) < 1, c = H ? a[1] : a[0], lo = H ? Math.min(a[0], b[0]) : Math.min(a[1], b[1]), hi = H ? Math.max(a[0], b[0]) : Math.max(a[1], b[1]), u = H ? q[0] : q[1], dn = Math.abs((H ? q[1] : q[0]) - c);
      if (dn > T + 40 || u < lo - 1 || u > hi + 1) return;
      const cand = [lo, hi]; R.forEach(r => { const rl = H ? [r[0], r[2]] : [r[1], r[3]], near = H ? (Math.abs(r[1] - c) < 400 || Math.abs(r[3] - c) < 400) : (Math.abs(r[0] - c) < 400 || Math.abs(r[2] - c) < 400); if (near) rl.forEach(t => { if (t > lo + 1 && t < hi - 1) cand.push(t); }); });
      cand.forEach(t => { const d = Math.abs(t - u); if (d > 1 && (!best || d < best.d)) best = { d, from: q, to: H ? [t, q[1]] : [q[0], t] }; }); });
    return best;
  }
  function terPreview(cx, cy, shift) {
    const bl = terBlock(); if (!bl) return;
    const p = toLocal(bl.g, cx, cy), o = overlay(bl.g); o.querySelectorAll(".gh").forEach(e => e.remove());
    const k = ek(bl), g = mk(o, "g", { class: "gh" }), pts = place.pts || [], q = terPt(p, shift), all = place.rect && pts.length ? [pts[0], [q[0], pts[0][1]], q, [pts[0][0], q[1]], pts[0]] : pts.concat([q]);
    if (all.length > 1) mk(g, "polyline", { points: all.map(a => a.join(",")).join(" "), fill: pts.length > 1 ? "rgba(34,102,216,.12)" : "none", stroke: ACC, "stroke-width": 1.2 / k, "stroke-dasharray": `${2.4 / k} ${1.6 / k}` });
    pts.forEach(a => { snapMark(g, a, true, k);   // palīglīnijas no uzliktajiem punktiem, kad kursors ir uz tās pašas x vai y
      if (a[0] === q[0]) mk(g, "line", { x1: a[0], y1: Math.min(a[1], q[1]) - 800, x2: a[0], y2: Math.max(a[1], q[1]) + 800, stroke: ACC, "stroke-width": 0.5 / k, "stroke-dasharray": `${1.6 / k} ${1.2 / k}`, "pointer-events": "none" });
      if (a[1] === q[1]) mk(g, "line", { x1: Math.min(a[0], q[0]) - 800, y1: a[1], x2: Math.max(a[0], q[0]) + 800, y2: a[1], stroke: ACC, "stroke-width": 0.5 / k, "stroke-dasharray": `${1.6 / k} ${1.2 / k}`, "pointer-events": "none" }); });
    snapMark(g, q, false, k);
    { const wd = wallEndDist(q); if (wd) { mk(g, "line", { x1: wd.from[0], y1: wd.from[1], x2: wd.to[0], y2: wd.to[1], stroke: ACC, "stroke-width": 0.5 / k, "pointer-events": "none" }); label(g, (wd.from[0] + wd.to[0]) / 2, (wd.from[1] + wd.to[1]) / 2 - 3 / k, `${Math.round(wd.d)} mm no sienas gala`); } }   // attālums līdz tuvākās krustojošās sienas galam
    { const P = M.poly || [[0, 0], [M.W, 0], [M.W, M.D], [0, M.D]]; let bx = null, by = null;   // attālums no kursora līdz tuvākajai mājas ārsienas malai pa x un pa y (S03)
      P.forEach((a, i) => { const b = P[(i + 1) % P.length];
        if (Math.abs(a[0] - b[0]) < 2 && Math.abs(a[1] - b[1]) >= 2) {   // arī sienas pagarinājums: mēra no tuvākās ārsienas līnijas, kuru kursors šķērso
           const d = Math.abs(q[0] - a[0]); if (!bx || d < bx.d) bx = { d, from: [q[0], q[1]], to: [a[0], q[1]] }; }
        if (Math.abs(a[1] - b[1]) < 2 && Math.abs(a[0] - b[0]) >= 2) { const d = Math.abs(q[1] - a[1]); if (!by || d < by.d) by = { d, from: [q[0], q[1]], to: [q[0], a[1]] }; } });
      const act = !pts.length ? terWalls(q).ax : -1;   // pirmajam stūrim: ass, kurai attiecas ierakstāmais attālums (Tab maina)
      [bx, by].forEach((w, wi) => { if (w && w.d > 20) { const on = wi === act; mk(g, "line", { x1: w.from[0], y1: w.from[1], x2: w.to[0], y2: w.to[1], stroke: ACC, "stroke-width": (on ? 1.2 : 0.5) / k, "pointer-events": "none" }); label(g, (w.from[0] + w.to[0]) / 2, (w.from[1] + w.to[1]) / 2 - 3 / k, (on ? "▶ " : "") + (on && place.buf ? place.buf + " mm (Enter)" : `${Math.round(w.d)} mm`) + " no ārsienas" + (on ? "  · Tab maina" : ""), k); } }); }
    const last = pts[pts.length - 1]; place.cur = q;
    label(g, q[0] + 3 / k, q[1] + (last ? 12 : 14) / k, place.buf && last ? `⌨ ${place.tm === "wall" ? "no ārsienas " : ""}${place.buf} mm (Enter)` : !last ? "Terase: uzklikšķini pirmo stūri vai ieraksti attālumu" : `${Math.round(Math.hypot(q[0] - last[0], q[1] - last[1]))} mm` + (pts.length > 2 ? "  · dubultklikšķis vai Enter noslēdz" : ""), k);
  }
  // ---- griezuma rīks: horizontāls vai vertikāls griezums plānā (Tab / V / H maina virzienu) ----
  function secAt(cx, cy) {
    const bl = terBlock(); if (!bl) return null; const p = toLocal(bl.g, cx, cy), V = place.so === "v";
    return { bl, p, at: Math.round(p[V ? 0 : 1] / 10) * 10, V };
  }
  function secPreview(cx, cy) {
    if (cx == null) return; const a = secAt(cx, cy); if (!a) return; const { bl, V, at } = a, o = overlay(bl.g); o.querySelectorAll(".gh").forEach(e => e.remove());
    const k = ek(bl), g = mk(o, "g", { class: "gh" }), sp = V ? M.D : M.W, p0 = -2300, p1 = sp + 2300;
    mk(g, "line", { x1: V ? at : p0, y1: V ? p0 : at, x2: V ? at : p1, y2: V ? p1 : at, stroke: ACC, "stroke-width": 1.2 / k, "stroke-dasharray": `${5 / k} ${1.6 / k} ${1 / k} ${1.6 / k}`, "pointer-events": "none" });
    label(g, a.p[0] + 3 / k, a.p[1] - 3 / k, `Griezums ${V ? "vertikāls" : "horizontāls"} · ${V ? "x" : "y"} = ${at} mm · Tab maina virzienu`, k);
  }
  // atlasīts griezums: E vai Delete dzēš līniju un pašu griezumu visās lapās
  let secSel = null;
  function secClear() { secSel = null; document.querySelectorAll("g.mm-ov .secsel").forEach(x => x.remove()); }
  function secPick(d) {
    secClear(); const ln = d.g.querySelector(`[data-sec="${d.i}"]`); if (!ln) return;
    const o = overlay(d.g), k = Math.abs(d.g.getScreenCTM().a) || 1, g = mk(o, "g", { class: "secsel" });
    mk(g, "line", { x1: ln.getAttribute("x1"), y1: ln.getAttribute("y1"), x2: ln.getAttribute("x2"), y2: ln.getAttribute("y2"), stroke: ACC, "stroke-width": 2.4 / k, "stroke-dasharray": `${6 / k} ${3 / k}`, "pointer-events": "none" });
    secSel = { i: d.i }; post({ t: "hint", text: `Griezums ${+d.i + 1} atlasīts: E vai Delete dzēš to, vilkšana pārbīda. Esc atceļ.` });
  }
  function secClick(e) {
    const a = secAt(e.clientX, e.clientY); if (!a) return;
    post({ t: "secAdd", o: a.V ? "v" : "h", at: a.at }); document.querySelectorAll("g.mm-ov .gh").forEach(x => x.remove());
  }
  // tuvākā mājas ārsienas līnija pa x un pa y no punkta q; ax = ass, kurai siena ir tuvāk (vai Tab izvēlētā)
  function terWalls(q) {
    const P = M.poly || [[0, 0], [M.W, 0], [M.W, M.D], [0, M.D]]; let bx = null, by = null;
    P.forEach((a, i) => { const b = P[(i + 1) % P.length];
      if (Math.abs(a[0] - b[0]) < 2 && Math.abs(a[1] - b[1]) >= 2) { const d = Math.abs(q[0] - a[0]); if (!bx || d < bx.d) bx = { d, c: a[0] }; }
      if (Math.abs(a[1] - b[1]) < 2 && Math.abs(a[0] - b[0]) >= 2) { const d = Math.abs(q[1] - a[1]); if (!by || d < by.d) by = { d, c: a[1] }; } });
    const auto = bx && (!by || bx.d <= by.d) ? 0 : 1, ax = place.axSw !== undefined && (place.axSw === 0 ? bx : by) ? place.axSw : auto;
    return { bx, by, ax, w: ax === 0 ? bx : by };
  }
  // ierakstīts izmērs nākamajam punktam: Tab pārslēdz "garums no pēdējā punkta" ↔ "attālums no ārsienas" (virziens pēc peles)
  function terTyHint() { post({ t: "hint", text: (place.tm === "wall" ? "Attālums no ārsienas: " : "Garums no pēdējā punkta: ") + (place.buf || "…") + " mm, virziens uz peli. Enter vai klikšķis apstiprina, Tab pārslēdz garums/no ārsienas." }); }
  function terTypedPt(a, q, v) {
    const hz = Math.abs(q[0] - a[0]) >= Math.abs(q[1] - a[1]);
    if (place.tm === "wall") { const W = terWalls(q), w = hz ? W.bx : W.by; if (w) { const sg = (hz ? q[0] : q[1]) >= w.c ? 1 : -1, val = w.c + sg * v; return hz ? [val, a[1]] : [a[0], val]; } }
    const sg = (hz ? q[0] - a[0] : q[1] - a[1]) >= 0 ? 1 : -1; return hz ? [a[0] + sg * v, a[1]] : [a[0], a[1] + sg * v];
  }
  function terFirstHint() {
    const w = terWalls(place.cur), nm = w.ax === 0 ? "x" : "y";
    post({ t: "hint", text: (place.fix ? `Fiksēts ${place.fix.ax === 0 ? "x" : "y"} = ${place.fix.val}. ` : "") + `Attālums no ārsienas (${nm} ass): ${place.buf || "…"} mm. Enter apstiprina, Tab maina asi (x/y).` });
  }
  function terFirstEnter() {
    const q = place.cur, w = terWalls(q); let v = place.buf ? +place.buf : null; place.buf = "";
    if (v !== null && w.w) {   // pirmais Enter: fiksē šo asi; ja otra jau fiksēta, noliek punktu
      const sg = (w.ax === 0 ? q[0] : q[1]) >= w.w.c ? 1 : -1, val = w.w.c + sg * v;
      if (place.fix && place.fix.ax !== w.ax) { const pt = w.ax === 0 ? [val, place.fix.val] : [place.fix.val, val]; place.fix = null; place.axSw = undefined; (place.pts = place.pts || []).push(pt); post({ t: "hint", text: "Pirmais stūris nolikts. Velc peli, ieraksti garumu un Enter." }); terPreview(place.lx, place.ly, false); return; }
      place.fix = { ax: w.ax, val }; place.axSw = w.ax === 0 ? 1 : 0;   // nākamais ieraksts attiecas uz otru asi
      post({ t: "hint", text: `Fiksēts ${w.ax === 0 ? "x" : "y"} = ${val}. Ieraksti attālumu otrajai asij vai klikšķini pirmo stūri.` });
    } else if (place.fix) { const pt = place.cur; place.fix = null; place.axSw = undefined; (place.pts = place.pts || []).push(pt); }   // Enter bez skaitļa: otra ass pēc peles
    terPreview(place.lx, place.ly, false);
  }
  function terCommit(pts, up, name, flat) {
    const N = clone(M); N.terraces = (N.terraces || []).concat([Object.assign({ name: name || "Terase", poly: pts, th: 120, preset: "deck", tex: null, texRot: 0, texW: 1000, corners: false, up }, flat ? { flat: true } : {}, name === "Pakāpiens" ? { pak: true } : {})]);
    place = null; document.body.style.cursor = ""; document.querySelectorAll("g.mm-ov .gh").forEach(x => x.remove());
    post({ t: "edit", model: N, sel: { k: "ter", i: N.terraces.length - 1, lv: "main" }, placed: true });
  }
  // jauna terase, kad jau ir cita: jautā, vai likt virs esošās (pakāpiens) vai vienā līmenī
  function terFinish() {
    if (place.asking) return;
    const pts = (place.pts || []).filter((a, i, A) => !i || Math.hypot(a[0] - A[i - 1][0], a[1] - A[i - 1][1]) > 50);
    if (pts.length < 3) { post({ t: "hint", text: "Terasei vajag vismaz 3 punktus." }); return; }
    const T = M.terraces || [];
    if (!T.length) { terCommit(pts, 0); return; }
    if (place.step != null && T[place.step]) { terCommit(pts, 0, "Pakāpiens"); return; }   // pakāpiens no terases paneļa: bez jautājuma
    const cx = pts.reduce((s, q) => s + q[0], 0) / pts.length, cy = pts.reduce((s, q) => s + q[1], 0) / pts.length;
    let par = T.length - 1;   // esošā terase, kurā ietilpst jaunā centrs (citādi pēdējā)
    T.forEach((t, i) => { const xs = t.poly.map(q => q[0]), ys = t.poly.map(q => q[1]); if (cx >= Math.min(...xs) && cx <= Math.max(...xs) && cy >= Math.min(...ys) && cy <= Math.max(...ys)) par = i; });
    const up0 = (T[par].up || 0) + (T[par].th || 0), RISE = 0;   // pakāpiens stāv uz terases augšas: up = bloka apakšas augstums no zemes
    place.asking = true;
    const box = document.createElement("div");
    box.style.cssText = "position:fixed;z-index:99;left:50%;top:40%;transform:translateX(-50%);background:#fff;color:#1c2024;border:1px solid #2266d8;border-radius:10px;box-shadow:0 8px 30px rgba(0,0,0,.25);padding:14px;font:14px system-ui,sans-serif;display:grid;gap:8px;min-width:300px;height:auto!important;max-height:none!important;overflow:visible!important";
    const q = document.createElement("div"); q.textContent = "Kur novietot jauno terasi?"; q.style.cssText = "font-weight:600"; box.appendChild(q);
    const done = (up, name, flat) => { box.remove(); place && (place.asking = false); terCommit(pts, up, name, flat); };
    [["Virs esošās (pakāpiens uz terases augšas)", () => done(0, "Pakāpiens")], ["Vienā līmenī ar esošo", () => done(T[par].up || 0, null, true)], ["Atcelt", () => { box.remove(); place && (place.asking = false); place.pts = []; }]].forEach(([t, f], i) => {
      const b = document.createElement("button"); b.type = "button"; b.textContent = t; b.style.cssText = "padding:8px 10px;border-radius:8px;border:1px solid #c9ced4;background:" + (i === 0 ? "#2266d8;color:#fff;border-color:#2266d8" : "#f4f5f7") + ";cursor:pointer;font:inherit";
      b.addEventListener("pointerdown", e => e.stopPropagation()); b.onclick = f; box.appendChild(b);
    });
    document.documentElement.appendChild(box);
  }
  // [GH] logu / durvju rīks: pelēks elementa priekšskatījums zem peles (kā ArchiCAD), lai redz, kur tas tiks ielikts
  function winPreview(cx, cy) {
    document.querySelectorAll("g.mm-ov .gh").forEach(e => e.remove());
    const P = place, bl = blocks().find(b => { const r = b.g.getBoundingClientRect(); return cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom; });
    if (!bl) { document.body.style.cursor = ""; return; }
    const p = toLocal(bl.g, cx, cy), o = overlay(bl.g), k = ek(bl), g = mk(o, "g", { class: "gh" });
    const GF = { fill: "#8b9198", "fill-opacity": .42, stroke: "#5b6168", "stroke-width": 1 / k }, LN = { fill: "none", stroke: "#5b6168", "stroke-width": 1 / k };
    const no = t => { document.body.style.cursor = "not-allowed"; label(g, p[0] + 3 / k, p[1] - 3 / k, t, k); };
    if (bl.type === "plan") {
      if (outPlan(p)) { document.body.style.cursor = ""; return; }
      const w = wallAt(bl.lv, p);
      if (!w) return no(P.t === "door" ? "Durvis: novieto uz sienas" : "Logs: novieto uz ārsienas");
      if (P.t !== "door" && !w.ext) return no("Logu var ielikt tikai ārsienā");
      const X = w.axis === "x", len = P.t === "door" ? (w.ext ? 1000 : 800) : 1000, th = w.hi - w.lo;
      let a0 = (X ? p[1] : p[0]) - len / 2, snapAt = null;
      if (bl.lv === "loft" && P.t !== "door") {   // mansarda loga priekšskatījums pielīp 1. stāva logu malām un vidum
        const sd = sideOfWall(w), oAx = X ? "v" : "h", rad = Math.min(120, pxmm(bl.lv, 10, 120)), tg = [];
        (M.windows || []).forEach(wn => { if (wn.o !== oAx || wSide(M, wn) !== sd) return; const w0 = oAx === "h" ? wn.x : wn.y; tg.push(w0, w0 + wn.len, w0 + wn.len / 2); });
        let best = null;
        [a0, a0 + len, a0 + len / 2].forEach(v => tg.forEach(t => { const df = t - v; if (Math.abs(df) <= rad && (!best || Math.abs(df) < Math.abs(best.df))) best = { df, t }; }));
        if (best) { a0 += best.df; snapAt = best.t; }
      }
      document.body.style.cursor = toolCur(P.t);
      if (snapAt != null) mk(g, "line", Object.assign(X ? { x1: w.lo - 250, y1: snapAt, x2: w.hi + 250, y2: snapAt } : { x1: snapAt, y1: w.lo - 250, x2: snapAt, y2: w.hi + 250 }, { stroke: "#2266d8", "stroke-width": 0.65 / k, "stroke-dasharray": `${2 / k} ${1.2 / k}` }));
      if (X) mk(g, "rect", Object.assign({ x: w.lo, y: a0, width: th, height: len }, GF)); else mk(g, "rect", Object.assign({ x: a0, y: w.lo, width: len, height: th }, GF));
      if (P.t === "door") {   // vērtnes līnija un vēršanās loks mājas iekšpusē
        const inPos = X ? (w.lo < M.W / 2) : (w.lo < M.D / 2), f = inPos ? w.hi : w.lo, d = inPos ? 1 : -1;
        const A = X ? [f, a0] : [a0, f], B = X ? [f + d * len, a0] : [a0, f + d * len], C = X ? [f, a0 + len] : [a0 + len, f];
        mk(g, "path", Object.assign({ d: `M${A[0]},${A[1]} L${B[0]},${B[1]} A${len},${len} 0 0 ${(X ? d > 0 : d < 0) ? 0 : 1} ${C[0]},${C[1]}` }, LN));
      } else mk(g, "path", Object.assign({ d: X ? `M${w.lo + th / 2},${a0} v${len}` : `M${a0},${w.lo + th / 2} h${len}` }, LN));
      label(g, (X ? w.hi : a0 + len) + 4 / k, (X ? a0 : w.lo) - 4 / k, (P.t === "door" ? "Durvis " : P.t === "gwin" ? "Slīpais logs " : "Logs ") + len + (w.ext ? " · ārsienā" : " · starpsienā"), k);
      return;
    }
    if (P.t === "door") return no("Durvis ieliec plānā");
    const eave = (M.jumts && M.jumts.eave) || 2600, z = -p[1], gable = bl.side === "east" || bl.side === "west" || (P.t === "gwin" && gwEnd(M, bl.side));
    if (z < -300) { document.body.style.cursor = ""; return; }
    let z0, z1;
    if (gable && (z > eave - 150 || P.t === "gwin")) { z0 = Math.max(eave - 400, z); z1 = z0 + (P.t === "gwin" ? 800 : 550); }
    else { const GH = +((M.projekts || {}).logu_augsa) || 2100; z0 = z > 0 && z < 2000 ? Math.max(0, Math.round(z - 600)) : 900; z1 = z > 0 && z < 2000 && z0 > 0 ? z0 + 1200 : GH; }
    document.body.style.cursor = toolCur(P.t);
    mk(g, "rect", Object.assign({ x: p[0] - 500, y: -z1, width: 1000, height: z1 - z0 }, GF));
    mk(g, "path", Object.assign({ d: `M${p[0] - 500},${-z0} L${p[0]},${-z1} L${p[0] + 500},${-z0}` }, LN));   // vēršanās zīme
    label(g, p[0] + 520, -z1 - 40, (P.t === "gwin" ? "Slīpais logs" : "Logs") + " 1000 × " + Math.round(z1 - z0), k);
  }
  function postPreview(cx, cy) {
    const bl = terBlock(); if (!bl) return;
    const p = toLocal(bl.g, cx, cy), o = overlay(bl.g); o.querySelectorAll(".gh").forEach(e => e.remove());
    const k = ek(bl), g = mk(o, "g", { class: "gh" }), x = snapAx("main", "x", p[0], 150), y = snapAx("main", "y", p[1], 150);
    rect(g, [x - 150, y - 150, x + 150, y + 150], true, k, 0); label(g, x + 200, y - 200, "Stabs 300 × 300", k);
  }
  function postClick(e) {
    const bl = terBlock(); if (!bl) return true;
    const p = toLocal(bl.g, e.clientX, e.clientY), x = snapAx("main", "x", p[0], 150), y = snapAx("main", "y", p[1], 150), N = clone(M);
    N.posts = (N.posts || []).concat([{ name: "Stabs", x: x - 150, y: y - 150, w: 300, d: 300 }]);
    place = null; document.body.style.cursor = ""; document.querySelectorAll("g.mm-ov .gh").forEach(q => q.remove());
    post({ t: "edit", model: N, sel: { k: "post", i: N.posts.length - 1, lv: "main" }, placed: true }); return true;
  }
  // ---- margas: polilīnija pa jebkuru trasi (klikšķi), 45×45 stabiņi ar 50 mm spraugu, lenteris; augstums maināms, 3D apgriežas pie jumta apakšas ----
  function railBlock(cx, cy) {   // plāna bloks zem kursora pēc ierāmējošā taisnstūra (tukša vieta telpā nav zīmēts elements)
    const f = b => b.type === "plan" && (!place || !place.rlv || b.lv === place.rlv);
    return blocks().find(b => { if (!f(b)) return false; const r = b.g.getBoundingClientRect(); return cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom; }) || null;
  }
  function railPt(p, pts, l, shift) {
    let x = snapAx(l, "x", p[0], 200), y = snapAx(l, "y", p[1], 200);
    if (shift && pts.length) { const q = pts[pts.length - 1]; if (Math.abs(x - q[0]) >= Math.abs(y - q[1])) y = q[1]; else x = q[0]; }
    return [x, y];
  }
  function railPreview(cx, cy, shift) {
    const bl = railBlock(cx, cy); if (!bl) return;
    const p = toLocal(bl.g, cx, cy), o = overlay(bl.g); document.querySelectorAll("g.mm-ov .gh").forEach(e => e.remove());
    const k = ek(bl), g = mk(o, "g", { class: "gh" }), pts = place.pts || [], q = railPt(p, pts, bl.lv, shift), all = pts.concat([q]);
    if (all.length > 1) mk(g, "polyline", { points: all.map(a => a.join(",")).join(" "), fill: "none", stroke: ACC, "stroke-width": 1.4 / k, "stroke-dasharray": `${2.4 / k} ${1.6 / k}` });
    pts.forEach(a => snapMark(g, a, true, k)); snapMark(g, q, false, k);
    const l = pts[pts.length - 1]; label(g, q[0] + 3 / k, q[1] - 3 / k, l ? `${Math.round(Math.hypot(q[0] - l[0], q[1] - l[1]))} mm` + "  · dubultklikšķis vai Enter beidz" : "Margas: uzklikšķini sākumu", k);
  }
  function railClick(e) {
    const bl = railBlock(e.clientX, e.clientY); if (!bl) return true;
    place.pts = place.pts || []; if (!place.pts.length) place.rlv = bl.lv;
    const q = railPt(toLocal(bl.g, e.clientX, e.clientY), place.pts, bl.lv, e.shiftKey), l = place.pts[place.pts.length - 1];
    if (l && Math.hypot(q[0] - l[0], q[1] - l[1]) < 50) return true;
    place.pts.push(q); return true;
  }
  function railFinish() {
    const pts = (place.pts || []).filter((a, i, A) => !i || Math.hypot(a[0] - A[i - 1][0], a[1] - A[i - 1][1]) > 50);
    if (pts.length < 2) { post({ t: "hint", text: "Margām vajag vismaz 2 punktus." }); return; }
    const N = clone(M); N.railings = N.railings || [];
    N.railings.push({ lv: place.rlv === "loft" ? "loft" : "main", pts: pts.map(q => q.map(v => +v.toFixed(1))), h: 1000, rail: true, bal: 45, gap: 50 });
    const lvl = place.rlv === "loft" ? "loft" : "main";
    place = null; document.body.style.cursor = ""; document.querySelectorAll("g.mm-ov .gh").forEach(q => q.remove());
    post({ t: "edit", model: N, sel: { k: "rail", i: N.railings.length - 1, lv: lvl }, placed: true });
  }
  // ---- 2D zīmēšana plānā: līnija (polilīnija), taisnstūris, aplis, laukums ar šrafējumu (model.draw2d) ----
  const segD = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy, t = L2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0; return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
  function d2Pts(d) { if (d.t === "rect" && d.pts && d.pts.length === 2) { const [a, b] = d.pts; return [[a[0], a[1]], [b[0], a[1]], [b[0], b[1]], [a[0], b[1]]]; } return d.pts || []; }
  const D2N = { line: "Līnija", rect: "Taisnstūris", circle: "Aplis", area: "Laukums" };
  function d2Pt(bl, p, pts, shift) {   // pielīp: stūri, mēbeļu stūri, citu 2D zīmējumu punkti; tad asis/sienas; Shift = taisni no pēdējā punkta
    const m0 = bl.g.getScreenCTM(), thr = m0 && m0.a ? 12 / Math.abs(m0.a) : 120, last = pts[pts.length - 1];
    if (shift && last) { const X = Math.abs(p[0] - last[0]) >= Math.abs(p[1] - last[1]); p = X ? [p[0], last[1]] : [last[0], p[1]]; }
    let fb = {}; try { fb = furnBoxes(bl); } catch (_) {}
    const cand = (bl.lv === "main" ? refPoints(-1) : []).concat(Object.values(fb).flatMap(b => [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]]), (M.draw2d || []).filter(d => (d.lv || "main") === bl.lv).flatMap(d => d.t === "circle" ? [d.c] : d2Pts(d)), pts);
    let bq = null, bd = thr; cand.forEach(q => { const e = Math.hypot(q[0] - p[0], q[1] - p[1]); if (e < bd) { bd = e; bq = q; } });
    if (bq && !(shift && last)) return { q: [+(+bq[0]).toFixed(1), +(+bq[1]).toFixed(1)], hit: true };
    // punkta sekošana (kā SketchUp): punkti, kuriem pieskāries kursors, dod palīglīniju pa X un Y; pa to pielīp arī pie sienām
    let gx = null, gy = null, bx = thr, by = thr;
    (place && place.trk || []).forEach(t => { if (!(shift && last && p[0] === last[0]) && Math.abs(p[0] - t[0]) < bx) { bx = Math.abs(p[0] - t[0]); gx = t; } if (!(shift && last && p[1] === last[1]) && Math.abs(p[1] - t[1]) < by) { by = Math.abs(p[1] - t[1]); gy = t; } });
    const x = gx ? gx[0] : shift && last && p[0] === last[0] ? p[0] : snapI(bl.lv, "x", p[0], 120).v, y = gy ? gy[1] : shift && last && p[1] === last[1] ? p[1] : snapI(bl.lv, "y", p[1], 120).v;   // sienas virsma precīzi, citādi 10 mm solis
    return { q: [+(+x).toFixed(1), +(+y).toFixed(1)], hit: !!(gx && gy), gx, gy };
  }
  function d2Block(cx, cy) { return blocks().find(b => { if (b.type !== "plan" || (place && place.lv && b.lv !== place.lv)) return false; const r = b.g.getBoundingClientRect(); return cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom; }) || null; }
  function d2Typed(a, q, v) { const L = Math.hypot(q[0] - a[0], q[1] - a[1]) || 1; return [+(a[0] + (q[0] - a[0]) / L * v).toFixed(1), +(a[1] + (q[1] - a[1]) / L * v).toFixed(1)]; }
  function d2Hint() { const s = place.s, n = (place.pts || []).length;
    post({ t: "hint", text: place.buf ? (s === "circle" ? "Diametrs: " : "Garums: ") + place.buf + " mm (Enter)" : s === "rect" ? (n ? "Uzklikšķini pretējo stūri." : "Taisnstūris: uzklikšķini pirmo stūri.") : s === "circle" ? (n ? "Uzklikšķini apļa malu vai ieraksti diametru un Enter." : "Aplis: uzklikšķini centru.") : (n ? "Nākamais punkts (vai ieraksti garumu). " + (s === "area" ? "Klikšķis pirmajā punktā, dubultklikšķis vai Enter noslēdz." : "Dubultklikšķis vai Enter beidz.") + " Shift = taisni." : (s === "area" ? "Laukums" : "Līnija") + ": uzklikšķini sākumu.") }); }
  function d2Preview(cx, cy, shift) {
    const bl = d2Block(cx, cy); if (!bl) return;
    const p = toLocal(bl.g, cx, cy), o = overlay(bl.g); document.querySelectorAll("g.mm-ov .gh").forEach(e => e.remove());
    const k = ek(bl), g = mk(o, "g", { class: "gh" }), pts = place.pts || [], sn = d2Pt(bl, p, pts, shift), last = pts[pts.length - 1];
    if (sn.hit && !sn.gx) { place.trk = (place.trk || []).filter(t => Math.hypot(t[0] - sn.q[0], t[1] - sn.q[1]) > 1).concat([sn.q]).slice(-3); }   // pieskartais punkts kļūst par sekošanas punktu
    let q = sn.q;
    { const gl = { stroke: ACC, "stroke-width": 0.5 / k, "stroke-dasharray": `${1.6 / k} ${1.1 / k}` };
      if (sn.gx) { mk(g, "line", Object.assign({ x1: sn.gx[0], y1: sn.gx[1], x2: q[0], y2: q[1] }, gl)); mk(g, "circle", { cx: sn.gx[0], cy: sn.gx[1], r: 1 / k, fill: "none", stroke: ACC, "stroke-width": 0.4 / k }); }
      if (sn.gy) { mk(g, "line", Object.assign({ x1: sn.gy[0], y1: sn.gy[1], x2: q[0], y2: q[1] }, gl)); mk(g, "circle", { cx: sn.gy[0], cy: sn.gy[1], r: 1 / k, fill: "none", stroke: ACC, "stroke-width": 0.4 / k }); } } if (place.buf && last && place.s !== "circle") q = d2Typed(last, q, +place.buf);
    place.cur = q; place.lx = cx; place.ly = cy;
    const st = { fill: place.s === "line" ? "none" : "rgba(34,102,216,.10)", stroke: ACC, "stroke-width": 1.2 / k, "stroke-dasharray": `${2.4 / k} ${1.6 / k}` };
    if (place.s === "circle" && last) { const r = place.buf ? +place.buf / 2 : Math.hypot(q[0] - last[0], q[1] - last[1]); mk(g, "circle", Object.assign({ cx: last[0], cy: last[1], r }, st)); label(g, last[0] + r + 3 / k, last[1], "Ø " + Math.round(2 * r) + " mm", k); }
    else if (place.s === "rect" && last) { mk(g, "rect", Object.assign({ x: Math.min(last[0], q[0]), y: Math.min(last[1], q[1]), width: Math.abs(q[0] - last[0]), height: Math.abs(q[1] - last[1]) }, st)); label(g, q[0] + 3 / k, q[1] - 3 / k, Math.round(Math.abs(q[0] - last[0])) + " × " + Math.round(Math.abs(q[1] - last[1])) + " mm", k); }
    else if (pts.length) { const all = pts.concat([q]); mk(g, place.s === "area" ? "polygon" : "polyline", Object.assign({ points: all.map(a => a.join(",")).join(" ") }, st)); label(g, q[0] + 3 / k, q[1] - 3 / k, Math.round(Math.hypot(q[0] - last[0], q[1] - last[1])) + " mm", k); }
    pts.forEach(a => snapMark(g, a, true, k)); snapMark(g, q, sn.hit, k);
  }
  function d2Click(e) {
    const bl = d2Block(e.clientX, e.clientY); if (!bl) return true;
    place.pts = place.pts || []; if (!place.pts.length) place.lv = bl.lv;
    const sn = d2Pt(bl, toLocal(bl.g, e.clientX, e.clientY), place.pts, e.shiftKey), last = place.pts[place.pts.length - 1];
    let q = sn.q; if (place.buf && last && place.s !== "circle") q = d2Typed(last, q, +place.buf); place.buf = "";
    if (last && Math.hypot(q[0] - last[0], q[1] - last[1]) < 20) return true;
    if (place.s === "area" && place.pts.length > 2 && Math.hypot(q[0] - place.pts[0][0], q[1] - place.pts[0][1]) < 30) { d2Finish(); return true; }
    place.pts.push(q);
    if ((place.s === "rect" || place.s === "circle") && place.pts.length === 2) { d2Finish(); return true; }
    d2Hint(); return true;
  }
  function d2Finish(typed) {
    const P = place, pts = (P.pts || []).slice(), lvl = P.lv || "main", sty = Object.assign({ lw: 1, ls: "s" }, P.sty || d2Sty || {});
    let d = null;
    if (P.s === "circle" && pts.length >= 1) { const r = typed ? typed / 2 : pts[1] ? Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]) : 0; if (r >= 10) d = Object.assign({ lv: lvl, t: "circle", c: pts[0], r: +r.toFixed(1) }, sty); }
    else if (P.s === "rect" && pts.length === 2 && Math.abs(pts[1][0] - pts[0][0]) > 10 && Math.abs(pts[1][1] - pts[0][1]) > 10) d = Object.assign({ lv: lvl, t: "rect", pts }, sty);
    else if (P.s === "area" && pts.length > 2) d = Object.assign({ lv: lvl, t: "area", pts, hp: "diag" }, sty);
    else if (P.s === "line" && pts.length > 1) d = Object.assign({ lv: lvl, t: "line", pts }, sty);
    if (!d) { post({ t: "hint", text: P.s === "area" ? "Laukumam vajag vismaz 3 punktus." : "Par maz punktu." }); return; }
    const N = clone(M); N.draw2d = (N.draw2d || []).concat([d]);
    place = null; document.body.style.cursor = ""; document.querySelectorAll("g.mm-ov .gh").forEach(q => q.remove());
    post({ t: "edit", model: N, sel: { k: "d2", i: N.draw2d.length - 1, lv: lvl }, placed: true }); post({ t: "hint", text: "" });
  }
  // stila kopēšana: Alt+klikšķis uz 2D zīmējuma paņem tā līniju un šrafējumu; tad klikšķi uz citiem 2D uzliek to (Esc beidz); jaunie zīmējumi arī ar šo stilu
  const D2K = ["ls", "lw", "lc", "hp", "hc", "hs", "ha"];
  let d2Sty = null; try { d2Sty = JSON.parse(sessionStorage.getItem("mmD2Sty") || "null"); } catch (_) {}   // lapa pārlādējas pēc katras izmaiņas: stils un režīms glabājas sesijā
  const d2Mode = on => { try { if (on) sessionStorage.setItem("mmD2Paint", "1"); else sessionStorage.removeItem("mmD2Paint"); } catch (_) {} };
  function d2Pick(d) { d2Sty = {}; D2K.forEach(k => { if (d[k] != null) d2Sty[k] = d[k]; }); if (d.t === "line") ["hp", "hc", "hs", "ha"].forEach(k => delete d2Sty[k]); d2Sty.__line = d.t === "line"; try { sessionStorage.setItem("mmD2Sty", JSON.stringify(d2Sty)); } catch (_) {} }
  function d2Put(d) { const s0 = d2Sty || {}; D2K.forEach(k => { if (d.t === "line" && /^h/.test(k)) return; if (s0.__line && /^h/.test(k)) return; if (s0[k] != null) d[k] = s0[k]; else delete d[k]; }); }
  function d2AltClick(e) {
    const h = hit(e.clientX, e.clientY); if (!h || h.it.k !== "d2") return false;
    d2Pick(M.draw2d[h.it.i]);
    if (place && place.t === "d2") { place.sty = Object.assign({}, d2Sty); delete place.sty.__line; post({ t: "hint", text: "Stils nokopēts: jaunais zīmējums būs ar to." }); return true; }
    place = { t: "d2paint" }; d2Mode(true); document.body.style.cursor = "copy";
    post({ t: "hint", text: "Stils nokopēts. Klikšķini uz citām 2D līnijām vai laukumiem, lai to uzliktu. Esc beidz." }); return true;
  }
  function d2PaintClick(e) {
    const h = hit(e.clientX, e.clientY); if (!h || h.it.k !== "d2") { post({ t: "hint", text: "Klikšķini uz 2D līnijas vai laukuma. Esc beidz." }); return true; }
    const N = clone(M); d2Put(N.draw2d[h.it.i]); sel = { k: "d2", i: h.it.i, lv: h.it.lv }; post({ t: "edit", model: N, sel }); return true;
  }
  function d2Key(e) {   // cipari = garums (līnijai, laukumam) vai diametrs (aplim); Enter apstiprina / pabeidz; Backspace dzēš ciparu vai pēdējo punktu
    const k = e.key, pts = place.pts || [];
    if (/^[0-9]$/.test(k) && pts.length) { place.buf = (place.buf || "") + k; d2Hint(); if (place.lx != null) d2Preview(place.lx, place.ly, false); return true; }
    if (k === "Backspace") { if (place.buf) place.buf = place.buf.slice(0, -1); else pts.pop(); d2Hint(); if (place.lx != null) d2Preview(place.lx, place.ly, false); return true; }
    if (k === "Enter") {
      if (place.buf && place.s === "circle") { const v = +place.buf; place.buf = ""; d2Finish(v); return true; }
      if (place.buf && place.cur && place.s !== "rect") { place.pts.push(place.cur); place.buf = ""; d2Hint(); return true; }
      d2Finish(); return true;
    }
    return false;
  }
  function terClick(e) {
    const bl = terBlock(); if (!bl) return true;
    if (place.asking) return true;
    place.pts = place.pts || [];
    place.alt = e.altKey;
    if (!(place.pts || []).length && place.buf) { place.cur = terPt(toLocal(bl.g, e.clientX, e.clientY), e.shiftKey); terFirstEnter(); if ((place.pts || []).length) return true; }   // ierakstīts attālums + klikšķis: attālums fiksē asi, klikšķis dod otru koordināti
    const p = terPt(toLocal(bl.g, e.clientX, e.clientY), e.shiftKey), pts = place.pts;
    if (place.rect) {   // taisnstūris: pirmais klikšķis un pretējais stūris
      if (!pts.length) { pts.push(p); terPreview(e.clientX, e.clientY, e.shiftKey); return true; }
      const a = pts[0]; if (Math.abs(p[0] - a[0]) < 100 || Math.abs(p[1] - a[1]) < 100) { post({ t: "hint", text: "Terase par šauru. Uzklikšķini tālāk." }); return true; }
      place.pts = [a, [p[0], a[1]], p, [a[0], p[1]]]; terFinish(); return true;
    }
    if (pts.length > 2 && Math.hypot(p[0] - pts[0][0], p[1] - pts[0][1]) < 250) { terFinish(); return true; }
    if (pts.length && place.buf && +place.buf > 0) {   // ierakstīts garums + klikšķis: punkts no pēdējā uz peles pusi (kā Enter)
      const a0 = pts[pts.length - 1], v = +place.buf; place.buf = ""; place.cur = p;
      pts.push(terTypedPt(a0, p, v)); place.tm = undefined; terPreview(e.clientX, e.clientY, e.shiftKey); return true;
    }
    if (!pts.length || Math.hypot(p[0] - pts[pts.length - 1][0], p[1] - pts[pts.length - 1][1]) > 50) pts.push(p);
    terPreview(e.clientX, e.clientY, e.shiftKey); return true;
  }
  let fwP = null;
  function fwallRect(p) {   // brīvā siena no pirmā klikšķa (place.p0) līdz p; null, ja pirmais klikšķis vēl nav izdarīts
    const P = place;
    if (!P.p0) { P.p0 = [p[0], p[1]]; return null; }
    const a = P.p0, vertical = Math.abs(p[1] - a[1]) >= Math.abs(p[0] - a[0]), h = T / 2;
    const c = snapAx("main", vertical ? "x" : "y", vertical ? a[0] : a[1], 150), u0 = snapAx("main", vertical ? "y" : "x", vertical ? a[1] : a[0], 150), u1 = snapAx("main", vertical ? "y" : "x", vertical ? p[1] : p[0], 150);
    const lo = Math.min(u0, u1), len = Math.abs(u1 - u0);
    return { len, f: vertical ? [+(c - h).toFixed(1), lo, T, len, "v"] : [lo, +(c - h).toFixed(1), len, T, "h"] };
  }
  function fwallPreview(cx, cy) {
    for (const bl of blocks()) {
      if (bl.type !== "plan" || bl.lv !== "main") continue;
      const p = toLocal(bl.g, cx, cy), o = overlay(bl.g); o.querySelectorAll(".gh").forEach(e => e.remove());
      const k = ek(bl), g = mk(o, "g", { class: "gh" });
      if (!place.p0) { label(g, p[0], p[1] - 2.2 / k, "Siena: uzklikšķini sākumu", k); return; }
      const a = place.p0, vertical = Math.abs(p[1] - a[1]) >= Math.abs(p[0] - a[0]), h = T / 2;
      const c = snapAx("main", vertical ? "x" : "y", vertical ? a[0] : a[1], 150), u0 = snapAx("main", vertical ? "y" : "x", vertical ? a[1] : a[0], 150), u1 = snapAx("main", vertical ? "y" : "x", vertical ? p[1] : p[0], 150);
      const bb = vertical ? [c - h, Math.min(u0, u1), c + h, Math.max(u0, u1)] : [Math.min(u0, u1), c - h, Math.max(u0, u1), c + h];
      rect(g, bb, true, k, 0); label(g, bb[0], bb[1] - 2.2 / k, Math.round(Math.abs(u1 - u0)) + " mm", k); return;
    }
  }
  function wallPreview(cx, cy) {
    for (const bl of blocks()) {
      if (bl.type !== "plan" || bl.lv !== "main") continue;
      const p = toLocal(bl.g, cx, cy), o = overlay(bl.g); o.querySelectorAll(".gh").forEach(e => e.remove());
      if (p[0] < -300 || p[1] < -300 || p[0] > M.W + 300 || p[1] > M.D + 300) continue;
      const k = ek(bl), g = mk(o, "g", { class: "gh" });
      if (place.t === "cut") {
        const w = place.w || wallPair(p); if (!w) { label(g, p[0], p[1] - 2 / k, "Uzvelc uz iekšējās sienas", k); return; }
        const X = w.axis === "x"; let a = w.v0, b = w.v1;
        if (place.w) { const u1 = snapAx("main", X ? "y" : "x", X ? p[1] : p[0], 150); if (Math.abs(u1 - place.u0) >= 150) { a = Math.max(w.v0, Math.min(place.u0, u1)); b = Math.min(w.v1, Math.max(place.u0, u1)); } }
        const bb = X ? [w.lo, a, w.hi, b] : [a, w.lo, b, w.hi];
        rect(g, bb, true, k, 0); label(g, bb[0], bb[1] - 2.2 / k, place.w ? `${Math.round(b - a)} mm` : "klikšķis: sākums · otrs klikšķis tajā pašā vietā: visa siena", k); return;
      }
      const sx = place.p0 ? null : partC(bl.lv, "x", p[0]), sy = place.p0 ? null : partC(bl.lv, "y", p[1]);
      if (!place.p0) { snapMark(g, [sx.hit ? sx.v : p[0], sy.hit ? sy.v : p[1]], sx.hit || sy.hit, k); label(g, p[0], p[1] - 2.2 / k, (sx.mid || sy.mid ? "Sienas vidus · " : "") + "Starpsiena: uzklikšķini sākumu (pie sienas)", k); return; }
      const a = place.p0, vertical = Math.abs(p[1] - a[1]) >= Math.abs(p[0] - a[0]), h = PTv() / 2;
      const er = pxmm(bl.lv, 12, 300), c_ = partC(bl.lv, vertical ? "x" : "y", vertical ? a[0] : a[1]).v, v0_ = snapAx(bl.lv, vertical ? "y" : "x", vertical ? a[1] : a[0], er), v1_ = snapAx(bl.lv, vertical ? "y" : "x", vertical ? p[1] : p[0], er); const { c, v0, v1 } = jSnap(M, vertical, c_, v0_, v1_, a, p, er);
      let sp = uncutSpec(M, vertical, c, v0, v1) || acrossPlan(M, vertical, c, v0, v1); if (sp.err) { const t = trimAcross(clone(M), vertical, c, v0, v1); if (t && !t.err) sp = { a: Math.min(v0, v1), b: Math.max(v0, v1) }; } if (sp.err) { const fs = freeSpec(M, vertical, c, v0, v1); if (fs) sp = fs; }
      const A = sp.err ? Math.min(v0, v1) : sp.a, B = sp.err ? Math.max(v0, v1) : sp.b;
      const bb = vertical ? [c - h, A, c + h, B] : [A, c - h, B, c + h];
      let gap = "";   // [MM] attālums līdz telpas malām abās pusēs (cik paliek telpai), lai sienu varētu nolikt konkrēti
      if (!sp.err) { const md = (A + B) / 2, e = roomRects(M).find(q => { const [x0, y0, x1, y1] = q.b; return vertical ? c > x0 && c < x1 && md > y0 && md < y1 : c > y0 && c < y1 && md > x0 && md < x1; });
        if (e) { const [x0, y0, x1, y1] = e.b, U0 = vertical ? x0 : y0, U1 = vertical ? x1 : y1; gap = ` · ${Math.round(c - h - U0)} | ${Math.round(U1 - c - h)}`; } }
      rect(g, bb, true, k, 0); label(g, bb[0], bb[1] - 2.2 / k, sp.err ? sp.err : `${Math.round(B - A)} mm${gap}`, k); return;
    }
  }

  // ---- fasādes mēri: viens klikšķis, tad izvēle starp augstuma atzīmi un lineāru mēru ----
  const fdCache = {};
  function fCand(bl) {
    if (fdCache[bl.side]) return fdCache[bl.side];
    const U = [0], Z = [0], P = [], lim = span(bl.side) * 1.5;
    bl.g.querySelectorAll("rect,polygon,line,path,polyline").forEach(n => {
      if (n.closest("g.mm-ov") || n.closest("defs") || n.closest("clipPath") || n.hasAttribute("transform")) return;
      let b; try { b = n.getBBox(); } catch (_) { return; }
      if (!isFinite(b.x) || b.width > lim) return;
      U.push(b.x, b.x + b.width); Z.push(-b.y, -(b.y + b.height));
      // [MM] stūru punkti (slīpa jumta mala, frontona stūris): to augstums nav kontūras bbox malā, tāpēc atzīme tur agrāk nepielipa
      const tg = n.tagName.toLowerCase();
      if (tg === "polygon" || tg === "polyline") { for (const q of n.points || []) if (isFinite(q.x) && isFinite(q.y)) P.push([q.x, -q.y]); }
      else if (tg === "rect") P.push([b.x, -b.y], [b.x + b.width, -b.y], [b.x, -(b.y + b.height)], [b.x + b.width, -(b.y + b.height)]);
      else if (tg === "line") P.push([+n.getAttribute("x1"), -n.getAttribute("y1")], [+n.getAttribute("x2"), -n.getAttribute("y2")]);
      else if (tg === "path") { let x = 0, y = 0; ((n.getAttribute("d") || "").match(/[MLHVZACSQT][^MLHVZACSQTmlhvzacsqt]*/g) || []).forEach(sg => {   // tikai absolūtās komandas; loka/līkņu galapunkts
        const c = sg[0], v = (sg.slice(1).match(/-?\d*\.?\d+(?:e-?\d+)?/gi) || []).map(Number);
        if (c === "H") x = v[v.length - 1]; else if (c === "V") y = v[v.length - 1]; else if (c !== "Z" && v.length >= 2) { x = v[v.length - 2]; y = v[v.length - 1]; } else return;
        if (isFinite(x) && isFinite(y)) P.push([x, -y]); }); }
    });
    return (fdCache[bl.side] = { U, Z, P });
  }
  function fSnap(bl, p) {
    const c = fCand(bl), near = (arr, v) => { let r = null; arr.forEach(x => { if (Math.abs(x - v) < 150 && (r == null || Math.abs(x - v) < Math.abs(r - v))) r = x; }); return r; };
    { const m = bl.g.getScreenCTM(), k = m ? Math.hypot(m.a, m.b) : 0, rad = k > 0 ? Math.min(250, Math.max(40, 12 / k)) : 150; let best = null, bd = rad;   // [MM] vispirms tuvākais stūra punkts (abas koordinātes kopā), ~12 px
      c.P.forEach(q => { const d = Math.hypot(q[0] - p[0], q[1] + p[1]); if (d < bd) { bd = d; best = q; } });
      if (best) return { u: Math.round(best[0]), z: Math.round(best[1]), hu: true, hz: true }; }
    const u = near(c.U, p[0]), z = near(c.Z, -p[1]);
    return { u: Math.round(u != null ? u : p[0]), z: Math.round(z != null ? z : -p[1]), hu: u != null, hz: z != null };
  }
  const zTxt = z => (z > 0 ? "+" : z < 0 ? "−" : "±") + (Math.abs(z) / 1000).toFixed(3).replace(".", ",");
  function fChooser(cx, cy, bl, q) {
    document.querySelectorAll(".fdc").forEach(x => x.remove());
    const d = document.createElement("div"); d.className = "fdc";
    d.style.cssText = `position:fixed;left:${Math.max(4, Math.min(cx + 12, innerWidth - 200))}px;top:${Math.max(4, Math.min(cy + 12, innerHeight - 110))}px;z-index:99;background:#fff;border:1px solid #bbb;border-radius:9px;box-shadow:0 8px 24px rgba(0,0,0,.28);padding:6px;display:grid;gap:5px;font:600 13px system-ui,sans-serif;width:188px;color:#222`;
    const mkb = (t, fn) => { const b = document.createElement("button"); b.type = "button"; b.textContent = t; b.style.cssText = "padding:9px 11px;border:1px solid #cfcac0;border-radius:6px;background:#f6f4ef;cursor:pointer;text-align:left;font:inherit;color:#222"; b.onclick = ev => { ev.stopPropagation(); fn(); }; return b; };
    const addLvl = sd => {   // kreisā puse pielīp automātisko atzīmju kolonnai
      const N = clone(M); N.projekts = N.projekts || {}; (N.projekts.fdims = N.projekts.fdims || []).push({ s: bl.side, k: "lvl", z: q.z, sd });
      d.remove(); place = null; document.body.style.cursor = ""; post({ t: "edit", model: N, sel: null, placed: true });
    };
    d.append(mkb("Augstuma atzīme pa kreisi  " + zTxt(q.z), () => addLvl("l")), mkb("Augstuma atzīme pa labi  " + zTxt(q.z), () => addLvl("r")), mkb("Lineārs mērs", () => { place.fm = true; d.remove(); post({ t: "hint", text: "Uzklikšķini mēra otro punktu. Līnija tiek novietota automātiski." }); }));
    ["pointerdown", "pointerup", "wheel"].forEach(t => d.addEventListener(t, ev => ev.stopPropagation()));
    document.documentElement.appendChild(d);
  }
  const fdAt = (H, p) => (H ? Math.round(-p[1] / 50) * 50 : Math.round(p[0] / 50) * 50);   // mēra līnijas vieta: z (horiz.) vai u (vert.)
  function fdimClick(bl, p, cx, cy) {
    const q = fSnap(bl, p), a = place.fp;
    if (a && place.fm && place.f2) {   // trešais klikšķis: kur novietot mēra līniju
      const f = place.f2; if (f.side !== bl.side) return { miss: "Mēra līnija jāliek tajā pašā fasādē." };
      const N = clone(M); N.projekts = N.projekts || {};
      (N.projekts.fdims = N.projekts.fdims || []).push({ s: f.side, k: "lin", o: f.H ? "h" : "v", a: f.a, b: f.b, p: f.p, at: fdAt(f.H, p) });
      return { N, sel: null };
    }
    if (a && place.fm) {
      if (a.side !== bl.side) return { miss: "Otrajam punktam jābūt tajā pašā fasādē." };
      const H = Math.abs(q.u - a.u) >= Math.abs(q.z - a.z), A = H ? a.u : a.z, B = H ? q.u : q.z;
      if (Math.abs(B - A) < 100) return { miss: "Mērs par īsu. Uzklikšķini tālāk." };
      const pa = H ? a.z : a.u, pb = H ? q.z : q.u, lo = A <= B;
      place.f2 = { side: bl.side, H, a: Math.min(A, B), b: Math.max(A, B), p: lo ? [pa, pb] : [pb, pa] };
      return { pending: "Uzklikšķini, kur novietot mēra līniju." };
    }
    place.fp = { side: bl.side, u: q.u, z: q.z }; place.fm = false; place.f2 = null;
    fChooser(cx, cy, bl, q);
    return { pending: "Izvēlies: augstuma atzīme vai lineārs mērs." };
  }
  function fdimMove(e) {
    document.querySelectorAll("g.mm-ov .gh").forEach(x => x.remove());
    const eave = (M.jumts && M.jumts.eave) || 2600, ov = (M.jumts && M.jumts.ov) || 0;
    for (const bl of blocks()) {
      if (bl.type !== "elev") continue;
      const p = toLocal(bl.g, e.clientX, e.clientY), sp = span(bl.side), rl = place.f2 ? 3500 : 200;
      if (p[0] < -rl || p[0] > sp + rl || p[1] > (place.f2 ? 3500 : 300) || p[1] < -(Math.max(eave, +((M.ievade || {}).augstums) || 0) + ov + 1500)) continue;   // virs kores fasāde neķer (tur var būt plāns)
      const o = overlay(bl.g), k = ek(bl), g = mk(o, "g", { class: "gh" }), q = fSnap(bl, p), a = place.fp, st = { stroke: ACC, "stroke-width": 0.4 / k };
      if (a && place.fm && place.f2 && place.f2.side === bl.side) {   // mēra līnijas novietojums
        const f = place.f2, at = fdAt(f.H, p), X = f.H;
        const P2 = (c, d) => (X ? [c, d] : [d, c]);
        const s0 = P2(f.a, -at), s1 = P2(f.b, -at), e0 = P2(f.a, -f.p[0]), e1 = P2(f.b, -f.p[1]);
        if (!X) { s0[0] = at; s1[0] = at; s0[1] = -f.a; s1[1] = -f.b; e0[0] = f.p[0]; e0[1] = -f.a; e1[0] = f.p[1]; e1[1] = -f.b; }
        mk(g, "line", Object.assign({ x1: e0[0], y1: e0[1], x2: s0[0], y2: s0[1] }, st, { "stroke-dasharray": `${1 / k} ${0.7 / k}` }));
        mk(g, "line", Object.assign({ x1: e1[0], y1: e1[1], x2: s1[0], y2: s1[1] }, st, { "stroke-dasharray": `${1 / k} ${0.7 / k}` }));
        mk(g, "line", Object.assign({ x1: s0[0], y1: s0[1], x2: s1[0], y2: s1[1] }, st));
        label(g, (s0[0] + s1[0]) / 2, (s0[1] + s1[1]) / 2 - 2 / k, `${Math.round(f.b - f.a)} mm`, k);
        return true;
      }
      snapMark(g, [q.u, -q.z], q.hu || q.hz, k);
      if (a && place.fm && a.side === bl.side) {
        const H = Math.abs(q.u - a.u) >= Math.abs(q.z - a.z), x2 = H ? q.u : a.u, y2 = H ? -a.z : -q.z;
        mk(g, "line", { x1: a.u, y1: -a.z, x2, y2, stroke: ACC, "stroke-width": 0.5 / k });
        label(g, (a.u + x2) / 2, (-a.z + y2) / 2 - 2 / k, `${Math.round(H ? Math.abs(q.u - a.u) : Math.abs(q.z - a.z))} mm`, k);
        label(g, q.u + 6 / k, -q.z - 3 / k, "±0 → " + zTxt(q.z), k);
      } else if (!a || !place.fm) {   // augstuma atzīme no ±0,000 redzama jau pie kursora
        const lx = sp + ov + 1300;
        mk(g, "line", Object.assign({ x1: -300, y1: -q.z, x2: lx, y2: -q.z }, st, { "stroke-dasharray": `${1.2 / k} ${0.9 / k}`, opacity: 0.55 }));
        label(g, q.u + 6 / k, -q.z - 3 / k, "±0 → " + zTxt(q.z), k);
      }
      return true;
    }
    return false;
  }

  // krāsas spainis (SketchUp "Paint Bucket"): klikšķis uzliek materiālu, Alt+klikšķis paņem to no elementa
  const svgCur = (svg, x, y, fb) => `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}") ${x} ${y}, ${fb}`;
  const BKC = svgCur("<svg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 32 32'><g stroke='#fff' stroke-width='3.4' stroke-linejoin='round' fill='#fff'><path d='M10 8l12-3 5 14-11 6-6-10z'/></g><g stroke='#1d2733' stroke-width='1.5' stroke-linejoin='round' stroke-linecap='round'><path d='M10 8l12-3 5 14-11 6-6-10z' fill='#e9f1fb'/><path d='M13 8c1-5 8-6 9-3' fill='none'/><path d='M10 8l5 3 11-4' fill='none'/></g><path d='M6 18c1.6 2.2 2.4 3.6 2.4 4.6a2.4 2.4 0 0 1-4.8 0c0-1 .8-2.4 2.4-4.6z' fill='#2266d8' stroke='#fff' stroke-width='1'/></svg>", 6, 26, "cell");
  // Šļirce (INJ): oranža piepildīta šļirce ar pilienu galā (iestatījumu uzlikšanai); Pipete (PIC): zila pipete ar tukšu galu (paņemšanai ar Alt)
  const INJ = svgCur("<svg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 32 32'><g stroke='#fff' stroke-width='3.4' stroke-linecap='round' stroke-linejoin='round' fill='none'><path d='M4 28l4-2 12-12-4-4L4 22z'/><path d='M18 6l8 8M22 4l6 6M22 10l3-3'/></g><g stroke='#1d2733' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'><path d='M7 25l11-11-4-4-11 11z' fill='#f97316'/><path d='M4 28l3-3 1 1-4 2z' fill='#d9480f'/><path d='M15 9l4 4M18 6l8 8M22 10l4-4M23 3l6 6' fill='none'/><circle cx='4.5' cy='28' r='2' fill='#d9480f' stroke='#fff' stroke-width='0.8'/></g></svg>", 4, 28, "copy");
  const PIC = svgCur("<svg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 32 32'><g stroke='#fff' stroke-width='3.4' stroke-linecap='round' fill='none'><path d='M6 26l3-1 12-12-3-3L6 22z'/><path d='M19 8l5-5 5 5-5 5'/></g><g stroke='#1d2733' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round' fill='none'><path d='M6 26l3-1 12-12-3-3L6 22z' fill='#e9f1fb'/><path d='M19 8l5-5 5 5-5 5z' fill='#2266d8'/></g></svg>", 5, 27, "copy");
  // Alt kursors (pipete ↔ šļirce / spainis / atlase): mainās uzreiz, kad nospied vai atlaiž Alt
  const altCur = alt => {
    if (drag) return;
    if (place) { document.body.style.cursor = alt ? PIC : toolCur(place); return; }
    document.body.style.cursor = alt ? PIC : pickMode ? INJ : (moveMode ? MVC : SELC);
  };
  addEventListener("keydown", e => { if (e.key === "Alt") { if (!drag) e.preventDefault(); altCur(true); } }, true);
  addEventListener("keyup", e => { if (e.key === "Alt") { altCur(false); } }, true);
  addEventListener("blur", () => altCur(false));
  document.body.style.cursor = place ? toolCur(place) : pickMode ? INJ : (moveMode ? MVC : SELC);
  // [UI5] rīka kursori (kā SketchUp/ArchiCAD): precīzs krustiņš + rīka zīme apakšā pa labi, lai vienmēr redzams, kas notiks pēc klikšķa
  const TOOL_GLYPH = {
    wall: "<path d='M19 21h11M19 27h11'/><path d='M19 21v6M30 21v6' stroke-width='1'/>", fwall: "<path d='M19 21h11M19 27h11'/>", cut: "<path d='M19 30l11-11M19 19l11 11'/>",
    erase: "<path d='M21 29l-2-2 6-6 4 4-6 6z'/><path d='M19 29h11'/>",
    zone: "<rect x='19' y='19' width='11' height='11' stroke-dasharray='2.2 1.6'/>", hpoly: "<path d='M19 30v-11h7l4 4v7z'/>",
    win: "<rect x='19' y='19' width='11' height='11'/><path d='M24.5 19v11M19 24.5h11'/>", gwin: "<path d='M19 30l5.5-11 5.5 11z'/><path d='M24.5 19v11'/>",
    door: "<path d='M19 30h11M20 30v-10a10 10 0 0 1 10 10'/>", terrace: "<path d='M19 20h11M19 23.5h11M19 27h11M19 30h11'/>",
    post: "<rect x='22' y='22' width='5' height='5' fill='#1d2733'/>", rail: "<path d='M19 22h11M20 22v8M24.5 22v8M29 22v8'/>",
    decor: "<path d='M24.5 19l5.5 5.5-5.5 5.5-5.5-5.5z'/>", section: "<path d='M19 24.5h11M26 21l4 3.5-4 3.5'/>", axis: "<circle cx='24.5' cy='24.5' r='4.5'/><path d='M24.5 30v-1'/>",
    apbuve: "<path d='M19 30l2-10 9 2-2 8z'/>", stair: "<path d='M19 30h4v-4h4v-4h3'/>", kap: "<path d='M19 30h4v-4h4v-4h3'/>",
    furn: "<rect x='19.5' y='21' width='10' height='7' rx='1.2'/><path d='M21 28v2M28 28v2'/>",
    d2: "<path d='M19 29l4-8 4 5 3-6'/>", d2_line: "<path d='M19 29l4-8 4 5 3-6'/>", d2_rect: "<rect x='19.5' y='20.5' width='10' height='8'/>",
    d2_circle: "<circle cx='24.5' cy='24.5' r='4.8'/>", d2_area: "<rect x='19.5' y='20.5' width='10' height='8'/><path d='M20 28l8-7' stroke-width='1'/>"
  };
  const TOOL_CUR = {};
  function toolCur(p) {
    const t = typeof p === "object" && p ? (p.t === "d2" && p.s ? "d2_" + p.s : p.t === "furn" && /^(kapnes|trepes)/.test(String((p.entry || [])[0])) ? "stair" : p.t) : p;
    if (t === "bucket") return BKC;
    if (t === "dim") return DIMC;
    if (t === "guide") return GDC;
    if (t === "d2paint") return INJ;
    if (TOOL_CUR[t]) return TOOL_CUR[t];
    const gl = TOOL_GLYPH[t]; if (!gl) return (TOOL_CUR[t] = "crosshair");
    const svg = "<svg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 32 32'>"
      + "<g stroke='#fff' stroke-width='3.2' stroke-linecap='round'><path d='M10 1v7M10 12v7M1 10h7M12 10h7'/></g>"
      + "<g stroke='#1d2733' stroke-width='1.3' stroke-linecap='round'><path d='M10 1v7M10 12v7M1 10h7M12 10h7'/></g>"
      + "<rect x='16.5' y='16.5' width='15' height='15' rx='3' fill='#fff' stroke='#2266d8' stroke-width='1.2'/>"
      + "<g fill='none' stroke='#1d2733' stroke-width='1.4' stroke-linecap='round' stroke-linejoin='round'>" + gl + "</g></svg>";
    return (TOOL_CUR[t] = svgCur(svg, 10, 10, "crosshair"));
  }
  const DIMC = svgCur("<svg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 32 32'><g stroke='#fff' stroke-width='3.4' stroke-linecap='round' fill='none'><path d='M5 27l2-6 13-13 4 4-13 13z'/></g><g stroke='#1d2733' stroke-width='1.3' stroke-linecap='round' stroke-linejoin='round'><path d='M5 27l2-6 13-13 4 4-13 13z' fill='#e0342a'/><path d='M5 27l2-6 4 4z' fill='#1d2733'/><path d='M4 5h9M5 3v4M12 3v4' fill='none'/></g></svg>", 5, 27, "crosshair");
  const CPC = svgCur("<svg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 32 32'><g stroke='#fff' stroke-width='3.4' stroke-linecap='round' stroke-linejoin='round' fill='none'><path d='M14 3v22M3 14h22M14 3l-3 3m3-3 3 3M14 25l-3-3m3 3 3-3M3 14l3-3m-3 3 3 3M25 14l-3-3m3 3-3 3'/><path d='M24 20v8M20 24h8'/></g><g stroke='#1d2733' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round' fill='none'><path d='M14 3v22M3 14h22M14 3l-3 3m3-3 3 3M14 25l-3-3m3 3 3-3M3 14l3-3m-3 3 3 3M25 14l-3-3m3 3-3 3'/><path d='M24 20v8M20 24h8' stroke='#e0342a'/></g></svg>", 14, 14, "copy");
  const GDC = svgCur("<svg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 32 32'><g stroke='#fff' stroke-width='3.4' stroke-linejoin='round' fill='#fff'><rect x='8' y='5' width='17' height='14' rx='4'/></g><g stroke='#1d2733' stroke-width='1.4' stroke-linejoin='round'><rect x='8' y='5' width='17' height='14' rx='4' fill='#e9f1fb'/><circle cx='16' cy='11' r='3.2' fill='#e0342a' stroke='none'/><path d='M9 19l-3 7h6' fill='none'/></g><path d='M6 26l-.5.5' stroke='#1d2733' stroke-width='2' stroke-linecap='round'/></svg>", 5, 27, "crosshair");
  function bucketTarget(cx, cy) {
    const h = hit(cx, cy);
    if (h && !h.wall && h.bl.type === "elev" && (h.it.k === "win" || h.it.k === "gw" || h.it.k === "door")) {   // loga rāmis vai aplodas (josla ap ailu)
      const bx = h.it.b, pl = toLocal(h.bl.g, cx, cy), inBox = pl && pl[0] >= bx[0] && pl[0] <= bx[2] && -pl[1] >= -bx[3] && -pl[1] <= -bx[1];
      return { k: "frame", wk: h.it.k, wi: h.it.i, lv: h.it.lv, cas: !inBox };
    }
    if (h && !h.wall && h.it.k === "post") return { k: "post", i: h.it.i };
    if (h && (h.it.k === "ter" || h.it.k === "tedge" || h.it.k === "tvert")) return { k: "ter", i: h.it.k === "ter" ? h.it.i : Math.floor(h.it.i / 100) };
    if (h && h.it.k === "porch") return { k: "porch" };
    if (!h || (h.bl.type === "elev" && h.it && !["gut", "win", "gw", "door"].includes(h.it.k))) {
      const bl = blocks().find(b => { if (b.type !== "elev") return false; const r = b.g.getBoundingClientRect(); return cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom; }); if (!bl) return null;
      // kur tieši fasādē: sienas laukums (šīs puses fasāde), jumta pārkare (spāres gals, vēja kaste, gala pārkare) vai jumta segums
      const s = bl.side, p = toLocal(bl.g, cx, cy), u = p[0], z = -p[1], sp = span(s), F = (window.__FDF || {})[s] || {}, pzv = F.pz || [s === "east" || s === "west" ? 1 : 0, (M.jumts && M.jumts.ov) || 0, (M.jumts && M.jumts.ov) || 0, Math.tan(((M.jumts && M.jumts.pitch) || 30) * Math.PI / 180)];
      const eE = F.eEdge != null ? F.eEdge : ((M.jumts && M.jumts.eave) || 2400), eT = F.eT != null ? F.eT : eE + 300, ovL = pzv[1], ovR = pzv[2];
      if (u < -ovL - 150 || u > sp + ovR + 150 || z < -700) return null;
      if (pzv[0]) {   // gala fasāde: jumta līnija pa slīpumu
        const top = (F.ridge != null ? F.ridge : eT + (sp / 2 + ovL) * pzv[3]) - Math.abs(u - sp / 2) * pzv[3];
        if (z > top + 60) return null;
        if (F.govT) { if (u >= -ovL && u <= sp + ovR && z <= top - 100 && z >= top - 100 - F.govT) return { k: "fb", side: s }; }   // fascijas dēlis = tekstūrētais dēlis gar spārēm zem metāla vējmalas
        else if ((M.projekts || {}).fascia && z > top - 245 && u >= 0 && u <= sp) return { k: "fb", side: s };   // sarkanā mājas baltā fascija
        if (z > top - 420 || u < 0 || u > sp) return z >= eE - 60 ? { k: "ov", side: s } : null;
        return { k: "fas", side: s, u, z };
      }
      if (z > eT + 20) return { k: "roof", side: s };
      if ((M.projekts || {}).fascia && z >= eT - 245 && u >= 0 && u <= sp) return { k: "fb", side: s };   // sarkanā mājas baltā fascija garajā fasādē (citiem metāla mala = jumta tonī)
      if (z >= eE - 20 || ((u < 0 || u > sp) && z >= eE - 320)) return { k: "ov", side: s };
      if (u < 0 || u > sp) return null;
      return { k: "fas", side: s, u, z };
    }
    return null;
  }
  // spainim zem kursora: izceļ fasādes sienu vai pārkari, ko nokrāsos klikšķis
  let bkKey = "";
  function bktHover(t, cx, cy) {
    const key = t && (t.k === "fas" || t.k === "ov" || t.k === "fb") ? t.k + t.side : ""; if (key === bkKey) return; bkKey = key;
    document.querySelectorAll("g.mm-ov .bkh").forEach(x => x.remove()); if (!key) return;
    const bl = blocks().find(b => b.type === "elev" && b.side === t.side); if (!bl) return;
    const k = ek(bl), sp = span(t.side), F = (window.__FDF || {})[t.side] || {}, eE = F.eEdge || 2400, o = overlay(bl.g);
    if (t.k === "fas") mk(o, "rect", { class: "bkh", x: 0, y: -eE, width: sp, height: eE, fill: "#5aa9ff", "fill-opacity": 0.18, stroke: "#3d8fe0", "stroke-width": 0.5 / k });
    else mk(o, "rect", { class: "bkh", x: -((F.pz || [0, 600])[1]), y: -(F.ridge && (F.pz || [0])[0] ? F.ridge : (F.eT || eE + 300)), width: sp + (F.pz || [0, 600, 600])[1] + (F.pz || [0, 600, 600])[2], height: (F.ridge && (F.pz || [0])[0] ? F.ridge : (F.eT || eE + 300)) - eE, fill: "none", stroke: "#3d8fe0", "stroke-width": 0.7 / k, "stroke-dasharray": `${1.6 / k} ${1 / k}` });
    void cx; void cy;
  }
  function bucketClick(e) {
    const t = bucketTarget(e.clientX, e.clientY), P = M.projekts || {};
    if (!t) { post({ t: "hint", text: "Spainis darbojas uz stabu, terasi, lieveni, logiem, vienas fasādes sienu un jumta pārkari (fasādes rasējumā)." }); return true; }
    if (t.k === "roof") { post({ t: "hint", text: "Jumta segumu spainis nekrāso. Jumta pārkari krāso, uzklikšķinot uz pārkares malas (spāres gala) vai gala fasādes pārkares." }); return true; }
    const wSeg = t.k === "fas" && t.u != null && typeof mmFacSegs === "function" ? (() => { const sg = mmFacSegs(M, t.side); return sg.length > 1 ? mmFacPick(M, t.side, t.u, t.z, ((window.__FDF || {})[t.side] || {}).eEdge || 2400) : null; })() : null;   // fasādē ar vairākām sienu plaknēm krāso tikai klikšķināto sienu
    const WS = wSeg && ((P.fasade_wall || {})[t.side] || []).find(q => Math.abs(q.u0 - wSeg.u0) < 2 && Math.abs(q.u1 - wSeg.u1) < 2);
    const FS = WS || (P.fasade_side || {})[t.side], SN = { north: "ziemeļu", south: "dienvidu", east: "austrumu", west: "rietumu" };
    if (e.altKey) {   // paņem materiālu
      const o = t.k === "post" ? M.posts[t.i] : t.k === "ter" ? M.terraces[t.i] : t.k === "porch" ? M.porch : t.k === "frame" ? (((t.wk === "win" ? (lv(t.lv, M).windows || [])[t.wi] : t.wk === "door" ? (lv(t.lv, M).doors || [])[t.wi] : null) || {})[t.cas ? "cascol" : "col"] ? (() => { const q = (t.wk === "win" ? lv(t.lv, M).windows : lv(t.lv, M).doors)[t.wi]; return { col: q[t.cas ? "cascol" : "col"], ral: q[t.cas ? "casral" : "colral"] }; })() : { col: P.logu_hex, ral: /^(RAL|NCS)\b/.test(P.logu_tonis || "") ? P.logu_tonis : null })
        : t.k === "fb" ? (((P.fascia_side || {})[t.side]) ? { col: P.fascia_side[t.side], ral: (P.fascia_side_ral || {})[t.side] } : P.fascia_hex ? { col: P.fascia_hex, ral: P.fascia_ral } : (((P.parkare_side || {})[t.side]) ? { col: P.parkare_side[t.side], ral: (P.parkare_side_ral || {})[t.side] } : { col: P.parkare_hex, ral: P.parkare_ral })) : t.k === "ov" ? (((P.parkare_side || {})[t.side]) ? { col: P.parkare_side[t.side], ral: (P.parkare_side_ral || {})[t.side] } : { col: P.parkare_hex, ral: P.parkare_ral }) : FS ? { col: FS.hex, ral: FS.ral } : { col: P.fasade_hex, ral: P.fasade_ral };
      if ((t.k === "fas" || t.k === "ov" || t.k === "fb") && !o.col) { post({ t: "hint", text: (t.k === "fb" ? "Fascijas dēlim" : t.k === "ov" ? "Pārkarei" : "Fasādei") + " nav izvēlēta krāsa, nav ko paņemt." }); return true; }
      place.mat = { col: o.col || null, ral: o.ral || null, tex: o.tex || null, texW: o.texW || 1000, texRot: o.texRot || 0 };
      post({ t: "bmat", mat: place.mat }); post({ t: "hint", text: "Materiāls paņemts." }); return true;
    }
    const m = place.mat || {}, N = clone(M);
    if (t.k === "frame") {
      if (!m.col) { post({ t: "hint", text: "Logu un durvju rāmjiem der tikai krāsa (RAL vai brīva)." }); return true; }
      N.projekts = N.projekts || {};
      if ((t.wk === "win" || t.wk === "door") && !e.shiftKey && lv(t.lv, N)[t.wk === "win" ? "windows" : "doors"] && lv(t.lv, N)[t.wk === "win" ? "windows" : "doors"][t.wi]) {   // viens logs vai ārdurvis: vērtne/rāmis vai aplodas; Shift = visi
        const w = lv(t.lv, N)[t.wk === "win" ? "windows" : "doors"][t.wi], kc = t.cas ? "cascol" : "col", kr = t.cas ? "casral" : "colral"; w[kc] = m.col; if (m.ral) w[kr] = m.ral; else delete w[kr];
        post({ t: "hint", text: (t.wk === "door" ? (t.cas ? "Nokrāsotas šo ārdurvju aplodas." : "Nokrāsotas šīs ārdurvis.") : (t.cas ? "Nokrāsotas tikai šī loga aplodas." : "Nokrāsots tikai šis loga rāmis.")) + " Shift+klikšķis krāso visus logus un durvis." });
      } else { N.projekts.logu_hex = m.col; N.projekts.logu_tonis = m.ral || "Cita krāsa"; if (e.shiftKey) { (N.windows || []).forEach(w => { ["col", "colral", "cascol", "casral"].forEach(k => delete w[k]); }); (N.doors || []).forEach(d => { ["col", "colral", "cascol", "casral"].forEach(k => delete d[k]); }); } }
    } else if (t.k === "fas" && e.shiftKey) {   // Shift+klikšķis: visa māja vienā tonī (atsevišķo sienu toņi tiek noņemti)
      if (!m.col) { post({ t: "hint", text: "Fasādei der tikai krāsa (RAL vai brīva), ne tekstūra." }); return true; }
      N.projekts = N.projekts || {}; N.projekts.fasade_hex = m.col; if (m.ral) N.projekts.fasade_ral = m.ral; else delete N.projekts.fasade_ral; delete N.projekts.fasade_side; delete N.projekts.fasade_wall;
      post({ t: "hint", text: "Visa māja nokrāsota vienā tonī." });
    } else if (t.k === "fas" && wSeg) {   // tikai šī vienas sienas plakne (fasādē ir vairākas sienas)
      if (!m.col) { post({ t: "hint", text: "Fasādei der tikai krāsa (RAL vai brīva), ne tekstūra." }); return true; }
      N.projekts = N.projekts || {}; const fw = N.projekts.fasade_wall = Object.assign({}, N.projekts.fasade_wall), ls = (fw[t.side] || []).filter(q => !(Math.abs(q.u0 - wSeg.u0) < 2 && Math.abs(q.u1 - wSeg.u1) < 2));
      ls.push(Object.assign({ u0: wSeg.u0, u1: wSeg.u1, hex: m.col }, m.ral ? { ral: m.ral } : {})); fw[t.side] = ls;
      post({ t: "hint", text: `Nokrāsota tikai šī ${SN[t.side]} fasādes siena (${Math.round(wSeg.u1 - wSeg.u0)} mm). Shift+klikšķis krāso visu māju.` });
    } else if (t.k === "fas") {   // tikai šīs puses siena
      if (!m.col) { post({ t: "hint", text: "Fasādei der tikai krāsa (RAL vai brīva), ne tekstūra." }); return true; }
      N.projekts = N.projekts || {}; const fs = N.projekts.fasade_side = Object.assign({}, N.projekts.fasade_side); fs[t.side] = m.ral ? { hex: m.col, ral: m.ral } : { hex: m.col };
      post({ t: "hint", text: `Nokrāsota tikai ${SN[t.side]} fasāde. Shift+klikšķis krāso visu māju.` });
    } else if (t.k === "fb") {   // fascijas dēlis: klikšķis = tikai šīs fasādes puse, Shift = visa māja
      if (!m.col) { post({ t: "hint", text: "Fascijas dēlim der tikai krāsa (RAL vai brīva), ne tekstūra." }); return true; }
      N.projekts = N.projekts || {};
      if (e.shiftKey) { N.projekts.fascia_hex = m.col; if (m.ral) N.projekts.fascia_ral = m.ral; else delete N.projekts.fascia_ral; delete N.projekts.fascia_side; delete N.projekts.fascia_side_ral; post({ t: "hint", text: "Nokrāsots visa jumta fascijas dēlis." }); }
      else { const fs = N.projekts.fascia_side = Object.assign({}, N.projekts.fascia_side), fr = N.projekts.fascia_side_ral = Object.assign({}, N.projekts.fascia_side_ral); fs[t.side] = m.col; if (m.ral) fr[t.side] = m.ral; else delete fr[t.side]; post({ t: "hint", text: `Nokrāsots tikai ${SN[t.side]} puses fascijas dēlis. Shift+klikšķis krāso visu.` }); }
    } else if (t.k === "ov") {   // jumta pārkare: parasti klikšķis = tikai šīs fasādes puse, Shift = visa jumta pārkare
      if (!m.col) { post({ t: "hint", text: "Pārkarei der tikai krāsa (RAL vai brīva), ne tekstūra." }); return true; }
      N.projekts = N.projekts || {};
      if (e.shiftKey) { N.projekts.parkare_hex = m.col; if (m.ral) N.projekts.parkare_ral = m.ral; else delete N.projekts.parkare_ral; delete N.projekts.parkare_side; post({ t: "hint", text: "Nokrāsota visa jumta pārkare." }); }
      else { const ps = N.projekts.parkare_side = Object.assign({}, N.projekts.parkare_side), pr = N.projekts.parkare_side_ral = Object.assign({}, N.projekts.parkare_side_ral); ps[t.side] = m.col; if (m.ral) pr[t.side] = m.ral; else delete pr[t.side]; post({ t: "hint", text: `Nokrāsota tikai ${SN[t.side]} puses pārkare. Shift+klikšķis krāso visu pārkari.` }); }
    } else {
      const o = t.k === "post" ? N.posts[t.i] : t.k === "porch" ? N.porch : N.terraces[t.i];
      ["col", "ral", "tex"].forEach(k => { if (m[k]) o[k] = m[k]; else delete o[k]; });
      if (m.tex) { o.texW = m.texW || 1000; o.texRot = m.texRot || 0; }
      if ((t.k === "ter" || t.k === "porch") && !m.tex) delete o.tex;
    }
    post({ t: "edit", model: N, sel }); return true;
  }
  // starpsienu var arī uzvilkt: nospied pie vienas sienas, atlaid pie otras (atlaišana strādā kā otrais klikšķis)
  let lastDn = null, dimShift = false;   // dimShift: Mērs ar Shift = slīps mērs
  addEventListener("pointerdown", e => { lastDn = [e.clientX, e.clientY]; dimShift = e.shiftKey; }, true);
  addEventListener("pointerup", e => {
    if (!place || place.t !== "wall" || !place.p0 || !place.dn || Math.hypot(e.clientX - place.dn[0], e.clientY - place.dn[1]) < 12) return;
    const r = placeAt(e.clientX, e.clientY);
    if (r.miss) { post({ t: "hint", text: r.miss }); return; }
    if (r.pending) { post({ t: "hint", text: r.pending }); return; }
    placeEdit(r);
  });
  // kontūras zīmēšana (mājas ārsienas, zona pa kontūru): noslēdz un uzbūvē
  function polyFinish(N, zl) {
    const c = place.pts.slice(); place.pts = []; place.buf = "";
    if (place.t === "hpoly") { const r = houseContour(N, c); return r.err ? { miss: r.err } : { N: r, sel: null, contour: true }; }
    const l = c[c.length - 1]; if (Math.abs(l[0] - c[0][0]) > 1 && Math.abs(l[1] - c[0][1]) > 1) c.push([c[0][0], l[1]]);
    const R = polyRects(c); return R.length ? zoneAdd(N, R, place.redo, zl) : { miss: "Kontūrs nederīgs. Zīmē taisnleņķa kontūru." };
  }
  const placeEdit = r => { place = null; document.body.style.cursor = ""; sel = r.sel; post({ t: "edit", model: r.N, sel: r.sel, place: !!r.fit, placed: true, nameFocus: !!r.nameFocus, contour: !!r.contour }); };
  // cipari = nākamās malas garums peles virzienā (Enter noliek stūri), Enter bez cipariem noslēdz, Backspace = solis atpakaļ
  function polyKey(e) {
    const P = place, pts = P.pts || [], k = e.key, redraw = () => { if (P.lx != null) zonePreview(P.lx, P.ly); };
    if (!pts.length) return false;
    if (/^[0-9]$/.test(k)) { P.buf = ((P.buf || "") + k).slice(0, 5); redraw(); return true; }
    if (k === "Backspace") { if (P.buf) P.buf = P.buf.slice(0, -1); else pts.pop(); redraw(); return true; }
    if (k !== "Enter") return false;
    if (P.buf) { const q = P.cur, a = pts[pts.length - 1]; P.buf = ""; if (q && (q[0] !== a[0] || q[1] !== a[1])) pts.push(q); redraw(); return true; }
    if (pts.length < 3) { post({ t: "hint", text: "Vajag vismaz 3 stūrus." }); return true; }
    const r = polyFinish(clone(M), P.lv || "main"); if (r.miss) { post({ t: "hint", text: r.miss }); redraw(); } else placeEdit(r);
    return true;
  }
  addEventListener("message", e => {   // gatava mājas forma (taisnstūris, L, T, U) no augšējās joslas
    const c = e.data && e.data.mmHouse; if (!c) return;
    const r = houseContour(clone(M), c); if (r.err) post({ t: "hint", text: r.err }); else placeEdit({ N: r, sel: null, contour: true });
  });
  function placeAt(cx, cy) {
    const P = place, N = clone(M), eave = (M.jumts && M.jumts.eave) || 2600;
    for (const bl of P.t === "hpoly" ? [terBlock()].filter(Boolean) : blocks()) {   // mājas kontūru drīkst zīmēt arī ārpus esošās mājas
      const p = toLocal(bl.g, cx, cy), bb = bl.g.getBBox(); void bb;
      if (bl.type === "plan") {
        if (P.t !== "hpoly" && outPlan(p)) continue;
        if (P.t === "dim") {   // divi klikšķi: sākums un beigas; ass pēc garākā virziena (ar Shift otrajā klikšķī: slīps mērs jebkurā leņķī)
          if (!P.p0) { P.p0 = [p[0], p[1]]; P.lv = bl.lv; return { pending: "Tagad uzklikšķini mēra otro galu (ar Shift: slīps mērs)." }; }
          if (dimShift) {
            const fbx = Object.values(furnBoxes(bl)), cand = refPoints(-1).concat(fbx.flatMap(b => [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]]));
            const sn = q => { let b = null, bd = 150; cand.forEach(r => { const e = Math.hypot(r[0] - q[0], r[1] - q[1]); if (e < bd) { bd = e; b = r; } }); return (b || q).map(v => +(+v).toFixed(1)); };
            const a = sn(P.p0), c = sn(p); if (Math.hypot(c[0] - a[0], c[1] - a[1]) < 100) return { miss: "Mērs par īsu. Uzklikšķini tālāk." };
            const L = lv(P.lv, N); L.slantDims = L.slantDims || []; L.slantDims.push([a[0], a[1], c[0], c[1]]);
            return { N, sel: { k: "sdim", i: L.slantDims.length - 1, lv: P.lv } };
          }
          const a = P.p0, X = Math.abs(p[0] - a[0]) >= Math.abs(p[1] - a[1]), ax = X ? "x" : "y";
          const u0 = snapAx(P.lv, ax, X ? a[0] : a[1]), u1 = snapAx(P.lv, ax, X ? p[0] : p[1]);
          if (Math.abs(u1 - u0) < 100) return { miss: "Mērs par īsu. Uzklikšķini tālāk." };
          const L = lv(P.lv, N); L.userDims = L.userDims || []; L.userDims.push([ax, snapAt(P.lv, ax, X ? a[1] : a[0]).v, Math.min(u0, u1), Math.max(u0, u1)]);
          return { N, sel: { k: "dim", i: L.userDims.length - 1, lv: P.lv } };
        }
        if (P.t === "fwall") {   // brīva siena: divi klikšķi, jebkur (arī ārpus mājas); telpas nemainās
          if (bl.lv !== "main") return { miss: "Sienas var likt 1. stāva plānā." };
          const q = fwallRect(p); if (!q) return { pending: "Tagad uzklikšķini sienas otru galu." };
          if (q.len < 100) return { miss: "Siena par īsu. Uzklikšķini tālāk." };
          N.freeWalls = N.freeWalls || []; N.freeWalls.push(q.f);
          return { N, sel: null };
        }
        if (P.t === "wall" || P.t === "cut") {
          if (bl.lv !== "main") return { miss: "Sienas var likt 1. stāva plānā." };
          if (P.t === "cut") {
            if (!P.w) { const w = M.sienas_v2 ? (q => q && q.free != null ? q : null)(wallAt("main", p)) : wallPair(p); if (!w) return { miss: "Uzklikšķini uz iekšējās sienas (starp divām telpām)." }; P.w = w; P.u0 = snapAx("main", w.axis === "x" ? "y" : "x", w.axis === "x" ? p[1] : p[0], 150); return { pending: "Tagad uzklikšķini posma otru galu. Klikšķis tajā pašā vietā izgriež visu sienas posmu." }; }
            const X = P.w.axis === "x", u1 = snapAx("main", X ? "y" : "x", X ? p[1] : p[0], 150);
            const r = P.w.free != null ? cutFree(N, P.w, Math.abs(u1 - P.u0) < 150 ? P.w.v0 : P.u0, Math.abs(u1 - P.u0) < 150 ? P.w.v1 : u1) : Math.abs(u1 - P.u0) < 150 ? cutWall(N, P.w, P.w.v0, P.w.v1) : cutWall(N, P.w, P.u0, u1);
            if (r.err) { P.w = null; return { miss: r.err }; }
            return { N, sel: null };
          }
          if (!P.p0) { P.p0 = [p[0], p[1]]; P.lv = bl.lv; P.dn = lastDn; return { pending: "Tagad uzklikšķini sienas otru galu (pie ārsienas vai citas sienas), vai velc." }; }
          const a = P.p0, vertical = Math.abs(p[1] - a[1]) >= Math.abs(p[0] - a[0]);
          const er = pxmm("main", 12, 300), c_ = partC("main", vertical ? "x" : "y", vertical ? a[0] : a[1]).v, v0_ = snapAx("main", vertical ? "y" : "x", vertical ? a[1] : a[0], er), v1_ = snapAx("main", vertical ? "y" : "x", vertical ? p[1] : p[0], er); const { c, v0, v1 } = jSnap(N, vertical, c_, v0_, v1_, a, p, er);
          const r = addPartitionAcross(N, vertical, c, v0, v1);
          if (r.err) { P.p0 = null; return { miss: r.err }; }
          return { N, sel: null };
        }
        if (P.t === "axis") {   // būvasis manuāli: jauna ass pielīp pie esošajām, numerācija tiek pārrakstīta pa secību
          if (bl.lv !== "main") return { miss: "Būvasis liek 1. stāva plānā." };
          const X = P.o === "x", pos = axisPos(X ? p[0] : p[1], P.o, P.off || 0, P.snap === "brivi"), LETS = "ABCDEFGHIJKLMNOPRSTUVZ";
          N.axes = N.axes || { x: [], y: [] }; const A = N.axes[P.o] = N.axes[P.o] || [];
          if (A.some(a_ => Math.abs(a_[0] - pos) < 20)) return { miss: "Šajā vietā jau ir būvasis." };
          A.push([pos, "?"]); A.sort((a_, b_) => a_[0] - b_[0]);
          A.forEach((a_, i) => { a_[1] = X ? String(i + 1) : (LETS[A.length - 1 - i] || "Y" + i); });
          N.projekts = N.projekts || {}; N.projekts.asisMan = true;
          return { N, sel: null };
        }
        if (P.t === "apbuve") {   // apbūves laukums: tikai skaitlis eksplikācijā (model.apbuve), māja netiek pārbūvēta
          if (bl.lv !== "main") return { miss: "Apbūves laukumu zīmē 1. stāva plānā." };
          const fin = c => { P.pts = []; P.p0 = null; if (Math.abs(c.reduce((a_, q, i) => a_ + q[0] * c[(i + 1) % c.length][1] - c[(i + 1) % c.length][0] * q[1], 0)) / 2 < 1e6) return { miss: "Apbūves laukums par mazu (vismaz 1 m²)." }; N.apbuve_wait = c.map(q => [Math.round(q[0]), Math.round(q[1])]); return { N, sel: null }; };   // lapa.html pajautā: aizstāt vai pievienot eksplikācijā
          if (P.mode === "rect") {
            const q = [Math.round(snapAx("main", "x", p[0], 200)), Math.round(snapAx("main", "y", p[1], 200))];
            if (!P.p0) { P.p0 = q; return { pending: "Uzklikšķini apbūves laukuma pretējo stūri." }; }
            const a_ = P.p0; if (a_[0] === q[0] || a_[1] === q[1]) { P.p0 = null; return { miss: "Taisnstūris nav izveidots." }; }
            return fin([a_, [q[0], a_[1]], q, [a_[0], q[1]]]);
          }
          P.pts = P.pts || []; const pts = P.pts, q = zonePt(p, pts);
          if (pts.length > 2 && Math.hypot(q[0] - pts[0][0], q[1] - pts[0][1]) < 300) return fin(pts.slice());
          if (pts.length && Math.hypot(q[0] - pts[pts.length - 1][0], q[1] - pts[pts.length - 1][1]) < 50) return { pending: "Uzklikšķini nākamo stūri." };
          pts.push(q); return { pending: pts.length < 3 ? "Turpini likt apbūves kontūras stūrus." : "Turpini vai uzklikšķini pirmajā punktā, lai noslēgtu kontūru." };
        }
        if (P.t === "hpoly") {   // mājas kontūra no ārsienām: klikšķi stūros, klikšķis pirmajā punktā noslēdz
          P.pts = P.pts || []; const pts = P.pts, q = zonePt(p, pts);
          if (pts.length > 2 && Math.hypot(q[0] - pts[0][0], q[1] - pts[0][1]) < 300) return polyFinish(N, "main");
          if (pts.length && Math.hypot(q[0] - pts[pts.length - 1][0], q[1] - pts[pts.length - 1][1]) < 50) return { pending: "Uzklikšķini nākamo stūri." };
          pts.push(q); return { pending: pts.length < 3 ? "Turpini likt ārsienu stūrus." : "Turpini vai uzklikšķini pirmajā punktā, lai noslēgtu māju." };
        }
        if (P.t === "zone" && P.fill && bl.lv !== "loft") return zoneFill(N, p, P.fill === "all", bl);
        if (P.t === "zone") {   // [TRE] jauna zona (1. stāvā vai mansarda panelis): divi klikšķi vai polilīnija; vieta tiek nogriezta no esošajām telpām
          if (P.lv && bl.lv !== P.lv) return { miss: P.lv === "loft" ? "Mansarda paneli zīmē mansarda plānā." : "Zonas var likt 1. stāva plānā." };
          const zl = bl.lv === "loft" ? "loft" : "main";
          const sx = v => snapWallPt(zl, "x", v, 200), sy = v => snapWallPt(zl, "y", v, 200);
          if (P.poly) {   // zona pa kontūru: taisnleņķa polilīnija, klikšķis pirmajā punktā noslēdz
            P.pts = P.pts || []; const pts = P.pts, q = zonePt(p, pts, zl);
            if (pts.length > 2 && Math.hypot(q[0] - pts[0][0], q[1] - pts[0][1]) < 300) return polyFinish(N, zl);
            if (pts.length && Math.hypot(q[0] - pts[pts.length - 1][0], q[1] - pts[pts.length - 1][1]) < 50) return { pending: "Uzklikšķini nākamo stūri." };
            pts.push(q); return { pending: pts.length < 3 ? "Turpini likt stūrus." : "Turpini vai uzklikšķini pirmajā punktā, lai noslēgtu zonu." };
          }
          if (!P.p0) { P.p0 = [sx(p[0]), sy(p[1])]; P.lv = zl; return { pending: zl === "loft" ? "Uzklikšķini mansarda paneļa pretējo stūri." : "Uzklikšķini zonas pretējo stūri." }; }
          const x0 = Math.min(P.p0[0], sx(p[0])), x1 = Math.max(P.p0[0], sx(p[0])), y0 = Math.min(P.p0[1], sy(p[1])), y1 = Math.max(P.p0[1], sy(p[1]));
          if (x1 - x0 < 500 || y1 - y0 < 500) { P.p0 = null; return { miss: "Zona par mazu (vismaz 500 × 500 mm)." }; }
          return zoneAdd(N, [[x0, y0, x1 - x0, y1 - y0]], P.redo, zl);
        }
        if (P.t === "furn") {
          const e = clone(P.entry);
          if (P.center) { e[1] = r10(p[0]); e[2] = r10(p[1]); } else { e[1] = r10(p[0] - P.w / 2); e[2] = r10(p[1] - P.h / 2); }
          const L = lv(bl.lv, N); L.furniture = L.furniture || []; L.furniture.push(e);
          return { N, sel: { k: "furn", i: L.furniture.length - 1, lv: bl.lv }, fit: true };
        }
        const w = wallAt(bl.lv, p); if (!w) return { miss: "Uzklikšķini uz sienas." };
        if (P.t === "door") {
          const ext = !!w.ext, wd = ext ? 1000 : 800, X = w.axis === "x", L = lv(bl.lv, N);
          const along = r10((X ? p[1] : p[0]) - wd / 2), d = { o: X ? "v" : "h", hinge: "s", side: ext ? (sideOfWall(w) === "south" || sideOfWall(w) === "east" ? 1 : -1) : -1, w: wd, th: +(w.hi - w.lo).toFixed(1) };
          if (X) { d.x = w.lo; d.y = along; } else { d.y = w.lo; d.x = along; }
          if (ext && sideOfWall(w) === "south") d.entry = true;
          L.doors = L.doors || []; L.doors.push(d);
          return { N, sel: { k: "door", i: L.doors.length - 1, lv: bl.lv } };
        }
        if (!w.ext) return { miss: "Logu var ielikt tikai ārsienā." };
        const side = sideOfWall(w), a = w.axis === "x" ? p[1] : p[0];
        if (bl.lv === "loft") {
          const len = 1000, oAx = w.axis === "x" ? "v" : "h", rad = Math.min(120, pxmm(bl.lv, 10, 120)), tg = [];
          (M.windows || []).forEach(wn => { if (wn.o !== oAx || wSide(M, wn) !== side) return; const w0 = oAx === "h" ? wn.x : wn.y; tg.push(w0, w0 + wn.len, w0 + wn.len / 2); });
          let a0 = a - len / 2, best = null;
          [a0, a0 + len, a0 + len / 2].forEach(v => tg.forEach(t => { const df = t - v; if (Math.abs(df) <= rad && (!best || Math.abs(df) < Math.abs(best.df))) best = { df, t }; }));
          if (best) a0 += best.df;
          if (gwEnd(N, side) || side === "east" || side === "west") return { N, sel: newGableWin(N, side, a0 + len / 2, null, P.t === "gwin") };
          if (P.t === "gwin") return { miss: "Slīpo logu var ielikt tikai gala sienā." };
          const at = Math.max(T, Math.min(N.W - T - len, r10(a0))), z0 = GWB || 2500;
          N.loft = N.loft || {}; N.loft.windows = N.loft.windows || [];
          N.loft.windows.push({ len, sill: z0, head: z0 + 550, kind: "hopper", o: "h", side, x: at, y: side === "north" ? 0 : N.D - T });
          return { N, sel: { k: "win", i: N.loft.windows.length - 1, lv: "loft" } };
        }
        if (P.t === "gwin") return { miss: "Slīpo logu ieliec gala fasādē virs dzegas." };
        return { N, sel: newWin(N, side, a, null) };
      } else {
        const s = bl.side, sp = span(s);
        const rl = P.t === "dim" && P.f2 ? 3500 : 200;
        if (p[0] < -rl || p[0] > sp + rl || p[1] > (P.f2 && P.t === "dim" ? 3500 : 300) || p[1] < -(eave + sp)) continue;
        if (P.t === "dim") return fdimClick(bl, p, cx, cy);
        if (P.t === "decor") {   // [TRE] fasādes elements: taisnstūris (2 klikšķi) vai polilīnija (klikšķis pirmajā punktā noslēdz)
          if (P.side && P.side !== s) return { miss: "Visi elementa punkti jāliek vienā fasādē." };
          P.side = s; P.pts = P.pts || [];
          const sn = decSn(s, p[0], -p[1], decRad(bl)), a = Math.round(mapU(s, sn.u)), z = Math.max(0, sn.z);
          const pts = P.pts, mkEl = pp => { const D = N.decor = N.decor || []; D.push({ side: s, pts: pp, th: 20, tex: "clad", rot: 0 }); return { N, sel: { k: "decor", i: D.length - 1, lv: "main" } }; };
          if (P.rect) {
            if (!pts.length) { pts.push([a, z]); return { pending: "Uzklikšķini pretējo stūri." }; }
            const q = pts[0]; if (Math.abs(a - q[0]) < 50 || Math.abs(z - q[1]) < 50) return { miss: "Elements par mazu. Uzklikšķini tālāk." };
            return mkEl([[q[0], q[1]], [a, q[1]], [a, z], [q[0], z]]);
          }
          if (pts.length > 2 && Math.hypot(a - pts[0][0], z - pts[0][1]) < 250) return mkEl(pts.slice());
          pts.push([a, z]); return { pending: pts.length < 3 ? "Turpini likt punktus." : "Turpini vai uzklikšķini pirmajā punktā, lai noslēgtu." };
        }
        if (P.t !== "win" && P.t !== "gwin") return { miss: "Mēbeles un durvis ieliec plānā." };
        const a = mapU(s, p[0]), z = -p[1], gable = s === "east" || s === "west" || (P.t === "gwin" && gwEnd(M, s));
        if (gable && (z > eave - 150 || P.t === "gwin")) return { N, sel: newGableWin(N, s, a, Math.max(z, eave - 400), P.t === "gwin") };
        return { N, sel: newWin(N, s, a, z) };
      }
    }
    return { miss: "Uzklikšķini plānā vai fasādē." };
  }

  // view (zoom) is kept between rebuilds
  let vt = 0;
  window.MMZ_CANCEL = () => { if (drag && drag.tbl && drag.g && drag.t0) drag.g.setAttribute("transform", `translate(${drag.t0.tx} ${drag.t0.ty})` + (drag.t0.k !== 1 ? ` scale(${drag.t0.k})` : "")); drag = null; document.body.style.cursor = ""; clearVpAlign(); document.querySelectorAll("g.mm-ov .gh").forEach(x => x.remove()); drawSel(); };   // otrs pirksts: atceļ vilkšanu, sāk tuvināšanu
  window.MMZ_ON = () => { if (!drag) drawSel(); clearTimeout(vt); vt = setTimeout(() => window.MMZ && post({ t: "view", view: window.MMZ.get() }), 120); };

  // ---- vizualizāciju lapas: bilžu atlase, bīdīšana, izmērs (stūri), pagriešana, ielīmēšana un ievilkšana ----
  const vKey = () => (window.MODEL_SHEET ? "vizl" : "ar_vizl");
  const vList = () => (M.projekts && M.projekts[vKey()]) || [];
  const vSvg = si => document.querySelector(`svg.a3.vizl[data-vs="${si}"]`);
  const vQ = (si, i) => ((vList()[si] || {}).im || [])[i];
  const vImgFiles = dt => [...((dt && dt.files) || [])].filter(f => /^image\//.test(f.type));
  const vPt = (sv, e) => { const r = sv.getBoundingClientRect(), vb = sv.viewBox.baseVal; return [(e.clientX - r.left) / r.width * vb.width, (e.clientY - r.top) / r.height * vb.height]; };
  function vApply(si, i) {   // tiešraides priekšskatījums vilkšanas laikā
    const sv = vSvg(si), q = vQ(si, i), g = sv && sv.querySelector(`g.vimg[data-i="${i}"]`); if (!g || !q) return;
    g.setAttribute("transform", `rotate(${q.r || 0} ${q.x + q.w / 2} ${q.y + q.h / 2})`);
    const im = g.querySelector("image"); ["x", "y", "width", "height"].forEach(a => im.setAttribute(a, { x: q.x, y: q.y, width: q.w, height: q.h }[a]));
  }
  function drawV() {
    document.querySelectorAll("svg.a3.vizl g.vov").forEach(o => o.remove());
    vList().forEach((S, si) => {
      const sv = vSvg(si); if (!sv) return;
      const vb = sv.viewBox.baseVal, u = vb.width / (sv.getBoundingClientRect().width || vb.width), o = mk(sv, "g", { class: "mm-ov vov" });   // u = lapas mm uz 1 ekrāna pikseli
      if (!(S.im || []).length) {
        mk(o, "rect", { x: 28, y: 30, width: vb.width - 46, height: vb.height - 50, fill: "rgba(34,102,216,.04)", stroke: ACC, "stroke-width": 1.2 * u, "stroke-dasharray": `${6 * u} ${5 * u}`, "pointer-events": "none" });
        const t = mk(o, "text", { x: 20 + (vb.width - 30) / 2, y: vb.height / 2, "text-anchor": "middle", "font-size": 4.2, fill: ACC, "pointer-events": "none" }); t.textContent = "Ielīmē bildi (Ctrl+V) vai ievelc to šeit";
      }
      if (!sel || sel.k !== "vimg" || sel.s !== si) return;
      const q = vQ(si, sel.i); if (!q) return;
      const g = mk(o, "g", { transform: `rotate(${q.r || 0} ${q.x + q.w / 2} ${q.y + q.h / 2})` });
      mk(g, "rect", { x: q.x, y: q.y, width: q.w, height: q.h, fill: "none", stroke: ACC, "stroke-width": 1.4 * u, "pointer-events": "none" });
      const hs = 9 * u;
      [["nw", q.x, q.y], ["ne", q.x + q.w, q.y], ["se", q.x + q.w, q.y + q.h], ["sw", q.x, q.y + q.h]].forEach(([n, cx, cy]) => mk(g, "rect", { x: cx - hs / 2, y: cy - hs / 2, width: hs, height: hs, fill: "#fff", stroke: ACC, "stroke-width": 1.4 * u, "data-vh": n, style: `cursor:${n === "nw" || n === "se" ? "nwse" : "nesw"}-resize`, "pointer-events": "all" }));
      mk(g, "line", { x1: q.x + q.w / 2, y1: q.y, x2: q.x + q.w / 2, y2: q.y - 22 * u, stroke: ACC, "stroke-width": 1.2 * u, "pointer-events": "none" });
      mk(g, "circle", { cx: q.x + q.w / 2, cy: q.y - 22 * u, r: 6 * u, fill: "#fff", stroke: ACC, "stroke-width": 1.4 * u, "data-vh": "rot", style: "cursor:grab", "pointer-events": "all" });
      const tx = mk(g, "text", { x: q.x, y: q.y + q.h + 15 * u, "font-size": 11 * u, fill: ACC, "pointer-events": "none" }); tx.textContent = `${Math.round(q.w)} × ${Math.round(q.h)} mm` + (q.r ? ` · ${Math.round(q.r)}°` : "");
    });
  }
  { const ds0 = drawSel; drawSel = function () { ds0(); drawV(); }; }
  let vd = null;
  { const prev = window.MMZ_HOOK;
    window.MMZ_HOOK = e => {
      const sv = e.target && e.target.closest && e.target.closest("svg.a3.vizl");
      if (!sv || place || e.button !== 0) return prev(e);
      const si = +sv.dataset.vs, hd = e.target.closest("[data-vh]"), gi = e.target.closest("g.vimg");
      if (!hd && !gi) return prev(e);   // tukša lapas vieta: atlase tiek noņemta, lapa bīdās
      const i = hd ? (sel && sel.k === "vimg" ? sel.i : -1) : +gi.dataset.i, q = vQ(si, i); if (!q) return prev(e);
      sel = { k: "vimg", s: si, i, lv: "main" }; post({ t: "sel", sel }); drawSel();
      const r = sv.getBoundingClientRect(), vb = sv.viewBox.baseVal;
      vd = { mode: hd ? (hd.dataset.vh === "rot" ? "rot" : "size") : "move", hd: hd && hd.dataset.vh, si, i, q0: clone(q), x0: e.clientX, y0: e.clientY, k: vb.width / r.width, W: vb.width, H: vb.height, sv, moved: false };
      document.body.style.cursor = vd.mode === "move" ? "move" : vd.mode === "rot" ? "grabbing" : "nwse-resize"; return true;
    };
  }
  addEventListener("pointermove", e => {
    if (!vd) return;
    const d = vd, q = vQ(d.si, d.i), q0 = d.q0; if (!q) return;
    if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 3) d.moved = true;
    if (!d.moved) return;
    if (d.mode === "move") {
      let x = q0.x + (e.clientX - d.x0) * d.k, y = q0.y + (e.clientY - d.y0) * d.k;
      if (!e.altKey && !q0.r) {   // pielīp lapas rāmim un vidum (Alt izslēdz)
        const sn = (v, w, a, b) => { const c = [[a, 0], [b - w, 0], [(a + b) / 2 - w / 2, 0]].map(t => t[0]); let best = v, bd = 3; c.forEach(t => { if (Math.abs(t - v) < bd) { bd = Math.abs(t - v); best = t; } }); return best; };
        x = sn(x, q0.w, 20, d.W - 10); y = sn(y, q0.h, 10, d.H - 10);
      }
      q.x = x; q.y = y;
    } else if (d.mode === "rot") {
      const p = vPt(d.sv, e), c = [q0.x + q0.w / 2, q0.y + q0.h / 2];
      let a = Math.atan2(p[1] - c[1], p[0] - c[0]) * 180 / Math.PI + 90;
      a = e.shiftKey ? Math.round(a / 15) * 15 : Math.round(a);
      a = ((a % 360) + 360) % 360; [0, 90, 180, 270, 360].forEach(t => { if (!e.shiftKey && Math.abs(a - t) < 3) a = t % 360; });
      q.r = a;
    } else {
      const th = (q0.r || 0) * Math.PI / 180, cs = Math.cos(th), sn = Math.sin(th), c = [q0.x + q0.w / 2, q0.y + q0.h / 2], p = vPt(d.sv, e);
      const sx = /e/.test(d.hd) ? 1 : -1, sy = /s/.test(d.hd) ? 1 : -1, ox = -sx * q0.w / 2, oy = -sy * q0.h / 2;
      const vx = (p[0] - c[0]) * cs + (p[1] - c[1]) * sn, vy = -(p[0] - c[0]) * sn + (p[1] - c[1]) * cs;
      const dx = sx * q0.w, dy = sy * q0.h, s = Math.max(10 / q0.w, ((vx - ox) * dx + (vy - oy) * dy) / (dx * dx + dy * dy));
      const w = q0.w * s, h = q0.h * s, lx = ox + sx * w / 2, ly = oy + sy * h / 2;
      q.w = w; q.h = h; q.x = c[0] + lx * cs - ly * sn - w / 2; q.y = c[1] + lx * sn + ly * cs - h / 2;
    }
    vApply(d.si, d.i); drawV();
  });
  addEventListener("pointerup", () => {
    if (!vd) return;
    const d = vd; vd = null; document.body.style.cursor = "";
    if (!d.moved) return;
    const q = vQ(d.si, d.i); ["x", "y", "w", "h"].forEach(k => { q[k] = Math.round(q[k] * 10) / 10; });
    post({ t: "edit", model: clone(M), sel });
  });
  addEventListener("keydown", e => {
    if (e.key === "Escape" && vd) { Object.assign(vQ(vd.si, vd.i), vd.q0); vApply(vd.si, vd.i); vd = null; document.body.style.cursor = ""; drawV(); return; }
    if (!sel || sel.k !== "vimg" || vd || !/^Arrow(Left|Right|Up|Down)$/.test(e.key) || e.ctrlKey || e.metaKey) return;
    const q = vQ(sel.s, sel.i); if (!q) return;
    e.preventDefault(); const N = clone(M), n = N.projekts[vKey()][sel.s].im[sel.i], st = e.shiftKey ? 10 : 1;
    n.x += { ArrowLeft: -st, ArrowRight: st }[e.key] || 0; n.y += { ArrowUp: -st, ArrowDown: st }[e.key] || 0;
    post({ t: "edit", model: N, sel });
  });
  addEventListener("click", e => {   // tukša vizualizāciju lapa: klikšķis centrā atver failu izvēli (var arī ielīmēt Ctrl+V vai ievilkt)
    const pa = e.target.closest && e.target.closest("[data-vadd]"); if (!pa || place) return;
    const inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*"; inp.multiple = true;
    inp.onchange = () => { const fs = vImgFiles(inp); if (fs.length) post({ t: "vizFile", files: fs, s: +pa.dataset.vadd }); };
    inp.click();
  });
  addEventListener("paste", e => { const fs = vImgFiles(e.clipboardData); if (!fs.length) return; e.preventDefault(); post({ t: "vizFile", files: fs, s: sel && sel.k === "vimg" ? sel.s : null }); });
  addEventListener("dragover", e => { if (e.dataTransfer && [...e.dataTransfer.types].includes("Files")) e.preventDefault(); });
  addEventListener("drop", e => {
    const fs = vImgFiles(e.dataTransfer); if (!fs.length) return; e.preventDefault();
    const sv = e.target.closest && e.target.closest("svg.a3.vizl");
    post({ t: "vizFile", files: fs, s: sv ? +sv.dataset.vs : null, at: sv ? vPt(sv, e) : null });
  });
  drawV();

  function readMmWarn() {
    const sv = document.querySelector("svg.a3");
    if (!sv) return null;
    const old = sv.querySelector("#mm-warn-ov");
    if (old) old.remove();
    let w = null;
    try { if (sv.dataset && sv.dataset.mmWarn) w = JSON.parse(sv.dataset.mmWarn); } catch (_) { w = null; }
    if (!w || !Array.isArray(w.issues) || !w.issues.length) return w;
    if (!document.getElementById("mm-warn-print-css")) {
      const st = document.createElement("style");
      st.id = "mm-warn-print-css";
      st.textContent = "@media print { #mm-warn-ov { display: none !important; } }";
      document.head.appendChild(st);
    }
    const vb = sv.viewBox && sv.viewBox.baseVal && sv.viewBox.baseVal.width ? sv.viewBox.baseVal : { width: 297, height: 210 };
    const ov = mk(sv, "g", { id: "mm-warn-ov", class: "mm-ov", "data-screen-only": "1", style: "pointer-events:none" });
    const seen = new Set();
    w.issues.forEach(it => {
      const b = it && it.box;
      if (!Array.isArray(b) || b.length !== 4 || b.some(v => typeof v !== "number" || !isFinite(v))) return;
      const bk = b.map(v => +v.toFixed(2)).join(",");
      if (seen.has(bk)) return;
      seen.add(bk);
      const rw = Math.max(2, b[2] - b[0]), rh = Math.max(2, b[3] - b[1]);
      mk(ov, "rect", { x: b[0], y: b[1], width: rw, height: rh, fill: "rgba(211,47,47,0.06)", stroke: "#d32f2f", "stroke-width": 0.45, "stroke-dasharray": "2 1.2" });
      const txt = it.overMm > 0 ? "+" + it.overMm + " mm" : "pārklājas";
      const bw = Math.max(12, txt.length * 1.35 + 2.4), bh = 3.6;
      const bx = Math.max(2, Math.min(vb.width - 24, b[0] + rw - bw));
      const by = Math.max(2, b[1] - bh - 0.5);
      mk(ov, "rect", { x: bx, y: by, width: bw, height: bh, rx: 0.7, fill: "#d32f2f" });
      const tx = mk(ov, "text", { x: bx + bw / 2, y: by + bh / 2, fill: "#fff", "font-size": 2.3, "font-family": "system-ui,sans-serif", "font-weight": 700, "text-anchor": "middle", "dominant-baseline": "central" });
      tx.textContent = txt;
    });
    return w;
  }

  function clearVpAlign() {
    document.querySelectorAll("#mm-vp-align").forEach(e => e.remove());
  }

  function sheetInnerBounds(sv) {
    const vb = sv && sv.viewBox && sv.viewBox.baseVal && sv.viewBox.baseVal.width ? sv.viewBox.baseVal : { width: 297, height: 420 };
    const attr = sv && sv.getAttribute("data-tbounds");
    if (attr) {
      const p = attr.split(",").map(Number);
      if (p.length === 4 && p.every(isFinite)) return { l: p[0], t: p[1], r: p[2], b: p[3], vb };
    }
    let l = 21, t = 11, r = vb.width - 11, b = vb.height - 11;
    if (sv) {
      const ts = sv.querySelector('[data-block="title-strip"]'), tsX = ts && +ts.getAttribute("x1");
      if (tsX > 100) r = Math.min(r, tsX - 1.5);
      const te = sv.querySelector(':scope > g[data-block="title"]');
      if (te) {
        try {
          const bx = te.getBBox();
          if (bx && bx.width > 0 && bx.height > 0) {
            if (bx.x > vb.width * 0.55 && bx.height > vb.height * 0.5) r = Math.min(r, bx.x - 1.5);
            else if (bx.y > vb.height * 0.4 && bx.width > vb.width * 0.5) b = Math.min(b, bx.y - 1.5);
          }
        } catch (_) {}
      }
    }
    return { l, t, r, b, vb };
  }

  function tblBox(g) {
    const tm = /translate\(([-\d.e]+)[ ,]+([-\d.e]+)\)/.exec(g.getAttribute("transform") || "");
    const x = tm ? +tm[1] : 0, y = tm ? +tm[2] : 0;
    let w = +g.getAttribute("data-tw"), h = +g.getAttribute("data-th");
    if (!(w > 0 && h > 0)) {
      try { const bb = g.getBBox(); w = bb.width; h = bb.height; } catch (_) { w = 0; h = 0; }
    }
    return { x, y, w, h };
  }

  function tblAlign(sv, me, tx0, ty0, tw, th, rawDx, rawDy, shiftKey, altKey) {
    clearVpAlign();
    const B = sheetInnerBounds(sv), vb = B.vb;
    const minX = B.l, maxX = Math.max(B.l, B.r - tw);
    const minY = B.t, maxY = Math.max(B.t, B.b - th);
    const clX = v => Math.max(minX, Math.min(maxX, v));
    const clY = v => Math.max(minY, Math.min(maxY, v));
    let dx = rawDx, dy = rawDy, lock = null;
    if (shiftKey) {
      if (Math.abs(rawDx) >= Math.abs(rawDy)) { dy = 0; lock = "x"; }
      else { dx = 0; lock = "y"; }
    }
    const rawX = tx0 + dx, rawY = ty0 + dy;
    let curX = clX(rawX), curY = clY(rawY);
    const peers = [];
    sv.querySelectorAll("g[data-tbl]").forEach(g => {
      if (g === me) return;
      const bx = tblBox(g);
      if (bx.w > 0 && bx.h > 0) peers.push({ g, x: bx.x, y: bx.y, w: bx.w, h: bx.h, kind: "tbl" });
    });
    sv.querySelectorAll(':scope > g[data-block="materials"], :scope > g[data-block="viz-sheet"]').forEach(g => {
      const k = g.getAttribute("data-block");
      const tm = /translate\(([-\d.e]+)[ ,]+([-\d.e]+)\)/.exec(g.getAttribute("transform") || "");
      const gx = tm ? +tm[1] : 0, gy = tm ? +tm[2] : 0;
      if (k === "viz-sheet") {
        const vx = +g.getAttribute("data-vx"), vy = +g.getAttribute("data-vy"), vw = +g.getAttribute("data-vw"), vh = +g.getAttribute("data-vh");
        if (vw > 0 && vh > 0) peers.push({ g, x: gx + vx, y: gy + vy, w: vw, h: vh, kind: "blk" });
      } else {
        try { const bb = g.getBBox(); if (bb.width > 0 && bb.height > 0) peers.push({ g, x: gx + bb.x, y: gy + bb.y, w: bb.width, h: bb.height, kind: "blk" }); } catch (_) {}
      }
    });
    const SNAP_MM = 2.8, GAP_MM = 4;
    let snapX = null, snapY = null;
    if (!altKey && lock !== "y") {
      let best = null;
      const tryX = (tx, lineX, mode, p, prio) => {
        if (tx < minX - 0.01 || tx > maxX + 0.01) return;
        const dd = Math.abs(rawX - tx);
        if (dd > SNAP_MM) return;
        const score = dd + prio * 0.4;
        if (!best || score < best.score) best = { tx: clX(tx), lineX, mode, p, score };
      };
      peers.forEach(p => {
        const baseP = p.kind === "tbl" ? 0 : 2;
        tryX(p.x, p.x, "colL", p, baseP);
        tryX(p.x + p.w - tw, p.x + p.w, "colR", p, baseP + 0.05);
        tryX(p.x + (p.w - tw) / 2, p.x + p.w / 2, "colC", p, baseP + 0.3);
        if (p.kind === "tbl" && Math.min(curY + th, p.y + p.h) - Math.max(curY, p.y) > -12) {
          tryX(p.x + p.w + GAP_MM, p.x + p.w + GAP_MM, "gapR", p, 0.2);
          tryX(p.x - GAP_MM - tw, p.x - GAP_MM, "gapL", p, 0.2);
        }
      });
      if (best) { curX = +best.tx.toFixed(2); snapX = best; }
    }
    if (!altKey && lock !== "x") {
      let best = null;
      const tryY = (ty, lineY, mode, p, prio) => {
        if (ty < minY - 0.01 || ty > maxY + 0.01) return;
        const dd = Math.abs(rawY - ty);
        if (dd > SNAP_MM) return;
        const score = dd + prio * 0.4;
        if (!best || score < best.score) best = { ty: clY(ty), lineY, mode, p, score };
      };
      peers.forEach(p => {
        const baseP = p.kind === "tbl" ? 0 : 2;
        tryY(p.y, p.y, "rowT", p, baseP);
        tryY(p.y + p.h - th, p.y + p.h, "rowB", p, baseP + 0.05);
        if (p.kind === "tbl" && Math.min(curX + tw, p.x + p.w) - Math.max(curX, p.x) > -12) {
          tryY(p.y + p.h + GAP_MM, p.y + p.h + GAP_MM, "gapB", p, 0.15);
          tryY(p.y - GAP_MM - th, p.y - GAP_MM, "gapT", p, 0.15);
        }
      });
      if (best) { curY = +best.ty.toFixed(2); snapY = best; }
    }
    curX = +clX(curX).toFixed(2);
    curY = +clY(curY).toFixed(2);
    dx = +(curX - tx0).toFixed(2);
    dy = +(curY - ty0).toFixed(2);
    const tblPeers = peers.filter(p => p.kind === "tbl");
    const colP = (snapX && /^col/.test(snapX.mode)) ? snapX.p : tblPeers.find(p => Math.abs(curX - p.x) <= 0.4 || Math.abs((curX + tw) - (p.x + p.w)) <= 0.4);
    const rowP = (snapY && /^row/.test(snapY.mode)) ? snapY.p : tblPeers.find(p => Math.abs(curY - p.y) <= 0.4 || Math.abs((curY + th) - (p.y + p.h)) <= 0.4);
    const hitL = !snapX && rawX < minX - 0.25, hitR = !snapX && rawX > maxX + 0.25;
    const hitT = !snapY && rawY < minY - 0.25, hitB = !snapY && rawY > maxY + 0.25;
    const clamped = hitL || hitR || hitT || hitB;
    if (colP || rowP || snapX || snapY || lock || clamped) {
      const ov = mk(sv, "g", { id: "mm-vp-align", class: "mm-ov", "data-screen-only": "1", style: "pointer-events:none" });
      if (colP) {
        const yMin = Math.max(B.t, Math.min(curY, colP.y) - 6), yMax = Math.min(B.b, Math.max(curY + th, colP.y + colP.h) + 6);
        const xs = [];
        if (Math.abs(curX - colP.x) <= 0.4) xs.push(curX);
        if (Math.abs((curX + tw) - (colP.x + colP.w)) <= 0.4) xs.push(curX + tw);
        if (!xs.length && snapX) xs.push(snapX.lineX);
        xs.forEach(x => {
          mk(ov, "line", { x1: x, y1: yMin, x2: x, y2: yMax, stroke: "#2266d8", "stroke-width": 0.38, "stroke-dasharray": "2.4 1.6" });
          mk(ov, "circle", { cx: x, cy: curY, r: 1.05, fill: "#2266d8" });
        });
      }
      if (rowP) {
        const xMin = Math.max(B.l, Math.min(curX, rowP.x) - 6), xMax = Math.min(B.r, Math.max(curX + tw, rowP.x + rowP.w) + 6);
        const ys = [];
        if (Math.abs(curY - rowP.y) <= 0.4) ys.push(curY);
        if (Math.abs((curY + th) - (rowP.y + rowP.h)) <= 0.4) ys.push(curY + th);
        if (!ys.length && snapY) ys.push(snapY.lineY);
        ys.forEach(y => {
          mk(ov, "line", { x1: xMin, y1: y, x2: xMax, y2: y, stroke: "#2266d8", "stroke-width": 0.35, "stroke-dasharray": "2.4 1.6" });
        });
      }
      if (snapY && (snapY.mode === "gapB" || snapY.mode === "gapT")) {
        const p = snapY.p, yA = snapY.mode === "gapB" ? p.y + p.h : curY + th, yB = snapY.mode === "gapB" ? curY : p.y;
        const x0 = Math.max(curX, p.x), x1 = Math.min(curX + tw, p.x + p.w), mx = x1 > x0 ? (x0 + x1) / 2 : curX + tw / 2;
        mk(ov, "line", { x1: mx, y1: yA, x2: mx, y2: yB, stroke: "#2266d8", "stroke-width": 0.45 });
        mk(ov, "line", { x1: Math.max(B.l, Math.min(curX, p.x) - 3), y1: snapY.lineY, x2: Math.min(B.r, Math.max(curX + tw, p.x + p.w) + 3), y2: snapY.lineY, stroke: "#2266d8", "stroke-width": 0.3, "stroke-dasharray": "1.6 1.4" });
      }
      if (snapX && (snapX.mode === "gapR" || snapX.mode === "gapL")) {
        const p = snapX.p, xA = snapX.mode === "gapR" ? p.x + p.w : curX + tw, xB = snapX.mode === "gapR" ? curX : p.x;
        const y0 = Math.max(curY, p.y), y1 = Math.min(curY + th, p.y + p.h), my = y1 > y0 ? (y0 + y1) / 2 : curY + th / 2;
        mk(ov, "line", { x1: xA, y1: my, x2: xB, y2: my, stroke: "#2266d8", "stroke-width": 0.45 });
        mk(ov, "line", { x1: snapX.lineX, y1: Math.max(B.t, Math.min(curY, p.y) - 3), x2: snapX.lineX, y2: Math.min(B.b, Math.max(curY + th, p.y + p.h) + 3), stroke: "#2266d8", "stroke-width": 0.3, "stroke-dasharray": "1.6 1.4" });
      }
      if (hitL) mk(ov, "line", { x1: B.l, y1: Math.max(B.t, curY - 4), x2: B.l, y2: Math.min(B.b, curY + th + 4), stroke: "#2266d8", "stroke-width": 0.45 });
      if (hitR) mk(ov, "line", { x1: B.r, y1: Math.max(B.t, curY - 4), x2: B.r, y2: Math.min(B.b, curY + th + 4), stroke: "#2266d8", "stroke-width": 0.45 });
      if (hitT) mk(ov, "line", { x1: Math.max(B.l, curX - 4), y1: B.t, x2: Math.min(B.r, curX + tw + 4), y2: B.t, stroke: "#2266d8", "stroke-width": 0.45 });
      if (hitB) mk(ov, "line", { x1: Math.max(B.l, curX - 4), y1: B.b, x2: Math.min(B.r, curX + tw + 4), y2: B.b, stroke: "#2266d8", "stroke-width": 0.45 });
      const parts = [];
      if (colP) parts.push("Vienā kolonnā");
      if (rowP) parts.push("Vienā rindā");
      if ((snapY && /^gap/.test(snapY.mode)) || (snapX && /^gap/.test(snapX.mode))) parts.push("4 mm atstarpe");
      if (lock === "x") parts.push("Pa X asi (Shift)");
      if (lock === "y") parts.push("Pa Y asi (Shift)");
      if (!parts.length && clamped) {
        const hitTitle = (hitR && B.r < vb.width - 15) || (hitB && B.b < vb.height - 15);
        parts.push(hitTitle ? "Rakstlaukuma robeža" : "Lapas robeža");
      }
      if (parts.length) {
        const txt = parts.join(" · ");
        const bw = Math.max(22, txt.length * 1.32 + 4), bh = 4.4;
        const bx = Math.max(B.l + 1, Math.min(B.r - bw - 1, curX + (tw - bw) / 2));
        const by = curY - bh - 1.8 >= B.t + 1 ? curY - bh - 1.8 : Math.min(B.b - bh - 1, curY + th + 1.8);
        mk(ov, "rect", { x: bx, y: by, width: bw, height: bh, rx: 1, fill: "#2266d8" });
        const te = mk(ov, "text", { x: bx + bw / 2, y: by + bh / 2, fill: "#fff", "font-size": 2.3, "font-family": "system-ui,sans-serif", "font-weight": 700, "text-anchor": "middle", "dominant-baseline": "central" });
        te.textContent = txt;
      }
    }
    return { dx, dy, snappedX: !!snapX, snappedY: !!snapY, lock };
  }

  function vpAlign(sv, myKey, tx0, ty0, myK, rawDx, rawDy, shiftKey, altKey) {
    clearVpAlign();
    let dx = rawDx, dy = rawDy, lock = null;
    if (shiftKey) {
      if (Math.abs(rawDx) >= Math.abs(rawDy)) { dy = 0; lock = "x"; }
      else { dx = 0; lock = "y"; }
    }
    const spanOf = k => (k === "elev-west" || k === "elev-east") ? M.D : M.W;
    const rowPartner = { "elev-south": "elev-west", "elev-west": "elev-south", "elev-north": "elev-east", "elev-east": "elev-north" };
    const mySpan = spanOf(myKey);
    const peers = [];
    sv.querySelectorAll(':scope > g[data-block]').forEach(g => {
      const k = g.getAttribute("data-block");
      if (!k || k === myKey || !/^(plan|loft|elev-)/.test(k)) return;
      const t = tr(g);
      if (!t || !t.k) return;
      peers.push({ key: k, g, tx: t.tx, ty: t.ty, k: t.k, span: spanOf(k) });
    });
    const SNAP_MM = 2.8;
    let snappedAx = false, snappedRow = false;
    if (!altKey && lock !== "y") {
      let best = null, bd = SNAP_MM + 0.01;
      peers.forEach(p => {
        if (p.span !== mySpan || Math.abs(p.k - myK) > 1e-5) return;
        const dd = Math.abs((tx0 + dx) - p.tx);
        if (dd <= SNAP_MM && dd < bd) { bd = dd; best = p; }
      });
      if (best) { dx = +(best.tx - tx0).toFixed(2); snappedAx = true; }
    }
    if (!altKey && lock !== "x" && /^elev-/.test(myKey)) {
      const rp = peers.find(p => p.key === rowPartner[myKey]);
      if (rp && Math.abs((ty0 + dy) - rp.ty) <= SNAP_MM) { dy = +(rp.ty - ty0).toFixed(2); snappedRow = true; }
      else if (!shiftKey && Math.abs(dy) <= 1.5) dy = 0;
    }
    const curTx = tx0 + dx, curTy = ty0 + dy;
    const axMatches = peers.filter(p => p.span === mySpan && Math.abs(p.k - myK) <= 1e-5 && Math.abs(curTx - p.tx) <= 0.4);
    const rowMatch = /^elev-/.test(myKey) ? peers.find(p => p.key === rowPartner[myKey] && Math.abs(curTy - p.ty) <= 0.4) : null;
    if (axMatches.length || rowMatch || lock) {
      const vb = sv.viewBox && sv.viewBox.baseVal && sv.viewBox.baseVal.width ? sv.viewBox.baseVal : { width: 297, height: 420 };
      const ov = mk(sv, "g", { id: "mm-vp-align", class: "mm-ov", "data-screen-only": "1", style: "pointer-events:none" });
      if (axMatches.length) {
        const x1 = curTx, x2 = curTx + mySpan * myK;
        const ys = [curTy, ...axMatches.map(p => p.ty)];
        const yMin = Math.max(11, Math.min(...ys) - 36), yMax = Math.min(vb.height - 11, Math.max(...ys) + (myKey === "plan" || myKey === "loft" ? M.D * myK + 22 : 28));
        [x1, x2].forEach(x => {
          mk(ov, "line", { x1: x, y1: yMin, x2: x, y2: yMax, stroke: "#2266d8", "stroke-width": 0.38, "stroke-dasharray": "2.4 1.6" });
          mk(ov, "circle", { cx: x, cy: curTy, r: 1.05, fill: "#2266d8" });
        });
      }
      if (rowMatch) {
        const xMin = Math.max(21, Math.min(curTx, rowMatch.tx) - 18), xMax = Math.min(vb.width - 11, Math.max(curTx + mySpan * myK, rowMatch.tx + rowMatch.span * rowMatch.k) + 14);
        mk(ov, "line", { x1: xMin, y1: curTy, x2: xMax, y2: curTy, stroke: "#2266d8", "stroke-width": 0.35, "stroke-dasharray": "2.4 1.6" });
      }
      const parts = [];
      if (axMatches.length) parts.push("Būvasis vienā līnijā");
      if (rowMatch && snappedRow) parts.push("Līmenis izlīdzināts");
      if (lock === "x") parts.push("Pa X asi (Shift)");
      if (lock === "y") parts.push("Pa Y asi (Shift)");
      if (parts.length) {
        const txt = parts.join(" · ");
        const bw = Math.max(22, txt.length * 1.32 + 4), bh = 4.4;
        const bx = Math.max(22, Math.min(vb.width - bw - 12, curTx + (mySpan * myK - bw) / 2));
        const by = Math.max(12, curTy - (/^elev-/.test(myKey) ? 46 : 12));
        mk(ov, "rect", { x: bx, y: by, width: bw, height: bh, rx: 1, fill: "#2266d8" });
        const te = mk(ov, "text", { x: bx + bw / 2, y: by + bh / 2, fill: "#fff", "font-size": 2.3, "font-family": "system-ui,sans-serif", "font-weight": 700, "text-anchor": "middle", "dominant-baseline": "central" });
        te.textContent = txt;
      }
    }
    return { dx, dy, snappedAx, snappedRow, lock };
  }

  function drawVizHandles() {
    if (!window.MODEL_SHEET) return;
    const sv = document.querySelector("svg.a3");
    if (!sv) return;
    const old = sv.querySelector("#mm-viz-hd");
    if (old) old.remove();
    const vg = sv.querySelector('g[data-block="viz-sheet"]');
    if (!vg) return;
    if (!document.getElementById("mm-viz-hd-print-css")) {
      const st = document.createElement("style");
      st.id = "mm-viz-hd-print-css";
      st.textContent = "@media print { #mm-viz-hd { display: none !important; } }";
      document.head.appendChild(st);
    }
    const vx = +vg.getAttribute("data-vx"), vy = +vg.getAttribute("data-vy"), vw = +vg.getAttribute("data-vw"), vh = +vg.getAttribute("data-vh");
    if (!isFinite(vw) || vw <= 0 || !isFinite(vh) || vh <= 0) return;
    const tm = /translate\(([-\d.e]+)[ ,]+([-\d.e]+)\)/.exec(vg.getAttribute("transform") || "");
    const tx = tm ? +tm[1] : 0, ty = tm ? +tm[2] : 0;
    const g = mk(sv, "g", { id: "mm-viz-hd", class: "mm-ov", "data-screen-only": "1" });
    [["nw", tx + vx, ty + vy], ["ne", tx + vx + vw, ty + vy], ["sw", tx + vx, ty + vy + vh], ["se", tx + vx + vw, ty + vy + vh]].forEach(([id, cx, cy]) => {
      mk(g, "rect", {
        "data-viz-hd": id, x: cx - 1.7, y: cy - 1.7, width: 3.4, height: 3.4, rx: 0.5,
        fill: "#fff", stroke: ACC, "stroke-width": 0.45,
        style: `cursor:${id === "nw" || id === "se" ? "nwse-resize" : "nesw-resize"}`
      });
    });
  }

  function hitVizHandle(clientX, clientY) {
    const els = document.querySelectorAll("#mm-viz-hd [data-viz-hd]");
    for (let i = 0; i < els.length; i++) {
      const el = els[i], r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0 && clientX >= r.left - 6 && clientX <= r.right + 6 && clientY >= r.top - 6 && clientY <= r.bottom + 6) {
        return { el, hd: el.getAttribute("data-viz-hd") };
      }
    }
    return null;
  }

  addEventListener("load", () => setTimeout(() => {
    drawSel();
    let out = [];
    try { out = window.MM_RUN_CHECK ? window.MM_RUN_CHECK().out : []; } catch (err) { out = ["Pārbaudi neizdevās palaist: " + err.message]; }
    // a newly inserted piece of furniture is pushed into its room (and back-snapped to a nearby wall) once it has been drawn
    if (ED.place && sel && sel.k === "furn") {
      const bl = blocks().find(x => x.type === "plan" && x.lv === sel.lv), boxes = bl && furnBoxes(bl), b = boxes && boxes[sel.i];
      if (b) {
        const N = clone(M), ws = wallSnap(N, sel.lv, { i: sel.i, b }, { h: { p: [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2] }, boxes }, 0, 0, [sel.i]);
        if (ws) { post({ t: "replace", model: N, sel }); return; }
        let [dx, dy, rm] = fit(sel.lv, b, 0, 0); [dx, dy] = collide(sel.lv, b, dx, dy, boxes, [sel.i], rm, true);
        if (dx || dy) { shiftF(lv(sel.lv, N).furniture[sel.i], dx, dy); post({ t: "replace", model: N, sel }); return; }
      }
    }
    const mmWarn = readMmWarn();
    drawVizHandles();
    const bks = [...new Set([...document.querySelectorAll("svg.a3 g[data-block]")].map(g => g.getAttribute("data-block")).filter(Boolean))];
    post({ t: "ready", check: out, feat: JSON.parse(JSON.stringify(window.__FDF || {})), blocks: bks, warn: mmWarn, layAdvice: window.MM_LAY_ADVICE || null });
  }, 120));
})();
