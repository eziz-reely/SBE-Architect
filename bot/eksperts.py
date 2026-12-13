"""Eksperta analīze: plānojuma vērtējums pēc arhitektūras prakses un ergonomikas normām trīs režīmos.

Režīmi (REZIMI):
  taupiba   maksimālā taupība: moduļu mājas, katrs m² skaitās, minimāli gaiteņi, normu apakšējā robeža
  standarts MM Homes ikdienas līmenis (noklusējums)
  komforts  ergonomika un plašums: lielākas telpas, gaiša dzīvojamā, dienas/nakts zonas, uzglabāšana

Ievade ir model.json (tas pats, ko lieto redaktors un build_model.py). Neko nemaina, tikai mēra.
Rezultāts: punkti 0–100, punkti pa kategorijām un atradumi ar skaidrojumu un avotu.

    python eksperts.py <model.json> [--rezims taupiba|standarts|komforts] [--json]
    python eksperts.py --visi                       # visi MĀJAS/*/*/model.json, visos režīmos

Avoti (tie paši apzīmējumi kā zinasanas_mebeles_logi.md):
  [MM]       MM Homes noteikumi
  [Neufert]  E. Neufert "Architects' Data" (ergonomikas un mēbeļu atstarpes)
  [LBN]      Latvijas būvnormatīvu prakse (dzīvojamo telpu dabiskā gaisma ~1:8); pirms būvprojekta jāpārbauda
             pret spēkā esošo LBN 200-21 un saistītajiem noteikumiem
  [prakse]   vispārēja projektēšanas prakse
Jaunu normu pievieno REZIMI tabulā (viena rinda visiem trim režīmiem) un ieraksta zināšanu failā.
"""
import glob, json, math, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
MAJAS = os.path.join(os.path.dirname(HERE), 'MĀJAS')

# ---------------- normas pa režīmiem ----------------
# Katra norma: (taupiba, standarts, komforts). Platības m², garumi mm.
_N = {
    'bed_main_m2':    (8.0, 9.5, 12.0),     # galvenā guļamistaba (divvietīga gulta + skapis) [Neufert, MyCabin]
    'bed_other_m2':   (6.5, 7.5, 9.5),      # otra/trešā guļamistaba [Neufert]
    'bed_side':       (2400, 2600, 2900),   # guļamistabas īsā mala (gulta 2000 + eja) [Neufert]
    'liv_m2_base':    (12.0, 16.0, 22.0),   # dzīvojamā ar virtuvi 1 guļamistabai [MyCabin, prakse]
    'liv_m2_per_bed': (2.5, 4.0, 6.0),      # + par katru nākamo guļamistabu
    'liv_side':       (2700, 3000, 3600),   # dzīvojamās īsā mala (dīvāns + eja + TV) [Neufert]
    'bath_m2':        (2.4, 3.2, 4.5),      # vannasistaba ar dušu, podu un izlietni [MyCabin, Neufert]
    'bath_side':      (1200, 1500, 1800),
    'hall_m2':        (1.6, 2.5, 4.5),      # priekšnams [MyCabin]
    'corridor':       (900, 1000, 1200),    # gaiteņa brīvais platums [Neufert: 900 viens cilvēks, 1200 ratiņkrēsls]
    'circ_max':       (0.10, 0.14, 0.18),   # gaiteņu + priekšnama daļa no telpu platības (vairāk = sods)
    'daylight':       (1 / 10, 1 / 8, 1 / 6),  # loga laukums / grīdas laukums dzīvojamām telpām [LBN prakse ~1:8]
    'bed_access':     (1, 1, 2),            # cik gultas garajām malām jābūt pieejamām (>= 600 mm) [Neufert]
    'bed_clear':      (550, 600, 700),      # brīvā josla gar gultu
    'kitchen_len':    (1800, 2400, 3000),   # virtuves darba rinda kopā [Neufert: min 2400 ģimenei]
    'storage_pp':     (500, 700, 1000),     # drēbju skapja garums uz cilvēku, mm [prakse]
    'entry_w':        (900, 900, 1000),     # ārdurvju aila [MM 1000]
    'door_w':         (700, 800, 900),      # iekšdurvis
    'wet_dist':       (6000, 5000, 7000),   # max attālums starp mitro telpu centriem (stāvvadi) [prakse]
}
REZIMI = {
    'taupiba': {'n': 'Maksimālā taupība', 'i': 0,
                'apraksts': 'Moduļu mājām: katrs m² strādā, minimāli gaiteņi, telpas normu apakšējā robežā, mitrās telpas vienā blokā.',
                'svari': {'izmeri': 1.0, 'gaisma': 0.7, 'zonejums': 0.7, 'mitras': 1.3, 'ergonomika': 0.8, 'uzglabasana': 0.6, 'efektivitate': 2.0}},
    'standarts': {'n': 'Standarts', 'i': 1,
                  'apraksts': 'MM Homes ikdienas līmenis: līdzsvars starp platību, gaismu un ērtībām.',
                  'svari': {'izmeri': 1.0, 'gaisma': 1.0, 'zonejums': 1.0, 'mitras': 1.0, 'ergonomika': 1.0, 'uzglabasana': 0.8, 'efektivitate': 1.0}},
    'komforts': {'n': 'Komforts un ergonomika', 'i': 2,
                 'apraksts': 'Plašas, gaišas telpas, atdalītas dienas un nakts zonas, gulta pieejama no abām pusēm, daudz uzglabāšanas.',
                 'svari': {'izmeri': 1.4, 'gaisma': 1.4, 'zonejums': 1.3, 'mitras': 0.7, 'ergonomika': 1.4, 'uzglabasana': 1.1, 'efektivitate': 0.4}},
}
for _k, _v in REZIMI.items():
    _v['normas'] = {n: vals[_v['i']] for n, vals in _N.items()}
KAT = {'izmeri': 'Telpu izmēri', 'gaisma': 'Dienasgaisma un orientācija', 'zonejums': 'Zonējums un plūsma',
       'mitras': 'Mitrās telpas un tīkli', 'ergonomika': 'Mēbeles un ergonomika', 'uzglabasana': 'Uzglabāšana',
       'efektivitate': 'Platības efektivitāte'}
SODS = {'problema': 18, 'ieteikums': 6, 'labi': 0}
SN = {'north': 'ziemeļu', 'south': 'dienvidu', 'east': 'austrumu', 'west': 'rietumu'}


def rezims_of(x):
    x = (x or 'standarts').lower().replace('ā', 'a').replace('ī', 'i')
    return x if x in REZIMI else 'standarts'


# ---------------- ģeometrija ----------------
def _box(q):
    return [q[0], q[1], q[0] + q[2], q[1] + q[3]]


def _pt_gap(p, b):
    dx = max(b[0] - p[0], 0, p[0] - b[2])
    dy = max(b[1] - p[1], 0, p[1] - b[3])
    return math.hypot(dx, dy)


def _gap(a, b):
    dx = max(a[0] - b[2], b[0] - a[2], 0)
    dy = max(a[1] - b[3], b[1] - a[3], 0)
    return math.hypot(dx, dy)


def _overlap(a, b):
    return min(a[2], b[2]) - max(a[0], b[0]) > 1 and min(a[3], b[3]) - max(a[1], b[1]) > 1


def kind_of(name):
    n = (name or '').lower()
    for keys, k in ((('vannas', 'wc', 'sanit', 'duš'), 'bath'), (('pirts', 'saun'), 'sauna'), (('dzīvojam', 'virtuv', 'ēdam'), 'liv'),
                    (('guļam', 'bērnu', 'darbistab'), 'bed'), (('priekšnam', 'priekštelp', 'vestib', 'ieejas', 'halle', 'vējtver'), 'hall'),
                    (('gaiten', 'koridor'), 'corridor'), (('tehnisk', 'katlu', 'palīg', 'veļas'), 'tech'),
                    (('garderob', 'pieliekam', 'noliktav'), 'store'), (('kāpn',), 'stair'), (('teras',), 'terrace')):
        if any(s in n for s in keys):
            return k
    return 'other'


WET = ('bath', 'sauna', 'tech')
HABIT = ('liv', 'bed')


class Rm:
    def __init__(self, i, r):
        self.i, self.n, self.kind = i, r.get('n') or 'Telpa', kind_of(r.get('n'))
        self.boxes = [_box(q) for q in r.get('r') or [] if len(q) >= 4 and q[2] > 0 and q[3] > 0]
        self.area = sum((b[2] - b[0]) * (b[3] - b[1]) for b in self.boxes) / 1e6
        if self.boxes:
            self.bb = [min(b[0] for b in self.boxes), min(b[1] for b in self.boxes), max(b[2] for b in self.boxes), max(b[3] for b in self.boxes)]
        else:
            self.bb = [0, 0, 0, 0]
        big = max(self.boxes, key=lambda b: (b[2] - b[0]) * (b[3] - b[1])) if self.boxes else [0, 0, 0, 0]
        self.short = min(big[2] - big[0], big[3] - big[1])   # lielākā taisnstūra īsā mala
        self.cx, self.cy = (self.bb[0] + self.bb[2]) / 2, (self.bb[1] + self.bb[3]) / 2
        self.wins, self.doors = [], []

    def dist(self, p):
        return min((_pt_gap(p, b) for b in self.boxes), default=9e9)

    def contains(self, p, tol=1):
        return any(b[0] - tol <= p[0] <= b[2] + tol and b[1] - tol <= p[1] <= b[3] + tol for b in self.boxes)


def shared_len(a, b, maxgap=320):
    """Kopējās sienas garums starp divām telpām (sprauga = starpsiena līdz maxgap)."""
    s = 0
    for p in a.boxes:
        for q in b.boxes:
            ox = min(p[2], q[2]) - max(p[0], q[0])
            oy = min(p[3], q[3]) - max(p[1], q[1])
            gx = max(p[0] - q[2], q[0] - p[2])
            gy = max(p[1] - q[3], q[1] - p[3])
            if 0 <= gy <= maxgap and ox > 0:
                s += ox
            elif 0 <= gx <= maxgap and oy > 0:
                s += oy
    return s


def fbox(f):
    """Mēbeles taisnstūris; tas pats kā rules_check.fbox + redaktora virtuves un skapji."""
    n, a = f[0], f[1:]
    try:
        if n == '_rot' and len(a) >= 4 and isinstance(a[3], list):
            return fbox(a[3])
        if n == 'wardrobe':
            return [a[0], a[1], a[0] + a[2], a[1] + a[3]]
        if n in ('kitchen', 'desk', 'galds', 'tv', 'armchair'):
            return [a[0], a[1], a[0] + a[2], a[1] + a[3]]
        if n == 'kitchenL':
            return [a[0], a[1], a[0] + a[2], a[1] + max(a[3], a[4])]
        import rules_check
        return rules_check.fbox(f)
    except (IndexError, TypeError):
        return None


def _rooms_of_door(rooms, d):
    th = d.get('th') or 195
    w = d.get('w') or 800
    if d.get('o') == 'h':
        c = d['x'] + w / 2
        pts = [(c, d['y'] - 150), (c, d['y'] + th + 150)]
    else:
        c = d['y'] + w / 2
        pts = [(d['x'] - 150, c), (d['x'] + th + 150, c)]
    out = []
    for p in pts:
        r = next((r for r in rooms if r.contains(p, 60)), None)
        out.append(r)
    return out


def _room_of_win(rooms, w):
    ln = w.get('len') or 1000
    if w.get('o') == 'v':
        p = (w['x'], w['y'] + ln / 2)
    else:
        p = (w['x'] + ln / 2, w['y'])
    best = min(rooms, key=lambda r: r.dist(p), default=None)
    return best if best is not None and best.dist(p) <= 600 else None


def _side(model, s):
    """Plāna puse -> pasaules puse pēc projekts.orientacija (grādi, pulksteņrādītāja virzienā; 0 = plāna augša ir ziemeļi)."""
    rot = ((model.get('projekts') or {}).get('orientacija') or 0)
    try:
        k = int(round(float(rot) / 90.0)) % 4
    except (TypeError, ValueError):
        k = 0
    order = ['north', 'east', 'south', 'west']
    return order[(order.index(s) + k) % 4] if s in order else s


# ---------------- analīze ----------------
class _Out:
    def __init__(self):
        self.items = []

    def add(self, lim, kat, teksts, avots='[prakse]', telpa=None, rooms=None):
        it = {'lim': lim, 'kat': kat, 'teksts': teksts, 'avots': avots}
        if telpa is not None:
            it['telpa'] = telpa.n
            it['ri'] = telpa.i
        self.items.append(it)


def analize(model, rezims='standarts'):
    rz = rezims_of(rezims)
    N = REZIMI[rz]['normas']
    O = _Out()
    rooms = [Rm(i, r) for i, r in enumerate(model.get('rooms') or [])]
    rooms = [r for r in rooms if r.boxes and r.kind != 'terrace']
    furn = [(f, fbox(f)) for f in (model.get('furniture') or []) if isinstance(f, list) and f and f[0] not in ('Ln',)]
    furn = [(f, b) for f, b in furn if b]
    doors = model.get('doors') or []
    wins = [w for w in (model.get('windows') or []) if isinstance(w, dict) and 'x' in w and 'y' in w]
    for w in wins:
        r = _room_of_win(rooms, w)
        if r:
            r.wins.append(w)
    links = []
    for d in doors:
        a, b = _rooms_of_door(rooms, d)
        for r in (a, b):
            if r:
                r.doors.append(d)
        links.append((a, b, d))
    beds = [r for r in rooms if r.kind == 'bed']
    beds.sort(key=lambda r: -r.area)
    livs = [r for r in rooms if r.kind == 'liv']
    baths = [r for r in rooms if r.kind == 'bath']
    circ = [r for r in rooms if r.kind in ('hall', 'corridor')]
    tot = sum(r.area for r in rooms) or 1
    entry = next((d for d in doors if d.get('entry')), None)
    entry_room = next((r for r in _rooms_of_door(rooms, entry) if r), None) if entry else None
    nbed = len(beds)
    persons = (2 if beds else 1) + max(0, nbed - 1)

    # --- 1. telpu izmēri ---
    for k, r in enumerate(beds):
        need = N['bed_main_m2'] if k == 0 else N['bed_other_m2']
        if r.area < need * 0.9:
            O.add('problema', 'izmeri', f'{r.n}: {r.area:.1f} m² — par mazu ({need:g} m² režīmā „{REZIMI[rz]["n"]}”).', '[Neufert]', r)
        elif r.area < need:
            O.add('ieteikums', 'izmeri', f'{r.n}: {r.area:.1f} m², ieteicams ≥ {need:g} m².', '[Neufert]', r)
        if r.short < N['bed_side'] - 50:
            O.add('ieteikums' if r.short >= 2300 else 'problema', 'izmeri', f'{r.n}: šaura ({r.short / 1000:.2f} m); gulta + eja prasa ≥ {N["bed_side"] / 1000:.1f} m.', '[Neufert]', r)
    if livs:
        lv = max(livs, key=lambda r: r.area)
        need = N['liv_m2_base'] + N['liv_m2_per_bed'] * max(0, nbed - 1)
        la = sum(r.area for r in livs)
        if la < need * 0.85:
            O.add('problema', 'izmeri', f'Dzīvojamā {la:.1f} m² — par mazu {nbed or 1} guļamistabu mājai (≥ {need:.0f} m²).', '[prakse]', lv)
        elif la < need:
            O.add('ieteikums', 'izmeri', f'Dzīvojamā {la:.1f} m², ieteicams ≥ {need:.0f} m².', '[prakse]', lv)
        else:
            O.add('labi', 'izmeri', f'Dzīvojamā {la:.1f} m² atbilst {nbed or 1} guļamistabu mājai.', '[prakse]', lv)
        if lv.short < N['liv_side'] - 50:
            O.add('ieteikums', 'izmeri', f'Dzīvojamā šaura ({lv.short / 1000:.2f} m); dīvāns + eja + TV prasa ≥ {N["liv_side"] / 1000:.1f} m.', '[Neufert]', lv)
        lng = max(lv.bb[2] - lv.bb[0], lv.bb[3] - lv.bb[1])
        if lv.short and lng / lv.short > 2.6 and len(lv.boxes) == 1:
            O.add('ieteikums', 'izmeri', f'Dzīvojamā izstiepta ({lng / lv.short:.1f}:1); labākas proporcijas līdz 2:1.', '[prakse]', lv)
    elif rooms:
        O.add('problema', 'izmeri', 'Nav dzīvojamās istabas.', '[MM]')
    for r in baths:
        if r.area < N['bath_m2'] and not r.n.upper().startswith('WC'):
            O.add('ieteikums', 'izmeri', f'{r.n}: {r.area:.1f} m², dušai + podam + izlietnei ieteicams ≥ {N["bath_m2"]:g} m².', '[Neufert]', r)
        if r.short < N['bath_side'] - 50:
            O.add('ieteikums', 'izmeri', f'{r.n}: šaura ({r.short / 1000:.2f} m), ieteicams ≥ {N["bath_side"] / 1000:.1f} m.', '[Neufert]', r)
    for r in circ:
        if r.kind == 'corridor' and r.short < N['corridor'] - 30:
            O.add('problema' if r.short < 850 else 'ieteikums', 'izmeri', f'{r.n}: {r.short:.0f} mm plats (≥ {N["corridor"]} mm).', '[Neufert]', r)
        if r.kind == 'hall' and r.area < N['hall_m2'] * 0.9 and r is entry_room:
            O.add('ieteikums', 'izmeri', f'{r.n}: {r.area:.1f} m², ieteicams ≥ {N["hall_m2"]:g} m² (apģērbs, apavi, durvju vērtne).', '[MyCabin]', r)

    # --- 2. dienasgaisma un orientācija ---
    for r in rooms:
        if r.kind not in HABIT:
            continue
        ga = sum((w.get('len') or 0) * max(0, (w.get('head') or 0) - (w.get('sill') or 0)) for w in r.wins) / 1e6
        if not r.wins:
            O.add('problema', 'gaisma', f'{r.n}: nav loga — dzīvojamai telpai obligāta dabiskā gaisma.', '[LBN]', r)
            continue
        ratio = ga / r.area if r.area else 0
        need = N['daylight']
        if ratio < min(need, 1 / 8) * 0.9:
            O.add('problema', 'gaisma', f'{r.n}: logi {ga:.2f} m² = 1:{1 / ratio:.0f} no grīdas (vajag ≥ 1:{1 / need:.0f}).', '[LBN]', r)
        elif ratio < need:
            O.add('ieteikums', 'gaisma', f'{r.n}: logi 1:{1 / ratio:.1f} no grīdas, ieteicams ≥ 1:{1 / need:.0f}.', '[LBN]', r)
        else:
            O.add('labi', 'gaisma', f'{r.n}: logi 1:{1 / ratio:.1f} no grīdas.', '[LBN]', r)
        sides = {_side(model, w.get('side')) for w in r.wins}
        if r.kind == 'liv':
            if sides & {'south', 'west'}:
                O.add('labi', 'gaisma', f'Dzīvojamā ar {", ".join(SN.get(s, s) for s in sorted(sides & {"south", "west"}))} logiem — saule dienā un vakarā.', '[prakse]', r)
            elif sides <= {'north'}:
                O.add('ieteikums', 'gaisma', 'Dzīvojamai tikai ziemeļu logi; pagriez māju vai pievieno logu dienvidos/rietumos.', '[prakse]', r)
            if len(sides) >= 2:
                O.add('labi', 'gaisma', 'Dzīvojamā ar logiem uz divām pusēm (šķērsvēdināšana, vienmērīga gaisma).', '[prakse]', r)
            elif rz == 'komforts':
                O.add('ieteikums', 'gaisma', 'Komfortam dzīvojamā ar logiem uz divām fasādēm.', '[prakse]', r)
        if r.kind == 'bed' and sides == {'south'} and rz == 'komforts':
            O.add('ieteikums', 'gaisma', f'{r.n}: tikai dienvidu logi — vasarā pārkarst; labāk austrumi vai ziemeļi, vai ārējās žalūzijas.', '[prakse]', r)
        if r.kind == 'bed' and sides & {'east'}:
            O.add('labi', 'gaisma', f'{r.n}: rīta saule no austrumiem.', '[prakse]', r)

    # --- 3. zonējums un plūsma ---
    adj = {r.i: set() for r in rooms}
    for a, b, d in links:
        if a and b and a is not b:
            adj[a.i].add(b.i)
            adj[b.i].add(a.i)
    for o in (model.get('openings') or []):   # ailas bez durvīm
        if isinstance(o, dict) and 'x' in o:
            a, b = _rooms_of_door(rooms, o)
            if a and b and a is not b:
                adj[a.i].add(b.i)
                adj[b.i].add(a.i)
    for c in (model.get('wallCuts') or []):   # izgriezti starpsienu posmi (redaktors): [o, ass, no, līdz]
        try:
            o, ax, lo, hi = c[0], float(c[1]), float(c[2]), float(c[3])
        except (TypeError, ValueError, IndexError):
            continue
        if hi - lo < 500:
            continue
        mid = (lo + hi) / 2
        pts = [(mid, ax - 250), (mid, ax + 250)] if o == 'h' else [(ax - 250, mid), (ax + 250, mid)]
        a, b = (next((r for r in rooms if r.contains(p, 60)), None) for p in pts)
        if a and b and a is not b:
            adj[a.i].add(b.i)
            adj[b.i].add(a.i)
    for a in rooms:   # atvērta pāreja (telpas saskaras bez sienas)
        for b in rooms:
            if a.i < b.i and any(_gap(p, q) < 30 and (min(p[2], q[2]) - max(p[0], q[0]) > 700 or min(p[3], q[3]) - max(p[1], q[1]) > 700) for p in a.boxes for q in b.boxes):
                adj[a.i].add(b.i)
                adj[b.i].add(a.i)
    byi = {r.i: r for r in rooms}
    if entry_room:
        seen, st = {entry_room.i}, [entry_room.i]
        while st:
            for j in adj[st.pop()]:
                if j not in seen:
                    seen.add(j)
                    st.append(j)
        lost = [byi[i] for i in byi if i not in seen and byi[i].kind not in ('stair', 'other', 'store', 'tech')]
        for r in lost:
            O.add('problema', 'zonejums', f'{r.n}: nav sasniedzama no ieejas (trūkst durvju).', '[MM]', r)
        if entry_room.kind == 'liv':
            O.add({'taupiba': 'labi', 'standarts': 'ieteikums', 'komforts': 'problema'}[rz] if nbed >= 2 else ('labi' if rz != 'komforts' else 'ieteikums'), 'zonejums',
                  'Ieeja tieši dzīvojamā' + (' — taupa platību.' if rz == 'taupiba' else '; ieteicams priekšnams vai vējtveris (siltums, apģērbs).'), '[MyCabin]', entry_room)
        elif entry_room.kind == 'hall':
            O.add('labi', 'zonejums', 'Ieeja caur priekšnamu.', '[MyCabin]', entry_room)
    elif rooms:
        O.add('problema', 'zonejums', 'Nav ārdurvju.', '[MM]')
    # caurstaigājama guļamistaba: guļamistaba ir vienīgais ceļš uz citu telpu
    for r in beds:
        nb = [byi[j] for j in adj[r.i]]
        if len(nb) >= 2 and entry_room:
            seen, st = {entry_room.i, r.i}, [entry_room.i]
            while st:
                for j in adj[st.pop()]:
                    if j not in seen:
                        seen.add(j)
                        st.append(j)
            cut = [x for x in nb if x.i not in seen and x.kind not in ('store', 'bath')]
            if cut:
                O.add('problema', 'zonejums', f'{r.n} ir caurstaigājama (uz {cut[0].n} var tikt tikai caur to).', '[Neufert]', r)
    day_night = 0
    for a, b, d in links:
        if not a or not b:
            continue
        ks = {a.kind, b.kind}
        if ks == {'liv', 'bed'}:
            day_night += 1
        if ks == {'liv', 'bath'}:
            bb = a if a.kind == 'bath' else b
            O.add({'taupiba': 'ieteikums', 'standarts': 'ieteikums', 'komforts': 'problema'}[rz], 'zonejums',
                  f'{bb.n}: durvis tieši uz dzīvojamo/virtuvi; labāk caur priekšnamu vai gaiteni (privātums, smaržas).', '[prakse]', bb)
    if day_night:
        O.add({'taupiba': 'labi', 'standarts': 'ieteikums', 'komforts': 'problema'}[rz] if rz != 'taupiba' else 'labi', 'zonejums',
              f'{day_night} guļamistab{"a" if day_night == 1 else "as"} atveras tieši dzīvojamā' + (' (taupa gaiteni).' if rz == 'taupiba' else '; nakts zonai labāk atsevišķs gaitenis.'), '[MyCabin]')
    elif beds and livs:
        O.add('labi', 'zonejums', 'Dienas un nakts zonas atdalītas.', '[MyCabin]')
    if livs and beds and entry_room:
        far = sum(1 for r in beds if math.hypot(r.cx - entry['x'], r.cy - entry['y']) > math.hypot(livs[0].cx - entry['x'], livs[0].cy - entry['y']))
        if far == len(beds) and rz != 'taupiba':
            O.add('labi', 'zonejums', 'Guļamistabas tālāk no ieejas nekā dzīvojamā (klusā zona).', '[MyCabin]')

    # --- 4. mitrās telpas un tīkli ---
    wets = [r for r in rooms if r.kind in WET]
    kitchen = [(f, b) for f, b in furn if f[0] in ('kitchen', 'kitchenL') or (f[0] == 'R' and 590 <= min(b[2] - b[0], b[3] - b[1]) <= 650 and max(b[2] - b[0], b[3] - b[1]) >= 1200)]
    kroom = None
    if kitchen:
        kb = max(kitchen, key=lambda q: (q[1][2] - q[1][0]) * (q[1][3] - q[1][1]))[1]
        kroom = next((r for r in rooms if r.contains(((kb[0] + kb[2]) / 2, (kb[1] + kb[3]) / 2))), None)
        klen = sum(max(b[2] - b[0], b[3] - b[1]) for f, b in kitchen if not any(b is not b2 and b[0] >= b2[0] - 1 and b[2] <= b2[2] + 1 and b[1] >= b2[1] - 1 and b[3] <= b2[3] + 1 for f2, b2 in kitchen))
        if klen < N['kitchen_len'] - 50:
            O.add('ieteikums', 'ergonomika', f'Virtuves darba rinda {klen / 1000:.1f} m, ieteicams ≥ {N["kitchen_len"] / 1000:.1f} m (ledusskapis, izlietne, plīts, darba virsmas).', '[Neufert]', kroom)
        else:
            O.add('labi', 'ergonomika', f'Virtuves darba rinda {klen / 1000:.1f} m.', '[Neufert]', kroom)
        if wets:
            dk = min(_gap(kb, b) for r in wets for b in r.boxes)
            if dk <= 350:
                O.add('labi', 'mitras', 'Virtuve uz kopējās sienas ar mitro telpu (īsi ūdens un kanalizācijas vadi).', '[MyCabin]', kroom)
            elif dk > 3000:
                O.add('ieteikums', 'mitras', f'Virtuve {dk / 1000:.1f} m no tuvākās mitrās telpas; garāki kanalizācijas vadi.', '[prakse]', kroom)
    elif livs:
        O.add('ieteikums', 'ergonomika', 'Virtuves rinda nav ielikta.', '[MM]', livs[0])
    if len(wets) >= 2:
        far = max(math.hypot(a.cx - b.cx, a.cy - b.cy) for a in wets for b in wets)
        touch = all(any(shared_len(a, b) > 300 for b in wets if b is not a) for a in wets)
        if touch:
            O.add('labi', 'mitras', 'Mitrās telpas sagrupētas vienā blokā (viens stāvvads).', '[MyCabin]')
        elif far > N['wet_dist']:
            O.add('ieteikums', 'mitras', f'Mitrās telpas izkaisītas ({far / 1000:.1f} m starp tām); dārgāki tīkli.', '[prakse]')
    for r in baths:
        if not r.wins:
            O.add('ieteikums' if rz == 'komforts' else 'labi', 'mitras', f'{r.n}: bez loga — vajag mehānisko nosūci.' if rz == 'komforts' else f'{r.n}: bez loga (mehāniskā nosūce).', '[prakse]', r)
    if baths and beds and nbed >= 3 and len(baths) < 2:
        O.add('ieteikums' if rz != 'taupiba' else 'labi', 'mitras', f'{nbed} guļamistabām viens sanmezgls; ieteicams atsevišķs WC.', '[prakse]')

    # --- 5. mēbeles un ergonomika ---
    for f, b in furn:
        if f[0] != 'bed':
            continue
        r = next((x for x in rooms if x.contains(((b[0] + b[2]) / 2, (b[1] + b[3]) / 2))), None)
        if not r:
            continue
        rb = next((q for q in r.boxes if q[0] - 30 <= b[0] and b[2] <= q[2] + 30 and q[1] - 30 <= b[1] and b[3] <= q[3] + 30), r.bb)
        others = [ob for of, ob in furn if ob is not b and of[0] not in ('nightstand', 'bed', 'chair', 'stool') and not (of[0] == 'Ci' and (ob[2] - ob[0]) < 600) and _overlap(ob, rb)]
        orient = 'w' if (b[2] - b[0]) >= (b[3] - b[1]) else 'n'   # garā ass pēc ģeometrijas

        if orient in ('w', 'e'):   # garā ass pa x: brīvās joslas virs un zem gultas
            s1 = min([b[1] - rb[1]] + [b[1] - ob[3] for ob in others if ob[3] <= b[1] + 1 and min(ob[2], b[2]) - max(ob[0], b[0]) > 50])
            s2 = min([rb[3] - b[3]] + [ob[1] - b[3] for ob in others if ob[1] >= b[3] - 1 and min(ob[2], b[2]) - max(ob[0], b[0]) > 50])
        else:
            s1 = min([b[0] - rb[0]] + [b[0] - ob[2] for ob in others if ob[2] <= b[0] + 1 and min(ob[3], b[3]) - max(ob[1], b[1]) > 50])
            s2 = min([rb[2] - b[2]] + [ob[0] - b[2] for ob in others if ob[0] >= b[2] - 1 and min(ob[3], b[3]) - max(ob[1], b[1]) > 50])
        s1, s2 = max(0, s1), max(0, s2)
        dbl = min(b[2] - b[0], b[3] - b[1]) >= 1300
        ok = sum(1 for s in (s1, s2) if s >= N['bed_clear'])
        need = N['bed_access'] if dbl else 1
        if ok < need:
            O.add('problema' if max(s1, s2) < 500 else 'ieteikums', 'ergonomika',
                  f'{r.n}: gulta pieejama no {ok} pusēm (brīvs {max(s1, s2):.0f}/{min(s1, s2):.0f} mm; vajag ≥ {N["bed_clear"]} mm {"abās pusēs" if need == 2 else "vienā pusē"}).', '[Neufert]', r)
        elif dbl and ok == 2:
            O.add('labi', 'ergonomika', f'{r.n}: divvietīgā gulta pieejama no abām pusēm.', '[Neufert]', r)
    if livs and not any(f[0] in ('sofa', 'sofaL') for f, b in furn):
        O.add('ieteikums', 'ergonomika', 'Dzīvojamā bez dīvāna — pārbaudi, vai atpūtas zona ietilpst.', '[MM]', livs[0])
    if livs and not any(f[0] in ('Ci', 'galds') for f, b in furn):
        O.add('ieteikums', 'ergonomika', 'Nav ēdamgalda vietas.', '[MM]', livs[0])
    if entry and (entry.get('w') or 0) < N['entry_w']:
        O.add('ieteikums', 'ergonomika', f'Ārdurvis {entry.get("w")} mm, ieteicams ≥ {N["entry_w"]} mm.', '[MM]', entry_room)
    small = [d for d in doors if not d.get('entry') and (d.get('w') or 800) < N['door_w']]
    if small:
        O.add('ieteikums', 'ergonomika', f'{len(small)} iekšdurvis šaurākas par {N["door_w"]} mm.', '[Neufert]')

    # --- 6. uzglabāšana ---
    wl = sum(max(b[2] - b[0], b[3] - b[1]) for f, b in furn if f[0] == 'wardrobe')
    store_m2 = sum(r.area for r in rooms if r.kind in ('store', 'tech'))
    need = N['storage_pp'] * persons
    eff = wl + store_m2 * 1000
    if eff < need * 0.6:
        O.add('problema' if rz == 'komforts' else 'ieteikums', 'uzglabasana', f'Skapji {wl / 1000:.1f} m (+ palīgtelpas {store_m2:.1f} m²) {persons} cilvēkiem; vajag ~{need / 1000:.1f} m.', '[prakse]')
    elif eff < need:
        O.add('ieteikums', 'uzglabasana', f'Skapji {wl / 1000:.1f} m {persons} cilvēkiem; ieteicams ~{need / 1000:.1f} m.', '[prakse]')
    else:
        O.add('labi', 'uzglabasana', f'Uzglabāšana {wl / 1000:.1f} m skapju' + (f' + {store_m2:.1f} m² palīgtelpas' if store_m2 else '') + '.', '[prakse]')
    if entry_room and entry_room.kind == 'hall' and not any(f[0] == 'wardrobe' and entry_room.contains(((b[0] + b[2]) / 2, (b[1] + b[3]) / 2)) for f, b in furn):
        O.add('ieteikums', 'uzglabasana', f'{entry_room.n}: nav skapja virsdrēbēm.', '[MyCabin]', entry_room)

    # --- 7. platības efektivitāte ---
    ca = sum(r.area for r in circ)
    share = ca / tot
    if share > N['circ_max'] + 0.04:
        O.add('problema' if rz == 'taupiba' else 'ieteikums', 'efektivitate', f'Gaiteņi un priekšnams {ca:.1f} m² ({share:.0%}); režīmā max {N["circ_max"]:.0%}.', '[MyCabin]')
    elif share > N['circ_max']:
        O.add('ieteikums', 'efektivitate', f'Gaiteņi {share:.0%} no platības (max {N["circ_max"]:.0%}).', '[MyCabin]')
    else:
        O.add('labi', 'efektivitate', f'Gaiteņi {ca:.1f} m² ({share:.0%}).', '[MyCabin]')
    W, D = float(model.get('W') or 0), float(model.get('D') or 0)
    gross = W * D / 1e6
    P = model.get('poly')
    if isinstance(P, list) and len(P) >= 3:
        try:
            gross = abs(sum(P[i][0] * P[i - 1][1] - P[i - 1][0] * P[i][1] for i in range(len(P)))) / 2e6
        except (TypeError, IndexError):
            pass
    net = tot / gross if gross else 0
    if gross:
        lim = {'taupiba': 0.80, 'standarts': 0.76, 'komforts': 0.72}[rz]
        if net >= lim:
            O.add('labi', 'efektivitate', f'Lietderīgā platība {net:.0%} no apbūves ({tot:.1f} / {gross:.1f} m²).', '[prakse]')
        else:
            O.add('ieteikums', 'efektivitate', f'Lietderīgā platība {net:.0%} no apbūves (mērķis ≥ {lim:.0%}); biezas sienas vai neizmantotas zonas.', '[prakse]')

    # --- punkti ---
    sv = REZIMI[rz]['svari']
    kats = []
    for k, nm in KAT.items():
        its = [x for x in O.items if x['kat'] == k]
        p = 100 - sum(SODS[x['lim']] for x in its)
        p = max(0, min(100, p))
        kats.append({'id': k, 'n': nm, 'punkti': p, 'svars': sv[k], 'problemas': sum(1 for x in its if x['lim'] == 'problema'), 'ieteikumi': sum(1 for x in its if x['lim'] == 'ieteikums')})
    tw = sum(k['svars'] for k in kats) or 1
    score = round(sum(k['punkti'] * k['svars'] for k in kats) / tw)
    npr = sum(1 for x in O.items if x['lim'] == 'problema')
    if npr:
        score = max(0, min(score - 4 * npr, 89))   # katra problēma papildus -4; ar problēmām plāns nav "teicams"          # ar problēmām plāns nav "teicams"
    nie = sum(1 for x in O.items if x['lim'] == 'ieteikums')
    vert = 'teicams' if score >= 90 else 'labs' if score >= 80 else 'pieņemams' if score >= 65 else 'vājš'
    order = {'problema': 0, 'ieteikums': 1, 'labi': 2}
    O.items.sort(key=lambda x: order[x['lim']])
    return {
        'rezims': rz, 'rezims_n': REZIMI[rz]['n'], 'punkti': score, 'vertejums': vert,
        'kopsavilkums': f'{score}/100 ({vert}) režīmā „{REZIMI[rz]["n"]}”: {npr} problēmas, {nie} ieteikumi.',
        'kategorijas': kats, 'atradumi': O.items,
        'metrika': {'telpas_m2': round(tot, 1), 'apbuve_m2': round(gross, 1), 'lietderiba': round(net, 3), 'gaiteni_m2': round(ca, 1),
                    'gaiteni_dala': round(share, 3), 'gulamistabas': nbed, 'cilveki': persons, 'skapji_m': round(wl / 1000, 2)},
    }


def visi_rezimi(model):
    return {k: analize(model, k) for k in REZIMI}


def _print(a, path=''):
    print(f"{path}  {a['kopsavilkums']}")
    for k in a['kategorijas']:
        print(f"    {k['n']:<30} {k['punkti']:>3}  (svars {k['svars']:g})")
    mark = {'problema': '✗', 'ieteikums': '!', 'labi': '✓'}
    for x in a['atradumi']:
        print(f"    {mark[x['lim']]} [{KAT[x['kat']]}] {x['teksts']} {x['avots']}")


def main(argv):
    rz = 'standarts'
    if '--rezims' in argv:
        rz = argv[argv.index('--rezims') + 1]
    if '--visi' in argv:
        for f in sorted(glob.glob(os.path.join(MAJAS, '*', '*', 'model.json'))):
            m = json.load(open(f, encoding='utf-8'))
            s = ' | '.join(f"{REZIMI[k]['n'].split()[0]} {analize(m, k)['punkti']}" for k in REZIMI)
            print(f"{os.path.relpath(f, MAJAS):<45} {s}")
        return 0
    paths = [a for a in argv if not a.startswith('--') and a != rz]
    if not paths:
        print(__doc__)
        return 1
    for p in paths:
        m = json.load(open(p, encoding='utf-8'))
        a = analize(m, rz)
        if '--json' in argv:
            print(json.dumps(a, ensure_ascii=False, indent=1))
        else:
            _print(a, p)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
