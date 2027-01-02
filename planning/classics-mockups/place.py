from itertools import product
def place(pts,pos,width,gain,first=None,taken=()):
    """Side for every climb name: right of its line, left of it, or none. Keeps the most and biggest climbs, prefers the right."""
    best=(-1,[])
    order=sorted(pts,key=lambda p:-gain(p[1]))
    last=min(pts,key=lambda p:p[1]) if pts else None
    nxt=max((p for p in pts if p[0]==first),key=lambda p:p[1],default=None)
    val={p:.68**i+(50 if p==nxt else 0)+(5 if p==last else 0) for i,p in enumerate(order)}
    for sides in product('RL-',repeat=len(pts)):
        got=list(taken);score=0;out=[]
        for p,s in zip(pts,sides):
            if s=='-':continue
            a=pos(p[1]);w=width(p[0]);b=(a,a+w) if s=='R' else (a-w-3,a)
            if b[0]<0 or b[1]>101 or any(b[0]<d-1e-9 and c<b[1]-1e-9 for c,d in got): score=-1;break
            got.append(b);score+=val[p]-(.02 if s=='L' else 0);out.append((p[0],p[1],a,s))
        if score>best[0]: best=(score,out)
    return best[1]
