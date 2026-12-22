// [MM] L, T un U formas jumts: kopīgs redaktoram (lapa.html) un modeļa lapām (build_model.py).
// kGridPoly: taisnstūru (on) apvienojums mīnus izgriezumi (off) → kontūra pulksteņrādītāja virzienā, sākot no augšējā kreisā stūra; null, ja nesaskaras.
function kGridPoly(on, off) {
  const xs = [...new Set(on.concat(off).flatMap(r => [r[0], r[0] + r[2]]))].sort((a, b) => a - b), ys = [...new Set(on.concat(off).flatMap(r => [r[1], r[1] + r[3]]))].sort((a, b) => a - b);
  const inr = (r, x, y) => x > r[0] && x < r[0] + r[2] && y > r[1] && y < r[1] + r[3], C = [];
  for (let j = 0; j < ys.length - 1; j++) { C.push([]); for (let i = 0; i < xs.length - 1; i++) { const cx = (xs[i] + xs[i + 1]) / 2, cy = (ys[j] + ys[j + 1]) / 2; C[j].push(on.some(r => inr(r, cx, cy)) && !off.some(r => inr(r, cx, cy))); } }
  const ny = C.length, nx = ny ? C[0].length : 0, at = (i, j) => i >= 0 && j >= 0 && i < nx && j < ny && C[j][i], cells = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (C[j][i]) cells.push([i, j]);
  if (!cells.length) return null;
  const seen = new Set([cells[0].join()]), st = [cells[0]]; while (st.length) { const [i, j] = st.pop(); [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([a, b]) => { const k = (i + a) + "," + (j + b); if (at(i + a, j + b) && !seen.has(k)) { seen.add(k); st.push([i + a, j + b]); } }); }
  if (seen.size !== cells.length) return null;
  const E = new Map(); cells.forEach(([i, j]) => { const x0 = xs[i], x1 = xs[i + 1], y0 = ys[j], y1 = ys[j + 1];
    if (!at(i, j - 1)) E.set(x0 + "," + y0, [x1, y0]); if (!at(i + 1, j)) E.set(x1 + "," + y0, [x1, y1]); if (!at(i, j + 1)) E.set(x1 + "," + y1, [x0, y1]); if (!at(i - 1, j)) E.set(x0 + "," + y1, [x0, y0]); });
  const start = [...E.keys()][0], out = []; let k = start, g = 0; do { const b = E.get(k); if (!b || g++ > 4000) return null; out.push(k.split(",").map(Number)); k = b.join(); } while (k !== start);
  if (out.length !== E.size) return null;
  const o2 = out.filter((q, i, A) => { const a = A[(i + A.length - 1) % A.length], b = A[(i + 1) % A.length]; return !((a[0] === q[0] && q[0] === b[0]) || (a[1] === q[1] && q[1] === b[1])); });
  const i0 = o2.reduce((b, q, i) => (q[1] < o2[b][1] || (q[1] === o2[b][1] && q[0] < o2[b][0]) ? i : b), 0); return o2.slice(i0).concat(o2.slice(0, i0));
}

// Jumta kontūra: ja modelim ir kontūra no blokiem, jumts iet pāri robiem (bloku apvienojums bez robiem), citādi m.poly.
function roofPolyOf(m) {
  const K = m.kontura, bl = K && (K.bloki || []).map(b => b.r);
  if (bl && bl.length) { const P = kGridPoly(bl, []); if (P) return P; }
  return m.poly || [];
}

// Jumta korpusi (L, T, U un līdzīgām kontūrām): galvenais korpuss = josla visā mājas garumā, spārni = taisnstūri, kas tai pieslēdzas no sāniem.
// Atgriež { A: galvenās kores ass (0 = x, 1 = y), q0, q1: joslas malas, wings: [{ a, b: spārns gar kori, lo: pie q0 (true) vai q1, len }] } vai null.
// No vairākiem dalījumiem ņem to, kur neviens spārns nav platāks par galveno korpusu, tad to, kur spārnu mazāk. Tas pats kods Python: karkass.py roof_wings.
function roofWings(poly, W, D) {
  const n = (poly || []).length; if (n < 6 || !poly.every((p, i) => { const q = poly[(i + 1) % n]; return Math.abs(p[0] - q[0]) < 1 || Math.abs(p[1] - q[1]) < 1; })) return null;
  const uniq = k => [...new Set(poly.map(p => Math.round(p[k])))].sort((a, b) => a - b), ins = (x, y) => { let c = false; for (let i = 0, j = n - 1; i < n; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  let best = null;
  for (const A of [0, 1]) {
    const us = uniq(A), qs = uniq(1 - A), U = us[us.length - 1], rows = [];   // rows[k] = kontūras posmi [a, b] joslā qs[k]..qs[k + 1]
    for (let k = 0; k < qs.length - 1; k++) { const R = [], q = (qs[k] + qs[k + 1]) / 2; for (let i = 0; i < us.length - 1; i++) { const u = (us[i] + us[i + 1]) / 2; if (!(A ? ins(q, u) : ins(u, q))) continue; const l = R[R.length - 1]; if (l && l[1] === us[i]) l[1] = us[i + 1]; else R.push([us[i], us[i + 1]]); } rows.push(R); }
    const full = r => r.length === 1 && r[0][0] === us[0] && r[0][1] === U;
    for (let k0 = 0; k0 < rows.length; k0++) {
      if (!full(rows[k0]) || (k0 && full(rows[k0 - 1]))) continue;
      let k1 = k0; while (k1 + 1 < rows.length && full(rows[k1 + 1])) k1++;
      const wings = []; let ok = true;
      [[k0 - 1, -1, true], [k1 + 1, 1, false]].forEach(([st, d, lo]) => {
        let act = null;
        for (let k = st; k >= 0 && k < rows.length; k += d) { const h = qs[k + 1] - qs[k];
          if (!act) { act = rows[k].map(r => ({ a: r[0], b: r[1], lo, len: h })); wings.push(...act); }
          else { const nx = rows[k].map(r => act.find(w => w.a === r[0] && w.b === r[1])); if (nx.some(w => !w)) { ok = false; return; } nx.forEach(w => { w.len += h; }); act = nx; } }
      });
      if (!ok || !wings.length) continue;
      const dm = qs[k1 + 1] - qs[k0], wide = wings.some(w => w.b - w.a > dm + 1), key = (wide ? 100 : 0) + wings.length;
      if (!best || key < best.key) best = { key, A, q0: qs[k0], q1: qs[k1 + 1], wings };
    }
  }
  return best;
}

// Vai kontūra ir īsta L, T vai U māja (spārni, nevis ieejas robs): tad jaunai kontūrai ielejas ieslēdz uzreiz.
function roofWingsBig(m) {
  const w = roofWings(roofPolyOf(m), m.W, m.D); if (!w) return false;
  return roofPolyOf(m).length === 6 || w.wings.every(q => q.b - q.a >= 2500 && q.len >= 2000 && w.wings.every(r => r === q || r.lo !== q.lo || r.a - q.b >= 2000 || q.a - r.b >= 2000));
}

// Jumts ar ielejām ieslēgts: jumts.L = true, vai kontūrā ir vairāki bloki un jumts.L nav false. Četrslīpju un vienslīpu jumtam nav.
function roofLOn(m) {
  const J = m.jumts || {};
  if (+J.hip || /^(cetr|četr|vienslip|parapet)/i.test(J.forma || "")) return false;
  if (J.L === false) return false;
  return !!J.L || ((m.kontura && m.kontura.bloki) || []).length >= 2;
}

// ---- L, T un U formas jumts: galvenais divslīpju jumts un katram spārnam savs, ar ielejām. Atgriež null, ja kontūrai nav spārnu vai jumts ir četrslīpju. ----
// Galvenā daļa ir pilna garuma josla, spārna kore ieiet galvenās daļas slīpnē (dalījums: roofWings).
// jumts.pitch = galvenās daļas slīpums; jumts.pitch_sparns = spārna slīpums (nav = tāds pats); jumts.kore_kopiga = true: spārna slīpumu
// rēķina, lai abu daļu kores būtu vienā augstumā. Spārns nekad nav augstāks par galveno kori. Spārna sānu pārkare ir tāda, lai dzega būtu
// vienā augstumā ar galvenās daļas dzegu (ieleja sākas stūrī).
function roofL(m) {
  const J = m.jumts || {}, P = m.projekts || {}, poly = roofPolyOf(m);
  if (!roofLOn(m)) return null;
  const B = roofWings(poly, m.W, m.D); if (!B) return null;
  const tan = Math.tan((J.pitch || 30) * Math.PI / 180), eave = J.eave || 2600, ov = +J.ov || 0, OS = P.ov_side || {}, od = q => (OS[q] != null && !isNaN(+OS[q])) ? +OS[q] : ov;
  // kanoniskās koordinātas: u gar galveno kori, v no galvenās daļas malas, pie kuras ir spārns (tuvie spārni ir v < 0, tālie v > dm)
  const A = B.A, U = A ? m.D : m.W, dm = B.q1 - B.q0, s = B.wings.some(w => w.lo) ? 1 : -1, v0 = s > 0 ? B.q0 : B.q1;
  const w3 = (u, v, z) => { const q = v0 + s * v; return A ? [q, u, z] : [u, q, z]; }, toUV = (x, y) => { const u = A ? y : x, q = A ? x : y; return [u, (q - v0) * s]; };
  const sd = A ? { u0: "north", u1: "south", far: s > 0 ? "east" : "west", wg: s > 0 ? "west" : "east" } : { u0: "west", u1: "east", far: s > 0 ? "south" : "north", wg: s > 0 ? "north" : "south" };
  const h = d => eave + d * tan, hr = h(dm / 2), oN = od(sd.wg), oF = od(sd.far);
  const WG = B.wings.map(w => {
    const near = w.lo === (s > 0), hw = (w.b - w.a) / 2, tMax = (dm / 2) * tan / hw;   // tMax: spārna slīpums, pie kura abu kores ir vienā augstumā
    let t = J.kore_kopiga ? tMax : (J.pitch_sparns ? Math.tan(+J.pitch_sparns * Math.PI / 180) : tan); if (!(t > 0)) t = tan; t = Math.min(t, tMax);
    const hg = eave + hw * t, o = near ? oN : oF;
    return { a: w.a, b: w.b, wc: (w.a + w.b) / 2, dw: w.len, near, t, hg, o, os: o * tan / t, vR: (hg - eave) / tan, hW: u => eave + Math.min(u - w.a, w.b - u) * t };   // os: spārna sānu pārkare (dzega vienā augstumā), vR: kur spārna kore ieiet galvenajā slīpnē
  }).sort((p, q) => (q.near - p.near) || p.a - q.a);
  const at0 = WG.find(w => w.a === 0), at1 = WG.find(w => w.b === U), o0 = at0 ? at0.os : od(sd.u0), o1 = at1 ? at1.os : od(sd.u1);
  const dv = (du, dvv) => { const q = w3(du, dvv * s === 0 ? 0 : dvv, 0), o = w3(0, 0, 0); return [q[0] - o[0], q[1] - o[1], 2]; };
  const z = (x, y) => {
    const [u, v] = toUV(x, y), side = v <= dm / 2, cand = WG.filter(w => w.near === side), out = v < 0 || v > dm;
    if (out && cand.length) return cand.reduce((b, w) => { const d = Math.abs(u - w.wc) - (w.b - w.a) / 2; return d < b[0] ? [d, w] : b; }, [1e9, null])[1].hW(u);
    return cand.reduce((zz, w) => u > w.a && u < w.b ? Math.max(zz, w.hW(u)) : zz, h(Math.min(v, dm - v)));
  };
  // galvenā slīpne vienā pusē: dzega ar ierobiem pie spārniem (ielejas), kore; vf = attālums no šīs puses malas
  const half = near => { const f = v => near ? v : dm - v, o = near ? oN : oF, ws = WG.filter(w => w.near === near), e = [[-o0, f(-o), h(-o)]];
    ws.forEach(w => e.push([w.a - w.os, f(-o), h(-o)], [w.wc, f(w.vR), w.hg], [w.b + w.os, f(-o), h(-o)]));
    return { ws, pts: [...e, [U + o1, f(-o), h(-o)], [U + o1, dm / 2, hr], [-o0, dm / 2, hr]] }; };
  const fr = half(false), nr = half(true), many = WG.length > 1, slopes = [
    { name: "Jumts, galvenā tālā slīpne" + (fr.ws.length ? " ar ieleju" : ""), pts: fr.pts, dir: dv(0, 1) },
    { name: "Jumts, galvenā slīpne ar ieleju", pts: nr.pts, dir: dv(0, -1) }];
  // dzegas notekām: [sākums, beigas, mala]; 60 mm ārpus jumta malas
  const E = (u0, v0_, u1, v1, zz, key) => [w3(u0, v0_, zz), w3(u1, v1, zz), key], eaves = [];
  WG.forEach((w, i) => { const f = v => w.near ? v : dm - v, nm = many ? `Jumts, ${i + 1}. spārna slīpne ` : "Jumts, spārna slīpne ", zz = h(-w.o), end = f(-w.dw - w.o);
    slopes.push({ name: nm + 1, pts: [[w.a - w.os, end, zz], [w.a - w.os, f(-w.o), zz], [w.wc, f(w.vR), w.hg], [w.wc, end, w.hg]], dir: dv(-1, 0) },
      { name: nm + 2, pts: [[w.b + w.os, end, zz], [w.b + w.os, f(-w.o), zz], [w.wc, f(w.vR), w.hg], [w.wc, end, w.hg]], dir: dv(1, 0) }); });
  [[fr, false, oF, sd.far], [nr, true, oN, sd.wg]].forEach(([S, near, o, key]) => { const f = v => near ? v : dm - v; let u = -o0;
    S.ws.forEach(w => { if (w.a > 0) eaves.push(E(u, f(-o - 60), w.a - w.os, f(-o - 60), h(-o), key)); eaves.push(E(w.a - w.os - 60, f(-o), w.a - w.os - 60, f(-w.dw - o), h(-o), sd.u0), E(w.b + w.os + 60, f(-o), w.b + w.os + 60, f(-w.dw - o), h(-o), sd.u1)); u = w.b + w.os; });
    if (!S.ws.length || S.ws[S.ws.length - 1].b < U) eaves.push(E(u, f(-o - 60), U + o1, f(-o - 60), h(-o), key)); });
  const deg = t => Math.round(Math.atan(t) * 1800 / Math.PI) / 10, top = WG.reduce((b, w) => w.hg > b.hg ? w : b);
  return { z, slopes: slopes.map(q => ({ name: q.name, dir: q.dir, pts: q.pts.map(([u, v, zz]) => w3(u, v, zz)) })), eaves, ridge: Math.max(hr, top.hg), A, poly, dm, sparni: WG.length, kore: { galvena: Math.round(hr), sparns: Math.round(top.hg) }, slipums: { galvena: deg(tan), sparns: deg(top.t) } };
}

// Fasāžu profili no plaknēm (ar pārkarēm): katrai pusei edge = skatītājam tuvākā jumta mala un top = augstākais punkts pa u (mm no fasādes kreisās malas; ārpus sienām u < 0 vai u > garums).
function roofLProf(slopes, W, D) {
  const out = {};
  [["south", 0, 1, false], ["north", 0, -1, true], ["east", 1, 1, true], ["west", 1, -1, false]].forEach(([sd, k, sg, flip]) => {   // k: ass gar fasādi, sg: lielāks sg·dziļums = tuvāk skatītājam
    const span = k ? D : W, S = slopes.map(s => s.pts.map(p => [flip ? span - p[k] : p[k], -sg * p[1 - k], p[2]])), us = S.flat().map(p => p[0]), a = Math.min(...us), b = Math.max(...us), U = [...us, 0, span];
    for (let u = Math.ceil(a / 50) * 50; u < b; u += 50) U.push(u);
    const edge = [], top = [], add = (L, u, z) => { L.push([u, z]); };
    [...new Set(U.filter(u => u >= a && u <= b))].sort((x, y) => x - y).forEach((u0, i, A) => {
      if (i && u0 - A[i - 1] < .5) return;
      const u = Math.max(a + .01, Math.min(b - .01, u0)); let zm = -1e9, d0 = 1e9, ze = 0;
      S.forEach(P => P.forEach((p, j) => { const q = P[(j + 1) % P.length]; if ((p[0] - u) * (q[0] - u) > 0 || Math.abs(p[0] - q[0]) < .001) return;
        const t = (u - p[0]) / (q[0] - p[0]), d = p[1] + (q[1] - p[1]) * t, z = p[2] + (q[2] - p[2]) * t; if (z > zm) zm = z; if (d < d0 - .5) { d0 = d; ze = z; } }));
      if (zm > -1e9) { add(edge, u0, ze); add(top, u0, zm); }
    });
    out[sd] = { edge: edge.map(q => q.map(v => Math.round(v * 10) / 10)), top: top.map(q => q.map(v => Math.round(v * 10) / 10)) };
  });
  return out;
}

// Jumta plaknes un augstumu režģis (200 mm; punkti uz plaknes malas arī skaitās plaknē) fasādēm, jumta plānam un 3D: AR.projekts.roofL = { slopes, prof, grid, kore, slipums }.
function roofLGrid(m) {
  try {
    const r = roofL(m); if (!r) return null;
    const sl = r.slopes.map(s => ({ name: s.name, pts: s.pts })), all = sl.flatMap(s => s.pts), x0 = Math.floor(Math.min(...all.map(p => p[0])) / 200) * 200, y0 = Math.floor(Math.min(...all.map(p => p[1])) / 200) * 200, nx = Math.ceil((Math.max(...all.map(p => p[0])) - x0) / 200) + 1, ny = Math.ceil((Math.max(...all.map(p => p[1])) - y0) / 200) + 1;
    const inP = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
    const pl = sl.map(s => { let g = null, best = 0; const Q = s.pts; for (let a = 0; a < Q.length; a++) for (let b = a + 1; b < Q.length; b++) for (let c = b + 1; c < Q.length; c++) { const ax = Q[b][0] - Q[a][0], ay = Q[b][1] - Q[a][1], az = Q[b][2] - Q[a][2], bx = Q[c][0] - Q[a][0], by = Q[c][1] - Q[a][1], bz = Q[c][2] - Q[a][2], det = ax * by - ay * bx; if (Math.abs(det) > best) { best = Math.abs(det); g = [(az * by - bz * ay) / det, (ax * bz - bx * az) / det, Q[a]]; } } return { P: Q.map(p => [p[0], p[1]]), g }; });
    const z = []; for (let j = 0; j < ny; j++) { const row = []; for (let i = 0; i < nx; i++) { const x = x0 + i * 200, y = y0 + j * 200; let zz = null; pl.forEach(q => { if (q.g && [[0, 0], [.5, .5], [-.5, -.5], [.5, -.5], [-.5, .5]].some(([e, f]) => inP(q.P, x + e, y + f))) { const v = q.g[2][2] + q.g[0] * (x - q.g[2][0]) + q.g[1] * (y - q.g[2][1]); if (zz == null || v > zz) zz = v; } }); row.push(zz == null ? null : Math.round(zz)); } z.push(row); }
    return { slopes: sl, prof: roofLProf(sl, m.W, m.D), grid: { x0, y0, d: 200, nx, ny, z }, kore: r.kore, slipums: r.slipums };
  } catch (e) { return null; }
}
