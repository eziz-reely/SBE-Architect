// ---------- MM Homes: KLIENTA PROJEKTS, one A3 portrait sheet per house model ----------
// left: ground floor plan + its room table, loft plan + its room table, 4 facades, notes
// right strip x 247..287: vertical MM Homes title block (brand, phase, model, key figures, address, revisions)
const MM_TXT = {
  lv: { plan: "1. STĀVA PLĀNS", loft: "MANSARDA PLĀNS", expl: "TELPU EKSPLIKĀCIJA", total: "Kopā", foot: "Apbūves laukums", fas: "FASĀDE ASĪS", notes: "PIEZĪMES",
        mat: "Fasāde: vertikāla koka apdare; jumts: valcprofila skārds RAL 7016; logi, durvis RAL 7016.", tone: "Fasāžu materiālu krāsu toņus saskaņot ar pasūtītāju.",
        f1: "1. stāvs", f2: "Mansards", tag: "MODULĀRAS MĀJAS", phase: "SKICES PROJEKTS", model: "MODELIS", obj: "OBJEKTA ADRESE", cont: "PIEZĪMES",
        contL: ["1. stāva plāns", "Mansarda plāns", "Fasādes", "Telpu eksplikācija", "Materiāli un toņi"], key: "GALVENIE RĀDĪTĀJI", kFoot: "Apbūves laukums", kNet: "Iekštelpu platība",
        kSize: "Gabarīti", kRidge: "Kores augstums", kCeil: "Griestu augstums", kPitch: "Jumta slīpums", matT: "MATERIĀLI UN TOŅI",
        mats: [["wood", "Fasāde: vertikāla koka apdare,", "krāsota tumši pelēka (antracīts)"], ["roof", "Jumts: valcprofila skārds", "RAL 7016"], ["#2f3438", "Notekas, notekcaurules", "RAL 7016"], ["#383E42", "Logi, durvis: rāmji", "RAL 7016"], ["#1d1d1d", "Cokols: metāla apdare,", "RAL 9005"]], rev: "REVĪZIJAS", rNr: "Nr.", rDate: "Datums", rDesc: "Apraksts",
        scale: "MĒROGS", fmt: "FORMĀTS", sheet: "LAPA", info: "Rasējums ir informatīvs un nav būvniecības dokuments. Izmēri precizējami ražošanas projektā." },
  en: { plan: "GROUND FLOOR PLAN", loft: "LOFT FLOOR PLAN", expl: "ROOM SCHEDULE", total: "Total", foot: "Building area", fas: "ELEVATION", notes: "NOTES",
        mat: "Facade: vertical timber cladding; roof: standing seam steel RAL 7016; windows, doors RAL 7016.", tone: "Facade colours to be agreed with the client.",
        f1: "Ground floor", f2: "Loft", tag: "MODULAR HOMES", phase: "SKETCH DESIGN", model: "MODEL", obj: "SITE ADDRESS", cont: "NOTES",
        contL: ["Ground floor plan", "Loft floor plan", "Elevations", "Room schedule", "Materials and colours"], key: "KEY FIGURES", kFoot: "Building area", kNet: "Floor area",
        kSize: "Footprint", kRidge: "Ridge height", kCeil: "Ceiling height", kPitch: "Roof pitch", matT: "MATERIALS AND COLOURS",
        mats: [["wood", "Facade: vertical timber cladding,", "painted dark grey (anthracite)"], ["roof", "Roof: standing seam steel", "RAL 7016"], ["#2f3438", "Gutters, downpipes", "RAL 7016"], ["#383E42", "Windows, doors: frames", "RAL 7016"], ["#1d1d1d", "Plinth: metal cladding,", "RAL 9005"]], rev: "REVISIONS", rNr: "No.", rDate: "Date", rDesc: "Description",
        scale: "SCALE", fmt: "SIZE", sheet: "SHEET", info: "This drawing is for information only and is not a construction document. Dimensions to be confirmed in the production project." },
};
const MM_DARK = "#36312D", MM_BEIGE = "#E0D4B5", MM_ACC = "#A8916A", MM_SOFT = "#F3F1EC", MM_GREY = "#6b6b6b";
const mmRooms = v => { const a = v ? v.rooms.filter(rm => !rm.void) : []; a.__src = v ? v.rooms : []; return a; };   // __src: redaktorā rinda ↔ zonas indekss
const mmNum = (x, d = 2) => x.toFixed(d).replace(".", ",");

// room table: dark header, numbered rows, total; automātiski pielāgojas šaurākam platumam (līdz ~38 mm), lai nekad nepārklātos teksts
let MM_TBLN = 0, MM_TBOX = null;   // MM_TBOX: tabulas atļautais laukums {l,t,r,b} iekš rāmja un ārpus rakstlaukuma (lapas mm)
function mmTableSpec(w, title, sub, rooms, L, foot, outs) {
  const pad = w < 50 ? 1.3 : w < 64 ? 1.7 : 2;
  const hdH = w < 48 ? 5.8 : 6.5;
  const fsH = w < 46 ? 1.8 : w < 56 ? 2.0 : w < 64 ? 2.2 : 2.4;
  const lsH = w < 50 ? .12 : w < 64 ? .25 : .45;
  const fsS = w < 46 ? 1.6 : w < 56 ? 1.8 : w < 64 ? 1.95 : 2.1;
  const hdTitle = w < 50 && title === MM_TXT[L].expl ? (L === "en" ? "SCHEDULE" : "EKSPLIKĀCIJA") : title;
  const rad = w < 46 ? 1.25 : w < 56 ? 1.45 : w < 64 ? 1.6 : 1.75;
  const cx = w < 64 ? pad + rad : 3.6;
  const txX = w < 64 ? cx + rad + (w < 48 ? 1.0 : 1.3) : 7;
  const fsN = w < 46 ? 1.5 : w < 56 ? 1.65 : w < 64 ? 1.8 : 1.9;
  const fsR = w < 46 ? 1.75 : w < 54 ? 1.9 : w < 64 ? 2.05 : 2.2;
  const fsT = w < 46 ? 1.85 : w < 54 ? 2.0 : w < 64 ? 2.15 : 2.3;
  const fsF = w < 46 ? 1.65 : w < 54 ? 1.8 : w < 64 ? 1.9 : 2.0;
  const baseRH = w < 46 ? 4.3 : w < 56 ? 4.6 : 5;
  const lineH = fsR * 1.22;
  const valW = fsR * 5.8 + 1.2;
  const nameW = Math.max(10, w - txX - pad - valW);
  const maxCh = Math.max(7, Math.floor(nameW / (fsR * .54)));
  const wr = s => {
    const s0 = String(s || "");
    if (s0.length <= maxCh) return [s0];
    if (typeof wrap === "function") return wrap(s0, maxCh).slice(0, 3);
    return [s0.slice(0, maxCh), s0.slice(maxCh)];
  };
  const rRows = rooms.map((rm, i) => {
    const nm = L === "en" ? (rm.en || rm.n) : rm.n, ls = wr(nm);
    const rh = ls.length > 1 ? Math.max(baseRH, ls.length * lineH + 1.6) : baseRH;
    return { n: i + 1, ls, val: mmNum(area(rm)) + " m²", rh, ri: rooms.__src ? rooms.__src.indexOf(rm) : i };
  });
  const oRows = (outs || []).map((o, i) => {
    const nm0 = o.name || (L === "en" ? "Terrace" : "Terase");
    const suf = w < 54 ? (L === "en" ? " (ext.)" : " (ārt.)") : (L === "en" ? " (outdoor)" : " (ārtelpa)");
    const ls = wr(nm0 + suf);
    const rh = ls.length > 1 ? Math.max(baseRH, ls.length * lineH + 1.6) : baseRH;
    return { n: rooms.length + 1 + i, ls, val: mmNum(polyArea(o.poly)) + " m²", rh };
  });
  const totRH = baseRH + .5;
  const footTxt = w < 50 ? (L === "en" ? "Footprint" : "Apbūves lauk.") : MM_TXT[L].foot;
  const footRH = foot ? baseRH : 0;
  const h = hdH + rRows.reduce((a, r) => a + r.rh, 0) + totRH + oRows.reduce((a, r) => a + r.rh, 0) + footRH;
  return { pad, hdH, fsH, lsH, fsS, hdTitle, rad, cx, txX, fsN, fsR, fsT, fsF, baseRH, lineH, rRows, oRows, totRH, footTxt, footRH, h };
}
function mmTableHeight(w, rooms, L, foot, outs) {
  return mmTableSpec(w, MM_TXT[L].expl, "", rooms, L, foot, outs).h;
}
function mmTable(svg, x, y, w, title, sub, rooms, L, foot, outs) {
  const ti = MM_TBLN++, TO = ((((window.AR && AR.projekts) || {}).tblOff) || {})[(window.MODEL_SHEET ? "" : "ar:") + ti] || [0, 0];   // eksplikācijas tabulu var pabīdīt (projekts.tblOff, lapas mm); atslēga = tabulas kārtas nr.
  const sp = mmTableSpec(w, title, sub, rooms, L, foot, outs);
  const hasOff = !!(TO[0] || TO[1]);
  const maxX = MM_TBOX ? Math.max(MM_TBOX.l, MM_TBOX.r - w) : null;
  const maxY = MM_TBOX ? Math.max(MM_TBOX.t, MM_TBOX.b - sp.h) : null;
  const XX = MM_TBOX ? Math.max(MM_TBOX.l, Math.min(x + TO[0], maxX)) : x + TO[0];   // [MM] tabula nekad neiet ārpus rāmja vai rakstlaukumā (arī pēc pabīdīšanas)
  const YY = (MM_TBOX && hasOff) ? Math.max(MM_TBOX.t, Math.min(y + TO[1], maxY)) : y + TO[1];
  const g = el("g", { "data-block": "schedule", "data-tbl": ti, "data-bx": +x.toFixed(2), "data-by": +y.toFixed(2), "data-tw": +w.toFixed(2), "data-th": +sp.h.toFixed(2), transform: `translate(${+XX.toFixed(2)} ${+YY.toFixed(2)})` }, svg);
  el("rect", { width: w, height: sp.hdH, fill: MM_DARK }, g);
  T_(g, sp.pad, sp.hdH * .68, sp.hdTitle, { fs: sp.fsH, fw: 700, ls: sp.lsH, fill: "#fff" });
  T_(g, w - sp.pad, sp.hdH * .68, sub, { fs: sp.fsS, a: "end", fill: "#d9d4ca" });
  let yy = sp.hdH;
  const drawRow = (r, idx, muted) => {
    if (!muted && idx % 2) el("rect", { y: yy, width: w, height: r.rh, fill: MM_SOFT }, g);
    const cy = yy + r.rh / 2;
    el("circle", { cx: sp.cx, cy, r: sp.rad, fill: "none", stroke: muted ? MM_GREY : MM_ACC, "stroke-width": .25 }, g);
    T_(g, sp.cx, cy + sp.fsN * .38, String(r.n), { fs: sp.fsN, a: "middle", fw: 600, ...(muted ? { fill: MM_GREY } : {}) });
    const topY = cy - ((r.ls.length - 1) * sp.lineH) / 2 + sp.fsR * .36;
    r.ls.forEach((ln, li) => T_(g, sp.txX, topY + li * sp.lineH, ln, { fs: sp.fsR, ...(muted ? { fill: MM_GREY } : {}) }));
    T_(g, w - sp.pad, cy + sp.fsR * .36, r.val, { fs: sp.fsR, a: "end", ...(muted ? { fill: MM_GREY } : {}) });
    if (!muted && r.ri >= 0) el("rect", { y: yy, width: w, height: r.rh, fill: "none", "pointer-events": "all", "data-erow": r.ri, "data-elv": sub === MM_TXT[L].f2 ? "loft" : "main" }, g);   // redaktorā: klikšķis atlasa zonu, dubultklikšķis pārdēvē
    yy += r.rh;
  };
  sp.rRows.forEach((r, i) => drawRow(r, i, false));
  el("line", { x1: 0, y1: yy, x2: w, y2: yy, stroke: MM_DARK, "stroke-width": .35 }, g);
  T_(g, sp.pad, yy + sp.baseRH * .76, MM_TXT[L].total, { fs: sp.fsT, fw: 700 });
  T_(g, w - sp.pad, yy + sp.baseRH * .76, mmNum(rooms.reduce((a, rm) => a + area(rm), 0)) + " m²", { fs: sp.fsT, a: "end", fw: 700 });
  yy += sp.totRH;
  sp.oRows.forEach((r, i) => drawRow(r, i, true));
  if (foot) {
    T_(g, sp.pad, yy + sp.baseRH * .68, sp.footTxt, { fs: sp.fsF, fill: MM_GREY });
    T_(g, w - sp.pad, yy + sp.baseRH * .68, mmNum(foot) + " m²", { fs: sp.fsF, a: "end", fill: MM_GREY });
    yy += sp.footRH;
  }
  el("rect", { width: w, height: yy, fill: "none", stroke: MM_DARK, "stroke-width": .3 }, g);
  return yy;
}

// vertical title block, x 247..287
function mmTitleBlock(svg, v, lf, L) {
  const tx = MM_TXT[L], P = (window.AR && window.AR.projekts) || {}, X = 247, W = 40, cx = X + W / 2;
  const g = el("g", { "data-block": "title" }, svg);
  const lab = (y, t) => { T_(g, X + 3, y, t, { fs: 1.8, fw: 700, ls: .35, fill: MM_ACC }); el("line", { x1: X + 3, y1: y + 1.2, x2: X + W - 3, y2: y + 1.2, stroke: "#d6d0c4", "stroke-width": .2 }, g); };
  // brand: projekts.logo = savs attēls (data URL) vai "none" (bez logo, tumšais lauks paliek)
  const OWN = P.logo && P.logo !== "none" ? P.logo : null, NOLOGO = P.logo === "none";
  if (OWN || NOLOGO) {
    el("rect", { x: X, y: 10, width: W, height: 58, fill: MM_DARK }, g);
    if (OWN) el("image", { href: OWN, x: X + 4, y: 14, width: W - 8, height: 50, preserveAspectRatio: "xMidYMid meet" }, g);
  } else if (window.MM_LOGO) {   // īstais MM logo (modelu-bots/LOGO.png): tumši brūns fons, bēšs M
    el("rect", { x: X, y: 10, width: W, height: 58, fill: MM_DARK }, g);
    el("image", { href: window.MM_LOGO, x: X + 2, y: 11, width: W - 4, height: (W - 4) * 433 / 486, preserveAspectRatio: "xMidYMid slice" }, g);
    T_(g, cx, 54.5, "HOMES", { fs: 4.2, fw: 600, a: "middle", fill: MM_BEIGE, ls: 2.2 });
    T_(g, cx, 62, tx.tag, { fs: 1.8, a: "middle", fill: "#b9ad93", ls: .6 });
  } else {
    el("rect", { x: X, y: 10, width: W, height: 58, fill: MM_DARK }, g);
    T_(g, cx, 38, "MM", { fs: 17, fw: 700, a: "middle", fill: "#fff", ls: .5 });
    el("line", { x1: cx - 9, y1: 43, x2: cx + 9, y2: 43, stroke: MM_ACC, "stroke-width": .6 }, g);
    T_(g, cx, 50, "HOMES", { fs: 4.2, fw: 600, a: "middle", fill: "#fff", ls: 2.2 });
    T_(g, cx, 57.5, tx.tag, { fs: 1.8, a: "middle", fill: "#cfc8bb", ls: .6 });
  }
  // phase
  el("rect", { x: X + 3, y: 73, width: W - 6, height: 7, rx: 3.5, fill: "none", stroke: MM_ACC, "stroke-width": .45 }, g);
  T_(g, cx, 77.8, tx.phase, { fs: 2.3, fw: 700, a: "middle", ls: .5, fill: MM_DARK });
  // model
  const NONAME = P.modela_nosaukums === "";
  let SH = NONAME ? -20 : 0;   // nosaukums izdzēsts: nav ne "MODELIS", ne vārda
  if (!NONAME) lab(88, tx.model);
  if (!NONAME && P.modela_nosaukums) {   // modeļa vārds (piem. Freya) un zem tā MM + m²
    // nosaukums nedrīkst iziet ārpus rakstlaukuma (34 mm): garu vārdu burtu izmēru samazina, ļoti garu pārlauž divās rindās
    const nmT = String(P.modela_nosaukums), AVAIL = W - 6, cw = .56, one = Math.min(6.2, AVAIL / (nmT.length * cw));
    let lines = [nmT], nfs = one;
    if (one < 4.2 && nmT.includes(" ")) {
      const sp = [...nmT].map((c, i) => c === " " ? i : -1).filter(i => i >= 0).sort((p, q) => Math.abs(p - nmT.length / 2) - Math.abs(q - nmT.length / 2))[0];
      lines = [nmT.slice(0, sp), nmT.slice(sp + 1)]; nfs = Math.min(5.2, AVAIL / (Math.max(lines[0].length, lines[1].length) * cw));
    }
    lines.forEach((ln, i) => T_(g, X + 3, 97 + i * (nfs * 1.2), ln, { fs: nfs, fw: 700, fill: MM_DARK }));
    SH += (lines.length - 1) * (nfs * 1.2);   // otra rinda pabīda zemāk esošos laukus
    T_(g, X + 3, 102.5 + (lines.length - 1) * (nfs * 1.2), P.modelis || "", { fs: 2.6, fw: 600, fill: MM_ACC, ls: .4 });
  } else if (!NONAME) T_(g, X + 3, 98, P.modelis || v.short || "", { fs: 6.2, fw: 700, fill: MM_DARK });
  // key figures
  const I = P.ievade || {}, foot = polyArea(v.poly), net = [...mmRooms(v), ...mmRooms(lf)].reduce((a, rm) => a + area(rm), 0);
  lab(108 + SH, tx.key);
  const kv = [[tx.kFoot, mmNum(foot) + " m²"], [tx.kNet, mmNum(net) + " m²"], [tx.kSize, `${Math.round(v.W)} × ${Math.round(v.D)}`],
    [tx.kRidge, I.augstums ? mmNum(I.augstums / 1000) + " m" : "–"], [tx.kCeil, (v.ceiling === 0 ? "–" : mmNum((v.ceiling || 2200) / 1000) + " m")], [tx.kPitch, (P.pitch ?? 25) + "°"],
    ...(P.raditaji || []).map(r => L === "en" && r.length > 2 ? [r[2], r[3] || r[1]] : r)].filter(r => !P.tikai_pamati || r[0] === tx.kFoot || r[0] === tx.kSize);   // tikai stabu plāns: laukums un gabarīti   // papildu rādītāji: [nosaukums, vērtība, EN nosaukums, EN vērtība]
  let ky = 114 + SH;
  kv.forEach(([k, val]) => {
    T_(g, X + 3, ky, k, { fs: 1.9, fill: MM_GREY });
    T_(g, X + 3, ky + 4, val, { fs: 3, fw: 600, fill: MM_DARK });
    ky += 8.2;
  });
  // address
  ky += 1;
  if ((P.adrese || []).length) {   // bez adreses (--bez-adreses): sadaļu nerāda
    lab(ky, tx.obj);
    const AD = [];   // adrese nedrīkst iziet ārpus rakstlaukuma: pārlauž pa vārdiem (≈ 29 rakstzīmes rindā)
    P.adrese.forEach(l => { let cur = ""; String(l).split(/\s+/).forEach(w => { if (cur && (cur + " " + w).length > 29) { AD.push(cur); cur = w; } else cur = cur ? cur + " " + w : w; }); if (cur) AD.push(cur); });
    AD.forEach((l, i) => T_(g, X + 3, ky + 5.5 + i * 3.6, l, { fs: 2.3, fill: MM_DARK }));
    ky += 7 + AD.length * 3.6 + 6;
  }
  lab(ky, tx.cont);
  // projekta piezīmes (pamati u.c.): model.json projekts.piezimes, EN: piezimes_en
  let ny = ky + 5.5;
  ((L === "en" ? P.piezimes_en : P.piezimes) || P.piezimes || []).filter(t => !(P.notes_off || []).includes(t)).forEach(t => {   // notes_off: lietotāja nodzēstās piezīmes (redaktora sadaļa "Piezīmes lapā")
    const ls = wrap(t, 25), gn = el("g", { "data-note": t }, g);
    T_(gn, X + 3, ny, "—", { fs: 2.1, fill: MM_ACC });
    ls.forEach((l, j) => T_(gn, X + 6.5, ny + j * 3.2, l, { fs: 2.1, fill: MM_DARK }));
    ny += ls.length * 3.2 + 1.2;
  });

  // vertical watermark in the free space between the notes and the info note (left out when it does not fit)
  { const wm = (P.modela_nosaukums || P.modelis || v.short || "") + "  ·  " + tx.phase, top = ny + 4, bot = 326, fs = Math.min(5.5, (bot - top) / (wm.length * 0.95));
    if (fs >= 3 && !NONAME) T_(g, 0, 0, wm, { fs, fw: 700, ls: fs * .22, fill: "#e9e5dc", tr: `translate(${cx + fs * .35} ${(top + bot) / 2}) rotate(-90)`, a: "middle" }); }
  // info note
  const info = wrap(tx.info, 27);
  info.forEach((l, i) => T_(g, X + 3, 344 - (info.length - 1 - i) * 2.8, l, { fs: 1.75, fill: MM_GREY }));
  // revisions
  lab(350, tx.rev);
  const ry = 355;
  T_(g, X + 3, ry, tx.rNr, { fs: 1.7, fill: MM_GREY }); T_(g, X + 10, ry, tx.rDate, { fs: 1.7, fill: MM_GREY }); if (P.rev_apraksts) T_(g, X + 23, ry, tx.rDesc, { fs: 1.7, fill: MM_GREY });
  T_(g, X + 3, ry + 4, P.revizija || "00", { fs: 2.2, fw: 700 });
  T_(g, X + 10, ry + 4, P.datums || "", { fs: 2.1 });
  wrap(L === "en" ? (P.rev_apraksts_en || P.rev_apraksts || "") : (P.rev_apraksts || ""), 10).forEach((l, i) => T_(g, X + 23, ry + 4 + i * 2.8, l, { fs: 1.9 }));
  // bottom cells: scale / size / sheet
  el("line", { x1: X, y1: 372, x2: X + W, y2: 372, stroke: C.ink, "stroke-width": .35 }, g);
  [[tx.scale, window.MM_SCALE_TXT || ("1:" + (window.MM_SCALE || 100))], [tx.fmt, "A3"], [tx.sheet, P.lapa || "1/1"]].forEach(([k, val], i) => {
    const x = X + i * W / 3;
    if (i) el("line", { x1: x, y1: 372, x2: x, y2: 386, stroke: C.ink, "stroke-width": .2 }, g);
    T_(g, x + W / 6, 377, k, { fs: 1.6, a: "middle", fill: MM_GREY, ls: .2 });
    T_(g, x + W / 6, 383, val, { fs: 2.8, fw: 700, a: "middle" });
  });
  el("rect", { x: X, y: 386, width: W, height: 24, fill: MM_DARK }, g);
  if (OWN) el("image", { href: OWN, x: X + W - 17, y: 388, width: 15, height: 15, preserveAspectRatio: "xMidYMid meet" }, g);
  else if (window.MM_LOGO && !NOLOGO) el("image", { href: window.MM_LOGO, x: X + W - 15, y: 389, width: 13, height: 13 * 433 / 486 }, g);
  T_(g, X + 3, 393, "REV. " + (P.revizija || "00"), { fs: 2.6, fw: 700, fill: MM_ACC, ls: .4 });
  T_(g, X + 3, 398.5, P.datums || "", { fs: 2.2, fill: "#fff" });
  T_(g, X + 3, 405, "MM Homes", { fs: 2.2, fw: 600, fill: MM_BEIGE, ls: .3 });
}


// ================= Automātiska lapas kompozīcija (projekts.kompozicija) =================
// 4 sistemātiski izkārtojumi: orient ("p" vertikāli | "l" horizontāli) × tpos ("r" rakstlaukums labajā | "b" rakstlaukums apakšā)
// kompozicija = { on: true, orient: "p" | "l", tpos: "r" | "b", dock: "auto" | "on" | "off",
//                 elementi: ["plan","loft","fas_south","fas_west","fas_north","fas_east","griez","expl","mat","viz"],
//                 merogs: "auto" | 50 | 75 | 100 | 150 ..., viz: { src: dataURL, w, h } }
// projekts.titul = { stils: "mm" | "neitrals", brand, phase, model, key, adrese, piezimes, watermark, info, rev, cells, footer }
const MM_MER = [50, 75, 100, 125, 150, 200, 250, 300, 400, 500];
const MM_MER_AUTO = MM_MER;   // tikai standarta arhitektūras mērogi (ISO 5455 / LBN)
function mmIsCustomScale(K) {
  if (!K || !K.merogs || K.merogs === "auto") return false;
  return !!K.merogsCustom || (+K.merogs > 0 && !MM_MER.includes(+K.merogs));
}
function mmSheetCfg(K, P) {
  const T = (P && P.titul) || {}, legAp = T.stils === "apaksa";
  const orient = K && K.orient ? K.orient : (legAp ? "l" : "p");
  const tpos = K && K.tpos ? K.tpos : (legAp ? "b" : "r");
  const stils = T.stils === "neitrals" ? "neitrals" : "mm";
  const dock = (K && K.dock) || "auto";
  return { orient, tpos, stils, dock };
}
// [MM] automātiskais RAL kalkulators: brīvai krāsai (hex) atrod tuvāko RAL Classic toni (CIE Lab attālums); rezultāts ir tuvinājums, galīgo kodu pārbauda pēc RAL vēdekļa
const MM_RALT = "1000 BEBD7F,1001 C2B078,1002 C6A664,1003 E5BE01,1004 CDA434,1005 A98307,1006 E4A010,1007 DC9D00,1011 8A6642,1012 C7B446,1013 EAE6CA,1014 E1CC4F,1015 E6D690,1016 EDFF21,1017 F5D033,1018 F8F32B,1019 9E9764,1020 999950,1021 F3DA0B,1023 FAD201,1024 AEA04B,1026 FFFF00,1027 9D9101,1028 F4A900,1032 D6AE01,1033 F3A505,1034 EFA94A,1035 6A5D4D,1036 705335,1037 F39F18,2000 ED760E,2001 C93C20,2002 CB2821,2003 FF7514,2004 F44611,2008 F75E25,2009 F54021,2010 D84B20,2011 EC7C26,2012 E55137,3000 AF2B1E,3002 A2231D,3003 9B111E,3005 5E2129,3007 412227,3009 642424,3011 781F19,3012 C1876B,3013 A12312,3014 D36E70,3015 EA899A,3016 B32821,3017 E63244,3018 D53032,3020 CC0605,3022 D95030,3027 C51D34,3031 B32428,4001 6D3F5B,4002 922B3E,4003 DE4C8A,4004 641C34,4005 6C4675,4006 A03472,4007 4A192C,4008 924E7D,4009 A18594,4010 CF3476,5000 354D73,5001 1F3438,5002 20214F,5003 1D1E33,5004 18171C,5005 1E2460,5007 3E5F8A,5008 26252D,5009 025669,5010 0E294B,5011 231A24,5012 3B83BD,5013 1E213D,5014 606E8C,5015 2271B3,5017 063971,5018 3F888F,5019 1B5583,5020 1D334A,5021 256D7B,5022 252850,5023 49678D,5024 5D9B9B,6000 316650,6001 287233,6002 2D572C,6003 424632,6004 1F3A3D,6005 2F4538,6006 3E3B32,6007 343B29,6008 39352A,6009 31372B,6010 35682D,6011 587246,6012 343E40,6013 6C7156,6014 47402E,6015 3B3C36,6016 1E5945,6017 4C9141,6018 57A639,6019 BDECB6,6020 2E3A23,6021 89AC76,6022 25221B,6024 308446,6025 3D642D,6026 015D52,6027 84C3BE,6028 2C5545,6029 20603D,6032 317F43,6033 497E76,6034 7FB5B5,7000 78858B,7001 8A9597,7002 7E7B52,7003 6C7059,7004 969992,7005 646B63,7006 6D6552,7008 6A5F31,7009 4D5645,7010 4C514A,7011 434B4D,7012 4E5754,7013 464531,7015 434750,7016 293133,7021 23282B,7022 332F2C,7023 686C5E,7024 474A51,7026 2F353B,7030 8B8C7A,7031 474B4E,7032 B8B799,7033 7D8471,7034 8F8B66,7035 D7D7D7,7036 7F7679,7037 7D7F7D,7038 B5B8B1,7039 6C6960,7040 9DA1AA,7042 8D948D,7043 4E5452,7044 CAC4B0,7045 909090,7046 82898F,7047 D0D0D0,7048 898176,8000 826C34,8001 955F20,8002 6C3B2A,8003 734222,8004 8E402A,8007 59351F,8008 6F4F28,8011 5B3A29,8012 592321,8014 382C1E,8015 633A34,8016 4C2F27,8017 45322E,8019 403A3A,8022 212121,8023 A65E2E,8024 79553D,8025 755C48,8028 4E3B31,9001 FDF4E3,9002 E7EBDA,9003 F4F4F4,9004 282828,9005 0A0A0A,9006 A5A5A5,9007 8F8F8F,9010 FFFFFF,9011 1C1C1C,9016 F6F6F6,9017 1E1E1E,9018 D7D7D7,9022 9C9C9C,9023 828282".split(",").map(t => { const q = t.split(" "); return ["RAL " + q[0], q[1]]; });
const mmLab = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => (v > .04045 ? Math.pow((v + .055) / 1.055, 2.4) : v / 12.92)), x = (c[0] * .4124 + c[1] * .3576 + c[2] * .1805) / .95047, y = c[0] * .2126 + c[1] * .7152 + c[2] * .0722, z = (c[0] * .0193 + c[1] * .1192 + c[2] * .9505) / 1.08883, f = t => (t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116); return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))]; };
function mmNearRal(hex) {
  if (!/^#[0-9a-f]{6}$/i.test(hex || "")) return null;
  const a = mmLab(hex); let best = null, bd = 1e9;
  MM_RALT.forEach(q => { const b = q[2] || (q[2] = mmLab("#" + q[1])), d = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2; if (d < bd) { bd = d; best = q[0]; } });
  return best;
}
window.mmNearRal = mmNearRal;
const mmRalTxt = (hex, ral) => ral || (mmNearRal(hex) ? mmNearRal(hex) : hex.toUpperCase());   // RAL kods; brīvai krāsai tikai tuvākais RAL (hex lapā nerāda)
function mmMatTones(L, PR) {   // [MM] redaktora spaiņa toņi: katrai atsevišķi nokrāsotai daļai sava leģendas rinda ar RAL kodu
  const out = [];
  const SN = L === "en" ? { south: "south", north: "north", east: "east", west: "west" } : { south: "dienvidu", north: "ziemeļu", east: "austrumu", west: "rietumu" }, FS = PR.fasade_side || {};
  const en = L === "en", seen = new Set(), addF = q => { if (!q || !q.hex) return; const key = q.hex.toLowerCase() + "|" + (q.ral || ""); if (seen.has(key)) return; seen.add(key); out.push([q.hex, en ? (PR.apdare_orient === "h" ? "Facade: horizontal cladding," : "Facade: vertical cladding,") : (PR.apdare_orient === "h" ? "Fasāde: horizontāls apdares dēlis," : "Fasāde: vertikāls apdares dēlis,"), mmRalTxt(q.hex, q.ral)]); };   // atsevišķi nokrāsotās fasādes daļas: viena rinda katram tonim (bez sienu nosaukumiem un garumiem)
  ["south", "north", "east", "west"].forEach(sd => { addF(FS[sd]); (((PR.fasade_wall || {})[sd]) || []).forEach(addF); });
  { const sn = new Set(); (PR.wallPad || []).forEach(q => [[q.inHex, q.inRal, en ? "Wall segment, interior face" : "Sienas posms, iekšpuse"], [q.endHex, q.endRal, en ? "Wall segment, end face" : "Sienas posma gals"]].forEach(([hx, rl, nm]) => { if (!hx || sn.has(nm + hx)) return; sn.add(nm + hx); out.push([hx, nm, mmRalTxt(hx, rl)]); })); }   // sabiezinātā sienas posma toņi
  if (PR.parkare_hex) out.push([PR.parkare_hex, en ? "Roof overhang" : "Jumta pārkare", mmRalTxt(PR.parkare_hex, PR.parkare_ral)]);
  ["south", "north", "east", "west"].forEach(sd => { const q = (PR.parkare_side || {})[sd]; if (q) out.push([q, en ? `Roof overhang, ${SN[sd]} side` : `Jumta pārkare, ${SN[sd]} puse`, ((PR.parkare_side_ral || {})[sd]) || mmRalTxt(q)]); });
  { const v0 = typeof V !== "undefined" && Array.isArray(V) ? (V.find(x => x.id === "A" && x.rev === 100) || V[0]) : null;
    const lgHex = (PR.logi_hex || "#383E42").toLowerCase(), lgCode = (PR.logi || "RAL 7016").toUpperCase(), dSeen = new Set();
    ((v0 && v0.doors) || []).forEach(d => {
      if (!d || !d.col) return;
      if (typeof mmOutDoor === "function" && !mmOutDoor(v0, d)) return;
      const hx = String(d.col).toLowerCase(), cd = mmRalTxt(d.col, d.colral);
      if (hx === lgHex && cd.toUpperCase() === lgCode) return;
      const key = hx + "|" + cd.toUpperCase();
      if (dSeen.has(key)) return;
      dSeen.add(key);
      out.push([d.col, en ? "Exterior door" : "Ārdurvis", cd]);
    }); }
  return out;
}
// fasādes dēļu virziens (projekts.apdare_orient = "h"): koka apdares rindas teksts "horizontāls"
const mmOri = r => { const h = window.AR && AR.projekts && AR.projekts.apdare_orient === "h"; return !h || r[0] !== "wood" ? r : r.map((t, i) => (i && typeof t === "string" ? t.replace(/vertikāl(a|s|o)/g, "horizontāl$1").replace(/vertical/g, "horizontal") : t)); };
function mmMatList(L) {   // materiālu leģenda (tā pati kā klasiskajā lapā)
  const tx = MM_TXT[L], PR = (window.ARC && ARC.projekts) || (window.AR && AR.projekts) || {}, plate = PR.pamati === "platne";
  const out = tx.mats.map(m => m[0] === "wood" && PR.tonis_lv ? ["wood", ...(L === "en" ? PR.tonis_en : PR.tonis_lv)]
    : m[0] === "#1d1d1d" && plate ? [PR.cokols_plate_hex || "#9b9c98", ...(L === "en" ? ["Plinth: foundation slab,", PR.cokols_plate ? "tinted concrete, " + PR.cokols_plate : "concrete"] : ["Cokols: pamatu plātne,", PR.cokols_plate ? "tonēts betons, " + PR.cokols_plate : "betons"])]
    : m[0] === "#383E42" && PR.logi ? [PR.logi_hex || m[0], m[1], PR.logi]
    : m[0] === "#1d1d1d" && PR.cokols ? [PR.cokols_hex || m[0], m[1], PR.cokols] : m);
  out.push(...mmMatTones(L, PR));
  return out.map(mmOri);
}
// plāna zīmējuma izvirzījumi ārpus mājas taisnstūra (terases, lievenis, kontūra): ap tiem pārvietojas asis un mēru ķēdes, tāpēc bloks par tik lielāks
function mmPlanExt(vv) {
  const W = vv.W, D = vv.D, e = { l: 0, r: 0, t: 0, b: 0 }, add = pl => (pl || []).forEach(q => { e.l = Math.max(e.l, -q[0]); e.r = Math.max(e.r, q[0] - W); e.t = Math.max(e.t, -q[1]); e.b = Math.max(e.b, q[1] - D); });
  add(vv.poly); (vv.terraces || []).forEach(t => { if (!t.up && !t.hidePlan) add(t.poly); }); if (vv.porch) add(vv.porch.poly);
  return e;
}
// griezumi, kas rādās Skices lapā: tie, kam s.skice = true; ja neviens nav atzīmēts, pirmais (vai noklusētais horizontālais)
function mmSkSecs(v) {
  const all = (v.sections || []).map((s, i) => ({ s, i })), on = all.filter(q => q.s.skice);
  if (on.length) return on;
  if (all[0]) return [all[0]];
  const q = ((v.rooms || []).flatMap(rm => rm.r).sort((a, b) => b[2] * b[3] - a[2] * a[3]))[0];   // noklusēti: horizontāls griezums caur lielāko telpu
  return [{ s: { n: "1", o: "h", at: Math.round(q ? q[1] + q[3] / 2 : v.D / 2), look: -1 }, i: 0 }];
}
// bloku izmēri (lapas mm) pie mēroga SC; fiksētie (tabulas, materiāli) no mēroga nav atkarīgi
function mmBlockSizes(v, lf, L, K, SC, aw, vizBlk, tight = false) {
  const k = 1 / SC, RG = roofGeo(v), ids = (K.elementi || []).filter(id => id !== "viz"), out = [];
  const skOn = ids.includes("griez");
  const ov = (typeof ROOF !== "undefined" && ROOF.ov) ? ROOF.ov : 500;
  const br = typeof arRowGeo === "function" ? arRowGeo().bubR : 300;
  // precīzs plāna asu un mēru ķēžu sasniedzamais platums katrā pusē (no axOffs + userDims, lai asu burbuļi un mēri nekad nepārklāj eksplikāciju vai rakstlaukumu)
  const planMargins = (vv, withSec) => {
    const e = mmPlanExt(vv);
    const ax = typeof axOffs === "function"
      ? axOffs(vv, { axes: true, tags: false, axOff: 1650 })
      : { n: 2300 + e.t, s: 2300 + e.b, w: 2300 + e.l, e: 2300 + e.r };
    const longE = vv.W > 15500 ? Math.max(1600, ax.e) : ax.e;
    const pad = 2 * br + (tight ? 60 : 120) + (withSec ? (tight ? 200 : 260) : 0);
    let pL = ax.w + pad, pR = longE + pad, pT = ax.n + pad, pB = ax.s + pad;
    (vv.userDims || []).forEach(d => {
      if (d[0] === "x") { if (d[1] < 0) pT = Math.max(pT, -d[1] + 420); if (d[1] > vv.D) pB = Math.max(pB, d[1] - vv.D + 420); }
      else { if (d[1] < 0) pL = Math.max(pL, -d[1] + 420); if (d[1] > vv.W) pR = Math.max(pR, d[1] - vv.W + 420); }
    });
    return { pL, pR, pT, pB };
  };
  const PE = mmPlanExt(v), hasH = typeof ROOF !== "undefined" && ROOF.floorT > 0;
  const sideExt = sd => sd === "south" ? { l: PE.l, r: PE.r } : sd === "north" ? { l: PE.r, r: PE.l } : sd === "west" ? { l: PE.t, r: PE.b } : { l: PE.b, r: PE.t };
  const fTop = RG.ridgeTop + 700, fH = (fTop + 3050) * k + 4;   // virs kores līmeņa atzīme, apakšā asis un virsraksta svītra (2910 mm)
  ids.forEach(id => {
    if (id === "plan" || (id === "loft" && lf)) {
      const vv = id === "plan" ? v : lf, m = planMargins(vv, id === "plan" && skOn);
      out.push({ id, w: (m.pL + vv.W + m.pR) * k, h: (m.pT + vv.D + m.pB) * k + 9, pL: m.pL, pT: m.pT });
    } else if (/^fas_/.test(id)) {
      const sd = id.slice(4), gb = sd === "east" || sd === "west", sp = gb ? v.D : v.W, se = sideExt(sd);
      const fL1 = (tight ? Math.max(2150, ov + 1750) : Math.max(2700, ov + 2250)) + se.l;                               // kreisā josla ar līmeņu atzīmēm
      const fR1 = (tight ? Math.max(hasH ? 850 : 700, ov + 250) : Math.max(hasH ? 1200 : 1000, ov + 400, 1150)) + se.r;   // labā josla (mājas augstuma mērs + zemes līnija)
      const fL0 = (tight ? Math.max(ov + 200, 700) : Math.max(ov + 250, 950)) + se.l;                                     // pārī savienotā labā fasāde (bez kreisajām atzīmēm)
      const fR0 = (tight ? Math.max(hasH ? 850 : 700, ov + 250) : Math.max(hasH ? 1200 : 1000, ov + 400, 950)) + se.r;
      const w1 = (fL1 + sp + fR1) * k, w0 = (fL0 + sp + fR0) * k;
      out.push({ id, w: w1, h: fH, fm: fL1, w1, fm1: fL1, w0, fm0: fL0, gr: tight ? 600 : null });
    } else if (id === "griez") mmSkSecs(v).forEach((q, j) => { const sp = q.s.o === "v" ? v.D : v.W; out.push({ id, si: j, w: (sp + 4800) * k, h: (RG.ridgeTop + 3100) * k + 6 }); });   // katrs izvēlētais griezums savs bloks
    else if (id === "expl") { const nr = mmRooms(v).length + (lf ? mmRooms(lf).length + 2 : 0); out.push({ id, w: 66, h: 6.5 + (nr + 2) * 5 + 12 }); }
    else if (id === "mat") { const n = mmMatList(L).length, cols = Math.max(1, Math.min(Math.ceil(n / 3), Math.floor((aw || 220) / 72))), R = Math.max(3, Math.ceil(n / cols)); out.push({ id, w: Math.max(74, cols * 72), h: 12 + Math.min(n, R) * 11 + 5, R }); }
  });
  if (vizBlk) out.push({ id: "viz", w: vizBlk.w, h: vizBlk.h });
  // būvašu izlīdzināšana vienā kolonnā: 1. stāva un mansarda plāniem vienāda kreisā atkāpe pL,
  // un fasāžu pāriem (S/N, W/E) vienāda kreisā atkāpe fm, lai asis automātiski būtu vienā līnijā
  const plB = out.find(b => b.id === "plan"), lfB = out.find(b => b.id === "loft");
  if (plB && lfB) {
    const pL = Math.max(plB.pL, lfB.pL);
    [plB, lfB].forEach(b => { if (b.pL < pL) { b.w += (pL - b.pL) * k; b.pL = pL; } });
  }
  [["fas_south", "fas_north"], ["fas_west", "fas_east"]].forEach(([a, c]) => {
    const b1 = out.find(b => b.id === a), b2 = out.find(b => b.id === c);
    if (!b1 || !b2) return;
    const fm1 = Math.max(b1.fm1, b2.fm1), fm0 = Math.max(b1.fm0, b2.fm0);
    [b1, b2].forEach(b => {
      if (b.fm1 < fm1) { const d = (fm1 - b.fm1) * k; b.w1 += d; b.w += d; b.fm1 = fm1; b.fm = fm1; }
      if (b.fm0 < fm0) { b.w0 += (fm0 - b.fm0) * k; b.fm0 = fm0; }
    });
  });
  return out;
}
// ---- Sistemātiska grupētā kompozīcija: plāni savā blokā, fasādes savā blokā, griezumi savā blokā; eksplikācija, materiāli un vizualizācija brīvajās kabatās (vai apakšējā rakstlaukumā) ----
function mmPlanOuts(v, L) {
  return [].concat(v.porch ? [{ name: v.porch.name || (L === "en" ? "Porch" : "Lievenis"), poly: v.porch.poly }] : [], (v.terraces || []).filter(t => !t.up && !t.pak && !t.hidePlan));
}
function mmTabsSpec(v, lf, L) {
  const tx = MM_TXT[L], outs = mmPlanOuts(v, L);
  const tabs = [{ rooms: mmRooms(v), sub: tx.f1, foot: polyArea(v.poly), outs }, ...(lf ? [{ rooms: mmRooms(lf), sub: tx.f2 }] : [])];
  tabs.forEach(t => { t.h = 6.5 + t.rooms.length * 5 + 5.5 + (t.outs || []).length * 5 + (t.foot ? 5 : 0); });
  return tabs;
}
function mmMatListFull(L) {
  const PR = (window.ARC && ARC.projekts) || (window.AR && AR.projekts) || {};
  const out = mmMatList(L);
  const lg = PR.logi || "RAL 7016", ca = PR.aplodas || lg, pa = PR.palodzes || ca;
  const hx = c => (c === "tonis" ? (PR.tonis_sw || "#888") : (typeof colHex === "function" ? colHex(c) : "#555"));
  const nm = c => (c === "tonis" ? (L === "en" ? "facade colour" : "fasādes tonī") : c);
  if (ca === pa) { if (ca !== lg) out.push([hx(ca), ...(L === "en" ? ["Window casings, sills", nm(ca)] : ["Logu aplodas, palodzes", nm(ca)])]); }
  else {
    if (ca !== lg) out.push([hx(ca), ...(L === "en" ? ["Window casings", nm(ca)] : ["Logu aplodas", nm(ca)])]);
    if (pa !== lg) out.push([hx(pa), ...(L === "en" ? ["Window sills", nm(pa)] : ["Palodzes", nm(pa)])]);
  }
  if (PR.sturi) {
    const o = PR.sturi_opc || "balts", t = { balts: ["white", "balti"], melns: ["black", "melni"], tonis: ["facade colour", "fasādes tonī"] }[o] || ["white", "balti"];
    out.push([PR.sturi_hex || "#F2F0EA", ...(L === "en" ? [`Corner boards ${PR.sturi} mm,`, t[0]] : [`Stūru dēļi ${PR.sturi} mm,`, t[1]])]);
  }
  return out;
}
function mmDockPlan(v, lf, L, bw, wantExpl, wantMat) {
  if (!wantExpl && !wantMat) return null;
  const tabs = wantExpl ? mmTabsSpec(v, lf, L) : [], mats = wantMat ? mmMatListFull(L) : [];
  if (!tabs.length && !mats.length) return null;
  const gap = 4, minE = tabs.length ? Math.min(130, Math.max(85, bw * (mats.length ? .44 : 1))) : 0;
  let ew = 0, mw = 0;
  if (tabs.length && mats.length) { ew = Math.min(Math.max(100, bw * .44), bw - 105); mw = bw - ew; }
  else if (tabs.length) ew = bw;
  else mw = bw;
  const eRows = tabs.reduce((a, t) => a + t.rooms.length + (t.outs || []).length + 1 + (t.foot ? 1 : 0), 0);
  const eCols = tabs.length > 1 && ew >= 145 ? 2 : (ew >= 180 && eRows > 7 ? 2 : 1);
  const ePerCol = eCols === 2 ? (tabs.length > 1 ? Math.max(...tabs.map(t => t.rooms.length + (t.outs || []).length + 2)) : Math.ceil(eRows / 2)) : eRows + (tabs.length > 1 ? 1 : 0);
  const eh = tabs.length ? Math.max(24, Math.min(54, 8.5 + ePerCol * 3.7 + 2)) : 0;
  const mCols = mats.length ? Math.max(1, Math.min(mats.length, Math.floor((mw - 6) / 62))) : 0;
  const mRows = mats.length ? Math.ceil(mats.length / mCols) : 0;
  const mh = mats.length ? Math.max(22, Math.min(52, 8.5 + mRows * 8.2 + 2)) : 0;
  return { h: Math.max(eh, mh), ew, mw, tabs, mats, eCols, mCols, mRows };
}
// grupēto bloku varianti vienā mērogā SC: plāni savā blokā, fasādes savā blokā, griezumi savā blokā
function mmSmartLayoutAt(v, lf, L, E, area, gap, SC, K, dockInfo, opts) {
  const [ax, ay, aw, ah] = area, has = id => E.includes(id);
  const tight = !!(opts && opts.tight), relaxed = !!(opts && opts.relaxed);
  const hasExpl = has("expl") && !(dockInfo && dockInfo.tabs.length);
  const hasMat = has("mat") && !(dockInfo && dockInfo.mats.length);
  const vizOn = has("viz") && K.viz && K.viz.src, vizRatio = vizOn ? ((K.viz.w || 4) / (K.viz.h || 3)) : 0;
  const vizTargetW = 0;   // rokas izmērs (K.viz.bw) neietekmē pārējo bloku izkārtojumu, citādi mainot bildi viss pārkārtojas un bloki pazūd
  const vizMinW = vizTargetW > 0 ? Math.min(44, Math.max(24, vizTargetW)) : 44;
  const vizMinH = vizTargetW > 0 ? Math.min(28, Math.max(18, vizTargetW / vizRatio)) : 28;
  const sz = mmBlockSizes(v, lf, L, { elementi: E.filter(id => id !== "expl" && id !== "mat" && id !== "viz") }, SC, aw, null, tight);
  const g1 = id => sz.find(b => b.id === id);
  const plans = [g1("plan"), lf && g1("loft")].filter(Boolean);
  const F = sd => (has("fas_" + sd) ? g1("fas_" + sd) : null);
  const fS = F("south"), fW = F("west"), fN = F("north"), fE = F("east");
  const fasAll = [fS, fW, fN, fE].filter(Boolean);
  const secs = sz.filter(b => b.id === "griez");
  const tabs0 = hasExpl ? mmTabsSpec(v, lf, L) : [];
  const mats0 = hasMat ? mmMatListFull(L) : [];
  const nMat = mats0.length, TMIN = 40, TMAX = 104, MMIN = 68;

  const tGroup = cw => {
    if (!tabs0.length) return { w: 0, h: 0, set: [] };
    if (cw < TMIN - .01) return null;
    if (tabs0.length > 1 && (cw - gap) / 2 >= 52) {
      const w = Math.min(TMAX, (cw - gap) / 2);
      const hs = tabs0.map(t => mmTableHeight(w, t.rooms, L, t.foot, t.outs));
      return { w: 2 * w + gap, h: Math.max(...hs), set: tabs0.map((t, i) => ({ t, dx: i * (w + gap), dy: 0, w })) };
    }
    const w = Math.min(TMAX, cw); let y = 0;
    const set = tabs0.map(t => { const th = mmTableHeight(w, t.rooms, L, t.foot, t.outs); const q = { t, dx: 0, dy: y, w }; y += th + 4; return q; });
    return { w, h: y - 4, set };
  };
  const mBlock = mw => {
    if (!nMat) return { w: 0, h: 0, R: 0 };
    if (mw < MMIN - .01) return null;
    const cols = Math.max(1, Math.min(nMat, Math.floor((mw + 4) / 72))), R = Math.ceil(nMat / cols);
    return { w: Math.min(mw, Math.max(MMIN, cols * 72 - 2)), h: 11 + R * 10.5 + 4, R };
  };
  const packVizIn = (x, y, w, h) => {
    if (!vizOn || w < vizMinW || h < vizMinH) return null;
    let vw, vh;
    if (vizTargetW > 0) {
      vw = Math.min(w, vizTargetW); vh = vw / vizRatio;
      if (vh > h) { vh = h; vw = vh * vizRatio; }
      const reqW = Math.min(42, Math.max(22, vizTargetW * 0.7));
      const reqH = Math.min(26, Math.max(16, (vizTargetW / vizRatio) * 0.7));
      if (vw < reqW || vh < reqH) return null;
    } else {
      vw = w; vh = vw / vizRatio;
      if (vh > h) { vh = h; vw = vh * vizRatio; }
      if (vw < 42 || vh < 26) return null;
    }
    return { x: x + (w - vw) / 2, y: y + (h - vh) / 2, w: vw, h: vh };
  };
  // plānu bloka varianti: vertikāli (1. stāvs virs mansarda) vai blakus (ja 2 stāvi)
  const planShapes = !plans.length ? [{ w: 0, h: 0, items: [], mode: "none" }] : (() => {
    const out = [];
    { let y = 0, w = 0; const items = plans.map(b => { const q = { ...b, dx: 0, dy: y }; w = Math.max(w, b.w); y += b.h + gap; return q; });
      out.push({ w, h: y - gap, items, mode: "col" }); }
    if (plans.length > 1) {
      let x = 0, h = 0; const items = plans.map(b => { const q = { ...b, dx: x, dy: 0 }; h = Math.max(h, b.h); x += b.w + gap; return q; });
      out.push({ w: x - gap, h, items, mode: "row" });
    }
    return out;
  })();
  // fasāžu bloka varianti: 2×2 režģis (garā + gala katrā rindā; augstuma atzīmes tikai rindas kreisajai fasādei) vai 1×N rinda
  const fasShapes = !fasAll.length ? [{ w: 0, h: 0, items: [], mode: "none" }] : (() => {
    const out = [];
    const rows2 = [[fS, fW], [fN, fE]].filter(r => r[0] || r[1]);
    if (rows2.length) {
      const c1 = Math.max(0, ...rows2.map(r => (r[0] ? r[0].w1 : 0)));
      const c2 = Math.max(0, ...rows2.map(r => (r[1] ? (r[0] ? r[1].w0 : r[1].w1) : 0)));
      const fh = Math.max(...rows2.flat().filter(Boolean).map(b => b.h));
      const items = [];
      rows2.forEach((r, ri) => {
        const ry = ri * (fh + gap);
        if (r[0]) items.push({ ...r[0], w: r[0].w1, fm: r[0].fm1, dx: 0, dy: ry, levels: true });
        if (r[1]) {
          const hasL = !!r[0];
          items.push({ ...r[1], w: hasL ? r[1].w0 : r[1].w1, fm: hasL ? r[1].fm0 : r[1].fm1, dx: c1 ? c1 + gap : 0, dy: ry, levels: !hasL });
        }
      });
      out.push({ w: c1 + (c1 && c2 ? gap : 0) + c2, h: rows2.length * fh + (rows2.length - 1) * gap, items, mode: "grid2" });
    }
    if (fasAll.length >= 2) {
      let x = 0, h = 0;
      const items = fasAll.map((b, i) => {
        const lv = i === 0, w = lv ? b.w1 : b.w0, fm = lv ? b.fm1 : b.fm0;
        const q = { ...b, w, fm, dx: x, dy: 0, levels: lv };
        h = Math.max(h, b.h); x += w + gap; return q;
      });
      out.push({ w: x - gap, h, items, mode: "row" });
    }
    return out;
  })();
  // griezumu bloka varianti: rinda vai kolonna
  const secShapes = !secs.length ? [{ w: 0, h: 0, items: [] }] : (() => {
    const out = [];
    { let x = 0, h = 0; const items = secs.map(b => { const q = { ...b, dx: x, dy: 0 }; h = Math.max(h, b.h); x += b.w + gap; return q; }); out.push({ w: x - gap, h, items }); }
    if (secs.length > 1) { let y = 0, w = 0; const items = secs.map(b => { const q = { ...b, dx: 0, dy: y }; w = Math.max(w, b.w); y += b.h + gap; return q; }); out.push({ w, h: y - gap, items }); }
    return out;
  })();
  // palīgfunkcija: iepako brīvo bloku sarakstu (T, M, S) kastē ar platumu cw; atgriež { w, h, emit(x0, y0) } vai null
  const packPocket = (cw, wantT, wantM, secSh, maxH = 1e9) => {
    const T = wantT ? tGroup(cw) : { w: 0, h: 0, set: [] };
    const M = wantM ? mBlock(cw) : { w: 0, h: 0, R: 0 };
    const S = secSh && secSh.items.length ? secSh : { w: 0, h: 0, items: [] };
    if (!T || !M || S.w > cw + .01) return null;
    const parts = [];
    if (T.set.length) parts.push({ k: "T", w: T.w, h: T.h, data: T });
    if (M.h) parts.push({ k: "M", w: M.w, h: M.h, data: M });
    if (S.items.length) parts.push({ k: "S", w: S.w, h: S.h, data: S });
    if (!parts.length) return { w: 0, h: 0, emit: () => [] };
    const opts = [];
    // 1) vertikāli viens zem otra (kolonnā zem plāna tas izskatās tīrāk nekā šaura 1-kolonnas materiālu josla blakus tabulai)
    let stacked = null;
    { let y = 0, w = 0; const ps = parts.map(p => { const q = { ...p, dx: 0, dy: y }; w = Math.max(w, p.w); y += p.h + gap; return q; });
      stacked = { w, h: y - gap, ps, stack: true }; opts.push(stacked); }
    // 2) horizontāli blakus (ja ietilpst vienā rindā)
    if (parts.length >= 2) {
      let x = 0, h = 0; const ps = [];
      parts.forEach(p => { ps.push({ ...p, dx: x, dy: 0 }); h = Math.max(h, p.h); x += p.w + gap; });
      if (x - gap <= cw + .01) opts.push({ w: x - gap, h, ps });
      // 3) ja ir T + M: pielāgo T šaurāku, lai M ietilpst blakus
      if (parts.length === 2 && wantT && wantM) {
        const T2 = tGroup(cw - gap - MMIN);
        if (T2) { const M2 = mBlock(cw - T2.w - gap); if (M2) opts.push({ w: T2.w + gap + M2.w, h: Math.max(T2.h, M2.h), ps: [{ k: "T", w: T2.w, h: T2.h, data: T2, dx: 0, dy: 0 }, { k: "M", w: M2.w, h: M2.h, data: M2, dx: T2.w + gap, dy: 0 }] }); }
      }
      // 4) ja ir 3 daļas (T, M, S): T+M blakus augšā, S zemāk (vai S+M blakus)
      if (parts.length === 3) {
        const T2 = tGroup(cw - gap - MMIN);
        if (T2) { const M2 = mBlock(cw - T2.w - gap); if (M2) { const h1 = Math.max(T2.h, M2.h); opts.push({ w: Math.max(T2.w + gap + M2.w, S.w), h: h1 + gap + S.h, ps: [{ k: "T", w: T2.w, h: T2.h, data: T2, dx: 0, dy: 0 }, { k: "M", w: M2.w, h: M2.h, data: M2, dx: T2.w + gap, dy: 0 }, { k: "S", w: S.w, h: S.h, data: S, dx: 0, dy: h1 + gap }] }); } }
      }
    }
    const best = (cw < 195 && wantT && wantM && !S.items.length && stacked && stacked.h <= maxH)
      ? stacked
      : opts.sort((a, b) => a.h - b.h || a.w - b.w)[0];
    return {
      w: best.w, h: best.h,
      emit: (x0, y0) => {
        const res = [];
        best.ps.forEach(p => {
          const px = x0 + p.dx, py = y0 + p.dy;
          if (p.k === "T") res.push({ id: "expl", x: px, y: py, w: p.w, h: p.h, tabs: p.data.set.map(q => ({ x: px + q.dx, y: py + q.dy, w: q.w, sub: q.t.sub, rooms: q.t.rooms, foot: q.t.foot, outs: q.t.outs })) });
          else if (p.k === "M") res.push({ id: "mat", x: px, y: py, w: p.w, h: p.h, R: p.data.R });
          else if (p.k === "S") p.data.items.forEach(s => res.push({ id: "griez", si: s.si, x: px + s.dx, y: py + s.dy, w: s.w, h: s.h }));
        });
        return res;
      }
    };
  };

  let best = null;
  const consider = (cand, score) => { if (!best || score > best.score) best = { ...cand, SC, dock: dockInfo || null, score }; };
  const isLand = aw > ah;

  // === ŠABLONS 1: DIVAS KOLONNAS (LR) — pa kreisi PLĀNI, pa labi FASĀDES; palīgbloki zem plāna / zem fasādēm / apakšas joslā ===
  for (const PS of planShapes) for (const FS of fasShapes) for (const SS of secShapes) {
    const hasP = PS.items.length > 0, hasF = FS.items.length > 0;
    const tLocs = tabs0.length ? ["L", "R", "B"] : ["_"];
    const mLocs = nMat ? ["L", "R", "B"] : ["_"];
    const sLocs = secs.length ? ["B", "L", "R"] : ["_"];
    for (const pT of tLocs) for (const pM of mLocs) for (const pS of sLocs) {
      let LW0 = hasP ? PS.w : ((pT === "L" || pM === "L" || pS === "L") ? Math.min(aw - FS.w - gap, 130) : 0);
      let RW0 = hasF ? FS.w : ((pT === "R" || pM === "R" || pS === "R") ? Math.min(aw - PS.w - gap, 180) : 0);
      if (LW0 < 0 || RW0 < 0) { if (!relaxed) continue; LW0 = Math.max(0, LW0); RW0 = Math.max(0, RW0); }
      const LW = Math.max(LW0, pS === "L" ? SS.w : 0, pM === "L" ? MMIN : 0, pT === "L" ? TMIN : 0);
      const RW = Math.max(RW0, pS === "R" ? SS.w : 0, pM === "R" ? MMIN : 0, pT === "R" ? TMIN : 0);
      const usedW = LW + (LW && RW ? gap : 0) + RW;
      if (!relaxed && usedW > aw + .01) continue;
      const pkL = packPocket(LW || aw, pT === "L", pM === "L", pS === "L" ? SS : null, ah - PS.h - (PS.h ? gap + 2 : 0));
      const pkR = packPocket(RW || aw, pT === "R", pM === "R", pS === "R" ? SS : null, ah - FS.h - (FS.h ? gap + 2 : 0));
      const pkB = packPocket(relaxed ? Math.max(aw, SS.w) : aw, pT === "B", pM === "B", pS === "B" ? SS : null);
      if (!pkL || !pkR || !pkB) continue;
      const hL = PS.h + (PS.h && pkL.h ? gap + 2 : 0) + pkL.h;
      const hR = FS.h + (FS.h && pkR.h ? gap + 2 : 0) + pkR.h;
      const topH = Math.max(hL, hR);
      const totH = topH + (topH && pkB.h ? gap + 2 : 0) + pkB.h;
      if (!relaxed && totH > ah + .01) continue;
      const slackX = aw - usedW, midG = LW && RW ? Math.min(Math.max(0, slackX) * .55, 22) : 0;
      const xL = ax + (Math.max(0, slackX) - midG) / 2, xR = xL + LW + (LW && RW ? gap + midG : 0);
      const slackY = Math.max(0, ah - totH), y0 = ay + (vizOn ? 0 : Math.min(slackY * .25, 10));
      let viz = null, vizHeroL = false, yL0 = y0;
      if (vizOn) {
        const botRes = pkB.h ? pkB.h + gap : 0;
        const leftFreeH = (ay + ah - botRes) - (y0 + hL + gap);
        const rightFreeH = (ay + ah - botRes) - (y0 + hR + gap);
        const botFreeH = ay + ah - (y0 + totH + gap);
        // horizontālajā lapā vizualizācija vislabāk izskatās kreisajā kolonnā augšā (virs plāna) kā titula skats
        const vzHero = (isLand && LW >= vizMinW && leftFreeH >= vizMinH) ? packVizIn(xL, y0, LW, leftFreeH) : null;
        if (vzHero) {
          viz = vzHero; vizHeroL = true; yL0 = y0 + vzHero.h + gap;
        } else {
          const pockets = [];
          if (LW && leftFreeH >= vizMinH) pockets.push([xL, y0 + hL + gap, LW, leftFreeH]);
          if (RW && rightFreeH >= vizMinH) pockets.push([xR, y0 + hR + gap, RW, rightFreeH]);
          if (botFreeH >= vizMinH) pockets.push([ax, y0 + totH + gap, aw, botFreeH]);
          pockets.forEach(rc => { const vz = packVizIn(...rc); if (vz && (!viz || vz.w * vz.h > viz.w * viz.h)) viz = vz; });
        }
        if (!viz && !relaxed) continue;
      }
      const place = [];
      PS.items.forEach(b => place.push({ id: b.id, x: xL + b.dx, y: yL0 + b.dy, w: b.w, h: b.h, pL: b.pL, pT: b.pT }));
      FS.items.forEach(b => place.push({ id: b.id, x: xR + b.dx, y: y0 + b.dy, w: b.w, h: b.h, fm: b.fm, levels: b.levels, gr: b.gr }));
      if (pkL.h) place.push(...pkL.emit(xL, yL0 + PS.h + (PS.h ? gap + 2 : 0)));
      if (pkR.h) place.push(...pkR.emit(xR, y0 + FS.h + (FS.h ? gap + 2 : 0)));
      if (pkB.h) place.push(...pkB.emit(ax + Math.max(0, aw - pkB.w) / 2, y0 + Math.max(vizHeroL ? (yL0 - y0) + hL : hL, hR) + (topH ? gap + 2 : 0)));
      const bal = 1 - Math.abs((vizHeroL ? (yL0 - y0) + hL : hL) - hR) / Math.max(1, ah);
      const ovPen = relaxed ? (-Math.max(0, usedW - aw) * 20 - Math.max(0, totH - ah) * 20 - (vizOn && !viz ? 500 : 0)) : 0;
      const pref = (isLand ? 35 : 0) + (vizHeroL ? 45 : 0) + (FS.mode === "grid2" ? 18 : 0) + (PS.mode === "col" ? 10 : 0) + (!lf && pT === "L" && pM === "L" ? 32 : 0) + (lf && pT === "R" ? 16 : 0) + bal * 20 + (viz ? viz.w * viz.h * .02 : 0) - totH * .04 + ovPen;
      consider({ place, viz, mode: "LR" }, pref);
    }
  }

  // === ŠABLONS 2: VERTIKĀLAS JOSLAS (TB) — 1. josla PLĀNI (+ eksplikācija blakus), 2. josla FASĀDES, 3. josla GRIEZUMI / MATERIĀLI / VIZ ===
  for (const PS of planShapes) for (const FS of fasShapes) for (const SS of secShapes) {
    if (!relaxed && (PS.w > aw + .01 || FS.w > aw + .01)) continue;
    const tLocs = tabs0.length ? ["beside", "bot"] : ["_"];
    for (const tLoc of tLocs) {
      let exBeside = null, band1W = PS.w, band1H = PS.h;
      if (tLoc === "beside" && PS.items.length) {
        const remW = aw - PS.w - gap;
        const tg = tGroup(remW);
        if (!tg) continue;
        exBeside = tg; band1W = PS.w + gap + tg.w; band1H = Math.max(PS.h, tg.h);
      } else if (tLoc === "beside") continue;
      const pkBot = packPocket(relaxed ? Math.max(aw, SS.w) : aw, tLoc === "bot", nMat > 0, secs.length ? SS : null);
      if (!pkBot) continue;
      const bands = [];
      if (PS.items.length) bands.push({ k: "P", w: band1W, h: band1H });
      if (FS.items.length) bands.push({ k: "F", w: FS.w, h: FS.h });
      if (pkBot.h) bands.push({ k: "B", w: pkBot.w, h: pkBot.h });
      const totH = bands.reduce((a, b) => a + b.h, 0) + gap * Math.max(0, bands.length - 1);
      if (!relaxed && totH > ah + .01) continue;
      // vertikālajā lapā vizualizācija kā pati pirmā josla pašā augšā (pirms plāna un fasādēm); ja augšā nepietiek vietas, mēģina brīvajās kabatās
      const tbVariants = [];
      if (vizOn) {
        const topFreeH = ah - totH - gap;
        if (!isLand && topFreeH >= vizMinH) {
          const vzTop = packVizIn(ax, ay, aw, topFreeH);
          if (vzTop) {
            const remY = Math.max(0, ah - (vzTop.h + gap + totH));
            const gyT = bands.length > 1 ? gap + Math.min(10, remY / bands.length * .5) : gap;
            tbVariants.push({ viz: vzTop, yStart: ay + vzTop.h + gap, gy: gyT, heroTop: true });
          }
        }
      }
      {
        const gy = bands.length > 1 ? gap + Math.max(0, Math.min(12, (ah - totH) / (bands.length - 1) * (vizOn ? .15 : .65))) : gap;
        const usedH = bands.reduce((a, b) => a + b.h, 0) + gy * Math.max(0, bands.length - 1);
        const yStart = ay + (vizOn ? 0 : Math.max(0, Math.min((ah - usedH) * .25, 10)));
        tbVariants.push({ viz: null, yStart, gy, heroTop: false });
      }
      for (const tv of tbVariants) {
        let viz = tv.viz;
        const bandY = {}; let cy = tv.yStart;
        bands.forEach(b => { bandY[b.k] = cy; cy += b.h + tv.gy; });
        const endY = cy - (bands.length ? tv.gy : 0);
        if (vizOn && !viz) {
          const pockets = [];
          if (PS.items.length && aw - band1W - gap >= vizMinW && band1H >= vizMinH) pockets.push([ax + band1W + gap, bandY.P, aw - band1W - gap, band1H]);
          if (FS.items.length && aw - FS.w - gap >= vizMinW && FS.h >= vizMinH) pockets.push([ax + FS.w + gap, bandY.F, aw - FS.w - gap, FS.h]);
          if (pkBot.h && aw - pkBot.w - gap >= vizMinW && pkBot.h >= vizMinH) pockets.push([ax + pkBot.w + gap, bandY.B, aw - pkBot.w - gap, pkBot.h]);
          if (ay + ah - endY - gap >= vizMinH) pockets.push([ax, endY + gap, aw, ay + ah - endY - gap]);
          pockets.forEach(rc => { const vz = packVizIn(...rc); if (vz && (!viz || vz.w * vz.h > viz.w * viz.h)) viz = vz; });
          if (!viz && !relaxed) continue;
        }
        const place = [];
        // kopīgā kreisā mala plānam un garajām fasādēm (stāvus lapā tas izskatās īpaši sakārtoti)
        const usedW_TB = Math.max(band1W, FS.w, pkBot.w);
        const baseX = ax + Math.max(0, Math.min(12, (aw - usedW_TB) / 2));
        if (PS.items.length) {
          PS.items.forEach(b => place.push({ id: b.id, x: baseX + b.dx, y: bandY.P + b.dy, w: b.w, h: b.h, pL: b.pL, pT: b.pT }));
          if (exBeside) {
            const exX = Math.min(ax + aw - exBeside.w, baseX + PS.w + gap + Math.min(10, Math.max(0, (aw - band1W) * .4)));
            place.push({ id: "expl", x: exX, y: bandY.P, w: exBeside.w, h: exBeside.h, tabs: exBeside.set.map(q => ({ x: exX + q.dx, y: bandY.P + q.dy, w: q.w, sub: q.t.sub, rooms: q.t.rooms, foot: q.t.foot, outs: q.t.outs })) });
          }
        }
        if (FS.items.length) {
          const fx = baseX;
          FS.items.forEach(b => place.push({ id: b.id, x: fx + b.dx, y: bandY.F + b.dy, w: b.w, h: b.h, fm: b.fm, levels: b.levels, gr: b.gr }));
        }
        if (pkBot.h) place.push(...pkBot.emit(baseX, bandY.B));
        const exW = exBeside ? exBeside.w : 0;
        const explBonus = exW ? Math.min(14, Math.max(0, (exW - 40) * .35)) : 0;
        const ovPen = relaxed ? (-Math.max(0, usedW_TB - aw) * 20 - Math.max(0, totH - ah) * 20 - (vizOn && !viz ? 500 : 0)) : 0;
        const pref = (!isLand ? 35 : 0) + (tv.heroTop ? 95 : 0) + (FS.mode === "grid2" ? 18 : 0) + (tLoc === "beside" ? 14 : 0) + explBonus + (PS.mode === "col" ? 8 : 0) + (viz ? viz.w * viz.h * .02 : 0) - totH * .04 + ovPen;
        consider({ place, viz, mode: "TB" }, pref);
      }
    }
  }
  return best;
}
function mmSmartLayout(v, lf, L, K, area0, gap, cfg, bw) {
  const E = (K && K.elementi) ? K.elementi : MM_CLS;
  const cands = K && K.merogs && K.merogs !== "auto" ? [+K.merogs] : MM_MER_AUTO;
  const canDock = cfg.tpos === "b" && cfg.dock !== "off";
  const dockModes = !canDock ? ["none"] : cfg.dock === "on" ? ["both"] : ["none", "mat", "both"];
  for (const SC of cands) {
    for (const dm of dockModes) {
      const wantE = dm === "both" && E.includes("expl"), wantM = (dm === "mat" || dm === "both") && E.includes("mat");
      if (dm !== "none" && !wantE && !wantM) continue;
      const dock = dm === "none" ? null : mmDockPlan(v, lf, L, bw, wantE, wantM);
      const area = dock ? [area0[0], area0[1], area0[2], area0[3] - dock.h - 2] : area0;
      if (area[3] < 40) continue;
      const lay = mmSmartLayoutAt(v, lf, L, E, area, gap, SC, K || {}, dock);
      if (lay) return lay;
    }
  }
  return null;
}
// rakstlaukuma pārplūstošā izkārtojuma versija (labajā malā: vertikālai vai horizontālai lapai): slēdži (projekts.titul), nekad ārpus lauka
function mmTitleFlow(svg, v, lf, L, R) {
  const tx = MM_TXT[L], P = (window.AR && window.AR.projekts) || {}, TT = P.titul || {}, on = k => TT[k] !== false;
  const [X, Y, W, H] = R, cx = X + W / 2, wide = W >= 52, NEU = TT.stils === "neitrals", DK = NEU ? "#2f3338" : MM_DARK, AC = NEU ? "#8b929b" : MM_ACC, BG = NEU ? "#d5d8dc" : MM_BEIGE, CO = /^individu/i.test((P.uznemums || "").toString().trim()) ? "" : (P.uznemums || "").toString();   // neitrāls stils: bez logo un MM zīmola
  const g = el("g", { "data-block": "title" }, svg), cid = "ttl-" + Math.random().toString(36).slice(2, 7);
  el("rect", { x: X, y: Y, width: W, height: H }, el("clipPath", { id: cid }, g));
  const gg = el("g", { "clip-path": `url(#${cid})` }, g);
  const lab = (y, t) => { T_(gg, X + 3, y, t, { fs: 1.8, fw: 700, ls: .35, fill: AC }); el("line", { x1: X + 3, y1: y + 1.2, x2: X + W - 3, y2: y + 1.2, stroke: "#d6d0c4", "stroke-width": .2 }, gg); };
  const OWN = P.logo && P.logo !== "none" ? P.logo : null, NOLOGO = P.logo === "none", NONAME = P.modela_nosaukums === "";
  const nChar = (fs, w) => Math.max(6, Math.floor(w / (fs * .5)));
  // apakšējā daļa (no apakšas uz augšu): kājene, šūnas, revīzijas, informācija
  let by = Y + H;
  if (on("footer")) { by -= 20; el("rect", { x: X, y: by, width: W, height: 20, fill: DK }, gg);
    if (OWN) el("image", { href: OWN, x: X + W - 15, y: by + 3, width: 12, height: 12, preserveAspectRatio: "xMidYMid meet" }, gg); else if (window.MM_LOGO && !NOLOGO && !NEU) el("image", { href: window.MM_LOGO, x: X + W - 13, y: by + 4, width: 10, height: 10 * 433 / 486 }, gg);
    T_(gg, X + 3, by + 7, "REV. " + (P.revizija || "00"), { fs: 2.4, fw: 700, fill: AC, ls: .4 }); T_(gg, X + 3, by + 12, P.datums || "", { fs: 2, fill: "#fff" }); T_(gg, X + 3, by + 17, NEU ? CO.slice(0, nChar(2, W - 6)) : "MM Homes", { fs: 2, fw: 600, fill: BG, ls: .3 }); }
  if (on("cells")) { by -= 13; el("line", { x1: X, y1: by, x2: X + W, y2: by, stroke: C.ink, "stroke-width": .35 }, gg);
    [[tx.scale, window.MM_SCALE_TXT || ("1:" + (window.MM_SCALE || 100))], [tx.fmt, "A3"], [tx.sheet, P.lapa || "1/1"]].forEach(([k, val], i) => { const x = X + i * W / 3;
      if (i) el("line", { x1: x, y1: by, x2: x, y2: by + 13, stroke: C.ink, "stroke-width": .2 }, gg);
      T_(gg, x + W / 6, by + 4.5, k, { fs: 1.6, a: "middle", fill: MM_GREY, ls: .2 }); T_(gg, x + W / 6, by + 10.5, val, { fs: 2.6, fw: 700, a: "middle" }); }); }
  if (on("rev")) { by -= 14; lab(by + 1, tx.rev); const ry = by + 5.5;
    T_(gg, X + 3, ry, tx.rNr, { fs: 1.7, fill: MM_GREY }); T_(gg, X + 10, ry, tx.rDate, { fs: 1.7, fill: MM_GREY }); if (P.rev_apraksts) T_(gg, X + 23, ry, tx.rDesc, { fs: 1.7, fill: MM_GREY });
    T_(gg, X + 3, ry + 3.6, P.revizija || "00", { fs: 2.1, fw: 700 }); T_(gg, X + 10, ry + 3.6, P.datums || "", { fs: 2 });
    wrap(L === "en" ? (P.rev_apraksts_en || P.rev_apraksts || "") : (P.rev_apraksts || ""), nChar(1.8, W - 26)).slice(0, 2).forEach((l, i) => T_(gg, X + 23, ry + 3.6 + i * 2.6, l, { fs: 1.8 })); }
  if (on("info")) { const infoLines = wrap(tx.info, nChar(1.7, W - 6)); by -= infoLines.length * 2.7 + 3; infoLines.forEach((l, i) => T_(gg, X + 3, by + 3 + i * 2.7, l, { fs: 1.65, fill: MM_GREY })); }
  const bottom = by;   // virs šīs līnijas plūst augšējā daļa
  let y = Y;
  if (on("brand")) {
    const bh = Math.max(26, Math.min(54, (bottom - Y) * .2));
    el("rect", { x: X, y, width: W, height: bh, fill: DK }, gg);
    if (NEU) {
      const nm = P.modela_nosaukums || v.short || "", ls = wrap(nm, nChar(5, W - 8)).slice(0, 3);
      ls.forEach((l, i) => T_(gg, X + 4, y + bh / 2 - (ls.length - 1) * 3.1 + i * 6.2 + (CO ? -2 : 0), l, { fs: 5, fw: 700, fill: "#fff" }));
      if (CO) T_(gg, X + 4, y + bh - 5, CO.slice(0, nChar(2.4, W - 8)).toUpperCase(), { fs: 2.2, fw: 600, fill: BG, ls: .6 });
      el("line", { x1: X + 4, y1: y + bh - 9.5, x2: X + 14, y2: y + bh - 9.5, stroke: AC, "stroke-width": .5 }, gg);
    } else {
      if (OWN) el("image", { href: OWN, x: X + 4, y: y + 3, width: W - 8, height: bh - 6, preserveAspectRatio: "xMidYMid meet" }, gg);
      else if (window.MM_LOGO && !NOLOGO) { const iw = Math.min(W - 6, (bh - 14) * 486 / 433); el("image", { href: window.MM_LOGO, x: cx - iw / 2, y: y + 1, width: iw, height: iw * 433 / 486, preserveAspectRatio: "xMidYMid slice" }, gg);
        T_(gg, cx, y + bh - 9, "HOMES", { fs: 3.6, fw: 600, a: "middle", fill: BG, ls: 1.8 }); T_(gg, cx, y + bh - 3.5, tx.tag, { fs: 1.6, a: "middle", fill: "#b9ad93", ls: .5 }); }
    }
    y += bh + 4;
  }
  if (on("phase")) { el("rect", { x: X + 3, y, width: W - 6, height: 7, rx: 3.5, fill: "none", stroke: AC, "stroke-width": .45 }, gg); T_(gg, cx, y + 4.8, tx.phase, { fs: 2.2, fw: 700, a: "middle", ls: .45, fill: DK }); y += 12; }
  if (on("model") && !NONAME && !(NEU && on("brand"))) { lab(y + 2, tx.model); const nm = P.modela_nosaukums || (P.modelis ? "" : v.short || "");
    if (P.modela_nosaukums) { T_(gg, X + 3, y + 10, P.modela_nosaukums, { fs: Math.min(6, (W - 6) / (P.modela_nosaukums.length * .62)), fw: 700, fill: DK }); T_(gg, X + 3, y + 15.5, P.modelis || "", { fs: 2.5, fw: 600, fill: AC, ls: .4 }); y += 19; }
    else { T_(gg, X + 3, y + 10, nm || P.modelis || v.short || "", { fs: 5.5, fw: 700, fill: DK }); y += 14; } y += 3; }
  if (on("key")) {
    const I = P.ievade || {}, foot = polyArea(v.poly), net = [...mmRooms(v), ...(lf ? mmRooms(lf) : [])].reduce((a, rm) => a + area(rm), 0);
    const kv = [[tx.kFoot, mmNum(foot) + " m²"], [tx.kNet, mmNum(net) + " m²"], [tx.kSize, `${Math.round(v.W)} × ${Math.round(v.D)}`], [tx.kRidge, I.augstums ? mmNum(I.augstums / 1000) + " m" : "–"], [tx.kCeil, (v.ceiling === 0 ? "–" : mmNum((v.ceiling || 2200) / 1000) + " m")], [tx.kPitch, (P.pitch ?? 25) + "°"],
      ...(P.raditaji || []).map(r => L === "en" && r.length > 2 ? [r[2], r[3] || r[1]] : r)];
    lab(y + 2, tx.key); y += 7; const cw = wide ? (W - 6) / 2 : W - 6, rows = wide ? Math.ceil(kv.length / 2) : kv.length, need = rows * 8.2;
    if (y + need < bottom - 6) { kv.forEach(([k, val], i) => { const c = wide ? i % 2 : 0, r = wide ? Math.floor(i / 2) : i, xx = X + 3 + c * cw;
      T_(gg, xx, y + 2 + r * 8.2, k.slice(0, nChar(1.9, cw)), { fs: 1.9, fill: MM_GREY }); T_(gg, xx, y + 6 + r * 8.2, String(val).slice(0, nChar(3, cw)), { fs: 3, fw: 600, fill: DK }); }); y += need + 2; }
  }
  if (on("adrese") && (P.adrese || []).length) { const lines = P.adrese.flatMap(l => wrap(l, nChar(2.3, W - 6))), need = 7 + lines.length * 3.6 + 3;
    if (y + need < bottom - 4) { lab(y + 2, tx.obj); lines.forEach((l, i) => T_(gg, X + 3, y + 7.5 + i * 3.6, l, { fs: 2.3, fill: DK })); y += need; } }
  if (on("piezimes")) { const notes = ((L === "en" ? P.piezimes_en : P.piezimes) || P.piezimes || []).filter(t => !(P.notes_off || []).includes(t));
    if (notes.length && y + 12 < bottom) { lab(y + 2, tx.cont); let ny = y + 8;
      for (const t of notes) { const ls = wrap(t, nChar(2.1, W - 9)); if (ny + ls.length * 3.2 > bottom - 3) { T_(gg, X + 3, ny, "…", { fs: 2.1, fill: MM_GREY }); break; }
        const gn = el("g", { "data-note": t }, gg); T_(gn, X + 3, ny, "—", { fs: 2.1, fill: AC }); ls.forEach((l, j) => T_(gn, X + 6.5, ny + j * 3.2, l, { fs: 2.1, fill: DK })); ny += ls.length * 3.2 + 1.2; }
      y = ny; } }
  if (on("watermark") && !NONAME) { const wm = (P.modela_nosaukums || P.modelis || v.short || "") + "  ·  " + tx.phase, top = y + 4, bot = bottom - 4, fs = Math.min(5.5, (bot - top) / (wm.length * .95));
    if (fs >= 3) T_(gg, 0, 0, wm, { fs, fw: 700, ls: fs * .22, fill: "#e9e5dc", tr: `translate(${cx + fs * .35} ${(top + bot) / 2}) rotate(-90)`, a: "middle" }); }
  el("line", { x1: X, y1: Y, x2: X, y2: Y + H, stroke: C.ink, "stroke-width": .35, "data-block": "title-strip" }, g);
}
// lietotāja manuālās bloku nobīdes lapas mm (projekts.blkOff[blockName] = [dx, dy])
function mmBlkOff(key) {
  const bo = (window.AR && AR.projekts && AR.projekts.blkOff) || {};
  if (!key) return bo;
  const off = bo[key];
  return Array.isArray(off) ? [+off[0] || 0, +off[1] || 0] : [0, 0];
}
function mmApplyBlkOff(svg) {
  if (!svg) return;
  const bo = mmBlkOff();
  Object.entries(bo).forEach(([key, off]) => {
    if (!Array.isArray(off)) return;
    const dx = +off[0] || 0, dy = +off[1] || 0;
    if (!dx && !dy) return;
    svg.querySelectorAll(`:scope > g[data-block="${key}"], :scope > g[data-head-for="${key}"]`).forEach(g => {
      const tr = (g.getAttribute("transform") || "").trim();
      const m = /^translate\(\s*([-\d.eE]+)(?:[ ,]+([-\d.eE]+))?\s*\)(.*)$/.exec(tr);
      if (m) {
        const nx = (+m[1] || 0) + dx, ny = (+m[2] || 0) + dy;
        g.setAttribute("transform", `translate(${+nx.toFixed(3)} ${+ny.toFixed(3)})${m[3]}`);
      } else {
        g.setAttribute("transform", `translate(${+dx.toFixed(3)} ${+dy.toFixed(3)})` + (tr ? " " + tr : ""));
      }
      if (g.dataset) g.dataset.usrOff = "1";
    });
  });
}
// izkārtoto bloku zīmēšana (kopīga visiem 4 automātiskās kompozīcijas variantiem)
function mmDrawBlocks(svg, v, lf, L, K, place, SC) {
  const tx = MM_TXT[L], k = 1 / SC;
  // automātiska būvašu izlīdzināšana vienā kolonnā (plāns, mansards, D/Z fasādes), ja tās novietotas viena zem otras
  const colBlocks = place.filter(b => b.id === "plan" || b.id === "loft" || b.id === "fas_south" || b.id === "fas_north");
  const cols = [];
  colBlocks.forEach(b => {
    const grp = cols.find(g => Math.abs(g[0].x - b.x) <= 2.5);
    if (grp) grp.push(b); else cols.push([b]);
  });
  cols.forEach(grp => {
    if (grp.length < 2) return;
    const padOf = b => (b.id === "plan" || b.id === "loft" ? (b.pL || 2950) : (b.fm || 2750));
    const maxAx = Math.max(...grp.map(b => b.x + padOf(b) * k));
    grp.forEach(b => {
      const dx = maxAx - (b.x + padOf(b) * k);
      if (dx > 0.05 && dx <= 12) b.x = +(b.x + dx).toFixed(2);
    });
  });
  const heading = (b, t) => sheetHeading(el("g", { "data-head-for": b.id }, svg), b.x + 2, b.y + b.h - 2.5, b.w - 4, t, window.MM_SCALE_CUSTOM ? "" : `M 1:${SC}`);
  place.forEach(b => {
    if (b.id === "plan" || b.id === "loft") {
      const vv = b.id === "plan" ? v : lf;
      const skOn = b.id === "plan" && (K.elementi || []).includes("griez");   // izvēlēto griezumu līnijas plānā
      cadPlan(el("g", { "data-block": b.id === "plan" ? "plan" : "loft", transform: `translate(${b.x + (b.pL || 2950) * k} ${b.y + (b.pT || 2950) * k}) scale(${k})` }, svg), skOn ? Object.assign({}, vv, { sections: mmSkSecs(v).map(q => q.s) }) : vv, { furniture: true, axes: true, levels: true, tag: b.id === "plan" ? "-a3" : "-loft", tags: false, axOff: 1650, sections: skOn });
      heading(b, b.id === "plan" ? tx.plan : tx.loft);
    } else if (/^fas_/.test(b.id)) {
      const sd = b.id.slice(4), RG = roofGeo(v), top = (RG.ridgeTop + 700) * k, lv = b.levels !== false;
      elevation(el("g", { "data-block": "elev-" + sd, transform: `translate(${b.x + (b.fm || 2750) * k} ${b.y + top}) scale(${k})` }, svg), v, sd, { levels: lv, noScale: !lv, ground: b.gr != null ? b.gr : (lv ? 1150 : 950), title: `${tx.fas} ${sideAxes(v, sd)}` });
    } else if (b.id === "griez") {
      const q = mmSkSecs(v)[b.si || 0], RG = roofGeo(v);
      const gs = el("g", { "data-block": "sec-" + (q.i + 1), transform: `translate(${b.x + 3100 * k} ${b.y + (RG.ridgeTop + 700) * k}) scale(${k})` }, svg);
      section(gs, v, Object.assign({ o: "h" }, q.s));
    } else if (b.id === "expl" && b.tabs) {
      b.tabs.forEach(t => mmTable(svg, t.x, t.y, t.w, tx.expl, t.sub, t.rooms, L, t.foot, t.outs));
    } else if (b.id === "expl") {
      let yy = b.y + mmTable(svg, b.x, b.y, b.w, tx.expl, tx.f1, mmRooms(v), L, polyArea(v.poly), mmPlanOuts(v, L)) + 4;
      if (lf) mmTable(svg, b.x, yy, b.w, tx.expl, tx.f2, mmRooms(lf), L);
    } else if (b.id === "mat") {
      const keep = ARC.materials; ARC.materials = mmMatListFull(L);
      const mg = materials(svg, b.x, b.y + 4, b.R || true); ARC.materials = keep;
      mg.setAttribute("data-block", "materials");
      mg.querySelector("text").textContent = tx.matT; el("line", { x1: 0, y1: 2.2, x2: b.w, y2: 2.2, stroke: C.ink, "stroke-width": .3 }, mg);
    }
  });
  // pretējās fasādes (dienvidu/ziemeļu, rietumu/austrumu) vienā kolonnā: ēkas kontūras vienā vertikālē
  { const FR_ = sd => { const g = svg.querySelector(`g[data-block=elev-${sd}]`), l = g && g.querySelector("[data-fasrule]"), m = g && /translate\(([-\d.e]+)[ ,]+([-\d.e]+)\)\s*scale\(([-\d.e]+)\)/.exec(g.getAttribute("transform") || ""); return l && m && { g, tx: +m[1], ty: +m[2], k: +m[3], x1: +m[1] + +m[3] * +l.getAttribute("x1") }; };
    [["south", "north"], ["west", "east"]].forEach(([a, b]) => { const A = FR_(a), B = FR_(b); if (!A || !B || Math.abs(A.tx - B.tx) > .5 || Math.abs(A.x1 - B.x1) < .05) return; B.g.setAttribute("transform", `translate(${B.tx + A.x1 - B.x1} ${B.ty}) scale(${B.k})`); }); }
}

// rakstlaukums kā horizontāla josla lapas apakšā (gan guļus 390 mm, gan stāvus 267 mm lapai; MM Homes vai Neitrāls; ar neobligātu dokotu eksplikācijas/materiālu joslu tieši virs tā)
function mmTitleBand(svg, v, lf, L, R, dock) {
  const tx = MM_TXT[L], P = (window.AR && window.AR.projekts) || {}, TT = P.titul || {}, on = k => TT[k] !== false;
  const NEU = TT.stils === "neitrals", DK = NEU ? "#2f3338" : MM_DARK, AC = NEU ? "#8b929b" : MM_ACC, BG = NEU ? "#d5d8dc" : MM_BEIGE;
  const CO = /^individu/i.test((P.uznemums || "").toString().trim()) ? "" : (P.uznemums || "").toString();
  const [X, Y, W, H] = R, g = el("g", { "data-block": "title" }, svg), compact = W < 310;
  const OWN = P.logo && P.logo !== "none" ? P.logo : null, NOLOGO = P.logo === "none", NONAME = P.modela_nosaukums === "";
  const nChar = (fs, w) => Math.max(6, Math.floor(w / (fs * .5)));
  const lab = (x, y, w, t) => { T_(g, x + 3, y, t, { fs: 1.75, fw: 700, ls: .35, fill: AC }); el("line", { x1: x + 3, y1: y + 1.2, x2: x + w - 3, y2: y + 1.2, stroke: "#d6d0c4", "stroke-width": .2 }, g); };
  const sep = (x, y0 = Y, y1 = Y + H) => el("line", { x1: x, y1: y0, x2: x, y2: y1, stroke: C.ink, "stroke-width": .25 }, g);

  // neobligātā integrētā eksplikācijas un/vai materiālu josla kā rakstlaukuma augšējā daļa
  if (dock && dock.h > 0) {
    const DY = Y - dock.h;
    el("rect", { x: X, y: DY, width: W, height: dock.h, fill: "#faf9f7" }, g);
    el("line", { x1: X, y1: DY, x2: X + W, y2: DY, stroke: C.ink, "stroke-width": .45 }, g);
    let dx = X;
    if (dock.tabs.length) {
      lab(dx, DY + 4.5, dock.ew, tx.expl);
      const cw = (dock.ew - 6 - (dock.eCols - 1) * 4) / dock.eCols;
      const items = [];
      dock.tabs.forEach(t => {
        if (dock.tabs.length > 1) items.push({ hd: t.sub });
        t.rooms.forEach((rm, i) => items.push({ n: i + 1, nm: L === "en" ? (rm.en || rm.n) : rm.n, val: mmNum(area(rm)) + " m²" }));
        items.push({ tot: true, nm: tx.total, val: mmNum(t.rooms.reduce((a, r) => a + area(r), 0)) + " m²" });
        (t.outs || []).forEach((o, i) => items.push({ mut: true, n: t.rooms.length + 1 + i, nm: (o.name || (L === "en" ? "Terrace" : "Terase")), val: mmNum(polyArea(o.poly)) + " m²" }));
        if (t.foot) items.push({ mut: true, nm: tx.foot, val: mmNum(t.foot) + " m²" });
      });
      const per = Math.ceil(items.length / dock.eCols), rh = Math.min(3.8, (dock.h - 8.5) / Math.max(1, per));
      items.forEach((it, idx) => {
        const c = Math.floor(idx / per), r = idx % per, xx = dx + 3 + c * (cw + 4), yy = DY + 9 + r * rh;
        if (it.hd) { T_(g, xx, yy, it.hd.toUpperCase(), { fs: 1.7, fw: 700, fill: AC }); return; }
        const fl = it.mut ? MM_GREY : DK, fw = it.tot ? 700 : 400;
        if (it.n != null) T_(g, xx, yy, it.n + ".", { fs: 1.85, fw: 600, fill: AC });
        T_(g, xx + (it.n != null ? 4.2 : 0), yy, String(it.nm).slice(0, nChar(1.9, cw - 19)), { fs: 1.9, fw, fill: fl });
        T_(g, xx + cw, yy, it.val, { fs: 1.9, fw, a: "end", fill: fl });
      });
      dx += dock.ew;
      if (dock.mats.length) sep(dx, DY, Y);
    }
    if (dock.mats.length) {
      lab(dx, DY + 4.5, dock.mw, tx.matT);
      const cw = (dock.mw - 6) / dock.mCols, rh = Math.min(8.2, (dock.h - 8.5) / Math.max(1, dock.mRows));
      dock.mats.forEach((m, i) => {
        const c = Math.floor(i / dock.mRows), r = i % dock.mRows, xx = dx + 3 + c * cw, yy = DY + 8 + r * rh, sh = Math.min(5.2, rh - 1.8);
        if (m[0] === "wood" && typeof boards === "function") {
          const cid2 = "dsw-" + Math.random().toString(36).slice(2, 7);
          const sw = el("g", { transform: `translate(${xx} ${yy})` }, g);
          el("rect", { width: 6, height: sh }, el("clipPath", { id: cid2 }, sw));
          boards(el("g", { transform: "scale(0.01)" }, el("g", { "clip-path": `url(#${cid2})` }, sw)), 0, 600, 0, Math.round(sh * 100));
          el("rect", { x: xx, y: yy, width: 6, height: sh, fill: "none", stroke: C.ink, "stroke-width": .2 }, g);
        } else {
          const rf = typeof roofSeams === "function" && !roofSeams() ? "url(#shingle)" : "#40464b";
          const fill = m[0] === "roof" ? (typeof mmRoofFill === "function" ? mmRoofFill(rf) : rf) : (m[0] === "wood" ? (P.tonis_sw || "#3b3c40") : m[0]);
          if (String(fill).startsWith("url")) el("rect", { width: 600, height: Math.round(sh * 100), fill, transform: `translate(${xx} ${yy}) scale(0.01)` }, g);
          else el("rect", { x: xx, y: yy, width: 6, height: sh, fill }, g);
          el("rect", { x: xx, y: yy, width: 6, height: sh, fill: "none", stroke: C.ink, "stroke-width": .2 }, g);
        }
        T_(g, xx + 7.5, yy + 2.2, String(m[1] || "").slice(0, nChar(1.75, cw - 9)), { fs: 1.75, fw: 600, fill: DK });
        if (m[2]) T_(g, xx + 7.5, yy + 4.6, String(m[2]).slice(0, nChar(1.65, cw - 9)), { fs: 1.65, fill: MM_GREY });
      });
    }
  }

  el("line", { x1: X, y1: Y, x2: X + W, y2: Y, stroke: C.ink, "stroke-width": .5 }, g);
  const I = P.ievade || {}, foot = polyArea(v.poly), net = [...mmRooms(v), ...(lf ? mmRooms(lf) : [])].reduce((a, rm) => a + area(rm), 0);
  const kv = [[tx.kFoot, mmNum(foot) + " m²"], [tx.kNet, mmNum(net) + " m²"], [tx.kSize, `${Math.round(v.W)} × ${Math.round(v.D)}`], [tx.kRidge, I.augstums ? mmNum(I.augstums / 1000) + " m" : "–"], [tx.kCeil, (v.ceiling === 0 ? "–" : mmNum((v.ceiling || 2200) / 1000) + " m")], [tx.kPitch, (P.pitch ?? 25) + "°"],
    ...(P.raditaji || []).map(r => (L === "en" && r.length > 2 ? [r[2], r[3] || r[1]] : r))];
  const KR = Math.max(1, Math.floor((H - 8) / 8.4)), KC = Math.ceil(kv.length / KR);
  const cells = compact
    ? [on("brand") && ["brand", 32], (on("model") && !NONAME || on("phase") || on("adrese") && (P.adrese || []).length) && ["model", 52], on("key") && ["key", Math.min(88, 6 + KC * 34)], (on("cells") || on("rev") || on("footer")) && ["cells", 54]].filter(Boolean)
    : [on("brand") && ["brand", 40], on("phase") && ["phase", 34], (on("model") && !NONAME || on("adrese") && (P.adrese || []).length) && ["model", 60], on("key") && ["key", Math.min(130, 6 + KC * 38)], (on("cells") || on("rev") || on("footer")) && ["cells", 70]].filter(Boolean);
  const fixed = cells.reduce((a, c) => a + c[1], 0), noteW = W - fixed, hasNotes = (on("piezimes") || on("info")) && noteW >= 32;
  if (hasNotes) cells.splice(cells.findIndex(c => c[0] === "cells") < 0 ? cells.length : cells.findIndex(c => c[0] === "cells"), 0, ["notes", noteW]);
  else if (cells.length) cells[cells.length - 1][1] += noteW;
  let x = X;
  cells.forEach(([id, w], ci) => {
    if (ci && id !== "brand") sep(x);
    if (id === "brand") {
      el("rect", { x, y: Y, width: w, height: H, fill: DK }, g);
      if (NEU) {
        const nm = P.modela_nosaukums || v.short || "", ls = wrap(nm, nChar(3.6, w - 6)).slice(0, 3);
        ls.forEach((l, i) => T_(g, x + w / 2, Y + H / 2 - (ls.length - 1) * 2.2 + i * 4.4 + (CO ? -2 : 1), l, { fs: 3.4, fw: 700, a: "middle", fill: "#fff" }));
        if (CO) T_(g, x + w / 2, Y + H - 4, CO.slice(0, nChar(1.8, w - 5)).toUpperCase(), { fs: 1.7, fw: 600, a: "middle", fill: BG, ls: .5 });
      } else if (OWN) el("image", { href: OWN, x: x + 3, y: Y + 3, width: w - 6, height: H - 6, preserveAspectRatio: "xMidYMid meet" }, g);
      else if (window.MM_LOGO && !NOLOGO) {
        const iw = Math.min(w - 8, (H - 13) * 486 / 433);
        el("image", { href: window.MM_LOGO, x: x + (w - iw) / 2, y: Y + 1.5, width: iw, height: iw * 433 / 486, preserveAspectRatio: "xMidYMid slice" }, g);
        T_(g, x + w / 2, Y + H - 7.5, "HOMES", { fs: compact ? 2.7 : 3.2, fw: 600, a: "middle", fill: BG, ls: 1.4 });
        T_(g, x + w / 2, Y + H - 3.2, tx.tag, { fs: compact ? 1.3 : 1.5, a: "middle", fill: "#b9ad93", ls: .35 });
      } else T_(g, x + w / 2, Y + H / 2 + 1.5, CO.slice(0, nChar(3, w - 6)), { fs: 3, fw: 700, a: "middle", fill: "#fff" });
    } else if (id === "phase") {
      const ws = tx.phase.split(" ");
      ws.forEach((t, i) => T_(g, x + 4, Y + H / 2 - (ws.length - 1) * 3 + i * 6 + 1.5, t, { fs: 4.2, fw: 700, ls: .5, fill: DK }));
      el("line", { x1: x + 4, y1: Y + H / 2 + (ws.length - 1) * 3 + 5, x2: x + 14, y2: Y + H / 2 + (ws.length - 1) * 3 + 5, stroke: AC, "stroke-width": .6 }, g);
    } else if (id === "model") {
      let y = Y + 4.8;
      if (compact && on("phase")) { T_(g, x + 3, y, tx.phase, { fs: 1.75, fw: 700, ls: .35, fill: AC }); y += 4.2; }
      if (on("model") && !NONAME) {
        if (!compact) lab(x, y, w, tx.model);
        const nm = P.modela_nosaukums || P.modelis || v.short || "";
        const nfs = Math.min(compact ? 4.8 : 5.8, (w - 6) / (Math.max(4, nm.length) * .6));
        T_(g, x + 3, y + (compact ? 4.8 : 8.2), nm, { fs: nfs, fw: 700, fill: DK });
        y += compact ? 6.5 : 9.8;
        if (P.modela_nosaukums && P.modelis) { T_(g, x + 3, y + 3, P.modelis, { fs: 2.1, fw: 600, fill: AC, ls: .3 }); y += 3.8; }
        y += 2;
      }
      if (on("adrese") && (P.adrese || []).length) {
        const ls = P.adrese.flatMap(l => wrap(l, nChar(2, w - 6))), room = Math.floor((Y + H - 2 - y) / 3);
        ls.slice(0, Math.max(0, room)).forEach((l, i) => T_(g, x + 3, y + 2.8 + i * 3, l, { fs: 2, fill: DK }));
      }
    } else if (id === "key") {
      lab(x, Y + 4.8, w, tx.key); const cw = (w - 6) / KC;
      kv.forEach(([k, val], i) => {
        const c = Math.floor(i / KR), r = i % KR, xx = x + 3 + c * cw, yy = Y + 9.6 + r * 8.4;
        T_(g, xx, yy, k.slice(0, nChar(1.75, cw - 2)), { fs: 1.75, fill: MM_GREY });
        T_(g, xx, yy + 3.8, String(val).slice(0, nChar(2.7, cw - 2)), { fs: compact ? 2.5 : 2.8, fw: 600, fill: DK });
      });
    } else if (id === "notes") {
      let y = Y + 4.8; lab(x, y, w, tx.cont); y += 5.2;
      const info = on("info") ? wrap(tx.info, nChar(1.55, w - 6)) : [], bot = Y + H - 2 - info.length * 2.4;
      if (on("piezimes")) {
        const notes = ((L === "en" ? P.piezimes_en : P.piezimes) || P.piezimes || []).filter(t => !(P.notes_off || []).includes(t));
        for (const t of notes) {
          const ls = wrap(t, nChar(1.9, w - 9));
          if (y + ls.length * 2.8 > bot) { T_(g, x + 3, y, "…", { fs: 1.9, fill: MM_GREY }); break; }
          const gn = el("g", { "data-note": t }, g);
          T_(gn, x + 3, y, "—", { fs: 1.9, fill: AC });
          ls.forEach((l, j) => T_(gn, x + 6.2, y + j * 2.8, l, { fs: 1.9, fill: DK }));
          y += ls.length * 2.8 + .8;
        }
      }
      info.forEach((l, i) => T_(g, x + 3, bot + 2 + i * 2.4, l, { fs: 1.55, fill: MM_GREY }));
    } else if (id === "cells") {
      const top = on("cells") ? (on("rev") || on("footer") ? H / 2 : H) : 0;
      if (top) [[tx.scale, window.MM_SCALE_TXT || ("1:" + (window.MM_SCALE || 100))], [tx.fmt, "A3"], [tx.sheet, P.lapa || "1/1"]].forEach(([k, val], i) => {
        const cx = x + i * w / 3;
        if (i) el("line", { x1: cx, y1: Y, x2: cx, y2: Y + top, stroke: C.ink, "stroke-width": .2 }, g);
        T_(g, cx + w / 6, Y + top / 2 - 2, k, { fs: 1.5, a: "middle", fill: MM_GREY, ls: .2 });
        T_(g, cx + w / 6, Y + top / 2 + 3.8, val, { fs: compact ? 2.4 : 2.7, fw: 700, a: "middle" });
      });
      if (top < H) {
        const y0 = Y + top, hh = H - top;
        el("rect", { x, y: y0, width: w, height: hh, fill: DK }, g);
        T_(g, x + 3, y0 + hh / 2 - 1.5, "REV. " + (P.revizija || "00"), { fs: compact ? 2.1 : 2.4, fw: 700, fill: AC, ls: .4 });
        T_(g, x + 3, y0 + hh / 2 + 3.4, P.datums || "", { fs: compact ? 1.8 : 2, fill: "#fff" });
        T_(g, x + w - 3, y0 + hh / 2 + 1, NEU ? CO.slice(0, nChar(2, w / 2)) : "MM Homes", { fs: compact ? 2 : 2.3, fw: 600, fill: BG, a: "end", ls: .3 });
      }
    }
    x += w;
  });
}
// reālās SVG robežkastes mērīšana papīra mm (slēpjot clip-path šraffūras, lai mēri un būvasis tiktu mērīti precīzi)
function mmWithSvg(svg, fn) {
  const wasIn = svg.isConnected;
  if (!wasIn) {
    const vb = svg.viewBox.baseVal;
    svg.style.cssText = `position:absolute;left:-9999px;top:0;width:1000px!important;height:${Math.round(1000 * (vb.height || 420) / (vb.width || 297))}px!important`;
    document.body.appendChild(svg);
  }
  const hideClip = () => {
    if (typeof mmHideClipped === "function") return mmHideClipped(svg);
    const hid = [...svg.querySelectorAll("g[data-block] [clip-path]")].filter(e => e.style.display !== "none");
    hid.forEach(e => { e.style.display = "none"; });
    return () => hid.forEach(e => { e.style.display = ""; });
  };
  try {
    const sr = svg.getBoundingClientRect(), f = (svg.viewBox.baseVal.width || 297) / (sr.width || 1000);
    const boxOf = g => {
      if (!g) return null;
      const r = g.getBoundingClientRect();
      if (!r.width || !r.height) return null;
      return [(r.left - sr.left) * f, (r.top - sr.top) * f, (r.right - sr.left) * f, (r.bottom - sr.top) * f];
    };
    return fn(boxOf, hideClip);
  } finally {
    if (!wasIn) { svg.remove(); svg.style.cssText = ""; }
  }
}
// stingra lapas pārbaude: mēri, būvasis, fasādes un tabulas nedrīkst iziet ārpus rāmja vai pārklāt rakstlaukumu / eksplikāciju
function mmSheetCheck(svg, bounds, runFit) {
  const issues = [];
  if (svg.dataset && svg.dataset.mmOverflow === "1") issues.push({ type: "overflow", block: "schedule", overMm: 0 });
  try {
    return mmWithSvg(svg, (boxOf, hideClip) => {
      if (runFit) {
        try { if (typeof fitLvlMarks === "function") fitLvlMarks(svg); } catch (_) {}
        try { if (typeof fitFasBlocks === "function") fitFasBlocks(svg); } catch (_) {}
        try { if (typeof fitInFrame === "function") fitInFrame(svg); } catch (_) {}
      }
      const unclip = hideClip();
      try {
        const vb = svg.viewBox.baseVal, W = vb.width || 297, H = vb.height || 420;
        const ts = svg.querySelector('[data-block="title-strip"]'), tsX = ts && +ts.getAttribute("x1");
        const titleEl = svg.querySelector(':scope > g[data-block="title"]');
        const titleBox = boxOf(titleEl);
        const B = bounds || {
          l: 20.5, t: 10.5,
          r: tsX > 100 ? tsX - 1.5 : (titleBox && titleBox[0] > W * .55 && (titleBox[3] - titleBox[1]) > H * .5 ? titleBox[0] - 1.5 : W - 10.5),
          b: (titleBox && titleBox[1] > H * .4 && (titleBox[2] - titleBox[0]) > W * .5) ? titleBox[1] - 1.5 : H - 10.5,
        };
        const ov = (a, b, pad = 0) => Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > -pad && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > -pad;
        const ovMm = (a, b) => Math.max(0.5, +Math.min(Math.min(a[2], b[2]) - Math.max(a[0], b[0]), Math.min(a[3], b[3]) - Math.max(a[1], b[1])).toFixed(1));
        const draws = [], scheds = [], others = [];
        [...svg.children].forEach(g => {
          const k = g.getAttribute && g.getAttribute("data-block");
          if (!k || k === "title" || k === "title-strip") return;
          const bx = boxOf(g); if (!bx) return;
          const it = { k, g, b: bx };
          if (/^(plan|loft|elev-|sec-)/.test(k)) draws.push(it);
          else if (k === "schedule") scheds.push(it);
          else others.push(it);
        });
        const all = [...draws, ...scheds, ...others];
        for (const it of all) {
          const b = it.b;
          if (b[0] < B.l - .6 || b[1] < B.t - .6 || b[2] > B.r + .6 || b[3] > B.b + .6) {
            const edges = [["left", B.l - b[0]], ["top", B.t - b[1]], ["right", b[2] - B.r], ["bottom", b[3] - B.b]];
            edges.sort((x, y) => y[1] - x[1]);
            issues.push({ type: "frame", block: it.k, overMm: +Math.max(edges[0][1], 0).toFixed(1), edge: edges[0][0], box: b });
          }
          if (titleBox && ov(b, titleBox, .6)) {
            issues.push({ type: "title", block: it.k, overMm: ovMm(b, titleBox), box: b });
          }
        }
        for (const d of draws) {
          for (const s of scheds) {
            if (ov(d.b, s.b, .8)) issues.push({ type: "schedule", block: d.k, other: "schedule", overMm: ovMm(d.b, s.b), box: d.b, otherBox: s.b });
          }
        }
        for (let i = 0; i < draws.length; i++) {
          for (let j = i + 1; j < draws.length; j++) {
            if (ov(draws[i].b, draws[j].b, -.3)) issues.push({ type: "draw", block: draws[i].k, other: draws[j].k, overMm: ovMm(draws[i].b, draws[j].b), box: draws[i].b, otherBox: draws[j].b });
          }
        }
        if (issues.length === 0) return { ok: true, draws, scheds, B, issues: [] };
        const first = issues[0];
        const reason = first.type === "overflow" ? "overflow" : first.type === "draw" ? `draw:${first.block}:${first.other}` : `${first.type}:${first.block}`;
        return { ok: false, reason, draws, scheds, B, issues };
      } finally { unclip(); }
    });
  } catch (e) { return { ok: true, issues: [] }; }
}
function mmBuildComposeSvg(v, lf, L, K, E, W, H, TX, TY, TW, TH, bot, lay) {
  MM_TBLN = 0;
  const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, class: "a3", role: "img", "aria-label": v.short || "Modelis" });
  el("rect", { width: W, height: H, fill: "#fff" }, svg);
  el("rect", { x: 20, y: 10, width: W - 30, height: H - 20, fill: "none", stroke: C.ink, "stroke-width": .5 }, svg);
  const dockH = (lay.dock && lay.dock.h > 0) ? lay.dock.h : 0;
  MM_TBOX = { l: 21, t: 11, r: bot ? (W - 11) : (TX - 1.5), b: bot ? (TY - dockH - 1.5) : (H - 11) };
  svg.setAttribute("data-tbounds", `${MM_TBOX.l},${MM_TBOX.t},${MM_TBOX.r},${MM_TBOX.b}`);
  window.MM_SCALE = lay.SC;
  window.MM_SCALE_CUSTOM = mmIsCustomScale(K);
  mmDrawBlocks(svg, v, lf, L, Object.assign({ elementi: E }, K || {}), lay.place, lay.SC);
  if (lay.viz && K && K.viz && K.viz.src) {
    const z = lay.viz, vr = (K.viz.w || 4) / (K.viz.h || 3), hasBw = +K.viz.bw > 0;
    // rokas izmērs nemaina pārējo izkārtojumu: bilde paliek savas vietas centrā, pārbīdi dara projekts.blkOff
    const zw = hasBw ? Math.min(+K.viz.bw, W - 32, (H - 22) * vr) : z.w, zh = hasBw ? zw / vr : z.h;
    const zx = z.x + (z.w - zw) / 2, zy = z.y + (z.h - zh) / 2;
    const vg = el("g", {
      "data-block": "viz-sheet",
      "data-vx": +zx.toFixed(2), "data-vy": +zy.toFixed(2),
      "data-vw": +zw.toFixed(2), "data-vh": +zh.toFixed(2),
      "data-vr": +vr.toFixed(4),
      "data-bx": +zx.toFixed(2), "data-by": +zy.toFixed(2), "data-bw": +zw.toFixed(2), "data-bh": +zh.toFixed(2)
    }, svg);
    el("image", { href: K.viz.src, x: zx, y: zy, width: zw, height: zh, preserveAspectRatio: "xMidYMid meet" }, vg);
    el("rect", { x: zx, y: zy, width: zw, height: zh, fill: "none", stroke: C.ink, "stroke-width": .25 }, vg);
  }
  MM_TBOX = null;
  if (bot) mmTitleBand(svg, v, lf, L, [TX, TY, TW, TH], lay.dock);
  else mmTitleFlow(svg, v, lf, L, [TX, TY, TW, TH]);
  mmApplyBlkOff(svg);
  // automātika: vizualizācija neuzbrauc saturam; ja lietotājs to pats pārbīdījis vai mainījis izmēru, paliek kā nolikta
  if (!(K && K.viz && +K.viz.bw > 0) && !mmBlkOff()["viz-sheet"]) mmFitViz(svg, W, H);
  mmKeepInside(svg, W, H);
  return svg;
}
// mērījumiem lapai jābūt dokumentā: uz brīdi pieliek neredzamu un noņem
function mmMeasure(svg, W, H, fn) {
  const det = !svg.isConnected, keep = ["style", "width", "height"].map(n => [n, svg.getAttribute(n)]);
  if (det) { svg.setAttribute("style", "position:absolute;left:0;top:0;visibility:hidden"); svg.setAttribute("width", W * 4); svg.setAttribute("height", H * 4); document.body.appendChild(svg); }
  const R = svg.getBoundingClientRect(), k = Math.min(R.width / W, R.height / H), ox = R.left + (R.width - W * k) / 2, oy = R.top + (R.height - H * k) / 2;
  try { if (k > 0) fn(e => { const r = e.getBoundingClientRect(); return r.width || r.height ? [(r.left - ox) / k, (r.top - oy) / k, (r.right - ox) / k, (r.bottom - oy) / k] : null; }); }
  finally { if (det) { svg.remove(); keep.forEach(([n, v]) => v == null ? svg.removeAttribute(n) : svg.setAttribute(n, v)); } }
}
// ar roku pārbīdīts bloks nedrīkst pazust zem rakstlauka vai ārpus lapas rāmja
function mmKeepInside(svg, W, H) {
  const bo = mmBlkOff(), tb = (svg.getAttribute("data-tbounds") || `11,11,${W - 11},${H - 11}`).split(",").map(Number);
  const keys = Object.keys(bo); if (svg.querySelector(':scope > g[data-block="viz-sheet"]') && !keys.includes("viz-sheet")) keys.push("viz-sheet");
  if (!keys.length) return;
  mmMeasure(svg, W, H, box => keys.forEach(key => {
    const gs = [...svg.querySelectorAll(`:scope > g[data-block="${key}"], :scope > g[data-head-for="${key}"]`)];
    const B = gs.map(box).filter(Boolean); if (!B.length) return;
    const x0 = Math.min(...B.map(b => b[0])), y0 = Math.min(...B.map(b => b[1])), x1 = Math.max(...B.map(b => b[2])), y1 = Math.max(...B.map(b => b[3]));
    const fit = (a, b, lo, hi) => b - a > hi - lo ? lo - a : a < lo ? lo - a : b > hi ? hi - b : 0;
    const dx = fit(x0, x1, tb[0], tb[2]), dy = fit(y0, y1, tb[1], tb[3]);
    if (Math.abs(dx) < .5 && Math.abs(dy) < .5) return;
    gs.forEach(g => g.setAttribute("transform", `translate(${+dx.toFixed(2)} ${+dy.toFixed(2)}) ` + (g.getAttribute("transform") || "")));
    gs.forEach(g => {   // divus translate apvieno vienā, lai redaktora vilkšana lasītu īsto nobīdi
      const t = g.getAttribute("transform"), m = /^translate\(([-\d.]+) ([-\d.]+)\) translate\(\s*([-\d.eE]+)(?:[ ,]+([-\d.eE]+))?\s*\)(.*)$/.exec(t);
      if (m) g.setAttribute("transform", `translate(${+(+m[1] + +m[3]).toFixed(3)} ${+(+m[2] + +(m[4] || 0)).toFixed(3)})${m[5]}`);
    });
  }));
}
// vizualizācija nekad neuzbrauc tekstiem, rasējumiem vai ārā no rāmja: ja uzbrauc, pieliek tuvākajā brīvajā vietā un, ja vajag, samazina (EZIZ 2026-12-30)
function mmFitViz(svg, W, H) {
  const vg = svg.querySelector(':scope > g[data-block="viz-sheet"]'); if (!vg) return;
  const tm = /translate\(\s*([-\d.eE]+)[ ,]+([-\d.eE]+)/.exec(vg.getAttribute("transform") || ""), tx = tm ? +tm[1] : 0, ty = tm ? +tm[2] : 0;
  const vx = +vg.dataset.vx + tx, vy = +vg.dataset.vy + ty, vw = +vg.dataset.vw, vh = +vg.dataset.vh;
  const tb = (svg.getAttribute("data-tbounds") || `11,11,${W - 11},${H - 11}`).split(",").map(Number);
  const G = new Uint8Array(W * H), GAP = 1.5;   // aizņemtās šūnas, 1 mm
  let seen = false;
  mmMeasure(svg, W, H, box => { seen = true; svg.querySelectorAll("text, line, path, rect, circle, polygon, polyline, image").forEach(e => {
    if (vg.contains(e) || e.closest("defs, clipPath, pattern, marker, mask")) return;
    const b = box(e); if (!b) return;
    const [x0, y0, x1, y1] = b;
    if ((x1 - x0) * (y1 - y0) > W * H * .25) return;   // lapas fons un rāmis
    for (let y = Math.max(0, Math.floor(y0 - GAP)); y < Math.min(H, Math.ceil(y1 + GAP)); y++) G.fill(1, y * W + Math.max(0, Math.floor(x0 - GAP)), y * W + Math.min(W, Math.ceil(x1 + GAP)));
  }); });
  if (!seen) return;
  const S = new Int32Array((W + 1) * (H + 1));
  for (let y = 0; y < H; y++) for (let x = 0, row = 0; x < W; x++) { row += G[y * W + x]; S[(y + 1) * (W + 1) + x + 1] = S[y * (W + 1) + x + 1] + row; }
  const free = (x, y, w, h) => {
    if (x < tb[0] - .3 || y < tb[1] - .3 || x + w > tb[2] + .3 || y + h > tb[3] + .3) return false;
    const a = Math.max(0, Math.floor(x + .3)), b = Math.max(0, Math.floor(y + .3)), c = Math.min(W, Math.ceil(x + w - .3)), d = Math.min(H, Math.ceil(y + h - .3));
    return S[d * (W + 1) + c] - S[b * (W + 1) + c] - S[d * (W + 1) + a] + S[b * (W + 1) + a] === 0;
  };
  if (free(vx, vy, vw, vh)) return;
  let best = null;
  for (let sc = 1; sc > .34; sc -= .04) {
    const w = vw * sc, h = vh * sc, grow = (1 - sc) * vw * 1.5; if (best && grow >= best.score) break;
    const cx = vx + (vw - w) / 2, cy = vy + (vh - h) / 2;
    for (let y = tb[1]; y <= tb[3] - h; y++) for (let x = tb[0]; x <= tb[2] - w; x++) {
      const score = Math.hypot(x - cx, y - cy) + grow;
      if ((!best || score < best.score) && free(x, y, w, h)) best = { x, y, w, h, score };
    }
  }
  if (!best) return;
  const x = +(best.x - tx).toFixed(2), y = +(best.y - ty).toFixed(2), w = +best.w.toFixed(2), h = +best.h.toFixed(2);
  Object.assign(vg.dataset, { vx: x, vy: y, vw: w, vh: h });
  vg.querySelectorAll(":scope > image, :scope > rect").forEach(e => { e.setAttribute("x", x); e.setAttribute("y", y); e.setAttribute("width", w); e.setAttribute("height", h); });
}
// 4-layout scale recommendation engine: pure-math check across (p|l) x (r|b)
function mmLayoutAdvice(v, lf, L, K, curSc, curHasWarn) {
  const LAYS = [{ o: "p", t: "r" }, { o: "p", t: "b" }, { o: "l", t: "r" }, { o: "l", t: "b" }];
  const E = (K && K.elementi) ? K.elementi : MM_CLS;
  if (!E.includes("loft")) lf = null;
  const dockOpt = (K && K.dock) || "auto", all = {};
  for (const { o, t } of LAYS) {
    const land = o === "l", bot = t === "b";
    const W = land ? 420 : 297, H = land ? 297 : 420;
    const TW = bot ? (W - 30) : (land ? 54 : 40), TH = bot ? (land ? 38 : 40) : (H - 20);
    const TX = bot ? 20 : (W - 10 - TW), TY = bot ? (H - 10 - TH) : 10;
    const area0 = bot ? [22, 12, W - 34, TY - 15] : [22, 12, TX - 24, H - 24];
    const canDock = bot && dockOpt !== "off";
    const dockModes = !canDock ? ["none"] : dockOpt === "on" ? ["both"] : ["none", "mat", "both"];
    let bestSc = null;
    for (const SC of MM_MER_AUTO) {
      let ok = false;
      for (const tight of [false, true]) {
        const gap = tight ? 2.5 : 5;
        for (const dm of dockModes) {
          const wantE = dm === "both" && E.includes("expl"), wantM = (dm === "mat" || dm === "both") && E.includes("mat");
          if (dm !== "none" && !wantE && !wantM) continue;
          const dock = dm === "none" ? null : mmDockPlan(v, lf, L, TW, wantE, wantM);
          const area = dock ? [area0[0], area0[1], area0[2], area0[3] - dock.h - 2] : area0;
          if (area[3] < 40) continue;
          if (mmSmartLayoutAt(v, lf, L, E, area, gap, SC, K || {}, dock, { tight })) { ok = true; break; }
        }
        if (ok) break;
      }
      if (ok) { bestSc = SC; break; }
    }
    all[o + ":" + t] = bestSc;
  }
  const cfg = mmSheetCfg(K, (window.AR && AR.projekts) || {}), curKey = cfg.orient + ":" + cfg.tpos;
  if (!curHasWarn && curSc > 0) all[curKey] = curSc;
  const effCurSc = curHasWarn ? (all[curKey] || 9999) : (curSc || all[curKey] || 9999);
  const userSC = K && K.merogs && K.merogs !== "auto" && +K.merogs > 0 ? +K.merogs : 0;
  const pickBest = list => list.sort((a, b) => a.sc - b.sc || (b.o === cfg.orient ? 1 : 0) - (a.o === cfg.orient ? 1 : 0) || (b.t === "b" ? 1 : 0) - (a.t === "b" ? 1 : 0))[0] || null;
  const others = LAYS.filter(q => (q.o + ":" + q.t) !== curKey && all[q.o + ":" + q.t] != null).map(q => ({ o: q.o, t: q.t, sc: all[q.o + ":" + q.t] }));
  const fitsUser = curHasWarn && userSC > 0 ? pickBest(others.filter(q => q.sc <= userSC)) : null;
  const better = pickBest(others.filter(q => q.sc < effCurSc));
  const minSc = Math.min(...Object.values(all).filter(Boolean));
  return { cur: { o: cfg.orient, t: cfg.tpos, sc: effCurSc < 9000 ? effCurSc : null }, all, minSc: isFinite(minSc) ? minSc : null, better: better || null, fitsUser: fitsUser || null };
}
// Vienotā kompozīcijas funkcija visiem 4 lapas izkārtojumiem: (p|l) × (r|b)
function mmCompose(v, lf, L, K) {
  const ret = svg => {
    if (svg && !(K && K._strictOnly)) window.MM_LAY_ADVICE = mmLayoutAdvice(v, lf, L, K, window.MM_SCALE, !!(svg.dataset && svg.dataset.mmWarn));
    return svg;
  };
  const P = (window.AR && AR.projekts) || {}, cfg = mmSheetCfg(K, P);
  const E = K && K.elementi ? K.elementi : MM_CLS;
  if (!E.includes("loft")) lf = null;   // mansarda plāns izslēgts: arī eksplikācijā un rakstlaukumā mansarda nav
  const land = cfg.orient === "l", bot = cfg.tpos === "b";
  const W = land ? 420 : 297, H = land ? 297 : 420;
  const TW = bot ? (W - 30) : (land ? 54 : 40);
  const TH = bot ? (land ? 38 : 40) : (H - 20);
  const TX = bot ? 20 : (W - 10 - TW);
  const TY = bot ? (H - 10 - TH) : 10;
  const area0 = bot ? [22, 12, W - 34, TY - 15] : [22, 12, TX - 24, H - 24];
  const userSC = K && K.merogs && K.merogs !== "auto" && +K.merogs > 0 ? +K.merogs : 0;
  const cands = userSC ? [userSC] : MM_MER_AUTO;
  const canDock = cfg.tpos === "b" && cfg.dock !== "off";
  const dockModes = !canDock ? ["none"] : cfg.dock === "on" ? ["both"] : ["none", "mat", "both"];
  const tryScale = SC => {
    for (const tight of [false, true]) {
      const gap = tight ? 2.5 : 5;
      for (const dm of dockModes) {
        const wantE = dm === "both" && E.includes("expl"), wantM = (dm === "mat" || dm === "both") && E.includes("mat");
        if (dm !== "none" && !wantE && !wantM) continue;
        const dock = dm === "none" ? null : mmDockPlan(v, lf, L, TW, wantE, wantM);
        const area = dock ? [area0[0], area0[1], area0[2], area0[3] - dock.h - 2] : area0;
        if (area[3] < 40) continue;
        const lay = mmSmartLayoutAt(v, lf, L, E, area, gap, SC, K || {}, dock, { tight });
        if (!lay) continue;
        const bounds = { l: 20.5, t: 10.5, r: bot ? W - 10.5 : TX - 1.5, b: bot ? TY - (dock ? dock.h : 0) - 1.5 : H - 10.5 };
        const svg = mmBuildComposeSvg(v, lf, L, K, E, W, H, TX, TY, TW, TH, bot, lay);
        const chk = mmSheetCheck(svg, bounds, true);
        if (chk.ok) return svg;
        // ja eksplikācija blakus plānam mazliet pieskaras plāna mēriem/asīm, automātiski sašaurina eksplikāciju (līdz 40 mm) un pārbūvē
        if (chk.reason && /^schedule:(plan|loft)/.test(chk.reason)) {
          const exp = lay.place.find(b => b.id === "expl" && b.tabs);
          const maxPlanR = Math.max(0, ...(chk.draws || []).filter(d => d.k === "plan" || d.k === "loft").map(d => d.b[2]));
          if (exp && maxPlanR > 0 && maxPlanR < bounds.r - 42.5) {
            const nx = Math.ceil(maxPlanR + 2.5), nw = Math.min(exp.w, bounds.r - .5 - nx);
            if (nw >= 40) {
              const lay2 = Object.assign({}, lay, { place: lay.place.map(b => b !== exp ? b : Object.assign({}, b, { x: nx, w: nw, tabs: (() => { let yy = b.y; return b.tabs.map(t => { const q = Object.assign({}, t, { x: nx, y: yy, w: nw }); yy += mmTableHeight(nw, t.rooms, L, t.foot, t.outs) + 4; return q; }); })() })) });
              const svg2 = mmBuildComposeSvg(v, lf, L, K, E, W, H, TX, TY, TW, TH, bot, lay2);
              if (mmSheetCheck(svg2, bounds, true).ok) return svg2;
            }
          }
        }
      }
    }
    return null;
  };
  for (const SC of cands) {
    const okSvg = tryScale(SC);
    if (okSvg) return ret(okSvg);
  }
  if (K && K._strictOnly) return null;
  // izvēlētais mērogs neietilpst bez pārklāšanās: rāda īsto rasējumu ar brīdinājuma datiem (nekad tukšu sarkanu lapu)
  let bestFit = null;
  if (userSC) {
    for (const SC of MM_MER_AUTO) { if (SC <= userSC) continue; if (tryScale(SC)) { bestFit = SC; break; } }
    let bestLay = null, bestBounds = null;
    for (const dm of dockModes) {
      const wantE = dm === "both" && E.includes("expl"), wantM = (dm === "mat" || dm === "both") && E.includes("mat");
      if (dm !== "none" && !wantE && !wantM) continue;
      const dock = dm === "none" ? null : mmDockPlan(v, lf, L, TW, wantE, wantM);
      const area = dock ? [area0[0], area0[1], area0[2], area0[3] - dock.h - 2] : area0;
      if (area[3] < 40) continue;
      const lay = mmSmartLayoutAt(v, lf, L, E, area, 2.5, userSC, K || {}, dock, { tight: true, relaxed: true });
      if (lay && (!bestLay || lay.score > bestLay.score)) {
        bestLay = lay;
        bestBounds = { l: 20.5, t: 10.5, r: bot ? W - 10.5 : TX - 1.5, b: bot ? TY - (dock ? dock.h : 0) - 1.5 : H - 10.5 };
      }
    }
    if (!bestLay) {
      bestLay = mmSmartLayoutAt(v, lf, L, E, area0, 2.5, userSC, K || {}, null, { tight: true, relaxed: true });
      bestBounds = { l: 20.5, t: 10.5, r: bot ? W - 10.5 : TX - 1.5, b: bot ? TY - 1.5 : H - 10.5 };
    }
    if (bestLay) {
      const svg = mmBuildComposeSvg(v, lf, L, K, E, W, H, TX, TY, TW, TH, bot, bestLay);
      const chk = mmSheetCheck(svg, bestBounds, true);
      svg.dataset.mmWarn = JSON.stringify({ userSC, bestFit, reason: chk.reason || "overflow", issues: chk.issues || [], bounds: chk.B || bestBounds });
      return ret(svg);
    }
  }
  const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, class: "a3", role: "img", "aria-label": v.short || "Modelis" });
  el("rect", { width: W, height: H, fill: "#fff" }, svg);
  el("rect", { x: 20, y: 10, width: W - 30, height: H - 20, fill: "none", stroke: C.ink, "stroke-width": .5 }, svg);
  const msg1 = userSC
    ? (L === "en" ? `Scale 1:${userSC} does not fit without overlapping the title block or schedule.` : `Mērogs 1:${userSC} nesaietilpst lapā bez pārklāšanās ar rakstlaukumu vai eksplikāciju.`)
    : (L === "en" ? "Selected elements do not fit on the sheet." : "Izvēlētie elementi nesaietilpst lapā.");
  const msg2 = bestFit
    ? (L === "en" ? `Largest fitting scale for this layout: 1:${bestFit} (or switch layout / hide elements).` : `Lielākais derīgais mērogs šim izkārtojumam: 1:${bestFit} (vai maini izkārtojumu / noņem kādu elementu).`)
    : (L === "en" ? "Remove some elements or switch layout / scale." : "Noņem kādu elementu vai maini lapas izkārtojumu / mērogu.");
  T_(svg, area0[0] + 4, area0[1] + 20, msg1, { fs: 3.1, fw: 600, fill: "#b3261e" });
  T_(svg, area0[0] + 4, area0[1] + 26, msg2, { fs: 2.6, fill: MM_DARK });
  MM_TBOX = null;
  window.MM_SCALE = userSC || 100;
  window.MM_SCALE_CUSTOM = mmIsCustomScale(K);
  if (bot) mmTitleBand(svg, v, lf, L, [TX, TY, TW, TH], null); else mmTitleFlow(svg, v, lf, L, [TX, TY, TW, TH]);
  return ret(svg);
}

// klasiskais izkārtojums pārbauda visas lapas robežas, rakstlaukumu un eksplikāciju: nekas nedrīkst pārklāties
function mmSheetFits(svg) {
  return mmSheetCheck(svg, { l: 20.5, t: 10.5, r: 245.5, b: 409 }, true).ok;
}
function modelSheet(v) {
  const P = (window.AR && AR.projekts) || {}, K = P.kompozicija;
  const L = window.MM_LANG || "lv", lf = V.find(x => x.id === "A" && x.rev === v.rev + 1);
  const ret = svg => {
    if (svg) window.MM_LAY_ADVICE = mmLayoutAdvice(v, lf, L, K, window.MM_SCALE, !!(svg.dataset && svg.dataset.mmWarn));
    return svg;
  };
  const isClassic = mmClassicK(K, P) && !((K && K.on !== false) && !mmClassicK(K, P)) && !(P.titul && P.titul.stils === "apaksa");
  if (!isClassic) { MM_TBLN = 0; return ret(modelSheetAt(v, 0, false)); }
  const userSC = K && K.merogs && K.merogs !== "auto" && +K.merogs > 0 ? +K.merogs : 0;
  if (userSC) {
    MM_TBLN = 0;
    const clsB = { l: 20.5, t: 10.5, r: 245.5, b: 409 };
    const svg = modelSheetAt(v, userSC, true);
    const chk = mmSheetCheck(svg, clsB, true);
    if (chk.ok) return ret(svg);
    const comp = mmCompose(v, lf, L, Object.assign({ orient: "p", tpos: "r", elementi: (K && K.elementi) || MM_CLS }, K || {}, { merogs: userSC, _strictOnly: true }));
    if (comp) return ret(comp);
    let bestFit = null;
    for (const sc of [100, 125, 150, 200, 250, 300]) {
      if (sc <= userSC) continue;
      MM_TBLN = 0;
      if (mmSheetFits(modelSheetAt(v, sc, true))) { bestFit = sc; break; }
      if (mmCompose(v, lf, L, Object.assign({ orient: "p", tpos: "r", elementi: (K && K.elementi) || MM_CLS }, K || {}, { merogs: sc, _strictOnly: true }))) { bestFit = sc; break; }
    }
    window.MM_SCALE = userSC;
    window.MM_SCALE_CUSTOM = mmIsCustomScale(K);
    svg.dataset.mmWarn = JSON.stringify({ userSC, bestFit, reason: chk.reason || "overflow", issues: chk.issues || [], bounds: chk.B || clsB });
    return ret(svg);
  }
  let svg;
  for (const sc of [0, 150, 200, 250, 300]) { MM_TBLN = 0; svg = modelSheetAt(v, sc, false); if (mmSheetFits(svg)) break; }
  return ret(svg);
}
// [MM] vertikālais izkārtojums ar labās malas rakstlaukumu (standarta elementi) izmanto pārbaudīto klasisko lapu (arī ar izvēlētu mērogu, ja tas tīri ietilpst);
// izslēgtie elementi pazūd un nākamie bloki pievelkas augšup; ar griezumu / vizualizāciju / citu lapas režīmu vai ja klasiskais neietilpst — pārslēdzas uz mmCompose
const MM_CLS = ["plan", "loft", "fas_south", "fas_west", "fas_north", "fas_east", "expl", "mat"];
function mmClassicK(K, P) {
  const cfg = mmSheetCfg(K, P), E = (K && K.elementi) || MM_CLS;
  return cfg.orient === "p" && cfg.tpos === "r" && E.includes("plan") && E.every(id => MM_CLS.includes(id));
}
function modelSheetAt(v, scMin, exact) {
  MM_TBLN = 0;
  const L = window.MM_LANG || "lv", tx = MM_TXT[L];
  let lf = V.find(x => x.id === "A" && x.rev === v.rev + 1);
  const P = (window.AR && AR.projekts) || {}, KK = P.kompozicija;
  const KC = KK && KK.on !== false && mmClassicK(KK, P) ? KK : null;
  if (((KK && KK.on !== false) || (P.titul && P.titul.stils === "apaksa")) && !KC) return mmCompose(v, lf, L, KK || {});   // sistemātiskā 4 variantu kompozīcija (p/l × r/b)
  const on = id => !KC || (KC.elementi || []).includes(id);
  const drawTitle = () => {
    const TT = P.titul || {};
    if (TT.stils === "neitrals" || Object.keys(TT).some(k => k !== "stils" && TT[k] === false)) mmTitleFlow(svg, v, lf, L, [247, 10, 40, 400]);
    else mmTitleBlock(svg, v, lf, L);
  };
  if (!on("loft")) lf = null;
  const svg = el("svg", { viewBox: "0 0 297 420", class: "a3", role: "img", "aria-label": v.short || "Modelis" });
  el("rect", { width: 297, height: 420, fill: "#fff" }, svg);
  el("rect", { x: 20, y: 10, width: 267, height: 400, fill: "none", stroke: C.ink, "stroke-width": .5 }, svg);
  el("line", { x1: 247, y1: 10, x2: 247, y2: 410, stroke: C.ink, "stroke-width": .35, "data-block": "title-strip" }, svg);
  // platām/lielām mājām mērogs 1:150, citādi 1:100 (vai lietotāja izvēlētais exact mērogs)
  const SC = exact && scMin ? scMin : Math.max(scMin || 0, (v.D > 4500 || v.W > 12000) ? 150 : 100), k = 1 / SC, w = v.W * k, d = v.D * k;
  window.MM_SCALE = SC;
  window.MM_SCALE_CUSTOM = exact && scMin ? mmIsCustomScale(KK) : false;
  const br = typeof arRowGeo === "function" ? arRowGeo().bubR : 300;
  const axP = typeof axOffs === "function" ? axOffs(v, { axes: true, tags: false, axOff: 1650 }) : { n: 1650, s: 1650, w: 1650, e: 1650 };
  const pPad = 2 * br + 120, pL = (axP.w + pPad) * k, pR = ((v.W > 15500 ? Math.max(1600, axP.e) : axP.e) + pPad) * k, pT = (axP.n + pPad) * k;
  const minPX = Math.ceil(21.5 + pL);
  // saglabā klasisko PX = 49, ja plāns + mēri + asis + pilna 73 mm eksplikācija brīvi ietilpst; citādi pievelk tuvāk kreisajai malai
  let PX = (49 >= minPX && 49 + w + pR + 3 + 68 <= 245) ? 49 : Math.max(minPX, Math.min(49, Math.floor(245 - 40 - 3 - w - pR)));
  let PY = Math.max(41, Math.ceil(11.5 + pT));
  const measureBlk = g => {
    try {
      return mmWithSvg(svg, (boxOf, hideClip) => {
        const u = hideClip(); try { return boxOf(g); } finally { u(); }
      });
    } catch (e) { return null; }
  };

  // 1) ground floor: furniture, inner and outer dimensions, axes close to the outer chain; client mode = no element marks
  const pg = el("g", { "data-block": "plan", transform: `translate(${PX} ${PY}) scale(${k})` }, svg);
  cadPlan(pg, v, { furniture: true, axes: true, levels: true, tag: "-a3", tags: false, axOff: 1650 });
  let pb = measureBlk(pg);
  if (pb) {
    let dx = pb[0] < 21.2 ? 21.2 - pb[0] : 0, dy = pb[1] < 11.2 ? 11.2 - pb[1] : 0;
    if (dx || dy) { PX = +(PX + dx).toFixed(2); PY = +(PY + dy).toFixed(2); pg.setAttribute("transform", `translate(${PX} ${PY}) scale(${k})`); pb = [pb[0] + dx, pb[1] + dy, pb[2] + dx, pb[3] + dy]; }
  }
  const planRight = Math.max(PX + w + pR, pb ? pb[2] : 0);
  const planBottom = pb ? pb[3] : (PY + d + (axP.s + pPad) * k);
  let y = Math.max(PY + d + 29, planBottom + 7);

  // 2) loft (zīmē pirms tabulām, lai abām tabulām būtu kopīga, bez pārklāšanās kreisā mala TX un platums TW)
  let lg = null, lb = null, LY = 0, loftRight = 0, yLoft = y;
  if (lf) {
    const axL = typeof axOffs === "function" ? axOffs(lf, { axes: true, tags: false, axOff: 1650 }) : axP;
    LY = Math.max(y + 27, Math.ceil(y + (axL.n + pPad) * k + 5));
    lg = el("g", { "data-block": "loft", transform: `translate(${PX} ${LY}) scale(${k})` }, svg);
    cadPlan(lg, lf, { furniture: true, axes: true, levels: true, tag: "-loft", tags: false, axOff: 1650 });
    lb = measureBlk(lg);
    if (lb && lb[1] < y + 4) { const dy = Math.ceil(y + 4 - lb[1]); LY += dy; lg.setAttribute("transform", `translate(${PX} ${LY}) scale(${k})`); lb = [lb[0], lb[1] + dy, lb[2], lb[3] + dy]; }
    loftRight = Math.max(PX + w + pR, lb ? lb[2] : 0);
    yLoft = Math.max(LY + d + 27, (lb ? lb[3] : LY + d + 20) + 7);
  }

  // eksplikācijas platums: pilns 73 mm, ja ir vieta, vai automātiski šaurāks (līdz 40 mm), nekad nepārklājot plāna mērus, būvasis vai rakstlaukumu (x = 247)
  const rightMost = Math.max(planRight, loftRight);
  const minTX = Math.ceil(rightMost + 2.5);
  const TX = minTX <= 168 ? 168 : minTX;
  const TW = minTX <= 168 ? (241 - TX) : Math.min(73, 245 - TX);
  let expl1Bot = 0, expl2Bot = 0;
  MM_TBOX = { l: 21, t: 11, r: 245.5, b: 409 };
  svg.setAttribute("data-tbounds", `${MM_TBOX.l},${MM_TBOX.t},${MM_TBOX.r},${MM_TBOX.b}`);
  if (on("expl")) {
    if (TW < 40) {
      svg.dataset.mmOverflow = "1";
    } else {
      const t1y = Math.max(12, PY - 12);
      expl1Bot = t1y + mmTable(svg, TX, t1y, TW, tx.expl, tx.f1, mmRooms(v), L, polyArea(v.poly), [].concat(v.porch ? [{ name: v.porch.name || (L === "en" ? "Porch" : "Lievenis"), poly: v.porch.poly }] : [], (v.terraces || []).filter(t => !t.up && !t.pak && !t.hidePlan)));
      if (lf) {
        const t2y = Math.max(LY - 8, expl1Bot + 4);
        expl2Bot = t2y + mmTable(svg, TX, t2y, TW, tx.expl, tx.f2, mmRooms(lf), L);
      }
    }
  }
  MM_TBOX = null;
  const head1W = on("expl") && TW >= 40 && expl1Bot > y - 4 ? Math.max(60, TX - 30) : 215;
  sheetHeading(el("g", { "data-head-for": "plan" }, svg), 26, y, head1W, tx.plan);
  if (lf) {
    const head2W = on("expl") && TW >= 40 && expl2Bot > yLoft - 4 ? Math.max(60, TX - 30) : 215;
    sheetHeading(el("g", { "data-head-for": "loft" }, svg), 26, yLoft, head2W, tx.loft);
    y = Math.max(yLoft, expl2Bot + 3);
  } else {
    y = Math.max(y, expl1Bot > y ? expl1Bot + 3 : y);
  }

  // 3) four facades, two rows; long side left, gable right
  const rTop = (typeof roofGeo === "function" && roofGeo(v).ridgeTop) || 4000;
  const ov = (typeof ROOF !== "undefined" && ROOF.ov) ? ROOF.ov : 500;
  const fL1 = Math.max(2700, ov + 2250), fR1 = 1200, fL0 = Math.max(ov + 250, 950), fR0 = 1200;
  let fx1 = Math.max(46, Math.ceil(22 + fL1 * k));
  const gxDef = Math.min(60 + w + 36, 229 - d);
  let gxMin = Math.ceil(fx1 + w + (fR1 + fL0) * k + 2), gxMax = Math.floor(245 - d - fR0 * k);
  const tightH = gxMin > gxMax;
  let gx;
  if (tightH) {
    const fL1c = Math.max(2100, ov + 1700), fR1c = Math.max(650, ov + 200), fL0c = Math.max(650, ov + 200), fR0c = Math.max(700, ov + 250);
    fx1 = Math.max(42, Math.ceil(21.5 + fL1c * k));
    gxMax = Math.floor(245 - d - fR0c * k);
    gxMin = Math.ceil(fx1 + w + (fR1c + fL0c) * k + 1.5);
    gx = gxMin <= gxMax ? Math.min(gxMax, Math.max(gxMin, gxDef)) : Math.max(Math.ceil(fx1 + w + 8), gxMax);
  } else {
    gx = (gxDef >= gxMin && gxDef <= gxMax) ? gxDef : Math.max(gxMin, Math.min(gxMax, gxDef));
  }
  let row1 = Math.max(y + 50, Math.ceil(y + (rTop + 820) * k + 5));
  let row2 = Math.max(row1 + 77, row1 + Math.ceil((2910 + rTop + 550) * k));
  const R1 = on("fas_south") || on("fas_west"), R2 = on("fas_north") || on("fas_east");
  if (!R1) row2 = row1;   // pirmā rinda izslēgta: otrā pievelkas augšup
  let tightV = false;
  if (exact && scMin) {
    const lastEst = R2 ? row2 : R1 ? row1 : y;
    const estMatBot = lastEst + 2910 * k + 8 + (on("mat") ? 44 : 0);
    if (estMatBot > 407) {
      tightV = true;
      row1 = Math.max(y + 42, Math.ceil(y + (rTop + 650) * k + 3));
      row2 = R1 ? Math.max(row1 + 66, row1 + Math.ceil((2750 + rTop + 400) * k)) : row1;
    }
  }
  const fas = (side, x, yy) => on("fas_" + side) && elevation(el("g", { "data-block": "elev-" + side, transform: `translate(${x} ${yy}) scale(${k})` }, svg), v, side, { levels: x < 100, noScale: x >= 100, ground: tightH ? 600 : (x < 100 ? (fx1 + w + 36 > gx ? 600 : 1150) : 950), title: `${tx.fas} ${sideAxes(v, side)}` });
  fas("south", fx1, row1); fas("west", gx, row1);
  fas("north", fx1, row2); fas("east", gx, row2);

  // 4) materials and colour tones (client project: no notes block)
  const keep = ARC.materials;
  const PR = ARC.projekts || {}, plate = PR.pamati === "platne";
  ARC.materials = tx.mats.map(m => m[0] === "wood" && PR.tonis_lv ? ["wood", ...(L === "en" ? PR.tonis_en : PR.tonis_lv)]
    : m[0] === "#1d1d1d" && plate ? [PR.cokols_plate_hex || "#9b9c98", ...(L === "en" ? ["Plinth: foundation slab,", PR.cokols_plate ? "tinted concrete, " + PR.cokols_plate : "concrete"] : ["Cokols: pamatu plātne,", PR.cokols_plate ? "tonēts betons, " + PR.cokols_plate : "betons"])]
    : m[0] === "#383E42" && PR.logi ? [PR.logi_hex || m[0], m[1], PR.logi]
    : m[0] === "#1d1d1d" && PR.cokols ? [PR.cokols_hex || m[0], m[1], PR.cokols] : m);
  { // logu aplodas un palodzes, ja to tonis atšķiras no rāmjiem ('tonis' = fasādes tonī)
    const lg2 = PR.logi || "RAL 7016", ca = PR.aplodas || lg2, pa = PR.palodzes || ca, hx = c => (c === "tonis" ? (PR.tonis_sw || "#888") : colHex(c)), nm = c => (c === "tonis" ? (L === "en" ? "facade colour" : "fasādes tonī") : c);
    if (ca === pa) { if (ca !== lg2) ARC.materials.push([hx(ca), ...(L === "en" ? ["Window casings, sills", nm(ca)] : ["Logu aplodas, palodzes", nm(ca)])]); }
    else {
      if (ca !== lg2) ARC.materials.push([hx(ca), ...(L === "en" ? ["Window casings", nm(ca)] : ["Logu aplodas", nm(ca)])]);
      ARC.materials.push([hx(pa), ...(L === "en" ? ["Window sills", nm(pa)] : ["Palodzes", nm(pa)])]);
    }
  }
  if (PR.sturi) { const o = PR.sturi_opc || "balts", t = { balts: ["white", "balti"], melns: ["black", "melni"], tonis: ["facade colour", "fasādes tonī"] }[o] || ["white", "balti"];
    ARC.materials.push([PR.sturi_hex || "#F2F0EA", ...(L === "en" ? [`Corner boards ${PR.sturi} mm,`, t[0]] : [`Stūru dēļi ${PR.sturi} mm,`, t[1]])]); }
  ARC.materials.push(...mmMatTones(L, PR));
  ARC.materials = ARC.materials.map(mmOri);   // fasādes sienu, pārkares un fascijas toņi (redaktora spainis)
  const matN = ARC.materials.length;
  const lastR = R2 ? row2 : R1 ? row1 : null, lastS = R2 ? ["north", "east"] : ["south", "west"];
  const fas2Bot = lastR == null ? y : Math.max(lastR + 2910 * k, ...lastS.map(s => { const b = measureBlk(svg.querySelector(`g[data-block="elev-${s}"]`)); return b ? b[3] : 0; }));
  if (on("mat")) {
    const mg = materials(svg, 26, Math.ceil(fas2Bot) + (tightV ? 5 : 8), matN > 6 ? Math.ceil(matN / 2) : true);   // vienmēr skaidra atstarpe zem 2. rindas fasāžu virsrakstiem; vairāk nekā 6 rindas: divas kolonnas
    mg.setAttribute("data-block", "materials");
    ARC.materials = keep;
    mg.querySelector("text").textContent = tx.matT;
    el("line", { x1: 0, y1: 2.2, x2: 215, y2: 2.2, stroke: C.ink, "stroke-width": .3 }, mg);
    if (matN > 6) T_(mg, 215, 0, tx.tone, { fs: 2.1, fill: MM_GREY, a: "end" }); else T_(mg, 156, 9, tx.tone, { fs: 2.1, fill: MM_GREY });   // trešā leģendas kolonna aizņem piezīmes vietu: piezīme virsraksta rindā
  } else {
    ARC.materials = keep;
  }

  drawTitle();
  mmApplyBlkOff(svg);
  return svg;
}
