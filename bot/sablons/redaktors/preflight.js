// ---- Pirms-eksporta pārbaude (Preflight), automātisks melnraksta backups (localStorage) un nosaukta Undo/Redo vēsture ----
(function () {
  const DRAFT_KEY = () => "mmDraft:" + ((typeof BASE !== "undefined" && BASE && BASE.id) || (model && model.id) || "model") + (window.MM_VARID ? ":" + window.MM_VARID : "");   // plānojuma variantam savs melnraksts
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const stripCache = m => {
    const c = clone(m);
    if (c && c.projekts) { delete c.projekts.fasade_tex; delete c.projekts.fasade_texk; }
    return c;
  };
  let draftT = null;
  function saveDraft(m) {
    clearTimeout(draftT);
    draftT = setTimeout(() => {
      try {
        const clean = stripCache(m || model);
        if (typeof BASE !== "undefined" && eq(clean, stripCache(BASE))) { localStorage.removeItem(DRAFT_KEY()); return; }
        localStorage.setItem(DRAFT_KEY(), JSON.stringify({ ts: Date.now(), id: clean.id, model: clean }));
      } catch (_) {}
    }, 250);
  }
  function loadDraft() {
    try {
      const raw = localStorage.getItem(DRAFT_KEY());
      if (!raw) return null;
      const d = JSON.parse(raw);
      if (!d || !d.model || (typeof BASE !== "undefined" && d.model.id !== BASE.id)) return null;
      if (typeof BASE !== "undefined" && eq(stripCache(d.model), stripCache(BASE))) return null;
      return d;
    } catch (_) { return null; }
  }
  function clearDraft() {
    clearTimeout(draftT);
    try { localStorage.removeItem(DRAFT_KEY()); } catch (_) {}
    const b = document.getElementById("mmDraftBar"); if (b) b.remove();
  }
  function restoreDraft() {
    const d = loadDraft(); if (!d) return false;
    sel = null; commit(d.model, "Atjaunota rezerves kopija");
    const b = document.getElementById("mmDraftBar"); if (b) b.remove();
    status("Atjaunota automātiskā rezerves kopija (" + new Date(d.ts).toLocaleTimeString("lv-LV", { hour: "2-digit", minute: "2-digit" }) + ").");
    return true;
  }
  function showDraftBanner() {
    const d = loadDraft(); if (!d || document.getElementById("mmDraftBar")) return;
    const st = document.getElementById("stage"); if (!st) return;
    const bar = document.createElement("div");
    bar.id = "mmDraftBar";
    bar.setAttribute("role", "status");
    bar.style.cssText = "position:absolute;left:14px;bottom:14px;z-index:26;display:flex;align-items:center;gap:8px;padding:7px 11px;border-radius:8px;background:var(--card,#fff);color:var(--ink,#1d1d1d);border:1px solid var(--acc,#c45526);box-shadow:0 4px 18px rgba(0,0,0,.18);font-size:12px";
    const tm = new Date(d.ts).toLocaleTimeString("lv-LV", { hour: "2-digit", minute: "2-digit" });
    const sp = document.createElement("span"); sp.textContent = `Atrasta nesaglabāta rezerves kopija (${tm})`;
    const b1 = document.createElement("button"); b1.type = "button"; b1.className = "pri"; b1.textContent = "Atjaunot"; b1.style.cssText = "padding:3px 9px;font-size:12px"; b1.onclick = () => restoreDraft();
    const b2 = document.createElement("button"); b2.type = "button"; b2.textContent = "Dzēst"; b2.style.cssText = "padding:3px 9px;font-size:12px"; b2.onclick = () => { clearDraft(); status("Rezerves kopija dzēsta."); };
    bar.append(sp, b1, b2);
    st.appendChild(bar);
  }

  // ---- nosaukta Undo/Redo vēsture ----
  const undoLab = [], redoLab = [];
  function labelDiff(a, b) {
    if (!a || !b) return "Labojums";
    if (!eq(a.windows, b.windows) || !eq(a.gableWins, b.gableWins)) return "Logi";
    if (!eq(a.doors, b.doors)) return "Durvis";
    if (!eq(a.furniture, b.furniture)) return "Mēbeles";
    if (!eq(a.rooms, b.rooms) || !eq(a.freeWalls, b.freeWalls) || !eq(a.poly, b.poly) || a.W !== b.W || a.D !== b.D) return "Sienas / telpas";
    if (!eq(a.jumts, b.jumts)) return "Jumts";
    if (!eq((a.projekts || {}).notekas, (b.projekts || {}).notekas) || !eq((a.projekts || {}).notekas_u, (b.projekts || {}).notekas_u)) return "Notekas";
    if (!eq(a.userDims, b.userDims) || !eq(a.innerDims, b.innerDims) || !eq((a.projekts || {}).fdims, (b.projekts || {}).fdims)) return "Mēri";
    if (!eq(a.terraces, b.terraces) || !eq(a.porch, b.porch)) return "Terase";
    if (!eq(a.posts, b.posts)) return "Stabi";
    if (!eq((a.projekts || {}).elektriba, (b.projekts || {}).elektriba)) return "Elektrība";
    if (!eq(a.projekts, b.projekts)) return "Noformējums";
    return "Labojums";
  }
  function pushLabel(prev, next, custom) {
    undoLab.push(custom || labelDiff(prev, next));
    redoLab.length = 0;
  }
  function syncHistoryTitles() {
    const bu = document.getElementById("bUndo"), br = document.getElementById("bRedo");
    if (bu) bu.title = undoLab.length ? `Atsaukt: ${undoLab[undoLab.length - 1]} (${undoLab.length}) · Ctrl+Z` : "Atsaukt · Ctrl+Z";
    if (br) br.title = redoLab.length ? `Atkārtot: ${redoLab[redoLab.length - 1]} (${redoLab.length}) · Ctrl+Y` : "Atkārtot · Ctrl+Y";
  }
  function onUndo() { if (undoLab.length) redoLab.push(undoLab.pop()); syncHistoryTitles(); saveDraft(model); }
  function onRedo() { if (redoLab.length) undoLab.push(redoLab.pop()); syncHistoryTitles(); saveDraft(model); }

  // ---- pirms-eksporta pārbaude (Preflight): modelis + SVG lapas pārklājumi ----
  function run(m, doc) {
    m = m || model;
    doc = doc || (FR[live] && FR[live].contentDocument) || null;
    const errors = [], warnings = [];
    const err = (code, msg) => errors.push({ code, msg, sev: "err" });
    const warn = (code, msg) => warnings.push({ code, msg, sev: "warn" });
    const W = +m.W || 0, D = +m.D || 0;
    const wins = m.windows || [], doors = m.doors || [], rooms = (m.rooms || []).filter(r => !r.void);

    // P1: logu pārklāšanās uz tās pašas sienas
    for (let i = 0; i < wins.length; i++) {
      const a = wins[i], a0 = a.o === "h" ? a.x : a.y, a1 = a0 + a.len, ac = a.o === "h" ? a.y : a.x;
      if (a0 < -20 || a1 > (a.o === "h" ? W : D) + 20) err("P2", `Logs #${i + 1} (${a.side || a.o}) iziet ārpus ēkas gabarīta`);
      for (let j = i + 1; j < wins.length; j++) {
        const b = wins[j];
        if (a.o !== b.o) continue;
        const bc = b.o === "h" ? b.y : b.x;
        if (Math.abs(ac - bc) > 60) continue;
        const b0 = b.o === "h" ? b.x : b.y, b1 = b0 + b.len;
        if (Math.min(a1, b1) - Math.max(a0, b0) > 10) err("P1", `Logs #${i + 1} pārklājas ar logu #${j + 1} (${a.side || a.o})`);
      }
    }
    // P2: durvis ārpus ēkas gabarīta
    doors.forEach((d, i) => {
      const a0 = d.o === "h" ? d.x : d.y, a1 = a0 + (d.w || 0);
      if (a0 < -20 || a1 > (d.o === "h" ? W : D) + 20) err("P2", `Durvis #${i + 1} iziet ārpus ēkas gabarīta`);
    });
    // P3: starpsiena šķērso loga ailu
    const parts = [];
    rooms.forEach(rm => (rm.r || []).forEach(([rx, ry, rw, rh]) => {
      if (rx > 400 && rx < W - 400) parts.push({ o: "v", c: rx, a0: ry, a1: ry + rh });
      if (rx + rw > 400 && rx + rw < W - 400) parts.push({ o: "v", c: rx + rw, a0: ry, a1: ry + rh });
      if (ry > 400 && ry < D - 400) parts.push({ o: "h", c: ry, a0: rx, a1: rx + rw });
      if (ry + rh > 400 && ry + rh < D - 400) parts.push({ o: "h", c: ry + rh, a0: rx, a1: rx + rw });
    }));
    wins.forEach((w, i) => {
      const w0 = w.o === "h" ? w.x : w.y, w1 = w0 + w.len, wc = w.o === "h" ? w.y : w.x;
      const hit = parts.find(p => p.o !== w.o && p.c > w0 + 60 && p.c < w1 - 60 && (Math.abs(p.a0 - wc) < 420 || Math.abs(p.a1 - wc) < 420));
      if (hit) err("P3", `Logs #${i + 1} (${w.side || w.o}, ${Math.round(w0)}–${Math.round(w1)} mm) saduras ar starpsienu pie ${Math.round(hit.c)} mm`);
    });
    // P4: vienslīpu jumta augstumu loģika
    const J = m.jumts || {};
    if (J.forma === "vienslipa" && +J.h_augsta && +J.h_zema && +J.h_augsta <= +J.h_zema) {
      err("P4", `Vienslīpu jumta augstā mala (${J.h_augsta} mm) nav augstāka par zemo (${J.h_zema} mm)`);
    }
    // P5: telpas bez nosaukuma vai platības
    rooms.forEach((rm, i) => {
      const ar = (rm.r || []).reduce((s, q) => s + Math.max(0, q[2]) * Math.max(0, q[3]), 0) / 1e6;
      if (ar < 0.05) err("P5", `Telpai #${i + 1} (${rm.n || "bez nosaukuma"}) platība ir 0 m²`);
      if (!(rm.n || "").trim()) warn("P5", `Telpai #${i + 1} trūkst nosaukuma`);
    });
    // P7: projekta pamatdati
    const P = m.projekts || {};
    const nm = "modela_nosaukums" in P ? P.modela_nosaukums : m.nosaukums;
    if (!(nm || "").trim()) warn("P7", "Nav norādīts modeļa nosaukums rakstlaukumā");

    // P6: SVG lapas pārbaude (pārklātas augstuma atzīmes vai bloki ārpus lapas)
    if (doc) {
      try {
        const svgs = [...doc.querySelectorAll("svg.a3")];
        svgs.forEach((sv, si) => {
          const vb = sv.viewBox && sv.viewBox.baseVal;
          const vw = (vb && vb.width) || 420, vh = (vb && vb.height) || 297;
          const inv = sv.getCTM && sv.getCTM() ? sv.getCTM().inverse() : null;
          if (!inv) return;
          const toSheet = el => {
            try {
              const r = el.getBBox(); if (!r || (!r.width && !r.height)) return null;
              const cm = inv.multiply(el.getCTM());
              const pts = [[r.x, r.y], [r.x + r.width, r.y], [r.x, r.y + r.height], [r.x + r.width, r.y + r.height]].map(([x, y]) => new DOMPoint(x, y).matrixTransform(cm));
              return [Math.min(...pts.map(p => p.x)), Math.min(...pts.map(p => p.y)), Math.max(...pts.map(p => p.x)), Math.max(...pts.map(p => p.y))];
            } catch (_) { return null; }
          };
          // augstuma atzīmju tekstu pārklāšanās fasādēs
          sv.querySelectorAll("g[data-block^='elev-']").forEach(eg => {
            const side = eg.getAttribute("data-block").replace("elev-", "");
            const txts = [...eg.querySelectorAll("g[data-lvl] text")].map(t => ({ t: (t.textContent || "").trim(), b: toSheet(t) })).filter(x => x.t && x.b);
            for (let i = 0; i < txts.length; i++) for (let j = i + 1; j < txts.length; j++) {
              const a = txts[i].b, b = txts[j].b;
              if (Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 1.0 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 0.8) {
                warn("P6", `Fasādē ${side} pārklājas atzīmes „${txts[i].t}” un „${txts[j].t}”`);
              }
            }
          });
          // bloki ārpus A3 rāmja
          sv.querySelectorAll("g[data-block]").forEach(bg => {
            const k = bg.getAttribute("data-block");
            if (k === "titleblock") return;
            let b = toSheet(bg); const out = q => q[0] < -3 || q[1] < -3 || q[2] > vw + 3 || q[3] > vh + 3;
            if (b && out(b)) {   // apgrieztie (clip-path) raksti drīkst sniegties ārpus: skaita tikai redzamo
              const L = [...bg.querySelectorAll("line,path,rect,polygon,polyline,text,circle")].filter(e => !e.closest("clipPath,defs,[clip-path]")).map(toSheet).filter(Boolean);
              b = L.length ? L.reduce((u, q) => [Math.min(u[0], q[0]), Math.min(u[1], q[1]), Math.max(u[2], q[2]), Math.max(u[3], q[3])]) : null;
            }
            if (!b) return;
            if (b[0] < -3 || b[1] < -3 || b[2] > vw + 3 || b[3] > vh + 3) {
              warn("P6", `Lapa ${si + 1}: bloks „${k}” iziet ārpus lapas robežas`);
            }
          });
        });
      } catch (_) {}
    }
    return { errors, warnings };
  }

  function renderPanel(baseOut) {
    const ul = document.getElementById("check"); if (!ul) return;
    const pf = run(model);
    const allErr = (baseOut || []).slice();
    pf.errors.forEach(e => allErr.push(`[${e.code}] ${e.msg}`));
    ul.textContent = "";
    const nEl = document.getElementById("nCheck");
    if (nEl) { nEl.hidden = !allErr.length; nEl.textContent = allErr.length; }
    if (!allErr.length && !pf.warnings.length) {
      const li = document.createElement("li"); li.className = "ok"; li.textContent = "OK, noteikumi un pirms-eksporta pārbaude izieta"; ul.appendChild(li);
    } else {
      allErr.forEach(t => { const li = document.createElement("li"); li.textContent = t; ul.appendChild(li); });
      pf.warnings.forEach(w => { const li = document.createElement("li"); li.style.color = "#8a5a00"; li.textContent = `[Brīdinājums ${w.code}] ${w.msg}`; ul.appendChild(li); });
    }
    // atjaunošanas poga pirms-eksporta pārbaudei
    const trb = ul.parentElement;
    if (trb && !trb.querySelector("#bPreflight")) {
      const btn = document.createElement("button");
      btn.id = "bPreflight"; btn.type = "button"; btn.textContent = "Pārbaudīt pirms eksporta";
      btn.style.cssText = "margin-top:8px;width:100%";
      btn.onclick = () => { const r = run(model); renderPanel(baseOut || []); status(r.errors.length ? `Pārbaude: ${r.errors.length} kļūdas, ${r.warnings.length} brīdinājumi.` : (r.warnings.length ? `Pārbaude: 0 kļūdas, ${r.warnings.length} brīdinājumi.` : "Pirms-eksporta pārbaude: viss kārtībā!")); };
      trb.appendChild(btn);
    }
    return pf;
  }

  setTimeout(() => { showDraftBanner(); syncHistoryTitles(); }, 120);
  function resetHistory() { undoLab.length = 0; redoLab.length = 0; syncHistoryTitles(); }   // pārslēdzot plānojuma variantu
  window.MM_PREFLIGHT = { resetHistory, run, renderPanel, saveDraft, loadDraft, clearDraft, restoreDraft, pushLabel, onUndo, onRedo, syncHistoryTitles, labelDiff };
})();
