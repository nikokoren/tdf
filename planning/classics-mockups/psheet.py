import sys
from PIL import Image,ImageDraw
out,D,size,kinds,*names=sys.argv[1:]
cells=[]
for n in names:
    for k in kinds.split(','):
        try: im=Image.open(f'{D}/{n}.{size}.{k}.png').convert('RGB')
        except FileNotFoundError: print('missing',n,k);continue
        w=460 if size in('quadrant','half_vertical') else 620
        cells.append((n+' '+k,im.resize((w,int(im.height*w/im.width)))))
w=cells[0][1].width;h=max(c[1].height for c in cells)+22;cols=5 if w==460 else 4
S=Image.new('RGB',(cols*(w+8),-(-len(cells)//cols)*h),'#a33');d=ImageDraw.Draw(S)
for i,(t,im) in enumerate(cells):
    x,y=i%cols*(w+8),i//cols*h;d.text((x+4,y+4),t,fill='white');S.paste(im,(x,y+20))
S.save(out)
