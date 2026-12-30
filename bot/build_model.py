"""MM Homes modeļu bots, 1. solis: model.json -> A3 lapa (plāns ar mēbelēm + 4 fasādes), HTML LV un EN.

Lietošana:  python build_model.py MAJAS/30m2/MM-30-01/model.json
Rezultāts:  <modeļa mape>/rasejumi/<id>_LV.html un <id>_EN.html

Noformējums nāk no SBE šablona (sablons/sbe = kopija no SBE-ARHITEKTS/sablons/arhitekts).
Šablona failus nemaina: rev. bloks, sienu biezumi un lapas izkārtojums tiek ielikti, būvējot.
"""
import base64, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
SBE = os.path.join(HERE, 'sablons', 'sbe')
REV = 100  # iekšējs datu konteiners, lapā netiek rādīts


def hip_deg(m):
    """Četrslīpju jumta galu slīpums grādos, 0 = nav četrslīpju. Šaurai mājai gali ir stāvāki, lai slīpnes satiekas korē (tas pats lapa.html hipOf)."""
    import math
    j = m.get('jumts') or {}
    forma = str(j.get('forma') or '').lower()
    if forma in ('vienslipa', 'parapets') or not (float(j.get('hip') or 0) or (forma.startswith(('cetr', 'četr')) and not (m.get('projekts') or {}).get('ov_side'))):
        return 0
    pitch, ov = float(j.get('pitch') or 30), float(j.get('ov') or 0)
    rise = (m['D'] / 2 + ov) * math.tan(math.radians(pitch))
    run = min(rise / math.tan(math.radians(float(j.get('hip') or 0) or pitch)), m['W'] / 2 + ov)
    return round(math.degrees(math.atan(rise / run)), 2)


def js(o):
    return json.dumps(o, ensure_ascii=False)


# RAL toņi, ko piedāvā redaktors (logu rāmji, aplodas)
RAL = {'RAL 7016': '#383E42', 'RAL 7024': '#474A50', 'RAL 7021': '#2F3234', 'RAL 7035': '#C5C7C4', 'RAL 9005': '#0E0E10',
       'RAL 9010': '#F1ECE1', 'RAL 9016': '#F1F0EA', 'RAL 8017': '#45322E', 'RAL 8019': '#3D3635'}


STAIRS = ('kapnes', 'kapnesL', 'trepes')


def _kapnes_abos_stavos(m):
    """[MM] Kāpnes (taisnas, L, redeļu) rāda abos stāvos: 1. stāvā ar griezuma līniju (v=3, raustīts virs griezuma), mansardā pilnas. Redeļu kāpnes abos stāvos pilnas.
    Ja ielikts tikai vienā stāvā, otrā parādās tajā pašā vietā. Bez mansarda nekas nemainās. Atgriež (m grozīts, mansarda lauki)."""
    lf = m.get('loft')
    if not lf:
        return m, {}
    def base(f):   # arī ligzdoti pagriezieni
        while f and f[0] == '_rot':
            f = f[4]
        return f
    def nm(f):   # detalizācija (…1, …3) nemaina veidu
        return re.sub(r'[13]$', '', str(base(f)[0]))
    def is_st(f):
        return nm(f) in STAIRS
    def rots(f):
        a = []
        while f and f[0] == '_rot':
            a.append(f[1]); f = f[4]
        return tuple(a)
    def key(f):
        b = base(f)
        return (nm(f), round(b[1]), round(b[2]), rots(f))
    def cut(f):
        if f[0] == '_rot':
            return [f[0], f[1], f[2], f[3], cut(f[4])]
        if nm(f) == 'trepes':   # redeļu kāpnes vienmēr pilnas, bez griezuma līnijas
            return f
        return [nm(f) + '3'] + list(f[1:])
    g_all, l_all = list(m.get('furniture', [])), list(lf.get('furniture', []))
    st = {}
    for f in g_all + l_all:
        if is_st(f):
            st.setdefault(key(f), f)
    g_new = [f for f in g_all if not is_st(f)] + [cut(f) for f in st.values()]
    l_new = [f for f in l_all if not is_st(f)] + list(st.values())
    return {**m, 'furniture': g_new}, {**lf, 'furniture': l_new}


def rev_block(m, rev=REV):
    keys = ['level', 'W', 'D', 'rooms', 'doors', 'windows', 'axes', 'stampAt', 'stampScale', 'levelAt', 'innerDims', 'userDims', 'gabMeri', 'slantDims',
            'wallTags', 'sections', 'gableWins', 'ceiling', 'ceilingNote', 'planNotes', 'winOk', 'noLeaf', 'decor', 'entryInChain', 'porch', 'terraces', 'axOff', 'posts', 'railings', 'freeWalls', 'apbuve', 'dimOff', 'wallCuts', 'wallPad', 'draw2d', 'sienas_v2']
    rv = {'id': 'A', 'rev': rev, 'short': m['nosaukums'], 'marks': True, 'openRooms': [], 'fixtures': [], 'openings': [],
          'poly': m.get('poly') or [[0, 0], [m['W'], 0], [m['W'], m['D']], [0, m['D']]], 'recess': m.get('recess', {})}
    rv.update({k: m[k] for k in keys if k in m})
    if rv.get('draw2d'):   # [MM] 2D zīmējumi: katrā stāvā tikai savi
        rv['draw2d'] = [d for d in rv['draw2d'] if (d.get('lv') or 'main') == ('loft' if rev != REV else 'main')]
    if (m.get('loft')):
        rv['loftLevel'] = m['loft'].get('level')
    rv['wcs'] = [f[1:] for f in m.get('furniture', []) if f[0] == 'toilet']   # tualetes pamatu plāna Ø110 izvadam (mm-pamati.js)
    calls = []
    def call(f):
        if f[0] == '_rot':   # pagriezta mēbele: ["_rot", grādi, cx, cy, [mēbele]] (redaktors)
            return ('{ const i0 = F.length; ' + call(f[4]) + f' for (let i = i0; i < F.length; i++) F[i].tr = "rotate({f[1]:g} {f[2]:g} {f[3]:g})" + (F[i].tr ? " " + F[i].tr : ""); }}')
        return f"{f[0]}({', '.join(js(a) for a in f[1:])});"
    for f in m.get('furniture', []):
        calls.append('    ' + call(f))
    return ('  // ---------- MM modelis: %s ----------\n  {\n    const rv = %s;\n%s\n    rv.furn = F.splice(0);\n    V.push(rv);\n  }\n'
            % (m['id'], js(rv), '\n'.join(calls)))


def _ov_per_edge(cad):
    """[MM] jumta pārkare pa malām: projekts.ov_side = {north, south, east, west} (mm, 0 = fasāde līdz jumtam). Nav norādīts = jumts.ov visām malām (izvade nemainās).
    Fasādes skatā kreisā/labā mala un mala pie sienas tiek ņemtas no šīs malas pārkares, nevis no globālā ROOF.ov."""
    import re
    i = cad.index('function elevation(parent, v, side')
    j = cad.index('\nfunction ', i + 10)
    body = cad[i:j]
    k = body.index('const eEdge = MN ? MN.eE : LP ? LP.eE : ROOF.eave - ROOF.ov * tan')
    head, rest = body[:k], body[k:]
    ins = ('const _OV = (window.AR && AR.projekts && AR.projekts.ov_side) || {}, _od = q => (_OV[q] != null && !isNaN(+_OV[q])) ? +_OV[q] : ROOF.ov;\n'
           '  const _LR = { south: ["west", "east"], north: ["east", "west"], east: ["south", "north"], west: ["north", "south"] }[side] || ["west", "east"];\n'
           '  const OVL = _od(_LR[0]), OVR = _od(_LR[1]), OVV = endV ? ROOF.ov : _od(side);\n  ')
    rest = rest.replace('ROOF.eave - ROOF.ov * tan', 'ROOF.eave - OVV * tan', 1)
    rest = rest.replace('(v.D / 2 + ROOF.ov) * tan', '(v.D / 2 + OVV) * tan', 1)
    for a, b in [('span + 2 * ROOF.ov', 'span + OVL + OVR'), ('span / 2 + ROOF.ov', 'span / 2 + OVR'), ('span + ROOF.ov', 'span + OVR'),
                 ('(uV + ROOF.ov)', '(uV + OVL)'), ('ROOF.ov + LCX', 'OVL + LCX'), ('ROOF.ov + 1300', 'OVR + 1300'), ('-ROOF.ov', '-OVL')]:
        rest = rest.replace(a, b)
    # gala fasāde: spāru gali kreisajā un labajā pusē var būt dažādā augstumā
    rest = rest.replace('const eT = eEdge + thV, cov', 'const eT = eEdge + thV, eTL = ROOF.eave - OVL * tan + thV, eTR = ROOF.eave - OVR * tan + thV, cov', 1)
    rest = rest.replace('const zA = sd < 0 ? eT : ridgeTop, zB = sd < 0 ? ridgeTop : eT;', 'const zA = sd < 0 ? eTL : ridgeTop, zB = sd < 0 ? ridgeTop : eTR;', 1)
    rest = rest.replace('P(-OVL, eT - vt), P(-OVL, eT), P(span / 2, ridgeTop), P(span + OVR, eT), P(span + OVR, eT - vt)', 'P(-OVL, eTL - vt), P(-OVL, eTL), P(span / 2, ridgeTop), P(span + OVR, eTR), P(span + OVR, eTR - vt)', 1)
    rest = rest.replace('P(-OVL - 20, eT + 5), P(span / 2, ridgeTop + 5), P(span + OVR + 20, eT + 5), P(span + OVR + 20, eT - cov), P(span / 2, ridgeTop - cov), P(-OVL - 20, eT - cov)',
                        'P(-OVL - 20, eTL + 5), P(span / 2, ridgeTop + 5), P(span + OVR + 20, eTR + 5), P(span + OVR + 20, eTR - cov), P(span / 2, ridgeTop - cov), P(-OVL - 20, eTL - cov)', 1)
    rest = rest.replace('if (ROOF.ov > 0 && !FAS) {', 'if ((OVL > 0 || OVR > 0 || _OV[side] > 0) && !FAS) {', 1)
    rest = rest.replace('if (ROOF.ov > 0 && !gable)', 'if (OVV > 0 && !gable)', 1)
    cad = cad[:i] + head + ins + rest + cad[j:]
    return cad


def _mm_extra(cad):
    """[MM] papildinājumi pēc _ov_per_edge: stabu augstums (q.h, nogriežas pie jumta pārkares), fasādes tonis pa pusēm, pārkares tonis."""
    TINT = ('function mmTint(g, hex) {   // [MM] apdares tekstūras pārkrāsošana ar SVG filtru (saglabā dēļu zīmējumu): out = krāsa × (0,55 + 0,45 × gaišums / vidējais)\n'
            '  const id = "tn" + Math.random().toString(36).slice(2, 8), L = Math.max(.05, +((window.AR && AR.projekts && AR.projekts.fasade_lum) || .25)), k = .45 / L;\n'
            '  const c = [1, 3, 5].map(i => parseInt(String(hex).slice(i, i + 2), 16) / 255 || 0);\n'
            '  const f = el("filter", { id, "color-interpolation-filters": "sRGB", x: 0, y: 0, width: 1, height: 1 }, g);\n'
            '  el("feColorMatrix", { type: "matrix", values: c.map(v => [v * k * .299, v * k * .587, v * k * .114, 0, v * .55].map(n => n.toFixed(4)).join(" ")).join(" ") + " 0 0 0 1 0" }, f);\n'
            '  return id;\n}\n'
            'function mmFacSegs(v, side) {   // [MM] fasādes atsevišķas sienas (plaknes): mājas kontūras malas, kas skatās uz šo pusi; [{u0, u1}] fasādes koordinātēs\n'
            '  const P = v.poly || [], n = P.length, ar = P.reduce((s, q, i) => s + q[0] * P[(i + 1) % n][1] - P[(i + 1) % n][0] * q[1], 0) > 0 ? 1 : -1, nm = { north: [0, -1], south: [0, 1], west: [-1, 0], east: [1, 0] }[side], out = [];\n'
            '  P.forEach((a, i) => { const b = P[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], o = ar > 0 ? [dy, -dx] : [-dy, dx]; if (!(o[0] * nm[0] + o[1] * nm[1] > 0)) return;\n'
            '    const hz = side === "north" || side === "south", f = q => hz ? (side === "north" ? v.W - q[0] : q[0]) : (side === "east" ? v.D - q[1] : q[1]), u0 = f(a), u1 = f(b); if (Math.abs(u1 - u0) > 1) out.push({ u0: Math.min(u0, u1), u1: Math.max(u0, u1) }); });\n'
            '  out.sort((p, q) => p.u0 - q.u0);\n'
            '  const ex = { north: Math.min(...P.map(q => q[1])), south: Math.max(...P.map(q => q[1])), west: Math.min(...P.map(q => q[0])), east: Math.max(...P.map(q => q[0])) }[side], SP = side === "north" || side === "south" ? v.W : v.D;   // [MM] ieliekuma siena (atkāpta no ārējās plaknes) beidzas pie karnīzes; virs tās tā pati ārējās plaknes siena\n'
            '  P.forEach((a, i) => { const b = P[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], o = ar > 0 ? [dy, -dx] : [-dy, dx]; if (!(o[0] * nm[0] + o[1] * nm[1] > 0)) return;\n'
            '    const hz = side === "north" || side === "south", f = q => hz ? (side === "north" ? v.W - q[0] : q[0]) : (side === "east" ? v.D - q[1] : q[1]), u0 = Math.min(f(a), f(b)), u1 = Math.max(f(a), f(b)), c = hz ? a[1] : a[0], sg = out.find(q => Math.abs(q.u0 - u0) < 2 && Math.abs(q.u1 - u1) < 2); if (sg) sg.rec = Math.abs(c - ex) > 1; });\n'
            '  const outer = out.filter(q => !q.rec); let cur = 0; const gaps = [];\n'
            '  outer.forEach(q => { if (q.u0 > cur + 1) gaps.push([cur, q.u0]); cur = Math.max(cur, q.u1); }); if (cur < SP - 1) gaps.push([cur, SP]);\n'
            '  gaps.forEach(g => { const ow = outer.find(q => Math.abs(q.u1 - g[0]) < 2) || outer.find(q => Math.abs(q.u0 - g[1]) < 2); if (ow) (ow.ext = ow.ext || []).push(g); });\n'
            '  return out;\n}\nwindow.mmFacSegs = mmFacSegs;\n'
            'function mmFacPick(v, side, u, z, eE) {   // [MM] siena fasādē punktā (u, z): ieliekuma siena tikai zem karnīzes, virs tās pieder ārējās plaknes sienai\n'
            '  const sg = mmFacSegs(v, side), s = sg.find(q => u >= q.u0 && u <= q.u1); if (!s || !s.rec || z == null || z <= eE) return s || null;\n'
            '  return sg.find(q => (q.ext || []).some(g => u >= g[0] - 1 && u <= g[1] + 1)) || s;\n}\nwindow.mmFacPick = mmFacPick;\n'
            'function mmFacEdges(v) {   // [MM] mājas kontūras malas ar fasādes pusi un u-diapazonu: [{side, u0, u1, a, b}]\n'
            '  const P = v.poly || [], n = P.length, ar = P.reduce((s, q, i) => s + q[0] * P[(i + 1) % n][1] - P[(i + 1) % n][0] * q[1], 0) > 0 ? 1 : -1, out = [];\n'
            '  P.forEach((a, i) => { const b = P[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], o = ar > 0 ? [dy, -dx] : [-dy, dx]; if (!dx && !dy) return;\n'
            '    const side = Math.abs(o[0]) > Math.abs(o[1]) ? (o[0] > 0 ? "east" : "west") : (o[1] > 0 ? "south" : "north"), hz = side === "north" || side === "south", f = q => hz ? (side === "north" ? v.W - q[0] : q[0]) : (side === "east" ? v.D - q[1] : q[1]), u0 = f(a), u1 = f(b);\n'
            '    out.push({ side, u0: Math.min(u0, u1), u1: Math.max(u0, u1), a, b }); });\n'
            '  return out;\n}\nwindow.mmFacEdges = mmFacEdges;\n'
            'function mmFacEdge(v, p, tol) {   // [MM] tuvākā kontūras mala punktam plānā (p = [x, y]) ne tālāk par tol\n'
            '  let best = null;\n'
            '  mmFacEdges(v).forEach(e => { const dx = e.b[0] - e.a[0], dy = e.b[1] - e.a[1], L2 = dx * dx + dy * dy, t = Math.max(0, Math.min(1, ((p[0] - e.a[0]) * dx + (p[1] - e.a[1]) * dy) / L2)), d = Math.hypot(p[0] - e.a[0] - t * dx, p[1] - e.a[1] - t * dy); if (d <= tol && (!best || d < best.d)) best = Object.assign({ d }, e); });\n'
            '  return best;\n}\nwindow.mmFacEdge = mmFacEdge;\n'
            'function mmParkHex(side) { const P = (window.AR && AR.projekts) || {}, q = (P.parkare_side || {})[side]; return q || P.parkare_hex || null; }   // [MM] jumta pārkares tonis pa fasādes pusēm (projekts.parkare_side), citādi viens visai mājai\n'
            'function mmFasHex(side, d) { const P = (window.AR && AR.projekts) || {}, q = (P.fascia_side || {})[side]; return q || P.fascia_hex || mmParkHex(side) || d; }   // [MM] fascijas dēļa (vējmalas) tonis: pa pusēm (projekts.fascia_side), visai mājai (fascia_hex), citādi kā jumta pārkare\n'
            'function mmRoofFill(d) { const P = (window.AR && AR.projekts) || {}, hx = P.jumta_hex || "#40464b"; if (P.jumta_tex !== "spanish") return P.jumta_hex || d;   // [MM] Spanish tiles: svg raksts (jumta tonis + viļņoti rindu loki)\n'
            '  const id = "mmSpanish" + hx.slice(1); if (!document.getElementById(id)) { let h = document.getElementById("mmPatHost"); if (!h) { h = document.createElementNS("http://www.w3.org/2000/svg", "svg"); h.id = "mmPatHost"; h.setAttribute("width", 0); h.setAttribute("height", 0); h.style.position = "absolute"; document.body.appendChild(h); }\n'
            '    h.insertAdjacentHTML("beforeend", `<defs><pattern id="${id}" width="320" height="240" patternUnits="userSpaceOnUse"><rect width="320" height="240" fill="${hx}"/><g fill="none" stroke="#000" stroke-opacity=".38" stroke-width="7"><path d="M0 60Q40 20 80 60T160 60T240 60T320 60"/><path d="M-80 180Q-40 140 0 180T80 180T160 180T240 180T320 180"/></g><g fill="none" stroke="#fff" stroke-opacity=".14" stroke-width="5"><path d="M0 52Q40 12 80 52T160 52T240 52T320 52"/><path d="M0 172Q40 132 80 172T160 172T240 172T320 172"/></g></pattern></defs>`); }\n'
            '  return `url(#${id})`; }\n'
            'function mmSideHex(side) { const q = ((window.AR && AR.projekts && AR.projekts.fasade_side) || {})[side]; return q ? (q.hex || q) : null; }\n')
    a = 'function cadPlan(parent, v, opt = {}) {'
    assert a in cad, 'SBE cad.js: nav atrasts cadPlan'
    cad = cad.replace(a, TINT + a, 1)
    # [MM] mēbeļu teksts (piem. veļasmašīnas iniciāļi "VM")
    a = '    if (f.t === "l") el("line", { x1: f.x1, y1: f.y1, x2: f.x2, y2: f.y2, stroke: f.stroke || C.furn, "stroke-width": f.sw || 7, "stroke-linecap": "round", ...(f.dash ? { "stroke-dasharray": "50 35" } : {}), ...(f.tr ? { transform: f.tr } : {}) }, g);'
    assert a in cad, 'SBE cad.js: nav atrasta furniture līnija'
    cad = cad.replace(a, a + '\n    if (f.t === "tx") { const t_ = el("text", { x: f.x, y: f.y, "text-anchor": "middle", "dominant-baseline": "central", "font-size": f.fs || 140, "font-family": "Barlow, sans-serif", "font-weight": f.fw || 700, fill: f.fill || C.furn, ...(f.tr ? { transform: f.tr } : {}) }, g); t_.textContent = f.tx; }', 1)
    a = '  const Pth = (d, o = {}) => F.push({ t: "p", d, sw: S, ...o });'
    assert a in cad, 'SBE cad.js: nav atrasts Pth'
    cad = cad.replace(a, a + '\n  const Tx = (x, y, tx, o = {}) => F.push({ t: "tx", x, y, tx, ...o });', 1)
    # [MM] WC / vannas istabas izlietne ar detalizētu krānu
    a = 'const basin = (x, y, w, h, wall) => {'
    assert a in cad, 'SBE cad.js: nav atrasts basin'
    i0 = cad.index(a); i1 = cad.index('\n  };', i0) + 5
    cad = cad[:i0] + '''const bTap = (tx, ty, wall = "n", sc = 1) => {   // [MM] WC / vannas istabas izlietnes maisītājs (krāns)
    const s2 = Math.max(0.68, Math.min(1.05, sc)), r = v => +(v * s2).toFixed(1);
    const tr = `translate(${(+tx).toFixed(1)} ${(+ty).toFixed(1)}) rotate(${({ n: 0, e: 90, s: 180, w: 270 }[wall] || 0)})`;
    Ci(0, 0, r(22), { sw: 2.6, tr });
    Pth(`M ${r(-10)} 0 L ${r(-7.5)} ${r(96)} Q 0 ${r(104)} ${r(7.5)} ${r(96)} L ${r(10)} 0 Z`, { sw: 2.6, tr });
    Ln(r(-4), r(88), r(4), r(88), { sw: 1.5, tr });
    Ci(0, 0, r(15), { sw: 2.4, tr });
    R(r(-5.5), r(-4), r(11), r(46), { rx: r(4.5), sw: 2.2, tr });
    Ci(0, 0, r(4), { sw: 1.4, fill: C.furn, tr });
  };
  const basin = (x, y, w, h, wall = "n") => {   // [MM] WC / vannas istabas izlietne ar krānu, dubultu malu un noteci
    wall = wall || "n";
    R(x, y, w, h, { rx: 14 });
    const horiz = wall === "n" || wall === "s", dep = horiz ? h : w, wid = horiz ? w : h;
    const deck = Math.max(66, Math.min(86, dep * 0.19)), side = Math.max(44, Math.min(72, wid * 0.12)), front = Math.max(38, Math.min(58, dep * 0.12));
    const bw = horiz ? Math.max(180, Math.min(480, w - 2 * side)) : Math.max(160, Math.min(350, w - deck - front));
    const bh = horiz ? Math.max(160, Math.min(350, h - deck - front)) : Math.max(180, Math.min(480, h - 2 * side));
    const bx = wall === "w" ? x + deck : wall === "e" ? x + w - deck - bw : x + (w - bw) / 2;
    const by = wall === "n" ? y + deck : wall === "s" ? y + h - deck - bh : y + (h - bh) / 2;
    const rx = +Math.min(105, bw * 0.28, bh * 0.28).toFixed(1);
    R(+bx.toFixed(1), +by.toFixed(1), +bw.toFixed(1), +bh.toFixed(1), { rx, sw: 3.8 });
    if (bw > 120 && bh > 120) R(+(bx + 13).toFixed(1), +(by + 13).toFixed(1), +(bw - 26).toFixed(1), +(bh - 26).toFixed(1), { rx: +Math.max(14, rx - 11).toFixed(1), sw: 1.5, fill: "none" });
    Ci(+(bx + bw / 2).toFixed(1), +(by + bh / 2).toFixed(1), 22, { sw: 2.4 });
    Ci(+(bx + bw / 2).toFixed(1), +(by + bh / 2).toFixed(1), 10, { sw: 1.5 });
    const tx = wall === "e" ? x + w - deck * 0.5 : wall === "w" ? x + deck * 0.5 : x + w / 2;
    const ty = wall === "n" ? y + deck * 0.5 : wall === "s" ? y + h - deck * 0.5 : y + h / 2;
    bTap(tx, ty, wall, Math.min(1, dep / 440));
  };''' + cad[i1:]
    # [MM] detalizēta veļasmašīna ar vadības paneli un izvēles iniciāļiem (piem. "VM")
    a = 'const washer = (x, y) => { R(x, y, 600, 600, { rx: 20 }); Ci(x + 300, y + 330, 190, s); Ci(x + 300, y + 330, 140, s); R(x + 60, y + 40, 200, 60, { rx: 10, sw: 3 }); };'
    assert a in cad, 'SBE cad.js: nav atrasts washer'
    cad = cad.replace(a, '''const washer = (x, y, txt) => {   // [MM] detalizēta veļasmašīna ar vadības paneli, cilindru un izvēles iniciāļiem (piem. "VM")
    const lb = txt && typeof txt === "object" ? String(txt.txt || "").trim() : String(txt || "").trim();
    R(x, y, 600, 600, { rx: 24 });
    R(x + 18, y + 18, 564, 564, { rx: 16, sw: 1.8, fill: "none" });
    Ln(x + 18, y + 116, x + 582, y + 116, { sw: 2.8 });
    R(x + 42, y + 40, 174, 56, { rx: 10, sw: 2.8 });
    Ln(x + 66, y + 78, x + 192, y + 78, { sw: 1.8 });
    Ci(x + 300, y + 68, 28, { sw: 2.8 });
    Ci(x + 300, y + 68, 12, { sw: 1.6 });
    Ln(x + 300, y + 44, x + 300, y + 54, { sw: 2 });
    R(x + 380, y + 44, 110, 46, { rx: 7, sw: 2.2 });
    Ci(x + 526, y + 56, 9, { sw: 2 }); Ci(x + 554, y + 56, 9, { sw: 2 }); Ci(x + 540, y + 82, 10, { sw: 2.2 });
    Ci(x + 300, y + 356, 194, { sw: 3.6 });
    Ci(x + 300, y + 356, 148, { sw: 2.4 });
    if (lb) {
      Ci(x + 300, y + 356, 124, { sw: 1.4, dash: true, fill: "none" });
      const fs = lb.length <= 2 ? 142 : lb.length === 3 ? 112 : lb.length <= 5 ? 86 : 68;
      Tx(x + 300, y + 358, lb, { fs, fw: 700 });
    } else {
      Ci(x + 300, y + 356, 108, { sw: 1.5, dash: true, fill: "none" });
      for (let i = 0; i < 3; i++) {
        const a = i * Math.PI * 2 / 3 - Math.PI / 2;
        Ln(+(x + 300 + Math.cos(a) * 110).toFixed(1), +(y + 356 + Math.sin(a) * 110).toFixed(1), +(x + 300 + Math.cos(a) * 144).toFixed(1), +(y + 356 + Math.sin(a) * 144).toFixed(1), { sw: 2.2 });
      }
    }
  };''', 1)
    # [MM] duša: taisnstūris (platums × dziļums), stikla sienu var izslēgt, dušas galva uz sienas vai griestos
    a = 'const shower = (x, y, sz, glass) => {'
    assert a in cad, 'SBE cad.js: nav atrasts shower'
    i0 = cad.index(a); i1 = cad.index('\n  };', i0) + 5
    cad = cad[:i0] + '''const shower = (x, y, w, glass, d, o) => {   // [MM] d = dziļums (nav = kvadrāts); o = { veids: "paliktnis" | "traps", stikls: 0 bez stikla (vecs), galva: "siena" | "griesti", mais: 0 | 1, siena: "n"|"e"|"s"|"w", pos: mm nobīde gar sienu }
    d = +d || w; o = o || {}; glass = glass || []; const cx = x + w / 2, cy = y + d / 2, m = Math.min(w, d);
    const traps = o.veids === "traps";
    const showMais = o.mais != null ? o.mais !== 0 : !!o.galva;
    const wl = ["n", "e", "s", "w"].includes(o.siena) ? o.siena : (["n", "w", "e", "s"].find(q => !glass.includes(q)) || "n");
    const hz = wl === "n" || wl === "s", L = hz ? w : d, inD = hz ? d : w, lim = Math.max(0, L / 2 - 160);
    const off = Math.max(-lim, Math.min(lim, +o.pos || 0));
    const ax = wl === "w" ? x : wl === "e" ? x + w : cx + off;
    const ay = wl === "n" ? y : wl === "s" ? y + d : cy + off;
    const rotW = { n: 0, e: 90, s: 180, w: 270 }[wl];
    const tr = `translate(${ax.toFixed(1)} ${ay.toFixed(1)}) rotate(${rotW})`;
    if (traps) {   // duša ar trapu (grīdas līmenī, bez paliktņa): raustīta zonas kontūra, līnijtraps gar sienu un grīdas krituma līnijas
      const wx = wl === "w" ? x : wl === "e" ? x + w : cx, wy = wl === "n" ? y : wl === "s" ? y + d : cy;
      const trW = `translate(${wx.toFixed(1)} ${wy.toFixed(1)}) rotate(${rotW})`;
      const dy = Math.round(Math.max(76, Math.min(86, inD * 0.095))), dw = 48;
      const dl = Math.round(Math.max(260, Math.min(800, L - 140, L * 0.72)));   // līnijtraps plānos nedrīkst pārsniegt 800 mm
      R(x, y, w, d, { sw: 3.6, stroke: "#8c8c8c", dash: true });
      Ln(-L / 2, 0, -dl / 2, dy, { sw: 2.8, stroke: "#8a8a8a", tr: trW });
      Ln(L / 2, 0, dl / 2, dy, { sw: 2.8, stroke: "#8a8a8a", tr: trW });
      Ln(-L / 2, inD, -dl / 2, dy + dw, { sw: 2.8, stroke: "#8a8a8a", tr: trW });
      Ln(L / 2, inD, dl / 2, dy + dw, { sw: 2.8, stroke: "#8a8a8a", tr: trW });
      R(-dl / 2, dy, dl, dw, { rx: 6, sw: 4.4, stroke: "#555", tr: trW });
      R(-dl / 2 + 12, dy + 9, dl - 24, dw - 18, { rx: 3, sw: 2.2, fill: "#e6ecef", stroke: "#555", tr: trW });
      Ln(-dl / 2 + 22, dy + 19, dl / 2 - 22, dy + 19, { sw: 2.3, stroke: "#4a4a4a", tr: trW });
      Ln(-dl / 2 + 22, dy + 29, dl / 2 - 22, dy + 29, { sw: 2.3, stroke: "#4a4a4a", tr: trW });
    } else {   // duša ar paliktni: paliktņa mala, noapaļots iekšējais rāmis, krituma līnijas un centrālais traps
      R(x, y, w, d);
      R(x + 40, y + 40, w - 80, d - 80, { rx: 30, sw: 3 });
      Ln(x + 40, y + 40, cx - 40, cy - 40); Ln(x + w - 40, y + 40, cx + 40, cy - 40);
      Ln(x + 40, y + d - 40, cx - 40, cy + 40); Ln(x + w - 40, y + d - 40, cx + 40, cy + 40);
      R(cx - 55, cy - 55, 110, 110, { rx: 10, sw: 3 });
      Ci(cx, cy, 22, { sw: 2.2 });
    }
    if (o.stikls !== 0) glass.forEach(sd => {   // stikla siena izvēlētajā(s) pusē(s): 20 mm stikla josla uz malas
      const t = 20, g = { n: [x, y, w, t], s: [x, y + d - t, w, t], w: [x, y, t, d], e: [x + w - t, y, t, d] }[sd];
      if (g) R(g[0], g[1], g[2], g[3], { fill: "#cfe0ea", stroke: "#3c4c57", sw: 3.4 });
    });
    const sc = Math.max(0.68, Math.min(1, inD / 880)), hr = +(94 * sc).toFixed(1), hy = +(Math.max(122 + hr, Math.min(242, inD * 0.275))).toFixed(1);
    if (showMais) {   // termostatiskais dušas maisītājs uz sienas (150 mm asis, rozetes, korpuss, sānu regulatori, centrālais mezgls)
      const ms = Math.min(1, L / 560), X = v => +(v * ms).toFixed(1);
      R(X(-96), 8, X(44), 17, { rx: 4, sw: 2.8, tr }); R(X(52), 8, X(44), 17, { rx: 4, sw: 2.8, tr });
      R(X(-84), 24, X(20), 16, { sw: 2.4, tr }); R(X(64), 24, X(20), 16, { sw: 2.4, tr });
      R(X(-106), 38, X(212), 34, { rx: 13, sw: 3.8, tr });
      R(X(-126), 41, X(22), 28, { rx: 5, sw: 2.8, tr }); R(X(104), 41, X(22), 28, { rx: 5, sw: 2.8, tr });
      R(X(-120), 68, X(10), 8, { rx: 3, sw: 2, tr }); R(X(110), 68, X(10), 8, { rx: 3, sw: 2, tr });
      Ln(X(-115), 46, X(-115), 64, { sw: 1.8, tr }); Ln(X(115), 46, X(115), 64, { sw: 1.8, tr });
      Ln(X(-94), 55, X(-22), 55, { sw: 1.6, tr }); Ln(X(22), 55, X(94), 55, { sw: 1.6, tr });
      Ci(0, 55, 16, { sw: 2.8, tr });
      if (o.galva !== "siena") {
        Pth("M -7 58 L -4.5 102 Q 0 107 4.5 102 L 7 58 Z", { sw: 2.6, tr });
        Ci(0, 55, 6.5, { sw: 2, tr });
      }
    }
    if (o.galva === "griesti") {   // griestu lietus dušas galva (virs griezuma plaknes — raustīta līnija, sprauslu gredzeni)
      const r = Math.max(85, Math.min(155, m / 2 - 115));
      Ci(cx, cy, r, { sw: 4, dash: true, fill: "none" });
      Ci(cx, cy, +(r * 0.78).toFixed(1), { sw: 2.2, dash: true, fill: "none" });
      Ci(cx, cy, +(r * 0.16).toFixed(1), { sw: 2.5, dash: true, fill: "none" });
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; Ci(+(cx + Math.cos(a) * r * 0.48).toFixed(1), +(cy + Math.sin(a) * r * 0.48).toFixed(1), 4.5, { sw: 1.8, fill: "none" }); }
    } else if (o.galva === "siena") {   // detalizēta sienas dušas galva ar kronšteinu un diviem sprauslu gredzeniem
      const ay0 = showMais ? 55 : 22;
      if (!showMais) { R(-26, 8, 52, 16, { rx: 4, sw: 3, tr }); Ci(0, 24, 13, { sw: 2.5, tr }); }
      R(-8.5, ay0, 17, +(hy - ay0).toFixed(1), { rx: 6, sw: 2.8, tr });
      Ln(0, ay0 + 12, 0, +(hy - hr + 4).toFixed(1), { sw: 1.6, tr });
      if (showMais) { Ci(0, 55, 16, { sw: 2.8, tr }); Ci(0, 55, 7, { sw: 2, tr }); }
      Ci(0, hy, hr, { sw: 4.2, tr });
      Ci(0, hy, +(hr * 0.83).toFixed(1), { sw: 2.2, tr });
      Ci(0, hy, +(hr * 0.56).toFixed(1), { sw: 1.4, fill: "none", tr });
      for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; Ci(+(Math.cos(a) * hr * 0.69).toFixed(1), +(hy + Math.sin(a) * hr * 0.69).toFixed(1), +(hr * 0.046).toFixed(1), { sw: 1.2, fill: C.furn, tr }); }
      for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + Math.PI / 6; Ci(+(Math.cos(a) * hr * 0.37).toFixed(1), +(hy + Math.sin(a) * hr * 0.37).toFixed(1), +(hr * 0.044).toFixed(1), { sw: 1.2, fill: C.furn, tr }); }
      Ci(0, hy, +(hr * 0.17).toFixed(1), { sw: 2.6, tr });
      Ci(0, hy, +(hr * 0.065).toFixed(1), { sw: 1.5, fill: C.furn, tr });
    }
  };''' + cad[i1:]
    cad = cad.replace('fill: roofSeams() ? "#40464b" : "url(#shingle)"', 'fill: mmRoofFill(roofSeams() ? "#40464b" : "url(#shingle)")')   # [MM] jumta toņa izvēle
    # [MM] piezīmes plānā: projekts.notes_off sarakstā esošās netiek zīmētas; katra piezīme ir atsevišķa grupa ar data-note (dzēšanai redaktorā)
    a = '  notes.forEach((t, i) => { const ls = wrap(t, 64); T_(ex, 0, yL, `${i + 1}.`, { fs: 2.4, fill: "#333" }); ls.forEach((l, j) => T_(ex, 5, yL + j * 3.6, l, { fs: 2.4, fill: "#333" })); yL += ls.length * 3.6 + 1; });'
    assert a in cad, 'SBE cad.js: nav atrastas piezīmes'
    cad = cad.replace(a, '  const _noff = (window.AR && AR.projekts && AR.projekts.notes_off) || [], _nCh = Math.max(36, Math.floor((WX - 6) / 2.2));\n  notes.filter(t => !_noff.includes(t)).forEach((t, i) => { const ls = wrap(t, _nCh), gn = el("g", { "data-note": t }, ex); T_(gn, 0, yL, `${i + 1}.`, { fs: 2.4, fill: "#333" }); ls.forEach((l, j) => T_(gn, 5, yL + j * 3.6, l, { fs: 2.4, fill: "#333" })); yL += ls.length * 3.6 + 1; });', 1)
    for a, b in [
        # stabs fasādē: augstums q.h (mm virs ±0,000); virs jumta pārkares apakšas tiek nogriezts pa pārkari (gala fasādē pa slīpumu)
        ('    el("rect", { x: u, y: -eEdge, width: s, height: eEdge + fT, fill: pq && pq.tex ? `url(#${terPat(g, pq, 0, 0)})` : (pq && pq.col) || (window.AR && AR.projekts && AR.projekts.tonis_sw) || "#c68a58", stroke: C.ink, "stroke-width": 4 }, g);',
         '    const RLp = (typeof LAYERS === "function" && LAYERS("J1") && LAYERS("J1").layers) || [], kip = RLp.findIndex(l => l[2] === "i"), tPQ = ((kip >= 0 ? RLp.slice(0, kip + 1).reduce((s_, l) => s_ + l[1], 0) : ROOF.th) + 20) / Math.cos(ROOF.pitch * Math.PI / 180), pzc = uu => (gable ? eEdge + (Math.min(uu, span - uu) + (uu < span / 2 ? OVL : OVR)) * tan : eEdge + thV - tPQ) + (gable ? thV - tPQ : 0), ph = pq && +pq.h > 0 ? +pq.h : 0, pzL = ph && ph < pzc(u) ? ph : pzc(u) + 12, pzR = ph && ph < pzc(u + s) ? ph : pzc(u + s) + 12, pzm = Math.min(pzL, pzR);\n'
         '    const pbF = tt => (tt.up ? -(ROOF.plinth - 40 - tt.up - (tt.th || 120)) : tt.th ? -Math.max(-300, ROOF.plinth - 40 - tt.th) : -fT), inPz = (p, Q) => { let c = false; for (let i = 0, j = Q.length - 1; i < Q.length; j = i++) { const A = Q[i], B = Q[j]; if ((A[1] > p[1]) !== (B[1] > p[1]) && p[0] < (B[0] - A[0]) * (p[1] - A[1]) / (B[1] - A[1]) + A[0]) c = !c; } return c; },\n'
         '      pcz = pq && pq.__pc ? null : pq && pq.x != null ? [pq.x + (pq.w || 0) / 2, pq.y + (pq.d || 0) / 2] : null, pTs = pcz ? (v.terraces || []).filter(t_ => !t_.hidePlan && t_.poly && t_.poly.length > 2 && inPz(pcz, t_.poly)) : [], pbh = pq && pq.__pc ? pbF(pq.__pc) : pTs.length ? Math.max(...pTs.map(pbF)) : -fT;   // [MM] stabs stāv uz terases augšas: terasi paceļot, stabs īsinās (augša nemainās)\n'
         '    if (window.__FDF && window.__FDF[side]) window.__FDF[side].pz = [gable ? 1 : 0, OVL, OVR, tan]; window.__FDF[side].fb = ROOF.plinth - 40;\n'
         '    el("polygon", { points: [P(u, pbh), P(u + s, pbh), P(u + s, pzR)].concat(ph && (pzc(u) - ph) * (pzc(u + s) - ph) < 0 ? [P(u + (pzc(u) - ph) / (pzc(u) - pzc(u + s)) * s, ph)] : [], [P(u, pzL)]).join(" "), fill: pq && pq.tex ? `url(#${terPat(g, pq, 0, 0)})` : (pq && pq.col) || (window.AR && AR.projekts && AR.projekts.tonis_sw) || "#c68a58", stroke: C.ink, "stroke-width": 4 }, g);'),
        ('el("line", { x1: u + k * 50, y1: -eEdge + 15, x2: u + k * 50, y2: fT - 15, stroke: "#5a3a1e", "stroke-width": 6 }, g);',
         'void 0;'),   # [MM] stabam fasādē nav vektora līniju: tikai tekstūra vai krāsa
        # fasādes tonis tikai vienai pusei (krāsas spainis): projekts.fasade_side[side]
        ('  boards(el("g", { "clip-path": `url(#${wid})` }, g), 0, span, -(gable || LP || (MN && (MN.role === "prof" || MN.par)) ? ridgeTop : (FAS ? eEdge : eEdge + thV - 20)), fT, side.length);',
         '  boards(el("g", Object.assign({ "clip-path": `url(#${wid})` }, mmSideHex(side) ? { filter: `url(#${mmTint(g, mmSideHex(side))})` } : {}), g), 0, span, -(gable || LP || (MN && (MN.role === "prof" || MN.par)) ? ridgeTop : (FAS ? eEdge : eEdge + thV - 20)), fT, side.length);\n'
         '  { const WW = (((window.AR && AR.projekts && AR.projekts.fasade_wall) || {})[side]) || []; WW.forEach(q => { const rid = "wr-" + side + Math.random().toString(36).slice(2, 7); { const cp = el("clipPath", { id: rid }, g), sgq = mmFacSegs(v, side).find(z => Math.abs(z.u0 - q.u0) < 2 && Math.abs(z.u1 - q.u1) < 2) || {}; if (sgq.rec) el("rect", { x: q.u0, y: -eEdge, width: q.u1 - q.u0, height: 20000 + eEdge }, cp); else { el("rect", { x: q.u0, y: -20000, width: q.u1 - q.u0, height: 40000 }, cp); (sgq.ext || []).forEach(gp => el("rect", { x: gp[0], y: -20000, width: gp[1] - gp[0], height: 20000 - eEdge }, cp)); } } boards(el("g", { "clip-path": `url(#${rid})`, filter: `url(#${mmTint(g, q.hex)})` }, el("g", { "clip-path": `url(#${wid})` }, g)), 0, span, -(gable || LP || (MN && (MN.role === "prof" || MN.par)) ? ridgeTop : (FAS ? eEdge : eEdge + thV - 20)), fT, side.length); }); }   // [MM] atsevišķu sienu toņi (projekts.fasade_wall[side] = [{u0, u1, hex}])\n'),
        # jumta pārkares tonis (projekts.parkare_hex): gala fasādes pārkare, vēja kaste, garās fasādes spāres gals
        ('      const BC = FAS ? "#F2F0EA" : (window.AR && AR.projekts && AR.projekts.tonis_sw) || "#4a4f54";\n',
         '      const PKH = mmParkHex(side), BC = PKH || (FAS ? "#F2F0EA" : (window.AR && AR.projekts && AR.projekts.tonis_sw) || "#4a4f54");\n'),
        ('        if (!FAS) {   // fasādes dēļu tekstūra, pagriezta pa jumta slīpumu (dēļi gar spāri)\n',
         '        if (!FAS || PKH) {   // fasādes dēļu tekstūra, pagriezta pa jumta slīpumu (dēļi gar spāri)\n'),
        ('          const tg = el("g", { transform: `rotate(${th} ${cx} ${cy})` }, el("g", { "clip-path": `url(#${cid})` }, g));\n',
         '          const tg = el("g", { transform: `rotate(${th} ${cx} ${cy})` }, el("g", Object.assign({ "clip-path": `url(#${cid})` }, PKH ? { filter: `url(#${mmTint(g, PKH)})` } : {}), g));\n'),
        ('fill: FAS ? "#F2F0EA" : (AR.projekts.tonis_sw || "#555"), stroke: C.ink, "stroke-width": 12 }, g);',
         'fill: mmParkHex(side) || (FAS ? "#F2F0EA" : (AR.projekts.tonis_sw || "#555")), stroke: C.ink, "stroke-width": 12 }, g);'),
        ('      el("rect", { x: a, y: top, width: b - a, height: tPV, fill: FAS ? "#F2F0EA" : ((window.AR && AR.projekts && AR.projekts.tonis_sw) || "#4a4f54") }, g);\n'
         '      if (!FAS) { el("rect", { x: a, y: top, width: b - a, height: tPV }, el("clipPath", { id: cid }, g));\n'
         '        const tg = el("g", { transform: "rotate(-90)" }, el("g", { "clip-path": `url(#${cid})` }, g));',
         '      const PKH = mmParkHex(side);\n'
         '      el("rect", { x: a, y: top, width: b - a, height: tPV, fill: PKH || (FAS ? "#F2F0EA" : ((window.AR && AR.projekts && AR.projekts.tonis_sw) || "#4a4f54")) }, g);\n'
         '      if (!FAS || PKH) { el("rect", { x: a, y: top, width: b - a, height: tPV }, el("clipPath", { id: cid }, g));\n'
         '        const tg = el("g", { transform: "rotate(-90)" }, el("g", Object.assign({ "clip-path": `url(#${cid})` }, PKH ? { filter: `url(#${mmTint(g, PKH)})` } : {}), g));'),
        # [MM] sienas posma sabiezinājums (model.wallPad): zīmē plānā aiz ārsienas kontūras
        ('  el("polygon", { points: ps(rings[0]), fill: "none", stroke: C.ink, "stroke-width": 16 * WL("outer") }, g);\n',
         '  el("polygon", { points: ps(rings[0]), fill: "none", stroke: C.ink, "stroke-width": 16 * WL("outer") }, g);\n' + '\n  // [MM] sienas posma sabiezinājums (model.wallPad: [{side, a, b, t, wt, inHex, endHex}]): posms uz āru pie nemainīgas telpu izkārtojuma; savs sienas veids (pīrāgs), iekšpuses un gala tonis\n  (v.wallPad || []).forEach(q => {\n    const H = q.side === "north" || q.side === "south", neg = q.side === "north" || q.side === "west", pick = (R, ext) => { let pos = null;\n      for (let i = 0; i < R.length; i++) { const A = R[i], B = R[(i + 1) % R.length]; if (H ? Math.abs(A[1] - B[1]) > 1 : Math.abs(A[0] - B[0]) > 1) continue;\n        const c = H ? A[1] : A[0], lo = H ? Math.min(A[0], B[0]) : Math.min(A[1], B[1]), hi = H ? Math.max(A[0], B[0]) : Math.max(A[1], B[1]);\n        if (lo <= q.a + 1 && hi >= q.b - 1 && (pos == null || (neg === ext ? c < pos : c > pos))) pos = c; } return pos; };\n    const po = pick(rings[0], true), pi = pick(rings[rings.length - 1], false); if (po == null) return;\n    const WT = (q.wt && typeof LAYERS === "function" && LAYERS(q.wt)) || null, LY = WT ? WT.layers.filter(l => !(l[2] === "n")) : [], t = q.t || (LY.length ? LY.reduce((s, l) => s + l[1], 0) : 100), s = neg ? -1 : 1;\n    const R = (u0, u1, c0, c1) => (H ? [[u0, c0], [u1, c0], [u1, c1], [u0, c1]] : [[c0, u0], [c0, u1], [c1, u1], [c1, u0]]);\n    el("polygon", { points: ps(R(q.a, q.b, po, po + s * t)), fill: "#fff", stroke: C.ink, "stroke-width": 16 * WL("outer") }, g);\n    let acc = 0; LY.slice(0, -1).forEach(l => { acc += l[1]; if (acc < t) el("polygon", { points: ps(R(q.a, q.b, po + s * acc, po + s * acc)), fill: "none", stroke: C.line, "stroke-width": 9 * WL("outer") }, g); });\n    el("line", { x1: H ? q.a : po, y1: H ? po : q.a, x2: H ? q.b : po, y2: H ? po : q.b, stroke: "#fff", "stroke-width": 20 }, g);   // sabiezinājums saplūst ar esošo sienu\n    if (q.inHex && pi != null) { const pj = pi + (neg ? -35 : 35); el("line", { x1: H ? q.a : pj, y1: H ? pj : q.a, x2: H ? q.b : pj, y2: H ? pj : q.b, stroke: q.inHex, "stroke-width": 70, "stroke-linecap": "butt" }, g); }\n    if (q.endHex) [q.a, q.b].forEach(u => { const c0 = po, c1 = po + s * t; el("line", { x1: H ? u : c0, y1: H ? c0 : u, x2: H ? u : c1, y2: H ? c1 : u, stroke: q.endHex, "stroke-width": 70 }, g); });\n  });\n'),
        # [MM] fasādes dēļu virziens (projekts.apdare_orient = "h": horizontāli): visa dēļu tekstūra (fasādes, materiālu paraugs) pagriezta par 90°
        ('for (let x = x0; x < x1; x += TS) for (let y = y0; y < y1; y += TS) el("use", { href: "#cladTex", x, y }, g);',
         'const HZ = window.AR && AR.projekts && AR.projekts.apdare_orient === "h";\n  for (let x = x0; x < x1; x += TS) for (let y = y0; y < y1; y += TS) el("use", Object.assign({ href: "#cladTex", x, y }, HZ ? { transform: `rotate(90 ${x + TS / 2} ${y + TS / 2})` } : {}), g);'),
        # [MM] fascijas dēļa tonis atsevišķi (projekts.fascia_side / fascia_hex), pēc noklusējuma tāds pats kā jumta pārkare
        ('P(span / 2, ridgeTop - vt)].join(" "), fill: FAS ? "#F2F0EA" : "#4a5055"',
         'P(span / 2, ridgeTop - vt)].join(" "), fill: FAS ? mmFasHex(side, "#F2F0EA") : "#4a5055"'),   # metāla vējmala vienmēr jumta tonī; tonis maināms tikai baltajam fascijas dēlim (sarkanais)
        # [MM] gala pārkares dēlis (spāres gals ar tekstūru) = fascijas dēlis: atsevišķs tonis, noklusēti kā pārkare; augstumu izdod redaktoram
        ('const fill = (window.AR && AR.projekts && AR.projekts.tonis_sw) || "#4a4f54";\n',
         'const FSH = mmFasHex(side, null), fill = FSH || (window.AR && AR.projekts && AR.projekts.tonis_sw) || "#4a4f54"; ((window.__FDF = window.__FDF || {})[side] = (window.__FDF || {})[side] || {}).govT = tPV;\n'),
        ('const tg = el("g", { transform: `rotate(${ang})` }, el("g", { "clip-path": `url(#${cid})` }, g));',
         'const tg = el("g", { transform: `rotate(${ang})` }, el("g", Object.assign({ "clip-path": `url(#${cid})` }, FSH ? { filter: `url(#${mmTint(g, FSH)})` } : {}), g));'),
        ('height: thV - 70, fill: "#F2F0EA"', 'height: thV - 70, fill: mmFasHex(side, "#F2F0EA")'),
        # [MM] loga rāmja un aplodu tonis atsevišķam logam (model.windows[i].col / .cascol), citādi viens visiem logiem
        ('const WINC = () => { const w = (window.AR && window.AR.win) || {}, out = w.colorOut || w.color || "RAL 7016", inn = w.colorIn || out; return { out, inn, cas: w.casingColor || out }; };',
         'const WINC = () => { const w = (window.AR && window.AR.win) || {}, o = window.__WO || {}, g = w.colorOut || w.color || "RAL 7016", out = o.out || g, inn = w.colorIn || out; return { out, inn, cas: o.cas || w.casingColor || g }; };'),
        ('    win(u0, u1, w.sill ?? 0, w.head ?? 2100, panesOut(v, w), cs0, nz ? Math.max(0, Math.min(cs0, u0 - nz[0])) : cs0, nz ? Math.max(0, Math.min(cs0, nz[1] - u1)) : cs0);',
         '    window.MM_NOSILL = mmNoSill(v, w); window.__WO = { out: w.col || null, cas: w.cascol || null }; try { win(u0, u1, w.sill ?? 0, w.head ?? 2100, panesOut(v, w), cs0, nz ? Math.max(0, Math.min(cs0, u0 - nz[0])) : cs0, nz ? Math.max(0, Math.min(cs0, nz[1] - u1)) : cs0); } finally { window.__WO = null; }'),
        ('p[0] === a && q[0] === a : p[1] === a && q[1] === a);\n    if (!E.length) return a;\n    const [p, q] = E[0], m = dir === "x" ? (p[1] + q[1]) / 2 : (p[0] + q[0]) / 2;\n    return dir === "x" ? (inside(a + 5, m) ? a + off : a - off) : (inside(m, a + 5) ? a + off : a - off);',
         'Math.abs(p[0] - a) <= 120 && p[0] === q[0] : Math.abs(p[1] - a) <= 120 && p[1] === q[1]);\n    if (!E.length) return a;\n    E.sort(([p], [q]) => Math.abs(p[dir === "x" ? 0 : 1] - a) - Math.abs(q[dir === "x" ? 0 : 1] - a));\n    const [p, q] = E[0], m = dir === "x" ? (p[1] + q[1]) / 2 : (p[0] + q[0]) / 2, e = dir === "x" ? p[0] : p[1];   // [MM] ass tuvu ārsienas malai (±120 mm) tiek pielīdzināta C24 ārmalai\n    return dir === "x" ? (inside(e + 5, m) ? e + off : e - off) : (inside(m, e + 5) ? e + off : e - off);'),
        # [MM] starpsienas gals pie ārsienas: baltais savienojums aptver telpu kontūras biezo līniju (14·WL) un ārsienas iekšējo apšuvumu, bet vates cilpas turpinās tajā pašā fāzē un platumā (bez šuves)
        ('      const [x, y, w, h, o] = wl, v = o === "v", c = 14, [cx, cy, cw, ch] = core(wl);',
         '      const [x, y, w, h, o] = wl, v = o === "v", fT = 14 * WL("inner"), inSk = (() => { let s = 0; for (let i = EXT_LAYERS.length - 1; i >= 0 && !EXT_LAYERS[i].ins; i--) s += EXT_LAYERS[i].t; return s; })(), c = Math.max(Math.ceil(fT) + 2, inSk - 3), [qx, qy, qw, qh] = core(wl), [cx, cy, cw, ch] = v ? [x + fT, qy, w - 2 * fT, qh] : [qx, y + fT, qw, h - 2 * fT];'),
        ('        const rx = v ? cx : (dr < 0 ? e - c : e - 1), ry = v ? (dr < 0 ? e - c : e - 1) : cy, rw = v ? cw : c + 1, rh = v ? c + 1 : ch;',
         '        const rx = v ? cx : (dr < 0 ? e - c : e - 10), ry = v ? (dr < 0 ? e - c : e - 10) : cy, rw = v ? cw : c + 10, rh = v ? c + 10 : ch;   // [MM] arī ārsienas iekšējās līnijas puse sienas galā'),
        ('        const L = (v ? ch : cw) + c, a0 = dr < 0 ? (v ? cy - c : cx - c) : (v ? cy : cx);\n        const d = v ? loops(cx, a0, 0, 1, 1, 0, L, cw) : loops(a0, cy, 1, 0, 0, 1, L, ch);',
         '        const P = (v ? qw : qh) / 2, k0 = P > 0 ? Math.ceil((c + 20) / P) : 0, a0 = (v ? qy : qx) - k0 * P, L = (v ? qh : qw) + 2 * k0 * P;\n        const d = v ? loops(qx, a0, 0, 1, 1, 0, L, qw) : loops(a0, qy, 1, 0, 0, 1, L, qh);'),
        # [MM] telpu koordinātes noapaļo līdz 0,1 mm (redaktora vilkšanā rodas 303.50002…): citādi vienas līnijas sienas nesavienojas un T mezglā starpsiena iet cauri
        ('  // partitions: strips between neighbouring rooms\n  const R = v.rooms.flatMap(rm => rm.r);',
         '  // partitions: strips between neighbouring rooms\n  v.rooms.forEach(rm => rm.r.forEach(q => { for (let i = 0; i < 4; i++) q[i] = Math.round(q[i] * 10) / 10; }));\n  const R = v.rooms.flatMap(rm => rm.r);'),
        # [MM] vienas līnijas posmi ir viena siena arī tad, ja sprauga starp tiem > 260 mm, bet tajā nav telpas (šķērssiena pārbīdīta, T mezgli nobīdīti): citādi krustojumā paliek balta kastīte
        ('    if (A[l] !== B[l] || A[m] !== B[m] || B[p] > A[p] + A[q] + 260 || A[p] > B[p] + B[q] + 260) continue;',
         '    if (Math.abs(A[l] - B[l]) > 1 || Math.abs(A[m] - B[m]) > 1) continue;\n'
         '    { const g0 = Math.min(A[p] + A[q], B[p] + B[q]), g1 = Math.max(A[p], B[p]), cm = A[l] + A[m] / 2; let ok = g1 - g0 <= 260;\n'
         '      if (!ok) { ok = true; for (let u = g0 + 2.5; u < g1; u += 5) { const px = v ? cm : u, py = v ? u : cm; if (inRoom(px, py) || !inPoly(px, py)) { ok = false; break; } } }\n'
         '      if (!ok) continue; }'),
        # [MM] mēru ķēde bez derīgiem punktiem (iekšējā mēra līnija vairs nešķērso telpas pēc plānojuma maiņas) netiek zīmēta: citādi <line> ar NaN
        ('  pts = [...new Set(pts.map(Math.round))].sort((a, b) => a - b);\n',
         '  pts = [...new Set(pts.map(Math.round))].filter(Number.isFinite).sort((a, b) => a - b); if (pts.length < 2 || !Number.isFinite(at)) return;\n'),
        # [MM] izgriezts posms īsāks par 20 mm (pārpalikums no noapaļošanas) nav izgriezums: citādi sienā paliek šķērslīnija
        ('  (v.wallCuts || []).forEach(([o, c, a, b]) => {\n',
         '  (v.wallCuts || []).forEach(([o, c, a, b]) => { if (b - a < 20) return;\n'),
        # [MM] izgrieztā posma daļu, ko sedz šķērssiena (tā iet cauri mezglam), baltu nezīmē: citādi šķērssienā paliek balta kastīte
        ('  // ArchiCAD-style clean-up: cores merge at junctions',
         '  for (let i = cutBoxes.length - 1; i >= 0; i--) { const B = cutBoxes[i], [p, q, l, n] = B[4] === "v" ? [1, 3, 0, 2] : [0, 2, 1, 3]; let sg = [[B[p], B[p] + B[q]]];\n'
         '    walls.forEach(u => { if (u[4] === B[4] || u[l] > B[l] + 2 || u[l] + u[n] < B[l] + B[n] - 2) return; const ua = u[p], ub = u[p] + u[q];\n'
         '      sg = sg.flatMap(([s, e]) => ub <= s || ua >= e ? [[s, e]] : [[s, Math.max(s, ua)], [Math.min(e, ub), e]].filter(([x, y]) => y - x > 1)); });\n'
         '    cutBoxes.splice(i, 1, ...sg.map(([s, e]) => { const k = B.slice(); k[p] = s; k[q] = e - s; return k; })); }\n'
         '  // ArchiCAD-style clean-up: cores merge at junctions'),
        # [MM] pārbaudēm (tests/lib.js holes): uzzīmētās starpsienas un telpas
        ('  // ArchiCAD-style clean-up: cores merge at junctions',
         '  try { (window.__mmWalls = window.__mmWalls || {})[cid] = { walls: walls.map(w => w.slice(0, 5)), cuts: cutBoxes.map(c => c.slice(0, 4)), inner, R: R.map(r => r.slice()) }; } catch (e) {}\n  // ArchiCAD-style clean-up: cores merge at junctions'),
        # [MM] spraugu starp telpām, ko jau aizpilda telpas taisnstūris (izdzēsts starpsienas posms), par sienu nezīmē: citādi pie ārsienas paliek balts robs
        ('  (v.freeWalls || []).forEach(f => walls.push([f[0], f[1], f[2], f[3], f[4]]));',
         '  if (v.sienas_v2) walls.length = 0;   // [MM] sienas v2: starpsienas ir tikai objekti (freeWalls), spraugas starp zonām nav sienas\n'
         '  for (let i = walls.length - 1; i >= 0; i--) {\n'
         '    const wl = walls[i], vv = wl[4] === "v", p = vv ? 1 : 0, q = vv ? 3 : 2, l = vv ? 0 : 1, m = vv ? 2 : 3;\n'
         '    const cov = R.filter(r => r[l] <= wl[l] + 1 && r[l] + r[m] >= wl[l] + wl[m] - 1).map(r => [Math.max(wl[p], r[p]), Math.min(wl[p] + wl[q], r[p] + r[q])]).filter(c => c[1] - c[0] > 1).sort((a, b) => a[0] - b[0]);\n'
         '    if (!cov.length) continue;\n'
         '    const parts = []; let cur = wl[p]; cov.forEach(([a, b]) => { if (a > cur + 50) parts.push([cur, a]); cur = Math.max(cur, b); }); if (wl[p] + wl[q] > cur + 50) parts.push([cur, wl[p] + wl[q]]);\n'
         '    walls.splice(i, 1, ...parts.map(([a, b]) => { const n = wl.slice(); n[p] = a; n[q] = b - a; return n; }));\n'
         '  }\n'
         '  (v.freeWalls || []).forEach(f => walls.push([f[0], f[1], f[2], f[3], f[4]]));'),
        ('  // a partition meeting the outer wall merges with it: no contour line across the joint, the hatching runs on',
         '  // [MM] starpsienas pagarinājums (v.freeWalls ar f[5] = "i"): zīmē identiski īstai starpsienai (SOLID tonis, balts vai ģipškartons+vate), ar 14·WL("inner") kontūru iekšpusē un bez šuvēm savienojumos\n  { const pf_ = (typeof SOLID !== "undefined" && SOLID) || "#fff", SK_ = !!(typeof SOLID !== "undefined" && SOLID), LQ_ = [];\n    (v.freeWalls || []).filter(f => f[5] === "i").forEach((f, fi_) => {\n      const [x, y, w, h, o] = f, vv = o === "v", t = vv ? w : h, fT = Math.min(14 * WL("inner"), Math.max(4, t / 3)), hf = fT / 2;\n      const meet = dr => { const px = vv ? x + w / 2 : (dr < 0 ? x - 6 : x + w + 6), py = vv ? (dr < 0 ? y - 6 : y + h + 6) : y + h / 2; if (!inPoly(px, py)) return "out"; if (walls.some(o2 => px >= o2[0] && px <= o2[0] + o2[2] && py >= o2[1] && py <= o2[1] + o2[3])) return "w"; return ""; };\n      const j0 = meet(-1), j1 = meet(1), ov0 = j0 ? fT : 0, ov1 = j1 ? fT : 0, inSk = (() => { let q = 0; for (let i = EXT_LAYERS.length - 1; i >= 0 && !EXT_LAYERS[i].ins; i--) q += EXT_LAYERS[i].t; return q; })(), exq = j => j === "out" ? Math.max(fT + 2, inSk - 3) : j ? fT + 14 : 0, ex0 = exq(j0), ex1 = exq(j1);\n      el("rect", { x, y, width: w, height: h, fill: pf_ }, g);\n      const clW = t - 2 * fT + 2;\n      if (clW > 0 && (j0 || j1)) el("rect", vv ? { x: x + fT - 1, y: y - ex0, width: clW, height: h + ex0 + ex1, fill: pf_ } : { x: x - ex0, y: y + fT - 1, width: w + ex0 + ex1, height: clW, fill: pf_ }, g);\n      if (!SK_ && t > 2 * gy + 4) {\n        const id = `${cid}-fi${fi_}-${Math.round(x)}-${Math.round(y)}`;\n        const cx0 = vv ? x + gy : x - (j0 ? ex0 : -gy), cy0 = vv ? y - (j0 ? ex0 : -gy) : y + gy;\n        const cw0 = vv ? w - 2 * gy : w + (j0 ? ex0 : -gy) + (j1 ? ex1 : -gy), ch0 = vv ? h + (j0 ? ex0 : -gy) + (j1 ? ex1 : -gy) : h - 2 * gy;\n        if (cw0 > 0 && ch0 > 0) {\n          el("rect", { x: cx0, y: cy0, width: cw0, height: ch0 }, el("clipPath", { id }, g));\n          const Q = (walls.find(q => q.core && q[4] === o && Math.abs(q[0] - x) < 1 && Math.abs(q[1] - y) < 1) || {}).core || [x, y, w, h], P_ = (vv ? cw0 : ch0) / 2, k_ = P_ > 0 ? Math.ceil((fT + 14 + inSk) / P_) : 0, a_ = (vv ? Q[1] : Q[0]) - k_ * P_, L_ = (vv ? Q[3] : Q[2]) + 2 * k_ * P_; el("path", { d: vv ? loops(cx0, a_, 0, 1, 1, 0, L_, cw0) : loops(a_, cy0, 1, 0, 0, 1, L_, ch0), ...INS, "clip-path": `url(#${id})` }, g);\n          const gL = vv ? [[[x + gy, cy0], [x + gy, cy0 + ch0]], [[x + w - gy, cy0], [x + w - gy, cy0 + ch0]]] : [[[cx0, y + gy], [cx0 + cw0, y + gy]], [[cx0, y + h - gy], [cx0 + cw0, y + h - gy]]];\n          if (!j0) gL.push(vv ? [[x + gy, y + gy], [x + w - gy, y + gy]] : [[x + gy, y + gy], [x + gy, y + h - gy]]);\n          if (!j1) gL.push(vv ? [[x + gy, y + h - gy], [x + w - gy, y + h - gy]] : [[x + w - gy, y + gy], [x + w - gy, y + h - gy]]);\n          gL.forEach(([a, b]) => LQ_.push([a, b, { ...LAYER_LINE }, f]));\n        }\n      }\n      const L = vv ? [[[x + hf, y - ov0], [x + hf, y + h + ov1]], [[x + w - hf, y - ov0], [x + w - hf, y + h + ov1]]] : [[[x - ov0, y + hf], [x + w + ov1, y + hf]], [[x - ov0, y + h - hf], [x + w + ov1, y + h - hf]]];\n      if (!j0) L.push(vv ? [[x, y + hf], [x + w, y + hf]] : [[x + hf, y], [x + hf, y + h]]);\n      if (!j1) L.push(vv ? [[x, y + h - hf], [x + w, y + h - hf]] : [[x + w - hf, y], [x + w - hf, y + h]]);\n      L.forEach(([a, b]) => LQ_.push([a, b, { stroke: C.line, "stroke-width": fT, "stroke-linecap": "butt" }, f]));\n    });\n    // [MM] kontūras pēc visiem pildījumiem; vietā, kur cita siena šķērso vai pieslēdzas (T, X), līniju pārtrauc: kontūras saplūst\n    LQ_.forEach(([a, b, st, f]) => { const vl = Math.abs(a[0] - b[0]) < 0.01, c = vl ? a[0] : a[1], hw = (+st["stroke-width"] || 1) / 2, fv = f[4] === "v", fq0 = fv ? f[0] : f[1], fq1 = fq0 + (fv ? f[2] : f[3]);\n      let segs = [[Math.min(vl ? a[1] : a[0], vl ? b[1] : b[0]), Math.max(vl ? a[1] : a[0], vl ? b[1] : b[0])]];\n      walls.forEach(r => { const rv = r[4] === "v", rq0 = rv ? r[0] : r[1], rq1 = rq0 + (rv ? r[2] : r[3]); if (rv === fv && Math.abs(rq0 - fq0) < 1 && Math.abs(rq1 - fq1) < 1) return;   /* pati siena vai tās turpinājums */\n        const q0 = vl ? r[0] : r[1], q1 = q0 + (vl ? r[2] : r[3]), cw_ = Math.min(14 * WL("inner"), (rv ? r[2] : r[3]) / 3), u0 = (vl ? r[1] : r[0]) + cw_, u1 = (vl ? r[1] + r[3] : r[0] + r[2]) - cw_; if (u1 <= u0 || !(q0 < c - hw - 0.5 && q1 > c + hw + 0.5)) return;   /* tikai, ja otra siena šķērso līniju (uz kopīgas ārējās malas līnija paliek) */   /* stūris: līnija turpinās līdz otras sienas kontūrai */\n        segs = segs.flatMap(([p, q]) => { if (u1 <= p || u0 >= q) return [[p, q]]; const o = []; if (u0 > p) o.push([p, u0]); if (u1 < q) o.push([u1, q]); return o; }); });\n      segs.filter(z => z[1] - z[0] > 0.5).forEach(([p, q]) => el("line", vl ? { x1: c, y1: p, x2: c, y2: q, ...st } : { x1: p, y1: c, x2: q, y2: c, ...st }, g)); });\n  }\n  // a partition meeting the outer wall merges with it: no contour line across the joint, the hatching runs on'),
    ]:
        assert a in cad, 'SBE cad.js (mm_extra): nav atrasts ' + a[:60]
        cad = cad.replace(a, b, 1)
    return cad


def build(model_path, langs=None):
    m = json.load(open(model_path, encoding='utf-8'))
    if m.get('kontura'):   # kontūra no blokiem un robiem → poly, recess (fasāžu ieliekumi)
        import kontura
        err = kontura.apply(m)
        if err:
            print('BRĪDINĀJUMS: kontūra:', err)
    cfg = json.load(open(os.path.join(HERE, 'sablons', 'mm-config.json'), encoding='utf-8'))
    j = m.get('jumts', {})
    cfg['roof'].update({k: j[k] for k in ('pitch', 'ov', 'eave') if k in j})
    cfg['roof']['hip'] = hip_deg(m)   # četrslīpju jumts arī plānā un fasādēs (tāds pats kā 3D)
    if j.get('forma') in ('vienslipa', 'parapets'):   # vienslīpu jumts / plakans ar parapetu
        import math
        par = j.get('forma') == 'parapets'
        fall = j.get('krit') if j.get('krit') in ('north', 'south', 'east', 'west') else 'south'
        run = m['D'] if fall in ('north', 'south') else m['W']
        lo = round(j.get('h_zema') or j.get('eave') or 2600); hi = round(j.get('h_augsta') or lo + (500 if par else 900))
        dz = float(j.get('dz') if j.get('dz') is not None else 300)
        sl = round(math.degrees(math.atan(max(0, hi - dz - lo) / run)), 3)
        mono = {'fall': fall, 'lo': lo, 'hi': hi}
        if par: mono.update(par=True, dz=dz)
        cfg['roof'].update(mono=mono, eave=lo, hip=0, pitch=sl if par else round(math.degrees(math.atan((hi - lo) / run)), 3))
        if par: cfg['roof']['ov'] = 0
    cfg['tb']['object'] = [m['nosaukums']]
    import datetime
    pr = {**cfg.get('projekts', {}), **m.get('projekts', {})}
    if not pr.get('datums'):
        pr['datums'] = datetime.date.today().strftime('%d.%m.%Y')
    pr['modelis'] = 'MM ' + m.get('platiba_grupa', '').replace('m2', '')   # rakstlaukumā tikai MM un m²
    if pr.get('uznemums'):   # uzņēmuma (klienta) projektā skaitlis = apbūves laukums, ne MM modeļa grupa
        from apbuve import apb_m2
        pr['modelis'] = 'MM ' + str(round(apb_m2(m)))
    pr.update(nosaukums=m['nosaukums'], ievade=m.get('ievade', {}), pitch=cfg['roof']['pitch'])
    # projekta piezīmes no izvēlēm: pamati (+ cokols), griestu augstums, papildu teksts
    pam = cfg['pamati'][pr.get('pamati', 'stabveida')]
    g = int(pr.get('griesti', 2200) or 0)
    extra = pr.get('piezimes') or []
    ck = pr.get('cokols') or 'RAL 9005'   # stabveida pamatu metāla cokola tonis
    pr['cokols'], pr['cokols_hex'] = ck, {'RAL 9005': '#1d1d1d', 'RAL 7016': '#383E42'}.get(ck, '#1d1d1d')
    cp = pr.get('cokols_plate')   # pamatu plātnes cokola tonis (tonēts betons); None = dabīgs betons
    pr['cokols_plate'] = cp if cp in ('RAL 9005', 'RAL 7016') else None
    pr['cokols_plate_hex'] = {'RAL 9005': '#2b2b2d', 'RAL 7016': '#575c60'}.get(pr['cokols_plate'], '#9b9c98')
    pam = {k: [l.replace('RAL 9005', ck) for l in v] for k, v in pam.items()}
    if pr['cokols_plate']:   # pamatu plātne ar tonētu betona cokolu
        pam = {k: [l.replace('Cokols: betons.', 'Cokols: tonēts betons ' + pr['cokols_plate'] + '.').replace('Plinth: concrete.', 'Plinth: tinted concrete ' + pr['cokols_plate'] + '.') for l in v] for k, v in pam.items()}
    lf = bool(m.get('loft'))   # bez mansarda: vienkārši griestu augstums
    pr['piezimes'] = pam['lv'] + ([f'Griestu augstums zem mansarda {g} mm.' if lf else f'Griestu augstums {g} mm.'] if g else []) + extra
    pr['piezimes_en'] = pam['en'] + ([f'Ceiling height under the loft {g} mm.' if lf else f'Ceiling height {g} mm.'] if g else []) + (pr.get('piezimes_en') or extra)
    # grīdas pīrāgs fasādēs: stabveida pamatiem apdare līdz grīdas apakšai (−G1), metāla cokols līdz 40 mm virs zemes
    if pr.get('pamati', 'stabveida') == 'stabveida':
        cfg['floor'] = {'foundation': 'stabi', 'above': pr.get('pamatu_augstums') or cfg['floor'].get('posts_ground', 600)}
    tone = cfg['toni'][pr.get('tonis', 'peleks')]
    pr['tonis_lv'], pr['tonis_en'], pr['tonis_sw'] = tone['lv'], tone['en'], tone['sw']
    if pr.get('fasade_hex'):   # fasādes krāsa pēc izvēles (RAL vai brīva krāsa)
        pr['tonis_sw'] = pr['fasade_hex']
        if pr.get('fasade_ral'):
            pr['tonis_lv'] = pr['tonis_en'] = pr['fasade_ral']
    # [MM] fasādes tonis pa pusēm (projekts.fasade_side) un pārkares tonis (projekts.parkare_hex): apdares tekstūru pārkrāso SVG filtrs,
    # tam vajag tekstūras vidējo gaišumu (toņa "lum" konfigurācijā vai izvēlētās krāsas gaišums)
    _hx = pr.get('fasade_hex') if pr.get('fasade_tex') else None
    pr['fasade_lum'] = (sum(k * int(_hx[i:i + 2], 16) for k, i in ((.299, 1), (.587, 3), (.114, 5))) / 255) if _hx else tone.get('lum', 0.25)
    pr['sturi'] = tone.get('sturi', 0)   # sarkanajam tonim: balti 90 mm stūru dēļi (norvēģu standarts)
    so = pr.get('sturi_opc')   # dekoratīvie stūra dēļi: nav / balts / melns / tonis (bez vējmalas); citādi pēc toņa
    if so:
        pr['sturi'] = 0 if so == 'nav' else 90
        pr['sturi_hex'] = {'balts': '#F2F0EA', 'melns': '#1d1d1d', 'tonis': tone['sw']}.get(so, '#F2F0EA')
    pr['fascia'] = tone.get('vejmala') == 'balta'   # horizontāla balta fascija tikai sarkanajam
    lg = pr.get('logu_tonis') or tone.get('logi', 'RAL 7016')   # logu rāmju tonis: no fasādes toņa vai izvēlēts (projekts.logu_tonis)
    pr['logi'], pr['logi_hex'] = lg, RAL.get(lg, '#383E42')
    if pr.get('logu_hex'):   # brīva rāmju krāsa (krāsas spainis)
        pr['logi_hex'] = pr['logu_hex']
    tc = lambda c: tone['sw'] if c == 'tonis' else c   # 'tonis' = fasādes tonī
    cfg.setdefault('win', {}).update(colorOut=pr['logi'], casingColor=tc(pr.get('aplodas')) or pr['logi'], sillColor=tc(pr.get('palodzes')))   # aplodu tonis var atšķirties (projekts.aplodas)   # logu rāmji un apmales pēc toņa (sarkanajam balti RAL 9016)
    pr['vejkaste'] = m.get('jumts', {}).get('vejkaste', True) is not False   # jumta pārkare ar vēja kasti (slēgta)
    cfg['projekts'] = pr
    for k_, v_ in (pr.get('piragi_layers') or {}).items():   # redaktorā labotie pīrāgu slāņi (projekts.piragi_layers)
        if k_ in cfg['layers']:
            cfg['layers'][k_]['layers'] = v_
        elif k_ == 'P1':   # mansarda grīda
            cfg['layers']['P1'] = {'name': (pr.get('piragi_names') or {}).get('P1') or 'S-02 Mansarda grīda', 'layers': v_}
    for k_, v_ in (pr.get('piragi_names') or {}).items():   # pārdēvētas konstrukcijas (projekts.piragi_names)
        if k_ in cfg['layers'] and v_:
            cfg['layers'][k_]['name'] = v_
    for w_ in pr.get('wall_types') or []:   # redaktorā pievienotie starpsienu veidi (projekts.wall_types) nonāk AR sienu specifikācijā
        if w_.get('id') and w_.get('layers'):
            cfg['layers'][w_['id']] = {'name': w_.get('name') or w_['id'], 'layers': w_['layers']}
    _th = lambda L_: sum(l[1] for l in L_ if not (len(l) > 2 and l[2] == 'n'))   # slāņi "latojumā" (n) neskaitās biezumā, kā redaktorā
    T = _th(cfg['layers']['S1']['layers'])
    t = _th(cfg['layers']['S2']['layers'])

    cad = open(os.path.join(SBE, 'plani', 'cad.js'), encoding='utf-8').read()
    ar = open(os.path.join(SBE, 'plani', 'ar.js'), encoding='utf-8').read()
    sheet = open(os.path.join(HERE, 'sablons', 'mm-sheet.js'), encoding='utf-8').read()
    sheet += '\n' + open(os.path.join(HERE, 'sablons', 'mm-pamati.js'), encoding='utf-8').read()   # [MM] pamatu un komunikāciju plāns
    anchor = '  // ---------- Rev. 8:'
    assert anchor in cad, 'SBE cad.js: nav atrasts Rev. 8 bloks'
    m, lf_m = _kapnes_abos_stavos(m)
    blocks = open(os.path.join(HERE, 'sablons', 'mm-mebeles.js'), encoding='utf-8').read() + rev_block(m)
    if m.get('loft'):   # mansards: tās pašas ārsienas, savas telpas, logi un mēbeles
        lfx = {k: v for k, v in m.items() if k not in ('freeWalls', 'wallCuts', 'sienas_v2')}   # [MM] 1. stāva starpsienas mansardā nezīmē
        lfx['freeWalls'] = [f for f in m.get('freeWalls', []) if len(f) < 6 or f[5] != 'i']
        if m['loft'].get('axOff'):   # [MM] mansarda plānam savs būvasu attālums
            lfx['axOff'] = {**(m.get('axOff') or {}), **m['loft']['axOff']}
        blocks += rev_block({**lfx, **lf_m, 'id': m['id'] + ' mansards'}, REV + 1)
    cad = cad.replace(anchor, blocks + anchor, 1)
    AXH = 'function padRects(v) {   // [MM] wallPad → taisnstūri [x, y, w, h, o] fasādēm\n  return (v.wallPad || []).map(q => { const L = q.b - q.a; return q.side === "west" ? [-q.t, q.a, q.t, L, "v"] : q.side === "east" ? [v.W, q.a, q.t, L, "v"] : q.side === "north" ? [q.a, -q.t, L, q.t, "h"] : [q.a, v.D, L, q.t, "h"]; });\n}\nfunction arDimK() { return window.AR_PK ? Math.min(1.15, 0.01 / window.AR_PK) : 1; }\nfunction arRowGeo() { const k = arDimK(), rk = Math.max(0.72, Math.min(1, k)); return { k, rk, first: Math.round(650 * rk), step: Math.round(600 * rk), tagE: Math.round(250 * Math.max(0.76, Math.min(1, k))), axGap: Math.round(450 * rk), bubR: Math.round(300 * Math.max(0.6, Math.min(1, k))) }; }\nfunction planChainReach(v, opt) {\n  if (opt && opt.noDims) return { n: 0, s: 0, w: 0, e: 0 };\n  const RG = arRowGeo(), E0 = opt && opt.tags ? RG.tagE : 0, CO = (window.AR && AR.projekts && AR.projekts.chainOff) || {};\n  const XP = [].concat(v.porch ? [v.porch.poly] : [], (v.terraces || []).filter(t => !t.hidePlan).map(t => t.poly)).flat();\n  const ex = { n: Math.max(0, ...XP.map(q => -q[1])), s: Math.max(0, ...XP.map(q => q[1] - v.D)), w: Math.max(0, ...XP.map(q => -q[0])), e: Math.max(0, ...XP.map(q => q[0] - v.W)) };\n  const at = (k, val) => v.poly.filter(p => p[k] === val).map(p => p[1 - k]);\n  const axX = opt && opt.axes && v.axes && v.axes.x.length > 1 ? v.axes.x.map(a => a[0]) : null;\n  const axY = opt && opt.axes && v.axes && v.axes.y.length > 1 ? v.axes.y.map(a => a[0]) : null;\n  const wins = (pred, a) => (v.windows || []).filter(pred).flatMap(w => [a(w), a(w) + w.len]);\n  const ent = sd => v.entryInChain !== false ? (v.doors || []).filter(d => d.entry && (d.o === "h" ? (d.y < v.D / 2 ? "north" : "south") : (d.x < v.W / 2 ? "west" : "east")) === sd).flatMap(d => d.o === "h" ? [d.x, d.x + d.w] : [d.y, d.y + d.w]) : [];\n  const HID = v.dimOff || [], uniq = p => [...new Set(p.map(Math.round))];\n  const cnt = (open, wall, ax, sid) => {\n    const rows = [open], kinds = ["o"], wl = uniq([...wall, ...(ax ? [Math.min(...ax), Math.max(...ax)] : [])]);\n    if (wl.length > 2) { rows.push(wl); kinds.push("w"); }\n    if (ax) { if (ax.length > 2) { rows.push(ax); kinds.push("a"); } rows.push([Math.min(...ax), Math.max(...ax)]); kinds.push("t"); }\n    else if (wl.length > 2) { rows.push([Math.min(...wl), Math.max(...wl)]); kinds.push("t"); }\n    if (rows.length > 1 && uniq(open).length <= 2) { rows.shift(); kinds.shift(); }\n    if (v.gabMeri) return HID.includes(sid + ":t") ? 0 : 1;\n    return kinds.filter(kd => !HID.includes(sid + ":" + kd)).length;\n  };\n  const bot = [0, v.W]; v.poly.forEach(p => { if (p[1] === v.D) bot.push(p[0]); });\n  const cc = {\n    n: cnt([0, v.W, ...wins(w => w.o === "h" && chSide(v, w) === "north", w => w.x), ...ent("north")], [0, v.W, ...at(1, 0)], axX, "n"),\n    w: cnt([0, v.D, ...wins(w => w.o === "v" && chSide(v, w) === "west", w => w.y), ...ent("west")], [0, v.D, ...at(0, 0)], axY, "w"),\n    e: cnt([0, v.D, ...wins(w => w.o === "v" && chSide(v, w) === "east", w => w.y), ...ent("east")], [0, v.D, ...at(0, v.W)], axY, "e"),\n    s: cnt([0, v.W, ...ent("south"), ...wins(w => w.o === "h" && chSide(v, w) === "south", w => w.x)], bot, axX, "s"),\n  };\n  const out = {};\n  ["n", "s", "w", "e"].forEach(k => { out[k] = cc[k] > 0 ? E0 + (ex[k] > 0 ? ex[k] + 300 : 0) + (CO[k] || 0) + RG.first + RG.step * (cc[k] - 1) : 0; });\n  return out;\n}\nfunction axOffs(v, opt) {   // [MM] asu galu attālums katrā pusē: vienmēr ārpus mērķēdēm un ārtelpām (lieveņa, terases); v.axOff pārraksta tikai uz āru\n  const RG = arRowGeo(), base = v.gabMeri ? 0 : (opt && opt.axOff) || Math.round(1650 * RG.rk), pts = [].concat((v.porch ? [v.porch.poly] : []), (v.terraces || []).filter(t => !t.hidePlan).map(t => t.poly)).flat();\n  const ex = { n: Math.max(0, ...pts.map(q => -q[1])), s: Math.max(0, ...pts.map(q => q[1] - v.D)), w: Math.max(0, ...pts.map(q => -q[0])), e: Math.max(0, ...pts.map(q => q[0] - v.W)) };\n  const ch = planChainReach(v, opt || {}), r = {};\n  ["n", "s", "w", "e"].forEach(k => { const minC = ch[k] ? ch[k] + RG.axGap : 0, def = Math.max(base + (ex[k] > 0 ? ex[k] + 400 : 0), minC); r[k] = (v.axOff && v.axOff[k] != null) ? Math.max(v.axOff[k], 400) : def; });\n  return r;\n}\nfunction terFix(t) {   // [MM] lietotāja terase: kopija ar stūru statņiem (t.corners), ja nav norādīti\n  const xs = t.poly.map(q => q[0]), ys = t.poly.map(q => q[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2, sz = 300;\n  const posts = t.posts || (t.corners ? t.poly.map(q => [q[0] > cx ? q[0] - sz : q[0], q[1] > cy ? q[1] - sz : q[1], sz]) : []);\n  return Object.assign({}, t, { __ter: 1, posts });\n}\nfunction terPat(g, pc, x0, y0) {   // [MM] terases tekstūra (augšupielādēta), pagriežama: tekstūras platums texW mm\n  const id = "tp" + Math.random().toString(36).slice(2, 7), w = pc.texW || 1000, h = pc.texH || w;\n  const pat = el("pattern", { id, patternUnits: "userSpaceOnUse", width: w, height: h, patternTransform: `rotate(${pc.texRot || 0}) translate(${x0 || 0} ${y0 || 0})` }, g);\n  el("image", { href: pc.tex, width: w, height: h, preserveAspectRatio: "none" }, pat);\n  return id;\n}\nfunction postVisible(v, side, q) {   // [MM] brīvais stabs fasādē redzams tikai, ja māja to neaizsedz (stabi otrā mājas pusē nerādās)\n  const X = side === "west" || side === "east", pos = side === "south" || side === "east", c = X ? q.y + q.d / 2 : q.x + q.w / 2, front = X ? (pos ? q.x + q.w : q.x) : (pos ? q.y + q.d : q.y), P = v.poly;\n  let ext = null;\n  for (let i = 0; i < P.length; i++) { const A = P[i], B = P[(i + 1) % P.length], u0 = X ? A[1] : A[0], u1 = X ? B[1] : B[0], w0 = X ? A[0] : A[1], w1 = X ? B[0] : B[1];\n    if ((u0 - c) * (u1 - c) > 0 || u0 === u1) continue; const w = w0 + (w1 - w0) * (c - u0) / (u1 - u0); ext = ext == null ? w : (pos ? Math.max(ext, w) : Math.min(ext, w)); }\n  for (const f of (v.freeWalls || []).filter(f_ => f_[5] !== \"i\")) { const fu0 = X ? f[1] : f[0], fu1 = X ? f[1] + f[3] : f[0] + f[2], ff = X ? (pos ? f[0] + f[2] : f[0]) : (pos ? f[1] + f[3] : f[1]); if (c > fu0 && c < fu1 && (pos ? ff > front + 50 : ff < front - 50)) return false; }   // izbīdītā siena priekšā aizsedz stabu\n  return ext == null || (pos ? front >= ext - 50 : front <= ext + 50);\n}\nfunction terEdge(pc, side, v) {   // [MM] terases redzamā mala fasādē: tikai ja iziet aiz fasādes līnijas\n  const xs = pc.poly.map(q => q[0]), ys = pc.poly.map(q => q[1]), a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...ys), d = Math.max(...ys);\n  const bx = b <= 1 || a >= v.W - 1, by = d <= 1 || c >= v.D - 1;   // terase blakus mājai: no sāniem redzama kā dēļu plātne\n  if ((side === "north" || side === "south") && bx) return [[a, c], [b, c]];\n  if ((side === "west" || side === "east") && by) return [[a, c], [b, c]];\n  // [MM] mala redzama tur, kur māja (ieliekumos, nišās) ir tālāk par terases malu: paraugs gar malu pret mājas kontūru\n  const X = side === "west" || side === "east", pos = side === "south" || side === "east", lo = X ? c : a, hi = X ? d : b, edge = side === "south" ? d : side === "north" ? c : side === "east" ? b : a, P = v.poly;\n  let m0 = null, m1 = null;\n  for (let u = lo; u <= hi + 0.5; u += Math.max(20, (hi - lo) / 400)) {\n    let ext = null;\n    for (let i = 0; i < P.length; i++) { const A = P[i], B = P[(i + 1) % P.length], u0 = X ? A[1] : A[0], u1 = X ? B[1] : B[0], w0 = X ? A[0] : A[1], w1 = X ? B[0] : B[1];\n      if ((u0 - u) * (u1 - u) > 0 || u0 === u1) continue; const w = w0 + (w1 - w0) * (u - u0) / (u1 - u0); ext = ext == null ? w : (pos ? Math.max(ext, w) : Math.min(ext, w)); }\n    if (ext == null || (pos ? edge > ext + 50 : edge < ext - 50)) { if (m0 == null) m0 = u; m1 = u; }\n  }\n  if (m0 == null) return [];\n  return X ? [[edge, m0], [edge, m1]] : [[m0, edge], [m1, edge]];\n}\n'
    NOSILL_JS = ('function mmNoSill(v, w) {   // [MM] terase loga priekšā ir vienā līmenī ar loga apakšu vai augstāk: palodzes un tās ēnas nav\n'
                 '  const P_ = (v.projekts || {}).__nosill === false ? null : (v.terraces || []).filter(t => !t.hidePlan && t.poly && t.poly.length > 2 && (t.up || t.th));\n'
                 '  if (!P_ || !P_.length) return false;\n'
                 '  const sd = winSide(v, w), H = w.o === "h", cx = H ? w.x + w.len / 2 : w.x, cy = H ? w.y : w.y + w.len / 2, sg = sd === "north" || sd === "west" ? -1 : 1;\n'
                 '  const inP = (p, Q) => { let c = false; for (let i = 0, j = Q.length - 1; i < Q.length; j = i++) { const A = Q[i], B = Q[j]; if ((A[1] > p[1]) !== (B[1] > p[1]) && p[0] < (B[0] - A[0]) * (p[1] - A[1]) / (B[1] - A[1]) + A[0]) c = !c; } return c; };\n'
                 '  const tz = t => t.up ? -(ROOF.plinth - 40 - t.up - (t.th || 120)) : -Math.max(-300, ROOF.plinth - 40 - t.th);\n'
                 '  return P_.some(t => [300, 450, 700].some(d => inP(H ? [cx, cy + sg * d] : [cx + sg * d, cy], t.poly)) && tz(t) >= (w.sill || 0) - 15);\n'
                 '}\n')
    AXH += NOSILL_JS
    AXH += 'function mmCK(v) { return ((v && v.projekts) || {}).cokols_k || (((typeof AR !== "undefined" && AR) || {}).projekts || {}).cokols_k || null; }\n'
    AXH += ('function mmCok(v, side, map, span) {   // [MM] cokola kontūra (projekts.cokols_k.poly): fasādes cokola posmi [u0, u1]; nav kontūras = null (visa fasāde)\n'
            '  const ck = mmCK(v); if (!ck || !ck.poly || ck.poly.length < 3) return null;\n'
            '  const Q = ck.poly, inP = (p) => { let c = false; for (let i = 0, j = Q.length - 1; i < Q.length; j = i++) { const A = Q[i], B = Q[j]; if ((A[1] > p[1]) !== (B[1] > p[1]) && p[0] < (B[0] - A[0]) * (p[1] - A[1]) / (B[1] - A[1]) + A[0]) c = !c; } return c; }, out = [];\n'
            '  Q.forEach((a, i) => { const b = Q[(i + 1) % Q.length], H = Math.abs(a[1] - b[1]) < 1, V = Math.abs(a[0] - b[0]) < 1; if (!H && !V) return;\n'
            '    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, sd = H ? (inP([mx, my - 5]) ? "south" : "north") : (inP([mx - 5, my]) ? "east" : "west");\n'
            '    if (sd !== side) return; const u = [map(H ? a[0] : a[1]), map(H ? b[0] : b[1])]; out.push([Math.min(...u), Math.max(...u)]); });\n'
            '  out.sort((p, q) => p[0] - q[0]); const m = []; out.forEach(r => { const l = m[m.length - 1]; if (l && r[0] <= l[1] + 1) l[1] = Math.max(l[1], r[1]); else m.push(r.slice()); });\n'
            '  return m;\n'
            '}\n')
    AXH += ('function mmTerBot(v, f, fT) {   // [MM] fasādē: brīvās sienas apakšmala = apakšējās terases apakša zem sienas (nevis zeme), ja sienas vidus ir terases kontūrā\n'
            '  const cx = f[0] + f[2] / 2, cy = f[1] + f[3] / 2, inP = (p, Q) => { let c = false; for (let i = 0, j = Q.length - 1; i < Q.length; j = i++) { const A = Q[i], B = Q[j]; if ((A[1] > p[1]) !== (B[1] > p[1]) && p[0] < (B[0] - A[0]) * (p[1] - A[1]) / (B[1] - A[1]) + A[0]) c = !c; } return c; };\n'
            '  const T_ = (v.terraces || []).filter(t => !t.hidePlan && !t.pak && t.poly && t.poly.length > 2 && [[0, 0], [1, 1], [-1, -1], [1, -1], [-1, 1]].some(([a, b]) => inP([cx + a * Math.max(5, f[2] / 2 - 1), cy + b * Math.max(5, f[3] / 2 - 1)], t.poly)));\n'
            '  return T_.length ? Math.max(fT, ...T_.map(t => ROOF.plinth - 40 - (t.up || 0))) : fT;\n'
            '}\n')
    AXH += 'function mmOutDoor(v, d) {   // [MM] ārdurvis: galvenās (entry) vai jebkuras durvis ārsienā (pie mājas malas vai ārsienas biezumā)\n  if (d.entry) return true;\n  if (typeof T !== "undefined" && Math.abs((+d.th || 0) - T) < 1) return true;\n  return d.o === "h" ? (d.y <= 1 || d.y + (+d.th || 0) >= v.D - 1) : (d.x <= 1 || d.x + (+d.th || 0) >= v.W - 1);\n}\nfunction mmDoorFace(g, x, w, H, st, hl, leaf, casC, dc) {   // [MM] ārdurvju skats no ārpuses: stils "stikls" (stikla josla + garais rokturis), "metals" (pilns metāls, klasisks rokturis), "dekors" (stikla spraugas + iestrādes), "metlogs" (metāls ar šauru stikla logu vidū), "bezramis" (bez aplodām, vērtne vienā plaknē, smalks rokturis)\n  const R = (a, b, c, d, o) => el("rect", Object.assign({ x: a, y: b, width: c, height: d }, o), g);\n  if (st === "bezramis") dc = 0;\n  if (dc) R(x - dc, -H - dc, w + 2 * dc, H + dc, { fill: casC, stroke: "#111", "stroke-width": 8 });\n  R(x, -H, w, H, { fill: leaf, stroke: "#111", "stroke-width": st === "bezramis" ? 6 : 10 });\n  const lk = hl ? x + w : x, sg = hl ? -1 : 1, bar = () => R(hl ? x + w - 250 : x + 222, -1600, 28, 1100, { fill: "#b9bcbe", stroke: "#111", "stroke-width": 3 });   // garais rokturis 28 mm (smalkāks)\n  if (st === "metlogs") {   // metāla vērtne ar šauru vertikālu stikla logu melnā rāmī vērtnes vidū, melns rokturis ar rozetēm\n    const gw = Math.round(w * .2), gx = x + w / 2 - gw / 2 - sg * w * .06;\n    R(gx - 22, -1960, gw + 44, 1680, { fill: "#141617", stroke: "#5b6166", "stroke-width": 3 });\n    R(gx, -1938, gw, 1636, { fill: "url(#glass)", stroke: "#111", "stroke-width": 3 });\n  }\n  if (st === "metals" || st === "metlogs") {\n    if (st === "metals") { R(x + 110, -H + 110, w - 220, H - 220, { fill: "none", stroke: "rgba(0,0,0,.6)", "stroke-width": 7 });\n    R(x + 150, -H + 150, w - 300, H - 300, { fill: "none", stroke: "rgba(255,255,255,.14)", "stroke-width": 5 }); }\n    const cx = lk + sg * (st === "metals" ? 55 : 115), BK = "#141617", ED = { stroke: "#5b6166", "stroke-width": 3 };   // melns minimālistisks rokturis: pilnam metālam precīzi 110 mm rāmja joslas vidū (25..85 mm)\n    R(cx - 30, -1080, 60, 60, Object.assign({ fill: BK, rx: 4 }, ED));\n    R(Math.min(cx, cx + sg * 150), -1058, 150, 16, Object.assign({ fill: BK, rx: 3 }, ED));\n    R(cx - 30, -985, 60, 60, Object.assign({ fill: BK, rx: 4 }, ED));\n    el("circle", { cx, cy: -955, r: 15, fill: "none", stroke: "#8a9096", "stroke-width": 4 }, g);\n    el("rect", { x: cx - 3, y: -960, width: 6, height: 14, fill: "#8a9096" }, g);\n  } else if (st === "dekors") {\n    const gw = Math.round(w * .42), gx = hl ? x + 140 : x + w - 140 - gw;\n    [1150, 1400, 1650, 1900].forEach(z => R(gx, -z - 90, gw, 90, { fill: "url(#glass)", stroke: "#111", "stroke-width": 5 }));\n    [450, 700].forEach(z => el("line", { x1: x + 60, y1: -z, x2: x + w - 60, y2: -z, stroke: "#c9ccce", "stroke-width": 9 }, g));\n    bar();\n  } else if (st === "bezramis") {   // bezrāmja: slēptā kārba (tikai šaura ēnas sprauga ap vērtni), vērtne bez dalījuma, smalks garais rokturis no apakšas līdz augšai\n    R(x + 12, -H + 12, w - 24, H - 12, { fill: "none", stroke: "rgba(0,0,0,.55)", "stroke-width": 4 });\n    R(hl ? x + w - 200 : x + 182, -1900, 18, 1600, { fill: "#b9bcbe", stroke: "#111", "stroke-width": 2.5 });\n  } else {\n    R(hl ? x + 120 : x + w - 280, -1950, 160, 1800, { fill: "url(#glass)", stroke: "#111", "stroke-width": 5 });\n    bar();\n  }\n}\n'
    AXH += 'function mmGwPoly(v, gw) {   // [MM] slīpā frontona loga ārējā kontūra fasādē [[u, z]] (tā pati apgriešana pie jumta kā elevation); null, ja logs neietilpst\n  const span = gw.side === "east" || gw.side === "west" ? v.D : v.W, tn = Math.tan(ROOF.pitch * Math.PI / 180), mp = gw.side === "north" ? (a => v.W - a) : gw.side === "east" ? (a => v.D - a) : (a => a);\n  const b0 = Math.min(mp(gw.u0), mp(gw.u1)), b1 = Math.max(mp(gw.u0), mp(gw.u1)), z0 = gw.z0 || 2450, off = gw.gap != null ? +gw.gap : 245;\n  const u0x = mp(gw.u0), u1x = mp(gw.u1), sg = u1x >= u0x ? 1 : -1, MN = monoFacade(v, gw.side);\n  const lin = gw.h != null ? (() => { const m = sg * Math.tan((+gw.ang || 0) * Math.PI / 180); return [m, z0 + (+gw.h) - m * u0x]; })() : (MN && MN.role === "prof" && !MN.par && MN.zw) ? (() => { const z00 = MN.zw(0); return [(MN.zw(span) - z00) / span, z00 - off]; })() : null;\n  const uMin = lin ? 0 : Math.max(0, (z0 + off - ROOF.eave) / tn), a0 = Math.max(b0, uMin), a1 = Math.min(b1, span - uMin);\n  if (a1 - a0 < 50) return null;\n  const h = lin ? [lin] : [[tn, ROOF.eave - off], [-tn, ROOF.eave - off + span * tn]];\n  let pg = [[a0, z0], [a1, z0], [a1, 1e6], [a0, 1e6]];\n  h.forEach(([m, c]) => { const f = q => c + m * q[0] - q[1], out = [];\n    pg.forEach((q, j) => { const r = pg[(j + 1) % pg.length], fq = f(q), fr = f(r);\n      if (fq >= 0) out.push(q); if ((fq >= 0) !== (fr >= 0)) { const t = fq / (fq - fr); out.push([q[0] + (r[0] - q[0]) * t, q[1] + (r[1] - q[1]) * t]); } });\n    pg = out; });\n  return pg.length > 2 ? pg : null;\n}\nfunction mmGwInfo(poly) {   // slīpā loga mēri: pilnais augstums, līdz lūzumam (plecs), augšējā daļa, slīpuma leņķi\n  const P = (poly || []).map(q => [+q[0], +q[1]]);\n  if (P.length < 3) return { H: 0, br: null, up: null, angs: [] };\n  const y0 = Math.min(...P.map(p => p[1])), H = Math.round(Math.max(...P.map(p => p[1])) - y0);\n  const edges = [];\n  for (let i = 0; i < P.length; i++) {\n    const a = P[i], b = P[(i + 1) % P.length], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);\n    if (len < 1) continue;\n    let deg = Math.abs(Math.atan2(dy, dx) * 180 / Math.PI);\n    if (deg > 90) deg = 180 - deg;\n    edges.push({ a, b, deg });\n  }\n  const sloped = edges.filter(e => e.deg > 12 && e.deg < 78), vert = edges.filter(e => e.deg >= 78);\n  const near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 3, shoulders = [];\n  sloped.forEach(e => [e.a, e.b].forEach(p => {\n    if (p[1] < y0 + 40 || p[1] > y0 + H - 40) return;\n    if (vert.some(v => near(v.a, p) || near(v.b, p))) shoulders.push(p[1] - y0);\n  }));\n  const br = shoulders.length ? Math.round(Math.min(...shoulders)) : null;\n  return { H, br, up: br != null ? H - br : null, angs: [...new Set(sloped.map(e => Math.round(e.deg)))] };\n}\nfunction mmGwSize(c) {\n  const d = mmGwInfo(c.poly), a = (d.angs.join("/") || "–") + "°";\n  return d.br != null ? d.H + " · lūz." + d.br + " · aug." + d.up + " · " + a : d.H + " · " + a;\n}\nfunction mmGwInset(poly, d) {   // kontūra iekšup pa d mm (pusplaknes); īsa mala pazūd, nevis krustojas\n  let pg = poly.map(p => [p[0], p[1]]);\n  for (let i = 0; i < poly.length; i++) {\n    const a = poly[i], b = poly[(i + 1) % poly.length];\n    let dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);\n    if (len < 1e-6) continue;\n    dx /= len; dy /= len;\n    const nx = -dy, ny = dx, c = nx * (a[0] + nx * d) + ny * (a[1] + ny * d), out = [];\n    pg.forEach((q, j) => {\n      const r = pg[(j + 1) % pg.length], fq = nx * q[0] + ny * q[1] - c, fr = nx * r[0] + ny * r[1] - c;\n      if (fq >= -1e-6) out.push(q);\n      if ((fq >= 0) !== (fr >= 0) && Math.abs(fq - fr) > 1e-9) { const t = fq / (fq - fr); out.push([q[0] + (r[0] - q[0]) * t, q[1] + (r[1] - q[1]) * t]); }\n    });\n    pg = out;\n    if (pg.length < 3) return [];\n  }\n  const o = [];\n  pg.forEach(p => { const q = o[o.length - 1]; if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.4) o.push(p); });\n  if (o.length > 2 && Math.hypot(o[0][0] - o[o.length - 1][0], o[0][1] - o[o.length - 1][1]) < 0.4) o.pop();\n  return o.length > 2 ? o : [];\n}\nfunction mmGwView(g, cx, y, c, sc) {   // [MM] slīpais logs specifikācijā: rāmis ar ieloci un stiklu kā parastajiem (bez ēnām), mēru ķēdes un slīpuma leņķis ar loku\n  const info = mmGwInfo(c.poly);\n  let Q = c.poly.map(q => [c.w - q[0], q[1]]);   // skats no iekšpuses (spoguļots)\n  let ar = 0; Q.forEach((p, i) => { const r = Q[(i + 1) % Q.length]; ar += p[0] * r[1] - r[0] * p[1]; });\n  if (ar < 0) Q.reverse();\n  const hasBr = info.br != null, padL = hasBr ? 5.6 : 3.6, cw = c.w * sc;\n  const s2 = Math.max(0.0008, Math.min((cw - padL) / c.w, 26 / Math.max(c.h, 1)));\n  const W2 = c.w * s2, x0 = cx - (padL + W2) / 2 + padL, y0 = y, fc = colHex(WINC().inn);\n  const gg = el("g", { transform: "translate(" + x0 + " " + y0 + ") scale(" + s2 + " " + (-s2) + ")" }, g);\n  const pts = q => q.map(p => p.join(",")).join(" "), sw = mm => +((mm / s2).toFixed(3));\n  const reb = mmGwInset(Q, 18), gl = mmGwInset(Q, 95).length > 2 ? mmGwInset(Q, 95) : mmGwInset(Q, 70);\n  el("polygon", { points: pts(Q), fill: fc, stroke: "#111", "stroke-width": sw(0.12) }, gg);\n  if (reb.length > 2) el("polygon", { points: pts(reb), fill: "none", stroke: "#111", "stroke-width": sw(0.06) }, gg);\n  if (gl.length > 2) el("polygon", { points: pts(gl), fill: "#8fadbb", stroke: "#111", "stroke-width": sw(0.06) }, gg);\n  // mēri: vertikālā ķēde pa kreisi (līdz lūzumam + augšdaļa, ārējā = kopā), platums apakšā\n  const P = p => [x0 + p[0] * s2, y0 - p[1] * s2], ink = { stroke: "#111", "stroke-width": 0.1 }, thin = { stroke: "#111", "stroke-width": 0.06 };\n  const tick = (x, yy) => el("line", { x1: x - 0.35, y1: yy + 0.35, x2: x + 0.35, y2: yy - 0.35, stroke: "#111", "stroke-width": 0.14 }, g);\n  const ys = Q.map(p => p[1]), yMin = Math.min(...ys), H = info.H, yTop = y0 - (yMin + H) * s2, yBot = y0 - yMin * s2;\n  const vnum = (x, a, b, t) => Math.abs(b - a) < 1.9 ? null : T_(g, x - 0.45, (a + b) / 2, String(t), { fs: 1.2, a: "middle", tr: "rotate(-90 " + (x - 0.45) + " " + ((a + b) / 2) + ")" });\n  const vdim = (x, lv) => {   // lv: līmeņi (papīra y), augošā secībā no apakšas\n    el("line", { x1: x, y1: lv[0] + 0.5, x2: x, y2: lv[lv.length - 1] - 0.5, ...ink }, g);\n    lv.forEach(yy => { tick(x, yy); el("line", { x1: x - 0.5, y1: yy, x2: x0 - 0.25, y2: yy, ...thin }, g); });\n  };\n  const xIn = x0 - 1.4, xOut = x0 - 3.4;\n  if (hasBr) {\n    const yB = y0 - (yMin + info.br) * s2;\n    vdim(xIn, [yBot, yB, yTop]); vnum(xIn, yBot, yB, info.br); vnum(xIn, yB, yTop, info.up);\n    vdim(xOut, [yBot, yTop]); vnum(xOut, yBot, yTop, H);\n  } else { vdim(xIn, [yBot, yTop]); vnum(xIn, yBot, yTop, H); }\n  { const xs = Q.map(p => p[0]), a = P([Math.min(...xs), yMin])[0], b = P([Math.max(...xs), yMin])[0], yw = yBot + 1.0;\n    el("line", { x1: a - 0.5, y1: yw, x2: b + 0.5, y2: yw, ...ink }, g);\n    [a, b].forEach(x => { tick(x, yw); el("line", { x1: x, y1: yBot + 0.25, x2: x, y2: yw + 0.5, ...thin }, g); });\n    T_(g, (a + b) / 2, yw + 1.25, String(Math.round(c.w)), { fs: 1.2, a: "middle" }); }\n  // slīpuma leņķis: loks no horizontāles līdz slīpajai malai pie tās apakšējā gala (abās pusēs, ja leņķi atšķiras)\n  const segs = [];\n  Q.forEach((p, i) => { const q = Q[(i + 1) % Q.length], dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy); if (L < 1) return;\n    let deg = Math.abs(Math.atan2(dy, dx) * 180 / Math.PI); if (deg > 90) deg = 180 - deg;\n    if (deg > 12 && deg < 78) { const lo = p[1] <= q[1] ? p : q, hi = lo === p ? q : p; segs.push({ lo, hi, deg: Math.round(deg) }); } });\n  const left = segs.filter(s => s.hi[0] > s.lo[0]).sort((m, n) => m.lo[0] - n.lo[0])[0], right = segs.filter(s => s.hi[0] < s.lo[0]).sort((m, n) => n.lo[0] - m.lo[0])[0];\n  const mark = (s, side) => {\n    if (!s) return;\n    const V = P(s.lo), Hh = P(s.hi), dx = Hh[0] - V[0], dy = Hh[1] - V[1], L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, r = 2.3, hx = side;\n    const onBottom = Math.abs(s.lo[1] - yMin) < 2;\n    if (!onBottom) el("line", { x1: V[0], y1: V[1], x2: V[0] + hx * (r + 0.7), y2: V[1], ...thin, "stroke-dasharray": "0.5 0.35" }, g);\n    el("path", { d: "M " + (V[0] + hx * r) + " " + V[1] + " A " + r + " " + r + " 0 0 " + (side > 0 ? 0 : 1) + " " + (V[0] + ux * r) + " " + (V[1] + uy * r), fill: "none", ...ink }, g);\n    const bx = hx + ux, by = uy, bl = Math.hypot(bx, by) || 1, tx = V[0] + bx / bl * (r + 1.3), ty = V[1] + by / bl * (r + 1.3);\n    T_(g, tx, ty + 0.45, s.deg + "°", { fs: 1.2, a: "middle" });\n  };\n  mark(left, 1);\n  if (right && (!left || right.deg !== left.deg)) mark(right, -1);\n}\nwindow.mmGwView = mmGwView;\nwindow.mmGwSize = mmGwSize;\n'
    AXH += 'window.mmOutDoor = mmOutDoor; window.mmDoorFace = mmDoorFace; window.mmWinSide = (v, w) => winSide(v, w); window.mmDoorCols = d => ({ leaf: (d && d.col) || colHex(WINC().out, C.ral), cas: (d && d.cascol) || colHex(WINC().cas, "#1f2326"), dc: (window.AR && window.AR.win && window.AR.win.casing) ?? 100 });   // [MM] redaktoram (durvju atlase fasādē, stila sīktēli un krāsa)\n'
    cad = cad.replace('function cadPlan(parent, v, opt = {}) {', AXH + 'function cadPlan(parent, v, opt = {}) {', 1)
    # [MM] faktiskais ārsienas biezums pēc telpu malām (ja tas nedaudz mazāks par slāņu summu T): logu rāmja līnijas neiziet telpā
    try:
        _rr = [q for rm_ in m.get('rooms', []) for q in rm_.get('r', [])]
        if _rr:
            _tg = min(min(q[0] for q in _rr), min(q[1] for q in _rr), m['W'] - max(q[0] + q[2] for q in _rr), m['D'] - max(q[1] + q[3] for q in _rr))
            if T - 40 < _tg < T - 1:
                cad = cad.replace('function cadPlan(parent, v, opt = {}) {', 'window.__TGEO = %s;\nfunction cadPlan(parent, v, opt = {}) {' % _tg, 1)
    except Exception:
        pass
    # [MM] stabu materiāls fasādēs: krāsa vai tekstūra (q.col / q.tex), citādi lamellu koks
    cad = cad.replace('postsU.forEach(([u, s]) => {', 'postsU.forEach(([u, s, pq]) => {', 1)
    cad = cad.replace('postsU.push([Math.min(map(a), map(a + s)), s]);', 'postsU.push([Math.min(map(a), map(a + s)), s, { __pc: pc }]);', 1)   # [MM] terases stūra statņi fasādē zina savu terasi
    # [MM] margas: kopīgie parametri (plāns, fasāde, griezums): redeles bal × balD, sprauga gap, lenteris railW × railH, apakšas atzīme z0
    RAIL_JS = r"""// [MM] margas: parametri un redeļu punkti
function mmRailBase(v, r) { return r.z0 != null ? +r.z0 : r.lv === "loft" ? (v.loftLevel || v.level || ((v.ceiling || 2200) + 164.5)) : 0; }
function mmRailBals(r) {
  const bal = +r.bal || 45, gap = r.gap != null ? +r.gap : 50, P = r.pts || [], out = [];
  P.forEach((a, j) => { const c = P[j + 1]; if (!c) return; const dx = c[0] - a[0], dy = c[1] - a[1], L = Math.hypot(dx, dy), n = Math.max(1, Math.round(L / (bal + gap))), ang = Math.atan2(dy, dx);
    for (let i = j ? 1 : 0; i <= n; i++) out.push([a[0] + dx * i / n, a[1] + dy * i / n, ang]); });
  return out;
}
function mmRailTop(v, r, x, y) { return Math.min(mmRailBase(v, r) + (r.h != null ? +r.h : 1000), ROOF.eave + Math.max(0, Math.min(y, v.D - y)) * tan - 5); }
"""
    cad = cad.replace('const ROOF = { ov: 600,', RAIL_JS + 'const ROOF = { ov: 600,', 1)
    ELEV_RAIL = r"""  (v.railings || []).forEach(r => {   // [MM] margas fasādē: ārpus mājas pēc noklusējuma vai r.fas = true
    const P0 = r.pts || []; if (P0.length < 2) return;
    const cx = P0.reduce((a, q) => a + q[0], 0) / P0.length, cy = P0.reduce((a, q) => a + q[1], 0) / P0.length, outside = cx < 0 || cx > v.W || cy < 0 || cy > v.D;
    if (!(r.fas != null ? r.fas : outside)) return;
    if (!({ south: cy >= v.D / 2, north: cy <= v.D / 2, east: cx >= v.W / 2, west: cx <= v.W / 2 })[side]) return;
    const bal = +r.bal || 45, bd = +r.balD || bal, rw = +r.railH || 40, z0 = mmRailBase(v, r), U = (x, y) => map(endV ? y : x), rg = el("g", { "data-rail": 1 }, g);
    P0.forEach((a, j) => { const c = P0[j + 1]; if (!c || r.rail === false) return; const L = Math.hypot(c[0] - a[0], c[1] - a[1]), st = Math.max(1, Math.ceil(L / 300));
      for (let q = 0; q < st; q++) { const x0 = a[0] + (c[0] - a[0]) * q / st, y0 = a[1] + (c[1] - a[1]) * q / st, x1 = a[0] + (c[0] - a[0]) * (q + 1) / st, y1 = a[1] + (c[1] - a[1]) * (q + 1) / st, tp = Math.min(mmRailTop(v, r, x0, y0), mmRailTop(v, r, x1, y1)); if (tp - z0 < 60) continue;
        const u0 = U(x0, y0), u1 = U(x1, y1); el("rect", { x: Math.min(u0, u1), y: -tp, width: Math.abs(u1 - u0) + 1, height: rw, fill: "#cfc8bc", stroke: C.ink, "stroke-width": 3 }, rg); } });
    mmRailBals(r).forEach(([x, y, ang]) => { const top = mmRailTop(v, r, x, y); if (top - z0 < 30) return; const th = endV ? ang - Math.PI / 2 : ang, w = bal * Math.abs(Math.cos(th)) + bd * Math.abs(Math.sin(th)), u = U(x, y);
      el("rect", { x: u - w / 2, y: -top, width: w, height: top - z0, fill: "#cfc8bc", stroke: C.ink, "stroke-width": 3 }, rg); });
  });
"""
    cad = cad.replace('postsU.forEach(([u, s, pq]) => {', ELEV_RAIL + 'postsU.forEach(([u, s, pq]) => {', 1)
    SEC_RAIL = r"""  (v.railings || []).forEach(r => {   // [MM] margas griezumā: pārgrieztie stabiņi melni, tālākie ar kontūru
    const P0 = r.pts || []; if (P0.length < 2) return;
    const bal = +r.bal || 45, bd = +r.balD || bal, rh = +r.railH || 40, z0 = mmRailBase(v, r), dist = (x, y) => (s.o === "v" ? x : y) - s.at, U = (x, y) => (s.o === "v" ? y : x), rg = el("g", { "data-rail": 1 }, g);
    if (r.rail !== false) P0.forEach((a, j) => { const c = P0[j + 1]; if (!c) return; const L = Math.hypot(c[0] - a[0], c[1] - a[1]), st = Math.max(1, Math.ceil(L / 300));
      for (let q = 0; q < st; q++) { const x0 = a[0] + (c[0] - a[0]) * q / st, y0 = a[1] + (c[1] - a[1]) * q / st, x1 = a[0] + (c[0] - a[0]) * (q + 1) / st, y1 = a[1] + (c[1] - a[1]) * (q + 1) / st;
        if (dist(x0, y0) * s.look < -1 && dist(x1, y1) * s.look < -1) continue; const tp = Math.min(mmRailTop(v, r, x0, y0), mmRailTop(v, r, x1, y1)); if (tp - z0 < 60) continue;
        const u0 = U(x0, y0), u1 = U(x1, y1); el("rect", { x: Math.min(u0, u1), y: -tp, width: Math.abs(u1 - u0) + 1, height: rh, fill: "#fff", stroke: C.ink, "stroke-width": 4 }, rg); } });
    mmRailBals(r).forEach(([x, y, ang]) => { const d = dist(x, y), top = mmRailTop(v, r, x, y); if (top - z0 < 30) return; const cutD = Math.abs(d) <= (s.o === "v" ? Math.abs(Math.cos(ang)) * bd + Math.abs(Math.sin(ang)) * bal : Math.abs(Math.sin(ang)) * bd + Math.abs(Math.cos(ang)) * bal) / 2 + 2;
      if (!cutD && d * s.look < 0) return; const th = s.o === "v" ? ang - Math.PI / 2 : ang, w = bal * Math.abs(Math.cos(th)) + bd * Math.abs(Math.sin(th)), u = U(x, y);
      el("rect", { x: u - w / 2, y: -top, width: w, height: top - z0, fill: cutD ? C.ink : "#fff", stroke: C.ink, "stroke-width": 4 }, rg); });
  });
"""
    ar = ar.replace('  // axes under the section\n  const ax = s.o === "v" ? v.axes.y : v.axes.x;', SEC_RAIL + '  // axes under the section\n  const ax = s.o === "v" ? v.axes.y : v.axes.x;', 1)
    # MM labojumi SBE plānam: īsākas asis (axOff), plāns bez izmēriem (noDims), telpa bez zīmes (void), mērogam pielāgotas ķēdes un burbuļi
    for a, b in [('const bub = (cx, cy, n) => { el("circle", { cx, cy, r: 300, fill: "#fff", stroke: C.ink, "stroke-width": 12 }, ag); T_(ag, cx, cy + 92, n, { a: "middle", fs: 260, fw: 500 }); };',
                  'const RG_ = arRowGeo(), BR_ = RG_.bubR, bub = (cx, cy, n) => { el("circle", { cx, cy, r: BR_, fill: "#fff", stroke: C.ink, "stroke-width": 12, "data-axbub": 1 }, ag); T_(ag, cx, cy + Math.round(92 * RG_.k), n, { a: "middle", fs: 260, fw: 500 }); };'),
                 ('el("line", { x1: x, y1: -3150, x2: x, y2: v.D + 3150, ...dash }, ag);\n      bub(x, -3450, n); bub(x, v.D + 3450, n);',
                  'const AX = axOffs(v, opt); const onW = true; if (onW) { el("line", { x1: x, y1: -AX.n, x2: x, y2: -30, ...dash }, ag); el("line", { x1: x, y1: v.D + 30, x2: x, y2: v.D + AX.s, ...dash }, ag); } else el("line", { x1: x, y1: -AX.n, x2: x, y2: v.D + AX.s, ...dash }, ag);\n      bub(x, -AX.n - BR_, n); bub(x, v.D + AX.s + BR_, n);'),
                 ('el("line", { x1: -3150, y1: y, x2: v.W + (longPlan ? 1600 : 3150), y2: y, ...dash }, ag);\n      bub(-3450, y, n); bub(v.W + (longPlan ? 1900 : 3450), y, n);',
                  'const AX = axOffs(v, opt); const onW = true, XE = v.W + (longPlan ? Math.max(1600, AX.e) : AX.e); if (onW) { el("line", { x1: -AX.w, y1: y, x2: -30, y2: y, ...dash }, ag); el("line", { x1: v.W + 30, y1: y, x2: XE, y2: y, ...dash }, ag); } else el("line", { x1: -AX.w, y1: y, x2: XE, y2: y, ...dash }, ag);\n      bub(-AX.w - BR_, y, n); bub(XE + BR_, y, n);'),
                 ('  const w = t.length * 98 + 90;\n  el("rect", { x: x - w / 2, y: y - 105, width: w, height: 210, rx: 40, fill: "none", stroke: C.ink, "stroke-width": 6 }, g);\n  T_(g, x, y + 52, t, { a: "middle", fs: 145, fw: 600 });',
                  '  const TK = Math.min(1, arDimK()), w = (t.length * 98 + 90) * TK, hh = Math.round(105 * TK);\n  el("rect", { x: x - w / 2, y: y - hh, width: w, height: 2 * hh, rx: Math.round(40 * TK), fill: "none", stroke: C.ink, "stroke-width": 6 }, g);\n  T_(g, x, y + Math.round(52 * TK), t, { a: "middle", fs: 145, fw: 600 });'),
                 ('      const n0 = tg.childNodes.length, off = 330;',
                  '      const n0 = tg.childNodes.length, TK_ = Math.min(1, arDimK()), off = Math.round(330 * Math.max(0.72, TK_)), tHH = Math.round(105 * TK_);'),
                 ('ld(cx, face - out * T / 2, cx, ty - out * 105);', 'ld(cx, face - out * T / 2, cx, ty - out * tHH);'),
                 ('ld(face - out * T / 2, cy, tx - out * 105, cy);', 'ld(face - out * T / 2, cy, tx - out * tHH, cy);'),
                 ('  if (opt.sections) sectionLines(g, v);',
                  '  if (opt.sections) { const AX_ = axOffs(v, opt), RG__ = arRowGeo(); sectionLines(g, v, Math.max(AX_.n, AX_.s, AX_.w, AX_.e) + RG__.bubR + Math.round(160 * RG__.rk)); }'),
                 ('  const L = (x1, y1, x2, y2, sw = 7) => el("line", { x1, y1, x2, y2, stroke: C.line, "stroke-width": sw, "stroke-linecap": "butt" }, g);\n  if (axis === "x") L(a0 - 120, at, a1 + 120, at); else L(at, a0 - 120, at, a1 + 120);\n  // architectural ticks: short witness line across the dim line + 45° slash\n  pts.forEach(p => {\n    if (axis === "x") { L(p, at - 130, p, at + 130, 6); L(p - 75, at + 75, p + 75, at - 75, 16); if (ext) L(p, at, p, at + ext, 5); }\n    else { L(at - 130, p, at + 130, p, 6); L(at - 75, p + 75, at + 75, p - 75, 16); if (ext) L(at, p, at + ext, p, 5); }\n  });',
                  '  const CK = arDimK(), ovh = Math.round(120 * CK), wt = Math.round(130 * CK), sl = Math.round(75 * CK);\n  const L = (x1, y1, x2, y2, sw = 7) => el("line", { x1, y1, x2, y2, stroke: C.line, "stroke-width": sw, "stroke-linecap": "butt" }, g);\n  if (axis === "x") L(a0 - ovh, at, a1 + ovh, at); else L(at, a0 - ovh, at, a1 + ovh);\n  // architectural ticks: short witness line across the dim line + 45° slash\n  pts.forEach(p => {\n    if (axis === "x") { L(p, at - wt, p, at + wt, 6); L(p - sl, at + sl, p + sl, at - sl, 16); if (ext) L(p, at, p, at + ext, 5); }\n    else { L(at - wt, p, at + wt, p, 6); L(at - sl, p + sl, at + sl, p - sl, 16); if (ext) L(at, p, at + ext, p, 5); }\n  });'),
                 ('    if (len < 200) { if (i === 0) mm = pts[0] - 260; else if (i === pts.length - 2) mm = pts[i + 1] + 260; else continue; }\n    const off = len < 700 && len >= 200 && i % 2 ? -230 : 0;\n    const txt = len.toLocaleString("lv-LV").replace(/\\s/g, " "), dfs = 190 * DIMK();\n    const t = axis === "x" ? T_(g, mm, at - 70 + off, txt, { a: "middle", fs: dfs }) : T_(g, at - 70 + off, mm, txt, { a: "middle", fs: dfs, tr: `rotate(-90 ${at - 70 + off} ${mm})` });',
                  '    if (len < 200 * CK) { if (i === 0) mm = pts[0] - Math.round(260 * CK); else if (i === pts.length - 2) mm = pts[i + 1] + Math.round(260 * CK); else continue; }\n    const off = len < 700 * CK && len >= 200 * CK && i % 2 ? -Math.round(220 * CK) : 0, toff = Math.round(70 * CK);\n    const txt = len.toLocaleString("lv-LV").replace(/\\s/g, " "), dfs = 190 * DIMK();\n    const t = axis === "x" ? T_(g, mm, at - toff + off, txt, { a: "middle", fs: dfs }) : T_(g, at - toff + off, mm, txt, { a: "middle", fs: dfs, tr: `rotate(-90 ${at - toff + off} ${mm})` });'),
                 ('lvlMark(g, ...(v.levelAt || [7750, 8250]), lv(0)', 'lvlMark(g, ...(v.levelAt || [7750, 8250]), lv(v.level || 0)'),
                 # loga puse pēc vietas pie ārsienas (x pie rietumu/austrumu malas), out tikai citur: kopēts out=-1 austrumu sienas logam apgrieza vēršanos uz āru
                 ('const winSide = (v, w) => (typeof w.side === "string" && w.side) || (w.o === "v" && w.out ?',
                  'const winSide = (v, w) => (typeof w.side === "string" && w.side) || (w.o === "v" && w.x < 600 ? "west" : w.o === "v" && w.x > v.W - 600 ? "east" : null) || (w.o === "v" && w.out ?'),
                 # ķēdes izmēra teksts: atslēga posmam (rediģējams redaktorā: klikšķis uz izmēra un ieraksti jaunu)
                 ('    if (inner) { t.setAttribute("stroke", "#fff");', '    t.setAttribute("data-seg", pts[i] + ":" + pts[i + 1]);\n    if (inner) { t.setAttribute("stroke", "#fff");'),
                 # atveru mēru ķēde: pārklājušos logu sākums tiek nogriezts līdz iepriekšējā loga beigām, lai katram logam paliek savs izmērs (nevis 1171 + 29)
                 ('const wins = (pred, a) => v.windows.filter(pred).flatMap(w => [a(w), a(w) + w.len]);',
                  'const wins = (pred, a) => { const iv = v.windows.filter(pred).map(w => [a(w), a(w) + w.len]).sort((p, q) => p[0] - q[0]), out = []; iv.forEach(q => { const l = out[out.length - 1]; if (l && q[0] < l[1]) { if (q[1] > l[1]) out.push([l[1], q[1]]); } else out.push(q.slice()); }); return out.flat(); };'),
                 # plāna augstuma atzīmes (terase, lievenis, ±0,000): atlasāmas un dzēšamas (projekts.lvlHide "p:x,y")
                 ('  const fs = o.fs || 160, w = txt.length * fs * .58 + 120, h = fs + 90;\n  el("rect"',
                  '  const pk = "p:" + Math.round(x) + "," + Math.round(y); if (((window.AR && AR.projekts && AR.projekts.lvlHide) || []).includes(pk)) return; const pp = ((window.AR && AR.projekts && AR.projekts.lvlPos) || {})[pk]; g = el("g", Object.assign({ "data-pmk": pk }, pp ? { transform: "translate(" + pp[0] + " " + pp[1] + ")" } : {}), g);   // [MM] projekts.lvlPos[pk] = [dx, dy]: atzīme pārvietota\n  const fs = o.fs || 160, w = txt.length * fs * .58 + 120, h = fs + 90;\n  el("rect"'),
                 ('  const dg = el("g", {}, g);', '  const dg = el("g", opt.noDims ? { display: "none" } : {}, g);'),
                 ('    stamp(g, cx, cy, FULL[rm.n] || rm.n, i + 1,', '    if (!rm.void) stamp(g, cx, cy, FULL[rm.n] || rm.n, i + 1,'),
                 ('  v.rooms.forEach((rm, i) => {\n    const big = rm.r.reduce((a, b) => (b[2] * b[3] > a[2] * a[3] ? b : a));', '  if (v.level) v.rooms.filter(rm => !rm.void).forEach(rm => {   // [MM] mansarda telpas kontūra melna līnija: redzams, kur panelis beidzas\n    const xs = [...new Set(rm.r.flatMap(q => [q[0], q[0] + q[2]]))].sort((a, b) => a - b), ys = [...new Set(rm.r.flatMap(q => [q[1], q[1] + q[3]]))].sort((a, b) => a - b);\n    const ins = (i, j) => i >= 0 && j >= 0 && i < xs.length - 1 && j < ys.length - 1 && rm.r.some(q => xs[i] >= q[0] - .5 && xs[i + 1] <= q[0] + q[2] + .5 && ys[j] >= q[1] - .5 && ys[j + 1] <= q[1] + q[3] + .5);\n    const seg = (x1, y1, x2, y2) => el("line", { x1, y1, x2, y2, stroke: C.ink, "stroke-width": 12, "stroke-linecap": "square" }, g);\n    for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < ys.length - 1; j++) { if (!ins(i, j)) continue;\n      if (!ins(i, j - 1)) seg(xs[i], ys[j], xs[i + 1], ys[j]);\n      if (!ins(i, j + 1)) seg(xs[i], ys[j + 1], xs[i + 1], ys[j + 1]);\n      if (!ins(i - 1, j)) seg(xs[i], ys[j], xs[i], ys[j + 1]);\n      if (!ins(i + 1, j)) seg(xs[i + 1], ys[j], xs[i + 1], ys[j + 1]); } });\n  (v.railings || []).filter(r => (r.lv || "main") === (v.level ? "loft" : "main")).forEach(r => {   // [MM] margas plānā: redeles bal × balD, sprauga, lenteris railW\n    const bal = +r.bal || 45, bd = +r.balD || bal, P = r.pts || [];\n    if (r.rail !== false) el("polyline", { points: P.map(q => q.join(",")).join(" "), fill: "none", stroke: C.ink, "stroke-opacity": .35, "stroke-width": +r.railW || 60, "stroke-linejoin": "round", "data-rail": 1 }, g);\n    mmRailBals(r).forEach(([x, y, ang]) => el("rect", { x: x - bal / 2, y: y - bd / 2, width: bal, height: bd, fill: "#fff", stroke: C.ink, "stroke-width": 4, transform: `rotate(${ang * 180 / Math.PI} ${x} ${y})` }, g));\n  });\n  v.rooms.forEach((rm, i) => {\n    const big = rm.r.reduce((a, b) => (b[2] * b[3] > a[2] * a[3] ? b : a));'),
                 # stabveida pamati: metāla cokols RAL 9005 no grīdas apakšas līdz 40 mm virs zemes, ēnas sprauga zem tā
                 ('  } else el("rect", { x: 0, y: 0, width: span, height: ROOF.plinth, fill: "#9b9c98", stroke: C.ink, "stroke-width": 14 }, g);',
                  '  } else if ((window.AR && AR.projekts && AR.projekts.pamati) === "platne") el("rect", { x: 0, y: 0, width: span, height: ROOF.plinth, fill: (AR.projekts.cokols_plate_hex || "#9b9c98"), stroke: C.ink, "stroke-width": 14 }, g);\n  else (mmCok(v, side, map, span) || [[0, span]]).forEach(([c0, c1]) => { el("rect", { x: c0, y: 0, width: c1 - c0, height: ROOF.plinth, fill: "rgba(0,0,0,.25)" }, g); el("rect", { x: c0 - 20, y: 0, width: c1 - c0 + 40, height: ROOF.plinth - 40, fill: (AR.projekts.cokols_hex || "#1d1d1d"), stroke: C.ink, "stroke-width": 10 }, g); el("line", { x1: c0 - 20, y1: 22, x2: c1 + 20, y2: 22, stroke: "rgba(255,255,255,.18)", "stroke-width": 8 }, g); });   // [MM] cokols pa cokola kontūras posmiem (projekts.cokols_k), bez kontūras = visa fasāde'),
                 # stūru dēļi (sarkanais tonis): balti, 90 mm, no grīdas apakšas līdz dzegai
                 ('    el("rect", { x: u0, y: -eEdge, width: u1 - u0, height: eEdge + ROOF.plinth, fill: `rgba(0,0,0,',
                  '    const zR_ = LP ? Math.min(...LP.wall.filter(q => q[0] >= u0 + 150 && q[0] <= u1 - 150).map(q => q[1]), 1e6) : 1e6, zS_ = zR_ < 1e6 ? zR_ + LP.th - 100 : eEdge;\n    el("rect", { x: u0, y: -zS_, width: u1 - u0, height: zS_ + ROOF.plinth, fill: `rgba(0,0,0,'),
                 # L jumts: siena iet līdz jumta skārda malai (agrāk starp sienu un jumtu palika balta josla), stūrī jumta siluets sākas no sienas
                 ('...LP.wall.slice().reverse().map(q => P(q[0], q[1]))] : MN && MN.par', '...LP.wall.slice().reverse().map(q => P(q[0], q[1] + LP.th - (FAS ? vt - 10 : 20)))] : MN && MN.par'),
                 # jumts ar ielejām: profils tieši no plaknēm, ar pārkarēm ārpus sienām (režģis 200 mm bija neprecīzs un pārkari nerādīja)
                 ("  const RL = window.AR && AR.projekts && AR.projekts.roofL, G = RL && RL.grid; if (!G) return null;\n",
                  "  const RL = window.AR && AR.projekts && AR.projekts.roofL, G = RL && RL.grid; if (!G) return null;\n"
                  "  { const pf = (RL.prof || {})[side], sp_ = side === 'north' || side === 'south' ? v.W : v.D; if (pf) { const th = ROOF.th / Math.cos(ROOF.pitch * Math.PI / 180), wall = pf.edge.filter(q => q[0] >= -.5 && q[0] <= sp_ + .5);\n"
                  "    return { wall, edge: pf.edge, top: pf.top.map(q => [q[0], q[1] + th]), eE: Math.min(...wall.map(q => q[1])), maxTop: Math.max(...pf.top.map(q => q[1])) + th, th }; } }\n"),
                 ('    el("polyline", { points: LP.wall.map(q => P(q[0], q[1] + LP.th)).join(" "), fill: "none", stroke: C.ink, "stroke-width": 12 }, g);',
                  '    el("polygon", { points: [...LP.edge.map(q => P(q[0], q[1] + LP.th)), ...LP.edge.slice().reverse().map(q => P(q[0], q[1] + LP.th - vt))].join(" "), fill: FAS ? "#F2F0EA" : "#4a5055", stroke: C.ink, "stroke-width": 12 }, g);'),
                 ('const pts = [...LP.top.map(q => P(q[0], q[1])), ...LP.wall.slice().reverse()', 'const pts = [...LP.top.map(q => P(q[0], q[1])), ...LP.edge.slice().reverse()'),
                 ('  el("polygon", { points: wallPoly.join(" "), fill: "none", stroke: C.ink, "stroke-width": 14 }, g);',
                  '  el("polygon", { points: wallPoly.join(" "), fill: "none", stroke: C.ink, "stroke-width": 14 }, g);\n  { const CB = (window.AR && AR.projekts && AR.projekts.sturi) || 0, zt = u => (MN && MN.role === "prof" ? MN.zw(u) + MN.th - (FAS ? vt - 10 : 20) : gable ? roofTopW + (ridgeTop - roofTopW) * Math.min(u, span - u) / (span / 2) : (FAS ? eEdge : eEdge + thV - 20)); if (CB) [0, span - CB].forEach(u => { el("polygon", { points: [P(u, -fT), P(u + CB, -fT), P(u + CB, zt(u + CB)), P(u, zt(u))].join(" "), fill: (AR.projekts.sturi_hex || "#F2F0EA"), stroke: C.ink, "stroke-width": 6 }, g); const lx = u + (u ? 12 : CB - 12); el("line", { x1: lx, y1: -zt(lx) + 10, x2: lx, y2: fT - 10, stroke: "rgba(0,0,0,.18)", "stroke-width": 6 }, g); }); }   // [MM] gala fasādē stūra dēļi līdz vējmalai (pa jumta slīpumu)'),
                 ('  // [TRE] fasādes dekoratīvie elementi (v.decor)', '  mmFW(true);   // [MM] ārsiena trimmo terasi: zīmējas virs terases faces\n  // [TRE] fasādes dekoratīvie elementi (v.decor)'),
                 ('  // recessed parts of the facade: v.recess[side] = [[u0, u1, depth mm]]; default: porch between the wings on the south',
                  '  // brīvās sienas (redaktora gala pagarinājums): redzamas arī fasādēs ar kontūru kā plānā; pakaļējās (aiz mājas) neredz\n  // [MM] trimmēšana: ārsiena pēc noklusējuma trimmo terasi (zīmējas virs terases līdz terases apakšai), f[6] === "x" = terase trimmo sienu\n  const mmFW = late => (v.freeWalls || []).filter(f => f[5] !== "i" && ((f[6] !== "x") === late)).concat(late ? [] : padRects(v)).forEach(f => {   // [MM] sienas posma sabiezinājums (wallPad) fasādēs kā izvilkta siena\n    const xs = [f[0], f[0] + f[2]], ys = [f[1], f[1] + f[3]], U = endV ? ys.map(map) : xs.map(map), u0 = Math.min(...U), u1 = Math.max(...U);\n    const front = side === "south" ? ys[1] > v.D / 2 : side === "north" ? ys[0] < v.D / 2 : side === "east" ? xs[1] > v.W / 2 : xs[0] < v.W / 2;\n    (front ? [[u0, u1]] : [[u0, Math.min(u1, 0)], [Math.max(u0, span), u1]]).forEach(([a0, a1]) => {   // aiz mājas paslēptā daļa nezīmējas\n      if (a1 - a0 < 20) return;\n      const ft = el("g", { "data-fw": 1, "data-u0": a0, "data-u1": a1, "data-side": side }, g), RLf = (typeof LAYERS === "function" && LAYERS("J1") && LAYERS("J1").layers) || [], kif = RLf.findIndex(l => l[2] === "i"), tPf = ((kif >= 0 ? RLf.slice(0, kif + 1).reduce((s_, l) => s_ + l[1], 0) : ROOF.th) + 20) / Math.cos(ROOF.pitch * Math.PI / 180), zf = u => Math.max(fT + 100, (gable ? eEdge + (Math.min(u, span - u) + (u < span / 2 ? OVL : OVR)) * tan : eEdge) + thV - tPf + 12), zA = zf(a0), zB = zf(a1), zt = Math.max(zA, zB), cid = "fw-" + Math.random().toString(36).slice(2, 7), fB = late ? mmTerBot(v, f, fT) : fT, fp = [[a0, fB], [a0, -zA], [a1, -zB], [a1, fB]].map(q => q.join(",")).join(" ");   // [MM] izvilktās sienas augša tiek apgriezta pa jumta pārkares apakšējo plakni\n      el("polygon", { points: fp }, el("clipPath", { id: cid }, ft));\n      const twf = ((((window.AR || {}).projekts || {}).fasade_wall || {})[side] || []).filter(q_ => q_.u0 <= a0 + 2 && q_.u1 >= a1 - 2).sort((x_, y_) => (x_.u1 - x_.u0) - (y_.u1 - y_.u0))[0], cgf = el("g", Object.assign({ "clip-path": `url(#${cid})` }, twf && twf.hex ? { filter: `url(#${mmTint(g, twf.hex)})` } : {}), ft);   // [MM] izvilktās sienas plaknes tonis (fasade_wall)\n      boards(cgf, a0, a1, -zt, fB);\n      el("polygon", { points: fp, fill: "none", stroke: C.ink, "stroke-width": 10, "data-keep": 1 }, ft);\n      if (!late || fB <= fT + 1) el("rect", { x: a0 - 20, y: fT, width: a1 - a0 + 40, height: ROOF.plinth - 40 - fT, fill: "#3a3f43", stroke: C.ink, "stroke-width": 10 }, ft);\n    });\n  });\n  mmFW(false);\n' + '  // recessed parts of the facade: v.recess[side] = [[u0, u1, depth mm]]; default: porch between the wings on the south'),
                 # brīvo (izvilkto) ārsienu kontūra plānā: garās malas un brīvais gals ar ārsienas līniju, savienojums ar māju bez līnijas
                 ('    }); }\n}\n// wall sample for the legend, drawn in model mm (scale it outside)',
                  '    }); }\n  (v.freeWalls || []).filter(f => f[5] !== "i").forEach(f => {   // [MM] izvilktās ārsienas kontūra (starpsienas pagarinājumam f[5] = "i" nav)\n    const [x, y, w, h, o] = f, X = o === "h", e0 = X ? x : y, e1 = X ? x + w : y + h, c0 = X ? y : x, c1 = X ? y + h : x + w, sp = X ? [y, y + h] : [x, x + w];\n    const touch = e => poly.some((a, i) => { const b = poly[(i + 1) % poly.length]; return X ? (a[0] === b[0] && Math.abs(a[0] - e) < 3 && Math.min(a[1], b[1]) <= y + 5 && Math.max(a[1], b[1]) >= y + h - 5) : (a[1] === b[1] && Math.abs(a[1] - e) < 3 && Math.min(a[0], b[0]) <= x + 5 && Math.max(a[0], b[0]) >= x + w - 5); });\n    const P = (u, k) => X ? [u, k] : [k, u], free = [e0, e1].filter(e => !touch(e)), st = { fill: "none", stroke: C.ink, "stroke-width": 16 * WL("outer") };\n    el("polyline", { points: [P(e0, c0), P(e1, c0)].map(q => q.join(",")).join(" "), ...st }, g); el("polyline", { points: [P(e0, c1), P(e1, c1)].map(q => q.join(",")).join(" "), ...st }, g);\n    free.forEach(e => el("polyline", { points: [P(e, c0), P(e, c1)].map(q => q.join(",")).join(" "), ...st }, g));\n  });\n}\n// wall sample for the legend, drawn in model mm (scale it outside)'),
                 # zonu (telpu) uzraksti: viens fonts un viens teksta izmērs visām telpām, mērogs iestatījumos (projekts.zonu_mers)
                 ('(v.stampScale && v.stampScale[i]) || (rm.small ? .78 : 1));',
                  '(window.AR && AR.projekts && +AR.projekts.zonu_mers) || .7);'),
                 # stabveida pamatu cokols RAL 9005
                 ('    el("rect", { x: -20, y: fT, width: span + 40, height: ROOF.plinth - 40 - fT, fill: "#3a3f43", stroke: C.ink, "stroke-width": 10 }, g);',
                  '    (mmCok(v, side, map, span) || [[0, span]]).forEach(([c0, c1]) => el("rect", { x: c0 - 20, y: fT, width: c1 - c0 + 40, height: ROOF.plinth - 40 - fT, fill: (AR.projekts.cokols_hex || "#1d1d1d"), stroke: C.ink, "stroke-width": 10 }, g));'),
                 # logu (palodzes, augšas) augstuma atzīmes visās fasādēs; gala fasādēm arī ±0,000
                 ('    lvl(-ROOF.plinth, lv(-ROOF.plinth));\n  }',
                  '    lvl(-ROOF.plinth, lv(-ROOF.plinth));\n  }\n  { const top = MN && MN.role === "prof" ? MN.lo : gable ? ROOF.eave : eEdge, zs = [];\n    (v.windows || []).filter(w => w.side === side).forEach(w => { if (w.sill > 0) zs.push(w.sill); zs.push(w.head); });\n    (v.doors || []).filter(d => mmOutDoor(v, d) && winSide(v, d) === side).forEach(d => zs.push(d.h || 2100));\n    if (!opt.levels) lvl(0, lv(0));\n    if (MN && MN.role === "prof" && !opt.levels) { lvl(Math.round(MN.hi), lv(Math.round(MN.hi))); lvl(Math.round(MN.lo), lv(Math.round(MN.lo))); }\n    let last = 0; [...new Set(zs)].sort((a, b) => a - b).forEach(z => { if (z - last >= 300 && top - z >= 300) { lvl(z, lv(z)); last = z; } }); }'),
                 # zemes līnija: īsāka garām mājām (opt.ground), lai garā fasāde neuzbrauc gala fasādes atzīmēm
                 ('for (let x = -1400; x < span + 1400 - 260; x += 200)', 'const GX = opt.ground || 1600; for (let x = -(GX - 200) - (opt.gl || 0); x < span + GX - 200 - 260 + (opt.gr || 0); x += 200)'),
                 ('el("line", { x1: -1600, y1: ROOF.plinth, x2: span + 1600, y2: ROOF.plinth,', 'el("line", { x1: -(opt.ground || 1600) - (opt.gl || 0), y1: ROOF.plinth, x2: span + (opt.ground || 1600) + (opt.gr || 0), y2: ROOF.plinth,'),
                 # klienta lapā grīdas apakšas atzīmi nerāda (uzbrauc ±0,000)
                 ('    if (fT) lvl(-fT, lv(-fT), 1);\n', ''),
                 # bez jumta pārkares nav ēnas zem dzegas
                 ('  if (LP || (MN && (MN.role === "prof" || MN.par))) { /* slīpa jumta mala, ēna nav vajadzīga */ } else if (!gable) el("rect", { x: 0, y: -eEdge, width: span, height: 420, fill: "url(#eaveShadow)" }, g);\n  else el(',
                  '  if (LP || (MN && (MN.role === "prof" || MN.par))) { /* slīpa jumta mala, ēna nav vajadzīga */ } else if (ROOF.ov > 0 && !gable) el("rect", { x: 0, y: -eEdge, width: span, height: 420, fill: "url(#eaveShadow)" }, g);\n  else if (ROOF.ov > 0) el('),
                 # notekcaurule garajā fasādē: taisns gals 300 mm virs zemes (izplūde pret skatītāju), bez līkuma
                 ('      el("rect", { x: u - 40, y: -(eEdge + thV - 240), width: 80, height: eEdge + thV - 240 + 150, fill: GUT, stroke: C.ink, "stroke-width": 9 }, g);\n      el("path", { d: `M ${u - 50} ${150} q 0 110 110 110 h 60 v -100 h -70 z`, fill: GUT, stroke: C.ink, "stroke-width": 10 }, g);',
                  '      el("rect", { x: u - 50, y: -(eEdge + thV - 240), width: 100, height: eEdge + thV - 240 + ROOF.plinth - 50, fill: GUT, stroke: C.ink, "stroke-width": 9 }, g);\n      el("line", { x1: u - 22, y1: -(eEdge + thV - 260), x2: u - 22, y2: ROOF.plinth - 70, stroke: "rgba(255,255,255,.22)", "stroke-width": 8 }, g);'),
                 # notekcaurule gala fasādē: Ø100 caurule ar kontūru, taisns gals 300 mm virs zemes
                 ('      const d = `M ${uc} ${-(zt - 40)} L ${uc} ${-(zt - 260)} L ${uw} ${-(zt - 700)} L ${uw} ${150}`;\n      el("path", { d, fill: "none", stroke: C.ink, "stroke-width": 98, "stroke-linejoin": "round" }, g);\n      el("path", { d, fill: "none", stroke: GUT, "stroke-width": 80, "stroke-linejoin": "round" }, g);',
                  '      const zEnd = 50 - ROOF.plinth, d = `M ${uc} ${-(zt - 40)} L ${uc} ${-zEnd}`;\n      el("path", { d, fill: "none", stroke: C.ink, "stroke-width": 118, "data-keep": 1 }, g);\n      el("path", { d, fill: "none", stroke: GUT, "stroke-width": 100, "data-keep": 1 }, g);\n      el("line", { x1: uc - sd * 22, y1: -(zt - 80), x2: uc - sd * 22, y2: -zEnd - 20, stroke: "rgba(255,255,255,.22)", "stroke-width": 8 }, g);\n      for (let z = 600; z < zt - 600; z += 1100) el("rect", { x: uc - 65, y: -z - 25, width: 130, height: 50, fill: "#24282b", stroke: "#000", "stroke-width": 5 }, g);')]:
        assert a in cad, 'SBE cad.js: nav atrasts ' + a[:40]
        cad = cad.replace(a, b, 1)
    old = 'const sheetsOut = ARC ? arSheets(pv)'
    assert old in cad, 'SBE cad.js: nav atrasta drukas rinda'
    cad = cad.replace(old, 'const sheetsOut = window.MODEL_SHEET ? mmSheets(pv) : ARC ? arSheets(pv)', 1)
    sc = 'T_(g, -ROOF.ov + ttl.length * 262 + 350, 2450, "M 1:100"'
    assert sc in cad, 'SBE cad.js: nav atrasts fasādes mērogs'
    cad = cad.replace(sc, 'if (!opt.noScale && !window.MM_SCALE_CUSTOM) ' + sc.replace('"M 1:100"', '"M 1:" + (window.MM_SCALE || 100)'), 1)
    cad = cad.replace('T_(svg, 26 + hd.length * 2.75 + 6, 197, "M 1:100"', 'if (!window.MM_SCALE_CUSTOM) T_(svg, 26 + hd.length * 2.75 + 6, 197, "M 1:" + (window.MODEL_SHEET ? (window.MM_SCALE || 100) : (window.AR_PD || 100))', 1)
    for a, b in [
        # [MM] daudzdaļu logs: imposts bez savas kontūras (tikai rāmja tonis), neveramajai daļai tāda pati rūts mala kā veramajai, lai stikli un sadalījums izskatās vienādi
        ('      const p = PN[k], sash = p.turn || p.tilt || p.slide, i = sash ? sw : 25;\n      if (k) R(gx - fw, gx, b0, b1, { fill: fc, ...thin });   // mullion\n      if (sash) R(gx, gx + pw, b0, b1, { fill: fc, ...ln });',
         '      const p = PN[k], sash = p.turn || p.tilt || p.slide, i = sash || panes > 1 ? sw : 25;\n      if (k) R(gx - fw, gx, b0, b1, { fill: fc });   // imposts\n      if (sash) R(gx, gx + pw, b0, b1, { fill: fc, ...ln }); else if (panes > 1) R(gx, gx + pw, b0, b1, { fill: fc, ...thin });'),
        # [MM] loga aplodas arī apakšā (w.casingAll); palodze tad zem aplodas
        ('    if (cas) {\n      R(u0 - cas, u1 + cas, z0, z1 + cas, { fill: cc, ...ln });\n      R(u0 - cas + 18, u1 + cas - 18, z0, z1 + cas - 18, { fill: "none", ...thin });',
         '    const CB = window.MM_CASB && cas ? cas : 0, NS = !!window.MM_NOSILL, CSS_ = window.MM_CASS || "", SPR_ = +window.MM_SPR || 0, SPV_ = +window.MM_SPRV || 0; window.MM_CASB = false; window.MM_NOSILL = false; window.MM_CASS = ""; window.MM_SPR = 0; window.MM_SPRV = 0;   // [MM] NS: terase logam līdz apakšai: palodzes un ēnas nav\n    if (cas) {\n      R(u0 - cas, u1 + cas, z0 - CB, z1 + cas, { fill: cc, ...ln });   // [MM] bez liekās iekšējās līnijas'),
        # [MM] palodze visiem logiem vienāda: ar aplodām 10 mm aiz ailas (ieiet aplodā), bez aplodām 100 mm aiz rāmja; arī logiem līdz grīdai
        ('    if (z0 > 0) {\n      // sill: plate wider than the casing', '    if (true) {\n      z0 -= CB;\n      // sill: plate wider than the casing'),
        ('      const s0 = u0 - (cas || 0) - 45, s1 = u1 + (cas || 0) + 45;', '      const SO = cas ? 10 : 100, s0 = u0 - SO, s1 = u1 + SO;'),
        # [MM] durvīm plānā 35 mm kārba ailas iekšpusē abos sānos (balta), bez atsevišķas ailas gala līnijas (tā izlīda pāri kārbai); vērtne un loks no kārbas
        ('  v.doors.forEach(d => {\n    const { x, y, w, th, o, hinge, side } = d, lt = 40;', '  v.doors.forEach(d => {\n    const { th, o, hinge, side } = d, KB = 35, x = o === "h" ? d.x + KB : d.x, y = o === "h" ? d.y : d.y + KB, w = d.w - 2 * KB, lt = 40, frm = (a, b, c, e) => el("rect", { x: a, y: b, width: c, height: e, fill: "#fff", stroke: C.line, "stroke-width": 6 }, g);'),
        ('      gap(x, y - 14, w, th + 28); jamb(x, y, x, y + th); jamb(x + w, y, x + w, y + th);\n      const py', '      gap(x - KB, y - 14, w + 2 * KB, th + 28); frm(x - KB, y, KB, th); frm(x + w, y, KB, th);\n      const py'),
        ('      gap(x - 14, y, th + 28, w); jamb(x, y, x + th, y); jamb(x, y + w, x + th, y + w);\n      const px', '      gap(x - 14, y - KB, th + 28, w + 2 * KB); frm(x, y - KB, th, KB); frm(x, y + w, th, KB);\n      const px'),
        # [MM] ārdurvis (entry) mēru ķēdē visās četrās pusēs (nevis tikai dienvidos): attālums no ārsienas līdz durvīm
        ('  const S = opt.axes ? 1 : 0, E = opt.tags ? 300 : 0;',
         '  const ent = sd => v.entryInChain !== false ? v.doors.filter(d => d.entry && (d.o === "h" ? (d.y < v.D / 2 ? "north" : "south") : (d.x < v.W / 2 ? "west" : "east")) === sd).flatMap(d => d.o === "h" ? [d.x, d.x + d.w] : [d.y, d.y + d.w]) : [];\n  const S = opt.axes ? 1 : 0, E = opt.tags ? 300 : 0;'),
        ('winSide(v, w) === "north", w => w.x)], [0, v.W, ...at(1, 0)]', 'winSide(v, w) === "north", w => w.x), ...ent("north")], [0, v.W, ...at(1, 0)]'),
        ('winSide(v, w) === "west", w => w.y)], [0, v.D, ...at(0, 0)]', 'winSide(v, w) === "west", w => w.y), ...ent("west")], [0, v.D, ...at(0, 0)]'),
        ('winSide(v, w) === "east", w => w.y)], [0, v.D, ...at(0, v.W)]', 'winSide(v, w) === "east", w => w.y), ...ent("east")], [0, v.D, ...at(0, v.W)]'),
        ('  const entryX = v.entryInChain ? v.doors.filter(d => d.entry).flatMap(d => [d.x, d.x + d.w]) : [];', '  const entryX = ent("south");'),
        # [MM] lietotāja pievienotie mēri plānā: [ass, novietojums, no, līdz]
        ('  (v.innerDims || []).forEach(([axis, at], k) => chainCad(dg, cross(axis, at), axis, at, 0, true, k > 0));', '  (v.gabMeri ? [] : v.innerDims || []).forEach(([axis, at], k) => chainCad(dg, cross(axis, at), axis, at, 0, true, k > 0));\n  (v.gabMeri ? [] : v.userDims || []).forEach(([axis, at, a, b]) => chainCad(dg, [a, b], axis, at, 0, true));\n'
         '  (v.gabMeri ? [] : v.slantDims || []).forEach(([x1, y1, x2, y2]) => {   // [MM] slīps mērs starp diviem punktiem (teksts gar līniju, vienmēr lasāms)\n'
         '    if (x2 < x1 || (x2 === x1 && y2 < y1)) [x1, y1, x2, y2] = [x2, y2, x1, y1];\n'
         '    chainCad(el("g", { transform: `translate(${x1} ${y1}) rotate(${Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI})` }, dg), [0, Math.hypot(x2 - x1, y2 - y1)], "x", 0, 0, true);\n'
         '  });\n'
         '  if (!v.gabMeri && !(window.AR && AR.projekts && AR.projekts.terDims === false)) (v.terraces || []).filter(t => !t.hidePlan).forEach(t => {   // [MM] terases dziļums automātiski: mērs no mājas malas līdz terases ārmalai, blakus terasei\n'
         '    if (!t.poly || t.poly.length < 3) return; const xs = t.poly.map(q => q[0]), ys = t.poly.map(q => q[1]), b = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], o = 450;\n'
         '    if (b[1] >= v.D - 5) chainCad(dg, [b[1], b[3]], "y", b[0] - o, 0, true); else if (b[3] <= 5) chainCad(dg, [b[1], b[3]], "y", b[0] - o, 0, true);\n'
         '    else if (b[0] >= v.W - 5) chainCad(dg, [b[0], b[2]], "x", b[1] - o, 0, true); else if (b[2] <= 5) chainCad(dg, [b[0], b[2]], "x", b[1] - o, 0, true);\n'
         '  });'),
        # [MM] mansarda logiem arī aplodu varianti (gw.casing, gw.casingAll)
        ('      win(b0, b1, gw.z0, gw.z1, PANES(gw.kind || "hopper", true, false), (window.AR && window.AR.win && window.AR.win.casing) ?? 0);', '      window.MM_CASB = !!gw.casingAll; win(b0, b1, gw.z0, gw.z1, PANES(gw.kind || "hopper", true, false), gw.casing ?? (window.AR && window.AR.win && window.AR.win.casing) ?? 0);'),
        ('k = 1 / Math.cos(ROOF.pitch * Math.PI / 180), cas = (window.AR && window.AR.win && window.AR.win.casing) ?? 0;', 'k = 1 / Math.cos(ROOF.pitch * Math.PI / 180), cas = gw.casing ?? (window.AR && window.AR.win && window.AR.win.casing) ?? 0, CBg = gw.casingAll && cas ? cas : 0;'),
        ('    if (cas) el("polygon", { points: shape(0, cas), fill: (typeof colHex === "function" ? colHex(WINC().cas, "#24282b") : "#24282b"), stroke: "#111", "stroke-width": 8 }, gg);', '    if (cas) el("polygon", { points: pts(poly(a0 - cas, a1 + cas, z0 - CBg, -cas * k)), fill: (typeof colHex === "function" ? colHex(WINC().cas, "#24282b") : "#24282b"), stroke: "#111", "stroke-width": 8 }, gg);   // [MM] aploda vienā gabalā (ar apakšējo daļu, ja casingAll), bez šķērslīnijas'),
        ('    el("rect", { x: a0 - 40 - cas, y: -z0, width: a1 - a0 + 80 + 2 * cas, height: 45, fill: "#2b2f32" }, gg);', '    { const SO = cas ? 10 : 100, s0 = a0 - SO, s1 = a1 + SO, zs = z0, shB = CBg ? Math.max(20, Math.min(70, CBg - 45)) : 70, sc = colHex((window.AR && AR.win && AR.win.sillColor) || WINC().cas, "#24282b");   // [MM] palodze tieši zem loga rāmja (z0), iekšā aplodā\n      el("polygon", { points: [P(s0, zs - 40), P(s1, zs - 40), P(s1 - 30, zs - 40 - shB), P(s0 + 30, zs - 40 - shB)].join(" "), fill: "rgba(0,0,0,.35)" }, gg);\n      el("rect", { x: s0, y: -(zs + 10), width: s1 - s0, height: 50, fill: sc, stroke: "#111", "stroke-width": 7 }, gg);\n      el("line", { x1: s0, y1: -(zs - 22), x2: s1, y2: -(zs - 22), stroke: "#111", "stroke-width": 4 }, gg); }'),
        ('    win(u0, u1, w.sill ?? 0, w.head ?? 2100, panesOut(v, w),', '    window.MM_CASB = !!w.casingAll; win(u0, u1, w.sill ?? 0, w.head ?? 2100, panesOut(v, w),'),
        # [MM] ārdurvīm smalka melna kontūra ap stikla joslu un rokturi
        ('width: 40, height: 1100, fill: "#b9bcbe" }, g);', 'width: 40, height: 1100, fill: "#b9bcbe", stroke: "#111", "stroke-width": 4 }, g);'),
        ('width: 160, height: 1800, fill: "url(#glass)" }, g);', 'width: 160, height: 1800, fill: "url(#glass)", stroke: "#111", "stroke-width": 5 }, g);'),
        # [MM] notekas katrā garajā pusē var noņemt (projekts.notekas = {north: false})
        ('  const GUT = "#2f3438";\n  if (LP || (MN && MN.role !== "low")) { /* tekne zemajā pusē; augstajā pusē tās nav, profilā zīmēta kopā ar jumtu */ } else if (!gable) {', '  const GUT = "#2f3438", NOT = s => !(window.AR && AR.projekts && AR.projekts.notekas && AR.projekts.notekas[s] === false);\n  const PIPE = u => side === "north" ? (u < span / 2 ? "ne" : "nw") : side === "south" ? (u < span / 2 ? "sw" : "se") : side === "east" ? (u < span / 2 ? "se" : "ne") : (u < span / 2 ? "nw" : "sw");\n  if (LP || (MN && MN.role !== "low")) { /* tekne zemajā pusē; augstajā pusē tās nav, profilā zīmēta kopā ar jumtu */ } else if (!gable && NOT(side)) {'),
        ('  } else {\n    [-1, 1].forEach(sd => {\n      // half-round gutter', '  } else if (gable) {\n    [-1, 1].forEach(sd => {\n      if (!NOT(side === "west" ? (sd < 0 ? "north" : "south") : (sd < 0 ? "south" : "north"))) return;\n      // half-round gutter'),
        # [MM] katru noteku un katru notekcauruli var noņemt atsevišķi (projekts.notekas: north/south = noteka, nw/ne/sw/se = caurule stūrī)
        ('else if (!gable && NOT(side)) {\n    const gz = eEdge + thV - 120;\n    el("rect", { x: -ROOF.ov - 40, y: -gz, width: span + 2 * ROOF.ov + 80, height: 120, rx: 40, fill: GUT, stroke: C.ink, "stroke-width": 10 }, g);\n    el("line", { x1: -ROOF.ov - 25, y1: -gz + 18, x2: span + ROOF.ov + 25, y2: -gz + 18, stroke: "rgba(255,255,255,.28)", "stroke-width": 7 }, g);\n    [180, span - 180].forEach(u => {',
         'else if (!gable) {\n    const gz = eEdge + thV - 120;\n    if (NOT(side)) {\n    el("rect", { x: -ROOF.ov - 40, y: -gz, width: span + 2 * ROOF.ov + 80, height: 120, rx: 40, fill: GUT, stroke: C.ink, "stroke-width": 10 }, g);\n    el("line", { x1: -ROOF.ov - 25, y1: -gz + 18, x2: span + ROOF.ov + 25, y2: -gz + 18, stroke: "rgba(255,255,255,.28)", "stroke-width": 7 }, g);\n      { const ga = -ROOF.ov - 40, gb = span + ROOF.ov + 40, gl = gb - ga, nb = Math.max(1, Math.round(gl / 600));   // [MM] notekas metāla detaļas: ārējā mala, kronšteini, savienojumu šuves, noslēgi\n        el("line", { x1: ga + 30, y1: -gz + 100, x2: gb - 30, y2: -gz + 100, stroke: "rgba(0,0,0,.35)", "stroke-width": 6 }, g);\n        for (let i = 0; i <= nb; i++) { const bx = ga + 60 + (gl - 120) * i / nb; el("rect", { x: bx - 14, y: -gz - 18, width: 28, height: 150, rx: 8, fill: "#1d2124", stroke: C.ink, "stroke-width": 5 }, g); }\n        for (let x = ga + 3000; x < gb - 600; x += 3000) { el("rect", { x: x - 20, y: -gz - 4, width: 40, height: 128, fill: "#3b4247", stroke: C.ink, "stroke-width": 6 }, g); el("line", { x1: x, y1: -gz + 4, x2: x, y2: -gz + 116, stroke: "rgba(255,255,255,.3)", "stroke-width": 4 }, g); }\n        [ga, gb].forEach((x, i) => el("rect", { x: i ? x - 36 : x, y: -gz - 6, width: 36, height: 132, rx: 18, fill: "#3b4247", stroke: C.ink, "stroke-width": 8 }, g)); }\n    }\n    [180, span - 180].forEach(u0_ => {\n      const u = (((window.AR || {}).projekts || {}).notekas_u || {})[PIPE(u0_)] ?? u0_;   // [MM] notekcaurules pozīciju var pārbīdīt (projekts.notekas_u)\n      if (!NOT(PIPE(u0_))) return;'),
        ('      if (!NOT(side === "west" ? (sd < 0 ? "north" : "south") : (sd < 0 ? "south" : "north"))) return;',
         '      const LS = side === "west" ? (sd < 0 ? "north" : "south") : (sd < 0 ? "south" : "north"), opp = side === "west" ? "east" : "west", gOn = NOT(LS), pOn = NOT(LS[0] + side[0]) || NOT(LS[0] + opp[0]);\n      if (!gOn && !pOn) return;'),
        ('      el("path", { d, fill: "none", stroke: C.ink, "stroke-width": 118, "data-keep": 1 }, g);\n      el("path", { d, fill: "none", stroke: GUT, "stroke-width": 100, "data-keep": 1 }, g);\n      el("line", { x1: uc - sd * 22, y1: -(zt - 80), x2: uc - sd * 22, y2: -zEnd - 20, stroke: "rgba(255,255,255,.22)", "stroke-width": 8 }, g);\n      for (let z = 600; z < zt - 600; z += 1100) el("rect", { x: uc - 65, y: -z - 25, width: 130, height: 50, fill: "#24282b", stroke: "#000", "stroke-width": 5 }, g);\n      el("path", { d: `M ${ue} ${-zt}',
         '      if (pOn) {\n      el("path", { d, fill: "none", stroke: C.ink, "stroke-width": 118, "data-keep": 1 }, g);\n      el("path", { d, fill: "none", stroke: GUT, "stroke-width": 100, "data-keep": 1 }, g);\n      el("line", { x1: uc - sd * 22, y1: -(zt - 80), x2: uc - sd * 22, y2: -zEnd - 20, stroke: "rgba(255,255,255,.22)", "stroke-width": 8 }, g);\n      for (let z = 600; z < zt - 600; z += 1100) el("rect", { x: uc - 65, y: -z - 25, width: 130, height: 50, fill: "#24282b", stroke: "#000", "stroke-width": 5 }, g);\n      }\n      if (gOn) el("path", { d: `M ${ue} ${-zt}'),
        # [MM] rietumu terase (v.terrace): klājs plānā kā lievenis, fasādēs kā lieveņa klājs
        ('  if (v.porch) porchPlan(g, v.porch, v.rooms.length + 1);', '  if (v.porch) porchPlan(g, v.porch, v.rooms.length + 1);\n  (v.terraces || []).forEach((t, ti) => porchPlan(g, terFix(t), v.rooms.length + (v.porch ? 2 : 1) + ti));'),
        ('  if (v.porch) {\n    const pc = v.porch, out =', '  for (const pc of [v.porch, ...(v.terraces || []).filter(t => !t.hidePlan).map(terFix)].filter(Boolean)) {\n    const out ='),
        ("    el(\"rect\", { x: u, y: -eEdge, width: s, height: eEdge + fT, fill: \"#4a4f53\", stroke: C.ink, \"stroke-width\": 14 }, g);\n    el(\"line\", { x1: u + s * .35, y1: -eEdge + 20, x2: u + s * .35, y2: fT - 20, stroke: \"rgba(255,255,255,.15)\", \"stroke-width\": 8 }, g);",
         "    el(\"rect\", { x: u, y: -eEdge, width: s, height: eEdge + fT, fill: pq && pq.tex ? `url(#${terPat(g, pq, 0, 0)})` : (pq && pq.col) || (window.AR && AR.projekts && AR.projekts.tonis_sw) || \"#c68a58\", stroke: C.ink, \"stroke-width\": 4 }, g);\n    for (let k = 1; k < Math.round(s / 50) && !(pq && (pq.tex || pq.col)); k++) el(\"line\", { x1: u + k * 50, y1: -eEdge + 15, x2: u + k * 50, y2: fT - 15, stroke: \"#5a3a1e\", \"stroke-width\": 6 }, g);   // [MM] dekoratīvs lamellu statnis"),
        ("  el(\"path\", { d, stroke: \"#b0b0b0\", \"stroke-width\": 4, fill: \"none\", \"clip-path\": `url(#${id})` }, g);\n  el(\"polygon\", { points: pts, fill: \"none\", stroke: C.line, \"stroke-width\": 8 }, g);",
         "  if (pc.tex || pc.col) el(\"polygon\", { points: pts, fill: pc.tex ? `url(#${terPat(g, pc, x0, y0)})` : pc.col }, g); else el(\"path\", { d, stroke: \"#b0b0b0\", \"stroke-width\": 4, fill: \"none\", \"clip-path\": `url(#${id})` }, g);\n  el(\"polygon\", { points: pts, fill: \"none\", stroke: C.line, \"stroke-width\": 8 }, g);"),
        ("        const tg = el(\"g\", { transform: `rotate(-90) scale(${k})` }, el(\"g\", { \"clip-path\": `url(#${id})` }, g));\n        for (let x = Math.floor(-bot / k / 2000) * 2000; x < -top / k + 2000; x += 2000) for (let y = Math.floor(a / k / 2000) * 2000; y < b / k; y += 2000) el(\"use\", { href: \"#cladTex\", x, y }, tg);",
         "        if (pc.tex || pc.col) el(\"rect\", { x: a, y: top, width: b - a, height: bot - top, fill: pc.tex ? `url(#${terPat(g, pc, 0, 0)})` : pc.col }, g); else {\n        const tg = el(\"g\", { transform: `rotate(-90) scale(${k})` }, el(\"g\", { \"clip-path\": `url(#${id})` }, g));\n        for (let x = Math.floor(-bot / k / 2000) * 2000; x < -top / k + 2000; x += 2000) for (let y = Math.floor(a / k / 2000) * 2000; y < b / k; y += 2000) el(\"use\", { href: \"#cladTex\", x, y }, tg); }"),
        ("    const along = q => endV ? q[1] : q[0], edge = pc.poly.filter(out).map(q => map(along(q)));",
         "    const along = q => endV ? q[1] : q[0], edge = (pc.__ter ? terEdge(pc, side, v) : pc.poly.filter(out)).map(q => map(along(q)));"),
        ("      face(u0, u1, fT, ROOF.plinth - 40);   // lievenis cokola augstumā",
         "      face(u0, u1, pc.__ter && pc.th ? Math.max(-300, ROOF.plinth - 40 - pc.th) : fT, ROOF.plinth - 40);   // lievenis cokola augstumā"),
        ("      jamb(w.x, w.y, w.x, w.y + th); jamb(w.x + L, w.y, w.x + L, w.y + th);\n      el(\"rect\", { x: w.x, y: w.y + th * .36",
         "      (() => { const so_ = [\"north\", \"west\"].includes(winSide(v, w)), ya = so_ ? w.y : w.y + 7, yb = so_ ? w.y + th - 7 : w.y + th; return [[w.x - 11, ya, w.x - 11, yb], [w.x + L + 11, ya, w.x + L + 11, yb]]; })().forEach(q => el(\"line\", { x1: q[0], y1: q[1], x2: q[2], y2: q[3], stroke: C.line, \"stroke-width\": 22 }, g));   // [MM] ailas gals ar biezu sienas griezuma līniju\n      el(\"rect\", { x: w.x, y: w.y + th * .36"),
        ("      jamb(w.x, w.y, w.x + th, w.y); jamb(w.x, w.y + L, w.x + th, w.y + L);\n      el(\"rect\", { x: w.x + th * .36",
         "      (() => { const so_ = [\"north\", \"west\"].includes(winSide(v, w)), xa = so_ ? w.x : w.x + 7, xb = so_ ? w.x + th - 7 : w.x + th; return [[xa, w.y - 11, xb, w.y - 11], [xa, w.y + L + 11, xb, w.y + L + 11]]; })().forEach(q => el(\"line\", { x1: q[0], y1: q[1], x2: q[2], y2: q[3], stroke: C.line, \"stroke-width\": 22 }, g));   // [MM] ailas gals ar biezu sienas griezuma līniju\n      el(\"rect\", { x: w.x + th * .36"),
        ("  lvlMark(g, tx, cy + 720, lv(-ROOF.floorT));",
         "  lvlMark(g, tx, cy + 720, lv(pc.up ? -ROOF.plinth + 40 + pc.up + (pc.th || 120) : -ROOF.floorT));"),
        ("pc.__ter && pc.th ? Math.max(-300, ROOF.plinth - 40 - pc.th) : fT, ROOF.plinth - 40);",
         "(pc.__ter && pc.up ? ROOF.plinth - 40 - pc.up - (pc.th || 120) : pc.__ter && pc.th ? Math.max(-300, ROOF.plinth - 40 - pc.th) : fT), pc.__ter && pc.up ? ROOF.plinth - 40 - pc.up : ROOF.plinth - 40);"),   # [MM] pakāpiens = th biezs bloks, up = bloka apakšas augstums no zemes
        #",   # [MM] pakāpiens: virs zemākās terases augšas (ne zem tās, ja pakāpiena th mazāks)),
        ("  (v.terraces || []).forEach((t, ti) => porchPlan(g, terFix(t), v.rooms.length + (v.porch ? 2 : 1) + ti));",
         "  (v.terraces || []).forEach((t, ti) => porchPlan(g, terFix(t), v.rooms.length + (v.porch ? 2 : 1) + ti));\n  (v.posts || []).forEach(q => { el(\"rect\", { x: q.x, y: q.y, width: q.w, height: q.d, fill: \"#fff\", stroke: C.ink, \"stroke-width\": 12 }, g); el(\"path\", { d: `M ${q.x} ${q.y} L ${q.x + q.w} ${q.y + q.d} M ${q.x + q.w} ${q.y} L ${q.x} ${q.y + q.d}`, stroke: C.ink, \"stroke-width\": 6 }, g); });   // [MM] brīvie stabi"),
                 ('  (v.posts || []).forEach(q => { el("rect", { x: q.x, y: q.y, width: q.w, height: q.d, fill: "#fff", stroke: C.ink, "stroke-width": 12 }, g);',
                  '  { const ck_ = mmCK(v); if (ck_ && ck_.poly && ck_.poly.length > 2) el("polygon", { points: ck_.poly.map(q => q.join(",")).join(" "), fill: "none", stroke: C.ink, "stroke-width": 6, "stroke-dasharray": "70 45", "data-keep": 1 }, g); }   // [MM] cokola kontūra plānā (projekts.cokols_k)\n  (v.posts || []).forEach(q => { el("rect", { x: q.x, y: q.y, width: q.w, height: q.d, fill: "#fff", stroke: C.ink, "stroke-width": 12 }, g);'),
        ("  // openings\n  const reveal =",
         "  (v.posts || []).forEach(q => { if (!postVisible(v, side, q)) return; const a = endV ? q.y : q.x, l = endV ? q.d : q.w; postsU.push([Math.min(map(a), map(a + l)), l, q]); });   // [MM] brīvie stabi fasādēs\n  // openings\n  const reveal ="),
        # [MM] loga ailai nav izvirzītu līniju: palodzes līnija beidzas ar ailas malu; iekšpusē smalka (5) ailas līnija paliek (AGENTS.md), līnijas mala vienā līmenī ar ārsienas iekšējo malu (nobīde puse līnijas)
        # [MM] telpas kontūra sākas tieši uz telpas robežas (sienas iekšējās malas), lai izmēru līnijas beidzas uz redzamās sienas līnijas; balto pildījumu pagarina par 8 tikai pret tās pašas telpas blakus taisnstūri (šuves)
        ('R.forEach(([x, y, w, h]) => el("rect", { x, y, width: w, height: h, fill: "none", stroke: C.line, "stroke-width": 2 * (8 + 14 * WL("inner")) }, g));',
         '{ const cp = el("clipPath", { id: cid + "-ol" }, g);   /* [MM] telpas kontūra līnija tikai pret sienu vai ārsienas iekšmalu; atvērtā malā (nav sienas, zona dzēsta) līnijas nav */\n'
         '    el("path", { d: "M-100000 -100000H100000V100000H-100000Z" + inner.map((p, i) => (i ? "L" : "M") + p[0] + " " + p[1]).join("") + "Z", "clip-rule": "evenodd" }, cp);\n'
         '    walls.forEach(([x, y, w, h]) => el("rect", { x, y, width: w, height: h }, cp));\n'
         '    const og = el("g", { "clip-path": `url(#${cid}-ol)` }, g);\n'
         '    R.forEach(([x, y, w, h]) => el("rect", { x, y, width: w, height: h, fill: "none", stroke: C.line, "stroke-width": 2 * 14 * WL("inner") }, og));\n'
         '    el("polygon", { points: inner.map(p => p.join(",")).join(" "), fill: "none", stroke: C.line, "stroke-width": 2 * 14 * WL("inner") }, og); }'),   # [MM] ārsienas iekšmala vienmēr tikpat bieza kā pie zonas (arī vietā, kur zonas nav)
        ('R.forEach(([x, y, w, h]) => el("rect", { x: x - 8, y: y - 8, width: w + 16, height: h + 16, fill: "#fff" }, g));',
         'v.rooms.forEach(rm => rm.r.forEach(([x, y, w, h]) => { const nb = (f) => v.rooms.some(r2 => r2.r.some(q => !(q[0] === x && q[1] === y && q[2] === w && q[3] === h) && f(q))) ? 8 : 0,   /* [MM] arī blakus zonai bez sienas: baltais laukums pārklājas, nav pelēkas šuves */ oy = q => q[1] < y + h && q[1] + q[3] > y, ox = q => q[0] < x + w && q[0] + q[2] > x;\n    const l = nb(q => Math.abs(q[0] + q[2] - x) < 1 && oy(q)), r = nb(q => Math.abs(q[0] - x - w) < 1 && oy(q)), t = nb(q => Math.abs(q[1] + q[3] - y) < 1 && ox(q)), b = nb(q => Math.abs(q[1] - y - h) < 1 && ox(q));\n    el("rect", { x: x - l, y: y - t, width: w + l + r, height: h + t + b, fill: "#fff" }, g); }));'),
        ('line(w.x - 40, oy, w.x + L + 40, oy, 10); line(w.x, iy, w.x + L, iy, 5); }', 'line(w.x, oy, w.x + L, oy, 5); { const q = iy + (so ? -2.5 : 2.5); line(w.x, q, w.x + L, q, 5); } }'),
        ('line(ox, w.y - 40, ox, w.y + L + 40, 10); line(ix, w.y, ix, w.y + L, 5); }', 'line(ox, w.y, ox, w.y + L, 5); { const q = ix + (so ? -2.5 : 2.5); line(q, w.y, q, w.y + L, 5); } }'),
        # [MM] loga dziļums = faktiskais sienas biezums (ārsienas slāņu summa), lai rāmja līnijas neiziet telpā
        ('  v.windows.forEach(w => {\n    const th = T, L = w.len;', '  v.windows.forEach(w => {\n    const th = window.__TGEO || T, L = w.len;'),
        # [MM] logs plānā: visas loga un ailas līnijas smalkas (5); baltais izgriezums nosedz arī ārsienas kontūru (citādi virs loga paliek lieka līnija)
        ('gap(w.x, w.y - 14, L, th + 28);', 'gap(w.x, w.y - Math.max(14, 8 * WL("outer") + 6), L, th + 2 * Math.max(14, 8 * WL("outer") + 6));'),
        ('gap(w.x - 14, w.y, th + 28, L);', 'gap(w.x - Math.max(14, 8 * WL("outer") + 6), w.y, th + 2 * Math.max(14, 8 * WL("outer") + 6), L);'),
        ('el("rect", { x: w.x, y: w.y + th * .36, width: L, height: th * .28, fill: "#fff", stroke: C.line, "stroke-width": 10 }, g);', 'el("rect", { x: w.x, y: w.y + th * .36, width: L, height: th * .28, fill: "#fff", stroke: C.line, "stroke-width": 5 }, g);'),
        ('el("rect", { x: w.x + th * .36, y: w.y, width: th * .28, height: L, fill: "#fff", stroke: C.line, "stroke-width": 10 }, g);', 'el("rect", { x: w.x + th * .36, y: w.y, width: th * .28, height: L, fill: "#fff", stroke: C.line, "stroke-width": 5 }, g);'),
        ('line(w.x, w.y + th / 2, w.x + L, w.y + th / 2, 6);', 'line(w.x, w.y + th / 2, w.x + L, w.y + th / 2, 5);'),
        ('line(w.x + th / 2, w.y, w.x + th / 2, w.y + L, 6);', 'line(w.x + th / 2, w.y, w.x + th / 2, w.y + L, 5);'),
        ('[w.x + th * .36, m, w.x + th * .64, m]; line(...q, 10); }', '[w.x + th * .36, m, w.x + th * .64, m]; line(...q, 5); }'),
        ('else { line(w.x, w.y + 6, w.x + L, w.y + 6, 8); line(w.x, w.y + th - 6, w.x + L, w.y + th - 6, 8); }', 'else { line(w.x, w.y + 6, w.x + L, w.y + 6, 5); line(w.x, w.y + th - 6, w.x + L, w.y + th - 6, 5); }'),
        ('else { line(w.x + 6, w.y, w.x + 6, w.y + L, 8); line(w.x + th - 6, w.y, w.x + th - 6, w.y + L, 8); }', 'else { line(w.x + 6, w.y, w.x + 6, w.y + L, 5); line(w.x + th - 6, w.y, w.x + th - 6, w.y + L, 5); }'),
        # [MM] ja apakšā ir aploda, palodze paliek ailas apakšā
        ('    if (true) {\n      z0 -= CB;\n', '    if (!NS) {\n'),   # [MM] terase līdz loga apakšai: palodze smalka (sliekšņa plāksne), bez ēnas
        # [MM] palodzes tonis var atšķirties no aplodām (AR.win.sillColor)
        ('      R(s0, s1, z0 - 40, z0 + 10, { fill: cc, ...ln });', '      R(s0, s1, z0 - 40, z0 + 10, { fill: colHex((window.AR && AR.win && AR.win.sillColor) || WINC().cas, "#24282b"), ...ln });'),
        # [MM] logu vēršanās loks plānā raustīts
        ('A ${lw} ${lw} 0 0 ${cw} ${tip[0]} ${tip[1]}`, fill: "none", stroke: C.thin, "stroke-width": 5 }, sashG)', 'A ${lw} ${lw} 0 0 ${cw} ${tip[0]} ${tip[1]}`, fill: "none", stroke: C.thin, "stroke-width": 5, ...SWD(1) }, sashG)'),
        # [MM] durvju kārbas paliek sienā: baltais izgriezums tikai brīvajā ailā, sienas līnijas iet pāri kārbām
        ('gap(x - KB, y - 14, w + 2 * KB, th + 28);', 'gap(x, y - 14, w, th + 28);'),
        ('gap(x - 14, y - KB, th + 28, w + 2 * KB);', 'gap(x - 14, y, th + 28, w);'),
        # [MM] jumta pārkare ar vēja kasti: gala fasādēs slēgta kaste no sienas līdz jumta malai, apakša horizontāli fascijas apakšā
        ('    const eT = eEdge + thV, cov = FAS ? 60 : 0;\n',
         '    const eT = eEdge + thV, cov = FAS ? 60 : 0;\n'
         # [MM] pārkare gala fasādē: jumta pīrāgs bez iekšējās apdares (līdz spārei), spāre apšūta ar dēļiem, dēļi pa slīpumu
         '    let tPV = vt;\n'
         '    if (ROOF.ov > 0) {\n'
         '      const RL = (typeof LAYERS === "function" && LAYERS("J1") && LAYERS("J1").layers) || [], ki = RL.findIndex(l => l[2] === "i");\n'
         '      tPV = ((ki >= 0 ? RL.slice(0, ki + 1).reduce((s, l) => s + l[1], 0) : ROOF.th) + 20) / Math.cos(ROOF.pitch * Math.PI / 180);\n'
         '      const BC = FAS ? "#F2F0EA" : (window.AR && AR.projekts && AR.projekts.tonis_sw) || "#4a4f54";\n'
         '      [[0, -1], [span, 1]].forEach(([u0, sd]) => {\n'
         '        const ue = u0 + sd * ROOF.ov, zA = eT, zB = eT + ROOF.ov * tan;\n'
         '        const pts = [P(ue, zA), P(u0, zB), P(u0, zB - tPV), P(ue, zA - tPV)].join(" "), cid = "ovb-" + side + sd + Math.random().toString(36).slice(2, 6);\n'
         '        el("polygon", { points: pts, fill: BC }, g);\n'
         '        if (!FAS) {   // fasādes dēļu tekstūra, pagriezta pa jumta slīpumu (dēļi gar spāri)\n'
         '          el("polygon", { points: pts }, el("clipPath", { id: cid }, g));\n'
         '          const cx = (ue + u0) / 2, cy = -(zA + zB - tPV) / 2, th = sd < 0 ? 90 - ROOF.pitch : ROOF.pitch - 90;\n'
         '          const tg = el("g", { transform: `rotate(${th} ${cx} ${cy})` }, el("g", { "clip-path": `url(#${cid})` }, g));\n'
         '          for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) el("use", { href: "#cladTex", x: cx - 1000 + i * 2000, y: cy - 1000 + j * 2000 }, tg);\n'
         '        }\n'
         '        el("polygon", { points: pts, fill: "none", stroke: C.ink, "stroke-width": 10 }, g);\n'
         '      });\n'
         '    }\n'
         '    if (ROOF.ov > 0 && window.AR && AR.projekts && AR.projekts.vejkaste) [[0, -1], [span, 1]].forEach(([u0, sd]) => {\n'
         '      const ue = u0 + sd * ROOF.ov, zb = eEdge, zf = eT - tPV, zw = zf + ROOF.ov * tan;\n'
         '      el("polygon", { points: [P(ue, zb), P(ue, zf), P(u0, zw), P(u0, zb)].join(" "), fill: FAS ? "#F2F0EA" : (AR.projekts.tonis_sw || "#555"), stroke: C.ink, "stroke-width": 12 }, g);\n'
         '      el("line", { x1: Math.min(ue, u0), y1: -(zb + 25), x2: Math.max(ue, u0), y2: -(zb + 25), stroke: C.ink, "stroke-width": 5 }, g);\n'
         '    });\n'),
        # [MM] sienas plānā aizlietas ar vienu toni (projekts.sienas_hex), pīrāgu slāņi nav redzami
        ('function drawWalls(g, v, cid) {\n',
         'function drawWalls(g, v, cid) {\n  const SOLID = (window.AR && AR.projekts && AR.projekts.sienas_hex) || ((window.AR && AR.projekts && AR.projekts.wall_style || {}).hatch === 0 ? "#ffffff" : null);   // [MM] sienas aizlietas ar vienu toni vai tīras (bez pīrāgiem)\n'),
        ('  EXT_LAYERS.forEach((l, i) => el("polygon", { points: ps(rings[i]), fill: l.fill || "#fff" }, g));',
         '  EXT_LAYERS.forEach((l, i) => el("polygon", { points: ps(rings[i]), fill: SOLID || l.fill || "#fff" }, g));'),
        ('  EXT_LAYERS.forEach((l, i) => {\n    if (!l.hatch) return;',
         '  EXT_LAYERS.forEach((l, i) => {\n    if (!l.hatch || SOLID) return;'),
        ('  EXT_LAYERS.forEach((l, i) => {\n    if (!l.ins) return;',
         '  EXT_LAYERS.forEach((l, i) => {\n    if (!l.ins || SOLID) return;'),
        ('  rings.forEach((r, i) => el("polygon", { points: ps(r), ...LAYER_LINE,',
         '  rings.forEach((r, i) => (!SOLID || i === rings.length - 1) && el("polygon", { points: ps(r), ...LAYER_LINE,'),
        ('  walls.forEach(([x, y, w, h]) => el("rect", { x, y, width: w, height: h, fill: "#fff" }, g));\n  walls.forEach(wl => {',
         '  walls.forEach(([x, y, w, h]) => el("rect", { x, y, width: w, height: h, fill: SOLID || "#fff" }, g));\n  if (!SOLID) walls.forEach(wl => {'),
        ('  walls.forEach(wl => { const [x, y, w, h] = core(wl); el("rect", { x, y, width: w, height: h, fill: "#fff" }, g); });',
         '  if (!SOLID) walls.forEach(wl => { const [x, y, w, h] = core(wl); el("rect", { x, y, width: w, height: h, fill: "#fff" }, g); });'),
        ('  walls.sort((a, b) => Math.max(a[2], a[3]) - Math.max(b[2], b[3]));\n  walls.forEach(wl => {',
         '  walls.sort((a, b) => Math.max(a[2], a[3]) - Math.max(b[2], b[3]));\n  if (!SOLID) walls.forEach(wl => {'),
        # [MM] durvju kārba tieši starp sienas virsmu līnijām (neizlien ne telpā, ne ārā)
        ('frm(x - KB, y, KB, th); frm(x + w, y, KB, th);',
         '{ const LO_ = 8 * WL("outer"), LI_ = 14 * WL("inner"), a0 = y <= 1 ? LO_ : LI_, a1 = y + th >= v.D - 1 ? LO_ : LI_; frm(x - KB, y + a0, KB, th - a0 - a1); frm(x + w, y + a0, KB, th - a0 - a1); }'),
        ('frm(x, y - KB, th, KB); frm(x, y + w, th, KB);',
         '{ const LO_ = 8 * WL("outer"), LI_ = 14 * WL("inner"), a0 = x <= 1 ? LO_ : LI_, a1 = x + th >= v.W - 1 ? LO_ : LI_; frm(x + a0, y - KB, th - a0 - a1, KB); frm(x + a0, y + w, th - a0 - a1, KB); }'),
        # [MM] notekcaurule ar lauzienu: lielai pārkarei caurule zem pārkares 45° atgriežas pie sienas
        ('      const zEnd = 50 - ROOF.plinth, d = `M ${uc} ${-(zt - 40)} L ${uc} ${-zEnd}`;',
         '      const zEnd = 50 - ROOF.plinth, gn = Math.abs(uc - uw) > 160, zk = Math.min(zt - 260, eEdge - 160), px = gn ? uw : uc;\n'
         '      const d = gn ? `M ${uc} ${-(zt - 40)} L ${uc} ${-zk} L ${uw} ${-(zk - Math.abs(uc - uw))} L ${uw} ${-zEnd}` : `M ${uc} ${-(zt - 40)} L ${uc} ${-zEnd}`;'),
        ('      el("path", { d, fill: "none", stroke: C.ink, "stroke-width": 118, "data-keep": 1 }, g);\n      el("path", { d, fill: "none", stroke: GUT, "stroke-width": 100, "data-keep": 1 }, g);\n      el("line", { x1: uc - sd * 22, y1: -(zt - 80), x2: uc - sd * 22, y2: -zEnd - 20, stroke: "rgba(255,255,255,.22)", "stroke-width": 8 }, g);\n      for (let z = 600; z < zt - 600; z += 1100) el("rect", { x: uc - 65, y: -z - 25, width: 130, height: 50, fill: "#24282b", stroke: "#000", "stroke-width": 5 }, g);',
         '      el("path", { d, fill: "none", stroke: C.ink, "stroke-width": 118, "stroke-linejoin": "round", "data-keep": 1 }, g);\n      el("path", { d, fill: "none", stroke: GUT, "stroke-width": 100, "stroke-linejoin": "round", "data-keep": 1 }, g);\n      el("line", { x1: px - sd * 22, y1: -((gn ? zk - Math.abs(uc - uw) : zt) - 80), x2: px - sd * 22, y2: -zEnd - 20, stroke: "rgba(255,255,255,.22)", "stroke-width": 8 }, g);\n      for (let z = 600; z < (gn ? zk - Math.abs(uc - uw) : zt) - 600; z += 1100) el("rect", { x: px - 65, y: -z - 25, width: 130, height: 50, fill: "#24282b", stroke: "#000", "stroke-width": 5 }, g);'),
        # [MM] garajā fasādē ar pārkari: spāres gals (jumta pīrāgs bez iekšējās apdares) visā jumta garumā, arī sānu pārkarēs; dēļi horizontāli
        ('    // sarkanajam: balta fascija ar mazu jumta toņa skārda lentu; pārējiem tikai tieva (100 mm) skārda mala, dēļi iet līdz jumtam\n    if (FAS) {',
         '    if (OVL > 0 || OVR > 0) {\n'
         '      const RL = (typeof LAYERS === "function" && LAYERS("J1") && LAYERS("J1").layers) || [], ki = RL.findIndex(l => l[2] === "i");\n'
         '      const tPV = ((ki >= 0 ? RL.slice(0, ki + 1).reduce((s, l) => s + l[1], 0) : ROOF.th) + 20) / Math.cos(ROOF.pitch * Math.PI / 180);\n'
         '      const a = -OVL, b = span + OVR, top = -(eEdge + thV), bot = top + tPV, cid = "ovf-" + side + Math.random().toString(36).slice(2, 6);\n'
         '      el("rect", { x: a, y: top, width: b - a, height: tPV, fill: FAS ? "#F2F0EA" : ((window.AR && AR.projekts && AR.projekts.tonis_sw) || "#4a4f54") }, g);\n'
         '      if (!FAS) { el("rect", { x: a, y: top, width: b - a, height: tPV }, el("clipPath", { id: cid }, g));\n'
         '        const tg = el("g", { transform: "rotate(-90)" }, el("g", { "clip-path": `url(#${cid})` }, g));\n'
         '        for (let x = Math.floor(-bot / 2000) * 2000; x < -top + 2000; x += 2000) for (let y = Math.floor(a / 2000) * 2000; y < b; y += 2000) el("use", { href: "#cladTex", x, y }, tg); }\n'
         '      el("rect", { x: a, y: top, width: b - a, height: tPV, fill: "none", stroke: C.ink, "stroke-width": 12 }, g);\n'
         '    }\n'
         '    // sarkanajam: balta fascija ar mazu jumta toņa skārda lentu; pārējiem tikai tieva (100 mm) skārda mala, dēļi iet līdz jumtam\n    if (FAS) {'),
        # [MM] ārējo mēru ķēžu līnijas atzīmē (data-chain), lai redaktorā jauns mērs pielīp tām
        ('  if (axis === "x") L(a0 - ovh, at, a1 + ovh, at); else L(at, a0 - ovh, at, a1 + ovh);',
         '  { const ml = axis === "x" ? L(a0 - ovh, at, a1 + ovh, at) : L(at, a0 - ovh, at, a1 + ovh); if (!inner && ml && ml.setAttribute) ml.setAttribute("data-chain", axis + ":" + at); }'),
        # [MM] ieliekums fasādē: papildus ēnai skaidra kontūra (augša, apakša un malas), lai redzams, kas ar fasādi notiek
        ('    [u0, u1].forEach(u => u > 0 && u < span && el("line", { x1: u, y1: ROOF.plinth, x2: u, y2: -eEdge, stroke: C.ink, "stroke-width": 14 }, g));',
         '    el("rect", { x: u0, y: -eEdge, width: u1 - u0, height: eEdge + ROOF.plinth, fill: "none", stroke: "#000", "stroke-width": 30 }, g);'),
        # [MM] fasādes sienas kontūra biezāka (mājas kontūra nolasāma)
        ('el("polygon", { points: wallPoly.join(" "), fill: "none", stroke: C.ink, "stroke-width": 14 }, g);', 'el("polygon", { points: wallPoly.join(" "), fill: "none", stroke: C.ink, "stroke-width": 28 }, g);'),
        # [MM] gala fasādes jumta pārkare: nedaudz biezāka kontūra (10, data-keep, citādi fasādē visu nogriež uz 5) un ēna uz sienas zem pārkares, bet ne uz izbīdītās sienas
        ('        el("polygon", { points: pts.map(q => q.join(",")).join(" "), fill: "none", stroke: C.ink, "stroke-width": 12 }, g);\n      });\n    }\n',
         '        el("polygon", { points: pts.map(q => q.join(",")).join(" "), fill: "none", stroke: C.ink, "stroke-width": 10, "data-keep": 1 }, g);\n'
         '        if (_od(side) > 0) {   // [MM] ēna zem gala pārkares uz fasādes sienas; izbīdītā siena (vienā plaknē ar pārkari) bez ēnas\n'
         '          const ex = (v.freeWalls || []).filter(f => f[5] !== "i").concat(typeof padRects === "function" ? padRects(v) : []).filter(f => { const xs = [f[0], f[0] + f[2]], ys = [f[1], f[1] + f[3]]; return side === "south" ? ys[1] > v.D / 2 : side === "north" ? ys[0] < v.D / 2 : side === "east" ? xs[1] > v.W / 2 : xs[0] < v.W / 2; })\n'
         '            .map(f => { const U = endV ? [f[1], f[1] + f[3]].map(map) : [f[0], f[0] + f[2]].map(map); return [Math.min(...U), Math.max(...U)]; });\n'
         '          let segs = [[Math.max(u0, 0), Math.min(u1, span)]];\n'
         '          ex.forEach(([a_, b_]) => { segs = segs.flatMap(([s0, s1]) => [[s0, Math.min(s1, a_)], [Math.max(s0, b_), s1]]).filter(([s0, s1]) => s1 - s0 > 1); });\n'
         '          const zz = u => zA - tPV + (zB - zA) * (u - u0) / (u1 - u0), SH = 260;\n'
         '          segs.forEach(([s0, s1]) => el("polygon", { points: [[s0, -zz(s0)], [s1, -zz(s1)], [s1, -zz(s1) + SH], [s0, -zz(s0) + SH]].map(q => q.join(",")).join(" "), fill: "rgba(0,0,0,.24)" }, g));\n'
         '        }\n      });\n    }\n'),
        ('P(span / 2, ridgeTop - vt)].join(" "), fill: FAS ? "#F2F0EA" : "#4a5055", stroke: C.ink, "stroke-width": 12 }, g);',
         'P(span / 2, ridgeTop - vt)].join(" "), fill: FAS ? "#F2F0EA" : "#4a5055", stroke: C.ink, "stroke-width": 10, "data-keep": 1 }, g);'),
        # [MM] terases/lieveņa zīme (nosaukums, Nr., m²) pārvietojama: pozīcija v.stampAt[nr], atlasāma kā telpas zīme
        ('  stamp(g, tx, cy, pc.name || "Lievenis", nr, polyArea(pc.poly), 1);\n  lvlMark(g, tx, cy + 720, lv(pc.up ? -ROOF.plinth + 40 + pc.up + (pc.th || 120) : -ROOF.floorT));',
         '  { let sa = (window.__SA || {})[nr];\n    if (sa && pc.__ter && !(sa[0] >= x0 - 300 && sa[0] <= x1 + 300 && sa[1] >= y0 - 300 && sa[1] <= y1 + 300)) sa = null;   // [MM] novecojusi pozīcija (zīmes Nr. mainījies) tālu no terases: zīme atpakaļ terasē\n    if (!sa && pc.__ter && !pc.up && !pc.pak) {   // noklusēti: terases kontūras iekšienē vistālāk no malām (L formas terasei nav bbox centrā mājas iekšā)\n      const P_ = pc.poly, inP = (x, y) => { let c = false; for (let i = 0, j = P_.length - 1; i < P_.length; j = i++) if ((P_[i][1] > y) !== (P_[j][1] > y) && x < (P_[j][0] - P_[i][0]) * (y - P_[i][1]) / (P_[j][1] - P_[i][1]) + P_[i][0]) c = !c; return c; };\n      const dE = (x, y) => Math.min(...P_.map((q, i) => { const r_ = P_[(i + 1) % P_.length], dx = r_[0] - q[0], dy = r_[1] - q[1], l2 = dx * dx + dy * dy || 1, t_ = Math.max(0, Math.min(1, ((x - q[0]) * dx + (y - q[1]) * dy) / l2)); return Math.hypot(x - q[0] - t_ * dx, y - q[1] - t_ * dy); }));\n      let bd = -1; for (let x = x0 + 100; x < x1; x += 150) for (let y = y0 + 100; y < y1; y += 150) if (inP(x, y)) { const d_ = dE(x, y); if (d_ > bd) { bd = d_; sa = [x, y]; } }\n    }\n    const zx = sa ? sa[0] : tx, zy = sa ? sa[1] : cy, sg = el("g", pc.__ter ? { "data-tstamp": nr } : {}, g);\n    stamp(sg, zx, zy, pc.name || "Lievenis", nr, polyArea(pc.poly), 1);\n    if (!(pc.__ter && pc.up)) lvlMark(g, zx, zy + 720, lv(pc.up ? -ROOF.plinth + 40 + pc.up + (pc.th || 120) : -ROOF.floorT)); }'),
        ('  const g = el("g", { "data-block": "plan" }, parent);\n  const pts = v.poly.map(p => p.join(",")).join(" ");',
         '  const g = el("g", { "data-block": "plan" }, parent);\n  window.__SA = v.stampAt || {};\n  const pts = v.poly.map(p => p.join(",")).join(" ");'),
        # [MM] ārējās mēru ķēdes sākas aiz terasēm un lieveņa (noklusēti nedrīkst iet pāri tām)
        ('  const S = opt.axes ? 1 : 0, E = opt.tags ? 300 : 0;',
         '  const S = opt.axes ? 1 : 0, RG_S = arRowGeo(), E0 = opt.tags ? RG_S.tagE : 0, XP = [].concat(v.porch ? [v.porch.poly] : [], (v.terraces || []).filter(t => !t.hidePlan).map(t => t.poly)).flat(),\n'
         '    EXN = Math.max(0, ...XP.map(q => -q[1])), EXS = Math.max(0, ...XP.map(q => q[1] - v.D)), EXW = Math.max(0, ...XP.map(q => -q[0])), EXE = Math.max(0, ...XP.map(q => q[0] - v.W)), E = E0, CO = (window.AR && AR.projekts && AR.projekts.chainOff) || {};'),
        ('axX, "x", -1, -E);', 'axX, "x", -1, -E - (EXN ? EXN + 300 : 0) - (CO.n || 0));'),
        ('axY, "y", -1, -E);', 'axY, "y", -1, -E - (EXW ? EXW + 300 : 0) - (CO.w || 0));'),
        ('axY, "y", 1, v.W + E);', 'axY, "y", 1, v.W + E + (EXE ? EXE + 300 : 0) + (CO.e || 0));'),
        ('axX, "x", 1, v.D + E);', 'axX, "x", 1, v.D + E + (EXS ? EXS + 300 : 0) + (CO.s || 0));'),
        # [MM] pakāpiens nav telpa: zīmē tikai nosaukumu (bez Nr. un m²), eksplikācijā neiet
        ('    stamp(sg, zx, zy, pc.name || "Lievenis", nr, polyArea(pc.poly), 1);',
         '    if (pc.__ter && (pc.up || pc.pak)) lvlMark(sg, zx, zy, lv(pc.up ? -ROOF.plinth + 40 + pc.up + (pc.th || 120) : -ROOF.floorT)); else stamp(sg, zx, zy, pc.name || "Lievenis", nr, polyArea(pc.poly), 1);'),
        # [MM] noteksūkņa skavas garajā fasādē: smalka melna kontūra
        ('x: u - 65, y: -z - 25, width: 130, height: 50, fill: "#24282b" }, g);',
         'x: u - 65, y: -z - 25, width: 130, height: 50, fill: "#24282b", stroke: "#000", "stroke-width": 5 }, g);'),
        # [MM] zemes līnija fasādē: viss, kas iet zem zemes (terases, stabi, pamati), tiek aizsegts; māja stāv aiz zemes līnijas
        ('  const axU = ax.map(([a]) => map(a)), AG =',
         '  { const GX_ = opt.ground || 1600, GL_ = GX_ + (opt.gl || 0), GR_ = GX_ + (opt.gr || 0); el("rect", { x: -GL_, y: ROOF.plinth, width: span + GL_ + GR_, height: 300, fill: "#fff" }, g); let d = ""; for (let x = -(GL_ - 200); x < span + GR_ - 200 - 260; x += 200) d += `M ${x} ${ROOF.plinth + 260} L ${x + 260} ${ROOF.plinth} `; el("path", { d, stroke: "#666", "stroke-width": 8, fill: "none" }, g);\n    el("line", { x1: -GL_, y1: ROOF.plinth, x2: span + GR_, y2: ROOF.plinth, stroke: C.ink, "stroke-width": 45, "data-keep": 1 }, g); }   // [MM] zemes līnija virs visa, kas zem tās\n  const axU = ax.map(([a]) => map(a)), AG ='),
        # [MM] eksplikācija: ārtelpās arī terases (pakāpieni, t.up, netiek skaitīti)
        ("const n = v.rooms.length, pr = v.porch ? 2 : 0, rows = n + 4 + pr;",
         "const OUT = [].concat(v.porch ? [v.porch] : [], (v.terraces || []).filter(t => !t.hidePlan && !t.up && !t.pak)), n = v.rooms.length, pr = OUT.length ? OUT.length + 1 : 0, rows = n + 4 + pr;"),
        ('cell(c1 / 2, yy + RH, String(n + 1), { a: "middle" }); cell(c1 + 2, yy + RH, v.porch.name || "Lievenis"); cell(WX - 2, yy + RH, f2(polyArea(v.porch.poly)), { a: "end" });',
         'OUT.forEach((o, oi) => { const y2 = yy + (oi + 1) * RH; cell(c1 / 2, y2, String(n + 1 + oi), { a: "middle" }); cell(c1 + 2, y2, o.name || (o === v.porch ? "Lievenis" : "Terase")); cell(WX - 2, y2, f2(polyArea(o.poly)), { a: "end" }); });'),
        ("(v.terraces || []).forEach((t, ti) => porchPlan(g, terFix(t), v.rooms.length + (v.porch ? 2 : 1) + ti));",
         "(v.terraces || []).forEach((t, ti) => { if (t.hidePlan) return; porchPlan(g, terFix(t), (t.up || t.pak) ? 1000 + ti : v.rooms.length + (v.porch ? 2 : 1) + (v.terraces || []).slice(0, ti).filter(q => !q.hidePlan && !q.up && !q.pak).length); });"),
        # [MM] loga ārējā aploda nedrīkst iziet ārpus ieejas nišas (ieliekuma) uz blakus sienu: ailu sānu aplodas apgriež pie nišas malas
        ("const win = (u0, u1, z0, z1, PN, cas) => {", "const win = (u0, u1, z0, z1, PN, cas, cl = cas, cr = cas) => {"),
        ("      R(u0 - cas, u1 + cas, z0 - CB, z1 + cas, { fill: cc, ...ln });",
         "      R(u0 - cl, u1 + cr, z0 - CB, z1 + cas, { fill: cc, ...ln });"),
        ("    window.MM_CASB = !!w.casingAll; win(u0, u1, w.sill ?? 0, w.head ?? 2100, panesOut(v, w), w.casing ?? (window.AR && window.AR.win && window.AR.win.casing) ?? 0);",
         "    window.MM_CASB = !!w.casingAll;\n    const cs0 = w.casing ?? (window.AR && window.AR.win && window.AR.win.casing) ?? 0, nz = (rc || []).map(r => [Math.min(map(r[0]), map(r[1])), Math.max(map(r[0]), map(r[1]))]).find(r => u0 >= r[0] - 1 && u1 <= r[1] + 1);\n    win(u0, u1, w.sill ?? 0, w.head ?? 2100, panesOut(v, w), cs0, nz ? Math.max(0, Math.min(cs0, u0 - nz[0])) : cs0, nz ? Math.max(0, Math.min(cs0, nz[1] - u1)) : cs0);"),
    ]:
        assert a in cad, 'SBE cad.js: nav atrasts ' + a[:50]
        cad = cad.replace(a, b, 1)
    # [MM] logu aplodu stils (w.casStyle / projekts.win_cas_style: "" standarta, "scand" skandināvu ar platāku galvas dēli un karnīzi)
    #      un šprosi (w.sprosi / projekts.win_sprosi: rūšu skaits vertikāli katrā daļā, 0/1 = nav)
    _ws = 'window.MM_CASB = !!w.casingAll;'
    assert _ws in cad, 'SBE cad.js: logu MM_CASB'
    cad = cad.replace(_ws, _ws + ' { const PJ_ = (window.AR && AR.projekts) || {}; window.MM_CASS = w.casStyle != null ? w.casStyle : (PJ_.win_cas_style || ""); window.MM_SPR = w.sprosi != null ? +w.sprosi : (+PJ_.win_sprosi || 0); window.MM_SPRV = w.sprosiV != null ? +w.sprosiV : (+PJ_.win_sprosiV || 0); }')
    for a, b in [
        ('      R(u0 - cl, u1 + cr, z0 - CB, z1 + cas, { fill: cc, ...ln });',
         '      R(u0 - cl, u1 + cr, z0 - CB, z1 + cas, { fill: cc, ...ln });\n'
         '      if (CSS_ === "scand") {   // [MM] skandināvu aploda: sānu dēļi nedaudz zem palodzes, augšējais dēlis nedaudz platāks un augstāks par sāniem\n'
         '        const ov_ = 35, top_ = Math.round(cas * 1.25), bt_ = z0 - CB - 30, ext = 30 + cas + 40;   // bt_: apakšējā dēļa augša (zem palodzes)\n'
         '        R(u0, u1, bt_ - cas, bt_, { fill: cc, ...ln });   // apakšējais dēlis starp sānu dēļiem\n'
         '        [[u0 - cl, u0], [u1, u1 + cr]].forEach(([a_, b_]) => {   // sānu dēlis turpinās zem palodzes vienā gabalā (bez šķērslīnijas)\n'
         '          R(a_ + 4, b_ - 4, z0 - CB - ext, z0 - CB + 12, { fill: cc });\n'
         '          el("path", { d: `M ${a_} ${-(z0 - CB + 12)} V ${-(z0 - CB - ext)} H ${b_} V ${-(z0 - CB + 12)}`, fill: "none", ...ln }, gg); });\n'
         '        R(u0 - cl - ov_, u1 + cr + ov_, z1, z1 + top_, { fill: cc, ...ln });\n'
         '      }'),
        ('      sashSym(gg, sash ? gx : x0, sash ? -b1 : -y1,',
         '      { const NS_ = Math.round(SPR_), NV_ = Math.round(SPV_); if (NS_ > 1) for (let q = 1; q < NS_; q++) { const yq = y0 + (y1 - y0) * q / NS_; R(x0, x1, yq - 14, yq + 14, { fill: fc, ...thin }); } if (NV_ > 1) for (let q = 1; q < NV_; q++) { const xq = x0 + (x1 - x0) * q / NV_; R(xq - 14, xq + 14, y0, y1, { fill: fc, ...thin }); } }   // [MM] šprosi: horizontāli (rūtis vertikāli) un vertikāli (rūtis horizontāli)\n'
         '      sashSym(gg, sash ? gx : x0, sash ? -b1 : -y1,'),
    ]:
        assert a in cad, 'SBE cad.js (aplodu stils, šprosi): nav atrasts ' + a[:50]
        cad = cad.replace(a, b, 1)
    # [MM] ārdurvis visās fasādēs (ne tikai galvenās dienvidos), ar stilu
    assert cad.count('if (gwMark) mkQ.push([gwMark,') == 2, 'SBE cad.js: frontona logu apzīmējumi'
    cad = cad.replace('if (gwMark) mkQ.push([gwMark,', 'if (MKS && MKS.gw && MKS.gw[v.gableWins.indexOf(gw)]) mkQ.push([MKS.gw[v.gableWins.indexOf(gw)],')
    for a, b in [("const pre = d.entry || d.th === T ? \"ĀD\" :", "const pre = mmOutDoor(v, d) ? \"ĀD\" :"),
                 ("  return { win, door, types };\n}", "  const gw = (v.gableWins || []).map(g => {   // [MM] frontona logi: katra atšķirīga forma savs L-n (kreisais, vidus, labais = 3 tipi)\n    if (g.win) { const W_ = Math.round(Math.abs(g.u1 - g.u0)), H_ = Math.round((g.z1 || g.z0 + 550) - g.z0); return add(`LG|w|${W_}|${H_}|${g.kind || \"hopper\"}`, \"L\", { gw: 1, w: W_, h: H_, kind: g.kind || \"hopper\", panes: PANES(g.kind || \"hopper\", true, false), cas: 0 }); }\n    const pg = mmGwPoly(v, g); if (!pg) return null;\n    const us = pg.map(q => q[0]), zs = pg.map(q => q[1]), u0 = Math.min(...us), z0 = Math.min(...zs), rel = pg.map(q => [Math.round(q[0] - u0), Math.round(q[1] - z0)]);\n    return add(`LG|${JSON.stringify(rel)}`, \"L\", { gw: 1, w: Math.round(Math.max(...us) - u0), h: Math.round(Math.max(...zs) - z0), kind: \"fixed\", poly: rel, cas: 0 });\n  });\n  return { win, door, gw, types };\n}"),
                 ("return add(`${pre}|${d.w}|${d.h || 2100}`, pre, { w: d.w,", "return add(`${pre}|${d.w}|${d.h || 2100}|${pre === \"ĀD\" ? (d.stils || \"stikls\") + \"|\" + (d.col || \"\") + \"|\" + (d.colral || \"\") : \"\"}`, pre, { st: d.stils || \"stikls\", col: d.col || null, colral: d.colral || null, cascol: d.cascol || null, w: d.w,")]:
        assert a in cad, 'SBE cad.js (durvju stils): nav atrasts ' + a[:50]
        cad = cad.replace(a, b, 1)
    _i = cad.index('  if (side === "south") v.doors.filter(d => d.entry).forEach(d => {')
    _j = cad.index('  mkQ.forEach(([t, x, z]) => mkTag(t, x, z));', _i)
    cad = cad[:_i] + '  v.doors.filter(d => mmOutDoor(v, d) && winSide(v, d) === side).forEach(d => {   // [MM] visas ārdurvis savā fasādē, ar izvēlēto stilu (d.stils) un krāsu (d.col / d.cascol)\n    const dc = (window.AR && window.AR.win && window.AR.win.casing) ?? 100, a = d.o === "h" ? d.x : d.y, u0 = Math.min(map(a), map(a + d.w)), H = d.h || 2100;\n    const hl = hingeLeft(v, { o: d.o, x: d.x, y: d.y, hinge: d.hinge });\n    mmDoorFace(g, u0, d.w, H, d.stils || "stikls", hl, d.col || colHex(WINC().out, C.ral), d.cascol || colHex(WINC().cas, "#1f2326"), dc);\n    sashSym(g, u0, -H, d.w, H, { turn: hl ? "l" : "r" }, { fill: "none", stroke: "#8c9296", "stroke-width": 7, "stroke-dasharray": "45 30" });\n    reveal(g, u0, u0 + d.w, 0, H);\n    const di = v.doors.indexOf(d);\n    if (MKS && MKS.door[di]) mkQ.push([MKS.door[di], u0 + d.w / 2, 1150]);\n  });\n' + cad[_j:]
    # [MM] slīpais logs: kores virsotne fasādes vidū un apgriešana pie jumta līnijām tagad ir pašā cad.js (gableWins)
    # [MM] AR lapas: mazām mājām fasādes (un plāni) lielākā mērogā 1:75 vai 1:50; līnijas un teksts paliek tāda paša lieluma
    ARFIX = (
        'function arFix(g, k) {\n'
        '  if (!g || k === 1) return;\n'
        '  g.querySelectorAll("*").forEach(e => {\n'
        '    ["stroke-width", "font-size", "letter-spacing"].forEach(a => { const x = e.getAttribute(a); if (x != null && x !== "" && !isNaN(+x)) e.setAttribute(a, (+x * k).toFixed(3)); });\n'
        '    const d = e.getAttribute("stroke-dasharray"); if (d && d !== "none") e.setAttribute("stroke-dasharray", d.split(/[ ,]+/).map(x => (+x * k).toFixed(2)).join(" "));\n'
        '  });\n'
        '}\n'
        'function arScaleFas(v, H) {   // [s, d] lielākais standarta mērogs, kurā abas fasādes ietilpst lapā\n'
        '  const L = v.W + 2 * ROOF.ov, D = v.D + 2 * ROOF.ov;\n'
        '  for (const d of [50, 75]) { const s = 1 / d; if ((L + D) * s <= 315 && H * s <= 120) return [s, d]; }\n'
        '  return [0.01, 100];\n'
        '}\n'
        'function mmSP() {   // palodzes profils (projekts.palodzes_prof): 0 = nav, citādi augstums mm (noklusēti 30)\n'
        '  const c = (window.AR && AR.projekts && AR.projekts.palodzes_prof) || {};\n'
        '  return c.on === false ? 0 : (+c.h > 0 ? +c.h : 30);\n'
        '}\n'
        'function arPlanGeo(v) {   // [MM] kopīgs mērogs un pozīcija lapā 1. stāvam, mansardam un jumta plānam (būvasis sakrīt lapā)\n'
        '  const P = (window.AR && AR.projekts) || {}, A = P.ar || {};\n'
        '  const forced = +(P.arPlanScale || A.planScale || 0);\n'
        '  const custom = !!(P.arPlanCustom || A.planScaleCustom) || (forced > 0 && ![50, 75, 100, 125, 150].includes(forced));\n'
        '  const off = P.arPlanOff || A.planOff || [0, 0], ox = +off[0] || 0, oy = +off[1] || 0;\n'
        '  const OS = P.ov_side || {}, ov0 = ROOF.ov || 0;\n'
        '  const od = q => (!ROOF.hip && OS[q] != null && !isNaN(+OS[q])) ? +OS[q] : ov0;\n'
        '  const parM = !!(ROOF.mono && monoFacade(v, "x").par);\n'
        '  const oN = parM ? 0 : od("north"), oS = parM ? 0 : od("south"), oW = parM ? 0 : od("west"), oE = parM ? 0 : od("east");\n'
        '  const evalAt = d => {\n'
        '    const s = 1 / d, prev = window.AR_PK; window.AR_PK = s === 0.01 ? null : s;\n'
        '    const RG = arRowGeo(), axP = axOffs(v, { axes: true, tags: true });\n'
        '    const rN = Math.max(axP.n, oN + (ROOF.hip ? RG.first + RG.axGap : Math.round(700 * RG.rk) + RG.axGap));\n'
        '    const rS = Math.max(axP.s, oS + Math.round(780 * RG.rk) + 2 * RG.step + RG.axGap);\n'
        '    const rW = Math.max(axP.w, oW + RG.first + RG.step + RG.axGap);\n'
        '    const rE = Math.max(axP.e, oE + RG.first + RG.step + RG.axGap);\n'
        '    const bubPad = 2 * RG.bubR + Math.round(200 * RG.rk);\n'
        '    const mL = rW + bubPad, mR = rE + bubPad, mT = rN + bubPad, mB = rS + bubPad;\n'
        '    window.AR_PK = prev;\n'
        '    return { s, d, mL, mR, mT, mB, totW: (v.W + mL + mR) * s, totH: (v.D + mT + mB) * s, rAx: { n: rN, s: rS, w: rW, e: rE } };\n'
        '  };\n'
        '  let pick = null;\n'
        '  if (forced >= 10 && forced <= 1000) pick = evalAt(forced);\n'
        '  else {\n'
        '    for (const d of [50, 75, 100, 125, 150]) { const q = evalAt(d); if (q.totW <= 268 && q.totH <= 178) { pick = q; break; } }\n'
        '    if (!pick) pick = evalAt(150);\n'
        '  }\n'
        '  const schedX = pick.totW <= 223 ? 252 : Math.min(296, Math.max(252, Math.ceil(23 + pick.totW + 5)));\n'
        '  const wx = Math.max(108, 404 - schedX);\n'
        '  const autoX = 23 + ((schedX - 4 - 23) - pick.totW) / 2 + pick.mL * pick.s;\n'
        '  const autoY = 13 + ((191 - 13) - pick.totH) / 2 + pick.mT * pick.s;\n'
        '  return Object.assign(pick, { custom: !!(forced >= 10 && forced <= 1000 && custom), px: +(autoX + ox).toFixed(2), py: +(autoY + oy).toFixed(2), schedX, wx });\n'
        '}\n'
        'function arScalePlan(v) { const G = arPlanGeo(v); return [G.s, G.d]; }\n')
    n0 = ar.index('function wrap(t, n) {')
    ar = ar[:n0] + ARFIX + ar[n0:]
    for a_, b_ in [
        ('  mebel: "Pirmā stāva plāns ar mēbeļu izvietojumu",\n  jumts: "Jumta plāns",',
         '  mebel: "Pirmā stāva plāns ar mēbeļu izvietojumu",\n  mansards: "Mansarda plāns",\n  jumts: "Jumta plāns",'),
        # [MM] pamatu un komunikāciju plāns kā AR lapa
        # [MM] griezumi virs diviem: 3. un 4. griezums nāk atsevišķā lapā "griez2" (lapu saraksts tiek sinhronizēts ar griezumu skaitu)
        ('  const total = ARC.parts.length, out = [];',
         '  { const ns = (v.sections || []).length, gi = ARC.parts.indexOf("griez"), g2 = ARC.parts.indexOf("griez2");   // [MM] papildu griezumu lapa\n    if (gi >= 0 && ns > 2 && g2 < 0) ARC.parts.splice(gi + 1, 0, "griez2"); else if (ns <= 2 && g2 >= 0) ARC.parts.splice(g2, 1);\n    ARC.parts.forEach(k_ => { const m_ = /^viz(\\d+)$/.exec(k_); if (m_) AR_PARTS[k_] = (((ARC.projekts || {}).ar_vizl || [])[+m_[1] - 1] || {}).n || "Vizualizācijas"; });\n    if (ns > 2) { const q = v.sections.slice(2, 4).map(z => z.n); AR_PARTS.griez2 = q.length > 1 ? `Griezumi ${q[0]}-${q[0]} un ${q[1]}-${q[1]}` : `Griezums ${q[0]}-${q[0]}`; } }\n  const PG_ = arPlanGeo(v), LF_ = typeof V !== "undefined" ? V.find(x => x.id === "A" && x.rev === v.rev + 1) : null;\n  const total = ARC.parts.length, out = [];'),
        ('    if (k === "griez") {\n      const [s1, s2] = v.sections;\n      section(el("g", { "data-block": "sec-2", transform: "translate(52 122) scale(0.01)" }, svg), v, s2);\n      section(el("g", { "data-block": "sec-1", transform: "translate(52 222) scale(0.01)" }, svg), v, s1);',
         '    if (k === "griez" || k === "griez2") {\n      const G2 = k === "griez2", [s1, s2] = G2 ? [v.sections[2], v.sections[3]] : v.sections;\n      if (s2) section(el("g", { "data-block": "sec-" + (G2 ? 4 : 2), transform: "translate(52 122) scale(0.01)" }, svg), v, s2);\n      section(el("g", { "data-block": "sec-" + (G2 ? 3 : 1), transform: `translate(52 ${s2 ? 222 : 172}) scale(0.01)` }, svg), v, s1);'),
        # [MM] vizualizāciju lapas AR komplektā (ARC.parts atslēgas viz1, viz2 …): lapa ar rakstlauku, bildes un tukšas lapas "pievienot attēlu" laukums
        ('    const title = titles[k] || AR_PARTS[k];\n',
         '    const title = titles[k] || AR_PARTS[k];\n'
         '    const vm_ = /^viz(\\d+)$/.exec(k);\n'
         '    if (vm_) {\n'
         '      const vs_ = +vm_[1] - 1, S_ = ((ARC.projekts || {}).ar_vizl || [])[vs_] || {}, por_ = S_.o === "p", W_ = por_ ? 297 : 420, H_ = por_ ? 420 : 297, tm_ = Math.max(10, Math.min(120, +S_.top || 10));\n'
         '      const svg = el("svg", { viewBox: `0 0 ${W_} ${H_}`, class: "a3 vizl", role: "img", "aria-label": S_.n || "Vizualizācijas" });   // [MM] vertikāla/horizontāla lapa, rāmis ar atkāpi no augšas, rakstlauks apakšā labajā stūrī\n'
         '      el("rect", { width: W_, height: H_, fill: "#fff" }, svg); el("rect", { x: 20, y: tm_, width: W_ - 30, height: H_ - tm_ - 10, fill: "none", stroke: C.ink, "stroke-width": .5 }, svg);\n'
         '      arTitle(svg, S_.n || "Vizualizācijas", arNo(k), total, "-"); if (por_) svg.querySelector("[data-block=title]").setAttribute("transform", `translate(${W_ - 10 - 185} ${H_ - 10 - 44})`);\n'
         '      svg.dataset.part = "viz"; svg.dataset.vs = String(vs_);\n'
         '      (S_.im || []).forEach((q, i) => { const g = el("g", { class: "vimg", "data-i": i, transform: `rotate(${q.r || 0} ${q.x + q.w / 2} ${q.y + q.h / 2})` }, svg); el("image", { href: q.src, x: q.x, y: q.y, width: q.w, height: q.h, preserveAspectRatio: "none" }, g); });\n'
         '      if (!(S_.im || []).length) { const g = el("g", { "data-vadd": vs_, style: "cursor:pointer" }, svg); const cx_ = W_ / 2, cy_ = (tm_ + H_ - 10) / 2; el("rect", { x: cx_ - 90, y: cy_ - 50, width: 180, height: 100, rx: 3, fill: "#f6f7f8", stroke: "#2266d8", "stroke-width": .5, "stroke-dasharray": "3 2" }, g); T_(g, cx_, cy_ - 2, "+ Pievienot attēlu", { a: "middle", fs: 6, fw: 600 }); T_(g, cx_, cy_ + 10, "klikšķis vai Ctrl+V", { a: "middle", fs: 3.6 }); }\n'
         '      out.push(svg); return;\n'
         '    }\n'),
        ('const r = 300, ar = 1.414 * r, d = s.look, sheet = arNo("griez");',
         'const r = 300, ar = 1.414 * r, d = s.look, sheet = (si >= 2 && arNo("griez2")) || arNo("griez");'),
        ('    if (k === "plan" || k === "mebel") {',
         '    if (/^pam\\d$/.test(k)) { out.push(pamArSheet(v, k, sc => sheet(k, title, sc))); return; }\n'
         '    if (k === "mansards") {\n'
         '      if (!LF_) return;\n'
         '      window.AR_PK = PG_.s === 0.01 ? null : PG_.s; window.AR_PD = PG_.d; window.MM_SCALE = PG_.d; window.MM_SCALE_CUSTOM = !!PG_.custom; window.AR_PGEO = PG_;\n'
         '      const svg = planSheet(LF_, { sheetEl: sheet(k, title, "1:" + PG_.d), furniture: true, tags: false, wallTags: false, wallLegend: false, sections: false, symbols: false, notes: arNotes(["Mansarda stāva plāns.", "Izmēri līdz konstrukcijas virsmai."]), markTables: false, heading: "MANSARDA PLĀNS", tag: "-mansards", planGeo: PG_, isLoft: true });\n'
         '      window.AR_PK = null; window.AR_PD = 100; window.MM_SCALE = 100; window.MM_SCALE_CUSTOM = false; window.AR_PGEO = null;\n'
         '      out.push(svg); return;\n'
         '    }\n'
         '    if (k === "plan" || k === "mebel") {'),
        ('      const svg = planSheet(v, { sheetEl: sheet(k, title, "1:100"),',
         '      window.AR_PK = PG_.s === 0.01 ? null : PG_.s; window.AR_PD = PG_.d; window.MM_SCALE = PG_.d; window.MM_SCALE_CUSTOM = !!PG_.custom; window.AR_PGEO = PG_;\n      const svg = planSheet(v, { sheetEl: sheet(k, title, "1:" + PG_.d), planGeo: PG_,'),
        ('      out.push(svg); return;\n    }\n    const svg = sheet(k, title, k === "mezgli"',
         '      window.AR_PK = null; window.AR_PD = 100; window.MM_SCALE = 100; window.MM_SCALE_CUSTOM = false; window.AR_PGEO = null;\n      out.push(svg); return;\n    }\n    const [fs_, fd_] = (k === "fas1" || k === "fas2") ? arScaleFas(v, H) : [0.01, 100];\n    const svg = sheet(k, title, k === "jumts" ? "1:" + PG_.d : (k === "fas1" || k === "fas2") ? "1:" + fd_ : k === "mezgli"'),
        ('    if (k === "jumts") {\n      roofPlan(el("g", { transform: "translate(57 50) scale(0.01)" }, svg), v);\n      sheetHeading(svg, 26, 197, 199, "JUMTA PLĀNS");',
         '    if (k === "jumts") {\n      window.AR_PK = PG_.s === 0.01 ? null : PG_.s; window.AR_PD = PG_.d; window.MM_SCALE = PG_.d; window.MM_SCALE_CUSTOM = !!PG_.custom; window.AR_PGEO = PG_;\n      const rg_ = el("g", { "data-ar-plan": "1", transform: `translate(${PG_.px} ${PG_.py}) scale(${PG_.s})` }, svg);\n      roofPlan(rg_, v); if (PG_.s !== 0.01) arFix(rg_, Math.min(1.15, 0.01 / PG_.s));\n      sheetHeading(svg, 26, 197, 199, "JUMTA PLĀNS");\n      window.AR_PK = null; window.AR_PD = 100; window.MM_SCALE = 100; window.MM_SCALE_CUSTOM = false; window.AR_PGEO = null;'),
        ('      notesBlock(svg, 252, 22, 152, [notes[0], UNITS, ...notes.slice(1)]);',
         '      notesBlock(svg, PG_.schedX, 22, PG_.wx, [notes[0], UNITS, ...notes.slice(1)]);'),
        ('      elevation(el("g", { "data-block": "elev-" + a, transform: `translate(52 150) scale(0.01)` }, svg), v, a, { levels: true, title: `FASĀDE ASĪS ${sideAxes(v, a)}` });\n'
         '      elevation(el("g", { "data-block": "elev-" + b, transform: `translate(266 150) scale(0.01)` }, svg), v, b, { levels: true, title: `FASĀDE ASĪS ${sideAxes(v, b)}` });\n',
         '      { const La = v.W + 2 * ROOF.ov, Lb = v.D + 2 * ROOF.ov, wa = (k === "fas1" ? v.D : v.D) , xa = 40 + ROOF.ov * fs_, xb = Math.min(266, xa + La * fs_ + 60 + ROOF.ov * fs_);\n'
         '        const aLen = (a === "south" || a === "north") ? La : Lb, bLen = (b === "south" || b === "north") ? La : Lb; void wa; void bLen;\n'
         '        const x1 = fs_ === 0.01 ? 52 : 62 + ROOF.ov * fs_, x2 = fs_ === 0.01 ? 266 : Math.min(266, x1 + aLen * fs_ + 70);\n'
         '        const gy_ = fs_ === 0.01 ? 150 : Math.min(150, 174.5 - 2450 * fs_);   // nosaukums paliek tajā pašā vietā lapā\n        window.AR_K = 0.01 / fs_; window.MM_SCALE = fd_; window.MM_SCALE_CUSTOM = false;\n'
         '        const ga = el("g", { "data-block": "elev-" + a, transform: `translate(${x1} ${gy_}) scale(${fs_})` }, svg); elevation(ga, v, a, { levels: true, title: `FASĀDE ASĪS ${sideAxes(v, a)}` }); arFix(ga, 0.01 / fs_);\n'
         '        const gb = el("g", { "data-block": "elev-" + b, transform: `translate(${x2} ${gy_}) scale(${fs_})` }, svg); elevation(gb, v, b, { levels: true, title: `FASĀDE ASĪS ${sideAxes(v, b)}` }); arFix(gb, 0.01 / fs_);\n'
         '        window.AR_K = 1; window.MM_SCALE = 100; void xa; void xb; }\n'),
        # [MM] logu iestatījums: palodzes profils (ir/nav, augstums) montāžas mezglā un specifikācijā
        ('const f0 = studA + 14, f1 = f0 + 82, jb = kind === "sill" ? 50 : 20;',
         'const SP = kind === "sill" ? mmSP() : 0, f0 = studA + 14, f1 = f0 + 82, jb = kind === "sill" ? 20 + SP : 20; DET_ITEMS[4] = "Palodzes profils " + mmSP() + " mm";'),
        ('if (kind === "sill") poly([[f0, -20], [f1, -20], [f1, -50], [f0, -50]], { fill: "#dfe3e6" });',
         'if (kind === "sill" && SP) poly([[f0, -20], [f1, -20], [f1, -20 - SP], [f0, -20 - SP]], { fill: "#dfe3e6" });'),
        ('pl([[f0 + 6, -50], [-45, -26], [-45, 2]], { "stroke-width": .45 });',
         'pl([[f0 + 6, -20 - SP], [-45, -26], [-45, 2]], { "stroke-width": .45 });'),
        ('...(kind === "sill" ? [[DET_ITEMS[4], (f0 + f1) / 2, -35], [DET_ITEMS[5], -20, -26], [DET_ITEMS[6], Wt - 10, -12]]',
         '...(kind === "sill" ? [...(SP ? [[DET_ITEMS[4], (f0 + f1) / 2, -20 - SP / 2]] : []), [DET_ITEMS[5], -20, -26], [DET_ITEMS[6], Wt - 10, -12]]'),
        ('${r.sill ? "" : ", līdz grīdai"}.`, cas: r.cas,',
         '${r.sill ? (mmSP() ? ", palodzes profils " + mmSP() + " mm" : ", bez palodzes profila") : ", līdz grīdai"}.`, cas: r.cas,'),
        # [MM] griezuma noformējums: s.fill = aizpildīta krāsa (bez slāņiem), s.layers !== false = visi pīrāga slāņi, s.layers === false = vienkāršs; data-sec-el/li ļauj redaktorā uzklikšķināt uz slāņa
        ('  if (ARC.floor && ARC.floor.foundation === "stabi") ROOF.floorT = ARC.floor.floorT ?? (LAYERS("G1") ? LAYERS("G1").layers.reduce((s, l) => s + l[1], 0) : 300);',
         '  if (ARC.floor && ARC.floor.foundation === "stabi") ROOF.floorT = ARC.floor.floorT ?? (LAYERS("G1") ? LAYERS("G1").layers.filter(l => l[2] !== "n").reduce((s, l) => s + (+l[1] || 0), 0) : 300);'),
        ('  if (LAYERS("J1")) ROOF.th = LAYERS("J1").layers.reduce((s, l) => s + l[1], 0);',
         '  if (LAYERS("J1")) ROOF.th = LAYERS("J1").layers.filter(l => l[2] !== "n").reduce((s, l) => s + (+l[1] || 0), 0);'),
        ('  const flT = fl.reduce((a, l) => a + l[1], 0), pl = ROOF.plinth;',
         '  const flT = fl.filter(l => l[2] !== "n").reduce((a, l) => a + (+l[1] || 0), 0), pl = ROOF.plinth, S1T = ((LAYERS("S1") && LAYERS("S1").layers) || []).filter(l => l[2] !== "n").reduce((a, l) => a + (+l[1] || 0), 0) || T;'),
        ('  const g = el("g", {}, parent), span = s.o === "v" ? v.D : v.W, ov = ROOF.ov, { eEdge, thV, ridgeTop } = roofGeo(v);',
         '  const g = el("g", {}, parent), span = s.o === "v" ? v.D : v.W, ov = ROOF.ov, { eEdge, thV, ridgeTop } = roofGeo(v), SF = s.fill || null, SL = !SF && s.layers !== false;\n'
         '  const P1_DEF = [["OSB 22", 22, "o"], ["C24 sijas 45x195, minerālvate", 195, "i"], ["C24 latojums 45x45 instalācijas slānis", 45, "a"], ["Ģipškartons", 13, "k"]];\n'
         '  const secWallId = w => { const wt = ((window.AR && AR.projekts && AR.projekts.wall_types) || []).find(q => Math.abs((q.layers || []).filter(l => l[2] !== "n").reduce((a, l) => a + (+l[1] || 0), 0) - w) < 2); return wt ? wt.id : "S2"; };\n'
         '  const secLayers = (tg, id, x, y, w, h, vert, rev) => {\n'
         '    const allL = (LAYERS(id) && LAYERS(id).layers) || (id === "P1" ? P1_DEF : []);\n'
         '    const raw = allL.map((l, oi) => [l[0], l[1], l[2] || "", oi]).filter(l => l[2] !== "n");\n'
         '    const tot = raw.reduce((a, l) => a + (+l[1] || 0), 0);\n'
         '    if (!raw.length || tot <= 0) { el("rect", { x, y, width: w, height: h, fill: "#fff", stroke: C.thin, "stroke-width": 4 }, tg); return; }\n'
         '    const scT = (vert ? w : h) / tot, L = rev ? raw.slice().reverse() : raw, membs = []; let acc = 0;\n'
         '    L.forEach(([nm, t0, f, oi]) => {\n'
         '      const th = (+t0 || 0) * scT, mk = markOf(nm);\n'
         '      if (th <= 0.6 || f.includes("m")) { membs.push([acc + th / 2, f, mk, oi]); acc += th; return; }\n'
         '      const lx = vert ? x + acc : x, ly = vert ? y : y + acc, lw = vert ? th : w, lh = vert ? h : th;\n'
         '      const lg = el("g", { "data-sec-li": oi }, tg);\n'
         '      el("rect", { x: lx, y: ly, width: lw, height: lh, fill: f.includes("c") ? "url(#concrete)" : "#fff", stroke: C.thin, "stroke-width": 4 }, lg);\n'
         '      if (f.includes("i") || /[holk]/.test(f)) {\n'
         '        const lcid = "sl-" + Math.random().toString(36).slice(2, 8);\n'
         '        el("rect", { x: lx, y: ly, width: lw, height: lh }, el("clipPath", { id: lcid }, lg));\n'
         '        if (f.includes("i")) el("path", { d: vert ? loops(lx, ly, 0, 1, 1, 0, lh, lw) : loops(lx, ly, 1, 0, 0, 1, lw, lh), ...INS, "stroke-width": 5, "clip-path": `url(#${lcid})` }, lg);\n'
         '        if (/[holk]/.test(f)) hatchBox(lg, lx, ly, lw, lh, f, 0.025, lcid);\n'
         '      }\n'
         '      if (mk) membs.push([acc + th / 2, f, mk, oi]);\n'
         '      acc += th;\n'
         '    });\n'
         '    membs.forEach(([pos, f, ov, oi]) => {\n'
         '      const m = ov || MEMB[f[1]] || { stroke: "#1f6fd1", dash: [3, 1.2] };\n'
         '      el("line", { "data-sec-li": oi, x1: vert ? x + pos : x, y1: vert ? y : y + pos, x2: vert ? x + pos : x + w, y2: vert ? y + h : y + pos, stroke: m.stroke, "stroke-width": 7, ...(m.dash ? { "stroke-dasharray": "80 40" } : {}) }, tg);\n'
         '    });\n'
         '  };'),
        ('  bld.forEach(([p, q]) => el("rect", { x: p, y: 0, width: q - p, height: flT, fill: fl.some(l => (l[2] || "").includes("c")) ? "url(#concrete)" : "#fff", stroke: C.ink, "stroke-width": 14 }, g));',
         '  const gG1 = el("g", { "data-sec-el": "G1" }, g);\n'
         '  bld.forEach(([p, q]) => {\n'
         '    if (SF) el("rect", { x: p, y: 0, width: q - p, height: flT, fill: SF, stroke: C.ink, "stroke-width": 14 }, gG1);\n'
         '    else if (SL) { secLayers(gG1, "G1", p, 0, q - p, flT, false, false); el("rect", { x: p, y: 0, width: q - p, height: flT, fill: "none", stroke: C.ink, "stroke-width": 14 }, gG1); }\n'
         '    else el("rect", { x: p, y: 0, width: q - p, height: flT, fill: fl.some(l => (l[2] || "").includes("c")) ? "url(#concrete)" : "#fff", stroke: C.ink, "stroke-width": 14 }, gG1);\n'
         '  });'),
        ('  let z = 0; fl.forEach(([n, th, f = ""]) => { if (f.includes("i")) el("rect", { x: 0, y: z, width: span, height: th, fill: "#fff", stroke: C.ink, "stroke-width": 6 }, fg), el("path", { d: loops(0, z, 1, 0, 0, 1, span, th), ...INS, "stroke-width": 5 }, fg); z += th; el("line", { x1: 0, y1: z, x2: span, y2: z, stroke: C.ink, "stroke-width": 5 }, fg); });',
         '  if (!SF && !SL) { let z = 0; fl.forEach(([n, th, f = ""]) => { if (f.includes("i")) el("rect", { x: 0, y: z, width: span, height: th, fill: "#fff", stroke: C.ink, "stroke-width": 6 }, fg), el("path", { d: loops(0, z, 1, 0, 0, 1, span, th), ...INS, "stroke-width": 5 }, fg); z += th; el("line", { x1: 0, y1: z, x2: span, y2: z, stroke: C.ink, "stroke-width": 5 }, fg); }); }'),
        ('  const insShape = (pts, ...bands) => {\n'
         '    const id = "si-" + Math.random().toString(36).slice(2, 8);\n'
         '    el("polygon", { points: pts }, el("clipPath", { id }, g));\n'
         '    el("polygon", { points: pts, fill: "#fff", stroke: C.ink, "stroke-width": 14 }, g);\n'
         '    bands.forEach(b => el("path", { d: loops(...b), ...INS, "stroke-width": 5, "clip-path": `url(#${id})` }, g));\n'
         '  };\n'
         '  const insRect = (x, y, w, h) => insShape([P(x, -y), P(x + w, -y), P(x + w, -y - h), P(x, -y - h)].join(" "), [x, y, 0, 1, 1, 0, h, w]);',
         '  const insShape = (pts, ...bands) => {\n'
         '    const rg = el("g", { "data-sec-el": "J1" }, g), id = "si-" + Math.random().toString(36).slice(2, 8);\n'
         '    el("polygon", { points: pts }, el("clipPath", { id }, rg));\n'
         '    el("polygon", { points: pts, fill: SF || "#fff", stroke: "none" }, rg);\n'
         '    if (SL) {\n'
         '      const cg = el("g", { "clip-path": `url(#${id})` }, rg), split = bands.length === 2 && !MS && !ROOF.hip;\n'
         '      bands.forEach(([bx, by, ux, uy, nx, ny, bL, bTh], bi) => {\n'
         '        let host = cg;\n'
         '        if (split) { const hid = "sh-" + Math.random().toString(36).slice(2, 8); el("rect", { x: bi ? span / 2 : -ov - 2000, y: -ridgeTop - 2000, width: span / 2 + ov + 2000, height: ridgeTop + 4000 }, el("clipPath", { id: hid }, cg)); host = el("g", { "clip-path": `url(#${hid})` }, cg); }\n'
         '        secLayers(el("g", { transform: `matrix(${ux} ${uy} ${nx} ${ny} ${bx} ${by})` }, host), "J1", 0, 0, bL, bTh, false, ny < 0);\n'
         '      });\n'
         '    } else if (!SF) bands.forEach(b => el("path", { d: loops(...b), ...INS, "stroke-width": 5, "clip-path": `url(#${id})` }, rg));\n'
         '    el("polygon", { points: pts, fill: "none", stroke: C.ink, "stroke-width": 14 }, rg);\n'
         '  };\n'
         '  const insRect = (x, y, w, h, elId = "S1", rev = false) => {\n'
         '    const wg = el("g", { "data-sec-el": elId }, g);\n'
         '    if (SF) { el("rect", { x, y, width: w, height: h, fill: SF, stroke: C.ink, "stroke-width": 14 }, wg); return; }\n'
         '    if (SL) { secLayers(wg, elId, x, y, w, h, true, !!rev); el("rect", { x, y, width: w, height: h, fill: "none", stroke: C.ink, "stroke-width": 14 }, wg); return; }\n'
         '    const id = "sr-" + Math.random().toString(36).slice(2, 8);\n'
         '    el("rect", { x, y, width: w, height: h }, el("clipPath", { id }, wg));\n'
         '    el("rect", { x, y, width: w, height: h, fill: "#fff", stroke: C.ink, "stroke-width": 14 }, wg);\n'
         '    el("path", { d: loops(x, y, 0, 1, 1, 0, h, w), ...INS, "stroke-width": 5, "clip-path": `url(#${id})` }, wg);\n'
         '  };'),
        ('if (s.o === "h") [[0, T], [span - T, span]].forEach(([u0, u1]) => { const zt = mzAt((u0 + u1) / 2); insRect(u0, -zt, u1 - u0, zt); });',
         'if (s.o === "h") [[0, S1T], [span - S1T, span]].forEach(([u0, u1], wi) => { const zt = mzAt((u0 + u1) / 2); insRect(u0, -zt, u1 - u0, zt, "S1", wi > 0); });'),
        ('[[0, T], [span - T, span]].forEach(([u0, u1]) => insRect(u0, -ROOF.eave, u1 - u0, ROOF.eave));',
         '[[0, S1T], [span - S1T, span]].forEach(([u0, u1], wi) => insRect(u0, -ROOF.eave, u1 - u0, ROOF.eave, "S1", wi > 0));'),
        ('[[0, T], [span - T, span]].forEach(([u0, u1]) => insRect(u0, -zb, u1 - u0, zb));',
         '[[0, S1T], [span - S1T, span]].forEach(([u0, u1], wi) => insRect(u0, -zb, u1 - u0, zb, "S1", wi > 0));'),
        ('    insRect(a, -top, b - a, top);',
         '    { const a2 = outer && a < 1 ? 0 : (outer && b > span - 1 ? span - S1T : a), b2 = outer && a < 1 ? S1T : (outer && b > span - 1 ? span : b); insRect(a2, -top, b2 - a2, top, outer ? "S1" : secWallId(b - a), outer && !(a < 1 || !inB(a - 30))); }'),
        ('  (MS ? [ridgeTop, ...(mProf && !MS.par ? [MS.hi] : []), MS.lo, CEIL, 0, -pl] : [ridgeTop, ROOF.eave, CEIL, 0, -pl]).forEach(zz => lvl(zz, lv(Math.round(zz))));',
         '  const zC = MS && MS.par ? Math.round(MS.lo - MS.th) : CEIL;\n'
         '  (MS ? [ridgeTop, ...(mProf && !MS.par ? [MS.hi] : []), MS.lo, zC, 0, -pl] : [ridgeTop, ROOF.eave, CEIL, 0, -pl]).forEach(zz => lvl(zz, lv(Math.round(zz))));'),
        ('  chainCad(el("g", { transform: `translate(${span + ov + 900} 0)` }, g), [pl, 0, -CEIL, -ROOF.eave, -Math.round(ridgeTop)], "y", 0);',
         '  chainCad(el("g", { transform: `translate(${span + ov + 900} 0)` }, g), [pl, 0, -zC, -ROOF.eave, -Math.round(ridgeTop)], "y", 0);'),
        # [MM] starpstāvu pārseguma pīrāgs griezumā: slāņi virs istabām un starpsienām (agrāk plāna līnija); slāņi no ARC.layers.P1 vai noklusētie
        ('  // ceilings in rooms that are not open to the roof; room names\n  iv.forEach(c => {\n    if (!open(c.i)) el("rect", { x: c.a, y: -CEIL - 60, width: c.b - c.a, height: 60, fill: "#d9d9d6", stroke: C.ink, "stroke-width": 8 }, g);\n',
         '  const P1 = (LAYERS("P1") || { layers: P1_DEF }).layers.filter(l => l[2] !== "n" && l[1] > 0), P1T = P1.reduce((a, l) => a + l[1], 0);\n'
         '  { const sl = []; iv.forEach(c => { if (open(c.i)) return; const l = sl[sl.length - 1]; if (l && c.a - l.b < 400) l.b = c.b; else sl.push({ a: c.a, b: c.b }); });   // blakus istabas savieno pāri starpsienas augšai\n'
         '    sl.forEach(c => { bld.forEach(([p, q]) => { if (c.a >= p - 1 && c.a - p < 400) c.a = p; if (c.b <= q + 1 && q - c.b < 400) c.b = q; });\n'
         '      const pg = el("g", { "data-sec-el": "P1" }, g), yTop = -CEIL - P1T;\n'
         '      if (SF) el("rect", { x: c.a, y: yTop, width: c.b - c.a, height: P1T, fill: SF, stroke: C.ink, "stroke-width": 12 }, pg);\n'
         '      else if (SL) { secLayers(pg, "P1", c.a, yTop, c.b - c.a, P1T, false, false); el("rect", { x: c.a, y: yTop, width: c.b - c.a, height: P1T, fill: "none", stroke: C.ink, "stroke-width": 12 }, pg); }\n'
         '      else { const cid = "p1-" + Math.random().toString(36).slice(2, 8); el("rect", { x: c.a, y: yTop, width: c.b - c.a, height: P1T }, el("clipPath", { id: cid }, pg)); el("rect", { x: c.a, y: yTop, width: c.b - c.a, height: P1T, fill: "#fff", stroke: C.ink, "stroke-width": 12 }, pg); el("path", { d: loops(c.a, yTop, 1, 0, 0, 1, c.b - c.a, P1T), ...INS, "stroke-width": 5, "clip-path": `url(#${cid})` }, pg); }\n'
         '    }); }\n'
         '  // ceilings in rooms that are not open to the roof; room names\n  iv.forEach(c => {\n'),
    ]:
        assert a_ in ar, 'SBE ar.js: nav atrasts ' + a_[:50]
        ar = ar.replace(a_, b_, 1)
    # [MM] griezuma augstuma atzīmes un mēri ir klikšķināmi redaktorā (EZIZ 2026-12-30): data-sech = ko maina, data-z = līmenis, data-base = mēra apakša
    for a_, b_ in [
        ('  (MS ? [ridgeTop, ...(mProf && !MS.par ? [MS.hi] : []), MS.lo, zC, 0, -pl] : [ridgeTop, ROOF.eave, CEIL, 0, -pl]).forEach(zz => lvl(zz, lv(Math.round(zz))));',
         '  const sk_ = zz => !zz ? null : zz === -pl ? (((window.AR && AR.projekts) || {}).pamati === "platne" ? null : "pl") : zz === zC ? (MS && MS.par ? "lo" : "ceil") : zz === ridgeTop ? (MS && MS.par ? "hi" : "kore") : MS ? (zz === MS.hi ? "hi" : zz === MS.lo ? "lo" : null) : zz === ROOF.eave ? "eave" : null;\n'
         '  (MS ? [ridgeTop, ...(mProf && !MS.par ? [MS.hi] : []), MS.lo, zC, 0, -pl] : [ridgeTop, ROOF.eave, CEIL, 0, -pl]).forEach(zz => { const n0 = g.childNodes.length, k_ = sk_(zz); lvl(zz, lv(Math.round(zz)));\n'
         '    if (k_) { const w_ = el("g", { "data-sech": k_, "data-z": Math.round(zz), style: "cursor:pointer" }, g); [...g.childNodes].slice(n0, -1).forEach(c => w_.appendChild(c));'
         '      const b_ = w_.querySelector("text").getBBox(); el("rect", { x: b_.x - 40, y: b_.y - 20, width: b_.width + 260, height: b_.height + 40, fill: "transparent" }, w_); } });'),
        ('  chainCad(el("g", { transform: `translate(${span + ov + 900} 0)` }, g), [pl, 0, -zC, -ROOF.eave, -Math.round(ridgeTop)], "y", 0);',
         '  const ch_ = el("g", { transform: `translate(${span + ov + 900} 0)` }, g);\n'
         '  chainCad(ch_, [pl, 0, -zC, -ROOF.eave, -Math.round(ridgeTop)], "y", 0);\n'
         '  { const P_ = [...new Set([pl, 0, -zC, -ROOF.eave, -Math.round(ridgeTop)].map(Math.round))].sort((a, b) => a - b), T2_ = [...ch_.querySelectorAll("text")];\n'
         '    P_.slice(0, -1).forEach((a, i) => { const b = P_[i + 1], y = b - a < 200 ? (i === 0 ? P_[0] - 260 : b + 260) : (a + b) / 2, t = T2_.find(q => Math.abs(+q.getAttribute("y") - y) < 1);\n'
         '      const k_ = b > 0 ? sk_(-b) : sk_(-a);\n'
         '      if (t && k_) { t.setAttribute("data-sech", k_); t.setAttribute("data-z", b > 0 ? -b : -a); t.setAttribute("data-base", b > 0 ? 0 : -b); t.setAttribute("style", "cursor:pointer"); } }); }'),
    ]:
        assert a_ in ar, a_
        ar = ar.replace(a_, b_, 1)
    # [MM] durvju specifikācijā ārdurvis tādā pašā stilā kā fasādē (d.stils), apraksts pēc stila
    for a_, b_ in [
        ('''    if (door === "ĀD") {
      R(x - W / 2, y - H, W, H, { fill: C.ral, "stroke-width": .12 });   // frame / casing in the door colour
      R(x0, top, lw, H - f, { fill: C.ral });
      // as on the facade: narrow glass strip on the hinge side, long bar handle opposite
      R(left ? x0 + 120 * sc : x0 + lw - 280 * sc, y - 1950 * sc, 160 * sc, 1800 * sc, { fill: "url(#glass)" });
      R(left ? x0 + lw - 260 * sc : x0 + 220 * sc, y - 1600 * sc, 40 * sc, 1100 * sc, { fill: "#b9bcbe", "stroke-width": .1 });
    } else {''',
         '''    if (door === "ĀD") {
      const C_ = window.mmDoorCols ? window.mmDoorCols(window.__DC) : { leaf: C.ral, cas: C.ral };
      window.mmDoorFace(el("g", { transform: `translate(${x - W / 2} ${y}) scale(${sc})` }, g), 0, w, h, kind || "stikls", left, C_.leaf, C_.cas, 0);   // [MM] tas pats zīmējums un krāsa kā fasādē
    } else {'''),
        ('      if (ri === 2) openingView(g, cx, yy + rh - 3, c.w, c.h, c.kind, c.door, sc, c.hl, c.panes && mirrorPanes(c.panes), c.cas);', '      if (ri === 2 && c.poly) window.mmGwView(g, cx, yy + rh - 3, c, sc);\n      else if (ri === 2) { window.__DC = c.door ? { col: c.col, cascol: c.cascol } : null; try { openingView(g, cx, yy + rh - 3, c.w, c.h, c.door ? c.st : c.kind, c.door, sc, c.hl, c.panes && mirrorPanes(c.panes), c.cas); } finally { window.__DC = null; } }'),
        ('      const wins = mk.types.filter(r => r.mark[0] === "L").map(r => {', '      const wins = mk.types.filter(r => r.mark[0] === "L" && !r.gw).map(r => {'),
        ('      (v.gableWins || []).length && wins.push({ mark: `L-${wins.length + 1}`, n: v.gableWins.length, w: v.gableWins[0].u1 - v.gableWins[0].u0, h: 1500, kind: "fixed", desc: `Stikla pakešu logs, ${w.mat || "PVC"} konstrukcija, neverams, augšmala pa jumta slīpumu (frontonā).`,',
         '      mk.types.filter(r => r.gw).forEach(r => wins.push({ mark: r.mark, n: r.n, w: r.w, h: r.h, kind: r.kind, poly: r.poly, panes: r.panes, desc: r.poly ? `Stikla pakešu logs, ${w.mat || "PVC"} konstrukcija, neverams, augšmala pa jumta slīpumu (frontonā).` : `Stikla pakešu logs, ${w.mat || "PVC"} konstrukcija, ${KD[r.kind] || "gāžamais"}, mansarda gala sienā.`, cas: (w.casing || 0), color: WINC().inn === WINC().out ? WINC().out : `ārā ${WINC().out}, iekšā ${WINC().inn}`, u: `${w.uw || "0,9"} W/m²K` }));\n      false && wins.push({'),

        ('door: r.mark.split("-")[0], desc: r.mark[0] === "Ā" ? `Ārdurvis, ${w.doorMat || "koka-alumīnija"} konstrukcija, ar stikla paketi, siltinātas, ar garo rokturi.`',
         'door: r.mark.split("-")[0], st: r.st, col: r.col, cascol: r.cascol, desc: r.mark[0] === "Ā" ? `Ārdurvis, ${w.doorMat || "koka-alumīnija"} konstrukcija, ${({ metals: "pilna metāla vērtne, siltinātas, melns rokturis ar rozetēm", dekors: "vērtne ar stikla spraugām, siltinātas, garais rokturis", metlogs: "metāla vērtne ar šauru stikla logu, siltinātas, melns rokturis ar rozetēm", bezramis: "bezrāmja, slēptā kārba, siltinātas, smalks rokturis" })[r.st] || "ar stikla paketi, siltinātas, ar garo rokturi"}.`'),
        ('color: r.mark[0] === "Ā" ? (w.color || "RAL 7016") :',
         'color: r.mark[0] === "Ā" ? (r.colral || (r.col && window.mmNearRal ? window.mmNearRal(r.col) : r.col) || WINC().out || w.color || "RAL 7016") :'),
    ]:
        assert a_ in ar, 'SBE ar.js (durvju stils): nav atrasts ' + a_[:50]
        ar = ar.replace(a_, b_, 1)
    # [MM] slīpā loga izmēri specifikācijas rindā: pilnais augstums, līdz lūzumam, augšējā daļa, leņķis
    a_ = '`${c.w}*${c.h}(h)`, `${c.w - 20}*${c.h - (isDoor ? 20 : 50)}(h)`'
    assert a_ in ar, 'SBE ar.js: loga izmēru rinda'
    ar = ar.replace(a_, '`${c.w}*${c.h}(h)`, c.poly && window.mmGwSize ? window.mmGwSize(c) : `${c.w - 20}*${c.h - (isDoor ? 20 : 50)}(h)`', 1)
    a_ = 'else T_(g, cx, yy + rh / 2 + 1, v, { fs: ri === 0 ? 2.6 : 2.3, fw: ri === 0 ? 600 : 400, a: "middle" });'
    assert a_ in ar, 'SBE ar.js: specifikācijas fonts'
    ar = ar.replace(a_, 'else T_(g, cx, yy + rh / 2 + 1, v, { fs: ri === 0 ? 2.6 : (ri === 4 && c.poly ? 1.5 : 2.3), fw: ri === 0 ? 600 : 400, a: "middle" });', 1)
    # [MM] materiālu leģenda: twoCols var būt skaitlis = rindu skaits kolonnā (lai kolonnu skaits ietilptu lapas platumā)
    a_ = 'const yy = twoCols ? 7 + (i % 3) * 11 : 6 + i * 11, xx = twoCols ? Math.floor(i / 3) * 78 : 0;'
    assert a_ in ar, 'SBE ar.js: materials rindas'
    ar = ar.replace(a_, 'const RR = typeof twoCols === "number" ? twoCols : 3, yy = twoCols ? 7 + (i % RR) * 11 : 6 + i * 11, xx = twoCols ? Math.floor(i / RR) * 78 : 0;', 1)
    # [MM] AR fasāžu lapa: materiālu leģenda tā pati, kas Skicē (mmMatList: projekta toņi, cokols, logi, redaktora spaiņa toņi), nevis fiksētais saraksts
    a_ = '      materials(svg, 30, 196, false);'
    assert a_ in ar, 'SBE ar.js: fasāžu materiāli'
    ar = ar.replace(a_, '      { const keep_ = ARC.materials; let n_ = 0; try { ARC.materials = mmMatList("lv"); n_ = ARC.materials.length; } catch (e) { ARC.materials = keep_; }\n        window.AR_MATC = n_ > 8 ? 2 : 1; materials(svg, 30, 196, n_ > 8 ? Math.ceil(n_ / 2) : false); ARC.materials = keep_; }', 1)
    a_ = '      notesBlock(svg, 118, 196, 100, [...arNotes([]).slice(0, 2), "Fasāžu materiālu krāsu toņus'
    assert a_ in ar, 'SBE ar.js: fasāžu piezīmes'
    ar = ar.replace(a_, '      notesBlock(svg, window.AR_MATC > 1 ? 196 : 118, 196, window.AR_MATC > 1 ? 80 : 100, [...arNotes([]).slice(0, 2), "Fasāžu materiālu krāsu toņus', 1)
    # [MM] piezīmju bloks: notes_off piezīmes netiek zīmētas, katra piezīme ir grupa ar data-note
    a_ = '  notes.forEach((t, i) => {\n    const lines = wrap(t, Math.floor(w / 1.18));\n    T_(g, 0, yy, `${i + 1}.`, { fs: 2.4, fill: "#333" });\n    lines.forEach((l, j) => T_(g, 5, yy + j * 3.6, l, { fs: 2.4, fill: "#333" }));'
    assert a_ in ar, 'SBE ar.js: nav atrasts notesBlock'
    ar = ar.replace(a_, '  const _noff = (window.AR && AR.projekts && AR.projekts.notes_off) || [];\n  notes.filter(t => title !== "PIEZĪMES" || !_noff.includes(t)).forEach((t, i) => {\n    const lines = wrap(t, Math.floor(w / 1.18)), gn = el("g", title === "PIEZĪMES" ? { "data-note": t } : {}, g);\n    T_(gn, 0, yy, `${i + 1}.`, { fs: 2.4, fill: "#333" });\n    lines.forEach((l, j) => T_(gn, 5, yy + j * 3.6, l, { fs: 2.4, fill: "#333" }));', 1)
    # [MM] slānis ar veidu "n" (piem. pretgrauzēju barjera latojumā) neskaita kopējā biezumā: lapā biezums 0, mm nosaukumā
    a_ = 'const LAYERS = k => (ARC && ARC.layers && ARC.layers[k]) || null;'
    assert a_ in ar, 'SBE ar.js: nav atrasts LAYERS'
    ar = ar.replace(a_, 'const LAYERS = k => { const s = (ARC && ARC.layers && ARC.layers[k]) || null; return s && s.layers.some(l => l[2] === "n") ? { ...s, layers: s.layers.map(l => l[2] === "n" ? [l[0] + " (" + l[1] + " mm latojumā)", 0, ""] : l) } : s; };', 1)
    for a_, b_ in [
        ('  const g = el("g", { transform: "translate(61 50) scale(0.01)" }, svg);\n  cadPlan(g, v, { furniture: o.furniture ?? true, axes: true, levels: true, tag: o.tag || "-a3", tags: o.tags ?? !!v.marks, wallTags: o.wallTags, sections: o.sections });',
         '  const pg_ = o.planGeo || window.AR_PGEO || null, ps_ = pg_ ? pg_.s : (window.AR_PK || 0.01);\n'
         '  const tr_ = pg_ ? `translate(${pg_.px} ${pg_.py}) scale(${ps_})` : (window.AR_PK ? `translate(${27 + 3450 * window.AR_PK} ${22 + 3450 * window.AR_PK}) scale(${window.AR_PK})` : "translate(61 50) scale(0.01)");\n'
         '  const g = el("g", Object.assign({ transform: tr_ }, pg_ ? { "data-ar-plan": "1" } : {}), svg);\n'
         '  cadPlan(g, v, { furniture: o.furniture ?? true, axes: true, levels: true, tag: o.tag || "-a3", tags: o.tags ?? !!v.marks, wallTags: o.wallTags, sections: o.sections });\n'
         '  if (ps_ !== 0.01) arFix(g, Math.min(1.15, 0.01 / ps_));'),
        ('  const ex = el("g", { "data-block": "schedule", transform: "translate(252 22)" }, svg);\n  const WX = 152;',
         '  const sx_ = (o.planGeo && o.planGeo.schedX) || 252, WX = (o.planGeo && o.planGeo.wx) || 152;\n  const ex = el("g", { "data-block": "schedule", transform: `translate(${sx_} 22)` }, svg);'),
        ('    const RH = 5.6, c1 = 14, c2 = 118,', '    const RH = 5.6, c1 = 14, c2 = WX - 34,'),
        ('ttl.length * 262 + 350', '(ttl.length * 262 + 350) * (window.AR_K || 1)'),
    ]:
        if a_ in cad: cad = cad.replace(a_, b_, 1)
        else: print('BRĪDINĀJUMS: cad.js neatrasts:', a_[:50])
    # [MM] dīvāna sēdvietu skaits pēc garuma (~700 mm vienai sēdvietai starp roku balstiem): īss dīvāns 2, garāks 3, ļoti garš 4
    a_ = 'const n = 3, cw = (w - 400) / n;'
    assert cad.count(a_) == 1, 'cad.js: dīvāna sēdvietas'
    cad = cad.replace(a_, 'const n = Math.max(1, Math.round((w - 400) / 700)), cw = (w - 400) / n;', 1)
    cad = _ov_per_edge(cad)
    cad = _mm_extra(cad)
    cad = cad.replace('const th = par ? 120 : ROOF.th / Math.cos(Math.atan(tn)),', 'const th = ROOF.th / Math.cos(Math.atan(tn)),', 1)   # [MM] parapeta jumta biezums no J1 pīrāga (ROOF.th), ne fiksēti 120 mm
    cad = cad.replace('/*AR*/', ar + '\n' + sheet, 1)
    # [MM] apbūves laukums: redaktorā uzzīmētie kontūri (model.apbuve = [{n, poly}], vecais formāts = viens poligons), citādi mājas kontūra
    FOOT = ('function footList(v) {\n  let a = v.apbuve;\n  if (a && a.length && typeof a[0][0] === "number") a = [{ n: "Dzīvojamā māja", poly: a }];\n'
            '  const L = (a || []).filter(e => e && e.poly && e.poly.length > 2).map(e => ({ n: e.n || "Apbūve", a: polyArea(e.poly) }));\n'
            '  const B = L.length ? L : [{ n: "Dzīvojamā māja", a: polyArea(v.poly) }];\n'
            '  (v.terraces || []).forEach(t => { if (!t.hidePlan && t.apb && t.poly && t.poly.length > 2) B.push({ n: t.name || "Terase", a: polyArea(t.poly) }); });   // terase/pakāpiens ar ķeksi "ieskaitīt apbūves laukumā"\n'
            '  return B;\n}\n'
            'function footA(v) { return footList(v).reduce((s, e) => s + e.a, 0); }\n')
    cad = cad.replace('polyArea(v.poly)', 'footA(v)')
    for a_, b_ in [('    box(y, 4);\n', '    const FL = footList(v);\n    if (!o.isLoft) {\n    box(y, 3 + FL.length);\n'),
                   ('    ln(c2, y + RH, c2, y + 4 * RH);\n', '    ln(c2, y + RH, c2, y + (3 + FL.length) * RH);\n    }\n'),
                   ('    y = 4 * RH + 8;\n', '    y = o.isLoft ? 0 : (3 + FL.length) * RH + 8;\n'),
                   ('const OUT = [].concat(v.porch ? [v.porch] : [], (v.terraces || []).filter(t => !t.hidePlan && !t.up && !t.pak)), n = v.rooms.length, pr = OUT.length ? OUT.length + 1 : 0, rows = n + 4 + pr;',
                    'const RM_ = o.isLoft ? v.rooms.filter(rm => !rm.void) : v.rooms, OUT = o.isLoft ? [] : [].concat(v.porch ? [v.porch] : [], (v.terraces || []).filter(t => !t.hidePlan && !t.up && !t.pak)), n = RM_.length, pr = OUT.length ? OUT.length + 1 : 0, rows = n + 4 + pr;'),
                   ('    v.rooms.forEach((rm, i) => {\n      const yy = y + (3 + i) * RH, a = area(rm); net += a;',
                    '    RM_.forEach((rm, i) => {\n      const yy = y + (3 + i) * RH, a = area(rm); net += a;\n      el("rect", { x: 0, y: yy, width: WX, height: RH, fill: "none", "pointer-events": "all", "data-erow": v.rooms.indexOf(rm), "data-elv": o.isLoft ? "loft" : "main" }, ex);   // [MM] redaktorā: rinda ↔ zona (klikšķis atlasa, dubultklikšķis pārdēvē)')]:
        assert a_ in cad, 'cad.js: nav atrasts ' + a_[:30]
        cad = cad.replace(a_, b_, 1)
    a_ = 'cell(c2 / 2, y + 2 * RH, "Dzīvojamā māja", { a: "middle" }); cell(WX - 2, y + 2 * RH, m2(footA(v)), { a: "end" }); ln(0, y + 3 * RH, WX, y + 3 * RH);\n    cell(c2 - 2, y + 3 * RH, "Kopā:", { a: "end" }); cell(WX - 2, y + 3 * RH, m2(footA(v)), { a: "end" });'
    assert a_ in cad, 'cad.js: nav atrasta apbūves tabula'
    cad = cad.replace(a_, 'FL.forEach((e, i) => { cell(c2 / 2, y + (2 + i) * RH, e.n, { a: "middle" }); cell(WX - 2, y + (2 + i) * RH, m2(e.a), { a: "end" }); ln(0, y + (3 + i) * RH, WX, y + (3 + i) * RH); });\n    cell(c2 - 2, y + (2 + FL.length) * RH, "Kopā:", { a: "end" }); cell(WX - 2, y + (2 + FL.length) * RH, m2(footA(v)), { a: "end" });', 1)
    cad = cad.replace('function cadPlan(', FOOT + 'function cadPlan(', 1)
    # [MM] 2D zīmējumi plānā (model.draw2d, katram lv "main"/"loft"): līnija/polilīnija, taisnstūris, aplis, laukums; līnija pilna/raustīta/punktēta, biezums, krāsa; šrafējums (pilns, slīps, krustenisks, režģis, punkti) ar toni un soli
    D2 = r"""let MMD2N = 0;
function mmD2(g, d, i) {
  const LW = { 1: 5, 2: 10, 3: 20 }, lw = +d.lw === 0 ? 0 : (LW[d.lw] || 5), lc = d.lc || "#111", hc = d.hc || "#555", gg = el("g", { "data-d2": i }, g);
  const A = { stroke: lw ? lc : "none", "stroke-width": lw || 0, "stroke-linejoin": "round", "stroke-linecap": d.ls === "p" ? "round" : "butt" };
  if (d.ls === "d") A["stroke-dasharray"] = `${70 + lw * 6} ${45 + lw * 3}`;
  else if (d.ls === "p") A["stroke-dasharray"] = `0.1 ${30 + lw * 3}`;
  else if (d.ls === "dp") A["stroke-dasharray"] = `${90 + lw * 6} ${35 + lw * 2} 0.1 ${35 + lw * 2}`;
  let fill = "none";
  const hp = d.t === "line" ? "" : d.hp || "";
  if (hp === "solid") fill = d.hc || "#d9d9d9";
  else if (hp) {
    const s = Math.max(20, +d.hs || 150), id = "mmd2p" + (MMD2N++), rot = { diag: 45, diag2: -45, cross: 45, horiz: 0, vert: 90, grid: 0, dots: 0 }[hp] || 0, defs = el("defs", {}, gg);
    const pt = el("pattern", { id, patternUnits: "userSpaceOnUse", width: s, height: s, patternTransform: `rotate(${rot + (+d.ha || 0)})` }, defs), sw = Math.max(3, Math.min(8, s / 30));
    if (hp === "dots") el("circle", { cx: s / 2, cy: s / 2, r: Math.max(6, s / 12), fill: hc }, pt);
    else {
      el("line", { x1: 0, y1: s / 2, x2: s, y2: s / 2, stroke: hc, "stroke-width": sw }, pt);
      if (hp === "cross" || hp === "grid") el("line", { x1: s / 2, y1: 0, x2: s / 2, y2: s, stroke: hc, "stroke-width": sw }, pt);
    }
    fill = `url(#${id})`;
  }
  if (d.t === "circle") el("circle", { cx: d.c[0], cy: d.c[1], r: Math.max(1, +d.r || 1), fill, ...A }, gg);
  else if (d.t === "rect") { const [a, b] = d.pts; el("rect", { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), width: Math.abs(b[0] - a[0]), height: Math.abs(b[1] - a[1]), fill, ...A }, gg); }
  else if ((d.pts || []).length > 1) el(d.t === "line" ? "polyline" : "polygon", { points: d.pts.map(q => q.join(",")).join(" "), fill: d.t === "line" ? "none" : fill, ...A }, gg);
}
"""
    cad = cad.replace('function cadPlan(', D2 + 'function cadPlan(', 1)
    a_ = '  if (opt.furniture && v.furn) furniture(g, v.furn);'
    assert cad.count(a_) == 1, 'cad.js: mēbeļu zīmēšana plānā'
    cad = cad.replace(a_, '  (v.draw2d || []).forEach((d, i) => { if (d.t !== "line") mmD2(g, d, i); });   // [MM] 2D laukumi zem mēbelēm\n' + a_ + '\n  (v.draw2d || []).forEach((d, i) => { if (d.t === "line") mmD2(g, d, i); });   // [MM] 2D līnijas virs mēbelēm', 1)
    # [MM] izgriezta starpsiena: atlikums, kas nav garāks par sienas biezumu (tikai mezgla kvadrāts), arī pazūd; redaktorā tas nebija atlasāms un palika kā stabiņš.
    # Ja kvadrātu sedz šķērssiena (tā turpinās līdz telpai), balto izgriezumu nezīmē, citādi tas izdzēš šķērssienas galu
    a_ = '      const parts = []; if (a > s0 + 1) parts.push([s0, a]); if (b < s1 - 1) parts.push([b, s1]);'
    assert cad.count(a_) == 1, 'cad.js: wallCuts atlikumi'
    cad = cad.replace(a_, '      const parts = [[s0, a], [b, s1]].filter(([u0, u1]) => u1 - u0 > 1 && (u1 - u0 > (vv ? wl[2] : wl[3]) + 10 || ((B_ => walls.some(u => u[4] !== o && u[0] <= B_[0] + 2 && u[0] + u[2] >= B_[0] + B_[2] - 2 && u[1] <= B_[1] + 2 && u[1] + u[3] >= B_[1] + B_[3] - 2) || !cutBoxes.push(B_))(vv ? [wl[0], u0, wl[2], u1 - u0, o] : [u0, wl[1], u1 - u0, wl[3], o]) && false)));', 1)
    # [MM] plāna ārējās mēru ķēdes: katrai rindai atslēga "puse:veids" (o atveres, w sienas, a asis, t kopējais); izdzēstās (v.dimOff) izlaiž, pārējās salīdzina vienādos attālumos
    old = cad[cad.index('  const side = (open, wall, ax, dir, sgn, base) => {'):cad.index('  side([0, v.W, ...wins(w => w.o === "h" && winSide(v, w) === "north"')]
    new = ('''  const side = (open, wall, ax, dir, sgn, base, sid) => {
    const rows = [open], kinds = ["o"], uniq = p => [...new Set(p.map(Math.round))];
    const wl = uniq([...wall, ...(ax ? [Math.min(...ax), Math.max(...ax)] : [])]);
    if (wl.length > 2) { rows.push(wl); kinds.push("w"); }
    if (ax) { if (ax.length > 2) { rows.push(ax); kinds.push("a"); } rows.push([Math.min(...ax), Math.max(...ax)]); kinds.push("t"); }
    else if (wl.length > 2) { rows.push([Math.min(...wl), Math.max(...wl)]); kinds.push("t"); }
    else rows[0] = [...open, ...wl];
    if (rows.length > 1 && uniq(open).length <= 2) { rows.shift(); kinds.shift(); }   // atveru ķēde bez atverēm = tas pats kopējais izmērs, nedublē
    if (v.gabMeri) { const all = ax || rows.flat(); rows.length = 0; kinds.length = 0; rows.push([Math.min(...all), Math.max(...all)]); kinds.push("t"); }   // [MM] mājaslapai: tikai ārējie gabarīti
    const HID = v.dimOff || [], RG_C = arRowGeo(); let vi = 0;
    rows.forEach((p, i) => { const key = sid + ":" + kinds[i]; if (HID.includes(key)) return; const gg = el("g", { "data-dimrow": key }, dg); chainCad(gg, p, dir, base + sgn * (RG_C.first + RG_C.step * vi++)); });
  };
''')
    cad = cad.replace(old, new, 1)
    _ids = iter("newse"[:4]); _sl = []
    for ln_ in cad.split('\n'):
        if ln_.startswith('  side([') and ln_.endswith(');'):
            ln_ = ln_[:-2] + ', "' + next(_ids) + '");'
        if ln_.startswith('  side(['):   # [MM] ķēdes pusi nosaka loga vieta pie ārsienas, nevis atvēršanās virziens (out), citādi austrumu sienas logs ar out=-1 nokļūst rietumu ķēdē
            ln_ = ln_.replace('winSide(v, w)', 'chSide(v, w)')
        _sl.append(ln_)
    cad = '\n'.join(_sl)
    cad = cad.replace('function cadPlan(', 'const chSide = (v, w) => (typeof w.side === "string" && w.side) || (w.o === "h" ? (w.y < v.D / 2 && !w.porch ? "north" : "south") : (w.x < v.W / 2 ? "west" : "east"));\nfunction cadPlan(', 1)
    assert cad.count(', "s");') >= 1, 'cad.js: ķēžu izsaukumi bez atslēgām'
    # [MM] jumta plāns: pārkare pa malām (projekts.ov_side), mērogam pielāgotas ķēdes un asis (saskaņots ar 1. stāva un mansarda plānu)
    i_ = cad.index('function roofPlan(parent, v) {'); j_ = cad.index('\n}\n', i_) + 3
    rp = cad[i_:j_]
    for a_, b_ in [
        ('const g = el("g", { "data-block": "plan" }, parent), ov = ROOF.ov, W = v.W, Dd = v.D;',
         'const g = el("g", { "data-block": "plan" }, parent), ov = ROOF.ov, W = v.W, Dd = v.D, RG_R = arRowGeo(), BR_R = RG_R.bubR;\n  const OS_ = (window.AR && AR.projekts && AR.projekts.ov_side) || {}, od_ = q => (!ROOF.hip && OS_[q] != null && !isNaN(+OS_[q])) ? +OS_[q] : ov, oW = od_("west"), oE = od_("east"), oN = od_("north"), oS = od_("south");'),
        ('const bub = (cx, cy, n) => { el("circle", { cx, cy, r: 300, fill: "#fff", stroke: C.ink, "stroke-width": 12 }, g); T_(g, cx, cy + 92, n, { a: "middle", fs: 260, fw: 500 }); };\n  v.axes.x.forEach(([x, n]) => { el("line", { x1: x, y1: -2700, x2: x, y2: Dd + 3150, ...dash }, g); bub(x, -3000, n); bub(x, Dd + 3450, n); });\n  v.axes.y.forEach(([y, n]) => { el("line", { x1: -2700, y1: y, x2: W + 2850, y2: y, ...dash }, g); bub(-3000, y, n); bub(W + 3150, y, n); });',
         'const rAx_ = (window.AR_PGEO && window.AR_PGEO.rAx) || { n: Math.max(oN + RG_R.first + RG_R.axGap, 1800), s: Math.max(oS + RG_R.first + 2 * RG_R.step + RG_R.axGap, 2400), w: Math.max(oW + RG_R.first + RG_R.step + RG_R.axGap, 2000), e: Math.max(oE + RG_R.first + RG_R.step + RG_R.axGap, 2000) };\n'
         '  const bub = (cx, cy, n) => { el("circle", { cx, cy, r: BR_R, fill: "#fff", stroke: C.ink, "stroke-width": 12, "data-axbub": 1 }, g); T_(g, cx, cy + Math.round(92 * RG_R.k), n, { a: "middle", fs: 260, fw: 500 }); };\n'
         '  v.axes.x.forEach(([x, n]) => { el("line", { x1: x, y1: -rAx_.n, x2: x, y2: Dd + rAx_.s, ...dash }, g); bub(x, -rAx_.n - BR_R, n); bub(x, Dd + rAx_.s + BR_R, n); });\n'
         '  v.axes.y.forEach(([y, n]) => { el("line", { x1: -rAx_.w, y1: y, x2: W + rAx_.e, y2: y, ...dash }, g); bub(-rAx_.w - BR_R, y, n); bub(W + rAx_.e + BR_R, y, n); });'),
        ('const box = [-ov, -ov, W + 2 * ov, Dd + 2 * ov];', 'const box = [-oW, -oN, W + oW + oE, Dd + oN + oS];'),
        ('r0 = -ov + hi, r1 = W + ov - hi', 'r0 = -oW + hi, r1 = W + oE - hi'),
        (': [[[-ov, -ov], [W + ov, -ov], [W + ov, ym], [-ov, ym], "x"], [[-ov, ym], [W + ov, ym], [W + ov, Dd + ov], [-ov, Dd + ov], "x"]];',
         ': [[[-oW, -oN], [W + oE, -oN], [W + oE, ym], [-oW, ym], "x"], [[-oW, ym], [W + oE, ym], [W + oE, Dd + oS], [-oW, Dd + oS], "x"]];'),
        ('along ? [-ov, Dd + ov, -ov, W + ov] : [-ov, W + ov, -ov, Dd + ov]', 'along ? [-oN, Dd + oS, -oW, W + oE] : [-oW, W + oE, -oN, Dd + oS]'),
        ('[-ov, Dd + ov].forEach((y, k) => {', '[-oN, Dd + oS].forEach((y, k) => {'),
        ('`M ${-ov} ${y} V ${yo} H ${W + ov} V ${y}`', '`M ${-oW} ${y} V ${yo} H ${W + oE} V ${y}`'),
        ('[-ov + 140, W + ov - 140].forEach(x => el("circle"', '[-oW + 140, W + oE - 140].forEach(x => el("circle"'),
        ('leader(W * .55, -ov - 150, W * .55 + 350, -ov - 700, "1");', 'leader(W * .55, -oN - 150, W * .55 + Math.round(350 * RG_R.rk), -oN - Math.round(620 * RG_R.rk), "1");'),
        ('leader(W * .45, Dd + ov + 150, W * .45 + 350, Dd + ov + 700, "1");', 'leader(W * .45, Dd + oS + 150, W * .45 + Math.round(350 * RG_R.rk), Dd + oS + Math.round(520 * RG_R.rk), "1");'),
        ('leader(-ov + 140, -ov - 75, -ov + 520, -ov - 700, "2");', 'leader(-oW + 140, -oN - 75, -oW + Math.round(520 * RG_R.rk), -oN - Math.round(620 * RG_R.rk), "2");'),
        ('leader(W + ov - 140, Dd + ov + 75, W + ov - 520 - 260, Dd + ov + 700, "2");', 'leader(W + oE - 140, Dd + oS + 75, W + oE - Math.round(780 * RG_R.rk), Dd + oS + Math.round(520 * RG_R.rk), "2");'),
        ('if (ROOF.hip) chainCad(dg, [-ov, r0, r1, W + ov], "x", -1250);', 'if (ROOF.hip) chainCad(dg, [-oW, r0, r1, W + oE], "x", -oN - RG_R.first);'),
        ('chainCad(dg, [-ov, ...v.axes.x.map(a => a[0]), W + ov], "x", Dd + 1250);', 'chainCad(dg, [-oW, ...v.axes.x.map(a => a[0]), W + oE], "x", Dd + oS + Math.round(780 * RG_R.rk));'),
        ('chainCad(dg, [Math.min(...ax), Math.max(...ax)], "x", Dd + 1850);', 'chainCad(dg, [Math.min(...ax), Math.max(...ax)], "x", Dd + oS + Math.round(780 * RG_R.rk) + RG_R.step);'),
        ('chainCad(dg, [-ov, W + ov], "x", Dd + 2450);', 'chainCad(dg, [-oW, W + oE], "x", Dd + oS + Math.round(780 * RG_R.rk) + 2 * RG_R.step);'),
        ('if (ay.length > 2) chainCad(dg, ay, "y", W + 1350);', 'if (ay.length > 2) chainCad(dg, ay, "y", W + oE + RG_R.first);'),
        ('chainCad(dg, [Math.min(...ay), Math.max(...ay)], "y", W + (ay.length > 2 ? 1950 : 1350));', 'chainCad(dg, [Math.min(...ay), Math.max(...ay)], "y", W + oE + RG_R.first + (ay.length > 2 ? RG_R.step : 0));'),
        ('chainCad(dg, [-ov, 0, Dd / 2, Dd, Dd + ov], "y", -1250);', 'chainCad(dg, [-oN, 0, Dd / 2, Dd, Dd + oS], "y", -oW - RG_R.first);'),
        ('chainCad(dg, [-ov, Dd + ov], "y", -1850);', 'chainCad(dg, [-oN, Dd + oS], "y", -oW - RG_R.first - RG_R.step);'),
        ('if (arNo("griez")) sectionLines(g, v);', 'if (arNo("griez")) sectionLines(g, v, Math.max(rAx_.n, rAx_.s, rAx_.w, rAx_.e) + BR_R + Math.round(160 * RG_R.rk));'),
        # [MM] notekas un caurules: tās pašas, ko fasādēs (projekts.notekas), kas nodzēstas fasādē, pazūd arī jumta plānā
        ('const OS_ =', 'const NT_ = k => ((window.AR && AR.projekts && AR.projekts.notekas) || {})[k] !== false;\n  const OS_ ='),
        ('if (!ROOF.hip) el("path", { d: `M ${-oW}', 'if (!ROOF.hip && NT_(k ? "south" : "north")) el("path", { d: `M ${-oW}'),
        ('[-oW + 140, W + oE - 140].forEach(x => el("circle"', '[-oW + 140, W + oE - 140].forEach((x, xi) => NT_((k ? "s" : "n") + (xi ? "e" : "w")) && el("circle"'),
        ('  leader(W * .55, -oN', '  if (NT_("north")) leader(W * .55, -oN'),
        ('  leader(W * .45, Dd + oS', '  if (NT_("south")) leader(W * .45, Dd + oS'),
        ('  leader(-oW + 140, -oN - 75', '  if (NT_("nw")) leader(-oW + 140, -oN - 75'),
        ('  leader(W + oE - 140, Dd + oS + 75', '  if (NT_("se")) leader(W + oE - 140, Dd + oS + 75'),
        # [MM] zem jumta redzamie ārsienas izvilkumi (brīvās sienas, sienu sabiezinājumi) un stabi: raustīta kontūra kā ārsienām
        ('  // slope arrows (down the slope), pitch', '  [...(v.freeWalls || []).filter(f => f[5] !== "i"), ...(typeof padRects === "function" ? padRects(v) : []), ...(v.posts || []).map(q => [q.x, q.y, q.w, q.d])].forEach(f => el("rect", { x: f[0], y: f[1], width: f[2], height: f[3], fill: "none", stroke: C.ink, "stroke-width": 12, "stroke-dasharray": "160 90" }, g));\n  // slope arrows (down the slope), pitch'),
    ]:
        assert a_ in rp, 'ar.js roofPlan: nav atrasts ' + a_[:50]
        rp = rp.replace(a_, b_, 1)
    cad = cad[:i_] + rp + cad[j_:]
    # [MM] roofPlanMono un roofPlanL: tie paši mērogam pielāgotie asu burbuļi, asu gali un ķēdes
    for a_, b_ in [
        ('  const bub = (cx, cy, n) => { el("circle", { cx, cy, r: 300, fill: "#fff", stroke: C.ink, "stroke-width": 12 }, g); T_(g, cx, cy + 92, n, { a: "middle", fs: 260, fw: 500 }); };\n  v.axes.x.forEach(([x, n]) => { el("line", { x1: x, y1: -2700, x2: x, y2: Dd + 3150, ...dash }, g); bub(x, -3000, n); bub(x, Dd + 3450, n); });\n  v.axes.y.forEach(([y, n]) => { el("line", { x1: -2700, y1: y, x2: W + 2850, y2: y, ...dash }, g); bub(-3000, y, n); bub(W + 3150, y, n); });',
         '  const RG_M = arRowGeo(), BR_M = RG_M.bubR, rAx_M = (window.AR_PGEO && window.AR_PGEO.rAx) || { n: 2700, s: 3150, w: 2700, e: 2850 };\n'
         '  const bub = (cx, cy, n) => { el("circle", { cx, cy, r: BR_M, fill: "#fff", stroke: C.ink, "stroke-width": 12, "data-axbub": 1 }, g); T_(g, cx, cy + Math.round(92 * RG_M.k), n, { a: "middle", fs: 260, fw: 500 }); };\n'
         '  v.axes.x.forEach(([x, n]) => { el("line", { x1: x, y1: -rAx_M.n, x2: x, y2: Dd + rAx_M.s, ...dash }, g); bub(x, -rAx_M.n - BR_M, n); bub(x, Dd + rAx_M.s + BR_M, n); });\n'
         '  v.axes.y.forEach(([y, n]) => { el("line", { x1: -rAx_M.w, y1: y, x2: W + rAx_M.e, y2: y, ...dash }, g); bub(-rAx_M.w - BR_M, y, n); bub(W + rAx_M.e + BR_M, y, n); });'),
        ('  chainCad(dg, [x0, ...ax, x1], "x", Dd + oS + 1100);\n  chainCad(dg, [Math.min(...ax), Math.max(...ax)], "x", Dd + oS + 1700);\n  chainCad(dg, [x0, x1], "x", Dd + oS + 2300);\n  chainCad(dg, [y0, ...ay, y1], "y", W + oE + 1100);\n  chainCad(dg, [Math.min(...ay), Math.max(...ay)], "y", W + oE + 1700);\n  chainCad(dg, [y0, y1], "y", -oW - 1100);',
         '  const mS0 = Dd + oS + Math.round(780 * RG_M.rk);\n'
         '  chainCad(dg, [x0, ...ax, x1], "x", mS0);\n  chainCad(dg, [Math.min(...ax), Math.max(...ax)], "x", mS0 + RG_M.step);\n  chainCad(dg, [x0, x1], "x", mS0 + 2 * RG_M.step);\n'
         '  chainCad(dg, [y0, ...ay, y1], "y", W + oE + RG_M.first);\n  chainCad(dg, [Math.min(...ay), Math.max(...ay)], "y", W + oE + RG_M.first + RG_M.step);\n  chainCad(dg, [y0, y1], "y", -oW - RG_M.first);'),
        ('  const bub = (cx, cy, n) => { el("circle", { cx, cy, r: 300, fill: "#fff", stroke: C.ink, "stroke-width": 12 }, g); T_(g, cx, cy + 92, n, { a: "middle", fs: 260, fw: 500 }); };\n  v.axes.x.forEach(([x, n]) => { el("line", { x1: x, y1: y0 - 2200, x2: x, y2: y1 + 2650, ...dash }, g); bub(x, y0 - 2500, n); bub(x, y1 + 2950, n); });\n  v.axes.y.forEach(([y, n]) => { el("line", { x1: x0 - 2200, y1: y, x2: x1 + 2350, y2: y, ...dash }, g); bub(x0 - 2500, y, n); bub(x1 + 2650, y, n); });',
         '  const RG_L = arRowGeo(), BR_L = RG_L.bubR, rAx_L = (window.AR_PGEO && window.AR_PGEO.rAx) || { n: 2200, s: 2650, w: 2200, e: 2350 };\n'
         '  const bub = (cx, cy, n) => { el("circle", { cx, cy, r: BR_L, fill: "#fff", stroke: C.ink, "stroke-width": 12, "data-axbub": 1 }, g); T_(g, cx, cy + Math.round(92 * RG_L.k), n, { a: "middle", fs: 260, fw: 500 }); };\n'
         '  v.axes.x.forEach(([x, n]) => { el("line", { x1: x, y1: -rAx_L.n, x2: x, y2: Dd + rAx_L.s, ...dash }, g); bub(x, -rAx_L.n - BR_L, n); bub(x, Dd + rAx_L.s + BR_L, n); });\n'
         '  v.axes.y.forEach(([y, n]) => { el("line", { x1: -rAx_L.w, y1: y, x2: W + rAx_L.e, y2: y, ...dash }, g); bub(-rAx_L.w - BR_L, y, n); bub(W + rAx_L.e + BR_L, y, n); });'),
        ('  chainCad(dg, [x0, ...ax, x1], "x", y1 + 1100); chainCad(dg, [Math.min(...ax), Math.max(...ax)], "x", y1 + 1700); chainCad(dg, [x0, x1], "x", y1 + 2300);\n  chainCad(dg, [y0, ...ay, y1], "y", x1 + 1100); chainCad(dg, [Math.min(...ay), Math.max(...ay)], "y", x1 + 1700); chainCad(dg, [y0, y1], "y", x0 - 1100);',
         '  const lS0 = y1 + Math.round(780 * RG_L.rk);\n'
         '  chainCad(dg, [x0, ...ax, x1], "x", lS0); chainCad(dg, [Math.min(...ax), Math.max(...ax)], "x", lS0 + RG_L.step); chainCad(dg, [x0, x1], "x", lS0 + 2 * RG_L.step);\n'
         '  chainCad(dg, [y0, ...ay, y1], "y", x1 + RG_L.first); chainCad(dg, [Math.min(...ay), Math.max(...ay)], "y", x1 + RG_L.first + RG_L.step); chainCad(dg, [y0, y1], "y", x0 - RG_L.first);'),
    ]:
        if a_ in cad: cad = cad.replace(a_, b_, 1)
    # [MM] fasādes: zem būvasu mēru ķēdes kopējais būvasu izmērs (ja asu ir vairāk nekā divas); gabarīta mērs tīri zem zemes šrafējuma; AR lielajos mērogos (1:50, 1:75) asu burbuļi proporcionāli plānam
    a_ = '    if (ax.length > 1) chainCad(AG, axU, "x", 1000, 0, true);'
    assert a_ in cad, 'cad.js: nav atrasta fasādes asu ķēde'
    cad = cad.replace(a_, '    const _ak = window.AR_K && window.AR_K < 1 ? window.AR_K : 1;\n    const _d1 = Math.max(1220, ROOF.plinth + 260 + Math.round(360 * Math.max(0.8, _ak)));\n    const _d2 = _d1 + Math.round(320 * Math.max(0.75, _ak));\n    if (ax.length > 1) chainCad(AG, axU, "x", _d1, 0, true);\n    if (ax.length > 2) chainCad(AG, [Math.min(...axU), Math.max(...axU)], "x", _d2, 0, true);', 1)
    # [MM] fasādes nosaukums (FASĀDE ASĪS …) un tā līnija zemāk, zem asu burbuļiem ir vieta
    import re as _re2
    cad, n1 = _re2.subn(r'(T_\(g, -[\w.]+, )2450(, ttl,)', r'\g<1>2800\2', cad, count=1)
    cad, n2 = _re2.subn(r'(ttl\.length \* 262 \+ 350\)? ?(?:\* \(window\.AR_K \|\| 1\))?, )2450(, "M 1:)', r'\g<1>2800\2', cad, count=1)
    cad, n3 = _re2.subn(r'(y1: )2560(, x2: [^\n]*?, y2: )2560', r'\g<1>2910\g<2>2910', cad, count=1)
    assert n1 and n3, 'cad.js: fasādes nosaukums nav pārvietots'
    cad = cad.replace('y2: 2910, stroke: C.ink, "stroke-width": 12, "data-keep": 1', 'y2: 2910, stroke: C.ink, "stroke-width": 12, "data-keep": 1, "data-fasrule": 1', 1)   # nosaukuma līnija = fasādes jumta plašums, pēc tā lapā saliek pretējās fasādes vienā vertikālē
    # [MM] fasādes asu burbuļi zemāk un AR mērogā (1:50 / 1:75) tādā pašā izmērā uz papīra kā plānā (nevis milzīgi), ar centrētu ciparu
    for a_, b_ in [
        ('    ax.forEach(([a, n]) => {\n      const u = map(a);\n      el("line", { x1: u, y1: ROOF.plinth + 80, x2: u, y2: 1150, stroke: C.axis, "stroke-width": 7, "stroke-dasharray": "200 50 30 50" }, AG);\n      el("circle", { cx: u, cy: 1450, r: 300, fill: "#fff", stroke: C.ink, "stroke-width": 12 }, AG);\n      T_(AG, u, 1540, n, { a: "middle", fs: 250, fw: 500 });\n    });',
         '    const _akB = window.AR_K && window.AR_K < 1 ? window.AR_K : 1, _br = Math.round(300 * Math.max(0.55, Math.min(1, _akB)));\n    const _axEnd = ax.length > 2 ? Math.max(1620, ROOF.plinth + 260 + Math.round(360 * Math.max(0.8, _akB)) + Math.round(500 * Math.max(0.75, _akB))) : 1530;\n    const _cy = _axEnd + _br;\n    ax.forEach(([a, n]) => {\n      const u = map(a);\n      el("line", { x1: u, y1: ROOF.plinth + 80, x2: u, y2: _axEnd, stroke: C.axis, "stroke-width": 7, "stroke-dasharray": "200 50 30 50" }, AG);\n      el("circle", { cx: u, cy: _cy, r: _br, fill: "#fff", stroke: C.ink, "stroke-width": 12 }, AG);\n      T_(AG, u, _cy + Math.round(90 * _akB), n, { a: "middle", fs: 250, fw: 500 });\n    });'),
        ('ROOF.plinth + 80, Math.max(...axU) + 350, 1800]', 'ROOF.plinth + 80, Math.max(...axU) + 350, 2300]'),
    ]:
        assert a_ in cad, 'cad.js: fasādes asu bloks ' + a_[:30]
        cad = cad.replace(a_, b_, 1)
    cad = cad.replace('function sheetHeading(svg, x, y, w, title, scale = "M 1:100")', 'function sheetHeading(svg, x, y, w, title, scale = window.MM_SCALE_CUSTOM ? "" : "M 1:" + (window.MM_SCALE || 100))', 1)
    cad = cad.replace('T_(g, x + title.length * 2.75 + 6, y, scale, { fs: 3.4, fill: "#444" });', 'if (scale) T_(g, x + title.length * 2.75 + 6, y, scale, { fs: 3.4, fill: "#444" });', 1)
    cad = cad.replace('T_(g, -ov + name.length * 262 + 350, 2450, "M 1:100", { fs: 260, fill: "#444" });', 'if (!window.MM_SCALE_CUSTOM) T_(g, -ov + name.length * 262 + 350, 2450, "M 1:" + (window.MODEL_SHEET ? (window.MM_SCALE || 100) : 100), { fs: 260, fill: "#444" });', 1)
    # fasādes tonis: SBE apdares tekstūru aizstāj ar izvēlēto (sablons/tex)
    import re
    tex = (pr.get('fasade_tex') if pr.get('fasade_hex') else None) or base64.b64encode(open(os.path.join(HERE, 'sablons', tone['tex']), 'rb').read()).decode()
    cad, n = re.subn(r'const CLAD_TEX = "data:image/jpeg;base64,[^"]*";', lambda _: f'const CLAD_TEX = "data:image/jpeg;base64,{tex}";', cad, count=1)
    assert n == 1, 'SBE cad.js: nav atrasta CLAD_TEX tekstūra'

    h = open(os.path.join(SBE, 'plani', 'planojuma-varianti.html'), encoding='utf-8').read()
    mk = '<!-- cad-mode -->'
    h = h[:h.index(mk)].rstrip() + '\n' + mk + '\n<script>\n' + cad + '</script>\n'
    tt = 'const T = 310, t = 170;'
    assert tt in h, 'SBE html: nav atrasti sienu biezumi'
    h = h.replace(tt, f'const T = {T:g}, t = {t:g};', 1)
    assert h.count('pārkare ${ROOF.ov} mm.') == 1, 'SBE: nav atrasta pārkares piezīme'
    h = h.replace('pārkare ${ROOF.ov} mm.', 'pārkare ${ROOF.ov} mm${ROOF.ov > 0 ? (window.AR && AR.projekts && AR.projekts.vejkaste ? ", ar vēja kasti" : ", bez vēja kastes") : ""}.', 1)   # [MM] pārkare ar vai bez vēja kastes
    h = h.replace('<link rel="stylesheet" href="https://fonts.googleapis.com', '<link rel="x-disabled" href="https://fonts.googleapis.com', 1).replace('"Sora", "IBM Plex Sans"', '"Barlow"')

    d = os.path.join(SBE, 'fonts', 'dl')
    font = '<style>' + ''.join(
        f"@font-face{{font-family:'Barlow';font-weight:{w};src:url(data:font/woff2;base64,{base64.b64encode(open(os.path.join(d, fn), 'rb').read()).decode()}) format('woff2');unicode-range:{ur};}}"
        for fn, w, ur in json.load(open(os.path.join(d, 'barlow.json')))) + '</style><script>window.HUMANIZED=true;</script>'
    logo = ''
    for lp in (os.path.join(HERE, 'LOGO.png'), os.path.join(HERE, 'sablons', 'LOGO.png'), os.path.join(os.path.dirname(HERE), 'LOGO.png')):
        if os.path.exists(lp):
            logo = 'data:image/png;base64,' + base64.b64encode(open(lp, 'rb').read()).decode()
            break
    _pr = m.get('projekts') or {}
    _km = _pr.get('kompozicija') or {}
    _land = (_km.get('on') is not False and _km.get('orient') == 'l') or (not _km.get('orient') and (_pr.get('titul') or {}).get('stils') == 'apaksa')
    css = '<style>@page{size:420mm 297mm;margin:0} svg.a3{width:420mm!important;height:297mm!important}</style>' if _land else '<style>@page{size:297mm 420mm;margin:0} svg.a3{width:297mm!important;height:420mm!important}</style>'
    css += """<style>html{overflow:hidden;background:#e9e7e2;touch-action:none}body{touch-action:none;transform-origin:0 0;margin:0;cursor:grab}body.mmdrag{cursor:grabbing}body.mmzoom,body.mmzoom *{cursor:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='28' height='28' viewBox='0 0 28 28'><circle cx='11' cy='11' r='7.5' fill='%23fff' fill-opacity='.6' stroke='%23fff' stroke-width='4'/><path d='M16.5 16.5L25 25' stroke='%23fff' stroke-width='6' stroke-linecap='round'/><circle cx='11' cy='11' r='7.5' fill='none' stroke='%231d2733' stroke-width='2'/><path d='M16.5 16.5L25 25' stroke='%231d2733' stroke-width='3.4' stroke-linecap='round'/><path d='M8 11h6M11 8v6' stroke='%232266d8' stroke-width='1.8' stroke-linecap='round'/></svg>") 11 11,zoom-in!important}
@media print{html{overflow:visible!important;background:none}body{transform:none!important;cursor:auto}}</style>
<script>(function(){var b=document.body,s=1,x=0,y=0,d=null,fit=1;
function ap(){b.style.transform='translate('+x+'px,'+y+'px) scale('+s+')';if(window.MMZ_ON)MMZ_ON()}
window.MMZ={get:function(){return{s:s,x:x,y:y}},set:function(v){s=v.s;x=v.x;y=v.y;ap()}};
function reset(){var es=document.querySelectorAll('svg.a3');if(!es.length)return;var L=1e9,T=1e9,R=-1e9,B=-1e9;es.forEach(function(e){var r=e.getBoundingClientRect();L=Math.min(L,r.left);T=Math.min(T,r.top);R=Math.max(R,r.right);B=Math.max(B,r.bottom)});
var w=(R-L)/s,h=(B-T)/s,ox=es.length>1?(L-x)/s:0,oy=es.length>1?(T-y)/s:0;
fit=Math.min(innerWidth/w,innerHeight/h);if(window.MMZ_INIT){var v=MMZ_INIT;MMZ_INIT=null;s=v.s;x=v.x;y=v.y;ap();return}s=fit;x=(innerWidth-w*s)/2-ox*s;y=(innerHeight-h*s)/2-oy*s;ap()}
window.MMZ.reset=function(){MMZ_INIT=null;reset()};
addEventListener('load',function(){setTimeout(reset,50)});addEventListener('resize',function(){if(!window.MM_ED)reset()});
addEventListener('wheel',function(e){e.preventDefault();var k=Math.exp(-e.deltaY*(e.ctrlKey?.01:.0015)),n=Math.min(Math.max(s*k,fit*.5),fit*150);k=n/s;
x=e.clientX-(e.clientX-x)*k;y=e.clientY-(e.clientY-y)*k;s=n;ap()},{passive:false});
var P={},pc=null;   /* [MM] telefons: divu pirkstu tuvināšana un bīdīšana */
function two(){var k=Object.keys(P);return k.length>=2?[P[k[0]],P[k[1]]]:null}
function mid(t){return{x:(t[0][0]+t[1][0])/2,y:(t[0][1]+t[1][1])/2,r:Math.hypot(t[0][0]-t[1][0],t[0][1]-t[1][1])||1}}
addEventListener('pointerdown',function(e){P[e.pointerId]=[e.clientX,e.clientY];var t=two();if(t){d=null;b.classList.remove('mmdrag');if(window.MMZ_CANCEL)MMZ_CANCEL();pc=mid(t);return}
if(window.MMZ_HOOK&&MMZ_HOOK(e))return;d=[e.clientX-x,e.clientY-y];b.classList.add('mmdrag')});
addEventListener('pointermove',function(e){if(P[e.pointerId])P[e.pointerId]=[e.clientX,e.clientY];var t=two();
if(t&&pc){var m=mid(t),n=Math.min(Math.max(s*m.r/pc.r,fit*.5),fit*150),k=n/s;x=m.x-(pc.x-x)*k;y=m.y-(pc.y-y)*k;s=n;pc=m;ap();return}
if(d){x=e.clientX-d[0];y=e.clientY-d[1];ap()}});
function up(e){delete P[e.pointerId];if(Object.keys(P).length<2)pc=null;d=null;b.classList.remove('mmdrag')}
/* [MM] Z = tuvināšanas rīks (lupas kursors): turot kreiso peli, pa labi tuvina, pa kreisi attālina; Z vai Esc iziet */var zm=false,zd=null;function zset(v){zm=v;b.classList.toggle('mmzoom',v);if(!v)zd=null}addEventListener('keydown',function(e){if(e.ctrlKey||e.metaKey||e.altKey)return;var a=document.activeElement,tg=a&&a.tagName;if(tg==='INPUT'||tg==='TEXTAREA'||tg==='SELECT'||(a&&a.isContentEditable))return;if(e.key==='z'||e.key==='Z'){zset(!zm);e.preventDefault()}else if(e.key==='Escape'&&zm){zset(false)}},true);addEventListener('pointerdown',function(e){if(!zm||e.button!==0)return;e.preventDefault();e.stopImmediatePropagation();zd={px:e.clientX,py:e.clientY,s:s,x:x,y:y};try{e.target.setPointerCapture(e.pointerId)}catch(_){}},true);addEventListener('pointermove',function(e){if(!zd)return;e.stopImmediatePropagation();var n=Math.min(Math.max(zd.s*Math.exp((e.clientX-zd.px)*.006),fit*.5),fit*150),k=n/zd.s;x=zd.px-(zd.px-zd.x)*k;y=zd.py-(zd.py-zd.y)*k;s=n;ap()},true);addEventListener('pointerup',function(e){if(zd){zd=null;e.stopImmediatePropagation()}},true);addEventListener('pointerup',up);addEventListener('pointercancel',up);
addEventListener('dblclick',function(e){if(window.MM_ED)return;reset()})})()</script>"""
    out_dir = os.path.join(os.path.dirname(os.path.abspath(model_path)), 'rasejumi')
    os.makedirs(out_dir, exist_ok=True)
    outs = []
    # [MM] L formas jumts (divi divslīpju jumti ar ieleju): plaknes un augstumu režģi rēķina lapā ar to pašu kodu kā redaktors (sablons/mm-roofl.js);
    # redaktors (MM_EDITOR) ieliek savu, tāpēc šeit tikai, ja tā nav
    _rm = {k: m.get(k) for k in ('W', 'D', 'poly', 'kontura', 'jumts')}
    _rm['jumts'] = dict(m.get('jumts') or {}, **{k: cfg['roof'][k] for k in ('pitch', 'ov', 'eave')})
    _rm['projekts'] = {'ov_side': pr.get('ov_side')}
    roofl = ('<script>' + open(os.path.join(HERE, 'sablons', 'mm-roofl.js'), encoding='utf-8').read()
             + f'\nif (!window.MM_EDITOR && window.AR && AR.projekts) AR.projekts.roofL = roofLGrid({js(_rm)});</script>')
    for lang in (langs or ['LV', 'EN']):
        pre = f"window.PRINT_MODE=true;window.PRINT_REV={REV};window.MODEL_SHEET=true;window.MM_LANG='{lang.lower()}';window.MM_LOGO={js(logo)};window.AR={js(cfg)};"
        page = (f'<!doctype html><html lang="{lang.lower()}"><head><meta charset="utf-8"><title>{m["nosaukums"]}</title>{font}</head>'
                f'<body><script>{pre}</script>{roofl}{h}{css}</body></html>')
        p = os.path.join(out_dir, f"{m['id']}_{lang}.html")
        open(p, 'w', encoding='utf-8').write(page)
        outs.append(p)
    return outs


if __name__ == '__main__':
    for p in build(sys.argv[1]):
        print(p)
