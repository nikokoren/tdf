"""Render local recipe/render.js fixtures against a local copy of TRMNL's framework."""
from pathlib import Path
import shutil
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
    if not name:
        route.fulfill(body='<!doctype html><link rel="stylesheet" href="/plugins.css">'
                           '<body class="trmnl"><div class="screen">'
                           '<div class="view view--full"></div></div></body>', content_type='text/html')
    elif (assets / name).is_file():
        route.fulfill(path=assets / name)
    else:
        route.abort()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
    page = browser.new_page(viewport={'width': 1100, 'height': 820})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('**/*', serve)
    page.goto('https://trmnl.com/')
    for panel, classes in panels.items():
        for path in sorted(fixtures.glob('*.html')):
            page.evaluate("""([html, classes])=>{
                document.querySelector('.screen').className='screen screen--no-bleed screen--'+classes
                const view=document.querySelector('.view')
                view.innerHTML=html
                const old=view.querySelector('script')
                const script=document.createElement('script')
                script.textContent=old.textContent
                old.replaceWith(script)
            }""", [path.read_text(), classes])
            page.wait_for_selector('.fr-board svg', state='attached', timeout=3000)
            assert not errors, (panel, path.name, errors)
            board = page.locator('.fr-board')
            assert board.evaluate("""node=>{
                const bounds=node.parentNode.getBoundingClientRect()
                return [...node.querySelectorAll('svg, img, text, .fr-qr')].every(e=>{
                    const r=e.getBoundingClientRect()
                    return r.x>=bounds.x-2 && r.y>=bounds.y-2 &&
                        r.right<=bounds.right+2 && r.bottom<=bounds.bottom+2
                })
            }"""), (panel, path.name, 'overflow')
            visible = board.text_content()
            codes = board.locator('img').count()
            if path.stem in ('route', 'berlin-link', 'timed-route'):
                for label in ('Troisvilles à Inchy', 'Arenberg', 'Mons-en-Pévèle',
                              "Carrefour de l'Arbre", '54.7 km', '162.5 km to go', '258.3 km'):
                    assert label in visible, (panel, path.name, label)
                assert codes == int(path.stem == 'timed-route')
                assert ('FINISHED' if codes else '10:50') in visible
                assert 'PODIUM' not in visible
            elif path.stem == 'pair':
                assert codes == 2 and 'PODIUM' not in visible
            elif path.stem == 'finish':
                assert not codes and 'FINAL PODIUM' in visible
            elif path.stem == 'tour':
                assert 'GC THROUGH STAGE 18' in visible and 'Col du Noyer' in visible
                assert 'Standings hidden' in visible and codes == 1
            page.locator('.screen').screenshot(path=fixtures / f'{panel}-{path.stem}.png')
        print(panel, 'passed')
    browser.close()
