import re,json,sys,os,bisect
sys.path.insert(0,'/tmp')
from place import place
sys.path.insert(0,'/home/claude/tdf2push')
css=re.search(r'<style>.*?</style>',open('/home/claude/tdf2push/recipe/full.liquid').read(),re.S).group(0)
S={'x':'v2 screen--lg screen--4bit','og':'og screen--md screen--1bit','xp':'v2 screen--lg screen--4bit screen--portrait','op':'og screen--md screen--1bit screen--portrait'}
F={(f['race'].split()[0],f['category']):f for f in json.load(open('/home/claude/tdf2push/planning/course-facts-2026.json'))}
R={(r['race'].split()[0],r['category']):r for r in json.load(open('/tmp/routes.json'))}
qr=re.findall(r'src="(data:image[^"]+)"',open('/tmp/h2/omloop-both-5hidden.full.x.html').read())
mn=lambda s:int(s[:2])*60+int(s[3:]); hm=lambda m:f'{int(round(m))//60:02d}:{int(round(m))%60:02d}'
def facts(race,cat):
    f=F[race,cat];v=f['km']/(mn(f['finish'])-mn(f['start']))
    t=lambda g:mn(f['finish'])-g/v
    pts=[(n,g) for n,g,*_ in (f['climbs'] or f['sectors']) if g<=40]
    fin=(R[race,cat].get('finale') or R[race,'men']['finale'])['elevation_m']
    return f,t,pts,fin
five=lambda m:round(m/5)*5
K='x'
up=lambda:K.endswith('p')
def chart(race,cat,now,cls,ch,h,ph,bg='#000',ax='value value--xxsmall lg:value--xsmall',axh='3.4cqh'):
    f,t,pts,e=facts(race,cat);lo=min(e);rng=max(max(e)-lo,60)
    nxt=next((n for n,g in pts if t(g)>=now),None) if now>=t(40) else None
    def gain(g):
        i=round((40-g)/.4);return max(e[max(i-1,0):i+2])-min(e[max(i-8,0):i+1])
    fw=7*ch+1.5;marks=[('FINISH',0,100,fw)]
    marks+=place(pts,lambda g:(40-g)/40*100,lambda n:max(len(n),5.4)*ch+1.2,gain,nxt,((100-fw,101),))
    lab=''
    for n,g,x,w in marks:
        past=t(g)<now;c='#888' if past else '#fff'
        pos=f'right:0;border-right:2px solid #aaa;padding-right:.25em;text-align:right' if n=='FINISH' else f'right:{100-x:.2f}%;border-right:2px solid #aaa;padding-right:.25em;text-align:right' if w=='L' else f'left:{x:.2f}%;border-left:2px solid #aaa;padding-left:.25em'
        tm=f'<span style="background:#fff;color:#000;padding:0 .2em">~{hm(t(g))}</span>' if n==nxt else "~"+hm(t(g))
        lab+=f'<div class="fr-title {cls}" style="margin:0;position:absolute;{pos};top:0;bottom:0;line-height:1.08;white-space:nowrap;color:{c}"><span style="color:#aaa">{n.upper()}</span><br>{tm}</div>'
    y=lambda v:100-(v-lo+rng*.1)/(rng*1.12)*100
    done=0 if now<t(40) else min((now-t(40))/(t(0)-t(40)),1)
    k=round(done*100);P=lambda a,b,c:f'<path d="M{a*10} 100 '+' '.join(f'L{i*10} {y(e[i]):.1f}' for i in range(a,b+1))+f' L{b*10} 100Z" fill="{c}"/>'
    zig='M-2 -2 '+' '.join(f'L{16 if i%2 else 0} {i*12.5:.1f}' for i in range(0,9))+' L-2 102Z'
    svg=f'<svg viewBox="0 0 1000 100" preserveAspectRatio="none" style="display:block;width:100%;height:100%">{P(0,k,"#777") if k else ""}{P(k,100,"#fff") if k<100 else ""}<path d="{zig}" fill="{bg}"/></svg>'
    sc='<span style="position:absolute;left:0">40 KM TO GO</span>'+''.join(f'<span style="position:absolute;left:{(40-g)/40*100}%;transform:translateX(-50%)">{g}</span>' for g in (30,20,10))+'<span style="position:absolute;right:0">0</span>'
    axis=f'<div class="fr-title {ax}" style="margin:0;color:#fff;position:absolute;left:0;right:0;bottom:0;height:{axh};line-height:{axh};border-top:2px solid #aaa">{sc}</div>'
    return f'<div style="position:relative;height:{h};width:100%"><div style="position:absolute;left:0;right:0;top:0;bottom:{axh}">{lab}<div style="position:absolute;left:0;right:0;bottom:0;height:{ph}">{svg}</div></div>{axis}</div>',nxt
TL='<span style="font-size:.62em;vertical-align:.14em;margin-right:.06em">~</span>'
def hero(race,cat,now):
    f,t,pts,e=facts(race,cat)
    if now<t(40): return 'LAST 40 KM FROM',TL+hm(five(t(40)))
    n=next(((n,g) for n,g in pts if t(g)>=now),None)
    return ('NEXT: '+n[0].upper(),TL+hm(t(n[1]))) if n else ('FINISH',TL+f['finish'])
def status(race,cat,now):
    f=F[race,cat];return ('START',f['start']) if now<mn(f['start']) else ('','UNDERWAY')
WON={'men':'SOLO BY 0:22','women':'SPRINT OF 2'}
POD={'men':[('MATHIEU VAN DER POEL','4:53:55'),('TIM VAN DIJKE','+0:22'),('FLORIAN VERMEERSCH','+0:24')],'women':[('DEMI VOLLERING','3:35:51'),('KATARZYNA NIEWIADOMA','+0:00'),('LORENA WIEBES','+0:21')]}
MASK=re.search(r'<div class="fr-mask.*?Results hidden</div></div>',open('/tmp/h2/omloop-both-5hidden.full.x.html').read(),re.S).group(0).replace('Results hidden','RESULTS HIDDEN')
def body(race,cat,now,st,big):
    if st=='time':
        a,b=hero(race,cat,now)
        if not big:
            c,_=chart(race,cat,now,'value value--xxsmall lg:value--small',1.75,'100%','46%',bg='#222' if K[0]=='x' else '#000')
            if up():
                c,_=chart(race,cat,now,'value value--xxsmall lg:value--xsmall',1.62 if K=='xp' else 1.72,'100%','52%',bg='#222' if K=='xp' else '#000',axh='2.6cqh')
                return f'<div style="display:flex;flex-direction:column;flex:1;padding:1.2cqh 2cqw;gap:1cqh"><div style="display:flex;justify-content:space-between;align-items:flex-end"><div><div class="fr-title value value--xsmall lg:value--small fr-sub" style="margin:0;white-space:nowrap">{a}</div><div class="value value--large lg:value--xlarge" style="margin:0;line-height:1">{b}</div></div></div><div style="flex:1;min-height:0">{c}</div></div>'
            return f'<div class="flex flex--row flex--stretch-y grow basis--0" style="gap:2.4cqw;padding:1.6cqh 1.6cqw"><div class="flex-none" style="width:25%;display:flex;flex-direction:column;justify-content:center;align-items:flex-start;text-align:left"><div class="fr-title value value--xsmall lg:value--small fr-sub" style="margin:0;white-space:nowrap">{a}</div><div class="value value--large lg:value--xlarge" style="margin:0;line-height:1;white-space:nowrap">{b}</div></div><div class="grow basis--0" style="height:100%">{c}</div></div>'
        c,_=chart(race,cat,now,'value value--xsmall lg:value--small',{'x':1.12,'og':1.12,'xp':1.6,'op':1.95}[K],'60cqh' if up() else '53cqh' if K=='x' else '51cqh','44cqh' if up() else '33cqh' if K=='x' else '31cqh',ax='value value--xsmall lg:value--small',axh='3.6cqh' if up() else '5cqh')
        f=F[race,cat]
        return f'<div class="flex flex--col flex--between grow basis--0" style="padding:1cqh 0 1.2cqh;width:100%"><div class="flex flex--row flex--between flex--bottom" style="width:100%"><div><div class="fr-title value value--small lg:value--base fr-sub" style="margin:0">{a}</div><div class="value value--{"xlarge" if K=="op" else "xxlarge"} lg:value--xxxlarge" style="margin:0;line-height:1;white-space:nowrap">{b}</div></div><div class="text--right"><div class="fr-title value value--small lg:value--base fr-sub" style="margin:0">FINISH</div><div class="value value--large lg:value--xxlarge" style="margin:0;line-height:1">{TL}{f["finish"]}</div></div></div>{c}</div>'
    if st=='hidden':
        q=qr[0 if cat=='men' else 1]
        if not big: return f'<div class="fr-riders flex flex--col flex--stretch-x flex--evenly gap--none grow basis--0">{MASK}</div><div class="fr-qr description description--large lg:value--small flex flex--col flex--center flex-none text--center"><img class="aspect--1/1 flex-none bg--white" src="{q}"><span>UNLOCK RESULTS</span></div>'
        LOCK=re.search(r'<div class="title lg:title--large fr-hidden.*?</div>',MASK,re.S).group(0).replace('title lg:title--large','value value--small lg:value--base').replace('fr-hidden','fr-hid').replace('width="18" height="24"','style="width:.75em;height:1em"')
        W,V,H=(11,11,77) if K[0]=='x' else (8,8,48)
        px=''.join(f'<rect x="{x}%" y="{y}%" width="24%" height="{H}" fill="url(#p)"/>' for y in ((10,43.5,77) if K!="op" else (12,45.5,79)) for x in (4,38,72))
        pix=f'<svg width="100%" height="100%" style="position:absolute;inset:0"><defs><pattern id="p" width="{W}" height="{V}" patternUnits="userSpaceOnUse"><rect width="{W*.55}" height="{V*.45}" fill="{"#999" if K[0]=="x" else "#fff"}"/></pattern></defs>{px}</svg>'
        mask=f'<div style="position:relative;flex:1;align-self:stretch;min-height:0;display:flex;align-items:center;justify-content:center">{pix}{LOCK.replace("fr-hid ","").replace("gap--none","") .replace("class=\"","style=\"padding:.85em .8em;gap:.5em;align-items:center;z-index:1;white-space:nowrap\" class=\"",1)}</div>'
        code=f'<div class="text--center" style="flex:none;padding:2cqh 3cqw"><img src="{q}" style="width:QRPX;height:QRPX;background:#fff;display:block;margin:0 auto;image-rendering:pixelated"><div class="fr-title value value--small lg:value--base" style="margin:1cqh 0 0">UNLOCK RESULTS</div></div>'
        line='border-top:2px solid #aaa' if up() else 'border-left:2px solid #aaa'
        return f'<div style="display:flex;flex:1;align-items:stretch;margin-bottom:1.4cqh;{"flex-direction:column" if up() else ""};background:{"#222" if K[0]=="x" else "#000"};{"" if K[0]=="x" else "border-top:2px solid #aaa"}">{mask}<div style="display:flex;align-items:center;justify-content:center;{line}">{code}</div></div>'
    rows=''.join(f'<div class="fr-rank {("value value--small lg:value--base" if up() else "value value--base lg:value--large") if big else "title title--large lg:title--xxlarge"} flex flex--row flex--left gap--none stretch"><span class="fr-place flex-none w--[{"6" if big else "4"}cqw]">{i}</span><span class="fr-clip grow basis--0">{n}</span><span class="fr-gap flex-none description">{g}</span></div>' for i,(n,g) in enumerate(POD[cat],1))
    if big and up(): rows=''.join(f'<div class="fr-rank flex flex--row flex--left gap--none stretch" style="align-items:center"><span class="fr-title value value--base lg:value--large fr-sub" style="margin:0;width:9cqw">{i}</span><div><div class="fr-title value value--base lg:value--large" style="margin:0;line-height:1.05;white-space:nowrap">{n}</div><div class="fr-title value value--small lg:value--base fr-sub" style="margin:0">{g}</div></div></div>' for i,(n,g) in enumerate(POD[cat],1))
    return f'<div class="fr-results flex grow basis--0 flex--col flex--stretch-x"><div class="fr-columns flex grow basis--0 flex--row flex--stretch-y fr-solo"><div class="fr-col flex gap--none flex--evenly grow basis--0 flex--col flex--stretch-x fr-podium"><div class="fr-banner value value--xsmall lg:value--base flex flex--row flex--between"><span>FINAL PODIUM</span><span>{WON[cat]}</span></div>{rows}</div></div></div>'
NAME={'Omloop':'OMLOOP NIEUWSBLAD','Strade':'STRADE BIANCHE'};DAY={'Omloop':'SATURDAY 28 FEBRUARY','Strade':'SATURDAY 7 MARCH'}
def card(race,cat,now,st,big):
    a,b=('','FINISHED') if st!='time' else status(race,cat,now)
    clock=f'<div class="fr-clock title title--large lg:title--xxlarge text--right flex-none" style="white-space:nowrap;width:auto"><span class="fr-sub">{a}</span> {b}</div>'
    km=f"{F[race,cat]['km']:g} KM"
    if big: hd=f'<div class="fr-grow grow basis--0"><div class="fr-clip fr-sub value value--xsmall lg:title--large">WORLD TOUR / {DAY[race].replace('SATURDAY','SAT').replace('FEBRUARY','FEB') if up() else DAY[race]}</div><div class="fr-title fr-clip title title--xlarge lg:value--large">{NAME[race]}</div></div>{clock}'
    else: hd=f'<div class="fr-tag value value--small lg:value--base flex flex--row gap--none flex-none text--center">{cat.upper()}</div><div class="fr-grow grow basis--0"><div class="fr-title fr-clip title title--large lg:title--xxlarge">{NAME[race]}</div></div>{"" if up() else f'<div class="fr-grow grow basis--0" style="flex-grow:.5"><div class="fr-clip fr-facts value value--small lg:value--small">{km}</div></div>'}{clock}'
    return f'<section class="fr-card flex flex--col flex--stretch-x gap--none grow basis--0 {"" if big else "fr-small"}"><div class="fr-head flex flex--row flex--between flex-none">{hd}</div><div class="fr-body flex flex--row flex--stretch-y grow basis--0">{body(race,cat,now,st,big)}</div></section>'
def page(inner,k,board=''):
    return f'<!doctype html><meta charset=utf-8><link rel=stylesheet href="file:///tmp/tr.css"><body class="trmnl"><div class="screen screen--no-bleed screen--{S[k]}"><div class="view view--full">{css}<div class="layout layout--col fr p--0 bg--black text--white"><div class="fr-board w--full h--full text--left"><div class="fr-page flex flex--col flex--stretch-x gap--none h--full">{inner}</div></div></div></div></div></body>'.replace('QRPX','147px' if k[0]=='o' else ('294px' if k=='xp' else '245px'))
def both(race,now,m,w):
    return f'<div class="fr-row flex flex--row flex--between gap--none flex-none fr-strip value value--xsmall lg:title--large"><span>{DAY[race]}</span><span class="fr-accent">TODAY</span></div>{card(race,"men",now,m,False)}<div class="fr-divider flex flex--row flex-none h--[4cqh]"></div>{card(race,"women",now,w,False)}'
def head(pos,rib,right='',tot=3,day='SATURDAY 28 FEBRUARY'):
    dots=''.join(f'<i{" class=fr-on" if i==pos else ""}></i>' for i in range(1,tot+1))
    return f'''<div class="fr-fixed flex flex--row flex--between flex-none"><div><div class="fr-count value value--xlarge lg:value--xxlarge">IN 7 DAYS</div><div class="fr-sub value value--xsmall lg:title--large">{day.replace("SATURDAY","SAT").replace("FEBRUARY","FEB") if up() else day}</div></div><div class="text--right"><div class="fr-series value value--xsmall lg:title--large">WORLD TOUR</div><div class="fr-title value {"value--small lg:value--base" if up() else "value--base lg:value--large"}">OMLOOP NIEUWSBLAD</div></div></div><div class="fr-dots flex flex--row flex--center flex-none">{dots}</div><div class="fr-tabs flex flex--row flex--between flex-none"><span class="fr-ribbon value value--xsmall lg:value--base">{rib}</span><span class="fr-title value value--xsmall lg:value--base" style="margin:0">{right}</span></div>'''
def starts(a,b): return '<div class="fr-starts flex flex--row flex--between flex--bottom gap--medium">'+''.join(f'<div class="flex flex--row flex--bottom gap--small value value--base lg:value--large"><span class="fr-sub">{c}</span><span>{t}</span></div>' for c,t in(('START',a),('FINISH',b)))+'</div>'
def focus(h,b): return f'<div class="fr-focus flex flex--col flex--stretch-x h--full gap--none">{h}<div class="grow flex flex--col flex--stretch-x flex--between gap--small">{b}</div></div>'
def course(race,cat):
    f=F[race,cat];e=R[race,cat]['fine'];n=400;K=f['km'];e=[e[min(round(i/n*(len(e)-1)),len(e)-1)] for i in range(n+1)];lo,hi=min(e),max(e)
    y=lambda v:100-(v-lo+(hi-lo)*.05)/((hi-lo)*1.1)*100;cut=round((K-40)/K*n)
    P=lambda a,b,c:f'<path d="M{a/n*1000:.1f} 100 '+' '.join(f'L{i/n*1000:.1f} {y(e[i]):.1f}' for i in range(a,b+1))+f' L{b/n*1000:.1f} 100Z" fill="{c}"/>'
    X=lambda g:(K-g)/K*100
    tri=''.join(f'<svg viewBox="0 0 10 10" style="position:absolute;left:calc({X(g):.2f}% - .7cqw);width:1.4cqw;height:46%;top:0" preserveAspectRatio="none"><path d="M0 10L5 0l5 10z" fill="#fff"/></svg>' for _,g in f['climbs'])
    cob=''.join(f'<i style="position:absolute;left:calc({X(g):.2f}% - .6cqw);width:1.2cqw;height:40%;bottom:0;background:#aaa"></i>' for _,g,*_ in f['sectors'])
    T='<svg viewBox="0 0 10 10" style="width:.6em;height:.6em"><path d="M0 10L5 0l5 10z" fill="#fff"/></svg>';Q='<svg viewBox="0 0 10 10" style="width:.5em;height:.5em"><path d="M0 0h10v10H0z" fill="#aaa"/></svg>'
    return focus(head(1,'COURSE',f'{K:g} KM'),f'''<div class="fr-title value value--base lg:value--large" style="margin:0">{T} {len(f['climbs'])} CLIMBS &nbsp; <span class="fr-sub">{Q} {len(f['sectors'])} COBBLES</span></div><div style="width:100%"><svg viewBox="0 0 1000 100" preserveAspectRatio="none" style="display:block;width:100%;height:{"34cqh" if up() else "23cqh"}">{P(0,cut,"#888")}{P(cut,n,"#fff")}</svg><div style="position:relative;height:{"4.5cqh" if up() else "7cqh"};border-top:2px solid #aaa"><div style="position:absolute;left:0;right:0;top:.6cqh;bottom:0">{tri}{cob}</div></div></div>{starts(f['start'],'~'+f['finish'])}''')
def last(cat):
    rows=''.join(f'<div class="fr-title value {"value--small lg:value--base" if up() else "value--base lg:value--large"}" style="margin:0;display:flex;gap:.6em;width:100%"><span class="fr-sub">{i}</span><span style="flex:1">{n}</span><span class="fr-sub">{g}</span></div>' for i,(n,g) in enumerate(POD[cat],1))
    if up(): rows=''.join(f'<div style="display:flex;align-items:center"><span class="fr-title value value--base lg:value--large fr-sub" style="margin:0;width:9cqw">{i}</span><div><div class="fr-title value value--base lg:value--large" style="margin:0;line-height:1.05;white-space:nowrap">{n}</div><div class="fr-title value value--small lg:value--base fr-sub" style="margin:0">{g}</div></div></div>' for i,(n,g) in enumerate(POD[cat],1))
    return focus(head(3,'LAST YEAR’S PODIUM',WON[cat],day='SATURDAY 27 FEBRUARY'),f'<div style="display:flex;flex-direction:column;justify-content:space-evenly;flex:1;width:100%">{rows}</div>{starts("TBC","TBC")}')
if __name__=='__main__':
    O=sys.argv[1];kinds=sys.argv[2].split(',');os.makedirs(O,exist_ok=True)
    def scenes():
        return {'b1morning':both('Omloop',mn('08:00'),'time','time'),'b2racing':both('Omloop',mn('15:24'),'time','time'),'b3half':both('Omloop',mn('16:20'),'hidden','time'),'b4results':both('Omloop',mn('18:00'),'show','show'),
        's1morning':card('Omloop','men',mn('08:00'),'time',True),'s2racing':card('Omloop','men',mn('15:24'),'time',True),'s3hidden':card('Omloop','men',mn('18:00'),'hidden',True),'s4results':card('Omloop','men',mn('18:00'),'show',True),'w1course':course('Omloop','men'),'w3last':last('men'),'strade':both('Strade',mn('15:40'),'time','hidden')}
    for k in kinds:
        K=k
        for n,h in scenes().items(): open(f'{O}/{n}.full.{k}.html','w').write(page(h,k))
