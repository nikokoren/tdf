import sys,os; sys.path.insert(0,'/tmp')
import rd7 as r
from place import place
from rd7 import facts,F,R,POD,WON,hm,mn,five,TL
TITLE={'Omloop':'OMLOOP NIEUWSBLAD','Strade':'STRADE BIANCHE','Milano-Sanremo':'MILANO-SANREMO'}
WIND=[[None,40,37.5],['tail',37.5,33.5],['head',33.5,26],['cross',26,22.7],[None,22.7,11.8],['tail',11.8,0]]
up=lambda:r.K.endswith('p'); x=lambda:r.K[0]=='x'
# width of one letter in the graph labels, in percent of the graph
CH=lambda:{'x':1.12,'og':1.12,'xp':1.62,'op':1.95}[r.K]
LC='value value--xsmall lg:value--small'
def arrow(d): return f'<svg viewBox="0 0 24 24" style="width:.95em;height:.95em;flex:none;transform:rotate({d}deg)"><path d="M2 9h11V3l9 9-9 9v-6H2z" fill="currentColor"/></svg>'
def scale():
    return f'<div class="fr-title {LC}" style="flex:none;margin:0;color:#fff;position:relative;height:{"3.4cqh" if up() else "5cqh"};line-height:{"3.4cqh" if up() else "5cqh"};border-top:2px solid #aaa"><span style="position:absolute;left:0">40 KM TO GO</span>'+''.join(f'<span style="position:absolute;left:{(40-g)/40*100}%;transform:translateX(-50%)">{g}</span>' for g in (30,20,10))+'<span style="position:absolute;right:0">0</span></div>'
def graph(race,cat,ph,wind=None,nums=True):
    f,t,pts,e=facts(race,cat);ch=CH();lo=min(e);rng=max(max(e)-lo,60)
    def gain(g):
        i=round((40-g)/.4);return max(e[max(i-1,0):i+2])-min(e[max(i-8,0):i+1])
    y=lambda v:100-(v-lo+rng*.1)/(rng*1.12)*100
    got=place(pts,lambda g:(40-g)/40*100,lambda n:max(len(n),4.6)*ch+1.6,gain)
    lab=''.join(f'<div class="fr-title {LC}" style="margin:0;position:absolute;{f"left:{a:.2f}%;border-left:2px solid #aaa;padding-left:.25em" if s=="R" else f"right:{100-a:.2f}%;border-right:2px solid #aaa;padding-right:.25em;text-align:right"};top:0;bottom:0;line-height:1.08;white-space:nowrap;color:#fff">{n.upper()}{f"<br><span style=color:#aaa>{g:g}</span>" if nums else ""}</div>' for n,g,a,s in got)
    zig='M-2 -2 '+' '.join(f'L{16 if i%2 else 0} {i*12.5:.1f}' for i in range(9))+' L-2 102Z'
    svg=f'<svg viewBox="0 0 1000 100" preserveAspectRatio="none" style="display:block;width:100%;height:100%"><path d="M0 100 '+' '.join(f'L{i*10} {y(v):.1f}' for i,v in enumerate(e))+f' L1000 100Z" fill="#fff"/><path d="{zig}" fill="#000"/></svg>'
    def seg(k,a,b):
        w=(a-b)/40*100
        st={'tail':'background:#fff;color:#000','cross':'color:#fff;box-shadow:inset 0 0 0 2px #aaa','head':'background:#777;color:#fff',None:'color:#aaa;box-shadow:inset 0 0 0 2px #555'}[k]
        s={'tail':'TAILWIND','cross':'CROSSWIND','head':'HEADWIND',None:'VARIES'}[k]
        return f'<div style="width:calc({w:.2f}% - 4px);margin-right:4px;{st};display:flex;align-items:center;justify-content:center;gap:.5em;height:100%">{arrow({"tail":0,"cross":-90,"head":180}[k]) if k else ""}{s if w>len(s)*ch+6.5 else ""}</div>'
    strip=f'<div class="fr-title {LC}" style="flex:none;margin:4px 0 4px;display:flex;height:{"3.6cqh" if up() else "5.4cqh"}">{"".join(seg(*s) for s in wind)}</div>' if wind else ''
    return f'<div style="flex:1;min-height:0;width:100%;display:flex;flex-direction:column"><div style="position:relative;flex:1;min-height:0">{lab}<div style="position:absolute;left:0;right:0;bottom:0;height:{ph}%">{svg}</div></div>{strip}{scale()}</div>'
def head(pos,rib,right,tot,count,day,title):
    d=day.replace('SATURDAY','SAT').replace('FEBRUARY','FEB') if up() else day
    dots=''.join(f'<i{" class=fr-on" if i==pos else ""}></i>' for i in range(1,tot+1))
    return f'''<div class="fr-fixed flex flex--row flex--between flex-none"><div><div class="fr-count value value--xlarge lg:value--xxlarge">{count}</div><div class="fr-sub value value--xsmall lg:title--large">{d}</div></div><div class="text--right"><div class="fr-series value value--xsmall lg:title--large">WORLD TOUR</div><div class="fr-title value {"value--small lg:value--base" if up() else "value--base lg:value--large"}">{title}</div></div></div><div class="fr-dots flex flex--row flex--center flex-none">{dots}</div><div class="fr-tabs flex flex--row flex--between flex-none"><span class="fr-ribbon value value--xsmall lg:value--base">{rib}</span><span class="fr-title value value--xsmall lg:value--base" style="margin:0">{right}</span></div>'''
def foot(*p): return f'<div class="fr-starts flex flex--row flex--between flex--bottom gap--medium" style="flex:none">'+''.join(f'<div class="flex flex--row flex--bottom gap--small value value--base lg:value--large"><span class="fr-sub">{a}</span><span>{b}</span></div>' for a,b in p)+'</div>'
def wrap(h,b,ft): return f'<div class="fr-focus flex flex--col flex--stretch-x h--full gap--none">{h}<div style="flex:1;min-height:0;display:flex;flex-direction:column;gap:{"2cqh" if up() else "1.2cqh"}">{b}{ft}</div></div>'
def who(race,cat): f=F[race,cat];return foot(('START',f['start']),('FINISH',TL+f['finish']))
mix=lambda race:foot(('MEN',F[race,'men']['start']),('WOMEN',F[race,'women']['start']))
def finale(race,cat,tot,day):
    f,t,pts,e=facts(race,cat);kind='CLIMBS' if f['climbs'] else f['surface'].upper()+' SECTORS';n,g=min(pts,key=lambda p:p[1])
    kind=kind.replace('COBBLES S','COBBLED S')
    lab=' · '+cat.upper() if tot==4 else ''
    h=head(3 if cat=='women' and tot==4 else 2,'FINALE'+lab,f'<span class="fr-sub">LAST 40 KM FROM</span> ~{hm(five(t(40)))}',tot,'IN 7 DAYS',day,TITLE[race])
    b=f'<div style="flex:none"><div class="fr-accent fr-title value value--large lg:value--xxlarge" style="margin:0;line-height:1;white-space:nowrap">{len(pts)} {kind}{' IN 40 KM' if f['climbs'] else ''}</div><div class="value value--xsmall lg:value--base" style="margin:.6cqh 0 0">LAST ONE: {n.upper()}, {g:g} KM TO GO</div></div>{graph(race,cat,58 if not up() else 66)}'
    return wrap(h,b,who(race,cat))
def forecast(race,cat,tot,day):
    f,t,_,_=facts(race,cat);lab=' · '+cat.upper() if tot==4 else ''
    h=head(3 if cat=='women' and tot==4 else 2,('FORECAST' if up() and lab else 'FINALE FORECAST')+lab,f'<span class="fr-sub">LAST 40 KM FROM</span> ~{hm(five(t(40)))}',tot,'TOMORROW',day,TITLE[race])
    W1='<div class="value value--xsmall lg:value--base" style="margin:.4cqh 0 0;white-space:nowrap">SW 30 KM/H · GUSTS 40 · 11°C · 75% RAIN</div>';W2='<div class="value value--xsmall lg:value--small text--right" style="margin:0;line-height:1.15;white-space:nowrap">SW 30 KM/H · GUSTS 40<br>11°C · 75% RAIN</div>'
    b=('' if up() else '<div style="display:flex;justify-content:space-between;align-items:flex-end;flex:none">')+f'<div style="flex:none"><div class="fr-title fr-sub value value--xsmall lg:value--base" style="margin:0;line-height:1">LIKELY A</div><div class="fr-accent fr-title value value--large lg:value--xxlarge" style="margin:0;line-height:1;white-space:nowrap">TAILWIND FINALE</div>{W1 if up() else ""}</div>{"" if up() else W2+"</div>"}{graph(race,cat,68 if not up() else 72,WIND,False)}'
    return wrap(h,b,who(race,cat))
T='<svg viewBox="0 0 10 10" style="width:.6em;height:.6em"><path d="M0 10L5 0l5 10z" fill="#fff"/></svg>';Q='<svg viewBox="0 0 10 10" style="width:.5em;height:.5em"><path d="M0 0h10v10H0z" fill="#aaa"/></svg>'
def route(race,cat,two):
    f=F[race,cat];K=f['km'];e=R[race,cat].get('fine');n=400;cut=(K-40)/K*100
    X=lambda g:(K-g)/K*100
    fin=(R[race,cat].get('finale') or R[race,'men']['finale'])['elevation_m']
    if e: e=[e[min(round(i/n*(len(e)-1)),len(e)-1)] for i in range(n+1)]
    a=e or fin;lo,hi=min(a),max(a);y=lambda v:100-(v-lo+(hi-lo)*.05)/((hi-lo)*1.1)*100
    def P(p,c): return f'<path d="M{p[0][0]:.1f} 100 '+' '.join(f'L{u:.1f} {y(v):.1f}' for u,v in p)+f' L{p[-1][0]:.1f} 100Z" fill="{c}"/>'
    if e:
        k=round(cut/100*n);q=[(i/n*1000,v) for i,v in enumerate(e)];s=P(q[:k+1],'#888')+P(q[k:],'#fff')
    else: s=P([(cut*10+i/100*(1000-cut*10),v) for i,v in enumerate(fin)],'#fff')
    w=1.9 if up() else 1.3
    tri=''.join(f'<svg viewBox="0 0 10 10" style="position:absolute;left:calc({X(g):.2f}% - {w/2}cqw);width:{w}cqw;height:46%;top:0" preserveAspectRatio="none"><path d="M0 10L5 0l5 10z" fill="#fff"/></svg>' for _,g in f['climbs'])
    cob=''.join(f'<i style="position:absolute;left:calc({X(g):.2f}% - {w*.42}cqw);width:{w*.84}cqw;height:38%;bottom:0;background:#aaa"></i>' for _,g,*_ in f['sectors'])
    counts=(f"{T} {len(f['climbs'])} CLIMBS &nbsp; " if f['climbs'] else '')+(f"<span class=\"fr-sub\">{Q} {len(f['sectors'])} {'COBBLES' if f['surface']=='cobbles' else f['surface'].upper()}</span>" if f['sectors'] else '')
    hd=f'<div class="flex flex--row flex--between flex--bottom fr-title value value--small lg:value--base" style="margin:0;flex:none"><span>{cat.upper()} <span class="fr-sub">{K:g} KM</span></span><span class="fr-title value value--xsmall lg:value--small" style="margin:0">{counts}</span></div>' if two else f'<div class="fr-title value value--base lg:value--large" style="margin:0;flex:none">{counts}</div>'
    mark=f'<div class="fr-title value value--xxsmall lg:value--xsmall" style="margin:0;position:absolute;right:0;top:0;width:{100-cut:.2f}%;border-top:2px solid #fff;padding-top:.3em;text-align:center;line-height:1;white-space:nowrap">40 KM</div>'
    if two and not up(): mark=''
    if not e: mark+=f'<div class="fr-title fr-sub value value--xsmall lg:value--small" style="margin:0;position:absolute;left:0;bottom:1cqh;white-space:nowrap">ROUTE PROFILE TBC</div>'
    mark=mark.replace('40 KM','LAST 40 KM' if (100-cut)>(17 if up() else 11) else '40 KM')
    return f'<div style="flex:1;min-height:0;display:flex;flex-direction:column;width:100%;gap:{".8cqh" if two else "2cqh"}">{hd}<div style="position:relative;flex:1;min-height:0">{mark}<svg viewBox="0 0 1000 100" preserveAspectRatio="none" style="position:absolute;left:0;bottom:0;width:100%;height:{74 if up() else 96 if two else 78}%">{s}</svg></div><div style="position:relative;flex:none;height:{("4cqh" if up() else "5.4cqh") if two else ("4.5cqh" if up() else "7cqh")};border-top:2px solid #aaa;margin-top:{"-.8cqh" if two else "-2cqh"}"><div style="position:absolute;left:0;right:0;top:.6cqh;bottom:0">{tri}{cob}</div></div></div>'
def course(race,cats,day):
    two=len(cats)>1
    return wrap(head(1,'COURSE',('' if up() else '<i style="display:inline-block;width:1.5em;height:.72em;background:#fff;margin-right:.4em"></i>LAST 40 KM') if two else f"{F[race,cats[0]]['km']:g} KM",4 if two else 3,'IN 7 DAYS',day,TITLE[race]),''.join(route(race,c,two) for c in cats),mix(race) if two else who(race,cats[0]))
def last(race,cats,day):
    two=len(cats)>1
    def col(cat):
        big='value--base lg:value--large' if not two else 'value--small lg:value--base' if up() else 'value--xsmall lg:value--base'
        sm='value--small lg:value--base' if not two else 'value--xsmall lg:value--small'
        short=lambda n:n if not two or up() else n[0]+'. '+n.split(' ',1)[1]
        rows=''
        for i,(n,g) in enumerate(POD[cat],1):
            if up() and not two: rows+=f'<div style="display:flex;align-items:center"><span class="fr-title value value--base lg:value--large fr-sub" style="margin:0;width:9cqw">{i}</span><div><div class="fr-title value value--base lg:value--large" style="margin:0;line-height:1.05;white-space:nowrap">{n}</div><div class="fr-title value value--small lg:value--base fr-sub" style="margin:0">{g}</div></div></div>'
            else: rows+=f'<div class="fr-title value {big}" style="margin:0;display:flex;gap:.5em;width:100%;white-space:nowrap"><span class="fr-sub">{i}</span><span style="flex:1">{short(n)}</span><span class="fr-sub">{g}</span></div>'
        hd=f'<div class="flex flex--row flex--between flex--bottom fr-title value value--small lg:value--base" style="margin:0;flex:none;border-bottom:2px solid #aaa;padding-bottom:.8cqh"><span>{cat.upper()}</span><span class="fr-accent">{WON[cat]}</span></div>' if two else ''
        return f'<div style="flex:1;min-width:0;min-height:0;display:flex;flex-direction:column">{hd}<div style="flex:1;display:flex;flex-direction:column;justify-content:space-evenly">{rows}</div></div>'
    return wrap(head(4 if two else 3,'LAST YEAR’S PODIUM','' if two else WON[cats[0]],4 if two else 3,'IN 7 DAYS',day,TITLE[race]),f'<div style="flex:1;min-height:0;display:flex;{"flex-direction:column;gap:1cqh" if up() else "gap:4cqw"}">{"".join(col(c) for c in cats)}</div>',foot(('MEN','TBC'),('WOMEN','TBC')) if two else foot(('START','TBC'),('FINISH','TBC')))
O=sys.argv[1];os.makedirs(O,exist_ok=True);o='SATURDAY 28 FEBRUARY';b=['men','women']
for k in sys.argv[2].split(','):
    r.K=k
    for n,h in {'p1course':course('Omloop',b,o),'p2men':finale('Omloop','men',4,o),'p3women':finale('Omloop','women',4,o),'p2fmen':forecast('Omloop','men',4,o),'p3fwomen':forecast('Omloop','women',4,o),'p4last':last('Omloop',b,'SATURDAY 27 FEBRUARY'),
      'q1course':course('Omloop',['men'],o),'q1women':course('Omloop',['women'],o),'q2finale':finale('Omloop','men',3,o),'q2forecast':forecast('Omloop','women',3,o),'q3last':last('Omloop',['men'],'SATURDAY 27 FEBRUARY'),
      'z1strade':course('Strade',b,'SATURDAY 7 MARCH'),'z2strade':finale('Strade','men',4,'SATURDAY 7 MARCH'),'z3sanremo':finale('Milano-Sanremo','men',4,'SATURDAY 21 MARCH'),'z4sanremo':course('Milano-Sanremo',['men'],'SATURDAY 21 MARCH')}.items():
        open(f'{O}/{n}.full.{k}.html','w').write(r.page(h,k))
