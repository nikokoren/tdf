import sys,os,re; sys.path.insert(0,'/tmp')
import rd7 as r
from rd7 import facts,F,R,POD,WON,hm,mn,five,qr
from place import place
from wkdata import WIND,TITLE,arrow
css=re.search(r'<style>.*?</style>',open('/home/claude/tdf2push/recipe/quadrant.liquid').read(),re.S).group(0)
K='x'; up=lambda:K.endswith('p'); big=lambda:K[0]=='x'
LB='label lg:label--xlarge'; XS='value value--xsmall lg:value--small'; SM='value value--small lg:value--base'
CH=lambda:{'x':2.5,'og':2.05,'xp':3.45,'op':3.5}[K]
TL='<span style="font-size:.62em;vertical-align:.14em;margin-right:.06em">~</span>'
def head(count,day,title,pos=0,tot=0,over='WORLD TOUR'):
    dots=''.join(f'<i{" class=fr-on" if i==pos else ""}></i>' for i in range(1,tot+1))
    return f'''<div class="flex flex--row flex--between flex--bottom gap--small flex-none"><div><div class="fr-count value value--small lg:value--base">{count}</div><div class="fr-sub fr-nar {LB}">{day}</div></div><div class="fr-where text--right"><div class="fr-clip fr-series fr-nar label lg:label--xlarge lg:portrait:label--large portrait:label--small">{over}</div><div class="fr-title fr-clip value {"value--xsmall lg:value--small" if len(title)>(12 if up() else 16) else "value--small lg:value--base"}">{title}</div></div></div><div class="fr-dots flex flex--row flex--center flex-none">{dots}</div>'''
def cap(a,b): return f'<div class="fr-cap flex flex--row flex--between gap--small flex-none"><span class="fr-accent fr-nar {LB}">{a}</span><span class="fr-sub fr-nar {LB}">{b}</span></div>'
def foot(*p):
    c='value value--xsmall lg:value--base lg:portrait:value--small' if not (up() and p[0][0]=='START') else LB+' fr-nar'
    return '<div class="fr-starts flex flex--row flex--between flex--bottom gap--small flex-none">'+''.join(f'<div class="flex flex--row flex--bottom gap--none {c}"><span class="fr-sub">{a}</span><span style="margin-left:.3em">{b}</span></div>' for a,b in p)+'</div>'
def page(h,b,f=''): return f'{h}<div class="fr-mid grow flex flex--col flex--stretch-x" style="min-height:0;gap:1.5cqh;padding-block:{"1.5cqh" if f else "1.5cqh 0"}">{b}</div>{f}'
def scale():
    return f'<div class="fr-nar {LB}" style="flex:none;margin:0;position:relative;height:1.35em;line-height:1.35em;border-top:2px solid var(--muted)"><span style="position:absolute;left:0">40 KM TO GO</span>'+''.join(f'<span style="position:absolute;left:{(40-g)/40*100}%;transform:translateX(-50%)">{g}</span>' for g in (20,10))+'<span style="position:absolute;right:0">0</span></div>'
def graph(race,cat,now=None,ph=None):
    f,t,pts,e=facts(race,cat);ch=CH();lo=min(e);rng=max(max(e)-lo,60);ph=ph or (82 if up() else 66)
    def gain(g):
        i=round((40-g)/.4);return max(e[max(i-1,0):i+2])-min(e[max(i-8,0):i+1])
    nxt=next(((n,g) for n,g in pts if t(g)>=now),None) if now and now>=t(40) else None
    got=place(pts,lambda g:(40-g)/40*100,lambda n:len(n)*ch+2.2+(1.4*ch if nxt and n==nxt[0] else 0),gain,nxt and nxt[0])
    lab=''
    for n,g,a,s in got:
        c='color:#888' if now and t(g)<now else ''
        side=f'left:{a:.2f}%;border-left:2px solid #aaa;padding-left:.3em' if s=='R' else f'right:{100-a:.2f}%;border-right:2px solid #aaa;padding-right:.3em'
        nm=f'<span style="background:#fff;color:#000;padding:0 .25em">{n.upper()}</span>' if nxt==(n,g) else n.upper()
        lab+=f'<div class="fr-nar {LB}" style="margin:0;position:absolute;{side};top:0;bottom:0;line-height:1.1;white-space:nowrap;{c}">{nm}</div>'
    y=lambda v:100-(v-lo+rng*.1)/(rng*1.12)*100
    done=0 if not now or now<t(40) else min((now-t(40))/(t(0)-t(40)),1);k=round(done*100)
    P=lambda a,b,c:f'<path d="M{a*10} 100 '+' '.join(f'L{i*10} {y(e[i]):.1f}' for i in range(a,b+1))+f' L{b*10} 100Z" fill="{c}"/>'
    zig='M-2 -2 '+' '.join(f'L{20 if i%2 else 0} {i*12.5:.1f}' for i in range(9))+' L-2 102Z'
    svg=f'<svg viewBox="0 0 1000 100" preserveAspectRatio="none" style="display:block;width:100%;height:100%">{P(0,k,"#777") if k else ""}{P(k,100,"#fff") if k<100 else ""}<path d="{zig}" fill="#000"/></svg>'
    return f'<div style="flex:1;min-height:0;width:100%;position:relative">{lab}<div style="position:absolute;left:0;right:0;bottom:0;height:{ph}%">{svg}</div></div>'
def block(*x): return f'<div style="flex:1;min-height:0;display:flex;flex-direction:column">{"".join(x)}</div>'
def strip():
    def seg(k,a,b):
        w=(a-b)/40*100;st={'tail':'background:#fff;color:#000','cross':'color:#fff;box-shadow:inset 0 0 0 2px #aaa','head':'background:#777;color:#fff',None:'box-shadow:inset 0 0 0 2px #555;color:#aaa'}[k]
        s={'tail':'TAILWIND','cross':'CROSSWIND','head':'HEADWIND',None:'VARIES'}[k]
        return f'<div style="width:calc({w:.2f}% - 3px);margin-right:3px;{st};display:flex;align-items:center;justify-content:center;gap:.25em;height:100%">{arrow({"tail":0,"cross":-90,"head":180}[k]) if k and w>6 else ""}{s if w>len(s)*CH()+(8 if k else 2) else ""}</div>'
    return f'<div class="fr-nar {LB}" style="flex:none;margin:3px 0;display:flex;height:{"1.9em" if not up() else "2em"}">{"".join(seg(*s) for s in WIND)}</div>'
def who(race,cat): f=F[race,cat];return foot(('START',f['start']),('FINISH',TL+f['finish']))
mix=lambda race:foot(('MEN',F[race,'men']['start']),('WOMEN',F[race,'women']['start']))
T='<svg viewBox="0 0 10 10" style="width:.62em;height:.62em"><path d="M0 10L5 0l5 10z" fill="#fff"/></svg>';Q='<svg viewBox="0 0 10 10" style="width:.52em;height:.52em"><path d="M0 0h10v10H0z" fill="#aaa"/></svg>'
def whole(race,cat):
    e=R[race,cat].get('fine')
    if not e: return f'<div class="fr-nar fr-sub {LB}" style="height:100%;display:flex;align-items:center;margin:0">ROUTE PROFILE TBC</div>'
    n=300;e=[e[min(round(i/n*(len(e)-1)),len(e)-1)] for i in range(n+1)];lo,hi=min(e),max(e);y=lambda v:100-(v-lo+(hi-lo)*.06)/((hi-lo)*1.1)*100
    return '<svg viewBox="0 0 1000 100" preserveAspectRatio="none" style="display:block;width:100%;height:100%"><path d="M0 100 '+' '.join(f'L{i/n*1000:.1f} {y(v):.1f}' for i,v in enumerate(e))+' L1000 100Z" fill="#fff"/></svg>'
def counts(race,cat,c):
    f=F[race,cat];return f'<div class="fr-nar {c}" style="margin:0;display:flex;gap:.7em;white-space:nowrap">'+(f"<span>{T} {len(f['climbs'])} CLIMBS</span>" if f['climbs'] else '')+(f"<span class=fr-sub>{Q} {len(f['sectors'])} {'COBBLES' if f['surface']=='cobbles' else f['surface'].upper()}</span>" if f['sectors'] else '')+'</div>'
def course(race,cats,day,title):
    two=len(cats)>1;tot=4 if two else 3;rows=''
    for c in cats:
        km=f"{F[race,c]['km']:g} KM";pr=whole(race,c)
        box=f'<div style="flex:1;min-width:0;min-height:0;align-self:stretch{";border-bottom:2px solid var(--muted)" if "<svg" in pr else ""}">{pr}</div>' if pr else ''
        if two and not up(): rows+=f'<div style="flex:1;min-height:0;display:flex;align-items:center;gap:3cqw"><div style="flex:none;width:30%"><div class="fr-nar fr-sub {LB}">{c.upper()}</div><div class="fr-nar {SM}" style="margin:0">{km}</div></div>{box or counts(race,c,XS)}</div>'
        elif two: rows+=f'<div style="flex:1;min-height:0;display:flex;flex-direction:column;gap:.8cqh"><div style="flex:none" class="flex flex--row flex--between flex--bottom"><span class="fr-nar {LB}">{c.upper()}</span><span class="fr-nar fr-sub {LB}">{km}</span></div>{box or block(counts(race,c,LB),"")}{counts(race,c,LB) if pr else ""}</div>'
        elif '<svg' not in pr:
            f=F[race,c];L=[f"{len(f['climbs'])} CLIMBS"]*bool(f['climbs'])+[f"{len(f['sectors'])} {'COBBLE' if f['surface']=='cobbles' else f['surface'].upper()} SECTORS"]*bool(f['sectors'])
            rows+=cap('COURSE',km)+f'<div style="flex:1;min-height:0;display:flex;flex-direction:column;justify-content:space-evenly"><div>'+''.join(f'<div class="fr-nar value {HS[K]}" style="margin:0">{l}</div>' for l in L)+f'</div><div class="fr-nar fr-sub {LB}">ROUTE PROFILE TBC</div></div>'
        else: rows+=cap('COURSE',km)+(f'<div style="flex:1;min-height:0;display:flex;flex-direction:column">{box}</div>' if pr else '')+f'<div style="{"flex:none" if pr else "margin-block:auto"}">{counts(race,c,(XS if K!="op" else LB) if pr else XS)}</div>'
    return page(head('IN 7 DAYS',day,title,1,tot),rows,mix(race) if two else who(race,cats[0]))
def finale(race,cat,tot,day,title):
    f,t,pts,e=facts(race,cat);k='CLIMBS' if f['climbs'] else 'SECTORS'
    return page(head('IN 7 DAYS',day,title,3 if cat=='women' and tot==4 else 2,tot),cap('FINALE'+(' · '+cat.upper() if tot==4 else ''),f'{len(pts)} {k}')+block(graph(race,cat),scale()),who(race,cat))
HS={'x':'lg:value--large','og':'value--base','xp':'lg:value--base','op':'value--small'}
def forecast(race,cat,tot,day,title):
    hero=f'<div style="flex:none"><div class="fr-accent fr-nar value {HS[K]}" style="margin:0">LIKELY TAILWIND</div><div class="value value--xsmall lg:value--small" style="margin:0">{"SW 30 km/h · 75% rain"}</div></div>'
    b=hero+(block(graph(race,cat),scale()) if up() else '')
    c=cap('FORECAST'+(' · '+cat.upper() if tot==4 else ''),('FROM' if up() else 'LAST 40 KM FROM')+f' ~{hm(five(facts(race,cat)[1](40)))}')
    if not up(): b=f'<div style="flex:1;min-height:0;display:flex;flex-direction:column;justify-content:space-evenly">{b}</div>'
    return page(head('TOMORROW',day,title,3 if cat=='women' and tot==4 else 2,tot),c+b,who(race,cat))
SUR=lambda n:{'MATHIEU VAN DER POEL':'VAN DER POEL','TIM VAN DIJKE':'VAN DIJKE'}.get(n,n.split(' ',1)[1])
def podium(cat,two):
    rows=''.join(f'<div class="fr-who flex flex--row gap--none {XS if two or K!="og" else SM}"><span class="fr-nar fr-no fr-accent flex-none">{i}</span><span class="fr-nar fr-clip grow">{SUR(n) if two or up() else n}</span>{"" if two else f"<span class=\'fr-nar fr-sub flex-none\'>{g}</span>"}</div>' for i,(n,g) in enumerate(POD[cat],1))
    return f'<div class="grow flex flex--col flex--stretch-x flex--evenly gap--none">{rows}</div>'
def cells(*c): return f'<div class="fr-cells grow flex flex--row flex--stretch-y portrait:flex--col portrait:flex--stretch-x">'+''.join(f'<div class="fr-cell grow basis--0 flex flex--col flex--stretch-x gap--none">{x}</div>' for x in c)+'</div>'
def last(cats,day,title):
    two=len(cats)>1
    if two: return head('IN 7 DAYS',day,title,4,4,'LAST YEAR’S PODIUM')+cells(*(cap(c.upper(),WON[c])+podium(c,True) for c in cats))+foot(('MEN','TBC'),('WOMEN','TBC'))
    return page(head('IN 7 DAYS',day,title,3,3,'LAST YEAR’S PODIUM'),cap('PODIUM',WON[cats[0]])+podium(cats[0],False),foot(('START','TBC'),('FINISH','TBC')))
def moment(race,cat,now):
    f,t,pts,e=facts(race,cat)
    if now<t(40): return 'LAST 40 KM FROM',TL+hm(five(t(40)))
    n=next(((n,g) for n,g in pts if t(g)>=now),None)
    return ('NEXT: '+n[0].upper(),TL+hm(t(n[1]))) if n else ('FINISH',TL+f['finish'])
def cell(race,cat,now,st):
    f=F[race,cat]
    if st=='hidden': return cap(cat.upper(),'FINISHED')+f'<div class="fr-main2 grow flex flex--{"row" if K=="xp" else "col"} flex--center-y flex--center-x" style="gap:{"5cqw" if K=="xp" else "1px" if K=="op" else "1cqh"};{"justify-content:center" if K=="xp" else ""}"><img class="fr-code" {'style="width:calc(245px/1.8);height:calc(245px/1.8)"' if K=="xp" else 'style="margin-top:-5px"' if K=="op" else ""} src="{qr[0 if cat=="men" else 1]}"><div class="fr-nar fr-accent {LB if K!="xp" else XS}" style="margin:0;line-height:1.1">UNLOCK{"<br>" if K=="xp" else " "}RESULTS</div></div>'
    if st=='show': return cap(cat.upper(),WON[cat])+podium(cat,True)
    a,b=moment(race,cat,now);pre=now<mn(f['start'])
    return cap(cat.upper(),f"START {f['start']}" if pre else 'UNDERWAY')+f'<div class="fr-main2 grow flex flex--col flex--center-y flex--center-x gap--none"><div class="fr-nar fr-sub {LB}">{a}</div><div class="fr-nar value value--large lg:value--xlarge lg:portrait:value--xlarge portrait:value--large" style="margin:0">{b}</div>'+(f'<div class="fr-nar {LB}" style="margin-top:1cqh"><span class="fr-sub">FINISH</span> ~{f["finish"]}</div>' if a!='FINISH' else '')+'</div>'
def one(race,cat,now,st):
    f=F[race,cat]
    if st=='hidden': return cells(f'<div class="fr-main2 grow flex flex--row flex--between gap--medium portrait:flex--col"><div><div class="fr-nar fr-accent value value--small lg:value--large">FINISHED</div><div class="fr-nar fr-accent value value--xsmall lg:value--small">SCAN TO{" " if up() else "<br>"}UNLOCK RESULT</div></div><img class="fr-code fr-one" src="{qr[0]}"></div>')
    if st=='show': return page('',cap('PODIUM',WON[cat])+podium(cat,False))
    a,b=moment(race,cat,now);pre=now<mn(f['start'])
    hero=f'<div style="flex:none;display:flex;justify-content:space-between;align-items:flex-end"><div><div class="fr-nar fr-sub {LB}">{a}</div><div class="fr-nar value value--base lg:value--large" style="margin:0;line-height:1">{b}</div></div><div class="text--right"><div class="fr-nar fr-sub {LB}">{"START" if pre else "FINISH"}</div><div class="fr-nar value value--{"xsmall" if K=="op" else "small"} lg:value--base" style="margin:0;line-height:1">{f["start"] if pre else TL+f["finish"]}</div></div></div>'
    return page('',hero+block(graph(race,cat,now),scale()))
def doc(h): return f'<!doctype html><meta charset=utf-8><link rel=stylesheet href="file:///tmp/tr.css"><body class="trmnl"><div class="screen screen--{r.S[K]}"><div class="mashup mashup--2x2"><div class="view view--quadrant">{css}<div class="layout layout--col fr p--0 bg--black text--white"><div class="fr-board w--full h--full text--left"><div class="fr-page fr-s fr-quadrant flex flex--col flex--stretch-x gap--none h--full">{h}</div></div></div></div></div></div></body>'
if __name__=='__main__':
    O=sys.argv[1];os.makedirs(O,exist_ok=True);b=['men','women'];o=('SAT 28 FEB',TITLE['Omloop']);y=('SAT 27 FEB',o[1]);s=('SAT 07 MAR',TITLE['Strade'])
    day=lambda d:head('TODAY',*d)
    two=lambda race,d,now,a,c:day(d)+cells(cell(race,'men',mn(now),a),cell(race,'women',mn(now),c))
    for K in sys.argv[2].split(','):
        r.K=K
        for n,h in {'a1course':course('Omloop',b,*o),'a2finale':finale('Omloop','men',4,*o),'a3forecast':forecast('Omloop','men',4,*o),'a4last':last(b,*y),
          'b1course':course('Omloop',['men'],*o),'b1nofile':course('Omloop',['women'],*o),'b2finale':finale('Omloop','women',3,*o),'b3forecast':forecast('Omloop','men',3,*o),'b4last':last(['men'],*y),
          'c1morning':two('Omloop',o,'08:00','time','time'),'c2racing':two('Omloop',o,'15:24','time','time'),'c3half':two('Omloop',o,'16:20','hidden','time'),'c4hidden':two('Omloop',o,'18:00','hidden','hidden'),'c5results':two('Omloop',o,'18:00','show','show'),
          'd1morning':day(o)+one('Omloop','men',mn('08:00'),'time'),'d2racing':day(o)+one('Omloop','men',mn('15:24'),'time'),'d3hidden':day(o)+one('Omloop','men',0,'hidden'),'d4results':day(o)+one('Omloop','men',0,'show'),
          'z1strade':course('Strade',b,*s),'z2strade':finale('Strade','men',4,*s),'z3strade':two('Strade',s,'15:40','time','hidden'),'z4sanremo':finale('Milano-Sanremo','men',4,'SAT 21 MAR',TITLE['Milano-Sanremo'])}.items():
            open(f'{O}/{n}.quadrant.{K}.html','w').write(doc(h))
