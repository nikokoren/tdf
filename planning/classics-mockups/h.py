import sys,os,re; sys.path.insert(0,'/tmp')
import q, rd7 as r
from q import facts,F,R,POD,WON,hm,mn,five,qr,TL,LB,XS,SM,place,WIND,TITLE,arrow,T,Q,moment,whole,counts
css=re.search(r'<style>.*?</style>',open('/home/claude/tdf2push/recipe/half_horizontal.liquid').read(),re.S).group(0)
up=lambda:q.K.endswith('p'); K=lambda:q.K; X=lambda:q.K[0]=='x'
FULL={'x':974,'og':745,'xp':726,'op':439}; frac=[1]
q.CH=lambda:(12 if X() else 7.4)/(FULL[K()]*frac[0])*100
def head(count,day,pos=0,tot=0,title='',over='WORLD TOUR'):
    dots=''.join(f'<i{" class=fr-on" if i==pos else ""}></i>' for i in range(1,tot+1))
    return f'''<div class="flex flex--row flex--between flex--bottom gap--small flex-none"><div><div class="fr-count value value--base lg:value--xlarge">{count}</div><div class="fr-sub fr-nar label label--large lg:title--large">{day}</div></div><div class="fr-where text--right"><div class="fr-clip fr-series fr-nar label label--large lg:title--large">{over}</div><div class="fr-title fr-clip value value--base lg:value--xlarge{" lg:portrait:value--base portrait:value--small" if len(title)>14 else " lg:portrait:value--large"}">{title}</div></div></div><div class="fr-dots flex flex--row flex--center flex-none">{dots}</div>'''
def cap(a,b,w=''): return f'<div class="fr-cap flex flex--row flex--between gap--small flex-none"><span class="fr-accent fr-nar {LB}" {w}>{a}</span><span class="fr-sub fr-nar {LB}">{b}</span></div>'
def foot(*p): return '<div class="fr-starts flex flex--row flex--between flex--bottom gap--small flex-none">'+''.join(f'<div class="flex flex--row flex--bottom gap--none value value--xsmall lg:value--base lg:portrait:value--small"><span class="fr-sub">{a}</span><span style="margin-left:.3em">{b}</span></div>' for a,b in p)+'</div>'
def page(h,b,f=''): return f'{h}<div class="fr-mid grow flex flex--col flex--stretch-x" style="min-height:0;gap:1.5cqh;padding-block:{"1.5cqh" if f else "1.5cqh 0"}">{b}</div>{f}'
def cells(*c,f=''): return f'<div class="fr-cells grow flex flex--row flex--stretch-y" style="min-height:0{";padding-bottom:2.2cqh" if f else ""}">'+''.join(f'<div class="fr-cell grow basis--0 flex flex--col flex--stretch-x gap--none" style="min-width:0">{x}</div>' for x in c)+'</div>'+f
def split(l,rr,w): return f'<div style="flex:1;min-height:0;display:flex;gap:3cqw"><div style="flex:none;width:{w}%;display:flex;flex-direction:column;justify-content:center">{l}</div><div style="flex:1;min-width:0;display:flex;flex-direction:column">{rr}</div></div>'
def scale():
    t=(30,20,10) if FULL[K()]*frac[0]>300*(1.6 if X() else 1) else (20,10) if FULL[K()]*frac[0]>200*(1.6 if X() else 1) else (10,)
    return f'<div class="fr-nar {LB}" style="flex:none;margin:0;position:relative;height:1.3em;line-height:1.3em;border-top:2px solid var(--muted)"><span style="position:absolute;left:0">40 KM TO GO</span>'+''.join(f'<span style="position:absolute;left:{(40-g)/40*100}%;transform:translateX(-50%)">{g}</span>' for g in t)+'<span style="position:absolute;right:0">0</span></div>'
def graph(race,cat,f=1,now=None,ph=None,mini=False):
    frac[0]=f;lb=q.LB;ch=q.CH
    if mini and X(): q.LB='label lg:label--large';q.CH=lambda:10/(FULL[K()]*frac[0])*100
    g=q.graph(race,cat,now,ph);q.LB=lb;q.CH=ch
    return q.block(g,scale())
def strip():
    def seg(k,a,b):
        w=(a-b)/40*100;st={'tail':'background:#fff;color:#000','cross':'color:#fff;box-shadow:inset 0 0 0 2px #aaa','head':'background:#777;color:#fff',None:'box-shadow:inset 0 0 0 2px #555;color:#aaa'}[k]
        s={'tail':'TAILWIND','cross':'CROSSWIND','head':'HEADWIND',None:'VARIES'}[k];px=w/100*FULL[K()]*frac[0];u=12 if X() else 7.4
        return f'<div style="width:calc({w:.2f}% - 3px);margin-right:3px;{st};display:flex;align-items:center;justify-content:center;gap:.4em;height:100%">{arrow({"tail":0,"cross":-90,"head":180}[k]) if k and px>u*2 else ""}{s if px>(len(s)+(5 if k else 1))*u else ""}</div>'
    return f'<div class="fr-nar {LB}" style="flex:none;margin:3px 0;display:flex;height:1.55em">{"".join(seg(*s) for s in WIND)}</div>'
who=lambda race,cat:foot(('START',F[race,cat]['start']),('FINISH',TL+F[race,cat]['finish']))
mix=lambda race:foot(('MEN',F[race,'men']['start']),('WOMEN',F[race,'women']['start']))
BIG='value value--base lg:value--xlarge lg:portrait:value--large'
def sect(f): return 'COBBLE SECTORS' if f['surface']=='cobbles' else f['surface'].upper()+' SECTORS'
def facts2(f): return [f"{len(f['climbs'])} CLIMBS"]*bool(f['climbs'])+[f"{len(f['sectors'])} {sect(f)}"]*bool(f['sectors'])
def icons(f,c): return f'<div class="fr-nar {c}" style="margin:0;display:flex;gap:1em;white-space:nowrap;flex:none">'+(f"<span>{T} {len(f['climbs'])} CLIMBS</span>" if f['climbs'] else '')+(f'<span class="fr-sub">{Q} {len(f["sectors"])} {sect(f)}</span>' if f['sectors'] else '')+'</div>'
def prof(race,c):
    p=whole(race,c);return f'<div style="flex:1;min-height:0;min-width:0;align-self:stretch{";border-bottom:2px solid var(--muted)" if "<svg" in p else ""}">{p}</div>'
def course(race,cats,day):
    two=len(cats)>1;h=lambda b,f:page(head('IN 7 DAYS',day,1,4 if two else 3,TITLE[race]),b,f)
    km=lambda c:f"{F[race,c]['km']:g} KM"
    if two and not up(): return head('IN 7 DAYS',day,1,4,TITLE[race])+cells(*(cap(c.upper(),km(c))+f'<div style="flex:1;min-height:0;display:flex;flex-direction:column;gap:.8cqh;padding-top:.8cqh">{prof(race,c)}{icons(F[race,c],LB)}</div>' for c in cats),f=mix(race))
    if two: return h(''.join(f'<div style="flex:1;min-height:0;display:flex;flex-direction:column;gap:.6cqh">{cap(c.upper(),km(c))}{prof(race,c)}{icons(F[race,c],LB)}</div>' for c in cats),mix(race))
    c=cats[0];f=F[race,c]
    L=f'<div class="fr-nar fr-accent {LB}">COURSE</div><div class="fr-nar {BIG}" style="margin:0">{km(c)}</div>'+''.join(f'<div class="fr-nar {LB}">{l}</div>' for l in facts2(f))
    if not up(): return h(split(L,prof(race,c),25),who(race,c))
    if '<svg' not in whole(race,c): return h(cap('COURSE',km(c))+'<div style="flex:1;display:flex;flex-direction:column;justify-content:space-evenly"><div>'+''.join(f'<div class="fr-nar {BIG}" style="margin:0">{l}</div>' for l in facts2(f))+f'</div><div class="fr-nar fr-sub {LB}">ROUTE PROFILE TBC</div></div>',who(race,c))
    return h(cap('COURSE',km(c))+f'<div style="flex:1;min-height:0;display:flex">{prof(race,c)}</div>'+icons(f,XS),who(race,c))
def finale(race,cat,tot,day):
    f,t,pts,e=facts(race,cat);n,g=min(pts,key=lambda p:p[1]);k='CLIMBS' if f['climbs'] else sect(f)
    nm='FINALE'+(' · '+cat.upper() if tot==4 else '');fr=f'<span class="fr-sub">LAST 40 KM FROM</span> ~{hm(five(t(40)))}'
    hd=head('IN 7 DAYS',day,3 if cat=='women' and tot==4 else 2,tot,TITLE[race])
    if up(): b=cap(nm,fr)+f'<div style="flex:none" class="flex flex--row flex--between flex--bottom"><span class="fr-nar fr-accent {BIG}" style="margin:0">{len(pts)} {k}</span><span class="fr-nar fr-sub {LB}">LAST ONE: {n.upper()}</span></div>'+graph(race,cat)
    else:
        kk=k.split(' ');big=f'{len(pts)} {kk[-1]}'
        b=split(f'<div class="fr-nar fr-accent {LB}">{nm}</div><div class="fr-nar {BIG if len(big)<9 else 'value value--base lg:value--large'}" style="margin:0;white-space:nowrap">{big}</div><div class="fr-nar fr-sub {LB}">LAST ONE: {n.upper()}</div><div class="fr-nar {LB}">40 KM FROM ~{hm(five(t(40)))}</div>',graph(race,cat,.72,ph=64),25)
    return page(hd,b,who(race,cat))
def forecast(race,cat,tot,day):
    f,t,pts,e=facts(race,cat);nm='FORECAST'+(' · '+cat.upper() if tot==4 else '');hd=head('TOMORROW',day,3 if cat=='women' and tot==4 else 2,tot,TITLE[race])
    if up():
        g=graph(race,cat);b=cap(nm,f'<span class="fr-sub">LAST 40 KM FROM</span> ~{hm(five(t(40)))}')+f'<div style="flex:none" class="flex flex--row flex--between flex--bottom"><span class="fr-nar fr-accent {BIG}" style="margin:0">LIKELY TAILWIND</span><span class="fr-nar {LB} text--right" style="line-height:1.15">SW 30 KM/H · GUSTS 40<br>11°C · 75% RAIN</span></div>'+q.block(q.graph(race,cat),strip(),scale())
    else:
        frac[0]=.62;b=split(f'<div class="fr-nar fr-accent {LB}">{nm}</div><div class="fr-nar fr-accent value value--small lg:value--base" style="margin:0;white-space:nowrap">LIKELY TAILWIND</div><div class="fr-nar {LB}">SW 30 KM/H · GUSTS 40</div><div class="fr-nar {LB}">11°C · 75% RAIN</div>',q.block(q.graph(race,cat,ph=62),strip(),scale()),35)
    return page(hd,b,who(race,cat))
def podium(cat,two):
    c='value value--xsmall lg:value--base lg:portrait:value--small' if two or not X() else 'value value--small lg:value--base'
    if not two: c='value value--small lg:value--base'
    from q import SUR
    return '<div class="grow flex flex--col flex--stretch-x flex--evenly gap--none" style="min-height:0">'+''.join(f'<div class="fr-who flex flex--row gap--none {c}"><span class="fr-nar fr-no fr-accent flex-none">{i}</span><span class="fr-nar fr-clip grow">{SUR(n) if two else n}</span><span class="fr-nar fr-sub flex-none">{g}</span></div>' for i,(n,g) in enumerate(POD[cat],1))+'</div>'
def last(race,cats,day):
    hd=head('IN 7 DAYS',day,len(cats)+2,len(cats)+2,TITLE[race],'LAST YEAR’S PODIUM')
    if len(cats)>1: return hd+cells(*(cap(c.upper(),WON[c])+podium(c,True) for c in cats),f=foot(('MEN','TBC'),('WOMEN','TBC')))
    return page(hd,cap('PODIUM',WON[cats[0]])+podium(cats[0],False),foot(('START','TBC'),('FINISH','TBC')))
def tblock(race,cat,now,cls,al='left',start=False):
    a,b=moment(race,cat,now);f=F[race,cat]
    return f'<div style="text-align:{al};white-space:nowrap"><div class="fr-nar fr-sub {LB}">{a}</div><div class="fr-nar {cls}" style="margin:0;line-height:1.05">{b}</div>'+(f'<div class="fr-nar {LB}"><span class="fr-sub">FINISH</span> ~{f["finish"]}</div>' if a!='FINISH' else '')+'</div>'
def code(i,two):
    if up(): return f'<div class="fr-main2 grow flex flex--col flex--center-y flex--center-x" style="gap:2cqh"><img class="fr-code" src="{qr[i]}"><div class="fr-nar fr-accent {XS}" style="margin:0">UNLOCK RESULTS</div></div>'
    return f'<div class="fr-main2 grow flex flex--row flex--center-y flex--center-x" style="gap:2.5cqw;justify-content:center"><img class="fr-code" src="{qr[i]}"><div class="fr-nar fr-accent {SM}" style="margin:0;line-height:1.1">UNLOCK<br>RESULTS</div></div>'
def cell(race,cat,now,st):
    f=F[race,cat]
    if st=='hidden': return cap(cat.upper(),'FINISHED')+code(0 if cat=='men' else 1,True)
    if st=='show': return cap(cat.upper(),WON[cat])+podium(cat,True)
    pre=now<mn(f['start']);c=cap(cat.upper(),f"START {f['start']}" if pre else 'UNDERWAY')
    if up(): return c+f'<div style="flex:1;min-height:0;display:flex;flex-direction:column;gap:2cqh;padding-top:2cqh">{tblock(race,cat,now,"value value--large lg:value--xlarge")}{graph(race,cat,.46,now,70)}</div>'
    return c+f'<div style="flex:1;min-height:0;display:flex;gap:2cqw;padding-top:1cqh"><div style="flex:none;width:{38 if X() else 34}%;display:flex;align-items:center">{tblock(race,cat,now,"value value--base lg:value--large")}</div><div style="flex:1;min-width:0;display:flex;flex-direction:column">{graph(race,cat,.27 if X() else .29,now,60,True)}</div></div>'
def one(race,cat,now,st):
    f=F[race,cat]
    if st=='hidden': return cells(f'<div class="fr-main2 grow flex flex--row flex--between gap--medium"><div><div class="fr-nar fr-accent value value--base lg:value--xlarge">FINISHED</div><div class="fr-nar fr-accent value value--xsmall lg:value--base">SCAN TO UNLOCK RESULT</div></div><img class="fr-code fr-one" src="{qr[0]}"></div>')
    if st=='show': return page('',cap('PODIUM',WON[cat])+podium(cat,False))
    a,b=moment(race,cat,now);pre=now<mn(f['start'])
    if not up(): return page('',split(tblock(race,cat,now,'value value--large lg:value--xxlarge')+(f'<div class="fr-nar {LB}"><span class="fr-sub">START</span> {f["start"]}</div>' if pre else ''),graph(race,cat,.7,now,66),27))
    return page('',f'<div style="flex:none;display:flex;justify-content:space-between;align-items:flex-end"><div><div class="fr-nar fr-sub {LB}">{a}</div><div class="fr-nar value value--large lg:value--xxlarge" style="margin:0;line-height:1">{b}</div></div><div class="text--right"><div class="fr-nar fr-sub {LB}">{"START" if pre else "FINISH"}</div><div class="fr-nar value value--base lg:value--large" style="margin:0;line-height:1">{f["start"] if pre else TL+f["finish"]}</div></div></div>'+graph(race,cat,1,now))
def doc(h): return f'<!doctype html><meta charset=utf-8><link rel=stylesheet href="file:///tmp/tr.css"><body class="trmnl"><div class="screen screen--{r.S[K()]}"><div class="mashup mashup--1Tx1B"><div class="view view--half_horizontal">{css}<div class="layout layout--col fr p--0 bg--black text--white"><div class="fr-board w--full h--full text--left"><div class="fr-page fr-s fr-half_horizontal flex flex--col flex--stretch-x gap--none h--full">{h}</div></div></div></div></div></div></body>'
if __name__=='__main__':
    O=sys.argv[1];os.makedirs(O,exist_ok=True);b=['men','women'];o='SAT 28 FEB';y='SAT 27 FEB';om='Omloop'
    day=lambda race,d:head('TODAY',d,title=TITLE[race])
    two=lambda race,d,now,a,c:day(race,d)+cells(cell(race,'men',mn(now),a),cell(race,'women',mn(now),c))
    for k in sys.argv[2].split(','):
        q.K=k;r.K=k
        for n,h in {'a1course':course(om,b,o),'a2finale':finale(om,'men',4,o),'a3forecast':forecast(om,'men',4,o),'a4last':last(om,b,y),
          'b1course':course(om,['men'],o),'b1nofile':course(om,['women'],o),'b2finale':finale(om,'women',3,o),'b4last':last(om,['men'],y),
          'c1morning':two(om,o,'08:00','time','time'),'c2racing':two(om,o,'15:24','time','time'),'c3half':two(om,o,'16:20','hidden','time'),'c4hidden':two(om,o,'18:00','hidden','hidden'),'c5results':two(om,o,'18:00','show','show'),
          'd1morning':day(om,o)+one(om,'men',mn('08:00'),'time'),'d2racing':day(om,o)+one(om,'men',mn('15:24'),'time'),'d3hidden':day(om,o)+one(om,'men',0,'hidden'),'d4results':day(om,o)+one(om,'men',0,'show'),
          'z1strade':course('Strade',b,'SAT 07 MAR'),'z2strade':finale('Strade','men',4,'SAT 07 MAR'),'z3strade':two('Strade','SAT 07 MAR','15:40','time','hidden'),'z4sanremo':finale('Milano-Sanremo','men',4,'SAT 21 MAR')}.items():
            open(f'{O}/{n}.half_horizontal.{k}.html','w').write(doc(h))
