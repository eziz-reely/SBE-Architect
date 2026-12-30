  // ===== [UI4] Saskarnes kārtība: viena rinda augšā, labais panelis cilnēs, 3D panelis sadaļās, eksports flīzēs =====
  // Ielikts lapa.html galvenajā IIFE (redaktors.py: /*@@SASKARNE@@*/) aiz eksperts.js. Esošo elementu id un notikumi paliek tie paši,
  // mainās tikai izvietojums un teksti (garie paskaidrojumi → uznirstošs teksts). Nekas netiek dzēsts: retās darbības ir Ctrl+K paletē.
  {
    const UI_CSS = `
header .tag#hTag { display: none !important; }
/* ===== [UI5] vienots iestatījumu izskats ===== */
/* virsraksti: teikuma reģistrs, bez platās atstarpes (lasāms ātri) */
#mats .grid > .sub-cap, .pop .pcap, #dExpAll .pcap, #libFurn .grp, #keys h3 { text-transform: none !important; letter-spacing: 0 !important; font: 600 12px/1.2 var(--f-ui) !important; color: var(--muted); }
/* izvēles rūtiņa vienmēr blakus savam tekstam */
#tray label:has(> input[type=checkbox]), #propBar label:has(> input[type=checkbox]), #v3side label:has(> input[type=checkbox]), .pop label:has(> input[type=checkbox]) { display: flex !important; flex-direction: row !important; align-items: center !important; gap: 8px !important; text-align: left !important; cursor: pointer; }
#tray label > input[type=checkbox], #propBar label > input[type=checkbox], #v3side label > input[type=checkbox], .pop label > input[type=checkbox] { width: 16px !important; height: 16px !important; margin: 0 !important; flex: none; accent-color: #2266d8; }
#mats .grid, #lapaSets .grid { align-items: stretch; }
#tray .grid > div.full:not(.step-pick):not(.frow):has(> button) { display: flex !important; flex-wrap: wrap; gap: 6px !important; }
#tray .grid > div.full:not(.step-pick):not(.frow) > button { height: 28px; min-height: 28px; font-size: 12px !important; padding: 0 10px; line-height: 1; flex: 1 1 auto; display: inline-flex; align-items: center; justify-content: center; gap: 6px; white-space: nowrap; }
/* rīka padoms: īss teksts + taustiņi */
#toolOpt .thint { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#toolOpt .thint kbd, .k5 { display: inline-block; padding: 2px 5px; border: 1px solid var(--line2); border-bottom-width: 2px; border-radius: 4px; font: 600 10.5px/1 var(--f-ui); color: var(--ink); background: var(--field); }
#toolOpt .thint .hk { color: var(--muted); }
/* Noformējums: kompakta peldoša 3 kolonnu karte (nevis pilna ekrāna lente) */
#ribbon.r5 { width: fit-content; max-width: calc(100vw - 24px); margin: 0 auto; border: 1px solid var(--line2); border-top: 0; border-radius: 0 0 12px 12px; box-shadow: var(--sh2); grid-template-columns: repeat(3, auto) !important; gap: 0 28px !important; padding: 12px 20px 10px !important; }
#ribbon.r5 .rsec { display: grid; gap: 6px; align-content: start; }
#ribbon.r5 .rsec > h4 { margin: 0 0 2px; font: 700 13px/1.2 var(--f-ui); color: var(--ink); }
#ribbon.r5 .rg { flex-direction: row !important; align-items: center; justify-content: space-between; gap: 12px; min-height: 28px; }
#ribbon.r5 .rg > .rl { order: -1; text-transform: none !important; letter-spacing: 0 !important; font: 400 12px/1.2 var(--f-ui) !important; color: var(--muted); min-width: 82px; white-space: nowrap; }
#ribbon.r5 .rc { flex-wrap: nowrap !important; }
#ribbon.r5 .rc button { height: 26px !important; padding: 0 8px !important; font-size: 11.5px !important; border-radius: 6px; white-space: nowrap; }
#ribbon.r5 .rc select { max-width: 156px; height: 28px; }
#ribbon.r5 .rc input[type=number] { width: 58px !important; height: 26px !important; padding: 0 4px !important; -moz-appearance: textfield; appearance: textfield; }   /* „100” nedrīkst būt nogriezts */
#ribbon.r5 .rc input[type=number]::-webkit-inner-spin-button { display: none; }
#ribbon.r5 .rfoot { grid-column: 1 / -1; margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--line); display: flex; justify-content: flex-end; gap: 8px; }
#ribbon.r5 .rfoot button { height: 28px; padding: 0 14px; border-radius: 6px; font-size: 12px; font-weight: 600; }
#ribbon.r5 .rfoot button.sv { background: var(--accent); color: #fff; }
/* uznirstošie logi un 3D panelis: 28 px rindas */
#rzp .frow { margin-bottom: 4px; }
#rzp #rzSet, #rzp #rzCen { height: 28px; font-size: 12px; border-radius: 6px; }
#v3side details.v3sec > .v3in { display: grid; gap: 6px; padding: 0 0 10px; }
#v3side label.v3chk { font-size: 12px; min-height: 24px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#v3side .frow .funit { flex: none; font: 400 11px/26px var(--f-ui); color: var(--muted); padding: 0 2px; }
#v3side .frow input[type=color] { width: 40px !important; flex: none !important; height: 26px !important; padding: 1px; }
#v3side .frow input[type=range] { flex: 1 1 0; height: 20px !important; }
/* Ražošanas josla: ikonas, fonts kompakti */
#razView .rzb .rzi { display: block !important; }
#keysPane .kr button.nk { border-style: dashed !important; color: var(--muted) !important; opacity: .55; font-weight: 400 !important; }
#keysPane .kr button.nk:hover { opacity: 1; }
#propBar select { min-width: 150px; }
#propBar label:has(> select[aria-label="Sienas tips"]) select { min-width: 210px; }
#razView .rzb select#razFont { width: auto !important; flex: none; max-width: 120px; }
#razView .rzb button { display: inline-flex !important; align-items: center; gap: 6px; white-space: nowrap; }
#razView .rzb button svg { width: 16px; height: 16px; }
#razView .rzb button.ico { width: 32px; padding: 0 !important; justify-content: center; }
/* Lapa cilne: eksporta dublikāti prom (ir augšējā joslā) */
details.tr[data-pane="sheet"] .lpExp { display: none !important; }
header #bTheme, header #bTopCen { display: none !important; }
header a.mark.back.icoonly { font-size: 0; gap: 0; padding-left: 8px; padding-right: 8px; }
header a.mark.back.icoonly svg { width: 17px; height: 17px; }
header #bCmd span { display: none; }
@media (min-width: 1500px) { header #bCmd span { display: inline; } }
#varTabs .vt-act.plus { min-width: 28px; padding: 0 6px; font-size: 16px; line-height: 1; }
/* labais panelis: cilnes */
#trTabs { position: sticky; top: 0; z-index: 5; display: grid; grid-template-columns: repeat(5, 1fr); gap: 2px; padding: 6px; background: var(--paper); border-bottom: 1px solid var(--line); }
#trTabs button { position: relative; display: flex; flex-direction: column; align-items: center; gap: 3px; padding: 6px 2px 5px; border: 0; border-radius: 8px; background: transparent; color: var(--muted); font: 600 11px/1 var(--f-ui); cursor: pointer; min-height: 0; height: auto; }
#trTabs button svg { width: 20px; height: 20px; }
#trTabs button:hover { color: var(--ink); background: var(--line); }
#trTabs button[aria-selected="true"] { color: #2266d8; background: color-mix(in srgb, #2266d8 10%, transparent); }
#trTabs button i { position: absolute; top: 2px; right: 6px; font: 700 9.5px/14px var(--f-ui); font-style: normal; min-width: 14px; padding: 0 3px; border-radius: 99px; color: #fff; background: #2266d8; }
#trTabs button i.bad { background: var(--bad); } #trTabs button i.mid { background: #b7791f; }
#tray details.tr.solo > summary { display: none; }
/* 3D panelis: sadaļas */
#v3side details.v3sec { border-top: 1px solid var(--line); }
#v3side details.v3sec > summary { cursor: pointer; list-style: none; display: flex; align-items: center; gap: 8px; padding: 10px 2px; font: 600 13px/1.2 var(--f-ui); color: var(--ink); }
#v3side details.v3sec > summary::-webkit-details-marker { display: none; }
#v3side details.v3sec > summary::after { content: ""; margin-left: auto; width: 6px; height: 6px; border-right: 1.6px solid var(--muted); border-bottom: 1.6px solid var(--muted); transform: rotate(-45deg); transition: transform .12s; }
#v3side details.v3sec[open] > summary::after { transform: rotate(45deg); }
#v3side details.v3sec > .v3in { display: grid; gap: 8px; padding: 0 0 12px; }
/* eksports: flīzes ar ikonām, apraksts uznirst */
#dExpAll .ebd, #dExpAll #exp.pop { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
#dExpAll .ebd > :not(.it), #dExpAll #exp.pop > :not(.it) { grid-column: 1 / -1; }
#dExpAll button.it[hidden], #dExpAll #bAcClaude { display: none !important; }
#dExpAll button.it { padding: 9px 10px; font-weight: 600; }
#dExpAll button.it { display: flex !important; align-items: center; gap: 10px; text-align: left; }
#dExpAll button.it > svg.xi { width: 20px; height: 20px; flex: none; color: #2266d8; }
#dExpAll button.it small { display: none !important; }
#dExpAll .xgrid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
#dExpAll .skpBox > small { display: none !important; }
#dExpAll .pnote { font-size: 11.5px; }
#tray p.ncmp, #v3side p.ncmp, dialog p.ncmp, .pop p.ncmp { cursor: default; }
#v3side button.nmore, dialog button.nmore, .pop button.nmore { border: 0; background: none; padding: 0 2px; margin: 0; color: #2266d8; font-size: 12px; line-height: 1; cursor: pointer; min-height: 0; height: auto; width: auto; display: inline; }
`;
    { const st = document.createElement("style"); st.textContent = UI_CSS; document.head.appendChild(st); }
    Object.assign(IC, {
      tMaja: '<path d="M3.5 11 12 4l8.5 7"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5.5h4V20"/>',
      tMeb: '<path d="M4 17v-5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v5M4 17h16M6 17v2.5M18 17v2.5"/><path d="M7 10V7.5A1.5 1.5 0 0 1 8.5 6h7A1.5 1.5 0 0 1 17 7.5V10"/>',
      tLapa: '<rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M8.5 8h7M8.5 12h7M8.5 16h4"/>',
      tParb: '<path d="M12 3 4.5 6v5.5c0 4.4 3.1 8.3 7.5 9.5 4.4-1.2 7.5-5.1 7.5-9.5V6z"/><path d="m8.8 12 2.3 2.3 4.4-4.6"/>',
      tHelp: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.6M12 16.8v.2"/>',
      xPdf: '<path d="M14 3H6.5A1.5 1.5 0 0 0 5 4.5v15A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V8z"/><path d="M14 3v5h5M8.5 13h7M8.5 16.5h5"/>',
      xVec: '<path d="M4 20 20 4"/><rect x="2.5" y="17.5" width="4" height="4"/><rect x="17.5" y="2.5" width="4" height="4"/><path d="M4 9c4 0 7-2 8-5M20 15c-4 0-7 2-8 5"/>',
      xCube: '<path d="M12 2.5 20.5 7v10L12 21.5 3.5 17V7z"/><path d="M3.5 7 12 11.5 20.5 7M12 11.5v10"/>',
      xCode: '<path d="m8 8-4.5 4L8 16M16 8l4.5 4-4.5 4M13.5 5l-3 14"/>',
      xBox: '<path d="M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5z"/><path d="M3.5 7.5 12 12l8.5-4.5M12 12v9"/>',
      xZap: '<path d="M13 2.5 5 13.5h6l-1 8 8-11h-6z"/>',
      xEur: '<path d="M17.5 6.5A7 7 0 1 0 17.5 17.5"/><path d="M4 10.5h9M4 13.5h9"/>',
      xFrame: '<path d="M4 20V9l8-5 8 5v11"/><path d="M8 20v-8M12 20V8M16 20v-8M4 14h16"/>',
      xSet: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
      xRef: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4.5V11h-6.5"/>',
      xDl: '<path d="M12 3.5v11M7.5 10l4.5 4.5 4.5-4.5M4.5 19.5h15"/>',
      xExt: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5.5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5.5"/>',
      xX: '<path d="M6 6l12 12M18 6 6 18"/>',
    });
    const $$ = (s, r) => [...(r || document).querySelectorAll(s)];

    // ---- 1. augšējā josla vienā rindā ----
    function headerTidy() {
      $$("header a.mark.back").forEach(a => { if (/Mape|Kopēt/.test(a.textContent) && !a.classList.contains("icoonly")) { a.setAttribute("aria-label", a.textContent.trim()); a.classList.add("icoonly"); } });
      const r = $("bRepl"), rs = r && r.querySelector("span"); if (rs && rs.textContent !== "Alternatīvas") { rs.textContent = "Alternatīvas"; r.title = "Plānojuma alternatīvas atvērtajam variantam (eksperta režīmā). Mājas iestatījumi nemainās."; }
      const sk = $("bTbMode"), rz = $("bTopRaz"), d3 = $("bTop3d");
      [[sk, /Skices režīms/, "Skice"], [sk, /^AR režīms$/, "AR"], [rz, /Ražošanas režīms/, "Ražošana"], [d3, /3D skats/, "3D"]].forEach(([b, rx, t]) => { const s = b && [...b.querySelectorAll("span")].find(x => rx.test(x.textContent)); if (s) s.textContent = t; });
      $$("#varTabs .vt-act").forEach(b => { if (/^\+ ?Dublēt$/.test(b.textContent.trim())) { b.textContent = "+"; b.classList.add("plus"); b.setAttribute("aria-label", "Dublēt variantu"); } });
    }
    headerTidy();
    { const hd = document.querySelector("header"); if (hd) new MutationObserver(headerTidy).observe(hd, { childList: true, subtree: true, characterData: true }); }   // topSync u.c. atjauno garos tekstus

    // ---- 2. labais panelis: 5 cilnes, viena redzama ----
    const TABS = [["maja", "Māja", "tMaja", ["house", "sec"]], ["meb", "Mēbeles", "tMeb", ["add"]], ["lapa", "Lapa", "tLapa", ["sheet", "notes"]],
      ["parb", "Pārbaude", "tParb", ["eksperts", "check"]], ["help", "Palīdzība", "tHelp", ["help"]]];
    const tray = $("tray"); let trCur = "meb";
    try { const v = localStorage.getItem("mmTrTab"); if (TABS.some(t => t[0] === v)) trCur = v; } catch (_) {}
    const nav = document.createElement("nav"); nav.id = "trTabs"; nav.setAttribute("role", "tablist"); nav.setAttribute("aria-label", "Labais panelis");
    TABS.forEach(([id, n, ic]) => { const b = document.createElement("button"); b.type = "button"; b.setAttribute("role", "tab"); b.dataset.tt = id; b.title = n; b.innerHTML = icon(ic) + "<span>" + n + "</span>"; b.onclick = () => trShow(id, true); nav.appendChild(b); });
    if (tray) tray.prepend(nav);
    function trShow(id, user) {
      const t = TABS.find(x => x[0] === id); if (!t) return; trCur = id; try { localStorage.setItem("mmTrTab", id); } catch (_) {}
      nav.querySelectorAll("[data-tt]").forEach(b => b.setAttribute("aria-selected", String(b.dataset.tt === id)));
      const ds = $$("details.tr", tray).filter(d => d.dataset.pane !== "tool");
      ds.forEach(d => {
        const on = t[3].includes(d.dataset.pane), main = d.dataset.pane === "house" || d.dataset.pane === "sheet";
        d.hidden = !on;
        d.classList.toggle("solo", on && (t[3].length === 1 || main));
        if (on && (t[3].length === 1 || main)) d.open = true;
      });
      const vis = ds.filter(d => !d.hidden).sort((a, b) => t[3].indexOf(a.dataset.pane) - t[3].indexOf(b.dataset.pane)); if (vis.length > 1 && !vis.some(d => d.open)) vis[0].open = true;
      if (user && id === "parb") { const e = vis.find(d => d.dataset.pane === "eksperts"); if (e && !e.open) e.open = true; }
      if (user) tray.scrollTop = 0;
    }
    const tabBase = tab;
    tab = function (p) {   // eslint-disable-line no-func-assign
      const t = TABS.find(x => x[3].includes(p)); if (t && t[0] !== trCur) trShow(t[0]);
      return tabBase(p);
    };
    trShow(trCur);
    // nozīmītes cilnēs: eksperta punkti un pārbaudes kļūdas
    const badges = () => {
      const b = nav.querySelector('[data-tt="parb"]'); if (!b) return; let i = b.querySelector("i");
      const ek = $("eksBadge"), ck = $("nCheck"), nck = ck && !ck.hidden ? +ck.textContent || 0 : 0;
      const txt = nck ? String(nck) : ek && !ek.hidden ? ek.textContent : "";
      if (!txt) { if (i) i.remove(); return; }
      if (!i) { i = document.createElement("i"); b.appendChild(i); }
      i.textContent = txt; i.className = nck ? "bad" : (ek && /mid|low/.test(ek.className) ? "mid" : "");
      i.title = nck ? nck + " noteikumu piezīmes" : "Eksperta vērtējums";
    };
    [$("eksBadge"), $("nCheck")].forEach(e => { if (e) new MutationObserver(badges).observe(e, { attributes: true, childList: true, characterData: true, subtree: true }); });
    badges();

    // ---- 3. 3D panelis: sadaļas pēc virsrakstiem (pirmās divas atvērtas) ----
    function v3sections() {
      const side = $("v3side"); if (!side || side.dataset.sec) return; side.dataset.sec = "1";
      const OPEN0 = ["Fasādes tonis", "Skats (fotogrāfa kadrs)"];
      let st = {}; try { st = JSON.parse(localStorage.getItem("mmV3Sec") || "{}") || {}; } catch (_) {}
      const kids = [...side.children]; let cur = null;
      kids.forEach(el => {
        if (el.matches("p.pcap")) {
          const name = el.textContent.trim(), d = document.createElement("details"); d.className = "v3sec";
          const s = document.createElement("summary"); s.textContent = name; const box = document.createElement("div"); box.className = "v3in";
          d.append(s, box); d.open = name in st ? !!st[name] : OPEN0.includes(name);
          d.addEventListener("toggle", () => { st[name] = d.open; try { localStorage.setItem("mmV3Sec", JSON.stringify(st)); } catch (_) {} });
          el.replaceWith(d); cur = box; return;
        }
        if (cur) cur.appendChild(el);
      });
      // "Terase" un "Terases pie fasādēm" ir viena tēma
      const secs = $$("details.v3sec", side), t1 = secs.find(d => d.querySelector("summary").textContent === "Terase"), t2 = secs.find(d => d.querySelector("summary").textContent === "Terases pie fasādēm");
      if (t1 && t2) { const sub = t2.querySelector(".v3in"); [...sub.children].forEach(c => t1.querySelector(".v3in").appendChild(c)); t2.remove(); t1.querySelector("summary").textContent = "Terases"; }
      // vienotas 28 px 40%/60% rindas visām 3D paneļa vadīklām
      $$("label:not(.v3chk):not(.frow)", side).forEach(lb => {
        const ctl = lb.querySelector("select, input"); if (!ctl || ctl.type === "checkbox") return;
        const badge = lb.querySelector("b");
        const raw = [...lb.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join(" ").replace(/\s+/g, " ").trim();
        if (!raw) return;
        const fm = fmtLab(raw);
        lb.classList.add("frow"); lb.title = raw;
        [...lb.childNodes].forEach(n => { if (n.nodeType === 3) n.remove(); });
        const sp = document.createElement("span"); sp.className = "flab"; sp.textContent = fm.disp;
        const fc = document.createElement("span"); fc.className = "fctl";
        fc.appendChild(ctl);
        if (badge) fc.appendChild(badge);
        if (fm.unit) { const u = document.createElement("span"); u.className = "funit"; u.textContent = fm.unit; fc.appendChild(u); }
        lb.textContent = ""; lb.append(sp, fc);
      });
    }
    v3sections();

    // ---- 3b. Lapa cilne: īsi virsraksti, Lapa pirms Piezīmēm, eksporta dublikāts paslēpts, retās grupas sakļautas ----
    { const ps = document.querySelector('details.tr[data-pane="sheet"]'), pn = document.querySelector('details.tr[data-pane="notes"]');
      const ren = (d, t) => { const sp = d && d.querySelector(":scope > summary > span"); if (sp) sp.textContent = t; };
      ren(ps, "Lapa"); ren(pn, "Piezīmes");
      if (ps && pn && (pn.compareDocumentPosition(ps) & Node.DOCUMENT_POSITION_FOLLOWING)) ps.after(pn);
      const be = $("bExpSide"); if (be) { be.classList.add("lpExp"); const c = be.previousElementSibling; if (c && c.matches("p.cap") && c.textContent.trim() === "Eksports") c.classList.add("lpExp"); }
      const bk = $("bKarkass"); if (bk && ps && ps.contains(bk)) bk.classList.add("lpExp");   // tas pats ir augšā (Ražošana) un eksportā
    }

    // ---- 4. eksports: ikonas, apraksts uznirst, reti formāti paletē ----
    const XI = { bPdf: "xPdf", bSvg: "xVec", bDxf: "xVec", bSkp: "xCube", bAc: "xBox", bAcClaude: "xCode", bHtml: "xCode", bJson: "xCode", bRazos: "xFrame", bRazPdfX: "xFrame", bTamePdfX: "xEur", bCenX: "xEur" };
    function expTidy() {
      const d = $("dExpAll"); if (!d) return;
      $$("button.it", d).forEach(b => {
        const sm = b.querySelector("small"); if (sm && !b.title) b.title = sm.textContent.trim();
        const k = XI[b.id] || (/elektr/i.test(b.textContent) ? "xZap" : /ražoš/i.test(b.textContent) ? "xFrame" : null);
        if (k && !b.querySelector("svg.xi")) { b.insertAdjacentHTML("afterbegin", icon(k).replace("<svg ", '<svg class="xi" ')); }
      });
      const ac = $("bAcClaude"); if (ac) ac.hidden = true;   // retā darbība: Ctrl+K paletē
      // ražošanas pogas vienā grupā (pakete un elektrība bija starp formātiem)
      const rc = $$("p.pcap", d).find(p => p.textContent.trim() === "Ražošana");
      if (rc && !rc.dataset.mv) { rc.dataset.mv = "1"; let at = rc; ["bProd", "bElec"].forEach(id => { const b = $(id); if (b) { at.after(b); at = b; } }); }
      const sk = d.querySelector(".skpBox > small"); if (sk && !sk.parentNode.title) sk.parentNode.title = sk.textContent.trim();
    }
    expTidy();
    { const d = $("dExpAll"); if (d) new MutationObserver(() => { if (d.open) expTidy(); }).observe(d, { attributes: true, attributeFilter: ["open"] }); }

    // ---- 5. paskaidrojumi 3D panelī, dialogos un uznirstošajos logos → ⓘ ----
    { let q = 0; new MutationObserver(() => { if (q) return; q = requestAnimationFrame(() => { q = 0;
        $$("#v3side p.pnote, #v3side p.note, dialog p.note, dialog p.pnote, .pop p.pnote, .pop p.note, #tray p.pnote, #tray p.note").forEach(p => { if (p.id === "v3expMsg" || p.id === "expNo" || p.id === "v3kMsg" || p.id === "v3rMsg" || p.id === "furnEmpty") return; window.MMNOTE && window.MMNOTE(p); }); }); })
        .observe(document.body, { childList: true, subtree: true }); }
    // ---- 6. [UI5] rīka padoms: pirmā doma + taustiņi (pilns teksts uznirst) ----
    const KEYRX = /\b(Shift|Alt|Ctrl|Enter|Esc|Tab|Del|Space)\b\s*[=:+]?\s*([^;,().]{2,28})/g;
    function hintFmt(el) {
      if (el.dataset.f === el.textContent) return;
      const full = (el.title || el.textContent).trim(); if (!full) return;
      let main = full.split(/[;(]|\.\s/)[0].trim().replace(/[.,]$/, ""); if (main.length > 60) main = main.slice(0, 58).replace(/\s\S*$/, "") + "…";
      const keys = []; let m; KEYRX.lastIndex = 0; while ((m = KEYRX.exec(full)) && keys.length < 3) { if (!main.includes(m[0].trim())) keys.push([m[1], m[2].trim().replace(/^(=|:)\s*/, "")]); }
      el.textContent = ""; el.title = full; el.append(main);
      keys.forEach(([k, t]) => { const kb = document.createElement("kbd"); kb.textContent = k; const sp = document.createElement("span"); sp.className = "hk"; sp.textContent = t; el.append(kb, sp); });
      el.dataset.f = el.textContent;
    }
    { const to = $("toolOpt"); if (to) new MutationObserver(() => $$("#toolOpt .thint").forEach(hintFmt)).observe(to, { childList: true, subtree: true }); }

    // ---- 7. [UI5] Noformējums: 3 kolonnas (Sienas · Mēri un teksts · Simboli), īsi nosaukumi ----
    const RIB_SEC = [["Sienas", ["Sienu aizpildījums", "Ārsienu kontūra", "Starpsienu kontūra"]],
      ["Mēri un teksts", ["Teksta fonts", "Mēru teksta izmērs, %", "Mēru ķēžu un atzīmju krāsa", "Fasāžu lineārie mēri", "Fasāžu mēri un atzīmes"]],
      ["Simboli", ["Durvju un logu vēršanās", "Griezuma līnija", "Būvasu izvietojums"]]];
    const RIB_N = { "Sienu aizpildījums": "Aizpildījums", "Ārsienu kontūra": "Ārsienas", "Starpsienu kontūra": "Starpsienas", "Teksta fonts": "Fonts", "Mēru teksta izmērs, %": "Mēru teksts, %",
      "Mēru ķēžu un atzīmju krāsa": "Mēru krāsa", "Fasāžu lineārie mēri": "Fasāžu mēri", "Fasāžu mēri un atzīmes": "Fasāžu atzīmes", "Durvju un logu vēršanās": "Vēršanās loks",
      "Griezuma līnija": "Griezums", "Būvasu izvietojums": "Būvasis" };
    const ribBase = ribbon;
    ribbon = function () {   // eslint-disable-line no-func-assign
      ribBase();
      const R = $("ribbon"); if (!R || R.hidden || !R.children.length) return;
      R.classList.add("r5"); const gs = $$(":scope > .rg", R), foot = R.querySelector(":scope > .rfoot");
      const byL = {}; gs.forEach(g => { const l = g.querySelector(":scope > .rl"); if (l) byL[l.textContent.trim()] = g; });
      RIB_SEC.forEach(([t, labs]) => {
        const sec = document.createElement("div"); sec.className = "rsec"; const h = document.createElement("h4"); h.textContent = t; sec.appendChild(h);
        labs.forEach(l => { const g = byL[l]; if (!g) return; g.style.gridColumn = ""; const rl = g.querySelector(":scope > .rl"); rl.title = l; rl.textContent = RIB_N[l] || l; sec.appendChild(g); delete byL[l]; });
        R.insertBefore(sec, foot || null);
      });
      Object.values(byL).forEach(g => { const last = R.querySelector(".rsec:last-of-type"); if (last) last.appendChild(g); });
      $$(".rc button", R).forEach(b => { if (b.textContent.trim() === "100 %") { b.textContent = "↺"; b.title = "Atgriezt 100 %"; } });
    };
    document.addEventListener("keydown", e => {
      if (!ribOpen || e.defaultPrevented) return;
      if (e.key === "Escape") { const ca = $("ribbon") && [...$("ribbon").querySelectorAll(".rfoot button")].find(b => /Atcelt/.test(b.textContent)); if (ca) ca.click(); }
      else if (e.key === "Enter" && !(e.target && e.target.closest && e.target.closest("button,select"))) { const sv = $("ribbon") && $("ribbon").querySelector(".rfoot button.sv"); if (sv) sv.click(); }
    });

    // ---- 8. [UI5] Ražošanas josla: ikonas, īsi nosaukumi ----
    { const RZ = { razSet: ["xSet", "Iestatījumi", 1], razUpd: ["xRef", "Atjaunot", 1], razPdf: ["xDl", "PDF", 0], razTab: ["xExt", "Jaunā cilnē", 1], razX: ["xX", "Aizvērt", 1] };
      Object.entries(RZ).forEach(([id, [ic, t, only]]) => { const b = $(id); if (!b) return; b.setAttribute("aria-label", t); if (!b.title) b.title = t; b.innerHTML = icon(ic) + (only ? "" : "<span>" + t + "</span>"); if (only) b.classList.add("ico"); });
      const f = $("razFont"); if (f) f.title = "Ražošanas lapu fonts";
      const ri = $("razInfo"); if (ri) { const fix = () => { const t = ri.textContent, i = t.indexOf(" · "); if (i > 0) { ri.title = t; ri.textContent = t.slice(0, i); } }; fix(); new MutationObserver(fix).observe(ri, { childList: true, characterData: true, subtree: true }); } }
    { const kp = $("keysPane"); if (kp) { const mk = () => $$("#keysPane .kr button").forEach(b => { const e = b.textContent.trim() === "—"; b.classList.toggle("nk", e); if (e) b.title = "Piešķirt taustiņu"; }); mk(); new MutationObserver(mk).observe(kp, { childList: true, subtree: true, characterData: true }); } }
    window.MMUI = { tab: trShow, cur: () => trCur };
  }
