"""Check published climbs, sectors and times against the route before anything is stored.

Every position is the distance to the finish. Nothing is corrected or guessed: a fact that
fails is dropped and reported, and the page does without it.
"""
import json
import re
import sys
from pathlib import Path


def height(fine, togo):
    """Height at a distance to the finish, from heights every 100 metres."""
    return fine[min(max(round(len(fine)-1-togo*10),0),len(fine)-1)]


def summit(fine, togo, reach=.6, rise=20):
    """True when the point is at the top of a climb: near the highest spot around, well above what came before."""
    here = max(height(fine,togo+d/10) for d in range(-2,3))
    around = max(height(fine,togo+d/10) for d in range(int(-reach*10),int(reach*10)+1))
    before = min(height(fine,togo+d/10) for d in range(0,21))
    return here-before>=rise and here>=around-.15*(around-before)


def check(facts, fine):
    """Return accepted facts and the reasons for everything left out."""
    out,problems = {},[]
    for field in ('start','finish'):
        if re.fullmatch(r'([01]\d|2[0-3]):[0-5]\d',facts.get(field) or ''):
            out[field] = facts[field]
        else:
            problems.append(field+' time missing')
    if 'start' in out and 'finish' in out:
        hours = sum(int(v)*w for v,w in zip(out['finish'].split(':'),(1,1/60)))-sum(int(v)*w for v,w in zip(out['start'].split(':'),(1,1/60)))
        if not 33<=facts['km']/hours<=50 if hours>0 else True:
            del out['finish']
            problems.append('finish time does not fit the distance')
    length = (len(fine)-1)/10 if fine else None
    if length and abs(length-facts['km'])>max(.5,facts['km']*.02):
        problems.append('route file has a different length')
        fine = None
    climbs = []
    for name,togo in facts['climbs']:
        if fine and not summit(fine,togo):
            problems.append(f'{name} at {togo} km to go is not a summit on the route')
        else:
            climbs.append([name,togo])
    out['climbs'],out['climbs_checked'] = climbs,bool(fine)
    sectors = facts['sectors']
    order = [s[1] for s in sectors]
    if order!=sorted(order,reverse=True) or any(not 0<t<facts['km'] for t in order):
        problems.append('sectors are out of order')
        sectors = []
    total = sum(s[2] or 0 for s in sectors)
    if sectors and facts.get('announced') and abs(total-facts['announced'])>facts['announced']*.05:
        problems.append(f'sectors add up to {total:.1f} km, announced {facts["announced"]}')
        sectors = []
    out['sectors'] = sectors
    return out,problems


def same_finale(a, b, km=40, slack=.2):
    """Two races share a finale when every climb and sector in it lies at the same distance to go."""
    def inside(f):
        return sorted((name,t) for name,t,*_ in f['climbs']+f['sectors'] if t<=km)
    x,y = inside(a),inside(b)
    return len(x)>=2 and len(x)==len(y) and all(p==q and abs(s-t)<=slack+1e-9 for (p,s),(q,t) in zip(x,y))


if __name__=='__main__':
    facts = json.loads(Path(sys.argv[1]).read_text())
    routes = {(r['race'],r['category']):r for r in json.loads(Path(sys.argv[2]).read_text())}
    for f in facts:
        fine = routes.get((f['race'],f['category']),{}).get('fine')
        out,problems = check(f,fine)
        shared = next((g for g in facts if g['day']==f['day'] and g is not f and same_finale(f,g) and
                       routes.get((g['race'],g['category']),{}).get('fine')),None) if not fine else None
        print(f"{f['race']} {f['category']}: start {out.get('start')}, finish {out.get('finish')}, "
              f"climbs {len(out['climbs'])}/{len(f['climbs'])}{'' if fine or not f['climbs'] else ' unchecked'}, "
              f"sectors {len(out['sectors'])}/{len(f['sectors'])}, "
              f"route {'yes' if fine else 'finale shared with the '+shared['category'] if shared else 'no'}")
        for p in problems: print('   left out:',p)
