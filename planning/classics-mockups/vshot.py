
import glob,sys,json
from playwright.sync_api import sync_playwright
JS="""()=>[...document.querySelectorAll('.view')].map(v=>{const r=v.getBoundingClientRect();let o=[];
const all=[...v.querySelectorAll('.fr-board *')];if(!all.length)return ['EMPTY'];
all.forEach(e=>{if(e.closest('svg'))return;if(e.tagName!=='IMG'&&![...e.childNodes].some(n=>n.nodeType==3&&n.textContent.trim()))return;const q=e.getBoundingClientRect();if(q.width&&(q.right>r.right-2||q.bottom>r.bottom-2||q.left<r.left||q.top<r.top))o.push('OUT '+e.className+Math.round(q.right-r.right)+'/'+Math.round(q.bottom-r.bottom))});
const T=all.filter(e=>[...e.childNodes].some(n=>n.nodeType==3&&n.textContent.trim())).map(e=>{const g=document.createRange();g.selectNodeContents(e);const q=g.getBoundingClientRect();const c=e.closest('.fr-clip');const R=c?Math.min(q.right,c.getBoundingClientRect().right):q.right;return [e.textContent.trim(),q.left,q.top+q.height*.14,R,q.bottom-q.height*.14,e]});
T.forEach(a=>{const c=a[5].closest('.fr-clip');const g=document.createRange();g.selectNodeContents(a[5]);const b=g.getBoundingClientRect();if(!c&&b.width&&b.right>r.right-r.width*.02)o.push('CUT '+a[0]+' '+Math.round(b.right-r.right))});
T.forEach((a,i)=>{T.slice(i+1).forEach(b=>{if(a[5].contains(b[5])||b[5].contains(a[5]))return;if(a[1]<b[3]&&b[1]<a[3]&&a[2]<b[4]&&b[2]<a[4])o.push('HIT '+a[0]+' x '+b[0])})});
T.forEach((a,i)=>T.forEach((b,j)=>{if(i===j)return;if(a[5].contains(b[5])||b[5].contains(a[5]))return;const h=Math.min(a[4]-a[2],b[4]-b[2]);if(a[2]<b[4]&&b[2]<a[4]&&b[1]>=a[3]&&b[1]-a[3]<h*.1)o.push('TOUCH '+a[0]+' | '+b[0]+' '+Math.round(b[1]-a[3]))}));
v.querySelectorAll('svg[preserveAspectRatio="none"]').forEach(g=>{const q=g.getBoundingClientRect();T.forEach(a=>{if((/^[~0-9:]+$/.test(a[0])||!a[5].closest('div[style*="position:absolute"]')&&!g.parentElement.parentElement.contains(a[5]))&&a[3]-a[1]>60&&a[1]<q.right&&q.left<a[3]+6&&a[2]<q.bottom&&q.top<a[4])o.push('GRAPH '+a[0]+' '+Math.round(q.left-a[3]))})});
T.forEach(a=>{const c=a[5].closest('.fr-cell');if(c){const q=c.getBoundingClientRect(),g=document.createRange();g.selectNodeContents(a[5]);const b=g.getBoundingClientRect();const nx=c.nextElementSibling;if(nx&&nx.getBoundingClientRect().top>=q.bottom-8&&b.bottom-b.height*.14>q.bottom-4)o.push('LINE '+a[0]+' '+Math.round(q.bottom-b.bottom))}});
v.querySelectorAll('.fr-clip').forEach(e=>{if(e.scrollWidth>e.clientWidth+1)o.push('ELLIPSIS '+e.textContent)});
v.querySelectorAll('.fr-s .fr-code').forEach(e=>{const q=e.getBoundingClientRect(),c=e.closest('.fr-cell').getBoundingClientRect(),k=e.closest('.fr-cell').querySelector('.fr-cap');if((k&&q.top<k.getBoundingClientRect().bottom)||q.left<c.left||q.right>c.right+1||q.bottom>c.bottom+1)o.push('QR OUT '+q.height+' cell '+c.height);o.qr=q.width;if(Math.abs(q.width/49-Math.round(q.width/49))>.01)o.push('QR SIZE '+q.width)});
return [...new Set(o)].slice(0,6)}).flat()"""
import zxingcpp,cv2
with sync_playwright() as p:
    n=0
    for f in sorted(glob.glob(sys.argv[1]+'/*.html')):
        if n%40==0:
            if n:b.close()
            b=p.chromium.launch();g=b.new_page(viewport={'width':1900,'height':1900})
        g.goto('file://'+f,timeout=90000);g.evaluate('document.fonts.ready');g.wait_for_timeout(60)
        o=g.evaluate(JS);s=f[:-4]+'png';g.query_selector('.view').screenshot(path=s);n+=1
        q=g.evaluate("document.querySelectorAll('.fr-s .fr-code').length")
        if q:
            d=zxingcpp.read_barcodes(cv2.imread(s));d=[x.text for x in d if 'nikokoren.workers.dev/results#' in x.text]
            if len(set(d))!=q:o.append(f'QR DECODED {len(set(d))}/{q}')
        if o:print(f.split('/')[-1][:-5],o)
    print(n,'screens')
