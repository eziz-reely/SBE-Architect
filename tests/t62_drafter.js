// DRAFTER.lv: poga arhīvā savieno ar krātuvi; "Saglabāt" redaktorā nosūta lapā esošu projektu, citus nē; kļūda netraucē saglabāt.
const { chromium } = (() => { try { return require('playwright'); } catch (_) { return require('/opt/node22/lib/node_modules/playwright'); } })();
const { execFileSync, spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), PY = process.platform === 'win32' ? 'python' : 'python3', PORT = '8762';
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'drafter-')), git = (...a) => execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const ok = (c, t) => { if (!c) throw new Error(t); console.log('OK', t); };
(async () => {
  const home = path.join(T, 'home'), bare = path.join(T, 'lapa.git'), seed = path.join(T, 'seed'), dir = path.join(T, 'kopija'), co = path.join(T, 'arhivs', 'Firma');
  fs.mkdirSync(home); fs.mkdirSync(path.join(seed, 'modeli/saule'), { recursive: true });
  const src = path.join(ROOT, 'MĀJAS/100m2/MM-100-01/model.json'), m = JSON.parse(fs.readFileSync(src));
  for (const id of ['MM-100-01', 'MM-100-02']) { fs.mkdirSync(path.join(co, id), { recursive: true }); fs.writeFileSync(path.join(co, id, 'model.json'), JSON.stringify({ ...m, id })); }
  fs.writeFileSync(path.join(seed, 'projekti.json'), JSON.stringify({ modeli: { saule: { id: 'MM-100-01' } } })); fs.writeFileSync(path.join(seed, 'modeli/saule/model.json'), '{}');
  git('init', '-q', '-b', 'main', seed); git('-C', seed, 'add', '-A'); git('-C', seed, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'sākums'); git('clone', '-q', '--bare', seed, bare);
  fs.writeFileSync(path.join(home, '.sbe-arhivs.json'), JSON.stringify({ root: path.join(T, 'arhivs'), companies: {} }));
  const app = spawn(PY, ['bot/app.py', '--konsole'], { cwd: ROOT, stdio: 'ignore', env: { ...process.env, HOME: home, USERPROFILE: home, SBE_PORT: PORT, DRAFTER_URL: bare, DRAFTER_DIR: dir, PYTHONIOENCODING: 'utf-8', BROWSER: 'true' } });
  const U = 'http://127.0.0.1:' + PORT, n = () => +git('-C', bare, 'rev-list', '--count', 'main'), b = await chromium.launch();
  try {
    for (let i = 0; i < 60; i++) { try { if ((await fetch(U + '/api/ping')).ok) break; } catch (_) {} await new Promise(r => setTimeout(r, 200)); }
    const p = await b.newPage(); await p.goto(U + '/');
    const P = (await (await fetch(U + '/api/projects')).json()).projects, key = id => (P.find(q => q.id === id) || {}).key;
    const save = async id => { await p.goto(U + '/edit/' + key(id)); await p.waitForFunction(() => { const s = document.getElementById('bSave'); return s && !s.disabled; }, null, { timeout: 30000 }); await p.evaluate(() => document.getElementById('bSave').click()); };
    const st = re => p.waitForFunction(r => new RegExp(r).test(document.getElementById('status').textContent), re, { timeout: 30000 });
    await save('MM-100-01'); await st('^Saglabāts \\d'); await p.waitForTimeout(800); ok(n() === 1, 'nesavienots: nekas netiek sūtīts');
    await p.goto(U + '/'); await p.click('#bDr'); await p.waitForFunction(() => /savienots$/.test(document.getElementById('bDr').textContent)); ok(true, 'poga savieno');
    await save('MM-100-01'); await st('nosūtīts uz DRAFTER'); ok(n() === 2 && JSON.parse(git('-C', bare, 'show', 'main:modeli/saule/model.json')).id === 'MM-100-01', 'saglabāts plāns ir krātuvē');
    await save('MM-100-02'); await st('^Saglabāts \\d'); await p.waitForTimeout(1500); ok(n() === 2, 'projekts, kura nav lapā, netiek sūtīts');
    git('-C', seed, 'pull', '-q', bare, 'main'); fs.writeFileSync(path.join(seed, 'site.txt'), 'x'); git('-C', seed, 'add', '-A'); git('-C', seed, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'lapa atjaunota'); git('-C', seed, 'push', '-q', bare, 'main');
    const f = path.join(co, 'MM-100-01', 'model.json'), z = JSON.parse(fs.readFileSync(f)); z.nosaukums = 'Tests 2'; fs.writeFileSync(f, JSON.stringify(z));
    await save('MM-100-01'); await st('nosūtīts uz DRAFTER'); ok(n() === 4, 'pēc GitHub izmaiņām nosūta virsū');
    fs.renameSync(bare, bare + 'x'); z.nosaukums = 'Tests 3'; fs.writeFileSync(f, JSON.stringify(z));
    await save('MM-100-01'); await st('neaizgāja'); ok(JSON.parse(fs.readFileSync(f)).nosaukums === 'Tests 3', 'bez savienojuma plāns datorā tomēr saglabājas');
  } finally { await b.close(); app.kill(); fs.rmSync(T, { recursive: true, force: true }); }
})().catch(e => { console.error('KĻŪDA', e.message); process.exit(1); });
