"""SBE darbvirsmas programma: projektu arhīvs (uzņēmumu mapes) un rasējuma redaktors vienā logā.

Palaišana:   pythonw bot/app.py          (darbvirsmas saīsne to dara pati; skat. bot/app_saisne.py)
             python bot/app.py --konsole  (ar žurnālu konsolē)

Darbojas tikai šajā datorā (http://127.0.0.1:8737). Projekti ir parastas mapes:
    <arhīvs>/<uzņēmums>/<projekts>/model.json
Papildus var piesaistīt jau esošas mapes kā uzņēmumu (piem. "MM Homes" = MM System\\MĀJAS).
Iestatījumi: %USERPROFILE%\\.sbe-arhivs.json  {"root": "...", "companies": {"Nosaukums": "mape"}}

Redaktorā "Saglabāt" ieraksta model.json projekta mapē (iepriekšējo saglabā kā model.json.bak)
un fonā pārbūvē LV/EN lapas. Eksporti (PDF, DXF, …) lejupielādējas kā parasti pārlūkā.
"""
import hashlib, html, json, math, os, re, shutil, subprocess, sys, threading, time, urllib.parse, webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from apbuve import apb_m2
import web_eksports
import drafter

HERE = os.path.dirname(os.path.abspath(__file__))
PORT = int(os.environ.get("SBE_PORT") or 8737)
CFG_PATH = os.path.join(os.path.expanduser('~'), '.sbe-arhivs.json')
SKIP = {'eksports', 'rasejumi', 'viz', 'miniaturas', 'varianti', '3d', 'node_modules', '.git', 'ref', '_dzestie', '_claude_uzdevumi'}
LOCK = threading.Lock()
MOD_T = {}; _MOD_START = time.time()   # moduļu pārlādes laiki (ražošana)
KEYS = {}   # atslēga -> projekta mape
KEY_ALIAS = {}   # vecā atslēga -> jaunā (pēc mapes pārdēvēšanas atvērtās lapas turpina strādāt)


def drive_root():
    """Google Drive mape SBE/PROJEKTI (jebkurā diska burtā), ja tāda ir: tad arhīvs uz katra datora ir tas pats."""
    for L in 'GHIJKLMNOPQRSTUVWXYZDEF':
        for md in ('My Drive', 'Mans disks', 'Mans Disks'):
            p = os.path.join(L + ':' + chr(92), md, 'SBE', 'PROJEKTI')
            if os.path.isdir(p):
                return p
    return None


def default_cfg():
    desk = os.path.join(os.path.expanduser('~'), 'Desktop', 'MM System')
    cfg = {'root': drive_root() or os.path.join(desk, 'PROJEKTI'), 'companies': {}}
    for mm in (os.path.join(desk, 'MĀJAS'), os.path.join(os.path.dirname(HERE), 'MĀJAS')):
        if os.path.isdir(mm):
            cfg['companies']['MM Homes'] = mm
            break
    return cfg


def load_cfg():
    try:
        c = json.load(open(CFG_PATH, encoding='utf-8'))
    except Exception:
        c = default_cfg(); save_cfg(c)
    c.setdefault('companies', {})
    os.makedirs(c['root'], exist_ok=True)
    return c


def save_cfg(c):
    json.dump(c, open(CFG_PATH, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)


def companies(c):
    out = {n: p for n, p in c['companies'].items() if os.path.isdir(p)}
    for d in sorted(os.listdir(c['root'])):
        p = os.path.join(c['root'], d)
        if os.path.isdir(p) and d not in out and not d.startswith('.'):
            out[d] = p
    return out


def repo_dirs(c=None):
    """Programmas repo MĀJAS projektu mapes, ja repo MĀJAS ir piesaistīta arhīvam kā uzņēmums (drafter.slot)."""
    mm = os.path.join(os.path.dirname(HERE), 'MĀJAS'); n = lambda p: os.path.normcase(os.path.abspath(p))
    if n(mm) not in [n(p) for p in companies(c or load_cfg()).values()]:
        return []
    return [r for r, ds, fs in os.walk(mm) if 'model.json' in fs and not any(x in SKIP for x in r[len(mm):].split(os.sep))]


def key_of(path):
    k = hashlib.sha1(os.path.abspath(path).lower().encode('utf-8')).hexdigest()[:12]
    KEYS[k] = os.path.abspath(path)
    return k


def scan():
    c = load_cfg(); out = []
    pub = web_eksports.list_published(web_eksports.default_web_dir())
    for co, base in companies(c).items():
        key_of(base)
        for dp, dn, fn in os.walk(base):
            dn[:] = sorted(d for d in dn if d not in SKIP and not d.startswith('.'))
            if 'model.json' not in fn:
                if 'lapa.html' in fn:   # ārēja lapa (gatava HTML bez model.json): kartīte atver lapu, nevis redaktoru
                    out.append(ext_entry(dp, co, base))
                    dn[:] = []
                continue
            mp = os.path.join(dp, 'model.json')
            try:
                m = json.load(open(mp, encoding='utf-8'))
            except Exception:
                continue
            P = m.get('projekts') or {}
            rooms = [[round(v) for v in r[:4]] for rm in (m.get('rooms') or []) for r in (rm.get('r') or []) if r]   # r[4:] = sienu pielaides
            wid = web_eksports.slug_of(m.get('id', os.path.basename(dp)))
            out.append({'key': key_of(dp), 'company': co, 'ckey': key_of(base), 'id': m.get('id', os.path.basename(dp)),
                        'webId': wid, 'onWeb': wid in pub,
                        'folder': os.path.basename(dp),
                        'name': P.get('modela_nosaukums') or m.get('nosaukums') or m.get('id'),
                        'W': m.get('W', 0), 'D': m.get('D', 0), 'area': round(apb_m2(m)), 'apb': round(apb_m2(m), 2),   # kartiņā apbūves laukums (ne modeļa grupa)
                        'loft': bool(m.get('loft')), 'rooms': rooms, 'poly': m.get('poly'), 'mtime': int(os.path.getmtime(mp)),
                        'rel': os.path.relpath(dp, base), 'tone': P.get('tonis') or 'peleks', **_counts(dp),
                        **media(dp, key_of(dp), os.path.getmtime(mp))})
            dn[:] = []   # projekta apakšmapēs (varianti u.c.) citu model.json nemeklē
    return out


def ext_entry(dp, co, base):
    """Ārējā lapa: mape ar lapa.html (+ neobligāts info.json {"nosaukums","id","fazes"}). Redaktora laukus aizpilda ar tukšiem."""
    mp = os.path.join(dp, 'lapa.html')
    try:
        info = json.load(open(os.path.join(dp, 'info.json'), encoding='utf-8'))
    except Exception:
        info = {}
    nm = info.get('nosaukums') or os.path.basename(dp)
    return {'key': key_of(dp), 'company': co, 'ckey': key_of(base), 'id': info.get('id') or os.path.basename(dp), 'name': nm, 'ext': True,
            'info': info.get('apraksts') or '', 'W': 0, 'D': 0, 'area': 0, 'loft': False, 'rooms': [], 'poly': None,
            'mtime': int(os.path.getmtime(mp)), 'rel': os.path.relpath(dp, base), 'tone': 'peleks', 'nfiles': 0, 'lastSent': '',
            **media(dp, key_of(dp), 0), 'thumbOk': True}


IMG = ('.png', '.jpg', '.jpeg', '.webp')
TONES = ('peleks', 'sarkans', 'koks', 'zals', 'balts')


V3D_VER = 2   # arhīva 3D bilžu versija (miniaturas/3d_ver.txt): 1 = skats 3/4 no ieejas puses, vienslīpu jumts 3D (2026-12-10); 2 = pieci toņi
THUMB_VER = 3   # miniatūru zīmēšanas versija: palielini, ja jāpārzīmē visas (3 = fasādes tekstūras, 2026-11-25); versija tiek ierakstīta miniaturas/ver.txt

def media(dp, key, mtime):
    """Projekta bildes kartītei: miniatūras (plāns, fasāde), bota vizualizācijas pa toņiem (viz/V<n>_<tonis>.png) un paša ieliktās bildes."""
    url = lambda rel: f"/pf/{key}/{rel.replace(os.sep, '/')}?v={int(os.path.getmtime(os.path.join(dp, rel)))}"
    th = {}
    for n in ('plans', 'fasade'):
        rel = os.path.join('miniaturas', n + '.png')
        if os.path.exists(os.path.join(dp, rel)):
            th[n] = url(rel)
    try:
        ver_ok = open(os.path.join(dp, 'miniaturas', 'ver.txt'), encoding='utf-8').read().strip() == str(THUMB_VER)
    except OSError:
        ver_ok = False   # vecās miniatūras (citas versijas) pārzīmējas vienreiz
    fresh = ver_ok and bool(th) and all(os.path.getmtime(os.path.join(dp, 'miniaturas', n + '.png')) >= mtime for n in ('plans', 'fasade') if n in th) and len(th) == 2
    bot, own = {}, []
    vd = os.path.join(dp, 'viz')
    if os.path.isdir(vd):
        for f in sorted(os.listdir(vd)):
            if not f.lower().endswith(IMG) or f.startswith('ref_'):
                continue
            m = re.match(r'V(\d+)_([a-z]+)\.png$', f)
            if m and m.group(2) in TONES:
                bot.setdefault(m.group(2), []).append(url(os.path.join('viz', f)))
            else:
                own.append({'url': url(os.path.join('viz', f)), 'mtime': os.path.getmtime(os.path.join(vd, f))})
    own.sort(key=lambda x: (x['mtime'], x['url']))   # pirmā ielikta bilde ir vāks
    vs = []   # plānojuma varianti: V1 = galvenais (model.json), tālāk varianti/<id>.json; miniatūras miniaturas/<id>_plans|fasade.png
    vdir = os.path.join(dp, 'varianti')
    if os.path.isdir(vdir):
        try:
            main = json.load(open(os.path.join(dp, 'model.json'), encoding='utf-8'))
        except Exception:
            main = {}
        vs.append({'id': '', 'no': main.get('planNo') or 1, 'label': main.get('planLabel') or 'V1', 'thumbs': th, 'ok': fresh})
        for f in sorted(os.listdir(vdir)):
            if not f.endswith('.json'):
                continue
            vid = f[:-5]; fp = os.path.join(vdir, f)
            try:
                vm = json.load(open(fp, encoding='utf-8'))
            except Exception:
                continue
            vt = {}
            for n in ('plans', 'fasade'):
                rel = os.path.join('miniaturas', vid + '_' + n + '.png')
                if os.path.exists(os.path.join(dp, rel)):
                    vt[n] = url(rel)
            ok = len(vt) == 2 and all(os.path.getmtime(os.path.join(dp, 'miniaturas', vid + '_' + n + '.png')) >= os.path.getmtime(fp) for n in ('plans', 'fasade')) and ver_ok
            m_ = re.search(r'(\d+)', vid)
            vs.append({'id': vid, 'no': vm.get('planNo') or (int(m_.group(1)) if m_ else 0), 'label': vm.get('planLabel') or vid, 'thumbs': vt, 'ok': ok})
        vs.sort(key=lambda x: x['no'])
    v3 = {t: url(os.path.join('miniaturas', f'3d_{t}.png')) for t in TONES if os.path.exists(os.path.join(dp, 'miniaturas', f'3d_{t}.png'))}   # 3D skata bildes (ja nav vizualizāciju)
    try:
        v3_ver = open(os.path.join(dp, 'miniaturas', '3d_ver.txt'), encoding='utf-8').read().strip() == str(V3D_VER)
    except OSError:
        v3_ver = False
    v3ok = v3_ver and all(t in v3 and os.path.getmtime(os.path.join(dp, 'miniaturas', f'3d_{t}.png')) >= mtime for t in TONES)   # arhīvs pārzīmē, ja modelis jaunāks vai vecā versija
    return {'view3d': v3, 'view3dOk': v3ok, 'thumbs': th, 'thumbOk': fresh, 'vizBot': bot, 'vizOwn': [x['url'] for x in own], 'vars': vs}


def _counts(dp):
    f = files_of(dp)
    vd = os.path.join(dp, 'varianti')
    nv = len([x for x in os.listdir(vd) if x.endswith('.json')]) if os.path.isdir(vd) else 0
    return {'nfiles': len(f['files']), 'lastSent': max((x.get('when', '') for x in f['sent']), default=''), 'nvar': nv}


# ---- plānojuma varianti: tā pati māja (globālie iestatījumi), cits telpu izkārtojums; glabājas <projekts>/varianti/<id>.json ----
LAYOUT_KEYS = ('rooms', 'doors', 'windows', 'furniture', 'stampAt', 'stampScale', 'levelAt', 'innerDims', 'wallTags', 'sections', 'gableWins',
               'ceiling', 'ceilingNote', 'winOk', 'entryInChain', 'loft', 'planNotes')


def replan_variants(cur, skip=0, n=3, rezims=None):
    """Plānotājs ar mājas gabarītiem; no katra varianta pārņem tikai izkārtojumu, pārējais paliek no pašreizējā modeļa.
    rezims: taupiba | standarts | komforts (eksperts.REZIMI); None = projekts.plan_rezims vai standarts."""
    import copy
    sys.path.insert(0, HERE)
    import planner, generate
    W, D = float(cur['W']), float(cur['D'])
    H = float((cur.get('ievade') or {}).get('augstums') or 4000)
    griesti = int(cur.get('ceiling') or 2200)
    b0, v0 = generate.auto_telpas(W * D / 1e6)
    loft = bool(cur.get('loft'))
    out, why = [], []
    want = skip + n
    for b in [b0, b0 - 1, b0 + 1]:
        if b < 1:
            continue
        vs, rej, _k = planner.plan(W, D, H, b, v0, ('II', 'L', 'T'), 'only' if loft else False, want + 2, griesti, None,
                                   rezims or (cur.get('projekts') or {}).get('plan_rezims') or 'standarts')
        why += rej or []
        if vs:
            break
    else:
        vs = []
    sig = None
    try:
        sig = planner.signature(cur)
    except Exception:
        pass
    for m in vs:
        if sig is not None and planner.signature(m) == sig:
            continue
        N = copy.deepcopy(cur)
        for k in LAYOUT_KEYS:
            if k in m:
                N[k] = copy.deepcopy(m[k])
            else:
                N.pop(k, None)
        N['_planner'] = m.get('_planner')
        out.append(N)
    return out[skip:skip + n], why


def var_dir(d):
    return os.path.join(d, 'varianti')


def var_list(d):
    vd = var_dir(d); out = []
    if os.path.isdir(vd):
        for f in sorted(os.listdir(vd)):
            if f.endswith('.json'):
                try:
                    out.append({'id': f[:-5], 'model': json.load(open(os.path.join(vd, f), encoding='utf-8'))})
                except Exception:
                    pass
    return out


def var_save(d, vid, m):
    vd = var_dir(d); os.makedirs(vd, exist_ok=True)
    tmp = os.path.join(vd, vid + '.tmp')
    json.dump(m, open(tmp, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    os.replace(tmp, os.path.join(vd, vid + '.json'))


def var_next(d):
    vd = var_dir(d); n = 2   # V1 ir galvenais (model.json), varianti sākas no V02
    ids = {f[:-5] for f in os.listdir(vd)} if os.path.isdir(vd) else set()
    while f'V{n:02d}' in ids:
        n += 1
    return f'V{n:02d}'


def var_page(d, vid, lang='LV'):
    """Varianta A3 lapa (miniatūrām un eksportam): uzbūvē varianti/_b/<id>/ mapē, ja tās nav vai tā ir vecāka par variantu."""
    src = os.path.join(var_dir(d), vid + '.json')
    bd = os.path.join(var_dir(d), '_b', vid); os.makedirs(bd, exist_ok=True)
    mp = os.path.join(bd, 'model.json')
    if not os.path.exists(mp) or os.path.getmtime(mp) < os.path.getmtime(src):
        shutil.copy2(src, mp)
    m = json.load(open(mp, encoding='utf-8'))
    f = os.path.join(bd, 'rasejumi', f"{m['id']}_{lang}.html")
    if not os.path.exists(f) or os.path.getmtime(f) < os.path.getmtime(mp):
        rebuild_pages(mp)
    return f


def vars_export(d, only=None):
    """Visi plānojuma varianti (galvenais + varianti/) uz eksports/<Vn>/: LV un EN lapas un model.json."""
    items = [('main', os.path.join(d, 'model.json'))] + [(v['id'], os.path.join(var_dir(d), v['id'] + '.json')) for v in var_list(d)]
    out = []
    for vid, src in items:
        if only is not None and vid not in only:
            continue
        m = json.load(open(src, encoding='utf-8'))
        lab = safe_name(m.get('planLabel')) or ('V1' if vid == 'main' else vid)
        od = os.path.join(d, 'eksports', lab); os.makedirs(od, exist_ok=True)
        if vid == 'main':
            rebuild_pages(src)
            rd = os.path.join(d, 'rasejumi')
        else:
            var_page(d, vid); rd = os.path.join(var_dir(d), '_b', vid, 'rasejumi')
        for lang in ('LV', 'EN'):
            f = os.path.join(rd, f"{m['id']}_{lang}.html")
            if os.path.exists(f):
                shutil.copy2(f, os.path.join(od, f"{m['id']}_{lab}_{lang}.html"))
        shutil.copy2(src, os.path.join(od, 'model.json'))
        out.append(lab)
    return out


def path_for(key):
    if key not in KEYS:
        scan()
    seen = 0
    while key not in KEYS and key in KEY_ALIAS and seen < 8:   # mape pārdēvēta: seko uz jauno atslēgu
        key = KEY_ALIAS[key]; seen += 1
    return KEYS.get(key)


# ---- programmas atjaunināšana: vai GitHub (origin/main) ir jaunākas izmaiņas, un "git pull" ar vienu pogu ----
REPO = os.path.dirname(HERE)


def _git(*a, timeout=60):
    try:
        r = subprocess.run(['git', '-C', REPO] + list(a), capture_output=True, text=True, encoding='utf-8', errors='replace', timeout=timeout,
                           creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
        return r.returncode, (r.stdout or '').strip(), (r.stderr or '').strip()
    except FileNotFoundError:
        return 127, '', 'Git nav atrasts (jāuzinstalē Git for Windows).'
    except subprocess.TimeoutExpired:
        return 124, '', 'Git neatbild (nav interneta?).'


def update_state(fetch=True):
    if not os.path.isdir(os.path.join(REPO, '.git')):
        return {'git': False, 'behind': 0, 'error': 'Programma nav git mapē.'}
    err = ''
    if fetch:
        c, _, e = _git('fetch', '--quiet', 'origin', 'main')
        if c:
            err = e or 'git fetch neizdevās'
    c, n, e = _git('rev-list', '--count', 'HEAD..origin/main')
    behind = int(n) if c == 0 and n.isdigit() else 0
    _, log, _ = _git('log', '--format=%s', '-8', 'HEAD..origin/main')
    _, head, _ = _git('log', '-1', '--format=%h · %cd · %s', '--date=format:%d.%m.%Y %H:%M')
    _, br, _ = _git('rev-parse', '--abbrev-ref', 'HEAD')
    return {'git': True, 'behind': behind, 'log': [x for x in log.split('\n') if x], 'head': head, 'branch': br, 'error': err}


def update_pull():
    _, old, _ = _git('rev-parse', 'HEAD')
    c, out, e = _git('pull', '--ff-only', 'origin', 'main', timeout=120)
    if c:
        return {'ok': False, 'error': (e or out or 'git pull neizdevās')[-600:]}
    _, new, _ = _git('rev-parse', 'HEAD')
    _, names, _ = _git('diff', '--name-only', old, new)
    st = update_state(False)
    st.update({'ok': True, 'changed': old != new, 'restart': any(x.endswith('.py') for x in names.split('\n'))})
    return st


def editor_html(pdir):
    mp = os.path.join(pdir, 'model.json')
    m = json.load(open(mp, encoding='utf-8'))
    out = os.path.join(pdir, 'rasejumi', f"{m['id']}_LV_redaktors.html")
    src = [mp] + [os.path.join(HERE, 'sablons', 'redaktors', f) for f in ('lapa.html', 'iframe.js', 'viz3d.js', 'realistisks.js', 'razosana.js', 'preflight.js', 'eksperts.js', 'saskarne.js')] + [os.path.join(HERE, 'sablons', 'sbe', 'plani', f) for f in ('cad.js', 'ar.js')] + [os.path.join(HERE, f) for f in ('build_model.py', 'redaktors.py')] + [os.path.join(HERE, 'sablons', f) for f in os.listdir(os.path.join(HERE, 'sablons')) if f.startswith('mm-')]
    if not os.path.exists(out) or os.path.getmtime(out) < max(os.path.getmtime(f) for f in src if os.path.exists(f)):
        r = subprocess.run([sys.executable, os.path.join(HERE, 'redaktors.py'), mp, out], cwd=HERE, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True, encoding='utf-8', errors='replace',
                           env=dict(os.environ, PYTHONIOENCODING='utf-8'), creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
        if r.returncode:   # pythonw režīmā bez stderr noķeršanas redzams tikai "exit status 120", nevis īstā kļūda
            raise ValueError('Redaktoru neizdevās uzbūvēt: ' + (r.stderr.strip().splitlines() or [f'kods {r.returncode}'])[-1])
    return open(out, encoding='utf-8').read()


SHIM = """<script>window.MM_LOCAL=%s;(function(){
function K(){return MM_LOCAL.key}
MM_LOCAL.setKey=function(k,fld,dir){MM_LOCAL.key=k;if(fld)MM_LOCAL.folder=fld;if(dir)MM_LOCAL.dir=dir;try{history.replaceState(null,'','/edit/'+k)}catch(_){}};
function post(u,b){return fetch(u,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)}).then(function(r){if(!r.ok)return r.text().then(function(t){throw new Error(t||r.status)});return r.json()})}
function dr(k,n){setTimeout(function(){fetch('/api/drafter/'+k).then(function(r){return r.json()}).then(function(j){if(j.st==='suta'&&n<150)return dr(k,n+1);var s=document.getElementById('status');if(s&&j.txt)s.textContent=(j.st==='kluda'?'':'Saglabāts. ')+j.txt}).catch(function(){})},n?1200:600)}
var db={doc:function(){return{get:function(){return Promise.resolve({exists:false})},set:function(v){return post('/api/save/'+K(),JSON.parse(v.json)).then(function(r){if(r.drafter)dr(K(),0);return r})}}}};
var dl={save:function(o){var d=o.data,b=d instanceof Blob?d:new Blob([d]);return fetch('/api/export/'+K()+'?name='+encodeURIComponent(o.filename),{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:b}).then(function(r){if(!r.ok)return r.text().then(function(t){throw new Error(t||r.status)});return r.json()}).then(function(j){var s=document.getElementById('status');setTimeout(function(){if(s)s.textContent='Saglabāts projekta mapē: eksports/'+j.name},50);})}};
window.claude={use:function(n){return n==='db'?Promise.resolve(db):n==='downloads'?Promise.resolve(dl):Promise.reject({code:'declined'})}};
addEventListener('DOMContentLoaded',function(){var mk=document.querySelector('header .mark');if(!mk)return;var a=document.createElement('a');a.href='/';a.className='mark back';a.title='Atpakaļ uz projektu arhīvu';a.innerHTML='<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>Projekti';mk.replaceWith(a);var f=document.createElement('a');f.href='#';f.className='mark back';f.title='Atvērt šī projekta mapi datorā (Explorer / Finder)';f.innerHTML='<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>Mape';f.onclick=function(e){e.preventDefault();post('/api/open',{key:K()}).catch(function(er){alert(er.message)});};var cp=document.createElement('a');cp.href='#';cp.className='mark back';cp.id='bProjCopy';cp.title='Kopēt projektu uz jaunu mapi';cp.innerHTML='<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="1.5"/><path d="M5 15H4a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 4 3h9a1.5 1.5 0 0 1 1.5 1.5V5"/></svg>Kopēt';cp.onclick=function(e){e.preventDefault();if(window.mmProjCopy)window.mmProjCopy();};a.after(f);f.after(cp);var hn=document.getElementById('hName');if(hn)hn.title='Klikšķini, lai mainītu projekta nosaukumu un mapes nosaukumu';});
})();</script><style>header a.mark.back{display:inline-flex;align-items:center;gap:4px;color:#c9cfd6;text-decoration:none;letter-spacing:.03em;font:600 12.5px/30px var(--f-ui);padding-right:9px;margin-right:8px;border-right:1px solid #3d4248;white-space:nowrap;flex:none}header a.mark.back:hover{color:#fff}</style>"""


def lv_page(pdir):
    """Parastā LV A3 lapa (miniatūrām): uzbūvē, ja tās nav vai tā ir vecāka par model.json."""
    mp = os.path.join(pdir, 'model.json'); m = json.load(open(mp, encoding='utf-8'))
    f = os.path.join(pdir, 'rasejumi', f"{m['id']}_LV.html")
    if not os.path.exists(f) or os.path.getmtime(f) < os.path.getmtime(mp):
        rebuild_pages(mp)
    return open(f, encoding='utf-8').read()


def rebuild_pages(mp):
    try:
        subprocess.run([sys.executable, os.path.join(HERE, 'build_model.py'), mp], cwd=HERE, timeout=600,
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, env=dict(os.environ, PYTHONIOENCODING='utf-8'),
                       creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
    except Exception:
        pass


def launch_claude_terminal(fp, cd, auto):
    """Atver jaunu PowerShell logu repo mapē ar Claude Code, kas izlasa uzdevuma failu un paliek atvērts labojumiem. True, ja palaists."""
    try:
        if os.name != 'nt' or not shutil.which('claude'):
            return False
        repo = os.path.dirname(HERE)
        base = os.path.splitext(fp)[0]
        prompt = (f'Izlasi uzdevuma failu {fp} un izveido SBE projektu pēc tā: trūkstošo pieņem pats, jautājumus neuzdod; pēc tam gaidi labojumus.'
                  + (' Projekts jau ģenerējas fonā (rezultāts failā ' + base + '.rezultats.txt): neģenerē otru, gaidi to un strādā ar to.' if auto else ''))
        open(base + '.prompt.txt', 'w', encoding='utf-8').write(prompt)
        ps = (chr(13) + chr(10)).join([f"Set-Location -LiteralPath '{repo}'",
                                       f"$p = Get-Content -LiteralPath '{base}.prompt.txt' -Raw -Encoding UTF8",
                                       f"claude $p --add-dir '{cd}'", ''])
        open(base + '.ps1', 'w', encoding='utf-8-sig').write(ps)   # BOM: PowerShell 5 pareizi lasa diakritiku
        subprocess.Popen(['powershell', '-NoExit', '-ExecutionPolicy', 'Bypass', '-File', base + '.ps1'], cwd=repo,
                         creationflags=getattr(subprocess, 'CREATE_NEW_CONSOLE', 0))
        return True
    except Exception:
        return False


# Claude projekta saruna, kur atveras "Veidot ar Claude" (var nomainīt ~/.sbe-arhivs.json: "claude_url")
CLAUDE_URL = 'https://claude.ai/code/project/chan_01HF2PPLa7vSyqmmLrBrjw1d'
SPEC_KEYS = ('S1', 'S2', 'G1', 'J1', 'P1')


def default_layers():
    c = json.load(open(os.path.join(HERE, 'sablons', 'mm-config.json'), encoding='utf-8'))['layers']
    d = {k: {'name': c[k]['name'], 'layers': c[k]['layers']} for k in SPEC_KEYS if k in c}
    d.setdefault('P1', {'name': 'S-02 Mansarda grīda', 'layers': [['Mansarda pārsegums', 164.5, '']]})   # tagad kods rēķina 164,5 mm
    return d


def company_spec(cdir):
    try:
        return json.load(open(os.path.join(cdir, 'uznemums.json'), encoding='utf-8'))
    except Exception:
        return {}


# CLASSIC: standarta stabveida pamatu konstrukcijas (specifikācija 02.07.2025.); S2 starpsiena paliek SBE noklusējums
CLASSIC = {
    'S1': [['Pusspundes dēļi', 21, 'h'], ['Pretgrauzēju barjera', 0, 'm'], ['Latojums 25x50', 25, 'a'], ['Difūzijas membrāna CoverCORE STRONG 75', 0, 'm'],
           ['OSB 3 plāksne', 10, 'o'], ['C24 karkass 45x145, minerālvate Isover STANDART 35 150 mm', 145, 'i'], ['Tvaika izolācijas membrāna ClimaCORE 75', 0, 'm'],
           ['C24 45x45, minerālvate Isover STANDART 35 50 mm', 45, 'a'], ['Ģipškartons 2 kārtās vai vagondēlis (2. stadija)', 25, 'k']],
    'G1': [['Grīdas segums (2. stadija)', 0, ''], ['Grīdas ģipškartons', 12.5, 'k'], ['Durelis', 18, 'o'], ['Amortizācijas lenta', 2, ''], ['Latojums 25x100', 25, 'a'],
           ['C24 karkass 45x195, minerālvate Isover STANDART 35 2x100 mm', 200, 'i'], ['Durelis', 11, 'o'], ['Vainags C24 45x195', 45, ''], ['Pretgrauzēju siets', 0.5, 'm']],
    'P1': [['Grīdas segums (2. stadija)', 0, ''], ['Durelis', 18, 'o'], ['Latojums 25x100', 25, 'a'], ['C24 karkass 45x195, minerālvate Isover Acoustic 2x100 mm', 195, 'i'],
           ['Latojums 25x100', 25, 'a'], ['Ģipškartons', 12.5, 'k']],
    'J1': [['Jumta segums', 0.5, ''], ['Amortizācijas lenta', 2, ''], ['Hor. latojums 25x100', 25, 'a'], ['Vert. latojums 25x50', 25, 'a'], ['Difūzijas membrāna CoverCORE STRONG 75', 0, 'm'],
           ['C24 karkass 45x195, minerālvate Isover STANDART 35 200 mm', 200, 'i'], ['Tvaika izolācijas membrāna ClimaCORE 75', 0, 'm'], ['Latojums 25x50', 25, 'a'],
           ['Ģipškartons 1 kārtā vai vagondēlis (2. stadija)', 12.5, 'k']],
}


def spec_sets(cs):
    """Uzņēmuma pīrāgu komplekti: ([{id, nosaukums, piragi_layers, piragi_names}], aktīvā id). Bez saglabātiem komplektiem: CLASSIC (standarta);
    vecie uzņēmuma iestatījumi kļūst par komplektu "Standarta" un paliek aktīvi."""
    sets = [k for k in (cs.get('komplekti') or []) if isinstance(k, dict) and k.get('id')]
    if not sets:
        sets = [{'id': 'classic', 'nosaukums': 'CLASSIC', 'piragi_layers': CLASSIC, 'piragi_names': {}}]
        if cs.get('piragi_layers') or cs.get('piragi_names'):
            sets.append({'id': 'standarts', 'nosaukums': 'Standarta', 'piragi_layers': cs.get('piragi_layers') or {}, 'piragi_names': cs.get('piragi_names') or {}})
            cs = dict(cs, aktivs='standarts')
    act = cs.get('aktivs')
    if act not in [k['id'] for k in sets]:
        act = sets[0]['id']
    return sets, act


def pick_set(cs, sid=None):
    sets, act = spec_sets(cs)
    return next((k for k in sets if k['id'] == (sid or act)), None) or next(k for k in sets if k['id'] == act)


def pick_any(cos, co, val):
    """Pīrāgu komplekts jaunam projektam: val = "<uzņēmuma atslēga>::<komplekta id>" (jebkura uzņēmuma komplekts) vai tikai id (izvēlētā uzņēmuma komplekts)."""
    if val and '::' in str(val):
        ck, sid = str(val).split('::', 1)
        for n, d in cos.items():
            if key_of(d) == ck:
                return pick_set(company_spec(d), sid)
        val = sid
    return pick_set(company_spec(cos[co]), val)


def company_dir_of(d):
    """Projekta uzņēmuma mape (kur uznemums.json): pēc iestatījumu uzņēmumiem, citādi projekta vecākmape."""
    a = os.path.abspath(d).lower()
    for _, base in companies(load_cfg()).items():
        if a.startswith(os.path.abspath(base).lower() + os.sep):
            return base
    return os.path.dirname(os.path.abspath(d))


def price_profiles(cs):
    """Uzņēmuma cenu profili: ([{id, nosaukums, cenas, atjaunots}], aktīvā id vai '')."""
    pr = [k for k in (cs.get('cenu_profili') or []) if isinstance(k, dict) and k.get('id')]
    act = cs.get('cenu_aktivs') if cs.get('cenu_aktivs') in [k['id'] for k in pr] else (pr[0]['id'] if pr else '')
    return pr, act


def pick_prices(d, m):
    """Cenas tāmei: modelī projekts.cenu_profils (id; "nav" = bez cenām), citādi uzņēmuma aktīvais profils. → (cenas, nosaukums)."""
    pr, act = price_profiles(company_spec(company_dir_of(d)))
    want = ((m.get('projekts') or {}).get('cenu_profils') or act)
    if want == 'nav':
        return 'nav', ''   # tāme bez cenām (arī bez noklusējuma cenām)
    k = next((x for x in pr if x['id'] == want), None) or next((x for x in pr if x['id'] == act), None)
    return (k.get('cenas') or {}, k.get('nosaukums') or '') if k else ({}, '')


def archicad_model(d, m):
    """Modelis ArchiCAD skriptam: ārsienas biezums no uzņēmuma pīrāgu komplekta (kā redaktors, S1 bez latojuma "n" kārtām) un pīrāgu priekšvārds (uznemums.json "pirags_prefikss",
    piem. "TB"; noklusēti "MM"). Bez uzņēmuma iestatījumiem modelis paliek kā ir (MM noklusējums 283,5 mm). Jau norādītas projekts.siena_mm / pirags_prefikss netiek pārrakstītas."""
    cs = company_spec(os.path.dirname(os.path.abspath(d)))
    if not cs:
        return m
    m = json.loads(json.dumps(m)); P = m.setdefault('projekts', {})
    S1 = (pick_set(cs).get('piragi_layers') or {}).get('S1')
    if S1 and not P.get('siena_mm'):
        t = sum(l[1] for l in S1 if not (len(l) > 2 and l[2] == 'n'))
        if t > 0:
            P['siena_mm'] = round(t, 1)
    if cs.get('pirags_prefikss') and not P.get('pirags_prefikss'):
        P['pirags_prefikss'] = str(cs['pirags_prefikss'])
    return m


def clean_layers(L):
    out = {}
    for k in SPEC_KEYS:
        rows = (L or {}).get(k)
        if not isinstance(rows, list):
            continue
        ok = []
        for r in rows[:30]:
            if isinstance(r, list) and len(r) >= 2:
                ok.append([str(r[0])[:120], max(0.0, min(2000.0, float(r[1] or 0))), str(r[2] if len(r) > 2 else '')[:2]])
        if ok:
            out[k] = ok
    return out


def safe_name(s):
    s = re.sub(r'[<>:"/\\|?*\x00-\x1f]', '', (s or '').strip()).strip('. ')
    return s[:80]


def new_project(b):
    c = load_cfg(); cos = companies(c)
    co = b.get('company') or ''
    if co not in cos:
        raise ValueError('Nav tāda uzņēmuma.')
    if b.get('veids') == 'pamati':   # izmēri nav obligāti: tad redaktorā kontūras zīmē ar peli
        z = not (b.get('garums') and b.get('platums'))
        return new_pamati(b, cos[co], float(b.get('garums') or 6000), float(b.get('platums') or 4000), z)
    Lsp = None
    tuksa = b.get('veids') == 'tuksa'   # tikai ārsienas un jumts: telpas, logus un durvis zīmē redaktorā
    if b.get('forma') == 'L' and not tuksa:   # L māja: divi spārni (garums pa visu ārmalu x platums), platākais = galvenais
        import planner
        try:
            Lsp = planner.norm_L(float(b['l1_garums']), float(b['l1_platums']), float(b['l2_garums']), float(b['l2_platums']))
        except (KeyError, TypeError, ValueError) as e:
            raise ValueError('L mājai jāievada abu spārnu garums un platums. ' + (str(e) if isinstance(e, ValueError) else ''))
        b['garums'], b['platums'] = Lsp[0], Lsp[1]   # kore un robežas pēc galvenā spārna
        b['mansards'] = 'ne'
    L, B = float(b['garums']), float(b['platums'])
    pitch = float(b.get('slipums') or 0) or None
    if pitch is not None and not 5 <= pitch <= 60:
        raise ValueError('Jumta slīpums 5–60°.')
    if b.get('jumta_forma') == 'cetrslipju': b['mansards'] = 'ne'
    mono = b.get('jumta_forma') in ('vienslipa', 'parapets')   # vienslīpu / plakans ar parapetu: augstumi no projekta lapas
    if mono:
        b['mansards'] = 'ne'; H = max(2500.0, float(b.get('h_augsta') or 3500) + 300)
    elif b.get('augstums') not in (None, '', 0):
        H = float(b['augstums'])
    else:   # kore no slīpuma: dzega 2600 virs ±0,000 + jumta pīrāgs + grīdas panelis (stabveida pamatiem), lai mansardam pietiek augstuma
        cfg = json.load(open(os.path.join(HERE, 'sablons', 'mm-config.json'), encoding='utf-8'))
        p = math.radians(pitch or cfg['roof']['pitch']); RT = sum(l[1] for l in cfg['layers']['J1']['layers'])
        flT = sum(l[1] for l in cfg['layers']['G1']['layers']) if b.get('pamati') != 'platne' else 0
        H = math.ceil(float(b.get('dzega') or 2600) + RT / math.cos(p) + B / 2 * math.tan(p) + flT)
    if not (3000 <= L <= 40000 and 2500 <= B <= 15000 and 2500 <= H <= 12000):
        raise ValueError('Izmēri ārpus robežām (garums 3–40 m, platums 2,5–15 m, kore 2,5–12 m).')
    if tuksa:
        return finish_new(b, new_blank(b, cos[co], L, B, H, pitch), co, cos, L, B, mono)
    p1 = sum(l[1] for l in (pick_any(cos, co, b.get('komplekts')).get('piragi_layers') or {}).get('P1', []) if (len(l) < 3 or l[2] != 'n'))
    args = [sys.executable, os.path.join(HERE, 'generate.py'), str(L), str(B), str(H), '--valodas', 'LV']
    if Lsp:
        args += ['--L', '{:g}x{:g},{:g}x{:g}'.format(*(float(b[k]) for k in ('l1_garums', 'l1_platums', 'l2_garums', 'l2_platums'))), '--varianti', '4']
        if str(b.get('gulamistabas') or '').isdigit(): args += ['--gulamistabas', str(b['gulamistabas'])]
    if pitch: args += ['--slipums', f'{pitch:g}']
    pid = safe_name(b.get('id'))
    if not pid:   # nākamais brīvais MM-<m²>-NN visā arhīvā (generate.py pats skatās tikai repo MĀJAS mapi)
        g = int(round((L * B + (Lsp[2] * Lsp[3] if Lsp else 0)) / 1e6 / 5.0) * 5); used = {x['id'] for x in scan()}; n = 1
        while any(u == f'MM-{g}-{n:02d}' or u.startswith(f'MM-{g}-{n:02d}-') for u in used) or os.path.exists(os.path.join(os.path.dirname(HERE), 'MĀJAS', f'{g}m2', f'MM-{g}-{n:02d}')):
            n += 1
        pid = f'MM-{g}-{n:02d}'
    if pid:
        args.insert(5, pid)
    if safe_name(b.get('nosaukums')): args += ['--nosaukums', safe_name(b.get('nosaukums'))]
    if b.get('mansards') in ('ja', 'ne'): args += ['--mansards', b['mansards']]
    if b.get('rezims') in ('taupiba', 'standarts', 'komforts'): args += ['--rezims', b['rezims']]
    if b.get('pamati') in ('stabveida', 'platne'): args += ['--pamati', b['pamati']]
    if b.get('tonis') in ('peleks', 'koks', 'sarkans', 'zals', 'balts'): args += ['--tonis', b['tonis']]
    run = lambda a_: subprocess.run(a_, cwd=HERE, capture_output=True, text=True, encoding='utf-8', errors='replace', timeout=900,
                                    env=dict(os.environ, PYTHONIOENCODING='utf-8', **({'SBE_P1_MM': f'{p1:g}'} if p1 else {})), creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
    ekspl = not Lsp and b.get('rezims') in ('taupiba', 'komforts')   # režīms: eksperta plānotāja varianti (V1 = labākais režīmā)
    r = run(args + (['--varianti', '3'] if ekspl else []))
    mps = [ln.strip() for ln in r.stdout.splitlines() if ln.strip().endswith('model.json') and os.path.exists(ln.strip())]
    if ekspl and not mps:   # plānotājs šiem gabarītiem neko neatrada: parastais MM modelis
        r = run(args)
        mps = [ln.strip() for ln in r.stdout.splitlines() if ln.strip().endswith('model.json') and os.path.exists(ln.strip())]
    if not mps:
        raise ValueError('Modeli neizdevās uzģenerēt: ' + (r.stderr.strip().splitlines() or ['?'])[-1])
    src = os.path.dirname(mps[0])
    dest = os.path.join(cos[co], os.path.basename(src))
    for mp_ in mps[1:]:   # L varianti V02..: arī uz uzņēmuma mapi (redaktors atver V01)
        s2 = os.path.dirname(mp_); d2 = os.path.join(cos[co], os.path.basename(s2))
        if os.path.abspath(s2) != os.path.abspath(d2) and not os.path.exists(d2):
            shutil.move(s2, d2)
            j2 = json.load(open(os.path.join(d2, 'model.json'), encoding='utf-8')); j2.setdefault('projekts', {})['uznemums'] = co
            json.dump(j2, open(os.path.join(d2, 'model.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    if mps[1:]:   # kopsavilkuma mape <id>/varianti.html: arī līdzi
        vs_ = os.path.join(os.path.dirname(src), os.path.basename(src).rsplit('-V', 1)[0])
        if os.path.isdir(vs_) and not os.path.exists(os.path.join(cos[co], os.path.basename(vs_))):
            shutil.move(vs_, os.path.join(cos[co], os.path.basename(vs_)))
    if os.path.abspath(src) != os.path.abspath(dest):
        n = 2
        while os.path.exists(dest):
            dest = os.path.join(cos[co], f'{os.path.basename(src)}-{n}'); n += 1
        shutil.move(src, dest)
        try: os.rmdir(os.path.dirname(src))   # tukšā <m²> mape repo MĀJAS
        except OSError: pass
    return finish_new(b, dest, co, cos, L, B, mono)


def new_blank(b, co_dir, L, B, H, pitch):
    """Tukša māja: ārsienas pa izvēlēto formu (taisnstūris, L, T, U), jumts un viena telpa. Redaktors atveras ārsienu zīmēšanas rīkā."""
    import kontura
    cfg = json.load(open(os.path.join(HERE, 'sablons', 'mm-config.json'), encoding='utf-8'))
    T = sum(l[1] for l in cfg['layers']['S1']['layers']); p = pitch or cfg['roof']['pitch']; forma = b.get('forma') or 'r'
    if forma != 'r' and (L < 6000 or B < 5000):
        raise ValueError('Šai formai vajag vismaz 6000 × 5000 mm.')
    # tās pašas formas ir redaktorā (lapa.html HFORMS)
    r50 = lambda v: math.floor(v / 50 + .5) * 50
    a, d = r50(L / 2 if forma == 'l' else L / 3), r50(B / 2); top = [T, T, L - 2 * T, (B if forma == 'r' else d) - 2 * T]
    poly, r = {'r': ([[0, 0], [L, 0], [L, B], [0, B]], [top]),
               'l': ([[0, 0], [L, 0], [L, d], [a, d], [a, B], [0, B]], [top, [T, d - T, a - 2 * T, B - d]]),
               't': ([[0, 0], [L, 0], [L, d], [L - a, d], [L - a, B], [a, B], [a, d], [0, d]], [top, [a + T, d - T, L - 2 * a - 2 * T, B - d]]),
               'u': ([[0, 0], [L, 0], [L, B], [L - a, B], [L - a, d], [a, d], [a, B], [0, B]], [top, [T, d - T, a - 2 * T, B - d], [L - a + T, d - T, a - 2 * T, B - d]]),
               }.get(forma) or (None, None)
    if not poly:
        raise ValueError('Nezināma mājas forma.')
    g = int(round(sum(q[2] * q[3] for q in r) / 1e6 / 5.0) * 5) or 5
    pid = safe_name(b.get('id'))
    if not pid:
        used = {x['id'] for x in scan()}; n = 1
        while f'MM-{g}-{n:02d}' in used: n += 1
        pid = f'MM-{g}-{n:02d}'
    dest = os.path.join(co_dir, pid); n = 2
    while os.path.exists(dest):
        dest = os.path.join(co_dir, f'{pid}-{n}'); n += 1
    nm = safe_name(b.get('nosaukums')); plat = b.get('pamati') == 'platne'
    RT, FT = (sum(l[1] for l in cfg['layers'][k]['layers']) for k in ('J1', 'G1'))
    H0 = math.ceil(H - (0 if plat else FT)); half = B / 2
    if forma != 'r':   # jumts ar ielejām: kore pēc galvenā korpusa platuma, nevis visa gabarīta
        import karkass
        W_ = karkass.roof_wings(poly); half = (W_['q1'] - W_['q0']) / 2
    eave = round(float(b.get('dzega') or 2600)) if not b.get('augstums') else round(H0 - RT / math.cos(math.radians(p)) - half * math.tan(math.radians(p)))
    if forma != 'r' and not b.get('augstums'):
        H0 = math.ceil(eave + RT / math.cos(math.radians(p)) + half * math.tan(math.radians(p))); H = H0 + (0 if plat else FT)
    m = {'id': os.path.basename(dest), 'nosaukums': nm or os.path.basename(dest), 'platiba_grupa': f'{g}m2',
         'ievade': {'garums': L, 'platums': B, 'augstums': H, 'augstums_0': H0}, 'W': L, 'D': B, 'poly': poly, 'recess': kontura.recess_of(poly),
         'jumts': {'forma': 'divslipju', 'pitch': p, 'ov': 0, 'eave': eave, **({'L': True} if forma != 'r' else {})},
         'rooms': [{'n': 'Telpa 1', 'en': 'Room 1', 'r': r}], 'doors': [], 'windows': [], 'furniture': [],
         'axes': {'x': [[0, '1'], [L, '2']], 'y': [[0, 'A'], [B, 'B']]}, 'stampAt': {}, 'stampScale': {}, 'levelAt': [T + 700, T + 700],
         'innerDims': [], 'wallTags': [], 'sections': [], 'gableWins': [], 'ceiling': 2200, 'ceilingNote': 'Griestu augstums 2200 mm.', 'planNotes': [],
         'projekts': {'faze': 'klients', 'revizija': '00', 'adrese': [], 'modela_nosaukums': nm, 'pamati': 'platne' if plat else 'stabveida', 'griesti': 0, 'piragi': 'ne',
                      'tonis': b.get('tonis') if b.get('tonis') in ('koks', 'sarkans', 'zals', 'balts') else 'peleks', 'sakt_zimet': True}}
    os.makedirs(dest)
    json.dump(m, open(os.path.join(dest, 'model.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    return dest


def finish_new(b, dest, co, cos, L, B, mono):
    """Jauna projekta nobeigums: uzņēmums, jumta forma no projekta lapas, uzņēmuma pīrāgi, lapu pārbūve."""
    mp0 = os.path.join(dest, 'model.json'); mj0 = json.load(open(mp0, encoding='utf-8'))   # uzņēmuma nosaukums AR rakstlaukumam
    mj0.setdefault('projekts', {})['uznemums'] = co
    if b.get('rezims') in ('taupiba', 'komforts'):   # redaktora eksperta panelis un "Mainīt plānojumu" turpina šajā režīmā
        mj0['projekts']['plan_rezims'] = b['rezims']
    if mono:   # jumta forma no projekta lapas (jumts.forma, krit, h_zema, h_augsta, dz); kores augstums = jumta augšas atzīme
        par = b['jumta_forma'] == 'parapets'; fall = b.get('krit') if b.get('krit') in ('north', 'south', 'east', 'west') else 'south'
        lo = round(float(b.get('h_zema') or 2600)); hi = round(float(b.get('h_augsta') or lo + (700 if par else 900))); run = B if fall in ('north', 'south') else L
        dz = float(b['dz']) if par and b.get('dz') not in (None, '') else 300.0
        tn = (max(0.0, hi - dz - lo) if par else hi - lo) / run
        j = mj0.setdefault('jumts', {}); j.update(forma=b['jumta_forma'], krit=fall, h_zema=lo, h_augsta=hi, eave=lo, ov=0 if par else j.get('ov', 0), pitch=round(math.degrees(math.atan(tn)), 1))
        if par: j['dz'] = dz
        cfg1 = json.load(open(os.path.join(HERE, 'sablons', 'mm-config.json'), encoding='utf-8'))
        top = hi if par else hi + sum(l[1] for l in cfg1['layers']['J1']['layers']) / math.cos(math.atan(tn))
        flT = sum(l[1] for l in cfg1['layers']['G1']['layers']) if b.get('pamati') != 'platne' else 0
        iv = mj0.setdefault('ievade', {}); iv.update(augstums=round(top + flT), augstums_0=round(top), garums=L, platums=B)
    if b.get('jumta_forma') == 'cetrslipju':   # nošļauptos galos nav frontona, tāpēc arī nav frontona logu
        mj0.setdefault('jumts', {})['forma'] = 'cetrslipju'; mj0['jumts'].pop('L', None); mj0['gableWins'] = []
    json.dump(mj0, open(mp0, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    if mono or b.get('jumta_forma') == 'cetrslipju' or b.get('veids') == 'tuksa':   # lapas pārbūve ar jauno jumta formu
        try:
            import build_model; build_model.build(mp0)
        except Exception as ex:
            print('Lapas pārbūve neizdevās:', ex, file=sys.stderr)
    cs0 = pick_any(cos, co, b.get('komplekts')); sp = cs0.get('piragi_layers')
    if cs0.get('piragi_names'):
        mp = os.path.join(dest, 'model.json'); mj = json.load(open(mp, encoding='utf-8'))
        mj.setdefault('projekts', {})['piragi_names'] = cs0['piragi_names']
        json.dump(mj, open(mp, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    if sp:   # uzņēmuma sienu specifikācijas kļūst par šī projekta pīrāgiem (projektā tās var mainīt redaktorā, cilnē Māja)
        mp = os.path.join(dest, 'model.json'); mj = json.load(open(mp, encoding='utf-8'))
        mj.setdefault('projekts', {})['piragi_layers'] = sp
        json.dump(mj, open(mp, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        threading.Thread(target=rebuild_pages, args=(mp,), daemon=True).start()
    return key_of(dest)


def new_pamati(b, co_dir, L, B, zimet=False):
    """Projekts "Tikai stabu plāns": vienkāršs modelis pa kontūru (bez plānojuma), lapā tikai pamatu plāns."""
    if not (1000 <= L <= 60000 and 1000 <= B <= 30000):
        raise ValueError('Kontūra ārpus robežām (1–60 m × 1–30 m).')
    pid = safe_name(b.get('id'))
    if not pid:   # nākamais brīvais STABI-NN
        used = {x['id'] for x in scan()}; n = 1
        while f'STABI-{n:02d}' in used: n += 1
        pid = f'STABI-{n:02d}'
    dest = os.path.join(co_dir, pid); n = 2
    while os.path.exists(dest):
        dest = os.path.join(co_dir, f'{pid}-{n}'); n += 1
    cfg = json.load(open(os.path.join(HERE, 'sablons', 'mm-config.json'), encoding='utf-8'))
    T = sum(l[1] for l in cfg['layers']['S1']['layers'])
    num = lambda k, d, lo, hi: max(lo, min(hi, int(float(b.get(k) or d))))
    uz = num('uzlaide', 0, 0, 400)
    m = {'id': os.path.basename(dest), 'nosaukums': safe_name(b.get('nosaukums')) or os.path.basename(dest), 'platiba_grupa': f'{int(round(L * B / 1e6))}m2',
         'ievade': {'garums': L, 'platums': B}, 'W': L, 'D': B, 'jumts': {'forma': 'divslipju', 'pitch': 25, 'ov': 0, 'eave': 2600},
         'rooms': [{'n': 'Telpa', 'en': 'Room', 'r': [[T, T, L - 2 * T, B - 2 * T]], 'void': True}], 'doors': [], 'windows': [], 'furniture': [],
         'axes': {'x': [[0, '1'], [L, '2']], 'y': [[0, 'A'], [B, 'B']]}, 'stampAt': {}, 'stampScale': {}, 'levelAt': [L / 2, B / 2],
         'innerDims': [], 'wallTags': [], 'sections': [], 'gableWins': [], 'ceiling': 2200, 'ceilingNote': '', 'planNotes': [],
         'projekts': {'faze': 'klients', 'revizija': '00', 'adrese': [], 'modela_nosaukums': safe_name(b.get('nosaukums')), 'pamati': 'stabveida', 'griesti': 0, 'piragi': 'ne', 'tikai_pamati': True,
                      'pamatu_plans': {'skice': True, 'skati': {'stabi': True, 'vainags': True, 'kopa': False}, 'lapas': [['stabi', 'vainags']],
                                       'd': num('diametrs', 120, 40, 600), 'uzOn': uz > 0, 'uz': uz or 10, 'vb': num('vainags_b', 145, 45, 400), 'c24': num('c24', 0, 0, 400), **({'zimet': True, 'kom': []} if zimet else {})}}}
    if not zimet:   # ievadītie izmēri ir paša kontūra (nākamā tiek pievienota, ne aizstāta)
        m['projekts']['pamatu_plans']['parts'] = [{'r': [0, 0, L, B]}]
    if zimet:   # tukša lapa: asis liek pats vai tās veidojas pa kontūrām
        m['axes'] = {'x': [], 'y': []}
    os.makedirs(dest)
    mp = os.path.join(dest, 'model.json')
    json.dump(m, open(mp, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    threading.Thread(target=rebuild_pages, args=(mp,), daemon=True).start()
    return key_of(dest)


def files_of(d):
    ed = os.path.join(d, 'eksports'); out = []
    if os.path.isdir(ed):
        for f in sorted(os.listdir(ed), key=lambda f: -os.path.getmtime(os.path.join(ed, f))):
            fp = os.path.join(ed, f)
            if os.path.isfile(fp):
                out.append({'name': f, 'size': os.path.getsize(fp), 'mtime': int(os.path.getmtime(fp))})
    try:
        sent = json.load(open(os.path.join(d, 'nosutits.json'), encoding='utf-8'))
    except Exception:
        sent = []
    return {'files': out, 'sent': sent}


def open_folder(p):
    if os.name == 'nt':
        os.startfile(p)
    else:
        subprocess.Popen(['xdg-open', p])


class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        if '--konsole' in sys.argv:
            super().log_message(*a)

    def send(self, code, body, ctype='application/json; charset=utf-8'):
        if isinstance(body, (dict, list)):
            body = json.dumps(body, ensure_ascii=False)
        if isinstance(body, str):
            body = body.encode('utf-8')
        self.send_response(code); self.send_header('Content-Type', ctype); self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store'); self.end_headers(); self.wfile.write(body)

    def body(self):
        n = int(self.headers.get('Content-Length') or 0)
        return json.loads(self.rfile.read(n).decode('utf-8') or '{}') if n else {}

    def do_GET(self):
        u = urllib.parse.urlparse(self.path); p = u.path
        try:
            if p in ('/', '/index.html'):
                return self.send(200, open(os.path.join(HERE, 'sablons', 'arhivs', 'app.html'), encoding='utf-8').read(), 'text/html; charset=utf-8')
            if p == '/api/projects':
                pr = scan(); c = load_cfg()
                cos = [{'name': n, 'key': key_of(d), 'path': d, 'n': sum(1 for x in pr if x['company'] == n),
                        'spec': bool(company_spec(d).get('specifikacija_apstiprinata')),
                        'komplekti': [{'id': k['id'], 'nosaukums': k['nosaukums'], 'auto': not company_spec(d).get('komplekti') and k['id'] == 'classic'} for k in spec_sets(company_spec(d))[0]], 'aktivs': spec_sets(company_spec(d))[1]} for n, d in companies(c).items()]
                return self.send(200, {'projects': pr, 'companies': cos, 'root': c['root'], 'webDir': web_eksports.default_web_dir()})
            if p.startswith('/api/variants/'):
                d = path_for(p[14:])
                return self.send(200, {'variants': var_list(d)}) if d else self.send(404, 'Nav projekta', 'text/plain; charset=utf-8')
            if p == '/api/update':
                return self.send(200, update_state())
            if p == '/api/drafter':   # vai redaktors savienots ar DRAFTER.lv mājaslapu
                on = bool(load_cfg().get('drafter')) and drafter.connected()
                return self.send(200, {'on': on, 'projekti': list(drafter.projects().values()) if on else []})
            if p.startswith('/api/drafter/'):
                return self.send(200, drafter.STATE.get(path_for(p[13:])) or {'st': '', 'txt': ''})
            if p.startswith('/api/files/'):
                d = path_for(p[11:])
                return self.send(200, files_of(d)) if d else self.send(404, 'Nav', 'text/plain; charset=utf-8')
            if p.startswith('/file/'):   # /file/<key>/<nosaukums>: atver eksportēto failu pārlūkā
                k, _, nm = p[6:].partition('/'); d = path_for(k); nm = os.path.basename(urllib.parse.unquote(nm))
                fp = os.path.join(d or '', 'eksports', nm)
                if not d or not os.path.isfile(fp):
                    return self.send(404, 'Nav', 'text/plain; charset=utf-8')
                import mimetypes
                return self.send(200, open(fp, 'rb').read(), mimetypes.guess_type(nm)[0] or 'application/octet-stream')
            if p == '/api/company-spec':
                k = (urllib.parse.parse_qs(u.query).get('key') or [''])[0]; d = path_for(k)
                if not d:
                    return self.send(404, 'Uzņēmums nav atrasts', 'text/plain; charset=utf-8')
                sets, act = spec_sets(company_spec(d))
                return self.send(200, {'defaults': default_layers(), 'sets': sets, 'active': act})
            if p.startswith('/lv/'):
                d = path_for(p[4:]); qv = re.sub(r'[^A-Za-z0-9_-]', '', (urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query).get('var') or [''])[0])
                if d and qv and os.path.isfile(os.path.join(var_dir(d), qv + '.json')):   # varianta A3 lapa miniatūrām
                    return self.send(200, open(var_page(d, qv), encoding='utf-8').read(), 'text/html; charset=utf-8')
                return self.send(200, lv_page(d), 'text/html; charset=utf-8') if d else self.send(404, 'Nav', 'text/plain; charset=utf-8')
            if p.startswith('/pf/'):   # projekta faili (bildes) kartītēm: tikai miniaturas/ un viz/
                k, _, rel = p[4:].partition('/'); d = path_for(k); rel = urllib.parse.unquote(rel)
                fp = os.path.normpath(os.path.join(d or '', rel))
                if not d or not fp.startswith(os.path.join(d, '')) or rel.split('/')[0] not in ('miniaturas', 'viz') or not os.path.isfile(fp):
                    return self.send(404, 'Nav', 'text/plain; charset=utf-8')
                import mimetypes
                body = open(fp, 'rb').read()
                self.send_response(200); self.send_header('Content-Type', mimetypes.guess_type(fp)[0] or 'application/octet-stream')
                self.send_header('Content-Length', str(len(body))); self.send_header('Cache-Control', 'max-age=31536000'); self.end_headers(); self.wfile.write(body)
                return
            if p.startswith('/lapa/'):   # ārējā lapa: /lapa/<key>[/<fails mapē>], pēc noklusējuma lapa.html
                k, _, rel = p[6:].partition('/'); d = path_for(k); rel = urllib.parse.unquote(rel) or 'lapa.html'
                fp = os.path.normpath(os.path.join(d or '', rel))
                if not d or not os.path.isfile(os.path.join(d, 'lapa.html')) or not fp.startswith(os.path.join(d, '')) or not os.path.isfile(fp) or os.path.basename(fp) == 'model.json':
                    return self.send(404, 'Nav', 'text/plain; charset=utf-8')
                import mimetypes
                ct = mimetypes.guess_type(fp)[0] or 'application/octet-stream'
                return self.send(200, open(fp, 'rb').read(), ct + ('; charset=utf-8' if ct.startswith('text/') else ''))
            if p == '/api/ping':
                return self.send(200, {'ok': True})
            if p.startswith('/edit/'):
                d = path_for(p[6:])
                if not d:
                    return self.send(404, 'Projekts nav atrasts', 'text/plain; charset=utf-8')
                pg = editor_html(d)
                co_name = next((n for n, base in companies(load_cfg()).items() if os.path.abspath(d).lower().startswith(os.path.abspath(base).lower() + os.sep)), '')
                return self.send(200, SHIM % json.dumps({'key': p[6:], 'dir': d, 'folder': os.path.basename(d), 'company': co_name}, ensure_ascii=False) + pg, 'text/html; charset=utf-8')
            if p == '/favicon.ico':
                f = os.path.join(HERE, 'sablons', 'arhivs', 'sbe.ico')
                return self.send(200, open(f, 'rb').read(), 'image/x-icon') if os.path.exists(f) else self.send(404, b'', 'text/plain')
            self.send(404, 'Nav', 'text/plain; charset=utf-8')
        except Exception as e:
            self.send(500, str(e), 'text/plain; charset=utf-8')

    def do_POST(self):
        p = urllib.parse.urlparse(self.path).path
        try:
            if self.headers.get('Origin') not in (None, f'http://127.0.0.1:{PORT}', f'http://localhost:{PORT}'):
                return self.send(403, 'Aizliegts', 'text/plain; charset=utf-8')
            if p == '/api/update':   # git pull --ff-only origin main
                return self.send(200, update_pull())
            if p == '/api/drafter':   # {on: true} savieno (noklonē privāto krātuvi), {on: false} atslēdz
                b = self.body()
                if b.get('on'):
                    try:
                        pr = drafter.connect()
                    except Exception as e:
                        return self.send(502, 'Neizdevās savienot ar GitHub: ' + str(e), 'text/plain; charset=utf-8')
                c = load_cfg(); c['drafter'] = bool(b.get('on')); save_cfg(c)
                return self.send(200, {'ok': True, 'on': c['drafter'], 'projekti': list(pr.values()) if b.get('on') else []})
            if p.startswith('/api/export/'):
                d = path_for(p[12:])
                q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
                nm = safe_name(os.path.basename((q.get('name') or ['fails'])[0])) or 'fails'
                if not d:
                    return self.send(404, 'Projekts nav atrasts', 'text/plain; charset=utf-8')
                data = self.rfile.read(int(self.headers.get('Content-Length') or 0))
                ed = os.path.join(d, 'eksports'); os.makedirs(ed, exist_ok=True)
                stem, ext = os.path.splitext(nm); fp = os.path.join(ed, nm)
                if os.path.exists(fp):   # nepārraksta: iepriekšējie nosūtītie faili paliek
                    nm = f"{stem}_{time.strftime('%Y-%m-%d_%H%M')}{ext}"; fp = os.path.join(ed, nm)
                open(fp, 'wb').write(data)
                return self.send(200, {'ok': True, 'name': nm})
            if p.startswith('/api/archicad/'):   # ArchiCAD (Tapir) skripts no pašreizējā modeļa; body = model.json no redaktora
                d = path_for(p[14:]); b = self.body()
                if not d or not isinstance(b, dict) or 'W' not in b:
                    return self.send(400, 'Nederīgs modelis', 'text/plain; charset=utf-8')
                try:
                    import archicad
                    b = archicad_model(d, b)
                    txt, nm = archicad.script(b)
                    notes = archicad.data_of(b)['piezimes']
                except Exception as e:
                    return self.send(500, 'ArchiCAD skriptu neizdevās uzģenerēt: ' + str(e), 'text/plain; charset=utf-8')
                ed = os.path.join(d, 'eksports'); os.makedirs(ed, exist_ok=True)
                stem, ext = os.path.splitext(nm); fp = os.path.join(ed, nm)
                if os.path.exists(fp):
                    nm = f"{stem}_{time.strftime('%Y-%m-%d_%H%M')}{ext}"; fp = os.path.join(ed, nm)
                open(fp, 'w', encoding='utf-8', newline='\n').write(txt)
                return self.send(200, {'ok': True, 'name': nm, 'path': fp, 'notes': notes})
            if p.startswith('/api/razosana/'):   # karkass un materiālu tāme (A3): body = model.json no redaktora; 1. lapa = šī modeļa skice
                d = path_for(p[14:]); b = self.body()
                if not d or not isinstance(b, dict) or 'W' not in b:
                    return self.send(400, 'Nederīgs modelis', 'text/plain; charset=utf-8')
                try:
                    import build_model, karkass, karkass_lapas, tame, importlib
                    for _mod in (karkass, tame, karkass_lapas, build_model):   # pēc git pull nav jārestartē programma: mainītos moduļus pārlādē
                        _f = getattr(_mod, '__file__', None)
                        if _f and os.path.getmtime(_f) > MOD_T.get(_mod.__name__, _MOD_START):
                            importlib.reload(_mod)
                        MOD_T[_mod.__name__] = time.time()
                    import build_model, karkass, karkass_lapas
                    td = os.path.join(d, 'eksports', '_razosana'); os.makedirs(td, exist_ok=True)
                    mp = os.path.join(td, 'model.json'); json.dump(b, open(mp, 'w', encoding='utf-8'), ensure_ascii=False)
                    build_model.build(mp, ['LV'])
                    tikai = (urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query).get('tikai') or [''])[0]
                    nm = f"{b.get('id', 'projekts')}_" + ('tame' if tikai == 'tame' else 'karkass_tame') + ".html"; fp = os.path.join(d, 'eksports', nm)
                    cen, prof = pick_prices(d, b)
                    _, n = karkass_lapas.build(mp, fp, cen, prof, tame_only=(tikai == 'tame'))
                    g_ = karkass.generate(b)
                    notes = [w for P in g_['paneli'] for w in (P.id + ': ' + x for x in P.warn)][:8]
                    jspan = sorted(set(g_.get('jspan', [])), reverse=True)
                except Exception as e:
                    return self.send(500, 'Karkasa lapas neizdevās: ' + str(e), 'text/plain; charset=utf-8')
                return self.send(200, {'ok': True, 'name': nm, 'lapas': n, 'notes': notes, 'jspan': jspan})
            if p.startswith('/api/jspan/'):   # jumta paneļu joslu garumi (karkasa iestatījumu logam): body = model.json
                b = self.body()
                if not isinstance(b, dict) or 'W' not in b:
                    return self.send(400, 'Nederīgs modelis', 'text/plain; charset=utf-8')
                try:
                    import karkass
                    return self.send(200, {'ok': True, 'jspan': sorted(set(karkass.generate(b).get('jspan', [])), reverse=True)})
                except Exception as e:
                    return self.send(500, 'Neizdevās: ' + str(e), 'text/plain; charset=utf-8')
            if p.startswith('/api/karkass-skp/'):   # tikai ražošanas karkass SketchUp (.rb: paneļu grupas, detaļas kā komponenti ar lomām); body = model.json no redaktora
                d = path_for(p[17:]); b = self.body()
                if not d or not isinstance(b, dict) or 'W' not in b:
                    return self.send(400, 'Nederīgs modelis', 'text/plain; charset=utf-8')
                try:
                    import karkass, karkass_skp, importlib
                    for _mod in (karkass, karkass_skp):
                        _f = getattr(_mod, '__file__', None)
                        if _f and os.path.getmtime(_f) > MOD_T.get(_mod.__name__, _MOD_START):
                            importlib.reload(_mod)
                        MOD_T[_mod.__name__] = time.time()
                    import karkass_skp
                    q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
                    tg, want = (q.get('tag') or [''])[0], bool(q.get('txt'))
                    txt, nm, info = karkass_skp.script(b, layer=tg or None, quiet=bool(tg))
                except Exception as e:
                    return self.send(500, 'Karkasa SketchUp eksports neizdevās: ' + str(e), 'text/plain; charset=utf-8')
                if want:   # SketchUp eksports redaktorā: skripts atpakaļ pārlūkam (vienā zip ar apvalku un slāņiem), failu neraksta
                    return self.send(200, {'ok': True, 'txt': txt, 'info': info})
                ed = os.path.join(d, 'eksports'); os.makedirs(ed, exist_ok=True)
                stem, ext = os.path.splitext(nm); fp = os.path.join(ed, nm)
                if os.path.exists(fp):
                    nm = f"{stem}_{time.strftime('%Y-%m-%d_%H%M')}{ext}"; fp = os.path.join(ed, nm)
                open(fp, 'w', encoding='utf-8', newline='\n').write(txt)
                return self.send(200, {'ok': True, 'name': nm, 'path': fp, 'info': info})
            if p == '/api/eksperts' or p.startswith('/api/eksperts/'):   # eksperta analīze; body {model, rezims}; neko neraksta
                b = self.body()
                m = b.get('model') if isinstance(b, dict) else None
                if not isinstance(m, dict) or 'rooms' not in m:
                    return self.send(400, 'Nederīgs modelis', 'text/plain; charset=utf-8')
                import eksperts, importlib
                _f = getattr(eksperts, '__file__', None)
                if _f and os.path.getmtime(_f) > MOD_T.get(eksperts.__name__, _MOD_START):
                    importlib.reload(eksperts)
                MOD_T[eksperts.__name__] = time.time()
                rz = eksperts.rezims_of(b.get('rezims'))
                out = eksperts.analize(m, rz)
                out['visi'] = {k: (out['punkti'] if k == rz else eksperts.analize(m, k)['punkti']) for k in eksperts.REZIMI}
                out['rezimi'] = {k: {'n': v['n'], 'apraksts': v['apraksts']} for k, v in eksperts.REZIMI.items()}
                return self.send(200, out)
            if p.startswith('/api/karkass3d/'):   # ražošanas karkass 3D skatam (body = model.json no redaktora): paneļu detaļas un spāres
                d = path_for(p[15:]); b = self.body()
                if not d or not isinstance(b, dict) or 'W' not in b:
                    return self.send(400, 'Nederīgs modelis', 'text/plain; charset=utf-8')
                try:
                    import karkass, importlib
                    _f = getattr(karkass, '__file__', None)
                    if _f and os.path.getmtime(_f) > MOD_T.get(karkass.__name__, _MOD_START):
                        importlib.reload(karkass)
                    MOD_T[karkass.__name__] = time.time()
                    return self.send(200, karkass.frame3d(b))
                except Exception as e:
                    return self.send(500, 'Karkasa 3D neizdevās: ' + str(e), 'text/plain; charset=utf-8')
            if p.startswith('/api/cenas-lasit/'):   # cenu profili + šī modeļa tāmes materiāli (body = model.json no redaktora)
                d = path_for(p[17:]); b = self.body()
                if not d or not isinstance(b, dict) or 'W' not in b:
                    return self.send(400, 'Nederīgs modelis', 'text/plain; charset=utf-8')
                import karkass, tame
                cd = company_dir_of(d); pr, act = price_profiles(company_spec(cd))
                mats = tame.materials(tame.compute(b, karkass.generate(b)))
                return self.send(200, {'profili': pr, 'aktivs': act, 'materiali': mats, 'uznemums': os.path.basename(cd)})
            if p.startswith('/api/cenas/'):   # saglabā uzņēmuma cenu profilus: {profili: [{id, nosaukums, cenas}], aktivs}
                d = path_for(p[11:]); b = self.body()
                if not d or not isinstance(b, dict):
                    return self.send(400, 'Nederīgi dati', 'text/plain; charset=utf-8')
                import tame
                cd = company_dir_of(d); cs = company_spec(cd); out, used = [], set()
                for i, k in enumerate((b.get('profili') or [])[:20]):
                    if not isinstance(k, dict):
                        continue
                    pid = re.sub(r'[^a-z0-9_-]', '', str(k.get('id') or '').lower())[:24] or f'p{i + 1}'
                    while pid in used or pid == 'nav': pid += 'x'
                    used.add(pid)
                    out.append({'id': pid, 'nosaukums': str(k.get('nosaukums') or '').strip()[:50] or f'Cenas {i + 1}',
                                'cenas': tame.clean_prices(k.get('cenas')), 'atjaunots': time.strftime('%Y-%m-%d')})
                cs['cenu_profili'] = out
                cs['cenu_aktivs'] = b.get('aktivs') if b.get('aktivs') in used else (out[0]['id'] if out else '')
                json.dump(cs, open(os.path.join(cd, 'uznemums.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
                return self.send(200, {'ok': True, 'profili': out, 'aktivs': cs['cenu_aktivs']})
            if p.startswith('/api/archicad-claude/'):   # rezerve: skripta rakstīšanu nodod Claude (saglabā modeli, atgriež uzdevuma tekstu)
                d = path_for(p[21:]); b = self.body()
                if not d:
                    return self.send(404, 'Projekts nav atrasts', 'text/plain; charset=utf-8')
                if isinstance(b, dict) and 'W' in b:
                    with LOCK:
                        mp0 = os.path.join(d, 'model.json'); json.dump(b, open(mp0 + '.tmp', 'w', encoding='utf-8'), ensure_ascii=False, indent=1); os.replace(mp0 + '.tmp', mp0)
                mp = os.path.join(d, 'model.json')
                prompt = (f'Uzraksti ArchiCAD (Tapir) skriptu šim SBE projektam: {mp}\n'
                          'Atsauces: bot/archicad.py (ģenerators no model.json; modeļa atslēgas aprakstītas docs/arhitektura.md sadaļā ArchiCAD skripts), systems-by-eziz: sbe/archicad_model.py un sbe/tapir.py (esošā Tapir loģika, favorīti L01-L12 un pīrāgu favorīti). Etalons: SBE-ARHITEKTS/projekti/trebuilding/001_tireli_b_r1_A/project.json. 3D jāatbilst plānam un fasādēm: sienu biezums, mansarda stāvs, divslīpju jumts pa korpusu, ieejas bloka jumts, logi/durvis uz visām sienām, kāpnes, asis. '
                          'Skriptam jābūt vienam .py failam (dati iekšā), ko palaiž ArchiCAD: Tapir > Run script. Pārbaudi ar --dry. '
                          'Neko repo nemaini, nekomitē un nepushā, kamēr lietotājs nepasaka.')
                return self.send(200, {'ok': True, 'prompt': prompt, 'chat': load_cfg().get('claude_url') or CLAUDE_URL})
            if p.startswith('/api/thumb/') or p.startswith('/api/viz/'):
                isT = p.startswith('/api/thumb/'); d = path_for(p[11 if isT else 9:])
                q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
                nm = os.path.basename((q.get('name') or [''])[0])
                data = self.rfile.read(int(self.headers.get('Content-Length') or 0))
                if not d or not data:
                    return self.send(400, 'Nav datu', 'text/plain; charset=utf-8')
                if isT:
                    if not re.fullmatch(r'((V\d+_)?(plans|fasade)|3d_(peleks|sarkans|koks|zals|balts))', nm):
                        return self.send(400, 'Nederīgs nosaukums', 'text/plain; charset=utf-8')
                    od = os.path.join(d, 'miniaturas'); os.makedirs(od, exist_ok=True)
                    open(os.path.join(od, nm + '.png'), 'wb').write(data)
                    if nm == 'fasade':   # pēdējā no divām: miniatūras gatavas šajā versijā
                        open(os.path.join(od, 'ver.txt'), 'w', encoding='utf-8').write(str(THUMB_VER))
                    if nm == '3d_' + TONES[-1]:   # pēdējā no piecām 3D bildēm (TONES secībā)
                        open(os.path.join(od, '3d_ver.txt'), 'w', encoding='utf-8').write(str(V3D_VER))
                    return self.send(200, {'ok': True})
                nm = safe_name(nm) or 'bilde.jpg'; stem, ext = os.path.splitext(nm)
                if ext.lower() not in IMG:
                    return self.send(400, 'Tikai bildes (PNG, JPG, WEBP)', 'text/plain; charset=utf-8')
                if re.match(r'(V\d+_|ref_)', stem):   # neaizstāj bota failus
                    stem = 'mana_' + stem
                od = os.path.join(d, 'viz'); os.makedirs(od, exist_ok=True); fp = os.path.join(od, stem + ext); n = 2
                while os.path.exists(fp):
                    fp = os.path.join(od, f'{stem}-{n}{ext}'); n += 1
                open(fp, 'wb').write(data)
                return self.send(200, {'ok': True, 'name': os.path.basename(fp)})
            b = self.body()
            if p.startswith('/api/replan/'):   # body: {model, skip}; ģenerē jaunus variantus un saglabā projekta mapē varianti/
                d = path_for(p[12:]); cur = b.get('model')
                if not d or not isinstance(cur, dict) or 'W' not in cur:
                    return self.send(400, 'Nederīgs modelis', 'text/plain; charset=utf-8')
                have = var_list(d)
                try:
                    new, why = replan_variants(cur, int(b.get('skip') or 0), 3, b.get('rezims'))
                except SystemExit as e:
                    return self.send(400, str(e), 'text/plain; charset=utf-8')
                res = []
                with LOCK:
                    for m in new:
                        vid = var_next(d); m['planLabel'] = 'V%d' % int(vid[1:]); m['planNo'] = int(vid[1:]); var_save(d, vid, m); res.append({'id': vid, 'model': m})
                return self.send(200, {'variants': res, 'total': len(have) + len(res), 'why': why[:6]})
            if p.startswith('/api/replan-alts/'):   # body: {model, skip}; plānojuma alternatīvas atvērtajam variantam (uz diska nesaglabā)
                d = path_for(p[17:]); cur = b.get('model')
                if not d or not isinstance(cur, dict) or 'W' not in cur:
                    return self.send(400, 'Nederīgs modelis', 'text/plain; charset=utf-8')
                try:
                    new, why = replan_variants(cur, int(b.get('skip') or 0), 3, b.get('rezims'))
                except SystemExit as e:
                    return self.send(400, str(e), 'text/plain; charset=utf-8')
                return self.send(200, {'variants': [{'model': m} for m in new], 'why': why[:6]})
            if p.startswith('/api/variant-dup/'):   # body: {model}: pilna projekta kopija kā nākamais variants (V2, V3...)
                d = path_for(p[17:]); cur = b.get('model')
                if not d or not isinstance(cur, dict) or 'W' not in cur:
                    return self.send(400, 'Nederīgs modelis', 'text/plain; charset=utf-8')
                import copy
                with LOCK:
                    vid = var_next(d); n = int(vid[1:]); m = copy.deepcopy(cur); m.pop('_planner', None)
                    m['planLabel'] = 'V%d' % n; m['planNo'] = n; var_save(d, vid, m)
                return self.send(200, {'id': vid, 'model': m})
            if p.startswith('/api/variant-save/'):   # body: {id, model}: pārraksta variantu (pārsaukšana, labojumi)
                d = path_for(p[18:]); vid = re.sub(r'[^A-Za-z0-9_-]', '', str(b.get('id') or '')); m = b.get('model')
                if not d or not vid or not isinstance(m, dict) or not os.path.isfile(os.path.join(var_dir(d), vid + '.json')):
                    return self.send(400, 'Nav varianta', 'text/plain; charset=utf-8')
                with LOCK:
                    var_save(d, vid, m)
                return self.send(200, {'ok': True})
            if p.startswith('/api/variants-export/'):
                d = path_for(p[21:])
                if not d:
                    return self.send(404, 'Nav projekta', 'text/plain; charset=utf-8')
                with LOCK:
                    labs = vars_export(d, set(b['ids']) if isinstance(b.get('ids'), list) and b['ids'] else None)
                return self.send(200, {'ok': True, 'labels': labs, 'dir': os.path.join(d, 'eksports')})
            if p.startswith('/api/variant-del/'):
                d = path_for(p[17:]); vid = re.sub(r'[^A-Za-z0-9_-]', '', str(b.get('id') or ''))
                fp = os.path.join(var_dir(d or ''), vid + '.json')
                if not d or not vid or not os.path.isfile(fp):
                    return self.send(400, 'Nav varianta', 'text/plain; charset=utf-8')
                os.remove(fp)
                return self.send(200, {'ok': True})
            if p.startswith('/api/variant-swap/'):   # variants kļūst par galveno: tā vietā ieraksta līdzšinējo galveno modeli
                d = path_for(p[18:]); vid = re.sub(r'[^A-Za-z0-9_-]', '', str(b.get('id') or '')); old = b.get('model')
                if not d or not vid or not isinstance(old, dict) or not os.path.isfile(os.path.join(var_dir(d), vid + '.json')):
                    return self.send(400, 'Nav varianta', 'text/plain; charset=utf-8')
                with LOCK:
                    var_save(d, vid, old)
                return self.send(200, {'ok': True})
            if p.startswith('/api/viz-del/'):   # paša ielikto bildi pārvieto uz viz/_dzestas (var atgūt no mapes)
                d = path_for(p[13:]); nm = os.path.basename(str(b.get('name') or ''))
                fp = os.path.join(d or '', 'viz', nm)
                if not d or not nm or re.match(r'(V\d+_|ref_)', nm) or not os.path.isfile(fp):
                    return self.send(400, 'Šo bildi nevar dzēst', 'text/plain; charset=utf-8')
                td = os.path.join(d, 'viz', '_dzestas'); os.makedirs(td, exist_ok=True)
                dst = os.path.join(td, nm); stem, ext = os.path.splitext(nm); n = 2
                while os.path.exists(dst):
                    dst = os.path.join(td, f'{stem}-{n}{ext}'); n += 1
                shutil.move(fp, dst)
                return self.send(200, {'ok': True})
            if p.startswith('/api/rename/'):   # projekta nosaukums + mapes nosaukums (ID un failu vārdi rasejumi/)
                d = path_for(p[12:])
                mp = d and os.path.join(d, 'model.json')
                if not d or not os.path.isfile(mp):
                    return self.send(404, 'Projekts nav atrasts', 'text/plain; charset=utf-8')
                disp = str(b.get('name') or '').strip()[:120]
                fld = safe_name(b.get('folder') if b.get('folder') is not None else disp)
                if not fld:
                    return self.send(400, 'Ieraksti mapes nosaukumu', 'text/plain; charset=utf-8')
                if not disp:
                    disp = fld
                nd = os.path.join(os.path.dirname(d), fld)
                same = os.path.normcase(os.path.abspath(nd)) == os.path.normcase(os.path.abspath(d))
                if os.path.exists(nd) and not same:
                    return self.send(409, f'Mape „{fld}” jau ir', 'text/plain; charset=utf-8')
                with LOCK:
                    bm_in = b.get('model') if isinstance(b.get('model'), dict) and 'W' in b.get('model') else None
                    m_disk = json.load(open(mp, encoding='utf-8'))
                    old = m_disk.get('id') or os.path.basename(d)
                    m = bm_in if bm_in is not None else m_disk
                    m['id'] = fld; m['nosaukums'] = disp; m.setdefault('projekts', {})['modela_nosaukums'] = disp
                    if os.path.basename(d) != fld:
                        tmp_d = d + '.__ren'
                        try:
                            os.rename(d, tmp_d); os.rename(tmp_d, nd)   # caur pagaidu vārdu: strādā arī, ja mainās tikai burtu lielums
                        except OSError:
                            if os.path.exists(tmp_d) and not os.path.exists(d):
                                try: os.rename(tmp_d, d)
                                except OSError: pass
                            return self.send(409, 'Nevar pārdēvēt mapi — aizver failus šajā mapē un mēģini vēlreiz.', 'text/plain; charset=utf-8')
                    mp_new = os.path.join(nd, 'model.json')
                    if bm_in is not None and os.path.exists(mp_new):
                        shutil.copy2(mp_new, mp_new + '.bak')
                    tmp_m = mp_new + '.tmp'
                    json.dump(m, open(tmp_m, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
                    os.replace(tmp_m, mp_new)
                    rd = os.path.join(nd, 'rasejumi')
                    if old != fld and os.path.isdir(rd):
                        for f in os.listdir(rd):
                            if f.startswith(old + '_'):
                                os.replace(os.path.join(rd, f), os.path.join(rd, fld + f[len(old):]))
                KEYS.clear(); scan(); k = key_of(nd)
                if p[12:] != k: KEY_ALIAS[p[12:]] = k
                threading.Thread(target=rebuild_pages, args=(os.path.join(nd, 'model.json'),), daemon=True).start()
                return self.send(200, {'ok': True, 'key': k, 'name': disp, 'folder': fld, 'dir': nd})
            if p.startswith('/api/copy/'):   # projekta kopēšana uz jaunu mapi (ar izvēlētu nosaukumu, mapes nosaukumu un uzņēmumu)
                d = path_for(p[10:])
                mp = d and os.path.join(d, 'model.json')
                if not d or not os.path.isfile(mp):
                    return self.send(404, 'Projekts nav atrasts', 'text/plain; charset=utf-8')
                c = load_cfg(); cos = companies(c)
                co = (b.get('company') or '').strip()
                if co:
                    if co not in cos:
                        return self.send(400, 'Nav tāda uzņēmuma.', 'text/plain; charset=utf-8')
                    parent = cos[co]
                else:
                    parent = os.path.dirname(d)
                m_src = json.load(open(mp, encoding='utf-8'))
                old_nm = (m_src.get('projekts') or {}).get('modela_nosaukums') or m_src.get('nosaukums') or os.path.basename(d)
                disp = str(b.get('name') or '').strip()[:120] or f'{old_nm} (kopija)'
                fld = safe_name(b.get('folder') if b.get('folder') is not None else disp)
                if not fld:
                    return self.send(400, 'Ieraksti mapes nosaukumu', 'text/plain; charset=utf-8')
                nd = os.path.join(parent, fld)
                if os.path.exists(nd):
                    return self.send(409, f'Mape „{fld}” jau ir', 'text/plain; charset=utf-8')
                with LOCK:
                    shutil.copytree(d, nd, ignore=shutil.ignore_patterns('rasejumi', 'eksports', 'nosutits.json', 'model.json.bak', '*.tmp'))
                    bm_in = b.get('model') if isinstance(b.get('model'), dict) and 'W' in b.get('model') else None
                    m = bm_in if bm_in is not None else json.load(open(os.path.join(nd, 'model.json'), encoding='utf-8'))
                    m['id'] = fld; m['nosaukums'] = disp
                    P = m.setdefault('projekts', {})
                    P['modela_nosaukums'] = disp
                    if co:
                        P['uznemums'] = co
                    mp_new = os.path.join(nd, 'model.json')
                    tmp_m = mp_new + '.tmp'
                    json.dump(m, open(tmp_m, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
                    os.replace(tmp_m, mp_new)
                KEYS.clear(); scan(); k = key_of(nd)
                threading.Thread(target=rebuild_pages, args=(os.path.join(nd, 'model.json'),), daemon=True).start()
                return self.send(200, {'ok': True, 'key': k, 'name': disp, 'folder': fld, 'dir': nd})
            if p.startswith('/api/web-publish/'):
                d = path_for(p[17:])
                if not d or not os.path.isfile(os.path.join(d, 'model.json')):
                    return self.send(404, 'Projekts nav atrasts', 'text/plain; charset=utf-8')
                wd = (b.get('web_dir') or '').strip() or web_eksports.default_web_dir()
                if not wd or not os.path.isdir(wd):
                    return self.send(400, 'Norādi mājaslapas mapi (kur atrodas projekti.html)', 'text/plain; charset=utf-8')
                if (b.get('web_dir') or '').strip():
                    c = load_cfg(); c['web_dir'] = wd; save_cfg(c)
                with LOCK:
                    e = web_eksports.export_project(d, wd)
                return self.send(200, {'ok': True, 'id': e['id'], 'name': e['name'], 'variants': len(e['variants']), 'viz': len(e.get('viz') or {}), 'webDir': wd})
            if p.startswith('/api/web-hide/'):
                d = path_for(p[14:])
                if not d or not os.path.isfile(os.path.join(d, 'model.json')):
                    return self.send(404, 'Projekts nav atrasts', 'text/plain; charset=utf-8')
                wd = (b.get('web_dir') or '').strip() or web_eksports.default_web_dir()
                if not wd or not os.path.isdir(wd):
                    return self.send(400, 'Nav atrasta mājaslapas mape', 'text/plain; charset=utf-8')
                m = json.load(open(os.path.join(d, 'model.json'), encoding='utf-8'))
                slug = web_eksports.slug_of(m.get('id', os.path.basename(d)))
                with LOCK:
                    web_eksports.set_hidden(slug, wd, True)
                return self.send(200, {'ok': True, 'id': slug})
            if p.startswith('/api/web-open'):
                wd = (b.get('web_dir') or '').strip() or web_eksports.default_web_dir()
                if not wd or not os.path.isdir(wd):
                    return self.send(400, 'Nav atrasta mājaslapas mape', 'text/plain; charset=utf-8')
                wid = (b.get('id') or '').strip()
                target = os.path.join(wd, 'projekts.html' if wid else 'projekti.html')
                url = 'file:///' + os.path.abspath(target).replace('\\', '/') + (f'?id={urllib.parse.quote(wid)}' if wid else '')
                webbrowser.open(url)
                return self.send(200, {'ok': True, 'url': url})
            if p.startswith('/api/delete/'):   # projektu pārvieto uz <uzņēmums>/_dzestie (var atgūt, pārvelkot mapi atpakaļ)
                d = path_for(p[12:])
                if not d or not (os.path.isfile(os.path.join(d, 'model.json')) or os.path.isfile(os.path.join(d, 'lapa.html'))):
                    return self.send(404, 'Projekts nav atrasts', 'text/plain; charset=utf-8')
                td = os.path.join(os.path.dirname(d), '_dzestie'); os.makedirs(td, exist_ok=True)
                dst = os.path.join(td, os.path.basename(d)); n = 2
                while os.path.exists(dst):
                    dst = os.path.join(td, f'{os.path.basename(d)}-{n}'); n += 1
                shutil.move(d, dst); KEYS.clear(); scan()
                return self.send(200, {'ok': True})
            if p.startswith('/api/sent/'):
                d = path_for(p[10:])
                if not d or not b.get('file'):
                    return self.send(400, 'Norādi failu', 'text/plain; charset=utf-8')
                sp = os.path.join(d, 'nosutits.json')
                with LOCK:
                    try: L = json.load(open(sp, encoding='utf-8'))
                    except Exception: L = []
                    L.append({'file': os.path.basename(b['file']), 'to': (b.get('to') or '').strip()[:200], 'note': (b.get('note') or '').strip()[:500],
                              'when': time.strftime('%Y-%m-%dT%H:%M:%S')})
                    json.dump(L, open(sp, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
                return self.send(200, {'ok': True})
            if p.startswith('/api/save/'):
                d = path_for(p[10:])
                if not d or not isinstance(b, dict) or 'W' not in b:
                    return self.send(400, 'Nederīgs modelis', 'text/plain; charset=utf-8')
                mp = os.path.join(d, 'model.json')
                with LOCK:
                    if os.path.exists(mp):
                        shutil.copy2(mp, mp + '.bak')
                    tmp = mp + '.tmp'
                    json.dump(b, open(tmp, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
                    os.replace(tmp, mp)
                threading.Thread(target=rebuild_pages, args=(mp,), daemon=True).start()
                c = load_cfg()
                return self.send(200, {'ok': True, 'drafter': bool(c.get('drafter')) and drafter.after_save(d, b, True, repo_dirs(c))})
            if p == '/api/company':
                n = safe_name(b.get('name'))
                if not n:
                    return self.send(400, 'Ievadi nosaukumu', 'text/plain; charset=utf-8')
                c = load_cfg(); d = os.path.join(c['root'], n); os.makedirs(d, exist_ok=True)
                return self.send(200, {'ok': True, 'key': key_of(d)})
            if p == '/api/company-spec':
                d = path_for(b.get('key', ''))
                if not d:
                    return self.send(404, 'Uzņēmums nav atrasts', 'text/plain; charset=utf-8')
                cs = company_spec(d)
                dn = {k: v['name'] for k, v in default_layers().items()}
                dfl = {k: v['layers'] for k, v in default_layers().items()}
                out, used = [], set()
                for i, k in enumerate((b.get('sets') or [])[:12]):
                    sid = re.sub(r'[^a-z0-9_-]', '', str(k.get('id') or '').lower())[:24] or f'k{i + 1}'
                    while sid in used: sid += 'x'
                    used.add(sid)
                    nm = {a: str(v).strip()[:80] for a, v in (k.get('piragi_names') or {}).items() if a in SPEC_KEYS and str(v).strip() and str(v).strip() != dn.get(a)}
                    L = {a: v for a, v in clean_layers(k.get('piragi_layers')).items() if v != dfl.get(a)}   # glabā tikai atšķirīgos
                    out.append({'id': sid, 'nosaukums': str(k.get('nosaukums') or '').strip()[:40] or f'Komplekts {i + 1}', 'piragi_layers': L, 'piragi_names': nm})
                if not out:
                    return self.send(400, 'Vajag vismaz vienu komplektu', 'text/plain; charset=utf-8')
                cs['komplekti'] = out
                cs['aktivs'] = b.get('active') if b.get('active') in used else out[0]['id']
                ac = next(k for k in out if k['id'] == cs['aktivs'])   # vecais formāts = aktīvais komplekts
                for key, f in (('piragi_layers', 'piragi_layers'), ('piragi_names', 'piragi_names')):
                    if ac[f]: cs[key] = ac[f]
                    else: cs.pop(key, None)
                cs['specifikacija_apstiprinata'] = True
                json.dump(cs, open(os.path.join(d, 'uznemums.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
                return self.send(200, {'ok': True})
            if p == '/api/claude-uzdevums':   # "Veidot ar Claude": saglabā zināmos datus uzdevuma failā un sagatavo tekstu Claude
                c = load_cfg(); cos = companies(c); co = b.get('company') or ''
                if co not in cos:
                    return self.send(400, 'Nav tāda uzņēmuma.', 'text/plain; charset=utf-8')
                ks = pick_any(cos, co, b.get('komplekts'))
                lab = {'garums': 'garums, mm', 'platums': 'platums, mm', 'augstums': 'kores augstums, mm', 'slipums': 'jumta slīpums, °', 'dzega': 'dzegas augstums, mm', 'nosaukums': 'modeļa nosaukums', 'id': 'ID',
                       'mansards': 'mansards (ja/ne)', 'pamati': 'pamati', 'tonis': 'fasādes tonis', 'veids': 'projekta veids (maja/pamati)'}
                zin = {k: b[k] for k in lab if b.get(k) not in (None, '')}
                note = str(b.get('piezimes') or '').strip()[:4000]
                d = os.path.join(cos[co], '_claude_uzdevumi'); os.makedirs(d, exist_ok=True)
                fp = os.path.join(d, time.strftime('%Y%m%d-%H%M%S') + '_' + (safe_name(b.get('nosaukums')) or 'projekts') + '.json')
                json.dump({'uznemums': co, 'piragu_komplekts': ks['nosaukums'], 'piragu_komplekta_id': ks['id'], 'zinams': zin, 'piezimes': note, 'statuss': 'jauns', 'fona_generesana': bool(b.get('veids') != 'pamati' and b.get('garums') and b.get('platums'))}, open(fp, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
                auto = bool(b.get('veids') != 'pamati' and b.get('garums') and b.get('platums'))
                if auto:   # ir garums+platums: projekts ģenerējas fonā, kamēr čats paliek labojumiem
                    def _gen(bb=dict(b, veids='maja'), out=os.path.splitext(fp)[0] + '.rezultats.txt'):
                        try:
                            res = 'Gatavs: ' + str(path_for(new_project(bb)))
                        except Exception as e:
                            res = 'Neizdevās: ' + str(e)
                        open(out, 'w', encoding='utf-8').write(res)
                    threading.Thread(target=_gen, daemon=True).start()
                launched = launch_claude_terminal(fp, cos[co], auto)
                rows = ''.join(f'- {lab[k]}: {v}\n' for k, v in zin.items()) or '- izmēri un citi dati vēl nav zināmi\n'
                prompt = (f'Izveido jaunu SBE projektu uzņēmumam "{co}", pīrāgu komplekts "{ks["nosaukums"]}".\n\nZināms par projektu:\n{rows}' + (f'\nPiezīmes:\n{note}\n' if note else '') +
                          f'\nTrūkstošos izmērus un lēmumus pieņem pats pēc saprātīga pieņēmuma (norādi pieņēmumus), jautājumus neuzdod. Izmanto SBE Architect botu (/sbe-arhitekts), projektu izveido uzņēmuma mapē un atver redaktorā. Uzdevuma fails: {fp}')
                return self.send(200, {'ok': True, 'path': fp, 'prompt': prompt, 'chat': c.get('claude_url') or CLAUDE_URL, 'launched': launched})
            if p == '/api/new':
                return self.send(200, {'key': new_project(b)})
            if p == '/api/open':
                d = path_for(b.get('key', ''))
                if not d:
                    return self.send(404, 'Mape nav atrasta', 'text/plain; charset=utf-8')
                open_folder(d); return self.send(200, {'ok': True})
            self.send(404, 'Nav', 'text/plain; charset=utf-8')
        except ValueError as e:
            self.send(400, str(e), 'text/plain; charset=utf-8')
        except Exception as e:
            self.send(500, str(e), 'text/plain; charset=utf-8')


def running():
    import urllib.request
    try:
        return urllib.request.urlopen(f'http://127.0.0.1:{PORT}/api/ping', timeout=1).status == 200
    except Exception:
        return False


def open_window():
    url = f'http://127.0.0.1:{PORT}/'
    for b in (r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe', r'C:\Program Files\Microsoft\Edge\Application\msedge.exe',
              r'C:\Program Files\Google\Chrome\Application\chrome.exe', os.path.expandvars(r'%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe')):
        if os.path.exists(b):
            subprocess.Popen([b, '--app=' + url, '--window-size=1440,900']); return
    webbrowser.open(url)


def main():
    if running():
        open_window(); return
    srv = ThreadingHTTPServer(('127.0.0.1', PORT), H)
    if '--bez-loga' not in sys.argv:
        threading.Timer(0.4, open_window).start()
    srv.serve_forever()


if __name__ == '__main__':
    main()
