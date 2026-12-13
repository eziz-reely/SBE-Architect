"""Plānotāja režīmi (taupiba / standarts / komforts): katrs dod derīgus plānus (rules_check 0/0), eksperta vērtējumu
un režīms tiešām maina telpu izmērus (komfortā guļamistabas lielākas nekā taupībā). Lietošana: python tests/planner_rezimi.py"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'bot'))
import planner, eksperts  # noqa: E402

fails = 0


def ok(c, name, extra=''):
    global fails
    fails += 0 if c else 1
    print(('OK    ' if c else 'KĻŪDA ') + name + (f'  {extra}' if extra else ''))


bed = {}
for rz in ('taupiba', 'standarts', 'komforts'):
    vs, rej, kl = planner.plan(9340, 6420, 4500, 2, 1, ('II',), False, 2, 2200, None, rz)
    ok(len(vs) > 0, f'{rz}: ir varianti', len(vs))
    if not vs:
        continue
    p = vs[0]['_planner']
    ok(p['rules_check']['kludas'] == 0 and p['rules_check']['bridinajumi'] == 0, f'{rz}: rules_check 0/0')
    ok(p.get('rezims') == rz and 0 <= p['eksperts']['punkti'] <= 100, f'{rz}: eksperta vērtējums', p['eksperts']['kopsavilkums'])
    ok([m['_planner']['kopvertejums'] for m in vs] == sorted(m['_planner']['kopvertejums'] for m in vs), f'{rz}: sakārtoti pēc kopvērtējuma')
    bed[rz] = max(r['m2'] for r in p['telpas'] if r['n'].startswith('Guļ'))
if len(bed) == 3:
    ok(bed['taupiba'] < bed['komforts'], 'komfortā galvenā guļamistaba lielāka nekā taupībā', bed)
ok(planner.SIZE['lidz60']['bed'][0] == 9.5 and planner.DAYLIGHT == 1 / 8, 'pēc plan() moduļa lielumi atjaunoti')
# eksperts uz visiem repo modeļiem visos režīmos
import glob, json  # noqa: E402
for f in sorted(glob.glob(os.path.join(eksperts.MAJAS, '*', '*', 'model.json'))):
    m = json.load(open(f, encoding='utf-8'))
    for rz in eksperts.REZIMI:
        a = eksperts.analize(m, rz)
        if not (0 <= a['punkti'] <= 100 and len(a['kategorijas']) == 7):
            ok(False, f'eksperts {os.path.relpath(f, eksperts.MAJAS)} {rz}')
ok(True, 'eksperts visiem MĀJAS modeļiem')
print(f'\n{fails} kļūdas' if fails else '\nViss kārtībā')
sys.exit(1 if fails else 0)
