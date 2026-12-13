#!/usr/bin/env node
// Kopīgs testu palaidējs: JS sintakse + rules_check.py + Playwright testi (tests/t*.js)
// Lietošana: node tests/run_all.js [--fast] [filtrs...]
const { execFileSync } = require('child_process');
const fs = require('fs'), path = require('path');

const ROOT = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const fast = args.includes('--fast');
const filters = args.filter(a => !a.startsWith('--'));
const py = process.platform === 'win32' ? 'python' : 'python3';

const JS_FILES = [
  'bot/sablons/sbe/plani/cad.js',
  'bot/sablons/sbe/plani/ar.js',
  'bot/sablons/mm-sheet.js',
  'bot/sablons/redaktors/iframe.js',
  'bot/sablons/redaktors/viz3d.js',
  'bot/sablons/redaktors/razosana.js',
  'bot/sablons/redaktors/preflight.js',
  'bot/sablons/redaktors/eksperts.js',
  'bot/sablons/redaktors/saskarne.js',
];

let failed = 0, passed = 0;
function step(name, cmd, argv) {
  const t0 = Date.now();
  try {
    execFileSync(cmd, argv, { cwd: ROOT, stdio: 'pipe', env: Object.assign({}, process.env, { PYTHONIOENCODING: 'utf-8' }) });
    passed++;
    console.log(`OK    ${name} (${Date.now() - t0} ms)`);
  } catch (e) {
    failed++;
    console.log(`FAIL  ${name} (${Date.now() - t0} ms)`);
    const out = ((e.stdout || '') + '\n' + (e.stderr || '')).toString().trim();
    if (out) console.log(out.split('\n').slice(-15).map(l => '      ' + l).join('\n'));
  }
}

for (const f of JS_FILES) {
  const fp = path.join(ROOT, f);
  if (fs.existsSync(fp)) step('syntax: ' + f, process.execPath, ['--check', fp]);
}
step('rules_check --visi', py, ['bot/rules_check.py', '--visi']);
step('planner režīmi + eksperts', py, ['tests/planner_rezimi.py']);

if (!fast) {
  let hasPw = false;
  try { require('playwright'); hasPw = true; } catch (_) { try { require('/opt/node22/lib/node_modules/playwright'); hasPw = true; } catch (_) {} }
  if (!hasPw) {
    console.log('SKIP  Playwright testi (playwright modulis nav instalēts lokāli)');
  } else {
    const tests = fs.readdirSync(__dirname)
      .filter(f => /^t\d+.*\.js$/.test(f))
      .sort((a, b) => parseInt(a.slice(1), 10) - parseInt(b.slice(1), 10))
      .filter(f => !filters.length || filters.some(q => f.includes(q)));
    for (const t of tests) step(t, process.execPath, [path.join(__dirname, t)]);
  }
}

console.log(`\nKopā: ${passed} OK, ${failed} kļūdas`);
process.exit(failed ? 1 : 0);
