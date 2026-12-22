"""Materiālu tāme pa pīrāgiem konkrētam projektam: daudzums (m², m³, tm), rezerve un pirkšanas daudzums veikala vienībās
(loksnes, ruļļi, latu gabali). Cenas nāk no uzņēmuma cenu profila (uznemums.json "cenu_profili", cena par pirkšanas vienību);
bez profila cenu kolonnas paliek tukšas aizpildīšanai ar roku.

Pīrāgi = projekta slāņi (mm-config.json + projekts.piragi_layers), laukumi un kokmateriāli no karkass.py.
Slāņu tips (3. lauks): h apdare, m membrāna, a latojums, i karkass ar siltumizolāciju, o plātne (OSB, durelis), k ģipškartons.

    python tame.py <model.json>
"""
import json
import math
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import karkass as KK  # noqa: E402

LOKSNE = {'osb': (2500, 1250), 'durel': (2500, 1250), 'gips': (1200, 2600)}
RULLIS_M2 = 75.0          # membrāna 1,5 × 50 m
LATA_M = 4.2              # latas / dēļa garums pirkšanai
REZ = {'m': 15, 'h': 10, 'a': 8, 'i': 5, 'o': 10, 'k': 10, '': 5}


def _size(name, t):
    q = re.search(r'(\d{2,3})\s*[x×]\s*(\d{2,3})', name)
    return (int(q.group(1)), int(q.group(2))) if q else (int(round(t)) or 25, 50)


def _poly_area(P):
    return KK._poly_area(P) / 1e6


def section_rows(key, title, layers, A_out, A_in, ctx):
    """Rindas vienai konstrukcijai. A_out: laukums ārpus karkasa (fasāde/jumta virsma), A_in: iekšpuses laukums (m²)."""
    rows = []
    i_idx = next((j for j, l in enumerate(layers) if (len(l) > 2 and l[2] == 'i')), None)
    n_out_a = 0
    for j, l in enumerate(layers):
        name, t = str(l[0]), float(l[1] or 0)
        kind = l[2] if len(l) > 2 else ''
        low = name.lower()
        outside = i_idx is not None and j < i_idx
        A = A_out if outside else A_in
        if kind == 'n':
            continue
        if kind == 'm' or (t == 0 and re.search(r'membr|izolācij|barjer|siet', low)):
            q = A * (1 + REZ['m'] / 100)
            if 'siet' in low:
                rows.append((name, '', A, 'm²', REZ['m'], math.ceil(q), 'm²'))
            else:
                rows.append((name, 'rullis 1,5×50 m', A, 'm²', REZ['m'], math.ceil(q / RULLIS_M2), 'rullis'))
            continue
        if kind == 'i':
            tm, m3 = ctx['timber'].get(key, (0, 0))
            b, h = 45, int(round(t))
            q_ = re.search(r'\b45\s*[x×]\s*(\d{2,3})', name)   # nosaukumā norādītais šķērsgriezums (45x195), slāņa biezums var būt vates biezums (200)
            if q_ and abs(int(q_.group(1)) - h) <= 15:
                h = int(q_.group(1))
            if tm:
                lab = {'J1': 'spāres', 'G1': 'grīdas sijas c/c 600'}.get(key, 'karkass (statņi, gulšņi, pārsedzes)')
                rows.append((f'C24 {b}×{h} {lab}', f'{b}×{h}', round(tm, 1), 'tm', REZ['i'], math.ceil(tm * (1 + REZ['i'] / 100)), 'tm (garumi pēc saraksta)' if key in ('S1', 'S2') else 'tm'))
                rows.append(('', '  tilpums', round(m3, 3), 'm³', REZ['i'], round(m3 * (1 + REZ['i'] / 100), 2), 'm³'))
            iso = A_in * t / 1000 * (1 - 45 / 600)
            rows.append((re.sub(r'^.*?,\s*', '', name) if ',' in name else f'Siltumizolācija {t:.0f} mm', f'{t:.0f} mm', round(iso, 2), 'm³', REZ['i'],
                         round(iso * (1 + REZ['i'] / 100), 2), f'm³ ({A_in * (1 + REZ["i"] / 100):.1f} m²)'.replace('.', ',')))
            continue
        if kind == 'a' or re.search(r'latoj|lata|instalācij', low):
            b, h = _size(name, t)
            if outside:
                n_out_a += 1
            hint = 'hor' in low and 650 or 'vert' in low and 600 or 0
            cc = ctx['cc'](key, outside, n_out_a, hint)
            tm = ctx['vert_tm'] if (key == 'J1' and outside and ('vert' in low or n_out_a == 2) and ctx.get('vert_tm')) else A / (cc / 1000)
            q = tm * (1 + REZ['a'] / 100)
            rows.append((name, f'{b}×{h}, c/c {cc}' if not (key == 'J1' and outside and ('vert' in low or n_out_a == 2)) else f'{b}×{h}, pa spārēm', round(tm, 1), 'tm', REZ['a'],
                         math.ceil(q / LATA_M), 'gab. ' + f'{LATA_M:g} m'.replace('.', ',')))
            continue
        if kind in ('o', 'k') or re.search(r'osb|durel|ģips|gips', low):
            sh = 'gips' if (kind == 'k' or re.search(r'ģips|gips', low)) else ('durel' if 'durel' in low else 'osb')
            w, hh = LOKSNE[sh]
            mult = 2 if re.search(r'2\s*kārt', low) else 1
            q = A * mult * (1 + REZ[kind or 'o'] / 100)
            rows.append((name, f'loksne {w}×{hh}', round(A * mult, 1), 'm²', REZ[kind or 'o'], math.ceil(q / (w * hh / 1e6)), 'loksne'))
            continue
        if kind == 'h' or re.search(r'apdar|dēlis|vagon|segum', low):
            q = A * (1 + REZ['h'] / 100)
            rows.append((name, f'{t:g} mm'.replace('.', ',') if t else '', round(A, 1), 'm²', REZ['h'], math.ceil(q), 'm²'))
            continue
        if re.search(r'vainag', low):
            b, h = _size(name, t)
            tm = ctx['perim']
            rows.append((name, f'{b}×{h}', round(tm, 1), 'tm', 5, math.ceil(tm * 1.05 / LATA_M), 'gab. ' + f'{LATA_M:g} m'.replace('.', ',')))
            continue
        if re.search(r'lent', low):
            if not ctx['lent_tm'].get(key):
                continue
            rows.append((name, '', round(ctx['lent_tm'].get(key, 0), 1), 'tm', 10, math.ceil(ctx['lent_tm'].get(key, 0) * 1.1), 'tm'))
            continue
        rows.append((name, f'{t:g} mm'.replace('.', ','), round(A, 1), 'm²', 5, math.ceil(A * 1.05), 'm²'))
    return rows


def compute(m, res):
    LY = res['slani']
    ext = [P for P in res['paneli'] if P.kind == 'arsiena']
    prt = [P for P in res['paneli'] if P.kind != 'arsiena']
    A_ext_g = sum(P.area()[0] for P in ext)
    A_ext = sum(P.area()[1] for P in ext)
    A_prt = sum(P.area()[1] for P in prt)
    poly = m.get('poly') or [[0, 0], [m['W'], 0], [m['W'], m['D']], [0, m['D']]]
    A_floor = _poly_area(poly)
    perim = sum(math.hypot(poly[(i + 1) % len(poly)][0] - poly[i][0], poly[(i + 1) % len(poly)][1] - poly[i][1]) for i in range(len(poly))) / 1000
    R = res['jumts']
    A_roof = KK.roof_area(R)
    A_roof_in = A_floor / math.cos(math.atan(R['planes'][0][2]))   # īstais slīpums (vienslīpam no sienu augstumiem)

    def tm_of(panels):
        tm = m3 = 0.0
        for n, h, b, g, c in KK.cutlist(panels):
            tm += g * c / 1000
            m3 += g * c * h * b / 1e9
        return tm, m3
    sp = KK.spare_list(R, res['DJ'])
    sp_tm = sum(g * c for _, _, _, g, c in sp) / 1000
    G1i = KK._beam_h((LY.get('G1') or {}).get('layers'), 195.0) or 195.0
    fp = (KK.floor_panels(m, res) or ([], ''))[0]   # stabveida pamati: sijas no īstajiem grīdas paneļiem; plātnei aptuveni pēc laukuma
    joist_tm = sum(q['garums'] for p in fp for q in p['m']) / 1000 if fp else A_floor / 0.6
    timber = {'S1': tm_of(ext), 'S2': tm_of(prt), 'J1': (sp_tm, sp_tm * 45 * res['DJ'] / 1e6), 'G1': (joist_tm, joist_tm * 45 * G1i / 1e6)}

    def cc(key, outside, n, hint):
        if key == 'S1':
            return hint or (650 if n == 1 else 600) if outside else 410
        if key == 'J1':
            return 350 if outside else 400
        if key == 'G1':
            return 400
        return 600
    ctx = {'timber': timber, 'cc': cc, 'perim': perim, 'vert_tm': sp_tm, 'lent_tm': {'G1': perim, 'J1': 0}}
    c_ = lambda v: f'{v:.1f}'.replace('.', ',')
    secs = [('S1', LY['S1']['name'], A_ext, A_ext, f'ārsienas: fasāde {c_(A_ext_g)} m², bez ailām {c_(A_ext)} m²'),
            ('S2', LY['S2']['name'] + ' (abas puses)', A_prt, A_prt, f'starpsienas: {c_(A_prt)} m² (viena puse, bez ailām)'),
            ('G1', LY['G1']['name'], A_floor, A_floor, f'grīda: {c_(A_floor)} m², perimetrs {c_(perim)} m'),
            ('J1', LY['J1']['name'], A_roof, A_roof_in, f'jumts: virsma {c_(A_roof)} m² (ar pārkari), siltinātā daļa ~{c_(A_roof_in)} m²')]
    out = []
    for key, title, Ao, Ai, note in secs:
        if key not in LY or (key == 'S2' and A_prt < .05):   # mājai bez starpsienām tukšu sadaļu nerāda
            continue
        out.append((key, title, note, section_rows(key, title, LY[key]['layers'], Ao, Ai, ctx)))
    orow = opening_rows(m)
    if orow:
        out.append(('LD', 'LOGI UN ĀRDURVIS', f'pēc modeļa: {sum(r[5] for r in orow)} gab.; cena = pamatcena + €/m² × laukums + €/vērtne', orow))
    tot_tm = sum(v[0] for v in timber.values())
    tot_m3 = sum(v[1] for v in timber.values())
    return {'sekcijas': out, 'kokmateriali': (tot_tm, tot_m3), 'laukumi': {'arsienas': A_ext, 'starpsienas': A_prt, 'grida': A_floor, 'jumts': A_roof}}


# Noklusējuma cenas (bez PVN, € par pirkšanas vienību), LV tirgus 2026. g. novembris, aptuveni: veikalu cenas ar PVN / 1,21.
# Avoti: OSB-3 12 mm ~16,5 € loksne (buvniecibas-abc.lv, silverwood.lv), C24 45×195 ~13,5 € / 4,8 m (patatimber.lv, prof.lv),
# difūzijas membrāna 75 m² ~120 € (aio.lv), valcprofils 0,5 mm ~22,5 €/m² (prof.lv), apdares dēlis 21 mm ~15 €/m² (patatimber.lv),
# minerālvate 150 mm ~5,6 €/m² (buvmateriali.com), ģipškartons 12,5 ~7 € loksne. Uzņēmuma cenu profils tās pārraksta.
C24_M3 = 400.0            # C24 kalibrēts kokmateriāls, €/m³ → tm cena pēc šķērsgriezuma
LATA_M3 = 320.0           # latas (zāģētas, kaltētas), €/m³
DEF_RULES = [             # (regex pēc atslēgas, cena)
    (r'^osb 2[0-9]|^osb.*22', 25.0), (r'^osb', 13.6), (r'durel|vējizol|softboard', 9.0),
    (r'ģips|ģipš|gips', 5.8), (r'isover standart 35|standard 35', 46.0), (r'vate|izolācij.*m³|\|m³$', 36.0),
    (r'difūz', 99.0), (r'tvaik', 50.0), (r'pretgrauz.*barjer', 45.0), (r'pretgrauz.*siet|siet', 2.5),
    (r'segum', 18.6), (r'apdar|vagon|dēlis.*\|m²|dēļi.*\|m²', 12.4), (r'lent', 0.45),
]
# logi un durvis (Verid / REHAU Synego piedāvājums 15.07.2026, 10 konstrukcijas, 11,2 m², 2620 € bez PVN):
# loga cena ≈ 40 € + 95 €/m² + 65 € katrai verāmajai vērtnei (6 logi ±7 %); vidēji 234 €/m², 61 €/tm perimetra
WIN_DEF = {'logi|pamatcena|gab': 40.0, 'logi|rāmis un stikls|m²': 95.0, 'logi|verāmā vērtne|gab': 65.0,
           'logi|bīdāmā vērtne (papildus)|gab': 900.0, 'ārdurvis|siltinātas, ar paketi|gab': 1500.0}


def default_price(k):
    """Noklusējuma cena materiāla atslēgai (None, ja nav zināma)."""
    if k in WIN_DEF:
        return WIN_DEF[k]
    q = re.match(r'c24 (\d+)x(\d+)\|tm', k)
    if q:
        return round(int(q.group(1)) * int(q.group(2)) / 1e6 * C24_M3, 2)
    q = re.match(r'lata (\d+)x(\d+)\|gab', k)
    if q:
        return round(int(q.group(1)) * int(q.group(2)) / 1e6 * LATA_M * LATA_M3, 2)
    for rx, v in DEF_RULES:
        if re.search(rx, k):
            return v
    return None


def opening_rows(m):
    """Logi un ārdurvis no modeļa: rindas (nosaukums, izmērs, aprēķins, vien., rez., pirkt, pirkšanas vien., {cenas atslēga: daudzums uz 1 gab.})."""
    KD = {'tilt': ('vēramais-gāžamais', 1, 0), 'turn': ('vēramais', 1, 0), 'hopper': ('gāžamais', 1, 0), 'casement2': ('divvērtņu', 2, 0),
          'slide2': ('pacelšanas-bīdāmais', 1, 1), 'fixed': ('neverams', 0, 0)}
    grp = {}
    for w in m.get('windows') or []:
        W_, H_ = float(w.get('len') or 0), float((w.get('head') or 2100) - (w.get('sill') or 0))
        if w.get('parts'):
            ns = sum(1 for p_ in w['parts'] if p_.get('kind') not in ('fixed', None))
            nb = sum(1 for p_ in w['parts'] if p_.get('kind') == 'slide2')
            lab = f'{len(w["parts"])}-daļīgs'
        else:
            lab, ns, nb = KD.get(w.get('kind'), (w.get('kind') or 'logs', 1, 0))
        k = (round(W_), round(H_), lab, ns, nb, 'līdz grīdai' if not w.get('sill') else '')
        grp[k] = grp.get(k, 0) + 1
    for g in m.get('gableWins') or []:
        W_ = abs(float(g['u1']) - float(g['u0']))
        if g.get('win') and g.get('z1') is not None:
            k = (round(W_), round(float(g['z1']) - float(g['z0'])), KD.get(g.get('kind') or 'hopper', ('gāžamais', 1, 0))[0], 1, 0, 'frontonā')
        else:
            k = (round(W_), 1500, 'neverams, augšmala pa jumtu', 0, 0, 'frontonā, augstums vidēji ~1500')
        grp[k] = grp.get(k, 0) + 1
    rows = []
    for (W_, H_, lab, ns, nb, nt), n in sorted(grp.items(), key=lambda t: (-t[0][0] * t[0][1])):
        A = W_ * H_ / 1e6
        f = {'logi|pamatcena|gab': 1, 'logi|rāmis un stikls|m²': A, 'logi|verāmā vērtne|gab': ns}
        if nb:
            f['logi|bīdāmā vērtne (papildus)|gab'] = nb
        rows.append((f'Logs, {lab}' + (f' ({nt})' if nt else ''), f'{W_}×{H_}, {A:.2f} m²'.replace('.', ','), n, 'gab.', 0, n, 'gab.', f))
    nd = sum(1 for d in m.get('doors') or [] if d.get('entry') or float(d.get('th') or 0) >= 250)
    if nd:
        rows.append(('Ārdurvis, siltinātas, ar stikla paketi', '', nd, 'gab.', 0, nd, 'gab.', {'ārdurvis|siltinātas, ar paketi|gab': 1}))
    return rows


# C24 pirkšanas garumi LV tirgū (kalibrēts, kaltēts; prof.lv, patatimber.lv, katesplates.lv): 3,0–6,0 m ik 0,6 m
C24_STOCK = (3000, 3600, 4200, 4800, 5400, 6000)
KERF = 5.0                # zāģa griezums starp detaļām, mm


def c24_stock(m):
    """Izvēlētie pirkšanas garumi (karkass_iest.c24_garumi, mm); tukšs = visi C24_STOCK."""
    v = (((m.get('projekts') or {}).get('karkass_iest') or {}).get('c24_garumi')) or []
    st = sorted({int(x) for x in v if isinstance(x, (int, float)) and 1000 <= x <= 12000})
    return tuple(st) or C24_STOCK


def _pack(pieces, stock):
    """Detaļas (mm, dilstoši) → pirkšanas garumi: katram jaunam dēlim izvēlas garumu, kurā alkatīgi saliek lielāko daļu atlikušo detaļu (mazāk atgriezumu)."""
    rest = sorted(pieces, reverse=True)
    bars = []
    while rest:
        best = None
        for L in stock:
            if L < rest[0]:
                continue
            fill, left, used = 0.0, L, []
            for j, g in enumerate(rest):
                if g + (KERF if used else 0) <= left:
                    left -= g + (KERF if used else 0)
                    fill += g
                    used.append(j)
            sc = fill / L
            if best is None or sc > best[0] + 1e-9:
                best = (sc, L, used)
        _, L, used = best
        bars.append((L, [rest[j] for j in used]))
        rest = [g for j, g in enumerate(rest) if j not in set(used)]
    return bars


def stock_plan(m, res):
    """C24 pirkšana pēc garumiem: visas karkasa detaļas (sienas, starpsienas, spāres, kores dēļi, grīdas un mansarda paneļi) pa šķērsgriezumiem,
    saliktas tirgū pieejamos garumos. Detaļas > 6 m sadala vienādās daļās (salaidums). → [(šķērsgriezums, [(garums, gab., tm, m³)], detaļas tm, salaidumi)]."""
    stock = c24_stock(m)
    by = {}
    def put(b, h, g, c=1):
        g = float(g)
        if g < 20:
            return
        n_ = max(1, math.ceil(g / stock[-1] - 1e-9))
        by.setdefault((int(b), int(h)), [[], 0])
        by[(int(b), int(h))][0].extend([g / n_] * (n_ * c))
        by[(int(b), int(h))][1] += (n_ - 1) * c
    for n, h, b, g, c in KK.cutlist(res['paneli']):
        put(min(b, h), max(b, h), g, c)
    for n, h, b, g, c in KK.spare_list(res['jumts'], res['DJ']):
        put(min(b, h), max(b, h), g, c)
    for fn in (getattr(KK, 'floor_panels', None), getattr(KK, 'loft_panels', None)):
        try:
            pn = (fn(m, res) or ([], ''))[0] if fn else []
        except Exception:
            pn = []
        for P in pn:
            for q in P['m']:
                put(45, q.get('w') or P.get('T') or 195, q['garums'])
    out = []
    for (b, h), (pcs, joins) in sorted(by.items()):
        bars = _pack(pcs, stock)
        cnt = {}
        for L, _ in bars:
            cnt[L] = cnt.get(L, 0) + 1
        rows = [(L, k, L * k / 1000, L * k * b * h / 1e9) for L, k in sorted(cnt.items(), reverse=True)]
        out.append(((b, h), rows, sum(pcs) / 1000, joins))
    return out


def stock_page(D, m, res, cenas=None):
    """A3 lapa: C24 pirkšana pēc tirgus garumiem (gab., tm, m³ katram garumam un šķērsgriezumam), cena pēc tm cenas."""
    from karkass_lapas import table_svg, PH, PW, INK, MUT, ACC, esc
    SP = stock_plan(m, res)
    if not SP:
        return
    platne = not (KK.floor_panels(m, res) or ([], ''))[0]
    nav = cenas == 'nav'
    cen = {} if nav else clean_prices(cenas)
    cols = ('Šķērsgriezums', 'Pirkšanas garums', 'Gab.', 'tm', 'm³', 'Cena / gab., €', 'Summa, €')
    widths = (40, 34, 18, 22, 22, 30, 30)
    body, tot, tot_m3, tot_tm, tot_net = [], 0.0, 0.0, 0.0, 0.0
    for (b, h), rows, net, joins in SP:
        k = f'c24 {b}x{h}|tm'
        pt = None if nav else (cen.get(k) if k in cen else default_price(k))
        st = m3_ = tm_ = 0.0
        for i, (L, n, tm, m3) in enumerate(rows):
            pc = pt * L / 1000 if pt else None
            body.append((f'C24 {b}×{h}' if i == 0 else '', f'{L / 1000:.1f} m'.replace('.', ','), str(n), _fmt(round(tm, 1)), f'{m3:.3f}'.replace('.', ','),
                         _eur(pc) if pc else '', _eur(pc * n) if pc else ''))
            st += (pc or 0) * n; m3_ += m3; tm_ += tm
        body.append(('', 'kopā ' + f'{b}×{h}', str(sum(r[1] for r in rows)), _fmt(round(tm_, 1)), f'{m3_:.3f}'.replace('.', ','),
                     f'atgriezumi {max(0, (1 - net / tm_) * 100):.0f} %' if tm_ else '', _eur(st) if st else ''))
        if joins:
            body.append(('', f'  {joins} salaidumi (detaļas > {c24_stock(m)[-1] / 1000:g} m)'.replace('.', ','), '', '', '', '', ''))
        tot += st; tot_m3 += m3_; tot_tm += tm_; tot_net += net
    g = [f'<text x="14" y="34" font-family="Barlow,Arial" font-size="4.6" font-weight="700" fill="{INK}">C24 kokmateriāli pēc pirkšanas garumiem</text>'
         f'<text x="{PW - 14}" y="34" font-family="Barlow,Arial" font-size="2.8" text-anchor="end" fill="{MUT}">garumi {", ".join(f"{L / 1000:.1f}".replace(".", ",") for L in c24_stock(m))} m (karkasa iestatījumos); griezums {KERF:g} mm</text>']
    t, yy = table_svg(14, 36, body, cols, widths, fs=3.0, rh=4.4, hdr_right=(2, 3, 4, 5, 6))
    g.append(t)
    g.append(f'<g font-family="Barlow,Arial"><rect x="14" y="{PH - 46}" width="{PW - 28}" height="20" fill="#f4f7fd" stroke="{ACC}" stroke-width=".4"/>'
             f'<text x="19" y="{PH - 38}" font-size="4" font-weight="700" fill="{INK}">Pirkt: {tot_tm:.0f} tm · {tot_m3:.2f} m³ (detaļās {tot_net:.0f} tm)</text>'.replace(f'{tot_m3:.2f}', f'{tot_m3:.2f}'.replace('.', ','))
             + f'<text x="19" y="{PH - 31.5}" font-size="2.8" fill="{MUT}">Karkasa detaļas (sienas, starpsienas, spāres, kores dēļi, mansarda{" paneļi; bez grīdas sijām, jo pamati ir plātne" if platne else " un grīdas paneļi"}) saliktas tirgus garumos ar mazāko atgriezumu; '
             'cena = tm cena × garums (bez PVN). Informatīvi: tāmes kopsummā C24 jau ir pīrāgu sadaļās.</text>'
             + (f'<text x="{PW - 19}" y="{PH - 38}" font-size="4" font-weight="700" text-anchor="end" fill="{INK}">C24 KOPĀ: {_eur(tot)} €</text>' if tot else '') + '</g>')
    D.frame('KOKMATERIĀLU PIRKŠANA', ''.join(g), 'C24 pēc tirgū pieejamiem garumiem: gabali, tm un m³ katram garumam')


def mat_key(r):
    """Materiāla atslēga cenu profilam (cena par pirkšanas vienību): C24 kokmateriāls pēc šķērsgriezuma (tm), latas pēc profila (gab.),
    siltumizolācija pēc nosaukuma (m³, neatkarīgi no biezuma), pārējais: nosaukums | izmērs | vienība."""
    unit = re.sub(r'\s*\(.*\)$', '', r[6])
    q = re.match(r'C24\s+(\d+)\s*[x×]\s*(\d+)', r[0])
    if q and r[3] == 'tm' and unit.startswith('tm'):
        return f'c24 {q.group(1)}x{q.group(2)}|tm'
    q = re.match(r'(\d+)×(\d+)', r[1])
    if unit.startswith('gab') and q:
        return f'lata {q.group(1)}x{q.group(2)}|{unit}'
    if unit == 'm³':
        return re.sub(r'\s+', ' ', f'{r[0]}|m³'.lower()).strip()
    return re.sub(r'\s+', ' ', f'{r[0]}|{r[1]}|{unit}'.lower()).strip()


def materials(T):
    """Unikālie tāmes materiāli (cenu profila rediģēšanai): [{key, nosaukums, izmers, vieniba, daudzums}]."""
    out = {}
    for _, _, _, rows in T['sekcijas']:
        for r in rows:
            if not r[0]:
                continue
            if len(r) > 7:   # logi: cenas sastāvdaļas (pamatcena, m², vērtnes) kā atsevišķas cenu profila pozīcijas
                for k, q in r[7].items():
                    nm, iz, vn = k.split('|')
                    o_ = out.setdefault(k, {'key': k, 'nosaukums': 'Logi' if nm == 'logi' else 'Ārdurvis', 'izmers': iz, 'vieniba': vn, 'daudzums': 0, 'noklusejums': default_price(k)})
                    o_['daudzums'] += q * r[5]
                continue
            k = mat_key(r)
            q = r[5] if isinstance(r[5], (int, float)) else 0
            if k in out:
                out[k]['daudzums'] += q
            else:
                b = k.split('|')[0]
                if k.startswith('c24 ') and k.endswith('|tm'):
                    nm, iz = 'C24 kokmateriāls', b[4:].replace('x', '×')
                elif k.startswith('lata '):
                    nm, iz = 'Lata / dēlis', b[5:].replace('x', '×')
                elif k.endswith('|m³'):
                    nm, iz = r[0], ''
                else:
                    nm, iz = r[0], r[1]
                out[k] = {'key': k, 'nosaukums': nm, 'izmers': iz, 'vieniba': k.split('|')[-1], 'daudzums': q, 'noklusejums': default_price(k)}
    return list(out.values())


def clean_prices(c):
    """{atslēga: cena} → tikai pozitīvi skaitļi (pieņem arī "12,5")."""
    out = {}
    for k, v in (c or {}).items():
        try:
            f = float(str(v).replace(',', '.').replace(' ', ''))
        except ValueError:
            continue
        if f > 0:
            out[str(k)] = f
    return out


def _eur(v):
    s = f'{v:,.2f}'.replace(',', ' ').replace('.', ',')
    return s


def _fmt(v):
    if isinstance(v, float):
        return f'{v:.2f}'.rstrip('0').rstrip(',.').replace('.', ',') if abs(v) < 100 else f'{v:.1f}'.replace('.', ',')
    return v


def pages(D, m, res, cenas=None, profils=''):
    """Tāmes lapas karkass_lapas Doc objektā (A3). cenas: {materiāla atslēga: € par pirkšanas vienību} no cenu profila; bez cenas ailes paliek tukšas."""
    from karkass_lapas import table_svg, PH, PW, INK, MUT, ACC, esc
    T = compute(m, res)
    cols = ('Nr.', 'Materiāls', 'Izmērs / profils', 'Aprēķins', 'Vien.', 'Rez. %', 'Pirkt', 'Pirkšanas vienība', 'Cena / vien., €', 'Summa, €')
    widths = (10, 108, 44, 22, 12, 13, 18, 50, 28, 26)
    blocks = []
    nr = 0
    nav = cenas == 'nav'   # projektā izvēlēts „bez cenām”
    cenas = {} if nav else clean_prices(cenas)
    n_def = set()

    def price(k):
        if nav:
            return None
        if k in cenas:
            return cenas[k]
        v = default_price(k)
        if v is not None:
            n_def.add(k)
        return v
    total, n_bez, sec_tot = 0.0, 0, []
    for key, title, note, rows in T['sekcijas']:
        body, st = [], 0.0
        for r in rows:
            pc = sm = ''
            if r[0]:
                nr += 1
                if len(r) > 7:
                    ps_ = [price(k) for k in r[7]]
                    c = None if any(v is None for v in ps_) else round(sum(v * q for v, q in zip(ps_, r[7].values())), 2)
                else:
                    c = price(mat_key(r))
                if c is not None and isinstance(r[5], (int, float)):
                    v = c * r[5]
                    st += v
                    pc, sm = _eur(c), _eur(v)
                else:
                    n_bez += 1
            body.append((str(nr) if r[0] else '', r[0] or r[1], r[1] if r[0] else '', _fmt(r[2]), r[3], r[4], _fmt(r[5]) if isinstance(r[5], float) else r[5], r[6], pc, sm))
        if not nav:
            body.append(('', 'Kopā sadaļā', '', '', '', '', '', '', '', _eur(st)))
        total += st
        sec_tot.append((title, st))
        blocks.append((title, note, body))
    pages_, cur, y = [], [], 0
    for b in blocks:
        h = 10 + 4.4 * (len(b[2]) + 1)
        if cur and y + h > 212:
            pages_.append(cur)
            cur, y = [], 0
        cur.append(b)
        y += h
    if cur:
        pages_.append(cur)
    for pi, grp in enumerate(pages_):
        g, yy = [], 30
        for title, note, body in grp:
            g.append(f'<text x="14" y="{yy + 4}" font-family="Barlow,Arial" font-size="4.6" font-weight="700" fill="{INK}">{esc(title)}</text>'
                     f'<text x="{PW - 14}" y="{yy + 4}" font-family="Barlow,Arial" font-size="2.8" text-anchor="end" fill="{MUT}">{esc(note)}</text>')
            t, yy = table_svg(14, yy + 6, body, cols, widths, fs=3.0, rh=4.4, hdr_right=(3, 5, 6, 8, 9))
            g.append(t)
            yy += 6
        if pi == len(pages_) - 1:
            tm, m3 = T['kokmateriali']
            g.append(f'<g font-family="Barlow,Arial"><rect x="14" y="{PH - 46}" width="{PW - 28}" height="20" fill="#f4f7fd" stroke="{ACC}" stroke-width=".4"/>'
                     f'<text x="19" y="{PH - 38}" font-size="4" font-weight="700" fill="{INK}">Kokmateriāli kopā (C24): {tm:.0f} tm · {m3:.2f} m³</text>'.replace(f'{m3:.2f}', f'{m3:.2f}'.replace('.', ','))
                     + f'<text x="19" y="{PH - 31.5}" font-size="2.8" fill="{MUT}">Daudzumi pēc projekta ģeometrijas; pirkšanas daudzums noapaļots uz augšu (loksnes, ruļļi, latu gabali {str(LATA_M).replace(".", ",")} m). '
                     + ((f'Cenas bez PVN, par pirkšanas vienību: ' + (f'profils „{esc(profils)}”' if cenas else '') + (('; ' if cenas else '') + f'{len(n_def)} poz. noklusējuma tirgus cenas (LV, 11.2026, aptuveni)' if n_def else '') + '; summa = pirkt × cena.' + (f' {n_bez} pozīcijām cenas nav.' if n_bez else '')) if not nav else 'Cenu kolonnas aizpildāmas; summa = pirkt × cena.') + '</text>'
                     + (f'<text x="{PW - 19}" y="{PH - 38}" font-size="4" font-weight="700" text-anchor="end" fill="{INK}">KOPĀ: {_eur(total)} €' + (' *' if n_bez else '') + '</text>'
                        f'<text x="{PW - 19}" y="{PH - 28}" font-size="2.8" text-anchor="end" fill="{MUT}">' + esc(' · '.join(f'{t.split(" ")[0]} {_eur(v)}' for t, v in sec_tot)) + '</text>'
                        if not nav else f'<text x="{PW - 19}" y="{PH - 38}" font-size="4" font-weight="700" text-anchor="end" fill="{INK}">KOPĀ: ________ €</text>') + '</g>')
        D.frame('MATERIĀLU TĀME' + (f' ({pi + 1}/{len(pages_)})' if len(pages_) > 1 else ''), ''.join(g),
                'pa pīrāgiem (slāņi no ārpuses uz iekšu); daudzums, rezerve un pirkšanas daudzums')
    return {'sec': sec_tot, 'total': total, 'nav': nav, 'n_bez': n_bez, 'laukumi': T['laukumi'], 'profils': profils if cenas else ''}


def total_page(D, m, S):
    """Pēdējā lapa: MĀJAS MATERIĀLU IZMAKSAS KOPĀ (sadaļu summas no tāmes, bez PVN, PVN 21 %, ar PVN, €/m²)."""
    from karkass_lapas import table_svg, PH, PW, INK, MUT, ACC, esc
    if not S or S['nav']:
        return
    A = S['laukumi'].get('grida') or 0
    rows = [(t, _eur(v), f'{v / S["total"] * 100:.0f} %' if S['total'] else '') for t, v in S['sec']]
    t, yy = table_svg(60, 50, rows, ('Sadaļa', 'Summa bez PVN, €', 'Daļa'), (190, 60, 50), fs=4.2, rh=7.5, hdr_right=(1,))
    tot, pvn = S['total'], S['total'] * 0.21
    big = lambda y, a, b, sz=6, w='700', c=INK: (f'<text x="66" y="{y}" font-family="Barlow,Arial" font-size="{sz}" font-weight="{w}" fill="{c}">{esc(a)}</text>'
                                              f'<text x="{60 + 300 - 6}" y="{y}" font-family="Barlow,Arial" font-size="{sz}" font-weight="{w}" text-anchor="end" fill="{c}">{esc(b)}</text>')
    y0 = yy + 14
    g = [f'<text x="60" y="40" font-family="Barlow,Arial" font-size="7" font-weight="700" fill="{INK}">MĀJAS MATERIĀLU IZMAKSAS KOPĀ</text>', t,
         f'<rect x="60" y="{y0}" width="300" height="46" fill="#f4f7fd" stroke="{ACC}" stroke-width=".5"/>',
         big(y0 + 11, 'Kopā bez PVN', _eur(tot) + ' €', 5.2, '600'),
         big(y0 + 21, 'PVN 21 %', _eur(pvn) + ' €', 4.4, '400', MUT),
         big(y0 + 36, 'KOPĀ AR PVN', _eur(tot + pvn) + ' €', 8),
         f'<text x="60" y="{y0 + 56}" font-family="Barlow,Arial" font-size="3.6" fill="{INK}">Uz 1 m² apbūves ({A:.1f} m²): {_eur(tot / A) if A else "–"} € bez PVN · {_eur((tot + pvn) / A) if A else "–"} € ar PVN</text>'.replace(f'{A:.1f}', f'{A:.1f}'.replace('.', ',')),
         f'<text x="60" y="{y0 + 64}" font-family="Barlow,Arial" font-size="3" fill="{MUT}">Tikai materiāli pēc tāmes (pīrāgi, logi, ārdurvis); bez darba, transporta, pamatiem, inženiertīkliem un apdares iekšā. '
         + (f'Cenas: profils „{esc(S["profils"])}” + noklusējuma tirgus cenas. ' if S['profils'] else 'Noklusējuma tirgus cenas (LV, 11.2026, aptuveni). ')
         + (f'{S["n_bez"]} pozīcijām cenas nav.' if S['n_bez'] else '') + '</text>']
    D.frame('IZMAKSAS KOPĀ', ''.join(g), 'mājas materiālu izmaksas pa sadaļām, ar un bez PVN')


if __name__ == '__main__':
    mdl = json.load(open(sys.argv[1], encoding='utf-8'))
    T = compute(mdl, KK.generate(mdl))
    for key, title, note, rows in T['sekcijas']:
        print(f'== {title}  ({note})')
        for r in rows:
            print('   ', ' | '.join(str(_fmt(c)) for c in r))
    print('Kokmateriāli: %.0f tm, %.2f m³' % T['kokmateriali'])
