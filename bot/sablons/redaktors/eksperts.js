  // ===== [EKS] Eksperta panelis, komandu palete (Ctrl+K), Ctrl+S, konteksta globālie iestatījumi =====
  // Ielikts lapa.html galvenajā IIFE (redaktors.py: /*@@EKSPERTS@@*/), tāpēc redz model, sel, commit, ACTIONS, keyMap, tab, status.
  // Analīzi rēķina bot/eksperts.py (programmas serveris /api/eksperts); testiem un bezsaistei var dot window.MM_EKSPERTS(model, rezims).
  {
    const EKS_CSS = `
#eksPane { display: grid; gap: 10px; }
#eksPane .ekseg { display: grid; grid-template-columns: repeat(3, 1fr); gap: 2px; background: var(--line); border-radius: 9px; padding: 2px; }
#eksPane .ekseg button { display: flex; flex-direction: column; align-items: center; gap: 2px; border: 0; border-radius: 7px; background: transparent; color: var(--muted); padding: 6px 2px 5px; font: 600 11.5px/1.1 var(--f-ui); cursor: pointer; }
#eksPane .ekseg button svg { width: 18px; height: 18px; }
#eksPane .ekseg button[aria-pressed="true"] { background: var(--field); color: #2266d8; box-shadow: 0 1px 2px rgba(0,0,0,.12); }
#eksPane .ekseg button small { font: 500 10.5px/1 var(--f-ui); opacity: .8; }
#eksPane .eksd { font-size: 11.5px; color: var(--muted); margin: 0; }
#eksPane .ekhd { display: flex; align-items: center; gap: 12px; }
#eksPane .ekring { position: relative; width: 64px; height: 64px; flex: none; }
#eksPane .ekring svg { width: 64px; height: 64px; transform: rotate(-90deg); }
#eksPane .ekring b { position: absolute; inset: 0; display: grid; place-items: center; font: 700 20px/1 var(--f-ui); color: var(--ink); }
#eksPane .ekv { display: grid; gap: 2px; font-size: 12px; color: var(--muted); }
#eksPane .ekv strong { font-size: 14px; color: var(--ink); }
#eksPane .ekcat { display: grid; gap: 5px; }
#eksPane .ekcat div { display: grid; grid-template-columns: 1fr 70px 26px; align-items: center; gap: 8px; font-size: 11.5px; color: var(--ink); }
#eksPane .ekcat i { display: block; height: 5px; border-radius: 3px; background: var(--line); overflow: hidden; }
#eksPane .ekcat i > s { display: block; height: 100%; border-radius: 3px; }
#eksPane .ekcat span:last-child { text-align: right; font-variant-numeric: tabular-nums; color: var(--muted); }
#eksPane ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
#eksPane li { display: grid; grid-template-columns: 18px 1fr; gap: 6px; font-size: 12px; line-height: 1.35; color: var(--ink); padding: 5px 6px; border-radius: 6px; }
#eksPane li[data-ri] { cursor: pointer; }
#eksPane li[data-ri]:hover { background: var(--line); }
#eksPane li svg { width: 16px; height: 16px; margin-top: 1px; }
#eksPane li.p svg { color: var(--bad); } #eksPane li.i svg { color: #b7791f; } #eksPane li.l svg { color: var(--ok); }
#eksPane li small { display: block; color: var(--muted); font-size: 10.5px; }
#eksPane details > summary { cursor: pointer; font-size: 12px; color: var(--muted); list-style: none; padding: 2px 6px; }
#eksPane .ekall { display: flex; gap: 6px; flex-wrap: wrap; }
#eksPane .ekall span { font-size: 11px; color: var(--muted); background: var(--field); border: 1px solid var(--line); border-radius: 99px; padding: 2px 8px; }
#eksPane .ekall span.on { color: #2266d8; border-color: #2266d8; }
#eksPane .ekrep { display: flex; align-items: center; justify-content: center; gap: 6px; }
#eksPane .ekrep svg { width: 16px; height: 16px; }
.eksb { background: #2266d8 !important; }
.eksb.mid { background: #b7791f !important; } .eksb.low { background: var(--bad) !important; }
.vc .vek { display: flex; gap: 6px; align-items: baseline; flex-wrap: wrap; font-size: 11.5px; color: var(--muted); margin: 4px 0 0; }
.vc .vek b { color: #fff; background: #2266d8; border-radius: 99px; padding: 1px 7px; font-size: 11px; }
.vc .vek b.mid { background: #b7791f; } .vc .vek b.low { background: var(--bad); }
.vc .vek em { font-style: normal; } .vc .vek em.m { color: var(--bad); }
#cmdk { position: fixed; inset: 0; z-index: 9000; background: rgba(20,24,28,.32); display: flex; justify-content: center; align-items: flex-start; padding-top: 12vh; }
#cmdk .ck { width: min(620px, 92vw); background: var(--paper); color: var(--ink); border: 1px solid var(--line); border-radius: 12px; box-shadow: 0 24px 64px rgba(0,0,0,.28); overflow: hidden; display: flex; flex-direction: column; max-height: 70vh; }
#cmdk .cki { display: flex; align-items: center; gap: 10px; padding: 12px 14px; border-bottom: 1px solid var(--line); }
#cmdk .cki svg { width: 18px; height: 18px; color: var(--muted); flex: none; }
#cmdk input { flex: 1; border: 0; outline: 0; background: transparent; color: var(--ink); font: 500 15px/1.3 var(--f-ui); }
#cmdk kbd, #bCmd kbd { font: 600 10.5px/1 var(--f-ui); color: var(--muted); border: 1px solid var(--line); border-bottom-width: 2px; border-radius: 4px; padding: 2px 5px; background: var(--field); }
#cmdk ul { list-style: none; margin: 0; padding: 6px; overflow: auto; }
#cmdk li { display: grid; grid-template-columns: 22px 1fr auto; align-items: center; gap: 10px; padding: 7px 10px; border-radius: 7px; cursor: pointer; font-size: 13px; }
#cmdk li svg { width: 18px; height: 18px; color: var(--muted); }
#cmdk li small { color: var(--muted); font-size: 11.5px; margin-left: 6px; }
#cmdk li[aria-selected="true"] { background: #2266d8; color: #fff; }
#cmdk li[aria-selected="true"] svg, #cmdk li[aria-selected="true"] small { color: #e6efff; }
#cmdk li[aria-selected="true"] kbd { color: #2266d8; }
#cmdk .ckg { font: 600 10.5px/1 var(--f-cap); letter-spacing: .14em; text-transform: uppercase; color: var(--muted); padding: 10px 10px 4px; cursor: default; display: block; }
#cmdk .ckf { display: flex; gap: 14px; padding: 8px 14px; border-top: 1px solid var(--line); font-size: 11px; color: var(--muted); }
#cmdk .cke { padding: 18px; text-align: center; color: var(--muted); font-size: 13px; }
#bCmd { display: inline-flex; align-items: center; gap: 8px; height: 30px; padding: 0 8px 0 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--field); color: var(--muted); font: 500 12.5px/1 var(--f-ui); cursor: pointer; }
#bCmd svg { width: 15px; height: 15px; }
#bCmd:hover { color: var(--ink); border-color: #2266d8; }
button.capinfo { all: unset; display: inline-grid; place-items: center; width: 16px; height: 16px; margin-left: 5px; border-radius: 50%; color: var(--muted); cursor: help; vertical-align: -2px; font: 600 11px/1 var(--f-ui); text-transform: none; letter-spacing: 0; flex: none; }
button.capinfo::before { content: "i"; display: grid; place-items: center; width: 14px; height: 14px; border: 1.2px solid currentColor; border-radius: 50%; font-size: 9.5px; font-style: normal; }
button.capinfo:hover, .shownotes > .cap > button.capinfo, .shownotes > summary button.capinfo, .pcap.shownotes > button.capinfo { color: #2266d8; }
p.ngrp { display: none !important; }
.group.shownotes p.ngrp, details.shownotes > .v3in > p.ngrp, details.shownotes > .spec > p.ngrp, details.shownotes > .trb > p.ngrp, .pop.shownotes p.ngrp { display: block !important; color: var(--muted); font-size: 11.5px; }
#ctxPin { scroll-margin-top: 72px; margin: 0 0 12px; border-radius: 10px; box-shadow: 0 0 0 1.5px #2266d8; padding: 6px 8px 2px; }
#ctxPin .ctxhd { display: flex; align-items: center; justify-content: space-between; margin: 0 0 4px; }
#ctxPin .ctxx { border: 0; background: none; color: var(--muted); cursor: pointer; font-size: 14px; padding: 2px 6px; border-radius: 5px; } #ctxPin .ctxx:hover { background: var(--hover); color: var(--ink); }
#ctxPin .group.ctxhl { box-shadow: none; background: none; padding-left: 0 !important; }
#mats .group.ctxhl, #lapaSets .group.ctxhl { box-shadow: inset 3px 0 0 #2266d8; background: color-mix(in srgb, #2266d8 6%, transparent); border-radius: 8px; padding-left: 10px !important; padding-right: 6px !important; }
#tray p.ncmp { cursor: default; }
#tray button.nmore { border: 0; background: none; padding: 0 2px; margin: 0; color: #2266d8; font-size: 12px; line-height: 1; cursor: pointer; min-height: 0; height: auto; width: auto; }
#panel p.empty { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }
#panel p.empty b { color: var(--ink); font-weight: 600; }
#panel p.empty .ekk { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; }
#panel p.empty kbd { font: 600 10.5px/1 var(--f-ui); color: var(--muted); border: 1px solid var(--line); border-bottom-width: 2px; border-radius: 4px; padding: 2px 5px; background: var(--field); margin-left: 6px; }
.ctxchip { display: inline-block; margin-left: 6px; font: 600 10px/1 var(--f-ui); letter-spacing: .02em; text-transform: none; color: #2266d8; background: color-mix(in srgb, #2266d8 12%, transparent); border-radius: 99px; padding: 3px 7px; vertical-align: 1px; }
@media (prefers-reduced-motion: no-preference) { #cmdk .ck { animation: ckIn .12s ease-out; } @keyframes ckIn { from { transform: translateY(-6px); opacity: 0; } } }
`;
    { const st = document.createElement("style"); st.textContent = EKS_CSS; document.head.appendChild(st); }
    Object.assign(IC, {
      ekT: '<path d="M4 8h16M4 16h16"/><path d="m9 4-3 4 3 4M15 12l3 4-3 4"/>',          // taupība: saspiests
      ekS: '<path d="M12 4v16M6 20h12"/><path d="M4 9h16"/><path d="m4 9-2 5h4zM20 9l-2 5h4z"/>',   // standarts: svari
      ekK: '<path d="M4 18v-5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v5"/><path d="M6 11V8a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v3M3 18h18M5 18v2M19 18v2"/>',   // komforts: dīvāns
      ekP: '<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6M15 9l-6 6"/>',
      ekI: '<path d="M12 3 2.5 20h19z"/><path d="M12 10v4M12 17v.5"/>',
      ekL: '<circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.8 2.8L16.5 9.5"/>',
      ekA: '<path d="M4 20h16"/><rect x="5" y="11" width="3" height="7"/><rect x="10.5" y="7" width="3" height="11"/><rect x="16" y="4" width="3" height="14"/>',
      cmd: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.4-4.4"/>',
      cmdGo: '<path d="M5 12h14M13 6l6 6-6 6"/>',
      cmdSet: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
    });
    const REZ = [["taupiba", "Taupība", "ekT", "katrs m²"], ["standarts", "Standarts", "ekS", "MM Homes"], ["komforts", "Komforts", "ekK", "plašums"]];
    const REZ_D = { taupiba: "Moduļu mājām: minimāli gaiteņi, telpas normu apakšā, mitrās telpas vienā blokā.", standarts: "MM Homes līdzsvars starp platību, gaismu un ērtībām.", komforts: "Plašas, gaišas telpas, nakts zona atsevišķi, gulta pieejama no abām pusēm." };
    const rzOf = () => { const r = (model.projekts || {}).plan_rezims; return REZ.some(x => x[0] === r) ? r : "standarts"; };
    const tone = p => p >= 80 ? "" : p >= 65 ? "mid" : "low";
    const col = p => p >= 80 ? "#2266d8" : p >= 65 ? "#b7791f" : "var(--bad)";

    // ---- labā paneļa sadaļa "Eksperts" ----
    const det = document.createElement("details"); det.className = "tr"; det.dataset.pane = "eksperts";
    det.innerHTML = '<summary><span>Eksperts · plānojuma vērtējums</span><span class="badge eksb" id="eksBadge" hidden></span></summary><div class="trb"><div id="eksPane"></div></div>';
    { const tr = $("tray"), ck = tr && tr.querySelector('details.tr[data-pane="check"]'); if (tr) tr.insertBefore(det, ck || null); }
    try { det.open = localStorage.getItem("mmEksOpen") === "1"; } catch (_) {}
    det.addEventListener("toggle", () => { try { localStorage.setItem("mmEksOpen", det.open ? "1" : ""); } catch (_) {} if (det.open) eksTick(true); });
    let EK = null, ekSig = "", ekBusy = false, ekErr = "";
    const sigOf = m => JSON.stringify([m.W, m.D, m.poly, m.rooms, m.doors, m.windows, m.furniture, m.openings, m.wallCuts, (m.projekts || {}).plan_rezims, (m.projekts || {}).orientacija]);
    async function eksFetch(m, rz) {
      if (typeof window.MM_EKSPERTS === "function") return await window.MM_EKSPERTS(m, rz);
      if (!/^https?:$/.test(location.protocol)) throw new Error("bezsaiste");
      const r = await fetch("/api/eksperts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ model: m, rezims: rz }) });
      if (!r.ok) throw new Error(await r.text());
      return await r.json();
    }
    async function eksTick(force) {
      const s = sigOf(model); if (!force && s === ekSig) return; if (ekBusy) return;
      ekBusy = true; ekSig = s;
      try { EK = await eksFetch(clone(model), rzOf()); ekErr = ""; }
      catch (e) { EK = null; ekErr = String(e && e.message || e); }
      ekBusy = false; eksDraw();
      if (sigOf(model) !== ekSig) setTimeout(() => eksTick(), 50);
    }
    setInterval(() => { try { eksTick(); } catch (_) {} }, 1200);
    function eksSetRz(rz) {
      if (rz === rzOf()) return;
      const n = clone(model); n.projekts = n.projekts || {};
      if (rz === "standarts") delete n.projekts.plan_rezims; else n.projekts.plan_rezims = rz;
      commit(n, "Plānošanas režīms: " + (REZ.find(x => x[0] === rz) || [])[1]);
      status("Režīms: " + (REZ.find(x => x[0] === rz) || [])[1] + ". „Mainīt plānojumu” un vērtējums seko šim režīmam.");
    }
    function eksDraw() {
      const P = $("eksPane"); if (!P) return; P.textContent = "";
      const rz = rzOf(), bd = $("eksBadge");
      const seg = document.createElement("div"); seg.className = "ekseg"; seg.setAttribute("role", "radiogroup"); seg.setAttribute("aria-label", "Plānošanas režīms"); seg.title = REZ_D[rz];
      REZ.forEach(([id, nm, ic, sm]) => { const b = document.createElement("button"); b.type = "button"; b.setAttribute("role", "radio"); b.setAttribute("aria-pressed", String(id === rz)); b.setAttribute("aria-checked", String(id === rz)); b.dataset.rz = id; b.title = REZ_D[id];
        b.innerHTML = icon(ic) + "<span>" + nm + "</span><small>" + sm + "</small>"; b.onclick = () => eksSetRz(id); seg.appendChild(b); });
      P.appendChild(seg);
      if (!EK) {
        bd.hidden = true;
        const n = document.createElement("p"); n.className = "eksd";
        n.textContent = ekErr === "bezsaiste" ? "Vērtējums strādā programmā „SBE projekti” (atver projektu no arhīva)." : ekErr ? "Vērtējumu neizdevās iegūt: " + ekErr.slice(0, 160) : "Vērtē…";
        P.appendChild(n); return;
      }
      bd.hidden = false; bd.textContent = EK.punkti; bd.className = "badge eksb " + tone(EK.punkti); bd.title = EK.kopsavilkums;
      const hd = document.createElement("div"); hd.className = "ekhd";
      const R = 27, C = 2 * Math.PI * R, f = Math.max(0, Math.min(100, EK.punkti)) / 100;
      hd.innerHTML = `<div class="ekring" role="img" aria-label="${EK.punkti} no 100"><svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="${R}" fill="none" stroke="var(--line)" stroke-width="6"/><circle cx="32" cy="32" r="${R}" fill="none" stroke="${col(EK.punkti)}" stroke-width="6" stroke-linecap="round" stroke-dasharray="${(C * f).toFixed(1)} ${C.toFixed(1)}"/></svg><b>${EK.punkti}</b></div>`;
      const v = document.createElement("div"); v.className = "ekv";
      const np = EK.atradumi.filter(x => x.lim === "problema").length, ni = EK.atradumi.filter(x => x.lim === "ieteikums").length;
      v.innerHTML = `<strong>${EK.vertejums[0].toUpperCase() + EK.vertejums.slice(1)}</strong><span>${np ? np + " problēm" + (np === 1 ? "a" : "as") : "Bez problēmām"} · ${ni} ieteikum${ni === 1 ? "s" : "i"}</span>`;
      if (EK.metrika) { const s = document.createElement("span"); s.textContent = `${EK.metrika.telpas_m2} m² telpas · gaiteņi ${Math.round(EK.metrika.gaiteni_dala * 100)}%`; v.appendChild(s); }
      hd.appendChild(v); P.appendChild(hd);
      if (EK.visi) { const a = document.createElement("div"); a.className = "ekall"; REZ.forEach(([id, nm]) => { if (EK.visi[id] == null) return; const s = document.createElement("span"); s.className = id === rz ? "on" : ""; s.textContent = nm + " " + EK.visi[id]; s.title = "Šis pats plāns režīmā " + nm; a.appendChild(s); }); P.appendChild(a); }
      const cat = document.createElement("div"); cat.className = "ekcat";
      (EK.kategorijas || []).forEach(k => { const r = document.createElement("div"); r.innerHTML = `<span>${k.n}</span><i><s style="width:${k.punkti}%;background:${col(k.punkti)}"></s></i><span>${k.punkti}</span>`; r.title = k.problemas + " problēmas, " + k.ieteikumi + " ieteikumi"; cat.appendChild(r); });
      P.appendChild(cat);
      const li = x => { const e = document.createElement("li"); e.className = x.lim === "problema" ? "p" : x.lim === "ieteikums" ? "i" : "l";
        e.innerHTML = icon(x.lim === "problema" ? "ekP" : x.lim === "ieteikums" ? "ekI" : "ekL"); const t = document.createElement("span"); t.textContent = x.teksts; const sm = document.createElement("small"); sm.textContent = x.avots; t.appendChild(sm); e.appendChild(t);
        if (x.ri != null) { e.dataset.ri = x.ri; e.title = "Atlasīt telpu rasējumā"; e.onclick = () => { try { window.MMAPI.select({ k: "stamp", i: +x.ri }); status(x.teksts); } catch (_) {} }; }
        return e; };
      const bad = EK.atradumi.filter(x => x.lim !== "labi"), good = EK.atradumi.filter(x => x.lim === "labi");
      if (bad.length) { const u = document.createElement("ul"); bad.forEach(x => u.appendChild(li(x))); P.appendChild(u); }
      if (good.length) { const g = document.createElement("details"); const s = document.createElement("summary"); s.textContent = "Labi (" + good.length + ")"; const u = document.createElement("ul"); good.forEach(x => u.appendChild(li(x))); g.append(s, u); P.appendChild(g); }
      if (!$("bRepl").hidden) { const b = document.createElement("button"); b.type = "button"; b.className = "ekrep"; b.innerHTML = icon("ekA") + "<span>Meklēt labāku plānojumu (" + (REZ.find(x => x[0] === rz) || [])[1] + ")</span>"; b.title = "Plānotājs šajā režīmā; alternatīvas pa labi, sakārtotas pēc eksperta vērtējuma"; b.onclick = () => $("bRepl").onclick(); P.appendChild(b); }
    }
    eksDraw();
    window.MMEKS = { refresh: () => eksTick(true), data: () => EK, setMode: eksSetRz, mode: rzOf };

    // ---- konteksta globālie iestatījumi: atlasot elementu, labajā panelī atveras visai mājai kopīgie iestatījumi (logs → Visi logi) ----
    const CTX = { win: ["fasade", "Visi logi", "visiem logiem"], gw: ["fasade", "Visi logi", "visiem logiem"], door: ["fasade", "Visi logi", "visām ailām"],
      wall: ["konstr", "Konstrukcijas (pīrāgi)", "visām sienām"], fsien: ["fasade", "Fasāde", "visai fasādei"], fboard: ["fasade", "Fasāde", "visai fasādei"],
      decor: ["fasade", "Fasāde", "visai fasādei"], post: ["fasade", "Materiāli", "visiem stabiem"], ter: ["fasade", "Materiāli", "visām terasēm"],
      roof: ["jumts", "Jumts", "visam jumtam"], stamp: [null, "Zonu zīmogi", "visām telpām"], room: [null, "Zonu zīmogi", "visām telpām"] };
    const WINX = ["Logu aplodas", "Palodzes", "Palodzes profils (montāžas mezgls)", "Palodzes profila augstums, mm", "Ailu odere (iekšpuse)"];
    ["win", "gw", "door"].forEach(k => { CTX[k][3] = WINX; });
    let ctxOn = true; try { ctxOn = localStorage.getItem("mmCtxFollow") !== "0"; } catch (_) {}
    let ctxPrev = "";
    // logs/siena u.c.: globālā grupa tiek piesprausta Mājas paneļa augšā (bez sadaļu pārslēgšanas un ritināšanas); atlasi noņemot, atgriežas vietā
    let pin = null;   // { g, ph }
    function ctxUnpin() {
      const box = $("ctxPin"); if (!pin) { if (box) box.remove(); return; } const { g, ph } = pin; pin = null;
      if (ph.isConnected) { ph.replaceWith(g); const cur = $("mats") && $("mats").querySelector('.mseg [aria-selected="true"]'); if (cur) cur.click(); }
      if (box) box.remove();
    }
    function ctxGo(k, force, jump = true) {
      const c = CTX[k]; document.querySelectorAll(".ctxhl").forEach(e => e.classList.remove("ctxhl")); document.querySelectorAll(".ctxchip").forEach(e => e.remove());
      if (!c) { ctxUnpin(); return false; }
      const host = c[0] ? $("mats") : $("lapaSets"); if (!host) return false;
      const capT = e => { const cp = e.querySelector(":scope > .cap"); if (!cp) return ""; const t = [...cp.childNodes].filter(n => !(n.classList && n.classList.contains("ctxchip"))).map(n => n.textContent).join(""); return t.trim(); };
      if (pin && (!pin.g.isConnected || capT(pin.g) !== c[1])) ctxUnpin();   // panel() pārbūvē #mats: vecā piespraude vairs nav
      const g = pin ? pin.g : [...host.querySelectorAll(".group")].find(e => capT(e) === c[1]); if (!g) return false;
      const add = document.querySelector('details.tr[data-pane="add"]'); if (add && add.open && !force && jump) add.open = false;   // mēbeļu bibliotēka netraucē
      if (c[0]) {
        if (jump) tab("house");
        if (!pin) {
          const ph = document.createComment("ctx"); g.replaceWith(ph); pin = { g, ph };
          const box = document.createElement("div"); box.id = "ctxPin";
          const hd = document.createElement("div"); hd.className = "ctxhd"; hd.innerHTML = '<span class="ctxchip">Globāli: ' + c[2] + '</span>';
          const x = document.createElement("button"); x.type = "button"; x.className = "ctxx"; x.title = "Rādīt sadaļā"; x.textContent = "↧"; x.onclick = () => { const sec = c[0]; ctxUnpin(); const nb = host.querySelector(`.mseg [data-sec="${sec}"]`); if (nb) nb.click(); setTimeout(() => { try { g.scrollIntoView({ block: "start" }); } catch (_) {} }, 30); };
          hd.appendChild(x); box.append(hd, g);
          const gr = g.querySelector(":scope > .grid");
          if (gr && c[3]) c[3].forEach(n => { const f = host.querySelector(`[data-lab="${n}"]`), l = f && f.closest("label"); if (l && !g.contains(l)) gr.appendChild(l); }); const nav = host.querySelector(":scope > .mseg"); if (nav) nav.after(box); else host.prepend(box);
        }
        g.hidden = false; g.classList.remove("gcl"); g.classList.add("ctxhl");
        const gc = g.querySelector(":scope > .cap"); if (gc) gc.setAttribute("aria-expanded", "true");
        const pane = document.querySelector('details.tr[data-pane="house"]'); if (pane && !pane.open) pane.open = true;
        if (jump) { try { $("ctxPin").scrollIntoView({ block: "start" }); } catch (_) {} }
      } else {
        ctxUnpin(); tab("sheet");
        g.classList.remove("gcl"); g.classList.add("ctxhl"); const cap = g.querySelector(":scope > .cap"); if (cap) { cap.setAttribute("aria-expanded", "true"); const ch = document.createElement("span"); ch.className = "ctxchip"; ch.textContent = "Globāli: " + c[2]; cap.appendChild(ch); }
        try { g.scrollIntoView({ block: "start", behavior: "smooth" }); } catch (_) { try { g.scrollIntoView(); } catch (__) {} }
      }
      return true;
    }
    const panelBase = panel;
    panel = function () {   // eslint-disable-line no-func-assign
      panelBase();
      const k = sel ? sel.k : "";
      const jump = k !== ctxPrev; ctxPrev = k;
      if (ctxOn && k === "sec") { ctxUnpin(); if (jump) { tab("sec"); const sd = document.querySelector('details.tr[data-pane="sec"]'); if (sd) sd.open = true; } return; }
      if (ctxOn && k && CTX[k]) { if (jump || CTX[k][0]) { try { ctxGo(k, false, jump); } catch (e) { console.warn("ctx", e); } } }
      else { document.querySelectorAll(".ctxchip").forEach(e => e.remove()); ctxUnpin(); }
    };

    // ---- paskaidrojumi paneļos → tikai ⓘ virsrakstā (teksts uznirst; brīdinājumi un tukšie stāvokļi paliek) ----
    const isWarn = p => /warn|err|bad|alert/i.test(p.className) || !!p.style.background || !!p.style.backgroundColor;
    const isStatusNote = p => p.id === "furnEmpty" || p.id === "expNo" || p.id === "v3expMsg" || p.id === "v3kMsg" || p.id === "v3rMsg" || (p.parentElement && p.parentElement.id === "notesPane" && p.parentElement.children.length === 1);
    const findCapHost = p => {
      const df = p.closest("details.fold");
      if (df) { const fn = df.querySelector(":scope > summary > .fn") || df.querySelector(":scope > summary"); if (fn) return [df, fn]; }
      const vs = p.closest("details.v3sec");
      if (vs) { const sm = vs.querySelector(":scope > summary"); if (sm) return [vs, sm]; }
      const g = p.closest(".group");
      if (g) { const cp = g.querySelector(":scope > .cap"); if (cp) return [g, cp]; }
      const pop = p.closest(".pop");
      if (pop) {
        let prev = p.previousElementSibling;
        while (prev && !prev.matches("p.pcap")) prev = prev.previousElementSibling;
        const pc = prev || pop.querySelector("p.pcap");
        if (pc) return [pop, pc];
      }
      const tr = p.closest("details.tr");
      if (tr) { const sm = tr.querySelector(":scope > summary > span:first-child") || tr.querySelector(":scope > summary"); if (sm) return [tr, sm]; }
      return null;
    };
    const capInfo = p => {
      if (isWarn(p) || isStatusNote(p)) return false;
      const found = findCapHost(p); if (!found) return false;
      const [box, cap] = found;
      const full = p.textContent.replace(/\s+/g, " ").trim(); if (!full) return false;
      let b = cap.querySelector(":scope > button.capinfo");
      if (!b) { b = document.createElement("button"); b.type = "button"; b.className = "capinfo"; b.setAttribute("aria-label", "Paskaidrojums"); b.onclick = e => { e.preventDefault(); e.stopPropagation(); box.classList.toggle("shownotes"); }; cap.appendChild(b); b.dataset.t = ""; }
      if (!(b.dataset.t || "").includes(full)) { b.dataset.t = (b.dataset.t ? b.dataset.t + "\n" : "") + full; b.title = b.dataset.t; }
      p.classList.add("ngrp"); return true;
    };
    const cmpNote = p => {
      if (p.dataset.cmp || isStatusNote(p)) return; p.dataset.cmp = "1";
      if ([...p.children].some(c => !/^(B|I|EM|STRONG|KBD|SPAN|BR|A)$/.test(c.tagName))) return;
      if (p.closest("#tray, #v3side, .pop") && capInfo(p)) return;
      const full = p.textContent.replace(/\s+/g, " ").trim(); if (full.length < 80) return;
      const m = full.match(/^(.{20,110}?[.:;])\s/); const short = m ? m[1] : full.slice(0, 90).replace(/\s\S*$/, "") + "…";
      const html = p.innerHTML; p.textContent = short + " "; p.title = full; p.classList.add("ncmp");
      const b = document.createElement("button"); b.type = "button"; b.className = "nmore"; b.textContent = "ⓘ"; b.setAttribute("aria-label", "Rādīt visu paskaidrojumu"); b.setAttribute("aria-expanded", "false");
      b.onclick = e => { e.stopPropagation(); p.innerHTML = html; p.classList.remove("ncmp"); p.removeAttribute("title"); };
      p.appendChild(b);
    };
    window.MMNOTE = cmpNote;
    const scanNotes = root => root.querySelectorAll("p.note, p.pnote, p.hint, .group > p.cap + p, .trb > p:not(.cap):not(.eksd)").forEach(cmpNote);
    { let q = 0; const tr = $("tray"); if (tr) { scanNotes(tr); new MutationObserver(() => { if (q) return; q = requestAnimationFrame(() => { q = 0; scanNotes(tr); }); }).observe(tr, { childList: true, subtree: true }); } }

    // ---- komandu palete ----
    const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    let RECENT = []; try { RECENT = JSON.parse(localStorage.getItem("mmCmdRecent") || "[]") || []; } catch (_) {}
    const vis = el => el && !el.hidden && !el.disabled && el.offsetParent !== null;
    function cmdItems() {
      const out = [], add = (g, id, n, run, o = {}) => out.push(Object.assign({ g, id, n, run }, o));
      const deadOi = new Set(GRP.map(g => g.m[0]));
      ACTIONS.forEach(a => {
        const oi = a.oi != null ? a.oi : /^t\d$/.test(a.id) ? +a.id.slice(1) : -1;
        if (!a.grp && oi >= 0 && deadOi.has(oi)) return;
        add("Rīki", "a:" + a.id, a.n, () => a.run(), { ic: a.ic, k: keyMap[a.id] ? keyLbl(keyMap[a.id]) : "" });
      });
      [["bSave", "Saglabāt", "Ctrl+S"], ["bUndo", "Atsaukt", "Ctrl+Z"], ["bRedo", "Atkārtot", "Ctrl+Y"], ["bFit", "Ietilpināt lapu ekrānā", ""], ["bRepl", "Mainīt plānojumu (plānotāja alternatīvas)", ""], ["bRib", "Noformējums (lapas lente)", ""],
        ["bTbMode", "Skices režīms", ""], ["bArMode", "AR režīms (visas lapas)", ""], ["bTopRaz", "Ražošanas režīms (karkass un tāme)", ""], ["bTop3d", "3D skats", ""], ["bTopCen", "Cenas", ""], ["bTopExp", "Eksportēt (PDF, SVG, DXF, SketchUp…)", ""], ["bTray", "Paslēpt / parādīt labo paneli", ""]]
        .forEach(([id, n, k]) => { const b = $(id); if (b && !b.hidden && !b.disabled) add("Darbības", "b:" + id, n, () => b.click(), { ic: "cmdGo", k }); });
      [["bTopCen", "Cenas un cenu profili (tāmei)"], ["bAcClaude", "Nodot Claude: ArchiCAD skripts"], ["bTheme", "Krāsu režīms: gaišs / tumšs / auto"], ["bPdf", "Lejupielādēt PDF"], ["bSkp", "Lejupielādēt SketchUp"], ["bDxf", "Lejupielādēt DXF"], ["bRazos", "Ražošanas pakete"]]
        .forEach(([id, n]) => { const b = $(id); if (b && !out.some(x => x.id === "b:" + id)) add("Darbības", "b:" + id, n, () => b.click(), { ic: "cmdGo" }); });   // paslēptās vai dziļās pogas
      [["eksperts", "Eksperts · plānojuma vērtējums"], ["check", "Pārbaude (MM noteikumi)"], ["add", "Mēbeles un kāpnes"], ["sheet", "Lapa un eksports"], ["notes", "Piezīmes lapā"], ["sec", "Griezumi"], ["help", "Palīdzība un taustiņi"]]
        .forEach(([p, n]) => { if (document.querySelector(`details.tr[data-pane="${p}"]`)) add("Panelis", "p:" + p, n, () => { tab(p); if (p === "eksperts") eksTick(true); }, { ic: "cmdSet" }); });
      const secN = { izmeri: "Izmēri", jumts: "Jumts", fasade: "Fasāde", konstr: "Konstrukcijas" };
      document.querySelectorAll("#mats .group").forEach(g => { const cap = ((g.querySelector(":scope > .cap") || {}).firstChild || {}).textContent; if (!cap) return;
        const sec = (MAJA_SEC.find(x => x[2].includes(cap.trim())) || [])[0];
        add("Māja · globālie iestatījumi", "m:" + cap, (secN[sec] && !cap.trim().startsWith(secN[sec]) ? secN[sec] + " › " : "") + cap.trim(), () => { tab("house"); const nb = $("mats").querySelector(`.mseg [data-sec="${sec}"]`); if (nb) nb.click(); g.classList.remove("gcl"); setTimeout(() => { g.classList.add("ctxhl"); try { g.scrollIntoView({ block: "start" }); } catch (_) {} setTimeout(() => g.classList.remove("ctxhl"), 2500); }, 30); }, { ic: "cmdSet" }); });
      document.querySelectorAll("#lapaSets .group").forEach(g => { const cap = ((g.querySelector(":scope > .cap") || {}).firstChild || {}).textContent; if (cap) add("Lapa", "l:" + cap, "Lapa › " + cap.trim(), () => { tab("sheet"); g.classList.remove("gcl"); try { g.scrollIntoView({ block: "start" }); } catch (_) {} }, { ic: "cmdSet" }); });
      REZ.forEach(([id, nm, ic]) => add("Eksperts", "r:" + id, "Plānošanas režīms: " + nm, () => { eksSetRz(id); tab("eksperts"); eksTick(true); }, { ic, sub: REZ_D[id] }));
      add("Iestatījumi", "s:ctx", (ctxOn ? "Izslēgt" : "Ieslēgt") + ": atlasot elementu, rādīt tā globālos iestatījumus", () => { ctxOn = !ctxOn; try { localStorage.setItem("mmCtxFollow", ctxOn ? "1" : "0"); } catch (_) {} status("Globālo iestatījumu sekošana atlasei " + (ctxOn ? "ieslēgta." : "izslēgta.")); }, { ic: "cmdSet" });
      add("Iestatījumi", "s:keys", "Pielāgot īsceļus (taustiņus)", () => { tab("help"); }, { ic: "cmdSet" });
      document.querySelectorAll("#libFurn button").forEach(b => { const t = (b.title || b.textContent || "").split("·")[0].trim(); if (t) add("Ievietot", "f:" + t, "Ievietot: " + t, () => { tab("add"); b.click(); }, { ic: "cmdGo" }); });
      return out;
    }
    function score(it, q) {
      if (!q.length) return 1;
      const h = norm(it.n + " " + it.g + " " + (it.sub || "")), n = norm(it.n);
      let s = 0; for (const w0 of q) { let w = w0; if (h.indexOf(w) < 0) { w = w0.length >= 4 ? w0.slice(0, -1) : w0; if (h.indexOf(w) < 0) return 0; }   // galotne: "logi" atrod "Logs", "Logu"
        s += (n.startsWith(w) ? 6 : n.includes(" " + w) ? 3 : 1); }
      return s;
    }
    let ck = null;
    function cmdOpen(q0) {
      if (ck) { ck.inp.focus(); return; }
      const ov = document.createElement("div"); ov.id = "cmdk"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", "Komandu meklēšana");
      ov.innerHTML = `<div class="ck"><div class="cki">${icon("cmd")}<input type="text" autocomplete="off" spellcheck="false" placeholder="Meklē rīku, iestatījumu vai darbību…" aria-label="Meklēt komandu" role="combobox" aria-expanded="true" aria-controls="cmdkL"><kbd>Esc</kbd></div><ul id="cmdkL" role="listbox"></ul><div class="ckf"><span><kbd>↑</kbd> <kbd>↓</kbd> izvēle</span><span><kbd>Enter</kbd> izpildīt</span><span><kbd>Ctrl</kbd> <kbd>K</kbd> atvērt</span></div></div>`;
      document.body.appendChild(ov);
      const inp = ov.querySelector("input"), ul = ov.querySelector("ul"), items = cmdItems();
      ck = { ov, inp, ul, items, list: [], i: 0 };
      const draw = () => {
        const q = norm(inp.value).split(/\s+/).filter(Boolean);
        let L = items.map(it => [score(it, q), it]).filter(x => x[0] > 0);
        if (!q.length) { const rec = RECENT.map(id => items.find(it => it.id === id)).filter(Boolean).map(it => Object.assign({}, it, { g: "Nesen lietotie" })); L = rec.map(it => [9, it]).concat(L.filter(x => x[1].g === "Rīki" || x[1].g === "Darbības" || x[1].g === "Eksperts")); }
        else L.sort((a, b) => b[0] - a[0]);
        ck.list = L.slice(0, 60).map(x => x[1]); if (ck.i >= ck.list.length) ck.i = 0;
        ul.textContent = "";
        if (!ck.list.length) { const e = document.createElement("li"); e.className = "cke"; e.textContent = "Nekas nav atrasts"; ul.appendChild(e); return; }
        let lastG = "";
        ck.list.forEach((it, j) => {
          if (!q.length && it.g !== lastG) { const h = document.createElement("li"); h.className = "ckg"; h.textContent = it.g; h.setAttribute("role", "presentation"); ul.appendChild(h); lastG = it.g; }
          const e = document.createElement("li"); e.setAttribute("role", "option"); e.id = "cmdk" + j; e.setAttribute("aria-selected", String(j === ck.i));
          e.innerHTML = icon(it.ic || "cmdGo"); const t = document.createElement("span"); t.textContent = it.n; if (q.length) { const sm = document.createElement("small"); sm.textContent = it.g; t.appendChild(sm); } e.appendChild(t);
          const kb = document.createElement("span"); if (it.k) { kb.innerHTML = "<kbd></kbd>"; kb.firstChild.textContent = it.k; } e.appendChild(kb);
          if (it.sub) e.title = it.sub;
          e.onmousemove = () => { if (ck.i !== j) { ck.i = j; mark(); } }; e.onclick = () => go(j); ul.appendChild(e);
        });
        mark();
      };
      const mark = () => { ul.querySelectorAll('[role="option"]').forEach((e, j) => e.setAttribute("aria-selected", String(j === ck.i))); const cur = ul.querySelector(`#cmdk${ck.i}`); if (cur) { inp.setAttribute("aria-activedescendant", cur.id); try { cur.scrollIntoView({ block: "nearest" }); } catch (_) {} } };
      const go = j => { const it = ck.list[j]; if (!it) return; cmdClose(); RECENT = [it.id].concat(RECENT.filter(x => x !== it.id)).slice(0, 6); try { localStorage.setItem("mmCmdRecent", JSON.stringify(RECENT)); } catch (_) {} setTimeout(() => { try { it.run(); } catch (e) { console.error("komanda", e); status("Komanda neizdevās: " + (e.message || e)); } }, 0); };
      inp.addEventListener("input", () => { ck.i = 0; draw(); });
      inp.addEventListener("keydown", e => {
        e.stopPropagation();
        if (e.key === "ArrowDown") { e.preventDefault(); ck.i = Math.min(ck.list.length - 1, ck.i + 1); mark(); }
        else if (e.key === "ArrowUp") { e.preventDefault(); ck.i = Math.max(0, ck.i - 1); mark(); }
        else if (e.key === "Enter") { e.preventDefault(); go(ck.i); }
        else if (e.key === "Escape") { e.preventDefault(); cmdClose(); }
        else if ((e.ctrlKey || e.metaKey) && /^k$/i.test(e.key)) { e.preventDefault(); cmdClose(); }
      });
      ov.addEventListener("mousedown", e => { if (e.target === ov) cmdClose(); });
      if (q0) inp.value = q0;
      draw(); inp.focus();
    }
    function cmdClose() { if (!ck) return; ck.ov.remove(); ck = null; }
    function doSave() { const b = $("bSave"); if (b && !b.disabled && !b.hidden) b.click(); }
    addEventListener("keydown", e => {
      if (keyCap) return;
      if ((e.ctrlKey || e.metaKey) && !e.altKey && /^k$/i.test(e.key)) { e.preventDefault(); e.stopPropagation(); ck ? cmdClose() : cmdOpen(); return; }
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && /^s$/i.test(e.key)) { e.preventDefault(); e.stopPropagation(); doSave(); return; }
      if (e.key === "?" && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target.closest && e.target.closest("input,select,textarea,[contenteditable]"))) { e.preventDefault(); e.stopPropagation(); cmdOpen(); }
    }, true);
    addEventListener("message", ev => { const d = ev.data; if (!d || typeof d !== "object") return;
      if (d.t === "cmd" && d.c === "palette") ck ? cmdClose() : cmdOpen();
      else if (d.t === "cmd" && d.c === "save") doSave();
      else if (d.t === "key" && d.k === "combo" && d.c === "shift+?") cmdOpen(); });
    { const ub = $("bUndo"); if (ub && !$("bCmd")) { const b = document.createElement("button"); b.id = "bCmd"; b.type = "button"; b.title = "Meklēt rīku, iestatījumu vai darbību (Ctrl+K)"; b.setAttribute("aria-label", "Meklēt komandu"); b.innerHTML = icon("cmd") + "<span>Meklēt</span><kbd>Ctrl K</kbd>"; b.onclick = () => cmdOpen(); ub.parentNode.insertBefore(b, ub); } }
    window.MMCMD = { open: cmdOpen, close: cmdClose, items: () => cmdItems().map(x => ({ g: x.g, id: x.id, n: x.n, k: x.k || "" })), ctx: k => ctxGo(k, true) };
  }
