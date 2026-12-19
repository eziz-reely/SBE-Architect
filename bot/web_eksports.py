"""SBE Architect -> Melnupes Mājas mājaslapas projektu eksports.

Lietošana no komandrindas:
    python bot/web_eksports.py "C:\\...\\MM 35" --majaslapa "C:\\...\\website\\_jauna"
    python bot/web_eksports.py "C:\\...\\MM-30" "C:\\...\\MM 35" "C:\\...\\MM 40" --tikai

Ko dara:
  - nolasa model.json un varianti/V*.json (V1, V2, V3…);
  - nokopē plānojumu attēlus no miniaturas/ (plans.png, V02_plans.png, …) uz projekti/<id>/;
  - nokopē 3D skata attēlus no miniaturas/3d_*.png (vai gatavus renderus no viz/ext-*.jpg|png,
    ja tādi ir) uz projekti/<id>/viz/;
  - atjauno assets/projekti.js, saglabājot ar roku labotos laukus (desc, price, order).
"""
import argparse
import glob
import json
import os
import re
import shutil
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
from apbuve import apb_m2

CFG_PATH = os.path.join(os.path.expanduser('~'), '.sbe-arhivs.json')

# SBE 3D toņu faili (miniaturas/3d_<sbe>.png) -> mājaslapas toņa atslēga (projekti-lapa.js TONES)
TONE_MAP = [
    ('koks', 'natural'),
    ('peleks', 'grey'),
    ('melns', 'black'),
    ('zals', 'green'),
    ('sarkans', 'red'),
    ('balts', 'white'),
]

ROOF_TAGS = {
    'divslipju': ('Divslīpju jumts', 'Gable roof'),
    'vienslipju': ('Vienslīpas jumts', 'Mono-pitch roof'),
    'plakans': ('Plakanais jumts', 'Flat roof'),
    'cetrslipju': ('Četrslīpju jumts', 'Hip roof'),
}

ROOM_EN = {
    'dzīvojamā istaba ar virtuvi': 'Living room with kitchen',
    'dzīvojamā + virtuve': 'Living + kitchen',
    'dzīvojamā istaba': 'Living room',
    'virtuve': 'Kitchen',
    'guļamistaba': 'Bedroom',
    'wc': 'WC',
    'vannas istaba': 'Bathroom',
    'sanmezgls': 'Bathroom',
    'priekšnams': 'Hallway',
    'koridors': 'Corridor',
    'halle': 'Hall',
    'loft': 'Loft',
    'mansards': 'Loft',
    'tehniskā telpa': 'Utility room',
    'noliktava': 'Storage',
    'garderobe': 'Walk-in closet',
    'darba istaba': 'Study',
    'bērnu istaba': "Children's room",
    'pirts': 'Sauna',
    'terase': 'Terrace',
}

JS_HEADER = (
    "/* MM Homes projekti mājaslapai. Ģenerē bot/web_eksports.py (SBE Architect).\n"
    "   Ar roku drīkst labot: name, tag, desc, price, order, hidden; pārējo pārraksta nākamais eksports. */\n"
)


def default_web_dir():
    """Atrod mājaslapas mapi no ~/.sbe-arhivs.json vai zināmā noklusējuma ceļa."""
    try:
        cfg = json.load(open(CFG_PATH, encoding='utf-8'))
        wd = cfg.get('web_dir')
        if wd and os.path.isdir(wd):
            return wd
    except Exception:
        pass
    home = os.path.expanduser('~')
    for cand in (
        os.path.join(home, 'Desktop', 'Projekti', '1_Raivo', '2026 MĀJASLAPA', 'website', '_jauna'),
        os.path.join(home, 'Desktop', 'Projekti', '1_Raivo', '2026 MĀJASLAPA', 'website'),
    ):
        if os.path.isfile(os.path.join(cand, 'projekti.html')):
            return cand
    return ''


def slug_of(raw_id):
    s = str(raw_id or 'projekts').strip()
    s = re.sub(r'\s+', '-', s)
    s = re.sub(r'[^A-Za-z0-9._-]', '-', s)
    s = re.sub(r'-{2,}', '-', s).strip('-')
    return s or 'projekts'


def pretty_name(m, slug):
    nm = (m.get('nosaukums') or (m.get('projekts') or {}).get('modela_nosaukums') or m.get('id') or slug).strip()
    if re.fullmatch(r'MM-\d+', nm, re.I):
        nm = nm.replace('-', ' ', 1)
    return nm


def fmt_lv(val, dec=2):
    return f'{val:.{dec}f}'.replace('.', ',')


def _room_area_m2(rm):
    tot = 0.0
    for rc in rm.get('r') or []:
        if len(rc) >= 4:
            tot += abs(float(rc[2]) * float(rc[3]))
    return tot / 1e6


def _is_void(name):
    lo = str(name or '').strip().lower()
    return lo.startswith('atvērts') or lo.startswith('open to') or lo == 'tukšums'


def _tr_room(rm):
    lv = str(rm.get('n') or '').strip()
    en = str(rm.get('en') or '').strip()
    if not en:
        en = ROOM_EN.get(lv.lower(), lv)
    return lv, en


def extract_rooms(m):
    out = []
    tot = 0.0
    beds = 0
    for src in (m.get('rooms') or [], (m.get('loft') or {}).get('rooms') or []):
        for rm in src:
            lv, en = _tr_room(rm)
            if not lv or _is_void(lv):
                continue
            a = _room_area_m2(rm)
            if a < 0.05:
                continue
            tot += a
            if 'guļamistab' in lv.lower() or 'bedroom' in en.lower():
                beds += 1
            out.append({'lv': lv, 'en': en, 'm2': fmt_lv(a) + ' m²'})
    return out, tot, beds


def roof_meta(m):
    j = m.get('jumts') or {}
    forma = str(j.get('forma') or 'divslipju').lower()
    if forma not in ROOF_TAGS:
        forma = 'divslipju'
    pitch = j.get('pitch')
    if pitch is None:
        pitch = 30.0 if forma == 'divslipju' else 15.0
    pitch = round(float(pitch), 1)
    lv, en = ROOF_TAGS[forma]
    return forma, pitch, {'lv': lv, 'en': en}


def ridge_m(m):
    iv = m.get('ievade') or {}
    h = iv.get('augstums') or iv.get('augstums_0') or m.get('H') or 4000
    return float(h) / 1000.0


def build_figs(m, area_build_m2, area_use_m2, pitch):
    W = int(round(float(m.get('W') or 0)))
    D = int(round(float(m.get('D') or 0)))
    rm = ridge_m(m)
    ceil_m = float(m.get('ceiling') or 2400) / 1000.0
    p_str = f'{pitch:g}°'
    lv = [
        ['Apbūves laukums', fmt_lv(area_build_m2) + ' m²'],
        ['Iekštelpu platība', fmt_lv(area_use_m2) + ' m²'],
        ['Gabarīti', f'{W} × {D}'],
        ['Kores augstums', fmt_lv(rm) + ' m'],
        ['Griestu augstums', fmt_lv(ceil_m) + ' m'],
        ['Jumta slīpums', p_str],
    ]
    en = [
        ['Footprint', f'{area_build_m2:.2f} m²'],
        ['Usable area', f'{area_use_m2:.2f} m²'],
        ['Dimensions', f'{W} × {D}'],
        ['Ridge height', f'{rm:.2f} m'],
        ['Ceiling height', f'{ceil_m:.2f} m'],
        ['Roof pitch', p_str],
    ]
    return {'lv': lv, 'en': en}


def load_projekti_js(web_dir):
    fp = os.path.join(web_dir, 'assets', 'projekti.js')
    if not os.path.isfile(fp):
        return []
    txt = open(fp, encoding='utf-8').read()
    i = txt.find('[')
    j = txt.rfind(']')
    if i < 0 or j < 0:
        return []
    return json.loads(txt[i:j + 1])


def save_projekti_js(web_dir, items):
    fp = os.path.join(web_dir, 'assets', 'projekti.js')
    os.makedirs(os.path.dirname(fp), exist_ok=True)
    body = JS_HEADER + 'window.MM_PROJEKTI = ' + json.dumps(items, ensure_ascii=False, indent=1) + ';\n'
    tmp = fp + '.tmp'
    with open(tmp, 'w', encoding='utf-8', newline='\n') as f:
        f.write(body)
    os.replace(tmp, fp)


def list_published(web_dir):
    """Atgriež publicēto (redzamo) projektu ID kopu mājaslapā."""
    if not web_dir or not os.path.isdir(web_dir):
        return set()
    try:
        return {p['id'] for p in load_projekti_js(web_dir) if not p.get('hidden')}
    except Exception:
        return set()


def _copy_if_exists(src, dst):
    if src and os.path.isfile(src):
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        shutil.copy2(src, dst)
        return True
    return False


def _find_render(pdir, web_tone):
    """Meklē gatavu renderi projekta viz/ mapē (ext-<tone>.jpg|png vai render_<tone>.jpg|png)."""
    vd = os.path.join(pdir, 'viz')
    if not os.path.isdir(vd):
        return None
    for pat in (f'ext-{web_tone}.jpg', f'ext-{web_tone}.png', f'render_{web_tone}.jpg', f'render_{web_tone}.png'):
        fp = os.path.join(vd, pat)
        if os.path.isfile(fp):
            return fp
    return None


def export_project(model_or_dir, web_dir, *, name=None, order=None, hidden=False):
    """Eksportē vienu SBE projektu (visus tā plānojumus un 3D bildes) uz mājaslapas mapi."""
    if os.path.isfile(model_or_dir):
        pdir = os.path.dirname(os.path.abspath(model_or_dir))
        mp = os.path.abspath(model_or_dir)
    else:
        pdir = os.path.abspath(model_or_dir)
        mp = os.path.join(pdir, 'model.json')
    if not os.path.isfile(mp):
        raise FileNotFoundError(f'Nav atrasts model.json: {mp}')
    if not web_dir or not os.path.isdir(web_dir):
        raise FileNotFoundError(f'Nav atrasta mājaslapas mape: {web_dir}')

    m = json.load(open(mp, encoding='utf-8'))
    slug = slug_of(m.get('id') or os.path.basename(pdir))
    out_dir = os.path.join(web_dir, 'projekti', slug)
    viz_out = os.path.join(out_dir, 'viz')
    os.makedirs(out_dir, exist_ok=True)
    min_dir = os.path.join(pdir, 'miniaturas')

    # 1. 3D bildes / renderi (vispirms meklē gatavus renderus viz/ext-<tone>.*, tad miniaturas/3d_<sbe>.png)
    viz = {}
    first_3d_src = None
    for sbe_tone, web_tone in TONE_MAP:
        src = _find_render(pdir, web_tone) or os.path.join(min_dir, f'3d_{sbe_tone}.png')
        if os.path.isfile(src):
            ext = os.path.splitext(src)[1].lower() or '.png'
            dst_name = f'ext-{web_tone}{ext}'
            _copy_if_exists(src, os.path.join(viz_out, dst_name))
            rel = f'projekti/{slug}/viz/{dst_name}'
            viz[web_tone] = {'full': rel, 'sm': rel}
            if not first_3d_src:
                first_3d_src = src

    thumb_src = first_3d_src or (os.path.join(min_dir, 'fasade.png') if os.path.isfile(os.path.join(min_dir, 'fasade.png')) else None)
    thumb_rel = ''
    if thumb_src:
        ext = os.path.splitext(thumb_src)[1].lower() or '.png'
        _copy_if_exists(thumb_src, os.path.join(out_dir, f'V1_3d{ext}'))
        thumb_rel = f'projekti/{slug}/V1_3d{ext}'

    # 2. Plānojuma varianti (V1 = model.json, V2/V3… = varianti/V02.json, V03.json…)
    var_specs = [('V1', 'V1', m, os.path.join(min_dir, 'plans.png'))]
    vdir = os.path.join(pdir, 'varianti')
    if os.path.isdir(vdir):
        vfiles = sorted(glob.glob(os.path.join(vdir, 'V*.json')))
        for idx, vf in enumerate(vfiles, start=2):
            raw_vid = os.path.splitext(os.path.basename(vf))[0]   # piem. V02
            vid = f'V{idx}'
            try:
                vm = json.load(open(vf, encoding='utf-8'))
            except Exception:
                continue
            lbl = vm.get('planLabel') or vid
            pimg = os.path.join(min_dir, f'{raw_vid}_plans.png')
            if not os.path.isfile(pimg):
                pimg = os.path.join(min_dir, f'{vid}_plans.png')
            var_specs.append((vid, lbl, vm, pimg))

    area_build = apb_m2(m)
    roof_key, pitch, tag_obj = roof_meta(m)

    variants = []
    for vid, lbl, vm, pimg in var_specs:
        plan_lv = ''
        plan_en = ''
        if os.path.isfile(pimg):
            _copy_if_exists(pimg, os.path.join(out_dir, f'{vid}_plans_lv.png'))
            _copy_if_exists(pimg, os.path.join(out_dir, f'{vid}_plans_en.png'))
            plan_lv = f'projekti/{slug}/{vid}_plans_lv.png'
            plan_en = f'projekti/{slug}/{vid}_plans_en.png'
        rooms, area_use, beds = extract_rooms(vm)
        glb_fp = os.path.join(out_dir, f'{vid}.glb.js')
        v_obj = {
            'id': vid,
            'label': lbl,
            'thumb': thumb_rel,
            'plan': {'lv': plan_lv, 'en': plan_en},
            'rooms': rooms,
            'area_use': fmt_lv(area_use) + ' m²',
            'bedrooms': beds,
            'figs': build_figs(vm, area_build, area_use, pitch),
        }
        if os.path.isfile(glb_fp) and os.path.getmtime(glb_fp) >= os.path.getmtime(mp):
            v_obj['glb'] = f'projekti/{slug}/{vid}.glb.js'
        variants.append(v_obj)

    # 3. Apvieno ar esošo projekti.js (saglabā ar roku labotos desc, price, order)
    items = load_projekti_js(web_dir)
    prev = next((p for p in items if p.get('id') == slug), None)
    entry = {
        'id': slug,
        'name': name or (prev.get('name') if prev and prev.get('name') else pretty_name(m, slug)),
        'model': pretty_name(m, slug),
        'tag': tag_obj,
        'roof': roof_key,
        'pitch': pitch,
        'W': int(round(float(m.get('W') or 0))),
        'D': int(round(float(m.get('D') or 0))),
        'area_build': fmt_lv(area_build) + ' m²',
        'ridge': fmt_lv(ridge_m(m)) + ' m',
        'desc': (prev.get('desc') if prev and isinstance(prev.get('desc'), dict) else {'lv': '', 'en': ''}),
        'price': prev.get('price') if prev else None,
        'variants': variants,
    }
    if viz:
        entry['viz'] = viz
    if order is not None:
        entry['order'] = int(order)
    elif prev and prev.get('order') is not None:
        entry['order'] = prev['order']
    if hidden:
        entry['hidden'] = True

    if prev is not None:
        items[items.index(prev)] = entry
    else:
        items.append(entry)
    save_projekti_js(web_dir, items)
    return entry


def set_hidden(slug, web_dir, hidden=True):
    """Paslēpj vai parāda projektu mājaslapas projekti.js sarakstā."""
    items = load_projekti_js(web_dir)
    changed = False
    for p in items:
        if p.get('id') == slug:
            if hidden:
                p['hidden'] = True
            else:
                p.pop('hidden', None)
            changed = True
            break
    if changed:
        save_projekti_js(web_dir, items)
    return changed


def main():
    ap = argparse.ArgumentParser(description='Eksportē SBE projektus uz mājaslapu (assets/projekti.js + plāni + 3D bildes).')
    ap.add_argument('projekti', nargs='+', help='Projekta mape vai model.json ceļš')
    ap.add_argument('--majaslapa', default='', help='Mājaslapas mape (kur ir projekti.html un assets/projekti.js)')
    ap.add_argument('--tikai', action='store_true', help='Paslēpt visus pārējos iepriekšējos projektus projekti.js')
    ap.add_argument('--paslept', action='store_true', help='Atzīmēt norādīto projektu kā paslēptu')
    ap.add_argument('--order', type=int, default=None, help='Secības numurs sarakstā')
    args = ap.parse_args()

    web_dir = args.majaslapa or default_web_dir()
    if not web_dir:
        sys.exit('Norādi --majaslapa "<ceļš uz mājaslapas mapi>"')

    exported_ids = []
    for idx, target in enumerate(args.projekti, start=1):
        ord_val = args.order if (args.order is not None and len(args.projekti) == 1) else (idx if args.tikai else None)
        e = export_project(target, web_dir, order=ord_val, hidden=args.paslept)
        exported_ids.append(e['id'])
        print(f"OK: {e['id']} ({e['name']}) — {len(e['variants'])} plānojumi, {len(e.get('viz') or {})} 3D bildes")

    if args.tikai:
        items = load_projekti_js(web_dir)
        keep = set(exported_ids)
        for p in items:
            if p.get('id') not in keep:
                p['hidden'] = True
            else:
                p.pop('hidden', None)
        save_projekti_js(web_dir, items)
        print(f'Paslēpti pārējie projekti; aktīvi: {", ".join(exported_ids)}')


if __name__ == '__main__':
    main()
