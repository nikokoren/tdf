import sys,os,re; sys.path.insert(0,'/tmp')
import q, rd7 as r
from q import facts,F,R,POD,WON,hm,mn,five,qr,TL,LB,XS,SM,TITLE,T,Q,moment,whole,head,cap,foot,scale
css=re.search(r'<style>.*?</style>',open('/home/claude/tdf2push/recipe/half_vertical.liquid').read(),re.S).group(0)
up=lambda:q.K.endswith('p'); K=lambda:q.K; X=lambda:q.K[0]=='x'
ROW=lambda:{'x':'value lg:value--small','og':'value value--xsmall','xp':'value lg:value--small','op':'label'}[K()]
def page(h,b,f=''): return f'{h}<div class="fr-mid grow flex flex--col flex--stretch-x" style="min-height:0;gap:{"1.6cqh" if not up() else "1.8cqh"};padding-block:1.4cqh">{b}</div>{f}'
def sect(f): return 'COBBLE SECTORS' if f['surface']=='cobbles' else f['surface'].upper()+' SECTORS'
def facts2(f): return [f"{len(f['climbs'])} CLIMBS"]*bool(f['climbs'])+[f"{len(f['sectors'])} {sect(f)}"]*bool(f['sectors'])
def icons(f): return f'<div class="fr-nar {LB}" style="margin:0;display:flex;flex-wrap:wrap;column-gap:1em;white-space:nowrap;flex:none">'+(f"<span>{T} {len(f['climbs'])} CLIMBS</span>" if f['climbs'] else '')+(f'<span class="fr-sub">{Q} {len(f["sectors"])} {sect(f) if K()!="op" else sect(f).split()[0]+"S" if f["surface"]=="cobbles" else f["surface"].upper()}</span>' if f['sectors'] else '')+'</div>'
def prof(race,c,mh=''):
    p=whole(race,c);return f'<div style="flex:1;min-height:0;{mh};min-width:0{";border-bottom:2px solid var(--muted)" if "<svg" in p else ""}">{p}</div>'
def graph(race,cat,now=None,ph=None,grow=1,mh='34cqh'):
    return f'<div style="flex:{grow};min-height:0;{f"max-height:{mh};" if up() else ""}display:flex;flex-direction:column">{q.graph(race,cat,now,ph or (72 if not up() else 78))}{scale()}</div>'
def rows(race,cat,now=None,most=6):
    f,t,pts,e=facts(race,cat);al=len(pts);long=max(len(n) for n,_ in pts)>13;most=5 if long and not up() else most;pts=sorted(pts,key=lambda p:-p[1])[-most:]
    nxt=next((p for p in pts if t(p[1])>=now),None) if now and now>=t(40) else None;o=''
    for n,g in pts:
        v=f'~{hm(t(g))}' if now is not None else f'{g:g}'
        st='color:#888' if now and t(g)<now else 'background:#fff;color:#000;box-shadow:0 0 0 .2em #fff' if nxt==(n,g) else ''
        o+=f'<div class="fr-nar {ROW()}" style="margin:0;display:flex;justify-content:space-between;white-space:nowrap;line-height:1.15;{st}"><span>{n.upper()}</span><span>{v}</span></div>'
    k='CLIMBS' if f['climbs'] else 'SECTORS'
    c=cap(k if len(pts)==al else f'LAST {len(pts)} {k}',"EXPECTED" if now is not None else "KM TO GO")
    if up(): return f'<div style="flex:1;display:flex;flex-direction:column;justify-content:space-evenly;gap:.5cqh;border-top:2px solid var(--muted);padding-top:1cqh">{c}{o}</div>'
    one=long or len(pts)<5;h=len(pts) if one else -(-len(pts)//2);return f'<div style="flex:none;border-top:2px solid var(--muted);padding-top:1cqh">{c}<div style="display:grid;grid-template-rows:repeat({h},auto);grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);column-gap:8cqw;row-gap:.8cqh;margin-top:.8cqh">{o}</div></div>'
def who(race,cat): return foot(('START',F[race,cat]['start']),('FINISH',TL+F[race,cat]['finish']))
mix=lambda race:foot(('MEN',F[race,'men']['start']),('WOMEN',F[race,'women']['start']))
BIG=lambda:{'x':'value lg:value--xlarge','og':'value value--large','xp':'value lg:value--large','op':'value value--base'}[K()]
def course(race,cats,day):
    two=len(cats)>1;km=lambda c:f"{F[race,c]['km']:g} KM";o=''
    for c in cats:
        f=F[race,c]
        if two: o+=f'<div style="flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;gap:1cqh">{cap(c.upper(),km(c))}{prof(race,c,"max-height:24cqh" if up() else "")}{icons(f)}</div>'
        elif '<svg' in whole(race,c): o+=cap('COURSE','')+f'<div style="flex:none"><div class="fr-nar fr-accent {BIG()}" style="margin:0;line-height:1">{km(c)}</div>'+''.join(f'<div class="fr-nar {XS}" style="margin:0">{l}</div>' for l in facts2(f))+f'</div>{"<div style=flex:.4></div>" if up() else ""}{prof(race,c,"max-height:38cqh" if up() else "")}{"<div style=flex:.4></div>" if up() else ""}'
        else: o+=cap('COURSE','')+f'<div style="flex:1;display:flex;flex-direction:column;justify-content:space-evenly"><div><div class="fr-nar fr-accent {BIG()}" style="margin:0;line-height:1.05">{km(c)}</div>'+''.join(f'<div class="fr-nar {XS}" style="margin:0">{l}</div>' for l in facts2(f))+f'</div><div class="fr-nar fr-sub {LB}">ROUTE PROFILE TBC</div></div>'
    return page(head('IN 7 DAYS',day,TITLE[race],1,4 if two else 3),o,mix(race) if two else who(race,cats[0]))
def finale(race,cat,tot,day):
    f,t,pts,e=facts(race,cat);k='CLIMBS' if f['climbs'] else sect(f)
    b=cap('FINALE'+(' · '+cat.upper() if tot==4 else ''),('FROM' if up() else 'LAST 40 KM FROM')+f' ~{hm(five(t(40)))}')
    c=BIG() if f['climbs'] else {'x':'value lg:value--large','og':'value value--base','xp':'value lg:value--base','op':'value value--xsmall'}[K()]
    b+=f'<div class="fr-nar fr-accent {c}" style="margin:0;line-height:1;flex:none;white-space:nowrap">{len(pts)} {k}</div>'+graph(race,cat)+rows(race,cat)
    return page(head('IN 7 DAYS',day,TITLE[race],3 if cat=='women' and tot==4 else 2,tot),b,who(race,cat))
def forecast(race,cat,tot,day):
    f,t,pts,e=facts(race,cat)
    b=cap('FORECAST'+(' · '+cat.upper() if tot==4 else ''),('FROM' if up() else 'LAST 40 KM FROM')+f' ~{hm(five(t(40)))}')
    c={'x':'value lg:value--large','og':'value value--base','xp':'value lg:value--xlarge','op':'value value--large'}[K()]
    b+=f'<div class="fr-nar fr-accent {c}" style="margin:0;line-height:1;flex:none;{"" if up() else "white-space:nowrap"}">LIKELY{"<br>" if up() else " "}TAILWIND</div>'
    b+=graph(race,cat)
    st=''.join(f'<div style="display:flex;justify-content:space-between;align-items:baseline;white-space:nowrap"><span class="fr-nar fr-sub {LB}">{a}</span><span class="fr-nar {ROW() if K()!="op" else "value value--xsmall"}" style="margin:0">{v}</span></div>' for a,v in(('WIND','SW 30 KM/H'),('GUSTS','40 KM/H'),('RAIN','75%'),('TEMPERATURE','11°C')))
    b+=f'<div style="flex:1;display:flex;flex-direction:column;justify-content:space-evenly;border-top:2px solid var(--muted);padding-top:1cqh">{st}</div>' if up() else f'<div style="flex:none;display:grid;grid-template-columns:1fr 1fr;column-gap:8cqw;row-gap:.8cqh;border-top:2px solid var(--muted);padding-top:1.2cqh">{st}</div>'
    return page(head('TOMORROW',day,TITLE[race],3 if cat=='women' and tot==4 else 2,tot),b,who(race,cat))
def podium(cat,two):
    c={'x':'value lg:value--small','og':'value value--xsmall','xp':'value lg:value--small','op':'value value--xsmall'}[K()] if two else {'x':'value lg:value--large','og':'value value--base','xp':'value lg:value--base','op':'value value--small'}[K()]
    c2={'x':'value lg:value--small','og':'value value--xsmall','xp':'value lg:value--small','op':'value value--xsmall'}[K()]
    from q import SUR
    def line(i,n,g):
        if not two: return f'<div style="display:flex;gap:.1em"><span class="fr-nar fr-accent {c}" style="margin:0;width:1.1em;line-height:1">{i}</span><div><div class="fr-nar {c}" style="margin:0;line-height:1;white-space:nowrap">{SUR(n)}</div><div class="fr-nar fr-sub {c2}" style="margin:0">{g}</div></div></div>'
        return f'<div class="fr-who flex flex--row gap--none {c}"><span class="fr-nar fr-no fr-accent flex-none">{i}</span><span class="fr-nar fr-clip grow">{SUR(n) if up() else n}</span><span class="fr-nar fr-sub flex-none">{g}</span></div>'
    return '<div class="grow flex flex--col flex--stretch-x flex--evenly gap--none" style="min-height:0">'+''.join(line(i,n,g) for i,(n,g) in enumerate(POD[cat],1))+'</div>'
def cells(*c): return '<div class="fr-cells grow flex flex--col flex--stretch-x" style="min-height:0">'+''.join(f'<div class="fr-cell grow basis--0 flex flex--col flex--stretch-x gap--none" style="min-height:0">{x}</div>' for x in c)+'</div>'
def last(race,cats,day):
    hd=head('IN 7 DAYS',day,TITLE[race],len(cats)+2,len(cats)+2,'LAST YEAR’S PODIUM')
    if len(cats)>1: return hd+cells(*(cap(c.upper(),WON[c])+podium(c,True) for c in cats))+foot(('MEN','TBC'),('WOMEN','TBC'))
    return page(hd,cap('PODIUM',WON[cats[0]])+podium(cats[0],False),foot(('START','TBC'),('FINISH','TBC')))
def hero(race,cat,now,big):
    f=F[race,cat];a,b=moment(race,cat,now);pre=now<mn(f['start']);A,B=('START',f['start']) if pre and big else ('FINISH',TL+f['finish'])
    c1={'x':'value lg:value--xxlarge','og':'value value--xlarge','xp':'value lg:value--xlarge','op':'value value--large'}[K()] if big else {'x':'value lg:value--large','og':'value value--base','xp':'value lg:value--large','op':'value value--base'}[K()]
    c2={'x':'value lg:value--base','og':'value value--small','xp':'value lg:value--base','op':'value value--xsmall'}[K()]
    l=f'<div style="white-space:nowrap"><div class="fr-nar fr-sub {LB}">{a}</div><div class="fr-nar {c1}" style="margin:0;line-height:1">{b}</div></div>'
    if a=='FINISH': return f'<div style="flex:none">{l}</div>'
    return f'<div style="flex:none;display:flex;justify-content:space-between;align-items:flex-end;white-space:nowrap">{l}<div class="text--right"><div class="fr-nar fr-sub {LB}">{A}</div><div class="fr-nar {c2}" style="margin:0;line-height:1.05">{B}</div></div></div>'
def cell(race,cat,now,st):
    f=F[race,cat]
    if st=='hidden':
        im=f'<img class="fr-code" src="{qr[0 if cat=="men" else 1]}">'
        if up(): return cap(cat.upper(),'FINISHED')+f'<div class="grow" style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2cqh">{im}<div class="fr-nar fr-accent {XS}" style="margin:0">UNLOCK RESULTS</div></div>'
        return cap(cat.upper(),'FINISHED')+f'<div class="grow" style="display:flex;align-items:center;justify-content:center;gap:2.5cqw">{im}<div class="fr-nar fr-accent {SM}" style="margin:0;line-height:1.1">UNLOCK<br>RESULTS</div></div>'
    if st=='show': return cap(cat.upper(),WON[cat])+podium(cat,True)
    pre=now<mn(f['start'])
    return cap(cat.upper(),f"START {f['start']}" if pre else 'UNDERWAY')+f'<div style="flex:1;min-height:0;display:flex;flex-direction:column;gap:1.2cqh;padding-block:1cqh{";justify-content:space-evenly" if up() else ""}">{hero(race,cat,now,False)}{graph(race,cat,now,66 if not up() else None,mh="24cqh")}</div>'
def one(race,cat,now,st):
    if st=='hidden': return cells(cap('FINISHED','')+f'<div class="grow" style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2cqh"><img class="fr-code fr-one" src="{qr[0]}"><div class="fr-nar fr-accent {SM if not up() else XS}" style="margin:0;white-space:nowrap">SCAN TO UNLOCK RESULT</div></div>')
    if st=='show': return page('',cap('PODIUM',WON[cat])+podium(cat,False))
    return page('',hero(race,cat,now,True)+graph(race,cat,now)+rows(race,cat,now))
def doc(h): return f'<!doctype html><meta charset=utf-8><link rel=stylesheet href="file:///tmp/tr.css"><body class="trmnl"><div class="screen screen--{r.S[K()]}"><div class="mashup mashup--1Lx1R"><div class="view view--half_vertical">{css}<div class="layout layout--col fr p--0 bg--black text--white"><div class="fr-board w--full h--full text--left"><div class="fr-page fr-s fr-half_vertical flex flex--col flex--stretch-x gap--none h--full">{h}</div></div></div></div></div></div></body>'
if __name__=='__main__':
    O=sys.argv[1];os.makedirs(O,exist_ok=True);b=['men','women'];o='SAT 28 FEB';y='SAT 27 FEB';om='Omloop';sb='SAT 07 MAR'
    day=lambda race,d:head('TODAY',d,TITLE[race])
    two=lambda race,d,now,a,c:day(race,d)+cells(cell(race,'men',mn(now),a),cell(race,'women',mn(now),c))
    for k in sys.argv[2].split(','):
        q.K=k;r.K=k
        for n,h in {'a1course':course(om,b,o),'a2finale':finale(om,'men',4,o),'a3forecast':forecast(om,'men',4,o),'a4last':last(om,b,y),
          'b1course':course(om,['men'],o),'b1nofile':course(om,['women'],o),'b4last':last(om,['men'],y),
          'c1morning':two(om,o,'08:00','time','time'),'c2racing':two(om,o,'15:24','time','time'),'c3half':two(om,o,'16:20','hidden','time'),'c4hidden':two(om,o,'18:00','hidden','hidden'),'c5results':two(om,o,'18:00','show','show'),
          'd1morning':day(om,o)+one(om,'men',mn('08:00'),'time'),'d2racing':day(om,o)+one(om,'men',mn('15:24'),'time'),'d3hidden':day(om,o)+one(om,'men',0,'hidden'),'d4results':day(om,o)+one(om,'men',0,'show'),
          'z1strade':course('Strade',b,sb),'z2strade':finale('Strade','men',4,sb),'z3strade':two('Strade',sb,'15:40','time','hidden'),'z5strade':day('Strade',sb)+one('Strade','men',mn('15:40'),'time'),'z4sanremo':finale('Milano-Sanremo','men',4,'SAT 21 MAR')}.items():
            open(f'{O}/{n}.half_vertical.{k}.html','w').write(doc(h))
