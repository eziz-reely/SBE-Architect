  // ---- 3D skats + Gemini prompts: references PNG ar fotogrāfa kadru un gatavs prompts (tāds pats kā viz.py) ----
  (function () {
    const V = { open: false, inited: false, view: "SE", free: false, lens: 85, tone: null, atm: "auto", az: 45, el: 0, dist: 30000 };
    const SIDES = { south: "south", north: "north", east: "east", west: "west" };
    const SIDE_LV = { south: "Dienvidi (ieeja)", north: "Ziemeļi", east: "Austrumi", west: "Rietumi" };
    const VIEWS = [["S", "Fasāde D", 0], ["E", "Fasāde A", 90], ["N", "Fasāde Z", 180], ["W", "Fasāde R", 270],
      ["SE", "3/4 DA", 45], ["NE", "3/4 ZA", 135], ["NW", "3/4 ZR", 225], ["SW", "3/4 DR", 315]];
    const ATM = __MM_ATMOS__, KAR_SNAP = __MM_KAR3D__;
    window.MM_KAR_SNAP = KAR_SNAP;
    function syncKar() { document.querySelectorAll("#v3mode button").forEach(b => b.setAttribute("aria-pressed", String((b.dataset.k === "1") === !!V.kar))); if ($("v3kBox")) $("v3kBox").hidden = !V.kar; syncReal(); }
    const ATM_KEYS = Object.keys(ATM);
    const CAM_H = 1600, ASPECT = 1.5, fovOf = mm => 2 * Math.atan(12 / mm) * 180 / Math.PI;
    const hexOf = ral => { const r = RAL[ral]; return r ? r[1] : "#383E42"; };
    const lv0 = () => { const P = model.projekts || {}; return TONES[P.tonis] ? P.tonis : "peleks"; };
    const terr = () => model.terase && model.terase.side ? model.terase : null;

    // ---------- ģeometrija ----------
    function T3(p) { return new THREE.Vector3(p[0], p[2], p[1]); }   // plāna (x,y,z) -> three (x,z,y), y uz dienvidiem = +z
    function basis(pts, dir) {
      const n = new THREE.Vector3();
      for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; n.x += (a.y - b.y) * (a.z + b.z); n.y += (a.z - b.z) * (a.x + b.x); n.z += (a.x - b.x) * (a.y + b.y); }
      n.normalize();
      if (dir && n.dot(dir) < 0) n.negate();
      let u = new THREE.Vector3().subVectors(pts[1], pts[0]); if (u.lengthSq() < 1e-6) u.set(1, 0, 0);
      u.addScaledVector(n, -u.dot(n)).normalize();
      const v = new THREE.Vector3().crossVectors(n, u);
      return { n, u, v };
    }
    function extrude(g, mat) {
      const o = g.outer.map(T3), dir = new THREE.Vector3(g.dir[0], g.dir[2], g.dir[1]).normalize(), { n, u, v } = basis(o, dir), O = o[0];
      const to2 = p => new THREE.Vector2(p.clone().sub(O).dot(u), p.clone().sub(O).dot(v));
      const sh = new THREE.Shape(o.map(to2));
      (g.holes || []).forEach(h => sh.holes.push(new THREE.Path(h.map(T3).map(to2))));
      const geo = new THREE.ExtrudeGeometry(sh, { depth: g.d, bevelEnabled: false });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.applyMatrix4(new THREE.Matrix4().makeBasis(u, v, n).setPosition(O));
      return mesh;
    }
    // sienu gala skaldnes, kas sakrīt ar blakus sienas ārējo vai iekšējo plakni (stūros), izmet: nav pārklājošos plakņu (z-cīņas) uz frontoniem
    function trimShared(me, g, WL) {
      const geo = me.geometry, gr = geo.groups; if (!gr || gr.length < 2) return;
      me.updateMatrix(); const mx = me.matrix, P = geo.attributes.position, UV = geo.attributes.uv, N = geo.attributes.normal;
      const oth = WL.filter(q => q !== g).map(q => { const o = q.outer.map(T3), dir = new THREE.Vector3(q.dir[0], q.dir[2], q.dir[1]).normalize(), b = basis(o, dir), O = o[0]; return { q, b, O, dir, p2: o.map(p => [p.clone().sub(O).dot(b.u), p.clone().sub(O).dot(b.v)]), nn: b.n }; });
      const inside = (pt, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > pt[1]) !== (b[1] > pt[1]) && pt[0] < (b[0] - a[0]) * (pt[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
      me.userData.oth = oth;
      const keepIdx = [], A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), cen = new THREE.Vector3(), nrm = new THREE.Vector3();
      const g1 = gr[1], first = g1.start;
      for (let t = first; t < first + g1.count; t += 3) {
        A.fromBufferAttribute(P, t).applyMatrix4(mx); B.fromBufferAttribute(P, t + 1).applyMatrix4(mx); C.fromBufferAttribute(P, t + 2).applyMatrix4(mx);
        nrm.crossVectors(B.clone().sub(A), C.clone().sub(A)).normalize(); cen.copy(A).add(B).add(C).multiplyScalar(1 / 3);
        let drop = false;
        if (Math.abs(nrm.y) < .5) oth.forEach(w => {
          if (drop || Math.abs(Math.abs(nrm.dot(w.nn)) - 1) > .01) return;
          const dd = cen.clone().sub(w.O).dot(w.nn); if (Math.abs(dd) > 1 && Math.abs(dd - w.q.d * Math.sign(w.nn.dot(w.dir) || 1)) > 1 && Math.abs(dd - w.q.d) > 1 && Math.abs(dd + w.q.d) > 1) return;
          if (inside([cen.clone().sub(w.O).dot(w.b.u), cen.clone().sub(w.O).dot(w.b.v)], w.p2)) drop = true;
        });
        if (!drop) keepIdx.push(t);
      }
      const cp = (att, items) => { const out = new Float32Array(items * att.itemSize); return out; };
      const total = first + keepIdx.length * 3, mk = att => { const o = new Float32Array(total * att.itemSize); o.set(att.array.subarray(0, first * att.itemSize)); keepIdx.forEach((t, k) => o.set(att.array.subarray(t * att.itemSize, (t + 3) * att.itemSize), (first + k * 3) * att.itemSize)); return new THREE.BufferAttribute(o, att.itemSize); };
      geo.setAttribute("position", mk(P)); if (N) geo.setAttribute("normal", mk(N)); if (UV) geo.setAttribute("uv", mk(UV));
      g1.count = keepIdx.length * 3; geo.computeBoundingSphere();
    }
    // ---------- ražošanas karkass (karkass.py frame3d): statņi, gulšņi, pārsedzes, spāres kā SketchUp modelis ----------
    const KCOL = { stud: "#dcbe8f", bottom_plate: "#c29a64", top_plate: "#c29a64", king: "#d3aa76", jack: "#d3aa76", junction: "#cfa672", junction_rot: "#c6995f", header: "#b88a55", opening_plate: "#c29a64", sill: "#c29a64", cripple: "#dcbe8f", nogging: "#e0c79c", rafter: "#e8cf9e", ridge: "#b88a55", ridge_beam: "#c29a64" };
    function buildFrame(kd, lay) {
      const g = new THREE.Group(), up = new THREE.Vector3(0, 1, 0), mats = {}, edgeM = new THREE.LineBasicMaterial({ color: "#0b0d0e" });
      const mt = r => mats[r] || (mats[r] = new THREE.MeshLambertMaterial({ color: KCOL[r] || "#d8b98a", side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
      const add = me => { const l = new THREE.LineSegments(new THREE.EdgesGeometry(me.geometry, 25), edgeM); l.raycast = () => {}; me.add(l); me.castShadow = me.receiveShadow = true; g.add(me); };
      if (lay !== "r") (kd.det || []).forEach(([pi, role, poly, d]) => {
        const p = kd.paneli[pi], u3 = new THREE.Vector3(p.d[0], 0, p.d[1]), n3 = new THREE.Vector3(p.n[0], 0, p.n[1]);
        const sh = new THREE.Shape(poly.map(q => new THREE.Vector2(q[0], q[1])));
        const me = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false }), mt(role));
        me.applyMatrix4(new THREE.Matrix4().makeBasis(u3, up, n3).setPosition(T3([p.o[0], p.o[1], 0]))); add(me);
      });
      if (lay !== "w" && kd.rafs) kd.rafs.forEach(r => {   // spāre ar iezāģi un vertikāliem galiem: profils vertikālā plaknē, biezums B
        const sh = new THREE.Shape(r.poly.map(q => new THREE.Vector2(q[0], q[1])));
        const me = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: r.w || kd.B, bevelEnabled: false }), mt(r.loma || "rafter"));   // r.w: kores dēlis paneļa garumā
        me.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(r.d[0], 0, r.d[1]), up, new THREE.Vector3(r.n[0], 0, r.n[1])).setPosition(T3([r.o[0], r.o[1], 0]))); add(me);
      });
      if (lay !== "w" && !kd.rafs) (kd.spares || []).forEach(([a, b, nv]) => {
        const p0 = T3(a), p1 = T3(b), dv = p1.clone().sub(p0), L = dv.length(); if (L < 5) return; dv.normalize();
        const n = new THREE.Vector3(nv[0], nv[2], nv[1]), l = new THREE.Vector3().crossVectors(n, dv).normalize(), nn = new THREE.Vector3().crossVectors(dv, l).normalize();
        const me = new THREE.Mesh(new THREE.BoxGeometry(L, kd.DJ, kd.B), mt("rafter"));
        me.applyMatrix4(new THREE.Matrix4().makeBasis(dv, nn, l).setPosition(p0.clone().add(p1).multiplyScalar(.5).addScaledVector(nn, kd.DJ / 2))); add(me);
      });
      return g;
    }
    function planeMesh(pts3, mat, off) {
      const { n, u, v } = basis(pts3), O = pts3[0].clone().addScaledVector(n, off || 0);
      const to2 = p => new THREE.Vector2(p.clone().sub(pts3[0]).dot(u), p.clone().sub(pts3[0]).dot(v));
      const mesh = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(pts3.map(to2))), mat);
      mesh.applyMatrix4(new THREE.Matrix4().makeBasis(u, v, n).setPosition(O));
      return mesh;
    }
    function frameAround(pts3, mat, out, fw, fd) {   // rāmis: plāna kaste katrai ailas malai
      const { n } = basis(pts3);
      pts3.forEach((a, i) => {
        const b = pts3[(i + 1) % pts3.length], d = new THREE.Vector3().subVectors(b, a), L = d.length(); if (L < 1) return; d.normalize();
        const w = new THREE.Vector3().crossVectors(n, d).normalize();
        const box = new THREE.Mesh(new THREE.BoxGeometry(L + fw, fw, fd), mat);
        box.applyMatrix4(new THREE.Matrix4().makeBasis(d, w, n).setPosition(a.clone().add(b).multiplyScalar(.5).addScaledVector(n, 25)));
        out.add(box);
      });
    }
    const sideOf = (pts, W, D) => {
      const c = pts.reduce((s, p) => [s[0] + p[0] / pts.length, s[1] + p[1] / pts.length], [0, 0]);
      const dx = Math.max(...pts.map(p => p[0])) - Math.min(...pts.map(p => p[0])), dy = Math.max(...pts.map(p => p[1])) - Math.min(...pts.map(p => p[1]));
      if (dx < 5) return c[0] < W / 2 ? "west" : "east";
      if (dy < 5) return c[1] < D / 2 ? "north" : "south";
      return null;
    };
    function terraceRect(m) {
      const t = (m && "terase" in m) ? m.terase : terr(); if (!t) return null;
      const W = m.W, D = m.D, dp = +t.depth || 1100, a = +t.a || 0, b = +t.b || 0;
      return { south: [-a, D, W + b, D + dp], north: [-a, -dp, W + b, 0], west: [-dp, -a, 0, D + b], east: [W, -a, W + dp, D + b] }[t.side] || null;
    }
    function boardsTex() {
      const c = document.createElement("canvas"); c.width = 64; c.height = 64; const x = c.getContext("2d");
      x.fillStyle = "#3d4247"; x.fillRect(0, 0, 64, 64); x.fillStyle = "#2a2e32"; for (let i = 0; i < 64; i += 16) x.fillRect(0, i, 64, 2);
      const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
    }
    // horizontālais vagondēlis: dēļi gar sienu, sprauga starp dēļiem
    function stripeTexH(mod, n, gap, vary) {
      const c = document.createElement("canvas"); c.width = 8; c.height = 64 * n; const x = c.getContext("2d");
      for (let i = 0; i < n; i++) { const l = Math.round(255 * (1 - vary * ((i * 37 % 10) / 10))); x.fillStyle = `rgb(${l},${l},${l})`; x.fillRect(0, i * 64, 8, 64); x.fillStyle = `rgba(0,0,0,${gap})`; x.fillRect(0, i * 64, 8, 4); x.fillStyle = "rgba(255,255,255,.16)"; x.fillRect(0, i * 64 + 4, 8, 2); }
      const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / 1000, 1 / mod); t.anisotropy = 8; return t;
    }
    function D0(m) { return m.D; }
    // joslu tekstūra (pelēktoņi, krāsu dod materiāls): fasādes dēļi, jumta valči, terases dēļi. mod = viena raksta platums mm
    function stripeTex(mod, n, gap, vary) {
      const c = document.createElement("canvas"); c.width = 64 * n; c.height = 8; const x = c.getContext("2d");
      for (let i = 0; i < n; i++) { const l = Math.round(255 * (1 - vary * ((i * 37 % 10) / 10))); x.fillStyle = `rgb(${l},${l},${l})`; x.fillRect(i * 64, 0, 64, 8); x.fillStyle = `rgba(0,0,0,${gap})`; x.fillRect(i * 64, 0, 4, 8); x.fillStyle = "rgba(255,255,255,.16)"; x.fillRect(i * 64 + 4, 0, 2, 8); }
      const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / mod, 1 / 1000); t.anisotropy = 8; return t;
    }
    const sideOfN = n => { const ox = -n[0], oy = -n[1]; return Math.abs(ox) > Math.abs(oy) ? (ox > 0 ? "east" : "west") : (oy > 0 ? "south" : "north"); };   // n = sienas iekšējā normāle plānā
    function obox(c, t, len, dep, hgt, mat) {   // kaste plāna koordinātās: centrs [x,y,z], garums pa t, dziļums šķērsām, augstums
      const b = new THREE.Mesh(new THREE.BoxGeometry(len, hgt, dep), mat); b.position.set(c[0], c[2], c[1]); b.rotation.y = Math.atan2(-t[1], t[0]); return b;
    }
    function cyl(a, b, r, mat) {
      const d = new THREE.Vector3().subVectors(b, a), L = d.length(), me = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, 14), mat);
      me.position.copy(a).addScaledVector(d, .5); me.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return me;
    }
    function edgeBoards(P3, o3, cw, th, mat, out, skipBottom) {   // aplodas ap ailu (arī piecstūra logam): dēlis gar katru malu ārpusē
      const c = P3.reduce((s, p) => s.add(p), new THREE.Vector3()).multiplyScalar(1 / P3.length), minY = Math.min(...P3.map(p => p.y));
      P3.forEach((a, i) => {
        const b = P3[(i + 1) % P3.length], d = new THREE.Vector3().subVectors(b, a), L = d.length(); if (L < 1) return; d.normalize();
        const mid = a.clone().add(b).multiplyScalar(.5); if (skipBottom && Math.abs(d.y) < .01 && mid.y <= minY + 1) return;
        let w = new THREE.Vector3().crossVectors(o3, d).normalize(); if (w.dot(mid.clone().sub(c)) < 0) { w.negate(); d.negate(); }
        const bx = new THREE.Mesh(new THREE.BoxGeometry(L + cw, cw, th), mat);
        bx.applyMatrix4(new THREE.Matrix4().makeBasis(d, w, o3).setPosition(mid.addScaledVector(w, cw / 2).addScaledVector(o3, th / 2))); out.add(bx);
      });
    }
    // gredzens ap daudzstūri: katra mala nobīdīta par amts[i] (+ uz āru, - uz iekšu), stūri ar paslīpinājumu (bez krustojošām līnijām)
    function offPoly(q, amts) {
      const n = q.length; let ar = 0; q.forEach((a, i) => { const b = q[(i + 1) % n]; ar += a[0] * b[1] - b[0] * a[1]; });
      const sg = ar > 0 ? 1 : -1;
      const ln = q.map((a, i) => { const b = q[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, w = amts[i]; return [a[0] + sg * dy / L * w, a[1] - sg * dx / L * w, dx, dy]; });
      return q.map((a, i) => { const l0 = ln[(i + n - 1) % n], l1 = ln[i], det = l0[2] * l1[3] - l0[3] * l1[2]; if (Math.abs(det) < 1e-6) return [l1[0], l1[1]]; const t = ((l1[0] - l0[0]) * l1[3] - (l1[1] - l0[1]) * l1[2]) / det; return [l0[0] + l0[2] * t, l0[1] + l0[3] * t]; });
    }
    // viens paslīpināts gredzens: ārējā mala nobīdīta par wo, iekšējā par wi (vienādi visām malām; botAmt1 = apakšējai malai atsevišķi), izspiests d garumā pa nrm no punkta o
    function ringMesh(P3, nrm, wo, wi, d, mat, out, botOut, botIn) {
      const upv = new THREE.Vector3(0, 1, 0), u = new THREE.Vector3().crossVectors(upv, nrm).normalize(), o = P3[0].clone();
      const q = P3.map(p => [p.clone().sub(o).dot(u), p.y - o.y]), n = q.length, minV = Math.min(...q.map(p => p[1]));
      const isBot = i => { const a = q[i], b = q[(i + 1) % n]; return Math.abs(b[1] - a[1]) < .01 * (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1) && Math.max(a[1], b[1]) <= minV + 1; };
      const pArea = pp => pp.reduce((s, a, i) => { const b = pp[(i + 1) % pp.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0);
      const out2 = offPoly(q, q.map((_, i) => botOut != null && isBot(i) ? botOut : wo)), in2 = offPoly(q, q.map((_, i) => botIn != null && isBot(i) ? botIn : wi));
      const aOut = pArea(out2), aIn = pArea(in2);
      if (Math.abs(aOut) < 10 || aOut * aIn <= 0) return null;   // ass trīsstūris: ja iekšējais nobīdītais daudzstūris apgriežas, izlaižam, lai neaizpildītu logu ciet
      const sh = new THREE.Shape(out2.map(p => new THREE.Vector2(p[0], p[1]))); sh.holes.push(new THREE.Path(in2.slice().reverse().map(p => new THREE.Vector2(p[0], p[1]))));
      const me = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false }), mat);
      me.applyMatrix4(new THREE.Matrix4().makeBasis(u, upv, nrm).setPosition(o)); out.add(me); return me;
    }
    function revealUV(rm, ni) {   // ailas oderes fasādes dēļu raksts: u pa fasādi, v augšup
      rm.updateMatrix(); const ps = rm.geometry.attributes.position, uv = [], v3 = new THREE.Vector3(), lu = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), ni).normalize();
      for (let i = 0; i < ps.count; i++) { v3.fromBufferAttribute(ps, i).applyMatrix4(rm.matrix); uv.push(v3.dot(lu), v3.y); }
      rm.geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    }
    // lāsenis: mazs metāla profils (plāksne 1,5 mm virs aplodas, priekšējā mala ar nolaidumu, aizmugurē atloks pie sienas) gar aplodu augšējām malām, arī slīpajām
    function dripFlash(P3, o3, cw, mat, out) {
      const upv = new THREE.Vector3(0, 1, 0), u = new THREE.Vector3().crossVectors(upv, o3).normalize(), o = P3[0];
      const q = P3.map(p => [p.clone().sub(o).dot(u), p.y - o.y]), n = q.length; let ar = 0; q.forEach((a, i) => { const b = q[(i + 1) % n]; ar += a[0] * b[1] - b[0] * a[1]; });
      const sg = ar > 0 ? 1 : -1, outer = offPoly(q, q.map(() => cw)), prof = [[-1.5, 18], [-1.5, 0], [28.5, 0], [28.5, -20], [30, -20], [30, 1.5], [0, 1.5], [0, 18]];
      outer.forEach((a, i) => {
        const b = outer[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy); if (L < 20) return;
        const nx = sg * dy / L, ny = -sg * dx / L; if (ny < .3) return;   // tikai augšpusē vērstās malas
        const sh = new THREE.Shape(prof.map(p => new THREE.Vector2(p[0], p[1])));
        const me = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: L, bevelEnabled: false }), mat);
        const tv = u.clone().multiplyScalar(dx / L).addScaledVector(upv, dy / L), wv = u.clone().multiplyScalar(nx).addScaledVector(upv, ny);
        me.applyMatrix4(new THREE.Matrix4().makeBasis(o3, wv, tv).setPosition(o.clone().addScaledVector(u, a[0]).addScaledVector(upv, a[1]))); out.add(me);
      });
    }
    function casingBoards(P3, o3, mat, out, skipBottom, cw) {   // aplodas: vienāds platums visās malās (arī slīpajām; kā 2D win.casing, noklusējums 100), stūri ar paslīpinājumu, biezums 19
      ringMesh(P3, o3, cw || 100, 0, 19, mat, out, skipBottom ? 0 : null, 0);
    }
    // ārdurvis: lapa ar ierobežotu stiklojuma izgriezumu, dubultā paketē (2 × 4 mm + 16 mm distancētājs), vāķi, rokturis, eņģes, aiļu odere
    function doorDetail(P3, o3, hl, grp, leafM, steel, glM, revM, fac, st) {
      const upv = new THREE.Vector3(0, 1, 0), u = new THREE.Vector3().crossVectors(upv, o3).normalize(), o = P3[0];
      const xs = P3.map(p => p.clone().sub(o).dot(u)), x0 = Math.min(...xs), O = o.clone().addScaledVector(u, x0), y0 = Math.min(...P3.map(p => p.y)); O.y = y0;
      const Wd = Math.max(...xs) - x0, Hd = Math.max(...P3.map(p => p.y)) - y0, SH = -65;   // lapa iestumta ailā kā logs (aila 150 mm dziļa)
      const dark = new THREE.MeshLambertMaterial({ color: "#1b1d1f", side: THREE.DoubleSide });
      const rect = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d]];
      const ex = (outer, hole, d0, d1, m) => { const sh = new THREE.Shape(outer.map(p => new THREE.Vector2(p[0], p[1]))); if (hole) sh.holes.push(new THREE.Path(hole.slice().reverse().map(p => new THREE.Vector2(p[0], p[1]))));
        const me = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: d1 - d0, bevelEnabled: false }), m); me.applyMatrix4(new THREE.Matrix4().makeBasis(u, upv, o3).setPosition(O.clone().addScaledVector(o3, d0 + SH))); grp.add(me); return me; };
      const bx = (cx, cy, w, h, d0, d1, m) => { const me = new THREE.Mesh(new THREE.BoxGeometry(w, h, d1 - d0), m); me.applyMatrix4(new THREE.Matrix4().makeBasis(u, upv, o3).setPosition(O.clone().addScaledVector(u, cx).addScaledVector(upv, cy).addScaledVector(o3, (d0 + d1) / 2 + SH))); grp.add(me); return me; };
      { const rm = ringMesh(P3.map(p => p.clone().addScaledVector(o3, -150)), o3, -1, -20, 150, revM || leafM, grp, -1, -1);   // ailas odere (bez apakšas): aplodu tonī vai fasādes dēļi
        if (fac) revealUV(rm, o3); }
      // [MM] durvju stils (d.stils) kā fasādē un specifikācijā: stikls (stikla josla), metals (pilns metāls), metlogs (metāls ar logu), dekors (stikla spraugas), bezramis (bezrāmja)
      const ST = st || "stikls", BK = new THREE.MeshLambertMaterial({ color: "#141617" }), lk = hl ? Wd : 0, sg = hl ? -1 : 1;
      const glass = (G) => {   // stikla pakete izgriezumā: 2 stikli, distancētājs, stikla līste
        const [gx0, gy0, gx1, gy1] = [G[0][0], G[0][1], G[2][0], G[2][1]];
        ex(G, null, -74, -70, glM); ex(G, null, -58, -54, glM);
        ex(rect(gx0 - 2, gy0 - 2, gx1 + 2, gy1 + 2), rect(gx0 + 12, gy0 + 12, gx1 - 12, gy1 - 12), -70, -58, dark);
        ex(rect(gx0 - 20, gy0 - 20, gx1 + 20, gy1 + 20), rect(gx0 + 6, gy0 + 6, gx1 - 6, gy1 - 6), -45, -38, leafM);
      };
      const leaf = (holes, a = 20, top = Hd - 20) => {   // vērtne 40 mm ar izgriezumiem
        const sh = new THREE.Shape(rect(a, 0, Wd - a, top).map(p => new THREE.Vector2(p[0], p[1])));
        holes.forEach(h => sh.holes.push(new THREE.Path(h.slice().reverse().map(p => new THREE.Vector2(p[0], p[1])))));
        const me = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 40, bevelEnabled: false }), leafM); me.applyMatrix4(new THREE.Matrix4().makeBasis(u, upv, o3).setPosition(O.clone().addScaledVector(o3, -85 + SH))); grp.add(me);
      };
      const longBar = (w = 22, y0 = 500, y1 = 1600) => { const hx = hl ? Wd - 240 : 240; [y0 + 150, y1 - 150].forEach(y => bx(hx, y, 14, 14, -45, 25, steel)); bx(hx, (y0 + y1) / 2, w, y1 - y0, 25, 25 + w * .7, steel); };
      const blackHandle = (off = 55) => {   // melns rokturis: kvadrāta rozete + svira, zem tās cilindra rozete (pilnam metālam precīzi 110 mm rāmja joslas vidū)
        const cx = lk + sg * off;
        bx(cx, 1050, 60, 60, -45, -37, BK); bx(cx, 1050, 14, 14, -37, 10, BK); bx(cx + sg * 70, 1050, 150, 16, 10, 26, BK);
        bx(cx, 955, 60, 60, -45, -37, BK);
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(15, 15, 6, 20), steel); cyl.applyMatrix4(new THREE.Matrix4().makeBasis(u, o3, upv).setPosition(O.clone().addScaledVector(u, cx).addScaledVector(upv, 955).addScaledVector(o3, -34 + SH))); grp.add(cyl);
      };
      if (ST === "bezramis") {
        leaf([], 12, Hd - 12);                                                                    // vērtne gandrīz līdz ailas malām, slēptā kārba
        ex(rect(0, 0, Wd, Hd), rect(12, 0, Wd - 12, Hd - 12), -90, -60, dark);                    // ēnas sprauga ap vērtni
        const hx = hl ? Wd - 200 : 200; [400, 1800].forEach(y => bx(hx, y, 12, 12, -45, 22, steel)); bx(hx, 1100, 18, 1600, 22, 36, steel);   // smalks garais rokturis
        bx(hl ? Wd - 24 : 24, 1050, 14, 160, -45, -40, steel);
      } else {
        if (ST === "metals") {
          leaf([]);
          [110, 150].forEach((e, k) => { const t = k ? 4 : 7, m_ = k ? leafM : dark; ex(rect(e, e, Wd - e, Hd - e), rect(e + t, e + t, Wd - e - t, Hd - e - t), -45, -44, m_); });   // iefrēzētas rievas
          blackHandle(55);
        } else if (ST === "metlogs") {
          const gw = Math.round(Wd * .2), gx = Wd / 2 - gw / 2 - sg * Wd * .06, G = rect(gx, 302, gx + gw, Math.min(Hd - 140, 1938));
          leaf([G]); glass(G);
          ex(rect(gx - 22, 280, gx + gw + 22, Math.min(Hd - 118, 1960)), rect(gx, 302, gx + gw, Math.min(Hd - 140, 1938)), -45, -36, BK);   // melns loga rāmis
          blackHandle(115);
        } else if (ST === "dekors") {
          const gw = Math.round(Wd * .42), gx = hl ? 140 : Wd - 140 - gw, H_ = [1150, 1400, 1650, 1900].filter(z => z + 90 <= Hd - 100).map(z => rect(gx, z, gx + gw, z + 90));
          leaf(H_); H_.forEach(glass);
          [450, 700].forEach(z => bx(Wd / 2, z, Wd - 120, 9, -45, -42, steel));                 // nerūsējošās iestrādes
          longBar(20);
        } else {
          const gx = hl ? 120 : Wd - 280, G = rect(gx, 150, gx + 160, Math.min(Hd - 150, 1950));
          leaf([G]); glass(G);
          longBar(20);
        }
        if (ST === "stikls" || ST === "dekors") bx(hl ? Wd - 40 : 40, 1050, 20, 180, -45, -36, steel);   // slēdzenes plāksne (melnajam rokturim tā ir rozetē)
        [250, 1050, 1850].forEach(y => bx(hl ? 26 : Wd - 26, y, 16, 110, -45, -32, steel));        // eņģes
      }
    }
    // fasādes detaļas kā rasējumā: aplodas, palodzes, dalījumi, durvju stikls un rokturis, notekas, stabi, terases, lievenis
    function details(m, geo, grp, mat, frameM, T, X) {
      X = X || {}; const casM = X.casM || frameM, sillM = X.sillM || casM;
      const P = m.projekts || {}, J = m.jumts || {}, W = m.W, D = m.D, pitch = J.pitch ?? 30, tan = Math.tan(pitch * Math.PI / 180), eave = J.eave || 2600, ov = +J.ov || 0;
      const hip = hipOf(m), tanH = hip ? Math.tan(hip * Math.PI / 180) : 0;
      const MZ = monoZ(m), RL = tanH || MZ ? null : roofL(m), roofZ = (x, y) => MZ ? MZ.z(x, y) : RL ? RL.z(x, y) : eave + Math.min(Math.min(y, D - y) * tan, hipZ(m, tan, tanH, x));   // MZ: vienslīpu jumts
      const steel = mat("#c9cdd1", { userData: { pbr: "steel" } }), glassD = mat("#8fb0c0", { transparent: true, opacity: .8 }), gutM = mat(hexOf(P.noteku_tonis || "RAL 7016"));
      geo.forEach(g => {
        if ((g.k !== "g" && g.k !== "d") || !g.n) return;
        const o = [-g.n[0], -g.n[1]], o3 = new THREE.Vector3(o[0], 0, o[1]), face = g.pts.map(p => T3([p[0] + o[0] * T / 2, p[1] + o[1] * T / 2, p[2]]));
        const w = g.k === "g" ? (g.ref.k === "win" ? (m.windows || [])[g.ref.i] : g.ref.k === "lwin" ? ((m.loft && m.loft.windows) || [])[g.ref.i] : (m.gableWins || [])[g.ref.i]) : (m.doors || [])[g.ref.i], cas = w && w.casing != null ? +w.casing : ((window.AR && window.AR.win && window.AR.win.casing) ?? 100);
        const oFrameM = (g.k === "d" && w && w.col) ? mat(w.col) : frameM, oCasM = (g.k === "d" && w && w.cascol) ? mat(w.cascol) : casM;
        if (cas > 0 && !(g.k === "d" && w && w.stils === "bezramis")) casingBoards(face, o3, oCasM, grp, !(w && w.casingAll), cas);   // bezrāmja durvīm aplodu nav
        const z0 = Math.min(...g.pts.map(p => p[2])), z1 = Math.max(...g.pts.map(p => p[2])), bot = g.pts.filter(p => p[2] <= z0 + 1);
        if (bot.length >= 2) {
          const a = bot[0], b = bot[bot.length - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2, at = (f, off, z) => [a[0] + (b[0] - a[0]) * f + o[0] * off, a[1] + (b[1] - a[1]) * f + o[1] * off, z];
          if (g.k === "g") {
            const scand = g.ref.k === "win" && cas > 0 && ((w && w.casStyle != null ? w.casStyle : P.win_cas_style) === "scand");
            grp.add(obox([cx + o[0] * (T / 2 + 13), cy + o[1] * (T / 2 + 13), z0 - 12.5], t, cas > 0 ? L + 20 : L + 200, 26, 25, sillM));   // [MM] palodze kā 2D: ar aplodām 10 mm aiz ailas (ieiet aplodā), bez aplodām 100 mm
            if (cas > 0 && !scand) dripFlash(face, o3, cas, sillM, grp);   // lāsenis virs aplodām (arī slīpajām malām)
            if (scand) {   // [MM] skandināvu aploda: sānu dēļi nedaudz zem palodzes (vienā gabalā ar sāniem), augšējais dēlis platāks un augstāks, lāsenis uz tā
              const ext = 30 + cas + 40, ov_ = 35, top_ = Math.round(cas * 1.25), off = T / 2 + 9.5, zb = z0 - (w && w.casingAll ? cas : 0), LT = L + 2 * cas + 2 * ov_;
              grp.add(obox([cx + o[0] * off, cy + o[1] * off, zb - 30 - cas / 2], t, L, 19, cas, casM));   // apakšējais dēlis zem palodzes starp sānu dēļiem
              grp.add(obox([cx + o[0] * (off + 2), cy + o[1] * (off + 2), z1 + top_ / 2], t, LT, 23, top_, casM));
              [-1, 1].forEach(sg => { const d_ = sg * (L / 2 + cas / 2); grp.add(obox([cx + t[0] * d_ + o[0] * off, cy + t[1] * d_ + o[1] * off, zb - ext / 2 + 1], t, cas, 19, ext + 2, casM)); });
              grp.add(obox([cx + o[0] * (T / 2 + 18), cy + o[1] * (T / 2 + 18), z1 + top_ + 1], t, LT + 6, 36, 2, sillM));   // lāsenis: plāksne uz augšējā dēļa
              grp.add(obox([cx + o[0] * (T / 2 + 36), cy + o[1] * (T / 2 + 36), z1 + top_ - 8], t, LT + 6, 2, 20, sillM));    // priekšējā mala ar nolaidumu
            }
          } else {
            const sdD = sideOf(g.pts, W, D), hl = (g.hinge !== "e") !== (sdD === "north" || sdD === "east");   // viris kā 2D: eņģes kreisajā pusē (skatoties no ārpuses)
            { const facD = (P.logu_odere === "fasade") && X.wallTex; doorDetail(face, o3, hl, grp, oFrameM, steel, mat("#5f808f", { transparent: true, opacity: .7 }), facD ? X.wallTex(sdD || "south") : oCasM, facD, w && w.stils); }
            grp.add(obox([cx + o[0] * (T / 2 + 20), cy + o[1] * (T / 2 + 20), -10], t, L + 40, 120, 20, steel));   // slieksnis
          }
        }
      });
      // dekoratīvie stūra dēļi (projekts.sturi_opc: nav / balts / melns / tonis; noklusējums pēc toņa): 90 mm josla katras fasādes galā līdz jumta augšai (kā 2D)
      { const TN = (typeof TONES !== "undefined" && TONES[X.tk]) || {}, so = P.sturi_opc || (TN.sturi ? "balts" : "nav");
        if (so !== "nav") {
          const sm = mat({ balts: "#F2F0EA", melns: "#1d1d1d", tonis: X.wallHex || "#8a8f94" }[so] || "#F2F0EA"), CB = 90, TH = 19, RTH = 285, up3 = new THREE.Vector3(0, 1, 0);
          const cpoly = m.poly && m.poly.length > 2 ? m.poly : [[0, 0], [W, 0], [W, D], [0, D]]; let ar = 0; cpoly.forEach((a, i) => { const b = cpoly[(i + 1) % cpoly.length]; ar += a[0] * b[1] - b[0] * a[1]; });
          cpoly.forEach((a, i) => {
            const b = cpoly[(i + 1) % cpoly.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 2 * CB + 100) return;
            const dx = (b[0] - a[0]) / L, dy = (b[1] - a[1]) / L, nx = (ar > 0 ? dy : -dy), ny = (ar > 0 ? -dx : dx), o3 = new THREE.Vector3(nx, 0, ny), u3 = new THREE.Vector3(dx, 0, dy);
            [0, 1].forEach(end => {
              const t0 = end ? L - CB : 0, t1 = end ? L : CB, pt = t => [a[0] + dx * t, a[1] + dy * t], zt = t => { const p = pt(t); return roofZ(p[0] - nx * 5, p[1] - ny * 5) + RTH; };
              const sh = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(CB, 0), new THREE.Vector2(CB, zt(t1)), new THREE.Vector2(0, zt(t0))].map((p, k) => k < 2 ? p : p));
              const me = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: TH, bevelEnabled: false }), sm), P0 = T3([pt(t0)[0] + nx * T / 2 * 0, pt(t0)[1] + ny * T / 2 * 0, 0]);
              me.applyMatrix4(new THREE.Matrix4().makeBasis(u3, up3, o3).setPosition(P0)); grp.add(me);
            });
          });
        } }
      // notekas gar dzegām un notekcaurules pie stūriem (ja tur ir siena)
      const OS = P.ov_side || {}, od = q => (OS[q] != null && !isNaN(+OS[q])) ? +OS[q] : ov, oN = od("north"), oS = od("south"), oW = od("west"), oE = od("east");
      const poly = (m.poly && m.poly.length > 2 ? m.poly : [[0, 0], [W, 0], [W, D], [0, D]]), nearWall = (x, y) => poly.some((a, i) => { const b = poly[(i + 1) % poly.length], dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy || 1, u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l)); return Math.hypot(x - a[0] - u * dx, y - a[1] - u * dy) < 120; });
      const NK = P.notekas || {}, run = (p, q, wallAt, key) => {
        if (NK[key] === false || NK.visas === false) return;
        grp.add(cyl(T3([p[0], p[1], p[2] - 35]), T3([q[0], q[1], q[2] - 35]), 62, gutM));
        [p, q].forEach((e, i) => { const f = i ? q : p, g2 = i ? p : q, L = Math.hypot(g2[0] - f[0], g2[1] - f[1]) || 1, d = [(g2[0] - f[0]) / L, (g2[1] - f[1]) / L], top = [f[0] + d[0] * (i ? 250 + oE : 250 + oW), f[1] + d[1] * 250, f[2] - 60], w = wallAt(top);
          if (!nearWall(w[0], w[1])) return; const o2 = [top[0] - w[0], top[1] - w[1]], l2 = Math.hypot(o2[0], o2[1]) || 1, wp = [w[0] + o2[0] / l2 * 60, w[1] + o2[1] / l2 * 60];
          grp.add(cyl(T3(top), T3([wp[0], wp[1], top[2] - Math.max(250, l2 * .8)]), 45, gutM)); grp.add(cyl(T3([wp[0], wp[1], top[2] - Math.max(250, l2 * .8)]), T3([wp[0], wp[1], -250]), 45, gutM)); });
      };
      const wallOf = t => { let best = null, bd = 1e9; poly.forEach((p0, i) => { const p1 = poly[(i + 1) % poly.length], dx = p1[0] - p0[0], dy = p1[1] - p0[1], l = dx * dx + dy * dy || 1, u = Math.max(0, Math.min(1, ((t[0] - p0[0]) * dx + (t[1] - p0[1]) * dy) / l)), q = [p0[0] + u * dx, p0[1] + u * dy], d2 = Math.hypot(t[0] - q[0], t[1] - q[1]); if (d2 < bd) { bd = d2; best = q; } }); return best; };
      // teknes un notekcaurules zīmē roofDetail (pēc fasādes: pustekne ar 120 mm augstumu, caurule Ø80 180 mm no stūra)
      // stabi: līdz jumta apakšai vai līdz savam augstumam (posts[i].h)
      const texOf = (o, k) => { if (!o || !o.tex) return null; const t = new THREE.TextureLoader().load(o.tex, () => draw()); t.wrapS = t.wrapT = THREE.RepeatWrapping; const w = Math.max(100, +o.texW || 1000); t.repeat.set(k / w, k / w); if (o.texRot) t.rotation = o.texRot * Math.PI / 180; return t; };
      const wood = (c, o) => { const t = texOf(o, 300); return t ? new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide }) : mat(c || "#b98a5c"); };
      (m.posts || []).forEach((q, i) => { const w = +q.w || 200, d = +q.d || w, cx = q.x + w / 2, cy = q.y + d / 2, top = q.h && q.h < 99999 ? +q.h : roofZ(cx, cy) - 5, b = new THREE.Mesh(new THREE.BoxGeometry(w, top + 300, d), wood(q.col, q)); b.position.set(cx, (top - 300) / 2, cy); b.userData.bk = { k: "post", i }; b.userData.ref = { k: "post", i }; if (X.picks) X.picks.push(b); grp.add(b); });
      ((m.porch && m.porch.posts) || []).forEach(q => { if (!q || q.x == null) return; const w = +q.w || 200, d = +q.d || w, cx = q.x + w / 2, cy = q.y + d / 2, top = roofZ(cx, cy) - 5, b = new THREE.Mesh(new THREE.BoxGeometry(w, top + 300, d), wood(q.col)); b.position.set(cx, (top - 300) / 2, cy); grp.add(b); });
      // margas: stabiņi (bal × bal, sprauga gap) un lenteris; augšas apgriež jumta plaknes apakša (roofZ)
      (m.railings || []).forEach(r => {
        const base = r.z0 != null ? +r.z0 : r.lv === "loft" && m.loft ? +m.loft.level || 0 : 0, bd = +r.balD || +r.bal || 45, rW = +r.railW || 60, rH = +r.railH || 40, hh = r.h != null ? +r.h : 1000, bal = +r.bal || 45, gap = r.gap != null ? +r.gap : 50, P = r.pts || [], RM = wood(r.col || "#d9d4cb", r);
        const topAt = (x, y) => Math.min(base + hh, roofZ(x, y) - 5);
        P.forEach((a, j) => { const c = P[j + 1]; if (!c) return; const dx = c[0] - a[0], dy = c[1] - a[1], L = Math.hypot(dx, dy), n = Math.max(1, Math.round(L / (bal + gap))), ang = Math.atan2(dy, dx);
          for (let i = j ? 1 : 0; i <= n; i++) { const t = i / n, x = a[0] + dx * t, y = a[1] + dy * t, top = topAt(x, y); if (top - base < 30) continue;
            const b = new THREE.Mesh(new THREE.BoxGeometry(bal, top - base, bd), RM); b.position.set(x, base + (top - base) / 2, y); b.rotation.y = -ang; grp.add(b); }
          if (r.rail !== false) { const st = Math.max(1, Math.ceil(L / 400)); for (let q = 0; q < st; q++) { const t0 = q / st, t1 = (q + 1) / st, x0 = a[0] + dx * t0, y0 = a[1] + dy * t0, x1 = a[0] + dx * t1, y1 = a[1] + dy * t1, tp = Math.min(topAt(x0, y0), topAt(x1, y1)); if (tp - base < 60) continue;
            const rb = new THREE.Mesh(new THREE.BoxGeometry(Math.hypot(x1 - x0, y1 - y0) + 4, rH, rW), RM); rb.position.set((x0 + x1) / 2, tp - rH / 2, (y0 + y1) / 2); rb.rotation.y = -Math.atan2(y1 - y0, x1 - x0); grp.add(rb); } }
        });
      });
      // terases un lievenis pa kontūru
      const deck = (pl, top, th, col, bk, o) => { if (!pl || pl.length < 3) return; const own = texOf(o, 1), tx = own || ((o && (+o.texRot || 0) % 180 === 90) ? stripeTexH(600, 4, .45, .12) : stripeTex(600, 4, .45, .12)); if (own) col = "#ffffff";   // [MM] noklusētie dēļi (150 mm) arī griežas ar "↻ 90°", platums vienāds visām terasēm
        let sideTx; if (own) { sideTx = tx.clone(); sideTx.center.set(.5, .5); sideTx.rotation = (tx.rotation || 0) + Math.PI / 2; sideTx.needsUpdate = true; } else sideTx = stripeTexH(600, 4, .45, .12);   // [MM] terases malā dēļi horizontāli (gar malu), nevis vertikāli
        const topM = new THREE.MeshLambertMaterial({ color: col || "#4a4f55", map: tx, side: THREE.DoubleSide }), sideM = new THREE.MeshLambertMaterial({ color: col || "#4a4f55", map: sideTx, side: THREE.DoubleSide });
        if (!own) { topM.userData.pbr = (o && (+o.texRot || 0) % 180 === 90) ? "deckH" : "deck"; sideM.userData.pbr = "deckH"; }
        me = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(pl.map(p => new THREE.Vector2(p[0], p[1]))), { depth: th, bevelEnabled: false }), [topM, sideM]);
        me.rotation.x = Math.PI / 2; me.position.y = top; me.userData.bk = bk;
        if (bk && bk.k === "ter") { me.userData.ref = { k: "ter", i: bk.i }; me.userData.ter = { i: bk.i, pl: pl.map(p => [+p[0], +p[1]]), top, th }; if (X.picks) X.picks.push(me); }
        grp.add(me); };
      (m.terraces || []).forEach((t, i) => deck(t.poly, -25 + (+t.up || 0), Math.max(60, (+t.th || 300) - 25), t.col, { k: "ter", i }, t));
      if (m.porch) { deck(m.porch.poly, -25, 275, m.porch.col, { k: "porch" }, m.porch); const s = m.porch.step, sp = m.porch.stepPoly || (s && [[s[0], s[1]], [s[2], s[1]], [s[2], s[3]], [s[0], s[3]]]); if (sp) deck(sp, -165, 135, m.porch.col, { k: "porch" }); }
    }
    // ---------- jumta mezgls: spāres ar vertikālu galu griezumu, pārkares apakša, fascija, kores/dzegu metāla nosegi ----------
    // Slāņu secība virs plaknes (perpendikulāri): [0..R0] iekšējie slāņi, [R0..R0+195] spāres, 50 latojumi, 2,5 jumta segums. Visi malu griezumi ir VERTIKĀLI (bīde pa vertikāli).
    function roofDetail(roofs, c) {
      const { grp, poly, P, roofM, th0, vk } = c, up = new THREE.Vector3(0, 1, 0), SH = 2.5, BT = 50, RAF = 195;
      const M = (col, o) => new THREE.MeshLambertMaterial(Object.assign({ color: col, side: THREE.DoubleSide }, o || {}));
      const dark = M("#3c4146"), ceilM = M("#f4f1ea", { emissive: "#cfc9be", emissiveIntensity: .32 }), fasM = M(P.fascia_hex || "#3c4146"), capM = M("#3c4146", { userData: { pbr: "sheet" } }), rafM = M(P.sparu_hex || "#8c6c48"), sofM = M(P.parkare_hex || "#3a4046");
      const S = roofs.map(g => {
        const o = g.outer.map(T3), d = new THREE.Vector3(g.dir[0], g.dir[2], g.dir[1]).normalize(), b = basis(o, d), O = o[0];
        { const uh = new THREE.Vector3().crossVectors(up, b.n).normalize(); if (uh.lengthSq() > .5) { b.u = uh; b.v = new THREE.Vector3().crossVectors(b.n, uh); } }   // falču raksts vienmēr pa kritumlīniju, nevis pa pirmo kontūras malu
        return { g, b, O, nz: b.n.y, th: +g.d || th0, pl: g.outer.map(p => [p[0], p[1]]), zAt: (x, y) => O.y - (b.n.x * (x - O.x) + b.n.z * (y - O.z)) / b.n.y };
      });
      const slab = (s, pl, t0, t1, mats, bk, noEdge) => {   // plāna daudzstūris uz slīpnes, biezums t0..t1 perpendikulāri, malas vertikālas
        if (pl.length < 3) return;
        const { u, v } = s.b, to2 = ([x, y]) => { const p = new THREE.Vector3(x, s.zAt(x, y), y).sub(s.O); return new THREE.Vector2(p.dot(u), p.dot(v)); };
        const ge = new THREE.ExtrudeGeometry(new THREE.Shape(pl.map(to2)), { depth: t1 - t0, bevelEnabled: false });
        ge.applyMatrix4(new THREE.Matrix4().makeBasis(u, v, up.clone().multiplyScalar(1 / s.nz)).setPosition(s.O.clone().addScaledVector(up, t0 / s.nz)));   // bīde ir ģeometrijā (Object3D.applyMatrix4 bīdi pazaudē)
        const me = new THREE.Mesh(ge, mats);
        if (bk) me.userData.bk = { k: "ov" }; if (noEdge) me.userData.noEdge = true; grp.add(me);
      };
      const hexa = (q, vec, mat, uvL) => {   // četrstūris (4 punkti) izvilkts pa vec
        const p = [...q, ...q.map(r => r.clone().add(vec))], pos = [];
        [[0, 1, 2, 3], [7, 6, 5, 4], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]].forEach(([a, b, c2, d]) => [a, b, c2, a, c2, d].forEach(i => pos.push(p[i].x, p[i].y, p[i].z)));
        const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
        if (uvL) { const uv = [], pv = new THREE.Vector3(); for (let i = 0; i < pos.length; i += 3) { pv.set(pos[i], pos[i + 1], pos[i + 2]); const t = uvL(pv); uv.push(t[0], t[1]); } g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); }   // dēļu raksts: u pa fasādi, v augšup
        const me = new THREE.Mesh(g, mat); grp.add(me); return me;
      };
      const at = (s, [x, y], t) => new THREE.Vector3(x, s.zAt(x, y) + t / s.nz, y);   // punkts uz slīpnes ar vertikālu bīdi t/nz
      const clip = (pl, a, n, d) => {   // pusplakne: paturam punktus ar (p-a)·n >= d
        const out = [], f = p => (p[0] - a[0]) * n[0] + (p[1] - a[1]) * n[1] - d;
        pl.forEach((p, i) => { const q = pl[(i + 1) % pl.length], fp = f(p), fq = f(q); if (fp >= 0) out.push(p); if ((fp >= 0) !== (fq >= 0)) { const k = fp / (fp - fq); out.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]); } });
        return out;
      };
      const rayHit = (m, n) => {   // attālums no punkta pa virzienu n līdz plāna kontūrai (0 = punkts jau uz kontūras)
        let best = 1e9;
        poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length], dx = q[0] - p[0], dy = q[1] - p[1], dn = n[0] * dy - n[1] * dx; if (Math.abs(dn) < 1e-9) return;
          const t = ((p[0] - m[0]) * dy - (p[1] - m[1]) * dx) / dn, u = ((p[0] - m[0]) * n[1] - (p[1] - m[1]) * n[0]) / dn; if (u >= -1e-6 && u <= 1 + 1e-6 && t > -1e-6) best = Math.min(best, t); });
        return best > 1e8 ? null : best;
      };
      const key = (p) => p.map(v => Math.round(v)).join(",");
      const shared = {};
      S.forEach((s, k) => s.pl.forEach((p, i) => { const q = s.pl[(i + 1) % s.pl.length], a = [p[0], p[1], s.g.outer[i][2]], b = [q[0], q[1], s.g.outer[(i + 1) % s.pl.length][2]], kk = [key(a), key(b)].sort().join("|"); (shared[kk] = shared[kk] || []).push({ k, i }); }));
      const gutM = M(hexOf(P.noteku_tonis || "RAL 7016"), { userData: { pbr: "sheet" } }), clampM = M("#22262a");
      const cylB = (a, b, r, mat) => { const d = new THREE.Vector3().subVectors(b, a), L = d.length(); if (L < 1) return; const me = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, 16), mat); me.position.copy(a).addScaledVector(d, .5); me.quaternion.setFromUnitVectors(up, d.clone().normalize()); grp.add(me); };
      const ball = (p, r, mat) => { const me = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), mat); me.position.copy(p); grp.add(me); };
      // teknes pēc fasādes: pustekne ar 120 mm augstumu (augša vienā līmenī ar jumta malas augšu), āķi ik 600, gala vāki, notekcaurule Ø80 180 mm no stūra ar savienojumu, skavām un ceļgalu
      const gutter = (s, e, bt, ov, out, L3, O3, R0) => {
        const key = Math.abs(out[1]) > Math.abs(out[0]) ? (out[1] < 0 ? "north" : "south") : (out[0] < 0 ? "west" : "east"), NK = P.notekas || {};
        if (NK[key] === false || NK.visas === false) return;
        const r = 60, top = at(s, e.a, s.th + 4).y, zc = top - r, off = bt + r + 3, pt = (p, o, z) => new THREE.Vector3(p[0] + out[0] * o, z, p[1] + out[1] * o);
        const spans = []; poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1; if (Math.abs(dx * e.d[1] - dy * e.d[0]) / l > .01) return;
          const dist = (p[0] - e.a[0]) * e.ni[0] + (p[1] - e.a[1]) * e.ni[1]; if (Math.abs(dist - ov) > 8) return; const t0 = (p[0] - e.a[0]) * e.d[0] + (p[1] - e.a[1]) * e.d[1], t1 = (q[0] - e.a[0]) * e.d[0] + (q[1] - e.a[1]) * e.d[1]; const s0 = Math.min(t0, t1), s1 = Math.max(t0, t1), c0 = Math.max(s0, 0), c1 = Math.min(s1, e.L); if (c1 - c0 > 1) spans.push([c0, c1, c0 - s0 > 50, s1 - c1 > 50]); });   // tekne tikai gar savu dzegu: siena var turpināties zem blakus frontona
        // teknes gali: neiziet ārpus fasādes, beidzas 15 mm pirms tās (ja nav sienas, vecais pagarinājums)
        const tA = spans.length ? Math.min(...spans.map(q => q[0])) + 15 : -40, tB = spans.length ? Math.max(...spans.map(q => q[1])) - 15 : e.L + 40;
        const A = pt([e.a[0] + e.d[0] * tA, e.a[1] + e.d[1] * tA], off, zc), B = pt([e.a[0] + e.d[0] * tB, e.a[1] + e.d[1] * tB], off, zc), len = A.distanceTo(B);
        const gg = new THREE.CylinderGeometry(r, r, len, 28, 1, true, Math.PI / 2, Math.PI); gg.applyMatrix4(new THREE.Matrix4().makeBasis(O3, L3, up).setPosition(A.clone().add(B).multiplyScalar(.5))); grp.add(new THREE.Mesh(gg, gutM));
        [A, B].forEach(p => { const cg = new THREE.CircleGeometry(r, 28, Math.PI, Math.PI); cg.applyMatrix4(new THREE.Matrix4().makeBasis(O3, up, L3).setPosition(p)); grp.add(new THREE.Mesh(cg, gutM)); });   // gala vāki
        const nh = Math.max(1, Math.round((tB - tA) / 600));
        for (let i = 0; i <= nh; i++) { const t = Math.max(tA + 30, Math.min(tB - 30, tA + i * (tB - tA) / nh)), c0 = pt([e.a[0] + e.d[0] * t, e.a[1] + e.d[1] * t], off, zc);   // āķi: loks ap teknes profilu + josla uz dēļa
          const tg = new THREE.TorusGeometry(r + 2, 2.2, 6, 20, Math.PI); tg.applyMatrix4(new THREE.Matrix4().makeBasis(O3, up.clone().negate(), L3).setPosition(c0)); grp.add(new THREE.Mesh(tg, clampM));
        }
        // notekcaurules: pie sienas, 180 mm no stūra
        if (!spans.length) return;
        const t0 = Math.min(...spans.map(q => q[0])), t1 = Math.max(...spans.map(q => q[1])), cut0 = spans.some(q => q[2] && q[0] === t0), cut1 = spans.some(q => q[3] && q[1] === t1), ts = t1 - t0 > 1200 ? [...(cut0 && !cut1 ? [] : [t0 + 180]), ...(cut1 && !cut0 ? [] : [t1 - 180])] : [(t0 + t1) / 2];   // sienas vidū (kur dzega beidzas pie frontona) caurules nav
        ts.forEach(t => {
          const pe = [e.a[0] + e.d[0] * t, e.a[1] + e.d[1] * t], pw = [pe[0] + e.ni[0] * ov, pe[1] + e.ni[1] * ov], wo = 50, hd = ov + off - wo;
          // [MM] notekcaurule ar 45° ieloku (lauzienu) zem jumta pārkares atgriežas pie fasādes sienas (kā 2D fasādēs)
          const P1 = pt(pe, off, zc - r + 30), P2 = P1.clone().setY(P1.y - 160);
          const jog = Math.abs(hd) < 12 ? 0 : (Math.abs(hd) > 150 ? Math.abs(hd) : Math.max(200, Math.abs(hd) * 1.5));
          const P3 = jog ? pt(pw, wo, Math.max(250, P2.y - jog)) : pt(pw, wo, P2.y), P4 = pt(pw, wo, -150);
          { const fg = new THREE.CylinderGeometry(58, 40, 50, 20, 1, true); const fm = new THREE.Mesh(fg, gutM); fm.position.copy(P1).setY(P1.y + 5); grp.add(fm); }   // notekas piltuve teknes dibenā
          cylB(P1, P2, 40, gutM); ball(P2, 40, gutM); if (jog) { cylB(P2, P3, 40, gutM); ball(P3, 40, gutM); } cylB(P3, P4, 40, gutM);
          for (let z = 600; z < P3.y - 250; z += 1100) { const cl = new THREE.Mesh(new THREE.CylinderGeometry(46, 46, 30, 16), clampM); cl.position.set(P4.x, z, P4.z); grp.add(cl); }
          const foot = pt(pw, wo + 170, -215); ball(P4, 40, gutM);   // apakšējais ceļgals uz āru
          { // [MM] izteka kā īsta caurule: dobs gals (sieniņa 1,5 mm, iekšpuse tumša), nevis pilns cilindrs
            const d = new THREE.Vector3().subVectors(foot, P4), L = d.length(), q = new THREE.Quaternion().setFromUnitVectors(up, d.clone().normalize()), ri = 38.5;
            const tube = (rr, mt) => { const me = new THREE.Mesh(new THREE.CylinderGeometry(rr, rr, L, 20, 1, true), mt); me.position.copy(P4).addScaledVector(d, .5); me.quaternion.copy(q); grp.add(me); return me; };
            tube(40, gutM); tube(ri, new THREE.MeshLambertMaterial({ color: "#1c1f22", side: THREE.BackSide })).userData.noEdge = true;
            const rg = new THREE.Mesh(new THREE.RingGeometry(ri, 40, 20), new THREE.MeshLambertMaterial({ color: gutM.color, side: THREE.DoubleSide }));
            rg.position.copy(foot); rg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.clone().normalize()); grp.add(rg); }
        });
      };
      const RE = [];   // vēja dēļu gali pie kores: 100 mm plakanā daļa starp tiem tiek aizpildīta
      S.forEach((s, k) => {
        const R0 = Math.max(0, s.th - SH - BT - RAF), n0 = s.pl.length, cen = s.pl.reduce((r, p) => [r[0] + p[0] / n0, r[1] + p[1] / n0], [0, 0]), ori = s.pl.reduce((t, p, i) => { const q = s.pl[(i + 1) % n0]; return t + p[0] * q[1] - q[0] * p[1]; }, 0) < 0 ? -1 : 1;
        let inner = s.pl.slice();
        const edges = s.pl.map((a, i) => {
          const b = s.pl[(i + 1) % n0], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1) return null;
          const d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; const ni = [-d[1] * ori, d[0] * ori];   // uz slīpnes iekšpusi pēc kontūras virziena (slīpnei ar vairākām ielejām viduspunkts neder)
          const za = s.g.outer[i][2], zb = s.g.outer[(i + 1) % n0][2], kk = [key([a[0], a[1], za]), key([b[0], b[1], zb])].sort().join("|"), mates = (shared[kk] || []).filter(q => q.k !== k);
          return { a, b, L, d, ni, za, zb, mates, i };
        }).filter(Boolean);
        // pārkare = mazākais attālums no malas līdz sienai visā malas garumā (malas vidū var būt ieliekums vai lievenis, tas nav pārkares dziļums)
        edges.forEach(e => { if (e.mates.length) return; let ov = 1e9;
          for (let q = 1; q < 40; q++) { const h = rayHit([e.a[0] + (e.b[0] - e.a[0]) * q / 40, e.a[1] + (e.b[1] - e.a[1]) * q / 40], e.ni); if (h != null) ov = Math.min(ov, h); }
          e.ov = ov > 5 && ov < 3000 ? ov : 0; if (e.ov) inner = clip(inner, e.a, e.ni, e.ov); });
        // josla gar malu (dziļums w), apgriezta pēc slīpnes: pie grēdām un ielejām tā nedrīkst iziet ārpus savas plaknes
        const band = (e, w) => clip(clip(clip(s.pl, [e.a[0] + e.ni[0] * w, e.a[1] + e.ni[1] * w], [-e.ni[0], -e.ni[1]], 0), e.a, e.d, 0), e.b, [-e.d[0], -e.d[1]], 0);
        // malas bez pārkares (dzega, vēja kaste): jumta pīrāgs 4 mm iekšā, dēļa priekša 1 mm aiz fasādes plaknes
        let top = s.pl.slice();
        edges.forEach(e => { if (e.mates.length || e.ov) return; const eaveE = Math.abs(e.za - e.zb) < 1 && s.zAt(cen[0], cen[1]) > e.za; if (eaveE || vk) { top = clip(top, e.a, e.ni, 4); inner = clip(inner, e.a, e.ni, 4); } });
        // pamatplaksne: viss pīrāgs [0..th], malas vertikālas
        slab(s, top, s.th - SH - BT, s.th, [roofM, dark], true);   // augšējā kārta (latojumi + segums) visai slīpnei vienā gabalā, lai jumtā nav šuvju līniju
        slab(s, inner, 0, s.th - SH - BT, [ceilM, dark], true, true);   // iekšējie griesti (silts balts) un spāru kārta
        edges.forEach(e => {
          const eave = !e.mates.length && Math.abs(e.za - e.zb) < 1 && s.zAt(cen[0], cen[1]) > e.za, out = [-e.ni[0], -e.ni[1]], ov = e.ov || 0, L3 = new THREE.Vector3(e.d[0], 0, e.d[1]), O3 = new THREE.Vector3(out[0], 0, out[1]);
          if (e.mates.length) {   // kore, grēda vai ieleja: metāla nosegs katrā pusē
            const o = S[e.mates[0].k], oc = [(e.a[0] + e.b[0]) / 2 - e.ni[0] * 100, (e.a[1] + e.b[1]) / 2 - e.ni[1] * 100], convex = o.zAt(oc[0], oc[1]) < s.zAt(oc[0], oc[1]) - 1, w = convex ? 140 : 100;
            slab(s, band(e, w), s.th, s.th + (convex ? 10 : 6), [capM, capM], true);
            return;
          }
          const stripP = ov ? band(e, ov) : [];
          const full = s.th + 4, lo = R0 - 18;   // spāres gals vienmēr aizvērts: galda dēlis (dzega, vēja kaste) vai metāls (gals bez vēja kastes)
          const sdN = Math.abs(out[1]) > Math.abs(out[0]) ? (out[1] < 0 ? "north" : "south") : (out[0] < 0 ? "west" : "east"), flush = !ov && (eave || vk), tex = c.wallTex(sdN);   // bez pārkares: dzegas mala klāta ar to pašu vagondēli kā siena (14 mm), tikai augšā plāna metāla lāse
          const rake = !eave && ov > 0, bt = rake ? 25 : flush ? 3 : eave || vk ? 22 : 4, edgeM = rake ? (P.vejmala === "balta" ? M("#f2f2ef") : P.sparu_hex ? rafM : fasM) : flush || (!eave && vk) ? tex : eave ? fasM : capM;   // gals ar pārkari: spāres dekoratīvais dēlis (sparu_hex) pa slīpumu + metāla mala   // vēja kaste: fasādes dēļi (arī ar pārkari), augšā tikai plāns metāls
          if (ov) {   // pārkare: slīpā apakša (zem spārēm) + masīvs pīrāgs ar vertikālu griezumu
            slab(s, stripP, lo, R0, [sofM, sofM], true);
            slab(s, stripP, R0, s.th - SH - BT, [dark, dark], true);
          }
          const sh = flush ? -4 : 0;   // bez pārkares: dēļa priekša 1 mm ATPAKAĻ no fasādes plaknes (nekas neizvirzās uz āru)
          const hiA = !eave && s.zAt(e.a[0], e.a[1]) > s.zAt(e.b[0], e.b[1]), ea = e.a, eb = e.b;
          hexa([at(s, ea, ov ? lo : 0), at(s, eb, ov ? lo : 0), at(s, eb, full), at(s, ea, full)].map(q => q.addScaledVector(O3, sh)), O3.clone().multiplyScalar(bt), edgeM, edgeM === tex ? c.wallUV(sdN, at(s, e.a, 0)) : null);
          { const sm = grp.children[grp.children.length - 1]; sm.userData.bk = { k: "ov" }; if (edgeM === tex) { sm.userData.noEdge = true; sm.userData.flushN = [O3.x, O3.z]; grp.userData.noSeam = true; if (!eave) { const he = hiA ? e.a : e.b; RE.push({ lo: at(s, he, 0).addScaledVector(O3, sh), hi: at(s, he, full).addScaledVector(O3, sh), O3, bt, tex, uv: c.wallUV(sdN, at(s, e.a, 0)) }); } } }   // bez pārkares: dēļi tajā pašā plaknē kā siena (3 mm), bez šuves līnijas   // galda / vēja dēlis vai metāla mala
          if (eave && !ov) hexa([at(s, ea, s.th - 55), at(s, eb, s.th - 55), at(s, eb, s.th - 53), at(s, ea, s.th - 53)].map(q => q.addScaledVector(O3, bt + 2.5)), O3.clone().multiplyScalar(7), capM);   // lāseņa nolaidums (atloks uz āru)
          if (eave || (vk && !ov) || rake) {   // metāla lāses mala virs dēļa (dzegai un vēja kastei bez pārkares)
            hexa([at(s, e.a, s.th - (flush ? 55 : 40)), at(s, e.b, s.th - (flush ? 55 : 40)), at(s, e.b, full + 2), at(s, e.a, full + 2)].map(q => q.addScaledVector(O3, bt + sh + (flush ? .1 : 0))), O3.clone().multiplyScalar(2.5), capM);
            if (eave) gutter(s, e, bt, ov, out, L3, O3, R0);
          }
          if (!eave) slab(s, band(e, 45), s.th, s.th + 4, [capM, capM], true);   // vēja loksnes metāla josla uz jumta
        });
      });
      RE.forEach((a, i) => RE.slice(i + 1).forEach(b => { if (a.O3.distanceTo(b.O3) > .01 || Math.hypot(a.lo.x - b.lo.x, a.lo.z - b.lo.z) > 250 || Math.abs(a.lo.y - b.lo.y) > 150) return;   // vēja dēļu galu starpa pie kores
        const m2 = hexa([a.lo, b.lo, b.hi, a.hi], a.O3.clone().multiplyScalar(a.bt), a.tex, a.uv); m2.userData.noEdge = true; m2.userData.flushN = [a.O3.x, a.O3.z]; }));
    }
    // ---------- logs kā realitātē: aplodas ārpusē, ailas odere, rāmis, dalījumi (imposti), vērtnes, bīdāmie spārni, rokturi, dubultā stikla pakete ----------
    // dziļumi d mērīti no sienas ārējās virsmas uz iekšu: odere 0..120, rāmis 120..190, stikli 140..144 un 160..164, distancētājs 144..160
    function windowDetail(g, T, grp, frameM, glassM, picks, revM, facade, w, steelM) {
      const upv = new THREE.Vector3(0, 1, 0), ni = new THREE.Vector3(g.n[0], 0, g.n[1]).normalize();
      const uR = new THREE.Vector3().crossVectors(upv, ni).normalize();
      const F = g.pts.map(T3).map(p => p.addScaledVector(ni, -T / 2)), at = (p, d) => p.clone().addScaledVector(ni, d);
      const spM = new THREE.MeshLambertMaterial({ color: "#1b1d1f", side: THREE.DoubleSide });
      const hdlM = steelM || new THREE.MeshLambertMaterial({ color: "#c9cdd1", side: THREE.DoubleSide });
      const ring = (w0, d0, d1, mat, inset) => ringMesh(F.map(p => p.clone().addScaledVector(ni, d0)), ni, -inset, -(inset + w0), d1 - d0, mat, grp);
      { const rm = ringMesh(F.map(p => p.clone()), ni, -1, -20, 120, revM || frameM, grp, -1, -1);   // ailas odere (bez apakšas): aplodu tonī vai fasādes dēļi (projekts.logu_odere)
        if (facade) revealUV(rm, ni);
        const low = F.slice().sort((p, q) => p.y - q.y).slice(0, 2); if (Math.abs(low[0].y - low[1].y) < 2) {   // ailas apakšējā palodze vienmēr loga rāmja tonī
          const t = low[1].clone().sub(low[0]), L = t.length(); t.normalize(); const bxm = new THREE.Mesh(new THREE.BoxGeometry(L, 19, 120), frameM);
          bxm.applyMatrix4(new THREE.Matrix4().makeBasis(t, upv, ni).setPosition(low[0].clone().add(low[1]).multiplyScalar(.5).addScaledVector(upv, 9.5).addScaledVector(ni, 60))); grp.add(bxm); } }
      // pārbauda, vai aila ir taisnstūris (visiem parastajiem un taisnstūra mansarda logiem)
      const us = F.map(p => p.dot(uR)), vs = F.map(p => p.y), uMin = Math.min(...us), uMax = Math.max(...us), vMin = Math.min(...vs), vMax = Math.max(...vs);
      const W = uMax - uMin, H = vMax - vMin;
      const isRect = F.length === 4 && W > 80 && H > 80 && F.every(p => (Math.abs(p.dot(uR) - uMin) < 2 || Math.abs(p.dot(uR) - uMax) < 2) && (Math.abs(p.y - vMin) < 2 || Math.abs(p.y - vMax) < 2));
      const O = F[0].clone().addScaledVector(uR, uMin - F[0].dot(uR)).addScaledVector(upv, vMin - F[0].y);
      const bx = (u0, v0, bw, bh, d0, d1, mt, noEdge) => {
        if (bw < 1 || bh < 1 || d1 - d0 < 1) return null;
        const me = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, d1 - d0), mt);
        me.applyMatrix4(new THREE.Matrix4().makeBasis(uR, upv, ni).setPosition(O.clone().addScaledVector(uR, u0 + bw / 2).addScaledVector(upv, v0 + bh / 2).addScaledVector(ni, (d0 + d1) / 2)));
        if (noEdge) me.userData.noEdge = true;
        grp.add(me); return me;
      };
      const rectFrame = (u0, v0, u1, v1, fw, d0, d1, mt, botFw) => {
        const bf = botFw != null ? botFw : fw;
        if (u1 - u0 <= fw * 2 + 4 || v1 - v0 <= fw + bf + 4) return;
        bx(u0, v0, fw, v1 - v0, d0, d1, mt);
        bx(u1 - fw, v0, fw, v1 - v0, d0, d1, mt);
        bx(u0 + fw, v0, u1 - u0 - 2 * fw, bf, d0, d1, mt);
        bx(u0 + fw, v1 - fw, u1 - u0 - 2 * fw, fw, d0, d1, mt);
      };
      const glassRect = (u0, v0, u1, v1, dA, dB, addPick) => {
        if (u1 - u0 < 10 || v1 - v0 < 10) return;
        const gm = glassM.clone(); gm.opacity = .36; gm.depthWrite = false;
        const me = new THREE.Mesh(new THREE.PlaneGeometry(u1 - u0, v1 - v0), gm);
        me.applyMatrix4(new THREE.Matrix4().makeBasis(uR, upv, ni).setPosition(O.clone().addScaledVector(uR, (u0 + u1) / 2).addScaledVector(upv, (v0 + v1) / 2).addScaledVector(ni, dA + 2)));
        me.userData.noEdge = true;
        if (addPick) { me.userData.ref = g.ref; picks.push(me); }
        grp.add(me);
        { const PJ_ = (typeof model !== "undefined" && model && model.projekts) || {}, ns = Math.round(w && w.sprosi != null ? +w.sprosi : (+PJ_.win_sprosi || 0));   // [MM] šprosi: horizontālas līstes pāri stiklam
          if (ns > 1) for (let q = 1; q < ns; q++) { const vq = v0 + (v1 - v0) * q / ns; bx(u0, vq - 14, u1 - u0, 28, dA - 22, dA + 2, frameM); }
          const nv = Math.round(w && w.sprosiV != null ? +w.sprosiV : (+PJ_.win_sprosiV || 0));   // vertikālie šprosi
          if (nv > 1) for (let q = 1; q < nv; q++) { const uq = u0 + (u1 - u0) * q / nv; bx(uq - 14, v0, 28, v1 - v0, dA - 22, dA + 2, frameM); } }
      };
      const handleIn = (ux, vy, horiz, dIn) => {   // loga rokturis iekšpusē (rozete + svira)
        bx(ux - 13, vy - 30, 26, 60, dIn, dIn + 8, hdlM, true);
        bx(ux - 6, vy - 6, 12, 12, dIn + 8, dIn + 30, hdlM, true);
        if (horiz) bx(ux - 55, vy - 7, 110, 14, dIn + 24, dIn + 36, hdlM, true);
        else bx(ux - 7, vy - 105, 14, 112, dIn + 24, dIn + 36, hdlM, true);
      };
      if (isRect) {
        const FW = 52;
        rectFrame(0, 0, W, H, FW, 120, 190, frameM);   // ārējais rāmis 52 × 70
        if (vMin > 120 && T > 195) {   // iekšējā baltā palodze logiem ar palodzes augstumu > 120 mm
          const sillInM = new THREE.MeshLambertMaterial({ color: "#f2efe9", side: THREE.DoubleSide });
          bx(-20, -20, W + 40, 20, 188, T + 26, sillInM);
        }
        // nosaka daļas (w.parts, casement2, slide2 vai viena daļa)
        const planDir = Math.abs(ni.z) > .5 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
        const uFlip = uR.dot(planDir) < 0;
        let parts = null, isSlide = false;
        if (w && w.parts && w.parts.length > 1) {
          const sum = w.parts.reduce((s, q) => s + (+q.len || 0), 0) || W;
          parts = w.parts.map(q => ({ f: (+q.len || W / w.parts.length) / sum, kind: q.kind || "fixed", hinge: q.hinge || "l" }));
          if (uFlip) parts.reverse();
        } else if (w && w.kind === "casement2") {
          parts = [{ f: .5, kind: "tilt", hinge: "l" }, { f: .5, kind: "tilt", hinge: "r" }];
        } else if (w && /^slide/.test(w.kind || "")) {
          isSlide = true;
        } else {
          const kd = (w && w.kind) || (g.ref && g.ref.k === "gwin" ? "fixed" : "fixed");
          const hg = w && w.hinge === "e" ? "r" : "l";
          parts = [{ f: 1, kind: kd, hinge: hg }];
        }
        const inU0 = FW, inU1 = W - FW, inV0 = FW, inV1 = H - FW, inW = inU1 - inU0;
        if (isSlide && inW > 300) {
          // bīdāmais divdaļu logs/durvis: 2 dažāda dziļuma vērtnes ar pārlaidumu centrā, sliedes un vertikāls rokturis
          const mid = (inU0 + inU1) / 2, ovl = 24, sw = 48;
          bx(inU0, inV0, inW, 10, 124, 188, hdlM, true);   // apakšējā sliede
          bx(inU0, inV1 - 10, inW, 10, 124, 188, hdlM, true);   // augšējā vadotne
          // 1. vērtne (ārējā plakne d=126..160)
          rectFrame(inU0, inV0 + 4, mid + ovl, inV1 - 4, sw, 126, 160, frameM, 56);
          rectFrame(inU0 + sw, inV0 + 60, mid + ovl - sw, inV1 - 4 - sw, 10, 137, 149, spM);
          glassRect(inU0 + sw, inV0 + 60, mid + ovl - sw, inV1 - 4 - sw, 134, 148, true);
          // 2. vērtne (iekšējā plakne d=156..190) — dziļuma pakāpe skaidri redzama no ārpuses
          rectFrame(mid - ovl, inV0 + 4, inU1, inV1 - 4, sw, 156, 190, frameM, 56);
          rectFrame(mid - ovl + sw, inV0 + 60, inU1 - sw, inV1 - 4 - sw, 10, 167, 179, spM);
          glassRect(mid - ovl + sw, inV0 + 60, inU1 - sw, inV1 - 4 - sw, 164, 178, true);
          // bīdāmās vērtnes vertikālais rokturis (redzams no abām pusēm)
          const hx = inU1 - sw / 2, hy = Math.min(inV1 - 240, Math.max(inV0 + 240, 1050 - vMin));
          bx(hx - 10, hy - 130, 20, 260, 146, 156, hdlM, true);
          bx(hx - 10, hy - 130, 20, 260, 190, 212, hdlM, true);
        } else {
          const MW = 56, nP = parts.length;
          let uCur = inU0;
          parts.forEach((pt, idx) => {
            const pW = idx === nP - 1 ? (inU1 - uCur) : Math.round(inW * pt.f);
            const uA = uCur + (idx > 0 ? MW / 2 : 0), uB = uCur + pW - (idx < nP - 1 ? MW / 2 : 0);
            if (idx > 0) {   // vertikālais dalījuma statnis (imposts) pilnā dziļumā
              bx(uCur - MW / 2, inV0, MW, inV1 - inV0, 122, 188, frameM);
            }
            const isOpen = ["turn", "tilt", "hopper"].includes(pt.kind);
            if (isOpen && uB - uA > 120 && inV1 - inV0 > 120) {
              const SW = 40, gap = 2;
              rectFrame(uA + gap, inV0 + gap, uB - gap, inV1 - gap, SW, 128, 186, frameM);   // veramā vērtne ar ēnas šuvi
              rectFrame(uA + gap + SW, inV0 + gap + SW, uB - gap - SW, inV1 - gap - SW, 12, 144, 160, spM);
              glassRect(uA + gap + SW, inV0 + gap + SW, uB - gap - SW, inV1 - gap - SW, 140, 160, true);
              if (pt.kind === "hopper") handleIn((uA + uB) / 2, inV1 - gap - SW / 2, true, 186);
              else handleIn(pt.hinge === "l" ? (uB - gap - SW / 2) : (uA + gap + SW / 2), (inV0 + inV1) / 2, false, 186);
            } else {
              const BW = 16;   // neveramā daļa: šaurāka stikla līste bez biezās vērtnes
              rectFrame(uA, inV0, uB, inV1, BW, 134, 178, frameM);
              rectFrame(uA + BW, inV0 + BW, uB - BW, inV1 - BW, 12, 144, 160, spM);
              glassRect(uA + BW, inV0 + BW, uB - BW, inV1 - BW, 140, 160, true);
            }
            uCur += pW;
          });
        }
        return;
      }
      // slīpais / piecstūra / trijstūra frontona logs: neverams rāmis 46 mm + vienota gaiši zila stikla pakete (tā pati orientācija un tonis kā parastajiem logiem)
      ring(46, 120, 190, frameM, 0);
      if (H > 260) ring(12, 144, 160, spM, 46);
      {
        const q2 = F.map(p => [p.clone().sub(O).dot(uR), p.y - O.y]);
        const pArea = pp => pp.reduce((s, a, i) => { const b = pp[(i + 1) % pp.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0);
        const ins = offPoly(q2, q2.map(() => -42));
        const gPts = (pArea(ins) * pArea(q2) > 100) ? ins : q2;
        const sh = new THREE.Shape(gPts.map(p => new THREE.Vector2(p[0], p[1])));
        [142, 160].forEach((d, k) => {   // [MM] divas stikla kārtas kā parastajiem logiem (dubultā pakete), lai tonis ir tāds pats
          const gm = glassM.clone(); gm.opacity = .36; gm.depthWrite = false;
          const me = new THREE.Mesh(new THREE.ShapeGeometry(sh), gm);
          me.applyMatrix4(new THREE.Matrix4().makeBasis(uR, upv, ni).setPosition(O.clone().addScaledVector(ni, d)));
          me.userData.noEdge = true; if (!k) { me.userData.ref = g.ref; picks.push(me); } grp.add(me);
        });
      }
    }
    // ---------- iekštelpas: ozola grīda telpās, iekšdurvis ar kārbām un rokturiem, mansarda margas ----------
    function buildInterior3D(m, grp, mat, roofZ) {
      const oakTex = stripeTex(480, 4, .18, .06);
      const floorM = new THREE.MeshLambertMaterial({ color: "#d4be9e", map: oakTex, side: THREE.DoubleSide });
      const doorFrameM = mat("#e8e4dc"), doorLeafM = mat("#f2efe8"), hdlM = mat("#b8bec4"), railM = mat("#c6a478");
      const addFloor = (rooms, z) => (rooms || []).filter(rm => !rm.void).flatMap(rm => rm.r || []).forEach(([x, y, w, h]) => {
        if (w < 10 || h < 10) return;
        const me = new THREE.Mesh(new THREE.BoxGeometry(w, 8, h), floorM);
        me.position.set(x + w / 2, z + 4, y + h / 2); me.userData.noEdge = true; grp.add(me);
      });
      addFloor(m.rooms, 0);
      const H2 = m.loft && m.loft.level ? +m.loft.level : (m.ceiling || 2200) + 164.5;
      if (m.loft) addFloor(m.loft.rooms, H2);
      // iekšdurvis (visas durvis, kas nav ārdurvis)
      const poly = (m.poly && m.poly.length > 2 ? m.poly : [[0, 0], [m.W, 0], [m.W, m.D], [0, m.D]]).map(p => [+p[0], +p[1]]);
      const segD = (px, py, [ax, ay], [bx, by]) => { const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy || 1, u = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l)); return Math.hypot(px - ax - u * dx, py - ay - u * dy); };
      const isExt = d => { const cx = d.o === "h" ? d.x + d.w / 2 : d.x + (+d.th || 195) / 2, cy = d.o === "h" ? d.y + (+d.th || 195) / 2 : d.y + d.w / 2; return poly.some((a, i) => segD(cx, cy, a, poly[(i + 1) % poly.length]) < 240); };
      (m.doors || []).forEach(d => {
        if (d.entry || isExt(d)) return;
        const th = +d.th || 195, dw = +d.w || 800, dh = 2100, H = d.o === "h";
        const dg = new THREE.Group();
        dg.position.set(H ? d.x + dw / 2 : d.x + th / 2, 0, H ? d.y + th / 2 : d.y + dw / 2);
        if (!H) dg.rotation.y = -Math.PI / 2;
        const addB = (x, y, z, bw, bh, bd, mt, ne) => { const me = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mt); me.position.set(x, y, z); if (ne) me.userData.noEdge = true; dg.add(me); };
        // durvju kārba (abi sāni + augša) un apmales
        addB(-dw / 2 + 20, dh / 2, 0, 40, dh, th + 16, doorFrameM);
        addB(dw / 2 - 20, dh / 2, 0, 40, dh, th + 16, doorFrameM);
        addB(0, dh - 20, 0, dw - 80, 40, th + 16, doorFrameM);
        // vērtne + rokturis abās pusēs
        addB(0, (dh - 40) / 2, 0, dw - 84, dh - 44, 42, doorLeafM);
        const hx = d.hinge === "e" ? -(dw / 2 - 105) : (dw / 2 - 105);
        [-1, 1].forEach(s => {
          addB(hx, 1020, s * 25, 44, 44, 8, hdlM, true);
          addB(hx - Math.sign(hx) * 52, 1020, s * 52, 115, 14, 14, hdlM, true);
        });
        grp.add(dg);
      });
      // mansarda margas no loft.furniture (biezās līnijas sw >= 25 pie atvēruma un kāpņu ailas)
      if (m.loft) {
        (m.loft.furniture || []).forEach(f => {
          if (f[0] !== "Ln" || !(f[5] && +f[5].sw >= 25)) return;
          const x0 = +f[1], y0 = +f[2], x1 = +f[3], y1 = +f[4], L = Math.hypot(x1 - x0, y1 - y0);
          if (L < 100) return;
          const ang = Math.atan2(y1 - y0, x1 - x0), n = Math.max(2, Math.round(L / 130));
          for (let i = 0; i <= n; i++) {
            const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, h = Math.min(1000, roofZ(x, y) - H2 - 30);
            if (h < 80) continue;
            const b = new THREE.Mesh(new THREE.BoxGeometry(i === 0 || i === n ? 50 : 28, h, i === 0 || i === n ? 50 : 28), railM);
            b.position.set(x, H2 + h / 2, y); b.rotation.y = -ang; grp.add(b);
          }
          const st = Math.max(2, Math.ceil(L / 200)), pts = [];
          for (let q = 0; q <= st; q++) {
            const t = q / st, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
            pts.push(new THREE.Vector3(x, Math.min(H2 + 1000, roofZ(x, y) - 30), y));
          }
          for (let q = 0; q < st; q++) {
            const a = pts[q], b = pts[q + 1]; if (Math.min(a.y, b.y) - H2 < 80) continue;
            const d3 = b.clone().sub(a), len = d3.length(); if (len < 10) continue;
            const dN = d3.clone().normalize(), up3 = new THREE.Vector3(0, 1, 0), sN = new THREE.Vector3().crossVectors(up3, dN).normalize(), uN = new THREE.Vector3().crossVectors(dN, sN).normalize();
            const rb = new THREE.Mesh(new THREE.BoxGeometry(len + 6, 42, 58), railM);
            rb.applyMatrix4(new THREE.Matrix4().makeBasis(dN, uN, sN).setPosition(a.clone().add(b).multiplyScalar(.5).addScaledVector(up3, -21)));
            grp.add(rb);
          }
        });
      }
    }
    // ---------- 3D mēbeles ar detalizāciju (1. stāvs + mansards; atbilst 2D plāna koordinātām un pagriezieniem) ----------
    function buildFurniture3D(m, grp, mat, roofZ) {
      const M = {
        oak: mat("#c8a67c"), walnut: mat("#9e7952"), white: mat("#f3f1ec"), cab: mat("#e6e2da"),
        fab: mat("#cbc4b8"), fab2: mat("#b4aba0"), fab3: mat("#7d8e98"), pillow: mat("#f7f5f0"),
        duvet: mat("#dcd7cd"), cer: mat("#f8f8f6"), metal: mat("#c5cacf"), dark: mat("#2c3035"),
        hob: mat("#1b1e22"), leaf: mat("#567a4e"), pot: mat("#b57654"),
        glass: mat("#9ec3d4", { transparent: true, opacity: .32, depthWrite: false }),
        mirror: mat("#cfe0e8"),
      };
      const H2 = m.loft && m.loft.level ? +m.loft.level : (m.ceiling || 2200) + 164.5;
      const box = (par, x, y, w, h, z0, z1, mt, ne) => {
        if (w < 1 || h < 1 || z1 - z0 < 1) return null;
        const me = new THREE.Mesh(new THREE.BoxGeometry(w, z1 - z0, h), mt);
        me.position.set(x + w / 2, (z0 + z1) / 2, y + h / 2);
        if (ne) me.userData.noEdge = true;
        par.add(me); return me;
      };
      const cy = (par, cx, cz, r0, r1, z0, z1, mt, seg = 12, ne = true) => {
        if (z1 - z0 < 1) return null;
        const me = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, z1 - z0, seg), mt);
        me.position.set(cx, (z0 + z1) / 2, cz);
        if (ne) me.userData.noEdge = true;
        par.add(me); return me;
      };
      const legs = (par, x, y, w, h, z1, r, ins, mt) => {
        [[x + ins, y + ins], [x + w - ins, y + ins], [x + ins, y + h - ins], [x + w - ins, y + h - ins]].forEach(([px, py]) => cy(par, px, py, r * .85, r, 0, z1, mt, 8));
      };
      // parastais krēsls (3 dizaini: chair1, chair, chair3) centrā (cx, cy), skats uz priekšu pretēji face
      const chair3d = (par, cx, cy0, face, style) => {
        const g = new THREE.Group(); g.position.set(cx, 0, cy0);
        g.rotation.y = { n: 0, s: Math.PI, w: Math.PI / 2, e: -Math.PI / 2 }[face || "n"] || 0;
        legs(g, -190, -180, 380, 360, 440, 16, 24, M.oak);
        box(g, -195, -175, 390, 380, 435, 472, style === 3 ? M.fab : M.oak);
        box(g, -175, -155, 350, 330, 472, 495, M.fab, true);
        if (style === 1) {   // klasisks taisns ar statņiem
          box(g, -190, -195, 30, 36, 440, 840, M.oak);
          box(g, 160, -195, 30, 36, 440, 840, M.oak);
          box(g, -190, -198, 380, 40, 740, 840, M.oak);
          box(g, -160, -190, 320, 26, 580, 640, M.oak);
        } else if (style === 3) {   // puskrēsls ar roku balstiem
          box(g, -205, -205, 410, 50, 472, 760, M.fab2);
          box(g, -215, -195, 44, 280, 472, 670, M.fab2);
          box(g, 171, -195, 44, 280, 472, 670, M.fab2);
        } else {   // standarta izliekts
          box(g, -185, -195, 370, 36, 670, 830, M.oak);
          box(g, -150, -190, 24, 28, 450, 680, M.oak);
          box(g, 126, -190, 24, 28, 450, 680, M.oak);
        }
        par.add(g);
      };
      // virtuves izlietne + krāns 3D (darba virsmā pie z=900)
      const ksink3d = (par, x, y, w, h, kind, o) => {
        const flip = !!(o && o.zav === "l");
        const mx = (u, bw) => flip ? (x + w - (u - x) - bw) : u;
        const mS = 28, deck = 75, by = y + deck, bh = Math.max(180, h - deck - 36), inX = x + mS, inW = Math.max(180, w - 2 * mS), gap = 28;
        box(par, x + 12, y + 18, w - 24, h - 36, 898, 908, M.metal);   // nerūsējošā tērauda rāmis
        const bowl = (bx, bw, sm) => {
          const x0 = mx(bx, bw), hh = sm ? bh * .78 : bh, yy = sm ? by + (bh - hh) * .35 : by;
          box(par, x0, yy, bw, hh, 890, 910, M.dark);
          box(par, x0 + 14, yy + 14, bw - 28, hh - 28, 892, 904, M.metal, true);
        };
        const drain = (dx, dw) => {
          const x0 = mx(dx, dw);
          for (let i = 0; i < 5; i++) box(par, x0 + 14, by + 26 + (bh - 52) * i / 4, dw - 28, 8, 906, 912, M.dark, true);
        };
        let tapX = x + w / 2;
        if (kind === "sink1" || kind === "sink1w") bowl(inX, inW);
        else if (kind === "sink2") { const bw = (inW - gap) / 2; bowl(inX, bw); bowl(inX + bw + gap, bw); }
        else if (kind === "sink15d") { const av = inW - 2 * gap, b1 = av * .42, b2 = av * .22; bowl(inX, b1); bowl(inX + b1 + gap, b2, true); drain(inX + b1 + b2 + 2 * gap, av - b1 - b2); tapX = mx(inX + b1 + gap / 2, 0); }
        else if (kind === "sink2d") { const av = inW - 2 * gap, bw = av * .33; bowl(inX, bw); bowl(inX + bw + gap, bw); drain(inX + 2 * bw + 2 * gap, av - 2 * bw); tapX = mx(inX + bw + gap / 2, 0); }
        else { const av = inW - gap, bw = av * .54; bowl(inX, bw); drain(inX + bw + gap, av - bw); tapX = mx(inX + bw / 2, 0); }
        // maisītājs (krāns): kāja + loks + snīpis + rokturis
        const tapY = y + deck * .52;
        cy(par, tapX, tapY, 22, 18, 905, 930, M.metal);
        cy(par, tapX, tapY, 13, 13, 930, 1180, M.metal);
        box(par, tapX - 10, tapY - 10, 20, 155, 1165, 1188, M.metal, true);
        cy(par, tapX, tapY + 135, 10, 10, 1110, 1170, M.metal);
        box(par, tapX + 12, tapY - 6, 48, 12, 975, 990, M.metal, true);
      };
      const buildOne = (par, f0, zBase, isLoft) => {
        if (!Array.isArray(f0) || !f0.length) return;
        if (f0[0] === "_rot") {
          const piv = new THREE.Group(); piv.position.set(f0[2], 0, f0[3]); piv.rotation.y = -f0[1] * Math.PI / 180;
          const inn = new THREE.Group(); inn.position.set(-f0[2], 0, -f0[3]); piv.add(inn); par.add(piv);
          buildOne(inn, f0[4], zBase, isLoft); return;
        }
        const raw = String(f0[0]), sty = /3$/.test(raw) ? 3 : /1$/.test(raw) ? 1 : 2, t = raw.replace(/[13]$/, "");
        if (t === "bed") {
          const [, x, y, w, h, head = "w"] = f0;
          if (head === "n" || head === "s") {
            const g = new THREE.Group();
            if (head === "n") { g.position.set(x + h, 0, y); g.rotation.y = -Math.PI / 2; }
            else { g.position.set(x, 0, y + w); g.rotation.y = Math.PI / 2; }
            par.add(g); buildOne(g, [raw, 0, 0, w, h, "w"], zBase, isLoft); return;
          }
          const e = head === "e", hx = e ? x + w - 95 : x, hbH = isLoft ? 680 : 960;
          legs(par, x, y, w, h, 140, 22, 45, M.oak);
          box(par, x, y, w, h, 130, 290, M.oak);   // rāmis
          box(par, hx, y - 10, 95, h + 20, 130, hbH, M.fab2);   // galvgalis
          box(par, x + (e ? 20 : 100), y + 25, w - 120, h - 50, 290, 470, M.pillow);   // matracis
          const bx0 = e ? x + 20 : x + 640, bw = w - 660;
          if (bw > 200) {
            box(par, bx0, y + 18, bw, h - 36, 465, 515, M.duvet);   // sega
            const fx = e ? x + 20 : x + w - 420;
            box(par, fx, y + 10, Math.min(380, bw), h - 20, 512, 540, M.fab3);   // pārklājs kājgalī
          }
          const np = h > 1300 ? 2 : 1, ph = (h - 140 - (np - 1) * 50) / np, px = e ? x + w - 530 : x + 130;
          for (let k = 0; k < np; k++) box(par, px, y + 70 + k * (ph + 50), 390, ph, 470, 585, M.pillow);
          return;
        }
        if (t === "nightstand") {
          const [, x, y] = f0;
          legs(par, x, y, 450, 420, 120, 16, 30, M.oak);
          box(par, x, y, 450, 420, 120, 490, M.oak);
          box(par, x + 22, y + 414, 406, 14, 150, 300, M.white);
          box(par, x + 22, y + 414, 406, 14, 315, 465, M.white);
          box(par, x + 170, y + 428, 110, 12, 220, 232, M.metal, true);
          box(par, x + 170, y + 428, 110, 12, 385, 397, M.metal, true);
          cy(par, x + 225, y + 200, 48, 36, 490, 620, M.cer);   // naktslampa
          cy(par, x + 225, y + 200, 105, 82, 600, 760, M.pillow);
          return;
        }
        if (t === "sofa") {
          const [, x, y, w, h, back = "n"] = f0, bs = back === "s";
          legs(par, x, y, w, h, 120, 18, 50, M.oak);
          box(par, x, y, w, h, 120, 290, M.fab2);
          box(par, x, y, 165, h, 290, 630, M.fab2);   // roku balsti
          box(par, x + w - 165, y, 165, h, 290, 630, M.fab2);
          box(par, x + 10, bs ? y + h - 200 : y, w - 20, 200, 290, 810, M.fab2);   // atzveltne
          const n = Math.max(1, Math.round((w - 400) / 700)), cw = (w - 340) / n;
          for (let k = 0; k < n; k++) {
            box(par, x + 170 + k * cw + 6, bs ? y + 10 : y + 205, cw - 12, h - 215, 290, 435, M.fab);
            box(par, x + 170 + k * cw + 14, bs ? y + h - 320 : y + 195, cw - 28, 130, 435, 780, M.fab);
          }
          box(par, x + 195, bs ? y + h - 410 : y + 250, 240, 150, 435, 670, M.fab3);
          return;
        }
        if (t === "sofaL") {
          const [, x, y, w, h, L = 900, side = "r"] = f0, cx = side === "l" ? x : x + w - h, H = h + L;
          box(par, x, y, w, h, 110, 285, M.fab2);
          box(par, cx, y + h, h, L, 110, 285, M.fab2);
          box(par, x, y, w, 195, 285, 800, M.fab2);
          box(par, side === "l" ? x + w - 165 : x, y, 165, h, 285, 620, M.fab2);
          const s0 = side === "l" ? x + h : x + 170, s1 = side === "l" ? x + w - 170 : x + w - h, n = Math.max(1, Math.round((s1 - s0) / 700)), cw = (s1 - s0) / n;
          for (let k = 0; k < n; k++) {
            box(par, s0 + k * cw + 6, y + 200, cw - 12, h - 210, 285, 430, M.fab);
            box(par, s0 + k * cw + 14, y + 190, cw - 28, 125, 430, 770, M.fab);
          }
          box(par, cx + 10, y + 200, h - 20, H - 210, 285, 430, M.fab);
          box(par, cx + 25, y + 190, h - 50, 130, 430, 770, M.fab);
          box(par, cx + 70, y + 260, 240, 140, 430, 650, M.fab3);
          return;
        }
        if (t === "armchair") {
          const [, x, y, sz = 850] = f0, aw = sz * .16, bw = sz * .2;
          legs(par, x, y, sz, sz, 150, 18, 70, M.oak);
          if (sty === 3) {   // apaļais čaulas krēsls
            cy(par, x + sz * .48, y + sz / 2, sz * .4, sz * .42, 150, 430, M.fab, 14);
            box(par, x + sz - bw, y + sz * .14, bw, sz * .72, 300, 780, M.fab2);
            box(par, x + sz * .16, y + sz * .08, sz * .72, aw, 300, 640, M.fab2);
            box(par, x + sz * .16, y + sz * .92 - aw, sz * .72, aw, 300, 640, M.fab2);
          } else {
            box(par, x + 15, y + 15, sz - 30, sz - 30, 150, 300, M.fab2);
            box(par, x + 15, y + 15, sz - 30, aw, 300, 630, M.fab2);
            box(par, x + 15, y + sz - 15 - aw, sz - 30, aw, 300, 630, M.fab2);
            box(par, x + sz - 15 - bw, y + 15 + aw, bw, sz - 30 - 2 * aw, 300, 810, M.fab2);
            box(par, x + 20, y + 20 + aw, sz - 40 - bw, sz - 40 - 2 * aw, 300, 435, M.fab);
            box(par, x + sz - 135 - bw, y + sz * .25, 115, sz * .5, 435, 720, M.fab3);
          }
          return;
        }
        if (t === "chair") { chair3d(par, f0[1], f0[2], f0[3] || "n", sty); return; }
        if (t === "stool") { cy(par, f0[1], f0[2], 145, 165, 0, 450, M.oak, 10); cy(par, f0[1], f0[2], 175, 175, 440, 480, M.fab, 12); return; }
        if (t === "galds") {
          const [, x, y, w, h] = f0;
          legs(par, x, y, w, h, 715, 28, 65, M.oak);
          box(par, x, y, w, h, 715, 755, M.oak);
          if (sty >= 2) {
            const horiz = w >= h, L = horiz ? w : h, n = Math.max(1, Math.floor(L / 600)), st = L / n;
            for (let k = 0; k < n; k++) {
              const u = st * (k + .5);
              if (horiz) { chair3d(par, x + u, y - 260, "n", 2); chair3d(par, x + u, y + h + 260, "s", 2); }
              else { chair3d(par, x - 260, y + u, "w", 2); chair3d(par, x + w + 260, y + u, "e", 2); }
            }
          }
          return;
        }
        if (t === "Ci" && +f0[3] >= 250) {   // apaļš galds
          const [, cx, cy0, r] = f0;
          cy(par, cx, cy0, r * .42, r * .12, 0, 50, M.dark, 14);
          cy(par, cx, cy0, 48, 48, 50, 715, M.oak, 12);
          cy(par, cx, cy0, r, r, 715, 755, M.oak, 20, false);
          return;
        }
        if (t === "wardrobe") {
          const [, x, y, w, h, front = "s"] = f0;
          const Hw = Math.min(2150, roofZ(x + w / 2, y + h / 2) - zBase - 50);
          if (Hw < 400) return;
          box(par, x, y, w, h, 0, 80, M.dark);
          box(par, x, y, w, h, 80, Hw, M.white);
          const horiz = front === "n" || front === "s", L = horiz ? w : h, n = Math.max(2, Math.round(L / 580)), dW = L / n;
          for (let k = 0; k < n; k++) {
            const t0 = k * dW + 5, t1 = (k + 1) * dW - 5;
            if (horiz) {
              const fy = front === "s" ? y + h : y - 16;
              box(par, x + t0, fy, t1 - t0, 16, 86, Hw - 6, M.cab);
              box(par, x + (k % 2 ? t0 + 36 : t1 - 48), front === "s" ? y + h + 16 : y - 34, 12, 18, 920, 1220, M.metal, true);
            } else {
              const fx = front === "e" ? x + w : x - 16;
              box(par, fx, y + t0, 16, t1 - t0, 86, Hw - 6, M.cab);
              box(par, front === "e" ? x + w + 16 : x - 34, y + (k % 2 ? t0 + 36 : t1 - 48), 18, 12, 920, 1220, M.metal, true);
            }
          }
          return;
        }
        if (t === "desk") {
          const [, x, y, w, h] = f0;
          box(par, x, y, 42, h, 0, 715, M.oak);
          box(par, x + w - 42, y, 42, h, 0, 715, M.oak);
          box(par, x + w - 420, y + 30, 380, h - 60, 40, 715, M.white);
          box(par, x, y, w, h, 715, 750, M.oak);
          // monitors uz galda
          box(par, x + w * .5 - 260, y + 130, 520, 26, 860, 1170, M.dark);
          box(par, x + w * .5 - 24, y + 110, 48, 30, 750, 880, M.metal, true);
          box(par, x + w * .5 - 110, y + 80, 220, 120, 750, 765, M.metal, true);
          return;
        }
        if (t === "tv") {
          const [, x, y, diag = 55] = f0, w = Math.round(diag * 25.4 * .8716), vh = Math.round(w * 9 / 16);
          box(par, x + w / 2 - 120, y, 240, 35, 1080 + vh / 2 - 90, 1080 + vh / 2 + 90, M.dark);
          box(par, x, y + 32, w, 36, 1050, 1050 + vh, M.hob);
          return;
        }
        const kitchenRun3d = (host, x, y, w, h, order0, o, zBase, toWorld) => {
          if (w < 20) return;
          const KMOD = { fridge: 600, sink: 800, sink1: 550, sink1w: 700, sink2: 850, sink15d: 950, sink2d: 1150, dish: 600, hob2: 450, hob4: 600 };
          const isCab = k => k === "cab" || /^cab:\d+(?:\.\d+)?$/.test(k);
          const cabW = k => k === "cab" ? 0 : /^cab:(\d+(?:\.\d+)?)$/.test(k) ? +k.slice(4) : -1;
          const order = order0.filter(k => isCab(k) || KMOD[k]);
          const appTot = order.reduce((a, k) => a + (KMOD[k] || 0), 0);
          const fixTot = order.reduce((a, k) => a + (cabW(k) > 0 ? cabW(k) : 0), 0);
          if (!order.includes("cab") && appTot + fixTot < w - 1) order.push("cab");
          const sc = appTot > w ? w / appTot : 1, rem = Math.max(0, w - appTot * sc), scFix = fixTot > rem ? (fixTot > 0 ? rem / fixTot : 0) : 1;
          const left = Math.max(0, rem - fixTot * scFix), ncab = order.filter(q => q === "cab").length || 1;
          let cx = x;
          order.forEach(md => {
            const cw = cabW(md);
            const mw = cw === 0 ? left / ncab : cw > 0 ? cw * scFix : KMOD[md] * sc; if (mw < 20) return;
            if (md === "fridge") {
              box(host, cx + 4, y, mw - 8, h, 0, 2000, M.white);
              box(host, cx + 8, y + h, mw - 16, 18, 20, 740, M.cab);
              box(host, cx + 8, y + h, mw - 16, 18, 755, 1985, M.cab);
              box(host, cx + 36, y + h + 18, 14, 24, 860, 1400, M.metal, true);
            } else {
              box(host, cx, y, mw, h - 45, 0, 100, M.dark);   // cokols
              box(host, cx + 2, y, mw - 4, h - 16, 100, 860, M.cab);   // apakšējais skapītis
              box(host, cx, y, mw, h + 12, 860, 900, M.oak);   // darba virsma
              const nd = Math.max(1, Math.round(mw / 560)), dw = mw / nd;
              for (let k = 0; k < nd; k++) {
                box(host, cx + k * dw + 6, y + h - 16, dw - 12, 18, 108, 852, M.white);
                box(host, cx + k * dw + dw / 2 - 55, y + h + 2, 110, 14, 790, 804, M.metal, true);
              }
              if (/^sink/.test(md)) ksink3d(host, cx, y, mw, h, md, o);
              else if (/^hob/.test(md)) {
                const two = md === "hob2", hw = two ? 300 : 560, hd = 520, hx = cx + (mw - hw) / 2, hy = y + (h - hd) / 2;
                box(host, hx, hy, hw, hd, 900, 912, M.hob);
                const pts = two ? [[.5, .28, 78], [.5, .72, 95]] : [[.28, .28, 92], [.72, .28, 76], [.28, .72, 76], [.72, .72, 92]];
                pts.forEach(([a, b, r]) => cy(host, hx + hw * a, hy + hd * b, r, r, 911, 916, M.dark, 14));
              }
              // augšējie virtuves skapīši (virs darba virsmas)
              const [wx, wy] = toWorld ? toWorld(cx + mw / 2, y + 170) : [cx + mw / 2, y + 170];
              const topZ = Math.min(2120, roofZ(wx, wy) - zBase - 60);
              if (topZ > 1650) {
                box(host, cx + 2, y, mw - 4, 340, 1480, topZ, M.white);
                for (let k = 0; k < nd; k++) box(host, cx + k * dw + 6, y + 340, dw - 12, 16, 1486, topZ - 6, M.cab);
              }
            }
            cx += mw;
          });
        };
        if (t === "kitchen") {
          const [, x, y, w, h, mods = ["sink", "dish", "hob4", "fridge"], o] = f0;
          const KMOD = { fridge: 600, sink: 800, sink1: 550, sink1w: 700, sink2: 850, sink15d: 950, sink2d: 1150, dish: 600, hob2: 450, hob4: 600 };
          const isCab = k => k === "cab" || /^cab:\d+(?:\.\d+)?$/.test(k);
          const sk = mods.find(q => /^sink/.test(q)), hb = mods.find(q => /^hob/.test(q));
          const has = k => mods.find(q => q === k || (k === "hob" && /^hob/.test(q)) || (k === "sink" && /^sink/.test(q)));
          const order = mods.some(isCab) ? mods.filter(k => isCab(k) || KMOD[k]) : ["fridge", "cab", "sink", "dish", "cab", "hob", "cab"].map(k => k === "hob" ? hb : k === "sink" ? sk : k).filter(k => k === "cab" || (k && has(k)));
          kitchenRun3d(par, x, y, w, h, order, o, zBase);
          return;
        }
        if (t === "kitchenL") {
          const [, x, y, w = 2600, h = 600, L = 1800, side = "r", mods = ["fridge", "cab", "sink", "dish", "corner", "cab", "hob4", "cab"], o] = f0;
          const d = Math.min(h, w - 100, L - 100), lenA = Math.max(0, w - d), lenB = Math.max(0, L - d), left = side === "l";
          const arr = Array.isArray(mods) ? mods : ["fridge", "cab", "sink", "dish", "corner", "cab", "hob4", "cab"];
          const ci = arr.indexOf("corner");
          const mA = ci >= 0 ? arr.slice(0, ci) : ["fridge", "cab", arr.find(q => /^sink/.test(q)), arr.includes("dish") ? "dish" : null].filter(Boolean);
          const mB = ci >= 0 ? arr.slice(ci + 1) : ["cab", arr.find(q => /^hob/.test(q)), "cab"].filter(Boolean);
          const cx0 = left ? x : x + w - d;
          // stūra skapītis + L-stūra virsma + augšējais stūra skapītis
          box(par, cx0 + (left ? 0 : 45), y, d - 45, d - 45, 0, 100, M.dark);
          box(par, cx0 + 2, y, d - 4, d - 4, 100, 860, M.cab);
          box(par, left ? cx0 : cx0 - 12, y, d + 12, d + 12, 860, 900, M.oak);
          const topZC = Math.min(2120, roofZ(cx0 + d / 2, y + d / 2) - zBase - 60);
          if (topZC > 1650) {
            box(par, cx0 + 2, y, d - 4, 340, 1480, topZC, M.white);
            box(par, left ? cx0 : cx0 + d - 340, y + 340, 340, d - 342, 1480, topZC, M.white);
          }
          if (left) {
            kitchenRun3d(par, x + d, y, lenA, d, mA.slice().reverse(), o, zBase);
            const gB = new THREE.Group(); gB.position.set(x, 0, y + L); gB.rotation.y = Math.PI / 2; par.add(gB);
            kitchenRun3d(gB, 0, 0, lenB, d, mB.slice().reverse(), o, zBase, (lx, ly) => [x + ly, y + L - lx]);
          } else {
            kitchenRun3d(par, x, y, lenA, d, mA, o, zBase);
            const gB = new THREE.Group(); gB.position.set(x + w, 0, y + d); gB.rotation.y = -Math.PI / 2; par.add(gB);
            kitchenRun3d(gB, 0, 0, lenB, d, mB, o, zBase, (lx, ly) => [x + w - ly, y + d + lx]);
          }
          return;
        }
        if (t === "ksink") { ksink3d(par, f0[1], f0[2], f0[3] || 800, f0[4] || 520, f0[5] || "sink", f0[6]); return; }
        if (t === "toilet") {
          const [, ax, ay, dir, side, kind] = f0, w = side || (dir < 0 ? "s" : "n"), dp = kind === "k" ? 660 : 540;
          const g = new THREE.Group(); g.position.set(ax, 0, ay);
          g.rotation.y = { n: 0, s: Math.PI, w: Math.PI / 2, e: -Math.PI / 2 }[w] || 0;
          box(g, -185, 0, 370, 165, 340, 820, M.cer);   // tvertne / iebūvētā kaste
          box(g, -55, 70, 110, 40, 820, 830, M.metal, true);
          cy(g, 0, dp - 200, 130, 165, 0, 390, M.cer, 14);
          cy(g, 0, dp - 195, 180, 185, 385, 425, M.cer, 16);
          cy(g, 0, dp - 195, 172, 172, 425, 445, M.white, 16);
          par.add(g); return;
        }
        if (t === "basin") {
          const [, x, y, w, h, wall = "n"] = f0;
          box(par, x + 10, y + 10, w - 20, h - 20, 420, 820, M.oak);
          box(par, x, y, w, h, 820, 865, M.cer);
          box(par, x + 55, y + 55, w - 110, h - 110, 850, 870, M.cab, true);
          const cx = x + w / 2, cy0 = y + h / 2, tx = wall === "w" ? x + 46 : wall === "e" ? x + w - 46 : cx, ty = wall === "n" ? y + 46 : wall === "s" ? y + h - 46 : cy0;
          cy(par, tx, ty, 16, 14, 865, 985, M.metal);
          box(par, wall === "e" ? tx - 77 : tx - 8, wall === "s" ? ty - 77 : ty - 8, wall === "w" || wall === "e" ? 85 : 16, wall === "n" || wall === "s" ? 85 : 16, 965, 982, M.metal, true);
          // spogulis pie sienas virs izlietnes
          if (wall === "n" || wall === "s") box(par, x + 20, wall === "n" ? y : y + h - 18, w - 40, 18, 1020, 1780, M.mirror);
          else box(par, wall === "w" ? x : x + w - 18, y + 20, 18, h - 40, 1020, 1780, M.mirror);
          return;
        }
        if (t === "shower") {
          const [, x, y, w, gl = [], d0, o0] = f0, d = +d0 || w, o = o0 && typeof o0 === "object" ? o0 : {};
          box(par, x, y, w, d, 0, 50, M.cer);   // dušas paliktnis
          cy(par, x + w / 2, y + d / 2, 42, 42, 48, 54, M.metal);
          const gH = 2000;
          (gl || []).forEach(s => {
            if (s === "n") { box(par, x, y + 6, w, 10, 50, gH, M.glass, true); box(par, x, y, w, 24, gH - 18, gH, M.dark); }
            if (s === "s") { box(par, x, y + d - 16, w, 10, 50, gH, M.glass, true); box(par, x, y + d - 24, w, 24, gH - 18, gH, M.dark); }
            if (s === "w") { box(par, x + 6, y, 10, d, 50, gH, M.glass, true); box(par, x, y, 24, d, gH - 18, gH, M.dark); }
            if (s === "e") { box(par, x + w - 16, y, 10, d, 50, gH, M.glass, true); box(par, x + w - 24, y, 24, d, gH - 18, gH, M.dark); }
          });
          // maisītājs un lietus dušas galva
          const wl = ["n", "e", "s", "w"].includes(o.siena) ? o.siena : (["n", "w", "e", "s"].find(s => !(gl || []).includes(s)) || "n");
          const hz = wl === "n" || wl === "s", L = hz ? w : d, off = Math.max(-(L / 2 - 140), Math.min(L / 2 - 140, +o.pos || 0));
          const sx = wl === "w" ? x + 28 : wl === "e" ? x + w - 28 : x + w / 2 + off, sy = wl === "n" ? y + 28 : wl === "s" ? y + d - 28 : y + d / 2 + off;
          const nrm = { n: [0, 1], s: [0, -1], w: [1, 0], e: [-1, 0] }[wl];
          box(par, sx - (hz ? 130 : 20), sy - (hz ? 20 : 130), hz ? 260 : 40, hz ? 40 : 260, 1060, 1110, M.metal, true);
          cy(par, sx, sy, 12, 12, 1100, 2060, M.metal);
          box(par, sx - 12 + (nrm[0] < 0 ? -240 : 0), sy - 12 + (nrm[1] < 0 ? -240 : 0), nrm[0] ? 250 : 24, nrm[1] ? 250 : 24, 2040, 2064, M.metal, true);
          cy(par, sx + nrm[0] * 240, sy + nrm[1] * 240, 110, 110, 2010, 2040, M.metal, 14);
          return;
        }
        if (t === "washer") {
          const [, x, y] = f0;
          box(par, x, y, 600, 600, 0, 850, M.white);
          box(par, x + 15, y + 595, 570, 12, 710, 835, M.cab);
          cy(par, x + 300, y + 602, 195, 195, 360, 362, M.dark, 16);
          const door = new THREE.Mesh(new THREE.CylinderGeometry(180, 180, 32, 18), M.dark);
          door.rotation.x = Math.PI / 2; door.position.set(x + 300, 410, y + 602); door.userData.noEdge = true; par.add(door);
          const gl = new THREE.Mesh(new THREE.CylinderGeometry(135, 135, 36, 16), M.glass);
          gl.rotation.x = Math.PI / 2; gl.position.set(x + 300, 410, y + 604); gl.userData.noEdge = true; par.add(gl);
          return;
        }
        if (t === "trepes") {
          const [, x, y, w, h, up = "e", o] = f0, n = o && +o.n > 1 ? +o.n : Math.max(4, Math.round(w / 230)), go = w / n;
          for (let i = 0; i < n; i++) {
            const sx = up === "w" ? x + w - (i + 1) * go : x + i * go, z = (i + 1) * H2 / (n + 1);
            box(par, sx, y + 35, go + 18, h - 70, z - 36, z, M.oak);
          }
          // sānu stieņi
          [y + 20, y + h - 20].forEach(sy => {
            const p0 = new THREE.Vector3(up === "w" ? x + w : x, 0, sy), p1 = new THREE.Vector3(up === "w" ? x : x + w, H2, sy), dv = p1.clone().sub(p0), L = dv.length();
            const me = new THREE.Mesh(new THREE.BoxGeometry(L, 140, 40), M.oak);
            me.position.copy(p0).add(p1).multiplyScalar(.5); me.rotation.z = Math.atan2(dv.y, dv.x); par.add(me);
          });
          return;
        }
        if (t === "mmF") {
          const [, x, y, w, h, k] = f0, cx = x + w / 2, cy0 = y + h / 2, mn = Math.min(w, h);
          if (k === "augs") {
            cy(par, cx, cy0, mn * .28, mn * .34, 0, 340, M.pot, 12);
            cy(par, cx, cy0, mn * .08, mn * .44, 320, 740, M.leaf, 9);
            cy(par, cx, cy0, mn * .38, mn * .14, 640, 1080, M.leaf, 9);
          } else if (k === "boilers") { cy(par, cx, cy0, mn / 2, mn / 2, 1050, 1950, M.white, 16); }
          else if (k === "bkresls") {
            cy(par, cx, cy0, mn * .42, mn * .08, 0, 80, M.dark, 10);
            cy(par, cx, cy0, 26, 26, 80, 440, M.metal, 8);
            cy(par, cx, cy0, mn * .38, mn * .38, 440, 500, M.dark, 14);
            box(par, cx - mn * .34, cy0 - mn * .38, mn * .68, 65, 500, 960, M.dark);
          } else if (k === "vanna") {
            box(par, x, y, w, h, 0, 560, M.cer);
            box(par, x + 70, y + 70, w - 140, h - 140, 520, 565, M.cab, true);
            cy(par, x + 100, cy0, 16, 16, 560, 680, M.metal);
          } else if (k === "vskapis") {
            box(par, x + 10, y + 10, w - 20, h - 20, 380, 820, M.oak);
            box(par, x, y, w, h, 820, 865, M.cer);
            cy(par, cx, y + 44, 15, 13, 865, 980, M.metal);
            box(par, x + 20, y, w - 40, 18, 1020, 1780, M.mirror);
          } else if (k === "kumode") {
            legs(par, x, y, w, h, 100, 18, 35, M.oak);
            box(par, x, y, w, h, 100, 850, M.white);
            for (let r = 0; r < 3; r++) { box(par, x + 16, y + h, w - 32, 16, 120 + r * 240, 345 + r * 240, M.cab); box(par, cx - 60, y + h + 16, 120, 12, 225 + r * 240, 237 + r * 240, M.metal, true); }
          } else if (k === "plaukts") {
            box(par, x, y, 28, h, 0, 1950, M.oak); box(par, x + w - 28, y, 28, h, 0, 1950, M.oak);
            box(par, x, y, w, 18, 0, 1950, M.cab);
            for (let z = 60; z <= 1950; z += 375) box(par, x + 28, y + 18, w - 56, h - 20, z, z + 26, M.oak);
          } else if (k === "kgalds" || k === "kgaldsR") {   // kafijas galdiņš: ozola virsma, kājas, krūze uz apakštases un grāmata
            const R0 = mn / 2, qx = k === "kgalds" ? cx + w * .12 : cx + mn * .08, qz = k === "kgalds" ? cy0 : cy0 - mn * .06;
            if (k === "kgalds") { legs(par, x, y, w, h, 400, 20, 55, M.oak); box(par, x, y, w, h, 400, 440, M.oak); box(par, x + 70, y + 70, w - 140, h - 140, 220, 236, M.oak); box(par, x + w * .16, cy0 - h * .17, w * .22, h * .34, 440, 470, M.cab); box(par, x + w * .16 + 10, cy0 - h * .17 + 8, w * .22 - 20, h * .34 - 16, 470, 478, M.white); }
            else { cy(par, cx, cy0, R0, R0, 400, 440, M.oak, 32); [0, 1, 2].forEach(i => { const a = i * 2.094 + .5; cy(par, cx + Math.cos(a) * R0 * .62, cy0 + Math.sin(a) * R0 * .62, 18, 22, 0, 400, M.oak, 8); }); }
            cy(par, qx, qz, 80, 80, 440, 446, M.white, 20); cy(par, qx, qz, 42, 36, 446, 520, M.white, 16); cy(par, qx, qz, 34, 34, 500, 506, M.dark, 16);
          } else if (k === "zgalds") {
            legs(par, x, y, w, h, 410, 20, 55, M.oak);
            box(par, x, y, w, h, 410, 445, M.oak);
          } else if (k === "tvgalds") {
            legs(par, x, y, w, h, 120, 18, 45, M.oak);
            box(par, x, y, w, h, 120, 480, M.walnut);
            box(par, x + 18, y + h, w - 36, 14, 145, 455, M.cab);
          } else if (k === "ledus") {
            box(par, x, y, w, h, 0, 2000, M.white);
            box(par, x + 28, y + h, 14, 24, 860, 1400, M.metal, true);
          } else if (k === "tmasina" || k === "plits") {
            box(par, x, y, w, h, 0, 860, M.white); box(par, x, y, w, h, 860, 900, k === "plits" ? M.hob : M.oak);
          } else if (k === "kamins" || k === "krasns") {
            box(par, x + 40, y + 40, w - 80, h - 80, 0, 1050, M.dark);
            box(par, x + w * .2, y + h - 42, w * .6, 14, 280, 760, M.hob);
            const top = Math.max(1800, roofZ(cx, cy0) - zBase - 50);
            cy(par, cx, cy0 - h * .15, 78, 78, 1050, top, M.dark, 14);
          } else if (k === "gkatls") {
            box(par, x, y, w, h, 1200, 1920, M.white);
          } else if (k === "pakaramais") {
            box(par, x + 20, cy0 - 15, w - 40, 30, 1650, 1700, M.oak);
            box(par, x + 20, cy0 - 15, 30, 30, 0, 1700, M.dark); box(par, x + w - 50, cy0 - 15, 30, 30, 0, 1700, M.dark);
          } else if (k === "apavi") {
            box(par, x, y, w, h, 0, 460, M.oak); box(par, x + 15, y + 15, w - 30, h - 30, 460, 500, M.fab);
          } else {
            box(par, x, y, w, h, 0, 750, M.oak);
          }
          return;
        }
        // vienkārša virtuves darba virsma (R ~600 mm dziļa 1. stāvā)
        if (t === "R" && !isLoft) {
          const [, x, y, w, h] = f0;
          if ((w >= 550 && w <= 660 && h >= 1000) || (h >= 550 && h <= 660 && w >= 1000)) {
            box(par, x, y, w, h, 0, 100, M.dark);
            box(par, x, y, w, h, 100, 860, M.cab);
            box(par, x, y, w, h, 860, 900, M.oak);
          }
        }
      };
      const g1 = new THREE.Group();
      (m.furniture || []).forEach(f => buildOne(g1, f, 0, false));
      grp.add(g1);
      if (m.loft && m.loft.furniture) {
        const g2 = new THREE.Group(); g2.position.y = H2;
        m.loft.furniture.forEach(f => buildOne(g2, f, H2, true));
        grp.add(g2);
      }
    }
    function buildScene(m) {
      const P = m.projekts || {}, tk = V.tone || lv0(), wallHex = (tk === lv0() && P.sienas_hex) || TONES[tk].sw, frameHex = (tk === lv0() && P.logu_hex) || hexOf(P.logu_tonis || TONES[tk].logi);
      const colOf = (v, fb) => !v ? fb : v === "tonis" ? wallHex : /^#/.test(v) ? v : hexOf(v), casHex = colOf(tk === lv0() && P.aplodas, frameHex), sillHex = colOf(tk === lv0() && P.palodzes, casHex);
      const geo = []; skpRb(m, geo);
      const grp = new THREE.Group(), walls = [], picks = [];
      const mat = (c, o = {}) => new THREE.MeshLambertMaterial(Object.assign({ color: c, side: THREE.DoubleSide }, o));
      const cladTex = (P.apdare_orient === "h" ? stripeTexH : stripeTex)(600, 4, .6, .1), seamTex = stripeTex(500, 1, .35, 0), sideHex = (tk === lv0() && P.fasade_side) || {}, wallM = {};
      const mats = { M_WALL: mat(wallHex), M_INT: mat("#f2efe9"), M_FLOOR: mat(P.pamati === "platne" ? "#9a9a96" : hexOf(P.cokols || "RAL 9005")), M_ROOF: mat("#3c4146", { map: seamTex }), M_STAIR: mat("#c9a77c") };
      const wallMat = sd => wallM[sd] || (wallM[sd] = [mat((sideHex[sd] && sideHex[sd].hex) || wallHex, { map: cladTex, userData: { pbr: P.apdare_orient === "h" ? "cladH" : "clad" } }), mat((sideHex[sd] && sideHex[sd].hex) || wallHex), mats.M_INT]);   // [fasādes plakne ar dēļiem, ailu un galu malas, iekšējā apdare]
      const tag = (q, k) => { q.userData.pbr = k; return q; };   // materiāla loma reālistiskajam skatam (realistisks.js)
      tag(mats.M_ROOF, "roof");
      const frameM = tag(mat(frameHex), "paint"), casM = tag(mat(casHex), "paint"), sillM = tag(mat(sillHex), "sheet"), glassM = mat("#88b2c4", { transparent: true, opacity: .36, emissive: "#3a6073", emissiveIntensity: .38, depthWrite: false }), steelM = tag(mat("#c9cdd1"), "steel");
      const J = m.jumts || {}, pitch = J.pitch ?? 30, tan = Math.tan(pitch * Math.PI / 180), eave = J.eave || 2600;
      const hip = hipOf(m), tanH = hip ? Math.tan(hip * Math.PI / 180) : 0;
      const MZ = monoZ(m), RL = tanH || MZ ? null : roofL(m), roofZ = (x, y) => MZ ? MZ.z(x, y) : RL ? RL.z(x, y) : eave + Math.min(Math.min(y, m.D - y) * tan, hipZ(m, tan, tanH, x));   // MZ: vienslīpu jumts
      const facts = { win: { south: 0, north: 0, east: 0, west: 0 }, door: { south: 0, north: 0, east: 0, west: 0 }, gable: { east: 0, west: 0 } };
      const roofs = [], WT = (geo.find(q => q.k === "s" && q.mat === "M_WALL") || {}).d || 283.5;
      const WL = geo.filter(q => q.k === "s" && q.mat === "M_WALL");
      const wallUV = (sd, p0) => {   // tas pats dēļu raksts kā sienas plaknei (izspiešanas UV): joslas dēļi turpina sienas dēļus
        const cand = WL.filter(q => sideOfN(q.dir) === sd).map(q => { const o = q.outer.map(T3), dir = new THREE.Vector3(q.dir[0], q.dir[2], q.dir[1]).normalize(), b = basis(o, dir); return { O: o[0], u: b.u, v: b.v, n: b.n }; });
        const w = cand.sort((a, b) => Math.abs(p0.clone().sub(a.O).dot(a.n)) - Math.abs(p0.clone().sub(b.O).dot(b.n)))[0];
        return p => w ? [p.clone().sub(w.O).dot(w.u), p.clone().sub(w.O).dot(w.v)] : [p.x, p.y];
      };
      geo.forEach(g => {
        if (g.k === "s" && g.mat === "M_ROOF") { roofs.push(g); return; }
        if (g.k === "s") { const me = extrude(g, g.mat === "M_WALL" ? wallMat(sideOfN(g.dir)) : mats[g.mat] || mats.M_WALL);
          if (g.mat === "M_ROOF" && P.parkare_hex && tk === lv0()) { const sf = extrude(Object.assign({}, g, { d: 18 }), mat(P.parkare_hex)); sf.userData.bk = { k: "ov" }; sf.position.addScaledVector(new THREE.Vector3(g.dir[0], g.dir[2], g.dir[1]).normalize(), -19); grp.add(sf); } /* jumta pārkares apakša savā tonī */
          if (g.mat === "M_WALL") {
            me.userData.wallTop = g.outer.map(T3);
            try { trimShared(me, g, WL); } catch (e) { console.error("trim", e); }
            // ārsienas iekšējā plakne (z = d) gaišā iekštelpu tonī (M_INT), lai caur logiem un iekšpusē redz baltas sienas
            try {
              const gr0 = me.geometry.groups, g0 = gr0 && gr0[0], Pp = me.geometry.attributes.position, half = g0 ? Math.floor(g0.count / 2) : 0;
              if (half > 0) {   // iekšējā plakne beidzas 20 mm pirms stūra un jumta, citādi tās mala spīd cauri fasādei kā gaiša svītra
                let x0 = 1e9, x1 = -1e9, y0 = 1e9; for (let i = half; i < g0.count; i++) { x0 = Math.min(x0, Pp.getX(i)); x1 = Math.max(x1, Pp.getX(i)); y0 = Math.min(y0, Pp.getY(i)); }
                const o3 = g.outer.map(T3), b3 = basis(o3, new THREE.Vector3(g.dir[0], g.dir[2], g.dir[1]).normalize()), C2 = o3.map(p => [p.clone().sub(o3[0]).dot(b3.u), p.clone().sub(o3[0]).dot(b3.v)]);
                for (let i = half; i < g0.count; i++) { const x = Pp.getX(i), y = Pp.getY(i); if (!C2.some(q => Math.abs(q[0] - x) < 1 && Math.abs(q[1] - y) < 1)) continue; Pp.setXY(i, x < x0 + 1 ? x + 20 : x > x1 - 1 ? x - 20 : x, y > y0 + 1 ? y - 20 : y); }
              }
              if (half > 0 && Pp.getZ(0) < g.d * .5 && Pp.getZ(half) > g.d * .5) me.geometry.groups = [{ start: 0, count: half, materialIndex: 0 }, { start: half, count: g0.count - half, materialIndex: 2 }, ...gr0.slice(1)];
            } catch (_) {}
            walls.push(me); me.userData.bk = { k: "fas", side: sideOfN(g.dir) };
          }
          if (g.mat === "M_ROOF") me.userData.bk = { k: "ov" };
          grp.add(me); }
        else if (g.k === "g") {
          { const rsd = sideOf(g.pts, m.W, m.D) || "south", fac = P.logu_odere === "fasade", w = g.ref.k === "win" ? (m.windows || [])[g.ref.i] : g.ref.k === "lwin" ? ((m.loft && m.loft.windows) || [])[g.ref.i] : (m.gableWins || [])[g.ref.i]; windowDetail(g, WT, grp, frameM, glassM, picks, fac ? wallMat(rsd)[0] : casM, fac, w, steelM); }
          const sd = sideOf(g.pts, m.W, m.D); if (sd) { if (g.pts.some(p => p[2] > (m.jumts && m.jumts.eave || 2600) - 400) || g.pts.length > 4) facts.gable[sd] = (facts.gable[sd] || 0) + 1; else facts.win[sd]++; }
        } else if (g.k === "d") {
          const p3 = g.pts.map(T3); { const dm = planeMesh(p3, frameM.clone(), 0); dm.userData.ref = g.ref; picks.push(dm); grp.add(dm); } frameAround(p3, frameM, grp, 90, 100);
          const sd = sideOf(g.pts, m.W, m.D); if (sd) facts.door[sd]++;
        }
      });
      if (roofs.length && !V.noRoof) {
        const poly0 = m.poly && m.poly.length > 2 ? m.poly : [[0, 0], [m.W, 0], [m.W, m.D], [0, m.D]];
        try { roofDetail(roofs, { grp, poly: poly0.map(p => [+p[0], +p[1]]), P, roofM: mats.M_ROOF, th0: roofs[0].d || 300, wallPlain: sd => wallMat(sd)[1], wallTex: sd => wallMat(sd)[0], wallUV, vk: (m.jumts || {}).vejkaste !== false }); }
        catch (e) { console.error("3D jumts:", e); roofs.forEach(g => { const me = extrude(g, mats.M_ROOF); me.userData.bk = { k: "ov" }; grp.add(me); }); }
      }
      { const wg = geo.find(g => g.k === "s" && g.mat === "M_WALL"); try { details(m, geo, grp, mat, frameM, wg ? wg.d : 283.5, { casM, sillM, tk, wallHex, wallTex: sd => wallMat(sd)[0], picks }); } catch (e) { console.error("3D detaļas:", e); } }
      const nExt = grp.children.length;
      try { buildInterior3D(m, grp, mat, roofZ); } catch (e) { console.error("3D iekštelpas:", e); }
      try { buildFurniture3D(m, grp, mat, roofZ); } catch (e) { console.error("3D mēbeles:", e); }
      grp.children.slice(nExt).forEach(o => { o.userData.inner = true; });
      (m.freeWalls || []).forEach(f => { const hh = (m.jumts && m.jumts.eave) || 2600, b = new THREE.Mesh(new THREE.BoxGeometry(f[2], hh, f[3]), mat(wallHex)); b.position.set(f[0] + f[2] / 2, hh / 2, f[1] + f[3] / 2); grp.add(b); });   // brīvās sienas
      // terase
      const te = (m && "terase" in m) ? m.terase : terr(), tr = terraceRect(m);
      if (tr && te) {
        const [x0, y0, x1, y1] = tr, h = 275, topZ = -25, bt = boardsTex();
        bt.repeat.set((x1 - x0) / 1000, (y1 - y0) / 1000); if (te.side === "east" || te.side === "west") bt.rotation = Math.PI / 2;
        const top = new THREE.MeshLambertMaterial({ map: bt }), side = new THREE.MeshLambertMaterial({ color: "#383e42" });
        const box = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, h, y1 - y0), [side, side, top, side, side, side]);
        box.position.set((x0 + x1) / 2, topZ - h / 2, (y0 + y1) / 2); box.userData.terExport = true; grp.add(box);
      }
      // terases jumts (viena slīpuma; pilns vai tikai spāres) + stabi
      const R = tr && te && te.roof;
      if (R && R.mode) {
        const t = te, dp = +t.depth || 1100, ov = 250, L = (tr[2] - tr[0]) + 2 * ov, hw = +R.h || 2500, sl = Math.max(2, Math.min(35, +R.sl || 10)) * Math.PI / 180, th = +R.th || 200;
        const run = dp + ov, dh = run * Math.tan(sl), len = Math.hypot(run, dh), ho = hw - dh;
        const side = t.side, lateral = (side === "south" || side === "north") ? [(tr[0] + tr[2]) / 2, side === "south" ? D0(m) : 0] : [side === "east" ? m.W : 0, (tr[1] + tr[3]) / 2];
        const yaw = { south: 0, north: Math.PI, east: Math.PI / 2, west: -Math.PI / 2 }[side];
        const lat = (side === "south" || side === "north") ? (tr[2] - tr[0]) : (tr[3] - tr[1]), Lm = lat + 2 * ov;
        const rg = new THREE.Group(); rg.position.set(lateral[0], 0, lateral[1]); rg.rotation.y = yaw; rg.userData.terExport = true;
        const rm = mats.M_ROOF, wood = mat("#b89868");
        if (R.mode === "pilns") {
          const sb = new THREE.Mesh(new THREE.BoxGeometry(Lm, 40, len), rm); sb.position.set(0, hw - dh / 2, run / 2); sb.rotation.x = Math.atan2(dh, run); rg.add(sb);
          const fb = new THREE.Mesh(new THREE.BoxGeometry(Lm, th, 40), wood); fb.position.set(0, ho - th / 2, run); rg.add(fb);
        }
        const sp = new THREE.Group();
        const n = Math.max(2, Math.round(Lm / 600) + 1), step = Lm / (n - 1);
        for (let i = 0; i < n; i++) { const r = new THREE.Mesh(new THREE.BoxGeometry(60, th, len), wood); r.position.set(-Lm / 2 + i * step, hw - dh / 2 - (R.mode === "pilns" ? th / 2 + 20 : 0), run / 2); r.rotation.x = Math.atan2(dh, run); sp.add(r); }
        rg.add(sp);
        const bm2 = new THREE.Mesh(new THREE.BoxGeometry(Lm, th, 60), wood); bm2.position.set(0, ho - th / 2, run); if (R.mode !== "pilns") rg.add(bm2);
        const pn = Math.max(2, Math.ceil(lat / 3000) + 1), ps = lat / (pn - 1);
        for (let i = 0; i < pn; i++) { const ph = ho - th - 25; const po = new THREE.Mesh(new THREE.BoxGeometry(140, ph, 140), wood); po.position.set(-lat / 2 + i * ps, -25 + ph / 2, dp - 100); rg.add(po); }
        grp.add(rg);
      }
      // zeme
      const gr = new THREE.Mesh(new THREE.PlaneGeometry(900000, 900000), new THREE.MeshLambertMaterial({ color: "#939c84" }));
      gr.rotation.x = -Math.PI / 2; gr.position.y = -301; grp.add(gr);
      grp.traverse(o => { if (o.isMesh && o !== gr && !(o.material && o.material.transparent)) { o.castShadow = true; o.receiveShadow = true; } }); gr.receiveShadow = true;
      // SketchUp stila malas: smalka melna līnija visai ģeometrijai (leņķis > 25°); virsmas nobīdītas, lai līnijas nemirgo
      { const edgeM = new THREE.LineBasicMaterial({ color: "#0b0d0e" }), ms = [];
        grp.traverse(o => { if (o.isMesh && o !== gr && o.geometry && !(o.material && !Array.isArray(o.material) && o.material.transparent)) ms.push(o); });
        // terašu kontūru malas un ārējās normāles: ja 2 terases satiekas ar ārējo malu, sānu detaļu atdalīšanas līniju un kopējo šuvi nerāda
        const terIn = (pt, pl) => { let c = false; for (let i = 0, j = pl.length - 1; i < pl.length; j = i++) { const a = pl[i], b = pl[j]; if ((a[1] > pt[1]) !== (b[1] > pt[1]) && pt[0] < (b[0] - a[0]) * (pt[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
        const terDist = (pt, pl) => { let d = 1e9; for (let i = 0; i < pl.length; i++) { const a = pl[i], b = pl[(i + 1) % pl.length], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((pt[0] - a[0]) * dx + (pt[1] - a[1]) * dy) / l2)); d = Math.min(d, Math.hypot(pt[0] - a[0] - dx * t, pt[1] - a[1] - dy * t)); } return d; };
        const ters = ms.filter(o => o.userData.ter).map(o => {
          const td = o.userData.ter, pl = td.pl; let ar = 0;
          for (let i = 0; i < pl.length; i++) { const a = pl[i], b = pl[(i + 1) % pl.length]; ar += a[0] * b[1] - b[0] * a[1]; }
          const sg = ar >= 0 ? 1 : -1, edges = [];
          for (let i = 0; i < pl.length; i++) { const a = pl[i], b = pl[(i + 1) % pl.length], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy); if (L < 1) continue; edges.push({ a, b, dx: dx / L, dy: dy / L, L, nx: sg * dy / L, ny: -sg * dx / L }); }
          return { td, pl, top: td.top, th: td.th, edges };
        });
        ms.forEach(o => { (Array.isArray(o.material) ? o.material : [o.material]).forEach(q => { q.polygonOffset = true; q.polygonOffsetFactor = 1; q.polygonOffsetUnits = 1; });
          if (o.userData.noEdge) return;
          let eg = new THREE.EdgesGeometry(o.geometry, 25);
          if (o.userData.ter && ters.length > 1) {
            const cur = ters.find(t => t.td === o.userData.ter), oth = ters.filter(t => t !== cur && Math.abs(t.top - cur.top) < 5 && Math.abs(t.th - cur.th) < 5);
            if (cur && oth.length) {
              o.updateMatrix(); const invM = o.matrix.clone().invert(), ep = eg.attributes.position, keep = [], a = new THREE.Vector3(), b = new THREE.Vector3(), w0 = new THREE.Vector3(), w1 = new THREE.Vector3();
              const ptOnEdge = (p, e) => { const t = (p[0] - e.a[0]) * e.dx + (p[1] - e.a[1]) * e.dy, d = Math.abs((p[0] - e.a[0]) * e.nx + (p[1] - e.a[1]) * e.ny); return d < 5 && t >= -5 && t <= e.L + 5 ? t : null; };
              for (let i = 0; i < ep.count; i += 2) {
                a.fromBufferAttribute(ep, i).applyMatrix4(o.matrix); b.fromBufferAttribute(ep, i + 1).applyMatrix4(o.matrix);
                const dHor = Math.hypot(a.x - b.x, a.z - b.z), dVer = Math.abs(a.y - b.y);
                if (dHor < 2 && dVer > 5) {   // vertikāla sānu šķautne: ja blakus terase turpina to pašu ārējo plakni (vai punkts iekšā), līniju nerāda
                  const p = [a.x, a.z], inc = cur.edges.filter(e => Math.hypot(p[0] - e.a[0], p[1] - e.a[1]) < 5 || Math.hypot(p[0] - e.b[0], p[1] - e.b[1]) < 5);
                  let drop = false;
                  for (const B of oth) {
                    if (terIn(p, B.pl) && terDist(p, B.pl) > 2) { drop = true; break; }
                    for (const ea of inc) {
                      const da = Math.hypot(p[0] - ea.a[0], p[1] - ea.a[1]) < 5 ? [ea.dx, ea.dy] : [-ea.dx, -ea.dy];
                      for (const eb of B.edges) {
                        if (ea.nx * eb.nx + ea.ny * eb.ny < .99) continue;
                        const t = ptOnEdge(p, eb); if (t == null) continue;
                        if (t > 5 && t < eb.L - 5) { drop = true; break; }
                        const db = t <= 5 ? [eb.dx, eb.dy] : [-eb.dx, -eb.dy];
                        if (da[0] * db[0] + da[1] * db[1] < -.99) { drop = true; break; }
                      }
                      if (drop) break;
                    }
                    if (drop) break;
                  }
                  if (!drop) keep.push(ep.getX(i), ep.getY(i), ep.getZ(i), ep.getX(i + 1), ep.getY(i + 1), ep.getZ(i + 1));
                } else if (dVer < 2 && dHor > 2) {   // horizontāla mala (augša/apakša): izgriež posmus, kas sakrīt ar blakus terases kopējo šuvi vai atrodas tās iekšpusē
                  const p0 = [a.x, a.z], ux = (b.x - a.x) / dHor, uz = (b.z - a.z) / dHor, nx = -uz, nz = ux, cuts = [];
                  const splitT = [0, dHor];
                  for (const B of oth) {
                    for (const eb of B.edges) {
                      const d0 = Math.abs((eb.a[0] - p0[0]) * nx + (eb.a[1] - p0[1]) * nz), d1 = Math.abs((eb.b[0] - p0[0]) * nx + (eb.b[1] - p0[1]) * nz);
                      if (d0 < 5 && d1 < 5) {
                        const tA = (eb.a[0] - p0[0]) * ux + (eb.a[1] - p0[1]) * uz, tB = (eb.b[0] - p0[0]) * ux + (eb.b[1] - p0[1]) * uz;
                        const s0 = Math.max(0, Math.min(tA, tB)), s1 = Math.min(dHor, Math.max(tA, tB));
                        if (s1 - s0 > 2) {
                          const tm = (s0 + s1) / 2, mx = p0[0] + ux * tm, mz = p0[1] + uz * tm;
                          const q1 = [mx + nx * 8, mz + nz * 8], q2 = [mx - nx * 8, mz - nz * 8];
                          if ((terIn(q1, cur.pl) && terIn(q2, B.pl)) || (terIn(q2, cur.pl) && terIn(q1, B.pl))) cuts.push([s0, s1]);
                          else { splitT.push(s0, s1); }
                        }
                      } else {
                        const den = ux * eb.dy - uz * eb.dx;
                        if (Math.abs(den) > 1e-6) {
                          const t = ((eb.a[0] - p0[0]) * eb.dy - (eb.a[1] - p0[1]) * eb.dx) / den;
                          const u = ((eb.a[0] - p0[0]) * uz - (eb.a[1] - p0[1]) * ux) / den;
                          if (t > 2 && t < dHor - 2 && u >= -2 && u <= eb.L + 2) splitT.push(t);
                        }
                      }
                    }
                  }
                  splitT.sort((x, y) => x - y);
                  for (let k = 0; k + 1 < splitT.length; k++) {
                    const s0 = splitT[k], s1 = splitT[k + 1]; if (s1 - s0 <= 2) continue;
                    const tm = (s0 + s1) / 2, mp = [p0[0] + ux * tm, p0[1] + uz * tm];
                    if (oth.some(B => terIn(mp, B.pl) && terDist(mp, B.pl) > 2)) cuts.push([s0, s1]);
                  }
                  let segs = [[0, dHor]];
                  for (const [c0, c1] of cuts) {
                    const next = [];
                    for (const [r0, r1] of segs) {
                      if (c1 <= r0 + 1 || c0 >= r1 - 1) next.push([r0, r1]);
                      else { if (c0 > r0 + 2) next.push([r0, c0]); if (c1 < r1 - 2) next.push([c1, r1]); }
                    }
                    segs = next;
                  }
                  for (const [r0, r1] of segs) {
                    if (r1 - r0 <= 2) continue;
                    w0.lerpVectors(a, b, r0 / dHor).applyMatrix4(invM); w1.lerpVectors(a, b, r1 / dHor).applyMatrix4(invM);
                    keep.push(w0.x, w0.y, w0.z, w1.x, w1.y, w1.z);
                  }
                } else {
                  keep.push(ep.getX(i), ep.getY(i), ep.getZ(i), ep.getX(i + 1), ep.getY(i + 1), ep.getZ(i + 1));
                }
              }
              eg = new THREE.BufferGeometry(); eg.setAttribute("position", new THREE.Float32BufferAttribute(keep, 3));
            }
          }
          if (o.userData.wallTop && grp.userData.noSeam) {   // sienas augšmala sakrīt ar vagondēļa joslu tajā pašā plaknē: šuves līniju nerāda
            o.updateMatrix(); const ep = eg.attributes.position, WT2 = o.userData.wallTop, keep = [], a = new THREE.Vector3(), b = new THREE.Vector3();
            const dseg = (p, q, r) => { const d = q.clone().sub(p), t = Math.max(0, Math.min(1, r.clone().sub(p).dot(d) / (d.lengthSq() || 1))); return r.distanceTo(p.clone().addScaledVector(d, t)); };
            for (let i = 0; i < ep.count; i += 2) { a.fromBufferAttribute(ep, i).applyMatrix4(o.matrix); b.fromBufferAttribute(ep, i + 1).applyMatrix4(o.matrix); let drop = false;
              WT2.forEach((p, k) => { const q = WT2[(k + 1) % WT2.length]; if (Math.min(p.y, q.y) < 50 || Math.abs(p.y - q.y) < 1 && p.y < 50) return; if (Math.hypot(q.x - p.x, q.z - p.z) < 5) return; if (dseg(p, q, a) < 3 && dseg(p, q, b) < 3) drop = true; });
              if (!drop) keep.push(ep.getX(i), ep.getY(i), ep.getZ(i), ep.getX(i + 1), ep.getY(i + 1), ep.getZ(i + 1)); }
            eg = new THREE.BufferGeometry(); eg.setAttribute("position", new THREE.Float32BufferAttribute(keep, 3)); }
          if (o.userData.oth) { o.updateMatrix(); const ep = eg.attributes.position, keep = [], a = new THREE.Vector3(), b = new THREE.Vector3(), mid = new THREE.Vector3();   // līnijas uz blakus sienas plaknes, ar tās kontūras iekšpusē, nerāda
            const dist2 = (p, poly) => { let d = 1e9; poly.forEach((q, i) => { const r = poly[(i + 1) % poly.length], dx = r[0] - q[0], dy = r[1] - q[1], l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((p[0] - q[0]) * dx + (p[1] - q[1]) * dy) / l2)); d = Math.min(d, Math.hypot(p[0] - q[0] - dx * t, p[1] - q[1] - dy * t)); }); return d; };
            const inside = (pt, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a2 = poly[i], b2 = poly[j]; if ((a2[1] > pt[1]) !== (b2[1] > pt[1]) && pt[0] < (b2[0] - a2[0]) * (pt[1] - a2[1]) / (b2[1] - a2[1]) + a2[0]) c = !c; } return c; };
            for (let i = 0; i < ep.count; i += 2) { a.fromBufferAttribute(ep, i).applyMatrix4(o.matrix); b.fromBufferAttribute(ep, i + 1).applyMatrix4(o.matrix); mid.copy(a).add(b).multiplyScalar(.5); let drop = false;
              o.userData.oth.forEach(w => { if (drop) return; const dd = mid.clone().sub(w.O).dot(w.nn), pa = a.clone().sub(w.O).dot(w.nn), pb = b.clone().sub(w.O).dot(w.nn); if (Math.abs(pa - pb) > 1) return; if (Math.abs(dd) > 1 && Math.abs(dd - w.q.d) > 1 && Math.abs(dd + w.q.d) > 1) return; const p2 = [mid.clone().sub(w.O).dot(w.b.u), mid.clone().sub(w.O).dot(w.b.v)]; if (inside(p2, w.p2) && dist2(p2, w.p2) > 3) drop = true; });
              if (!drop) keep.push(ep.getX(i), ep.getY(i), ep.getZ(i), ep.getX(i + 1), ep.getY(i + 1), ep.getZ(i + 1)); }
            eg = new THREE.BufferGeometry(); eg.setAttribute("position", new THREE.Float32BufferAttribute(keep, 3)); }
          const l = new THREE.LineSegments(eg, edgeM); l.userData.edge = 1; l.raycast = () => {}; l.castShadow = false; l.receiveShadow = false; o.add(l); }); }
      return { grp, walls, facts, tr, picks, gr };
    }
    // ---------- kamera ----------
    function bbox(m) {
      const J = m.jumts || {}, eave = J.eave || 2600, MZ = monoZ(m), ridge = MZ ? MZ.top : eave + m.D / 2 * Math.tan((J.pitch ?? 30) * Math.PI / 180), tr = terraceRect(m) || [0, 0, 0, 0];
      const ex = (m.terraces || []).flatMap(t => t.poly || []).concat((m.posts || []).flatMap(q => [[q.x, q.y], [q.x + (+q.w || 0), q.y + (+q.d || 0)]]));   // terases un stabi arī ietilpst kadrā
      const x0 = Math.min(0, tr[0], ...ex.map(q => q[0])), x1 = Math.max(m.W, tr[2], ...ex.map(q => q[0])), y0 = Math.min(0, tr[1], ...ex.map(q => q[1])), y1 = Math.max(m.D, tr[3], ...ex.map(q => q[1]));
      return { x0, x1, y0, y1, z0: -300, z1: ridge };
    }
    function camFor(az, bb) {   // fotogrāfa kadrs: līmenis horizonts, 1,6 m augstumā, kameras nobīde (shift)
      const cx = (bb.x0 + bb.x1) / 2, cz = (bb.y0 + bb.y1) / 2, a = az * Math.PI / 180, dirv = [Math.sin(a), Math.cos(a)];
      const cam = new THREE.PerspectiveCamera(fovOf(V.lens), ASPECT, 100, 400000), corners = [];
      [bb.x0, bb.x1].forEach(x => [bb.y0, bb.y1].forEach(y => [bb.z0, bb.z1].forEach(z => corners.push(new THREE.Vector3(x, z, y)))));
      let dist = 8000;
      for (; dist < 120000; dist += 400) {
        cam.position.set(cx + dirv[0] * dist, CAM_H, cz + dirv[1] * dist); cam.lookAt(cx, CAM_H, cz); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
        const sh = vShift(cam), ok = corners.every(c => { const p = c.clone().project(cam); return Math.abs(p.x) <= .76 && p.y - sh >= -.9 && p.y - sh <= .86; });
        if (ok) break;
      }
      return { dist, cx, cz };
    }
    // horizonts apakšējā trešdaļā: kadru paceļ virs horizonta (shift)
    function vShift() { return 1 / 3; }   // kadra nobīde: punkta y logā = y - 1/3 (horizonts lejas trešdaļā)
    function applyCam() {
      const m = model, bb = V.bb = bbox(m); V.cam = V.ortho ? V.camO : V.camP; const cam = V.cam, a = V.az * Math.PI / 180, el = V.free ? V.el * Math.PI / 180 : 0;
      const f = V.free ? { dist: V.dist, cx: (bb.x0 + bb.x1) / 2, cz: (bb.y0 + bb.y1) / 2 } : camFor(V.az, bb); V.dist = V.dist0 || f.dist; V.cx = f.cx; V.cz = f.cz;
      const pn = V.free && V.pan ? V.pan : [0, 0, 0], cx = V.cx + pn[0], cz = V.cz + pn[2], ty = V.free ? 1400 + pn[1] : CAM_H, d = V.dist;
      cam.position.set(cx + Math.sin(a) * Math.cos(el) * d, ty + Math.sin(el) * d, cz + Math.cos(a) * Math.cos(el) * d);
      cam.lookAt(cx, ty, cz);
      if (V.scene && V.scene.fog) { const fn = Math.max(45000, d * 1.8); V.scene.fog.near = fn; V.scene.fog.far = fn + Math.max(60000, d * 1.5); }
      const W = V.w, H = V.h;
      if (V.ortho) { const hh = d * Math.tan(fovOf(V.lens) * Math.PI / 360), hw = hh * W / H; cam.left = -hw; cam.right = hw; cam.top = hh; cam.bottom = -hh; cam.updateProjectionMatrix(); return; }   // paralēlā projekcija (kā SketchUp): tas pats kadrs bez perspektīvas
      if (V.free) cam.clearViewOffset(); else cam.setViewOffset(W, H, 0, -H / 6, W, H);   // horizonts apakšējā trešdaļā
      cam.fov = fovOf(V.lens); cam.aspect = W / H; cam.updateProjectionMatrix();
    }
    function resize() {
      const st = $("v3stage"), r = st.getBoundingClientRect(); let w = r.width - 20, h = w / ASPECT; if (h > r.height - 20) { h = r.height - 20; w = h * ASPECT; }
      w = Math.max(200, Math.floor(w)); h = Math.floor(w / ASPECT); V.w = w; V.h = h;
      V.renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); V.renderer.setSize(w, h, false);
      V.canvas.style.width = w + "px"; V.canvas.style.height = h + "px"; draw();
    }
    const realOn = () => !!V.real && !V.kar;
    function draw() { if (!V.renderer) return; applyCam(); if (realOn()) { MMREAL.draw(V, model); return; } sun(); V.light.castShadow = !!V.shadows; V.renderer.render(V.scene, V.cam); }
    function sun() {   // saule no kameras puses, pa kreisi un augstu: fasāde izgaismota, pārkare met ēnu
      const a = (V.az + 35) * Math.PI / 180, cx = V.cx || 0, cz = V.cz || 0; V.light.target.position.set(cx, 1200, cz); V.light.position.set(cx + Math.sin(a) * 30000, 26000, cz + Math.cos(a) * 30000); V.light.target.updateMatrixWorld();
    }
    function rebuild() {
      if (!V.scene) return;
      MMREAL.stop(); if (V.grp && V.grp.parent) V.grp.parent.remove(V.grp); if (!realOn()) MMREAL.off();
      const r = buildScene(model);
      if (V.kar) {   // ražošanas karkass: apvalks nerādās, tikai zeme un karkass
        const ms = $("v3kMsg"), now = JSON.stringify(model);
        if (V.kdata && V.kAt === now) { const op = Math.max(0, Math.min(1, (V.kShell || 0) / 100));   // apvalka redzamība karkasa režīmā: 0 = paslēpts, 100 = pilns
          if (op <= 0) r.grp.children.slice().forEach(c => { if (c !== r.gr) r.grp.remove(c); });
          else { const lm = new THREE.LineBasicMaterial({ color: "#0b0d0e", transparent: true, opacity: op * .7 }); r.grp.traverse(o => { if (o === r.gr) return; if (o.isLineSegments) { o.material = lm; return; } if (o.isMesh) { (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { m.transparent = true; m.opacity = (m.opacity == null ? 1 : m.opacity) * op; m.depthWrite = false; m.needsUpdate = true; }); o.castShadow = false; o.receiveShadow = false; } }); }
          r.grp.add(buildFrame(V.kdata, V.kLay || "")); r.picks = []; r.walls = []; if (ms) ms.textContent = `${V.kdata.det.length} karkasa detaļas, ${V.kdata.spares.length} spāres${V.kSnap ? " (pēc lapas būvēšanas brīža modeļa)" : ""}`; }
        else if (!V.kBusy) {
          const snap = () => { if (!KAR_SNAP) return false; V.kdata = KAR_SNAP; V.kAt = now; V.kSnap = true; V.kBusy = false; rebuild(); return true; };
          V.kBusy = true;
          if (!(window.MM_LOCAL || {}).key) { if (snap()) return; V.kBusy = false; V.kar = false; syncKar(); if (ms) ms.textContent = "Karkasu neizdevās uzbūvēt."; }
          else { if (ms) ms.textContent = "Gatavo karkasu…";
            fetch("/api/karkass3d/" + window.MM_LOCAL.key, { method: "POST", headers: { "Content-Type": "application/json" }, body: now }).then(async x => { if (!x.ok) throw new Error((await x.text()) || x.status); return x.json(); })
              .then(j => { V.kdata = j; V.kAt = now; V.kSnap = false; V.kBusy = false; rebuild(); }).catch(e => { if (!snap()) { V.kBusy = false; V.kar = false; syncKar(); if (ms) ms.textContent = "Karkasu neizdevās uzbūvēt: " + ((e && e.message) || e); rebuild(); } }); }
        }
      } else { const ms = $("v3kMsg"); if (ms) ms.textContent = ""; }
      V.grp = r.grp; V.walls = r.walls; V.picks = r.picks; V.picked = null; V.facts = r.facts; V.gr = r.gr; if (V.gizmo) { V.scene.remove(V.gizmo); V.gizmo = null; } V.scene.add(V.grp); draw(); promptUpdate();
    }
    // ---------- prompts (viz.py angļu teksti) ----------
    const KEEP = "DO NOT CHANGE (the reference image is exact): camera position and angle, house outline and proportions, roof shape and pitch, position, width, height and number of every window and door. Do not add, remove, merge, enlarge or divide any opening. Window and door frames keep the colour shown.";
    const FORBID_T = "Do not add: any other terrace, deck, patio or steps than the one shown in the reference, railings, furniture, people, animals, cars, fences, lamps, signs, text, logos, plants or bushes against the walls, extra buildings.";
    function atmText() {
      let k = V.atm; if (k === "auto") { let n = 1; try { n = parseInt(String(model.id).split("-").pop(), 10) || 1; } catch (e) {} k = ATM_KEYS[(n - 1) % ATM_KEYS.length]; }
      return (ATM[k] || ATM[ATM_KEYS[0]]).en;
    }
    function visibleSides(id) { return id.length === 1 ? [{ S: "south", N: "north", E: "east", W: "west" }[id]] : [{ S: "south", N: "north" }[id[0]], { E: "east", W: "west" }[id[1]]]; }
    function cameraText(id) {
      const base = `eye-level photograph from 1.6 m above the ground, ${V.lens} mm lens (35 mm equivalent), `+" 3:2 frame, vertical lines perfectly straight (architectural shift lens), the whole house together with its whole terrace is fully visible inside the frame with comfortable margins on all sides (house and terrace fill about three quarters of the frame width), horizon in the lower third.";
      const vs = visibleSides(id), nm = s => ({ south: "south", north: "north", east: "east", west: "west" })[s];
      const v = id.length === 1 ? `Straight-on view of the ${nm(vs[0])} facade, camera exactly perpendicular to that wall and centred on the house.` : `Classic three-quarter view from the ${nm(vs[0])}-${nm(vs[1])} corner: the ${nm(vs[0])} and the ${nm(vs[1])} facades are both visible at the angle shown in the reference.`;
      return `Camera: ${v} ${base} Style: photorealistic professional architectural photography, real materials, sharp detail, natural lens, no illustration look, no CGI look.`;
    }
    function openingsText(id) {
      const f = V.facts || { win: {}, door: {}, gable: {} }, vs = visibleSides(id), parts = [];
      vs.forEach(s => {
        const nw = f.win[s] || 0, nd = f.door[s] || 0, ng = (f.gable && f.gable[s]) || 0;
        parts.push(`the ${s} facade has ${nd ? nd + " exterior door(s) and " : "NO door and "}${nw ? "exactly " + nw + " window(s)" : "NO windows at all"}${ng ? " and " + ng + " sloped pentagon (house-shaped) window in the gable" : ""}${nw || nd || ng ? ", nothing else" : ""}`);
      });
      return ` OPENING COUNT (from the reference image, exact): ${parts.join("; ")}; the rest of every wall is plain cladding. Windows with a pentagon outline must stay clearly pentagonal with vertical sides and a pointed top parallel to the roof slopes. Do not invent any additional window, door, vent or shutter anywhere.`;
    }
    function materialsText(tk) {
      const t = TONES[tk], P = model.projekts || {}, J = model.jumts || {}, ck = P.cokols || "RAL 9005", tr = terr(), ov = +J.ov || 0, pitch = J.pitch ?? 30;
      const plinth = ck === "RAL 7016" ? "anthracite grey metal plinth RAL 7016" : "black metal plinth RAL 9005";
      const wall = { peleks: `painted graphite grey (close to RGB ${t.sw})`, sarkans: `painted traditional Norwegian red (close to RGB ${t.sw})`, koks: `natural oiled timber, warm honey-brown (close to RGB ${t.sw})`,
        zals: `painted dark forest green, deep and muted, matte Scandinavian paint (close to RGB ${t.sw})`, balts: `painted soft light grey-white, matte Scandinavian paint, clean and bright but not pure white (close to RGB ${t.sw})` }[tk];
      const frames = { "RAL 9016": "white (RAL 9016)", "RAL 9005": "black (RAL 9005)" }[t.logi] || "anthracite grey (RAL 7016)";
      let found;
      if (tr) {
        const lng = (tr.side === "south" || tr.side === "north") ? model.W : model.D, ext = (+tr.a || 0) + (+tr.b || 0);
        found = `The house stands directly on the ground. NO concrete, NO foundation, NO plinth, NO posts and NO slab edge are visible: only a wooden terrace (single step, about 25 cm above the ground) touches the ground and the house. The vertical cladding boards go down to the terrace deck surface and stop there. The terrace is made of horizontal anthracite grey (RAL 7016) wooden deck boards laid along the ${tr.side} wall, thin gaps between boards. It runs ${(+tr.depth / 1000 || 1.1).toFixed(1)} m deep along the whole ${tr.side} wall${ext ? ` and continues ${((+tr.a || 0) / 1000).toFixed(1)} m / ${((+tr.b || 0) / 1000).toFixed(1)} m beyond the wall ends` : ""}, exactly as in the reference image (no railing, no furniture on it). The doors on that wall open onto the terrace.`;
      } else found = P.pamati === "platne" ? "The house stands on a concrete slab foundation with a low plain concrete plinth, about 30 cm high." : `The house stands on a hidden post foundation: a ${plinth} about 30 cm high, with a thin shadow gap above the ground.`;
      const gut = t.vejmala === "balta" ? "mounted on the white fascia board directly under the roof edge" : "fixed to the top of the cladding boards directly under the roof edge (there is no fascia board)";
      let s = `Materials: walls are vertical cladding boards ${wall}. Roof: dark anthracite standing seam steel RAL 7016, pitch ${pitch}°, ${ov > 0 ? `a slim roof overhang of about ${Math.round(ov / 10)} cm` : "no overhang"}, thin anthracite gutter ${gut} and a round anthracite downpipe ending 5 cm above the ${tr ? "terrace deck" : "ground"}. ` +
        `Windows and exterior doors: ${frames} frames, set back (recessed) into the wall about 15 cm, NOT flush with the cladding; the window reveals are clad in the same colour as the facade. The entrance door leaf is flat in the frame colour with one narrow vertical glass strip and a long vertical stainless steel bar handle, as in the reference image. Every window has a thin projecting metal drip sill in the frame colour. Flat casing boards (about 10 cm wide) around every window and door are in the frame colour: ${frames}. Glass reflects the overcast sky. ${found}`;
      if (t.vejmala === "balta") s += " The fascia board and the sloping roof verge boards are white painted timber (classic Norwegian detail).";
      else s += " NO horizontal fascia board anywhere: the vertical cladding boards run straight up the wall to the underside of the roof edge; the roof edge is only a slim roof-coloured RAL 7016 metal flashing about 10 cm thick.";
      if (t.sturi) s += ` White corner trims ${t.sturi} mm wide on every corner of the house (classic Norwegian detail).`;
      return s;
    }
    function promptText() {
      const id = V.view, tk = V.tone || lv0();
      return "Turn this technical reference image of a house into a photorealistic photograph. " + KEEP + " " + materialsText(tk) + openingsText(id) + " Setting: " + atmText().replace(/^Setting:\s*/, "") + " Realistic Scandinavian colours. " + cameraText(id) + " " + FORBID_T;
    }
    function promptUpdate() { if ($("v3prompt")) $("v3prompt").value = promptText(); }
    // ---------- UI ----------
    // 3/4 skatu azimuts: garākā fasāde dominē (35° no tās normāles), īsā fasāde kā otrais plāns; fasāžu skati 0/90/180/270
    function viewAz(id) { const v = VIEWS.find(q => q[0] === id), L = (model.W || 1) >= (model.D || 1), b = L ? 35 : 55; return { SE: b, NE: 180 - b, NW: 180 + b, SW: 360 - b }[id] ?? v[2]; }
    function syncCam() { if ($("v3free")) $("v3free").checked = !!V.free; if ($("v3ortho")) $("v3ortho").checked = !!V.ortho; }
    function enterFree() { if (V.free) return; V.free = true; V.el = V.el || 0; V.pan = [0, CAM_H - 1400, 0]; syncCam(); }
    function setView(id) { V.view = id; V.az = viewAz(id); V.dist0 = null; V.pan = [0, 0, 0]; V.el = /^[NSEW]$/.test(id) ? 0 : (V.ortho ? 20 : 0); V.free = !!V.ortho; syncCam(); document.querySelectorAll("#v3views button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.v === id))); draw(); promptUpdate(); }
    function saveTerrace(patch) {
      const n = clone(model); n.terase = patch === null ? null : Object.assign({ side: "south", depth: 1100, a: 0, b: 0 }, n.terase || {}, patch); commit(n); rebuild(); terraceUI();
    }
    function terraceUI() {
      const t = terr(); $("v3tOn").checked = !!t; $("v3tBox").hidden = !t;
      if (t) { const R = t.roof || {}; $("v3rMode").value = R.mode || ""; $("v3rH").value = R.h || 2500; $("v3rSl").value = R.sl || 10; $("v3tSide").value = t.side; $("v3tDepth").value = t.depth; $("v3tA").value = t.a || 0; $("v3tB").value = t.b || 0; }
    }
    async function saveReal() {   // reālistiskā bilde mājaslapai: 2400×1600 JPG
      const b = $("v3rSave"); b.disabled = true;
      try {
        const blob = await MMREAL.save(V, model, applyCam, 2400, 1600); draw(); if (!blob) return;
        const name = `${model.id}_${V.free ? "brivs" : V.view}_${MMREAL.state.light}.jpg`;
        if (dl) { try { await dl.save({ filename: name, data: blob }); } catch (e) { if (e && e.code !== "declined") status("Bildes saglabāšana neizdevās: " + (e.message || e.code)); } }
        else { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); }
      } finally { b.disabled = false; }
    }
    function syncReal() { document.querySelectorAll("#v3real button").forEach(b => b.setAttribute("aria-pressed", String((b.dataset.k === "1") === !!V.real))); $("v3real").hidden = !!V.kar; $("v3rBox").hidden = !realOn(); }
    async function savePng() {
      if (MMREAL.state.busy) return;
      if (realOn()) { V.real = false; try { rebuild(); await savePng(); } finally { V.real = true; rebuild(); } return; }   // Gemini references bilde vienmēr no tehniskā skata
      const r = V.renderer, w0 = V.w, h0 = V.h, pr = r.getPixelRatio();
      V.w = 2400; V.h = 1600; r.setPixelRatio(1); r.setSize(2400, 1600, false); applyCam(); sun(); r.render(V.scene, V.cam);
      const blob = await new Promise(ok => V.canvas.toBlob(ok, "image/png"));
      V.w = w0; V.h = h0; r.setPixelRatio(pr); r.setSize(w0, h0, false); draw();
      const name = `${model.id}_ref_${V.view}.png`;
      if (dl) { try { await dl.save({ filename: name, data: blob }); } catch (e) { if (e && e.code !== "declined") status("PNG saglabāšana neizdevās: " + (e.message || e.code)); } }
      else { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); }
    }
    async function copyPrompt() {
      const ta = $("v3prompt"), txt = ta.value;
      try { await navigator.clipboard.writeText(txt); status("Prompts nokopēts."); } catch (e) { ta.select(); try { document.execCommand("copy"); status("Prompts nokopēts."); } catch (e2) { status("Atzīmē tekstu un spied Ctrl+C."); } }
      $("v3copy").textContent = "Nokopēts ✓"; setTimeout(() => { $("v3copy").textContent = "Kopēt promptu"; }, 1500);
    }
    function init() {
      if (V.inited) return; V.inited = true;
      if (!window.THREE) { $("v3stage").innerHTML = "<p class='v3msg'>3D bibliotēka nav ielādēta.</p>"; return; }
      V.canvas = $("v3canvas"); V.renderer = new THREE.WebGLRenderer({ canvas: V.canvas, antialias: true, preserveDrawingBuffer: true });
      V.renderer.setClearColor(0xe8ecef, 1); V.scene = new THREE.Scene(); V.scene.background = new THREE.Color(0xe8ecef); V.scene.fog = new THREE.Fog(0xe8ecef, 60000, 140000);   // zeme izplūst debesīs: nav ass horizonta līnijas
      V.scene.add(new THREE.HemisphereLight(0xffffff, 0x99a090, .8)); V.light = new THREE.DirectionalLight(0xffffff, .75); V.scene.add(V.light); V.scene.add(V.light.target);
      V.renderer.shadowMap.enabled = true; V.shadows = !!V.shadows; V.renderer.shadowMap.type = THREE.PCFSoftShadowMap; V.light.castShadow = true; V.light.shadow.mapSize.set(4096, 4096); V.light.shadow.bias = -0.0004; V.light.shadow.normalBias = 40;
      { const c = V.light.shadow.camera; c.left = c.bottom = -22000; c.right = c.top = 22000; c.near = 1000; c.far = 120000; c.updateProjectionMatrix(); }
      V.camP = V.cam = new THREE.PerspectiveCamera(fovOf(V.lens), ASPECT, 100, 400000); V.camO = new THREE.OrthographicCamera(-1, 1, 1, -1, 100, 400000);
      $("v3views").innerHTML = VIEWS.map(v => `<button type="button" data-v="${v[0]}" aria-pressed="false">${v[1]}</button>`).join("");
      $("v3views").onclick = e => { const b = e.target.closest("button"); if (b) setView(b.dataset.v); };
      $("v3tone").innerHTML = Object.keys(TONES).map(k => `<option value="${k}">${TONE_N[k] || k}</option>`).join("");
      $("v3atm").innerHTML = `<option value="auto">Automātiski (pēc modeļa nr.)</option>` + ATM_KEYS.map(k => `<option value="${k}">${(ATM[k].lv || k)}</option>`).join("");
      const tonBtns = () => { $("v3tones").innerHTML = Object.keys(TONES).map(k => `<button type="button" data-t="${k}" title="${TONE_N[k] || k}" aria-pressed="${k === (V.tone || lv0())}"><i style="background:${TONES[k].sw}"></i>${(TONE_N[k] || k).replace(/ \(.*\)/, "")}</button>`).join(""); };
      tonBtns(); V.syncTones = () => document.querySelectorAll("#v3tones button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.t === (V.tone || lv0()))));
      $("v3tones").onclick = e => { const b = e.target.closest("button"); if (!b) return; V.tone = b.dataset.t; $("v3tone").value = V.tone; V.syncTones(); rebuild(); };
      $("v3tone").onchange = e => { V.tone = e.target.value; V.syncTones(); rebuild(); };
      $("v3atm").onchange = e => { V.atm = e.target.value; promptUpdate(); };
      $("v3lens").onchange = e => { V.lens = +e.target.value; V.dist0 = null; draw(); promptUpdate(); };
      $("v3mode").onclick = e => { const b = e.target.closest("button"); if (!b) return; V.kar = b.dataset.k === "1"; syncKar(); rebuild(); };
      $("v3real").onclick = e => { const b = e.target.closest("button"); if (!b || MMREAL.state.busy) return; V.real = b.dataset.k === "1"; syncReal(); rebuild(); };
      $("v3rLight").innerHTML = Object.keys(MMREAL.LIGHT).map(k => `<option value="${k}">${MMREAL.LIGHT[k].n}</option>`).join("");
      $("v3rLight").onchange = e => { MMREAL.setLight(e.target.value); draw(); }; $("v3rSave").onclick = saveReal; MMREAL.state.on = t => { $("v3rMsg").textContent = t; };
      $("v3kLay").onchange = e => { V.kLay = e.target.value; rebuild(); };
      $("v3kOp").oninput = e => { V.kShell = +e.target.value; $("v3kOpV").textContent = V.kShell + " %"; rebuild(); };
      $("v3shad").onchange = e => { V.shadows = e.target.checked; draw(); };   // ēnas (pēc noklusējuma izslēgtas)
      if ($("v3noroof")) $("v3noroof").onchange = e => { V.noRoof = e.target.checked; rebuild(); };   // iekšskats bez jumta (skatīt starpsienas un mēbeles)
      $("v3odere").onchange = e => { const n = clone(model); n.projekts = n.projekts || {}; if (e.target.value === "fasade") n.projekts.logu_odere = "fasade"; else delete n.projekts.logu_odere; commit(n); rebuild(); };
      $("v3free").onchange = e => { V.free = e.target.checked; if (V.free) { V.el = 12; V.dist0 = null; V.pan = V.pan || [0, 0, 0]; } draw(); };
      $("v3ortho").onchange = e => { V.ortho = e.target.checked; if (V.ortho) { V.free = true; V.pan = V.pan || [0, 0, 0]; } syncCam(); draw(); };
      const orb = (az, el, ortho) => { V.az = az; V.el = el; V.ortho = ortho; V.free = true; V.pan = [0, 0, 0]; V.dist0 = null; document.querySelectorAll("#v3views button").forEach(b => b.setAttribute("aria-pressed", "false")); syncCam(); draw(); };
      $("v3kviews").onclick = e => { const b = e.target.closest("button"); if (b) orb(+b.dataset.a, +b.dataset.e, true); };
      $("v3iso").onclick = () => orb(viewAz("SE"), 35.264, true); $("v3top").onclick = () => orb(0, 89, true);
      $("v3tOn").onchange = e => saveTerrace(e.target.checked ? {} : null);
      $("v3tSide").onchange = e => saveTerrace({ side: e.target.value });
      [["v3rMode", "mode"], ["v3rH", "h"], ["v3rSl", "sl"]].forEach(([id, k]) => { $(id).onchange = e => saveTerrace({ roof: Object.assign({}, (terr() || {}).roof, { [k]: k === "mode" ? e.target.value : +e.target.value || 0 }) }); });
      [["v3tDepth", "depth"], ["v3tA", "a"], ["v3tB", "b"]].forEach(([id, k]) => { $(id).onchange = e => saveTerrace({ [k]: Math.max(0, +e.target.value || 0) }); });
      $("v3bkRal").innerHTML = `<option value="">Brīva krāsa</option>` + Object.entries(RAL).map(([k, v]) => `<option value="${k}">${k} · ${v[0]}</option>`).join("");
      $("v3bk").onchange = e => { V.bucket = e.target.checked; if (V.bucket) { V.addTer = false; $("v3add").checked = false; } bkUI(); };
      $("v3add").onchange = e => { V.addTer = e.target.checked; if (V.addTer) { V.bucket = false; $("v3bk").checked = false; } bkUI(); V.canvas.style.cursor = V.addTer ? "crosshair" : ""; };
      $("v3bkRal").onchange = e => { const k = e.target.value; if (k) { BMAT.ral = k; BMAT.col = RAL[k][1]; BMAT.tex = null; } else BMAT.ral = null; bkUI(); };
      $("v3bkCol").onchange = e => { BMAT.col = e.target.value; BMAT.ral = null; BMAT.tex = null; bkUI(); };
      $("v3bkTex").onclick = () => $("v3bkFile").click();
      $("v3bkFile").onchange = () => { const f = $("v3bkFile").files[0]; $("v3bkFile").value = ""; if (f) terUpload(f, url => { BMAT.tex = url; BMAT.ral = null; bkUI(); status("Tekstūra izvēlēta: klikšķis uz staba, terases vai lieveņa to uzliek."); }); };
      $("v3bkNoTex").onclick = () => { BMAT.tex = null; bkUI(); };
      $("v3copy").onclick = copyPrompt; $("v3png").onclick = savePng; $("v3close").onclick = close;
      $("v3reset").onclick = () => { V.dist0 = null; V.free = false; V.ortho = false; V.el = 0; V.pan = null; syncCam(); draw(); };
      V.canvas.addEventListener("dblclick", () => $("v3reset").click()); V.canvas.addEventListener("contextmenu", e => e.preventDefault()); V.canvas.addEventListener("mousedown", e => { if (e.button === 1) e.preventDefault(); });
      let dr = null;
      const rayOf = e => { const r = V.canvas.getBoundingClientRect(), ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height * 2 - 1)), V.cam); return ray; };
      V.canvas.addEventListener("pointerdown", e => {
        if (e.button === 1) e.preventDefault(); dr = { x: e.clientX, y: e.clientY, moved: 0 }; V.canvas.setPointerCapture(e.pointerId); V.dragWin = null; V.dragHandle = null; V.dragPost = null; V.dragTerEdge = null; V.dragTer = null;
        if (V.gizmo && V.gizmo.children.length) {   // loga un terases malu izmēra maiņas rokturi 3D skatā
          const gh = rayOf(e).intersectObjects(V.gizmo.children, false)[0], hd = gh && gh.object.userData.handle;
          if (hd && hd.k === "win") {
            const o = model.windows[hd.i];
            if (o) {
              V.dragHandle = { i: hd.i, edge: hd.edge, o: o.o, p0: gh.point.clone(), plane: new THREE.Plane().setFromNormalAndCoplanarPoint(hd.nrm.clone(), gh.point), x0: o.o === "h" ? o.x : o.y, len0: o.len, sill0: o.sill || 0, head0: o.head || 2100, moved: false };
              return;
            }
          } else if (hd && hd.k === "ter") {
            const t = (model.terraces || [])[hd.i];
            if (t && t.poly && t.poly.length >= 3) {
              const hp = model.poly && model.poly.length > 2 ? model.poly : [[0, 0], [model.W, 0], [model.W, model.D], [0, model.D]];
              const snapX = hp.map(p => +p[0]), snapY = hp.map(p => +p[1]);
              (model.terraces || []).forEach((q, j) => { if (j !== hd.i && q.poly) q.poly.forEach(p => { snapX.push(+p[0]); snapY.push(+p[1]); }); });
              V.dragTerEdge = { i: hd.i, ei: hd.ei, nx: hd.nx, ny: hd.ny, p0: gh.point.clone(), plane: new THREE.Plane(new THREE.Vector3(0, 1, 0), -gh.point.y), poly0: clone(t.poly), model0: clone(model), snapX, snapY, moved: false };
              return;
            }
          }
        }
        const ph = rayOf(e).intersectObjects(V.picks || [], false)[0], rf = ph && ph.object.userData.ref;
        if (rf && rf.k === "win" && V.picked === ph.object) {   // izvēlēta loga vilkšana pa sienu
          const o = model.windows[rf.i], nrm = ph.face.normal.clone().transformDirection(ph.object.matrixWorld);
          V.dragWin = { i: rf.i, o: o.o, p0: ph.point.clone(), plane: new THREE.Plane().setFromNormalAndCoplanarPoint(nrm, ph.point), x0: o.o === "h" ? o.x : o.y, len: o.len, moved: false };
        } else if (rf && rf.k === "post" && V.picked === ph.object) {   // izvēlēta staba vilkšana horizontālā plaknē
          const q = (model.posts || [])[rf.i];
          if (q) V.dragPost = { i: rf.i, p0: ph.point.clone(), plane: new THREE.Plane(new THREE.Vector3(0, 1, 0), -ph.point.y), x0: q.x, y0: q.y, moved: false };
        } else if (rf && rf.k === "ter" && V.picked === ph.object) {   // izvēlētas terases pārbīde horizontālā plaknē
          const t = (model.terraces || [])[rf.i];
          if (t && t.poly) V.dragTer = { i: rf.i, p0: ph.point.clone(), plane: new THREE.Plane(new THREE.Vector3(0, 1, 0), -ph.point.y), poly0: clone(t.poly), model0: clone(model), moved: false };
        }
      });
      V.canvas.addEventListener("pointermove", e => {
        if (!dr) return; const dx = e.clientX - dr.x, dy = e.clientY - dr.y; dr.moved += Math.abs(dx) + Math.abs(dy); dr.x = e.clientX; dr.y = e.clientY;
        if (V.dragTerEdge) {   // terases malas vilkšana reāllaikā (dziļums un garums uz vienu vai otru pusi)
          const h = V.dragTerEdge, pt = new THREE.Vector3(); if (!rayOf(e).ray.intersectPlane(h.plane, pt)) return;
          const raw = (pt.x - h.p0.x) * h.nx + (pt.z - h.p0.z) * h.ny, n = h.poly0.length, i0 = h.ei, i1 = (i0 + 1) % n;
          const snapNear = (val, arr) => { if (e.altKey) return Math.round(val / 10) * 10; let best = null, bd = 100; for (const s of arr) { const d = Math.abs(s - val); if (d <= bd) { bd = d; best = s; } } return best != null ? best : Math.round(val / 10) * 10; };
          let del;
          if (Math.abs(h.nx) > .99) { const sg = Math.sign(h.nx), orig = h.poly0[i0][0]; del = (snapNear(orig + raw * sg, h.snapX) - orig) * sg; }
          else if (Math.abs(h.ny) > .99) { const sg = Math.sign(h.ny), orig = h.poly0[i0][1]; del = (snapNear(orig + raw * sg, h.snapY) - orig) * sg; }
          else del = Math.round(raw / 10) * 10;
          const np = h.poly0.map(p => [p[0], p[1]]);
          np[i0] = [np[i0][0] + h.nx * del, np[i0][1] + h.ny * del];
          np[i1] = [np[i1][0] + h.nx * del, np[i1][1] + h.ny * del];
          const area2 = pl => pl.reduce((s, p, k) => { const q = pl[(k + 1) % pl.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
          const a0 = area2(h.poly0), a1 = area2(np);
          const adjOk = (u, v) => { const ox = h.poly0[v][0] - h.poly0[u][0], oy = h.poly0[v][1] - h.poly0[u][1], nx2 = np[v][0] - np[u][0], ny2 = np[v][1] - np[u][1]; return Math.hypot(nx2, ny2) >= 200 && (ox * nx2 + oy * ny2) > 0; };
          const ip = (i0 + n - 1) % n, in2 = (i1 + 1) % n;
          if (a0 * a1 <= 0 || Math.abs(a1) < 80000 || !adjOk(ip, i0) || !adjOk(i1, in2)) return;
          const cur = (model.terraces || [])[h.i]; if (!cur) return;
          if (JSON.stringify(cur.poly) !== JSON.stringify(np)) {
            cur.poly = np; h.moved = true; rebuild(); pickTer(h.i);
            const xs = np.map(p => p[0]), ys = np.map(p => p[1]);
            status(`${cur.name || "Terase"}: ${Math.round(Math.max(...xs) - Math.min(...xs))} × ${Math.round(Math.max(...ys) - Math.min(...ys))} mm (Alt — bez pielipšanas)`);
          }
          return;
        }
        if (V.dragTer) {   // visas terases pārbīde reāllaikā
          const dt = V.dragTer, pt = new THREE.Vector3(); if (!rayOf(e).ray.intersectPlane(dt.plane, pt)) return;
          const mx = Math.round((pt.x - dt.p0.x) / 10) * 10, my = Math.round((pt.z - dt.p0.z) / 10) * 10;
          const np = dt.poly0.map(p => [p[0] + mx, p[1] + my]), cur = (model.terraces || [])[dt.i]; if (!cur) return;
          if (JSON.stringify(cur.poly) !== JSON.stringify(np)) {
            cur.poly = np; dt.moved = true; rebuild(); pickTer(dt.i);
          }
          return;
        }
        if (V.dragHandle) {
          const h = V.dragHandle, pt = new THREE.Vector3(); if (!rayOf(e).ray.intersectPlane(h.plane, pt)) return;
          const delA = h.o === "h" ? pt.x - h.p0.x : pt.z - h.p0.z, delY = pt.y - h.p0.y, lim = h.o === "h" ? model.W : model.D;
          const n = clone(model), o = n.windows[h.i]; if (!o) return;
          const pos = h.o === "h" ? "x" : "y"; let ch = false;
          if (h.edge === "r") { const nl = Math.round(Math.max(300, Math.min(lim - h.x0, h.len0 + delA)) / 10) * 10; if (o.len !== nl) { o.len = nl; ch = true; } }
          else if (h.edge === "l") { const nx = Math.round(Math.max(0, Math.min(h.x0 + h.len0 - 300, h.x0 + delA)) / 10) * 10, nl = h.x0 + h.len0 - nx; if (o[pos] !== nx || o.len !== nl) { o[pos] = nx; o.len = nl; ch = true; } }
          else if (h.edge === "t") { const nh = Math.round(Math.max((o.sill || 0) + 300, Math.min(4500, h.head0 + delY)) / 10) * 10; if ((o.head || 2100) !== nh) { o.head = nh; ch = true; } }
          else if (h.edge === "b") { const ns = Math.round(Math.max(0, Math.min((o.head || 2100) - 300, h.sill0 + delY)) / 10) * 10; if ((o.sill || 0) !== ns) { o.sill = ns; ch = true; } }
          if (ch) { h.moved = true; commit(n); const keep = h.i; rebuild(); const mm = (V.picks || []).find(q => q.userData.ref && q.userData.ref.k === "win" && q.userData.ref.i === keep); if (mm) pickOpening(mm); }
          return;
        }
        if (V.dragPost) {
          const dp = V.dragPost, pt = new THREE.Vector3(); if (!rayOf(e).ray.intersectPlane(dp.plane, pt)) return;
          const nx = Math.round((dp.x0 + pt.x - dp.p0.x) / 10) * 10, ny = Math.round((dp.y0 + pt.z - dp.p0.z) / 10) * 10;
          const n = clone(model), q = (n.posts || [])[dp.i]; if (!q) return;
          if (q.x !== nx || q.y !== ny) { q.x = nx; q.y = ny; dp.moved = true; commit(n); const keep = dp.i; rebuild(); const mm = (V.picks || []).find(p => p.userData.ref && p.userData.ref.k === "post" && p.userData.ref.i === keep); if (mm) pickOpening(mm); }
          return;
        }
        if (V.dragWin) {
          const w = V.dragWin, pt = new THREE.Vector3(); if (!rayOf(e).ray.intersectPlane(w.plane, pt)) return;
          const del = w.o === "h" ? pt.x - w.p0.x : pt.z - w.p0.z, lim = w.o === "h" ? model.W : model.D;
          const nv = Math.round(Math.max(0, Math.min(lim - w.len, w.x0 + del)) / 10) * 10, n = clone(model), o = n.windows[w.i];
          if ((w.o === "h" ? o.x : o.y) !== nv) { if (w.o === "h") o.x = nv; else o.y = nv; w.moved = true; commit(n); const keep = w.i; rebuild(); const mm = (V.picks || []).find(q => q.userData.ref && q.userData.ref.k === "win" && q.userData.ref.i === keep); if (mm) pickOpening(mm); }
          return;
        }
        if ((e.buttons & 4) ? e.shiftKey : (e.shiftKey || (e.buttons & 2))) {   // rullīša poga: orbīta, Shift+rullītis: pārbīde (kā SketchUp); kreisā poga arī orbīta, labā pārbīde: kustina mērķa punktu ekrāna plaknē
          enterFree(); const k = V.dist * Math.tan(fovOf(V.lens) * Math.PI / 360) * 2 / V.h, aa = V.az * Math.PI / 180; V.pan = V.pan || [0, 0, 0];
          V.pan[0] -= Math.cos(aa) * dx * k; V.pan[2] += Math.sin(aa) * dx * k; V.pan[1] += dy * k;
        } else { enterFree(); V.az = (V.az - dx * .4 + 360) % 360; V.el = Math.max(-5, Math.min(89, V.el + dy * .3)); }   // orbīta ap māju kā SketchUp
        document.querySelectorAll("#v3views button").forEach(b => b.setAttribute("aria-pressed", "false")); draw();
      });
      V.canvas.addEventListener("pointerup", e => {
        const moved = dr && dr.moved; dr = null;
        if (V.dragTerEdge) { const h = V.dragTerEdge; V.dragTerEdge = null; if (h.moved) { const fin = clone(model); model = h.model0; commit(fin, "Terase"); rebuild(); pickTer(h.i); terList(); return; } if (moved > 4) return; }
        if (V.dragTer) { const dt = V.dragTer; V.dragTer = null; if (dt.moved) { const fin = clone(model); model = dt.model0; commit(fin, "Terase"); rebuild(); pickTer(dt.i); terList(); return; } if (moved > 4) return; }
        if (V.dragHandle) { const mv = V.dragHandle.moved; V.dragHandle = null; if (mv || moved > 4) return; }
        if (V.dragPost) { const mv = V.dragPost.moved; V.dragPost = null; if (mv || moved > 4) return; }
        if (V.dragWin) { const mv = V.dragWin.moved; V.dragWin = null; if (mv || moved > 4) return; }
        if (moved > 4) { snapName(); return; }
        const r = V.canvas.getBoundingClientRect(), ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height * 2 - 1)), V.cam);
        const ph = ray.intersectObjects(V.picks || [], false)[0];
        if (V.bucket) { bucket3d(ray, e); return; }
        if (V.addTer) { if (ph && ph.object.userData.ref && ph.object.userData.ref.k === "ter") { pickOpening(ph.object); return; } addTer3d(ray); return; }
        if (ph) { pickOpening(ph.object); return; }
        pickOpening(null);
        const hit = ray.intersectObjects(V.walls, false)[0]; if (!hit || !hit.face) return;
        const nrm = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
        const side = Math.abs(nrm.x) > Math.abs(nrm.z) ? (nrm.x > 0 ? "east" : "west") : (nrm.z > 0 ? "south" : "north");
        if (terr()) saveTerrace({ side }); else status("Terasi ieslēdz sānu panelī, tad klikšķis uz fasādes to pārvieto.");
      });
      V.canvas.addEventListener("wheel", e => { e.preventDefault(); const f = V.dist0 || V.dist; V.dist0 = Math.max(1500, Math.min(200000, f * (e.deltaY > 0 ? 1.1 : .9))); draw(); }, { passive: false });
      addEventListener("resize", () => { if (V.open) resize(); });
    }
    // krāsas spainis 3D: tas pats materiāls (BMAT) un tie paši modeļa lauki kā spainim rasējumā
    function bucket3d(ray, e) {
      const hs = ray.intersectObjects(V.grp.children, true).filter(h => h.object.userData.bk), t = hs[0] && hs[0].object.userData.bk;
      if (!t) { status("Spainis 3D: klikšķini uz fasādes, jumta pārkares, staba, terases vai lieveņa."); return; }
      const P = model.projekts || {}, SN = { north: "ziemeļu", south: "dienvidu", east: "austrumu", west: "rietumu" };
      if (e.altKey) {
        const FS = (P.fasade_side || {})[t.side], o = t.k === "post" ? model.posts[t.i] : t.k === "ter" ? model.terraces[t.i] : t.k === "porch" ? model.porch : t.k === "ov" ? { col: P.parkare_hex, ral: P.parkare_ral } : FS ? { col: FS.hex, ral: FS.ral } : { col: P.fasade_hex || TONES[lv0()].sw, ral: P.fasade_ral };
        if (!o || !o.col) { status("Šim elementam nav savas krāsas, nav ko paņemt."); return; }
        BMAT.col = o.col; BMAT.ral = o.ral || null; BMAT.tex = null; bkUI(); status("Krāsa paņemta: " + (o.ral || o.col)); return;
      }
      const col = BMAT.col || "#c68a58", ral = BMAT.ral || null, n = clone(model); n.projekts = n.projekts || {};
      if (t.k === "fas" && e.shiftKey) { n.projekts.fasade_hex = col; if (ral) n.projekts.fasade_ral = ral; else delete n.projekts.fasade_ral; delete n.projekts.fasade_side; status("Visa māja nokrāsota vienā tonī."); }
      else if (t.k === "fas") { const fs = n.projekts.fasade_side = Object.assign({}, n.projekts.fasade_side); fs[t.side] = ral ? { hex: col, ral } : { hex: col }; status("Nokrāsota " + SN[t.side] + " fasāde."); }
      else if (t.k === "ov") { n.projekts.parkare_hex = col; if (ral) n.projekts.parkare_ral = ral; else delete n.projekts.parkare_ral; status("Jumta pārkare nokrāsota."); }
      else { const o = t.k === "post" ? n.posts[t.i] : t.k === "ter" ? n.terraces[t.i] : n.porch; if (!o) return; if (BMAT.tex) { o.tex = BMAT.tex; o.texW = BMAT.texW || 1000; delete o.col; delete o.ral; status("Tekstūra uzlikta."); } else { o.col = col; if (ral) o.ral = ral; else delete o.ral; delete o.tex; status("Nokrāsots."); } }
      V.tone = lv0(); if ($("v3tone")) $("v3tone").value = V.tone; if (V.syncTones) V.syncTones(); commit(n); rebuild();
    }
    // terases pie fasādēm: klikšķis uz sienas pieliek terasi (model.terraces, tās pašas, ko zīmē plāns un fasādes) visā sienas posma garumā
    function addTer3d(ray) {
      const hit = ray.intersectObjects(V.walls, false)[0]; if (!hit || !hit.face) { status("Uzklikšķini uz mājas sienas."); return; }
      const nrm = hit.face.normal.clone().transformDirection(hit.object.matrixWorld), px = hit.point.x, py = hit.point.z, m = model;
      const o = Math.abs(nrm.x) > Math.abs(nrm.z) ? [Math.sign(nrm.x), 0] : [0, Math.sign(nrm.z)];
      const poly = m.poly && m.poly.length > 2 ? m.poly : [[0, 0], [m.W, 0], [m.W, m.D], [0, m.D]]; let best = null, bd = 1e9;
      poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length], vert = Math.abs(a[0] - b[0]) < .5; if (vert !== (o[0] !== 0)) return;
        const lo = vert ? Math.min(a[1], b[1]) : Math.min(a[0], b[0]), hi = vert ? Math.max(a[1], b[1]) : Math.max(a[0], b[0]), u = vert ? py : px, d = Math.abs((vert ? px - a[0] : py - a[1])); if (u >= lo - 50 && u <= hi + 50 && d < bd) { bd = d; best = { vert, c: vert ? a[0] : a[1], lo, hi }; } });
      if (!best || bd > 700) { status("Šai sienai terasi neizdevās piesaistīt."); return; }
      const dp = Math.max(300, +$("v3addDep").value || 2000), c = best.c, c2 = c + (best.vert ? o[0] : o[1]) * dp, n = clone(m);
      const pl = best.vert ? [[Math.min(c, c2), best.lo], [Math.max(c, c2), best.lo], [Math.max(c, c2), best.hi], [Math.min(c, c2), best.hi]] : [[best.lo, Math.min(c, c2)], [best.hi, Math.min(c, c2)], [best.hi, Math.max(c, c2)], [best.lo, Math.max(c, c2)]];
      n.terraces = (n.terraces || []).concat([{ name: "Terase " + ((n.terraces || []).length + 1), poly: pl, th: 300, corners: false, texRot: 0 }]);
      const ni = n.terraces.length - 1;
      commit(n, "Terase"); rebuild(); pickTer(ni); terList(); status("Terase pievienota. Velc zilos malu rokturus, lai brīvi mainītu dziļumu un garumu, vai klikšķini uz nākamās fasādes.");
    }
    function pickTer(i) {
      const mm = (V.picks || []).find(q => q.userData.ref && q.userData.ref.k === "ter" && q.userData.ref.i === i);
      pickOpening(mm || null);
    }
    function terList() {   // terašu saraksts: klikšķis atlasa 3D (parāda malu rokturus), slēdzis Plānā/Tikai 3D, izmērs reāllaikā, dzēšana
      const h = $("v3tList"); if (!h) return; h.textContent = "";
      const selR = V.picked && V.picked.userData.ref, selI = selR && selR.k === "ter" ? selR.i : -1;
      (model.terraces || []).forEach((t, i) => {
        const xs = t.poly.map(q => q[0]), ys = t.poly.map(q => q[1]), w = Math.max(...xs) - Math.min(...xs), d = Math.max(...ys) - Math.min(...ys);
        const r = document.createElement("div"); r.className = "v3row";
        r.style.cssText = "grid-template-columns:1fr auto auto;align-items:center;gap:4px;margin:2px 0;padding:3px 6px;border-radius:5px;cursor:pointer;" + (selI === i ? "background:rgba(34,102,216,.12);border-left:3px solid #2266d8;" : "border-left:3px solid transparent;");
        r.onclick = () => pickTer(i);
        const s = document.createElement("span"); s.textContent = `${t.name || "Terase"} · ${Math.round(w)} × ${Math.round(d)} mm`;
        const pl = document.createElement("button"); pl.type = "button"; pl.className = "v3b";
        pl.textContent = t.hidePlan ? "Tikai 3D" : "Plānā";
        pl.title = t.hidePlan ? "Pašlaik paslēpta 2D plānā — klikšķis atkal parāda arī plānā" : "Redzama gan plānā, gan 3D — klikšķis noņem no plāna, bet atstāj 3D";
        if (!t.hidePlan) pl.style.cssText = "border-color:#2266d8;color:#2266d8;";
        pl.onclick = ev => { ev.stopPropagation(); const n = clone(model); if (n.terraces[i].hidePlan) delete n.terraces[i].hidePlan; else n.terraces[i].hidePlan = true; commit(n, "Terase"); rebuild(); pickTer(i); terList(); status(n.terraces[i].hidePlan ? "Terase noņemta no plāna — paliek 3D skatā." : "Terase atkal redzama arī 2D plānā."); };
        const b = document.createElement("button"); b.type = "button"; b.className = "v3b"; b.textContent = "Dzēst"; b.onclick = ev => { ev.stopPropagation(); const n = clone(model); n.terraces.splice(i, 1); commit(n, "Terase"); rebuild(); terList(); };
        r.append(s, pl, b); h.appendChild(r);
      });
    }
    function bkUI() { $("v3bkBox").hidden = !V.bucket; $("v3bkCol").value = /^#[0-9a-f]{6}$/i.test(BMAT.col || "") ? BMAT.col : "#c68a58"; $("v3bkRal").value = BMAT.ral || ""; $("v3bkNoTex").hidden = !BMAT.tex; $("v3bkTex").textContent = BMAT.tex ? "Mainīt tekstūru" : "Tekstūra no faila"; V.canvas.style.cursor = V.bucket ? "crosshair" : ""; }
    function updateGizmo(mesh) {
      if (V.gizmo) { V.scene.remove(V.gizmo); V.gizmo = null; }
      const r = mesh && mesh.userData.ref;
      if (!r || (r.k !== "win" && r.k !== "ter")) return;
      if (r.k === "ter") {
        const t = (model.terraces || [])[r.i]; if (!t || !t.poly || t.poly.length < 3) return;
        const pl = t.poly; let ar = 0;
        for (let i = 0; i < pl.length; i++) { const a = pl[i], b = pl[(i + 1) % pl.length]; ar += a[0] * b[1] - b[0] * a[1]; }
        const sg = ar >= 0 ? 1 : -1, gg = new THREE.Group();
        const hMat = new THREE.MeshBasicMaterial({ color: 0x2266d8, depthTest: false }), eMat = new THREE.LineBasicMaterial({ color: 0xffffff, depthTest: false });
        for (let ei = 0; ei < pl.length; ei++) {
          const a = pl[ei], b = pl[(ei + 1) % pl.length], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
          if (L < 50) continue;
          const nx = sg * dy / L, ny = -sg * dx / L, mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
          const bw = Math.min(Math.max(260, L * .25), 650), c = new THREE.Mesh(new THREE.BoxGeometry(bw, 110, 150), hMat);
          c.position.set(mx, 45, my); c.rotation.y = Math.atan2(-dy, dx); c.renderOrder = 999;
          const ol = new THREE.LineSegments(new THREE.EdgesGeometry(c.geometry), eMat); ol.renderOrder = 1000; ol.raycast = () => {}; c.add(ol);
          c.userData.handle = { k: "ter", i: r.i, ei, nx, ny };
          gg.add(c);
        }
        V.gizmo = gg; V.scene.add(gg); return;
      }
      const o = (model.windows || [])[r.i]; if (!o) return;
      const H = o.o === "h", side = o.side || (H ? (o.y < model.D / 2 ? "north" : "south") : (o.x < model.W / 2 ? "west" : "east"));
      const nrm = { south: new THREE.Vector3(0, 0, 1), north: new THREE.Vector3(0, 0, -1), east: new THREE.Vector3(1, 0, 0), west: new THREE.Vector3(-1, 0, 0) }[side] || new THREE.Vector3(0, 0, 1);
      const bx = new THREE.Box3().setFromObject(mesh);
      const a0 = H ? o.x : o.y, a1 = a0 + o.len, am = (a0 + a1) / 2, z0 = o.sill || 0, z1 = o.head || 2100, zm = (z0 + z1) / 2;
      const fx = side === "east" ? bx.max.x + 55 : side === "west" ? bx.min.x - 55 : 0;
      const fz = side === "south" ? bx.max.z + 55 : side === "north" ? bx.min.z - 55 : 0;
      const posOf = (a, z) => H ? [a, z, fz] : [fx, z, a];
      const gg = new THREE.Group(), hMat = new THREE.MeshBasicMaterial({ color: 0xc45526, depthTest: false });
      [["l", a0, zm], ["r", a1, zm], ["t", am, z1], ["b", am, z0]].forEach(([edge, a, z]) => {
        const c = new THREE.Mesh(new THREE.BoxGeometry(120, 120, 120), hMat);
        const p = posOf(a, z); c.position.set(p[0], p[1], p[2]); c.renderOrder = 999;
        c.userData.handle = { k: "win", i: r.i, edge, nrm };
        gg.add(c);
      });
      V.gizmo = gg; V.scene.add(gg);
    }
    function setEmissive(mesh, hex) {
      if (!mesh || !mesh.material) return;
      (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach(m => { if (m && m.emissive) m.emissive.setHex(hex); });
    }
    function pickOpening(mesh) {
      if (realOn()) return;   // reālistiskajā skatā neko nelabo, tikai skatās   // klikšķis uz loga/durvīm/staba/terases: izcelšana, 3D rokturi un izmēri (ID sakrīt ar plāna izvēli k/i)
      setEmissive(V.picked, 0);
      V.picked = mesh; updateGizmo(mesh); terList(); if (!mesh) { draw(); return; }
      const r = mesh.userData.ref || {};
      setEmissive(mesh, r.k === "ter" ? 0x163c7a : 0x2266d8);
      const o = ({ win: model.windows, door: model.doors, gwin: model.gableWins, lwin: model.loft && model.loft.windows, post: model.posts, ter: model.terraces }[r.k] || [])[r.i];
      const nm = { win: "Logs", door: "Durvis", gwin: "Gala logs", lwin: "Mansarda logs", post: "Stabs", ter: "Terase" }[r.k] || "Elements";
      if (r.k === "ter" && o && o.poly) {
        const xs = o.poly.map(q => q[0]), ys = o.poly.map(q => q[1]);
        status(`${o.name || "Terase"}: ${Math.round(Math.max(...xs) - Math.min(...xs))} × ${Math.round(Math.max(...ys) - Math.min(...ys))} mm — velc zilos malu rokturus (dziļums/garums) vai pašu terasi`);
      } else if (r.k === "post" && o) status(`Stabs ${r.i + 1}: ${Math.round(+o.w || 200)} × ${Math.round(+o.d || +o.w || 200)} mm (x ${Math.round(o.x)}, y ${Math.round(o.y)}) — velc vai bultiņas`);
      else status(o ? `${nm} ${r.i + 1}: ${Math.round(o.len || o.w || 0) || ""}${o.head != null ? " × " + Math.round(o.head - (o.sill || 0)) : ""} mm` : nm); draw();
    }
    function snapName() {   // tuvākais iepriekšiestatītais skats prompta tekstam
      let best = VIEWS[0], bd = 999; VIEWS.forEach(v => { const va = viewAz(v[0]), d = Math.min(Math.abs(va - V.az), 360 - Math.abs(va - V.az)); if (d < bd) { bd = d; best = v; } });
      V.view = best[0]; promptUpdate();
    }
    function openV() {
      V.open = true; $("v3").hidden = false; init(); if (!V.renderer) return;
      V.tone = V.tone || lv0(); $("v3lens").value = V.lens; $("v3tone").value = V.tone; if (V.syncTones) V.syncTones(); $("v3shad").checked = !!V.shadows; if ($("v3noroof")) $("v3noroof").checked = !!V.noRoof; $("v3odere").value = (model.projekts || {}).logu_odere === "fasade" ? "fasade" : "aplodas"; syncKar(); $("v3atm").value = V.atm; terraceUI(); terList(); rebuild(); resize(); setView(V.view);
    }
    // arhīva kartītei: 3D skats 3/4 no ieejas puses un labās puses (ieeja dienvidos = 3/4 DA), ~960 px plats PNG katrā tonī
    // strādā arī tad, ja 3D logs nav atvērts (zīmē paslēptā kanvā); skatītāja kameru, toni un režīmus pēc tam atjauno
    function entrySide(m) {
      const d = (m.doors || []).find(q => q.entry); if (!d) return "south";
      return d.o === "h" ? (d.y < (m.D || 0) / 2 ? "north" : "south") : (d.x < (m.W || 0) / 2 ? "west" : "east");
    }
    async function snap(tones) {   // tones: ["peleks", "sarkans", "koks"] → [{ tone, blob }]; bez saraksta: pašreizējais tonis
      if (!V.inited) init();
      if (!V.renderer || !V.canvas) return null;
      const keys = ["tone", "az", "el", "free", "ortho", "pan", "dist0", "view", "kar", "noRoof", "shadows", "real", "w", "h"], S0 = {}; keys.forEach(k => { S0[k] = V[k]; });
      const r = V.renderer, pr = r.getPixelRatio(), W = 1440, H = 960, out = [], list = tones && tones.length ? tones : [V.tone || lv0()];
      try {
        V.view = { south: "SE", east: "NE", north: "NW", west: "SW" }[entrySide(model)]; V.az = viewAz(V.view);
        V.el = 0; V.free = false; V.ortho = false; V.pan = [0, 0, 0]; V.dist0 = null; V.kar = false; V.noRoof = false; V.shadows = false; V.real = false;
        V.w = W; V.h = H; r.setPixelRatio(1); r.setSize(W, H, false);
        for (const tk of list) {
          V.tone = tk; rebuild(); draw();
          const w = 960, h = Math.round(w * H / W), c = document.createElement("canvas"); c.width = w; c.height = h;
          c.getContext("2d").drawImage(V.canvas, 0, 0, w, h);
          out.push({ tone: tk, blob: await new Promise(ok => c.toBlob(ok, "image/png")) });
        }
      } finally {
        keys.forEach(k => { V[k] = S0[k]; }); r.setPixelRatio(pr);
        if (V.open) { if ($("v3tone")) $("v3tone").value = V.tone || ""; syncKar(); rebuild(); resize(); } else if (V.w && V.h) r.setSize(V.w, V.h, false);
      }
      return out;
    }
    function close() { const was = V.open && V.renderer; V.open = false; MMREAL.stop(); $("v3").hidden = true; if (was && window.MM_PUSH3D) window.MM_PUSH3D(); }
    $("b3d").onclick = openV;
    // izvēlēta loga, staba vai terases labošana ar taustiņiem: ←→↑↓ pārbīda (Shift = 100 mm, citādi 10), +/- platums, PgUp/PgDn augstums, Delete dzēš terasi
    function winKey(e) {
      if (/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || "")) return false;
      const r = V.picked && V.picked.userData.ref; if (!V.open || !r || (r.k !== "win" && r.k !== "post" && r.k !== "ter")) return false;
      const st = e.shiftKey ? 100 : 10, n = clone(model);
      if (r.k === "ter") {
        const t = (n.terraces || [])[r.i]; if (!t || !t.poly) return false;
        if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); e.stopPropagation(); n.terraces.splice(r.i, 1); commit(n, "Terase"); rebuild(); terList(); return true; }
        let dx = 0, dy = 0;
        if (e.key === "ArrowLeft") dx = -st;
        else if (e.key === "ArrowRight") dx = st;
        else if (e.key === "ArrowUp") dy = -st;
        else if (e.key === "ArrowDown") dy = st;
        else return false;
        t.poly = t.poly.map(p => [p[0] + dx, p[1] + dy]);
        e.preventDefault(); e.stopPropagation(); commit(n, "Terase"); const keep = r.i; rebuild(); pickTer(keep); return true;
      }
      if (r.k === "post") {
        const q = (n.posts || [])[r.i]; if (!q) return false;
        let ok = true;
        if (e.key === "ArrowLeft") q.x -= st;
        else if (e.key === "ArrowRight") q.x += st;
        else if (e.key === "ArrowUp") q.y -= st;
        else if (e.key === "ArrowDown") q.y += st;
        else if (e.key === "PageUp") q.h = (+q.h || 2400) + 100;
        else if (e.key === "PageDown") q.h = Math.max(500, (+q.h || 2400) - 100);
        else ok = false;
        if (!ok) return false;
        e.preventDefault(); e.stopPropagation(); commit(n); const keep = r.i; rebuild();
        const mm = (V.picks || []).find(p => p.userData.ref && p.userData.ref.k === "post" && p.userData.ref.i === keep); if (mm) pickOpening(mm); return true;
      }
      const o = n.windows[r.i], H = o.o === "h", lim = H ? model.W : model.D; if (!o) return false;
      const pos = H ? "x" : "y"; let ok = true;
      if (e.key === "ArrowLeft") o[pos] = Math.max(0, o[pos] - st);
      else if (e.key === "ArrowRight") o[pos] = Math.min(lim - o.len, o[pos] + st);
      else if (e.key === "+" || e.key === "=") o.len = Math.min(lim - o[pos], o.len + 100);
      else if (e.key === "-") o.len = Math.max(300, o.len - 100);
      else if (e.key === "PageUp") o.head = (o.head || 2100) + 100;
      else if (e.key === "PageDown") o.head = Math.max((o.sill || 0) + 300, (o.head || 2100) - 100);
      else ok = false;
      if (!ok) return false;
      e.preventDefault(); e.stopPropagation(); commit(n); const keep = r.i; rebuild();
      const mm = (V.picks || []).find(q => q.userData.ref && q.userData.ref.k === "win" && q.userData.ref.i === keep); if (mm) pickOpening(mm); return true;
    }
    addEventListener("keydown", e => { if (V.open && e.key === "Escape") { if (document.querySelector("dialog[open]")) return; close(); } else if (winKey(e)) return; }, true);
    // ---------- eksports uz SketchUp: tā pati detalizētā 3D aina (apvalks ar visām detaļām + terases + karkass) kā Ruby skripts ----------
    // katrs materiāls = viena PolygonMesh; koordinātas SketchUp asīs (X uz austrumiem, Y uz ziemeļiem = D - plāna y, Z uz augšu), mm
    function exportRb(m, kd, o) {
      o = o || {};   // o.shell (apvalks, noklusēti jā), o.kmesh (karkass no 3D skata), o.tags (katra daļa uz sava taga), o.quiet (bez ziņojuma loga, kopīgam eksportam)
      const D = +m.D || 0, rd = v => Math.round(v * 10) / 10;
      const isTerMesh = obj => { for (let p = obj; p; p = p.parent) if (p.userData && (p.userData.terExport || (p.userData.bk && (p.userData.bk.k === "ter" || p.userData.bk.k === "porch")))) return true; return false; };
      const mkGroup = (grp, skip, pred) => {
        grp.updateMatrixWorld(true);
        const mats = {};
        grp.traverse(o => {
          if (!o.isMesh || o === skip || !o.geometry || !o.geometry.attributes.position) return;
          if (pred && !pred(o)) return;
          const ms = Array.isArray(o.material) ? o.material : [o.material], g = o.geometry, pos = g.attributes.position, idx = g.index, v = new THREE.Vector3();
          const groups = g.groups && g.groups.length ? g.groups : [{ start: 0, count: idx ? idx.count : pos.count, materialIndex: 0 }];
          groups.forEach(gr => {
            const mt = ms[gr.materialIndex] || ms[0]; if (!mt || mt.visible === false) return;
            const op = mt.transparent ? Math.max(0, Math.min(1, mt.opacity)) : 1, hex = (mt.color ? mt.color.getHexString() : "888888"), key = hex + "_" + Math.round(op * 100);
            const M = mats[key] || (mats[key] = { hex, op, map: new Map(), V: [], T: [] });
            const vi = i => { const j = idx ? idx.getX(i) : i; v.fromBufferAttribute(pos, j).applyMatrix4(o.matrixWorld); const x = rd(v.x), y = rd(D - v.z), z = rd(v.y), k = x + "," + y + "," + z; let n = M.map.get(k); if (n == null) { n = M.V.length / 3; M.map.set(k, n); M.V.push(x, y, z); } return n; };
            const end = Math.min(gr.start + gr.count, idx ? idx.count : pos.count);
            for (let i = gr.start; i + 2 < end; i += 3) { const a = vi(i), b = vi(i + 1), c = vi(i + 2); if (a !== b && b !== c && a !== c) M.T.push(a, b, c); }
          });
        });
        return Object.values(mats).map(M => ({ hex: M.hex, op: M.op, V: M.V, T: M.T })).filter(M => M.T.length);
      };
      const r = buildScene(m), shell = mkGroup(r.grp, r.gr, x => !isTerMesh(x)), ter = mkGroup(r.grp, r.gr, isTerMesh);
      const parts = o.shell === false ? [] : [{ name: "MM " + m.id, tag: o.tags ? "Apvalks" : "", mats: shell }];
      if (o.shell !== false && ter.length) parts.push({ name: "Terase", tag: "Terase", mats: ter });
      const kdat = o.kmesh === false ? null : kd || V.kdata || KAR_SNAP;
      if (kdat) { try { parts.push({ name: "KARKASS", tag: o.tags ? "Karkass" : "", mats: mkGroup(buildFrame(kdat, "")) }); } catch (e) { console.error("karkass eksportam:", e.message); } }
      if (!parts.length) return "";
      const tag = String(m.id).replace(/[^A-Za-z0-9]/g, "_").replace(/^[^A-Za-z]/, "X$&"), js = JSON.stringify(parts.map(p => [p.name, p.tag, p.mats.map(q => [q.hex, q.op, q.V, q.T])]));
      const n = parts.reduce((s, p) => s + p.mats.reduce((t, q) => t + q.T.length / 3, 0), 0);
      return ["# encoding: UTF-8", `# MM Homes 3D modelis ar visām detaļām: ${m.id} (SBE Architect). Apvalks (sienas, jumts, logi, durvis, aplodas, teknes, lāseņi), terases un ražošanas karkass.`,
        `module MM3D${tag}`, `  PARTS = ${js}`, "  def self.run", "    model = Sketchup.active_model", `    model.start_operation('MM 3D: ${String(m.id).replace(/'/g, "")}', true)`, "    begin",
        "      PARTS.each do |nm, tg, mats|", "        grp = model.entities.add_group", "        grp.name = nm", "        grp.layer = (model.layers[tg] || model.layers.add(tg)) unless tg.empty?",
        "        mats.each do |hex, op, vs, ts|", "          mat = model.materials.add(\"MM_#{hex}_#{(op * 100).round}\")", "          mat.color = Sketchup::Color.new(hex[0, 2].to_i(16), hex[2, 2].to_i(16), hex[4, 2].to_i(16))", "          mat.alpha = op if op < 1",
        "          mesh = Geom::PolygonMesh.new", "          pts = (0...vs.size / 3).map { |i| mesh.add_point(Geom::Point3d.new(vs[3 * i].mm, vs[3 * i + 1].mm, vs[3 * i + 2].mm)) }",
        "          ts.each_slice(3) { |a, b, c| mesh.add_polygon(pts[a], pts[b], pts[c]) }", "          grp.entities.add_faces_from_mesh(mesh, 0, mat, mat)", "        end",
        "        grp.entities.grep(Sketchup::Edge).each { |e| f = e.faces; e.soft = e.smooth = true if f.size == 2 && f[0].normal.parallel?(f[1].normal) }   # trijstūru šuves koplanārās virsmās paslēptas",
        "      end", "      model.commit_operation", `      ${o.quiet ? "puts" : "UI.messagebox"}("MM 3D ${String(m.id).replace(/"/g, "")}: ${n} trijstūri, #{PARTS.size} grupas (${parts.map(p => p.name === "KARKASS" ? "karkass" : p.name === "Terase" ? "terase" : "apvalks").join(", ")}).")`,
        "    rescue StandardError => e", "      model.abort_operation", "      UI.messagebox(\"MM 3D eksports neizdevās:\\n#{e.message}\")", "    end", "  end", "end", `MM3D${tag}.run if Sketchup.active_model`, ""].join("\n");
    }
    // ---------- konstrukcijas slāņi SketchUp (pīrāgi S1 ārsienas, S2 starpsienas, G1 grīda, J1 jumts) ----------
    // katrs elements sava grupa, tajā katrs slānis sava grupa uz taga ar slāņa nosaukumu (Latojums 25x45, OSB, Ģipsis …); vecāku grupas bez taga
    // ārsienu stūri: slāņi nepārklājas (viena siena iet cauri, otra piebīdās); jumta slāņi pie kores nozāģēti vertikāli
    function layersRb(m, o) {
      o = o || {};
      const D = +m.D || 0, P = m.projekts || {}, PL = P.piragi_layers || {}, rd = v => Math.round(v * 10) / 10;
      const LY = k => (PL[k] || (LAYERS0[k] || {}).layers || []).filter(l => l[2] !== "n").map(l => [String(l[0]), Math.max(0, +l[1] || 0), l[2] || ""]);
      const tk = V.tone || lv0(), wallHex = String((tk === lv0() && P.sienas_hex) || TONES[tk].sw || "#888888").replace("#", "");
      const colOf = (nm, kd) => kd === "h" ? wallHex : kd === "glass" ? "9fc3d6" : kd === "door" ? "6b5a48" : { m: "9db7c9", a: "d9b98a", i: "e8d27a", o: "c9a46c", k: "ededea" }[kd]
        || (/OSB|durel/i.test(nm) ? "c9a46c" : /ģips|ģipš/i.test(nm) ? "ededea" : /jumta segum/i.test(nm) ? "40464b" : /latoj|vainag|C24|kāpn/i.test(nm) ? "d9b98a" : /membr|izol|siets|barjer|lenta/i.test(nm) ? "9db7c9" : "d8d2c6");
      const mats = [], mIdx = {}, matOf = (nm, kd) => { if (mIdx[nm] == null) { mIdx[nm] = mats.length; mats.push(["MM " + nm, colOf(nm, kd), kd === "glass" ? .35 : kd === "m" ? .6 : 1]); } return mIdx[nm]; };
      const SU = p => [rd(p[0]), rd(D - p[1]), rd(p[2])], SUd = v => [+(+v[0]).toFixed(4), +(-v[1]).toFixed(4), +(+v[2]).toFixed(4)];
      const add3 = (p, v, s) => [p[0] + v[0] * s, p[1] + v[1] * s, p[2] + v[2] * s], norm = v => { const l = Math.hypot(v[0], v[1], v[2] || 0) || 1; return [v[0] / l, v[1] / l, (v[2] || 0) / l]; };
      const clean = a => a.filter((p, i) => { const q = a[(i + a.length - 1) % a.length]; return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > .5; });
      const E = [], elem = nm => { const e = [nm, []]; E.push(e); return e[1]; };
      let nL = 0; const tags = new Set();
      const push = (el, nm, kd, typ, A, B, dir, d) => {   // typ "p": A kontūra, B ailas, dir, biezums d (0 = tikai plakne); "m": A apakša, B augša
        if (typ === "p") { A = clean(A); if (A.length < 3) return; B = (B || []).map(clean).filter(h => h.length > 2); }
        el.push([nm, matOf(nm, kd), typ, A.map(SU), typ === "p" ? B.map(h => h.map(SU)) : B.map(SU), dir ? SUd(dir) : [0, 0, 1], rd(d)]); nL++; tags.add(nm);
      };
      // latojums (slāņa tips "a"): atsevišķas latas ar soli, nevis vienlaidu slānis. Latas platums no nosaukuma (25x100 -> 100),
      // virziens: "Hor"/instalācijas/platas (>=100) horizontāli, "Vert"/šauras vertikāli (jumtā: gar slīpumu); solis: instalācijas c410, ārējais horizontālais c650 (pirmā 100 no apakšas), vertikālais c600, jumta horizontālais c350
      const latSpec = (nm, roof) => { const mm = /(\d+)\s*[x×]\s*(\d+)/i.exec(nm), w = mm ? +mm[2] : 45;
        const o = /vert/i.test(nm) ? "v" : /hor|instal/i.test(nm) ? "h" : roof ? "h" : w >= 100 ? "h" : "v";
        const c = /instal/i.test(nm) || (roof && !/hor|vert/i.test(nm)) ? 410 : o === "v" ? 600 : roof ? 350 : 650;
        return { w, o, c, first: o === "h" && !roof && !/instal/i.test(nm) ? 100 : 0 }; };
      const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
      const clip2 = (pl, f) => { const out = []; for (let k = 0; k < pl.length; k++) { const p = pl[k], q = pl[(k + 1) % pl.length], fp = f(p), fq = f(q); if (fp >= 0) out.push(p); if ((fp >= 0) !== (fq >= 0)) { const t = fp / (fp - fq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } } return out; };
      const battens = (el, nm, kd, A, H, e1, e2, dir, t, roof) => {   // A, H: 3D kontūra un ailas plaknē; e1 horizontāli plaknē, e2 uz augšu plaknē
        if (t <= 0) return push(el, nm, kd, "p", A, H, dir, t);
        const sp = latSpec(nm, roof), O = A[0], to2 = p => { const v = sub3(p, O); return [dot3(v, e1), dot3(v, e2)]; }, to3 = ([a, b]) => [O[0] + e1[0] * a + e2[0] * b, O[1] + e1[1] * a + e2[1] * b, O[2] + e1[2] * a + e2[2] * b];
        const P2 = A.map(to2), H2 = (H || []).map(h => h.map(to2)), ax = sp.o === "h" ? 1 : 0, bx = 1 - ax;   // ax: koordināta, pa kuru latas atkārtojas
        const lo = Math.min(...P2.map(p => p[ax])), hi = Math.max(...P2.map(p => p[ax])), out = [];
        for (let c0 = lo + sp.first; c0 + 10 < hi; c0 += sp.c) {
          const c1 = Math.min(c0 + sp.w, hi);
          let pcs = [clip2(clip2(P2, p => p[ax] - c0), p => c1 - p[ax])];
          H2.forEach(h => { const h0 = Math.min(...h.map(p => p[ax])), h1 = Math.max(...h.map(p => p[ax])); if (h1 <= c0 || h0 >= c1) return;
            const g0 = Math.min(...h.map(p => p[bx])), g1 = Math.max(...h.map(p => p[bx]));
            pcs = pcs.flatMap(pc => [clip2(pc, p => g0 - p[bx]), clip2(pc, p => p[bx] - g1)]); });
          pcs.forEach(pc => { if (pc.length > 2) { const ar = pc.reduce((s_, p, i) => { const q = pc[(i + 1) % pc.length]; return s_ + p[0] * q[1] - q[0] * p[1]; }, 0); if (Math.abs(ar) > 400) out.push(clean(pc.map(to3)).map(SU)); } });
        }
        if (out.length) { el.push([nm, matOf(nm, kd), "b", out.filter(o => o.length > 2), [], SUd(dir), rd(t)]); nL++; tags.add(nm); }
      };
      const geo = []; skpRb(m, geo);
      // ārsienas: stūros izliektā stūrī cauri iet siena ar lielāku |dx| (slānis līdz savai ārējai plaknei), otra piebīdās (līdz iekšējai); ieliektā otrādi un pagarina
      const walls = geo.filter(g => g.k === "s" && g.mat === "M_WALL"), S1 = LY("S1"), nW = walls.length;
      const W3 = walls.map(g => { const a = g.outer[0], b = g.outer[1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return { a, b, L, d: [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n: norm([g.dir[0], g.dir[1], 0]) }; });
      const thru = (i, j) => { const x = Math.abs(W3[i].d[0]), y = Math.abs(W3[j].d[0]); return x > y + 1e-6 || (Math.abs(x - y) <= 1e-6 && i < j); };
      const corner = (i, j) => { const e = W3[i], f = W3[j]; if (i === j || Math.hypot(e.b[0] - f.a[0], e.b[1] - f.a[1]) > 2) return null; const c = f.d[0] * e.n[0] + f.d[1] * e.n[1]; return Math.abs(c) < .2 ? null : c > 0 ? "x" : "v"; };
      const ins = (c, th, s0, s1) => !c ? 0 : c === "x" ? (th ? s0 : s1) : (th ? -s1 : -s0);
      const cut = (pl, f) => { const out = []; for (let k = 0; k < pl.length; k++) { const p = pl[k], q = pl[(k + 1) % pl.length], fp = f(p), fq = f(q); if (fp >= 0) out.push(p); if ((fp >= 0) !== (fq >= 0)) { const t = fp / (fp - fq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]); } } return out; };
      walls.forEach((g, i) => {
        const w = W3[i], pi = (i + nW - 1) % nW, ni = (i + 1) % nW, cA = corner(pi, i), cB = corner(i, ni), tA = thru(i, pi), tB = thru(i, ni), nv = w.n;
        const u = p => (p[0] - w.a[0]) * w.d[0] + (p[1] - w.a[1]) * w.d[1], el = elem(g.name); let s = 0;
        S1.forEach(([nm, t, kd]) => {
          const lo = ins(cA, tA, s, s + t), hi = w.L - ins(cB, tB, s, s + t);
          const fit = pl => cut(cut(pl.map(p => { const uu = u(p); return lo < 0 && Math.abs(uu) < 1 ? add3(p, [w.d[0], w.d[1], 0], lo) : hi > w.L && Math.abs(uu - w.L) < 1 ? add3(p, [w.d[0], w.d[1], 0], hi - w.L) : p; }), p => u(p) - lo), p => hi - u(p)).map(p => add3(p, nv, s));
          if (kd === "a") battens(el, nm, kd, fit(g.outer), (g.holes || []).map(fit), [w.d[0], w.d[1], 0], [0, 0, 1], g.dir, t, false);
          else push(el, nm, kd, "p", fit(g.outer), (g.holes || []).map(fit), g.dir, t);
          s += t;
        });
      });
      // starpsienas: S2 slāņi proporcionāli sienas biezumam
      const S2 = LY("S2"), s2 = S2.reduce((a, l) => a + l[1], 0) || 1;
      geo.filter(g => g.k === "s" && g.name === "Starpsiena").forEach((g, i) => { const f = g.d / s2, dv = norm(g.dir), el = elem("Starpsiena " + (i + 1)); let s = 0;
        S2.forEach(([nm, t, kd]) => { push(el, nm, kd, "p", g.outer.map(p => add3(p, dv, s)), (g.holes || []).map(h => h.map(p => add3(p, dv, s))), g.dir, t * f); s += t * f; }); });
      // grīda: G1 no ±0,000 uz leju
      const G1 = LY("G1");
      geo.filter(g => g.k === "s" && g.name === "Grīda").forEach(g => { const el = elem("Grīda"); let s = 0; G1.forEach(([nm, t, kd]) => { s += t; push(el, nm, kd, "p", g.outer.map(p => [p[0], p[1], -s]), [], [0, 0, 1], t); }); });
      // jumts: J1 no apakšas (ģipsis) uz augšu; teknes mala perpendikulāri slīpumam, kore un čukurs vertikāli
      const J1 = LY("J1").slice().reverse();
      geo.filter(g => g.k === "s" && g.mat === "M_ROOF").forEach(g => { const nv = norm(g.dir), zmin = Math.min(...g.outer.map(p => p[2])), cz = nv[2] || 1, el = elem(g.name);
        const sh = s => g.outer.map(p => p[2] > zmin + 1 ? [p[0], p[1], p[2] + s / cz] : add3(p, nv, s)); let s = 0;
        const e1 = norm([-nv[1], nv[0], 0]), e2a = [nv[1] * e1[2] - nv[2] * e1[1], nv[2] * e1[0] - nv[0] * e1[2], nv[0] * e1[1] - nv[1] * e1[0]], e2 = e2a[2] < 0 ? e2a.map(v => -v) : e2a;
        J1.forEach(([nm, t, kd]) => { if (kd === "a" && t > 0) battens(el, nm, kd, sh(s), [], e1, e2, g.dir, t, true); else push(el, nm, kd, t > 0 ? "m" : "p", sh(s), t > 0 ? sh(s + t) : [], g.dir, t); s += t; }); });
      // pārējais: mansarda pārsegums, kāpnes, terases, lievenis, stikli, durvis
      geo.filter(g => g.k === "s" && (g.name === "Mansarda pārsegums" || g.mat === "M_STAIR")).forEach(g => push(elem(g.name), g.name, "", "p", g.outer, g.holes || [], g.dir, g.d));
      { const deckL = (el, tg, pl, top, th) => { if (!pl || pl.length < 3) return; push(el, tg, "door", "p", pl.map(([x, y]) => [x, y, top - th]), [], [0, 0, 1], th); };
        const elT = elem("Terase");
        (m.terraces || []).forEach(t => deckL(elT, "Terase", t.poly, -25 + (+t.up || 0), Math.max(60, (+t.th || 300) - 25)));
        const trL = terraceRect(m);
        if (trL) deckL(elT, "Terase", [[trL[0], trL[1]], [trL[2], trL[1]], [trL[2], trL[3]], [trL[0], trL[3]]], -25, 275);
        if (m.porch) {
          const elP = elem("Lievenis");
          deckL(elP, "Lievenis", m.porch.poly, -25, 275);
          const s = m.porch.step, sp = m.porch.stepPoly || (s && [[s[0], s[1]], [s[2], s[1]], [s[2], s[3]], [s[0], s[3]]]);
          if (sp) deckL(elP, "Lievenis", sp, -165, 135);
        }
      }
      { const el = elem("Logi"); geo.filter(g => g.k === "g").forEach(g => push(el, "Logi (stikli)", "glass", "p", g.pts, [], [g.n[0], g.n[1], 0], 0)); }
      { const el = elem("Durvis"); geo.filter(g => g.k === "d").forEach(g => push(el, "Durvis", "door", "p", g.pts, [], [g.n[0], g.n[1], 0], 0)); }
      const E1 = E.filter(e => e[1].length);
      if (!E1.length) return "";
      const tag = String(m.id).replace(/[^A-Za-z0-9]/g, "_").replace(/^[^A-Za-z]/, "X$&"), id = String(m.id).replace(/["'#\\]/g, "");
      return ["# encoding: UTF-8", `# MM Homes konstrukcijas slāņi: ${m.id} (SBE Architect). Katrs pīrāga slānis savā grupā uz taga ar slāņa nosaukumu.`,
        `module MMKons${tag}`, `  M = ${JSON.stringify(mats)}`, `  E = ${JSON.stringify(E1)}`,
        "  def self.pt(p) Geom::Point3d.new(p[0].mm, p[1].mm, p[2].mm) end",
        "  def self.face(e, pts) e.add_face(pts.map { |p| pt(p) }) rescue nil end",
        "  def self.run",
        "    model = Sketchup.active_model", `    model.start_operation('MM konstrukcija: ${id}', true)`, "    begin",
        "      mats = M.map { |nm, hex, a| x = model.materials[nm] || model.materials.add(nm); x.color = Sketchup::Color.new(hex[0, 2].to_i(16), hex[2, 2].to_i(16), hex[4, 2].to_i(16)); x.alpha = a if a < 1; x }",
        "      root = model.entities.add_group", `      root.name = 'MM ${id} konstrukcija'`,
        "      E.each do |en, ls|",
        "        eg = root.entities.add_group", "        eg.name = en",
        "        ls.each do |tg, mi, k, a, b, dir, d|",
        "          g = eg.entities.add_group", "          g.name = tg", "          g.layer = model.layers[tg] || model.layers.add(tg)", "          g.material = mats[mi]", "          e = g.entities",
        "          if k == 'b'   # latas: katra kontūra izspiesta pa dir",
        "            a.each { |o| f = face(e, o); next unless f; f.reverse! if f.normal.dot(Geom::Vector3d.new(*dir)) < 0; f.pushpull(d.mm) }",
        "          elsif k == 'p'   # kontūra ar ailām, izspiesta pa dir",
        "            next unless face(e, a)",
        "            b.each { |h| x = face(e, h); x.erase! if x && x.valid? && x.area < e.grep(Sketchup::Face).map(&:area).max }",
        "            e.grep(Sketchup::Edge).select { |x| x.valid? && x.faces.empty? }.each(&:erase!)",
        "            f = e.grep(Sketchup::Face).max_by(&:area)",
        "            if f && d > 0",
        "              f.reverse! if f.normal.dot(Geom::Vector3d.new(*dir)) < 0",
        "              f.pushpull(d.mm)",
        "            end",
        "          else          # apakšas un augšas kontūra (vienāds punktu skaits) + sānu skaldnes",
        "            face(e, a)", "            face(e, b)",
        "            a.size.times { |i| j = (i + 1) % a.size; face(e, [a[i], a[j], b[j], b[i]]) || (face(e, [a[i], a[j], b[j]]); face(e, [a[i], b[j], b[i]])) }",
        "          end",
        "          e.grep(Sketchup::Edge).each { |x| f = x.faces; x.soft = x.smooth = true if f.size == 2 && f[0].normal.parallel?(f[1].normal) }",
        "        end",
        "      end",
        "      model.commit_operation",
        `      ${o.quiet ? "puts" : "UI.messagebox"}("MM konstrukcija ${id}: ${nL} slāņu grupas, ${tags.size} tagi (pēc slāņu nosaukumiem).")`,
        "    rescue StandardError => e", "      model.abort_operation", "      UI.messagebox(\"MM konstrukcijas slāņi neizdevās:\\n#{e.message}\")", "    end", "  end", "end", `MMKons${tag}.run if Sketchup.active_model`, ""].join("\n");
    }
    window.MM_VIZ3D = { open: openV, snap, state: V, prompt: promptText, model: () => model, exportRb, layersRb };
  })();
