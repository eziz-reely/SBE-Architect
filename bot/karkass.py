"""Karkass ražošanai: model.json -> sienu paneļi (statņi, gulšņi, pārsedzes, ailas), spāres, detaļu saraksti.

    python karkass.py <model.json>          # dati un kopsavilkums konsolē
    python karkass_lapas.py <model.json>    # A3 ražošanas lapas (1. lapa = skice)

Sinhronizēts ar projektu: kontūra (arī L un robi), logi un durvis, starpsienas, jumts (arī L jumts ar ieleju) un pīrāgu slāņi
(projekts.piragi_layers: karkasa biezums C24 45x145 vai 45x195, slāņi ārpus karkasa nosaka karkasa atkāpi no fasādes).
Mērvienības mm. Panelis: u = garums gar sienu no kreisā gala, skatoties no ārpuses; z = augstums no grīdas virsas (±0,000).
Pieņēmumi ir PIE sarakstā (redzami lapās). Prototips no projekta failiem karkass/kods/karkass.py.
"""
import json
import math
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import archicad  # noqa: E402  sienu asis, starpsienas, ailas no model.json
import kontura as KT  # noqa: E402

B = 45.0                 # dēļa biezums
CC, CLEAR_MAX = 600.0, 555.0
KD = 145.0                   # karkasa statņa dziļums (kastes pagrieztā statņa platums); generate() uzstāda no ārsienas karkasa
MIN_GAP = 40.0               # mazākā atstarpe starp pēdējo statni un bloku; ja mazāka, pēdējo posmu dala uz pusēm
HDR_BOT = 2130.0         # pārsedzes apakša (durvīm un logiem, kuru augša tuvu)
SPARE_CC = 600.0
JMID = 0.0                    # vidējo jumta paneļu platums (karkass_iest.jumta_vid_pl), malējie = atlikums / 2
JPAN = 0                      # jumta paneļu skaits slīpnē (karkass_iest.jumta_paneli; 0 = automātiski)
ROOF_W = 2400.0               # jumta paneļa max platums gar sienu (GENERATE roof_w; LIKUMI S05 saka ≤ 3500)
RDJ = 195.0                   # spāres augstums (generate() uzstāda no jumta pīrāga)
RBH = 145.0                   # kores dēlis (jumta paneļa gals, ieiet frontona ligzdā) 45×145
GOV = False                   # jumtam pārkare pār frontonu: kores dēļi iegrimst frontona ligzdā 90×145 (generate() uzstāda)
PL_EDGE = 35.0                # ar pārkari: jumta panelis (un augšgulsnis) beidzas 35 mm pirms jumta malas
GSP = 10.0                    # ar pārkari: spāres atstarpe no frontona iekšmalas un no fasādes ārmalas (EZIZ 2026-11-29)

# Iestatījumi no modeļa (projekts.karkass_iest); generate() tos ielasa. Augšgulsnis vienmēr viens.
NB, NT = 1, 1                 # apakšgulšņu skaits (plātnes pamatiem 2, stabveida 1), augšgulšņu skaits
UZL_W, UZL_H = 0.0, 0.0       # ailas uzlaide platumā un augstumā (kopā, mm)
LOGU_DUBULTI = True           # loga ailas malās divi vertikāli statņi (balsts + pilnais) vai tikai viens pilnais
PASTIPR = True                # loga pārsedze un palodze dubultas (pastiprinātas) vai vienkāršas


SP = 30.0                     # palodzes profils (projekts.palodzes_prof: on, h); specifikācijā tas ir logam klāt, aila no ±0 paliek tāda pati


SEAT = 50.0   # spāres iezāģis pa vertikāli (lietotāja likums); garensienas augšgulsnis ir par SEAT augstāk par spāres apakšu karkasa ārmalā


def apply_settings(m):
    global NB, UZL_W, UZL_H, LOGU_DUBULTI, PASTIPR, SP, JPAN, JMID
    sp = (m.get('projekts') or {}).get('palodzes_prof') or {}
    SP = 0.0 if sp.get('on') is False else (float(sp.get('h')) if float(sp.get('h') or 0) > 0 else 30.0)
    s = (m.get('projekts') or {}).get('karkass_iest') or {}
    # apakšgulšņi: pēc noklusējuma pēc pamatiem (plātne 2, stabveida 1); karkasa iestatījumos var uzlikt ar roku
    nb = int(s.get('apaksgulsni') or 0)
    NB = nb if nb in (1, 2) else (2 if (m.get('projekts') or {}).get('pamati', 'stabveida') == 'platne' else 1)
    UZL_W = max(0.0, min(100.0, float(s.get('uzlaide_w') or 0)))
    UZL_H = max(0.0, min(100.0, float(s.get('uzlaide_h') or 0)))
    # aila: pastiprināta (noklusējums: pilnais + dalītais statnis katrā pusē) vai nepastiprināta (viens pilnais statnis, vienkārša pārsedze)
    LOGU_DUBULTI = False
    PASTIPR = (s.get('aila_tips') or ('nepastiprinata' if s.get('logu_pastiprinajums') is False else 'pastiprinata')) != 'nepastiprinata'
    JPAN = max(0, min(12, int(s.get('jumta_paneli') or 0)))
    JMID = max(0.0, float(s.get('jumta_vid_pl') or 0))   # vidējo jumta paneļu apaļais platums (0: visi vienādi)   # cik paneļos dala katru jumta slīpni (0: automātiski pēc ROOF_W)

PIE = [
    "Karkasa ārmala = fasādes ārmala mīnus slāņi ārpus karkasa (pīrāgs S-04). Ārsienas karkass C24 45×{D:.0f}, statņi c/c 600 (tīrā atstarpe ≤ 555).",
    "Stūri: garenvirziena (garāko) sienu paneļi iet cauri līdz ārmalai, šķērssienas pieiet pie to iekšējās šķautnes; iekšējā stūrī caurejošais panelis ir garāks par karkasa biezumu.",
    "Ārsienu augšmala seko jumta apakšai (frontonos slīpi), bet ne zemāk par augšgulšņa virsu: spāres apakša karkasa ārmalā + 50 mm iezāģis (frontona galā horizontāls posms). Augšgulsnis viens; apakšgulšņi {NB} (plātnes pamatiem 2, stabveida pamatiem 1).",
    "Aila = loga vai durvju izmērs no projekta; ja ailas augša tuvāk par 150 mm no 2130, pārsedzes apakša = 2130. Pārsedze 45 plakaniski + 45×{D:.0f} uz šķautnes.",
    "Starpsienas no plāna (karkass = sienas biezums mīnus apšuvums), augstums = griesti; gali līdz ārsienas karkasa iekšmalai.",
    "Spāres C24 45×{DJ:.0f} c/c 600 pa jumta plaknēm ar iezāģi 50 mm uz augšgulšņa (bez pārkares gals vertikāls karkasa ārmalā); L jumtam ielejas spāres saīsinātas pēc ielejas līnijas.",
]


# ---------------------------------------------------------------- pīrāgi
def layers_of(m):
    """Projekta pīrāgi: mm-config.json slāņi + projekts.piragi_layers (redaktorā labotie)."""
    cfg = json.load(open(os.path.join(HERE, 'sablons', 'mm-config.json'), encoding='utf-8'))
    L = {k: {'name': v['name'], 'layers': [list(l) for l in v['layers']]} for k, v in cfg['layers'].items()}
    pr = m.get('projekts') or {}
    for k, v in (pr.get('piragi_layers') or {}).items():
        L.setdefault(k, {'name': k, 'layers': []})['layers'] = [list(l) for l in v]
    for k, v in (pr.get('piragi_names') or {}).items():
        if k in L and v:
            L[k]['name'] = v
    return L


def frame_of(layers, default=145.0):
    """(karkasa biezums, slāņu biezums ārpus karkasa) no pīrāga: karkass = pirmais slānis ar tipu 'i' (vai nosaukumā C24)."""
    off = 0.0
    for l in layers:
        t = float(l[1] or 0)
        kind = l[2] if len(l) > 2 else ''
        if kind == 'i' or str(l[0]).upper().startswith('C24') and t >= 95:
            return t, off
        if kind != 'n':
            off += t
    return default, off


# ---------------------------------------------------------------- jumts
def _poly_area(P):
    return abs(sum(P[i][0] * P[(i + 1) % len(P)][1] - P[(i + 1) % len(P)][0] * P[i][1] for i in range(len(P)))) / 2


def roof_geom(m):
    """Jumta ģeometrija: z(x, y) jumta apakša, plaknes [(nosaukums, punkti3d, tan)], spāres [(plakne, garums)], ielejas garumi.
    Divslīpju taisnstūris (kore gar x) vai L, T, U jumts ar ielejām (tā pati loģika kā sablons/mm-roofl.js)."""
    J = m.get('jumts') or {}
    pr = m.get('projekts') or {}
    W, D = float(m['W']), float(m['D'])
    pitch = float(J.get('pitch') or 30)
    tan = math.tan(math.radians(pitch))
    eave = float(J.get('eave') or 2600)
    ov = float(J.get('ov') or 0)
    OS = pr.get('ov_side') or {}
    od = lambda q: float(OS[q]) if OS.get(q) is not None else ov
    notes = []
    if float(J.get('hip') or 0) or (str(J.get('forma', '')).startswith(('cetr', 'četr')) and not OS):
        notes.append('Četrslīpju jumts: spāres rēķinātas kā divslīpju jumtam (pārbaudīt)')
    if str(J.get('forma', '')) == 'parapets':
        notes.append('Plakans jumts ar parapetu: spāres rēķinātas aptuveni kā divslīpju jumtam (pārbaudīt)')
    K = m.get('kontura') or {}
    poly = KT.P_full(K) if (K.get('bloki') and len(K['bloki']) > 1) else (m.get('poly') or [[0, 0], [W, 0], [W, D], [0, D]])
    Lon = J.get('L') is not False and (J.get('L') or len(K.get('bloki') or []) >= 2) and not float(J.get('hip') or 0) and not str(J.get('forma', '')).startswith(('cetr', 'četr', 'vienslip', 'parapet'))
    if Lon:
        g = _roofL(poly, W, D, tan, eave, od, J)
        if g:
            g['notes'] = notes
            return g
    oN, oS, oW, oE = od('north'), od('south'), od('west'), od('east')
    if str(J.get('forma', '')) == 'vienslipa':   # vienslīpu jumts: viena plakne (tā pati loģika kā cad.js monoFacade)
        g = _roof_mono(m, W, D, J, od)
        g['notes'] = notes
        return g
    # divslīpju: kore gar x vidū
    z = lambda x, y: eave + tan * min(y, D - y)
    hr = eave + tan * D / 2
    planes = [('Ziemeļu slīpne', [(-oW, -oN, eave - oN * tan), (W + oE, -oN, eave - oN * tan), (W + oE, D / 2, hr), (-oW, D / 2, hr)], tan),
              ('Dienvidu slīpne', [(-oW, D + oS, eave - oS * tan), (W + oE, D + oS, eave - oS * tan), (W + oE, D / 2, hr), (-oW, D / 2, hr)], tan)]
    cos = math.cos(math.atan(tan))
    n = math.ceil((W + oW + oE - B) / SPARE_CC) + 1
    off = frame_of(layers_of(m)['S1']['layers'])[1]   # bez pārkares spāre sākas karkasa ārmalā
    sp = [(planes[0][0], (D / 2 + (oN if oN > 0 else -off)) / cos)] * n + [(planes[1][0], (D / 2 + (oS if oS > 0 else -off)) / cos)] * n
    return {'z': z, 'planes': planes, 'spares': sp, 'ielejas': [], 'kore': [W + oW + oE], 'poly': poly, 'notes': notes, 'ridge': hr}


MONO_HI = {'north': 'south', 'south': 'north', 'east': 'west', 'west': 'east'}


def mono_of(m):
    """Vienslīpu jumta dati no model.json jumts (forma vienslipa) vai None: fall = krituma (zemā) puse, lo/hi = sienu augšas, tn = slīpums."""
    J = m.get('jumts') or {}
    if str(J.get('forma', '')) != 'vienslipa':
        return None
    fall = J.get('krit') if J.get('krit') in MONO_HI else 'south'
    W, D = float(m['W']), float(m['D'])
    run = D if fall in ('north', 'south') else W
    lo = float(J.get('h_zema') or J.get('eave') or 2600)
    hi = float(J.get('h_augsta') or lo + 900)
    prof = ('west', 'east') if fall in ('north', 'south') else ('north', 'south')
    return {'fall': fall, 'high': MONO_HI[fall], 'prof': prof, 'run': run, 'lo': lo, 'hi': hi, 'tn': (hi - lo) / run}


def _roof_mono(m, W, D, J, od):
    M = mono_of(m)
    f, tn, lo = M['fall'], M['tn'], M['lo']
    q = {'south': lambda x, y: D - y, 'north': lambda x, y: y, 'east': lambda x, y: W - x, 'west': lambda x, y: x}[f]   # attālums no zemās sienas ārmalas
    z = lambda x, y: lo + q(x, y) * tn
    oN, oS, oW, oE = od('north'), od('south'), od('west'), od('east')
    pts = [(-oW, -oN), (W + oE, -oN), (W + oE, D + oS), (-oW, D + oS)]
    planes = [('Jumta slīpne', [(x, y, z(x, y)) for x, y in pts], tn)]
    cos = math.cos(math.atan(tn))
    off = frame_of(layers_of(m)['S1']['layers'])[1]
    oL, oH = od(f), od(M['high'])
    span = (W + oW + oE) if f in ('north', 'south') else (D + oN + oS)
    n = math.ceil((span - B) / SPARE_CC) + 1
    sp = [(planes[0][0], (M['run'] + (oL if oL > 0 else -off) + (oH if oH > 0 else -off)) / cos)] * n
    return {'z': z, 'planes': planes, 'spares': sp, 'ielejas': [], 'kore': [], 'poly': [[0, 0], [W, 0], [W, D], [0, D]], 'ridge': z(*{'south': (0, 0), 'north': (0, D), 'east': (0, 0), 'west': (W, 0)}[f]), 'mono': M}


def roof_wings(poly):
    """Jumta korpusi: galvenā josla visā mājas garumā un spārni tai sānos (tas pats, kas roofWings failā sablons/mm-roofl.js).
    → {'A': kores ass (0 = x, 1 = y), 'q0', 'q1', 'wings': [{'a', 'b', 'lo', 'len'}]} vai None."""
    n = len(poly)
    if n < 6 or any(abs(poly[i][0] - poly[i - 1][0]) >= 1 and abs(poly[i][1] - poly[i - 1][1]) >= 1 for i in range(n)):
        return None

    def ins(x, y):
        c = False
        for i in range(n):
            a, b = poly[i], poly[i - 1]
            if (a[1] > y) != (b[1] > y) and x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]:
                c = not c
        return c
    best = None
    for A in (0, 1):
        us, qs = sorted({round(p[A]) for p in poly}), sorted({round(p[1 - A]) for p in poly})
        rows = []
        for q0, q1 in zip(qs, qs[1:]):
            R, q = [], (q0 + q1) / 2
            for u0, u1 in zip(us, us[1:]):
                u = (u0 + u1) / 2
                if not (ins(q, u) if A else ins(u, q)):
                    continue
                if R and R[-1][1] == u0:
                    R[-1][1] = u1
                else:
                    R.append([u0, u1])
            rows.append(R)
        full = [r == [[us[0], us[-1]]] for r in rows]
        for k0 in range(len(rows)):
            if not full[k0] or (k0 and full[k0 - 1]):
                continue
            k1 = k0
            while k1 + 1 < len(rows) and full[k1 + 1]:
                k1 += 1
            wings, ok = [], True
            for st, d, lo in ((k0 - 1, -1, True), (k1 + 1, 1, False)):
                act, k = None, st
                while ok and 0 <= k < len(rows):
                    h = qs[k + 1] - qs[k]
                    if act is None:
                        act = [{'a': r[0], 'b': r[1], 'lo': lo, 'len': h} for r in rows[k]]
                        wings += act
                    else:
                        nx = [next((w for w in act if [w['a'], w['b']] == r), None) for r in rows[k]]
                        if None in nx:
                            ok = False
                            break
                        for w in nx:
                            w['len'] += h
                        act = nx
                    k += d
            if not ok or not wings:
                continue
            dm = qs[k1 + 1] - qs[k0]
            key = (100 if any(w['b'] - w['a'] > dm + 1 for w in wings) else 0) + len(wings)
            if best is None or key < best['key']:
                best = {'key': key, 'A': A, 'q0': qs[k0], 'q1': qs[k1 + 1], 'wings': wings}
    return best


def _roofL(poly, W, D, tan, eave, od, J):
    """L, T, U jumts: galvenais divslīpju jumts un katram spārnam savs, ar ielejām (roofL failā sablons/mm-roofl.js)."""
    BW = roof_wings(poly)
    if not BW:
        return None
    A, U, dm = BW['A'], (D if BW['A'] else W), BW['q1'] - BW['q0']
    s = 1 if any(w['lo'] for w in BW['wings']) else -1
    v0 = BW['q0'] if s > 0 else BW['q1']
    if A:
        sd = {'u0': 'north', 'u1': 'south', 'far': 'east' if s > 0 else 'west', 'wg': 'west' if s > 0 else 'east'}
    else:
        sd = {'u0': 'west', 'u1': 'east', 'far': 'south' if s > 0 else 'north', 'wg': 'north' if s > 0 else 'south'}
    h = lambda d: eave + d * tan
    hr, oN, oF = h(dm / 2), od(sd['wg']), od(sd['far'])
    WG = []
    for w in BW['wings']:
        near, hw = w['lo'] == (s > 0), (w['b'] - w['a']) / 2
        tMax = (dm / 2) * tan / hw
        t = tMax if J.get('kore_kopiga') else (math.tan(math.radians(float(J['pitch_sparns']))) if J.get('pitch_sparns') else tan)
        t = min(t if t > 0 else tan, tMax)
        o, hg = oN if near else oF, eave + hw * t
        WG.append({'a': w['a'], 'b': w['b'], 'wc': (w['a'] + w['b']) / 2, 'dw': w['len'], 'near': near, 't': t, 'hg': hg, 'o': o, 'os': o * tan / t, 'vR': (hg - eave) / tan})
    WG.sort(key=lambda w: (not w['near'], w['a']))
    o0 = next((w['os'] for w in WG if w['a'] == 0), od(sd['u0']))
    o1 = next((w['os'] for w in WG if w['b'] == U), od(sd['u1']))
    w3 = lambda u, v, zz: ((v0 + s * v, u, zz) if A else (u, v0 + s * v, zz))
    hW = lambda w, u: eave + min(u - w['a'], w['b'] - u) * w['t']

    def z(x, y):
        u, q = (y, x) if A else (x, y)
        v = (q - v0) * s
        cand = [w for w in WG if w['near'] == (v <= dm / 2)]
        if (v < 0 or v > dm) and cand:
            return hW(min(cand, key=lambda w: abs(u - w['wc']) - (w['b'] - w['a']) / 2), u)
        return max([h(min(v, dm - v))] + [hW(w, u) for w in cand if w['a'] < u < w['b']])

    def half(near):
        f, o, e = (lambda v: v if near else dm - v), (oN if near else oF), []
        e.append((-o0, f(-o), h(-o)))
        for w in WG:
            if w['near'] == near:
                e += [(w['a'] - w['os'], f(-o), h(-o)), (w['wc'], f(w['vR']), w['hg']), (w['b'] + w['os'], f(-o), h(-o))]
        return e + [(U + o1, f(-o), h(-o)), (U + o1, dm / 2, hr), (-o0, dm / 2, hr)]
    farw = any(not w['near'] for w in WG)
    P = [('Galvenā tālā slīpne' + (' ar ieleju' if farw else ''), half(False), tan), ('Galvenā slīpne ar ieleju', half(True), tan)]
    for i, w in enumerate(WG):
        f = (lambda v, w=w: v if w['near'] else dm - v)
        nm, zz, end = f'{i + 1}. spārna slīpne ' if len(WG) > 1 else 'Spārna slīpne ', h(-w['o']), f(-w['dw'] - w['o'])
        for k_, ue in ((1, w['a'] - w['os']), (2, w['b'] + w['os'])):
            P.append((f'{nm}{k_}', [(ue, end, zz), (ue, f(-w['o']), zz), (w['wc'], f(w['vR']), w['hg']), (w['wc'], end, w['hg'])], w['t']))
    planes = [(n_, [w3(*p) for p in pts], t_) for n_, pts, t_ in P]
    cosM, sp = math.cos(math.atan(tan)), []
    # galvenās slīpnes: pilnas spāres, spārna platumā no ielejas līdz korei
    n = math.ceil((U + o0 + o1 - B) / SPARE_CC) + 1
    for (nm, _, _), near, o in ((P[0], False, oF), (P[1], True, oN)):
        for i in range(n):
            u, run = -o0 + B / 2 + i * (U + o0 + o1 - B) / (n - 1), dm / 2 + o
            for w in WG:
                hs = w['wc'] - w['a'] + w['os']
                if w['near'] == near and abs(u - w['wc']) < hs:
                    run = dm / 2 - (-o + (w['vR'] + o) * (1 - abs(u - w['wc']) / hs))
            if run > 50:
                sp.append((nm, run / cosM))
    # spārna slīpnes: spāres perpendikulāri spārna korei, ielejas zonā līdz ielejai
    iel, kore = [], [U + o0 + o1]
    for i, w in enumerate(WG):
        hs, span_v = w['wc'] - w['a'] + w['os'], w['vR'] + w['dw'] + w['o']
        nw, cosW = math.ceil((span_v - B) / SPARE_CC) + 1, math.cos(math.atan(w['t']))
        for side in (P[2 + 2 * i][0], P[3 + 2 * i][0]):
            for k_ in range(nw):
                v = -w['dw'] - w['o'] + B / 2 + k_ * (span_v - B) / (nw - 1)
                run = hs if v <= -w['o'] else hs * (1 - (v + w['o']) / (w['vR'] + w['o']))
                if run > 50:
                    sp.append((side, run / cosW))
        iel += [math.sqrt(hs ** 2 + (w['vR'] + w['o']) ** 2 + (w['hg'] - h(-w['o'])) ** 2)] * 2
        kore.append(span_v)
    return {'z': z, 'planes': planes, 'spares': sp, 'ielejas': iel, 'kore': kore, 'poly': poly, 'ridge': max([hr] + [w['hg'] for w in WG]),
            'dm': dm, 'tanW': max(WG, key=lambda w: w['hg'])['t']}


def roof_area(g):
    """Jumta plakņu laukums pa slīpumu, m²."""
    return sum(_poly_area([(p[0], p[1]) for p in pts]) / math.cos(math.atan(t)) for _, pts, t in g['planes']) / 1e6


# ---------------------------------------------------------------- paneļi
def _r(v):
    return round(v, 1)


class Panel:
    def __init__(self, pid, kind, L, top, D, note=''):
        self.id, self.kind, self.L, self.top, self.D, self.note = pid, kind, L, top, D, note   # top: [(u, z)] augšgulšņa augšmala
        self.m, self.opens, self.warn = [], [], []

    def top_at(self, u):
        T = self.top
        if u <= T[0][0]:
            return T[0][1]
        for (u0, z0), (u1, z1) in zip(T, T[1:]):
            if u <= u1:
                return z0 + (z1 - z0) * (u - u0) / ((u1 - u0) or 1)
        return T[-1][1]

    def slope_at(self, u):
        T = self.top
        for (u0, z0), (u1, z1) in zip(T, T[1:]):
            if u0 - 1e-6 <= u <= u1 + 1e-6 and u1 > u0:
                return (z1 - z0) / (u1 - u0)
        return 0.0

    def add(self, name, role, u0, u1, z0, z1, length=None, w=None, cut=None):
        self.m.append({'nos': name, 'loma': role, 'u0': _r(u0), 'u1': _r(u1), 'z0': _r(z0), 'z1': _r(z1), 'b': B, 'h': w or self.D,
                       'garums': _r(length if length is not None else max(u1 - u0, z1 - z0)), 'cut': cut})
        return self.m[-1]

    def area(self):
        """(bruto, neto bez ailām) m²."""
        T = self.top
        gross = sum((u1 - u0) * (z0 + z1) / 2 for (u0, z0), (u1, z1) in zip(T, T[1:])) / 1e6
        net = gross - sum((o['u1'] - o['u0']) * (o['head'] - o['sill']) for o in self.opens) / 1e6
        return gross, net


def _simplify(pts, tol=0.6):
    out = [pts[0]]
    for i in range(1, len(pts) - 1):
        a, b, c = out[-1], pts[i], pts[i + 1]
        zc = a[1] + (c[1] - a[1]) * (b[0] - a[0]) / ((c[0] - a[0]) or 1)
        if abs(zc - b[1]) > tol:
            out.append(b)
    out.append(pts[-1])
    res = [out[0]]   # bez sīkiem posmiem (< 60 mm): no tuviem punktiem paliek augstākais (kore)
    for q in out[1:-1]:
        if len(res) > 1 and q[0] - res[-1][0] < 60:
            if q[1] > res[-1][1]:
                res[-1] = q
        else:
            res.append(q)
    if len(res) > 1 and out[-1][0] - res[-1][0] < 60:
        res.pop()
    out = res + [out[-1]]
    return [(_r(u), _r(z)) for u, z in out]


def _fill(a, b, mk):
    """Statņi c/c 600 tīrajā atstarpē [a, b], neviena atstarpe > 555."""
    g = b - a
    if g <= CLEAR_MAX + 1e-6:
        return
    k = math.ceil((g - CLEAR_MAX) / CC - 1e-9)
    pos = [a + CLEAR_MAX + CC * i for i in range(k)]
    rem = g - (CLEAR_MAX + CC * (k - 1) + B)             # atlikusī atstarpe aiz pēdējā statņa
    if rem < MIN_GAP:
        # pēdējā atstarpe < 40 mm: pēdējo statni nevelk, pēdējo posmu līdz atstarpes galam dala ar statni uz pusēm
        start = (pos[k - 2] + B) if k > 1 else a
        span = b - start - B                              # divu vienādu posmu kopējais tīrais platums
        pos = pos[:k - 1] + [start + span / 2]
    for p in pos:
        mk(p)


def gwin_frame(P, o, i, ops, fixed, stud, sl):
    """Frontona slīpā loga (piecstūra) konstrukcija. Aila = logs + 20 sānos, +20 augšā (perpendikulāri slīpumam), +40 apakšā.
    Dubulti statņi abās malās līdz jumtam, palodzes gulsnis ar īsstatņiem zem tā, horizontāls visā ailā pleca augstumā,
    slīpas pārsedzes virs ailas pa abām jumta slīpnēm un īsstatņi virs pārsedzes ik pa 600 no kores puses."""
    zb = NB * B
    if o.get('stack'):   # logs uz apakšējās ailas: malas pie apakšējās ailas pilnajiem statņiem (kopīgi statņi, bez pārklāšanās)
        kl = [q['u1'] for q in P.m if q['nos'].startswith('VERT') and q['z0'] <= zb + 1 and q['z1'] > o['sill'] and o['u0'] - 3 * B <= q['u1'] <= o['u0'] + B + 20]
        kr = [q['u0'] for q in P.m if q['nos'].startswith('VERT') and q['z0'] <= zb + 1 and q['z1'] > o['sill'] and o['u1'] - B - 20 <= q['u0'] <= o['u1'] + 3 * B]
        if kl:
            o['u0'] = max(kl); o['snap_l'] = True   # apakšējās ailas pilnais malas statnis = šī loga malas statnis (otru nepievieno)
        if kr:
            o['u1'] = min(kr); o['snap_r'] = True
    a0, a1, z0, gap = o['u0'], o['u1'], o['sill'], o['gap']
    if o.get('stack'):   # apakšējās ailas īsstatņi virs pārsedzes beidzas zem loga gulšņa (pirms rāmē logu)
        for q in list(P.m):
            if q['nos'].startswith('VERT') and q['u0'] >= a0 - 1 and q['u1'] <= a1 + 1 and q['z1'] > z0 - B + 1:
                if q['z0'] >= z0 - B - 20 or ('grope' in (q.get('cut') or '') and z0 - B - q['z0'] <= P.D + B + 20):   # atlikums paliktu pārsedzes gropē
                    P.m.remove(q)
                else:
                    q.update(nos='VERT.STATNIS', z1=_r(z0 - B), garums=_r(z0 - B - q['z0']), cut=None)
    share_l = o.get('snap_l') or (i > 0 and 0 <= a0 - ops[i - 1]['u1'] <= 4 * B + 20)     # ailas tuvāk par 4×45+20: starp tām tikai 2 statņi
    share_r = o.get('snap_r') or (i + 1 < len(ops) and 0 <= ops[i + 1]['u0'] - a1 <= 4 * B + 20)
    tp = lambda u: P.top_at(u) - gap + 20 * sl(u)       # ailas augšmala (jumta apakša - sprauga + 20 perpendikulāri)
    if o.get('line'):   # trapece ar roku: loga augšmala pa ievadīto līniju (augstums + leņķis), aila +20 perpendikulāri
        la_, za_, lb_, zb_ = o['line']
        kl_ = (zb_ - za_) / ((lb_ - la_) or 1)
        tp = lambda u: za_ + kl_ * (u - la_) + 20 * math.sqrt(1 + kl_ * kl_)
    under = lambda u: P.top_at(u) - NT * B * sl(u)      # zem augšgulšņa
    for side, edge, shared in (('l', a0, share_l), ('r', a1, share_r)):
        kx = edge - B if side == 'l' else edge
        for j in range(1 if shared else 2):     # malas statņi: dubulti (blakus ailām kopīgi)
            stud(kx - j * B if side == 'l' else kx + j * B, 'king')
    lo_f, hi_f = a0 - B - (0 if share_l else B), a1 + B + (0 if share_r else B)
    fixed.append((lo_f, hi_f))
    if o.get('stack'):   # logs stāv uz durvju/loga pārsedzes zem tā: gulsnis uz pārsedzēm starp malu statņiem, īsstatņu zem tā nav
        P.add('HOR.STATNIS', 'sill', a0, a1, z0 - B, z0)
    elif z0 + 40 - zb > 100:   # palodze (45, 40 zem loga) tikai, ja logs augstāk par 100 virs apakšgulšņa; zem tās īsstatņi
        P.add('HOR.STATNIS', 'sill', a0, a1, z0 - B, z0)          # starp malu statņiem
        _fill(a0, a1, lambda u, z=z0: stud(u, 'cripple', z0=zb, z1=z - B))
    else:
        o['sill'] = zb   # aila uz apakšgulšņa
    pk = [] if o.get('line') else [u for (u, _) in P.top[1:-1]]
    cuts = [a0] + [u for u in pk if a0 < u < a1] + [a1]
    o['head'] = max(tp(u) for u in cuts)   # ailas augstākais punkts (mēriem)
    zs = min(tp(a0), tp(a1))               # pleca augstums: te malas pāriet slīpumā
    zcut = None
    if o['head'] - zs > 30 and zs - z0 > 100:
        zcut = zs + B   # slīpās pārsedzes sēž uz horizontālā (horizontāls zāģējums), horizontālais iet pa visu ailu
        P.add('HOR.STATNIS', 'opening_plate', a0, a1, zs, zs + B, w=P.D)   # piecstūrim horizontāls visā ailā
    for ua, ub in zip(cuts, cuts[1:]):
        ta, tb = tp(ua), tp(ub)
        k = (tb - ta) / ((ub - ua) or 1)
        hv = B * math.sqrt(1 + k * k)          # slīpā pārsedze 45×D plakaniski (frontonā visas detaļas 45×145)
        room = min(under(ua) - ta, under(ub) - tb)
        h = min(hv, room)
        if h < 30:
            P.warn.append(f'frontona loga pārsedzei virs ailas nav vietas ({room:.0f} mm); vajag zemāku vai mazāku logu')
            continue
        if h < hv - 1:
            msg_ = f'frontona loga pārsedze {hv:.0f} mm neietilpst zem augšgulšņa ({room:.0f} mm), vajag zemāku logu'
            if msg_ not in P.warn:
                P.warn.append(msg_)
        poly = [(ua, ta), (ub, tb), (ub, tb + h), (ua, ta + h)]
        slp = abs(tb - ta) > 1
        if zcut is not None and slp:   # nogriež daļu zem horizontālā augšmalas
            cl = []
            for j_, p_ in enumerate(poly):
                q2 = poly[(j_ + 1) % len(poly)]
                if p_[1] >= zcut - 1e-6:
                    cl.append(p_)
                if (p_[1] - zcut) * (q2[1] - zcut) < 0:
                    t_ = (zcut - p_[1]) / (q2[1] - p_[1])
                    cl.append((p_[0] + (q2[0] - p_[0]) * t_, zcut))
            poly = cl
        ln_ = math.hypot(1, k)
        prj = [(a_ + b_ * k) / ln_ for a_, b_ in poly]
        q = P.add('SLIPAIS' if slp else 'PĀRSEDZE', 'header', min(a_ for a_, _ in poly), max(a_ for a_, _ in poly), min(b_ for _, b_ in poly), max(b_ for _, b_ in poly),
                  length=(max(prj) - min(prj)) if slp else ub - ua, w=P.D, cut='slīps griezums gar jumtu; uz horizontālā horizontāls zāģējums' if slp and zcut is not None else 'slīps griezums gar jumtu' if slp else None)
        q['poly'] = [[_r(a_), _r(b_)] for a_, b_ in poly]
        o.setdefault('htop', []).append((ua, ub, ta + h, tb + h))   # pārsedzes augšmala (kores mezglam virs ailas)
        # īsstatņi virs pārsedzes no augstākās (kores) puses ik pa 555+45
        hi_end, lo_end, step = (ub, ua, -600.0) if tb >= ta else (ua, ub, 600.0)
        n_ = int(abs(ub - ua) // 600)
        for t in range(n_ + 1):
            uu = hi_end + step * t
            if min(ua, ub) + 1 <= uu <= max(ua, ub) - 1:
                uc = uu - B if hi_end == ub else uu
                hz = lambda u: ta + (tb - ta) * (u - ua) / ((ub - ua) or 1) + h     # pārsedzes augšmala
                z_lo = hz(uc + B / 2)
                if under(uc + B / 2) - z_lo > 40:
                    # abos galos slīpi zāģēts: apakša pa pārsedzes augšu, augša pa augšgulšņa apakšu
                    pp = [(uc, hz(uc)), (uc + B, hz(uc + B)), (uc + B, under(uc + B)), (uc, under(uc))]
                    q_ = stud(uc, 'cripple', z0=min(hz(uc), hz(uc + B)), cut='virs slīpās pārsedzes; abi gali slīpi')
                    if not q_:
                        continue
                    q_['poly'] = [[_r(a_), _r(b_)] for a_, b_ in pp]
                    q_['garums'] = _r(max(pp[2][1] - pp[1][1], pp[3][1] - pp[0][1]))


def _clip_headers(P, zc_, la, ra):
    """Slīpās loga pārsedzes korē zem horizontālā šķērša: horizontāls zāģējums šķērša apakšā (šķērsis guļ pārsedzēs)."""
    for q in P.m:
        if q['loma'] == 'header' and q.get('poly') and max(b_ for _, b_ in q['poly']) > zc_ + .5 and q['u1'] > la and q['u0'] < ra:
            pg_, cl = q['poly'], []
            for j_, p_ in enumerate(pg_):
                q2 = pg_[(j_ + 1) % len(pg_)]
                if p_[1] <= zc_ + 1e-6:
                    cl.append(p_)
                if (p_[1] - zc_) * (q2[1] - zc_) < 0:
                    t_ = (zc_ - p_[1]) / (q2[1] - p_[1])
                    cl.append([p_[0] + (q2[0] - p_[0]) * t_, zc_])
            if len(cl) >= 3:
                q['poly'] = [[_r(a_), _r(b_)] for a_, b_ in cl]
                q['u0'], q['u1'], q['z1'] = _r(min(a_ for a_, _ in cl)), _r(max(a_ for a_, _ in cl)), _r(zc_)
                q['cut'] = (q.get('cut') or 'slīps griezums gar jumtu') + '; korē horizontāls zāģējums zem šķērša'


def build_panel(P, opens, junctions, rot_ends):
    """Detaļas panelim P. opens: [{u0,u1,sill,head,tips}]; junctions: starpsienu asis u; rot_ends: (sākumā, beigās) pagriezts statnis stūrim."""
    L, D = P.L, P.D
    if UZL_W or UZL_H:   # ailu uzlaide (durvīm tikai platumā un augšā)
        opens = [dict(o, u0=o['u0'] - UZL_W / 2, u1=o['u1'] + UZL_W / 2, head=o['head'] + (0 if o.get('fix') else UZL_H / 2),
                      sill=(o['sill'] - UZL_H / 2 if o['sill'] > 0 else 0)) for o in opens]
    sl = lambda u: math.sqrt(1 + P.slope_at(u) ** 2)
    # apakšgulšņi: vienmēr caurejoši, arī durvju un līdz grīdai logu ailās (EZIZ 2026-11-29: ailu apakšas negriež, izgriež uz vietas)
    cuts = []
    segs, cur = [], 0.0
    for c0, c1 in cuts:
        if c0 > cur:
            segs.append((cur, c0))
        cur = max(cur, c1)
    if cur < L:
        segs.append((cur, L))
    for i in range(NB):
        for s0, s1 in segs:
            P.add('HOR.STATNIS', 'bottom_plate', s0, s1, i * B, (i + 1) * B)
    # frontona kores mezgls: dubultstatnis 90×D zem kores; virs tā augšgulsnis pārtraukts (90 plata ligzda), tajā guļ abu jumta paneļu kores dēļi 45×145
    up, zpk = max(P.top, key=lambda t: t[1])
    ridge = P.kind == 'arsiena' and zpk > max(P.top[0][1], P.top[-1][1]) + 300 and 400 < up < L - 400
    r_open = next((o for o in sorted(opens, key=lambda o: not o.get('gw')) if o['u0'] - B <= up <= o['u1'] + B), None) if ridge else None
    if r_open is not None and not r_open.get('gw') and r_open['head'] + 2 * B + P.D > zpk - 150:   # slīpajam logam pārbauda pēc pārsedzes
        ridge = False   # slīpais logs līdz jumtam korē: mezglam nav vietas
        P.warn.append('frontona kores mezglam traucē logs korē: kores dēļiem nav balsta, pārbaudīt')
    apex_ng = ridge and not getattr(P, 'gov', False)   # bez pārkares (EZIZ 2026-11-29): kores mezgla nav, augšgulšņi satiekas korē
    if apex_ng:
        ridge = False
    # augšgulšņi pa augšmalas posmiem
    for (u0, z0), (u1, z1) in zip(P.top, P.top[1:]):
        k = (z1 - z0) / ((u1 - u0) or 1)
        if ridge and abs(u1 - up) < 1e-6:
            u1, z1 = up - B, z0 + k * (up - B - u0)
        elif ridge and abs(u0 - up) < 1e-6:
            u0, z0 = up + B, z0 + k * B
        for i in range(NT):
            dz = (i + 1) * B * math.sqrt(1 + k * k)
            if abs(k) < 1e-4:
                P.add('HOR.STATNIS', 'top_plate', u0, u1, z0 - dz, z0 - dz + B)
            else:
                P.add('SLIPAIS', 'top_plate', u0, u1, min(z0, z1) - dz, max(z0, z1) - dz + B, length=math.hypot(u1 - u0, z1 - z0), cut='slīps griezums gar jumtu')
    zb = NB * B

    def stud(u0, role, w=B, z0=None, z1=None, depth=None, cut=None):
        u1 = u0 + w
        a = zb if z0 is None else z0
        if u0 < -1 or u1 > L + 1:   # ārpus sienas (aila pie paša gala): gala statnis to aizstāj
            msg_ = 'aila pārāk tuvu sienas galam: malas statnis aizstāts ar gala statni, pārbaudīt'
            if msg_ not in P.warn:
                P.warn.append(msg_)
            return None
        zt_ = z1 if z1 is not None else max(P.top_at(u0), P.top_at(u1))
        for q in P.m:   # statņi nekad nepārklājas: ja vieta jau aizņemta, esošais statnis kalpo arī šai lomai
            if q['nos'].startswith('VERT') and min(u1, q['u1']) - max(u0, q['u0']) > 1 and min(zt_, q['z1']) - max(a, q['z0']) > 1:
                return None
        if z1 is None:
            t0, t1 = P.top_at(u0), P.top_at(u1)
            pl = NT * B * max(sl(u0), sl(u1))
            lo, hi = min(t0, t1) - pl, max(t0, t1) - pl
            if hi - lo > 2:
                return P.add('VERT.SLIPAIS', role, u0, u1, a, hi, length=hi - a, w=depth, cut=('slīps augšgals; ' + cut) if cut else 'slīps augšgals')
            return P.add('VERT.STATNIS', role, u0, u1, a, lo, length=lo - a, w=depth, cut=cut)
        return P.add('VERT.STATNIS', role, u0, u1, a, z1, length=z1 - a, w=depth, cut=cut)

    fixed = []
    stud(0, 'stud')
    fixed.append((0, B))
    sd0, sd1 = (rot_ends[0] if isinstance(rot_ends[0], int) and not isinstance(rot_ends[0], bool) else None,
                rot_ends[1] if isinstance(rot_ends[1], int) and not isinstance(rot_ends[1], bool) else None)
    if rot_ends[0]:   # kaste: 3 detaļas (statnis, pagriezts statnis, statnis), saskrūvējamas un piesledzamas frontonam
        r_ = stud(B, 'junction_rot', w=KD)
        if r_ and sd0:
            r_['sd'] = sd0
        stud(B + KD, 'stud')
        fixed[-1] = (0, 2 * B + KD)
    stud(L - B, 'stud')
    fixed.append((L - B, L))
    if rot_ends[1]:
        r_ = stud(L - B - KD, 'junction_rot', w=KD)
        if r_ and sd1:
            r_['sd'] = sd1
        stud(L - 2 * B - KD, 'stud')
        fixed[-1] = (L - 2 * B - KD, L)
    end_l, end_r = fixed[0][1], fixed[1][0]
    xb_ = None   # kores ligzdas šķērsis (u no, u līdz, apakša)
    RU_ = (up - B / 2,) if getattr(P, 'gov', False) else (up - B, up)   # ar pārkari slodzi nes šķērsis: zem tā viens centra statnis (kā paraugā), bez pārkares dubultstatnis
    if ridge:
        tk = abs(P.slope_at(up - 1))
        zr_ = zpk - B * tk   # kores dēļa apakša = spāres apakša pie dēļa ārmalas (mezgls nav augstāks par frontona augšmalu)
        if getattr(P, 'gov', False):   # ar pārkari: kores dēļi 45×145 iegrimst frontonā, ligzda 90×145 no augšmalas; apakšā horizontāls šķērsis starp augšgulšņiem
            zr_ = zpk - B * tk - RBH   # ligzdas augša = slīpo augšgulšņu gali pie ligzdas malas (EZIZ 2026-12-23)
            und_ = lambda u: P.top_at(u) - NT * B * sl(u)
            def edge_(z, d):
                u = up
                while 0 < u < L and und_(u) > z:
                    u += d
                return u
            for j_ in (1, 2):   # dubults šķērsis 2×45: augšējais starp augšgulšņiem (virsū kores dēļi), apakšējais garāks
                za_, zt_ = zr_ - j_ * B, zr_ - (j_ - 1) * B
                la, lb, ra, rb = edge_(za_, -1), edge_(zt_, -1), edge_(za_, 1), edge_(zt_, 1)
                P.add('HOR.STATNIS', 'ridge_plate', la, ra, za_, zt_, length=ra - la, cut='abi gali slīpi pa augšgulsni; ' + ('virsū kores dēļi (ligzda 90×145)' if j_ == 1 else 'zem ligzdas šķērša'))
                P.m[-1]['poly'] = [[_r(la), _r(za_)], [_r(ra), _r(za_)], [_r(rb), _r(zt_)], [_r(lb), _r(zt_)]]
            fixed.append((la, ra))
            xb_ = (la, ra, zr_ - 2 * B)
        if r_open is None:
            for u_ in RU_:
                stud(u_, 'ridge', z1=zr_ - 2 * B if getattr(P, 'gov', False) else zr_, cut='kores mezgls zem šķērša' if getattr(P, 'gov', False) else 'kores mezgls, virsū kores dēļi')
            fixed.append((up - B, up + B))
    for jn in sorted(junctions, key=lambda t: t[0] if isinstance(t, tuple) else t):
        c, jw, jsd = jn if isinstance(jn, tuple) else (jn, KD, None)
        jw = jw if jw >= 45 else KD   # pagrieztais statnis = pieslēgtās starpsienas karkasa biezums (45×145, 45×95…), ne ārsienas 195
        u0 = c - jw / 2
        if u0 - B < end_l or u0 + jw + B > end_r:
            P.warn.append(f'starpsienas pieslēgums u={_r(c)} pie gala bloka, pārbaudīt')
            continue
        if any(o['u0'] - B <= c <= o['u1'] + B and not (o.get('gw') and o['u0'] + B <= u0 - B and u0 + jw + B <= o['u1'] - B) for o in opens):   # zem slīpā loga (pilnībā ailā) pieslēgums iet līdz loga gulsnim
            P.warn.append(f'starpsienas pieslēgums u={_r(c)} ailā, pārbaudīt')
            continue
        stud(u0 - B, 'junction')
        rot = stud(u0, 'junction_rot', w=jw, depth=jw)   # šķērsgriezums 45×jw
        if rot and jsd:
            rot['sd'] = jsd
        stud(u0 + jw, 'junction')
        fixed.append((u0 - B, u0 + jw + B))
    ops = sorted(opens, key=lambda o: o['u0'])
    for o in ops:   # aila pie sienas gala: malas statņi nesatilpst līdz gala statnim -> ailu karkasā nedaudz nobīda (līdz 150 mm), nevis aizstāj statni
        need = 2 * B if o.get('gw') else B + (B if PASTIPR else 0) + (B if LOGU_DUBULTI else 0)
        dl_, dr_ = end_l + need - o['u0'], o['u1'] - (end_r - need)
        sh = dl_ if dl_ > 0.5 and dr_ <= 0.5 else -dr_ if dr_ > 0.5 and dl_ <= 0.5 else 0
        if sh and abs(sh) <= 150 and not any(n is not o and n['u0'] < o['u1'] + sh + need and n['u1'] > o['u0'] + sh - need for n in ops if not (o.get('gw') or n.get('gw'))):
            o['u0'], o['u1'] = _r(o['u0'] + sh), _r(o['u1'] + sh)
            P.warn.append(f"aila pie sienas gala karkasā nobīdīta par {abs(sh):.0f} mm uz {'labo' if sh > 0 else 'kreiso'} pusi (malas statņi nesatilpa), plānā pārbaudīt")
    for o in ops:   # ailas malu statņi daļēji uzkrīt esošam statnim (piem. starpsienas pieslēgumam): ailu nedaudz nobīda, lai esošais statnis kļūst par malas statni
        if o.get('gw'):
            continue
        room_ = min(P.top_at(max(0, o['u0'] - B)), P.top_at(min(L, o['u1'] + B))) - NT * B
        nohdr = P.kind == 'starpsiena' and o['sill'] <= 0 and o['head'] + B + D > room_ + 1
        r_ = 0 if nohdr else (B if PASTIPR else 0)
        need = (0 if nohdr else r_) + B + (B if LOGU_DUBULTI else 0)
        gaps = [r_ + j * B for j in range(int(round((need - r_) / B)))]   # pieļaujamās atstarpes starp esošo statni un ailu
        best = None
        for q in P.m:
            if not q['nos'].startswith('VERT') or q['z0'] > zb + 1 or q['z1'] < o['head'] - 1:
                continue
            for gcur, sgn in ((o['u0'] - q['u1'], -1), (q['u0'] - o['u1'], 1)):   # kreisajā / labajā malā
                if -B < gcur < need - 1 and not any(abs(gcur - g_) < 1 for g_ in gaps):
                    for g_ in gaps:
                        sh_ = -sgn * (g_ - gcur)
                        if best is None or abs(sh_) < abs(best):
                            best = sh_
        if best and abs(best) <= 150 and not any(n is not o and n['u0'] < o['u1'] + best + need and n['u1'] > o['u0'] + best - need for n in ops):
            o['u0'], o['u1'] = _r(o['u0'] + best), _r(o['u1'] + best)
            P.warn.append(f"aila karkasā nobīdīta par {abs(best):.0f} mm uz {'labo' if best > 0 else 'kreiso'} pusi (malas statnis sakrita ar esošu statni), plānā pārbaudīt")
    for o in ops:   # frontona slīpais logs virs durvīm / loga (nedalīts frontons): logs stāv uz apakšējās ailas pārsedzes
        if o.get('gw'):
            tops_ = [n['head'] + B + D for n in ops if not n.get('gw') and n['u0'] < o['u1'] + B and n['u1'] > o['u0'] - B and n['head'] + B + D > o['sill'] - B]
            if tops_:
                o['sill'], o['stack'] = max(o['sill'], max(tops_) + B), True
    if ridge and getattr(P, 'gov', False):   # ar pārkari: slīpā loga pārsedzes korē zem ligzdas šķērša (ligzda 90×145 + šķērsis 2×45); vajadzības gadījumā logu augšā nedaudz pazemina
        for o in ops:
            if o.get('gw') and o['u0'] - B <= up <= o['u1'] + B:
                s_ = sl(up - 1)
                need = RBH + 2 * B + (20 + B) * s_
                if o['gap'] < need - 1:
                    P.warn.append(f"slīpā loga augša karkasā pazemināta par {need - o['gap']:.0f} mm (kores ligzdai 90×145 ar šķērsi), pārbaudīt")
                    o['gap'] = need
    for i, o in sorted(enumerate(ops), key=lambda t: bool(t[1].get('stack'))):   # logs virs ailas: rāmē pēc apakšējās ailas
        if o.get('gw'):
            gwin_frame(P, o, i, ops, fixed, stud, sl)
            continue
        a0, a1, hb = o['u0'], o['u1'], o['head']
        room = min(P.top_at(a0 - B), P.top_at(a1 + B)) - NT * B * max(sl(a0), sl(a1))
        hdr_h = B + D                      # augšējais gulsnis (45) + pārsedze (45×D)
        if P.kind == 'starpsiena' and o['sill'] <= 0 and hb + hdr_h > room + 1:
            # zema starpsiena (piem. 2200): durvju ailai nav pārsedzes, malu statņi iet līdz augšgulsnim, ailas augša = augšgulšņa apakša (lietotāja likums)
            share_l = i > 0 and a0 - ops[i - 1]['u1'] <= 180
            share_r = i + 1 < len(ops) and ops[i + 1]['u0'] - a1 <= 180
            for side, edge, shared in (('l', a0, share_l), ('r', a1, share_r)):
                kx = edge - B if side == 'l' else edge
                stud(kx, 'king')
                if LOGU_DUBULTI and not shared:
                    stud(kx - B if side == 'l' else kx + B, 'king')
            fixed.append((a0 - B - (B if LOGU_DUBULTI and not share_l else 0), a1 + B + (B if LOGU_DUBULTI and not share_r else 0)))
            o['head'] = _r(room)
            continue
        if hb + hdr_h > room + 1:
            P.warn.append(f"aila {o['u1'] - o['u0']:.0f}×{hb - o['sill']:.0f}: pārsedze {hdr_h:.0f} mm neietilpst zem augšgulšņiem ({room:.0f}); vajag citu pārsedzi vai zemāku ailu")
        share_l = i > 0 and a0 - ops[i - 1]['u1'] <= 180
        share_r = i + 1 < len(ops) and ops[i + 1]['u0'] - a1 <= 180
        r = B if PASTIPR else 0            # pastiprinājuma statņi (3 posmos) blakus pilnajam statnim
        hl, hr = a0 - r, a1 + r            # horizontālās daļas piesledzas pilnajam statnim
        top_hdr = hb + hdr_h
        sillz = o['sill']
        for side, edge, shared in (('l', a0, share_l), ('r', a1, share_r)):
            kx = edge - r - B if side == 'l' else edge + r        # pilnais statnis
            stud(kx, 'king')
            if LOGU_DUBULTI and not shared:
                stud(kx - B if side == 'l' else kx + B, 'king')
            if PASTIPR:
                rx = edge - B if side == 'l' else edge
                segs_ = [(zb, sillz - B)] if sillz > 0 else []
                segs_.append((max(sillz, zb), hb))
                segs_.append((hb + B, None))       # virs pārsedzes: statnis iet līdz pārsedzes apakšai (gropē), par pārsedzes biezumu garāks
                for z0_, z1_ in segs_:
                    if z1_ is None:
                        if P.top_at(rx) - top_hdr > NT * B + 60:
                            stud(rx, 'jack', z0=z0_, cut='grope pārsedzei')
                    elif z1_ - z0_ > 20:
                        stud(rx, 'jack', z0=z0_, z1=z1_)
        lo_f = (a0 - r - B) - (B if LOGU_DUBULTI and not share_l else 0)
        hi_f = (a1 + r + B) + (B if LOGU_DUBULTI and not share_r else 0)
        fixed.append((lo_f, hi_f))
        P.add('HOR.STATNIS', 'opening_plate', hl, hr, hb, hb + B, w=D)               # augšējais horizontālais gulsnis
        P.add('PĀRSEDZE', 'header', hl, hr, hb + B, hb + B + D, w=D)                   # pārsedze tādā pašā garumā
        if a1 - a0 + 2 * r > CLEAR_MAX:
            _fill(hl, hr, lambda u, t=top_hdr, zh=hb + B: stud(u, 'cripple', z0=zh, cut='grope pārsedzei') if P.top_at(u) - t > NT * B + 60 else None)
        if sillz > 0:
            P.add('HOR.STATNIS', 'sill', hl, hr, sillz - B, sillz)                     # palodzes horizontālais gulsnis
            _fill(hl, hr, lambda u, z=sillz: stud(u, 'cripple', z0=zb, z1=z - B))
    for q in P.m:   # ailu horizontālās detaļas nekad neiet pāri gala statņiem
        if q['loma'] in ('opening_plate', 'header', 'sill') and not q.get('poly') and (q['u0'] < end_l - 1 or q['u1'] > end_r + 1):
            q['u0'], q['u1'] = _r(max(q['u0'], end_l)), _r(min(q['u1'], end_r))
            q['garums'] = _r(q['u1'] - q['u0'])
    for o in ops:   # slīpā loga ailā neviens statnis neiet cauri: apakšējo ailu statņi beidzas zem loga gulšņa
        if o.get('gw'):
            zt_ = o['sill'] - B if (o.get('stack') or o['sill'] + 40 - zb > 100) else o['sill']
            keep = []
            for q in P.m:
                if q['nos'].startswith('VERT') and q['u0'] >= o['u0'] - 1 and q['u1'] <= o['u1'] + 1 and q['z1'] > zt_ + 1 and 'virs slīpās pārsedzes' not in (q.get('cut') or ''):
                    if q['z0'] >= zt_ - 20 or ('grope' in (q.get('cut') or '') and zt_ - q['z0'] <= P.D + B + 20):   # atlikums paliktu pārsedzes gropē: nevajag
                        continue
                    q.update(nos='VERT.STATNIS', z1=_r(zt_), garums=_r(zt_ - q['z0']), cut=None)
                keep.append(q)
            P.m = keep
    for n in ops:   # neviens statnis neiet cauri parastai ailai (piem. slīpā loga īsstatņi virs zemāka loga): sākas virs tās pārsedzes
        if n.get('gw'):
            continue
        ht_ = n['head'] + B + D
        keep = []
        for q in P.m:
            if q['nos'].startswith('VERT') and q['u0'] >= n['u0'] - 1 and q['u1'] <= n['u1'] + 1 and q['z0'] < n['head'] - 1 and q['z1'] > max(n['sill'], zb) + 1:
                if q['z1'] - ht_ < 20:
                    continue
                q.update(z0=_r(ht_), garums=_r(q['garums'] - (ht_ - q['z0'])))
            keep.append(q)
        P.m = keep
    if ridge and r_open is not None and r_open.get('gw'):   # slīpais logs zem kores: mezgls no pārsedžu augšas korē
        hs_ = [max(ta_ + (tb_ - ta_) * (u_ - ua_) / ((ub_ - ua_) or 1) for u_ in (max(ua_, up - B), min(ub_, up + B)))
               for ua_, ub_, ta_, tb_ in r_open.get('htop', []) if ua_ < up + B and ub_ > up - B]
        if not hs_ or (not getattr(P, 'gov', False) and zr_ - max(hs_) < 40):
            ridge = False
            P.warn.append('frontona kores mezglam traucē slīpais logs korē: kores dēļiem nav balsta, pārbaudīt')
            for (u0, z0), (u1, z1) in zip(P.top, P.top[1:]):   # ligzdu korē aizpilda ar augšgulsni
                k = (z1 - z0) / ((u1 - u0) or 1)
                a_, b_ = (up - B, up) if abs(u1 - up) < 1e-6 else (up, up + B) if abs(u0 - up) < 1e-6 else (None, None)
                if a_ is not None:
                    za, zb_ = z0 + k * (a_ - u0), z0 + k * (b_ - u0)
                    dz = B * math.sqrt(1 + k * k)
                    P.add('SLIPAIS', 'top_plate', a_, b_, min(za, zb_) - dz, max(za, zb_) - dz + B, length=math.hypot(b_ - a_, zb_ - za), cut='slīps griezums gar jumtu')
    if ridge:
        P.nest = (up - B, up + B, zr_, zr_ + RBH)   # getattr(P, 'gov', False): zr_ = zpk - RBH (dēļi ligzdā)   # jumta paneļu kores dēļi 2×45×145 frontona ligzdā (lapā zīmē ar raustītu līniju)
    if ridge and r_open is not None:   # logs zem kores: kores mezgls no loga pārsedzes augšas līdz kores dēļiem (īsstatņi tur izņemti)
        zh_ = max(hs_) if r_open.get('gw') else r_open['head'] + B + D
        zc_ = r_open['head'] - 1 if r_open.get('gw') else zh_ - 1
        P.m = [q for q in P.m if not (q['loma'] == 'cripple' and q['z0'] >= zc_ and q['u0'] < up + B and q['u1'] > up - B)]
        if r_open.get('gw'):   # slīpais logs zem kores: horizontāls šķērsis uz slīpo pārsedžu virsotnes starp augšgulšņiem, mezgla statņi stāv uz tā
            zp0 = max(ta_ for ua_, ub_, ta_, tb_ in r_open.get('htop', []) for ta_ in (ta_, tb_))   # pārsedžu augstākais punkts (korē)
            ztop_ = zr_ - 2 * B if getattr(P, 'gov', False) else zr_   # mezgla statņu augša (ar pārkari zem ligzdas šķērša)
            if getattr(P, 'gov', False) and ztop_ - zp0 < 40:
                zh_ = None   # ligzdas šķērsis tieši virs pārsedzēm, statņu nevajag
                if ztop_ < zp0 - 1:
                    P.warn.append('kores ligzdas šķērsis krustojas ar slīpā loga pārsedzi, pārbaudīt')
            elif ztop_ - zp0 >= 40:   # šķērsis guļ pārsedzēs: apakša 45 zem virsotnes, pārsedzes piegrieztas (EZIZ 2026-11-29)
                und = lambda u: P.top_at(u) - NT * B * sl(u)       # augšgulšņa apakša
                def edge_(z, d):   # no kores uz sāniem līdz augšgulšņa apakšai augstumā z
                    u = up
                    while 0 < u < L and und(u) > z:
                        u += d
                    return u
                zc_ = zp0 - B
                la, lb, ra, rb = edge_(zc_, -1), edge_(zp0, -1), edge_(zc_, 1), edge_(zp0, 1)
                pp = [(la, zc_), (ra, zc_), (rb, zp0), (lb, zp0)]
                P.m = [q for q in P.m if not (q['loma'] == 'cripple' and q['u1'] > la and q['u0'] < ra and q['z1'] > zc_ - 1)]   # īsstatņi šķērša vietā
                _clip_headers(P, zc_, la, ra)
                P.add('HOR.STATNIS', 'ridge_plate', la, ra, zc_, zp0, length=ra - la, cut='abi gali slīpi pa augšgulsni; guļ pārsedzēs; virsū kores mezgls')
                P.m[-1]['poly'] = [[_r(a_), _r(b_)] for a_, b_ in pp]
                zh_ = zp0
        for u_ in (RU_ if zh_ is not None else ()):
            stud(u_, 'ridge', z0=zh_, z1=zr_ - 2 * B if getattr(P, 'gov', False) else zr_, cut='kores mezgls virs pārsedzes, ' + ('zem ligzdas šķērša' if getattr(P, 'gov', False) else 'virsū kores dēļi'))
        if getattr(P, 'gov', False) and zh_ is not None and xb_ and r_open.get('gw'):   # vēl divi balsti sānos starp šķēršiem, taisni gali (EZIZ 2026-11-29)
            for sg_ in (-1, 1):
                c_ = up + sg_ * (abs((xb_[0] if sg_ < 0 else xb_[1]) - up) + B / 2) / 2
                if abs(c_ - up) >= B + 5:
                    stud(c_ - B / 2, 'ridge', z0=zh_, z1=zr_ - 2 * B, cut='sānu balsts starp šķēršiem, taisni gali')
    if apex_ng:   # bez pārkares: zem kores slīpais logs -> horizontāls šķērsis uz pārsedžu virsotnes, pārsedzes piegrieztas zem tā; citādi viens centra statnis
        go_ = next((o for o in ops if o.get('gw') and o.get('htop') and o['u0'] - B <= up <= o['u1'] + B), None)
        if go_ is not None:
            hp_ = [b_ for q in P.m if q['loma'] == 'header' and q.get('poly') and q['u0'] <= up + 1 and q['u1'] >= up - 1 for _, b_ in q['poly']]
            zp0 = max(hp_) if hp_ else max(t_ for ua_, ub_, ta_, tb_ in go_['htop'] for t_ in (ta_, tb_))   # slīpo pārsedžu virsotne (augšmala korē)
            zc_ = zp0 - 2 * B                                                          # dubults šķērsis 2×45 (EZIZ 2026-11-29): apakšējā apakša, pārsedzes nogriež šeit
            und = lambda u: P.top_at(u) - NT * B * sl(u)
            def edge_(z, d):
                u = up
                while 0 < u < L and und(u) > z:
                    u += d
                return u
            la, lb, ra, rb = edge_(zc_, -1), edge_(zp0, -1), edge_(zc_, 1), edge_(zp0, 1)
            _clip_headers(P, zc_, la, ra)
            keep = []
            for q in P.m:   # statņi šķērša vietā: virs tā sākas no šķērša augšas
                if q['nos'].startswith('VERT') and q['u1'] > la and q['u0'] < ra and q['z0'] < zp0 - 1 and q['z1'] > zc_ + 1 and q['z0'] >= zc_ - P.D - 2 * B:
                    if q['z1'] - zp0 < 40:
                        continue
                    q.update(z0=_r(zp0), garums=_r(q['garums'] - (zp0 - q['z0'])))
                keep.append(q)
            P.m = keep
            for j_ in (0, 1):
                za_, zt_ = zc_ + j_ * B, zc_ + (j_ + 1) * B
                l0_, l1_, r0_, r1_ = edge_(za_, -1), edge_(zt_, -1), edge_(za_, 1), edge_(zt_, 1)
                P.add('HOR.STATNIS', 'ridge_plate', l0_, r0_, za_, zt_, length=r0_ - l0_, cut='abi gali slīpi pa augšgulsni; ' + ('guļ pārsedzēs' if j_ == 0 else 'virsū centra balsts'))
                P.m[-1]['poly'] = [[_r(l0_), _r(za_)], [_r(r0_), _r(za_)], [_r(r1_), _r(zt_)], [_r(l1_), _r(zt_)]]
            fixed.append((la, ra))
            if und(up) - zp0 >= 40:   # centra balsts no šķērša līdz augšgulšņu virsotnei
                stud(up - B / 2, 'ridge', z0=zp0, cut='centra balsts virs šķērša')
        elif not any(o['u0'] - B <= up <= o['u1'] + B for o in ops):
            stud(up - B / 2, 'ridge', cut='centra statnis zem kores')
            fixed.append((up - B / 2, up + B / 2))
    if ridge and xb_:   # neviens statnis neiet cauri ligzdas šķērsim: beidzas zem tā (taisns augšgals)
        xa_, xr_, xz_ = xb_
        keep = []
        for q in P.m:
            if q['nos'].startswith('VERT') and q['u1'] > xa_ + 1 and q['u0'] < xr_ - 1 and q['z1'] > xz_ + 1:
                if q['z0'] >= xz_ - 40:
                    continue
                q.update(nos='VERT.STATNIS', z1=_r(xz_), garums=_r(xz_ - q['z0']), cut='zem kores ligzdas šķērša' + ('; grope pārsedzei' if 'grope' in (q.get('cut') or '') else ''))
                q.pop('poly', None)
            keep.append(q)
        P.m = keep
        for u_ in (up - 2 * B, up + B):   # ligzdas malas: īsi statņi no šķērša līdz augšgulsnim abās ligzdas pusēs
            stud(u_, 'ridge', z0=zr_, cut='ligzdas mala, uz šķērša')
    merged = []
    for a, b in sorted(fixed):
        if merged and a <= merged[-1][1] + 1e-6:
            merged[-1] = (merged[-1][0], max(merged[-1][1], b))
        else:
            merged.append((a, b))
    gable = P.kind == 'arsiena' and zpk > max(P.top[0][1], P.top[-1][1]) + 300 and 0 < up < L
    if gable:
        # frontons: statņi kreisajā pusē ik pa 600 no kreisā gala, labajā ik pa 600 no labā gala (simetriski uz kori);
        # statni neliek tuvāk par 20 mm aizņemtai zonai (ailai, mezglam); ja tīrā atstarpe > 555, pa vidu papildu statnis
        cand = [CC * k for k in range(1, int(up // CC) + 1) if CC * k + B <= up + 1e-6]
        cand += [L - B - CC * k for k in range(1, int((L - up) // CC) + 1) if L - B - CC * k >= up - 1e-6]
        occ = list(merged)
        for c in sorted(cand):
            if any(c < b_ + 20 and c + B > a_ - 20 for a_, b_ in occ):
                continue
            occ.append((c, c + B))
            stud(c, 'stud')
        occ.sort()
        for (a0, a1), (b0, b1) in zip(occ, occ[1:]):
            if b0 - a1 <= CLEAR_MAX + 1e-6 or any(o['u0'] - B <= a1 and b0 <= o['u1'] + B for o in opens):
                continue
            n_ = math.ceil((b0 - a1 + B) / (CLEAR_MAX + B)) - 1      # papildu statņi vienādās atstarpēs
            st_ = (b0 - a1 - n_ * B) / (n_ + 1)
            for t in range(n_):
                stud(a1 + st_ * (t + 1) + B * t, 'stud')
    for (a0, a1), (b0, b1) in zip(merged, merged[1:]):
        if gable or any(o['u0'] - B <= a1 and b0 <= o['u1'] + B for o in opens):
            continue
        _fill(a1, b0, lambda u: stud(u, 'stud'))
    # horizontālais šķērsis (nogging) pusaugstumā starp statņiem, kur nav ailu
    vs = sorted((q['u0'], q['u1']) for q in P.m if q['nos'].startswith('VERT') and q['z0'] <= zb + 1 and q['z1'] > 1400)
    for (p0, p1), (q0, q1) in zip(vs, vs[1:]):
        if q0 - p1 > 100 and not any(o['u0'] - B < (p1 + q0) / 2 < o['u1'] + B for o in opens):
            P.add('HOR.STATNIS', 'nogging', p1, q0, 1200, 1200 + B)
    P.opens = [{'u0': _r(o['u0']), 'u1': _r(o['u1']), 'sill': o['sill'], 'head': o['head'], 'tips': o['tips'], 'wh': o.get('wh'), 'sp': o.get('sp', 0)} for o in opens]
    return P


def generate(m):
    """model.json -> {'paneli': [Panel], 'jumts': roof_geom, 'D': ..., 'piezimes': [...]}"""
    apply_settings(m)
    LY = layers_of(m)
    D, off = frame_of(LY['S1']['layers'])
    global KD
    KD = D
    DJ, _ = frame_of(LY['J1']['layers'], 195.0)
    dj_ = _beam_h(LY['J1']['layers'], DJ)   # nosaukumā norādīts šķērsgriezums (45x195), bet slānis = vates biezums (200): spāre ir 195
    if dj_ and abs(dj_ - DJ) <= 15:
        DJ = dj_
    global RDJ, GOV
    RDJ = DJ
    _J, _OS = m.get('jumts') or {}, (m.get('projekts') or {}).get('ov_side') or {}
    _ovs = lambda q: float(_OS[q] if _OS.get(q) is not None else (_J.get('ov') or 0))
    GOV = any(_ovs(q) > 0 for q in ('west', 'east'))
    d = archicad.data_of(m)
    roof = roof_geom(m)
    z = roof['z']
    MONO = roof.get('mono')   # vienslīpu jumts: frontoni (profila sienas) ir M['prof'], augstā siena M['high']
    if MONO:
        GOV = any(_ovs(q) > 0 for q in MONO['prof'])
    W, Dd = float(m['W']), float(m['D'])
    poly = [tuple(map(float, p)) for p in (m.get('poly') or [[0, 0], [W, 0], [W, Dd], [0, Dd]])]
    n = len(poly)
    ze_ = min(z(p[0], p[1]) for p in poly)
    ov_eave = any(min(q[2] for q in pts_) < ze_ - 1 for _, pts_, _ in roof['planes'])
    seat = SEAT if ov_eave else D * roof['planes'][0][2]   # ar pārkari iezāģis 50 vertikāli; bez pārkares spāre guļ uz visa karkasa platuma D (lietotāja likums)
    ZP = ze_ + off * roof['planes'][0][2] + seat   # augšgulšņa virsa: spāres apakša karkasa ārmalā + iezāģis
    warn = list(roof.get('notes') or [])
    ceil = float(m.get('ceiling') or 2600)
    walls = {w['id']: w for w in d['walls']}
    ext = [w for w in d['walls'] if w['outer']]
    part = [w for w in d['walls'] if not w['outer']]
    # orientācija, kura iet cauri: garākās malas virziens
    edges = [(poly[i], poly[(i + 1) % n]) for i in range(n)]
    elen = lambda e: math.hypot(e[1][0] - e[0][0], e[1][1] - e[0][1])
    longest = max(edges, key=elen)
    through_h = abs(longest[0][1] - longest[1][1]) < 1
    sc_ = ((m.get('projekts') or {}).get('karkass_iest') or {}).get('sturi_cauri')   # 'zd' = ziemeļu un dienvidu sienas cauri, 'ar' = austrumu un rietumu
    if sc_ in ('zd', 'ar'):
        through_h = sc_ == 'zd'
    area2 = sum(poly[i][0] * poly[(i + 1) % n][1] - poly[(i + 1) % n][0] * poly[i][1] for i in range(n))
    cwise = area2 > 0          # plāna koordinātēs (y uz leju) pozitīvs = pulksteņrādītāja virzienā ekrānā

    def convex(i):   # virsotne i (starp malu i-1 un i)
        a, b, c = poly[i - 1], poly[i], poly[(i + 1) % n]
        cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])
        return (cr > 0) == cwise

    def outward(e):   # ārējā normāle
        (x0, y0), (x1, y1) = e
        dx, dy = (x1 - x0) / elen(e), (y1 - y0) / elen(e)
        nx, ny = -dy, dx
        mx, my = (x0 + x1) / 2 + nx * 20, (y0 + y1) / 2 + ny * 20
        c = False
        for i in range(n):          # kontrole: normāle jāvērš ārpus kontūras (neatkarīgi no apgriešanās virziena)
            (ax, ay), (bx, by) = poly[i], poly[i - 1]
            if (ay > my) != (by > my) and mx < (bx - ax) * (my - ay) / (by - ay) + ax:
                c = not c
        return (-nx, -ny) if c else (nx, ny)

    def wall_of(e):   # archicad siena, kas atbilst malai (paralēla, ass T/2 iekšpusē)
        best, bd = None, 1e9
        hz = abs(e[0][1] - e[1][1]) < 1
        for w in ext:
            whz = abs(w['a'][1] - w['b'][1]) < 1
            if whz != hz:
                continue
            dist = abs(w['a'][1] - e[0][1]) if hz else abs(w['a'][0] - e[0][0])
            lo, hi = sorted((e[0][0], e[1][0]) if hz else (e[0][1], e[1][1]))
            wl, wh = sorted((w['a'][0], w['b'][0]) if hz else (w['a'][1], w['b'][1]))
            if wh < lo - 1 or wl > hi + 1:
                continue
            if dist < bd:
                best, bd = w, dist
        return best

    S2 = LY['S2']['layers']
    DPART = {}
    for p in part:
        t = float(p['t'])
        DPART[p['id']] = max(45.0, round(t - (sum(float(l[1] or 0) for l in S2 if (len(l) < 3 or l[2] != 'i')) if abs(t - sum(float(l[1] or 0) for l in S2)) < 2 else 50)))
    panels = []
    letters = 'ABCDEFGHIJKLMNOPRSTUVZ'
    # sāk ar ziemeļu fasādes kreiso (rietumu) malu un iet pretēji pulksteņrādītājam (skatoties no ārpuses u iet no kreisās uz labo)
    order = list(range(n))
    start = min(order, key=lambda i: (round(min(edges[i][0][1], edges[i][1][1])), -round(max(edges[i][0][0], edges[i][1][0]))) if abs(edges[i][0][1] - edges[i][1][1]) < 1 else (1e9, 0))
    order = [(start - k) % n for k in range(n)] if cwise else [(start + k) % n for k in range(n)]
    for k, i in enumerate(order):
        e = edges[i]
        hz = abs(e[0][1] - e[1][1]) < 1
        through = hz == through_h
        nx, ny = outward(e)
        # skatoties no ārpuses: kreisais gals = e[1] (cwise), labais = e[0]
        pL, pR = (e[1], e[0]) if cwise else (e[0], e[1])
        iL, iR = ((i + 1) % n, i) if cwise else (i, (i + 1) % n)
        dirx, diry = (pR[0] - pL[0]) / elen(e), (pR[1] - pL[1]) / elen(e)
        # karkasa ārmalas līnija (atkāpe off iekšup); gali pie stūriem
        cvL, cvR = convex(iL), convex(iR)
        def short(cv):   # cik panelis īsāks (+) vai garāks (-) par fasādes malu šajā galā
            if through:
                return off if cv else -(off + D)          # izliektā stūrī līdz karkasa ārmalai, iekšējā stūrī pāri šķērssienai
            return off + D if cv else -off
        ext_l, ext_r = short(cvL), short(cvR)
        Lp = elen(e) - ext_l - ext_r
        ox, oy = pL[0] - nx * off + dirx * ext_l, pL[1] - ny * off + diry * ext_l   # paneļa sākuma punkts (ārmala)
        at = lambda u: (ox + dirx * u, oy + diry * u)
        # augšmala: jumta apakša fasādes līnijā
        el_ = elen(e)
        fx = lambda u: (pL[0] + dirx * min(max(ext_l + u, 0), el_), pL[1] + diry * min(max(ext_l + u, 0), el_))   # pagarinājums aiz stūra: augstums kā stūrī
        N = max(2, int(Lp / 10))
        side_ = 'north' if ny < -.5 else 'south' if ny > .5 else 'west' if nx < -.5 else 'east'
        gable_ = (side_ in MONO['prof']) if MONO else not through   # frontons (vienslīpam profila siena ar slīpu augšu)
        gov_ = gable_ and _ovs(side_) > 0     # pārkare pār frontonu: frontons ieiet jumta paneļa biezumā (augša = spāres augša)
        dzr = DJ * math.sqrt(1 + roof['planes'][0][2] ** 2) if gov_ else 0.0
        top = _simplify([(Lp * j / N, max(z(*fx(Lp * j / N)) + dzr, ZP)) for j in range(N + 1)])   # augša = spāres apakša, bet ne zemāk par augšgulsni ZP (iezāģa horizontālā daļa frontona galā)
        if MONO and side_ == MONO['high']:   # vienslīpa augstā siena: augšgulsnis = spāres apakša karkasa iekšmalā + iezāģis (bez pārkares spāre guļ uz visa karkasa platuma)
            tn_m = MONO['tn']
            ZPH = z(*fx(Lp / 2)) - (off + D) * tn_m + (SEAT if _ovs(side_) > 0 else D * tn_m)
            top = [(0.0, ZPH), (Lp, ZPH)]
            roof['zph'] = ZPH
        P = Panel(letters[k] if k < len(letters) else f'E{k + 1}', 'arsiena', Lp, top, D, '(caurejošā)' if through else '(šķērssiena)')
        P.gov = gov_
        w = wall_of(e)
        ops = []
        if w:
            wd = (w['b'][0] - w['a'][0], w['b'][1] - w['a'][1])
            wl_ = math.hypot(*wd)
            for o in d['opens']:
                if o['siena'] != w['id']:
                    continue
                cx, cy = w['a'][0] + wd[0] / wl_ * o['poz'], w['a'][1] + wd[1] / wl_ * o['poz']
                cu = (cx - ox) * dirx + (cy - oy) * diry
                head = o['palodze'] + o['augstums'] if o['tips'] != 'durvis' else 2100
                if o['tips'] == 'durvis' or head > HDR_BOT or abs(head - HDR_BOT) <= 150:
                    head = HDR_BOT if head <= HDR_BOT + 150 else head
                ops.append({'u0': cu - o['platums'] / 2, 'u1': cu + o['platums'] / 2, 'sill': 0 if o['tips'] == 'durvis' else o['palodze'], 'head': head,
                            'tips': o['tips'], 'fix': head == HDR_BOT, 'wh': float(o.get('augstums') or 2070), 'sp': SP})
        sd_ = 'north' if ny < -.5 else 'south' if ny > .5 else 'west' if nx < -.5 else 'east'
        if gable_:   # frontona slīpie un fiksētie logi (model.json gableWins): aila ar kores slīpumu augšā
            eave_, tn_ = float((m.get('jumts') or {}).get('eave') or 2600), roof['planes'][0][2]
            mp_ = (lambda a: Dd - a) if sd_ == 'east' else (lambda a: W - a) if sd_ == 'north' else (lambda a: a)   # plāna koordināte -> fasādes u (no kreisās, skatoties no ārpuses)
            zfac = lambda uf: z(pL[0] + dirx * uf, pL[1] + diry * uf)   # jumta apakša fasādes līnijā
            for gw in m.get('gableWins') or []:
                if gw.get('side') != sd_:
                    continue
                fa, fb = sorted((mp_(float(gw['u0'])), mp_(float(gw['u1']))))
                if gw.get('win'):
                    ops.append({'u0': fa - ext_l, 'u1': fb - ext_l, 'sill': float(gw['z0']), 'head': float(gw.get('z1') or gw['z0'] + 550), 'tips': 'logs', 'fix': False, 'wh': float(gw.get('z1') or 0) - float(gw['z0']), 'sp': 0})
                    continue
                z0_, gap_ = float(gw.get('z0') or 2450), (float(gw['gap']) if gw.get('gap') is not None else 245.0)
                if gw.get('h') is not None:   # trapece ar roku: augstums h pie u0 malas, leņķis ang uz u1 pusi (augšmala nav pēc jumta)
                    hl_ = max(0.0, float(gw['h']))
                    hr_ = max(0.0, hl_ + (float(gw['u1']) - float(gw['u0'])) * math.tan(math.radians(float(gw.get('ang') or 0))))
                    ua_, ub_ = mp_(float(gw['u0'])), mp_(float(gw['u1']))
                    line_ = (ua_ - ext_l, z0_ + hl_, ub_ - ext_l, z0_ + hr_) if ua_ <= ub_ else (ub_ - ext_l, z0_ + hr_, ua_ - ext_l, z0_ + hl_)
                    ops.append({'u0': fa - 20 - ext_l, 'u1': fb + 20 - ext_l, 'sill': z0_ - 40, 'head': max(line_[1], line_[3]) + 20, 'tips': 'gwin', 'gw': True, 'gap': gap_, 'line': line_, 'fix': False, 'wh': 0, 'sp': 0})
                    continue
                if MONO:   # vienslīpa profila siena: augšmala pa vienu slīpumu, aila apgriezta tur, kur jumta līnija nokāpj zem loga apakšas
                    c0_, k_ = zfac(0) - gap_, (zfac(el_) - zfac(0)) / (el_ or 1)
                    uz_ = (z0_ - c0_) / k_ if abs(k_) > 1e-9 else (-1e9 if c0_ >= z0_ else 1e9)
                    a0_, a1_ = (max(fa, uz_), fb) if k_ > 0 else (fa, min(fb, uz_))
                else:
                    uMin = max(0.0, (z0_ + gap_ - eave_) / tn_)
                    a0_, a1_ = max(fa, uMin), min(fb, el_ - uMin)
                if a1_ - a0_ < 50:
                    continue
                ops.append({'u0': a0_ - 20 - ext_l, 'u1': a1_ + 20 - ext_l, 'sill': z0_ - 40, 'head': P.top_at(0) + 0, 'tips': 'gwin', 'gw': True, 'gap': gap_, 'fix': False, 'wh': 0, 'sp': 0})
            # divi blakus slīpie logi (/ \) tuvāk par 700: viena aila kā piecstūris ar kopīgu horizontālo (ne trapecēm ar roku)
            gws_ = sorted((o for o in ops if o.get('gw') and not o.get('line')), key=lambda o: o['u0'])
            for o1, o2 in zip(gws_, gws_[1:]):
                if o1 in ops and (o2['u0'] + 20) - (o1['u1'] - 20) < 700:
                    o2.update(u0=o1['u0'], sill=min(o1['sill'], o2['sill']), gap=min(o1['gap'], o2['gap']))
                    ops.remove(o1)
        junc = []
        for p in part:
            for pt in (p['a'], p['b']):
                dn = (pt[0] - ox) * (-nx) + (pt[1] - oy) * (-ny)     # attālums iekšup no karkasa ārmalas
                if 0 < dn < D + 300:
                    cu = (pt[0] - ox) * dirx + (pt[1] - oy) * diry
                    if 0 < cu < Lp:
                        junc.append((cu, DPART[p['id']], None))
        if dzr:   # frontons paaugstināts līdz spāres augšai: slīpā loga sprauga no augšmalas lielāka par tikpat (logs paliek savā vietā)
            for o in ops:
                if o.get('gw'):
                    o['gap'] = o['gap'] + dzr
        build_panel(P, ops, junc, (through and cvL, through and cvR))
        P.edge, P.side = e, ('north' if ny < -.5 else 'south' if ny > .5 else 'west' if nx < -.5 else 'east')
        P.o, P.dir, P.nin = (ox, oy), (dirx, diry), (-nx, -ny)
        panels.append(P)
    # starpsienas
    S2 = LY['S2']['layers']
    PR = []     # starpsienu neapstrādātie gabali (ass, gali, biezums), lai gali saskaras ar blakus sienām
    for j, p in enumerate(part):
        t = float(p['t'])
        dpart = max(45.0, round(t - (sum(float(l[1] or 0) for l in S2 if (len(l) < 3 or l[2] != 'i')) if abs(t - sum(float(l[1] or 0) for l in S2)) < 2 else 50)))
        hz = abs(p['a'][1] - p['b'][1]) < 1
        a_, b_ = (p['a'][0], p['b'][0]) if hz else (p['a'][1], p['b'][1])
        PR.append({'hz': hz, 'c': p['a'][1] if hz else p['a'][0], 'lo': min(a_, b_), 'hi': max(a_, b_), 'dp': dpart, 'walls': [p]})
    # kolineāras starpsienas, ko perpendikulāra siena (T mezgls) sadalījusi, ir viena siena: apvieno vienā panelī
    again = True
    while again:
        again = False
        for ia in range(len(PR)):
            for ib in range(len(PR)):
                a_, b_ = PR[ia], PR[ib]
                if ia == ib or a_['hz'] != b_['hz'] or abs(a_['c'] - b_['c']) > 5 or abs(a_['dp'] - b_['dp']) > 1 or b_['lo'] < a_['lo']:
                    continue
                gap_ = b_['lo'] - a_['hi']
                if not -1 <= gap_ <= 400:
                    continue
                tee_ = any(q['hz'] != a_['hz'] and a_['hi'] - 60 <= q['c'] <= b_['lo'] + 60 and q['lo'] - q['dp'] - 150 <= a_['c'] <= q['hi'] + q['dp'] + 150
                           for q in PR if q is not a_ and q is not b_)
                if not a_['hz']:   # [MM] X mezgls: horizontālā siena turpinās abās pusēs, tad vertikālā tur dalās (abas cauri nevar iet: karkasi krustotos)
                    X_, tol_ = a_['dp'] / 2 + 60, a_['dp'] + 200
                    hx = [q for q in PR if q['hz'] and a_['hi'] - 5 <= q['c'] <= b_['lo'] + 5]
                    if any(any(q['lo'] < a_['c'] - X_ and q['hi'] >= a_['c'] - tol_ for q in hx if abs(q['c'] - h0['c']) < 5)
                           and any(q['hi'] > a_['c'] + X_ and q['lo'] <= a_['c'] + tol_ for q in hx if abs(q['c'] - h0['c']) < 5) for h0 in hx):   # tikai vienā līnijā (nobīdītas = divi T mezgli, vertikālā iet cauri)
                        continue
                if gap_ <= 260 or tee_:   # kā plānā (cad.js): kolineāri gabali ar spraugu līdz 260 mm (izgriezts mezgls) ir viena siena
                    PR[ia] = {**a_, 'hi': max(a_['hi'], b_['hi']), 'walls': a_['walls'] + b_['walls']}
                    del PR[ib]
                    again = True
                    break
            if again:
                break

    def _snap(j, end):
        """Starpsienas gals j (0 = lo, 1 = hi) uz tuvāko perpendikulāro ārsienas iekšmalu vai starpsienas skaldni (bez spraugām)."""
        me = PR[j]
        cur = me['hi'] if end else me['lo']
        sg = 1 if end else -1                      # virziens no sienas ķermeņa uz galu
        best, bd = None, 1e9
        for P0 in [q for q in panels if q.kind == 'arsiena']:
            (ex0, ey0), (ex1, ey1) = P0.edge
            ehz = abs(ey0 - ey1) < 1
            if ehz == me['hz']:
                continue
            line = ex0 if me['hz'] else ey0
            inner = line - (off + D) * (1 if (P0.side in ('east', 'south')) else -1)
            span = sorted((ey0, ey1) if me['hz'] else (ex0, ex1))
            if span[0] - 1 <= me['c'] <= span[1] + 1 and abs(cur - inner) < 500 and abs(cur - inner) < bd:
                best, bd = inner, abs(cur - inner)
        cand = [q for i, q in enumerate(PR) if i != j and q['hz'] != me['hz'] and abs(cur - q['c']) < q['dp'] / 2 + 300
                and q['lo'] - me['dp'] - 150 <= me['c'] <= q['hi'] + me['dp'] + 150]
        if cand:
            q = min(cand, key=lambda r: abs(cur - r['c']))
            same = [r for r in PR if r['hz'] == q['hz'] and abs(r['c'] - q['c']) < 5]
            lo2, hi2 = min(r['lo'] for r in same), max(r['hi'] for r in same)
            X_, tol_ = q['dp'] / 2 + 60, me['dp'] + 200
            # siena turpinās abās pusēs: viens gabals iet garām vai divi gabali beidzas tieši pie šīs sienas (T mezgls to sadalījis);
            # kolineārs gabals tālāk ar atstarpi (piem. aiz atvērtas ejas) nav turpinājums, tur ir L stūris ar kasti
            tee = (any(r['lo'] < me['c'] - X_ and r['hi'] > me['c'] + X_ for r in same)
                   or (any(r['lo'] < me['c'] - X_ and r['hi'] >= me['c'] - tol_ for r in same) and any(r['hi'] > me['c'] + X_ and r['lo'] <= me['c'] + tol_ for r in same)))

            coll = any(i != j and r['hz'] == me['hz'] and abs(r['c'] - me['c']) < 5 and abs((r['lo'] if end else r['hi']) - cur) < 300 for i, r in enumerate(PR))
            near = q['c'] - sg * q['dp'] / 2        # skaldne, kas pavērsta pret sienas ķermeni
            far = q['c'] + sg * q['dp'] / 2
            pass_through = me['hz'] and not tee and not coll      # L stūrī horizontālā iet cauri līdz tālajai šķautnei
            ends_here = not me['hz'] and (abs(q['lo'] - me['c']) < me['dp'] + 200 or abs(q['hi'] - me['c']) < me['dp'] + 200)
            cont = any(i != j and r['hz'] == me['hz'] and abs(r['c'] - me['c']) < 5 and abs((r['lo'] if end else r['hi']) - (q['c'] + sg * q['dp'] / 2)) < 300 for i, r in enumerate(PR))
            hpair = ends_here and any(r is not q and r['hz'] == q['hz'] and abs(r['c'] - q['c']) < 5 and (abs(r['lo'] - me['c']) < me['dp'] + 200 or abs(r['hi'] - me['c']) < me['dp'] + 200) for r in PR)
            v = far if (pass_through or (ends_here and cont and end) or hpair) else near   # T: starpsiena beidzas pie šīs sienas; augšējā daļa iet cauri, apakšējā pieslēdzas
            if abs(cur - v) < bd or best is None:
                best, bd = v, abs(cur - v)
        return cur if best is None else best

    SN = [(_snap(j, 0), _snap(j, 1)) for j in range(len(PR))]

    def _joins(j):
        """Starpsienas j mezgli ar perpendikulārām starpsienām: T mezgli (kaste vidū) un L stūri (pagriezts statnis galā)."""
        me, (lo, hi) = PR[j], SN[j]
        jun, ends = [], [False, False]
        for i, q in enumerate(PR):
            if i == j or q['hz'] == me['hz']:
                continue
            qlo, qhi = SN[i]
            for e_, o_ in ((qlo, qhi), (qhi, qlo)):
                if abs(e_ - me['c']) > me['dp'] / 2 + 5 or not (lo - 5 <= q['c'] <= hi + 5):
                    continue
                sd = 1 if o_ > me['c'] else -1               # kurā pusē ir pieslēgtās sienas ķermenis
                if q['c'] - lo < max(q['dp'], KD) / 2 + 60:
                    ends[0] = sd
                elif hi - q['c'] < max(q['dp'], KD) / 2 + 60:
                    ends[1] = sd
                elif not any(abs(c0 - (q['c'] - lo)) < 60 for c0, _w, _s in jun):
                    jun.append((q['c'] - lo, q['dp'], sd))
        return jun, tuple(ends)

    for j in range(len(PR)):
        hz, fixed_c, dpart = PR[j]['hz'], PR[j]['c'], PR[j]['dp']
        lo, hi = SN[j]
        Lp = hi - lo
        if Lp < 200:
            continue
        J_ = m.get('jumts') or {}
        top_ = [ceil, ceil]
        if not m.get('ceiling') and not m.get('loft') and J_.get('forma') in ('vienslipa', 'parapets'):   # bez griestiem: līdz jumta apakšai
            fall_ = J_.get('krit') if J_.get('krit') in MONO_HI else 'south'
            W_, D_ = float(m['W']), float(m['D'])
            lo_ = float(J_.get('h_zema') or J_.get('eave') or 2600)
            par_ = J_.get('forma') == 'parapets'
            hi_ = float(J_.get('h_augsta') or lo_ + (500 if par_ else 900))
            dz_ = float(J_['dz'] if J_.get('dz') is not None else 300) if par_ else 0
            tn_ = max(0, hi_ - dz_ - lo_) / (D_ if fall_ in ('north', 'south') else W_)
            for e_, u_ in enumerate((lo, hi)):
                x_, y_ = (u_, fixed_c) if hz else (fixed_c, u_)
                top_[e_] = lo_ + tn_ * {'south': D_ - y_, 'north': y_, 'east': W_ - x_, 'west': x_}[fall_]
        P = Panel(f'S{j + 1}', 'starpsiena', Lp, [(0, top_[0]), (Lp, top_[1])], dpart, '(starpsiena)')
        ops = []
        for o in d['opens']:
            p = next((w_ for w_ in PR[j]['walls'] if w_['id'] == o['siena']), None)
            if p is None:
                continue
            wd = (p['b'][0] - p['a'][0], p['b'][1] - p['a'][1])
            wl_ = math.hypot(*wd)
            c_ = (p['a'][0] + wd[0] / wl_ * o['poz']) if hz else (p['a'][1] + wd[1] / wl_ * o['poz'])
            cu = c_ - lo
            ops.append({'u0': cu - o['platums'] / 2, 'u1': cu + o['platums'] / 2, 'sill': 0 if o['tips'] == 'durvis' else o['palodze'],
                        'head': HDR_BOT if o['tips'] == 'durvis' else o['palodze'] + o['augstums'], 'tips': o['tips'],
                        'fix': o['tips'] == 'durvis', 'wh': float(o.get('augstums') or 2070), 'sp': SP})
        jn_, re_ = _joins(j)
        build_panel(P, ops, jn_, re_)
        P.axis = (hz, fixed_c, lo, hi)
        panels.append(P)
    pie = [s.format(D=D, DJ=DJ, NB=NB) for s in PIE]
    if sc_ in ('zd', 'ar'):
        pie = [('Stūri: ' + ('ziemeļu un dienvidu' if sc_ == 'zd' else 'austrumu un rietumu') + ' sienu paneļi iet cauri līdz ārmalai, pārējās sienas pieiet pie to iekšējās šķautnes; iekšējā stūrī caurejošais panelis ir garāks par karkasa biezumu.') if s.startswith('Stūri:') else s for s in pie]
    res = {'id': m.get('id'), 'zp': ZP, 'seat': seat, 'paneli': panels, 'jumts': roof, 'D': D, 'DJ': DJ, 'off': off, 'piezimes': pie + warn, 'slani': LY}
    roof['rafs3d'] = _roof_parts(res)
    return res


def cutlist(panels):
    rows = {}
    for P in panels:
        for q in P.m:
            k = (q['nos'], int(round(q['h'])), int(round(q['b'])), int(round(q['garums'])))
            rows[k] = rows.get(k, 0) + 1
    return sorted(((n, h, b, g, c) for (n, h, b, g), c in rows.items()), key=lambda r: (r[0], -r[3]))


def spare_list(roof, DJ):
    rows = {}
    rf = (roof.get('rafs3d') or (None, None))[1]
    if rf:   # no jumta paneļiem (tie paši, kas 3D un SketchUp): spāres garums = garākā mala, kores dēlis = paneļa garums
        for r in rf:
            if r.get('loma') == 'ridge_beam':   # augstums no profila (bez pārkares pilns dēlis > DJ): tuvākais tirgus izmērs uz augšu
                hz_ = max(p[1] for p in r['poly']) - min(p[1] for p in r['poly'])
                k = ('KORES DĒLIS', next((h_ for h_ in (145, 170, 195, 220, 245, 295) if h_ >= hz_ - 1), int(math.ceil(hz_))), 45, int(round(r['w'] / 10) * 10))
            elif r.get('loma') == 'eave_block':
                k = ('NOSLĒDZOŠAIS ŠĶĒRSIS', int(round(DJ)), 45, int(round(r['w'])))
            else:
                pl = r['poly']
                k = ('SPARE', int(round(DJ)), 45, int(round(max(math.dist(a, b) for a, b in zip(pl, pl[1:] + pl[:1])) / 10) * 10))
            rows[k] = rows.get(k, 0) + 1
    for n, g in ([] if rf else roof['spares']):
        k = ('SPARE', int(round(DJ)), 45, int(round(g / 10) * 10))
        rows[k] = rows.get(k, 0) + 1
    for g in roof['ielejas']:
        k = ('IELEJAS SPARE', int(round(DJ)), 45, int(round(g / 10) * 10))
        rows[k] = rows.get(k, 0) + 1
    return sorted(((n, h, b, g, c) for (n, h, b, g), c in rows.items()), key=lambda r: (r[0], -r[3]))



def _roof_parts(res):
    """Jumta paneļi (spāres + kores dēļi) 3D: (spāru asis, [{'pan','o','d','n','poly', 'w'?, 'nos'?, 'loma'?}])."""
    # spāres: katrai jumta plaknei, soļi SPARE_CC pa horizontāli perpendikulāri kritumam, nogriezti pret plaknes kontūru
    rafters, rafs = [], []
    DJ = res['DJ']
    ZPf, off = res['zp'], res['off']
    zr_ = res['jumts']['z']
    ZE0 = min(zr_(p[0], p[1]) for p in res['jumts']['poly'])   # jumta apakša fasādes līnijā (pie teknes)
    MO = res['jumts'].get('mono')   # vienslīpu jumts: augšgalā nav kores dēļa, spāre ar iezāģi guļ uz augstās sienas augšgulšņa (ZPH)
    ZPH = res['jumts'].get('zph')
    for name, pts, tn in res['jumts']['planes']:
        P3 = [tuple(p) for p in pts]
        P3 = [p for i, p in enumerate(P3) if math.dist(p, P3[i - 1]) > 1e-6]   # bez dubultiem punktiem (L jumta ielejas slīpnei ir divreiz tas pats stūris)
        if len(P3) < 3:
            continue
        a, b = P3[0], P3[1]
        c = max(P3[2:], key=lambda q: abs((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])) + abs(q[2] - a[2]))   # trešais punkts ne uz vienas taisnes
        ux, uy, uz = b[0] - a[0], b[1] - a[1], b[2] - a[2]
        vx, vy, vz = c[0] - a[0], c[1] - a[1], c[2] - a[2]
        nx_, ny_, nz_ = uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx
        if abs(nz_) < 1e-9:
            continue
        gx, gy = -nx_ / nz_, -ny_ / nz_
        gl = math.hypot(gx, gy)
        if gl < 1e-9:
            continue
        dx, dy = gx / gl, gy / gl             # kritums uz augšu (plānā)
        lx, ly = -dy, dx
        zf = lambda x, y: a[2] + gx * (x - a[0]) + gy * (y - a[1])
        nn = math.sqrt(gx * gx + gy * gy + 1)
        nrm = (-gx / nn, -gy / nn, 1 / nn)
        poly2 = [(p[0], p[1]) for p in P3]
        lats = [p[0] * lx + p[1] * ly for p in poly2]
        l0, l1 = min(lats), max(lats)
        # jumta paneļi: no frontona karkasa ārmalas (bez pārkares) vai līdz jumta malai − 35 (ar pārkari, augšgulsnis turpinās zem pārkares),
        # dalīti vienādos gabalos ≤ ROOF_W; katrā panelī spāre abās malās un vienāds solis ≤ 600 (simetriski), salaidumā 2 spāres (90)
        hp = [p[0] * lx + p[1] * ly for p in res['jumts']['poly']]
        f0, f1 = min(hp), max(hp)
        a_ = l0 + PL_EDGE if l0 < f0 - 1 else max(l0, f0 + off)
        b_ = l1 - PL_EDGE if l1 > f1 + 1 else min(l1, f1 - off)
        if b_ - a_ < 2 * B:
            continue
        res.setdefault('jspan', []).append(round(b_ - a_))   # jumta paneļu josla gar sienu (iestatījumu logā rāda dalījuma mērus)
        npan = min(JPAN, max(1, int((b_ - a_) // 600))) if JPAN else max(1, math.ceil((b_ - a_) / ROOF_W - 1e-9))
        pw = (b_ - a_) / npan
        bnd = [a_ + k_ * pw for k_ in range(npan + 1)]
        if npan >= 3 and JMID and (b_ - a_) - (npan - 2) * JMID >= 2 * 600:   # vidējie paneļi apaļā platumā, malējie = atlikums / 2
            e_ = ((b_ - a_) - (npan - 2) * JMID) / 2
            bnd = [a_] + [a_ + e_ + k_ * JMID for k_ in range(npan - 1)] + [b_]
        eave_w = max((P_ for P_ in res['paneli'] if P_.kind == 'arsiena' and hasattr(P_, 'nin') and P_.nin[0] * dx + P_.nin[1] * dy > .9), key=lambda P_: P_.L, default=None)
        pref = 'J' + (eave_w.id if eave_w else str(len(rafs)))
        s_r = max(p[0] * dx + p[1] * dy for p in poly2)          # kores līnija (spāres augšgals)
        f_hi = max(p[0] * dx + p[1] * dy for p in res['jumts']['poly'])   # vienslīpam: augstās fasādes līnija pa kritumu
        rl = [p[0] * lx + p[1] * ly for p in poly2 if abs(p[0] * dx + p[1] * dy - s_r) < 1]
        for k_ in ([] if MO else range(npan)):   # kores dēlis 45×145 katra paneļa augšmalā (abu slīpju dēļi kopā 90, guļ frontona kores mezglā)
            r0, r1 = max(bnd[k_], min(rl)), min(bnd[k_ + 1], max(rl))
            if r1 - r0 > 50:
                if GOV:   # ar pārkari: dēlis 45×145 zem kores frontona ligzdā
                    zt = zf(r0 * lx + s_r * dx, r0 * ly + s_r * dy) + DJ * nn - B * gl   # augša līdz ar spāres augšu pie dēļa ārmalas
                    pl = [(s_r - B, zt - RBH), (s_r, zt - RBH), (s_r, zt), (s_r - B, zt)]
                else:     # bez pārkares (EZIZ 2026-11-29): pilns kores dēlis no frontona virsotnes (spāres apakša korē) līdz spāres augšai, augša pa slīpumu
                    zb_ = zf(r0 * lx + s_r * dx, r0 * ly + s_r * dy)
                    pl = [(s_r - B, zb_), (s_r, zb_), (s_r, zb_ + DJ * nn), (s_r - B, zb_ + DJ * nn - B * gl)]
                rafs.append({'pan': f'{pref}{k_ + 1}', 'nos': 'HOR.STATNIS', 'loma': 'ridge_beam', 'w': _r(r1 - r0), 'o': [_r(r0 * lx), _r(r0 * ly)], 'd': [round(dx, 5), round(dy, 5)], 'n': [round(lx, 5), round(ly, 5)], 'poly': [[_r(a__), _r(b__)] for a__, b__ in pl]})
        pos = []
        for k_ in range(npan):
            ps, pw_ = bnd[k_], bnd[k_ + 1] - bnd[k_]
            ns = max(1, math.ceil((pw_ - B) / SPARE_CC - 1e-9))   # simetriski: spāre abās paneļa malās, vienāds solis ≤ 600
            pos += [(ps + j * (pw_ - B) / ns, f'{pref}{k_ + 1}') for j in range(ns + 1)]
        if GOV:   # frontons ieiet jumta panelī: frontona zonā spāres nav, spāre abās frontona pusēs
            gz = []
            if l0 < f0 - 1:
                gz.append((f0 + off, f0 + off + res['D']))
            if l1 > f1 + 1:
                gz.append((f1 - off - res['D'], f1 - off))
            for z0_, z1_ in gz:
                pan_ = min(pos, key=lambda tp: abs(tp[0] - z0_))[1] if pos else pref
                # ārējā spāre: iekšmala 10 mm ārpus fasādes (karkass + visi ārējie pīrāga slāņi); iekšējā spāre 10 mm no frontona iekšmalas
                new_ = [(z0_ - off - GSP - B, pan_), (z1_ + GSP, pan_)] if z0_ < (f0 + f1) / 2 else [(z0_ - GSP - B, pan_), (z1_ + off + GSP, pan_)]
                zl_, zh_ = new_[0][0] + B, new_[1][0]   # starp abām spārēm (frontons + atstarpes)
                pos = [tp for tp in pos if not any(tp[0] < n_[0] + B - 1 and tp[0] + B > n_[0] + 1 for n_ in new_) and not (tp[0] < zh_ and tp[0] + B > zl_)] + new_
            pos.sort()
        eaves = []   # bez pārkares pie teknes: (t, sw, zb, pan) spārēm, kuru gals vertikāls karkasa ārmalā
        for t, pan in pos:
            lc = t + B / 2
            xs = []
            for i in range(len(poly2)):
                p, q_ = poly2[i], poly2[(i + 1) % len(poly2)]
                lp, lq = p[0] * lx + p[1] * ly, q_[0] * lx + q_[1] * ly
                if (lp - lc) * (lq - lc) < 0:
                    f = (lc - lp) / (lq - lp)
                    x, y = p[0] + (q_[0] - p[0]) * f, p[1] + (q_[1] - p[1]) * f
                    xs.append(x * dx + y * dy)
            xs.sort()
            for i in range(0, len(xs) - 1, 2):
                s0, s1 = xs[i], xs[i + 1]
                if abs(s1 - s_r) < 1 and not MO:
                    s1 -= B                    # korē spāre beidzas pie kores dēļa
                if s1 - s0 < 50:
                    continue
                p0 = (lc * lx + s0 * dx, lc * ly + s0 * dy)
                p1 = (lc * lx + s1 * dx, lc * ly + s1 * dy)
                rafters.append([[_r(p0[0]), _r(p0[1]), _r(zf(*p0))], [_r(p1[0]), _r(p1[1]), _r(zf(*p1))], [round(v, 4) for v in nrm]])
                # spāres profils vertikālā plaknē (u = s pa kritumu, z): iezāģis 50 uz augšgulšņa, bez pārkares gals vertikāls karkasa ārmalā, korē vertikāls zāģējums
                zb = lambda sv: zf(lc * lx + sv * dx, lc * ly + sv * dy)
                zlow = min(zf(*q_) for q_ in poly2)
                dz = DJ * nn
                ovl = max(0.0, (ZE0 - zb(s0)) / gl) if zb(s0) <= zlow + 1 else 0.0
                sw = s0 + ovl + off
                if zb(s0) <= zlow + 1 and sw + res['seat'] / gl < s1:
                    sc = res['seat'] / gl
                    pl = ([(s0, zb(s0)), (sw, zb(sw))] if ovl > 1 else []) + [(sw, ZPf), (sw + sc, ZPf), (s1, zb(s1)), (s1, zb(s1) + dz), (sw if ovl <= 1 else s0, zb(sw if ovl <= 1 else s0) + dz)]
                    if ovl <= 1:
                        eaves.append((t, sw, zb, pan))
                else:
                    pl = [(s0, zb(s0)), (s1, zb(s1)), (s1, zb(s1) + dz), (s0, zb(s0) + dz)]
                if MO and ZPH is not None:   # augstā siena: iezāģis karkasa iekšmalā (vertikāls), horizontāls pa augšgulsni; bez pārkares gals vertikāls karkasa ārmalā
                    s_hi = f_hi - off                                  # augstās sienas karkasa ārmala (pa kritumu)
                    s_in = s_hi - res['D']                             # karkasa iekšmala
                    if s0 < s_in < s1 and zb(s_in) < ZPH:
                        s_x = s_in + (ZPH - zb(s_in)) / gl             # kur spāres apakša sasniedz augšgulšņa augšu
                        end_ = min(s1, s_hi) if s1 <= f_hi + 1 else s1   # bez pārkares spāre beidzas karkasa ārmalā
                        top_ = [(e_, zb(e_) + dz) for e_ in (end_, pl[-1][0])]
                        low_ = [q_ for q_ in pl[:-2] if q_[0] < s_in - .5]   # apakšmala līdz iezāģim (zemās sienas iezāģis paliek)
                        pl = low_ + [(s_in, zb(s_in)), (s_in, ZPH)] + ([(s_x, ZPH), (end_, zb(end_))] if s_x < end_ - .5 else [(end_, ZPH)]) + top_
                rafs.append({'pan': pan, 'o': [_r(t * lx), _r(t * ly)], 'd': [round(dx, 5), round(dy, 5)], 'n': [round(lx, 5), round(ly, 5)], 'poly': [[_r(a_), _r(b_)] for a_, b_ in pl]})
        # bez pārkares: noslēdzošie šķērši starp spārēm teknes galā (45 biezi, stāvus uz augšgulšņa, ārmala pa spāru galiem)
        eaves.sort(key=lambda e: e[0])
        for (ta, swa, zba, pa), (tb, swb, zbb, pb) in zip(eaves, eaves[1:]):
            gap = tb - (ta + B)
            if gap < 20 or gap > SPARE_CC + 50 or abs(swa - swb) > 1:
                continue
            pl = [(swa, ZPf), (swa + B, ZPf), (swa + B, zba(swa + B) + DJ * nn), (swa, zba(swa) + DJ * nn)]
            rafs.append({'pan': pa, 'nos': 'HOR.STATNIS', 'loma': 'eave_block', 'w': _r(gap), 'o': [_r((ta + B) * lx), _r((ta + B) * ly)],
                         'd': [round(dx, 5), round(dy, 5)], 'n': [round(lx, 5), round(ly, 5)], 'poly': [[_r(a_), _r(b_)] for a_, b_ in pl]})
    return rafters, rafs


FLOOR_W = 3500.0              # grīdas / mansarda paneļa max platums pāri sijām (transportam)
LOFT_GAP = 2.0                # mansarda panelim atkāpe no karkasa iekšmalas katrā pusē (kopā 4 mm uzlaide, lai neplēš membrānas)


def _beam_h(layers, default):
    """Siju augstums no pīrāga karkasa slāņa: nosaukumā '45x195' -> 195, citādi slāņa biezums; 0, ja karkasa slāņa nav."""
    for l in layers or []:
        if (l[2] if len(l) > 2 else '') == 'i' or str(l[0]).upper().startswith('C24'):
            mm = re.search(r'(\d{2,3})\s*[x×]\s*(\d{2,3})', str(l[0]))
            return float(mm.group(2)) if mm else float(l[1] or default)
    return 0.0


def _hpanel(pid, x0, y0, x1, y1, along_x, T, cut_end=None):
    """Horizontāls panelis (grīda / mansards): malu sijas visā garumā gar garo asi, starp tām sijas c/c 600 no gala (abos galos sija).
    along_x: malu sijas paralēli x. Atgriež {'id','box','m':[{nos,loma,x0,y0,x1,y1,garums,w}]}."""
    Lg = (x1 - x0) if along_x else (y1 - y0)   # malu siju garums
    Wd = (y1 - y0) if along_x else (x1 - x0)   # sijas pāri
    mem = []
    def add(loma, u0, u1, v0, v1, ln):
        if along_x:
            mem.append({'nos': 'HOR.SIJA', 'loma': loma, 'x0': _r(x0 + u0), 'x1': _r(x0 + u1), 'y0': _r(y0 + v0), 'y1': _r(y0 + v1), 'garums': _r(ln), 'w': T})
        else:
            mem.append({'nos': 'HOR.SIJA', 'loma': loma, 'x0': _r(x0 + v0), 'x1': _r(x0 + v1), 'y0': _r(y0 + u0), 'y1': _r(y0 + u1), 'garums': _r(ln), 'w': T})
    add('rim', 0, Lg, 0, B, Lg)
    add('rim', 0, Lg, Wd - B, Wd, Lg)
    pos = [CC * k for k in range(int((Lg - B) // CC) + 1)]
    if pos and Lg - B - pos[-1] < MIN_GAP + B:   # pēdējā atstarpe par mazu: priekšpēdējo nelikt
        pos = pos[:-1]
    pos.append(Lg - B)
    for p in pos:
        add('joist', p, p + B, B, Wd - B, Wd - 2 * B)
    return {'id': pid, 'box': (_r(x0), _r(y0), _r(x1), _r(y1)), 'along_x': along_x, 'm': mem, 'pos': [_r(p) for p in pos], 'T': T}


def _split(a, b, n):
    return [(a + (b - a) * i / n, a + (b - a) * (i + 1) / n) for i in range(n)]


def floor_split(m, short):
    """Grīdas paneļu skaits (platumā, garumā): karkass_iest.grida_platuma / grida_garuma; automātiski platumā nedala līdz 5 m, garumā nedala."""
    s = (m.get('projekts') or {}).get('karkass_iest') or {}
    nw = int(s.get('grida_platuma') or 0) or (1 if short <= 5000 else max(2, math.ceil(short / 3700 - 1e-9)))
    nl = int(s.get('grida_garuma') or 0) or 1
    return max(1, min(8, nw)), max(1, min(8, nl))


def _floor_rects(poly, off):
    """Taisnleņķa kontūra (L, T, U) -> taisnstūri grīdas paneļiem: ārmalas atkāptas līdz karkasa ārmalai, dalījuma līnijas pa ieliektajiem stūriem.
    Dala joslās pa x vai pa y: kur sanāk mazāk gabalu (vienādi: kur garākas joslas)."""
    n = len(poly)
    if any(abs(poly[i][0] - poly[i - 1][0]) > 1 and abs(poly[i][1] - poly[i - 1][1]) > 1 for i in range(n)):
        return []   # slīpa mala
    def inside(x, y):
        c = False
        for i in range(n):
            (xa, ya), (xb, yb) = poly[i - 1], poly[i]
            if (ya > y) != (yb > y) and x < xa + (y - ya) * (xb - xa) / (yb - ya):
                c = not c
        return c
    best = None
    for ax in (0, 1):   # ax 0: joslas gar x (dala pa y)
        us, vs = sorted({p[ax] for p in poly}), sorted({p[1 - ax] for p in poly})
        ins = lambda u, v: inside(u, v) if ax == 0 else inside(v, u)
        runs = []
        for v0, v1 in zip(vs, vs[1:]):
            cur = None
            for u0, u1 in zip(us, us[1:]):
                if ins((u0 + u1) / 2, (v0 + v1) / 2):
                    if cur and cur[1] == u0:
                        cur[1] = u1
                    else:
                        cur = [u0, u1, v0, v1]
                        runs.append(cur)
                else:
                    cur = None
        out = []
        for r in runs:   # vienāda platuma blakus joslas savieno
            q = next((q for q in out if q[0] == r[0] and q[1] == r[1] and q[3] == r[2]), None)
            if q:
                q[3] = r[3]
            else:
                out.append(list(r))
        rects = []
        for u0, u1, v0, v1 in out:
            free = lambda side: not any(_touch(q, side, (u0, u1, v0, v1)) for q in out)
            r = [u0 + (off if free('u0') else 0), u1 - (off if free('u1') else 0),
                 v0 + (off if free('v0') else 0), v1 - (off if free('v1') else 0)]
            rects.append(r)
        # josla, kas pieslēdzas platākai joslai: tās gals stiepjas līdz platākās joslas atkāptajai malai
        for i, r in enumerate(rects):
            for k, a in enumerate(out):
                if k == i:
                    continue
                b = out[i]
                if min(a[1], b[1]) - max(a[0], b[0]) < 1:
                    continue
                if (a[1] - a[0]) > (b[1] - b[0]):   # a platāka: tās mala pie b ir ārsiena abpus b
                    if abs(a[3] - b[2]) < 1:
                        r[2] = b[2] - off
                    if abs(a[2] - b[3]) < 1:
                        r[3] = b[3] + off
        for i, r in enumerate(rects):   # platākās joslas malas: atkāptas visā garumā (šaurākā josla pienāk klāt)
            b = out[i]
            for k, a in enumerate(out):
                if k != i and min(a[1], b[1]) - max(a[0], b[0]) >= 1 and (b[1] - b[0]) > (a[1] - a[0]):
                    if abs(b[3] - a[2]) < 1:
                        r[3] = b[3] - off
                    if abs(b[2] - a[3]) < 1:
                        r[2] = b[2] + off
        key = (len(rects), -max(r[1] - r[0] for r in rects))
        res_ = [(r[0], r[2], r[1], r[3]) if ax == 0 else (r[2], r[0], r[3], r[1]) for r in rects]
        if best is None or key < best[0]:
            best = (key, res_)
    return best[1]


def _touch(q, side, r):
    """Vai joslas q mala pieskaras joslas r malai side (vienā līnijā un ar kopīgu posmu)."""
    if side in ('u0', 'u1'):
        i, j = (0, 1) if side == 'u0' else (1, 0)
        return abs(q[j] - r[i]) < 1 and min(q[3], r[3]) - max(q[2], r[2]) > 1
    i, j = (2, 3) if side == 'v0' else (3, 2)
    return abs(q[j] - r[i]) < 1 and min(q[1], r[1]) - max(q[0], r[0]) > 1


def floor_panels(m, res):
    """Grīdas paneļi (stabveida pamatiem): ārsienu karkasa ārmalu taisnstūri (L, T, U mājai katram korpusam savs), dalīti gareniski ≤ FLOOR_W platos paneļos."""
    if (m.get('projekts') or {}).get('pamati', 'stabveida') == 'platne':
        return []
    W, Dd = float(m.get('W') or 0), float(m.get('D') or 0)
    poly = [tuple(map(float, p)) for p in (m.get('poly') or [[0, 0], [W, 0], [W, Dd], [0, Dd]])]
    off = res['off']
    xs, ys = [p[0] for p in poly], [p[1] for p in poly]
    T = _beam_h((res['slani'].get('G1') or {}).get('layers'), 195.0) or 195.0
    rects, note = [(min(xs) + off, min(ys) + off, max(xs) - off, max(ys) - off)], ''
    if len(poly) > 4:
        R_ = _floor_rects(poly, off)
        if R_:
            rects = R_
        else:
            note = 'grīdas paneļi rēķināti mājas gabarītu taisnstūrim (kontūrai ir slīpa mala), pārbaudīt'
    out = []
    for x0, y0, x1, y1 in sorted(rects, key=lambda r: (r[1], r[0])):
        along_x = (x1 - x0) >= (y1 - y0)
        short, long_ = ((y0, y1), (x0, x1)) if along_x else ((x0, x1), (y0, y1))
        nw, nl = floor_split(m, short[1] - short[0])
        for a, b in _split(*short, nw):
            for c, d in _split(*long_, nl):
                pid = f'G{len(out) + 1}'
                out.append(_hpanel(pid, c, a, d, b, True, T) if along_x else _hpanel(pid, a, c, b, d, False, T))
    return out, note


LOFT_MAXL = 3500.0            # mansarda paneļa max garums (EZIZ 2026-11-30): garāku dala, ja nav iestatīts citādi


def _loft_cuts(a, b, sh, paneli, along_x):
    """Mansarda paneļa [a,b] garuma dalījuma vietas, ja garums > LOFT_MAXL: 1. stāva starpsienu asīs (panelis balstās uz tām) tuvāk vidum, citādi vienādi."""
    n = int(math.ceil((b - a) / LOFT_MAXL - 1e-9))
    if n <= 1:
        return []
    cand = []
    for P_ in paneli:   # starpsienas, kas šķērso garo asi un klāj pamatā visu paneļa īso malu
        if P_.kind != 'starpsiena' or not hasattr(P_, 'axis') or P_.axis[0] == along_x:
            continue
        _, c, lo, hi = P_.axis
        if min(hi, sh[1]) - max(lo, sh[0]) > 0.5 * (sh[1] - sh[0]) and a + 100 < c < b - 100:
            cand.append(c)
    cuts, lo_ = [], a
    for i in range(1, n):   # katram griezumam: ne tālāk par LOFT_MAXL no iepriekšējā un atlikumam jāietilpst atlikušajos paneļos
        left = n - i
        lo_lim, hi_lim = max(lo_ + (b - lo_) - left * LOFT_MAXL, lo_ + 100) if False else b - left * LOFT_MAXL, lo_ + LOFT_MAXL
        ideal = lo_ + (b - lo_) / (left + 1)
        ok = [c for c in cand if lo_lim - 1e-6 <= c <= hi_lim + 1e-6 and c > lo_ + 100]
        c = min(ok, key=lambda x: abs(x - ideal)) if ok else ideal
        cuts.append(c)
        lo_ = c
    return cuts


def loft_panels(m, res):
    """Mansarda pārseguma paneļi: mansarda telpas (bez 'atvērts uz 1. stāvu'), malas līdz ārsienu karkasa iekšmalai − 2 mm katrā pusē;
    sijas paralēli mājas īsajai asij, malu sijas gar garo asi; telpas, kuras šķir starpsiena (≤ 300), satiekas pa vidu."""
    L = m.get('loft') or {}
    rects = []
    for rm in L.get('rooms') or []:
        if rm.get('void'):
            continue
        for r in rm.get('r') or []:
            if len(r) >= 4 and r[2] > 100 and r[3] > 100:
                rects.append([float(r[0]), float(r[1]), float(r[0]) + float(r[2]), float(r[1]) + float(r[3])])
    if not rects:
        return [], ''
    W, Dd = float(m.get('W') or 0), float(m.get('D') or 0)
    poly = [tuple(map(float, p)) for p in (m.get('poly') or [[0, 0], [W, 0], [W, Dd], [0, Dd]])]
    io = res['off'] + res['D']
    xs, ys = [p[0] for p in poly], [p[1] for p in poly]
    IX0, IX1, IY0, IY1 = min(xs) + io, max(xs) - io, min(ys) + io, max(ys) - io   # karkasa iekšmala
    SN = 300.0
    for r in rects:   # malas pie sienām: līdz karkasa iekšmalai
        if abs(r[0] - IX0) < SN: r[0] = IX0 + LOFT_GAP
        if abs(r[2] - IX1) < SN: r[2] = IX1 - LOFT_GAP
        if abs(r[1] - IY0) < SN: r[1] = IY0 + LOFT_GAP
        if abs(r[3] - IY1) < SN: r[3] = IY1 - LOFT_GAP
    for i, a in enumerate(rects):   # starp telpām (starpsiena): satiekas pa vidu
        for b in rects[i + 1:]:
            ox_ = min(a[2], b[2]) - max(a[0], b[0]) > 100
            oy_ = min(a[3], b[3]) - max(a[1], b[1]) > 100
            if ox_ and 0 <= b[1] - a[3] <= SN: a[3] = b[1] = (a[3] + b[1]) / 2
            elif ox_ and 0 <= a[1] - b[3] <= SN: b[3] = a[1] = (b[3] + a[1]) / 2
            elif oy_ and 0 <= b[0] - a[2] <= SN: a[2] = b[0] = (a[2] + b[0]) / 2
            elif oy_ and 0 <= a[0] - b[2] <= SN: b[2] = a[0] = (b[2] + a[0]) / 2
    P1 = res['slani'].get('P1')   # mansarda grīdas pīrāgs projektā (S-02): karkasa slānis nosaka siju augstumu
    T = _beam_h(P1['layers'], 195.0) if P1 else 0.0
    note = ''
    if not T:
        T = 195.0
        note = 'Mansarda grīdas pīrāgā (S-02) nav karkasa slāņa (C24 45x…): sijas pieņemtas 45×195, ieliec pīrāgu projektā.'
    along_x = (max(xs) - min(xs)) >= (max(ys) - min(ys))   # malu sijas gar mājas garo asi, sijas pāri īsajai
    ML = max(0, min(8, int(((m.get('projekts') or {}).get('karkass_iest') or {}).get('mansards_garuma') or 0)))   # 0 = automātiski, 1 = nedalīt, 2+ = vienādi
    out = []
    for r in sorted(rects, key=lambda r: (r[1], r[0]) if along_x else (r[0], r[1])):
        long_ = (r[0], r[2]) if along_x else (r[1], r[3])   # platumā nedala (EZIZ 2026-11-29); garumā: iestatījums vai automātiski, ja garāks par LOFT_MAXL
        sh_ = (r[1], r[3]) if along_x else (r[0], r[2])      # panela īsā mala
        if ML:
            cuts = [long_[0] + (long_[1] - long_[0]) * i / ML for i in range(1, ML)]
        else:
            cuts = _loft_cuts(long_[0], long_[1], sh_, res['paneli'], along_x)
        edges = [long_[0]] + cuts + [long_[1]]
        for a, b in zip(edges, edges[1:]):
            pid = f'M{len(out) + 1}'
            out.append(_hpanel(pid, a, r[1], b, r[3], True, T) if along_x else _hpanel(pid, r[0], a, r[2], b, False, T))
    return out, note


def frame3d(m):
    """Karkass 3D skatam: paneļu detaļas kā (u, z) daudzstūri ar dziļumu + spāres. Pasaules punkts = o + dir*u + nin*d (plāna x, y), z uz augšu."""
    res = generate(m)
    panels, mem = [], []
    for P in res['paneli']:
        if getattr(P, 'o', None) is not None and hasattr(P, 'dir'):
            o, dr, ni = P.o, P.dir, P.nin
        elif hasattr(P, 'axis'):
            hz, c, lo, hi = P.axis
            o, dr, ni = ((lo, c - P.D / 2), (1, 0), (0, 1)) if hz else ((c - P.D / 2, lo), (0, 1), (1, 0))
        else:
            continue
        pi = len(panels)
        panels.append({'id': P.id, 'kind': P.kind, 'o': [_r(o[0]), _r(o[1])], 'd': [_r(dr[0]), _r(dr[1])], 'n': [_r(ni[0]), _r(ni[1])], 'D': _r(P.D), 'L': _r(P.L)})
        for q in P.m:
            u0, u1, z0, z1, role = q['u0'], q['u1'], q['z0'], q['z1'], q['loma']
            if q.get('poly'):
                poly = q['poly']
            elif role == 'top_plate' and q.get('cut'):
                k = P.slope_at((u0 + u1) / 2)
                s_ = math.sqrt(1 + k * k)
                zl = z0 if k >= 0 else z0 + abs(k) * (u1 - u0)
                zr = zl + k * (u1 - u0)
                poly = [(u0, zl), (u1, zr), (u1, zr + B * s_), (u0, zl + B * s_)]
            elif q.get('cut') and 'slīps augšgals' in q['cut']:
                pl = NT * B * max(math.sqrt(1 + P.slope_at(u0) ** 2), math.sqrt(1 + P.slope_at(u1) ** 2))
                poly = [(u0, z0), (u1, z0), (u1, P.top_at(u1) - pl), (u0, P.top_at(u0) - pl)]
            else:
                poly = [(u0, z0), (u1, z0), (u1, z1), (u0, z1)]
            mem.append([pi, role, [[_r(a), _r(b)] for a, b in poly], _r(q['h']), q['nos'], int(q.get('sd') or 0)])   # 5. = nosaukums, 6. = pagrieztā statņa puse
    rafters, rafs = res['jumts']['rafs3d']
    DJ = res['DJ']
    warn = [f'{P.id}: {w}' for P in res['paneli'] for w in P.warn]
    return {'id': res.get('id'), 'D': res['D'], 'DJ': DJ, 'B': B, 'paneli': panels, 'det': mem, 'spares': rafters, 'rafs': rafs, 'B2': B, 'warn': warn}

if __name__ == '__main__':
    if len(sys.argv) < 2:
        print('lietošana: python karkass.py <model.json>')
        sys.exit(2)
    mdl = json.load(open(sys.argv[1], encoding='utf-8'))
    res = generate(mdl)
    print(f"Karkass {res['id']}: C24 45x{res['D']:.0f}, atkāpe {res['off']:.0f} mm, spāres 45x{res['DJ']:.0f}")
    for P in res['paneli']:
        g, nn = P.area()
        print(f"  {P.id:4} {P.kind:10} L={P.L:7.0f}  detaļas={len(P.m):3}  {g:5.1f} m² (neto {nn:5.1f})  {'; '.join(P.warn)}")
    print(f"  jumts: {roof_area(res['jumts']):.1f} m², spāres {len(res['jumts']['spares'])} gab.")
