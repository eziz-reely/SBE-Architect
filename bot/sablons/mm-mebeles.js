  // ---------- MM mēbeļu bibliotēka: 3 detalizācijas līmeņi (…1 vienkāršs, standarta SBE simbols, …3 detalizēts) un L dīvāns ----------
  // Izmanto tos pašus SBE zīmēšanas palīgus (R, Ci, Ln, Pth, soft), tāpēc līnijas un biezumi paliek tādi paši kā pārējām mēbelēm.
  const mmTurnNS = (fn, x, y, w, h, head) => {   // zīmē kā "w" un pagriež, ja galvgalis ir ziemeļos vai dienvidos
    const i0 = F.length; fn(0, 0, w, h, "w");
    const tr = head === "n" ? `translate(${x + h} ${y}) rotate(90)` : `translate(${x} ${y + w}) rotate(-90)`;
    for (let i = i0; i < F.length; i++) F[i].tr = tr + (F[i].tr ? " " + F[i].tr : "");
  };
  const bed1 = (x, y, w, h, head) => {
    if (head === "n" || head === "s") return mmTurnNS(bed1, x, y, w, h, head);
    const dir = head === "e" ? -1 : 1, h0 = head === "e" ? x + w : x, X = d => h0 + dir * d;
    R(x, y, w, h, { rx: 20 });
    Ln(X(80), y, X(80), y + h, { sw: 4 });
    const n = h > 1400 ? 2 : 1, ph = (h - 120 - (n - 1) * 50) / n;
    for (let k = 0; k < n; k++) R(Math.min(X(130), X(560)), y + 60 + k * (ph + 50), 430, ph, { rx: 40, sw: 3 });
    Ln(X(640), y, X(640), y + h, { sw: 3 });
  };
  const bed3 = (x, y, w, h, head) => {
    if (head === "n" || head === "s") return mmTurnNS(bed3, x, y, w, h, head);
    bed(x, y, w, h, head);
    const dir = head === "e" ? -1 : 1, h0 = head === "e" ? x + w : x, X = d => h0 + dir * d;
    // pārklājs kājgalī un dūnu segas stepējums
    const b0 = X(w - 520), b1 = X(w - 120);
    R(Math.min(b0, b1), y - 30, 400, h + 60, { rx: 25, sw: 4 });
    for (let k = 1; k < 4; k++) Ln(Math.min(b0, b1) + k * 100, y - 30, Math.min(b0, b1) + k * 100, y + h + 30, { sw: 2 });
    for (let d = 760; d < w - 560; d += 260) Ln(X(d), y + 60, X(d), y + h - 60, { sw: 1.6, dash: 1 });
  };
  const nightstand1 = (x, y) => { R(x, y, 450, 420, { rx: 10 }); };
  const nightstand3 = (x, y) => { nightstand(x, y); Ci(x + 225, y + 210, 110, { sw: 3 }); Ci(x + 225, y + 210, 40, s); Ln(x + 60, y + 330, x + 390, y + 330, { sw: 2 }); };
  const sofa1 = (x, y, w, h, back = "n") => {
    R(x, y, w, h, { rx: 40 });
    const bs = back === "s";
    Ln(x, bs ? y + h - 200 : y + 200, x + w, bs ? y + h - 200 : y + 200, { sw: 3 });
    Ln(x + 180, y, x + 180, y + h, { sw: 3 }); Ln(x + w - 180, y, x + w - 180, y + h, { sw: 3 });
  };
  const sofa3 = (x, y, w, h, back = "n") => {
    sofa(x, y, w, h, back);
    const bs = back === "s", py = bs ? y + h - 430 : y + 230;
    [x + 250, x + w - 470].forEach(px => Pth(`M ${px} ${py + 110} L ${px + 110} ${py} L ${px + 220} ${py + 110} L ${px + 110} ${py + 220} Z`, { sw: 4 }));
    soft(x + w * .42, bs ? y + 40 : y + h - 300, w * .22, 260, 50, 10, { sw: 3 });
  };
  // L dīvāns: pamatdaļa w × h (atzveltne ziemeļos), atpūtas daļa L garumā uz leju kreisajā ("l") vai labajā ("r") pusē
  const sofaL = (x, y, w, h, L = 900, side = "r", v = 2) => {
    const cx = side === "l" ? x : x + w - h, H = h + L;
    Pth(`M ${x + 60} ${y} H ${x + w - 60} Q ${x + w} ${y} ${x + w} ${y + 60} V ${side === "r" ? y + H - 60 : y + h - 60} ${side === "r" ? `Q ${x + w} ${y + H} ${x + w - 60} ${y + H} H ${cx + 60} Q ${cx} ${y + H} ${cx} ${y + H - 60} V ${y + h} H ${x + 60} Q ${x} ${y + h} ${x} ${y + h - 60}` : `Q ${x + w} ${y + h} ${x + w - 60} ${y + h} H ${x + h} V ${y + H - 60} Q ${x + h} ${y + H} ${x + h - 60} ${y + H} H ${x + 60} Q ${x} ${y + H} ${x} ${y + H - 60}`} V ${y + 60} Q ${x} ${y} ${x + 60} ${y} Z`, {});
    if (v === 1) { Ln(x, y + 200, x + w, y + 200, { sw: 3 }); Ln(side === "l" ? x + h : x + w - h, y + h, side === "l" ? x + h : x + w - h, y + 200, { sw: 3 }); return; }
    // atzveltne un roku balsti
    R(x + 20, y + 20, w - 40, 190, { rx: 60, sw: 4 });
    const armX = side === "l" ? x + w - 190 : x + 20;
    R(armX, y + 20, 170, h - 40, { rx: 70, sw: 4 });
    // sēdekļi pamatdaļā
    const s0 = side === "l" ? x + h : x + 210, s1 = side === "l" ? x + w - 210 : x + w - h, n = Math.max(1, Math.round((s1 - s0) / 700)), cw = (s1 - s0) / n;
    for (let k = 0; k < n; k++) soft(s0 + k * cw + 5, y + 230, cw - 10, h - 255, 60, 12, { sw: 4 });
    // atpūtas daļa
    soft(cx + 25, y + 230, h - 50, H - 255, 60, 12, { sw: 4 });
    if (v === 3) {
      [s0 + 60, cx + h * .3].forEach(px => Pth(`M ${px} ${y + 330} L ${px + 110} ${y + 220} L ${px + 220} ${y + 330} L ${px + 110} ${y + 440} Z`, { sw: 4 }));
      soft(cx + 60, y + H - 520, h - 120, 360, 50, 10, { sw: 3 });
    }
  };
  const sofaL1 = (x, y, w, h, L, side) => sofaL(x, y, w, h, L, side, 1);
  const sofaL3 = (x, y, w, h, L, side) => sofaL(x, y, w, h, L, side, 3);
  const wardrobe1 = (x, y, w, h, front) => {
    R(x, y, w, h);
    if (front === "e") Ln(x + w - 22, y, x + w - 22, y + h); if (front === "w") Ln(x + 22, y, x + 22, y + h);
    if (front === "n") Ln(x, y + 22, x + w, y + 22); if (front === "s") Ln(x, y + h - 22, x + w, y + h - 22);
    Ln(x, y, x + w, y + h, { sw: 2.5 }); Ln(x + w, y, x, y + h, { sw: 2.5 });
  };
  const wardrobe3 = (x, y, w, h, front) => {
    wardrobe(x, y, w, h, front);
    const horiz = front === "n" || front === "s", L = horiz ? w : h, n = Math.max(2, Math.round(L / 600));
    for (let k = 1; k < n; k++) { const t = L * k / n; horiz ? Ln(x + t, front === "s" ? y + h - 22 : y, x + t, front === "s" ? y + h : y + 22, { sw: 4 }) : Ln(front === "e" ? x + w - 22 : x, y + t, front === "e" ? x + w : x + 22, y + t, { sw: 4 }); }
    for (let k = 0; k < n; k++) { const t = L * (k + .5) / n; horiz ? Ci(x + t, front === "s" ? y + h + 25 : y - 25, 14, s) : Ci(front === "e" ? x + w + 25 : x - 25, y + t, 14, s); }
  };
  // ---------- 3 atpūtas krēsla dizaini (armchair1: moderns taisns, armchair: klasisks mīkstais, armchair3: apaļais čaulas) ----------
  const armchair1 = (x, y, sz) => {
    const aw = sz * 0.145, bw = sz * 0.175;
    R(x, y, sz, sz, { rx: 28 });
    R(x + 14, y + 14, sz - 28, aw, { rx: 14, sw: 3.6 });
    R(x + 14, y + sz - 14 - aw, sz - 28, aw, { rx: 14, sw: 3.6 });
    R(x + sz - 14 - bw, y + 14 + aw - 8, bw, sz - 28 - 2 * aw + 16, { rx: 14, sw: 3.6 });
    R(x + 22, y + 22 + aw, sz - 42 - bw, sz - 44 - 2 * aw, { rx: 18, sw: 3.2 });
    R(x + 42, y + 42 + aw, sz - 82 - bw, sz - 84 - 2 * aw, { rx: 12, sw: 1.5, fill: "none" });
    R(x + sz - 28 - bw - sz * 0.14, y + sz * 0.24, sz * 0.13, sz * 0.52, { rx: 22, sw: 2.8 });
  };
  const armchair3 = (x, y, sz) => {
    const X = t => +(x + sz * t).toFixed(1), Y = t => +(y + sz * t).toFixed(1);
    Pth(`M ${X(.16)} ${Y(.18)} Q ${X(-.02)} ${Y(.50)} ${X(.16)} ${Y(.82)} L ${X(.76)} ${Y(.82)} Q ${X(.92)} ${Y(.50)} ${X(.76)} ${Y(.18)} Z`, { sw: 4.5 });
    Pth(`M ${X(.20)} ${Y(.24)} Q ${X(.06)} ${Y(.50)} ${X(.20)} ${Y(.76)} L ${X(.66)} ${Y(.76)} Q ${X(.78)} ${Y(.50)} ${X(.66)} ${Y(.24)} Z`, { sw: 1.6, fill: "none" });
    Ci(X(.44), Y(.50), +(sz * 0.024).toFixed(1), { sw: 2 });
    Pth(`M ${X(.14)} ${Y(.19)} C ${X(.22)} ${Y(.02)} ${X(.56)} ${Y(.00)} ${X(.78)} ${Y(.08)} C ${X(.96)} ${Y(.16)} ${X(1)} ${Y(.34)} ${X(1)} ${Y(.50)} C ${X(1)} ${Y(.66)} ${X(.96)} ${Y(.84)} ${X(.78)} ${Y(.92)} C ${X(.56)} ${Y(1)} ${X(.22)} ${Y(.98)} ${X(.14)} ${Y(.81)} Q ${X(.10)} ${Y(.74)} ${X(.22)} ${Y(.72)} C ${X(.36)} ${Y(.80)} ${X(.58)} ${Y(.80)} ${X(.70)} ${Y(.72)} C ${X(.80)} ${Y(.65)} ${X(.82)} ${Y(.58)} ${X(.82)} ${Y(.50)} C ${X(.82)} ${Y(.42)} ${X(.80)} ${Y(.35)} ${X(.70)} ${Y(.28)} C ${X(.58)} ${Y(.20)} ${X(.36)} ${Y(.20)} ${X(.22)} ${Y(.28)} Q ${X(.10)} ${Y(.26)} ${X(.14)} ${Y(.19)} Z`, { sw: 5 });
    Pth(`M ${X(.18)} ${Y(.23)} C ${X(.30)} ${Y(.11)} ${X(.62)} ${Y(.10)} ${X(.76)} ${Y(.18)} C ${X(.88)} ${Y(.26)} ${X(.91)} ${Y(.38)} ${X(.91)} ${Y(.50)} C ${X(.91)} ${Y(.62)} ${X(.88)} ${Y(.74)} ${X(.76)} ${Y(.82)} C ${X(.62)} ${Y(.90)} ${X(.30)} ${Y(.89)} ${X(.18)} ${Y(.77)}`, { sw: 1.6, fill: "none" });
    Pth(`M ${X(.62)} ${Y(.30)} Q ${X(.79)} ${Y(.50)} ${X(.62)} ${Y(.70)} Q ${X(.54)} ${Y(.50)} ${X(.62)} ${Y(.30)} Z`, { sw: 3 });
  };
  // ---------- 3 parastā krēsla dizaini (chair1: klasisks taisns, chair: izliekts standarta, chair3: puskrēsls ar roku balstiem) ----------
  const chair1 = (cx, cy, face = "n") => {
    const tr = at(cx, cy, face);
    Pth("M -182 -148 L 182 -148 Q 198 -148 202 -128 L 208 188 Q 208 212 184 214 L -184 214 Q -208 212 -208 188 L -202 -128 Q -198 -148 -182 -148 Z", { sw: 4.8, tr });
    Pth("M -154 -116 L 154 -116 Q 166 -116 170 -100 L 174 164 Q 174 182 156 184 L -156 184 Q -174 182 -174 164 L -170 -100 Q -166 -116 -154 -116 Z", { sw: 1.8, fill: "none", tr });
    R(-194, -212, 388, 56, { rx: 14, sw: 4.8, tr });
    Ln(-156, -184, 156, -184, { sw: 1.8, tr });
    R(-188, -206, 28, 44, { rx: 6, sw: 2.2, tr });
    R(160, -206, 28, 44, { rx: 6, sw: 2.2, tr });
  };
  const chair3 = (cx, cy, face = "n") => {
    const tr = at(cx, cy, face);
    Pth("M -186 -132 Q -200 175 -168 208 Q 0 228 168 208 Q 200 175 186 -132 Z", { sw: 4.8, tr });
    Pth("M -152 -96 Q -164 146 -138 176 Q 0 192 138 176 Q 164 146 152 -96 Z", { sw: 1.6, fill: "none", tr });
    Pth("M -228 88 C -234 -72 -184 -218 0 -238 C 184 -218 234 -72 228 88 Q 226 112 204 110 Q 186 108 184 82 C 186 -54 144 -172 0 -190 C -144 -172 -186 -54 -184 82 Q -186 108 -204 110 Q -226 112 -228 88 Z", { sw: 4.8, tr });
    Pth("M -206 76 C -210 -62 -164 -195 0 -214 C 164 -195 210 -62 206 76", { sw: 1.5, fill: "none", tr });
  };
  // galds ar krēsliem gar garajām malām
  const galds = (x, y, w, h, v = 2) => {
    R(x, y, w, h, { rx: 20 });
    if (v >= 2) R(x + 40, y + 40, w - 80, h - 80, { rx: 10, sw: 2.5 });
    if (v === 1) return;
    const horiz = w >= h, L = horiz ? w : h, n = Math.max(1, Math.floor(L / 600)), st = L / n;
    for (let k = 0; k < n; k++) {
      const t = st * (k + .5);
      if (horiz) { chair(x + t, y - 260, "n"); chair(x + t, y + h + 260, "s"); if (v === 3) { R(x + t - 170, y + 50, 340, 240, { rx: 20, sw: 2 }); R(x + t - 170, y + h - 290, 340, 240, { rx: 20, sw: 2 }); } }
      else { chair(x - 260, y + t, "w"); chair(x + w + 260, y + t, "e"); if (v === 3) { R(x + 50, y + t - 170, 240, 340, { rx: 20, sw: 2 }); R(x + w - 290, y + t - 170, 240, 340, { rx: 20, sw: 2 }); } }
    }
    if (v === 3) { Ci(x + w / 2, y + h / 2, 90, { sw: 3 }); Ci(x + w / 2, y + h / 2, 45, s); }
  };
  const galds1 = (x, y, w, h) => galds(x, y, w, h, 1);
  const galds3 = (x, y, w, h) => galds(x, y, w, h, 3);
  const desk1 = (x, y, w, h) => { R(x, y, w, h, { rx: 10 }); };
  const desk3 = (x, y, w, h, side) => { desk(x, y, w, h, side); R(x + w * .3, side === "w" ? y + 40 : y + 40, w * .4, 60, { rx: 10, sw: 3 }); Ci(side === "w" ? x + w - 120 : x + 120, y + 120, 70, { sw: 3 }); };
  // ---------- kāpnes: taisnas un L veida (v: 1 vienkāršas, 2 standarta ar kāpšanas bultu, 3 ar slīpu griezuma līniju) ----------
  const GO = 250;   // pakāpiena dziļums plānā, mm
  const stArrow = (pts, v) => {   // kāpšanas virziens: smalka pelēka līnija, mazs aplītis sākumā, atvērts šaivrons galā
    if (v < 2) return;
    const g = { sw: 1.6, stroke: "#6b6b6b" };
    Ci(pts[0][0], pts[0][1], 32, { ...g, fill: "none" });
    Pth("M " + pts.map(p => p.join(" ")).join(" L "), { ...g, fill: "none" });
    const [a, b] = pts.slice(-2), L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
    Pth(`M ${b[0] - ux * 120 - uy * 65} ${b[1] - uy * 120 + ux * 65} L ${b[0]} ${b[1]} L ${b[0] - ux * 120 + uy * 65} ${b[1] - uy * 120 - ux * 65}`, { ...g, fill: "none", "stroke-linecap": "round", "stroke-linejoin": "round" });
  };
  // taisnas: garums w (pa x), platums h; up "e" kāpj uz x + w, "w" uz x; o = { n: pacēlumu skaits } (redaktors pēc kāpņu formulas), bez o pakāpieni pa GO
  const kapnesD = v => (x, y, w, h, up = "e", o) => {
    const n = o && +o.n > 2 ? o.n - 1 : Math.max(2, Math.round(w / GO)), st = w / n;
    if (v === 3) {   // 1. stāva plāns: pilna apakšējā daļa, slīpa griezuma līnija, raustīta augšējā daļa
      const cut = Math.floor(n * .55), d = up === "w" ? -1 : 1;
      const c = up === "w" ? x + w - (cut + .5) * st : x + (cut + .5) * st;
      const sl = Math.min(h * .18, st * .7, w * .22, 150);
      const xTop = Math.max(x + 20, Math.min(x + w - 20, c + d * sl));
      const xBot = Math.max(x + 20, Math.min(x + w - 20, c - d * sl));
      const xStart = up === "w" ? x + w : x, xEnd = up === "w" ? x : x + w;
      Pth(`M ${xStart} ${y} L ${xTop} ${y} L ${xBot} ${y + h} L ${xStart} ${y + h} Z`, {});
      Pth(`M ${xTop} ${y} L ${xEnd} ${y} L ${xEnd} ${y + h} L ${xBot} ${y + h}`, { fill: "none", sw: 3.5, dash: 1 });
      for (let k = 1; k < n; k++) {
        const xx = up === "w" ? x + w - k * st : x + k * st;
        const t = xTop === xBot ? -1 : (xx - xTop) / (xBot - xTop);
        if (t > .001 && t < .999) {
          const yc = y + t * h;
          Ln(xx, y, xx, yc, { sw: 3 });
          Ln(xx, yc, xx, y + h, { sw: 3, dash: 1 });
        } else {
          const above = d * (xx - (xTop + xBot) / 2) > 0;
          Ln(xx, y, xx, y + h, { sw: 3, ...(above ? { dash: 1 } : {}) });
        }
      }
      Ln(xBot, y + h, xTop, y, { sw: S });
    } else {
      R(x, y, w, h);
      for (let k = 1; k < n; k++) {
        const xx = up === "w" ? x + w - k * st : x + k * st;
        Ln(xx, y, xx, y + h, { sw: 3 });
      }
    }
    const a = up === "w" ? x + w - st / 2 : x + st / 2, b = up === "w" ? x + 80 : x + w - 80;
    stArrow([[a, y + h / 2], [b, y + h / 2]], v);
  };
  const kapnes = kapnesD(2), kapnes1 = kapnesD(1), kapnes3 = kapnesD(3);
  // L veida: kopējais izmērs w × h, marša platums b; pagrieziens labajā ("r") vai kreisajā ("l") apakšējā stūrī;
  // turn "lauk" = starplaukums, "vij" = vītņu pakāpieni pagriezienā; rev = kāpj pretējā virzienā; o = { n: pacēlumi, n1: pakāpieni 1. maršā }
  const kapnesLD = v => (x, y, w, h, b = 900, side = "r", turn = "lauk", rev = 0, o) => {
    b = Math.min(b, w - 300, h - 300);
    const X = u => (side === "l" ? 2 * x + w - u : u), P = pts => "M " + pts.map(([u, z]) => `${X(u)} ${z}`).join(" L ");
    const x1 = x + w - b, y1 = y + h - b;   // pagrieziena laukuma iekšējais stūris
    // 1. maršs gar apakšu (pa x), 2. maršs augšup (pa y)
    let n1 = Math.max(2, Math.round((x1 - x) / GO)), n2 = Math.max(2, Math.round((y1 - y) / GO));
    if (o && +o.n > 4 && +o.n1 > 0) { n1 = o.n1; n2 = Math.max(1, o.n - 1 - (turn === "vij" ? 4 : 1) - n1); }
    const s1 = (x1 - x) / n1, s2 = (y1 - y) / n2;
    if (v === 3) {
      if (!rev) {
        const c = x + (x1 - x) * .6, sl = Math.min(b * .18, s1 * .7, (x1 - x) * .25, 150);
        const xTop = Math.max(x + 20, Math.min(x1 - 20, c + sl)), xBot = Math.max(x + 20, Math.min(x1 - 20, c - sl));
        Pth(P([[x, y1], [xTop, y1], [xBot, y + h], [x, y + h]]) + " Z", {});
        Pth(P([[xTop, y1], [x1, y1], [x1, y], [x + w, y], [x + w, y + h], [xBot, y + h]]), { fill: "none", sw: 3.5, dash: 1 });
        for (let k = 1; k <= n1; k++) {
          const xx = x + k * s1;
          if (xx <= xBot) Pth(P([[xx, y1], [xx, y + h]]), { sw: 3, fill: "none" });
          else if (xx >= xTop) Pth(P([[xx, y1], [xx, y + h]]), { sw: 3, fill: "none", dash: 1 });
          else {
            const yc = y1 + ((xTop - xx) / (xTop - xBot)) * b;
            Pth(P([[xx, y1], [xx, yc]]), { sw: 3, fill: "none" });
            Pth(P([[xx, yc], [xx, y + h]]), { sw: 3, fill: "none", dash: 1 });
          }
        }
        for (let k = 0; k < n2; k++) Pth(P([[x1, y + k * s2], [x + w, y + k * s2]]), { sw: 3, fill: "none", dash: 1 });
        if (turn === "vij") [[x1 + b * .5, y + h], [x + w, y + h], [x + w, y1 + b * .5]].forEach(p => Pth(P([[x1, y1], p]), { sw: 3, fill: "none", dash: 1 }));
        Pth(P([[xBot, y + h], [xTop, y1]]), { sw: S, fill: "none" });
      } else {
        const cy = y + (y1 - y) * .6, sl = Math.min(b * .18, s2 * .7, (y1 - y) * .25, 150);
        const yL = Math.max(y + 20, Math.min(y1 - 20, cy + sl)), yR = Math.max(y + 20, Math.min(y1 - 20, cy - sl));
        Pth(P([[x1, y], [x + w, y], [x + w, yR], [x1, yL]]) + " Z", {});
        Pth(P([[x + w, yR], [x + w, y + h], [x, y + h], [x, y1], [x1, y1], [x1, yL]]), { fill: "none", sw: 3.5, dash: 1 });
        for (let k = 1; k <= n1; k++) Pth(P([[x + k * s1, y1], [x + k * s1, y + h]]), { sw: 3, fill: "none", dash: 1 });
        for (let k = 0; k < n2; k++) {
          const yy = y + k * s2;
          if (yy <= yR) Pth(P([[x1, yy], [x + w, yy]]), { sw: 3, fill: "none" });
          else if (yy >= yL) Pth(P([[x1, yy], [x + w, yy]]), { sw: 3, fill: "none", dash: 1 });
          else {
            const xc = x1 + ((yL - yy) / (yL - yR)) * b;
            Pth(P([[x1, yy], [xc, yy]]), { sw: 3, fill: "none" });
            Pth(P([[xc, yy], [x + w, yy]]), { sw: 3, fill: "none", dash: 1 });
          }
        }
        if (turn === "vij") [[x1 + b * .5, y + h], [x + w, y + h], [x + w, y1 + b * .5]].forEach(p => Pth(P([[x1, y1], p]), { sw: 3, fill: "none", dash: 1 }));
        Pth(P([[x + w, yR], [x1, yL]]), { sw: S, fill: "none" });
      }
    } else {
      Pth(P([[x, y1], [x1, y1], [x1, y], [x + w, y], [x + w, y + h], [x, y + h]]) + " Z", {});
      for (let k = 1; k <= n1; k++) Pth(P([[x + k * s1, y1], [x + k * s1, y + h]]), { sw: 3, fill: "none" });
      for (let k = 0; k < n2; k++) Pth(P([[x1, y + k * s2], [x + w, y + k * s2]]), { sw: 3, fill: "none" });
      if (turn === "vij") [[x1 + b * .5, y + h], [x + w, y + h], [x + w, y1 + b * .5]].forEach(p => Pth(P([[x1, y1], p]), { sw: 3, fill: "none" }));
    }
    const pts = [[x + s1 / 2, y1 + b / 2], [x1 + b / 2, y1 + b / 2], [x1 + b / 2, y + 80]].map(([u, z]) => [X(u), z]);
    stArrow(rev ? [[pts[2][0], pts[2][1] + s2 / 2 - 80], pts[1], [X(x + 80), pts[0][1]]] : pts, v);
  };
  const kapnesL = kapnesLD(2), kapnesL1 = kapnesLD(1), kapnesL3 = kapnesLD(3);
  // redeļu kāpnes (trepes, piem. uz mansardu): garums plānā w (pa x), platums h; divas sānu sijas, pakāpieni (šķērslīstes), kāpšanas bulta; o = { n: pakāpienu skaits }
  // v=3: 1. stāva plāns ar slīpu griezuma līniju, daļa virs griezuma raustīta
  const trepesD = v => (x, y, w, h, up = "e", o) => {
    const bw = Math.min(55, h / 6), n = o && +o.n > 1 ? +o.n : Math.max(2, Math.round(w / 230)), st = w / n, cut = v === 3 ? Math.max(1, Math.floor(n * .55)) : n;
    const xc = up === "w" ? x + w - cut * st : x + cut * st, d = up === "w" ? -1 : 1;
    if (v === 3) {
      const sl = Math.min(h * .18, st * .7, w * .22, 140);
      const xTop = Math.max(x + 20, Math.min(x + w - 20, xc + d * sl));
      const xBot = Math.max(x + 20, Math.min(x + w - 20, xc - d * sl));
      [[y, xTop], [y + h - bw, xBot]].forEach(([yy, xp]) => {
        const a0 = up === "w" ? xp : x, a1 = up === "w" ? x + w : xp, b0 = up === "w" ? x : xp, b1 = up === "w" ? xp : x + w;
        R(a0, yy, a1 - a0, bw, { sw: 4 }); R(b0, yy, b1 - b0, bw, { sw: 4, dash: 1 });
      });
      for (let k = 0; k < n; k++) { const c = up === "w" ? x + w - (k + .5) * st : x + (k + .5) * st; R(c - 22, y + bw, 44, h - 2 * bw, { sw: 3, ...(k >= cut ? { dash: 1 } : {}) }); }
      Ln(xBot, y + h, xTop, y, { sw: 4.5 });
    } else {
      R(x, y, w, bw, { sw: 4 }); R(x, y + h - bw, w, bw, { sw: 4 });
      for (let k = 0; k < n; k++) { const c = up === "w" ? x + w - (k + .5) * st : x + (k + .5) * st; R(c - 22, y + bw, 44, h - 2 * bw, { sw: 3 }); }
    }
    const a = up === "w" ? x + w - st / 2 : x + st / 2, b = up === "w" ? x + 60 : x + w - 60;
    stArrow([[a, y + h / 2], [b, y + h / 2]], 2);
  };
  const trepes = trepesD(2), trepes3 = trepesD(3);
  // ---------- televizors: sienas stiprinājums, izmērs pēc diagonāles collās (16:9); aizmugure pret sienu ("n") ----------
  const tvW = d => Math.round(d * 25.4 * 0.8716);
  const tv = (x, y, d = 55) => {
    const w = tvW(d);
    R(x, y, w, 45, { rx: 8 });
    R(x + 18, y + 9, w - 36, 27, { rx: 4, sw: 2.5 });
    R(x + w / 2 - 110, y + 45, 220, 25, { rx: 6, sw: 3 });
  };
  // ---------- virtuves maisītājs (viens vienots krāna veids) un virtuves izlietņu veidi ----------
  const kTap = (tx, ty, sc = 1) => {
    const s = Math.max(0.7, Math.min(1.1, sc)), r = v => +(v * s).toFixed(1);
    Ci(tx, ty, r(24), { sw: 2.8 });
    Ci(tx, ty, r(17), { sw: 2.2 });
    R(+(tx + r(10)).toFixed(1), +(ty - r(6)).toFixed(1), r(46), r(12), { rx: r(5), sw: 2.4 });
    R(+(tx - r(8)).toFixed(1), +ty.toFixed(1), r(16), r(118), { rx: r(8), sw: 2.8 });
    Ln(tx, +(ty + r(16)).toFixed(1), tx, +(ty + r(98)).toFixed(1), { sw: 1.4 });
    Ci(tx, +(ty + r(108)).toFixed(1), r(6.5), { sw: 1.8 });
    Ci(tx, ty, r(14), { sw: 2.4 });
    Ci(tx, ty, r(5), { sw: 1.6, fill: C.furn });
  };
  const drawKSink = (x, y, w, h, kind = "sink", o = {}, inCounter = false) => {
    const padX = inCounter ? Math.min(34, w * 0.05) : 0;
    const padTop = inCounter ? Math.min(38, h * 0.07) : 0;
    const padBot = inCounter ? Math.min(44, h * 0.08) : 0;
    const sx = x + padX, sy = y + padTop, sw = Math.max(240, w - 2 * padX), sh = Math.max(260, h - padTop - padBot);
    const flip = !!(o && o.zav === "l");
    const mx = (u, bw = 0) => +(flip ? (sx + sw - (u - sx) - bw) : u).toFixed(1);
    R(+sx.toFixed(1), +sy.toFixed(1), +sw.toFixed(1), +sh.toFixed(1), { rx: 22, sw: inCounter ? 3.5 : 4 });
    const deck = Math.max(56, Math.min(82, sh * 0.165)), mSide = Math.max(22, Math.min(36, sw * 0.042)), mBot = Math.max(24, Math.min(38, sh * 0.072));
    const by = sy + deck, bh = Math.max(150, sh - deck - mBot), inX = sx + mSide, inW = Math.max(180, sw - 2 * mSide);
    const gap = Math.max(22, Math.min(34, inW * 0.038)), tapY = +(sy + deck * 0.5).toFixed(1), tapSc = Math.min(1.02, Math.max(0.72, sh / 510));
    const bowl = (bx, bw, small = false) => {
      const rx = +Math.min(42, bw * 0.14, bh * 0.14).toFixed(1), hh = small ? bh * 0.78 : bh, yy = small ? by + (bh - hh) * 0.35 : by, x0 = mx(bx, bw);
      R(x0, +yy.toFixed(1), +bw.toFixed(1), +hh.toFixed(1), { rx, sw: 3.2 });
      if (bw > 90 && hh > 110) R(+(x0 + 12).toFixed(1), +(yy + 12).toFixed(1), +(bw - 24).toFixed(1), +(hh - 24).toFixed(1), { rx: +Math.max(8, rx - 10).toFixed(1), sw: 1.5, fill: "none" });
      const dcx = +(x0 + bw / 2).toFixed(1), dcy = +(yy + hh * (small ? 0.5 : 0.45)).toFixed(1), dr = +(Math.min(small ? 24 : 31, bw * 0.12)).toFixed(1);
      Ci(dcx, dcy, dr, { sw: 2.2 });
      Ci(dcx, dcy, +(dr * 0.5).toFixed(1), { sw: 1.5 });
      Ln(+(dcx - dr * 0.34).toFixed(1), dcy, +(dcx + dr * 0.34).toFixed(1), dcy, { sw: 1.3 });
      Ln(dcx, +(dcy - dr * 0.34).toFixed(1), dcx, +(dcy + dr * 0.34).toFixed(1), { sw: 1.3 });
      if (!small && bw > 140) R(+(dcx - 16).toFixed(1), +(yy + 18).toFixed(1), 32, 6, { rx: 3, sw: 1.4 });
    };
    const drainer = (dx, dw) => {
      const x0 = mx(dx, dw), ty = by + 10, th = bh - 20;
      R(x0, +ty.toFixed(1), +dw.toFixed(1), +th.toFixed(1), { rx: 18, sw: 2.2 });
      const ng = Math.max(4, Math.min(6, Math.round((th - 50) / 56))), padG = Math.min(24, dw * 0.11);
      for (let i = 0; i < ng; i++) {
        const gy = +(ty + 32 + (th - 64) * i / (ng - 1)).toFixed(1);
        Ln(+(x0 + padG).toFixed(1), gy, +(x0 + dw - padG).toFixed(1), gy, { sw: 2 });
      }
    };
    let tapX = +(sx + sw / 2).toFixed(1);
    if (kind === "sink1" || kind === "sink1w") {
      bowl(inX, inW);
    } else if (kind === "sink2") {
      const bw = (inW - gap) / 2;
      bowl(inX, bw); bowl(inX + bw + gap, bw);
    } else if (kind === "sink15d") {
      const av = inW - 2 * gap, bw1 = av * 0.42, bw2 = av * 0.22, dw = av - bw1 - bw2;
      bowl(inX, bw1); bowl(inX + bw1 + gap, bw2, true); drainer(inX + bw1 + gap + bw2 + gap, dw);
      tapX = mx(inX + bw1 + gap / 2, 0);
    } else if (kind === "sink2d") {
      const av = inW - 2 * gap, bw = av * 0.33, dw = av - 2 * bw;
      bowl(inX, bw); bowl(inX + bw + gap, bw); drainer(inX + 2 * bw + 2 * gap, dw);
      tapX = mx(inX + bw + gap / 2, 0);
    } else {   // "sink": 1 bļoda ar žāvētāju (noklusētais)
      const av = inW - gap, bw = av * 0.54, dw = av - bw;
      bowl(inX, bw); drainer(inX + bw + gap, dw);
      tapX = mx(inX + bw / 2, 0);
    }
    kTap(tapX, tapY, tapSc);
  };
  const ksink = (x, y, w = 800, h = 520, kind = "sink", o) => drawKSink(x, y, w, h, kind, o, false);
  // ---------- virtuves virsma ar tehniku: moduļi pa kreisi uz labi (ledusskapis, izlietne, trauku mašīna, plīts virsma 2/4 riņķi), pārējais ir skapīši; aizmugure pret sienu ("n") ----------
  const KMOD = { fridge: 600, sink: 800, sink1: 550, sink1w: 700, sink2: 850, sink15d: 950, sink2d: 1150, dish: 600, hob2: 450, hob4: 600 };
  const isCab = k => k === "cab" || /^cab:\d+(?:\.\d+)?$/.test(k);
  const cabW = k => k === "cab" ? 0 : /^cab:(\d+(?:\.\d+)?)$/.test(k) ? +k.slice(4) : -1;
  // Tehniska sešu staru sniegpārsliņa ledusskapim (ArchiCAD tipa plāna apzīmējums).
  const mmSnowflake = (cx, cy, size) => {
    const r = size * 0.34, branch = r * 0.28;
    for (let i = 0; i < 3; i++) {
      const a = i * Math.PI / 3, dx = Math.cos(a) * r, dy = Math.sin(a) * r;
      Ln(cx - dx, cy - dy, cx + dx, cy + dy, { sw: 2.5 });
      for (const sign of [-1, 1]) {
        const ex = cx + sign * dx * 0.58, ey = cy + sign * dy * 0.58;
        const radial = a + (sign < 0 ? Math.PI : 0);
        for (const side of [-1, 1]) {
          const ba = radial + side * 0.82;
          Ln(ex, ey, ex + Math.cos(ba) * branch, ey + Math.sin(ba) * branch, { sw: 2.2 });
        }
      }
    }
  };
  const kRun = (x, y, w, h, order0, o, tr, noDash) => {
    if (w < 1) return;
    const i0 = F.length;
    const list = order0.filter(k => isCab(k) || KMOD[k]);
    const appTot = list.reduce((a, k) => a + (KMOD[k] || 0), 0), fixTot = list.reduce((a, k) => a + (cabW(k) > 0 ? cabW(k) : 0), 0);
    if (!list.includes("cab") && appTot + fixTot < w - 1) list.push("cab");
    const k = appTot > w ? w / appTot : 1, rem = Math.max(0, w - appTot * k), kFix = fixTot > rem ? (fixTot > 0 ? rem / fixTot : 0) : 1, left = Math.max(0, rem - fixTot * kFix), ncab = list.filter(q => q === "cab").length || 1;
    let cx = x;
    list.forEach(m => {
      const cw = cabW(m), mw = cw === 0 ? left / ncab : cw > 0 ? cw * kFix : KMOD[m] * k;
      if (mw < 1) return;
      if (cw >= 0) { R(cx, y, mw, h, { sw: 3 }); if (!noDash) Ln(cx, y + h - 30, cx + mw, y + h - 30, { dash: 1, sw: 2 }); }
      else if (m === "fridge") {
        R(cx, y, mw, h, { sw: 3 });
        // Ledusskapja korpuss ar tehnisku sniegpārsliņas apzīmējumu.
        mmSnowflake(cx + mw / 2, y + h / 2, Math.min(mw, h));
      }
      else if (m === "dish") { R(cx, y, mw, h, { sw: 3 }); R(cx + 40, y + 40, mw - 80, h - 80, { rx: 10, sw: 2.5 }); Ln(cx + 80, y + h - 90, cx + mw - 80, y + h - 90, { sw: 3 }); Ci(cx + mw / 2, y + h / 2 - 20, 90, { sw: 2 }); }
      else if (/^sink/.test(m)) {
        R(cx, y, mw, h, { sw: 3 });
        drawKSink(cx, y, mw, h, m, o, true);
      } else {
        R(cx, y, mw, h, { sw: 3 });
        const two = m === "hob2", hw = two ? 300 : 560, hd = two ? 520 : 520, hx = cx + (mw - hw) / 2, hy = y + (h - hd) / 2;
        R(hx, hy, hw, hd, { rx: 20, sw: 4 });
        const pts = two ? [[hx + hw / 2, hy + hd * .27, 80], [hx + hw / 2, hy + hd * .73, 100]] : [[hx + hw * .27, hy + hd * .27, 100], [hx + hw * .73, hy + hd * .27, 80], [hx + hw * .27, hy + hd * .73, 80], [hx + hw * .73, hy + hd * .73, 100]];
        pts.forEach(([a, b, r]) => { Ci(a, b, r, s); Ci(a, b, r * .5, { sw: 2.5 }); });
      }
      cx += mw;
    });
    if (!noDash) Ln(x, y + h - 30, x + w, y + h - 30, { dash: 1, sw: 1.6 });
    if (tr) for (let i = i0; i < F.length; i++) F[i].tr = tr + (F[i].tr ? " " + F[i].tr : "");
  };
  const kitchen = (x, y, w, h, mods = ["sink", "dish", "hob4", "fridge"], o) => {
    const sk = mods.find(m => /^sink/.test(m)), hb = mods.find(m => /^hob/.test(m));
    const has = k => mods.find(m => m === k || (k === "hob" && /^hob/.test(m)) || (k === "sink" && /^sink/.test(m)));
    // ja sarakstā ir "cab", tas ir paša lietotāja secība (pa kreisi uz labi); citādi vecā noklusētā secība
    const order = mods.some(isCab) ? mods.filter(k => isCab(k) || KMOD[k]) : ["fridge", "cab", "sink", "dish", "cab", "hob", "cab"].map(k => k === "hob" ? hb : k === "sink" ? sk : k).filter(k => k === "cab" || (k && has(k)));
    kRun(x, y, w, h, order, o);
  };
  // ---------- L-veida virtuve: pamatspārns A (w garumā gar ziemeļu sienu) + sānu spārns B (L kopējā garumā kreisajā "l" vai labajā "r" pusē), dziļums h ----------
  const kSplitL = mods => {
    const arr = Array.isArray(mods) ? mods : ["fridge", "cab", "sink", "dish", "corner", "cab", "hob4", "cab"];
    const ci = arr.indexOf("corner");
    if (ci >= 0) return [arr.slice(0, ci), arr.slice(ci + 1)];
    const sk = arr.find(m => /^sink/.test(m)), hb = arr.find(m => /^hob/.test(m));
    const mA = ["fridge", "cab", sk, arr.includes("dish") ? "dish" : null].filter(Boolean);
    const mB = ["cab", hb, "cab"].filter(Boolean);
    return [mA, mB];
  };
  const kitchenL = (x, y, w = 2600, h = 600, L = 1800, side = "r", mods = ["fridge", "cab", "sink", "dish", "corner", "cab", "hob4", "cab"], o) => {
    const d = Math.min(h, w - 100, L - 100), lenA = Math.max(0, w - d), lenB = Math.max(0, L - d);
    const [mA, mB] = kSplitL(mods);
    const left = side === "l", cx0 = left ? x : x + w - d;
    R(cx0, y, d, d, { sw: 3 });   // stūra skapītis (h × h)
    if (left) {
      kRun(x + d, y, lenA, d, mA.slice().reverse(), o, null, true);
      kRun(0, 0, lenB, d, mB.slice().reverse(), o, `translate(${x} ${y + L}) rotate(-90)`, true);
      Ln(x + d - 30, y + d - 30, x + w, y + d - 30, { dash: 1, sw: 1.6 });
      Ln(x + d - 30, y + d - 30, x + d - 30, y + L, { dash: 1, sw: 1.6 });
      Pth(`M ${x} ${y} H ${x + w} V ${y + d} H ${x + d} V ${y + L} H ${x} Z`, { fill: "none", sw: 4 });
    } else {
      kRun(x, y, lenA, d, mA, o, null, true);
      kRun(0, 0, lenB, d, mB, o, `translate(${x + w} ${y + d}) rotate(90)`, true);
      Ln(x, y + d - 30, x + w - d + 30, y + d - 30, { dash: 1, sw: 1.6 });
      Ln(x + w - d + 30, y + d - 30, x + w - d + 30, y + L, { dash: 1, sw: 1.6 });
      Pth(`M ${x} ${y} H ${x + w} V ${y + L} H ${x + w - d} V ${y + d} H ${x} Z`, { fill: "none", sw: 4 });
    }
  };

  // ---------- Papildu mēbeles un tehnika: viens simbols mmF(x, y, w, h, veids) ----------
  // Veidu saraksts un noklusētie izmēri ņemti no egmalt/house-planner mēbeļu kataloga (MIT licence, skat. docs/TRESO_PUSU_LICENCES.md);
  // plāna simboli zīmēti šeit ar SBE palīgiem. Priekšpuse ir apakšējā (dienvidu) mala; pagriež redaktors.
  const mmF = (x, y, w, h, k) => {
    const cx = x + w / 2, cy = y + h / 2, m = Math.min(w, h);
    if (k === "kgaldsR") { Ci(cx, cy, m / 2); Ci(cx, cy, m / 2 - 40, { sw: 2.5 }); Ci(cx + m * .08, cy - m * .06, m * .13, { sw: 2.5 }); Ci(cx + m * .08, cy - m * .06, m * .075, { sw: 2 }); Ln(cx + m * .155, cy - m * .06, cx + m * .2, cy - m * .06, { sw: 2.5 }); return; }
    if (k === "augs") { Ci(cx, cy, m / 2); Ci(cx, cy, m * .18, { sw: 3 }); for (let a = 0; a < 6; a++) { const t = a * Math.PI / 3; Ln(cx + Math.cos(t) * m * .2, cy + Math.sin(t) * m * .2, cx + Math.cos(t) * m * .46, cy + Math.sin(t) * m * .46, { sw: 2.5 }); } return; }
    if (k === "boilers") { Ci(cx, cy, m / 2); Ci(cx, cy, m * .34, { sw: 2.5 }); Ln(cx - m * .12, cy, cx + m * .12, cy, { sw: 3 }); Ln(cx, cy - m * .12, cx, cy + m * .12, { sw: 3 }); return; }
    if (k === "bkresls") { Ci(cx, cy, m * .42); Pth(`M ${cx - m * .36} ${cy - m * .3} Q ${cx} ${cy - m * .62} ${cx + m * .36} ${cy - m * .3}`, { sw: 6 }); for (let a = 0; a < 5; a++) { const t = a * 2 * Math.PI / 5 + .3; Ln(cx, cy, cx + Math.cos(t) * m * .5, cy + Math.sin(t) * m * .5, { sw: 2 }); } return; }
    R(x, y, w, h, { rx: k === "vanna" ? 60 : 12 });
    if (k === "kumode") { const n = Math.max(2, Math.round(w / 500)); for (let i = 1; i < n; i++) Ln(x + w * i / n, y, x + w * i / n, y + h, { sw: 2.5 }); Ln(x, y + h - 30, x + w, y + h - 30, { sw: 2, dash: 1 }); for (let i = 0; i < n; i++) Ci(x + w * (i + .5) / n, y + h + 22, 12, { sw: 2.5 }); }
    else if (k === "plaukts") { const n = Math.max(2, Math.round(w / 400)); for (let i = 1; i < n; i++) Ln(x + w * i / n, y, x + w * i / n, y + h, { sw: 2.5 }); Ln(x, y + 30, x + w, y + 30, { sw: 2.5 }); }
    else if (k === "kgalds") { R(x + 50, y + 50, w - 100, h - 100, { rx: 8, sw: 2.5 }); const qx = x + w * .62, qy = cy; Ci(qx, qy, Math.min(80, m * .15), { sw: 2.5 }); Ci(qx, qy, Math.min(48, m * .09), { sw: 2 }); Ln(qx + Math.min(48, m * .09), qy, qx + Math.min(48, m * .09) + 26, qy, { sw: 2.5 }); R(x + w * .16, cy - m * .17, w * .22, m * .34, { rx: 4, sw: 2 }); Ln(x + w * .16 + 22, cy - m * .17, x + w * .16 + 22, cy + m * .17, { sw: 1.4 }); }
    else if (k === "zgalds") { R(x + 50, y + 50, w - 100, h - 100, { rx: 8, sw: 2.5 }); }
    else if (k === "tvgalds") { Ln(x, y + h - 40, x + w, y + h - 40, { sw: 2.5 }); const n = Math.max(2, Math.round(w / 550)); for (let i = 1; i < n; i++) Ln(x + w * i / n, y + h - 40, x + w * i / n, y + h, { sw: 2.5 }); }
    else if (k === "ledus") {
      // Atsevišķā ledusskapja simbols ar tehnisku sniegpārsliņu.
      mmSnowflake(cx, cy, m);
    }
    else if (k === "tmasina") { R(x + 40, y + 40, w - 80, h - 80, { rx: 10, sw: 2.5 }); Ci(cx, cy - 20, Math.min(90, m * .16), { sw: 2 }); Ln(x + 80, y + h - 90, x + w - 80, y + h - 90, { sw: 3 }); }
    else if (k === "plits") { const r = m * .15; [[.28, .28, 1.1], [.72, .28, .85], [.28, .72, .85], [.72, .72, 1.1]].forEach(([a, b, q]) => { Ci(x + w * a, y + h * b, r * q, { sw: 3 }); Ci(x + w * a, y + h * b, r * q * .5, { sw: 2 }); }); }
    else if (k === "vanna") { R(x + 70, y + 70, w - 140, h - 140, { rx: Math.min(260, (h - 140) / 2), sw: 3 }); Ci(x + 230, cy, 28, { sw: 2.5 }); Ci(x + 110, cy, 22, { sw: 2.5 }); }
    else if (k === "vskapis") {
      const bw = Math.min(w * .7, 520), bh = Math.max(180, h - 135), bx = cx - bw / 2, by = y + 76, rx = Math.min(70, bw * .24, bh * .28);
      R(bx, by, bw, bh, { rx, sw: 3.4 });
      R(bx + 12, by + 12, bw - 24, bh - 24, { rx: Math.max(12, rx - 10), sw: 1.4, fill: "none" });
      Ci(cx, by + bh / 2, 20, { sw: 2.2 }); Ci(cx, by + bh / 2, 9, { sw: 1.4 });
      bTap(cx, y + 38, "n", Math.min(1, h / 460));
    }
    else if (k === "pakaramais") { Ln(x + 40, cy, x + w - 40, cy, { sw: 5 }); const n = Math.max(3, Math.round(w / 160)); for (let i = 0; i < n; i++) { const px = x + 80 + (w - 160) * i / (n - 1); Ln(px - 30, y + 40, px + 30, y + h - 40, { sw: 2.5 }); } }
    else if (k === "apavi") { Ln(x, cy, x + w, cy, { sw: 2.5 }); const n = Math.max(2, Math.round(w / 400)); for (let i = 1; i < n; i++) Ln(x + w * i / n, y, x + w * i / n, y + h, { sw: 2.5 }); }
    else if (k === "kamins") { R(x + w * .18, y + h * .3, w * .64, h * .7, { sw: 3 }); Pth(`M ${cx - w * .12} ${y + h * .9} Q ${cx - w * .16} ${y + h * .62} ${cx} ${y + h * .45} Q ${cx + w * .16} ${y + h * .62} ${cx + w * .12} ${y + h * .9}`, { sw: 2.5 }); Ci(cx, y + h * .14, Math.min(90, m * .12), { sw: 2.5 }); }
    else if (k === "krasns") { R(x + 60, y + 60, w - 120, h - 120, { sw: 3 }); Ci(x + w * .3, y + h * .32, Math.min(110, m * .14), { sw: 2.5 }); R(x + w * .25, y + h - 60, w * .5, 60, { sw: 4 }); Ln(x, y, x + 60, y + 60, { sw: 2 }); Ln(x + w, y, x + w - 60, y + 60, { sw: 2 }); }
    else if (k === "gkatls") { R(x + 40, y + 40, w - 80, h - 80, { rx: 8, sw: 2.5 }); Ci(cx - w * .2, y + h + 26, 14, { sw: 2.5 }); Ci(cx + w * .2, y + h + 26, 14, { sw: 2.5 }); Ln(cx - 50, cy, cx + 50, cy, { sw: 3 }); }
  };
