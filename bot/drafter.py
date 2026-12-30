"""DRAFTER.lv mājaslapa: ja saglabātais projekts ir mājaslapā, tā model.json aiziet uz privāto krātuvi eziz-reely/drafter-lv.
Krātuvē GitHub pats pārtaisa bildes, platības un lapu. Šeit tikai: vietējā kopija (~/.drafter-lv), iekopē, commit, push.

Izslēgts, kamēr projektu arhīvā nav nospiesta poga "DRAFTER.lv" (iestatījumos drafter: true). Saglabāšanu nekad neaptur."""
import json, os, shutil, subprocess, threading, time

URL = os.environ.get('DRAFTER_URL') or 'https://github.com/eziz-reely/drafter-lv.git'
DIR = os.environ.get('DRAFTER_DIR') or os.path.join(os.path.expanduser('~'), '.drafter-lv')
LOCK = threading.Lock()
STATE = {}   # projekta mape -> {'st': 'suta' | 'ok' | 'kluda', 'txt': ...}


def git(*a, timeout=90, cwd=None):
    try:
        r = subprocess.run(['git', '-C', cwd or DIR] + list(a), capture_output=True, text=True, encoding='utf-8', errors='replace', timeout=timeout,
                           stdin=subprocess.DEVNULL, env=dict(os.environ, GIT_TERMINAL_PROMPT='0'), creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
    except FileNotFoundError:
        raise RuntimeError('Git nav atrasts (jāuzinstalē Git for Windows).')
    except subprocess.TimeoutExpired:
        raise RuntimeError('GitHub neatbild (nav interneta vai nav pabeigta pieslēgšanās).')
    if r.returncode:
        raise RuntimeError((r.stderr or r.stdout or 'git kļūda').strip()[-300:])
    return (r.stdout or '').strip()


def connected():
    return os.path.isdir(os.path.join(DIR, '.git'))


def _pull():
    """Vietējā kopija = GitHub versija. Nenosūtītu commit (piem. nebija interneta) patur un pārliek virsū."""
    git('fetch', '--quiet', 'origin', 'main')
    try:
        git('rebase', '--quiet', 'origin/main')
    except RuntimeError:
        try: git('rebase', '--abort')
        except RuntimeError: pass
        raise


def connect():
    """Pirmā reize: noklonē krātuvi. GitHub pieslēgšanās logu, ja vajag, atver Git for Windows pats."""
    with LOCK:
        if connected():
            _pull()
        else:
            git('clone', '--quiet', URL, DIR, timeout=300, cwd=os.path.expanduser('~'))
        git('push', '--dry-run', '--quiet', 'origin', 'HEAD:main', timeout=300)   # vai drīkst rakstīt
    return projects()


def projects():
    """{lapas atslēga: modeļa id}"""
    try:
        P = json.load(open(os.path.join(DIR, 'projekti.json'), encoding='utf-8'))['modeli']
        return {k: v['id'] for k, v in P.items()}
    except Exception:
        return {}


def slot(pdir, mid, repo_dirs=()):
    """Lapas atslēga šim projektam vai None. Ja tāds pats id ir arī programmas repo MĀJAS mapē un tā ir piesaistīta arhīvam, der tikai tas."""
    k = next((k for k, i in projects().items() if i == mid), None)
    if k:
        me = os.path.normcase(os.path.abspath(pdir))
        same = [os.path.normcase(os.path.abspath(d)) for d in repo_dirs if os.path.basename(d) == mid]
        if same and me not in same:
            return None
    return k


def _send(pdir, slotk, data, name):
    try:
        with LOCK:
            _pull()
            fp = os.path.join(DIR, 'modeli', slotk, 'model.json')
            os.makedirs(os.path.dirname(fp), exist_ok=True)
            with open(fp, 'w', encoding='utf-8', newline='\n') as f:
                f.write(data)
            git('add', '--', fp)
            if git('status', '--porcelain', '--', fp):
                git('-c', 'user.name=SBE redaktors', '-c', 'user.email=redaktors@users.noreply.github.com', 'commit', '--quiet', '-m', f'Plāns no redaktora: {name}', '--', fp)
            if git('rev-list', '--count', 'origin/main..HEAD') == '0':
                STATE[pdir] = {'st': 'ok', 'txt': 'Mājaslapā jau ir šī versija.'}
                return
            for i in range(3):   # pa vidu lapu var būt atjaunojis GitHub
                try:
                    git('push', '--quiet', 'origin', 'HEAD:main'); break
                except RuntimeError:
                    if i == 2: raise
                    time.sleep(2); _pull()
        STATE[pdir] = {'st': 'ok', 'txt': 'Plāns nosūtīts uz DRAFTER.lv, lapa atjaunosies pēc dažām minūtēm.'}
    except Exception as e:
        STATE[pdir] = {'st': 'kluda', 'txt': 'Uz mājaslapu neaizgāja (projekts datorā ir saglabāts): ' + str(e)[-220:]}


def after_save(pdir, m, enabled, repo_dirs=()):
    """Izsauc pēc model.json saglabāšanas. True, ja projekts ir mājaslapā un nosūtīšana sākta."""
    try:
        if not enabled or not connected():
            return False
        k = slot(pdir, m.get('id'), repo_dirs)
        if not k:
            return False
        STATE[pdir] = {'st': 'suta', 'txt': 'Sūta uz DRAFTER.lv…'}
        threading.Thread(target=_send, args=(pdir, k, json.dumps(m, ensure_ascii=False, indent=1), m['id']), daemon=True).start()
        return True
    except Exception:
        return False
