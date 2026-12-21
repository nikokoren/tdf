"""Render local recipe/render.js fixtures against a local copy of TRMNL's framework."""
from pathlib import Path
import shutil
from io import BytesIO
from PIL import Image
from playwright.sync_api import sync_playwright

assets = Path('.race-cache/framework')
fixtures = Path('.race-cache/recipe')
panels = {
    'color': 'og screen--md screen--color-full',
    'og': 'og screen--md screen--1bit',
    'gray': 'og screen--md screen--2bit',
    'x': 'v2 screen--lg screen--4bit',
}


def serve(route):
    name = route.request.url.split('/')[-1]
    if name and (assets / name).is_file():
        route.fulfill(path=assets / name)
    else:
        route.abort()


def document(path, classes):
    return ('<!doctype html><link rel="stylesheet" href="https://trmnl.com/plugins.css">'
            '<body class="trmnl"><div class="screen screen--no-bleed screen--' + classes +
            '"><div class="view view--full">' + path.read_text() + '</div></div></body>')


fixtures=Path('.race-cache/cx-replay')
def local(route):
    if '/qr/' in route.request.url:
        route.fulfill(path=fixtures/(route.request.url.split('/')[-1]+'.svg'),content_type='image/svg+xml')
    else:
        serve(route)

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
    p=browser.new_page(viewport={'width':1100,'height':820})
    p.route('**/*',local)
    count=0
    failures=[]
    for panel in ['og','x','color']:
        for path in sorted(fixtures.glob('*.html')):
            p.set_content(document(path,panels[panel]))
            p.evaluate('document.fonts.ready.then(()=>Promise.all(Array.from(document.images,i=>i.decode())))')
            errors=p.evaluate("""()=>[...document.querySelectorAll('.fr-page, .fr-page *')].filter(n=>
              n.clientWidth && n.clientHeight && ((n.matches('.fr-qr,.fr-page,.fr-focus,.fr-card,.fr-body') && n.scrollHeight>n.clientHeight+3)||n.scrollWidth>n.clientWidth+3))
              .map(n=>[n.classList[0],n.scrollWidth-n.clientWidth,n.scrollHeight-n.clientHeight])""")
            if errors:
                failures.append((panel,path.stem,errors))
                print(failures[-1],flush=True)
            assert p.locator('.fr-board').evaluate('''n=>{
              const b=n.getBoundingClientRect()
              return [...n.querySelectorAll('img,svg,.fr-qr span,[data-fr-time]')].every(e=>{
                const r=e.getBoundingClientRect()
                return !r.width || (r.x>=b.x-2&&r.y>=b.y-2&&r.right<=b.right+2&&r.bottom<=b.bottom+2)
              })
            }'''),(panel,path.name)
            if panel=='og' or '-all-' in path.stem:
                p.locator('.screen').screenshot(path=fixtures/(panel+'-'+path.stem+'.png'))
            count+=1
    assert not failures, failures[:2]
    print(count,'screen renders')
